// The Bichos match screen: one canvas, a thin HUD, and touch controls that fit a phone with no scrolling.
// Live: your go runs in the same deterministic sim the server uses; when it ends, the inputs go to the server,
// which re-runs them and returns the next state (and any CPU goes, which play here as replays).
// Watching: every go since your last one replays from its saved start, then the board matches the server's.
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { api } from '../api.js';
import { navigate } from '../App.jsx';
import { refreshTurns } from '../turns/useTurns.js';
import { build, W, H } from '../../../server/bichos/terrain.js';
import { World, clone, digest, FPS, CHARGE_F, TURN_F, RETREAT_F } from '../../../server/bichos/sim.js';
import { WEAPONS, WEAPON_BY_ID } from '../../../server/bichos/weapons.js';
import { TerrainArt, paintBackdrop, drawBackdrop, drawBugBody, drawTags, layoutTags, drawActiveArrow, drawAim, drawSilk, drawObj, drawWater, roundRect, drawTeamGlow } from './render.js';
import { LINES, WORDS, pick } from './lines.js';
import * as sfx from './sfx.js';
import { STEPS, TOTAL, currentStep, stepNo, loadFlags, saveFlags } from './tutorial.js';
import { replaySteps, replayBusy, REPLAY_PAUSE, REPLAY_BANNER_MS } from './replayPace.js';
import { holdPress, holdRelease, holdAbort, holdTick, holdPower, longPressMenu, shotMark, afterShot, retryDue } from './fireHold.js';
import { buzz } from './haptics.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const chargePct = (s) => (s.chg >= 0 ? clamp((s.frame - s.chg) / CHARGE_F * 100, 0, 100) : 0);
const SPEED = { bugzooka: 11.5, granada: 10, pinata: 10, platano: 10, santa: 9 };
const FX_WORD = { chancla: '¡LA CHANCLA!', cucaracha: '♪ La cucaracha ♪', santa: null, mosquitos: '¡Bzzzz!', agujero: '¡Puf!' };

const TRAIL = { shell: 1, gren: 1, pinata: 1, candy: 1, platano: 1, plat2: 1, santa: 1, bomb: 1 }; // what leaves a smoke trail
const money = (n) => `$${Number(n).toLocaleString('en-US')}`;
const isVsCpuView = (v) => Boolean(v && v.mode !== 'tutorial' && v.me >= 0 && (v.vsCpu ?? (v.mode === 'cpu' || (v.seats?.some((x) => x?.bot) && v.seats.filter((x) => x && !x.bot && !x.left).length <= 1))));

