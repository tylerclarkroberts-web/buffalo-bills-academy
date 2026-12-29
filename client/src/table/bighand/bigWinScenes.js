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
  S.sky(['#020204', '#07070b', '#14141a', '#26262c', '#3a3a40'], { stars: 90, clouds: 4 });
  S.lights({ sky: 0xbfc4d0, ground: 0x101014, hemi: 0.55, key: 0xdfe4f0, keyI: 0.7, rim: 0x9aa4c0, rimI: 0.9, from: [-6, 9, 4] });
  // wet asphalt with lane paint, and a paler concrete sidewalk beyond the curb
  S.ground((g, w, h) => {
    const R = rng(21); g.fillStyle = '#2a2a2e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const v = 30 + Math.floor(R() * 40); g.fillStyle = 'rgb(' + v + ',' + v + ',' + (v + 3) + ')'; g.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 2); }
  }, { repeat: 16, roughness: 0.35, metalness: 0.1 });
  const walk = box(90, 0.22, 7, mat(0x8a8a8e, { roughness: 0.9 }), 0, 0.11, -4.6, S.scene);
  const curb = box(90, 0.26, 0.28, mat(0xb4b4b8, { roughness: 0.85 }), 0, 0.13, -1.0, S.scene);
  // gutter line
  box(90, 0.01, 0.5, mat(0x1c1c20, { roughness: 0.3 }), 0, 0.006, -0.7, S.scene);
  // dashed centre line further down the road
  for (let i = -8; i <= 8; i++) box(1.4, 0.01, 0.16, mat(0xc8c8c0, { roughness: 0.8 }), i * 3.2, 0.006, 3.6, S.scene);
  // ranch houses across the sidewalk, dark with a few lit windows
  const R = rng(4);
  for (let i = -4; i <= 4; i++) {
    const x = i * 7.5 + (i % 2) * 0.6, w = 5.4, hgt = 2.6 + (Math.abs(i) % 2) * 0.3;
    box(w, hgt, 4, mat(0x4a4a50, { roughness: 0.9 }), x, hgt / 2, -10.4, S.scene);
    const roof = mesh(new THREE.CylinderGeometry(0.01, 3.4, 1.5, 4), mat(0x24242a, { roughness: 0.9 }), x, hgt + 0.7, -10.4, S.scene);
    roof.rotation.y = Math.PI / 4; roof.scale.z = 0.75; roof.scale.x = w / 4.6;
    box(0.9, 1.7, 0.08, mat(0x1a1a1e), x - 1.6, 0.85, -8.38, S.scene);
    for (const dx of [0.2, 1.7]) {
      const lit = R() < 0.45;
      box(1.0, 0.9, 0.06, lit ? glow(0xbdbdb6) : mat(0x16161a), x + dx, 1.6, -8.38, S.scene);
      box(0.06, 0.9, 0.07, mat(0x2a2a2e), x + dx, 1.6, -8.36, S.scene); box(1.0, 0.06, 0.07, mat(0x2a2a2e), x + dx, 1.6, -8.36, S.scene);
    }
    // lawn strip and a mailbox
    box(w + 1.2, 0.04, 1.6, mat(0x3c3c40, { roughness: 1 }), x, 0.24, -7.6, S.scene);
    if (i % 2 === 0) { cyl(0.04, 0.04, 0.9, mat(0x202024), x + 2.6, 0.67, -7.2, S.scene); box(0.42, 0.26, 0.24, mat(0x303036), x + 2.6, 1.2, -7.2, S.scene); }
  }
  // hedges
  for (const x of [-11, -3.5, 5, 12]) ball(0.7, mat(0x34343a, { roughness: 1 }), x, 0.7, -8.0, S.scene).scale.set(1.6, 0.8, 0.8);
  // the streetlight: a tall pole with a curved arm over the curb, and a hard pool of light
  const poleM = mat(0x1e1e22, { metalness: 0.6, roughness: 0.5 });
  const lamp = group(S.scene, 2.9, 0, -1.9);
  cyl(0.09, 0.14, 7.2, poleM, 0, 3.6, 0, lamp, 12);
  const arm = cyl(0.06, 0.06, 1.8, poleM, -0.8, 7.1, 0.3, lamp, 8); arm.rotation.z = HALF; arm.rotation.y = 0.3;
  const head = box(0.7, 0.18, 0.36, poleM, -1.65, 7.02, 0.55, lamp);
  const bulb = box(0.56, 0.04, 0.26, glow(0xffffff), -1.65, 6.92, 0.55, lamp);
  const flare = S.flare(0xffffff, 2.2, lamp); flare.position.set(-1.65, 6.9, 0.55);
  const spot = new THREE.SpotLight(0xffffff, 260, 22, 0.62, 0.55, 1.4);
  spot.position.set(-1.65, 6.9, 0.55); spot.target.position.set(-1.3, 0, 0.4); lamp.add(spot); lamp.add(spot.target);
  const cone = S.beam(0xffffff, 0.25, 3.4, 6.8, 0.09, lamp); cone.position.set(-1.65, 6.9, 0.55);
  const pool = mesh(new THREE.CircleGeometry(3.6, 40), new THREE.MeshBasicMaterial({ map: S.sparkTex, color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false }), -1.3, 0.012, 0.4, lamp);
  pool.rotation.x = -HALF; pool.scale.y = 0.8;
  // a parked sedan at the curb, far left, and a trash can on the sidewalk
  const car = group(S.scene, -7.2, 0, -0.1);
  const body = mat(0x55555c, { roughness: 0.3, metalness: 0.5 });
  box(4.2, 0.62, 1.8, body, 0, 0.62, 0, car);
  const cab = box(2.3, 0.6, 1.64, mat(0x1a1a20, { roughness: 0.15, metalness: 0.4 }), -0.2, 1.2, 0, car);
  for (const [x, z] of [[-1.35, 0.92], [1.35, 0.92], [-1.35, -0.92], [1.35, -0.92]]) { const wh = cyl(0.34, 0.34, 0.22, mat(0x0c0c0e), x, 0.34, z, car, 18); wh.rotation.x = HALF; }
  cyl(0.36, 0.32, 0.95, mat(0x3a3a40, { metalness: 0.5 }), 6.4, 0.7, -2.2, S.scene, 14);
  S.scene.fog = new THREE.Fog(0x0a0a0e, 16, 60);
  return { walk, curb };
}

/** Cartoon bird: two flapping wings and a body, circling. */
function bird(parent) {
  const g = group(parent), m = mat(0x18181c, { roughness: 0.8 });
  ball(0.09, m, 0, 0, 0, g).scale.set(1.6, 0.8, 0.8);
  const wings = [-1, 1].map((s) => { const w = group(g); const p = box(0.26, 0.02, 0.1, m, s * 0.16, 0, 0, w); return { w, s }; });
  g.flap = (t) => wings.forEach(({ w }) => { w.rotation.z = Math.sin(t * 22) * 0.8; });
  return g;
}

