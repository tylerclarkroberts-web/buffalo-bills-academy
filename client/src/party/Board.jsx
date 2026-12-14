// Dead Bug Gulch. Keep the old illustrated map playable when WebGL is unavailable
// or lost mid-turn. Both views share the same replay, camera controls and forks.
import React, { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BOARD, W, H, SPACE_R, LANDMARKS, RAILS, RIVER_RIDE, riverY } from '../../../server/party/board.js';
import { SEAT_COLORS } from './kit.js';
import { ART } from './p5/art.js';
import { Head } from './bits.jsx';
import { createBoardScene, framing } from './retro/boardScene.js';
import './retro/board.css';
import { ZONE_TAG } from './copy.js';

const S = BOARD.spaces;
const INK = '#0b0b0d', PAPER = '#ffffff', RED = '#e5161d', GOLD = '#ffd21f', CYAN = '#17d6e6';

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
const xy = (id) => [S[id].x, S[id].y];
const R = BOARD.routes;
const lastOf = (ids) => S[ids[ids.length - 1]].next[0];
const TRAILS = {
  loop: smooth(R.loop.map(xy), true),
  street: smooth([xy(BOARD.fork), ...R.street.map(xy)], false),
  detour: smooth([xy(BOARD.landing), xy(S[BOARD.landing].next[0])], false),
  bridge: smooth([xy(BOARD.landing), ...R.bridge.map(xy), xy(lastOf(R.bridge))], false),
  canyon: smooth([xy(BOARD.forks[2]), ...R.canyon.map(xy), xy(lastOf(R.canyon))], false),
};
const RAILS_D = smooth(RAILS, false), RIVER_D = smooth(RIVER_RIDE, false);
// Fords: main-trail edges that cross the river get plank crossings.
const FORDS = R.loop.map((id) => [S[id], S[S[id].next[0]]]).filter(([a, b]) => (a.y - riverY(a.x)) * (b.y - riverY(b.x)) < 0);
// One-way chevrons: midway along every side-route edge.
const ARROWS = [];
for (const r of ['street', 'bridge', 'canyon']) for (const id of R[r]) { const a = S[id], b = S[a.next[0]]; ARROWS.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, ang: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI, r }); }
{ const a = S[BOARD.forks[0]], b = S[R.street[0]]; ARROWS.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, ang: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI, r: 'street' }); }
{ const a = S[BOARD.forks[2]], b = S[R.canyon[0]]; ARROWS.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, ang: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI, r: 'canyon' }); }

const hexPts = (r) => Array.from({ length: 6 }, (_, i) => { const t = (i / 6) * Math.PI * 2; return `${(Math.cos(t) * r).toFixed(1)},${(Math.sin(t) * r).toFixed(1)}`; }).join(' ');
const starPts = (R0, r) => Array.from({ length: 10 }, (_, i) => { const t = -Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? r : R0; return `${(Math.cos(t) * k).toFixed(1)},${(Math.sin(t) * k).toFixed(1)}`; }).join(' ');

/**
 * One space. Shapes and colours by job (see p5/style.js): GOLD coin = gain nuggets, CYAN-rimmed ink hexagon = lose
 * them, RED star = Calhoun's wheel, ink diamond = bulletin, paper bag tile = store, red slab = GO, hazard-striped
 * triangle = a hazard (what it does depends on the zone), white ticket with a cart or raft = a ride.
 */
