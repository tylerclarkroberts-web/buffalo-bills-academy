// Vespa Touge, 2v2: two to a pink Vespa along the farm roads of Draper's Akagi farms at dusk (alfalfa and wheat, white
// fences, red barns, round bales, the Wasatch front behind, then the mountain pass with hairpins and guardrails). A
// pseudo-3D road from a chase camera. Two roles on the same seeded course:
//   DRIVER: hold the left or right half to steer; hold into a tight corner at speed to drift (drift points bank when you
//   straighten out); hold both halves to brake. Hay bales and cows cost speed.
//   SIDECAR: the driver is on autopilot; YOU lean the passenger. Hold the side of each turn as it arrives (the cue shows
//   it coming). A late or wrong lean spins the bike out: about a second and a half lost. Clean leans bank points.
// The other seat of your Vespa is a person (live) or a CPU (practice, or fewer than four players): the driver's run feels
// a CPU-style sidecar that misses a lean now and then, and the sidecar's run has a CPU driver that sometimes clips a bale.
// Score: driver = metres/10 + drift points; sidecar = metres/10 + clean-lean points. Team score = the pair's average.
import { paintBg } from '../p5/art.js';
import { PAL, TAU, rng, roundRect, sfx, buzz, clamp, offscreen, plate, meter, headSprite } from '../kit.js';
import { vespa, cow, cowPatches } from './art.js';
import { P5, rays, halftone, shout } from '../p5/style.js';

const SECS = 40, SEG = 200, ROAD_W = 2000, RUMBLE = 3, DRAW = 160, CAM_H = 1000, FOV = 100;
const CAM_D = 1 / Math.tan(((FOV / 2) * Math.PI) / 180);
const MAX_V = SEG * 55, ACCEL = MAX_V / 4, BRAKE = -MAX_V, DECEL = -MAX_V / 6, OFF_DECEL = -MAX_V / 1.6, OFF_LIMIT = MAX_V / 3.2, CENTRI = 0.32;

