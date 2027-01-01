-- A tenant can move property: their lease and linked maintenance follow.
alter table public.leases
  drop constraint leases_tenant_id_property_id_owner_id_fkey,
  add constraint leases_tenant_id_property_id_owner_id_fkey foreign key (tenant_id, property_id, owner_id)
    references public.tenants(id, property_id, owner_id) on update cascade on delete restrict;
alter table public.maintenance_requests
  drop constraint maintenance_requests_tenant_id_property_id_owner_id_fkey,
  add constraint maintenance_requests_tenant_id_property_id_owner_id_fkey foreign key (tenant_id, property_id, owner_id)
    references public.tenants(id, property_id, owner_id) on update cascade on delete restrict;

-- Indexes behind the foreign keys (Supabase performance advisor).
create index expenses_property_fk_idx on public.expenses(property_id, owner_id);
create index leases_tenant_fk_idx on public.leases(tenant_id, property_id, owner_id);
create index maintenance_property_fk_idx on public.maintenance_requests(property_id, owner_id);
create index maintenance_tenant_fk_idx on public.maintenance_requests(tenant_id, property_id, owner_id);
create index rent_tenant_fk_idx on public.rent_payments(tenant_id, owner_id);
create index tenants_property_fk_idx on public.tenants(property_id, owner_id);

-- One read policy for the team list instead of two overlapping ones.
drop policy "owners manage their team" on public.team_members;
drop policy "members see their invitations" on public.team_members;
create policy "read own team or invitations" on public.team_members for select to authenticated
  using (owner_id = (select auth.uid()) or member_email = (select public.my_email()));
create policy "owners add team" on public.team_members for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "owners change team" on public.team_members for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "owners remove team" on public.team_members for delete to authenticated
  using (owner_id = (select auth.uid()));
