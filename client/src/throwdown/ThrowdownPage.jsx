// Thorax Throwdown: a platform fighter for the barn's bugs. Title (with a CPU match playing behind it), pick your bug,
// fight the CPU, see who flew farthest. Runs entirely in the browser on server/throwdown/engine.js; the server only keeps
// your win/loss tally. No money, no bets, no XP.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api, useSession } from '../api.js';
import { navigate } from '../App.jsx';
import { createWorld, step, cpuInput, results, STAGES, CPU_LEVELS, FPS, FIGHTER_IDS, fighterSpec, ARCHETYPE_LABEL } from '../../../server/throwdown/engine.js';
import { ThrowdownScene } from './scene3d.js';
import { qualityPref, setQualityPref, startTier, studioEnv, sprite } from './gfx.js';
import { buildFighter, disposeFighter, fighterThumb, releaseThumbs, TEAM_HEX } from './fighter3d.js';
import { spriteOf, guestPortrait } from './guestArt.js';
import { Controls } from './controls.js';
import { sfx, unlock, muted, setMuted } from './sfx.js';
import { buzz } from '../bichos/haptics.js';
import * as THREE from 'three';
import './throwdown.css';

export const GAME_NAME = 'Thorax Throwdown';
const PREFS = 'tt.prefs';
const loadPrefs = () => { try { return JSON.parse(localStorage.getItem(PREFS)) || {}; } catch { return {}; } };
const savePrefs = (p) => { try { localStorage.setItem(PREFS, JSON.stringify(p)); } catch { /* private mode */ } };
const debugOn = () => { try { return localStorage.getItem('tt.debug') === '1'; } catch { return false; } };
const CPU_NAMES = ['El Chapulín', 'Señor Mosca', 'La Polilla'];
const localCard = (sp) => { const s = fighterSpec(sp); return { sp: s.sp, species: s.species, name: s.guest ? s.name : s.species, guest: !!s.guest, arch: s.arch, archLabel: ARCHETYPE_LABEL[s.arch], jumps: s.jumps + 1, power: Math.round(s.dmgMul * 100), speed: Math.round(s.run * 1000), weight: s.weight, moves: s.moves }; };
const touchy = () => typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window);
const pctColor = (p) => (p < 35 ? '#ffffff' : p < 70 ? '#ffe27a' : p < 110 ? '#ff9a3a' : p < 150 ? '#ff4b3a' : '#d01030');

function useFullscreenClass() {
  useEffect(() => { const el = document.documentElement; el.classList.add('tt-on'); return () => { el.classList.remove('tt-on'); releaseThumbs(); }; }, []);
}
function goFull() {
  if (!touchy()) return;
  try { const el = document.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.then?.(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch?.(() => {}); } catch { /* not allowed */ }
}

// ---------------------------------------------------------------- a bug on a turntable (select preview, results)
function Turntable({ sp, variety = null, team = 0, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current; if (!canvas) return undefined;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); } catch { return undefined; }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    const scene = new THREE.Scene();
    scene.environment = studioEnv(renderer); scene.environmentIntensity = 0.75;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x5a4a6a, 1.0));
    const key = new THREE.DirectionalLight(0xfff1d6, 2.6); key.position.set(2, 4, 3); scene.add(key);
    const rim = new THREE.DirectionalLight(new THREE.Color(TEAM_HEX[team % 4]), 3.2); rim.position.set(-3, 1.5, -2.5); scene.add(rim);
    const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
    const g = buildFighter(sp, { team, variety, outline: false }); g.userData.collar.visible = false; scene.add(g);
    // a soft contact shadow and a glowing team ring on the floor
    const shadowM = new THREE.MeshBasicMaterial({ map: sprite('soft'), color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), shadowM); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002; scene.add(shadow);
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), new THREE.MeshBasicMaterial({ map: sprite('ring'), color: new THREE.Color(TEAM_HEX[team % 4]).multiplyScalar(1.3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.005; scene.add(disc);
    const h = g.userData.h;
    let raf = 0, t = 0;
    const size = () => { const r = canvas.getBoundingClientRect(); const lines = Math.min(520, (r.height || 200) * Math.min(2, window.devicePixelRatio || 1)); renderer.setPixelRatio(lines / Math.max(1, r.height)); renderer.setSize(r.width, r.height, false); cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix(); };
    size();
    const ro = new ResizeObserver(size); ro.observe(canvas);
    const loop = () => {
      t += 1; g.rotation.y = g.userData.sprite ? Math.sin(t / 90) * 0.28 : Math.PI / 2 - 0.5 + Math.sin(t / 90) * 0.9; g.userData.pivot.position.y = h / 2 + Math.abs(Math.sin(t / 22)) * 0.04; g.userData.sprite?.set('idle', g.userData.model ? 0.45 : 1);
      const A = g.userData.anim; A.uTime.value = t; A.uGait.value = t * 0.05; A.uStride.value = 0.02; A.uLift.value = 0.015; g.scale.set(1, 1 + Math.sin(t * 0.1) * 0.02, 1);
      const d = 3.3 * Math.max(1, 1.35 / Math.max(0.3, cam.aspect)); cam.position.set(0, h * 0.6 + 0.85 * d / 3.3, d); cam.lookAt(0, h * 0.42, 0);
      renderer.render(scene, cam); raf = requestAnimationFrame(loop);
    };
    loop();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); disposeFighter(g); shadowM.dispose(); disc.material.dispose(); renderer.dispose(); renderer.forceContextLoss?.(); };
  }, [sp, team, JSON.stringify(variety)]); // eslint-disable-line react-hooks/exhaustive-deps
  // a fresh canvas per bug: the old one's context is released on cleanup and can't be reused
  return <canvas key={`${sp}|${team}|${JSON.stringify(variety)}`} ref={ref} className={`tt-turn ${className}`} aria-hidden="true" />;
}

