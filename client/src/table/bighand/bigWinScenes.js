// Six new big-pot FOLD shows. CURB STOMP, THE WALL GIANT, HAUNTED HOTEL, DINNER GUEST, and SHOULD'VE FOLDED
// join the fold rotation (FOLD_SCENES in server/bigHand.js); POWER LEVEL overrides the rotation when a fold win's contested pot is over $9,000.
// Showdown scenes live in scenes3d.js and are not touched here. Each build(S) sets the stage once and returns
// frame(t), a pure function of the clock. Every character and prop here is drawn from primitives: original designs.
import * as THREE from 'three';
import { span, lerp, smooth, easeIn, easeOut, back, clamp, rng, mat, chrome, glow, mesh, box, ball, cyl, group, word, tag, canvasTex } from './engine3d.js';
import { actor, stand, flail, flex, cheer, panic, dance } from './actors.js';

const TAU = Math.PI * 2, HALF = Math.PI / 2;
const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

function shoot(S, t, shots, end, hits = []) {
  let i = 0;
  while (i + 1 < shots.length && t >= shots[i + 1][0]) i++;
  const [a, p0, l0, p1 = p0, l1 = l0, fov = 46, roll = 0] = shots[i];
  const k = smooth(span(t, a, i + 1 < shots.length ? shots[i + 1][0] : end));
  const pos = mix(p0, p1, k), look = mix(l0, l1, k);
  let r = roll;
  for (const [at, power] of hits) {
    const d = t - at;
    if (S.still || d < 0 || d > 0.6) continue;
    const s = power * (1 - d / 0.6) ** 2;
    pos[0] += Math.sin(d * 97) * s; pos[1] += Math.sin(d * 83 + 2) * s;
    r += Math.sin(d * 71) * s * 0.25;
  }
  S.cam(pos, look, fov, r);
}
const flash = (t, at, color = '#ffffff', len = 0.35) => (t >= at && t < at + len ? [color, 0.85 * (1 - (t - at) / len)] : null);
const fx = (...list) => (t) => list.forEach((f) => f(t));

function shout(S, text, palette, t0, t1, o = {}) {
  const w = word(text, palette);
  S.camera.add(w); w.visible = false;
  return (t) => {
    if (t < t0 || t >= t1) { w.visible = false; return; }
    const out = 1 - span(t, t1 - 0.18, t1);
    S.banner(w, span(t, t0, t0 + 0.28) * out, { ...o, spin: Math.sin((t - t0) * 2.4) * 0.22 + (1 - easeOut(span(t, t0, t0 + 0.35))) * 2.5, tilt: (o.tilt || 0) + Math.sin((t - t0) * 7) * 0.015 });
  };
}

/** A flat five-point star shape, for cartoon stars and impact bursts. */
function starGeo(outer, inner, depth = 0.06) {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer, a = (i / 10) * TAU + HALF;
    if (i) sh.lineTo(Math.cos(a) * r, Math.sin(a) * r); else sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  sh.closePath();
  return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
}

/* ====================================================================================================== */
/* CURB STOMP: a grainy black-and-white night on a suburban street. Slow-motion crime-drama mood, then a      */
/* cartoon BONK. Original staging; the players' own avatars. No blood, no injury detail.                     */
/* ====================================================================================================== */

function nightStreet(S) {
  S.sky(['#06060a', '#101018', '#1e1e28', '#343440', '#50505c'], { stars: 140, clouds: 6 });
  S.lights({ sky: 0xdce4f4, ground: 0x262832, hemi: 1.05, key: 0xffffff, keyI: 2.0, rim: 0xeaf2ff, rimI: 2.8, from: [-4, 11, 6] });
  // glossy rain-slick asphalt with specular reflections
  S.ground((g, w, h) => {
    const R = rng(21); g.fillStyle = '#2c2c32'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2400; i++) { const v = 36 + Math.floor(R() * 48); g.fillStyle = 'rgb(' + v + ',' + v + ',' + (v + 4) + ')'; g.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 2); }
    // wet sheen streaks
    g.fillStyle = 'rgba(255,255,255,0.08)';
    for (let i = 0; i < 18; i++) g.fillRect(R() * w, R() * h, 24 + R() * 50, 2 + R() * 3);
  }, { repeat: 14, roughness: 0.16, metalness: 0.42 });
  const walk = box(90, 0.24, 7, mat(0x9c9ca4, { roughness: 0.42, metalness: 0.1 }), 0, 0.12, -4.6, S.scene);
  const curb = box(90, 0.28, 0.32, mat(0xd8d8e0, { roughness: 0.35, metalness: 0.12 }), 0, 0.14, -1.0, S.scene);
  box(90, 0.015, 0.55, mat(0x16161c, { roughness: 0.12, metalness: 0.6 }), 0, 0.008, -0.7, S.scene);
  for (let i = -8; i <= 8; i++) box(1.5, 0.012, 0.18, mat(0xe6e6ea, { roughness: 0.4 }), i * 3.2, 0.007, 3.2, S.scene);
  // suburban ranch houses with crisp glowing windows
  const R = rng(4);
  for (let i = -4; i <= 4; i++) {
    const x = i * 7.4 + (i % 2) * 0.5, w = 5.4, hgt = 2.7 + (Math.abs(i) % 2) * 0.35;
    box(w, hgt, 4, mat(0x62626c, { roughness: 0.55 }), x, hgt / 2, -10.2, S.scene);
    const roof = mesh(new THREE.CylinderGeometry(0.01, 3.5, 1.5, 4), mat(0x282830, { roughness: 0.6 }), x, hgt + 0.72, -10.2, S.scene);
    roof.rotation.y = Math.PI / 4; roof.scale.z = 0.75; roof.scale.x = w / 4.6;
    box(0.95, 1.75, 0.08, mat(0x1a1a20), x - 1.6, 0.88, -8.18, S.scene);
    for (const dx of [0.2, 1.7]) {
      const lit = R() < 0.65;
      box(1.05, 0.92, 0.06, lit ? glow(0xf2f2ec) : mat(0x1a1a20), x + dx, 1.62, -8.18, S.scene);
      box(0.06, 0.92, 0.07, mat(0x2a2a30), x + dx, 1.62, -8.16, S.scene); box(1.05, 0.06, 0.07, mat(0x2a2a30), x + dx, 1.62, -8.16, S.scene);
    }
    box(w + 1.2, 0.04, 1.6, mat(0x46464e, { roughness: 0.7 }), x, 0.25, -7.4, S.scene);
    if (i % 2 === 0) { cyl(0.04, 0.04, 0.9, chrome(0x888894), x + 2.6, 0.68, -7.0, S.scene); box(0.42, 0.26, 0.24, chrome(0xa8a8b2), x + 2.6, 1.2, -7.0, S.scene); }
  }
  for (const x of [-11, -3.5, 5, 12]) ball(0.75, mat(0x3a3a42, { roughness: 0.6 }), x, 0.72, -7.8, S.scene).scale.set(1.6, 0.8, 0.8);
  // dramatic hero streetlight + secondary background lamp for depth
  const poleM = chrome(0x60606c, { roughness: 0.35 });
  const addLamp = (lx, lz, heroLamp) => {
    const lamp = group(S.scene, lx, 0, lz);
    cyl(0.09, 0.14, 7.2, poleM, 0, 3.6, 0, lamp, 12);
    const arm = cyl(0.06, 0.06, 1.8, poleM, -0.8, 7.1, 0.3, lamp, 8); arm.rotation.z = HALF; arm.rotation.y = 0.3;
    box(0.74, 0.18, 0.38, poleM, -1.65, 7.02, 0.55, lamp);
    box(0.58, 0.05, 0.28, glow(0xffffff), -1.65, 6.92, 0.55, lamp);
    const flare = S.flare(0xffffff, heroLamp ? 2.8 : 1.8, lamp); flare.position.set(-1.65, 6.9, 0.55);
    const cone = S.beam(0xffffff, 0.28, heroLamp ? 3.8 : 2.8, 6.8, heroLamp ? 0.18 : 0.1, lamp); cone.position.set(-1.65, 6.9, 0.55);
    if (heroLamp) {
      const spot = new THREE.SpotLight(0xffffff, 190, 22, 0.65, 0.55, 1.4);
      spot.position.set(-1.65, 6.9, 0.55); spot.target.position.set(-1.3, 0, 0.4); lamp.add(spot); lamp.add(spot.target);
      const pool = mesh(new THREE.CircleGeometry(4.2, 40), new THREE.MeshBasicMaterial({ map: S.sparkTex, color: 0xffffff, transparent: true, opacity: 0.52, depthWrite: false }), -1.3, 0.015, 0.4, lamp);
      pool.rotation.x = -HALF; pool.scale.y = 0.82;
    }
  };
  addLamp(2.8, -1.9, true);
  addLamp(-9.5, -1.9, false);
  // parked glossy chrome-trimmed sedan
  const car = group(S.scene, -6.4, 0, -0.1);
  const body = mat(0x787882, { roughness: 0.2, metalness: 0.55 });
  box(4.2, 0.64, 1.82, body, 0, 0.64, 0, car);
  box(2.3, 0.6, 1.64, mat(0x202028, { roughness: 0.12, metalness: 0.5 }), -0.2, 1.22, 0, car);
  box(0.12, 0.22, 1.86, chrome(0xd8d8e2), 2.12, 0.48, 0, car);
  for (const dz of [-0.55, 0.55]) { box(0.08, 0.2, 0.3, glow(0xffffff), 2.14, 0.68, dz, car); S.flare(0xffffff, 0.9, car).position.set(2.2, 0.68, dz); }
  for (const [x, z] of [[-1.35, 0.92], [1.35, 0.92], [-1.35, -0.92], [1.35, -0.92]]) { const wh = cyl(0.35, 0.35, 0.24, mat(0x101014), x, 0.35, z, car, 18); wh.rotation.x = HALF; }
  cyl(0.36, 0.32, 0.95, chrome(0x686874), 5.6, 0.7, -2.2, S.scene, 14);
  S.scene.fog = new THREE.Fog(0x121218, 18, 62);
  return { walk, curb };
}

/** Cartoon bird: two flapping wings and a body, circling. */
function bird(parent) {
  const g = group(parent), m = mat(0xe8e8f0, { roughness: 0.25, metalness: 0.15 });
  ball(0.1, m, 0, 0, 0, g).scale.set(1.6, 0.8, 0.8);
  const wings = [-1, 1].map((s) => { const w = group(g); box(0.28, 0.03, 0.11, m, s * 0.17, 0, 0, w); return { w, s }; });
  g.flap = (t) => wings.forEach(({ w }) => { w.rotation.z = Math.sin(t * 22) * 0.85; });
  return g;
}

