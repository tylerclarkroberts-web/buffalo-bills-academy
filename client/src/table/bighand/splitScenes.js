// Ten bowling-alley-style 3D parody cutscenes for big split pots (7 two-way, 3 three-way).
// Built on the exact same Three.js stage, avatar-face compositing, WordArt, and timing system as scenes3d.js & bigWinScenes.js.
// Original 3D parody art only — no film clips, stills, logos, or copyrighted assets.
import * as THREE from 'three';
import { span, lerp, smooth, easeIn, easeOut, back, clamp, rng, mat, chrome, glow, mesh, box, ball, cyl, group, word, tag, canvasTex } from './engine3d.js';
import { actor, stand, flex, cheer, panic, dance, shades } from './actors.js';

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
    if (S.still || d < 0 || d > 0.55) continue;
    const s = power * (1 - d / 0.55) ** 2;
    pos[0] += Math.sin(d * 97) * s; pos[1] += Math.sin(d * 83 + 2) * s;
    r += Math.sin(d * 71) * s * 0.25;
  }
  S.cam(pos, look, fov, r);
}

const flash = (t, at, color = '#ffffff', len = 0.38) => (t >= at && t < at + len ? [color, 0.9 * (1 - (t - at) / len)] : null);
const fx = (...list) => (t) => list.forEach((f) => f(t));

function shout(S, text, palette, t0, t1, o = {}) {
  const w = word(text, palette);
  S.camera.add(w); w.visible = false;
  return (t) => {
    if (t < t0 || t >= t1) { w.visible = false; return; }
    const out = 1 - span(t, t1 - 0.16, t1);
    S.banner(w, span(t, t0, t0 + 0.24) * out, { ...o, spin: Math.sin((t - t0) * 2.6) * 0.2 + (1 - easeOut(span(t, t0, t0 + 0.3))) * 2.1, tilt: (o.tilt || 0) + Math.sin((t - t0) * 7) * 0.015 });
  };
}

/** Ensure we have n winner actors on stage (real avatars first; fallback clone only if preview had fewer). */
function winnersN(S, n) {
  const list = [...S.win];
  while (list.length < n) {
    const src = S.lose[list.length - S.win.length] || S.win[0];
    const p = src ? { ...src.person, name: src.person?.name || `PLAYER ${list.length + 1}` } : { name: `PLAYER ${list.length + 1}`, img: null, color: '#ffd34d' };
    list.push(actor(S.scene, p, { win: true }));
  }
  // Hide unused extra actors so the stage stays crisp
  S.win.slice(n).forEach((a) => { a.root.visible = false; a.label(false); });
  return list.slice(0, n);
}

function hideLosers(S) {
  S.lose.forEach((a) => { a.root.visible = false; a.label(false); });
}

/** A glossy poker chip stack prop. */
function chipPile(parent, { count = 8, radius = 0.28, color = 0xffc933, accent = 0x22c55e } = {}) {
  const g = group(parent);
  const gold = chrome(color, { roughness: 0.2, metalness: 0.7 });
  const rim = mat(accent, { roughness: 0.3 });
  const cash = mat(0x2ea043, { roughness: 0.5 });
  for (let i = 0; i < count; i++) {
    cyl(radius, radius, 0.07, i % 3 === 0 ? rim : gold, (i % 2 ? 0.02 : -0.02), 0.035 + i * 0.072, (i % 3 - 1) * 0.02, g, 16);
  }
  // crisp cash bundle beside stack
  box(0.42, 0.14, 0.24, cash, radius + 0.18, 0.07, 0.06, g);
  box(0.1, 0.15, 0.25, mat(0xfef08a), radius + 0.18, 0.07, 0.06, g);
  return g;
}

