-- The day a tenancy ended. Rent is billed up to that month and the history stays.
alter table public.tenants add column ended_on date;
update public.tenants set ended_on = updated_at::date where tenancy_status = 'ended';