function curbStomp(S) {
  nightStreet(S);
  const hero = S.win[0], loser = S.lose[0];
  // everyone is in plain dark street clothes so the monochrome reads cleanly; faces stay the players' own
  [hero, ...S.lose, ...S.win.slice(1)].forEach((a, i) => { a.top.color.set([0x3a3a40, 0x5a5a60, 0x2a2a30][i % 3]); a.low.color.set(0x24242a); });
  const CX = -0.6; // where the loser ends up, at the curb under the light
  // pancake gag: while flattened, the loser is swapped for a flat cartoon cut-out of himself lying face up,
  // head toward the camera, limbs splayed, with his own avatar face squashed onto the cut-out.
  const cake = group(S.scene);
  {
    const c = document.createElement('canvas'); c.width = 512; c.height = 640;
    const g = c.getContext('2d');
    const shirt = '#' + loser.top.color.getHexString(), pants = '#' + loser.low.color.getHexString();
    const fill = (col) => { g.fillStyle = col; g.fill(); g.lineWidth = 9; g.strokeStyle = '#0b0b0e'; g.stroke(); };
    g.lineJoin = 'round'; g.lineCap = 'round';
    // legs and shoes (toward the bottom of the canvas)
    for (const sd of [-1, 1]) {
      g.beginPath(); g.moveTo(256 + sd * 40, 400); g.lineTo(256 + sd * 95, 560); g.lineWidth = 62; g.strokeStyle = '#0b0b0e'; g.stroke();
      g.lineWidth = 46; g.strokeStyle = pants; g.stroke();
      g.beginPath(); g.ellipse(256 + sd * 104, 585, 34, 26, sd * 0.3, 0, TAU); fill('#f1f1f4');
    }
    // arms flung out to the sides
    for (const sd of [-1, 1]) {
      g.beginPath(); g.moveTo(256 + sd * 90, 330); g.lineTo(256 + sd * 215, 290); g.lineWidth = 58; g.strokeStyle = '#0b0b0e'; g.stroke();
      g.lineWidth = 42; g.strokeStyle = shirt; g.stroke();
      g.beginPath(); g.arc(256 + sd * 228, 286, 30, 0, TAU); fill('#d9a47c');
    }
    // torso and hips
    g.beginPath(); g.ellipse(256, 360, 128, 118, 0, 0, TAU); fill(shirt);
    g.beginPath(); g.ellipse(256, 440, 112, 50, 0, 0, TAU); fill(pants);
    // head with the player's own face, squashed wide like a pancake
    g.beginPath(); g.ellipse(256, 170, 150, 140, 0, 0, TAU); fill('#d9a47c');
    const img = loser.person?.img;
    if (img) {
      g.save(); g.beginPath(); g.ellipse(256, 170, 142, 132, 0, 0, TAU); g.clip();
      g.translate(256, 170); g.scale(1.12, 0.86); g.drawImage(img, -136, -160, 272, 336); g.restore();
    }
    // cartoon dazed spiral eyes drawn over, so the flatten reads even on a tiny phone
    g.strokeStyle = '#111'; g.lineWidth = 6;
    for (const sd of [-1, 1]) {
      g.beginPath();
      for (let k = 0; k < 40; k++) { const a = k * 0.45, r = k * 0.55; const x = 256 + sd * 52 + Math.cos(a) * r, y = 160 + Math.sin(a) * r * 0.8; if (k) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = mesh(new THREE.PlaneGeometry(3.0, 3.75), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }), 0, 0.03, 0, cake);
    m.rotation.x = -HALF; m.rotation.z = Math.PI; m.renderOrder = 3; // head toward the camera
    cake.userData.cut = m;
  }
  cake.visible = false;
  const stars = group(S.scene);
  const starM = glow(0xffffff);
  const starList = Array.from({ length: 5 }, (_, i) => { const s = mesh(starGeo(0.17, 0.075), starM, 0, 0, 0, stars); s.userData.i = i; return s; });
  const birds = Array.from({ length: 3 }, () => bird(S.scene));
  const dust = S.burst({ count: 22, at: [CX, 0.15, 0.9], speed: 2.2, up: 1.1, gravity: 2.6, size: 0.07, shape: 'rock', colors: [0xbdbdbd, 0x8e8e8e, 0xd6d6d6], life: 0.8, seed: 9 });
  const ring = S.shockwave(0xffffff, 1.6);
  ring.position.set(CX, 0, 0.2);
  const words = fx(
    shout(S, 'NOWHERE TO FOLD', 'chrome', 0.4, 2.2, { y: 0.34, height: 0.11 }),
    shout(S, 'CURBSIDE SERVICE', 'chrome', 2.6, 4.2, { y: 0.34, height: 0.11 }),
    shout(S, 'BONK!', 'gold', 5.05, 6.2, { y: 0.36, height: 0.22, tilt: -0.12 }),
    shout(S, 'CURB STOMP', 'chrome', 7.0, 8.5, { y: 0.34, height: 0.15 }),
  );
  const TRIP = 1.6, LAND = 2.9, STEP = 3.3, RAISE = 4.3, BONK = 5.0, PEEL = 6.5;
  // slow-motion clock for the fall: the action crawls between TRIP and LAND
  return (t) => {
    // loser: backs toward the curb, trips, falls face-down in slow motion
    if (t < TRIP) {
      const k = span(t, 0, TRIP);
      loser.set({ ...stand(t), lean: -0.12, armL: [0.6, 0.7, 0.6], armR: [-0.6, 0.7, 0.6], headY: Math.sin(t * 4) * 0.5 }).put(lerp(1.2, CX + 0.2, k), 0, lerp(1.4, -0.2, k), Math.PI);
    } else if (t < LAND) {
      const k = smooth(span(t, TRIP, LAND));
      loser.set({ ...flail(t * 0.35), lean: 0.2 }).put(CX, 0, lerp(-0.2, -0.55, k), Math.PI, k * HALF * 0.98);
    } else {
      // face-down along the curb, head toward the sidewalk
      const flat = t >= BONK ? easeOut(span(t, BONK, BONK + 0.18)) : 0;
      const peel = easeOut(span(t, PEEL, PEEL + 1.0));
      const wob = t >= BONK && t < PEEL ? Math.sin((t - BONK) * 26) * 0.05 * (1 - span(t, BONK, PEEL)) : 0;
      if (peel < 1) {
        // lying face-down along the curb; from the BONK on, the pancake cut-out stands in for him and peels back up
        const up = peel;
        loser.set({ armL: [0, 1.5 * (1 - up), 0.1], armR: [0, 1.5 * (1 - up), 0.1], headX: -0.2 * up }).put(CX, 0.0, -0.55 + up * 0.25, Math.PI, HALF * 0.98 * (1 - smooth(up)));
      } else {
        loser.body.scale.set(1, 1, 1);
        loser.root.scale.set(1, 1, 1);
      }
      const pancaked = t >= BONK + 0.05 && peel < 1;
      cake.visible = pancaked;
      loser.root.visible = !pancaked;
      if (pancaked) {
        const pop = back(span(t, BONK + 0.05, BONK + 0.3));
        cake.position.set(CX, 0.0, 0.9);
        cake.scale.set(1.25 * pop * (1 + wob), 1, 1.25 * pop * (1 - wob));
      }
      if (peel >= 1) {
        const d = t - (PEEL + 1.0);
        loser.set({ ...stand(t), crouch: 0.25, lean: 0.1, armL: [0.2, 0.3, 1.9], armR: [-0.2, 0.3, 1.9], headZ: Math.sin(d * 5) * 0.35, headX: 0.1 }).put(CX, 0, -0.3, 0.3);
        loser.body.scale.set(1, 1, 1);
      }
    }
    loser.label(true, cake.visible ? 0.3 : 0.85);
    if (cake.visible) loser.plate && loser.plate.position.set(CX, 0.55, 1.2);

    // winner: strolls in from the right, stops beside the loser, raises a boot, one comedic stomp
    let hx = 4.6, hz = 0.9;
    if (t < STEP) {
      hero.set(stand(t)).put(hx, 0, hz, -1.2);
    } else if (t < RAISE) {
      const k = smooth(span(t, STEP, RAISE));
      const s = Math.sin(t * 5);
      hero.set({ lean: 0.08, armL: [s * 0.4, 0.15, 0.2], armR: [-s * 0.4, 0.15, 0.2], legL: [s * 0.5, 0.05, Math.max(0, -s) * 0.5], legR: [-s * 0.5, 0.05, Math.max(0, s) * 0.5] }).put(lerp(hx, CX + 1.05, k), 0, lerp(hz, -0.1, k), lerp(-1.2, -HALF, k));
    } else if (t < BONK) {
      const k = smooth(span(t, RAISE, BONK));
      hero.set({ lean: -0.1, crouch: 0.05, armL: [0.3, 1.2, 0.3], armR: [-0.3, 1.2, 0.3], legR: [-0.2, 0.1, 0], legL: [-1.9 * k, 0.2, 1.6 * k], headX: 0.25 }).put(CX + 1.05, 0, -0.1, -HALF);
    } else if (t < BONK + 0.5) {
      const k = span(t, BONK, BONK + 0.5);
      hero.set({ lean: 0.25, armL: [0.6, 0.9, 0.3], armR: [-0.4, 0.9, 0.3], legL: [-1.9 + 1.2 * easeIn(k), 0.2, 1.6 - 1.4 * k], legR: [0, 0.1, 0.2], headX: 0.3 }).put(CX + 1.05, 0, -0.1, -HALF);
    } else {
      const k = span(t, BONK + 0.5, 6.4);
      hero.set(t < 7.2 ? { ...stand(t), armL: [0.2, 0.25, 0.3], armR: [0.2, 0.25, 0.3], headX: 0.2 } : dance(t)).put(lerp(CX + 1.05, CX + 1.6, k), 0, lerp(-0.1, 0.6, k), lerp(-HALF, -0.4, k));
    }
    hero.label(true, 0.95);

    // other losers watch from the sidewalk, hands on heads; co-winners stay back by the car
    S.lose.slice(1).forEach((a, i) => {
      a.set(t > BONK ? { ...panic(t * 0.5, i), armL: [0.2, 2.4, 2.4], armR: [0.2, 2.4, 2.4] } : { ...stand(t, i), armL: [0.1, 0.4, 0.4] }).put(-3.6 - i * 1.3, 0.22, -1.9 - (i % 2) * 0.4, 0.35);
      a.label(true, 0.85);
    });
    S.win.slice(1).forEach((a, i) => { a.set(t > BONK + 0.4 ? cheer(t, i) : stand(t, i)).put(-5.2 - i * 1.1, 0, 2.2, 0.6); a.label(true, 0.9); });

    // impact: dust puff, ring, stars and birds circling the dazed head
    dust.draw(t >= BONK ? t - BONK : -1);
    ring.draw(span(t, BONK, BONK + 0.7));
    const dizzy = t >= BONK + 0.1 && t < PEEL + 1.0;
    stars.visible = dizzy;
    if (dizzy) {
      const headY = t < PEEL ? 0.45 : lerp(0.45, 2.25, span(t, PEEL, PEEL + 1.0));
      const headZ = t < PEEL ? -1.25 : -0.3;
      starList.forEach((s, i) => {
        const a = t * 3.2 + (i / starList.length) * TAU;
        s.position.set(CX + Math.cos(a) * 0.62, headY + 0.25 + Math.sin(a * 2) * 0.06, headZ + Math.sin(a) * 0.4);
        s.rotation.set(0, -a, t * 4 + i);
        const pop = back(span(t, BONK + 0.1, BONK + 0.4));
        s.scale.setScalar(pop * (1 - span(t, PEEL + 0.6, PEEL + 1.0)));
      });
    }
    birds.forEach((b, i) => {
      const on = t >= BONK + 0.3 && t < PEEL + 0.9;
      b.visible = on;
      if (!on) return;
      const a = t * 2.6 + (i / 3) * TAU;
      const hy = t < PEEL ? 0.9 : lerp(0.9, 2.6, span(t, PEEL, PEEL + 1.0));
      b.position.set(CX + Math.cos(a) * 1.0, hy + Math.sin(t * 3 + i) * 0.1, (t < PEEL ? -1.25 : -0.3) + Math.sin(a) * 0.6);
      b.rotation.y = -a; b.flap(t + i);
    });
    words(t);
    shoot(S, t, [
      [0, [5.5, 2.2, 8.5], [0, 1.3, -1.5], [4.2, 1.9, 7.6], [-0.2, 1.2, -1.2], 46],
      [TRIP, [2.6, 0.9, 5.2], [CX, 0.9, -0.4], [1.8, 0.7, 4.6], [CX, 0.5, -0.6], 44, 0.04],
      [STEP, [-3.8, 1.4, 6.2], [0.4, 1.2, -0.4], [-2.6, 1.2, 5.4], [0.2, 1.1, -0.5], 46],
      [RAISE, [1.9, 0.55, 4.4], [CX + 0.2, 1.0, -0.4], [1.5, 0.5, 4.0], [CX + 0.2, 0.8, -0.5], 42],
      [BONK + 0.35, [-1.0, 5.6, 4.6], [CX, 0.0, -0.2], [-0.7, 5.9, 4.9], [CX, 0.0, -0.2], 46],
      [PEEL + 0.6, [2.2, 1.8, 6.0], [CX + 0.4, 1.3, -0.3], [1.2, 2.0, 6.6], [CX + 0.4, 1.3, -0.3], 46],
    ], 8.5, [[BONK, 0.32]]);
    return { flash: flash(t, BONK, '#ffffff', 0.22), still: 5.9, label: '' };
  };
}

/* ====================================================================================================== */
/* THE WALL GIANT: anime-war drama. A huge stone city wall, panicking townsfolk, the winner zipping about on  */
/* grappling cables, a goofy giant face rising over the wall, the title card, and the giant snatches the pot. */
/* The giant is our own design: a round, rosy, moustachioed showman in a tall cowboy hat.                     */
/* ====================================================================================================== */

