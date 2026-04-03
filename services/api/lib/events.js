"use strict";

function parsePayload(value) {
  if (typeof value !== "string") {
    return value ?? {};
  }

  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function createEventsService(db) {
  async function getRunEvents({ userId, runId }) {
    const rows = db.recordsAsObjects(
      await db.executeStatement(
        `
          SELECT
            e.id,
            e.sequence_num,
            e.event_type,
            e.payload_json,
            e.created_at
          FROM agent_run_events e
          JOIN ritual_runs r ON r.id = e.ritual_run_id
          WHERE r.user_id = CAST(:user_id AS uuid)
            AND r.id = CAST(:run_id AS uuid)
          ORDER BY e.sequence_num ASC, e.created_at ASC
        `,
        [db.dbParameter("user_id", userId), db.dbParameter("run_id", runId)],
      ),
    );

    return rows.map((row) => ({
      ...row,
      payload_json: parsePayload(row.payload_json),
    }));
  }

  async function appendRunEvent({ userId, runId, eventType, payload }) {
    return db.withTransaction(async (transactionId) => {
      const run = db.firstRecordAsObject(
        await db.executeStatement(
          `
            SELECT id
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

      const lastEvent = db.firstRecordAsObject(
        await db.executeStatement(
          `
            SELECT sequence_num
            FROM agent_run_events
            WHERE ritual_run_id = CAST(:run_id AS uuid)
            ORDER BY sequence_num DESC
            LIMIT 1
          `,
          [db.dbParameter("run_id", runId)],
          transactionId,
        ),
      );

      const sequenceNum = lastEvent ? Number(lastEvent.sequence_num) + 1 : 1;

      const row = db.firstRecordAsObject(
        await db.executeStatement(
          `
            INSERT INTO agent_run_events (
              ritual_run_id,
              sequence_num,
              event_type,
              payload_json
            )
            VALUES (
              CAST(:run_id AS uuid),
              :sequence_num,
              :event_type,
              CAST(:payload_json AS jsonb)
            )
            RETURNING id, sequence_num, event_type, payload_json, created_at
          `,
          [
            db.dbParameter("run_id", runId),
            db.dbParameter("sequence_num", sequenceNum),
            db.dbParameter("event_type", eventType),
            db.dbParameter("payload_json", JSON.stringify(payload ?? {})),
          ],
          transactionId,
        ),
      );

      return row
        ? {
            ...row,
            payload_json: parsePayload(row.payload_json),
          }
        : null;
    });
  }

  return {
    appendRunEvent,
    getRunEvents,
  };
}

module.exports = {
  createEventsService,
};