function Space({ s }) {
  const r = s.kind === 'start' ? SPACE_R + 4 : SPACE_R;
  let body;
  if (s.kind === 'blue') body = <><circle r={r} fill={GOLD} stroke={INK} strokeWidth="4" /><circle r={r - 6} fill="none" stroke="#c99a00" strokeWidth="2" /><path d="M-7,0H7M0,-7V7" stroke={INK} strokeWidth="4.4" strokeLinecap="square" /></>;
  else if (s.kind === 'red') body = <><polygon points={hexPts(r + 1)} fill={INK} stroke={CYAN} strokeWidth="4" strokeLinejoin="round" /><path d="M-7.5,0H7.5" stroke={PAPER} strokeWidth="4.6" strokeLinecap="square" /></>;
  else if (s.kind === 'event') body = <><rect x={-r * 0.82} y={-r * 0.82} width={r * 1.64} height={r * 1.64} transform="rotate(45)" fill={INK} stroke={PAPER} strokeWidth="3.4" /><rect x="-2.8" y="-11" width="5.6" height="13" fill={RED} /><rect x="-2.8" y="5" width="5.6" height="5.6" fill={RED} /></>;
  else if (s.kind === 'lucky') body = <><polygon points={starPts(r + 6, r * 0.56)} fill={RED} stroke={PAPER} strokeWidth="3.4" strokeLinejoin="miter" /><polygon points={starPts(r + 6, r * 0.56)} fill="none" stroke={INK} strokeWidth="1.4" /></>;
  else if (s.kind === 'shop') body = <><rect x={-r * 0.9} y={-r * 0.9} width={r * 1.8} height={r * 1.8} transform="rotate(-8)" fill={PAPER} stroke={INK} strokeWidth="4" /><path d="M-8,-3h16l-1.8,12h-12.4z" fill={INK} /><path d="M-4,-3v-3a4,4 0 0 1 8,0V-3" fill="none" stroke={INK} strokeWidth="2.4" /><circle cx={r * 0.8} cy={-r * 0.8} r="6.5" fill={GOLD} stroke={INK} strokeWidth="2" /></>;
  else if (s.kind === 'hazard') body = <><defs><pattern id={`hz${s.id}`} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill={GOLD} /><rect width="5" height="10" fill={INK} /></pattern></defs>
    <polygon points={`0,${-r - 6} ${r + 5},${r - 1} ${-r - 5},${r - 1}`} fill={`url(#hz${s.id})`} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
    <polygon points={`0,${-r + 6} ${r - 6},${r - 7} ${-r + 6},${r - 7}`} fill={INK} />
    <HazardIcon id={s.hazard} /></>;
  else if (s.kind === 'cart' || s.kind === 'raft') body = <><rect x={-r - 2} y={-r + 2} width={2 * r + 4} height={2 * r - 4} rx="3" transform="rotate(-6)" fill={PAPER} stroke={INK} strokeWidth="4" />
    {s.kind === 'cart' ? <g stroke={INK} strokeWidth="2.4" fill={RED}><path d="M-12,-8h24l-4,12h-16z" /><circle cx="-7" cy="7" r="3.4" fill={INK} /><circle cx="7" cy="7" r="3.4" fill={INK} /></g>
      : <g stroke={INK} strokeWidth="2.2"><path d="M-14,2h28l-4,7h-20z" fill="#8a5a2b" /><path d="M0,2V-14" /><path d="M0,-13l10,9h-10z" fill={RED} /></g>}
    <path d={`M${r - 4},${-r + 1} l9,-7 v4 h6 v6 h-6 v4z`} fill={RED} stroke={INK} strokeWidth="1.6" /></>;
  else body = <><polygon points={`${-r - 8},${-r * 0.7} ${r + 10},${-r * 0.9} ${r + 8},${r * 0.7} ${-r - 10},${r * 0.9}`} fill={RED} stroke={PAPER} strokeWidth="3.4" /><text y="7" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="20" fill={PAPER} fontStyle="italic" stroke={INK} strokeWidth="3.4" paintOrder="stroke">GO</text></>;
  return (
    <g transform={`translate(${s.x},${s.y})`} data-kind={s.kind}>
      <g transform="translate(3,5)" opacity=".85">{s.kind === 'red' ? <polygon points={hexPts(r + 1)} fill="#000" /> : <circle r={r + 1} fill="#000" />}</g>
      {body}
    </g>
  );
}
function HazardIcon({ id }) {
  if (id === 'flood') return <path d="M-11,6 q3,-4 6,0 t6,0 t6,0 t6,0 M-11,0 q3,-4 6,0 t6,0 t6,0 t6,0" fill="none" stroke={CYAN} strokeWidth="2.6" transform="translate(-1,2)" />;
  if (id === 'heeshee') return <g fill={GOLD}><path d="M-8,2 l4,-3 l3,3z" /><path d="M8,2 l-4,-3 l-3,3z" /></g>;
  return <g fill={PAPER}><path d="M-9,8 q0,-10 9,-10 q9,0 9,10z" /><path d="M-9,-1 q-6,-4 -4,-9 q2,4 6,5z M9,-1 q6,-4 4,-9 q-2,4 -6,5z" /></g>;
}

