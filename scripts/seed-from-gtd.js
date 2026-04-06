#!/usr/bin/env node

/**
 * Seed the Worldly workspace from ~/gtd.
 *
 * Usage:
 *   node scripts/seed-from-gtd.js
 *
 * Requires AWS credentials and env vars:
 *   DATABASE_CLUSTER_ARN, DATABASE_SECRET_ARN, DATABASE_NAME, AWS_REGION
 *   SNAPSHOT_BUCKET_NAME
 */

const { readFileSync, readdirSync, existsSync } = require("node:fs");
const { join, relative } = require("node:path");
const { randomUUID, createHash } = require("node:crypto");
const { RDSDataClient, ExecuteStatementCommand, BeginTransactionCommand, CommitTransactionCommand } = require("@aws-sdk/client-rds-data");
const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");

const GTD_ROOT = join(process.env.HOME, "gtd");
const BUCKET = process.env.SNAPSHOT_BUCKET_NAME || "worldly-dev-654654240130-snapshots";
const REGION = process.env.AWS_REGION || "us-east-1";
const RESOURCE_ARN = process.env.DATABASE_CLUSTER_ARN || "arn:aws:rds:us-east-1:654654240130:cluster:worldly-dev-db";
const SECRET_ARN = process.env.DATABASE_SECRET_ARN || "arn:aws:secretsmanager:us-east-1:654654240130:secret:WorldlyDbdevWorldlyDatabase-v1bEewbtPqkf-Jpx16h";
const DATABASE = process.env.DATABASE_NAME || "worldly";

const rds = new RDSDataClient({ region: REGION });
const s3 = new S3Client({ region: REGION });

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

async function sql(statement, params = [], transactionId = undefined) {
  const cmd = new ExecuteStatementCommand({
    resourceArn: RESOURCE_ARN,
    secretArn: SECRET_ARN,
    database: DATABASE,
    sql: statement,
    parameters: params,
    ...(transactionId ? { transactionId } : {}),
  });
  return rds.send(cmd);
}

function param(name, value) {
  return { name, value: { stringValue: String(value) } };
}

function readDir(dir) {
  const files = {};
  if (!existsSync(dir)) return files;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isFile() && entry.name.endsWith(".md")) {
      const relPath = relative(GTD_ROOT, fullPath);
      files[relPath] = readFileSync(fullPath, "utf8");
    } else if (entry.isDirectory()) {
      Object.assign(files, readDir(fullPath));
    }
  }
  return files;
}

