-- Keep lease rows consistent with a tenant's move-out state, including direct API writes.
create function public.validate_lease_tenancy_dates() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  tenant_status text;
  tenant_end date;
begin
  select tenancy_status, ended_on
    into tenant_status, tenant_end
    from public.tenants
    where id = new.tenant_id
      and owner_id = new.owner_id;

  if not found then
    raise exception 'Lease tenant must belong to the same workspace'
      using errcode = '23503';
  end if;

  if tenant_status = 'ended' then
    if new.status = 'active' then
      raise exception 'A former tenant cannot have an active lease'
        using errcode = '23514';
    end if;

    if tenant_end is not null and new.start_date > tenant_end then
      raise exception 'A former tenant lease cannot start after move-out'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create trigger leases_validate_tenant_dates
  before insert or update of tenant_id, owner_id, start_date, status
  on public.leases
  for each row execute function public.validate_lease_tenancy_dates();

revoke all on function public.validate_lease_tenancy_dates() from public, anon, authenticated;
