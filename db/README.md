# Database

This directory holds the live PostgreSQL schema for Worldly.

Current approach:

- schema is authored as SQL migrations
- migrations are applied through the Aurora Data API
- the development database is documented in `docs/database-dev.md`

## Files

- `migrations/0001_init.sql`
  - full planned v1 schema
- `apply-migration.sh`
  - applies a migration file statement-by-statement through `aws rds-data`

## Usage

Set the Aurora Data API env vars first:

```bash
export AWS_PROFILE=worldly-admin
export DATABASE_CLUSTER_ARN=arn:aws:rds:us-east-1:654654240130:cluster:worldly-dev-db
export DATABASE_SECRET_ARN=arn:aws:secretsmanager:us-east-1:654654240130:secret:WorldlyDbdevWorldlyDatabase-v1bEewbtPqkf-Jpx16h
export DATABASE_NAME=worldly
```

Apply the schema:

```bash
bash db/apply-migration.sh db/migrations/0001_init.sql
```
