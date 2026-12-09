import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { Activity, ArrowRight, Clock3, Eye, LogIn, LogOut, Plus, Radio, Shield, Users, Zap } from 'lucide-react';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

const eventNames = { goal:'GOAL', assist:'ASSIST', yellow:'YELLOW CARD', red:'RED CARD', substitution:'SUBSTITUTION', injury:'INJURY', save:'SAVE', commentary:'COMMENTARY' };
const statusNames = { upcoming:'예정', live:'LIVE', halftime:'하프타임', finished:'종료' };
const fmtMinute = (m) => m === 0 ? '00′' : `${m}′`;

export default function App() {
  const [matches, setMatches] = useState([]);
  const [teams, setTeams] = useState([]);
  const [players, setPlayers] = useState([]);
  const [events, setEvents] = useState([]);
  const [spectators, setSpectators] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [nickname, setNickname] = useState('');
  const [joined, setJoined] = useState(false);
  const [session, setSession] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [teamName, setTeamName] = useState('');
  const [teamLogo, setTeamLogo] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [playerPosition, setPlayerPosition] = useState('FW');
  const [playerOverall, setPlayerOverall] = useState('75');
  const [playerPhoto, setPlayerPhoto] = useState('');
  const [playerTeam, setPlayerTeam] = useState('');
  const [homeTeam, setHomeTeam] = useState('');
  const [awayTeam, setAwayTeam] = useState('');
  const [matchTitle, setMatchTitle] = useState('NFTA LIVE MATCH');
  const [eventType, setEventType] = useState('commentary');
  const [eventBody, setEventBody] = useState('');
  const [eventTeam, setEventTeam] = useState('');
  const [eventPlayer, setEventPlayer] = useState('');

  const selected = matches.find(m => m.id === selectedId) || matches[0] || null;
  const home = teams.find(t => t.id === selected?.home_team_id);
  const away = teams.find(t => t.id === selected?.away_team_id);
  const matchPlayers = players.filter(p => p.team_id === home?.id || p.team_id === away?.id);

  const loadBase = useCallback(async () => {
    if (!supabase) return;
    const [{ data: t }, { data: p }, { data: m }] = await Promise.all([
      supabase.from('teams').select('*').order('name'),
      supabase.from('players').select('*').order('overall', { ascending: false }),
      supabase.from('matches').select('*').order('updated_at', { ascending: false })
    ]);
    setTeams(t || []); setPlayers(p || []); setMatches(m || []);
    if (!selectedId && m?.[0]) setSelectedId(m[0].id);
  }, [selectedId]);

  const loadMatchData = useCallback(async (id) => {
    if (!supabase || !id) { setEvents([]); setSpectators([]); return; }
    const [{ data: e }, { data: s }] = await Promise.all([
      supabase.from('match_events').select('*').eq('match_id', id).order('created_at', { ascending: false }).limit(80),
      supabase.from('spectators').select('*').eq('match_id', id).order('joined_at', { ascending: false }).limit(40)
    ]);
    setEvents(e || []); setSpectators(s || []);
  }, []);

  useEffect(() => { loadBase(); }, [loadBase]);
  useEffect(() => { loadMatchData(selectedId); }, [selectedId, loadMatchData]);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!supabase || !selectedId) return;
    const channel = supabase.channel(`match-${selectedId}`)
      .on('postgres_changes', { event:'*', schema:'public', table:'matches', filter:`id=eq.${selectedId}` }, loadBase)
      .on('postgres_changes', { event:'*', schema:'public', table:'match_events', filter:`match_id=eq.${selectedId}` }, () => loadMatchData(selectedId))
      .on('postgres_changes', { event:'*', schema:'public', table:'spectators', filter:`match_id=eq.${selectedId}` }, () => loadMatchData(selectedId))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [selectedId, loadBase, loadMatchData]);
  useEffect(() => {
    if (!supabase || !session?.user) { setIsAdmin(false); return; }
    supabase.rpc('is_match_admin').then(({ data }) => setIsAdmin(Boolean(data)));
  }, [session]);

  const flash = (msg) => { setNotice(msg); window.setTimeout(() => setNotice(''), 3500); };
  const run = async (fn) => {
    if (!supabase) return flash('먼저 Supabase 환경변수를 연결해야 합니다.');
    setBusy(true);
    try { await fn(); } catch (e) { flash(e.message || '요청을 처리하지 못했습니다.'); }
    finally { setBusy(false); }
  };

  const joinAsSpectator = () => run(async () => {
    const clean = nickname.trim();
    if (clean.length < 2 || clean.length > 20) throw new Error('닉네임은 2~20자로 입력해 주세요.');
    if (!selected) throw new Error('먼저 경기를 선택해 주세요.');
    const { error } = await supabase.from('spectators').insert({ match_id:selected.id, nickname:clean });
    if (error) throw error;
    setJoined(true); flash(`${clean}님, 관전에 참여했습니다.`); loadMatchData(selected.id);
  });

  const signIn = () => run(async () => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    setPassword(''); setAdminOpen(false); flash('로그인 요청이 완료됐습니다.');
  });
  const signUp = () => run(async () => {
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) throw error;
    setPassword(''); flash('계정이 생성됐습니다. 이메일 확인 후 관리자 권한 등록이 필요합니다.');
  });
  const signOut = () => run(async () => { await supabase.auth.signOut(); setIsAdmin(false); });

  const createTeam = () => run(async () => {
    if (!teamName.trim()) throw new Error('구단명을 입력해 주세요.');
    const { error } = await supabase.from('teams').insert({ name:teamName.trim(), logo_url:teamLogo.trim() || null });
    if (error) throw error;
    setTeamName(''); setTeamLogo(''); await loadBase(); flash('구단을 등록했습니다.');
  });
  const createPlayer = () => run(async () => {
    if (!playerName.trim() || !playerTeam) throw new Error('선수 이름과 소속 구단을 선택해 주세요.');
    const { error } = await supabase.from('players').insert({ name:playerName.trim(), team_id:playerTeam, position:playerPosition, overall:Number(playerOverall), photo_url:playerPhoto.trim() || null });
    if (error) throw error;
    setPlayerName(''); setPlayerPhoto(''); await loadBase(); flash('선수를 등록했습니다.');
  });
  const createMatch = () => run(async () => {
    if (!homeTeam || !awayTeam || homeTeam === awayTeam) throw new Error('서로 다른 홈팀과 원정팀을 선택해 주세요.');
    const { data, error } = await supabase.from('matches').insert({ title:matchTitle, home_team_id:homeTeam, away_team_id:awayTeam }).select().single();
    if (error) throw error;
    await loadBase(); setSelectedId(data.id); flash('새 경기를 생성했습니다.');
  });
  const startMatch = () => run(async () => {
    if (!selected) return;
    const { error } = await supabase.from('matches').update({ status:'live', updated_at:new Date().toISOString() }).eq('id', selected.id);
    if (error) throw error;
    await loadBase(); flash('경기를 시작했습니다.');
  });
  const advance = () => run(async () => {
    const { error } = await supabase.rpc('advance_match_three_minutes', { p_match_id:selected.id });
    if (error) throw error;
    await loadBase(); flash('경기 시간이 3분 진행됐습니다.');
  });
  const addEvent = () => run(async () => {
    if (!eventBody.trim()) throw new Error('해설 내용을 입력해 주세요.');
    const { error } = await supabase.rpc('record_match_event', {
      p_match_id:selected.id, p_minute:selected.minute, p_event_type:eventType, p_body:eventBody.trim(),
      p_team_id:eventTeam || null, p_player_id:eventPlayer || null, p_related_player_id:null, p_metadata:{}
    });
    if (error) throw error;
    setEventBody(''); await loadBase(); await loadMatchData(selected.id); flash('경기 이벤트를 등록했습니다.');
  });

  const activeCount = spectators.length;
  const eventList = useMemo(() => [...events].sort((a,b) => b.created_at.localeCompare(a.created_at)), [events]);

  if (!supabase) return <main className="setup-screen"><div className="setup-card"><div className="brand-mark"><Radio /></div><p className="eyebrow">NFTA / MATCH CENTER</p><h1>NFTA LIVE MATCH</h1><p>실시간 경기 중계를 시작하려면 Supabase 프로젝트 연결이 필요합니다.</p><code>VITE_SUPABASE_URL<br/>VITE_SUPABASE_ANON_KEY</code><p className="muted">배포 환경변수에 새 프로젝트의 URL과 publishable key를 설정해 주세요.</p></div></main>;

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#"><span className="brand-mark"><Radio size={19}/></span><span>NFTA <b>LIVE MATCH</b></span></a>
      <div className="top-actions"><span className="live-label"><i/> MATCH CENTER</span><button className="ghost small" onClick={() => setAdminOpen(v => !v)}><Shield size={15}/> 관리자</button></div>
    </header>

    <main className="layout">
      <section className="main-column">
        <div className="section-heading"><div><p className="eyebrow">LIVE BROADCAST</p><h1>경기 중계</h1></div><div className="live-pill"><span/> LIVE CENTER</div></div>

        <section className="score-card">
          <div className="score-meta"><span>{selected?.title || 'NFTA MATCHDAY'}</span><span className={`status ${selected?.status || 'upcoming'}`}>{statusNames[selected?.status] || '경기 없음'}</span></div>
          {selected ? <div className="score-main">
            <div className="club"><div className="crest">{home?.logo_url ? <img src={home.logo_url} alt=""/> : <span>{home?.name?.slice(0,2) || 'H'}</span>}</div><h2>{home?.name || 'HOME'}</h2><small>HOME</small></div>
            <div className="score-center"><div className="score">{selected.home_score}<em>:</em>{selected.away_score}</div><div className="match-clock"><Clock3 size={14}/>{fmtMinute(selected.minute)}</div></div>
            <div className="club"><div className="crest">{away?.logo_url ? <img src={away.logo_url} alt=""/> : <span>{away?.name?.slice(0,2) || 'A'}</span>}</div><h2>{away?.name || 'AWAY'}</h2><small>AWAY</small></div>
          </div> : <div className="empty-match"><Radio size={30}/><h2>등록된 경기가 없습니다</h2><p>관리자 패널에서 첫 경기를 만들어 주세요.</p></div>}
          <div className="score-footer"><span><Activity size={14}/> NFTA OFFICIAL MATCH ENGINE</span><span><Users size={14}/> 관전자 {activeCount}명</span></div>
        </section>

        <div className="content-grid">
          <section className="panel events-panel">
            <div className="panel-title"><div><p className="eyebrow">MATCH FEED</p><h3>실시간 경기 해설</h3></div><span className="feed-count">{events.length} EVENTS</span></div>
            <div className="timeline">
              {eventList.length ? eventList.map(ev => <article className="event-row" key={ev.id}>
                <div className={`event-icon ${ev.event_type}`}>{ev.event_type === 'goal' ? '⚽' : ev.event_type === 'yellow' ? '🟨' : ev.event_type === 'red' ? '🟥' : ev.event_type === 'injury' ? '＋' : '•'}</div>
                <div className="event-minute">{fmtMinute(ev.minute)}</div><div className="event-copy"><b>{eventNames[ev.event_type] || 'UPDATE'}</b><p>{ev.body}</p></div>
              </article>) : <div className="empty-feed"><Zap size={22}/><p>아직 등록된 경기 이벤트가 없습니다.</p><small>경기가 시작되면 이곳에 해설과 주요 장면이 표시됩니다.</small></div>}
            </div>
          </section>

          <section className="panel squad-panel">
            <div className="panel-title"><div><p className="eyebrow">PLAYER WATCH</p><h3>출전 선수</h3></div><span className="feed-count">{matchPlayers.length} PLAYERS</span></div>
            <div className="player-list">
              {matchPlayers.length ? matchPlayers.map(p => <div className="player-row" key={p.id}>
                <div className="player-photo">{p.photo_url ? <img src={p.photo_url} alt={p.name}/> : <span>{p.name.slice(0,1)}</span>}</div>
                <div className="player-info"><b>{p.name}</b><small>{p.position} · {teams.find(t => t.id === p.team_id)?.name}</small></div><strong className="ovr">{p.overall}</strong>
              </div>) : <div className="empty-feed compact"><Users size={20}/><p>선수 데이터가 아직 없습니다.</p></div>}
            </div>
          </section>
        </div>

        <section className="panel match-select-panel">
          <div className="panel-title"><div><p className="eyebrow">FIXTURES</p><h3>경기 목록</h3></div><span className="feed-count">{matches.length} MATCHES</span></div>
          <div className="match-list">{matches.map(m => <button key={m.id} className={`match-item ${selected?.id === m.id ? 'selected' : ''}`} onClick={() => {setSelectedId(m.id);setJoined(false);}}>
            <span className="match-status">{statusNames[m.status]}</span><b>{teams.find(t=>t.id===m.home_team_id)?.name || 'HOME'}</b><strong>{m.home_score} : {m.away_score}</strong><b>{teams.find(t=>t.id===m.away_team_id)?.name || 'AWAY'}</b><ArrowRight size={15}/>
          </button>)}</div>
        </section>
      </section>

      <aside className="side-column">
        <section className="panel spectator-panel">
          <div className="panel-title"><div><p className="eyebrow">SPECTATOR ZONE</p><h3>관전 참여</h3></div><Eye size={18}/></div>
          {!joined ? <div className="join-form"><label>관전 닉네임</label><input value={nickname} onChange={e=>setNickname(e.target.value)} maxLength={20} placeholder="닉네임을 입력하세요"/><button className="primary full" disabled={busy || !selected} onClick={joinAsSpectator}>관전 입장 <ArrowRight size={16}/></button><small>닉네임만 입력하면 다른 구단도 경기를 관전할 수 있습니다.</small></div> : <div className="joined-state"><div className="joined-icon"><Users/></div><b>{nickname}님 관전 중</b><small>실시간 중계가 자동으로 업데이트됩니다.</small><button className="ghost full" onClick={()=>setJoined(false)}>닉네임 변경</button></div>}
          <div className="spectator-list"><div className="list-head"><b>함께 보는 사람</b><span>{activeCount}명</span></div>{spectators.slice(0,12).map(s=><span className="spectator-chip" key={s.id}>{s.nickname}</span>)}</div>
        </section>

        {adminOpen && <section className="panel admin-panel">
          <div className="panel-title"><div><p className="eyebrow">CONTROL ROOM</p><h3>관리자 콘솔</h3></div><Shield size={18}/></div>
          {!session ? <div className="admin-login"><p>관리자 계정으로 로그인하세요.</p><label>이메일</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="admin@example.com"/><label>비밀번호</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="비밀번호"/><button className="primary full" disabled={busy} onClick={signIn}><LogIn size={15}/> 로그인</button><button className="text-button" disabled={busy} onClick={signUp}>계정이 없나요? 회원가입</button></div>
          : !isAdmin ? <div className="admin-login"><p>로그인된 계정에 아직 관리자 권한이 없습니다.</p><small>Supabase 관리자 등록이 완료되면 경기 조작 기능을 사용할 수 있습니다.</small><button className="ghost full" onClick={signOut}><LogOut size={15}/> 로그아웃</button></div>
          : <div className="admin-tools">
            <div className="admin-user"><span className="admin-dot"/> 관리자 인증됨 <button className="text-button" onClick={signOut}>로그아웃</button></div>
            {selected && <div className="control-block"><b>경기 제어</b><div className="button-row"><button className="primary" disabled={busy || selected.status==='finished'} onClick={startMatch}>경기 시작</button><button className="primary" disabled={busy || !['live','halftime'].includes(selected.status)} onClick={advance}><Clock3 size={14}/> +3분 진행</button></div><small>한 번 누를 때마다 경기 시간이 3분씩 이동합니다.</small></div>}
            <div className="control-block"><b>새 경기 생성</b><input value={matchTitle} onChange={e=>setMatchTitle(e.target.value)} placeholder="경기명"/><div className="form-row"><select value={homeTeam} onChange={e=>setHomeTeam(e.target.value)}><option value="">홈팀 선택</option>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select><select value={awayTeam} onChange={e=>setAwayTeam(e.target.value)}><option value="">원정팀 선택</option>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></div><button className="outline full" disabled={busy} onClick={createMatch}><Plus size={14}/> 경기 만들기</button></div>
            <div className="control-block"><b>경기 이벤트 / 해설 등록</b><select value={eventType} onChange={e=>setEventType(e.target.value)}>{Object.entries(eventNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><div className="form-row"><select value={eventTeam} onChange={e=>setEventTeam(e.target.value)}><option value="">팀 선택</option>{[home,away].filter(Boolean).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select><select value={eventPlayer} onChange={e=>setEventPlayer(e.target.value)}><option value="">선수 선택(선택)</option>{matchPlayers.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div><textarea value={eventBody} onChange={e=>setEventBody(e.target.value)} placeholder="예: 오른쪽 측면에서 낮은 크로스! 문전으로 쇄도합니다."/><button className="outline full" disabled={busy || !selected} onClick={addEvent}>이벤트 등록</button></div>
            <div className="control-block"><b>구단 등록</b><input value={teamName} onChange={e=>setTeamName(e.target.value)} placeholder="구단명"/><input value={teamLogo} onChange={e=>setTeamLogo(e.target.value)} placeholder="엠블럼 이미지 URL (선택)"/><button className="outline full" disabled={busy} onClick={createTeam}>구단 추가</button></div>
            <div className="control-block"><b>선수 등록</b><input value={playerName} onChange={e=>setPlayerName(e.target.value)} placeholder="선수 이름"/><div className="form-row"><select value={playerTeam} onChange={e=>setPlayerTeam(e.target.value)}><option value="">소속 구단</option>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select><select value={playerPosition} onChange={e=>setPlayerPosition(e.target.value)}>{['GK','DF','MF','FW','CB','LB','RB','DM','CM','AM','LW','RW','ST'].map(x=><option key={x}>{x}</option>)}</select></div><div className="form-row"><input type="number" min="1" max="99" value={playerOverall} onChange={e=>setPlayerOverall(e.target.value)} placeholder="OVR"/><input value={playerPhoto} onChange={e=>setPlayerPhoto(e.target.value)} placeholder="선수 사진 URL"/></div><button className="outline full" disabled={busy} onClick={createPlayer}>선수 추가</button></div>
          </div>}
        </section>}
        <section className="info-card"><div className="info-icon"><Zap size={18}/></div><div><b>3분 단위 경기 진행</b><p>관리자가 다음 구간을 실행하면 모든 관전자 화면에 점수와 해설이 실시간 반영됩니다.</p></div></section>
      </aside>
    </main>
    <footer><span>NFTA LIVE MATCH</span><span>BUILT FOR THE FANTASY FOOTBALL COMMUNITY</span></footer>
    {notice && <div className="toast">{notice}</div>}
  </div>;
}