/** A tied-top canvas money bag with a bold green $ sign. */
function moneyBag(parent) {
  const g = group(parent);
  const bagTex = canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#e5cfa0'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#15803d'; ctx.font = 'bold 76px Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('$', w / 2, h / 2 + 4);
  });
  const bagM = mat(0xffffff, { map: bagTex, roughness: 0.75, metalness: 0.05 });
  ball(0.36, bagM, 0, 0.34, 0, g).scale.set(1.05, 0.95, 1.0);
  cyl(0.14, 0.22, 0.2, mat(0xd8bf8a, { roughness: 0.8 }), 0, 0.72, 0, g, 12);
  cyl(0.16, 0.16, 0.06, mat(0x9a3412), 0, 0.65, 0, g, 12);
  return g;
}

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
/* 1. MEN IN BLACK (2-way): Black suits & shades, neuralyzer flash, "YOU NEVER SAW THIS POT" -> 2 piles   */
/* ====================================================================================================== */
function mibSplit(S) {
  S.sky(['#050a18', '#0c1d3d', '#163868', '#22598f', '#3c8ac2'], { stars: 90, clouds: 0 });
  S.lights({ sky: 0xd0ecff, ground: 0x162440, hemi: 1.05, key: 0xffffff, keyI: 2.0, rim: 0x38bdf8, rimI: 2.6, from: [4, 10, 8] });
  S.ground((g, w, h) => {
    g.fillStyle = '#0d1526'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(56,189,248,0.22)'; g.lineWidth = 4;
    for (let i = 0; i <= 8; i++) { const p = (i / 8) * w; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
  }, { repeat: 10, roughness: 0.14, metalness: 0.55 });
  // Sleek sci-fi HQ arch rings in background
  for (let i = 0; i < 3; i++) {
    const ring = mesh(new THREE.TorusGeometry(4.6 + i * 1.4, 0.1, 12, 48), chrome(0x64748b, { emissive: 0x0ea5e9, emissiveIntensity: 0.35 }), 0, 2.6, -5 - i * 2.5, S.scene);
    ring.scale.y = 0.72;
  }

  const [a0, a1] = winnersN(S, 2);
  // Crisp black suits, white V-shirt, thin black tie, glossy shades
  [a0, a1].forEach((a) => {
    a.top.color.set(0x0f1117); a.low.color.set(0x0f1117);
    box(0.22, 0.34, 0.05, mat(0xf8fafc, { roughness: 0.4 }), 0, 0.44, 0.24, a.torso);
    box(0.06, 0.3, 0.06, mat(0x09090b), 0, 0.42, 0.26, a.torso);
    shades(a);
  });
  // Neuralyzer in agent 0's right hand
  const neur = group(a0.arms[1].hand, 0, -0.06, 0.16);
  cyl(0.045, 0.045, 0.38, chrome(0xe2e8f0), 0, 0.1, 0, neur, 12);
  const redTip = ball(0.065, glow(0xff2244), 0, 0.3, 0, neur);
  const redFlare = S.flare(0xff2244, 1.8, neur); redFlare.position.set(0, 0.3, 0);

  // Center pot + two split piles
  const bigPot = chipPile(S.scene, { count: 14, radius: 0.42, color: 0xffd34d, accent: 0x38bdf8 });
  bigPot.position.set(0, 0, 0.3);
  const pileL = chipPile(S.scene, { count: 9, radius: 0.32, color: 0xffd34d, accent: 0x22c55e });
  const pileR = chipPile(S.scene, { count: 9, radius: 0.32, color: 0xffd34d, accent: 0x22c55e });
  pileL.visible = pileR.visible = false;

  const wave = S.shockwave(0x7dd3fc, 6.5); wave.position.set(0, 1.4, 0.4);
  const sparks = S.burst({ count: 70, at: [0, 1.3, 0.4], speed: 6.2, up: 3.5, gravity: 6, size: 0.12, shape: 'spark', colors: [0xffffff, 0x38bdf8, 0xffd34d], life: 1.5, seed: 101 });
  const chipsB = S.burst({ count: 55, at: [0, 0.7, 0.3], speed: 4.8, up: 5.5, gravity: 10, size: 0.14, shape: 'chip', colors: [0xffd34d, 0x38bdf8, 0x22c55e], life: 2.0, seed: 102 });

  const words = fx(
    shout(S, 'LOOK RIGHT HERE', 'chrome', 0.25, 1.65, { y: 0.36, height: 0.15 }),
    shout(S, 'FLASH!', 'fire', 1.8, 2.45, { y: 0.36, height: 0.25 }),
    shout(S, 'YOU NEVER SAW THIS POT', 'gold', 2.45, 4.6, { y: 0.36, height: 0.14 }),
  );
  const FLASH = 1.8;
  return (t) => {
    const pre = t < FLASH;
    if (pre) {
      const raise = smooth(span(t, 0.4, 1.5));
      a0.set({ ...stand(t, 0), armR: [1.45 * raise, 0.2, 0.45 * raise], armL: [0.1, 0.25, 0.3] }).put(-1.15, 0, 0.2, 0.22);
      a1.set({ ...stand(t, 1), armL: [0.2, 0.25, 0.4], armR: [0.1, 0.25, 0.3] }).put(1.15, 0, 0.2, -0.22);
      bigPot.visible = true; bigPot.rotation.y = t * 1.4;
      pileL.visible = pileR.visible = false;
      redFlare.scale.setScalar(0.5 + raise * 2.2 + Math.sin(t * 28) * 0.2);
      redTip.scale.setScalar(1 + raise * 0.5);
    } else {
      const k = easeOut(span(t, FLASH, FLASH + 0.65));
      bigPot.visible = false;
      pileL.visible = pileR.visible = true;
      pileL.position.set(lerp(0, -1.65, k), Math.sin(k * Math.PI) * 0.6, 0.85);
      pileR.position.set(lerp(0, 1.65, k), Math.sin(k * Math.PI) * 0.6, 0.85);
      pileL.rotation.y = pileR.rotation.y = t * 1.8;
      a0.set({ ...flex(t), armR: [0.9, 0.5, 0.5] }).put(lerp(-1.15, -1.05, k), 0, 0.2, 0.15);
      a1.set({ ...flex(t + 0.5) }).put(lerp(1.15, 1.05, k), 0, 0.2, -0.15);
      redFlare.scale.setScalar(Math.max(0.01, 3.5 * (1 - span(t, FLASH, FLASH + 0.5))));
    }
    a0.label(true, 0.9); a1.label(true, 0.9);
    // Losers dazed in background
    S.lose.forEach((l, i) => {
      const x = (i - (S.lose.length - 1) / 2) * 1.35;
      l.set(pre ? stand(t, i) : { ...stand(t, i), headZ: Math.sin(t * 6 + i) * 0.35, crouch: 0.18 }).put(x, 0, -2.5, 0);
      l.label(true, 0.82);
    });
    wave.draw(span(t, FLASH, FLASH + 0.8));
    sparks.draw(t >= FLASH ? t - FLASH : -1);
    chipsB.draw(t >= FLASH + 0.1 ? t - FLASH - 0.1 : -1);
    shoot(S, t, [
      [0, [0, 2.2, 6.2], [0, 1.5, 0], [0, 2.0, 5.1], [0, 1.6, 0]],
      [FLASH, [-0.3, 2.3, 6.5], [0, 1.4, 0.3], [0.4, 2.1, 5.6], [0, 1.5, 0.3]],
    ], 4.6, [[FLASH, 0.28]]);
    words(t);
    return { flash: flash(t, FLASH, '#e0f7ff', 0.45), label: t >= FLASH ? 'NEURALYZED · 2-WAY SPLIT' : 'AGENT FLASH', still: 3.1 };
  };
}

/* ====================================================================================================== */
/* 2. DUMB & DUMBER (2-way): Orange & baby-blue tuxes, mini-scooter with pot in a gold sidecar!           */
/* ====================================================================================================== */
function dumbDumberSplit(S) {
  S.sky(['#2563eb', '#60a5fa', '#93c5fd', '#dbeafe', '#ffffff'], { stars: 0, clouds: 10 });
  S.lights({ sky: 0xeef6ff, ground: 0x3b6e3b, hemi: 1.1, key: 0xfff8e0, keyI: 2.0, rim: 0x7dd3fc, rimI: 1.6, from: [6, 12, 8] });
  S.ground((g, w, h) => {
    g.fillStyle = '#334155'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#facc15'; for (let x = 20; x < w; x += 64) g.fillRect(x, h / 2 - 4, 34, 8);
  }, { repeat: 12, roughness: 0.55 });
  // Snowy Aspen mountain peaks & pine trees along the roadside
  for (let i = -4; i <= 4; i++) {
    const hgt = 5.5 + (Math.abs(i) % 3) * 2.2;
    mesh(new THREE.ConeGeometry(4.2, hgt, 5), mat(0x64748b, { roughness: 0.8 }), i * 6.5, hgt / 2 - 0.2, -14, S.scene);
    mesh(new THREE.ConeGeometry(1.6, hgt * 0.36, 5), mat(0xf8fafc, { roughness: 0.5 }), i * 6.5, hgt * 0.82 - 0.2, -14, S.scene);
    cyl(0.18, 0.22, 1.0, mat(0x78350f), i * 4.2, 0.5, -5.5, S.scene, 8);
    mesh(new THREE.ConeGeometry(1.0, 2.6, 8), mat(0x166534), i * 4.2, 2.1, -5.5, S.scene);
  }

  const [a0, a1] = winnersN(S, 2);
  hideLosers(S);
  // Orange tux + top hat for winner 0; Baby-blue tux + top hat for winner 1
  const dressTux = (a, hex) => {
    a.top.color.set(hex); a.low.color.set(hex);
    box(0.22, 0.38, 0.06, mat(0xffffff), 0, 0.42, 0.24, a.torso);
    box(0.18, 0.07, 0.08, mat(hex), 0, 0.58, 0.26, a.torso); // bow tie
    // tall top hat
    const hat = group(a.head, 0, 0.52, 0);
    cyl(0.46, 0.46, 0.05, mat(hex), 0, 0, 0, hat, 18);
    cyl(0.29, 0.27, 0.44, mat(hex), 0, 0.24, 0, hat, 18);
    cyl(0.285, 0.285, 0.07, mat(0x111111), 0, 0.07, 0, hat, 18);
  };
  dressTux(a0, 0xff6a14);
  dressTux(a1, 0x5ec8ff);

  // Mini-scooter + gold sidecar stuffed with the pot!
  const rig = group(S.scene, 0, 0, 0);
  // Scooter body
  box(1.9, 0.38, 0.6, mat(0xdc2626, { roughness: 0.25, metalness: 0.35 }), 0, 0.55, 0, rig);
  box(0.55, 0.45, 0.5, mat(0x1e293b), -0.35, 0.85, 0, rig); // seat
  cyl(0.05, 0.05, 1.0, chrome(0xe2e8f0), 0.78, 1.0, 0, rig, 10).rotation.z = -0.25; // fork
  box(0.1, 0.08, 0.95, chrome(0xe2e8f0), 0.65, 1.48, 0, rig); // handlebars
  ball(0.14, glow(0xfef08a), 0.95, 1.05, 0, rig); // headlight
  const wheels = [
    cyl(0.32, 0.32, 0.2, mat(0x111827), -0.75, 0.32, 0, rig, 16),
    cyl(0.32, 0.32, 0.2, mat(0x111827), 0.85, 0.32, 0, rig, 16),
    cyl(0.28, 0.28, 0.18, mat(0x111827), 0.1, 0.28, 1.55, rig, 16),
  ];
  wheels.forEach((w) => { w.rotation.x = HALF; });
  // Sidecar attached at +z
  box(0.2, 0.12, 1.15, chrome(0xd8dee9), 0.0, 0.38, 0.85, rig);
  box(1.55, 0.58, 0.92, chrome(0xf59e0b, { roughness: 0.22, metalness: 0.65 }), 0.08, 0.58, 1.18, rig);
  const sidePot1 = chipPile(rig, { count: 9, radius: 0.26, color: 0xffd34d, accent: 0x22c55e });
  sidePot1.position.set(-0.22, 0.85, 1.16);
  const sidePot2 = chipPile(rig, { count: 9, radius: 0.26, color: 0xffd34d, accent: 0x38bdf8 });
  sidePot2.position.set(0.35, 0.85, 1.16);

  const trail = S.burst({ count: 70, at: [0, 1.2, 1.1], speed: 4.5, up: 4.8, gravity: 9, size: 0.14, shape: 'chip', colors: [0xffd34d, 0x22c55e, 0xff6a14, 0x5ec8ff], life: 2.2, seed: 202 });
  const words = fx(
    shout(S, "SO YOU'RE TELLIN' ME...", 'gold', 0.2, 1.9, { y: 0.36, height: 0.14 }),
    shout(S, "THERE'S A SPLIT!", 'fire', 2.05, 4.8, { y: 0.36, height: 0.2 }),
  );
  const BUMP = 2.1;
  return (t) => {
    const x = lerp(-4.8, 3.8, smooth(span(t, 0, 4.8)));
    const hop = t >= BUMP && t < BUMP + 0.55 ? Math.sin(span(t, BUMP, BUMP + 0.55) * Math.PI) * 0.65 : Math.abs(Math.sin(t * 14)) * 0.07;
    rig.position.set(x, hop, 0);
    rig.rotation.z = t >= BUMP && t < BUMP + 0.55 ? Math.sin(span(t, BUMP, BUMP + 0.55) * Math.PI) * 0.22 : Math.sin(t * 12) * 0.03;
    wheels.forEach((w) => { w.rotation.y = -t * 14; });
    // Winner 0 drives scooter (facing +x with face angled toward camera), Winner 1 rides right beside / in sidecar cheering!
    a0.set({ crouch: 0.42, armL: [1.1, 0.35, 0.4], armR: [1.1, 0.35, 0.4], headY: -0.55, headZ: Math.sin(t * 9) * 0.1 }).put(x - 0.15, hop + 0.48, -0.05, HALF - 0.35);
    a1.set({ crouch: 0.36, armL: [0.3, 2.3 + Math.sin(t * 10) * 0.3, 0.3], armR: [0.3, 2.3 - Math.sin(t * 10) * 0.3, 0.3], headY: -0.2, headZ: Math.cos(t * 9) * 0.12 }).put(x - 0.45, hop + 0.52, 1.15, 0.25);
    a0.label(true, 1.05); a1.label(true, 1.05);
    trail.draw(t >= BUMP ? t - BUMP : -1);
    shoot(S, t, [
      [0, [x + 1.8, 2.3, 6.2], [x, 1.6, 0.4], [x + 1.2, 2.1, 5.4], [x, 1.6, 0.4]],
      [BUMP, [x + 1.0, 2.4, 5.6], [x, 1.7, 0.4], [x + 0.6, 2.2, 5.0], [x, 1.6, 0.4]],
    ], 4.8, [[BUMP, 0.2]]);
    words(t);
    return { flash: flash(t, BUMP, '#fff8c8', 0.25), label: 'ASPEN SCOOTER SPLIT', still: 2.55 };
  };
}

/* ====================================================================================================== */
/* 3. STEP BROTHERS (2-way): "DID WE JUST BECOME BEST FRIENDS?!" + pot stacked on bunk beds!              */
/* ====================================================================================================== */
function stepBrothersSplit(S) {
  S.sky(['#1e1b4b', '#312e81', '#4338ca', '#6366f1', '#a5b4fc'], { stars: 0, clouds: 0 });
  S.lights({ sky: 0xfff5e0, ground: 0x3b2f2f, hemi: 1.1, key: 0xfff2cc, keyI: 2.0, rim: 0xfbbf24, rimI: 1.8, from: [4, 9, 8] });
  S.ground((g, w, h) => {
    g.fillStyle = '#1e3a5f'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.04)';
    for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 3);
  }, { repeat: 8, roughness: 0.85 });
  // Bedroom back wall + warm wood trim
  box(26, 10, 0.4, mat(0xd6c7a9, { roughness: 0.75 }), 0, 5, -4.5, S.scene);
  box(26, 0.35, 0.5, mat(0x78350f), 0, 0.18, -4.3, S.scene);
  box(2.2, 1.5, 0.08, mat(0xef4444), -4.2, 3.6, -4.25, S.scene);
  box(2.2, 1.5, 0.08, mat(0x3b82f6), 4.2, 3.6, -4.25, S.scene);

  // Towering wooden bunk bed in center!
  const wood = mat(0x92400e, { roughness: 0.55 });
  const bunk = group(S.scene, 0, 0, -1.5);
  for (const [x, z] of [[-1.6, -0.75], [1.6, -0.75], [-1.6, 0.75], [1.6, 0.75]]) cyl(0.09, 0.09, 3.5, wood, x, 1.75, z, bunk, 10);
  // Bottom & top bunk frames + mattresses
  for (const y of [0.65, 2.25]) {
    box(3.3, 0.22, 1.6, wood, 0, y, 0, bunk);
    box(3.05, 0.28, 1.42, mat(0xf8fafc, { roughness: 0.7 }), 0, y + 0.22, 0, bunk);
    box(2.1, 0.3, 1.46, mat(y > 1.5 ? 0x2563eb : 0xdc2626, { roughness: 0.75 }), 0.35, y + 0.24, 0, bunk);
    box(0.65, 0.2, 1.1, mat(0xffffff), -1.05, y + 0.42, 0, bunk); // pillow
  }
  // Ladder on left side
  for (const y of [0.5, 1.0, 1.5, 2.0, 2.5]) box(0.08, 0.08, 0.55, wood, -1.68, y, 0.25, bunk);

  const [a0, a1] = winnersN(S, 2);
  hideLosers(S);
  a0.top.color.set(0xb91c1c); a0.low.color.set(0xc2a378); // red sweater vest + khakis
  a1.top.color.set(0x0284c7); a1.low.color.set(0x1e3a8a); // blue polo + jeans

  const topPile = chipPile(bunk, { count: 10, radius: 0.3, color: 0xffd34d, accent: 0x22c55e });
  topPile.position.set(0.3, 2.65, 0);
  const botPile = chipPile(bunk, { count: 10, radius: 0.3, color: 0xffd34d, accent: 0x38bdf8 });
  botPile.position.set(0.3, 1.05, 0);
  topPile.visible = botPile.visible = false;

  const wave = S.shockwave(0xffd34d, 5.5); wave.position.set(0, 1.9, 0.5);
  const sparks = S.burst({ count: 75, at: [0, 1.9, 0.5], speed: 5.5, up: 4.5, gravity: 8, size: 0.13, shape: 'spark', colors: [0xffd34d, 0xffffff, 0x38bdf8], life: 1.6, seed: 303 });
  const chipsB = S.burst({ count: 65, at: [0, 2.6, -1.2], speed: 4.2, up: 5.0, gravity: 9, size: 0.14, shape: 'chip', colors: [0xffd34d, 0x22c55e, 0xef4444], life: 2.0, seed: 304 });

  const words = fx(
    shout(S, 'SO MUCH ROOM FOR CHIPS!', 'gold', 0.2, 1.55, { y: 0.36, height: 0.14 }),
    shout(S, 'BEST FRIENDS?!', 'fire', 1.65, 4.8, { y: 0.36, height: 0.22 }),
  );
  const HIGHFIVE = 1.5;
  return (t) => {
    if (t < HIGHFIVE) {
      const k = smooth(span(t, 0.3, HIGHFIVE));
      const jump = Math.sin(k * Math.PI) * 0.55;
      a0.set({ armR: [1.8 * k, 0.6 * k, 0.3], armL: [0.1, 0.3, 0.3], headY: 0.25 }).put(lerp(-1.9, -0.55, k), jump, 0.5, 0.45);
      a1.set({ armL: [1.8 * k, 0.6 * k, 0.3], armR: [0.1, 0.3, 0.3], headY: -0.25 }).put(lerp(1.9, 0.55, k), jump, 0.5, -0.45);
      topPile.visible = botPile.visible = false;
    } else {
      const k = easeOut(span(t, HIGHFIVE, HIGHFIVE + 0.7));
      topPile.visible = botPile.visible = true;
      topPile.scale.setScalar(back(k)); botPile.scale.setScalar(back(k));
      topPile.rotation.y = botPile.rotation.y = t * 1.6;
      // Winner 0 celebrates beside top/left, Winner 1 beside bottom/right so both faces & bunk piles shine
      a0.set(cheer(t, 0)).put(lerp(-0.55, -2.05, k), 0, 0.55, 0.22);
      a1.set(cheer(t, 1)).put(lerp(0.55, 2.05, k), 0, 0.55, -0.22);
    }
    a0.label(true, 0.9); a1.label(true, 0.9);
    wave.draw(span(t, HIGHFIVE, HIGHFIVE + 0.75));
    sparks.draw(t >= HIGHFIVE ? t - HIGHFIVE : -1);
    chipsB.draw(t >= HIGHFIVE + 0.15 ? t - HIGHFIVE - 0.15 : -1);
    shoot(S, t, [
      [0, [0, 2.3, 6.4], [0, 1.7, -0.4], [0, 2.1, 5.4], [0, 1.8, -0.4]],
      [HIGHFIVE, [0, 2.3, 6.5], [0, 1.8, -0.6], [0.4, 2.4, 6.2], [0, 1.8, -0.6]],
    ], 4.8, [[HIGHFIVE, 0.26]]);
    words(t);
    return { flash: flash(t, HIGHFIVE, '#fff5cc', 0.35), label: 'DID WE JUST BECOME BEST FRIENDS?!', still: 2.8 };
  };
}

