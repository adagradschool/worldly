"use strict";

function createChangeSetsService(db) {
  async function transitionChangeSet({ userId, changeSetId, targetStatus }) {
    return db.withTransaction(async (transactionId) => {
      const existing = db.firstRecordAsObject(
        await db.executeStatement(
          `
            SELECT id, ritual_run_id, status
            FROM staged_change_sets
            WHERE user_id = CAST(:user_id AS uuid)
              AND id = CAST(:change_set_id AS uuid)
            LIMIT 1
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
            SET status = :status
            WHERE id = CAST(:change_set_id AS uuid)
            RETURNING id, ritual_run_id, status, updated_at
          `,
          [db.dbParameter("status", targetStatus), db.dbParameter("change_set_id", changeSetId)],
          transactionId,
        ),
      );

      await db.executeStatement(
        `
          UPDATE ritual_runs
          SET
            status = :status,
            completed_at = COALESCE(completed_at, now())
          WHERE id = CAST(:ritual_run_id AS uuid)
        `,
        [
          db.dbParameter("status", targetStatus),
          db.dbParameter("ritual_run_id", updated.ritual_run_id),
        ],
        transactionId,
      );

      return updated;
    });
  }

  return {
    acceptChangeSet({ userId, changeSetId }) {
      return transitionChangeSet({ userId, changeSetId, targetStatus: "accepted" });
    },
    resetChangeSet({ userId, changeSetId }) {
      return transitionChangeSet({ userId, changeSetId, targetStatus: "reset" });
    },
  };
}

module.exports = {
  createChangeSetsService,
};