function walledCity(S) {
  S.sky(['#1d3f7a', '#4f7fc0', '#9fc3e6', '#f3d9a8', '#ffe9c4'], { clouds: 16 });
  S.lights({ sky: 0xdfeeff, ground: 0x4a4030, key: 0xfff0d0, keyI: 2.2, rim: 0xffc080, rimI: 1.6, from: [-6, 12, 8] });
  S.ground((g, w, h) => {
    const R = rng(6); g.fillStyle = '#8d8478'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 24) for (let x = 0; x < w; x += 36) {
      const o = (y / 24) % 2 ? 18 : 0;
      g.fillStyle = ['#9a9084', '#847b70', '#a39a8c'][Math.floor(R() * 3)];
      g.fillRect(x + o + 1, y + 1, 34, 22);
    }
  }, { repeat: 12, roughness: 0.9, metalness: 0 });
  const stoneTex = canvasTex(256, 256, (g) => {
    const R = rng(9); g.fillStyle = '#6e675c'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) for (let x = -32; x < 256; x += 64) {
      const o = (y / 32) % 2 ? 32 : 0;
      const v = 120 + Math.floor(R() * 40);
      g.fillStyle = 'rgb(' + v + ',' + (v - 8) + ',' + (v - 22) + ')';
      g.fillRect(x + o + 2, y + 2, 60, 28);
    }
  });
  stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping; stoneTex.repeat.set(10, 2.2);
  const stone = mat(0xffffff, { map: stoneTex, roughness: 0.95, metalness: 0 });
  const WALL_H = 11, WALL_Z = -7;
  const wall = box(80, WALL_H, 3, stone, 0, WALL_H / 2, WALL_Z, S.scene);
  // battlements
  for (let i = -16; i <= 16; i++) box(1.4, 1.3, 3.2, stone, i * 2.5, WALL_H + 0.65, WALL_Z, S.scene);
  box(80, 0.5, 3.8, mat(0x8a8070, { roughness: 0.9 }), 0, WALL_H + 0.1, WALL_Z, S.scene);
  // town inside: timber houses with steep roofs in front of the wall
  for (const [x, w, h, c] of [[-9.5, 3.6, 3.2, 0xc9b28a], [-5.8, 2.8, 4.2, 0xb89a72], [6.2, 3.2, 3.8, 0xc4a67e], [10, 3.8, 3.0, 0xb3946c]]) {
    box(w, h, 3, mat(c, { roughness: 0.85 }), x, h / 2, -3.6, S.scene);
    const roof = mesh(new THREE.CylinderGeometry(0.01, w * 0.78, 1.8, 4), mat(0x7a3a2a, { roughness: 0.8 }), x, h + 0.9, -3.6, S.scene);
    roof.rotation.y = Math.PI / 4;
    for (const dx of [-w * 0.25, w * 0.25]) box(0.6, 0.7, 0.06, glow(0x3a4a6a), x + dx, h * 0.55, -2.08, S.scene);
    for (let k = 0; k < 3; k++) box(0.12, h, 0.05, mat(0x4a3020), x - w / 2 + (k + 0.5) * w / 3, h / 2, -2.08, S.scene);
  }
  // tall anchor towers the hero's cables hook onto
  const anchors = [];
  for (const x of [-12.5, 12.5]) {
    box(2.2, 15, 2.2, stone, x, 7.5, -5.2, S.scene);
    mesh(new THREE.ConeGeometry(1.9, 2.6, 4), mat(0x3d4f6a, { roughness: 0.7 }), x, 16.3, -5.2, S.scene).rotation.y = Math.PI / 4;
    anchors.push(new THREE.Vector3(x, 14.2, -4.0));
  }
  S.scene.fog = new THREE.Fog(0xe8d6b0, 40, 120);
  return { wall, anchors, WALL_H, WALL_Z };
}

/** Our giant: round head, big nose, rosy cheeks, handlebar moustache, tall cream cowboy hat with a gold band. */
function giantShowman(S) {
  const g = group(S.scene, 1.5, -16, -12.5);
  const skin = mat(0xe8b08a, { roughness: 0.6 }), blush = mat(0xd8705a, { roughness: 0.7 });
  const hair = mat(0x5a3420, { roughness: 0.8 });
  const head = ball(3.2, skin, 0, 0, 0, g); head.scale.set(1, 1.08, 0.92);
  // ears
  for (const s of [-1, 1]) ball(0.7, skin, s * 3.15, -0.2, 0, g).scale.set(0.5, 1, 0.8);
  // eyes: big whites with dark pupils, heavy brows
  for (const s of [-1, 1]) {
    const white = ball(0.78, mat(0xfbf8f0, { roughness: 0.3 }), s * 1.2, 0.55, 2.62, g); white.scale.z = 0.45;
    ball(0.36, glow(0x1a120c), s * 1.1, 0.5, 2.95, g).scale.z = 0.4;
    ball(0.12, glow(0xffffff), s * 1.0, 0.66, 3.08, g);
    const brow = box(1.7, 0.32, 0.3, hair, s * 1.25, 1.65, 2.75, g); brow.rotation.z = s * 0.18;
    ball(0.62, blush, s * 2.05, -0.55, 2.45, g).scale.set(1, 0.6, 0.3);
  }
  const nose = ball(0.72, mat(0xdc9a74, { roughness: 0.6 }), 0, -0.25, 3.05, g); nose.scale.set(0.85, 1.1, 1);
  // handlebar moustache
  for (const s of [-1, 1]) {
    const m = ball(0.9, hair, s * 0.95, -1.25, 2.75, g); m.scale.set(1.25, 0.38, 0.4); m.rotation.z = s * 0.25;
    const curl = mesh(new THREE.TorusGeometry(0.32, 0.13, 8, 16, Math.PI * 1.4), hair, s * 2.05, -1.0, 2.7, g); curl.rotation.z = s > 0 ? -0.6 : Math.PI + 0.6;
  }
  // grin with big square cartoon teeth (a smile, not injury)
  const mouth = ball(1.35, mat(0x5a1a1a, { roughness: 0.6 }), 0, -2.05, 2.55, g); mouth.scale.set(1.15, 0.55, 0.3);
  box(2.2, 0.42, 0.12, mat(0xfffbef, { roughness: 0.4 }), 0, -1.82, 2.92, g);
  // sideburns and the hat
  for (const s of [-1, 1]) box(0.5, 1.8, 0.5, hair, s * 2.95, 0.3, 1.2, g);
  const hat = group(g, 0, 3.0, -0.2);
  const felt = mat(0xe9dcc0, { roughness: 0.75 }), band = mat(0xc89a2a, { metalness: 0.6, roughness: 0.35 });
  const brim = cyl(5.2, 5.2, 0.22, felt, 0, 0, 0, hat, 40); brim.scale.z = 0.86;
  for (const s of [-1, 1]) { const edge = cyl(5.2, 5.2, 0.22, felt, 0, 0, 0, hat, 40); edge.scale.set(0.55, 1, 0.86); edge.position.x = s * 3.2; edge.rotation.z = s * -0.18; edge.position.y = 0.35; }
  cyl(2.3, 2.6, 3.6, felt, 0, 1.9, 0, hat, 32).scale.z = 0.86;
  cyl(2.62, 2.62, 0.6, band, 0, 0.45, 0, hat, 32).scale.z = 0.87;
  // shoulders and collar rising behind the wall later
  const coat = mat(0x5b2a6e, { roughness: 0.6 });
  const shoulders = ball(4.6, coat, 0, -5.2, -0.6, g); shoulders.scale.set(1.5, 0.7, 0.8);
  box(2.2, 1.2, 0.3, mat(0xf4efe2), 0, -3.9, 2.4, g);
  const tie = mesh(new THREE.ConeGeometry(0.45, 1.8, 4), mat(0xb0202a), 0, -5.0, 2.6, g); tie.rotation.x = Math.PI;
  // arms and huge hands, hidden until the snatch
  const arms = [-1, 1].map((s) => {
    const sh = group(g, s * 5.6, -5.0, 0.2);
    const upper = cyl(0.95, 1.1, 5.2, coat, 0, -2.6, 0, sh, 14);
    const fore = group(sh, 0, -5.2, 0);
    cyl(0.8, 0.95, 4.6, coat, 0, -2.3, 0, fore, 14);
    const hand = group(fore, 0, -4.9, 0);
    ball(1.25, skin, 0, 0, 0, hand).scale.set(1, 0.8, 0.9);
    for (let f = 0; f < 4; f++) { const fg = cyl(0.26, 0.3, 1.5, skin, (f - 1.5) * 0.55, -0.6, 0.7, hand, 8); fg.rotation.x = 0.9; }
    ball(0.45, skin, -s * 1.1, -0.2, 0.5, hand);
    return { sh, fore, hand, s };
  });
  return { g, arms, head };
}

