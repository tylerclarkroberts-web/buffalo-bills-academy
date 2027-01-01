import { InviteGate } from './NotifyCard.jsx';
import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { KingRat } from './slots/art.jsx';
import { Tabs, useWide, useCoarsePointer } from './ui.jsx';
import { showBroke, showBrokeOnce, clearBrokeSeen } from './Broke.jsx';
import { api, refreshSession, useSession, signInUrl, guestSignIn, devSignIn, passwordSignIn, register } from './api.js';
import { navigate, rememberTable } from './App.jsx';
import { Link } from './Shell.jsx';
import { inAppBrowser } from './inAppBrowser.js';
import { formatLeft, money } from './util.js';
import { Marquee, VENUE } from './theme.jsx';
import { holdemShareText } from '../../server/pageMeta.js';
import { FoffCard, FoffPromo } from './foff/FoffCard.jsx';
import { ScumCard, ScumPromo } from './scum/ScumCard.jsx';
import { ElHaloCard, ElHaloPromo } from './mines/elhalo/ElHaloCard.jsx';
import { BichosCard, BichosPromo } from './bichos/BichosCard.jsx';
import { ColoniaCard, ColoniaPromo } from './colonia/ColoniaCard.jsx';
import { ThrowdownCard, ThrowdownPromo } from './throwdown/ThrowdownCard.jsx';
import { useModes } from './modes/Modes.jsx';
import { BunkmanjiCard, BunkmanjiPromo } from './bunkmanji/BunkmanjiCard.jsx';
import { BunkmeisterEntry } from './audio/BunkmeisterPlayer.jsx';
import { displayTableName, familyHandle, familyShareText, FAMILY_GAME } from './modes/family.js';
import { WhoseTurn, StartTableButton } from './turns/WhoseTurn.jsx';
import { RolyPolyex } from './avatar/RolyPolyex.jsx';
import { GrandCicada } from './avatar/GrandCicada.jsx';
import { CasiRoach } from './avatar/CasiRoach.jsx';
import { SatireAds } from './ads/SatireAds.jsx';
import { PromptnessWheelModal } from './PromptnessWheel.jsx';
import { LobbyPromptness } from './PromptnessProgress.jsx';
import MobileLobby, { MobileLeaderboard } from './MobileLobby.jsx';
const HoofSocialModule = lazy(() => import('./HoofSocial.jsx').then((m) => ({ default: m.HoofSocialModule })));
const HoedownPromo = lazy(() => import('./party/HoedownPromo.jsx').then((m) => ({ default: m.HoedownPromo }))); // allowlist-only: kept out of the main bundle