/** The bridge gate: an OPEN plate, or a FLOODED barrier across the bridge's first space. */
/** Nudge a label box (w x h centred at x,y) to the nearest spot where it covers no space and no other label. */
const placed = [];
function freeSpot(x, y, w, h) {
  const clear = (cx, cy) => S.every((s) => Math.abs(s.x - cx) > w / 2 + 28 || Math.abs(s.y - cy) > h / 2 + 28)
    && placed.every((b) => Math.abs(b.x - cx) > (b.w + w) / 2 + 6 || Math.abs(b.y - cy) > (b.h + h) / 2 + 6)
    && cx - w / 2 > 6 && cx + w / 2 < W - 6 && cy - h / 2 > 60 && cy + h / 2 < H - 40;
  let best = [x, y];
  outer: for (let r = 0; r <= 200; r += 8) for (let a = 0; a < 16; a++) { const cx = x + Math.cos(a * Math.PI / 8) * r, cy = y + Math.sin(a * Math.PI / 8) * r; if (clear(cx, cy)) { best = [cx, cy]; break outer; } if (r === 0) break; }
  placed.push({ x: best[0], y: best[1], w, h });
  return best;
}
placed.push({ x: 469, y: 1203, w: 156, h: 62 }); // the Academy arch sign
const plateW = (label, small) => label.length * (small ? 15 : 19) * 0.52 + 22;
const PLATES = [
  { x: LANDMARKS.mesa.x, y: 150, label: 'Squatch Mesa', rot: -4 },
  { x: LANDMARKS.mine.x - 20, y: 355, label: 'Acid Mine', rot: 5 },
  { x: LANDMARKS.canyon.x - 50, y: 520, label: 'Stampede Canyon', rot: -8, small: true },
  { x: 232, y: 868, label: 'Muddy River', rot: -12, small: true, fixed: true },
  { x: LANDMARKS.barn.x + 20, y: 800, label: 'The Barn', rot: 4 },
  { x: LANDMARKS.saloon.x - 40, y: 1300, label: 'Academy Town', rot: -4, small: true },
].map((pl) => { if (pl.fixed) { placed.push({ x: pl.x, y: pl.y, w: plateW(pl.label, pl.small), h: 34 }); const { fixed, ...rest } = pl; return rest; } const [x, y] = freeSpot(pl.x, pl.y, plateW(pl.label, pl.small), (pl.small ? 15 : 19) + 18); return { ...pl, x, y }; });
const GATE_AT = (() => { const s = S[BOARD.bridge], l = S[BOARD.landing]; return freeSpot((s.x + l.x) / 2 - 80, (s.y + l.y) / 2, 110, 34); })();

function Gate({ open }) {
  const s = S[BOARD.bridge], l = S[BOARD.landing];
  const ang = Math.atan2(s.y - l.y, s.x - l.x) * 180 / Math.PI;
  const mx = (s.x + l.x) / 2, my = (s.y + l.y) / 2;
  return (
    <g transform={`translate(${mx},${my})`} className={`hd-gate ${open ? 'open' : 'shut'}`} data-test="hd-gate" data-open={open ? 1 : 0}>
      {open ? null : <g transform={`rotate(${ang + 90})`}><rect x="-34" y="-7" width="68" height="14" fill={PAPER} stroke={INK} strokeWidth="3" /><path d="M-30,-7 l10,14 M-14,-7 l10,14 M2,-7 l10,14 M18,-7 l10,14" stroke={RED} strokeWidth="5" /></g>}
      <g transform={`translate(${GATE_AT[0] - mx - 52},${GATE_AT[1] - my - 15}) rotate(-6)`}>
        <rect width="104" height="30" fill={open ? INK : RED} stroke={PAPER} strokeWidth="3" />
        <text x="52" y="21" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="17" fill={open ? GOLD : PAPER} letterSpacing=".5">{open ? 'BRIDGE OPEN' : 'FLOODED'}</text>
      </g>
    </g>
  );
}

