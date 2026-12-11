// Bug Wrangler: bugs bolt across the corral; tap where one will be and your loop lands there. Catch = 100 (a gold-rim
// bug 200), plus 25 for every catch in a row. A miss costs you a beat to coil the rope back up.
import { paintBg } from '../p5/art.js';
import { PAL, TAU, rng, drawBug, sfx, buzz, clamp, plate } from '../kit.js';
import { ROSTER } from '../../../../server/engine/creatures.js';
import { floor, shout } from '../p5/style.js';

const SECS = 30, LOOP_R = 34, FLY = 0.32, COIL = 0.45;

export function create({ w, h, seed, me, juice: J }) {
  const r = rng(seed);
  const pool = ROSTER.filter((b) => b.id !== 'steeze').map((b) => b.id);
  const top = h * 0.16, bot = h * 0.74;
  const bugs = [];
  // A fixed schedule: who runs, from which side, how fast, on which line.
  const schedule = []; let at = 0.4;
  while (at < SECS) { const speed = (110 + r() * 120) * (1 + at / SECS * 0.7); schedule.push({ at, y: top + 20 + r() * (bot - top - 40), dir: r() < 0.5 ? 1 : -1, speed, gold: r() < 0.16, mine: me.bug && r() < 0.12, sp: pool[Math.floor(r() * pool.length)], wig: r() * TAU, zig: r() < 0.35 }); at += 0.45 + r() * 0.75 - at / SECS * 0.25; }
  let si = 0;
  const g = { score: 0, over: false, time: SECS, label: 'points', t: 0, streak: 0, rope: null, coil: 0, caught: 0, best: 0 };
  const hand = { x: w / 2, y: h * 0.86 };
  g.update = (dt) => {
    g.t += dt; g.time = Math.max(0, SECS - g.t); if (g.time <= 0) { g.over = true; return; }
    while (si < schedule.length && schedule[si].at <= g.t) { const s = schedule[si++]; bugs.push({ ...s, x: s.dir > 0 ? -30 : w + 30, t: 0, state: 'run' }); }
    for (const b of bugs) {
      b.t += dt;
      if (b.state === 'run') { b.x += b.dir * b.speed * dt; if (b.zig) b.y += Math.sin(b.t * 5 + b.wig) * 60 * dt; }
      else if (b.state === 'reel') { b.x += (hand.x - b.x) * Math.min(1, dt * 6); b.y += (hand.y - b.y) * Math.min(1, dt * 6); if (Math.hypot(hand.x - b.x, hand.y - b.y) < 20) b.state = 'gone'; }
    }
    for (let i = bugs.length - 1; i >= 0; i--) if (bugs[i].state === 'gone' || bugs[i].x < -60 || bugs[i].x > w + 60) bugs.splice(i, 1);
    if (g.rope) {
      g.rope.t += dt;
      if (!g.rope.done && g.rope.t >= FLY) {
        g.rope.done = true;
        const hit = bugs.filter((b) => b.state === 'run').map((b) => ({ b, d: Math.hypot(b.x - g.rope.x, b.y - g.rope.y) })).filter((x) => x.d < LOOP_R + 10).sort((a, b) => a.d - b.d)[0];
        if (hit) {
          const b = hit.b; b.state = 'reel'; g.streak += 1; g.caught += 1; g.best = Math.max(g.best, g.streak);
          const pts = (b.gold || b.mine ? 200 : 100) + (g.streak - 1) * 25; g.score += pts;
          sfx.coin(); buzz(15); J.ring(b.x, b.y, b.gold ? PAL.gold : PAL.cream, 44); J.burst(b.x, b.y, { n: 14, colors: b.gold ? [PAL.gold, PAL.cream] : [PAL.sand2, PAL.cream], speed: 180 });
          J.pop(b.x, b.y - 30, `+${pts}`, { c: b.gold || b.mine ? PAL.gold : PAL.cream });
          if (g.streak >= 3) J.pop(w / 2, top + 10, `${g.streak} IN A ROW`, { c: PAL.gold, size: 22 });
          g.rope.got = b;
        } else { g.streak = 0; g.coil = COIL; sfx.whoosh(); J.dust(g.rope.x, g.rope.y, 8); J.pop(g.rope.x, g.rope.y - 20, 'whiff', { c: PAL.sand, size: 20 }); }
      }
      if (g.rope.t > FLY + 0.35) g.rope = null;
    }
    g.coil = Math.max(0, g.coil - dt);
  };
  g.down = (x, y) => {
    if (g.rope || g.coil > 0) return;
    g.rope = { x: clamp(x, 20, w - 20), y: clamp(y, top, bot), t: 0, done: false }; sfx.whoosh(); buzz(6);
  };
  g.draw = (ctx) => {
    // the corral: packed dirt, rails, a water trough, hoof marks
    const painted = paintBg(ctx, 'lasso', w, h, { dim: 0.18 });
    if (!painted) floor(ctx, w, h, { kind: 'ink', seed: 77 });
    const rail = (y) => { ctx.fillStyle = PAL.cream; ctx.fillRect(0, y, w, 7); ctx.fillStyle = PAL.red; ctx.fillRect(0, y + 7, w, 2); };
    if (!painted) { rail(top - 18); rail(top - 6); rail(bot + 14); rail(bot + 26); }
    if (!painted) for (let x = 12; x < w; x += w / 5) { ctx.fillStyle = PAL.cream; ctx.fillRect(x, top - 26, 9, 30); ctx.fillRect(x, bot + 8, 9, 30); }
    // bugs
    for (const b of bugs) {
      const ang = b.state === 'reel' ? Math.atan2(hand.y - b.y, hand.x - b.x) + Math.PI : b.dir > 0 ? 0 : Math.PI;
      ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.ellipse(b.x, b.y + 14, 22, 6, 0, 0, TAU); ctx.fill();
      if (b.gold || b.mine) { ctx.strokeStyle = b.mine ? PAL.red : PAL.gold; ctx.lineWidth = 3; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.arc(b.x, b.y, 27 + Math.sin(g.t * 8) * 2, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
      drawBug(ctx, b.mine ? me.bug : { sp: b.sp }, b.x, b.y, 64, ang, { t: g.t + b.wig });
      if (b.mine && b.state === 'run') plate(ctx, b.x, b.y - 38, me.bug.name, { size: 10, bg: PAL.red });
    }
    // the rope and the loop
    if (g.rope) {
      const k = Math.min(1, g.rope.t / FLY), lx = hand.x + (g.rope.x - hand.x) * k, ly = hand.y + (g.rope.y - hand.y) * k - Math.sin(k * Math.PI) * 60;
      const tx = g.rope.got ? g.rope.got.x : lx, ty = g.rope.got ? g.rope.got.y : ly;
      const rope = g.rope.got ? '#ffc55c' : '#d6a25f';
      ctx.beginPath(); ctx.moveTo(hand.x, hand.y - 30); ctx.quadraticCurveTo((hand.x + tx) / 2, Math.min(hand.y, ty) - 50, tx, ty);
      ctx.strokeStyle = '#291823'; ctx.lineWidth = 6; ctx.stroke();
      ctx.strokeStyle = rope; ctx.lineWidth = 3; ctx.stroke();
      const rad = g.rope.done ? (g.rope.got ? 20 : LOOP_R * (1 + (g.rope.t - FLY) * 2)) : LOOP_R * (0.5 + k * 0.5);
      ctx.beginPath(); ctx.ellipse(tx, ty, rad, rad * 0.62, 0, 0, TAU);
      ctx.strokeStyle = '#291823'; ctx.lineWidth = 9; ctx.stroke();
      ctx.strokeStyle = rope; ctx.lineWidth = 5; ctx.stroke();
      ctx.strokeStyle = '#fff1bc'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 5]); ctx.stroke(); ctx.setLineDash([]);
    }
    // you, behind the rail, rope over the shoulder
    const hs = Math.min(w, h) * 0.2; ctx.drawImage(me.head, hand.x - hs / 2, h - hs * 1.05, hs, hs * 1.15);
    if (!g.rope) { ctx.strokeStyle = g.coil > 0 ? 'rgba(229,22,29,.4)' : PAL.red; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(hand.x + hs * 0.55, h - hs * 0.45, 16, 11, 0.4, 0, TAU); ctx.stroke(); }
    if (g.streak >= 2) shout(ctx, `×${g.streak}`, 30, h - 30, 28, { align: 'left' });
  };
  return g;
}
