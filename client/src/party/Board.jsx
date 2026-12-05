// Dead Bug Gulch, drawn: one SVG for the land and the spaces (built once), the Gold Buckle and traps on top, and the
// players' pieces as hatted heads that hop space to space. The camera is a CSS transform on the whole world.
import React, { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BOARD, W, H, SPACE_R, LANDMARKS } from '../../../server/party/board.js';
import { Head } from './bits.jsx';
import { SEAT_COLORS } from './kit.js';

const S = BOARD.spaces;
const KIND = {
  start: { top: '#f2b84b', side: '#b97f14' },
  blue: { top: '#3b82c4', side: '#245e95' },
  red: { top: '#e0453a', side: '#a52c23' },
  event: { top: '#f2b84b', side: '#b97f14' },
  lucky: { top: '#2f8f83', side: '#1d6159' },
  shop: { top: '#7b4a8f', side: '#54306a' },
};

/** A smooth path through points (Catmull-Rom → cubic Bézier). */
function smooth(pts, closed) {
  const P = closed ? [pts[pts.length - 1], ...pts, pts[0], pts[1]] : [pts[0], ...pts, pts[pts.length - 1]];
  let d = `M${pts[0][0]},${pts[0][1]}`;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 1; i <= n; i++) {
    const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0]},${p2[1]}`;
  }
  return d;
}
const loopIds = S.filter((s) => s.route === 'loop').map((s) => s.id);
const mineIds = [BOARD.fork, ...S.filter((s) => s.route === 'mine').map((s) => s.id), BOARD.join];
const LOOP_D = smooth(loopIds.map((i) => [S[i].x, S[i].y]), true);
const MINE_D = smooth(mineIds.map((i) => [S[i].x, S[i].y]), false);

function rnd(seed) { let a = seed; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; }

function Glyph({ kind }) {
  const w = '#fff8ea';
  if (kind === 'blue') return <g fill="none" stroke={w} strokeWidth="3.4" strokeLinecap="round"><path d="M-6,0H6M0,-6V6" /></g>;
  if (kind === 'red') return <g fill="none" stroke={w} strokeWidth="3.4" strokeLinecap="round"><path d="M-6,0H6" /></g>;
  if (kind === 'event') return <g fill="#1d130c"><rect x="-2.2" y="-9" width="4.4" height="11" rx="2" /><circle cx="0" cy="6.5" r="2.4" /></g>;
  if (kind === 'lucky') return <g fill={w}><path d="M0,-9 L2.4,-2.4 L9,0 L2.4,2.4 L0,9 L-2.4,2.4 L-9,0 L-2.4,-2.4Z" /></g>;
  if (kind === 'shop') return <g fill={w}><path d="M-7,-3h14l-1.5,10h-11z" /><path d="M-3.5,-3v-2.5a3.5,3.5 0 0 1 7,0V-3" fill="none" stroke={w} strokeWidth="2" /></g>;
  if (kind === 'start') return <text y="4.5" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="14" fill="#1d130c" letterSpacing=".5">GO</text>;
  return null;
}

function Space({ s }) {
  const k = KIND[s.kind] || KIND.blue, r = s.kind === 'start' ? SPACE_R + 4 : SPACE_R;
  return (
    <g transform={`translate(${s.x},${s.y})`}>
      <ellipse cx="1.5" cy="8" rx={r + 3} ry={r * 0.6} fill="url(#hdSpaceShadow)" />
      <circle cx="0" cy="4" r={r} fill={k.side} />
      <circle cx="0" cy="4" r={r} fill="none" stroke="#1d130c" strokeOpacity=".35" strokeWidth="1" />
      <circle cx="0" cy="0" r={r} fill={`url(#hdTop-${s.kind in KIND ? s.kind : 'blue'})`} />
      <circle cx="0" cy="0" r={r - 0.6} fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="1.2" />
      <circle cx="0" cy="0" r={r - 4} fill="none" stroke="#1d130c" strokeOpacity=".16" strokeWidth="1" />
      <path d={`M${-r * 0.72},${-r * 0.18} A${r * 0.78},${r * 0.78} 0 0 1 ${r * 0.5},${-r * 0.62} A${r * 0.9},${r * 0.7} 0 0 0 ${-r * 0.72},${-r * 0.18}Z`} fill="#fff" opacity=".42" />
      <Glyph kind={s.kind} />
    </g>
  );
}

