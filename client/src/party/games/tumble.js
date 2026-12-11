// Cactus Hop: run east. Tap to hop, hold for a higher one. Cacti, rattlesnakes, cow skulls and tumbleweeds that bounce
// back at you. One bump ends the run. Score: distance (a point every 10 cm or so), faster the longer you last.
import { paintBg } from '../p5/art.js';
import { PAL, TAU, rng, cowpoke, sfx, buzz, desert } from '../kit.js';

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
  g.key = (k, down) => { if (k === ' ' || k === 'ArrowUp') { g.holding = down; if (down) jump(); } };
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
      if (o.kind === 'cactus') {
        ctx.save(); ctx.translate(ox, ground); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        const s = o.size;
        ctx.beginPath(); ctx.moveTo(0, -s * 0.1); ctx.lineTo(0, -s * 0.9);
        ctx.moveTo(-s * 0.28, -s * 0.57); ctx.lineTo(-s * 0.28, -s * 0.34); ctx.lineTo(0, -s * 0.34);
        ctx.moveTo(0, -s * 0.49); ctx.lineTo(s * 0.29, -s * 0.49); ctx.lineTo(s * 0.29, -s * 0.73);
        ctx.strokeStyle = '#24242c'; ctx.lineWidth = s * 0.24; ctx.stroke();
        ctx.strokeStyle = '#317050'; ctx.lineWidth = s * 0.17; ctx.stroke();
        ctx.strokeStyle = '#bccf76'; ctx.lineWidth = s * 0.048; ctx.stroke();
        ctx.restore();
      } else if (o.kind === 'snake') {
        ctx.save(); ctx.lineCap = 'round'; ctx.beginPath();
        for (let i = 0; i <= 10; i++) {
          const sx = ox - o.size * 0.8 + i * o.size * 0.16, sy = ground - 5 - Math.sin(i * 0.9 + g.t * 8) * 4;
          i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
        }
        ctx.strokeStyle = '#2b1625'; ctx.lineWidth = 12; ctx.stroke();
        ctx.strokeStyle = '#aa583a'; ctx.lineWidth = 8; ctx.stroke();
        ctx.strokeStyle = '#f8c37a'; ctx.lineWidth = 2.5; ctx.setLineDash([4, 5]); ctx.stroke(); ctx.setLineDash([]);
        const head = ox + o.size * 0.85;
        ctx.fillStyle = '#c87745'; ctx.strokeStyle = '#2b1625'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(head, ground - 8, 7, 5.5, 0.12, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff0a5'; ctx.fillRect(head + 1, ground - 11, 2.5, 2.5);
        ctx.strokeStyle = '#db4c58'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(head + 6, ground - 8); ctx.lineTo(head + 10 + Math.sin(g.t * 20) * 2, ground - 8); ctx.stroke();
        ctx.restore();
      } else if (o.kind === 'skull') {
        ctx.beginPath(); ctx.moveTo(ox - 9, ground - 14); ctx.quadraticCurveTo(ox - 23, ground - 19, ox - 20, ground - 32);
        ctx.quadraticCurveTo(ox - 14, ground - 23, ox - 7, ground - 21); ctx.lineTo(ox + 7, ground - 21);
        ctx.quadraticCurveTo(ox + 14, ground - 23, ox + 20, ground - 32); ctx.quadraticCurveTo(ox + 23, ground - 19, ox + 9, ground - 14);
        ctx.lineTo(ox + 6, ground - 2); ctx.lineTo(ox - 6, ground - 2); ctx.closePath();
        ctx.fillStyle = '#f7dcac'; ctx.strokeStyle = '#392130'; ctx.lineWidth = 2.5; ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#bc8d6f'; ctx.beginPath(); ctx.moveTo(ox + 6, ground - 19); ctx.lineTo(ox + 9, ground - 14);
        ctx.lineTo(ox + 6, ground - 3); ctx.lineTo(ox + 3, ground - 3); ctx.fill();
        ctx.fillStyle = '#392130'; ctx.beginPath(); ctx.ellipse(ox - 4, ground - 13, 2.5, 3.1, 0.3, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(ox + 4, ground - 13, 2.5, 3.1, -0.3, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.moveTo(ox, ground - 9); ctx.lineTo(ox + 2, ground - 6); ctx.lineTo(ox - 2, ground - 6); ctx.fill();
      } else {
        const oy = ground - 16 - Math.abs(Math.sin(g.dist / 90 + o.ph)) * 60;
        ctx.save(); ctx.translate(ox, oy); ctx.rotate(-g.dist / 30);
        ctx.fillStyle = '#74432a'; ctx.strokeStyle = '#382032'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, 18, 0, TAU); ctx.fill(); ctx.stroke();
        for (let i = 0; i < 7; i++) {
          ctx.strokeStyle = i % 2 ? '#edb970' : '#b47b48'; ctx.lineWidth = i % 2 ? 1.5 : 2;
          ctx.beginPath(); ctx.ellipse(0, 0, 9 + i * 1.4, 6 + i * 1.6, i, i, i + 4); ctx.stroke();
        }
        ctx.restore();
      }
    }
    // you
    const air = g.y < -1;
    ctx.fillStyle = 'rgba(229,22,29,.5)'; ctx.beginPath(); ctx.ellipse(px, ground + 2, 22 * (1 + g.y / 400), 5, 0, 0, TAU); ctx.fill();
    cowpoke(ctx, me.head, px, ground + g.y, h * 0.17, me.color, { legs: air ? 1.1 : g.legs, arm: air ? 2.4 : 0.9 + Math.sin(g.legs) * 0.4, lean: g.dead ? -1.2 * Math.min(1, g.deadT * 4) : 0.08 });
  };
  return g;
}
