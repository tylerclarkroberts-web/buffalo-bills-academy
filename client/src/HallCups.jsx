import React, { useId } from 'react';

/**
 * The Hall of Champions trophies: one bespoke cup per tourney room, each drawn to match its room.
 * Pure SVG (gradients only, no images). viewBox 0 0 120 150; the trophy stands on y ≈ 140.
 */
const METAL = {
  tin:     ['#f1f3f4', '#b9bfc4', '#7d858c', '#454b51'],
  iron:    ['#8d8a84', '#4a4742', '#26241f', '#121110'],
  copper:  ['#ffd2a6', '#d9824b', '#9a4e24', '#54260f'],
  brass:   ['#fff0b8', '#d9ad4e', '#9a7222', '#523a0e'],
  gold:    ['#fff6c8', '#f3cf62', '#c2922a', '#6e4d0c'],
  silver:  ['#ffffff', '#d6dbe3', '#959dab', '#4c5260'],
  walnut:  ['#8a5530', '#5a3418', '#351d0c', '#1c0e05'],
  mahogany:['#9a4a2c', '#65291a', '#3c140b', '#1f0905'],
  leather: ['#a8432c', '#74241a', '#47120c', '#240806'],
};

function useMetal() {
  const uid = useId().replace(/[^\w]/g, '');
  const id = (k) => 'hc' + uid + k;
  const defs = (
    <defs>
      {Object.entries(METAL).map(([k, [a, b, c, d]]) => (
        <linearGradient key={k} id={id(k)} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={c} /><stop offset=".18" stopColor={b} /><stop offset=".36" stopColor={a} />
          <stop offset=".55" stopColor={b} /><stop offset=".82" stopColor={c} /><stop offset="1" stopColor={d} />
        </linearGradient>
      ))}
      <linearGradient id={id('shine')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      <radialGradient id={id('glow')} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#fff" stopOpacity=".5" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
    </defs>
  );
  const m = (k) => 'url(#' + id(k) + ')';
  return { defs, m, id };
}

const Shadow = () => <ellipse cx="60" cy="142" rx="40" ry="4.5" fill="#000" opacity=".45" />;

/* ---------- 1. Dirtbag Dungeon: a dented, riveted tin pail with a wire bail, on a stained concrete block ---------- */
function DungeonCup() {
  const { defs, m } = useMetal();
  return (
    <svg viewBox="0 0 120 150" className="hc-trophy" aria-hidden="true">
      {defs}
      <Shadow />
      {/* bare bulb on its cord */}
      <line x1="60" y1="0" x2="60" y2="9" stroke="#1a1a1a" strokeWidth="1.2" />
      <path d="M56 8 h8 v4 l2 3 a6 6 0 1 1 -12 0 l2 -3 z" fill="#ffe6a3" stroke="#8a7a50" strokeWidth=".8" />
      <circle cx="60" cy="17" r="14" fill="#ffd27a" opacity=".18" />
      {/* wire bail */}
      <path d="M31 50 C34 18 86 18 89 50" fill="none" stroke="#3a3d40" strokeWidth="2.2" />
      <path d="M52 24 q8 -5 16 0" fill="none" stroke="#5a4636" strokeWidth="4" strokeLinecap="round" />
      {/* pail body, dented on the right */}
      <path d="M28 48 H92 L88 112 Q87 118 80 118 H40 Q33 118 32 112 Z" fill={m('tin')} stroke="#3d4348" strokeWidth="1.2" />
      <path d="M92 48 L88 112" stroke="#2c3136" strokeWidth="1" />
      <path d="M84 66 l-6 5 5 6 -5 4" fill="none" stroke="#5b6167" strokeWidth="1.1" opacity=".8" />
      <path d="M86 62 l-5 4" stroke="#e9edef" strokeWidth=".8" opacity=".6" />
      {/* rim */}
      <ellipse cx="60" cy="48" rx="32" ry="6.5" fill="#2a2d30" stroke="#c9ced2" strokeWidth="2.2" />
      <ellipse cx="60" cy="48" rx="27" ry="4.4" fill="#15171a" />
      {/* riveted bands */}
      <path d="M29.5 60 H90.5" stroke="#6b7278" strokeWidth="3" />
      <path d="M31.8 104 H88.2" stroke="#6b7278" strokeWidth="3" />
      {[36, 48, 60, 72, 84].map((x) => <circle key={'a' + x} cx={x} cy="60" r="1.3" fill="#e3e7ea" stroke="#4a5056" strokeWidth=".5" />)}
      {[38, 49, 60, 71, 82].map((x) => <circle key={'b' + x} cx={x} cy="104" r="1.3" fill="#e3e7ea" stroke="#4a5056" strokeWidth=".5" />)}
      {/* stencilled plate */}
      <rect x="42" y="72" width="36" height="22" rx="1.5" fill="none" stroke="#4d5359" strokeWidth="1" strokeDasharray="2 1.5" />
      <text x="60" y="87" textAnchor="middle" fontFamily="'JetBrains Mono', monospace" fontWeight="700" fontSize="9" fill="#3b4045" letterSpacing="1">No.1</text>
      {/* rust and grime */}
      <ellipse cx="40" cy="96" rx="4" ry="2.5" fill="#8a4a22" opacity=".45" />
      <ellipse cx="76" cy="112" rx="5" ry="2" fill="#7a3f1c" opacity=".4" />
      <path d="M36 64 v30" stroke="#fff" strokeWidth="2" opacity=".28" strokeLinecap="round" />
      {/* concrete plinth */}
      <path d="M22 120 H98 V138 H22 Z" fill="#5a5854" stroke="#2c2b29" strokeWidth="1.2" />
      <path d="M22 120 H98 V124 H22 Z" fill="#73706b" />
      <path d="M40 124 l3 6 -2 4 M78 125 l-2 5 3 6" fill="none" stroke="#34332f" strokeWidth=".9" />
      <ellipse cx="62" cy="133" rx="9" ry="2.2" fill="#2f3a24" opacity=".55" />
    </svg>
  );
}

/* ---------- 2. Sore Saddle Saloon: a tooled-leather saddle cup with a horseshoe and stirrups for handles ---------- */
function SaloonCup() {
  const { defs, m } = useMetal();
  return (
    <svg viewBox="0 0 120 150" className="hc-trophy" aria-hidden="true">
      {defs}
      <Shadow />
      {/* stirrup handles */}
      <path d="M30 52 C8 52 6 84 26 90" fill="none" stroke={m('brass')} strokeWidth="4" strokeLinejoin="round" />
      <path d="M90 52 C112 52 114 84 94 90" fill="none" stroke={m('brass')} strokeWidth="4" strokeLinejoin="round" />
      <path d="M14 86 h10 M96 86 h10" stroke="#6e4c12" strokeWidth="2.4" />
      {/* saddle-horn lid */}
      <path d="M40 40 C40 30 50 28 60 28 C70 28 80 30 80 40 Z" fill={m('leather')} stroke="#2a0a06" strokeWidth="1" />
      <path d="M54 29 C52 18 56 14 60 14 C64 14 68 18 66 29 Z" fill={m('leather')} stroke="#2a0a06" strokeWidth="1" />
      <ellipse cx="60" cy="15" rx="7" ry="2.6" fill={m('brass')} stroke="#5a3c0c" strokeWidth=".8" />
      {/* bowl: leather body with a copper lip */}
      <path d="M28 42 H92 C92 70 84 92 70 96 H50 C36 92 28 70 28 42 Z" fill={m('leather')} stroke="#2a0a06" strokeWidth="1.2" />
      <path d="M26 40 H94 V46 H26 Z" fill={m('copper')} stroke="#54260f" strokeWidth="1" />
      <ellipse cx="60" cy="40" rx="34" ry="5" fill={m('copper')} stroke="#54260f" strokeWidth="1" />
      <ellipse cx="60" cy="40" rx="28" ry="3.2" fill="#3a1608" />
      {/* tooled stitching */}
      <path d="M33 52 C33 74 40 88 51 92 M87 52 C87 74 80 88 69 92" fill="none" stroke="#d99a6a" strokeWidth=".9" strokeDasharray="2 2" opacity=".8" />
      {/* horseshoe emblem */}
      <path d="M50 62 C50 80 70 80 70 62" fill="none" stroke={m('brass')} strokeWidth="4.2" strokeLinecap="round" />
      <path d="M50 62 l-1.5 -3 M70 62 l1.5 -3" stroke="#f4d27a" strokeWidth="2" />
      {[[53, 70], [60, 75.5], [67, 70]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r=".9" fill="#3a2406" />)}
      {/* stem and sawn-log base */}
      <path d="M54 96 H66 L68 112 H52 Z" fill={m('copper')} stroke="#54260f" strokeWidth="1" />
      <ellipse cx="60" cy="113" rx="22" ry="4" fill={m('walnut')} stroke="#1c0e05" strokeWidth="1" />
      <path d="M30 114 H90 V132 Q90 136 84 136 H36 Q30 136 30 132 Z" fill={m('walnut')} stroke="#1c0e05" strokeWidth="1.2" />
      <ellipse cx="60" cy="114" rx="30" ry="5" fill="#7a4a28" stroke="#1c0e05" strokeWidth="1" />
      <ellipse cx="60" cy="114" rx="22" ry="3.2" fill="none" stroke="#4a2a12" strokeWidth=".8" />
      <ellipse cx="60" cy="114" rx="13" ry="1.9" fill="none" stroke="#4a2a12" strokeWidth=".8" />
      <path d="M34 122 H86 M34 128 H86" stroke="#2a1608" strokeWidth=".7" opacity=".6" />
    </svg>
  );
}

/* ---------- 3. Gold Digger's Den: a brass miner's pan heaped with nuggets, pick and shovel crossed behind ---------- */
function DiggerCup() {
  const { defs, m } = useMetal();
  return (
    <svg viewBox="0 0 120 150" className="hc-trophy" aria-hidden="true">
      {defs}
      <Shadow />
      {/* crossed pick and shovel */}
      <g stroke="#3a2410" strokeWidth=".8">
        <path d="M30 100 L84 22" stroke={m('walnut')} strokeWidth="4.5" />
        <path d="M90 100 L36 22" stroke={m('walnut')} strokeWidth="4.5" />
      </g>
      <path d="M70 14 C80 12 92 18 98 28 C90 22 82 20 76 24 L72 20 Z" fill={m('iron')} stroke="#121110" strokeWidth=".8" />
      <path d="M50 14 C40 12 28 18 22 28 C30 22 38 20 44 24 L48 20 Z" fill={m('iron')} stroke="#121110" strokeWidth=".8" />
      {/* pan */}
      <path d="M18 58 H102 L90 92 Q86 100 76 100 H44 Q34 100 30 92 Z" fill={m('brass')} stroke="#4a330a" strokeWidth="1.3" />
      <ellipse cx="60" cy="58" rx="42" ry="9" fill="#e9c463" stroke="#4a330a" strokeWidth="1.3" />
      <ellipse cx="60" cy="59" rx="36" ry="6.6" fill="#7a5a16" />
      {/* nuggets */}
      <path d="M40 58 l5 -7 8 1 3 6 -6 3 z" fill={m('gold')} stroke="#6e4d0c" strokeWidth=".7" />
      <path d="M54 57 l6 -9 9 -1 5 7 -5 5 z" fill={m('gold')} stroke="#6e4d0c" strokeWidth=".7" />
      <path d="M70 58 l4 -6 8 1 2 5 -6 3 z" fill={m('gold')} stroke="#6e4d0c" strokeWidth=".7" />
      <path d="M60 50 l3 -3 3 3 -3 2 z" fill="#fff6c8" />
      {/* pan ridges */}
      <path d="M26 70 H94 M30 80 H90" stroke="#6e4f12" strokeWidth=".9" opacity=".7" />
      <path d="M28 62 C28 78 32 90 40 96" fill="none" stroke="#fff6c8" strokeWidth="2" opacity=".45" strokeLinecap="round" />
      <text x="60" y="90" textAnchor="middle" fontFamily="Rye, Georgia, serif" fontSize="8" fill="#5a3f0a" opacity=".85">PAY DIRT</text>
      {/* stem with a brass lamp collar */}
      <path d="M50 100 H70 L66 112 H54 Z" fill={m('brass')} stroke="#4a330a" strokeWidth="1" />
      <ellipse cx="60" cy="112" rx="14" ry="3" fill={m('brass')} stroke="#4a330a" strokeWidth=".8" />
      {/* green felt plinth with brass corners */}
      <path d="M26 114 H94 V136 H26 Z" fill="#0f5a34" stroke="#052614" strokeWidth="1.2" />
      <path d="M26 114 H94 V118 H26 Z" fill="#177a46" />
      <path d="M26 132 H94 V136 H26 Z" fill={m('brass')} />
      <rect x="44" y="120" width="32" height="9" fill={m('brass')} stroke="#4a330a" strokeWidth=".6" />
      <text x="60" y="127" textAnchor="middle" fontFamily="'JetBrains Mono', monospace" fontWeight="700" fontSize="5.5" fill="#3a2806" letterSpacing=".6">CLAIM III</text>
    </svg>
  );
}

/* ---------- 4. Loco's Loot Locomotive: a brass locomotive boiler cup with a smokestack lid and driving wheels ---------- */
function LocoCup() {
  const { defs, m } = useMetal();
  const wheel = (cx) => (
    <g key={cx}>
      <circle cx={cx} cy="124" r="13" fill="#1a100a" stroke={m('brass')} strokeWidth="2.4" />
      <circle cx={cx} cy="124" r="9.5" fill={m('iron')} stroke="#0c0a08" strokeWidth=".8" />
      {[0, 45, 90, 135].map((a) => <line key={a} x1={cx - 9} y1="124" x2={cx + 9} y2="124" stroke="#b9bfc4" strokeWidth=".9" transform={'rotate(' + a + ' ' + cx + ' 124)'} opacity=".7" />)}
      <circle cx={cx} cy="124" r="3" fill={m('brass')} stroke="#4a330a" strokeWidth=".6" />
    </g>
  );
  return (
    <svg viewBox="0 0 120 150" className="hc-trophy" aria-hidden="true">
      {defs}
      <Shadow />
      {/* steam */}
      <g fill="#f4efe6" opacity=".22"><circle cx="60" cy="8" r="5" /><circle cx="68" cy="4" r="4" /><circle cx="52" cy="5" r="3.5" /></g>
      {/* smokestack with a flared cap (the lid) */}
      <path d="M52 14 H68 L66 34 H54 Z" fill={m('iron')} stroke="#0c0a08" strokeWidth="1" />
      <path d="M48 10 H72 L70 15 H50 Z" fill={m('brass')} stroke="#4a330a" strokeWidth=".8" />
      <ellipse cx="60" cy="10" rx="12" ry="2.4" fill="#1a1612" stroke={m('brass')} strokeWidth="1" />
      {/* steam dome */}
      <path d="M46 36 C46 26 74 26 74 36 Z" fill={m('brass')} stroke="#4a330a" strokeWidth="1" />
      {/* side rods as handles */}
      <path d="M26 50 C10 50 10 84 26 86" fill="none" stroke={m('brass')} strokeWidth="3.6" />
      <path d="M94 50 C110 50 110 84 94 86" fill="none" stroke={m('brass')} strokeWidth="3.6" />
      {/* boiler */}
      <path d="M26 36 H94 V96 Q94 102 88 102 H32 Q26 102 26 96 Z" fill={m('walnut')} stroke="#1c0e05" strokeWidth="1.2" />
      <path d="M26 36 H94 V42 H26 Z" fill={m('brass')} />
      {[50, 66, 82].map((y) => <g key={y}><path d={'M26 ' + y + ' H94'} stroke={m('brass')} strokeWidth="3" /><path d={'M26 ' + (y - 1.4) + ' H94'} stroke="#fff0b8" strokeWidth=".6" opacity=".6" /></g>)}
      {[34, 44, 54, 66, 76, 86].map((x) => [50, 66, 82].map((y) => <circle key={x + '-' + y} cx={x} cy={y} r=".9" fill="#4a330a" />))}
      {/* headlamp plate */}
      <circle cx="60" cy="58" r="9" fill={m('brass')} stroke="#4a330a" strokeWidth="1" />
      <circle cx="60" cy="58" r="6" fill="#fff3c0" stroke="#8a621a" strokeWidth=".8" />
      <path d="M57 55 a4 4 0 0 1 3 -1" stroke="#fff" strokeWidth="1.2" fill="none" opacity=".9" />
      <path d="M34 40 v58" stroke="#fff" strokeWidth="2" opacity=".12" />
      {/* cowcatcher */}
      <path d="M26 102 H94 L86 114 H34 Z" fill={m('iron')} stroke="#0c0a08" strokeWidth="1" />
      {[38, 46, 54, 60, 66, 74, 82].map((x) => <line key={x} x1={x} y1="103" x2={60 + (x - 60) * 0.7} y2="113" stroke="#b9bfc4" strokeWidth=".8" opacity=".6" />)}
      {/* wheels on a rail */}
      {wheel(38)}{wheel(82)}
      <path d="M38 127 H82" stroke="#9aa0a6" strokeWidth="1.6" />
      <path d="M14 138 H106 V141 H14 Z" fill="#6b7278" />
      <path d="M18 136 H102" stroke="#3a2410" strokeWidth="3" strokeDasharray="3 5" />
    </svg>
  );
}

/* ---------- 5. Whisky & Wagers Wigwam: a cut-crystal whisky decanter crowned with teepee poles, on oxblood leather ---------- */
function WigwamCup() {
  const { defs, m, id } = useMetal();
  return (
    <svg viewBox="0 0 120 150" className="hc-trophy" aria-hidden="true">
      {defs}
      <defs>
        <linearGradient id={id('crystal')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#8e98a8" /><stop offset=".25" stopColor="#eef2f8" /><stop offset=".5" stopColor="#c3cad6" /><stop offset=".78" stopColor="#f8fafc" /><stop offset="1" stopColor="#6f7888" />
        </linearGradient>
        <linearGradient id={id('amber')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e9a23b" /><stop offset="1" stopColor="#8a4a10" /></linearGradient>
      </defs>
      <Shadow />
      {/* teepee poles */}
      <g stroke={m('walnut')} strokeWidth="2.2" strokeLinecap="round">
        <path d="M60 4 L40 44" /><path d="M60 4 L80 44" /><path d="M60 2 L52 42" /><path d="M60 2 L68 42" /><path d="M60 1 V40" />
      </g>
      <path d="M55 12 l5 -3 5 3" stroke="#c8452c" strokeWidth="1.4" fill="none" />
      {/* crystal stopper */}
      <path d="M50 30 H70 L66 42 H54 Z" fill={'url(#' + id('crystal') + ')'} stroke="#5c6472" strokeWidth=".8" opacity=".95" />
      {/* neck */}
      <path d="M50 42 H70 V56 H50 Z" fill={'url(#' + id('crystal') + ')'} stroke="#5c6472" strokeWidth=".8" />
      <path d="M49 46 H71 M49 51 H71" stroke={m('gold')} strokeWidth="1.4" />
      {/* decanter body */}
      <path d="M46 56 H74 L92 78 V112 H28 V78 Z" fill={'url(#' + id('crystal') + ')'} stroke="#5c6472" strokeWidth="1" />
      {/* whisky */}
      <path d="M30 84 H90 V110 H30 Z" fill={'url(#' + id('amber') + ')'} opacity=".88" />
      <path d="M30 84 H90" stroke="#ffd27a" strokeWidth="1" opacity=".8" />
      {/* cut-crystal facets */}
      <g stroke="#ffffff" strokeWidth=".7" opacity=".55" fill="none">
        <path d="M46 58 L34 80 V110 M74 58 L86 80 V110 M60 58 V110" />
        <path d="M30 92 L44 80 L60 92 L76 80 L90 92 M30 104 L44 92 L60 104 L76 92 L90 104" />
      </g>
      <path d="M38 80 L42 114" stroke="#fff" strokeWidth="2.2" opacity=".5" strokeLinecap="round" />
      {/* oxblood leather base with gold studs */}
      <path d="M22 113 H98 V122 H22 Z" fill={m('leather')} stroke="#240806" strokeWidth="1" />
      {[30, 40, 50, 60, 70, 80, 90].map((x) => <circle key={x} cx={x} cy="117.5" r="1.3" fill={m('gold')} />)}
      <path d="M18 122 H102 V136 H18 Z" fill={m('mahogany')} stroke="#1f0905" strokeWidth="1.2" />
      <path d="M18 122 H102 V125 H18 Z" fill="#a8552f" opacity=".6" />
      <rect x="42" y="126" width="36" height="7" fill={m('gold')} stroke="#6e4d0c" strokeWidth=".5" />
      <text x="60" y="131.4" textAnchor="middle" fontFamily="'JetBrains Mono', monospace" fontWeight="700" fontSize="4.6" fill="#3a2806" letterSpacing=".4">WHISKY · WAGERS</text>
    </svg>
  );
}

/* ---------- 6. Big Bill's Back Room: a grand lidded gold loving cup with scrolled handles and chandelier crystals ---------- */
function BackRoomCup() {
  const { defs, m, id } = useMetal();
  const drop = (x, y) => <path key={x + '-' + y} d={'M' + x + ' ' + y + ' l2.4 4 -2.4 4 -2.4 -4 z'} fill="#f6fbff" stroke="#bcd0e6" strokeWidth=".5" opacity=".95" />;
  return (
    <svg viewBox="0 0 120 150" className="hc-trophy" aria-hidden="true">
      {defs}
      <defs>
        <radialGradient id={id('velvet')} cx=".5" cy=".2" r=".8"><stop offset="0" stopColor="#8a1236" /><stop offset="1" stopColor="#360414" /></radialGradient>
      </defs>
      <Shadow />
      {/* finial: a star over a ball */}
      <path d="M60 2 l2 4.2 4.6 .6 -3.4 3.2 .9 4.6 -4.1 -2.3 -4.1 2.3 .9 -4.6 -3.4 -3.2 4.6 -.6 z" fill={m('gold')} stroke="#6e4d0c" strokeWidth=".6" />
      <circle cx="60" cy="17" r="3.4" fill={m('gold')} stroke="#6e4d0c" strokeWidth=".6" />
      {/* domed lid */}
      <path d="M38 32 C38 20 82 20 82 32 Z" fill={m('gold')} stroke="#6e4d0c" strokeWidth="1" />
      <path d="M34 32 H86 V37 H34 Z" fill={m('gold')} stroke="#6e4d0c" strokeWidth=".9" />
      {/* chandelier crystal drops off the lid rim */}
      {[40, 48, 72, 80].map((x) => drop(x, 38))}
      {/* scrolled handles */}
      <path d="M32 44 C8 40 4 70 22 74 C32 76 34 66 27 64" fill="none" stroke={m('gold')} strokeWidth="4" strokeLinecap="round" />
      <path d="M88 44 C112 40 116 70 98 74 C88 76 86 66 93 64" fill="none" stroke={m('gold')} strokeWidth="4" strokeLinecap="round" />
      {/* bowl */}
      <path d="M30 38 H90 C90 66 80 84 66 88 H54 C40 84 30 66 30 38 Z" fill={m('gold')} stroke="#6e4d0c" strokeWidth="1.2" />
      <ellipse cx="60" cy="38" rx="30" ry="4.6" fill="#fff3b8" stroke="#6e4d0c" strokeWidth="1" />
      {/* engraved cartouche */}
      <path d="M46 52 Q60 46 74 52 V70 Q60 78 46 70 Z" fill="#8a1236" stroke="#fff0b0" strokeWidth="1.2" />
      <text x="60" y="66" textAnchor="middle" fontFamily="Rye, Georgia, serif" fontSize="13" fill="#ffe9a0">B</text>
      <path d="M36 42 C36 60 42 76 50 82" fill="none" stroke="#fffbe0" strokeWidth="2.4" opacity=".7" strokeLinecap="round" />
      {/* knopped stem */}
      <path d="M55 88 H65 L64 96 H56 Z" fill={m('gold')} stroke="#6e4d0c" strokeWidth=".8" />
      <ellipse cx="60" cy="99" rx="7" ry="3.4" fill={m('gold')} stroke="#6e4d0c" strokeWidth=".8" />
      <path d="M56 102 H64 L66 110 H54 Z" fill={m('gold')} stroke="#6e4d0c" strokeWidth=".8" />
      {/* tiered base: gold, velvet, gold */}
      <path d="M40 110 H80 L84 116 H36 Z" fill={m('gold')} stroke="#6e4d0c" strokeWidth=".9" />
      <path d="M32 116 H88 V126 H32 Z" fill={'url(#' + id('velvet') + ')'} stroke="#24030d" strokeWidth="1" />
      <path d="M32 116 H88" stroke={m('gold')} strokeWidth="1.6" />
      <path d="M26 126 H94 V136 Q94 138 90 138 H30 Q26 138 26 136 Z" fill={m('gold')} stroke="#6e4d0c" strokeWidth="1" />
      <path d="M30 131 H90" stroke="#fff6c8" strokeWidth=".7" opacity=".6" />
    </svg>
  );
}

export const TROPHIES = { cellar: DungeonCup, saloon: SaloonCup, parlor: DiggerCup, clubcar: LocoCup, baron: WigwamCup, backroom: BackRoomCup };

/** The bespoke trophy for a tourney room. Unclaimed cups sit unlit (dim) until someone takes the table. */
export function Trophy({ level, lit = true, size = 120, title }) {
  const T = TROPHIES[level] || BackRoomCup;
  return (
    <span className={'hc-trophy-wrap' + (lit ? ' lit' : ' unlit')} style={{ width: size }} role="img" aria-label={title || 'Champion’s Cup'}>
      <T />
    </span>
  );
}
