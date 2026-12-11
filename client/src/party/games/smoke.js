// Smoke Signals: four campfires on the mesa at dusk. Calhoun's fires puff a sequence; tap the fires back in the same
// order. Every round adds one puff and plays a touch faster. One wrong fire and the smoke says it all.
// Score: 10 a correct tap, plus 40 × length for every sequence you finish.
import { paintBg } from '../p5/art.js';
import { PAL, TAU, rng, sfx, buzz, desert } from '../kit.js';
import { halftone, shout } from '../p5/style.js';
import { calhoun } from '../p5/calhoun.js';

const SECS = 60;
const FIRES = [{ c: '#e5161d', name: 'red' }, { c: '#22a6ff', name: 'blue' }, { c: '#ffd21f', name: 'gold' }, { c: '#36e08a', name: 'green' }];

export function create({ w, h, seed, juice: J }) {
  const r = rng(seed);
  const seq = Array.from({ length: 40 }, () => Math.floor(r() * 4));
  const g = { score: 0, over: false, time: SECS, label: 'points', t: 0, len: 2, phase: 'show', showI: 0, showT: -0.6, input: 0, lit: [0, 0, 0, 0], clouds: [], wrong: null, progress: 'Watch' };
  const cx = w / 2, cy = h * 0.6, gap = Math.min(w * 0.24, h * 0.14);
  const pos = [[cx - gap, cy - gap * 0.75], [cx + gap, cy - gap * 0.75], [cx - gap, cy + gap * 0.95], [cx + gap, cy + gap * 0.95]];
  const R = Math.min(w * 0.17, h * 0.085);
  const puff = (k) => { g.lit[k] = 1; sfx.puff(k); g.clouds.push({ k, x: pos[k][0], y: pos[k][1] - R * 0.6, t: 0 }); };
  const beat = () => Math.max(0.28, 0.62 - g.len * 0.03);
  g.update = (dt) => {
    g.t += dt; g.time = Math.max(0, SECS - g.t);
    if (g.time <= 0 && !g.over) { g.over = true; return; }
    g.lit = g.lit.map((v) => Math.max(0, v - dt * 3));
    for (const c of g.clouds) { c.t += dt; c.y -= 70 * dt; c.x += Math.sin(c.t * 3 + c.k) * 12 * dt; }
    g.clouds = g.clouds.filter((c) => c.t < 1.8);
    if (g.phase === 'show') {
      g.showT += dt;
      if (g.showT >= beat()) { g.showT = 0; if (g.showI < g.len) { puff(seq[g.showI]); g.showI += 1; } else { g.phase = 'input'; g.input = 0; g.progress = 'Your turn'; } }
    } else if (g.phase === 'next') { g.showT += dt; if (g.showT > 0.7) { g.phase = 'show'; g.showI = 0; g.showT = 0; g.progress = 'Watch'; } }
    else if (g.phase === 'wrong') { g.showT += dt; if (g.showT > 1.4) g.over = true; }
  };
  g.down = (x, y) => {
    if (g.phase !== 'input') return;
    const k = pos.findIndex(([px, py]) => Math.hypot(x - px, y - py) < R * 1.25); if (k < 0) return;
    if (seq[g.input] === k) {
      puff(k); buzz(8); g.score += 10; g.input += 1;
      if (g.input >= g.len) { const bonus = 40 * g.len; g.score += bonus; J.pop(cx, h * 0.3, `${g.len} IN A ROW  +${bonus}`, { c: PAL.gold, size: 24 }); sfx.coin(); g.len += 1; g.phase = 'next'; g.showT = 0; g.progress = `Round ${g.len - 1} done`; }
    } else { g.phase = 'wrong'; g.wrong = k; g.showT = 0; sfx.bad(); buzz([60, 40, 60]); J.shake(8); J.pop(pos[k][0], pos[k][1] - R, 'WRONG FIRE', { c: PAL.clay, size: 26 }); g.progress = 'Smoked'; }
  };
  g.draw = (ctx) => {
    if (!paintBg(ctx, 'smoke', w, h, { fy: 0.2, dim: 0.1 })) {
      desert(ctx, w, h, { horizon: 0.38, seed: 5, night: true, sunX: 0.2 });
      ctx.fillStyle = 'rgba(255,255,255,.85)'; const st = rng(5); for (let i = 0; i < 40; i++) { const sx = st() * w, sy = st() * h * 0.34, z = 1 + st() * 2; ctx.fillRect(sx - z, sy - 0.5, z * 2, 1); ctx.fillRect(sx - 0.5, sy - z, 1, z * 2); }
    }
    // the mesa top
    ctx.fillStyle = 'rgba(19,12,29,.76)';
    ctx.strokeStyle = '#9f5a4a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, h * 0.4); ctx.lineTo(w * 0.15, h * 0.36); ctx.lineTo(w * 0.85, h * 0.36);
    ctx.lineTo(w, h * 0.4); ctx.stroke(); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.fill();
    halftone(ctx, 0, h * 0.4, w, h * 0.6, { color: '#a74c4c', gap: 9, max: 0.2, min: 2.2, dir: 'down', alpha: 0.28 });
    // Calhoun on his rock, keeping time
    calhoun(ctx, cx, h * 0.37, h * 0.14, 'smoke', { t: g.t || 0 });
    // fires
    pos.forEach(([x, y], k) => {
      const f = FIRES[k], lit = g.lit[k], wrong = g.phase === 'wrong' && g.wrong === k;
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y + R * 0.55, R * 1.05, R * 0.3, 0, 0, TAU); ctx.fill();
      if (lit) { const gl = ctx.createRadialGradient(x, y, 0, x, y, R * 2.2); gl.addColorStop(0, f.c + 'aa'); gl.addColorStop(1, f.c + '00'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, R * 2.2, 0, TAU); ctx.fill(); }
      // ring of stones
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU, px = x + Math.cos(a) * R * 0.9, py = y + R * 0.35 + Math.sin(a) * R * 0.28;
        ctx.fillStyle = i % 2 ? '#453348' : '#63485a'; ctx.strokeStyle = '#1c1528'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(px - R * 0.18, py); ctx.lineTo(px - R * 0.1, py - R * 0.11);
        ctx.lineTo(px + R * 0.09, py - R * 0.12); ctx.lineTo(px + R * 0.18, py);
        ctx.lineTo(px + R * 0.07, py + R * 0.1); ctx.lineTo(px - R * 0.13, py + R * 0.1); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = lit ? f.c : '#ad715f'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(px - R * 0.13, py - R * 0.02); ctx.lineTo(px - R * 0.09, py - R * 0.09); ctx.lineTo(px + R * 0.07, py - R * 0.1); ctx.stroke();
      }
      // logs
      ctx.fillStyle = PAL.ink; ctx.save(); ctx.translate(x, y + R * 0.35); ctx.rotate(0.35); ctx.fillRect(-R * 0.6, -4, R * 1.2, 8); ctx.rotate(-0.7); ctx.fillRect(-R * 0.6, -4, R * 1.2, 8); ctx.restore();
      // flame
      const fl = 0.75 + lit * 0.6 + Math.sin(g.t * 14 + k) * 0.05;
      const flame = (scale, color) => {
        const s = R * scale, base = y + R * 0.3;
        ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x - s * 0.37, base);
        ctx.quadraticCurveTo(x - s * 0.56, base - s * 0.37, x - s * 0.25, base - s * 0.82);
        ctx.lineTo(x - s * 0.18, base - s * 0.58);
        ctx.quadraticCurveTo(x + s * 0.13, base - s * 0.93, x + s * 0.02, base - s * 1.23);
        ctx.quadraticCurveTo(x + s * 0.64, base - s * 0.68, x + s * 0.37, base);
        ctx.closePath(); ctx.fill();
      };
      ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3;
      flame(fl, wrong ? '#555' : f.c); ctx.stroke();
      flame(fl * 0.54, wrong ? '#888' : '#fff4ce');
    });
    // smoke clouds in the fire's colour
    for (const c of g.clouds) {
      const k = c.t / 1.8, s = R * (0.5 + k * 1.1);
      ctx.save(); ctx.globalAlpha = 0.8 * (1 - k);
      ctx.fillStyle = FIRES[c.k].c; ctx.strokeStyle = '#271a34'; ctx.lineWidth = 4; ctx.beginPath();
      for (const [ox, oy, rr] of [[-0.4, 0, 0.55], [0.35, -0.1, 0.6], [0, -0.35, 0.65], [0, 0.15, 0.5]]) {
        ctx.moveTo(c.x + (ox + rr) * s, c.y + oy * s);
        ctx.arc(c.x + ox * s, c.y + oy * s, rr * s, 0, TAU);
      }
      ctx.stroke(); ctx.fill();
      ctx.strokeStyle = '#fff0ce'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(c.x, c.y - s * 0.34, s * 0.5, Math.PI * 1.08, Math.PI * 1.58); ctx.stroke();
      ctx.restore();
    }
    // the sequence so far
    const n = g.len; for (let i = 0; i < n; i++) { const x = cx + (i - (n - 1) / 2) * 16, y = h * 0.9; const done = g.phase === 'input' ? i < g.input : g.phase === 'show' ? i < g.showI : true; ctx.save(); ctx.translate(x, y); ctx.rotate(0.785); ctx.fillStyle = done ? PAL.cream : '#3a3a40'; ctx.fillRect(-4.5, -4.5, 9, 9); ctx.restore(); }
    if (g.phase === 'input' || g.phase === 'show') shout(ctx, g.phase === 'input' ? 'YOUR TURN!' : 'WATCH THE SMOKE', cx, h * 0.85, h * 0.04, { rot: -0.04 });
  };
  return g;
}
