-- Keep tenant status and active lease state consistent in one transaction.
create function public.set_tenant_move_out(
  workspace_id uuid,
  tenant_id uuid,
  move_out_date date
) returns void
language plpgsql
set search_path = ''
as $$
declare
  changed_id uuid;
begin
  if not public.has_access(workspace_id, true) then
    raise exception 'Not authorized to change this workspace'
      using errcode = '42501';
  end if;

  update public.tenants
    set tenancy_status = case when move_out_date is null then 'active' else 'ended' end,
        ended_on = move_out_date
    where id = tenant_id and owner_id = workspace_id
    returning id into changed_id;

  if changed_id is null then
    raise exception 'Tenant not found in this workspace'
      using errcode = 'P0002';
  end if;

  if move_out_date is not null then
    update public.leases
      set status = 'terminated'
      where tenant_id = set_tenant_move_out.tenant_id
        and owner_id = workspace_id
        and status = 'active';
  end if;
end;
$$;

revoke all on function public.set_tenant_move_out(uuid, uuid, date) from public, anon;
grant execute on function public.set_tenant_move_out(uuid, uuid, date) to authenticated;
