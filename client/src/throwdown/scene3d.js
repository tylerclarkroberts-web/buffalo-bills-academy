// Thorax Throwdown's renderer: chunky low-poly stages, flat/Gouraud-shaded vertex colours, a low internal resolution
// and a 2.5D side-view camera that zooms to fit everyone. It only reads the engine's world; it never changes it.
import * as THREE from 'three';
import { stampMesh, paint } from '../colonia/meshes3d.js';
import { platformAt, MOVES } from '../../../server/throwdown/engine.js';
import { buildFighter, TEAM_HEX } from './fighter3d.js';

const Z_DEPTH = 1.25; // stage half-depth toward/away from the camera

// ---------------------------------------------------------------- stage art
const THEMES = {
  hayloft: { skyTop: 0x2f9bff, skyBot: 0xc9f3ff, fog: 0xb9ecff, top: 0xf4c542, topB: 0xe2ad2c, side: 0xc4382a, sideB: 0xa52c20, under: 0x7a5a3e, underB: 0x5f4430, plank: 0xb5713a, plankB: 0x8c5228, ground: 0x62cc36, groundB: 0x4fb52a },
  shaft: { skyTop: 0x170a2b, skyBot: 0x3a1460, fog: 0x2a1046, top: 0xc8904e, topB: 0xa8743a, side: 0x3b3150, sideB: 0x2c2440, under: 0x2a2238, underB: 0x1f1a2c, plank: 0x8c6a4a, plankB: 0x6c4f36, ground: 0x7dff3a, groundB: 0x4fd61c },
  mound: { skyTop: 0x3aa8ff, skyBot: 0xd7f6ff, fog: 0xc8f1ff, top: 0x7ad618, topB: 0x62bd12, side: 0x8a5a30, sideB: 0x6f4b28, under: 0x5a3c22, underB: 0x47301b, plank: 0x26ba39, plankB: 0x169c2d, ground: 0x3ecbf7, groundB: 0x1983cb },
};

/** Colour every triangle of a non-indexed geometry from its centre and facing (flat, chunky, N64-ish). */
function colorTris(geo, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
  const col = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3, cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const ny = (nor.getY(i) + nor.getY(i + 1) + nor.getY(i + 2)) / 3;
    c.set(fn(cx, cy, cz, ny, i / 3));
    for (let k = 0; k < 3; k++) { col[(i + k) * 3] = c.r; col[(i + k) * 3 + 1] = c.g; col[(i + k) * 3 + 2] = c.b; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function islandGeometry(so, T, id) {
  // profile: flat top, a straight lip, then a jagged taper under it
  const { x1, x2, y, depth } = so, w = x2 - x1;
  const pts = [[x1, y], [x2, y], [x2, y - depth * 0.55], [x2 - w * 0.08, y - depth], [x2 - w * 0.22, y - depth * 1.55], [x2 - w * 0.38, y - depth * 2.0],
    [x1 + w * 0.6, y - depth * 2.6], [x1 + w * 0.42, y - depth * 2.1], [x1 + w * 0.24, y - depth * 1.7], [x1 + w * 0.08, y - depth], [x1, y - depth * 0.55]];
  if (id === 'shaft') pts.splice(2, 9, [x2, y - depth], [x2 - 0.5, y - depth], [x2 - 0.9, y - depth * 1.6], [x1 + 0.9, y - depth * 1.6], [x1 + 0.5, y - depth], [x1, y - depth]);
  const shape = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: Z_DEPTH * 2, bevelEnabled: false, steps: 1 });
  geo.translate(0, 0, -Z_DEPTH);
  return colorTris(geo, (cx, cy, cz, ny) => {
    if (ny > 0.7) return T.top;
    const d = y - cy;
    if (d < 0.32) return id === 'shaft' ? (Math.floor((cx + 20) / 0.6) % 2 ? 0xffd23d : 0x1b1b22) : T.topB;
    if (d < depth * 0.95) return Math.floor(d / 0.4) % 2 ? T.side : T.sideB;
    return Math.floor((cx + cy * 1.7 + 40) / 0.9) % 2 ? T.under : T.underB;
  });
}

function boxGeo(w, h, d, x, y, z) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; }

