// The three big-pot FOLD shows: retreat comedies for a hand won because everyone else folded, on a contested pot
// of $1,000 or more. Ids match FOLD_SCENES in server/bigHand.js. Showdown scenes live in scenes3d.js and are not
// touched here. Each build(S) sets the stage once and returns frame(t), a pure function of the clock.
import * as THREE from 'three';
import { span, lerp, smooth, easeIn, easeOut, back, clamp, rng, mat, chrome, glow, mesh, box, ball, cyl, group, word, tag, canvasTex } from './engine3d.js';
import { actor, stand, flail, flex, cheer, panic, dance } from './actors.js';

const TAU = Math.PI * 2, HALF = Math.PI / 2;
const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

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
    pos[0] += Math.sin(d * 97) * s; pos[1] += Math.sin(d * 83 + 2) * s;
  }
  S.cam(pos, look, fov);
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

/** Folders line up across the middle, tighter on a phone. */
const lane = (S, i, n = S.lose.length, gap = 1.6) => (i - (n - 1) / 2) * Math.min(gap, (S.aspect < 1 ? 3.8 : 6.4) / Math.max(1, n - 1));

/** A panicked sprint: legs and arms pump, body leans into the run. */
const sprint = (t, i = 0, rate = 13) => {
  const s = Math.sin(t * rate + i * 1.7);
  return { lean: 0.32, armL: [s * 1.3, 0.55, 1.5], armR: [-s * 1.3, 0.55, 1.5], legL: [s * 1.0, 0.1, Math.max(0, -s) * 1.3], legR: [-s * 1.0, 0.1, Math.max(0, s) * 1.3], hipsY: Math.abs(s) * 0.1, headZ: Math.sin(t * 9 + i) * 0.12 };
};
/** Running backwards: facing the camera, knees high, arms windmilling. */
const backpedal = (t, i = 0) => {
  const s = Math.sin(t * 12 + i * 1.3);
  return { lean: -0.22, armL: [1.2 + s * 1.4, 1.1, 0.5], armR: [1.2 - s * 1.4, 1.1, 0.5], legL: [-0.3 + s * 0.8, 0.15, Math.max(0, s) * 1.4], legR: [-0.3 - s * 0.8, 0.15, Math.max(0, -s) * 1.4], hipsY: Math.abs(s) * 0.12, headX: -0.1 };
};

/** Co-winners cheer off to one side. */
const posse = (S, t, x = -4.2, z = -2.5) => S.win.slice(1).forEach((a, i) => { a.set(cheer(t, i)).put(x - i * 1.2, 0, z - i * 0.4, 0.4); a.label(true); });

/* Costumes ---------------------------------------------------------------------------------------------- */

function bicorne(a) {
  const felt = mat(0x14141c, { roughness: 0.7, metalness: 0.05 }), gold = chrome(0xe8b93a, { roughness: 0.3 });
  const g = group(a.head, 0, 0.36, 0);
  const crown = mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.26, 20), felt, 0, 0.05, 0, g); crown.scale.z = 0.55;
  // the two tall peaks of a Napoleonic bicorne, worn side to side
  for (const s of [-1, 1]) {
    const wing = mesh(new THREE.CylinderGeometry(0.02, 0.36, 0.62, 3), felt, s * 0.36, 0.2, 0, g);
    wing.rotation.z = s * -1.05; wing.scale.z = 0.35;
  }
  box(0.12, 0.16, 0.04, gold, 0, 0.2, 0.2, g);
  const plume = mesh(new THREE.ConeGeometry(0.07, 0.42, 8), mat(0xd8202a, { roughness: 0.8 }), 0.05, 0.5, 0, g); plume.rotation.z = -0.3;
  // navy coat with gold trim and a red sash, white breeches
  a.top.color.set(0x1d2f6f); a.top.metalness = 0.1;
  a.low.color.set(0xf1ead8);
  for (const s of [-1, 1]) box(0.08, 0.5, 0.04, gold, s * 0.16, 0.36, 0.2, a.torso);
  for (let i = 0; i < 4; i++) ball(0.035, gold, 0, 0.18 + i * 0.12, 0.22, a.torso);
  const sash = box(0.62, 0.1, 0.42, mat(0xc8202c), 0, 0.2, 0, a.torso); sash.rotation.z = 0.5;
  for (const l of a.legs) cyl(0.13, 0.14, 0.3, mat(0x14141c, { roughness: 0.4 }), 0, -0.3, 0.02, l.knee);
  return g;
}

function orcKit(a, i) {
  const skin = mat(i % 2 ? 0x5d7a2e : 0x6b8a33, { roughness: 0.7 });
  const iron = mat(0x3a3a40, { metalness: 0.8, roughness: 0.45, flatShading: true });
  const bone = mat(0xe8dcc0, { roughness: 0.6 });
  // jagged spiked pauldrons and a breastplate
  for (const m of a.arms) {
    ball(0.2, iron, m.s * 0.04, 0.04, 0, m.sh).scale.set(1.2, 0.8, 1.1);
    for (let k = 0; k < 3; k++) mesh(new THREE.ConeGeometry(0.05, 0.26, 6), iron, m.s * (0.08 + k * 0.07), 0.2, (k - 1) * 0.1, m.sh).rotation.z = -m.s * 0.4;
  }
  box(0.58, 0.42, 0.1, iron, 0, 0.38, 0.2, a.torso);
  mesh(new THREE.ConeGeometry(0.06, 0.22, 6), iron, 0, 0.62, 0.22, a.torso).rotation.x = 0.6;
  // crude helmet with horns, pointy ears, tusks
  const helm = mesh(new THREE.SphereGeometry(0.35, 16, 10, 0, TAU, 0, HALF * 0.8), iron, 0, 0.08, -0.02, a.head);
  for (const s of [-1, 1]) {
    const horn = mesh(new THREE.ConeGeometry(0.07, 0.42, 7), bone, s * 0.32, 0.3, -0.02, a.head); horn.rotation.z = -s * 0.9;
    const ear = mesh(new THREE.ConeGeometry(0.07, 0.34, 6), skin, s * 0.36, 0.02, -0.04, a.head); ear.rotation.z = -s * 1.35;
    const tusk = mesh(new THREE.ConeGeometry(0.035, 0.2, 6), bone, s * 0.12, -0.2, 0.3, a.head); tusk.rotation.x = -0.35;
  }
  a.top.color.set(0x4a3a28); a.low.color.set(0x2e261c);
  return skin;
}

