"use strict";

const crypto = require("node:crypto");

const DEFAULT_ARTIFACT_TEMPLATES = [
  {
    artifactType: "today",
    slug: "today",
    title: "Today",
    path: "today.md",
    content: "# Today\n\n",
  },
  {
    artifactType: "inbox",
    slug: "inbox",
    title: "Inbox",
    path: "inbox.md",
    content: "# Inbox\n\n",
  },
  {
    artifactType: "preferences",
    slug: "preferences",
    title: "Preferences",
    path: "preferences.md",
    content: "# Preferences\n\n",
  },
];

function sha256Hex(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function buildInitialWorkspacePlan({ userId, generateId = crypto.randomUUID }) {
  const snapshotId = generateId();
  const commitId = generateId();

  const artifacts = DEFAULT_ARTIFACT_TEMPLATES.map((template) => {
    const artifactId = generateId();
    const versionId = generateId();
    const objectKey = `users/${userId}/artifacts/${artifactId}/versions/${versionId}.md`;

    return {
      artifactId,
      versionId,
      artifactType: template.artifactType,
      slug: template.slug,
      title: template.title,
      path: template.path,
      content: template.content,
      objectKey,
      contentSha256: sha256Hex(template.content),
    };
  });

  const files = Object.fromEntries(artifacts.map((artifact) => [artifact.path, artifact.content]));
  const snapshotPayload = {
    version: 1,
    files,
  };
  const snapshotObjectKey = `users/${userId}/snapshots/${snapshotId}.json`;
  const snapshotSha256 = sha256Hex(JSON.stringify(snapshotPayload));

  return {
    snapshot: {
      id: snapshotId,
      objectKey: snapshotObjectKey,
      snapshotSha256,
      payload: snapshotPayload,
    },
    commit: {
      id: commitId,
      commitType: "system",
      summaryText: "Initialize workspace",
      userIntent: "Bootstrap default workspace",
    },
    artifacts,
  };
}

function createWorkspaceBootstrapService(db, objectStore) {
  async function ensureDefaultWorkspace({ userId }) {
    const existing = db.firstRecordAsObject(
      await db.executeStatement(
        `
          SELECT current_accepted_snapshot_id
          FROM users
          WHERE id = CAST(:user_id AS uuid)
          LIMIT 1
        `,
        [db.dbParameter("user_id", userId)],
      ),
    );

    if (existing?.current_accepted_snapshot_id) {
      return {
        currentAcceptedSnapshotId: existing.current_accepted_snapshot_id,
        bootstrapped: false,
      };
    }

    const plan = buildInitialWorkspacePlan({ userId });

    await objectStore.putJson(plan.snapshot.objectKey, plan.snapshot.payload);
    for (const artifact of plan.artifacts) {
      await objectStore.putText(artifact.objectKey, artifact.content);
    }

    return db.withTransaction(async (transactionId) => {
      const lockedUser = db.firstRecordAsObject(
        await db.executeStatement(
          `
            SELECT current_accepted_snapshot_id
            FROM users
            WHERE id = CAST(:user_id AS uuid)
            FOR UPDATE
          `,
          [db.dbParameter("user_id", userId)],
          transactionId,
        ),
      );

      if (lockedUser?.current_accepted_snapshot_id) {
        return {
          currentAcceptedSnapshotId: lockedUser.current_accepted_snapshot_id,
          bootstrapped: false,
        };
      }

      await db.executeStatement(
        `
          INSERT INTO workspace_snapshots (
            id,
            user_id,
            object_key,
            snapshot_sha256,
            kind
          )
          VALUES (
            CAST(:snapshot_id AS uuid),
            CAST(:user_id AS uuid),
            :object_key,
            :snapshot_sha256,
            'accepted'
          )
        `,
        [
          db.dbParameter("snapshot_id", plan.snapshot.id),
          db.dbParameter("user_id", userId),
          db.dbParameter("object_key", plan.snapshot.objectKey),
          db.dbParameter("snapshot_sha256", plan.snapshot.snapshotSha256),
        ],
        transactionId,
      );

      for (const artifact of plan.artifacts) {
        await db.executeStatement(
          `
            INSERT INTO artifacts (
              id,
              user_id,
              artifact_type,
              slug,
              title,
              current_snapshot_id
            )
            VALUES (
              CAST(:artifact_id AS uuid),
              CAST(:user_id AS uuid),
              :artifact_type,
              :slug,
              :title,
              CAST(:snapshot_id AS uuid)
            )
          `,
          [
            db.dbParameter("artifact_id", artifact.artifactId),
            db.dbParameter("user_id", userId),
            db.dbParameter("artifact_type", artifact.artifactType),
            db.dbParameter("slug", artifact.slug),
            db.dbParameter("title", artifact.title),
            db.dbParameter("snapshot_id", plan.snapshot.id),
          ],
          transactionId,
        );
      }

      await db.executeStatement(
        `
          INSERT INTO commits (
            id,
            user_id,
            commit_type,
            summary_text,
            user_intent,
            accepted_snapshot_id
          )
          VALUES (
            CAST(:commit_id AS uuid),
            CAST(:user_id AS uuid),
            :commit_type,
            :summary_text,
            :user_intent,
            CAST(:accepted_snapshot_id AS uuid)
          )
        `,
        [
          db.dbParameter("commit_id", plan.commit.id),
          db.dbParameter("user_id", userId),
          db.dbParameter("commit_type", plan.commit.commitType),
          db.dbParameter("summary_text", plan.commit.summaryText),
          db.dbParameter("user_intent", plan.commit.userIntent),
          db.dbParameter("accepted_snapshot_id", plan.snapshot.id),
        ],
        transactionId,
      );

      for (const artifact of plan.artifacts) {
        await db.executeStatement(
          `
            INSERT INTO artifact_versions (
              id,
              artifact_id,
              user_id,
              object_key,
              content_sha256,
              content_text,
              source_commit_id,
              snapshot_id
            )
            VALUES (
              CAST(:version_id AS uuid),
              CAST(:artifact_id AS uuid),
              CAST(:user_id AS uuid),
              :object_key,
              :content_sha256,
              :content_text,
              CAST(:source_commit_id AS uuid),
              CAST(:snapshot_id AS uuid)
            )
          `,
          [
            db.dbParameter("version_id", artifact.versionId),
            db.dbParameter("artifact_id", artifact.artifactId),
            db.dbParameter("user_id", userId),
            db.dbParameter("object_key", artifact.objectKey),
            db.dbParameter("content_sha256", artifact.contentSha256),
            db.dbParameter("content_text", artifact.content),
            db.dbParameter("source_commit_id", plan.commit.id),
            db.dbParameter("snapshot_id", plan.snapshot.id),
          ],
          transactionId,
        );

        await db.executeStatement(
          `
            UPDATE artifacts
            SET current_version_id = CAST(:version_id AS uuid)
            WHERE id = CAST(:artifact_id AS uuid)
          `,
          [
            db.dbParameter("version_id", artifact.versionId),
            db.dbParameter("artifact_id", artifact.artifactId),
          ],
          transactionId,
        );

        await db.executeStatement(
          `
            INSERT INTO commit_artifacts (
              commit_id,
              artifact_id,
              artifact_version_id,
              change_type
            )
            VALUES (
              CAST(:commit_id AS uuid),
              CAST(:artifact_id AS uuid),
              CAST(:artifact_version_id AS uuid),
              'create'
            )
          `,
          [
            db.dbParameter("commit_id", plan.commit.id),
            db.dbParameter("artifact_id", artifact.artifactId),
            db.dbParameter("artifact_version_id", artifact.versionId),
          ],
          transactionId,
        );
      }

      await db.executeStatement(
        `
          UPDATE workspace_snapshots
          SET source_commit_id = CAST(:source_commit_id AS uuid)
          WHERE id = CAST(:snapshot_id AS uuid)
        `,
        [
          db.dbParameter("source_commit_id", plan.commit.id),
          db.dbParameter("snapshot_id", plan.snapshot.id),
        ],
        transactionId,
      );

      await db.executeStatement(
        `
          UPDATE users
          SET current_accepted_snapshot_id = CAST(:snapshot_id AS uuid)
          WHERE id = CAST(:user_id AS uuid)
        `,
        [db.dbParameter("snapshot_id", plan.snapshot.id), db.dbParameter("user_id", userId)],
        transactionId,
      );

      return {
        currentAcceptedSnapshotId: plan.snapshot.id,
        bootstrapped: true,
      };
    });
  }

  return {
    ensureDefaultWorkspace,
  };
}

module.exports = {
  buildInitialWorkspacePlan,
  createWorkspaceBootstrapService,
  DEFAULT_ARTIFACT_TEMPLATES,
  sha256Hex,
};
