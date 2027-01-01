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
