// The badge beside each bug: what kind of bug it is, on a see-through disc in the player's colour.
// A bug of yours that can still go this turn gets a solid disc with a white ring.
import React from 'react';

const S = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' };

/** One glyph per bug type, drawn in a 24-unit box. `bg` is the disc colour, for cut-outs. */
const GLYPHS = {
  grunt: () => <><path {...S} strokeWidth="2.8" d="M5 19 18.5 5.5" /><path d="M18.5 5.5 21 3l-.6 3.4z" /><path {...S} strokeWidth="2.6" d="M7.5 13.5l3 3M4.5 19.5 3 21" /></>,
  shield: () => <path d="M12 2.5 20 6v5.5c0 5.2-3.4 8.6-8 10.5-4.6-1.9-8-5.3-8-10.5V6z" />,
  stinger: () => <><path d="M12 1.5 16 14l-4 8.5L8 14z" /><path {...S} strokeWidth="2" d="M6 9l2 2M18 9l-2 2" /></>,
  borer: ({ bg }) => <><path d="M12 22.5 6.5 6h11z" /><path {...S} stroke={bg} strokeWidth="1.4" d="M7.5 9.5 16 7.5M8.7 13.5l6.4-1.6M10 17.5l3.6-.9" /><path d="M8 2.5h8V6H8z" /></>,
  nurse: () => <path d="M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5z" />,
  mystic: () => <path d="M12 1.5l2.6 7.9L22.5 12l-7.9 2.6L12 22.5l-2.6-7.9L1.5 12l7.9-2.6z" />,
  spitter: () => <><path d="M17 5c3 4.2 4.5 6.4 4.5 8.5a4.5 4.5 0 0 1-9 0c0-2.1 1.5-4.3 4.5-8.5z" /><path {...S} strokeWidth="2.2" d="M2.5 11h6M4 15.5h5M2.5 20h7" /></>,
  hopper: () => <path d="M11 12C8.5 4.5 2.5 3.5 2 8.5c-.4 4.5 5 5.5 9 3.5zM13 12c2.5-7.5 8.5-8.5 9-3.5.4 4.5-5 5.5-9 3.5zM11 13.5c-3 1.5-6 4-5.5 6.5 2.5.5 4.5-2.5 5.5-6.5zM13 13.5c3 1.5 6 4 5.5 6.5-2.5.5-4.5-2.5-5.5-6.5z" />,
  bomber: () => <><circle cx="10.5" cy="14.5" r="7" /><path {...S} strokeWidth="2.4" d="m15 9 3.5-3.5" /><circle cx="20" cy="4" r="2" /></>,
  reaper: () => <><path {...S} strokeWidth="2.6" d="M6 22 15 3" /><path d="M15 3c3.5-.8 6.5.8 8 4-3.2-1.4-6-1-8.6.6z" /></>,
  scout: ({ bg }) => <><path d="M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12z" /><circle cx="12" cy="12" r="4" fill={bg} /><circle cx="12" cy="12" r="1.8" /></>,
  cloak: ({ bg }) => <><path d="M12 2.5c-5 0-8 4.5-8 10.5v8.5h16V13c0-6-3-10.5-8-10.5z" /><ellipse cx="12" cy="12.5" rx="3.8" ry="4.6" fill={bg} /><path {...S} stroke="currentColor" strokeWidth="1.6" d="M10 12h.1M14 12h.1" /></>,
  giant: () => <path d="M2.5 19h19L20 7.5l-4.5 4.2L12 4l-3.5 7.7L4 7.5z" />,
};

/** White glyph on dark colours, dark glyph on light ones. */
const inkFor = (hex) => {
  const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16);
  if (Number.isNaN(n)) return '#fff';
  const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 170 ? '#0f172a' : '#fff';
};

export function Crest({ type, color = '#64748b', ready = false }) {
  const Glyph = GLYPHS[type] || GLYPHS.grunt;
  const ink = inkFor(color);
  return (
    <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
      <circle cx="18" cy="18" r="16" fill={color} fillOpacity={ready ? 0.55 : 0.35} stroke="#fff" strokeOpacity={ready ? 0.9 : 0.35} strokeWidth={ready ? 2.6 : 1.6} />
      <g transform="translate(9 9) scale(0.75)" fill={ink} color={ink} opacity={ready ? 0.95 : 0.7}>
        <Glyph bg={color} />
      </g>
    </svg>
  );
}
