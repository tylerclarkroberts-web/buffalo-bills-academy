// Bottle Shoot: bottles on the fence and bottles Calhoun lobs from the side. Tap to shoot; six in the cylinder, then a
// spin to reload (or tap the gun). Hits in a row raise the multiplier (up to ×5). Shoot the Foreman's hat and he
// docks you 300 and the multiplier.
import { paintBg } from '../p5/art.js';
import { PAL, TAU, rng, roundRect, sfx, buzz, desert, plate } from '../kit.js';
import { calhoun } from '../p5/calhoun.js';

const SECS = 25, RELOAD = 0.75;
const KINDS = { brown: { c: '#7a4a1e', pts: 100, r: 13 }, green: { c: '#3e8a4a', pts: 150, r: 12 }, blue: { c: '#3b6fc4', pts: 300, r: 9 } };

export function create({ w, h, seed, me, juice: J }) {
  const r = rng(seed);
  const fenceY = h * 0.56;
  const sched = []; let at = 0.2;
  while (at < SECS) {
    const roll = r();
    if (roll < 0.55) sched.push({ at, type: 'fence', x: 30 + r() * (w - 60), kind: r() < 0.7 ? 'brown' : 'green', life: 2.2 - at / SECS * 0.8 });
    else if (roll < 0.88) sched.push({ at, type: 'lob', from: r() < 0.5 ? -1 : 1, vx: 140 + r() * 120, vy: -(480 + r() * 200), kind: r() < 0.35 ? 'blue' : 'green' });
    else sched.push({ at, type: 'hat', from: r() < 0.5 ? -1 : 1, vx: 120 + r() * 80, vy: -(520 + r() * 120) });
    at += 0.38 + r() * 0.5 - at / SECS * 0.12;
  }
  let si = 0;
  const things = [], holes = [];
  const g = { score: 0, over: false, time: SECS, label: 'points', t: 0, ammo: 6, reload: 0, mult: 1, streak: 0, kick: 0 };
  g.update = (dt) => {
    g.t += dt; g.time = Math.max(0, SECS - g.t); if (g.time <= 0) { g.over = true; return; }
    while (si < sched.length && sched[si].at <= g.t) { const s = sched[si++]; if (s.type === 'fence') things.push({ ...s, y: fenceY - 22, t: 0, rise: 0 }); else things.push({ ...s, x: s.from < 0 ? -20 : w + 20, y: h * 0.75, t: 0 }); }
    for (const o of things) { o.t += dt; if (o.type === 'fence') o.rise = Math.min(1, o.t * 6); else { o.vy += 620 * dt; o.x += (o.from < 0 ? 1 : -1) * Math.abs(o.vx) * dt; o.y += o.vy * dt; o.spin = (o.spin || 0) + dt * 8; } }
    for (let i = things.length - 1; i >= 0; i--) { const o = things[i]; if ((o.type === 'fence' && o.t > o.life) || (o.type !== 'fence' && o.y > h + 40)) { if (o.type !== 'hat' && o.type === 'lob') { g.streak = 0; g.mult = 1; } things.splice(i, 1); } }
    if (g.reload > 0) { g.reload -= dt; if (g.reload <= 0) { g.ammo = 6; sfx.tick(); } }
    g.kick = Math.max(0, g.kick - dt * 6);
  };
  const reload = () => { if (g.reload > 0 || g.ammo === 6) return; g.reload = RELOAD; sfx.dice(); };
  g.down = (x, y) => {
    if (y > h * 0.86 && x > w * 0.62) { reload(); return; }
    if (g.reload > 0) return;
    if (g.ammo <= 0) { sfx.tap(); reload(); return; }
    g.ammo -= 1; g.kick = 1; sfx.bang(); buzz(10);
    J.ring(x, y, '#fff3b0', 18);
    const hit = things.map((o) => ({ o, d: Math.hypot(o.x - x, (o.type === 'fence' ? o.y - 10 : o.y) - y) })).filter(({ o, d }) => d < (o.type === 'hat' ? 34 : KINDS[o.kind].r + 22)).sort((a, b) => a.d - b.d)[0];
    if (hit) {
      const o = hit.o; things.splice(things.indexOf(o), 1);
      if (o.type === 'hat') { g.score = Math.max(0, g.score - 300); g.mult = 1; g.streak = 0; sfx.bad(); J.shake(8); J.burst(o.x, o.y, { n: 12, colors: ['#c9b07a', '#7a5a3a'], speed: 180 }); J.pop(o.x, o.y - 30, 'HEY! −300', { c: PAL.clay, size: 26 }); }
      else { const k = KINDS[o.kind]; g.streak += 1; g.mult = Math.min(5, 1 + Math.floor(g.streak / 3)); const pts = k.pts * g.mult; g.score += pts; sfx.glass(); J.burst(o.x, o.y, { n: 18, colors: [k.c, '#e8f4ff', '#fff'], speed: 260, size: 6 }); J.pop(o.x, o.y - 26, `+${pts}`, { c: g.mult > 1 ? PAL.gold : PAL.cream, size: 22 + g.mult * 2 }); if (g.streak % 3 === 0 && g.mult > 1) J.pop(w / 2, h * 0.2, `×${g.mult}`, { c: PAL.gold, size: 34 }); }
    } else { g.streak = 0; g.mult = 1; holes.push({ x, y, t: g.t }); if (holes.length > 14) holes.shift(); J.dust(x, y, 4); }
    if (g.ammo === 0) reload();
  };
  const bottle = (ctx, x, y, kind, rot = 0) => { const k = KINDS[kind], s = k.r / 13; ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = k.c; roundRect(ctx, -9 * s, -10 * s, 18 * s, 30 * s, 5 * s); ctx.fill(); ctx.fillRect(-4 * s, -24 * s, 8 * s, 16 * s); ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(-6 * s, -6 * s, 3 * s, 20 * s); ctx.fillStyle = '#e8d8b8'; ctx.fillRect(-7 * s, 0, 14 * s, 9 * s); ctx.restore(); };
  g.draw = (ctx) => {
    if (!paintBg(ctx, 'bottles', w, h, { fy: 0.35, dim: 0.1 })) desert(ctx, w, h, { horizon: 0.5, seed: 41, kind: 'barn' });
    // fence
    // an ink fence with a paper top edge and a red underline
    ctx.fillStyle = PAL.ink; ctx.fillRect(0, fenceY, w, 12); ctx.fillRect(0, fenceY + 32, w, 9); for (let x = 10; x < w; x += w / 4) ctx.fillRect(x, fenceY - 6, 10, 70);
    ctx.fillStyle = PAL.cream; ctx.fillRect(0, fenceY, w, 2.5); for (let x = 10; x < w; x += w / 4) ctx.fillRect(x, fenceY - 6, 2.5, 70); ctx.fillStyle = PAL.red; ctx.fillRect(0, fenceY + 12, w, 2);
    calhoun(ctx, w - h * 0.06, h * 0.73, h * 0.11, 'revolver', { t: g.t || 0, flip: true });
    for (const hl of holes) { ctx.fillStyle = PAL.cream; ctx.beginPath(); ctx.arc(hl.x, hl.y, 4, 0, TAU); ctx.fill(); ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.arc(hl.x, hl.y, 2.2, 0, TAU); ctx.fill(); }
    for (const o of things) {
      if (o.type === 'fence') { const by = o.y + (1 - o.rise) * 30; ctx.save(); ctx.translate(o.x, by + 14); ctx.scale(1.35, 1.35); bottle(ctx, 0, -14, o.kind); ctx.restore(); }
      else if (o.type === 'lob') { ctx.save(); ctx.translate(o.x, o.y); ctx.scale(1.35, 1.35); bottle(ctx, 0, 0, o.kind, o.spin); ctx.restore(); }
      else { ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.spin * 0.6); ctx.fillStyle = PAL.cream; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(0, 0, 28, 7, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillRect(-14, -16, 28, 16); ctx.strokeRect(-14, -16, 28, 16); ctx.fillStyle = PAL.red; ctx.fillRect(-14, -6, 28, 5); ctx.restore(); }
    }
    // the gun and the cylinder
    const gx = w * 0.82, gy = h * 0.93;
    ctx.save(); ctx.translate(gx, gy - g.kick * 10); ctx.rotate(-0.3 - g.kick * 0.3);
    ctx.fillStyle = PAL.ink; roundRect(ctx, -10, -60, 20, 64, 4); ctx.fill(); ctx.fillStyle = '#9aa0aa'; ctx.fillRect(-10, -60, 4, 62); ctx.fillStyle = PAL.red; roundRect(ctx, -14, 0, 28, 36, 8); ctx.fill(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + (g.reload > 0 ? g.t * 20 : 0), cx = w * 0.12 + Math.cos(a) * 16, cy = h * 0.93 + Math.sin(a) * 16; ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.arc(cx, cy, 7, 0, TAU); ctx.fill(); ctx.fillStyle = i < g.ammo ? PAL.cream : '#3a3a40'; ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, TAU); ctx.fill(); }
    plate(ctx, w * 0.12 + 28, h * 0.93, g.reload > 0 ? 'reloading…' : `×${g.mult}`, { size: 12, align: 'left', bg: g.reload > 0 ? PAL.ink : PAL.red });
  };
  return g;
}
