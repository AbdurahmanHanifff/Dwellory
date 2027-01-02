import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
const headers = new Map(config.headers.find((entry) => entry.source === "/(.*)").headers.map(({ key, value }) => [key, value]));

test("deployment security policy blocks script injection and framing", () => {
  const policy = headers.get("Content-Security-Policy");
  assert.ok(policy);
  assert.match(policy, /script-src 'self'(?:;| )/);
  assert.doesNotMatch(policy, /script-src[^;]*unsafe-inline/);
  assert.match(policy, /object-src 'none'/);
  assert.match(policy, /base-uri 'self'/);
  assert.match(policy, /form-action 'self'/);
  assert.match(policy, /frame-ancestors 'none'/);
  assert.equal(headers.get("X-Frame-Options"), "DENY");
  assert.match(headers.get("Strict-Transport-Security"), /max-age=31536000/);
  assert.doesNotMatch(headers.get("Strict-Transport-Security"), /includeSubDomains/i);
  assert.equal(headers.get("X-Content-Type-Options"), "nosniff");
});

test("browser environment example contains only public Supabase configuration", async () => {
  const example = await readFile(new URL("../.env.example", import.meta.url), "utf8");
  assert.match(example, /^VITE_SUPABASE_URL=$/m);
  assert.match(example, /^VITE_SUPABASE_PUBLISHABLE_KEY=$/m);
  assert.doesNotMatch(example, /^VITE_[A-Z0-9_]*(?:SERVICE_ROLE|SECRET|DATABASE_PASSWORD)[A-Z0-9_]*=/mi);
});
