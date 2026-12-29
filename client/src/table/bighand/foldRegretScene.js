// Bookshelf-dimension parody scene for fold regret ("DON'T FOLD").
// Original 3D bowling-style animation: past self pushes the winning hand into the muck at the poker table
// while future self (same avatar in a dusty vintage space suit) pounds on the endless glowing bookshelf
// dimension behind the wall, knocking a book and a golden chip through the slats — all in vain.
// Pure function of the show clock t (0..10.5s). Original characters, staging, captions, and procedural audio.
import * as THREE from 'three';
import { span, lerp, smooth, easeIn, easeOut, back, clamp, rng, mat, chrome, glow, mesh, box, ball, cyl, group, word, tag, canvasTex } from './engine3d.js';
import { actor } from './actors.js';

const TAU = Math.PI * 2;
const HALF = Math.PI / 2;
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
    if (S.still || d < 0 || d > 0.55) continue;
    const s = power * (1 - d / 0.55) ** 2;
    pos[0] += Math.sin(d * 95) * s;
    pos[1] += Math.sin(d * 81 + 1.7) * s;
    r += Math.sin(d * 69) * s * 0.22;
  }
  S.cam(pos, look, fov, r);
}

const flash = (t, at, color = '#ffd98a', len = 0.35) => (t >= at && t < at + len ? [color, 0.72 * (1 - (t - at) / len)] : null);

function shout(S, text, palette, t0, t1, o = {}) {
  const w = word(text, palette);
  S.camera.add(w);
  w.visible = false;
  return (t) => {
    if (t < t0 || t >= t1) { w.visible = false; return; }
    const out = 1 - span(t, t1 - 0.16, t1);
    S.banner(w, span(t, t0, t0 + 0.24) * out, {
      ...o,
      spin: Math.sin((t - t0) * 2.2) * 0.16 + (1 - easeOut(span(t, t0, t0 + 0.32))) * 2.0,
      tilt: (o.tilt || 0) + Math.sin((t - t0) * 6) * 0.012,
    });
  };
}

/** Original dusty space-suit costume over an existing actor (keeps their real avatar face visible inside). */
function spaceSuit(a) {
  const suit = mat(0xd8d0c0, { roughness: 0.58, metalness: 0.12 });
  const dust = mat(0xa89b84, { roughness: 0.85, metalness: 0.05 });
  const ringM = chrome(0xc8a45c, { roughness: 0.25 });
  const accent = glow(0xffb84d);
  // Dusty chest rig & life-support module
  box(0.58, 0.44, 0.26, suit, 0, 0.38, 0.14, a.torso);
  box(0.28, 0.18, 0.08, dust, 0, 0.42, 0.29, a.torso);
  box(0.18, 0.05, 0.03, accent, 0, 0.45, 0.34, a.torso);
  // Backpack with twin oxygen canisters
  box(0.46, 0.54, 0.24, suit, 0, 0.42, -0.26, a.torso);
  for (const s of [-1, 1]) {
    cyl(0.085, 0.085, 0.46, dust, s * 0.14, 0.42, -0.38, a.torso, 12);
    // Shoulder pads & bulky cuffs
    ball(0.16, dust, s * 0.04, 0.02, 0, a.arms[s < 0 ? 0 : 1].sh);
    cyl(0.105, 0.115, 0.1, ringM, 0, -0.34, 0, a.arms[s < 0 ? 0 : 1].el, 12);
  }
  // Gold collar ring & clear glass dome helmet so their face stays unmistakably clear
  cyl(0.32, 0.36, 0.11, ringM, 0, 0.72, 0, a.torso, 20);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.54, 24, 18),
    new THREE.MeshStandardMaterial({
      color: 0xfff0d4,
      emissive: 0x4a3210,
      emissiveIntensity: 0.25,
      roughness: 0.1,
      metalness: 0.2,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
  );
  dome.position.set(0, 0.06, 0.02);
  a.head.add(dome);
  // Side helmet lamps
  for (const s of [-1, 1]) {
    box(0.08, 0.12, 0.12, ringM, s * 0.52, 0.08, 0.08, a.head);
    ball(0.035, accent, s * 0.53, 0.08, 0.15, a.head);
  }
}

