-- Columns the web app needs that the 0001 baseline did not provide.

-- Default the owner to the signed-in user. RLS still rejects any other value.
alter table public.properties alter column owner_id set default auth.uid();
alter table public.tenants alter column owner_id set default auth.uid();
alter table public.leases alter column owner_id set default auth.uid();
alter table public.rent_payments alter column owner_id set default auth.uid();
alter table public.maintenance_requests alter column owner_id set default auth.uid();
alter table public.expenses alter column owner_id set default auth.uid();

alter table public.properties
  add column occupied_units integer not null default 0,
  add constraint properties_occupied_range check (occupied_units >= 0 and occupied_units <= unit_count);

alter table public.maintenance_requests
  add column unit_label text not null default '' check (length(unit_label) <= 40);
