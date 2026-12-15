import React, { useEffect, useId, useRef } from 'react';
import { portrait } from './sprites.js';
import { drawGulch } from './menuLand.js';

/** One low-res backdrop for the title screen, lobby and rule book. */
export function Gulch() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (!w || !h) return;
      const scale = Math.min(1, 640 / w, 480 / h);
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      drawGulch(canvas);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);
  return <canvas ref={ref} className="hd-gulch" aria-hidden="true" />;
}

export function Figure({ person, mode = 'win' }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current, x = c.getContext('2d');
    x.clearRect(0, 0, c.width, c.height);
    x.fillStyle = '#35204c61';
    x.beginPath(); x.ellipse(72, 146, 47, 9, 0, 0, Math.PI * 2); x.fill();
    x.drawImage(portrait(person, mode), 0, 0, c.width, c.height);
  }, [person, mode]);
  return <canvas ref={ref} className="hd-figure" width="144" height="160" aria-hidden="true" />;
}

// Block letters cut to the same grid. The upper row casts a short shadow on the lower one.
const LETTER = {
  G: 'M11 0H54L64 10V25H43V17H21V56H43V46H33V31H64V62L54 72H11L0 61V11Z',
  F: 'M0 0H60V19H22V29H52V47H22V72H0Z',
  R: 'M0 0H53L63 10V36L53 46L66 72H42L31 49H22V72H0ZM22 17V32H42V17Z',
  P: 'M0 0H54L64 10V40L54 50H23V72H0ZM23 17V33H42V17Z',
  A: 'M15 0H51L68 72H44L42 60H24L22 72H0ZM33 15L27 44H39Z',
  T: 'M0 0H62V20H42V72H20V20H0Z',
  Y: 'M0 0H24L35 26L46 0H70L46 48V72H23V48Z',
};
const LETTERS = [
  ['G', 46, 12, -11, 'coral'], ['F', 130, 5, -1, 'mint'], ['R', 206, 13, 9, 'sky'],
  ['P', 0, 96, -9], ['A', 66, 92, -4], ['R', 135, 90, 1], ['T', 203, 92, 4], ['Y', 267, 98, 10],
];
const COLORS = {
  coral: ['#ff9969', '#ff4536', '#d82829', '#8f223b'], mint: ['#c7ff80', '#60e743', '#18a04a', '#12775e'],
  sky: ['#9ffaff', '#37caff', '#2084ff', '#304aaa'], gold: ['#fffda2', '#ffdd23', '#ff9716', '#c14a24'],
};
export function Logo({ small }) {
  const uid = useId();
  return (
    <h1 className={`hd-word ${small ? 'small' : ''}`} aria-label="THE GFR Party">
      <svg viewBox="-19 -6 376 202" aria-hidden="true">
        <defs>
          {Object.entries(COLORS).map(([k, [hi, mid, lo]]) => (
            <linearGradient key={k} id={`${uid}${k}`} x1="0" y1="0" x2="0.14" y2="1">
              <stop stopColor={hi} /><stop offset=".45" stopColor={mid} />
              <stop offset=".46" stopColor={lo} /><stop offset=".95" stopColor={mid} />
            </linearGradient>
          ))}
          {Object.entries(LETTER).map(([k, d]) => <path key={k} id={`${uid}${k}`} d={d} fillRule="evenodd" />)}
        </defs>
        <g strokeLinejoin="round">
          {LETTERS.map(([letter, x, y, angle, color = 'gold'], i) => {
            const href = `#${uid}${letter}`, [hi, , , shade] = COLORS[color];
            return (
              <g key={i} transform={`translate(${x} ${y}) rotate(${angle} 32 36) scale(${i < 3 ? 1.18 : 1} 1)`}>
                <use href={href} y="10" fill={shade} stroke="#182044" strokeWidth="12" />
                <use href={href} fill={shade} stroke="#182044" strokeWidth="12" />
                <use href={href} y="8" fill={shade} stroke={shade} strokeWidth="3" />
                <use href={href} fill={`url(#${uid}${color})`} stroke={hi} strokeWidth="2.5" />
              </g>
            );
          })}
        </g>
        <text x="-6" y="50" transform="rotate(-14 0 50)" fontFamily="Anton, Impact, sans-serif" fontSize="30" paintOrder="stroke" stroke="#182044" strokeWidth="8" strokeLinejoin="round" fill="#fff5c9">THE</text>
        <path d="M318 22L325 36L341 38L329 50L332 65L318 58L304 65L307 50L295 38L311 36Z" stroke="#182044" strokeWidth="7" strokeLinejoin="round" fill="#ffbe20" />
        <path d="M318 22L318 43L295 38L311 36ZM318 43L341 38L329 50L332 65Z" fill="#fff89e" />
      </svg>
    </h1>
  );
}