/** Paint a tiny card texture (face-up or patterned back). */
function cardMesh(faceUp = true, rank = 'A', suit = '♠', color = '#111') {
  const tex = canvasTex(128, 180, (g, w, h) => {
    if (faceUp) {
      g.fillStyle = '#fcfaf4';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#c8c0b0';
      g.lineWidth = 6;
      g.strokeRect(3, 3, w - 6, h - 6);
      g.fillStyle = color;
      g.font = 'bold 46px Georgia, serif';
      g.textAlign = 'left';
      g.fillText(rank, 14, 48);
      g.font = '56px Georgia, serif';
      g.textAlign = 'center';
      g.fillText(suit, w / 2, h / 2 + 24);
    } else {
      g.fillStyle = '#6c1624';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#e7c982';
      g.lineWidth = 8;
      g.strokeRect(10, 10, w - 20, h - 20);
      g.strokeStyle = 'rgba(231,201,130,0.45)';
      g.lineWidth = 3;
      g.strokeRect(22, 22, w - 44, h - 44);
    }
  });
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.012, 0.4),
    mat(0xffffff, { map: tex, roughness: 0.42, metalness: 0.05 }),
  );
  m.castShadow = true;
  return m;
}

/** Build the poker room (z > -2.6) + dividing bookshelf wall (z = -2.8) + infinite golden library grid (z < -3.4). */
function buildBookshelfStage(S) {
  S.sky(['#040208', '#0c0610', '#1c0f08', '#2a1608', '#080406'], { stars: 260, seed: 42 });
  S.lights({
    sky: 0xffe4b5,
    ground: 0x24140a,
    hemi: 0.95,
    key: 0xffd28a,
    keyI: 2.3,
    rim: 0xff9b35,
    rimI: 2.6,
    from: [3, 9, 6],
  });

  // Warm ambient point light in the bookshelf dimension so future-self & shelves gleam golden
  const dimLight = new THREE.PointLight(0xffb448, 8.5, 28, 1.3);
  dimLight.position.set(0, 3.2, -6.5);
  S.scene.add(dimLight);

  const tableLight = new THREE.PointLight(0xffe1a8, 4.5, 16, 1.4);
  tableLight.position.set(0, 4.4, 1.2);
  S.scene.add(tableLight);

  // ---- 1. Poker room floor & warm saloon/study mood (z: -2.8 .. +9) ----
  const floorTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#2b1b12';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#1b100a';
    g.lineWidth = 3;
    for (let y = 0; y < h; y += 32) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    }
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(6, 6);
  const floor = mesh(new THREE.PlaneGeometry(16, 14), mat(0xffffff, { map: floorTex, roughness: 0.7 }), 0, 0, 4.0, S.scene);
  floor.rotation.x = -HALF;

  // Poker table (mahogany rail + green baize felt)
  const tableG = group(S.scene, 0, 0, 1.5);
  cyl(0.45, 0.75, 1.05, mat(0x3a1e10, { roughness: 0.55 }), 0, 0.52, 0, tableG, 16);
  const rail = cyl(2.35, 2.35, 0.2, mat(0x4f2612, { roughness: 0.42 }), 0, 1.08, 0, tableG, 36);
  rail.scale.set(1.22, 1, 0.78);
  const felt = cyl(2.08, 2.08, 0.22, mat(0x16633b, { roughness: 0.85, metalness: 0.02 }), 0, 1.09, 0, tableG, 36);
  felt.scale.set(1.22, 1, 0.78);

  // Overhead pendant lamp
  cyl(0.03, 0.03, 2.2, chrome(0x705838), 0, 5.4, 0, tableG, 8);
  cyl(0.28, 0.68, 0.36, mat(0x1f4f32, { roughness: 0.35, metalness: 0.3 }), 0, 4.2, 0, tableG, 20);
  ball(0.18, glow(0xffe8b0), 0, 4.02, 0, tableG);

  // Pot chip stacks in center of felt
  const chipCols = [0xd93838, 0x2563eb, 0xeab308, 0xf8fafc, 0x16a34a];
  const R = rng(13);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const rad = 0.22 + (i % 3) * 0.16;
    const h = 0.1 + R() * 0.24;
    cyl(0.09, 0.09, h, mat(chipCols[i % chipCols.length], { roughness: 0.3, metalness: 0.2 }), Math.cos(a) * rad, 1.2 + h / 2, Math.sin(a) * rad - 0.18, tableG, 14);
  }

  // 5 community cards on the felt
  const boardDefs = [['K', '♠', '#111'], ['K', '♥', '#c62828'], ['9', '♦', '#c62828'], ['4', '♣', '#111'], ['2', '♠', '#111']];
  boardDefs.forEach(([rk, st, col], idx) => {
    const c = cardMesh(true, rk, st, col);
    c.position.set((idx - 2) * 0.34, 1.21, -0.35);
    tableG.add(c);
  });

  // Wooden chair for past self
  const chair = group(S.scene, 0, 0, 3.18);
  const woodM = mat(0x4a2511, { roughness: 0.55 });
  box(0.86, 0.1, 0.78, woodM, 0, 0.85, 0, chair);
  box(0.86, 1.05, 0.1, woodM, 0, 1.4, 0.36, chair);
  for (const sx of [-0.36, 0.36]) for (const sz of [-0.32, 0.32]) box(0.09, 0.85, 0.09, woodM, sx, 0.42, sz, chair);

  // Past self's two hole cards (animated sliding into the muck!)
  const holeL = cardMesh(false);
  const holeR = cardMesh(false);
  holeL.position.set(-0.22, 1.215, 0.82);
  holeR.position.set(0.14, 1.218, 0.84);
  tableG.add(holeL, holeR);

  // ---- 2. Dividing Bookshelf Wall (z = -2.8) with glowing slats! ----
  const shelfG = group(S.scene, 0, 0, -2.8);
  const shelfWood = mat(0x3b1f12, { roughness: 0.6 });
  // Vertical dividers (leaving clear glowing vertical channels between them)
  for (const x of [-4.2, -2.1, -0.7, 0.7, 2.1, 4.2]) {
    box(0.16, 6.4, 0.72, shelfWood, x, 3.2, 0, shelfG);
  }
  // Horizontal shelves
  for (const y of [0.3, 1.35, 2.4, 3.45, 4.5, 5.55, 6.4]) {
    box(8.8, 0.12, 0.76, shelfWood, 0, y, 0, shelfG);
  }
  // Books packed onto the shelves (leaving the center eye-level shelf at y=2.4..3.45 partially open so future self peeks through!)
  const bookCols = [0x8b2635, 0x224870, 0x2f6b47, 0x9b6b28, 0x5c376d, 0x7c3a22, 0x364958];
  const BR = rng(77);
  for (let row = 0; row < 5; row++) {
    const sy = 0.36 + row * 1.05;
    for (let x = -3.9; x <= 3.9; x += 0.28) {
      // Leave hero peek-window at center-left & center-right on row 2 (y=2.46)
      if (row === 2 && Math.abs(x) < 0.62) continue;
      if (BR() < 0.14) continue;
      const bh = 0.56 + BR() * 0.28;
      const bw = 0.14 + BR() * 0.08;
      box(bw, bh, 0.52, mat(bookCols[Math.floor(BR() * bookCols.length)], { roughness: 0.65 }), x, sy + bh / 2, 0.04, shelfG);
    }
  }
  // Glowing golden light-slats peeking through the back of the hero window
  for (const gx of [-0.52, -0.18, 0.18, 0.52]) {
    box(0.035, 1.0, 0.05, glow(0xffd27a, { transparent: true, opacity: 0.7 }), gx, 2.95, -0.34, shelfG);
  }

  // Hero knocked-out book + golden poker chip (flies out of the center shelf at t = 5.25s!)
  const flyBook = group(S.scene, 0.15, 2.8, -2.55);
  box(0.18, 0.62, 0.44, mat(0xa8202c, { roughness: 0.45 }), 0, 0, 0, flyBook);
  box(0.19, 0.54, 0.06, chrome(0xffd34d), 0, 0, 0.21, flyBook); // gold spine trim
  const flyChip = cyl(0.14, 0.14, 0.04, chrome(0xffcf40, { emissive: 0x6b4400 }), -0.18, 2.75, -2.55, S.scene, 18);

  // ---- 3. Infinite Glowing Bookshelf Dimension (z = -4.2 to -34) ----
  const tessG = group(S.scene, 0, 0, -4.4);
  const beamAmber = glow(0xffb444, { transparent: true, opacity: 0.58 });
  const beamPale = glow(0xffe6a8, { transparent: true, opacity: 0.42 });
  const threadMat = glow(0xffcc66, { transparent: true, opacity: 0.34 });
  const darkShelf = mat(0x2a180d, { roughness: 0.55, emissive: 0x221004 });

  // Receding rings of glowing library frames & golden timeline strings
  for (let d = 0; d < 8; d++) {
    const z = -d * 3.4;
    // Left & right receding glowing vertical pillars + floating shelf bands
    for (const x of [-5.8, -3.2, -1.2, 1.2, 3.2, 5.8]) {
      box(0.08, 16, 0.08, d % 2 ? beamAmber : beamPale, x, 3.2, z, tessG);
      // Floating glowing book blocks along the pillars
      if (Math.abs(x) >= 3.2) {
        box(0.7, 0.12, 2.2, darkShelf, x, 1.4 + (d % 3) * 1.5, z - 1.1, tessG);
        box(0.7, 0.12, 2.2, darkShelf, x, 4.4 - (d % 2) * 1.1, z - 1.1, tessG);
      }
    }
    // Horizontal golden lattice bars above & below
    for (const y of [-1.4, 0.4, 2.4, 4.6, 6.8]) {
      box(13, 0.055, 0.055, y === 2.4 || y === 4.6 ? beamAmber : threadMat, 0, y, z, tessG);
    }
  }
  // Longitudinal golden timeline threads stretching deep into the void
  for (const x of [-4.5, -2.2, -0.8, 0.8, 2.2, 4.5]) {
    for (const y of [0.2, 1.8, 3.6, 5.4]) {
      box(0.03, 0.03, 28, threadMat, x, y, -14, tessG);
    }
  }

  // Volumetric golden sunbeams slanting across the bookshelf dimension
  const b1 = S.beam(0xffc966, 0.5, 3.2, 12, 0.18, tessG);
  b1.position.set(-2.4, 7.2, -2.0);
  b1.rotation.z = -0.35;
  const b2 = S.beam(0xffa833, 0.4, 2.8, 11, 0.16, tessG);
  b2.position.set(2.6, 6.8, -4.5);
  b2.rotation.z = 0.32;

  // Floating golden dust motes in the tesseract
  const dust = S.burst({
    count: 90,
    at: [0, 2.4, -5.8],
    speed: 0.7,
    up: 0.4,
    gravity: -0.05,
    size: 0.055,
    shape: 'spark',
    colors: [0xffe49e, 0xffb84d, 0xffffff],
    life: 4.5,
    loop: 4.5,
    area: 8,
    floor: -4,
    seed: 19,
  });

  // Impact sparks when future-self pounds the bookshelf
  const poundSparks = S.burst({
    count: 34,
    at: [0, 2.85, -3.5],
    speed: 3.4,
    up: 2.2,
    gravity: 3.8,
    size: 0.06,
    shape: 'spark',
    colors: [0xffd875, 0xff9d2e, 0xffffff],
    life: 0.9,
    seed: 31,
  });

  return { tableG, holeL, holeR, flyBook, flyChip, tessG, dust, poundSparks, dimLight };
}

