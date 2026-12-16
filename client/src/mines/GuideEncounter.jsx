import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { preferences } from '../valley/preferences.js';
import { rememberRescue } from './returnLine.js';
import { guideMoment } from './guideMoment.js';
import useScore from './useScore.js';
import './guideEncounter.css';

const duration = { block: 3.55, trust: 1.9, collapse: 2.1, pull: 1.35, safe: 2.35, snatch: 2.3, pursuit: 3.2, fetch: 2.2 };
const stillShot = {
  block: 1.56, check: 3.6, trust: 1.22, collapse: 2.1, reach: 1, pull: 1.3, safe: 2.5,
  snatch: 2.3, thief: 1, pursuit: 3.2, fetch: 2.2,
};

export default function GuideEncounter({ mine, miner, trip, sound, ctx, onDone }) {
  const [still] = useState(() => mine.reduce || mine.lowFlash || preferences().still);
  const [phase, setPhase] = useState(['', 'block', 'snatch', 'collapse'][trip.trips]);
  const frame = useRef();
  const [pulls, setPulls] = useState(0);
  const [landed, setLanded] = useState(false), [answered, setAnswered] = useState(false);
  const targetButton = useRef();
  const shot = { phase, bug: trip, stomps: pulls, shaft7: true };
  const score = useScore(ctx, sound, still, true, shot);
  const exit = useRef(onDone);
  useLayoutEffect(() => { exit.current = onDone; });
  useEffect(() => {
    function key(e) {
      if (e.key === 'Escape' && !e.repeat) { e.preventDefault(); exit.current(); }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  useLayoutEffect(() => {
    frame.current = { ...shot, elapsed: 0, finish };
    score.current?.cue(shot);
  }, [phase, pulls]);

  // MineScene owns the canvas, WebGL context and animation frame throughout.
  // A skip, interruption or unmount restores the exact guide, tool and pose.
  useLayoutEffect(() => {
    let moment;
    try { moment = guideMoment(mine, still); }
    catch { exit.current(); return; }
    mine.momentFrame = dt => {
      if (document.hidden) return;
      const s = frame.current;
      s.elapsed += dt;
      try {
        const target = moment.draw(s.phase, still ? stillShot[s.phase] : s.elapsed, s.stomps);
        if (target && targetButton.current) {
          const p = target.project(mine.camera);
          targetButton.current.style.left = (50 + 50 * p.x) + '%';
          targetButton.current.style.top = (50 - 50 * p.y) + '%';
        }
        score.current?.tick(s);
        if (!s.done && duration[s.phase] && s.elapsed >= (still ? .75 : duration[s.phase])) {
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
    if (phase === 'fetch' || phase === 'safe' || phase === 'trust') setLanded(true);
    if (phase === 'collapse') setPhase('reach');
    if (phase === 'pull') {
      if (pulls < 3) setPhase('reach');
      else {
        rememberRescue(miner, trip.id);
        setPhase('safe');
      }
    }
  }
  const act = phase === 'check' ? () => setPhase('trust') : phase === 'thief' ? () => setPhase('pursuit') : phase === 'reach' ? () => {
    setPulls(n => n + 1);
    setPhase('pull');
  } : null;
  const resume = <button data-test="walk-lift" onClick={onDone}>Keep mining</button>;
  return <section className="m-moment" data-test="guide-walk" data-phase={phase}
    aria-label="Shaft 7" onKeyDown={e => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); }}>
    <div className="m-moment-top">
      <span>SHAFT 7 · SHIFT {trip.trips}/3</span>
      <button className="m-link" data-test="walk-skip" onClick={onDone}>SKIP</button>
    </div>
    {act && <button ref={targetButton} tabIndex={-1} aria-hidden="true" className="m-moment-target" onClick={act} />}
    <div className="m-moment-script" aria-live="polite" aria-atomic="true">
      {phase === 'block' ? <>
        <p>They reach for your geiger. {trip.name} gets there first.</p>
      </> : phase === 'snatch' ? <>
        <p>A giggle. Then your pick is gone.</p>
      </> : phase === 'collapse' ? <>
        <p>The boards give way under your boots.</p>
      </> : phase === 'check' ? <>
        <p>{trip.name} won’t stand down until you’re all right.</p>
        <button data-test="walk-comfort" onClick={act}>Hold out your hand</button>
      </> : phase === 'trust' && landed ? <>
        <p>Your hands stop shaking when {trip.name} takes your thumb.</p>
        {resume}
      </> : phase === 'thief' ? <>
        <p>That’s your pickaxe. {trip.name} is waiting for a sign.</p>
        <button data-test="walk-signal" onClick={act}>Point down the tunnel</button>
      </> : phase === 'fetch' && landed ? <>
        <p>Handle first. Just the way you taught {trip.name}.</p>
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
