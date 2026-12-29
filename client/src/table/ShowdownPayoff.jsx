// The reveal before a big-pot cutscene on a showdown hand: the board, then every shown hand flips in turn (losing
// hands first, weakest first, the winner last), the winning hand name stamps in, the five winning cards lift and glow
// while the rest dim, and the pot counts up to the winner. It holds briefly, then goes straight into the cutscene.
// It can't be skipped: no tap, no button, no Escape.
// Only sd.reveals is drawn, and the server only puts seats that reached showdown there, so folded cards never show.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Card } from '../Card.jsx';
import { chips } from '../util.js';
import * as music from './music.js';
import { reducedMotion } from '../themes/store.js';
import { headline, showdownSummary } from './Showdown.jsx';
import { mainWinnerSeats, payoffBeats, payoffHandoff, payoffMood, payoffOrder } from './showdownBeforeBig.js';
import { showKey } from './bighand/watched.js';
import './showdown.css';
import './showdownPayoff.css';

// ---- sound: the showdown's own synth palette (heartbeat, drumroll, ta-da), silent when the table's ♪ is off ----
let ac = null;
function audio() {
  try { if (!music.state().on) return null; } catch { return null; }
  try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume().catch(() => {}); return ac; } catch { return null; }
}
function tone(freq, at, dur, type = 'triangle', gain = 0.14) {
  const a = audio(); if (!a) return;
  const t = a.currentTime + at;
  const o = a.createOscillator(); const g = a.createGain(); o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
}
function flipTick(i) { tone(520 + i * 70, 0, 0.12, 'square', 0.05); }
function stampHit() { tone(90, 0, 0.35, 'sine', 0.5); tone(180, 0.01, 0.2, 'triangle', 0.18); }
function tada() { [[392, 0], [523.25, 0.1], [659.25, 0.2], [783.99, 0.3]].forEach(([f, dt]) => tone(f, dt, 1.0)); }
function softFall() { tone(330, 0, 0.5, 'sine', 0.1); tone(247, 0.18, 0.6, 'sine', 0.1); }

const easeOut = (x) => 1 - Math.pow(1 - x, 3);

