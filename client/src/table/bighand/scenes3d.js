// The ten shows: six for a top 30% pot, four long ones for a top 5% pot. Ids match server/bigHand.js.
// Each build(S) sets the stage once and returns frame(t), a pure function of the clock.
import * as THREE from 'three';
import { span, lerp, smooth, easeIn, easeOut, back, clamp, rng, mat, chrome, glow, mesh, box, ball, cyl, group, word, tag, canvasTex } from './engine3d.js';
import { actor, stand, flail, splat, flex, cheer, panic, dance, bag, helmet, shades, wig, crown } from './actors.js';
import * as set from './sets.js';

const TAU = Math.PI * 2, HALF = Math.PI / 2;
const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
/** Camera shots: [start, fromPos, fromLook, toPos, toLook, fov]. Hard cuts between shots, glides within one. */
function shoot(S, t, shots, end, hits = []) {
  let i = 0;
  while (i + 1 < shots.length && t >= shots[i + 1][0]) i++;
  const [a, p0, l0, p1 = p0, l1 = l0, fov = 46] = shots[i];
  const k = smooth(span(t, a, i + 1 < shots.length ? shots[i + 1][0] : end));
  const pos = mix(p0, p1, k), look = mix(l0, l1, k);
  for (const [at, power] of hits) {
    const d = t - at;
    if (S.still || d < 0 || d > 0.6) continue;
    const s = power * (1 - d / 0.6) ** 2;
    pos[0] += Math.sin(d * 97) * s; pos[1] += Math.sin(d * 83 + 2) * s; look[0] += Math.sin(d * 71 + 1) * s * 0.6;
  }
  S.cam(pos, look, fov);
}
const flash = (t, at, color = '#ffffff', len = 0.35) => (t >= at && t < at + len ? [color, 0.85 * (1 - (t - at) / len)] : null);
const first = (...f) => f.find(Boolean) || null;

/** Where the losers line up: centred, tighter on a phone. */
const row = (S, i, z = 0, gap = 1.5) => [(i - (S.lose.length - 1) / 2) * Math.min(gap, (S.aspect < 1 ? 3.6 : 6) / Math.max(1, S.lose.length - 1)), 0, z];
/** Co-winners cheer from the back. */
const posse = (S, t, z = -4) => S.win.slice(1).forEach((a, i) => { a.set(cheer(t, i)).put((i % 2 ? 1 : -1) * (2.6 + i * 0.5), 0, z); a.label(true); });

/** A word that punches in, wobbles and leaves. */
function shout(S, text, palette, t0, t1, o = {}) {
  const w = word(text, palette);
  S.camera.add(w); w.visible = false;
  return (t) => {
    if (t < t0 || t >= t1) { w.visible = false; return; }
    const out = 1 - span(t, t1 - 0.18, t1);
    S.banner(w, span(t, t0, t0 + 0.28) * out, { ...o, spin: Math.sin((t - t0) * 2.4) * 0.22 + (1 - easeOut(span(t, t0, t0 + 0.35))) * 2.5, tilt: (o.tilt || 0) + Math.sin((t - t0) * 7) * 0.015 });
  };
}
/** Score popups drifting up from a spot. */
function popups(S, texts, at, t0, every, { colour = '#8dff6b', until = 1e9, height = 0.34 } = {}) {
  const list = texts.map((x) => { const s = tag(x, { bg: null, fg: colour, height }); S.scene.add(s); return s; });
  return (t) => list.forEach((s, i) => {
    const born = t0 + i * every, k = span(t, born, born + 1.1);
    s.visible = t >= born && k < 1 && born < until;
    s.position.set(at[0] + (i % 2 ? 1 : -1) * (S.aspect < 1 ? 0.42 : 0.8), at[1] + k * 1.1, at[2]);
    s.material.opacity = 1 - easeIn(k);
  });
}
const fx = (...list) => (t) => list.forEach((f) => f(t));

/** Lying on their back, head away from the lens, staggered so every face reads. */
const down = (S, i) => { const [x] = row(S, i, 0, 1.45); return { x, z: 1.1 + (i % 2) * 0.35, ry: (i - (S.lose.length - 1) / 2) * -0.22 }; };
const headOf = (d) => [d.x - Math.sin(d.ry) * 2.02, 0.5, d.z - Math.cos(d.ry) * 2.02];
/** Knocked off their feet at t0, landing flat where down() says. */
function ragdoll(a, t, t0, i, d, from) {
  const k = span(t, t0 + i * 0.04, t0 + 0.95 + i * 0.04);
  if (k <= 0) return false;
  const arc = Math.sin(k * Math.PI);
  if (k < 1) a.set(flail(t, i)).put(lerp(from[0], d.x, k), arc * (2.1 + (i % 3) * 0.5), lerp(from[2], d.z, k), lerp(0, d.ry, k), lerp(0, HALF + TAU, easeOut(k)), Math.sin(k * 6) * 0.5 * (1 - k));
  else a.set(splat(t, i)).put(d.x, 0, d.z, d.ry, HALF);
  return true;
}
/** The winner doing the deed over one downed head. Family Mode gets a victory dance instead. */
function squatOn(S, a, t, d) {
  const h = headOf(d), back2 = 0.2;
  const x = h[0] - Math.sin(d.ry) * back2, z = h[2] - Math.cos(d.ry) * back2;
  if (S.family) a.set(dance(t)).put(x, 0, z - 0.6, 0);
  else a.set(bag(t)).put(x, 0, z, d.ry * 0.5);
  return h;
}

/* -------------------------------------------------------- TOP 30% ------------------------------------------ */

function spartanTeabag(S) {
  set.canyon(S);
  const hero = S.win[0]; const h = helmet(hero);
  const wave = S.shockwave(0x55f0ff, 9), boom = S.boom([0, 0.8, -0.6], 4.5, [0xbff8ff, 0x35d6ff, 0x2a6bff]);
  const dust = S.burst({ count: 70, at: [0, 0.2, -0.6], speed: 7, up: 5, shape: 'rock', size: 0.1, colors: [0x8a7a5a, 0x5a6a3a] });
  const sparks = S.burst({ count: 46, at: [0, 0.5, 0], speed: 3, up: 5, shape: 'spark', size: 0.12, colors: [0x6ff6ff, 0xffe36b, 0xffffff], loop: 0.9 });
  const trail = S.beam(0x6ff6ff, 0.05, 0.55, 5, 0.55); trail.rotation.x = Math.PI;
  const downs = S.lose.map((_, i) => down(S, i));
  const h0 = headOf(downs[0]), h1 = headOf(downs[downs.length - 1]);
  const words = fx(shout(S, 'PWNED!', 'toxic', 2.75, 4.7, { y: 0.39, height: 0.14 }), shout(S, S.family ? 'DOMINATED!' : 'BIG POT!', 'gold', 5.3, 7.5, { y: 0.39, height: 0.14 }),
    popups(S, Array(9).fill(S.family ? 'GG' : '+100 RESPECT'), [h0[0] + 0.5, 1.5, h0[2] + 0.4], 2.9, 0.48, { until: 7 }));
  return (t) => {
    const fall = easeIn(span(t, 0.35, 1.45)), y = (1 - fall) * 13;
    const landed = t >= 1.45;
    const second = S.lose.length > 1 && t >= 5.3;
    S.lose.forEach((a, i) => {
      const from = row(S, i, -0.4, 1.7);
      if (!ragdoll(a, t, 1.5, i, downs[i], from)) a.set(t > 0.6 ? panic(t * 0.5, i) : stand(t, i)).put(from[0], 0, from[2], 0);
      a.label(t < 2.7 || t > 6.6 || i === (second ? S.lose.length - 1 : 0), t > 1.5 ? 0.55 : 0.82);
    });
    let target = h0;
    if (t < 2.5) hero.set(landed ? { crouch: 1 - span(t, 1.8, 2.3), armL: [0.3, 1.1, 0.4], armR: [0.3, 1.1, 0.4] } : flex(t)).put(0, y, -1.9);
    else target = squatOn(S, hero, t, downs[second ? downs.length - 1 : 0]);
    hero.label(t > 1.6, 0.95);
    h.visor(t < 2.2 ? 1 : 1 - easeOut(span(t, 2.2, 2.55)));
    trail.visible = !landed && t > 0.35; trail.position.set(0, y + 2.4, -1.9);
    wave.position.set(0, 0.08, -1.2); wave.draw(span(t, 1.45, 2.35));
    boom.draw(t - 1.45); dust.draw(t - 1.45);
    sparks.position.set(target[0], 0, target[2]); sparks.draw(t > 2.6 ? t - 2.6 : -1);
    words(t); posse(S, t);
    shoot(S, t, [
      [0, [0, 0.7, 7.2], [0, 6.5, -2], [0, 1.1, 7.6], [0, 2.2, -1], 52],
      [1.45, [3.6, 3.2, 7.4], [0, 0.9, -0.4], [2.6, 2.6, 7], [0, 0.8, -0.4], 50],
      [2.6, [h0[0] + 2.6, 0.8, h0[2] + 4.8], [h0[0], 1.4, h0[2]], [h0[0] + 1.2, 1.0, h0[2] + 4.4], [h0[0], 1.35, h0[2]], 46],
      [4.2, [h0[0] - 4.6, 3.2, h0[2] + 3], [h0[0], 1.1, h0[2]], [h0[0] + 1.4, 3.8, h0[2] + 5.4], [h0[0], 1.0, h0[2]], 46],
      [5.3, [h1[0] - 2.2, 2, h1[2] + 5], [h1[0], 1.3, h1[2]], [h1[0] + 3.6, 2.8, h1[2] + 4], [h1[0], 1.2, h1[2]], 46],
      [6.6, [3, 3.6, 8], [0, 0.9, -0.5], [1.5, 4.2, 9], [0, 0.9, -0.5], 48],
    ], 7.5, [[1.45, 0.3]]);
    return { flash: flash(t, 1.45, '#bff8ff'), still: 3.4 };
  };
}

function foldingChair(parent) {
  const g = group(parent), m = chrome(0xf4f8ff, { roughness: 0.08 });
  box(0.9, 0.08, 0.8, m, 0, 0, 0, g); box(0.9, 0.55, 0.07, m, 0, 0.72, -0.4, g);
  for (const x of [-0.4, 0.4]) { cyl(0.04, 0.04, 1.75, m, x, 0.1, -0.4, g); cyl(0.04, 0.04, 1.05, m, x, -0.45, 0.32, g).rotation.x = 0.35; }
  return g;
}

