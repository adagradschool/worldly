CREATE EXTENSION IF NOT EXISTS pgcrypto;
--;;
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--;;
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text,
  display_name text,
  timezone text NOT NULL DEFAULT 'America/New_York',
  settings_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_email_unique UNIQUE (email)
);
--;;
CREATE TABLE IF NOT EXISTS user_auth_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL,
  subject text NOT NULL,
  email text,
  claims_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_auth_identities_provider_subject_unique UNIQUE (provider, subject)
);
--;;
CREATE INDEX IF NOT EXISTS user_auth_identities_user_id_idx
  ON user_auth_identities (user_id);
--;;
CREATE TABLE IF NOT EXISTS projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug text NOT NULL,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  CONSTRAINT projects_user_slug_unique UNIQUE (user_id, slug),
  CONSTRAINT projects_status_check CHECK (status IN ('active', 'paused', 'archived', 'done'))
);
--;;
CREATE INDEX IF NOT EXISTS projects_user_status_idx
  ON projects (user_id, status);
--;;
CREATE TABLE IF NOT EXISTS workspace_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  object_key text NOT NULL,
  snapshot_sha256 text NOT NULL,
  kind text NOT NULL,
  base_snapshot_id uuid REFERENCES workspace_snapshots(id) ON DELETE SET NULL,
  source_commit_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspace_snapshots_kind_check CHECK (kind IN ('accepted', 'draft')),
  CONSTRAINT workspace_snapshots_user_object_key_unique UNIQUE (user_id, object_key)
);
--;;
CREATE INDEX IF NOT EXISTS workspace_snapshots_user_kind_created_idx
  ON workspace_snapshots (user_id, kind, created_at DESC);
--;;
CREATE TABLE IF NOT EXISTS artifacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  artifact_type text NOT NULL,
  slug text NOT NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  current_version_id uuid,
  current_snapshot_id uuid REFERENCES workspace_snapshots(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  CONSTRAINT artifacts_user_slug_unique UNIQUE (user_id, slug),
  CONSTRAINT artifacts_status_check CHECK (status IN ('active', 'archived', 'deleted'))
);
--;;
CREATE INDEX IF NOT EXISTS artifacts_user_type_status_idx
  ON artifacts (user_id, artifact_type, status);
--;;
CREATE INDEX IF NOT EXISTS artifacts_project_idx
  ON artifacts (project_id);
--;;
CREATE TABLE IF NOT EXISTS commits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_commit_id uuid REFERENCES commits(id) ON DELETE SET NULL,
  ritual_run_id uuid,
  change_set_id uuid,
  commit_type text NOT NULL,
  summary_text text,
  user_intent text,
  accepted_snapshot_id uuid REFERENCES workspace_snapshots(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT commits_commit_type_check CHECK (
    commit_type IN ('capture', 'start', 'stop', 'weekly', 'process', 'checkin', 'journal', 'system')
  )
);
--;;
CREATE INDEX IF NOT EXISTS commits_user_created_idx
  ON commits (user_id, created_at DESC);
--;;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'workspace_snapshots_source_commit_fk'
  ) THEN
    ALTER TABLE workspace_snapshots
      ADD CONSTRAINT workspace_snapshots_source_commit_fk
      FOREIGN KEY (source_commit_id) REFERENCES commits(id) ON DELETE SET NULL;
  END IF;
END;
$$;
--;;
CREATE TABLE IF NOT EXISTS artifact_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  artifact_id uuid NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  object_key text NOT NULL,
  content_sha256 text NOT NULL,
  content_format text NOT NULL DEFAULT 'markdown',
  content_text text NOT NULL,
  content_json jsonb,
  source_commit_id uuid REFERENCES commits(id) ON DELETE SET NULL,
  snapshot_id uuid REFERENCES workspace_snapshots(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT artifact_versions_user_object_key_unique UNIQUE (user_id, object_key)
);
--;;
CREATE INDEX IF NOT EXISTS artifact_versions_artifact_created_idx
  ON artifact_versions (artifact_id, created_at DESC);
--;;
CREATE INDEX IF NOT EXISTS artifact_versions_snapshot_idx
  ON artifact_versions (snapshot_id);
--;;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'artifacts_current_version_fk'
  ) THEN
    ALTER TABLE artifacts
      ADD CONSTRAINT artifacts_current_version_fk
      FOREIGN KEY (current_version_id) REFERENCES artifact_versions(id) ON DELETE SET NULL;
  END IF;
END;
$$;
--;;
CREATE TABLE IF NOT EXISTS input_captures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  raw_text text NOT NULL,
  normalized_text text,
  surface text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
--;;
CREATE INDEX IF NOT EXISTS input_captures_user_created_idx
  ON input_captures (user_id, created_at DESC);
--;;
CREATE TABLE IF NOT EXISTS ritual_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ritual_type text NOT NULL,
  surface text NOT NULL,
  entry_mode text NOT NULL,
  user_intent text,
  status text NOT NULL,
  input_capture_id uuid REFERENCES input_captures(id) ON DELETE SET NULL,
  conversation_artifact_id uuid REFERENCES artifacts(id) ON DELETE SET NULL,
  base_snapshot_id uuid REFERENCES workspace_snapshots(id) ON DELETE SET NULL,
  draft_snapshot_id uuid REFERENCES workspace_snapshots(id) ON DELETE SET NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  summary_text text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ritual_runs_status_check CHECK (
    status IN ('running', 'awaiting_input', 'awaiting_review', 'accepted', 'reset', 'failed', 'cancelled')
  ),
  CONSTRAINT ritual_runs_type_check CHECK (
    ritual_type IN ('capture', 'start', 'stop', 'weekly', 'process', 'checkin', 'journal')
  )
);
--;;
CREATE INDEX IF NOT EXISTS ritual_runs_user_status_started_idx
  ON ritual_runs (user_id, status, started_at DESC);
