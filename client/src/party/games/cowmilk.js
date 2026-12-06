// Wild Cow Milking: rodeo style. A Holstein tears across the arena; tap when she runs into your rope's reach and you
// mug her. Then milk: squeeze left, right, left (alternate pads) while the temper needle stays out of the red. Squeeze
// in the red and she bucks: milk spills, and the second buck in a row shakes you off. A full bottle (500 ml) is run
// back to the judge for a bonus and the next cow comes in. Score = 2 per ml + 200 per mug + 400 per bottle judged.
import { paintBg } from '../p5/art.js';
import { PAL, TAU, rng, roundRect, sfx, buzz, clamp, cowpoke, offscreen, pad, plate, meter, softShadow } from '../kit.js';
import { cow, cowPatches, arena } from './art.js';
import { rays, slab, hazard } from '../p5/style.js';

const SECS = 30, FULL = 500, REACH = 46;

export function create({ w, h, seed, me, juice: J }) {
  const r = rng(seed);
  const g = { score: 0, over: false, time: SECS, t: 0, phase: 'chase', ml: 0, bottles: 0, temper: 0.2, bucks: 0, last: null, stun: 0, pads: [0, 0], cowN: 0, judge: 0, mugT: 0, lunge: 0, spill: [] };
  const groundY = h * 0.6;
  let bg = null;
  const hero = { x: w * 0.5, y: h * 0.74 };
  let c = null;
  const newCow = () => { g.cowN += 1; c = { x: r() < 0.5 ? -80 : w + 80, y: groundY + r() * h * 0.08, vx: 0, dir: 1, speed: 150 + g.cowN * 22, legs: 0, zig: r() * TAU, patches: cowPatches(seed + g.cowN * 7), turnAt: 0.8 + r() * 1.2, tail: 0, head: 0, buck: 0, kick: 0 }; c.dir = c.x < 0 ? 1 : -1; };
  newCow();
  g.update = (dt) => {
    g.t += dt; g.time = Math.max(0, SECS - g.t); if (g.time <= 0) { g.over = true; return; }
    g.stun = Math.max(0, g.stun - dt); g.lunge = Math.max(0, g.lunge - dt * 2.5);
    g.pads = g.pads.map((v) => Math.max(0, v - dt * 6));
    c.tail += dt * 6; c.buck = Math.max(0, c.buck - dt * 2.4); c.kick = Math.max(0, c.kick - dt * 3);
    if (g.phase === 'chase') {
      c.turnAt -= dt;
      c.x += c.dir * c.speed * dt; c.y += Math.sin(g.t * 2.4 + c.zig) * 40 * dt; c.legs += dt * c.speed * 0.09;
      c.y = clamp(c.y, groundY - 10, groundY + h * 0.1);
      if (c.turnAt <= 0 || (c.dir > 0 && c.x > w + 70) || (c.dir < 0 && c.x < -70)) { c.dir = c.x > w / 2 ? -1 : 1; c.turnAt = 0.9 + r() * 1.4; J.dust(c.x, c.y, 8); }
      // the hero shuffles toward the cow
      hero.x += clamp((c.x - hero.x) * 2.2 * dt, -150 * dt, 150 * dt);
      if (Math.random() < 0.35) J.dust(c.x - c.dir * 40, c.y + 2, 1);
    } else if (g.phase === 'milk') {
      g.mugT += dt;
      g.temper = clamp(g.temper - dt * 0.32 + Math.sin(g.t * 3) * 0.05 * dt, 0.05, 1);
      c.head = 0.4 + Math.sin(g.t * 2) * 0.1;
    } else if (g.phase === 'judge') {
      g.judge -= dt;
      hero.x += (w * 0.86 - hero.x) * dt * 3;
      if (g.judge <= 0) { g.phase = 'chase'; g.ml = 0; g.bucks = 0; g.temper = 0.2; newCow(); hero.x = w * 0.5; }
    }
    for (const s of g.spill) { s.t += dt; }
    g.spill = g.spill.filter((s) => s.t < 1);
  };
  const tryMug = () => {
    if (g.stun > 0 || g.phase !== 'chase') return;
    g.lunge = 1;
    const d = Math.hypot(c.x - hero.x, (c.y - hero.y) * 0.6);
    if (d < REACH + 30) {
      g.phase = 'milk'; g.mugT = 0; g.temper = 0.25; g.bucks = 0; g.last = null; hero.x = c.x - 6; c.x = clamp(c.x, w * 0.3, w * 0.7); hero.x = c.x - 6;
      const quick = Math.max(0, 200); g.score += quick;
      sfx.thud(); sfx.coin(); buzz([20, 30, 20]); J.shake(8); J.burst(c.x, c.y - 40, { n: 18, colors: [PAL.cream, PAL.sand], speed: 260 }); J.pop(w / 2, h * 0.3, 'MUGGED!', { c: PAL.gold, size: 38 });
    } else { g.stun = 0.55; sfx.whoosh(); J.dust(hero.x, hero.y, 10); J.pop(hero.x, hero.y - 110, 'MISSED', { c: PAL.sand, size: 22 }); buzz(8); }
  };
  const squeeze = (side) => {
    if (g.phase !== 'milk') return;
    g.pads[side] = 1;
    if (g.last === side) { g.temper = clamp(g.temper + 0.12, 0, 1); sfx.bad(); return; }
    g.last = side;
    if (g.temper > 0.78) {
      g.bucks += 1; c.buck = 1; c.kick = 1; const lost = Math.min(g.ml, 80); g.ml -= lost; g.score = Math.max(0, g.score - lost * 2);
      g.spill.push({ x: w * 0.5, y: h * 0.52, t: 0 }); sfx.thud(); buzz([40, 30, 40]); J.shake(12); J.pop(w / 2, h * 0.28, 'BUCKED!', { c: PAL.red, size: 34 });
      J.burst(w * 0.52, h * 0.55, { n: 16, colors: ['#fffdf5', '#f4efe6'], speed: 260, shape: 'drop', size: 6 });
      g.temper = 0.45;
      if (g.bucks >= 2) { g.phase = 'chase'; c.dir = c.x > w / 2 ? 1 : -1; c.turnAt = 1.4; g.stun = 0.8; J.pop(w / 2, h * 0.36, 'SHE GOT LOOSE', { c: PAL.cream, size: 22 }); }
      return;
    }
    g.bucks = 0;
    const add = 18 + Math.round((1 - g.temper) * 10);
    g.ml = Math.min(FULL, g.ml + add); g.score += add * 2; g.temper = clamp(g.temper + 0.085, 0, 1);
    sfx.slurp(); buzz(6);
    J.burst(w * 0.47 + (side ? 12 : -12), h * 0.57, { n: 4, colors: ['#ffffff', '#fff8ea'], speed: 120, angle: Math.PI / 2, spread: 0.6, size: 4, shape: 'drop', gravity: 900, life: 0.4 });
    if (g.ml >= FULL) { g.phase = 'judge'; g.judge = 1.3; g.bottles += 1; g.score += 400; sfx.win(); buzz([30, 40, 60]); J.pop(w / 2, h * 0.3, 'FULL BOTTLE +400', { c: PAL.gold, size: 30 }); J.burst(w / 2, h * 0.4, { n: 30, colors: [PAL.gold, PAL.cream, PAL.clay], speed: 320 }); }
  };
  g.down = (x, y) => { if (g.phase === 'chase') tryMug(); else if (g.phase === 'milk') squeeze(x < w / 2 ? 0 : 1); };
  g.key = (k, down) => { if (!down) return; if (g.phase === 'chase' && (k === ' ' || k === 'Enter')) tryMug(); if (k === 'ArrowLeft' || k === 'f') squeeze(0); if (k === 'ArrowRight' || k === 'j') squeeze(1); };
  g.progress = null;

  const bottle = (ctx, x, y, s, k) => {
    // a glass milk bottle with a cap: the milk level has a meniscus and a highlight
    ctx.save(); ctx.translate(x, y);
    softShadow(ctx, 0, 2, s * 0.4, s * 0.08, 0.35);
    const path = () => { ctx.beginPath(); ctx.moveTo(-s * 0.32, 0); ctx.lineTo(-s * 0.32, -s * 0.9); ctx.quadraticCurveTo(-s * 0.32, -s * 1.15, -s * 0.15, -s * 1.25); ctx.lineTo(-s * 0.15, -s * 1.5); ctx.lineTo(s * 0.15, -s * 1.5); ctx.lineTo(s * 0.15, -s * 1.25); ctx.quadraticCurveTo(s * 0.32, -s * 1.15, s * 0.32, -s * 0.9); ctx.lineTo(s * 0.32, 0); ctx.closePath(); };
    path(); ctx.fillStyle = 'rgba(220,240,255,.28)'; ctx.fill();
    ctx.save(); path(); ctx.clip();
    const top = -s * 1.45 * k;
    const mg = ctx.createLinearGradient(-s * 0.3, 0, s * 0.3, 0); mg.addColorStop(0, '#f6f2ea'); mg.addColorStop(0.4, '#ffffff'); mg.addColorStop(1, '#e3ddd2');
    ctx.fillStyle = mg; ctx.fillRect(-s, top, s * 2, -top + 2);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(0, top, s * 0.32, s * 0.05, 0, 0, TAU); ctx.fill();
    ctx.restore();
    path(); ctx.strokeStyle = 'rgba(29,19,12,.75)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.55)'; roundRect(ctx, -s * 0.24, -s * 0.95, s * 0.07, s * 0.8, s * 0.035); ctx.fill();
    ctx.fillStyle = PAL.red; roundRect(ctx, -s * 0.18, -s * 1.62, s * 0.36, s * 0.14, s * 0.04); ctx.fill();
        ctx.restore();
  };

  g.draw = (ctx) => {
    if (!paintBg(ctx, 'cowmilk', w, h, { dim: 0.12 })) { bg ||= offscreen(w, h, (x) => arena(x, w, h, { seed: 5 })); ctx.drawImage(bg, 0, 0, w, h); }
    if (g.phase === 'chase' || g.phase === 'judge') {
      // the rope's reach ring around you, glowing when she's inside it
      const inReach = Math.hypot(c.x - hero.x, (c.y - hero.y) * 0.6) < REACH + 30 && g.phase === 'chase';
      ctx.save(); ctx.strokeStyle = inReach ? PAL.red : 'rgba(255,255,255,.6)'; ctx.lineWidth = inReach ? 4 : 2; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -g.t * 30;
      ctx.beginPath(); ctx.ellipse(hero.x, hero.y - 6, REACH + 30, (REACH + 30) * 0.42, 0, 0, TAU); ctx.stroke(); ctx.restore();
      const order = c.y < hero.y ? ['cow', 'hero'] : ['hero', 'cow'];
      for (const o of order) {
        if (o === 'cow') cow(ctx, c.x, c.y, 128, { patches: c.patches, legs: c.legs, flip: c.dir < 0, tail: c.tail, eyes: 'mad', head: 0.1 });
        else cowpoke(ctx, me.head, hero.x, hero.y, 118, me.color, { legs: g.t * 12, arm: g.lunge ? 0.2 : 1.6, lean: g.lunge * 0.4 * (c.x > hero.x ? 1 : -1), flip: c.x < hero.x });
      }
      if (g.phase === 'judge') { plate(ctx, w / 2, h * 0.18, `Bottle ${g.bottles} judged · next cow`, { size: 13 }); }
      else plate(ctx, w / 2, h * 0.9, inReach ? 'NOW! Tap to mug her' : 'Tap when she runs into your rope', { size: 13, bg: inReach ? PAL.red : PAL.ink });
    } else {
      // milking: a close-up. The cow stands side-on, you're crouched at the flank, the bottle catches the stream.
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(0, 0, w, h); ctx.restore();
      // a spotlight on the action
      const sl = ctx.createRadialGradient(w * 0.45, h * 0.58, 10, w * 0.45, h * 0.58, w * 0.7); sl.addColorStop(0, 'rgba(229,22,29,.28)'); sl.addColorStop(1, 'rgba(229,22,29,0)'); ctx.fillStyle = sl; ctx.fillRect(0, 0, w, h); rays(ctx, w * 0.45, h * 0.58, w, { n: 16, a: 'rgba(255,255,255,.05)', b: 'rgba(255,255,255,0)', spin: g.t * 0.1 });
      const cs = w * 0.58, cx = w * 0.46, cy = h * 0.64, u = cs / 100;
      cow(ctx, cx, cy, cs, { patches: c.patches, legs: 0, buck: c.buck, kick: c.kick, tail: c.tail, eyes: g.temper > 0.7 ? 'mad' : 'open', head: c.head });
      const bx = cx - 10 * u, by = cy + 18, teatY = cy - 13 * u;
      // milk streams on a squeeze, from the teats into the bottle's neck
      for (let i = 0; i < 2; i++) if (g.pads[i] > 0.3) { ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(bx + (i ? 4 : -6) * u, teatY); ctx.quadraticCurveTo(bx + (i ? 2 : -3) * u, teatY + 6, bx, by - 30 * 1.5); ctx.stroke(); }
      bottle(ctx, bx, by, 30, g.ml / FULL);
      cowpoke(ctx, me.head, w * 0.15, h * 0.7, 132, me.color, { arm: 0.5 + g.pads[0] * 0.4, legs: 0, lean: 0.2 });
      // temper meter: green, amber, red, with a needle
      const mx = w * 0.12, my = h * 0.17, mw = w * 0.76;
      ctx.save();
      slab(ctx, w * 0.06, h * 0.125, w * 0.88, h * 0.165, { skew: 10, fill: PAL.ink, stroke: PAL.cream, lw: 2, shadow: PAL.red });
      const tg = ctx.createLinearGradient(mx, 0, mx + mw, 0); tg.addColorStop(0, '#ffffff'); tg.addColorStop(0.55, '#ffffff'); tg.addColorStop(0.7, '#ff9f1c'); tg.addColorStop(0.78, '#ff9f1c');
      ctx.fillStyle = 'rgba(29,19,12,.55)'; roundRect(ctx, mx - 4, my - 4, mw + 8, 22, 11); ctx.fill();
      ctx.fillStyle = tg; roundRect(ctx, mx, my, mw, 14, 7); ctx.fill(); ctx.save(); roundRect(ctx, mx, my, mw, 14, 7); ctx.clip(); hazard(ctx, mx + mw * 0.78, my, mw * 0.22, 14, {}); ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,.35)'; roundRect(ctx, mx + 2, my + 1.5, mw - 4, 4, 2); ctx.fill();
      const nx = mx + mw * g.temper; ctx.fillStyle = PAL.cream; ctx.beginPath(); ctx.moveTo(nx, my + 16); ctx.lineTo(nx - 7, my + 28); ctx.lineTo(nx + 7, my + 28); ctx.fill(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = PAL.cream; ctx.font = '700 11px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('HER TEMPER', mx, my - 9); ctx.textAlign = 'right'; ctx.fillText(g.bucks ? 'ONE MORE BUCK AND SHE BOLTS' : 'STAY OUT OF THE STRIPES', mx + mw, my - 9);
      ctx.restore();
      meter(ctx, w * 0.12, h * 0.255, w * 0.76, 10, g.ml / FULL, { color: PAL.cream, label: `Bottle ${g.bottles + 1} · ${Math.round(g.ml)} / ${FULL} ml`, track: 'rgba(255,255,255,.14)' });
      for (let i = 0; i < 2; i++) pad(ctx, i ? w * 0.53 : w * 0.05, h * 0.8, w * 0.42, h * 0.13, { color: i ? PAL.cream : PAL.clay, label: i ? 'R' : 'L', sub: 'SQUEEZE', press: g.pads[i], dim: g.last === i });
    }
    for (const s of g.spill) { ctx.globalAlpha = 1 - s.t; ctx.fillStyle = '#fffdf5'; ctx.beginPath(); ctx.ellipse(s.x, h * 0.67, 30 + s.t * 50, 6 + s.t * 6, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
  };
  return g;
}
