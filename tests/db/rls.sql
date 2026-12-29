-- Two-account isolation checks. Any failed expectation raises and stops psql.
\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');

-- Runs a statement that must fail.
create function public.expect_error(statement text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    return;
  end;
  raise exception 'expected failure: %', statement;
end $$;

create function public.expect_count(query text, wanted bigint) returns void language plpgsql as $$
declare got bigint;
begin
  execute query into got;
  if got is distinct from wanted then raise exception '% returned %, wanted %', query, got, wanted; end if;
end $$;

set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', false);
insert into properties (id, name, unit_count, occupied_units) values ('10000000-0000-0000-0000-000000000001', 'A house', 2, 1);
insert into tenants (id, property_id, unit_label, full_name, monthly_rent) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '1', 'A tenant', 100);
insert into rent_payments (tenant_id, period_month, amount_due) values ('20000000-0000-0000-0000-000000000001', '2026-01-01', 100);
insert into leases (tenant_id, property_id, start_date) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '2026-01-01');
insert into maintenance_requests (property_id, title) values ('10000000-0000-0000-0000-000000000001', 'Leak');
insert into expenses (description, amount) values ('Paint', 5);
insert into storage.objects (bucket_id, name) values ('dwellory-private-docs', '00000000-0000-0000-0000-00000000000a/lease.pdf');
select expect_error($$update properties set occupied_units = 3$$);
select expect_error($$delete from properties$$);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', false);
select expect_count('select count(*) from ' || t, 0)
  from unnest(array['properties','tenants','leases','rent_payments','maintenance_requests','expenses','storage.objects']) t;
-- B cannot write as A, or attach records to A's property or tenant.
select expect_error($$insert into properties (owner_id, name, unit_count) values ('00000000-0000-0000-0000-00000000000a', 'x', 1)$$);
select expect_error($$insert into tenants (property_id, unit_label, full_name, monthly_rent) values ('10000000-0000-0000-0000-000000000001', '2', 'x', 1)$$);
select expect_error($$insert into rent_payments (tenant_id, period_month, amount_due) values ('20000000-0000-0000-0000-000000000001', '2026-02-01', 1)$$);
select expect_error($$insert into maintenance_requests (property_id, title) values ('10000000-0000-0000-0000-000000000001', 'x')$$);
select expect_error($$insert into expenses (property_id, description, amount) values ('10000000-0000-0000-0000-000000000001', 'x', 1)$$);
select expect_error($$insert into storage.objects (bucket_id, name) values ('dwellory-private-docs', '00000000-0000-0000-0000-00000000000a/x.pdf')$$);
-- Updates and deletes silently match nothing.
update properties set name = 'taken';
delete from expenses;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', false);
select expect_count($$select count(*) from properties where name = 'A house'$$, 1);
select expect_count('select count(*) from expenses', 1);

reset role;
set role anon;
select expect_error('select * from ' || t)
  from unnest(array['properties','tenants','leases','rent_payments','maintenance_requests','expenses']) t;
reset role;
\echo RLS checks passed