--;;
CREATE TABLE IF NOT EXISTS agent_run_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ritual_run_id uuid NOT NULL REFERENCES ritual_runs(id) ON DELETE CASCADE,
  sequence_num integer NOT NULL,
  event_type text NOT NULL,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT agent_run_events_run_sequence_unique UNIQUE (ritual_run_id, sequence_num)
);
--;;
CREATE INDEX IF NOT EXISTS agent_run_events_run_created_idx
  ON agent_run_events (ritual_run_id, created_at ASC);
--;;
CREATE TABLE IF NOT EXISTS staged_change_sets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ritual_run_id uuid NOT NULL REFERENCES ritual_runs(id) ON DELETE CASCADE,
  status text NOT NULL,
  summary_text text,
  review_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  base_snapshot_id uuid REFERENCES workspace_snapshots(id) ON DELETE SET NULL,
  proposed_snapshot_id uuid REFERENCES workspace_snapshots(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT staged_change_sets_status_check CHECK (status IN ('open', 'accepted', 'reset', 'expired'))
);
--;;
CREATE INDEX IF NOT EXISTS staged_change_sets_user_status_idx
  ON staged_change_sets (user_id, status, created_at DESC);
--;;
CREATE TABLE IF NOT EXISTS staged_artifact_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  change_set_id uuid NOT NULL REFERENCES staged_change_sets(id) ON DELETE CASCADE,
  artifact_id uuid NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
  change_type text NOT NULL,
  before_version_id uuid REFERENCES artifact_versions(id) ON DELETE SET NULL,
  proposed_version_id uuid REFERENCES artifact_versions(id) ON DELETE SET NULL,
  diff_text text,
  summary_text text,
  review_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT staged_artifact_changes_change_type_check CHECK (
    change_type IN ('create', 'replace', 'append', 'rewrite', 'archive')
  ),
  CONSTRAINT staged_artifact_changes_change_set_artifact_unique UNIQUE (change_set_id, artifact_id)
);
--;;
CREATE INDEX IF NOT EXISTS staged_artifact_changes_change_set_idx
  ON staged_artifact_changes (change_set_id, created_at ASC);
--;;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'commits_ritual_run_fk'
  ) THEN
    ALTER TABLE commits
      ADD CONSTRAINT commits_ritual_run_fk
      FOREIGN KEY (ritual_run_id) REFERENCES ritual_runs(id) ON DELETE SET NULL;
  END IF;
END;
$$;
--;;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'commits_change_set_fk'
  ) THEN
    ALTER TABLE commits
      ADD CONSTRAINT commits_change_set_fk
      FOREIGN KEY (change_set_id) REFERENCES staged_change_sets(id) ON DELETE SET NULL;
  END IF;
END;
$$;
--;;
CREATE TABLE IF NOT EXISTS commit_artifacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  commit_id uuid NOT NULL REFERENCES commits(id) ON DELETE CASCADE,
  artifact_id uuid NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
  artifact_version_id uuid REFERENCES artifact_versions(id) ON DELETE SET NULL,
  change_type text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT commit_artifacts_change_type_check CHECK (
    change_type IN ('create', 'replace', 'append', 'rewrite', 'archive')
  ),
  CONSTRAINT commit_artifacts_commit_artifact_unique UNIQUE (commit_id, artifact_id)
);
--;;
CREATE INDEX IF NOT EXISTS commit_artifacts_commit_idx
  ON commit_artifacts (commit_id);
--;;
CREATE INDEX IF NOT EXISTS artifact_versions_content_search_idx
  ON artifact_versions
  USING gin (to_tsvector('english', coalesce(content_text, '')));
--;;
CREATE INDEX IF NOT EXISTS commits_summary_search_idx
  ON commits
  USING gin (to_tsvector('english', coalesce(summary_text, '')));
--;;
CREATE INDEX IF NOT EXISTS input_captures_search_idx
  ON input_captures
  USING gin (to_tsvector('english', coalesce(raw_text, '') || ' ' || coalesce(normalized_text, '')));
--;;
DROP TRIGGER IF EXISTS set_users_updated_at ON users;
--;;
CREATE TRIGGER set_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--;;
DROP TRIGGER IF EXISTS set_user_auth_identities_updated_at ON user_auth_identities;
--;;
CREATE TRIGGER set_user_auth_identities_updated_at
BEFORE UPDATE ON user_auth_identities
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--;;
DROP TRIGGER IF EXISTS set_projects_updated_at ON projects;
--;;
CREATE TRIGGER set_projects_updated_at
BEFORE UPDATE ON projects
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--;;
DROP TRIGGER IF EXISTS set_artifacts_updated_at ON artifacts;
--;;
CREATE TRIGGER set_artifacts_updated_at
BEFORE UPDATE ON artifacts
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--;;
DROP TRIGGER IF EXISTS set_ritual_runs_updated_at ON ritual_runs;
--;;
CREATE TRIGGER set_ritual_runs_updated_at
BEFORE UPDATE ON ritual_runs
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--;;
DROP TRIGGER IF EXISTS set_staged_change_sets_updated_at ON staged_change_sets;
--;;
CREATE TRIGGER set_staged_change_sets_updated_at
BEFORE UPDATE ON staged_change_sets
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
