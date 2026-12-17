import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChamberScene } from './moriaChamber.js';
import { DEATH, ambushLine, PLAYER_HP, MORIA_INSCRIPTION, MORIA_SMALL_PRINT, MORIA_HINT } from './moria.js';
import './moria.css';

// Behind the Doors of Durin (moria.js): the Chamber of Mazarbul. Walk about, admire the tomb, leave the way you came
// in. Or knock the skeleton into the well. The shift keeps running on the server the whole time and nothing in
// here calls the mine API: the goblins kill you as a cutscene and you wake up outside the door.
export default function MoriaChamber({ onExit, elapsedMs, audio, reduceMotion = false, lowFlash = false, Pad }) {
  const canvas = useRef(null), sceneRef = useRef(null), wakeRef = useRef(null);
  const [aim, setAim] = useState(false);
  const [line, setLine] = useState('');
  const [phase, setPhase] = useState('calm');
  const [hurt, setHurt] = useState(0);
  const [flash, setFlash] = useState(0);
  const [dead, setDead] = useState(false);
  const [card, setCard] = useState(true);
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem('bba.moria.muted') === '1'; } catch { return false; } });
  const exitRef = useRef(onExit); exitRef.current = onExit;
  useEffect(() => { audio?.setMuted(muted); try { localStorage.setItem('bba.moria.muted', muted ? '1' : '0'); } catch { /* private mode */ } }, [muted]);
  useEffect(() => {
    let drums = 0, left = false;
    const leave = (how) => { if (left) return; left = true; exitRef.current?.(how); };
    const scene = new ChamberScene(canvas.current, {
      reduceMotion, lowFlash, seed: (Date.now() & 0xffff) + 1,
      onEvent: (e, a) => {
        if (e === 'aim') setAim(!!a);
        else if (e === 'clatter') { audio?.fall(); setAim(false); setCard(false); }
        else if (e === 'doors-slam') audio?.slam();
        else if (e === 'drum') audio?.drum(drums++);
        else if (e === 'shriek') audio?.shriek();
        else if (e === 'hit') { audio?.hit(); setFlash((f) => f + 1); setHurt(1 - a.hp / PLAYER_HP); }
        else if (e === 'dead') { audio?.dead(); setHurt(1); setTimeout(() => setDead(true), reduceMotion ? 200 : 1400); }
        else if (e === 'exit') leave({ dead: false });
        if (a && typeof a === 'object' && a.phase) setPhase(a.phase);
      },
    });
    sceneRef.current = scene; window.__moriaChamber = scene;
    audio?.ambience();
    const cardT = setTimeout(() => setCard(false), 3600);
    const lineT = setInterval(() => setLine(ambushLine(scene.ambush)), 150);
    const keys = new Set();
    const sync = () => {
      const has = (...k) => k.some((x) => keys.has(x));
      scene.input.f = (has('w', 'arrowup') ? 1 : 0) - (has('s', 'arrowdown') ? 1 : 0);
      scene.input.t = (has('d', 'arrowright') ? 1 : 0) - (has('a', 'arrowleft') ? 1 : 0);
      scene.input.s = (has('e') ? 1 : 0) - (has('q') ? 1 : 0);
      scene.input.run = has('ShiftLeft', 'ShiftRight');
    };
    const swing = () => { const hit = scene.swing(); if (hit !== 'none') audio?.swing(hit); };
    const down = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      const k = e.key.toLowerCase();
      if (scene.dying != null) { if ((k === 'enter' || k === ' ') && wakeRef.current) { e.preventDefault(); wakeRef.current.click(); } return; }
      if (k === ' ') { e.preventDefault(); if (!e.repeat) swing(); return; }
      if (k.startsWith('arrow')) e.preventDefault();
      keys.add(k === 'shift' ? e.code : k); sync();
    };
    const up = (e) => { const k = e.key.toLowerCase(); keys.delete(k === 'shift' ? e.code : k); sync(); };
    const blur = () => { keys.clear(); sync(); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur);
    const c = canvas.current; let drag = null, tap = null;
    const pd = (e) => { drag = tap = { x: e.clientX, y: e.clientY }; c.setPointerCapture?.(e.pointerId); };
    const pm = (e) => { if (!drag || scene.dying != null) return; scene.yaw -= (e.clientX - drag.x) * 0.006; scene.pitch = Math.max(-0.7, Math.min(0.8, scene.pitch - (e.clientY - drag.y) * 0.004)); drag = { x: e.clientX, y: e.clientY }; };
    const pu = (e) => { if (tap && e.type === 'pointerup' && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 8) swing(); drag = tap = null; };
    c.addEventListener('pointerdown', pd); c.addEventListener('pointermove', pm); c.addEventListener('pointerup', pu); c.addEventListener('pointercancel', pu);
    const prevTitle = document.title; document.title = 'THE CHAMBER OF MAZARBUL · ACID MINES';
    return () => {
      clearTimeout(cardT); clearInterval(lineT);
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur);
      c.removeEventListener('pointerdown', pd); c.removeEventListener('pointermove', pm); c.removeEventListener('pointerup', pu); c.removeEventListener('pointercancel', pu);
      audio?.stopAmbience();
      scene.dispose(); sceneRef.current = null; if (window.__moriaChamber === scene) window.__moriaChamber = null;
      document.title = prevTitle;
    };
  }, []);
  useEffect(() => { if (dead) wakeRef.current?.focus(); }, [dead]);
  const secs = Math.floor(elapsedMs / 1000);
  const calm = phase === 'calm' || phase === 'falling';
  const move = (f, t) => { const s = sceneRef.current; if (s) { s.input.f = f; s.input.t = t; } };
  const host = document.querySelector('.mines') || document.body;
  return createPortal(
    <div className={'m-moria' + (lowFlash ? ' calm' : '')} role="dialog" aria-label="The Chamber of Mazarbul" data-test="moria-chamber" data-phase={phase} style={{ '--hurt': hurt }}>
      <div className="m-doom-bar m-moria-bar">
        {calm ? <button className="m-btn m-doom-exit" onClick={() => exitRef.current?.({ dead: false })} data-test="moria-exit">◄ BACK TO THE MINE</button> : <span className="m-moria-barred">THE DOORS ARE SHUT</span>}
        <span className="m-dim m-doom-clock" title="Your shift is still on the clock while you're in here">SHIFT {String(Math.floor(secs / 60)).padStart(2, '0')}:{String(secs % 60).padStart(2, '0')} · STILL RUNNING</span>
        <button className="m-link" onClick={() => setMuted((m) => !m)} aria-pressed={!muted} data-test="moria-mute">{muted ? '♪ OFF' : '♪ ON'}<span className="sr-only"> chamber sound</span></button>
      </div>
      <div className="m-moria-view">
        <canvas ref={canvas} className="m-canvas m-moria-canvas" data-test="moria-canvas" />
        <div className="m-moria-vignette" aria-hidden="true" />
        {flash > 0 && !dead && <div key={flash} className="m-moria-hit" aria-hidden="true" />}
        {card && <div className="m-moria-card" data-test="moria-card"><p className="m-moria-card-title">THE CHAMBER OF MAZARBUL</p><p className="m-dim">A TOMB. A WELL. NOBODY HOME.</p></div>}
        {aim && !dead && <div className="m-moria-aim" data-test="moria-aim">⛏ <span>HE LOOKS LIKE HE NEEDS A NUDGE</span></div>}
        {line && !dead && <p className={'m-moria-line' + (phase === 'swarm' ? ' swarm' : '')} role="status" data-test="moria-line">{line}</p>}
        {!dead && (
          <button type="button" className="m-swing" data-test="moria-swing" aria-label="Swing the pickaxe" aria-keyshortcuts="Space"
            onPointerDown={(e) => { e.preventDefault(); const s = sceneRef.current; const hit = s?.swing(); if (hit && hit !== 'none') audio?.swing(hit); }}>⛏<span>SWING</span></button>
        )}
        {!dead && Pad && <div className="m-movement m-moria-pad"><Pad apply={move} /></div>}
        {dead && (
          <div className="m-moria-dead" data-test="moria-dead">
            <h1 className="m-moria-dead-title">{DEATH.title}</h1>
            <p className="m-moria-dead-line">{DEATH.line}</p>
            <p className="m-dim m-moria-dead-small">{DEATH.small}</p>
            <button ref={wakeRef} className="m-btn" onClick={() => exitRef.current?.({ dead: true })} data-test="moria-wake">{DEATH.wake}</button>
          </div>
        )}
      </div>
    </div>,
    host,
  );
}