export const FOLD_REGRET_SHOWS = {
  'bookshelf-regret'(S) {
    const past = S.win[0];
    // Hide any extra actors so the scene is strictly past self vs. future self
    for (let i = 1; i < S.win.length; i++) S.win[i].root.visible = false;
    for (const l of S.lose) { l.root.visible = false; l.label(false); }

    const future = actor(S.scene, past.person, { shirt: 0xd8d0c0, pants: 0xc2bab0, label: false });
    spaceSuit(future);
    const futureTag = tag(`FUTURE ${past.person.name.toUpperCase()}`, { bg: 'rgba(28,16,4,.86)', fg: '#ffe38f', edge: '#ffb84d', height: 0.28 });
    S.scene.add(futureTag);

    const env = buildBookshelfStage(S);

    const wDontFold = shout(S, "DON'T FOLD!", 'gold', 2.75, 4.1, { y: 0.44, scale: 0.36 });
    const wStay = shout(S, 'STAY!', 'fire', 4.1, 5.2, { y: 0.44, scale: 0.42 });
    const wCall = shout(S, 'PLEASE... CALL!', 'gold', 5.55, 6.9, { y: 0.42, scale: 0.34 });
    const wFolded = shout(S, 'FOLDED.', 'fire', 8.8, 10.5, { y: 0.26, scale: 0.56 });
    const potText = String(S.pot || '').replace(/^\+/, '');
    const wPot = shout(S, potText ? `LOST ${potText}` : 'BEST HAND GONE', 'gold', 9.05, 10.5, { y: -0.32, scale: 0.34 });

    const shots = [
      // 0.0 - 2.4: Slow push on past self at the poker table contemplating folding
      [0.0, [2.3, 2.55, 4.6], [0, 1.45, 1.5], [1.45, 2.15, 3.65], [0, 1.42, 1.35], 45, 0],
      // 2.4 - 3.9: Hard cut behind the bookshelf — golden endless library dimension, future self pounding!
      [2.4, [-2.5, 3.1, -7.8], [0, 2.75, -3.5], [-1.5, 2.9, -6.0], [0, 2.8, -3.3], 52, -0.04],
      // 3.9 - 5.2: Front-three-quarter angle through the golden slats showing future self's face inside the helmet screaming STAY!
      [3.9, [1.55, 2.85, -3.35], [0, 2.65, -4.15], [1.2, 2.8, -3.25], [0, 2.65, -4.15], 48, 0.03],
      // 5.2 - 7.0: Back in the poker room — book & golden chip fly out of the glowing shelf past past self!
      [5.2, [-2.6, 2.85, 2.8], [0, 2.1, -1.6], [-2.0, 2.2, 3.4], [0, 1.55, 0.2], 48, 0.02],
      // 7.0 - 8.1: Past self casually flicking both cards into the muck (face + hands clearly visible)
      [7.0, [2.15, 2.45, 3.15], [0, 1.48, 1.7], [1.75, 2.25, 2.75], [0, 1.38, 1.55], 46, 0],
      // 8.1 - 8.8: Brief devastating cut to future self slumping back into the golden void
      [8.1, [1.5, 2.95, -6.4], [0, 2.6, -4.4], [2.4, 3.25, -8.8], [0, 2.5, -5.0], 50, 0.05],
      // 8.8 - 10.5: Wide epic pull through the endless bookshelf dimension for "FOLDED." end card
      [8.8, [0.4, 3.1, -7.2], [0, 2.7, -16.0], [-0.4, 3.6, -11.5], [0, 2.7, -22.0], 56, 0],
    ];
    const hits = [[3.1, 0.16], [3.85, 0.18], [4.55, 0.22], [5.28, 0.28]];

    const at = new THREE.Vector3();

    return (t) => {
      shoot(S, t, shots, 10.5, hits);

      // Subtle pulse on the cosmic bookshelf dimension light
      env.dimLight.intensity = 7.8 + Math.sin(t * 3.4) * 1.4 + (t > 2.4 && t < 5.6 ? 2.0 : 0);
      env.dust.draw(t);

      // ---- Past self at the poker table ----
      const foldStart = span(t, 0.8, 2.35);
      const foldPush = smooth(span(t, 7.05, 8.05));
      const shrug = smooth(span(t, 8.05, 8.7));
      past.put(0, 0.36, 2.98, Math.PI); // seated facing the table (-z)
      past.set({
        crouch: 0.45,
        lean: 0.18 - shrug * 0.32,
        headX: 0.22 - shrug * 0.28,
        headY: Math.sin(t * 1.3) * 0.08,
        armL: [0.65 + foldStart * 0.35 + foldPush * 0.55 - shrug * 0.5, 0.25 + shrug * 0.55, 0.85 - foldPush * 0.45],
        armR: [0.65 + foldStart * 0.35 + foldPush * 0.55 - shrug * 0.5, 0.25 + shrug * 0.55, 0.85 - foldPush * 0.45],
        legL: [1.1, 0.12, 1.15],
        legR: [1.1, 0.12, 1.15],
      });
      past.label(t < 2.4 || (t >= 5.2 && t < 8.1), 0.78);

      // Past self's two cards sliding across the felt into the muck
      const cardSlide = smooth(span(t, 0.9, 2.35)) * 0.25 + smooth(span(t, 7.05, 8.1)) * 0.75;
      env.holeL.position.set(lerp(-0.22, -0.08, cardSlide), 1.215, lerp(0.82, -0.05, cardSlide));
      env.holeL.rotation.y = lerp(-0.14, 0.45, cardSlide);
      env.holeR.position.set(lerp(0.14, 0.1, cardSlide), 1.218, lerp(0.84, -0.1, cardSlide));
      env.holeR.rotation.y = lerp(0.16, -0.35, cardSlide);

      // ---- Future self floating & pounding behind the bookshelf ----
      const floatY = 1.35 + Math.sin(t * 2.1) * 0.16;
      const poundPhase = t >= 2.4 && t < 7.0;
      const slump = smooth(span(t, 8.0, 9.2));
      const fz = lerp(-4.15, -6.2, slump);
      future.put(0, floatY - slump * 0.3, fz, 0); // facing +z straight through the bookshelf at past self!

      if (poundPhase) {
        const beat = Math.sin((t - 2.4) * 8.6);
        const slam = t >= 5.15 && t <= 5.55 ? 1 : 0;
        future.set({
          lean: 0.24 + slam * 0.18,
          headX: -0.06,
          headY: Math.sin(t * 5.2) * 0.18,
          armL: [1.55 + Math.max(0, beat) * 0.65 + slam * 0.35, 0.32, 0.35],
          armR: [1.55 + Math.max(0, -beat) * 0.65 + slam * 0.35, 0.32, 0.35],
          legL: [0.35 + Math.sin(t * 3.4) * 0.22, 0.15, 0.55],
          legR: [-0.25 - Math.sin(t * 3.4) * 0.22, 0.15, 0.45],
        });
      } else if (t >= 7.0) {
        // Despair: hands on helmet, drifting back into the infinite grid
        future.set({
          lean: 0.32 * slump,
          headX: 0.38 * slump,
          armL: [1.85, 0.55, 1.55],
          armR: [1.85, 0.55, 1.55],
          legL: [0.25, 0.18, 0.5],
          legR: [-0.15, 0.18, 0.4],
        });
      } else {
        future.set({
          lean: 0.15,
          armL: [1.3, 0.25, 0.4],
          armR: [1.3, 0.25, 0.4],
        });
      }

      // Keep FUTURE tag over future self's helmet when behind the shelf
      futureTag.visible = (t >= 2.4 && t < 5.2) || (t >= 8.1 && t < 9.1);
      if (futureTag.visible) {
        future.root.updateWorldMatrix(true, true);
        future.head.getWorldPosition(at);
        futureTag.position.set(at.x, at.y + 0.9, at.z);
      }

      // Pound impact sparks
      const lastHit = hits.reduce((acc, [ht]) => (t >= ht ? ht : acc), -10);
      env.poundSparks.draw(t - lastHit);

      // ---- Book & golden chip knocked through the shelf at t = 5.25s ----
      const kFly = span(t, 5.25, 6.55);
      if (kFly <= 0) {
        env.flyBook.position.set(0.18, 2.82, -2.55);
        env.flyBook.rotation.set(0, 0, 0);
        env.flyChip.position.set(-0.18, 2.72, -2.55);
        env.flyChip.rotation.set(HALF, 0, 0);
      } else {
        const yBook = Math.max(0.18, 2.82 + kFly * 0.9 - 4.6 * kFly * kFly);
        env.flyBook.position.set(lerp(0.18, 0.95, easeOut(kFly)), yBook, lerp(-2.55, -0.35, easeOut(kFly)));
        env.flyBook.rotation.set(kFly * 5.2, kFly * 3.1, kFly * 2.4);

        const yChip = Math.max(0.05, 2.72 + kFly * 1.3 - 4.9 * kFly * kFly);
        env.flyChip.position.set(lerp(-0.18, -0.85, easeOut(kFly)), yChip, lerp(-2.55, 0.15, easeOut(kFly)));
        env.flyChip.rotation.set(kFly * 10, kFly * 6, 0);
      }

      // WordArt shouts
      wDontFold(t);
      wStay(t);
      wCall(t);
      wFolded(t);
      wPot(t);

      // Captions & flashes
      let label = '';
      if (t < 2.4) label = 'THE FOLD...';
      else if (t < 4.1) label = 'FUTURE YOU: "DON\'T FOLD!"';
      else if (t < 5.2) label = 'FUTURE YOU: "STAY!"';
      else if (t < 7.0) label = 'FUTURE YOU: "PLEASE... CALL!"';
      else if (t < 8.8) label = 'YOU FOLDED ANYWAY.';
      else label = potText ? `WOULD HAVE WON ${potText}` : 'FOLDED THE WINNER.';

      return {
        still: 3.6,
        flash: flash(t, 2.4, '#ffcf70', 0.28) || flash(t, 5.25, '#ffe8a8', 0.32) || flash(t, 8.8, '#ff9440', 0.35),
        label,
      };
    };
  },
};

export const FOLD_REGRET_CUES = {
  'bookshelf-regret': [
    [0.15, 'organSwell'],
    [1.2, 'cardSlide'],
    [2.45, 'organSwell'],
    [3.1, 'thud'],
    [3.85, 'thud'],
    [4.55, 'thud'],
    [5.25, 'thud'],
    [5.35, 'bookDrop'],
    [5.9, 'organSwell'],
    [7.15, 'cardSlide'],
    [8.8, 'organChord'],
  ],
};
