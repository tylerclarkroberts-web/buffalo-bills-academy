// The eleven big-pot shows. draw(g, S, t) paints second t of a scene; S carries the screen, the winners and the
// roasted. cues are [second, sound] pairs for sfx.js. Nothing here is random, so the whole table sees one show.
import {
  TAU, clamp, lerp, seg, easeOut, easeIn, easeInOut, backOut, rnd, lane, rrect, sky, alley, neon, banner, popup, nametag, head,
  bowler, pin, ball, star, burst, shockwave, fireworks, confetti, chip, text, mono,
} from './kit.js';

const hop = (t, hz = 2.5) => Math.abs(Math.sin(t * Math.PI * hz));
const flashOn = (t, hz = 2) => Math.floor(t * hz * 2) % 2 === 0;
const wh = (S, z = 0, k = 1) => 218 * S.U * lane(S, 0, z).s * k;
const ph = (S, z, k = 1) => 138 * S.U * lane(S, 0, z).s * k;

/** Every winner in a split pot does the lead's move, a step behind and to the side. */
function winners(g, S, x, y, h, pose, t = 0) {
  S.win.slice(1, 4).forEach((w, i) => {
    const side = i % 2 ? 1 : -1;
    bowler(g, S, w, clamp(x + side * h * (0.62 + 0.3 * (i >> 1)), h * 0.3, S.W - h * 0.3), y - h * 0.06, h * 0.78, { ...pose, rot: 0, armL: 2.2 + hop(t + i) * 0.6, armR: 2.2 + hop(t + i + 0.3) * 0.6 });
  });
  bowler(g, S, S.win[0], x, y, h, pose);
}

/** Where the roasted stand as pins: up to two rows on the pin deck. */
function rack(S, i, n) {
  const front = n <= 3 ? n : Math.ceil(n / 2);
  const back = i >= front, count = back ? n - front : front, k = back ? i - front : i;
  return { x: count === 1 ? 0 : lerp(-0.78, 0.78, k / (count - 1)) * Math.min(1, 0.4 + count * 0.2), z: back ? 0.92 : 0.66 };
}

function standing(g, S, t, opts = () => ({})) {
  const n = S.lose.length;
  for (let i = n - 1; i >= 0; i--) {
    const p = rack(S, i, n), at = lane(S, p.x, p.z);
    pin(g, S, S.lose[i], at.x, at.y, ph(S, p.z, n > 4 ? 0.92 : 1.08), { t, ...opts(i, at, p) });
  }
}

// ---------- the Spartan teabag ----------
function spots(S) {
  const n = S.lose.length, cols = S.W > S.H ? Math.min(n, n > 4 ? 4 : 3) : Math.min(n, 2), rows = Math.ceil(n / cols);
  return S.lose.map((a, i) => {
    const r = Math.floor(i / cols), inRow = r === rows - 1 ? n - r * cols : cols;
    const z = rows === 1 ? 0.24 : lerp(0.6, 0.07, r / (rows - 1));
    const x = inRow === 1 ? 0 : lerp(-0.6, 0.6, (i % cols) / (inRow - 1));
    return { a, i, z, ...lane(S, x, z), h: ph(S, z, 1.12), dir: i % 2 ? -1 : 1 };
  });
}
/** A knocked-down pin lying with its face at head. */
function flat(g, S, p, t, foam = 0) {
  pin(g, S, p.a, p.x, p.y + p.h * 0.34, p.h, { rot: p.dir * Math.PI / 2 * 0.94, t, tag: false, dizzy: false, foam });
  for (let i = 0; i < 3; i++) star(g, p.x + p.dir * p.h * 0.3 + Math.cos(t * 5 + i * 2.1) * p.h * 0.2, p.y - p.h * 0.2 + Math.sin(t * 5 + i * 2.1) * p.h * 0.06, p.h * 0.055, '#ffe36b');
  nametag(g, S, p.a.name, p.x - p.dir * p.h * 0.18, p.y + p.h * 0.24);
}

/** The winner marches from body to body. Each gets a turn of squats (or, in family mode, a dance). */
function parade(g, S, t, from, to, list, { per = 0, hz = 2.6 } = {}) {
  const slot = per || (to - from) / Math.min(list.length, 5);
  const turn = clamp(Math.floor((t - from) / slot), 0, 999), idx = turn % list.length, p = list[idx], prev = turn ? list[(turn - 1) % list.length] : null;
  const local = t - from - turn * slot, walk = seg(local, 0, slot * 0.28);
  const stand = (q) => ({ x: q.x + q.dir * q.h * (S.family ? 0.95 : 0.29), y: q.y + q.h * 0.2 });
  const goal = stand(p), start = prev ? stand(prev) : { x: S.W / 2, y: lane(S, 0, 0).y };
  const x = lerp(start.x, goal.x, easeInOut(walk)), y = lerp(start.y, goal.y, easeInOut(walk)) - (walk < 1 ? Math.sin(walk * Math.PI) * 26 * S.U : 0);
  const beat = (local - slot * 0.28) * hz, down = walk < 1 ? 0 : (1 - Math.cos(beat * TAU)) / 2;
  const h = wh(S, p.z, 0.98);
  const pose = S.family
    ? { helmet: true, armL: 1.4 + Math.sin(t * 9) * 1.2, armR: 1.4 - Math.sin(t * 9) * 1.2, squat: down * 0.35, lean: Math.sin(t * 6) * 0.3 }
    : { helmet: true, squat: down * 1.45, spread: 0.22, armL: 1.9 - down * 0.7, armR: 1.9 - down * 0.7, lean: 0 };
  winners(g, S, x, y, h, pose, t);
  const words = S.family ? ['+100 DANCE', 'NICE MOVES', 'BOOGIE BONUS'] : ['+100 RESPECT', 'GUTTER PWNED', 'GG EZ', '+100 RESPECT', 'PIN DOWN'];
  for (let b = 0; walk >= 1 && b < 4; b++) {
    const age = local - slot * 0.28 - (b + 0.5) / hz;
    popup(g, S, words[(turn + b) % words.length], goal.x + (b % 2 ? 46 : -46) * S.U, goal.y - h * 0.82, age, { color: b % 2 ? '#4ff5ff' : '#7dff6b', size: 21, life: 0.85 });
  }
}
const parodyCues = (from, to, step) => { const out = []; for (let at = from; at < to; at += step) out.push([at, 'squish']); return out; };

function spartan(g, S, t) {
  sky(g, S, t, { top: '#021a1c', bottom: '#12083a' }); alley(g, S, t);
  const list = spots(S), hit = 2.65;
  if (t < hit) {
    standing(g, S, t, () => ({ shiver: seg(t, 1.1, 2.4) }));
    const drop = easeIn(seg(t, 0.15, 0.85)), front = lane(S, 0, 0.02);
    const wind = seg(t, 1.25, 1.75), rel = seg(t, 1.75, 1.9);
    winners(g, S, front.x - 30 * S.U, lerp(-80 * S.U, front.y, drop), wh(S, 0, 1.12), { helmet: true, squat: (t > 0.85 ? (1 - seg(t, 0.85, 1.3)) : 0) * 1.2, armR: rel ? lerp(-1.6, 2.6, rel) : lerp(0.35, -1.6, wind), armL: 0.9 }, t);
    shockwave(g, S, front.x - 30 * S.U, front.y, t - 0.85);
    if (t > 1.8) { const k = easeIn(seg(t, 1.8, hit)), at = lane(S, lerp(0.22, 0, k), lerp(0.08, 0.72, k)); ball(g, at.x, at.y - 30 * S.U * at.s, 34 * S.U * at.s, t * 14, { colors: ['#eaffff', '#2bf0ff', '#064b6e'], glow: '#2bf0ff' }); burst(g, S, at.x, at.y, (t * 3) % 0.4, { n: 8, speed: 70, seed: 4, life: 0.4 }); }
  } else {
    const fly = easeOut(seg(t, hit, hit + 0.7));
    [...list].sort((a, b) => a.y - b.y).forEach((p) => {
      const from = rack(S, p.i, S.lose.length), a = lane(S, from.x, from.z);
      if (fly < 1) pin(g, S, p.a, lerp(a.x, p.x, fly), lerp(a.y, p.y + p.h * 0.34, fly) - Math.sin(fly * Math.PI) * S.H * (0.2 + rnd(p.i) * 0.14), p.h, { rot: fly * (TAU + p.dir * Math.PI / 2 * 0.94), t, tag: false });
      else flat(g, S, p, t);
    });
    if (t > 3.35) parade(g, S, t, 3.35, 6.85, list, { per: Math.max(0.95, 3.5 / Math.min(list.length, 3)) });
    else winners(g, S, lane(S, 0, 0).x, lane(S, 0, 0).y, wh(S, 0, 1.12), { helmet: true, armL: 2.6, armR: 2.6 }, t);
    burst(g, S, S.W / 2, lane(S, 0, 0.7).y - 40 * S.U, t - hit, { n: 70, seed: 9 });
  }
  banner(g, S, 'PWNED!', S.H * 0.2, { p: t > hit && t < 4.3 ? seg(t, hit, hit + 0.3) : 0, t, colors: ['#eaffff', '#2bf0ff', '#0a5cbf'] });
  banner(g, S, 'SPARTAN STRIKE', S.H * 0.13, { p: seg(t, 5.3, 5.65), size: 62, t, colors: ['#f4ffd2', '#9ccc3c', '#2f5a12'] });
}

