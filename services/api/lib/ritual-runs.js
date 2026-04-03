"use strict";

const ALLOWED_RITUAL_TYPES = new Set(["capture", "start", "stop", "weekly", "process", "checkin", "journal"]);
const ALLOWED_ENTRY_MODES = new Set(["button", "shortcut", "freeform", "system"]);
const ALLOWED_SURFACES = new Set(["home", "today", "project", "history", "journal", "system"]);

function normalizeRitualRunInput(body) {
  const ritualType = body.ritualType ?? "capture";
  const entryMode = body.entryMode ?? "freeform";
  const surface = body.surface ?? "home";

  if (!ALLOWED_RITUAL_TYPES.has(ritualType)) {
    throw new Error("invalid_ritual_type");
  }
  if (!ALLOWED_ENTRY_MODES.has(entryMode)) {
    throw new Error("invalid_entry_mode");
  }
  if (!ALLOWED_SURFACES.has(surface)) {
    throw new Error("invalid_surface");
  }

  return {
    ritualType,
    entryMode,
    surface,
    userIntent: typeof body.userIntent === "string" ? body.userIntent.trim() || null : null,
  };
}

function createRitualRunsService(db) {
  async function createRitualRun({ userId, ritualType, entryMode, surface, userIntent }) {
    return db.firstRecordAsObject(
      await db.executeStatement(
        `
          INSERT INTO ritual_runs (
            user_id,
            ritual_type,
            surface,
            entry_mode,
            user_intent,
            base_snapshot_id,
            status
          )
          SELECT
            u.id,
            :ritual_type,
            :surface,
            :entry_mode,
            :user_intent,
            u.current_accepted_snapshot_id,
            'running'
          FROM users u
          WHERE u.id = CAST(:user_id AS uuid)
          RETURNING id, ritual_type, surface, entry_mode, user_intent, base_snapshot_id, status, started_at
        `,
        [
          db.dbParameter("user_id", userId),
          db.dbParameter("ritual_type", ritualType),
          db.dbParameter("surface", surface),
          db.dbParameter("entry_mode", entryMode),
          db.dbParameter("user_intent", userIntent),
        ],
      ),
    );
  }

  async function getRitualRunById({ userId, runId }) {
    return db.firstRecordAsObject(
      await db.executeStatement(
        `
          SELECT
            id,
            user_id,
            ritual_type,
            surface,
            entry_mode,
            user_intent,
            status,
            started_at,
            completed_at,
            summary_text
          FROM ritual_runs
          WHERE user_id = CAST(:user_id AS uuid) AND id = CAST(:run_id AS uuid)
          LIMIT 1
        `,
        [db.dbParameter("user_id", userId), db.dbParameter("run_id", runId)],
      ),
    );
  }

  return {
    createRitualRun,
    getRitualRunById,
  };
}

module.exports = {
  createRitualRunsService,
  normalizeRitualRunInput,
};