/* ====================================================================================================== */
/* 4. WAYNE'S WORLD (2-way): Head-banging in a compact car, then bowing "WE'RE NOT WORTHY!"               */
/* ====================================================================================================== */
function waynesWorldSplit(S) {
  S.sky(['#09051a', '#1b0f3a', '#3b1566', '#6b1d8c', '#c026d3'], { stars: 110, clouds: 4 });
  S.lights({ sky: 0xf0abfc, ground: 0x1e1b4b, hemi: 1.0, key: 0xffffff, keyI: 1.9, rim: 0x22d3ee, rimI: 2.6, from: [-4, 10, 7] });
  S.ground((g, w, h) => {
    g.fillStyle = '#181826'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(232,121,249,0.14)'; for (let x = 0; x < w; x += 48) g.fillRect(x, 0, 3, h);
  }, { repeat: 10, roughness: 0.2, metalness: 0.4 });

  // Compact baby-blue hatchback with open roof so both avatar faces pop!
  const car = group(S.scene, 0, 0, -0.6);
  const bodyM = mat(0x60a5fa, { roughness: 0.25, metalness: 0.45 });
  box(3.4, 0.72, 1.85, bodyM, 0, 0.65, 0, car);
  // Windshield & rear frame only (open top)
  box(0.12, 0.7, 1.7, chrome(0xbae6fd, { transparent: true, opacity: 0.55 }), 0.95, 1.25, 0, car).rotation.z = 0.28;
  for (const [x, z] of [[-1.1, 0.95], [1.1, 0.95], [-1.1, -0.95], [1.1, -0.95]]) {
    const wh = cyl(0.36, 0.36, 0.24, mat(0x111827), x, 0.36, z, car, 16); wh.rotation.x = HALF;
  }
  for (const dz of [-0.55, 0.55]) { box(0.1, 0.22, 0.28, glow(0xfef08a), 1.72, 0.68, dz, car); S.flare(0xfef08a, 1.1, car).position.set(1.8, 0.68, dz); }

  const [a0, a1] = winnersN(S, 2);
  hideLosers(S);
  // Black cap + black tee for winner 0; yellow flannel + glasses for winner 1
  a0.top.color.set(0x111827); a0.low.color.set(0x1d4ed8);
  cyl(0.36, 0.38, 0.16, mat(0x111827), 0, 0.46, 0, a0.head, 16);
  box(0.36, 0.05, 0.34, mat(0x111827), 0, 0.4, 0.34, a0.head); // cap brim
  a1.top.color.set(0xeab308); a1.low.color.set(0x1e40af);
  // Retro round glasses on winner 1
  for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 16), mat(0x111111), s * 0.14, 0.06, 0.44, a1.head);

  const pileL = chipPile(S.scene, { count: 8, radius: 0.28, color: 0xffd34d, accent: 0xe879f9 });
  const pileR = chipPile(S.scene, { count: 8, radius: 0.28, color: 0xffd34d, accent: 0x22d3ee });
  pileL.position.set(-0.7, 0, 1.25); pileR.position.set(0.7, 0, 1.25);
  pileL.visible = pileR.visible = false;

  const sparks = S.burst({ count: 65, at: [0, 1.5, 0.6], speed: 5.5, up: 4.5, gravity: 7, size: 0.13, shape: 'spark', colors: [0xe879f9, 0x22d3ee, 0xffd34d], life: 1.8, seed: 404 });
  const words = fx(
    shout(S, 'PARTY ON!', 'pink', 0.2, 2.05, { y: 0.36, height: 0.22 }),
    shout(S, "WE'RE NOT WORTHY!", 'gold', 2.35, 4.8, { y: 0.36, height: 0.18 }),
  );
  const BOW = 2.3;
  return (t) => {
    if (t < BOW) {
      const beat = Math.sin(t * 18);
      car.position.y = Math.abs(beat) * 0.14;
      car.rotation.z = Math.sin(t * 9) * 0.04;
      a0.set({ crouch: 0.55, headX: beat * 0.55, armL: [0.6, 0.8, 0.6], armR: [0.6, 0.8, 0.6] }).put(-0.55, 0.5 + car.position.y, -0.35, 0.12);
      a1.set({ crouch: 0.55, headX: beat * 0.55, armL: [0.6, 0.8, 0.6], armR: [0.6, 0.8, 0.6] }).put(0.55, 0.5 + car.position.y, -0.35, -0.12);
      pileL.visible = pileR.visible = false;
    } else {
      car.position.y = 0; car.rotation.z = 0;
      const k = easeOut(span(t, BOW, BOW + 0.5));
      const bow = 0.5 + 0.5 * Math.sin((t - BOW) * 8.5);
      pileL.visible = pileR.visible = true;
      pileL.scale.setScalar(back(k)); pileR.scale.setScalar(back(k));
      pileL.rotation.y = pileR.rotation.y = t * 1.5;
      // Both bowing to each other in front of the car!
      a0.set({ crouch: 0.35 * bow, lean: 0.45 * bow, armL: [1.3 * bow, 0.3, 0.2], armR: [1.3 * bow, 0.3, 0.2], headX: 0.25 * bow }).put(-1.55, 0, 1.15, 0.9);
      a1.set({ crouch: 0.35 * bow, lean: 0.45 * bow, armL: [1.3 * bow, 0.3, 0.2], armR: [1.3 * bow, 0.3, 0.2], headX: 0.25 * bow }).put(1.55, 0, 1.15, -0.9);
    }
    a0.label(true, 0.92); a1.label(true, 0.92);
    sparks.draw(t >= BOW ? t - BOW : -1);
    shoot(S, t, [
      [0, [0, 2.2, 5.2], [0, 1.5, -0.4], [0.3, 2.0, 4.6], [0, 1.5, -0.4]],
      [BOW, [0, 2.3, 6.2], [0, 1.3, 0.8], [0, 2.1, 5.6], [0, 1.3, 0.8]],
    ], 4.8, [[BOW, 0.18]]);
    words(t);
    return { flash: flash(t, BOW, '#f5d0fe', 0.3), label: "EXCELLENT! 2-WAY SPLIT", still: 3.1 };
  };
}

