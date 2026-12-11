// Shared illustrations for the newer Hoedown mini games: a Holstein, a rodeo grandstand, a top-down avatar, party
// props (balloons, a cake, a paddle), a guitar, Holly, a juggernaut body for Connor, and a pink Vespa with a sidecar.
// The models are cel-shaded canvas paths drawn at device resolution by the Runner.
import { PAL, TAU, rng, roundRect, softShadow, tint, star, heart } from '../kit.js';
import { P5, rays, halftone } from '../p5/style.js';
import { drawAnimeHead } from '../p5/anime.js';

const INK = '#201529';
const RIM = '#ffe3a8';
const ln = (ctx, w) => { ctx.strokeStyle = INK; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; };

// A pair of coincident stops gives the light and shadow a clean inked boundary.
function cel(ctx, x0, y0, x1, y1, light, dark, edge = 0.58) {
  const fill = ctx.createLinearGradient(x0, y0, x1, y1);
  fill.addColorStop(0, light);
  fill.addColorStop(edge, light);
  fill.addColorStop(edge, dark);
  fill.addColorStop(1, dark);
  return fill;
}

// ------------------------------------------------------------------ cow
/** Patches for one cow (seeded), in body units (−1..1). */
export function cowPatches(seed) { const r = rng(seed); return Array.from({ length: 5 }, () => ({ x: -0.9 + r() * 1.8, y: -0.8 + r() * 1.2, rx: 0.18 + r() * 0.3, ry: 0.14 + r() * 0.25, a: r() * TAU })); }
/**
 * A Holstein, side view, facing right (flip for left). (x, y) = ground under the belly; s = body length in px.
 * legs = stride phase; buck 0..1 rears the back end; head 0..1 lowers the head; kick 0..1 swings a back leg.
 */
