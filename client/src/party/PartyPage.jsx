// /party: the Hoedown front door (your games, a new game, practice runs of every mini game),
// /party/CODE: one game (lobby, board, mini games, the finale), /party/practice/ID: one practice run.
// Full screen like Bichos. Play money only where the table says so; see server/party/money.js.
import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { api, useSession } from '../api.js';
import { navigate } from '../App.jsx';
import { MINIGAMES, MG } from '../../../server/party/minigames.js';
import { practiceResult } from '../../../server/party/rules.js';
import { MgResults } from './Overlays.jsx';
import { HowItWorks } from './HowItWorks.jsx';
import { castTable } from './p5/art.js';
import { Runner } from './Runner.jsx';
import { GameArt, Mute, Wordmark } from './bits.jsx';
import { money } from './copy.js';
import { sfx, SEAT_COLORS } from './kit.js';
import './party.css';
import './p5/p5.css';
import './p5/paint.css';
import { calhounSrc } from './p5/calhoun.js';
import { Wipe } from './p5/Flourish.jsx';

const Table = lazy(() => import('./Table.jsx'));

export default function PartyPage({ path }) {
  const { me } = useSession();
  const m = path.match(/^\/party\/practice\/(\w+)\/?$/), t = path.match(/^\/party\/([A-Za-z0-9]{4,8})\/?$/);
  const [info, setInfo] = useState(null);
  useEffect(() => { if (me?.id) api('GET', '/party').then(setInfo).catch(() => setInfo({ tables: [] })); }, [me?.id, path]);
  if (!me) return <div className="hd hd-paper"><div className="hd-center"><Wordmark /><p className="hd-muted">Sign in to play.</p></div></div>;
  let body;
  if (m && MINIGAMES.some((g) => g.id === m[1])) { const as = new URLSearchParams(window.location.search).get('as'); body = <Practice id={m[1]} me={me} bug={info?.bug} role={as === 'breiden' || as === 'connor' || as === 'driver' || as === 'sidecar' ? as : info?.role} boss={info?.boss} key={`${m[1]}.${as || ''}`} />; }
  else if (/^\/party\/how\/?$/.test(path)) body = <HowItWorks />;
  else if (t) body = <Suspense fallback={<div className="hd hd-paper" />}><Table code={t[1].toUpperCase()} me={me} key={t[1].toUpperCase()} /></Suspense>;
  else body = <Front me={me} info={info} />;
  return <>{body}<Wipe k={path} /></>;
}

/** Who a practice run puts on screen: you plus three CPU cousins; Breiden's guitar and Connor's own side when it's them. */
export function practiceWorld(id, me, role, boss, run) {
  const cousins = ['Cousin Earwig', 'Pecos Pill Bug', 'Mae Thistle'].map((n, i) => ({ id: n, name: n.split(' ')[0], avatar: { kind: 'gen', seed: n }, color: ['#3b82c4', '#f2b84b', '#57b85a'][i], hat: ['#2b2b33', '#c9b28a', '#7a2f2a'][i], seat: i + 1 }));
  const people = [{ id: me.id, name: me.name, avatar: me.avatar, color: '#e0453a', hat: '#6b4426', seat: 0, me: true }, ...cousins];
  const w = { people };
  if (id === 'spank') { w.role = run % 2 ? 'chaser' : 'kid'; w.kid = run % 2 ? 1 : 0; }
  if (id === 'holly') w.breiden = role === 'breiden';
  if (id === 'keetch') { w.role = role === 'connor' ? 'connor' : 'posse'; w.boss = { ...(boss || { id: 'connor-boss', avatar: { kind: 'gen', seed: 'connor-keetch' } }), name: 'Connor', color: '#7b4a8f', hat: '#1d130c', seat: -1 }; }
  if (id === 'vespa') { w.role = role === 'sidecar' || role === 'driver' ? role : run % 2 ? 'sidecar' : 'driver'; w.partner = cousins[0]; }
  return w;
}

/** A practice run vs three CPU cousins. Live games open a practice lobby the cousins fill at once, run on a shared
 *  3-2-1 with their scores ticking up beside yours, like the real thing; the rest are play-anytime runs. Either way the
 *  results settle exactly like a board round (practiceResult in rules.js). Nothing counts, costs or pays. */
