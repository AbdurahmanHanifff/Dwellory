import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("the marketplace address is served by the app", () => {
  const sources = JSON.parse(read("vercel.json")).rewrites.map((r) => r.source);
  assert.ok(sources.includes("/marketplace/") && sources.includes("/marketplace"));
});

test("public listing queries ask only for columns the public view has", () => {
  const view = read("supabase/migrations/0013_global_marketplace.sql")
    .match(/create view public\.marketplace_public_listings[\s\S]*?\nselect ([\s\S]*?)\nfrom /)[1];
  const columns = new Set(view.split(",").map((c) => c.trim()));
  const selects = [...read("src/Marketplace.jsx").matchAll(/from\("marketplace_public_listings"\)\s*\.select\("([^"]+)"/g)];
  assert.ok(selects.length >= 2);
  for (const [, list] of selects) for (const c of list.split(",")) assert.ok(columns.has(c), c);
});