function curbStomp(S) {
  nightStreet(S);
  const hero = S.win[0], loser = S.lose[0];
  // high-contrast monochrome bowling wardrobe so faces & silhouettes pop under the streetlamp
  hero.top.color.set(0xf0f0f6); hero.low.color.set(0x1a1a22);
  // glossy noir shades on the winner (bowling-alley prop signature)
  const shades = group(hero.head, 0, 0.04, 0.39);
  box(0.22, 0.11, 0.05, mat(0x0c0c10, { roughness: 0.1, metalness: 0.6 }), -0.14, 0, 0, shades);
  box(0.22, 0.11, 0.05, mat(0x0c0c10, { roughness: 0.1, metalness: 0.6 }), 0.14, 0, 0, shades);
  box(0.12, 0.04, 0.04, chrome(0xffffff), 0, 0.02, 0, shades);
  loser.top.color.set(0xa4a4b0); loser.low.color.set(0x282830);
  S.lose.slice(1).forEach((a, i) => { a.top.color.set(i % 2 ? 0xc8c8d2 : 0x72727c); a.low.color.set(0x202028); });
  S.win.slice(1).forEach((a) => { a.top.color.set(0xdcdce4); a.low.color.set(0x1e1e26); });

  const CX = -0.35;
  // floating bowling-style comic callout popups
  const pop1 = tag('FLATLINED!', { bg: '#ffffff', fg: '#0d0d12', edge: '#0d0d12', height: 0.3 });
  const pop2 = tag('+100 RESPECT', { bg: '#111118', fg: '#ffffff', edge: '#ffffff', height: 0.28 });
  S.scene.add(pop1, pop2);
  pop1.visible = pop2.visible = false;

  const stars = group(S.scene);
  const starM = glow(0xffffff);
  const starList = Array.from({ length: 6 }, (_, i) => { const s = mesh(starGeo(0.22, 0.095, 0.08), starM, 0, 0, 0, stars); s.userData.i = i; return s; });
  const birds = Array.from({ length: 3 }, () => bird(S.scene));
  const chips = S.burst({ count: 75, at: [CX, 0.25, 0.1], speed: 5.2, up: 6.4, gravity: 11, size: 0.14, shape: 'chip', colors: [0xffffff, 0xc8c8d0, 0x808088], life: 2.2, seed: 9 });
  const sparks = S.burst({ count: 48, at: [CX, 0.2, 0.1], speed: 6.8, up: 4.5, gravity: 7, size: 0.11, shape: 'spark', colors: [0xffffff, 0xd8d8e4], life: 0.9, seed: 14 });
  const dust = S.burst({ count: 32, at: [CX, 0.18, 0.1], speed: 3.4, up: 1.8, gravity: 2.6, size: 0.1, shape: 'rock', colors: [0xdcdce2, 0xa8a8b2, 0xffffff], life: 1.0, seed: 29 });
  const ring = S.shockwave(0xffffff, 4.4);
  ring.position.set(CX, 0.04, 0.05);
  const words = fx(
    shout(S, 'NOWHERE TO FOLD', 'chrome', 0.3, 2.0, { y: 0.36, height: 0.13 }),
    shout(S, 'CURBSIDE SERVICE', 'chrome', 2.4, 4.1, { y: 0.36, height: 0.13 }),
    shout(S, 'BONK!', 'gold', 5.02, 6.4, { y: 0.36, height: 0.25, tilt: -0.11 }),
    shout(S, 'CURB STOMP', 'chrome', 6.8, 8.5, { y: 0.35, height: 0.17 }),
  );
  const TRIP = 1.5, LAND = 2.8, STEP = 3.1, RAISE = 4.1, BONK = 5.0, PEEL = 6.5;
  return (t) => {
    if (t < TRIP) {
      const k = span(t, 0, TRIP);
      loser.set({ ...stand(t), lean: -0.14, armL: [0.6, 0.9, 0.7], armR: [-0.6, 0.9, 0.7], headY: Math.sin(t * 5) * 0.45 }).put(lerp(1.0, CX + 0.15, k), 0, lerp(1.1, -0.15, k), Math.PI);
      loser.root.scale.set(1, 1, 1);
    } else if (t < LAND) {
      const k = smooth(span(t, TRIP, LAND));
      loser.set({ ...flail(t * 0.4), lean: 0.2 }).put(CX, Math.sin(k * Math.PI) * 0.35, lerp(-0.15, -0.4, k), Math.PI, k * HALF * 0.98);
      loser.root.scale.set(1, 1, 1);
    } else if (t < BONK) {
      loser.set({ armL: [0, 1.6, 0.1], armR: [0, 1.6, 0.1] }).put(CX, 0.05, -0.4, Math.PI, HALF * 0.98);
      loser.root.scale.set(1, 1, 1);
    } else if (t < PEEL) {
      // glossy 3D bowling-style flattened pancake: splayed face-up right under the streetlamp!
      const flat = easeOut(span(t, BONK, BONK + 0.16));
      const wob = Math.sin((t - BONK) * 24) * 0.08 * (1 - span(t, BONK, PEEL));
      loser.set({ armL: [0, 1.5, 0.05], armR: [0, 1.5, 0.05], legL: [0, 0.45, 0], legR: [0, 0.45, 0], headX: 0 }).put(CX, 0.1, 0.2, 0, -HALF * 0.96);
      loser.root.scale.set(lerp(1, 1.68, flat) * (1 + wob), lerp(1, 0.14, flat), lerp(1, 1.48, flat) * (1 - wob));
    } else {
      const up = smooth(span(t, PEEL, PEEL + 0.9));
      if (up < 1) {
        loser.set({ armL: [0, 1.5 * (1 - up), 0.2], armR: [0, 1.5 * (1 - up), 0.2] }).put(CX, lerp(0.1, 0, up), lerp(0.2, -0.15, up), 0.2 * up, -HALF * 0.96 * (1 - up));
        loser.root.scale.set(lerp(1.68, 1, up), lerp(0.14, 1, up), lerp(1.48, 1, up));
      } else {
        const d = t - (PEEL + 0.9);
        loser.set({ ...stand(t), crouch: 0.24, lean: 0.12, armL: [0.2, 0.3, 1.9], armR: [-0.2, 0.3, 1.9], headZ: Math.sin(d * 6) * 0.38, headX: 0.12 }).put(CX, 0, -0.15, 0.25);
        loser.root.scale.set(1, 1, 1);
      }
    }
    loser.label(true, t >= BONK && t < PEEL ? 0.85 : 0.9);

    // winner: confident stride, huge wind-up stomp, flexing victory
    let hx = 3.6, hz = 0.8;
    if (t < STEP) {
      hero.set(stand(t)).put(hx, 0, hz, -1.1);
    } else if (t < RAISE) {
      const k = smooth(span(t, STEP, RAISE));
      const s = Math.sin(t * 6);
      hero.set({ lean: 0.1, armL: [s * 0.45, 0.2, 0.25], armR: [-s * 0.45, 0.2, 0.25], legL: [s * 0.55, 0.05, Math.max(0, -s) * 0.55], legR: [-s * 0.55, 0.05, Math.max(0, s) * 0.55] }).put(lerp(hx, CX + 0.95, k), 0, lerp(hz, 0.05, k), lerp(-1.1, -HALF, k));
    } else if (t < BONK) {
      const k = smooth(span(t, RAISE, BONK));
      hero.set({ lean: -0.18 * k, crouch: 0.08, armL: [0.4, 1.5 * k, 0.4], armR: [-0.4, 1.5 * k, 0.4], legR: [-0.2, 0.1, 0], legL: [-2.1 * k, 0.2, 1.8 * k], headX: 0.28 }).put(CX + 0.95, 0, 0.05, -HALF);
    } else if (t < BONK + 0.45) {
      const k = span(t, BONK, BONK + 0.45);
      hero.set({ lean: 0.3, armL: [0.7, 1.0, 0.3], armR: [-0.5, 1.0, 0.3], legL: [-2.1 + 1.5 * easeIn(k), 0.2, 1.8 - 1.6 * k], legR: [0, 0.1, 0.25], headX: 0.32 }).put(CX + 0.95, 0, 0.05, -HALF);
    } else {
      const k = span(t, BONK + 0.45, 6.4);
      hero.set(t < 6.8 ? flex(t) : dance(t)).put(lerp(CX + 0.95, CX + 1.45, k), 0, lerp(0.05, 0.55, k), lerp(-HALF, -0.35, k));
    }
    hero.label(true, 0.95);

    S.lose.slice(1).forEach((a, i) => {
      a.set(t > BONK ? { ...panic(t * 0.7, i), armL: [0.2, 2.4, 2.4], armR: [0.2, 2.4, 2.4] } : { ...stand(t, i), armL: [0.1, 0.4, 0.4] }).put(-2.8 - i * 1.15, 0.24, -1.85 - (i % 2) * 0.35, 0.38);
      a.label(true, 0.85);
    });
    S.win.slice(1).forEach((a, i) => { a.set(t > BONK + 0.3 ? cheer(t, i) : stand(t, i)).put(-4.4 - i * 1.1, 0, 1.8, 0.6); a.label(true, 0.9); });

    // impact effects: poker chips, sparks, dust, shockwave, comic callouts, dizzy stars & birds
    chips.draw(t >= BONK ? t - BONK : -1);
    sparks.draw(t >= BONK ? t - BONK : -1);
    dust.draw(t >= BONK ? t - BONK : -1);
    ring.draw(span(t, BONK, BONK + 0.75));
    const pk1 = span(t, BONK + 0.1, BONK + 1.3);
    pop1.visible = pk1 > 0 && pk1 < 1;
    if (pop1.visible) pop1.position.set(CX - 0.55, 1.15 + easeOut(pk1) * 0.9, 0.5);
    const pk2 = span(t, BONK + 0.35, BONK + 1.6);
    pop2.visible = pk2 > 0 && pk2 < 1;
    if (pop2.visible) pop2.position.set(CX + 0.65, 1.85 + easeOut(pk2) * 0.8, 0.4);

    const dizzy = t >= BONK + 0.08 && t < PEEL + 1.0;
    stars.visible = dizzy;
    if (dizzy) {
      const headY = t < PEEL ? 0.55 : lerp(0.55, 2.25, span(t, PEEL, PEEL + 1.0));
      const headZ = t < PEEL ? 0.75 : -0.15;
      starList.forEach((s, i) => {
        const a = t * 3.6 + (i / starList.length) * TAU;
        s.position.set(CX + Math.cos(a) * 0.72, headY + 0.25 + Math.sin(a * 2) * 0.08, headZ + Math.sin(a) * 0.48);
        s.rotation.set(0, -a, t * 5 + i);
        const pop = back(span(t, BONK + 0.08, BONK + 0.35));
        s.scale.setScalar(pop * (1 - span(t, PEEL + 0.6, PEEL + 1.0)));
      });
    }
    birds.forEach((b, i) => {
      const on = t >= BONK + 0.25 && t < PEEL + 0.9;
      b.visible = on;
      if (!on) return;
      const a = t * 2.8 + (i / 3) * TAU;
      const hy = t < PEEL ? 1.05 : lerp(1.05, 2.65, span(t, PEEL, PEEL + 1.0));
      b.position.set(CX + Math.cos(a) * 1.05, hy + Math.sin(t * 3 + i) * 0.12, (t < PEEL ? 0.75 : -0.15) + Math.sin(a) * 0.65);
      b.rotation.y = -a; b.flap(t + i);
    });
    words(t);
    shoot(S, t, [
      [0, [4.2, 2.0, 6.2], [0.2, 1.35, -0.6], [3.2, 1.75, 5.4], [0.0, 1.25, -0.5], 45],
      [TRIP, [2.2, 0.85, 4.0], [CX, 0.9, -0.2], [1.6, 0.7, 3.6], [CX, 0.55, -0.3], 43, 0.05],
      [STEP, [-2.8, 1.35, 4.8], [0.3, 1.25, -0.2], [-2.0, 1.15, 4.2], [0.2, 1.1, -0.2], 44],
      [RAISE, [1.6, 0.65, 3.2], [CX + 0.3, 1.15, -0.1], [1.2, 0.58, 2.9], [CX + 0.3, 1.0, -0.1], 42, -0.04],
      [BONK + 0.25, [-0.5, 4.2, 3.8], [CX + 0.1, 0.45, 0.2], [-0.2, 4.6, 4.1], [CX + 0.1, 0.45, 0.2], 46],
      [PEEL + 0.5, [1.9, 1.65, 4.6], [CX + 0.45, 1.3, 0.0], [1.1, 1.85, 5.2], [CX + 0.45, 1.3, 0.0], 45],
    ], 8.5, [[BONK, 0.45]]);
    return { flash: flash(t, BONK, '#ffffff', 0.28), still: 5.5, label: '' };
  };
}

/* ====================================================================================================== */
/* THE WALL GIANT: anime-war drama. A huge stone city wall, panicking townsfolk, the winner zipping about on  */
/* grappling cables, a goofy giant face rising over the wall, the title card, and the giant snatches the pot. */
/* The giant is our own design: a round, rosy, moustachioed showman in a tall cowboy hat.                     */
/* ====================================================================================================== */

function walledCity(S) {
  S.sky(['#180a44', '#601e7e', '#d6446a', '#ff9442', '#ffe29a'], { clouds: 14, stars: 80 });
  S.lights({ sky: 0xffddb8, ground: 0x4a2438, hemi: 1.0, key: 0xfff0cc, keyI: 2.4, rim: 0x6fd8ff, rimI: 2.2, from: [-6, 13, 8] });
  // giant glowing anime sunset sun behind the wall
  const sun = mesh(new THREE.CircleGeometry(14, 48), glow(0xffc850), -8, 17, -65, S.scene);
  sun.castShadow = false;
  S.flare(0xffb840, 14, S.scene).position.set(-8, 17, -62);
  // golden god-rays pouring over the battlements
  for (const [bx, rot] of [[-5, -0.22], [1, -0.08], [7, 0.14]]) {
    const ray = S.beam(0xffd080, 0.6, 5.2, 22, 0.12);
    ray.position.set(bx, 18, -8); ray.rotation.z = rot;
  }
  // crisp sunlit cobblestone plaza
  S.ground((g, w, h) => {
    const R = rng(31); g.fillStyle = '#c8b494'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 48) {
      const v = 165 + Math.floor(R() * 45);
      g.fillStyle = 'rgb(' + v + ',' + (v - 16) + ',' + (v - 38) + ')';
      g.fillRect(x + ((y / 32) % 2 ? 22 : 0) + 2, y + 2, 44, 28);
    }
  }, { repeat: 12, roughness: 0.45, metalness: 0.08 });
  const stoneTex = canvasTex(256, 256, (g) => {
    const R = rng(37); g.fillStyle = '#9c8c76'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) for (let x = -32; x < 256; x += 64) {
      const o = (y / 32) % 2 ? 32 : 0;
      const v = 148 + Math.floor(R() * 42);
      g.fillStyle = 'rgb(' + v + ',' + (v - 10) + ',' + (v - 24) + ')';
      g.fillRect(x + o + 2, y + 2, 60, 28);
    }
  });
  stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping; stoneTex.repeat.set(10, 2.2);
  const stone = mat(0xffffff, { map: stoneTex, roughness: 0.45, metalness: 0.06 });
  const WALL_H = 9.5, WALL_Z = -6.5;
  const wall = box(80, WALL_H, 3, stone, 0, WALL_H / 2, WALL_Z, S.scene);
  for (let i = -16; i <= 16; i++) box(1.4, 1.3, 3.2, stone, i * 2.5, WALL_H + 0.65, WALL_Z, S.scene);
  box(80, 0.5, 3.8, mat(0xb0a088, { roughness: 0.4 }), 0, WALL_H + 0.1, WALL_Z, S.scene);
  // vibrant royal banners hanging down the wall
  for (const bx of [-6.8, -2.4, 2.4, 6.8]) {
    box(1.1, 4.2, 0.08, mat(0xc81e3a, { roughness: 0.3 }), bx, WALL_H - 2.6, WALL_Z + 1.56, S.scene);
    box(0.24, 3.6, 0.1, chrome(0xffd23f), bx, WALL_H - 2.5, WALL_Z + 1.58, S.scene);
  }
  // colorful glossy timber houses framing the plaza
  for (const [x, w, h, c, rc] of [[-7.6, 3.2, 3.2, 0xf2dfc0, 0xc83232], [-4.6, 2.5, 3.8, 0xe8cfa4, 0x2a54a8], [4.8, 2.6, 3.6, 0xf0dbb8, 0xc83232], [7.8, 3.2, 3.0, 0xe4c89c, 0x2a54a8]]) {
    box(w, h, 2.8, mat(c, { roughness: 0.38 }), x, h / 2, -3.2, S.scene);
    const roof = mesh(new THREE.CylinderGeometry(0.01, w * 0.78, 1.7, 4), mat(rc, { roughness: 0.3 }), x, h + 0.85, -3.2, S.scene);
    roof.rotation.y = Math.PI / 4;
    for (const dx of [-w * 0.25, w * 0.25]) box(0.58, 0.68, 0.06, glow(0xffe088), x + dx, h * 0.55, -1.78, S.scene);
    for (let k = 0; k < 3; k++) box(0.12, h, 0.05, mat(0x5a341e), x - w / 2 + (k + 0.5) * w / 3, h / 2, -1.78, S.scene);
  }
  // tall anchor towers with glowing braziers
  const anchors = [];
  for (const x of [-9.2, 9.2]) {
    box(2.2, 13.2, 2.2, stone, x, 6.6, -4.8, S.scene);
    mesh(new THREE.ConeGeometry(1.9, 2.6, 4), mat(0x284888, { roughness: 0.28 }), x, 14.5, -4.8, S.scene).rotation.y = Math.PI / 4;
    S.flare(0xff9420, 2.6, S.scene).position.set(x, 12.6, -3.5);
    anchors.push(new THREE.Vector3(x, 12.2, -3.6));
  }
  S.scene.fog = new THREE.Fog(0xd88878, 36, 110);
  return { wall, anchors, WALL_H, WALL_Z };
}

