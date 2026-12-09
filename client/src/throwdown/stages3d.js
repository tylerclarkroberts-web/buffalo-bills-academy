// Thorax Throwdown stage art: textured low-poly islands (triplanar, baked occlusion), shader skies, parallax layers,
// and the ambient life of each stage (grass, motes, glints, water, drifting rocks). Visual only: it reads stage data
// from the engine and never changes it.
import * as THREE from 'three';
import { stampMesh, paint } from '../colonia/meshes3d.js';
import { texture, sprite, triMaterial } from './gfx.js';

export const Z_DEPTH = 1.25; // stage half-depth toward/away from the camera

export const THEMES = {
  starhive: { sky: 'galaxy', fog: 0x1a0f33, fogNear: 70, fogFar: 230, hemi: [0x9fb4ff, 0x3a1850, 0.9], key: [0xffe6cc, 2.6], rim: [0x9a7bff, 2.4], exposure: 1.0, motes: 0x9fd8ff },
  hayloft: { sky: [0x2f8fff, 0x8fd3ff, 0xfff1d2], sun: [0.45, 0.55, -1], fog: 0xcfe9f7, fogNear: 55, fogFar: 200, hemi: [0xdff2ff, 0x8a6a4a, 1.15], key: [0xffe2b0, 3.0], rim: [0xbfe4ff, 1.8], exposure: 1.0, motes: 0xffe7a0 },
  shaft: { sky: [0x0b0618, 0x1e0b3a, 0x3c1466], fog: 0x1c0d30, fogNear: 30, fogFar: 115, hemi: [0xb9a2e8, 0x2a1c40, 0.9], key: [0xfff0d8, 2.4], rim: [0xc9a0ff, 1.3], exposure: 1.05, motes: 0x9dff6a },
  mound: { sky: [0x3a9cff, 0x9fe0ff, 0xf6fbe6], sun: [-0.5, 0.5, -1], fog: 0xd2efff, fogNear: 55, fogFar: 190, hemi: [0xe8f7ff, 0x6f4b28, 1.15], key: [0xfff0c8, 2.9], rim: [0xc8f0ff, 1.8], exposure: 1.0, motes: 0xfff6c0 },
};

