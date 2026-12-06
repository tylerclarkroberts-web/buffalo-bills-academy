// Wild Cow Milking, hard mode. Two phases, and the cow fights you through both.
// PHASE 1 · GRAB: a wild Holstein zigzags round the pen, rears and sprints. Press and HOLD on her when she is in reach (not
//   while she is rearing). Once you have her, keep holding while she tries to shake you off: when the arrow shows which way
//   she is pulling, swipe the OTHER way (arrow keys on a keyboard) or your grip stamina bleeds out and she throws you.
//   Hold her about three seconds and she settles. Letting go or being thrown means re-grabbing her.
// PHASE 2 · MILK: squeeze L, R, L, R on the beat as the markers reach the ring. Off the beat, the wrong side, or a squeeze
//   while she kicks spills milk and builds her strain; miss beats and she gets cranky. Full strain and she breaks free:
//   some milk is lost and it is back to the grab. A full 600 ml bottle goes to the judge and a faster cow comes in.
// Score = 3 a millilitre in the bottle + 40 a second you keep her held + 250 a bottle judged.
import { paintBg } from '../p5/art.js';
import { PAL, TAU, rng, roundRect, sfx, buzz, clamp, cowpoke, offscreen, pad, plate, meter, softShadow } from '../kit.js';
import { cow, cowPatches, arena } from './art.js';
import { rays, slab, hazard, P5 } from '../p5/style.js';

const SECS = 40, FULL = 600, REACH = 50, SETTLE = 2.8;