export function ShowdownPayoff({ sd, myId = null, myFoldedCards = null, onDone, onGone, leaving = false }) {
  const order = useMemo(() => payoffOrder(sd), [sd]);
  const beats = useMemo(() => payoffBeats(order.length), [order.length]);
  const summary = useMemo(() => showdownSummary(sd), [sd]);
  const mood = useMemo(() => payoffMood(sd, myId), [sd, myId]);
  const reduced = useMemo(reducedMotion, []);
  const [elapsed, setElapsed] = useState(0);
  const sounded = useRef(new Set());
  const done = useRef(false);
  const finished = useRef(onDone); finished.current = onDone;

  // The same unskippable clock as the cutscene: it counts only while the page is on screen.
  useEffect(() => {
    let raf = 0, last = null, elapsedNow = 0;
    const handoff = payoffHandoff(beats, reduced);
    const tick = (now) => {
      const dt = last === null || document.hidden ? 0 : Math.min(200, Math.max(0, now - last));
      last = document.hidden ? null : now;
      elapsedNow += dt;
      setElapsed(elapsedNow);
      if (elapsedNow >= handoff) {
        if (!done.current) { done.current = true; finished.current?.(); }
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    import('./bighand/show3d.js').catch(() => {}); // warm the cutscene so the handoff is quick
    return () => cancelAnimationFrame(raf);
  }, [reduced, beats]);

  const t = reduced ? beats.end : elapsed;
  const final = t >= beats.end;
  const flipped = order.filter((_, i) => t >= beats.flipAt[i]).length;
  const stamped = t >= beats.stamp;

  useEffect(() => {
    if (reduced) return;
    const fire = (k, fn) => { if (!sounded.current.has(k)) { sounded.current.add(k); fn(); } };
    for (let i = 0; i < flipped; i++) fire('f' + i, () => flipTick(i));
    if (stamped) fire('stamp', () => { stampHit(); if (mood === 'lose') softFall(); else tada(); });
  }, [flipped, stamped, reduced, mood]);

  // No key gets past the reveal. The overlay itself takes every pointer event.
  const box = useRef(null);
  useEffect(() => {
    box.current?.focus();
    const swallow = (e) => {
      if (showKey(e, false) === 'pass') return;
      e.preventDefault(); e.stopPropagation();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', swallow, true);
    return () => window.removeEventListener('keydown', swallow, true);
  }, []);

  if (!sd || sd.kind !== 'showdown') return null;
  const { main, pots } = headline(sd);
  const winners = main?.winners || [];
  const winSeats = mainWinnerSeats(sd);
  const total = (sd.pots || []).reduce((a, p) => a + p.amount, 0);
  const best = new Set(stamped ? winners.flatMap((w) => w.best || []) : []);
  const winnerBest = new Set(winners.flatMap((w) => w.best || []));
  const potTarget = winners.length === 1 ? (winners[0]?.amount || main?.amount || 0) : (main?.amount || 0);
  const prog = t < beats.pot ? 0 : Math.min(1, (t - beats.pot) / (beats.end - beats.pot));
  const counted = Math.round(potTarget * easeOut(prog));
  const foldedEvalCards = myFoldedCards?.length === 2 ? myFoldedCards : null;

  return createPortal(
    <div ref={box} tabIndex={-1} onAnimationEnd={(e) => { if (e.target === e.currentTarget && e.animationName === 'sdp-out') onGone?.(); }} className={`sd sdp mood-${mood} ${final ? 'sdp-final' : ''} ${stamped ? 'sdp-stamped' : ''}`} data-test="sd-payoff" data-mood={mood} data-final={final ? '1' : '0'} data-leaving={leaving ? '1' : '0'} aria-modal="true" role="dialog" aria-label={`Showdown result, hand ${sd.number}`}>
      {stamped && mood === 'win' && !reduced && <div className="sdp-flash" aria-hidden="true" />}
      <div className="sd-col">
        <div className="sd-top"><span className="sd-kick">Showdown · Hand #{sd.number}</span><span className="sd-kick">Pot {chips(total)}</span></div>
        <div className="sd-board" data-test="sd-board">{sd.board.map((c) => <div key={c} className={`sd-bc ${stamped && !best.has(c) ? 'dim' : ''} ${stamped && best.has(c) ? 'sdp-lift' : ''}`}><Card card={c} size="sm" highlight={stamped && best.has(c)} /></div>)}</div>
        <div className="sdp-result" aria-live="polite">
          <p className="sd-kick sdp-kicker">{stamped ? (winners.length > 1 ? 'Split pot' : 'Winner') : ' '}</p>
          <h2 className={`display sd-big sdp-winner ${stamped ? 'in' : ''}`} data-test="sd-banner">{winners.length > 1 ? winners.map((w) => w.name).join(' & ') : `${winners[0]?.name || ''} wins`}</h2>
          <p className={`sdp-stamp ${stamped ? 'in' : ''}`} data-test="sdp-stamp">{(winners[0]?.hand || '').toUpperCase()}</p>
          {stamped && summary.why && <p className="sd-why sdp-why" data-test="sd-why">{summary.why}</p>}
        </div>
        <ul className="sd-list sdp-list" data-test="sd-list">
          {order.map((r, i) => {
            const shown = t >= beats.flipAt[i];
            const won = winSeats.has(r.seat);
            const kNote = stamped ? summary.kickerNotes[r.seat] : null;
            return (
              <li key={r.seat} className={`${shown ? 'sdp-in' : 'sdp-wait'} ${won && stamped ? 'won' : ''} ${stamped && !won ? 'sdp-lost' : ''}`} data-test="sdp-row" data-seat={r.seat} data-shown={shown ? '1' : '0'}>
                <span className="sd-ln">{r.name}{won && stamped && <span className="sd-wbadge">Win</span>}</span>
                <span className="sd-lc sdp-hole">{r.cards.map((c) => <span key={c} className={`sdp-hc ${stamped && won && winnerBest.has(c) ? 'sdp-lift' : ''}`}><Card card={c} size="sm" highlight={stamped && won && winnerBest.has(c)} /></span>)}</span>
                <span className="sd-lh">{r.hand}{kNote && <span className="sd-lk"> · {kNote}</span>}</span>
              </li>
            );
          })}
        </ul>
        <div className={`sdp-pot ${t >= beats.pot ? 'in' : ''}`} data-test="sdp-pot">
          <span className="sdp-chips" aria-hidden="true"><i /><i /><i /></span>
          <span className="sd-amt">{winners.length > 1 ? winners.map((w) => `${w.name} ${chips(Math.round((w.amount || 0) * easeOut(prog)))}`).join(' · ') : `Takes ${chips(counted)}`}</span>
        </div>
        {pots.length > 1 && <ul className={`sd-pots sdp-pots ${t >= beats.pot ? 'in' : ''}`} data-test="sd-pots">{pots.map((p, i) => <li key={i}><b>{p.label}</b> {chips(p.amount)}: {p.winners.map((w) => `${w.name}${p.winners.length > 1 ? ` ${chips(w.amount)}` : ''}`).join(' & ')} <i>{p.winners[0]?.hand}</i></li>)}</ul>}
        {foldedEvalCards && (
          <div className="sd-folded-me" data-test="sd-folded-me">
            <span className="sd-fm-lbl">You folded</span>
            <span className="sd-lc">{foldedEvalCards.map((c) => <Card key={c} card={c} size="sm" />)}</span>
          </div>
        )}
      </div>
    </div>
  , document.body);
}
