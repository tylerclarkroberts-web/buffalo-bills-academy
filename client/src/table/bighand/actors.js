// The cast: big-headed, early-2000s CGI people wearing each player's real avatar face.
import * as THREE from 'three';
import { mat, chrome, glow, mesh, box, ball, cyl, group, canvasTex, tag } from './engine3d.js';

/** Average colour of a patch of the portrait, ignoring the see-through bits. */
function sample(img, x, y, w, h, fallback) {
  try {
    const c = document.createElement('canvas'); c.width = 60; c.height = 72;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 60, 72);
    const d = g.getImageData(x, y, w, h).data;
    let r = 0, gr = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { r += d[i]; gr += d[i + 1]; b += d[i + 2]; n++; }
    return n > 4 ? new THREE.Color(`rgb(${Math.round(r / n)},${Math.round(gr / n)},${Math.round(b / n)})`) : new THREE.Color(fallback);
  } catch { return new THREE.Color(fallback); }
}

/** Curved card that carries the whole portrait (face, hair, hat) on the front of the head. */
function faceCard(img) {
  const geo = new THREE.PlaneGeometry(0.88, 1.08, 20, 24), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.36 - 1.05 * p.getX(i) ** 2 - 0.28 * p.getY(i) ** 2);
  geo.computeVertexNormals();
  const tex = canvasTex(320, 392, (g, w, h) => { if (img) g.drawImage(img, 0, 0, w, h); else { g.font = '260px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🏦', w / 2, h / 2); } });
  // Lit enough to feel 3D, self-lit enough that you can always tell who it is.
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.42, color: 0xaaaaaa, roughness: 0.55, alphaTest: 0.45, side: THREE.DoubleSide }));
}

function limb(parent, r, length, material) {
  const m = mesh(new THREE.CapsuleGeometry(r, length, 6, 14), material, 0, -length / 2, 0, parent);
  return m;
}

/**
 * A person, feet at the origin, facing +z, about 2.4 tall.
 * set() poses them from scratch every frame; anything left out is at rest.
 */
export function actor(parent, person, { shirt = person.color, pants = 0x27314f, win = false, label = true } = {}) {
  const root = group(parent); root.rotation.order = 'YXZ';
  const spin = group(root, 0, 1.0, 0), body = group(spin, 0, -1.0, 0);
  const skin = mat(sample(person.img, 22, 36, 16, 14, 0xd9a47c), { roughness: 0.45 });
  const hairC = mat(sample(person.img, 16, 6, 28, 8, 0x2c1c12), { roughness: 0.6 });
  const top = mat(shirt, { roughness: 0.22, metalness: 0.25 }), low = mat(pants), shoe = mat(0xf4f4f8, { roughness: 0.3 });

  const hips = group(body, 0, 0.92, 0);
  mesh(new THREE.CapsuleGeometry(0.17, 0.18, 6, 14), low, 0, 0.02, 0, hips).rotation.z = Math.PI / 2;
  const legs = [-1, 1].map((s) => {
    const hip = group(hips, s * 0.16, 0, 0); hip.rotation.order = 'ZXY';
    limb(hip, 0.125, 0.42, low);
    const knee = group(hip, 0, -0.43, 0);
    limb(knee, 0.11, 0.4, low);
    const foot = group(knee, 0, -0.43, 0);
    mesh(new THREE.CapsuleGeometry(0.095, 0.13, 6, 12), shoe, 0, -0.0, 0.08, foot).rotation.x = Math.PI / 2;
    return { hip, knee, foot, s };
  });
  const torso = group(hips, 0, 0.06, 0);
  mesh(new THREE.CapsuleGeometry(0.27, 0.3, 8, 20), top, 0, 0.34, 0, torso).scale.set(1.12, 1, 0.74);
  cyl(0.09, 0.11, 0.16, skin, 0, 0.7, 0, torso);
  const head = group(torso, 0, 1.06, 0);
  ball(0.29, skin, 0, 0, -0.02, head).scale.set(0.98, 1.2, 0.95);
  mesh(new THREE.SphereGeometry(0.325, 24, 18, Math.PI, Math.PI, 0, Math.PI * 0.72), hairC, 0, 0.04, -0.04, head).scale.set(1, 1.18, 1);
  for (const s of [-1, 1]) ball(0.075, skin, s * 0.31, -0.02, -0.02, head).scale.z = 0.55;
  const face = faceCard(person.img); face.position.set(0, 0.015, 0); face.castShadow = true; head.add(face);
  const arms = [-1, 1].map((s) => {
    const sh = group(torso, s * 0.38, 0.55, 0); sh.rotation.order = 'ZXY';
    ball(0.14, top, 0, 0, 0, sh);
    limb(sh, 0.095, 0.34, top);
    const el = group(sh, 0, -0.36, 0);
    limb(el, 0.08, 0.3, skin);
    const hand = group(el, 0, -0.38, 0);
    ball(0.11, skin, 0, 0, 0, hand);
    return { sh, el, hand, s };
  });

  let plate = null;
  if (label) {
    plate = tag(person.name, win ? { edge: '#ffd34d', fg: '#ffe77a' } : { edge: '#ff4f7b', fg: '#ffd7e2', height: 0.23 });
    parent.add(plate);
  }
  const at = new THREE.Vector3();
  const a = {
    root, body, spin, hips, torso, head, face, legs, arms, plate, person, top, low,
    /** pose: {crouch, lean, twist, hipsY, armL:[forward, out, elbow], armR, legL:[forward, out, knee], legR, headX, headY, headZ} */
    set(p = {}) {
      const c = p.crouch || 0;
      const thigh = c * 1.45, shin = c * 0.75;
      // feet stay planted while the hips drop
      hips.position.set(0, 0.92 - (0.86 - 0.43 * Math.cos(thigh) - 0.43 * Math.cos(shin)) + (p.hipsY || 0), -c * 0.12);
      torso.rotation.set((p.lean || 0) + c * 0.22, p.twist || 0, p.roll || 0);
      legs.forEach((l, i) => {
        const [f = 0, out = 0, k = 0] = (i ? p.legR : p.legL) || [];
        l.hip.rotation.set(-thigh - f, 0, l.s * (out + c * 0.5));
        l.knee.rotation.x = thigh + shin + k;
        l.foot.rotation.x = -shin - k + f * 0.3;
      });
      arms.forEach((m, i) => {
        const [f = 0, out = 0.12, e = 0.15] = (i ? p.armR : p.armL) || [];
        m.sh.rotation.set(-f, 0, m.s * out);
        m.el.rotation.x = -e;
      });
      head.rotation.set(p.headX || 0, p.headY || 0, p.headZ || 0);
      spin.rotation.set(0, 0, 0);
      return a;
    },
    /** Place the feet. ry turns them around; tip > 0 lays them on their back. */
    put(x, y, z, ry = 0, tip = 0, rz = 0) {
      root.position.set(x, y + Math.sin(Math.min(1, Math.max(0, tip / (Math.PI / 2))) * Math.PI / 2) * 0.24, z);
      root.rotation.set(-tip, ry, rz);
      return a;
    },
    /** Keep the name tag over the head, wherever the ragdoll went. Call last. */
    label(show = true, lift = 0.82) {
      if (!plate) return a;
      plate.visible = show && root.visible;
      if (plate.visible) { root.updateWorldMatrix(true, true); head.getWorldPosition(at); plate.position.set(at.x, at.y + lift * root.scale.y, at.z); }
      return a;
    },
  };
  a.set();
  return a;
}