function crudeSword(parent) {
  const g = group(parent), iron = mat(0x8a8a92, { metalness: 0.85, roughness: 0.4, flatShading: true });
  const blade = box(0.12, 1.1, 0.03, iron, 0, 0.7, 0, g); blade.rotation.z = 0.04;
  box(0.4, 0.07, 0.08, mat(0x3a2a1a), 0, 0.14, 0, g);
  cyl(0.04, 0.045, 0.26, mat(0x2a1c10), 0, 0, 0, g);
  return g;
}
function crudeShield(parent) {
  const g = group(parent);
  const d = cyl(0.42, 0.42, 0.06, mat(0x5a3a20, { roughness: 0.8 }), 0, 0, 0, g, 9); d.rotation.x = HALF;
  cyl(0.1, 0.12, 0.1, mat(0x6a6a70, { metalness: 0.8 }), 0, 0, 0.05, g).rotation.x = HALF;
  for (let i = 0; i < 6; i++) mesh(new THREE.ConeGeometry(0.035, 0.12, 5), mat(0x777780, { metalness: 0.8 }), Math.cos(i * 1.05) * 0.33, Math.sin(i * 1.05) * 0.33, 0.06, g).rotation.x = HALF;
  return g;
}

function cowboyHat(a) {
  const felt = mat(0x6b4423, { roughness: 0.8 }), band = mat(0x1c120a);
  const g = group(a.head, 0, 0.33, 0);
  const brim = cyl(0.62, 0.62, 0.04, felt, 0, 0, 0, g, 28); brim.scale.z = 0.85;
  cyl(0.27, 0.31, 0.36, felt, 0, 0.19, 0, g, 20).scale.z = 0.85;
  cyl(0.315, 0.315, 0.08, band, 0, 0.06, 0, g, 20).scale.z = 0.85;
  a.top.color.set(0xb5432a);
  // bandana
  mesh(new THREE.ConeGeometry(0.2, 0.3, 3), mat(0x2f6fb5), 0, -0.42, 0.2, a.head).rotation.x = Math.PI;
  a.low.color.set(0x3b4a78);
  return g;
}

/** Cloth banner/flag: a subdivided plane that ripples. */
function cloth(parent, w, h, paint, seg = 18) {
  const geo = new THREE.PlaneGeometry(w, h, seg, 6);
  const tex = canvasTex(512, Math.round(512 * h / w), paint);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.8 }));
  m.castShadow = true; parent.add(m);
  const base = geo.attributes.position.array.slice();
  m.wave = (t, amp = 0.12) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1], k = (x + w / 2) / w;
      p.setZ(i, Math.sin(x * 4.2 - t * 9) * amp * k + Math.sin(y * 5 + t * 6) * amp * 0.3 * k);
    }
    p.needsUpdate = true; geo.computeVertexNormals();
  };
  return m;
}

/* Sets -------------------------------------------------------------------------------------------------- */

function paris(S) {
  S.sky(['#1a1f4a', '#4a3a7a', '#d8707a', '#ffb070', '#ffd9a0'], { clouds: 14, stars: 60 });
  S.lights({ sky: 0xffc8a0, ground: 0x3a3040, key: 0xffd8b0, rim: 0x8fa8ff });
  S.ground((g, w, h) => {
    g.fillStyle = '#8d8a86'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 32) {
      g.fillStyle = ((x + y) / 32) % 2 ? '#9a9690' : '#807d79';
      g.beginPath(); g.roundRect(x + 2 + ((y / 32) % 2) * 0, y + 2, 28, 28, 6); g.fill();
    }
  }, { repeat: 14, roughness: 0.7 });
  // Haussmann blocks with mansard roofs and lit windows
  const stone = mat(0xd8c8a8, { roughness: 0.8 }), roof = mat(0x3c4658, { roughness: 0.5 });
  const win = canvasTex(128, 160, (g) => {
    g.fillStyle = '#d9c9a6'; g.fillRect(0, 0, 128, 160);
    for (let y = 10; y < 160; y += 30) for (let x = 10; x < 128; x += 28) { g.fillStyle = (x * y) % 7 < 3 ? '#ffd98a' : '#2a3450'; g.fillRect(x, y, 14, 20); }
  });
  const facade = mat(0xffffff, { map: win, roughness: 0.8 });
  for (let i = -4; i <= 4; i++) {
    if (i === 0) continue;
    const x = i * 5.2, z = -16 - (Math.abs(i) % 2) * 2, hgt = 7 + (Math.abs(i * 7) % 3);
    box(4.8, hgt, 4, facade, x, hgt / 2, z, S.scene);
    const r = mesh(new THREE.CylinderGeometry(2.2, 3.4, 1.6, 4), roof, x, hgt + 0.8, z, S.scene); r.rotation.y = Math.PI / 4;
  }
  // the iron tower, far off
  const iron = mat(0x4a3a30, { metalness: 0.5, roughness: 0.6 });
  const tower = group(S.scene, 0, 0, -34);
  for (const [y, w0, w1, h] of [[0, 5, 3, 6], [6, 3, 1.8, 6], [12, 1.6, 0.5, 7]]) {
    const c = mesh(new THREE.CylinderGeometry(w1, w0, h, 4, 1, true), iron, 0, y + h / 2, 0, tower); c.rotation.y = Math.PI / 4;
  }
  mesh(new THREE.ConeGeometry(0.3, 3, 6), iron, 0, 20.5, 0, tower);
  // tricolour bunting strung across
  const cols = [0x1f3fa8, 0xf4f4f4, 0xd8202a];
  for (let i = 0; i < 22; i++) {
    const x = -11 + i, y = 6.2 - Math.sin((i / 21) * Math.PI) * 0.9;
    mesh(new THREE.ConeGeometry(0.22, 0.5, 3), mat(cols[i % 3]), x, y, -9, S.scene).rotation.x = Math.PI;
  }
  // lamp posts
  for (const x of [-6.5, 6.5]) {
    cyl(0.07, 0.1, 4.4, mat(0x1a1a20, { metalness: 0.6 }), x, 2.2, -5, S.scene);
    const lamp = ball(0.26, glow(0xffe2a0), x, 4.5, -5, S.scene);
    S.sprite(0xffd080, 1.6, lamp);
  }
  S.scene.fog = new THREE.Fog(0xd8907a, 28, 90);
  return () => {};
}

