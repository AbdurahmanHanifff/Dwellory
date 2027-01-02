-- Global marketplace foundation. Deliberately separate from private property-management records.
-- Seller writes are limited to draft/review states. Publishing and verification require trusted moderation.
create table public.marketplace_organizations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete restrict,
  name text not null check (length(trim(name)) between 2 and 160),
  organization_type text not null default 'agency' check (organization_type in ('agency','developer','property_manager','other')),
  website text check (website is null or (length(website) <= 300 and website ~ '^https://')),
  description text not null default '' check (length(description) <= 3000),
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  verification_status text not null default 'unverified' check (verification_status in ('unverified','pending','verified','rejected','suspended')),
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
  location_precision text not null default 'approximate' check (location_precision in ('hidden','approximate','exact')),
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
  status text not null default 'draft' check (status in ('draft','pending_review','published','rejected','sold','rented','archived')),
  verification_status text not null default 'unverified' check (verification_status in ('unverified','pending','verified','rejected','suspended')),
  published_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id,seller_id),
  check ((location_lat is null) = (location_lng is null)),
  check (status <> 'published' or published_at is not null)
);

create table public.marketplace_listing_media (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null,
  seller_id uuid not null,
  object_path text not null unique check (length(object_path) <= 500),
  media_type text not null default 'image' check (media_type in ('image','video','floor_plan')),
  alt_text text not null default '' check (length(alt_text) <= 300),
  display_order smallint not null default 0 check (display_order between 0 and 100),
  moderation_status text not null default 'pending' check (moderation_status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  foreign key (listing_id,seller_id) references public.marketplace_listings(id,seller_id) on delete cascade
);

create table public.marketplace_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id,listing_id)
);

