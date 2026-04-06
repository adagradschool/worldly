"use strict";

const crypto = require("node:crypto");

function createChangeSetsService(db) {
  async function getLatestCommitId({ userId, transactionId }) {
    const latest = db.firstRecordAsObject(
      await db.executeStatement(
        `
          SELECT id
          FROM commits
          WHERE user_id = CAST(:user_id AS uuid)
          ORDER BY created_at DESC
          LIMIT 1
        `,
        [db.dbParameter("user_id", userId)],
        transactionId,
      ),
    );

    return latest?.id ?? null;
  }

  async function acceptChangeSet({ userId, changeSetId }) {
    return db.withTransaction(async (transactionId) => {
      const existing = db.firstRecordAsObject(
        await db.executeStatement(
          `
            SELECT
              scs.id,
              scs.ritual_run_id,
              scs.status,
              scs.summary_text,
              scs.base_snapshot_id,
              scs.proposed_snapshot_id,
              rr.ritual_type,
              rr.user_intent,
              rr.draft_snapshot_id
            FROM staged_change_sets scs
            JOIN ritual_runs rr ON rr.id = scs.ritual_run_id
            WHERE scs.user_id = CAST(:user_id AS uuid)
              AND scs.id = CAST(:change_set_id AS uuid)
            LIMIT 1
            FOR UPDATE
          `,
          [db.dbParameter("user_id", userId), db.dbParameter("change_set_id", changeSetId)],
          transactionId,
        ),
      );

      if (!existing) {
        return null;
      }

      if (existing.status !== "open") {
        throw new Error("invalid_change_set_status");
      }

      const proposedSnapshotId = existing.proposed_snapshot_id;
      if (!proposedSnapshotId) {
        throw new Error("missing_proposed_snapshot");
      }

      const commitId = crypto.randomUUID();
      const parentCommitId = await getLatestCommitId({ userId, transactionId });

      await db.executeStatement(
        `
          UPDATE workspace_snapshots
          SET kind = 'accepted'
          WHERE id = CAST(:snapshot_id AS uuid)
            AND user_id = CAST(:user_id AS uuid)
        `,
        [
          db.dbParameter("snapshot_id", proposedSnapshotId),
          db.dbParameter("user_id", userId),
        ],
        transactionId,
      );

      await db.executeStatement(
        `
          UPDATE users
          SET current_accepted_snapshot_id = CAST(:snapshot_id AS uuid)
          WHERE id = CAST(:user_id AS uuid)
        `,
        [db.dbParameter("snapshot_id", proposedSnapshotId), db.dbParameter("user_id", userId)],
        transactionId,
      );

      await db.executeStatement(
        `
          UPDATE artifacts
          SET current_snapshot_id = CAST(:snapshot_id AS uuid)
          WHERE user_id = CAST(:user_id AS uuid)
            AND status = 'active'
        `,
        [db.dbParameter("snapshot_id", proposedSnapshotId), db.dbParameter("user_id", userId)],
        transactionId,
      );

      const artifactChanges = db.recordsAsObjects(
        await db.executeStatement(
          `
            SELECT artifact_id, proposed_version_id, change_type
            FROM staged_artifact_changes
            WHERE change_set_id = CAST(:change_set_id AS uuid)
            ORDER BY created_at ASC
          `,
          [db.dbParameter("change_set_id", changeSetId)],
          transactionId,
        ),
      );

      // Update artifact current versions (before commit insert — no FK dependency)
      for (const change of artifactChanges) {
        if (change.proposed_version_id) {
          await db.executeStatement(
            `
              UPDATE artifacts
              SET current_version_id = CAST(:version_id AS uuid)
              WHERE id = CAST(:artifact_id AS uuid)
            `,
            [
              db.dbParameter("version_id", change.proposed_version_id),
              db.dbParameter("artifact_id", change.artifact_id),
            ],
            transactionId,
          );
        }
      }

      const commitParams = [
        db.dbParameter("commit_id", commitId),
        db.dbParameter("user_id", userId),
        db.dbParameter("ritual_run_id", existing.ritual_run_id),
        db.dbParameter("change_set_id", changeSetId),
        db.dbParameter("commit_type", existing.ritual_type),
        db.dbParameter("summary_text", existing.summary_text),
        db.dbParameter("user_intent", existing.user_intent),
        db.dbParameter("accepted_snapshot_id", proposedSnapshotId),
      ];
      if (parentCommitId) {
        commitParams.push(db.dbParameter("parent_commit_id", parentCommitId));
      }

      await db.executeStatement(
        `
          INSERT INTO commits (
            id,
            user_id,
            parent_commit_id,
            ritual_run_id,
            change_set_id,
            commit_type,
            summary_text,
            user_intent,
            accepted_snapshot_id
          )
          VALUES (
            CAST(:commit_id AS uuid),
            CAST(:user_id AS uuid),
            ${parentCommitId ? "CAST(:parent_commit_id AS uuid)" : "NULL"},
            CAST(:ritual_run_id AS uuid),
            CAST(:change_set_id AS uuid),
            :commit_type,
            :summary_text,
            :user_intent,
            CAST(:accepted_snapshot_id AS uuid)
          )
        `,
        commitParams,
        transactionId,
      );

      for (const change of artifactChanges) {
        await db.executeStatement(
          `
            INSERT INTO commit_artifacts (
              id,
              commit_id,
              artifact_id,
              artifact_version_id,
              change_type
            )
            VALUES (
              CAST(:id AS uuid),
              CAST(:commit_id AS uuid),
              CAST(:artifact_id AS uuid),
              CAST(:artifact_version_id AS uuid),
              :change_type
            )
          `,
          [
            db.dbParameter("id", crypto.randomUUID()),
            db.dbParameter("commit_id", commitId),
            db.dbParameter("artifact_id", change.artifact_id),
            db.dbParameter("artifact_version_id", change.proposed_version_id),
            db.dbParameter("change_type", change.change_type),
          ],
          transactionId,
        );
      }

      // Link snapshot and artifact versions to commit (must happen after commit insert)
      await db.executeStatement(
        `
          UPDATE workspace_snapshots
          SET source_commit_id = CAST(:commit_id AS uuid)
          WHERE id = CAST(:snapshot_id AS uuid)
        `,
        [
          db.dbParameter("commit_id", commitId),
          db.dbParameter("snapshot_id", proposedSnapshotId),
        ],
        transactionId,
      );

      for (const change of artifactChanges) {
        if (change.proposed_version_id) {
          await db.executeStatement(
            `
              UPDATE artifact_versions
              SET source_commit_id = CAST(:commit_id AS uuid)
              WHERE id = CAST(:version_id AS uuid)
            `,
            [
              db.dbParameter("commit_id", commitId),
              db.dbParameter("version_id", change.proposed_version_id),
            ],
            transactionId,
          );
        }
      }

      const updated = db.firstRecordAsObject(
        await db.executeStatement(
          `
            UPDATE staged_change_sets
            SET status = 'accepted'
            WHERE id = CAST(:change_set_id AS uuid)
            RETURNING id, ritual_run_id, status, updated_at
          `,
          [db.dbParameter("change_set_id", changeSetId)],
          transactionId,
        ),
      );

      await db.executeStatement(
        `
          UPDATE ritual_runs
          SET
            status = 'accepted',
            draft_snapshot_id = CAST(:draft_snapshot_id AS uuid),
            summary_text = COALESCE(summary_text, :summary_text),
            completed_at = COALESCE(completed_at, now())
          WHERE id = CAST(:ritual_run_id AS uuid)
        `,
        [
          db.dbParameter("draft_snapshot_id", proposedSnapshotId),
          db.dbParameter("summary_text", existing.summary_text),
          db.dbParameter("ritual_run_id", existing.ritual_run_id),
        ],
        transactionId,
      );

      return {
        ...updated,
        commit_id: commitId,
        accepted_snapshot_id: proposedSnapshotId,
      };
    });
  }

  async function resetChangeSet({ userId, changeSetId }) {
    return db.withTransaction(async (transactionId) => {
      const existing = db.firstRecordAsObject(
        await db.executeStatement(
          `
            SELECT id, ritual_run_id, status
            FROM staged_change_sets
            WHERE user_id = CAST(:user_id AS uuid)
              AND id = CAST(:change_set_id AS uuid)
            LIMIT 1
            FOR UPDATE
          `,
          [db.dbParameter("user_id", userId), db.dbParameter("change_set_id", changeSetId)],
          transactionId,
        ),
      );

      if (!existing) {
        return null;
      }

      if (existing.status !== "open") {
        throw new Error("invalid_change_set_status");
      }

      const updated = db.firstRecordAsObject(
        await db.executeStatement(
          `
            UPDATE staged_change_sets
            SET status = 'reset'
            WHERE id = CAST(:change_set_id AS uuid)
            RETURNING id, ritual_run_id, status, updated_at
          `,
          [db.dbParameter("change_set_id", changeSetId)],
          transactionId,
        ),
      );

      await db.executeStatement(
        `
          UPDATE ritual_runs
          SET
            status = 'reset',
            completed_at = COALESCE(completed_at, now())
          WHERE id = CAST(:ritual_run_id AS uuid)
        `,
        [db.dbParameter("ritual_run_id", updated.ritual_run_id)],
        transactionId,
      );

      return updated;
    });
  }

  return {
    acceptChangeSet,
    resetChangeSet,
  };
}

module.exports = {
  createChangeSetsService,
};