// ---------- disco wrecking ball ----------
function wrecking(g, S, t) {
  sky(g, S, t, { top: '#24043a', bottom: '#06103a' }); alley(g, S, t);
  const hit = 2.85, pivot = { x: S.W / 2, y: -S.H * 0.25 }, len = S.H * 0.98, R = 52 * S.U;
  const ang = t < 2 ? lerp(0, -0.85, easeInOut(seg(t, 0.3, 2))) + Math.sin(t * 8) * 0.02 : t < 3.6 ? lerp(-0.85, 0.85, easeInOut(seg(t, 2.2, 3.5))) : Math.cos((t - 3.6) * 2.1) * 0.6 * (1 - seg(t, 3.6, 8) * 0.4);
  const n = S.lose.length;
  for (let i = n - 1; i >= 0; i--) {
    const p = rack(S, i, n), at = lane(S, p.x, p.z), h = ph(S, p.z, n > 4 ? 0.92 : 1.08), k = easeOut(seg(t, hit + i * 0.04, hit + 1 + i * 0.04));
    const tx = lerp(0.1, 0.9, n === 1 ? 0.5 : i / (n - 1)) * S.W, ty = S.H * (0.2 + rnd(i, 3) * 0.08) + h * 0.5;
    pin(g, S, S.lose[i], lerp(at.x, tx, k), lerp(at.y, ty, k) - Math.sin(k * Math.PI) * S.H * 0.16, h, { t, rot: k * (TAU * 2 + Math.PI + Math.sin(t * 3 + i) * 0.25), shiver: k ? 0 : seg(t, 0.8, 2.6), dizzy: k >= 1 });
  }
  const bx = pivot.x + Math.sin(ang) * len * (S.W < S.H ? 0.62 : 1), by = pivot.y + Math.cos(ang) * len;
  g.strokeStyle = '#cfd6e6'; g.lineWidth = 5 * S.U; g.setLineDash([11 * S.U, 4 * S.U]); g.beginPath(); g.moveTo(pivot.x, pivot.y); g.lineTo(bx, by - R); g.stroke(); g.setLineDash([]);
  ball(g, bx, by, R, t * 2.2, { colors: ['#ffffff', '#b9c6e8', '#3b4470'], glow: '#ff7be9', disco: true });
  winners(g, S, bx, by - R * 0.82, wh(S, 0, 0.82), { armL: 2.5 + Math.sin(t * 7) * 0.3, armR: 1.2, spread: 0.2, rot: ang * -0.3, shades: true }, t);
  burst(g, S, S.W / 2, lane(S, 0, 0.75).y - 40 * S.U, t - hit, { n: 90, speed: 460, seed: 12 });
  shockwave(g, S, S.W / 2, lane(S, 0, 0.72).y, t - hit, 320);
  banner(g, S, t < hit ? '7 - 10 SPLIT?' : 'STRIKE!', S.H * (t < hit ? 0.2 : 0.5), { p: t < hit ? seg(t, 0.4, 0.8) : seg(t, hit + 0.15, hit + 0.5), size: t < hit ? 54 : 108, t, tilt: flashOn(t) ? -0.07 : 0.03 });
  confetti(g, S, t, hit);
}

// ---------- gutter sweep ----------
function sweeper(g, S, t) {
  sky(g, S, t, { top: '#03162c', bottom: '#2b0b3d' }); alley(g, S, t);
  const n = S.lose.length, sweep = easeInOut(seg(t, 3.1, 5.4));
  const barZ = lerp(0.98, -0.12, sweep), bar = lane(S, 0, barZ);
  const drop = backOut(seg(t, 2.2, 3));
  const by = lerp(-90 * S.U, bar.y - 26 * S.U * bar.s, drop);
  const riders = () => {
    const h = wh(S, 0, 0.82), flex = Math.sin(t * 6) > 0;
    winners(g, S, S.W / 2, by - 30 * S.U * bar.s, h * lerp(1, bar.s, 0.4), { armL: flex ? 2.35 : 1.7, armR: flex ? 1.7 : 2.35, spread: 0.24, shades: true, chain: true }, t);
  };
  S.lose.forEach((a, i) => {
    const side = i % 2 ? 1 : -1, z = lerp(0.74, 0.2, n === 1 ? 0.5 : i / (n - 1)), h = ph(S, z, 0.95);
    const roll = easeIn(seg(t, 0.25 + i * 0.12, 1.5 + i * 0.12));
    const start = lane(S, side * 0.25, z), end = lane(S, side * 1.02, z);
    const pushed = sweep > 0 && barZ < z ? (z - barZ) : 0;
    const x = lerp(start.x, end.x, roll), y = start.y + h * 0.32;
    const gone = seg(t, 5.2, 5.9);
    const yy = pushed > 0 ? Math.max(y, lane(S, 0, barZ).y + h * 0.3) + easeIn(gone) * S.H * 0.4 : y;
    pin(g, S, a, pushed > 0 ? lerp(x, end.x, 0.6) : x, yy, h, { rot: side * (roll * (TAU + Math.PI / 2) + pushed * 9), t, tag: false });
    if (gone < 0.5) nametag(g, S, a.name, x, yy + 8 * S.U);
    popup(g, S, i % 2 ? 'CLUNK' : 'THUD', end.x, start.y - h * 0.4, t - 1.5 - i * 0.12, { color: '#ffb31f', size: 24 });
    popup(g, S, 'SWEPT!', x, yy - h * 0.6, t - (3.1 + (0.98 - z) * 2.1), { color: '#ff6bd0', size: 24 });
  });
  if (drop > 0) {
    const a = lane(S, -1.28, barZ), b = lane(S, 1.28, barZ), hh = 36 * S.U * bar.s;
    g.strokeStyle = '#8892aa'; g.lineWidth = 9 * S.U; for (const q of [a, b]) { g.beginPath(); g.moveTo(q.x, -20); g.lineTo(q.x, by); g.stroke(); }
    g.save(); rrect(g, a.x, by - hh / 2, b.x - a.x, hh, 9 * S.U); g.fillStyle = '#e8b320'; g.fill(); g.clip();
    g.fillStyle = '#17121f'; for (let x = a.x - hh; x < b.x; x += hh * 1.3) { g.beginPath(); g.moveTo(x, by + hh / 2); g.lineTo(x + hh * 0.55, by + hh / 2); g.lineTo(x + hh * 1.55, by - hh / 2); g.lineTo(x + hh, by - hh / 2); g.fill(); }
    g.restore();
    riders();
  } else {
    const at = lane(S, 0, 0.02);
    winners(g, S, at.x, at.y, wh(S, 0, 1.05), { armL: 0.9, armR: lerp(-1.4, 2.4, seg(t, 0.15, 0.4)) }, t);
  }
  for (let i = 0; t > 3 && i < 34; i++) {
    const age = (t - 3 - i * 0.11); if (age < 0 || age > 1.4) continue;
    chip(g, S.W / 2 + (rnd(i, 2) - 0.5) * S.W * 0.9 * age, by - 70 * S.U + (-260 * age + 330 * age * age) * S.U, 11 * S.U, ['#e0352b', '#1f8a5b', '#7c5cff', '#e8b04a'][i % 4], age * 9 + i);
  }
  banner(g, S, 'GUTTER BALL!', S.H * 0.19, { p: t < 2.6 ? seg(t, 1.3, 1.65) : 0, t, colors: ['#ffe9a8', '#ff6a2b', '#7a0d2e'] });
  banner(g, S, 'TAKE OUT THE TRASH', S.H * 0.16, { p: seg(t, 4.6, 4.95), size: 54, t });
}

