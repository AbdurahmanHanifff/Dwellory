-- Minimal stand-in for the parts of Supabase the migrations rely on. Test databases only.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$
  select nullif(coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::json ->> 'sub', '')::uuid
$$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id serial primary key, bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(n text) returns text[] language sql immutable as $$
  select (string_to_array(n, '/'))[1:array_length(string_to_array(n, '/'), 1) - 1]
$$;
grant usage on schema public, auth, storage to anon, authenticated;
grant select, insert, update, delete on storage.objects to authenticated;
grant usage on sequence storage.objects_id_seq to authenticated;

grant usage on schema storage to service_role;
grant all on storage.objects, storage.buckets to service_role;
grant usage, select on sequence storage.objects_id_seq to service_role;

grant usage on schema storage to authenticated, anon, service_role;
