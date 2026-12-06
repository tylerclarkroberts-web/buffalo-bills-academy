// Keetch Ball: everybody vs Connor. Connor is enormous and he has the ONLY ball: he tucks it under one arm and runs people
// over with it. Nobody else has a ball; nobody kicks or throws anything. The posse takes him down the old way: a cartoon
// brawl. Posse side: he stalks the right of the field and every few seconds charges a lane (warned by hazard stripes):
// tap another lane or swipe to dodge, or get flattened. Between charges swarm him: tap him to punch, flick right to
// tackle, and when he runs out of breath after a charge the whole posse dogpiles him (everything counts double). He swats
// anyone standing next to him now and then, so do not hug him forever. Score = 60 a punch (+20 on a combo), 240 a tackle,
// double while he is winded, -60 when he flattens you. Connor side (when the account is Connor's): you are the juggernaut
// with the ball; tap the posse as they swarm you to bulldoze them out of the way, and do not let three get on you at once.
// Score = 120 per runner bulldozed. The match itself is a server roll at 60% for the posse.
import { paintBg } from '../p5/art.js';
import { PAL, TAU, rng, sfx, buzz, clamp, offscreen, plate, meter, softShadow, cowpoke, headSprite, SEAT_COLORS, star } from '../kit.js';
import { juggernaut, chibi, arena } from './art.js';
import { P5, hazard, shout } from '../p5/style.js';

const SECS = 25;