function Cactus({ x, y, s = 1, flip }) {
  return (
    <g transform={`translate(${x},${y}) scale(${flip ? -s : s},${s})`}>
      <ellipse cx="5" cy="2" rx="18" ry="4.5" fill="url(#hdSpaceShadow)" />
      <path d="M-5,0 V-38 a5,5 0 0 1 10,0 V0Z" fill="url(#hdCactus)" stroke="#1f4d31" strokeWidth=".9" />
      <path d="M-5,-16 h-7 a4,4 0 0 1 -4,-4 v-10 a3.5,3.5 0 0 1 7,0 v7 h4Z" fill="url(#hdCactus)" stroke="#1f4d31" strokeWidth=".9" />
      <path d="M5,-22 h6 a4,4 0 0 0 4,-4 v-8 a3.5,3.5 0 0 0 -7,0 v5 h-3Z" fill="url(#hdCactus)" stroke="#1f4d31" strokeWidth=".9" />
      <path d="M-1.5,-40 V-2" stroke="#2c6a42" strokeWidth="1.5" />
    </g>
  );
}
function Rock({ x, y, s = 1 }) {
  return <g transform={`translate(${x},${y}) scale(${s})`}><ellipse cx="0" cy="3" rx="16" ry="4" fill="#1d130c" opacity=".14" /><path d="M-14,2 L-10,-8 L-2,-12 L8,-9 L14,2Z" fill="#b99a74" /><path d="M-2,-12 L8,-9 L14,2 L4,2Z" fill="#9c7f5c" /></g>;
}
function Skull({ x, y }) {
  return <g transform={`translate(${x},${y})`} fill="#fff4dc" stroke="#1d130c" strokeWidth="1.2"><path d="M-16,-6 q8,2 12,0 q4,-4 8,0 q4,2 12,0 q-2,6 -10,6 l-2,10 h-8 l-2,-10 q-8,0 -10,-6z" /><circle cx="-3" cy="2" r="1.6" fill="#1d130c" /><circle cx="3" cy="2" r="1.6" fill="#1d130c" /></g>;
}