function chairDrop(S) {
  const env = set.arena(S);
  const hero = S.win[0];
  const chair = foldingChair(S.scene);
  const corner = [-4.3, 2.2, -3.3];
  const wave = S.shockwave(0xffd23f, 4.5), boom = S.boom([0, 1.4, -0.2], 1.7, [0xffc040, 0xff6a10, 0xd0300a]);
  const stars = S.lose.map(() => { const g = group(S.scene); for (let i = 0; i < 4; i++) { const s = S.sprite(0xffe36b, 0.3, g); s.position.set(Math.cos(i * HALF) * 0.55, 0, Math.sin(i * HALF) * 0.55); } return g; });
  const confetti = S.burst({ count: 110, at: [0, 6, -1], speed: 1.6, up: 0.6, gravity: 2.2, area: 8, size: 0.09, colors: [0xff2f9a, 0x2fd8ff, 0xffd23f, 0x8dff3a], loop: 2.6 });
  const words = fx(shout(S, 'FROM THE TOP ROPE', 'pink', 0.3, 2.3, { y: 0.34, height: 0.12 }), shout(S, 'GET REKT!', 'chrome', 3.0, 5.0, { y: 0.28, height: 0.22 }), shout(S, 'DOMINATED!', 'fire', 5.3, 7.5, { y: 0.32 }));
  const T = 2.95; // impact
  return (t0real) => {
    // the freeze frame: time stands still on the hit
    const t = t0real < T ? t0real : t0real < T + 0.65 ? T : t0real - 0.65;
    env(t);
    const jump = span(t, 1.6, T);
    let hp;
    if (t < 1.6) { hp = corner; hero.set({ armL: [0, 2.85, 0.5], armR: [0, 2.85, 0.5], crouch: 0.4 * smooth(span(t, 1.2, 1.6)) }).put(...hp, 0.7); }
    else if (t < T) { hp = [lerp(corner[0], 0, jump), lerp(corner[1], 0.3, jump * jump) + Math.sin(jump * Math.PI) * 3.3, lerp(corner[2], -0.7, jump)]; const sw = easeIn(span(jump, 0.6, 1)); hero.set({ armL: [sw * 1.7, 2.8 - sw * 2.4, 0.4], armR: [sw * 1.7, 2.8 - sw * 2.4, 0.4], legL: [0.5, 0.35, 1.3], legR: [-0.2, 0.3, 1.1], lean: sw * 0.5 }).put(...hp, 0.5 * (1 - jump)); }
    else { const k = span(t, T, T + 0.5); hp = [0, lerp(0.3, 0, k), -0.7]; hero.set(t < 4.4 ? { crouch: 0.55 * (1 - span(t, 3.4, 4)), armL: [1.4, 0.3, 0.3], armR: [1.4, 0.3, 0.3], lean: 0.3 } : flex(t)).put(...hp, 0); }
    if (t < T) { const sw = easeIn(span(jump, 0.6, 1)); chair.position.set(hp[0], hp[1] + 3.15 - sw * 1.5, hp[2] + sw * 1.2); chair.rotation.set(-0.3 + sw * 1.9, 0.4 * (1 - jump), 0); }
    else if (t < 4.4) { chair.position.set(0, 1.55, 0.6); chair.rotation.set(1.6, 0, 0.12 * Math.sin(t * 20) * (1 - span(t, T, 4))); }
    else { chair.position.set(1.25, 1.9 + Math.sin(t * 6) * 0.08, -0.5); chair.rotation.set(0, t * 2, 0.3); }
    hero.label(t > 1.4, 0.95);
    S.lose.forEach((a, i) => {
      const from = row(S, i, 0.45, 1.3), side = from[0] >= 0 ? 1 : -1;
      const k = span(t, T - 0.07 + i * 0.01, T + 1.15 + i * 0.03);
      const to = [side * (3.2 + (i % 3) * 0.8), 0, 1.6 + (i % 2) * 1.1];
      if (k <= 0) a.set({ ...stand(t, i), headZ: Math.sin(t * 4 + i) * 0.3, roll: Math.sin(t * 3 + i * 2) * 0.12 }).put(from[0], 0.08, from[2], 0);
      else if (k < 1) a.set(flail(t, i)).put(lerp(from[0], to[0], k), Math.sin(k * Math.PI) * 3.4, lerp(from[2], to[2], k), side * k * 1.4, (HALF + TAU) * easeOut(k), side * k * 0.6);
      else a.set(splat(t, i)).put(to[0], 0, to[2], side * 1.4, HALF);
      a.label(true, k > 0 ? 0.6 : 0.82);
      stars[i].visible = t < T; stars[i].position.set(from[0], 2.95, from[2]); stars[i].rotation.y = t * 5 + i;
    });
    wave.position.y = 0.14; wave.draw(span(t, T, T + 0.8));
    boom.draw(t < T ? -1 : t - T + 0.12);
    confetti.draw(t > 4.4 ? t - 4.4 : -1);
    words(t0real); posse(S, t);
    shoot(S, t0real, [
      [0, [2.4, 2.2, 9], [-0.4, 1.8, -0.5], [0.6, 2, 8.4], [-0.8, 2, -0.8], 50],
      [1.6, [3.4, 0.7, 6.5], [-2, 3.2, -1.5], [2.4, 0.9, 6.2], [0, 2.4, 0], 52],
      [T, [5.4, 2.2, 3.2], [0, 1.7, 0], [4.4, 2.6, 4.6], [0, 1.6, 0], 48],
      [T + 0.65, [0, 4, 10], [0, 1.2, 0], [1.6, 3.4, 9], [0, 1.2, 0], 50],
      [5.3, [-2.6, 0.9, 4.2], [0, 1.9, -0.7], [2.6, 1.3, 4.6], [0, 1.8, -0.7], 48],
    ], 7.5, [[T, 0.4], [T + 0.65, 0.25]]);
    return { flash: flash(t0real, T, '#fff', 0.3), still: 3.2, label: t0real > T && t0real < T + 0.65 ? 'FREEZE FRAME' : '' };
  };
}

function packWatch(S) {
  const env = set.checkerVoid(S);
  const hero = S.win[0]; shades(hero);
  const coffin = group(S.scene), wood = mat(0x4a1608, { roughness: 0.12, metalness: 0.45 }), gold = chrome(0xffc933);
  box(4.6, 0.2, 2.2, wood, 0, 0.1, 0, coffin);
  for (const z of [-1.1, 1.1]) { box(4.6, 1.1, 0.18, wood, 0, 0.65, z, coffin); box(4.7, 0.1, 0.24, gold, 0, 1.2, z, coffin); box(3.4, 0.12, 0.08, gold, 0, 0.62, z * 1.1, coffin); }
  for (const x of [-2.3, 2.3]) box(0.18, 1.1, 2.3, wood, x, 0.65, 0, coffin);
  box(4.3, 0.14, 1.9, mat(0xb01040, { roughness: 0.5 }), 0, 0.25, 0, coffin);
  const lid = group(coffin, 0, 1.28, -1.15);
  box(4.8, 0.22, 2.35, wood, 0, 0, 1.15, lid); box(2.6, 0.06, 0.22, gold, 0, 0.14, 1.15, lid); box(0.24, 0.06, 1.6, gold, -0.6, 0.14, 1.15, lid);
  const chips = S.burst({ count: 130, at: [0, 7.5, -0.5], speed: 0.7, up: 0, gravity: 3, area: 9, size: 0.17, colors: [0xffd23f, 0xff3f6a, 0x2fd8ff, 0xf4f4f4], loop: 2.2 });
  const dust = S.burst({ count: 50, at: [0, 1.3, 0.6], speed: 5, up: 2, shape: 'spark', size: 0.14, colors: [0xffe36b, 0xffffff] });
  const words = fx(shout(S, 'PACK WATCH', 'pink', 0.25, 3, { y: 0.33 }), shout(S, S.family ? 'GG WP' : 'RIP BOZO', 'chrome', 3.3, 7.5, { y: 0.34, height: 0.16 }));
  const SLAM = 2.9;
  return (t) => {
    env(t);
    lid.rotation.x = -2.0 * (1 - easeIn(span(t, 2.45, SLAM)));
    S.lose.forEach((a, i) => {
      const k = span(t, 0.7 + i * 0.16, 1.7 + i * 0.16);
      const from = row(S, i, 2.1, 1.3), slot = [(i - (S.lose.length - 1) / 2) * Math.min(0.8, 3 / S.lose.length), 0.5, 0];
      a.root.scale.setScalar(lerp(1, 0.72, k));
      if (k <= 0) a.set(panic(t, i)).put(from[0], 0, from[2], 0);
      else a.set(k < 1 ? flail(t, i) : { armL: [0.2, 0.9, 1.6], armR: [0.2, 0.9, 1.6] }).put(lerp(from[0], slot[0], k), lerp(0, slot[1], k) + Math.sin(k * Math.PI) * 3, lerp(from[2], 0.85, k), 0, HALF * k + (k < 1 ? TAU * k : 0));
      a.root.visible = t < SLAM;
      a.label(t < SLAM, 0.5);
    });
    const up = easeOut(span(t, 3.1, 3.7));
    hero.set(t < 3.1 ? flex(t) : dance(t)).put(lerp(-3.6, 0, up), t < 3.1 ? 0 : lerp(0, 1.4, up) + Math.sin(up * Math.PI) * 2, lerp(-0.4, 0, up), t < 3.1 ? 0.5 : Math.sin(t * 2) * 0.35);
    hero.label(true, 0.95);
    chips.draw(t - 3.1); dust.draw(t - SLAM); words(t); posse(S, t);
    shoot(S, t, [
      [0, [0, 3.2, 8.6], [0, 1.2, 0], [1.4, 4.2, 7.6], [0, 0.9, 0], 48],
      [1.6, [-3.6, 4.6, 4.8], [0, 0.7, 0], [-1.4, 5.2, 4.6], [0, 0.8, 0], 46],
      [2.45, [3.8, 1.3, 5.4], [0, 1.3, 0], [3.2, 1.2, 5], [0, 1.3, 0], 46],
      [3.3, [-3.4, 1.2, 6.2], [0, 2.4, 0], [3.4, 2.4, 6], [0, 2.3, 0], 48],
      [5.6, [1.6, 3.8, 3.8], [0, 2.6, 0], [0, 2.8, 8.4], [0, 2.2, 0], 48],
    ], 7.5, [[SLAM, 0.3]]);
    return { flash: flash(t, SLAM, '#ffe9a0', 0.25), still: 4.6 };
  };
}

