import React, { useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../themes/store.js';
import { CHAMBER, clip, marker, PLATFORM, RUN, story, WALK } from './earlyShift.js';
import { makeDescent } from './descentScene.js';
import './shaft13.css';

const punchMs = 2600;

export default function Shaft13({ valley, audio, score, sound, toggleSound, onExit, onTravel }) {
  const canvas = useRef(null), walk = useRef(0), punch = useRef(null), skip = useRef(null), office = useRef(null);
  const [station, setStation] = useState(0), [near, setNear] = useState(false);
  const [pace, setPace] = useState(0);
  const [film, setFilm] = useState(false), [failed, setFailed] = useState(false);
  const started = useRef(null);
  const still = useRef(reducedMotion()).current;
  const [, heading, note] = story[station];

  useEffect(() => {
    const el = canvas.current;
    let scene;
    try { scene = makeDescent(el, still); }
    catch { setFailed(true); return; }
    audio.enter(1);
    const held = new Set();
    let drag = null, distance = 0, yaw = 0, pitch = 0, frame, last = performance.now();
    let section = 0, moving = 0, ready = false, firstScratch = true, secondScratch = true;
    let stride = 0, nextDrip = performance.now() + 2400, gate = true;
    const down = (event) => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      const key = event.key.toLowerCase();
      if (key === 'e' && !event.repeat) { punch.current?.click(); return; }
      if (key === 'escape' && !event.repeat) { (skip.current || office.current)?.click(); return; }
      if (!['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 's', 'a', 'd', 'shift'].includes(key)) return;
      event.preventDefault(); held.add(key);
    };
    const up = (e) => held.delete(e.key.toLowerCase());
    const reset = () => { held.clear(); walk.current = 0; drag = null; };
    const grab = (e) => { el.setPointerCapture(e.pointerId); drag = e; };
    const pan = (e) => {
      if (drag?.pointerId !== e.pointerId) return;
      yaw = clip(yaw - (e.clientX - drag.clientX) * .005, -1.48, 1.48);
      pitch = clip(pitch - (e.clientY - drag.clientY) * .004, -1.05, 1.1);
      drag = e;
    };
    const release = () => { drag = null; };
    const lost = (e) => { e.preventDefault(); setFailed(true); cancelAnimationFrame(frame); };
    el.addEventListener('webglcontextlost', lost);
    el.addEventListener('pointerdown', grab); el.addEventListener('pointermove', pan);
    el.addEventListener('lostpointercapture', release);
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    window.addEventListener('blur', reset); document.addEventListener('visibilitychange', reset);
    const tick = (now) => {
      const dt = clip((now - last) / 1000, 0, .12);
      last = now;
      if (started.current == null) {
        const advance = held.has('w') || held.has('arrowup'), back = held.has('s') || held.has('arrowdown');
        const dir = walk.current || Number(advance) - Number(back);
        const run = dir > 0 && (held.has('shift') || walk.current === 2);
        const pace = run ? 2 : Math.sign(dir);
        if (moving !== pace) { moving = pace; setPace(pace); }
        const turn = Number(held.has('a') || held.has('arrowleft')) - Number(held.has('d') || held.has('arrowright'));
        yaw = clip(yaw + turn * dt * 1.65, -1.48, 1.48);
        if (!drag && !turn && dir) { yaw *= Math.exp(-dt * 3); pitch *= Math.exp(-dt * 3); }
        const next = clip(distance + Math.sign(dir) * (run ? RUN : WALK) * dt, 0, PLATFORM);
        // Footfalls, carried gear and the camera all follow distance travelled.
        const foot = Math.floor(stride);
        stride += Math.abs(next - distance) / (run ? 1.31 : .88);
        if (Math.floor(stride) !== foot) score.cue('rail');
        if (next < 60 && now > nextDrip) {
          score.cue('drip');
          nextDrip = now + 2600 + Math.random() * 2200;
        }
        if (gate && next >= CHAMBER - 3) { score.cue('gate'); gate = false; }
        distance = next;
        if (marker(next) !== section) { section = marker(next); setStation(section); }
        if (next >= 27 && firstScratch) { audio.stickScratch(); firstScratch = false; }
        if (next >= 64 && secondScratch) { audio.stickScratch(); secondScratch = false; }
        if ((next >= PLATFORM - 2) !== ready) { ready = !ready; setNear(ready); }
      }
      const progress = started.current == null ? 0 : clip((now - started.current) / punchMs, 0, 1);
      score.tunnel(distance, progress);
      scene.draw(distance, yaw, pitch, now / 1000, progress, stride);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame); scene.dispose(); audio.leave(); score.pause();
      el.removeEventListener('pointerdown', grab); el.removeEventListener('pointermove', pan);
      el.removeEventListener('lostpointercapture', release); el.removeEventListener('webglcontextlost', lost);
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up);
      window.removeEventListener('blur', reset); document.removeEventListener('visibilitychange', reset);
    };
  }, [audio, score, still]);

  useEffect(() => {
    if (!film) return;
    const end = setTimeout(() => onTravel(true), punchMs);
    return () => clearTimeout(end);
  }, [film, onTravel]);
  function enter() {
    if (started.current != null) return;
    audio.chunk();
    score.cue('punch');
    if (still || valley.visited) { onTravel(); return; }
    started.current = performance.now();
    setFilm(true);
  }
  function step(dir) {
    const release = () => { if (walk.current === dir) walk.current = 0; };
    return {
      className: !near && (pace || 1) === dir ? 'sh13-go' : '',
      onPointerDown(e) { e.currentTarget.setPointerCapture(e.pointerId); walk.current = dir; },
      onLostPointerCapture: release,
      onKeyDown(e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); walk.current = dir; }
      },
      onKeyUp(e) { if (e.key === 'Enter' || e.key === ' ') release(); },
      onBlur: release,
    };
  }

  return <main className="shaft13" data-test="shaft-descent">
    <canvas ref={canvas} aria-label="Abandoned mine railway leading to a time machine" />
    {failed ? <div className="sh13-stop" role="alert">
      <p>The lift needs WebGL 2. Check your browser’s graphics settings and try again.</p>
      <button onClick={onExit}>Back to office</button>
    </div> : film ? <>
      <div className="sh13-film"><span>COUNTY TIME RECORD</span><strong>IN · 1994</strong><strong>OUT · —</strong></div>
      <button className="sh13-skip" ref={skip} onClick={() => onTravel(false)} data-test="shaft-skip">Skip</button>
    </> : <>
      <nav>
        <button ref={office} data-test="shaft-office" onClick={onExit}>‹ Office</button>
        <button onClick={toggleSound} aria-pressed={sound}>♪ {sound ? 'On' : 'Off'}</button>
      </nav>
      <div className="sh13-story" role="status" key={heading}>
        <strong>{heading}</strong><span>{note}</span>
      </div>
      <div className="sh13-controls">
        {near && (valley.eligible
          ? <button className="sh13-go" ref={punch} onClick={enter} data-test="shaft-punch">Punch in <kbd>E</kbd></button>
          : <div className="sh13-stop" data-test="shaft-blocked"><p>{valley.reason || 'Bring a healthy partner bug to travel.'}</p><button onClick={onExit}>Back to office</button></div>)}
        {station === 0 && <span className="sh13-help"><span>W/S walk · Shift run · </span>Drag to look</span>}
        {/* Keep the walk buttons under the same finger as the clock comes
            into reach. Lifting a thumb must never punch in or leave. */}
        <div className="sh13-steps">
          <button {...step(-1)} aria-label="Hold to walk back">▼</button>
          <button {...step(1)} data-test="shaft-walk" aria-label="Hold to walk forward">▲ Walk</button>
          <button {...step(2)} data-test="shaft-run" aria-label="Hold to run forward">▲▲ Run</button>
        </div>
      </div>
    </>}
  </main>;
}