function Saloon({ x, y }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <ellipse cx="0" cy="34" rx="70" ry="10" fill="#1d130c" opacity=".16" />
      <rect x="-56" y="-30" width="112" height="64" fill="url(#hdWoodWarm)" stroke="#1d130c" strokeWidth="2" />
      {[-20, -10, 0, 10, 20].map((py) => <path key={py} d={`M-55,${py + 2} H55`} stroke="#7a3f22" strokeOpacity=".35" strokeWidth="1" />)}
      <rect x="20" y="-29" width="35" height="62" fill="#3b1a0c" opacity=".16" />
      <path d="M-56,-30 v-18 h28 v-8 h56 v8 h28 v18Z" fill="#c8794d" stroke="#1d130c" strokeWidth="2" />
      <rect x="-40" y="-50" width="80" height="16" fill="#fff4dc" stroke="#1d130c" strokeWidth="1.5" />
      <text x="0" y="-38" textAnchor="middle" fontFamily="Rye, serif" fontSize="10.5" fill="#1d130c">RUSTY SPUR</text>
      <rect x="-60" y="-2" width="120" height="6" fill="#7a3f22" stroke="#1d130c" strokeWidth="1.5" />
      <rect x="-14" y="10" width="28" height="24" fill="#3b2213" /><path d="M-13,12 h12 v14 h-12z M1,12 h12 v14 h-12z" fill="#e9b35a" stroke="#1d130c" strokeWidth="1" />
      {[[-46, -22, 16], [28, -22, 16], [-46, 10, 14], [28, 10, 14]].map(([wx, wy, wh]) => <g key={`${wx}${wy}`}><rect x={wx} y={wy} width="18" height={wh} fill="url(#hdLamp)" stroke="#1d130c" strokeWidth="1.5" /><path d={`M${wx + 9},${wy} V${wy + wh} M${wx},${wy + wh / 2} H${wx + 18}`} stroke="#7a3f22" strokeWidth="1" /></g>)}
    </g>
  );
}
function Barn({ x, y }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <ellipse cx="0" cy="36" rx="66" ry="10" fill="#1d130c" opacity=".16" />
      <path d="M-52,36 V-6 L-30,-34 H30 L52,-6 V36Z" fill="url(#hdBarnRed)" stroke="#1d130c" strokeWidth="2" />
      {[-42, -32, -22, 22, 32, 42].map((px) => <path key={px} d={`M${px},${Math.abs(px) > 30 ? -6 + (52 - Math.abs(px)) * -1.2 : -32} V35`} stroke="#8e2a22" strokeOpacity=".45" strokeWidth="1" />)}
      <path d="M22,36 V-34 H30 L52,-6 V36Z" fill="#3b0d08" opacity=".18" />
      <path d="M-30,-34 L0,-54 L30,-34Z" fill="#a8342b" stroke="#1d130c" strokeWidth="2" />
      <path d="M-58,-4 L-30,-36 L0,-56 L30,-36 L58,-4" fill="none" stroke="#fff4dc" strokeWidth="4" strokeLinejoin="round" />
      <rect x="-20" y="2" width="40" height="34" fill="#7a2a22" stroke="#fff4dc" strokeWidth="3" /><path d="M-20,2 L20,36 M20,2 L-20,36" stroke="#fff4dc" strokeWidth="3" />
      <rect x="-9" y="-28" width="18" height="14" fill="#2b1a10" stroke="#fff4dc" strokeWidth="2.5" />
      <text x="0" y="-60" textAnchor="middle" fontFamily="'JetBrains Mono', monospace" fontSize="9" fontWeight="600" letterSpacing="2" fill="#1d130c" opacity=".55">THE BARN</text>
    </g>
  );
}
function Academy({ x, y }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <ellipse cx="6" cy="52" rx="140" ry="12" fill="#1d130c" opacity=".16" />
      <rect x="-120" y="-30" width="240" height="80" fill="url(#hdPlaster)" stroke="#1d130c" strokeWidth="2" />
      <path d="M-130,-30 L0,-62 L130,-30Z" fill="url(#hdRoof)" stroke="#1d130c" strokeWidth="2" />
      <path d="M0,-62 L130,-30 H0Z" fill="#2a1608" opacity=".18" />
      <rect x="-120" y="-30" width="240" height="6" fill="#1d130c" opacity=".12" />
      {[-96, -60, 60, 96].map((cx) => <g key={cx}><rect x={cx - 9} y="-14" width="18" height="40" fill="url(#hdGlass)" stroke="#1d130c" strokeWidth="1.5" /><path d={`M${cx},-14 V26 M${cx - 9},6 H${cx + 9}`} stroke="#1d130c" strokeOpacity=".5" strokeWidth="1" /></g>)}
      <rect x="-40" y="-20" width="80" height="20" fill="#1d130c" />
      <text x="0" y="-6" textAnchor="middle" fontFamily="Rye, serif" fontSize="9.5" fill="#f2b84b" letterSpacing=".5">BUFFALO BILL'S</text>
      <rect x="-14" y="6" width="28" height="44" fill="#6b4426" stroke="#1d130c" strokeWidth="1.5" />
    </g>
  );
}
function WaterTower({ x, y }) {
  return (
    <g transform={`translate(${x},${y})`} stroke="#1d130c" strokeWidth="1.5">
      <ellipse cx="0" cy="40" rx="24" ry="6" fill="#1d130c" opacity=".14" stroke="none" />
      <path d="M-16,40 L-12,0 M16,40 L12,0 M-14,22 L14,22 M-13,10 L13,32 M13,10 L-13,32" fill="none" />
      <path d="M-20,0 V-30 Q0,-36 20,-30 V0 Q0,6 -20,0Z" fill="#9c6a45" />
      <path d="M-22,-30 L0,-44 L22,-30Z" fill="#6b4426" />
      <path d="M-20,-18 Q0,-12 20,-18 M-20,-6 Q0,0 20,-6" fill="none" />
    </g>
  );
}
function Windmill({ x, y }) {
  return (
    <g transform={`translate(${x},${y})`} stroke="#1d130c" strokeWidth="1.5" fill="none">
      <ellipse cx="0" cy="40" rx="18" ry="5" fill="#1d130c" opacity=".14" stroke="none" />
      <path d="M-10,40 L0,-30 L10,40 M-7,18 H7 M-4,0 H4" />
      <g className="hd-mill"><circle cx="0" cy="-32" r="3" fill="#1d130c" />{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M0,-32 L0,-58" transform={`rotate(${a} 0 -32)`} stroke="#6b4426" strokeWidth="3" />)}</g>
      <path d="M0,-32 L22,-32 L28,-40 L28,-24Z" fill="#c8553a" />
    </g>
  );
}
function MineMouth({ x, y }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <path d="M-46,30 V-14 Q0,-58 46,-14 V30Z" fill="#7e3a26" />
      <path d="M-30,30 V-6 Q0,-38 30,-6 V30Z" fill="#1a1024" />
      <ellipse cx="0" cy="22" rx="22" ry="7" fill="#9b4dff" opacity=".55" className="hd-glow" />
      <path d="M-34,30 V-10 M34,30 V-10 M-38,-12 H38" stroke="#5a3a20" strokeWidth="7" strokeLinecap="round" />
      <rect x="-30" y="-36" width="60" height="14" fill="#fff4dc" stroke="#1d130c" strokeWidth="1.5" transform="rotate(-3)" />
      <text x="0" y="-26" textAnchor="middle" fontFamily="Rye, serif" fontSize="9" fill="#1d130c" transform="rotate(-3)">ACID MINES</text>
    </g>
  );
}
function Signpost({ x, y }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <rect x="-2" y="-34" width="4" height="36" fill="#6b4426" />
      <path d="M-34,-34 h28 l6,6 l-6,6 h-28z" fill="#fff4dc" stroke="#1d130c" strokeWidth="1.2" />
      <text x="-19" y="-24.5" textAnchor="middle" fontFamily="'JetBrains Mono', monospace" fontWeight="600" fontSize="6.5" fill="#1d130c">MINE</text>
      <path d="M2,-20 h22 l6,6 l-6,6 h-22z" fill="#fff4dc" stroke="#1d130c" strokeWidth="1.2" transform="scale(-1,1) translate(-4,0)" />
    </g>
  );
}