function sunCatapult(S) {
  const env = set.island(S);
  const hero = S.win[0];
  const wood = mat(0x9a5a26, { roughness: 0.3, metalness: 0.2 }), iron = chrome(0x8a93a8, { roughness: 0.3 });
  const base = group(S.scene, -0.6, 0, 0);
  for (const z of [-0.95, 0.95]) { box(4.4, 0.34, 0.3, wood, 0, 0.55, z, base); for (const x of [-1.8, 1.8]) cyl(0.55, 0.55, 0.28, iron, x, 0.55, z * 1.25, base).rotation.x = HALF; for (const s of [-1, 1]) box(0.24, 2, 0.24, wood, s * 0.5, 1.5, z, base).rotation.z = s * 0.45; }
  cyl(0.12, 0.12, 2.2, iron, 0, 2.3, 0, base).rotation.x = HALF;
  const arm = group(base, 0, 2.3, 0);
  box(4.6, 0.26, 0.34, wood, -0.9, 0, 0, arm);
  cyl(1.15, 0.7, 0.55, iron, -3.1, 0.2, 0, arm, 24);
  box(0.9, 0.9, 1.1, iron, 1.5, -0.4, 0, arm);
  const lever = group(S.scene, 3.2, 0, 1); cyl(0.07, 0.07, 1.6, iron, 0, 0.8, 0, lever); ball(0.18, mat(0xff2f3f, { emissive: 0x800010 }), 0, 1.65, 0, lever); box(0.6, 0.25, 0.6, wood, 0, 0.12, 0, lever);
  const SUN = [9, 13, -34];
  const sun = group(S.scene, ...SUN);
  const flare = canvasTex(512, 256, (g, w, h) => { const q = rng(19); g.fillStyle = '#ff9a10'; g.fillRect(0, 0, w, h); for (let i = 0; i < 420; i++) { g.fillStyle = ['#ffd23f', '#ff6a08', '#fff08a', '#d83a04'][i % 4]; g.globalAlpha = 0.55; g.beginPath(); g.ellipse(q() * w, q() * h, 4 + q() * 26, 3 + q() * 11, q() * 3, 0, 7); g.fill(); } });
  const core = mesh(new THREE.SphereGeometry(4.6, 40, 30), new THREE.MeshBasicMaterial({ map: flare, fog: false, toneMapped: false }), 0, 0, 0, sun); core.castShadow = false;
  S.sprite(0x9a3a08, 17, sun); S.sprite(0xff5a10, 26, sun).scale.set(46, 0.8, 1);
  const boom = S.boom([SUN[0], SUN[1], SUN[2] + 6], 13, [0xffb020, 0xff6a10, 0xc02a08]);
  const gold = S.burst({ count: 150, at: [SUN[0], SUN[1], SUN[2] + 7], speed: 10, up: 7, gravity: 5, size: 0.55, life: 3, floor: -30 });
  const rain = S.burst({ count: 90, at: [0, 8, 0], speed: 0.6, up: 0, gravity: 3, area: 10, size: 0.16, loop: 2.4 });
  const words = fx(shout(S, 'ALL ABOARD', 'chrome', 0.2, 1.7, { y: 0.34, height: 0.12 }), shout(S, 'YEET!', 'toxic', 1.85, 3.3, { y: 0.3, height: 0.22 }), shout(S, 'LAUNCHED!', 'fire', 4.7, 7.5, { y: 0.31, height: 0.2 }));
  const GO = 1.8, HIT = 4.5;
  return (t) => {
    env(t);
    const swing = t < GO ? 0 : back(span(t, GO, GO + 0.3));
    arm.rotation.z = lerp(0.42, -1.15, swing);
    lever.rotation.z = -0.5 + smooth(span(t, GO - 0.15, GO + 0.1)) * 1;
    const flight = span(t, GO + 0.18, HIT);
    S.lose.forEach((a, i) => {
      const off = [((i % 3) - 1) * 0.55, (Math.floor(i / 3)) * 0.3, (i % 2 ? 0.4 : -0.4)];
      // the bucket, in world space, at the arm's current angle
      const c = Math.cos(arm.rotation.z), s = Math.sin(arm.rotation.z);
      const bx = -0.6 - 3.1 * c - 0.3 * s + off[0], by = 2.3 - 3.1 * s + 0.3 * c + off[1];
      a.root.scale.setScalar(0.66 + 1.5 * flight * flight);
      if (flight <= 0) a.set(panic(t, i)).put(t < GO ? bx : lerp(bx, 0, 0), by, off[2], 0.3);
      else {
        const k = flight, spread = Math.sin(k * Math.PI);
        a.set(flail(t * 1.3, i)).put(lerp(-0.4, SUN[0], k) + off[0] * 4 * spread, lerp(4.2, SUN[1], k) + spread * (4 + i * 0.4), lerp(0, SUN[2], k), t * 4 + i, t * 7 + i * 2, t * 3);
      }
      a.root.visible = t < HIT;
      a.label(t < HIT, 0.5);
    });
    if (t < 2.3) hero.set({ armL: [0.4, 0.2, 0.4], armR: [lerp(2.3, 1.1, span(t, GO - 0.15, GO + 0.1)), 0.2, 0.3], lean: 0.15 }).put(3.25, 0, 1.9, -2.7 + span(t, 0, 1.2) * 2.5);
    else hero.set(t < 4.7 ? { armR: [1.6, 0.6, 2.4], armL: [0, 0.3, 0.3], headX: -0.35 } : cheer(t)).put(lerp(3.25, 0.6, smooth(span(t, 4.6, 5.3))), 0, lerp(1.9, 2.4, span(t, 4.6, 5.3)), t < 4.7 ? 2.7 : 0);
    hero.label(true, 0.95);
    core.rotation.y = t * 0.6; sun.scale.setScalar(1 + Math.sin(t * 5) * 0.03 + (t >= HIT ? Math.sin(span(t, HIT, HIT + 0.4) * Math.PI) * 0.45 : 0));
    boom.draw(t - HIT); gold.draw(t - HIT); rain.draw(t - 5); words(t); posse(S, t);
    // chase cam: ride just behind and below the passengers
    const k = span(t, GO + 0.18, HIT), mid = [lerp(-0.4, SUN[0], k), lerp(4.2, SUN[1], k) + Math.sin(k * Math.PI) * 5, lerp(0, SUN[2], k)];
    const chase = [mid[0] - 2.5, mid[1] - 1.5, mid[2] + 9];
    shoot(S, t, [
      [0, [-1.4, 2.6, 8.4], [-1.2, 2, 0], [-2.6, 2.6, 6.6], [-2.4, 2, 0], 50],
      [GO - 0.2, [-7.5, 2, 6.5], [-1, 2.6, 0], [-7, 2.4, 6], [0, 4, -2], 52],
      [2.4, chase, mid, chase, mid, 50],
      [HIT, [2, 8, -6], SUN, [0, 7, 2], SUN, 56],
      [5.2, [1.6, 1, 7.6], [0.6, 2.3, 1], [-1, 1.8, 8], [0.6, 2.2, 0], 50],
    ], 7.5, [[GO, 0.2], [HIT, 0.5]]);
    return { flash: flash(t, HIT, '#fff0a0', 0.4), still: 5.8 };
  };
}

