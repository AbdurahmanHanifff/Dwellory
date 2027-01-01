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
  check (status <> 'published' or published_at is not null),
  check (organization_id is null or exists (
    select 1 from public.marketplace_organization_members m
    where m.organization_id = organization_id and m.user_id = seller_id and m.accepted_at is not null
  ))
);

-- The membership check above is enforced by a trigger below rather than a cross-table CHECK.
alter table public.marketplace_listings drop constraint marketplace_listings_check;

create index marketplace_listings_public_search_idx
  on public.marketplace_listings(country_code,purpose,property_type,status,created_at desc);
create index marketplace_listings_price_idx
  on public.marketplace_listings(country_code,currency_code,price_amount)
  where status = 'published';
create index marketplace_listings_location_idx
  on public.marketplace_listings(country_code,region,locality)
  where status = 'published';
create index marketplace_listings_seller_idx on public.marketplace_listings(seller_id,created_at desc);
create index marketplace_listings_features_idx on public.marketplace_listings using gin(features);

create table public.marketplace_listing_media (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  seller_id uuid not null references auth.users(id) on delete cascade,
  object_path text not null unique check (length(object_path) <= 500),
  media_type text not null check (media_type in ('image','video','floor_plan','document')),
  alt_text text not null default '' check (length(alt_text) <= 300),
  sort_order smallint not null default 0 check (sort_order between 0 and 99),
  moderation_status text not null default 'pending'
    check (moderation_status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
create index marketplace_media_listing_idx on public.marketplace_listing_media(listing_id,sort_order);

create table public.marketplace_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,listing_id)
);

