// One mini game run, start to finish: the instructions card (over the frozen first frame), 3-2-1-GO, the game itself
// with a slim HUD, then FINISH and the score. The game modules live in ./games; each draws on one canvas.
import React, { useEffect, useRef, useState } from 'react';
import { MG, PLAY, PRIZE_LINE } from '../../../server/party/minigames.js';
import { loadGame } from './games/index.js';
import { keyboard, keyHint } from './retro/minigameKeys.js';
import { Juice, headSprite, sfx, buzz, SEAT_COLORS, vignette } from './kit.js';
import './retro/minigame.css';

/** Heads for everyone a game puts on screen besides you (rivals, the birthday kid, Connor, your sidecar buddy). */
function withHeads(world) {
  if (!world) return {};
  const head = (p) => (p ? { ...p, head: headSprite({ ...p, hatColor: p.hat || '#6b4426' }) } : p);
  return { ...world, people: (world.people || []).map(head), boss: head(world.boss), partner: head(world.partner) };
}

export function Runner({ id, seed, me, onDone, onQuit, practice = false, extra = null, syncStart = null, rivals = null, onTick = null, world = null, onReady = null, lobby = null }) {
  const m = MG[id], role = world?.role && m.roles?.[world.role] ? m.roles[world.role] : null;
  const how = role?.how || m.how, controls = role?.controls || m.controls;
  const wrap = useRef(null), cv = useRef(null), game = useRef(null), juice = useRef(null);
  const keys = useRef(null), size = useRef(null);
  const [load, setLoad] = useState('loading'), [attempt, retry] = useState(0);
  const [stage, setStage] = useState('card'); // card | count | play | finish
  const [count, setCount] = useState(3);
  const [hud, setHud] = useState({ score: 0, time: null, progress: null });
  const stageRef = useRef(stage); stageRef.current = stage;

  // Build the game once the canvas has a size.
  useEffect(() => {
    const el = wrap.current, c = cv.current; if (!el || !c) return;
    let raf = 0, dead = false;
    loadGame(id).then((mod) => { if (!dead) start(mod); }).catch(() => { if (!dead) setLoad('error'); });
    return () => { dead = true; cancelAnimationFrame(raf); };
    function start(mod) {
    // Keep simulation coordinates in CSS pixels. The low-res frame scales as
    // one image, even if the user rotates the screen in the middle of a run.
    const w = el.clientWidth, h = el.clientHeight;
    size.current = { w, h };
    const scale = Math.min(1, 640 / w, 960 / h);
    c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    const ctx = c.getContext('2d'); ctx.setTransform(c.width / w, 0, 0, c.height / h, 0, 0);
    juice.current = new Juice();
    const head = headSprite({ ...me, hatColor: me.hat || '#6b4426' });
    game.current = mod.create({ w, h, seed, me: { ...me, head, color: me.color || SEAT_COLORS[0] }, juice: juice.current, world: withHeads(world) });
    keys.current = keyboard(id, world?.role, game.current, w, h);
    setLoad('ready');
    let last = performance.now();
    function draw() { const g = game.current, J = juice.current; ctx.clearRect(0, 0, w, h); J.begin(ctx); g.draw(ctx); J.end(ctx, w, h); if (g.vignette !== 0) vignette(ctx, w, h, g.vignette ?? 1); }
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const g = game.current, J = juice.current;
      if (stageRef.current === 'play') {
        keys.current.update(dt);
        g.update(dt);
        if (g.over) { setStage('finish'); sfx.whoosh(); buzz([20, 30, 60]); }
      } else if (stageRef.current === 'finish') g.idle?.(dt);
      J.update(dt);
      draw();
      if (stageRef.current === 'play') keys.current.draw(ctx);
      setHud((o) => (o.score !== g.score || Math.ceil(g.time ?? -1) !== Math.ceil(o.time ?? -1) || o.progress !== g.progress ? { score: g.score, time: g.time, progress: g.progress } : o));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    if (window.__hoedownTest) window.__hoedown = { game: game.current, juice: juice.current, setStage };
    }
  }, [id, seed, attempt]);

  // Pointer input → the game (only while playing).
  useEffect(() => {
    const c = cv.current; if (!c) return;
    const pos = (e) => {
      const r = c.getBoundingClientRect(), { w, h } = size.current;
      return [(e.clientX - r.left) * w / r.width, (e.clientY - r.top) * h / r.height];
    };
    const dn = (e) => { if (stageRef.current !== 'play') return; e.preventDefault(); keys.current?.reset(); c.setPointerCapture?.(e.pointerId); game.current?.down?.(...pos(e), e.pointerId); };
    const mv = (e) => { if (stageRef.current !== 'play') return; game.current?.move?.(...pos(e), e.pointerId); };
    const up = (e) => { if (stageRef.current !== 'play') return; game.current?.up?.(...pos(e), e.pointerId); };
    c.addEventListener('pointerdown', dn); c.addEventListener('pointermove', mv); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    const key = (e) => {
      if (stageRef.current !== 'play' || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault();
      if (!e.repeat) keys.current?.key(e.key, e.type === 'keydown');
    };
    const blur = () => keys.current?.reset();
    window.addEventListener('keydown', key); window.addEventListener('keyup', key); window.addEventListener('blur', blur);
    return () => { c.removeEventListener('pointerdown', dn); c.removeEventListener('pointermove', mv); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up); window.removeEventListener('keydown', key); window.removeEventListener('keyup', key); window.removeEventListener('blur', blur); };
  }, []);

  // A live run: the card shows until 2.1 seconds before the shared start, then 3-2-1 on the shared clock, GO at the start.
  const [syncLeft, setSyncLeft] = useState(null);
  useEffect(() => {
    if (syncStart == null || load !== 'ready') return undefined;
    const iv = setInterval(() => {
      const left = syncStart - Date.now(); setSyncLeft(left);
      if (left > 2100) return;
      const n = left > 1400 ? 3 : left > 700 ? 2 : left > 0 ? 1 : 0;
      if (stageRef.current === 'card') setStage('count');
      setCount((c) => { if (c !== n) { sfx.count(n); buzz(n ? 8 : 30); } return n; });
      if (left <= 0 && stageRef.current === 'count') { setStage('play'); clearInterval(iv); }
    }, 50);
    return () => clearInterval(iv);
  }, [syncStart, load]);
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
    let n = 3, go; setCount(3); sfx.count(3);
    const iv = setInterval(() => { n -= 1; setCount(n); sfx.count(n); buzz(n ? 8 : 30); if (n <= 0) { clearInterval(iv); go = setTimeout(() => setStage('play'), 450); } }, 700);
    return () => { clearInterval(iv); clearTimeout(go); };
  }, [stage]);
  useEffect(() => { if (stage === 'finish') { const t = setTimeout(() => onDone?.(Math.max(0, Math.min(m.max, Math.floor(game.current.score)))), 1500); return () => clearTimeout(t); } }, [stage]);

  const t = hud.time;
  return (
    <div className={`hd-run stage-${stage}`} data-test="hd-run" data-game={id}>
      <div className="hd-run-canvas" ref={wrap}><canvas ref={cv} aria-label={`${m.name}. ${controls} or ${keyHint(id, world?.role)}`} /></div>
      {stage !== 'card' && <div className="hd-hud">
        <span className="hd-hud-name">{m.name}</span>
        <span className="hd-hud-mid">{t != null ? <span className={`hd-clock ${t < 5 ? 'low' : ''}`}>{Math.max(0, Math.ceil(t))}</span> : hud.progress}</span>
        <span className="hd-hud-score" data-test="hd-score">{Math.floor(hud.score).toLocaleString()}</span>
      </div>}
      {stage === 'card' && <div className="hd-card-scrim">
        <div className="hd-howto" data-test="hd-howto">
          <p className="hd-kicker">{practice ? (m.live ? 'Live practice' : 'Practice') : extra?.kicker || 'Mini game'} · {m.stars === 'bug' ? me.bug?.name || 'Your bug' : `${m.secs}s`}</p>
          <h2 className="hd-howto-title">{m.name}</h2>
          <p className="hd-howto-tag">{extra?.tag || m.tag}</p>
          <ol className="hd-howto-steps">{how.map((x, i) => <li key={i}>{x}</li>)}</ol>
          <div className="hd-howto-meta"><span>{controls}</span><span>{keyHint(id, world?.role)}</span></div>
          <HowRules id={id} />
          {extra?.note && <p className="hd-howto-note">{extra.note}</p>}
          {lobby && <div className="hd-lobby-fill" data-test="hd-practice-lobby">{lobby.map((x) => <span key={x.name} className={x.in ? 'in' : ''} style={{ '--c': x.color }}>{x.in ? '✓ ' : ''}{x.name}</span>)}</div>}
          <div className="hd-run-actions">
            {load === 'error' ? <button className="hd-btn hd-primary" onClick={() => { setLoad('loading'); retry(attempt + 1); }}>Couldn't load · Try again</button> :
              syncStart != null ? <div className="hd-sync" data-test="hd-sync">Everyone's in · starting in <b>{Math.max(0, Math.ceil(((syncLeft ?? (syncStart - Date.now())) - 2100) / 1000) + 3)}</b></div> :
              <button className="hd-btn hd-primary" data-test="hd-ready" disabled={load !== 'ready' || !!lobby} onClick={() => { sfx.tap(); if (onReady) onReady(); else setStage('count'); }}>{load === 'loading' ? 'Loading…' : practice ? (m.live ? 'Join the live lobby' : 'Practice run') : 'Ready'}</button>}
            {onQuit && syncStart == null && <button className="hd-btn hd-ghost" onClick={onQuit}>{practice ? 'Back' : 'Not yet'}</button>}
          </div>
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
      <p><b>Win</b>{p.win}</p>
      {more ? <>
        <p><b>{m.live ? 'Live' : 'Anytime'}</b>{m.live ? 'On the board everyone plays at the same moment. The lobby waits up to 48 hours and starts the second the whole table is in.' : 'On the board everyone plays their own run, any time before the 24-hour clock runs out.'}</p>
        <p><b>Score</b>{p.score}</p>
        {p.note && <p><b>Rule</b>{p.note}</p>}
        <p><b>Prize</b>{PRIZE_LINE.replace('Prize on the board: ', '')}</p>
      </> : <button type="button" className="hd-howto-more" onClick={() => setMore(true)} data-test="hd-howto-more">Scoring{p.note ? ' & house rules' : ''} ›</button>}
    </div>
  );
}
