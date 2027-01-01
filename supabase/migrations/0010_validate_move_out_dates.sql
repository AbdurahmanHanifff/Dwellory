-- Enforce move-out date rules in the database, not only in the client form.
-- A member with a valid session must not be able to record a future or pre-start move-out.
create or replace function public.set_tenant_move_out(
  p_workspace_id uuid,
  p_tenant_id uuid,
  p_move_out_date date
) returns void
language plpgsql
set search_path = ''
as $$
declare
  tenant_start date;
begin
  if not public.has_access(p_workspace_id, true) then
    raise exception 'Not authorized to change this workspace'
      using errcode = '42501';
  end if;

  select rent_start into tenant_start
    from public.tenants
    where id = p_tenant_id and owner_id = p_workspace_id
    for update;

  if not found then
    raise exception 'Tenant not found in this workspace'
      using errcode = 'P0002';
  end if;

  if p_move_out_date is not null then
    if p_move_out_date < tenant_start then
      raise exception 'Move-out date cannot be before the tenancy start'
        using errcode = '23514';
    end if;
    if p_move_out_date > current_date then
      raise exception 'Move-out date cannot be in the future'
        using errcode = '23514';
    end if;
  end if;

  update public.tenants
    set tenancy_status = case when p_move_out_date is null then 'active' else 'ended' end,
        ended_on = p_move_out_date
    where id = p_tenant_id and owner_id = p_workspace_id;

  if p_move_out_date is not null then
    update public.leases
      set status = 'terminated'
      where tenant_id = p_tenant_id
        and owner_id = p_workspace_id
        and status = 'active';
  end if;
end;
$$;

revoke all on function public.set_tenant_move_out(uuid, uuid, date) from public, anon;
grant execute on function public.set_tenant_move_out(uuid, uuid, date) to authenticated;