/** Cable from a hook point to the hero's hip, drawn as a thin stretched cylinder. */
function cable(parent) {
  const m = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 6), mat(0x202028, { metalness: 0.6 }), 0, 0, 0, parent);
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
  // hero's gear: leather harness straps and hip canisters, plain and original (no insignia)
  const leather = mat(0x4a2e1c, { roughness: 0.6 });
  for (const s of [-1, 1]) { const st = box(0.1, 0.75, 0.03, leather, s * 0.14, 0.36, 0.21, hero.torso); st.rotation.z = s * 0.35; }
  box(0.62, 0.08, 0.42, leather, 0, 0.02, 0, hero.hips);
  for (const s of [-1, 1]) cyl(0.09, 0.09, 0.36, chrome(0xb8bcc4), s * 0.36, -0.05, -0.05, hero.hips, 10);
  const cables = [cable(S.scene), cable(S.scene)];
  const hip = new THREE.Vector3();
  // townsfolk: the losers, plus a few extras
  const folk = S.lose;
  const pot = group(S.scene, 0.2, 0, 2.2);
  const cols = [0xd8202a, 0x1f3fa8, 0x1a1a1a, 0xf4f4f4, 0x1f8a3a, 0xffd23f];
  for (let s = 0; s < 6; s++) for (let k = 0; k < 8; k++) cyl(0.22, 0.22, 0.065, mat(cols[(s + k) % cols.length], { roughness: 0.35 }), Math.cos(s * 1.05) * 0.55, 0.035 + k * 0.067, Math.sin(s * 1.05) * 0.55, pot, 18);
  const rubble = S.burst({ count: 70, at: [1.5, 10.5, -5.5], speed: 4, up: 2, gravity: 9, size: 0.35, shape: 'rock', colors: [0x8a8070, 0x6e675c, 0xa39884], life: 2.2, seed: 2 });
  const steam = S.burst({ count: 60, at: [1.5, 11, -9], speed: 2.5, up: 3.5, gravity: -0.5, size: 0.5, shape: 'rock', colors: [0xf0ece4, 0xd8d4cc], life: 2.6, seed: 7 });
  const chips = S.burst({ count: 80, at: [0.2, 1, 2.2], speed: 3, up: 4, gravity: 6, size: 0.14, colors: cols, life: 1.6 });
  // speed lines pinned to the camera while the hero zips
  const lines = group(S.camera);
  const lineM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false });
  const R = rng(3);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU + R() * 0.1, r0 = 0.55 + R() * 0.2;
    const l = mesh(new THREE.PlaneGeometry(0.012 + R() * 0.012, 0.5 + R() * 0.6), lineM, Math.cos(a) * (r0 + 0.4), Math.sin(a) * (r0 + 0.4) * 0.7, -2, lines);
    l.rotation.z = a - HALF; l.renderOrder = 60;
  }
  const words = fx(
    shout(S, 'THE WALL STANDS!', 'chrome', 0.3, 1.9, { y: 0.35, height: 0.12 }),
    shout(S, 'SOMETHING IS COMING...', 'chrome', 2.4, 4.0, { y: 0.35, height: 0.1 }),
    shout(S, 'GUESS WHO CLEARED THE WALL', 'fire', 5.7, 7.0, { y: -0.3, height: 0.16 }),
    shout(S, 'POT: SNATCHED', 'gold', 7.6, 8.5, { y: 0.34, height: 0.14 }),
  );
  const RISE = 3.4, FALL = 5.4, SNATCH = 7.0;
  const heroPath = (t) => {
    // swings in a wide arc across the town, cables alternating anchors
    const k = t * 1.35;
    return [Math.sin(k) * (S.aspect < 1 ? 4.2 : 7.5), 4.2 + Math.cos(k * 2) * 1.6 + 1.2, 0.5 + Math.cos(k) * 2.2];
  };
  return (t) => {
    // giant rises slowly from behind the wall
    const rise = smooth(span(t, RISE, FALL + 0.2));
    giant.g.position.y = lerp(-18, 16.6, rise) - easeIn(span(t, SNATCH + 0.6, 8.5)) * 1.2;
    giant.g.rotation.y = Math.sin(t * 0.6) * 0.05;
    giant.g.rotation.x = lerp(0.12, -0.05, rise);
    // townsfolk panic once the hat shows
    const scared = t > RISE + 0.6;
    folk.forEach((a, i) => {
      const x0 = (i - (folk.length - 1) / 2) * 1.7 - 1.5;
      if (!scared) a.set({ ...stand(t, i), headX: -0.35 }).put(x0, 0, 1.2 + (i % 2) * 0.8, Math.PI);
      else {
        const k = span(t, RISE + 0.6 + i * 0.1, 8.5);
        const s = Math.sin(t * 14 + i);
        const dir = i % 2 ? 1 : -1;
        a.set({ lean: 0.3, armL: [s * 1.3, 0.6, 1.5], armR: [-s * 1.3, 0.6, 1.5], legL: [s, 0.1, Math.max(0, -s) * 1.2], legR: [-s, 0.1, Math.max(0, s) * 1.2], hipsY: Math.abs(s) * 0.1 }).put(x0 + dir * k * 6.5, 0, 1.2 + (i % 2) * 0.8 + Math.sin(k * 6 + i) * 0.4, dir * HALF);
      }
      a.label(true, 0.85);
    });
    // hero: zips on cables until the reveal, then lands and stares up
    const zip = t < FALL;
    if (zip) {
      const [x, y, z] = heroPath(t);
      const vx = Math.cos(t * 1.35);
      hero.set({ lean: 0.5, armL: [2.4, 0.5, 0.4], armR: [2.4, 0.5, 0.4], legL: [-0.6, 0.1, 0.9], legR: [-0.2, 0.1, 0.4] }).put(x, y, z, vx > 0 ? HALF : -HALF, 0, -vx * 0.35);
      hero.hips.getWorldPosition(hip);
      const anchor = cables.map((_, i) => city.anchors[(Math.floor(t * 1.35 / Math.PI) + i) % 2]);
      cables.forEach((c, i) => { c.visible = true; c.to(anchor[i], hip.clone().add(new THREE.Vector3(i ? 0.3 : -0.3, 0, 0))); });
    } else {
      cables.forEach((c) => { c.visible = false; });
      const k = easeOut(span(t, FALL, FALL + 0.6));
      const [x, y, z] = heroPath(FALL);
      hero.set(t < SNATCH ? { ...stand(t), headX: -0.6, armL: [0.2, 0.5, 0.3], armR: [0.2, 0.5, 0.3] } : { ...panic(t * 0.4), headX: -0.4 }).put(lerp(x, -3.2, k), lerp(y, 0, easeIn(k)), lerp(z, 3.0, k), 0.2);
    }
    hero.label(true, 0.9);
    S.win.slice(1).forEach((a, i) => { a.set(scared ? panic(t * 0.5, i) : stand(t, i)).put(4.5 + i * 1.2, 0, 3.4, 0); a.label(true, 0.85); });
    lineM.opacity = zip && t > 0.6 ? 0.55 * Math.min(1, Math.abs(Math.cos(t * 1.35)) * 1.6) : 0;
    lines.scale.x = S.aspect < 1 ? 0.7 : 1.4;
    rubble.draw(t >= FALL ? t - FALL : -1);
    steam.draw(t >= RISE + 0.4 ? t - RISE - 0.4 : -1);
    // the snatch: right arm reaches over the wall and scoops the pot
    const [ra, la] = [giant.arms[1], giant.arms[0]];
    const reach = easeOut(span(t, SNATCH - 0.4, SNATCH + 0.5));
    const lift = easeIn(span(t, SNATCH + 0.6, 8.5));
    ra.sh.rotation.set(lerp(0.1, -2.35, reach) + lift * 0.9, 0, -0.25 + reach * 0.1);
    ra.fore.rotation.x = lerp(-0.2, -0.55, reach) + lift * 0.6;
    la.sh.rotation.set(0.1, 0, 0.35); la.fore.rotation.x = -0.3;
    if (t > SNATCH + 0.45) {
      pot.position.set(lerp(0.2, 2.6, lift), lerp(0, 12.5, lift), lerp(2.2, -6.5, lift));
      pot.rotation.z = lift * 0.4;
    }
    pot.visible = t < 8.35;
    chips.draw(t >= SNATCH + 0.45 && t < SNATCH + 1.2 ? t - SNATCH - 0.45 : -1);
    words(t);
    shoot(S, t, [
      [0, [0, 3.0, 16], [0, 6.5, -7], [1.5, 3.4, 14.5], [0, 7, -7], 50],
      [1.9, [-4, 2.2, 9], [0, 5, -4], [3.5, 3.0, 9.5], [0, 6, -5], 52],
      [RISE, [0, 1.6, 13], [1.5, 9, -9], [0, 2.2, 14], [1.5, 12, -10], 50],
      [FALL, [-2, 4.0, 17], [1.5, 8.5, -9], [1, 4.4, 18], [1.5, 9, -9], 52],
      [SNATCH - 0.3, [3.5, 3.6, 14], [1.0, 6.0, -3], [2.0, 4.0, 15], [1.5, 6.5, -3], 50],
    ], 8.5, [[FALL, 0.45], [SNATCH + 0.45, 0.2]]);
    return { flash: flash(t, FALL, '#fff4e0', 0.3), still: 6.3, label: '' };
  };
}

/* ====================================================================================================== */
/* POWER LEVEL: shonen power-up. The winner screams, the ground cracks, rocks float, a flaming aura rises,   */
/* and an original handheld reader (a chunky brass prospector's gauge with a round dial) counts the pot up,  */
/* overloads and bursts. The avatar keeps its own hair and clothes.                                          */
/* ====================================================================================================== */

function mesaNight(S) {
  S.sky(['#05030f', '#140a2e', '#2c1250', '#5a1e5a', '#8a2a4a'], { stars: 160 });
  S.lights({ sky: 0x8a7ad0, ground: 0x201428, hemi: 0.7, key: 0xd8d0ff, keyI: 1.4, rim: 0xff8a3a, rimI: 2.2 });
  S.ground((g, w, h) => {
    const R = rng(15); g.fillStyle = '#4a3428'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) { g.fillStyle = ['#3a281e', '#5a4030', '#2e2018', '#664838'][i % 4]; g.fillRect(R() * w, R() * h, 2 + R() * 6, 2 + R() * 4); }
  }, { repeat: 10, roughness: 0.95, metalness: 0 });
  for (const [x, w, h, z] of [[-24, 9, 7, -38], [22, 11, 8, -42], [-6, 6, 4, -48], [8, 7, 5, -46]]) {
    mesh(new THREE.CylinderGeometry(w * 0.75, w, h, 7), mat(0x3a2230, { flatShading: true, roughness: 0.9 }), x, h / 2, z, S.scene);
    mesh(new THREE.CylinderGeometry(w * 0.6, w * 0.78, 0.8, 7), mat(0x4a2c38, { flatShading: true }), x, h + 0.3, z, S.scene);
  }
  S.scene.fog = new THREE.Fog(0x2a1240, 24, 90);
}

