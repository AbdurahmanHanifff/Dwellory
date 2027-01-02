import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../supabase/migrations/0016_enforce_media_team_roles.sql", import.meta.url), "utf8");

test("listing media storage writes require owner or accepted non-viewer agency role", () => {
  assert.match(sql, /marketplace_media_object_insert[\s\S]*?member_role in \('admin','manager','agent'\)/);
  assert.match(sql, /marketplace_media_object_update[\s\S]*?member_role in \('admin','manager','agent'\)/);
  assert.match(sql, /marketplace_media_object_delete[\s\S]*?member_role in \('admin','manager','agent'\)/);
});