/* ====================================================================================================== */
/* 5. THELMA & LOUISE (2-way): PG, NO CLIFF! Turquoise convertible peels out with cash fluttering back!   */
/* ====================================================================================================== */
function thelmaLouiseSplit(S) {
  S.sky(['#4c1d95', '#be185d', '#ea580c', '#f59e0b', '#fef08a'], { stars: 0, clouds: 7 });
  S.lights({ sky: 0xffedd5, ground: 0x7c2d12, hemi: 1.05, key: 0xffd7a0, keyI: 2.1, rim: 0xfb923c, rimI: 2.2, from: [-6, 9, 6] });
  S.ground((g, w, h) => {
    g.fillStyle = '#3f3f46'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fbbf24'; for (let x = 16; x < w; x += 64) g.fillRect(x, h / 2 - 4, 36, 8);
  }, { repeat: 12, roughness: 0.5 });
  // Warm flat sunset desert mesas far in the distance (pure open road, no cliff!)
  for (let i = -3; i <= 3; i++) {
    cyl(2.6, 3.8, 3.2 + (Math.abs(i) % 2) * 1.4, mat(0xb45309, { roughness: 0.85 }), i * 8.5, 1.5, -15, S.scene, 7);
  }

  // Gleaming turquoise 60s convertible
  const car = group(S.scene, -1.6, 0, 0);
  const turq = chrome(0x14b8a6, { roughness: 0.18, metalness: 0.65 });
  box(4.0, 0.68, 1.9, turq, 0, 0.64, 0, car);
  box(0.1, 0.55, 1.75, chrome(0xe0f2fe, { transparent: true, opacity: 0.55 }), 0.75, 1.2, 0, car).rotation.z = 0.35;
  box(4.12, 0.12, 1.96, chrome(0xf8fafc), 0, 0.48, 0, car); // chrome bumper trim
  const wheels = [[-1.3, 0.96], [1.3, 0.96], [-1.3, -0.96], [1.3, -0.96]].map(([x, z]) => {
    const wh = cyl(0.36, 0.36, 0.24, mat(0x111827), x, 0.36, z, car, 16); wh.rotation.x = HALF; return wh;
  });

  const [a0, a1] = winnersN(S, 2);
  hideLosers(S);
  a0.top.color.set(0xf43f5e); a0.low.color.set(0x1d4ed8); shades(a0);
  a1.top.color.set(0x0ea5e9); a1.low.color.set(0x1e3a8a); shades(a1);
  // Flowing headscarves
  [a0, a1].forEach((a, i) => {
    box(0.55, 0.12, 0.45, mat(i ? 0xfef08a : 0xfda4af), 0, 0.46, -0.05, a.head);
    box(0.18, 0.12, 0.65, mat(i ? 0xfef08a : 0xfda4af), 0, 0.32, -0.45, a.head).rotation.x = 0.35;
  });

  // Fluttering cash bills & gold chips streaming out the back!
  const bills = Array.from({ length: 24 }, (_, i) => {
    const m = box(0.38, 0.02, 0.18, mat(i % 4 === 0 ? 0xffd34d : 0x22c55e, { roughness: 0.35 }), 0, -5, 0, S.scene);
    m.userData = { i, phase: i * 0.47, lane: (i % 2 ? 1 : -1) * (0.35 + (i % 4) * 0.18) };
    return m;
  });
  const smoke = S.burst({ count: 55, at: [-2.8, 0.35, 0], speed: 3.8, up: 2.2, gravity: 1.5, size: 0.24, shape: 'rock', colors: [0xf1f5f9, 0xd4d4d8, 0xfef3c7], life: 1.6, seed: 505 });

  const words = fx(
    shout(S, 'PEDAL TO THE FELT!', 'fire', 0.2, 1.6, { y: 0.36, height: 0.18 }),
    shout(S, 'SPLIT & PEEL OUT!', 'gold', 1.75, 4.6, { y: 0.36, height: 0.2 }),
  );
  const PEEL = 1.4;
  return (t) => {
    const go = smooth(span(t, PEEL, 4.6));
    const cx = lerp(-2.2, 5.2, go);
    const vib = t < PEEL ? Math.sin(t * 42) * 0.03 : Math.sin(t * 20) * 0.04;
    car.position.set(cx, Math.abs(vib), 0);
    car.rotation.z = t >= PEEL && t < PEEL + 0.6 ? 0.12 * Math.sin(span(t, PEEL, PEEL + 0.6) * Math.PI) : 0;
    wheels.forEach((w) => { w.rotation.y = -t * (t < PEEL ? 6 : 22); });
    a0.set({ crouch: 0.45, armL: [0.3, 2.5, 0.2], armR: [0.9, 0.3, 0.4], headY: -0.5 }).put(cx - 0.1, 0.55, -0.42, HALF - 0.35);
    a1.set({ crouch: 0.45, armL: [0.3, 2.6, 0.2], armR: [0.3, 2.6, 0.2], headY: -0.45 }).put(cx - 0.1, 0.55, 0.42, HALF - 0.35);
    a0.label(true, 0.95); a1.label(true, 0.95);
    bills.forEach((b) => {
      if (t < PEEL) { b.visible = false; return; }
      b.visible = true;
      const age = ((t - PEEL) * 1.4 + b.userData.phase) % 2.4;
      b.position.set(cx - 1.9 - age * 2.1, 0.9 + Math.sin(age * 5 + b.userData.i) * 0.55 + age * 0.25, b.userData.lane);
      b.rotation.set(t * 6 + b.userData.i, t * 5, Math.sin(t * 8 + b.userData.i) * 0.8);
    });
    smoke.draw(t >= PEEL ? t - PEEL : -1);
    shoot(S, t, [
      [0, [cx + 2.2, 2.2, 5.8], [cx, 1.4, 0], [cx + 1.8, 2.0, 5.3], [cx, 1.4, 0]],
      [PEEL, [cx + 1.2, 2.3, 6.2], [cx - 0.8, 1.4, 0], [cx - 0.5, 2.1, 5.8], [cx - 0.5, 1.4, 0]],
    ], 4.6, [[PEEL, 0.22]]);
    words(t);
    return { flash: flash(t, PEEL, '#fde68a', 0.3), label: 'OPEN HIGHWAY · 2-WAY SPLIT', still: 2.55 };
  };
}