create table public.marketplace_saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  filters jsonb not null check (jsonb_typeof(filters) = 'object'),
  alert_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.marketplace_enquiries (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (length(trim(message)) between 10 and 4000),
  contact_email text check (contact_email is null or length(contact_email) <= 254),
  contact_phone text check (contact_phone is null or length(contact_phone) <= 40),
  status text not null default 'new' check (status in ('new','read','responded','closed','spam')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.marketplace_reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (reason in ('fraud','misleading','duplicate','sold_or_unavailable','ownership_concern','other')),
  details text not null default '' check (length(details) <= 2000),
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now(),
  unique (listing_id,reporter_id)
);

create index marketplace_listings_public_search_idx on public.marketplace_listings(country_code,purpose,property_type,status,created_at desc);
create index marketplace_listings_price_idx on public.marketplace_listings(country_code,currency_code,price_amount) where status='published';
create index marketplace_listings_seller_idx on public.marketplace_listings(seller_id,created_at desc);
create index marketplace_listings_geo_idx on public.marketplace_listings(location_lat,location_lng) where status='published';
create index marketplace_media_listing_idx on public.marketplace_listing_media(listing_id,display_order);
create index marketplace_enquiries_seller_lookup_idx on public.marketplace_enquiries(listing_id,created_at desc);
create index marketplace_saved_searches_user_idx on public.marketplace_saved_searches(user_id,created_at desc);

-- Safe public projection: never expose seller UUIDs or private/exact coordinates through public search.
create view public.marketplace_public_listings with (security_barrier=true,security_invoker=true) as
select id,country_code,region,locality,purpose,property_type,title,description,price_amount,currency_code,price_period,
  bedrooms,bathrooms,land_area,land_area_unit,floor_area,floor_area_unit,features,
  verification_status,published_at,expires_at
from public.marketplace_listings
where status='published' and (expires_at is null or expires_at > now());

create view public.marketplace_public_listing_media with (security_barrier=true,security_invoker=true) as
select m.id,m.listing_id,m.object_path,m.media_type,m.alt_text,m.display_order,m.created_at
from public.marketplace_listing_media m
join public.marketplace_listings l on l.id=m.listing_id
where m.moderation_status='approved' and l.status='published'
  and (l.expires_at is null or l.expires_at > now());

create function public.marketplace_set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create function public.marketplace_guard_trusted_fields() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'service_role' then
    if tg_op = 'INSERT' and (new.verification_status <> 'unverified' or new.published_at is not null or new.expires_at is not null) then
      raise exception 'Only trusted marketplace moderation can change verification status';
    end if;
    if tg_op = 'UPDATE' then
      if new.status = 'published' and old.status is distinct from new.status then
        raise exception 'Only trusted marketplace moderation can publish listings';
      end if;
      if new.verification_status is distinct from old.verification_status then
        raise exception 'Only trusted marketplace moderation can change verification status';
      end if;
      if new.published_at is distinct from old.published_at or new.expires_at is distinct from old.expires_at then
        raise exception 'Only trusted marketplace moderation can change publication dates';
      end if;
    end if;
  end if;
  return new;
end;
$$;

create function public.marketplace_guard_organization_verification() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'service_role' then
    if tg_op = 'INSERT' and new.verification_status <> 'unverified' then
      raise exception 'Only trusted marketplace moderation can change organization verification';
    end if;
    if tg_op = 'UPDATE' and new.verification_status is distinct from old.verification_status then
      raise exception 'Only trusted marketplace moderation can change organization verification';
    end if;
  end if;
  return new;
end;
$$;

create trigger marketplace_organizations_trusted_fields before insert or update on public.marketplace_organizations
for each row execute function public.marketplace_guard_organization_verification();

create trigger marketplace_listings_trusted_fields before insert or update on public.marketplace_listings
for each row execute function public.marketplace_guard_trusted_fields();

create function public.marketplace_guard_media_moderation() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'service_role' then
    if new.moderation_status is distinct from old.moderation_status then
      raise exception 'Only trusted marketplace moderation can approve listing media';
    end if;
    if new.listing_id is distinct from old.listing_id or new.seller_id is distinct from old.seller_id
      or new.object_path is distinct from old.object_path then
      raise exception 'Listing media ownership and storage identity cannot be changed';
    end if;
  end if;
  return new;
end;
$$;

create trigger marketplace_media_trusted_fields before update on public.marketplace_listing_media
for each row execute function public.marketplace_guard_media_moderation();

create function public.marketplace_guard_media_path() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.object_path not like 'listings/' || new.listing_id::text || '/%' then
    raise exception 'Listing media must use a listing-scoped object path';
  end if;
  return new;
end;
$$;
create trigger marketplace_media_path_guard before insert or update on public.marketplace_listing_media
for each row execute function public.marketplace_guard_media_path();

create trigger marketplace_organizations_updated_at before update on public.marketplace_organizations
for each row execute function public.marketplace_set_updated_at();
create trigger marketplace_listings_updated_at before update on public.marketplace_listings
for each row execute function public.marketplace_set_updated_at();
create trigger marketplace_saved_searches_updated_at before update on public.marketplace_saved_searches
for each row execute function public.marketplace_set_updated_at();
create trigger marketplace_enquiries_updated_at before update on public.marketplace_enquiries
for each row execute function public.marketplace_set_updated_at();

alter table public.marketplace_organizations enable row level security;
alter table public.marketplace_organization_members enable row level security;
alter table public.marketplace_listings enable row level security;
alter table public.marketplace_listing_media enable row level security;
alter table public.marketplace_favorites enable row level security;
alter table public.marketplace_saved_searches enable row level security;
alter table public.marketplace_enquiries enable row level security;
alter table public.marketplace_reports enable row level security;

create policy marketplace_organizations_owner_all on public.marketplace_organizations
for all to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create policy marketplace_org_members_owner_manage on public.marketplace_organization_members
for all to authenticated using (exists(select 1 from public.marketplace_organizations o where o.id=organization_id and o.owner_id=(select auth.uid())))
with check (exists(select 1 from public.marketplace_organizations o where o.id=organization_id and o.owner_id=(select auth.uid())));
create policy marketplace_org_members_self_read on public.marketplace_organization_members
for select to authenticated using (user_id=(select auth.uid()));
create policy marketplace_org_members_self_accept on public.marketplace_organization_members
for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

create function public.marketplace_guard_member_acceptance() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'service_role' then
    if tg_op = 'INSERT' and new.accepted_at is not null then
      raise exception 'Organization invitations must be accepted by the invited member';
    end if;
    if tg_op = 'UPDATE' then
      if new.organization_id is distinct from old.organization_id or new.user_id is distinct from old.user_id or new.invited_by is distinct from old.invited_by then
        raise exception 'Organization membership identity cannot be changed';
      end if;
      if new.accepted_at is distinct from old.accepted_at and old.user_id is distinct from (select auth.uid()) then
        raise exception 'Only the invited member can accept an organization invitation';
      end if;
      if new.member_role is distinct from old.member_role and old.user_id = (select auth.uid()) then
        raise exception 'Members cannot change their own organization role';
      end if;
    end if;
  end if;
  return new;
end;
$$;
create trigger marketplace_org_member_acceptance_guard
before insert or update on public.marketplace_organization_members
for each row execute function public.marketplace_guard_member_acceptance();

create policy marketplace_listings_public_read on public.marketplace_listings
for select to anon,authenticated using (status='published' and (expires_at is null or expires_at > now()));
create policy marketplace_listings_seller_read on public.marketplace_listings
for select to authenticated using (seller_id=(select auth.uid()));
create policy marketplace_listings_seller_insert on public.marketplace_listings
for insert to authenticated with check (
  seller_id=(select auth.uid()) and status in ('draft','pending_review') and verification_status='unverified'
  and (organization_id is null or exists(
    select 1 from public.marketplace_organizations o
    where o.id=organization_id and (
      o.owner_id=(select auth.uid()) or exists(
        select 1 from public.marketplace_organization_members m
        where m.organization_id=o.id and m.user_id=(select auth.uid()) and m.accepted_at is not null and m.member_role in ('admin','manager','agent')
      )
    )
  ))
);
create policy marketplace_listings_seller_update on public.marketplace_listings
for update to authenticated using (seller_id=(select auth.uid()))
with check (
  seller_id=(select auth.uid()) and status in ('draft','pending_review','published','archived','sold','rented')
  and (organization_id is null or exists(
    select 1 from public.marketplace_organizations o
    where o.id=organization_id and (
      o.owner_id=(select auth.uid()) or exists(
        select 1 from public.marketplace_organization_members m
        where m.organization_id=o.id and m.user_id=(select auth.uid()) and m.accepted_at is not null and m.member_role in ('admin','manager','agent')
      )
    )
  ))
);
create policy marketplace_listings_seller_delete on public.marketplace_listings
for delete to authenticated using (seller_id=(select auth.uid()));

create policy marketplace_media_public_read on public.marketplace_listing_media
for select to anon,authenticated using (moderation_status='approved' and exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.status='published' and (l.expires_at is null or l.expires_at>now())));
create policy marketplace_media_seller_read on public.marketplace_listing_media
for select to authenticated using (seller_id=(select auth.uid()));
create policy marketplace_media_seller_insert on public.marketplace_listing_media
for insert to authenticated with check (
  seller_id=(select auth.uid()) and moderation_status='pending'
  and exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.seller_id=(select auth.uid())
    and l.status in ('draft','pending_review','published')
    and (l.organization_id is null or exists(
      select 1 from public.marketplace_organizations o where o.id=l.organization_id and (
        o.owner_id=(select auth.uid()) or exists(select 1 from public.marketplace_organization_members m
          where m.organization_id=o.id and m.user_id=(select auth.uid()) and m.accepted_at is not null and m.member_role in ('admin','manager','agent'))
      )
    ))
  )
);
create policy marketplace_media_seller_update on public.marketplace_listing_media
for update to authenticated using (seller_id=(select auth.uid()) and exists(
  select 1 from public.marketplace_listings l where l.id=listing_id and l.seller_id=(select auth.uid())
    and (l.organization_id is null or exists(
      select 1 from public.marketplace_organizations o where o.id=l.organization_id and (
        o.owner_id=(select auth.uid()) or exists(select 1 from public.marketplace_organization_members m
          where m.organization_id=o.id and m.user_id=(select auth.uid()) and m.accepted_at is not null and m.member_role in ('admin','manager','agent'))
      )
    ))
)) with check (seller_id=(select auth.uid()));
create policy marketplace_media_seller_delete on public.marketplace_listing_media
for delete to authenticated using (seller_id=(select auth.uid()) and exists(
  select 1 from public.marketplace_listings l where l.id=listing_id and l.seller_id=(select auth.uid())
    and (l.organization_id is null or exists(
      select 1 from public.marketplace_organizations o where o.id=l.organization_id and (
        o.owner_id=(select auth.uid()) or exists(select 1 from public.marketplace_organization_members m
          where m.organization_id=o.id and m.user_id=(select auth.uid()) and m.accepted_at is not null and m.member_role in ('admin','manager','agent'))
      )
    ))
));

