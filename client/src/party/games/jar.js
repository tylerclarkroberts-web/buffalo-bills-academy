// Jar Season: bugs fall out of the sky on leaf parachutes; drag your jar under them. A bug is 10, your own bug's kind
// is 30, ten in a row adds a bonus. Purple acid drops crack the jar: you lose 30 and the jar stalls for a second.
import { paintBg } from '../p5/art.js';
import { PAL, TAU, rng, roundRect, drawBug, sfx, buzz, clamp, desert, plate } from '../kit.js';
import { ROSTER } from '../../../../server/engine/creatures.js';

const SECS = 30;

export function create({ w, h, seed, me, juice: J }) {
  const r = rng(seed);
  const pool = ROSTER.filter((b) => b.id !== 'steeze').map((b) => b.id);
  const drops = []; let at = 0.3;
  while (at < SECS) { const acid = r() < 0.17 + at / SECS * 0.08; drops.push({ at, x: 30 + r() * (w - 60), vy: 120 + r() * 80 + at * 7, acid, mine: !acid && me.bug && r() < 0.16, sp: pool[Math.floor(r() * pool.length)], sway: r() * TAU }); at += Math.max(0.28, 0.75 - at / SECS * 0.42) * (0.6 + r() * 0.8); }
  let di = 0;
  const live = [];
  const jarY = h * 0.84, jarW = Math.min(110, w * 0.28);
  const g = { score: 0, over: false, time: SECS, label: 'points', t: 0, x: w / 2, tx: w / 2, stall: 0, streak: 0, inJar: [], dragging: false };
  g.update = (dt) => {
    g.t += dt; g.time = Math.max(0, SECS - g.t); if (g.time <= 0) { g.over = true; return; }
    g.stall = Math.max(0, g.stall - dt);
    if (!g.stall) g.x += (g.tx - g.x) * Math.min(1, dt * 18);
    while (di < drops.length && drops[di].at <= g.t) live.push({ ...drops[di++], y: -40, t: 0 });
    for (const d of live) { d.t += dt; d.y += d.vy * dt; d.dx = Math.sin(d.t * 2.4 + d.sway) * (d.acid ? 6 : 26); }
    for (let i = live.length - 1; i >= 0; i--) {
      const d = live[i], x = d.x + d.dx;
      if (d.y > jarY - 34 && d.y < jarY + 6 && Math.abs(x - g.x) < jarW * 0.42) {
        live.splice(i, 1);
        if (d.acid) { g.score = Math.max(0, g.score - 30); g.stall = 1; g.streak = 0; sfx.sizzle(); sfx.glass(); buzz([40, 30, 40]); J.shake(9); J.burst(x, jarY - 20, { n: 16, colors: ['#b04cff', '#e2a6ff', '#fff'], speed: 200 }); J.pop(x, jarY - 60, 'CRACK −30', { c: '#d9a2ff', size: 24 }); }
        else { g.streak += 1; const pts = d.mine ? 30 : 10; const bonus = g.streak % 10 === 0 ? 50 : 0; g.score += pts + bonus; g.inJar.push(d.mine ? 'mine' : d.sp); if (g.inJar.length > 12) g.inJar.shift(); sfx.coin(); buzz(8); J.burst(x, jarY - 40, { n: 8, colors: d.mine ? [PAL.gold, '#fff'] : ['#cde8b0', '#fff'], speed: 120 }); J.pop(x, jarY - 70, bonus ? `+${pts + bonus}!` : `+${pts}`, { c: d.mine ? PAL.gold : PAL.cream, size: d.mine ? 26 : 20 }); }
      } else if (d.y > h + 30) { live.splice(i, 1); if (!d.acid) { g.streak = 0; J.dust(x, h - 10, 4); } }
    }
  };
  g.down = (x) => { g.dragging = true; g.tx = clamp(x, jarW / 2, w - jarW / 2); };
  g.move = (x) => { if (g.dragging) g.tx = clamp(x, jarW / 2, w - jarW / 2); };
  g.up = () => { g.dragging = false; };
  g.key = (k, down) => { if (!down) return; if (k === 'ArrowLeft') g.tx = clamp(g.tx - 60, jarW / 2, w - jarW / 2); if (k === 'ArrowRight') g.tx = clamp(g.tx + 60, jarW / 2, w - jarW / 2); };
  g.draw = (ctx) => {
    if (!paintBg(ctx, 'jar', w, h, { dim: 0.1 })) desert(ctx, w, h, { horizon: 0.78, seed: 21, kind: 'mesa' });
    // falling things
    for (const d of live) {
      const x = d.x + d.dx;
      if (d.acid) { ctx.fillStyle = PAL.teal; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x, d.y - 18); ctx.quadraticCurveTo(x + 11, d.y, x, d.y + 9); ctx.quadraticCurveTo(x - 11, d.y, x, d.y - 18); ctx.fill(); ctx.stroke(); ctx.fillStyle = PAL.ink; ctx.fillRect(x - 4, d.y - 1, 8, 2.5); continue; }
      // a leaf parachute
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x - 16, d.y - 30); ctx.lineTo(x, d.y - 6); ctx.lineTo(x + 16, d.y - 30); ctx.stroke();
      ctx.fillStyle = d.mine ? PAL.red : PAL.cream; ctx.beginPath(); ctx.ellipse(x, d.y - 34, 22, 10, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.5; ctx.stroke(); if (!d.mine) { ctx.fillStyle = PAL.red; ctx.beginPath(); ctx.ellipse(x, d.y - 34, 7, 10, 0, Math.PI, 0); ctx.fill(); }
      drawBug(ctx, d.mine ? me.bug : { sp: d.sp }, x, d.y, 34, Math.PI / 2 + Math.sin(d.t * 6) * 0.3, { t: d.t * 2 });
    }
    // the jar (glass, lid on a hinge, bugs collected inside), you behind it
    const x = g.x + (g.stall ? Math.sin(g.t * 50) * 2 : 0), jh = jarW * 0.9;
    const hs = jarW * 0.75; ctx.drawImage(me.head, x - hs / 2, jarY - jh - hs * 0.95, hs, hs * 1.15);
    ctx.fillStyle = 'rgba(214,240,255,.28)'; roundRect(ctx, x - jarW / 2, jarY - jh * 0.75, jarW, jh, 14); ctx.fill();
    g.inJar.forEach((sp, i) => drawBug(ctx, sp === 'mine' ? me.bug : { sp }, x - jarW * 0.3 + (i % 4) * jarW * 0.2, jarY + jh * 0.12 - Math.floor(i / 4) * 16, 20, (i * 1.7) % TAU, { t: g.t + i }));
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 6; roundRect(ctx, x - jarW / 2, jarY - jh * 0.75, jarW, jh, 14); ctx.stroke(); ctx.strokeStyle = g.stall ? PAL.teal : PAL.cream; ctx.lineWidth = 3; roundRect(ctx, x - jarW / 2, jarY - jh * 0.75, jarW, jh, 14); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(x - jarW * 0.36, jarY - jh * 0.6, 5, jh * 0.6);
    ctx.fillStyle = PAL.red; roundRect(ctx, x - jarW * 0.44, jarY - jh * 0.82, jarW * 0.88, 10, 3); ctx.fill(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.5; ctx.stroke();
    if (g.stall) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 10, jarY - jh * 0.5); ctx.lineTo(x + 4, jarY - jh * 0.3); ctx.lineTo(x - 4, jarY - jh * 0.15); ctx.lineTo(x + 12, jarY); ctx.stroke(); }
    if (g.streak >= 3) plate(ctx, 14, h - 18, `${g.streak} caught in a row`, { size: 12, align: 'left', bg: PAL.red });
  };
  return g;
}
