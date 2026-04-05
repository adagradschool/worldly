"use strict";

const ALLOWED_RUNTIME_STATUSES = new Set(["running", "awaiting_input", "awaiting_review", "failed", "cancelled"]);

function normalizeRuntimeStatusInput(body) {
  const status = body.status;
  if (!ALLOWED_RUNTIME_STATUSES.has(status)) {
    throw new Error("invalid_runtime_status");
  }

  return {
    status,
    summaryText: typeof body.summaryText === "string" ? body.summaryText.trim() || null : null,
  };
}

function createRuntimeRunsService(db) {
  async function getRuntimeBootstrap({ userId, runId }) {
    return db.firstRecordAsObject(
      await db.executeStatement(
        `
          SELECT
            r.id,
            r.user_id,
            r.ritual_type,
            r.surface,
            r.entry_mode,
            r.user_intent,
            r.status,
            r.base_snapshot_id,
            r.conversation_artifact_id,
            r.started_at,
            s.object_key AS base_snapshot_object_key,
            s.snapshot_sha256 AS base_snapshot_sha256
          FROM ritual_runs r
          LEFT JOIN workspace_snapshots s ON s.id = r.base_snapshot_id
          WHERE r.id = CAST(:run_id AS uuid)
            AND r.user_id = CAST(:user_id AS uuid)
          LIMIT 1
        `,
        [db.dbParameter("run_id", runId), db.dbParameter("user_id", userId)],
      ),
    );
  }

  async function updateRunStatus({ userId, runId, status, summaryText }) {
    return db.firstRecordAsObject(
      await db.executeStatement(
        `
          UPDATE ritual_runs
          SET
            status = :status,
            summary_text = COALESCE(:summary_text, summary_text),
            completed_at = CASE
              WHEN :status IN ('failed', 'cancelled') THEN COALESCE(completed_at, now())
              ELSE completed_at
            END
          WHERE id = CAST(:run_id AS uuid)
            AND user_id = CAST(:user_id AS uuid)
          RETURNING id, user_id, ritual_type, status, summary_text, completed_at, updated_at
        `,
        [
          db.dbParameter("status", status),
          db.dbParameter("summary_text", summaryText),
          db.dbParameter("run_id", runId),
          db.dbParameter("user_id", userId),
        ],
      ),
    );
  }

  return {
    getRuntimeBootstrap,
    updateRunStatus,
  };
}

module.exports = {
  createRuntimeRunsService,
  normalizeRuntimeStatusInput,
};
