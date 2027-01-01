-- Global property marketplace foundation. Kept separate from private property-management data.
-- Country/currency values are ISO codes; local workflows and fields remain configurable.
create table public.marketplace_organizations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete restrict,
  name text not null check (length(trim(name)) between 2 and 160),
  organization_type text not null default 'agency'
    check (organization_type in ('agency','developer','property_manager','other')),
  website text check (website is null or (length(website) <= 300 and website ~ '^https://')),
  description text not null default '' check (length(description) <= 3000),
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified','pending','verified','rejected','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.marketplace_organization_members (
  organization_id uuid not null references public.marketplace_organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  member_role text not null default 'agent' check (member_role in ('admin','manager','agent','viewer')),
  invited_by uuid references auth.users(id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (organization_id,user_id)
);

create table public.marketplace_listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references auth.users(id) on delete restrict,
  organization_id uuid references public.marketplace_organizations(id) on delete set null,
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  region text not null default '' check (length(region) <= 120),
  locality text not null default '' check (length(locality) <= 120),
  address_display text not null default '' check (length(address_display) <= 300),
  location_lat numeric(9,6) check (location_lat between -90 and 90),
  location_lng numeric(9,6) check (location_lng between -180 and 180),
  location_precision text not null default 'approximate'
    check (location_precision in ('hidden','approximate','exact')),
  purpose text not null check (purpose in ('sale','rent','lease','short_stay')),
  property_type text not null check (property_type in ('house','apartment','condo','land','farm','commercial','industrial','mixed_use','other')),
  title text not null check (length(trim(title)) between 8 and 160),
  description text not null default '' check (length(description) <= 12000),
  price_amount numeric(18,2) not null check (price_amount > 0),
  currency_code text not null check (currency_code ~ '^[A-Z]{3}$'),
  price_period text not null default 'total' check (price_period in ('total','monthly','weekly','nightly','yearly','per_sqft','per_acre')),
  bedrooms smallint check (bedrooms between 0 and 100),
  bathrooms numeric(4,1) check (bathrooms between 0 and 100),
  land_area numeric(18,3) check (land_area > 0),
  land_area_unit text check (land_area_unit in ('sqft','sqm','acre','hectare')),
  floor_area numeric(18,3) check (floor_area > 0),
  floor_area_unit text check (floor_area_unit in ('sqft','sqm')),
  features jsonb not null default '{}'::jsonb check (jsonb_typeof(features) = 'object'),
  country_fields jsonb not null default '{}'::jsonb check (jsonb_typeof(country_fields) = 'object'),
  status text not null default 'draft'
    check (status in ('draft','pending_review','published','rejected','sold','rented','archived')),
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified','pending','verified','rejected','suspended')),
  published_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((location_lat is null) = (location_lng is null)),
  check (status <> 'published' or published_at is not null)
);
create policy marketplace_media_update on storage.objects for update to authenticated
using (bucket_id = 'dwellory-listing-media' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (
  bucket_id = 'dwellory-listing-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.marketplace_listings l
    where l.id::text = (storage.foldername(name))[2]
      and l.seller_id = (select auth.uid())
  )
);
create policy marketplace_media_delete on storage.objects for delete to authenticated
using (bucket_id = 'dwellory-listing-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

revoke all on public.marketplace_reports from anon;
