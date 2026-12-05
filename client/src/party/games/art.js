// Shared illustrations for the newer Hoedown mini games: a Holstein, a rodeo grandstand, a top-down avatar, party
// props (balloons, a cake, a paddle), a guitar, Holly, a juggernaut body for Connor, and a pink Vespa with a sidecar.
// All vector canvas paths with gradients, drawn at device resolution by the Runner; nothing is a bitmap but the heads.
import { PAL, TAU, rng, roundRect, softShadow, tint, star, heart } from '../kit.js';

const INK = 'rgba(29,19,12,.9)';
const ln = (ctx, w) => { ctx.strokeStyle = INK; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; };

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
    const g = ctx.createLinearGradient(-5 * u, 0, 5 * u, 0); g.addColorStop(0, back ? '#d9d4cc' : '#fffdf8'); g.addColorStop(1, back ? '#b9b2a8' : '#e2ddd4');
    ctx.fillStyle = g; roundRect(ctx, -5.5 * u, 0, 11 * u, 34 * u, 5 * u); ctx.fill(); ln(ctx, 1.4 * u); ctx.stroke();
    ctx.fillStyle = '#2b2018'; roundRect(ctx, -6 * u, 30 * u, 12 * u, 6 * u, 2 * u); ctx.fill();
    ctx.restore();
  };
  leg(-30, legs + Math.PI, true, kick * -0.9); leg(26, legs, true);
  // tail with a tuft
  ctx.save(); ctx.translate(-46 * u, bodyY - 10 * u); ctx.rotate(0.5 + Math.sin(tail) * 0.35);
  ln(ctx, 3 * u); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-6 * u, 18 * u, -2 * u, 32 * u); ctx.stroke();
  ctx.fillStyle = '#2b2018'; ctx.beginPath(); ctx.ellipse(-2 * u, 35 * u, 4 * u, 7 * u, 0, 0, TAU); ctx.fill(); ctx.restore();
  // body
  ctx.save(); ctx.beginPath(); ctx.ellipse(0, bodyY, 50 * u, 25 * u, 0, 0, TAU);
  const bg = ctx.createLinearGradient(0, bodyY - 25 * u, 0, bodyY + 25 * u); bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.65, '#f4efe6'); bg.addColorStop(1, '#cfc7ba');
  ctx.fillStyle = bg; ctx.fill(); ctx.clip();
  for (const p of patches || []) { ctx.fillStyle = '#1f1a17'; ctx.beginPath(); ctx.ellipse(p.x * 46 * u, bodyY + p.y * 22 * u, p.rx * 50 * u, p.ry * 50 * u, p.a, 0, TAU); ctx.fill(); }
  const sheen = ctx.createLinearGradient(0, bodyY - 25 * u, 0, bodyY); sheen.addColorStop(0, 'rgba(255,255,255,.4)'); sheen.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = sheen; ctx.fillRect(-50 * u, bodyY - 25 * u, 100 * u, 25 * u);
  ctx.restore();
  ln(ctx, 1.8 * u); ctx.beginPath(); ctx.ellipse(0, bodyY, 50 * u, 25 * u, 0, 0, TAU); ctx.stroke();
  // udder
  const ug = ctx.createRadialGradient(-10 * u, bodyY + 22 * u, 1, -10 * u, bodyY + 24 * u, 13 * u); ug.addColorStop(0, '#ffc4cf'); ug.addColorStop(1, '#e98aa0');
  ctx.fillStyle = ug; ctx.beginPath(); ctx.ellipse(-10 * u, bodyY + 22 * u, 13 * u, 8 * u, 0, 0, Math.PI); ctx.fill(); ln(ctx, 1.2 * u); ctx.stroke();
  for (const tx of [-18, -12, -6, 0]) { ctx.fillStyle = '#e98aa0'; roundRect(ctx, (tx - 1.6) * u, bodyY + 27 * u, 3.2 * u, 6 * u, 1.6 * u); ctx.fill(); }
  leg(-24, legs, false, kick * -0.4); leg(32, legs + Math.PI, false);
  // head
  ctx.save(); ctx.translate(48 * u, bodyY - 12 * u); ctx.rotate(0.15 + head * 0.55);
  ctx.fillStyle = '#efe7d6'; ctx.beginPath(); ctx.moveTo(-6 * u, -10 * u); ctx.quadraticCurveTo(-14 * u, -18 * u, -10 * u, -22 * u); ctx.quadraticCurveTo(-2 * u, -18 * u, 0, -12 * u); ctx.fill(); // horn
  ctx.beginPath(); ctx.moveTo(4 * u, -12 * u); ctx.quadraticCurveTo(10 * u, -22 * u, 16 * u, -22 * u); ctx.quadraticCurveTo(12 * u, -16 * u, 8 * u, -10 * u); ctx.fill();
  ln(ctx, 1.1 * u); ctx.stroke();
  ctx.fillStyle = '#1f1a17'; ctx.beginPath(); ctx.ellipse(-8 * u, -6 * u, 9 * u, 4 * u, -0.5, 0, TAU); ctx.fill(); // ear
  const hg = ctx.createLinearGradient(0, -14 * u, 0, 20 * u); hg.addColorStop(0, '#fff'); hg.addColorStop(1, '#e8e1d5');
  ctx.fillStyle = hg; ctx.beginPath(); ctx.moveTo(-6 * u, -12 * u); ctx.quadraticCurveTo(14 * u, -16 * u, 18 * u, 2 * u); ctx.quadraticCurveTo(22 * u, 18 * u, 14 * u, 22 * u); ctx.lineTo(0, 20 * u); ctx.quadraticCurveTo(-10 * u, 6 * u, -6 * u, -12 * u); ctx.fill(); ln(ctx, 1.6 * u); ctx.stroke();
  ctx.fillStyle = '#1f1a17'; ctx.beginPath(); ctx.ellipse(4 * u, -6 * u, 7 * u, 5 * u, 0.3, 0, TAU); ctx.fill(); // patch over the eye
  const mg = ctx.createLinearGradient(0, 10 * u, 0, 24 * u); mg.addColorStop(0, '#ffc9d2'); mg.addColorStop(1, '#ea93a6');
  ctx.fillStyle = mg; ctx.beginPath(); ctx.ellipse(13 * u, 16 * u, 10 * u, 7.5 * u, 0.15, 0, TAU); ctx.fill(); ln(ctx, 1.2 * u); ctx.stroke();
  ctx.fillStyle = '#8d3f52'; ctx.beginPath(); ctx.ellipse(10 * u, 15 * u, 1.6 * u, 2.3 * u, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(17 * u, 15 * u, 1.6 * u, 2.3 * u, 0, 0, TAU); ctx.fill();
  if (eyes === 'x') { ln(ctx, 1.6 * u); ctx.beginPath(); ctx.moveTo(4 * u, -9 * u); ctx.lineTo(9 * u, -4 * u); ctx.moveTo(9 * u, -9 * u); ctx.lineTo(4 * u, -4 * u); ctx.strokeStyle = '#fff'; ctx.stroke(); }
  else { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(6 * u, -6 * u, 3.4 * u, 0, TAU); ctx.fill(); ctx.fillStyle = '#1a120c'; ctx.beginPath(); ctx.arc(7 * u, -6 * u, eyes === 'mad' ? 1.6 * u : 2.2 * u, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(7.6 * u, -6.8 * u, 0.7 * u, 0, TAU); ctx.fill();
    if (eyes === 'mad') { ln(ctx, 1.4 * u); ctx.beginPath(); ctx.moveTo(2 * u, -11 * u); ctx.lineTo(10 * u, -9 * u); ctx.stroke(); } }
  // collar and bell
  ctx.fillStyle = PAL.clay2; ctx.fillRect(-8 * u, 8 * u, 6 * u, 12 * u);
  const bell = ctx.createRadialGradient(-6 * u, 22 * u, 0.5, -5 * u, 23 * u, 5 * u); bell.addColorStop(0, '#fff2b8'); bell.addColorStop(1, PAL.gold2);
  ctx.fillStyle = bell; ctx.beginPath(); ctx.arc(-5 * u, 23 * u, 4.4 * u, 0, TAU); ctx.fill(); ln(ctx, 1 * u); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

// ------------------------------------------------------------------ rodeo arena backdrop
/** A grandstand with a crowd, bunting and arena lights, over a dusk sky; then a fenced dirt arena. Cached by caller. */
export function arena(x, w, h, { seed = 5, horizon = 0.36 } = {}) {
  const r = rng(seed), hy = h * horizon;
  const sky = x.createLinearGradient(0, 0, 0, hy); sky.addColorStop(0, '#2c1d4a'); sky.addColorStop(0.55, '#a8507a'); sky.addColorStop(1, '#f2a35e');
  x.fillStyle = sky; x.fillRect(0, 0, w, hy);
  // light towers with glowing lamps
  for (const lx of [w * 0.08, w * 0.92]) {
    x.fillStyle = '#2a1d26'; x.fillRect(lx - 2, hy * 0.18, 4, hy * 0.8);
    x.fillStyle = '#3b2a33'; roundRect(x, lx - 16, hy * 0.12, 32, 14, 3); x.fill();
    for (let i = 0; i < 4; i++) { const cx = lx - 12 + i * 8, cy = hy * 0.12 + 7; const gl = x.createRadialGradient(cx, cy, 0, cx, cy, 30); gl.addColorStop(0, 'rgba(255,246,214,.95)'); gl.addColorStop(0.15, 'rgba(255,230,170,.5)'); gl.addColorStop(1, 'rgba(255,220,160,0)'); x.fillStyle = gl; x.beginPath(); x.arc(cx, cy, 30, 0, TAU); x.fill(); }
  }
  // stands
  const sTop = hy * 0.42;
  const st = x.createLinearGradient(0, sTop, 0, hy); st.addColorStop(0, '#4a2c22'); st.addColorStop(1, '#2c1912'); x.fillStyle = st;
  x.beginPath(); x.moveTo(0, hy); x.lineTo(0, sTop + 10); x.lineTo(w, sTop); x.lineTo(w, hy); x.fill();
  // crowd: rows of heads and hats in silhouette with a few bright shirts
  const shirts = ['#e0453a', '#3b82c4', '#f2b84b', '#57b85a', '#fff4dc', '#c8553a', '#7b4a8f'];
  for (let row = 0; row < 5; row++) {
    const ry = sTop + 16 + row * ((hy - sTop - 20) / 5);
    for (let cx = 6 + (row % 2) * 7; cx < w; cx += 13 + r() * 4) {
      const lit = 0.55 + row * 0.08;
      x.fillStyle = shirts[Math.floor(r() * shirts.length)]; x.globalAlpha = lit; roundRect(x, cx - 5, ry, 10, 10, 4); x.fill();
      x.fillStyle = '#e1b48c'; x.beginPath(); x.arc(cx, ry - 2, 3.6, 0, TAU); x.fill();
      if (r() < 0.7) { x.fillStyle = r() < 0.5 ? '#3a2416' : '#d8c29a'; x.beginPath(); x.ellipse(cx, ry - 4.5, 6, 1.6, 0, 0, TAU); x.fill(); x.fillRect(cx - 3, ry - 8.5, 6, 4); }
      x.globalAlpha = 1;
    }
  }
  // bunting
  for (let i = 0; i < 2; i++) {
    const by = sTop - 6 + i * 4; x.strokeStyle = 'rgba(255,240,210,.6)'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, by); x.quadraticCurveTo(w / 2, by + 16, w, by - 4); x.stroke();
    for (let k = 0; k < 16; k++) { const t = (k + 0.5) / 16, fx = t * w, fy = (1 - t) * (1 - t) * by + 2 * (1 - t) * t * (by + 16) + t * t * (by - 4); x.fillStyle = shirts[k % 4]; x.beginPath(); x.moveTo(fx - 6, fy); x.lineTo(fx + 6, fy); x.lineTo(fx, fy + 10); x.fill(); }
  }
  // dirt
  const dirt = x.createLinearGradient(0, hy, 0, h); dirt.addColorStop(0, '#b57b4a'); dirt.addColorStop(0.5, '#c98d57'); dirt.addColorStop(1, '#a8703f'); x.fillStyle = dirt; x.fillRect(0, hy, w, h - hy);
  for (let i = 0; i < 700; i++) { const yy = hy + r() ** 0.8 * (h - hy), k = (yy - hy) / (h - hy); x.fillStyle = r() < 0.5 ? 'rgba(90,50,20,.16)' : 'rgba(255,220,170,.14)'; x.fillRect(r() * w, yy, 1 + k * 2, 0.7 + k); }
  for (let i = 0; i < 18; i++) { const yy = hy + 20 + r() * (h - hy - 20), k = (yy - hy) / (h - hy), px = r() * w; x.strokeStyle = 'rgba(80,44,18,.22)'; x.lineWidth = 1 + k * 1.5; x.beginPath(); x.arc(px, yy, 3 + k * 5, 0.2, Math.PI - 0.2); x.stroke(); }
  // the arena fence: white rails with posts, lit from the left
  const fy = hy + 4;
  x.fillStyle = 'rgba(40,20,10,.25)'; x.fillRect(0, fy + 30, w, 6);
  for (let px = 0; px <= w; px += 48) { x.fillStyle = '#e9e1d0'; x.fillRect(px - 3, fy - 8, 6, 40); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(px + 1, fy - 8, 2, 40); }
  for (const ry of [fy, fy + 14]) { const rg = x.createLinearGradient(0, ry, 0, ry + 6); rg.addColorStop(0, '#fffaf0'); rg.addColorStop(1, '#cfc4ae'); x.fillStyle = rg; x.fillRect(0, ry, w, 6); }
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
  ctx.fillStyle = '#2f455f'; roundRect(ctx, -14 * u, -22 * u + step * 4 * u, 11 * u, 22 * u, 5 * u); ctx.fill(); roundRect(ctx, 3 * u, -22 * u - step * 4 * u, 11 * u, 22 * u, 5 * u); ctx.fill();
  ctx.fillStyle = '#3b2414'; roundRect(ctx, -15 * u, -4 * u + step * 4 * u, 13 * u, 7 * u, 3 * u); ctx.fill(); roundRect(ctx, 2 * u, -4 * u - step * 4 * u, 13 * u, 7 * u, 3 * u); ctx.fill();
  // body
  const bg = ctx.createLinearGradient(-22 * u, 0, 22 * u, 0); bg.addColorStop(0, tint(color, 0.22)); bg.addColorStop(1, tint(color, -0.25));
  ctx.fillStyle = bg; roundRect(ctx, -21 * u, -58 * u, 42 * u, 40 * u, 14 * u); ctx.fill(); ln(ctx, 1.6 * u); ctx.stroke();
  // arms (one with a paddle)
  ctx.fillStyle = tint(color, -0.1);
  ctx.save(); ctx.translate(-20 * u, -50 * u); ctx.rotate(0.5 + step * 0.4); roundRect(ctx, -5 * u, 0, 10 * u, 24 * u, 5 * u); ctx.fill(); ctx.restore();
  ctx.save(); ctx.translate(20 * u, -50 * u); ctx.rotate(-0.5 - step * 0.4 - swing * 2.2);
  roundRect(ctx, -5 * u, 0, 10 * u, 24 * u, 5 * u); ctx.fill();
  if (paddle) paddleArt(ctx, 0, 26 * u, 34 * u);
  ctx.restore();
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
  const g = ctx.createLinearGradient(-s / 2, 0, s / 2, 0); g.addColorStop(0, '#ff7eb6'); g.addColorStop(1, '#d43d82'); ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.clip(); ctx.fillStyle = '#fff3a8'; for (let i = -2; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-s, -i * s * 0.36); ctx.lineTo(s, -i * s * 0.36 - s * 0.5); ctx.lineTo(s, -i * s * 0.36 - s * 0.36); ctx.lineTo(-s, -i * s * 0.36 + s * 0.14); ctx.fill(); } ctx.restore();
  ln(ctx, 1.2); ctx.beginPath(); ctx.moveTo(-s * 0.5, 0); ctx.lineTo(0, -s * 1.3); ctx.lineTo(s * 0.5, 0); ctx.closePath(); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -s * 1.32, s * 0.16, 0, TAU); ctx.fill();
  ctx.restore();
}
/** A wooden paddle, handle at (x, y), pointing down its own +y. */
export function paddleArt(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#7a4a26'; roundRect(ctx, -s * 0.07, 0, s * 0.14, s * 0.42, s * 0.05); ctx.fill();
  const g = ctx.createLinearGradient(-s * 0.3, 0, s * 0.3, 0); g.addColorStop(0, '#e8b77a'); g.addColorStop(1, '#b77c45');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, s * 0.72, s * 0.3, s * 0.36, 0, 0, TAU); ctx.fill(); ln(ctx, 1.4); ctx.stroke();
  ctx.fillStyle = 'rgba(80,40,10,.35)'; for (const [hx, hy] of [[-0.1, 0.62], [0.1, 0.62], [0, 0.8]]) { ctx.beginPath(); ctx.arc(hx * s, hy * s, s * 0.035, 0, TAU); ctx.fill(); }
  ctx.restore();
}
/** A party balloon on a string, bobbing. */
export function balloon(ctx, x, y, s, color, t = 0) {
  const by = y + Math.sin(t * 2 + x) * 4;
  ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, by + s * 0.6); ctx.quadraticCurveTo(x + 6, by + s * 1.2, x, by + s * 1.9); ctx.stroke();
  const g = ctx.createRadialGradient(x - s * 0.18, by - s * 0.2, s * 0.05, x, by, s * 0.6); g.addColorStop(0, tint(color, 0.5)); g.addColorStop(0.5, color); g.addColorStop(1, tint(color, -0.3));
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, by, s * 0.45, s * 0.56, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = tint(color, -0.3); ctx.beginPath(); ctx.moveTo(x - 3, by + s * 0.58); ctx.lineTo(x + 3, by + s * 0.58); ctx.lineTo(x, by + s * 0.5); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.ellipse(x - s * 0.16, by - s * 0.22, s * 0.08, s * 0.14, -0.5, 0, TAU); ctx.fill();
}
/** A two-tier birthday cake with candles; `burn` 0..1 is how far the candles are down; flames flicker with t. */
export function cake(ctx, x, y, s, { burn = 0, t = 0, candles = 6, lit = true } = {}) {
  softShadow(ctx, x, y + 2, s * 0.65, s * 0.14, 0.35);
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#f4f1ea'; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.62, s * 0.14, 0, 0, TAU); ctx.fill(); ln(ctx, 1.2); ctx.stroke(); // plate
  const tier = (w, h, y0, c1, c2) => {
    const g = ctx.createLinearGradient(-w, 0, w, 0); g.addColorStop(0, c1); g.addColorStop(0.5, tint(c1, 0.2)); g.addColorStop(1, c2);
    ctx.fillStyle = g; ctx.fillRect(-w, y0 - h, w * 2, h); ctx.beginPath(); ctx.ellipse(0, y0, w, w * 0.22, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#fff6fb'; ctx.beginPath(); ctx.ellipse(0, y0 - h, w, w * 0.22, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff6fb'; for (let i = -4; i <= 4; i++) { ctx.beginPath(); ctx.ellipse((i / 4.6) * w, y0 - h + w * 0.12, w * 0.07, w * 0.12, 0, 0, TAU); ctx.fill(); } // frosting drips
    ln(ctx, 1.2); ctx.beginPath(); ctx.moveTo(-w, y0 - h); ctx.lineTo(-w, y0); ctx.moveTo(w, y0 - h); ctx.lineTo(w, y0); ctx.stroke();
  };
  tier(s * 0.5, s * 0.3, -s * 0.02, '#f49ac1', '#c45b8a');
  tier(s * 0.34, s * 0.24, -s * 0.32, '#8fd1e8', '#4e97b4');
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
  ctx.fillStyle = '#3b2414'; roundRect(ctx, -s * 0.05, -s * 1.15, s * 0.1, s * 0.85, s * 0.03); ctx.fill(); // neck
  ctx.fillStyle = '#2a1a10'; roundRect(ctx, -s * 0.08, -s * 1.32, s * 0.16, s * 0.2, s * 0.04); ctx.fill(); // head
  ctx.strokeStyle = '#d8c9a8'; ctx.lineWidth = 1; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(-s * 0.035 + i * s * 0.014, -s * 1.12); ctx.lineTo(-s * 0.035 + i * s * 0.014 + Math.sin(strum * 30 + i) * strum * 2, s * 0.25); ctx.stroke(); }
  const g = ctx.createRadialGradient(-s * 0.1, -s * 0.05, s * 0.05, 0, 0, s * 0.5); g.addColorStop(0, '#f6c477'); g.addColorStop(0.7, '#d88a3a'); g.addColorStop(1, '#8c4a1a');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, -s * 0.2, s * 0.26, s * 0.24, 0, 0, TAU); ctx.ellipse(0, s * 0.12, s * 0.34, s * 0.3, 0, 0, TAU); ctx.fill(); ln(ctx, 1.6); ctx.stroke();
  ctx.fillStyle = '#2a1a10'; ctx.beginPath(); ctx.arc(0, -s * 0.12, s * 0.09, 0, TAU); ctx.fill();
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
  ctx.fillStyle = '#7a3b2a'; roundRect(ctx, -9 * u, -12 * u, 7 * u, 12 * u, 2 * u); ctx.fill(); roundRect(ctx, 2 * u, -12 * u, 7 * u, 12 * u, 2 * u); ctx.fill();
  ctx.fillStyle = '#f2b84b'; ctx.fillRect(-9 * u, -10 * u, 7 * u, 1.4 * u); ctx.fillRect(2 * u, -10 * u, 7 * u, 1.4 * u);
  // dress: a swishy skirt with a ruffle, a fitted top
  const sw = Math.sin(t * 3) * 2 * u + sway * 4 * u;
  const dg = ctx.createLinearGradient(-20 * u, 0, 20 * u, 0); dg.addColorStop(0, '#5fb3c9'); dg.addColorStop(0.5, '#3f93ad'); dg.addColorStop(1, '#2a6d84');
  ctx.fillStyle = dg; ctx.beginPath(); ctx.moveTo(-9 * u, -52 * u); ctx.lineTo(9 * u, -52 * u); ctx.quadraticCurveTo(14 * u, -30 * u, 21 * u + sw, -12 * u); ctx.lineTo(-21 * u + sw, -12 * u); ctx.quadraticCurveTo(-14 * u, -30 * u, -9 * u, -52 * u); ctx.fill(); ln(ctx, 1.3 * u); ctx.stroke();
  ctx.fillStyle = '#fff4dc'; for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(-18 * u + sw + i * 6 * u, -12 * u, 3.2 * u, 0, Math.PI); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(-12 * u + (i % 3) * 10 * u + sw * 0.5, -44 * u + Math.floor(i / 3) * 10 * u, 1.3 * u, 0, TAU); ctx.fill(); } // polka dots
  const tg = ctx.createLinearGradient(-10 * u, 0, 10 * u, 0); tg.addColorStop(0, '#4aa3bc'); tg.addColorStop(1, '#2a6d84');
  ctx.fillStyle = tg; roundRect(ctx, -10 * u, -70 * u, 20 * u, 22 * u, 6 * u); ctx.fill(); ln(ctx, 1.3 * u); ctx.stroke();
  // arms
  ctx.fillStyle = '#f1c39c';
  const wave = mood === 'smile' || mood === 'swoon' ? Math.sin(t * 5) * 0.2 : 0;
  ctx.save(); ctx.translate(-9 * u, -66 * u); ctx.rotate(0.25 + wave); roundRect(ctx, -3 * u, 0, 6 * u, 24 * u, 3 * u); ctx.fill(); ctx.restore();
  ctx.save(); ctx.translate(9 * u, -66 * u); ctx.rotate(mood === 'swoon' ? -2.4 : mood === 'bored' ? -0.9 : -0.25); roundRect(ctx, -3 * u, 0, 6 * u, 24 * u, 3 * u); ctx.fill(); ctx.restore();
  // head: face, long auburn hair, a white hat
  ctx.save(); ctx.translate(0, -80 * u); ctx.rotate(look * 0.12);
  ctx.fillStyle = '#8a3a1e'; ctx.beginPath(); ctx.moveTo(-11 * u, -6 * u); ctx.quadraticCurveTo(-15 * u, 18 * u, -9 * u, 26 * u); ctx.lineTo(9 * u, 26 * u); ctx.quadraticCurveTo(15 * u, 18 * u, 11 * u, -6 * u); ctx.fill(); // hair behind
  ctx.fillStyle = '#f5cba6'; ctx.beginPath(); ctx.ellipse(0, 2 * u, 9.5 * u, 11 * u, 0, 0, TAU); ctx.fill(); ln(ctx, 1.1 * u); ctx.stroke();
  ctx.fillStyle = '#a4472a'; ctx.beginPath(); ctx.moveTo(-10 * u, -4 * u); ctx.quadraticCurveTo(0, 4 * u, 10 * u, -4 * u); ctx.quadraticCurveTo(6 * u, -12 * u, 0, -12 * u); ctx.quadraticCurveTo(-6 * u, -12 * u, -10 * u, -4 * u); ctx.fill(); // fringe
  // eyes and mouth by mood
  const ex = look * 2 * u;
  if (mood === 'swoon') { ctx.fillStyle = PAL.red; heart(ctx, -3.6 * u + ex, 2 * u, 4.4 * u); ctx.fill(); heart(ctx, 3.6 * u + ex, 2 * u, 4.4 * u); ctx.fill(); }
  else if (mood === 'bored' || mood === 'leaving') { ln(ctx, 1.2 * u); ctx.beginPath(); ctx.moveTo(-5.5 * u + ex, 2 * u); ctx.lineTo(-1.8 * u + ex, 2 * u); ctx.moveTo(1.8 * u + ex, 2 * u); ctx.lineTo(5.5 * u + ex, 2 * u); ctx.stroke(); }
  else { ctx.fillStyle = '#2a1a10'; ctx.beginPath(); ctx.ellipse(-3.6 * u + ex, 2 * u, 1.3 * u, 1.8 * u, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(3.6 * u + ex, 2 * u, 1.3 * u, 1.8 * u, 0, 0, TAU); ctx.fill(); }
  ctx.fillStyle = 'rgba(232,110,110,.35)'; ctx.beginPath(); ctx.arc(-6 * u, 6 * u, 2 * u, 0, TAU); ctx.arc(6 * u, 6 * u, 2 * u, 0, TAU); ctx.fill();
  ln(ctx, 1.1 * u); ctx.beginPath();
  if (mood === 'smile' || mood === 'swoon') ctx.arc(0, 6.5 * u, 3 * u, 0.15, Math.PI - 0.15); else if (mood === 'bored') { ctx.moveTo(-2.5 * u, 8 * u); ctx.lineTo(2.5 * u, 8.5 * u); } else ctx.arc(0, 7 * u, 2 * u, 0.3, Math.PI - 0.3);
  ctx.stroke();
  // hat
  ctx.fillStyle = '#f5efe2'; ctx.beginPath(); ctx.ellipse(0, -9 * u, 17 * u, 3.6 * u, 0, 0, TAU); ctx.fill(); ln(ctx, 1.1 * u); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-9 * u, -9 * u); ctx.quadraticCurveTo(-10 * u, -20 * u, -5 * u, -21 * u); ctx.quadraticCurveTo(0, -18 * u, 5 * u, -21 * u); ctx.quadraticCurveTo(10 * u, -20 * u, 9 * u, -9 * u); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#d8597a'; ctx.fillRect(-9 * u, -12 * u, 18 * u, 2.4 * u);
  ctx.restore();
  ctx.restore();
}