function gavelSmash(S) {
  set.courtroom(S);
  const judge = S.win[0]; wig(judge); judge.root.scale.setScalar(1.45);
  const wood = mat(0x8a3f18, { roughness: 0.14, metalness: 0.35 }), gold = chrome(0xffc933);
  const gavel = group(S.scene, 0, 2.6, -3.7);
  cyl(0.19, 0.22, 3.4, wood, 0, 0, 1.7, gavel).rotation.x = HALF;
  const headG = group(gavel, 0, 0, 3.95);
  cyl(1.05, 1.05, 3.6, wood, 0, 0, 0, headG, 32).rotation.z = HALF;
  for (const x of [-1.85, -1.2, 1.2, 1.85]) cyl(1.12, 1.12, 0.2, gold, x, 0, 0, headG, 32).rotation.z = HALF;
  const waves = [S.shockwave(0xffd23f, 7), S.shockwave(0xff5a5a, 8)];
  const debris = [S.burst({ count: 80, at: [0, 0.3, 0.4], speed: 6, up: 4, shape: 'rock', size: 0.13, colors: [0xc8a26a, 0x8a3f18] }), S.burst({ count: 110, at: [0, 0.6, 0.4], speed: 5, up: 6, size: 0.15, seed: 9 })];
  const words = fx(shout(S, 'ORDER IN THE COURT', 'gold', 0.25, 2.2, { y: 0.35, height: 0.1 }), shout(S, 'BANKRUPT!', 'fire', 2.5, 7.5, { y: 0.31, height: 0.2 }), popups(S, ['OBJECTION!', 'PLEASE NO', 'I HAD OUTS'], [0, 2.6, 1], 0.5, 0.45, { colour: '#ffd7e2' }));
  const HITS = [2.45, 4.7];
  const swing = (t) => { // -1.15 = raised high, +0.33 = down on the floor
    if (t < 1.4) return -0.95 - Math.sin(t * 2) * 0.08;
    if (t < 2.25) return lerp(-0.95, -1.18, smooth(span(t, 1.4, 2.25)));
    if (t < 3.4) return lerp(-1.18, 0.38, easeIn(span(t, 2.25, HITS[0])));
    if (t < 4.5) return lerp(0.38, -1.1, smooth(span(t, 3.4, 4.4)));
    if (t < 5.6) return lerp(-1.1, 0.38, easeIn(span(t, 4.5, HITS[1])));
    return lerp(0.38, -1.18, smooth(span(t, 5.6, 6.3)));
  };
  return (t) => {
    gavel.rotation.x = swing(t);
    S.lose.forEach((a, i) => {
      const [x] = row(S, i, 0, 1.1), z = 0.4 + (i % 2) * 0.35;
      const flat = t >= HITS[0] ? 1 : 0;
      const wob = flat ? Math.sin((t - HITS[0]) * 18) * Math.exp(-(t - HITS[0]) * 4) * 0.06 : 0;
      // pressed paper-flat on their backs, faces up
      a.root.scale.set(flat ? 1.5 : 1, flat ? 1.12 : 1, flat ? 0.17 + wob : 1);
      a.set(flat ? { armL: [0, 1.6, 0], armR: [0, 1.6, 0], legL: [0, 0.55, 0], legR: [0, 0.55, 0] } : panic(t * 0.7, i)).put(x, flat ? -0.14 : 0, z + (flat ? 1 : 0), 0, flat ? HALF : 0);
      a.label(true, flat ? 0.6 : 0.82);
    });
    const raise = clamp((0.38 - swing(t)) / 1.5);
    judge.set({ armL: [0.7 + raise * 1.8, 0.15, 0.5], armR: [0.7 + raise * 1.8, 0.15, 0.5], lean: (1 - raise) * 0.3, headZ: t > 5.8 ? Math.sin(t * 9) * 0.2 : 0 }).put(0, 1.52, -4.3, 0);
    judge.label(true, 0.9);
    HITS.forEach((at, i) => { waves[i].position.set(0, 0.07, 0.4); waves[i].draw(span(t, at, at + 0.8)); debris[i].draw(t - at); });
    words(t); posse(S, t, -2.5);
    shoot(S, t, [
      [0, [0, 2.6, 9], [0, 1.7, -1], [1.4, 2.4, 8.2], [0, 1.8, -1], 50],
      [1.4, [3, 0.6, 3.6], [0, 3.6, -3], [1.8, 0.8, 4.4], [0, 3.2, -2], 56],
      [2.25, [6.5, 3, 5], [0, 1.4, -0.5], [6, 2.8, 5.4], [0, 1, -0.5], 50],
      [3.3, [0, 5.8, 6], [0, 0.2, 0.4], [0, 5, 6.6], [0, 0.6, -0.5], 46],
      [4.5, [-6, 2.6, 5.4], [0, 1.2, -0.5], [-5.6, 2.4, 5.8], [0, 1.1, -0.5], 50],
      [5.8, [-1.4, 3.6, 1.4], [0, 3.4, -4.3], [0, 6.6, 8.2], [0, 1, -0.8], 50],
    ], 7.5, [[HITS[0], 0.5], [HITS[1], 0.5]]);
    return { flash: first(flash(t, HITS[0], '#ffe9a0', 0.25), flash(t, HITS[1], '#ffb0a0', 0.25)), still: 3.7 };
  };
}

function saucer(parent) {
  const g = group(parent);
  const pts = [[0.02, -0.55], [1.2, -0.45], [2.5, -0.05], [2.65, 0.08], [2.2, 0.3], [1.15, 0.55], [1.02, 0.62]].map(([x, y]) => new THREE.Vector2(x, y));
  mesh(new THREE.LatheGeometry(pts, 48), chrome(0xdfe7f5, { roughness: 0.1, side: THREE.DoubleSide }), 0, 0, 0, g);
  const dome = mesh(new THREE.SphereGeometry(1.05, 32, 16, 0, TAU, 0, HALF), mat(0x8fe8ff, { transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.6, depthWrite: false }), 0, 0.6, 0, g);
  dome.scale.y = 1.7; dome.castShadow = false;
  const lamps = Array.from({ length: 14 }, (_, i) => ball(0.13, glow(0xffffff), Math.cos(i / 14 * TAU) * 2.52, 0.03, Math.sin(i / 14 * TAU) * 2.52, g));
  mesh(new THREE.TorusGeometry(0.7, 0.1, 8, 32), glow(0x5fff8a), 0, -0.52, 0, g).rotation.x = HALF;
  g.blink = (t) => lamps.forEach((l, i) => l.material.color.setHSL(((i / 14) + t) % 1, 1, 0.6));
  return g;
}

function ufoAbduct(S) {
  set.desert(S);
  const hero = S.win[0];
  const ufo = saucer(S.scene);
  const beam = S.beam(0x5fff8a, 0.6, 3, 6.2, 0.34);
  const pool = mesh(new THREE.CircleGeometry(3, 48), glow(0x3fff7a, { transparent: true, opacity: 0.25, depthWrite: false }), 0, 0.03, 0, S.scene); pool.rotation.x = -HALF;
  const motes = S.burst({ count: 60, at: [0, 0, 0], speed: 0.4, up: 4, gravity: -0.6, area: 3.4, shape: 'spark', size: 0.07, colors: [0x8dffb0, 0xffffff], loop: 1.5 });
  const stack = group(S.scene);
  for (let c = 0; c < 7; c++) for (let j = 0; j < 4 + ((c * 3) % 5); j++) cyl(0.3, 0.3, 0.13, chrome([0xffc933, 0xff3f6a, 0x3fd8ff][c % 3], { emissive: 0x221000 }), Math.cos(c) * (c ? 0.66 : 0), 0.07 + j * 0.14, Math.sin(c) * (c ? 0.66 : 0), stack);
  const thud = S.shockwave(0xffd23f, 5), splash = S.burst({ count: 70, at: [0, 0.6, 0], speed: 5, up: 6, size: 0.14 });
  const words = fx(shout(S, 'ABDUCTED', 'toxic', 1.9, 4.9, { y: 0.34, height: 0.17 }), shout(S, 'BIG POT!', 'gold', 5.6, 7.5, { y: 0.32, height: 0.18 }));
  return (t) => {
    const arrive = easeOut(span(t, 0, 1.3)), leave = easeIn(span(t, 6.3, 7.3));
    const uy = lerp(14, 6, arrive) + Math.sin(t * 3) * 0.15 + leave * 16, ux = lerp(-12, 0, arrive) + leave * 14;
    ufo.position.set(ux, uy, -0.3); ufo.rotation.set(Math.sin(t * 2.2) * 0.07, t * 1.6, Math.cos(t * 1.7) * 0.07 - leave * 0.4); ufo.blink(t);
    const on = t > 1.4 && t < 5.1;
    beam.visible = pool.visible = on; beam.position.set(ux, uy - 0.45, -0.3); beam.material.opacity = 0.26 + Math.sin(t * 25) * 0.07;
    motes.draw(on ? t - 1.4 : -1);
    S.lose.forEach((a, i) => {
      const from = row(S, i, -0.3, 1.25);
      const k = easeIn(span(t, 1.8 + i * 0.22, 4.5 + i * 0.12));
      a.root.scale.setScalar(1 - 0.55 * span(k, 0.6, 1));
      if (k <= 0) a.set(on ? panic(t, i) : stand(t, i)).put(from[0], 0, from[2], 0);
      else {
        a.set(flail(t, i)).put(lerp(from[0], Math.sin(t * 3 + i * 2) * 0.4, k), 0, lerp(from[2], -0.3, k), t * 2.4 + i);
        a.root.position.y = lerp(0, uy - 1.4, k); // turn them over about their middle
        a.spin.rotation.x = Math.PI * smooth(span(k, 0, 0.25)) + Math.sin(t * 4 + i) * 0.4;
      }
      a.root.visible = k < 1;
      a.label(k < 0.75, 0.82);
    });
    // the pilot rides in the dome
    hero.root.scale.setScalar(0.95);
    hero.set({ armL: [0.3, 2.4 + Math.sin(t * 9) * 0.3, 0.6], armR: [0.9, 0.3, 1.2], headZ: Math.sin(t * 3) * 0.14 }).put(ux, uy - 0.45, -0.3, Math.sin(t * 1.4) * 0.35);
    hero.label(true, 0.72);
    const drop = easeIn(span(t, 4.9, 5.55));
    stack.visible = t > 4.9; stack.position.set(0, lerp(uy - 1.5, 0, drop), 0.4); stack.scale.set(1.35, 1.35 * (1 - Math.sin(span(t, 5.55, 5.85) * Math.PI) * 0.35), 1.35);
    thud.position.z = 0.4; thud.draw(span(t, 5.55, 6.3)); splash.draw(t - 5.55);
    words(t); posse(S, t);
    shoot(S, t, [
      [0, [0, 1.6, 10.5], [-3, 6, -2], [0, 2.2, 11], [0, 4, -0.5], 52],
      [1.4, [4.6, 1, 8], [0, 3, -0.3], [2, 0.9, 8.6], [0, 3.6, -0.3], 52],
      [3.4, [-2.4, 7.6, 6.4], [0, 4.6, -0.3], [-1, 8, 5.6], [0, 6, -0.3], 48],
      [4.9, [1.4, 1.2, 9.5], [0, 3.6, 0.3], [-1.6, 1.6, 9], [0, 3, 0.4], 54],
      [6.3, [0, 2, 9.5], [0, 2.4, 0], [0, 2.4, 10], [3, 6, -1], 52],
    ], 7.5, [[5.55, 0.4]]);
    return { flash: flash(t, 5.55, '#ffe9a0', 0.2), still: 3.0 };
  };
}

/* -------------------------------------------------------- TOP 5% ------------------------------------------- */

