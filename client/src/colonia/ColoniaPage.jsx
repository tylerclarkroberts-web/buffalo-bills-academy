// /colonia: your games and a new-game form; /colonia/CODE: the waiting room, then the board.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api, useSession } from '../api.js';
import { navigate } from '../App.jsx';
import { refreshTurns } from '../turns/useTurns.js';
import { TRIBES, SIZES, unitCost, UNITS, TECHS, GATHER, BUILD, ROAD, PICK, SKILLS, BRANCHES, statsOf, unitOf, canUse, picksFor, canBuild, maxHp, reachable, targets, strike, canCapture, unitAt, has, techCost, landlord } from '../../../server/colonia/rules.js';
import { draw, makeTimeline, toScreen, toTile, TH, COLORS, unitSprite } from './board.js';
import { play, soundOn, setSound } from './sfx.js';
import './colonia.css';

const TRIBE_IDS = Object.keys(TRIBES);
const LAND_NAME = { field: 'Field', forest: 'Woods', rock: 'Rocks', water: 'Water' };
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function Front() {
  const { me } = useSession();
  const [tables, setTables] = useState(null);
  const [mode, setMode] = useState('cpu');
  const [tribe, setTribe] = useState(TRIBE_IDS[0]);
  const [cpu, setCpu] = useState(1);
  const [size, setSize] = useState('small');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (me) api('GET', '/colonia').then((d) => setTables(d.tables)).catch((e) => setErr(e.message)); }, [me?.id]);
  if (!me) return <div className="co-front"><h1 className="co-logo">COLONIA</h1><p className="co-note">Sign in on the lobby first.</p><button type="button" className="co-btn" onClick={() => navigate('/')}>Back to the lobby</button></div>;
  const go = async () => {
    setBusy(true); setErr('');
    try { const v = await api('POST', '/colonia/tables', { mode, tribe, size, cpu: mode === 'cpu' ? cpu : 0 }); refreshTurns(); navigate(`/colonia/${v.code}`); } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <div className="co-front" data-test="colonia-front">
      <button type="button" className="co-back" onClick={() => navigate('/?tab=games')}>← Lobby</button>
      <h1 className="co-logo">COLONIA</h1>
      {(tables || []).filter((t) => t.status !== 'over').map((t) => (
        <button key={t.code} type="button" className={`co-row ${t.myTurn ? 'up' : ''}`} onClick={() => navigate(`/colonia/${t.code}`)}><b>{t.name}</b><span>{t.label}</span></button>
      ))}
      <section className="co-setup">
        <div className="co-seg" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'cpu'} className={mode === 'cpu' ? 'on' : ''} onClick={() => setMode('cpu')}>vs CPU</button>
          <button type="button" role="tab" aria-selected={mode === 'friends'} className={mode === 'friends' ? 'on' : ''} onClick={() => setMode('friends')}>With friends</button>
        </div>
        <div className="co-tribes" role="radiogroup" aria-label="Tribe">
          {TRIBE_IDS.map((id) => (
            <button key={id} type="button" role="radio" aria-checked={tribe === id} className={tribe === id ? 'on' : ''} onClick={() => setTribe(id)}><BugFace type="grunt" tribe={id} /><b>{TRIBES[id].name}</b><small>{TRIBES[id].blurb}</small></button>
          ))}
        </div>
        <p className="co-note">{TRIBES[tribe].kit}</p>
        {mode === 'cpu' && <div className="co-opt"><span>CPU colonies</span><span className="co-mini">{[1, 2, 3].map((n) => <button key={n} type="button" className={cpu === n ? 'on' : ''} onClick={() => setCpu(n)}>{n}</button>)}</span></div>}
        <div className="co-opt"><span>Map</span><span className="co-mini">{Object.keys(SIZES).map((k) => <button key={k} type="button" className={size === k ? 'on' : ''} onClick={() => setSize(k)} aria-label={`${k} map, ${SIZES[k]} by ${SIZES[k]}`}>{SIZES[k]}</button>)}</span></div>
        {err && <p className="co-err">{err}</p>}
        <button type="button" className="co-btn primary" disabled={busy} onClick={go} data-test="colonia-start">{mode === 'cpu' ? 'Start' : 'Make the game'}</button>
        <p className="co-note">{mode === 'cpu' ? 'The CPU goes right after you.' : 'Up to 4 colonies. Everyone gets 24 hours a go.'}</p>
      </section>
    </div>
  );
}

