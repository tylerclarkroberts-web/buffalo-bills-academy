// Whack-a-Mazode: nine holes in the mine floor. Heeshee Mazodes (feathers where the eyes go) pop up: bonk them, 100
// each, more as the combo builds. A golden one is 300. The faun pokes his head up too; bonk him and it costs you 200.
import { scenery } from '../retro/minigameScene.js';
import { PAL, TAU, rng, roundRect, sfx, buzz, ease, headSprite } from '../kit.js';
import { banner, shout } from '../p5/style.js';

const SECS = 30;

export function create({ w, h, seed, me, juice: J }) {
  const r = rng(seed);
  const faun = headSprite({ id: 'faun', avatar: { seed: 'Mr Faun of the Gulch' }, hatColor: '#efe9de' });
  const cols = 3, rowsN = 3, top = h * 0.24, cellW = w / cols, cellH = (h * 0.7) / rowsN;
  const holes = Array.from({ length: 9 }, (_, i) => ({ x: cellW * (i % cols) + cellW / 2, y: top + cellH * Math.floor(i / cols) + cellH * 0.62, who: null, t: 0, up: 0, life: 0, hit: 0 }));
  const sched = []; let at = 0.5;
  while (at < SECS) { const kind = r() < 0.1 ? 'gold' : r() < 0.18 ? 'faun' : 'maz'; sched.push({ at, hole: Math.floor(r() * 9), kind, life: Math.max(0.55, 1.25 - at / SECS * 0.6) }); at += Math.max(0.22, 0.62 - at / SECS * 0.35) * (0.7 + r() * 0.6); }
  let si = 0;
  const g = { score: 0, over: false, time: SECS, label: 'points', t: 0, combo: 0, mallet: null };
  g.update = (dt) => {
    g.t += dt; g.time = Math.max(0, SECS - g.t); if (g.time <= 0) { g.over = true; return; }
    while (si < sched.length && sched[si].at <= g.t) { const s = sched[si++], hole = holes[s.hole]; if (!hole.who) Object.assign(hole, { who: s.kind, t: 0, life: s.life, hit: 0 }); }
    for (const o of holes) {
      if (!o.who) { o.up = Math.max(0, o.up - dt * 6); continue; }
      o.t += dt;
      if (o.hit) { o.hit += dt; o.up = Math.max(0, 1 - o.hit * 4); if (o.hit > 0.3) o.who = null; continue; }
      o.up = o.t < 0.12 ? ease.back(o.t / 0.12) : o.t > o.life - 0.12 ? Math.max(0, (o.life - o.t) / 0.12) : 1;
      if (o.t >= o.life) { if (o.who !== 'faun') g.combo = 0; o.who = null; }
    }
    if (g.mallet) { g.mallet.t += dt; if (g.mallet.t > 0.18) g.mallet = null; }
  };
  g.down = (x, y) => {
    g.mallet = { x, y, t: 0 };
    const o = holes.find((q) => q.who && !q.hit && q.up > 0.4 && Math.abs(x - q.x) < cellW * 0.42 && y > q.y - cellH * 0.75 && y < q.y + cellH * 0.2);
    if (!o) { sfx.tap(); J.dust(x, y, 4); return; }
    o.hit = 0.001;
    if (o.who === 'faun') { g.score = Math.max(0, g.score - 200); g.combo = 0; sfx.bad(); buzz([50, 30, 50]); J.shake(8); J.pop(o.x, o.y - cellH * 0.6, 'OW! −200', { c: PAL.clay, size: 24 }); return; }
    g.combo += 1; const pts = (o.who === 'gold' ? 300 : 100) + Math.min(10, g.combo - 1) * 10; g.score += pts;
    sfx.thud(); if (o.who === 'gold') sfx.coin(); buzz(14); J.shake(4, 0.12);
    J.burst(o.x, o.y - cellH * 0.35, { n: o.who === 'gold' ? 20 : 10, colors: o.who === 'gold' ? [PAL.gold, PAL.cream] : [PAL.cream, PAL.red, PAL.ink], speed: 200, shape: 'sq' });
    J.pop(o.x, o.y - cellH * 0.7, `+${pts}`, { c: o.who === 'gold' ? PAL.gold : PAL.cream, size: 24 });
    if (g.combo % 5 === 0) J.pop(w / 2, top - 20, `COMBO ×${g.combo}`, { c: PAL.gold, size: 22 });
  };
  g.key = (k, down) => {
    if (!down || !/^[1-9]$/.test(k)) return;
    const hole = holes[Number(k) - 1]; g.down(hole.x, hole.y - cellH * .25);
  };
  const mazode = (ctx, x, y, s, gold, hit) => {
    const body = gold ? PAL.gold : '#1c1c21', dark = gold ? PAL.gold2 : PAL.ink;
    ctx.fillStyle = body; ctx.strokeStyle = gold ? PAL.ink : PAL.cream; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - s * 0.45, y); ctx.quadraticCurveTo(x - s * 0.55, y - s * 0.9, x, y - s * 1.0); ctx.quadraticCurveTo(x + s * 0.55, y - s * 0.9, x + s * 0.45, y); ctx.fill(); ctx.stroke();
    ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(x - s * 0.3, y - s * 0.92); ctx.lineTo(x, y - s * 1.08); ctx.lineTo(x + s * 0.3, y - s * 0.92); ctx.fill(); // brow ridge
    // feather-packed sockets
    for (const sx of [-1, 1]) { ctx.fillStyle = gold ? PAL.ink : PAL.red; ctx.beginPath(); ctx.ellipse(x + sx * s * 0.2, y - s * 0.62, s * 0.13, s * 0.11, 0, 0, TAU); ctx.fill(); if (!hit) for (let i = 0; i < 4; i++) { ctx.strokeStyle = [PAL.cream, PAL.ink, PAL.cream, PAL.red][i]; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + sx * s * 0.2, y - s * 0.6); ctx.lineTo(x + sx * (s * 0.12 + i * s * 0.05), y - s * (0.82 + i * 0.03)); ctx.stroke(); } else { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + sx * s * 0.2 - 5, y - s * 0.62 - 5); ctx.lineTo(x + sx * s * 0.2 + 5, y - s * 0.62 + 5); ctx.moveTo(x + sx * s * 0.2 + 5, y - s * 0.62 - 5); ctx.lineTo(x + sx * s * 0.2 - 5, y - s * 0.62 + 5); ctx.stroke(); } }
    ctx.fillStyle = dark; ctx.fillRect(x - s * 0.16, y - s * 0.34, s * 0.32, s * 0.05); // grim mouth
    ctx.fillStyle = gold ? PAL.gold2 : PAL.cream; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(x + sx * s * 0.5, y - s * 0.12, s * 0.12, s * 0.07, sx * 0.4, 0, TAU); ctx.fill(); } // claws on the rim
    if (gold) { ctx.fillStyle = PAL.cream; ctx.beginPath(); ctx.arc(x - s * 0.22, y - s * 0.85, s * 0.05, 0, TAU); ctx.fill(); }
  };
  const bg = scenery('whack', w, h);
  g.draw = (ctx) => {
    ctx.drawImage(bg, 0, 0, w, h);
    // a sign: SHAFT 9
    banner(ctx, 'SHAFT NINE', w / 2, top - h * 0.095, h * 0.03);
    for (const o of holes) {
      const s = Math.min(cellW, cellH) * 0.62;
      // hole back
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(o.x, o.y, s * 0.62, s * 0.22, 0, 0, TAU); ctx.fill();
      // the critter, clipped to above the hole lip
      if (o.who && o.up > 0) {
        ctx.save(); ctx.beginPath(); ctx.rect(o.x - s, o.y - s * 1.6, s * 2, s * 1.6); ctx.clip();
        const yy = o.y + s * (1 - o.up) * 1.1;
        if (o.who === 'faun') { const fw = s * 1.15, fh = fw * 1.15; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 4; ctx.fillStyle = '#e8dcc4'; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(o.x + sd * fw * 0.18, yy - fh * 0.82); ctx.quadraticCurveTo(o.x + sd * fw * 0.5, yy - fh * 1.05, o.x + sd * fw * 0.42, yy - fh * 0.78); ctx.quadraticCurveTo(o.x + sd * fw * 0.36, yy - fh * 0.88, o.x + sd * fw * 0.26, yy - fh * 0.74); ctx.closePath(); ctx.fill(); ctx.stroke(); } ctx.drawImage(faun, o.x - fw / 2, yy - fh * 0.98, fw, fh); }
        else mazode(ctx, o.x, yy, s, o.who === 'gold', !!o.hit);
        ctx.restore();
      }
      // the lip and timber frame
      ctx.strokeStyle = PAL.red; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(o.x, o.y, s * 0.64, s * 0.23, 0, 0, Math.PI); ctx.stroke();
      ctx.fillStyle = PAL.cream; ctx.beginPath(); ctx.ellipse(o.x, o.y + s * 0.12, s * 0.72, s * 0.16, 0, 0, Math.PI); ctx.fill(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.5; ctx.stroke();
    }
    if (g.mallet) { const k = g.mallet.t / 0.18, a = -0.9 + Math.min(1, k * 2) * 1.1; ctx.save(); ctx.translate(g.mallet.x + 30, g.mallet.y + 10); ctx.rotate(a); ctx.fillStyle = PAL.ink; ctx.fillRect(-4, -4, 8, 60); ctx.fillStyle = PAL.red; roundRect(ctx, -26, -18, 52, 26, 6); ctx.fill(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = PAL.cream; ctx.fillRect(-22, -15, 44, 4); ctx.restore(); }
    if (g.combo >= 2) shout(ctx, `×${g.combo}`, 30, h - 30, 30, { align: 'left' });
    const hs = Math.min(w, h) * 0.12; ctx.drawImage(me.head, w - hs - 10, h - hs * 1.15 - 6, hs, hs * 1.15);
  };
  return g;
}
