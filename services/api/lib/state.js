"use strict";

function mapArtifactRows(rows) {
  const bySlug = {
    today: null,
    inbox: null,
    preferences: null,
  };

  for (const row of rows) {
    bySlug[row.slug] = {
      artifactId: row.id,
      slug: row.slug,
      title: row.title,
      content: row.content_text ?? null,
      updatedAt: row.updated_at,
    };
  }

  return bySlug;
}

function createStateService(db) {
  async function getHomeState({ userId }) {
    const artifacts = db.recordsAsObjects(
      await db.executeStatement(
        `
          SELECT
            a.id,
            a.slug,
            a.title,
            a.updated_at,
            av.content_text
          FROM artifacts a
          LEFT JOIN artifact_versions av ON av.id = a.current_version_id
          WHERE a.user_id = CAST(:user_id AS uuid)
            AND a.slug IN ('today', 'inbox', 'preferences')
            AND a.status = 'active'
          ORDER BY a.slug ASC
        `,
        [db.dbParameter("user_id", userId)],
      ),
    );

    const activeRun = db.firstRecordAsObject(
      await db.executeStatement(
        `
          SELECT id, ritual_type, status, started_at
          FROM ritual_runs
          WHERE user_id = CAST(:user_id AS uuid)
            AND status IN ('running', 'awaiting_input', 'awaiting_review')
          ORDER BY started_at DESC
          LIMIT 1
        `,
        [db.dbParameter("user_id", userId)],
      ),
    );

    return {
      ...mapArtifactRows(artifacts),
      activeRun: activeRun
        ? {
            id: activeRun.id,
            ritualType: activeRun.ritual_type,
            status: activeRun.status,
            startedAt: activeRun.started_at,
          }
        : null,
    };
  }

  async function getProjectsState({ userId }) {
    const projects = db.recordsAsObjects(
      await db.executeStatement(
        `
          SELECT id, slug, name, status, created_at, updated_at
          FROM projects
          WHERE user_id = CAST(:user_id AS uuid) AND status != 'archived'
          ORDER BY updated_at DESC
        `,
        [db.dbParameter("user_id", userId)],
      ),
    );

    const projectsWithArtifacts = [];
    for (const project of projects) {
      const artifacts = db.recordsAsObjects(
        await db.executeStatement(
          `
            SELECT a.id, a.slug, a.title, a.artifact_type, av.content_text
            FROM artifacts a
            LEFT JOIN artifact_versions av ON av.id = a.current_version_id
            WHERE a.project_id = CAST(:project_id AS uuid) AND a.status = 'active'
          `,
          [db.dbParameter("project_id", project.id)],
        ),
      );

      projectsWithArtifacts.push({
        id: project.id,
        slug: project.slug,
        name: project.name,
        status: project.status,
        createdAt: project.created_at,
        updatedAt: project.updated_at,
        artifacts: artifacts.map((a) => ({
          slug: a.slug,
          title: a.title,
          content: a.content_text ?? null,
        })),
      });
    }

    return { projects: projectsWithArtifacts };
  }

  async function getHistoryState({ userId }) {
    const runs = db.recordsAsObjects(
      await db.executeStatement(
        `
          SELECT
            r.id,
            r.ritual_type,
            r.user_intent,
            r.status,
            r.summary_text,
            r.created_at,
            c.id AS commit_id,
            c.accepted_snapshot_id
          FROM ritual_runs r
          LEFT JOIN commits c ON c.ritual_run_id = r.id
          WHERE r.user_id = CAST(:user_id AS uuid)
          ORDER BY r.created_at DESC
          LIMIT 50
        `,
        [db.dbParameter("user_id", userId)],
      ),
    );

    if (runs.length === 0) return { runs: [] };

    const runIds = runs.map((r) => r.id);
    const placeholders = runIds.map((_, i) => `CAST(:rid_${i} AS uuid)`).join(", ");
    const ridParams = runIds.map((id, i) => db.dbParameter(`rid_${i}`, id));

    const events = db.recordsAsObjects(
      await db.executeStatement(
        `
          SELECT
            e.ritual_run_id,
            e.event_type,
            e.payload_json,
            e.created_at
          FROM agent_run_events e
          WHERE e.ritual_run_id IN (${placeholders})
          ORDER BY e.sequence_num ASC
        `,
        ridParams,
      ),
    );

    const eventsByRun = {};
    for (const event of events) {
      const runId = event.ritual_run_id;
      if (!eventsByRun[runId]) eventsByRun[runId] = [];
      let payload = event.payload_json;
      if (typeof payload === "string") {
        try { payload = JSON.parse(payload); } catch { payload = {}; }
      }
      const etype = event.event_type;
      if (etype === "user_message" || etype === "user_message_sent" || etype === "status_update") {
        eventsByRun[runId].push({
          eventType: etype,
          payload: payload ?? {},
          createdAt: event.created_at,
        });
      }
    }

    return {
      runs: runs.map((r) => ({
        id: r.id,
        ritualType: r.ritual_type,
        userIntent: r.user_intent ?? null,
        status: r.status,
        summary: r.summary_text ?? null,
        createdAt: r.created_at,
        commitId: r.commit_id ?? null,
        snapshotId: r.accepted_snapshot_id ?? null,
        events: eventsByRun[r.id] ?? [],
      })),
    };
  }

  async function getJournalState({ userId }) {
    const entries = db.recordsAsObjects(
      await db.executeStatement(
        `
          SELECT a.id, a.slug, a.title, a.created_at, av.content_text
          FROM artifacts a
          LEFT JOIN artifact_versions av ON av.id = a.current_version_id
          WHERE a.user_id = CAST(:user_id AS uuid)
            AND a.artifact_type = 'journal'
            AND a.status = 'active'
          ORDER BY a.created_at DESC
        `,
        [db.dbParameter("user_id", userId)],
      ),
    );

    return {
      entries: entries.map((e) => ({
        id: e.id,
        slug: e.slug,
        title: e.title,
        content: e.content_text ?? null,
        createdAt: e.created_at,
      })),
    };
  }

  async function restoreSnapshot({ userId, snapshotId }) {
    const snapshot = db.firstRecordAsObject(
      await db.executeStatement(
        `
          SELECT id, object_key, kind
          FROM workspace_snapshots
          WHERE id = CAST(:snapshot_id AS uuid)
            AND user_id = CAST(:user_id AS uuid)
            AND kind = 'accepted'
        `,
        [db.dbParameter("snapshot_id", snapshotId), db.dbParameter("user_id", userId)],
      ),
    );

    if (!snapshot) return null;

    await db.executeStatement(
      `
        UPDATE users
        SET current_accepted_snapshot_id = CAST(:snapshot_id AS uuid)
        WHERE id = CAST(:user_id AS uuid)
      `,
      [db.dbParameter("snapshot_id", snapshotId), db.dbParameter("user_id", userId)],
    );

    return { snapshotId, restored: true };
  }

  async function updateArtifact({ userId, slug, content }) {
    const artifact = db.firstRecordAsObject(
      await db.executeStatement(
        `
          SELECT a.id, a.current_version_id
          FROM artifacts a
          WHERE a.user_id = CAST(:user_id AS uuid)
            AND a.slug = :slug
            AND a.status = 'active'
        `,
        [db.dbParameter("user_id", userId), db.dbParameter("slug", slug)],
      ),
    );

    if (!artifact) return null;

    const crypto = require("node:crypto");
    const versionId = crypto.randomUUID();
    const contentSha = crypto.createHash("sha256").update(content).digest("hex");

    await db.executeStatement(
      `
        INSERT INTO artifact_versions (id, artifact_id, user_id, content_sha256, content_text, object_key)
        VALUES (CAST(:id AS uuid), CAST(:artifact_id AS uuid), CAST(:user_id AS uuid), :sha, :content, :key)
      `,
      [
        db.dbParameter("id", versionId),
        db.dbParameter("artifact_id", artifact.id),
        db.dbParameter("user_id", userId),
        db.dbParameter("sha", contentSha),
        db.dbParameter("content", content),
        db.dbParameter("key", `users/${userId}/artifacts/${artifact.id}/versions/${versionId}.md`),
      ],
    );

    await db.executeStatement(
      `UPDATE artifacts SET current_version_id = CAST(:vid AS uuid) WHERE id = CAST(:aid AS uuid)`,
      [db.dbParameter("vid", versionId), db.dbParameter("aid", artifact.id)],
    );

    return { slug, updated: true };
  }

  return {
    getHomeState,
    getProjectsState,
    getHistoryState,
    getJournalState,
    restoreSnapshot,
    updateArtifact,
  };
}

module.exports = {
  createStateService,
};