/** The land: sand, mesa, river, town, mine, the trails and every space. Static: drawn once. */
const Land = memo(function Land() {
  const r = rnd(7);
  const specks = Array.from({ length: 260 }, () => [r() * W, r() * H, 0.6 + r() * 1.6]);
  const tufts = Array.from({ length: 36 }, () => [r() * W, r() * H]);
  return (
    <svg className="hd-land" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
      <defs>
        <radialGradient id="hdSand" cx="50%" cy="45%" r="75%"><stop offset="0" stopColor="#f1dcb0" /><stop offset="1" stopColor="#e2bf86" /></radialGradient>
        <linearGradient id="hdRiver" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#3aa092" /><stop offset="1" stopColor="#24776d" /></linearGradient>
        <pattern id="hdRail" width="14" height="10" patternUnits="userSpaceOnUse"><rect width="5" height="10" fill="#6b4426" /></pattern>
        {Object.entries(KIND).map(([kk, c]) => <radialGradient key={kk} id={`hdTop-${kk}`} cx="38%" cy="30%" r="80%"><stop offset="0" stopColor={c.top} stopOpacity="1" /><stop offset=".0" stopColor={c.top} /><stop offset=".55" stopColor={c.top} /><stop offset="1" stopColor={c.side} /></radialGradient>)}
        <radialGradient id="hdSpaceShadow"><stop offset="0" stopColor="#1d130c" stopOpacity=".38" /><stop offset="1" stopColor="#1d130c" stopOpacity="0" /></radialGradient>
        <radialGradient id="hdSun" cx="18%" cy="6%" r="95%"><stop offset="0" stopColor="#fff6dc" stopOpacity=".55" /><stop offset=".45" stopColor="#fff1d0" stopOpacity=".08" /><stop offset="1" stopColor="#8a4a1e" stopOpacity=".22" /></radialGradient>
        <linearGradient id="hdMesaFace" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#d5643f" /><stop offset=".55" stopColor="#bd4d33" /><stop offset="1" stopColor="#9c3b28" /></linearGradient>
        <linearGradient id="hdMesaLit" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#f39a6a" /><stop offset="1" stopColor="#d9714a" /></linearGradient>
        <linearGradient id="hdRiverHi" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#6fd0bf" stopOpacity=".9" /><stop offset=".4" stopColor="#3aa092" stopOpacity="0" /></linearGradient>
        <linearGradient id="hdCactus" x1="0" x2="1"><stop offset="0" stopColor="#6cbb7f" /><stop offset=".45" stopColor="#3f8d59" /><stop offset="1" stopColor="#276140" /></linearGradient>
        <linearGradient id="hdWoodWarm" x1="0" x2="1"><stop offset="0" stopColor="#c97a4c" /><stop offset="1" stopColor="#a65b35" /></linearGradient>
        <linearGradient id="hdBarnRed" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#dc5446" /><stop offset="1" stopColor="#b23a30" /></linearGradient>
        <linearGradient id="hdPlaster" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#f7ecd6" /><stop offset="1" stopColor="#e2cfac" /></linearGradient>
        <linearGradient id="hdRoof" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#a06a46" /><stop offset="1" stopColor="#7a4a2e" /></linearGradient>
        <linearGradient id="hdGlass" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#d9eef5" /><stop offset=".5" stopColor="#9fc6d6" /><stop offset="1" stopColor="#6f97a8" /></linearGradient>
        <radialGradient id="hdLamp"><stop offset="0" stopColor="#fff2b8" /><stop offset="1" stopColor="#f0b54e" /></radialGradient>
        <filter id="hdGrain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="n" /><feColorMatrix in="n" type="matrix" values="0 0 0 0 .45  0 0 0 0 .3  0 0 0 0 .15  0 0 0 .55 -.18" /></filter>
        <filter id="hdLift" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="3" dy="6" stdDeviation="3.5" floodColor="#2a1608" floodOpacity=".32" /></filter>
        <filter id="hdSoft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="6" /></filter>
      </defs>
      <rect width={W} height={H} fill="url(#hdSand)" />
      <rect width={W} height={H} filter="url(#hdGrain)" opacity=".5" />
      {specks.map(([x, y, s], i) => <circle key={i} cx={x} cy={y} r={s} fill="#b88a52" opacity=".22" />)}
      {/* soft dunes */}
      <path d="M0,620 Q180,580 360,630 T720,610 V690 Q520,650 360,690 T0,680Z" fill="#e8c993" opacity=".7" />
      <path d="M0,1010 Q200,980 380,1020 T720,1000 V1060 Q500,1040 340,1070 T0,1060Z" fill="#e8c993" opacity=".6" />
      {/* Squatch Mesa */}
      <g transform={`translate(${LANDMARKS.mesa.x},${LANDMARKS.mesa.y + 40})`}>
        <ellipse cx="0" cy="96" rx="200" ry="22" fill="#1d130c" opacity=".12" />
        <ellipse cx="10" cy="98" rx="230" ry="28" fill="#5a2a12" opacity=".22" filter="url(#hdSoft)" />
        <path d="M-210,96 L-170,10 L-120,0 L-100,-40 L-40,-56 L40,-56 L96,-34 L120,4 L176,14 L210,96Z" fill="url(#hdMesaFace)" stroke="#6e2a18" strokeWidth="1.5" strokeOpacity=".5" />
        <path d="M-210,96 L-170,10 L-120,0 L-100,-40 L-40,-56 L-30,-56 L-60,96Z" fill="url(#hdMesaLit)" />
        <path d="M96,-34 L120,4 L176,14 L210,96 L150,96 L130,30 L100,10Z" fill="#7d2f1e" opacity=".35" />
        <path d="M-160,40 H170 M-180,70 H196 M-110,-10 H112" stroke="#a8432c" strokeWidth="3" opacity=".7" />
        <path d="M-40,-56 L40,-56 L30,-48 L-30,-48Z" fill="#f09a6c" />
        <text x="0" y="-70" textAnchor="middle" fontFamily="'JetBrains Mono', monospace" fontSize="9" fontWeight="600" letterSpacing="2.5" fill="#1d130c" opacity=".5">SQUATCH MESA</text>
      </g>
      <MineMouth x={LANDMARKS.mine.x} y={LANDMARKS.mine.y + 18} />
      {/* the river, bridged where the trail crosses */}
      <path d="M-10,700 C120,660 220,780 360,735 S600,690 730,760 V812 C600,742 480,786 360,790 S120,712 -10,752Z" fill="#c9a26b" stroke="#c9a26b" strokeWidth="14" strokeLinejoin="round" opacity=".55" />
      <path d="M-10,700 C120,660 220,780 360,735 S600,690 730,760 V812 C600,742 480,786 360,790 S120,712 -10,752Z" fill="url(#hdRiver)" />
      <path d="M-10,700 C120,660 220,780 360,735 S600,690 730,760 V812 C600,742 480,786 360,790 S120,712 -10,752Z" fill="url(#hdRiverHi)" />
      <path d="M-10,700 C120,660 220,780 360,735 S600,690 730,760" fill="none" stroke="#1d4f49" strokeOpacity=".35" strokeWidth="2" />
      <path d="M40,708 C130,690 210,762 300,752 M420,740 C500,720 580,716 680,752" stroke="#9fe0d2" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeDasharray="18 14" opacity=".8" className="hd-ripple" />
      {[[100, 732], [640, 745]].map(([x, y]) => <g key={x} transform={`translate(${x},${y})`}><rect x="-26" y="-26" width="52" height="52" fill="#a4774c" stroke="#1d130c" strokeWidth="1.5" rx="2" />{[-18, -6, 6, 18].map((d) => <path key={d} d={`M-26,${d} H26`} stroke="#6b4426" strokeWidth="1.5" />)}</g>)}
      {/* trails */}
      <path d={LOOP_D} fill="none" stroke="#5a3214" strokeOpacity=".16" strokeWidth="38" strokeLinejoin="round" transform="translate(2,4)" filter="url(#hdSoft)" />
      <path d={LOOP_D} fill="none" stroke="#c49a62" strokeWidth="30" strokeLinejoin="round" />
      <path d={LOOP_D} fill="none" stroke="#f6e7c8" strokeWidth="25" strokeLinejoin="round" />
      <path d={LOOP_D} fill="none" stroke="#fffaf0" strokeOpacity=".55" strokeWidth="8" strokeLinejoin="round" transform="translate(-2,-3)" />
      <path d={LOOP_D} fill="none" stroke="#c9a46e" strokeWidth="2" strokeDasharray="2 9" strokeLinecap="round" />
      <path d={MINE_D} fill="none" stroke="#1d130c" strokeOpacity=".16" strokeWidth="30" />
      <path d={MINE_D} fill="none" stroke="#5a3a24" strokeWidth="24" />
      <path d={MINE_D} fill="none" stroke="url(#hdRail)" strokeWidth="18" />
      <path d={MINE_D} fill="none" stroke="#b9b2a6" strokeWidth="2" transform="translate(0,-6)" />
      <path d={MINE_D} fill="none" stroke="#b9b2a6" strokeWidth="2" transform="translate(0,6)" />
      {[[440, 600], [250, 620], [330, 562]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="14" ry="5" fill="#9b4dff" opacity=".45" className="hd-glow" />)}
      {/* town */}
      <g filter="url(#hdLift)">
      <Saloon x={LANDMARKS.saloon.x} y={LANDMARKS.saloon.y} />
      <Barn x={LANDMARKS.barn.x} y={LANDMARKS.barn.y} />
      <WaterTower x={360} y={1000} />
      <Windmill x={520} y={1040} />
      <Academy x={LANDMARKS.academy.x} y={LANDMARKS.academy.y} />
      </g>
      {/* scenery */}
      {[[200, 680, 1], [540, 820, 0.9, 1], [300, 840, 0.8], [180, 1060, 0.9, 1], [470, 660, 0.8], [30, 260, 0.9], [690, 230, 1, 1], [30, 1200, 1], [690, 1200, 0.9, 1], [690, 540, 0.8, 1], [24, 640, 0.8]].map(([x, y, s, f], i) => <Cactus key={i} x={x} y={y} s={s} flip={f} />)}
      {[[230, 470], [520, 430], [420, 840], [40, 880], [690, 900], [600, 1200]].map(([x, y], i) => <Rock key={i} x={x} y={y} s={0.8 + (i % 3) * 0.2} />)}
      <Skull x={420} y={660} />
      {tufts.map(([x, y], i) => <path key={i} d={`M${x},${y} l-3,-7 M${x},${y} l0,-9 M${x},${y} l3,-7`} stroke="#9a8a4a" strokeWidth="1.5" strokeLinecap="round" opacity=".55" />)}
      <Signpost x={S[BOARD.fork].x - 34} y={S[BOARD.fork].y + 6} />
      {S.map((s) => <Space key={s.id} s={s} />)}
      {/* late-afternoon light over everything */}
      <rect width={W} height={H} fill="url(#hdSun)" style={{ mixBlendMode: 'soft-light' }} />
      <rect width={W} height={H} fill="url(#hdSun)" opacity=".35" />
    </svg>
  );
});