function Lobby({ v, act, busy, err }) {
  const [cpu, setCpu] = useState(0);
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}/colonia/${v.code}`;
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the link is on screen */ } };
  return (
    <div className="co-front" data-test="colonia-room">
      <button type="button" className="co-back" onClick={() => navigate('/colonia')}>← Colonia</button>
      <h2 className="co-room-name">{v.name}</h2>
      <section className="co-setup">
        {v.seats.map((s, i) => <div key={i} className="co-seat"><i style={{ background: COLORS[i] }} /><b>{s.name}</b><span>{TRIBES[s.tribe]?.short}</span></div>)}
        <button type="button" className="co-link" onClick={copy}>{copied ? 'Copied' : url.replace(/^https?:\/\//, '')}</button>
        {v.isHost && <div className="co-opt"><span>Add CPU colonies</span><span className="co-mini">{[0, 1, 2, 3].filter((n) => n + v.seats.length <= 4).map((n) => <button key={n} type="button" className={cpu === n ? 'on' : ''} onClick={() => setCpu(n)}>{n}</button>)}</span></div>}
        {err && <p className="co-err">{err}</p>}
        {v.isHost ? <button type="button" className="co-btn primary" disabled={busy || v.seats.length + cpu < 2} onClick={() => act('start', { cpu })}>Start</button>
          : v.me < 0 ? <button type="button" className="co-btn primary" disabled={busy} onClick={() => act('join')}>Join</button>
            : <p className="co-note">Waiting for the host to start.</p>}
      </section>
    </div>
  );
}

function BugFace({ type, tribe }) {
  const ref = useRef(null);
  useEffect(() => { const c = ref.current, x = c.getContext('2d'), s = unitSprite(type, tribe); x.clearRect(0, 0, 64, 64); x.imageSmoothingEnabled = false; if (s) x.drawImage(s, 0, 0, 64, 64); }, [type, tribe]);
  return <canvas ref={ref} width={64} height={64} aria-hidden="true" />;
}

/** Every colony in the game: colour, who, which tribe, points, and whether it is still standing. */
function Colonies({ v }) {
  const g = v.game;
  return (
    <div className="co-colonies">
      {v.seats.map((s, i) => (
        <div key={i} className={g.players[i].alive ? '' : 'out'}>
          <i style={{ background: COLORS[i] }} /><b>{s.name}{i === v.me ? ' (you)' : ''}</b><span>{TRIBES[s.tribe]?.short}</span>
          <span>{s.left ? 'walked off' : !g.players[i].alive ? 'wiped out' : v.status === 'playing' && g.up === i ? (i === v.me ? 'your go' : 'their go') : ''}</span><b>{g.players[i].score}</b>
        </div>
      ))}
    </div>
  );
}

function newsLine(e, v) {
  const own = (n) => `${n}'${n.endsWith('s') ? '' : 's'}`, who = v.seats[e.p]?.name || 'Someone', U = (t) => UNITS[t]?.name.toLowerCase();
  if (e.k === 'attack') return `${own(who)} ${U(e.type)} hit ${e.foe === v.me ? 'your' : own(v.seats[e.foe]?.name || 'someone')} ${U(e.foeType)} for ${e.dmg}${e.killed ? ' and killed it' : e.died ? ' and died trying' : ''}.`;
  if (e.k === 'capture') return `${who} took ${e.from === v.me ? 'your mound' : 'a mound'}.`;
  if (e.k === 'left') return `${who} walked off.`;
  if (e.k === 'train') return `${who} trained a ${U(e.type)}.`;
  if (e.choice === 'giant') return `${who} raised a behemoth.`;
  return null; // walking, gathering and research are not news
}

