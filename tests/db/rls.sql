-- Two-account isolation checks. Any failed expectation raises and stops psql.
\set ON_ERROR_STOP on
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@x.com'), ('00000000-0000-0000-0000-00000000000b', 'b@x.com');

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
insert into leases (tenant_id, property_id, start_date, status) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '2026-01-01', 'active');
insert into maintenance_requests (property_id, title) values ('10000000-0000-0000-0000-000000000001', 'Leak');
insert into expenses (description, amount) values ('Paint', 5);
insert into storage.objects (bucket_id, name) values ('dwellory-private-docs', '00000000-0000-0000-0000-00000000000a/lease.pdf');
-- A signed-in workspace owner is limited to 20 paid assistant requests per UTC day.
select expect_count('select count(*) from generate_series(1, 20) g where public.claim_assistant_request(''00000000-0000-0000-0000-00000000000a'')', 20);
select expect_count('select count(*) from (select public.claim_assistant_request(''00000000-0000-0000-0000-00000000000a'') as ok) q where ok', 0);
-- Clients cannot inspect or alter the usage ledger directly.
select expect_error('select * from public.assistant_usage');
select expect_error('insert into public.assistant_usage (user_id, usage_date, request_count) values (''00000000-0000-0000-0000-00000000000a'', current_date, 0)');
select expect_error($$update properties set occupied_units = 3$$);
select expect_error($$delete from properties$$);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', false);
update marketplace_organization_members set accepted_at=now()
where organization_id='40000000-0000-0000-0000-000000000001' and user_id='00000000-0000-0000-0000-00000000000b';
select expect_error($$insert into marketplace_listings(seller_id,organization_id,country_code,purpose,property_type,title,price_amount,currency_code) values ('00000000-0000-0000-0000-00000000000b','40000000-0000-0000-0000-000000000001','GY','sale','house','Viewer cannot list',1,'GYD')$$);
-- Account B cannot spend against A's workspace before receiving an invitation.
select expect_count('select count(*) from (select public.claim_assistant_request(''00000000-0000-0000-0000-00000000000a'') as ok) q where ok', 0);
select expect_count('select count(*) from ' || t, 0)
  from unnest(array['properties','tenants','leases','rent_payments','maintenance_requests','expenses','storage.objects']) t;
-- B cannot write as A, or attach records to A's property or tenant.
-- A non-member cannot move out a tenant in A's workspace.
select expect_error($$select public.set_tenant_move_out('00000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000001', '2026-02-01')$$);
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
select expect_error('select public.claim_assistant_request(''00000000-0000-0000-0000-00000000000a'')');
select expect_error('select * from public.assistant_usage');
reset role;

-- Staff access: A adds B as a viewer, then promotes B to manager.
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', false);
insert into team_members (member_email, role) values ('b@x.com', 'viewer');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', false);
select expect_count('select count(*) from properties', 1);
select expect_count('select count(*) from storage.objects', 1);
-- A confirmed invited viewer may use their own quota for this workspace.
select expect_count('select count(*) from (select public.claim_assistant_request(''00000000-0000-0000-0000-00000000000a'') as ok) q where ok', 1);
select expect_error($$insert into expenses (owner_id, description, amount) values ('00000000-0000-0000-0000-00000000000a', 'x', 1)$$);
update properties set name = 'viewer edit';
select expect_count($$select count(*) from properties where name = 'A house'$$, 1);
-- A viewer cannot call the tenant rent update RPC to bypass role permissions.
select expect_error($rent$select public.update_tenant_with_rent_history(
  '00000000-0000-0000-0000-00000000000a',
  '20000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000001',
  '1', 'A tenant', 999, 1, current_date, null, null
)$rent$);
-- A viewer cannot promote themselves.
update team_members set role = 'manager';
select expect_count($$select count(*) from team_members where role = 'viewer'$$, 1);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', false);
update team_members set role = 'manager';

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', false);
insert into expenses (owner_id, description, amount) values ('00000000-0000-0000-0000-00000000000a', 'by manager', 1);
select expect_error($$update expenses set owner_id = '00000000-0000-0000-0000-00000000000b'$$);
select expect_error($$insert into team_members (owner_id, member_email) values ('00000000-0000-0000-0000-00000000000a', 'c@x.com')$$);

