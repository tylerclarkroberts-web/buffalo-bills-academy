// Bug Wrangler: bugs bolt across the corral; tap where one will be and your loop lands there. Catch = 100 (a gold-rim
// bug 200), plus 25 for every catch in a row. A miss costs you a beat to coil the rope back up.
import { PAL, TAU, rng, roundRect, drawBug, sfx, buzz, clamp } from '../kit.js';
import { ROSTER } from '../../../../server/engine/creatures.js';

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
    const gr = ctx.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#e9cf9c'); gr.addColorStop(1, '#d6ac6b'); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(156,59,39,.07)'; const rr = rng(77); for (let i = 0; i < 70; i++) { ctx.beginPath(); ctx.ellipse(rr() * w, rr() * h, 3 + rr() * 5, 2, rr() * 3, 0, TAU); ctx.fill(); }
    const rail = (y) => { ctx.fillStyle = '#7a4a2a'; ctx.fillRect(0, y, w, 7); ctx.fillStyle = '#9a6238'; ctx.fillRect(0, y, w, 2); };
    rail(top - 18); rail(top - 6); rail(bot + 14); rail(bot + 26);
    for (let x = 12; x < w; x += w / 5) { ctx.fillStyle = '#5e381f'; ctx.fillRect(x, top - 26, 9, 30); ctx.fillRect(x, bot + 8, 9, 30); }
    // bugs
    for (const b of bugs) {
      const ang = b.state === 'reel' ? Math.atan2(hand.y - b.y, hand.x - b.x) + Math.PI : b.dir > 0 ? 0 : Math.PI;
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(b.x, b.y + 14, 22, 6, 0, 0, TAU); ctx.fill();
      if (b.gold || b.mine) { ctx.strokeStyle = PAL.gold; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y, 27 + Math.sin(g.t * 8) * 2, 0, TAU); ctx.stroke(); }
      drawBug(ctx, b.mine ? me.bug : { sp: b.sp }, b.x, b.y, 50, ang, { t: g.t + b.wig });
      if (b.mine && b.state === 'run') { ctx.fillStyle = PAL.ink; ctx.font = '11px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(me.bug.name, b.x, b.y - 32); }
    }
    // the rope and the loop
    if (g.rope) {
      const k = Math.min(1, g.rope.t / FLY), lx = hand.x + (g.rope.x - hand.x) * k, ly = hand.y + (g.rope.y - hand.y) * k - Math.sin(k * Math.PI) * 60;
      const tx = g.rope.got ? g.rope.got.x : lx, ty = g.rope.got ? g.rope.got.y : ly;
      ctx.strokeStyle = '#c9a26a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(hand.x, hand.y - 30); ctx.quadraticCurveTo((hand.x + tx) / 2, Math.min(hand.y, ty) - 50, tx, ty); ctx.stroke();
      const rad = g.rope.done ? (g.rope.got ? 20 : LOOP_R * (1 + (g.rope.t - FLY) * 2)) : LOOP_R * (0.5 + k * 0.5);
      ctx.strokeStyle = '#e2c084'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(tx, ty, rad, rad * 0.62, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    // you, behind the rail, rope over the shoulder
    const hs = Math.min(w, h) * 0.2; ctx.drawImage(me.head, hand.x - hs / 2, h - hs * 1.05, hs, hs * 1.15);
    if (!g.rope) { ctx.strokeStyle = g.coil > 0 ? 'rgba(201,162,106,.5)' : '#c9a26a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(hand.x + hs * 0.55, h - hs * 0.45, 16, 11, 0.4, 0, TAU); ctx.stroke(); }
    if (g.streak >= 2) { ctx.fillStyle = PAL.ink; ctx.font = '16px Anton, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(`×${g.streak}`, 14, h - 18); }
  };
  return g;
}
