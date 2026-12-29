// The big-pot stage: one WebGL renderer, a camera, lights, and the effect kit every scene is built from.
// Everything on stage is a pure function of the show clock, so a refresh, a slow phone or an instant replay all
// draw the same frame for the same t.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { stageProfile, contextHealthy } from './glPolicy.js';

let activeWordPx = 150, activeAnisotropy = 4;

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
/** 0..1 progress of t across [a, b]. */
export const span = (t, a, b) => clamp((t - a) / (b - a));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => k * k * (3 - 2 * k);
export const easeIn = (k) => k * k * k;
export const easeOut = (k) => 1 - (1 - k) ** 3;
export const back = (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => { a = Math.imul(a ^ (a >>> 15), 1 | a); a ^= a + Math.imul(a ^ (a >>> 7), 61 | a); return ((a ^ (a >>> 14)) >>> 0) / 4294967296; };
}

export function canvasTex(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) paint(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = activeAnisotropy;
  return tex;
}

/** Shiny plastic by default; pass metalness 1 for chrome. */
export const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.12, ...o });
export const chrome = (color = 0xe8eef8, o = {}) => mat(color, { metalness: 1, roughness: 0.14, ...o });
export const glow = (color, o = {}) => new THREE.MeshBasicMaterial({ color, toneMapped: false, ...o });
const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

export function mesh(geo, material, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  parent?.add(m);
  return m;
}
export const box = (w, h, d, m, x, y, z, p) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, p);
export const ball = (r, m, x, y, z, p) => mesh(new THREE.SphereGeometry(r, 24, 18), m, x, y, z, p);
export const cyl = (r1, r2, h, m, x, y, z, p, seg = 20) => mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m, x, y, z, p);
export const group = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p?.add(g); return g; };

const spot = (inner, outer = 'rgba(255,255,255,0)') => canvasTex(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, inner); r.addColorStop(0.25, inner); r.addColorStop(1, outer);
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
});

/** WordArt: a gradient face over a stack of dark slices, so it reads as extruded chrome when it turns. */
const PALETTES = {
  chrome: ['#ffffff', '#9fc7ff', '#24406e', '#dfeaff', '#7d8fb3', '#16244a'],
  gold: ['#fffbe0', '#ffd84a', '#9a5a00', '#fff1a0', '#e09a10', '#5a3000'],
  fire: ['#fff6c0', '#ffb01f', '#c3140c', '#ffd36b', '#ff5a1f', '#4a0600'],
  toxic: ['#f4ffe0', '#8dff3a', '#0d6b1c', '#d6ff9a', '#36c94a', '#06330c'],
  pink: ['#fff0fb', '#ff6ad5', '#7a0f8f', '#ffc2f0', '#d02fd6', '#2c0445'],
};
export function word(text, palette = 'chrome') {
  const P = PALETTES[palette], px = activeWordPx, font = `${px}px Anton, Impact, "Arial Black", sans-serif`;
  const probe = document.createElement('canvas').getContext('2d');
  if (probe) probe.font = font;
  const pad = Math.round(px * 0.4), H = Math.round(px * 1.4), yOff = Math.round(px * 0.04);
  const W = Math.ceil((probe?.measureText(text).width || text.length * px * 0.6)) + pad;
  const outerStroke = Math.max(8, Math.round((px * 22) / 150));
  const innerStroke = Math.max(3, Math.round((px * 7) / 150));
  const gradTop = Math.round((H * 30) / 210), gradBot = Math.round((H * 185) / 210);
  const paint = (side) => canvasTex(W, H, (g) => {
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = P[5]; g.lineWidth = outerStroke; g.strokeText(text, W / 2, H / 2 + yOff);
    if (side) { g.fillStyle = P[2]; g.fillText(text, W / 2, H / 2 + yOff); return; }
    g.strokeStyle = '#fff'; g.lineWidth = innerStroke; g.strokeText(text, W / 2, H / 2 + yOff);
    const f = g.createLinearGradient(0, gradTop, 0, gradBot);
    [[0, 0], [0.34, 1], [0.52, 2], [0.56, 3], [0.8, 4], [1, 0]].forEach(([s, i]) => f.addColorStop(s, P[i]));
    g.fillStyle = f; g.fillText(text, W / 2, H / 2 + yOff);
  });
  const g = new THREE.Group(), h = 1, w = W / H;
  const geo = new THREE.PlaneGeometry(w, h);
  const make = (tex) => new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.4, depthTest: false, depthWrite: false, toneMapped: false });
  const side = make(paint(true)), face = make(paint(false));
  for (let i = 9; i >= 0; i--) {
    const m = new THREE.Mesh(geo, i ? side : face);
    m.position.set(i * 0.004, -i * 0.006, -i * 0.022); m.renderOrder = 100 - i; g.add(m);
  }
  g.userData = { w, h };
  return g;
}

