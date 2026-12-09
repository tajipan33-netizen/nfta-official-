import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { Radio, Shield, Trophy, Clock3, Users, Plus, Play, LogOut, RefreshCw } from 'lucide-react';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

export default function App() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [mode, setMode] = useState('signin');
  const [isAdmin, setIsAdmin] = useState(false);
  const [matches, setMatches] = useState([]);
  const [spectators, setSpectators] = useState([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session || !supabase) return;
    checkAdmin();
    loadMatches();
    const channel = supabase.channel('live-match-updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, loadMatches)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'match_events' }, loadMatches)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'spectators' }, loadSpectators)
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [session]);

  async function checkAdmin() {
    const { data, error } = await supabase.rpc('is_match_admin');
    setIsAdmin(!error && Boolean(data));
  }
  async function loadMatches() {
    const { data, error } = await supabase.from('matches').select('*').order('created_at', { ascending: false });
    if (!error) setMatches(data || []);
  }
  async function loadSpectators() {
    const { data, error } = await supabase.from('spectators').select('*').order('created_at', { ascending: false }).limit(30);
    if (!error) setSpectators(data || []);
  }
  async function authenticate(event) {
    event.preventDefault(); setBusy(true); setNotice('');
    const action = mode === 'signup' ? supabase.auth.signUp({ email, password }) : supabase.auth.signInWithPassword({ email, password });
    const { error } = await action;
    setBusy(false);
    setNotice(error ? error.message : mode === 'signup' ? '가입 요청이 완료됐어요. 이메일 인증이 필요할 수 있습니다.' : '로그인되었습니다.');
  }
  async function joinAsSpectator() {
    if (!nickname.trim()) return setNotice('관전용 닉네임을 입력해 주세요.');
    const { error } = await supabase.from('spectators').insert({ nickname: nickname.trim() });
    setNotice(error ? error.message : '관전에 참여했습니다.');
    loadSpectators();
  }
  async function createMatch() {
    const home = prompt('홈팀 이름을 입력하세요'); if (!home) return;
    const away = prompt('원정팀 이름을 입력하세요'); if (!away) return;
    const { error } = await supabase.from('matches').insert({ home_team: home, away_team: away, status: 'scheduled', home_score: 0, away_score: 0, minute: 0 });
    setNotice(error ? error.message : '경기를 생성했습니다.'); loadMatches();
  }
  async function advance(match) {
    const { error } = await supabase.rpc('advance_match_three_minutes', { p_match_id: match.id });
    setNotice(error ? error.message : '경기 시간이 3분 진행됐습니다.'); loadMatches();
  }
  async function logout() { await supabase.auth.signOut(); setSession(null); setIsAdmin(false); }

  if (!supabase) return <main className="setup"><div className="setup-card"><Radio size={34}/><p className="eyebrow">NFTA / LIVE BROADCAST</p><h1>환경 설정이 필요합니다</h1><p>Vercel 환경 변수에 Supabase URL과 publishable key를 설정하면 앱이 시작됩니다.</p><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_ANON_KEY</code></div></main>;

  return <div className="app-shell">
    <header className="topbar"><a className="brand" href="#"><span className="brand-mark"><Radio size={20}/></span><span>NFTA <b>LIVE MATCH</b></span></a><div className="top-right"><span className="live-dot"/> LIVE CENTER {session && <button className="icon-button" onClick={logout} title="로그아웃"><LogOut size={17}/></button>}</div></header>
    {!session ? <main className="auth-layout"><section className="hero-copy"><p className="eyebrow">NEW FANTASY LEAGUE</p><h1>경기의 모든 순간을<br/><em>실시간으로.</em></h1><p>3분 단위 경기 진행, 실시간 해설, 선수 기록과 함께하는 판타지 축구 중계 센터.</p><div className="hero-stats"><span><Radio/> LIVE 중계</span><span><Clock3/> 3분 단위 진행</span><span><Users/> 닉네임 관전</span></div></section><form className="auth-card" onSubmit={authenticate}><div className="card-icon"><Shield/></div><p className="eyebrow">{mode === 'signup' ? 'CREATE ACCOUNT' : 'MEMBER ACCESS'}</p><h2>{mode === 'signup' ? '계정 만들기' : '로그인'}</h2><p className="muted">관리자와 관전자 모두 계정으로 입장할 수 있습니다.</p><label>이메일<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com" required/></label><label>비밀번호<input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="비밀번호" minLength={6} required/></label><button className="primary-button" disabled={busy}>{busy ? '처리 중...' : mode === 'signup' ? '회원가입' : '로그인'}</button><button type="button" className="text-button" onClick={()=>setMode(mode === 'signup' ? 'signin' : 'signup')}>{mode === 'signup' ? '이미 계정이 있나요? 로그인' : '처음 방문했나요? 회원가입'}</button>{notice && <p className="notice">{notice}</p>}</form></main> : <main className="dashboard"><div className="welcome-row"><div><p className="eyebrow">MATCHDAY CONTROL ROOM</p><h1>실시간 경기 센터</h1><p className="muted">경기 현황과 라이브 중계를 한곳에서 확인하세요.</p></div><div className="user-pill"><span className="avatar">{(session.user.email || 'U').slice(0,1).toUpperCase()}</span><span>{session.user.email}</span><button className="icon-button" onClick={loadMatches}><RefreshCw size={16}/></button></div></div><div className="stat-grid"><div className="stat-card"><Radio/><span>등록 경기</span><strong>{matches.length}</strong></div><div className="stat-card"><Users/><span>관전자</span><strong>{spectators.length}</strong></div><div className="stat-card"><Shield/><span>권한</span><strong>{isAdmin ? 'ADMIN' : 'VIEWER'}</strong></div></div><section className="section-head"><div><p className="eyebrow">LIVE FIXTURES</p><h2>경기 목록</h2></div>{isAdmin && <button className="primary-button compact" onClick={createMatch}><Plus size={17}/> 경기 생성</button>}</section><div className="match-list">{matches.length ? matches.map(match=><article className="match-card" key={match.id}><div className="match-meta"><span className={match.status === 'live' ? 'status live' : 'status'}>{match.status === 'live' ? 'LIVE' : match.status || '예정'}</span><span>{match.minute || 0}'</span></div><div className="score-row"><strong>{match.home_team || 'HOME'}</strong><b>{match.home_score ?? 0} : {match.away_score ?? 0}</b><strong>{match.away_team || 'AWAY'}</strong></div>{isAdmin && <div className="match-actions"><button className="secondary-button" onClick={()=>advance(match)}><Play size={15}/> +3분 진행</button></div>}</article>) : <div className="empty-state"><Trophy size={30}/><h3>아직 등록된 경기가 없습니다</h3><p>관리자가 첫 경기를 생성하면 이곳에 표시됩니다.</p></div>}</div><section className="spectator-panel"><div><p className="eyebrow">SPECTATOR LOUNGE</p><h2>닉네임으로 관전 참여</h2></div><div className="join-row"><input value={nickname} onChange={e=>setNickname(e.target.value)} placeholder="관전 닉네임"/><button className="secondary-button" onClick={joinAsSpectator}>관전 입장</button></div>{notice && <p className="notice">{notice}</p>}<div className="spectator-list">{spectators.map((s,i)=><span key={s.id || i}>{s.nickname}</span>)}</div></section></main>}
    <footer>© NFTA LIVE MATCH <span>POWERED BY NEW FANTASY LEAGUE</span></footer>
  </div>;
}