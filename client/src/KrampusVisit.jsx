// Christmas Eve 2026: Krampus calls on Kyle once, to say the Foreman's typing-test ban is lifted and exactly why it was there.
import React, { useEffect, useRef, useState } from 'react';
import { api, refreshSession } from './api.js';
import './krampus.css';

export const KRAMPUS_LINES = [
  'You ran into the Heeshee Mazode in Shaft 13 and bailed on the shift before it could take your bug.',
  'Bailing set off the Foreman\u2019s lock: a typing test at 80 WPM and 95% accuracy. \u201cTyler Clark Roberts is number one. His voice is number one. His pulse is number one. His backbone is number one. Tyler is number one.\u201d',
  'You went 0-for-11. Your best run: 45.8 WPM at 98.5% accuracy.',
  'So on Christmas Eve I came by, called off the Foreman, and lifted the ban. You can clock in again.',
];

/** A spare line-drawn Krampus: horns, long face, beard, tongue. Ink on the card, no clipart. */
function KrampusMark() {
  return (
    <svg className="kr-mark" viewBox="0 0 64 72" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 24 C14 22 9 15 11 6 C12 13 17 17 24 18" />
      <path d="M42 24 C50 22 55 15 53 6 C52 13 47 17 40 18" />
      <path d="M20 26 C20 20 44 20 44 26 L43 40 C43 47 38 51 32 51 C26 51 21 47 21 40 Z" />
      <path d="M24 31 L29 33 M40 31 L35 33" />
      <circle cx="27" cy="35" r="1" fill="currentColor" />
      <circle cx="37" cy="35" r="1" fill="currentColor" />
      <path d="M28 43 Q32 45 36 43" />
      <path d="M31 45 Q30 52 33 55 Q35 52 33 45" className="kr-tongue" />
      <path d="M22 48 C18 54 19 62 23 68 C26 63 27 58 28 52 M42 48 C46 54 45 62 41 68 C38 63 37 58 36 52 M28 52 C27 60 29 66 32 70 C35 66 37 60 36 52" />
    </svg>
  );
}

export function KrampusVisit({ visit }) {
  const [gone, setGone] = useState(false);
  const [busy, setBusy] = useState(false);
  const btn = useRef(null);
  useEffect(() => { btn.current?.focus({ preventScroll: true }); }, []);
  if (gone || visit?.kind !== 'krampus') return null;
  const dismiss = async () => {
    setBusy(true);
    try { await api('POST', '/visit/ack', { id: visit.id }); setGone(true); refreshSession().catch(() => {}); }
    catch { setBusy(false); }
  };
  return (
    <div className="kr-veil" role="dialog" aria-modal="true" aria-labelledby="kr-title" data-test="krampus-visit">
      <section className="kr-card">
        <KrampusMark />
        <p className="kr-kicker">Christmas Eve</p>
        <h2 id="kr-title" className="kr-title">Krampus</h2>
        <p className="kr-deck">The ban is lifted.</p>
        <div className="kr-copy">{KRAMPUS_LINES.map((l, i) => <p key={i}>{l}</p>)}</div>
        <button ref={btn} type="button" className="kr-btn" data-test="krampus-dismiss" disabled={busy} onClick={dismiss}>Got it</button>
      </section>
    </div>
  );
}
