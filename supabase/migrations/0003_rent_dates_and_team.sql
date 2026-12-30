-- Rent due dates and staff access to an owner's workspace.

alter table public.tenants
  add column rent_due_day integer not null default 1 check (rent_due_day between 1 and 28),
  add column rent_start date not null default current_date;

create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  owner_email text,
  member_email text not null check (member_email = lower(trim(member_email)) and length(member_email) between 3 and 254),
  role text not null default 'viewer' check (role in ('viewer','manager')),
  created_at timestamptz not null default now(),
  unique (owner_id, member_email)
);
create index team_members_email_idx on public.team_members(member_email);

-- The owner's address is taken from the account, never from the client.
create function public.set_owner_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select email into new.owner_email from auth.users where id = new.owner_id;
  return new;
end $$;
create trigger team_members_owner_email before insert or update on public.team_members
  for each row execute function public.set_owner_email();

-- Membership is matched on a confirmed email address. Keep "Confirm email" switched on.
create function public.my_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(email) from auth.users where id = auth.uid() and email_confirmed_at is not null
$$;

create function public.has_access(workspace uuid, need_write boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select workspace = auth.uid() or exists (
    select 1 from public.team_members m
    where m.owner_id = workspace and m.member_email = public.my_email()
      and (not need_write or m.role = 'manager'))
$$;

alter table public.team_members enable row level security;
create policy "owners manage their team" on public.team_members for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "members see their invitations" on public.team_members for select to authenticated
  using (member_email = (select public.my_email()));
revoke all on public.team_members from anon;
grant select, insert, update, delete on public.team_members to authenticated;

-- A record can never move to another workspace.
create function public.keep_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'owner_id cannot be changed';
  end if;
  return new;
end $$;

do $$
declare t text; old_policy text;
begin
  foreach t in array array['properties','tenants','leases','rent_payments','maintenance_requests','expenses'] loop
    for old_policy in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', old_policy, t);
    end loop;
    execute format('create policy "read workspace" on public.%I for select to authenticated using (public.has_access(owner_id, false))', t);
    execute format('create policy "add to workspace" on public.%I for insert to authenticated with check (public.has_access(owner_id, true))', t);
    execute format('create policy "change workspace" on public.%I for update to authenticated using (public.has_access(owner_id, true)) with check (public.has_access(owner_id, true))', t);
    execute format('create policy "delete from workspace" on public.%I for delete to authenticated using (public.has_access(owner_id, true))', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.keep_owner()', t || '_keep_owner', t);
  end loop;
end $$;

-- Documents live under <workspace id>/..., with the same access as the records.
create function public.folder_access(folder text, need_write boolean) returns boolean
language sql stable set search_path = '' as $$
  select case when folder ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then public.has_access(folder::uuid, need_write) else false end
$$;

drop policy "users read own private docs" on storage.objects;
drop policy "users upload own private docs" on storage.objects;
drop policy "users update own private docs" on storage.objects;
drop policy "users delete own private docs" on storage.objects;
create policy "read workspace docs" on storage.objects for select to authenticated
  using (bucket_id = 'dwellory-private-docs' and public.folder_access((storage.foldername(name))[1], false));
create policy "add workspace docs" on storage.objects for insert to authenticated
  with check (bucket_id = 'dwellory-private-docs' and public.folder_access((storage.foldername(name))[1], true));
create policy "delete workspace docs" on storage.objects for delete to authenticated
  using (bucket_id = 'dwellory-private-docs' and public.folder_access((storage.foldername(name))[1], true));
