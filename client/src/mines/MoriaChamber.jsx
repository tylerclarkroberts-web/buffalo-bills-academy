import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChamberScene } from './moriaChamber.js';
import { applyPadInput } from './controls.js';
import { MoriaDeepScene } from './moriaDeepScene.js';
import { DEATH, ambushLine, PLAYER_HP } from './moria.js';
import { deepLine, DEEP_END, MYTHRIL_FOUND_LINE, LEMBAS_FOUND_LINE } from './moriaDeep.js';
import './moria.css';

// Behind the Doors of Durin (moria.js): the Chamber of Mazarbul, and beyond the hidden secret door
// (unlocked after knocking the skeleton down the well): the dark descending tunnel, enormous vaulted hall,
// lost bug rescue, goblin pillar-climb, Balrog chase, and Bridge of Khazad-dûm escape.
export default function MoriaChamber({ onExit, elapsedMs, audio, reduceMotion = false, lowFlash = false, Pad, bug = null, onBugTaken, onFetchLostBug, onRescueBug, onMythrilState, onMythrilFound, onMythrilClaim, onLembasState, onLembasEat }) {
  const canvas = useRef(null), sceneRef = useRef(null), wakeRef = useRef(null);
  const [stage, setStage] = useState('chamber'); // 'chamber' | 'deep'
  const [deepBug, setDeepBug] = useState(null);
  const [aim, setAim] = useState(false);
  const [line, setLine] = useState('');
  const [phase, setPhase] = useState('calm');
  const [hurt, setHurt] = useState(0);
  const [flash, setFlash] = useState(0);
  const [fireGlow, setFireGlow] = useState(0);
  const [balrogOut, setBalrogOut] = useState(false);
  const [dead, setDead] = useState(false);
  const [deepEnd, setDeepEnd] = useState(null); // null | { kind: 'escaped' | 'fell' | 'caught', bugName: string | null }
  const [card, setCard] = useState(true);
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem('bba.moria.muted') === '1'; } catch { return false; } });
  const exitRef = useRef(onExit); exitRef.current = onExit;
  const bugTakenRef = useRef(onBugTaken); bugTakenRef.current = onBugTaken;
  const fetchLostBugRef = useRef(onFetchLostBug); fetchLostBugRef.current = onFetchLostBug;
  const rescueBugRef = useRef(onRescueBug); rescueBugRef.current = onRescueBug;
  const takenInChamberRef = useRef(null);
  const [bugLost, setBugLost] = useState(false);
  const [mythrilNear, setMythrilNear] = useState(false);
  const [mythrilFound, setMythrilFound] = useState(false);
  const [mythrilNote, setMythrilNote] = useState(null); // pickup failure message (never silent)
  const mythrilClaimedRef = useRef(false);
  const [lembasNear, setLembasNear] = useState(false);
  const [lembasNote, setLembasNote] = useState(null); // null | { eaten, message, levelBefore, levelAfter }
  const lembasUsedRef = useRef(false);
  const promptPointer = useRef(0);

  useEffect(() => {
    audio?.setMuted(muted);
    try { localStorage.setItem('bba.moria.muted', muted ? '1' : '0'); } catch { /* private mode */ }
  }, [muted]);

  // Stage 1: Chamber of Mazarbul
  useEffect(() => {
    if (stage !== 'chamber') return undefined;
    let drums = 0, left = false, transitioning = false;
    const leave = (how) => { if (left) return; left = true; exitRef.current?.(how); };
    const enterDeep = async () => {
      if (transitioning || left) return;
      transitioning = true;
      audio?.secretDoor?.();
      let lost = takenInChamberRef.current || null;
      try {
        const res = await fetchLostBugRef.current?.();
        if (res?.bug) lost = res.bug;
      } catch { /* fallback to locally known lost bug if offline/test */ }
      setDeepBug(lost);
      setAim(false);
      setCard(false);
      setHurt(0);
      setLine('THE SECRET PASSAGE SLOPES DEEP INTO THE DARK.');
      setPhase('tunnel');
      setStage('deep');
    };
    const scene = new ChamberScene(canvas.current, {
      reduceMotion, lowFlash, seed: (Date.now() & 0xffff) + 1, bug,
      onEvent: (e, a) => {
        if (e === 'aim') setAim(!!a);
        else if (e === 'clatter') { audio?.fall(); setAim(false); setCard(false); }
        else if (e === 'doors-slam') audio?.slam();
        else if (e === 'drum') audio?.drum(drums++);
        else if (e === 'shriek') audio?.shriek();
        else if (e === 'hit') { audio?.hit(); setFlash((f) => f + 1); setHurt(1 - a.hp / PLAYER_HP); }
        else if (e === 'dead') { audio?.dead(); setHurt(1); setTimeout(() => setDead(true), reduceMotion ? 200 : 1400); }
        else if (e === 'exit') leave({ dead: false });
        else if (e === 'secret-door') enterDeep();
        else if (e === 'bug-hit') audio?.bugHit();
        else if (e === 'bug-overpowered') { audio?.bugStruggle(); setLine('YOUR BUG IS BEING OVERPOWERED.'); }
        else if (e === 'bug-drag') setLine('THEY ARE DRAGGING YOUR BUG TO THE WELL.');
        else if (e === 'bug-well') audio?.bugWell();
        else if (e === 'bug-taken') {
          setBugLost(true);
          if (bug) takenInChamberRef.current = { ...bug };
          bugTakenRef.current?.(a?.bug?.name || bug?.name || null);
        }
        if (a && typeof a === 'object' && a.phase) setPhase(a.phase);
      },
    });
    sceneRef.current = scene;
    window.__moriaChamber = scene;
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
      if (k === 'escape') { if (scene.ambush.phase === 'calm') leave({ dead: false }); return; }
      keys.add(k); keys.add(e.code); sync();
    };
    const up = (e) => { keys.delete(e.key.toLowerCase()); keys.delete(e.code); sync(); };
    const blur = () => { keys.clear(); sync(); };
    let drag = null;
    const c = canvas.current;
    const pd = (e) => { if (e.pointerType === 'mouse' && e.button !== 0) return; drag = { id: e.pointerId, x: e.clientX, moved: false }; c.setPointerCapture?.(e.pointerId); };
    const pm = (e) => { if (!drag || drag.id !== e.pointerId) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 4) drag.moved = true; drag.x = e.clientX; if (scene.dying == null) scene.yaw -= dx * 0.005; };
    const pu = (e) => { if (!drag || drag.id !== e.pointerId) return; const tap = !drag.moved; drag = null; if (tap && scene.dying == null) swing(); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur);
    c.addEventListener('pointerdown', pd); c.addEventListener('pointermove', pm); c.addEventListener('pointerup', pu); c.addEventListener('pointercancel', pu);
    return () => {
      clearTimeout(cardT); clearInterval(lineT);
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur);
      c.removeEventListener('pointerdown', pd); c.removeEventListener('pointermove', pm); c.removeEventListener('pointerup', pu); c.removeEventListener('pointercancel', pu);
      scene.dispose();
      if (window.__moriaChamber === scene) delete window.__moriaChamber;
    };
  }, [stage]);

  // Stage 2: Deep Moria (Descending Tunnel -> Vaulted Hall -> Goblin Pillar-Climb -> Balrog -> Bridge of Khazad-dûm)
  useEffect(() => {
    if (stage !== 'deep') return undefined;
    let ended = false;
    const handleEscape = async (st) => {
      if (ended) return;
      ended = true;
      audio?.escaped?.();
      let rescuedName = st?.bug?.info?.name || deepBug?.name || null;
      try {
        const res = await rescueBugRef.current?.(deepBug?.id ?? null);
        if (res?.rescued) {
          rescuedName = res.bug?.name || rescuedName;
        }
      } catch { /* show escape screen even if offline */ }
      setDeepEnd({ kind: 'escaped', bugName: rescuedName });
    };
    Promise.resolve().then(() => onMythrilState?.()).then((r) => { mythrilClaimedRef.current = !!r?.claimed; sceneRef.current?.setMythrilClaimed?.(!!r?.claimed); }).catch(() => {});
    const claimMythril = async () => {
      const sc = sceneRef.current;
      try {
        await Promise.resolve().then(() => onMythrilFound?.()).catch(() => {});
        const res = await onMythrilClaim?.();
        mythrilClaimedRef.current = true;
        sc?.mythrilResult?.(true);
        setMythrilNote(null);
        setMythrilFound(true);
        setTimeout(() => setMythrilFound(false), 4200);
        void res;
      } catch (err) {
        // never fail silently: say why, and free the coat so Space / the prompt can try again
        sc?.mythrilResult?.(false);
        setMythrilNote(err?.message && err?.status ? err.message : 'Could not pick up the Mythril Coat. Press SPACE to try again.');
        setTimeout(() => setMythrilNote(null), 4200);
      }
    };
    Promise.resolve().then(() => onLembasState?.()).then((r) => { lembasUsedRef.current = !!r?.used; sceneRef.current?.setLembasUsed?.(!!r?.used); }).catch(() => {});
    const eatLembas = async () => {
      const sc = sceneRef.current;
      try {
        const res = await onLembasEat?.();
        if (res?.eaten) {
          lembasUsedRef.current = true;
          sc?.lembasResult?.(true);
          setLembasNote({ eaten: true, message: res.message, levelBefore: res.levelBefore, levelAfter: res.levelAfter });
          setTimeout(() => setLembasNote(null), 4800);
        } else {
          // not eaten (no bug, or already level 10+): the bread stays put and your one piece is not used
          sc?.lembasResult?.(false);
          if (res?.used) { lembasUsedRef.current = true; sc?.setLembasUsed?.(true); }
          setLembasNote({ eaten: false, message: res?.message || 'The Lembas bread keeps for later.' });
          setTimeout(() => setLembasNote(null), 4200);
        }
      } catch (err) {
        sc?.lembasResult?.(false);
        setLembasNote({ eaten: false, message: (err?.message && err?.status ? err.message + ' ' : 'Could not pick up the Lembas bread. ') + 'Press SPACE to try again.' });
        setTimeout(() => setLembasNote(null), 4200);
      }
    };
    const scene = new MoriaDeepScene(canvas.current, {
      reduceMotion, lowFlash, seed: (Date.now() & 0xffff) + 17, lostBug: deepBug,
      onEvent: (type, ev, st) => {
        if (type === 'bug-found') Promise.resolve().then(() => onMythrilFound?.()).catch(() => {});
        if (type === 'shriek') audio?.shriek?.();
        else if (type === 'goblin-swipe') { audio?.hit?.(); setFlash((f) => f + 1); }
        else if (type === 'bug-found') audio?.bugFound?.();
        else if (type === 'mythril-near') setMythrilNear(!!ev?.near);
        else if (type === 'mythril-pickup') claimMythril();
        else if (type === 'lembas-near') setLembasNear(!!ev?.near);
        else if (type === 'lembas-pickup') eatLembas();
        else if (type === 'goblins-flee') audio?.goblinsPanic?.();
        else if (type === 'balrog-step') audio?.balrogStep?.(ev?.dist ?? 20);
        else if (type === 'balrog-light') audio?.balrogRoar?.();
        else if (type === 'balrog-reveal') { audio?.balrogRoar?.(); setBalrogOut(true); }
        else if (type === 'balrog-roar') audio?.balrogRoar?.();
        else if (type === 'rock-crash') audio?.rockCrash?.(ev?.dist ?? 14, ev?.radius ?? 0.8);
        else if (type === 'bridge-fall') {
          if (!ended) {
            ended = true;
            audio?.bridgeFall?.();
            setTimeout(() => setDeepEnd({ kind: 'fell', bugName: null }), reduceMotion ? 200 : 1100);
          }
        } else if (type === 'rock-crushed') {
          if (!ended) {
            ended = true;
            audio?.crushed?.();
            setFlash((f) => f + 1);
            setTimeout(() => setDeepEnd({ kind: 'crushed', bugName: null }), reduceMotion ? 200 : 950);
          }
        } else if (type === 'escaped') {
          handleEscape(st);
        }
        if (st?.phase) setPhase(st.phase);
      },
    });
    sceneRef.current = scene;
    window.__moriaDeep = scene;
    scene.setMythrilClaimed(mythrilClaimedRef.current);
    scene.setLembasUsed(lembasUsedRef.current);
    const hudT = setInterval(() => {
      setLine(deepLine(scene.state));
      setPhase(scene.state.phase);
      setFireGlow(scene.state.balrog.redLight || 0);
      setBalrogOut(!!scene.state.balrog.visible);
    }, 120);
    const keys = new Set();
    const sync = () => {
      const has = (...k) => k.some((x) => keys.has(x));
      scene.input.f = (has('w', 'arrowup') ? 1 : 0) - (has('s', 'arrowdown') ? 1 : 0);
      scene.input.t = (has('d', 'arrowright') ? 1 : 0) - (has('a', 'arrowleft') ? 1 : 0);
      scene.input.s = (has('e') ? 1 : 0) - (has('q') ? 1 : 0);
      scene.input.run = has('ShiftLeft', 'ShiftRight');
    };
    const swing = () => { const hit = scene.swing(); if (hit !== 'none') audio?.swing?.(hit); };
    const promptUp = () => !!(scene.mythril?.near || scene.lembas?.near);
    const down = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      const k = (e.key || '').toLowerCase();
      const isSpace = k === ' ' || k === 'spacebar' || e.code === 'Space';
      if (ended) { if ((k === 'enter' || isSpace) && wakeRef.current) { e.preventDefault(); wakeRef.current.click(); } return; }
      if (isSpace) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) swing(); return; }
      if ((k === 'enter' || k === 'e') && promptUp()) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) swing(); return; }
      keys.add(k); keys.add(e.code); sync();
    };
    const up = (e) => { keys.delete(e.key.toLowerCase()); keys.delete(e.code); sync(); };
    const blur = () => { keys.clear(); sync(); };
    let drag = null;
    const c = canvas.current;
    const pd = (e) => { if (e.pointerType === 'mouse' && e.button !== 0) return; drag = { id: e.pointerId, x: e.clientX, moved: false }; c.setPointerCapture?.(e.pointerId); };
    const pm = (e) => { if (!drag || drag.id !== e.pointerId) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 4) drag.moved = true; drag.x = e.clientX; if (!ended) scene.yaw -= dx * 0.005; };
    const pu = (e) => { if (!drag || drag.id !== e.pointerId) return; const tap = !drag.moved; drag = null; if (tap && !ended) swing(); };
    window.addEventListener('keydown', down, true); window.addEventListener('keyup', up); window.addEventListener('blur', blur);
    c.addEventListener('pointerdown', pd); c.addEventListener('pointermove', pm); c.addEventListener('pointerup', pu); c.addEventListener('pointercancel', pu);
    return () => {
      clearInterval(hudT);
      window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur);
      c.removeEventListener('pointerdown', pd); c.removeEventListener('pointermove', pm); c.removeEventListener('pointerup', pu); c.removeEventListener('pointercancel', pu);
      scene.dispose();
      if (window.__moriaDeep === scene) delete window.__moriaDeep;
    };
  }, [stage]);

  useEffect(() => { if (dead || deepEnd) wakeRef.current?.focus(); }, [dead, deepEnd]);

  // MovePad calls apply(forward, turn): two numbers, not an input object.
  const apply = (forward, turn, run = false) => applyPadInput(sceneRef.current?.input, forward, turn, run);
  const s = Math.floor((elapsedMs || 0) / 1000);
  const clock = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  const swingBtn = () => { const hit = sceneRef.current?.swing(); if (hit && hit !== 'none') audio?.swing?.(hit); };
  const ended = dead || !!deepEnd;

  return createPortal(
    <div className="m-moria-wrap" data-test="moria-chamber" data-stage={stage} data-phase={phase}>
      <canvas key={stage} ref={canvas} className="m-canvas" />
      {hurt > 0 && <div className="m-moria-hurt" style={{ opacity: Math.min(0.85, hurt * 0.9) }} aria-hidden="true" />}
      {fireGlow > 0.05 && <div className="m-moria-fire" style={{ opacity: Math.min(0.75, fireGlow * 0.65) }} aria-hidden="true" />}
      {flash > 0 && !lowFlash && <div key={flash} className="m-moria-flash" aria-hidden="true" />}
      <div className="m-moria-hud">
        <span className="m-moria-clock">{clock}</span>
        {stage === 'chamber' && phase === 'calm' && (
          <button type="button" className="m-moria-btn" data-test="moria-leave" onClick={() => onExit?.({ dead: false })}>← TUNNEL</button>
        )}
        <button type="button" className="m-moria-btn" data-test="moria-mute" onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Unmute' : 'Mute'}>{muted ? '🔇' : '🔊'}</button>
      </div>
      {stage === 'deep' && mythrilNear && !mythrilFound && !ended && (
        <button type="button" className="m-moria-mythril-prompt" data-test="mythril-prompt"
          onPointerDown={(e) => { e.preventDefault(); promptPointer.current = performance.now(); sceneRef.current?.tryMythrilPickup?.(); }}
          onClick={() => { if (performance.now() - promptPointer.current < 700) return; sceneRef.current?.tryMythrilPickup?.(); }}>
          Something gleams faintly in the rubble… <span>take it</span><kbd className="m-moria-pickup-key"> [SPACE]</kbd>
        </button>
      )}
      {mythrilNote && !mythrilFound && (
        <div className="m-moria-mythril-found" role="status" data-test="mythril-error">
          <b>THE MYTHRIL COAT STAYS PUT.</b>
          <small>{mythrilNote}</small>
        </div>
      )}
      {mythrilFound && (
        <div className="m-moria-mythril-found" role="status" data-test="mythril-found">
          <b>{MYTHRIL_FOUND_LINE}</b>
          <small>Dwarven true-silver mail. It is waiting in your Barn gear.</small>
        </div>
      )}
      {stage === 'deep' && lembasNear && !lembasNote?.eaten && !ended && (
        <button type="button" className="m-moria-mythril-prompt m-moria-lembas-prompt" data-test="lembas-prompt"
          onPointerDown={(e) => { e.preventDefault(); promptPointer.current = performance.now(); sceneRef.current?.tryLembasPickup?.(); }}
          onClick={() => { if (performance.now() - promptPointer.current < 700) return; sceneRef.current?.tryLembasPickup?.(); }}>
          A leaf-wrapped bundle in the shadow… <span>take it</span><kbd className="m-moria-pickup-key"> [SPACE]</kbd>
        </button>
      )}
      {lembasNote && (
        <div className={`m-moria-mythril-found m-moria-lembas-found${lembasNote.eaten ? '' : ' kept'}`} role="status" data-test="lembas-found" data-eaten={lembasNote.eaten ? 'yes' : 'no'}>
          <b>{lembasNote.eaten ? LEMBAS_FOUND_LINE : 'THE LEMBAS BREAD KEEPS.'}</b>
          <small>{lembasNote.message}{lembasNote.eaten && lembasNote.levelBefore != null ? ` Level ${lembasNote.levelBefore} → ${lembasNote.levelAfter}.` : ''}</small>
        </div>
      )}
      {stage === 'chamber' && card && <div className="m-moria-card" role="status"><span>CHAMBER OF MAZARBUL</span><small>BALIN, SON OF FUNDIN · LORD OF MORIA</small></div>}
      {stage === 'deep' && balrogOut && !deepEnd && (
        <div className="m-moria-run" role="alert" data-test="moria-run-banner">RUN! ACROSS THE BRIDGE!</div>
      )}
      {stage === 'chamber' && aim && phase === 'calm' && (
        <button type="button" className="m-moria-nudge" data-test="moria-nudge" onClick={swingBtn}>⛏ NUDGE THE SKELETON <span className="m-key">SPACE</span></button>
      )}
      {line && !ended && <div className={stage === 'deep' ? 'm-moria-deep-line' : 'm-moria-line'} role="status" data-test="moria-line">{line}</div>}
      {!ended && (
        <button type="button" className="m-swing m-moria-swing" data-test="moria-swing" aria-label="Swing pickaxe"
          onPointerDown={(e) => { e.preventDefault(); swingBtn(); }}>⛏<span>SWING</span></button>
      )}
      {Pad && !ended && <div className="m-movement"><Pad apply={apply} /></div>}
      {dead && (
        <div className="m-moria-dead" role="dialog" aria-modal="true" data-test="moria-dead">
          <h1>{DEATH.title}</h1>
          <p className="m-moria-quote">“{DEATH.line}”</p>
          <p className="m-moria-small">{bugLost ? DEATH.smallBug(bug?.name) : DEATH.small}</p>
          <button ref={wakeRef} type="button" className="m-btn" data-test="moria-wake" onClick={() => onExit?.({ dead: true })}>{DEATH.wake}</button>
        </div>
      )}
      {deepEnd && (
        <div className={`m-moria-dead${deepEnd.kind === 'escaped' ? ' m-moria-escaped' : ''}`} role="dialog" aria-modal="true" data-test="moria-deep-end" data-kind={deepEnd.kind}>
          <h1>{deepEnd.kind === 'escaped' ? DEEP_END.escapedTitle : deepEnd.kind === 'fell' ? DEEP_END.fellTitle : DEEP_END.crushedTitle}</h1>
          <p className="m-moria-small">
            {deepEnd.kind === 'escaped'
              ? DEEP_END.escapedLine(deepEnd.bugName)
              : deepEnd.kind === 'fell'
                ? DEEP_END.fellLine
                : DEEP_END.crushedLine}
          </p>
          <button ref={wakeRef} type="button" className="m-btn" data-test="moria-deep-return"
            onClick={() => onExit?.({ dead: deepEnd.kind !== 'escaped', escaped: deepEnd.kind === 'escaped', rescuedName: deepEnd.bugName })}>
            {DEEP_END.backButton}
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}
