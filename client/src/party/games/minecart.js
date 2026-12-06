// Acid Express: a runaway cart on three tracks down the Acid Mines. Tap the left or right half (or swipe) to switch
// track. Nuggets 10, gems 50. A rock wrecks your streak and slows you down; purple acid eats 30 points. Faster and
// faster. The course is laid out by distance from the seed, so everybody rides the same mine.
import { paintBg } from '../p5/art.js';
import { PAL, TAU, rng, roundRect, sfx, buzz, clamp } from '../kit.js';
import { floor } from '../p5/style.js';

const SECS = 30;

export function create({ w, h, seed, me, juice: J }) {
  const r = rng(seed);
  const lanesX = [w * 0.2, w * 0.5, w * 0.8];
  // Course: one row every 90 world px; each row has things on some tracks. Never three blocked tracks.
  const rows = [];
  for (let i = 0; i < 400; i++) {
    const row = [null, null, null];
    if (i > 3) {
      const roll = r();
      if (roll < 0.42) { const a = Math.floor(r() * 3); row[a] = 'rock'; if (r() < 0.3 + i / 800) row[(a + 1 + Math.floor(r() * 2)) % 3] = r() < 0.5 ? 'rock' : 'acid'; }
      else if (roll < 0.55) row[Math.floor(r() * 3)] = 'acid';
      for (let k = 0; k < 3; k++) if (!row[k] && r() < 0.32) row[k] = r() < 0.08 ? 'gem' : 'nug';
    }
    rows.push(row);
  }
  const g = { score: 0, over: false, time: SECS, label: 'points', t: 0, d: 0, speed: 260, lane: 1, x: lanesX[1], hitT: 0, streak: 0, done: new Set(), sparks: 0, swipe: null };
  const cartY = h * 0.78, ROW = 90;
  g.update = (dt) => {
    g.t += dt; g.time = Math.max(0, SECS - g.t); if (g.time <= 0) { g.over = true; return; }
    const target = 260 + g.t * 14; g.speed += (target * (g.hitT > 0 ? 0.45 : 1) - g.speed) * Math.min(1, dt * 3);
    g.d += g.speed * dt; g.hitT = Math.max(0, g.hitT - dt);
    g.x += (lanesX[g.lane] - g.x) * Math.min(1, dt * 16);
    // what is under the cart now
    const ri = Math.round(g.d / ROW) + 2;
    const row = rows[ri]; const k = `${ri}`;
    if (row && Math.abs(g.d - (ri - 2) * ROW) < 18) {
      const cur = Math.round((g.x - lanesX[0]) / (lanesX[1] - lanesX[0]));
      const thing = row[cur], key = `${ri}:${cur}`;
      if (thing && !g.done.has(key)) {
        g.done.add(key);
        if (thing === 'nug' || thing === 'gem') { const pts = thing === 'gem' ? 50 : 10; g.streak += 1; g.score += pts; sfx.coin(); J.burst(g.x, cartY - 30, { n: thing === 'gem' ? 16 : 8, colors: thing === 'gem' ? ['#7ee0ff', '#fff'] : [PAL.gold, '#fff3b0'], speed: 160 }); J.pop(g.x, cartY - 60, `+${pts}`, { c: thing === 'gem' ? '#9be8ff' : PAL.gold, size: 22 }); }
        else if (thing === 'rock') { g.hitT = 1.0; g.streak = 0; sfx.thud(); buzz([40, 30, 40]); J.shake(12, 0.3); J.burst(g.x, cartY - 20, { n: 18, colors: ['#8a7a6a', '#5a4a3a', '#fff3b0'], speed: 240 }); J.pop(g.x, cartY - 70, 'CLANG', { c: PAL.cream, size: 28 }); }
        else if (thing === 'acid') { g.score = Math.max(0, g.score - 30); g.streak = 0; sfx.sizzle(); buzz(30); J.flash('#b04cff', 0.12); J.burst(g.x, cartY - 10, { n: 14, colors: ['#b04cff', '#e2a6ff'], speed: 140, gravity: -60 }); J.pop(g.x, cartY - 60, '−30', { c: '#d9a2ff', size: 24 }); }
      }
    }
    void k;
  };
  const shift = (d) => { const n = clamp(g.lane + d, 0, 2); if (n !== g.lane) { g.lane = n; sfx.whoosh(); buzz(6); } };
  g.down = (x, y) => { g.swipe = { x, y, t: g.t }; };
  g.up = (x, y) => { const s = g.swipe; g.swipe = null; if (!s) return; const dx = x - s.x; if (Math.abs(dx) > 30) shift(dx > 0 ? 1 : -1); else shift(x < w / 2 ? -1 : 1); };
  g.key = (k, down) => { if (!down) return; if (k === 'ArrowLeft' || k === 'a') shift(-1); if (k === 'ArrowRight' || k === 'd') shift(1); };
  g.draw = (ctx) => {
    // tunnel: dark rock walls, a lit floor
    if (!paintBg(ctx, 'minecart', w, h, { dim: 0.2 })) { ctx.fillStyle = PAL.ink; ctx.fillRect(0, 0, w, h); floor(ctx, w, h, { kind: 'ink', seed: 13 }); }
    const wallOff = (g.d * 1.0) % 140;
    // beams crossing the tunnel
    for (let y = -140 + wallOff; y < h; y += 140) { ctx.fillStyle = PAL.red; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y - 10); ctx.lineTo(w, y + 2); ctx.lineTo(0, y + 12); ctx.closePath(); ctx.fill(); ctx.fillStyle = PAL.cream; ctx.fillRect(0, y, w * 0.06, 140); ctx.fillRect(w * 0.94, y - 10, w * 0.06, 140); ctx.fillStyle = PAL.ink; ctx.fillRect(w * 0.06 - 3, y, 3, 140); ctx.fillRect(w * 0.94, y - 10, 3, 140);
      // lantern
      ctx.fillStyle = 'rgba(229,22,29,.18)'; ctx.beginPath(); ctx.arc(w * 0.06, y + 40, 60, 0, TAU); ctx.fill(); ctx.fillStyle = PAL.red; ctx.fillRect(w * 0.06 - 4, y + 34, 8, 12); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2; ctx.strokeRect(w * 0.06 - 4, y + 34, 8, 12); }
    // rails and ties
    const tieOff = g.d % 30;
    for (const lx of lanesX) {
      for (let y = -30 + tieOff; y < h; y += 30) { ctx.fillStyle = '#26262c'; ctx.fillRect(lx - 30, y, 60, 9); }
      ctx.fillStyle = PAL.cream; ctx.fillRect(lx - 22, 0, 4, h); ctx.fillRect(lx + 18, 0, 4, h);
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(lx - 22, 0, 1.5, h); ctx.fillRect(lx + 18, 0, 1.5, h);
    }
    // things on the track
    const first = Math.floor(g.d / ROW);
    for (let i = first; i < first + Math.ceil(h / ROW) + 3; i++) {
      const row = rows[i]; if (!row) continue;
      const y = cartY - ((i - 2) * ROW - g.d);
      if (y < -40 || y > h + 40) continue;
      row.forEach((thing, k) => {
        if (!thing || g.done.has(`${i}:${k}`)) return;
        const x = lanesX[k];
        if (thing === 'rock') { ctx.fillStyle = PAL.ink; ctx.strokeStyle = PAL.cream; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 26, y + 14); ctx.lineTo(x - 18, y - 12); ctx.lineTo(x + 2, y - 20); ctx.lineTo(x + 22, y - 8); ctx.lineTo(x + 26, y + 14); ctx.closePath(); ctx.stroke(); ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.moveTo(x - 26, y + 14); ctx.lineTo(x - 18, y - 12); ctx.lineTo(x + 2, y - 20); ctx.lineTo(x + 22, y - 8); ctx.lineTo(x + 26, y + 14); ctx.fill(); ctx.fillStyle = '#3a3a42'; ctx.beginPath(); ctx.moveTo(x - 18, y - 12); ctx.lineTo(x + 2, y - 20); ctx.lineTo(x - 2, y); ctx.fill(); }
        else if (thing === 'acid') { const p = 1 + Math.sin(g.t * 6 + i) * 0.06; ctx.fillStyle = 'rgba(23,214,230,.3)'; ctx.beginPath(); ctx.ellipse(x, y, 34 * p, 16 * p, 0, 0, TAU); ctx.fill(); ctx.fillStyle = PAL.teal; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(x, y, 24 * p, 10 * p, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = PAL.ink; ctx.fillRect(x - 7, y - 1.5, 14, 3); }
        else if (thing === 'nug') { ctx.fillStyle = PAL.gold2; ctx.beginPath(); ctx.moveTo(x - 10, y + 6); ctx.lineTo(x - 7, y - 6); ctx.lineTo(x + 5, y - 9); ctx.lineTo(x + 11, y + 3); ctx.lineTo(x + 3, y + 9); ctx.fill(); ctx.fillStyle = PAL.gold; ctx.beginPath(); ctx.moveTo(x - 7, y - 6); ctx.lineTo(x + 5, y - 9); ctx.lineTo(x + 1, y + 1); ctx.fill(); }
        else if (thing === 'gem') { const s = 1 + Math.sin(g.t * 8) * 0.1; ctx.fillStyle = PAL.red; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x, y - 14 * s); ctx.lineTo(x + 11 * s, y - 2); ctx.lineTo(x, y + 12 * s); ctx.lineTo(x - 11 * s, y - 2); ctx.closePath(); ctx.stroke(); ctx.fillStyle = PAL.red; ctx.beginPath(); ctx.moveTo(x, y - 14 * s); ctx.lineTo(x + 11 * s, y - 2); ctx.lineTo(x, y + 12 * s); ctx.lineTo(x - 11 * s, y - 2); ctx.fill(); ctx.fillStyle = PAL.cream; ctx.beginPath(); ctx.moveTo(x, y - 14 * s); ctx.lineTo(x + 5, y - 2); ctx.lineTo(x - 5, y - 2); ctx.fill(); }
      });
    }
    // the cart, with you in it
    const shake = g.hitT > 0 ? Math.sin(g.t * 60) * 3 : Math.sin(g.t * 30) * 0.8;
    ctx.save(); ctx.translate(g.x + shake, cartY);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 26, 40, 9, 0, 0, TAU); ctx.fill();
    const hs = 62; ctx.drawImage(me.head, -hs / 2, -hs * 1.15 - 6, hs, hs * 1.15);
    ctx.fillStyle = PAL.ink; roundRect(ctx, -36, -18, 72, 40, 7); ctx.fill(); ctx.strokeStyle = PAL.cream; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = PAL.red; ctx.fillRect(-36, -18, 72, 6); ctx.fillStyle = PAL.cream; for (const rx of [-26, 0, 26]) { ctx.beginPath(); ctx.arc(rx, 2, 3, 0, TAU); ctx.fill(); }
    ctx.fillStyle = me.color; ctx.fillRect(-36, 10, 72, 5);
    ctx.restore();
    if (g.speed > 380) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; for (let i = 0; i < 8; i++) { const x = (i * 97 + g.d * 0.3) % w, y = (i * 53 + g.d * 1.7) % h; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 30); ctx.stroke(); } }
    // vignette
    const v = ctx.createRadialGradient(w / 2, h * 0.65, h * 0.2, w / 2, h * 0.6, h * 0.8); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.4)'); ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
  };
  return g;
}
