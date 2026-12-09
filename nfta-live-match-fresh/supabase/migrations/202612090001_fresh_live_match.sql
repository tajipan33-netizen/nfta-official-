-- NFTA LIVE MATCH fresh database schema
-- Admin access is restricted to the verified account email in the JWT.
create extension if not exists pgcrypto;

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  home_team text not null,
  away_team text not null,
  home_score integer not null default 0 check (home_score >= 0),
  away_score integer not null default 0 check (away_score >= 0),
  minute integer not null default 0 check (minute >= 0),
  status text not null default 'scheduled'
    check (status in ('scheduled', 'live', 'halftime', 'finished')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.match_events (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  minute integer not null default 0 check (minute >= 0),
  event_type text not null default 'commentary',
  description text not null,
  team text,
  player_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.spectators (
  id uuid primary key default gen_random_uuid(),
  nickname text not null check (char_length(trim(nickname)) between 1 and 24),
  created_at timestamptz not null default now()
);

create index if not exists match_events_match_minute_idx
  on public.match_events(match_id, minute, created_at);
create index if not exists matches_created_at_idx
  on public.matches(created_at desc);

create or replace function public.is_match_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce((auth.jwt() ->> 'email') = 'tajipan33@gmail.com', false);
$$;

revoke all on function public.is_match_admin() from public;
grant execute on function public.is_match_admin() to authenticated;

alter table public.matches enable row level security;
alter table public.match_events enable row level security;
alter table public.spectators enable row level security;

drop policy if exists "matches are visible to everyone" on public.matches;
create policy "matches are visible to everyone"
  on public.matches for select to anon, authenticated using (true);

drop policy if exists "admins create matches" on public.matches;
create policy "admins create matches"
  on public.matches for insert to authenticated
  with check (public.is_match_admin() and (created_by is null or created_by = (select auth.uid())));

drop policy if exists "admins update matches" on public.matches;
create policy "admins update matches"
  on public.matches for update to authenticated
  using (public.is_match_admin())
  with check (public.is_match_admin());

drop policy if exists "match events are visible to everyone" on public.match_events;
create policy "match events are visible to everyone"
  on public.match_events for select to anon, authenticated using (true);

drop policy if exists "admins add match events" on public.match_events;
create policy "admins add match events"
  on public.match_events for insert to authenticated
  with check (public.is_match_admin());

drop policy if exists "spectators can view nicknames" on public.spectators;
create policy "spectators can view nicknames"
  on public.spectators for select to authenticated using (true);

drop policy if exists "signed-in users join as spectators" on public.spectators;
create policy "signed-in users join as spectators"
  on public.spectators for insert to authenticated with check (true);

grant select on public.matches, public.match_events to anon, authenticated;
grant insert, update on public.matches to authenticated;
grant select, insert on public.match_events to authenticated;
grant select, insert on public.spectators to authenticated;

create or replace function public.advance_match_three_minutes(p_match_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_minute integer;
begin
  if not public.is_match_admin() then
    raise exception '관리자 권한이 필요합니다.';
  end if;

  update public.matches
     set minute = minute + 3,
         status = case when minute + 3 >= 90 then 'finished' else 'live' end,
         updated_at = now()
   where id = p_match_id
     and status in ('scheduled', 'live')
  returning minute into v_minute;

  if v_minute is null then
    raise exception '진행 가능한 경기를 찾을 수 없습니다.';
  end if;

  return v_minute;
end;
$$;

revoke all on function public.advance_match_three_minutes(uuid) from public;
grant execute on function public.advance_match_three_minutes(uuid) to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'matches') then
    alter publication supabase_realtime add table public.matches;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'match_events') then
    alter publication supabase_realtime add table public.match_events;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'spectators') then
    alter publication supabase_realtime add table public.spectators;
  end if;
end $$;
