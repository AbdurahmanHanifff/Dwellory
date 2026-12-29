-- Dwellory multi-tenant database baseline (Supabase/PostgreSQL)
-- Apply only to a new project after reviewing the deployment checklist.
create extension if not exists pgcrypto;

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  address text not null default '' check (length(address) <= 500),
  unit_count integer not null check (unit_count > 0),
  estimated_value numeric(14,2) not null default 0 check (estimated_value >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  property_id uuid not null,
  unit_label text not null check (length(trim(unit_label)) between 1 and 40),
  full_name text not null check (length(trim(full_name)) between 1 and 160),
  email text check (email is null or length(email) <= 254),
  phone text check (phone is null or length(phone) <= 40),
  monthly_rent numeric(12,2) not null check (monthly_rent > 0),
  tenancy_status text not null default 'active' check (tenancy_status in ('active','notice','ended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  unique (id, property_id, owner_id),
  foreign key (property_id, owner_id) references public.properties(id, owner_id) on delete restrict
);

create table public.leases (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  tenant_id uuid not null,
  property_id uuid not null,
  start_date date not null,
  end_date date,
  deposit_amount numeric(12,2) not null default 0 check (deposit_amount >= 0),
  document_path text,
  status text not null default 'draft' check (status in ('draft','active','expired','terminated')),
  notes text not null default '' check (length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  foreign key (tenant_id, property_id, owner_id) references public.tenants(id, property_id, owner_id) on delete restrict
);

create table public.rent_payments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  tenant_id uuid not null,
  period_month date not null check (extract(day from period_month) = 1),
  amount_due numeric(12,2) not null check (amount_due >= 0),
  amount_paid numeric(12,2) not null default 0 check (amount_paid >= 0),
  paid_at timestamptz,
  method text not null default 'manual' check (method in ('manual','bank_transfer','cash','other')),
  reference text check (reference is null or length(reference) <= 160),
  notes text not null default '' check (length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (amount_paid <= amount_due),
  unique (tenant_id, period_month),
  foreign key (tenant_id, owner_id) references public.tenants(id, owner_id) on delete restrict
);

create table public.maintenance_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  property_id uuid not null,
  tenant_id uuid,
  title text not null check (length(trim(title)) between 1 and 180),
  description text not null default '' check (length(description) <= 5000),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'open' check (status in ('open','scheduled','in_progress','completed','cancelled')),
  estimated_cost numeric(12,2) not null default 0 check (estimated_cost >= 0),
  actual_cost numeric(12,2) not null default 0 check (actual_cost >= 0),
  due_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (property_id, owner_id) references public.properties(id, owner_id) on delete restrict,
  foreign key (tenant_id, property_id, owner_id) references public.tenants(id, property_id, owner_id) on delete restrict
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  property_id uuid,
  category text not null default 'other' check (category in ('repairs','utilities','insurance','tax','management','supplies','other')),
  description text not null check (length(trim(description)) between 1 and 240),
  amount numeric(12,2) not null check (amount > 0),
  expense_date date not null default current_date,
  receipt_path text,
  notes text not null default '' check (length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (property_id, owner_id) references public.properties(id, owner_id) on delete restrict
);

create index properties_owner_idx on public.properties(owner_id);
create index tenants_owner_property_idx on public.tenants(owner_id, property_id);
create index leases_owner_tenant_idx on public.leases(owner_id, tenant_id);
create index rent_owner_period_idx on public.rent_payments(owner_id, period_month);
create index maintenance_owner_status_idx on public.maintenance_requests(owner_id, status);
create index expenses_owner_date_idx on public.expenses(owner_id, expense_date desc);

-- Set updated_at on updates, using a single trusted database clock.
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['properties','tenants','leases','rent_payments','maintenance_requests','expenses'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;

-- Enable owner-only row-level security on every tenant-scoped table.
alter table public.properties enable row level security;
alter table public.tenants enable row level security;
alter table public.leases enable row level security;
alter table public.rent_payments enable row level security;
alter table public.maintenance_requests enable row level security;
alter table public.expenses enable row level security;

create policy "owners manage own properties" on public.properties for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "owners manage own tenants" on public.tenants for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "owners manage own leases" on public.leases for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "owners manage own rent payments" on public.rent_payments for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "owners manage own maintenance" on public.maintenance_requests for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "owners manage own expenses" on public.expenses for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Never expose these tables to anonymous users. Do not put service-role keys in a browser.
revoke all on public.properties, public.tenants, public.leases, public.rent_payments, public.maintenance_requests, public.expenses from anon;
grant select, insert, update, delete on public.properties, public.tenants, public.leases, public.rent_payments, public.maintenance_requests, public.expenses to authenticated;


-- Private document bucket for lease and receipt uploads. Supabase Storage must be enabled.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dwellory-private-docs', 'dwellory-private-docs', false, 10485760,
  array['application/pdf','image/jpeg','image/png'])
on conflict (id) do update set public = false, file_size_limit = 10485760,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "users read own private docs" on storage.objects for select to authenticated
using (bucket_id = 'dwellory-private-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "users upload own private docs" on storage.objects for insert to authenticated
with check (bucket_id = 'dwellory-private-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "users update own private docs" on storage.objects for update to authenticated
using (bucket_id = 'dwellory-private-docs' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'dwellory-private-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "users delete own private docs" on storage.objects for delete to authenticated
using (bucket_id = 'dwellory-private-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);