/** The riddle at the Doors, out in the tunnel. Typing goes to the box, not your feet; Escape walks away. */
export function MoriaAsk({ ask, onSpeak, onClose }) {
  const [word, setWord] = useState('');
  const [shake, setShake] = useState(false);
  const input = useRef(null);
  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => { if (!ask.tries) return undefined; setShake(true); const t = setTimeout(() => setShake(false), 320); return () => clearTimeout(t); }, [ask.tries]);
  const submit = (e) => { e.preventDefault(); if (!word.trim()) return; if (!onSpeak(word)) { setWord(''); input.current?.focus(); } };
  return (
    <div className={'m-moria-ask' + (shake ? ' shake' : '')} role="dialog" aria-label="The Doors of Durin" data-test="moria-ask">
      <p className="m-moria-elvish">{MORIA_INSCRIPTION}</p>
      <p className="m-moria-speak">SPEAK, FRIEND, AND ENTER.</p>
      <p className="m-moria-fine">{MORIA_SMALL_PRINT}</p>
      <form className="m-moria-form" onSubmit={submit}>
        <input ref={input} value={word} onChange={(e) => setWord(e.target.value)} aria-label="Say the word" maxLength={40}
          autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go" data-test="moria-word"
          onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } }} />
        <button className="m-btn" type="submit" data-test="moria-speak">SPEAK</button>
      </form>
      <p className={'m-moria-wrong' + (ask.tries >= 3 && !ask.msg ? ' hint' : '')} role="status" data-test="moria-wrong">
        {ask.msg}{ask.tries >= 3 ? <><br /><span className="m-moria-wrong hint">{MORIA_HINT}</span></> : null}
      </p>
      <button type="button" className="m-link" onClick={onClose} data-test="moria-close">walk away · Esc</button>
    </div>
  );
}