-- An unconfirmed address gets nothing.
reset role;
update auth.users set email_confirmed_at = null where email = 'b@x.com';
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', false);
select expect_count('select count(*) from properties', 0);
reset role;
\echo RLS checks passed

-- Moving a tenant to another property carries their lease and maintenance along.
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', false);
insert into properties (id, name, unit_count) values ('10000000-0000-0000-0000-000000000002', 'Second house', 1);
update tenants set property_id = '10000000-0000-0000-0000-000000000002' where id = '20000000-0000-0000-0000-000000000001';
select expect_count($$select count(*) from leases where property_id = '10000000-0000-0000-0000-000000000002'$$, 1);

-- Tenant rent changes snapshot old months and update the rent atomically.
update tenants set rent_start = '2026-01-01'
  where id = '20000000-0000-0000-0000-000000000001';
select public.update_tenant_with_rent_history(
  '00000000-0000-0000-0000-00000000000a',
  '20000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '2', 'A tenant revised', 200, 1, '2026-01-01', null, null
);
select expect_count(
  $rent$select count(*) from rent_payments
    where tenant_id = '20000000-0000-0000-0000-000000000001'
      and period_month >= '2026-01-01'
      and period_month < date_trunc('month', current_date)::date$rent$,
  (extract(year from current_date)::integer - 2026) * 12
    + extract(month from current_date)::integer - 1
);
select expect_count($rent$select count(*) from rent_payments
  where tenant_id = '20000000-0000-0000-0000-000000000001'
    and period_month = '2026-01-01' and amount_due = 100$rent$, 1);
select expect_count($rent$select count(*) from tenants
  where id = '20000000-0000-0000-0000-000000000001'
    and monthly_rent = 200 and full_name = 'A tenant revised'$rent$, 1);

-- Direct table updates are protected by the same snapshot trigger.
insert into tenants (id, property_id, unit_label, full_name, monthly_rent, rent_start)
values ('20000000-0000-0000-0000-000000000003',
  '10000000-0000-0000-0000-000000000002', 'D', 'Direct update tenant', 100, '2026-01-01');
update tenants set monthly_rent = 150
  where id = '20000000-0000-0000-0000-000000000003';
select expect_count(
  $rent$select count(*) from rent_payments
    where tenant_id = '20000000-0000-0000-0000-000000000003'
      and period_month >= '2026-01-01'
      and period_month < date_trunc('month', current_date)::date$rent$,
  (extract(year from current_date)::integer - 2026) * 12
    + extract(month from current_date)::integer - 1
);
select expect_count($rent$select count(*) from rent_payments
  where tenant_id = '20000000-0000-0000-0000-000000000003' and amount_due = 100$rent$,
  (extract(year from current_date)::integer - 2026) * 12
    + extract(month from current_date)::integer - 1
);
-- Correcting only the rent-start date also preserves prior months at the old rent.
insert into tenants (id, property_id, unit_label, full_name, monthly_rent, rent_start)
values ('20000000-0000-0000-0000-000000000004',
  '10000000-0000-0000-0000-000000000002', 'S', 'Start date edit tenant', 125, '2026-01-01');
update tenants set rent_start = current_date
  where id = '20000000-0000-0000-0000-000000000004';
select expect_count(
  $rent$select count(*) from rent_payments
    where tenant_id = '20000000-0000-0000-0000-000000000004'
      and period_month >= '2026-01-01'
      and period_month < date_trunc('month', current_date)::date$rent$,
  (extract(year from current_date)::integer - 2026) * 12
    + extract(month from current_date)::integer - 1
);
select expect_count($rent$select count(*) from rent_payments
  where tenant_id = '20000000-0000-0000-0000-000000000004' and amount_due = 125$rent$,
  (extract(year from current_date)::integer - 2026) * 12
    + extract(month from current_date)::integer - 1
);
-- A failed property change rolls back all historical snapshot inserts.
insert into tenants (id, property_id, unit_label, full_name, monthly_rent, rent_start)
values ('20000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000002', 'F', 'Rollback tenant', 100,
  (date_trunc('month', current_date) - interval '2 months')::date);