/** Original goofy giant oaf: glossy round head, rosy cheeks, handlebar moustache, comically TOO-SMALL cowboy hat. */
function giantShowman(S) {
  const g = group(S.scene, 0.6, -15, -11.2);
  const skin = mat(0xf2b88e, { roughness: 0.28, metalness: 0.08 }), blush = mat(0xf06858, { roughness: 0.35 });
  const hair = mat(0x5c3018, { roughness: 0.35 });
  const head = ball(3.5, skin, 0, 0, 0, g); head.scale.set(1.04, 1.08, 0.92);
  for (const s of [-1, 1]) ball(0.76, skin, s * 3.45, -0.2, 0, g).scale.set(0.5, 1, 0.8);
  for (const s of [-1, 1]) {
    const white = ball(0.88, mat(0xffffff, { roughness: 0.15 }), s * 1.28, 0.62, 2.85, g); white.scale.z = 0.45;
    ball(0.42, glow(0x140d0a), s * 1.18, 0.56, 3.22, g).scale.z = 0.4;
    ball(0.15, glow(0xffffff), s * 1.06, 0.74, 3.36, g);
    const brow = box(1.85, 0.36, 0.34, hair, s * 1.32, 1.8, 3.0, g); brow.rotation.z = s * 0.22;
    ball(0.72, blush, s * 2.25, -0.58, 2.65, g).scale.set(1, 0.6, 0.3);
  }
  const nose = ball(0.82, mat(0xe69c72, { roughness: 0.28 }), 0, -0.25, 3.32, g); nose.scale.set(0.88, 1.1, 1);
  for (const s of [-1, 1]) {
    const m = ball(1.0, hair, s * 1.05, -1.35, 3.0, g); m.scale.set(1.3, 0.4, 0.42); m.rotation.z = s * 0.25;
    const curl = mesh(new THREE.TorusGeometry(0.36, 0.14, 10, 18, Math.PI * 1.4), hair, s * 2.25, -1.08, 2.95, g); curl.rotation.z = s > 0 ? -0.6 : Math.PI + 0.6;
  }
  const mouth = ball(1.5, mat(0x6e141a, { roughness: 0.3 }), 0, -2.2, 2.8, g); mouth.scale.set(1.18, 0.58, 0.32);
  box(2.45, 0.48, 0.14, mat(0xffffff, { roughness: 0.15 }), 0, -1.96, 3.18, g);
  for (const s of [-1, 1]) box(0.55, 1.9, 0.55, hair, s * 3.25, 0.3, 1.2, g);
  // comically TOO-SMALL cowboy hat perched on top of his huge round head!
  const hat = group(g, 0.18, 3.55, -0.1);
  hat.rotation.z = -0.14;
  const felt = mat(0xf6e6c2, { roughness: 0.32 }), band = chrome(0xffc933);
  const brim = cyl(2.6, 2.6, 0.18, felt, 0, 0, 0, hat, 32); brim.scale.z = 0.86;
  for (const s of [-1, 1]) { const edge = cyl(2.6, 2.6, 0.18, felt, 0, 0, 0, hat, 32); edge.scale.set(0.55, 1, 0.86); edge.position.x = s * 1.55; edge.rotation.z = s * -0.22; edge.position.y = 0.22; }
  cyl(1.18, 1.35, 2.1, felt, 0, 1.1, 0, hat, 28).scale.z = 0.86;
  cyl(1.38, 1.38, 0.38, band, 0, 0.3, 0, hat, 28).scale.z = 0.87;
  // glossy purple coat shoulders and red tie
  const coat = mat(0x7024a8, { roughness: 0.28, metalness: 0.15 });
  const shoulders = ball(5.0, coat, 0, -5.4, -0.6, g); shoulders.scale.set(1.5, 0.72, 0.8);
  box(2.4, 1.3, 0.32, mat(0xffffff), 0, -4.1, 2.6, g);
  const tie = mesh(new THREE.ConeGeometry(0.5, 1.9, 4), mat(0xe62436, { roughness: 0.25 }), 0, -5.2, 2.8, g); tie.rotation.x = Math.PI;
  const arms = [-1, 1].map((s) => {
    const sh = group(g, s * 5.8, -5.2, 0.2);
    cyl(1.0, 1.15, 5.4, coat, 0, -2.7, 0, sh, 14);
    const fore = group(sh, 0, -5.4, 0);
    cyl(0.85, 1.0, 4.8, coat, 0, -2.4, 0, fore, 14);
    const hand = group(fore, 0, -5.1, 0);
    ball(1.35, skin, 0, 0, 0, hand).scale.set(1, 0.82, 0.92);
    for (let f = 0; f < 4; f++) { const fg = cyl(0.28, 0.32, 1.6, skin, (f - 1.5) * 0.58, -0.62, 0.72, hand, 8); fg.rotation.x = 0.9; }
    ball(0.48, skin, -s * 1.15, -0.2, 0.52, hand);
    return { sh, fore, hand, s };
  });
  return { g, arms, head, hat };
}

/** Cable from a hook point to the hero's hip, drawn as a glowing silver-cyan grapple line. */
function cable(parent) {
  const m = mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), glow(0xb8f0ff), 0, 0, 0, parent);
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  m.to = (a, b) => {
    dir.subVectors(b, a); const len = dir.length();
    m.scale.set(1, len, 1); m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(up, dir.normalize());
  };
  return m;
}

function wallGiant(S) {
  const city = walledCity(S);
  const hero = S.win[0];
  const giant = giantShowman(S);
  const leather = mat(0x5a321c, { roughness: 0.32 });
  for (const s of [-1, 1]) { const st = box(0.11, 0.78, 0.04, leather, s * 0.14, 0.36, 0.21, hero.torso); st.rotation.z = s * 0.35; }
  box(0.64, 0.09, 0.44, leather, 0, 0.02, 0, hero.hips);
  for (const s of [-1, 1]) cyl(0.1, 0.1, 0.38, chrome(0xd8e4f0), s * 0.36, -0.05, -0.05, hero.hips, 10);
  const cables = [cable(S.scene), cable(S.scene)];
  const hip = new THREE.Vector3();
  const folk = S.lose;
  // huge glittering pot stack right in foreground center
  const pot = group(S.scene, 0.2, 0, 1.9);
  const cols = [0xef4444, 0x2563eb, 0x18181b, 0xf8fafc, 0x22c55e, 0xffd23f];
  for (let s = 0; s < 7; s++) for (let k = 0; k < 10; k++) cyl(0.26, 0.26, 0.072, mat(cols[(s + k) % cols.length], { roughness: 0.22, metalness: 0.35 }), Math.cos(s * 0.9) * 0.62, 0.036 + k * 0.074, Math.sin(s * 0.9) * 0.62, pot, 18);
  const rubble = S.burst({ count: 90, at: [0.6, 9.8, -5.0], speed: 5.5, up: 3.5, gravity: 9.5, size: 0.38, shape: 'rock', colors: [0xb4a48c, 0x867864, 0xd8c8ac], life: 2.2, seed: 41 });
  const steam = S.boom([0.6, 10.5, -8.5], 6.5, [0xfff2c8, 0xffa834, 0xff5a20]);
  const wave = S.shockwave(0xffd23f, 6.2);
  wave.position.set(0.2, 0.08, 1.9);
  const chips = S.burst({ count: 95, at: [0.2, 0.9, 1.9], speed: 6.2, up: 7.4, gravity: 9.5, size: 0.16, shape: 'chip', colors: [0xffd23f, 0xff4040, 0x22c55e, 0x38bdf8, 0xffffff], life: 2.4, seed: 43 });
  // anime speed lines pinned to the camera while the hero zips
  const lineTex = canvasTex(512, 512, (g, w, h) => {
    g.strokeStyle = 'rgba(255,255,255,.78)'; g.lineWidth = 3;
    for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * 145, h / 2 + Math.sin(a) * 145); g.lineTo(w / 2 + Math.cos(a) * 265, h / 2 + Math.sin(a) * 265); g.stroke(); }
  });
  const lineM = new THREE.MeshBasicMaterial({ map: lineTex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const lines = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.8), lineM);
  lines.position.set(0, 0, -2.1); S.camera.add(lines);

  const words = fx(
    shout(S, 'THE WALL STANDS!', 'chrome', 0.3, 1.9, { y: 0.35, height: 0.13 }),
    shout(S, 'SOMETHING IS COMING…', 'chrome', 2.4, 4.1, { y: 0.35, height: 0.12 }),
    shout(S, 'GUESS WHO CLEARED THE WALL', 'fire', 5.5, 6.9, { y: -0.3, height: 0.17 }),
    shout(S, 'POT: SNATCHED!', 'gold', 7.1, 8.5, { y: 0.34, height: 0.19 }),
  );
  const RISE = 3.2, FALL = 5.2, SNATCH = 6.9;
  const heroPath = (t) => {
    const k = t * 1.45;
    return [Math.sin(k) * (S.aspect < 1 ? 3.2 : 5.4), 3.6 + Math.cos(k * 2) * 1.4 + 1.1, 0.2 + Math.cos(k) * 1.8];
  };
  return (t) => {
    const rise = smooth(span(t, RISE, FALL + 0.15));
    giant.g.position.y = lerp(-16, 14.8, rise) - easeIn(span(t, SNATCH + 0.6, 8.5)) * 1.1;
    giant.g.rotation.y = Math.sin(t * 0.9) * 0.08;
    giant.g.rotation.x = lerp(0.14, -0.06, rise);
    giant.hat.rotation.z = -0.14 + Math.sin(t * 5) * 0.06;

    const scared = t > RISE + 0.5;
    folk.forEach((a, i) => {
      const x0 = (i - (folk.length - 1) / 2) * 1.45 - 0.5;
      if (!scared) a.set({ ...stand(t, i), headX: -0.35 }).put(x0, 0, 1.4 + (i % 2) * 0.6, Math.PI);
      else if (t < SNATCH + 0.4) {
        const k = span(t, RISE + 0.5 + i * 0.08, SNATCH + 0.4);
        const s = Math.sin(t * 16 + i);
        const dir = i % 2 ? 1 : -1;
        a.set({ lean: 0.32, armL: [s * 1.4, 0.7, 1.6], armR: [-s * 1.4, 0.7, 1.6], legL: [s, 0.1, Math.max(0, -s) * 1.2], legR: [-s, 0.1, Math.max(0, s) * 1.2], hipsY: Math.abs(s) * 0.12 }).put(x0 + dir * k * 2.8, 0, 1.4 + (i % 2) * 0.6, dir * HALF);
      } else {
        // launched by the giant's snatch shockwave!
        const k = span(t, SNATCH + 0.4, 8.5);
        const dir = i % 2 ? 1 : -1;
        a.set(flail(t, i)).put(x0 + dir * (2.8 + k * 3.8), Math.sin(Math.min(1, k * 1.4) * Math.PI) * 3.2, 1.6 + k * 2.0, dir * k * 2.4, (HALF + TAU) * easeOut(k), dir * k);
      }
      a.label(true, 0.88);
    });

    const zip = t < FALL;
    if (zip) {
      const [x, y, z] = heroPath(t);
      const vx = Math.cos(t * 1.45);
      hero.set({ lean: 0.55, armL: [2.4, 0.5, 0.4], armR: [2.4, 0.5, 0.4], legL: [-0.6, 0.1, 0.9], legR: [-0.2, 0.1, 0.4] }).put(x, y, z, vx > 0 ? HALF : -HALF, 0, -vx * 0.35);
      hero.hips.getWorldPosition(hip);
      const anchor = cables.map((_, i) => city.anchors[(Math.floor(t * 1.45 / Math.PI) + i) % 2]);
      cables.forEach((c, i) => { c.visible = true; c.to(anchor[i], hip.clone().add(new THREE.Vector3(i ? 0.3 : -0.3, 0, 0))); });
    } else {
      cables.forEach((c) => { c.visible = false; });
      const k = easeOut(span(t, FALL, FALL + 0.55));
      const [x, y, z] = heroPath(FALL);
      hero.set(t < SNATCH ? { ...stand(t), headX: -0.55, armL: [0.3, 0.6, 0.3], armR: [0.3, 0.6, 0.3] } : flex(t)).put(lerp(x, -2.0, k), lerp(y, 0, easeIn(k)), lerp(z, 2.8, k), 0.25);
    }
    hero.label(true, 0.95);
    S.win.slice(1).forEach((a, i) => { a.set(scared ? cheer(t, i) : stand(t, i)).put(2.8 + i * 1.1, 0, 2.8, -0.3); a.label(true, 0.88); });
    lineM.opacity = zip && t > 0.5 ? 0.6 * Math.min(1, Math.abs(Math.cos(t * 1.45)) * 1.6) : 0;
    lines.scale.x = S.aspect < 1 ? 0.72 : 1.4;
    rubble.draw(t >= FALL ? t - FALL : -1);
    steam.draw(t >= RISE + 0.4 ? t - RISE - 0.4 : -1, 2.2);
    wave.draw(span(t, SNATCH + 0.4, SNATCH + 1.25));

    const [ra, la] = [giant.arms[1], giant.arms[0]];
    const reach = easeOut(span(t, SNATCH - 0.4, SNATCH + 0.45));
    const lift = easeIn(span(t, SNATCH + 0.55, 8.5));
    ra.sh.rotation.set(lerp(0.1, -2.4, reach) + lift * 0.9, 0, -0.25 + reach * 0.1);
    ra.fore.rotation.x = lerp(-0.2, -0.55, reach) + lift * 0.6;
    la.sh.rotation.set(0.1, 0, 0.35); la.fore.rotation.x = -0.3;
    if (t > SNATCH + 0.4) {
      pot.position.set(lerp(0.2, 2.2, lift), lerp(0, 12.0, lift), lerp(1.9, -6.0, lift));
      pot.rotation.z = lift * 0.45;
    }
    pot.visible = t < 8.35;
    chips.draw(t >= SNATCH + 0.4 ? t - SNATCH - 0.4 : -1);
    words(t);
    shoot(S, t, [
      [0, [0, 2.6, 10.5], [0, 4.4, -3.5], [1.4, 3.0, 9.6], [0, 4.8, -3.5], 48],
      [1.9, [-3.4, 2.2, 7.2], [0, 3.8, -2.5], [2.6, 2.8, 7.6], [0, 4.6, -3.5], 50],
      [RISE, [0, 1.5, 9.5], [0.6, 7.8, -7.5], [0, 2.0, 10.2], [0.6, 10.8, -8.5], 48],
      [FALL, [-1.4, 2.8, 12.2], [0.6, 7.8, -7.5], [0.8, 3.1, 12.6], [0.6, 8.2, -7.5], 50],
      [SNATCH - 0.3, [2.8, 2.6, 9.8], [0.4, 4.2, -1.5], [1.6, 3.2, 10.6], [0.6, 5.2, -2.5], 48],
    ], 8.5, [[FALL, 0.5], [SNATCH + 0.4, 0.35]]);
    return { flash: flash(t, FALL, '#ffe8b0', 0.32) || flash(t, SNATCH + 0.4, '#ffd23f', 0.22), still: 6.2, label: '' };
  };
}