/* ====================================================================================================== */
/* 6. LETHAL WEAPON (2-way): Buddy-cop handshake, "I'M TOO OLD FOR THIS", twin gold badges!               */
/* ====================================================================================================== */
function lethalWeaponSplit(S) {
  S.sky(['#0c1222', '#172554', '#1e3a8a', '#3b82f6', '#93c5fd'], { stars: 60, clouds: 5 });
  S.lights({ sky: 0xdbeafe, ground: 0x1e293b, hemi: 1.0, key: 0xffffff, keyI: 2.0, rim: 0xef4444, rimI: 2.2, from: [5, 10, 8] });
  S.ground((g, w, h) => {
    g.fillStyle = '#1f2937'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.06)'; for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 4, h);
  }, { repeat: 10, roughness: 0.22, metalness: 0.35 });

  // Black & white police cruiser in background with flashing red/blue lightbar
  const car = group(S.scene, 0, 0, -2.5);
  box(4.4, 0.72, 1.9, mat(0x111827, { roughness: 0.2 }), 0, 0.65, 0, car);
  box(2.1, 0.62, 1.72, mat(0xf8fafc, { roughness: 0.25 }), -0.1, 1.25, 0, car);
  const redBar = box(0.32, 0.16, 0.55, glow(0xef4444), -0.1, 1.66, -0.35, car);
  const blueBar = box(0.32, 0.16, 0.55, glow(0x3b82f6), -0.1, 1.66, 0.35, car);
  const redF = S.flare(0xef4444, 2.2, car); redF.position.set(-0.1, 1.72, -0.35);
  const blueF = S.flare(0x3b82f6, 2.2, car); blueF.position.set(-0.1, 1.72, 0.35);
  for (const [x, z] of [[-1.4, 0.96], [1.4, 0.96], [-1.4, -0.96], [1.4, -0.96]]) { const wh = cyl(0.36, 0.36, 0.24, mat(0x09090b), x, 0.36, z, car, 16); wh.rotation.x = HALF; }

  const [a0, a1] = winnersN(S, 2);
  hideLosers(S);
  a0.top.color.set(0xb4956b); a0.low.color.set(0x334155); // tan detective blazer
  a1.top.color.set(0x1f2937); a1.low.color.set(0x1e3a8a); // rugged leather jacket
  // Gold shield badge on each chest + giant gleaming badge held up!
  const badges = [a0, a1].map((a, i) => {
    const chest = cyl(0.11, 0.08, 0.04, chrome(0xfbbf24, { emissive: 0x78350f }), -0.16, 0.45, 0.26, a.torso, 6);
    chest.rotation.x = HALF;
    const held = group(a.arms[i ? 1 : 0].hand, 0, 0.08, 0.15);
    const shield = cyl(0.24, 0.18, 0.05, chrome(0xffd34d, { emissive: 0x92400e }), 0, 0, 0, held, 6);
    shield.rotation.x = HALF;
    S.flare(0xffd34d, 1.2, held).position.set(0, 0, 0.08);
    held.visible = false;
    return held;
  });

  const pileL = chipPile(S.scene, { count: 8, radius: 0.28, color: 0xffd34d, accent: 0x3b82f6 });
  const pileR = chipPile(S.scene, { count: 8, radius: 0.28, color: 0xffd34d, accent: 0xef4444 });
  pileL.position.set(-1.3, 1.02, -1.7); pileR.position.set(1.3, 1.02, -1.7);
  pileL.visible = pileR.visible = false;

  const wave = S.shockwave(0xffd34d, 5.2); wave.position.set(0, 1.4, 0.3);
  const sparks = S.burst({ count: 70, at: [0, 1.4, 0.3], speed: 5.8, up: 3.5, gravity: 7, size: 0.12, shape: 'spark', colors: [0xffd34d, 0x3b82f6, 0xef4444, 0xffffff], life: 1.5, seed: 606 });
  const words = fx(
    shout(S, 'PARTNERS IN SPLIT', 'chrome', 0.2, 1.6, { y: 0.36, height: 0.16 }),
    shout(S, "I'M TOO OLD FOR THIS", 'gold', 1.8, 4.6, { y: 0.36, height: 0.16 }),
  );
  const CLASP = 1.5, FLASHBADGE = 2.4;
  return (t) => {
    const strobe = Math.sin(t * 16) > 0;
    redF.scale.setScalar(strobe ? 2.4 : 0.4); blueF.scale.setScalar(strobe ? 0.4 : 2.4);
    redBar.scale.setScalar(strobe ? 1.15 : 0.9); blueBar.scale.setScalar(strobe ? 0.9 : 1.15);
    if (t < CLASP) {
      const k = smooth(span(t, 0, CLASP));
      a0.set({ ...stand(t, 0), armR: [1.3 * k, 0.2, 0.3] }).put(lerp(-2.2, -0.68, k), 0, 0.3, 0.55);
      a1.set({ ...stand(t, 1), armL: [1.3 * k, 0.2, 0.3] }).put(lerp(2.2, 0.68, k), 0, 0.3, -0.55);
      badges.forEach((b) => { b.visible = false; });
      pileL.visible = pileR.visible = false;
    } else if (t < FLASHBADGE) {
      const pump = Math.sin((t - CLASP) * 14) * 0.2;
      a0.set({ armR: [1.45 + pump, 0.15, 0.4], armL: [0.1, 0.25, 0.2] }).put(-0.68, 0, 0.3, 0.45);
      a1.set({ armL: [1.45 + pump, 0.15, 0.4], armR: [0.1, 0.25, 0.2] }).put(0.68, 0, 0.3, -0.45);
      badges.forEach((b) => { b.visible = false; });
      pileL.visible = pileR.visible = true;
    } else {
      const k = easeOut(span(t, FLASHBADGE, FLASHBADGE + 0.45));
      a0.set({ armL: [1.55 * k, 0.3, 0.35], armR: [0.2, 0.25, 0.3] }).put(lerp(-0.68, -1.05, k), 0, 0.35, 0.15);
      a1.set({ armR: [1.55 * k, 0.3, 0.35], armL: [0.2, 0.25, 0.3] }).put(lerp(0.68, 1.05, k), 0, 0.35, -0.15);
      badges.forEach((b) => { b.visible = true; b.scale.setScalar(back(k)); });
      pileL.visible = pileR.visible = true;
      pileL.rotation.y = pileR.rotation.y = t * 1.4;
    }
    a0.label(true, 0.92); a1.label(true, 0.92);
    wave.draw(span(t, CLASP, CLASP + 0.7));
    sparks.draw(t >= CLASP ? t - CLASP : -1);
    shoot(S, t, [
      [0, [0, 2.2, 6.2], [0, 1.5, 0], [0, 2.0, 5.2], [0, 1.5, 0]],
      [FLASHBADGE, [0, 2.1, 5.5], [0, 1.5, 0.2], [0.3, 2.0, 5.0], [0, 1.5, 0.2]],
    ], 4.6, [[CLASP, 0.24]]);
    words(t);
    return { flash: flash(t, CLASP, '#fff8cc', 0.3), label: 'BUDDY-COP 2-WAY SPLIT', still: 2.9 };
  };
}

