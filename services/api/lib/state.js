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

  return {
    getHomeState,
  };
}

module.exports = {
  createStateService,
};
