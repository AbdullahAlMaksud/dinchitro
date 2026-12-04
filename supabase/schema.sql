begin;
create table if not exists public.archive_readers(email text primary key check(email=lower(email)));
create table if not exists public.daily_logs(day date primary key, snapshot jsonb not null, revision bigint not null default 1);
alter table public.archive_readers enable row level security;
alter table public.daily_logs enable row level security;
revoke all on public.archive_readers, public.daily_logs from public, anon, authenticated;
grant select on public.archive_readers,public.daily_logs to authenticated;
grant select,insert,update,delete on public.daily_logs to service_role;
drop policy if exists own_membership on public.archive_readers;
create policy own_membership on public.archive_readers for select to authenticated using (
 email=lower(auth.jwt()->>'email') and auth.jwt()->'app_metadata'->>'provider'='google'
);
drop policy if exists reader_access on public.daily_logs;
create policy reader_access on public.daily_logs for select to authenticated using (
 exists(select 1 from public.archive_readers where email=lower(auth.jwt()->>'email'))
);
create or replace function public.restrict_archive_signup(event jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if event->'user'->'app_metadata'->>'provider'='google' and exists (
 select 1 from public.archive_readers where email=lower(event->'user'->>'email')) then return '{}'::jsonb; end if;
 return '{"error":{"http_code":403,"message":"This archive is invitation only."}}'::jsonb;
end;
$$;
revoke execute on function public.restrict_archive_signup(jsonb) from public,anon,authenticated;
grant execute on function public.restrict_archive_signup(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;
commit;
