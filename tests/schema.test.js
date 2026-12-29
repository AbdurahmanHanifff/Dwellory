import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../supabase/migrations/0001_initial_schema.sql", import.meta.url), "utf8");

function tableBlock(name) {
  const start = sql.indexOf(`create table public.${name} (`);
  assert.notEqual(start, -1, `missing table ${name}`);
  const end = sql.indexOf("\n);", start);
  assert.notEqual(end, -1, `unterminated table ${name}`);
  return sql.slice(start, end);
}

test("lease schema declares the property column used by its composite tenant FK", () => {
  const leases = tableBlock("leases");
  assert.match(leases, /tenant_id uuid not null,/);
  assert.match(leases, /property_id uuid not null,/);
  assert.match(leases, /foreign key \(tenant_id, property_id, owner_id\) references public\.tenants\(id, property_id, owner_id\)/);
});

test("maintenance tenant links must match the selected property and owner", () => {\n  const maintenance = tableBlock("maintenance_requests");\n  assert.match(maintenance, /foreign key \\(tenant_id, property_id, owner_id\\) references public\\.tenants\\(id, property_id, owner_id\\)/);\n});\n\ntest("all tenant data tables enable RLS and define owner-scoped policies", () => {
  for (const name of ["properties", "tenants", "leases", "rent_payments", "maintenance_requests", "expenses"]) {
    assert.match(sql, new RegExp(`alter table public\\.${name} enable row level security;`), `${name} must enable RLS`);
    assert.match(sql, new RegExp(`create policy "[^"]+" on public\\.${name} for all to authenticated using \\(owner_id = \\(select auth\\.uid\\(\\)\\)\\) with check \\(owner_id = \\(select auth\\.uid\\(\\)\\)\\);`), `${name} must have owner-scoped CRUD policy`);
  }
});

test("client-facing SQL does not grant anonymous access or expose service-role secrets", () => {
  assert.match(sql, /revoke all on public\.properties, public\.tenants, public\.leases, public\.rent_payments, public\.maintenance_requests, public\.expenses from anon;/);
  assert.doesNotMatch(sql, /service_role\s*key\s*=/i);
});