/** A zone name plate (black slab, white Anton type, red underline). */
function Plate({ x, y, label, rot = -5, small }) {
  const fs = small ? 15 : 19, w = label.length * fs * 0.52 + 22;
  return (
    <g transform={`translate(${x},${y}) rotate(${rot})`} className="hd-plate">
      <rect x={-w / 2 + 4} y={-fs + 2} width={w} height={fs + 14} fill={RED} />
      <rect x={-w / 2} y={-fs - 2} width={w} height={fs + 14} fill={INK} stroke={PAPER} strokeWidth="2.5" />
      <text y={4} textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize={fs} fill={PAPER} letterSpacing=".6">{label.toUpperCase()}</text>
    </g>
  );
}

const Land = memo(function Land({ bridgeOpen }) {
  const [hi, setHi] = useState(false);
  return (
    <div className="hd-land" style={{ width: W, height: H }}>
      <img className="hd-map lo" src={ART.boardLo} alt="" width={W} height={H} draggable="false" />
      <img className={`hd-map hi ${hi ? 'on' : ''}`} src={ART.board} alt="" width={W} height={H} decoding="async" draggable="false" onLoad={() => setHi(true)} />
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" className="hd-trails">
        <defs>
          <filter id="hd-trail-shadow" x="-10%" y="-10%" width="120%" height="120%"><feOffset dx="3" dy="5" /><feComponentTransfer><feFuncA type="linear" slope=".55" /></feComponentTransfer></filter>
        </defs>
        {/* ride lines: the mine rails and the raft's river run */}
        <path d={RIVER_D} fill="none" stroke={PAPER} strokeWidth="6" strokeDasharray="2 14" strokeLinecap="round" opacity=".9" />
        <path d={RAILS_D} fill="none" stroke={INK} strokeWidth="14" strokeLinecap="round" opacity=".55" />
        <path d={RAILS_D} fill="none" stroke="#c9b28a" strokeWidth="10" strokeDasharray="3 7" />
        <path d={RAILS_D} fill="none" stroke={INK} strokeWidth="2.4" transform="translate(-3,0)" />
        <path d={RAILS_D} fill="none" stroke={INK} strokeWidth="2.4" transform="translate(3,0)" />
        {/* plank crossings at the fords */}
        {FORDS.map(([a, b]) => { const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, L = Math.hypot(b.x - a.x, b.y - a.y);
          return <g key={a.id} transform={`translate(${mx},${my}) rotate(${ang})`}><rect x={-L / 2 - 6} y="-17" width={L + 12} height="34" fill="#6b4426" stroke={INK} strokeWidth="3" />{Array.from({ length: Math.floor(L / 12) }, (_, i) => <path key={i} d={`M${-L / 2 + i * 12},-17v34`} stroke={INK} strokeWidth="1.6" />)}</g>; })}
        {/* trails: ink under, sand on top; the bridge route goes blue-grey and dashed when it is flooded */}
        <g filter="url(#hd-trail-shadow)" opacity=".9">{Object.entries(TRAILS).map(([k, d]) => <path key={k} d={d} fill="none" stroke="#000" strokeWidth="30" strokeLinecap="round" strokeLinejoin="round" />)}</g>
        {Object.entries(TRAILS).map(([k, d]) => <path key={`i${k}`} d={d} fill="none" stroke={INK} strokeWidth="30" strokeLinecap="round" strokeLinejoin="round" />)}
        {Object.entries(TRAILS).map(([k, d]) => <path key={`s${k}`} d={d} fill="none" stroke={k === 'bridge' && !bridgeOpen ? '#4c6f7a' : k === 'canyon' ? '#f0a33a' : '#f3dcae'} strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={k === 'bridge' && !bridgeOpen ? '12 10' : undefined} />)}
        <path d={TRAILS.loop} fill="none" stroke={PAPER} strokeWidth="2" strokeDasharray="4 12" opacity=".8" />
        {ARROWS.map((a, i) => <g key={i} transform={`translate(${a.x},${a.y}) rotate(${a.ang})`}><path d="M-6,-8 L5,0 L-6,8" fill="none" stroke={a.r === 'canyon' ? RED : INK} strokeWidth="5" strokeLinecap="square" /></g>)}
        {/* the Academy arch sign (covers the painting's blank board) */}
        <g transform="translate(469,1203) rotate(-4)">
          <rect x="-74" y="-27" width="148" height="56" fill={RED} transform="translate(5,5)" />
          <rect x="-74" y="-27" width="148" height="56" fill={INK} stroke={PAPER} strokeWidth="3" />
          <text y="-5" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="15" fill={GOLD} letterSpacing="1">BUFFALO BILL'S</text>
          <text y="20" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="23" fill={PAPER} letterSpacing="1.5">ACADEMY</text>
        </g>
        {S.map((s) => <Space key={s.id} s={s} />)}
        {PLATES.map((pl) => <Plate key={pl.label} {...pl} />)}
        <Gate open={bridgeOpen} />
      </svg>
    </div>
  );
});

