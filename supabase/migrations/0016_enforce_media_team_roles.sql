-- Storage writes must follow the same agency-role checks as listing/media metadata.
drop policy if exists marketplace_media_object_insert on storage.objects;
create policy marketplace_media_object_insert on storage.objects
for insert to authenticated with check (
  bucket_id='dwellory-listing-media'
  and (storage.foldername(name))[1]='listings'
  and exists (
    select 1 from public.marketplace_listings l
    where l.id::text=(storage.foldername(objects.name))[2]
      and l.seller_id=(select auth.uid())
      and (
        l.organization_id is null
        or exists (
          select 1 from public.marketplace_organizations o
          where o.id=l.organization_id and (
            o.owner_id=(select auth.uid())
            or exists (
              select 1 from public.marketplace_organization_members m
              where m.organization_id=o.id and m.user_id=(select auth.uid())
                and m.accepted_at is not null and m.member_role in ('admin','manager','agent')
            )
          )
        )
      )
  )
);

drop policy if exists marketplace_media_object_update on storage.objects;
create policy marketplace_media_object_update on storage.objects
for update to authenticated
using (
  bucket_id='dwellory-listing-media'
  and (storage.foldername(name))[1]='listings'
  and exists (
    select 1 from public.marketplace_listings l
    where l.id::text=(storage.foldername(objects.name))[2]
      and l.seller_id=(select auth.uid())
      and (
        l.organization_id is null
        or exists (
          select 1 from public.marketplace_organizations o
          where o.id=l.organization_id and (
            o.owner_id=(select auth.uid())
            or exists (
              select 1 from public.marketplace_organization_members m
              where m.organization_id=o.id and m.user_id=(select auth.uid())
                and m.accepted_at is not null and m.member_role in ('admin','manager','agent')
            )
          )
        )
      )
  )
)
with check (
  bucket_id='dwellory-listing-media'
  and (storage.foldername(name))[1]='listings'
  and exists (
    select 1 from public.marketplace_listings l
    where l.id::text=(storage.foldername(objects.name))[2]
      and l.seller_id=(select auth.uid())
      and (
        l.organization_id is null
        or exists (
          select 1 from public.marketplace_organizations o
          where o.id=l.organization_id and (
            o.owner_id=(select auth.uid())
            or exists (
              select 1 from public.marketplace_organization_members m
              where m.organization_id=o.id and m.user_id=(select auth.uid())
                and m.accepted_at is not null and m.member_role in ('admin','manager','agent')
            )
          )
        )
      )
  )
);

drop policy if exists marketplace_media_object_delete on storage.objects;
create policy marketplace_media_object_delete on storage.objects
for delete to authenticated using (
  bucket_id='dwellory-listing-media'
  and (storage.foldername(name))[1]='listings'
  and exists (
    select 1 from public.marketplace_listings l
    where l.id::text=(storage.foldername(objects.name))[2]
      and l.seller_id=(select auth.uid())
      and (
        l.organization_id is null
        or exists (
          select 1 from public.marketplace_organizations o
          where o.id=l.organization_id and (
            o.owner_id=(select auth.uid())
            or exists (
              select 1 from public.marketplace_organization_members m
              where m.organization_id=o.id and m.user_id=(select auth.uid())
                and m.accepted_at is not null and m.member_role in ('admin','manager','agent')
            )
          )
        )
      )
  )
);