// Map file paths to artifact metadata
function inferArtifact(path) {
  if (path === "today.md") return { type: "today", slug: "today", title: "Today" };
  if (path === "inbox.md") return { type: "inbox", slug: "inbox", title: "Inbox" };
  if (path === "preferences.md") return { type: "preferences", slug: "preferences", title: "Preferences" };

  const journalMatch = path.match(/^journal\/(.+)\.md$/);
  if (journalMatch) {
    const name = journalMatch[1];
    const title = name.replace(/[_-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    return { type: "journal", slug: `journal/${name}`, title };
  }

  const doneMatch = path.match(/^done\/(.+)\.md$/);
  if (doneMatch) {
    return { type: "done_entry", slug: `done/${doneMatch[1]}`, title: `Done ${doneMatch[1]}` };
  }

  const projectContextMatch = path.match(/^projects\/([^/]+)\/context\.md$/);
  if (projectContextMatch) {
    const slug = projectContextMatch[1];
    return { type: "project_context", slug: `projects/${slug}/context`, title: `${slug} context`, projectSlug: slug };
  }

  const projectNextStepsMatch = path.match(/^projects\/([^/]+)\/next-steps\.md$/);
  if (projectNextStepsMatch) {
    const slug = projectNextStepsMatch[1];
    return { type: "project_next_steps", slug: `projects/${slug}/next-steps`, title: `${slug} next steps`, projectSlug: slug };
  }

  return null;
}

async function main() {
  console.log("Reading GTD files...");

  // Collect all markdown files
  const allFiles = {};
  for (const name of ["today.md", "inbox.md", "preferences.md"]) {
    const path = join(GTD_ROOT, name);
    if (existsSync(path)) {
      allFiles[name] = readFileSync(path, "utf8");
    }
  }
  Object.assign(allFiles, readDir(join(GTD_ROOT, "projects")));
  Object.assign(allFiles, readDir(join(GTD_ROOT, "journal")));
  Object.assign(allFiles, readDir(join(GTD_ROOT, "done")));

  console.log(`Found ${Object.keys(allFiles).length} files`);

  // Get user ID
  const userResult = await sql("SELECT id FROM users LIMIT 1");
  if (!userResult.records?.length) {
    console.error("No users found in database");
    process.exit(1);
  }
  const userId = userResult.records[0][0].stringValue;
  console.log(`User ID: ${userId}`);

  // Build plan
  const snapshotId = randomUUID();
  const commitId = randomUUID();
  const snapshotPayload = { version: 1, files: allFiles };
  const snapshotObjectKey = `users/${userId}/snapshots/${snapshotId}.json`;
  const snapshotSha = sha256(JSON.stringify(snapshotPayload));

  // Collect project slugs for project table inserts
  const projectSlugs = new Set();
  const artifacts = [];

  for (const [path, content] of Object.entries(allFiles)) {
    const meta = inferArtifact(path);
    if (!meta) continue;

    if (meta.projectSlug) projectSlugs.add(meta.projectSlug);

    const artifactId = randomUUID();
    const versionId = randomUUID();
    artifacts.push({
      artifactId,
      versionId,
      ...meta,
      path,
      content,
      objectKey: `users/${userId}/artifacts/${artifactId}/versions/${versionId}.md`,
      contentSha256: sha256(content),
    });
  }

  // Upload to S3
  console.log("Uploading snapshot to S3...");
  await s3.send(new PutObjectCommand({
    Bucket: BUCKET,
    Key: snapshotObjectKey,
    Body: JSON.stringify(snapshotPayload),
    ContentType: "application/json",
  }));

  for (const artifact of artifacts) {
    await s3.send(new PutObjectCommand({
      Bucket: BUCKET,
      Key: artifact.objectKey,
      Body: artifact.content,
      ContentType: "text/markdown",
    }));
  }
  console.log(`Uploaded ${artifacts.length + 1} objects to S3`);

  // Database transaction
  console.log("Writing to database...");
  const txn = await rds.send(new BeginTransactionCommand({
    resourceArn: RESOURCE_ARN,
    secretArn: SECRET_ARN,
    database: DATABASE,
  }));
  const txId = txn.transactionId;

  try {
    // Clear existing data for this user
    await sql("DELETE FROM commit_artifacts WHERE commit_id IN (SELECT id FROM commits WHERE user_id = CAST(:uid AS uuid))", [param("uid", userId)], txId);
    await sql("DELETE FROM artifact_versions WHERE user_id = CAST(:uid AS uuid)", [param("uid", userId)], txId);
    await sql("DELETE FROM staged_artifact_changes WHERE change_set_id IN (SELECT id FROM staged_change_sets WHERE user_id = CAST(:uid AS uuid))", [param("uid", userId)], txId);
    await sql("DELETE FROM staged_change_sets WHERE user_id = CAST(:uid AS uuid)", [param("uid", userId)], txId);
    await sql("DELETE FROM commits WHERE user_id = CAST(:uid AS uuid)", [param("uid", userId)], txId);
    await sql("DELETE FROM artifacts WHERE user_id = CAST(:uid AS uuid)", [param("uid", userId)], txId);
    await sql("DELETE FROM projects WHERE user_id = CAST(:uid AS uuid)", [param("uid", userId)], txId);
    await sql("UPDATE users SET current_accepted_snapshot_id = NULL WHERE id = CAST(:uid AS uuid)", [param("uid", userId)], txId);
    await sql("DELETE FROM workspace_snapshots WHERE user_id = CAST(:uid AS uuid)", [param("uid", userId)], txId);

    // Insert snapshot
    await sql(`
      INSERT INTO workspace_snapshots (id, user_id, object_key, snapshot_sha256, kind)
      VALUES (CAST(:id AS uuid), CAST(:uid AS uuid), :key, :sha, 'accepted')
    `, [param("id", snapshotId), param("uid", userId), param("key", snapshotObjectKey), param("sha", snapshotSha)], txId);

    // Insert projects
    const projectIds = {};
    for (const slug of projectSlugs) {
      const projectId = randomUUID();
      projectIds[slug] = projectId;
      const name = slug.charAt(0).toUpperCase() + slug.slice(1);
      await sql(`
        INSERT INTO projects (id, user_id, slug, name, status)
        VALUES (CAST(:id AS uuid), CAST(:uid AS uuid), :slug, :name, 'active')
      `, [param("id", projectId), param("uid", userId), param("slug", slug), param("name", name)], txId);
    }

    // Insert commit
    await sql(`
      INSERT INTO commits (id, user_id, commit_type, summary_text, user_intent, accepted_snapshot_id)
      VALUES (CAST(:id AS uuid), CAST(:uid AS uuid), 'system', 'Seed from GTD', 'Bootstrap workspace from ~/gtd', CAST(:sid AS uuid))
    `, [param("id", commitId), param("uid", userId), param("sid", snapshotId)], txId);

    // Insert artifacts and versions
    for (const a of artifacts) {
      const projectId = a.projectSlug ? projectIds[a.projectSlug] : null;

      await sql(`
        INSERT INTO artifacts (id, user_id, project_id, artifact_type, slug, title, current_snapshot_id)
        VALUES (CAST(:id AS uuid), CAST(:uid AS uuid), ${projectId ? "CAST(:pid AS uuid)" : "NULL"}, :type, :slug, :title, CAST(:sid AS uuid))
      `, [
        param("id", a.artifactId), param("uid", userId),
        ...(projectId ? [param("pid", projectId)] : []),
        param("type", a.type), param("slug", a.slug), param("title", a.title),
        param("sid", snapshotId),
      ], txId);

      await sql(`
        INSERT INTO artifact_versions (id, artifact_id, user_id, object_key, content_sha256, content_text, source_commit_id, snapshot_id)
        VALUES (CAST(:vid AS uuid), CAST(:aid AS uuid), CAST(:uid AS uuid), :key, :sha, :content, CAST(:cid AS uuid), CAST(:sid AS uuid))
      `, [
        param("vid", a.versionId), param("aid", a.artifactId), param("uid", userId),
        param("key", a.objectKey), param("sha", a.contentSha256), param("content", a.content),
        param("cid", commitId), param("sid", snapshotId),
      ], txId);

      await sql(`
        UPDATE artifacts SET current_version_id = CAST(:vid AS uuid) WHERE id = CAST(:aid AS uuid)
      `, [param("vid", a.versionId), param("aid", a.artifactId)], txId);

      await sql(`
        INSERT INTO commit_artifacts (commit_id, artifact_id, artifact_version_id, change_type)
        VALUES (CAST(:cid AS uuid), CAST(:aid AS uuid), CAST(:vid AS uuid), 'create')
      `, [param("cid", commitId), param("aid", a.artifactId), param("vid", a.versionId)], txId);
    }

    // Update snapshot and user
    await sql(`
      UPDATE workspace_snapshots SET source_commit_id = CAST(:cid AS uuid) WHERE id = CAST(:sid AS uuid)
    `, [param("cid", commitId), param("sid", snapshotId)], txId);

    await sql(`
      UPDATE users SET current_accepted_snapshot_id = CAST(:sid AS uuid) WHERE id = CAST(:uid AS uuid)
    `, [param("sid", snapshotId), param("uid", userId)], txId);

    await rds.send(new CommitTransactionCommand({
      resourceArn: RESOURCE_ARN,
      secretArn: SECRET_ARN,
      transactionId: txId,
    }));

    console.log(`Done! Seeded ${artifacts.length} artifacts from ${Object.keys(allFiles).length} files.`);
    console.log(`Projects: ${[...projectSlugs].join(", ")}`);
  } catch (error) {
    console.error("Failed:", error.message);
    process.exit(1);
  }
}

main();