export default function Game({ view: view0, onExit, onRematch }) {
  const canvasRef = useRef(null), stageRef = useRef(null);
  const isTut = view0.mode === 'tutorial';      // the guided first match: coach marks, no clock while you read, a reward at the end
  const [skipAsk, setSkipAsk] = useState(false);
  const [quitAsk, setQuitAsk] = useState(false);
  const [quitting, setQuitting] = useState(false);
  const G = useRef(null);
  // pixel density: the screen's own (up to 3×) so nothing is upscaled by the browser; drops to 2× if a phone can't keep up
  const dprCap = useRef(3), fitRef = useRef(null), slow = useRef({ ema: 16, n: 0 });
  const dprNow = () => Math.min(dprCap.current, window.devicePixelRatio || 1);
  // e2e/screenshot hook: with localStorage 'bichos.debug' set, window.__bx points at the live game (read-only use).
  useEffect(() => { try { if (localStorage.getItem('bichos.debug')) window.__bx = G; } catch { /* private mode */ } }, []);
  // a match is full screen on phones: the site's top bar steps aside (⋯ has the way back)
  useEffect(() => { const el = document.documentElement; el.classList.add('bx-match'); return () => el.classList.remove('bx-match'); }, []);
  const [hud, setHud] = useState({ mode: 'loading' });
  const [menu, setMenu] = useState(false);
  useEffect(() => { if (G.current) G.current.menuOpen = menu; }, [menu]);
  useEffect(() => { if (menu && isTut) tutFlag('menu'); }, [menu]); // eslint-disable-line react-hooks/exhaustive-deps
  const [fuse, setFuse] = useState(3);
  const [weapon, setWeapon] = useState('bugzooka');
  const [toast, setToast] = useState('');
  const [mute, setMuteS] = useState(sfx.muted());
  const [err, setErr] = useState('');
  const [more, setMore] = useState(false);
  const [coach, setCoach] = useState(false);
  const fireRef = useRef(null);
  // the first live go on this device opens a short how-to; the clock waits while it's up
  const openCoach = () => { cancelCharge(); setMenu(false); setCoach(true); if (G.current) G.current.paused = true; };
  const closeCoach = () => { setCoach(false); try { localStorage.setItem('bichos.coach', '1'); } catch { /* private mode */ } if (G.current) G.current.paused = false; };
  const fuseRef = useRef(3); fuseRef.current = fuse;
  const weaponRef = useRef('bugzooka'); weaponRef.current = weapon;
  /** Tutorial: remember that the player did something. Flags only ever turn on, and survive a reload of the same go. */
  function tutFlag(k) { const g = G.current; if (!isTut || !g?.tut || g.tut.flags[k]) return; g.tut.flags[k] = true; saveFlags(g.v.code, g.tut.go, g.tut.flags); }
  function tutSkip() { cancelCharge(); setSkipAsk(true); if (G.current) G.current.paused = true; }
  function tutKeep() { setSkipAsk(false); if (G.current) G.current.paused = false; }
  async function tutLeave(forfeit) {
    try {
      if (forfeit) await api('POST', '/bichos/tutorial/skip');
      else await api('POST', `/bichos/tables/${(G.current?.v || view0).code}/leave`);
    } catch { /* try the exit anyway */ }
    refreshTurns();
    onExit();
  }
  async function tutReplay() { try { const x = await api('POST', '/bichos/tutorial'); navigate(`/bichos/${x.code}`); } catch (e) { setErr(e.message); } }
  function askQuit() { cancelCharge(); setMore(false); setMenu(false); setCoach(false); setQuitAsk(true); if (G.current) G.current.paused = true; }
  function quitKeep() { if (quitting) return; setQuitAsk(false); if (G.current) G.current.paused = false; }
  async function quitConfirm() {
    if (quitting) return;
    const code = (G.current?.v || view0).code;
    setQuitting(true); setErr('');
    if (G.current) { G.current.paused = true; G.current.quitting = true; }
    try {
      await api('POST', `/bichos/tables/${code}/leave`);
    } catch (e) {
      if (e?.status !== 404) {
        setQuitting(false); setQuitAsk(false);
        if (G.current) { G.current.quitting = false; G.current.paused = false; }
        setErr(e.message || 'Could not end match.');
        return;
      }
    }
    refreshTurns();
    onExit();
  }
  useEffect(() => {
    if (!more && !quitAsk) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (quitAsk) quitKeep();
      else setMore(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [more, quitAsk, quitting]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- setup
  // floating words and damage numbers: each new one climbs above any it would sit on, so none overlap
  const placeText = (g, f) => {
    const big = f.k === 'word' && !f.small, h = big ? (f.gold ? 32 : 26) : 16, wd = f.text.length * (big ? 12.5 : 8) + 8;
    const yNow = (o) => o.y - Math.min(1, (f.t0 - o.t0) / o.life) * 26;
    for (let guard = 0; guard < 8; guard++) {
      const hit = g.fx.find((o) => (o.k === 'num' || o.k === 'word') && f.t0 - o.t0 < o.life && Math.abs(o.x - f.x) < (o.w + wd) / 2 && Math.abs(yNow(o) - f.y) < (o.h + h) / 2);
      if (!hit) break;
      f.y = yNow(hit) - (hit.h + h) / 2 - 2;
    }
    f.w = wd; f.h = h; g.fx.push(f);
  };
  const say = (g, id, list, chance = 1, delay = 0) => { if (Math.random() < chance) g.bubbles.set(id, { text: pick(list), from: performance.now() + delay, until: performance.now() + delay + 2200 }); };
  const onEvent = useCallback((e) => {
    const g = G.current; if (!g) return;
    const now = performance.now(), s = g.world?.s;
    const bug = (id) => s?.bugs.find((b) => b.id === id);
    switch (e.k) {
      case 'boom': {
        g.art.crater(Math.round(e.x), Math.round(e.y), Math.round(e.r));
        g.fx.push({ k: 'flash', x: e.x, y: e.y, r: e.r, t0: now, life: 260 }, { k: 'ring', x: e.x, y: e.y, r: e.r, t0: now, life: 420 });
        const [sr, sg, sb] = g.art.th.soil;
        for (let i = 0; i < 14 + e.r / 3; i++) { const a = Math.random() * 6.28, v = 1 + Math.random() * e.r / 9; g.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, life: 700 + Math.random() * 600, t0: now, c: (() => { const d = Math.random() * 50 - 15; return `rgb(${sr + d | 0},${sg + d * 0.8 | 0},${sb + d * 0.6 | 0})`; })(), sz: 1.5 + Math.random() * 3 }); }
        for (let i = 0; i < 8 + e.r / 5; i++) { const a = Math.random() * 6.28, v = 2.5 + Math.random() * (2 + e.r / 12); g.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5, life: 260 + Math.random() * 260, t0: now, c: 'spark', sz: 1 + Math.random() * 0.8, g: 0.1 }); }
        for (let i = 0; i < 8; i++) g.parts.push({ x: e.x + (Math.random() - 0.5) * e.r, y: e.y + (Math.random() - 0.5) * e.r * 0.6, vx: (Math.random() - 0.5) * 0.6, vy: -0.4 - Math.random() * 0.6, life: 1400, t0: now, c: 'smoke', sz: 6 + Math.random() * e.r / 4, g: 0 });
        // cartoon fireball: puffs that bloom yellow, burn orange, cool to soot and drift up
        for (let i = 0; i < 6 + e.r / 6; i++) { const a = Math.random() * 6.28, d = Math.random() * e.r * 0.55; g.parts.push({ x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d * 0.8, vx: Math.cos(a) * 0.5, vy: -0.3 - Math.random() * 0.5, life: 450 + Math.random() * 450, t0: now, c: 'fire', sz: e.r * (0.22 + Math.random() * 0.22), g: -0.012 }); }
        if (e.r >= 30 && Math.random() < 0.8) placeText(g, { k: 'word', x: e.x, y: e.y, text: pick(WORDS), t0: now, life: 900 }); // dead centre, on top of the fire: clear of every tag
        if (g.mode === 'live' && isTut && !g.myBoom) g.myBoom = { x: e.x, y: e.y };
        g.shake = Math.min(14, e.r / 5); g.camHold = { x: e.x, y: e.y, until: now + 1100 }; sfx.boom(e.r); break;
      }
      case 'dmg': { // the hit rides beside the bug's own HP tag; more hits on the same bug add up
        const b = bug(e.id), was = b && g.fx.find((f) => f.k === 'hit' && f.id === b.id && now - f.t0 < f.life);
        if (was) { was.n += e.n; was.t0 = now; }
        else if (b) g.fx.push({ k: 'hit', id: b.id, n: e.n, x: b.x, y: b.y, t0: now, life: 1500 });
        else placeText(g, { k: 'num', x: e.x, y: e.y - 54, text: `-${e.n}`, t0: now, life: 1400 });
        if (b) say(g, b.id, LINES.hurt, 0.45, 700); break; }
      case 'die': say(g, e.id, LINES.die); break;
      case 'drown': say(g, e.id, LINES.drown); for (let i = 0; i < 12; i++) g.parts.push({ x: e.x, y: s.water, vx: (Math.random() - 0.5) * 3, vy: -2 - Math.random() * 3, life: 700, t0: now, c: g.art.th.waveHi, sz: 2 + Math.random() * 2 }); g.fx.push({ k: 'ripple', x: e.x, y: s.water, r: 24, t0: now, life: 620 }); sfx.splash(); break;
      case 'splash': for (let i = 0; i < 8; i++) g.parts.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 2.4, vy: -1.5 - Math.random() * 2.5, life: 600, t0: now, c: g.art.th.waveHi, sz: 2 }); g.fx.push({ k: 'ripple', x: e.x, y: s.water, r: 15, t0: now, life: 620 }); sfx.splash(); break;
      case 'fire': {
        const b = bug(e.id); if (b) say(g, b.id, LINES.fire, 0.35);
        if (g.mode === 'live') tutFlag('fired');
        if (FX_WORD[e.w]) placeText(g, { k: 'word', x: e.x, y: e.y - 70, text: FX_WORD[e.w], t0: now, life: 1100 });
        const rad = (e.a || 0) * Math.PI / 180, dx = Math.cos(rad) * (e.face || 1), dy = -Math.sin(rad);
        if (e.w === 'bugzooka') {
          for (let i = 0; i < 5; i++) g.parts.push({ x: e.x - dx * 9, y: e.y - dy * 9, vx: -dx * (1.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.8, vy: -dy * (1.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.8, life: 360 + Math.random() * 220, t0: now, c: i < 2 ? 'spark' : 'smoke', sz: i < 2 ? 1.3 : 4 + Math.random() * 2, g: i < 2 ? 0.05 : -0.01 });
        } else if (e.w === 'escopeta') {
          for (let i = 0; i < 4; i++) g.parts.push({ x: e.x + dx * 13, y: e.y + dy * 13, vx: dx * (1.2 + Math.random()) + (Math.random() - 0.5) * 0.6, vy: dy * (1.2 + Math.random()) + (Math.random() - 0.5) * 0.6, life: 280 + Math.random() * 140, t0: now, c: 'smoke', sz: 3 + Math.random() * 2, g: -0.01 });
          g.parts.push({ x: e.x, y: e.y - 2, vx: -(e.face || 1) * (1.1 + Math.random() * 0.7), vy: -2.2, life: 550, t0: now, c: '#d8342a', sz: 2.6, g: 0.16 });
        }
        sfx.whoosh(); break;
      }
      case 'bounce': {
        const [sr, sg, sb] = g.art.th.soil;
        for (let i = 0; i < 4; i++) g.parts.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 1.8, vy: -0.8 - Math.random() * 1.4, life: 280 + Math.random() * 180, t0: now, c: `rgb(${sr + 20},${sg + 16},${sb + 10})`, sz: 1.6 + Math.random() * 1.2 });
        sfx.bounce(e.t); break;
      }
      case 'land': {
        const b = bug(e.id);
        if (b) {
          const [sr, sg, sb] = g.art.th.soil;
          for (let i = 0; i < 4; i++) g.parts.push({ x: b.x + (Math.random() - 0.5) * 8, y: b.y + 6, vx: (Math.random() - 0.5) * 1.4, vy: -0.5 - Math.random() * 0.9, life: 260 + Math.random() * 160, t0: now, c: `rgb(${sr + 24},${sg + 18},${sb + 12})`, sz: 1.8 });
        }
        break;
      }
      case 'drop': sfx.blip(240, 0.12, 'sawtooth', 0.05); break;
      case 'swat': { const b = bug(e.id); if (b) g.fx.push({ k: 'swat', x: b.x, y: b.y, face: e.face || b.face, a: s.aimA || 0, t0: now, life: 320 }); sfx.blip(180, 0.12, 'sawtooth', 0.12); break; }
      case 'aleluya': placeText(g, { k: 'word', x: e.x, y: e.y - 60, text: '¡ALELUYA!', t0: now, life: 1500, gold: true }); sfx.aleluya(); break;
      case 'pick': { const b = bug(e.id); if (b) say(g, b.id, LINES.crate); placeText(g, { k: 'word', x: e.x, y: e.y - 30, text: e.what === 'hp' ? '+25' : `${WEAPON_BY_ID[e.what]?.icon || ''} ${WEAPON_BY_ID[e.what]?.name || ''}`, t0: now, life: 1400, small: true }); sfx.blip(880, 0.15, 'triangle'); break; }
      case 'turn': { const b = bug(e.bug), tm = s.teams[e.team]; g.banner = { text: `${tm.name}`, sub: b ? b.name : '', color: tm.color, until: now + (g.mode === 'replay' ? REPLAY_BANNER_MS : 1800) }; if (b) say(g, b.id, LINES.turn, 0.7); g.cam.manualUntil = 0; break; }
      case 'sd': g.banner = { text: 'MUERTE SÚBITA', sub: 'El agua sube', color: '#ff4b4b', until: now + 2600 }; break;
      case 'jump': sfx.blip(660, 0.06); if (g.mode === 'live' && e.id === g.world.s.bug) tutFlag('jumped'); break;
      case 'rope': for (let i = 0; i < 10; i++) g.parts.push({ x: e.ax, y: e.ay, vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, life: 380, t0: now, c: '#ffffff', sz: 1.6, g: 0 }); sfx.blip(990, 0.05, 'triangle'); break;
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
    const lastByBug = g?.lastByBug ? new Map(g.lastByBug) : new Map();
    let lastShot = g?.lastShot || 0;
    if (v.me >= 0) {
      for (const r of v.turns || []) {
        const tm = r.team ?? r.start?.team;
        if (tm !== v.me) continue;
        for (const ev of r.events || []) {
          if (ev.k === 'fire' && WEAPON_BY_ID[ev.w]?.charge && ev.p > 0) {
            lastShot = ev.p;
            if (r.start?.bug) lastByBug.set(r.start.bug, ev.p);
          }
        }
      }
      if (v.myTurn && v.pending?.length) {
        for (const ev of v.pending) {
          if (ev.k === 'fire' && WEAPON_BY_ID[ev.w]?.charge && ev.p > 0) {
            lastShot = ev.p;
            if (v.state?.bug) lastByBug.set(v.state.bug, ev.p);
          }
        }
      }
    }
    const ng = {
      ...(g || {}), v, m, art, reps, rep: 0, carveBase: reps.length ? reps[0].carveFrom : v.carves.length,
      world: null, log: [], queue: [], pause: 0, speed: g?.speed || 1,
      fx: g?.fx || [], parts: g?.parts || [], bubbles: g?.bubbles || new Map(), cam: g?.cam || { x: 0, y: 0, manualUntil: 0, init: false }, banner: g?.banner || null,
      backdrop: g?.backdrop && g.theme === v.settings.theme ? g.backdrop : null, theme: v.settings.theme, shake: 0,
      aim: g?.aim ?? 30, aimDirty: false, aimSentAt: -99, charging: false, cancelAim: false, target: null, sent: false, mode: 'replay',
      lastByBug, lastShot, camPeek: null, peekIdx: g?.peekIdx || 0,
    };
    G.current = ng;
    ng.world = new World(m, clone(start), { onEvent });
    if (reps.length) { ng.mode = 'replay'; ng.pause = REPLAY_PAUSE; }
    else enterSteady(ng);
  }, [onEvent]);

  function enterSteady(g) {
    const v = g.v;
    g.charging = false; g.armed = false; g.cancelAim = false; g.retry = null; g.holdF = 0; sfx.chargeStop();
    if (digest(g.world.s) !== digest(v.state) || g.carveBase + g.world.carves.length !== v.carves.length) hardReset(g); // belt and braces: the server's board wins
    if (v.status === 'over' || g.world.s.phase === 'over') { g.mode = 'over'; return; }
    if (v.myTurn) {
      if (g.mode !== 'live') buzz('turn');
      g.mode = 'live'; g.log = []; g.clockBuzz = 0;
      const me = g.world.active; g.aim = g.world.s.aimA ?? 30;
      { const tm = g.world.s.teams[g.world.s.team]; g.banner = { text: tm.name, sub: me ? me.name : '', color: tm.color, until: performance.now() + 1800 }; }
      if (v.pending?.length) { // a reload mid-go: pick it up exactly where it was
        const last = v.pending[v.pending.length - 1].f;
        g.world.runTurn(v.pending, { until: last + 1 }); g.log = v.pending.slice(); g.sent = true;
      }
      setWeapon(g.world.s.w || 'bugzooka');
      if (isTut) {
        const go = Math.ceil(g.world.s.turn / 2), flags = loadFlags(v.code, go); // you are always the odd goes: 1, 3, 5…
        let tip = null; // where my last shot landed, against the CPU bug, as a nudge
        const foe = g.world.s.bugs.find((b) => b.alive && b.st !== 'gone' && b.team !== g.world.s.team);
        if (g.myBoom && foe && me) { const dir = foe.x >= me.x ? 1 : -1, d = (g.myBoom.x - foe.x) * dir; tip = d < -28 ? 'Your last shot landed short. Hold FUEGO longer, or aim higher.' : d > 28 ? 'Your last shot flew past. Let go of FUEGO sooner, or aim lower.' : 'So close. Nudge your aim a touch.'; }
        g.myBoom = null;
        g.tut = { go, flags: v.pending?.length ? { ...flags, fired: true } : flags, x0: me?.x ?? 0, aim0: g.aim, rx: null, saved: JSON.stringify(flags), tip };
        if (go > 1) g.cam.manualUntil = 0;
      }
      let seen = true; try { seen = !!localStorage.getItem('bichos.coach'); } catch { /* private mode */ }
      if (!seen && !isTut) { g.paused = true; setCoach(true); }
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
    const g = G.current; if (!g || g.mode !== 'live' || g.quitting) return;
    g.mode = 'sending';
    const n = g.v.state.turn;
    try {
      const v = await api('POST', `/bichos/tables/${g.v.code}/turn`, { n, events: g.log });
      g.world.beginTurn(); // as the server did
      load(v, { keep: true });
      refreshTurns();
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
  const push = (e) => {
    const g = G.current; if (g?.mode !== 'live') return;
    if (e.k === 'mv' || e.k === 'jp' || e.k === 'bf') { g.cam.manualUntil = 0; g.camPeek = null; }
    g.queue.push(e);
  };
  /** The meter goes back to empty: tell the sim, play the little cancel blip and buzz. */
  const chargeOff = (g) => {
    if (g.world?.s?.chg >= 0) push({ k: 'chg', off: 1 });
    sfx.chargeStop(true); buzz('cancel');
    setHud(hudOf(g));
  };
  /** The player cancelled on purpose (Esc, right-click, a menu). Never called for a browser gesture. */
  const cancelCharge = () => {
    const g = G.current; if (!g || g.mode !== 'live') return;
    const wasChg = g.charging || g.world?.s?.chg >= 0;
    if (!holdAbort(g) && !wasChg) return;
    if (wasChg) chargeOff(g); else setHud(hudOf(g));
  };
  const fireNow = () => {
    const g = G.current; if (!g || g.mode !== 'live') return;
    const s = g.world.s, me = g.world.active, w = WEAPON_BY_ID[weaponRef.current];
    if (!me || s.phase !== 'aim') return;
    if (w.target && !g.target) { flash('Tap the map to pick a spot.'); return; }
    sfx.chargeStop();
    const p = w.charge ? clamp(Math.round(s.chg >= 0 ? chargePct(s) : (holdPower(g) || 100)), 5, 100) : 100;
    const e = { k: 'fire', w: w.id, a: g.aim, face: me.face, p, fu: fuseRef.current };
    if (w.target) { e.tx = Math.round(g.target.x); e.ty = Math.round(g.target.y); if (w.id === 'mosquitos') e.face = g.target.x >= me.x ? 1 : -1; }
    if (w.charge) { g.lastShot = p; g.lastByBug.set(me.id, p); }
    g.charging = false; g.armed = false; g.cancelAim = false; g.cam.manualUntil = 0; g.camPeek = null;
    g.queue.push(e); g.target = null; g.wantProgress = true; g.holdQ = 0;
    buzz('fire');
  };
  const flash = (t) => { setToast(t); clearTimeout(flash.id); flash.id = setTimeout(() => setToast(''), 1800); };
  const pickWeapon = (id) => { cancelCharge(); buzz('step'); if (id === 'granada') tutFlag('picked'); setWeapon(id); setMenu(false); push({ k: 'w', w: id }); const g = G.current; if (g) g.target = null; if (WEAPON_BY_ID[id].target) flash('Drag to pan · tap the map to pick a spot.'); };
  // FUEGO: see fireHold.js. A press arms it; the release fires (or cancels if the finger slid off); a held charge
  // auto-launches at full power or just before the buzzer. Browser gestures (long-press menu, pointercancel) never cancel.
  const fireDown = (by = 'touch') => {
    const g = G.current; if (!g || g.mode !== 'live') return;
    const s0 = g.world.s;
    g.armed = false;
    if (g.world.active?.st === 'rope' || s0.objs.some((o) => o.t === 'roach' && o.team === s0.team)) { push({ k: 'act' }); buzz('press'); return; } // SOLTAR / ¡YA!
    if (s0.phase !== 'aim') return;
    const w = WEAPON_BY_ID[weaponRef.current];
    // only a press that began as a fire can fire on release (a SOLTAR tap must not re-shoot the silk)
    if (holdPress(g, w.charge, by)) { g.holdQ = 0; push({ k: 'chg' }); sfx.chargeStart(CHARGE_F / FPS); }
    buzz('press');
  };
  const fireUp = () => {
    const g = G.current; if (!g || g.mode !== 'live') return;
    const r = holdRelease(g);
    if (r === 'fire') fireNow(); else if (r === 'cancel') chargeOff(g);
  };
  // the release can arrive anywhere once the browser has taken the touch away from the button: listen on the window too
  const holdEnd = useRef(null), touchId = useRef(undefined);
  const watchRelease = (pointerId) => {
    holdEnd.current?.();
    const up = (ev) => { if (ev.pointerId !== undefined && ev.pointerId !== pointerId) return; done(); fireUp(); };
    const tEnd = (ev) => { const t = touchId.current; if (t !== undefined && ![...(ev.changedTouches || [])].some((x) => x.identifier === t)) return; done(); fireUp(); };
    const done = () => { window.removeEventListener('pointerup', up, true); window.removeEventListener('touchend', tEnd, true); holdEnd.current = null; };
    window.addEventListener('pointerup', up, true); window.addEventListener('touchend', tEnd, true);
    holdEnd.current = done;
  };
  useEffect(() => () => holdEnd.current?.(), []);
  const hold = useRef({});
  const holdAim = (d) => { hold.current.aim = d; };

  useEffect(() => {
    const keys = new Set();
    const down = (e) => {
      const g = G.current; if (!g || g.mode !== 'live' || g.paused || e.target?.tagName === 'INPUT') return;
      if (e.code === 'Escape' && g.charging) { cancelCharge(); e.preventDefault(); return; }
      if (keys.has(e.code)) { if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); return; }
      keys.add(e.code);
      if (e.code === 'ArrowLeft') push({ k: 'mv', d: -1 }); else if (e.code === 'ArrowRight') push({ k: 'mv', d: 1 });
      else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') { const d = e.code === 'ArrowUp' ? 1 : -1; if (g.world.active?.st === 'rope') push({ k: 'rl', d: -d }); else holdAim(d); }
      else if (e.code === 'Enter') push({ k: 'jp' }); else if (e.code === 'Backspace') push({ k: 'bf' });
      else if (e.code === 'Space') fireDown('key');
      else if (e.code === 'KeyX') push({ k: 'act' });
      else if (e.code === 'KeyW' || e.code === 'Tab') { cancelCharge(); setMenu((x) => !x); }
      else if (/^Digit[1-5]$/.test(e.code)) setFuse(Number(e.code.slice(5)));
      else return;
      e.preventDefault();
    };
    const up = (e) => {
      keys.delete(e.code);
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') push({ k: 'mv', d: keys.has('ArrowLeft') ? -1 : keys.has('ArrowRight') ? 1 : 0 });
      else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') { holdAim(0); push({ k: 'rl', d: 0 }); }
      else if (e.code === 'Space') fireUp();
    };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); sfx.chargeStop(); };
  }, []);

  // canvas pointer: aim by dragging (your go), pick a target, or pan the camera (two fingers, right/middle/Shift-drag, wheel)
  useEffect(() => {
    const cv = canvasRef.current; if (!cv) return;
    let drag = null;
    const ptrs = new Map();
    const world = (ev) => { const g = G.current, r = cv.getBoundingClientRect(); return { x: (ev.clientX - r.left) / g.view.s + g.view.x, y: (ev.clientY - r.top) / g.view.s + g.view.y, sx: ev.clientX, sy: ev.clientY }; };
    const aimAt = (p) => {
      const g = G.current, me = g.world.active; if (!me) return;
      const dx = p.x - me.x, dy = p.y - me.y; if (dx * dx + dy * dy < 100) return;
      const face = dx >= 0 ? 1 : -1, a = clamp(Math.round(Math.atan2(-dy, Math.abs(dx)) * 180 / Math.PI), -90, 90);
      if (face !== me.face) g.queue.push({ k: 'aim', a, face }); g.aim = a; g.aimDirty = true; g.faceWant = face;
    };
    const down = (ev) => {
      const g = G.current; if (!g?.view) return;
      ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      cv.setPointerCapture?.(ev.pointerId);
      if (ptrs.size >= 2) {
        const pts = [...ptrs.values()];
        drag = { k: 'pinchPan', sx: (pts[0].x + pts[1].x) / 2, sy: (pts[0].y + pts[1].y) / 2, cx: g.cam.x, cy: g.cam.y };
        return;
      }
      if (ev.button === 1 || ev.button === 2 || ev.shiftKey) {
        drag = { k: 'pan', sx: ev.clientX, sy: ev.clientY, cx: g.cam.x, cy: g.cam.y };
        return;
      }
      const p = world(ev);
      const live = g.mode === 'live' && g.world.s.phase === 'aim';
      const w = WEAPON_BY_ID[weaponRef.current];
      if (live && w.target) { drag = { k: 'targetOrPan', sx: ev.clientX, sy: ev.clientY, cx: g.cam.x, cy: g.cam.y, moved: false }; return; }
      if (live && w.aim) { drag = { k: 'aim' }; aimAt(p); return; }
      drag = { k: 'pan', sx: p.sx, sy: p.sy, cx: g.cam.x, cy: g.cam.y };
    };
    const move = (ev) => {
      const g = G.current;
      if (ptrs.has(ev.pointerId)) ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (!drag || !g) return;
      if (drag.k === 'pinchPan' && ptrs.size >= 2) {
        const pts = [...ptrs.values()], mx = (pts[0].x + pts[1].x) / 2, my = (pts[0].y + pts[1].y) / 2;
        g.cam.x = drag.cx - (mx - drag.sx) / g.view.s; g.cam.y = drag.cy - (my - drag.sy) / g.view.s;
        g.cam.manualUntil = performance.now() + 4500; g.camPeek = null;
      } else if (drag.k === 'aim') aimAt(world(ev));
      else if (drag.k === 'targetOrPan') {
        if (!drag.moved && Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) > 7) drag.moved = true;
        if (drag.moved) { g.cam.x = drag.cx - (ev.clientX - drag.sx) / g.view.s; g.cam.y = drag.cy - (ev.clientY - drag.sy) / g.view.s; g.cam.manualUntil = performance.now() + 4500; g.camPeek = null; }
      } else if (drag.k === 'pan') {
        g.cam.x = drag.cx - (ev.clientX - drag.sx) / g.view.s; g.cam.y = drag.cy - (ev.clientY - drag.sy) / g.view.s;
        g.cam.manualUntil = performance.now() + 4500; g.camPeek = null;
      }
    };
    const up = (ev) => {
      const g = G.current;
      if (drag?.k === 'targetOrPan' && !drag.moved && g?.view && ptrs.size <= 1) { const p = world(ev); g.target = { x: p.x, y: p.y }; }
      ptrs.delete(ev.pointerId);
      if (ptrs.size < 2 && drag?.k === 'pinchPan') drag = null;
      else if (ptrs.size === 0) drag = null;
    };
    const wheel = (ev) => {
      const g = G.current; if (!g?.view) return;
      ev.preventDefault();
      g.cam.x += (ev.deltaX || (ev.shiftKey ? ev.deltaY : 0)) / g.view.s;
      g.cam.y += (ev.shiftKey ? 0 : ev.deltaY) / g.view.s;
      g.cam.manualUntil = performance.now() + 4000; g.camPeek = null;
    };
    const ctxMenu = (ev) => ev.preventDefault();
    cv.addEventListener('pointerdown', down); cv.addEventListener('contextmenu', ctxMenu); cv.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    return () => {
      cv.removeEventListener('pointerdown', down); cv.removeEventListener('contextmenu', ctxMenu); cv.removeEventListener('wheel', wheel);
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
    };
  }, []);

  // ---------------------------------------------------------------- the loop
  useEffect(() => {
    let raf = 0, last = performance.now(), acc = 0, hudAt = 0;
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const g = G.current, cv = canvasRef.current; if (!g || !cv || !g.world) return;
      { const sl = slow.current, dt = now - last; sl.ema += (Math.min(dt, 100) - sl.ema) * 0.05; sl.n = sl.ema > 24 ? sl.n + 1 : 0;
        if (sl.n > 120 && dprCap.current > 2 && (window.devicePixelRatio || 1) > 2) { dprCap.current = 2; sl.n = 0; fitRef.current?.(); } } // ~2 s under 40 fps: drop to 2×
      acc = Math.min(acc + (now - last), 250); last = now;
      const stepMs = 1000 / FPS;
      while (acc >= stepMs) { acc -= stepMs; if (g.mode === 'replay') replayAdvance(g); else simStep(g); }
      draw(g, cv, now);
      if (fireRef.current) {
        const s = g.world.s, me = g.world.active, w = WEAPON_BY_ID[s.w];
        const lp = g.mode === 'live' && s.phase === 'aim' && w?.charge && me ? (g.lastByBug?.get(me.id) || g.lastShot || 0) : 0;
        const pct = g.mode === 'live' && s.chg >= 0 ? chargePct(s) : g.charging ? holdPower(g) : 0;
        fireRef.current.style.setProperty('--p', pct.toFixed(1));
        fireRef.current.style.setProperty('--pi', String(Math.round(pct)));
        fireRef.current.style.setProperty('--lp', lp ? lp.toFixed(1) : '0');
      }
      if (now - hudAt > 90) { hudAt = now; setHud(hudOf(g)); }
    };
    const replayAdvance = (g) => {
      if (g.paused) return;
      const w = g.world, s = w.s;
      if (g.pause > 0) { g.pause--; return; }
      const r = g.reps[g.rep];
      if (!r) { finishReplays(); return; }
      if (s.phase === 'done' || s.phase === 'over') {
        w.beginTurn();
        const next = g.reps[g.rep + 1];
        g.rep++;
        if (next) { if (digest(w.s) !== digest(next.start)) { w.s = clone(next.start); } g.pause = REPLAY_PAUSE; }
        else finishReplays();
        return;
      }
      const n = replaySteps(s, r.events, g.speed);
      const before = s.frame;
      for (let i = 0; i < n; i++) {
        if (s.phase === 'done' || s.phase === 'over') break;
        w.step(r.events.filter((e) => e.f === s.frame));
        if (i > 0 && replayBusy(s)) break;
      }
      if (s.frame - before > 12) g.camSnap = true;
    };
    const simStep = (g) => {
      if (g.paused) return;
      const w = g.world, s = w.s;
      if (g.mode === 'live') {
        // tutorial: the 45-second clock only runs while something is happening, so there is time to read; the frame count
        // (and so the server's re-run of the go) stands still while you do nothing
        if (isTut && s.phase === 'aim' && !s.mv && !s.rl && s.chg < 0 && !g.queue.length && !hold.current.aim && !g.aimDirty && !g.charging && !g.target
          && w.active?.st === 'ground' && s.objs.every((o) => o.rest)) { tutTrack(g, s, w); return; }
        // held aim buttons
        const ha = hold.current.aim;
        if (ha && s.phase === 'aim') { g.aimF = (g.aimF || 0) + 1; if (g.aimF % 2 === 0) { g.aim = clamp(g.aim + ha, -90, 90); g.aimDirty = true; } }
        // a held charge: haptic ticks at each quarter, then it launches by itself at full power or just before the buzzer
        const wasCharging = g.charging;
        const act = holdTick(g, s);
        if (g.charging) { const q = Math.min(4, Math.floor(g.holdF / (CHARGE_F / 4))); if (q > (g.holdQ || 0)) { g.holdQ = q; buzz(q >= 4 ? 'full' : 'tick'); } }
        if (act === 'fire') fireNow(); else if (act === 'cancel') chargeOff(g);
        else if (wasCharging && !g.charging) sfx.chargeStop();
        // the last five seconds of your go: one small tap each
        if (s.phase === 'aim' && !isTut) { const sec = Math.ceil(s.timer / FPS); if (sec <= 5 && sec >= 1 && sec !== g.clockBuzz) { g.clockBuzz = sec; buzz('clock'); } }
        const again = retryDue(g, s); if (again) g.queue.push(again);
        const evs = g.queue.splice(0).map((e) => ({ ...e, f: s.frame }));
        if (g.aimDirty && s.frame - g.aimSentAt >= 4) { const me = w.active; evs.push({ f: s.frame, k: 'aim', a: g.aim, face: g.faceWant || me?.face || 1 }); g.aimDirty = false; g.aimSentAt = s.frame; g.faceWant = 0; }
        g.log.push(...evs);
        const mark = shotMark(s), shot = evs.find((e) => e.k === 'fire' && WEAPON_BY_ID[e.w]?.charge);
        w.step(evs);
        // a power shot the sim refused (the bug was mid-hop): keep re-sending it until it goes; if it never can, clear the meter
        if (!afterShot(g, s, mark, shot) && shot && s.phase === 'aim' && shotMark(s) === mark) chargeOff(g);
        if (isTut) tutTrack(g, s, w);
        if (g.wantProgress && evs.some((e) => e.k === 'fire')) { g.wantProgress = false; api('POST', `/bichos/tables/${g.v.code}/progress`, { n: g.v.state.turn, events: g.log }).catch(() => {}); }
        if (s.phase === 'done' || s.phase === 'over') submit();
      }
    };
    /** Tutorial: read what the player has done in this go and tick the coach marks. */
    const tutTrack = (g, s, w) => {
      const t = g.tut, me = w.active; if (!t || !me) return;
      const f = t.flags;
      if (s.phase === 'aim') {
        if (Math.abs(me.x - t.x0) >= 28) f.walked = true;
        if (Math.abs(g.aim - t.aim0) >= 6) f.aimed = true;
        if (s.chg >= 0) f.charged = true;
        if (s.w === 'granada') f.picked = true;
      } else if (s.phase === 'retreat') {
        if (t.rx === null) t.rx = me.x;
        if (Math.abs(me.x - t.rx) >= 14) f.retreated = true;
      } else if (f.fired) f.retreated = true;
      const now = JSON.stringify(f);
      if (now !== t.saved) { t.saved = now; saveFlags(g.v.code, t.go, f); }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [submit, finishReplays]); // eslint-disable-line react-hooks/exhaustive-deps

  // resize
  useEffect(() => {
    const fit = () => { const cv = canvasRef.current, st = stageRef.current; if (!cv || !st) return; const r = st.getBoundingClientRect(), dpr = dprNow(); cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); cv.style.width = `${r.width}px`; cv.style.height = `${r.height}px`; if (G.current) G.current.backdrop = null; };
    fitRef.current = fit; fit(); const ro = new ResizeObserver(fit); if (stageRef.current) ro.observe(stageRef.current);
    return () => ro.disconnect();
  }, []);

  function draw(g, cv, now) {
    const ctx = cv.getContext('2d'), dpr = cv.width / Math.max(1, cv.clientWidth || cv.width);
    const vw = cv.width / dpr, vh = cv.height / dpr, s = g.world.s;
    let sc = clamp(Math.min(vh / 560, vw / 340), 0.8, 1.7);
    if (isTut) sc = clamp(Math.min(sc, vw / 430), 0.62, 1.7); // the tutorial's two bugs are 265 px apart: keep both in frame
    // camera target
    const flying = s.objs.filter((o) => (o.by !== undefined || o.t === 'swarm' || o.t === 'bomb' || o.t === 'candy' || o.t === 'plat2') && !o.rest && o.t !== 'mine').pop();
    let me = g.world.active;
    if (s.phase === 'over') { const alive = s.bugs.filter((b) => b.alive && b.st !== 'gone'); me = alive.find((b) => b.team === s.over?.winner) || alive[0] || null; }
    let tx = me ? me.x : W / 2, ty = me ? me.y - 30 : H / 2;
    if (isTut && me && s.phase === 'aim' && g.mode === 'live') { const foe = s.bugs.find((b) => b.alive && b.st !== 'gone' && b.team !== me.team); if (foe) { tx = (me.x + foe.x) / 2; ty = Math.min(me.y, foe.y) - 20; } } // …and centre on the pair while you aim
    const held = g.camHold && now < g.camHold.until ? g.camHold : null;
    const peek = !flying && !held && g.camPeek && now < g.camPeek.until ? g.camPeek : null;
    if (flying) { tx = flying.x; ty = flying.y; } else if (held) { tx = held.x; ty = held.y; } else if (peek) { tx = peek.x; ty = peek.y; } else if (g.mode === 'idle' || g.mode === 'over') { /* stay */ }
    if (!g.cam.init) { g.cam.x = tx - vw / sc / 2; g.cam.y = ty - vh / sc * (s.phase === 'over' ? 0.2 : 0.5); g.cam.init = true; }
    if (g.camSnap) {
      g.cam.x = tx - vw / sc / 2; g.cam.y = ty - vh / sc * (s.phase === 'over' || g.menuOpen ? 0.24 : 0.55); g.camSnap = false;
    } else if (flying || held || peek || now > g.cam.manualUntil) {
      const k = flying ? 0.2 : held ? 0.15 : peek ? 0.14 : 0.07;
      g.cam.x += (tx - vw / sc / 2 - g.cam.x) * k;
      g.cam.y += (ty - vh / sc * (s.phase === 'over' || g.menuOpen ? 0.24 : 0.55) - g.cam.y) * k;
    }
    const viewW = vw / sc, viewH = vh / sc;
    g.cam.x = viewW >= W + 200 ? (W - viewW) / 2 : clamp(g.cam.x, -100, W + 100 - viewW);
    g.cam.y = viewH >= H + 140 ? H + 40 - viewH : clamp(g.cam.y, -120, H + 40 - viewH);
    g.view = { x: g.cam.x, y: g.cam.y, s: sc };
    const th = g.art.th;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // sky and scenery (parallax)
    if (!g.backdrop || g.backdrop.h !== Math.ceil(vh) || g.backdrop.w !== Math.ceil(vw)) g.backdrop = paintBackdrop(g.theme, Math.ceil(vw), Math.ceil(vh), g.v.seed, Math.min(2, dpr));
    drawBackdrop(ctx, g.backdrop, (g.cam.x + 100) / (W + 200), vw);
    const reduced = g.reduced ?? (g.reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    if (!reduced) {
      if (!g.motes) g.motes = Array.from({ length: 20 }, () => ({ x: Math.random() * vw, y: Math.random() * vh, ph: Math.random() * 6.28, sz: 1.4 + Math.random() * 1.6 }));
      const dt = Math.min(50, Math.max(0, now - (g.moteAt || now))) / 16.67; g.moteAt = now;
      ctx.save();
      for (const m of g.motes) {
        const vx = s.wind * 0.36 + Math.sin(now / 600 + m.ph) * 0.22, vy = 0.26 + Math.abs(s.wind) * 0.03;
        m.x = ((m.x + vx * dt) % vw + vw) % vw; m.y = (m.y + vy * dt) % vh;
        if (g.theme === 'granero') {
          ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(Math.atan2(vy, vx));
          ctx.fillStyle = 'rgba(255,224,132,.62)'; ctx.fillRect(-m.sz * 1.3, -0.6, m.sz * 2.6, 1.2); ctx.restore();
        } else if (g.theme === 'minas') {
          ctx.fillStyle = 'rgba(130,255,155,.5)'; ctx.beginPath(); ctx.arc(m.x, m.y, m.sz * 0.85, 0, 6.3); ctx.fill();
        } else if (g.theme === 'jardin') {
          ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(now / 700 + m.ph);
          ctx.fillStyle = 'rgba(255,232,242,.65)'; ctx.beginPath(); ctx.ellipse(0, 0, m.sz * 1.2, m.sz * 0.65, 0, 0, 6.3); ctx.fill(); ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(255,224,168,.55)'; ctx.fillRect(m.x, m.y, m.sz, m.sz);
        }
      }
      ctx.restore();
    }
    const shake = g.shake > 0.3 ? (g.shake *= 0.88, g.shake) : 0;
    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * (-g.cam.x * sc + (Math.random() - 0.5) * shake), dpr * (-g.cam.y * sc + (Math.random() - 0.5) * shake));
    drawWater(ctx, th, s.water - 10, now, g.cam.x - 20, g.cam.x + viewW + 20, H + 300, false);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(g.art.canvas, 0, 0, W, H); // painted at 2× with anti-aliased edges
    // smoke trails behind anything in flight, so a shot's path reads at a glance (and in a quick replay)
    if (!g.trails) g.trails = new Map();
    const live = new Set();
    for (const o of s.objs) {
      if (o.rest || o.by === undefined || !TRAIL[o.t]) continue;
      live.add(o.id); const tr = g.trails.get(o.id) || []; const l = tr[tr.length - 1];
      if (!l || Math.abs(l.x - o.x) + Math.abs(l.y - o.y) > 1.5) { tr.push({ x: o.x, y: o.y }); if (tr.length > 16) tr.shift(); }
      g.trails.set(o.id, tr);
    }
    for (const id of g.trails.keys()) if (!live.has(id)) g.trails.delete(id);
    ctx.lineCap = 'round';
    for (const tr of g.trails.values()) for (let i = 1; i < tr.length; i++) { const k = i / tr.length; ctx.strokeStyle = `rgba(255,250,240,${0.5 * k})`; ctx.lineWidth = 0.8 + k * 2.4; ctx.beginPath(); ctx.moveTo(tr[i - 1].x, tr[i - 1].y); ctx.lineTo(tr[i].x, tr[i].y); ctx.stroke(); }
    for (const o of s.objs) drawObj(ctx, o, now, s.teams[o.team]);
    const active = me && (s.phase === 'aim' || s.phase === 'retreat') ? me.id : null;
    const w = WEAPON_BY_ID[s.w];
    const aimA = g.mode === 'live' ? g.aim : s.aimA;
    // who is walking right now (the sim moves a walker 1px every other frame)
    if (!g.lastX) { g.lastX = new Map(); g.walkTil = new Map(); }
    for (const b of s.bugs) {
      const lx = g.lastX.get(b.id);
      if (lx !== undefined && b.st === 'ground' && Math.abs(lx - b.x) > 0.01) g.walkTil.set(b.id, now + 140);
      g.lastX.set(b.id, b.x);
    }
    const shown = s.bugs.filter((b) => b.st !== 'gone');
    for (const b of shown) if (b.st === 'rope') drawSilk(ctx, b);
    const mineTeam = g.v?.me;
    const hazards = !reduced ? s.objs.filter((o) => !o.dead && (o.fuse > 0 || o.t === 'roach')) : [];
    for (const b of shown) {
      const isMe = b.id === active;
      const face = g.mode === 'live' && isMe && g.faceWant ? g.faceWant : b.face;
      const mark = mineTeam >= 0 ? (b.team === mineTeam ? 'ally' : 'foe') : null;
      if (mark) drawTeamGlow(ctx, b, s.teams[b.team].color, mark);
      const panic = hazards.length > 0 && b.alive && b.st === 'ground' && hazards.some((o) => (o.x - b.x) ** 2 + (o.y - b.y) ** 2 < 78 * 78);
      const dazed = !reduced && b.alive && b.hurt && b.st === 'ground' && s.phase === 'settle';
      drawBugBody(ctx, { ...b, face }, s.teams[b.team], { t: now, walk: (g.walkTil.get(b.id) || 0) > now, held: isMe && s.phase === 'aim' && w ? { icon: w.icon, a: aimA } : null, panic, dazed });
    }
    // tags: the bug whose go it is drops its tag while aiming (the HUD carries its name and HP)
    const aiming = active !== null && s.phase === 'aim';
    const tagged = shown.filter((b) => b.alive && !(aiming && b.id === active));
    const tops = layoutTags(ctx, tagged, { x: g.cam.x, y: g.cam.y + 70 / sc, w: viewW, h: viewH - 70 / sc });
    g.tops = tops;
    if (active !== null && me && g.mode !== 'idle') { // (while waiting on them, their stale aim means nothing)
      const top = tops.get(me.id)?.y ?? me.y - 18;
      if (s.phase === 'aim' && s.frame < 150) drawActiveArrow(ctx, me, s.teams[me.team].color, now, top);
      if (s.phase === 'aim' && w && (w.aim || w.charge) && me.st !== 'rope') {
        const face = g.mode === 'live' && g.faceWant ? g.faceWant : me.face;
        const power = s.chg >= 0 ? chargePct(s) : 0;
        const lastPower = g.mode === 'live' && w.charge ? (g.lastByBug?.get(me.id) || g.lastShot || 0) : 0;
        const kind = w.id === 'seda' ? 'rope' : w.id === 'chancla' ? 'swat' : 'shot';
        let rope = null;
        if (kind === 'rope') { // where the silk would catch
          const rad = aimA * Math.PI / 180, dx = Math.cos(rad) * face, dy = -Math.sin(rad);
          rope = { x: me.x + dx * 320, y: me.y + dy * 320, hit: false };
          for (let t = 4; t < 320; t += 2) { const x = me.x + dx * t, y = me.y + dy * t; if (g.world.solid(x, y)) { rope = { x, y, hit: true }; break; } }
        }
        drawAim(ctx, { ...me, face }, { a: aimA, power, lastPower, chargeable: !!w.charge, kind, speed: SPEED[w.id] || 0, rope }, s.teams[me.team].color);
      }
    }
    for (const b of tagged) drawTags(ctx, b, s.teams[b.team].color, tops.get(b.id), 1, { mine: mineTeam >= 0 && b.team === mineTeam }); // over the aim guide, so names stay legible
    if (isTut && g.mode === 'live' && s.phase === 'aim' && me) { // the one to hit
      const foe = s.bugs.find((b) => b.alive && b.st !== 'gone' && b.team !== me.team), tg = foe && tops.get(foe.id);
      if (foe) {
        const y = (tg ? tg.y : foe.y - 20) - 12 + Math.sin(now / 220) * 3;
        ctx.font = '800 10px Inter, system-ui, sans-serif'; const tw = ctx.measureText('TARGET').width + 12;
        ctx.fillStyle = '#ff4b4b'; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 2; roundRect(ctx, foe.x - tw / 2, y - 16, tw, 15, 4); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(foe.x - 4, y - 1); ctx.lineTo(foe.x, y + 5); ctx.lineTo(foe.x + 4, y - 1); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('TARGET', foe.x, y - 8);
      }
    }
    if (g.target && g.mode === 'live') { ctx.strokeStyle = '#ff2d2d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(g.target.x, g.target.y, 10 + Math.sin(now / 120) * 2, 0, 6.3); ctx.stroke(); ctx.beginPath(); ctx.moveTo(g.target.x - 16, g.target.y); ctx.lineTo(g.target.x + 16, g.target.y); ctx.moveTo(g.target.x, g.target.y - 16); ctx.lineTo(g.target.x, g.target.y + 16); ctx.stroke(); }
    // particles and effects
    g.parts = g.parts.filter((p) => now - p.t0 < p.life);
    for (const p of g.parts) {
      const k = (now - p.t0) / p.life; p.x += p.vx; p.y += p.vy; p.vy += p.g ?? 0.18;
      if (p.c === 'fire') {
        const c = k < 0.18 ? '255,246,190' : k < 0.45 ? '255,170,40' : k < 0.7 ? '226,72,24' : '70,52,48';
        ctx.fillStyle = `rgba(${c},${k < 0.7 ? 1 : (1 - k) * 2.5})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.sz * (0.55 + k * 0.7), 0, 6.3); ctx.fill();
        if (k < 0.7) { ctx.strokeStyle = 'rgba(18,12,8,.3)'; ctx.lineWidth = 1; ctx.stroke(); }
        continue;
      }
      if (p.c === 'spark') { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,${200 - k * 120 | 0},90,${1 - k})`; ctx.lineWidth = p.sz; ctx.beginPath(); ctx.moveTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; continue; }
      if (p.c === 'smoke') { ctx.fillStyle = `rgba(60,50,50,${0.45 * (1 - k)})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.sz * (1 + k), 0, 6.3); ctx.fill(); }
      else { ctx.fillStyle = p.c; ctx.globalAlpha = 1 - k * 0.6; ctx.fillRect(p.x - p.sz / 2, p.y - p.sz / 2, p.sz, p.sz); ctx.globalAlpha = 1; }
    }
    g.fx = g.fx.filter((f) => now - f.t0 < f.life);
    for (const f of g.fx) {
      const k = (now - f.t0) / f.life;
      if (f.k === 'flash') { ctx.globalCompositeOperation = 'lighter'; const gr = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 1.5); gr.addColorStop(0, `rgba(255,255,240,${1 - k})`); gr.addColorStop(0.3, `rgba(255,200,90,${0.85 * (1 - k)})`); gr.addColorStop(1, 'rgba(255,90,20,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 1.5, 0, 6.3); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
      else if (f.k === 'ring') { const rr = f.r * (0.6 + (1 - (1 - k) * (1 - k)) * 0.95); ctx.strokeStyle = `rgba(255,236,190,${0.9 * (1 - k)})`; ctx.lineWidth = 2.5 * (1 - k) + 0.6; ctx.beginPath(); ctx.arc(f.x, f.y, rr, 0, 6.3); ctx.stroke(); ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - k)})`; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(f.x, f.y, rr * 0.82, 0, 6.3); ctx.stroke(); }
      else if (f.k === 'ripple') { const rx = f.r * (0.35 + k * 1.15), ry = rx * 0.24; ctx.save(); ctx.globalAlpha = (1 - k) * 0.75; ctx.strokeStyle = g.art.th.waveHi; ctx.lineWidth = 1.6 * (1 - k) + 0.5; ctx.beginPath(); ctx.ellipse(f.x, s.water + 2, rx, ry, 0, 0, 6.3); ctx.stroke(); ctx.beginPath(); ctx.ellipse(f.x, s.water + 2, rx * 0.62, ry * 0.62, 0, 0, 6.3); ctx.stroke(); ctx.restore(); }
      else if (f.k === 'swat') { // the flip-flop sweeps through its arc
        const sweep = (-1.2 + k * 2.4), ang = -(f.a * Math.PI / 180) + sweep * 0.8;
        ctx.save(); ctx.translate(f.x, f.y); ctx.scale(f.face, 1); ctx.rotate(ang);
        ctx.globalAlpha = 1 - k * 0.5;
        ctx.fillStyle = '#ff5a8a'; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(18, 0, 10, 4.5, 0, 0, 6.3); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#ffd23d'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(14, -3); ctx.lineTo(18, 0); ctx.lineTo(14, 3); ctx.stroke();
        ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - k)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 26, -0.9, 0.9); ctx.stroke();
        ctx.restore();
      }
      else if (f.k === 'tracer') { ctx.strokeStyle = `rgba(255,255,180,${1 - k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(f.x0, f.y0); ctx.lineTo(f.x, f.y); ctx.stroke(); }
      else if (f.k === 'hit') { // "-47" in a red pill just right of the HP tag (or above the bug if it has no tag)
        const b = s.bugs.find((x) => x.id === f.id), tg = g.tops?.get(f.id);
        if (b) { f.x = b.x; f.y = b.y; }
        const txt = `-${f.n}`; ctx.font = '800 12px Inter, system-ui, sans-serif'; const tw = ctx.measureText(txt).width + 10;
        const x = tg ? tg.x + tg.w / 2 + 3 : f.x - tw / 2, y = (tg ? tg.y + 14 : f.y - 40) - Math.min(1, k * 3) * 2;
        ctx.globalAlpha = k > 0.8 ? (1 - k) * 5 : 1;
        ctx.fillStyle = '#c4161c'; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 1.5; roundRect(ctx, x, y, tw, 15, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x + tw / 2, y + 8); ctx.globalAlpha = 1;
      }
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
      if (bub.from && now < bub.from) continue;
      const b = s.bugs.find((x) => x.id === id); if (!b || b.st === 'gone') continue;
      ctx.font = '700 11px Inter, system-ui, sans-serif'; const tw = ctx.measureText(bub.text).width + 14, bx = b.x - tw / 2, tg = g.tops?.get(b.id), by = (tg && tg.y < b.y ? tg.y : b.y - 20) - 32;
      ctx.fillStyle = '#fffdf6'; ctx.strokeStyle = '#120c08'; ctx.lineWidth = 2; roundRect(ctx, bx, by, tw, 20, 8); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(b.x - 4, by + 20); ctx.lineTo(b.x, by + 27); ctx.lineTo(b.x + 4, by + 20); ctx.fillStyle = '#fffdf6'; ctx.fill(); ctx.stroke(); ctx.fillRect(b.x - 4, by + 17, 8, 4);
      ctx.fillStyle = '#120c08'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(bub.text, b.x, by + 10);
    }
    drawWater(ctx, th, s.water, now, g.cam.x - 20, g.cam.x + viewW + 20, H + 300, true);
    if (g.mode === 'live' && s.phase === 'aim' && !isTut) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const shownArrows = [];
      for (const b of s.bugs) {
        if (!b.alive || b.st === 'gone' || b.team === s.team) continue;
        const sx = (b.x - g.cam.x) * sc, sy = (b.y - g.cam.y) * sc;
        if (sx >= 12 && sx <= vw - 12 && sy >= 60 && sy <= vh - 44) continue;
        const ix = clamp(sx, 16, vw - 16), iy = clamp(sy, 68, vh - 52);
        if (shownArrows.some((p) => p.team === b.team && Math.hypot(p.x - ix, p.y - iy) < 22)) continue;
        shownArrows.push({ team: b.team, x: ix, y: iy });
        const ang = Math.atan2(sy - iy, sx - ix);
        ctx.save(); ctx.translate(ix, iy); ctx.rotate(ang);
        ctx.fillStyle = s.teams[b.team]?.color || '#ff4b4b';
        ctx.strokeStyle = '#120c08'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-5, -5); ctx.lineTo(-3, 0); ctx.lineTo(-5, 5); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }
  }

  function hudOf(g) {
    const s = g.world.s, v = g.v, me = g.world.active, now = performance.now();
    const team = s.teams[s.team];
    const live = g.mode === 'live';
    const secs = s.phase === 'aim' || s.phase === 'retreat' ? Math.ceil(s.timer / FPS) : null;
    const tf = s.phase === 'aim' ? s.timer / TURN_F : s.phase === 'retreat' ? s.timer / RETREAT_F : 0; // the clock ring
    const rep = g.mode === 'replay' ? g.reps[g.rep] : null;
    return {
      mode: g.mode, phase: s.phase, secs, tf, retreat: s.phase === 'retreat', wind: s.wind, turn: s.turn, sd: s.sd,
      team: team ? { name: team.name, color: team.color } : null, bug: me?.name, bugHp: me ? Math.max(0, Math.round(me.hp)) : null,
      mineGo: s.team === v.me,
      teams: s.teams.map((t, i) => ({ name: t.name, color: t.color, hp: s.bugs.filter((b) => b.team === i && b.alive).reduce((a, b) => a + Math.max(0, b.hp), 0), alive: s.bugs.filter((b) => b.team === i && b.alive).length, max: s.bugs.filter((b) => b.team === i).reduce((a, b) => a + (b.max || 100), 0) })),
      ammo: team?.ammo || {}, w: s.w, mine: v.me, myTeam: v.me >= 0 ? s.teams[v.me] : null,
      roped: me?.st === 'rope', roach: s.objs.some((o) => o.t === 'roach' && o.team === s.team), shotsLeft: s.shotsLeft,
      charging: s.chg >= 0, cancelAim: !!g.cancelAim, lastPower: live && WEAPON_BY_ID[s.w]?.charge && me ? (g.lastByBug?.get(me.id) || g.lastShot || 0) : 0,
      banner: g.banner && now < g.banner.until ? g.banner : null,
      rep: rep ? { n: g.rep + 1, of: g.reps.length, timeout: rep.timeout } : null, speed: g.speed,
      deadline: v.deadline, waitingOn: v.seats?.[s.team]?.name, result: v.result || (s.over ? { winner: s.over.winner } : null),
      live, hasTarget: !!g.target, paused: !!g.paused, vsCpu: isVsCpuView(v),
      tut: isTut && live && g.tut ? (currentStep(g.tut.go, g.tut.flags)?.id || null) : null, tutGo: g.tut?.go || 0, tutTip: g.tut?.tip || null, tutInfo: v.tut || null, firstWinOpen: !!v.firstWinOpen,
    };
  }

  // ---------------------------------------------------------------- HUD
  const H2 = hud;
  const vCur = G.current?.v || view0;
  const canQuitCpu = isVsCpuView(vCur) && H2.mode !== 'over' && vCur.status !== 'over';
  const w = WEAPON_BY_ID[weapon];
  const ammoOf = (id) => { const n = H2.ammo?.[id]; return n === undefined || n < 0 ? '∞' : n; };
  const canAct = H2.mode === 'live' && H2.phase === 'aim';
  const ctlNow = H2.mode === 'live' && (H2.phase === 'aim' || H2.phase === 'retreat');
  const winner = H2.result ? H2.teams?.[H2.result.winner] : null;
  const iWon = H2.result && H2.result.winner === H2.mine;
  const left = H2.deadline ? Math.max(0, H2.deadline - Date.now()) : 0;
  const leftTxt = left >= 3600e3 ? `${Math.floor(left / 3600e3)}h ${Math.floor((left % 3600e3) / 60e3)}m left` : left > 60e3 ? `${Math.floor(left / 60e3)}m left` : left > 0 ? 'under a minute left' : '';
  const special = H2.mode === 'live' && H2.roped ? 'rope' : H2.mode === 'live' && H2.roach && H2.phase !== 'over' ? 'roach' : null;
  const tutStep = H2.tut ? STEPS.find((x) => x.id === H2.tut) : null;
  const hl = (id) => (tutStep?.hl === id ? ' tut-hl' : '');
  const windOff = H2.mode === 'live' && canAct && w && !w.wind && !hl('wind');
  const peekTeam = (i) => {
    const g = G.current; if (!g?.world) return;
    const s = g.world.s, now = performance.now();
    const bugs = s.bugs.filter((b) => b.team === i && b.alive && b.st !== 'gone');
    if (!bugs.length) return;
    if (g.mode === 'live' && i === s.team && (g.camPeek || now < g.cam.manualUntil)) { g.camPeek = null; g.cam.manualUntil = 0; return; }
    const idx = ((g.peekIdx || 0) + (g.peekTeam === i ? 1 : 0)) % bugs.length;
    g.peekTeam = i; g.peekIdx = idx;
    const bug = bugs[idx];
    g.camPeek = { x: bug.x, y: bug.y - 30, until: now + 3800 };
    g.cam.manualUntil = 0;
  };
  // what to do right now, in one line
  const next = H2.mode !== 'live' ? '' : special === 'rope' ? 'Swing ◀ ▶ · climb ▲ ▼ · SOLTAR to let go'
    : special === 'roach' ? 'La Cucaracha is loose. Tap ¡YA! to pop it'
      : H2.charging ? (H2.cancelAim ? 'Let go here to cancel' : 'Let go to fire · slide off to cancel')
        : H2.phase === 'retreat' ? '¡Corre! Get to cover before the clock runs out'
          : H2.phase !== 'aim' ? 'Watching it land…'
            : w?.target ? (H2.hasTarget ? 'Target set. Tap FUEGO' : 'Drag to pan · tap the map to pick a spot')
              : NEXT[w?.id] ? (H2.shotsLeft ? 'One more shot: aim and tap FUEGO' : NEXT[w.id]) : 'Drag to aim · hold FUEGO, let go to fire';
  const fireLabel = special === 'rope' ? 'SOLTAR' : special === 'roach' ? '¡YA!' : H2.charging && H2.cancelAim ? 'CANCEL' : !canAct && H2.phase === 'retreat' ? '¡CORRE!' : 'FUEGO';
  const fireSub = special ? 'tap' : H2.charging && H2.cancelAim ? 'let go' : canAct ? (w?.charge ? 'hold' : 'tap') : '';
  const fireOn = special ? true : canAct;
  const aimBtn = (d) => ({
    onPointerDown: () => { if (G.current?.world?.active?.st === 'rope') push({ k: 'rl', d: -d }); else holdAim(d); },
    onPointerUp: () => { push({ k: 'rl', d: 0 }); holdAim(0); },
    onPointerLeave: () => { if (hold.current.aim) holdAim(0); },
    onPointerCancel: () => { push({ k: 'rl', d: 0 }); holdAim(0); },
  });
  const mv = (d) => ({ onPointerDown: () => push({ k: 'mv', d }), onPointerUp: () => push({ k: 'mv', d: 0 }), onPointerLeave: () => push({ k: 'mv', d: 0 }), onPointerCancel: () => push({ k: 'mv', d: 0 }) });
  const chipTop = H2.mode === 'live' && H2.mineGo ? 'Your go' : H2.team?.name;
  const tutOk = () => { tutFlag(tutStep.flag); setHud(hudOf(G.current)); };
  const tut = H2.result?.tutorial, first = H2.result?.first;

  return (
    <div className="bx-game" data-mode={H2.mode} data-test="bichos-game" onContextMenu={(ev) => {
      // a phone's long-press fires contextmenu ~0.5 s into a held FUEGO: swallow it. Only a real right-click cancels.
      ev.preventDefault();
      if (G.current?.charging && !longPressMenu(G.current)) cancelCharge();
    }}>
      <div className="bx-stage" ref={stageRef}>
        <canvas ref={canvasRef} className="bx-canvas" data-test="bichos-canvas" />
        <div className="bx-top">
          <div className={`bx-turn${hl('timer')}`} style={{ '--tc': H2.team?.color || '#fff' }}>
            <div className={`bx-timer ${H2.retreat ? 'retreat' : ''} ${H2.secs !== null && H2.secs <= 5 && !H2.retreat ? 'low' : ''}`} style={{ visibility: H2.phase === 'over' ? 'hidden' : undefined, '--tf': (H2.tf || 0).toFixed(3) }} aria-label="Turn timer" role="timer">
              {H2.secs !== null ? H2.secs : '…'}
            </div>
            {H2.phase !== 'over' && H2.team && (
              <div className="bx-chip" data-test="bichos-chip">
                <b>{H2.mode === 'replay' && <em>Replay</em>}<i className="bx-ct">{chipTop}</i></b>
                <span>{H2.bug}{H2.bugHp !== null ? ` · ${H2.bugHp} HP` : ''}</span>
              </div>
            )}
          </div>
          <div className="bx-tr">
            <div className={`bx-wind${windOff ? ' off' : ''}${hl('wind')}`} aria-label={`Wind ${H2.wind > 0 ? 'right' : H2.wind < 0 ? 'left' : 'calm'} ${Math.abs(H2.wind || 0)}${windOff ? ` (ignored by ${w.name})` : ''}`}>
              <span>{windOff ? 'No wind' : 'Wind'}</span>
              <div className="bx-wind-bar">
                <i className="l" style={{ width: `${H2.wind < 0 ? -H2.wind * 5 : 0}%` }} />
                <i className="r" style={{ width: `${H2.wind > 0 ? H2.wind * 5 : 0}%` }} />
              </div>
              <b>{H2.wind ? `${H2.wind < 0 ? '◀' : ''}${Math.abs(H2.wind)}${H2.wind > 0 ? '▶' : ''}` : 'calm'}</b>
            </div>
            <button type="button" className="bx-ico" onClick={() => setMore((x) => !x)} aria-label="Menu" aria-expanded={more} data-test="bichos-more">⋯</button>
          </div>
        </div>
        {more && (
          <div className="bx-more" role="menu">
            <button type="button" role="menuitem" onClick={() => { sfx.setMuted(!mute); setMuteS(!mute); setMore(false); }}>{mute ? '🔇  Sound off' : '🔊  Sound on'}</button>
            {isTut
              ? <button type="button" role="menuitem" onClick={() => { setMore(false); tutSkip(); }} data-test="bichos-tut-skip-menu">⏭  {view0.tut?.pays ? 'Skip the tutorial' : 'Leave practice'}</button>
              : <>
                <button type="button" role="menuitem" onClick={() => { setMore(false); openCoach(); }}>❔  How to play</button>
                <button type="button" role="menuitem" onClick={() => { setMore(false); tutReplay(); }} data-test="bichos-tut-replay">🎓  Replay the tutorial</button>
              </>}
            <button type="button" role="menuitem" onClick={onExit} data-test="bichos-exit">{canQuitCpu ? '←  Back to Bichos' : '←  Leave match'}</button>
            {canQuitCpu && <button type="button" role="menuitem" className="bx-more-quit" onClick={askQuit} data-test="bichos-quit">🏳️  Quit match</button>}
          </div>
        )}
        {H2.banner && !coach && !quitAsk && <div className="bx-banner" style={{ '--tc': H2.banner.color }}><b>{H2.banner.text}</b>{H2.banner.sub && <span>{H2.banner.sub}</span>}</div>}
        {H2.sd && <div className="bx-sd">Muerte súbita · el agua sube</div>}
        <div className="bx-foot">
          {toast && <div className="bx-toast">{toast}</div>}
          {err && <button type="button" className="bx-toast err" onClick={() => setErr('')}>{err}</button>}
          {H2.mode === 'live' && w?.fuse && canAct && !menu && !coach && !quitAsk && (
            <div className={`bx-fuse${hl('fuse')}`} role="group" aria-label="Fuse seconds" data-test="bichos-fuse"><span>Fuse</span>
              {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className={fuse === n ? 'on' : ''} onClick={() => { setFuse(n); tutFlag('fused'); }} aria-pressed={fuse === n}>{n}s</button>)}</div>)}
          {tutStep && !menu && !coach && !skipAsk && !quitAsk && (
            <div className="bx-tut" data-test="bichos-tut" data-step={tutStep.id} role="status">
              <div className="bx-tut-h"><span>{view0.tut?.pays ? 'Tutorial' : 'Practice'} · {stepNo(tutStep)}/{TOTAL}</span><button type="button" onClick={tutSkip} data-test="bichos-tut-skip">Skip</button></div>
              <p><b>{tutStep.title}.</b> {tutStep.text}{H2.tutTip && tutStep.id !== 'turns' && <em className="bx-tut-tip"> {H2.tutTip}</em>}</p>
              {tutStep.ok && <button type="button" className="bx-btn small primary" onClick={tutOk} data-test="bichos-tut-ok">{tutStep.ok}</button>}
            </div>)}
          {next && !menu && !coach && !tutStep && !quitAsk && <div className="bx-next" data-test="bichos-next">{isTut && H2.tutGo > 1 ? (H2.tutTip || 'Finish it: land a hit on the CPU bug') : next}</div>}
        </div>
        {menu && canAct && (
          <div className="bx-menu" role="dialog" aria-label="Weapons" data-test="bichos-menu">
            <div className="bx-menu-head"><b>Armas</b><span>{tutStep?.id === 'pick' ? tutStep.text : isTut ? 'Pick one.' : 'Pick one. Your go keeps ticking.'}</span><button type="button" className="bx-ico" onClick={() => setMenu(false)} aria-label="Close">✕</button></div>
            <div className="bx-grid">
              {WEAPONS.map((x) => {
                const n = ammoOf(x.id), off = n === 0 || (H2.shotsLeft && x.id !== 'escopeta');
                return (
                  <button key={x.id} type="button" className={`bx-wpn ${weapon === x.id ? 'on' : ''}${hl(`wpn-${x.id}`)}`} disabled={off} onClick={() => pickWeapon(x.id)} data-test={`wpn-${x.id}`}>
                    <span className="bx-wi">{x.icon}</span>
                    <span className="bx-wt"><b>{x.name}</b><small>{x.line}</small></span>
                    <em>{n === '∞' ? '∞' : `×${n}`}</em>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {coach && (
          <div className="bx-coach" role="dialog" aria-label="How to play" data-test="bichos-coach">
            <div className="bx-coach-card">
              <small>How to play</small>
              <h3>One bug, one go, one big boom.</h3>
              <ol>
                <li><i>◀ ▶</i><span><b>Walk</b> with arrows. <b>Salto</b> hops, <b>Mortal</b> flips back.</span></li>
                <li><i>☝</i><span><b>Aim &amp; look:</b> drag to aim (▲ ▼ nudges). Two fingers or tapping a team pans.</span></li>
                <li><i>⏺</i><span><b>Power:</b> hold <b>FUEGO</b> (1.5s max). Slide off or <b>Esc</b> cancels; tick marks last shot.</span></li>
                <li><i>🎯</i><span><b>Weapons:</b> tap weapon button. Wind only moves rockets &amp; strikes.</span></li>
              </ol>
              <p className="bx-coach-keys"><b>Keys:</b> ← → walk · ↑ ↓ aim · Enter/⌫ jump · Space fire · 1–5 fuse · Tab weapons · Esc cancel</p>
              <p>45 seconds a go, then 5 to run for cover.</p>
              <button type="button" className="bx-btn primary" onClick={closeCoach} data-test="bichos-coach-ok">¡Vamos!</button>
            </div>
          </div>
        )}
        {skipAsk && (
          <div className="bx-coach" role="dialog" aria-label="Skip the tutorial" data-test="bichos-tut-ask">
            <div className="bx-coach-card">
              <small>{view0.tut?.pays ? 'Skip the tutorial?' : 'Leave practice?'}</small>
              {view0.tut?.pays ? <>
                <h3>Finish it for {money(view0.tut.rewards.cash)} and +{view0.tut.rewards.xp} XP.</h3>
                <p>Skip and that reward is gone for good. You can still replay the tutorial from ⋯ any time, just for practice.</p>
                <button type="button" className="bx-btn primary" onClick={tutKeep} data-test="bichos-tut-keep">Keep going</button>
                <button type="button" className="bx-btn" onClick={() => tutLeave(true)} data-test="bichos-tut-forfeit">Skip, forfeit {money(view0.tut.rewards.cash)} + {view0.tut.rewards.xp} XP</button>
              </> : <>
                <h3>No reward on a replay.</h3>
                <p>The tutorial's reward is once per player. This one is just for practice.</p>
                <button type="button" className="bx-btn primary" onClick={tutKeep}>Keep practising</button>
                <button type="button" className="bx-btn" onClick={() => tutLeave(false)}>Leave</button>
              </>}
            </div>
          </div>
        )}
        {quitAsk && (
          <div className="bx-coach" role="dialog" aria-label="Quit match" data-test="bichos-quit-ask">
            <div className="bx-coach-card">
              <small>Quit match?</small>
              <h3>Wave the white napkin?</h3>
              <p>Ends this CPU match for good. No XP, nothing lost.</p>
              <button type="button" className="bx-btn primary" disabled={quitting} onClick={quitKeep} data-test="bichos-quit-keep">Keep fighting</button>
              <button type="button" className="bx-btn" disabled={quitting} onClick={quitConfirm} data-test="bichos-quit-confirm">{quitting ? 'Ending…' : 'End match'}</button>
            </div>
          </div>
        )}
        {H2.mode === 'over' && isTut && (
          <div className="bx-over" data-test="bichos-over">
            <div className="bx-over-card" style={{ '--tc': winner?.color || '#fff' }}>
              {!iWon ? <>
                <small>Tutorial</small>
                <h2>Not this time.</h2>
                <p>Nothing lost: the reward is still waiting. Have another go.</p>
              </> : tut?.paid ? <>
                <small>Tutorial complete</small>
                <h2>¡Ya sabes!</h2>
                <div className="bx-reward" data-test="bichos-tut-reward">
                  <div><b>+{money(tut.cash)}</b><span>in your bankroll</span></div>
                  {tut.xp ? <div><b>+{tut.xp.xp} XP</b><span>{tut.xp.name}{tut.xp.levelAfter > tut.xp.levelBefore ? ` · level ${tut.xp.levelBefore} → ${tut.xp.levelAfter}!` : ''}</span></div>
                    : <div className="muted"><b>XP</b><span>Hatch a bug in the barn and it can earn it</span></div>}
                </div>
              </> : <>
                <small>Practice complete</small>
                <h2>¡Bien hecho!</h2>
                <p>{view0.tut?.pays ? 'Win it to collect the reward.' : 'No reward on a replay: that one is once per player.'}</p>
              </>}
              {iWon && H2.firstWinOpen && <div className="bx-offer" data-test="bichos-next-up"><small>Next up</small><b>Win your first real match</b><span>{money(view0.tut?.next?.cash || 1000)} + {view0.tut?.next?.xp || 100} XP</span></div>}
              <div className="bx-over-go">
                {iWon ? <button type="button" className="bx-btn primary" onClick={onExit} data-test="bichos-tut-play">Play a real match</button>
                  : <button type="button" className="bx-btn primary" onClick={onRematch} data-test="bichos-rematch">Try again</button>}
                {iWon ? (onRematch && <button type="button" className="bx-btn" onClick={onRematch}>Replay</button>) : <button type="button" className="bx-btn" onClick={onExit}>Salir</button>}
              </div>
            </div>
          </div>
        )}
        {H2.mode === 'over' && !isTut && (
          <div className="bx-over" data-test="bichos-over">
            <div className="bx-over-card" style={{ '--tc': winner?.color || '#fff' }}>
              <small>{iWon ? 'Victoria' : 'Se acabó'}</small>
              <h2>{winner ? `¡${winner.name} gana!` : 'Nadie gana.'}</h2>
              <p>{iWon ? 'Your bugs are the last ones standing. ¡Campeones!' : winner ? 'Your bichos rest in peace. Mostly in pieces.' : 'Everybody drowned. Classic.'}</p>
              {iWon && first && (
                <div className="bx-reward gold" data-test="bichos-first">
                  <small>First win bonus</small>
                  <div><b>+{money(first.cash)}</b><span>in your bankroll</span></div>
                  {first.xp ? <div><b>+{first.xp.xp} XP</b><span>{first.xp.name}{first.xp.levelAfter > first.xp.levelBefore ? ` · level ${first.xp.levelBefore} → ${first.xp.levelAfter}!` : ''}</span></div>
                    : <div className="muted"><b>XP</b><span>Hatch a bug in the barn and it can earn it</span></div>}
                </div>
              )}
              {iWon && H2.result?.xp && (() => {
                const x = H2.result.xp;
                return x.xp
                  ? <div className="bx-xp" data-test="bichos-xp"><b>+{x.xp} XP</b><span>{x.name}{!first && x.levelAfter > x.levelBefore ? ` · level ${x.levelBefore} → ${x.levelAfter}!` : ' · for the win'}</span></div>
                  : <div className="bx-xp capped" data-test="bichos-xp"><span>No XP this time: {x.name} already earned today's {x.cap} {x.kind === 'cpu' ? 'CPU' : ''} wins.</span></div>;
              })()}
              {!iWon && H2.firstWinOpen && H2.mine >= 0 && <div className="bx-offer" data-test="bichos-offer"><small>Still on the table</small><b>Win your first match</b><span>$1,000 + 100 XP</span></div>}
              <div className="bx-over-teams">{H2.teams?.map((t, i) => <span key={i} style={{ '--c': t.color }} className={i === H2.result?.winner ? 'win' : ''}>{t.name} · {t.alive ? `${t.alive} left` : 'out'}</span>)}</div>
              <div className="bx-over-go">
                {onRematch && <button type="button" className="bx-btn primary" onClick={onRematch} data-test="bichos-rematch">Revancha</button>}
                <button type="button" className="bx-btn" onClick={onExit}>Salir</button>
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="bx-teams">{H2.teams?.map((t, i) => (
        <div key={i} role="button" tabIndex={0} className={`bx-tb ${H2.team?.name === t.name && H2.phase !== 'over' ? 'now' : ''}${i === H2.mine ? ' mine' : ''}`} title={`${t.name}${i === H2.mine ? ' (your team)' : ''} · tap to look`} style={{ '--c': t.color }}
          onClick={() => peekTeam(i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); peekTeam(i); } }}>
          <span><b>{t.name}</b><em>{t.hp}</em></span>
          <i><i style={{ width: `${Math.min(100, t.max ? t.hp / t.max * 100 : 0)}%` }} /></i>
        </div>
      ))}</div>
      {H2.mode === 'live' ? (
        <div className="bx-pad" data-test="bichos-pad">
          <div className="bx-move">
            <button type="button" className={`bx-k sm${hl('jump')}`} disabled={!ctlNow || H2.roped} onPointerDown={() => push({ k: 'jp' })} aria-label="Jump"><span>⤴</span><small>Salto</small></button>
            <button type="button" className="bx-k sm" disabled={!ctlNow || H2.roped} onPointerDown={() => push({ k: 'bf' })} aria-label="Backflip"><span>↺</span><small>Mortal</small></button>
            <button type="button" className={`bx-k${hl('left')}`} disabled={!ctlNow} {...mv(-1)} aria-label={H2.roped ? 'Swing left' : 'Walk left'} data-test="bichos-left">◀</button>
            <button type="button" className={`bx-k${hl('right')}`} disabled={!ctlNow} {...mv(1)} aria-label={H2.roped ? 'Swing right' : 'Walk right'} data-test="bichos-right">▶</button>
          </div>
          <button type="button" className={`bx-weapon${hl('weapon')}`} onClick={() => { cancelCharge(); setMenu((x) => !x); }} disabled={!canAct || H2.roped} data-test="bichos-weapon" aria-label={`Weapon: ${w?.name}. Tap to change`}>
            <span className="bx-wi">{w?.icon}</span>
            <b>{w?.name}</b>
            <small>{H2.roped ? 'On the silk' : special === 'roach' ? 'On the loose' : ammoOf(weapon) === '∞' ? 'Change' : `×${ammoOf(weapon)} left`}</small>
          </button>
          <div className="bx-shoot">
            <div className="bx-aimk">
              <button type="button" className={`bx-k${hl('aim')}`} disabled={!ctlNow} {...aimBtn(1)} aria-label={H2.roped ? 'Climb' : 'Aim up'}>▲</button>
              <button type="button" className={`bx-k${hl('aim')}`} disabled={!ctlNow} {...aimBtn(-1)} aria-label={H2.roped ? 'Let out silk' : 'Aim down'}>▼</button>
            </div>
            <button type="button" ref={fireRef} className={`bx-fire ${H2.charging ? 'charging' : ''} ${H2.cancelAim ? 'cancel' : ''} ${H2.lastPower > 0 && canAct && w?.charge ? 'has-lp' : ''} ${special ? 'special' : ''}${hl('fire')}`} disabled={!fireOn}
              onPointerDown={(ev) => { if (ev.button > 0) { if (G.current?.charging) cancelCharge(); return; } try { ev.currentTarget.setPointerCapture?.(ev.pointerId); } catch { /* already gone */ } fireDown(ev.pointerType || 'touch'); watchRelease(ev.pointerId); }}
              onTouchStart={(ev) => { touchId.current = ev.changedTouches?.[0]?.identifier; }}
              onPointerMove={(ev) => { const g = G.current; if (!g?.charging || !fireRef.current) return; const r = fireRef.current.getBoundingClientRect(); const d = Math.hypot(ev.clientX - (r.left + r.width / 2), ev.clientY - (r.top + r.height / 2)); const out = d > Math.max(76, r.width * 0.9); if (out !== !!g.cancelAim) { g.cancelAim = out; setHud(hudOf(g)); } }}
              onPointerUp={() => { holdEnd.current?.(); fireUp(); }}
              onPointerCancel={() => { /* the browser took the touch (scroll, long-press, system gesture): keep charging; the window hears the release, or it auto-launches */ }}
              onContextMenu={(ev) => ev.preventDefault()} data-test="bichos-fire">
              {H2.charging && !H2.cancelAim && !special
                ? <><b className="bx-pw" aria-label="Power" /><small>let go</small></>
                : <><b>{fireLabel}</b>{fireSub && <small>{fireSub}</small>}</>}
            </button>
          </div>
        </div>
      ) : H2.mode === 'over' ? null : (
        <div className={`bx-watch bx-w-${H2.mode}`} data-test="bichos-watch">
          {H2.mode === 'replay' && H2.rep ? <>
            <div className="bx-w-main">
              <span className="bx-w-tag">▶ Replay {H2.rep.n} of {H2.rep.of}</span>
              <b style={{ color: H2.team?.color }}>{H2.team?.name}'s go{H2.rep.timeout ? ' (ran out of time)' : ''}</b>
            </div>
            <button type="button" className="bx-btn small" onClick={() => { const g = G.current; g.speed = g.speed === 1 ? 4 : 1; }} aria-label="Replay speed">{H2.speed === 1 ? '×4' : '×1'}</button>
            <button type="button" className="bx-btn small primary" onClick={() => { const g = G.current; hardReset(g); finishReplays(); }} data-test="bichos-skip">Skip{H2.rep.of > 1 ? ' all' : ''} ⏭</button>
          </> : H2.mode === 'sending' ? <div className="bx-w-main"><span className="bx-w-tag">Sending</span><b>Sending your go…</b></div>
            : H2.mode === 'idle' ? <>
              <div className="bx-w-main" data-test="bichos-waiting">
                <span className="bx-w-tag">Waiting on</span>
                <b style={{ color: H2.team?.color }}>{H2.waitingOn || H2.team?.name}</b>
                <small>{H2.deadline ? `Their go ends ${deadlineMST(H2.deadline)}${leftTxt ? ` · ${leftTxt}` : ''}.` : ''} You'll get a replay when they're done.</small>
              </div>
              <button type="button" className="bx-btn small" onClick={onExit}>Back</button>
            </> : <div className="bx-w-main"><b>Loading the islands…</b></div>}
        </div>
      )}
    </div>
  );
}

const NEXT = {
  bugzooka: 'Drag to aim · hold FUEGO, let go to fire',
  granada: 'Pick a fuse · aim · hold FUEGO to throw',
  pinata: 'Pick a fuse · aim · hold FUEGO to throw',
  platano: 'Pick a fuse · aim · hold FUEGO to throw',
  santa: 'Aim · hold FUEGO to throw. Then run, far',
  cucaracha: 'Face the enemy · tap FUEGO to let it loose',
  escopeta: 'Aim · tap FUEGO. You get two shots',
  chancla: 'Walk up close · aim · tap FUEGO to swat',
  dinamita: 'Tap FUEGO to drop it, then run',
  mina: 'Tap FUEGO to drop it, then run',
  seda: 'Aim at rock above · tap FUEGO to shoot silk',
  pasar: 'Tap FUEGO to skip your go',
};
/** "Wed 6:50 AM MST": the 24-hour deadline in Mountain time, where Tyler lives. */
function deadlineMST(ms) {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(ms)).replace(',', '');
  } catch { return new Date(ms).toLocaleString(); }
}