function Game({ v, setV }) {
  const g = v.game, me = v.me, P = g.players[me], my = v.myTurn;
  const cv = useRef(null), cam = useRef(null), drag = useRef(null), paint = useRef(null), fingers = useRef(new Map()), pinch = useRef(null), anim = useRef(null), played = useRef(0), raf = useRef(0);
  const [sel, setSel] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [tech, setTech] = useState(false);
  const [menu, setMenu] = useState(false);
  const [quit, setQuit] = useState(false);
  const [peek, setPeek] = useState(false); // the end card put away, to look at the map
  const [newsSeen, setNewsSeen] = useState(0);
  const [sound, setSnd] = useState(soundOn);
  const hop = useRef(1);
  const unit = sel ? unitAt(g, sel.x, sel.y) : null, mine = unit && unit.owner === me && my ? unit : null;
  const moves = useMemo(() => (mine ? reachable(g, mine) : []), [g, mine]);
  const hits = useMemo(() => (mine ? targets(g, mine).map((d) => ({ ...d, ...strike(g, mine, d) })) : []), [g, mine]);

  paint.current = () => {
    const c = cv.current; if (!c) return;
    const r = c.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    if (c.width !== Math.round(r.width * d) || c.height !== Math.round(r.height * d)) { c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); }
    if (!cam.current) { const home = g.mounds.find((m) => m && m.cap === me) || { x: g.size / 2, y: g.size / 2 }, [hx, hy] = toScreen(home.x, home.y); const z = Math.max(1, Math.min(1.6, r.width / 520)); cam.current = { z, ox: r.width / 2 - hx * z, oy: r.height / 2 - (hy + TH / 2) * z }; } // a wide screen starts closer in
    else if (cam.current.w !== r.width || cam.current.h !== r.height) { cam.current.ox += (r.width - cam.current.w) / 2; cam.current.oy += (r.height - cam.current.h) / 2; } // a resize keeps the same spot in the middle
    cam.current.w = r.width; cam.current.h = r.height;
    const x = c.getContext('2d'), z = cam.current.z; x.setTransform(d * z, 0, 0, d * z, 0, 0);
    draw(x, g, { ox: cam.current.ox / z, oy: cam.current.oy / z, w: r.width / z, h: r.height / z, sel, moves, hits, me, hop: hop.current, anim: anim.current && { tl: anim.current.tl, t: performance.now() - anim.current.t0 } });
  };
  useEffect(() => { paint.current(); });
  // Act out what is new: your own action (v.did), and whatever the others did since you last moved (v.news). Opening
  // a game after a day away replays their go; a tap skips it.
  useEffect(() => {
    const fresh = [...(v.did || []), ...(v.news || [])].filter((e) => e.n > played.current).sort((a, b) => a.n - b.n);
    if (!fresh.length) return;
    played.current = fresh[fresh.length - 1].n;
    const tl = makeTimeline(fresh); if (!tl.slots.length) return;
    anim.current = { tl, t0: performance.now(), rival: fresh.some((e) => e.p !== me), slot: -1 };
    cancelAnimationFrame(raf.current);
    const tick = () => {
      const a = anim.current; if (!a) return;
      const t = performance.now() - a.t0;
      if (t >= a.tl.end) { anim.current = null; paint.current(); return; }
      const i = a.tl.slots.findIndex((s) => t < s.at + s.dur);
      if (i !== a.slot) { // a rival's move off screen: bring it into view
        a.slot = i; const e = a.tl.slots[i].e, k = cam.current; play(e);
        if (e.p !== me && e.x !== undefined && k) { const [bx, by] = toScreen(e.x, e.y), px = bx * k.z + k.ox, py = by * k.z + k.oy; if (px < 50 || py < 50 || px > k.w - 50 || py > k.h - 70) { k.ox = k.w / 2 - bx * k.z; k.oy = k.h / 2 - (by + TH / 2) * k.z; } }
      }
      paint.current(); raf.current = requestAnimationFrame(tick);
    };
    tick();
  }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  // a bug you pick hops once
  useEffect(() => {
    if (!mine || calm()) return undefined;
    const t0 = performance.now(); let id;
    const step = () => { hop.current = Math.min(1, (performance.now() - t0) / 260); paint.current(); if (hop.current < 1) id = requestAnimationFrame(step); };
    step(); return () => { cancelAnimationFrame(id); hop.current = 1; };
  }, [mine?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Zoom to z, keeping the board point under (px, py) where it is. */
  const zoomAt = (px, py, z) => {
    const k = cam.current; z = Math.max(0.4, Math.min(2.5, z));
    k.ox = px - (px - k.ox) * z / k.z; k.oy = py - (py - k.oy) * z / k.z; k.z = z; paint.current();
  };
  const zoomBy = (f) => { const r = cv.current.getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, cam.current.z * f); };
  useEffect(() => {
    const c = cv.current, ro = new ResizeObserver(() => paint.current()); ro.observe(c);
    const wheel = (e) => { e.preventDefault(); const r = c.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, cam.current.z * Math.exp(-e.deltaY * 0.0015)); };
    c.addEventListener('wheel', wheel, { passive: false }); // React's own wheel listener is passive and cannot stop the page scrolling
    return () => { ro.disconnect(); c.removeEventListener('wheel', wheel); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (a, then) => {
    if (busy) return;
    setBusy(true); setErr('');
    try { const x = await api('POST', `/colonia/tables/${v.code}/act`, a); setV(x); then?.(x); if (a.k === 'end') { setSel(null); refreshTurns(); } } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const tap = (x, y) => {
    if (mine && moves.some((t) => t.x === x && t.y === y)) return act({ k: 'move', id: mine.id, x, y }, () => setSel({ x, y }));
    if (mine && hits.some((t) => t.x === x && t.y === y)) return act({ k: 'attack', id: mine.id, x, y }, () => setSel(null));
    return setSel(g.tiles[y * g.size + x] ? { x, y } : null);
  };
  const spread = () => { const [a, b] = [...fingers.current.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  const down = (e) => {
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size === 2) { pinch.current = { d: spread().d, z: cam.current.z }; drag.current = null; return; } // two fingers: zoom, and no tap when they lift
    drag.current = { x: e.clientX, y: e.clientY, ox: cam.current.ox, oy: cam.current.oy, moved: false }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine */ }
  };
  const move = (e) => {
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && fingers.current.size === 2) { const s = spread(), r = cv.current.getBoundingClientRect(); zoomAt(s.x - r.left, s.y - r.top, pinch.current.z * s.d / pinch.current.d); return; }
    const d = drag.current; if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
    d.moved = true; Object.assign(cam.current, { ox: d.ox + e.clientX - d.x, oy: d.oy + e.clientY - d.y }); paint.current();
  };
  const up = (e) => {
    fingers.current.delete(e.pointerId); if (fingers.current.size < 2) pinch.current = null;
    const d = drag.current; drag.current = null;
    if (!d || d.moved) return;
    if (anim.current?.rival) { anim.current = null; paint.current(); return; } // a tap skips the replay
    const r = cv.current.getBoundingClientRect(), wx = (e.clientX - r.left - cam.current.ox) / cam.current.z, wy = (e.clientY - r.top - cam.current.oy) / cam.current.z;
    let [x, y] = toTile(wx, wy);
    // A bug stands taller than its tile: a tap on its body lands on the tile behind it, so pick the bug unless that tile is a move or a target.
    const [fx, fy] = toTile(wx, wy + TH * 0.7), lit = (a) => a.some((t) => t.x === x && t.y === y);
    if (!unitAt(g, x, y) && unitAt(g, fx, fy) && !(mine && (lit(moves) || lit(hits)))) [x, y] = [fx, fy];
    if (x >= 0 && y >= 0 && x < g.size && y < g.size) tap(x, y); else setSel(null);
  };

  // what the selected tile offers
  const t = sel ? g.tiles[sel.y * g.size + sel.x] : null, mound = t && t.m !== undefined ? g.mounds[t.m] : null;
  const myLand = sel && my ? landlord(g, me, sel.x, sel.y) : null;
  const G = t?.res ? GATHER[t.res] : null;
  const builds = myLand && !mound ? Object.keys(BUILD).filter((k) => canUse(g, me, k) && canBuild(g, sel.x, sel.y, k) === true) : [];
  const landOwner = t && t.own !== undefined ? g.mounds[t.own]?.owner : -1;
  const canRoad = my && t && !mound && !t.road && (t.t === 'field' || t.t === 'forest') && has(g, me, ROAD.tech) && (landOwner === me || landOwner === -1 || landOwner === undefined);
  // a mound of mine that has grown and is waiting for its reward
  const dueAt = my ? g.mounds.findIndex((m) => m && m.owner === me && m.picks?.length) : -1, due = g.mounds[dueAt];
  const buy = (label, cost, ok, why, a, face = null) => <button key={label} type="button" className="co-btn small" disabled={busy || !ok || P.sugar < cost} onClick={() => act(a)}>{face}{label} <i>{ok ? `🍬${cost}` : why}</i></button>;
  const tribeOf = (p) => g.players[p]?.tribe;
  // bugs of mine that can still do something this turn, for the "Next bug" button
  const ready = my ? g.units.filter((u) => u.owner === me && (reachable(g, u).length > 0 || targets(g, u).length > 0 || canCapture(g, u))) : [];
  const nextBug = () => {
    const u = ready[(ready.findIndex((x) => sel && x.x === sel.x && x.y === sel.y) + 1) % ready.length], k = cam.current, [bx, by] = toScreen(u.x, u.y);
    k.ox = k.w / 2 - bx * k.z; k.oy = k.h / 2 - (by + TH / 2) * k.z; setSel({ x: u.x, y: u.y });
  };
  const hoursLeft = v.deadline ? Math.max(1, Math.round((v.deadline - v.now) / 3600e3)) : null;
  const giveUp = async () => { try { await api('POST', `/colonia/tables/${v.code}/leave`); refreshTurns(); navigate('/colonia'); } catch (e) { setErr(e.message); setQuit(false); setMenu(false); } };
  const news = (v.news || []).map((e) => ({ n: e.n, text: newsLine(e, v) })).filter((e) => e.text && e.n > newsSeen);
  const waiting = v.seats[g.up]?.name;

  return (
    <div className="co-game" data-test="colonia-game">
      <header className="co-hud">
        <button type="button" className="co-back" onClick={() => { setMenu(true); setQuit(false); }} aria-label="Colonies and menu" data-test="colonia-menu">☰</button>
        <span className="co-stat" title="Sugar, and what you get each turn">🍬 <b key={P.sugar} className="co-pop">{P.sugar}</b> <small>+{P.income}</small></span>
        <span className="co-stat">Turn <b>{Math.min(g.turn, g.maxTurns)}</b><small>/{g.maxTurns}</small></span>
        <span className="co-grow" />
        {my && <button type="button" className="co-btn small" onClick={() => setTech(true)}>Tech</button>}
        {my ? <button type="button" className={`co-btn small ${ready.length ? '' : 'primary'}`} disabled={busy} onClick={() => act({ k: 'end' })} data-test="colonia-end">End turn</button>
          : v.status === 'playing' && <span className="co-wait">Waiting on {waiting}</span>}
      </header>
      <div className="co-board">
        <canvas ref={cv} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={(e) => { fingers.current.delete(e.pointerId); pinch.current = null; drag.current = null; }} data-test="colonia-canvas" />
        <div className="co-zoom"><button type="button" onClick={() => zoomBy(1.3)} aria-label="Zoom in">+</button><button type="button" onClick={() => zoomBy(1 / 1.3)} aria-label="Zoom out">−</button></div>
        {news.length > 0 && (
          <button type="button" className="co-news" onClick={() => setNewsSeen(news[news.length - 1].n)} aria-label="Dismiss the news">
            {news.slice(-3).map((e) => <span key={e.n}>{e.text}</span>)}{news.length > 3 && <small>and {news.length - 3} more</small>}
          </button>
        )}
        {v.status === 'over' && !peek && (
          <div className="co-over" role="status" data-test="colonia-over">
            <b>{v.result.winner === me ? 'You win.' : `${v.seats[v.result.winner]?.name || 'Nobody'} wins.`}</b>
            <span>{v.result.reason === 'score' ? `On points, after ${g.maxTurns} turns.` : 'Last colony standing.'}</span>
            <Colonies v={v} />
            <button type="button" className="co-btn primary" onClick={() => navigate('/colonia')}>New game</button>
            <button type="button" className="co-btn small" onClick={() => setPeek(true)}>Look at the map</button>
          </div>
        )}
      </div>
      <footer className="co-bar" data-test="colonia-bar">
        {err && <p className="co-err">{err}</p>}
        {due && (
          <div className="co-line" data-test="colonia-pick">
            <span className="co-who"><b>{due.cap >= 0 ? 'Your capital' : 'A mound'}</b> reached level {due.picks[0]}. Pick one:</span>
            {picksFor(due.picks[0]).map((c) => <button key={c} type="button" className="co-btn small primary" disabled={busy} onClick={() => act({ k: 'pick', mound: dueAt, choice: c })}>{PICK[c].name} <i>{PICK[c].gives}</i></button>)}
          </div>
        )}
        {!sel && !due && (my && ready.length > 0
          ? <div className="co-line"><span className="co-who">{ready.length === 1 ? 'One bug' : `${ready.length} bugs`} can still act.</span><button type="button" className="co-btn small primary" onClick={nextBug} data-test="colonia-next">Next bug</button></div>
          : <p className="co-note">{my ? 'Everyone has moved. Spend sugar, or end the turn.' : v.status === 'playing' ? 'Not your go. Look around.' : ''}</p>)}
        {unit && (
          <div className="co-line">
            <span className="co-who"><i style={{ background: COLORS[unit.owner] }}><BugFace type={unit.type} tribe={tribeOf(unit.owner)} /></i><span><b>{unit.vet ? '★ ' : ''}{unitOf(tribeOf(unit.owner), unit.type).name}{unit.raft ? ` on a ${statsOf(g, unit).name.toLowerCase()}` : ''}</b> {unit.hp}/{maxHp(unit)} hp<small className="co-stats">{(() => { const U = statsOf(g, unit); return `${U.atk ? `Hits ${U.atk}` : 'Cannot fight'} · Guards ${U.def} · Walks ${U.move}${U.atk ? ` · Reach ${U.range}` : ''}${U.skills.map((k) => ` · ${SKILLS[k]}`).join('')}`; })()}</small></span></span>
            {mine && ready.length > 1 && <button type="button" className="co-btn small" onClick={nextBug}>Next bug</button>}
            {mine && canCapture(g, mine) && <button type="button" className="co-btn small primary" disabled={busy} onClick={() => act({ k: 'capture', id: mine.id })}>Take the mound</button>}
            {mine && mound && mound.owner !== me && !canCapture(g, mine) && <small>It can take the mound next turn.</small>}
            {mine && (moves.length > 0 || hits.length > 0) && <small>{moves.length > 0 ? 'Dots: walk. ' : ''}{hits.length > 0 ? 'Red rings: hit.' : ''}</small>}
          </div>
        )}
        {mound && (
          <div className="co-line">
            <span className="co-who"><b>{mound.cap >= 0 ? 'Capital' : 'Mound'}</b> level {mound.level} · {mound.pop}/{mound.level + 1} to grow{mound.wall ? ' · walled' : ''}</span>
            {my && mound.owner === me && (unit ? <small>Move the bug off to train another.</small>
              : Object.entries(UNITS).filter(([, U]) => has(g, me, U.tech)).map(([k]) => buy(unitOf(tribeOf(me), k).name, unitCost(g, me, k), g.units.filter((u) => u.owner === me).length < P.unitCap, 'no room', { k: 'train', mound: t.m, type: k }, <BugFace type={k} tribe={tribeOf(me)} />)))}
          </div>
        )}
        {t && !mound && (
          <div className="co-line">
            <span className="co-who"><b>{t.b ? BUILD[t.b].name : G ? G.name : t.res === 'quartz' ? 'Quartz' : t.ruin ? 'Ruin' : LAND_NAME[t.t]}</b>{G ? ` · +${G.pop} to the mound` : ''}{t.road ? ' · trail' : ''}{t.ruin ? ' · walk a bug onto it' : ''}{t.b === 'port' ? ' · step on to sail' : ''}</span>
            {myLand && G && buy('Gather', G.cost, has(g, me, G.tech), `needs ${TECHS[G.tech].name}`, { k: 'gather', x: sel.x, y: sel.y })}
            {my && G && !myLand && <small>Not on your land.</small>}
            {builds.map((k) => buy(`${BUILD[k].name} +${BUILD[k].near ? `${BUILD[k].per} per ${BUILD[BUILD[k].near].name.toLowerCase()}` : BUILD[k].cap ? `${BUILD[k].cap} bugs` : BUILD[k].sugar ? `${BUILD[k].sugar} sugar a turn` : BUILD[k].pop}`, BUILD[k].cost, true, '', { k: 'build', what: k, x: sel.x, y: sel.y }))}
            {canRoad && buy(ROAD.name, ROAD.cost, true, '', { k: 'road', x: sel.x, y: sel.y })}
          </div>
        )}
      </footer>
      {menu && (
        <div className="co-sheet" role="dialog" aria-label="Colonies" data-test="colonia-sheet">
          <div className="co-sheet-top"><b>{v.name}</b><span /><button type="button" className="co-btn small" onClick={() => setMenu(false)}>Close</button></div>
          <Colonies v={v} />
          <p className="co-perk"><b>{TRIBES[tribeOf(me)]?.name}:</b> {TRIBES[tribeOf(me)]?.blurb} {TRIBES[tribeOf(me)]?.kit}</p>
          {v.status === 'playing' && hoursLeft && <p className="co-perk">{my ? `Your go ends itself in about ${hoursLeft} h.` : `${waiting} has about ${hoursLeft} h left.`}</p>}
          {quit ? (
            <div className="co-line"><span className="co-who">Give up? Your mounds go wild and your bugs go home.</span><button type="button" className="co-btn small" onClick={() => setQuit(false)}>Keep playing</button><button type="button" className="co-btn small primary" onClick={giveUp}>Give up</button></div>
          ) : (
            <div className="co-line"><button type="button" className="co-btn small" onClick={() => navigate('/colonia')}>All games</button><button type="button" className="co-btn small" aria-pressed={sound} onClick={() => { setSound(!sound); setSnd(!sound); }}>Sound {sound ? 'on' : 'off'}</button><span className="co-grow" />{v.status === 'playing' && !v.seats[me].left && <button type="button" className="co-btn small" onClick={() => setQuit(true)}>Give up</button>}</div>
          )}
        </div>
      )}
      {tech && (
        <div className="co-sheet" role="dialog" aria-label="Tech">
          <div className="co-sheet-top"><b>Tech</b><span>🍬 {P.sugar}</span><button type="button" className="co-btn small" onClick={() => setTech(false)}>Close</button></div>
          <div className="co-techs">
            {BRANCHES.map((h, i) => <b key={h} className="co-branch" style={{ gridColumn: i + 1 }}>{h}</b>)}
            {Object.entries(TECHS).map(([k, T]) => {
              const own = P.techs.includes(k), open = has(g, me, T.needs), cost = techCost(g, me, k);
              return <button key={k} type="button" className={`co-tech ${own ? 'own' : ''} ${T.needs ? 'kid' : ''}`} style={{ gridRow: T.tier + 1, gridColumn: T.branch + 1 }} disabled={own || !open || busy || P.sugar < cost} onClick={() => act({ k: 'research', tech: k })}><b>{T.name}</b><small>{T.gives}</small><i>{own ? 'Known' : open ? `🍬${cost}` : `after ${TECHS[T.needs].name}`}</i></button>;
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function Room({ code }) {
  const { me } = useSession();
  const [v, setV] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api('GET', `/colonia/tables/${code}`).then((x) => { setV((old) => (old && old.seq === x.seq ? old : x)); setErr(''); }).catch((e) => setErr(e.message));
  useEffect(() => { if (me) load(); }, [code, me?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const idle = v && (v.status === 'lobby' || (v.status === 'playing' && !v.myTurn));
  useEffect(() => { if (!idle) return undefined; const id = setInterval(load, 4000); return () => clearInterval(id); }, [idle]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!me) return <div className="co-front"><h1 className="co-logo">COLONIA</h1><p className="co-note">Sign in on the lobby, then open the invite again.</p><button type="button" className="co-btn" onClick={() => navigate('/')}>Lobby</button></div>;
  if (!v) return <div className="co-front"><p className={err ? 'co-err' : 'co-note'}>{err || 'Loading…'}</p>{err && <button type="button" className="co-btn" onClick={() => navigate('/colonia')}>Colonia home</button>}</div>;
  const act = async (path, body) => { setBusy(true); setErr(''); try { setV(await api('POST', `/colonia/tables/${code}/${path}`, body)); refreshTurns(); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  if (v.game) return <Game v={v} setV={setV} />;
  if (v.status !== 'lobby') return <div className="co-front"><p className="co-note">That game already started without you.</p><button type="button" className="co-btn" onClick={() => navigate('/colonia')}>Colonia home</button></div>;
  return <Lobby v={v} act={act} busy={busy} err={err} />;
}

export default function ColoniaPage({ code }) {
  return <div className="co-root">{code ? <Room key={code} code={code} /> : <Front />}</div>;
}
