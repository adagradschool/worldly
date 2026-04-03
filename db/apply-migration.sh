#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "usage: $0 path/to/migration.sql" >&2
  exit 1
fi

if [[ -z "${AWS_PROFILE:-}" ]]; then
  export AWS_PROFILE=worldly-admin
fi

RESOURCE_ARN="${DATABASE_CLUSTER_ARN:-}"
SECRET_ARN="${DATABASE_SECRET_ARN:-}"
DATABASE_NAME="${DATABASE_NAME:-worldly}"
MIGRATION_PATH="$1"

if [[ -z "$RESOURCE_ARN" || -z "$SECRET_ARN" ]]; then
  echo "DATABASE_CLUSTER_ARN and DATABASE_SECRET_ARN must be set" >&2
  exit 1
fi

if [[ ! -f "$MIGRATION_PATH" ]]; then
  echo "migration file not found: $MIGRATION_PATH" >&2
  exit 1
fi

tmpdir="$(mktemp -d)"
cleanup() {
  rm -rf "$tmpdir"
}
trap cleanup EXIT

awk -v outdir="$tmpdir" '
  BEGIN { n = 0 }
  /^--;;[[:space:]]*$/ {
    if (length(sql) > 0) {
      n++
      path = sprintf("%s/%03d.sql", outdir, n)
      print sql > path
      close(path)
      sql = ""
    }
    next
  }
  {
    sql = sql $0 "\n"
  }
  END {
    if (length(sql) > 0) {
      n++
      path = sprintf("%s/%03d.sql", outdir, n)
      print sql > path
      close(path)
    }
  }
' "$MIGRATION_PATH"

for statement in "$tmpdir"/*.sql; do
  sql="$(cat "$statement")"
  if [[ -z "${sql//[$'\t\r\n ']/}" ]]; then
    continue
  fi

  echo "applying $(basename "$statement")"
  aws rds-data execute-statement \
    --resource-arn "$RESOURCE_ARN" \
    --secret-arn "$SECRET_ARN" \
    --database "$DATABASE_NAME" \
    --sql "$sql" \
    >/dev/null
done

echo "migration applied: $MIGRATION_PATH"
