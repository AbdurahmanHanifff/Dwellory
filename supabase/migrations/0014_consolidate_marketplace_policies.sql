-- Consolidate overlapping marketplace read policies to reduce per-row policy evaluation.
-- Authorization semantics are unchanged: public inventory/media remain public only when approved,
-- while authenticated sellers and enquiry participants retain their private access.
drop policy if exists marketplace_listings_public_read on public.marketplace_listings;
drop policy if exists marketplace_listings_seller_read on public.marketplace_listings;
create policy marketplace_listings_visible_read on public.marketplace_listings
for select to anon,authenticated
using (status='published' or seller_id=(select auth.uid()));

drop policy if exists marketplace_media_public_read on public.marketplace_listing_media;
drop policy if exists marketplace_media_seller_read on public.marketplace_listing_media;
create policy marketplace_media_visible_read on public.marketplace_listing_media
for select to anon,authenticated
using (
  (moderation_status='approved' and exists (
    select 1 from public.marketplace_listings l
    where l.id=listing_id and l.status='published' and (l.expires_at is null or l.expires_at>now())
  ))
  or seller_id=(select auth.uid())
);

drop policy if exists marketplace_enquiries_buyer_read on public.marketplace_enquiries;
drop policy if exists marketplace_enquiries_seller_read on public.marketplace_enquiries;
create policy marketplace_enquiries_participant_read on public.marketplace_enquiries
for select to authenticated
using (
  buyer_id=(select auth.uid())
  or exists (
    select 1 from public.marketplace_listings l
    where l.id=listing_id and l.seller_id=(select auth.uid())
  )
);

drop policy if exists marketplace_org_members_owner_manage on public.marketplace_organization_members;
drop policy if exists marketplace_org_members_self_read on public.marketplace_organization_members;
drop policy if exists marketplace_org_members_self_accept on public.marketplace_organization_members;

create policy marketplace_org_members_select on public.marketplace_organization_members
for select to authenticated
using (
  user_id=(select auth.uid())
  or exists (
    select 1 from public.marketplace_organizations o
    where o.id=organization_id and o.owner_id=(select auth.uid())
  )
);
create policy marketplace_org_members_insert on public.marketplace_organization_members
for insert to authenticated
with check (
  exists (
    select 1 from public.marketplace_organizations o
    where o.id=organization_id and o.owner_id=(select auth.uid())
  )
);
create policy marketplace_org_members_update on public.marketplace_organization_members
for update to authenticated
using (
  user_id=(select auth.uid())
  or exists (
    select 1 from public.marketplace_organizations o
    where o.id=organization_id and o.owner_id=(select auth.uid())
  )
)
with check (
  user_id=(select auth.uid())
  or exists (
    select 1 from public.marketplace_organizations o
    where o.id=organization_id and o.owner_id=(select auth.uid())
  )
);
create policy marketplace_org_members_delete on public.marketplace_organization_members
for delete to authenticated
using (
  exists (
    select 1 from public.marketplace_organizations o
    where o.id=organization_id and o.owner_id=(select auth.uid())
  )
);