function rand(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
const C = new THREE.Color();

/** Per-triangle vertex colours from the triangle's centre and facing. */
export function colorTris(geo, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3, cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const ny = (nor.getY(i) + nor.getY(i + 1) + nor.getY(i + 2)) / 3;
    const v = fn(cx, cy, cz, ny, i / 3);
    if (v instanceof THREE.Color) C.copy(v); else C.set(v);
    for (let k = 0; k < 3; k++) { col[(i + k) * 3] = C.r; col[(i + k) * 3 + 1] = C.g; col[(i + k) * 3 + 2] = C.b; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
/** Per-vertex colours (smooth gradients, baked occlusion). */
function colorVerts(geo, fn) {
  const pos = geo.getAttribute('position'), col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { const v = fn(pos.getX(i), pos.getY(i), pos.getZ(i), i); if (v instanceof THREE.Color) C.copy(v); else C.set(v); col.set([C.r, C.g, C.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
const grey = (v) => new THREE.Color(v, v, v);
function boxGeo(w, h, d, x, y, z) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; }

// ---------------------------------------------------------------- skies
const NOISE = `
float th(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float tn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(th(i), th(i + vec2(1, 0)), f.x), mix(th(i + vec2(0, 1)), th(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < OCT; i++) { s += a * tn(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }`;

function skyMesh(T, octaves) {
  const u = { uTime: { value: 0 } };
  let frag;
  if (T.sky === 'galaxy') {
    frag = `
      uniform float uTime; varying vec3 vDir;
      ${NOISE}
      void main(){
        vec3 d = normalize(vDir);
        vec3 Cn = normalize(vec3(-0.38, 0.3, -1.0));
        vec3 U = normalize(cross(Cn, vec3(0.0, 1.0, 0.0))); vec3 V = cross(U, Cn);
        float fw = dot(d, Cn);
        vec2 q = vec2(dot(d, U), dot(d, V)) / max(fw, 0.08);
        float tilt = 0.5; q = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * q; q.y *= 1.9;
        float r = length(q) * 1.15, a = atan(q.y, q.x);
        float spin = a + log(r + 0.04) * 2.4 - uTime * 0.012;
        float arms = pow(0.5 + 0.5 * cos(2.0 * spin), 2.6);
        float n = fbm(q * 2.4 + vec2(cos(spin), sin(spin)) * 0.35);
        float disk = exp(-r * 1.25) * smoothstep(0.0, 0.25, fw);
        float gal = (arms * 0.9 + 0.18) * disk * (0.45 + 0.9 * n);
        float core = exp(-r * 6.5) * smoothstep(0.0, 0.25, fw);
        vec2 e = vec2(atan(d.x, -d.z) * 1.2, d.y * 2.0);
        float neb = fbm(e * 1.5 + vec2(uTime * 0.0016, 0.0));
        float neb2 = fbm(e * 3.0 - 4.0 + vec2(0.0, uTime * 0.0012));
        float dust = fbm(e * 5.0 + 11.0);
        vec3 col = mix(vec3(0.012, 0.012, 0.045), vec3(0.05, 0.025, 0.12), smoothstep(-0.5, 0.7, d.y));
        float nb = smoothstep(0.38, 0.95, neb);
        col += nb * mix(vec3(0.32, 0.08, 0.55), vec3(0.95, 0.22, 0.6), smoothstep(0.3, 0.8, neb2)) * 0.75;
        col += smoothstep(0.45, 0.9, neb2) * vec3(0.08, 0.28, 0.75) * 0.7;
        col *= 1.0 - smoothstep(0.55, 0.8, dust) * 0.55;
        col += gal * mix(vec3(0.3, 0.55, 1.25), vec3(1.15, 0.45, 1.0), smoothstep(0.1, 1.3, r)) * 1.35;
        col += core * vec3(1.6, 1.4, 1.5);
        vec2 sc = e * vec2(150.0, 110.0); vec2 id = floor(sc); float hs = th(id);
        if (hs > 0.982) { vec2 f = fract(sc) - 0.5; float tw = 0.55 + 0.45 * sin(uTime * (0.03 + hs * 0.05) + hs * 90.0); col += vec3(0.95, 0.92, 1.0) * smoothstep(0.22, 0.0, length(f)) * tw * (1.0 + step(0.996, hs) * 1.5); }
        gl_FragColor = vec4(col, 1.0);
      }`;
  } else {
    const [top, mid, bot] = T.sky.map((h) => new THREE.Color(h));
    Object.assign(u, { uTop: { value: top }, uMid: { value: mid }, uBot: { value: bot }, uSun: { value: new THREE.Vector3(...(T.sun || [0, 0.4, -1])).normalize() }, uHasSun: { value: T.sun ? 1 : 0 } });
    frag = `
      uniform float uTime, uHasSun; uniform vec3 uTop, uMid, uBot, uSun; varying vec3 vDir;
      ${NOISE}
      void main(){
        vec3 d = normalize(vDir);
        float y = d.y;
        vec3 col = y > 0.12 ? mix(uMid, uTop, smoothstep(0.12, 0.75, y)) : mix(uBot, uMid, smoothstep(-0.15, 0.12, y));
        float s = max(0.0, dot(d, uSun));
        col += uHasSun * (vec3(1.0, 0.9, 0.7) * pow(s, 60.0) * 1.6 + vec3(1.0, 0.85, 0.6) * pow(s, 6.0) * 0.22);
        vec2 e = vec2(atan(d.x, -d.z) * 3.0, y * 9.0);
        col = mix(col, vec3(1.0), uHasSun * smoothstep(0.55, 0.85, fbm(e + vec2(uTime * 0.0006, 0.0))) * smoothstep(0.05, 0.3, y) * 0.35);
        gl_FragColor = vec4(col, 1.0);
      }`;
  }
  const mat = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    defines: { OCT: octaves },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: frag,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), mat);
  m.renderOrder = -10; m.frustumCulled = false;
  return m;
}

// ---------------------------------------------------------------- ambient particles (dust motes, pollen, spores, star dust)
function motes(count, box, color, size = 0.12) {
  const r = rand(count * 31 + 7), pos = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) { pos.set([box[0] + r() * (box[1] - box[0]), box[2] + r() * (box[3] - box[2]), box[4] + r() * (box[5] - box[4])], i * 3); seed[i] = r() * 100; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color).multiplyScalar(1.6) }, uSize: { value: size }, uScale: { value: 400 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime, uSize, uScale; attribute float seed; varying float vA;
      void main(){ vec3 p = position; float t = uTime * 0.01;
        p.x += sin(t * 0.7 + seed) * 0.8; p.y += sin(t * 0.9 + seed * 1.7) * 0.6; p.z += cos(t * 0.5 + seed) * 0.5;
        vA = 0.45 + 0.55 * sin(t * 2.0 + seed * 3.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uSize * uScale / -mv.z; }`,
    fragmentShader: `uniform vec3 uColor; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(uColor * vA * smoothstep(0.5, 0.0, d), 1.0); }`,
  });
  const p = new THREE.Points(g, mat); p.frustumCulled = false; p.userData.tick = true;
  return p;
}

// ---------------------------------------------------------------- grass / straw blades swaying in the wind
function blades(spots, { color = [0x2f7d14, 0x9be05a], h = 0.24, w = 0.05 } = {}) {
  const geo = new THREE.BufferGeometry();
  const P = [-w / 2, 0, 0, w / 2, 0, 0, w * 0.3, h * 0.55, 0, -w / 2, 0, 0, w * 0.3, h * 0.55, 0, -w * 0.25, h * 0.6, 0, -w * 0.25, h * 0.6, 0, w * 0.3, h * 0.55, 0, w * 0.05, h, 0];
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.computeVertexNormals();
  const a = new THREE.Color(color[0]), b = new THREE.Color(color[1]);
  colorVerts(geo, (x, y) => a.clone().lerp(b, y / h));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 });
  const U = { uTime: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 ip = instanceMatrix[3];
        float sw = sin(uTime * 0.045 + ip.x * 0.8 + ip.z * 0.6) + 0.4 * sin(uTime * 0.11 + ip.x * 2.3);
        transformed.x += sw * position.y * position.y * 2.2;`);
  };
  mat.customProgramCacheKey = () => 'ttBlade';
  const m = new THREE.InstancedMesh(geo, mat, spots.length);
  const o = new THREE.Object3D(), r = rand(spots.length + 3);
  spots.forEach(([x, y, z], i) => { o.position.set(x, y, z); o.rotation.set(0, r() * Math.PI, (r() - 0.5) * 0.3); o.scale.setScalar(0.7 + r() * 0.7); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.receiveShadow = true;
  m.userData.U = U;
  return m;
}
function edgeSpots(x1, x2, y, n, zA, zB) { const r = rand(1 + Math.abs(Math.round(n * 7 + x1 * 10 + zA * 100))), s = []; for (let i = 0; i < n; i++) s.push([x1 + 0.1 + r() * (x2 - x1 - 0.2), y, zA + r() * (zB - zA)]); return s; }

// ---------------------------------------------------------------- islands
function islandGeometry(so, id) {
  const { x1, x2, y, depth } = so, w = x2 - x1;
  let pts = [[x1, y], [x2, y], [x2, y - depth * 0.55], [x2 - w * 0.08, y - depth], [x2 - w * 0.22, y - depth * 1.55], [x2 - w * 0.38, y - depth * 2.0],
    [x1 + w * 0.6, y - depth * 2.6], [x1 + w * 0.42, y - depth * 2.1], [x1 + w * 0.24, y - depth * 1.7], [x1 + w * 0.08, y - depth], [x1, y - depth * 0.55]];
  if (id === 'shaft') pts = [[x1, y], [x2, y], [x2, y - depth], [x2 - 0.5, y - depth], [x2 - 0.9, y - depth * 1.6], [x1 + 0.9, y - depth * 1.6], [x1 + 0.5, y - depth], [x1, y - depth]];
  const shape = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: Z_DEPTH * 2, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2, steps: 1 });
  geo.translate(0, 0, -Z_DEPTH);
  const g = geo.toNonIndexed(); g.computeVertexNormals();
  // baked occlusion: the deeper below the top, the darker; the lip right under the top catches a little bounce light
  return colorVerts(g, (vx, vy) => { const d = y - vy; const ao = 1 - 0.55 * Math.min(1, Math.max(0, d / (depth * 2.4))); return grey(d < 0.12 ? 1.08 : ao); });
}

function stageMaterials(id) {
  if (id === 'hayloft') return triMaterial({ top: texture('hay'), side: texture('barnwood'), under: texture('dirt'), topScale: 0.35, sideScale: 0.32, underY: -1.2, roughness: 0.85 });
  if (id === 'shaft') return triMaterial({ top: texture('steel'), side: texture('steel'), under: texture('rock'), topScale: 0.5, sideScale: 0.45, underY: -1.0, roughness: 0.5, metalness: 0.45, color: 0xd9d4e6 });
  return triMaterial({ top: texture('grass'), side: texture('dirt'), topScale: 0.4, sideScale: 0.3, roughness: 0.9 });
}

/** Starhive's hull: a beveled, faceted steel plate tapering to an energy core underneath. */
function hullGeometry(so) {
  const half = (so.x2 - so.x1) / 2, cx = (so.x1 + so.x2) / 2;
  const rings = [[0, half, 1.45, 0.45], [-0.16, half + 0.16, 1.6, 0.52], [-0.5, half + 0.08, 1.55, 0.52], [-1.15, half * 0.74, 1.25, 0.6], [-2.2, half * 0.36, 0.9, 0.5], [-2.95, half * 0.12, 0.5, 0.25]];
  const ring = ([y, w, d, c]) => [[-w + c, -d], [w - c, -d], [w, -d + c], [w, d - c], [w - c, d], [-w + c, d], [-w, d - c], [-w, -d + c]].map(([x, z]) => new THREE.Vector3(cx + x, y, z));
  const R = rings.map(ring), pos = [];
  const tri = (a, b, c) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  const top = new THREE.Vector3(cx, 0, 0), bot = new THREE.Vector3(cx, -3.25, 0);
  for (let k = 0; k < 8; k++) tri(top, R[0][(k + 1) % 8], R[0][k]);
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < 8; k++) { const a = R[i][k], b = R[i][(k + 1) % 8], c = R[i + 1][(k + 1) % 8], d = R[i + 1][k]; tri(a, b, c); tri(a, c, d); }
  const L = R[R.length - 1]; for (let k = 0; k < 8; k++) tri(L[k], L[(k + 1) % 8], bot);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  colorVerts(g, (x, y) => grey(y > -0.01 ? 1 : y > -0.55 ? 0.55 : 0.85 - Math.min(0.5, -y * 0.12)));
  return { geo: g, rings: R, cx };
}

