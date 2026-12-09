
create or replace function public.is_match_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.is_match_admin();
$$;
revoke all on function public.is_match_admin() from public;
grant execute on function public.is_match_admin() to authenticated;