function Practice({ id, me, bug, role, boss }) {
  const m = MG[id];
  const flip = typeof location !== 'undefined' && new URLSearchParams(location.search).get('as') === 'chaser' ? 1 : 0;
  const [run, setRun] = useState(0), [res, setRes] = useState(null), [score, setScore] = useState(null);
  const [lobbyIn, setLobbyIn] = useState(0), [syncStart, setSyncStart] = useState(null), [prog, setProg] = useState(0);
  const seed = useMemo(() => (Date.now() & 0xffffff) + run, [run]);
  const world = useMemo(() => practiceWorld(id, me, role, boss, run + flip), [id, me?.id, me?.avatar, role, boss, run, flip]);
  const opts = { seed, kid: world.kid ?? null, breiden: id === 'holly' && role === 'breiden', connor: id === 'keetch' && role === 'connor' };
  const cpu = useMemo(() => practiceResult(id, 0, opts).scores, [id, seed, run]);
  const people = useMemo(() => { const ps = world.people.map((p, i) => ({ ...p, color: SEAT_COLORS[i] })); const c = castTable(ps); return ps.map((p, i) => ({ ...p, cast: c[i] })); }, [world]);
  const best = useMemo(() => { try { return Number(localStorage.getItem(`hoedown.best.${id}`)) || 0; } catch { return 0; } }, [id, score]);
  const t0 = useRef(0), timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const meP = { id: me.id, name: me.name, avatar: me.avatar, bug, color: '#e0453a' };
  const again = () => { setRes(null); setScore(null); setLobbyIn(0); setSyncStart(null); setProg(0); t0.current = 0; setRun((r) => r + 1); };
  const joinLobby = () => {
    // The cousins are already waiting: everyone's in at once, then the same 4-second 3-2-1 a real live round uses.
    [1, 2, 3].forEach((k) => timers.current.push(setTimeout(() => { setLobbyIn(k); sfx.tap(); }, 180 * k)));
    timers.current.push(setTimeout(() => setSyncStart(Date.now() + 4000), 650));
  };
  if (res) {
    const isBest = score >= best && score > 0;
    return (
      <div className="hd hd-dark hd-practice-res" data-test="hd-practice-done">
        <MgResults r={res} people={people} mySeat={0} boss={world.boss} onNext={again} nextLabel="Again" kicker={`Practice vs CPU cousins · ${m.name}`}>
          <p className={`hd-best ${isBest ? 'new' : ''}`} data-test="hd-practice-best">{isBest ? 'New personal best' : `Your best ${best.toLocaleString()}`}</p>
          <div className="hd-row">
            <button className="hd-btn hd-ghost" onClick={() => navigate('/party?tab=practice')}>Other games</button>
            <button className="hd-btn hd-ghost" onClick={() => navigate('/party/how')}>How it works</button>
          </div>
          <p className="hd-fine">Practice never counts, costs or pays. Nugget prizes show what a board round would give.</p>
        </MgResults>
      </div>
    );
  }
  const rivals = m.live && syncStart ? people.slice(1).map((p, k) => ({ seat: k + 1, name: p.name, color: SEAT_COLORS[k + 1], score: Math.round((cpu[k + 1] || 0) * prog) })) : null;
  return (
    <div className="hd hd-dark">
      <Runner key={run} id={id} seed={seed} me={meP} practice world={world}
        extra={{ ...(id === 'vespa' ? { tag: world.role === 'sidecar' ? 'You + Cousin vs Pecos + Mae. You are the sidecar. Run again to drive.' : 'You + Cousin vs Pecos + Mae. You drive. Run again to ride the sidecar.' } : {}), ...(id === 'spank' ? { tag: (run + flip) % 2 ? "It's Cousin's birthday. You have a paddle." : "It's your birthday. Run." } : {}), kicker: id === 'vespa' ? 'Practice · 2v2 live game vs CPU cousins' : m.live ? 'Practice · live game vs 3 CPU cousins' : 'Practice · vs 3 CPU cousins' }}
        onReady={m.live ? joinLobby : null} syncStart={syncStart}
        lobby={m.live && (lobbyIn > 0 || syncStart) ? [{ name: 'You', color: SEAT_COLORS[0], in: true }, ...people.slice(1).map((p, k) => ({ name: p.name, color: SEAT_COLORS[k + 1], in: lobbyIn > k }))] : null}
        rivals={rivals}
        onTick={m.live ? () => { if (!t0.current) t0.current = Date.now(); setProg(Math.min(1, (Date.now() - t0.current) / (m.secs * 1000))); } : null}
        onQuit={() => navigate('/party?tab=practice')}
        onDone={(s) => { try { if (s > best) localStorage.setItem(`hoedown.best.${id}`, String(s)); } catch { /* private mode */ } setScore(s); setRes(practiceResult(id, s, opts)); }} />
    </div>
  );
}

function Front({ me, info }) {
  const q = new URLSearchParams(window.location.search);
  const mine = (info?.tables || []).filter((t) => t.mine), open = (info?.tables || []).filter((t) => !t.mine);
  const [tab, setTab] = useState(q.get('tab') || (info && !mine.length ? 'new' : 'games'));
  useEffect(() => { if (info && !q.get('tab')) setTab(mine.length ? 'games' : 'new'); }, [!!info]);
  return (
    <div className="hd hd-paper" data-test="hd-front">
      <div className="hd-top"><button className="hd-link" onClick={() => navigate('/')}>← Lobby</button><button className="hd-how-btn" onClick={() => { sfx.tap(); navigate('/party/how'); }} data-test="hd-how-link">How it works</button><span className="hd-bank">{info ? money(info.bankroll) : ''}</span><Mute /></div>
      <header className="hd-hero">
        <img className="hd-hero-cal" src={calhounSrc('point')} alt="" />
        <Wordmark />
        <p className="hd-hero-sub">The Good Fun Rendezvous Party</p>
      </header>
      <nav className="hd-tabs" role="tablist">
        {[['games', 'Your games'], ['new', 'New game'], ['practice', 'Practice']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => { sfx.tap(); setTab(k); }} data-test={`hd-tab-${k}`}>{l}{k === 'games' && mine.some((t) => t.myTurn) ? <i className="hd-dot" /> : null}</button>
        ))}
      </nav>
      <section className="hd-panel">
        {tab === 'games' && <Games mine={mine} open={open} onNew={() => setTab('new')} />}
        {tab === 'new' && <NewGame info={info} />}
        {tab === 'practice' && <PracticeGrid />}
      </section>
    </div>
  );
}

