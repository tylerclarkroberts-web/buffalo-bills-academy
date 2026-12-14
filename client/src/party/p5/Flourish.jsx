import React, { useEffect, useRef, useState } from 'react';
import { Figure, Gulch } from '../retro/menu.jsx';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// A short iris reveal on navigation. It leaves the controls available throughout.
export function Wipe({ k }) {
  const previous = useRef(k), [reveal, setReveal] = useState(false);
  useEffect(() => {
    if (previous.current === k) return;
    previous.current = k;
    setReveal(true);
    const t = setTimeout(() => setReveal(false), 360);
    return () => clearTimeout(t);
  }, [k]);
  return reveal && !reduced() ? <div className="hd-iris" key={k} aria-hidden="true" /> : null;
}

// Renders during a replay must not restart the animation or delay playback.
function useCelebration(onDone, ms) {
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  const skip = reduced();
  useEffect(() => {
    const timer = setTimeout(() => done.current?.(), skip ? 0 : ms);
    return () => clearTimeout(timer);
  }, [ms, skip]);
  return !skip;
}

export function TurnCutIn({ person, onDone, line = "IT'S YOUR TURN!" }) {
  if (!useCelebration(onDone, 1500)) return null;
  return (
    <div className="hd-turn" aria-live="polite" data-test="p5-cutin">
      <Figure person={person} />
      <div><b>{line}</b><span>{person?.name || 'You'}</span></div>
    </div>
  );
}

export function AllOut({ people = [], title = 'ALL-OUT PARTY!', sub = '', onDone }) {
  if (!useCelebration(onDone, 2400)) return null;
  return (
    <div className="hd-winners" data-test="p5-allout" aria-label={title}>
      <Gulch />
      <div className="hd-rays" />
      <div className="hd-lineup">
        {people.slice(0, 4).map((p, i) => <Figure key={i} person={p} />)}
      </div>
      <b>{title}</b>
      {sub && <span>{sub}</span>}
    </div>
  );
}