select expect_error($rent$select public.update_tenant_with_rent_history(
  '00000000-0000-0000-0000-00000000000a',
  '20000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000099',
  'F', 'Rollback tenant', 500, 1,
  (date_trunc('month', current_date) - interval '2 months')::date,
  null, null
)$rent$);
select expect_count($rent$select count(*) from rent_payments
  where tenant_id = '20000000-0000-0000-0000-000000000002'$rent$, 0);
select expect_count($rent$select count(*) from tenants
  where id = '20000000-0000-0000-0000-000000000002' and monthly_rent = 100$rent$, 1);

-- Tenant move-out and active lease termination commit together.
-- The move-out RPC rejects future dates and dates before the tenancy starts.
select expect_error($rent$select public.set_tenant_move_out(
  '00000000-0000-0000-0000-00000000000a',
  '20000000-0000-0000-0000-000000000001',
  current_date + 1
)$rent$);
select expect_error($rent$select public.set_tenant_move_out(
  '00000000-0000-0000-0000-00000000000a',
  '20000000-0000-0000-0000-000000000001',
  '2025-12-31'
)$rent$);
select expect_count($rent$select count(*) from tenants
  where id = '20000000-0000-0000-0000-000000000001'
    and tenancy_status = 'active' and ended_on is null$rent$, 1);

select public.set_tenant_move_out(
  '00000000-0000-0000-0000-00000000000a',
  '20000000-0000-0000-0000-000000000001',
  (date_trunc('month', current_date) - interval '1 day')::date
);
select expect_count($$select count(*) from tenants where id = '20000000-0000-0000-0000-000000000001' and tenancy_status = 'ended' and ended_on = (date_trunc('month', current_date) - interval '1 day')::date$$, 1);
select expect_count($rent$select count(*) from leases where tenant_id = '20000000-0000-0000-0000-000000000001' and status = 'terminated'$rent$, 1);
select expect_error($rent$insert into leases (tenant_id, property_id, start_date, status)
  values ('20000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000002', '2026-01-01', 'active')$rent$);
select expect_error($rent$insert into leases (tenant_id, property_id, start_date, status)
  values ('20000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000002', current_date, 'terminated')$rent$);
select expect_error($rent$update leases set status = 'active'
  where tenant_id = '20000000-0000-0000-0000-000000000001'$rent$);
select expect_count($rent$select count(*) from leases where tenant_id = '20000000-0000-0000-0000-000000000001' and status = 'terminated'$rent$, 1);

reset role;
\echo Tenant move checks passed


