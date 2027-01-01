-- Freeze historical rent and update tenant details in one transaction.
-- If validation or the tenant update fails, no partial ledger rows remain.
create function public.update_tenant_with_rent_history(
  p_workspace_id uuid,
  p_tenant_id uuid,
  p_property_id uuid,
  p_unit_label text,
  p_full_name text,
  p_monthly_rent numeric,
  p_rent_due_day integer,
  p_rent_start date,
  p_email text,
  p_phone text
) returns void
language plpgsql
set search_path = ''
as $$
declare
  old_tenant public.tenants%rowtype;
  last_month date;
  month_value date;
begin
  if not public.has_access(p_workspace_id, true) then
    raise exception 'Not authorized to change this workspace'
      using errcode = '42501';
  end if;

  select * into old_tenant
    from public.tenants
    where id = p_tenant_id and owner_id = p_workspace_id
    for update;

  if not found then
    raise exception 'Tenant not found in this workspace'
      using errcode = 'P0002';
  end if;

  if old_tenant.monthly_rent is distinct from p_monthly_rent then
    if old_tenant.tenancy_status = 'ended' and old_tenant.ended_on is not null then
      last_month := date_trunc('month', old_tenant.ended_on)::date;
    else
      last_month := (date_trunc('month', current_date) - interval '1 month')::date;
    end if;

    if date_trunc('month', old_tenant.rent_start)::date <= last_month then
      for month_value in
        select generated_month::date
        from generate_series(
          date_trunc('month', old_tenant.rent_start)::timestamp,
          last_month::timestamp,
          interval '1 month'
        ) as generated_month
      loop
        insert into public.rent_payments (
          owner_id, tenant_id, period_month, amount_due, amount_paid, method
        ) values (
          p_workspace_id, p_tenant_id, month_value,
          old_tenant.monthly_rent, 0, 'manual'
        )
        on conflict (tenant_id, period_month) do nothing;
      end loop;
    end if;
  end if;

  update public.tenants
    set property_id = p_property_id,
        unit_label = p_unit_label,
        full_name = p_full_name,
        monthly_rent = p_monthly_rent,
        rent_due_day = p_rent_due_day,
        rent_start = p_rent_start,
        email = p_email,
        phone = p_phone
    where id = p_tenant_id and owner_id = p_workspace_id;
end;
$$;

revoke all on function public.update_tenant_with_rent_history(uuid, uuid, uuid, text, text, numeric, integer, date, text, text) from public, anon;
grant execute on function public.update_tenant_with_rent_history(uuid, uuid, uuid, text, text, numeric, integer, date, text, text) to authenticated;