/** Flame tongue: a cone with additive glow. */
function auraFlames(S, parent) {
  const g = group(parent);
  const cols = [0xfff0a0, 0xffb020, 0xff6a10, 0xff3a6a];
  const flames = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU, r = 0.75 + (i % 3) * 0.18;
    const m = new THREE.MeshBasicMaterial({ color: cols[i % cols.length], transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
    const f = mesh(new THREE.ConeGeometry(0.28 + (i % 2) * 0.1, 1.6 + (i % 4) * 0.35, 7, 1, true), m, Math.cos(a) * r, 1.0, Math.sin(a) * r, g);
    f.castShadow = false;
    flames.push({ f, a, i });
  }
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.25, 3.4, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
  core.position.y = 1.7; g.add(core);
  const halo = S.sprite(0xffb040, 6, g); halo.position.y = 1.6;
  g.draw = (t, k) => {
    g.visible = k > 0;
    flames.forEach(({ f, a, i }) => {
      const flick = 0.8 + Math.sin(t * 17 + i * 1.7) * 0.2 + Math.sin(t * 29 + i) * 0.08;
      f.scale.set(k, k * flick * 1.3, k);
      f.position.y = 0.4 + f.scale.y * 0.8;
      f.rotation.z = Math.sin(t * 9 + i) * 0.12 - Math.cos(a) * 0.18;
      f.rotation.x = Math.sin(a) * 0.18;
      f.material.opacity = 0.75 * k;
    });
    core.scale.set(k, k, k); core.material.opacity = 0.22 * k; core.rotation.y = t * 1.5;
    halo.material.opacity = 0.55 * k; halo.scale.setScalar(6 * k);
  };
  return g;
}

/** Cracks: dark jagged strips radiating from the hero, growing outward. */
function cracks(parent) {
  const g = group(parent, 0, 0.015, 0);
  const R = rng(8), strips = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU + R() * 0.4;
    const arm = group(g); arm.rotation.y = a;
    const len = 2.5 + R() * 3;
    const segs = [];
    let z = 0.6, x = 0;
    for (let k = 0; k < 5; k++) {
      const l = len / 5;
      const s = mesh(new THREE.PlaneGeometry(0.08 + (5 - k) * 0.025, l), glow(0x0a0610, { side: THREE.DoubleSide }), x, 0, z + l / 2, arm);
      s.rotation.x = -HALF; s.castShadow = false;
      const gl = mesh(new THREE.PlaneGeometry(0.03, l), glow(0xffa040, { transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), x, 0.004, z + l / 2, arm);
      gl.rotation.x = -HALF; gl.castShadow = false;
      segs.push(s, gl);
      z += l * 0.95; x += (R() - 0.5) * 0.5;
    }
    strips.push({ arm, segs, delay: R() * 0.3 });
  }
  g.draw = (k, t) => {
    g.visible = k > 0;
    strips.forEach(({ arm, segs, delay }) => {
      const kk = clamp((k - delay) / (1 - delay));
      arm.scale.z = Math.max(0.001, kk);
      segs.forEach((s, j) => { if (j % 2) s.material.opacity = 0.5 + Math.sin(t * 20 + j) * 0.3; });
    });
  };
  return g;
}

/** Original handheld reader: a chunky brass prospector's gauge, round dial with a needle, rivets, stub antenna. */
function powerGauge(S) {
  const g = group(S.camera);
  const brass = chrome(0xc8963e, { roughness: 0.35 }), dark = mat(0x2a2420, { roughness: 0.5 });
  const body = box(1.5, 1.05, 0.42, brass, 0, 0, 0, g);
  box(1.62, 0.16, 0.46, dark, 0, 0.5, 0, g);
  for (const [x, y] of [[-0.66, -0.44], [0.66, -0.44], [-0.66, 0.4], [0.66, 0.4]]) ball(0.05, chrome(0xf0d890), x, y, 0.22, g);
  // round dial
  const dialTex = canvasTex(256, 256, (c) => {
    c.fillStyle = '#f4ecd2'; c.beginPath(); c.arc(128, 128, 124, 0, TAU); c.fill();
    c.strokeStyle = '#3a2a10'; c.lineWidth = 6;
    for (let i = 0; i <= 20; i++) {
      const a = Math.PI * 0.75 + (i / 20) * Math.PI * 1.5;
      const r0 = i % 5 ? 92 : 80;
      c.beginPath(); c.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0); c.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108); c.stroke();
    }
    c.fillStyle = '#b0202a'; c.beginPath(); c.arc(128, 128, 12, 0, TAU); c.fill();
  });
  cyl(0.42, 0.42, 0.08, dark, -0.28, 0.02, 0.22, g, 32).rotation.x = HALF;
  const face = mesh(new THREE.CircleGeometry(0.38, 32), new THREE.MeshBasicMaterial({ map: dialTex, toneMapped: false }), -0.28, 0.02, 0.27, g);
  const needle = box(0.03, 0.32, 0.02, glow(0xc01020), -0.28, 0.02, 0.29, g); needle.geometry.translate(0, 0.15, 0);
  // readout screen
  const screenCanvas = document.createElement('canvas'); screenCanvas.width = 256; screenCanvas.height = 160;
  const screenTex = new THREE.CanvasTexture(screenCanvas); screenTex.colorSpace = THREE.SRGBColorSpace;
  box(0.62, 0.46, 0.04, dark, 0.36, 0.04, 0.22, g);
  mesh(new THREE.PlaneGeometry(0.56, 0.4), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }), 0.36, 0.04, 0.245, g);
  // stub antenna with a blinking bulb, side grip
  cyl(0.025, 0.025, 0.5, dark, 0.55, 0.8, 0, g, 8);
  const bulb = ball(0.08, glow(0xff3030), 0.55, 1.08, 0, g);
  box(0.22, 0.7, 0.3, dark, -0.86, -0.1, 0, g);
  let last = '';
  g.setReading = (value, warn, mode = 'count') => {
    const txt = Math.round(value).toLocaleString('en-US');
    const key = txt + warn + mode;
    if (key === last) return;
    last = key;
    const c = screenCanvas.getContext('2d');
    c.fillStyle = warn ? '#3a0808' : '#0c2414'; c.fillRect(0, 0, 256, 160);
    c.fillStyle = warn ? '#ff5a4a' : '#7dff8a'; c.textAlign = 'center';
    if (mode === 'error') {
      c.font = 'bold 34px monospace'; c.fillText('ERROR:', 128 + (warn ? 6 : 0), 66);
      c.font = 'bold 40px monospace'; c.fillText('TOO STACKED', 128 - (warn ? 6 : 0), 118);
    } else if (mode === 'reading') {
      c.font = 'bold 34px monospace'; c.fillText('READING…', 128, 60);
      c.font = 'bold 46px monospace'; c.fillText('$' + txt, 128, 118);
    } else {
      c.font = 'bold 30px monospace'; c.fillText('POT', 128, 44);
      c.font = 'bold 52px monospace'; c.fillText('$' + txt, 128, 112);
    }
    if (warn) { c.fillStyle = 'rgba(255,255,255,.18)'; for (let y = 8; y < 160; y += 14) c.fillRect(0, y, 256, 3); }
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
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + R() * 0.3, d = 1.8 + R() * 2.6;
    const r = mesh(new THREE.DodecahedronGeometry(0.18 + R() * 0.32, 0), mat(0x5a4436, { flatShading: true, roughness: 0.9 }), Math.cos(a) * d, 0.2, Math.sin(a) * d, S.scene);
    rocks.push({ r, y0: 0.2, h: 1.2 + R() * 3.2, ph: R() * TAU, spin: R() * 2 });
  }
  const bolts = [];
  const boltM = new THREE.MeshBasicMaterial({ color: 0xfff6c0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  for (let i = 0; i < 7; i++) {
    const pts = [];
    for (let k = 0; k <= 6; k++) pts.push(new THREE.Vector3((k % 2 ? 0.18 : -0.18) * (k === 0 || k === 6 ? 0 : 1), k * 0.45, 0));
    const b = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.035, 5), boltM, 0, 0, 0, S.scene);
    b.castShadow = false; bolts.push(b);
  }
  const column = S.beam(0xffc050, 0.6, 2.2, 26, 0.0);
  column.position.set(0, 26, 0);
  const gauge = powerGauge(S);
  const smoke = S.burst({ count: 34, at: [0, 0, 0], speed: 0.9, up: 0.7, gravity: -0.2, size: 0.11, shape: 'rock', colors: [0xd8d8d8, 0xaaaaaa, 0x8c8c8c, 0xeeeeee], life: 1.3 });
  const puff = S.sprite(0xe8e8e8, 0.9); puff.material.blending = THREE.NormalBlending; puff.material.depthWrite = false;
  const sparks = S.burst({ count: 50, at: [0, 0, 0], speed: 4, up: 2, gravity: 5, size: 0.08, shape: 'spark', colors: [0xffe080, 0xffa020, 0xffffff], life: 0.9 });
  const target = Number(String(S.pot || '').replace(/[^0-9.]/g, '')) || 9001;
  const words = fx(
    shout(S, 'POWERING UP...', 'chrome', 0.3, 1.8, { y: 0.36, height: 0.11 }),
    shout(S, 'HAAAAAH!', 'fire', 2.0, 3.8, { y: 0.36, height: 0.2 }),
    shout(S, 'READING… ERROR: TOO STACKED', 'fire', 6.55, 8.5, { y: 0.35, height: 0.12 }),
  );
  const POWER = 1.8, PEAK = 4.2, POP = 6.3;
  const cam = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3();
  return (t) => {
    const power = smooth(span(t, POWER, PEAK));
    const shake = t > POWER && t < POP ? 0.03 + power * 0.05 : 0;
    hero.set(t < POWER ? { ...stand(t), crouch: 0.1 } : t < POP + 0.3 ? { ...flex(t), crouch: 0.18, headX: -0.45, lean: -0.12 } : dance(t))
      .put(Math.sin(t * 60) * shake, 0, 0, 0);
    hero.label(t < POWER || t > POP, 0.95);
    aura.position.set(0, 0, 0);
    aura.draw(t, power * (t > POP + 0.6 ? 1 - span(t, POP + 0.6, 8.0) * 0.5 : 1));
    cr.draw(easeOut(span(t, POWER + 0.2, PEAK)), t);
    rocks.forEach(({ r, h, ph, spin }) => {
      const k = easeOut(span(t, POWER + 0.3 + (ph % 0.6), PEAK + 0.6));
      r.position.y = lerp(0.2, h, k) + (k >= 1 ? Math.sin(t * 2 + ph) * 0.15 : 0);
      r.rotation.set(t * spin, t * spin * 0.7, 0);
    });
    bolts.forEach((b, i) => {
      const on = power > 0.3 && t < POP + 0.4 && Math.sin(t * 23 + i * 2.3) > 0.1;
      b.visible = on;
      const a = (i / 7) * TAU + Math.floor(t * 8) * 0.7;
      b.position.set(Math.cos(a) * 1.3, 0.2 + (i % 3) * 0.6, Math.sin(a) * 1.3);
      b.rotation.y = -a;
    });
    column.material.opacity = 0.16 * power * (t < 8.2 ? 1 : 0);
    // losers blown back, sitting dazed at the edge; co-winners cheer
    S.lose.forEach((a, i) => {
      const x0 = (i - (S.lose.length - 1) / 2) * 1.6;
      const side = x0 >= 0 ? 1 : -1;
      const k = easeOut(span(t, PEAK - 0.4, PEAK + 0.8));
      if (k <= 0) a.set({ ...stand(t, i), headX: -0.2 }).put(x0 * 0.8 + side * 2.6, 0, -2.2, 0.2 * -side);
      else a.set({ armL: [0.3, 1.2, 0.3], armR: [0.3, 1.2, 0.3], legL: [-1.3, 0.2, 0], legR: [-1.3, 0.2, 0], lean: -0.5 }).put(x0 * 0.8 + side * (2.6 + k * 2.4), 0, -2.2 - k * 1.6, 0, -k * 1.2);
      a.label(true, 0.85);
    });
    S.win.slice(1).forEach((a, i) => { a.set(cheer(t, i)).put(-4.6 - i * 1.1, 0, 1.6, 0.5); a.label(true, 0.9); });

    // gauge: slides in at lower right, counts up, shakes, overloads and pops
    const enter = back(span(t, 3.6, 4.3));
    const gone = t >= POP + 0.05;
    gauge.visible = t >= 3.6 && !gone;
    const count = lerp(0, target, easeOut(span(t, 4.2, POP - 0.2)));
    const warn = t > POP - 0.7;
    const mode = t > POP - 0.45 ? 'error' : t > POP - 0.9 ? 'reading' : 'count';
    gauge.setReading(t > POP - 0.2 ? target : count, warn && Math.floor(t * 12) % 2 === 0, mode);
    gauge.needle.rotation.z = -Math.PI * 0.75 - (t > POP - 0.2 ? 1.08 : count / Math.max(1, target)) * Math.PI * 1.5 - (warn ? Math.sin(t * 40) * 0.08 : 0);
    gauge.bulb.material.color.set(warn && Math.sin(t * 24) > 0 ? 0xff3030 : 0x551010);
    words(t);
    shoot(S, t, [
      [0, [0, 1.8, 8.5], [0, 1.4, 0], [0.6, 1.6, 7.6], [0, 1.4, 0], 46],
      [POWER, [2.4, 0.7, 5.6], [0, 1.6, 0], [1.2, 0.9, 4.8], [0, 1.8, 0], 48],
      [PEAK, [-3.2, 2.4, 7.2], [0, 1.6, 0], [-1.6, 2.0, 6.4], [0, 1.7, 0], 48],
      [POP, [0, 2.2, 8.0], [0, 1.6, 0], [0, 2.6, 9.0], [0, 1.6, 0], 48],
    ], 8.5, [[POWER + 0.2, 0.18], [PEAK, 0.3], [POP, 0.35]]);
    // place the gauge in camera space after the camera is set
    const camObj = S.camera;
    camObj.updateMatrixWorld();
    const dist = 2.2;
    const vh = 2 * dist * Math.tan((camObj.fov * Math.PI) / 360), vw = vh * S.aspect;
    const jx = warn && !S.still ? Math.sin(t * 70) * 0.02 * vh : 0;
    const sc = Math.min(vw * 0.34, vh * 0.3) / 1.7 * Math.max(0.01, enter);
    gauge.scale.setScalar(sc);
    gauge.position.set(vw * 0.27 + jx, -vh * 0.24 + (1 - enter) * -vh * 0.4, -dist);
    gauge.rotation.set(-0.1, -0.35, -0.08 + (warn ? Math.sin(t * 50) * 0.03 : 0));
    smoke.position.copy(gauge.getWorldPosition(cam)).add(new THREE.Vector3(0, 0, 0));
    camObj.localToWorld(smoke.position.copy(gauge.position));
    sparks.position.copy(smoke.position);
    smoke.draw(t >= POP ? t - POP : -1);
    const pk = span(t, POP, POP + 1.1);
    puff.visible = t >= POP && pk < 1;
    puff.position.copy(smoke.position); puff.scale.setScalar(0.35 + pk * 0.9); puff.material.opacity = 0.85 * (1 - pk); puff.material.transparent = true;
    sparks.draw(t >= POP ? t - POP : -1);
    return { flash: flash(t, POP, '#fff2c0', 0.3) || flash(t, PEAK, '#ffb050', 0.25), still: 5.6, label: '' };
  };
}

