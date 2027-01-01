-- Global marketplace foundation; isolated from private property-management tables.
create table public.marketplace_organizations (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete restrict,
 name text not null check(length(trim(name)) between 2 and 160),
 organization_type text not null default 'agency' check(organization_type in('agency','developer','property_manager','other')),
 country_code text not null check(country_code ~ '^[A-Z]{2}$'),
 website text check(website is null or (length(website)<=300 and website ~ '^https://')),
 description text not null default '' check(length(description)<=3000),
 verification_status text not null default 'unverified' check(verification_status in('unverified','pending','verified','rejected','suspended')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.marketplace_organization_members (
 organization_id uuid not null references public.marketplace_organizations(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 member_role text not null default 'agent' check(member_role in('admin','manager','agent','viewer')),
 invited_by uuid references auth.users(id) on delete set null, accepted_at timestamptz,
 created_at timestamptz not null default now(), primary key(organization_id,user_id)
);
create table public.marketplace_listings (
 id uuid primary key default gen_random_uuid(),
 seller_id uuid not null references auth.users(id) on delete restrict,
 organization_id uuid references public.marketplace_organizations(id) on delete set null,
 country_code text not null check(country_code ~ '^[A-Z]{2}$'),
 region text not null default '' check(length(region)<=120),
 locality text not null default '' check(length(locality)<=120),
 address_display text not null default '' check(length(address_display)<=300),
 location_lat numeric(9,6) check(location_lat between -90 and 90),
 location_lng numeric(9,6) check(location_lng between -180 and 180),
 location_precision text not null default 'approximate' check(location_precision in('hidden','approximate','exact')),
 purpose text not null check(purpose in('sale','rent','lease','short_stay')),
 property_type text not null check(property_type in('house','apartment','condo','land','farm','commercial','industrial','mixed_use','other')),
 title text not null check(length(trim(title)) between 8 and 160),
 description text not null default '' check(length(description)<=12000),
 price_amount numeric(18,2) not null check(price_amount>0),
 currency_code text not null check(currency_code ~ '^[A-Z]{3}$'),
 price_period text not null default 'total' check(price_period in('total','monthly','weekly','nightly','yearly','per_sqft','per_acre')),
 bedrooms smallint check(bedrooms between 0 and 100), bathrooms numeric(4,1) check(bathrooms between 0 and 100),
 land_area numeric(18,3) check(land_area>0), land_area_unit text check(land_area_unit in('sqft','sqm','acre','hectare')),
 floor_area numeric(18,3) check(floor_area>0), floor_area_unit text check(floor_area_unit in('sqft','sqm')),
 features jsonb not null default '{}'::jsonb check(jsonb_typeof(features)='object'),
 country_fields jsonb not null default '{}'::jsonb check(jsonb_typeof(country_fields)='object'),
 status text not null default 'draft' check(status in('draft','pending_review','published','rejected','sold','rented','archived')),
 verification_status text not null default 'unverified' check(verification_status in('unverified','pending','verified','rejected','suspended')),
 published_at timestamptz, expires_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check((location_lat is null)=(location_lng is null)),
 check(status<>'published' or published_at is not null)
);
create table public.marketplace_listing_media (
 id uuid primary key default gen_random_uuid(),
 listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
 seller_id uuid not null references auth.users(id) on delete cascade,
 object_path text not null unique check(length(object_path)<=500),
 media_type text not null check(media_type in('image','video','floor_plan','document')),
 alt_text text not null default '' check(length(alt_text)<=300),
 sort_order smallint not null default 0 check(sort_order between 0 and 99),
 moderation_status text not null default 'pending' check(moderation_status in('pending','approved','rejected')),
 created_at timestamptz not null default now()
);
create table public.marketplace_favorites (
 user_id uuid not null references auth.users(id) on delete cascade,
 listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
 created_at timestamptz not null default now(), primary key(user_id,listing_id)
);
create table public.marketplace_saved_searches (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 name text not null check(length(trim(name)) between 1 and 100),
 filters jsonb not null check(jsonb_typeof(filters)='object'),
 alert_frequency text not null default 'off' check(alert_frequency in('off','daily','weekly')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.marketplace_enquiries (
 id uuid primary key default gen_random_uuid(),
 listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
 buyer_id uuid not null references auth.users(id) on delete cascade,
 seller_id uuid not null references auth.users(id) on delete restrict,
 message text not null check(length(trim(message)) between 10 and 5000),
 status text not null default 'new' check(status in('new','read','replied','closed','spam')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(buyer_id<>seller_id)
);
create table public.marketplace_reports (
 id uuid primary key default gen_random_uuid(),
 listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
 reporter_id uuid references auth.users(id) on delete set null,
 reason text not null check(reason in('fraud','duplicate','misleading','unavailable','ownership','other')),
 details text not null default '' check(length(details)<=3000),
 status text not null default 'open' check(status in('open','reviewing','resolved','dismissed')),
 created_at timestamptz not null default now()
);
create index marketplace_listing_search_idx on public.marketplace_listings(country_code,purpose,property_type,status,created_at desc);
create index marketplace_listing_price_idx on public.marketplace_listings(country_code,currency_code,price_amount) where status='published';
create index marketplace_listing_seller_idx on public.marketplace_listings(seller_id,created_at desc);
create index marketplace_listing_features_idx on public.marketplace_listings using gin(features);
create index marketplace_media_listing_idx on public.marketplace_listing_media(listing_id,sort_order);
create index marketplace_enquiries_seller_idx on public.marketplace_enquiries(seller_id,created_at desc);
create index marketplace_reports_queue_idx on public.marketplace_reports(status,created_at);

create function public.marketplace_touch() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at:=now(); return new; end; $$;
create trigger marketplace_org_touch before update on public.marketplace_organizations for each row execute function public.marketplace_touch();
create trigger marketplace_listing_touch before update on public.marketplace_listings for each row execute function public.marketplace_touch();
create trigger marketplace_search_touch before update on public.marketplace_saved_searches for each row execute function public.marketplace_touch();
create trigger marketplace_enquiry_touch before update on public.marketplace_enquiries for each row execute function public.marketplace_touch();

create function public.marketplace_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if current_user<>'service_role' then
  if tg_table_name='marketplace_organizations' then
   if tg_op='INSERT' and new.verification_status<>'unverified' then raise exception 'Organization verification requires review' using errcode='42501'; end if;
   if tg_op='UPDATE' and new.verification_status is distinct from old.verification_status then raise exception 'Organization verification requires review' using errcode='42501'; end if;
  elsif tg_table_name='marketplace_listings' then
   if tg_op='INSERT' and (new.status not in('draft','pending_review') or new.verification_status<>'unverified') then raise exception 'Listing must pass moderation before publication' using errcode='42501'; end if;
   if tg_op='UPDATE' and (new.status is distinct from old.status or new.verification_status is distinct from old.verification_status) then raise exception 'Listing publication and verification require moderation' using errcode='42501'; end if;
   if new.organization_id is not null and not exists(select 1 from public.marketplace_organization_members m where m.organization_id=new.organization_id and m.user_id=new.seller_id and m.accepted_at is not null and m.member_role in('admin','manager','agent')) then raise exception 'Seller lacks accepted organization listing access' using errcode='42501'; end if;
  elsif tg_table_name='marketplace_listing_media' then
   if new.object_path not like new.seller_id::text||'/'||new.listing_id::text||'/%' then raise exception 'Media path must be scoped to seller and listing' using errcode='42501'; end if;
   if tg_op='INSERT' and new.moderation_status<>'pending' then raise exception 'Media requires review' using errcode='42501'; end if;
   if tg_op='UPDATE' and new.moderation_status is distinct from old.moderation_status then raise exception 'Media moderation requires review' using errcode='42501'; end if;
  end if;
 end if;
 return new;
end; $$;
create trigger marketplace_org_guard before insert or update on public.marketplace_organizations for each row execute function public.marketplace_guard();
create trigger marketplace_listing_guard before insert or update on public.marketplace_listings for each row execute function public.marketplace_guard();
create trigger marketplace_media_guard before insert or update on public.marketplace_listing_media for each row execute function public.marketplace_guard();

alter table public.marketplace_organizations enable row level security;
alter table public.marketplace_organization_members enable row level security;
alter table public.marketplace_listings enable row level security;
alter table public.marketplace_listing_media enable row level security;
alter table public.marketplace_favorites enable row level security;
alter table public.marketplace_saved_searches enable row level security;
alter table public.marketplace_enquiries enable row level security;
alter table public.marketplace_reports enable row level security;

create policy marketplace_listing_public on public.marketplace_listings for select to anon,authenticated using(status='published');
create policy marketplace_listing_owner_read on public.marketplace_listings for select to authenticated using(seller_id=(select auth.uid()));
create policy marketplace_listing_owner_insert on public.marketplace_listings for insert to authenticated with check(seller_id=(select auth.uid()) and status in('draft','pending_review') and verification_status='unverified');
create policy marketplace_listing_owner_update on public.marketplace_listings for update to authenticated using(seller_id=(select auth.uid())) with check(seller_id=(select auth.uid()));
create policy marketplace_listing_owner_delete on public.marketplace_listings for delete to authenticated using(seller_id=(select auth.uid()));

create policy marketplace_org_public on public.marketplace_organizations for select to anon,authenticated using(verification_status='verified');
create policy marketplace_org_owner on public.marketplace_organizations for all to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy marketplace_member_read on public.marketplace_organization_members for select to authenticated using(user_id=(select auth.uid()) or exists(select 1 from public.marketplace_organizations o where o.id=organization_id and o.owner_id=(select auth.uid())));
create policy marketplace_member_owner on public.marketplace_organization_members for all to authenticated using(exists(select 1 from public.marketplace_organizations o where o.id=organization_id and o.owner_id=(select auth.uid()))) with check(exists(select 1 from public.marketplace_organizations o where o.id=organization_id and o.owner_id=(select auth.uid())));

create policy marketplace_media_public on public.marketplace_listing_media for select to anon,authenticated using(moderation_status='approved' and exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.status='published'));
create policy marketplace_media_owner_read on public.marketplace_listing_media for select to authenticated using(seller_id=(select auth.uid()));
create policy marketplace_media_owner_insert on public.marketplace_listing_media for insert to authenticated with check(seller_id=(select auth.uid()) and moderation_status='pending' and exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.seller_id=(select auth.uid())));
create policy marketplace_media_owner_update on public.marketplace_listing_media for update to authenticated using(seller_id=(select auth.uid())) with check(seller_id=(select auth.uid()) and exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.seller_id=(select auth.uid())));
create policy marketplace_media_owner_delete on public.marketplace_listing_media for delete to authenticated using(seller_id=(select auth.uid()));

create policy marketplace_favorites_owner on public.marketplace_favorites for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy marketplace_saved_owner on public.marketplace_saved_searches for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy marketplace_enquiry_read on public.marketplace_enquiries for select to authenticated using(buyer_id=(select auth.uid()) or seller_id=(select auth.uid()));
create policy marketplace_enquiry_insert on public.marketplace_enquiries for insert to authenticated with check(buyer_id=(select auth.uid()) and buyer_id<>seller_id and exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.seller_id=seller_id and l.status='published'));
create policy marketplace_enquiry_seller_update on public.marketplace_enquiries for update to authenticated using(seller_id=(select auth.uid())) with check(seller_id=(select auth.uid()));
create policy marketplace_report_insert on public.marketplace_reports for insert to authenticated with check(reporter_id=(select auth.uid()));

grant select on public.marketplace_listings,public.marketplace_listing_media,public.marketplace_organizations to anon,authenticated;
grant select,insert,update,delete on public.marketplace_listings,public.marketplace_organizations,public.marketplace_organization_members,public.marketplace_listing_media,public.marketplace_favorites,public.marketplace_saved_searches,public.marketplace_enquiries to authenticated;
revoke all on public.marketplace_reports from anon,authenticated;
grant insert on public.marketplace_reports to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('dwellory-listing-media','dwellory-listing-media',true,20971520,array['image/jpeg','image/png','image/webp','image/avif','video/mp4'])
on conflict(id) do update set public=true,file_size_limit=20971520,allowed_mime_types=excluded.allowed_mime_types;
create policy marketplace_media_upload on storage.objects for insert to authenticated with check(bucket_id='dwellory-listing-media' and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.marketplace_listings l where l.id::text=(storage.foldername(name))[2] and l.seller_id=(select auth.uid())));
create policy marketplace_media_update on storage.objects for update to authenticated using(bucket_id='dwellory-listing-media' and (storage.foldername(name))[1]=(select auth.uid())::text) with check(bucket_id='dwellory-listing-media' and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.marketplace_listings l where l.id::text=(storage.foldername(name))[2] and l.seller_id=(select auth.uid())));
create policy marketplace_media_delete on storage.objects for delete to authenticated using(bucket_id='dwellory-listing-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