export function create({ w, h, seed, me, juice: J, world = {} }) {
  const r = rng(seed);
  const asConnor = world.role === 'connor';
  const lanesY = [h * 0.56, h * 0.67, h * 0.78];
  const g = { score: 0, over: false, time: SECS, t: 0, lane: 1, flat: 0, punches: 0, tackles: 0, streak: 0, combo: 0, hp: 1, tosses: 0, winded: 0, pile: 0 };
  const bossHead = world.boss?.head || headSprite({ id: 'connor-boss', avatar: { kind: 'gen', seed: 'connor-keetch' }, hatColor: '#1d130c' });
  const crew = (world.people || []).filter((p) => !p.me && p.seat !== world.boss?.seat);
  while (crew.length < 3) { const n = ['Cousin Earwig', 'Pecos Pill Bug', 'Mae Thistle'][crew.length]; crew.push({ name: n.split(' ')[0], color: SEAT_COLORS[(crew.length + 1) % 4], head: headSprite({ id: n, avatar: { kind: 'gen', seed: n }, hatColor: ['#2b2b33', '#c9b28a', '#7a2f2a'][crew.length] }) }); }
  const HOME = w * 0.73;
  const boss = { x: HOME, y: lanesY[1], lane: 1, flinch: 0, charge: 0, warn: 0, nextCharge: 3, vx: 0, swatT: 2.6, swatWarn: 0, swat: 0, state: 'stalk' };
  const mates = crew.slice(0, 3).map((p, i) => ({ ...p, x: w * (0.1 + i * 0.07), lane: [0, 2, 1][i], cd: 0.7 + r() * 1.1, flat: 0, punch: 0, slot: i, tx: w * (0.1 + i * 0.07) }));
  const you = { x: w * 0.26, tx: w * 0.26, punch: 0, lunge: 0, engage: 0, tackleCd: 0, pend: 0 };
  let bg = null;
  const fx = []; // little cartoon bits: POW words and the brawl cloud puffs
  const swarmX = (m) => boss.x - 88 - m.slot * 22;
  const hurt = (amt, big) => { g.hp = Math.max(0.06, g.hp - amt * 0.6 * (g.winded > 0 ? 1.6 : 1)); boss.flinch = 1; J.shake(big ? 9 : 4); };
  // Connor mode: the posse runs at you
  const runners = []; let nextRunner = 0.6;

  g.update = (dt) => {
    g.t += dt; g.time = Math.max(0, SECS - g.t); if (g.time <= 0) { g.over = true; return; }
    boss.flinch = Math.max(0, boss.flinch - dt * 3); you.punch = Math.max(0, you.punch - dt * 5); you.lunge = Math.max(0, you.lunge - dt * 3);
    for (const f of fx) f.t += dt; for (let i = fx.length - 1; i >= 0; i--) if (fx[i].t > fx[i].life) fx.splice(i, 1);
    if (asConnor) return updConnor(dt);
    g.flat = Math.max(0, g.flat - dt); you.tackleCd = Math.max(0, you.tackleCd - dt); you.punchCd = Math.max(0, (you.punchCd || 0) - dt); you.engage = Math.max(0, you.engage - dt);
    g.winded = Math.max(0, g.winded - dt); g.streakT = Math.max(0, (g.streakT || 0) - dt); if (!g.streakT) g.combo = 0;
    // ---- Connor: stalks the right, swats anyone hugging him, charges a lane now and then (ball under his arm the whole time)
    if (boss.state === 'stalk' || boss.state === 'winded') {
      boss.x += (HOME - boss.x) * Math.min(1, dt * 2.5);
      if (boss.state === 'winded' && g.winded <= 0) boss.state = 'stalk';
      if (Math.random() < dt * 0.7 && !boss.swatWarn && boss.state === 'stalk') boss.lane = Math.floor(Math.random() * 3);
      boss.y += (lanesY[boss.lane] - boss.y) * Math.min(1, dt * 3);
      if (boss.state === 'stalk') {
        boss.nextCharge -= dt; boss.swatT -= dt;
        if (!boss.warn && boss.nextCharge <= 0) { boss.warn = 1.1; boss.lane = r() < 0.55 ? g.lane : Math.floor(r() * 3); sfx.drum(); }
        if (!boss.warn && !boss.swatWarn && boss.swatT <= 0) { boss.swatWarn = 0.55; sfx.drum(); }
        if (boss.swatWarn) { boss.swatWarn = Math.max(0, boss.swatWarn - dt); if (!boss.swatWarn) { boss.swatT = 2.4 + r() * 1.2; boss.swat = 0.35; sfx.bang(); swatHit(); } }
        boss.swat = Math.max(0, boss.swat - dt);
        if (boss.warn) { boss.warn = Math.max(0, boss.warn - dt); boss.y += (lanesY[boss.lane] - boss.y) * Math.min(1, dt * 8); if (!boss.warn) { boss.state = 'charge'; boss.charge = 1; boss.vx = -w * 1.4; sfx.whoosh(); } }
      }
    } else if (boss.state === 'charge') {
      boss.x += boss.vx * dt;
      if (Math.abs(boss.x - you.x) < 44 && g.lane === boss.lane && !g.flat) flatten('charge');
      for (const m of mates) if (Math.abs(boss.x - m.x) < 40 && m.lane === boss.lane && !m.flat) { m.flat = 1.3; J.burst(m.x, lanesY[m.lane] - 40, { n: 8, colors: [PAL.gold, PAL.cream], shape: 'star', size: 7 }); J.pop(m.x, lanesY[m.lane] - 90, 'OOF', { c: PAL.cream, size: 16 }); }
      if (boss.x < -90) { boss.charge = 0; boss.x = w + 110; boss.state = 'winded'; g.winded = 2.2; boss.nextCharge = 3.2 + r() * 2; boss.lane = Math.floor(r() * 3); J.pop(w * 0.6, h * 0.34, 'HE IS WINDED · DOGPILE', { c: P5.gold, size: 22 }); sfx.chime?.(); }
    }
    // ---- you
    you.pend = Math.max(0, you.pend - dt);
    const inLane = boss.state !== 'charge' && Math.abs(boss.lane - g.lane) === 0;
    if (you.engage > 0 && boss.state !== 'charge') you.tx = boss.x - 96; else you.tx = g.winded > 0 ? boss.x - 96 : w * 0.26;
    you.x += clamp((you.tx - you.x) * 9 * dt, -950 * dt, 950 * dt);
    if (you.pend > 0 && inLane && Math.abs(you.x - (boss.x - 96)) < 40 && !g.flat) { you.pend = 0; punch(); }
    // ---- the posse: runs in and throws punches; gets run over by the charge like anybody
    for (const m of mates) {
      m.flat = Math.max(0, m.flat - dt); m.punch = Math.max(0, m.punch - dt * 5); m.cd -= dt;
      if (m.flat || boss.state === 'charge') { m.tx = w * (0.1 + m.slot * 0.07); }
      else { if (m.lane !== boss.lane && m.cd < 0.4) m.lane = boss.lane; m.tx = swarmX(m); }
      m.x += clamp((m.tx - m.x) * 5 * dt, -520 * dt, 520 * dt);
      if (m.cd <= 0 && !m.flat && boss.state !== 'charge') {
        m.cd = (g.winded > 0 ? 0.28 : 0.9) + r() * (g.winded > 0 ? 0.25 : 0.9);
        if (m.lane === boss.lane && Math.abs(m.x - swarmX(m)) < 60) { m.punch = 1; hurt(0.006, false); J.pop(m.x + 50, lanesY[m.lane] - 100, ['POW', 'BAM', 'THWACK', 'WHAP'][Math.floor(r() * 4)], { c: PAL.cream, size: 15 }); fx.push({ k: 'puff', x: boss.x - 40, y: lanesY[boss.lane] - 60, t: 0, life: 0.5 }); }
      }
    }
    // the brawl cloud: while he is winded and the posse is piling on
    g.pile = g.winded > 0 && boss.state === 'winded' ? Math.min(1, (g.pile || 0) + dt * 3) : Math.max(0, (g.pile || 0) - dt * 3);
  };
  function swatHit() {
    // he swings the ball around: everybody next to him in his lane goes down
    const near = (x, lane) => lane === boss.lane && Math.abs(x - boss.x) < 170;
    if (near(you.x, g.lane) && !g.flat) flatten('swat');
    for (const m of mates) if (near(m.x, m.lane) && !m.flat) { m.flat = 1.1; J.pop(m.x, lanesY[m.lane] - 90, 'BONK', { c: PAL.cream, size: 16 }); }
    J.shake(8);
  }
  function flatten(why) {
    g.flat = why === 'swat' ? 1.1 : 1.5; g.streak = 0; g.combo = 0; g.score = Math.max(0, g.score - (why === 'swat' ? 40 : 60)); you.engage = 0; you.pend = 0;
    sfx.bang(); buzz([60, 40, 60]); J.shake(14); J.flash('#ffffff', 0.12); J.pop(you.x, lanesY[g.lane] - 120, why === 'swat' ? 'SWATTED' : 'FLATTENED', { c: PAL.red, size: 28 });
  }
  function award(base, what) {
    const dbl = g.winded > 0 ? 2 : 1; g.combo += 1; g.streakT = 1.8;
    const pts = (base + (g.combo >= 3 ? 20 : 0)) * dbl; g.score += pts; return pts;
  }
  function punch() {
    if (you.punchCd > 0) return;
    you.punchCd = 0.45; you.punch = 1; you.engage = 1.2; g.punches += 1; const pts = award(60); hurt(0.014, false);
    sfx.thud(); buzz(10); J.pop(boss.x - 60, boss.y - 150, g.winded > 0 ? `DOGPILE +${pts}` : `POW +${pts}`, { c: g.winded > 0 ? P5.gold : PAL.cream, size: g.winded > 0 ? 22 : 18 });
    J.burst(boss.x - 50, boss.y - 110, { n: 8, colors: [PAL.gold, '#fff3a8', PAL.cream], shape: 'star', size: 8, speed: 220 });
    fx.push({ k: 'puff', x: boss.x - 50, y: boss.y - 70, t: 0, life: 0.5 });
  }
  function tackle() {
    if (g.flat || you.tackleCd > 0 || asConnor) return;
    you.tackleCd = 0.9; you.lunge = 1; sfx.whoosh();
    if (boss.state === 'charge') { if (g.lane === boss.lane) { you.x = boss.x; flatten('charge'); } return; }
    if (Math.abs(boss.lane - g.lane) > 1) { J.pop(you.x, lanesY[g.lane] - 100, 'WHIFF', { c: PAL.sand, size: 16 }); return; }
    g.lane = boss.lane; you.x = boss.x - 100; you.engage = 1.4; g.tackles += 1;
    const pts = award(240); hurt(0.045, true);
    sfx.bang(); buzz([30, 20, 30]); J.pop(boss.x - 70, boss.y - 190, g.winded > 0 ? `PILE-ON +${pts}` : `TACKLE +${pts}`, { c: P5.gold, size: 26 });
    J.burst(boss.x - 60, boss.y - 80, { n: 16, colors: [PAL.gold, PAL.cream, '#fff3a8'], shape: 'star', size: 9, speed: 300 });
    fx.push({ k: 'puff', x: boss.x - 60, y: boss.y - 60, t: 0, life: 0.7 });
  }
  let swipeY = null, swipeX = null, tapAt = 0;
  const laneNear = (y) => lanesY.reduce((bi, ly, i) => (Math.abs(ly - y) < Math.abs(lanesY[bi] - y) ? i : bi), 0);
  const onBoss = (x, y) => Math.abs(x - boss.x) < 130 && y > boss.y - 250 && y < boss.y + 40;
  g.down = (x, y) => {
    swipeY = y; swipeX = x;
    if (asConnor) return tossAt(x, y);
    if (g.flat) return;
    if (onBoss(x, y) && boss.state !== 'charge') {
      g.lane = laneNear(boss.y); you.engage = 1.2;
      if (Math.abs(you.x - (boss.x - 96)) < 40) punch(); else you.pend = 0.7;
    } else { const l = laneNear(y); if (l !== g.lane) { g.lane = l; sfx.step(); } else sfx.tap(); }
  };
  g.move = (x, y) => {
    if (swipeY == null || asConnor || g.flat) return;
    if (x - swipeX > 70 && Math.abs(y - swipeY) < 50) { swipeX = x + 9999; tackle(); return; }
    if (y - swipeY > 40) { g.lane = Math.min(2, g.lane + 1); swipeY = y; sfx.step(); } else if (swipeY - y > 40) { g.lane = Math.max(0, g.lane - 1); swipeY = y; sfx.step(); }
  };
  g.up = () => { swipeY = null; swipeX = null; };
  g.peek = () => ({ bx: boss.x, by: boss.y, lane: boss.lane, state: boss.state, warn: boss.warn, lanesY, w, h, yx: you.x, winded: g.winded, runners: runners.filter((q) => !q.fly).map((q) => ({ x: q.x, y: lanesY[q.lane] - 40 })) });
  g.key = (k, down) => { if (!down || asConnor) return; if (k === 'ArrowUp') g.lane = Math.max(0, g.lane - 1); if (k === 'ArrowDown') g.lane = Math.min(2, g.lane + 1); if (k === 'ArrowRight' || k === 'f') tackle(); if (k === ' ' && !g.flat && boss.state !== 'charge') { g.lane = boss.lane; you.engage = 1.2; if (Math.abs(you.x - (boss.x - 96)) < 40) punch(); else you.pend = 0.7; } };

  // ---------- Connor's own run: the posse swarms you; bulldoze them with the ball, and do not get dogpiled
  function updConnor(dt) {
    g.dogT = Math.max(0, (g.dogT || 0) - dt);
    nextRunner -= dt; if (nextRunner <= 0) { const p = crew[Math.floor(r() * crew.length)]; runners.push({ ...p, x: -30, lane: Math.floor(r() * 3), v: 90 + r() * 70 + g.t * 3, t: 0, fly: 0 }); nextRunner = 0.45 + r() * 0.5; }
    for (const q of runners) { q.t += dt; if (q.fly) { q.fly += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 900 * dt; } else q.x += q.v * dt; }
    for (let i = runners.length - 1; i >= 0; i--) {
      const q = runners[i];
      if (q.fly > 1.4) { runners.splice(i, 1); continue; }
      if (!q.fly && q.x > boss.x - 80) {
        // he got to you: a punch, and a pile-on if there are three of them at once
        boss.flinch = 1; J.pop(boss.x - 40, boss.y - 200, ['BONK', 'WHAP', 'OOF'][Math.floor(r() * 3)], { c: PAL.cream, size: 20 }); sfx.thud();
        g.hits = (g.hits || 0) + 1; g.pileT = 1.6; g.pileN = (g.pileT > 0 ? (g.pileN || 0) : 0) + 1; runners.splice(i, 1);
        if (g.pileN >= 3 && !(g.dogT > 0)) { g.dogT = 1.2; g.pileN = 0; g.score = Math.max(0, g.score - 60); J.pop(boss.x - 80, boss.y - 260, 'DOGPILED -60', { c: PAL.red, size: 26 }); J.shake(12); buzz([60, 40, 60]); sfx.bang(); }
      }
    }
    g.pileT = Math.max(0, (g.pileT || 0) - dt); if (!g.pileT) g.pileN = 0;
    g.pile = g.dogT > 0 ? 1 : Math.max(0, (g.pile || 0) - dt * 3);
    boss.y += (lanesY[boss.lane] - boss.y) * Math.min(1, dt * 8);
  }
  function tossAt(x, y) {
    if (g.dogT > 0) { sfx.tap(); return; }
    const q = runners.filter((p) => !p.fly).map((p) => ({ p, d: Math.hypot(p.x - x, lanesY[p.lane] - 40 - y) })).filter((o) => o.d < 70).sort((a, b) => a.d - b.d)[0];
    const l = laneNear(y); boss.lane = l;
    if (!q) { sfx.tap(); return; }
    q.p.fly = 0.01; q.p.vx = -260 - Math.random() * 120; q.p.vy = -620; q.p.y = lanesY[q.p.lane] - 40;
    g.tosses += 1; g.score += 120; boss.charge = 0.4; setTimeout(() => { boss.charge = 0; }, 250);
    sfx.bang(); buzz([30, 20, 30]); J.shake(9); J.pop(q.p.x, lanesY[q.p.lane] - 100, ['TOSSED', 'YEET', 'BULLDOZED', 'SEE YA'][Math.floor(Math.random() * 4)], { c: '#c8a2ff', size: 26 }); J.burst(q.p.x, lanesY[q.p.lane] - 40, { n: 12, colors: [PAL.gold, PAL.cream], shape: 'star', size: 8, speed: 260 });
  }

  // the cartoon brawl cloud: lumpy puffs with fists, boots and stars poking out
  function cloud(ctx, cx, cy, k, t) {
    ctx.save(); ctx.globalAlpha = Math.min(1, k * 1.2);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + t * 3 * (i % 2 ? 1 : -1), rr = 54 + (i % 3) * 14, px = cx + Math.cos(a) * rr * 1.3, py = cy + Math.sin(a) * rr * 0.62, pr = 26 + (i % 4) * 6 + Math.sin(t * 9 + i) * 4;
      ctx.fillStyle = i % 2 ? '#f1ece2' : '#d9d3c7'; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.fill(); ctx.stroke();
    }
    for (let i = 0; i < 5; i++) { const a = t * 7 + i * 1.26, px = cx + Math.cos(a) * 82, py = cy - 10 + Math.sin(a * 1.3) * 34; ctx.fillStyle = i % 2 ? '#f0b98e' : P5.gold; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2; star(ctx, px, py, 9, 4); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }

  g.draw = (ctx) => {
    bg ||= offscreen(w, h, (x) => {
      // the schoolyard as a house-style stadium: red sky, ink stands, a dark field with chalk lanes
      const hy = arena(x, w, h, { seed: 12, horizon: 0.42 });
      x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 2.5; x.setLineDash([16, 10]);
      for (const ly of [h * 0.505, h * 0.615, h * 0.725, h * 0.835]) { x.beginPath(); x.moveTo(0, ly); x.lineTo(w, ly); x.stroke(); }
      x.setLineDash([]);
      x.fillStyle = 'rgba(255,255,255,.85)'; x.font = '700 10px "JetBrains Mono", monospace'; x.textAlign = 'right'; x.fillText('KEETCH BALL · ONE BALL · EVERYBODY vs CONNOR', w - 10, hy + 52);
    });
    if (!paintBg(ctx, 'keetch', w, h, { fy: 0.4, dim: 0.15 })) ctx.drawImage(bg, 0, 0, w, h);
    // lane highlight for you
    if (!asConnor) { const ly = lanesY[g.lane], lg = ctx.createLinearGradient(0, 0, w * 0.6, 0); lg.addColorStop(0, g.flat ? 'rgba(23,214,230,.25)' : 'rgba(229,22,29,.35)'); lg.addColorStop(1, 'rgba(229,22,29,0)'); ctx.fillStyle = lg; ctx.beginPath(); ctx.ellipse(0, ly - 12, w * 0.6, 30, 0, 0, TAU); ctx.fill(); }
    // the charge warning, and the swat warning ring
    if (boss.warn && !asConnor) { const ly = lanesY[boss.lane]; ctx.save(); ctx.globalAlpha = 0.5 + Math.sin(g.t * 30) * 0.3; hazard(ctx, 0, ly - 30, w, 8, {}); hazard(ctx, 0, ly + 14, w, 8, {}); ctx.restore(); plate(ctx, w * 0.42, ly - 46, '⚠ HE IS CHARGING THIS LANE', { size: 12, bg: P5.gold }); }
    if (boss.swatWarn && !asConnor) { ctx.save(); ctx.globalAlpha = 0.45 + Math.sin(g.t * 40) * 0.3; ctx.strokeStyle = PAL.red; ctx.lineWidth = 4; ctx.setLineDash([10, 7]); ctx.beginPath(); ctx.ellipse(boss.x - 40, lanesY[boss.lane] - 6, 190, 34, 0, 0, TAU); ctx.stroke(); ctx.restore(); }
    // everyone, back (top lane) to front
    const items = [];
    for (const m of mates) items.push({ y: lanesY[m.lane], f: () => cowpoke(ctx, m.head, m.x, lanesY[m.lane], 92, m.color, { arm: m.punch > 0.3 ? 0.2 : 1.6, legs: Math.abs(m.tx - m.x) > 10 ? g.t * 14 : 0, lean: m.flat ? -1.3 : m.punch * 0.3 }) });
    if (!asConnor) items.push({ y: lanesY[g.lane] + 0.5, f: () => { cowpoke(ctx, me.head, you.x, lanesY[g.lane], 106, me.color, { arm: you.punch > 0.3 || you.lunge > 0.3 ? 0.2 : 1.4, legs: Math.abs(you.tx - you.x) > 10 ? g.t * 14 : 0, lean: g.flat ? -1.4 : Math.max(you.punch, you.lunge) * 0.4 }); if (g.flat) { for (let i = 0; i < 3; i++) { const a = g.t * 6 + (i * TAU) / 3; ctx.fillStyle = PAL.cream; star(ctx, you.x + Math.cos(a) * 26, lanesY[g.lane] - 70 + Math.sin(a) * 8, 6, 2.5); ctx.fill(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1; ctx.stroke(); } } } });
    items.push({ y: boss.y, f: () => { juggernaut(ctx, bossHead, boss.x, boss.y, 230, { t: g.t, flinch: boss.flinch, charge: boss.state === 'charge' || boss.charge ? 1 : 0, face: -1, hp: g.hp, ball: true, swat: boss.swat }); if (g.pile > 0.02) cloud(ctx, boss.x - 40, boss.y - 62, g.pile, g.t); } });
    for (const q of runners) items.push({ y: q.fly ? q.y + 40 : lanesY[q.lane], f: () => { if (q.fly) { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.fly * 10); chibi(ctx, q.head, 0, 0, 70, q.color, { dizzy: 1, t: g.t }); ctx.restore(); } else chibi(ctx, q.head, q.x, lanesY[q.lane], 76, q.color, { moving: true, t: q.t }); } });
    items.sort((a, b) => a.y - b.y).forEach((i) => i.f());
    for (const f of fx) if (f.k === 'puff') { const k = f.t / f.life; ctx.save(); ctx.globalAlpha = 1 - k; ctx.fillStyle = '#f1ece2'; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x, f.y - k * 18, 14 + k * 20, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore(); }
    // Connor's health bar, big and dramatic
    const bx = w * 0.08, bw2 = w * 0.84, by = h * 0.115;
    ctx.save(); ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.moveTo(bx - 2, by - 26); ctx.lineTo(bx + bw2 + 10, by - 30); ctx.lineTo(bx + bw2 + 4, by + 18); ctx.lineTo(bx - 8, by + 18); ctx.closePath(); ctx.fill(); ctx.strokeStyle = PAL.cream; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
    shout(ctx, asConnor ? 'YOU · CONNOR · THE ONLY BALL' : 'CONNOR · THE ONLY BALL', bx + 4, by - 11, 15, { align: 'left', rot: -0.02 });
    meter(ctx, bx, by, bw2, 10, asConnor ? 1 : g.hp, { color: PAL.red });
    if (!asConnor) {
      if (g.winded > 0) plate(ctx, w / 2, h * 0.93, `WINDED · DOGPILE · ALL x2 · ${g.winded.toFixed(1)}s`, { size: 12, bg: P5.gold, fg: PAL.ink });
      else plate(ctx, w / 2, h * 0.93, g.flat ? 'Flattened…' : w < 500 ? 'Tap Connor: punch · flick →: tackle' : 'Tap Connor to punch · flick right to tackle · tap a lane to dodge', { size: 11, bg: g.flat ? PAL.teal : PAL.ink });
      if (g.combo >= 3) plate(ctx, w * 0.2, h * 0.2, `COMBO x${g.combo}`, { size: 12, bg: '#ff6fae' });
    } else plate(ctx, w / 2, h * 0.93, g.dogT > 0 ? 'DOGPILED…' : w < 500 ? 'Tap runners to bulldoze them' : 'Tap a runner to bulldoze them with the ball', { size: 12, bg: g.dogT > 0 ? PAL.teal : PAL.red });
  };
  return g;
}