export function SignIn({ compact = false, next, startMode = 'in' }) {
  const { config } = useSession();
  const googleOk = config.google && !inAppBrowser(); // Google turns away embedded in-app browsers
  const [mode, setMode] = useState(startMode); // in | new | guest
  const [f, setF] = useState({ username: '', password: '', email: '', name: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      if (mode === 'guest') await guestSignIn(f.name.trim());
      else if (mode === 'new') await register({ username: f.username.trim(), password: f.password, email: f.email.trim() || undefined });
      else await passwordSignIn(f.username.trim(), f.password);
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  const guestOk = config.guest && !config.google;
  return (
    <form className={`signin-box ${compact ? 'compact' : ''}`} onSubmit={submit}>
      {googleOk && <>
        <a className="btn google big" href={signInUrl(next)}><GoogleG /> Continue with Google</a>
        <div className="or"><span>or use a username</span></div>
      </>}
      {config.google && !googleOk && <p className="tiny muted">Google sign-in doesn't work inside this app's browser. Make a username below, or open the link in Safari.</p>}
      <div className="seg auth-seg" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'in'} className={mode === 'in' ? 'on' : ''} onClick={() => { setMode('in'); setErr(''); }}>Sign in</button>
        <button type="button" role="tab" aria-selected={mode === 'new'} className={mode === 'new' ? 'on' : ''} onClick={() => { setMode('new'); setErr(''); }}>Create account</button>
        {guestOk && <button type="button" role="tab" aria-selected={mode === 'guest'} className={mode === 'guest' ? 'on' : ''} onClick={() => { setMode('guest'); setErr(''); }}>Guest</button>}
      </div>
      {mode === 'guest' ? (
        <label className="field"><span>Your name</span><input value={f.name} onChange={set('name')} maxLength={20} placeholder="e.g. Tyler" autoComplete="nickname" /></label>
      ) : <>
        <div className="auth-row">
          <label className="field"><span>{mode === 'new' ? 'Username' : 'Username or email'}</span><input value={f.username} onChange={set('username')} maxLength={mode === 'new' ? 20 : 254} autoComplete="username" autoCapitalize="none" spellCheck={false} required /></label>
          <label className="field"><span>Password</span><input type="password" value={f.password} onChange={set('password')} maxLength={128} minLength={mode === 'new' ? 8 : undefined} autoComplete={mode === 'new' ? 'new-password' : 'current-password'} required /></label>
        </div>
        {mode === 'new' && <label className="field"><span>Email (optional)</span><input type="email" value={f.email} onChange={set('email')} maxLength={254} autoComplete="email" placeholder="Lets you sign in with it too" /></label>}
      </>}
      <div className="auth-go">
        <button className="btn primary" disabled={busy || (mode === 'guest' ? !f.name.trim() : !f.username.trim() || !f.password)}>
          {mode === 'new' ? 'Create account' : mode === 'guest' ? 'Play' : 'Sign in'} <span className="arrow">→</span>
        </button>
        {mode === 'new' && <span className="tiny muted">8+ characters. A short phrase works well.</span>}
        {config.dev && <button type="button" className="btn small" onClick={() => devSignIn(f.username.trim() || 'Dev', `${(f.username.trim() || 'dev').toLowerCase()}@example.com`)}>Dev</button>}
      </div>
      {err && <div className="error" role="alert">{err}</div>}
      <p className="legal-links">By signing in you agree to the <a href="/terms">Terms</a> and <a href="/privacy">Privacy</a> notes.</p>
    </form>
  );
}
function GoogleG() {
  return <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.7 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17z" /><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.6 10.7l7.9-6.1z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-10l-7.9 6.1C6.6 42.6 14.6 48 24 48z" /></svg>;
}


const EMPTY_TABLES = { tables: [], loading: true, loaded: false, pending: false, error: '' };
function useTables(me, path) {
  const owner = me?.id;
  const [state, setState] = useState(EMPTY_TABLES);
  const reload = useRef(null);
  useEffect(() => {
    if (!owner) return undefined;
    let stop = false, inFlight = false;
    setState({ ...EMPTY_TABLES, owner, path });
    const load = async () => {
      if (stop || inFlight) return;
      inFlight = true;
      setState((s) => ({ ...s, pending: true }));
      try {
        const result = await api('GET', path);
        const tables = Array.isArray(result) ? result : result.tables;
        const joinAll = Array.isArray(result) ? null : result.joinAll || null;
        if (!stop) setState({ owner, path, tables, joinAll, loading: false, loaded: true, pending: false, error: '' });
      } catch {
        if (!stop) setState((s) => ({ ...s, loading: false, pending: false, error: 'Could not load tables. Retrying shortly.' }));
      } finally { inFlight = false; }
    };
    const resume = () => { if (!document.hidden) load(); };
    reload.current = load;
    load();
    const id = setInterval(resume, 15000);
    window.addEventListener('focus', resume);
    window.addEventListener('lobby:refresh', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      stop = true; reload.current = null; clearInterval(id);
      window.removeEventListener('focus', resume);
      window.removeEventListener('lobby:refresh', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [owner, path]);
  return { ...(owner && state.owner === owner && state.path === path ? state : EMPTY_TABLES), retry: () => reload.current?.() };
}

function useBrokeNudge(me) {
  useEffect(() => {
    if (!me) return;
    if (me.broke) showBrokeOnce('lobby', 'lobby');
    else clearBrokeSeen('lobby');
  }, [me?.id, me?.broke]);
}

function promptnessTip(pr) {
  if (!pr) return '';
  const ladder = 'Day 1 $10 · Day 2 $20 · Day 3 $40 · Day 4 $69 · Day 5+ Wheel Spin';
  if (pr.unclaimedSpins > 0) return `You have ${pr.unclaimedSpins} unclaimed Promptness Wheel spin${pr.unclaimedSpins === 1 ? '' : 's'}! Click to spin.`;
  if (pr.missedToday ?? pr.wantedToday) return `Missed a poker turn today — streak resets at midnight MT. (${ladder})`;
  const nextLabel = pr.nextReward?.kind === 'wheel' ? 'a Wheel spin' : money(pr.nextReward?.amount || 10);
  if (pr.qualifyingToday) return `On track for ${nextLabel} tonight (${pr.activePokerGames} poker games, no missed poker turns). ${ladder}`;
  return `Play in >5 poker games with no missed poker turns for ${nextLabel} tonight (${pr.activePokerGames}/${pr.minPokerGames} now). ${ladder}`;
}

function Facts({ me, open, myTurn, onOpenWheel }) {
  const pr = me?.promptness;
  const items = me
    ? [
        [money(me.bankroll), 'Bankroll', null, null],
        [String(open ?? '—'), 'Open tables', null, null],
        [String(myTurn ?? '—'), 'Your turn', null, null],
        ...(pr ? [[pr.unclaimedSpins > 0 ? `${pr.unclaimedSpins} spin${pr.unclaimedSpins === 1 ? '' : 's'}` : ((pr.missedToday ?? pr.wantedToday) ? '0d' : `${pr.streak}d`), pr.unclaimedSpins > 0 ? 'Wheel ready' : 'Prompt streak', promptnessTip(pr), onOpenWheel]] : []),
      ]
    : [['24h', 'Per turn', null, null], ['$1,000', 'To start', null, null], ['2–9', 'Players', null, null]];
  return (
    <div className={`mq-facts${items.length >= 4 ? ' mq-facts-4' : ''}`}>
      {items.map(([b, l, tip, onClick]) => (
        <div key={l} title={tip || undefined} onClick={onClick || undefined} style={onClick ? { cursor: 'pointer' } : undefined} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined} onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}>
          <b className="num">{b}</b><span>{l}</span>
        </div>
      ))}
    </div>
  );
}

export default function Home({ tab: tabProp }) {
  const { me, loading } = useSession();
  const wide = useWide();
  const coarse = useCoarsePointer();
  const { safe: family } = useModes();
  const personalTables = useTables(me, '/my-tables');
  const blackjackTables = useTables(me, '/bj');
  const scumTables = useTables(me, '/scum');
  const { tables } = personalTables;
  const games = { poker: personalTables, blackjack: blackjackTables, scum: scumTables };
  const allLoaded = Object.values(games).every((g) => g.loaded);
  const allTables = Object.values(games).flatMap((g) => g.tables);
  const publicTables = useTables(me, '/public-tables');
  const [tableGame, setTableGame] = useState(null);
  const game = tableGame || Object.keys(games).find((k) => openTables(games[k].tables).length) || 'poker';
  const [, setAfkTick] = useState(0); // re-render after dismissing the moved-out banner
  const [wheelOpen, setWheelOpen] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('wheel') === '1') { setWheelOpen(true); navigate('/', { replace: true }); }
  }, []);
  const [err, setErr] = useState(new URLSearchParams(window.location.search).get('signin') === 'failed' ? 'Google sign-in did not finish. Please try again.' : '');
  useEffect(() => { document.title = `${VENUE.name} · Texas Hold'em with friends`; }, []);
  useBrokeNudge(me);
  const open = openTables(allTables);
  const myTurn = allTables.filter((t) => t.myTurn).length;
  // v174: Start a table is its own page (/new); old ?tab=new links go there. The phone's 4th tab is now Whose turn.
  // v175: Your tables always lists open games. Old ?filter=closed / ?filter=all (or status/tables) links still open the lobby and show open tables.
  const tab = tabProp === 'new' ? 'turns' : tabProp || (me && (!allLoaded || open.length) ? 'tables' : 'turns');
  useEffect(() => { if (tabProp === 'new') navigate('/new', { replace: true }); }, [tabProp]);
  const setTab = (k) => (k === 'new' ? navigate('/new') : navigate(`/?tab=${k}`, { replace: true }));
  const errBox = err && <div className="error" onClick={() => setErr('')} role="alert">{err}</div>;
  const out = !loading && !me;
  const hostOn = !!me && tables.some((t) => t.isHost && t.status === 'lobby');
  const afkT = me && !hostOn ? afkPick(tables) : null; // one banner at a time: the host's Start banner wins
  const hb = hostOn || afkT ? 'has-banner' : '';

  const startPublic = () => navigate('/new?vis=public');
  const lobby = <LobbyPanel games={games} game={game} setGame={setTableGame} publicTables={publicTables} tab={tab} setTab={setTab} wide={wide} startPublic={startPublic} />;
  const spinCta = me?.promptness?.unclaimedSpins > 0 ? (
    <button type="button" className="pw-cta-btn" data-test="lobby-spin-wheel" onClick={() => setWheelOpen(true)}>
      Spin Promptness Wheel ({me.promptness.unclaimedSpins})
    </button>
  ) : null;
  const wheelModal = wheelOpen && me ? <PromptnessWheelModal initialStatus={me.promptness} onClose={() => setWheelOpen(false)} /> : null;
  const lobbyPromptness = me ? <LobbyPromptness me={me} onOpenWheel={() => setWheelOpen(true)} /> : null;
  const sign = <Marquee aside={wide ? <Facts me={me} open={allLoaded ? open.length : null} myTurn={allLoaded ? myTurn : null} onOpenWheel={() => setWheelOpen(true)} /> : spinCta} />;
  if (coarse && me) {
    const partyOk = !!me.party;
    return (
      <>
        <MobileLobby
          me={me}
          games={games}
          game={game}
          setGame={setTableGame}
          publicTables={publicTables}
          tabProp={tabProp}
          onOpenWheel={() => setWheelOpen(true)}
          startPublic={startPublic}
          errBox={errBox}
          hostBanner={<HostBanner tables={tables} setErr={setErr} />}
          afkBanner={<AfkBanner t={afkT} setErr={setErr} onHide={() => setAfkTick((x) => x + 1)} />}
          renderTableList={() => (
            <>
              <Tabs label="Your table games" className="table-games" value={game} onChange={setTableGame} tabs={Object.entries(TABLE_GAMES).map(([key, [label]]) => [key, family && key === 'scum' ? 'Palace' : label, games[key].loaded ? String(openTables(games[key].tables).length) : '—'])} />
              <TableList key={game} {...games[game]} game={game} setTab={setTab} />
            </>
          )}
          renderPublicList={() => <PublicTableList {...publicTables} startPublic={startPublic} />}
          renderTurns={() => <TurnAndOpenGames />}
          renderGamesPromos={() => (
            <div className="promo-pair" data-test="lobby-games">
              {partyOk && <Suspense fallback={null}><HoedownPromo /></Suspense>}
              {me.bunkmanji?.found && <BunkmanjiPromo bunkmanji={me.bunkmanji} />}
              <BlackjackPromo /><SlotsPromo /><BunkmeisterEntry variant="promo" /><FoffPromo /><ScumPromo /><ElHaloPromo /><BichosPromo /><ColoniaPromo /><ThrowdownPromo />
            </div>
          )}
        />
        {wheelModal}
      </>
    );
  }
  if (!wide) {
    return (
      <div className={`screen lobby5 narrow ${out ? 'out' : `tab-${tab}`} ${hb}`}>
        {sign}{lobbyPromptness}{errBox}{me && <InviteGate me={me} path="/" />}
        {loading ? null : out ? (
          <div className="panel"><div className="panel-head"><span className="western">Pull up a chair</span></div><div className="panel-body"><SignIn compact next="/" /></div></div>
        ) : <><AfkBanner t={afkT} setErr={setErr} onHide={() => setAfkTick((x) => x + 1)} /><HostBanner tables={tables} setErr={setErr} />{lobby}</>}
        {wheelModal}
        <SatireAds />
      </div>
    );
  }
  return (
    <div className={`screen lobby5 wide ${out ? 'out' : ''} ${hb}`}>
      {sign}
      {lobbyPromptness}
      {errBox}{me && <InviteGate me={me} path="/" />}{wheelModal}
      {me && <AfkBanner t={afkT} setErr={setErr} onHide={() => setAfkTick((x) => x + 1)} />}{me && <HostBanner tables={tables} setErr={setErr} />}
      <div className="lb-grid">
        {out ? (
          <Card title="Pull up a chair" sub="Sign in to take a seat"><SignIn compact next="/" /></Card>
        ) : (
          lobby
        )}
        {me ? <Card title="Whose turn" className="turn-card"><TurnAndOpenGames /></Card> : <Card title="How it plays" sub="House rules"><HouseRules /></Card>}
        {me ? (
          <div className="lb-col lb-games-col">
            <div className="lb-games">{me.party && <HoedownCard />}<BlackjackCard />{me.bunkmanji?.found && <BunkmanjiCard bunkmanji={me.bunkmanji} />}<SlotsCard /><BunkmeisterEntry /><FoffCard /><ScumCard /><ElHaloCard /><BichosCard /><ColoniaCard /><ThrowdownCard /></div>
            <SatireAds />
          </div>
        ) : (
          <div className="lb-col lobby-with-ad">
            <Card title="How to join" sub="Invite link"><p className="small muted">Got an invite link? Just open it. Buy-ins come out of your bankroll; when you leave, your chips go back in.</p></Card>
            <SatireAds />
          </div>
        )}
      </div>
    </div>
  );
}