function Buckle({ at }) {
  const s = S[at]; if (!s) return null;
  return (
    <div className="hd-buckle" style={{ transform: `translate(${s.x}px, ${s.y}px)` }} data-test="hd-buckle">
      <span className="hd-buckle-ring" />
      <svg className="hd-buckle-gem" viewBox="-30 -22 60 44" width="58" height="42" aria-hidden="true">
        <rect x="-28" y="-20" width="56" height="40" rx="6" fill={INK} stroke={PAPER} strokeWidth="3" />
        <rect x="-21" y="-13" width="42" height="26" rx="3" fill={GOLD} stroke={INK} strokeWidth="2" />
        <path d="M0,-10 L2.9,-3.6 L9.8,-3.1 L4.6,1.4 L6.2,8.2 L0,4.6 L-6.2,8.2 L-4.6,1.4 L-9.8,-3.1 L-2.9,-3.6Z" fill={RED} stroke={INK} strokeWidth="1.4" />
      </svg>
    </div>
  );
}
function Trap({ at, seat, projected }) {
  const s = S[at]; if (!s) return null;
  return <div className="hd-trap" style={{ transform: projected ? undefined : `translate(${s.x}px, ${s.y}px)`, '--c': SEAT_COLORS[seat] }} title="Tumbleweed trap"><svg viewBox="-14 -14 28 28" width="34" height="34"><g fill="none" stroke={PAPER} strokeWidth="2"><circle r="11" fill={INK} /><path d="M-9,-5 Q0,8 9,-5 M-8,6 Q0,-9 8,6 M-11,0 Q0,4 11,0" /></g></svg></div>;
}

/** Where a piece sits on its space when it shares it with others. */
function slot(pos, seat, everyone) {
  const here = everyone.map((p, i) => ({ p, i })).filter((x) => x.p === pos).map((x) => x.i);
  if (here.length < 2) return [0, -10];
  // Fan out in a row so every face stays readable (chips are ~58px wide).
  const k = here.indexOf(seat), n = here.length;
  return [(k - (n - 1) / 2) * 36, (k % 2 ? 8 : -12)];
}