function legendaryTeabag(S) {
  set.canyon(S);
  const hero = S.win[0]; const h = helmet(hero);
  const n = S.lose.length, downs = S.lose.map((_, i) => down(S, i)), heads = downs.map(headOf);
  const pod = group(S.scene), steel = chrome(0x8a96b0, { roughness: 0.28 });
  cyl(0.75, 1.15, 3, steel, 0, 1.5, 0, pod, 8); mesh(new THREE.ConeGeometry(0.75, 0.9, 8), steel, 0, 3.45, 0, pod);
  for (let i = 0; i < 4; i++) box(0.14, 1.6, 0.9, mat(0x2a3050), Math.cos(i * HALF + 0.78) * 1.1, 1.1, Math.sin(i * HALF + 0.78) * 1.1, pod).rotation.y = -(i * HALF + 0.78);
  const door = box(1.25, 2.3, 0.14, mat(0x3f7d2c, { metalness: 0.8, roughness: 0.25 }), 0, 1.35, 1.06, S.scene);
  const trail = S.beam(0xff9a3f, 0.1, 1.2, 12, 0.6);
  const fire = S.flare(0xffa040, 4);
  const crater = S.boom([0, 1, -5], 8), craterWave = S.shockwave(0xffa040, 13), dirt = S.burst({ count: 130, at: [0, 0.3, -5], speed: 9, up: 9, shape: 'rock', size: 0.16, colors: [0x8a7a5a, 0x5a6a3a, 0x3a3020], life: 3 });
  const smoke = Array.from({ length: 26 }, (_, i) => { const s = S.sprite(0xffffff, 2); s.material.blending = THREE.NormalBlending; s.material.color.set(0x8a8898); return s; });
  const sword = group(S.scene);
  for (const x of [-0.09, 0.09]) { const b = mesh(new THREE.CapsuleGeometry(0.06, 1.5, 4, 10), glow(0x9ff8ff), x, 1.0, 0, sword); b.rotation.z = x * 0.7; }
  cyl(0.07, 0.07, 0.34, chrome(0x333a4a), 0, 0, 0, sword);
  const aura = S.sprite(0x2fd8ff, 2.6, sword); aura.position.y = 1;
  const slash = S.shockwave(0x55f0ff, 14), plasma = S.boom([0, 1.2, -1], 7, [0xdffbff, 0x35d6ff, 0x6a3bff]);
  const sparks = S.burst({ count: 60, at: [0, 0.5, 0], speed: 3.4, up: 5.5, shape: 'spark', size: 0.13, colors: [0x6ff6ff, 0xffe36b, 0xffffff], loop: 0.9 });
  const works = Array.from({ length: 9 }, (_, i) => { const at = [((i * 5) % 13) - 6, 5 + (i % 3) * 1.5, -7 - (i % 4)]; return { t: 12.4 + i * 0.22, b: S.boom(at, 3.4, [[0xff5ac8, 0xffffff], [0x5affc0, 0xfff0a0], [0xffd23f, 0xff5a1f]][i % 3], S.scene, i + 2), p: S.burst({ count: 40, at, speed: 4, up: 2, gravity: 3, shape: 'spark', size: 0.16, floor: -9, colors: [[0xff5ac8, 0x5affc0, 0xffd23f][i % 3], 0xffffff], seed: i }) }; });
  const HIT = 2.7, CUT = 6.6, BAG = 7.8, END = 12.4, each = (END - BAG) / n;
  const words = fx(
    shout(S, 'LEGENDARY', 'gold', 4.3, 5.9, { y: 0.34, height: 0.18 }),
    shout(S, 'SHHWING!', 'chrome', CUT, BAG, { y: 0.31, height: 0.16 }),
    shout(S, S.family ? 'VICTORY LAP' : 'TEABAG TIME', 'toxic', BAG + 0.2, BAG + 1.9, { y: 0.4, height: 0.12 }),
    shout(S, S.pot, 'gold', END - 1.6, 14.5, { y: -0.28, height: 0.13 }),
    shout(S, 'ABSOLUTE', 'chrome', END, 14.5, { y: 0.38, height: 0.13 }),
    shout(S, 'DOMINATION', 'fire', END + 0.2, 14.5, { y: 0.25, height: 0.13 }),
  );
  const score = downs.map((d, i) => popups(S, Array(4).fill(S.family ? 'GG' : '+100 RESPECT'), [heads[i][0] + 0.5, 1.5, heads[i][2] + 0.4], BAG + i * each + 0.15, Math.min(0.45, each / 4), { until: BAG + (i + 1) * each }));
  return (t) => {
    // act 1: the drop pod comes in
    const fall = Math.pow(span(t, 0, HIT), 1.35);
    pod.position.set(lerp(12, 0, fall), lerp(24, 0, fall), lerp(-22, -5, fall));
    pod.rotation.set(0, 0, t < HIT ? 0.42 : 0.04);
    trail.visible = fire.visible = t < HIT; fire.position.copy(pod.position).y += 0.5; trail.position.set(pod.position.x + 4.4, pod.position.y + 10.6, pod.position.z - 2); trail.rotation.z = Math.PI - 0.42;
    crater.draw(t - HIT, 1.6); craterWave.position.z = -5; craterWave.draw(span(t, HIT, HIT + 1.3)); dirt.draw(t - HIT);
    smoke.forEach((s, i) => { const R = rng(i + 40), k = span(t, HIT + R() * 0.5, CUT); s.visible = t > HIT && k < 1; s.position.set((R() - 0.5) * (2 + k * 7), 0.5 + R() * 2 + k * 1.5, -4.2 + (R() - 0.2) * 3); s.scale.setScalar(1.2 + k * 2.4); s.material.opacity = 0.75 * (1 - k); });
    // act 2: out of the smoke
    const blow = easeOut(span(t, 3.5, 4.3));
    door.visible = t >= HIT; door.position.set(blow * 5.5, lerp(1.35, 0.1, blow) + Math.sin(blow * Math.PI) * 1.8, -3.9 + blow * 1.5); door.rotation.set(-blow * HALF, 0, blow * 2.2);
    const walk = smooth(span(t, 3.9, 6.0));
    let target = heads[0], who = 0;
    hero.root.visible = t >= 3.3;
    if (t < BAG) {
      const swing = span(t, CUT - 0.25, CUT + 0.15);
      hero.set({ armL: [0.1, 0.45, 0.4], armR: t < CUT - 0.5 ? [0.2, 0.5, 0.5] : [lerp(2.7, 1.2, swing), lerp(0.9, -0.5, swing), 0.2], legL: [Math.sin(walk * 9) * 0.45 * (walk < 1 ? 1 : 0), 0.14, 0.1], legR: [-Math.sin(walk * 9) * 0.45 * (walk < 1 ? 1 : 0), 0.14, 0.1], twist: lerp(-0.5, 0.6, swing) * (t > CUT - 0.5 ? 1 : 0), headX: t < 5.4 ? 0.2 * (1 - span(t, 4.8, 5.4)) : 0 }).put(0, 0, lerp(-4.6, -2.2, walk));
    } else {
      who = Math.min(n - 1, Math.floor((t - BAG) / each));
      if (t < END) target = squatOn(S, hero, t, downs[who]);
      else hero.set(cheer(t)).put(0, 0, -1.6);
    }
    hero.label(t >= 4.6, 0.95);
    h.visor(t < 5.5 ? 1 : 1 - easeOut(span(t, 5.5, 6)));
    hero.arms[1].hand.updateWorldMatrix(true, false);
    sword.visible = t > CUT - 0.7 && t < BAG;
    if (sword.visible) { hero.arms[1].hand.getWorldPosition(sword.position); const sw = span(t, CUT - 0.25, CUT + 0.15); sword.rotation.set(lerp(-0.3, 1.5, sw), 0, lerp(0.5, -0.9, sw)); }
    // act 3: everybody goes flying
    slash.position.set(0, 0.9, -1.8); slash.draw(span(t, CUT, CUT + 0.9)); plasma.draw(t - CUT);
    S.lose.forEach((a, i) => {
      // they crowd the crater, then scramble clear of the doorway
      const near = row(S, i, 0.2, 1.6), aside = [(i % 2 ? 1 : -1) * (2.7 + Math.floor(i / 2) * 1.1), 0, -1.4 - (i % 2) * 0.3];
      const scram = smooth(span(t, HIT + 0.3, 3.7));
      const from = mix(near, aside, scram);
      if (!ragdoll(a, t, CUT + 0.03, i, downs[i], from)) a.set(t > HIT ? panic(t * 0.8, i) : stand(t, i)).put(from[0], 0, from[2], t > HIT ? Math.PI : 0);
      a.label(t > 3.4 && (t < BAG || t >= END || i === who), t > CUT ? 0.55 : 0.82);
    });
    sparks.position.set(target[0], 0, target[2]); sparks.draw(t > BAG && t < END ? t - BAG : -1);
    score.forEach((f) => f(t));
    for (const w of works) { w.b.draw(t - w.t); w.p.draw(t - w.t); }
    words(t); posse(S, t, -3);
    // act 4 camera: one slow sweep per victim, alternating sides
    const look = [pod.position.x * 0.85, Math.max(1.5, pod.position.y * 0.85), pod.position.z];
    const shots = [
      // the first two shots chase the pod down the sky
      [0, [-4, 1.2, 9], look, [-4, 1.2, 9], look, 54],
      [1.5, [7, 2.2, 5], look, [7, 2.2, 5], look, 54],
      [HIT, [0, 4, 9], [0, 1.5, -4], [0, 2.6, 7], [0, 1.5, -4], 50],
      [3.9, [0.5, 0.35, 1.6], [0, 1.9, -4.4], [0.9, 0.45, 1.8], [0, 2.1, -3], 40],
      [5.2, [0.55, 2.05, 1.0], [0, 2.1, -2.6], [-0.35, 2.1, 0.5], [0, 2.12, -2.2], 36],
      [6.1, [3.4, 1.4, 3.6], [0, 1.4, -1.6], [4.2, 2, 4.4], [0, 1.2, -1], 50],
      [CUT + 0.1, [5.6, 3.4, 8.4], [0, 1.1, -0.4], [2.6, 4.2, 9], [0, 0.8, -0.2], 50],
      ...heads.map((hd, i) => { const s = i % 2 ? -1 : 1; return [BAG + i * each, [hd[0] + s * 2.6, 0.9, hd[2] + 4.6], [hd[0], 1.35, hd[2]], [hd[0] - s * 3, 3.2, hd[2] + 4.6], [hd[0], 1.1, hd[2]], 46]; }),
      [END, [0, 1.2, 7.5], [0, 2.4, -2], [0, 4.6, 11.5], [0, 2.4, -2], 54],
    ];
    shoot(S, t, shots, 14.5, [[HIT, 0.6], [CUT, 0.45]]);
    return { flash: first(flash(t, HIT, '#ffd9a0', 0.5), flash(t, CUT, '#bff8ff', 0.4)), still: BAG + 0.8, label: t > 5.2 && t < 6.1 ? 'SLOW-MO' : '' };
  };
}

