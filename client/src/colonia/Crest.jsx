// A colony's crest over each bug: its own glyph on a disc in the player's colour.
// A bug of yours that can still go this turn wears it on a white pin.
import React from 'react';

const S = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' };

/** One glyph per colony, drawn in a 24-unit box. `bg` is the disc colour, for cut-outs. */
const GLYPHS = {
  ants: () => <path d="M12 2.5c1 4.5 6.5 6.5 6.5 12a6.5 6.5 0 0 1-13 0c0-3.2 2-4.6 3.2-7.4 1 1.8 1.2 3 2.2 4 1-3 1.4-5.4 1.1-8.6z" />,
  ironclads: () => <path d="M12 2.5 20 6v5.5c0 5.2-3.4 8.6-8 10.5-4.6-1.9-8-5.3-8-10.5V6z" />,
  sticks: () => <path {...S} strokeWidth="2.8" d="M12 22V3M12 11 6.5 6.5M12 16l5.5-4.5M12 7l3-3" />,
  bombardiers: () => <><circle cx="10.5" cy="14.5" r="7" /><path {...S} strokeWidth="2.4" d="m15 9 3.5-3.5" /><circle cx="20" cy="4" r="2" /></>,
  weevils: () => <><path {...S} strokeWidth="2.4" d="M12 22v-9" /><path d="M12 13.5C12 8.5 8.5 6 3.5 6c0 5 3.5 7.5 8.5 7.5zM12 11c0-5 3.5-7.5 8.5-7.5 0 5-3.5 7.5-8.5 7.5z" /></>,
  cleanup: () => <><path {...S} strokeWidth="2.6" d="m18 2.5-6.5 10" /><path d="m7 11 7.5 3.6-2.6 7.4-9-4.2z" /></>,
  picasso: ({ bg }) => <><path d="M12 2.5a9.5 9.5 0 1 0 0 19c1.6 0 2.2-1.1 1.6-2.2-.7-1.3.2-2.8 1.6-2.8h3.1a3.2 3.2 0 0 0 3.2-3.2C21.5 7.3 17.2 2.5 12 2.5z" /><g fill={bg}><circle cx="7.5" cy="10" r="1.7" /><circle cx="11" cy="6.5" r="1.7" /><circle cx="16" cy="7.5" r="1.7" /><circle cx="7.8" cy="15" r="1.7" /></g></>,
  globeheads: () => <><path {...S} strokeWidth="2.2" d="M12 22V11M12 11 6 7.5M12 11l6-3.5M12 11V5.5" /><circle cx="5.5" cy="6.5" r="3" /><circle cx="18.5" cy="6.5" r="3" /><circle cx="12" cy="4.5" r="3" /></>,
  diving: () => <path d="M12 2.5c4.5 6.3 6.8 9.6 6.8 12.7a6.8 6.8 0 0 1-13.6 0c0-3.1 2.3-6.4 6.8-12.7z" />,
  caddis: () => <path d="m1.5 21 7.5-14 4.5 7 2.5-3.5L22.5 21z" />,
  lacewings: () => <><path d="M11 12C8.5 4.5 2.5 3.5 2 8.5c-.4 4.5 5 5.5 9 3.5zM13 12c2.5-7.5 8.5-8.5 9-3.5.4 4.5-5 5.5-9 3.5zM11 13.5c-3 1.5-6 4-5.5 6.5 2.5.5 4.5-2.5 5.5-6.5zM13 13.5c3 1.5 6 4 5.5 6.5-2.5.5-4.5-2.5-5.5-6.5z" /></>,
  lanterns: () => <><path {...S} strokeWidth="2" d="M9.5 6a2.5 2.5 0 0 1 5 0" /><path d="M8.5 7h7l1.5 3.5v7.5L15.5 21h-7L7 18v-7.5z" /></>,
  cicadas: () => <><path {...S} strokeWidth="2.4" d="M9 18V5.5l10-2.5v12.5" /><circle cx="6.3" cy="18" r="3" /><circle cx="16.3" cy="15.5" r="3" /></>,
  bertholdia: ({ bg }) => <><path d="M6.5 3.5h11L22 9 12 21.5 2 9z" /><path {...S} stroke={bg} strokeWidth="1.3" d="M2.5 9h19M9 3.5 12 9l3-5.5M12 9v12" /></>,
  longhorns: () => <><path {...S} strokeWidth="3" d="M10 16C6.5 12 4 7.5 3 2.5M14 16c3.5-4 6-8.5 7-13.5" /><circle cx="12" cy="18" r="4" /></>,
  steeze: () => <><path {...S} strokeWidth="2.2" d="M8 22V2.5" /><path d="m8 2.5 10.5 4L8 10.5z" /><circle cx="16.5" cy="19" r="2.6" /></>,
  skaters: () => <path {...S} strokeWidth="2.6" d="M2.5 9.5c3.2-3 6.3-3 9.5 0s6.3 3 9.5 0M2.5 16c3.2-3 6.3-3 9.5 0s6.3 3 9.5 0" />,
  lice: () => <><path d="M3 4.5h18v5H3z" /><path {...S} strokeWidth="2" d="M5 9.5v10M8.5 9.5v10M12 9.5v10M15.5 9.5v10M19 9.5v10" /></>,
  clearing: ({ bg }) => <><path d="M5 21.5h14l-2.5-2.5V8.5h-9V19z" /><ellipse cx="12" cy="8.5" rx="5.5" ry="2.5" /><ellipse cx="12" cy="8.5" rx="3" ry="1.2" fill="none" stroke={bg} strokeWidth="1.2" /></>,
  grotto: () => <><path {...S} strokeWidth="1.6" d="M12 1.5v11" /><circle cx="12" cy="16.5" r="4.8" /><circle cx="5" cy="8.5" r="1.5" /><circle cx="19" cy="6.5" r="1.5" /><circle cx="18" cy="14" r="1" /></>,
};

/** White glyph on dark colours, dark glyph on light ones. */
const inkFor = (hex) => {
  const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16);
  if (Number.isNaN(n)) return '#fff';
  const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 170 ? '#0f172a' : '#fff';
};

export function Crest({ tribe, color = '#64748b', ready = false }) {
  const Glyph = GLYPHS[tribe] || GLYPHS.ants;
  const ink = inkFor(color);
  return (
    <svg viewBox={ready ? '0 0 28 36' : '0 0 28 28'} width={ready ? 26 : 21} height={ready ? 33 : 21} aria-hidden="true">
      {ready && <path d="M14 35 7.6 26.4A13 13 0 1 1 20.4 26.4Z" fill="#fff" stroke="#0f172a" strokeWidth="1.6" strokeLinejoin="round" />}
      <circle cx="14" cy="14" r={ready ? 10.5 : 12.5} fill={color} stroke={ready ? 'none' : '#fff'} strokeWidth="2" />
      <g transform={ready ? 'translate(7.5 7.5) scale(0.54)' : 'translate(6.5 6.5) scale(0.625)'} fill={ink} color={ink}>
        <Glyph bg={color} />
      </g>
    </svg>
  );
}
