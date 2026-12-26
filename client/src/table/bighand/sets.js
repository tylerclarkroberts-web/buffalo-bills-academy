// Environments. Each builds its own lights, sky and floor, and returns anything that moves.
import * as THREE from 'three';
import { mat, chrome, glow, mesh, box, ball, cyl, group, rng } from './engine3d.js';

const noise = (base, specks, seed = 5) => (g, w, h) => {
  const R = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i++) { g.fillStyle = specks[i % specks.length]; g.fillRect(R() * w, R() * h, 2 + R() * 5, 2 + R() * 5); }
};
const checker = (a, b) => (g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b; g.fillRect(0, 0, w / 2, h / 2); g.fillRect(w / 2, h / 2, w / 2, h / 2); };

function rocks(S, color, { count = 26, inner = 11, outer = 20, tall = 7, seed = 4 } = {}) {
  const R = rng(seed), m = mat(color, { roughness: 0.75, metalness: 0.05, flatShading: true });
  for (let i = 0; i < count; i++) {
    const a = Math.PI * (0.62 + 1.76 * (i / count)), d = inner + R() * (outer - inner), h = 2 + R() * tall;
    const r = mesh(new THREE.CylinderGeometry(0.5 + R(), 1.4 + R() * 1.6, h, 5 + Math.floor(R() * 3)), m, Math.cos(a) * d, h / 2 - 0.2, Math.sin(a) * d, S.scene);
    r.rotation.y = R() * 6; r.castShadow = false;
  }
}

export function canyon(S, { dusk = true } = {}) {
  S.sky(dusk ? ['#050a26', '#1b2f6e', '#7a4a9a', '#ff9a5a', '#ffd08a'] : ['#1550b0', '#4a90e0', '#a9d4ff', '#e8f4ff'], { stars: dusk ? 380 : 0, clouds: dusk ? 8 : 26 });
  S.lights({ sky: 0x9fc4ff, ground: 0x3a2a1a, rim: 0x5fe0ff, key: 0xffe0b8 });
  S.ground(noise('#4f6b34', ['#3f5a2a', '#62803f', '#6b6242', '#7c8a4a']), { repeat: 16, roughness: 0.85 });
  rocks(S, 0x8a6a58);
  // the ring: a world curving up and over the sky
  const ring = mesh(new THREE.CylinderGeometry(150, 150, 14, 96, 1, true), new THREE.MeshBasicMaterial({ color: 0x8fd8ff, map: ringTex(), side: THREE.DoubleSide, fog: false, transparent: true, opacity: 0.92, toneMapped: false }), 0, -8, -60, S.scene);
  ring.rotation.set(Math.PI / 2 - 0.22, 0, 0.24); ring.rotation.order = 'ZXY'; ring.castShadow = false; ring.receiveShadow = false;
  S.flare(0x8fd0ff, 9).position.set(-38, 30, -90);
  S.scene.fog = new THREE.Fog(dusk ? 0x7a5a8a : 0xb8d8f8, 30, 110);
}
function ringTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 64;
  const g = c.getContext('2d'), R = rng(9);
  g.fillStyle = '#2a5a8a'; g.fillRect(0, 0, 1024, 64);
  for (let i = 0; i < 260; i++) { g.fillStyle = ['#3f7d4a', '#8a8060', '#5a9a5a', '#dfefff'][i % 4]; g.beginPath(); g.ellipse(R() * 1024, 8 + R() * 48, 6 + R() * 30, 3 + R() * 9, 0, 0, 7); g.fill(); }
  g.fillStyle = '#c8e8ff'; g.fillRect(0, 0, 1024, 5); g.fillRect(0, 59, 1024, 5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1);
  return t;
}