/* ====================================================================================================== */
/* POWER LEVEL: shonen power-up. The winner screams, the ground cracks, rocks float, a flaming aura rises,   */
/* and an original handheld reader (a chunky brass prospector's gauge with a round dial) counts the pot up,  */
/* overloads and bursts. The avatar keeps its own hair and clothes.                                          */
/* ====================================================================================================== */

function mesaNight(S) {
  S.sky(['#0a0424', '#220a56', '#661a82', '#c4346c', '#ff8038'], { stars: 220, clouds: 6 });
  S.lights({ sky: 0xc0b0ff, ground: 0x3a1448, hemi: 1.0, key: 0xfff0d8, keyI: 2.3, rim: 0x48e8ff, rimI: 2.8, from: [5, 11, 7] });
  // glossy volcanic battlefield with subtle glowing energy veins
  S.ground((g, w, h) => {
    const R = rng(15); g.fillStyle = '#381e36'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) { g.fillStyle = ['#2a1428', '#4a2644', '#221024', '#5c2e4a'][i % 4]; g.fillRect(R() * w, R() * h, 2 + R() * 6, 2 + R() * 4); }
    g.strokeStyle = 'rgba(255, 160, 48, 0.32)'; g.lineWidth = 2;
    for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(R() * w, R() * h); g.lineTo(R() * w, R() * h); g.stroke(); }
  }, { repeat: 10, roughness: 0.35, metalness: 0.25 });
  // bold dramatic twilight mesas (like monster-truck / spartan-teabag)
  for (const [x, w, h, z] of [[-18, 7, 8, -28], [17, 8, 9, -30], [-7, 5, 5.5, -34], [8, 6, 6.5, -32], [0, 7, 4.5, -38]]) {
    mesh(new THREE.CylinderGeometry(w * 0.6, w, h, 6), mat(0x521d58, { flatShading: true, roughness: 0.38 }), x, h / 2, z, S.scene);
    mesh(new THREE.CylinderGeometry(w * 0.48, w * 0.64, 0.8, 6), mat(0x782874, { flatShading: true, roughness: 0.32 }), x, h + 0.3, z, S.scene);
  }
  S.scene.fog = new THREE.Fog(0x3a1252, 24, 85);
}

/** Layered translucent flaming aura ring: keeps the front window open so the screaming avatar face pops cleanly! */
function auraFlames(S, parent) {
  const g = group(parent);
  const cols = [0xfff6a8, 0xffb824, 0xff6218, 0x48e8ff];
  const flames = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    // leave a clean sightline window directly in front (z > 0, |x| small) so the hero's face is never obscured
    if (Math.sin(a) > 0.72) continue;
    const r = 1.05 + (i % 3) * 0.22;
    const m = new THREE.MeshBasicMaterial({ color: cols[i % cols.length], transparent: true, opacity: 0.48, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
    const f = mesh(new THREE.ConeGeometry(0.28 + (i % 2) * 0.1, 1.9 + (i % 4) * 0.45, 7, 1, true), m, Math.cos(a) * r, 1.0, Math.sin(a) * r, g);
    f.castShadow = false;
    flames.push({ f, a, i });
  }
  const core = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.5, 4.0, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb830, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
  core.position.y = 2.0; g.add(core);
  const halo = S.sprite(0xffc040, 7.2, g); halo.position.set(0, 1.6, -0.6);
  g.draw = (t, k) => {
    g.visible = k > 0;
    flames.forEach(({ f, a, i }) => {
      const flick = 0.82 + Math.sin(t * 19 + i * 1.7) * 0.2 + Math.sin(t * 31 + i) * 0.08;
      f.scale.set(k, k * flick * 1.35, k);
      f.position.y = 0.45 + f.scale.y * 0.85;
      f.rotation.z = Math.sin(t * 10 + i) * 0.12 - Math.cos(a) * 0.2;
      f.rotation.x = Math.sin(a) * 0.18;
      f.material.opacity = 0.46 * k;
    });
    core.scale.set(k, k, k); core.material.opacity = 0.14 * k; core.rotation.y = t * 1.8;
    halo.material.opacity = 0.5 * k; halo.scale.setScalar(7.2 * k);
  };
  return g;
}

/** Cracks: glowing molten-gold energy fissures radiating from the hero. */
function cracks(parent) {
  const g = group(parent, 0, 0.02, 0);
  const R = rng(8), strips = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + R() * 0.35;
    const arm = group(g); arm.rotation.y = a;
    const len = 3.0 + R() * 3.4;
    const segs = [];
    let z = 0.55, x = 0;
    for (let k = 0; k < 5; k++) {
      const l = len / 5;
      const s = mesh(new THREE.PlaneGeometry(0.11 + (5 - k) * 0.03, l), glow(0x14061e, { side: THREE.DoubleSide }), x, 0, z + l / 2, arm);
      s.rotation.x = -HALF; s.castShadow = false;
      const gl = mesh(new THREE.PlaneGeometry(0.055, l), glow(0xffc040, { transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), x, 0.006, z + l / 2, arm);
      gl.rotation.x = -HALF; gl.castShadow = false;
      segs.push(s, gl);
      z += l * 0.95; x += (R() - 0.5) * 0.5;
    }
    strips.push({ arm, segs, delay: R() * 0.28 });
  }
  g.draw = (k, t) => {
    g.visible = k > 0;
    strips.forEach(({ arm, segs, delay }) => {
      const kk = clamp((k - delay) / (1 - delay));
      arm.scale.z = Math.max(0.001, kk);
      segs.forEach((s, j) => { if (j % 2) s.material.opacity = 0.65 + Math.sin(t * 22 + j) * 0.3; });
    });
  };
  return g;
}

/** Original handheld reader: chunky glossy brass & chrome prospector's gauge, round dial with needle, bright screen. */
function powerGauge(S) {
  const g = group(S.camera);
  const brass = chrome(0xe2ad44, { roughness: 0.22 }), dark = mat(0x201c28, { roughness: 0.3 });
  box(1.56, 1.08, 0.42, brass, 0, 0, 0, g);
  box(1.68, 0.16, 0.46, dark, 0, 0.52, 0, g);
  for (const [x, y] of [[-0.68, -0.45], [0.68, -0.45], [-0.68, 0.42], [0.68, 0.42]]) ball(0.055, chrome(0xfff0a8), x, y, 0.22, g);
  const dialTex = canvasTex(256, 256, (c) => {
    c.fillStyle = '#fff9e6'; c.beginPath(); c.arc(128, 128, 124, 0, TAU); c.fill();
    c.strokeStyle = '#3a2210'; c.lineWidth = 7;
    for (let i = 0; i <= 20; i++) {
      const a = Math.PI * 0.75 + (i / 20) * Math.PI * 1.5;
      const r0 = i % 5 ? 92 : 76;
      c.strokeStyle = i >= 15 ? '#e02020' : '#2a1a10';
      c.beginPath(); c.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0); c.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110); c.stroke();
    }
    c.fillStyle = '#e0202a'; c.beginPath(); c.arc(128, 128, 14, 0, TAU); c.fill();
  });
  cyl(0.43, 0.43, 0.08, dark, -0.3, 0.02, 0.22, g, 32).rotation.x = HALF;
  mesh(new THREE.CircleGeometry(0.39, 32), new THREE.MeshBasicMaterial({ map: dialTex, toneMapped: false }), -0.3, 0.02, 0.27, g);
  const needle = box(0.035, 0.34, 0.02, glow(0xe01020), -0.3, 0.02, 0.29, g); needle.geometry.translate(0, 0.16, 0);
  const screenCanvas = document.createElement('canvas'); screenCanvas.width = 256; screenCanvas.height = 160;
  const screenTex = new THREE.CanvasTexture(screenCanvas); screenTex.colorSpace = THREE.SRGBColorSpace;
  box(0.68, 0.5, 0.04, dark, 0.36, 0.04, 0.22, g);
  mesh(new THREE.PlaneGeometry(0.62, 0.44), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }), 0.36, 0.04, 0.245, g);
  cyl(0.03, 0.03, 0.52, chrome(0xc8d4e8), 0.56, 0.82, 0, g, 8);
  const bulb = ball(0.095, glow(0xff3030), 0.56, 1.12, 0, g);
  box(0.24, 0.72, 0.32, dark, -0.88, -0.1, 0, g);
  let last = '';
  g.setReading = (value, warn, mode = 'count') => {
    const txt = Math.round(value).toLocaleString('en-US');
    const key = txt + warn + mode;
    if (key === last) return;
    last = key;
    const c = screenCanvas.getContext('2d');
    c.fillStyle = warn ? '#4a0608' : '#082c16'; c.fillRect(0, 0, 256, 160);
    c.fillStyle = warn ? '#ff5848' : '#6cff8c'; c.textAlign = 'center';
    if (mode === 'error') {
      c.font = 'bold 34px monospace'; c.fillText('ERROR:', 128 + (warn ? 6 : 0), 66);
      c.font = 'bold 30px monospace'; c.fillText('TOO STACKED', 128 - (warn ? 3 : 0), 118);
    } else if (mode === 'reading') {
      c.font = 'bold 34px monospace'; c.fillText('READING…', 128, 60);
      c.font = 'bold 46px monospace'; c.fillText('$' + txt, 128, 118);
    } else {
      c.font = 'bold 30px monospace'; c.fillText('POT', 128, 44);
      c.font = 'bold 50px monospace'; c.fillText('$' + txt, 128, 112);
    }
    if (warn) { c.fillStyle = 'rgba(255,255,255,.22)'; for (let y = 8; y < 160; y += 14) c.fillRect(0, y, 256, 3); }
    screenTex.needsUpdate = true;
  };
  g.needle = needle; g.bulb = bulb;
  return g;
}

