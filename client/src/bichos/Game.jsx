// The Bichos match screen: one canvas, a thin HUD, and touch controls that fit a phone with no scrolling.
// Live: your go runs in the same deterministic sim the server uses; when it ends, the inputs go to the server,
// which re-runs them and returns the next state (and any CPU goes, which play here as replays).
// Watching: every go since your last one replays from its saved start, then the board matches the server's.
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { api } from '../api.js';
import { build, W, H } from '../../../server/bichos/terrain.js';
import { World, clone, digest, TURN_F, FPS } from '../../../server/bichos/sim.js';
import { WEAPONS, WEAPON_BY_ID } from '../../../server/bichos/weapons.js';
import { TerrainArt, THEMES, paintBackdrop, drawBug, drawObj, drawWater, roundRect } from './render.js';
import { LINES, WORDS, pick } from './lines.js';
import * as sfx from './sfx.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const FX_WORD = { chancla: '¡LA CHANCLA!', cucaracha: '♪ La cucaracha ♪', santa: null, mosquitos: '¡Bzzzz!', agujero: '¡Puf!' };

export default function Game({ view: view0, onExit, onRematch }) {
  const canvasRef = useRef(null), stageRef = useRef(null);
  const G = useRef(null);
  // e2e/screenshot hook: with localStorage 'bichos.debug' set, window.__bx points at the live game (read-only use).
  useEffect(() => { try { if (localStorage.getItem('bichos.debug')) window.__bx = G; } catch { /* private mode */ } }, []);
  const [hud, setHud] = useState({ mode: 'loading' });
  const [menu, setMenu] = useState(false);
  useEffect(() => { if (G.current) G.current.menuOpen = menu; }, [menu]);
  const [fuse, setFuse] = useState(3);
  const [weapon, setWeapon] = useState('bugzooka');
  const [toast, setToast] = useState('');
  const [mute, setMuteS] = useState(sfx.muted());
  const [err, setErr] = useState('');
  const fuseRef = useRef(3); fuseRef.current = fuse;
  const weaponRef = useRef('bugzooka'); weaponRef.current = weapon;

  // ---------------------------------------------------------------- setup
  const say = (g, id, list, chance = 1) => { if (Math.random() < chance) g.bubbles.set(id, { text: pick(list), until: performance.now() + 2200 }); };
  const onEvent = useCallback((e) => {
    const g = G.current; if (!g) return;
    const now = performance.now(), s = g.world?.s;
    const bug = (id) => s?.bugs.find((b) => b.id === id);
    switch (e.k) {
      case 'boom': {
        g.art.crater(Math.round(e.x), Math.round(e.y), Math.round(e.r));
        g.fx.push({ k: 'flash', x: e.x, y: e.y, r: e.r, t0: now, life: 260 }, { k: 'ring', x: e.x, y: e.y, r: e.r, t0: now, life: 420 });
        const [sr, sg, sb] = g.art.th.soil;
        for (let i = 0; i < 14 + e.r / 3; i++) { const a = Math.random() * 6.28, v = 1 + Math.random() * e.r / 9; g.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, life: 700 + Math.random() * 600, t0: now, c: `rgb(${sr + 30},${sg + 20},${sb + 10})`, sz: 2 + Math.random() * 3 }); }
        for (let i = 0; i < 8; i++) g.parts.push({ x: e.x + (Math.random() - 0.5) * e.r, y: e.y + (Math.random() - 0.5) * e.r * 0.6, vx: (Math.random() - 0.5) * 0.6, vy: -0.4 - Math.random() * 0.6, life: 1400, t0: now, c: 'smoke', sz: 6 + Math.random() * e.r / 4, g: 0 });
        // cartoon fireball: puffs that bloom yellow, burn orange, cool to soot and drift up
        for (let i = 0; i < 6 + e.r / 6; i++) { const a = Math.random() * 6.28, d = Math.random() * e.r * 0.55; g.parts.push({ x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d * 0.8, vx: Math.cos(a) * 0.5, vy: -0.3 - Math.random() * 0.5, life: 450 + Math.random() * 450, t0: now, c: 'fire', sz: e.r * (0.22 + Math.random() * 0.22), g: -0.012 }); }
        if (e.r >= 30 && Math.random() < 0.8) g.fx.push({ k: 'word', x: e.x, y: e.y - e.r - 6, text: pick(WORDS), t0: now, life: 900 });
        g.shake = Math.min(14, e.r / 5); g.camHold = { x: e.x, y: e.y, until: now + 1100 }; sfx.boom(e.r); break;
      }
      case 'dmg': { const b = bug(e.id); g.fx.push({ k: 'num', x: e.x, y: e.y - 20, text: `-${e.n}`, color: b ? s.teams[b.team].color : '#fff', t0: now, life: 1300 }); if (b) say(g, b.id, LINES.hurt, 0.45); break; }
      case 'die': say(g, e.id, LINES.die); break;
      case 'drown': say(g, e.id, LINES.drown); for (let i = 0; i < 12; i++) g.parts.push({ x: e.x, y: s.water, vx: (Math.random() - 0.5) * 3, vy: -2 - Math.random() * 3, life: 700, t0: now, c: g.art.th.waveHi, sz: 2 + Math.random() * 2 }); sfx.splash(); break;
      case 'splash': for (let i = 0; i < 8; i++) g.parts.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 2.4, vy: -1.5 - Math.random() * 2.5, life: 600, t0: now, c: g.art.th.waveHi, sz: 2 }); sfx.splash(); break;
      case 'fire': {
        const b = bug(e.id); if (b) say(g, b.id, LINES.fire, 0.35);
        if (FX_WORD[e.w]) g.fx.push({ k: 'word', x: e.x, y: e.y - 44, text: FX_WORD[e.w], t0: now, life: 1100 });
        sfx.whoosh(); break;
      }
      case 'swat': sfx.blip(180, 0.12, 'sawtooth', 0.12); break;
      case 'aleluya': g.fx.push({ k: 'word', x: e.x, y: e.y - 60, text: '¡ALELUYA!', t0: now, life: 1500, gold: true }); sfx.aleluya(); break;
      case 'pick': { const b = bug(e.id); if (b) say(g, b.id, LINES.crate); g.fx.push({ k: 'word', x: e.x, y: e.y - 24, text: e.what === 'hp' ? '+25' : `${WEAPON_BY_ID[e.what]?.icon || ''} ${WEAPON_BY_ID[e.what]?.name || ''}`, t0: now, life: 1400, small: true }); sfx.blip(880, 0.15, 'triangle'); break; }
      case 'turn': { const b = bug(e.bug), tm = s.teams[e.team]; g.banner = { text: `${tm.name}`, sub: b ? b.name : '', color: tm.color, until: now + 1800 }; if (b) say(g, b.id, LINES.turn, 0.7); g.cam.manualUntil = 0; break; }
      case 'sd': g.banner = { text: 'MUERTE SÚBITA', sub: 'El agua sube', color: '#ff4b4b', until: now + 2600 }; break;
      case 'jump': sfx.blip(660, 0.06); break;
      case 'rope': sfx.blip(990, 0.05, 'triangle'); break;
      case 'miss': { const b = bug(e.id); if (b) say(g, b.id, LINES.miss); break; }
      case 'tele': for (const [x, y] of [[e.x0, e.y0], [e.x, e.y]]) for (let i = 0; i < 14; i++) g.parts.push({ x, y, vx: (Math.random() - 0.5) * 3, vy: (Math.random() - 0.5) * 3, life: 600, t0: now, c: '#c86bff', sz: 2, g: 0 }); sfx.blip(300, 0.3, 'sine'); break;
      case 'shot': g.fx.push({ k: 'tracer', x0: e.x0, y0: e.y0, x: e.x, y: e.y, t0: now, life: 160 }); sfx.blip(120, 0.1, 'sawtooth', 0.15); break;
      case 'skip': { const b = bug(e.id); if (b) g.bubbles.set(b.id, { text: 'Paso.', until: now + 1500 }); break; }
      case 'beep': sfx.blip(1200, 0.05); break;
      default:
    }
  }, []);

  /** Start (or carry on) from a server view: queue the goes to watch, then live or idle. */
  const load = useCallback((v, { keep = false } = {}) => {
    const g = G.current;
    const reps = (v.turns || []).filter((r) => r.n > (v.seen || 0));
    let m, start, reuse = false;
    if (keep && g?.world) {
      const cur = g.world.s;
      const want = reps.length ? reps[0].start : v.state;
      reuse = digest(cur) === digest(want) && (reps.length ? reps[0].carveFrom : v.carves.length) === g.carveBase + g.world.carves.length;
    }
    if (reuse) { m = g.world.m; start = reps.length ? reps[0].start : v.state; }
    else {
      const upTo = reps.length ? reps[0].carveFrom : v.carves.length;
      m = build(v.seed, v.settings.theme, v.carves, upTo);
      start = reps.length ? reps[0].start : v.state;
    }
    const art = reuse ? g.art : new TerrainArt(v.settings.theme, v.seed);
    if (!reuse) art.paint(m);
    const ng = {
      ...(g || {}), v, m, art, reps, rep: 0, carveBase: reps.length ? reps[0].carveFrom : v.carves.length,
      world: null, log: [], queue: [], pause: 0, speed: g?.speed || 1,
      fx: g?.fx || [], parts: g?.parts || [], bubbles: g?.bubbles || new Map(), cam: g?.cam || { x: 0, y: 0, manualUntil: 0, init: false }, banner: g?.banner || null,
      backdrop: g?.backdrop && g.theme === v.settings.theme ? g.backdrop : null, theme: v.settings.theme, shake: 0,
      aim: g?.aim ?? 30, aimDirty: false, aimSentAt: -99, charging: false, target: null, sent: false, mode: 'replay',
    };
    G.current = ng;
    ng.world = new World(m, clone(start), { onEvent });
    if (reps.length) { ng.mode = 'replay'; ng.pause = 30; }
    else enterSteady(ng);
  }, [onEvent]);

  function enterSteady(g) {
    const v = g.v;
    if (digest(g.world.s) !== digest(v.state) || g.carveBase + g.world.carves.length !== v.carves.length) hardReset(g); // belt and braces: the server's board wins
    if (v.status === 'over' || g.world.s.phase === 'over') { g.mode = 'over'; return; }
    if (v.myTurn) {
      g.mode = 'live'; g.log = [];
      const me = g.world.active; g.aim = g.world.s.aimA ?? 30;
      { const tm = g.world.s.teams[g.world.s.team]; g.banner = { text: tm.name, sub: me ? me.name : '', color: tm.color, until: performance.now() + 1800 }; }
      if (v.pending?.length) { // a reload mid-go: pick it up exactly where it was
        const last = v.pending[v.pending.length - 1].f;
        g.world.runTurn(v.pending, { until: last + 1 }); g.log = v.pending.slice(); g.sent = true;
      }
      setWeapon(g.world.s.w || 'bugzooka');
      if (me) g.cam.manualUntil = 0;
    } else g.mode = 'idle';
  }

  function hardReset(g) {
    const v = g.v;
    g.m = build(v.seed, v.settings.theme, v.carves); g.art.paint(g.m);
    g.world = new World(g.m, clone(v.state), { onEvent }); g.carveBase = v.carves.length;
  }
  useEffect(() => { load(view0); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- server
  const submit = useCallback(async () => {
    const g = G.current; if (!g || g.mode !== 'live') return;
    g.mode = 'sending';
    const n = g.v.state.turn;
    try {
      const v = await api('POST', `/bichos/tables/${g.v.code}/turn`, { n, events: g.log });
      g.world.beginTurn(); // as the server did
      load(v, { keep: true });
    } catch (e) {
      setErr(e.message);
      try { const v = await api('GET', `/bichos/tables/${g.v.code}`); load(v); } catch { /* keep the board */ }
    }
  }, [load]);
  const finishReplays = useCallback(async () => {
    const g = G.current; if (!g) return;
    const last = g.reps[g.reps.length - 1];
    if (last) api('POST', `/bichos/tables/${g.v.code}/seen`, { n: last.n }).catch(() => {});
    g.reps = []; enterSteady(g);
  }, []);
  // watching: look for new goes every few seconds
  useEffect(() => {
    const id = setInterval(async () => {
      const g = G.current; if (!g || document.hidden || !['idle', 'over'].includes(g.mode)) return;
      try { const v = await api('GET', `/bichos/tables/${g.v.code}`); if (v.seq !== g.v.seq) load(v, { keep: true }); } catch { /* try again */ }
    }, 5000);
    return () => clearInterval(id);
  }, [load]);

  // ---------------------------------------------------------------- input
  const push = (e) => { const g = G.current; if (g?.mode === 'live') g.queue.push(e); };
  const fireNow = () => {
    const g = G.current; if (!g || g.mode !== 'live') return;
    const s = g.world.s, me = g.world.active, w = WEAPON_BY_ID[weaponRef.current];
    if (!me || s.phase !== 'aim') return;
    if (w.target && !g.target) { flash('Tap the map to pick a spot.'); return; }
    const p = w.charge ? clamp(Math.round(s.chg >= 0 ? (s.frame - s.chg) / FPS * 100 : 100), 5, 100) : 100;
    const e = { k: 'fire', w: w.id, a: g.aim, face: me.face, p, fu: fuseRef.current };
    if (w.target) { e.tx = Math.round(g.target.x); e.ty = Math.round(g.target.y); if (w.id === 'mosquitos') e.face = g.target.x >= me.x ? 1 : -1; }
    g.charging = false; g.queue.push(e); g.target = null; g.wantProgress = true;
  };
  const flash = (t) => { setToast(t); clearTimeout(flash.id); flash.id = setTimeout(() => setToast(''), 1800); };
  const pickWeapon = (id) => { setWeapon(id); setMenu(false); push({ k: 'w', w: id }); const g = G.current; if (g) g.target = null; if (WEAPON_BY_ID[id].target) flash('Tap the map to pick a spot.'); };
  const fireDown = () => {
    const g = G.current; if (!g || g.mode !== 'live' || g.world.s.phase !== 'aim') return;
    const w = WEAPON_BY_ID[weaponRef.current];
    if (w.charge) { g.charging = true; push({ k: 'chg' }); }
  };
  const fireUp = () => { const g = G.current; if (!g || g.mode !== 'live') return; const w = WEAPON_BY_ID[weaponRef.current]; if (w.charge && !g.charging) return; fireNow(); };
  const hold = useRef({});
  const holdAim = (d) => { hold.current.aim = d; };

  useEffect(() => {
    const keys = new Set();
    const down = (e) => {
      const g = G.current; if (!g || g.mode !== 'live' || e.target?.tagName === 'INPUT') return;
      if (keys.has(e.code)) { if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); return; }
      keys.add(e.code);
      if (e.code === 'ArrowLeft') push({ k: 'mv', d: -1 }); else if (e.code === 'ArrowRight') push({ k: 'mv', d: 1 });
      else if (e.code === 'ArrowUp') holdAim(1); else if (e.code === 'ArrowDown') holdAim(-1);
      else if (e.code === 'Enter') push({ k: 'jp' }); else if (e.code === 'Backspace') push({ k: 'bf' });
      else if (e.code === 'Space') fireDown();
      else if (e.code === 'KeyX') push({ k: 'act' });
      else if (e.code === 'KeyW' || e.code === 'Tab') setMenu((x) => !x);
      else if (/^Digit[1-5]$/.test(e.code)) setFuse(Number(e.code.slice(5)));
      else return;
      e.preventDefault();
    };
    const up = (e) => {
      keys.delete(e.code);
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') push({ k: 'mv', d: keys.has('ArrowLeft') ? -1 : keys.has('ArrowRight') ? 1 : 0 });
      else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') holdAim(0);
      else if (e.code === 'Space') fireUp();
    };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  // canvas pointer: aim by dragging (your go), pick a target, or pan the camera
  useEffect(() => {
    const cv = canvasRef.current; if (!cv) return;
    let drag = null;
    const world = (ev) => { const g = G.current, r = cv.getBoundingClientRect(); return { x: (ev.clientX - r.left) / g.view.s + g.view.x, y: (ev.clientY - r.top) / g.view.s + g.view.y, sx: ev.clientX, sy: ev.clientY }; };
    const aimAt = (p) => {
      const g = G.current, me = g.world.active; if (!me) return;
      const dx = p.x - me.x, dy = p.y - me.y; if (dx * dx + dy * dy < 100) return;
      const face = dx >= 0 ? 1 : -1, a = clamp(Math.round(Math.atan2(-dy, Math.abs(dx)) * 180 / Math.PI), -90, 90);
      if (face !== me.face) g.queue.push({ k: 'aim', a, face }); g.aim = a; g.aimDirty = true; g.faceWant = face;
    };
    const down = (ev) => {
      const g = G.current; if (!g?.view) return;
      const p = world(ev); cv.setPointerCapture?.(ev.pointerId);
      const live = g.mode === 'live' && g.world.s.phase === 'aim';
      const w = WEAPON_BY_ID[weaponRef.current];
      if (live && w.target) { g.target = { x: p.x, y: p.y }; drag = { k: 'none' }; return; }
      if (live && w.aim) { drag = { k: 'aim' }; aimAt(p); return; }
      drag = { k: 'pan', sx: p.sx, sy: p.sy, cx: g.cam.x, cy: g.cam.y };
    };
    const move = (ev) => {
      const g = G.current; if (!drag || !g) return;
      if (drag.k === 'aim') aimAt(world(ev));
      else if (drag.k === 'pan') { g.cam.x = drag.cx - (ev.clientX - drag.sx) / g.view.s; g.cam.y = drag.cy - (ev.clientY - drag.sy) / g.view.s; g.cam.manualUntil = performance.now() + 3500; }
    };
    const up = () => { drag = null; };
    cv.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    return () => { cv.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }, []);

  // ---------------------------------------------------------------- the loop
  useEffect(() => {
    let raf = 0, last = performance.now(), acc = 0, hudAt = 0;
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const g = G.current, cv = canvasRef.current; if (!g || !cv || !g.world) return;
      acc = Math.min(acc + (now - last), 250); last = now;
      const stepMs = 1000 / FPS;
      while (acc >= stepMs) { acc -= stepMs; for (let k = 0; k < (g.mode === 'replay' ? g.speed : 1); k++) simStep(g); }
      draw(g, cv, now);
      if (now - hudAt > 90) { hudAt = now; setHud(hudOf(g)); }
    };
    const simStep = (g) => {
      const w = g.world, s = w.s;
      if (g.mode === 'replay') {
        if (g.pause > 0) { g.pause--; return; }
        const r = g.reps[g.rep];
        if (!r) { finishReplays(); return; }
        if (s.phase === 'done' || s.phase === 'over') {
          w.beginTurn();
          const next = g.reps[g.rep + 1];
          g.rep++;
          if (next) { if (digest(w.s) !== digest(next.start)) { w.s = clone(next.start); } g.pause = 40; }
          else finishReplays();
          return;
        }
        w.step(r.events.filter((e) => e.f === s.frame));
        return;
      }
      if (g.mode === 'live') {
        // held aim buttons
        const ha = hold.current.aim;
        if (ha && s.phase === 'aim') { g.aimF = (g.aimF || 0) + 1; if (g.aimF % 2 === 0) { g.aim = clamp(g.aim + ha, -90, 90); g.aimDirty = true; } }
        const evs = g.queue.splice(0).map((e) => ({ ...e, f: s.frame }));
        if (g.aimDirty && s.frame - g.aimSentAt >= 4) { const me = w.active; evs.push({ f: s.frame, k: 'aim', a: g.aim, face: g.faceWant || me?.face || 1 }); g.aimDirty = false; g.aimSentAt = s.frame; g.faceWant = 0; }
        g.log.push(...evs);
        // auto-fire at full power
        if (g.charging && s.chg >= 0 && s.frame - s.chg >= FPS) { g.charging = false; fireNow(); }
        w.step(evs);
        if (g.wantProgress && evs.some((e) => e.k === 'fire')) { g.wantProgress = false; api('POST', `/bichos/tables/${g.v.code}/progress`, { n: g.v.state.turn, events: g.log }).catch(() => {}); }
        if (s.phase === 'done' || s.phase === 'over') submit();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [submit, finishReplays]);

  // resize
  useEffect(() => {
    const fit = () => { const cv = canvasRef.current, st = stageRef.current; if (!cv || !st) return; const r = st.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); cv.style.width = `${r.width}px`; cv.style.height = `${r.height}px`; if (G.current) G.current.backdrop = null; };
    fit(); const ro = new ResizeObserver(fit); if (stageRef.current) ro.observe(stageRef.current);
    return () => ro.disconnect();
  }, []);

  function draw(g, cv, now) {
    const ctx = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
    const vw = cv.width / dpr, vh = cv.height / dpr, s = g.world.s;
    const sc = clamp(Math.min(vh / 560, vw / 340), 0.8, 1.7);
    // camera target
    const flying = s.objs.filter((o) => (o.by !== undefined || o.t === 'swarm' || o.t === 'bomb' || o.t === 'candy' || o.t === 'plat2') && !o.rest && o.t !== 'mine').pop();
    let me = g.world.active;
    if (s.phase === 'over') { const alive = s.bugs.filter((b) => b.alive && b.st !== 'gone'); me = alive.find((b) => b.team === s.over?.winner) || alive[0] || null; }
    let tx = me ? me.x : W / 2, ty = me ? me.y - 30 : H / 2;
    const held = g.camHold && now < g.camHold.until ? g.camHold : null;
    if (flying) { tx = flying.x; ty = flying.y; } else if (held) { tx = held.x; ty = held.y; } else if (g.mode === 'idle' || g.mode === 'over') { /* stay */ }
    if (!g.cam.init) { g.cam.x = tx - vw / sc / 2; g.cam.y = ty - vh / sc * (s.phase === 'over' ? 0.2 : 0.5); g.cam.init = true; }
    if (now > g.cam.manualUntil) { g.cam.x += (tx - vw / sc / 2 - g.cam.x) * (flying ? 0.2 : held ? 0.15 : 0.07); g.cam.y += (ty - vh / sc * (s.phase === 'over' || g.menuOpen ? 0.24 : 0.55) - g.cam.y) * (flying ? 0.2 : held ? 0.15 : 0.07); }
    const viewW = vw / sc, viewH = vh / sc;
    g.cam.x = viewW >= W + 200 ? (W - viewW) / 2 : clamp(g.cam.x, -100, W + 100 - viewW);
    g.cam.y = viewH >= H + 140 ? H + 40 - viewH : clamp(g.cam.y, -120, H + 40 - viewH);
    g.view = { x: g.cam.x, y: g.cam.y, s: sc };
    const th = g.art.th;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // sky and scenery (parallax)
    if (!g.backdrop) g.backdrop = paintBackdrop(g.theme, Math.ceil(vw * 1.6), Math.ceil(vh), g.v.seed);
    const px = -((g.cam.x + 100) / (W + 200)) * (g.backdrop.width - vw);
    ctx.drawImage(g.backdrop, px, 0);
    const shake = g.shake > 0.3 ? (g.shake *= 0.88, g.shake) : 0;
    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * (-g.cam.x * sc + (Math.random() - 0.5) * shake), dpr * (-g.cam.y * sc + (Math.random() - 0.5) * shake));
    drawWater(ctx, th, s.water - 10, now, g.cam.x - 20, g.cam.x + viewW + 20, H + 300, false);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(g.art.canvas, 0, 0);
    ctx.imageSmoothingEnabled = true;
    for (const o of s.objs) drawObj(ctx, o, now, s.teams[o.team]);
    const active = me && (s.phase === 'aim' || s.phase === 'retreat') ? me.id : null;
    const w = WEAPON_BY_ID[s.w];
    for (const b of s.bugs) {
      if (b.st === 'gone') continue;
      const isMe = b.id === active;
      const showAim = isMe && s.phase === 'aim' && w && (w.aim || w.charge);
      const a = g.mode === 'live' ? g.aim : s.aimA;
      const power = isMe && s.chg >= 0 ? clamp((s.frame - s.chg) / FPS * 100, 0, 100) : 0;
      drawBug(ctx, { ...b, face: g.mode === 'live' && isMe && g.faceWant ? g.faceWant : b.face }, s.teams[b.team], { t: now, active: isMe && s.phase === 'aim' && s.frame < 150, aim: showAim ? { a, power } : null, weapon: isMe && s.phase === 'aim' ? w?.icon : null });
    }
    if (g.target && g.mode === 'live') { ctx.strokeStyle = '#ff2d2d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(g.target.x, g.target.y, 10 + Math.sin(now / 120) * 2, 0, 6.3); ctx.stroke(); ctx.beginPath(); ctx.moveTo(g.target.x - 16, g.target.y); ctx.lineTo(g.target.x + 16, g.target.y); ctx.moveTo(g.target.x, g.target.y - 16); ctx.lineTo(g.target.x, g.target.y + 16); ctx.stroke(); }
    // particles and effects
    g.parts = g.parts.filter((p) => now - p.t0 < p.life);
    for (const p of g.parts) {
      const k = (now - p.t0) / p.life; p.x += p.vx; p.y += p.vy; p.vy += p.g ?? 0.18;
      if (p.c === 'fire') {
        const c = k < 0.18 ? '255,246,190' : k < 0.45 ? '255,170,40' : k < 0.7 ? '226,72,24' : '70,52,48';
        ctx.fillStyle = `rgba(${c},${k < 0.7 ? 1 : (1 - k) * 2.5})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.sz * (0.55 + k * 0.7), 0, 6.3); ctx.fill();
        if (k < 0.7) { ctx.strokeStyle = 'rgba(18,12,8,.55)'; ctx.lineWidth = 1.5; ctx.stroke(); }
        continue;
      }
      if (p.c === 'smoke') { ctx.fillStyle = `rgba(60,50,50,${0.45 * (1 - k)})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.sz * (1 + k), 0, 6.3); ctx.fill(); }
      else { ctx.fillStyle = p.c; ctx.globalAlpha = 1 - k * 0.6; ctx.fillRect(p.x - p.sz / 2, p.y - p.sz / 2, p.sz, p.sz); ctx.globalAlpha = 1; }
    }
    g.fx = g.fx.filter((f) => now - f.t0 < f.life);
    for (const f of g.fx) {
      const k = (now - f.t0) / f.life;
      if (f.k === 'flash') { const gr = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 1.3); gr.addColorStop(0, `rgba(255,255,230,${1 - k})`); gr.addColorStop(0.4, `rgba(255,190,60,${0.9 * (1 - k)})`); gr.addColorStop(1, 'rgba(255,90,20,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 1.3, 0, 6.3); ctx.fill(); }
      else if (f.k === 'ring') { ctx.strokeStyle = `rgba(255,240,200,${1 - k})`; ctx.lineWidth = 3 * (1 - k) + 1; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.6 + k * 0.9), 0, 6.3); ctx.stroke(); }
      else if (f.k === 'tracer') { ctx.strokeStyle = `rgba(255,255,180,${1 - k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(f.x0, f.y0); ctx.lineTo(f.x, f.y); ctx.stroke(); }
      else if (f.k === 'num' || f.k === 'word') {
        const y = f.y - k * 26, big = f.k === 'word' && !f.small;
        ctx.font = big ? `400 ${f.gold ? 30 : 22}px Anton, Impact, sans-serif` : '800 13px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.globalAlpha = k > 0.75 ? (1 - k) * 4 : 1; ctx.lineWidth = big ? 5 : 3; ctx.strokeStyle = '#120c08'; ctx.strokeText(f.text, f.x, y);
        ctx.fillStyle = f.gold ? '#ffd23d' : f.color || (big ? '#fff3c0' : '#fff'); ctx.fillText(f.text, f.x, y); ctx.globalAlpha = 1;
      }
    }
    // speech bubbles
    for (const [id, bub] of g.bubbles) {
      if (now > bub.until) { g.bubbles.delete(id); continue; }
      const b = s.bugs.find((x) => x.id === id); if (!b || b.st === 'gone') continue;
      ctx.font = '700 11px Inter, system-ui, sans-serif'; const tw = ctx.measureText(bub.text).width + 14, bx = b.x - tw / 2, by = b.y - 82;
      ctx.fillStyle = '#fffdf6'; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 2; roundRect(ctx, bx, by, tw, 20, 8); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(b.x - 4, by + 20); ctx.lineTo(b.x, by + 27); ctx.lineTo(b.x + 4, by + 20); ctx.fillStyle = '#fffdf6'; ctx.fill(); ctx.stroke(); ctx.fillRect(b.x - 4, by + 17, 8, 4);
      ctx.fillStyle = '#120c08'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(bub.text, b.x, by + 10);
    }
    drawWater(ctx, th, s.water, now, g.cam.x - 20, g.cam.x + viewW + 20, H + 300, true);
  }

  function hudOf(g) {
    const s = g.world.s, v = g.v, me = g.world.active, now = performance.now();
    const team = s.teams[s.team];
    const live = g.mode === 'live';
    const secs = s.phase === 'aim' || s.phase === 'retreat' ? Math.ceil(s.timer / FPS) : null;
    const rep = g.mode === 'replay' ? g.reps[g.rep] : null;
    return {
      mode: g.mode, phase: s.phase, secs, retreat: s.phase === 'retreat', wind: s.wind, turn: s.turn, sd: s.sd,
      team: team ? { name: team.name, color: team.color } : null, bug: me?.name,
      teams: s.teams.map((t, i) => ({ name: t.name, color: t.color, hp: s.bugs.filter((b) => b.team === i && b.alive).reduce((a, b) => a + Math.max(0, b.hp), 0), alive: s.bugs.filter((b) => b.team === i && b.alive).length })),
      ammo: team?.ammo || {}, w: s.w, mine: v.me, myTeam: v.me >= 0 ? s.teams[v.me] : null,
      roped: me?.st === 'rope', roach: s.objs.some((o) => o.t === 'roach' && o.team === s.team), shotsLeft: s.shotsLeft,
      charging: s.chg >= 0, banner: g.banner && now < g.banner.until ? g.banner : null,
      rep: rep ? { n: g.rep + 1, of: g.reps.length, timeout: rep.timeout } : null, speed: g.speed,
      deadline: v.deadline, waitingOn: v.seats?.[s.team]?.name, result: v.result || (s.over ? { winner: s.over.winner } : null), target: !!g.target,
      live, hasTarget: !!g.target,
    };
  }

  // ---------------------------------------------------------------- HUD
  const H2 = hud;
  const w = WEAPON_BY_ID[weapon];
  const ammoOf = (id) => { const n = H2.ammo?.[id]; return n === undefined || n < 0 ? '∞' : n; };
  const canAct = H2.mode === 'live' && H2.phase === 'aim';
  const winner = H2.result ? H2.teams?.[H2.result.winner] : null;
  const iWon = H2.result && H2.result.winner === H2.mine;
  const left = H2.deadline ? Math.max(0, H2.deadline - Date.now()) : 0;
  const hrs = left > 3600e3 ? `${Math.floor(left / 3600e3)}h left` : left > 60e3 ? `${Math.floor(left / 60e3)}m left` : '';

  return (
    <div className="bx-game" data-mode={H2.mode} data-test="bichos-game">
      <div className="bx-stage" ref={stageRef}>
        <canvas ref={canvasRef} className="bx-canvas" data-test="bichos-canvas" />
        <div className="bx-top">
          <div className={`bx-timer ${H2.retreat ? 'retreat' : ''} ${H2.secs !== null && H2.secs <= 5 && !H2.retreat ? 'low' : ''}`} style={{ '--tc': H2.team?.color || '#fff', visibility: H2.phase === 'over' ? 'hidden' : undefined }}>
            {H2.secs !== null ? H2.secs : '··'}
          </div>
          <div className="bx-wind" title={`Wind ${H2.wind}`} aria-label={`Wind ${H2.wind > 0 ? 'right' : H2.wind < 0 ? 'left' : 'calm'}`}>
            <div className="bx-wind-bar">
              <i className="l" style={{ width: `${H2.wind < 0 ? -H2.wind * 10 : 0}%` }} />
              <i className="r" style={{ width: `${H2.wind > 0 ? H2.wind * 10 : 0}%` }} />
            </div>
            <span>VIENTO</span>
          </div>
          <div className="bx-tools">
            <button type="button" className="bx-ico" onClick={() => { sfx.setMuted(!mute); setMuteS(!mute); }} aria-label={mute ? 'Sound on' : 'Sound off'}>{mute ? '🔇' : '🔊'}</button>
            <button type="button" className="bx-ico" onClick={onExit} aria-label="Leave the match" data-test="bichos-exit">✕</button>
          </div>
        </div>
        {H2.banner && <div className="bx-banner" style={{ '--tc': H2.banner.color }}><b>{H2.banner.text}</b>{H2.banner.sub && <span>{H2.banner.sub}</span>}</div>}
        {H2.sd && <div className="bx-sd">MUERTE SÚBITA</div>}
        {toast && <div className="bx-toast">{toast}</div>}
        {err && <button type="button" className="bx-toast err" onClick={() => setErr('')}>{err}</button>}
        {menu && canAct && (
          <div className="bx-menu" role="dialog" aria-label="Weapons" data-test="bichos-menu">
            <div className="bx-menu-head"><b>Armas</b><button type="button" className="bx-ico" onClick={() => setMenu(false)} aria-label="Close">✕</button></div>
            <div className="bx-grid">
              {WEAPONS.map((x) => {
                const n = ammoOf(x.id), off = n === 0 || (H2.shotsLeft && x.id !== 'escopeta');
                return (
                  <button key={x.id} type="button" className={`bx-wpn ${weapon === x.id ? 'on' : ''}`} disabled={off} onClick={() => pickWeapon(x.id)} data-test={`wpn-${x.id}`}>
                    <span className="bx-wi">{x.icon}</span><span className="bx-wn">{x.name}</span><small>{n}</small>
                  </button>
                );
              })}
            </div>
            <p className="bx-menu-line">{w?.line}</p>
          </div>
        )}
        {H2.mode === 'over' && (
          <div className="bx-over" data-test="bichos-over">
            <div className="bx-over-card" style={{ '--tc': winner?.color || '#fff' }}>
              <small>{iWon ? 'VICTORIA' : 'SE ACABÓ'}</small>
              <h2>{winner ? `¡${winner.name} gana!` : 'Nadie gana.'}</h2>
              <p>{iWon ? 'Your bugs are the last ones standing. ¡Campeones!' : winner ? 'Your bichos rest in peace. Mostly in pieces.' : 'Everybody drowned. Classic.'}</p>
              <div className="bx-over-teams">{H2.teams?.map((t, i) => <span key={i} style={{ color: t.color }} className={i === H2.result?.winner ? 'win' : ''}>{t.name} · {t.alive ? `${t.alive} left` : 'out'}</span>)}</div>
              <div className="bx-over-go">
                {onRematch && <button type="button" className="bx-btn primary" onClick={onRematch} data-test="bichos-rematch">Revancha</button>}
                <button type="button" className="bx-btn" onClick={onExit}>Salir</button>
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="bx-teams">{H2.teams?.map((t, i) => <div key={i} className="bx-tb" title={t.name}><span style={{ color: t.color }}>{t.name}</span><i style={{ width: `${Math.min(100, t.hp / 4)}%`, background: t.color }} /></div>)}</div>
      {H2.mode === 'live' ? (
        <div className="bx-pad" data-test="bichos-pad">
          <div className="bx-move">
            <button type="button" className="bx-k" onPointerDown={() => push({ k: 'jp' })} aria-label="Jump">⤴<small>Salto</small></button>
            <button type="button" className="bx-k" onPointerDown={() => push({ k: 'bf' })} aria-label="Backflip">↺<small>Mortal</small></button>
            <button type="button" className="bx-k big" onPointerDown={() => push({ k: 'mv', d: -1 })} onPointerUp={() => push({ k: 'mv', d: 0 })} onPointerLeave={() => push({ k: 'mv', d: 0 })} onPointerCancel={() => push({ k: 'mv', d: 0 })} aria-label="Walk left">◀</button>
            <button type="button" className="bx-k big" onPointerDown={() => push({ k: 'mv', d: 1 })} onPointerUp={() => push({ k: 'mv', d: 0 })} onPointerLeave={() => push({ k: 'mv', d: 0 })} onPointerCancel={() => push({ k: 'mv', d: 0 })} aria-label="Walk right">▶</button>
          </div>
          <div className="bx-mid">
            <button type="button" className="bx-weapon" onClick={() => setMenu((x) => !x)} disabled={!canAct} data-test="bichos-weapon"><span>{w?.icon}</span><b>{w?.name}</b><small>{ammoOf(weapon)}</small></button>
            {w?.fuse ? <div className="bx-fuse" role="group" aria-label="Fuse">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className={fuse === n ? 'on' : ''} onClick={() => setFuse(n)}>{n}s</button>)}</div>
              : (H2.roped || H2.roach) ? <button type="button" className="bx-ya" onPointerDown={() => push({ k: 'act' })}>¡YA!</button>
              : <p className="bx-hint">{H2.retreat ? '¡Corre! Run for it.' : w?.target ? (H2.hasTarget ? 'Target set. Fire!' : 'Tap the map') : w?.aim ? 'Drag to aim' : w?.line}</p>}
          </div>
          <div className="bx-shoot">
            <div className="bx-aimk">
              <button type="button" className="bx-k" onPointerDown={() => holdAim(1)} onPointerUp={() => holdAim(0)} onPointerLeave={() => holdAim(0)} aria-label="Aim up">▲</button>
              <button type="button" className="bx-k" onPointerDown={() => holdAim(-1)} onPointerUp={() => holdAim(0)} onPointerLeave={() => holdAim(0)} aria-label="Aim down">▼</button>
            </div>
            <button type="button" className={`bx-fire ${H2.charging ? 'charging' : ''}`} disabled={!canAct} onPointerDown={fireDown} onPointerUp={fireUp} onPointerLeave={() => { if (G.current?.charging) fireUp(); }} data-test="bichos-fire">
              {(H2.roped || H2.roach) && !canAct ? '¡YA!' : 'FUEGO'}
            </button>
          </div>
        </div>
      ) : (
        <div className="bx-watch" data-test="bichos-watch">
          {H2.mode === 'replay' && H2.rep ? <>
            <span className="bx-dot" style={{ background: H2.team?.color }} />
            <span className="bx-w-txt"><b>Replay {H2.rep.n}/{H2.rep.of}</b> · {H2.team?.name}{H2.rep.timeout ? ' (ran out of time)' : ''}</span>
            <button type="button" className="bx-btn small" onClick={() => { const g = G.current; g.speed = g.speed === 1 ? 4 : 1; }}>{H2.speed === 1 ? '⏩ ×4' : '▶ ×1'}</button>
            <button type="button" className="bx-btn small" onClick={() => { const g = G.current; hardReset(g); finishReplays(); }} data-test="bichos-skip">Skip ⏭</button>
          </> : H2.mode === 'sending' ? <span className="bx-w-txt">Sending your go…</span>
            : H2.mode === 'idle' ? <>
              <span className="bx-dot" style={{ background: H2.team?.color }} />
              <span className="bx-w-txt"><b>{H2.waitingOn}'s go</b>{hrs ? ` · ${hrs}` : ''}</span>
              <span className="bx-w-sub">You'll get a replay when it's done.</span>
            </> : H2.mode === 'over' ? <span className="bx-w-txt">Match over.</span> : <span className="bx-w-txt">Loading the islands…</span>}
        </div>
      )}
    </div>
  );
}