function mordor(S) {
  S.sky(['#0a0406', '#2a0a08', '#6a1a0a', '#c0400e', '#ff8a2a'], { clouds: 10 });
  S.lights({ sky: 0xff7a3a, ground: 0x2a0a06, key: 0xffa060, keyI: 2.4, rim: 0xff3a10, rimI: 3 });
  S.ground((g, w, h) => {
    const R = rng(3); g.fillStyle = '#2a2220'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = ['#1a1412', '#3a2e28', '#4a2a1a', '#201816'][i % 4]; g.fillRect(R() * w, R() * h, 3 + R() * 8, 2 + R() * 6); }
    g.strokeStyle = 'rgba(255,90,20,.55)'; g.lineWidth = 2;
    for (let i = 0; i < 7; i++) { g.beginPath(); let x = R() * w, y = 0; g.moveTo(x, y); while (y < h) { x += (R() - 0.5) * 30; y += 10 + R() * 20; g.lineTo(x, y); } g.stroke(); }
  }, { repeat: 8, roughness: 0.95, metalness: 0 });
  const rock = mat(0x241c1a, { roughness: 0.9, flatShading: true });
  const R = rng(12);
  for (let i = 0; i < 18; i++) {
    const a = Math.PI * (0.55 + 1.9 * (i / 18)), d = 13 + R() * 8, h = 4 + R() * 7;
    mesh(new THREE.ConeGeometry(1.5 + R() * 2, h, 5), rock, Math.cos(a) * d, h / 2 - 0.3, Math.sin(a) * d - 4, S.scene).rotation.y = R() * 6;
  }
  // volcano with a glowing crater and lava streaks
  const vol = mesh(new THREE.ConeGeometry(11, 16, 9, 1, true), mat(0x2a1a16, { flatShading: true, roughness: 0.9 }), -16, 8, -34, S.scene);
  const crater = cyl(3.2, 3.2, 0.3, glow(0xff6a10), -16, 15.6, -34, S.scene);
  S.sprite(0xff5a10, 14, crater);
  for (let i = 0; i < 4; i++) { const s = box(0.5, 9, 0.1, glow(0xff4a08), -16 + (i - 1.5) * 1.8, 9, -34 + 9.2 - Math.abs(i - 1.5) * 0.6, S.scene); s.rotation.x = 0.55; }
  // the dark tower with its burning eye
  const tower = group(S.scene, 14, 0, -32);
  const dark = mat(0x0e0c10, { roughness: 0.6, metalness: 0.3, flatShading: true });
  cyl(2.2, 3.6, 18, dark, 0, 9, 0, tower, 7);
  for (const s of [-1, 1]) { const horn = mesh(new THREE.ConeGeometry(0.7, 6, 5), dark, s * 2.2, 19, 0, tower); horn.rotation.z = -s * 0.35; }
  const eye = group(tower, 0, 21.5, 0.6);
  const iris = ball(1.5, glow(0xffb020), 0, 0, 0, eye); iris.scale.set(1, 1.25, 0.4);
  const slit = ball(1.4, glow(0x100400), 0, 0, 0.25, eye); slit.scale.set(0.16, 1.1, 0.3);
  S.sprite(0xff8010, 7, eye);
  // lava pool glow at the back edge
  const lava = mesh(new THREE.CircleGeometry(9, 32), glow(0xff4a08), -4, 0.02, -14, S.scene); lava.rotation.x = -HALF;
  S.scene.fog = new THREE.Fog(0x5a1a0a, 22, 80);
  return (t) => { eye.rotation.y = Math.sin(t * 0.7) * 0.4; iris.scale.x = 1 + Math.sin(t * 3) * 0.04; };
}

