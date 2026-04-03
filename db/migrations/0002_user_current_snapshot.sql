ALTER TABLE users
  ADD COLUMN IF NOT EXISTS current_accepted_snapshot_id uuid;
--;;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'users_current_accepted_snapshot_fk'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_current_accepted_snapshot_fk
      FOREIGN KEY (current_accepted_snapshot_id) REFERENCES workspace_snapshots(id) ON DELETE SET NULL;
  END IF;
END;
$$;
--;;
CREATE INDEX IF NOT EXISTS users_current_accepted_snapshot_idx
  ON users (current_accepted_snapshot_id);