/* Poses ------------------------------------------------------------------ */
export const stand = (t, i = 0) => ({ armL: [0.05 * Math.sin(t * 3 + i), 0.16, 0.2], armR: [-0.05 * Math.sin(t * 3 + i), 0.16, 0.2], headZ: Math.sin(t * 2.3 + i * 2) * 0.07 });
export const flail = (t, i = 0) => ({ armL: [Math.sin(t * 15 + i) * 1.6, 1.5 + Math.sin(t * 11 + i), 0.6], armR: [Math.cos(t * 14 + i) * 1.6, 1.5 + Math.cos(t * 12 + i), 0.6], legL: [Math.sin(t * 13 + i) * 0.9, 0.35, 0.8], legR: [-Math.sin(t * 13 + i) * 0.9, 0.35, 0.8], headZ: Math.sin(t * 9 + i) * 0.35 });
export const splat = (t, i = 0) => ({ armL: [0.1, 1.9 + (i % 3) * 0.25, 0.3], armR: [0.1, 1.3 + (i % 2) * 0.5, 0.5], legL: [0.1, 0.35, 0.15], legR: [0.55 * (i % 2), 0.3, 1.1 * (i % 2)], headX: 0.85, headZ: (i % 2 ? 1 : -1) * 0.2 });
export const flex = (t) => ({ armL: [0, 1.55, 2.1 + Math.sin(t * 10) * 0.25], armR: [0, 1.55, 2.1 + Math.sin(t * 10) * 0.25], legL: [0, 0.18, 0], legR: [0, 0.18, 0], headX: -0.12, lean: -0.08 });
export const cheer = (t, i = 0) => ({ armL: [0, 2.6 + Math.sin(t * 12 + i) * 0.3, 0.3], armR: [0, 2.6 - Math.sin(t * 12 + i) * 0.3, 0.3], hipsY: Math.abs(Math.sin(t * 7 + i)) * 0.22, headZ: Math.sin(t * 7) * 0.15 });
export const panic = (t, i = 0) => ({ armL: [0.4, 2.3 + Math.sin(t * 18 + i) * 0.5, 0.8], armR: [0.4, 2.3 + Math.cos(t * 17 + i) * 0.5, 0.8], headY: Math.sin(t * 8 + i) * 0.6, legL: [Math.sin(t * 16 + i) * 0.6, 0.1, Math.max(0, Math.sin(t * 16 + i))], legR: [-Math.sin(t * 16 + i) * 0.6, 0.1, Math.max(0, -Math.sin(t * 16 + i))] });
export const dance = (t) => { const s = Math.sin(t * 8); return { armL: [s * 0.6, 1.5 + s * 0.9, 1.2], armR: [-s * 0.6, 1.5 - s * 0.9, 1.2], twist: s * 0.35, roll: s * 0.14, hipsY: Math.abs(s) * 0.16, legL: [0, 0.12, Math.max(0, s) * 0.9], legR: [0, 0.12, Math.max(0, -s) * 0.9], headZ: -s * 0.18 }; };
/** The squat half of the move; rate is bobs per second. */
export const bag = (t, rate = 3.6) => { const k = 0.5 - 0.5 * Math.cos(t * Math.PI * 2 * rate); return { crouch: 0.28 + 0.72 * k, armL: [1.2, 0.5, 1.5], armR: [-0.1, 2.4 + k * 0.4, 0.5], headZ: Math.sin(t * 9) * 0.16, headX: 0.12 }; };

