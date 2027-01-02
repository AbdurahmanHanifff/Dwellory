-- Bound paid AI usage per signed-in account and UTC day.
-- The edge function can invoke the SECURITY DEFINER claim function, but clients
-- cannot read or modify the usage ledger directly.
create table public.assistant_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null,
  request_count integer not null default 0 check (request_count between 0 and 20),
  primary key (user_id, usage_date)
);

alter table public.assistant_usage enable row level security;
revoke all on public.assistant_usage from public, anon, authenticated;

create function public.claim_assistant_request(workspace uuid) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null or not public.has_access(workspace, false) then
    return false;
  end if;

  insert into public.assistant_usage (user_id, usage_date, request_count)
  values (caller, (now() at time zone 'UTC')::date, 1)
  on conflict (user_id, usage_date) do update
    set request_count = public.assistant_usage.request_count + 1
    where public.assistant_usage.request_count < 20;

  return found;
end;
$$;

revoke all on function public.claim_assistant_request(uuid) from public, anon;
grant execute on function public.claim_assistant_request(uuid) to authenticated;
