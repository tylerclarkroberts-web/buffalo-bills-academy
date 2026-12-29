// Bunkmanji's on-screen half, shared by Shaft 7 and the valley: hold-to-dig, the haunting's banner, and the unearthing.
import React, { useEffect, useRef, useState } from 'react';
import { DIG_MS, HAZARDS, SOLO_LINE, STRIKE_MS } from '../../../server/engine/bunkmanji.js';
import './curse.css';

/** Hold for DIG_MS (pointer or Space). Letting go starts over. */
export function DigControl({ onDone, onPick, busy = false }) {
  const [progress, setProgress] = useState(0);
  const timer = useRef(null), calls = useRef({ onDone, onPick });
  calls.current = { onDone, onPick };
  const stop = () => { clearInterval(timer.current); timer.current = null; setProgress(0); };
  const start = () => {
    if (timer.current || busy) return;
    const from = performance.now();
    let picks = 0;
    calls.current.onPick?.();
    timer.current = setInterval(() => {
      const p = Math.min(1, (performance.now() - from) / DIG_MS);
      setProgress(p);
      if (Math.floor((p * DIG_MS) / 500) > picks) { picks++; calls.current.onPick?.(); }
      if (p >= 1) { stop(); calls.current.onDone?.(); }
    }, 50);
  };
  useEffect(() => {
    // Capture first: while the wall is in front of you, Space digs rather than swings.
    const key = (down) => (e) => {
      if (e.code !== 'Space' || e.target?.tagName === 'INPUT') return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (down && !e.repeat) start(); else if (!down) stop();
    };
    const d = key(true), u = key(false);
    window.addEventListener('keydown', d, true); window.addEventListener('keyup', u, true); window.addEventListener('blur', stop);
    return () => { window.removeEventListener('keydown', d, true); window.removeEventListener('keyup', u, true); window.removeEventListener('blur', stop); clearInterval(timer.current); };
  }, [busy]);
  return (
    <button type="button" className="bk-dig" data-test="bunkmanji-dig" disabled={busy}
      onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* unsupported */ } start(); }}
      onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onContextMenu={(e) => e.preventDefault()}>
      <svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" /><circle className="fill" cx="22" cy="22" r="19" pathLength="1" strokeDasharray={`${progress} 1`} /></svg>
      <span>{busy ? 'IT IS COMING OUT' : 'HOLD TO DIG'}</span>
    </button>
  );
}

const Eyes = ({ className }) => <span className={`bk-eyes ${className}`} aria-hidden="true"><i /><i /></span>;

/** `haunt`: { id, kind, result?, bug? }. No result yet means it is still coming. */
export function CurseFx({ haunt, still = false }) {
  if (!haunt) return null;
  const hazard = HAZARDS[haunt.kind], r = haunt.result, bug = String(haunt.bug || 'Your bug');
  return (
    <div key={haunt.id} className={`bk-fx ${haunt.kind}${r ? ' struck' : ''}${still ? ' still' : ''}`} data-test="bunkmanji-haunt" data-kind={haunt.kind} style={{ '--strike': `${STRIKE_MS}ms` }}>
      <div className="bk-wash" aria-hidden="true" />
      {!r && <><Eyes className="one" /><Eyes className="two" /></>}
      {r && <div className="bk-flash" aria-hidden="true" />}
      <div className="bk-banner" role="status">
        <small>BUNKMANJI</small>
        <b>{hazard.name}</b>
        {!r && <span>{hazard.warn}</span>}
      </div>
      {r && (
        <div className={`bk-rescue ${r.rescued ? 'saved' : 'solo'}`} data-test={r.rescued ? 'bunkmanji-rescue' : 'bunkmanji-solo'} role="alert">
          <span>{hazard.hit}</span>
          {r.rescued ? <b>{hazard.rescue(bug)}</b> : <b>{SOLO_LINE}</b>}
          <em>−{r.damage} HP{r.healed ? ` · +${r.healed} BUG RESCUE` : ''}</em>
        </div>
      )}
    </div>
  );
}

export function Unearthed({ show }) {
  if (!show) return null;
  return (
    <div className="bk-unearthed" data-test="bunkmanji-unearthed" role="alert">
      <Eyes className="lid" />
      <b>BUNKMANJI</b>
      <span>has appeared in your Games list.</span>
      <em>The curse has begun.</em>
    </div>
  );
}