create table public.marketplace_saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  filters jsonb not null check (jsonb_typeof(filters) = 'object'),
  alert_frequency text not null default 'off' check (alert_frequency in ('off','daily','weekly')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index marketplace_saved_searches_user_idx on public.marketplace_saved_searches(user_id,created_at desc);

create table public.marketplace_enquiries (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  seller_id uuid not null references auth.users(id) on delete restrict,
  message text not null check (length(trim(message)) between 10 and 5000),
  status text not null default 'new' check (status in ('new','read','replied','closed','spam')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (buyer_id <> seller_id)
);
create index marketplace_enquiries_seller_idx on public.marketplace_enquiries(seller_id,created_at desc);
create index marketplace_enquiries_buyer_idx on public.marketplace_enquiries(buyer_id,created_at desc);

create table public.marketplace_reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  reporter_id uuid references auth.users(id) on delete set null,
  reason text not null check (reason in ('fraud','duplicate','misleading','unavailable','ownership','other')),
  details text not null default '' check (length(details) <= 3000),
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now()
);
create index marketplace_reports_queue_idx on public.marketplace_reports(status,created_at);

create function public.marketplace_listing_membership_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.organization_id is not null and not exists (
    select 1 from public.marketplace_organization_members m
    where m.organization_id = new.organization_id
      and m.user_id = new.seller_id
      and m.accepted_at is not null
      and m.member_role in ('admin','manager','agent')
  ) then
    raise exception 'Seller must be an accepted organization member with listing permission'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger marketplace_listing_membership_guard
  before insert or update of organization_id,seller_id on public.marketplace_listings
  for each row execute function public.marketplace_listing_membership_guard();

create trigger marketplace_organizations_updated_at before update on public.marketplace_organizations
  for each row execute function public.set_updated_at();
create trigger marketplace_listings_updated_at before update on public.marketplace_listings
  for each row execute function public.set_updated_at();
create trigger marketplace_saved_searches_updated_at before update on public.marketplace_saved_searches
  for each row execute function public.set_updated_at();
create trigger marketplace_enquiries_updated_at before update on public.marketplace_enquiries
  for each row execute function public.set_updated_at();

alter table public.marketplace_organizations enable row level security;
alter table public.marketplace_organization_members enable row level security;
alter table public.marketplace_listings enable row level security;
alter table public.marketplace_listing_media enable row level security;
alter table public.marketplace_favorites enable row level security;
alter table public.marketplace_saved_searches enable row level security;
alter table public.marketplace_enquiries enable row level security;
alter table public.marketplace_reports enable row level security;

-- Public discovery only exposes published listings; owners retain access to their own drafts.
create policy marketplace_listings_public_read on public.marketplace_listings
  for select to anon,authenticated using (status = 'published');
create policy marketplace_listings_seller_read on public.marketplace_listings
  for select to authenticated using (seller_id = (select auth.uid()));
create policy marketplace_listings_seller_insert on public.marketplace_listings
  for insert to authenticated with check (seller_id = (select auth.uid()));
create policy marketplace_listings_seller_update on public.marketplace_listings
  for update to authenticated using (seller_id = (select auth.uid()))
  with check (seller_id = (select auth.uid()));
create policy marketplace_listings_seller_delete on public.marketplace_listings
  for delete to authenticated using (seller_id = (select auth.uid()));

create policy marketplace_org_public_read on public.marketplace_organizations
  for select to anon,authenticated using (verification_status = 'verified');
create policy marketplace_org_owner_read on public.marketplace_organizations
  for select to authenticated using (owner_id = (select auth.uid()));
create policy marketplace_org_owner_insert on public.marketplace_organizations
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy marketplace_org_owner_update on public.marketplace_organizations
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy marketplace_org_owner_delete on public.marketplace_organizations
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy marketplace_members_read on public.marketplace_organization_members
  for select to authenticated using (user_id = (select auth.uid()) or exists (
    select 1 from public.marketplace_organizations o
    where o.id = organization_id and o.owner_id = (select auth.uid())
  ));
create policy marketplace_members_owner_manage on public.marketplace_organization_members
  for all to authenticated using (exists (
    select 1 from public.marketplace_organizations o
    where o.id = organization_id and o.owner_id = (select auth.uid())
  )) with check (exists (
    select 1 from public.marketplace_organizations o
    where o.id = organization_id and o.owner_id = (select auth.uid())
  ));

create policy marketplace_media_public_read on public.marketplace_listing_media
  for select to anon,authenticated using (
    moderation_status = 'approved' and exists (
      select 1 from public.marketplace_listings l
      where l.id = listing_id and l.status = 'published'
    )
  );
create policy marketplace_media_seller_read on public.marketplace_listing_media
  for select to authenticated using (seller_id = (select auth.uid()));
create policy marketplace_media_seller_insert on public.marketplace_listing_media
  for insert to authenticated with check (
    seller_id = (select auth.uid()) and exists (
      select 1 from public.marketplace_listings l
      where l.id = listing_id and l.seller_id = (select auth.uid())
    )
  );
create policy marketplace_media_seller_update on public.marketplace_listing_media
  for update to authenticated using (seller_id = (select auth.uid()))
  with check (seller_id = (select auth.uid()));
create policy marketplace_media_seller_delete on public.marketplace_listing_media
  for delete to authenticated using (seller_id = (select auth.uid()));

create policy marketplace_favorites_owner on public.marketplace_favorites
  for all to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy marketplace_saved_searches_owner on public.marketplace_saved_searches
  for all to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy marketplace_enquiries_participant_read on public.marketplace_enquiries
  for select to authenticated using (buyer_id = (select auth.uid()) or seller_id = (select auth.uid()));
create policy marketplace_enquiries_buyer_insert on public.marketplace_enquiries
  for insert to authenticated with check (
    buyer_id = (select auth.uid()) and buyer_id <> seller_id and exists (
      select 1 from public.marketplace_listings l
      where l.id = listing_id and l.seller_id = seller_id and l.status = 'published'
    )
  );
create policy marketplace_enquiries_seller_update on public.marketplace_enquiries
  for update to authenticated using (seller_id = (select auth.uid()))
  with check (seller_id = (select auth.uid()));

-- Reports can be submitted by authenticated users. Only service-role moderation tooling
-- should read the queue or change status; no client-facing SELECT/UPDATE policy is created.
create policy marketplace_reports_submit on public.marketplace_reports
  for insert to authenticated with check (reporter_id = (select auth.uid()));

grant select on public.marketplace_listings,public.marketplace_listing_media,public.marketplace_organizations to anon,authenticated;
grant select,insert,update,delete on public.marketplace_listings,public.marketplace_organizations,
  public.marketplace_organization_members,public.marketplace_listing_media,
  public.marketplace_favorites,public.marketplace_saved_searches,public.marketplace_enquiries to authenticated;
grant insert on public.marketplace_reports to authenticated;
revoke all on public.marketplace_reports from anon,authenticated;
grant insert on public.marketplace_reports to authenticated;

-- Public image delivery is isolated to this dedicated bucket. Uploads are scoped to
-- auth.uid()/listing-id paths and additionally checked against listing ownership.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('dwellory-listing-media','dwellory-listing-media',true,20971520,
  array['image/jpeg','image/png','image/webp','image/avif','video/mp4'])
on conflict(id) do update set public=true,file_size_limit=20971520,allowed_mime_types=excluded.allowed_mime_types;

create policy marketplace_media_upload on storage.objects for insert to authenticated
with check (
  bucket_id = 'dwellory-listing-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.marketplace_listings l
    where l.id::text = (storage.foldername(name))[2]
      and l.seller_id = (select auth.uid())
  )
);
create policy marketplace_media_update on storage.objects for update to authenticated
using (bucket_id = 'dwellory-listing-media' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'dwellory-listing-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy marketplace_media_delete on storage.objects for delete to authenticated
using (bucket_id = 'dwellory-listing-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

revoke all on public.marketplace_reports from anon;
