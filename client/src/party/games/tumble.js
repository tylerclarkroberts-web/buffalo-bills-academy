// Cactus Hop: run east. Tap to hop, hold for a higher one. Cacti, rattlesnakes, cow skulls and tumbleweeds that bounce
// back at you. One bump ends the run. Score: distance (a point every 10 cm or so), faster the longer you last.
import { paintBg } from '../p5/art.js';
import { PAL, TAU, rng, cowpoke, cactus, sfx, buzz, desert } from '../kit.js';

const SECS = 45, GRAV = 2600, JUMP = 780, HOLD = 1500;

export function create({ w, h, seed, me, juice: J }) {
  const r = rng(seed);
  const ground = h * 0.74, px = w * 0.24;
  // obstacles laid out by distance
  const obs = []; let d = 700;
  while (d < 40000) { const roll = r(); const kind = roll < 0.42 ? 'cactus' : roll < 0.64 ? 'snake' : roll < 0.82 ? 'skull' : 'weed'; const size = kind === 'cactus' ? 46 + r() * 34 : kind === 'weed' ? 34 : 26; obs.push({ d, kind, size, ph: r() * TAU }); if (r() < 0.18 && kind !== 'weed') obs.push({ d: d + 60 + r() * 40, kind: 'skull', size: 24, ph: 0 }); d += 360 + r() * 380 - Math.min(160, d / 200); }
  const g = { score: 0, over: false, time: SECS, label: 'points', t: 0, dist: 0, speed: 330, y: 0, vy: 0, holding: false, holdT: 0, dead: false, deadT: 0, legs: 0 };
  g.update = (dt) => {
    g.t += dt; g.time = Math.max(0, SECS - g.t);
    if (g.dead) { g.deadT += dt; if (g.deadT > 0.9) g.over = true; return; }
    if (g.time <= 0) { g.over = true; return; }
    g.speed = 330 + g.t * 9; g.dist += g.speed * dt; g.legs += g.speed * dt * 0.035;
    if (g.y < 0 || g.vy !== 0) { const lift = g.holding && g.holdT < 0.22 && g.vy < 0 ? HOLD : 0; g.holdT += dt; g.vy += (GRAV - lift) * dt; g.y += g.vy * dt; if (g.y >= 0) { g.y = 0; g.vy = 0; J.dust(px, ground, 5); } }
    g.score = Math.floor(g.dist / 10);
    for (const o of obs) {
      const ox = px + (o.d - g.dist) - (o.kind === 'weed' ? (g.t * 140) % 99999 * 0 : 0);
      if (ox < px - 60 || ox > px + 60) continue;
      const oy = o.kind === 'weed' ? -Math.abs(Math.sin(g.dist / 90 + o.ph)) * 60 : 0, ow = o.kind === 'snake' ? o.size * 1.6 : o.size * 0.55, oh = o.kind === 'cactus' ? o.size : o.kind === 'weed' ? o.size * 0.8 : o.size * 0.55;
      const feet = g.y, hit = Math.abs(ox - px) < ow / 2 + 10 && feet > oy - oh + 6 && feet - 60 < oy;
      if (hit) { g.dead = true; sfx.thud(); sfx.lose(); buzz([60, 40, 80]); J.shake(14, 0.35); J.burst(px, ground + g.y - 40, { n: 20, colors: ['#e9c58c', '#c8553a', PAL.cream], speed: 260 }); J.pop(px + 40, ground - 120, 'OOF', { c: PAL.clay, size: 34 }); break; }
    }
    if (Math.floor(g.dist / 1000) > Math.floor((g.dist - g.speed * dt) / 1000)) { sfx.tick(); J.pop(w * 0.7, h * 0.3, `${Math.floor(g.dist / 1000) * 100}`, { c: PAL.cream, size: 22 }); }
  };
  const jump = () => { if (g.dead || g.y < -1) return; g.vy = -JUMP; g.y = -0.5; g.holdT = 0; sfx.jump(); buzz(6); };
  g.down = () => { g.holding = true; jump(); };
  g.up = () => { g.holding = false; };
  g.key = (k, down) => { if (k === ' ') { g.holding = down; if (down) jump(); } }; // Space only: ArrowUp no longer hops
  g.draw = (ctx) => {
    if (!paintBg(ctx, 'tumble', w, h, { dim: 0.08 })) desert(ctx, w, h, { horizon: 0.62, seed: 31, kind: 'mesa', sunX: 0.3 });
    // parallax mesas strip
    ctx.fillStyle = 'rgba(11,11,13,.55)'; const off = (g.dist * 0.15) % (w * 0.6);
    for (let i = -1; i < 3; i++) { const x = i * w * 0.6 - off; ctx.beginPath(); ctx.moveTo(x, h * 0.62); ctx.lineTo(x + w * 0.08, h * 0.55); ctx.lineTo(x + w * 0.3, h * 0.55); ctx.lineTo(x + w * 0.38, h * 0.62); ctx.fill(); }
    // ground band with pebbles moving
    ctx.fillStyle = PAL.ink; ctx.fillRect(0, ground, w, h - ground);
    ctx.fillStyle = PAL.red; ctx.fillRect(0, ground, w, 4); ctx.fillStyle = PAL.cream; ctx.fillRect(0, ground + 4, w, 1.5);
    const po = g.dist % 80; ctx.fillStyle = 'rgba(255,255,255,.35)'; for (let x = -po; x < w; x += 80) { ctx.beginPath(); ctx.moveTo(x, ground + 14); ctx.lineTo(x + 26, ground + 14); ctx.lineTo(x + 20, ground + 17); ctx.lineTo(x - 6, ground + 17); ctx.fill(); ctx.fillRect(x + 37, ground + 34, 14, 2); }
    // obstacles
    for (const o of obs) {
      const ox = px + (o.d - g.dist); if (ox < -80 || ox > w + 80) continue;
      if (o.kind === 'cactus') { ctx.save(); ctx.strokeStyle = PAL.cream; ctx.lineWidth = 0; ctx.restore(); cactus(ctx, ox, ground, o.size); ctx.fillStyle = PAL.cream; ctx.fillRect(ox - o.size * 0.02, ground - o.size * 0.95, o.size * 0.04, o.size * 0.9); }
      else if (o.kind === 'snake') { ctx.strokeStyle = PAL.cream; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.beginPath(); for (let i = 0; i <= 10; i++) { const sx = ox - o.size * 0.8 + i * o.size * 0.16, sy = ground - 5 - Math.sin(i * 0.9 + g.t * 8) * 4; i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); } ctx.stroke(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.beginPath(); for (let i = 0; i <= 10; i++) { const sx = ox - o.size * 0.8 + i * o.size * 0.16, sy = ground - 5 - Math.sin(i * 0.9 + g.t * 8) * 4; i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); } ctx.stroke(); ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.arc(ox + o.size * 0.85, ground - 8, 7, 0, TAU); ctx.fill(); ctx.fillStyle = PAL.red; ctx.beginPath(); ctx.arc(ox + o.size * 0.88, ground - 10, 2, 0, TAU); ctx.fill(); ctx.strokeStyle = PAL.red; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ox + o.size * 0.9, ground - 8); ctx.lineTo(ox + o.size * 0.9 + 9 + Math.sin(g.t * 20) * 2, ground - 8); ctx.stroke(); ctx.lineCap = 'butt'; }
      else if (o.kind === 'skull') { ctx.fillStyle = PAL.cream; ctx.beginPath(); ctx.ellipse(ox, ground - 10, 12, 10, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = PAL.cream; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(ox - 10, ground - 16); ctx.quadraticCurveTo(ox - 22, ground - 26, ox - 20, ground - 32); ctx.moveTo(ox + 10, ground - 16); ctx.quadraticCurveTo(ox + 22, ground - 26, ox + 20, ground - 32); ctx.stroke(); ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.arc(ox - 4, ground - 12, 2.5, 0, TAU); ctx.arc(ox + 4, ground - 12, 2.5, 0, TAU); ctx.fill(); }
      else { const oy = ground - 16 - Math.abs(Math.sin(g.dist / 90 + o.ph)) * 60; ctx.save(); ctx.translate(ox, oy); ctx.rotate(-g.dist / 30); ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.fill(); ctx.strokeStyle = PAL.cream; ctx.lineWidth = 2; for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(0, 0, 8 + i * 1.6, i, i + 4); ctx.stroke(); } ctx.restore(); }
    }
    // you
    const air = g.y < -1;
    ctx.fillStyle = 'rgba(229,22,29,.5)'; ctx.beginPath(); ctx.ellipse(px, ground + 2, 22 * (1 + g.y / 400), 5, 0, 0, TAU); ctx.fill();
    cowpoke(ctx, me.head, px, ground + g.y, h * 0.17, me.color, { legs: air ? 1.1 : g.legs, arm: air ? 2.4 : 0.9 + Math.sin(g.legs) * 0.4, lean: g.dead ? -1.2 * Math.min(1, g.deadT * 4) : 0.08 });
  };
  return g;
}
