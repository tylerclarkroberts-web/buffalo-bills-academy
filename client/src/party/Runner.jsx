// One mini game run, start to finish: the instructions card (over the frozen first frame), 3-2-1-GO, the game itself
// with a slim HUD, then FINISH and the score. The game modules live in ./games; each draws on one canvas.
import React, { useEffect, useRef, useState } from 'react';
import { MG, PLAY, PRIZE_LINE } from '../../../server/party/minigames.js';
import { loadGame } from './games/index.js';
import { preloadBg } from './p5/art.js';
import { Juice, headSprite, sfx, buzz, SEAT_COLORS, vignette } from './kit.js';

const ICON = { Tap: '👆', 'Tap L / R': '👣', 'Tap sides': '↔', Drag: '✋', 'Tap / hold': '⏫', 'Drag / tap': '✋', 'Hold L / R': '↔', 'Tap / swipe': '👆' };

/** Heads for everyone a game puts on screen besides you (rivals, the birthday kid, Connor, your sidecar buddy). */
function withHeads(world, redraw) {
  if (!world) return {};
  const head = (p) => (p ? { ...p, head: headSprite({ ...p, hatColor: p.hat || '#6b4426' }, redraw) } : p);
  return { ...world, people: (world.people || []).map(head), boss: head(world.boss), partner: head(world.partner) };
}

