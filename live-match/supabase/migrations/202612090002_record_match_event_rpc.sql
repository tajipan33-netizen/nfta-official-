create or replace function public.record_match_event(
  p_match_id uuid, p_minute integer, p_event_type text, p_body text,
  p_team_id uuid default null, p_player_id uuid default null,
  p_related_player_id uuid default null, p_metadata jsonb default '{}'::jsonb
)
returns public.match_events language plpgsql security invoker set search_path = ''
as $$
declare v_match public.matches; v_event public.match_events;
begin
  if not (select private.is_match_admin()) then raise exception '관리자 권한이 필요합니다.' using errcode = '42501'; end if;
  if p_minute < 0 or p_minute > 130 then raise exception '경기 시간은 0~130분 사이여야 합니다.'; end if;
  if p_event_type not in ('goal','assist','yellow','red','substitution','injury','save','commentary') then raise exception '지원하지 않는 이벤트 유형입니다.'; end if;
  select * into v_match from public.matches where id = p_match_id for update;
  if not found then raise exception '경기를 찾을 수 없습니다.'; end if;
  insert into public.match_events(match_id, minute, event_type, body, team_id, player_id, related_player_id, metadata)
  values (p_match_id, p_minute, p_event_type, p_body, p_team_id, p_player_id, p_related_player_id, coalesce(p_metadata, '{}'::jsonb))
  returning * into v_event;
  if p_event_type = 'goal' then
    if p_team_id = v_match.home_team_id then update public.matches set home_score = home_score + 1, updated_at = now() where id = p_match_id;
    elsif p_team_id = v_match.away_team_id then update public.matches set away_score = away_score + 1, updated_at = now() where id = p_match_id;
    else raise exception '득점 팀은 해당 경기의 홈팀 또는 원정팀이어야 합니다.'; end if;
  end if;
  return v_event;
end;
$$;
revoke all on function public.record_match_event(uuid, integer, text, text, uuid, uuid, uuid, jsonb) from public;
grant execute on function public.record_match_event(uuid, integer, text, text, uuid, uuid, uuid, jsonb) to authenticated;