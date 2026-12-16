import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { preferences } from '../valley/preferences.js';
import { rememberRescue } from './returnLine.js';
import { pickChase } from './guideChase.js';
import { guideMoment } from './guideMoment.js';
import { ambushDuration, ambushFrame } from './guideTiming.js';
import useScore from './useScore.js';
import './guideEncounter.css';

const duration = { ambush: ambushDuration, bandage: 3.4, cavein: 2.72, lever: .93, loose: 2.14, block: 3.55, trust: 1.9, collapse: 2.1, pull: 1.35, safe: 2.35, snatch: 2.3, pursuit: 3.2, fetch: 2.2 };
const stillShot = {
  hurt: 1, bandage: 3.2, cavein: .87, pinned: 1, lever: .93, loose: 1.95,
  block: 1.56, check: 3.6, trust: 1.22, collapse: 2.1, reach: 1, pull: 1.3, safe: 2.5,
  snatch: 2.3, thief: 1, pursuit: 3.2, fetch: 2.2,
};

export default function GuideEncounter({ mine, miner, trip, sound, ctx, onDone }) {
  const [still] = useState(() => mine.reduce || mine.lowFlash || preferences().still);
  const [phase, setPhase] = useState(['', 'block', 'snatch', 'ambush', 'cavein', 'collapse'][trip.trips]);
  const frame = useRef();
  const [route] = useState(() => trip.trips === 2 ? pickChase(mine) : null);
  const sprint = useRef(new Set()).current;
  const [pulls, setPulls] = useState(0);
  const [landed, setLanded] = useState(false), [answered, setAnswered] = useState(false);
  const targetButton = useRef(), vignette = useRef();
  const [thought, setThought] = useState('');
  const shot = { phase, bug: trip, stomps: pulls, shaft7: true };
  const score = useScore(ctx, sound, still, true, shot);
  const exit = useRef(onDone);
  useLayoutEffect(() => { exit.current = onDone; });
  useEffect(() => {
    function key(e) {
      if (e.key === 'Escape' && !e.repeat) { e.preventDefault(); exit.current(); }
      if (!route || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      if (!['KeyW','ArrowUp','ShiftLeft','ShiftRight'].includes(e.code)) return;
      const state = frame.current.phase;
      if (state !== 'thief' && state !== 'run') return;
      e.preventDefault();
      sprint.add(e.code);
      if (state === 'thief') setPhase('run');
    }
    const release = e => sprint.delete(e.code);
    const stop = () => sprint.clear();
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', release);
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', stop);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', release);
      window.removeEventListener('blur', stop);
      document.removeEventListener('visibilitychange', stop);
    };
  }, []);

  useLayoutEffect(() => {
    frame.current = { ...shot, elapsed: 0, finish };
    score.current?.cue(shot);
  }, [phase, pulls]);

  // MineScene owns the canvas, WebGL context and animation frame throughout.
  // A skip or interruption returns the guide and tool wherever we stopped.
  useLayoutEffect(() => {
    let moment;
    try { moment = guideMoment(mine, still, route); }
    catch { exit.current(); return; }
    mine.momentFrame = dt => {
      if (document.hidden) return;
      const s = frame.current;
      // Slow the original action and its audio cues together. The ambush
      // has its own real-time score, including the held breath before rescue.
      const attack = ['block', 'snatch', 'pursuit'].includes(s.phase);
      s.elapsed += dt * (still || s.phase === 'ambush' ? 1 : attack ? .62 : .78);
      try {
        let pose = still ? stillShot[s.phase] : s.elapsed;
        if (s.phase === 'ambush') {
          const beat = ambushFrame(s.elapsed, still);
          pose = beat.pose;
          if (vignette.current) vignette.current.style.opacity = beat.red;
          if (s.caption !== beat.caption) { s.caption = beat.caption; setThought(beat.caption); }
        }
        let trail;
        if (s.phase === 'run') {
          s.sprinting = sprint.size > 0;
          trail = route.advance(dt, s.sprinting);
          if (trail.progress >= .44 && !s.losing) {
            s.losing = true;
            setThought('He’s getting away!');
          }
          if (trail.progress >= 1 && !s.done) { s.done = true; setPhase('pursuit'); }
        }
        const target = moment.draw(s.phase, pose, s.stomps, trail);
        if (target && targetButton.current) {
          const p = target.project(mine.camera);
          targetButton.current.style.left = (50 + 50 * p.x) + '%';
          targetButton.current.style.top = (50 - 50 * p.y) + '%';
        }
        score.current?.tick(s);
        if (!s.done && duration[s.phase] && s.elapsed >= (still && s.phase !== 'ambush' ? 1.45 : duration[s.phase])) {
          s.done = true;
          s.finish();
        }
      } catch { exit.current(); }
    };
    return () => { mine.momentFrame = null; moment.dispose(); };
  }, [mine]);

  function finish() {
    if (phase === 'block') setPhase('check');
    if (phase === 'snatch') setPhase('thief');
    if (phase === 'pursuit') setPhase('fetch');
    if (phase === 'ambush') setPhase('hurt');
    if (phase === 'cavein') setPhase('pinned');
    if (phase === 'lever') setPhase(pulls === 1 ? 'pinned' : 'loose');
    if (['fetch','safe','trust','bandage','loose'].includes(phase)) setLanded(true);
    if (phase === 'collapse') setPhase('reach');
    if (phase === 'pull') {
      if (pulls < 3) setPhase('reach');
      else {
        rememberRescue(miner, trip.id);
        setPhase('safe');
      }
    }
  }
  const act = {
    hurt: () => setPhase('bandage'),
    pinned: () => { setPulls(n => n + 1); setPhase('lever'); },
    check: () => setPhase('trust'),
    thief: () => setPhase(route ? 'run' : 'pursuit'),
    reach: () => { setPulls(n => n + 1); setPhase('pull'); },
  }[phase];
  const resume = <button data-test="walk-lift" onClick={onDone}>Keep mining</button>;
  return <section className="m-moment" data-test="guide-walk" data-phase={phase}
    aria-label="Shaft 7" onKeyDown={e => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); }}>
    {phase === 'ambush' && <div className="m-moment-impact" ref={vignette} aria-hidden="true" />}
    <div className="m-moment-top">
      <span>SHAFT 7 · SHIFT {trip.trips}/5</span>
      <button className="m-link" data-test="walk-skip" onClick={onDone}>SKIP</button>
    </div>
    {act && <button ref={targetButton} tabIndex={-1} aria-hidden="true" className="m-moment-target" onClick={act} />}
    <div className="m-moment-script" aria-live="polite" aria-atomic="true">
      {phase === 'block' ? <>
        <p>They reach for your geiger.</p>
      </> : phase === 'snatch' ? <>
        <p>A giggle. Then your pick is gone.</p>
      </> : phase === 'ambush' ? <>
        {thought && <p>{thought}</p>}
      </> : phase === 'hurt' ? <>
        <p>{trip.name} tries to stand. One leg buckles.</p>
        <button data-test="walk-wrap" onClick={act}>Bandage the leg</button>
      </> : phase === 'bandage' && landed ? <>
        <p>As you hold {trip.name}, the shaking stops.</p>
        {resume}
      </> : phase === 'cavein' ? <>
        <p>A roof timber splits.</p>
      </> : phase === 'pinned' ? <>
        <p>{pulls ? 'Nearly there. Keep it up.' : trip.name + ' is caught under the beam.'}</p>
        <button data-test="walk-lift-beam" onClick={act}>{pulls ? 'Lift it clear' : 'Get a hand under it'}</button>
      </> : phase === 'loose' && landed ? <>
        <p>{trip.name} climbs onto your boot. Two little taps.</p>
        {resume}
      </> : phase === 'collapse' ? <>
        <p>The boards give way under your boots.</p>
      </> : phase === 'check' ? <>
        <p>{trip.name} won’t stand down until you’re all right.</p>
        <button data-test="walk-comfort" onClick={act}>Hold out your hand</button>
      </> : phase === 'trust' && landed ? <>
        <p>Your hands stop shaking when {trip.name} takes your thumb.</p>
        {resume}
      </> : phase === 'thief' ? <>
        <p>Heeshee’s got your pick!</p>
        <button data-test="walk-signal" onClick={act}>{route ? 'Chase him' : 'Send ' + trip.name}</button>
      </> : phase === 'run' ? <>
        <p>{thought || 'Stay on his heels.'}</p>
        <button data-test="walk-run" aria-keyshortcuts="w ArrowUp"
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); sprint.add(e.pointerId); }}
          onLostPointerCapture={e => sprint.delete(e.pointerId)}
          onKeyDown={e => { if (e.code === 'Space' || e.code === 'Enter') sprint.add(e.code); }}
          onBlur={() => sprint.clear()}>Hold to sprint <kbd>W / ↑</kbd></button>
      </> : phase === 'fetch' && landed ? <>
        <p>{trip.name} brings it back, handle first.</p>
        {resume}
      </> : phase === 'reach' ? <>
        <small>Return line · {pulls + 1} of 3</small>
        <p>{[trip.name + ' came back for you.', 'The line slips. ' + trip.name + ' digs in.', 'One more pull.'][pulls]}</p>
        <button data-test="walk-pull" onClick={act}>{pulls ? 'Pull together' : 'Take the line'}</button>
      </> : phase === 'safe' ? <>
        <p>{answered ? 'Two little taps come back.' : trip.name + ' checks you over, then taps your helmet twice.'}</p>
        {answered ? resume : <button data-test="walk-answer" disabled={!landed} onClick={() => {
          setAnswered(true);
          score.current?.reply();
        }}>Tap twice back</button>}
      </> : null}
    </div>
  </section>;
}