function powerLevel(S) {
  mesaNight(S);
  const hero = S.win[0];
  const aura = auraFlames(S, S.scene);
  const cr = cracks(S.scene);
  const rocks = [];
  const R = rng(5);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + R() * 0.3, d = 1.9 + R() * 2.6;
    const r = mesh(new THREE.DodecahedronGeometry(0.2 + R() * 0.32, 0), mat(0x7c4a78, { flatShading: true, roughness: 0.32, metalness: 0.2 }), Math.cos(a) * d, 0.2, Math.sin(a) * d, S.scene);
    rocks.push({ r, a, d, y0: 0.2, h: 1.4 + R() * 3.0, ph: R() * TAU, spin: 1.2 + R() * 2.2 });
  }
  const bolts = [];
  for (let i = 0; i < 8; i++) {
    const pts = [];
    for (let k = 0; k <= 6; k++) pts.push(new THREE.Vector3((k % 2 ? 0.22 : -0.22) * (k === 0 || k === 6 ? 0 : 1), k * 0.48, 0));
    const boltM = new THREE.MeshBasicMaterial({ color: i % 2 ? 0xfff49a : 0x56f0ff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const b = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.04, 5), boltM, 0, 0, 0, S.scene);
    b.castShadow = false; bolts.push(b);
  }
  const column = S.beam(0xffd050, 0.7, 2.5, 26, 0.0);
  column.position.set(0, 26, -0.3);
  const wave1 = S.shockwave(0xffd23f, 7.2);
  const wave2 = S.shockwave(0x48e8ff, 6.4);
  const embers = S.burst({ count: 70, at: [0, 0.4, 0], speed: 3.4, up: 7.2, gravity: 1.5, size: 0.1, shape: 'spark', colors: [0xfff4a0, 0xffa820, 0x48e8ff], life: 1.6, loop: 1.4, area: 2.2, seed: 52 });
  const chips = S.burst({ count: 80, at: [0, 1.5, 0], speed: 6.2, up: 6.8, gravity: 9.5, size: 0.15, shape: 'chip', colors: [0xffd23f, 0xff5a20, 0x48e8ff, 0xffffff], life: 2.2, seed: 61 });
  const gauge = powerGauge(S);
  const smoke = S.burst({ count: 36, at: [0, 0, 0], speed: 1.1, up: 0.9, gravity: -0.25, size: 0.12, shape: 'rock', colors: [0xe8e8f0, 0xb8b8c8, 0x9090a4], life: 1.8, seed: 55 });
  const puff = ball(0.55, glow(0xfff0b0), 0, 0, 0, S.scene); puff.visible = false;
  const sparks = S.burst({ count: 60, at: [0, 0, 0], speed: 3.6, up: 2.8, gravity: 4.5, size: 0.08, shape: 'spark', colors: [0xfff4a0, 0xff9a20, 0x48e8ff, 0xff4040], life: 1.2, seed: 57 });

  const target = Number(String(S.pot || '').replace(/[^0-9]/g, '')) || 12400;
  const words = fx(
    shout(S, 'POWERING UP…', 'chrome', 0.3, 1.9, { y: 0.35, height: 0.14 }),
    shout(S, 'PURE VOLTAGE!', 'gold', 2.4, 4.0, { y: 0.35, height: 0.15 }),
    shout(S, 'READING… ERROR: TOO STACKED', 'fire', 6.45, 8.5, { y: 0.35, height: 0.13 }),
  );
  const POWER = 1.8, PEAK = 4.2, POP = 6.3;
  const cam = new THREE.Vector3();
  return (t) => {
    const power = smooth(span(t, POWER, PEAK));
    const shake = power > 0 && t < POP + 0.5 && !S.still ? Math.sin(t * 70) * 0.055 * power : 0;
    if (t < POWER) hero.set(stand(t)).put(0, 0, 0, 0);
    else if (t < POP + 0.5) hero.set({ crouch: 0.25 * power, lean: -0.18 * power, armL: [0.35, 0.8 + 0.55 * power, 1.45 * power], armR: [0.35, 0.8 + 0.55 * power, 1.45 * power], legL: [0, 0.35 * power, 0.3 * power], legR: [0, 0.35 * power, 0.3 * power], headX: -0.35 * power }).put(shake, 0, 0, 0);
    else hero.set(flex(t)).put(0, 0, 0, 0);
    hero.label(true, 1.0);

    aura.draw(t, power * (t > POP + 0.6 ? 1 - span(t, POP + 0.6, 8.2) * 0.4 : 1));
    cr.draw(easeOut(span(t, POWER + 0.2, PEAK)), t);
    wave1.draw(span(t, PEAK - 0.1, PEAK + 1.0));
    wave2.draw(span(t, POP, POP + 1.1));
    embers.draw(t >= POWER + 0.3 ? t - POWER - 0.3 : -1);
    chips.draw(t >= POP ? t - POP : -1);
    rocks.forEach(({ r, a, d, h, ph, spin }) => {
      const k = easeOut(span(t, POWER + 0.3 + (ph % 0.6), PEAK + 0.5));
      const ang = a + k * t * 0.35;
      r.position.set(Math.cos(ang) * d, lerp(0.2, h, k) + (k >= 1 ? Math.sin(t * 2.5 + ph) * 0.18 : 0), Math.sin(ang) * d);
      r.rotation.set(t * spin, t * spin * 0.7, 0);
    });
    bolts.forEach((b, i) => {
      const on = power > 0.25 && t < POP + 0.5 && Math.sin(t * 25 + i * 2.3) > 0.05;
      b.visible = on;
      const a = (i / 8) * TAU + Math.floor(t * 9) * 0.7;
      b.position.set(Math.cos(a) * 1.45, 0.2 + (i % 3) * 0.65, Math.sin(a) * 1.45);
      b.rotation.y = -a;
    });
    column.material.opacity = 0.2 * power * (t < 8.3 ? 1 : 0);

    S.lose.forEach((a, i) => {
      const x0 = (i - (S.lose.length - 1) / 2) * 1.5;
      const side = x0 >= 0 ? 1 : -1;
      const k = easeOut(span(t, PEAK - 0.3, PEAK + 0.85));
      if (k <= 0) a.set({ ...stand(t, i), headX: -0.2 }).put(x0 * 0.75 + side * 2.1, 0, -1.5, 0.25 * -side);
      else a.set(flail(t, i)).put(x0 * 0.75 + side * (2.1 + k * 2.5), Math.sin(Math.min(1, k) * Math.PI) * 1.8, -1.5 - k * 1.6, side * k, -k * 1.35);
      a.label(true, 0.85);
    });
    S.win.slice(1).forEach((a, i) => { a.set(cheer(t, i)).put(-3.6 - i * 1.1, 0, 1.4, 0.5); a.label(true, 0.9); });

    const enter = back(span(t, 3.6, 4.25));
    const gone = t >= POP + 0.05;
    gauge.visible = t >= 3.6 && !gone;
    const count = lerp(0, target, easeOut(span(t, 4.2, POP - 0.2)));
    const warn = t > POP - 0.75;
    const mode = t > POP - 0.48 ? 'error' : t > POP - 0.9 ? 'reading' : 'count';
    gauge.setReading(t > POP - 0.2 ? target : count, warn && Math.floor(t * 12) % 2 === 0, mode);
    gauge.needle.rotation.z = -Math.PI * 0.75 - (t > POP - 0.2 ? 1.08 : count / Math.max(1, target)) * Math.PI * 1.5 - (warn ? Math.sin(t * 42) * 0.09 : 0);
    gauge.bulb.material.color.set(warn && Math.sin(t * 24) > 0 ? 0xff3030 : 0x551010);
    words(t);
    shoot(S, t, [
      [0, [0, 1.75, 6.8], [0, 1.35, 0], [0.5, 1.6, 6.1], [0, 1.35, 0], 45],
      [POWER, [2.0, 0.8, 4.8], [0, 1.5, 0], [1.0, 0.95, 4.3], [0, 1.65, 0], 46],
      [PEAK, [-2.4, 2.0, 6.0], [0, 1.5, 0], [-1.3, 1.8, 5.4], [0, 1.6, 0], 47],
      [POP, [0, 1.9, 6.4], [0, 1.5, 0], [0, 2.3, 7.2], [0, 1.5, 0], 47],
    ], 8.5, [[POWER + 0.2, 0.22], [PEAK, 0.36], [POP, 0.45]]);

    const camObj = S.camera;
    camObj.updateMatrixWorld();
    const dist = 2.15;
    const vh = 2 * dist * Math.tan((camObj.fov * Math.PI) / 360), vw = vh * S.aspect;
    const jx = warn && !S.still ? Math.sin(t * 72) * 0.022 * vh : 0;
    const sc = Math.min(vw * 0.42, vh * 0.36) / 1.65 * Math.max(0.01, enter);
    gauge.scale.setScalar(sc);
    gauge.position.set(vw * (S.aspect < 1 ? 0.16 : 0.25) + jx, -vh * 0.24 + (1 - enter) * -vh * 0.4, -dist);
    gauge.rotation.set(-0.08, -0.28, -0.06 + (warn ? Math.sin(t * 50) * 0.035 : 0));
    smoke.position.copy(gauge.getWorldPosition(cam));
    camObj.localToWorld(smoke.position.copy(gauge.position));
    sparks.position.copy(smoke.position);
    smoke.draw(t >= POP ? t - POP : -1);
    const pk = span(t, POP, POP + 1.0);
    puff.visible = t >= POP && pk < 1;
    puff.position.copy(smoke.position); puff.scale.setScalar(0.45 + pk * 1.1); puff.material.opacity = 0.9 * (1 - pk); puff.material.transparent = true;
    sparks.draw(t >= POP ? t - POP : -1);
    return { flash: flash(t, POP, '#fff4b8', 0.34) || flash(t, PEAK, '#ffd050', 0.26), still: 5.6, label: '' };
  };
}

/* ====================================================================================================== */
/* HAUNTED HOTEL: haunted-hotel horror. An abandoned grand mountain hotel at night. The camera glides down   */
/* a long hallway with our own diamond-lattice carpet, lights flicker, then elevator doors open and a wave   */
/* of chips floods toward the lens. Hard cut to black; the winner's face appears in a splintered door crack  */
/* (skipped under reduced motion); the pot slides to the winner. Atmosphere only: no gore, no weapons.      */
/* ====================================================================================================== */

function hotelHall(S) {
  S.scene.background = new THREE.Color(0x070408);
  S.lights({ sky: 0x8a7468, ground: 0x1a0c0e, hemi: 0.55, key: 0xffddb0, keyI: 0.9, rim: 0x5888e8, rimI: 1.1 });
  // original carpet: rich oxblood with bright gold diamond lattice and teal accents
  const carpet = canvasTex(256, 256, (g) => {
    g.fillStyle = '#5a141a'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#d8a444'; g.lineWidth = 6;
    for (let i = -256; i < 512; i += 64) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 256, 256); g.stroke();
      g.beginPath(); g.moveTo(i, 256); g.lineTo(i + 256, 0); g.stroke();
    }
    g.fillStyle = '#247878';
    for (let y = 32; y < 256; y += 64) for (let x = 32; x < 256; x += 64) { g.beginPath(); g.arc(x, y, 8, 0, TAU); g.fill(); }
    g.strokeStyle = '#2e080c'; g.lineWidth = 10; g.strokeRect(0, 0, 256, 256);
  });
  carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping; carpet.repeat.set(3, 30);
  const floor = mesh(new THREE.PlaneGeometry(6.4, 140), mat(0xffffff, { map: carpet, roughness: 0.65, metalness: 0.08 }), 0, 0, -50, S.scene);
  floor.rotation.x = -HALF;
  const panel = canvasTex(128, 256, (g) => {
    g.fillStyle = '#62382a'; g.fillRect(0, 0, 128, 256);
    g.fillStyle = '#42241a'; g.fillRect(0, 198, 128, 58);
    g.strokeStyle = '#a87844'; g.lineWidth = 5; g.strokeRect(14, 20, 100, 160);
    g.strokeRect(24, 30, 80, 140);
  });
  panel.wrapS = THREE.RepeatWrapping; panel.repeat.set(28, 1);
  const wallMat = mat(0xffffff, { map: panel, roughness: 0.42, metalness: 0.1 });
  for (const s of [-1, 1]) {
    const w = mesh(new THREE.PlaneGeometry(140, 5.2), wallMat, s * 3.2, 2.6, -50, S.scene);
    w.rotation.y = -s * HALF;
  }
  const ceil = mesh(new THREE.PlaneGeometry(6.4, 140), mat(0x2e1e1a, { roughness: 0.7 }), 0, 5.2, -50, S.scene);
  ceil.rotation.x = HALF;
  const doorM = mat(0x3a2016, { roughness: 0.35 }), trim = chrome(0xb88c44, { roughness: 0.35 });
  for (let i = 0; i < 18; i++) for (const s of [-1, 1]) {
    const z = 4 - i * 6.5 - (s > 0 ? 3 : 0);
    const d = group(S.scene, s * 3.15, 0, z);
    box(0.08, 3.3, 1.7, trim, 0, 1.65, 0, d);
    const leaf = box(0.1, 3.1, 1.5, doorM, -s * 0.03, 1.55, 0, d);
    if ((i * 7 + (s > 0 ? 3 : 0)) % 5 === 0) { leaf.rotation.y = s * 0.38; box(0.06, 3.0, 1.4, glow(0x020204), s * 0.02, 1.55, 0.1, d); }
    ball(0.07, chrome(0xe8c060), -s * 0.1, 1.5, 0.55, d);
  }
  const lamps = [];
  for (let i = 0; i < 14; i++) for (const s of [-1, 1]) {
    const z = 1 - i * 6.5;
    const l = group(S.scene, s * 3.05, 3.3, z);
    box(0.1, 0.42, 0.12, trim, 0, 0, 0, l);
    const shade = mesh(new THREE.ConeGeometry(0.24, 0.34, 12, 1, true), mat(0xffe098, { emissive: 0xffb858, emissiveIntensity: 0.9, side: THREE.DoubleSide }), -s * 0.18, 0.2, 0, l);
    const flare = S.sprite(0xffc870, 1.3, l); flare.position.set(-s * 0.2, 0.18, 0);
    const light = new THREE.PointLight(0xffc880, 22, 12, 1.5); light.position.set(-s * 0.25, 0.1, 0); l.add(light);
    lamps.push({ light, shade, flare, i: i * 2 + (s > 0 ? 1 : 0) });
  }
  // gleaming brass elevator at the far end with eerie cold-blue shaft light
  const EZ = -54;
  box(7, 5.4, 0.4, mat(0x462a1e), 0, 2.7, EZ - 0.3, S.scene);
  const brass = chrome(0xd8a848, { roughness: 0.24 });
  box(3.6, 4.3, 0.22, brass, 0, 2.15, EZ, S.scene);
  box(2.9, 3.8, 0.1, glow(0x1a3a66), 0, 1.9, EZ + 0.08, S.scene);
  const shaftGlow = S.sprite(0x68c0ff, 5.2, S.scene); shaftGlow.position.set(0, 2.0, EZ + 0.35);
  const doors = [-1, 1].map((s) => box(1.42, 3.7, 0.14, chrome(0xa89878, { roughness: 0.22 }), s * 0.71, 1.85, EZ + 0.18, S.scene));
  const dial = cyl(0.32, 0.32, 0.06, mat(0xfff2cc), 0, 4.35, EZ + 0.14, S.scene, 24); dial.rotation.x = HALF;
  S.scene.fog = new THREE.FogExp2(0x090508, 0.028);
  return { lamps, doors, shaftGlow, EZ };
}