export function create({ w, h, seed, me, juice: J, world = {} }) {
  const r = rng(seed);
  const role = world.role === 'sidecar' ? 'sidecar' : 'driver', side = role === 'sidecar';
  const buddyHead = world.partner?.head || headSprite({ id: 'sidecar', avatar: { kind: 'gen', seed: 'Cousin Earwig' }, hatColor: '#2b2b33' });
  const segs = [];
  const lastY = () => (segs.length ? segs[segs.length - 1].p2.world.y : 0);
  const add = (curve, y, kind) => { const n = segs.length; segs.push({ i: n, p1: { world: { y: lastY(), z: n * SEG }, camera: {}, screen: {} }, p2: { world: { y, z: (n + 1) * SEG }, camera: {}, screen: {} }, curve, sprites: [], kind, dark: Math.floor(n / RUMBLE) % 2 }); };
  const ease = (a, b, p) => a + (b - a) * ((-Math.cos(p * Math.PI) / 2) + 0.5);
  const road = (enter, hold, leave, curve, hill, kind = 'farm') => {
    const y0 = lastY(), y1 = y0 + hill * SEG, n = enter + hold + leave;
    for (let i = 0; i < enter; i++) add(ease(0, curve, i / enter), ease(y0, y1, i / n), kind);
    for (let i = 0; i < hold; i++) add(curve, ease(y0, y1, (enter + i) / n), kind);
    for (let i = 0; i < leave; i++) add(ease(curve, 0, i / leave), ease(y0, y1, (enter + hold + i) / n), kind);
  };
  // The course: farm straights and sweepers, then the pass (hairpins), then back down through the farms. Seeded.
  road(20, 40, 20, 0, 0);
  for (let k = 0; k < 4; k++) road(25, 40 + Math.floor(r() * 30), 25, (r() < 0.5 ? -1 : 1) * (1.5 + r() * 2.5), (r() - 0.5) * 30);
  road(20, 30, 20, 0, 40, 'pass');
  for (let k = 0; k < 6; k++) road(15, 30 + Math.floor(r() * 15), 15, (k % 2 ? -1 : 1) * (5.5 + r() * 2), (r() - 0.3) * 20, 'pass');
  road(20, 40, 20, 0, -50, 'farm');
  for (let k = 0; k < 4; k++) road(25, 40 + Math.floor(r() * 30), 25, (r() < 0.5 ? -1 : 1) * (2 + r() * 3), (r() - 0.5) * 30);
  road(30, 60, 30, 0, 0);
  const total = segs.length * SEG;
  // every real turn on the course (|curve| above a floor, same direction): the lean has to match it. + = right.
  const corners = []; { let cur = null; segs.forEach((sg, n) => { const d = Math.abs(sg.curve) > 1.1 ? Math.sign(sg.curve) : 0; if (d && cur && cur.dir === d) { cur.z1 = (n + 1) * SEG; cur.peak = Math.max(cur.peak, Math.abs(sg.curve)); } else { if (cur && cur.z1 - cur.z0 >= 12 * SEG) corners.push(cur); cur = d ? { dir: d, z0: n * SEG, z1: (n + 1) * SEG, peak: Math.abs(sg.curve) } : null; } }); if (cur && cur.z1 - cur.z0 >= 12 * SEG) corners.push(cur); }
  const rc = rng(seed + 4242);
  for (const c of corners) { c.hair = c.peak >= 5; c.miss = rc() < (c.hair ? 0.2 : 0.1) ? (rc() < 0.5 ? 'late' : 'wrong') : null; }
  const cornerAt = (i) => { const c = corners[i % corners.length], off = Math.floor(i / corners.length) * total; return { c, z0: c.z0 + off, z1: c.z1 + off }; };
  const cn = { cur: 0, okT: 0, badT: 0, tot: 0, checked: false, failed: false };
  const GRACE = 0.42; // seconds into a turn to have the right side held
  // roadside scenery
  const patches = cowPatches(seed);
  segs.forEach((s, n) => {
    if (n < 4) return;
    if (s.kind === 'farm') {
      if (n % 4 === 0) { s.sprites.push({ k: 'post', x: -1.25 }); s.sprites.push({ k: 'post', x: 1.25 }); }
      if (n % 37 === 5) s.sprites.push({ k: r() < 0.5 ? 'barn' : 'silo', x: (r() < 0.5 ? -1 : 1) * (2.6 + r() * 2) });
      if (n % 23 === 3) s.sprites.push({ k: 'bale', x: (r() < 0.5 ? -1 : 1) * (1.6 + r() * 1.5) });
      if (n % 29 === 7) s.sprites.push({ k: 'tree', x: (r() < 0.5 ? -1 : 1) * (1.8 + r() * 2.5) });
      if (n % 53 === 11) s.sprites.push({ k: 'cow', x: (r() < 0.5 ? -1 : 1) * (1.7 + r() * 1.2), flip: r() < 0.5 });
      if (n % 41 === 20) s.sprites.push({ k: 'pole', x: -1.6 });
      if (n > 60 && n % 61 === 13) s.sprites.push({ k: 'bale', x: (r() - 0.5) * 1.1, hit: true, cpuMiss: r() < 0.22 });
    } else {
      if (Math.abs(s.curve) > 4 && n % 3 === 0) s.sprites.push({ k: 'chevron', x: s.curve > 0 ? 1.35 : -1.35, dir: Math.sign(s.curve) });
      if (n % 2 === 0) { s.sprites.push({ k: 'rail', x: -1.18 }); s.sprites.push({ k: 'rail', x: 1.18 }); }
      if (n % 9 === 4) s.sprites.push({ k: 'pine', x: (r() < 0.5 ? -1 : 1) * (1.9 + r() * 2.5) });
    }
  });
  segs[8].sprites.push({ k: 'sign', x: -1.7 });
  const g = { role, score: 0, over: false, time: SECS, t: 0, odo: 0, spin: 0, spinA: 0, streak: 0, cleans: 0, spins: 0, cueDir: 0, cueIn: 9, cpuLean: 0, vis: 0, flash: 0, pos: 0, v: 0, x: 0, steer: 0, drift: 0, driftPts: 0, sky: 0, bump: 0, metres: 0, lean: 0 };
  const keys = { l: false, r: false };
  const ptrs = new Map();
  const findSeg = (z) => segs[Math.floor(z / SEG) % segs.length];
  const spinOut = (why, who) => {
    if (g.spin > 0) return;
    g.spin = 1.4; g.spinA = 0; g.spins += 1; g.streak = 0; cn.failed = true; g.v *= 0.15; g.driftPts = 0; g.drift = 0;
    sfx.bad(); sfx.thud(); buzz([60, 40, 80]); J.shake(14); J.flash('#ffffff', 0.1);
    J.pop(w / 2, h * 0.42, why, { c: PAL.red, size: 30 }); if (who) J.pop(w / 2, h * 0.5, who, { c: PAL.cream, size: 14 });
    J.burst(w / 2, h * 0.8, { n: 22, colors: ['rgba(240,240,240,.8)', '#c9c4ba'], speed: 220, size: 11, life: 0.9, shape: 'ci' });
  };
  // The partner's lean when it is a CPU: on time most turns; now and then late or the wrong way (seeded, so it is the same each run).
  const cpuLeanFor = (A, carZ, v) => {
    const lead = Math.max(v, 4000) * 0.15;
    if (carZ < A.z0 - lead || carZ > A.z1) return 0;
    if (!A.c.miss) return A.c.dir;
    if (A.c.miss === 'wrong') return -A.c.dir;
    return carZ > A.z0 + Math.max(v, 4000) * (GRACE + 0.3) ? A.c.dir : 0; // late: gets there after the window
  };
  const cornerStep = (dt, lean, carZ, v) => {
    const A = cornerAt(cn.cur);
    g.cueDir = A.c.dir; g.cueIn = Math.max(0, (A.z0 - carZ) / Math.max(v, 4000)); g.cueHair = A.c.hair;
    if (carZ < A.z0) return;
    g.cueIn = 0; cn.tot += dt;
    if (lean === A.c.dir) cn.okT += dt; else if (lean === -A.c.dir) cn.badT += dt;
    if (!cn.checked && cn.tot >= GRACE) { cn.checked = true; if (cn.okT < 0.12 && !cn.failed) { const wrong = cn.badT > 0.12; spinOut(wrong ? 'WRONG WAY!' : 'LATE LEAN!', side ? null : `${(world.partner?.name || 'Your sidecar')} ${wrong ? 'leaned the wrong way' : 'was late'}`); } }
    if (carZ >= A.z1) {
      if (!cn.failed) {
        if (cn.tot > 0 && cn.okT / cn.tot >= 0.7 && cn.badT < 0.35) {
          g.streak += 1; g.cleans += 1;
          const pts = (A.c.hair ? 80 : 40) + Math.min(6, g.streak) * 8;
          if (side) g.bonus += pts; g.flash = 1; sfx.coin(); buzz(12);
          J.pop(w / 2, h * 0.4, side ? `CLEAN LEAN +${pts}` : (A.c.hair ? 'HAIRPIN CLEARED' : 'CLEAN'), { c: PAL.gold, size: side ? 26 : 18 });
        } else if (!(g.spin > 0)) spinOut('LEAN DROPPED!', side ? null : `${(world.partner?.name || 'Your sidecar')} dropped it`);
      }
      cn.cur += 1; cn.okT = cn.badT = cn.tot = 0; cn.checked = false; cn.failed = false;
    }
  };
  const input = () => {
    const L = keys.l || [...ptrs.values()].some((p) => p < w / 2), R = keys.r || [...ptrs.values()].some((p) => p >= w / 2);
    return { L, R, steer: (L ? -1 : 0) + (R ? 1 : 0), brake: L && R };
  };
  g.update = (dt) => {
    g.t += dt; g.time = Math.max(0, SECS - g.t); if (g.time <= 0) { bank(); g.over = true; return; }
    g.bump = Math.max(0, g.bump - dt); g.flash = Math.max(0, g.flash - dt * 2.5);
    const playerZ = CAM_H * CAM_D, seg = findSeg(g.pos + playerZ), sp = g.v / MAX_V, dx = dt * 2 * sp;
    const inp = input();
    let steer = side ? 0 : inp.steer;
    if (g.spin > 0) { g.spin -= dt; g.spinA += dt / 1.1 * TAU; steer = 0; g.v *= Math.pow(0.04, dt); if (g.spin <= 0) g.spinA = 0; }
    // the lean that counts: yours as the sidecar, the CPU partner's when you drive
    const leanIn = side ? (inp.brake ? 0 : inp.steer) : g.cpuLean;
    if (g.spin > 0) { if (!side) g.cpuLean = 0; }
    else cornerStep(dt, leanIn, g.odo + playerZ, g.v);
    if (!side) { const A = cornerAt(cn.cur); g.cpuLean = g.spin > 0 ? 0 : cpuLeanFor(A, g.odo + playerZ, g.v); }
    if (side) {
      // CPU driver on autopilot: holds the line, slows for the pass, swerves round most hay bales
      let tgt = Math.sin(g.t * 0.9) * 0.12;
      for (let k = 0; k < 16; k++) { const sg = segs[(seg.i + k) % segs.length]; for (const q of sg.sprites) if (q.hit && !q.done && !q.cpuMiss && Math.abs(q.x - g.x) < 0.6) tgt = q.x >= 0 ? q.x - 0.62 : q.x + 0.62; }
      if (g.spin <= 0) {
        const auto = clamp(sp * seg.curve * CENTRI + (tgt - g.x) * 3, -1, 1); g.x += dx * auto; 
        const want = MAX_V * (Math.abs(seg.curve) > 3 ? 0.78 : Math.abs(seg.curve) > 1.1 ? 0.88 : 0.97);
        g.v += (g.v < want ? ACCEL : -MAX_V / 3) * dt;
        g.vis = Math.abs(seg.curve) > 3 && g.v > MAX_V * 0.6 ? Math.min(1, g.vis + dt * 3) : Math.max(0, g.vis - dt * 4);
      }
      g.x -= dx * sp * seg.curve * CENTRI;
    } else {
      // drifting: steering into a tight corner at speed
      const into = steer !== 0 && Math.sign(seg.curve) === steer && Math.abs(seg.curve) > 3 && sp > 0.62;
      if (into) { if (!g.drift) { g.drift = 0.01; sfx.whoosh(); } g.drift = Math.min(1, g.drift + dt * 3); g.driftPts += dt * sp * Math.abs(seg.curve) * 26; if (Math.random() < 0.7) J.burst(w / 2 + (Math.random() - 0.5) * 60, h * 0.86, { n: 1, colors: ['rgba(240,240,240,.7)', 'rgba(220,220,225,.6)'], speed: 60, gravity: -40, size: 10, life: 0.8, shape: 'ci' }); }
      else if (g.drift) { g.drift = Math.max(0, g.drift - dt * 4); if (!g.drift) bank(); }
      g.x += dx * steer * (g.drift ? 1.25 : 1);
      g.x -= dx * sp * seg.curve * CENTRI * (g.drift ? 0.55 : 1);
      if (g.spin <= 0) g.v += (inp.brake ? BRAKE * 0.6 : ACCEL) * dt;
    }
    if (Math.abs(g.x) > 1.05) { if (g.v > OFF_LIMIT) g.v += OFF_DECEL * dt; if (Math.random() < 0.4) J.dust(w / 2 + (Math.random() - 0.5) * 80, h * 0.9, 1); }
    // obstacles in this segment
    for (const s of seg.sprites) if (s.hit && !s.done && Math.abs(g.x - s.x) < 0.3) { s.done = true; g.v *= 0.35; g.bump = 0.5; g.driftPts = 0; g.drift = 0; sfx.thud(); buzz([40, 30, 40]); J.shake(10); J.pop(w / 2, h * 0.5, 'HAY BALE!', { c: PAL.gold, size: 28 }); J.burst(w / 2, h * 0.7, { n: 24, colors: ['#f1d27c', '#c49a3e', '#e8c25a'], speed: 300, size: 6 }); }
    g.x = clamp(g.x, -2.2, 2.2);
    g.v = clamp(g.v, 0, MAX_V);
    g.pos = (g.pos + g.v * dt) % total; g.odo += g.v * dt;
    g.metres += g.v * dt / 20; // 20 world units ≈ a metre
    g.sky -= seg.curve * sp * dt * 0.012;
    const showLean = side ? leanIn : g.cpuLean;
    g.lean += (((side ? 0 : steer) + g.drift * Math.sign(seg.curve) + (side ? g.vis * Math.sign(seg.curve) : 0)) - g.lean) * Math.min(1, dt * 6);
    g.sideLean = (g.sideLean || 0) + (showLean - (g.sideLean || 0)) * Math.min(1, dt * 9);
    g.score = Math.floor(g.metres / 10) + g.banked + g.bonus;
  };
  g.bonus = 0;
  g.banked = 0;
  function bank() { if (g.driftPts >= 15) { const p = Math.round(g.driftPts); g.banked += p; sfx.coin(); buzz(15); J.pop(w / 2, h * 0.42, `DRIFT +${p}`, { c: '#ff6fae', size: Math.min(44, 22 + p / 20) }); } g.driftPts = 0; }
  g.down = (x, y, id) => { ptrs.set(id ?? 0, x); };
  g.move = (x, y, id) => { if (ptrs.has(id ?? 0)) ptrs.set(id ?? 0, x); };
  g.up = (x, y, id) => { ptrs.delete(id ?? 0); };
  g.key = (k, down) => { if (k === 'ArrowLeft' || k === 'a') keys.l = down; if (k === 'ArrowRight' || k === 'd') keys.r = down; };

  // backdrop layers (wider than the screen so they can scroll with the corners)
  let skyL = null, farL = null, nearL = null;
  const horizon = h * 0.47;
  const mk = () => {
    skyL = offscreen(w, horizon + 4, (x) => {
      x.fillStyle = P5.red; x.fillRect(0, 0, w, horizon + 4); rays(x, w * 0.62, horizon * 0.8, w * 1.4, { n: 22, a: 'rgba(0,0,0,.18)', b: 'rgba(0,0,0,0)' }); halftone(x, 0, 0, w, horizon, { color: P5.red2, gap: 9, max: 2.6, min: 0, dir: 'up', alpha: 0.6 });
      const sx = w * 0.62, sy = horizon * 0.8, gl = x.createRadialGradient(sx, sy, 4, sx, sy, w * 0.6); gl.addColorStop(0, 'rgba(255,255,255,.5)'); gl.addColorStop(0.12, 'rgba(255,255,255,.12)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gl; x.fillRect(0, 0, w, horizon);
      x.fillStyle = P5.paper; x.beginPath(); x.arc(sx, sy, w * 0.07, 0, TAU); x.fill(); x.strokeStyle = P5.ink; x.lineWidth = 3; x.stroke();
      x.fillStyle = 'rgba(255,255,255,.85)'; const rr = rng(2); for (let i = 0; i < 30; i++) { x.globalAlpha = 0.3 + rr() * 0.5; x.fillRect(rr() * w, rr() * horizon * 0.35, 1.2, 1.2); } x.globalAlpha = 1;
    });
    const range = (W, base, amp, cols, snow, seedR) => offscreen(W, base + 2, (x) => {
      const rr = rng(seedR), pts = []; let px = 0; while (px <= W) { pts.push([px, base - amp * (0.35 + rr() * 0.65)]); px += 18 + rr() * 40; } pts.push([W, pts[0][1]]);
      const mg = x.createLinearGradient(0, base - amp, 0, base); mg.addColorStop(0, cols[0]); mg.addColorStop(1, cols[1]);
      x.fillStyle = mg; x.beginPath(); x.moveTo(0, base + 2); pts.forEach(([a, b]) => x.lineTo(a, b)); x.lineTo(W, base + 2); x.fill();
      if (snow) { x.fillStyle = 'rgba(255,245,250,.85)'; pts.forEach(([a, b], i) => { if (b < base - amp * 0.7 && pts[i + 1]) { x.beginPath(); x.moveTo(a, b); x.lineTo(a - 10, b + 14); x.lineTo(a + 4, b + 10); x.lineTo(a + 14, b + 16); x.closePath(); x.fill(); } }); }
      // a sunlit edge
      x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1.5; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke();
    });
    farL = range(w * 3, horizon, h * 0.2, ['#2a2a30', '#1c1c21'], true, 7);
    nearL = range(w * 3, horizon, h * 0.08, ['#0b0b0d', '#0b0b0d'], false, 9);
  };
  const tile = (ctx, layer, off, y) => { const lw = w * 3, lh = layer.height / (layer.width / lw), o = ((((off % 1) + 1) % 1) * lw); ctx.drawImage(layer, -o, y, lw, lh); ctx.drawImage(layer, -o + lw, y, lw, lh); };

  const project = (p, cx, cy, cz) => { p.camera.x = (p.world.x || 0) - cx; p.camera.y = p.world.y - cy; p.camera.z = p.world.z - cz; p.screen.scale = CAM_D / p.camera.z; p.screen.x = w / 2 + p.screen.scale * p.camera.x * w / 2; p.screen.y = horizon - p.screen.scale * p.camera.y * horizon; p.screen.w = p.screen.scale * ROAD_W * w / 2; };
  const quad = (ctx, x1, y1, w1, x2, y2, w2, c) => { ctx.fillStyle = c; ctx.beginPath(); y1 += 0.6; y2 -= 0.6; ctx.moveTo(x1 - w1, y1); ctx.lineTo(x2 - w2, y2); ctx.lineTo(x2 + w2, y2); ctx.lineTo(x1 + w1, y1); ctx.closePath(); ctx.fill(); };

  const drawSprite = (ctx, s, sx, sy, sc, clip) => {
    const u = sc * w * 0.5 * 2.2; // px per "sprite unit"
    if (u < 0.02) return;
    ctx.save(); if (clip) { ctx.beginPath(); ctx.rect(0, 0, w, clip); ctx.clip(); }
    ctx.translate(sx, sy);
    switch (s.k) {
      case 'post': { ctx.fillStyle = '#f4efe4'; ctx.fillRect(-12 * u, -260 * u, 24 * u, 260 * u); ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.fillRect(4 * u, -260 * u, 8 * u, 260 * u); break; }
      case 'barn': { const bw = 900 * u, bh = 700 * u; ctx.fillStyle = '#b8352c'; ctx.fillRect(-bw / 2, -bh, bw, bh); ctx.fillStyle = '#8e231d'; ctx.beginPath(); ctx.moveTo(-bw * 0.56, -bh); ctx.lineTo(0, -bh * 1.45); ctx.lineTo(bw * 0.56, -bh); ctx.fill(); ctx.strokeStyle = '#fff1e0'; ctx.lineWidth = 22 * u; ctx.strokeRect(-bw * 0.2, -bh * 0.6, bw * 0.4, bh * 0.6); ctx.beginPath(); ctx.moveTo(-bw * 0.2, -bh * 0.6); ctx.lineTo(bw * 0.2, 0); ctx.moveTo(bw * 0.2, -bh * 0.6); ctx.lineTo(-bw * 0.2, 0); ctx.stroke(); ctx.fillStyle = 'rgba(255,180,120,.25)'; ctx.fillRect(-bw / 2, -bh, bw * 0.12, bh); break; }
      case 'silo': { const sw = 260 * u, sh = 1100 * u; const sg = ctx.createLinearGradient(-sw / 2, 0, sw / 2, 0); sg.addColorStop(0, '#ffffff'); sg.addColorStop(0.55, '#ffffff'); sg.addColorStop(0.56, '#c9c4ba'); sg.addColorStop(1, '#c9c4ba'); ctx.fillStyle = sg; ctx.fillRect(-sw / 2, -sh, sw, sh); ctx.beginPath(); ctx.arc(0, -sh, sw / 2, Math.PI, 0); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 1; i < 6; i++) ctx.fillRect(-sw / 2, -sh + (i * sh) / 6, sw, 6 * u); break; }
      case 'bale': { const R = 150 * u; ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, 0, R * 1.2, R * 0.25, 0, 0, TAU); ctx.fill(); const bg2 = ctx.createRadialGradient(-R * 0.3, -R * 1.2, R * 0.1, 0, -R, R); bg2.addColorStop(0, '#ffd21f'); bg2.addColorStop(0.6, '#ffd21f'); bg2.addColorStop(0.61, '#c99a00'); bg2.addColorStop(1, '#c99a00'); ctx.fillStyle = bg2; ctx.beginPath(); ctx.arc(0, -R, R, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(120,80,20,.5)'; ctx.lineWidth = Math.max(0.5, 6 * u); for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.arc(0, -R, (R * i) / 4, 0, TAU); ctx.stroke(); } break; }
      case 'tree': { const th = 900 * u; ctx.fillStyle = P5.ink; ctx.fillRect(-30 * u, -th * 0.45, 60 * u, th * 0.45); const tg = ctx.createRadialGradient(-80 * u, -th * 0.8, 20 * u, 0, -th * 0.7, 420 * u); tg.addColorStop(0, '#2a2a30'); tg.addColorStop(0.55, '#2a2a30'); tg.addColorStop(0.56, '#0b0b0d'); tg.addColorStop(1, '#0b0b0d'); ctx.fillStyle = tg; for (const [ox, oy, rr2] of [[0, -0.75, 340], [-200, -0.6, 240], [200, -0.62, 250], [0, -0.95, 230]]) { ctx.beginPath(); ctx.arc(ox * u, oy * th, rr2 * u, 0, TAU); ctx.fill(); } break; }
      case 'pine': { const ph = 1100 * u; ctx.fillStyle = P5.ink; ctx.fillRect(-25 * u, -ph * 0.2, 50 * u, ph * 0.2); for (let i = 0; i < 3; i++) { const yy = -ph * (0.15 + i * 0.27), ww = (360 - i * 90) * u; ctx.fillStyle = i % 2 ? '#1c1c21' : P5.ink; ctx.beginPath(); ctx.moveTo(-ww, yy); ctx.lineTo(0, yy - ph * 0.42); ctx.lineTo(ww, yy); ctx.fill(); } break; }
      case 'cow': { const s2 = 700 * u; if (s2 > 2) cow(ctx, 0, 0, s2, { patches, flip: s.flip, legs: 0, head: 0.6 + Math.sin(g.t * 2) * 0.1, tail: g.t * 4, shadow: s2 > 20 }); break; }
      case 'pole': { ctx.fillStyle = '#4a3324'; ctx.fillRect(-14 * u, -1400 * u, 28 * u, 1400 * u); ctx.fillRect(-220 * u, -1320 * u, 440 * u, 24 * u); break; }
      case 'rail': { ctx.fillStyle = '#c9ced6'; ctx.fillRect(-10 * u, -170 * u, 20 * u, 170 * u); break; }
      case 'chevron': { const cw = 380 * u, chh = 300 * u; ctx.fillStyle = '#3a3a3a'; ctx.fillRect(-12 * u, -chh - 200 * u, 24 * u, 200 * u + chh); ctx.fillStyle = '#ffd400'; roundRect(ctx, -cw / 2, -chh - 200 * u, cw, chh, 20 * u); ctx.fill(); ctx.fillStyle = '#111'; ctx.save(); ctx.translate(0, -chh / 2 - 200 * u); ctx.scale(s.dir, 1); for (const ox of [-90, 50]) { ctx.beginPath(); ctx.moveTo((ox - 40) * u, -110 * u); ctx.lineTo((ox + 50) * u, 0); ctx.lineTo((ox - 40) * u, 110 * u); ctx.lineTo((ox - 90) * u, 110 * u); ctx.lineTo(ox * u, 0); ctx.lineTo((ox - 90) * u, -110 * u); ctx.fill(); } ctx.restore(); break; }
      case 'sign': { const sw2 = 1400 * u, sh2 = 520 * u; ctx.fillStyle = '#4a3324'; ctx.fillRect(-sw2 * 0.4, -sh2 - 500 * u, 30 * u, 500 * u + sh2); ctx.fillRect(sw2 * 0.4 - 30 * u, -sh2 - 500 * u, 30 * u, 500 * u + sh2); ctx.fillStyle = '#fbf3e4'; roundRect(ctx, -sw2 / 2, -sh2 - 500 * u, sw2, sh2, 30 * u); ctx.fill(); ctx.strokeStyle = '#1d130c'; ctx.lineWidth = 14 * u; ctx.stroke(); ctx.fillStyle = '#1d130c'; ctx.textAlign = 'center'; ctx.font = `${Math.max(1, Math.round(200 * u))}px Rye, serif`; ctx.fillText('AKAGI FARMS', 0, -sh2 - 500 * u + 230 * u); ctx.font = `700 ${Math.max(1, Math.round(110 * u))}px 'JetBrains Mono', monospace`; ctx.fillStyle = '#c75a8b'; ctx.fillText('DRAPER · UTAH', 0, -sh2 - 500 * u + 400 * u); break; }
      default: break;
    }
    ctx.restore();
  };

  // fence and guardrail run along the road: a strip between this segment's near and far edge at a fixed offset
  const railStrip = (ctx, s) => {
    const p1 = s.p1.screen, p2 = s.p2.screen, pass = s.kind === 'pass';
    const off = pass ? 1.18 : 1.25, bars = pass ? [[170, 70]] : [[220, 18], [130, 18]];
    const u1 = p1.scale * w * 1.1, u2 = p2.scale * w * 1.1;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, s.clip); ctx.clip();
    for (const side of [-1, 1]) {
      const x1 = p1.x + side * off * p1.w, x2 = p2.x + side * off * p2.w;
      for (const [top, th] of bars) {
        ctx.fillStyle = pass ? (s.dark ? '#dfe3e8' : '#b9c0c9') : (s.dark ? '#f4efe4' : '#e9e2d4');
        ctx.beginPath(); ctx.moveTo(x1, p1.y - top * u1); ctx.lineTo(x2, p2.y - top * u2); ctx.lineTo(x2, p2.y - (top - th) * u2); ctx.lineTo(x1, p1.y - (top - th) * u1); ctx.closePath(); ctx.fill();
        if (pass) { ctx.fillStyle = 'rgba(40,50,60,.35)'; ctx.beginPath(); ctx.moveTo(x1, p1.y - (top - th * 0.55) * u1); ctx.lineTo(x2, p2.y - (top - th * 0.55) * u2); ctx.lineTo(x2, p2.y - (top - th) * u2); ctx.lineTo(x1, p1.y - (top - th) * u1); ctx.closePath(); ctx.fill(); }
      }
    }
    ctx.restore();
  };

  g.draw = (ctx) => {
    if (!skyL) mk();
    // the painted sky and mountains above the horizon (the vector sky until it loads), drifting with the corners
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, horizon + 4); ctx.clip();
    ctx.translate(-w * 0.075 + Math.sin(g.sky / w) * w * 0.07, 0);
    const painted = paintBg(ctx, 'vespa', w * 1.15, h, { fx: 0.5, fy: 0.42, dim: 0.05 });
    ctx.restore();
    if (!painted) { ctx.drawImage(skyL, 0, 0, w, horizon + 4); tile(ctx, farL, g.sky * 0.5, horizon - farL.height / (farL.width / (w * 3)) + 2); }
    tile(ctx, nearL, g.sky, horizon - nearL.height / (nearL.width / (w * 3)) + 2);
    const base = findSeg(g.pos), basePct = (g.pos % SEG) / SEG, playerZ = CAM_H * CAM_D;
    const pseg = findSeg(g.pos + playerZ), ppct = ((g.pos + playerZ) % SEG) / SEG;
    const py = pseg.p1.world.y + (pseg.p2.world.y - pseg.p1.world.y) * ppct;
    let maxy = h, x = 0, dx = -(base.curve * basePct);
    const shown = [];
    for (let n = 0; n < DRAW; n++) {
      const s = segs[(base.i + n) % segs.length], looped = s.i < base.i, off = looped ? total : 0;
      s.clip = maxy;
      project(s.p1, g.x * ROAD_W - x, py + CAM_H, g.pos - off);
      project(s.p2, g.x * ROAD_W - x - dx, py + CAM_H, g.pos - off);
      x += dx; dx += s.curve;
      if (s.p1.camera.z <= CAM_D || s.p2.screen.y >= s.p1.screen.y || s.p2.screen.y >= maxy) continue;
      const p1 = s.p1.screen, p2 = s.p2.screen, fog = clamp(n / DRAW, 0, 1);
      const pass = s.kind === 'pass';
      // ground: alfalfa / wheat strips on the farm, dark pine floor on the pass
      const grass = pass ? (s.dark ? '#1c1c21' : '#222228') : (Math.floor(s.i / 12) % 3 === 2 ? (s.dark ? '#5a0a0e' : '#6a0d12') : (s.dark ? '#141418' : '#1a1a1f'));
      ctx.fillStyle = grass; ctx.fillRect(0, p2.y - 0.6, w, p1.y - p2.y + 1.6);
      const rw1 = p1.w / 11, rw2 = p2.w / 11;
      quad(ctx, p1.x, p1.y, p1.w + rw1, p2.x, p2.y, p2.w + rw2, pass ? (s.dark ? '#e5161d' : '#ffffff') : (s.dark ? '#e5161d' : '#ffffff'));
      quad(ctx, p1.x, p1.y, p1.w, p2.x, p2.y, p2.w, s.dark ? '#2e2e35' : '#35353d');
      if (s.dark) { const l1 = p1.w / 40, l2 = p2.w / 40; quad(ctx, p1.x, p1.y, l1, p2.x, p2.y, l2, pass ? '#ffd21f' : '#ffffff'); }
      if (fog > 0.35) { ctx.fillStyle = `rgba(214,150,150,${(fog - 0.35) * 0.9})`; ctx.fillRect(0, p2.y, w, p1.y - p2.y + 1); }
      maxy = p1.y; shown.push(s);
    }
    // sprites, far to near
    for (let i = shown.length - 1; i >= 0; i--) {
      const s = shown[i];
      railStrip(ctx, s);
      for (const sp of s.sprites) {
        if (sp.done) continue;
        const sc = s.p1.screen.scale, sx = s.p1.screen.x + sc * sp.x * ROAD_W * w / 2, sy = s.p1.screen.y;
        drawSprite(ctx, sp, sx, sy, sc, s.clip);
      }
    }
    // you, the Vespa and your buddy
    const bob = Math.sin(g.t * 30) * (g.v / MAX_V) * 1.2 + (g.bump ? Math.sin(g.t * 60) * 4 : 0);
    const rider = side ? { head: buddyHead, color: world.partner?.color || '#2b2b33' } : { head: me.head, color: me.color };
    ctx.save(); if (g.spin > 0) { ctx.translate(w / 2, h * 0.9 + bob); ctx.rotate(g.spinA); ctx.translate(-w / 2, -(h * 0.9 + bob)); }
    vespa(ctx, rider, side ? me.head : buddyHead, w / 2 - 14, h * 0.9 + bob, w * 0.42, { lean: g.lean, drift: (g.drift || g.vis) * Math.sign(pseg.curve), t: g.t, brake: g.bump > 0 || g.spin > 0, sideLean: g.sideLean || 0, you: role });
    ctx.restore();
    // speed lines at the edges when flat out
    const spd = g.v / MAX_V; if (spd > 0.8) { ctx.strokeStyle = `rgba(255,255,255,${(spd - 0.8) * 1.5})`; ctx.lineWidth = 2; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + g.t * 3, rr = w * 0.55 + ((g.t * 900 + i * 97) % 120); const cx2 = w / 2 + Math.cos(a) * rr, cy2 = h * 0.55 + Math.sin(a) * rr * 0.8; ctx.beginPath(); ctx.moveTo(cx2, cy2); ctx.lineTo(cx2 + Math.cos(a) * 30, cy2 + Math.sin(a) * 24); ctx.stroke(); } }
    // HUD: speed, drift counter
    const kmh = Math.round(spd * 68);
    shout(ctx, String(kmh), 20, h * 0.135, 36, { align: 'left', rot: -0.05 }); ctx.save(); ctx.font = '36px Anton, Impact, sans-serif'; const kw = ctx.measureText(String(kmh)).width; ctx.restore(); plate(ctx, 30 + kw, h * 0.14, 'MPH', { size: 10, align: 'left', bg: PAL.red });
    meter(ctx, 16, h * 0.17, w * 0.32, 6, spd, { color: '#ff6fae' });
    if (!side && g.drift && g.driftPts > 3) plate(ctx, w / 2, h * 0.3, `DRIFT ${Math.round(g.driftPts)}`, { size: 18, bg: '#ff6fae', font: 'Anton', weight: 400 });
    if (g.t < 3) plate(ctx, w / 2, h * 0.5, side ? 'You are the SIDECAR: hold the side of each turn' : 'Hold left / right to steer · hold both to brake', { size: 12 });
    // the lean cue (sidecar) or the partner's lean (driver)
    if (side) {
      const soon = g.cueIn < 0.8, arrow = g.cueDir > 0 ? 'LEAN RIGHT ▶' : '◀ LEAN LEFT', on = g.cueIn <= 0;
      const mine = g.sideLean > 0.4 ? 1 : g.sideLean < -0.4 ? -1 : 0, ok = mine === g.cueDir;
      const col = g.spin > 0 ? PAL.red : on ? (ok ? '#17d6e6' : PAL.red) : soon ? P5.gold : PAL.ink;
      if (g.spin <= 0) plate(ctx, w / 2, h * 0.215, on ? arrow + (ok ? '  ✓' : '  !') : `${arrow}  ${g.cueIn.toFixed(1)}s`, { size: soon || on ? 17 : 13, bg: col, font: 'Anton', weight: 400 });
      else plate(ctx, w / 2, h * 0.215, 'SPUN OUT… hang on', { size: 15, bg: PAL.red });
      // a lean gauge across the bottom: the knob is you, the notch is the side you need
      const gx = w * 0.3, gw = w * 0.4, gy = h * 0.965; ctx.save(); ctx.fillStyle = 'rgba(11,11,13,.8)'; roundRect(ctx, gx, gy - 6, gw, 12, 6); ctx.fill(); ctx.strokeStyle = P5.paper; ctx.lineWidth = 1.5; ctx.stroke();
      if (g.cueIn < 1.2) { ctx.fillStyle = g.cueDir > 0 ? 'rgba(255,212,0,.9)' : 'rgba(255,212,0,.9)'; const nx = g.cueDir > 0 ? gx + gw * 0.82 : gx + gw * 0.04; ctx.fillRect(nx, gy - 6, gw * 0.14, 12); }
      ctx.fillStyle = ok && on ? '#17d6e6' : P5.paper; ctx.beginPath(); ctx.arc(gx + gw * (0.5 + g.sideLean * 0.42), gy, 9, 0, TAU); ctx.fill(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
      if (g.cueIn > 0 && g.cueIn < 1.8 && g.spin <= 0) { // a big arrow on the side the turn is coming from
        const a = 0.25 + 0.35 * Math.abs(Math.sin(g.t * 9)) * (g.cueIn < 0.9 ? 1 : 0.5), cx = g.cueDir > 0 ? w * 0.84 : w * 0.16, cy = h * 0.45, sz = w * 0.09 * (1 + (1.8 - g.cueIn) * 0.1);
        ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = P5.gold; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3; ctx.beginPath(); const d = g.cueDir; ctx.moveTo(cx + d * sz, cy); ctx.lineTo(cx - d * sz * 0.3, cy - sz); ctx.lineTo(cx - d * sz * 0.3, cy - sz * 0.4); ctx.lineTo(cx - d * sz, cy - sz * 0.4); ctx.lineTo(cx - d * sz, cy + sz * 0.4); ctx.lineTo(cx - d * sz * 0.3, cy + sz * 0.4); ctx.lineTo(cx - d * sz * 0.3, cy + sz); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
      }
      if (g.streak > 1) plate(ctx, w * 0.82, h * 0.3, `x${g.streak} CLEAN`, { size: 11, bg: '#ff6fae' });
    } else {
      const pn = world.partner?.name || 'Sidecar';
      plate(ctx, w * 0.2, h * 0.255, `${pn.toUpperCase()} LEANS ${g.cpuLean > 0 ? 'RIGHT ▶' : g.cpuLean < 0 ? '◀ LEFT' : '· READY'}`, { size: 10, bg: g.spin > 0 ? PAL.red : PAL.ink });
    }
    const prog = (g.pos / total);
    meter(ctx, w * 0.6, h * 0.17, w * 0.34, 6, prog, { color: PAL.cream, label: segs[Math.floor(g.pos / SEG)]?.kind === 'pass' ? 'THE PASS' : 'THE FARMS' });
  };
  return g;
}
