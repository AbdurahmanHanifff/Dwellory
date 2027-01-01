import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../supabase/migrations/0013_global_marketplace.sql", import.meta.url), "utf8");

test("global marketplace is country and currency aware without assuming a single market", () => {
  assert.match(sql, /country_code text not null check \(country_code ~ '\^\[A-Z\]\{2\}\$'\)/);
  assert.match(sql, /currency_code text not null check \(currency_code ~ '\^\[A-Z\]\{3\}\$'\)/);
  assert.match(sql, /land_area_unit text check \(land_area_unit in \('sqft','sqm','acre','hectare'\)\)/);
  assert.match(sql, /country_fields jsonb not null default '\{\}'::jsonb/);
});

test("public discovery is limited to published listings and approved media", () => {
  assert.match(sql, /marketplace_listings_public_read[\s\S]*?using \(status='published'\)/);
  assert.match(sql, /marketplace_media_public_read[\s\S]*?moderation_status='approved'[\s\S]*?l\.status='published'/);
});

test("public listing projection hides seller identifiers and exact coordinates", () => {
  const viewStart = sql.indexOf("create view public.marketplace_public_listings");
  const viewEnd = sql.indexOf(";", viewStart);
  const view = viewStart >= 0 && viewEnd >= 0 ? sql.slice(viewStart, viewEnd) : "";
  assert.ok(view, "public listing projection must exist");
  assert.doesNotMatch(view, /seller_id/);
  assert.match(view, /case when location_precision='exact' then location_lat else null end/);
  assert.match(view, /case when location_precision='exact' then location_lng else null end/);
  assert.ok(sql.includes("grant select on public.marketplace_public_listings"));
});
test("public media projection omits seller identifiers and excludes unapproved or expired media", () => {
  const start = sql.indexOf("create view public.marketplace_public_listing_media");
  const end = sql.indexOf(";", start);
  const view = start >= 0 && end >= 0 ? sql.slice(start, end) : "";
  assert.ok(view, "public media projection must exist");
  const projection = view.slice(0, view.indexOf("from public.marketplace_listing_media"));
  assert.doesNotMatch(projection, /seller_id|moderation_status/);
  assert.match(view, /m.moderation_status='approved'/);
  assert.match(view, /l.status='published'/);
  assert.ok(sql.includes("grant select on public.marketplace_public_listings,public.marketplace_public_listing_media to anon"));
});

test("seller cannot self-publish or self-verify listings and organizations", () => {
  assert.match(sql, /Only trusted marketplace moderation can publish listings/);
  assert.match(sql, /Only trusted marketplace moderation can change verification status/);
  assert.match(sql, /tg_op = 'INSERT' and \(new.verification_status <> 'unverified' or new.published_at is not null or new.expires_at is not null\)/);
  assert.match(sql, /Only trusted marketplace moderation can change organization verification/);
  const orgGuardStart=sql.indexOf("create function public.marketplace_guard_organization_verification");
  const orgGuardEnd=sql.indexOf("create trigger marketplace_organizations_trusted_fields",orgGuardStart);
  assert.match(sql.slice(orgGuardStart,orgGuardEnd), /tg_op = 'INSERT' and new.verification_status <> 'unverified'/);
  assert.match(sql, /Only trusted marketplace moderation can approve listing media/);
  assert.match(sql, /Listing media ownership and storage identity cannot be changed/);
  assert.match(sql, /Only the invited member can accept an organization invitation/);
  assert.match(sql, /Organization membership identity cannot be changed/);
  assert.match(sql, /verification_status='unverified'/);
  assert.match(sql, /Members cannot change their own organization role/);
  assert.match(sql, /Enquiry identity and buyer message cannot be changed/);
});

test("buyer, seller and organization data have row-level policies", () => {
  for (const table of [
    "marketplace_organizations", "marketplace_organization_members", "marketplace_listings",
    "marketplace_listing_media", "marketplace_favorites", "marketplace_saved_searches",
    "marketplace_enquiries", "marketplace_reports"
  ]) {
    assert.ok(sql.includes(`alter table public.${table} enable row level security;`), `${table} must enable RLS`);
  }
  assert.match(sql, /marketplace_enquiries_buyer_insert[\s\S]*?buyer_id=\(select auth\.uid\(\)\)/);
  assert.match(sql, /marketplace_enquiries_seller_read[\s\S]*?l\.seller_id=\(select auth\.uid\(\)\)/);
});

test("listing media bucket is private and seller scoped", () => {
  assert.match(sql, /values \('dwellory-listing-media','dwellory-listing-media',false,/);
  assert.ok(sql.includes("and (storage.foldername(name))[1]='listings'"));
  assert.match(sql, /l\.id::text=\(storage\.foldername\(name\)\)\[2\] and l\.seller_id=\(select auth\.uid\(\)\)/);
  assert.match(sql, /marketplace_guard_media_path/);
  assert.doesNotMatch(sql, /service_role\s*key\s*=/i);
});