/* ====================================================================================================== */
/* 7. CHEECH & CHONG-STYLE (2-way): Beat-up van rolls up in clean exhaust smoke -> hands out 2 equal bags */
/* ====================================================================================================== */
function cheechChongSplit(S) {
  S.sky(['#f472b6', '#fb923c', '#facc15', '#fef08a', '#bae6fd'], { stars: 0, clouds: 8 });
  S.lights({ sky: 0xfff7ed, ground: 0x334155, hemi: 1.1, key: 0xfff3c4, keyI: 2.0, rim: 0xf472b6, rimI: 1.8, from: [5, 10, 7] });
  S.ground((g, w, h) => {
    g.fillStyle = '#374151'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fbbf24'; for (let x = 20; x < w; x += 64) g.fillRect(x, h / 2 - 4, 34, 8);
  }, { repeat: 10, roughness: 0.55 });
  // Palm trees along sunny boardwalk
  for (const x of [-6.5, -2.5, 2.5, 6.5]) {
    cyl(0.14, 0.22, 4.4, mat(0x92400e, { roughness: 0.8 }), x, 2.2, -5.8, S.scene, 8);
    for (let f = 0; f < 5; f++) {
      const leaf = box(1.8, 0.08, 0.42, mat(0x16a34a), x + Math.cos(f * 1.25) * 0.85, 4.35, -5.8 + Math.sin(f * 1.25) * 0.85, S.scene);
      leaf.rotation.y = -f * 1.25; leaf.rotation.z = -0.3;
    }
  }

  // Beat-up retro stripe van!
  const van = group(S.scene, -7, 0, -1.3);
  box(4.2, 1.75, 1.95, mat(0xfef3c7, { roughness: 0.55 }), 0, 1.25, 0, van); // faded cream body
  box(4.24, 0.36, 1.98, mat(0xf97316, { roughness: 0.45 }), 0, 1.0, 0, van); // retro orange stripe
  box(0.9, 0.65, 2.0, mat(0x9a3412, { roughness: 0.8 }), -1.5, 0.72, 0, van); // mismatched rusted rear fender
  box(1.1, 0.62, 1.65, mat(0x93c5fd, { roughness: 0.15, metalness: 0.5 }), 1.58, 1.55, 0, van); // windshield
  const sideDoor = box(1.15, 1.35, 0.1, mat(0xfde68a, { roughness: 0.5 }), 0.1, 1.18, 0.99, van);
  cyl(0.11, 0.11, 0.55, chrome(0x64748b), -2.25, 0.45, 0.55, van, 10).rotation.z = HALF; // sputtering tailpipe
  const wheels = [[-1.3, 1.0], [1.3, 1.0], [-1.3, -1.0], [1.3, -1.0]].map(([x, z]) => {
    const wh = cyl(0.38, 0.38, 0.26, mat(0x111827), x, 0.38, z, van, 16); wh.rotation.x = HALF; return wh;
  });

  // Puffy clean white cartoon exhaust smoke clouds
  const puffs = Array.from({ length: 14 }, (_, i) => {
    const p = ball(0.32 + (i % 3) * 0.12, mat(0xf8fafc, { roughness: 0.9, transparent: true, opacity: 0.82 }), -3, -5, -1, S.scene);
    p.userData = { i, phase: i * 0.32 };
    return p;
  });

  const [a0, a1] = winnersN(S, 2);
  hideLosers(S);
  a0.top.color.set(0x65a30d); a0.low.color.set(0x1e3a8a);
  // Red knit beanie on winner 0
  mesh(new THREE.SphereGeometry(0.38, 18, 12, 0, TAU, 0, HALF), mat(0xdc2626, { roughness: 0.8 }), 0, 0.34, 0, a0.head);
  a1.top.color.set(0x0284c7); a1.low.color.set(0x1d4ed8);
  // Groovy headband on winner 1
  cyl(0.37, 0.37, 0.1, mat(0xfacc15), 0, 0.32, 0, a1.head, 16);

  // Two equal canvas money bags!
  const bag0 = moneyBag(S.scene);
  const bag1 = moneyBag(S.scene);
  bag0.visible = bag1.visible = false;

  const chipsB = S.burst({ count: 55, at: [0, 1.1, 0.4], speed: 4.5, up: 4.8, gravity: 9, size: 0.14, shape: 'chip', colors: [0xffd34d, 0x22c55e, 0xf97316], life: 1.8, seed: 707 });
  const words = fx(
    shout(S, 'SPECIAL DELIVERY!', 'toxic', 0.25, 1.85, { y: 0.36, height: 0.18 }),
    shout(S, 'TWO EQUAL BAGS!', 'gold', 2.05, 4.8, { y: 0.36, height: 0.2 }),
  );
  const STOP = 1.75, HANDOUT = 2.05;
  return (t) => {
    const drive = easeOut(span(t, 0, STOP));
    const vx = lerp(-7.5, 0, drive);
    van.position.set(vx, Math.abs(Math.sin(t * 16)) * (t < STOP ? 0.08 : 0.03), -1.3);
    wheels.forEach((w) => { w.rotation.y = -drive * 14; });
    const doorOpen = smooth(span(t, STOP, HANDOUT));
    sideDoor.position.x = lerp(0.1, 1.15, doorOpen);
    // Clean white exhaust puffs from the tailpipe
    puffs.forEach((p) => {
      const age = (t * 1.1 + p.userData.phase) % 2.0;
      p.position.set(vx - 2.35 - age * 1.4, 0.45 + age * 0.9, -0.75 + Math.sin(age * 4 + p.userData.i) * 0.35);
      const sc = Math.sin(clamp(age / 2.0) * Math.PI) * 1.5;
      p.scale.setScalar(Math.max(0.01, sc));
    });
    if (t < HANDOUT) {
      a0.set(stand(t, 0)).put(-1.45, 0, 1.15, 0.25);
      a1.set(stand(t, 1)).put(1.45, 0, 1.15, -0.25);
      bag0.visible = bag1.visible = false;
    } else {
      const k = easeOut(span(t, HANDOUT, HANDOUT + 0.55));
      bag0.visible = bag1.visible = true;
      bag0.position.set(lerp(0, -1.45, k), lerp(1.0, 0.85, k) + Math.sin(k * Math.PI) * 0.9, lerp(-0.3, 1.65, k));
      bag1.position.set(lerp(0, 1.45, k), lerp(1.0, 0.85, k) + Math.sin(k * Math.PI) * 0.9, lerp(-0.3, 1.65, k));
      bag0.rotation.y = bag1.rotation.y = Math.sin(t * 5) * 0.25;
      a0.set(dance(t)).put(-1.45, 0, 1.15, 0.15);
      a1.set(dance(t + 0.4)).put(1.45, 0, 1.15, -0.15);
    }
    a0.label(true, 0.92); a1.label(true, 0.92);
    chipsB.draw(t >= HANDOUT ? t - HANDOUT : -1);
    shoot(S, t, [
      [0, [0, 2.3, 6.8], [-1.0, 1.4, -0.4], [0, 2.2, 6.2], [0, 1.4, 0.1]],
      [HANDOUT, [0, 2.2, 6.2], [0, 1.4, 0.5], [0.2, 2.1, 5.7], [0, 1.4, 0.5]],
    ], 4.8, [[HANDOUT, 0.18]]);
    words(t);
    return { flash: flash(t, HANDOUT, '#fef9c3', 0.28), label: 'EXHAUST VAN · 2 EQUAL BAGS', still: 3.0 };
  };
}

/* ====================================================================================================== */
/* 8. THREE AMIGOS (3-way): Three sequined mariachi heroes in sombreros, buttercup salute -> 3-way split  */
/* ====================================================================================================== */
function threeAmigosSplit(S) {
  S.sky(['#090d24', '#172554', '#312e81', '#581c87', '#c2410c'], { stars: 130, clouds: 4 });
  S.lights({ sky: 0xfde68a, ground: 0x451a03, hemi: 1.0, key: 0xffe4b5, keyI: 2.1, rim: 0xf59e0b, rimI: 2.2, from: [4, 10, 8] });
  S.ground((g, w, h) => {
    g.fillStyle = '#a16207'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,53,15,0.35)'; g.lineWidth = 3;
    for (let i = 0; i <= 8; i++) { const p = (i / 8) * w; g.strokeRect(p, 0, w / 8, h); g.strokeRect(0, p, w, h / 8); }
  }, { repeat: 8, roughness: 0.72 });
  // Adobe archway + glowing plaza lanterns
  const adobe = mat(0xd97706, { roughness: 0.85 });
  box(14, 4.2, 0.6, adobe, 0, 2.1, -4.5, S.scene);
  for (let i = -3; i <= 3; i++) {
    ball(0.22, glow(i % 2 ? 0xfef08a : 0xfb923c), i * 1.9, 4.1 + Math.abs(i) * 0.12, -2.5, S.scene);
  }

  const [a0, a1, a2] = winnersN(S, 3);
  hideLosers(S);
  [a0, a1, a2].forEach((a) => {
    a.top.color.set(0x111116); a.low.color.set(0x111116);
    // Silver/gold sequin trim + red bow tie
    for (let s = -1; s <= 1; s += 2) box(0.08, 0.45, 0.06, chrome(0xe2e8f0), s * 0.18, 0.38, 0.24, a.torso);
    box(0.22, 0.08, 0.08, mat(0xdc2626), 0, 0.56, 0.25, a.torso);
    // Wide-brimmed sequined sombrero!
    const hat = group(a.head, 0, 0.48, 0);
    cyl(0.72, 0.78, 0.06, mat(0x111116), 0, 0, 0, hat, 24);
    mesh(new THREE.TorusGeometry(0.74, 0.035, 8, 24), chrome(0xffd34d), 0, 0.02, 0, hat).rotation.x = HALF;
    cyl(0.2, 0.36, 0.38, mat(0x111116), 0, 0.2, 0, hat, 18);
  });

  const bigPot = chipPile(S.scene, { count: 14, radius: 0.4, color: 0xffd34d, accent: 0xef4444 });
  bigPot.position.set(0, 0, 1.3);
  const piles = [-2.0, 0, 2.0].map((x) => {
    const p = chipPile(S.scene, { count: 8, radius: 0.26, color: 0xffd34d, accent: 0x22c55e });
    p.position.set(x, 0, 1.3); p.visible = false; return p;
  });

  const wave = S.shockwave(0xffd34d, 6.2); wave.position.set(0, 0.8, 1.3);
  const sparks = S.burst({ count: 75, at: [0, 1.3, 1.0], speed: 5.5, up: 4.8, gravity: 8, size: 0.13, shape: 'spark', colors: [0xffd34d, 0xfef08a, 0xef4444, 0x22c55e], life: 1.8, seed: 808 });

  const words = fx(
    shout(S, 'MY LITTLE BUTTERCUP!', 'gold', 0.2, 2.0, { y: 0.36, height: 0.16 }),
    shout(S, 'THREE-WAY SALUTE!', 'fire', 2.15, 4.8, { y: 0.36, height: 0.19 }),
  );
  const SALUTE = 1.4, SPLIT = 2.35;
  return (t) => {
    const xs = [-2.0, 0, 2.0];
    [a0, a1, a2].forEach((a, i) => {
      if (t < SALUTE) {
        a.set({ ...stand(t, i), armL: [0.1, 0.35, 0.4], armR: [0.1, 0.35, 0.4] }).put(xs[i], 0, 0, 0);
      } else if (t < SPLIT) {
        // Synchronized Three Amigos salute & hip sway!
        const s = Math.sin((t - SALUTE) * 10);
        a.set({ twist: s * 0.28, hipsY: Math.abs(s) * 0.14, armL: [0.4, 2.3, 0.9], armR: [1.5, 0.5, 1.4], headZ: s * 0.15 }).put(xs[i], 0, 0, 0);
      } else {
        a.set(cheer(t, i)).put(xs[i], 0, 0, 0);
      }
      a.label(true, 1.05);
    });
    if (t < SPLIT) {
      bigPot.visible = true; bigPot.rotation.y = t * 1.6;
      piles.forEach((p) => { p.visible = false; });
    } else {
      const k = easeOut(span(t, SPLIT, SPLIT + 0.55));
      bigPot.visible = false;
      piles.forEach((p, i) => {
        p.visible = true;
        p.position.set(lerp(0, xs[i], k), Math.sin(k * Math.PI) * 0.8, 1.35);
        p.rotation.y = t * 1.6;
      });
    }
    wave.draw(span(t, SPLIT, SPLIT + 0.75));
    sparks.draw(t >= SPLIT ? t - SPLIT : -1);
    shoot(S, t, [
      [0, [0, 2.3, 7.2], [0, 1.4, 0.3], [0, 2.1, 6.4], [0, 1.4, 0.3]],
      [SPLIT, [0, 2.4, 7.4], [0, 1.4, 0.5], [0.3, 2.2, 6.8], [0, 1.4, 0.5]],
    ], 4.8, [[SPLIT, 0.22]]);
    words(t);
    return { flash: flash(t, SPLIT, '#fef08a', 0.32), label: 'THREE AMIGOS · 3-WAY SPLIT', still: 2.9 };
  };
}

