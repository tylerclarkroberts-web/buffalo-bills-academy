// Smoke Signals: four campfires on the mesa at dusk. Calhoun's fires puff a sequence; tap the fires back in the same
// order. Every round adds one puff and plays a touch faster. One wrong fire and the smoke says it all.
// Score: 10 a correct tap, plus 40 × length for every sequence you finish.
import { PAL, TAU, rng, roundRect, sfx, buzz, img, ready } from '../kit.js';

const SECS = 60;
const FIRES = [{ c: '#e0453a', name: 'red' }, { c: '#3b82c4', name: 'blue' }, { c: '#f2b84b', name: 'gold' }, { c: '#57b85a', name: 'green' }];

export function create({ w, h, seed, juice: J }) {
  const r = rng(seed);
  const seq = Array.from({ length: 40 }, () => Math.floor(r() * 4));
  const cal = img('/calhoun/sit-smoke.png');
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
    const sky = ctx.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#1b1230'); sky.addColorStop(0.45, '#5b2f55'); sky.addColorStop(0.7, '#c8553a'); sky.addColorStop(1, '#3a2030'); ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,240,210,.8)'; const st = rng(5); for (let i = 0; i < 45; i++) ctx.fillRect(st() * w, st() * h * 0.4, 1.4, 1.4);
    // the mesa top
    ctx.fillStyle = '#2c1a26'; ctx.beginPath(); ctx.moveTo(0, h * 0.4); ctx.lineTo(w * 0.15, h * 0.36); ctx.lineTo(w * 0.85, h * 0.36); ctx.lineTo(w, h * 0.4); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.fill();
    ctx.fillStyle = '#3a2433'; ctx.fillRect(0, h * 0.4, w, h * 0.6);
    // Calhoun on his rock, keeping time
    if (ready(cal)) { const ch = h * 0.2, cw = ch * cal.naturalWidth / cal.naturalHeight; ctx.drawImage(cal, cx - cw / 2, h * 0.37 - ch, cw, ch); }
    // fires
    pos.forEach(([x, y], k) => {
      const f = FIRES[k], lit = g.lit[k], wrong = g.phase === 'wrong' && g.wrong === k;
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y + R * 0.55, R * 1.05, R * 0.3, 0, 0, TAU); ctx.fill();
      if (lit) { const gl = ctx.createRadialGradient(x, y, 0, x, y, R * 2.2); gl.addColorStop(0, f.c + 'aa'); gl.addColorStop(1, f.c + '00'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, R * 2.2, 0, TAU); ctx.fill(); }
      // ring of stones
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; ctx.fillStyle = i % 2 ? '#6e5a50' : '#82706a'; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * R * 0.9, y + R * 0.35 + Math.sin(a) * R * 0.28, R * 0.18, R * 0.12, 0, 0, TAU); ctx.fill(); }
      // logs
      ctx.fillStyle = '#5a3420'; ctx.save(); ctx.translate(x, y + R * 0.35); ctx.rotate(0.35); ctx.fillRect(-R * 0.6, -4, R * 1.2, 8); ctx.rotate(-0.7); ctx.fillRect(-R * 0.6, -4, R * 1.2, 8); ctx.restore();
      // flame
      const fl = 0.75 + lit * 0.6 + Math.sin(g.t * 14 + k) * 0.05;
      const flame = (s, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - R * 0.35 * s, y + R * 0.3); ctx.quadraticCurveTo(x - R * 0.45 * s, y - R * 0.3 * s, x, y - R * 0.95 * s); ctx.quadraticCurveTo(x + R * 0.45 * s, y - R * 0.3 * s, x + R * 0.35 * s, y + R * 0.3); ctx.fill(); };
      flame(fl, wrong ? '#555' : f.c); flame(fl * 0.6, wrong ? '#888' : '#fff2c0');
    });
    // smoke clouds in the fire's colour
    for (const c of g.clouds) { const k = c.t / 1.8, s = R * (0.5 + k * 1.1); ctx.globalAlpha = 0.8 * (1 - k); ctx.fillStyle = FIRES[c.k].c; for (const [ox, oy, rr] of [[-0.4, 0, 0.55], [0.35, -0.1, 0.6], [0, -0.35, 0.65], [0, 0.15, 0.5]]) { ctx.beginPath(); ctx.arc(c.x + ox * s, c.y + oy * s, rr * s, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1; }
    // the sequence so far
    const n = g.len; for (let i = 0; i < n; i++) { const x = cx + (i - (n - 1) / 2) * 16, y = h * 0.9; const done = g.phase === 'input' ? i < g.input : g.phase === 'show' ? i < g.showI : true; ctx.fillStyle = done ? PAL.cream : 'rgba(255,248,234,.25)'; ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fill(); }
    ctx.fillStyle = PAL.cream; ctx.font = `${Math.round(h * 0.03)}px Anton, sans-serif`; ctx.textAlign = 'center'; ctx.fillText(g.phase === 'input' ? 'YOUR TURN' : g.phase === 'show' ? 'WATCH THE SMOKE' : '', cx, h * 0.86);
  };
  return g;
}