create policy marketplace_favorites_owner_all on public.marketplace_favorites
for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy marketplace_saved_searches_owner_all on public.marketplace_saved_searches
for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

create policy marketplace_enquiries_buyer_insert on public.marketplace_enquiries
for insert to authenticated with check (buyer_id=(select auth.uid()) and exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.status='published' and l.seller_id<>(select auth.uid())));
create policy marketplace_enquiries_buyer_read on public.marketplace_enquiries
for select to authenticated using (buyer_id=(select auth.uid()));
create policy marketplace_enquiries_seller_read on public.marketplace_enquiries
for select to authenticated using (exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.seller_id=(select auth.uid())));
create function public.marketplace_guard_enquiry_identity() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.buyer_id is distinct from old.buyer_id or new.listing_id is distinct from old.listing_id
    or new.message is distinct from old.message or new.contact_email is distinct from old.contact_email
    or new.contact_phone is distinct from old.contact_phone then
    raise exception 'Enquiry identity and buyer message cannot be changed';
  end if;
  return new;
end;
$$;
create trigger marketplace_enquiries_identity_guard before update on public.marketplace_enquiries
for each row execute function public.marketplace_guard_enquiry_identity();

create policy marketplace_enquiries_seller_update on public.marketplace_enquiries
for update to authenticated using (exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.seller_id=(select auth.uid())))
with check (exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.seller_id=(select auth.uid())));