function longHall(S) {
  const hall = hotelHall(S);
  const hero = S.win[0];
  // massive glossy chip wave surging down the hall right into the lens
  const cols = [0xef4444, 0x2563eb, 0xf8fafc, 0x18181b, 0x22c55e, 0xffd23f];
  const N = 320, wave = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.09, 14), mat(0xffffff, { roughness: 0.2, metalness: 0.45, emissive: 0x1a1208 }), N);
  const R = rng(12), bits = [];
  for (let i = 0; i < N; i++) { bits.push({ x: (R() - 0.5) * 5.8, y: R() * 2.8, z: -R() * 8, r: R() * TAU, sp: 0.65 + R() * 0.85 }); wave.setColorAt(i, new THREE.Color(cols[i % cols.length])); }
  wave.frustumCulled = false; S.scene.add(wave);
  const o = new THREE.Object3D();

  // blackout plane and high-craft splintered-door jump scare pinned to the camera
  const black = mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false }), 0, 0, -0.6, S.camera);
  black.renderOrder = 40;
  const scare = group(S.camera, 0, 0, -1.6);
  // Richly painted splintered mahogany door (unlit with baked warm-to-cold contrast so grain & splinters always read!)
  const woodTex = canvasTex(256, 512, (g) => {
    const R = rng(31);
    const gr = g.createLinearGradient(0, 0, 256, 0);
    gr.addColorStop(0, '#1e100a'); gr.addColorStop(0.5, '#5e3420'); gr.addColorStop(1, '#26140c');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 512);
    for (let x = 0; x < 256; x += 48) { g.fillStyle = 'rgba(20,8,4,.65)'; g.fillRect(x, 0, 4, 512); }
    for (let i = 0; i < 900; i++) {
      const v = 55 + R() * 65;
      g.strokeStyle = 'rgba(' + v + ',' + (v * 0.62) + ',' + (v * 0.36) + ',.55)';
      g.lineWidth = 1.5;
      const x = R() * 256, y = R() * 512;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 4, y + 12 + R() * 44); g.stroke();
    }
  });
  const wood = new THREE.MeshBasicMaterial({ map: woodTex, toneMapped: false });
  box(8, 7, 0.05, glow(0x02040a), 0, 0, -0.58, scare);
  const crackGlow = S.sprite(0x68c4ff, 3.2, scare); crackGlow.position.set(0, 0, -0.46);
  const under = S.sprite(0xd8f0ff, 1.85, scare); under.position.set(0, -0.18, -0.36);

  // 3D glossy winner head lunging through the jagged crack (not a flat grey oval!)
  const faceMap = hero.face?.material?.map || null;
  const scareHead = group(scare, 0, -0.02, -0.28);
  const hBall = ball(0.44, new THREE.MeshBasicMaterial({ color: 0x161218, toneMapped: false }), 0, 0, -0.18, scareHead);
  hBall.scale.set(1.05, 1.2, 0.35);
  mesh(new THREE.PlaneGeometry(1.12, 1.35), new THREE.MeshBasicMaterial({ map: faceMap, toneMapped: false, transparent: true, color: 0xcce4ff }), 0, 0.02, 0.18, scareHead);

  // jagged splintered door halves + pale flying wood splinters
  const jag = [[-4.2, 0.06], [-2.2, 0.14], [-1.5, 0.22], [-1.05, 0.08], [-0.55, 0.24], [-0.15, 0.1], [0.28, 0.25], [0.72, 0.11], [1.18, 0.22], [1.62, 0.08], [2.2, 0.18], [4.2, 0.06]];
  const slabs = [-1, 1].map((sd) => {
    const sh = new THREE.Shape();
    sh.moveTo(sd * 4.2, -4.2);
    jag.forEach(([y, w]) => sh.lineTo(sd * w, y));
    sh.lineTo(sd * 4.2, 4.2); sh.closePath();
    const m = mesh(new THREE.ShapeGeometry(sh), wood, 0, 0, 0, scare);
    for (let i = 0; i < 11; i++) {
      const sp = box(0.22 + (i % 3) * 0.1, 0.03, 0.03, new THREE.MeshBasicMaterial({ color: 0xe6c490, toneMapped: false }), sd * (0.14 + (i % 2) * 0.08), -1.6 + i * 0.32, 0.025, m);
      sp.rotation.z = sd * (0.18 + (i % 3) * 0.14);
    }
    return m;
  });
  const shards = Array.from({ length: 10 }, (_, i) => {
    const sd = i % 2 ? 1 : -1;
    const sh = box(0.2 + (i % 3) * 0.08, 0.025, 0.02, new THREE.MeshBasicMaterial({ color: 0xf2d4a0, toneMapped: false }), 0, 0, 0, scare);
    sh.userData = { vx: sd * (0.95 + (i % 4) * 0.35), vy: ((i % 5) - 2) * 0.45, r: sd * (3 + i) };
    return sh;
  });

  // finale pot + dramatic overhead spotlight
  const pot = group(S.scene, 0, 0, 0);
  for (let s = 0; s < 7; s++) for (let k = 0; k < 10; k++) cyl(0.26, 0.26, 0.072, mat(cols[(s + k) % cols.length], { roughness: 0.22, metalness: 0.4 }), Math.cos(s * 0.9) * 0.62, 0.036 + k * 0.074, Math.sin(s * 0.9) * 0.62, pot, 18);
  const finale = new THREE.PointLight(0xffdca0, 95, 22, 1.3); finale.position.set(0.5, 4.4, 3.6); S.scene.add(finale);
  const endBeam = S.beam(0xffd890, 0.5, 3.2, 5.2, 0.18); endBeam.position.set(1.2, 5.2, 0.6);

  const words = fx(
    shout(S, 'FLOOR 13', 'chrome', 0.4, 2.3, { y: 0.35, height: 0.14 }),
    shout(S, 'CHECKOUT TIME', 'fire', 9.0, 10.5, { y: 0.35, height: 0.18 }),
  );
  const OPEN = 5.0, WAVE = 5.7, CUT = 7.4, SCARE = 7.9, END = 8.9;
  return (t) => {
    const glide = lerp(4, -36, easeIn(span(t, 0, CUT)) * 0.45 + span(t, 0, CUT) * 0.55);
    const bob = S.still ? 0 : Math.sin(t * 2.4) * 0.045;
    hall.lamps.forEach(({ light, shade, flare, i }) => {
      const flick = Math.sin(t * 11 + i * 3.1) * Math.sin(t * 23 + i * 1.7);
      const on = t < CUT ? (flick > -0.68 ? 1 : 0.12) : 0.55;
      light.intensity = 22 * on;
      shade.material.emissiveIntensity = 0.95 * on;
      flare.material.opacity = 0.55 * on;
    });
    const dk = smooth(span(t, OPEN, OPEN + 0.9));
    hall.doors[0].position.x = -0.71 - dk * 1.2;
    hall.doors[1].position.x = 0.71 + dk * 1.2;
    hall.shaftGlow.material.opacity = dk * 0.9;
    hall.shaftGlow.scale.setScalar(4.0 + dk * 3.2);

    const wk = span(t, WAVE, CUT + 0.08);
    wave.visible = wk > 0 && t < CUT;
    if (wave.visible) {
      const front = lerp(hall.EZ + 1.5, glide - 1.2, easeIn(wk) * 0.5 + wk * 0.5);
      bits.forEach((b, i) => {
        o.position.set(b.x * (0.55 + wk * 0.45), 0.12 + b.y * (1 - wk * 0.2) + Math.abs(Math.sin(t * 10 + i)) * 0.35 * wk, front - b.z * b.sp);
        o.rotation.set(b.r + t * 7 * b.sp, b.r, t * 5);
        o.updateMatrix(); wave.setMatrixAt(i, o.matrix);
      });
      wave.instanceMatrix.needsUpdate = true;
    }

    const inHall = t < CUT, inBlack = t >= CUT && t < SCARE, inScare = t >= SCARE && t < END && !S.still, inEnd = t >= END || (S.still && t >= CUT);
    black.visible = inBlack || (t >= CUT && S.still && t < END);
    scare.visible = inScare;
    S.scene.fog.density = inHall ? 0.028 : 0.0;
    wave.visible = wave.visible && inHall;
    const showCast = inEnd;
    hero.root.visible = showCast;
    S.lose.forEach((a) => { a.root.visible = showCast; });
    S.win.slice(1).forEach((a) => { a.root.visible = showCast; });
    pot.visible = showCast;
    endBeam.visible = showCast;
    if (inEnd) {
      S.scene.background = new THREE.Color(0x180c14);
      const k = easeOut(span(t, END, END + 1.0));
      hero.set(t < END + 1.0 ? flex(t) : dance(t)).put(1.45, 0, 0.8, -0.45);
      hero.label(true, 0.95);
      pot.position.set(lerp(-3.5, 0.2, k), 0, lerp(1.5, 1.3, k));
      pot.rotation.y = (1 - k) * 3;
      S.lose.forEach((a, i) => { a.set({ ...panic(t * 0.6, i), crouch: 0.32 }).put(-1.55 - i * 1.05, 0, -0.6 - (i % 2) * 0.5, 0.55); a.label(true, 0.85); });
      S.win.slice(1).forEach((a, i) => { a.set(cheer(t, i)).put(2.9 + i * 1.0, 0, -0.2, -0.4); a.label(true, 0.9); });
      S.cam([0, 2.0, 6.8], [0, 1.25, 0.2], 46);
      hall.lamps.forEach(({ light }) => { light.intensity = 6; });
    } else {
      hero.label(false); S.lose.forEach((a) => a.label(false)); S.win.slice(1).forEach((a) => a.label(false));
    }
    finale.visible = inEnd;
    if (inHall) {
      S.cam([Math.sin(t * 0.7) * 0.14, 1.75 + bob, glide], [0, 1.6, glide - 12], 58, S.still ? 0 : Math.sin(t * 0.9) * 0.014);
    }
    if (inScare) {
      const k = span(t, SCARE, SCARE + 0.14);
      const gap = lerp(0.0, 0.36, back(k));
      slabs[0].position.x = -gap * 1.7; slabs[1].position.x = gap * 1.7;
      crackGlow.material.opacity = 0.55 + 0.25 * Math.sin(t * 42);
      under.material.opacity = 0.9;
      const lunge = easeOut(span(t, SCARE, SCARE + 0.22));
      scareHead.position.set(Math.sin(t * 68) * 0.025, -0.02 + Math.cos(t * 54) * 0.02, lerp(-0.42, -0.1, lunge));
      scareHead.scale.setScalar(lerp(0.85, 1.22, lunge));
      const sk = span(t, SCARE, SCARE + 0.65);
      shards.forEach((sh) => {
        sh.visible = sk < 1;
        sh.position.set(sh.userData.vx * sk, sh.userData.vy * sk, 0.04 + sk * 0.6);
        sh.rotation.z = sh.userData.r * sk;
      });
      const j = Math.sin(t * 85) * 0.015;
      S.cam([j, 1.6, glide], [0, 1.6, glide - 12], 58);
    }
    if (inBlack) S.cam([0, 1.6, glide], [0, 1.6, glide - 12], 58);
    words(inBlack || inScare ? -1 : t);
    const fl = t >= SCARE && t < SCARE + 0.2 && !S.still ? ['#d8f0ff', 0.92] : null;
    return { flash: fl, still: 9.8, label: '' };
  };
}

/* ====================================================================================================== */
/* DINNER GUEST: chest-burst gag, cartoon only. The loser at a candlelit dinner starts choking and           */
/* convulsing; a goofy little reptile-gremlin pops out of his shirt in a burst of confetti chips, shrieks,   */
/* grabs the pot and skitters off to the winner. Original creature: round, teal, big eyes, tiny horns.       */
/* ====================================================================================================== */

function diningRoom(S) {
  S.sky(['#180820', '#381234', '#581a3c'], {});
  S.lights({ sky: 0xffe4c4, ground: 0x421820, hemi: 1.05, key: 0xfff0d4, keyI: 2.3, rim: 0xff8ad8, rimI: 2.2, from: [4, 10, 7] });
  // glossy polished mahogany dining floor
  S.ground((g, w, h) => {
    g.fillStyle = '#6c2e22'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#3a140e'; g.lineWidth = 4;
    for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }, { repeat: 8, roughness: 0.28, metalness: 0.18 });
  // rich burgundy wallpaper with gold wainscoting & velvet drapes
  const wall = mat(0x5c1c30, { roughness: 0.42 });
  box(40, 12, 0.4, wall, 0, 6, -6.5, S.scene);
  for (let i = -5; i <= 5; i++) box(0.28, 12, 0.12, chrome(0xd8a848, { roughness: 0.35 }), i * 3.0, 6, -6.25, S.scene);
  for (const x of [-4.2, 4.2]) {
    box(2.1, 2.7, 0.14, chrome(0xe2b44c, { roughness: 0.28 }), x, 4.6, -6.2, S.scene);
    box(1.7, 2.3, 0.16, mat(0x281428, { roughness: 0.35 }), x, 4.6, -6.14, S.scene);
  }
  // gleaming gold chandelier + warm volumetric spotlight over the table
  const ch = group(S.scene, 0.2, 5.4, -0.4);
  cyl(0.04, 0.04, 2.0, chrome(0xd8a848), 0, 1, 0, ch);
  mesh(new THREE.TorusGeometry(1.15, 0.07, 10, 28), chrome(0xf0c458), 0, 0, 0, ch).rotation.x = HALF;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const c = cyl(0.055, 0.055, 0.32, mat(0xfff8dc), Math.cos(a) * 1.15, 0.22, Math.sin(a) * 1.15, ch);
    S.flare(0xffc868, 1.1, c).position.y = 0.22;
  }
  const spotBeam = S.beam(0xffd890, 0.6, 3.8, 5.4, 0.15);
  spotBeam.position.set(0.2, 5.4, 0.2);

  // compact glossy banquet table so winner & loser stay tight in 390px phone frame
  const table = group(S.scene, 0.2, 0, 0.2);
  cyl(1.85, 1.85, 0.12, mat(0xfffdf6, { roughness: 0.3 }), 0, 1.24, 0, table, 40);
  cyl(1.87, 1.92, 0.52, mat(0xf2eadc, { roughness: 0.42 }), 0, 0.94, 0, table, 40);
  cyl(0.26, 0.42, 0.9, mat(0x4a2418, { roughness: 0.3 }), 0, 0.45, 0, table);
  // gleaming plates & golden goblets
  for (const [x, z] of [[-0.85, 0.75], [0.85, 0.65], [0.0, -0.85]]) {
    cyl(0.28, 0.28, 0.04, mat(0xffffff, { roughness: 0.15 }), x, 1.32, z, table, 24);
    cyl(0.08, 0.04, 0.22, chrome(0xffd23f), x + 0.34, 1.41, z - 0.12, table, 14);
  }
  const cd = group(table, 0, 1.3, -0.2);
  cyl(0.08, 0.15, 0.5, chrome(0xf0c458), 0, 0.25, 0, cd);
  for (const s of [-1, 1]) { cyl(0.05, 0.05, 0.36, mat(0xfff8dc), s * 0.36, 0.66, 0, cd); S.flare(0xffb848, 0.7, cd).position.set(s * 0.36, 0.92, 0); }
  S.scene.fog = new THREE.Fog(0x220c1c, 16, 44);
}