// ---------------------------------------------------------------- backdrops
function ridge(seed, { x0 = -170, x1 = 170, base = -12, h = 18, z = -110, color = 0x8fb6d6, top = 0xbfd8ea, n = 26 }) {
  const r = rand(seed), pts = [new THREE.Vector2(x0, base - 30)];
  for (let i = 0; i <= n; i++) pts.push(new THREE.Vector2(x0 + ((x1 - x0) * i) / n, base + h * (0.35 + r() * 0.65) * (i % 2 ? 0.75 : 1)));
  pts.push(new THREE.Vector2(x1, base - 30));
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts)); g.translate(0, 0, z);
  const a = new THREE.Color(color), b = new THREE.Color(top);
  colorVerts(g, (x, y) => a.clone().lerp(b, Math.max(0, Math.min(1, (y - base) / h))));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }));
}

function cloudLayer(grp, r, n, { y = [10, 26], z = [-60, -110], scale = 1 } = {}) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite('cloud'), color: 0xffffff, transparent: true, opacity: 0.85 + r() * 0.15, depthWrite: false, fog: true }));
    const zz = z[0] + r() * (z[1] - z[0]), w = (18 + r() * 16) * scale * (-zz / 80);
    s.scale.set(w, w * 0.48, 1); s.position.set(-120 + r() * 240, y[0] + r() * (y[1] - y[0]), zz);
    s.userData.drift = 0.004 + r() * 0.01; grp.add(s); list.push(s);
  }
  return list;
}