function orbitalStrike(S) {
  set.desert(S, { night: false });
  const hero = S.win[0];
  const glasses = shades(hero);
  // the button
  const desk = group(S.scene, -6, 0, 3);
  box(1.6, 1.2, 0.8, chrome(0x5a647a, { roughness: 0.3 }), 0, 0.6, 0, desk);
  const button = cyl(0.3, 0.34, 0.2, mat(0xff1f2f, { emissive: 0xaa0010, roughness: 0.1 }), 0, 1.29, 0, desk);
  const cover = group(desk, 0, 1.25, -0.42); box(0.85, 0.34, 0.85, mat(0xffd23f, { transparent: true, opacity: 0.28, metalness: 0.5, roughness: 0.05 }), 0, 0.2, 0.42, cover);
  const red = S.sprite(0xff2030, 0.9, desk); red.position.set(0, 1.5, 0);
  // space, far above everything else
  const up = group(S.scene, 0, 140, 0);
  const R = rng(31), pts = [];
  for (let i = 0; i < 700; i++) { const v = new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize().multiplyScalar(70); pts.push(v.x, v.y, v.z); }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  up.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.45, fog: false })));
  up.add(new THREE.Mesh(new THREE.SphereGeometry(80, 24, 16), new THREE.MeshBasicMaterial({ color: 0x02030c, side: THREE.BackSide, fog: false })));
  const earthTex = canvasTex(512, 256, (g, w, h) => { const q = rng(5); g.fillStyle = '#1a5fd0'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { g.fillStyle = ['#3f9a3a', '#7ab04a', '#c8a860'][i % 3]; g.beginPath(); g.ellipse(q() * w, 40 + q() * (h - 80), 8 + q() * 32, 5 + q() * 18, q() * 3, 0, 7); g.fill(); } g.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 70; i++) { g.beginPath(); g.ellipse(q() * w, q() * h, 10 + q() * 36, 3 + q() * 7, 0, 0, 7); g.fill(); } });
  const earth = mesh(new THREE.SphereGeometry(17, 48, 32), new THREE.MeshStandardMaterial({ map: earthTex, roughness: 0.6, fog: false, emissive: 0x08204a }), 0, -21, -10, up);
  const halo = S.sprite(0x3f9aff, 52, up); halo.position.set(0, -21, -18); halo.material.opacity = 0.6;
  const sat = group(up, 0, 1.6, 0), body = chrome(0xe8eef8, { fog: false });
  cyl(0.8, 0.8, 2.4, body, 0, 0, 0, sat, 24); ball(0.8, body, 0, 1.2, 0, sat); mesh(new THREE.ConeGeometry(0.95, 1.1, 24, 1, true), chrome(0xffc933, { fog: false, side: THREE.DoubleSide }), 0, -1.7, 0, sat);
  for (const s of [-1, 1]) { box(3.2, 0.06, 1.3, mat(0x1b3a9a, { metalness: 0.8, roughness: 0.15, fog: false }), s * 2.6, 0.2, 0, sat); for (let i = 0; i < 4; i++) box(0.05, 0.08, 1.32, body, s * (1.2 + i * 0.93), 0.2, 0, sat); cyl(0.07, 0.07, 1.2, body, s * 0.95, 0.2, 0, sat).rotation.z = HALF; }
  const rings = [0, 1, 2].map((i) => mesh(new THREE.TorusGeometry(1.5 - i * 0.3, 0.07, 8, 40), glow(0x6ff6ff, { fog: false }), 0, -2.3 - i * 0.55, 0, sat)); rings.forEach((r) => { r.rotation.x = HALF; });
  const charge = S.flare(0x6ff6ff, 3.4, sat); charge.position.y = -2.4;
  const shot = S.beam(0x8ffaff, 0.45, 0.75, 9, 0.95, up); shot.position.set(0, -0.8, 0);
  // ground zero
  const mark = mesh(new THREE.RingGeometry(2.4, 2.75, 48), glow(0xff1f2f, { transparent: true, side: THREE.DoubleSide }), 0, 0.05, 0, S.scene); mark.rotation.x = -HALF;
  const blast = [S.beam(0x2fd8ff, 1.7, 2.1, 60, 0.38), S.beam(0xbffcff, 0.5, 0.7, 60, 0.45), S.beam(0xff9a1f, 2.4, 3, 60, 0.14)];
  blast.forEach((b) => b.position.set(0, 60, 0));
  const boom = S.boom([0, 1.2, 0], 5, [0xe07010, 0xc03a08, 0x701804]), wave = S.shockwave(0xff8a1f, 10), cloud = group(S.scene);
  const Q = rng(77), puffs = [];
  for (let i = 0; i < 230; i++) { const cap = i > 80, a = Q() * TAU, r = cap ? Math.sqrt(Q()) * 3.4 : Q() * 0.8; puffs.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: cap ? 5.6 + (Q() - 0.3) * 2.2 * (1 - r / 4.5) : Q() * 5.4, s: Q() * 9, c: i % 3 }); }
  const coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 16), chrome(0xffffff, { emissive: 0x6a4200, roughness: 0.25 }), puffs.length), o = new THREE.Object3D(), col = new THREE.Color();
  puffs.forEach((p, i) => coins.setColorAt(i, col.setHex([0xffd23f, 0xffb01f, 0xfff0a0][p.c])));
  coins.frustumCulled = false; cloud.add(coins);
  const rain = S.burst({ count: 110, at: [0, 9, 0], speed: 1.2, up: 0, gravity: 3.5, area: 9, size: 0.17, loop: 2.2 });
  const words = fx(shout(S, 'DO NOT PRESS', 'fire', 1.7, 3.0, { y: 0.34, height: 0.11 }), shout(S, 'CHARGING...', 'chrome', 4.0, 5.6, { y: 0.34, height: 0.11 }), shout(S, 'FIRE!', 'fire', 5.7, 6.6, { y: 0.3, height: 0.2 }), shout(S, 'PACK WATCH', 'pink', 8.2, 10.2, { y: 0.34 }),
    shout(S, 'MEGA POT!', 'gold', 12.4, 14, { y: 0.31, height: 0.19 }), shout(S, S.pot, 'toxic', 12.6, 14, { y: -0.29, height: 0.13 }));
  const STRIKE = 7.3;
  return (real) => {
    // the replay: the hit again, slow, from a new angle
    const replay = real >= 10.3 && real < 12.4;
    const t = replay ? 6.9 + (real - 10.3) * 0.62 : real;
    const inSpace = t >= 3.5 && t < 6.6;
    // act 1
    const slide = easeOut(span(t, 0.5, 1.5));
    glasses.position.set(0, lerp(0.75, 0.06, slide), 0.43); glasses.visible = t > 0.4;
    cover.rotation.x = -1.9 * back(span(t, 1.9, 2.4));
    const press = span(t, 3.0, 3.2);
    button.position.y = 1.29 - press * 0.09;
    red.material.opacity = t > 2.4 ? 0.5 + Math.sin(t * 12) * 0.4 : 0;
    // act 2
    earth.rotation.y = t * 0.08; sat.rotation.y = t * 0.5;
    const power = span(t, 3.8, 5.6);
    rings.forEach((r, i) => { r.scale.setScalar(1 + Math.sin(t * 14 - i * 2) * 0.12 * power); r.visible = power > i * 0.28; r.rotation.z = t * (i + 1) * 2; });
    charge.scale.setScalar(Math.max(0.01, power * (1 + Math.sin(t * 40) * 0.1)));
    shot.visible = t >= 5.6 && t < 6.6; shot.scale.set(1 + Math.sin(t * 50) * 0.15, easeOut(span(t, 5.6, 5.95)), 1);
    // act 3
    const bt = t - STRIKE;
    mark.visible = t > 6.6 && t < STRIKE; mark.rotation.z = t * 3; mark.material.opacity = 0.5 + Math.sin(t * 20) * 0.5;
    blast.forEach((b, i) => { b.visible = bt >= 0 && bt < 0.9; b.scale.setScalar(1); b.scale.x = b.scale.z = Math.max(0.05, easeOut(span(bt, 0, 0.18)) * (1 - span(bt, 0.55, 0.9)) * (1 + Math.sin(t * 60 + i) * 0.08)); });
    boom.draw(bt, 1.8); wave.draw(span(bt, 0, 1.4));
    cloud.visible = bt > 0.15;
    if (cloud.visible) {
      const rise = easeOut(span(bt, 0.15, 2.4));
      puffs.forEach((p, i) => { o.position.set(p.x * (0.25 + rise * 0.75), p.y * rise + 0.2 + Math.sin(t * 2 + p.s) * 0.08, p.z * (0.25 + rise * 0.75)); o.rotation.set(t * 3 + p.s, p.s, t * 2 + p.s * 2); o.scale.setScalar(0.4 + rise * 0.6); o.updateMatrix(); coins.setMatrixAt(i, o.matrix); });
      coins.instanceMatrix.needsUpdate = true;
    }
    S.lose.forEach((a, i) => {
      const ang = t * 2.6 + (i / S.lose.length) * TAU, r = 1.7 + (i % 2) * 0.5;
      const run = [Math.cos(ang) * r, 0, Math.sin(ang) * r * 0.75];
      if (bt < 0) a.set({ ...panic(t, i), legL: [Math.sin(t * 13 + i) * 1.0, 0.05, 0.9], legR: [-Math.sin(t * 13 + i) * 1.0, 0.05, 0.9], lean: 0.25 }).put(run[0], 0, run[2], -ang);
      else {
        const k = span(bt, 0, 2.1), th = (i / S.lose.length) * TAU + 0.6;
        const land = [Math.cos(th) * (3.2 + (i % 2) * 0.8), 0, Math.sin(th) * 2 + 1.2];
        if (k < 1) a.set(flail(t * 1.4, i)).put(lerp(run[0], land[0], k), Math.sin(k * Math.PI) * (6 + (i % 3)), lerp(run[2], land[2], k), th, HALF + TAU * 2 * k, TAU * k);
        else a.set(splat(t, i)).put(land[0], 0, land[2], th * 0.3, HALF);
      }
      a.root.visible = !inSpace;
      a.label(!inSpace, 0.6);
    });
    const atDesk = t < 3.5;
    hero.set(atDesk
      ? { armR: t < 1.6 ? [1.2, 0.3, 2.3 - span(t, 0.5, 1.5) * 0.3] : [lerp(1.9, 0.95, press), 0.25, lerp(1.0, 0.45, press)], armL: [0.3, 0.3, 0.4], headX: -0.08, headZ: Math.sin(t * 2) * 0.05, lean: press * 0.15 }
      : (t > 8.6 ? dance(t) : flex(t))).put(...(atDesk ? [-6, 0, 2.05] : [lerp(-4.6, -3.4, span(t, 8.4, 9.2)), 0, 2.8]), atDesk ? 0 : 0.5);
    hero.root.visible = !inSpace; hero.label(!inSpace && t > 1, 0.95);
    rain.draw(!replay && real > 8.4 && (real < 10.3 || real >= 12.4) ? real - 8.4 : -1);
    words(real); S.win.slice(1).forEach((a, i) => { a.set(cheer(t, i)).put(-7.6 - i, 0, 1.5); a.label(t > 8); });
    if (replay) shoot(S, real, [[10.3, [7.5, 0.6, 5], [0, 2, 0], [6, 0.8, 6.5], [0, 4, 0], 58]], 12.4, [[10.3 + (STRIKE - 6.9) / 0.62, 0.35]]);
    else shoot(S, real, [
      [0, [-6, 2.0, 5.6], [-6, 1.95, 2.4], [-6, 2.05, 5], [-6, 1.95, 2.4], 36],
      [1.7, [-3.4, 3.2, 6.6], [-6, 1.95, 2.6], [-4.2, 3.0, 6], [-6, 1.9, 2.6], 40],
      [2.95, [-4.7, 2.5, 5.8], [-6, 1.85, 2.6], [-4.9, 2.4, 5.4], [-6, 1.8, 2.6], 40],
      [3.5, [7, 143, 13], [0, 140, 0], [3, 142, 10], [0, 140.6, 0], 48],
      [5.6, [-6, 141, 9], [0, 137, 0], [-8, 143, 11], [0, 134, -4], 56],
      [6.6, [0, 3.4, 10], [0, 1, 0], [0, 2.6, 9], [0, 1.2, 0], 50],
      [STRIKE + 0.5, [0, 2.4, 13], [0, 2.6, 0], [3, 4, 16], [0, 4, 0], 56],
      [9.3, [-2, 1.2, 7], [-2.6, 2, 2], [-4.4, 1.6, 6], [-3.2, 1.8, 2.4], 46],
      [12.4, [-6.4, 1.6, 8.6], [-1.6, 3, 0], [-5.4, 2.4, 10], [-1.2, 3.2, 0], 56],
    ], 14, [[5.6, 0.25], [STRIKE, 0.7]]);
    return { flash: first(flash(t, STRIKE, '#8ff0ff', 0.3), flash(real, 10.3, '#fff', 0.2)), still: 8.6, label: replay ? '⏪ INSTANT REPLAY' : '' };
  };
}