function Thumb({ sp, variety = null }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let dead = false;
    const go = () => { if (dead) return; if (spriteOf(sp)) guestPortrait(sp).then((u) => { if (!dead) setUrl(u); }); else setUrl(fighterThumb(sp, { variety })); };
    const id = (window.requestIdleCallback || ((f) => setTimeout(f, 16)))(go);
    return () => { dead = true; (window.cancelIdleCallback || clearTimeout)(id); };
  }, [sp, JSON.stringify(variety)]); // eslint-disable-line react-hooks/exhaustive-deps
  return url ? <img src={url} alt="" className="tt-thumb" draggable="false" /> : <span className="tt-thumb tt-thumb-wait" />;
}

// ---------------------------------------------------------------- the match
function Match({ setup, onDone, onQuit, attract = false }) {
  const canvasRef = useRef(null), hudRef = useRef(null), tagsRef = useRef(null), stickRef = useRef(null), cstickRef = useRef(null), zoneRef = useRef(null);
  const [phase, setPhase] = useState(attract ? 'play' : 'count');
  const [count, setCount] = useState(3);
  const [paused, setPaused] = useState(false);
  const sceneRef = useRef(null);
  const pausedRef = useRef(false); pausedRef.current = paused;
  const ctl = useRef(null);
  const [showPad] = useState(() => !attract && touchy());
  const [, force] = useState(0);
  const worldRef = useRef(null);
  const restart = useRef(0);
  const [gen, setGen] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    const world = createWorld({ stage: setup.stage, stocks: setup.stocks, seed: (Date.now() & 0xffff) + gen, fighters: setup.fighters.map((f, i) => ({ sp: f.sp, name: f.name, level: f.level, cpu: f.cpu, team: i })) });
    worldRef.current = world;
    let scene;
    try { scene = sceneRef.current = new ThrowdownScene(canvas, world, { fighters: setup.fighters, shiftX: attract ? 0.42 : 0 }); } catch (e) { console.error('[throwdown] webgl', e); return undefined; }
    const controls = attract ? null : new Controls();
    ctl.current = controls;
    if (controls) controls.onCstick = (s) => { const el = cstickRef.current; if (!el) return; el.classList.toggle('on', !!s); el.style.setProperty('--dx', `${s?.dx || 0}px`); el.style.setProperty('--dy', `${s?.dy || 0}px`); };
    if (controls) controls.onStick = (s) => { const el = stickRef.current; if (!el) return; if (!s) { el.classList.remove('on'); return; } el.classList.add('on'); el.style.setProperty('--ox', `${s.ox}px`); el.style.setProperty('--oy', `${s.oy}px`); el.style.setProperty('--dx', `${s.dx}px`); el.style.setProperty('--dy', `${s.dy}px`); };
    const size = () => { const r = canvas.getBoundingClientRect(); scene.setSize(r.width, r.height); };
    size();
    const ro = new ResizeObserver(size); ro.observe(canvas);
    window.addEventListener('orientationchange', size);
    const dbg = debugOn() && !attract;
    if (dbg) window.__tt = { world, override: [], scene, step: (n = 1) => { for (let k = 0; k < n; k++) tick(); } };
    let raf = 0, last = performance.now(), acc = 0, countF = attract ? -1 : 0, overF = -1;
    const hud = hudRef.current, tags = tagsRef.current;
    const prevPct = world.fighters.map(() => -1), prevStocks = world.fighters.map(() => -1);
    const tick = () => {
      const inputs = world.fighters.map((f, i) => {
        if (dbg && window.__tt.override[i]) { const o = window.__tt.override[i]; return typeof o === 'function' ? o(world) : o; }
        return f.cpu ? cpuInput(world, i, setup.level) : (controls ? controls.read() : cpuInput(world, i, 2));
      });
      step(world, inputs);
      scene.onEvents(world.events);
      if (!attract) for (const e of world.events) {
        const mine = world.fighters[e.i] && !world.fighters[e.i].cpu;
        if (e.k === 'hit') { sfx.hit(e.dmg, e.launch); if (mine || !world.fighters[e.by]?.cpu) buzz(e.launch ? 'fire' : 'tick'); }
        else if (e.k === 'shieldhit') sfx.shield();
        else if (e.k === 'shieldbreak') sfx.shieldBreak();
        else if (e.k === 'jump') sfx.jump(e.double);
        else if (e.k === 'land' && e.hard) sfx.land();
        else if (e.k === 'proj') sfx.proj();
        else if (e.k === 'move') sfx.whiff();
        else if (e.k === 'grab') { sfx.shield(); if (mine) buzz('press'); }
        else if (e.k === 'tech') { sfx.jump(false); if (mine) buzz('press'); }
        else if (e.k === 'ko') { sfx.ko(); buzz(mine ? 'cancel' : 'full'); }
      }
    };
    const paint = () => {
      // HUD numbers only touch the DOM when they change
      world.fighters.forEach((f, i) => {
        const card = hud?.children[i]; if (!card) return;
        const p = Math.floor(f.pct);
        if (p !== prevPct[i]) {
          const el = card.querySelector('.tt-pct b'); if (el) { el.textContent = String(p); el.parentElement.style.color = pctColor(p); }
          if (prevPct[i] >= 0 && p > prevPct[i]) { card.classList.remove('hit'); void card.offsetWidth; card.classList.add('hit'); }
          prevPct[i] = p;
        }
        if (f.stocks !== prevStocks[i]) { [...card.querySelectorAll('.tt-stock i')].forEach((d, k) => d.classList.toggle('gone', k >= f.stocks)); card.classList.toggle('out', f.out); prevStocks[i] = f.stocks; }
        // name tag + off-screen bubble
        const tag = tags?.children[i]; if (!tag) return;
        const hidden = f.out || f.state === 'dead';
        const s = scene.toScreen(f.x, f.y + 1.25);
        const W = scene.w, H = scene.h, off = s.x < 8 || s.x > W - 8 || s.y < 8 || s.y > H - 8;
        tag.style.display = hidden ? 'none' : '';
        if (!hidden) {
          const cx = Math.max(34, Math.min(W - 34, s.x)), cy = Math.max(34, Math.min(H - 34, s.y));
          tag.classList.toggle('off', off);
          tag.style.transform = `translate(${off ? cx : s.x}px, ${off ? cy : s.y}px)`;
          if (off) tag.style.setProperty('--ang', `${Math.atan2(s.y - cy, s.x - cx)}rad`);
        }
      });
      const ring = hud?.parentElement?.querySelector('.tt-clock');
      if (ring && world.timeLeft != null) { const secs = Math.ceil(world.timeLeft / FPS); ring.style.setProperty('--tf', String(world.timeLeft / (5 * 60 * FPS))); const tx = ring.querySelector('b'); const v = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`; if (tx && tx.textContent !== v) tx.textContent = v; ring.classList.toggle('low', secs <= 30); }
      else if (ring && world.suddenDeath) { ring.classList.add('sd'); const tx = ring.querySelector('b'); if (tx) tx.textContent = 'SD'; }
    };
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const dtMs = Math.max(0, Math.min(100, now - last)); last = now;
      if (pausedRef.current) { scene.frame(0); return; }
      if (countF >= 0) {
        countF += dtMs;
        const n = 3 - Math.floor(countF / 700);
        if (n !== restart.current) { restart.current = n; if (n >= 0) { setCount(n); sfx.count(n === 0); } }
        if (countF >= 2800) { countF = -1; setPhase('play'); }
        scene.frame(dtMs / (1000 / 60)); paint(); return;
      }
      if (dbg && window.__tt?.hold) { scene.frame(0); paint(); return; } // test hook: freeze on a moment
      acc += dtMs;
      let n = 0;
      while (acc >= 1000 / FPS && n < 5 && !(dbg && window.__tt?.hold)) { if (!world.over) tick(); acc -= 1000 / FPS; n++; }
      if (n >= 5) acc = 0;
      scene.frame(dtMs / (1000 / 60));
      paint();
      if (world.over && overF < 0 && !(dbg && window.__tt?.hold)) {
        overF = now;
        if (attract) { setTimeout(() => setGen((g) => g + 1), 1200); }
        else { setPhase('over'); sfx.game(); buzz('turn'); setTimeout(() => onDone(results(world), world), 2000); }
      }
    };
    raf = requestAnimationFrame(loop);
    const key = (e) => { if (!attract && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); setPaused((p) => !p); } };
    window.addEventListener('keydown', key);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('orientationchange', size); window.removeEventListener('keydown', key); controls?.dispose(); scene.dispose(); if (dbg) delete window.__tt; };
  }, [gen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (paused) ctl.current?.releaseAll(); }, [paused]);
  const fighters = setup.fighters;
  const btn = (name, label, cls) => (
    <button type="button" className={`tt-btn ${cls}`} aria-label={label} data-test={`tt-${name}`}
      onPointerDown={(e) => { e.preventDefault(); ctl.current?.btnDown(name, e); e.currentTarget.classList.add('down'); }}
      onPointerMove={(e) => ctl.current?.btnMove(name, e)}
      onPointerUp={(e) => { ctl.current?.btnUp(name, e); e.currentTarget.classList.remove('down'); }}
      onPointerCancel={(e) => { ctl.current?.btnUp(name, e); e.currentTarget.classList.remove('down'); }}
      onContextMenu={(e) => e.preventDefault()}>
      <span>{label}</span>
    </button>
  );
  return (
    <div className={`tt-match${attract ? ' attract' : ''}${showPad ? ' pad' : ''}`} data-test={attract ? 'tt-attract' : 'tt-match'} onContextMenu={(e) => e.preventDefault()}>
      <canvas ref={canvasRef} className="tt-canvas" />
      {!attract && <>
        <div className="tt-tags" ref={tagsRef} aria-hidden="true">
          {fighters.map((f, i) => <div key={i} className="tt-tag" style={{ '--tc': TEAM_HEX[i % 4] }}><span>{f.cpu ? (fighters.filter((x) => x.cpu).length > 1 ? `CPU${i}` : 'CPU') : 'P1'}</span><i /></div>)}
        </div>
        <div className="tt-top">
          <button type="button" className="tt-icon" aria-label="Pause" data-test="tt-pause" onClick={() => setPaused(true)}><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="5" y="4" width="3.4" height="12" rx="1" /><rect x="11.6" y="4" width="3.4" height="12" rx="1" /></svg></button>
          <div className="tt-clock" data-test="tt-clock"><b>5:00</b></div>
          <span className="tt-stage-name">{STAGES[setup.stage]?.name}</span>
        </div>
        <div className="tt-hud" ref={hudRef} data-test="tt-hud">
          {fighters.map((f, i) => (
            <div key={i} className="tt-card" style={{ '--tc': TEAM_HEX[i % 4] }} data-test={`tt-card-${i}`}>
              <Thumb sp={f.sp} variety={f.variety} />
              <div className="tt-card-txt">
                <div className="tt-pct"><b>0</b><small>%</small></div>
                <div className={`tt-card-name${f.name.length > 12 ? ' long' : ''}`}>{f.name}</div>
                <div className="tt-stock">{Array.from({ length: setup.stocks }, (_, k) => <i key={k} />)}</div>
              </div>
            </div>
          ))}
        </div>
        {showPad && (
          <div className="tt-pad">
            <div className="tt-zone" ref={zoneRef} data-test="tt-stick-zone"
              onPointerDown={(e) => { e.preventDefault(); ctl.current?.stickDown(e, zoneRef.current); }}
              onPointerMove={(e) => ctl.current?.stickMove(e, zoneRef.current)}
              onPointerUp={(e) => ctl.current?.stickUp(e)} onPointerCancel={(e) => ctl.current?.stickUp(e)}>
              <div className="tt-stick" ref={stickRef}><span className="tt-stick-base" /><span className="tt-stick-nub" /></div>
            </div>
            <div className="tt-cstick" ref={cstickRef} role="button" aria-label="C-stick: flick for a smash or aerial, hold to charge" data-test="tt-cstick"
              onPointerDown={(e) => { e.preventDefault(); ctl.current?.cstickDown(e, e.currentTarget); }}
              onPointerMove={(e) => ctl.current?.cstickMove(e)}
              onPointerUp={(e) => ctl.current?.cstickUp(e)} onPointerCancel={(e) => ctl.current?.cstickUp(e)}
              onContextMenu={(e) => e.preventDefault()}>
              <span className="tt-cstick-nub">C</span>
            </div>
            <div className="tt-btns">
              {btn('grab', 'Grab', 'g')}
              {btn('attack', 'A', 'a')}
              {btn('special', 'B', 'b')}
              {btn('jump', 'Jump', 'j')}
              {btn('shield', 'Guard', 's')}
            </div>
          </div>
        )}
        {phase === 'count' && <div className="tt-banner count" key={count} data-test="tt-count">{count > 0 ? count : 'GO!'}</div>}
        {phase === 'over' && <div className="tt-banner game" data-test="tt-game">GAME!</div>}
        {paused && (
          <div className="tt-pause" role="dialog" aria-label="Paused" data-test="tt-paused">
            <h2>Paused</h2>
            <button type="button" className="tt-cta" onClick={() => setPaused(false)} autoFocus>Resume</button>
            <button type="button" className="tt-ghost" onClick={() => { setPaused(false); setPhase('count'); setGen((g) => g + 1); }}>Restart</button>
            <button type="button" className="tt-ghost" onClick={onQuit}>Quit to bug select</button>
            <button type="button" className="tt-link" onClick={() => { setMuted(!muted()); force((n) => n + 1); }}>{muted() ? 'Sound off' : 'Sound on'}</button>
            <button type="button" className="tt-link" data-test="tt-quality" onClick={() => {
              const order = ['auto', 'high', 'medium', 'low'], next = order[(order.indexOf(qualityPref()) + 1) % order.length];
              setQualityPref(next); sceneRef.current?.setTier(next === 'auto' ? startTier() : next); if (sceneRef.current) sceneRef.current.auto = next === 'auto';
              force((n) => n + 1);
            }}>Graphics: {qualityPref() === 'auto' ? `Auto (${sceneRef.current?.tierName || startTier()})` : qualityPref()[0].toUpperCase() + qualityPref().slice(1)}</button>
          </div>
        )}
      </>}
    </div>
  );
}

// ---------------------------------------------------------------- screens
function HowTo({ onClose }) {
  return (
    <div className="tt-sheet" role="dialog" aria-label="How to play" data-test="tt-howto" onClick={onClose}>
      <div className="tt-sheet-in" onClick={(e) => e.stopPropagation()}>
        <h2>How to play</h2>
        <p className="tt-rule">Every hit adds damage. The higher your %, the farther the next one sends you. Knock the other bug past the edge of the screen to take a stock. Last bug with stocks wins.</p>
        <div className="tt-keys">
          <div><h3>Phone</h3>
            <dl><dt>Left thumb</dt><dd>Move. Flick down to drop or fast-fall</dd><dt>A</dt><dd>Attack. Swipe it, or flick + A, to smash. Hold to charge</dd><dt>B</dt><dd>Special: neutral spit, side lunge, up recovery, down stomp</dd><dt>Jump</dt><dd>Tap for a short hop, hold for full. Again in the air</dd><dt>Guard</dt><dd>Shield. With a direction: roll or dodge</dd><dt>C ring</dt><dd>Upper left. Flick it for a smash (in the air: that aerial). Hold to charge</dd><dt>Grab</dt><dd>Grab, then A to pummel or push a direction to throw</dd></dl></div>
          <div><h3>Keyboard</h3>
            <dl><dt>WASD / arrows</dt><dd>Move</dd><dt>J</dt><dd>Attack (tap a direction + J to smash)</dd><dt>K</dt><dd>Special</dd><dt>Space</dt><dd>Jump</dd><dt>L / Shift</dt><dd>Guard</dd><dt>U</dt><dd>Smash in the held direction</dd><dt>T F G H</dt><dd>C-stick: smash / aerial that way (numpad 8 4 2 6 too)</dd><dt>O / E</dt><dd>Grab</dd><dt>Esc</dt><dd>Pause</dd></dl></div>
        </div>
        <p className="tt-rule small">Fall near a ledge and you grab it. From there: up to climb, Jump to hop, A to attack, Guard to roll on. Press Guard just before you hit the floor while tumbling to tech back up. Gamepad: right stick is the C-stick, bumpers grab, triggers guard.</p>
        <button type="button" className="tt-cta" onClick={onClose}>Got it</button>
      </div>
    </div>
  );
}

function Title({ data, onPlay, attractSetup }) {
  const [how, setHow] = useState(false);
  const r = data?.record;
  return (
    <div className="tt-title" data-test="tt-title">
      <Match setup={attractSetup} attract onDone={() => {}} onQuit={() => {}} />
      <div className="tt-title-veil" />
      <button type="button" className="tt-back" onClick={() => navigate('/?tab=games')} aria-label="Back to the Academy">← Academy</button>
      <div className="tt-title-in">
        <h1 className="tt-word"><span>Thorax</span><span>Throwdown</span></h1>
        <p className="tt-tag-line">Barn bugs. Floating planks. Knock them off the screen.</p>
        <div className="tt-title-go">
          <button type="button" className="tt-cta big" onClick={onPlay} data-test="tt-play">Play</button>
          <button type="button" className="tt-ghost" onClick={() => setHow(true)} data-test="tt-howto-btn">How to play</button>
        </div>
        {r && (r.w + r.l > 0) && <p className="tt-record" data-test="tt-record">vs CPU <b>{r.w}–{r.l}</b>{r.best ? <> · fastest win <b>{Math.floor(r.best / 60)}:{String(r.best % 60).padStart(2, '0')}</b></> : null}</p>}
      </div>
      {how && <HowTo onClose={() => setHow(false)} />}
    </div>
  );
}

const Bars = ({ c }) => {
  const rows = [['Power', (c.power - 85) / 45], ['Speed', (c.speed - 90) / 60], ['Weight', (c.weight - 90) / 70], ['Jumps', (c.jumps - 1) / 3]];
  return <div className="tt-bars">{rows.map(([k, v]) => <div key={k}><span>{k}</span><i><b style={{ width: `${Math.round(Math.max(0.08, Math.min(1, v)) * 100)}%` }} /></i></div>)}</div>;
};

function Select({ data, prefs, onBack, onFight }) {
  const mine = data?.mine || [];
  const roster = data?.roster?.length ? data.roster : FIGHTER_IDS.map(localCard);
  const [tab, setTab] = useState('all'); // everyone, guests first: the bug you brought is still picked for you
  const find = (key) => (key && (key.startsWith('own:') ? mine[Number(key.slice(4))] : roster.find((c) => c.sp === key))) || null;
  const [p1, setP1] = useState(() => (find(prefs.p1) ? prefs.p1 : mine.length ? 'own:0' : roster[0].sp));
  const [cpuSp, setCpuSp] = useState(prefs.cpu && roster.find((c) => c.sp === prefs.cpu) ? prefs.cpu : 'random');
  const [picking, setPicking] = useState('p1');
  const [foes, setFoes] = useState(prefs.foes || 1);
  const [level, setLevel] = useState(prefs.level || 2);
  const [stage, setStage] = useState(prefs.stage && STAGES[prefs.stage] ? prefs.stage : 'starhive');
  const [stocks, setStocks] = useState(prefs.stocks || 3);
  const me = find(p1) || roster[0];
  const shown = picking === 'p1' ? me : cpuSp === 'random' ? null : roster.find((c) => c.sp === cpuSp);
  const cycle = (arr, v) => arr[(arr.indexOf(v) + 1) % arr.length];
  const stageIds = Object.keys(STAGES);
  const list = tab === 'mine' ? mine.map((c, i) => ({ ...c, key: `own:${i}` })) : roster.map((c) => ({ ...c, key: c.sp }));
  // Pages instead of scrolling: as many whole tiles as fit the grid at this size (phone portrait, short landscape, desktop).
  const gridRef = useRef(null);
  const [fit, setFit] = useState({ cols: 4, rows: 3 });
  const [page, setPage] = useState(0);
  useEffect(() => {
    const el = gridRef.current; if (!el) return undefined;
    const measure = () => {
      const cs = getComputedStyle(el);
      const gapX = parseFloat(cs.columnGap) || 6, gapY = parseFloat(cs.rowGap) || 6;
      const w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const h = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const narrow = window.innerWidth < 600, short = window.innerHeight <= 460;
      const minW = narrow ? 84 : short ? 76 : 112, minH = narrow ? 104 : short ? 66 : 120;
      const cols = Math.max(2, Math.floor((w + gapX) / (minW + gapX)));
      const rows = Math.max(1, Math.floor((h + gapY) / (minH + gapY)));
      setFit((f) => (f.cols === cols && f.rows === rows ? f : { cols, rows }));
    };
    const ro = new ResizeObserver(measure); ro.observe(el); measure();
    return () => ro.disconnect();
  }, []);
  const entries = [...(picking === 'cpu' ? [{ random: true, key: 'random' }] : []), ...list];
  const perPage = Math.max(1, fit.cols * fit.rows);
  const pages = Math.max(1, Math.ceil(entries.length / perPage));
  const cur = Math.min(page, pages - 1);
  const pageItems = entries.slice(cur * perPage, cur * perPage + perPage);
  const pick = (c) => { sfx.tick(); if (picking === 'p1') setP1(c.key); else setCpuSp(c.sp); };
  const fight = () => {
    unlock(); goFull();
    const pool = roster.filter((c) => c.sp !== me.sp);
    const cpus = Array.from({ length: foes }, (_, k) => {
      const c = cpuSp !== 'random' && k === 0 ? roster.find((x) => x.sp === cpuSp) : pool[Math.floor(Math.random() * pool.length)];
      return { sp: c.sp, name: c.guest ? c.name : foes > 1 ? CPU_NAMES[k] : c.species || c.name, cpu: true, level: 1 };
    });
    savePrefs({ p1, cpu: cpuSp, foes, level, stage, stocks });
    onFight({ stage, stocks, level, fighters: [{ sp: me.sp, name: me.name, level: me.level || 1, variety: me.variety || null, own: !!me.own }, ...cpus] });
  };
  return (
    <div className="tt-sel" data-test="tt-select">
      <header className="tt-sel-head">
        <button type="button" className="tt-back inline" onClick={onBack} aria-label="Back">←</button>
        <div className="tt-tabs" role="tablist">
          {mine.length > 0 && <button type="button" role="tab" aria-selected={tab === 'mine'} onClick={() => setTab('mine')} data-test="tt-tab-mine">Your barn <small>{mine.length}</small></button>}
          <button type="button" role="tab" aria-selected={tab === 'all'} onClick={() => setTab('all')} data-test="tt-tab-all">All fighters <small>{roster.length}</small></button>
        </div>
        <div className="tt-who" role="group" aria-label="Choosing for">
          <button type="button" aria-pressed={picking === 'p1'} onClick={() => setPicking('p1')} style={{ '--tc': TEAM_HEX[0] }} data-test="tt-pick-p1">P1</button>
          <button type="button" aria-pressed={picking === 'cpu'} onClick={() => setPicking('cpu')} style={{ '--tc': TEAM_HEX[1] }} data-test="tt-pick-cpu">CPU</button>
        </div>
      </header>
      <div className="tt-sel-body">
      <div className="tt-gridcol">
        <div className="tt-grid" role="listbox" aria-label="Fighters" data-test="tt-grid" ref={gridRef} style={{ '--cols': fit.cols, '--rows': fit.rows }}>
          {pageItems.map((c) => {
            if (c.random) return <button type="button" role="option" aria-selected={cpuSp === 'random'} className="tt-tile rnd" onClick={() => setCpuSp('random')} data-test="tt-random" key="random"><span className="tt-thumb tt-q">?</span><span className="tt-tile-name">Random</span></button>;
            const sel = picking === 'p1' ? c.key === p1 || (c.sp === me.sp && !c.own && !me.own && tab === 'all') : c.sp === cpuSp;
            return (
              <button type="button" role="option" aria-selected={!!sel} key={c.key} className="tt-tile" onClick={() => pick(c)} style={{ '--tc': TEAM_HEX[picking === 'p1' ? 0 : 1] }} data-test="tt-tile">
                <Thumb sp={c.sp} variety={c.variety} />
                <span className="tt-tile-name">{c.name}</span>
                {c.own && <span className="tt-lv">Lv {c.level}</span>}
              </button>
            );
          })}
        </div>
        {pages > 1 && <div className="tt-pager" data-test="tt-pager">
          <button type="button" onClick={() => setPage((cur + pages - 1) % pages)} aria-label="Previous page" data-test="tt-page-prev">‹</button>
          <span data-test="tt-page-label">{cur + 1} / {pages}</span>
          <button type="button" onClick={() => setPage((cur + 1) % pages)} aria-label="Next page" data-test="tt-page-next">›</button>
        </div>}
      </div>
        <aside className="tt-prev" style={{ '--tc': TEAM_HEX[picking === 'p1' ? 0 : 1] }} data-test="tt-preview">
          {shown ? <>
            <Turntable sp={shown.sp} variety={shown.variety} team={picking === 'p1' ? 0 : 1} />
            <div className="tt-prev-txt">
              <span className="tt-kicker">{picking === 'p1' ? 'P1' : 'CPU'} · {shown.archLabel}{shown.own ? ` · Lv ${shown.level}` : ''}</span>
              <h2>{shown.name}</h2>
              {(shown.own || shown.guest) && shown.name !== shown.species && <span className="tt-sci">{shown.species}</span>}
              <Bars c={shown} />
              {shown.moves?.length > 0 && <p className="tt-moves">{shown.moves.join(' · ')}</p>}
            </div>
          </> : <div className="tt-prev-rnd"><span className="tt-q big">?</span><h2>Random bug</h2><p>Someone from the barn. You'll find out.</p></div>}
        </aside>
      </div>
      <footer className="tt-sel-foot">
        <button type="button" className="tt-chip" onClick={() => setFoes(cycle([1, 2, 3], foes))} data-test="tt-foes"><small>Opponents</small><b>{foes === 1 ? '1 CPU' : `${foes} CPUs`}</b></button>
        <button type="button" className="tt-chip" onClick={() => setLevel(cycle([1, 2, 3], level))} data-test="tt-level"><small>CPU level</small><b>{CPU_LEVELS[level].name}</b></button>
        <button type="button" className="tt-chip wide" onClick={() => setStage(cycle(stageIds, stage))} data-test="tt-stage"><small>Stage</small><b>{STAGES[stage].name}</b></button>
        <button type="button" className="tt-chip" onClick={() => setStocks(cycle([1, 2, 3, 4, 5], stocks))} data-test="tt-stocks"><small>Stocks</small><b>{stocks}</b></button>
        <button type="button" className="tt-cta fight" onClick={fight} data-test="tt-fight">Fight</button>
      </footer>
    </div>
  );
}

function Results({ res, setup, saved, onRematch, onSelect }) {
  const win = res.find((r) => r.won) || res[0];
  const youWon = !win.cpu;
  const secs = Math.round((res.frames || 0) / FPS);
  return (
    <div className="tt-res" data-test="tt-results" style={{ '--tc': TEAM_HEX[win.i % 4] }}>
      <div className="tt-res-hero">
        <Turntable sp={win.sp} variety={setup.fighters[win.i]?.variety} team={win.i} className="big" />
        <div className="tt-res-head">
          <span className="tt-kicker">{youWon ? 'You win' : 'The CPU wins'}</span>
          <h1>{win.name}</h1>
          <span className="tt-sub">{STAGES[setup.stage]?.name} · {setup.stocks} {setup.stocks === 1 ? 'stock' : 'stocks'}{secs ? ` · ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` : ''}</span>
        </div>
      </div>
      <div className="tt-res-side">
        <table className="tt-table">
          <thead><tr><th /><th>KOs</th><th>Falls</th><th>Dealt</th><th>Best hit</th></tr></thead>
          <tbody>
            {res.map((r) => (
              <tr key={r.i} className={r.won ? 'won' : ''} style={{ '--tc': TEAM_HEX[r.i % 4] }}>
                <th><span className="tt-dot" />{r.cpu ? 'CPU' : 'P1'} <em>{r.name}</em></th>
                <td>{r.kos}</td><td>{r.falls}</td><td>{r.dealt}%</td><td>{r.biggest}%</td>
              </tr>
            ))}
          </tbody>
        </table>
        {saved?.record && <p className="tt-record">vs CPU <b>{saved.record.w}–{saved.record.l}</b></p>}
        <div className="tt-res-go">
          <button type="button" className="tt-cta" onClick={onRematch} data-test="tt-rematch" autoFocus>Rematch</button>
          <button type="button" className="tt-ghost" onClick={onSelect} data-test="tt-change">Change bugs</button>
        </div>
      </div>
    </div>
  );
}

function Rotate({ off = false }) {
  return <div className={`tt-rotate${off ? ' off' : ''}`} aria-live="polite"><svg viewBox="0 0 48 48" aria-hidden="true"><rect x="14" y="6" width="20" height="36" rx="4" /><path d="M8 30 a16 16 0 0 0 14 12" /><path d="M20 44 l2-2 -2-2" /></svg><p>Turn your phone sideways</p></div>;
}

export default function ThrowdownPage() {
  useFullscreenClass();
  const { me } = useSession();
  const [data, setData] = useState(null);
  const [screen, setScreen] = useState('title');
  const [setup, setSetup] = useState(null);
  const [res, setRes] = useState(null);
  const [saved, setSaved] = useState(null);
  const [round, setRound] = useState(0);
  const prefs = useMemo(loadPrefs, [screen]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let dead = false;
    if (!me) { setData(null); return undefined; }
    api('GET', '/throwdown').then((d) => { if (!dead) setData(d); }).catch(() => {});
    return () => { dead = true; };
  }, [me?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const attractSetup = useMemo(() => {
    const pool = FIGHTER_IDS; const a = fighterSpec(pool[Math.floor(Math.random() * pool.length)]), b = fighterSpec(pool[Math.floor(Math.random() * pool.length)]);
    const ids = Object.keys(STAGES); const stage = ids[Math.floor(Math.random() * ids.length)];
    return { stage, stocks: 2, level: 3, fighters: [{ sp: a.sp, name: a.name, cpu: true }, { sp: b.sp, name: b.name, cpu: true }] };
  }, []);
  const done = (r, world) => {
    const out = Object.assign(r, { frames: world.frame });
    setRes(out); setScreen('results'); setSaved(null);
    const you = r.find((x) => !x.cpu);
    if (me && you) api('POST', '/throwdown/result', { won: you.won, kos: you.kos, falls: you.falls, secs: Math.round(world.frame / FPS) }).then(setSaved).catch(() => {});
  };
  return (
    <div className="tt-root" data-test="throwdown">
      {screen === 'title' && <Title data={data} attractSetup={attractSetup} onPlay={() => { unlock(); setScreen('select'); }} />}
      {screen === 'select' && <Select data={data} prefs={prefs} onBack={() => setScreen('title')} onFight={(s) => { setSetup(s); setRound((n) => n + 1); setScreen('match'); }} />}
      {screen === 'match' && setup && <Match key={round} setup={setup} onDone={done} onQuit={() => setScreen('select')} />}
      {screen === 'results' && res && <Results res={res} setup={setup} saved={saved} onRematch={() => { setRound((n) => n + 1); setScreen('match'); }} onSelect={() => setScreen('select')} />}
      <Rotate off={screen !== 'match'} />
    </div>
  );
}