// ---------- flaming skull ----------
function skullStrike(g, S, t) {
  sky(g, S, t, { top: '#1d0303', bottom: '#3b0d02', beams: t > 3.5 }); alley(g, S, t);
  const hit = 3.45, n = S.lose.length;
  const zoom = t < 2 ? 1 + 0.16 * easeInOut(seg(t, 0.1, 1.6)) : lerp(1.16, 1, easeInOut(seg(t, 2, 2.5)));
  g.save(); const c = lane(S, 0, 0.75); g.translate(c.x, c.y); g.scale(zoom, zoom); g.translate(-c.x, -c.y);
  if (t < hit) standing(g, S, t, () => ({ shiver: 0.5 + seg(t, 0, 3) * 1.6 }));
  else S.lose.forEach((a, i) => {
    const p = rack(S, i, n), at = lane(S, p.x, p.z), h = ph(S, p.z), age = t - hit;
    const dir = n === 1 ? 0.4 : lerp(-1, 1, i / (n - 1));
    const k = easeOut(seg(age, 0, 2.6));
    const tx = S.W / 2 + dir * S.W * 0.34, ty = S.H * (0.38 + rnd(i, 5) * 0.34);
    pin(g, S, a, lerp(at.x, tx, k), lerp(at.y, ty, k) + Math.sin(age * 2 + i) * 10 * S.U, h * (1 + k * 0.7), { t, rot: age * (i % 2 ? -1 : 1) * lerp(9, 1.2, k), dizzy: k > 0.7 });
  });
  g.restore();
  ['OH NO', 'WAIT', 'NOT THE FACE', 'MOM?', 'HELP'].slice(0, n).forEach((w, i) => { const p = rack(S, i, n), at = lane(S, p.x, p.z); popup(g, S, w, at.x, at.y - ph(S, p.z, 1.25), t - 0.5 - i * 0.35, { color: '#fff', size: 18, life: 1.2 }); });
  const front = lane(S, 0.3, 0.02), wind = seg(t, 1.6, 2.4), rel = seg(t, 2.4, 2.55);
  if (t < hit) {
    if (t > 2.45) { const k = easeIn(seg(t, 2.45, hit)), at = lane(S, lerp(0.34, 0, k), lerp(0.05, 0.72, k)); ball(g, at.x, at.y - 34 * S.U * at.s, 42 * S.U * at.s, t * 6, { colors: ['#fff6b0', '#f2a516', '#7a2b00'], glow: '#ff6a00', fire: 1, skull: true }); }
  }
  const after = t > hit + 0.4;
  winners(g, S, front.x + 20 * S.U, front.y, wh(S, 0, 1.08), after ? { armL: 2.6, armR: 2.6, squat: hop(t, 1.6) * 0.5, shades: true } : { armR: rel ? lerp(-1.8, 2.7, rel) : lerp(0.4, -1.8, wind), armL: 1, lean: -0.3 * wind, squat: wind * 0.6 }, t);
  if (t > 1 && t < 2.45) ball(g, front.x + 20 * S.U + wh(S) * (0.25 + 0.05 * wind), front.y - wh(S) * (0.3 + wind * 0.2), 24 * S.U, t, { colors: ['#fff6b0', '#f2a516', '#7a2b00'], fire: 0.7, skull: true });
  const boom = t - hit, at = lane(S, 0, 0.74);
  if (boom > 0 && boom < 0.9) { g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 26; i++) { g.globalAlpha = 0.8 * (1 - boom / 0.9); g.fillStyle = ['#ff4d12', '#ffb31f', '#fff2a8'][i % 3]; g.beginPath(); g.arc(at.x + (rnd(i, 1) - 0.5) * 260 * S.U * boom * 1.6, at.y - 40 * S.U - rnd(i, 2) * 180 * S.U * boom, (14 + rnd(i, 3) * 34) * S.U * (0.4 + boom), 0, TAU); g.fill(); } g.restore(); }
  burst(g, S, at.x, at.y - 40 * S.U, boom, { n: 90, speed: 520, seed: 21 });
  banner(g, S, 'STRIKE!', S.H * 0.2, { p: t < 5.2 ? seg(t, hit + 0.1, hit + 0.45) : 0, size: 112, t });
  banner(g, S, 'PINS OBLITERATED', S.H * 0.16, { p: seg(t, 5.2, 5.55), size: 58, t, colors: ['#fff7b0', '#ffb31f', '#a3130b'] });
}

// ---------- bumper lane babies ----------
function bumpers(g, S, t) {
  sky(g, S, t, { top: '#0a2a5c', bottom: '#5b2a86' }); alley(g, S, t);
  const up = backOut(seg(t, 0.2, 1.3));
  const tube = (side) => {
    for (let i = 7; i >= 0; i--) { const at = lane(S, side * 1.08, 0.06 + i * 0.13), r = 25 * S.U * at.s * up * (1 + Math.sin(t * 5 + i) * 0.04); if (r <= 0) continue; const grad = g.createRadialGradient(at.x - r * 0.4, at.y - r * 1.2, r * 0.1, at.x, at.y - r * 0.8, r * 1.2); grad.addColorStop(0, '#fff'); grad.addColorStop(0.3, side < 0 ? '#ff6bd0' : '#4ff5ff'); grad.addColorStop(1, '#321060'); g.fillStyle = grad; g.beginPath(); g.ellipse(at.x, at.y - r * 0.8, r, r * 1.15, 0, 0, TAU); g.fill(); }
  };
  tube(-1); tube(1);
  const n = S.lose.length, cols = S.W > S.H ? Math.min(n, 4) : Math.min(n, 3);
  for (let i = n - 1; i >= 0; i--) {
    const r = Math.floor(i / cols), inRow = Math.min(cols, n - r * cols), x = inRow === 1 ? -0.2 : lerp(-0.66, 0.66, (i % cols) / (inRow - 1)), z = 0.74 - r * 0.34;
    const at = lane(S, x, z), wob = Math.sin(t * 4 + i) * 0.07;
    bowler(g, S, S.lose[i], at.x, at.y, wh(S, z, 0.72), { bib: true, bigShoes: true, armL: 0.3 + hop(t + i * 0.3, 1.4) * 0.3, armR: 0.3, squat: 0.25, rot: wob, pants: '#e9f3ff' });
    popup(g, S, ['WAAAH', 'GOO GOO', 'MY BA-BA', 'NO FAIR', 'MOMMY'][i % 5], at.x, at.y - wh(S, z, 0.82), (t + 5 - i * 0.45) % 2.4 - (t < 1.4 ? 9 : 0), { color: '#bfe9ff', size: 19, life: 1.3 });
  }
  // moonwalk: faces one way, slides the other, straight down the lane
  const k = seg(t, 1.2, 6.6), z = lerp(0.5, 0, k), x = Math.sin(k * Math.PI * 3) * 0.55, at = lane(S, x, z);
  const step = Math.sin(t * 9);
  winners(g, S, at.x, at.y, wh(S, z, 1.05), { shades: true, guns: true, armL: 1.55 + step * 0.25, armR: 1.55 - step * 0.25, spread: 0.1 + Math.abs(step) * 0.12, lean: 0.35, flip: Math.cos(k * Math.PI * 3) > 0 ? 1 : -1 }, t);
  for (let i = 0; i < 9; i++) popup(g, S, 'PEW!', at.x + (i % 2 ? 80 : -80) * S.U, at.y - wh(S, z, 0.6), t - 1.6 - i * 0.56, { color: '#ffe36b', size: 26, life: 0.6 });
  banner(g, S, 'BUMPERS UP!', S.H * 0.18, { p: t < 3.4 ? seg(t, 0.3, 0.7) : 0, t, colors: ['#fff', '#4ff5ff', '#8a2be2'] });
  banner(g, S, 'NEEDS ASSISTANCE', S.H * 0.16, { p: seg(t, 4.2, 4.55), size: 58, t });
}