function truckModel(parent) {
  const g = group(parent), paint = chrome(0xd01028, { roughness: 0.16 }), bright = chrome(0xf0f4ff), rubber = mat(0x14141a, { roughness: 0.6 });
  box(2.5, 0.75, 4.3, paint, 0, 1.85, 0, g); box(2.3, 0.8, 1.7, paint, 0, 2.6, -0.3, g); box(2.36, 0.5, 1.3, chrome(0x1a3050, { roughness: 0.04 }), 0, 2.68, -0.25, g);
  box(2.1, 0.45, 1.3, paint, 0, 2.35, 1.4, g); box(2.6, 0.26, 0.24, bright, 0, 1.6, 2.24, g); box(1.5, 0.45, 0.08, bright, 0, 2.02, 2.18, g);
  for (const x of [-0.85, 0.85]) ball(0.18, glow(0xfff6c0), x, 2.05, 2.18, g);
  for (const s of [-1, 1]) {
    cyl(0.13, 0.13, 1.3, bright, s * 0.95, 3.2, -1.3, g);
    for (let i = 0; i < 6; i++) { const f = mesh(new THREE.ConeGeometry(0.2 - i * 0.016, 1.2 - i * 0.12, 8), glow(i % 2 ? 0xffd23f : 0xff6a1f), s * 1.27, 1.78 + (i % 3) * 0.14, 1.5 - i * 0.5, g); f.rotation.x = -HALF; f.scale.x = 0.15; }
  }
  const wheels = [];
  for (const x of [-1.6, 1.6]) for (const z of [-1.55, 1.55]) {
    const w = group(g, x, 1.0, z), spinner = group(w);
    mesh(new THREE.TorusGeometry(0.68, 0.34, 14, 28), rubber, 0, 0, 0, spinner).rotation.y = HALF;
    cyl(0.44, 0.44, 0.55, bright, 0, 0, 0, spinner, 24).rotation.z = HALF;
    for (let i = 0; i < 4; i++) box(0.6, 0.12, 0.8, paint, 0, 0, 0, spinner).rotation.x = i * Math.PI / 4;
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; box(0.7, 0.14, 0.24, rubber, 0, Math.cos(a) * 1.0, Math.sin(a) * 1.0, spinner).rotation.x = a; }
    wheels.push(spinner);
  }
  g.roll = (d) => wheels.forEach((w) => { w.rotation.x = d; });
  return g;
}

function monsterTruck(S) {
  set.neonCanyon(S);
  const hero = S.win[0]; crown(hero);
  const truck = truckModel(S.scene);
  const dust = S.burst({ count: 80, at: [0, 0.2, 0], speed: 4, up: 3, gravity: 5, shape: 'rock', size: 0.18, colors: [0x8a5a7a, 0x5a3a5a], loop: 0.7 });
  const sparks = [S.burst({ count: 90, at: [0, 0.6, 0], speed: 8, up: 6, shape: 'spark', size: 0.15, colors: [0xffd23f, 0xff6a1f, 0xffffff] }), S.burst({ count: 90, at: [0, 0.6, 0], speed: 6, up: 7, shape: 'spark', size: 0.15, colors: [0x2fffe0, 0xff2fb9], seed: 12 })];
  const coins = S.burst({ count: 170, at: [0, 3.5, 0], speed: 5, up: 7, gravity: 7, size: 0.2, loop: 2 });
  const rain = S.burst({ count: 80, at: [0, 9, 0], speed: 0.5, up: 0, gravity: 3.5, area: 11, size: 0.2, loop: 2.4, seed: 6 });
  const words = fx(shout(S, 'VROOOM', 'fire', 0.3, 2.4, { y: 0.34, height: 0.15 }), shout(S, 'CRUNCH!', 'chrome', 3.55, 4.8, { y: 0.3, height: 0.2 }), shout(S, 'BEEP BEEP BEEP', 'gold', 5.9, 7.2, { y: 0.34, height: 0.11 }), shout(S, 'AND AGAIN!', 'pink', 7.6, 9.4, { y: 0.32, height: 0.15 }),
    shout(S, 'DOMINATED!', 'fire', 10.2, 13.5, { y: 0.32, height: 0.18 }), shout(S, S.pot, 'gold', 10.6, 13.5, { y: -0.29, height: 0.13 }));
  const zAt = (t) => { // -14 start, drive through, stop, back over, then out for donuts
    if (t < 2.4) return -10 + Math.sin(t * 40) * 0.03 * span(t, 0.8, 2.4);
    if (t < 4.6) return lerp(-10, 9, easeIn(span(t, 2.4, 4.6)) * 0.5 + span(t, 2.4, 4.6) * 0.5);
    if (t < 6.2) return 9;
    if (t < 9.6) return lerp(9, -7, smooth(span(t, 6.2, 9.6)));
    return -7;
  };
  return (t) => {
    const z = zAt(t);
    let x = 0, zz = z, yaw = 0;
    if (t >= 9.6) { const k = span(t, 9.6, 10.6), a = (t - 9.6) * 3.4; x = Math.sin(a) * 2.8 * k; zz = lerp(-7, -0.5 + Math.cos(a) * 2.8, smooth(k)); yaw = a + HALF; }
    const over = S.lose.some((_, i) => Math.abs(zz - (i % 2) * 0.5) < 2.2 && t > 2.4 && t < 9.6);
    truck.position.set(x, (over ? Math.abs(Math.sin(zz * 2.6)) * 0.55 : 0) + Math.sin(t * 30) * 0.02, zz);
    truck.rotation.set(t >= 2.4 && t < 3 ? -0.13 * Math.sin(span(t, 2.4, 3) * Math.PI) : over ? Math.sin(zz * 2) * 0.07 : 0, yaw, t >= 9.6 ? -0.1 : 0);
    truck.roll(t >= 9.6 ? t * 14 : zz * 1.2);
    // the winner stands up through the roof
    hero.root.scale.setScalar(0.92);
    const out = new THREE.Vector3(0, 1.95, -0.35).applyEuler(truck.rotation).add(truck.position);
    hero.set(t < 2.4 ? { armL: [1.3, 0.25, 0.9], armR: [1.3, 0.25, 0.9], headX: 0.1 } : { armL: [0, 2.5 + Math.sin(t * 11) * 0.4, 0.5], armR: [1.3, 0.25, 0.9], headZ: Math.sin(t * 7) * 0.18 }).put(out.x, out.y, out.z, yaw);
    hero.label(true, 1.0);
    S.lose.forEach((a, i) => {
      const [lx] = row(S, i, 0, 1.15), lz = (i % 2) * 0.5;
      const first1 = t >= 3.35 + i * 0.02, second = t >= 7.6;
      a.root.scale.set(first1 ? (second ? 1.65 : 1.4) : 1, first1 ? (second ? 1.2 : 1.1) : 1, first1 ? (second ? 0.14 : 0.24) : 1);
      const revive = t > 5.2 && t < 7.4; // peels themself up just in time to see it coming back
      if (revive) a.root.scale.set(1, 1, lerp(0.24, 1, back(span(t, 5.2, 5.9))));
      a.set(!first1 || revive ? panic(t * 0.9, i) : splat(0, i)).put(lx, 0, lz, first1 && !revive ? 0 : Math.PI, first1 && !revive ? HALF : 0);
      a.label(true, first1 && !revive ? 0.6 : 0.82);
    });
    dust.position.set(x, 0, zz - 2); dust.draw((t > 0.8 && t < 4.6) || (t > 6.2) ? t : -1);
    sparks[0].draw(t - 3.4); sparks[1].draw(t - 7.6);
    coins.position.set(x, 0, zz); coins.draw(t > 10 ? t - 10 : -1); rain.draw(t > 10.4 ? t - 10.4 : -1);
    words(t); posse(S, t, -3.5);
    const slow = t >= 6.9 && t < 9.4;
    shoot(S, t, [
      [0, [2.6, 0.5, -4.6], [0, 2.2, -10], [3.4, 0.9, -3.8], [0, 2.3, -10], 46],
      [1.2, [0.6, 3.9, -5.6], [0, 3.4, -10], [-0.8, 3.6, -6], [0, 3.3, -10], 44],
      [2.4, [6.5, 0.7, 5], [0, 1.6, -5], [7.5, 1.2, 4], [0, 1.6, 2], 54],
      [4.7, [-3, 3.6, 13], [0, 1.6, 6], [-4.5, 3, 11], [0, 1.2, 2], 50],
      [6.9, [8, 0.55, 1.2], [0, 1.3, 1.6], [7.4, 0.8, -1], [0, 1.1, -0.8], 50],
      [9.4, [0, 7, 11], [0, 1.4, -1], [0, 5, 10], [0, 1.6, -0.5], 54],
      [11.4, [x - 5.6, 1.5, zz + 6.4], [x, 2.3, zz], [x - 5.6, 1.5, zz + 6.4], [x, 2.3, zz], 52],
    ], 13.5, [[3.4, 0.5], [7.6, 0.4]]);
    return { flash: first(flash(t, 3.4, '#ffd9a0', 0.25), flash(t, 7.6, '#d0fff8', 0.25)), still: 11.4, label: slow ? '🐌 SLOW-MO' : '' };
  };
}

