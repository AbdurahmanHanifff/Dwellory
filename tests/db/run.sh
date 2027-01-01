#!/bin/sh
# Applies every migration to an empty PostgreSQL database, then runs the isolation checks.
# Connection comes from the standard PG* environment variables.
set -e
cd "$(dirname "$0")/../.."
for file in tests/db/stub.sql supabase/migrations/*.sql; do
  psql -q -v ON_ERROR_STOP=1 -f "$file" >/dev/null
done
# Supabase's service_role bypasses RLS and has full table privileges; mirror that in the test stand-in.
psql -q -v ON_ERROR_STOP=1 -c "grant all on all tables in schema public to service_role; grant all on all sequences in schema public to service_role; grant all on storage.objects, storage.buckets to service_role; grant all on all sequences in schema storage to service_role;" >/dev/null
psql -q -v ON_ERROR_STOP=1 -f tests/db/rls.sql >/dev/null
echo "Database checks passed"
