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
    const commits = db.recordsAsObjects(
      await db.executeStatement(
        `
          SELECT c.id, c.commit_type, c.summary_text, c.created_at, c.ritual_run_id
          FROM commits c
          WHERE c.user_id = CAST(:user_id AS uuid)
          ORDER BY c.created_at DESC
          LIMIT 50
        `,
        [db.dbParameter("user_id", userId)],
      ),
    );

    const commitsWithFiles = [];
    for (const commit of commits) {
      const touchedArtifacts = db.recordsAsObjects(
        await db.executeStatement(
          `
            SELECT ca.artifact_version_id, av.content_text, a.slug, a.title
            FROM commit_artifacts ca
            JOIN artifact_versions av ON av.id = ca.artifact_version_id
            JOIN artifacts a ON a.id = av.artifact_id
            WHERE ca.commit_id = CAST(:commit_id AS uuid)
          `,
          [db.dbParameter("commit_id", commit.id)],
        ),
      );

      commitsWithFiles.push({
        id: commit.id,
        commitType: commit.commit_type,
        summary: commit.summary_text,
        createdAt: commit.created_at,
        touchedFiles: touchedArtifacts.map((a) => a.slug),
      });
    }

    return { commits: commitsWithFiles };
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

  return {
    getHomeState,
    getProjectsState,
    getHistoryState,
    getJournalState,
  };
}

module.exports = {
  createStateService,
};
