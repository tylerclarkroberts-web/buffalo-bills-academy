// Roach Derby: your bug on a dirt track, twelve seconds, as far as it gets. Tap the left pad, then the right, then the
// left… Each good step pushes it on; keep an even rhythm and the slipstream builds (up to ×1.6). The same pad twice
// and it trips over its own legs. Score = distance in centimetres. Three pacers run beside you for company.
import { paintBg } from '../p5/art.js';
import { PAL, TAU, rng, drawBug, sfx, buzz, clamp, meter, pad, plate } from '../kit.js';
import { ROSTER } from '../../../../server/engine/creatures.js';
import { halftone } from '../p5/style.js';

const SECS = 12, STEP = 2.3, TRIP = 0.45;
const PACERS = [{ name: 'Lil Cicada', speed: 70 }, { name: 'The Foreman', speed: 92 }, { name: 'Doc Weevil', speed: 108 }];

export function create({ w, h, seed, me, juice: J }) {
  const r = rng(seed);
  const g = { score: 0, over: false, time: SECS, label: 'cm', t: 0, dist: 0, vel: 0, last: null, lastAt: 0, gaps: [], flow: 0, trip: 0, pads: [0, 0], legs: 0 };
  const pool = ROSTER.filter((b) => b.id !== 'steeze');
  const pacers = PACERS.map((p, i) => ({ ...p, sp: pool[Math.floor(r() * pool.length)].id, d: 0, wob: r() * TAU, lane: i < 1 ? 0 : i + 1 }));
  const lanes = 4, laneW = w / lanes, myLane = 1;
  const padY = h * 0.84;
  g.update = (dt) => {
    g.t += dt; g.time = Math.max(0, SECS - g.t);
    if (g.time <= 0) { g.over = true; return; }
    g.trip = Math.max(0, g.trip - dt);
    g.vel *= Math.pow(0.18, dt); // friction
    g.dist += g.vel * dt; g.legs += g.vel * dt * 0.12;
    for (const p of pacers) p.d += p.speed * dt * (1 + Math.sin(g.t * 2 + p.wob) * 0.08);
    g.flow = Math.max(0, g.flow - dt * 0.35);
    g.pads = g.pads.map((v) => Math.max(0, v - dt * 5));
    g.score = Math.floor(g.dist);
    if (g.vel > 160 && Math.random() < 0.5) J.dust(laneW * myLane + laneW / 2 + (Math.random() - 0.5) * 20, h * 0.58 + 26, 1);
  };
  const press = (side) => {
    g.pads[side] = 1;
    if (g.trip > 0) return;
    if (g.last === side) { g.trip = TRIP; g.vel *= 0.3; g.flow = 0; g.gaps = []; sfx.thud(); buzz([20, 20, 20]); J.shake(5); J.pop(laneW * 1.5, h * 0.45, 'TRIPPED', { c: PAL.clay, size: 26 }); g.last = null; return; }
    const now = g.t, gap = g.lastAt ? now - g.lastAt : null; g.lastAt = now; g.last = side;
    if (gap && gap < 0.6) {
      g.gaps.push(gap); if (g.gaps.length > 5) g.gaps.shift();
      const avg = g.gaps.reduce((a, b) => a + b, 0) / g.gaps.length, spread = Math.max(...g.gaps) - Math.min(...g.gaps);
      if (g.gaps.length >= 3 && spread < avg * 0.45) { const was = g.flow; g.flow = Math.min(1, g.flow + 0.12); if (was < 1 && g.flow >= 1) { sfx.coin(); J.pop(laneW * 1.5, h * 0.4, 'SLIPSTREAM', { c: PAL.gold, size: 24 }); } }
    }
    g.vel += STEP * 10 * (1 + g.flow * 0.6);
    sfx.step(); buzz(5);
  };
  g.down = (x) => press(x < w / 2 ? 0 : 1);
  g.key = (k, down) => { if (!down) return; if (k === 'ArrowLeft' || k === 'a' || k === 'f') press(0); if (k === 'ArrowRight' || k === 'd' || k === 'j') press(1); };
  g.draw = (ctx) => {
    const camY = g.dist * 2.2; // px per cm scrolled
    const painted = paintBg(ctx, 'derby', w, h, { dim: 0.2 });
    if (!painted) { ctx.fillStyle = PAL.ink; ctx.fillRect(0, 0, w, h); }
    // A dark lane bed gives the bugs a readable silhouette over the painted dirt.
    for (let i = 0; i < lanes; i++) {
      ctx.fillStyle = i === myLane ? (painted ? 'rgba(87,25,26,.57)' : '#3c2027') : painted ? (i % 2 ? 'rgba(18,14,27,.48)' : 'rgba(18,14,27,.32)') : i % 2 ? '#211b2c' : '#181523';
      ctx.fillRect(i * laneW, 0, laneW, h);
    }
    halftone(ctx, myLane * laneW, 0, laneW, h, { color: PAL.red, gap: 9, max: 2.4, min: 0.3, dir: 'up', alpha: 0.35 });
    for (let i = 1; i < lanes; i++) {
      ctx.fillStyle = 'rgba(22,13,25,.85)'; ctx.fillRect(i * laneW - 2, 0, 4, h);
      ctx.fillStyle = 'rgba(255,221,166,.7)'; ctx.fillRect(i * laneW - 1, 0, 2, h);
    }
    const off = camY % 40;
    for (let y = -40 + off; y < h; y += 40) {
      ctx.strokeStyle = 'rgba(255,221,166,.24)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(laneW * 1.36, y + 5); ctx.lineTo(laneW * 1.5, y); ctx.lineTo(laneW * 1.64, y + 5); ctx.stroke();
    }
    const baseY = h * 0.58, metre = 100 * 2.2;
    for (let m = Math.floor(g.dist / 100) - 1; m < g.dist / 100 + 4; m++) {
      if (m < 0) continue;
      const y = baseY - (m * metre - camY);
      if (y < -20 || y > h) continue;
      ctx.fillStyle = '#211426'; ctx.fillRect(0, y - 2, w, 8);
      ctx.fillStyle = '#ba3330'; ctx.fillRect(0, y, w, 4);
      ctx.fillStyle = '#ffd9a0';
      for (let x = 0; x < w; x += 20) ctx.fillRect(x, y, 10, 4);
      plate(ctx, w - 6, y - 10, `${m} m`, { size: 10, align: 'right', bg: PAL.cream });
    }
    // pacers
    for (const p of pacers) { const y = baseY - (p.d * 2.2 - camY); if (y < -60 || y > h + 60) continue; const x = p.lane * laneW + laneW / 2; ctx.globalAlpha = 0.85; drawBug(ctx, p.sp ? { sp: p.sp } : null, x, y, 46, -Math.PI / 2, { t: g.t * (p.speed / 60) }); ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '700 10px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(p.name.toUpperCase(), x, y + 38); }
    // your bug, big, with speed lines
    const x = myLane * laneW + laneW / 2, sp = clamp(g.vel / 300, 0, 1);
    if (sp > 0.3) { ctx.strokeStyle = `rgba(255,248,234,${sp * 0.6})`; ctx.lineWidth = 2; for (let i = 0; i < 5; i++) { const lx = x - 26 + i * 13, ly = baseY + 40 + ((g.t * 600 + i * 37) % 60); ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly + 18 * sp); ctx.stroke(); } }
    if (g.flow >= 1) {
      ctx.fillStyle = 'rgba(168,47,34,.4)'; ctx.beginPath(); ctx.ellipse(x, baseY, 46, 58, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ffcb77'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 35, baseY + 28); ctx.lineTo(x - 31, baseY - 16); ctx.lineTo(x - 18, baseY - 36);
      ctx.moveTo(x + 35, baseY + 28); ctx.lineTo(x + 31, baseY - 16); ctx.lineTo(x + 18, baseY - 36); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.ellipse(x, baseY + 30, 26, 8, 0, 0, TAU); ctx.fill();
    drawBug(ctx, me.bug, x, baseY, 74, -Math.PI / 2 + (g.trip ? Math.sin(g.t * 40) * 0.5 : 0), { t: g.legs, squash: g.trip ? 0.6 : 0 });
    plate(ctx, x, baseY + 56, me.bug?.name || 'Your bug', { size: 11, bg: PAL.red });
    // the slipstream meter: a HUD strip up top, clear of the lanes' labels
    ctx.save(); ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.moveTo(22, h * 0.115); ctx.lineTo(w - 16, h * 0.11); ctx.lineTo(w - 22, h * 0.115 + 36); ctx.lineTo(16, h * 0.115 + 34); ctx.closePath(); ctx.fill(); ctx.strokeStyle = PAL.cream; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
    meter(ctx, 28, h * 0.115 + 20, w - 56, 8, g.flow, { color: g.flow >= 1 ? PAL.red : PAL.cream, label: g.flow >= 1 ? 'SLIPSTREAM ×1.6' : 'SLIPSTREAM · keep an even rhythm', track: 'rgba(255,255,255,.14)' });
    // the pads
    for (let i = 0; i < 2; i++) {
      const nextOk = g.last === null || g.last !== i;
      pad(ctx, i ? w * 0.53 : w * 0.05, padY - (h * 0.13) / 2, w * 0.42, h * 0.13, { color: i ? PAL.cream : PAL.clay, label: i ? 'R' : 'L', sub: nextOk ? 'STEP' : 'OTHER FOOT', press: g.pads[i], dim: !nextOk });
    }
  };
  return g;
}