// ------------------------------------------------------------------ Connor the juggernaut
/** Connor as a giant: shoulder pads, a #1 KEETCH jersey, tree-trunk arms, his own head (hat on) on top. (x, y) = feet. */
export function juggernaut(ctx, head, x, y, s, { t = 0, flinch = 0, charge = 0, face = -1, hp = 1 } = {}) {
  softShadow(ctx, x, y, s * 0.34, s * 0.07, 0.45);
  ctx.save(); ctx.translate(x, y); ctx.scale(face < 0 ? -1 : 1, 1); const u = s / 100;
  ctx.rotate(-flinch * 0.18 + charge * 0.12);
  const stomp = Math.sin(t * (charge ? 16 : 5));
  // legs
  ctx.fillStyle = '#2a2f3a'; roundRect(ctx, -22 * u, -40 * u + stomp * 2 * u, 18 * u, 40 * u, 7 * u); ctx.fill(); roundRect(ctx, 4 * u, -40 * u - stomp * 2 * u, 18 * u, 40 * u, 7 * u); ctx.fill();
  ctx.fillStyle = '#161a22'; roundRect(ctx, -25 * u, -6 * u + stomp * 2 * u, 24 * u, 8 * u, 3 * u); ctx.fill(); roundRect(ctx, 2 * u, -6 * u - stomp * 2 * u, 24 * u, 8 * u, 3 * u); ctx.fill();
  // torso: a huge jersey
  const jg = ctx.createLinearGradient(-36 * u, 0, 36 * u, 0); jg.addColorStop(0, '#8e5bb0'); jg.addColorStop(0.5, '#6d3f8f'); jg.addColorStop(1, '#45255e');
  ctx.fillStyle = jg; ctx.beginPath(); ctx.moveTo(-30 * u, -38 * u); ctx.lineTo(30 * u, -38 * u); ctx.lineTo(40 * u, -86 * u); ctx.lineTo(-40 * u, -86 * u); ctx.closePath(); ctx.fill(); ln(ctx, 2 * u); ctx.stroke();
  ctx.fillStyle = '#f2b84b'; ctx.fillRect(-30 * u, -46 * u, 60 * u, 4 * u);
  ctx.font = `${Math.round(22 * u)}px Anton, Impact, sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff4dc'; ctx.fillText('1', 0, -52 * u);
  ctx.font = `${Math.round(7 * u)}px Anton, Impact, sans-serif`; ctx.fillText('KEETCH', 0, -76 * u);
  // shoulder pads
  for (const sx of [-1, 1]) { const pg = ctx.createRadialGradient(sx * 36 * u, -90 * u, 2, sx * 36 * u, -88 * u, 18 * u); pg.addColorStop(0, '#b98ad6'); pg.addColorStop(1, '#4b2866'); ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(sx * 34 * u, -88 * u, 18 * u, 11 * u, sx * 0.2, 0, TAU); ctx.fill(); ln(ctx, 1.8 * u); ctx.stroke(); }
  // arms
  for (const sx of [-1, 1]) {
    ctx.save(); ctx.translate(sx * 44 * u, -84 * u); ctx.rotate(sx * (0.25 + (charge ? 0.9 : Math.sin(t * 3) * 0.08)) - flinch * sx * 0.4);
    const ag = ctx.createLinearGradient(-9 * u, 0, 9 * u, 0); ag.addColorStop(0, '#f0b98e'); ag.addColorStop(1, '#c98a62');
    ctx.fillStyle = ag; roundRect(ctx, -9 * u, 0, 18 * u, 44 * u, 9 * u); ctx.fill(); ln(ctx, 1.6 * u); ctx.stroke();
    ctx.fillStyle = '#f0b98e'; ctx.beginPath(); ctx.arc(0, 46 * u, 10 * u, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // head
  const hw = 46 * u; if (head) ctx.drawImage(head, -hw / 2, -92 * u - hw * 1.05, hw, hw * 1.15);
  // steam when he's charging
  if (charge) { ctx.fillStyle = 'rgba(255,255,255,.6)'; for (let i = 0; i < 3; i++) { const k = (t * 3 + i / 3) % 1; ctx.beginPath(); ctx.arc((14 + k * 16) * u, -120 * u - k * 14 * u, (3 + k * 5) * u, 0, TAU); ctx.fill(); } }
  ctx.restore();
}

// ------------------------------------------------------------------ the pink Vespa with a sidecar, from behind
/** Rider and sidecar buddy on a pink Vespa, seen from behind. (x, y) = road contact; s = width; lean −1..1; drift. */
export function vespa(ctx, me, buddy, x, y, s, { lean = 0, drift = 0, t = 0, brake = false } = {}) {
  ctx.save(); ctx.translate(x, y); const u = s / 100;
  softShadow(ctx, 8 * u, 0, 62 * u, 9 * u, 0.5);
  ctx.rotate(lean * 0.12 + drift * 0.08);
  const pink = '#f48fb8', pinkD = '#c75a8b', pinkL = '#ffc4dc', chrome = (y0, y1) => { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#b9c0c9'); g.addColorStop(1, '#6d7480'); return g; };
  // sidecar (to the right): a tub with a wheel and a chrome rail
  ctx.fillStyle = '#1b1b1f'; roundRect(ctx, 50 * u, -18 * u, 12 * u, 18 * u, 4 * u); ctx.fill();
  const sg = ctx.createLinearGradient(30 * u, 0, 86 * u, 0); sg.addColorStop(0, pinkL); sg.addColorStop(0.45, pink); sg.addColorStop(1, pinkD);
  ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(30 * u, -12 * u); ctx.quadraticCurveTo(30 * u, -46 * u, 58 * u, -48 * u); ctx.quadraticCurveTo(88 * u, -46 * u, 86 * u, -14 * u); ctx.quadraticCurveTo(58 * u, -4 * u, 30 * u, -12 * u); ctx.fill(); ln(ctx, 1.6 * u); ctx.stroke();
  ctx.strokeStyle = chrome(-50 * u, -40 * u); ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(32 * u, -40 * u); ctx.quadraticCurveTo(58 * u, -54 * u, 84 * u, -40 * u); ctx.stroke();
  if (buddy) { const hw = 34 * u; ctx.drawImage(buddy, 58 * u - hw / 2, -50 * u - hw * 1.05, hw, hw * 1.15); }
  // rear wheel and mudguard
  ctx.fillStyle = '#141418'; roundRect(ctx, -8 * u, -22 * u, 16 * u, 24 * u, 6 * u); ctx.fill();
  // body: the round Vespa rear cowl
  const bg = ctx.createRadialGradient(-6 * u, -40 * u, 2 * u, 0, -30 * u, 34 * u); bg.addColorStop(0, pinkL); bg.addColorStop(0.5, pink); bg.addColorStop(1, pinkD);
  ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(-26 * u, -16 * u); ctx.quadraticCurveTo(-30 * u, -52 * u, 0, -56 * u); ctx.quadraticCurveTo(30 * u, -52 * u, 26 * u, -16 * u); ctx.quadraticCurveTo(0, -8 * u, -26 * u, -16 * u); ctx.fill(); ln(ctx, 1.8 * u); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.ellipse(-12 * u, -42 * u, 6 * u, 10 * u, 0.4, 0, TAU); ctx.fill();
  // tail light and plate
  const tl = brake ? '#ff3b3b' : '#c62828';
  if (brake || drift) { const gl = ctx.createRadialGradient(0, -24 * u, 0, 0, -24 * u, 26 * u); gl.addColorStop(0, 'rgba(255,60,60,.7)'); gl.addColorStop(1, 'rgba(255,60,60,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, -24 * u, 26 * u, 0, TAU); ctx.fill(); }
  ctx.fillStyle = tl; roundRect(ctx, -8 * u, -28 * u, 16 * u, 7 * u, 3 * u); ctx.fill();
  ctx.fillStyle = '#fff4dc'; roundRect(ctx, -10 * u, -19 * u, 20 * u, 8 * u, 1.5 * u); ctx.fill(); ctx.fillStyle = '#1d130c'; ctx.font = `700 ${Math.round(5 * u)}px 'JetBrains Mono', monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('AKAGI', 0, -15 * u); ctx.textBaseline = 'alphabetic';
  // rider: back, arms out to the bars, head
  const rg = ctx.createLinearGradient(-16 * u, 0, 16 * u, 0); rg.addColorStop(0, tint(me.color, 0.2)); rg.addColorStop(1, tint(me.color, -0.3));
  ctx.fillStyle = rg; roundRect(ctx, -16 * u, -88 * u, 32 * u, 36 * u, 12 * u); ctx.fill(); ln(ctx, 1.6 * u); ctx.stroke();
  ctx.fillStyle = tint(me.color, -0.15); for (const sx of [-1, 1]) { ctx.save(); ctx.translate(sx * 14 * u, -82 * u); ctx.rotate(sx * -0.9); roundRect(ctx, -4 * u, 0, 8 * u, 24 * u, 4 * u); ctx.fill(); ctx.restore(); }
  ctx.strokeStyle = chrome(-70 * u, -64 * u); ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(-30 * u, -66 * u); ctx.lineTo(30 * u, -66 * u); ctx.stroke(); // handlebar
  for (const sx of [-1, 1]) { ctx.fillStyle = '#e9e2d0'; ctx.beginPath(); ctx.ellipse(sx * 34 * u, -70 * u, 5 * u, 3.5 * u, 0, 0, TAU); ctx.fill(); ln(ctx, 1 * u); ctx.stroke(); } // mirrors
  if (me.head) { const hw = 40 * u; ctx.drawImage(me.head, -hw / 2, -86 * u - hw * 1.08, hw, hw * 1.15); }
  ctx.restore();
}