/* ====================================================================================================== */
/* 9. THREE STOOGES (3-way): Slapstick eye-poke block + cartoon bonk squabble -> 3-way split!             */
/* ====================================================================================================== */
function threeStoogesSplit(S) {
  S.sky(['#27111a', '#4c1d2e', '#7f1d1d', '#991b1b', '#f59e0b'], { stars: 0, clouds: 0 });
  S.lights({ sky: 0xfff5e0, ground: 0x3f2314, hemi: 1.05, key: 0xfffbeb, keyI: 2.1, rim: 0xfbbf24, rimI: 1.8, from: [2, 10, 8] });
  S.ground((g, w, h) => {
    g.fillStyle = '#78350f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#92400e'; for (let y = 0; y < h; y += 24) g.fillRect(0, y, w, 12);
  }, { repeat: 8, roughness: 0.45 });
  // Red velvet vaudeville curtains behind the stage
  for (let i = -5; i <= 5; i++) cyl(0.55, 0.55, 7, mat(0x991b1b, { roughness: 0.7 }), i * 1.15, 3.5, -4.2, S.scene, 12);

  const [a0, a1, a2] = winnersN(S, 3);
  hideLosers(S);
  // Classic 1930s slapstick suits + bow ties
  [[a0, 0x374151, 0xef4444], [a1, 0x78350f, 0x3b82f6], [a2, 0x1e3a5f, 0xfacc15]].forEach(([a, suit, tie]) => {
    a.top.color.set(suit); a.low.color.set(suit);
    box(0.2, 0.08, 0.08, mat(tie), 0, 0.56, 0.25, a.torso);
  });
  // Cartoon foam mallet in Stooge 2's right hand!
  const mallet = group(a2.arms[1].hand, 0, 0.1, 0.1);
  cyl(0.04, 0.04, 0.8, mat(0xb45309), 0, 0.35, 0, mallet, 8);
  cyl(0.22, 0.22, 0.55, mat(0xf59e0b, { roughness: 0.35 }), 0, 0.78, 0, mallet, 14).rotation.z = HALF;

  // Spinning cartoon stars after the BONK!
  const stars = Array.from({ length: 5 }, (_, i) => {
    const s = mesh(starGeo(0.2, 0.09, 0.05), glow(0xfef08a), 0, -5, 0, S.scene);
    s.userData.i = i; return s;
  });

  const bigPot = chipPile(S.scene, { count: 14, radius: 0.4, color: 0xffd34d, accent: 0xef4444 });
  bigPot.position.set(0, 0, 1.35);
  const piles = [-2.0, 0, 2.0].map((x) => {
    const p = chipPile(S.scene, { count: 8, radius: 0.26, color: 0xffd34d, accent: 0x22c55e });
    p.position.set(x, 0, 1.35); p.visible = false; return p;
  });

  const wave = S.shockwave(0xfef08a, 5.2); wave.position.set(0, 2.0, 0);
  const chipsB = S.burst({ count: 65, at: [0, 1.5, 0.8], speed: 5.2, up: 5.5, gravity: 10, size: 0.14, shape: 'chip', colors: [0xffd34d, 0xef4444, 0x3b82f6], life: 1.9, seed: 909 });

  const words = fx(
    shout(S, 'WISE GUY, EH?!', 'chrome', 0.25, 1.85, { y: 0.36, height: 0.18 }),
    shout(S, 'BONK! 3-WAY SPLIT!', 'gold', 2.05, 4.8, { y: 0.36, height: 0.19 }),
  );
  const POKE = 1.0, BONK = 2.05, SPLIT = 2.65;
  return (t) => {
    if (t < POKE) {
      a0.set(stand(t, 0)).put(-1.45, 0, 0, 0.4);
      a1.set(stand(t, 1)).put(0, 0, 0, 0);
      a2.set(stand(t, 2)).put(1.45, 0, 0, -0.4);
    } else if (t < BONK) {
      // Eye-poke vs vertical hand-block!
      const k = smooth(span(t, POKE, POKE + 0.35));
      a0.set({ lean: 0.2 * k, armR: [1.65 * k, 0.2, 0.1], armL: [0.1, 0.3, 0.3] }).put(-1.15, 0, 0, 0.8);
      a1.set({ lean: -0.1 * k, armL: [1.55 * k, 0.05, 0.8], armR: [0.2, 0.4, 0.4], headY: -0.35 }).put(0, 0, 0, -0.35);
      // Stooge 2 winds up the cartoon mallet
      const wind = smooth(span(t, POKE + 0.3, BONK));
      a2.set({ lean: -0.2 * wind, armR: [2.5 * wind, 0.4, 0.3] }).put(1.15, 0, 0, -0.75);
    } else if (t < SPLIT) {
      const k = easeOut(span(t, BONK, BONK + 0.25));
      a0.set({ ...panic(t, 0), crouch: 0.15 }).put(-1.5, 0, 0, 0.3);
      // Stooge 1 gets cartoon-squished briefly with spinning stars!
      a1.set({ crouch: 0.35 * (1 - k * 0.5), headZ: Math.sin((t - BONK) * 18) * 0.35 }).put(0, 0, 0, 0);
      a1.root.scale.set(1 + 0.25 * (1 - k), 1 - 0.28 * (1 - k), 1 + 0.25 * (1 - k));
      a2.set({ lean: 0.25, armR: [0.7, 0.3, 0.2] }).put(1.3, 0, 0, -0.5);
    } else {
      a1.root.scale.set(1, 1, 1);
      [a0, a1, a2].forEach((a, i) => a.set(dance(t + i * 0.3)).put((i - 1) * 2.0, 0, 0, 0));
    }
    [a0, a1, a2].forEach((a) => a.label(true, 0.92));
    // Stars orbit Stooge 1's head right after BONK
    stars.forEach((s) => {
      if (t < BONK || t > SPLIT + 0.6) { s.visible = false; return; }
      s.visible = true;
      const ang = t * 8 + (s.userData.i / 5) * TAU;
      s.position.set(Math.cos(ang) * 0.65, 2.55 + Math.sin(t * 10 + s.userData.i) * 0.08, Math.sin(ang) * 0.65);
      s.rotation.y = t * 6;
    });
    if (t < SPLIT) {
      bigPot.visible = true;
      bigPot.position.y = t >= BONK ? Math.sin(span(t, BONK, SPLIT) * Math.PI) * 1.8 : 0;
      bigPot.rotation.y = t * 2.2;
      piles.forEach((p) => { p.visible = false; });
    } else {
      const k = easeOut(span(t, SPLIT, SPLIT + 0.45));
      bigPot.visible = false;
      piles.forEach((p, i) => {
        p.visible = true;
        p.position.set(lerp(0, (i - 1) * 2.0, k), Math.sin(k * Math.PI) * 0.7, 1.35);
        p.rotation.y = t * 1.6;
      });
    }
    wave.draw(span(t, BONK, BONK + 0.65));
    chipsB.draw(t >= BONK ? t - BONK : -1);
    shoot(S, t, [
      [0, [0, 2.3, 7.0], [0, 1.4, 0.3], [0, 2.1, 6.2], [0, 1.4, 0.3]],
      [BONK, [0, 2.3, 6.8], [0, 1.4, 0.4], [0.2, 2.2, 6.5], [0, 1.4, 0.4]],
    ], 4.8, [[BONK, 0.28]]);
    words(t);
    return { flash: flash(t, BONK, '#fef08a', 0.3), label: 'NYUK NYUK · 3-WAY SPLIT', still: 2.35 };
  };
}

