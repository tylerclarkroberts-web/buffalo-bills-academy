// The Roly Polyex: a satire luxury watch for whoever leads the poker leaderboard (server/pokerBoard.js).
// All original art. A gold fluted bezel on green enamel, a green sunburst dial, and a roly-poly pill bug where a
// certain famous crown would sit: five ball-tipped feelers fanned over a curled, plated body. The winder is a
// bug's head, the date window wears a compound-eye "cyclops", and the seconds hand ends in a tiny rolled-up bug.
import React, { useId } from 'react';
import { GrandCicadaArt } from './GrandCicada.jsx';
import { CasiRoachArt } from './CasiRoach.jsx';
import '../rolypolyex.css';

const GOLD = ['#fff0b0', '#f1c84b', '#b8860b', '#7a5608'];
const rot = (cx, cy, r, deg) => { const a = (deg - 90) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };

/** Everything inside the 200 x 260 watch box; the case is centred on (100, 130). `mini` leaves out the small print. */
export function RolyPolyexArt({ mini = false, glint = false, strap = true, uid }) {
  const g = (n) => `url(#${uid}${n})`;
  const flutes = Array.from({ length: 48 }, (_, i) => rot(100, 130, 0, 0) && [rot(100, 130, 76, i * 7.5), rot(100, 130, 69, i * 7.5)]);
  const dots = Array.from({ length: 12 }, (_, i) => i).filter((i) => i !== 0).map((i) => rot(100, 130, 62, i * 30));
  const batons = Array.from({ length: 12 }, (_, i) => i).filter((i) => i !== 0 && i % 3 !== 0).map((i) => ({ a: i * 30, p: rot(100, 130, 46, i * 30) }));
  const feelers = [[-52, 15], [-26, 19], [0, 21], [26, 19], [52, 15]]; // [angle, length]: a crown's five points, a bug's feelers
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}gold`} x1="0" y1="0" x2="1" y2="1">{GOLD.map((c, i) => <stop key={i} offset={i / 3} stopColor={c} />)}</linearGradient>
        <linearGradient id={`${uid}goldv`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#8d6508" /><stop offset=".35" stopColor="#fff0b0" /><stop offset=".6" stopColor="#d9a82a" /><stop offset="1" stopColor="#7a5608" /></linearGradient>
        <radialGradient id={`${uid}dial`} cx=".42" cy=".36" r=".8"><stop offset="0" stopColor="#2fbf6a" /><stop offset=".55" stopColor="#12803f" /><stop offset="1" stopColor="#063d1f" /></radialGradient>
        <linearGradient id={`${uid}enamel`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1fa75a" /><stop offset="1" stopColor="#06451f" /></linearGradient>
        <clipPath id={`${uid}glass`}><circle cx="100" cy="130" r="57" /></clipPath>
        <linearGradient id={`${uid}sheen`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".75" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      </defs>
      {strap && <g>
        {[[0, 66], [194, 260]].map(([y0, y1], k) => <g key={k}>
          <rect x="62" y={y0} width="76" height={y1 - y0} rx="3" fill={g('goldv')} stroke="#6b4a06" strokeWidth="1.2" />
          <rect x="88" y={y0} width="24" height={y1 - y0} fill={g('gold')} opacity=".9" />
          {Array.from({ length: Math.floor((y1 - y0) / 11) }, (_, i) => <path key={i} d={`M62 ${y0 + 6 + i * 11}H138`} stroke="#6b4a06" strokeWidth=".9" opacity=".65" />)}
          <path d={`M88 ${y0}V${y1}M112 ${y0}V${y1}`} stroke="#6b4a06" strokeWidth=".9" opacity=".7" />
        </g>)}
      </g>}
      {/* the winder: a bug's head with two feelers */}
      <g>
        <path d="M172 121q15-9 22-14M172 139q15 9 22 14" stroke="#b8860b" strokeWidth="2" fill="none" strokeLinecap="round" />
        <circle cx="194" cy="107" r="2.4" fill={g('gold')} /><circle cx="194" cy="153" r="2.4" fill={g('gold')} />
        <rect x="168" y="119" width="22" height="22" rx="8" fill={g('goldv')} stroke="#6b4a06" strokeWidth="1.2" />
        {!mini && <path d="M174 121v18M179 121v18M184 121v18" stroke="#6b4a06" strokeWidth="1" opacity=".6" />}
        <circle cx="186" cy="126" r="1.6" fill="#10331b" /><circle cx="186" cy="134" r="1.6" fill="#10331b" />
      </g>
      {/* case and fluted bezel */}
      <circle cx="100" cy="130" r="82" fill={g('goldv')} stroke="#6b4a06" strokeWidth="1.5" />
      <circle cx="100" cy="130" r="77" fill={g('gold')} />
      {!mini && flutes.map(([a, b], i) => <path key={i} d={`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`} stroke="#6b4a06" strokeWidth="1.6" opacity=".55" />)}
      <circle cx="100" cy="130" r="69" fill={g('enamel')} stroke="#6b4a06" strokeWidth="1" />
      {dots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={mini ? 2.2 : 2.6} fill={g('gold')} />)}
      <circle cx="100" cy="130" r="57" fill={g('dial')} stroke="#6b4a06" strokeWidth="1.5" />
      {!mini && Array.from({ length: 36 }, (_, i) => { const [x1, y1] = rot(100, 130, 12, i * 10), [x2, y2] = rot(100, 130, 56, i * 10); return <path key={i} d={`M${x1} ${y1}L${x2} ${y2}`} stroke="#7dffb0" strokeWidth=".6" opacity=".13" />; })}
      {batons.map((b, i) => <rect key={i} x="-1.8" y="-6" width="3.6" height="12" rx="1" fill={g('gold')} stroke="#6b4a06" strokeWidth=".5" transform={`translate(${b.p[0]} ${b.p[1]}) rotate(${b.a})`} />)}
      {[90, 180, 270].map((a) => { const [x, y] = rot(100, 130, 46, a); return <circle key={a} cx={x} cy={y} r="5" fill={g('gold')} stroke="#6b4a06" strokeWidth=".7" />; })}
      {/* the roly-poly where the crown goes: a curled plated body under five ball-tipped feelers */}
      <g>
        {feelers.map(([a, l], i) => { const [x, y] = rot(100, 100, l, a); return <g key={i}><path d={`M100 101L${x} ${y}`} stroke={g('gold')} strokeWidth="1.8" strokeLinecap="round" /><circle cx={x} cy={y} r="2.3" fill={g('gold')} stroke="#6b4a06" strokeWidth=".4" /></g>; })}
        <ellipse cx="100" cy="105" rx="13" ry="8.5" fill={g('gold')} stroke="#6b4a06" strokeWidth=".8" />
        <path d="M91 102q9 -4 18 0M89 105.5q11 -4.5 22 0M91.5 109q8.5 -3.5 17 0" stroke="#6b4a06" strokeWidth=".9" fill="none" />
        <circle cx="100" cy="101.6" r="3.4" fill="#fff0b0" stroke="#6b4a06" strokeWidth=".6" /><circle cx="98.9" cy="101" r=".7" fill="#10331b" /><circle cx="101.1" cy="101" r=".7" fill="#10331b" />
      </g>
      {!mini && <g fontFamily="'Cormorant Garamond', Georgia, 'Times New Roman', serif" fill="#fff0b0" textAnchor="middle">
        <text x="100" y="124" fontSize="8.6" fontWeight="700" letterSpacing="1.6">ROLY POLYEX</text>
        <text x="100" y="148" fontSize="4.6" letterSpacing=".9" opacity=".92">PILL BUG PERPETUAL</text>
        <text x="100" y="154.5" fontSize="3.6" letterSpacing=".7" opacity=".8">SUPERLATIVE ISOPOD</text>
        <text x="100" y="172" fontSize="3.6" letterSpacing="1.2" opacity=".85">SOIL MADE</text>
      </g>}
      {/* the date window under a compound-eye cyclops */}
      <rect x="128" y="124" width="16" height="12" rx="1.5" fill="#f6f2e6" stroke="#6b4a06" strokeWidth=".8" />
      <text x="136" y="133.2" fontSize="8" fontWeight="700" textAnchor="middle" fill="#10331b" fontFamily="Georgia, serif">8</text>
      <ellipse cx="136" cy="130" rx="10" ry="8.4" fill="#aef2c8" opacity=".24" stroke="#fff0b0" strokeWidth=".8" />
      {/* hands: leaf-shaped, set at ten past ten; the seconds hand ends in a rolled-up bug */}
      <path d="M100 130L84.5 112.5" stroke="#6b4a06" strokeWidth="6.2" strokeLinecap="round" /><path d="M100 130L84.5 112.5" stroke={g('gold')} strokeWidth="4.2" strokeLinecap="round" />
      <path d="M100 130L132 95" stroke="#6b4a06" strokeWidth="5" strokeLinecap="round" /><path d="M100 130L132 95" stroke={g('gold')} strokeWidth="3.2" strokeLinecap="round" />
      <g className="rpx-sec" style={{ transformOrigin: '100px 130px', transformBox: 'view-box' }}>
        <path d="M100 142V82" stroke="#e8fff0" strokeWidth="1" />
        <circle cx="100" cy="86" r="3.4" fill="#fff0b0" stroke="#6b4a06" strokeWidth=".5" /><path d="M97.6 85h4.8M97.4 87h5.2" stroke="#6b4a06" strokeWidth=".5" />
      </g>
      <circle cx="100" cy="130" r="4.2" fill={g('gold')} stroke="#6b4a06" strokeWidth=".8" />
      {/* the glass */}
      <path d="M52 112A52 52 0 0 1 112 78" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" fill="none" opacity=".38" />
      {glint && <g clipPath={g('glass')}><rect className="rpx-glint" x="30" y="40" width="26" height="180" fill={g("sheen")} /></g>}
    </g>
  );
}

/** The whole watch as a picture. `strap` shows the bracelet (viewBox grows), `glint` sweeps a highlight. */
export function RolyPolyex({ size = 120, strap = true, glint = true, mini = false, className = '', title = 'The Roly Polyex' }) {
  const uid = `rp${useId().replace(/[^\w]/g, '')}`;
  const vb = strap ? '0 0 200 260' : '8 46 192 168';
  const [w, h] = strap ? [size, size * 1.3] : [size, size * 168 / 192];
  return (
    <svg viewBox={vb} width={w} height={h} className={`rpx-watch ${className}`} role="img" aria-label={title} data-test="roly-polyex">
      <RolyPolyexArt mini={mini} glint={glint} strap={strap} uid={uid} />
    </svg>
  );
}

/** Drawn on a Bust's body (viewBox 100 x 110): a wrist raised at the lower right, the watch turned a little toward you. */
export function WristWatch({ uid = 'rpw', kind = 'roly' }) {
  const which = kind === 'cicada' ? 'cicada' : kind === 'roach' ? 'roach' : 'roly';
  const Art = which === 'cicada' ? GrandCicadaArt : which === 'roach' ? CasiRoachArt : RolyPolyexArt;
  const cls = which === 'cicada' ? 'b-watch b-watch-cicada' : which === 'roach' ? 'b-watch b-watch-roach' : 'b-watch';
  const test = which === 'cicada' ? 'avatar-cicada' : which === 'roach' ? 'avatar-roach' : 'avatar-watch';
  return (
    <g className={cls} data-test={test} transform="translate(52 72) rotate(-16 20 26) scale(.2)">
      <Art mini glint uid={uid} />
    </g>
  );
}