export function create({ w, h, seed, me, juice: J }) {
  const r = rng(seed);
  const g = { score: 0, over: false, time: SECS, t: 0, phase: 'grab', ml: 0, bottles: 0, cowN: 0, grip: false, stam: 0, settle: 0, gripT: 0, strain: 0, stun: 0, streak: 0, perfect: 0, grabs: 0, thrown: 0, breaks: 0, judge: 0, lunge: 0, pads: [0, 0], spill: [], shakeDir: 0, shakeWarn: 0, shaking: 0, braced: 0, beats: [], kicks: [], kickMsg: 0 };
  const groundY = h * 0.6;
  let bg = null;
  const hero = { x: w * 0.5, y: h * 0.74 };
  let c = null, held = false, lastBraceX = 0, ms0 = 0;
  const newCow = () => { g.cowN += 1; c = { x: r() < 0.5 ? -60 : w + 60, y: groundY + r() * h * 0.08, dir: 1, speed: 230 + g.cowN * 28, legs: 0, patches: cowPatches(seed + g.cowN * 7), turnAt: 0.5, mode: 'run', mt: 0, vy: 0, tail: 0, head: 0, buck: 0, kick: 0, sprint: 0, warn: 0, nextBuck: 2 + r() * 1.5, nextSprint: 1.5 + r() * 1.2 }; c.dir = c.x < 0 ? 1 : -1; };
  newCow();
  const say = (text, col = PAL.cream, size = 26, y = 0.3) => J.pop(w / 2, h * y, text, { c: col, size });
  const release = (thrown) => {
    g.grip = false; g.shaking = 0; g.shakeWarn = 0; g.shakeDir = 0;
    if (thrown) { g.thrown += 1; g.stun = 0.9; g.settle *= 0.5; c.mode = 'run'; c.sprint = 0.9; c.dir = c.x > w / 2 ? -1 : 1; sfx.thud(); buzz([60, 30, 60]); J.shake(14); say('THROWN OFF!', PAL.red, 32); J.burst(hero.x, hero.y - 40, { n: 14, colors: [PAL.cream, PAL.sand], speed: 260 }); }
  };
  const tryGrab = () => {
    if (g.phase !== 'grab' || g.grip || g.stun > 0) return;
    g.lunge = 1;
    const d = Math.hypot(c.x - hero.x, (c.y - hero.y) * 0.6);
    if (d < REACH + 8 && !(c.mode === 'buck' && c.mt < 0.3)) {
      g.grip = true; g.grabs += 1; g.stam = g.cowN === 1 && g.grabs === 1 ? 0.85 : 0.75; g.braced = 0; g.shakeIn = 0.7 + r() * 0.5; lastBraceX = hero.x;
      sfx.thud(); sfx.coin(); buzz([20, 30, 20]); J.shake(8); J.burst(c.x, c.y - 40, { n: 14, colors: [PAL.cream, PAL.sand], speed: 240 }); say('GOT HER!', PAL.gold, 30);
    } else if (d < REACH + 8) { g.stun = 0.6; sfx.bad(); say('TOO WILD', PAL.sand, 20); } else { g.stun = 0.45; sfx.whoosh(); J.dust(hero.x, hero.y, 10); J.pop(hero.x, hero.y - 110, 'MISSED', { c: PAL.sand, size: 20 }); buzz(8); }
  };
  const brace = (dir) => {
    if (!g.grip || g.phase !== 'grab') return;
    if (g.shakeDir && (g.shakeWarn > 0 || g.shaking > 0)) {
      if (dir === -g.shakeDir) { if (g.braced <= 0) { g.stam = clamp(g.stam + 0.12, 0, 1); sfx.coin(); J.pop(hero.x, hero.y - 130, 'BRACED', { c: PAL.teal, size: 18 }); } g.braced = 0.45; }
      else { g.stam = Math.max(0, g.stam - 0.12); sfx.bad(); }
    } else { g.stam = Math.max(0, g.stam - 0.04); } // flailing for nothing wastes grip
  };
  // ---- the beat track (milk phase)
  const period = () => clamp(0.56 - (g.ml / FULL) * 0.12 - g.cowN * 0.012, 0.38, 0.56);
  const startMilk = () => {
    g.phase = 'milk'; g.strain = Math.max(0, g.strain * 0.4); g.grip = false; g.shaking = g.shakeWarn = 0; g.beats = []; g.kicks = []; g.kickMsg = 0; g.streak = 0;
    ms0 = g.t + 1.2; g.beats.push({ t: ms0, side: 0, done: false, k: 0 }); g.kicks.push({ t: ms0 + 3.8 + r() * 1.5 });
    say('SHE IS HELD · MILK ON THE BEAT', PAL.gold, 20, 0.24); sfx.win(); buzz([20, 30, 40]);
  };
  const kickAt = (t) => g.kicks.find((k) => t >= k.t && t <= k.t + 1.05);
  const feed = () => {
    while (g.beats[g.beats.length - 1].t < g.t + 2.2) {
      const l = g.beats[g.beats.length - 1], t = l.t + period();
      while (g.kicks[g.kicks.length - 1].t < t + 3) g.kicks.push({ t: g.kicks[g.kicks.length - 1].t + 3.4 + r() * 2.2 });
      g.beats.push({ t, side: (l.side + 1) % 2, done: false, k: l.k + 1 });
    }
    g.beats = g.beats.filter((b) => b.t > g.t - 0.6); g.kicks = g.kicks.filter((k) => k.t + 1.2 > g.t);
  };
  const spill = (lost, why, strain) => {
    lost = Math.min(g.ml, lost); g.ml -= lost; g.strain = clamp(g.strain + strain, 0, 1.2); g.streak = 0; c.buck = 0.8;
    g.spill.push({ x: w * 0.5, y: h * 0.52, t: 0 }); sfx.thud(); buzz([40, 30, 40]); J.shake(10); say(why, PAL.red, 26, 0.34);
    J.burst(w * 0.52, h * 0.55, { n: 14, colors: ['#fffdf5', '#f4efe6'], speed: 260, shape: 'drop', size: 6 });
    if (g.strain >= 1) { g.breaks += 1; g.phase = 'grab'; g.ml = Math.round(g.ml * 0.65); g.settle = 0; g.grip = false; g.stun = 1.0; c.mode = 'run'; c.sprint = 1.4; c.dir = c.x > w / 2 ? 1 : -1; c.nextBuck = 2; say('SHE BROKE FREE!', PAL.red, 34, 0.3); J.flash('#ffffff', 0.12); }
  };
  const squeeze = (side) => {
    if (g.phase !== 'milk') return;
    g.pads[side] = 1;
    if (g.t < ms0 - 0.3) return;
    const k = kickAt(g.t);
    if (k && g.t > k.t + 0.4) { spill(60, 'HOOF!', 0.25); return; }
    const b = g.beats.filter((q) => !q.done && Math.abs(q.t - g.t) < 0.17 && !kickAt(q.t)).sort((p, q) => Math.abs(p.t - g.t) - Math.abs(q.t - g.t))[0];
    if (!b) { spill(18, 'OFF BEAT', 0.1); return; }
    b.done = true;
    if (b.side !== side) { spill(28, 'WRONG SIDE', 0.14); return; }
    const d = Math.abs(b.t - g.t), perfect = d < 0.075; g.streak += 1;
    const add = perfect ? 15 : 9, bonus = g.streak % 8 === 0 ? 20 : 0;
    g.ml = Math.min(FULL, g.ml + add + bonus); g.strain = Math.max(0, g.strain - (perfect ? 0.025 : 0.005)); if (perfect) g.perfect += 1;
    sfx.slurp(); buzz(6);
    J.burst(w * 0.47 + (side ? 12 : -12), h * 0.57, { n: perfect ? 6 : 3, colors: ['#ffffff', '#fff8ea'], speed: 120, angle: Math.PI / 2, spread: 0.6, size: 4, shape: 'drop', gravity: 900, life: 0.4 });
    if (bonus) J.pop(w / 2, h * 0.36, `x${g.streak} STREAK +${bonus}`, { c: PAL.gold, size: 20 });
    else if (perfect && g.streak % 4 === 0) J.pop(w / 2, h * 0.36, 'PERFECT', { c: PAL.teal, size: 18 });
    if (g.ml >= FULL) { g.phase = 'judge'; g.judge = 1.5; g.bottles += 1; g.ml = FULL; sfx.win(); buzz([30, 40, 60]); say('FULL BOTTLE +250', PAL.gold, 30); J.burst(w / 2, h * 0.4, { n: 30, colors: [PAL.gold, PAL.cream, PAL.clay], speed: 320 }); }
  };

  g.update = (dt) => {
    g.t += dt; g.time = Math.max(0, SECS - g.t); if (g.time <= 0) { g.over = true; return; }
    g.stun = Math.max(0, g.stun - dt); g.lunge = Math.max(0, g.lunge - dt * 2.5); g.braced = Math.max(0, g.braced - dt);
    g.pads = g.pads.map((v) => Math.max(0, v - dt * 6));
    c.tail += dt * 6; c.buck = Math.max(0, c.buck - dt * 2.4); c.kick = Math.max(0, c.kick - dt * 3);
    if (g.phase === 'grab') {
      // ---- the cow: zigzags, rears, sprints. Slower, and tugging, while somebody is hanging off her.
      c.sprint = Math.max(0, c.sprint - dt); c.warn = Math.max(0, c.warn - dt);
      const sp = c.speed * (c.sprint > 0 ? 2.1 : 1) * (g.grip ? 0.45 : 1);
      if (c.mode === 'run') {
        c.turnAt -= dt; c.nextBuck -= dt; c.nextSprint -= dt;
        c.x += c.dir * sp * dt; c.legs += dt * sp * 0.09; c.vy += ((Math.sin(g.t * 3.1 + g.cowN) * 150) - c.vy) * dt * 4; c.y = clamp(c.y + c.vy * dt, groundY - 10, groundY + h * 0.1);
        if (c.turnAt <= 0 || (c.dir > 0 && c.x > w + 40) || (c.dir < 0 && c.x < -40)) { c.dir = (c.x > w * 0.5 ? -1 : 1) * (r() < 0.82 ? 1 : -1); c.turnAt = 0.45 + r() * 0.55; if (!g.grip) J.dust(c.x, c.y, 6); }
        if (c.nextSprint <= 0 && !c.sprint && !c.warn) { c.warn = 0.4; c.nextSprint = 2.2 + r() * 1.6; }
        if (c.warn > 0 && c.warn < 0.05) { c.sprint = 0.7; c.dir = hero.x > c.x ? 1 : -1; if (r() < 0.5) c.dir *= -1; sfx.whoosh(); }
        if (c.nextBuck <= 0) { c.mode = 'buck'; c.mt = 0; c.nextBuck = 2.2 + r() * 1.6 - Math.min(1, g.cowN * 0.15); c.buck = 1; }
        if (Math.random() < 0.3) J.dust(c.x - c.dir * 40, c.y + 2, 1);
      } else if (c.mode === 'buck') {
        c.mt += dt; c.buck = Math.max(c.buck, 0.9 * Math.abs(Math.sin(c.mt * 11))); c.kick = Math.abs(Math.sin(c.mt * 9)); if (c.mt > 0.8) c.mode = 'run';
        if (g.grip && c.mt < 0.1) { g.stam = Math.max(0, g.stam - 0.14); say('SHE BUCKS', PAL.sand, 16, 0.4); }
      }
      // the hero chases a step slower than she runs; she is easiest to catch when she turns or rears
      const hs = 195 + g.cowN * 6;
      if (g.grip) { hero.x += (c.x - c.dir * 34 - hero.x) * Math.min(1, dt * 14); hero.y += (c.y - hero.y) * Math.min(1, dt * 8); }
      else { hero.x += clamp((c.x - hero.x) * 2.4 * dt, -hs * dt, hs * dt); hero.y += clamp((c.y - hero.y) * 1.6 * dt, -70 * dt, 70 * dt); }
      // ---- gripped: hold on while she tries to shake you off
      if (g.grip) {
        if (!held) release(false);
        else {
          g.gripT += dt; g.settle += dt; g.stam -= dt * (0.1 + g.cowN * 0.01);
          if (g.shakeWarn > 0) { g.shakeWarn -= dt; if (g.shakeWarn <= 0) { g.shaking = 0.75; c.kick = 1; sfx.thud(); } }
          else if (g.shaking > 0) { g.shaking -= dt; if (g.braced <= 0) g.stam -= dt * (0.8 + g.cowN * 0.08); if (g.shaking <= 0) { g.shakeDir = 0; g.shakeIn = 0.9 + r() * 0.9; if (g.braced > 0) g.settle += 0.25; } if (Math.random() < 0.5) J.dust(hero.x, hero.y, 1); }
          else { g.shakeIn -= dt; if (g.shakeIn <= 0) { g.shakeDir = r() < 0.5 ? -1 : 1; g.shakeWarn = 0.4; } }
          if (g.stam <= 0) release(true);
          else if (g.settle >= SETTLE + g.cowN * 0.15) startMilk();
        }
      }
    } else if (g.phase === 'milk') {
      feed();
      g.strain = Math.max(0, g.strain - dt * 0.035);
      c.head = 0.4 + Math.sin(g.t * 2) * 0.1;
      for (const b of g.beats) if (!b.done && b.t < g.t - 0.17 && g.t > ms0 - 0.3) { b.done = true; if (!kickAt(b.t)) { g.streak = 0; g.strain = clamp(g.strain + 0.05, 0, 1.2); g.missed = (g.missed || 0) + 1; } }
      for (const k of g.kicks) if (!k.fired && g.t > k.t + 0.45) { k.fired = true; c.kick = 1; c.buck = 1; sfx.thud(); J.shake(6); }
      if (g.strain >= 1) spill(0, 'TOO CRANKY', 0);
    } else if (g.phase === 'judge') {
      g.judge -= dt; hero.x += (w * 0.86 - hero.x) * dt * 3;
      if (g.judge <= 0) { g.phase = 'grab'; g.ml = 0; g.settle = 0; g.strain = 0; newCow(); hero.x = w * 0.5; hero.y = h * 0.74; }
    }
    for (const s of g.spill) { s.t += dt; }
    g.spill = g.spill.filter((s) => s.t < 1);
    g.score = Math.round((g.bottles * FULL + (g.phase === 'judge' ? 0 : g.ml)) * 3 + g.gripT * 40 + g.bottles * 250);
  };
  g.down = (x, y) => { if (g.phase === 'grab') { held = true; lastBraceX = x; tryGrab(); } else if (g.phase === 'milk') squeeze(x < w / 2 ? 0 : 1); };
  g.move = (x) => { if (g.phase !== 'grab' || !held || !g.grip) return; if (Math.abs(x - lastBraceX) > 36) { brace(x > lastBraceX ? 1 : -1); lastBraceX = x; } };
  g.up = () => { held = false; };
  g.key = (k, down) => {
    if (k === ' ' || k === 'Enter') { if (g.phase === 'grab') { if (down) { held = true; tryGrab(); } else held = false; } return; }
    if (!down) return;
    const dir = k === 'ArrowLeft' || k === 'f' || k === 'a' ? -1 : k === 'ArrowRight' || k === 'j' || k === 'd' ? 1 : 0;
    if (!dir) return;
    if (g.phase === 'grab') brace(dir); else squeeze(dir < 0 ? 0 : 1);
  };
  g.progress = null;
  g.peek = () => ({ cx: c.x, cy: c.y, hx: hero.x, hy: hero.y, mode: c.mode, phase: g.phase, grip: g.grip, shakeDir: g.shakeDir, shakeWarn: g.shakeWarn, shaking: g.shaking, beats: g.beats.map((b) => ({ t: b.t, side: b.side, k: b.k, done: b.done, kick: !!kickAt(b.t) })), now: g.t, w, h, reach: REACH + 8, buckT: c.mt, warn: c.warn });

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

  const arrow = (ctx, cx, cy, sz, dir, col) => {
    ctx.save(); ctx.fillStyle = col; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3; ctx.beginPath(); const d = dir;
    ctx.moveTo(cx + d * sz, cy); ctx.lineTo(cx - d * sz * 0.3, cy - sz); ctx.lineTo(cx - d * sz * 0.3, cy - sz * 0.4); ctx.lineTo(cx - d * sz, cy - sz * 0.4); ctx.lineTo(cx - d * sz, cy + sz * 0.4); ctx.lineTo(cx - d * sz * 0.3, cy + sz * 0.4); ctx.lineTo(cx - d * sz * 0.3, cy + sz); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  };
  g.draw = (ctx) => {
    if (!paintBg(ctx, 'cowmilk', w, h, { dim: 0.12 })) { bg ||= offscreen(w, h, (x) => arena(x, w, h, { seed: 5 })); ctx.drawImage(bg, 0, 0, w, h); }
    if (g.phase === 'grab' || g.phase === 'judge') {
      // the grab ring around you, glowing when she is inside it
      const inReach = Math.hypot(c.x - hero.x, (c.y - hero.y) * 0.6) < REACH + 8 && g.phase === 'grab' && !g.grip && c.mode !== 'buck';
      ctx.save(); ctx.strokeStyle = g.grip ? PAL.teal : inReach ? PAL.red : 'rgba(255,255,255,.6)'; ctx.lineWidth = inReach || g.grip ? 4 : 2; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -g.t * 30;
      ctx.beginPath(); ctx.ellipse(hero.x, hero.y - 6, REACH + 8, (REACH + 8) * 0.42, 0, 0, TAU); ctx.stroke(); ctx.restore();
      const order = c.y < hero.y ? ['cow', 'hero'] : ['hero', 'cow'];
      for (const o of order) {
        if (o === 'cow') cow(ctx, c.x, c.y, 128, { patches: c.patches, legs: c.legs, flip: c.dir < 0, tail: c.tail, eyes: 'mad', head: 0.1, buck: c.buck, kick: c.kick });
        else cowpoke(ctx, me.head, hero.x + (g.shaking > 0 ? Math.sin(g.t * 60) * 5 : 0), hero.y, 118, me.color, { legs: g.grip ? 0 : g.t * 12, arm: g.grip ? 0.2 : g.lunge ? 0.2 : 1.6, lean: g.grip ? 0.3 * (c.dir > 0 ? 1 : -1) + (g.shaking > 0 ? g.shakeDir * 0.35 : 0) : g.lunge * 0.4 * (c.x > hero.x ? 1 : -1), flip: c.x < hero.x });
      }
      if (c.warn > 0) { ctx.save(); ctx.globalAlpha = 0.6 + Math.sin(g.t * 40) * 0.3; hazard(ctx, c.x - 60, c.y - 150, 120, 8, {}); ctx.restore(); }
      // HUD: grip stamina + how settled she is, and which way she is pulling
      const mx = w * 0.08, mw = w * 0.84;
      slab(ctx, w * 0.05, h * 0.125, w * 0.9, h * 0.15, { skew: 8, fill: PAL.ink, stroke: PAL.cream, lw: 2, shadow: PAL.red });
      meter(ctx, mx, h * 0.17, mw, 9, g.grip ? g.stam : 0, { color: g.stam < 0.3 ? PAL.red : PAL.teal, label: g.grip ? 'GRIP' : 'GRIP · grab her first', track: 'rgba(255,255,255,.14)' });
      meter(ctx, mx, h * 0.225, mw, 9, clamp(g.settle / (SETTLE + g.cowN * 0.15), 0, 1), { color: PAL.gold, label: `SETTLING HER · COW ${g.cowN}`, track: 'rgba(255,255,255,.14)' });
      if (g.grip && (g.shakeWarn > 0 || g.shaking > 0)) {
        const pulling = g.shaking > 0, sz = w * 0.08; arrow(ctx, w / 2 + g.shakeDir * w * 0.22, h * 0.43, sz, g.shakeDir, pulling ? PAL.red : P5.gold);
        arrow(ctx, w / 2 - g.shakeDir * w * 0.22, h * 0.43, sz * 0.75, -g.shakeDir, g.braced > 0 ? PAL.teal : 'rgba(255,255,255,.55)');
        plate(ctx, w / 2, h * 0.34, g.braced > 0 ? 'BRACED' : pulling ? 'SWIPE THE OTHER WAY!' : 'SHE IS ABOUT TO PULL', { size: 13, bg: g.braced > 0 ? PAL.teal : PAL.red, fg: g.braced > 0 ? PAL.ink : PAL.paper });
      }
      if (g.phase === 'judge') plate(ctx, w / 2, h * 0.36, `Bottle ${g.bottles} judged · next cow is faster`, { size: 13 });
      else plate(ctx, w / 2, h * 0.9, g.stun > 0 ? 'Winded…' : g.grip ? (w < 500 ? 'HOLD · swipe opposite' : 'HOLD · swipe against her pull') : inReach ? 'NOW! press and HOLD' : c.mode === 'buck' ? 'She is rearing: wait' : (w < 500 ? 'Press and hold when close' : 'Press and hold when she is in reach'), { size: 12, bg: g.grip ? PAL.teal : inReach ? PAL.red : PAL.ink, fg: g.grip ? PAL.ink : PAL.paper });
    } else {
      // milking: a close-up. The cow stands side-on, you crouch at the flank, the bottle catches the stream.
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(0, 0, w, h); ctx.restore();
      const sl = ctx.createRadialGradient(w * 0.45, h * 0.58, 10, w * 0.45, h * 0.58, w * 0.7); sl.addColorStop(0, 'rgba(229,22,29,.28)'); sl.addColorStop(1, 'rgba(229,22,29,0)'); ctx.fillStyle = sl; ctx.fillRect(0, 0, w, h); rays(ctx, w * 0.45, h * 0.58, w, { n: 16, a: 'rgba(255,255,255,.05)', b: 'rgba(255,255,255,0)' });
      const cs = w * 0.52, cx = w * 0.46, cy = h * 0.58, u = cs / 100;
      const kick = kickAt(g.t + 0.0), warnK = g.kicks.find((k) => g.t >= k.t - 0.1 && g.t < k.t + 1.05);
      cow(ctx, cx, cy, cs, { patches: c.patches, legs: 0, buck: c.buck, kick: c.kick, tail: c.tail, eyes: g.strain > 0.6 ? 'mad' : 'open', head: c.head });
      const bx = cx - 10 * u, by = cy + 18, teatY = cy - 13 * u;
      for (let i = 0; i < 2; i++) if (g.pads[i] > 0.3) { ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(bx + (i ? 4 : -6) * u, teatY); ctx.quadraticCurveTo(bx + (i ? 2 : -3) * u, teatY + 6, bx, by - 30 * 1.5); ctx.stroke(); }
      bottle(ctx, bx, by, 30, g.ml / FULL);
      cowpoke(ctx, me.head, w * 0.15, h * 0.66, 120, me.color, { arm: 0.5 + g.pads[0] * 0.4, legs: 0, lean: 0.2 });
      // strain meter and bottle
      slab(ctx, w * 0.06, h * 0.125, w * 0.88, h * 0.165, { skew: 10, fill: PAL.ink, stroke: PAL.cream, lw: 2, shadow: PAL.red });
      meter(ctx, w * 0.12, h * 0.165, w * 0.76, 9, clamp(g.strain, 0, 1), { color: g.strain > 0.65 ? PAL.red : '#ff9f1c', label: g.strain > 0.65 ? 'HER STRAIN · ONE MORE AND SHE BOLTS' : 'HER STRAIN', track: 'rgba(255,255,255,.14)' });
      meter(ctx, w * 0.12, h * 0.235, w * 0.76, 9, g.ml / FULL, { color: PAL.cream, label: `Bottle ${g.bottles + 1} · ${Math.round(g.ml)} / ${FULL} ml`, track: 'rgba(255,255,255,.14)' });
      // the beat track: markers slide to the ring; hit the side shown as one lands on it
      const ty = h * 0.735, zx = w / 2, pxs = w * 0.36;
      ctx.save(); ctx.fillStyle = 'rgba(11,11,13,.78)'; roundRect(ctx, w * 0.05, ty - 24, w * 0.9, 48, 24); ctx.fill(); ctx.strokeStyle = PAL.cream; ctx.lineWidth = 2; ctx.stroke(); ctx.clip();
      if (warnK) { ctx.fillStyle = 'rgba(229,22,29,.4)'; ctx.fillRect(w * 0.05, ty - 24, w * 0.9, 48); }
      for (const b of g.beats) {
        const bxp = zx + (b.t - g.t) * pxs; if (bxp < w * 0.04 || bxp > w * 0.96) continue;
        const sk = kickAt(b.t); ctx.globalAlpha = b.done ? 0.2 : 1; ctx.fillStyle = sk ? '#5a0a0e' : b.side ? PAL.cream : PAL.clay; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(bxp, ty, 15, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = sk ? PAL.cream : b.side ? PAL.ink : PAL.paper; ctx.font = '800 15px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(sk ? '✕' : b.side ? 'R' : 'L', bxp, ty + 1);
      }
      ctx.restore();
      ctx.save(); ctx.strokeStyle = PAL.gold; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(zx, ty, 21, 0, TAU); ctx.stroke(); ctx.restore();
      if (g.t < ms0) plate(ctx, w / 2, h * 0.64, 'Get ready · L R L R on the beat', { size: 12 });
      else if (warnK) plate(ctx, w / 2, h * 0.64, g.t > warnK.t + 0.4 ? 'HOOF! DO NOT SQUEEZE' : 'SHE IS ABOUT TO KICK: HANDS OFF', { size: 12, bg: PAL.red });
      for (let i = 0; i < 2; i++) pad(ctx, i ? w * 0.53 : w * 0.05, h * 0.82, w * 0.42, h * 0.12, { color: i ? PAL.cream : PAL.clay, label: i ? 'R' : 'L', sub: 'SQUEEZE', press: g.pads[i] });
      void kick;
    }
    for (const s of g.spill) { ctx.globalAlpha = 1 - s.t; ctx.fillStyle = '#fffdf5'; ctx.beginPath(); ctx.ellipse(s.x, h * 0.67, 30 + s.t * 50, 6 + s.t * 6, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
  };
  return g;
}
