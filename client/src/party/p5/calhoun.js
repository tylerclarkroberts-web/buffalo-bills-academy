// Calhoun the Cowboy Cricket, redrawn for THE GFR Party in the house style: an olive cricket in a white hat with his
// feelers poking through the crown, a white handlebar moustache, an ink duster with a red lining. Vector, so he is
// crisp at any size. calhoun() paints him into a game; calhounSrc(pose) gives a data URL for the screens' <img>s.
import { cowpoke } from '../kit.js';
import { P5, TAU, halftone } from './style.js';

const OLIVE = '#6f7d2c', OLIVE_D = '#47521a', OLIVE_L = '#a5b34a';
const ink = (ctx, w) => { ctx.strokeStyle = P5.ink; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; };

/** His head in a box S wide, 1.15·S tall (same frame as the players' anime heads). */
export function drawCalhounHead(ctx, S, { mood = 'cool' } = {}) {
  const u = S / 100, lw = 2.2 * u;
  ctx.save();
  // feelers, behind the hat
  ink(ctx, 2 * u);
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo((50 + s * 8) * u, 20 * u); ctx.quadraticCurveTo((50 + s * 30) * u, -6 * u, (50 + s * 46) * u, 4 * u); ctx.stroke(); }
  // neck + collar (ink duster, red lining)
  ctx.fillStyle = OLIVE_D; ctx.fillRect(44 * u, 80 * u, 12 * u, 20 * u);
  ctx.fillStyle = P5.ink2; ctx.beginPath(); ctx.moveTo(22 * u, 115 * u); ctx.lineTo(30 * u, 96 * u); ctx.lineTo(50 * u, 104 * u); ctx.lineTo(70 * u, 96 * u); ctx.lineTo(78 * u, 115 * u); ctx.closePath(); ctx.fill();
  ctx.fillStyle = P5.red; ctx.beginPath(); ctx.moveTo(40 * u, 98 * u); ctx.lineTo(50 * u, 104 * u); ctx.lineTo(60 * u, 98 * u); ctx.lineTo(50 * u, 113 * u); ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.7); ctx.stroke();
  // head: a rounded insect head, wider at the cheeks
  const head = () => { ctx.beginPath(); ctx.moveTo(30 * u, 40 * u); ctx.quadraticCurveTo(24 * u, 62 * u, 36 * u, 80 * u); ctx.quadraticCurveTo(50 * u, 90 * u, 64 * u, 80 * u); ctx.quadraticCurveTo(76 * u, 62 * u, 70 * u, 40 * u); ctx.closePath(); };
  head(); ctx.fillStyle = OLIVE; ctx.fill();
  ctx.save(); head(); ctx.clip(); ctx.fillStyle = OLIVE_D; ctx.beginPath(); ctx.moveTo(58 * u, 36 * u); ctx.lineTo(80 * u, 36 * u); ctx.lineTo(80 * u, 92 * u); ctx.lineTo(52 * u, 92 * u); ctx.quadraticCurveTo(66 * u, 64 * u, 58 * u, 36 * u); ctx.fill();
  halftone(ctx, 56 * u, 46 * u, 22 * u, 44 * u, { color: '#2a300e', gap: 2.6 * u, max: 0.9 * u, min: 0, dir: 'down', alpha: 0.55 });
  ctx.fillStyle = OLIVE_L; ctx.beginPath(); ctx.ellipse(36 * u, 50 * u, 3 * u, 8 * u, 0.2, 0, TAU); ctx.fill();
  ctx.restore();
  head(); ink(ctx, lw); ctx.stroke();
  // big dark insect eyes with an anime glint, a heavy brow ridge
  for (const s of [-1, 1]) {
    const ex = (50 + s * 11) * u, ey = 57 * u;
    ctx.fillStyle = P5.ink; ctx.beginPath(); ctx.ellipse(ex, ey, 8 * u, 7 * u, s * 0.25, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3a2a10'; ctx.beginPath(); ctx.ellipse(ex + s * 0.8 * u, ey + 1.2 * u, 5 * u, 4.6 * u, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = P5.paper; ctx.beginPath(); ctx.arc(ex - 2.4 * u, ey - 2.2 * u, 2 * u, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(ex + 2.2 * u, ey + 2 * u, 0.8 * u, 0, TAU); ctx.fill();
    ctx.fillStyle = P5.ink; ctx.beginPath(); ctx.moveTo(ex - 9 * u * s, 48 * u); ctx.lineTo(ex + 9 * u * s, (mood === 'mad' ? 50 : 46) * u); ctx.lineTo(ex + 9 * u * s, (mood === 'mad' ? 53 : 49) * u); ctx.lineTo(ex - 9 * u * s, 51 * u); ctx.closePath(); ctx.fill();
  }
  // the moustache: a big white handlebar with ink edges and a grey shade
  const tache = () => { ctx.beginPath(); ctx.moveTo(50 * u, 69 * u); ctx.bezierCurveTo(42 * u, 66 * u, 32 * u, 70 * u, 26 * u, 76 * u); ctx.quadraticCurveTo(22 * u, 70 * u, 24 * u, 66 * u); ctx.quadraticCurveTo(20 * u, 74 * u, 28 * u, 79 * u); ctx.bezierCurveTo(38 * u, 80 * u, 44 * u, 76 * u, 50 * u, 74 * u); ctx.bezierCurveTo(56 * u, 76 * u, 62 * u, 80 * u, 72 * u, 79 * u); ctx.quadraticCurveTo(80 * u, 74 * u, 76 * u, 66 * u); ctx.quadraticCurveTo(78 * u, 70 * u, 74 * u, 76 * u); ctx.bezierCurveTo(68 * u, 70 * u, 58 * u, 66 * u, 50 * u, 69 * u); ctx.closePath(); };
  tache(); ctx.fillStyle = P5.paper; ctx.fill(); ctx.save(); tache(); ctx.clip(); ctx.fillStyle = '#c9c4ba'; ctx.fillRect(50 * u, 72 * u, 30 * u, 10 * u); ctx.restore(); tache(); ink(ctx, lw * 0.8); ctx.stroke();
  // mandible hint under the moustache
  ink(ctx, 1.2 * u); ctx.beginPath(); ctx.moveTo(46 * u, 81 * u); ctx.quadraticCurveTo(50 * u, 83 * u, 54 * u, 81 * u); ctx.stroke();
  // the white hat
  ctx.save(); ctx.translate(50 * u, 41 * u);
  const brim = () => { ctx.beginPath(); ctx.moveTo(-46 * u, -2 * u); ctx.quadraticCurveTo(-48 * u, -10 * u, -37 * u, -7 * u); ctx.quadraticCurveTo(0, -1 * u, 37 * u, -7 * u); ctx.quadraticCurveTo(48 * u, -10 * u, 46 * u, -2 * u); ctx.quadraticCurveTo(30 * u, 7 * u, 0, 6 * u); ctx.quadraticCurveTo(-30 * u, 7 * u, -46 * u, -2 * u); ctx.closePath(); };
  brim(); ctx.fillStyle = P5.paper; ctx.fill(); ink(ctx, lw); ctx.stroke();
  ctx.save(); brim(); ctx.clip(); ctx.fillStyle = '#c9c4ba'; ctx.fillRect(-48 * u, 1 * u, 96 * u, 8 * u); ctx.restore();
  const crown = () => { ctx.beginPath(); ctx.moveTo(-24 * u, -3 * u); ctx.quadraticCurveTo(-28 * u, -24 * u, -17 * u, -33 * u); ctx.quadraticCurveTo(-8 * u, -27 * u, 0, -30 * u); ctx.quadraticCurveTo(8 * u, -27 * u, 17 * u, -33 * u); ctx.quadraticCurveTo(28 * u, -24 * u, 24 * u, -3 * u); ctx.closePath(); };
  crown(); ctx.fillStyle = P5.paper; ctx.fill();
  ctx.save(); crown(); ctx.clip(); ctx.fillStyle = '#c9c4ba'; ctx.fillRect(7 * u, -36 * u, 24 * u, 36 * u); ctx.fillStyle = P5.ink; ctx.fillRect(-26 * u, -11 * u, 52 * u, 7 * u); ctx.fillStyle = P5.red; ctx.fillRect(-26 * u, -10 * u, 52 * u, 3 * u); ctx.restore();
  crown(); ink(ctx, lw); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

const headCache = new Map();
export function calhounHead(mood = 'cool') {
  if (headCache.has(mood)) return headCache.get(mood);
  const S = 320, c = document.createElement('canvas'); c.width = S; c.height = Math.round(S * 1.15);
  drawCalhounHead(c.getContext('2d'), S, { mood }); headCache.set(mood, c); return c;
}

const POSE = { idle: { arm: -1.2 }, point: { arm: 0.6 }, 'sit-revolver': { arm: 0.15, gun: true }, revolver: { arm: 0.15, gun: true }, 'sit-smoke': { arm: 2.2, smoke: true }, smoke: { arm: 2.2, smoke: true }, exhale: { arm: 2.2, smoke: true }, walk: { arm: -1.0, legs: 0.7 }, 'sit-hat-tip': { arm: 2.7 }, 'hat-tip': { arm: 2.7 } };
/** Calhoun standing, feet at (x, y), `s` tall. */
export function calhoun(ctx, x, y, s, pose = 'idle', { t = 0, flip = false } = {}) {
  const P = POSE[pose] || POSE.idle;
  cowpoke(ctx, calhounHead(pose === 'sit-revolver' || pose === 'revolver' ? 'mad' : 'cool'), x, y, s, P5.ink2, { arm: P.arm + Math.sin(t * 2) * 0.04, legs: P.legs || 0, gun: !!P.gun, flip, bob: Math.sin(t * 2.4) * 1 });
  if (P.smoke) { // a cigarette with a red ember and a curl of smoke
    const u = s / 100, hx = x + (flip ? -1 : 1) * 5 * u, hy = y - 95 * u;
    ctx.save(); ctx.strokeStyle = P5.paper; ctx.lineWidth = Math.max(1.5, 2.4 * u); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + 12 * u, hy - 2 * u); ctx.stroke();
    ctx.fillStyle = P5.red; ctx.beginPath(); ctx.arc(hx + 13 * u, hy - 2 * u, 1.8 * u, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = Math.max(1, 1.6 * u); ctx.beginPath(); for (let i = 0; i < 12; i++) { const k = i / 11; ctx.lineTo(hx + 14 * u + Math.sin(t * 3 + k * 6) * 4 * u, hy - 4 * u - k * 26 * u); } ctx.stroke(); ctx.restore();
  }
}

const srcCache = new Map();
/** A data URL of Calhoun in a pose, for the screens' <img> tags. 3× of a w×h CSS box. */
export function calhounSrc(pose = 'idle', w = 120, h = 160) {
  const key = `${pose}|${w}x${h}`;
  if (srcCache.has(key)) return srcCache.get(key);
  if (typeof document === 'undefined') return '';
  const d = 3, c = document.createElement('canvas'); c.width = w * d; c.height = h * d; const x = c.getContext('2d'); x.scale(d, d);
  calhoun(x, w * 0.46, h * 0.97, h * 0.62, pose, { t: 0.4 });
  const url = c.toDataURL('image/png'); srcCache.set(key, url); return url;
}
