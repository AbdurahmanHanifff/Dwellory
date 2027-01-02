import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../supabase/migrations/0015_enforce_marketplace_expiry.sql", import.meta.url), "utf8");

test("public listing reads exclude expired inventory while sellers retain their own records", () => {
  assert.match(sql, /status='published' and \(expires_at is null or expires_at>now\(\)\)/);
  assert.match(sql, /or seller_id=\(select auth\.uid\(\)\)/);
});

test("buyers cannot contact sellers about expired listings", () => {
  assert.match(sql, /marketplace_enquiries_buyer_insert[\s\S]*?l\.status='published'[\s\S]*?l\.expires_at>now\(\)/);
});

test("expired listings cannot be reported as active inventory", () => {
  assert.match(sql, /marketplace_reports_authenticated_insert[\s\S]*?l\.status='published'[\s\S]*?l\.expires_at>now\(\)/);
});