/* ====================================================================================================== */
/* HAUNTED HOTEL: haunted-hotel horror. An abandoned grand mountain hotel at night. The camera glides down   */
/* a long hallway with our own diamond-lattice carpet, lights flicker, then elevator doors open and a wave   */
/* of chips floods toward the lens. Hard cut to black; the winner's face appears in a splintered door crack  */
/* (skipped under reduced motion); the pot slides to the winner. Atmosphere only: no gore, no weapons.      */
/* ====================================================================================================== */

function hotelHall(S) {
  S.scene.background = new THREE.Color(0x050304);
  S.lights({ sky: 0x6a5a50, ground: 0x100a08, hemi: 0.35, key: 0xffd8a8, keyI: 0.5, rim: 0x4050a0, rimI: 0.4 });
  // original carpet: deep oxblood with a gold diamond lattice and teal dots (not a hex pattern)
  const carpet = canvasTex(256, 256, (g) => {
    g.fillStyle = '#4a1418'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#b8893a'; g.lineWidth = 5;
    for (let i = -256; i < 512; i += 64) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 256, 256); g.stroke();
      g.beginPath(); g.moveTo(i, 256); g.lineTo(i + 256, 0); g.stroke();
    }
    g.fillStyle = '#1f5a5a';
    for (let y = 32; y < 256; y += 64) for (let x = 32; x < 256; x += 64) { g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fill(); }
    g.strokeStyle = '#2a0a0c'; g.lineWidth = 10; g.strokeRect(0, 0, 256, 256);
  });
  carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping; carpet.repeat.set(3, 30);
  const floor = mesh(new THREE.PlaneGeometry(6.4, 140), mat(0xffffff, { map: carpet, roughness: 0.95 }), 0, 0, -50, S.scene);
  floor.rotation.x = -HALF;
  const wallM = mat(0x5a3a2a, { roughness: 0.85 });
  const panel = canvasTex(128, 256, (g) => {
    g.fillStyle = '#4e3226'; g.fillRect(0, 0, 128, 256);
    g.fillStyle = '#3a241a'; g.fillRect(0, 200, 128, 56);
    g.strokeStyle = '#7a5638'; g.lineWidth = 4; g.strokeRect(14, 20, 100, 160);
    g.strokeRect(24, 30, 80, 140);
  });
  panel.wrapS = THREE.RepeatWrapping; panel.repeat.set(28, 1);
  const wallMat = mat(0xffffff, { map: panel, roughness: 0.85 });
  for (const s of [-1, 1]) {
    const w = mesh(new THREE.PlaneGeometry(140, 5.2), wallMat, s * 3.2, 2.6, -50, S.scene);
    w.rotation.y = -s * HALF;
  }
  const ceil = mesh(new THREE.PlaneGeometry(6.4, 140), mat(0x2a1e1a, { roughness: 1 }), 0, 5.2, -50, S.scene);
  ceil.rotation.x = HALF;
  // room doors down both sides, a few ajar into darkness
  const doorM = mat(0x2e1c14, { roughness: 0.6 }), trim = mat(0x8a6840, { roughness: 0.5 });
  for (let i = 0; i < 18; i++) for (const s of [-1, 1]) {
    const z = 4 - i * 6.5 - (s > 0 ? 3 : 0);
    const d = group(S.scene, s * 3.15, 0, z);
    box(0.08, 3.3, 1.7, trim, 0, 1.65, 0, d);
    const leaf = box(0.1, 3.1, 1.5, doorM, -s * 0.03, 1.55, 0, d);
    if ((i * 7 + (s > 0 ? 3 : 0)) % 5 === 0) { leaf.rotation.y = s * 0.35; box(0.06, 3.0, 1.4, glow(0x020202), s * 0.02, 1.55, 0.1, d); }
    ball(0.06, chrome(0xc8a050), -s * 0.1, 1.5, 0.55, d);
  }
  // sconces
  const lamps = [];
  for (let i = 0; i < 14; i++) for (const s of [-1, 1]) {
    const z = 1 - i * 6.5;
    const l = group(S.scene, s * 3.05, 3.3, z);
    box(0.1, 0.4, 0.12, trim, 0, 0, 0, l);
    const shade = mesh(new THREE.ConeGeometry(0.22, 0.32, 12, 1, true), mat(0xd8b070, { emissive: 0xffb060, emissiveIntensity: 0.6, side: THREE.DoubleSide }), -s * 0.18, 0.2, 0, l);
    const light = new THREE.PointLight(0xffc080, 18, 11, 1.6); light.position.set(-s * 0.25, 0.1, 0); l.add(light);
    lamps.push({ light, shade, i: i * 2 + (s > 0 ? 1 : 0) });
  }
  // elevator at the far end
  const EZ = -62;
  box(7, 5.4, 0.4, mat(0x3a261c), 0, 2.7, EZ - 0.3, S.scene);
  const brass = chrome(0xb08a40, { roughness: 0.35 });
  box(3.4, 4.2, 0.2, brass, 0, 2.1, EZ, S.scene);
  box(2.8, 3.7, 0.1, glow(0x030303), 0, 1.85, EZ + 0.08, S.scene);
  const doors = [-1, 1].map((s) => box(1.3, 3.6, 0.12, chrome(0x8a8068, { roughness: 0.3 }), s * 0.65, 1.8, EZ + 0.16, S.scene));
  const dial = cyl(0.3, 0.3, 0.05, mat(0xefe6c8), 0, 4.25, EZ + 0.12, S.scene, 24); dial.rotation.x = HALF;
  S.scene.fog = new THREE.FogExp2(0x060405, 0.035);
  return { lamps, doors, EZ };
}