function saloon(S) {
  S.sky(['#2a4a9a', '#6a8ad0', '#f0b070', '#ffd9a0'], { clouds: 12 });
  S.lights({ sky: 0xffe0b0, ground: 0x6a4a2a, key: 0xfff0d0, rim: 0xffb070 });
  S.ground((g, w, h) => {
    const R = rng(8); g.fillStyle = '#b88a52'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1200; i++) { g.fillStyle = ['#a87a46', '#c89860', '#9a6a3a', '#d0a870'][i % 4]; g.fillRect(R() * w, R() * h, 2 + R() * 4, 2 + R() * 3); }
  }, { repeat: 12, roughness: 0.95, metalness: 0 });
  const wood = mat(0x8a5a32, { roughness: 0.8 }), trim = mat(0x5a3418, { roughness: 0.7 }), dark = mat(0x1a0e08);
  // false-front saloon
  const front = group(S.scene, 0, 0, -4);
  box(12, 6.2, 0.4, wood, 0, 3.1, 0, front);
  for (let i = 0; i < 24; i++) box(0.04, 6.2, 0.02, trim, -5.9 + i * 0.51, 3.1, 0.21, front);
  box(13, 1.8, 0.5, wood, 0, 7.0, 0, front);
  const sign = canvasTex(768, 160, (g) => {
    g.fillStyle = '#3a2010'; g.fillRect(0, 0, 768, 160);
    g.strokeStyle = '#e8c070'; g.lineWidth = 8; g.strokeRect(10, 10, 748, 140);
    g.fillStyle = '#f4d890'; g.font = 'bold 104px Rye, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('SALOON', 384, 86);
  });
  const board = mesh(new THREE.PlaneGeometry(6.4, 1.35), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.7 }), 0, 7.0, 0.27, front);
  // doorway (dark inside) with swinging doors
  box(2.6, 3.4, 0.1, dark, 0, 1.7, 0.22, front);
  for (const x of [-4, 4]) { box(1.8, 1.8, 0.1, dark, x, 3.4, 0.22, front); box(2.0, 0.12, 0.14, trim, x, 2.45, 0.26, front); }
  // porch roof and posts
  box(13, 0.2, 2.6, trim, 0, 4.5, 1.4, front);
  for (const x of [-6, -2.2, 2.2, 6]) cyl(0.12, 0.12, 4.5, trim, x, 2.25, 2.5, front);
  box(13, 0.25, 3, mat(0x7a4e2a, { roughness: 0.85 }), 0, 0.12, 1.5, front);
  const doors = [-1, 1].map((s) => {
    const hinge = group(front, s * 1.25, 0, 0.3);
    for (const [y, h] of [[1.0, 0.9], [2.25, 0.9]]) {
      box(1.2, h, 0.08, mat(0xa8703e, { roughness: 0.7 }), -s * 0.62, y, 0, hinge);
      for (let k = 0; k < 4; k++) box(0.03, h, 0.02, trim, -s * (0.2 + k * 0.28), y, 0.05, hinge);
    }
    return { hinge, s };
  });
  // hitching rail and a barrel
  cyl(0.06, 0.06, 3, trim, -5, 0.9, 3.2, front).rotation.z = HALF;
  for (const x of [-6.3, -3.7]) cyl(0.08, 0.1, 1, trim, x, 0.5, 3.2, front);
  cyl(0.45, 0.4, 1.0, wood, 5.2, 0.75, 2.4, front, 14);
  // neighbouring false fronts
  for (const [x, c, label] of [[-10.5, 0x9a6a40, 'BANK'], [10.5, 0xa07848, 'JAIL']]) {
    box(7, 5.4, 3, mat(c, { roughness: 0.85 }), x, 2.7, -5.4, S.scene);
    box(7.4, 1.4, 3.1, mat(c, { roughness: 0.85 }), x, 6.1, -5.4, S.scene);
    const tx = canvasTex(256, 80, (g) => { g.fillStyle = '#2a1a0c'; g.font = 'bold 60px Rye, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, 128, 44); });
    mesh(new THREE.PlaneGeometry(3, 0.9), new THREE.MeshStandardMaterial({ map: tx, transparent: true }), x, 6.1, -3.84, S.scene);
  }
  // distant mesas
  for (const [x, w] of [[-22, 7], [20, 9], [4, 5]]) mesh(new THREE.CylinderGeometry(w * 0.8, w, 4, 7), mat(0xa0503a, { flatShading: true }), x, 2, -40, S.scene);
  S.scene.fog = new THREE.Fog(0xf0c090, 30, 90);
  return { doors };
}

/* Props ------------------------------------------------------------------------------------------------- */

function whiteFlag(parent) {
  const g = group(parent);
  // a baguette for a flagpole
  const bread = mat(0xd9a050, { roughness: 0.7 });
  const pole = cyl(0.07, 0.09, 3.2, bread, 0, 1.6, 0, g, 12);
  for (let i = 0; i < 6; i++) { const cut = box(0.16, 0.03, 0.03, mat(0xf0d090), 0, 0.5 + i * 0.45, 0.07, g); cut.rotation.z = 0.7; }
  const flag = cloth(g, 1.7, 1.05, (c, w, h) => {
    c.fillStyle = '#fbfbf6'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#d8d8d0'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6);
    c.fillStyle = '#2a2a40'; c.font = 'bold 120px Anton, Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('PARDON', w / 2, h / 2 + 6);
  });
  flag.position.set(0.95, 2.6, 0);
  g.flag = flag;
  return g;
}

function chipPile(parent, x, z) {
  const g = group(parent, x, 0, z), cols = [0xd8202a, 0x1f3fa8, 0x1a1a1a, 0xf4f4f4, 0x1f8a3a];
  for (let s = 0; s < 5; s++) for (let k = 0; k < 7; k++) {
    const c = cyl(0.2, 0.2, 0.06, mat(cols[(s + k) % cols.length], { roughness: 0.35 }), Math.cos(s * 1.26) * 0.5, 0.03 + k * 0.062, Math.sin(s * 1.26) * 0.5, g, 18);
    c.rotation.y = k;
  }
  return g;
}

function pony(parent) {
  const outer = group(parent);
  const g = group(outer), coat = mat(0x9a6232, { roughness: 0.7 }), mane = mat(0x2a1a0c, { roughness: 0.9 }), white = mat(0xf0ece0);
  const body = ball(0.55, coat, 0, 0.95, 0, g); body.scale.set(0.8, 0.75, 1.35);
  const neck = cyl(0.18, 0.26, 0.8, coat, 0, 1.45, 0.62, g); neck.rotation.x = 0.6;
  const head = group(g, 0, 1.8, 0.95);
  ball(0.24, coat, 0, 0, 0.1, head).scale.set(0.8, 0.8, 1.4);
  box(0.26, 0.22, 0.3, white, 0, -0.08, 0.36, head);
  for (const s of [-1, 1]) mesh(new THREE.ConeGeometry(0.06, 0.22, 6), coat, s * 0.12, 0.26, -0.02, head);
  for (let i = 0; i < 5; i++) ball(0.1, mane, 0, 1.75 - i * 0.12, 0.42 - i * 0.08, g);
  // the neck and head are built along +z, so turn the pony to face its direction of travel
  const tail = cyl(0.05, 0.12, 0.7, mane, 0, 0.9, -0.8, g); tail.rotation.x = -0.6;
  box(0.5, 0.12, 0.6, mat(0xb0202a), 0, 1.38, -0.05, g);
  const legs = [];
  for (const [x, z] of [[-0.25, 0.45], [0.25, 0.45], [-0.25, -0.45], [0.25, -0.45]]) {
    const hip = group(g, x, 0.75, z);
    cyl(0.08, 0.06, 0.7, coat, 0, -0.35, 0, hip);
    box(0.14, 0.08, 0.18, mat(0x1a120c), 0, -0.72, 0.02, hip);
    legs.push(hip);
  }
  g.legs = legs;
  outer.scale.setScalar(1.25);
  g.gallop = (t, rate = 14) => legs.forEach((l, i) => { l.rotation.x = Math.sin(t * rate + (i < 2 ? 0 : Math.PI) + (i % 2) * 0.6) * 0.8; });
  outer.gallop = g.gallop;
  return outer;
}

/* Shows ------------------------------------------------------------------------------------------------- */

function frenchRetreat(S) {
  const env = paris(S);
  const hero = S.win[0];
  S.lose.forEach((a) => bicorne(a));
  const flag = whiteFlag(S.scene);
  const pile = chipPile(S.scene, 2.6, 1.6);
  const chips = S.burst({ count: 90, at: [0.4, 0.6, 0.4], speed: 3.2, up: 3.4, gravity: 7, size: 0.15, colors: [0xd8202a, 0x1f3fa8, 0xf4f4f4, 0xffd23f] });
  const confetti = S.burst({ count: 120, at: [2.6, 6.5, 1], speed: 1.4, up: 0.4, gravity: 2, area: 8, size: 0.09, colors: [0x1f3fa8, 0xf4f4f4, 0xd8202a, 0xffd23f], loop: 2.4 });
  const baguettes = S.lose.map(() => { const b = cyl(0.07, 0.08, 1.1, mat(0xd9a050, { roughness: 0.7 }), 0, 0, 0, S.scene, 10); b.rotation.z = HALF; return b; });
  const words = fx(
    shout(S, 'MON DIEU!', 'chrome', 0.3, 1.9, { y: 0.34, height: 0.13 }),
    shout(S, 'JE ME RENDS!', 'gold', 2.0, 3.9, { y: 0.33, height: 0.16 }),
    shout(S, 'RETREAT!', 'chrome', 4.0, 5.6, { y: 0.34, height: 0.2 }),
    shout(S, 'STRATEGIC WITHDRAWAL', 'gold', 5.8, 8.0, { y: 0.34, height: 0.12 }),
  );
  const RUN = 2.3;
  return (t) => {
    typeof env === "function" ? env(t) : env.tick?.(t);
    S.lose.forEach((a, i) => {
      const x0 = lane(S, i, S.lose.length, 1.55), z0 = 0.2;
      if (t < 1.2) {
        a.set({ ...stand(t, i), armR: [2.6, 0.3, 0.3], armL: [2.2, 0.4, 0.6], headZ: Math.sin(t * 3 + i) * 0.1 }).put(x0, 0, z0, 0);
      } else if (t < RUN) {
        const k = span(t, 1.2, RUN);
        a.set({ ...panic(t * 0.6, i), armR: [2.8, 0.2, 0.2], headX: -0.2 * k }).put(x0, 0, z0, 0);
      } else {
        const k = span(t, RUN + i * 0.08, 6.2 + i * 0.08);
        const trip = i === S.lose.length - 1 && S.lose.length > 1;
        const stumble = trip ? Math.sin(span(t, 3.6, 4.4) * Math.PI) : 0;
        a.set(stumble > 0.1 ? flail(t, i) : backpedal(t, i)).put(x0 + k * (1.2 + (i % 2) * 0.6) * (i % 2 ? 1 : -1) * 0.5 + Math.sin(t * 6 + i) * 0.05, stumble * 0.0, z0 - easeIn(k) * 11, 0, 0, stumble * 0.5);
        a.root.visible = k < 1;
      }
      a.label(a.root.visible, 0.85);
      const b = baguettes[i];
      b.visible = t > RUN + 0.6 + i * 0.2;
      const bk = span(t, RUN + 0.6 + i * 0.2, RUN + 1.4 + i * 0.2);
      b.position.set(x0 + (i % 2 ? 0.6 : -0.6), Math.max(0.08, 1.2 - bk * 1.2) + Math.sin(bk * Math.PI) * 0.6, z0 - 0.6 - i * 0.3 - bk * 0.8);
      b.rotation.set(bk * 5, i, HALF);
    });
    // the white flag: raised by the middle folder, then carried off backwards with them
    const mid = lane(S, Math.floor((S.lose.length - 1) / 2), S.lose.length, 1.55);
    const fk = easeIn(span(t, RUN, 6.2));
    flag.position.set(mid + 0.45, t < 1.2 ? -3.2 + easeOut(span(t, 0.5, 1.2)) * 3.2 : 0, 0.55 - fk * 11);
    flag.rotation.set(-0.15, 0, Math.sin(t * 5) * 0.12 - fk * 0.3);
    flag.visible = t > 0.5 && fk < 1;
    flag.flag.wave(t, 0.16);
    // winner rakes in the pot
    const wk = easeOut(span(t, 4.6, 5.8));
    hero.set(t < 4.6 ? { ...stand(t), armL: [0.4, 0.3, 1.6], armR: [0.4, 0.3, 1.6], headY: -0.3 } : t < 6.2 ? flex(t) : dance(t)).put(lerp(-4.5, 2.2, wk), 0, lerp(2.8, 2.4, wk), lerp(1.2, -0.5, wk));
    hero.label(true, 0.95);
    pile.scale.setScalar(0.6 + 0.4 * wk);
    chips.draw(t > 4.2 && t < 6.4 ? t - 4.2 : -1);
    confetti.draw(t > 5.8 ? t - 5.8 : -1);
    words(t); posse(S, t, -4.6, 3.4);
    shoot(S, t, [
      [0, [0, 2.4, 8.6], [0, 1.6, 0], [0.8, 2.2, 7.8], [0, 1.7, 0], 48],
      [2.0, [-3.2, 1.4, 6.4], [0, 2.0, 0], [-2.2, 1.6, 6.8], [0, 2.0, -0.6], 50],
      [4.0, [1.2, 3.4, 9.5], [0, 1.4, -2.5], [-0.6, 3.8, 10.5], [0, 1.4, -3.5], 52],
      [5.8, [4.6, 1.6, 6.2], [1.8, 1.6, 2.0], [3.4, 2.0, 6.8], [1.2, 1.6, 1.6], 46],
    ], 8, [[2.3, 0.18]]);
    return { flash: flash(t, 2.0, '#ffffff', 0.2), still: 3.2, label: '' };
  };
}

function orcFlight(S) {
  const env = mordor(S);
  const hero = S.win[0];
  S.lose.forEach((a, i) => orcKit(a, i));
  const swords = S.lose.map(() => crudeSword(S.scene));
  const shields = S.lose.map(() => crudeShield(S.scene));
  const embers = S.burst({ count: 160, at: [0, 0.2, -4], speed: 0.6, up: 2.2, gravity: -0.4, area: 16, size: 0.07, shape: 'spark', colors: [0xff8a20, 0xffc040, 0xff4a10], loop: 3.2, life: 4 });
  const dust = S.lose.map((_, i) => S.burst({ count: 18, at: [0, 0.1, 0], speed: 1.6, up: 1.2, gravity: 2, size: 0.16, shape: 'rock', colors: [0x3a2a20, 0x4a3a2a], life: 0.9, seed: 5 + i }));
  const chips = S.burst({ count: 110, at: [0, 6.5, 1.5], speed: 1.2, up: 0.4, gravity: 2.4, area: 7, size: 0.15, colors: [0xffd23f, 0xfff0a0, 0xe0a100], loop: 2.2 });
  const boom = S.boom([-16, 16, -34], 3, [0xfff2b0, 0xff9a1f, 0xff3d12]);
  const words = fx(
    shout(S, 'THE POT IS MINE!', 'fire', 0.25, 1.8, { y: 0.34, height: 0.12 }),
    shout(S, 'FLY, YOU FOLDS!', 'gold', 1.9, 3.6, { y: 0.33, height: 0.17 }),
    shout(S, 'BACK TO THE SHADOW!', 'fire', 3.7, 5.6, { y: 0.34, height: 0.12 }),
    shout(S, 'THE ORCS HAVE FLED!', 'gold', 5.8, 8.0, { y: 0.34, height: 0.13 }),
  );
  const FLEE = 2.1;
  return (t) => {
    typeof env === "function" ? env(t) : env.tick?.(t);
    S.lose.forEach((a, i) => {
      const x0 = lane(S, i, S.lose.length, 1.6), side = x0 >= 0 ? 1 : -1;
      const sw = swords[i], sh = shields[i];
      if (t < 1.3) {
        a.set({ ...stand(t, i), armR: [1.2, 0.4, 0.8], armL: [1.0, 0.6, 1.2], lean: 0.1 }).put(x0, 0, 0.4, 0.1 * side);
        sw.position.set(x0 + 0.55, 1.3, 0.9); sw.rotation.set(-0.4, 0, -0.3);
        sh.position.set(x0 - 0.55, 1.2, 0.75);
      } else if (t < FLEE) {
        a.set({ ...panic(t, i), headX: -0.25 }).put(x0, 0, 0.4, Math.PI * smooth(span(t, 1.5, FLEE)));
        sw.position.set(x0 + 0.55, 1.3 + Math.sin(t * 20) * 0.1, 0.9); sw.rotation.set(-0.4, 0, -0.3 + Math.sin(t * 18) * 0.2);
        sh.position.set(x0 - 0.55, 1.2, 0.75);
      } else {
        const k = span(t, FLEE + i * 0.1, 6.0 + i * 0.1);
        const hop = Math.abs(Math.sin(t * 13 + i)) * 0.12;
        // stampede away from the camera, veering off toward the tower
        a.set(sprint(t, i, 15)).put(x0 + side * k * 2.2 + Math.sin(t * 7 + i) * 0.15, hop, 0.4 - easeIn(k) * 16, Math.PI + side * 0.25, 0, Math.sin(t * 13 + i) * 0.08);
        a.root.visible = k < 1;
        // dropped gear tumbles where they stood
        const dk = span(t, FLEE + i * 0.1, FLEE + 0.8 + i * 0.1);
        sw.position.set(x0 + 0.55 + dk * 0.5, Math.max(0.07, 1.3 - dk * 1.3) + Math.sin(dk * Math.PI) * 0.8, 0.9 - dk * 0.3);
        sw.rotation.set(-0.4 + dk * 2, dk * 3, HALF * dk);
        sh.position.set(x0 - 0.55 - dk * 0.4, Math.max(0.05, 1.2 - dk * 1.2) + Math.sin(dk * Math.PI) * 0.5, 0.75 + dk * 0.4);
        sh.rotation.set(dk * 4, 0, dk * 2);
        if (dk >= 1) { sh.rotation.set(HALF, 0, 0); sh.position.y = 0.05; }
      }
      a.label(a.root.visible, 0.9);
      dust[i].position?.set?.(x0, 0, 0.4);
    });
    embers.draw(t);
    boom.draw(t > 1.8 && t < 3.4 ? t - 1.8 : -1);
    const wk = easeOut(span(t, 4.8, 5.8));
    hero.set(t < 5.4 ? flex(t) : dance(t)).put(lerp(0, 0, wk), 0, lerp(3.6, 2.2, wk), Math.PI * 0 + Math.sin(t) * 0.0);
    hero.root.rotation.y = 0;
    hero.label(t > 4.6, 0.95);
    chips.draw(t > 5.6 ? t - 5.6 : -1);
    words(t); posse(S, t, -3.6, 3.2);
    shoot(S, t, [
      [0, [0, 2.2, 8.4], [0, 1.6, 0], [1.0, 2.0, 7.6], [0, 1.7, 0], 48],
      [1.3, [-2.8, 1.2, 5.6], [0, 1.9, 0], [2.6, 1.4, 5.8], [0, 1.9, 0], 50],
      [FLEE, [0, 4.2, 9.0], [0, 1.6, -3], [0.8, 5.0, 10.5], [0, 1.8, -5], 54],
      [4.6, [3.8, 1.8, 7.2], [0, 1.6, 1.0], [-3.2, 2.4, 7.6], [0, 1.6, 0.6], 48],
      [6.4, [0, 3.0, 9.5], [0, 2.4, -6], [0, 4.5, 11], [0, 3.0, -8], 52],
    ], 8, [[1.9, 0.35], [FLEE, 0.2]]);
    return { flash: flash(t, 1.9, '#ffb050', 0.35), still: 3.0, label: '' };
  };
}

function saloonGetaway(S) {
  const set_ = saloon(S);
  const env = () => {};
  const hero = S.win[0];
  S.lose.forEach((a) => cowboyHat(a));
  const horse = pony(S.scene);
  const dust = S.burst({ count: 60, at: [0, 0.2, 2], speed: 2.2, up: 1.4, gravity: 1.6, size: 0.2, shape: 'rock', colors: [0xc8a070, 0xd8b888, 0xb08858], life: 1.6, seed: 9 });
  const tumble = group(S.scene);
  for (let i = 0; i < 7; i++) ball(0.18 + (i % 3) * 0.05, mat(0x9a7a48, { roughness: 1, flatShading: true }), Math.cos(i * 2.1) * 0.25, Math.sin(i * 1.7) * 0.25, (i % 2) * 0.2, tumble);
  const chips = S.burst({ count: 100, at: [2.8, 6.2, 1.2], speed: 1.2, up: 0.4, gravity: 2.4, area: 6, size: 0.15, colors: [0xffd23f, 0xfff0a0, 0xe0a100, 0xd8202a], loop: 2.2 });
  const cards = S.lose.map((a, i) => {
    const tex = canvasTex(128, 180, (g) => { g.fillStyle = '#f8f4ea'; g.beginPath(); g.roundRect(2, 2, 124, 176, 10); g.fill(); g.strokeStyle = '#1f3fa8'; g.lineWidth = 8; g.strokeRect(10, 10, 108, 160); g.fillStyle = '#b0202a'; g.font = 'bold 70px serif'; g.textAlign = 'center'; g.fillText('FOLD', 64, 105); });
    const m = mesh(new THREE.PlaneGeometry(0.45, 0.63), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide }), 0, 0, 0, S.scene);
    return m;
  });
  const words = fx(
    shout(S, 'I FOLD, PARDNER', 'gold', 0.25, 1.8, { y: 0.34, height: 0.12 }),
    shout(S, 'YEEHAW... NOPE!', 'chrome', 1.9, 3.4, { y: 0.33, height: 0.15 }),
    shout(S, 'YELLOW BELLY!', 'fire', 3.6, 5.4, { y: 0.36, height: 0.15, x: -0.22 }),
    shout(S, 'GONE IN A GALLOP', 'gold', 5.6, 8.0, { y: 0.34, height: 0.13 }),
  );
  const BOLT = 1.6, DOORS = 3.0, MOUNT = 3.9;
  return (t) => {
    typeof env === "function" ? env(t) : env.tick?.(t);
    // doors: kicked open as the coward bolts, then swing and settle
    const open = t < BOLT ? 0 : t < DOORS ? easeOut(span(t, BOLT, BOLT + 0.3)) : Math.max(0, Math.cos((t - DOORS) * 7) * Math.exp(-(t - DOORS) * 1.3));
    set_.doors.forEach(({ hinge, s }) => { hinge.rotation.y = -s * open * 1.7; });
    S.lose.forEach((a, i) => {
      const x0 = lane(S, i, S.lose.length, 1.7);
      cards[i].visible = false;
      if (i === 0) return; // the lead coward gets the horse
      if (t < BOLT) a.set({ ...stand(t, i), headY: Math.sin(t * 2 + i) * 0.3 }).put(x0, 0.25, 0.6, 0);
      else {
        const k = span(t, BOLT + i * 0.12, 4.6 + i * 0.12);
        const side = i % 2 ? 1 : -1;
        a.set(sprint(t, i, 14)).put(lerp(x0, side * (7 + i), easeIn(k)), 0.25 * (1 - span(k, 0, 0.2)), lerp(0.6, 3.5 + i * 0.4, k), side * 1.4, 0);
        a.root.visible = k < 1;
      }
      a.label(a.root.visible, 0.85);
    });
    // the tiny horse: trots in, waits, then bolts to the right with the coward aboard
    if (t < 1.4) { horse.position.set(lerp(9, 2.6, easeOut(span(t, 0, 1.4))), 0.25, 2.6); horse.rotation.y = -HALF; horse.gallop(t, 9); }
    else if (t < MOUNT + 0.3) { horse.position.set(2.6 + Math.sin(t * 3) * 0.05, 0.25, 2.6); horse.rotation.y = -HALF + Math.sin(t * 2) * 0.1; horse.gallop(t * 0.2, 4); }
    else {
      const k = span(t, MOUNT + 0.3, 6.6);
      horse.position.set(lerp(2.6, 14, easeIn(k) * 0.6 + k * 0.4), 0.25 + Math.abs(Math.sin(t * 14)) * 0.08, 2.6);
      horse.rotation.y = HALF; horse.gallop(t, 16);
    }
    const a = S.lose[0];
    if (t < 1.0) {
      a.set({ ...stand(t), armL: [0.3, 0.3, 1.4], armR: [1.6, 0.3, 0.4], headY: 0.4 }).put(-0.6, 0.25, 0.4, 0.3);
    } else if (t < BOLT + 0.2) {
      a.set(panic(t)).put(-0.6, 0.25, 0.4, 0);
    } else if (t < DOORS) {
      const k = span(t, BOLT + 0.2, DOORS);
      a.set(sprint(t, 0, 15)).put(lerp(-0.6, 0, k), 0.25, lerp(0.4, -3.2, k), Math.PI);
    } else if (t < MOUNT) {
      // headfirst dive back out through the doors
      const k = span(t, DOORS, MOUNT);
      a.set({ armL: [2.9, 0.3, 0.1], armR: [2.9, 0.3, 0.1], legL: [-0.3, 0.1, 0.2], legR: [0.2, 0.1, 0.4], lean: 0.2 }).put(0, lerp(0.9, 1.25, Math.sin(k * Math.PI)) , lerp(-3.2, 1.4, k), 0, HALF * 0.9 * Math.sin(Math.min(1, k * 1.3) * HALF) + 0.0, 0);
    } else {
      const k = span(t, MOUNT, MOUNT + 0.35);
      a.set(k < 1 ? flail(t) : { lean: 0.35, armL: [1.3, 0.4, 1.2], armR: [1.3, 0.4, 1.2], legL: [0.2, 0.9, 1.3], legR: [0.2, 0.9, 1.3], headX: -0.1 }).put(horse.position.x, horse.position.y + lerp(1.2, 0.82, k), horse.position.z - 0.25, HALF * 0.7, 0, 0);
    }
    a.label(true, 0.9);
    // folded cards flutter down onto the porch
    cards.forEach((c, i) => {
      const born = 1.0 + i * 0.15, k = span(t, born, born + 1.2);
      c.visible = t >= born;
      c.position.set(lane(S, i, S.lose.length, 1.7) + 0.5 + k * 0.3, lerp(1.6, 0.28, easeIn(k)) + Math.sin(k * Math.PI) * 0.3, 1.2 + k * 0.4);
      c.rotation.set(-HALF * easeOut(k) + (k < 1 ? Math.sin(t * 9 + i) * 0.6 : 0), t * (k < 1 ? 3 : 0) + i, 0);
    });
    dust.draw(t > MOUNT + 0.3 ? ((t - MOUNT - 0.3) % 0.5) : -1);
    dust.position.set(horse.position.x - 0.8, 0.25, horse.position.z);
    const tk = span(t, 4.4, 7.6);
    tumble.visible = tk > 0 && tk < 1;
    tumble.position.set(lerp(-9, 9, tk), 0.45 + Math.abs(Math.sin(tk * 20)) * 0.2, 5.2); tumble.rotation.z = -tk * 18;
    const wk = easeOut(span(t, 4.6, 5.6));
    hero.set(t < 5.6 ? { ...stand(t), armR: [0.2, 0.3, 1.8], armL: [0.6, 0.3, 1.2] } : dance(t)).put(lerp(-3.2, -2.4, wk), 0.25, 1.2, 0.9);
    hero.label(t > 3.6, 0.95);
    chips.draw(t > 5.6 ? t - 5.6 : -1);
    words(t); posse(S, t, -5.2, 2.2);
    shoot(S, t, [
      [0, [0.5, 2.6, 9.2], [0, 1.8, -1], [-0.5, 2.4, 8.4], [0, 1.8, -1], 48],
      [BOLT, [2.6, 1.8, 6.4], [0, 1.8, -2], [1.4, 2.0, 6.8], [0, 1.8, -2.4], 50],
      [DOORS, [-2.4, 1.4, 6.0], [0.6, 1.6, 0], [-1.2, 1.6, 6.4], [1.2, 1.6, 0.6], 50],
      [MOUNT + 0.3, [0, 2.4, 10.5], [2.5, 1.5, 2.4], [1.5, 2.6, 11.5], [4.2, 1.5, 2.4], 50],
      [6.2, [-3.6, 1.6, 6.4], [-2.2, 1.6, 1.0], [-2.6, 1.8, 6.8], [-2.2, 1.7, 1.0], 46],
    ], 8, [[DOORS, 0.2], [MOUNT, 0.25]]);
    return { flash: flash(t, MOUNT, '#fff4d0', 0.2), still: 4.6, label: '' };
  };
}

export const FOLD_SHOWS = {
  'french-retreat': frenchRetreat,
  'orc-flight': orcFlight,
  'saloon-getaway': saloonGetaway,
};