-- Global marketplace isolation and public discovery checks.
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', false);
insert into marketplace_listings (id,seller_id,country_code,region,locality,purpose,property_type,title,price_amount,currency_code,status,published_at)
values ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','GY','Demerara-Mahaica','Georgetown','sale','house','Test global marketplace house',25000000,'GYD','pending_review',null);
insert into marketplace_listings (id,seller_id,country_code,purpose,property_type,title,price_amount,currency_code)
values ('30000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000a','US','sale','land','Private draft listing',125000,'USD');
insert into marketplace_favorites(user_id,listing_id)
values ('00000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-000000000001');
insert into marketplace_saved_searches(user_id,name,filters)
values ('00000000-0000-0000-0000-00000000000a','Homes in Guyana','{"country_code":"GY","purpose":"sale"}');
select expect_count('select count(*) from marketplace_listings',2);
select expect_error($$insert into marketplace_listings(seller_id,country_code,purpose,property_type,title,price_amount,currency_code,status,verification_status) values ('00000000-0000-0000-0000-00000000000a','GY','sale','house','Self verified listing',1,'GYD','pending_review','verified')$$);
select expect_error($$insert into marketplace_listings(seller_id,country_code,purpose,property_type,title,price_amount,currency_code,status,published_at) values ('00000000-0000-0000-0000-00000000000a','GY','sale','house','Seller set publication date',1,'GYD','pending_review',now())$$);
select expect_error($$update marketplace_listings set status = 'published', published_at = now() where id = '30000000-0000-0000-0000-000000000001'$$);
select expect_error($$update marketplace_listings set expires_at = now() + interval '365 days' where id = '30000000-0000-0000-0000-000000000001'$$);
select expect_error($$insert into marketplace_listings(seller_id,country_code,purpose,property_type,title,price_amount,currency_code,status,published_at) values ('00000000-0000-0000-0000-00000000000a','GY','sale','house','Unreviewed public listing',1,'GYD','published',now())$$);
select expect_count('select count(*) from marketplace_favorites',1);
select expect_error($$insert into marketplace_organizations(owner_id,name,country_code,verification_status)
values ('00000000-0000-0000-0000-00000000000a','Self Verified Agency','GY','verified')$$);
insert into marketplace_organizations(id,owner_id,name,country_code)
values ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','Test Realty','GY');
select expect_error($$update marketplace_organizations set verification_status = 'verified' where id = '40000000-0000-0000-0000-000000000001'$$);
insert into marketplace_organization_members(organization_id,user_id,member_role,accepted_at)
values ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b','viewer',null);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', false);
update marketplace_organization_members set accepted_at=now()
where organization_id='40000000-0000-0000-0000-000000000001' and user_id='00000000-0000-0000-0000-00000000000b';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', false);
update marketplace_listings set organization_id = '40000000-0000-0000-0000-000000000001'
where id = '30000000-0000-0000-0000-000000000002';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', false);
select expect_error($$insert into marketplace_listings(seller_id,organization_id,country_code,purpose,property_type,title,price_amount,currency_code) values ('00000000-0000-0000-0000-00000000000b','40000000-0000-0000-0000-000000000001','GY','sale','house','Viewer cannot list',1,'GYD')$$);
select expect_error($$update marketplace_organization_members set member_role='admin'
where organization_id='40000000-0000-0000-0000-000000000001' and user_id='00000000-0000-0000-0000-00000000000b'$$);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', false);
insert into marketplace_listing_media(listing_id,seller_id,object_path,media_type)
values ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a',
'listings/30000000-0000-0000-0000-000000000001/cover.jpg','image');
insert into storage.objects(bucket_id,name)
values ('dwellory-listing-media','listings/30000000-0000-0000-0000-000000000001/cover.jpg');
select expect_error($$update marketplace_listing_media set moderation_status = 'approved' where listing_id = '30000000-0000-0000-0000-000000000001'$$);

