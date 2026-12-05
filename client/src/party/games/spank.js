// Birthday Spankings: a backyard party at the ranch. One of you is the birthday kid (party hat on); everyone else has
// a paddle. Kid: drag to run (the kid follows your finger), grab cake slices to sprint, survive until the candles on
// the cake burn down. Kid score: 60 a second still running + 120 per slice, minus 140 per swat taken. Paddle: drag to
// chase, tap (or just bump into them) to swat when close. Paddle score: 120 per swat landed, more for a swat streak.
// Pure slapstick: paddles, stars, OOF. Who wins is decided on the server: the kid escapes by outscoring every paddle.
import { PAL, TAU, rng, roundRect, sfx, buzz, clamp, offscreen, plate, meter, softShadow, SEAT_COLORS, headSprite } from '../kit.js';
import { chibi, cake, balloon } from './art.js';

const SECS = 25, SWAT_R = 46, KID_V = 175, CHASE_V = 150;

export function create({ w, h, seed, me, juice: J, world = {} }) {
  const r = rng(seed);
  const kidRole = world.role === 'kid';
  const fieldTop = h * 0.2, fieldBot = h * 0.94;
  const g = { score: 0, over: false, time: SECS, t: 0, swats: 0, taken: 0, slices: 0, streak: 0, sprint: 0, cool: 0, aim: null };
  // The cast: you, plus the others (their real heads when you're at a table, CPU cousins in practice).
  const others = (world.people || []).filter((p) => !p.me);
  while (others.length < 3) { const n = ['Cousin Earwig', 'Pecos Pill Bug', 'Mae Thistle'][others.length]; others.push({ name: n.split(' ')[0], color: SEAT_COLORS[(others.length + 1) % 4], head: headSprite({ id: n, avatar: { kind: 'gen', seed: n }, hatColor: ['#2b2b33', '#c9b28a', '#7a2f2a'][others.length] }) }); }
  const kidP = kidRole ? null : (world.people || []).find((p) => world.kid != null && p.seat === world.kid) || others[0];
  const you = { x: w / 2, y: (fieldTop + fieldBot) / 2, vx: 0, vy: 0, swing: 0, hit: 0, head: me.head, color: me.color };
  const mk = (p, x, y) => ({ x, y, vx: 0, vy: 0, swing: 0, hit: 0, dizzy: 0, head: p.head, color: p.color || PAL.blue, name: p.name, wob: r() * TAU, think: 0, tx: x, ty: y });
  // Kid mode: you're chased by up to three paddles. Paddle mode: the kid (AI) flees; two other paddles compete with you.
  const chasers = kidRole ? others.slice(0, 3).map((p, i) => mk(p, i === 0 ? 30 : i === 1 ? w - 30 : w / 2, i === 2 ? fieldBot - 20 : fieldTop + 20)) : others.filter((p) => p !== kidP).slice(0, 2).map((p, i) => mk(p, i ? w - 40 : 40, fieldBot - 30));
  const kid = kidRole ? you : mk(kidP || others[0], w / 2, fieldTop + 70);
  if (!kidRole) { you.x = w / 2; you.y = fieldBot - 60; }
  const slices = []; let nextSlice = 2.5;
  const balloons = Array.from({ length: 7 }, (_, i) => ({ x: 20 + i * (w - 40) / 6, y: h * 0.1 + (i % 2) * 14, c: ['#ff7eb6', '#7cc6ff', '#ffd84a', '#8be38f', '#c8a2ff'][i % 5] }));
  let bg = null;
  const finger = { x: you.x, y: you.y, on: false };
  const clampF = (o) => { o.x = clamp(o.x, 34, w - 34); o.y = clamp(o.y, fieldTop + 40, fieldBot); };
  const swatPop = (x, y, by) => { const words = ['SWAT!', 'OOF', 'WHAP!', 'THWACK', 'YEOWCH']; J.pop(x, y - 80, words[Math.floor(Math.random() * words.length)], { c: by ? PAL.gold : PAL.cream, size: by ? 32 : 24 }); J.burst(x, y - 60, { n: 10, colors: [PAL.gold, '#fff3a8', PAL.cream], shape: 'star', size: 9, speed: 240 }); J.shake(by ? 9 : 5); };

  g.update = (dt) => {
    g.t += dt; g.time = Math.max(0, SECS - g.t); if (g.time <= 0) { g.over = true; if (kidRole) { J.pop(w / 2, h * 0.4, 'ESCAPED!', { c: PAL.gold, size: 44 }); } return; }
    g.sprint = Math.max(0, g.sprint - dt); g.cool = Math.max(0, g.cool - dt);
    you.swing = Math.max(0, you.swing - dt * 4); you.hit = Math.max(0, you.hit - dt);
    // you follow your finger
    const sp = (kidRole ? KID_V : CHASE_V + 20) * (g.sprint > 0 ? 1.55 : 1) * (you.hit > 0 ? 0.35 : 1);
    if (finger.on) { const dx = finger.x - you.x, dy = finger.y - 40 - you.y, d = Math.hypot(dx, dy); if (d > 4) { you.vx = (dx / d) * Math.min(sp, d * 8); you.vy = (dy / d) * Math.min(sp, d * 8); } else { you.vx *= 0.8; you.vy *= 0.8; } }
    else { you.vx *= Math.pow(0.02, dt); you.vy *= Math.pow(0.02, dt); }
    you.x += you.vx * dt; you.y += you.vy * dt; clampF(you);
    // cake slices to grab
    nextSlice -= dt; if (nextSlice <= 0 && slices.length < 2) { slices.push({ x: 40 + r() * (w - 80), y: fieldTop + 60 + r() * (fieldBot - fieldTop - 80), t: 0 }); nextSlice = 3 + r() * 2; }
    for (let i = slices.length - 1; i >= 0; i--) {
      const s = slices[i]; s.t += dt;
      const taker = kidRole ? you : kid;
      if (Math.hypot(taker.x - s.x, taker.y - s.y) < 30) { slices.splice(i, 1); if (kidRole) { g.sprint = 2.2; g.slices += 1; g.score += 120; sfx.coin(); J.pop(s.x, s.y - 30, 'SPRINT +120', { c: PAL.gold, size: 20 }); J.burst(s.x, s.y, { n: 12, colors: ['#ff7eb6', '#fff', PAL.gold], size: 5 }); } else kid.sprint = 2; }
    }
    if (kidRole) {
      g.score += 60 * dt;
      for (const c of chasers) {
        c.swing = Math.max(0, c.swing - dt * 4); c.dizzy = Math.max(0, c.dizzy - dt);
        const lead = 0.35, tx = you.x + you.vx * lead, ty = you.y + you.vy * lead;
        const dx = tx - c.x + Math.sin(g.t * 1.3 + c.wob) * 40, dy = ty - c.y, d = Math.hypot(dx, dy) || 1;
        const v = (CHASE_V + g.t * 3) * (c.dizzy > 0 ? 0.25 : 1);
        c.vx = (dx / d) * v; c.vy = (dy / d) * v; c.x += c.vx * dt; c.y += c.vy * dt; clampF(c);
        if (Math.hypot(you.x - c.x, you.y - c.y) < SWAT_R && c.swing <= 0 && you.hit <= 0) {
          c.swing = 1; you.hit = 0.7; g.taken += 1; g.score = Math.max(0, g.score - 140); c.dizzy = 0.9;
          sfx.thud(); buzz([30, 20, 30]); swatPop(you.x, you.y, false); J.flash('#ff7eb6', 0.08);
          const dx2 = you.x - c.x, dy2 = you.y - c.y, d2 = Math.hypot(dx2, dy2) || 1; you.x += (dx2 / d2) * 40; you.y += (dy2 / d2) * 40; clampF(you);
        }
      }
      // chasers don't stack on each other
      for (const a of chasers) for (const b of chasers) if (a !== b) { const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy); if (d < 36 && d > 0) { a.x += (dx / d) * (36 - d) * 0.5; a.y += (dy / d) * (36 - d) * 0.5; } }
    } else {
      // the kid flees: away from the nearest paddle, toward cake, bouncing off fences
      kid.hit = Math.max(0, kid.hit - dt); kid.sprint = Math.max(0, (kid.sprint || 0) - dt);
      kid.think -= dt;
      if (kid.think <= 0) {
        kid.think = 0.25;
        const threats = [you, ...chasers];
        let ax = 0, ay = 0; for (const c of threats) { const dx = kid.x - c.x, dy = kid.y - c.y, d = Math.hypot(dx, dy) || 1; ax += (dx / d) * (220 / d); ay += (dy / d) * (220 / d); }
        ax += 70 / Math.max(8, kid.x - 20) - 70 / Math.max(8, w - 20 - kid.x); ay += 70 / Math.max(8, kid.y - fieldTop - 30) - 70 / Math.max(8, fieldBot - kid.y);
        ax += (w / 2 - kid.x) * 0.004; ay += ((fieldTop + fieldBot) / 2 - kid.y) * 0.004;
        const s = slices[0]; if (s) { ax += (s.x - kid.x) * 0.004; ay += (s.y - kid.y) * 0.004; }
        const d = Math.hypot(ax, ay) || 1; kid.tx = ax / d; kid.ty = ay / d;
      }
      const v = (KID_V - 10) * (kid.hit > 0 ? 0.45 : 1) * (kid.sprint > 0 ? 1.4 : 1);
      kid.vx += (kid.tx * v - kid.vx) * Math.min(1, dt * 5); kid.vy += (kid.ty * v - kid.vy) * Math.min(1, dt * 5);
      kid.x += kid.vx * dt; kid.y += kid.vy * dt; clampF(kid);
      for (const c of chasers) {
        c.swing = Math.max(0, c.swing - dt * 4);
        const dx = kid.x - c.x + Math.sin(g.t + c.wob) * 30, dy = kid.y - c.y, d = Math.hypot(dx, dy) || 1, v2 = CHASE_V - 15;
        c.x += (dx / d) * v2 * dt; c.y += (dy / d) * v2 * dt; clampF(c);
        if (d < SWAT_R && c.swing <= 0 && kid.hit <= 0) { c.swing = 1; kid.hit = 0.6; sfx.thud(); swatPop(kid.x, kid.y, false); }
      }
      // your swat lands on contact too (a tap swings sooner)
      if (Math.hypot(kid.x - you.x, kid.y - you.y) < SWAT_R * 0.8 && kid.hit <= 0 && g.cool <= 0) swat();
    }
  };
  const swat = () => {
    if (kidRole || g.cool > 0) return;
    you.swing = 1; g.cool = 0.35;
    const d = Math.hypot(kid.x - you.x, kid.y - you.y);
    if (d < SWAT_R && kid.hit <= 0) {
      g.swats += 1; g.streak += 1; const pts = 120 + Math.min(4, g.streak - 1) * 20; g.score += pts; kid.hit = 0.6;
      const dx = kid.x - you.x, dy = kid.y - you.y, dd = d || 1; kid.x += (dx / dd) * 46; kid.y += (dy / dd) * 46; clampF(kid);
      sfx.bang(); buzz([25, 20, 40]); swatPop(kid.x, kid.y, true); J.pop(kid.x, kid.y - 116, `+${pts}`, { c: PAL.gold, size: 20 });
      if (g.streak >= 3) J.pop(w / 2, fieldTop + 30, `${g.streak} SWATS IN A ROW`, { c: PAL.gold, size: 20 });
    } else { g.streak = 0; sfx.whoosh(); }
  };
  g.down = (x, y) => { finger.on = true; finger.x = x; finger.y = y; if (!kidRole && Math.hypot(kid.x - you.x, kid.y - you.y) < SWAT_R * 1.6) swat(); };
  g.move = (x, y) => { finger.x = x; finger.y = y; };
  g.up = () => { finger.on = false; };
  g.key = (k, down) => { if (down && k === ' ') swat(); };

  g.draw = (ctx) => {
    bg ||= offscreen(w, h, (x) => {
      // a ranch backyard from above: mown grass stripes, a picket fence, string of lights, picnic table
      const gg = x.createLinearGradient(0, 0, 0, h); gg.addColorStop(0, '#7fbf5e'); gg.addColorStop(1, '#4f9a45'); x.fillStyle = gg; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 12; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,.06)' : 'rgba(0,40,0,.05)'; x.fillRect(0, fieldTop + i * (h - fieldTop) / 12, w, (h - fieldTop) / 12); }
      const rr = rng(seed + 3); for (let i = 0; i < 500; i++) { x.strokeStyle = rr() < 0.5 ? 'rgba(30,80,20,.25)' : 'rgba(200,255,170,.18)'; x.lineWidth = 1; const px = rr() * w, py = fieldTop + rr() * (h - fieldTop); x.beginPath(); x.moveTo(px, py); x.lineTo(px + (rr() - 0.5) * 3, py - 4); x.stroke(); }
      // farmhouse porch strip at the top
      const pg = x.createLinearGradient(0, 0, 0, fieldTop); pg.addColorStop(0, '#c98a5a'); pg.addColorStop(1, '#a86a3f'); x.fillStyle = pg; x.fillRect(0, 0, w, fieldTop);
      for (let px = 0; px < w; px += 18) { x.fillStyle = 'rgba(70,35,15,.25)'; x.fillRect(px, 0, 1.5, fieldTop); }
      x.fillStyle = '#fbf3e4'; for (let px = 6; px < w; px += 16) { roundRect(x, px, fieldTop - 26, 9, 30, 3); x.fill(); } x.fillRect(0, fieldTop - 16, w, 4); x.fillRect(0, fieldTop - 6, w, 4);
      x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, fieldTop + 4, w, 6);
      // string lights
      x.strokeStyle = 'rgba(40,25,10,.6)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(0, fieldTop + 12); x.quadraticCurveTo(w / 2, fieldTop + 44, w, fieldTop + 12); x.stroke();
      for (let k = 0; k < 13; k++) { const t = (k + 0.5) / 13, lx = t * w, ly = (1 - t) * (1 - t) * (fieldTop + 12) + 2 * (1 - t) * t * (fieldTop + 44) + t * t * (fieldTop + 12) + 5; const gl = x.createRadialGradient(lx, ly, 0, lx, ly, 14); gl.addColorStop(0, 'rgba(255,236,170,.9)'); gl.addColorStop(1, 'rgba(255,236,170,0)'); x.fillStyle = gl; x.beginPath(); x.arc(lx, ly, 14, 0, TAU); x.fill(); x.fillStyle = '#fff6cf'; x.beginPath(); x.arc(lx, ly, 2.6, 0, TAU); x.fill(); }
      // picnic table with a checked cloth
      const tx = w * 0.72, ty = fieldBot - 30;
      x.fillStyle = 'rgba(0,0,0,.2)'; roundRect(x, tx - 44, ty - 14, 96, 42, 8); x.fill();
      x.fillStyle = '#fff'; roundRect(x, tx - 48, ty - 22, 96, 40, 6); x.fill();
      x.fillStyle = '#e0453a'; for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) x.fillRect(tx - 48 + i * 12, ty - 22 + j * 10, 12, 10);
      x.strokeStyle = 'rgba(29,19,12,.6)'; x.lineWidth = 1.5; roundRect(x, tx - 48, ty - 22, 96, 40, 6); x.stroke();
    });
    ctx.drawImage(bg, 0, 0, w, h);
    for (const b of balloons) balloon(ctx, b.x, b.y, 22, b.c, g.t);
    // the cake (the clock): candles burn down as time runs
    cake(ctx, w * 0.2, fieldTop + 64, 72, { burn: 1 - g.time / SECS, t: g.t });
    for (const s of slices) { const bob = Math.sin(s.t * 5) * 3; softShadow(ctx, s.x, s.y + 6, 16, 5); ctx.save(); ctx.translate(s.x, s.y - 6 + bob); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, 6, 16, 5, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#f49ac1'; ctx.beginPath(); ctx.moveTo(-12, 2); ctx.lineTo(12, 2); ctx.lineTo(0, -14); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fff6fb'; ctx.fillRect(-12, -2, 24, 3); ctx.fillStyle = PAL.red; ctx.beginPath(); ctx.arc(0, -12, 3, 0, TAU); ctx.fill(); ctx.restore(); }
    // characters, back to front
    const all = [{ o: you, me: true }, ...chasers.map((o) => ({ o })), ...(kidRole ? [] : [{ o: kid, kid: true }])].sort((a, b) => a.o.y - b.o.y);
    for (const { o, me: isMe, kid: isKid } of all) {
      const moving = Math.hypot(o.vx, o.vy) > 20, isTheKid = (kidRole && isMe) || isKid;
      if (isMe) { ctx.save(); ctx.strokeStyle = PAL.cream; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.ellipse(o.x, o.y + 4, 30, 11, 0, 0, TAU); ctx.stroke(); ctx.restore(); }
      if (g.sprint > 0 && isMe && kidRole) { ctx.fillStyle = 'rgba(255,255,255,.4)'; for (let i = 1; i < 4; i++) { ctx.globalAlpha = 0.3 / i; ctx.beginPath(); ctx.ellipse(o.x - o.vx * 0.03 * i, o.y - 30 - o.vy * 0.03 * i, 18, 26, 0, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1; }
      chibi(ctx, o.head, o.x, o.y, 84, o.color, { t: g.t + (o.wob || 0), moving, paddle: !isTheKid, swing: o.swing, crown: isTheKid, dizzy: o.dizzy || 0, hit: o.hit || 0 });
      if (!isMe) plate(ctx, o.x, o.y + 16, isTheKid ? `🎂 ${o.name}` : o.name, { size: 10 });
    }
    // HUD strip
    if (kidRole) {
      plate(ctx, w / 2, h * 0.9 + 18, g.sprint > 0 ? 'SPRINTING' : 'Drag to run · grab cake to sprint', { size: 12, bg: g.sprint > 0 ? 'rgba(212,61,130,.9)' : 'rgba(29,19,12,.72)' });
      plate(ctx, w - 12, fieldTop + 64, `Swats taken ${g.taken}`, { size: 11, align: 'right' });
    } else {
      plate(ctx, w / 2, h * 0.9 + 18, 'Drag to chase · tap to swat', { size: 12 });
      plate(ctx, w - 12, fieldTop + 64, `Your swats ${g.swats}`, { size: 11, align: 'right', bg: 'rgba(201,138,27,.9)' });
    }
    meter(ctx, w * 0.36, fieldTop + 92, w * 0.5, 8, g.time / SECS, { color: '#ffb02e', label: 'Candles' });
  };
  return g;
}