function Card({ title, sub, children, className = '' }) {
  return (
    <section className={`panel lb-card ${className}`}>
      <div className="panel-head"><span className="western">{title}</span>{sub && <span className="ph-sub">{sub}</span>}</div>
      <div className="panel-body">{children}</div>
    </section>
  );
}

/** v44: the blackjack card, directly above the slots card. */
function BlackjackCard() {
  return (
    <section className="panel lb-card lb-slots lb-bj" data-test="bj-card">
      <div className="panel-head"><span className="western">Blackjack</span><span className="ph-sub">Single deck · Royal bets</span></div>
      <div className="panel-body"><BlackjackPromo bare /></div>
    </section>
  );
}
function BlackjackPromo({ bare = false }) {
  return (
    <div className={`slots-promo bj-promo ${bare ? 'bare' : ''}`} data-test={bare ? undefined : 'bj-card'}>
      <span className="bj-promo-art" aria-hidden="true"><i>A♠</i><i className="red">K♥</i></span>
      <div className="sp-txt">
        {!bare && <b className="western">Blackjack</b>}
        <span className="small sp-desc">Guntrad deals, or you do. 3:2.</span>
        <button className="btn small sp-go" onClick={() => navigate('/bj')} data-test="bj-go">Play blackjack <span className="arrow">→</span></button>
      </div>
    </div>
  );
}
/** THE GFR Party on the desktop Games strip, in the same card as the other games. Only for players the party gate lets in (me.party). */
function HoedownCard() {
  return (
    <section className="panel lb-card lb-slots lb-hd" data-test="hoedown-card">
      <div className="panel-head"><span className="western">THE GFR Party</span><span className="ph-sub">Board game · 15 mini games</span></div>
      <div className="panel-body"><Suspense fallback={null}><HoedownPromo bare /></Suspense></div>
    </section>
  );
}
/** v39/v51: slots card under blackjack on the lobby Games strip. */
function SlotsCard() {
  return (
    <section className="panel lb-card lb-slots" data-test="slots-card">
      <div className="panel-head"><span className="western">Slots Parlor</span><span className="ph-sub">2 Machines</span></div>
      <div className="panel-body"><SlotsPromo bare /></div>
    </section>
  );
}
function SlotsPromo({ bare = false }) {
  const { safe: family } = useModes();
  return (
    <div className={`slots-promo ${bare ? 'bare' : ''}`} data-test={bare ? undefined : 'slots-card'}>
      <svg viewBox="0 0 100 100" className="sp-art" aria-hidden="true"><KingRat /></svg>
      <div className="sp-txt">
        {!bare && <b className="western">Slots Parlor</b>}
        <span className="small sp-desc">{family ? FAMILY_GAME.slotsBlurb : "Tootin' Weenies & The Hobbit Hole. Bets $1–$100."}</span>
        <button className="btn small sp-go" onClick={() => navigate('/slots')} data-test="slots-go">Play the slots <span className="arrow">→</span></button>
      </div>
    </div>
  );
}

