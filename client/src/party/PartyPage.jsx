// /party: the Hoedown front door (your games, a new game, practice runs of every mini game),
// /party/CODE: one game (lobby, board, mini games, the finale), /party/practice/ID: one practice run.
// Full screen like Bichos. Play money only where the table says so; see server/party/money.js.
import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { api, useSession } from '../api.js';
import { navigate } from '../App.jsx';
import { MINIGAMES } from '../../../server/party/minigames.js';
import { Runner } from './Runner.jsx';
import { GameArt, Head, Mute, Wordmark } from './bits.jsx';
import { money } from './copy.js';
import { sfx } from './kit.js';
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
  if (m && MINIGAMES.some((g) => g.id === m[1])) body = <Practice id={m[1]} me={me} bug={info?.bug} role={info?.role} boss={info?.boss} key={m[1]} />;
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
  if (id === 'vespa') w.partner = cousins[0];
  return w;
}

function Practice({ id, me, bug, role, boss }) {
  const flip = typeof location !== 'undefined' && new URLSearchParams(location.search).get('as') === 'chaser' ? 1 : 0;
  const [run, setRun] = useState(0), [score, setScore] = useState(null);
  const best = useMemo(() => { try { return Number(localStorage.getItem(`hoedown.best.${id}`)) || 0; } catch { return 0; } }, [id, score]);
  const meP = { id: me.id, name: me.name, avatar: me.avatar, bug, color: '#e0453a' };
  if (score != null) {
    const m = MINIGAMES.find((g) => g.id === id), isBest = score >= best && score > 0;
    return (
      <div className="hd hd-paper" data-test="hd-practice-done">
        <div className="hd-top"><button className="hd-link" onClick={() => navigate('/party')}>← GFR Party</button><Mute /></div>
        <div className="hd-result-solo">
          <GameArt id={id} big />
          <p className="hd-kicker">Practice · {m.name}</p>
          <div className="hd-bigscore">{score.toLocaleString()}</div>
          <p className={`hd-best ${isBest ? 'new' : ''}`}>{isBest ? 'New personal best' : `Best ${best.toLocaleString()}`}</p>
          <div className="hd-row">
            <button className="hd-btn hd-primary" onClick={() => { setScore(null); setRun((r) => r + 1); }}>Again</button>
            <button className="hd-btn hd-ghost" onClick={() => navigate('/party?tab=practice')}>Other games</button>
          </div>
          <p className="hd-fine">Practice runs never count, cost or pay anything.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="hd hd-dark">
      <Runner key={run} id={id} seed={(Date.now() & 0xffffff) + run} me={meP} practice world={practiceWorld(id, me, role, boss, run + flip)} extra={id === 'spank' ? { tag: (run + flip) % 2 ? "It's Cousin's birthday. You have a paddle." : "It's your birthday. Run." } : null} onQuit={() => navigate('/party?tab=practice')}
        onDone={(s) => { try { if (s > best) localStorage.setItem(`hoedown.best.${id}`, String(s)); } catch { /* private mode */ } setScore(s); }} />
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
      <div className="hd-top"><button className="hd-link" onClick={() => navigate('/')}>← Lobby</button><span className="hd-bank">{info ? money(info.bankroll) : ''}</span><Mute /></div>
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
      <label className="hd-label">Rounds</label>
      <div className="hd-seg">{o.rounds.map((r) => <button key={r} className={rounds === r ? 'on' : ''} onClick={() => setRounds(r)}>{r}<small>{r === 6 ? 'quick' : r === 10 ? 'classic' : 'long'}</small></button>)}</div>
      <label className="hd-label">Buy-in <span className="hd-hint">winner takes most of the pot</span></label>
      <div className="hd-chips">{o.buyIns.map((b) => <button key={b} className={buyIn === b ? 'on' : ''} onClick={() => setBuyIn(b)}>{b ? money(b) : 'Free'}</button>)}</div>
      <div className="hd-split">
        <label className="hd-toggle"><input type="checkbox" checked={bets} onChange={(e) => setBets(e.target.checked)} /><span><b>Side bets</b><small>Back a mini game winner</small></span></label>
        <div className="hd-stepper"><span><b>CPU cousins</b><small>fill empty seats</small></span><button onClick={() => setCpus(Math.max(0, cpus - 1))} aria-label="fewer">−</button><b>{cpus}</b><button onClick={() => setCpus(Math.min(3, cpus + 1))} aria-label="more">+</button></div>
      </div>
      <p className="hd-fine">24 hours a move. A reminder goes out 4 hours before the clock runs out; miss it and the board rolls for you. Play money only.</p>
      {err && <p className="hd-err">{err}</p>}
      <button className="hd-btn hd-primary hd-wide" disabled={busy || short} onClick={go} data-test="hd-create">{short ? 'Not enough in the bank' : busy ? 'Saddling up…' : buyIn ? `Start · ${money(buyIn)} in` : 'Start a GFR Party'}</button>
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
          <span className="hd-tile-tag">{g.stars === 'bug' ? 'Your bug' : g.stars === 'bugs' ? 'Bugs' : 'You'}</span>
        </button>
      ))}
    </div>
  );
}