export function Runner({ id, seed, me, onDone, onQuit, practice = false, extra = null, syncStart = null, rivals = null, onTick = null, world = null, onReady = null, lobby = null }) {
  const m = MG[id], role = world?.role && m.roles?.[world.role] ? m.roles[world.role] : null;
  const how = role?.how || m.how, controls = role?.controls || m.controls;
  const wrap = useRef(null), cv = useRef(null), game = useRef(null), juice = useRef(null);
  const [stage, setStage] = useState('card'); // card | count | play | finish
  const [count, setCount] = useState(3);
  const [hud, setHud] = useState({ score: 0, time: null, progress: null });
  const stageRef = useRef(stage); stageRef.current = stage;

  // Build the game once the canvas has a size.
  useEffect(() => {
    const el = wrap.current, c = cv.current; if (!el || !c) return;
    let raf = 0, dead = false;
    preloadBg(id);
    loadGame(id).then((mod) => { if (!dead) start(mod); });
    return () => { dead = true; cancelAnimationFrame(raf); };
    function start(mod) {
    const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = `${w}px`; c.style.height = `${h}px`;
    const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    juice.current = new Juice();
    const redraw = () => { if (!dead) draw(); };
    const head = headSprite({ ...me, hatColor: me.hat || '#6b4426' }, redraw);
    game.current = mod.create({ w, h, seed, me: { ...me, head, color: me.color || SEAT_COLORS[0] }, juice: juice.current, world: withHeads(world, redraw) });
    let last = performance.now();
    function draw() { const g = game.current, J = juice.current; ctx.clearRect(0, 0, w, h); J.begin(ctx); g.draw(ctx); J.end(ctx, w, h); if (g.vignette !== 0) vignette(ctx, w, h, g.vignette ?? 1); }
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const g = game.current, J = juice.current;
      if (stageRef.current === 'play') {
        g.update(dt);
        if (g.over) { setStage('finish'); sfx.whoosh(); buzz([20, 30, 60]); }
      } else if (stageRef.current === 'finish') g.idle?.(dt);
      J.update(dt);
      draw();
      setHud((o) => (o.score !== g.score || Math.ceil(g.time ?? -1) !== Math.ceil(o.time ?? -1) || o.progress !== g.progress ? { score: g.score, time: g.time, progress: g.progress } : o));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    if (window.__hoedownTest) window.__hoedown = { game: game.current, juice: juice.current, setStage };
    }
  }, [id, seed]);

  // Pointer input → the game (only while playing).
  useEffect(() => {
    const c = cv.current; if (!c) return;
    const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const dn = (e) => { if (stageRef.current !== 'play') return; e.preventDefault(); c.setPointerCapture?.(e.pointerId); game.current?.down?.(...pos(e), e.pointerId); };
    const mv = (e) => { if (stageRef.current !== 'play') return; game.current?.move?.(...pos(e), e.pointerId); };
    const up = (e) => { if (stageRef.current !== 'play') return; game.current?.up?.(...pos(e), e.pointerId); };
    c.addEventListener('pointerdown', dn); c.addEventListener('pointermove', mv); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    const key = (e) => { if (stageRef.current !== 'play' || e.repeat) return; game.current?.key?.(e.key, e.type === 'keydown'); };
    window.addEventListener('keydown', key); window.addEventListener('keyup', key);
    return () => { c.removeEventListener('pointerdown', dn); c.removeEventListener('pointermove', mv); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up); window.removeEventListener('keydown', key); window.removeEventListener('keyup', key); };
  }, []);

  // A live run: the card shows until 2.1 seconds before the shared start, then 3-2-1 on the shared clock, GO at the start.
  const [syncLeft, setSyncLeft] = useState(null);
  useEffect(() => {
    if (syncStart == null) return undefined;
    const iv = setInterval(() => {
      const left = syncStart - Date.now(); setSyncLeft(left);
      if (left > 2100) return;
      const n = left > 1400 ? 3 : left > 700 ? 2 : left > 0 ? 1 : 0;
      if (stageRef.current === 'card') setStage('count');
      setCount((c) => { if (c !== n) { sfx.count(n); buzz(n ? 8 : 30); } return n; });
      if (left <= 0 && stageRef.current === 'count') { setStage('play'); clearInterval(iv); }
    }, 50);
    return () => clearInterval(iv);
  }, [syncStart]);
  // Live scores out to the table while it runs.
  const tickFn = useRef(onTick); tickFn.current = onTick;
  useEffect(() => {
    if (!onTick || stage !== 'play') return undefined;
    const iv = setInterval(() => { const g2 = game.current; tickFn.current?.(Math.floor(g2.score), g2.time != null && m.secs ? Math.min(1, 1 - g2.time / m.secs) : 0); }, 500);
    return () => clearInterval(iv);
  }, [stage]);
  // 3, 2, 1, GO
  useEffect(() => {
    if (stage !== 'count' || syncStart != null) return;
    let n = 3; setCount(3); sfx.count(3);
    const iv = setInterval(() => { n -= 1; setCount(n); sfx.count(n); buzz(n ? 8 : 30); if (n <= 0) { clearInterval(iv); setTimeout(() => setStage('play'), 450); } }, 700);
    return () => clearInterval(iv);
  }, [stage]);
  useEffect(() => { if (stage === 'finish') { const t = setTimeout(() => onDone?.(Math.max(0, Math.min(m.max, Math.floor(game.current.score)))), 1500); return () => clearTimeout(t); } }, [stage]);

  const t = hud.time;
  const seconds = t == null ? null : Math.max(0, Math.ceil(t));
  return (
    <div className={`hd-run stage-${stage}`} data-test="hd-run" data-game={id}>
      <div className="hd-run-canvas" ref={wrap}><canvas ref={cv} /></div>
      {stage !== 'card' && <div className="hd-hud">
        <span className="hd-hud-name">{m.name}</span>
        <span className="hd-hud-mid">
          {seconds != null ? (
            <span className={`hd-clock ${t < 5 ? 'low' : ''}`}>
              <b>{seconds}</b><small aria-hidden="true">s</small>
              <span className="hd-sr-only"> seconds left</span>
            </span>
          ) : hud.progress && <span className="hd-hud-progress">{hud.progress}</span>}
        </span>
        <span className="hd-hud-score">
          <small>Score</small><b data-test="hd-score">{Math.floor(hud.score).toLocaleString()}</b>
        </span>
      </div>}
      {stage === 'card' && <div className="hd-card-scrim">
        <div className="hd-howto" data-test="hd-howto">
          <p className="hd-kicker">{practice ? 'Practice' : extra?.kicker || 'Mini game'}</p>
          <h2 className="hd-howto-title">{m.name}</h2>
          <p className="hd-howto-tag">{extra?.tag || m.tag}</p>
          <ol className="hd-howto-steps">{how.map((x, i) => <li key={i}>{x}</li>)}</ol>
          <div className="hd-howto-meta"><span>{ICON[controls] || '👆'} {controls}</span><span>{m.stars === 'bug' ? `Starring ${me.bug?.name || 'your bug'}` : m.stars === 'bugs' ? 'Bugs everywhere' : `${m.secs}s`}</span></div>
          <HowRules id={id} />
          {extra?.note && <p className="hd-howto-note">{extra.note}</p>}
          {lobby && <div className="hd-lobby-fill" data-test="hd-practice-lobby">{lobby.map((x) => <span key={x.name} className={x.in ? 'in' : ''} style={{ '--c': x.color }}>{x.in ? '✓ ' : ''}{x.name}</span>)}</div>}
          {syncStart != null ? <div className="hd-sync" data-test="hd-sync">Everyone's in · starting in <b>{Math.max(0, Math.ceil(((syncLeft ?? (syncStart - Date.now())) - 2100) / 1000) + 3)}</b></div> : <>
            <button className="hd-btn hd-primary" data-test="hd-ready" onClick={() => { sfx.tap(); if (onReady) onReady(); else setStage('count'); }}>{practice ? (m.live ? 'Join the live lobby' : 'Practice run') : 'Ready'}</button>
            {onQuit && <button className="hd-btn hd-ghost" onClick={onQuit}>{practice ? 'Back' : 'Not yet'}</button>}
          </>}
        </div>
      </div>}
      {rivals?.length > 0 && stage !== 'card' && <div className="hd-rivals" data-test="hd-rivals">{rivals.map((r) => <span key={r.seat} style={{ '--c': r.color }}><i /><em>{r.name}</em><b>{(r.score || 0).toLocaleString()}</b></span>)}</div>}
      {stage === 'count' && <div className="hd-count" key={count}>{count > 0 ? count : 'GO!'}</div>}
      {stage === 'finish' && <div className="hd-finish"><span>FINISH!</span><b>{Math.floor(hud.score).toLocaleString()}</b></div>}
    </div>
  );
}

/** The full rules under the steps: what scores, how you win, live or play-anytime, any house rule, and the prize. */
export function HowRules({ id, open = false }) {
  const m = MG[id], p = PLAY[id];
  const [more, setMore] = useState(open);
  if (!p) return null;
  return (
    <div className="hd-howto-rules" data-test="hd-howto-rules">
      <p><b>{m.live ? 'Live' : 'Anytime'}</b>{m.live ? 'On the board everyone plays at the same moment. The lobby waits up to 48 hours and starts the second the whole table is in.' : 'On the board everyone plays their own run, any time before the 24-hour clock runs out.'}</p>
      <p><b>Win</b>{p.win}</p>
      {more ? <>
        <p><b>Score</b>{p.score}</p>
        {p.note && <p><b>Rule</b>{p.note}</p>}
        <p><b>Prize</b>{PRIZE_LINE.replace('Prize on the board: ', '')}</p>
      </> : <button type="button" className="hd-howto-more" onClick={() => setMore(true)} data-test="hd-howto-more">Scoring{p.note ? ' & house rules' : ''} ›</button>}
    </div>
  );
}