/** Original goofy glossy reptile-gremlin: bright emerald-teal, lime belly, gleaming gold horns, big cartoon eyes. */
function gremlin(parent) {
  const g = group(parent);
  const skin = mat(0x18e0a8, { roughness: 0.22, metalness: 0.12 }), belly = mat(0xe6ff98, { roughness: 0.28 });
  const body = ball(0.46, skin, 0, 0.48, 0, g); body.scale.set(1, 1.12, 0.92);
  ball(0.31, belly, 0, 0.4, 0.24, g).scale.set(1, 1.1, 0.5);
  const head = group(g, 0, 1.12, 0.05);
  ball(0.44, skin, 0, 0, 0, head).scale.set(1.16, 0.96, 1);
  for (const s of [-1, 1]) {
    ball(0.19, mat(0xffffff, { roughness: 0.12 }), s * 0.21, 0.11, 0.33, head);
    ball(0.09, glow(0x180a1c), s * 0.21, 0.11, 0.48, head);
    ball(0.035, glow(0xffffff), s * 0.18, 0.15, 0.53, head);
    const horn = mesh(new THREE.ConeGeometry(0.08, 0.3, 7), chrome(0xffd23f), s * 0.24, 0.44, -0.05, head); horn.rotation.z = -s * 0.42;
    const ear = ball(0.18, skin, s * 0.48, 0.02, -0.02, head); ear.scale.set(0.4, 1, 0.7);
  }
  const mouth = ball(0.22, mat(0x881038, { roughness: 0.25 }), 0, -0.19, 0.37, head); mouth.scale.set(1.25, 0.58, 0.42);
  box(0.34, 0.06, 0.06, mat(0xffffff, { roughness: 0.12 }), 0, -0.13, 0.44, head);
  const tail = group(g, 0, 0.38, -0.38);
  for (let i = 0; i < 5; i++) ball(0.13 - i * 0.018, skin, 0, i * 0.04, -i * 0.22, tail);
  const legs = [-1, 1].map((s) => { const l = group(g, s * 0.24, 0.22, 0.05); ball(0.15, skin, 0, -0.08, 0.06, l).scale.set(1, 0.7, 1.5); return l; });
  const arms = [-1, 1].map((s) => { const a = group(g, s * 0.44, 0.66, 0.1); cyl(0.065, 0.075, 0.38, skin, 0, -0.17, 0.06, a).rotation.x = 0.6; ball(0.1, skin, 0, -0.34, 0.19, a); return { a, s }; });
  g.userData = { legs, arms, head, tail };
  return g;
}

function dinnerGuest(S) {
  diningRoom(S);
  const hero = S.win[0], loser = S.lose[0];
  const g = gremlin(S.scene);
  const shirt = loser.top.color.clone();
  const flaps = [-1, 1].map((s) => { const f = mesh(new THREE.ConeGeometry(0.17, 0.44, 3), mat(shirt, { side: THREE.DoubleSide }), s * 0.11, 0.36, 0.24, loser.torso); f.rotation.x = Math.PI; f.visible = false; return { f, s }; });
  const confetti = S.burst({ count: 110, at: [-0.85, 1.55, 2.1], speed: 4.2, up: 5.2, gravity: 7.5, size: 0.13, shape: 'chip', colors: [0xef4444, 0x2563eb, 0xffffff, 0xffd23f, 0x18e0a8], life: 2.2, seed: 71 });
  const sparks = S.burst({ count: 45, at: [-0.85, 1.55, 2.1], speed: 5.2, up: 4.4, gravity: 6.0, size: 0.09, shape: 'spark', colors: [0x8dff3a, 0xffd23f, 0xffffff], life: 1.0, seed: 73 });
  const ring = S.shockwave(0x8dff3a, 4.2);
  ring.position.set(-0.85, 1.35, 2.0);
  const callout = tag('CHECK PLEASE!', { bg: '#ffd23f', fg: '#1a0a18', edge: '#1a0a18', height: 0.3 });
  S.scene.add(callout); callout.visible = false;

  const pot = group(S.scene, 0.55, 1.3, 0.45);
  const cols = [0xef4444, 0x2563eb, 0x18181b, 0xf8fafc, 0xffd23f];
  for (let s = 0; s < 6; s++) for (let k = 0; k < 8; k++) cyl(0.2, 0.2, 0.065, mat(cols[(s + k) % cols.length], { roughness: 0.22, metalness: 0.35 }), Math.cos(s * 1.05) * 0.46, 0.032 + k * 0.067, Math.sin(s * 1.05) * 0.46, pot, 16);
  const words = fx(
    shout(S, 'DINNER IS SERVED', 'chrome', 0.3, 1.8, { y: 0.36, height: 0.12 }),
    shout(S, 'URK…!', 'pink', 2.0, 3.3, { y: 0.36, height: 0.18 }),
    shout(S, 'SURPRISE!', 'toxic', 3.85, 5.2, { y: 0.36, height: 0.21, tilt: -0.08 }),
    shout(S, 'DINNER GUEST', 'gold', 6.8, 8.5, { y: 0.36, height: 0.16 }),
  );
  const CHOKE = 1.8, BURST = 3.8, GRAB = 5.0, RUN = 5.7;
  return (t) => {
    const choke = span(t, CHOKE, BURST);
    const conv = t >= CHOKE && t < BURST ? Math.sin(t * 28) * 0.14 * choke : 0;
    const slump = t >= BURST ? easeOut(span(t, BURST + 0.25, BURST + 0.95)) : 0;
    // tight phone-safe positions: loser at x=-0.95, hero at x=1.55 (total span 2.5, fully inside 390px!)
    loser.set(t < CHOKE ? { ...stand(t), crouch: 0.72, armL: [1.1, 0.3, 1.2], armR: [1.1, 0.3, 1.2] }
      : t < BURST ? { crouch: 0.72, armL: [1.7 + conv, 0.5, 2.3], armR: [1.7 - conv, 0.5, 2.3], headX: -0.35 - choke * 0.3, lean: conv, twist: conv * 2.2 }
      : { crouch: 0.65, armL: [0.2, 1.1, 0.2], armR: [0.2, 1.1, 0.2], headX: -0.3 * slump, lean: -0.35 * slump, roll: 0.28 * slump })
      .put(-0.95, 0, 1.95, 0.28, 0, conv);
    loser.root.scale.setScalar(1);
    loser.label(true, 0.88);
    flaps.forEach(({ f, s }) => { f.visible = t >= BURST; f.rotation.z = s * (0.95 + Math.sin(t * 10) * 0.06); });

    const born = t >= BURST;
    g.visible = born;
    const pop = back(span(t, BURST, BURST + 0.32));
    g.scale.setScalar(Math.max(0.01, pop));
    const { legs, arms, head, tail } = g.userData;
    if (t < GRAB) {
      const k = easeOut(span(t, BURST + 0.25, GRAB));
      g.position.set(lerp(-0.85, 0.55, k), lerp(1.38, 1.32, k) + Math.sin(k * Math.PI) * 1.1, lerp(2.2, 0.55, k));
      g.rotation.y = lerp(0.25, 0.0, k);
    } else if (t < RUN) {
      g.position.set(0.55, 1.32, 0.55); g.rotation.y = Math.sin(t * 22) * 0.25;
    } else {
      const k = easeOut(span(t, RUN, 7.2));
      g.position.set(lerp(0.55, 1.45, k), (k < 0.35 ? lerp(1.32, 0.05, k / 0.35) : 0.05) + Math.abs(Math.sin(t * 20)) * 0.22 * (k < 1 ? 1 : 0), lerp(0.55, 1.55, k));
      g.rotation.y = lerp(0.4, -0.3, k);
    }
    legs.forEach((l, i) => { l.rotation.x = t > RUN ? Math.sin(t * 24 + i * Math.PI) * 0.85 : 0; });
    arms.forEach(({ a, s }) => { a.rotation.x = t >= GRAB && t < RUN ? -1.25 : Math.sin(t * 18 + s) * 0.55; });
    head.rotation.z = Math.sin(t * 14) * 0.12;
    tail.rotation.y = Math.sin(t * 12) * 0.45;
    if (t >= GRAB + 0.25) { pot.position.copy(g.position); pot.position.y += 0.58; pot.position.z += 0.34; pot.scale.setScalar(0.82); }
    confetti.draw(t >= BURST ? t - BURST : -1);
    sparks.draw(t >= BURST ? t - BURST : -1);
    ring.draw(span(t, BURST, BURST + 0.85));
    const ck = span(t, GRAB, GRAB + 1.5);
    callout.visible = ck > 0 && ck < 1;
    if (callout.visible) callout.position.set(0.3, 2.35 + easeOut(ck) * 0.65, 1.0);

    // winner right beside the table so BOTH winner and loser stay framed at 390px!
    hero.set(t > 6.8 ? flex(t) : t > BURST ? cheer(t) : { ...stand(t), armL: [0.6, 0.4, 1.0], armR: [0.6, 0.4, 1.0] }).put(1.55, 0, 1.75, -0.5);
    hero.label(true, 0.95);
    S.lose.slice(1).forEach((a, i) => { a.set(t > BURST ? panic(t * 0.7, i) : { ...stand(t, i), crouch: 0.75 }).put(-1.85 - i * 0.95, 0, -0.35 - i * 0.35, 0.85); a.label(true, 0.82); });
    S.win.slice(1).forEach((a, i) => { a.set(cheer(t, i)).put(2.65 + i * 0.9, 0, 0.3, -0.5); a.label(true, 0.88); });
    words(t);
    shoot(S, t, [
      [0, [0.3, 2.5, 6.8], [0.25, 1.45, 0.4], [0.4, 2.3, 6.2], [0.25, 1.45, 0.4], 46],
      [CHOKE, [-1.5, 2.0, 4.8], [-0.7, 1.45, 1.6], [-1.0, 1.9, 4.4], [-0.7, 1.45, 1.6], 44],
      [BURST, [0.9, 2.3, 5.6], [0.1, 1.55, 1.2], [0.4, 2.4, 6.0], [0.2, 1.5, 1.0], 46],
      [RUN, [0.35, 2.2, 6.6], [0.3, 1.25, 1.2], [0.35, 2.4, 7.2], [0.3, 1.25, 1.2], 47],
    ], 8.5, [[BURST, 0.4]]);
    return { flash: flash(t, BURST, '#d8ff98', 0.28), still: 4.4, label: '' };
  };
}

/* ====================================================================================================== */
/* SHOULD'VE FOLDED: the winner leans out of a wooden jungle lookout tower with a smug speech bubble,        */
/* "Should've folded." Then our own big faceted dinosaur, in the Shaft 13 valley style, crashes in through  */
/* the foliage and gulps the loser in one cartoon chomp. No gore.                                            */
/* ====================================================================================================== */

function jungleLookout(S) {
  S.sky(['#2f6fa8', '#5f9fd0', '#9fd0e8', '#d8ecd8', '#f2f4d0'], { clouds: 10 });
  S.lights({ sky: 0xdff4ff, ground: 0x2a4a20, hemi: 1.0, key: 0xfff2d0, keyI: 2.2, rim: 0x9fe0a0, rimI: 1.0, from: [-6, 12, 8] });
  S.ground((g, w, h) => {
    const R = rng(17); g.fillStyle = '#3f6a2c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2400; i++) { g.fillStyle = ['#345c24', '#4c7a34', '#2c4e1e', '#5a8a3a', '#6a5a34'][i % 5]; g.fillRect(R() * w, R() * h, 2 + R() * 7, 2 + R() * 4); }
  }, { repeat: 12, roughness: 0.95, metalness: 0 });
  // layered jungle: faceted canopy trees behind, palms at the edges
  const R = rng(23);
  const leafCols = [0x1f5a2c, 0x2c7436, 0x3a8a3e, 0x27663a];
  for (let i = 0; i < 26; i++) {
    const x = -34 + i * 2.7 + R() * 1.2, z = -16 - R() * 12, h = 6 + R() * 6;
    cyl(0.35, 0.55, h, mat(0x5a3e26, { roughness: 0.9, flatShading: true }), x, h / 2, z, S.scene, 6);
    for (let k = 0; k < 3; k++) {
      const c = mesh(new THREE.IcosahedronGeometry(2.2 + R() * 1.4 - k * 0.4, 0), mat(leafCols[(i + k) % 4], { flatShading: true, roughness: 0.9 }), x + (R() - 0.5) * 2, h + k * 1.3, z + (R() - 0.5) * 1.5, S.scene);
      c.scale.y = 0.7;
    }
  }
  const frond = (parent, len, col) => {
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(len * 0.5, 0.55, len, -0.2); sh.quadraticCurveTo(len * 0.5, -0.05, 0, 0);
    return mesh(new THREE.ShapeGeometry(sh, 8), mat(col, { side: THREE.DoubleSide, flatShading: true, roughness: 0.8 }), 0, 0, 0, parent);
  };
  for (const [x, z, h, lean] of [[-9.5, -6, 8.5, 0.12], [8.8, -7, 9.5, -0.1], [-13, -1, 7, 0.2], [12.5, -2, 7.5, -0.18], [4.5, -12, 8, 0.05]]) {
    const palm = group(S.scene, x, 0, z); palm.rotation.z = lean;
    for (let k = 0; k < 7; k++) cyl(0.22 - k * 0.015, 0.26 - k * 0.015, h / 7, mat(0x7a5a36, { flatShading: true, roughness: 0.9 }), 0, (k + 0.5) * h / 7, 0, palm, 6);
    const crown = group(palm, 0, h, 0);
    for (let k = 0; k < 8; k++) { const f = group(crown); f.rotation.y = (k / 8) * TAU; const fr = frond(f, 3.2 + (k % 2) * 0.6, k % 2 ? 0x2f7a34 : 0x3f9440); fr.rotation.z = -0.35 - (k % 3) * 0.12; fr.rotation.x = HALF; }
    for (let k = 0; k < 3; k++) ball(0.22, mat(0x6a4a24), Math.cos(k * 2.1) * 0.3, -0.25, Math.sin(k * 2.1) * 0.3, crown);
  }
  // broad-leaf bushes framing the shot
  for (const [x, z, ry, sc] of [[-7.5, 5.5, 0.6, 1.6], [7.8, 5.8, -0.7, 1.7], [-5.5, -3, 1.2, 1.1], [6.2, -3.5, -1.4, 1.2]]) {
    const bush = group(S.scene, x, 0.1, z); bush.rotation.y = ry;
    for (let k = 0; k < 6; k++) { const f = group(bush); f.rotation.y = (k / 6) * TAU; const fr = frond(f, 1.6 * sc, k % 2 ? 0x256a2e : 0x34843a); fr.rotation.x = HALF - 0.7; }
  }
  S.scene.fog = new THREE.Fog(0xcfe6d0, 26, 70);
}