export function cow(ctx, x, y, s, { patches, legs = 0, flip = false, buck = 0, head = 0, kick = 0, tail = 0, eyes = 'open', shadow = true } = {}) {
  if (shadow) softShadow(ctx, x, y + s * 0.02, s * 0.62, s * 0.1, 0.35);
  ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1);
  const u = s / 100; ctx.rotate(-buck * 0.28);
  const bodyY = -46 * u;
  const leg = (lx, ph, back, extra = 0) => {
    ctx.save(); ctx.translate(lx * u, bodyY + 12 * u); ctx.rotate(Math.sin(ph) * 0.45 + extra);
    ctx.fillStyle = cel(ctx, -5 * u, 0, 5 * u, 0, back ? '#c8afbe' : '#fff0d8', back ? '#886f89' : '#b99aaa');
    roundRect(ctx, -5.5 * u, 0, 11 * u, 34 * u, 5 * u); ctx.fill(); ln(ctx, 1.4 * u); ctx.stroke();
    ctx.fillStyle = '#392539'; roundRect(ctx, -6 * u, 30 * u, 12 * u, 6 * u, 2 * u); ctx.fill();
    ctx.fillStyle = '#a88484'; ctx.fillRect(-4.5 * u, 31 * u, 3.5 * u, 1.4 * u);
    ctx.restore();
  };
  leg(-30, legs + Math.PI, true, kick * -0.9); leg(26, legs, true);
  // tail with a tuft
  ctx.save(); ctx.translate(-46 * u, bodyY - 10 * u); ctx.rotate(0.5 + Math.sin(tail) * 0.35);
  ln(ctx, 3 * u); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-6 * u, 18 * u, -2 * u, 32 * u); ctx.stroke();
  ctx.fillStyle = '#2b2018'; ctx.beginPath(); ctx.ellipse(-2 * u, 35 * u, 4 * u, 7 * u, 0, 0, TAU); ctx.fill(); ctx.restore();
  // body
  ctx.save(); ctx.beginPath(); ctx.ellipse(0, bodyY, 50 * u, 25 * u, 0, 0, TAU);
  ctx.fillStyle = '#fff1de'; ctx.fill(); ctx.clip();
  for (const p of patches || []) { ctx.fillStyle = '#45334a'; ctx.beginPath(); ctx.ellipse(p.x * 46 * u, bodyY + p.y * 22 * u, p.rx * 50 * u, p.ry * 50 * u, p.a, 0, TAU); ctx.fill(); }
  ctx.fillStyle = 'rgba(62,34,86,.28)';
  ctx.beginPath();
  ctx.moveTo(-51 * u, bodyY - 7 * u);
  ctx.quadraticCurveTo(-22 * u, bodyY + 15 * u, 14 * u, bodyY + 9 * u);
  ctx.lineTo(51 * u, bodyY - 2 * u);
  ctx.lineTo(51 * u, bodyY + 26 * u);
  ctx.lineTo(-51 * u, bodyY + 26 * u);
  ctx.fill();
  ln(ctx, 2 * u); ctx.strokeStyle = RIM;
  ctx.beginPath();
  ctx.moveTo(-42 * u, bodyY - 10 * u);
  ctx.quadraticCurveTo(-20 * u, bodyY - 28 * u, 14 * u, bodyY - 21 * u);
  ctx.stroke();
  ctx.restore();
  ln(ctx, 1.8 * u); ctx.beginPath(); ctx.ellipse(0, bodyY, 50 * u, 25 * u, 0, 0, TAU); ctx.stroke();
  // udder
  const ug = cel(ctx, -14 * u, bodyY + 20 * u, -7 * u, bodyY + 32 * u, '#ffc7c7', '#bc6a8a');
  ctx.fillStyle = ug; ctx.beginPath(); ctx.ellipse(-10 * u, bodyY + 22 * u, 13 * u, 8 * u, 0, 0, Math.PI); ctx.fill(); ln(ctx, 1.2 * u); ctx.stroke();
  for (const tx of [-18, -12, -6, 0]) { ctx.fillStyle = '#e98aa0'; roundRect(ctx, (tx - 1.6) * u, bodyY + 27 * u, 3.2 * u, 6 * u, 1.6 * u); ctx.fill(); }
  leg(-24, legs, false, kick * -0.4); leg(32, legs + Math.PI, false);
  // head
  ctx.save(); ctx.translate(48 * u, bodyY - 12 * u); ctx.rotate(0.15 + head * 0.55);
  ctx.fillStyle = '#efe7d6'; ctx.beginPath(); ctx.moveTo(-6 * u, -10 * u); ctx.quadraticCurveTo(-14 * u, -18 * u, -10 * u, -22 * u); ctx.quadraticCurveTo(-2 * u, -18 * u, 0, -12 * u); ctx.fill(); // horn
  ctx.beginPath(); ctx.moveTo(4 * u, -12 * u); ctx.quadraticCurveTo(10 * u, -22 * u, 16 * u, -22 * u); ctx.quadraticCurveTo(12 * u, -16 * u, 8 * u, -10 * u); ctx.fill();
  ln(ctx, 1.1 * u); ctx.stroke();
  ctx.fillStyle = '#1f1a17'; ctx.beginPath(); ctx.ellipse(-8 * u, -6 * u, 9 * u, 4 * u, -0.5, 0, TAU); ctx.fill(); // ear
  const hg = cel(ctx, -7 * u, -14 * u, 20 * u, 12 * u, '#fff1db', '#c6a9bb', 0.68);
  ctx.fillStyle = hg; ctx.beginPath(); ctx.moveTo(-6 * u, -12 * u); ctx.quadraticCurveTo(14 * u, -16 * u, 18 * u, 2 * u); ctx.quadraticCurveTo(22 * u, 18 * u, 14 * u, 22 * u); ctx.lineTo(0, 20 * u); ctx.quadraticCurveTo(-10 * u, 6 * u, -6 * u, -12 * u); ctx.fill(); ln(ctx, 1.6 * u); ctx.stroke();
  ctx.fillStyle = '#45334a'; ctx.beginPath(); ctx.ellipse(4 * u, -6 * u, 7 * u, 5 * u, 0.3, 0, TAU); ctx.fill(); // patch over the eye
  const mg = cel(ctx, 7 * u, 8 * u, 20 * u, 22 * u, '#ffcbca', '#cc7793');
  ctx.fillStyle = mg; ctx.beginPath(); ctx.ellipse(13 * u, 16 * u, 10 * u, 7.5 * u, 0.15, 0, TAU); ctx.fill(); ln(ctx, 1.2 * u); ctx.stroke();
  ctx.fillStyle = '#8d3f52'; ctx.beginPath(); ctx.ellipse(10 * u, 15 * u, 1.6 * u, 2.3 * u, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(17 * u, 15 * u, 1.6 * u, 2.3 * u, 0, 0, TAU); ctx.fill();
  if (eyes === 'x') { ln(ctx, 1.6 * u); ctx.beginPath(); ctx.moveTo(4 * u, -9 * u); ctx.lineTo(9 * u, -4 * u); ctx.moveTo(9 * u, -9 * u); ctx.lineTo(4 * u, -4 * u); ctx.strokeStyle = '#fff'; ctx.stroke(); }
  else { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(6 * u, -6 * u, 3.4 * u, 0, TAU); ctx.fill(); ctx.fillStyle = '#1a120c'; ctx.beginPath(); ctx.arc(7 * u, -6 * u, eyes === 'mad' ? 1.6 * u : 2.2 * u, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(7.6 * u, -6.8 * u, 0.7 * u, 0, TAU); ctx.fill();
    if (eyes === 'mad') { ln(ctx, 1.4 * u); ctx.beginPath(); ctx.moveTo(2 * u, -11 * u); ctx.lineTo(10 * u, -9 * u); ctx.stroke(); } }
  // collar and bell
  ctx.fillStyle = '#a9344d'; ctx.fillRect(-8 * u, 8 * u, 6 * u, 12 * u);
  ctx.fillStyle = '#ef786a'; ctx.fillRect(-8 * u, 8 * u, 1.6 * u, 12 * u);
  const bell = cel(ctx, -8 * u, 20 * u, -2 * u, 25 * u, '#ffe49a', '#b86b45');
  ctx.fillStyle = bell; ctx.beginPath(); ctx.arc(-5 * u, 23 * u, 4.4 * u, 0, TAU); ctx.fill(); ln(ctx, 1 * u); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

// ------------------------------------------------------------------ rodeo arena backdrop
/** A grandstand with a crowd, bunting and arena lights, over a dusk sky; then a fenced dirt arena. Cached by caller. */
export function arena(x, w, h, { seed = 5, horizon = 0.36 } = {}) {
  // the house style: a red sky with ink rays, ink light towers with paper lamps, ink stands with a crowd of
  // silhouettes picked out in paper and red, a dark floor with a red halftone wash, a white rail with ink posts
  const r = rng(seed), hy = h * horizon;
  x.fillStyle = P5.red; x.fillRect(0, 0, w, hy);
  rays(x, w / 2, hy * 1.1, Math.max(w, h), { n: 22, a: 'rgba(0,0,0,.2)', b: 'rgba(0,0,0,0)' });
  halftone(x, 0, 0, w, hy, { color: P5.red2, gap: 9, max: 2.6, min: 0, dir: 'up', alpha: 0.7 });
  for (const lx of [w * 0.08, w * 0.92]) {
    x.fillStyle = P5.ink; x.fillRect(lx - 3, hy * 0.18, 6, hy * 0.8); x.fillRect(lx - 18, hy * 0.11, 36, 16);
    for (let i = 0; i < 4; i++) { x.fillStyle = P5.paper; x.beginPath(); x.arc(lx - 12 + i * 8, hy * 0.11 + 8, 3, 0, TAU); x.fill(); }
    x.fillStyle = 'rgba(255,255,255,.12)'; x.beginPath(); x.moveTo(lx - 16, hy * 0.11 + 10); x.lineTo(lx + 16, hy * 0.11 + 10); x.lineTo(lx + (lx < w / 2 ? 120 : -60), hy); x.lineTo(lx + (lx < w / 2 ? 60 : -120), hy); x.closePath(); x.fill();
  }
  const sTop = hy * 0.42;
  x.fillStyle = P5.ink; x.beginPath(); x.moveTo(0, hy); x.lineTo(0, sTop + 10); x.lineTo(w, sTop); x.lineTo(w, hy); x.fill();
  x.fillStyle = P5.paper; x.beginPath(); x.moveTo(0, sTop + 10); x.lineTo(w, sTop); x.lineTo(w, sTop + 3); x.lineTo(0, sTop + 13); x.fill();
  for (let row = 0; row < 5; row++) {
    const ry = sTop + 18 + row * ((hy - sTop - 20) / 5);
    for (let cx = 6 + (row % 2) * 7; cx < w; cx += 13 + r() * 4) {
      const k = r(), col = k < 0.12 ? P5.red : k < 0.2 ? P5.paper : '#2a2a30';
      x.fillStyle = col; roundRect(x, cx - 5, ry, 10, 10, 3); x.fill();
      x.fillStyle = k < 0.2 ? '#3a3a42' : '#3a3a42'; x.beginPath(); x.arc(cx, ry - 2, 3.6, 0, TAU); x.fill();
      if (r() < 0.5) { x.fillStyle = r() < 0.3 ? P5.red : '#2a2a30'; x.fillRect(cx - 1, ry - 14 - r() * 4, 2, 10); } // arms up
    }
  }
  x.fillStyle = P5.ink2; x.fillRect(0, hy, w, h - hy);
  halftone(x, 0, hy, w, h - hy, { color: P5.red, gap: 10, max: 2.2, min: 0, dir: 'down', alpha: 0.3 });
  x.strokeStyle = 'rgba(255,255,255,.06)'; x.lineWidth = 1.5; for (let i = -6; i <= 6; i++) { x.beginPath(); x.moveTo(w / 2 + i * w * 0.04, hy); x.lineTo(w / 2 + i * w * 0.3, h); x.stroke(); }
  const fy = hy + 4;
  for (let px = 0; px <= w; px += 48) { x.fillStyle = P5.ink; x.fillRect(px - 4, fy - 9, 8, 42); x.fillStyle = P5.paper; x.fillRect(px - 2, fy - 7, 3, 38); }
  for (const ry of [fy, fy + 14]) { x.fillStyle = P5.ink; x.fillRect(0, ry - 1.5, w, 9); x.fillStyle = P5.paper; x.fillRect(0, ry, w, 5); }
  x.fillStyle = P5.red; x.fillRect(0, fy + 34, w, 3);
  return hy;
}

// ------------------------------------------------------------------ top-down avatar (party games)
/** An avatar seen from above at a slant: a shadow, a little body in the seat colour, arms, and the head on top. */
export function chibi(ctx, head, x, y, s, color, { t = 0, moving = false, face = 1, paddle = false, swing = 0, crown = false, dizzy = 0, hit = 0 } = {}) {
  softShadow(ctx, x, y + s * 0.05, s * 0.36, s * 0.12, 0.35);
  ctx.save(); ctx.translate(x, y);
  const bob = moving ? Math.abs(Math.sin(t * 14)) * s * 0.05 : 0, u = s / 100;
  ctx.translate(0, -bob); if (hit) ctx.rotate(Math.sin(hit * 40) * 0.15);
  // legs
  const step = moving ? Math.sin(t * 14) : 0;
  for (const side of [-1, 1]) {
    const legX = (side < 0 ? -14 : 3) * u, legY = -side * step * 4 * u;
    ctx.fillStyle = '#453752';
    roundRect(ctx, legX, -22 * u + legY, 11 * u, 22 * u, 5 * u); ctx.fill();
    ctx.fillStyle = '#302639';
    roundRect(ctx, legX - u, -4 * u + legY, 13 * u, 7 * u, 3 * u); ctx.fill();
    ctx.fillStyle = '#bd947f'; ctx.fillRect(legX + u, -2 * u + legY, 6 * u, 1.3 * u);
  }
  // Jacket and bandana, with the seat colour covering most of the silhouette.
  ctx.fillStyle = cel(ctx, -21 * u, -55 * u, 21 * u, -20 * u, color, tint(color, -0.4));
  roundRect(ctx, -21 * u, -58 * u, 42 * u, 40 * u, 14 * u); ctx.fill(); ln(ctx, 2.4 * u); ctx.stroke();
  ctx.fillStyle = '#e35155';
  ctx.beginPath(); ctx.moveTo(-10 * u, -54 * u); ctx.lineTo(10 * u, -54 * u); ctx.lineTo(1 * u, -40 * u); ctx.closePath(); ctx.fill();
  ln(ctx, 1.5 * u); ctx.strokeStyle = RIM;
  ctx.beginPath(); ctx.moveTo(-16 * u, -46 * u); ctx.lineTo(-13 * u, -50 * u); ctx.lineTo(-8 * u, -47 * u); ctx.stroke();
  ctx.fillStyle = '#422739'; ctx.fillRect(-12 * u, -28 * u, 24 * u, 3.4 * u);
  ctx.fillStyle = '#ffca71'; ctx.fillRect(-3 * u, -29 * u, 6 * u, 5 * u);
  // Arms follow the stride and the paddle swing.
  for (const side of [-1, 1]) {
    ctx.save(); ctx.translate(side * 20 * u, -50 * u);
    ctx.rotate(-side * (0.5 + step * 0.4) - (side > 0 ? swing * 2.2 : 0));
    ctx.fillStyle = cel(ctx, -5 * u, 0, 5 * u, 9 * u, tint(color, 0.14), tint(color, -0.32));
    roundRect(ctx, -5 * u, 0, 10 * u, 24 * u, 5 * u); ctx.fill(); ln(ctx, 1.3 * u); ctx.stroke();
    ctx.fillStyle = '#f8be93'; ctx.fillRect(-2.5 * u, 19 * u, 5 * u, 2.6 * u);
    if (side > 0 && paddle) paddleArt(ctx, 0, 26 * u, 34 * u);
    ctx.restore();
  }
  // head
  const hw = 62 * u; if (head) ctx.drawImage(head, -hw / 2, -58 * u - hw * 1.0, hw, hw * 1.15);
  if (crown) partyHat(ctx, 0, -58 * u - hw * 0.98, 24 * u, t);
  if (dizzy > 0) for (let i = 0; i < 3; i++) { const a = t * 6 + (i * TAU) / 3; ctx.fillStyle = PAL.gold; star(ctx, Math.cos(a) * 22 * u, -58 * u - hw * 0.9 + Math.sin(a) * 6 * u, 6 * u, 2.6 * u); ctx.fill(); }
  ctx.restore();
}
/** A birthday party hat (cone with stripes and a pom-pom), tip up, base centred at (x, y). */
export function partyHat(ctx, x, y, s, t = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 3) * 0.08);
  ctx.beginPath(); ctx.moveTo(-s * 0.5, 0); ctx.lineTo(0, -s * 1.3); ctx.lineTo(s * 0.5, 0); ctx.closePath();
  ctx.fillStyle = cel(ctx, -s / 2, 0, s / 2, -s * 0.6, '#ff89ac', '#9d3e72'); ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = cel(ctx, -s / 2, 0, s / 2, -s * 0.6, '#fff0a9', '#de9a6e');
  for (let i = -2; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-s, -i * s * 0.36); ctx.lineTo(s, -i * s * 0.36 - s * 0.5); ctx.lineTo(s, -i * s * 0.36 - s * 0.36); ctx.lineTo(-s, -i * s * 0.36 + s * 0.14); ctx.fill(); }
  ctx.restore();
  ln(ctx, 1.2); ctx.beginPath(); ctx.moveTo(-s * 0.5, 0); ctx.lineTo(0, -s * 1.3); ctx.lineTo(s * 0.5, 0); ctx.closePath(); ctx.stroke();
  ctx.fillStyle = cel(ctx, -s * 0.12, -s * 1.4, s * 0.14, -s * 1.22, '#fff2cc', '#d89caf'); ctx.beginPath(); ctx.arc(0, -s * 1.32, s * 0.16, 0, TAU); ctx.fill();
  ctx.restore();
}
/** A wooden paddle, handle at (x, y), pointing down its own +y. */
export function paddleArt(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#7a4a26'; roundRect(ctx, -s * 0.07, 0, s * 0.14, s * 0.42, s * 0.05); ctx.fill();
  ctx.fillStyle = cel(ctx, -s * 0.3, s * 0.5, s * 0.3, s, '#f5bd76', '#a75e4a');
  ctx.beginPath(); ctx.ellipse(0, s * 0.72, s * 0.3, s * 0.36, 0, 0, TAU); ctx.fill(); ln(ctx, 1.4); ctx.stroke();
  ctx.strokeStyle = RIM; ctx.lineWidth = s * 0.027;
  ctx.beginPath(); ctx.moveTo(-s * 0.23, s * 0.72); ctx.quadraticCurveTo(-s * 0.26, s * 0.55, -s * 0.11, s * 0.46); ctx.stroke();
  ctx.fillStyle = '#6d3b41'; for (const [hx, hy] of [[-0.1, 0.62], [0.1, 0.62], [0, 0.8]]) { ctx.beginPath(); ctx.arc(hx * s, hy * s, s * 0.035, 0, TAU); ctx.fill(); }
  ctx.restore();
}
/** A party balloon on a string, bobbing. */
export function balloon(ctx, x, y, s, color, t = 0) {
  const by = y + Math.sin(t * 2 + x) * 4;
  ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, by + s * 0.6); ctx.quadraticCurveTo(x + 6, by + s * 1.2, x, by + s * 1.9); ctx.stroke();
  ctx.fillStyle = cel(ctx, x - s * 0.35, by - s * 0.4, x + s * 0.35, by + s * 0.36, color, tint(color, -0.32));
  ctx.beginPath(); ctx.ellipse(x, by, s * 0.45, s * 0.56, 0, 0, TAU); ctx.fill(); ln(ctx, 1.2); ctx.stroke();
  ctx.fillStyle = tint(color, -0.3); ctx.beginPath(); ctx.moveTo(x - 3, by + s * 0.58); ctx.lineTo(x + 3, by + s * 0.58); ctx.lineTo(x, by + s * 0.5); ctx.fill();
  ctx.fillStyle = '#fff2d4'; ctx.beginPath(); ctx.ellipse(x - s * 0.16, by - s * 0.22, s * 0.08, s * 0.14, -0.5, 0, TAU); ctx.fill();
}
/** A two-tier birthday cake with candles; `burn` 0..1 is how far the candles are down; flames flicker with t. */
export function cake(ctx, x, y, s, { burn = 0, t = 0, candles = 6, lit = true } = {}) {
  softShadow(ctx, x, y + 2, s * 0.65, s * 0.14, 0.35);
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#f4f1ea'; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.62, s * 0.14, 0, 0, TAU); ctx.fill(); ln(ctx, 1.2); ctx.stroke(); // plate
  const tier = (w, h, y0, c1, c2) => {
    ctx.fillStyle = cel(ctx, -w, 0, w, 0, c1, c2);
    ctx.fillRect(-w, y0 - h, w * 2, h); ctx.beginPath(); ctx.ellipse(0, y0, w, w * 0.22, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = cel(ctx, -w, 0, w, 0, '#fff0d8', '#e5b3bb');
    ctx.beginPath(); ctx.ellipse(0, y0 - h, w, w * 0.22, 0, 0, TAU); ctx.fill();
    for (let i = -4; i <= 4; i++) { ctx.beginPath(); ctx.ellipse((i / 4.6) * w, y0 - h + w * 0.12, w * 0.07, w * 0.12, 0, 0, TAU); ctx.fill(); } // frosting drips
    ln(ctx, 1.2); ctx.beginPath(); ctx.moveTo(-w, y0 - h); ctx.lineTo(-w, y0); ctx.ellipse(0, y0, w, w * 0.22, 0, Math.PI, 0, true); ctx.lineTo(w, y0 - h); ctx.stroke();
  };
  tier(s * 0.5, s * 0.3, -s * 0.02, '#f59bac', '#aa527e');
  tier(s * 0.34, s * 0.24, -s * 0.32, '#9cdbdc', '#5285a2');
  // sprinkles
  const r = rng(9); for (let i = 0; i < 24; i++) { ctx.fillStyle = ['#f2b84b', '#e0453a', '#57b85a', '#fff'][i % 4]; ctx.save(); ctx.translate((r() - 0.5) * s * 0.9, -s * 0.06 - r() * s * 0.22); ctx.rotate(r() * TAU); ctx.fillRect(-2, -0.7, 4, 1.4); ctx.restore(); }
  // candles
  for (let i = 0; i < candles; i++) {
    const cx = (i - (candles - 1) / 2) * (s * 0.1), ch = s * 0.22 * (1 - burn * 0.85), cy = -s * 0.56 - (i % 2) * 3;
    ctx.fillStyle = i % 2 ? '#fff' : '#ffd84a'; ctx.fillRect(cx - 2.2, cy - ch, 4.4, ch); ctx.fillStyle = '#e0453a'; for (let k = 0; k < 3; k++) ctx.fillRect(cx - 2.2, cy - ch + k * ch / 3, 4.4, 1.6);
    if (lit) { const f = 1 + Math.sin(t * 20 + i * 2) * 0.15, fy = cy - ch - 6; const gl = ctx.createRadialGradient(cx, fy, 0, cx, fy, 16); gl.addColorStop(0, 'rgba(255,220,120,.55)'); gl.addColorStop(1, 'rgba(255,200,80,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(cx, fy, 16, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffb02e'; ctx.beginPath(); ctx.ellipse(cx, fy, 3 * f, 6 * f, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff6c8'; ctx.beginPath(); ctx.ellipse(cx, fy + 1.5, 1.4, 3, 0, 0, TAU); ctx.fill(); }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ guitar
/** An acoustic guitar, body centre at (x, y), neck pointing up-right at angle a. */
export function guitar(ctx, x, y, s, a = -0.9, strum = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  ctx.fillStyle = cel(ctx, -s * 0.05, 0, s * 0.05, 0, '#8e5546', '#4e2d38');
  roundRect(ctx, -s * 0.05, -s * 1.15, s * 0.1, s * 0.85, s * 0.03); ctx.fill(); ln(ctx, 1.1); ctx.stroke();
  ctx.fillStyle = '#56333a'; roundRect(ctx, -s * 0.08, -s * 1.32, s * 0.16, s * 0.2, s * 0.04); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f9ce8c';
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    ctx.fillRect(side * s * 0.082 - s * 0.025, -s * (1.28 - i * 0.05), s * 0.05, s * 0.026);
  }
  ctx.strokeStyle = '#d8c9a8'; ctx.lineWidth = 1; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(-s * 0.035 + i * s * 0.014, -s * 1.12); ctx.lineTo(-s * 0.035 + i * s * 0.014 + Math.sin(strum * 30 + i) * strum * 2, s * 0.25); ctx.stroke(); }
  ctx.fillStyle = cel(ctx, -s * 0.3, -s * 0.36, s * 0.3, s * 0.24, '#f1b669', '#ad614c');
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.44);
  ctx.bezierCurveTo(s * 0.29, -s * 0.44, s * 0.31, -s * 0.24, s * 0.22, -s * 0.12);
  ctx.bezierCurveTo(s * 0.56, s * 0.12, s * 0.23, s * 0.42, 0, s * 0.42);
  ctx.bezierCurveTo(-s * 0.23, s * 0.42, -s * 0.56, s * 0.12, -s * 0.22, -s * 0.12);
  ctx.bezierCurveTo(-s * 0.31, -s * 0.24, -s * 0.29, -s * 0.44, 0, -s * 0.44);
  ctx.closePath(); ctx.fill(); ln(ctx, 1.6); ctx.stroke();
  ctx.strokeStyle = RIM; ctx.lineWidth = s * 0.025;
  ctx.beginPath(); ctx.moveTo(-s * 0.27, s * 0.22); ctx.quadraticCurveTo(-s * 0.34, s * 0.08, -s * 0.21, -s * 0.05); ctx.stroke();
  ctx.fillStyle = '#422837'; ctx.beginPath(); ctx.arc(0, -s * 0.12, s * 0.09, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#3b2414'; ctx.fillRect(-s * 0.12, s * 0.2, s * 0.24, s * 0.04);
  ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 1; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(-s * 0.035 + i * s * 0.014, -s * 0.3); ctx.lineTo(-s * 0.035 + i * s * 0.014, s * 0.22); ctx.stroke(); }
  ctx.restore();
}

// ------------------------------------------------------------------ Holly
/**
 * Holly: a cowgirl at a barn dance (an original cartoon, not anybody's likeness). (x, y) = feet; s = height. mood:
 * 'idle' | 'smile' | 'bored' | 'leaving' | 'swoon'. look -1..1 turns her head.
 */
export function holly(ctx, x, y, s, { t = 0, mood = 'idle', look = 0, sway = 0 } = {}) {
  softShadow(ctx, x, y, s * 0.2, s * 0.04, 0.4);
  ctx.save(); ctx.translate(x, y); const u = s / 100;
  if (mood === 'leaving') ctx.scale(-1, 1);
  ctx.rotate(Math.sin(t * 2) * 0.02 + sway * 0.05);
  // boots
  for (const bx of [-9, 2]) {
    ctx.fillStyle = cel(ctx, bx * u, -12 * u, (bx + 7) * u, 0, '#9c4f46', '#583448');
    roundRect(ctx, bx * u, -12 * u, 7 * u, 12 * u, 2 * u); ctx.fill(); ln(ctx, 1.2 * u); ctx.stroke();
    ctx.fillStyle = '#e7bd75'; ctx.fillRect((bx + 1) * u, -6 * u, 3.6 * u, 1.4 * u);
  }
  // dress: a swishy skirt with a ruffle, a fitted top
  const sw = Math.sin(t * 3) * 2 * u + sway * 4 * u;
  ctx.fillStyle = cel(ctx, -18 * u, -38 * u, 18 * u + sw, -16 * u, '#fff0d8', '#c8a4b4');
  ctx.beginPath(); ctx.moveTo(-9 * u, -52 * u); ctx.lineTo(9 * u, -52 * u); ctx.quadraticCurveTo(14 * u, -30 * u, 21 * u + sw, -12 * u); ctx.lineTo(-21 * u + sw, -12 * u); ctx.quadraticCurveTo(-14 * u, -30 * u, -9 * u, -52 * u); ctx.fill(); ln(ctx, 1.3 * u); ctx.stroke();
  ctx.fillStyle = '#a54365'; for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(-18 * u + sw + i * 6 * u, -12 * u, 3.2 * u, 0, Math.PI); ctx.fill(); }
  ctx.fillStyle = '#9d5369'; for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(-12 * u + (i % 3) * 10 * u + sw * 0.5, -44 * u + Math.floor(i / 3) * 10 * u, 1.5 * u, 0, TAU); ctx.fill(); } // polka dots
  ctx.fillStyle = cel(ctx, -9 * u, -68 * u, 10 * u, -49 * u, '#e35b65', '#a53b5d');
  roundRect(ctx, -10 * u, -70 * u, 20 * u, 22 * u, 6 * u); ctx.fill(); ln(ctx, 1.3 * u); ctx.stroke();
  ctx.fillStyle = '#694050'; ctx.fillRect(-9 * u, -53 * u, 18 * u, 3 * u);
  ctx.fillStyle = RIM; ctx.fillRect(-2 * u, -53.8 * u, 4 * u, 4 * u);
  // arms
  const wave = mood === 'smile' || mood === 'swoon' ? Math.sin(t * 5) * 0.2 : 0;
  for (const side of [-1, 1]) {
    ctx.save(); ctx.translate(side * 9 * u, -66 * u);
    ctx.rotate(side < 0 ? 0.25 + wave : mood === 'swoon' ? -2.4 : mood === 'bored' ? -0.9 : -0.25);
    ctx.fillStyle = cel(ctx, -3 * u, 0, 3 * u, 8 * u, '#ffd2a1', '#c9857b');
    roundRect(ctx, -3 * u, 0, 6 * u, 24 * u, 3 * u); ctx.fill(); ln(ctx, 0.9 * u); ctx.stroke();
    ctx.fillStyle = '#f0b88b'; ctx.fillRect(-2.3 * u, 19 * u, 4.6 * u, 1.8 * u);
    ctx.restore();
  }
  // head: her anime head (long auburn hair, green eyes, a white hat), the mood drawn over the eyes
  ctx.save(); ctx.translate(0, -80 * u); ctx.rotate(look * 0.12);
  const S = 46 * u, hd = hollyHead(); ctx.drawImage(hd, -S / 2, -S * 0.62, S, S * 1.15);
  const k = S / 100, ey = -S * 0.62 + 59.5 * k, exs = [(50 + (40 - 50) * 0.96) * k - S / 2, (50 + (60 - 50) * 0.96) * k - S / 2];
  if (mood === 'swoon') { ctx.fillStyle = P5.red; ctx.strokeStyle = P5.ink; ctx.lineWidth = 1.2 * u; for (const ex of exs) { heart(ctx, ex, ey, 9 * k); ctx.fill(); ctx.stroke(); } }
  else if (mood === 'bored' || mood === 'leaving') { ctx.fillStyle = '#f5cba6'; ctx.strokeStyle = P5.ink; ctx.lineWidth = 2.2 * k; for (const ex of exs) { ctx.fillRect(ex - 8 * k, ey - 7 * k, 16 * k, 7.5 * k); ctx.beginPath(); ctx.moveTo(ex - 8 * k, ey + 0.5 * k); ctx.lineTo(ex + 8 * k, ey + 0.5 * k); ctx.stroke(); } }
  ctx.restore();
  ctx.restore();
}
let hollyCanvas = null;
function hollyHead() {
  if (hollyCanvas) return hollyCanvas;
  const S = 320; hollyCanvas = document.createElement('canvas'); hollyCanvas.width = S; hollyCanvas.height = Math.round(S * 1.15);
  drawAnimeHead(hollyCanvas.getContext('2d'), { skin: '#f5cba6', hair: '#b4482a', shirt: '#ffffff', style: 'long', beard: false, brows: 0, wide: 0.96, hat: '#f5efe2', eye: '#2f6a3c', smirk: 1, key: 'holly' }, S, { collar: false });
  return hollyCanvas;
}

// ------------------------------------------------------------------ Connor the juggernaut
/** Connor as a giant: shoulder pads, a #1 KEETCH jersey, tree-trunk arms, his own head (hat on) on top. (x, y) = feet. */
export function juggernaut(ctx, head, x, y, s, { t = 0, flinch = 0, charge = 0, face = -1, hp = 1, ball = false, swat = 0 } = {}) {
  softShadow(ctx, x, y, s * 0.34, s * 0.07, 0.45);
  ctx.save(); ctx.translate(x, y); ctx.scale(face < 0 ? -1 : 1, 1); const u = s / 100;
  ctx.rotate(-flinch * 0.18 + charge * 0.12);
  const stomp = Math.sin(t * (charge ? 16 : 5));
  // legs
  for (const side of [-1, 1]) {
    const px = (side < 0 ? -22 : 4) * u, py = -side * stomp * 2 * u;
    ctx.fillStyle = cel(ctx, px, -36 * u + py, px + 18 * u, -8 * u + py, '#51425d', '#292439');
    roundRect(ctx, px, -40 * u + py, 18 * u, 40 * u, 7 * u); ctx.fill();
    ctx.fillStyle = '#241a2a';
    roundRect(ctx, (side < 0 ? -25 : 2) * u, -6 * u + py, 24 * u, 8 * u, 3 * u); ctx.fill();
    ctx.fillStyle = '#b58e79'; ctx.fillRect(px, -3 * u + py, 10 * u, 1.5 * u);
  }
  // torso: a huge jersey
  ctx.fillStyle = cel(ctx, -40 * u, -85 * u, 39 * u, -39 * u, '#493b57', '#231a32'); ctx.beginPath(); ctx.moveTo(-30 * u, -38 * u); ctx.lineTo(30 * u, -38 * u); ctx.lineTo(40 * u, -86 * u); ctx.lineTo(-40 * u, -86 * u); ctx.closePath(); ctx.fill(); ln(ctx, 2 * u); ctx.stroke();
  ctx.fillStyle = '#c94351'; ctx.fillRect(-30 * u, -46 * u, 60 * u, 5 * u);
  ctx.fillStyle = '#f4be86'; ctx.fillRect(-30 * u, -46 * u, 60 * u, 1.4 * u);
  ctx.strokeStyle = '#e9bd99'; ctx.lineWidth = 1.8 * u;
  ctx.beginPath(); ctx.moveTo(-35 * u, -76 * u); ctx.lineTo(-29 * u, -45 * u);
  ctx.moveTo(35 * u, -76 * u); ctx.lineTo(29 * u, -45 * u); ctx.stroke();
  ctx.save(); ctx.scale(face < 0 ? -1 : 1, 1);
  ctx.font = `${Math.round(22 * u)}px Anton, Impact, sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = P5.red; ctx.fillText('1', 1.5 * u, -50.5 * u); ctx.fillStyle = P5.paper; ctx.fillText('1', 0, -52 * u);
  ctx.font = `${Math.round(7 * u)}px Anton, Impact, sans-serif`; ctx.fillText('KEETCH', 0, -76 * u);
  ctx.restore();
  // shoulder pads
  for (const sx of [-1, 1]) {
    ctx.save(); ctx.translate(sx * 34 * u, -88 * u); ctx.rotate(sx * 0.2);
    ctx.fillStyle = cel(ctx, -12 * u, -8 * u, 12 * u, 6 * u, '#eb615a', '#882c50');
    ctx.beginPath(); ctx.ellipse(0, 0, 18 * u, 11 * u, 0, 0, TAU); ctx.fill(); ln(ctx, 1.8 * u); ctx.stroke();
    ctx.strokeStyle = RIM; ctx.lineWidth = 1.7 * u;
    ctx.beginPath(); ctx.moveTo(-12 * u, -2 * u); ctx.quadraticCurveTo(-5 * u, -9 * u, 7 * u, -6 * u); ctx.stroke();
    ctx.restore();
  }
  // arms
  for (const sx of [-1, 1]) {
    ctx.save(); ctx.translate(sx * 44 * u, -84 * u); ctx.rotate(sx * (0.25 + (charge ? 0.9 : Math.sin(t * 3) * 0.08)) - flinch * sx * 0.4);
    ctx.fillStyle = cel(ctx, -9 * u, 12 * u, 9 * u, 27 * u, '#f4be92', '#b67576');
    roundRect(ctx, -9 * u, 0, 18 * u, 44 * u, 9 * u); ctx.fill(); ln(ctx, 1.6 * u); ctx.stroke();
    ctx.fillStyle = '#50374c'; ctx.fillRect(-8 * u, 30 * u, 16 * u, 6 * u);
    ctx.fillStyle = '#f7c784'; ctx.fillRect(-8 * u, 30 * u, 16 * u, 1.2 * u);
    ctx.fillStyle = cel(ctx, -7 * u, 40 * u, 9 * u, 53 * u, '#fcc693', '#c48678');
    ctx.beginPath(); ctx.arc(0, 46 * u, 10 * u, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // THE ball: the only one on the field, clutched under his arm (swung out when he swats)
  if (ball) {
    const bx = (-26 + swat * -40) * u, by = (-56 - swat * 8) * u, R = 17 * u;
    const bg2 = cel(ctx, bx - R * 0.6, by - R * 0.7, bx + R * 0.6, by + R * 0.7, '#f95557', '#a22648');
    ctx.fillStyle = bg2; ctx.beginPath(); ctx.arc(bx, by, R, 0, TAU); ctx.fill(); ctx.strokeStyle = P5.ink; ctx.lineWidth = 2.5 * u; ctx.stroke();
    ctx.strokeStyle = '#ffe7b7'; ctx.lineWidth = 1.4 * u; ctx.beginPath(); ctx.ellipse(bx, by, R * 0.5, R, 0.3, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#f0b98e'; ctx.beginPath(); ctx.arc(bx + R * 0.8, by + R * 0.45, 7 * u, 0, TAU); ctx.fill(); ctx.strokeStyle = P5.ink; ctx.lineWidth = 1.6 * u; ctx.stroke();
  }
  // head
  const hw = 46 * u; if (head) ctx.drawImage(head, -hw / 2, -92 * u - hw * 1.05, hw, hw * 1.15);
  // steam when he's charging
  if (charge) { ctx.fillStyle = 'rgba(255,255,255,.6)'; for (let i = 0; i < 3; i++) { const k = (t * 3 + i / 3) % 1; ctx.beginPath(); ctx.arc((14 + k * 16) * u, -120 * u - k * 14 * u, (3 + k * 5) * u, 0, TAU); ctx.fill(); } }
  ctx.restore();
}

// ------------------------------------------------------------------ the pink Vespa with a sidecar, from behind
/** Rider and sidecar buddy on a pink Vespa, seen from behind. (x, y) = road contact; s = width; lean −1..1; drift. */
export function vespa(ctx, me, buddy, x, y, s, { lean = 0, drift = 0, t = 0, brake = false, sideLean = 0, you = 'driver' } = {}) {
  ctx.save(); ctx.translate(x, y); const u = s / 100;
  softShadow(ctx, 8 * u, 0, 62 * u, 9 * u, 0.5);
  ctx.rotate(lean * 0.12 + drift * 0.08);
  const pink = '#f76f9f', pinkShadow = '#ab4077';
  const chrome = (y0, y1) => cel(ctx, 0, y0, 0, y1, '#f7e9ce', '#8b849e');
  // sidecar (to the right): a tub with a wheel and a chrome rail
  ctx.fillStyle = '#2c2439'; roundRect(ctx, 50 * u, -18 * u, 12 * u, 18 * u, 4 * u); ctx.fill();
  ctx.fillStyle = cel(ctx, 34 * u, -43 * u, 86 * u, -13 * u, pink, pinkShadow);
  ctx.beginPath(); ctx.moveTo(30 * u, -12 * u); ctx.quadraticCurveTo(30 * u, -46 * u, 58 * u, -48 * u); ctx.quadraticCurveTo(88 * u, -46 * u, 86 * u, -14 * u); ctx.quadraticCurveTo(58 * u, -4 * u, 30 * u, -12 * u); ctx.fill(); ln(ctx, 1.6 * u); ctx.stroke();
  ctx.strokeStyle = chrome(-50 * u, -40 * u); ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(32 * u, -40 * u); ctx.quadraticCurveTo(58 * u, -54 * u, 84 * u, -40 * u); ctx.stroke();
  ctx.strokeStyle = '#ffbead'; ctx.lineWidth = 1.8 * u;
  ctx.beginPath(); ctx.moveTo(38 * u, -31 * u); ctx.quadraticCurveTo(50 * u, -37 * u, 68 * u, -34 * u); ctx.stroke();
  if (buddy) {
    // the passenger: shoulders in the tub, leaning with the corner (sideLean -1..1); a gold ring marks you when you are the sidecar
    const hw = 34 * u; ctx.save(); ctx.translate(58 * u, -44 * u); ctx.rotate(sideLean * 0.34);
    ctx.fillStyle = cel(ctx, -15 * u, -22 * u, 15 * u, 4 * u, '#56476b', '#302640');
    roundRect(ctx, -15 * u, -22 * u, 30 * u, 26 * u, 10 * u); ctx.fill(); ln(ctx, 1.4 * u); ctx.stroke();
    ctx.fillStyle = '#efd29c'; ctx.fillRect(-9 * u, -5 * u, 15 * u, 2 * u);
    if (you === 'sidecar') { ctx.strokeStyle = '#ffd400'; ctx.lineWidth = 2.5 * u; ctx.setLineDash([5 * u, 4 * u]); ctx.beginPath(); ctx.ellipse(0, -hw * 0.95, hw * 0.78, hw * 0.88, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
    ctx.drawImage(buddy, -hw / 2, -22 * u - hw * 1.05, hw, hw * 1.15); ctx.restore();
  }
  // rear wheel and mudguard
  ctx.fillStyle = '#251d31'; roundRect(ctx, -8 * u, -22 * u, 16 * u, 24 * u, 6 * u); ctx.fill();
  ctx.fillStyle = '#6a5266'; ctx.fillRect(-4 * u, -10 * u, 2.2 * u, 10 * u);
  // body: the round Vespa rear cowl
  ctx.fillStyle = cel(ctx, -20 * u, -50 * u, 24 * u, -15 * u, pink, pinkShadow);
  ctx.beginPath(); ctx.moveTo(-26 * u, -16 * u); ctx.quadraticCurveTo(-30 * u, -52 * u, 0, -56 * u); ctx.quadraticCurveTo(30 * u, -52 * u, 26 * u, -16 * u); ctx.quadraticCurveTo(0, -8 * u, -26 * u, -16 * u); ctx.fill(); ln(ctx, 1.8 * u); ctx.stroke();
  ctx.strokeStyle = '#ffd3b5'; ctx.lineWidth = 2.5 * u;
  ctx.beginPath(); ctx.moveTo(-21 * u, -32 * u); ctx.quadraticCurveTo(-19 * u, -46 * u, -8 * u, -49 * u); ctx.stroke();
  ctx.strokeStyle = '#783456'; ctx.lineWidth = 1.4 * u;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.moveTo(16 * u, (-35 + i * 3) * u); ctx.lineTo(22 * u, (-37 + i * 3) * u); ctx.stroke();
  }
  // tail light and plate
  const tl = brake ? '#ff3b3b' : '#c62828';
  if (brake || drift) { const gl = ctx.createRadialGradient(0, -24 * u, 0, 0, -24 * u, 26 * u); gl.addColorStop(0, 'rgba(255,60,60,.7)'); gl.addColorStop(1, 'rgba(255,60,60,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, -24 * u, 26 * u, 0, TAU); ctx.fill(); }
  ctx.fillStyle = tl; roundRect(ctx, -8 * u, -28 * u, 16 * u, 7 * u, 3 * u); ctx.fill(); ln(ctx, 1.1 * u); ctx.stroke();
  ctx.fillStyle = brake ? '#fff2a5' : '#fc9a92'; ctx.fillRect(-5 * u, -27 * u, 10 * u, 1.6 * u);
  ctx.fillStyle = '#fff4dc'; roundRect(ctx, -10 * u, -19 * u, 20 * u, 8 * u, 1.5 * u); ctx.fill(); ctx.fillStyle = '#1d130c'; ctx.font = `700 ${Math.round(5 * u)}px 'JetBrains Mono', monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('AKAGI', 0, -15 * u); ctx.textBaseline = 'alphabetic';
  // rider: back, arms out to the bars, head
  ctx.fillStyle = cel(ctx, -16 * u, -87 * u, 16 * u, -52 * u, me.color, tint(me.color, -0.4));
  roundRect(ctx, -16 * u, -88 * u, 32 * u, 36 * u, 12 * u); ctx.fill(); ln(ctx, 1.6 * u); ctx.stroke();
  ctx.strokeStyle = RIM; ctx.lineWidth = 1.3 * u;
  ctx.beginPath(); ctx.moveTo(-10 * u, -76 * u); ctx.lineTo(0, -71 * u); ctx.lineTo(10 * u, -76 * u); ctx.stroke();
  ctx.fillStyle = tint(me.color, -0.22);
  for (const sx of [-1, 1]) {
    ctx.save(); ctx.translate(sx * 14 * u, -82 * u); ctx.rotate(sx * -0.9);
    roundRect(ctx, -4 * u, 0, 8 * u, 24 * u, 4 * u); ctx.fill(); ln(ctx, 1.1 * u); ctx.stroke(); ctx.restore();
  }
  ctx.strokeStyle = chrome(-70 * u, -64 * u); ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(-30 * u, -66 * u); ctx.lineTo(30 * u, -66 * u); ctx.stroke(); // handlebar
  for (const sx of [-1, 1]) { ctx.fillStyle = '#e9e2d0'; ctx.beginPath(); ctx.ellipse(sx * 34 * u, -70 * u, 5 * u, 3.5 * u, 0, 0, TAU); ctx.fill(); ln(ctx, 1 * u); ctx.stroke(); } // mirrors
  if (me.head) { const hw = 40 * u; ctx.drawImage(me.head, -hw / 2, -86 * u - hw * 1.08, hw, hw * 1.15); }
  ctx.restore();
}
