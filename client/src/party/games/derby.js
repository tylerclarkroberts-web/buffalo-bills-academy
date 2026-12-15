// Roach Derby: your bug on a dirt track, twelve seconds, as far as it gets. Tap the left pad, then the right, then the
// left… Each good step pushes it on; keep an even rhythm and the slipstream builds (up to ×1.6). The same pad twice
// and it trips over its own legs. Score = distance in centimetres. Three pacers run beside you for company.
import { scenery, trackCamera } from '../retro/minigameScene.js';
import { PAL, TAU, rng, drawBug, sfx, buzz, clamp, meter, pad, plate } from '../kit.js';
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
  const bg = scenery('derby', w, h);
  const baseY = h * .58, camera = trackCamera(w, h * .31, baseY);
  const near = (h - h * .31) / (baseY - h * .31);
  g.draw = (ctx) => {
    ctx.drawImage(bg, 0, 0, w, h);
    for (let i = 0; i < lanes; i++) {
      const l = i * laneW, r = l + laneW;
      camera.strip(ctx, i === myLane ? '#e19035' : i % 2 ? '#b26140' : '#c77442', l, r, 0, near);
      camera.strip(ctx, '#ffecd9', l - 2, l + 2, 0, near);
    }
    camera.strip(ctx, '#ffecd9', w - 2, w + 2, 0, near);
    const first = Math.max(0, Math.floor(g.dist / 100) - 3);
    for (let m = first + 14; m >= first; m--) {
      const z = m * 100 - g.dist;
      if (z < -h * .18) continue;
      const scale = camera.scale(z);
      camera.strip(ctx, '#ffdfaa', 0, w, camera.scale(z + 3), scale);
      if (scale > .48 && scale < .95) {
        plate(ctx, camera.x(w + 12, scale), camera.y(scale) - 10, m + ' m', { size: 10, align: 'right' });
      }
      for (const side of [-1, 1]) {
        const px = camera.x(w / 2 + side * (w / 2 + 20), scale);
        ctx.fillStyle = '#673b37'; ctx.fillRect(px, camera.y(scale) - 58 * scale, 9 * scale, 58 * scale);
        ctx.fillStyle = m % 2 ? '#f84837' : '#ffdb3f'; ctx.fillRect(px, camera.y(scale) - 58 * scale, side * 38 * scale, 19 * scale);
      }
    }
    for (const p of pacers) {
      const z = p.d - g.dist;
      if (z < -h * .18) continue;
      const scale = camera.scale(z), x = camera.x((p.lane + .5) * laneW, scale), y = camera.y(scale);
      ctx.fillStyle = '#4e24389f'; ctx.beginPath(); ctx.ellipse(x, y + 10 * scale, 25 * scale, 8 * scale, 0, 0, TAU); ctx.fill();
      drawBug(ctx, { sp: p.sp }, x, y, 55 * scale, -Math.PI / 2, { t: g.t * (p.speed / 60) });
      if (scale > .85 && scale < 1.2) plate(ctx, x, y + 38 * scale, p.name, { size: 9 });
    }
    // your bug, big, with speed lines
    const x = myLane * laneW + laneW / 2, sp = clamp(g.vel / 300, 0, 1);
    if (sp > 0.3) { ctx.strokeStyle = `rgba(255,248,234,${sp * 0.6})`; ctx.lineWidth = 2; for (let i = 0; i < 5; i++) { const lx = x - 26 + i * 13, ly = baseY + 40 + ((g.t * 600 + i * 37) % 60); ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly + 18 * sp); ctx.stroke(); } }
    if (g.flow >= 1) { ctx.fillStyle = 'rgba(229,22,29,.35)'; ctx.beginPath(); ctx.ellipse(x, baseY, 46, 58, 0, 0, TAU); ctx.fill(); }
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.ellipse(x, baseY + 30, 26, 8, 0, 0, TAU); ctx.fill();
    drawBug(ctx, me.bug, x, baseY, 74, -Math.PI / 2 + (g.trip ? Math.sin(g.t * 40) * 0.5 : 0), { t: g.legs, squash: g.trip ? 0.6 : 0 });
    plate(ctx, x, baseY + 56, me.bug?.name || 'Your bug', { size: 11, bg: PAL.red });
    // the slipstream meter: a HUD strip up top, clear of the lanes' labels
    const stripY = Math.max(64, h * .115);
    ctx.save(); ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.moveTo(22, stripY); ctx.lineTo(w - 16, stripY); ctx.lineTo(w - 22, stripY + 36); ctx.lineTo(16, stripY + 34); ctx.closePath(); ctx.fill(); ctx.strokeStyle = PAL.cream; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
    meter(ctx, 28, stripY + 20, w - 56, 8, g.flow, { color: g.flow >= 1 ? PAL.red : PAL.cream, label: g.flow >= 1 ? 'SLIPSTREAM ×1.6' : 'SLIPSTREAM · keep an even rhythm', track: 'rgba(255,255,255,.14)' });
    // the pads
    for (let i = 0; i < 2; i++) {
      const nextOk = g.last === null || g.last !== i;
      pad(ctx, i ? w * 0.53 : w * 0.05, padY - (h * 0.13) / 2, w * 0.42, h * 0.13, { color: i ? PAL.cream : PAL.clay, label: i ? 'R' : 'L', sub: nextOk ? 'STEP' : 'OTHER FOOT', press: g.pads[i], dim: !nextOk });
    }
  };
  return g;
}
