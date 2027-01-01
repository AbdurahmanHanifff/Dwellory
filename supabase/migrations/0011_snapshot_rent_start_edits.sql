-- Preserve historical rent when the tenant's rent-start date is corrected,
-- even when the monthly amount itself stays the same.
create or replace function public.snapshot_tenant_rent_history() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  last_month date;
  month_value date;
begin
  if old.monthly_rent is distinct from new.monthly_rent
    or old.rent_start is distinct from new.rent_start then
    if old.tenancy_status = 'ended' and old.ended_on is not null then
      last_month := date_trunc('month', old.ended_on)::date;
    else
      last_month := (date_trunc('month', current_date) - interval '1 month')::date;
    end if;

    if date_trunc('month', old.rent_start)::date <= last_month then
      for month_value in
        select generated_month::date
        from generate_series(
          date_trunc('month', old.rent_start)::timestamp,
          last_month::timestamp,
          interval '1 month'
        ) as generated_month
      loop
        insert into public.rent_payments (
          owner_id, tenant_id, period_month, amount_due, amount_paid, method
        ) values (
          old.owner_id, old.id, month_value,
          old.monthly_rent, 0, 'manual'
        )
        on conflict (tenant_id, period_month) do nothing;
      end loop;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists tenants_snapshot_rent_history on public.tenants;
create trigger tenants_snapshot_rent_history
  before update of monthly_rent, rent_start on public.tenants
  for each row execute function public.snapshot_tenant_rent_history();

revoke all on function public.snapshot_tenant_rent_history() from public, anon, authenticated;