/* Costumes --------------------------------------------------------------- */
export function helmet(a) {
  const green = mat(0x3f7d2c, { metalness: 0.85, roughness: 0.22 }), dark = chrome(0x1d2b18, { roughness: 0.35 }), gold = chrome(0xffb81f, { roughness: 0.06, emissive: 0x4a2a00 });
  const h = group(a.head, 0, 0, 0);
  // full armour, so there is no mistaking who just landed
  a.top.color.set(0x3f7d2c); a.top.metalness = 0.75; a.low.color.set(0x2c5320); a.low.metalness = 0.7;
  const dome = mesh(new THREE.SphereGeometry(0.47, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.36), green, 0, 0.19, 0.01, h); dome.scale.set(1.04, 1.02, 1.0);
  mesh(new THREE.SphereGeometry(0.46, 24, 16, Math.PI, Math.PI, Math.PI * 0.3, Math.PI * 0.42), green, 0, 0.12, -0.03, h);
  box(0.1, 0.1, 0.62, dark, 0, 0.66, -0.02, h);
  for (const s of [-1, 1]) { box(0.13, 0.34, 0.34, green, s * 0.45, 0.0, -0.04, h); cyl(0.08, 0.08, 0.06, gold, s * 0.53, 0.03, -0.04, h).rotation.z = Math.PI / 2; box(0.16, 0.12, 0.42, green, s * 0.31, -0.45, 0.17, h).rotation.y = s * -0.5; }
  box(0.3, 0.11, 0.16, dark, 0, -0.52, 0.34, h);
  // the gold visor hinges up to show who is under there
  const hinge = group(h, 0, 0.16, 0);
  const visor = mesh(new THREE.SphereGeometry(0.5, 32, 16, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.34, Math.PI * 0.34), gold, 0, 0, 0, hinge);
  visor.material.side = THREE.DoubleSide;
  h.visor = (down) => { hinge.rotation.x = -(1 - down) * 0.88; hinge.scale.setScalar(1 + (1 - down) * 0.04); };
  h.visor(0);
  for (const m of a.arms) box(0.26, 0.2, 0.3, green, m.s * 0.05, 0.04, 0, m.sh);
  box(0.56, 0.4, 0.14, green, 0, 0.4, 0.19, a.torso); box(0.3, 0.12, 0.05, gold, 0, 0.46, 0.27, a.torso);
  return h;
}
export function shades(a) {
  const g = group(a.head, 0, 0.06, 0.43), lens = chrome(0x0b0d16, { roughness: 0.04 });
  for (const s of [-1, 1]) { box(0.25, 0.13, 0.04, lens, s * 0.145, 0, 0, g).rotation.y = s * 0.22; box(0.04, 0.03, 0.4, lens, s * 0.31, 0.03, -0.2, g); box(0.1, 0.018, 0.012, glow(0xffffff), s * 0.11, 0.035, 0.035, g).rotation.z = 0.5; }
  box(0.08, 0.03, 0.03, lens, 0, 0.035, 0.02, g);
  return g;
}
export function wig(a) {
  const white = mat(0xf4f1ea, { roughness: 0.75, metalness: 0 });
  for (let i = 0; i < 9; i++) ball(0.11, white, Math.cos(Math.PI * i / 8) * 0.34, 0.34 + Math.sin(Math.PI * i / 8) * 0.24, 0.12, a.head);
  for (const s of [-1, 1]) for (let j = 0; j < 4; j++) ball(0.13 - j * 0.008, white, s * (0.43 + (j % 2) * 0.04), 0.18 - j * 0.19, -0.02, a.head);
  mesh(new THREE.CylinderGeometry(0.32, 0.6, 1.15, 24, 1, true), mat(0x141018, { side: THREE.DoubleSide, roughness: 0.35 }), 0, 0.14, 0, a.torso);
  box(0.16, 0.3, 0.05, white, 0, 0.46, 0.33, a.torso);
}
export function crown(a) {
  const gold = chrome(0xffc933, { emissive: 0x553300 });
  const g = group(a.head, 0, 0.62, 0);
  cyl(0.24, 0.22, 0.14, gold, 0, 0, 0, g);
  for (let i = 0; i < 7; i++) mesh(new THREE.ConeGeometry(0.06, 0.2, 8), gold, Math.cos(i * 0.9) * 0.22, 0.15, Math.sin(i * 0.9) * 0.22, g);
  return g;
}