function glints(grp, spots, color, size = 0.9) {
  return spots.map(([x, y, z], i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite('star4'), color: new THREE.Color(color).multiplyScalar(2.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.position.set(x, y, z); s.scale.setScalar(size); s.userData.ph = i * 1.7; grp.add(s); return s;
  });
}

/** Build everything for a stage. Returns the group and a per-frame `tick(frame)` for its ambient motion. */
export function buildStage(world, { tier, renderer }) {
  const S = world.stage, id = S.id, T = THEMES[id] || THEMES.hayloft;
  const grp = new THREE.Group(), r = rand(id.length * 977 + 13);
  const tickers = [];
  const flat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.88 });
  const sky = skyMesh(T, tier.octaves); grp.add(sky);
  tickers.push((f) => { sky.material.uniforms.uTime.value = f; });
  const parts = [], glowParts = [], props = [];
  const addMesh = (geo, mat, { cast = false, receive = true } = {}) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive; grp.add(m); return m; };
  const dens = tier.density;
  const pointScale = [];

  // ---- main stage
  const so = S.solids[0];
  if (id === 'starhive') buildStarhive(grp, S, tier, tickers, r);
  else {
    const mat = stageMaterials(id);
    for (const s of S.solids) addMesh(islandGeometry(s, id), mat);
    if (id === 'shaft') {
      // a hazard-striped lip and rivets along the girder's face, lanterns under it
      const hz = texture('hazard').clone(); hz.needsUpdate = true; hz.repeat.set((so.x2 - so.x1) / 1.2, 1);
      addMesh(boxGeo(so.x2 - so.x1 + 0.1, 0.26, 0.06, (so.x1 + so.x2) / 2, -0.17, Z_DEPTH + 0.1), new THREE.MeshStandardMaterial({ map: hz, roughness: 0.55, metalness: 0.2 }));
      const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd27a).multiplyScalar(2.4) });
      const lan = [];
      for (let x = so.x1 + 0.8; x < so.x2; x += 2.4) { const l = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), lm); l.position.set(x, -0.62, Z_DEPTH + 0.14); grp.add(l); lan.push([x, -0.62, Z_DEPTH + 0.3]); }
      const fl = glints(grp, lan, 0xffc46a, 1.3); fl.forEach((s) => { s.material.map = sprite('flare'); });
      tickers.push((f) => fl.forEach((s, i) => { s.material.opacity = 0.75 + 0.25 * Math.sin(f * 0.21 + i * 2.1) * Math.sin(f * 0.037 + i); }));
    }
    if (id === 'hayloft' && dens > 0.3) grp.add(blades(edgeSpots(so.x1, so.x2, so.y, Math.round(260 * dens), Z_DEPTH - 0.18, Z_DEPTH + 0.02), { color: [0xb5841f, 0xffe58a], h: 0.2, w: 0.035 }));
    if (id === 'mound' && dens > 0.2) {
      grp.add(blades([...edgeSpots(so.x1, so.x2, so.y, Math.round(420 * dens), Z_DEPTH - 0.3, Z_DEPTH + 0.04), ...edgeSpots(so.x1, so.x2, so.y, Math.round(300 * dens), -Z_DEPTH - 0.02, -Z_DEPTH + 0.45)], { color: [0x2d7d12, 0xb6f060], h: 0.26 }));
    }
  }

  // ---- soft platforms
  const plats = S.platforms.map((p) => {
    const w = p.x2 - p.x1;
    let m;
    if (id === 'mound') {
      const L = w / 2 + 0.35, Wd = 0.95, sh = new THREE.Shape();
      sh.moveTo(-L, 0); sh.bezierCurveTo(-L * 0.5, Wd * 1.05, L * 0.45, Wd * 1.0, L, 0); sh.bezierCurveTo(L * 0.45, -Wd * 1.0, -L * 0.5, -Wd * 1.05, -L, 0);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.04, bevelSegments: 1, curveSegments: 14 });
      // UVs across the leaf's bounding box so the vein texture fits it
      const pos = g.getAttribute('position'), uv = g.getAttribute('uv');
      for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + L) / (2 * L), (pos.getY(i) + Wd) / (2 * Wd));
      // curl the leaf a little so it's not a flat card
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); pos.setZ(i, pos.getZ(i) - (y * y) * 0.12 + (x / L) * (x / L) * 0.1); }
      g.rotateX(Math.PI / 2); g.translate(0, p.y - 0.02, 0); g.computeVertexNormals();
      m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: texture('leaf'), roughness: 0.45, side: THREE.DoubleSide }));
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.9, 5), new THREE.MeshStandardMaterial({ color: 0x3d8a24, roughness: 0.6 }));
      stem.rotation.z = Math.PI / 2; stem.position.set(-L - 0.4, p.y - 0.03, 0); m.add(stem);
    } else {
      const g = boxGeo(w, 0.24, Z_DEPTH * 1.25, 0, p.y - 0.12, 0);
      const pm = triMaterial({ top: texture('plank'), side: texture('plank'), topScale: 0.45, sideScale: 0.45, roughness: 0.75 });
      m = new THREE.Mesh(colorVerts(g, (x, y) => grey(y > p.y - 0.13 ? 1 : 0.72)), pm);
      // iron brackets at the ends
      const bm = new THREE.MeshStandardMaterial({ color: 0x3a3a44, metalness: 0.7, roughness: 0.4 });
      for (const ex of [-w / 2 + 0.2, w / 2 - 0.2]) for (const ez of [-Z_DEPTH * 0.5, Z_DEPTH * 0.5]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.12), bm); b.position.set(ex, p.y - 0.2, ez); b.castShadow = true; m.add(b); }
    }
    m.castShadow = true; m.receiveShadow = true;
    m.position.x = (p.x1 + p.x2) / 2;
    grp.add(m);
    return { p, m };
  });

  // ---- backdrop
  if (id === 'hayloft') {
    grp.add(ridge(3, { base: -10, h: 22, z: -150, color: 0x9cc3e0, top: 0xc8def0 }));
    grp.add(ridge(5, { base: -10, h: 12, z: -115, color: 0x6fa86a, top: 0x9fd08a, n: 34 }));
    const field = new THREE.CylinderGeometry(70, 70, 1, 40, 1); field.translate(0, -9.5, -30);
    addMesh(colorVerts(field.toNonIndexed(), (x, y, z) => grey(0.85 + 0.15 * Math.sin(x * 0.2 + z * 0.13))), triMaterial({ top: texture('grass'), side: texture('dirt'), topScale: 0.12, roughness: 0.95 }));
    for (let i = 0; i < 9; i++) { const h = new THREE.ConeGeometry(9 + r() * 8, 5 + r() * 6, 7); h.translate(-60 + i * 15 + r() * 4, -9 + 2, -62 - r() * 8); parts.push([colorTris(h, (x, y, z, ny) => (ny > 0.6 ? 0x86d653 : 0x5bb83e)), null]); }
    const BX = -16, BZ = -52;
    addMesh(colorVerts(boxGeo(12, 8, 8, BX, -5.5, BZ).toNonIndexed(), (x, y) => grey(0.7 + 0.3 * ((y + 9.5) / 8))), triMaterial({ top: texture('barnwood'), side: texture('barnwood'), topScale: 0.12, sideScale: 0.14, roughness: 0.8 }));
    const roof = new THREE.CylinderGeometry(7.4, 7.4, 8.6, 3, 1); roof.rotateX(-Math.PI / 2); roof.scale(1.0, 0.5, 1); roof.translate(BX, 0.25, BZ); parts.push([roof, 0x6e2a22]);
    parts.push([boxGeo(4.4, 5, 0.2, BX, -6.9, BZ + 4.05), 0xf6efe0]);
    parts.push([boxGeo(3.8, 4.4, 0.22, BX, -6.9, BZ + 4.1), 0x8c2219]);
    parts.push([boxGeo(0.3, 5.6, 0.25, BX, -6.9, BZ + 4.25), 0xf6efe0]);
    parts.push([boxGeo(2, 1.6, 0.2, BX, 0.3, BZ + 4.2), 0x2a1410]);
    const silo = new THREE.CylinderGeometry(2.2, 2.2, 14, 14); silo.translate(BX + 10.5, -2.5, BZ - 1); parts.push([silo, 0xd8d2c4]);
    for (let k = 0; k < 5; k++) { const band = new THREE.CylinderGeometry(2.25, 2.25, 0.18, 14); band.translate(BX + 10.5, -8 + k * 2.6, BZ - 1); parts.push([band, 0x8b97a6]); }
    const cap = new THREE.ConeGeometry(2.45, 2.2, 14); cap.translate(BX + 10.5, 5.6, BZ - 1); parts.push([cap, 0x8b97a6]);
    for (let i = 0; i < 16; i++) stampMesh(parts, r() > 0.5 ? 'tree_oak' : 'tree_pine', { x: -46 + r() * 92, y: -9, z: -24 - r() * 24, scale: 3.5 + r() * 3 });
    const hayMat = triMaterial({ top: texture('hay'), side: texture('hay'), topScale: 0.6, sideScale: 0.6, roughness: 0.9 });
    for (let i = 0; i < 6; i++) { const b = new THREE.CylinderGeometry(0.75, 0.75, 1.5, 14); b.rotateX(Math.PI / 2); b.translate(-18 + i * 7 + r(), -8.25, -15 - r() * 6); addMesh(colorVerts(b.toNonIndexed(), () => grey(1)), hayMat); }
    // fence along the near field
    for (let x = -40; x < 40; x += 2.2) parts.push([boxGeo(0.16, 1.3, 0.16, x, -8.4, -11), 0xe8dcc4]);
    parts.push([boxGeo(80, 0.14, 0.1, 0, -8.1, -11), 0xe8dcc4]); parts.push([boxGeo(80, 0.14, 0.1, 0, -8.6, -11), 0xe8dcc4]);
    if (dens > 0.3) grp.add(blades(Array.from({ length: Math.round(900 * dens) }, () => [-34 + r() * 68, -9, -6 - r() * 10]), { color: [0x3f9a1e, 0xbaf27a], h: 0.55, w: 0.1 }));
    props.push(...cloudLayer(grp, r, 9, { y: [12, 30], z: [-90, -140], scale: 1.2 }), ...cloudLayer(grp, r, 5, { y: [9, 16], z: [-60, -75], scale: 0.8 }));
    const m = motes(Math.round(160 * dens), [-14, 14, -3, 9, -4, 3], T.motes, 0.09); grp.add(m); pointScale.push(m);
  } else if (id === 'shaft') {
    const rockMat = triMaterial({ top: texture('rock'), side: texture('rock'), topScale: 0.18, sideScale: 0.18, roughness: 0.8 });
    const rockGeos = [];
    for (let i = 0; i < 30; i++) { const g = new THREE.DodecahedronGeometry(3 + r() * 5, 1); const pa = g.getAttribute('position'); for (let k = 0; k < pa.count; k++) pa.setXYZ(k, pa.getX(k) * (0.85 + r() * 0.3), pa.getY(k) * (0.85 + r() * 0.3), pa.getZ(k) * (0.85 + r() * 0.3)); const a = (i / 30) * Math.PI - Math.PI; g.translate(Math.cos(a) * 34, -6 + r() * 22, -18 + Math.sin(a) * 14 - r() * 6); rockGeos.push(g); }
    for (let i = 0; i < 12; i++) { const g = new THREE.ConeGeometry(1 + r() * 1.2, 5 + r() * 6, 6); g.rotateX(Math.PI); g.translate(-30 + i * 5.5 + r() * 3, 15 - r() * 2, -14 - r() * 10); rockGeos.push(g); }
    for (const g of rockGeos) addMesh(colorVerts(g.toNonIndexed(), (x, y) => grey(0.55 + 0.45 * Math.min(1, Math.max(0, (y + 10) / 22)))), rockMat);
    stampMesh(parts, 'bldg_headframe', { x: -14, y: -9, z: -22, scale: 11 });
    const gl = [];
    for (let i = 0; i < 16; i++) { const cg = [], x = -30 + r() * 60, y = -8.8 + r() * 1.5, z = -8 - r() * 16, sc = 2 + r() * 3; stampMesh(cg, r() > 0.5 ? 'prop_crystal' : 'prop_crystal_col', { x, y, z, scale: sc, ry: r() * 6, mapColor: () => (r() > 0.5 ? 0xff3df0 : 0x38e8ff) }); glowParts.push(...cg); gl.push([x + (r() - 0.5), y + sc * 0.8, z + 0.5]); }
    const gs = glints(grp, gl, 0xffffff, 1.1);
    tickers.push((f) => gs.forEach((s) => { const k = Math.max(0, Math.sin(f * 0.035 + s.userData.ph * 3.1)); s.material.opacity = k ** 8; s.material.rotation = f * 0.01; }));
    // a glowing acid lake with drifting caustics
    const lakeG = new THREE.PlaneGeometry(160, 100, 1, 1); lakeG.rotateX(-Math.PI / 2);
    const lakeM = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } }, defines: { OCT: 3 }, fog: false,
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime; varying vec3 vW; ${NOISE}
        void main(){ vec2 p = vW.xz * 0.18; float n = fbm(p + vec2(uTime * 0.004, uTime * 0.003)); float c = smoothstep(0.45, 0.75, fbm(p * 2.0 - vec2(uTime * 0.006, 0.0) + n));
          vec3 col = mix(vec3(0.05, 0.22, 0.03), vec3(0.22, 0.62, 0.1), n) + c * vec3(0.35, 0.75, 0.18);
          float fade = smoothstep(130.0, 40.0, length(vW.xz - vec2(0.0, -20.0)));
          gl_FragColor = vec4(mix(vec3(0.14, 0.06, 0.24), col, fade), 1.0); }`,
    });
    const lakeMesh = new THREE.Mesh(lakeG, lakeM); lakeMesh.position.set(0, -9.4, -20); grp.add(lakeMesh);
    tickers.push((f) => { lakeM.uniforms.uTime.value = f; });
    const up = new THREE.PointLight(0x7dff3a, 7, 16, 1.6); up.position.set(0, -7.5, 2); grp.add(up);
    const m = motes(Math.round(220 * dens), [-16, 16, -8, 10, -6, 3], T.motes, 0.1); grp.add(m); pointScale.push(m);
  } else if (id === 'mound') {
    grp.add(ridge(9, { base: -7, h: 20, z: -150, color: 0x93bde0, top: 0xc4e0f2 }));
    grp.add(ridge(11, { base: -7, h: 10, z: -110, color: 0x5d9a54, top: 0x8cc77a, n: 36 }));
    for (let i = 0; i < 7; i++) { const h = new THREE.CylinderGeometry(4 + r() * 4, 6 + r() * 5, 2, 9); h.translate(-48 + i * 16 + r() * 4, -6.2, -44 - r() * 8); parts.push([colorTris(h, (x, y, z, ny) => (ny > 0.5 ? 0x86d628 : 0x6f4b28)), null]); }
    for (let i = 0; i < 18; i++) stampMesh(parts, ['tree_oak', 'tree_pine', 'tree_cone', 'prop_mushroom_clust'][i % 4], { x: -48 + r() * 96, y: -5.2, z: -40 - r() * 12, scale: 2.6 + r() * 3 });
    stampMesh(parts, 'mound_termite', { x: 14, y: -5.2, z: -46, scale: 9 });
    stampMesh(parts, 'mound_beehive', { x: -18, y: -5.2, z: -48, scale: 7 });
    stampMesh(parts, 'bldg_mill', { x: 34, y: -5.2, z: -52, scale: 8 });
    // glossy water that rolls gently
    const wg = new THREE.PlaneGeometry(160, 100, 48, 24); wg.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: 0x2a9fe0, roughness: 0.5, metalness: 0.0, envMapIntensity: 0.18 }));
    water.position.set(0, -5.6, -20); water.receiveShadow = true; grp.add(water);
    const base = wg.getAttribute('position').array.slice();
    tickers.push((f) => { if (f % 2) return; const pa = wg.getAttribute('position'), t = f / 30; for (let i = 0; i < pa.count; i++) pa.setY(i, base[i * 3 + 1] + Math.sin(base[i * 3] * 0.35 + t) * 0.16 + Math.cos(base[i * 3 + 2] * 0.4 + t * 0.7) * 0.12); pa.needsUpdate = true; wg.computeVertexNormals(); });
    const sp = Array.from({ length: 22 }, () => [-30 + r() * 60, -5.3, -6 - r() * 30]);
    const gs = glints(grp, sp, 0xffffff, 0.8);
    tickers.push((f) => gs.forEach((s) => { s.material.opacity = Math.max(0, Math.sin(f * 0.05 + s.userData.ph * 2.3)) ** 10; }));
    props.push(...cloudLayer(grp, r, 9, { y: [12, 28], z: [-90, -140], scale: 1.1 }));
    const m = motes(Math.round(130 * dens), [-12, 12, -2, 8, -4, 3], T.motes, 0.08); grp.add(m); pointScale.push(m);
  }

  // merge the flat-coloured props: pre-coloured geometry keeps its colours, the rest are painted
  const pre = parts.filter(([, c]) => c == null).map(([g]) => g), painted = parts.filter(([, c]) => c != null);
  if (painted.length) addMesh(paint(painted), flat);
  for (const g of pre) addMesh(g, flat);
  if (glowParts.length) {
    const gm = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.8, 1.8, 1.8) });
    const crys = addMesh(paint(glowParts), gm, { receive: false });
    tickers.push((f) => { const k = 2.1 + Math.sin(f * 0.03) * 0.4; gm.color.setScalar(k); });
    void crys;
  }
  tickers.push((f) => {
    for (const s of props) { s.position.x += s.userData.drift; if (s.position.x > 130) s.position.x = -130; }
    grp.traverse((o) => { if (o.userData.U) o.userData.U.uTime.value = f; });
    for (const m of pointScale) m.material.uniforms.uTime.value = f;
  });
  const setPointScale = (px) => { for (const m of pointScale) m.material.uniforms.uScale.value = px; };
  void renderer;
  return { group: grp, plats, sky, tick: (f) => tickers.forEach((t) => t(f)), setPointScale, pointScale, theme: T };

  function buildStarhive(g, St, tr, tk, rr) {
    const s0 = St.solids[0];
    const { geo, rings, cx } = hullGeometry(s0);
    const hullMat = triMaterial({ top: texture('metal'), side: texture('metal'), topScale: 0.22, sideScale: 0.3, roughness: 0.34, metalness: 0.78, color: 0xb7bfe6 });
    const hull = new THREE.Mesh(geo, hullMat); hull.receiveShadow = true; hull.castShadow = false; g.add(hull);
    // the top deck: a darker inlaid plate with a lit seam around it
    const deck = new THREE.Mesh(boxGeo(s0.x2 - s0.x1 - 1.6, 0.02, 2.2, cx, 0.006, 0), new THREE.MeshStandardMaterial({ map: texture('metal'), color: 0x6c7398, metalness: 0.7, roughness: 0.42 }));
    deck.material.map = texture('metal').clone(); deck.material.map.needsUpdate = true; deck.material.map.repeat.set(3, 0.5); deck.receiveShadow = true; g.add(deck);
    const seamM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6fd8ff).multiplyScalar(2.6) });
    for (const z of [-1.12, 1.12]) g.add(new THREE.Mesh(boxGeo(s0.x2 - s0.x1 - 1.6, 0.025, 0.04, cx, 0.012, z), seamM));
    // LED studs around the lip; they run a slow chase
    const lip = rings[1], leds = [], ledPos = [];
    for (let k = 0; k < 8; k++) { const a = lip[k], b = lip[(k + 1) % 8], len = a.distanceTo(b), n = Math.max(1, Math.round(len / 0.55)); for (let j = 0; j < n; j++) ledPos.push(a.clone().lerp(b, (j + 0.5) / n).add(new THREE.Vector3(0, -0.02, 0))); }
    const ledMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), ledPos.length);
    const o = new THREE.Object3D();
    ledPos.forEach((p, i) => { const out = new THREE.Vector3(p.x - cx, 0, p.z).normalize().multiplyScalar(0.03); o.position.copy(p).add(out); o.updateMatrix(); ledMesh.setMatrixAt(i, o.matrix); ledMesh.setColorAt(i, new THREE.Color(1, 1, 1)); leds.push(i); });
    g.add(ledMesh);
    // a lit band under the lip and light seams down the hull's chamfered edges
    const bandM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8b6cff).multiplyScalar(2.6) });
    const seam = (a, b, m, w = 0.035) => { const d = b.clone().sub(a), L = d.length(); const c = new THREE.Mesh(new THREE.CylinderGeometry(w, w, L, 4, 1), m); c.position.copy(a).add(b).multiplyScalar(0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(c); };
    for (let k = 0; k < 8; k++) seam(rings[2][k], rings[2][(k + 1) % 8], bandM, 0.03);
    const edgeM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x5fd0ff).multiplyScalar(2.4) });
    for (const k of [0, 1, 4, 5]) for (let i = 2; i < rings.length - 1; i++) seam(rings[i][k], rings[i + 1][k], edgeM, 0.022);
    // the energy core: a hot gem under the hull, a halo, a light that washes the underside
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xbff6ff).multiplyScalar(3.2) }));
    core.position.set(cx, -3.45, 0); g.add(core);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite('flare'), color: new THREE.Color(0x7fe6ff).multiplyScalar(2.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.copy(core.position).add(new THREE.Vector3(0, 0, 0.6)); halo.scale.setScalar(5.5); g.add(halo);
    const halo2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite('soft'), color: new THREE.Color(0xc06bff).multiplyScalar(0.45), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo2.position.copy(halo.position); halo2.scale.setScalar(11); g.add(halo2);
    const coreLight = new THREE.PointLight(0x8fe8ff, 22, 12, 1.6); coreLight.position.set(cx, -4.2, 1.5); g.add(coreLight);
    // a faint beam falling from the core
    const beamG = new THREE.CylinderGeometry(0.25, 1.6, 9, 16, 1, true); beamG.translate(0, -4.5, 0);
    const beam = new THREE.Mesh(beamG, new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uC: { value: new THREE.Color(0x6fdcff) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uTime; uniform vec3 uC; varying vec2 vUv; void main(){ float a = pow(vUv.y, 2.2) * (0.35 + 0.15 * sin(vUv.y * 30.0 - uTime * 0.15)); gl_FragColor = vec4(uC * a, 1.0); }',
    }));
    beam.position.set(cx, -3.5, 0); g.add(beam);
    tk.push((f) => {
      const pulse = 0.85 + 0.15 * Math.sin(f * 0.06);
      core.material.color.setRGB(0.75 * 3.2 * pulse, 0.96 * 3.2 * pulse, 3.2 * pulse); core.rotation.y = f * 0.02; core.rotation.x = f * 0.013;
      halo.scale.setScalar(4.2 + Math.sin(f * 0.06) * 0.4); halo2.material.rotation = f * 0.002; coreLight.intensity = 20 + Math.sin(f * 0.06) * 5;
      beam.material.uniforms.uTime.value = f;
      const head = (f * 0.25) % leds.length;
      for (const i of leds) { const d = Math.min(Math.abs(i - head), leds.length - Math.abs(i - head)); const k = 1.2 + 2.2 * Math.exp(-d * d * 0.02); C.setRGB(0.55 * k, 0.85 * k, 1.0 * k); if (i % 6 === 0) C.setRGB(1.0 * k, 0.45 * k, 0.95 * k); ledMesh.setColorAt(i, C); }
      ledMesh.instanceColor.needsUpdate = true;
    });
    // the sky: stars that twinkle, a ringed planet, a far moon, slow drifting rocks
    const starN = Math.round(700 * Math.max(0.5, tr.density)), sp = new Float32Array(starN * 3), seed = new Float32Array(starN);
    for (let i = 0; i < starN; i++) { const th = rr() * Math.PI * 2, ph = Math.acos(rr() * 1.6 - 0.6), R = 120; sp.set([Math.sin(ph) * Math.cos(th) * R, Math.cos(ph) * R * 0.8, -Math.abs(Math.sin(ph) * Math.sin(th) * R) - 20], i * 3); seed[i] = rr() * 100; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const stars = new THREE.Points(sg, new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScale: { value: 400 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: 'uniform float uTime, uScale; attribute float seed; varying float vA; varying float vH; void main(){ vA = 0.45 + 0.55 * sin(uTime * (0.02 + fract(seed) * 0.05) + seed * 6.0); vH = fract(seed * 7.13); vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = (0.35 + fract(seed * 3.7) * 0.8) * uScale / -mv.z; }',
      fragmentShader: 'varying float vA; varying float vH; void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q); float x = max(0.0, 1.0 - abs(q.x) * 14.0) * max(0.0, 1.0 - abs(q.y) * 2.0) + max(0.0, 1.0 - abs(q.y) * 14.0) * max(0.0, 1.0 - abs(q.x) * 2.0); float a = smoothstep(0.5, 0.0, d) * 0.8 + x * 0.6; vec3 c = mix(vec3(0.75, 0.85, 1.4), vec3(1.4, 0.8, 1.2), vH); gl_FragColor = vec4(c * a * vA, 1.0); }',
    }));
    stars.frustumCulled = false; g.add(stars); pointScale.push(stars);
    const planet = new THREE.Mesh(new THREE.SphereGeometry(11, 48, 24), new THREE.ShaderMaterial({
      uniforms: { uL: { value: new THREE.Vector3(-0.6, 0.5, 0.6).normalize() } }, defines: { OCT: 4 }, fog: false,
      vertexShader: 'varying vec3 vN; varying vec3 vP; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform vec3 uL; varying vec3 vN; varying vec3 vP; varying vec3 vV; ${NOISE}
        void main(){ float b = fbm(vec2(vP.y * 0.35 + fbm(vP.xz * 0.15) * 1.5, vP.x * 0.02)); vec3 base = mix(vec3(0.32, 0.18, 0.55), vec3(0.95, 0.55, 0.75), b); base = mix(base, vec3(0.25, 0.55, 0.95), smoothstep(0.6, 0.8, b));
          float l = max(0.0, dot(vN, normalize(uL))); float rim = pow(1.0 - max(0.0, dot(vN, vV)), 3.0);
          gl_FragColor = vec4(base * (0.06 + l * 1.05) + vec3(0.5, 0.6, 1.4) * rim * (0.3 + l), 1.0); }`,
    }));
    planet.position.set(44, 16, -120); planet.rotation.z = 0.35; g.add(planet);
    const ringG = new THREE.RingGeometry(14, 22, 64, 1); const rp = ringG.getAttribute('position'), ruv = ringG.getAttribute('uv');
    for (let i = 0; i < rp.count; i++) ruv.setXY(i, (Math.hypot(rp.getX(i), rp.getY(i)) - 14) / 8, 0.5);
    const ringM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vUv; void main(){ float x = vUv.x; float a = (0.35 + 0.35 * sin(x * 40.0) * sin(x * 13.0)) * smoothstep(0.0, 0.1, x) * smoothstep(1.0, 0.85, x); gl_FragColor = vec4(vec3(0.85, 0.7, 0.95) * 0.9, a * 0.75); }' });
    const ringMesh = new THREE.Mesh(ringG, ringM); ringMesh.position.copy(planet.position); ringMesh.rotation.set(-1.25, 0.2, 0.35); g.add(ringMesh);
    const moon = new THREE.Mesh(new THREE.IcosahedronGeometry(3, 2), new THREE.MeshStandardMaterial({ color: 0x9a90b8, roughness: 0.95, flatShading: true, fog: false }));
    moon.position.set(-52, 26, -130); g.add(moon);
    const rockM = new THREE.MeshStandardMaterial({ color: 0x6a6488, roughness: 0.8, metalness: 0.15, flatShading: true });
    const rocks = [];
    for (let i = 0; i < 22; i++) {
      const geoR = new THREE.DodecahedronGeometry(0.4 + rr() * 1.6, 0); const pa = geoR.getAttribute('position'); for (let k = 0; k < pa.count; k++) pa.setXYZ(k, pa.getX(k) * (0.7 + rr() * 0.6), pa.getY(k) * (0.7 + rr() * 0.5), pa.getZ(k) * (0.7 + rr() * 0.6)); geoR.computeVertexNormals();
      const m = new THREE.Mesh(geoR, rockM); const z = -14 - rr() * 60; m.position.set(-50 + rr() * 100, -12 + rr() * 30, z); m.userData = { s: (rr() - 0.5) * 0.01, d: 0.003 + rr() * 0.01, y0: m.position.y, ph: rr() * 6 };
      g.add(m); rocks.push(m);
    }
    const md = motes(Math.round(140 * tr.density), [-16, 16, -8, 10, -5, 2], 0x9fd8ff, 0.08); g.add(md); pointScale.push(md);
    tk.push((f) => {
      stars.material.uniforms.uTime.value = f;
      for (const m of rocks) { m.rotation.x += m.userData.s; m.rotation.y += m.userData.s * 0.7; m.position.x += m.userData.d; m.position.y = m.userData.y0 + Math.sin(f * 0.004 + m.userData.ph) * 0.8; if (m.position.x > 60) m.position.x = -60; }
      ringMesh.rotation.z = 0.35 + Math.sin(f * 0.0007) * 0.02; planet.rotation.y = f * 0.0006; moon.rotation.y = f * 0.001;
    });
  }
}