/** Floating label (name tag, score popup). */
export function tag(text, { bg = 'rgba(8,8,24,.82)', fg = '#fff', edge = '#7fd0ff', height = 0.3 } = {}) {
  const font = '600 54px Anton, Impact, sans-serif';
  const probe = document.createElement('canvas').getContext('2d'); probe.font = font;
  const W = Math.ceil(probe.measureText(text).width) + 48;
  const tex = canvasTex(W, 84, (g) => {
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(3, 3, W - 6, 78, 22); g.fill(); g.strokeStyle = edge; g.lineWidth = 5; g.stroke(); }
    else { g.lineJoin = 'round'; g.strokeStyle = '#130524'; g.lineWidth = 12; g.strokeText(text, W / 2, 45); }
    g.fillStyle = fg; g.fillText(text, W / 2, 45);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false }));
  s.scale.set(height * W / 84, height, 1); s.renderOrder = 80;
  return s;
}

/** The stage itself. Throws when this browser cannot give us a healthy WebGL context. */
export function makeStage(host, { safe = false, onLost = null } = {}) {
  let prof = stageProfile({ safe });
  activeWordPx = prof.wordPx;
  activeAnisotropy = prof.anisotropy;
  const canvas = document.createElement('canvas');
  canvas.className = 'bh-gl';
  let lostFired = false;
  let stage = null;
  const handleLost = (e) => {
    e?.preventDefault?.();
    if (lostFired) return;
    lostFired = true;
    stage?.onLost?.(new Error(e?.statusMessage || e?.type || 'WebGL context lost'));
  };
  canvas.addEventListener('webglcontextlost', handleLost);
  canvas.addEventListener('webglcontextcreationerror', handleLost);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: prof.antialias,
      powerPreference: prof.powerPreference,
      stencil: false,
    });
  } catch (err) {
    canvas.removeEventListener('webglcontextlost', handleLost);
    canvas.removeEventListener('webglcontextcreationerror', handleLost);
    canvas.remove();
    throw err;
  }
  host.appendChild(canvas);
  const gl = renderer.getContext();
  if (lostFired || !gl || gl.isContextLost?.()) {
    canvas.removeEventListener('webglcontextlost', handleLost);
    canvas.removeEventListener('webglcontextcreationerror', handleLost);
    renderer.dispose();
    canvas.remove();
    throw new Error('WebGL context unavailable');
  }
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const software = /swiftshader|llvmpipe|software/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
  if (software && !prof.safe) {
    prof = stageProfile({ safe: true, software: true });
    activeWordPx = prof.wordPx;
    activeAnisotropy = prof.anisotropy;
  }
  let shaderFailed = false;
  if (renderer.debug) {
    renderer.debug.checkShaderErrors = true;
    renderer.debug.onShaderError = () => { shaderFailed = true; };
  }
  renderer.setClearColor(0x07040f, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = prof.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07040f);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 600);
  scene.add(camera);
  let env = null;
  if (prof.pmrem) {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      env = pmrem.fromScene(room, 0.04);
      room.dispose?.(); pmrem.dispose();
      if (!lostFired && !gl.isContextLost?.() && !shaderFailed) {
        scene.environment = env.texture;
        scene.environmentIntensity = 0.55;
      } else {
        env?.dispose?.();
        env = null;
      }
    } catch {
      env?.dispose?.();
      env = null;
    }
  }

  const sparkTex = spot('rgba(255,255,255,1)');
  stage = {
    THREE,
    renderer,
    scene,
    camera,
    canvas,
    aspect: 1,
    sparkTex,
    software,
    profile: prof,
    onLost,
    isHealthy: (expectSized = true) => !lostFired && contextHealthy(gl, { shaderFailed, expectSized }),
  };

  stage.lights = ({ sky = 0xbfd8ff, ground = 0x302028, hemi = 0.9, key = 0xfff2dc, keyI = 2.2, rim = 0x6fd8ff, rimI = 2.4, from = [5, 10, 7] } = {}) => {
    const hemiScale = scene.environment ? 1 : 1.25;
    const keyScale = scene.environment ? 1 : 1.15;
    scene.add(new THREE.HemisphereLight(sky, ground, hemi * hemiScale));
    const k = new THREE.DirectionalLight(key, keyI * keyScale); k.position.set(...from); k.castShadow = prof.shadows;
    if (prof.shadows) {
      k.shadow.mapSize.set(prof.shadowSize, prof.shadowSize);
      Object.assign(k.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 45 });
      k.shadow.bias = -0.0008; k.shadow.normalBias = 0.03;
    }
    scene.add(k);
    const r = new THREE.DirectionalLight(rim, rimI); r.position.set(-6, 5, -8); scene.add(r);
  };

  /** Soften high-metalness chrome when no PMREM environment map is present so props stay visible. */
  stage.adaptMaterials = () => {
    if (scene.environment) return;
    const seen = new Set();
    const soften = (o) => {
      for (const m of [].concat(o.material || [])) {
        if (!m || seen.has(m)) continue;
        seen.add(m);
        if (m.isMeshStandardMaterial && m.metalness > 0.45) {
          m.metalness = 0.35;
          m.roughness = Math.max(0.16, m.roughness);
          m.needsUpdate = true;
        }
      }
    };
    scene.traverse(soften);
    camera.traverse(soften);
  };

  /** Painted sky dome: vertical gradient, optional soft clouds and stars. */
  stage.sky = (stops, { clouds = 0, stars = 0, seed = 7 } = {}) => {
    const R = rng(seed);
    const tex = canvasTex(1024, 512, (g, w, h) => {
      const f = g.createLinearGradient(0, 0, 0, h);
      stops.forEach((c, i) => f.addColorStop(i / (stops.length - 1), c));
      g.fillStyle = f; g.fillRect(0, 0, w, h);
      for (let i = 0; i < stars; i++) { g.fillStyle = `rgba(255,255,255,${0.35 + R() * 0.65})`; const s = R() < 0.05 ? 3 : 1.4; g.fillRect(R() * w, R() * h * 0.6, s, s); }
      for (let i = 0; i < clouds; i++) {
        const x = R() * w, y = h * (0.18 + R() * 0.3), s = 20 + R() * 45;
        for (let j = 0; j < 9; j++) {
          const cx = x + (R() - 0.5) * s * 4, cy = y + (R() - 0.5) * s * 0.7, r = s * (0.5 + R() * 0.7);
          const c = g.createRadialGradient(cx, cy, 0, cx, cy, r);
          c.addColorStop(0, 'rgba(255,255,255,.5)'); c.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = c; g.fillRect(cx - r, cy - r, r * 2, r * 2);
        }
      }
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, toneMapped: false }));
    scene.add(dome);
    return dome;
  };

  stage.ground = (paint, { size = 90, repeat = 12, roughness = 0.45, metalness = 0.15, parent = scene } = {}) => {
    const tex = canvasTex(256, 256, paint);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat, repeat);
    const m = mesh(new THREE.PlaneGeometry(size, size), mat(0xffffff, { map: tex, roughness, metalness }), 0, 0, 0, parent);
    m.rotation.x = -Math.PI / 2; m.castShadow = false;
    return m;
  };

  stage.sprite = (color, size, parent = scene) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, color, ...additive, toneMapped: false }));
    s.scale.setScalar(size); parent.add(s);
    return s;
  };

  /** A sun/lamp/muzzle flare: core glow plus the long horizontal streak of a cheap lens. */
  stage.flare = (color, size, parent = scene) => {
    const g = group(parent);
    stage.sprite(color, size, g);
    stage.sprite(0xffffff, size * 0.4, g);
    stage.sprite(color, size, g).scale.set(size * 3.4, size * 0.09, 1);
    return g;
  };

  /** Volumetric-looking light shaft from a point, widening downwards. */
  stage.beam = (color, top, bottom, length, opacity = 0.2, parent = scene) => {
    const fade = canvasTex(4, 128, (g) => { const f = g.createLinearGradient(0, 0, 0, 128); f.addColorStop(0, '#fff'); f.addColorStop(1, '#222'); g.fillStyle = f; g.fillRect(0, 0, 4, 128); });
    const geo = new THREE.CylinderGeometry(top, bottom, length, 24, 1, true); geo.translate(0, -length / 2, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, alphaMap: fade, opacity, side: THREE.DoubleSide, ...additive, toneMapped: false }));
    parent.add(m);
    return m;
  };

  /** Expanding ground ring. draw(k) with k 0..1. */
  stage.shockwave = (color, radius = 6, parent = scene) => {
    const g = group(parent, 0, 0.06, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 10, 64), glow(color, { ...additive }));
    ring.rotation.x = Math.PI / 2; g.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), glow(color, { ...additive, side: THREE.DoubleSide }));
    disc.rotation.x = -Math.PI / 2; g.add(disc);
    g.draw = (k) => { g.visible = k > 0 && k < 1; g.scale.setScalar(0.2 + easeOut(k) * radius); ring.material.opacity = 1 - k; disc.material.opacity = 0.16 * (1 - k); };
    g.draw(0);
    return g;
  };

  /**
   * Instanced debris: poker chips, sparks, dirt. Positions come straight from age, so there is no state.
   * draw(age): seconds since the burst; negative hides it. loop makes a steady rain/fountain.
   */
  stage.burst = ({ count = 80, at = [0, 1, 0], speed = 5, up = 5, gravity = 9, size = 0.12, shape = 'chip', colors = [0xffd23f, 0xfff0a0, 0xe0a100], life = 2.4, loop = 0, area = 0, floor = 0.04, seed = 3, parent = scene }) => {
    const geo = shape === 'chip' ? new THREE.CylinderGeometry(size, size, size * 0.3, 14) : shape === 'spark' ? new THREE.BoxGeometry(size * 0.35, size * 1.6, size * 0.35) : new THREE.IcosahedronGeometry(size, 0);
    const material = shape === 'spark' ? glow(0xffffff) : mat(0xffffff, shape === 'chip' ? { metalness: 0.75, roughness: 0.2, emissive: 0x3a2500 } : { roughness: 0.8, metalness: 0 });
    const m = new THREE.InstancedMesh(geo, material, count);
    m.frustumCulled = false; m.castShadow = shape === 'chip';
    const R = rng(seed), bits = [], col = new THREE.Color(), o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = R() * Math.PI * 2, s = speed * (0.25 + R() * 0.75);
      bits.push({ vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: up * (0.3 + R() * 0.9), ox: (R() - 0.5) * area, oz: (R() - 0.5) * area, sx: R() * 14 - 7, sz: R() * 14 - 7, delay: loop ? R() * loop : 0 });
      m.setColorAt(i, col.setHex(colors[i % colors.length]));
    }
    parent.add(m);
    m.draw = (age) => {
      m.visible = age >= 0 && (loop > 0 || age < life);
      if (!m.visible) return;
      bits.forEach((b, i) => {
        const a = loop ? (age < b.delay ? -1 : (age - b.delay) % loop) : age;
        let y = at[1] + b.vy * a - 0.5 * gravity * a * a;
        const landed = y < floor && gravity > 0;
        if (landed) y = floor;
        const tl = landed ? (b.vy + Math.sqrt(b.vy * b.vy + 2 * gravity * Math.max(0, at[1] - floor))) / gravity : a;
        o.position.set(at[0] + b.ox + b.vx * tl, y, at[2] + b.oz + b.vz * tl);
        o.rotation.set(landed ? 0 : b.sx * a, 0, landed ? 0 : b.sz * a);
        o.scale.setScalar(a < 0 ? 0 : loop ? 1 : 1 - span(a, life * 0.75, life));
        o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    };
    m.draw(-1);
    return m;
  };

  /** Fireball of additive blobs. draw(age). */
  stage.boom = (at, size = 3, colors = [0xfff2b0, 0xff9a1f, 0xff3d12], parent = scene, seed = 11) => {
    const g = group(parent, ...at), R = rng(seed), blobs = [];
    for (let i = 0; i < 16; i++) blobs.push({ s: stage.sprite(colors[i % colors.length], 1, g), d: new THREE.Vector3(R() - 0.5, R() * 0.8 - 0.15, R() - 0.5).normalize().multiplyScalar(0.25 + R() * 0.7), k: 0.5 + R() * 0.8 });
    g.draw = (age, life = 1.3) => {
      const k = age / life;
      g.visible = k >= 0 && k < 1;
      if (!g.visible) return;
      for (const b of blobs) { b.s.position.copy(b.d).multiplyScalar(size * easeOut(k)); b.s.scale.setScalar(size * b.k * (0.4 + easeOut(k))); b.s.material.opacity = 0.7 * (1 - k) ** 1.4; }
    };
    g.draw(-1);
    return g;
  };

  /** Cut or glide the camera. Portrait screens get a wider lens so the same action stays in frame. */
  stage.cam = (pos, look, fov = 45, roll = 0) => {
    const a = stage.aspect;
    const f = a < 1 ? 2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.min(1.75, 0.98 / a)) * 180 / Math.PI : fov;
    camera.fov = Math.min(84, f); camera.aspect = a;
    camera.position.set(...pos); camera.up.set(Math.sin(roll), Math.cos(roll), 0); camera.lookAt(...look);
    camera.updateProjectionMatrix();
  };

  /** Pin a word to the screen (y: -0.5 bottom .. 0.5 top), sized to fit whatever the screen is. */
  stage.banner = (w, k, { y = 0.3, height = 0.17, width = 0.9, spin = 0, tilt = 0, x = 0 } = {}) => {
    w.visible = k > 0;
    if (!w.visible) return;
    if (w.parent !== camera) camera.add(w);
    pinned.set(w, { k, y, height, width, spin, tilt, x });
  };
  // laid out after the camera has moved, so a lens change on a cut never pushes a word off screen
  const pinned = new Map();
  const layout = () => {
    const d = 2, vh = 2 * d * Math.tan((camera.fov * Math.PI) / 360), vw = vh * stage.aspect;
    for (const [w, { k, y, height, width, spin, tilt, x }] of pinned) {
      const s = Math.min(width * vw / w.userData.w, height * vh) * Math.max(0.01, back(clamp(k)));
      w.scale.setScalar(s); w.position.set(x * vw, y * vh, -d); w.rotation.set(0, spin, tilt);
    }
    pinned.clear();
  };
  let size = '';
  stage.render = () => { layout(); renderer.render(scene, camera); };
  stage.resize = () => {
    const rect = host.getBoundingClientRect?.();
    const rawW = host.clientWidth || rect?.width || (typeof window !== 'undefined' ? window.innerWidth : 0);
    const rawH = host.clientHeight || rect?.height || (typeof window !== 'undefined' ? window.innerHeight : 0);
    const w = Math.max(1, Math.round(rawW || 1)), h = Math.max(1, Math.round(rawH || 1));
    const dpr = Math.min(prof.maxDpr, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    stage.aspect = w / h;
    if (size !== `${w}x${h}x${dpr}`) { size = `${w}x${h}x${dpr}`; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); }
  };
  stage.dispose = () => {
    stage.onLost = null;
    canvas.removeEventListener('webglcontextlost', handleLost);
    canvas.removeEventListener('webglcontextcreationerror', handleLost);
    const geos = new Set(), mats = new Set(), texs = new Set([sparkTex]);
    scene.traverse((o) => {
      if (o.geometry && !o.isSprite) geos.add(o.geometry);
      for (const m of [].concat(o.material || [])) { mats.add(m); for (const k of ['map', 'alphaMap', 'emissiveMap']) if (m[k]) texs.add(m[k]); }
      if (o.isInstancedMesh) o.dispose();
      o.shadow?.map?.dispose();
    });
    geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); texs.forEach((x) => x.dispose());
    env?.dispose?.(); renderer.dispose(); renderer.forceContextLoss?.(); canvas.remove();
  };
  return stage;
}
