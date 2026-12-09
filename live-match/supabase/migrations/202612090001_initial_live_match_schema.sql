create schema if not exists private;

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 60),
  logo_url text,
  created_at timestamptz not null default now()
);
create table public.players (
  id uuid primary key default gen_random_uuid(),
  team_id uuid references public.teams(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  position text not null default 'MF',
  overall integer not null default 70 check (overall between 1 and 99),
  shirt_number integer check (shirt_number between 1 and 99),
  photo_url text,
  attributes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index players_team_id_idx on public.players(team_id);
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'NFTA LIVE MATCH',
  home_team_id uuid references public.teams(id) on delete set null,
  away_team_id uuid references public.teams(id) on delete set null,
  status text not null default 'upcoming' check (status in ('upcoming','live','halftime','finished')),
  minute integer not null default 0 check (minute between 0 and 120),
  home_score integer not null default 0 check (home_score >= 0),
  away_score integer not null default 0 check (away_score >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index matches_status_updated_idx on public.matches(status, updated_at desc);
create table public.match_events (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  minute integer not null check (minute between 0 and 130),
  event_type text not null check (event_type in ('goal','assist','yellow','red','substitution','injury','save','commentary')),
  team_id uuid references public.teams(id) on delete set null,
  player_id uuid references public.players(id) on delete set null,
  related_player_id uuid references public.players(id) on delete set null,
  body text not null check (char_length(body) between 1 and 1000),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index match_events_match_minute_idx on public.match_events(match_id, minute, created_at);
create table public.spectators (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  nickname text not null check (char_length(nickname) between 2 and 20),
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index spectators_match_last_seen_idx on public.spectators(match_id, last_seen_at desc);
create table private.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create or replace function private.is_match_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from private.admin_users where user_id = (select auth.uid())); $$;
revoke all on function private.is_match_admin() from public;
grant execute on function private.is_match_admin() to authenticated;
alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.matches enable row level security;
alter table public.match_events enable row level security;
alter table public.spectators enable row level security;
alter table private.admin_users enable row level security;
revoke all on public.teams, public.players, public.matches, public.match_events, public.spectators from anon, authenticated;
grant select on public.teams, public.players, public.matches, public.match_events, public.spectators to anon, authenticated;
grant insert on public.spectators to anon, authenticated;
grant update, insert, delete on public.teams, public.players, public.matches, public.match_events to authenticated;
create policy "public read teams" on public.teams for select to anon, authenticated using (true);
create policy "public read players" on public.players for select to anon, authenticated using (true);
create policy "public read matches" on public.matches for select to anon, authenticated using (true);
create policy "public read match events" on public.match_events for select to anon, authenticated using (true);
create policy "public read spectators" on public.spectators for select to anon, authenticated using (true);
create policy "public join as spectator" on public.spectators for insert to anon, authenticated with check (char_length(nickname) between 2 and 20);
create policy "admin manage teams" on public.teams for all to authenticated using ((select private.is_match_admin())) with check ((select private.is_match_admin()));
create policy "admin manage players" on public.players for all to authenticated using ((select private.is_match_admin())) with check ((select private.is_match_admin()));
create policy "admin manage matches" on public.matches for all to authenticated using ((select private.is_match_admin())) with check ((select private.is_match_admin()));
create policy "admin manage events" on public.match_events for all to authenticated using ((select private.is_match_admin())) with check ((select private.is_match_admin()));
create or replace function public.advance_match_three_minutes(p_match_id uuid)
returns public.matches language plpgsql security invoker set search_path = ''
as $$
declare v_match public.matches; v_next_minute integer;
begin
  if not (select private.is_match_admin()) then raise exception '관리자 권한이 필요합니다.' using errcode = '42501'; end if;
  select * into v_match from public.matches where id = p_match_id for update;
  if not found then raise exception '경기를 찾을 수 없습니다.'; end if;
  if v_match.status not in ('live','halftime') then raise exception '진행 중인 경기만 시간을 이동할 수 있습니다.'; end if;
  v_next_minute := least(v_match.minute + 3, 90);
  update public.matches set minute = v_next_minute,
    status = case when v_next_minute = 45 then 'halftime' when v_next_minute >= 90 then 'finished' else 'live' end,
    updated_at = now() where id = p_match_id returning * into v_match;
  return v_match;
end;
$$;
revoke all on function public.advance_match_three_minutes(uuid) from public;
grant execute on function public.advance_match_three_minutes(uuid) to authenticated;
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.matches;
    alter publication supabase_realtime add table public.match_events;
    alter publication supabase_realtime add table public.spectators;
  end if;
exception when duplicate_object then null; end $$;