function Piece({ seat, person, pos, at, all, active, hop, bump }) {
  const s = S[pos] || S[0];
  const [dx, dy] = at ? [0, -10] : slot(pos, seat, all);
  const x = (at ? at[0] : s.x) + dx, y = (at ? at[1] : s.y) + dy;
  return (
    <div className={`hd-piece p5 ${active ? 'active' : ''} ${at ? 'riding' : ''}`} style={{ transform: `translate(${x}px, ${y}px)`, zIndex: Math.round(y) + (active ? 2000 : 0), '--c': SEAT_COLORS[seat] }} data-test="hd-piece" data-seat={seat} data-pos={pos}>
      <span className="hd-piece-base" />
      <div className="hd-piece-body" key={hop}><Head person={person} size={56} /></div>
      {bump && <span key={bump.k} className={`hd-bump ${bump.v < 0 ? 'neg' : ''}`}>{bump.v > 0 ? `+${bump.v}` : bump.v}</span>}
    </div>
  );
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/**
 * The whole board. `disp`: what the animation shows right now ({pos[], bk, traps, gates, at}). `focus`: a seat to
 * follow (or null for the overview). `people`: one {id, name, avatar, hat} per seat.
 */
export function Board({ disp, people, focus, overview, activeSeat, hops = {}, bumps = {}, roll, children }) {
  const box = useRef(null);
  const canvas = useRef(null), scene = useRef(null);
  const [flat, setFlat] = useState(false);
  const castKey = JSON.stringify(people.map(p => [p.id, p.avatar?.seed, p.avatar?.skinTone, p.hat, p.color]));
  useLayoutEffect(() => {
    if (flat) return;
    const fallback = () => setFlat(true);
    try {
      scene.current = createBoardScene(canvas.current, people, fallback);
      if (!scene.current) fallback();
    } catch (err) {
      console.warn('Switching to the illustrated Gulch', err);
      fallback();
    }
    return () => { scene.current?.dispose(); scene.current = null; };
  }, [castKey, flat]);
  const [size, setSize] = useState({ w: 390, h: 640 });
  const [user, setUser] = useState(null); // a camera the player dragged / pinched to: { cx, cy, z }
  useLayoutEffect(() => {
    const el = box.current; if (!el) return undefined;
    const fit = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, []);
  const camera = framing(size.w || 1, size.h || 1);
  const fitScale = flat ? Math.min(size.w / W, size.h / H) : camera.fit;
  const at = focus != null ? disp.at?.[focus] : null;
  const target = focus != null && !overview && disp.pos[focus] != null ? (at ? { x: at[0], y: at[1] } : S[disp.pos[focus]]) : null;
  const followScale = flat ? clamp(Math.max(fitScale * 2.4, 0.92), fitScale, 1.4) : camera.follow;
  const maxScale = flat ? 1.6 : followScale * 1.55;
  // A new place to follow (or the overview toggle) hands the camera back from the player.
  const followKey = `${overview ? 'o' : ''}${focus}:${target ? Math.round(target.x / 40) + ',' + Math.round(target.y / 40) : ''}`;
  const lastKey = useRef(followKey);
  useEffect(() => { if (lastKey.current !== followKey) { lastKey.current = followKey; setUser(null); } }, [followKey]);
  let scale, cx, cy;
  if (user) { scale = clamp(user.z, fitScale, maxScale); cx = user.cx; cy = user.cy; }
  else if (target) { scale = followScale; cx = target.x; cy = target.y; }
  else { scale = fitScale; cx = W / 2; cy = H / 2; }
  let tx = size.w / 2 - cx * scale, ty = size.h * 0.52 - cy * scale;
  if (W * scale <= size.w) tx = (size.w - W * scale) / 2; else tx = clamp(tx, size.w - W * scale, 0);
  if (H * scale <= size.h) ty = (size.h - H * scale) / 2; else ty = clamp(ty, size.h - H * scale, 0);
  const view = flat ? { scale, cx: (size.w / 2 - tx) / scale, cy: (size.h * 0.52 - ty) / scale }
    : { scale, cx: clamp(cx, 0, W), cy: clamp(cy, 150, H - 150) };
  useLayoutEffect(() => {
    scene.current?.render({ ...size, view, free: !!user, activeSeat, disp, hops, bumps, roll });
  });

  // Drag to look around, pinch (or ctrl+wheel) to zoom.
  const ptrs = useRef(new Map()), gest = useRef(null);
  const onDown = (e) => { if (e.target.closest('button')) return; ptrs.current.set(e.pointerId, [e.clientX, e.clientY]); e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = [...ptrs.current.values()]; gest.current = { start: p.map((q) => [...q]), view: { ...view }, moved: false }; };
  const onMove = (e) => {
    if (!ptrs.current.has(e.pointerId) || !gest.current) return; ptrs.current.set(e.pointerId, [e.clientX, e.clientY]);
    const p = [...ptrs.current.values()], g = gest.current, v = g.view;
    if (p.length === 1 && g.start.length === 1) {
      const dx = p[0][0] - g.start[0][0], dy = p[0][1] - g.start[0][1];
      if (!g.moved && Math.hypot(dx, dy) < 6) return; g.moved = true;
      const depth = flat ? 1 : Math.sin(camera.pitch(v.scale, v.cx, v.cy));
      setUser({ z: v.scale, cx: v.cx - dx / v.scale, cy: v.cy - dy / (v.scale * depth) });
    } else if (p.length >= 2 && g.start.length >= 2) {
      const d0 = Math.hypot(g.start[0][0] - g.start[1][0], g.start[0][1] - g.start[1][1]) || 1, d1 = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]);
      g.moved = true; setUser({ z: clamp(v.scale * (d1 / d0), fitScale, maxScale), cx: v.cx, cy: v.cy });
    }
  };
  const onUp = (e) => { ptrs.current.delete(e.pointerId); const p = [...ptrs.current.values()]; gest.current = p.length ? { start: p.map((q) => [...q]), view: { ...view }, moved: true } : null; };
  const onWheel = (e) => { if (!e.ctrlKey && Math.abs(e.deltaY) < 40) return; setUser({ z: clamp(view.scale * (e.deltaY < 0 ? 1.15 : 0.87), fitScale, maxScale), cx: view.cx, cy: view.cy }); };
  const onKey = (e) => {
    if (e.target !== box.current || e.ctrlKey || e.metaKey || e.altKey) return;
    const dir = { ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0] }[e.key];
    if (dir) setUser({ z: scale, cx: view.cx + 66 * dir[0], cy: view.cy + 66 * dir[1] });
    else if (['+', '=', '-'].includes(e.key)) setUser({ z: clamp(scale * (e.key === '-' ? 0.8 : 1.25), fitScale, maxScale), cx: view.cx, cy: view.cy });
    else if (e.key === 'Escape') setUser(null);
    else return;
    e.preventDefault();
  };
  const zone = target ? ZONE_TAG[S[disp.pos[focus]]?.zone] : null;
  return (
    <div className={`hd-board ${user ? 'free' : ''}`} ref={box} data-test="hd-board" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel}
      tabIndex={0} role="region" aria-label="Dead Bug Gulch. Arrow keys to pan, plus or minus to zoom, Escape to reset." onKeyDown={onKey}>
      {flat ? <div className="hd-world" style={{ width: W, height: H, transform: `translate(${tx}px, ${ty}px) scale(${scale})` }}>
        <Land bridgeOpen={disp.gates?.bridge !== false} />
        {Object.entries(disp.traps || {}).map(([a, seat]) => <Trap key={a} at={Number(a)} seat={seat} />)}
        {disp.bk != null && <Buckle at={disp.bk} />}
        {people.map((p, i) => disp.pos[i] != null && <Piece key={i} seat={i} person={p} pos={disp.pos[i]} at={disp.at?.[i]} all={disp.pos} active={activeSeat === i} hop={hops[i] || 0} bump={bumps[i]} />)}
        {children}
      </div> : <>
        <canvas ref={canvas} className="hd-gulch3d" aria-label="Dead Bug Gulch" />
        {people.map((p, i) => (
          <div key={i} className="hd-marker" data-anchor="player" data-test="hd-piece" data-seat={i} data-pos={disp.pos[i]} style={{ '--c': p.color }}>
            {activeSeat === i && roll == null && !children && <span className="hd-player-flag">P{i + 1}</span>}
            {bumps[i] && <span key={bumps[i].k} className={`hd-bump ${bumps[i].v < 0 ? 'neg' : ''}`}>{bumps[i].v > 0 ? '+' : ''}{bumps[i].v}</span>}
          </div>
        ))}
        {disp.bk != null && <div className="hd-marker" data-anchor="buckle" data-test="hd-buckle">
          {overview && <span className="hd-map-label">Buckle</span>}
        </div>}
        {Object.entries(disp.traps || {}).map(([a, seat]) => <div key={a} className="hd-marker" data-anchor={a}>
          <Trap at={Number(a)} seat={seat} projected />
        </div>)}
        <div className="hd-marker" data-test="hd-gate" data-open={disp.gates?.bridge === false ? 0 : 1}>
          {overview && <span className="hd-zone-tag">{disp.gates?.bridge === false ? 'Bridge flooded' : 'Bridge open'}</span>}
        </div>
        {!user && size.h > 200 && children}
      </>}
      {zone && !overview && !user && <div className="hd-zone-tag" data-test="hd-zone">{zone}</div>}
      {user && <button className="hd-recenter" onClick={() => setUser(null)} aria-label="Back to the action">Follow</button>}
      <span className="hd-key-hint">Arrows · Pan　+/− · Zoom　Esc · Reset</span>
    </div>
  );
}
export { S as SPACES };
/** Ride paths for the playback (world points), by `via`. */
export const RIDES = { rails: RAILS, river: RIVER_RIDE };
/** The landing's east option (the detour over the ford when you skip the bridge). */
export const DETOUR = S[BOARD.landing].next[0];