function Games({ mine, open, onNew }) {
  const row = (t) => (
    <button key={t.code} className={`hd-game ${t.myTurn ? 'turn' : ''}`} onClick={() => navigate(`/party/${t.code}`)} data-test="hd-game-row">
      <span className="hd-game-name">{t.name}</span>
      <span className="hd-game-sub">{t.status === 'lobby' ? `Lobby · ${t.seats.length}/4` : `Round ${t.round}/${t.settings.rounds}`}{t.settings.buyIn ? ` · ${money(t.settings.buyIn)} buy-in` : ''}</span>
      <span className="hd-game-who">{t.seats.map((s) => s.name.split(' ')[0]).join(' · ')}</span>
      {t.myTurn ? <b className="hd-badge">Your move</b> : <span className="hd-chev">›</span>}
    </button>
  );
  return (
    <div className="hd-list">
      {mine.length ? mine.map(row) : <div className="hd-empty"><p>No games going.</p><button className="hd-btn hd-primary" onClick={onNew}>Start a GFR Party</button></div>}
      {open.length > 0 && <><p className="hd-label">Open lobbies</p>{open.slice(0, 4).map(row)}</>}
    </div>
  );
}

function NewGame({ info }) {
  const o = info?.options || { rounds: [6, 10, 15], buyIns: [0, 50, 100, 250, 500, 1000] };
  const [rounds, setRounds] = useState(10), [buyIn, setBuyIn] = useState(0), [bets, setBets] = useState(true), [cpus, setCpus] = useState(0);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const go = async () => {
    setBusy(true); setErr('');
    try { const t = await api('POST', '/party/tables', { rounds, buyIn, bets, cpu: cpus }); sfx.coin(); navigate(`/party/${t.code}`); } catch (e) { setErr(e.message); setBusy(false); }
  };
  const short = info && buyIn > info.bankroll;
  return (
    <div className="hd-form" data-test="hd-new">
      <div className="hd-form-col">
        <label className="hd-label">Rounds</label>
        <div className="hd-seg">{o.rounds.map((r) => <button key={r} className={rounds === r ? 'on' : ''} onClick={() => setRounds(r)}>{r}<small>{r === 6 ? 'quick' : r === 10 ? 'classic' : 'long'}</small></button>)}</div>
        <label className="hd-label">Buy-in <span className="hd-hint">winner takes most of the pot</span></label>
        <div className="hd-chips">{o.buyIns.map((b) => <button key={b} className={buyIn === b ? 'on' : ''} onClick={() => setBuyIn(b)}>{b ? money(b) : 'Free'}</button>)}</div>
      </div>
      <div className="hd-form-col">
        <div className="hd-split">
          <label className="hd-toggle"><input type="checkbox" checked={bets} onChange={(e) => setBets(e.target.checked)} /><span><b>Side bets</b><small>Back a mini game winner</small></span></label>
          <div className="hd-stepper"><span><b>CPU cousins</b><small>fill empty seats</small></span><button onClick={() => setCpus(Math.max(0, cpus - 1))} aria-label="fewer">−</button><b>{cpus}</b><button onClick={() => setCpus(Math.min(3, cpus + 1))} aria-label="more">+</button></div>
        </div>
        <p className="hd-fine">24 hours a move. A reminder goes out 4 hours before the clock runs out; miss it and the board rolls for you. Play money only.</p>
        {err && <p className="hd-err">{err}</p>}
        <button className="hd-btn hd-primary hd-wide" disabled={busy || short} onClick={go} data-test="hd-create">{short ? 'Not enough in the bank' : busy ? 'Saddling up…' : buyIn ? `Start · ${money(buyIn)} in` : 'Start a GFR Party'}</button>
      </div>
    </div>
  );
}

function PracticeGrid() {
  return (
    <div className="hd-grid" data-test="hd-practice">
      {MINIGAMES.map((g) => (
        <button key={g.id} className="hd-tile" onClick={() => { sfx.tap(); navigate(`/party/practice/${g.id}`); }} data-test={`hd-tile-${g.id}`}>
          <GameArt id={g.id} />
          <span className="hd-tile-name">{g.name}</span>
          <span className="hd-tile-tag">{g.live ? <b className="hd-live-tag">LIVE</b> : null}{g.stars === 'bug' ? 'Your bug' : g.stars === 'bugs' ? 'Bugs' : 'You'}</span>
        </button>
      ))}
    </div>
  );
}
