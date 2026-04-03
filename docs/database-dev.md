# Database Dev Setup

## Deliverable

The project now has a working development database in `us-east-1`.

Created resources:

- stack: `WorldlyDb-dev`
- engine: `Aurora PostgreSQL Serverless v2`
- cluster identifier: `worldly-dev-db`
- database name: `worldly`
- Data API: enabled
- snapshot bucket: `worldly-dev-654654240130-snapshots`

Resource values:

- cluster ARN:
  `arn:aws:rds:us-east-1:654654240130:cluster:worldly-dev-db`
- secret ARN:
  `arn:aws:secretsmanager:us-east-1:654654240130:secret:WorldlyDbdevWorldlyDatabase-v1bEewbtPqkf-Jpx16h`

AWS account:

- account id: `654654240130`
- region: `us-east-1`

## CRUD Lambda Wiring

The deployed CRUD Lambda now receives:

```env
DATABASE_CLUSTER_ARN=arn:aws:rds:us-east-1:654654240130:cluster:worldly-dev-db
DATABASE_SECRET_ARN=arn:aws:secretsmanager:us-east-1:654654240130:secret:WorldlyDbdevWorldlyDatabase-v1bEewbtPqkf-Jpx16h
DATABASE_NAME=worldly
SNAPSHOT_BUCKET_NAME=worldly-dev-654654240130-snapshots
```

The Lambda role has:

- `rds-data` access for the cluster
- `secretsmanager:GetSecretValue` access for the cluster secret
- `s3:GetObject` / `s3:PutObject` access for the snapshot bucket

## Smoke Test

Data API verified:

```sql
select 1 as ok;
```

Result: success.

Schema applied:

- migration: `db/migrations/0001_init.sql`
- migration: `db/migrations/0002_user_current_snapshot.sql`
- apply script: `db/apply-migration.sh`

Tables created:

- `users`
- `user_auth_identities`
- `projects`
- `workspace_snapshots`
- `artifacts`
- `artifact_versions`
- `input_captures`
- `ritual_runs`
- `agent_run_events`
- `staged_change_sets`
- `staged_artifact_changes`
- `commits`
- `commit_artifacts`

## Live Verification

Verified live:

- `GET /me` upserts a real user and bootstraps:
  - default `today`, `inbox`, and `preferences` artifacts
  - a real accepted workspace snapshot in S3
  - artifact version rows tied to that snapshot
- `GET /state/home` returns the bootstrapped documents from Postgres extracts
- `POST /ritual-runs` persists real runs with `base_snapshot_id`
- runtime endpoints can append `agent_run_events` and update `ritual_runs.status`

## Notes

- The cluster currently uses the account's default VPC public subnets for simplicity in dev.
  That is acceptable for now because the CRUD path uses the Data API rather than a direct DB
  connection, but it should be tightened later when network topology becomes first-class.