// ---------- trophy pedestal ----------
function trophy(g, S, t) {
  sky(g, S, t, { top: '#1a1000', bottom: '#3a1650' }); alley(g, S, t);
  const n = S.lose.length, base = lane(S, 0, 0.55), rise = easeInOut(seg(t, 0.3, 2.2));
  const height = Math.min(S.H * 0.3, 190 * S.U) * rise, topY = base.y - height, w = 120 * S.U;
  g.save(); g.globalCompositeOperation = 'lighter';
  g.fillStyle = 'rgba(255,230,140,.14)'; g.beginPath(); g.moveTo(S.W / 2 - 30, -10); g.lineTo(S.W / 2 + 30, -10); g.lineTo(S.W / 2 + w, base.y); g.lineTo(S.W / 2 - w, base.y); g.fill(); g.restore();
  g.fillStyle = '#9aa3b8'; g.fillRect(S.W / 2 - 16 * S.U, topY, 32 * S.U, height);
  const gold = g.createLinearGradient(S.W / 2 - w / 2, 0, S.W / 2 + w / 2, 0); gold.addColorStop(0, '#8a5a00'); gold.addColorStop(0.45, '#ffe58a'); gold.addColorStop(1, '#a86f00');
  g.fillStyle = gold; rrect(g, S.W / 2 - w / 2, topY, w, 24 * S.U, 6 * S.U); g.fill(); rrect(g, S.W / 2 - w * 0.62, base.y - 8 * S.U, w * 1.24, 30 * S.U, 6 * S.U); g.fill();
  text(g, S, '#1 BOWLER', S.W / 2, base.y + 8 * S.U, 17, '#ffe58a');
  const h = wh(S, 0.3, 0.98), shake = t > 2 && t < 2.9 ? Math.sin(t * 50) * 0.35 : 0;
  winners(g, S, S.W / 2, topY + 2 * S.U, h, { shades: true, chain: true, armR: t < 2.9 ? 1.9 + shake : 1.55 + Math.sin(t * 2.4) * 0.8, armL: t < 2.9 ? 1.2 + shake : 2.7, spread: 0.13 }, t);
  const n2 = Math.max(1, n), aim = Math.sin((t - 2.9) * 2.4);
  const spray = seg(t, 2.9, 6.2);
  for (let i = n - 1; i >= 0; i--) {
    const x = n2 === 1 ? -0.55 : lerp(-0.86, 0.86, i / (n2 - 1)), z = i % 2 ? 0.06 : 0.22, at = lane(S, x, z);
    pin(g, S, S.lose[i], at.x, at.y, ph(S, z, n > 4 ? 0.9 : 1.05), { t, foam: spray, rot: spray * Math.sin(t * 4 + i) * 0.12, shiver: spray });
    popup(g, S, ['BLUB', 'MY EYES', 'PTOOEY', 'SOAKED'][i % 4], at.x, at.y - ph(S, z, 1.2), (t + i * 0.37) % 1.5 - (t < 3.4 ? 9 : 0), { color: '#fffbe8', size: 19 });
  }
  if (t > 2.9) for (let i = 0; i < 170; i++) {
    const age = ((t - 2.9) * 1.1 + rnd(i, 1)) % 1, born = t - age / 1.1;
    if (born < 2.9 || born > 6.3) continue;
    const dir = Math.sin((born - 2.9) * 2.4) + (rnd(i, 2) - 0.5) * 0.35;
    g.globalAlpha = 0.9 - age * 0.4; g.fillStyle = i % 5 ? '#fffbe8' : '#ffe58a';
    g.beginPath(); g.arc(S.W / 2 + h * 0.34 + dir * S.W * 0.52 * age, topY - h * 0.52 - 150 * S.U * age + (height + h * 0.55 + 150 * S.U) * age * age, (3 + rnd(i, 3) * 8) * S.U * (0.5 + age), 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  if (t > 2.9) burst(g, S, S.W / 2 + h * 0.34 + aim, topY - h * 0.52, t - 2.9, { n: 30, speed: 200, seed: 31 });
  confetti(g, S, t, 2.9, 60);
  banner(g, S, 'CHAMPION', S.H * 0.12, { p: seg(t, 1.9, 2.3), size: 84, t });
}

// ---------- jumbotron body slam ----------
function luchador(g, S, t) {
  sky(g, S, t, { top: '#2a0526', bottom: '#09224a' }); alley(g, S, t, { housing: false });
  const n = S.lose.length, hit = 3.25, mask = '#ff2f6d';
  const jw = Math.min(S.W * 0.82, 420 * S.U), jh = Math.min(S.H * 0.2, 120 * S.U), jx = (S.W - jw) / 2, jy = S.H * 0.2;
  g.strokeStyle = '#8892aa'; g.lineWidth = 6 * S.U; for (const x of [jx + 20, jx + jw - 20]) { g.beginPath(); g.moveTo(x, -10); g.lineTo(x, jy); g.stroke(); }
  g.fillStyle = '#08040f'; rrect(g, jx, jy, jw, jh, 12 * S.U); g.fill(); g.strokeStyle = '#ffd34d'; g.lineWidth = 4 * S.U; g.stroke();
  neon(g, S, t < hit ? (flashOn(t) ? 'MAIN EVENT' : 'NO MERCY') : 'K.O.!', S.W / 2, jy + jh / 2, jh * 0.55, t < hit ? '#ff2fb9' : '#7dff6b');
  // pyramid of pins
  const rows = []; let left = n; for (let w = Math.ceil((Math.sqrt(8 * n + 1) - 1) / 2); left > 0; w--) { rows.push(Math.min(w, left)); left -= w; }
  const base = lane(S, 0, 0.3), h = ph(S, 0.3, n > 4 ? 0.85 : 1.1);
  let i = 0; const k = easeOut(seg(t, hit, hit + 0.8));
  rows.forEach((count, r) => {
    for (let c = 0; c < count; c++, i++) {
      const x = base.x + (c - (count - 1) / 2) * h * 0.62, y = base.y - r * h * 0.7;
      const dir = count === 1 ? (r % 2 ? 1 : -1) * 0.5 : (c - (count - 1) / 2) / count;
      const tx = clamp(S.W / 2 + dir * S.W * 1.05 + (rnd(i) - 0.5) * 60 * S.U, h * 0.5, S.W - h * 0.5), ty = lane(S, 0, 0.1 + rnd(i, 2) * 0.45).y + h * 0.3;
      pin(g, S, S.lose[i], lerp(x, tx, k), lerp(y, ty, k) - Math.sin(k * Math.PI) * S.H * 0.24, h, { t, rot: k * (dir < 0 ? -1 : 1) * (TAU + Math.PI / 2), shiver: k ? 0 : seg(t, 1, 2.6), tag: k >= 1, dizzy: k >= 1 });
    }
  });
  const top = base.y - (rows.length - 1) * h * 0.7 - h * 0.85;
  const H = wh(S, 0.2, 0.85);
  if (t < 2.3) winners(g, S, S.W / 2, jy, H * 0.82, { mask, armL: 2.3 + hop(t, 2) * 0.7, armR: 2.3 + hop(t + 0.25, 2) * 0.7, squat: t > 1.9 ? seg(t, 1.9, 2.3) : 0 }, t);
  else if (t < hit) { const j = seg(t, 2.3, hit); winners(g, S, S.W / 2, lerp(jy, top + H * 0.3, easeIn(j)) - Math.sin(j * Math.PI) * S.H * 0.2, H, { mask, rot: j * TAU, armL: 1.8, armR: 1.8, spread: 0.3 }, t); }
  else {
    const flex = Math.sin(t * 5) > 0, at = lane(S, 0, 0.14);
    winners(g, S, S.W / 2, lerp(top + H * 0.3, at.y, easeOut(seg(t, hit, hit + 0.35))), H * 1.12, { mask, chain: true, armL: flex ? 2.4 : 1.6, armR: flex ? 1.6 : 2.4, spread: 0.2, squat: 1 - seg(t, hit, hit + 0.5) }, t);
  }
  shockwave(g, S, S.W / 2, base.y, t - hit, 360); shockwave(g, S, S.W / 2, base.y, t - hit - 0.18, 420);
  burst(g, S, S.W / 2, base.y - h * 0.7, t - hit, { n: 100, speed: 480, seed: 41, life: 1.4 });
  banner(g, S, 'BODY SLAM!', S.H * 0.13, { p: seg(t, hit + 0.1, hit + 0.45), size: 92, t });
  for (let j = 0; j < 3; j++) popup(g, S, ['ONE!', 'TWO!', 'THREE!'][j], S.W / 2, S.H * 0.5, t - 4.5 - j * 0.6, { color: '#fff', size: 56, life: 0.58 });
}

// ---------- LEGENDARY 300 TEABAG ----------
function pod(g, S, x, y, open) {
  const w = 96 * S.U, h = 150 * S.U;
  g.save(); g.translate(x, y); g.strokeStyle = '#10140c'; g.lineWidth = 3 * S.U;
  const metal = g.createLinearGradient(-w / 2, 0, w / 2, 0); metal.addColorStop(0, '#2c3522'); metal.addColorStop(0.45, '#7d8b63'); metal.addColorStop(1, '#232a1a');
  g.fillStyle = metal; g.beginPath(); g.moveTo(-w * 0.3, -h); g.lineTo(w * 0.3, -h); g.lineTo(w / 2, -h * 0.72); g.lineTo(w * 0.34, 0); g.lineTo(-w * 0.34, 0); g.lineTo(-w / 2, -h * 0.72); g.closePath(); g.fill(); g.stroke();
  if (open > 0) { g.fillStyle = '#ffd98a'; g.fillRect(-w * 0.27 * open, -h * 0.82, w * 0.54 * open, h * 0.76); }
  g.fillStyle = '#e8b320'; g.fillRect(-w * 0.2, -h * 0.95, w * 0.4, h * 0.07);
  g.restore();
}
function legendary(g, S, t) {
  const list = spots(S), front = lane(S, 0, 0.04), H = wh(S, 0, 1.12);
  const shakeAmp = (t > 2.2 && t < 2.9) ? (2.9 - t) * 18 : (t > 5.1 && t < 5.6) ? (5.6 - t) * 14 : 0;
  g.save(); g.translate(Math.sin(t * 71) * shakeAmp * S.U, Math.cos(t * 83) * shakeAmp * S.U);
  if (t < 2.2) {
    // act 1: orbit
    sky(g, S, t, { top: '#000207', bottom: '#061334', stars: 220, beams: false });
    const k = seg(t, 0, 2.2);
    const pr = Math.max(S.W, S.H) * lerp(0.5, 1.3, easeIn(k));
    const planet = g.createRadialGradient(S.W / 2, S.H + pr * 0.55, pr * 0.5, S.W / 2, S.H + pr * 0.55, pr); planet.addColorStop(0, '#0b3a6e'); planet.addColorStop(0.9, '#2f9bd6'); planet.addColorStop(1, 'rgba(120,220,255,0)');
    g.fillStyle = planet; g.beginPath(); g.arc(S.W / 2, S.H + pr * 0.55, pr, 0, TAU); g.fill();
    const x = lerp(S.W * 0.16, S.W / 2, easeInOut(k)), y = lerp(S.H * 0.18, S.H * 1.1, easeIn(k));
    for (let i = 0; i < 30; i++) { const a = (t * 4 + rnd(i)) % 1; g.globalAlpha = 1 - a; g.fillStyle = ['#fff2a8', '#ffb31f', '#ff4d12'][i % 3]; g.beginPath(); g.arc(x + (rnd(i, 1) - 0.5) * 80 * S.U - (S.W / 2 - S.W * 0.16) * a * 0.4, y - 80 * S.U - a * S.H * 0.45, (6 + rnd(i, 2) * 14) * S.U * (1 - a * 0.6), 0, TAU); g.fill(); }
    g.globalAlpha = 1; pod(g, S, x, y, 0);
    text(g, S, 'ORBITAL DROP INBOUND', S.W / 2, S.H * 0.45, 28, flashOn(t) ? '#ff5b5b' : '#ffd0d0');
    text(g, S, 'TARGET: LANE 13', S.W / 2, S.H * 0.45 + 34 * S.U, 20, '#8ff6ff');
  } else {
    sky(g, S, t, { top: '#021a1c', bottom: '#1c0a45' }); alley(g, S, t);
    const flyStart = 5.1, slow = seg(t, flyStart, flyStart + 1.9);
    if (t < 3.6) {
      standing(g, S, t, () => ({ shiver: seg(t, 2.4, 3.4) }));
      const land = easeIn(seg(t, 2.2, 2.5)), y = lerp(-20, front.y, land);
      pod(g, S, S.W / 2, y, seg(t, 3, 3.5));
      if (t > 3.25) winners(g, S, S.W / 2, front.y - 6 * S.U, H * lerp(0.7, 1, seg(t, 3.25, 3.6)), { helmet: true, armL: 1.2, armR: 1.2 }, t);
      shockwave(g, S, S.W / 2, front.y, t - 2.5, 360); burst(g, S, S.W / 2, front.y, t - 2.5, { n: 70, seed: 51 });
    } else if (t < 7.2) {
      // act 2: dual-wield slow-motion scatter
      if (t < flyStart) standing(g, S, t, () => ({ shiver: 1 }));
      else [...list].sort((a, b) => a.y - b.y).forEach((p) => {
        const r = rack(S, p.i, S.lose.length), a = lane(S, r.x, r.z), k = slow;
        if (k < 1) pin(g, S, p.a, lerp(a.x, p.x, k), lerp(a.y, p.y + p.h * 0.34, k) - Math.sin(k * Math.PI) * S.H * (0.28 + rnd(p.i) * 0.12), p.h * (1 + Math.sin(k * Math.PI) * 0.4), { t, rot: k * (TAU + p.dir * Math.PI / 2 * 0.94) });
        else flat(g, S, p, t);
      });
      const wind = seg(t, 3.8, 4.4), rel = seg(t, 4.4, 4.55);
      const arm = rel ? lerp(-1.6, 2.5, rel) : lerp(0.5, -1.6, wind);
      winners(g, S, front.x, front.y, H, { helmet: true, armL: arm, armR: arm, squat: wind * (1 - rel) * 0.7 }, t);
      if (t < 4.4) for (const s of [-1, 1]) ball(g, front.x + s * H * 0.3, front.y - H * (0.28 + wind * 0.25), 22 * S.U, t, { colors: ['#eaffff', '#2bf0ff', '#064b6e'], glow: '#2bf0ff' });
      else if (t < flyStart) { const k = seg(t, 4.4, flyStart); for (const s of [-1, 1]) { const at = lane(S, s * lerp(0.5, 0.2, k), lerp(0.08, 0.75, k)); ball(g, at.x, at.y - 30 * S.U * at.s, 34 * S.U * at.s, t * 12 * s, { colors: ['#eaffff', '#2bf0ff', '#064b6e'], glow: '#2bf0ff' }); } }
      const c = lane(S, 0, 0.74);
      burst(g, S, c.x, c.y - 40 * S.U, (t - flyStart) * 0.5, { n: 90, speed: 420, seed: 52, life: 1.2 });
      if (t > flyStart && t < flyStart + 1.9) {
        const lx = lerp(S.W * 0.2, S.W * 0.8, slow), ly = c.y - 70 * S.U;
        g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.sin(slow * Math.PI);
        const flare = g.createLinearGradient(0, ly, S.W, ly); flare.addColorStop(0, 'rgba(80,220,255,0)'); flare.addColorStop(lx / S.W, 'rgba(220,250,255,.9)'); flare.addColorStop(1, 'rgba(80,220,255,0)');
        g.fillStyle = flare; g.fillRect(0, ly - 3 * S.U, S.W, 6 * S.U);
        for (const [d, r, col] of [[0, 46, '255,255,255'], [0.35, 22, '255,90,210'], [-0.5, 34, '80,220,255']]) { g.fillStyle = `rgba(${col},.4)`; g.beginPath(); g.arc(lx + (S.W / 2 - lx) * d * 2, ly + d * 90 * S.U, r * S.U, 0, TAU); g.fill(); }
        g.restore();
        text(g, S, 'SLOW-MO', S.W / 2, S.H * 0.06, 24, '#8ff6ff', mono);
      }
    } else {
      // act 3 + 4: the victory teabag parade, then the banner
      [...list].sort((a, b) => a.y - b.y).forEach((p) => flat(g, S, p, t));
      if (t < 12.3) parade(g, S, t, 7.2, 12.3, list, { per: Math.max(0.8, 5.1 / Math.min(list.length, 5)), hz: 2.8 });
      else winners(g, S, front.x, front.y, H, { helmet: true, chain: true, armL: 2.7, armR: 2.7, squat: hop(t, 1.5) * 0.4 }, t);
      fireworks(g, S, t, 7.4, 14, 5);
      confetti(g, S, t, 11.9, 120);
    }
  }
  g.restore();
  banner(g, S, 'DUAL WIELD', S.H * 0.18, { p: t > 3.7 && t < 5.1 ? seg(t, 3.7, 4) : 0, t, colors: ['#eaffff', '#2bf0ff', '#0a5cbf'] });
  banner(g, S, 'DOUBLE STRIKE!', S.H * 0.17, { p: t < 7.2 ? seg(t, 6.2, 6.55) : 0, t });
  banner(g, S, 'RESPECTS ARE PAID', S.H * 0.14, { p: t < 12.3 ? seg(t, 7.3, 7.65) : 0, size: 48, t, colors: ['#f4ffd2', '#9ccc3c', '#2f5a12'] });
  banner(g, S, '300 GAME!', S.H * 0.17, { p: seg(t, 12.3, 12.7), size: 108, t });
  banner(g, S, S.potText, S.H * 0.17 + 84 * S.U, { p: seg(t, 12.6, 13), size: 58, t, colors: ['#fff', '#7dff6b', '#0f7a3b'] });
}

// ---------- cosmic 300 ----------
function cosmic(g, S, t) {
  const space = seg(t, 4.3, 5.2), H = wh(S, 0, 1.08), front = lane(S, 0, 0.02), n = S.lose.length;
  const shakeAmp = t > 3.1 && t < 4.6 ? 10 : 0;
  g.save(); g.translate(Math.sin(t * 67) * shakeAmp * S.U, Math.cos(t * 79) * shakeAmp * S.U);
  sky(g, S, t, { top: space ? '#01020a' : '#14052e', bottom: space ? '#170a3f' : '#3a0a4f', stars: space ? 240 : 90, beams: !space });
  if (space < 1) {
    g.save(); g.globalAlpha = 1 - space; g.translate(0, space * S.H); alley(g, S, t); g.restore();
    if (t < 3.2) standing(g, S, t, () => ({ shiver: seg(t, 1, 3) * 1.4 }));
  }
  const planetR = lerp(16, 130, easeIn(seg(t, 0.4, 2.3))) * S.U;
  const throwK = seg(t, 2.6, 4.3);
  if (t > 0.4 && t < 2.6) {
    ball(g, S.W / 2, front.y - H - planetR * 0.9, planetR, t * 1.4, { colors: ['#ffd6a0', '#ff5a1f', '#4a0a20'], glow: '#ff7a1f', fire: 0.6 });
    text(g, S, 'CHARGING…', S.W / 2, S.H * 0.09, 24, '#ffe36b');
  }
  if (t >= 2.6 && t < 4.4) {
    const y = lerp(front.y - H - planetR, -planetR * 2, easeIn(seg(t, 3.5, 4.4))), at = lane(S, 0, lerp(0.05, 0.75, easeInOut(seg(t, 2.6, 3.4))));
    ball(g, S.W / 2, t < 3.5 ? lerp(front.y - H - planetR, at.y - planetR * 0.7, easeIn(seg(t, 2.6, 3.2))) : y, planetR * lerp(1, 0.8, throwK), t * 7, { colors: ['#ffd6a0', '#ff5a1f', '#4a0a20'], glow: '#ff7a1f', fire: 1.2 });
  }
  if (t > 3.2 && t < 5.8) for (let i = 0; i < 46; i++) { // roof coming apart
    const age = t - 3.3 - rnd(i, 3) * 0.7; if (age < 0) continue;
    g.save(); g.translate(rnd(i, 1) * S.W + (rnd(i, 4) - 0.5) * 200 * S.U * age, -20 + age * age * 420 * S.U + rnd(i, 2) * 60); g.rotate(age * (rnd(i, 5) - 0.5) * 9);
    g.fillStyle = i % 3 ? '#5a3a6e' : '#9a6a3a'; g.fillRect(-22 * S.U, -8 * S.U, (20 + rnd(i, 6) * 36) * S.U, 13 * S.U); g.restore();
  }
  if (space > 0) {
    const planets = [[0.82, 0.22, 46, '#ff8ad8', '#5a1b6e'], [0.16, 0.66, 34, '#8ff6ff', '#14456e']];
    planets.forEach(([px, py, r, a, b], j) => {
      const x = px * S.W, y = py * S.H + Math.sin(t + j) * 6, R = r * S.U;
      const grad = g.createRadialGradient(x - R * 0.4, y - R * 0.4, R * 0.1, x, y, R); grad.addColorStop(0, a); grad.addColorStop(1, b);
      g.globalAlpha = space; g.fillStyle = grad; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
      for (let i = 0; i < 16; i++) { const an = t * 0.9 + i * TAU / 16; if (Math.sin(an) < -0.1 && Math.abs(Math.cos(an)) < 0.7) continue; chip(g, x + Math.cos(an) * R * 1.9, y + Math.sin(an) * R * 0.55 + Math.cos(an) * R * 0.3, R * 0.2, ['#e0352b', '#1f8a5b', '#e8b04a', '#7c5cff'][i % 4], 0.2); }
      g.globalAlpha = 1;
    });
  }
  if (t >= 3.2) for (let i = 0; i < n; i++) {
    const r = rack(S, i, n), a = lane(S, r.x, r.z), age = t - 3.2, k = easeOut(seg(t, 3.2, 6.4));
    const an = i / n * TAU + t * 0.45, rx = Math.min(S.W * 0.34, 330 * S.U), ry = S.H * 0.2;
    const tx = S.W / 2 + Math.cos(an) * rx, ty = S.H * 0.55 + Math.sin(an) * ry;
    const shrink = 1 - seg(t, 11.2, 13.4) * 0.45;
    pin(g, S, S.lose[i], lerp(a.x, tx, k), lerp(a.y, ty, k), ph(S, r.z, 1.05) * shrink, { t, rot: age * (i % 2 ? 1.5 : -1.2), dizzy: true });
  }
  if (t < 2.6) winners(g, S, front.x, front.y, H, { armL: 2.9, armR: 2.9, spread: 0.24, squat: seg(t, 0.4, 2.4) * 0.6 + Math.sin(t * 40) * 0.04 * seg(t, 1, 2.6) }, t);
  else if (space < 1) winners(g, S, front.x, front.y + space * S.H, H, { armL: lerp(2.9, 0.4, seg(t, 2.6, 2.8)), armR: lerp(2.9, 0.4, seg(t, 2.6, 2.8)), lean: 0.3 }, t);
  if (t > 6) {
    const k = backOut(seg(t, 6, 7));
    winners(g, S, S.W / 2, lerp(S.H * 1.5, S.H * 0.8, k) + Math.sin(t * 2) * 8 * S.U, H * 1.05, { shades: true, chain: true, armL: 2.4 + Math.sin(t * 3) * 0.4, armR: 1.4, spread: 0.2, rot: Math.sin(t * 1.3) * 0.08 }, t);
  }
  burst(g, S, S.W / 2, lane(S, 0, 0.7).y - 60 * S.U, t - 3.2, { n: 110, speed: 600, seed: 61, life: 1.6 });
  shockwave(g, S, S.W / 2, lane(S, 0, 0.7).y, t - 3.2, 420);
  fireworks(g, S, t, 8, 13.5, 8);
  g.restore();
  banner(g, S, 'STRIKE!', S.H * 0.22, { p: t < 5.6 ? seg(t, 3.5, 3.85) : 0, size: 116, t });
  banner(g, S, 'HOUSTON, THEY LOST', S.H * 0.16, { p: t < 8.4 ? seg(t, 6.2, 6.55) : 0, size: 50, t, colors: ['#fff', '#8ff6ff', '#3a2bd6'] });
  banner(g, S, '300', S.H * 0.11, { p: seg(t, 8.5, 8.9), size: 104, t });
  banner(g, S, 'PERFECT GAME', S.H * 0.11 + 74 * S.U, { p: seg(t, 9, 9.35), size: 52, t, colors: ['#eaffff', '#2bf0ff', '#6a1bd6'] });
  banner(g, S, S.potText, S.H * 0.92, { p: seg(t, 10.2, 10.6), size: 56, t, colors: ['#fff', '#7dff6b', '#0f7a3b'] });
}

// ---------- ball return + lane oiler parade ----------
function ballReturn(g, S, t) {
  sky(g, S, t, { top: '#10213f', bottom: '#47124f' }); alley(g, S, t);
  const n = S.lose.length, H = wh(S, 0, 1.0);
  const mouth = { x: S.W * 0.14 + 20 * S.U, y: S.H * 0.66 };
  if (t < 3.6) {
    // the pinsetter claw takes them one at a time
    const per = 3 / n;
    for (let i = n - 1; i >= 0; i--) {
      const r = rack(S, i, n), at = lane(S, r.x, r.z), h = ph(S, r.z, n > 4 ? 0.92 : 1.08);
      const lift = easeIn(seg(t, 0.55 + i * per * 0.7, 1.35 + i * per * 0.7)), y = lerp(at.y, -h, lift);
      const down = seg(t, 0.15 + i * per * 0.7, 0.55 + i * per * 0.7);
      pin(g, S, S.lose[i], at.x, y, h, { t, rot: Math.sin(t * 12 + i) * 0.2 * (lift > 0), shiver: seg(t, 0, 1) });
      if (down > 0 && lift < 1) {
        const cy = lerp(-30, y - h - 4 * S.U, easeOut(down)), w = h * 0.3;
        g.strokeStyle = '#b9c2d8'; g.lineWidth = 6 * S.U; g.beginPath(); g.moveTo(at.x, -20); g.lineTo(at.x, cy); g.moveTo(at.x - w, cy + h * 0.3); g.lineTo(at.x - w * 0.8, cy); g.lineTo(at.x + w * 0.8, cy); g.lineTo(at.x + w, cy + h * 0.3); g.stroke();
      }
    }
    const at = lane(S, 0, 0.02);
    winners(g, S, at.x, at.y, H, { armR: 2.4 + Math.sin(t * 6) * 0.3, armL: 0.8, shades: true }, t);
    banner(g, S, 'CLEANUP ON LANE 13', S.H * 0.17, { p: seg(t, 0.3, 0.7), size: 54, t });
  } else {
    const hood = () => {
      g.fillStyle = '#2a1650'; g.strokeStyle = '#ffd34d'; g.lineWidth = 3 * S.U;
      rrect(g, mouth.x - 80 * S.U, mouth.y - 66 * S.U, 130 * S.U, 130 * S.U, 46 * S.U); g.fill(); g.stroke();
      g.fillStyle = '#05020a'; g.beginPath(); g.ellipse(mouth.x + 8 * S.U, mouth.y, 30 * S.U, 46 * S.U, 0, 0, TAU); g.fill();
      text(g, S, 'BALL', mouth.x - 46 * S.U, mouth.y - 16 * S.U, 18, '#ffd34d'); text(g, S, 'RETURN', mouth.x - 46 * S.U, mouth.y + 8 * S.U, 15, '#ffd34d');
    };
    if (t < 8.4) hood();
    const gap = 3.6 / n, k = seg(t, 8.6, 12.8);
    for (let i = 0; i < n; i++) {
      const born = 3.9 + i * gap, age = t - born; if (age < 0) continue;
      const go = easeOut(seg(age, 0, 1)), h = ph(S, 0.3, n > 4 ? 0.82 : 1);
      const slotX = n === 1 ? S.W * 0.62 : lerp(S.W * 0.36, S.W - h * 0.45, i / (n - 1));
      const slotY = lane(S, 0, i % 2 ? 0.34 : 0.62).y;
      // during the parade they line the lane on both sides
      const side = i % 2 ? 1 : -1, pz = lerp(0.85, 0.12, n === 1 ? 0.5 : i / (n - 1)), lineup = lane(S, side * 0.86, pz), m = easeInOut(seg(t, 8, 8.8));
      const x = lerp(lerp(mouth.x, slotX, go), lineup.x, m), y = lerp(lerp(mouth.y + h * 0.4, slotY, go) - Math.sin(go * Math.PI) * 130 * S.U, lineup.y, m);
      pin(g, S, S.lose[i], x, y, h, { t, rot: go * TAU * 3 + (age > 1 ? Math.sin(t * 4 + i) * 0.22 : 0), dizzy: age > 0.9 });
      popup(g, S, 'PTOOEY!', mouth.x + 60 * S.U, mouth.y - 70 * S.U, t - born, { color: '#ffe36b', size: 24, life: 0.55 });
    }
    if (t > 8.2) {
      const z = lerp(0.85, 0.02, easeInOut(k)), at = lane(S, Math.sin(k * 9) * 0.18, z), s = lerp(0.62, 1, k) * S.U * lerp(0.75, 1, seg(t, 8.2, 8.8));
      // wet oil trail
      const tail = lane(S, 0, 1); g.fillStyle = 'rgba(150,240,255,.28)'; g.beginPath(); g.moveTo(at.x - 62 * s, at.y); g.lineTo(tail.x - 24 * S.U, tail.y); g.lineTo(tail.x + 24 * S.U, tail.y); g.lineTo(at.x + 62 * s, at.y); g.fill();
      winners(g, S, at.x, at.y - 62 * s, H * lerp(0.7, 0.95, k), { shades: true, chain: true, armL: 2.3 + Math.sin(t * 8) * 0.6, armR: 2.3 + Math.cos(t * 7) * 0.6, spread: 0.18 }, t);
      g.strokeStyle = '#14021f'; g.lineWidth = 3 * s;
      g.fillStyle = '#e0352b'; rrect(g, at.x - 76 * s, at.y - 66 * s, 152 * s, 56 * s, 14 * s); g.fill(); g.stroke();
      g.fillStyle = '#ffd34d'; g.fillRect(at.x - 70 * s, at.y - 44 * s, 140 * s, 8 * s);
      for (const d of [-54, 54]) { g.fillStyle = '#111'; g.beginPath(); g.arc(at.x + d * s, at.y - 6 * s, 17 * s, 0, TAU); g.fill(); g.strokeStyle = '#cfd6e6'; g.lineWidth = 3 * s; g.beginPath(); g.moveTo(at.x + d * s - Math.cos(t * 8) * 12 * s, at.y - 6 * s - Math.sin(t * 8) * 12 * s); g.lineTo(at.x + d * s + Math.cos(t * 8) * 12 * s, at.y - 6 * s + Math.sin(t * 8) * 12 * s); g.stroke(); }
      text(g, S, 'LANE OILER 3000', at.x, at.y - 24 * s, 14 * (s / S.U), '#fff');
      // ticker tape and cash
      for (let i = 0; i < 46; i++) {
        const age = t - 8.6 - rnd(i, 3) * 2.6; if (age < 0) continue;
        const y = (age * (110 + rnd(i, 4) * 120) * S.U) % (S.H + 40) - 20, x = rnd(i, 5) * S.W + Math.sin(age * 3 + i) * 26 * S.U;
        g.save(); g.translate(x, y); g.rotate(Math.sin(age * 2 + i) * 0.9); g.scale(1, 0.35 + Math.abs(Math.cos(age * 4 + i)) * 0.65);
        g.fillStyle = '#4fbf6a'; g.fillRect(-15 * S.U, -8 * S.U, 30 * S.U, 16 * S.U); g.fillStyle = '#e9ffe9'; g.font = mono(15 * S.U); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 0, 0); g.restore();
      }
      confetti(g, S, t, 8.6, 110);
    }
    banner(g, S, 'RETURNED TO SENDER', S.H * 0.17, { p: t < 8.3 ? seg(t, 4.2, 4.55) : 0, size: 52, t, colors: ['#eaffff', '#2bf0ff', '#0a5cbf'] });
    banner(g, S, 'TICKER TAPE!', S.H * 0.15, { p: seg(t, 8.9, 9.25), size: 78, t });
    banner(g, S, S.potText, S.H * 0.15 + 76 * S.U, { p: seg(t, 10.4, 10.8), size: 54, t, colors: ['#fff', '#7dff6b', '#0f7a3b'] });
  }
}

// ---------- monster truck ----------
function truck(g, S, t, x, y, s, driver) {
  const u = S.U * s, bounce = Math.abs(Math.sin(t * 13)) * 5 * u;
  g.save(); g.translate(x, y);
  g.strokeStyle = '#14021f'; g.lineWidth = 3 * u; g.lineJoin = 'round';
  for (let i = 0; i < 10; i++) for (const d of [-1, 1]) { const a = (t * 7 + i * 0.13) % 1; g.globalAlpha = 1 - a; g.fillStyle = ['#fff2a8', '#ffb31f', '#ff4d12'][i % 3]; g.beginPath(); g.arc(d * (68 + rnd(i) * 8) * u, (-148 - a * 70) * u - bounce, (11 - a * 8) * u, 0, TAU); g.fill(); }
  g.globalAlpha = 1;
  // cab with the driver
  g.fillStyle = '#6a1bd6'; g.beginPath(); g.moveTo(-60 * u, -108 * u - bounce); g.lineTo(-48 * u, -186 * u - bounce); g.lineTo(48 * u, -186 * u - bounce); g.lineTo(60 * u, -108 * u - bounce); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#9fe8ff'; rrect(g, -42 * u, -178 * u - bounce, 84 * u, 62 * u, 8 * u); g.fill(); g.stroke();
  head(g, driver, 0, -144 * u - bounce, 74 * u, Math.sin(t * 9) * 0.1);
  const body = g.createLinearGradient(0, -120 * u, 0, -60 * u); body.addColorStop(0, '#ff5ad0'); body.addColorStop(1, '#6a1bd6');
  g.fillStyle = body; rrect(g, -88 * u, -116 * u - bounce, 176 * u, 62 * u, 14 * u); g.fill(); g.stroke();
  g.fillStyle = '#ffd34d'; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo((-84 + i * 28) * u, -56 * u - bounce); g.lineTo((-70 + i * 28) * u, -92 * u - bounce); g.lineTo((-60 + i * 28) * u, -56 * u - bounce); g.fill(); }
  g.fillStyle = '#e9eef8'; rrect(g, -42 * u, -86 * u - bounce, 84 * u, 24 * u, 5 * u); g.fill(); g.stroke();
  for (let i = -3; i <= 3; i++) g.fillRect(i * 11 * u - 1.5 * u, -84 * u - bounce, 3 * u, 20 * u);
  for (const d of [-1, 1]) { g.save(); g.shadowColor = '#fff7b0'; g.shadowBlur = 20 * u; g.fillStyle = '#fff7b0'; g.beginPath(); g.arc(d * 66 * u, -90 * u - bounce, 12 * u, 0, TAU); g.fill(); g.restore(); }
  // the big tyres
  for (const d of [-1, 1]) {
    g.fillStyle = '#111018'; rrect(g, d * 100 * u - 33 * u, -82 * u, 66 * u, 92 * u, 24 * u); g.fill(); g.stroke();
    g.strokeStyle = '#4a4658'; g.lineWidth = 7 * u; for (let i = 0; i < 6; i++) { const ty = -74 * u + ((i * 15 * u + t * 130 * u) % (76 * u)); g.beginPath(); g.moveTo(d * 100 * u - 26 * u, ty); g.lineTo(d * 100 * u, ty + 7 * u); g.lineTo(d * 100 * u + 26 * u, ty); g.stroke(); }
    g.fillStyle = '#cfd6e6'; g.beginPath(); g.arc(d * 100 * u, -36 * u, 11 * u, 0, TAU); g.fill();
    g.strokeStyle = '#14021f'; g.lineWidth = 3 * u;
  }
  g.restore();
}
function crushed(g, S, t, list, k) {
  list.forEach((p) => {
    if (k <= 0) return pin(g, S, p.a, p.x0, p.y0, p.h, { t, shiver: 1.3 });
    g.save(); g.translate(p.x0, p.y0); g.scale(1 + k * 0.55, 1 - k * 0.68); pin(g, S, p.a, 0, 0, p.h, { t, tag: false }); g.restore();
    nametag(g, S, p.a.name, p.x0, p.y0 + 11 * S.U);
    for (let i = 0; i < 3; i++) star(g, p.x0 + Math.cos(t * 5 + i * 2.1) * p.h * 0.34, p.y0 - p.h * 0.4 + Math.sin(t * 5 + i * 2.1) * p.h * 0.08, p.h * 0.07, '#ffe36b');
  });
}
function monster(g, S, t) {
  const n = S.lose.length;
  const list = S.lose.map((a, i) => { const r = rack(S, i, n), at = lane(S, r.x * 0.8, r.z * 0.82); return { a, x0: at.x, y0: at.y, h: ph(S, r.z * 0.82, n > 4 ? 0.95 : 1.1), z: r.z }; }).reverse();
  const replay = t >= 5 && t < 8.6;
  // run: seconds of real time -> the truck's depth
  const path = (s) => (s < 2 ? 1.02 : lerp(1.02, -0.02, easeIn(seg(s, 2, 3.8))));
  const rt = replay ? 2.2 + (t - 5) * 0.46 : t; // slow motion re-runs the first pass
  const hit1 = 3.35, hit2 = 10.15;
  let z = path(rt);
  if (!replay && t >= 8.6) z = t < 9.3 ? lerp(-0.02, 1.02, easeInOut(seg(t, 8.6, 9.3))) : t < 11.4 ? lerp(1.02, 0.12, easeInOut(seg(t, 9.3, 11))) : 0.12;
  if (!replay && t >= 3.8 && t < 5) z = -0.02;
  const shakeAmp = (Math.abs(rt - hit1) < 0.35 || Math.abs(t - hit2) < 0.35) ? 12 : 0;
  g.save(); g.translate(Math.sin(t * 73) * shakeAmp * S.U, Math.cos(t * 89) * shakeAmp * S.U);
  if (replay) { const c = lane(S, 0, 0.6); g.translate(c.x, c.y); g.scale(1.18, 1.18); g.translate(-c.x, -c.y); }
  sky(g, S, t, { top: '#1a0305', bottom: '#27104a' }); alley(g, S, t);
  const flattened = replay ? seg(rt, hit1 - 0.08, hit1 + 0.12) : t >= 8.6 ? (t >= hit2 ? 1 : 0.55) : seg(t, hit1 - 0.08, hit1 + 0.12);
  const at = lane(S, 0, z), s = lerp(1.5, 0.66, clamp(z)) * Math.min(1, S.W / (400 * S.U));
  const drawTruck = () => truck(g, S, rt, at.x, at.y + 8 * S.U, s, S.win[0]);
  const behind = z > 0.62;
  if (behind) drawTruck();
  crushed(g, S, t, list, flattened);
  if (!behind) drawTruck();
  S.win.slice(1, 4).forEach((w, i) => { const q = lane(S, i % 2 ? 1.02 : -1.02, 0.35 + (i >> 1) * 0.2); bowler(g, S, w, q.x, q.y, wh(S, 0.35, 0.7), { armL: 2.6, armR: 2.6, squat: hop(t + i) * 0.5 }); });
  const c = lane(S, 0, 0.6);
  burst(g, S, c.x, c.y, replay ? (rt - hit1) * 1.3 : t - hit1, { n: 90, speed: 480, seed: 71, life: 1.3 });
  burst(g, S, c.x, c.y, t - hit2, { n: 110, speed: 560, seed: 72, life: 1.5 });
  shockwave(g, S, c.x, c.y, replay ? rt - hit1 : t - hit1, 360); shockwave(g, S, c.x, c.y, t - hit2, 440);
  fireworks(g, S, t, 10.4, 14, 11);
  g.restore();
  if (replay) {
    g.fillStyle = '#000'; g.fillRect(0, 0, S.W, S.H * 0.09); g.fillRect(0, S.H * 0.91, S.W, S.H * 0.09);
    g.globalAlpha = 0.12; g.fillStyle = '#fff'; for (let i = 0; i < 7; i++) g.fillRect(0, (rnd(i, Math.floor(t * 12)) * S.H), S.W, (2 + rnd(i) * 6) * S.U); g.globalAlpha = 1;
    if (flashOn(t, 1.5)) text(g, S, 'INSTANT REPLAY', S.W / 2, S.H * 0.135, 30, '#ff5b5b', mono);
    text(g, S, 'SLOW-MO ▶ 0.5x', S.W / 2, S.H * 0.955, 22, '#fff', mono);
  }
  if (t < 2.2 && t > 0.3) { text(g, S, 'SUNDAY! SUNDAY! SUNDAY!', S.W / 2, S.H * 0.12, Math.min(30, S.W / S.U / 12), flashOn(t) ? '#ffe36b' : '#fff'); popup(g, S, 'VROOOM', S.W * 0.28, S.H * 0.33, t - 0.6, { color: '#ffb31f', size: 34 }); popup(g, S, 'VROOOOOM', S.W * 0.72, S.H * 0.3, t - 1.3, { color: '#ffb31f', size: 34 }); }
  banner(g, S, 'CRUNCH!', S.H * 0.2, { p: t >= hit1 && t < 5 ? seg(t, hit1, hit1 + 0.3) : 0, size: 112, t });
  banner(g, S, 'AGAIN?!', S.H * 0.18, { p: t >= 8.7 && t < hit2 ? seg(t, 8.7, 9) : 0, size: 82, t, colors: ['#eaffff', '#2bf0ff', '#0a5cbf'] });
  banner(g, S, 'FLAT AS A CHIP', S.H * 0.16, { p: seg(t, 10.4, 10.75), size: 68, t });
  banner(g, S, S.potText, S.H * 0.16 + 80 * S.U, { p: seg(t, 11.3, 11.7), size: 58, t, colors: ['#fff', '#7dff6b', '#0f7a3b'] });
  confetti(g, S, t, 11.3, 100);
}

