-- Keep the access helpers from being called without signing in.
revoke execute on function public.set_owner_email() from public, anon, authenticated;
revoke execute on function public.my_email() from public, anon;
revoke execute on function public.has_access(uuid, boolean) from public, anon;
grant execute on function public.my_email() to authenticated;
grant execute on function public.has_access(uuid, boolean) to authenticated;
