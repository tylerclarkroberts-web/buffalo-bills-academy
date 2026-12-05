// Roach Derby: your bug on a dirt track, twelve seconds, as far as it gets. Tap the left pad, then the right, then the
// left… Each good step pushes it on; keep an even rhythm and the slipstream builds (up to ×1.6). The same pad twice
// and it trips over its own legs. Score = distance in centimetres. Three pacers run beside you for company.
import { PAL, TAU, rng, roundRect, drawBug, sfx, buzz, clamp } from '../kit.js';
import { ROSTER } from '../../../../server/engine/creatures.js';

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
    ctx.fillStyle = '#c99a5e'; ctx.fillRect(0, 0, w, h);
    // the track: lanes of raked dirt, chalk lines, distance boards every metre
    for (let i = 0; i < lanes; i++) { ctx.fillStyle = i % 2 ? '#d7ab70' : '#d2a467'; ctx.fillRect(i * laneW, 0, laneW, h); }
    ctx.fillStyle = 'rgba(255,248,234,.75)'; for (let i = 1; i < lanes; i++) ctx.fillRect(i * laneW - 1, 0, 2, h);
    const off = camY % 40; ctx.fillStyle = 'rgba(120,70,30,.1)'; for (let y = -40 + off; y < h; y += 40) for (let i = 0; i < lanes; i++) ctx.fillRect(i * laneW + 8, y, laneW - 16, 2);
    const baseY = h * 0.58, metre = 100 * 2.2;
    for (let m = Math.floor(g.dist / 100) - 1; m < g.dist / 100 + 4; m++) { if (m < 0) continue; const y = baseY - (m * metre - camY); if (y < -20 || y > h) continue; ctx.fillStyle = 'rgba(255,248,234,.9)'; ctx.fillRect(0, y, w, 3); ctx.fillStyle = PAL.ink; ctx.font = '13px Anton, sans-serif'; ctx.textAlign = 'right'; ctx.fillText(`${m} m`, w - 6, y - 5); }
    // pacers
    for (const p of pacers) { const y = baseY - (p.d * 2.2 - camY); if (y < -60 || y > h + 60) continue; const x = p.lane * laneW + laneW / 2; ctx.globalAlpha = 0.85; drawBug(ctx, p.sp ? { sp: p.sp } : null, x, y, 46, -Math.PI / 2, { t: g.t * (p.speed / 60) }); ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(29,19,12,.7)'; ctx.font = '10px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(p.name, x, y + 36); }
    // your bug, big, with speed lines
    const x = myLane * laneW + laneW / 2, sp = clamp(g.vel / 300, 0, 1);
    if (sp > 0.3) { ctx.strokeStyle = `rgba(255,248,234,${sp * 0.6})`; ctx.lineWidth = 2; for (let i = 0; i < 5; i++) { const lx = x - 26 + i * 13, ly = baseY + 40 + ((g.t * 600 + i * 37) % 60); ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly + 18 * sp); ctx.stroke(); } }
    if (g.flow >= 1) { ctx.fillStyle = 'rgba(242,184,75,.25)'; ctx.beginPath(); ctx.ellipse(x, baseY, 46, 58, 0, 0, TAU); ctx.fill(); }
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(x, baseY + 30, 26, 8, 0, 0, TAU); ctx.fill();
    drawBug(ctx, me.bug, x, baseY, 74, -Math.PI / 2 + (g.trip ? Math.sin(g.t * 40) * 0.5 : 0), { t: g.legs, squash: g.trip ? 0.6 : 0 });
    ctx.fillStyle = PAL.ink; ctx.font = '12px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(me.bug?.name || 'Your bug', x, baseY + 52);
    // the slipstream meter
    ctx.fillStyle = 'rgba(29,19,12,.25)'; roundRect(ctx, 16, h * 0.7, w - 32, 8, 4); ctx.fill();
    ctx.fillStyle = g.flow >= 1 ? PAL.gold : PAL.cream; roundRect(ctx, 16, h * 0.7, (w - 32) * g.flow, 8, 4); ctx.fill();
    ctx.fillStyle = 'rgba(29,19,12,.6)'; ctx.font = '11px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('slipstream', 16, h * 0.7 - 6);
    // the pads
    for (let i = 0; i < 2; i++) {
      const px = i ? w * 0.53 : w * 0.05, pw = w * 0.42, ph = h * 0.13, k = g.pads[i];
      const nextOk = g.last === null || g.last !== i;
      ctx.fillStyle = PAL.ink; roundRect(ctx, px, padY - ph / 2 + 4, pw, ph, 18); ctx.fill();
      ctx.fillStyle = nextOk ? (i ? PAL.sage : PAL.clay) : '#8a7a68'; roundRect(ctx, px, padY - ph / 2 + k * 4, pw, ph - 2, 18); ctx.fill();
      ctx.fillStyle = PAL.cream; ctx.font = `${Math.round(ph * 0.42)}px Anton, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(i ? 'R' : 'L', px + pw / 2, padY + k * 4); ctx.textBaseline = 'alphabetic';
    }
  };
  return g;
}