export function arena(S) {
  S.sky(['#02010a', '#160a3a', '#3a0f55', '#0a0416'], { stars: 90 });
  S.lights({ sky: 0xd0b8ff, ground: 0x200a30, rim: 0xff3fd0, keyI: 2.4 });
  S.ground(checker('#0d0a18', '#171130'), { repeat: 30, metalness: 0.55, roughness: 0.25 });
  box(9, 0.16, 7, mat(0x2a56c8, { roughness: 0.35 }), 0, 0.0, 0, S.scene);
  mesh(new THREE.RingGeometry(1.2, 1.45, 48), glow(0xffd23f), 0, 0.095, 0, S.scene).rotation.x = -Math.PI / 2;
  const post = chrome(0xdde4ff), ropes = [0xff2f5a, 0xffffff, 0x2fd8ff];
  for (const x of [-4.4, 4.4]) for (const z of [-3.4, 3.4]) { cyl(0.13, 0.13, 2.1, post, x, 1.05, z, S.scene); ball(0.2, chrome(0xffc933), x, 2.15, z, S.scene); }
  ropes.forEach((c, i) => {
    const m = mat(c, { emissive: c, emissiveIntensity: 0.5 }), y = 0.75 + i * 0.5;
    cyl(0.035, 0.035, 8.8, m, 0, y, -3.4, S.scene).rotation.z = Math.PI / 2;
    for (const x of [-4.4, 4.4]) cyl(0.035, 0.035, 6.8, m, x, y, 0, S.scene).rotation.x = Math.PI / 2;
  });
  // the crowd in the dark, and their camera flashes
  const R = rng(21), body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.34, 0.5, 4, 8), mat(0xffffff, { roughness: 0.8 }), 150), o = new THREE.Object3D(), c = new THREE.Color(), flashes = [];
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 10, 8), mat(0xffffff, { roughness: 0.8 }), 150);
  for (let i = 0; i < 150; i++) {
    const row = i % 4, a = Math.PI * (0.72 + 1.56 * R());
    o.position.set(Math.cos(a) * (8 + row * 1.5), 0.5 + row * 0.7, Math.sin(a) * (7 + row * 1.4)); o.updateMatrix(); body.setMatrixAt(i, o.matrix);
    body.setColorAt(i, c.setHSL(R(), 0.55, 0.1 + R() * 0.1));
    o.position.y += 0.82; o.updateMatrix(); heads.setMatrixAt(i, o.matrix); heads.setColorAt(i, c.setHSL(0.07, 0.4, 0.12 + R() * 0.22));
  }
  S.scene.add(body, heads);
  for (let i = 0; i < 12; i++) { const f = S.sprite(0xffffff, 0.8); const a = Math.PI * (0.75 + 1.5 * R()); f.position.set(Math.cos(a) * 10, 1.4 + R() * 3, Math.sin(a) * 9); flashes.push({ f, p: R() * 7 }); }
  const beams = [[-5, 0xff3fd0], [0, 0xffffff], [5, 0x2fd8ff]].map(([x, col]) => { const b = S.beam(col, 0.15, 1.7, 11, 0.16); b.position.set(x, 9, -4); return b; });
  S.scene.fog = new THREE.Fog(0x120826, 18, 45);
  return (t) => {
    beams.forEach((b, i) => { b.rotation.z = Math.sin(t * 1.4 + i * 2) * 0.45; b.rotation.x = -0.35 + Math.sin(t + i) * 0.15; });
    flashes.forEach(({ f, p }) => { f.visible = Math.sin(t * 9 + p * 5) > 0.93; });
  };
}

export function checkerVoid(S) {
  S.sky(['#12002e', '#4a0a7a', '#b02fc0', '#ffb347', '#3a0a5a'], { stars: 220 });
  S.lights({ sky: 0xffd8ff, ground: 0x3a1050, rim: 0xffc933 });
  S.ground(checker('#43107a', '#f2b51f'), { repeat: 18, metalness: 0.5, roughness: 0.2 });
  S.scene.fog = new THREE.Fog(0x6a1a80, 20, 55);
  const gold = chrome(0xffc933), deco = [];
  for (let i = 0; i < 8; i++) {
    const g = group(S.scene, (i % 2 ? 1 : -1) * (6 + (i % 3) * 2), 2 + (i * 1.3) % 4, -4 - i);
    mesh(i % 3 ? new THREE.TorusGeometry(0.8, 0.24, 14, 32) : new THREE.IcosahedronGeometry(0.9, 0), gold, 0, 0, 0, g);
    deco.push(g);
  }
  return (t) => deco.forEach((g, i) => { g.rotation.set(t * (0.5 + i * 0.07), t * 0.8, 0); g.position.y = 2 + (i * 1.3) % 4 + Math.sin(t * 1.5 + i) * 0.4; });
}