create policy marketplace_reports_authenticated_insert on public.marketplace_reports
for insert to authenticated with check (
  reporter_id=(select auth.uid()) and status='open'
  and exists(select 1 from public.marketplace_listings l
    where l.id=listing_id and l.status='published' and l.seller_id<>(select auth.uid()))
);
create policy marketplace_reports_reporter_read on public.marketplace_reports
for select to authenticated using (reporter_id=(select auth.uid()));

-- Listing images are publicly readable only after upload approval; object writes are scoped
-- to a listing-scoped folder: listings/<listing UUID>/<random filename>; seller ownership is checked against the listing row.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('dwellory-listing-media','dwellory-listing-media',false,20971520,
  array['image/jpeg','image/png','image/webp','video/mp4'])
on conflict (id) do update set public=false,file_size_limit=20971520,allowed_mime_types=excluded.allowed_mime_types;

create policy marketplace_media_object_approved_read on storage.objects
for select to anon,authenticated using (
  bucket_id='dwellory-listing-media'
  and exists (
    select 1 from public.marketplace_public_listing_media m
    where m.object_path=name
  )
);
grant select on storage.objects to anon;

create policy marketplace_media_object_seller_read on storage.objects
for select to authenticated using (
  bucket_id='dwellory-listing-media'
  and (storage.foldername(name))[1]='listings' and exists (select 1 from public.marketplace_listings l where l.id::text=(storage.foldername(name))[2] and l.seller_id=(select auth.uid()))
);
create policy marketplace_media_object_insert on storage.objects
for insert to authenticated with check (
  bucket_id='dwellory-listing-media'
  and (storage.foldername(name))[1]='listings'
  and exists (
    select 1 from public.marketplace_listings l
    where l.id::text=(storage.foldername(name))[2] and l.seller_id=(select auth.uid())
  )
);
create policy marketplace_media_object_update on storage.objects
for update to authenticated using (
  bucket_id='dwellory-listing-media' and (storage.foldername(name))[1]='listings' and exists (select 1 from public.marketplace_listings l where l.id::text=(storage.foldername(name))[2] and l.seller_id=(select auth.uid()))
) with check (
  bucket_id='dwellory-listing-media' and (storage.foldername(name))[1]='listings'
  and exists (select 1 from public.marketplace_listings l where l.id::text=(storage.foldername(name))[2] and l.seller_id=(select auth.uid()))
);
create policy marketplace_media_object_delete on storage.objects
for delete to authenticated using (
  bucket_id='dwellory-listing-media' and (storage.foldername(name))[1]='listings'
  and exists (select 1 from public.marketplace_listings l where l.id::text=(storage.foldername(name))[2] and l.seller_id=(select auth.uid()))
);

revoke all on public.marketplace_organizations,public.marketplace_organization_members,public.marketplace_favorites,
  public.marketplace_saved_searches,public.marketplace_enquiries,public.marketplace_reports from anon;
revoke all on public.marketplace_listings from anon;
revoke all on public.marketplace_listing_media from anon;
grant select (id,country_code,region,locality,purpose,property_type,title,description,price_amount,currency_code,price_period,
  bedrooms,bathrooms,land_area,land_area_unit,floor_area,floor_area_unit,features,verification_status,published_at,expires_at,status)
  on public.marketplace_listings to anon;
grant select (id,listing_id,object_path,media_type,alt_text,display_order,created_at,moderation_status)
  on public.marketplace_listing_media to anon;
grant select on public.marketplace_public_listings,public.marketplace_public_listing_media to anon,authenticated;
grant select,insert,update,delete on public.marketplace_organizations,public.marketplace_organization_members,
  public.marketplace_listings,public.marketplace_listing_media,public.marketplace_favorites,
  public.marketplace_saved_searches,public.marketplace_enquiries,public.marketplace_reports to authenticated;