function longHall(S) {
  const hall = hotelHall(S);
  const hero = S.win[0];
  // chip wave: a pile of chips that surges down the hall toward the camera
  const cols = [0xd8202a, 0x1f3fa8, 0xf4f4f4, 0x1a1a1a, 0x1f8a3a, 0xffd23f];
  const N = 260, wave = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 14), mat(0xffffff, { roughness: 0.35 }), N);
  const R = rng(12), bits = [];
  for (let i = 0; i < N; i++) { bits.push({ x: (R() - 0.5) * 5.6, y: R() * 2.2, z: -R() * 7, r: R() * TAU, sp: 0.6 + R() * 0.8 }); wave.setColorAt(i, new THREE.Color(cols[i % cols.length])); }
  wave.frustumCulled = false; S.scene.add(wave);
  const o = new THREE.Object3D();
  // blackout plane and the splintered door, staged right in front of the lens
  const black = mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false }), 0, 0, -0.6, S.camera);
  black.renderOrder = 40;
  const scare = group(S.camera, 0, 0, -1.6);
  // Jump scare: a dark wooden door right in front of the lens, split by a jagged vertical crack. Through the
  // crack, the winner's own avatar face stares out, lit hard from below by a cold light. No weapons, no gore.
  const woodTex = canvasTex(256, 512, (g) => {
    const R = rng(31); g.fillStyle = '#2a1a12'; g.fillRect(0, 0, 256, 512);
    for (let x = 0; x < 256; x += 64) { g.fillStyle = '#1a0e08'; g.fillRect(x, 0, 3, 512); }
    for (let i = 0; i < 900; i++) { const v = 30 + R() * 40; g.strokeStyle = 'rgba(' + v + ',' + (v * 0.65) + ',' + (v * 0.4) + ',.5)'; g.lineWidth = 1; const x = R() * 256, y = R() * 512; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 4, y + 10 + R() * 40); g.stroke(); }
  });
  const wood = mat(0xffffff, { map: woodTex, roughness: 0.85 });
  box(8, 7, 0.05, glow(0x000000), 0, 0, -0.5, scare);
  const faceMap = hero.face?.material?.map || null;
  // cold under-light glow behind the face
  const under = S.sprite(0x6f9fc8, 1.3, scare); under.position.set(0, -0.3, -0.3);
  const face = mesh(new THREE.PlaneGeometry(1.2, 1.45), new THREE.MeshBasicMaterial({ map: faceMap, toneMapped: false, transparent: true, color: 0x8fa4b8 }), 0, -0.02, -0.22, scare);
  // jagged crack edges, mirrored: the slabs are shapes whose inner edge zigzags
  const jag = [[-1.9, 0.05], [-1.4, 0.17], [-1.0, 0.07], [-0.55, 0.2], [-0.15, 0.08], [0.25, 0.21], [0.7, 0.09], [1.1, 0.18], [1.55, 0.06], [1.95, 0.15]];
  const slabs = [-1, 1].map((sd) => {
    const sh = new THREE.Shape();
    sh.moveTo(sd * 3.2, -2.6);
    jag.forEach(([y, w]) => sh.lineTo(sd * w, y));
    sh.lineTo(sd * 3.2, 2.6); sh.closePath();
    const m = mesh(new THREE.ShapeGeometry(sh), wood, 0, 0, 0, scare);
    // pale splinters sticking out of the broken edge
    jag.forEach(([y, w], i) => {
      if (i % 2) return;
      const sp = mesh(new THREE.ConeGeometry(0.035, 0.22 + (i % 3) * 0.08, 4), mat(0x9a7650, { roughness: 0.9, flatShading: true }), sd * (w + 0.02), y + 0.15, 0.03, m);
      sp.rotation.z = sd * (HALF - 0.5 + (i % 3) * 0.3);
    });
    return m;
  });
  // a cold rim of light along the crack
  const crackGlow = mesh(new THREE.PlaneGeometry(0.7, 4.2), new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 0, 0, -0.26, scare);
  // finale set: the winner in a dusty lobby with the pot sliding over
  const finale = group(S.scene);
  const pot = group(S.scene);
  for (let s = 0; s < 6; s++) for (let k = 0; k < 8; k++) cyl(0.22, 0.22, 0.065, mat(cols[(s + k) % cols.length], { roughness: 0.35 }), Math.cos(s * 1.05) * 0.55, 0.035 + k * 0.067, Math.sin(s * 1.05) * 0.55, pot, 18);
  const words = fx(
    shout(S, 'FLOOR 13', 'chrome', 0.4, 2.2, { y: 0.36, height: 0.1 }),
    shout(S, 'DO NOT DISTURB', 'chrome', 3.0, 4.6, { y: 0.36, height: 0.1 }),
    shout(S, 'HAUNTED HOTEL', 'fire', 9.0, 10.5, { y: 0.36, height: 0.14 }),
  );
  const OPEN = 5.2, WAVE = 6.0, CUT = 7.4, SCARE = 7.9, END = 8.9;
  return (t) => {
    // flicker: mostly on, with nervous dropouts that get worse
    hall.lamps.forEach(({ light, shade, i }) => {
      const n = Math.sin(t * 31 + i * 7.3) * Math.sin(t * 17.3 + i * 2.1) * Math.sin(t * 5.1 + i);
      const on = S.still ? 1 : n > -0.55 + span(t, 2, 6) * 0.35 ? 1 : 0.08;
      light.intensity = 18 * on; shade.material.emissiveIntensity = 0.6 * on;
    });
    const open = smooth(span(t, OPEN, WAVE + 0.4));
    hall.doors[0].position.x = -0.65 - open * 1.25; hall.doors[1].position.x = 0.65 + open * 1.25;
    // camera glides down the hall, slow and steady, then hurries as the wave comes
    const glide = t < WAVE ? lerp(6, -30, smooth(span(t, 0, WAVE)) * 0.9 + span(t, 0, WAVE) * 0.1) : lerp(-30, -36, span(t, WAVE, CUT));
    const bob = S.still ? 0 : Math.sin(t * 2.2) * 0.04;
    // chips surge from the elevator toward the camera
    const wk = span(t, WAVE, CUT + 0.1);
    wave.visible = wk > 0 && t < CUT;
    if (wave.visible) {
      const front = lerp(hall.EZ + 0.5, glide + 0.6, easeIn(wk));
      bits.forEach((b, i) => {
        o.position.set(b.x * (0.6 + wk * 0.4), 0.05 + b.y * (1 - wk * 0.3) + Math.abs(Math.sin(t * 9 + i)) * 0.3 * wk, front - b.z * b.sp);
        o.rotation.set(b.r + t * 6 * b.sp, b.r, t * 4);
        o.updateMatrix(); wave.setMatrixAt(i, o.matrix);
      });
      wave.instanceMatrix.needsUpdate = true;
    }
    // staging: hallway until CUT, black, scare, finale
    const inHall = t < CUT, inBlack = t >= CUT && t < SCARE, inScare = t >= SCARE && t < END && !S.still, inEnd = t >= END || (S.still && t >= CUT);
    black.visible = inBlack || (t >= CUT && S.still && t < END);
    scare.visible = inScare;
    const hallVisible = inHall || inEnd;
    S.scene.fog.density = inHall ? 0.035 : 0.0;
    wave.visible = wave.visible && inHall;
    // hide hallway actors: the cast only appears at the end
    const showCast = inEnd;
    hero.root.visible = showCast;
    S.lose.forEach((a) => { a.root.visible = showCast; });
    S.win.slice(1).forEach((a) => { a.root.visible = showCast; });
    pot.visible = showCast;
    if (inEnd) {
      S.scene.background = new THREE.Color(0x120a10);
      const k = easeOut(span(t, END, END + 1.2));
      hero.set(t < END + 1.2 ? { ...stand(t), armL: [0.9, 0.4, 1.2], armR: [0.9, 0.4, 1.2] } : dance(t)).put(2.2, 0, 0.4, -0.6);
      hero.label(true, 0.95);
      pot.position.set(lerp(-4.5, 1.0, k), 0, lerp(1.2, 1.0, k));
      pot.rotation.y = (1 - k) * 3;
      S.lose.forEach((a, i) => { a.set({ ...stand(t, i), crouch: 0.3, headX: 0.4, armL: [0.1, 0.3, 0.3] }).put(-2.6 - i * 1.3, 0, -1.2, 0.6); a.label(true, 0.85); });
      S.win.slice(1).forEach((a, i) => { a.set(cheer(t, i)).put(4.0 + i * 1.1, 0, -0.6, -0.4); a.label(true, 0.9); });
      S.cam([0, 2.2, 8.2], [0, 1.2, 0], 46);
      // finale lighting: bring the lobby up
      hall.lamps.forEach(({ light }) => { light.intensity = 0; });
    } else {
      hero.label(false); S.lose.forEach((a) => a.label(false)); S.win.slice(1).forEach((a) => a.label(false));
    }
    finale.visible = inEnd;
    if (inHall) {
      S.cam([Math.sin(t * 0.7) * 0.15, 1.75 + bob, glide], [0, 1.6, glide - 12], 58, S.still ? 0 : Math.sin(t * 0.9) * 0.012);
    }
    if (inScare) {
      const k = span(t, SCARE, SCARE + 0.12);
      const gap = lerp(0.0, 0.34, back(k));
      slabs[0].position.x = -gap * 1.6; slabs[1].position.x = gap * 1.6;
      crackGlow.material.opacity = 0.25 + 0.2 * Math.sin(t * 40);
      under.material.opacity = 0.8;
      face.position.z = lerp(-0.28, -0.12, easeOut(span(t, SCARE, SCARE + 0.25)));
      const j = Math.sin(t * 80) * 0.01;
      S.cam([j, 1.6, glide], [0, 1.6, glide - 12], 58);
    }
    if (inBlack) S.cam([0, 1.6, glide], [0, 1.6, glide - 12], 58);
    words(inBlack || inScare ? -1 : t);
    const fl = t >= SCARE && t < SCARE + 0.18 && !S.still ? ['#ffffff', 0.9] : null;
    return { flash: fl, still: 9.8, label: '' };
  };
}

/* ====================================================================================================== */
/* DINNER GUEST: chest-burst gag, cartoon only. The loser at a candlelit dinner starts choking and           */
/* convulsing; a goofy little reptile-gremlin pops out of his shirt in a burst of confetti chips, shrieks,   */
/* grabs the pot and skitters off to the winner. Original creature: round, teal, big eyes, tiny horns.       */
/* ====================================================================================================== */

function diningRoom(S) {
  S.sky(['#0c0610', '#1a0c18', '#2a1420'], {});
  S.lights({ sky: 0xffd0a0, ground: 0x2a1410, hemi: 0.7, key: 0xffc890, keyI: 1.6, rim: 0x8040a0, rimI: 1.2 });
  S.ground((g, w, h) => {
    g.fillStyle = '#5a2a22'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#3a1a14'; g.lineWidth = 3;
    for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }, { repeat: 8, roughness: 0.6 });
  const wall = mat(0x3e1e2a, { roughness: 0.9 });
  box(40, 12, 0.4, wall, 0, 6, -9, S.scene);
  for (let i = -5; i <= 5; i++) box(0.3, 12, 0.1, mat(0x6a3a2a), i * 3.2, 6, -8.75, S.scene);
  // portraits with empty faces, chandelier
  for (const x of [-6, 6]) { box(2.2, 2.8, 0.1, mat(0x8a6a30), x, 5.2, -8.7, S.scene); box(1.8, 2.4, 0.1, mat(0x1a1014), x, 5.2, -8.62, S.scene); }
  const ch = group(S.scene, 0, 6.2, -1);
  cyl(0.03, 0.03, 2, mat(0x222), 0, 1, 0, ch);
  mesh(new THREE.TorusGeometry(1.1, 0.06, 8, 24), chrome(0xc8a050), 0, 0, 0, ch).rotation.x = HALF;
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const c = cyl(0.05, 0.05, 0.3, mat(0xfff4d0), Math.cos(a) * 1.1, 0.2, Math.sin(a) * 1.1, ch); S.sprite(0xffc070, 0.9, c); }
  // table with white cloth
  const table = group(S.scene, 0, 0, 0);
  cyl(2.3, 2.3, 0.12, mat(0xf2eee4, { roughness: 0.8 }), 0, 1.25, 0, table, 40);
  cyl(2.32, 2.36, 0.5, mat(0xe6e0d2, { roughness: 0.9 }), 0, 0.95, 0, table, 40);
  cyl(0.25, 0.4, 0.9, mat(0x3a2218), 0, 0.45, 0, table);
  for (const [x, z] of [[-0.9, 0.6], [0.9, -0.5], [0.3, 1.1]]) { cyl(0.28, 0.28, 0.04, mat(0xffffff), x, 1.33, z, table, 24); }
  // candelabra
  const cd = group(table, 0, 1.31, -0.3);
  cyl(0.08, 0.14, 0.5, chrome(0xd0b060), 0, 0.25, 0, cd);
  for (const s of [-1, 1]) { cyl(0.05, 0.05, 0.35, mat(0xfff4d0), s * 0.35, 0.65, 0, cd); const fl = S.sprite(0xffb050, 0.5, cd); fl.position.set(s * 0.35, 0.9, 0); }
  S.scene.fog = new THREE.Fog(0x140a12, 14, 40);
}