export const SHOWS = {
  'spartan-teabag': { draw: spartan, poster: 4.3, cues: [[0.15, 'whoosh'], [0.85, 'boom'], [1.8, 'roll'], [2.65, 'crash'], [2.8, 'organ'], ...parodyCues(3.7, 6.8, 0.38), [5.3, 'fanfare']] },
  'wrecking-ball': { draw: wrecking, poster: 4.2, cues: [[0.3, 'rev'], [2.2, 'whoosh'], [2.85, 'crash'], [3, 'horn'], [3.3, 'organ'], [4.6, 'whoosh'], [5.6, 'fanfare']] },
  'pinsetter-sweep': { draw: sweeper, poster: 4.4, cues: [[0.25, 'roll'], [1.5, 'boing'], [1.7, 'womp'], [2.3, 'rev'], [3.1, 'roll'], [3.6, 'boing'], [4.2, 'boing'], [4.6, 'fanfare'], [5.4, 'crash']] },
  'human-pins': { draw: skullStrike, poster: 4.3, cues: [[0.4, 'womp'], [1.6, 'rev'], [2.45, 'roll'], [3.45, 'boom'], [3.5, 'crash'], [3.9, 'organ'], [5.2, 'fanfare']] },
  'bumper-babies': { draw: bumpers, poster: 4.6, cues: [[0.2, 'boing'], [0.7, 'boing'], [1.6, 'zap'], [2.2, 'zap'], [2.7, 'womp'], [3.3, 'zap'], [3.9, 'zap'], [4.2, 'organ'], [5, 'zap'], [5.6, 'boing'], [6.1, 'zap']] },
  'trophy-champagne': { draw: trophy, poster: 4.4, cues: [[0.3, 'rev'], [1.9, 'fanfare'], [2.9, 'boom'], [3, 'splash'], [4, 'splash'], [4.6, 'organ'], [5.2, 'splash']] },
  'luchador-drop': { draw: luchador, poster: 4.6, cues: [[0.2, 'horn'], [1.2, 'organ'], [2.3, 'whoosh'], [3.25, 'boom'], [3.3, 'crash'], [4.5, 'horn'], [5.1, 'horn'], [5.7, 'fanfare']] },
  'spartan-teabag-300': { draw: legendary, poster: 12.9, cues: [[0.1, 'rev'], [1.2, 'whoosh'], [2.5, 'boom'], [3.3, 'choir'], [3.7, 'fanfare'], [4.4, 'roll'], [5.1, 'crash'], [5.2, 'boom'], [6.2, 'organ'], [7.3, 'choir'], ...parodyCues(7.6, 12.2, 0.36), [8, 'firework'], [9.4, 'firework'], [10.6, 'firework'], [11.6, 'firework'], [12.3, 'fanfare'], [12.4, 'choir'], [12.6, 'horn']] },
  'cosmic-300': { draw: cosmic, poster: 11, cues: [[0.4, 'rev'], [1.5, 'rev'], [2.6, 'roll'], [3.2, 'boom'], [3.3, 'crash'], [3.6, 'organ'], [4.3, 'whoosh'], [6.2, 'choir'], [8, 'firework'], [8.5, 'fanfare'], [9, 'choir'], [9.6, 'firework'], [10.2, 'horn'], [11.2, 'firework'], [12, 'organ'], [12.6, 'firework']] },
  'ball-return-parade': { draw: ballReturn, poster: 11.2, cues: [[0.2, 'rev'], [0.8, 'boing'], [1.6, 'boing'], [2.4, 'boing'], [3.9, 'roll'], [4.2, 'womp'], [4.8, 'boing'], [5.7, 'boing'], [6.6, 'boing'], [8.4, 'rev'], [8.9, 'fanfare'], [9.6, 'horn'], [10.4, 'organ'], [11.4, 'firework'], [12.2, 'horn']] },
  'monster-truck-lane': { draw: monster, poster: 12, cues: [[0.2, 'rev'], [0.9, 'rev'], [1.6, 'horn'], [2.2, 'rev'], [3.35, 'boom'], [3.4, 'crash'], [3.6, 'horn'], [5, 'whoosh'], [6.8, 'boom'], [8.7, 'rev'], [9.3, 'rev'], [10.15, 'boom'], [10.2, 'crash'], [10.4, 'firework'], [11, 'fanfare'], [11.3, 'horn'], [12.2, 'firework'], [13, 'organ']] },
};