function godMode(S) {
  const env = set.cathedral(S);
  const hero = S.win[0];
  const halo = mesh(new THREE.TorusGeometry(0.55, 0.07, 10, 40), glow(0xffe36b), 0, 0, 0, S.scene);
  const aura = S.sprite(0xffc22f, 6), rays = group(S.scene);
  for (let i = 0; i < 14; i++) { const r = mesh(new THREE.PlaneGeometry(0.16 + (i % 3) * 0.12, 7), glow(0xffd23f, { transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, 0, 0, rays); r.geometry.translate(0, 3.5, 0); r.rotation.z = i / 14 * TAU; r.castShadow = false; }
  const hole = group(S.scene, 0, 0.07, 1.2);
  const swirl = canvasTex(512, 512, (g) => { g.translate(256, 256); const q = rng(13); for (let i = 0; i < 520; i++) { const r = 60 + q() * 190, a = q() * TAU; g.strokeStyle = [`#b86aff`, '#ff5ac8', '#5ad8ff', '#ffffff'][i % 4]; g.globalAlpha = 0.25 + 0.6 * (1 - r / 260); g.lineWidth = 2 + q() * 5; g.beginPath(); for (let k = 0; k < 14; k++) g.lineTo(Math.cos(a + k * 0.09) * (r - k * 3), Math.sin(a + k * 0.09) * (r - k * 3)); g.stroke(); } });
  const disc = mesh(new THREE.CircleGeometry(3.6, 64), new THREE.MeshBasicMaterial({ map: swirl, transparent: true, depthWrite: false, toneMapped: false }), 0, 0, 0, hole); disc.rotation.x = -HALF; disc.castShadow = false;
  const pit = mesh(new THREE.CircleGeometry(1.15, 48), glow(0x000000), 0, 0.02, 0, hole); pit.rotation.x = -HALF;
  const rim = mesh(new THREE.TorusGeometry(1.17, 0.07, 10, 64), glow(0xd08aff), 0, 0.04, 0, hole); rim.rotation.x = -HALF;
  const vortex = Array.from({ length: 46 }, (_, i) => S.sprite([0xb86aff, 0xff5ac8, 0x5ad8ff][i % 3], 0.22, hole));
  const cine = [word('ABSOLUTE', 'chrome'), word('CINEMA', 'gold')];
  cine.forEach((w) => { S.camera.add(w); w.visible = false; });
  const rain = S.burst({ count: 120, at: [0, 10, 0], speed: 0.6, up: 0, gravity: 3, area: 12, size: 0.18, loop: 2.6 });
  const boom = S.boom([0, 0.4, 1.2], 3.2, [0xd08aff, 0x8a3aff, 0x2a7aff]), wave = S.shockwave(0x8a5aff, 6);
  const words = fx(shout(S, 'GOD MODE', 'gold', 2.4, 5.0, { y: 0.34, height: 0.17 }), shout(S, 'THE VOID CALLS', 'pink', 5.4, 8.0, { y: 0.36, height: 0.1 }), shout(S, S.pot, 'gold', 11.0, 13.5, { y: -0.29, height: 0.14 }));
  const OPEN = 5.0, GONE = 10.0;
  return (t) => {
    env(t);
    const rise = smooth(span(t, 2, 6)), y = rise * 3.1 + (rise > 0 ? Math.sin(t * 2.2) * 0.12 : 0);
    const tp = smooth(span(t, 1.6, 2.3));
    hero.set({ armL: [0, lerp(0.15, HALF, tp), lerp(0.2, 0, tp)], armR: [0, lerp(0.15, HALF, tp), lerp(0.2, 0, tp)], legL: [0, 0.02, 0], legR: [0, 0.02, 0], headX: t < 1.6 ? 0.25 : -0.05 }).put(0, y, -2.2, 0);
    hero.label(true, 1.15);
    halo.position.set(0, y + 2.85, -2.2); halo.rotation.set(HALF + Math.sin(t * 2) * 0.1, 0, t); halo.visible = t > 2.2;
    aura.position.set(0, y + 1.5, -2.8); aura.material.opacity = span(t, 1.4, 3) * 0.75; aura.scale.setScalar(5 + Math.sin(t * 6) * 0.3);
    rays.position.set(0, y + 1.5, -3); rays.rotation.z = t * 0.35; rays.visible = t > 2.4; rays.scale.setScalar(easeOut(span(t, 2.4, 3.4)));
    const open = back(span(t, OPEN, OPEN + 1)) * (1 - easeIn(span(t, GONE, GONE + 0.5)));
    hole.visible = open > 0.01; hole.scale.setScalar(Math.max(0.01, open)); disc.rotation.z = t * 2.6;
    vortex.forEach((s, i) => { const k = ((t * 0.55 + i / 46) % 1), a = i * 2.4 + k * 9, r = 3.5 * (1 - k) + 0.3; s.position.set(Math.cos(a) * r, 0.2 + (1 - k) * 0.8, Math.sin(a) * r); });
    S.lose.forEach((a, i) => {
      const from = row(S, i, 1.2 + (i % 2) * 0.5, 1.35);
      const k = easeIn(span(t, 6.0 + i * 0.3, 8.9 + i * 0.2));
      const spiral = Math.atan2(from[2] - 1.2, from[0]) + k * 9, r = Math.hypot(from[0], from[2] - 1.2) * (1 - k);
      const thin = 1 - k * 0.8;
      a.root.scale.set(thin, 1 + Math.sin(k * Math.PI) * 1.5 - k * 0.8, thin);
      a.set(t < OPEN ? { ...stand(t, i), headX: -0.4 * span(t, 2.5, 3.5) } : flail(t * 1.2, i));
      a.put(k > 0 ? Math.cos(spiral) * r : from[0], k > 0 ? Math.sin(k * Math.PI) * 0.6 - easeIn(span(k, 0.6, 1)) * 2.4 : 0, k > 0 ? 1.2 + Math.sin(spiral) * r : from[2], k > 0 ? k * 14 : lerp(Math.PI, 0, span(t, 4.4, 5)), 0, k * 1.2);
      a.root.visible = k < 0.99;
      a.label(k < 0.7, 0.82);
    });
    boom.draw(t - (GONE + 0.45), 1.6); wave.position.z = 1.2; wave.draw(span(t, GONE + 0.45, GONE + 1.8));
    rain.draw(t > 10.4 ? t - 10.4 : -1);
    // the words circle in on the lens, one after the other
    cine.forEach((w, i) => {
      const k = span(t, 8.9 + i * 0.35, 10 + i * 0.35), a = (1 - easeOut(k)) * (i ? -3.6 : 3.6);
      S.banner(w, k, { y: 0.37 - i * 0.135, height: 0.14, x: Math.sin(a) * 0.55, spin: a + Math.sin(t * 1.8 + i) * 0.2 });
    });
    words(t); posse(S, t, -4.5);
    shoot(S, t, [
      [0, [0, 0.6, 0.5], [0, 1.95, -2.2], [0.5, 0.8, 0.2], [0, 2, -2.2], 50],
      [1.9, [0, 1.2, 8.6], [0, 2, -1], [0, 0.5, 6.4], [0, 3.8, -2], 54],
      [4.6, [-5, 5.4, 7], [0, 1.6, 0], [-3.6, 6, 6], [0, 0.8, 0.8], 52],
      [6.6, [4.6, 2.4, 6.4], [0, 0.8, 1], [1.4, 4.8, 6.2], [0, 0.4, 1.2], 52],
      [8.8, [2.8, 1, 6], [0, 3.2, -1], [-2.6, 1.8, 5.4], [0, 3.9, -2], 54],
      [11.2, [-2.6, 1.8, 5.4], [0, 4.1, -2.2], [0, 2.6, 5.8], [0, 4.2, -2.2], 52],
    ], 13.5, [[OPEN, 0.3], [GONE + 0.45, 0.5]]);
    return { flash: first(flash(t, 2.2, '#fff0b0', 0.35), flash(t, GONE + 0.45, '#a060ff', 0.25)), still: 9.6 };
  };
}

/** id → build(S) → frame(t). Sound cues live in cues.js so the table page need not load three.js to play them. */
export const SHOWS = {
  'spartan-teabag': spartanTeabag,
  'chair-drop': chairDrop,
  'pack-watch': packWatch,
  'sun-catapult': sunCatapult,
  'gavel-smash': gavelSmash,
  'ufo-abduct': ufoAbduct,
  'legendary-teabag': legendaryTeabag,
  'orbital-laser': orbitalStrike,
  'monster-truck': monsterTruck,
  'tpose-ascension': godMode,
};
