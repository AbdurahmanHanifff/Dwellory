#!/bin/sh
# Applies every migration to an empty PostgreSQL database, then runs the isolation checks.
# Connection comes from the standard PG* environment variables.
set -e
cd "$(dirname "$0")/../.."
for file in tests/db/stub.sql supabase/migrations/*.sql tests/db/rls.sql; do
  psql -q -v ON_ERROR_STOP=1 -f "$file" >/dev/null
done
echo "Database checks passed"
