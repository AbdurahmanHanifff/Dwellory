import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../supabase/functions/marketplace-moderate/index.ts", import.meta.url), "utf8");
const client = await readFile(new URL("../src/Marketplace.jsx", import.meta.url), "utf8");

test("moderation endpoint requires a confirmed server-authorized administrator", () => {
  assert.match(source, /user\.app_metadata\?\.role !== "admin"/);
  assert.match(source, /user\.email_confirmed_at/);
  assert.match(source, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(source, /auth\.getUser\(accessToken\)/);
});

test("only queued listings and pending media can be moderated", () => {
  assert.match(source, /\.eq\("status", "pending_review"\)/);
  assert.match(source, /\.eq\("moderation_status", "pending"\)/);
  assert.match(source, /action === "approve_listing"/);
  assert.match(source, /action === "approve_media"/);
  assert.match(source, /action === "resolve_report"/);
  assert.match(source, /action === "dismiss_report"/);
  assert.match(source, /createSignedUrl\(item\.object_path, 600\)/);
});

test("service-role credentials never enter the browser bundle", () => {
  assert.doesNotMatch(client, /SUPABASE_SERVICE_ROLE_KEY|service_role_key/i);
  assert.match(client, /functions\.invoke\("marketplace-moderate"/);
});

test("listing reports are reviewed only by the administrator moderation endpoint", () => {
  assert.match(source, /marketplace_reports/);
  assert.match(source, /action === "resolve_report"/);
  assert.match(source, /action === "dismiss_report"/);
  assert.match(client, /marketplace_reports/);
  assert.match(client, /Report this listing/);
});
