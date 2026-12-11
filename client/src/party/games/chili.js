// Chili Cook-off: a bowl the size of a hubcap. Tap to eat. Every spoonful heats you up; the heat cools off when you
// pause. Hit the top of the thermometer and you blow (steam, ears on fire) and lose three seconds. Score: spoonfuls.
import { paintBg } from '../p5/art.js';
import { PAL, TAU, rng, roundRect, sfx, buzz, clamp, ease, plate } from '../kit.js';
import { P5, halftone, rays, ransom, shout } from '../p5/style.js';

const SECS = 20, HEAT_PER = 0.085, COOL = 0.34, BLOW = 3;

export function create({ w, h, seed, me, juice: J }) {
  const r = rng(seed);
  const g = { score: 0, over: false, time: SECS, label: 'spoonfuls', t: 0, heat: 0, blown: 0, spoon: 0, bowl: 0, bowls: 0, sweat: [], peppers: Array.from({ length: 7 }, () => ({ x: r(), y: r(), a: r() * TAU })) };
  const cx = w / 2, headY = h * 0.42, hs = Math.min(w * 0.5, h * 0.28);
  g.update = (dt) => {
    g.t += dt; g.time = Math.max(0, SECS - g.t); if (g.time <= 0) { g.over = true; return; }
    g.spoon = Math.max(0, g.spoon - dt * 5);
    if (g.blown > 0) { g.blown -= dt; if (Math.random() < 0.6) J.burst(cx + (Math.random() < 0.5 ? -1 : 1) * hs * 0.45, headY - hs * 0.15, { n: 2, colors: ['#ff7a2a', '#ffd23a', '#fff'], speed: 120, gravity: -300, life: 0.5 }); if (g.blown <= 0) g.heat = 0.35; return; }
    g.heat = Math.max(0, g.heat - COOL * dt);
    if (g.heat > 0.6 && Math.random() < g.heat * 0.08) g.sweat.push({ x: cx + (Math.random() - 0.5) * hs * 0.6, y: headY - hs * 0.2, t: 0 });
    for (const s of g.sweat) { s.t += dt; s.y += 60 * dt; }
    g.sweat = g.sweat.filter((s) => s.t < 0.8);
  };
  g.down = () => {
    if (g.blown > 0 || g.over) return;
    g.score += 1; g.spoon = 1; g.bowl += 1; g.heat += HEAT_PER * (1 + g.heat * 0.6);
    sfx.slurp(); buzz(5);
    if (g.bowl >= 12) { g.bowl = 0; g.bowls += 1; sfx.coin(); J.pop(cx, h * 0.75, `BOWL ${g.bowls + 1}`, { c: PAL.gold, size: 26 }); }
    if (g.heat >= 1) { g.blown = BLOW; g.heat = 1; sfx.bang(); sfx.sizzle(); buzz([80, 40, 80, 40, 120]); J.shake(14, 0.4); J.flash('#ff6a2a', 0.12); J.pop(cx, headY - hs * 0.9, 'TOO HOT', { c: '#ffd23a', size: 40 }); }
  };
  g.draw = (ctx) => {
    // a tablecloth contest booth
    if (!paintBg(ctx, 'chili', w, h, { dim: 0.12 })) {
      ctx.fillStyle = PAL.red; ctx.fillRect(0, 0, w, h); rays(ctx, cx, h * 0.34, h, { n: 18, a: 'rgba(0,0,0,.18)', b: 'rgba(0,0,0,0)', spin: g.t * 0.05 });
      halftone(ctx, 0, 0, w, h * 0.62, { color: P5.red2, gap: 10, max: 2.6, min: 0.2, dir: 'down', alpha: 0.6 });
    }
    ctx.fillStyle = PAL.ink; for (let i = 0; i < 10; i++) { ctx.beginPath(); ctx.moveTo(i * w / 9 - w / 18, 0); ctx.lineTo(i * w / 9, h * 0.07); ctx.lineTo(i * w / 9 + w / 18, 0); ctx.fill(); }
    ransom(ctx, 'CHILI COOK-OFF', cx, h * 0.14, h * 0.034, { seed: 4 });
    // table with a gingham cloth
    const ty = h * 0.62; ctx.fillStyle = PAL.ink; ctx.fillRect(0, ty - 4, w, h - ty + 4); ctx.fillStyle = PAL.cream; ctx.fillRect(0, ty, w, h - ty);
    ctx.fillStyle = 'rgba(11,11,13,.85)'; for (let x = 0; x < w; x += 28) ctx.fillRect(x, ty, 14, h - ty); ctx.fillStyle = 'rgba(229,22,29,.55)'; for (let y = ty; y < h; y += 28) ctx.fillRect(0, y, w, 14);
    // stacked empty bowls
    for (let i = 0; i < Math.min(g.bowls, 8); i++) { ctx.fillStyle = PAL.cream; ctx.beginPath(); ctx.ellipse(w * 0.14, ty + 20 - i * 9, 30, 10, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.5; ctx.stroke(); }
    // you, getting redder
    const heat = g.blown > 0 ? 1 : g.heat, bob = g.spoon * 6;
    ctx.save(); ctx.translate(cx, headY + bob);
    ctx.drawImage(me.head, -hs / 2, -hs * 0.6, hs, hs * 1.15);
    ctx.globalAlpha = heat * 0.55; ctx.fillStyle = '#ff2a1a'; ctx.beginPath(); ctx.ellipse(0, hs * 0.12, hs * 0.34, hs * 0.38, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    if (g.blown > 0) { for (const sx of [-1, 1]) { const f = 1 + Math.sin(g.t * 30) * 0.15; ctx.fillStyle = '#ff7a2a'; ctx.beginPath(); ctx.moveTo(sx * hs * 0.38, -hs * 0.0); ctx.quadraticCurveTo(sx * hs * 0.62, -hs * 0.25 * f, sx * hs * 0.5, -hs * 0.5 * f); ctx.quadraticCurveTo(sx * hs * 0.42, -hs * 0.2, sx * hs * 0.36, -hs * 0.02); ctx.fill(); } }
    ctx.restore();
    for (const s of g.sweat) { ctx.fillStyle = PAL.cream; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(s.x, s.y - 6); ctx.quadraticCurveTo(s.x + 4, s.y, s.x, s.y + 3.5); ctx.quadraticCurveTo(s.x - 4, s.y, s.x, s.y - 6); ctx.fill(); ctx.stroke(); }
    if (g.blown > 0) { for (let i = 0; i < 6; i++) { const a = g.t * 2 + i; ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(cx + Math.sin(a) * hs * 0.5, headY - hs * 0.8 - ((g.t * 80 + i * 30) % 90), 10 + i, 0, TAU); ctx.fill(); } }
    // the bowl, emptying as you go
    const by = ty + h * 0.08, bw = w * 0.5, fill = 1 - g.bowl / 12;
    const lip = by - 10, bowlHeight = bw * 0.22;
    ctx.beginPath(); ctx.ellipse(cx + 4, by + bowlHeight + 2, bw * 0.46, bw * 0.065, 0, 0, TAU);
    ctx.fillStyle = 'rgba(38,15,24,.65)'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx, lip, bw / 2, bw * 0.14, 0, 0, TAU);
    ctx.fillStyle = '#581624'; ctx.fill(); ctx.strokeStyle = '#341425'; ctx.lineWidth = 4; ctx.stroke();
    ctx.save(); ctx.clip();
    const stewY = lip + (1 - fill) * bw * 0.14;
    ctx.fillStyle = '#bd4627'; ctx.beginPath(); ctx.ellipse(cx, stewY, bw * 0.46, bw * 0.12, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ef8950'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(cx, stewY, bw * 0.42, bw * 0.092, 0, 3.25, 5.75); ctx.stroke();
    for (const p of g.peppers) {
      if (p.y >= fill) continue;
      ctx.save(); ctx.translate(cx + (p.x - 0.5) * bw * 0.6, stewY + (p.y - 0.5) * 12); ctx.rotate(p.a);
      ctx.beginPath(); ctx.moveTo(-8, 3); ctx.quadraticCurveTo(-2, 3, 0, -2); ctx.quadraticCurveTo(5, -6, 8, -1);
      ctx.quadraticCurveTo(4, 7, -8, 3); ctx.closePath();
      ctx.fillStyle = '#f34231'; ctx.strokeStyle = '#652022'; ctx.lineWidth = 1.2; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(7, -2); ctx.lineTo(10, -4); ctx.strokeStyle = '#c3d18a'; ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    ctx.beginPath(); ctx.ellipse(cx, lip, bw / 2, bw * 0.14, 0, Math.PI, 0, true);
    ctx.quadraticCurveTo(cx + bw * 0.43, by + bowlHeight, cx + bw * 0.32, by + bowlHeight);
    ctx.lineTo(cx - bw * 0.32, by + bowlHeight); ctx.quadraticCurveTo(cx - bw * 0.43, by + bowlHeight, cx - bw / 2, lip);
    ctx.closePath();
    ctx.fillStyle = '#c17c53'; ctx.strokeStyle = '#341425'; ctx.lineWidth = 4; ctx.fill(); ctx.stroke();
    ctx.save(); ctx.clip();
    ctx.beginPath(); ctx.moveTo(cx - bw * 0.54, lip); ctx.quadraticCurveTo(cx, by + bowlHeight, cx + bw * 0.52, lip);
    ctx.lineTo(cx + bw * 0.52, lip + 8); ctx.quadraticCurveTo(cx, by + bowlHeight + 12, cx - bw * 0.54, lip + 8); ctx.closePath();
    ctx.fillStyle = '#ffdeaa'; ctx.fill();
    ctx.fillStyle = '#8f4241'; ctx.fillRect(cx - bw * 0.5, by + bowlHeight * 0.8, bw, bowlHeight * 0.2);
    ctx.restore();
    ctx.beginPath(); ctx.ellipse(cx, lip, bw / 2, bw * 0.14, 0, 0, TAU);
    ctx.strokeStyle = '#ffe0b0'; ctx.lineWidth = 2.5; ctx.stroke();
    // The spoon moves along the original bite animation.
    const k = ease.out(g.spoon), sx = cx + bw * 0.3 - k * bw * 0.25, sy = by - 20 - k * (by - headY - hs * 0.05);
    ctx.save(); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 50, sy + 50 - k * 20);
    ctx.strokeStyle = '#342137'; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = '#b4a8aa'; ctx.lineWidth = 5; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(sx, sy, 12, 8, -0.6, 0, TAU);
    ctx.fillStyle = '#e0ccd0'; ctx.strokeStyle = '#342137'; ctx.lineWidth = 2.5; ctx.fill(); ctx.stroke();
    if (g.spoon > 0.2) { ctx.fillStyle = '#ab402b'; ctx.beginPath(); ctx.ellipse(sx, sy - 1, 8, 5, -0.6, 0, TAU); ctx.fill(); }
    ctx.restore();
    // thermometer
    const tx = w - 34, t0 = h * 0.22, t1 = h * 0.58;
    ctx.fillStyle = '#30223a'; roundRect(ctx, tx - 12, t0 - 6, 24, t1 - t0 + 22, 12);
    ctx.fill(); ctx.strokeStyle = '#ffd4a5'; ctx.lineWidth = 2.5; ctx.stroke();
    const hh = (t1 - t0) * clamp(heat, 0, 1), col = heat > 0.8 ? '#f14938' : heat > 0.5 ? '#ff783b' : '#ffba52';
    ctx.fillStyle = col; roundRect(ctx, tx - 6, t1 - hh, 12, hh + 6, 6); ctx.fill();
    ctx.beginPath(); ctx.arc(tx, t1 + 10, 13, 0, TAU); ctx.fill(); ctx.strokeStyle = '#2f1830'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff0b8'; ctx.beginPath(); ctx.ellipse(tx - 3, t1 + 7, 3, 4, 0.35, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffe0b2';
    for (let i = 1; i < 5; i++) ctx.fillRect(tx - 9, t0 + (t1 - t0) * i / 5, 6, 1.5);
    plate(ctx, tx - 18, t0 + 4, 'HOT', { size: 10, align: 'right' });
    if (g.blown > 0) { shout(ctx, `COOLING OFF… ${Math.ceil(g.blown)}`, cx, h * 0.58, h * 0.034, { fill: PAL.cream, shadow: PAL.ink }); }
  };
  return g;
}