function HouseRules() {
  return (
    <ul className="house-rules">
      <li><b>One move at a time.</b> Everyone gets up to a day per turn, so play whenever you have a minute.</li>
      <li><b>$1,000 to start.</b> Buy-ins come out of your bankroll; cash out when you leave.</li>
      <li><b>Invite friends</b> with a link. Two to nine players.</li>
      <li><b>Play money only.</b> Nothing to buy, nothing to cash out.</li>
    </ul>
  );
}

const TURN_STATES = {
  acted: 'Waiting on this betting round', folded: 'Folded · waiting for next hand',
  'all-in': 'All-in · waiting for result', 'sitting-out': 'Sitting out',
  leaving: 'Leaving after this hand', 'next-hand': 'Joining next hand',
  'not-seated': 'Not seated', 'out-of-chips': 'Out of chips', 'between-hands': 'Between hands',
};
const TABLE_GAMES = { poker: ['Poker', '/t/', '/new'], blackjack: ['Blackjack', '/bj/', '/bj'], scum: ['Scum', '/scum/', '/scum'] };
const isOpenTable = (t) => !['closed', 'over'].includes(t.status);
const openTables = (tables) => tables.filter(isOpenTable);
function TableList({ tables, loaded, loading, error, pending, retry, setTab, game }) {
  const { config, me } = useSession();
  const combined = game === "poker" && !!config?.hoofSocial;
  const { safe: family } = useModes();
  const labelOf = (t) => displayTableName(t, t.name, family);
  const who = (n) => (family ? familyHandle(n) : n);
  const poker = game === 'poker';
  // Touch devices (coarse pointer only): Your tables is one scrollable list instead of the 1-at-a-time pager.
  const scrollList = useCoarsePointer();
  const [rawLabel, tablePath, startPath] = TABLE_GAMES[game];
  const label = family && game === 'scum' ? 'Palace' : rawLabel;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const finished = (t) => t.status === 'closed' || (!poker && t.status === 'over');
  const [rebuying, setRebuying] = useState(null);
  const rebuy = async (t) => {
    setRebuying(t.code);
    try { await api('POST', `/tables/${t.code}/rebuy`); refreshSession(); retry(); }
    catch (e) { if (e.status === 402) showBroke('join', { need: t.rebuy }); else navigate(`${tablePath}${t.code}`); } // the table says why
    finally { setRebuying(null); }
  };
  const open = openTables(tables);
  const shown = open;
  const seated = open.filter((t) => t.seated);
  const multi = poker && seated.length >= 2 ? (
    <button className="btn small multi-btn" onClick={() => navigate(`/multi?t=${seated.slice(0, 4).map((t) => t.code).join(',')}`)}>
      {scrollList
        ? <>▦ Play {Math.min(4, seated.length)} at once{seated.filter((t) => t.myTurn).length ? <span className="multi-wait"> · {seated.filter((t) => t.myTurn).length} waiting</span> : null}</>
        : <>▦ Play {Math.min(4, seated.length)} tables at once{seated.filter((t) => t.myTurn).length ? ` · ${seated.filter((t) => t.myTurn).length} waiting` : ''}</>}
    </button>
  ) : null;
  const header = <>
    {combined ? (
      <>
        {multi && <div className={scrollList ? 'tables-tools' : 'tables-head-row'}>{multi}</div>}
        <Suspense fallback={<MobileLeaderboard me={me || {}} />}>
          <HoofSocialModule leaderboard={<MobileLeaderboard me={me || {}} compact />} />
        </Suspense>
      </>
    ) : scrollList && poker ? (
      <div className="tables-tools">
        <button type="button" className="pk-lb-link" onClick={() => navigate('/leaderboard/poker')} data-test="poker-lb-link"><RolyPolyex size={18} strap={false} glint={false} mini /><GrandCicada size={15} strap={false} glint={false} mini /><CasiRoach size={13} strap={false} glint={false} mini /><span>Leaderboard</span><span className="arrow" aria-hidden="true">→</span></button>
        {multi}
      </div>
    ) : (poker || multi) ? (
      <div className="tables-head-row">
        {poker && <button type="button" className="pk-lb-link" onClick={() => navigate('/leaderboard/poker')} data-test="poker-lb-link"><RolyPolyex size={22} strap={false} glint={false} mini /><GrandCicada size={18} strap={false} glint={false} mini /><CasiRoach size={16} strap={false} glint={false} mini /><span>Poker leaderboard</span><span className="arrow" aria-hidden="true">→</span></button>}
        {multi}
      </div>
    ) : null}
    {game === 'scum' && open.length > 0 && <button className="btn small new-table-btn" onClick={() => navigate('/scum?new')} data-test="scum-new-table">+ New {label.toLowerCase()} table</button>}
    {error && <div className="table-load-error">
      <p role="alert">{loaded ? `Couldn’t refresh ${label.toLowerCase()}. Showing last loaded tables.` : `Couldn’t load your ${label.toLowerCase()} tables.`}</p>
      <button className="btn small" onClick={retry} disabled={pending}>{pending ? 'Retrying…' : 'Retry'}</button>
    </div>}
  </>;
  const footNote = poker && loaded && shown.some((t) => t.status === 'playing')
    ? <p className={scrollList ? 'tables-scroll-note' : 'small muted turn-help'}>Position is for this betting round. Raises, folds, and automatic actions can change it.</p>
    : null;
  if (!loaded) return <div className="tables-loading">{header}{loading && <p className="small muted" role="status">Loading your {label.toLowerCase()} tables…</p>}</div>;
  const empty = <div className="empty">
        <p>No open {label.toLowerCase()} tables.</p>
        <div className="row wrap">
          <button className="btn primary small" onClick={() => navigate(startPath)}>Start a {label.toLowerCase()} table</button>
        </div>
      </div>;
  // Touch list: short, single-line status so the table name keeps its full width.
  const shortLeft = (deadline) => {
    if (!deadline) return '';
    const ms = deadline - now;
    if (ms <= 0) return '0m';
    const m = Math.floor(ms / 60_000);
    if (m < 60) return `${Math.max(1, m)}m`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h`;
    return `${Math.floor(h / 24)}d`;
  };
  const compactStatus = (t, turn) => {
    const time = (d) => (d ? ` · ${shortLeft(d)}` : '');
    if (!poker) return `${t.turnLabel || ''}${t.myTurn && t.deadline ? time(t.deadline) : ''}`;
    if (t.myTurn) return `Your turn${time(t.deadline)}`;
    if (t.rebuy) return 'Out of chips';
    if (t.status === 'lobby') return t.isHost && readyOf(t) >= 2 ? 'Ready to start' : 'Not started';
    if (turn?.state === 'pending' && turn.ahead > 0) return turn.ahead === 1 ? 'You’re next' : `${turn.ahead} ahead`;
    const short = { acted: 'Waiting', folded: 'Folded', 'all-in': 'All-in', 'sitting-out': 'Sitting out', leaving: 'Leaving', 'next-hand': 'Next hand', 'not-seated': 'Not seated', 'out-of-chips': 'Out of chips', 'between-hands': 'Between hands' };
    return short[turn?.state] || 'Waiting';
  };
  const renderRow = (t) => {
        const turn = poker ? t.turn : { actorName: t.actorName, deadline: t.deadline };
        const left = (deadline) => `${formatLeft(deadline - now)} left`;
        const status = !poker ? `${t.turnLabel}${t.myTurn && t.deadline ? ` · ${left(t.deadline)}` : ''}`
          : t.status === 'closed' ? 'Closed'
          : t.myTurn ? `Your turn${t.deadline ? ` · ${left(t.deadline)}` : ''}`
          : t.rebuy ? 'Out of chips'
          : t.status === 'lobby' ? t.isHost && readyOf(t) >= 2 ? 'Ready to start' : 'Not started'
          : turn?.state === 'pending' && turn.ahead > 0 ? turn.ahead === 1 ? 'You’re next' : `${turn.ahead} players ahead`
          : TURN_STATES[turn?.state] || 'Waiting on this betting round';
        const row = (
        <button className={`trow ${t.myTurn || t.canDeal ? 'myturn' : t.rebuy ? 'busted' : ''}`} data-test={t.canDeal ? 'bj-deal-now' : t.myTurn ? 'table-your-turn' : 'table-row'} data-code={t.code} onClick={() => { if (poker) rememberTable(t.code); navigate(`${tablePath}${t.code}`); }}>
          <span className="t-name">{labelOf(t)}</span>
          <span className="t-meta mono">{t.bots ? '🤖 Bots · ' : ''}{t.code} · {t.players}/{poker ? t.maxPlayers : t.maxSeats}{t.isHost ? ' · host' : ''}{poker ? t.handNumber ? ` · Hand ${t.handNumber}` : '' : t.round ? ` · Round ${t.round}` : ''}</span>
          <span className={`badge ${finished(t) ? 'dim' : t.myTurn || t.canDeal ? 'hot' : t.rebuy ? 'rebuy' : poker && t.status === 'lobby' && t.isHost && readyOf(t) >= 2 ? 'gold' : ''}`}>{status}</span>
          {scrollList && <span className={`t-status${t.myTurn || t.canDeal ? ' hot' : t.rebuy ? ' rebuy' : ''}`}>{compactStatus(t, turn)}</span>}
          {!t.myTurn && turn?.actorName && <span className="t-actor"><span className="ell">{who(turn.actorName)}</span><span>to act{turn.deadline ? ` · ${left(turn.deadline)}` : ''}</span></span>}
          {!poker && (t.myTurn || !turn?.actorName) && <span className="t-actor ell">{game === 'blackjack' ? `House: ${who(t.house)}${t.isHouse ? ' (you)' : ''}` : (family && t.titleLabel ? t.titleLabel.replace(/Baby Scum/gi, 'Page').replace(/\bScum\b/gi, 'Low Seat') : t.titleLabel) || ''}</span>}
        </button>
        );
        if (!t.rebuy) return row;
        return <div className="trow-rebuy">{row}<button type="button" className="btn small rebuy-go" disabled={rebuying === t.code} onClick={() => rebuy(t)} data-test="list-rebuy">{rebuying === t.code ? 'Buying…' : `Rebuy ${money(t.rebuy)}`}</button></div>;
  };
  if (scrollList) {
    return (
      <div className="paged tables personal-tables tables-scroll" data-test="tables-scroll">
        {header}
        {shown.length === 0 ? empty : (
          <div className="tables-scroll-list">
            {shown.map((t) => <div key={t.code} className="paged-row tables-scroll-row">{renderRow(t)}</div>)}
          </div>
        )}
        {footNote}
      </div>
    );
  }
  return (
    <div className="tables personal-tables lobby-stack-wrap" data-test="personal-tables">
      {header}
      {shown.length === 0 ? empty : (
        <div className="lobby-stack">
          {shown.map((t) => <div key={t.code} className="lobby-stack-row">{renderRow(t)}</div>)}
        </div>
      )}
      {footNote}
    </div>
  );
}

function PublicTableList({ tables, loading, error, startPublic }) {
  const { safe: family } = useModes();
  const labelOf = (t) => displayTableName(t, t.name, family);
  const hostOf = (n) => (family ? familyHandle(n) : n);
  if (loading) return <p className="small muted" role="status">Loading public tables…</p>;
  if (error) return <p className="error" role="alert">{error}</p>;
  return (<>
    <button type="button" className="tq-link" onClick={() => navigate('/tourney')} data-test="tourney-link">
      <span><b>Tourney</b><span className="small muted"> · six house tables, $100 to $10K</span></span><span aria-hidden="true">→</span>
    </button>
    {tables.length === 0 ? (
      <div className="empty"><p>No public tables with open seats.</p><button className="btn primary small" onClick={startPublic}>Start a public table</button></div>
    ) : (
      <div className="tables public-tables lobby-stack" data-test="public-tables">
        {tables.map((t) => {
          const open = t.openSeats ?? t.maxPlayers - t.players;
          return (
            <button key={t.code} className="trow public-trow" aria-label={`Take a seat at ${labelOf(t)}`} onClick={() => { rememberTable(t.code); navigate(`/t/${t.code}`); }}>
              <span className="t-name">{labelOf(t)}</span>
              <span className="t-meta">Hold’em · {open} open {open === 1 ? 'seat' : 'seats'} ({t.players}/{t.maxPlayers}) · Hosted by {hostOf(t.hostName)}</span>
              <span className="t-meta">{money(t.buyIn)} buy-in · {t.smallBlind}/{t.bigBlind} blinds</span>
              <span className="t-meta">{turnShort(t.turnSeconds)} per turn · {t.status === 'lobby' ? 'Waiting to start' : 'In progress'}</span>
              <span className="public-table-action">Take a seat →</span>
            </button>
          );
        })}
      </div>
    )}
  </>);
}

const OPEN_GAME_LABELS = {
  holdem: 'Poker', bj: 'Blackjack', scum: 'Scum', bichos: 'Bichos', colonia: 'Colonia',
  party: 'Hoedown', barn: 'Bug Barn', elhalo: 'El Halo',
};

function TurnAndOpenGames() {
  return <><WhoseTurn /><OpenGames /><StartTableButton /></>;
}

const moneyShort = (n) => `$${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

function joinAllSummary(r) {
  const n = r.joined.length;
  const parts = [n ? `Joined ${n} open ${n === 1 ? 'game' : 'games'}${r.spent > 0 ? ` (${moneyShort(r.spent)})` : ''}.` : 'No new games joined.'];
  const count = (reason) => r.skipped.filter((x) => x.reason === reason).length;
  const funds = count('funds') + count('debt'), edge = count('edge'), gone = count('unavailable');
  if (funds) parts.push(`Not enough chips for ${funds}.`);
  if (edge) parts.push(`${edge} high-edge Blackjack ${edge === 1 ? 'table needs' : 'tables need'} your “I understand” first.`);
  if (gone) parts.push(`${gone} filled up or closed.`);
  return parts.join(' ');
}

function OpenGames() {
  const { me } = useSession();
  const { safe: family } = useModes();
  const { tables, joinAll, loaded, loading, error, pending, retry } = useTables(me, '/open-games');
  const [joining, setJoining] = useState(false);
  const [note, setNote] = useState('');
  const canJoinAll = !!joinAll && joinAll.count >= 1;
  async function joinEvery() {
    setJoining(true); setNote('');
    try {
      const r = await api('POST', '/open-games/join-all');
      setNote(joinAllSummary(r));
    } catch (e) { setNote(e.message); }
    finally { setJoining(false); window.dispatchEvent(new Event('lobby:refresh')); refreshSession?.(); }
  }
  return (
    <section className="lobby-open-games" aria-labelledby="lobby-open-games-title" data-test="open-games">
      <div className="open-games-head">
        <h2 className="western" id="lobby-open-games-title">Open games</h2>
        {canJoinAll && <button type="button" className="btn small join-all-open" onClick={joinEvery} disabled={joining} data-test="join-all-open"
          title="Sit down at every open table game listed here">
          {joining ? 'Joining…' : <>Join all <span className="mono">({joinAll.count}{joinAll.cost > 0 ? ` · ${moneyShort(joinAll.cost)}` : ''})</span></>}
        </button>}
      </div>
      {note && <p className="small join-all-note" role="status" data-test="join-all-note">{note}</p>}
      {loading && <p className="small muted" role="status">Checking for open seats…</p>}
      {error && <div className="table-load-error">
        <p role="alert">{loaded ? 'Couldn’t refresh open games.' : 'Couldn’t load open games.'}</p>
        <button type="button" className="btn small" onClick={retry} disabled={pending}>{pending ? 'Retrying…' : 'Retry'}</button>
      </div>}
      {loaded && !tables.length && !error && <p className="small muted">No open seats or invites right now.</p>}
      {tables.length > 0 && (
        <div className="open-games-list">
          {tables.map((t) => {
            const game = family && t.game === 'scum' ? FAMILY_GAME.scum : OPEN_GAME_LABELS[t.game];
            const name = t.game === 'barn' ? (family ? familyHandle(t.name) : t.name)
              : t.game === 'elhalo' ? t.name : displayTableName(t, t.name, family);
            const availability = t.invite ? 'Challenge for you' : `${t.seats} open ${t.seats === 1 ? 'seat' : 'seats'}`;
            return (
              <Link key={`${t.game}:${t.code}`} to={t.path} className="open-game-row" data-test="open-game-row" data-code={t.code}>
                <span className="open-game-info">
                  <b className="ell">{name}</b>
                  <span className="small muted ell">{game} · {availability}{t.private && !t.invite ? ' · Private' : ''}</span>
                </span>
                <span className="open-game-action">{t.invite ? 'View invite' : 'Open'} <span aria-hidden="true">→</span></span>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

function LobbyPanel({ games, game, setGame, publicTables, tab, setTab, wide, startPublic }) {
  const partyOk = !!useSession().me?.party; // THE GFR Party is allowlist-only while Tyler tests it
  const bunkmanji = useSession().me?.bunkmanji;
  const { safe: family } = useModes();
  const mine = Object.values(games).every((g) => g.loaded) ? Object.values(games).reduce((n, g) => n + openTables(g.tables).length, 0) || null : '—';
  // v51: Join-by-code gone; Games tab holds blackjack, slots, Foff's Bachelor Party, Async Scum and El Halo.
  // v51d: do NOT stack Games under Your tables — that ate the Paged height so table cards
  // clipped to a pink sliver with an empty gap (pager 1/N, no tappable rows).
  const tabKey = wide ? (tab === 'public' ? 'public' : 'tables') : tab === 'join' ? 'tables' : tab;
  return (
    <div className={`panel lobby-panel${wide ? ' lb-card' : ''}`} data-test="lobby-panel">
      <Tabs label="Lobby" value={tabKey} onChange={setTab} tabs={[['tables', 'Your tables', mine], ['public', 'Public tables'], ...(!wide ? [['turns', 'Whose turn'], ['games', 'Games']] : [])]} />
      <div className={`panel-body ${['tables', 'public'].includes(tabKey) ? 'tables-tab' : tabKey === 'turns' ? 'turns-tab' : tabKey === 'games' ? 'games-tab' : ''}`}>
        {tabKey === 'public' ? <PublicTableList {...publicTables} startPublic={startPublic} />
          : tabKey === 'games' ? <div className="promo-pair" data-test="lobby-games">{partyOk && <Suspense fallback={null}><HoedownPromo /></Suspense>}{bunkmanji?.found && <BunkmanjiPromo bunkmanji={bunkmanji} />}<BlackjackPromo /><SlotsPromo /><BunkmeisterEntry variant="promo" /><FoffPromo /><ScumPromo /><ElHaloPromo /><BichosPromo /><ColoniaPromo /><ThrowdownPromo /></div>
          : tabKey === 'turns' ? <TurnAndOpenGames />
          : <>
            <Tabs label="Your table games" className="table-games" value={game} onChange={setGame} tabs={Object.entries(TABLE_GAMES).map(([key, [label]]) => [key, family && key === 'scum' ? 'Palace' : label, games[key].loaded ? String(openTables(games[key].tables).length) : '—'])} />
            <TableList key={game} {...games[game]} game={game} setTab={setTab} />
          </>}
      </div>
    </div>
  );
}

const turnShort = (sec) => (sec < 60 ? `${sec}s` : sec < 3600 ? `${sec / 60} min` : `${sec / 3600}h`);

// ---- moved out for missing turns: a one-time heads-up with a Rejoin button (dismissed per table, per move) ----
const afkKey = (t) => `afk:${t.code}:${t.afkMoved.at}`;
const afkSeen = (t) => { try { return !!localStorage.getItem(afkKey(t)); } catch { return false; } };
export const afkPick = (tables) => tables.filter((x) => x.afkMoved && !afkSeen(x)).sort((a, b) => b.afkMoved.at - a.afkMoved.at)[0] || null;
function AfkBanner({ t, onHide, setErr }) {
  const { safe: family } = useModes();
  if (!t) return null;
  const tableName = displayTableName(t, t.name, family);
  const open = () => { rememberTable(t.code); navigate(`/t/${t.code}`); };
  const rejoin = async () => { // take a seat straight away (same buy-in as Deal me in); if that fails, open the table
    try { await api('POST', `/tables/${t.code}/join`); } catch (e) { setErr?.(e.message); }
    open();
  };
  const hide = () => { try { localStorage.setItem(afkKey(t), '1'); } catch { /* private mode */ } onHide(); };
  return (
    <div className="host-banner wait afk-banner" role="status">
      <button type="button" className="hb-text" onClick={open} title="Open the table">
        <b>Your seat opened up.</b>
        <span>You were moved out of <i className="hb-name">{tableName}</i> after {t.afkMoved.turns} missed turns. Rejoin any time.</span>
      </button>
      <button type="button" className="btn hb-share" onClick={rejoin}>Rejoin</button>
      <button type="button" className="btn afk-x" onClick={hide} aria-label="Dismiss">✕</button>
    </div>
  );
}

// ---- the host's nudge: a table you opened is still waiting for you to deal ----
const readyOf = (t) => t.ready ?? t.players;
function HostBanner({ tables, setErr }) {
  const { safe: family } = useModes();
  const waiting = tables.filter((t) => t.isHost && t.status === 'lobby')
    .sort((a, b) => readyOf(b) - readyOf(a) || b.createdAt - a.createdAt);
  const [busy, setBusy] = useState('');
  const [copied, setCopied] = useState('');
  if (!waiting.length) return null;
  const t = waiting[0]; const n = readyOf(t); const can = n >= 2;
  const more = waiting.length - 1;
  const open = () => { rememberTable(t.code); navigate(`/t/${t.code}`); };
  async function start() {
    setBusy(t.code); setErr('');
    try { await api('POST', `/tables/${t.code}/start`); open(); } catch (e) { setErr(e.message); } finally { setBusy(''); }
  }
  async function copy() {
    const url = `${window.location.origin}/t/${t.code}`;
    try {
      if (navigator.share && /Mobi/i.test(navigator.userAgent)) await navigator.share({ title: `${VENUE.name} card room`, text: family ? familyShareText(t.code, url) : holdemShareText(t.code, url), url });
      else { await navigator.clipboard.writeText(url); setCopied(t.code); setTimeout(() => setCopied(''), 2500); }
    } catch { /* cancelled */ }
  }
  return (
    <div className={`host-banner ${can ? 'go' : 'wait'}`} role="status">
      <button type="button" className="hb-text" onClick={open} title="Open the table">
        <b>{can ? 'Your table is waiting.' : 'Your table needs players.'}</b>
        <span><i className="hb-name">{displayTableName(t, t.name, family)}</i> · {n} seated{can ? '' : ', need 2+'}{more ? ` · +${more} more` : ''}</span>
      </button>
      {can
        ? <button type="button" className="btn primary hb-start" disabled={!!busy} onClick={start}>{busy ? 'Dealing…' : 'Start the game'} <span className="arrow">▶</span></button>
        : <button type="button" className="btn hb-share" onClick={copy}>{copied ? 'Link copied!' : 'Share the link'}</button>}
    </div>
  );
}