select expect_error($$insert into marketplace_listings(seller_id,country_code,purpose,property_type,title,price_amount,currency_code) values ('00000000-0000-0000-0000-00000000000b','GY','sale','house','Not your listing',1,'GYD')$$);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', false);
select expect_count('select count(*) from marketplace_listings',0);
select expect_count('select count(*) from marketplace_favorites',0);
select expect_count($$with changed as (update marketplace_listings set title = 'Hijacked listing' where id = '30000000-0000-0000-0000-000000000001' returning 1) select count(*) from changed$$,0);
select expect_error($$insert into marketplace_favorites(user_id,listing_id) values ('00000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-000000000001')$$);
select expect_error($$insert into storage.objects(bucket_id,name) values ('dwellory-listing-media','listings/30000000-0000-0000-0000-000000000001/other.jpg')$$);
reset role;
set role service_role;
insert into marketplace_listings(id,seller_id,country_code,purpose,property_type,title,price_amount,currency_code,status,published_at,expires_at)
values ('30000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000a','GY','sale','house','Expired published listing',100,'GYD','published',now(),now()-interval '1 day');
reset role;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', false);
select expect_count('select count(*) from marketplace_listings',0);
select expect_error($$insert into marketplace_enquiries(listing_id,buyer_id,message)
values ('30000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000b','Enquiry for an expired listing must fail')$$);
select expect_error($$insert into marketplace_reports(listing_id,reporter_id,reason)
values ('30000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000b','fraud')$$);
reset role;
set role service_role;
insert into marketplace_listings(id,seller_id,organization_id,country_code,purpose,property_type,title,price_amount,currency_code,status)
values ('30000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-00000000000b','40000000-0000-0000-0000-000000000001','GY','sale','house','Viewer owned agency listing',100,'GYD','pending_review');
insert into storage.objects(bucket_id,name)
values ('dwellory-listing-media','listings/30000000-0000-0000-0000-000000000004/seed.jpg');
reset role;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', false);
select expect_error($$insert into marketplace_listing_media(listing_id,seller_id,object_path,media_type)
values ('30000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-00000000000b','listings/30000000-0000-0000-0000-000000000004/viewer.jpg','image')$$);
select expect_error($$insert into storage.objects(bucket_id,name)
values ('dwellory-listing-media','listings/30000000-0000-0000-0000-000000000004/viewer.jpg')$$);
select expect_count($$with changed as (update storage.objects set name='listings/30000000-0000-0000-0000-000000000004/renamed.jpg'
where bucket_id='dwellory-listing-media' and name='listings/30000000-0000-0000-0000-000000000004/seed.jpg' returning 1) select count(*) from changed$$,0);
select expect_count($$with changed as (delete from storage.objects where bucket_id='dwellory-listing-media' and name='listings/30000000-0000-0000-0000-000000000004/seed.jpg' returning 1) select count(*) from changed$$,0);
reset role;
set role anon;
select set_config('request.jwt.claims','{}',false);
select expect_count('select count(*) from marketplace_public_listings',0);
select expect_count('select count(id) from marketplace_listings',0);
select expect_error('select seller_id from marketplace_listings');
select expect_error('select location_lat from marketplace_listings');
select expect_count('select count(*) from marketplace_public_listing_media',0);
select expect_count('select count(id) from marketplace_listing_media',0);
select expect_error('select seller_id from marketplace_listing_media');
select expect_count($$select count(*) from storage.objects where bucket_id='dwellory-listing-media'$$,0);
select expect_error('select * from marketplace_favorites');
select expect_error('select * from marketplace_enquiries');
select expect_error('select * from marketplace_reports');
select expect_error('select seller_id from marketplace_public_listings');
reset role;
-- Approved content cannot be changed without review, private locations stay private, files cannot be swapped.
reset role;
set role service_role;
insert into marketplace_listings(id,seller_id,country_code,purpose,property_type,title,price_amount,currency_code,status,published_at)
values ('30000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-00000000000a','GY','sale','house','Approved listing to edit',100,'GYD','published',now());
reset role;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', false);
select expect_error('select location_lat from marketplace_listings');
select expect_error('select address_display from marketplace_listings');
update marketplace_listings set price_amount = 1 where id = '30000000-0000-0000-0000-000000000005';
select expect_count($$select count(*) from marketplace_listings where id='30000000-0000-0000-0000-000000000005' and status='pending_review'$$,1);
insert into storage.objects(bucket_id,name) values ('dwellory-listing-media','listings/30000000-0000-0000-0000-000000000005/a.jpg');
insert into marketplace_listing_media(listing_id,seller_id,object_path,media_type)
values ('30000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-00000000000a','listings/30000000-0000-0000-0000-000000000005/a.jpg','image');
reset role;
set role service_role;
update marketplace_listing_media set moderation_status='approved' where object_path='listings/30000000-0000-0000-0000-000000000005/a.jpg';
reset role;
set role authenticated;
delete from storage.objects where name='listings/30000000-0000-0000-0000-000000000005/a.jpg';
select expect_error($$insert into storage.objects(bucket_id,name) values ('dwellory-listing-media','listings/30000000-0000-0000-0000-000000000005/a.jpg')$$);
reset role;
