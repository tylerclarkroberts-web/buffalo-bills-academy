// Keetch Ball: everybody vs Connor. Connor is enormous. Posse side: kickballs roll in along the ground; tap one to
// boot it at him (it arcs over; a hit knocks a chunk off his health bar, a head shot more). Your posse (the others at
// the table, or CPU cousins) boot balls too. Every few seconds he charges a lane: swipe or tap above/below to change
// lanes before he gets there. Flattened = a second and a half on the ground. Score = 90 per hit, 160 per head shot,
// +40 a hit while on a streak. Connor side (when the account is Connor's): you are the juggernaut; tap the posse to
// bulldoze them, shrug off the balls. Score = 120 per toss. The match itself is a server roll at 60% for the posse.
import { PAL, TAU, rng, roundRect, sfx, buzz, clamp, offscreen, plate, meter, softShadow, cowpoke, headSprite, SEAT_COLORS } from '../kit.js';
import { juggernaut, chibi } from './art.js';

const SECS = 25;

export function create({ w, h, seed, me, juice: J, world = {} }) {
  const r = rng(seed);
  const asConnor = world.role === 'connor';
  const lanesY = [h * 0.56, h * 0.67, h * 0.78];
  const g = { score: 0, over: false, time: SECS, t: 0, lane: 1, flat: 0, hits: 0, heads: 0, streak: 0, hp: 1, tosses: 0 };
  const bossHead = world.boss?.head || headSprite({ id: 'connor-boss', avatar: { kind: 'gen', seed: 'connor-keetch' }, hatColor: '#1d130c' });
  const crew = (world.people || []).filter((p) => !p.me && p.seat !== world.boss?.seat);
  while (crew.length < 3) { const n = ['Cousin Earwig', 'Pecos Pill Bug', 'Mae Thistle'][crew.length]; crew.push({ name: n.split(' ')[0], color: SEAT_COLORS[(crew.length + 1) % 4], head: headSprite({ id: n, avatar: { kind: 'gen', seed: n }, hatColor: ['#2b2b33', '#c9b28a', '#7a2f2a'][crew.length] }) }); }
  const boss = { x: w * 0.74, y: lanesY[1], lane: 1, flinch: 0, charge: 0, chargeLane: 1, warn: 0, nextCharge: 3, face: -1, vx: 0 };
  const mates = crew.slice(0, 3).map((p, i) => ({ ...p, x: w * (0.12 + i * 0.08), lane: [0, 2, 1][i], cd: 0.8 + r() * 1.2, flat: 0, kick: 0 }));
  const balls = []; let nextBall = 0.4;
  const flying = [];
  const you = { x: w * 0.26, kick: 0 };
  let bg = null;
  const ballXY = (b) => [b.x, lanesY[b.lane] + 6];
  // Connor mode: the posse runs at you
  const runners = []; let nextRunner = 0.6;

  g.update = (dt) => {
    g.t += dt; g.time = Math.max(0, SECS - g.t); if (g.time <= 0) { g.over = true; return; }
    boss.flinch = Math.max(0, boss.flinch - dt * 3); you.kick = Math.max(0, you.kick - dt * 4);
    if (asConnor) return updConnor(dt);
    g.flat = Math.max(0, g.flat - dt);
    // balls roll in from the left along the lanes
    nextBall -= dt; if (nextBall <= 0) { balls.push({ x: -20, lane: Math.floor(r() * 3), v: 110 + r() * 50, spin: 0 }); nextBall = 0.5 + r() * 0.5; }
    for (const b of balls) { b.x += b.v * dt; b.spin += b.v * dt / 12; }
    for (let i = balls.length - 1; i >= 0; i--) if (balls[i].x > w * 0.6) balls.splice(i, 1);
    // flying balls arc to Connor
    for (const f of flying) {
      f.t += dt / f.dur; const k = Math.min(1, f.t);
      f.x = f.x0 + (f.x1 - f.x0) * k; f.y = f.y0 + (f.y1 - f.y0) * k - Math.sin(k * Math.PI) * f.arc;
      if (k >= 1 && !f.done) {
        f.done = true;
        const hitIt = Math.abs(f.lane - boss.lane) <= (boss.charge ? 0 : 1);
        if (hitIt) {
          const head = f.head; boss.flinch = 1; g.hp = Math.max(0.04, g.hp - (head ? 0.022 : 0.012));
          J.burst(f.x, f.y, { n: 10, colors: [PAL.gold, '#fff3a8', PAL.cream], shape: 'star', size: 8, speed: 220 }); J.shake(head ? 7 : 4);
          if (f.mine) { g.hits += 1; g.streak += 1; const pts = (head ? 160 : 90) + (g.streak >= 3 ? 40 : 0); g.score += pts; if (head) g.heads += 1; sfx.thud(); buzz(head ? [20, 20, 40] : 12); J.pop(f.x, f.y - 30, head ? `HEAD SHOT +${pts}` : `+${pts}`, { c: head ? PAL.gold : PAL.cream, size: head ? 24 : 20 }); if (Math.random() < 0.35) J.pop(boss.x, boss.y - 230, ['OOF', 'OW', 'HEY!', 'UGH'][Math.floor(Math.random() * 4)], { c: '#c8a2ff', size: 26 }); }
        } else if (f.mine) { g.streak = 0; J.dust(f.x, lanesY[f.lane], 6); }
      }
    }
    for (let i = flying.length - 1; i >= 0; i--) if (flying[i].t > 1.25) flying.splice(i, 1);
    // your posse kicks too
    for (const m of mates) {
      m.flat = Math.max(0, m.flat - dt); m.kick = Math.max(0, m.kick - dt * 4); m.cd -= dt;
      if (m.cd <= 0 && !m.flat) { m.cd = 0.9 + r() * 1.3; m.kick = 1; launch(m.x + 20, lanesY[m.lane] - 30, m.lane, false); }
    }
    // Connor: wanders, then charges a lane
    boss.nextCharge -= dt;
    if (!boss.charge && !boss.warn && boss.nextCharge <= 0) { boss.warn = 1.1; boss.chargeLane = r() < 0.55 ? g.lane : Math.floor(r() * 3); boss.lane = boss.chargeLane; sfx.drum(); }
    if (boss.warn) { boss.warn = Math.max(0, boss.warn - dt); boss.y += (lanesY[boss.lane] - boss.y) * Math.min(1, dt * 8); if (!boss.warn) { boss.charge = 1; boss.vx = -w * 1.4; sfx.whoosh(); } }
    else if (boss.charge) {
      boss.x += boss.vx * dt;
      if (Math.abs(boss.x - you.x) < 40 && g.lane === boss.lane && !g.flat) { g.flat = 1.5; g.streak = 0; g.score = Math.max(0, g.score - 60); sfx.bang(); buzz([60, 40, 60]); J.shake(14); J.flash('#ffffff', 0.12); J.pop(you.x, lanesY[g.lane] - 120, 'FLATTENED', { c: PAL.red, size: 28 }); }
      for (const m of mates) if (Math.abs(boss.x - m.x) < 36 && m.lane === boss.lane && !m.flat) { m.flat = 1.3; J.burst(m.x, lanesY[m.lane] - 40, { n: 8, colors: [PAL.gold, PAL.cream], shape: 'star', size: 7 }); }
      if (boss.x < -80) { boss.charge = 0; boss.x = w + 90; boss.nextCharge = 2.6 + r() * 2; }
    } else {
      boss.x += (w * 0.74 - boss.x) * Math.min(1, dt * 2.5);
      if (Math.random() < dt * 0.8) boss.lane = Math.floor(r() * 3);
      boss.y += (lanesY[boss.lane] - boss.y) * Math.min(1, dt * 3);
    }
  };
  const launch = (x0, y0, lane, mine, head = false) => { flying.push({ x0, y0, x1: boss.x - 10, y1: head ? boss.y - 200 : boss.y - 110, lane, t: 0, dur: 0.42, arc: 90 + Math.random() * 40, mine, head, x: x0, y: y0 }); };
  const kickBall = (x, y) => {
    if (g.flat) return;
    // the nearest ball in your lane band, within reach of your boot
    let best = null; for (const b of balls) { const [bx, by] = ballXY(b); const d = Math.hypot(bx - x, by - y); if (d < 70 && (!best || d < best.d)) best = { b, d }; }
    if (!best) { sfx.tap(); return; }
    const b = best.b; balls.splice(balls.indexOf(b), 1);
    g.lane = b.lane; you.kick = 1; you.x = clamp(b.x - 30, 30, w * 0.5);
    const head = best.d < 26; // a clean, centred tap = a head shot
    launch(b.x, lanesY[b.lane] - 4, b.lane, true, head); sfx.jump(); buzz(10);
  };
  let swipeY = null;
  g.down = (x, y) => {
    swipeY = y;
    if (asConnor) return tossAt(x, y);
    const near = balls.some((b) => Math.hypot(b.x - x, lanesY[b.lane] + 6 - y) < 70);
    if (near) kickBall(x, y); else { const l = lanesY.reduce((bi, ly, i) => (Math.abs(ly - y) < Math.abs(lanesY[bi] - y) ? i : bi), 0); if (!g.flat) { g.lane = l; sfx.step(); } }
  };
  g.move = (x, y) => { if (swipeY == null || asConnor || g.flat) return; if (y - swipeY > 40) { g.lane = Math.min(2, g.lane + 1); swipeY = y; sfx.step(); } else if (swipeY - y > 40) { g.lane = Math.max(0, g.lane - 1); swipeY = y; sfx.step(); } };
  g.up = () => { swipeY = null; };
  g.key = (k, down) => { if (!down || asConnor) return; if (k === 'ArrowUp') g.lane = Math.max(0, g.lane - 1); if (k === 'ArrowDown') g.lane = Math.min(2, g.lane + 1); if (k === ' ') { const b = balls.filter((q) => q.lane === g.lane).sort((a, c) => c.x - a.x)[0]; if (b) kickBall(...ballXY(b)); } };

  // ---------- Connor's own run
  function updConnor(dt) {
    nextRunner -= dt; if (nextRunner <= 0) { const p = crew[Math.floor(r() * crew.length)]; runners.push({ ...p, x: -30, lane: Math.floor(r() * 3), v: 90 + r() * 70 + g.t * 3, t: 0, fly: 0 }); nextRunner = 0.45 + r() * 0.5; }
    for (const q of runners) { q.t += dt; if (q.fly) { q.fly += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 900 * dt; } else q.x += q.v * dt; }
    for (let i = runners.length - 1; i >= 0; i--) { const q = runners[i]; if (q.fly > 1.4 || (!q.fly && q.x > boss.x - 30)) { if (!q.fly) { boss.flinch = 1; J.pop(boss.x, boss.y - 220, 'BONK', { c: PAL.cream, size: 20 }); } runners.splice(i, 1); } }
    nextBall -= dt; if (nextBall <= 0) { nextBall = 0.6 + r() * 0.6; launch(-10, lanesY[Math.floor(r() * 3)] - 20, boss.lane, false); }
    for (const f of flying) { f.t += dt / f.dur; const k = Math.min(1, f.t); f.x = f.x0 + (f.x1 - f.x0) * k; f.y = f.y0 + (f.y1 - f.y0) * k - Math.sin(k * Math.PI) * f.arc; if (k >= 1 && !f.done) { f.done = true; boss.flinch = 0.6; J.burst(f.x, f.y, { n: 6, colors: [PAL.cream], size: 5 }); J.pop(f.x, f.y - 20, 'shrug', { c: '#c8a2ff', size: 16 }); } }
    for (let i = flying.length - 1; i >= 0; i--) if (flying[i].t > 1.2) flying.splice(i, 1);
    boss.y += (lanesY[boss.lane] - boss.y) * Math.min(1, dt * 8);
  }
  function tossAt(x, y) {
    const q = runners.filter((p) => !p.fly).map((p) => ({ p, d: Math.hypot(p.x - x, lanesY[p.lane] - 40 - y) })).filter((o) => o.d < 70).sort((a, b) => a.d - b.d)[0];
    const l = lanesY.reduce((bi, ly, i) => (Math.abs(ly - y) < Math.abs(lanesY[bi] - y) ? i : bi), 0); boss.lane = l;
    if (!q) { sfx.tap(); return; }
    q.p.fly = 0.01; q.p.vx = -260 - Math.random() * 120; q.p.vy = -620; q.p.y = lanesY[q.p.lane] - 40;
    g.tosses += 1; g.score += 120; boss.charge = 0.4; setTimeout(() => { boss.charge = 0; }, 250);
    sfx.bang(); buzz([30, 20, 30]); J.shake(9); J.pop(q.p.x, lanesY[q.p.lane] - 100, ['TOSSED', 'YEET', 'BULLDOZED', 'SEE YA'][Math.floor(Math.random() * 4)], { c: '#c8a2ff', size: 26 }); J.burst(q.p.x, lanesY[q.p.lane] - 40, { n: 12, colors: [PAL.gold, PAL.cream], shape: 'star', size: 8, speed: 260 });
  }

  g.draw = (ctx) => {
    bg ||= offscreen(w, h, (x) => {
      // a dusty schoolyard field at sunset: sky, bleachers with a crowd, a chain-link backstop, chalk lanes
      const hy = h * 0.42;
      const sky = x.createLinearGradient(0, 0, 0, hy); sky.addColorStop(0, '#3b3a78'); sky.addColorStop(0.5, '#d46a7e'); sky.addColorStop(1, '#ffc187'); x.fillStyle = sky; x.fillRect(0, 0, w, hy);
      const sun = x.createRadialGradient(w * 0.2, hy * 0.85, 4, w * 0.2, hy * 0.85, w * 0.5); sun.addColorStop(0, 'rgba(255,240,200,.95)'); sun.addColorStop(0.12, 'rgba(255,200,150,.45)'); sun.addColorStop(1, 'rgba(255,200,150,0)'); x.fillStyle = sun; x.fillRect(0, 0, w, hy);
      // bleachers
      const bt = hy * 0.55; x.fillStyle = '#6d7684'; for (let i = 0; i < 6; i++) { const yy = bt + i * ((hy - bt) / 6); x.fillStyle = i % 2 ? '#8a93a1' : '#a3acba'; x.fillRect(w * 0.08, yy, w * 0.84, (hy - bt) / 6 - 2); }
      const rr = rng(12); const shirts = ['#e0453a', '#3b82c4', '#f2b84b', '#57b85a', '#7b4a8f', '#fff4dc'];
      for (let i = 0; i < 6; i++) for (let cx = w * 0.1 + (i % 2) * 6; cx < w * 0.9; cx += 12 + rr() * 6) { if (rr() < 0.25) continue; const yy = bt + i * ((hy - bt) / 6) - 2; x.fillStyle = shirts[Math.floor(rr() * shirts.length)]; roundRect(x, cx - 4, yy - 8, 8, 9, 3); x.fill(); x.fillStyle = '#e1b48c'; x.beginPath(); x.arc(cx, yy - 11, 3.2, 0, TAU); x.fill(); }
      // chain link fence
      x.strokeStyle = 'rgba(210,215,225,.35)'; x.lineWidth = 1; for (let px = -hy; px < w + hy; px += 9) { x.beginPath(); x.moveTo(px, hy * 0.62); x.lineTo(px + hy * 0.4, hy); x.stroke(); x.beginPath(); x.moveTo(px + hy * 0.4, hy * 0.62); x.lineTo(px, hy); x.stroke(); }
      x.fillStyle = '#7d8592'; for (let px = 0; px <= w; px += w / 6) x.fillRect(px - 2, hy * 0.6, 4, hy * 0.4);
      // the field: dirt with grass edges, chalk lane lines
      const dirt = x.createLinearGradient(0, hy, 0, h); dirt.addColorStop(0, '#c58a59'); dirt.addColorStop(1, '#9c6338'); x.fillStyle = dirt; x.fillRect(0, hy, w, h - hy);
      x.fillStyle = '#6aa04a'; x.fillRect(0, hy, w, 12); x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(0, hy + 12, w, 4);
      for (let i = 0; i < 800; i++) { const yy = hy + rr() * (h - hy); x.fillStyle = rr() < 0.5 ? 'rgba(80,40,15,.16)' : 'rgba(255,220,180,.12)'; x.fillRect(rr() * w, yy, 1.4, 1); }
      x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 2.5; x.setLineDash([16, 10]);
      for (const ly of [h * 0.505, h * 0.615, h * 0.725, h * 0.835]) { x.beginPath(); x.moveTo(0, ly); x.lineTo(w, ly); x.stroke(); }
      x.setLineDash([]);
      x.fillStyle = 'rgba(255,255,255,.8)'; x.font = '700 10px "JetBrains Mono", monospace'; x.textAlign = 'right'; x.fillText('KEETCH BALL · EVERYBODY vs CONNOR', w - 10, hy + 28);
    });
    ctx.drawImage(bg, 0, 0, w, h);
    // lane highlight for you
    if (!asConnor) { const ly = lanesY[g.lane], lg = ctx.createLinearGradient(0, 0, w * 0.6, 0); lg.addColorStop(0, g.flat ? 'rgba(224,69,58,.2)' : 'rgba(255,248,234,.16)'); lg.addColorStop(1, 'rgba(255,248,234,0)'); ctx.fillStyle = lg; ctx.beginPath(); ctx.ellipse(0, ly - 12, w * 0.6, 30, 0, 0, TAU); ctx.fill(); }
    // the charge warning
    if (boss.warn && !asConnor) { const ly = lanesY[boss.lane]; ctx.save(); ctx.globalAlpha = 0.5 + Math.sin(g.t * 30) * 0.3; const wg = ctx.createLinearGradient(w, 0, 0, 0); wg.addColorStop(0, 'rgba(224,69,58,.75)'); wg.addColorStop(1, 'rgba(224,69,58,0)'); ctx.fillStyle = wg; ctx.fillRect(0, ly - 42, w, 58); ctx.restore(); plate(ctx, w * 0.42, ly - 50, '⚠ HE IS CHARGING THIS LANE', { size: 12, bg: 'rgba(224,69,58,.95)' }); }
    // everyone, back (top lane) to front
    const items = [];
    for (const b of balls) items.push({ y: lanesY[b.lane] + 6, f: () => ball(ctx, b.x, lanesY[b.lane] + 6, 13, b.spin) });
    for (const m of mates) items.push({ y: lanesY[m.lane], f: () => cowpoke(ctx, m.head, m.x, lanesY[m.lane], 92, m.color, { arm: 1.6, legs: m.kick * 2, lean: m.flat ? -1.3 : m.kick * -0.2 }) });
    if (!asConnor) items.push({ y: lanesY[g.lane] + 0.5, f: () => { cowpoke(ctx, me.head, you.x, lanesY[g.lane], 106, me.color, { arm: 1.4, legs: you.kick * 2.5, lean: g.flat ? -1.4 : you.kick * -0.25 }); if (g.flat) { for (let i = 0; i < 3; i++) { const a = g.t * 6 + (i * TAU) / 3; ctx.fillStyle = PAL.gold; ctx.beginPath(); ctx.arc(you.x + Math.cos(a) * 26, lanesY[g.lane] - 70 + Math.sin(a) * 8, 4, 0, TAU); ctx.fill(); } } ctx.save(); ctx.strokeStyle = PAL.cream; ctx.lineWidth = 2; ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.ellipse(you.x, lanesY[g.lane] + 2, 26, 8, 0, 0, TAU); ctx.stroke(); ctx.restore(); } });
    items.push({ y: boss.y, f: () => juggernaut(ctx, bossHead, boss.x, boss.y, 230, { t: g.t, flinch: boss.flinch, charge: boss.charge ? 1 : 0, face: -1, hp: g.hp }) });
    for (const q of runners) items.push({ y: q.fly ? q.y + 40 : lanesY[q.lane], f: () => { if (q.fly) { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.fly * 10); chibi(ctx, q.head, 0, 0, 70, q.color, { dizzy: 1, t: g.t }); ctx.restore(); } else chibi(ctx, q.head, q.x, lanesY[q.lane], 76, q.color, { moving: true, t: q.t }); } });
    items.sort((a, b) => a.y - b.y).forEach((i) => i.f());
    for (const f of flying) if (!f.done || f.t < 1.25) { const k = Math.min(1, f.t); if (k < 1) { softShadow(ctx, f.x, lanesY[f.lane] + 4, 12, 4, 0.3); ball(ctx, f.x, f.y, 13 + Math.sin(k * Math.PI) * 4, f.t * 20); } }
    // Connor's health bar, big and dramatic
    const bx = w * 0.08, bw2 = w * 0.84, by = h * 0.115;
    ctx.save(); ctx.fillStyle = 'rgba(15,8,4,.6)'; roundRect(ctx, bx - 6, by - 22, bw2 + 12, 38, 12); ctx.fill();
    ctx.fillStyle = '#c8a2ff'; ctx.font = '13px Anton, Impact, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(asConnor ? 'YOU · CONNOR · THE JUGGERNAUT' : 'CONNOR · THE JUGGERNAUT', bx, by - 6);
    ctx.restore();
    meter(ctx, bx, by, bw2, 10, asConnor ? 1 : g.hp, { color: '#8e5bb0' });
    if (!asConnor) plate(ctx, w / 2, h * 0.93, g.flat ? 'Flattened…' : 'Tap a ball to boot it · swipe to dodge', { size: 12, bg: g.flat ? 'rgba(224,69,58,.9)' : 'rgba(29,19,12,.72)' });
    else plate(ctx, w / 2, h * 0.93, 'Tap the posse to bulldoze them', { size: 12, bg: 'rgba(110,63,143,.92)' });
  };
  function ball(ctx, x, y, R, spin) {
    const bg2 = ctx.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.1, x, y, R); bg2.addColorStop(0, '#ff8a7a'); bg2.addColorStop(0.6, '#e0453a'); bg2.addColorStop(1, '#9c2a20');
    ctx.fillStyle = bg2; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(120,20,10,.5)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(x, y, R * Math.abs(Math.cos(spin)), R, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(x - R * 0.35, y - R * 0.4, R * 0.25, R * 0.16, -0.6, 0, TAU); ctx.fill();
  }
  return g;
}
