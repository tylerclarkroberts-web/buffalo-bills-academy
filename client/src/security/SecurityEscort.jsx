import React, { useEffect, useState } from 'react';
import { intercom, steps, thud } from './sfx.js';

const LINES = [
  [0, 'STEP AWAY FROM THE TABLE, PAL.'],
  [1500, 'MANAGEMENT WANTS A WORD.'],
  [2900, 'WATCH YOUR STEP. WE DON’T.'],
];

/** One of the two. Identical on purpose: same smile, same blink, half a beat apart. */
function Guard({ side, badge }) {
  return (
    <svg className={`sec-guard sec-guard-${side}`} viewBox="0 0 200 420" aria-hidden="true">
      <path d="M14 420V236C14 186 52 164 100 164s86 22 86 72v184Z" fill="#161b22" />
      <path d="M78 166l22 40 22-40" fill="#cfd3cc" /><path d="M94 180h12l6 90-12 16-12-16Z" fill="#0b0d10" />
      <rect x="82" y="136" width="36" height="36" fill="#c9b7a6" />
      <ellipse cx="100" cy="92" rx="50" ry="62" fill="#d8c7b6" />
      <path d="M46 62C50 18 150 18 154 62L162 72H38Z" fill="#10141a" /><rect x="84" y="36" width="32" height="16" rx="3" fill="#c9a44a" />
      <g className="sec-eyes">
        <ellipse cx="78" cy="88" rx="13" ry="9" fill="#fff" /><ellipse cx="122" cy="88" rx="13" ry="9" fill="#fff" />
        <circle cx="78" cy="88" r="2.6" fill="#000" /><circle cx="122" cy="88" r="2.6" fill="#000" />
      </g>
      <path d="M62 118Q100 146 138 118Q100 132 62 118Z" fill="#5b1f1c" />
      <path d="M68 122l64 0" stroke="#f2ead9" strokeWidth="3" strokeDasharray="6 1.5" />
      <g transform="translate(128 232)"><path d="M0 0l20-8 20 8-4 30-16 12-16-12Z" fill="#c9a44a" /><text x="20" y="22" textAnchor="middle" fontSize="13" fontFamily="monospace" fill="#1a1408">{badge}</text></g>
    </svg>
  );
}

/** The haul-away: about five seconds, no skipping. Then the door shuts. */
export default function SecurityEscort({ onDone }) {
  const [line, setLine] = useState(LINES[0][1]);
  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    intercom(); steps(10, 0.33);
    const timers = LINES.map(([at, text]) => setTimeout(() => { setLine(text); intercom(); }, at));
    if (!calm) timers.push(setTimeout(() => thud(), 4300));
    timers.push(setTimeout(onDone, calm ? 2800 : 5000));
    return () => timers.forEach(clearTimeout);
  }, []);
  return (
    <div className="sec-escort" role="alertdialog" aria-label="Security is taking you to Back Room B-4" data-test="security-escort">
      <div className="sec-drag">
        <div className="sec-hall"><i /><i /><i /><i /></div>
        <div className="sec-beam" />
        <Guard side="left" badge="0417" />
        <Guard side="right" badge="0417" />
      </div>
      <div className="sec-badgeflash" aria-hidden="true"><b>★</b> ACADEMY SECURITY</div>
      <p className="sec-intercom" aria-live="assertive">{line}</p>
      <div className="sec-slam" aria-hidden="true"><span>BACK ROOM<b>B-4</b></span></div>
    </div>
  );
}
