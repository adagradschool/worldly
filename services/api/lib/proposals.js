"use strict";

const crypto = require("node:crypto");

function sha256Hex(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function inferArtifactFromPath(path) {
  if (path === "today.md") {
    return { slug: "today", artifactType: "today", title: "Today" };
  }
  if (path === "inbox.md") {
    return { slug: "inbox", artifactType: "inbox", title: "Inbox" };
  }
  if (path === "preferences.md") {
    return { slug: "preferences", artifactType: "preferences", title: "Preferences" };
  }

  const projectContextMatch = path.match(/^projects\/([^/]+)\/context\.md$/);
  if (projectContextMatch) {
    const projectSlug = projectContextMatch[1];
    return {
      slug: `projects/${projectSlug}/context`,
      artifactType: "project_context",
      title: `${titleize(projectSlug)} Context`,
      projectSlug,
    };
  }

  const projectNextStepsMatch = path.match(/^projects\/([^/]+)\/next-steps\.md$/);
  if (projectNextStepsMatch) {
    const projectSlug = projectNextStepsMatch[1];
    return {
      slug: `projects/${projectSlug}/next-steps`,
      artifactType: "project_next_steps",
      title: `${titleize(projectSlug)} Next Steps`,
      projectSlug,
    };
  }

  const journalMatch = path.match(/^journal\/(.+)\.md$/);
  if (journalMatch) {
    return {
      slug: `journal/${journalMatch[1]}`,
      artifactType: "journal_entry",
      title: titleize(journalMatch[1]),
    };
  }

  const doneMatch = path.match(/^done\/(.+)\.md$/);
  if (doneMatch) {
    return {
      slug: `done/${doneMatch[1]}`,
      artifactType: "done_entry",
      title: `Done ${doneMatch[1]}`,
    };
  }

  return null;
}

function titleize(value) {
  return value
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function normalizeProposalInput(body) {
  if (!body || typeof body !== "object") {
    throw new Error("invalid_proposal_body");
  }

  const files = body.files;
  const changedFiles = body.changedFiles;
  if (!files || typeof files !== "object" || Array.isArray(files)) {
    throw new Error("invalid_proposal_files");
  }
  if (!Array.isArray(changedFiles)) {
    throw new Error("invalid_proposal_changed_files");
  }

  return {
    files,
    changedFiles: changedFiles.filter((item) => typeof item === "string"),
    summaryText: typeof body.summaryText === "string" ? body.summaryText.trim() || null : null,
    review: body.review && typeof body.review === "object" ? body.review : {},
  };
}

function createProposalsService(db, objectStore) {
  async function submitProposal({ userId, runId, files, changedFiles, summaryText, review }) {
    const nowIso = new Date().toISOString();
    const draftSnapshotId = crypto.randomUUID();
    const draftObjectKey = `users/${userId}/snapshots/${draftSnapshotId}.json`;
    const snapshotPayload = {
      version: 1,
      files,
    };
    const snapshotSha = sha256Hex(JSON.stringify(snapshotPayload));

    await objectStore.putJson(draftObjectKey, snapshotPayload);

    return db.withTransaction(async (transactionId) => {
      const run = db.firstRecordAsObject(
        await db.executeStatement(
          `
            SELECT id, user_id, base_snapshot_id, status
            FROM ritual_runs
            WHERE id = CAST(:run_id AS uuid)
              AND user_id = CAST(:user_id AS uuid)
            FOR UPDATE
          `,
          [db.dbParameter("run_id", runId), db.dbParameter("user_id", userId)],
          transactionId,
        ),
      );

      if (!run) {
        return null;
      }

      await db.executeStatement(
        `
          INSERT INTO workspace_snapshots (
            id,
            user_id,
            object_key,
            snapshot_sha256,
            kind,
            base_snapshot_id
          )
          VALUES (
            CAST(:snapshot_id AS uuid),
            CAST(:user_id AS uuid),
            :object_key,
            :snapshot_sha256,
            'draft',
            CAST(:base_snapshot_id AS uuid)
          )
        `,
        [
          db.dbParameter("snapshot_id", draftSnapshotId),
          db.dbParameter("user_id", userId),
          db.dbParameter("object_key", draftObjectKey),
          db.dbParameter("snapshot_sha256", snapshotSha),
          db.dbParameter("base_snapshot_id", run.base_snapshot_id),
        ],
        transactionId,
      );

      let changeSet = db.firstRecordAsObject(
        await db.executeStatement(
          `
            SELECT id
            FROM staged_change_sets
            WHERE ritual_run_id = CAST(:run_id AS uuid)
              AND user_id = CAST(:user_id AS uuid)
              AND status = 'open'
            LIMIT 1
          `,
          [db.dbParameter("run_id", runId), db.dbParameter("user_id", userId)],
          transactionId,
        ),
      );

      if (changeSet) {
        await db.executeStatement(
          `
            DELETE FROM staged_artifact_changes
            WHERE change_set_id = CAST(:change_set_id AS uuid)
          `,
          [db.dbParameter("change_set_id", changeSet.id)],
          transactionId,
        );

        await db.executeStatement(
          `
            UPDATE staged_change_sets
            SET
              summary_text = :summary_text,
              review_json = CAST(:review_json AS jsonb),
              base_snapshot_id = CAST(:base_snapshot_id AS uuid),
              proposed_snapshot_id = CAST(:proposed_snapshot_id AS uuid),
              updated_at = now()
            WHERE id = CAST(:change_set_id AS uuid)
          `,
          [
            db.dbParameter("summary_text", summaryText),
            db.dbParameter("review_json", JSON.stringify(review)),
            db.dbParameter("base_snapshot_id", run.base_snapshot_id),
            db.dbParameter("proposed_snapshot_id", draftSnapshotId),
            db.dbParameter("change_set_id", changeSet.id),
          ],
          transactionId,
        );
      } else {
        changeSet = db.firstRecordAsObject(
          await db.executeStatement(
            `
              INSERT INTO staged_change_sets (
                user_id,
                ritual_run_id,
                status,
                summary_text,
                review_json,
                base_snapshot_id,
                proposed_snapshot_id
              )
              VALUES (
                CAST(:user_id AS uuid),
                CAST(:ritual_run_id AS uuid),
                'open',
                :summary_text,
                CAST(:review_json AS jsonb),
                CAST(:base_snapshot_id AS uuid),
                CAST(:proposed_snapshot_id AS uuid)
              )
              RETURNING id
            `,
            [
              db.dbParameter("user_id", userId),
              db.dbParameter("ritual_run_id", runId),
              db.dbParameter("summary_text", summaryText),
              db.dbParameter("review_json", JSON.stringify(review)),
              db.dbParameter("base_snapshot_id", run.base_snapshot_id),
              db.dbParameter("proposed_snapshot_id", draftSnapshotId),
            ],
            transactionId,
          ),
        );
      }

      const currentArtifacts = db.recordsAsObjects(
        await db.executeStatement(
          `
            SELECT
              a.id,
              a.slug,
              a.title,
              a.project_id,
              a.current_version_id,
              av.content_text AS current_content
            FROM artifacts a
            LEFT JOIN artifact_versions av ON av.id = a.current_version_id
            WHERE a.user_id = CAST(:user_id AS uuid)
              AND a.status = 'active'
          `,
          [db.dbParameter("user_id", userId)],
          transactionId,
        ),
      );
      const artifactsBySlug = new Map(currentArtifacts.map((artifact) => [artifact.slug, artifact]));

      for (const path of changedFiles) {
        const artifactMeta = inferArtifactFromPath(path);
        if (!artifactMeta) {
          continue;
        }

        let artifact = artifactsBySlug.get(artifactMeta.slug);
        if (!artifact) {
          const insertedArtifact = db.firstRecordAsObject(
            await db.executeStatement(
              `
                INSERT INTO artifacts (
                  user_id,
                  artifact_type,
                  slug,
                  title,
                  current_snapshot_id
                )
                VALUES (
                  CAST(:user_id AS uuid),
                  :artifact_type,
                  :slug,
                  :title,
                  CAST(:current_snapshot_id AS uuid)
                )
                RETURNING id, slug, title, project_id, current_version_id
              `,
              [
                db.dbParameter("user_id", userId),
                db.dbParameter("artifact_type", artifactMeta.artifactType),
                db.dbParameter("slug", artifactMeta.slug),
                db.dbParameter("title", artifactMeta.title),
                db.dbParameter("current_snapshot_id", run.base_snapshot_id),
              ],
              transactionId,
            ),
          );
          artifact = {
            ...insertedArtifact,
            current_content: "",
          };
          artifactsBySlug.set(artifact.slug, artifact);
        }

        const contentText = files[path] ?? "";
        const versionId = crypto.randomUUID();
        const versionObjectKey = `users/${userId}/artifacts/${artifact.id}/versions/${versionId}.md`;

        await objectStore.putText(versionObjectKey, contentText);

        await db.executeStatement(
          `
            INSERT INTO artifact_versions (
              id,
              artifact_id,
              user_id,
              object_key,
              content_sha256,
              content_text,
              snapshot_id
            )
            VALUES (
              CAST(:id AS uuid),
              CAST(:artifact_id AS uuid),
              CAST(:user_id AS uuid),
              :object_key,
              :content_sha256,
              :content_text,
              CAST(:snapshot_id AS uuid)
            )
          `,
          [
            db.dbParameter("id", versionId),
            db.dbParameter("artifact_id", artifact.id),
            db.dbParameter("user_id", userId),
            db.dbParameter("object_key", versionObjectKey),
            db.dbParameter("content_sha256", sha256Hex(contentText)),
            db.dbParameter("content_text", contentText),
            db.dbParameter("snapshot_id", draftSnapshotId),
          ],
          transactionId,
        );

        const changeType = artifact.current_version_id ? "replace" : "create";
        const changeParams = [
          db.dbParameter("change_set_id", changeSet.id),
          db.dbParameter("artifact_id", artifact.id),
          db.dbParameter("change_type", changeType),
          db.dbParameter("proposed_version_id", versionId),
          db.dbParameter("diff_text", null),
          db.dbParameter("summary_text", `Updated ${artifact.title}`),
          db.dbParameter("review_json", JSON.stringify({ path })),
        ];
        if (artifact.current_version_id) {
          changeParams.push(db.dbParameter("before_version_id", artifact.current_version_id));
        }

        await db.executeStatement(
          `
            INSERT INTO staged_artifact_changes (
              change_set_id,
              artifact_id,
              change_type,
              before_version_id,
              proposed_version_id,
              diff_text,
              summary_text,
              review_json
            )
            VALUES (
              CAST(:change_set_id AS uuid),
              CAST(:artifact_id AS uuid),
              :change_type,
              ${artifact.current_version_id ? "CAST(:before_version_id AS uuid)" : "NULL"},
              CAST(:proposed_version_id AS uuid),
              :diff_text,
              :summary_text,
              CAST(:review_json AS jsonb)
            )
          `,
          changeParams,
          transactionId,
        );
      }

      await db.executeStatement(
        `
          UPDATE ritual_runs
          SET
            draft_snapshot_id = CAST(:draft_snapshot_id AS uuid),
            status = 'awaiting_review',
            summary_text = COALESCE(:summary_text, summary_text)
          WHERE id = CAST(:run_id AS uuid)
        `,
        [
          db.dbParameter("draft_snapshot_id", draftSnapshotId),
          db.dbParameter("summary_text", summaryText),
          db.dbParameter("run_id", runId),
        ],
        transactionId,
      );

      return {
        changeSetId: changeSet.id,
        proposedSnapshotId: draftSnapshotId,
      };
    });
  }

  return {
    submitProposal,
  };
}

module.exports = {
  createProposalsService,
  inferArtifactFromPath,
  normalizeProposalInput,
};
