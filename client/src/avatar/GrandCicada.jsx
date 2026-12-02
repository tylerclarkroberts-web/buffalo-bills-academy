// The Grand Cicada: a satire luxury watch for whoever sits second on the poker leaderboard (server/pokerBoard.js).
// All original art. A Grand Seiko-inspired idea — Japanese minimalism, a pale snowflake-like dial veined like a
// cicada wing, sharp faceted hands and indices, a blued gliding seconds hand — without copying their logo or marks.
// Steel and silver, a step below the gold Roly Polyex, still classy. The seconds hand glides (Spring Drive, not a tick).
import React, { useId } from 'react';
import '../grand-cicada.css';

const STEEL = ['#f6f4ef', '#d0d3d6', '#8b9096', '#4c5156'];
const rot = (cx, cy, r, deg) => { const a = (deg - 90) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };

/** A stylized cicada, wings spread, seen from above. Used at 12 o'clock and on the crown. */
function Cicada({ cx, cy, s = 1, silver = '#e8ece8', vein = '#8a9a90', body = '#6b756e' }) {
  return (
    <g transform={`translate(${cx} ${cy}) scale(${s})`} aria-hidden="true">
      <ellipse cx="-7.2" cy="1" rx="7.4" ry="3.6" fill={silver} stroke={vein} strokeWidth="0.45" transform="rotate(-26 -7.2 1)" />
      <ellipse cx="7.2" cy="1" rx="7.4" ry="3.6" fill={silver} stroke={vein} strokeWidth="0.45" transform="rotate(26 7.2 1)" />
      <path d="M-11 -1.2C-8 -3.2 -3 -2.2 -1 0M-11 1.6C-7.5 -.2 -3.5 .6 -1 2M-9 3.2C-6 1.4 -3 2.2 -1.2 3.4" fill="none" stroke={vein} strokeWidth="0.35" opacity=".85" />
      <path d="M11 -1.2C8 -3.2 3 -2.2 1 0M11 1.6C7.5 -.2 3.5 .6 1 2M9 3.2C6 1.4 3 2.2 1.2 3.4" fill="none" stroke={vein} strokeWidth="0.35" opacity=".85" />
      <ellipse cx="0" cy="1.4" rx="2.1" ry="5.2" fill={body} stroke="#3d4440" strokeWidth="0.35" />
      <ellipse cx="0" cy="-4.2" rx="1.7" ry="1.9" fill={body} stroke="#3d4440" strokeWidth="0.35" />
      <circle cx="-0.7" cy="-4.5" r="0.35" fill="#1c221e" /><circle cx="0.7" cy="-4.5" r="0.35" fill="#1c221e" />
      <path d="M-1.1 -5.8C-2.4 -8 -3.6 -8.6 -4.4 -8.2" fill="none" stroke={body} strokeWidth="0.45" strokeLinecap="round" />
      <path d="M1.1 -5.8C2.4 -8 3.6 -8.6 4.4 -8.2" fill="none" stroke={body} strokeWidth="0.45" strokeLinecap="round" />
    </g>
  );
}

