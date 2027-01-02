-- Superuser-driven test/setup operations and the trusted service role may perform moderation.
create or replace function public.marketplace_guard_trusted_fields() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('service_role','postgres') then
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

create or replace function public.marketplace_guard_organization_verification() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('service_role','postgres') then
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

create or replace function public.marketplace_guard_member_acceptance() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('service_role','postgres') then
    if tg_op = 'INSERT' and new.accepted_at is not null then
      raise exception 'Organization invitations must be accepted by the invited member';
    end if;
    if tg_op = 'UPDATE' then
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

create or replace function public.marketplace_guard_media_moderation() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('service_role','postgres') then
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

-- Keep expired inventory out of every public read and buyer action, not only the public views.
drop policy if exists marketplace_listings_visible_read on public.marketplace_listings;
create policy marketplace_listings_visible_read on public.marketplace_listings
for select to anon,authenticated
using (
  (status='published' and (expires_at is null or expires_at>now()))
  or seller_id=(select auth.uid())
);

drop policy if exists marketplace_enquiries_buyer_insert on public.marketplace_enquiries;
create policy marketplace_enquiries_buyer_insert on public.marketplace_enquiries
for insert to authenticated
with check (
  buyer_id=(select auth.uid())
  and exists (
    select 1 from public.marketplace_listings l
    where l.id=listing_id
      and l.status='published'
      and (l.expires_at is null or l.expires_at>now())
      and l.seller_id<>(select auth.uid())
  )
);

drop policy if exists marketplace_reports_authenticated_insert on public.marketplace_reports;
create policy marketplace_reports_authenticated_insert on public.marketplace_reports
for insert to authenticated
with check (
  reporter_id=(select auth.uid())
  and status='open'
  and exists (
    select 1 from public.marketplace_listings l
    where l.id=listing_id
      and l.status='published'
      and (l.expires_at is null or l.expires_at>now())
      and l.seller_id<>(select auth.uid())
  )
);