/** Wooden jungle lookout tower: four legs, cross braces, a railed platform and a little shingle roof. */
function lookoutTower(x, z) {
  const g = group(null, x, 0, z);
  const wood = mat(0x8a6238, { roughness: 0.85, flatShading: true }), dark = mat(0x5e4024, { roughness: 0.85, flatShading: true });
  const H = 4.2;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = box(0.26, H + 0.3, 0.26, wood, sx * 1.25, (H + 0.3) / 2, sz * 1.25, g); leg.rotation.z = -sx * 0.04; leg.rotation.x = sz * 0.04;
  }
  for (const sz of [-1, 1]) for (const y of [1.4, 2.9]) box(2.9, 0.14, 0.12, dark, 0, y, sz * 1.28, g);
  for (const sz of [-1, 1]) { const d = box(3.6, 0.12, 0.12, dark, 0, 2.1, sz * 1.28, g); d.rotation.z = 0.62; }
  for (const sx of [-1, 1]) { const d = box(0.12, 0.12, 3.6, dark, sx * 1.28, 2.1, 0, g); d.rotation.x = 0.62; }
  box(3.4, 0.22, 3.4, wood, 0, H, 0, g);
  // railing on the back and sides; the front (toward the camera) is open so the winner can lean out
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.14, 1.0, 0.14, dark, sx * 1.55, H + 0.6, sz * 1.55, g);
  box(3.2, 0.12, 0.12, wood, 0, H + 1.05, -1.55, g);
  for (const sx of [-1, 1]) box(0.12, 0.12, 3.2, wood, sx * 1.55, H + 1.05, 0, g);
  for (const sx of [-1, 1]) box(0.9, 0.12, 0.12, wood, sx * 1.15, H + 1.05, 1.55, g);
  // ladder up the front
  for (const sx of [-0.35, 0.35]) box(0.08, H, 0.08, dark, sx, H / 2, 1.75, g);
  for (let k = 0; k < 8; k++) box(0.8, 0.06, 0.06, wood, 0, 0.4 + k * 0.48, 1.76, g);
  // roof on posts
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.14, 2.0, 0.14, dark, sx * 1.5, H + 1.1, sz * 1.5, g);
  const roof = mesh(new THREE.ConeGeometry(2.9, 1.5, 4), mat(0x6a3a24, { flatShading: true, roughness: 0.9 }), 0, H + 2.85, 0, g); roof.rotation.y = Math.PI / 4;
  return g;
}

/**
 * Our big dinosaur, in the Shaft 13 valley style: a faceted, flat-shaded theropod in muted slate-teal hide with a
 * sandy belly, a rust crest stripe and bone-coloured claws. Chunky and a bit goofy, never gory.
 */
function facetDino(S) {
  const g = group(S.scene);
  const hide = mat(0x3f6660, { flatShading: true, roughness: 0.85 }), hideDark = mat(0x2f4d4a, { flatShading: true, roughness: 0.85 });
  const belly = mat(0xd9c08a, { flatShading: true, roughness: 0.85 }), stripe = mat(0xa8452c, { flatShading: true, roughness: 0.8 });
  const claw = mat(0xefe2c0, { flatShading: true }), tooth = mat(0xf6efdc, { flatShading: true });
  const ico = (r, m, x, y, z, p) => mesh(new THREE.IcosahedronGeometry(r, 1), m, x, y, z, p);
  const body = ico(1.55, hide, 0, 2.6, 0, g); body.scale.set(1, 1.05, 1.5);
  const bel = ico(1.1, belly, 0, 2.25, 0.8, g); bel.scale.set(0.95, 1.0, 0.62);
  for (let i = 0; i < 6; i++) { const s = mesh(new THREE.ConeGeometry(0.2, 0.5 - i * 0.04, 4), stripe, 0, 4.05 - Math.abs(i - 2) * 0.08, 1.0 - i * 0.55, g); s.rotation.y = Math.PI / 4; }
  const tail = group(g, 0, 2.6, -1.9);
  for (let i = 0; i < 7; i++) { const b = ico(0.62 - i * 0.08, i % 2 ? hideDark : hide, 0, -i * 0.1, -i * 0.62, tail); b.scale.z = 1.2; }
  const neck = group(g, 0, 3.5, 1.4);
  const nk = ico(0.72, hide, 0, 0.55, 0.25, neck); nk.scale.set(0.9, 1.3, 0.9);
  const head = group(neck, 0, 1.35, 0.55);
  const skull = ico(0.95, hide, 0, 0.25, 0.35, head); skull.scale.set(0.95, 0.9, 1.15);
  const snout = ico(0.7, hide, 0, 0.05, 1.35, head); snout.scale.set(0.9, 0.72, 1.15);
  box(0.16, 0.22, 1.6, stripe, 0, 1.02, 0.7, head);
  for (const s of [-1, 1]) {
    const brow = box(0.42, 0.16, 0.5, hideDark, s * 0.62, 0.72, 0.75, head); brow.rotation.z = -s * 0.2;
    ico(0.22, mat(0xfff6dc, { flatShading: true }), s * 0.66, 0.48, 0.8, head);
    ico(0.11, glow(0x141018), s * 0.78, 0.48, 0.9, head);
    ico(0.07, hideDark, s * 0.3, 0.18, 2.05, head);
  }
  for (let i = 0; i < 7; i++) { const tx = -0.48 + i * 0.16; mesh(new THREE.ConeGeometry(0.07, 0.24, 4), tooth, tx, -0.36, 1.25 + (1 - Math.abs(i - 3) / 3) * 0.55, head).rotation.x = Math.PI; }
  const jaw = group(head, 0, -0.3, 0.25);
  const jm = ico(0.62, hideDark, 0, -0.12, 1.05, jaw); jm.scale.set(0.95, 0.42, 1.55);
  const tongue = ico(0.36, mat(0xc4606a, { flatShading: true }), 0, 0.02, 1.0, jaw); tongue.scale.set(0.8, 0.25, 1.3);
  for (let i = 0; i < 6; i++) mesh(new THREE.ConeGeometry(0.06, 0.2, 4), tooth, -0.4 + i * 0.16, 0.08, 1.2 + (1 - Math.abs(i - 2.5) / 2.5) * 0.45, jaw);
  const legs = [-1, 1].map((s) => {
    const l = group(g, s * 1.05, 2.1, -0.25);
    const thigh = ico(0.62, hide, 0, -0.3, -0.05, l); thigh.scale.set(0.8, 1.1, 1.0);
    cyl(0.3, 0.24, 1.2, hideDark, 0, -1.25, 0.15, l, 6);
    const foot = ico(0.42, hide, 0, -1.95, 0.4, l); foot.scale.set(1, 0.45, 1.5);
    for (let k = -1; k <= 1; k++) { const c = mesh(new THREE.ConeGeometry(0.09, 0.34, 4), claw, k * 0.24, -2.0, 1.05, l); c.rotation.x = HALF; }
    return l;
  });
  [-1, 1].forEach((s) => { const a = group(g, s * 0.95, 3.0, 1.25); cyl(0.14, 0.1, 0.7, hide, 0, -0.3, 0.15, a, 5).rotation.x = 0.8; for (let k = 0; k < 2; k++) { const c = mesh(new THREE.ConeGeometry(0.05, 0.2, 4), claw, k * 0.1 - 0.05, -0.62, 0.42, a); c.rotation.x = 2.2; } });
  g.userData = { jaw, legs, tail, head };
  return g;
}

function shouldHaveFolded(S) {
  jungleLookout(S);
  const hero = S.win[0], loser = S.lose[0];
  const TX = -3.6, TZ = -1.2, DECK = 4.2;
  const tower = lookoutTower(TX, TZ); S.scene.add(tower);
  const dino = facetDino(S);
  const dust = S.burst({ count: 50, at: [0, 0.2, 0], speed: 3, up: 2, gravity: 4, size: 0.22, shape: 'rock', colors: [0x6a5a34, 0x4c6a34, 0x8a7a50], life: 1.0 });
  const leaves = S.burst({ count: 40, at: [0, 1.5, 0], speed: 3, up: 3, gravity: 2.5, size: 0.18, shape: 'rock', colors: [0x2f7a34, 0x3f9440, 0x6aa83a], life: 1.6 });
  const bubble = tag("Should've folded.", { bg: 'rgba(255,255,255,.96)', fg: '#1a1020', edge: '#1a1020', height: 0.5 });
  S.scene.add(bubble);
  const bubbleScale = bubble.scale.x, bubbleScaleY = bubble.scale.y;
  const words = fx(
    shout(S, 'NICE TRY', 'chrome', 0.3, 1.6, { y: 0.36, height: 0.11 }),
    shout(S, "SHOULD'VE FOLDED", 'gold', 7.2, 8.5, { y: 0.36, height: 0.14 }),
  );
  const TAUNT = 1.2, CRASH = 4.3, CHOMP = 6.0;
  return (t) => {
    // winner up on the lookout deck, leaning out over the front with a smug taunt
    const lean = smooth(span(t, 0.6, TAUNT));
    hero.set({ ...stand(t), lean: 0.42 * lean, armL: [1.25 * lean, 0.2, 0.2], armR: [1.25 * lean, 0.2, 0.2], headX: 0.25 * lean, headZ: Math.sin(t * 2) * 0.05 })
      .put(TX + 0.2, DECK + 0.1, TZ + 0.75, 0.15);
    hero.label(t < TAUNT || t > CRASH + 0.4, 0.9);
    const bk = back(span(t, TAUNT, TAUNT + 0.35)) * (1 - smooth(span(t, CRASH, CRASH + 0.4)));
    bubble.visible = bk > 0.01;
    bubble.scale.set(Math.max(0.001, bk) * bubbleScale, Math.max(0.001, bk) * bubbleScaleY, 1);
    bubble.position.set(TX + 2.4, DECK + 3.3 + Math.sin(t * 3) * 0.05, TZ + 1.4);
    // loser down in the clearing, looking up at the tower, then panics as the ground shakes
    const { jaw, legs, tail, head } = dino.userData;
    const LX = 1.9, LZ = 1.6;
    if (t < CRASH) loser.set({ ...stand(t), headX: -0.45, headY: -0.55 }).put(LX, 0, LZ, -0.9);
    else if (t < CHOMP) loser.set({ ...panic(t, 0), headY: 1.1 }).put(LX + Math.sin(t * 22) * 0.06, 0, LZ, 1.25);
    const gulp = span(t, CHOMP, CHOMP + 0.35);
    loser.root.visible = t < CHOMP + 0.3;
    loser.root.scale.setScalar(gulp > 0 ? Math.max(0.01, 1 - gulp) : 1);
    loser.label(loser.root.visible, 0.85);
    // the dinosaur crashes in from the right through the foliage
    const run = span(t, CRASH, CHOMP);
    dino.visible = t >= CRASH - 0.05;
    dino.position.set(lerp(15, 4.3, easeOut(run)), run < 1 ? Math.abs(Math.sin(run * Math.PI * 4)) * 0.25 : 0, lerp(-1.2, 0.6, run));
    dino.rotation.y = -HALF - 0.2;
    legs.forEach((l, i) => { l.rotation.x = run < 1 ? Math.sin(t * 12 + i * Math.PI) * 0.5 : 0; });
    tail.rotation.y = Math.sin(t * 5) * 0.25;
    jaw.rotation.x = t < CHOMP ? 0.12 + span(t, CHOMP - 0.7, CHOMP) * 0.75 : 0.85 * (1 - easeOut(span(t, CHOMP, CHOMP + 0.3)));
    const swallow = span(t, CHOMP + 0.4, CHOMP + 1.4);
    head.rotation.x = swallow > 0 && swallow < 1 ? -Math.sin(swallow * Math.PI) * 0.5 : 0;
    const lump = swallow > 0 && swallow < 1 ? Math.sin(swallow * Math.PI) : 0;
    dino.scale.set(1.05, 1.05 + lump * 0.06, 1.05);
    if (t > CHOMP + 1.4) dino.rotation.y = -HALF - 0.2 + Math.sin(t * 3) * 0.08;
    dust.draw(t >= CRASH && t < CRASH + 2.2 ? (t - CRASH) % 0.45 : -1);
    dust.position.set(dino.position.x + 0.6, 0, dino.position.z);
    leaves.draw(t >= CRASH && t < CRASH + 1.6 ? t - CRASH : -1);
    leaves.position.set(9.5, 0, -1);
    S.lose.slice(1).forEach((a, i) => { a.set(t > CRASH ? panic(t * 0.6, i) : stand(t, i)).put(-0.6 + i * 1.2, 0, 4.2 + i * 0.3, t > CRASH ? 0.2 : -0.4); a.label(true, 0.85); });
    S.win.slice(1).forEach((a, i) => { a.set(cheer(t, i)).put(TX - 3.2 - i, 0, 2.2, 0.5); a.label(true, 0.9); });
    words(t);
    shoot(S, t, [
      [0, [1.5, 3.2, 12.5], [-1.6, 4.2, -1], [0.6, 3.6, 11.5], [-2.0, 4.6, -1], 46],
      [TAUNT + 0.4, [-0.6, 5.4, 8.6], [TX + 0.4, 5.9, TZ], [-1.2, 5.6, 8.0], [TX + 0.4, 6.0, TZ], 44],
      [CRASH, [0.5, 3.0, 13.5], [1.0, 3.0, 0], [-0.5, 3.2, 14], [0.5, 3.2, 0], 50],
      [CHOMP + 0.6, [-1.5, 3.2, 12.5], [-0.2, 3.4, 0], [-0.5, 3.4, 13], [-0.2, 3.4, 0], 48],
    ], 8.5, [[CRASH + 0.1, 0.22], [CHOMP, 0.35]]);
    return { flash: flash(t, CHOMP, '#ffffff', 0.18), still: 3.0, label: '' };
  };
}

export const BIG_WIN_SHOWS = {
  'curb-stomp': curbStomp,
  'wall-giant': wallGiant,
  'power-level': powerLevel,
  'haunted-hotel': longHall,
  'dinner-guest': dinnerGuest,
  'should-have-folded': shouldHaveFolded,
};