export function island(S) {
  S.sky(['#05072a', '#14217a', '#3a62d0', '#8a7ad0', '#ff7a4a'], { clouds: 6, stars: 320 });
  S.lights({ sky: 0xcfe4ff, ground: 0x5a3a20, rim: 0xffa030, key: 0xfff0d0 });
  const grass = mat(0x57b53c, { roughness: 0.7 }), dirt = mat(0x7a4a2a, { roughness: 0.85, flatShading: true });
  const isle = (x, y, z, r) => { const g = group(S.scene, x, y, z); cyl(r, r * 0.93, 0.6, grass, 0, -0.3, 0, g, 28); mesh(new THREE.ConeGeometry(r * 0.93, r * 1.3, 9), dirt, 0, -0.6 - r * 0.65, 0, g).rotation.x = Math.PI; return g; };
  isle(0, 0, 0, 6.2);
  const far = [isle(-13, 1, -12, 2.4), isle(12, -2, -16, 3), isle(-6, -5, -20, 1.8)];
  S.scene.fog = new THREE.Fog(0x5a6ac0, 40, 120);
  return (t) => far.forEach((g, i) => { g.position.y += Math.sin(t + i * 2) * 0.004; });
}

export function courtroom(S) {
  S.sky(['#04030c', '#141036', '#2a1a40', '#0c0818']);
  S.lights({ sky: 0xfff0d0, ground: 0x2a1408, rim: 0x7f9fff, hemi: 0.75 });
  S.ground(checker('#3a1c10', '#c8a26a'), { repeat: 26, metalness: 0.45, roughness: 0.18 });
  const wood = mat(0x6a2f14, { roughness: 0.22, metalness: 0.3 }), trim = chrome(0xe8b64a), stone = mat(0xe8e2d4, { roughness: 0.3 });
  box(7, 1.4, 1.2, wood, 0, 0.7, -4.6, S.scene); box(7.3, 0.14, 1.4, trim, 0, 1.45, -4.6, S.scene);
  for (const x of [-7.4, -5.4, 5.4, 7.4]) { cyl(0.42, 0.5, 8, stone, x, 4, -6.6, S.scene); box(1.2, 0.3, 1.2, trim, x, 8.1, -6.6, S.scene); box(1.2, 0.3, 1.2, trim, x, 0.15, -6.6, S.scene); }
  box(18, 10, 0.3, mat(0x1c1438, { roughness: 0.6 }), 0, 4, -7.6, S.scene);
  mesh(new THREE.TorusGeometry(1.5, 0.12, 12, 48), trim, 0, 5.2, -7.3, S.scene);
  for (const x of [-4.2, 4.2]) { const b = S.beam(0xffe6a8, 0.2, 2.2, 10, 0.17); b.position.set(x, 9, -1); b.rotation.z = x < 0 ? 0.32 : -0.32; }
}

export function desert(S, { night = true } = {}) {
  S.sky(night ? ['#02021a', '#190a48', '#5a1580', '#ff3f9a', '#ffb050'] : ['#1a58c0', '#64a8f0', '#d8eaff', '#ffd9a0'], { stars: night ? 420 : 0, clouds: night ? 0 : 18 });
  S.lights(night ? { sky: 0xa890ff, ground: 0x3a1040, rim: 0x3fffc0, key: 0xffd0f0, keyI: 1.9 } : { sky: 0xcfe4ff, ground: 0x6a4a20, rim: 0xffa030 });
  S.ground(night ? (g, w, h) => { g.fillStyle = '#23103a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ff3fd0'; g.lineWidth = 6; g.strokeRect(0, 0, w, h); } : noise('#d8a860', ['#c8944c', '#e8bc78', '#b8844a']), { repeat: 36, roughness: night ? 0.4 : 0.9, metalness: night ? 0.4 : 0 });
  const cactus = mat(night ? 0x1fae7a : 0x3f8a3a, { roughness: 0.4 }), R = rng(8);
  for (let i = 0; i < 11; i++) {
    const g = group(S.scene, (i % 2 ? 1 : -1) * (5 + R() * 9), 0, -3 - R() * 16); g.scale.setScalar(0.8 + R() * 0.8);
    mesh(new THREE.CapsuleGeometry(0.28, 1.7, 6, 12), cactus, 0, 1.1, 0, g);
    for (const s of [-1, 1]) { mesh(new THREE.CapsuleGeometry(0.16, 0.45, 6, 10), cactus, s * 0.42, 1.15 + s * 0.2, 0, g).rotation.z = Math.PI / 2; mesh(new THREE.CapsuleGeometry(0.16, 0.6, 6, 10), cactus, s * 0.66, 1.5 + s * 0.2, 0, g); }
  }
  if (night) { const moon = mesh(new THREE.SphereGeometry(7, 32, 24), glow(0xffe8c0, { fog: false }), -24, 24, -80, S.scene); moon.castShadow = false; S.sprite(0xff9ad8, 30).position.copy(moon.position); }
  else rocks(S, 0xb0643a, { inner: 20, outer: 34, tall: 9 });
  S.scene.fog = new THREE.Fog(night ? 0x3a1058 : 0xf0d0a0, 25, 90);
}

