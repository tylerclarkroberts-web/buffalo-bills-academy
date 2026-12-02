// The Casi-roach: a satire cheap digital watch for whoever sits last on the poker money board (server/pokerBoard.js).
// All original art. A Casio-inspired idea — grimy resin, a scratched LCD, a peeling label — without copying their logo
// or type. It should look super gross and dodgy: sticky stains, a crooked crown, a flickering wrong time, a roach on
// the glass and one leg stuck in the strap.
import React, { useId } from 'react';
import '../casi-roach.css';

/** A grimy little cockroach, seen from above. */
function Roach({ cx, cy, s = 1, rot = 0, fill = '#3a2a18' }) {
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${rot}) scale(${s})`} aria-hidden="true">
      <ellipse cx="0" cy="1.2" rx="2.2" ry="4.6" fill={fill} />
      <ellipse cx="0" cy="-3.4" rx="1.5" ry="1.6" fill={fill} />
      <path d="M-0.7 -4.6C-2.2 -8 -3.8 -9.2 -5.2 -9.4" fill="none" stroke={fill} strokeWidth="0.45" strokeLinecap="round" />
      <path d="M0.7 -4.6C2.2 -8 3.8 -9.2 5.2 -9.4" fill="none" stroke={fill} strokeWidth="0.45" strokeLinecap="round" />
      <path d="M-2 0L-6.5 -1.5M-2.2 1.6L-7 2.2M-1.8 3.2L-6 5.4" fill="none" stroke={fill} strokeWidth="0.4" />
      <path d="M2 0L6.5 -1.5M2.2 1.6L7 2.2M1.8 3.2L6 5.4" fill="none" stroke={fill} strokeWidth="0.4" />
    </g>
  );
}

/** Everything inside the 200 x 260 watch box; the case is centred on (100, 130). `mini` leaves out the small print. */
export function CasiRoachArt({ mini = false, glint = false, strap = true, uid }) {
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}resin`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6a5a3a" />
          <stop offset=".35" stopColor="#3d3322" />
          <stop offset=".7" stopColor="#2a2318" />
          <stop offset="1" stopColor="#1a1510" />
        </linearGradient>
        <linearGradient id={`${uid}lcd`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6a7a4a" />
          <stop offset=".5" stopColor="#3e4a28" />
          <stop offset="1" stopColor="#2a3318" />
        </linearGradient>
        <linearGradient id={`${uid}stain`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5a3010" stopOpacity=".55" />
          <stop offset="1" stopColor="#2a1208" stopOpacity=".15" />
        </linearGradient>
        <clipPath id={`${uid}face`}><rect x="48" y="86" width="104" height="88" rx="6" /></clipPath>
        <clipPath id={`${uid}lcd`}><rect x="56" y="100" width="88" height="44" rx="2" /></clipPath>
      </defs>
      {strap && <g>
        {/* cheap rubber strap, a bit chewed */}
        <path d="M70 8C70 4 130 4 130 8V78H70Z" fill="#2a2418" stroke="#1a1510" strokeWidth="1.2" />
        <path d="M70 182H130V254C130 258 70 258 70 254Z" fill="#2a2418" stroke="#1a1510" strokeWidth="1.2" />
        {[18, 30, 42, 54, 66].map((y) => <rect key={y} x="96" y={y} width="8" height="6" rx="1" fill="#1a1510" />)}
        {[200, 212, 224, 236].map((y) => <rect key={y} x="96" y={y} width="8" height="6" rx="1" fill="#1a1510" />)}
        {/* a torn hole and a cockroach leg stuck in the lower strap */}
        <ellipse cx="84" cy="228" rx="5" ry="3.5" fill="#0c0a08" />
        <path d="M90 226C102 222 118 232 124 248" fill="none" stroke="#3a2a18" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M116 236L122 242" stroke="#2a1c10" strokeWidth="1.1" />
      </g>}
      {/* grimy, slightly lopsided resin case */}
      <rect x="36" y="72" width="132" height="116" rx="14" transform="rotate(-1.6 102 130)" fill={`url(#${uid}resin)`} stroke="#1a1510" strokeWidth="1.6" />
      <rect x="44" y="82" width="112" height="96" rx="8" transform="rotate(-1.2 100 130)" fill="#2e281c" stroke="#1c1810" strokeWidth="1" />
      {/* cracks */}
      <path d="M52 96C60 110 58 130 70 148M148 90C140 108 150 128 138 160" fill="none" stroke="#0c0a08" strokeWidth="0.7" opacity=".8" />
      <path d="M80 84L86 94L82 102" fill="none" stroke="#0c0a08" strokeWidth="0.55" />
      {/* sticky brown stains */}
      <ellipse cx="58" cy="168" rx="14" ry="8" fill={`url(#${uid}stain)`} transform="rotate(-20 58 168)" />
      <ellipse cx="142" cy="100" rx="10" ry="7" fill={`url(#${uid}stain)`} transform="rotate(30 142 100)" />
      <path d="M120 172C128 176 138 170 142 178" fill="none" stroke="#5a3010" strokeWidth="2.2" strokeLinecap="round" opacity=".45" />
      {/* crooked, loose crown */}
      <g transform="rotate(16 168 128)">
        <rect x="162" y="118" width="16" height="22" rx="3" fill="#4a4030" stroke="#1a1510" strokeWidth="1.1" />
        <path d="M165 121v16M170 121v16M175 121v16" stroke="#1a1510" strokeWidth=".7" opacity=".6" />
      </g>
      {/* scratched LCD */}
      <rect x="56" y="100" width="88" height="44" rx="2" fill={`url(#${uid}lcd)`} stroke="#1c2010" strokeWidth="1.2" />
      <g clipPath={`url(#${uid}lcd)`} fontFamily="ui-monospace, 'VT323', 'Courier New', monospace" fontWeight="700" textAnchor="middle">
        <text className="cr-time cr-time-a" x="100" y="132" fontSize="28" fill="#1a220c" letterSpacing="1">28:61</text>
        <text className="cr-time cr-time-b" x="100" y="132" fontSize="28" fill="#1a220c" letterSpacing="1">3:88</text>
        {/* scratches across the glass */}
        <path d="M60 108L140 136M70 140L130 112M90 104L96 142" stroke="#0c0a08" strokeWidth="0.45" opacity=".35" />
      </g>
      {/* a roach sitting on the LCD, antennae poking past the bezel */}
      <Roach cx="128" cy="112" s="1.15" rot="28" />
      {!mini && <g>
        {/* peeling 'CASI-ROACH' sticker, not a Casio wordmark */}
        <g transform="rotate(-7 100 156)">
          <path d="M62 148H136L132 164H64Z" fill="#d8c9a0" stroke="#3a3020" strokeWidth="0.6" />
          <path d="M128 148L140 142L136 164" fill="#c8b888" stroke="#3a3020" strokeWidth="0.5" />
          <text x="98" y="160" fontSize="7.2" fontFamily="Arial Narrow, Arial, sans-serif" fontWeight="700" letterSpacing="0.6" textAnchor="middle" fill="#2a2010">CASI-ROACH</text>
        </g>
        <text x="100" y="176" fontSize="4.2" fontFamily="Arial, sans-serif" letterSpacing="1.2" textAnchor="middle" fill="#6a5a3a">WATER? RESIST?</text>
        <text x="74" y="90" fontSize="4" fontFamily="Arial, sans-serif" fill="#5a4a30" opacity=".8">WR-30</text>
      </g>}
      {/* antennae poking out of the case gap at 12 */}
      <path d="M94 74C90 58 84 50 76 46" fill="none" stroke="#3a2a18" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M106 74C112 56 122 48 132 46" fill="none" stroke="#3a2a18" strokeWidth="1.1" strokeLinecap="round" />
      {/* a second, smaller roach creeping at the 6-o'clock lugs */}
      {!mini && <Roach cx="118" cy="186" s="0.7" rot="120" fill="#2a1c10" />}
      {glint && <g clipPath={`url(#${uid}face)`} opacity=".12"><rect className="cr-glint" x="48" y="86" width="20" height="88" fill="#fff8e0" /></g>}
    </g>
  );
}

/** The whole watch as a picture. `strap` shows the rubber, `glint` a weak smear of light. The time flickers. */
export function CasiRoach({ size = 120, strap = true, glint = true, mini = false, className = '', title = 'The Casi-roach' }) {
  const uid = `cr${useId().replace(/[^\w]/g, '')}`;
  const vb = strap ? '0 0 200 260' : '8 46 192 168';
  const [w, h] = strap ? [size, size * 1.3] : [size, size * 168 / 192];
  return (
    <svg viewBox={vb} width={w} height={h} className={`cr-watch ${className}`} role="img" aria-label={title} data-test="casi-roach">
      <CasiRoachArt mini={mini} glint={glint} strap={strap} uid={uid} />
    </svg>
  );
}

/** Drawn on a Bust's body (viewBox 100 x 110): a wrist raised at the lower right, the watch turned a little toward you. */
export function WristRoach({ uid = 'crw' }) {
  return (
    <g className="b-watch b-watch-roach" data-test="avatar-roach" transform="translate(52 72) rotate(-16 20 26) scale(.2)">
      <CasiRoachArt mini glint uid={uid} />
    </g>
  );
}