/** Everything inside the 200 x 260 watch box; the case is centred on (100, 130). `mini` leaves out the small print. */
export function GrandCicadaArt({ mini = false, glint = false, strap = true, uid }) {
  const g = (n) => `url(#${uid}${n})`;
  const marks = Array.from({ length: 60 }, (_, i) => {
    const long = i % 5 === 0, major = i % 15 === 0;
    return { i, long, major, a: i * 6, inner: major ? 44 : long ? 48 : 53, outer: 56.5 };
  });
  // Faint branching veins, like a cicada wing or birch, clipped to the dial.
  const veins = [
    'M70 96C86 110 90 124 96 142C100 156 108 164 122 168',
    'M128 98C114 112 112 126 108 144C106 156 116 166 130 170',
    'M74 150C90 146 102 154 108 168',
    'M126 148C114 146 106 156 100 170',
    'M88 108C96 118 98 128 94 138',
    'M112 108C104 118 102 128 106 138',
    'M80 124C92 122 100 130 118 126',
  ];
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}st`} x1="0" y1="0" x2="1" y2="1">{STEEL.map((c, i) => <stop key={i} offset={i / 3} stopColor={c} />)}</linearGradient>
        <linearGradient id={`${uid}stv`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#6a7076" /><stop offset=".35" stopColor="#f4f2ec" /><stop offset=".6" stopColor="#b8bdc2" /><stop offset="1" stopColor="#5a6066" /></linearGradient>
        <radialGradient id={`${uid}dial`} cx=".42" cy=".32" r=".85"><stop offset="0" stopColor="#f7faf6" /><stop offset=".45" stopColor="#e4eee6" /><stop offset="1" stopColor="#c5d4c8" /></radialGradient>
        <linearGradient id={`${uid}facet`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fbfaf6" /><stop offset=".48" stopColor="#cfd5d8" /><stop offset=".52" stopColor="#8d949a" /><stop offset="1" stopColor="#e8ece8" /></linearGradient>
        <linearGradient id={`${uid}blue`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8eb4ff" /><stop offset=".4" stopColor="#2c4ea8" /><stop offset="1" stopColor="#152a66" /></linearGradient>
        <clipPath id={`${uid}glass`}><circle cx="100" cy="130" r="57" /></clipPath>
        <linearGradient id={`${uid}sheen`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".7" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      </defs>
      {strap && <g>
        {[[0, 66], [194, 260]].map(([y0, y1], k) => <g key={k}>
          <rect x="62" y={y0} width="76" height={y1 - y0} rx="3" fill={g('stv')} stroke="#4c5156" strokeWidth="1.1" />
          <rect x="86" y={y0} width="28" height={y1 - y0} fill={g('st')} opacity=".95" />
          {Array.from({ length: Math.floor((y1 - y0) / 11) }, (_, i) => <path key={i} d={`M62 ${y0 + 6 + i * 11}H138`} stroke="#4c5156" strokeWidth=".8" opacity=".5" />)}
          <path d={`M86 ${y0}V${y1}M114 ${y0}V${y1}`} stroke="#4c5156" strokeWidth=".8" opacity=".55" />
        </g>)}
      </g>}
      {/* Zaratsu-like polished case: a smooth, sharp-edged bezel, not a fluted one */}
      <circle cx="100" cy="130" r="82" fill={g('stv')} stroke="#3f4448" strokeWidth="1.4" />
      <circle cx="100" cy="130" r="76.5" fill={g('st')} />
      <circle cx="100" cy="130" r="70" fill="none" stroke="#9aa2a8" strokeWidth="1.2" />
      <circle cx="100" cy="130" r="68.2" fill="none" stroke="#f4f2ec" strokeWidth="0.7" opacity=".8" />
      <circle cx="100" cy="130" r="57" fill={g('dial')} stroke="#7a847c" strokeWidth="1.1" />
      <g clipPath={g('glass')} opacity={mini ? .28 : .42}>
        {veins.map((d, i) => <path key={i} d={d} fill="none" stroke="#8fa094" strokeWidth="0.7" />)}
      </g>
      {/* sharp faceted indices; 12 is the cicada */}
      {marks.filter((m) => !m.major || m.i !== 0).map((m) => {
        const [x1, y1] = rot(100, 130, m.inner, m.a), [x2, y2] = rot(100, 130, m.outer, m.a);
        if (m.long) return <path key={m.i} d={`M${x1} ${y1}L${x2} ${y2}`} stroke={g('facet')} strokeWidth={m.major ? 3.2 : 2.2} strokeLinecap="butt" />;
        return <path key={m.i} d={`M${x1} ${y1}L${x2} ${y2}`} stroke="#5c6460" strokeWidth="0.7" />;
      })}
      <Cicada cx="100" cy="76" s={mini ? 0.92 : 1.0} />
      {!mini && <g fontFamily="Palatino, 'Palatino Linotype', 'Iowan Old Style', Georgia, serif" fill="#3d4440" textAnchor="middle">
        <text x="100" y="116" fontSize="7.2" fontWeight="700" letterSpacing="1.8">GRAND CICADA</text>
        <text x="100" y="152" fontSize="4.4" letterSpacing="1.4" opacity=".86">SPRING DRIVE</text>
        <text x="100" y="159" fontSize="3.4" letterSpacing="1.1" opacity=".7">WING BEAT</text>
        <text x="100" y="174" fontSize="3.3" letterSpacing="1.3" opacity=".7">AUTUMN MADE</text>
      </g>}
      {/* steel crown: a small cicada perched on a polished winder, drawn after the case so it is not buried */}
      <g>
        <rect x="181" y="122" width="16" height="16" rx="4" fill={g('stv')} stroke="#4c5156" strokeWidth="1.1" />
        {!mini && <path d="M185 123.5v13M189 123.5v13M193 123.5v13" stroke="#4c5156" strokeWidth=".7" opacity=".5" />}
        <Cicada cx="197" cy="130" s="0.52" silver="#eef1ee" vein="#5c6660" body="#4a524c" />
      </g>
      {/* date at 3, a clean window */}

      <rect x="132" y="124.5" width="15" height="11" rx="1.2" fill="#f7f6f1" stroke="#5c6460" strokeWidth=".7" />
      <text x="139.5" y="133.2" fontSize="7.4" fontWeight="700" textAnchor="middle" fill="#2a2e2c" fontFamily="Georgia, serif">2</text>
      {/* faceted dauphine hands at ten past ten */}
      <path d="M100 130L86 114L100 122L91 108Z" fill={g('facet')} stroke="#3f4448" strokeWidth=".45" />
      <path d="M100 130L128 98L104 122L134 92Z" fill={g('facet')} stroke="#3f4448" strokeWidth=".45" />
      {/* blued gliding seconds hand */}
      <g className="gc-sec" style={{ transformOrigin: '100px 130px', transformBox: 'view-box' }}>
        <path d="M100 148V88" stroke={g('blue')} strokeWidth="1.15" />
        <circle cx="100" cy="88.5" r="1.6" fill={g('blue')} />
        <circle cx="100" cy="148.5" r="2.1" fill={g('blue')} />
      </g>
      <circle cx="100" cy="130" r="3.6" fill={g('st')} stroke="#3f4448" strokeWidth=".7" />
      <circle cx="100" cy="130" r="1.5" fill={g('blue')} />
      <path d="M52 112A52 52 0 0 1 112 78" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" fill="none" opacity=".45" />
      {glint && <g clipPath={g('glass')}><rect className="gc-glint" x="30" y="40" width="26" height="180" fill={g('sheen')} /></g>}
    </g>
  );
}

/** The whole watch as a picture. `strap` shows the bracelet, `glint` sweeps a highlight. The seconds hand glides. */
export function GrandCicada({ size = 120, strap = true, glint = true, mini = false, className = '', title = 'The Grand Cicada' }) {
  const uid = `gc${useId().replace(/[^\w]/g, '')}`;
  const vb = strap ? '0 0 200 260' : '8 46 192 168';
  const [w, h] = strap ? [size, size * 1.3] : [size, size * 168 / 192];
  return (
    <svg viewBox={vb} width={w} height={h} className={`gc-watch ${className}`} role="img" aria-label={title} data-test="grand-cicada">
      <GrandCicadaArt mini={mini} glint={glint} strap={strap} uid={uid} />
    </svg>
  );
}

/** Drawn on a Bust's body (viewBox 100 x 110): a wrist raised at the lower right, the watch turned a little toward you. */
export function WristCicada({ uid = 'gcw' }) {
  return (
    <g className="b-watch b-watch-cicada" data-test="avatar-cicada" transform="translate(52 72) rotate(-16 20 26) scale(.2)">
      <GrandCicadaArt mini glint uid={uid} />
    </g>
  );
}