function platformMesh(p, T, id, mat) {
  const w = p.x2 - p.x1, cx = (p.x1 + p.x2) / 2;
  let geo;
  if (id === 'mound') { // a leaf
    const g = new THREE.CylinderGeometry(1, 1, 0.16, 9); g.scale(w / 2 + 0.15, 1, 0.9); g.translate(0, p.y - 0.08, 0);
    geo = colorTris(g, (x, y, z, ny) => (ny > 0.5 ? (Math.abs(z) < 0.08 ? 0x8ee04a : T.plank) : T.plankB));
  } else {
    const g = boxGeo(w, 0.2, Z_DEPTH * 1.2, 0, p.y - 0.1, 0);
    geo = colorTris(g, (x, y, z, ny, i) => (ny > 0.5 ? (Math.floor((x + 10) / 0.5) % 2 ? T.plank : T.plankB) : T.plankB));
  }
  const m = new THREE.Mesh(geo, mat); m.position.x = id === 'mound' ? cx : cx; if (id !== 'mound') m.geometry.translate(0, 0, 0);
  return m;
}

function skyDome(T) {
  const g = new THREE.SphereGeometry(120, 12, 8);
  const c = new THREE.Color(), a = new THREE.Color(T.skyTop), b = new THREE.Color(T.skyBot);
  const pos = g.getAttribute('position'), col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { const t = Math.max(0, Math.min(1, (pos.getY(i) / 120) * 1.6 + 0.35)); c.copy(b).lerp(a, t); col.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
}

function rand(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

function backdrop(id, T, mat) {
  const parts = [], r = rand(id.length * 977 + 13), glow = [];
  const grp = new THREE.Group();
  if (id === 'hayloft') {
    // rolling fields, a red barn, trees, a silo
    const field = colorTris(new THREE.CylinderGeometry(60, 60, 1, 18, 1), (x, y, z, ny) => (ny > 0.5 ? (Math.floor((x + z + 200) / 7) % 2 ? T.ground : T.groundB) : T.groundB));
    field.translate(0, -9, -30); parts.push([field, null]);
    for (let i = 0; i < 9; i++) { const h = new THREE.ConeGeometry(9 + r() * 8, 5 + r() * 6, 6); h.translate(-60 + i * 15 + r() * 4, -8 + 1.5, -62 - r() * 8); parts.push([colorTris(h, (x, y, z, ny) => (ny > 0.6 ? 0x7ad84a : 0x55b83a)), null]); }
    const barn = [];
    const BX = -16, BZ = -52;
    barn.push([boxGeo(12, 8, 8, BX, -5, BZ), 0xc4382a]);
    const roof = new THREE.CylinderGeometry(7.2, 7.2, 8.4, 3, 1); roof.rotateX(-Math.PI / 2); roof.scale(1.0, 0.5, 1); roof.translate(BX, 0.6, BZ); barn.push([roof, 0x7a1f18]);
    barn.push([boxGeo(4.4, 5, 0.2, BX, -6.4, BZ + 4.05), 0xf6efe0]);
    barn.push([boxGeo(3.8, 4.4, 0.22, BX, -6.4, BZ + 4.1), 0x9c2a1e]);
    barn.push([boxGeo(0.3, 5.6, 0.25, BX, -6.4, BZ + 4.25), 0xf6efe0]);
    const silo = new THREE.CylinderGeometry(2.2, 2.2, 14, 8); silo.translate(BX + 10.5, -2, BZ - 1); barn.push([silo, 0xd8d2c4]);
    const cap = new THREE.ConeGeometry(2.4, 2.2, 8); cap.translate(BX + 10.5, 6.1, BZ - 1); barn.push([cap, 0x8b97a6]);
    for (const b of barn) parts.push(b);
    for (let i = 0; i < 14; i++) stampMesh(parts, r() > 0.5 ? 'tree_oak' : 'tree_pine', { x: -44 + r() * 88, y: -8.6, z: -26 - r() * 22, scale: 3.5 + r() * 3 });
    for (let i = 0; i < 6; i++) { const b = boxGeo(1.4, 1, 1, 0, 0, 0); b.translate(-18 + i * 7 + r(), -7.9, -16 - r() * 6); parts.push([colorTris(b, (x, y, z, ny) => (ny > 0.5 ? 0xf4c542 : 0xd9a52a)), null]); }
  } else if (id === 'shaft') {
    // a cavern: jagged walls, a glowing acid lake, crystals, an old headframe
    for (let i = 0; i < 26; i++) { const g = new THREE.DodecahedronGeometry(3 + r() * 5, 0); const a = (i / 26) * Math.PI - Math.PI; g.translate(Math.cos(a) * 34, -6 + r() * 20, -18 + Math.sin(a) * 14 - r() * 6); parts.push([colorTris(g, (x, y, z, ny) => (ny > 0.3 ? 0x3d2a5a : r() > 0.5 ? 0x2a1c40 : 0x231733)), null]); }
    for (let i = 0; i < 8; i++) { const g = new THREE.ConeGeometry(1.2 + r(), 5 + r() * 5, 5); g.rotateX(Math.PI); g.translate(-28 + i * 8 + r() * 3, 14 - r() * 2, -16 - r() * 8); parts.push([colorTris(g, () => 0x2a1c40), null]); }
    stampMesh(parts, 'bldg_headframe', { x: -14, y: -9, z: -22, scale: 11 });
    for (let i = 0; i < 12; i++) { const cg = []; stampMesh(cg, r() > 0.5 ? 'prop_crystal' : 'prop_crystal_col', { x: -30 + r() * 60, y: -8.8 + r() * 1.5, z: -10 - r() * 14, scale: 2 + r() * 3, ry: r() * 6, mapColor: () => (r() > 0.5 ? 0xff3df0 : 0x38e8ff) }); glow.push(...cg); }
  } else {
    // Colonia: the mound sits in a lake, other mounds and trees on the far shore
    for (let i = 0; i < 7; i++) { const h = new THREE.CylinderGeometry(4 + r() * 4, 6 + r() * 5, 2, 6); h.translate(-48 + i * 16 + r() * 4, -6.2, -44 - r() * 8); parts.push([colorTris(h, (x, y, z, ny) => (ny > 0.5 ? 0x7ad618 : 0x6f4b28)), null]); }
    for (let i = 0; i < 16; i++) stampMesh(parts, ['tree_oak', 'tree_pine', 'tree_cone', 'prop_mushroom_clust'][i % 4], { x: -48 + r() * 96, y: -5.2, z: -40 - r() * 12, scale: 2.6 + r() * 3 });
    stampMesh(parts, 'mound_termite', { x: 14, y: -5.2, z: -46, scale: 9 });
    stampMesh(parts, 'mound_beehive', { x: -18, y: -5.2, z: -48, scale: 7 });
    stampMesh(parts, 'bldg_mill', { x: 34, y: -5.2, z: -52, scale: 8 });
  }
  // clouds for the outdoor stages
  const clouds = [];
  if (id !== 'shaft') for (let i = 0; i < 8; i++) { const cx = -70 + i * 20 + r() * 8, cy = 14 + r() * 10, cz = -70 - r() * 10; for (let k = 0; k < 4; k++) { const g = new THREE.IcosahedronGeometry(2.6 + r() * 2.2, 0); g.scale(1.3, 0.62, 0.8); g.translate(cx + k * 3.2, cy + (k % 2) * 1.2, cz); clouds.push([g, k % 2 ? 0xffffff : 0xeef8ff]); } }
  if (clouds.length) grp.add(new THREE.Mesh(paint(clouds), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
  const mapped = parts.map(([g, c]) => (c == null ? [g, 0xffffff] : [g, c]));
  // geometries that already carry colours (colorTris) keep them; paint() would overwrite, so merge those separately
  const pre = parts.filter(([, c]) => c == null).map(([g]) => g), flat = mapped.filter((_, i) => parts[i][1] != null);
  if (flat.length) grp.add(new THREE.Mesh(paint(flat), mat));
  for (const g of pre) grp.add(new THREE.Mesh(g, mat));
  if (glow.length) grp.add(new THREE.Mesh(paint(glow), new THREE.MeshBasicMaterial({ vertexColors: true })));
  return grp;
}

function lake(id, T) {
  if (id === 'hayloft') return null;
  const g = new THREE.PlaneGeometry(140, 90, 28, 16); g.rotateX(-Math.PI / 2);
  const mat = id === 'shaft' ? new THREE.MeshBasicMaterial({ color: 0x7dff3a }) : new THREE.MeshLambertMaterial({ color: T.ground, flatShading: true });
  const m = new THREE.Mesh(g, mat); m.position.set(0, id === 'shaft' ? -9.4 : -5.6, -20);
  m.userData.wave = true; m.userData.base = g.getAttribute('position').array.slice();
  return m;
}

// ---------------------------------------------------------------- fx
const SHARD = new THREE.TetrahedronGeometry(0.2, 0);
const PUFF = new THREE.IcosahedronGeometry(0.14, 0);
const RING = new THREE.RingGeometry(0.55, 0.72, 12);

export class ThrowdownScene {
  constructor(canvas, world, { fighters = [], shiftX = 0 } = {}) {
    this.canvas = canvas; this.world = world; this.shiftX = shiftX;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    const id = world.stage.id, T = THEMES[id] || THEMES.hayloft;
    this.T = T; this.id = id;
    this.scene.fog = new THREE.Fog(T.fog, id === 'shaft' ? 40 : 60, id === 'shaft' ? 110 : 190);
    this.scene.add(new THREE.HemisphereLight(id === 'shaft' ? 0xd6b8ff : 0xffffff, id === 'shaft' ? 0x2a6b1a : 0x8a6a4a, id === 'shaft' ? 1.25 : 1.55));
    const sun = new THREE.DirectionalLight(id === 'shaft' ? 0xb8ff9a : 0xfff0d0, id === 'shaft' ? 1.4 : 2.2); sun.position.set(-6, 12, 9); this.scene.add(sun);
    if (id === 'shaft') { const up = new THREE.DirectionalLight(0x7dff3a, 1.1); up.position.set(0, -10, 4); this.scene.add(up); }
    this.camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 300);
    this.cam = { x: 0, y: 1, d: 30 };
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.scene.add(skyDome(T));
    this.scene.add(backdrop(id, T, this.mat));
    this.lake = lake(id, T); if (this.lake) this.scene.add(this.lake);
    for (const so of world.stage.solids) this.scene.add(new THREE.Mesh(islandGeometry(so, T, id), this.mat));
    this.plats = world.stage.platforms.map((p) => { const m = platformMesh(p, T, id, this.mat); if (id !== 'mound') m.position.x = 0; this.scene.add(m); return { p, m }; });
    if (id !== 'mound') for (const pl of this.plats) { pl.m.position.x = 0; pl.m.geometry.translate((pl.p.x1 + pl.p.x2) / 2, 0, 0); pl.m.geometry.computeBoundingSphere(); }
    if (id === 'shaft') this.addLanterns(world.stage.solids[0]);
    // respawn halo
    this.halo = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.55, 0.14, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
    this.halo.visible = false; this.scene.add(this.halo);
    // fighters
    this.F = world.fighters.map((f, i) => {
      const g = buildFighter(f.spec.sp, { team: f.team, variety: fighters[i]?.variety || null });
      const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 10), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2; this.scene.add(shadow);
      const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 1), new THREE.MeshBasicMaterial({ color: TEAM_HEX[f.team % 4], transparent: true, opacity: 0.38, depthWrite: false }));
      shield.visible = false; this.scene.add(shield);
      this.scene.add(g);
      return { g, shadow, shield, yaw: f.face * (Math.PI / 2), spin: 0, flash: 0, squash: 0, trailT: 0 };
    });
    this.projM = new Map();
    this.fx = [];
    this.shake = 0; this.punch = 0;
    this.v = new THREE.Vector3();
  }

  addLanterns(so) {
    const m = new THREE.MeshBasicMaterial({ color: 0xffe27a });
    for (let x = so.x1 + 0.8; x < so.x2; x += 2.4) {
      const l = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), m); l.position.set(x, -0.55, Z_DEPTH + 0.05); this.scene.add(l);
    }
  }

  setSize(w, h) {
    // low internal resolution: about 300-480 lines tall whatever the screen, scaled up by the browser
    const lines = Math.max(300, Math.min(480, h));
    this.renderer.setPixelRatio(lines / h);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.w = w; this.h = h;
  }

  spawnFx(kind, x, y, color = 0xffffff, n = 6, big = 1) {
    if (kind === 'star') { // a flat 8-point burst that faces the camera
      const pts = []; for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, rr = k % 2 ? 0.22 : 0.62; pts.push(new THREE.Vector2(Math.cos(a) * rr, Math.sin(a) * rr)); }
      const m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts)), new THREE.MeshBasicMaterial({ color: 0xfff6c8, transparent: true, depthWrite: false, depthTest: false }));
      m.position.set(x, y, 0.8); m.scale.setScalar(0.8 * big); m.rotation.z = Math.random(); m.renderOrder = 5; this.scene.add(m);
      this.fx.push({ m, life: 9, max: 9, grow: 0.05, star: true });
      return;
    }
    if (kind === 'ring') {
      const m = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }));
      m.position.set(x, y, 0.6); m.scale.setScalar(0.4 * big); this.scene.add(m);
      this.fx.push({ m, life: 14, max: 14, grow: 0.09 * big });
      return;
    }
    for (let i = 0; i < n; i++) {
      const geo = kind === 'puff' ? PUFF : SHARD;
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, depthWrite: false }));
      m.position.set(x, y, 0.5); m.scale.setScalar(Math.sqrt(big) * (kind === 'puff' ? 1 : 0.6 + Math.random() * 0.6)); this.scene.add(m);
      const a = Math.random() * Math.PI * 2, s = (kind === 'puff' ? 0.01 : 0.08 + Math.random() * 0.1) * big;
      this.fx.push({ m, life: kind === 'puff' ? 26 : 18, max: kind === 'puff' ? 26 : 18, vx: Math.cos(a) * s, vy: Math.sin(a) * s, spin: kind === 'puff' ? 0.02 : 0.3, puff: kind === 'puff' });
    }
  }

  /** React to what the engine said happened this frame. */
  onEvents(events) {
    const W = this.world;
    for (const e of events) {
      const f = W.fighters[e.i], V = this.F[e.i];
      if (e.k === 'hit') {
        const big = e.launch ? 1.8 : 1;
        this.spawnFx('shard', e.x, e.y, e.launch ? 0xffe14a : 0xffffff, e.launch ? 14 : 7, big);
        if (e.launch) this.spawnFx('shard', e.x, e.y, 0xff5b3a, 8, big * 0.8);
        this.spawnFx('star', e.x, e.y, 0xffffff, 1, big);
        this.spawnFx('ring', e.x, e.y, e.launch ? 0xff5b3a : 0xffffff, 1, big);
        if (V) V.flash = 6;
        this.shake = Math.max(this.shake, Math.min(0.5, 0.06 + e.kb * 0.45));
        if (e.launch) this.punch = 1;
      } else if (e.k === 'shieldhit') { this.spawnFx('ring', e.x, e.y, 0x9ad7ff, 1, 0.8); }
      else if (e.k === 'shieldbreak') { this.spawnFx('shard', f.x, f.y + 0.5, 0x9ad7ff, 14, 1.6); this.shake = 0.4; }
      else if (e.k === 'ko') {
        const B = W.stage.blast, x = Math.max(B.left + 0.5, Math.min(B.right - 0.5, e.x)), y = Math.max(B.bottom + 0.5, Math.min(B.top - 0.5, e.y));
        const hex = new THREE.Color(TEAM_HEX[f.team % 4]).getHex();
        this.spawnFx('ring', x, y, hex, 1, 6);
        this.spawnFx('shard', x, y, hex, 22, 3);
        this.spawnFx('shard', x, y, 0xffffff, 12, 2.4);
        this.koBeam(x, y, hex);
        this.shake = 0.9;
      } else if (e.k === 'jump' && V) { V.squash = -0.25; if (e.double) this.spawnFx('ring', f.x, f.y, 0xffffff, 1, 0.7); else this.spawnFx('puff', f.x, f.y + 0.05, 0xfff8ea, 3, 0.8); }
      else if (e.k === 'land' && V) { V.squash = 0.3; if (e.hard) this.spawnFx('puff', f.x, f.y + 0.05, 0xf5efe0, 4, 1); }
      else if (e.k === 'quake') { this.spawnFx('puff', f.x - 0.6, f.y, 0xf5efe0, 4, 1.3); this.spawnFx('puff', f.x + 0.6, f.y, 0xf5efe0, 4, 1.3); this.shake = 0.25; }
      else if (e.k === 'respawn' && V) { V.flash = 0; }
    }
  }

  koBeam(x, y, hex) {
    const W = this.world.stage.blast;
    const cx = (W.left + W.right) / 2, cy = (W.top + W.bottom) / 2;
    const g = new THREE.ConeGeometry(1.4, 16, 6, 1, true); g.translate(0, -8, 0);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }));
    m.position.set(x, y, 0);
    m.rotation.z = Math.atan2(cy - y, cx - x) - Math.PI / 2 + Math.PI;
    this.scene.add(m);
    this.fx.push({ m, life: 36, max: 36, beam: true });
  }

  /** Where a world point lands on screen, in CSS pixels (for name tags, off-screen bubbles). */
  toScreen(x, y) {
    this.v.set(x, y, 0).project(this.camera);
    return { x: (this.v.x * 0.5 + 0.5) * this.w, y: (-this.v.y * 0.5 + 0.5) * this.h, behind: this.v.z > 1 };
  }

  frame(dt = 1) {
    const W = this.world, S = W.stage;
    // camera: fit everyone still in, a little looser while someone's flying
    const live = W.fighters.filter((f) => !f.out && f.state !== 'dead');
    let x0 = S.solids[0].x1, x1 = S.solids[0].x2, y0 = 0, y1 = 2.5;
    if (live.length) { x0 = Math.min(...live.map((f) => f.x)); x1 = Math.max(...live.map((f) => f.x)); y0 = Math.min(...live.map((f) => f.y)); y1 = Math.max(...live.map((f) => f.y + 1)); }
    const B = S.blast;
    x0 = Math.max(B.left + 1.5, x0 - 3.2); x1 = Math.min(B.right - 1.5, x1 + 3.2); y0 = Math.max(B.bottom + 1.5, Math.min(y0 - 1.4, -2.2)); y1 = Math.min(B.top - 1, Math.max(y1 + 2, 4.2));
    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const halfW = Math.max(7.4, (x1 - x0) / 2), halfH = Math.max(3.6, (y1 - y0) / 2);
    const d = Math.min(52, Math.max(halfW / (tan * this.camera.aspect), halfH / tan) * 1.04);
    const k = 0.075 * dt;
    this.cam.x += ((x0 + x1) / 2 - halfW * this.shiftX - this.cam.x) * k;
    this.cam.y += ((y0 + y1) / 2 - this.cam.y) * k;
    this.cam.d += (d * (1 - this.punch * 0.06) - this.cam.d) * k;
    this.punch = Math.max(0, this.punch - 0.06 * dt);
    const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
    this.shake = Math.max(0, this.shake * 0.86 - 0.004);
    this.camera.position.set(this.cam.x + sx, this.cam.y + this.cam.d * 0.2 + sy, this.cam.d);
    this.camera.lookAt(this.cam.x + sx * 0.5, this.cam.y, 0);

    // moving platforms
    for (const pl of this.plats) { if (pl.p.swing) { const q = platformAt(pl.p, W.frame); pl.m.position.x = (q.x1 + q.x2) / 2; pl.m.rotation.z = Math.sin(W.frame / 40) * 0.03; } }
    // the lake breathes
    if (this.lake) {
      const pos = this.lake.geometry.getAttribute('position'), base = this.lake.userData.base, t = W.frame / 30;
      for (let i = 0; i < pos.count; i++) pos.setY(i, base[i * 3 + 1] + Math.sin(base[i * 3] * 0.35 + t) * 0.18 + Math.cos(base[i * 3 + 2] * 0.4 + t * 0.7) * 0.14);
      pos.needsUpdate = true; this.lake.geometry.computeVertexNormals();
    }
    // respawn halo under whoever is waiting
    const waiting = W.fighters.find((f) => f.state === 'respawn');
    this.halo.visible = !!waiting;
    if (waiting) { this.halo.position.set(waiting.x, waiting.y - 0.07, 0); this.halo.material.color.set(TEAM_HEX[waiting.team % 4]); this.halo.rotation.y += 0.04; }

    W.fighters.forEach((f, i) => this.pose(f, this.F[i], dt));
    this.projectiles();
    this.stepFx(dt);
    this.renderer.render(this.scene, this.camera);
  }

  pose(f, V, dt) {
    const { g, shadow, shield } = V, P = g.userData.pivot, M = g.userData.mat;
    const hide = f.out || f.state === 'dead';
    g.visible = !hide; shadow.visible = !hide; shield.visible = false;
    if (hide) return;
    g.position.set(f.x, f.y, 0);
    const targetYaw = f.face * (Math.PI / 2) - f.face * 0.32;
    V.yaw += (targetYaw - V.yaw) * Math.min(1, 0.35 * dt);
    let rx = 0, rz = 0, ox = 0, oy = 0, sxz = 1, sy = 1, yawAdd = 0;
    const t = f.t, mv = f.move, m = mv && MOVES[mv.id];
    const prog = m ? Math.min(1, Math.max(0, (mv.t - m.st) / Math.max(1, m.act))) : 0;
    const activeish = m ? (mv.t >= m.st - 1 && mv.t < m.st + m.act + 4) : false;
    switch (f.state) {
      case 'idle': sy = 1 + Math.sin(f.t * 0.12) * 0.025; break;
      case 'run': oy = Math.abs(Math.sin(f.t * 0.45)) * 0.09; rz = -0.12; break;
      case 'air': rz = Math.max(-0.5, Math.min(0.5, f.vy * 2.2)); break;
      case 'jumpsquat': sy = 0.78; sxz = 1.14; break;
      case 'land': sy = 0.85; sxz = 1.08; break;
      case 'shield': case 'shieldstun':
        shield.visible = true; shield.position.set(f.x, f.y + 0.42, 0); shield.scale.setScalar(0.35 + 0.75 * (f.shield / 50)); sy = 0.9; break;
      case 'roll': yawAdd = (t / 22) * Math.PI * 2; oy = 0.05; break;
      case 'spotdodge': ox = Math.sin(t * 0.6) * 0.04; sy = 0.8; break;
      case 'airdodge': yawAdd = Math.sin((t / 26) * Math.PI) * 0.6; break;
      case 'hitstun': { const speed = Math.hypot(f.kvx, f.kvy); V.spin += speed * 1.4 * dt; rz = speed > 0.25 ? V.spin : -0.35; break; }
      case 'helpless': rz = Math.sin(f.t * 0.3) * 0.3; break;
      case 'shieldbreak': rz = Math.sin(f.t * 0.5) * 0.4; oy = Math.abs(Math.sin(f.t * 0.2)) * 0.1; break;
      case 'ledge': rz = 1.2; oy = -0.1; break;
      case 'respawn': oy = Math.sin(f.t * 0.1) * 0.04; break;
      case 'attack': {
        const id = mv.id;
        if (m.smash && mv.t === m.st - 1 && mv.charge > 0) { ox = -0.12 + Math.sin(mv.charge * 2) * 0.03; V.flash = Math.max(V.flash, mv.charge % 8 < 4 ? 3 : 0); }
        if (['jab', 'ftilt', 'dash', 'fsmash', 'sspec', 'getup', 'nspec'].includes(id)) { ox = activeish ? 0.32 * Math.sin(Math.min(1, prog + 0.3) * Math.PI) : ox; rz = id === 'fsmash' && activeish ? -0.35 : rz; }
        if (id === 'dtilt') { rz = -0.4; ox = activeish ? 0.25 : 0; }
        if (['utilt', 'usmash', 'uair', 'uspec'].includes(id)) rz = activeish ? 1.15 : 0.4;
        if (id === 'uspec') { V.spin += 0.5 * dt; yawAdd = V.spin; }
        if (id === 'nair') rx = activeish ? prog * Math.PI * 2 : 0;
        if (id === 'fair') rz = activeish ? -prog * Math.PI * 2 : 0;
        if (id === 'bair') { ox = activeish ? -0.3 : 0; rz = activeish ? 0.5 : 0; }
        if (id === 'dair' || id === 'dspec') rz = activeish || id === 'dspec' ? -1.25 : -0.4;
        if (id === 'dsmash' || id === 'quake') yawAdd = activeish ? prog * Math.PI * 2 : 0;
        break;
      }
      default: break;
    }
    V.squash *= 0.8;
    g.userData.collar.visible = f.grounded && f.state !== 'respawn';
    g.rotation.set(0, V.yaw + yawAdd, 0);
    // forward is the bug's +Z after the yaw; pitch (rz in world) becomes a rotation about the bug's own X
    P.rotation.set(-rz * 1, 0, rx);
    P.position.x = 0; P.position.z = ox;
    P.position.y = (g.userData.h / 2) + oy;
    const sq = V.squash;
    g.scale.set(sxz * (1 + sq * 0.4), sy * (1 - sq), sxz * (1 + sq * 0.4));
    // flashes: hit (white), invulnerable (blink), charge
    V.flash = Math.max(0, V.flash - dt);
    const inv = f.invuln > 0 && f.state !== 'ledge' && (f.t % 8) < 4;
    M.emissive.setHex(V.flash > 0 ? 0xffffff : inv ? 0x555555 : f.state === 'helpless' ? 0x000000 : 0x000000);
    M.emissiveIntensity = V.flash > 0 ? 0.85 : 0.6;
    if (f.state === 'helpless') M.color.setHex(0x9a9a9a); else M.color.setHex(0xffffff);
    // shadow on whatever is below
    const gy = this.groundBelow(f);
    shadow.visible = gy != null;
    if (gy != null) { const hgt = f.y - gy; shadow.position.set(f.x, gy + 0.02, 0); const s = Math.max(0.25, 1 - hgt * 0.12); shadow.scale.setScalar(s); shadow.material.opacity = 0.34 * s; }
    // launch trail
    const sp = Math.hypot(f.kvx, f.kvy);
    if (f.state === 'hitstun' && sp > 0.22) { V.trailT -= dt; if (V.trailT <= 0) { V.trailT = 2; this.spawnFx('puff', f.x, f.y + 0.4, sp > 0.5 ? 0xffe9b0 : 0xe8e2d8, 1, 1 + sp); } }
  }

  groundBelow(f) {
    let best = null;
    for (const so of this.world.stage.solids) if (f.x > so.x1 && f.x < so.x2 && so.y <= f.y + 0.01) best = Math.max(best ?? -1e9, so.y);
    for (const p of this.world.stage.platforms) { const q = platformAt(p, this.world.frame); if (f.x > q.x1 && f.x < q.x2 && q.y <= f.y + 0.01) best = Math.max(best ?? -1e9, q.y); }
    return best;
  }

  projectiles() {
    const seen = new Set();
    const COL = { acid: 0x9dff4a, boil: 0xffa23a, fog: 0xdff3ff, spark: 0x5af0ff, glow: 0xd8f060, dust: 0xf2e3c0, shriek: 0xfde047, bubble: 0x8fe3ff, spit: 0xb8f060 };
    for (const p of this.world.projectiles) {
      seen.add(p.id);
      let m = this.projM.get(p.id);
      if (!m) { m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: COL[p.kind] || 0xb8f060 })); this.scene.add(m); this.projM.set(p.id, m); }
      m.position.set(p.x, p.y, 0.2); m.rotation.x += 0.3; m.rotation.y += 0.2;
      if (this.world.frame % 3 === 0) this.spawnFx('puff', p.x, p.y, COL[p.kind] || 0xb8f060, 1, 0.5);
    }
    for (const [id, m] of this.projM) if (!seen.has(id)) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); this.projM.delete(id); this.spawnFx('shard', m.position.x, m.position.y, m.material.color.getHex(), 4, 0.7); }
  }

  stepFx(dt) {
    for (const p of this.fx) {
      p.life -= dt;
      const a = Math.max(0, p.life / p.max);
      if (p.grow) { const sc = p.m.scale.x + p.grow * dt; p.m.scale.setScalar(sc); p.m.quaternion.copy(this.camera.quaternion); }
      if (p.vx != null) { p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; p.m.rotation.x += p.spin; p.m.rotation.z += p.spin; }
      if (p.puff) p.m.scale.multiplyScalar(1 + 0.03 * dt);
      if (p.beam) p.m.scale.set(1 + (1 - a) * 1.5, 1, 1 + (1 - a) * 1.5);
      p.m.material.opacity = p.puff ? a * 0.5 : a;
    }
    const dead = this.fx.filter((p) => p.life <= 0);
    for (const p of dead) { this.scene.remove(p.m); p.m.material.dispose(); if (p.beam || p.star) p.m.geometry.dispose(); }
    if (dead.length) this.fx = this.fx.filter((p) => p.life > 0);
  }

  dispose() {
    this.scene.traverse((o) => { if (o.isMesh) { if (!o.geometry.userData?.shared) o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); } });
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
  }
}
