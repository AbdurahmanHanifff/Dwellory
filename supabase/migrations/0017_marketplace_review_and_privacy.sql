-- 1. Editing a published listing sends it back to review, so approved content cannot be swapped.
create function public.marketplace_rereview_edits() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('service_role','postgres')
    and old.status = 'published' and new.status = 'published'
    and (to_jsonb(new) - 'status' - 'updated_at') is distinct from (to_jsonb(old) - 'status' - 'updated_at') then
    new.status := 'pending_review';
  end if;
  return new;
end;
$$;
create trigger marketplace_listings_rereview before update on public.marketplace_listings
for each row execute function public.marketplace_rereview_edits();
revoke all on function public.marketplace_rereview_edits() from public, anon, authenticated;

-- 2. Exact address and coordinates are private. Signed-in visitors must not read them from the table.
revoke select on public.marketplace_listings from authenticated;
grant select (id,seller_id,organization_id,country_code,region,locality,location_precision,purpose,property_type,
  title,description,price_amount,currency_code,price_period,bedrooms,bathrooms,land_area,land_area_unit,
  floor_area,floor_area_unit,features,country_fields,status,verification_status,published_at,expires_at,
  created_at,updated_at)
  on public.marketplace_listings to authenticated;

-- 3. A reviewed file cannot be overwritten, or deleted and re-uploaded with different content.
drop policy if exists marketplace_media_object_update on storage.objects;
create policy marketplace_media_reviewed_paths_locked on storage.objects
as restrictive for insert to authenticated with check (
  bucket_id <> 'dwellory-listing-media'
  or not exists (select 1 from public.marketplace_listing_media m where m.object_path = objects.name and m.moderation_status <> 'pending')
);