function Buckle({ at }) {
  const s = S[at]; if (!s) return null;
  return (
    <div className="hd-buckle" style={{ transform: `translate(${s.x}px, ${s.y}px)` }} data-test="hd-buckle">
      <span className="hd-buckle-ring" />
      <img className="hd-buckle-cal" src="/calhoun/idle.png" alt="" />
      <svg className="hd-buckle-gem" viewBox="-30 -22 60 44" width="46" height="34" aria-hidden="true">
        <rect x="-28" y="-20" width="56" height="40" rx="12" fill="#c98a1b" stroke="#1d130c" strokeWidth="2.5" />
        <rect x="-21" y="-13" width="42" height="26" rx="7" fill="#f2b84b" />
        <path d="M0,-10 L2.9,-3.6 L9.8,-3.1 L4.6,1.4 L6.2,8.2 L0,4.6 L-6.2,8.2 L-4.6,1.4 L-9.8,-3.1 L-2.9,-3.6Z" fill="#fff4dc" stroke="#1d130c" strokeWidth="1.2" />
      </svg>
    </div>
  );
}
function Trap({ at, seat }) {
  const s = S[at]; if (!s) return null;
  return <div className="hd-trap" style={{ transform: `translate(${s.x}px, ${s.y}px)`, '--c': SEAT_COLORS[seat] }} title="Tumbleweed trap"><svg viewBox="-14 -14 28 28" width="30" height="30"><g fill="none" stroke="#8a6234" strokeWidth="1.6"><circle r="11" /><path d="M-9,-5 Q0,8 9,-5 M-8,6 Q0,-9 8,6 M-11,0 Q0,4 11,0" /></g></svg></div>;
}