export function neonCanyon(S) {
  S.sky(['#070224', '#2a0a60', '#b01f7a', '#ff7a2a', '#ffd23f'], { stars: 200 });
  S.lights({ sky: 0xffc8f0, ground: 0x30102a, rim: 0x2fffe0, keyI: 2.3 });
  S.ground(noise('#2a1830', ['#3a2044', '#1c0e22', '#4a2a3a'], 12), { repeat: 18, metalness: 0.3, roughness: 0.5 });
  rocks(S, 0x6a2a6a, { inner: 12, outer: 24, tall: 10, seed: 17 });
  for (const x of [-7.5, 7.5]) for (let i = 0; i < 6; i++) { cyl(0.07, 0.07, 3, glow(i % 2 ? 0x2fffe0 : 0xff2fb9), x, 1.5, -12 + i * 4, S.scene).castShadow = false; }
  const sun = mesh(new THREE.CircleGeometry(16, 48), glow(0xffb03f, { fog: false }), 0, 9, -90, S.scene); sun.castShadow = false;
  S.scene.fog = new THREE.Fog(0x501450, 24, 100);
}

export function cathedral(S) {
  S.sky(['#000005', '#0a0828', '#2a1050', '#000008'], { stars: 500 });
  S.lights({ sky: 0xc0a8ff, ground: 0x100820, rim: 0xffd23f, key: 0xfff0c0, hemi: 0.7 });
  S.ground(checker('#0a0814', '#1e1838'), { repeat: 22, metalness: 0.7, roughness: 0.15 });
  const stone = mat(0x3a3058, { roughness: 0.4, metalness: 0.4 });
  for (const x of [-7, 7]) for (let i = 0; i < 4; i++) { cyl(0.5, 0.6, 12, stone, x, 6, 1 - i * 5, S.scene); mesh(new THREE.TorusGeometry(0.62, 0.1, 8, 28), chrome(0xffc933), x, 2, 1 - i * 5, S.scene).rotation.x = Math.PI / 2; }
  const panes = [0xff3f6a, 0x3fd8ff, 0xffd23f, 0x8dff5a, 0xb86aff];
  for (let i = 0; i < 15; i++) box(0.8, 2.2, 0.1, glow(panes[i % 5], { fog: false }), -6.3 + i * 0.9, 6 + Math.sin(i / 14 * Math.PI) * 2.6, -20, S.scene);
  const lasers = Array.from({ length: 8 }, (_, i) => { const b = S.beam(panes[i % 5], 0.02, 0.22, 26, 0.5); b.position.set((i - 3.5) * 2.2, 0, -9); b.rotation.x = Math.PI; return b; });
  S.scene.fog = new THREE.Fog(0x100828, 22, 60);
  return (t) => lasers.forEach((b, i) => { b.rotation.z = Math.sin(t * 1.3 + i * 0.8) * 0.4; });
}

export function space(S) {
  S.sky(['#000004', '#060a20', '#000004'], { stars: 0 });
  const R = rng(31), pts = [];
  for (let i = 0; i < 900; i++) { const v = new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize().multiplyScalar(200); pts.push(v.x, v.y, v.z); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return g;
}
export { noise };