function gremlin(parent) {
  const g = group(parent);
  const skin = mat(0x2fb8a0, { roughness: 0.45 }), belly = mat(0xd8f0a0, { roughness: 0.5 }), dark = mat(0x14302c);
  const body = ball(0.42, skin, 0, 0.45, 0, g); body.scale.set(1, 1.1, 0.9);
  ball(0.28, belly, 0, 0.38, 0.22, g).scale.set(1, 1.1, 0.5);
  const head = group(g, 0, 1.05, 0.05);
  ball(0.4, skin, 0, 0, 0, head).scale.set(1.15, 0.95, 1);
  for (const s of [-1, 1]) {
    const eye = ball(0.17, mat(0xfffbe8, { roughness: 0.2 }), s * 0.19, 0.1, 0.3, head);
    ball(0.08, glow(0x201020), s * 0.19, 0.1, 0.44, head);
    const horn = mesh(new THREE.ConeGeometry(0.07, 0.26, 7), mat(0xf0c040), s * 0.22, 0.4, -0.05, head); horn.rotation.z = -s * 0.4;
    const ear = ball(0.16, skin, s * 0.44, 0.02, -0.02, head); ear.scale.set(0.4, 1, 0.7);
  }
  const mouth = ball(0.2, mat(0x6a1030), 0, -0.18, 0.34, head); mouth.scale.set(1.2, 0.55, 0.4);
  box(0.3, 0.05, 0.05, mat(0xffffff), 0, -0.12, 0.4, head);
  const tail = group(g, 0, 0.35, -0.35);
  for (let i = 0; i < 5; i++) ball(0.12 - i * 0.018, skin, 0, i * 0.04, -i * 0.2, tail);
  const legs = [-1, 1].map((s) => { const l = group(g, s * 0.22, 0.2, 0.05); ball(0.14, skin, 0, -0.08, 0.06, l).scale.set(1, 0.7, 1.5); return l; });
  const arms = [-1, 1].map((s) => { const a = group(g, s * 0.4, 0.62, 0.1); cyl(0.06, 0.07, 0.36, skin, 0, -0.16, 0.06, a).rotation.x = 0.6; ball(0.09, skin, 0, -0.32, 0.18, a); return { a, s }; });
  g.userData = { legs, arms, head, tail };
  return g;
}

function dinnerGuest(S) {
  diningRoom(S);
  const hero = S.win[0], loser = S.lose[0];
  const g = gremlin(S.scene);
  // shirt rip: two flaps on the loser's chest
  const shirt = loser.top.color.clone();
  const flaps = [-1, 1].map((s) => { const f = mesh(new THREE.ConeGeometry(0.16, 0.42, 3), mat(shirt, { side: THREE.DoubleSide }), s * 0.1, 0.36, 0.24, loser.torso); f.rotation.x = Math.PI; f.visible = false; return { f, s }; });
  const confetti = S.burst({ count: 90, at: [-0.2, 1.5, 3.0], speed: 3.4, up: 4, gravity: 6, size: 0.08, colors: [0xd8202a, 0x1f3fa8, 0xf4f4f4, 0xffd23f, 0x2fb8a0], life: 1.8 });
  const pot = group(S.scene, 0.9, 1.31, 0.5);
  const cols = [0xd8202a, 0x1f3fa8, 0x1a1a1a, 0xf4f4f4, 0xffd23f];
  for (let s = 0; s < 5; s++) for (let k = 0; k < 6; k++) cyl(0.18, 0.18, 0.06, mat(cols[(s + k) % cols.length], { roughness: 0.35 }), Math.cos(s * 1.26) * 0.42, 0.03 + k * 0.062, Math.sin(s * 1.26) * 0.42, pot, 16);
  const words = fx(
    shout(S, 'DINNER IS SERVED', 'chrome', 0.3, 1.8, { y: 0.36, height: 0.1 }),
    shout(S, 'URK...!', 'chrome', 2.0, 3.2, { y: 0.36, height: 0.16 }),
    shout(S, 'SURPRISE!', 'toxic', 3.9, 5.0, { y: 0.36, height: 0.18 }),
    shout(S, 'DINNER GUEST', 'gold', 7.0, 8.5, { y: 0.36, height: 0.14 }),
  );
  const CHOKE = 1.8, BURST = 3.8, GRAB = 5.0, RUN = 5.8;
  return (t) => {
    // loser seated in front of the table (camera side), facing camera
    const choke = span(t, CHOKE, BURST);
    const conv = t >= CHOKE && t < BURST ? Math.sin(t * 28) * 0.12 * choke : 0;
    const slump = t >= BURST ? easeOut(span(t, BURST + 0.3, BURST + 1.0)) : 0;
    loser.set(t < CHOKE ? { ...stand(t), crouch: 0.85, armL: [1.1, 0.3, 1.2], armR: [1.1, 0.3, 1.2] }
      : t < BURST ? { crouch: 0.85, armL: [1.6 + conv, 0.5, 2.2], armR: [1.6 - conv, 0.5, 2.2], headX: -0.3 - choke * 0.3, lean: conv, twist: conv * 2 }
      : { crouch: 0.7, armL: [0.2, 0.9, 0.2], armR: [0.2, 0.9, 0.2], headX: -0.25 * slump, lean: -0.3 * slump, roll: 0.25 * slump })
      .put(-0.2, 0, 2.75, 0.15, 0, conv);
    loser.root.scale.setScalar(1);
    loser.label(true, 0.85);
    flaps.forEach(({ f, s }) => { f.visible = t >= BURST; f.rotation.z = s * (0.9 + Math.sin(t * 10) * 0.05); });
    // gremlin
    const born = t >= BURST;
    g.visible = born;
    const pop = back(span(t, BURST, BURST + 0.35));
    g.scale.setScalar(Math.max(0.01, pop));
    const { legs, arms, head, tail } = g.userData;
    if (t < GRAB) {
      const k = easeOut(span(t, BURST + 0.3, GRAB));
      g.position.set(lerp(-0.2, 0.9, k), lerp(1.35, 1.32, k) + Math.sin(k * Math.PI) * 0.9, lerp(3.05, 0.6, k));
      g.rotation.y = 0.3 * (1 - k);
    } else if (t < RUN) {
      g.position.set(0.9, 1.32, 0.5); g.rotation.y = Math.sin(t * 20) * 0.2;
    } else {
      const k = easeIn(span(t, RUN, 7.4));
      g.position.set(lerp(0.9, 3.6, k), 0 + Math.abs(Math.sin(t * 18)) * 0.25 * (k < 1 ? 1 : 0), lerp(0.5, 2.2, k));
      if (k > 0.35) g.position.y = Math.abs(Math.sin(t * 18)) * 0.2;
      // hop off the table
      if (k < 0.35) g.position.y = lerp(1.32, 0, k / 0.35);
      g.rotation.y = HALF * 0.8;
    }
    legs.forEach((l, i) => { l.rotation.x = t > RUN ? Math.sin(t * 22 + i * Math.PI) * 0.8 : 0; });
    arms.forEach(({ a, s }) => { a.rotation.x = t >= GRAB && t < RUN ? -1.2 : Math.sin(t * 18 + s) * 0.5; });
    head.rotation.z = Math.sin(t * 12) * 0.1;
    tail.rotation.y = Math.sin(t * 10) * 0.4;
    if (t >= GRAB + 0.3) { pot.position.copy(g.position); pot.position.y += 0.55; pot.position.z += 0.35; pot.scale.setScalar(0.8); }
    confetti.draw(t >= BURST ? t - BURST : -1);
    // winner waits at the side, delighted
    const wk = span(t, RUN, 7.4);
    hero.set(t > 7.4 ? cheer(t) : { ...stand(t), armL: [0.6, 0.4, 1.0], armR: [0.6, 0.4, 1.0] }).put(4.4, 0, 2.4, -0.8);
    hero.label(true, 0.95);
    S.lose.slice(1).forEach((a, i) => { a.set(t > BURST ? panic(t * 0.6, i) : { ...stand(t, i), crouch: 0.85 }).put(-2.6 - i * 1.2, 0, 0.2 - i * 0.4, 1.2); a.label(true, 0.85); });
    S.win.slice(1).forEach((a, i) => { a.set(cheer(t, i)).put(5.6 + i, 0, 0.6, -0.6); a.label(true, 0.9); });
    words(t);
    shoot(S, t, [
      [0, [0, 2.8, 7.6], [0, 1.6, 0], [0.4, 2.6, 7.0], [0, 1.6, 0], 46],
      [CHOKE, [-1.8, 2.2, 5.4], [0, 1.7, 1.4], [-1.0, 2.1, 5.0], [0, 1.7, 1.4], 44],
      [BURST, [1.6, 2.4, 5.6], [0.2, 1.8, 1.0], [0.8, 2.6, 6.0], [0.4, 1.7, 0.8], 46],
      [RUN, [1.0, 2.2, 7.4], [1.8, 1.2, 1.2], [2.0, 2.4, 8.0], [2.6, 1.2, 1.4], 48],
    ], 8.5, [[BURST, 0.3]]);
    return { flash: flash(t, BURST, '#fff6c0', 0.25), still: 4.6, label: '' };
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