/* ====================================================================================================== */
/* 10. GHOSTBUSTERS (3-way): Tan jumpsuits, proton packs, cross the streams -> 3-way split! Original sign */
/* ====================================================================================================== */
function ghostbustersSplit(S) {
  S.sky(['#04100c', '#08261c', '#0f3d2e', '#14532d', '#22c55e'], { stars: 95, clouds: 6 });
  S.lights({ sky: 0x86efac, ground: 0x052e16, hemi: 1.0, key: 0xdcfce7, keyI: 1.9, rim: 0x4ade80, rimI: 2.8, from: [-4, 10, 8] });
  S.ground((g, w, h) => {
    g.fillStyle = '#111827'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(74,222,128,0.14)'; for (let x = 0; x < w; x += 56) g.fillRect(x, 0, 3, h);
  }, { repeat: 10, roughness: 0.2, metalness: 0.4 });

  // Original "NO GHOST" style neon sign overhead (cute blocky generic sheet-ghost behind a red slashed circle; zero copyrighted logo!)
  const signTex = canvasTex(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // Cute original blocky sheet-ghost
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.arc(128, 108, 48, Math.PI, 0); ctx.lineTo(176, 178);
    ctx.lineTo(156, 162); ctx.lineTo(136, 180); ctx.lineTo(116, 162); ctx.lineTo(96, 180); ctx.lineTo(80, 165); ctx.closePath(); ctx.fill();
    // Big googly cartoon eyes + O mouth
    ctx.fillStyle = '#111827';
    ctx.beginPath(); ctx.arc(112, 104, 8, 0, TAU); ctx.arc(144, 104, 8, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(128, 130, 10, 14, 0, 0, TAU); ctx.fill();
    // Red prohibition circle & diagonal slash
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 22;
    ctx.beginPath(); ctx.arc(128, 128, 104, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(54, 54); ctx.lineTo(202, 202); ctx.stroke();
  });
  const sign = mesh(new THREE.PlaneGeometry(2.8, 2.8), new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide }), 0, 4.3, -3.5, S.scene);

  const [a0, a1, a2] = winnersN(S, 3);
  hideLosers(S);
  const wands = [a0, a1, a2].map((a) => {
    // Tan jumpsuit + black boots + chunky proton pack on back
    a.top.color.set(0xc8b48a); a.low.color.set(0xb59f74);
    const pack = group(a.torso, 0, 0.38, -0.32);
    box(0.46, 0.58, 0.24, mat(0x1f2937, { roughness: 0.35, metalness: 0.6 }), 0, 0, 0, pack);
    cyl(0.14, 0.14, 0.28, chrome(0x475569), 0, -0.1, -0.06, pack, 12).rotation.x = HALF;
    ball(0.05, glow(0xef4444), -0.12, 0.18, -0.13, pack);
    ball(0.05, glow(0x38bdf8), 0.12, 0.18, -0.13, pack);
    // Silver proton wand in right hand
    const wand = group(a.arms[1].hand, 0, 0, 0.25);
    cyl(0.045, 0.055, 0.65, chrome(0x94a3b8), 0, 0, 0.2, wand, 10).rotation.x = HALF;
    ball(0.07, glow(0xf97316), 0, 0, 0.55, wand);
    return wand;
  });

  // Glowing ecto-green floating pot in center
  const bigPot = chipPile(S.scene, { count: 14, radius: 0.42, color: 0x4ade80, accent: 0xffd34d });
  const potFlare = S.flare(0x4ade80, 3.2, bigPot); potFlare.position.set(0, 0.6, 0);
  const piles = [-2.2, 0, 2.2].map((x) => {
    const p = chipPile(S.scene, { count: 8, radius: 0.26, color: 0xffd34d, accent: 0x22c55e });
    p.position.set(x, 0, 1.4); p.visible = false; return p;
  });

  // Three crackling proton energy streams!
  const streams = [0xf97316, 0x38bdf8, 0xfacc15].map((col) => {
    const s = cyl(0.06, 0.09, 1, glow(col), 0, 0, 0, S.scene, 10);
    s.visible = false; return s;
  });

  const wave = S.shockwave(0x4ade80, 7.2); wave.position.set(0, 1.5, 0.8);
  const sparks = S.burst({ count: 90, at: [0, 1.5, 0.8], speed: 6.5, up: 4.5, gravity: 7, size: 0.14, shape: 'spark', colors: [0x4ade80, 0xf97316, 0x38bdf8, 0xffd34d], life: 1.8, seed: 1010 });
  const chipsB = S.burst({ count: 65, at: [0, 1.5, 0.8], speed: 5.0, up: 5.2, gravity: 9, size: 0.14, shape: 'chip', colors: [0xffd34d, 0x4ade80, 0x22c55e], life: 2.0, seed: 1011 });

  const words = fx(
    shout(S, "DON'T CROSS THE STREAMS!", 'toxic', 0.25, 2.25, { y: 0.36, height: 0.14 }),
    shout(S, 'CROSSED! 3-WAY SPLIT!', 'gold', 2.45, 5.0, { y: 0.36, height: 0.18 }),
  );
  const FIRE = 1.1, CROSS = 2.4;
  const origins = [[-2.3, 1.35, -0.3], [0, 1.35, -1.1], [2.3, 1.35, -0.3]];
  const target = new THREE.Vector3(0, 1.5, 0.8);
  const up = new THREE.Vector3(0, 1, 0);

  return (t) => {
    sign.rotation.z = Math.sin(t * 2.5) * 0.06;
    const xs = [-2.3, 0, 2.3], zs = [-0.3, -1.1, -0.3], rys = [0.6, 0, -0.6];
    [a0, a1, a2].forEach((a, i) => {
      if (t < CROSS) {
        const aim = smooth(span(t, 0.4, FIRE));
        const recoil = t >= FIRE ? Math.sin(t * 28 + i) * 0.08 : 0;
        a.set({ crouch: 0.18 * aim, lean: -0.1 * aim, armR: [1.45 * aim + recoil, 0.25, 0.25], armL: [1.1 * aim, 0.1, 0.5] }).put(xs[i], 0, zs[i], rys[i]);
      } else {
        a.set(cheer(t, i)).put(xs[i], 0, zs[i] + 0.4, rys[i] * 0.3);
      }
      a.label(true, 0.92);
    });
    // Aim streams from each buster right onto the floating pot!
    streams.forEach((s, i) => {
      if (t < FIRE || t >= CROSS + 0.25) { s.visible = false; return; }
      s.visible = true;
      const start = new THREE.Vector3(...origins[i]);
      const dir = target.clone().sub(start);
      const len = dir.length();
      s.position.copy(start).addScaledVector(dir, 0.5);
      s.scale.set(1 + Math.sin(t * 40 + i) * 0.35, len, 1 + Math.cos(t * 40 + i) * 0.35);
      s.quaternion.setFromUnitVectors(up, dir.normalize());
    });
    if (t < CROSS) {
      bigPot.visible = true;
      bigPot.position.set(Math.sin(t * 22) * (t >= FIRE ? 0.14 : 0.03), 1.1 + Math.sin(t * 3.5) * 0.18, 0.8);
      bigPot.rotation.y = t * (t >= FIRE ? 6.5 : 1.5);
      piles.forEach((p) => { p.visible = false; });
    } else {
      const k = easeOut(span(t, CROSS, CROSS + 0.6));
      bigPot.visible = false;
      piles.forEach((p, i) => {
        p.visible = true;
        p.position.set(lerp(0, xs[i], k), Math.sin(k * Math.PI) * 1.1, lerp(0.8, 1.35, k));
        p.rotation.y = t * 1.8;
      });
    }
    wave.draw(span(t, CROSS, CROSS + 0.85));
    sparks.draw(t >= CROSS ? t - CROSS : -1);
    chipsB.draw(t >= CROSS + 0.1 ? t - CROSS - 0.1 : -1);
    shoot(S, t, [
      [0, [0, 2.5, 7.6], [0, 1.6, 0.1], [0, 2.3, 6.8], [0, 1.6, 0.2]],
      [CROSS, [0, 2.5, 7.4], [0, 1.5, 0.4], [0.3, 2.3, 6.9], [0, 1.5, 0.4]],
    ], 5.0, [[CROSS, 0.32]]);
    words(t);
    return { flash: flash(t, CROSS, '#bbf7d0', 0.42), label: 'STREAMS CROSSED · 3-WAY SPLIT', still: 2.3 };
  };
}

export const SPLIT_SHOWS = {
  'mib-split': mibSplit,
  'dumb-dumber-split': dumbDumberSplit,
  'step-brothers-split': stepBrothersSplit,
  'waynes-world-split': waynesWorldSplit,
  'thelma-louise-split': thelmaLouiseSplit,
  'lethal-weapon-split': lethalWeaponSplit,
  'cheech-chong-split': cheechChongSplit,
  'three-amigos-split': threeAmigosSplit,
  'three-stooges-split': threeStoogesSplit,
  'ghostbusters-split': ghostbustersSplit,
};