/** Where a piece sits on its space when it shares it with others. */
function slot(pos, seat, everyone) {
  const here = everyone.map((p, i) => ({ p, i })).filter((x) => x.p === pos).map((x) => x.i);
  if (here.length < 2) return [0, -8];
  const k = here.indexOf(seat), n = here.length, a = -Math.PI / 2 + (k / n) * Math.PI * 2;
  return [Math.cos(a) * 14, Math.sin(a) * 10 - 8];
}

function Piece({ seat, person, pos, all, active, hop, bump }) {
  const s = S[pos] || S[0];
  const [dx, dy] = slot(pos, seat, all);
  return (
    <div className={`hd-piece ${active ? 'active' : ''}`} style={{ transform: `translate(${s.x + dx}px, ${s.y + dy}px)`, zIndex: Math.round(s.y + dy) + (active ? 2000 : 0), '--c': SEAT_COLORS[seat] }} data-test="hd-piece" data-seat={seat} data-pos={pos}>
      <span className="hd-piece-base" />
      <div className="hd-piece-body" key={hop}><Head person={person} size={44} hat={person.hat} /></div>
      {bump && <span key={bump.k} className={`hd-bump ${bump.v < 0 ? 'neg' : ''}`}>{bump.v > 0 ? `+${bump.v}` : bump.v}</span>}
    </div>
  );
}

/**
 * The whole board. `disp`: what the animation shows right now ({pos[], bk, traps}). `focus`: a seat to follow (or null
 * for the overview). `people`: one {id, name, avatar, hat} per seat.
 */
export function Board({ disp, people, focus, overview, activeSeat, hops = {}, bumps = {}, highlight = null, children }) {
  const box = useRef(null);
  const [size, setSize] = useState({ w: 390, h: 640 });
  useLayoutEffect(() => {
    const el = box.current; if (!el) return undefined;
    const fit = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, []);
  const fitScale = Math.min(size.w / W, size.h / H);
  const target = focus != null && !overview && disp.pos[focus] != null ? S[disp.pos[focus]] : null;
  const scale = target ? Math.max(fitScale * 1.75, 0.9) : fitScale;
  let tx, ty;
  if (target) {
    tx = size.w / 2 - target.x * scale; ty = size.h * 0.52 - target.y * scale;
    tx = Math.min(0, Math.max(size.w - W * scale, tx)); ty = Math.min(0, Math.max(size.h - H * scale, ty));
  } else { tx = (size.w - W * scale) / 2; ty = (size.h - H * scale) / 2; }
  return (
    <div className="hd-board" ref={box} data-test="hd-board">
      <div className="hd-world" style={{ width: W, height: H, transform: `translate(${tx}px, ${ty}px) scale(${scale})` }}>
        <Land />
        {highlight != null && S[highlight] && <span className="hd-hilite" style={{ transform: `translate(${S[highlight].x}px, ${S[highlight].y}px)` }} />}
        {Object.entries(disp.traps || {}).map(([at, seat]) => <Trap key={at} at={Number(at)} seat={seat} />)}
        {disp.bk != null && <Buckle at={disp.bk} />}
        {people.map((p, i) => disp.pos[i] != null && <Piece key={i} seat={i} person={p} pos={disp.pos[i]} all={disp.pos} active={activeSeat === i} hop={hops[i] || 0} bump={bumps[i]} />)}
        {children}
      </div>
    </div>
  );
}
export { S as SPACES };
