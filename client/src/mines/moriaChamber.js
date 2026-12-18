// The Chamber of Mazarbul, behind the Doors of Durin in Shaft 7 (a parody). Its own little three.js room in the mine's
// style: rendered small and stretched with pixelated CSS, the same headlamp and pickaxe, and a pale shaft of light
// falling through a window high in the west wall onto Balin's tomb. Knock the skeleton into the well and the
// ambush in moria.js runs; this file only draws it and moves you about. No mine API, no money, no shift.
import * as THREE from 'three';
import { CHAMBER, RADIUS, chamberBlocked, chamberExit, secretDoorUnlocked, secretDoorTriggered, skeletonInReach, skeletonAimed, createAmbush, knockSkeleton, stepAmbush, swingAtGoblins, goblinLift } from './moria.js';
import { BY_ID } from '../../../server/engine/creatures.js';
import { bugTexture } from '../barn/sprite.js';
import { buildMineHands, drawMineHands, resizeMineHands, stepMineHands, whackMineHands } from './hands.js';
import { bufferSize, watchViewport } from './viewport.js';
import { WALK_SPEED, RUN_SPEED } from './controls.js';

const EYE = 1.35, TURN = 2.3, C = CHAMBER;

function seeded(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
function canvasTex(w, h, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const rgb = (r, g, b) => 'rgb(' + Math.round(r) + ',' + Math.round(g) + ',' + Math.round(b) + ')';
/** Dwarf-cut stone: the mine's speckle, bluer and greyer, with courses of blocks and a few old acid streaks. */
function stoneTex(r, repeat, { blocks = true, acid = true } = {}) {
  return canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#2a3039'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1000; i++) { const v = 30 + Math.floor(r() * 52); g.fillStyle = rgb(v, v * 1.03, v * 1.12); g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1 + Math.floor(r() * 3), 1 + Math.floor(r() * 2)); }
    if (blocks) { g.fillStyle = 'rgba(0,0,0,.6)'; for (let y = 0; y < h; y += 16) { g.fillRect(0, y, w, 1); for (let x = (y / 16) % 2 ? 0 : 16; x < w; x += 32) g.fillRect(x, y, 1, 16); } }
    if (acid) for (let i = 0; i < 2; i++) { const x = Math.floor(r() * w); g.globalAlpha = 0.35; g.fillStyle = '#58c832'; for (let y = 0, len = 8 + r() * 26; y < len; y++) g.fillRect(x, y, 1, 1); g.globalAlpha = 1; }
  }, repeat);
}
function floorTex(r, repeat) {
  return canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#1e2228'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 800; i++) { const v = 22 + Math.floor(r() * 38); g.fillStyle = rgb(v, v * 1.02, v * 1.08); g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2, 1); }
    g.fillStyle = 'rgba(0,0,0,.7)'; for (let k = 0; k < w; k += 32) { g.fillRect(k, 0, 1, h); g.fillRect(0, k, w, 1); } // flagstones
    g.fillStyle = 'rgba(0,0,0,.4)'; for (let i = 0; i < 5; i++) { let x = r() * w, y = r() * h; for (let s = 0; s < 14; s++) { g.fillRect(Math.floor(x), Math.floor(y), 1, 1); x += r() * 2 - 0.5; y += r() * 2 - 1; } } // cracks
  }, repeat);
}
/** The tomb's long side: angular dwarf runes in two bands, and a line for anybody who gets close enough. */
function tombTex() {
  const r = seeded(11);
  return canvasTex(160, 56, (g, w, h) => {
    g.fillStyle = '#4b525b'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const v = 55 + Math.floor(r() * 50); g.fillStyle = rgb(v, v * 1.02, v * 1.08); g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1, 1); }
    g.strokeStyle = '#1a1d22'; g.lineWidth = 1.4; g.strokeRect(4, 4, w - 8, h - 8);
    for (const y of [16, 34]) for (let x = 12; x < w - 12; x += 8) { // cirth: all straight strokes
      g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x, y + 6);
      const k = Math.floor(r() * 4);
      if (k === 0) { g.moveTo(x, y - 6); g.lineTo(x + 4, y - 2); }
      if (k === 1) { g.moveTo(x, y); g.lineTo(x + 4, y - 4); g.moveTo(x, y); g.lineTo(x + 4, y + 4); }
      if (k === 2) { g.moveTo(x, y - 6); g.lineTo(x + 4, y - 2); g.lineTo(x, y + 2); }
      if (k === 3) { g.moveTo(x + 4, y - 6); g.lineTo(x + 4, y + 6); }
      g.stroke();
    }
    g.fillStyle = '#16191d'; g.font = 'bold 6px monospace'; g.textAlign = 'center';
    g.fillText('HERE LIES BALIN, SON OF FUNDIN, LORD OF MORIA', w / 2, h - 9);
    g.fillText('ALSO SHIFT SUPERVISOR', w / 2, h - 3);
  });
}

const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
function mesh(parent, geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }

/** Somebody who got here first, sitting against the well with his back to it. +z is the way he faces. */
function buildSkeleton() {
  const g = new THREE.Group(), bone = lam('#d6c9a4', { emissive: '#1d1a12' }), dark = new THREE.MeshBasicMaterial({ color: '#050403' });
  const rust = lam('#6b4a30', { emissive: '#120a05' });
  const body = new THREE.Group(); g.add(body); // pivots at the rim behind him
  body.position.set(0, 0.16, -0.12);
  const lean = new THREE.Group(); lean.rotation.x = -0.42; body.add(lean); // slumped back against the stone
  const cyl = (r1, r2, h) => new THREE.CylinderGeometry(r1, r2, h, 6);
  mesh(lean, new THREE.BoxGeometry(0.3, 0.1, 0.16), bone, 0, 0.12, 0.12); // pelvis
  for (let i = 0; i < 6; i++) mesh(lean, new THREE.BoxGeometry(0.05, 0.05, 0.05), bone, 0, 0.2 + i * 0.075, 0.08); // spine
  for (let i = 0; i < 5; i++) { // ribs
    const rib = mesh(lean, new THREE.TorusGeometry(0.13 - Math.abs(i - 2) * 0.012, 0.012, 4, 10, Math.PI * 1.35), bone, 0, 0.3 + i * 0.065, 0.14);
    rib.rotation.x = Math.PI / 2; rib.rotation.z = -Math.PI * 0.18 + Math.PI / 2 - Math.PI * 0.675 + Math.PI / 2;
  }
  mesh(lean, new THREE.BoxGeometry(0.34, 0.035, 0.05), bone, 0, 0.66, 0.1); // collarbones
  const head = new THREE.Group(); head.position.set(0.02, 0.78, 0.12); head.rotation.set(0.45, 0.2, 0.42); lean.add(head); // lolling
  const skull = mesh(head, new THREE.SphereGeometry(0.1, 7, 5), bone, 0, 0.04, 0); skull.scale.set(0.9, 1, 1.1);
  for (const s of [-1, 1]) mesh(head, new THREE.SphereGeometry(0.028, 5, 4), dark, s * 0.036, 0.04, 0.088);
  mesh(head, new THREE.BoxGeometry(0.02, 0.025, 0.01), dark, 0, 0.0, 0.1);
  const jaw = mesh(head, new THREE.BoxGeometry(0.11, 0.035, 0.08), bone, 0, -0.06, 0.04); jaw.rotation.x = 0.35; // agape
  const helm = mesh(head, new THREE.SphereGeometry(0.115, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), rust, 0, 0.07, -0.01); helm.rotation.x = -0.25;
  for (const s of [-1, 1]) { // arms: one in his lap, one hung over the rim
    const sh = new THREE.Group(); sh.position.set(s * 0.17, 0.64, 0.1); lean.add(sh);
    sh.rotation.set(s < 0 ? -0.9 : 0.5, 0, s * (s < 0 ? 0.25 : 1.1));
    mesh(sh, cyl(0.022, 0.018, 0.28), bone, 0, -0.14, 0);
    const el = new THREE.Group(); el.position.set(0, -0.28, 0); el.rotation.x = s < 0 ? -1.1 : -0.3; sh.add(el);
    mesh(el, cyl(0.018, 0.015, 0.25), bone, 0, -0.125, 0);
    mesh(el, new THREE.BoxGeometry(0.05, 0.06, 0.02), bone, 0, -0.27, 0);
  }
  for (const s of [-1, 1]) { // knees up, feet out
    const hip = new THREE.Group(); hip.position.set(s * 0.1, 0.1, 0.16); body.add(hip);
    hip.rotation.set(-1.25 + (s > 0 ? 0.2 : 0), s * 0.18, 0);
    mesh(hip, cyl(0.026, 0.022, 0.4), bone, 0, -0.2, 0);
    const knee = new THREE.Group(); knee.position.set(0, -0.4, 0); knee.rotation.x = s > 0 ? 1.0 : 1.5; hip.add(knee);
    mesh(knee, cyl(0.022, 0.018, 0.38), bone, 0, -0.19, 0);
    mesh(knee, new THREE.BoxGeometry(0.06, 0.03, 0.13), bone, 0, -0.39, 0.04);
  }
  // his axe, propped beside him, and a shield that slid off long ago
  const axe = new THREE.Group(); axe.position.set(0.42, 0.16, 0.08); axe.rotation.set(0.25, 0, -0.32); g.add(axe);
  mesh(axe, cyl(0.02, 0.02, 0.9), lam('#4a3622'), 0, 0.45, 0);
  mesh(axe, new THREE.BoxGeometry(0.2, 0.16, 0.02), lam('#7b828a', { emissive: '#0c0e10' }), 0.08, 0.84, 0);
  const shield = mesh(g, new THREE.CylinderGeometry(0.26, 0.26, 0.03, 10), rust, -0.48, 0.2, 0.25); shield.rotation.set(1.25, 0, 0.3);
  return { group: g, body, head, axe };
}

/** A goblin: hunched, all ears and elbows, eyes that see you before your lamp sees them. +z is forward. */
export function buildGoblin(skin, stab, eyeMat) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const skinMat = lam(['#56603f', '#474f34', '#68664a'][skin] || '#56603f', { emissive: '#0b0d06' });
  const rag = lam('#2d2117'), steel = lam('#8a9096', { emissive: '#111316' }), wood = lam('#3d2b1a');
  const torso = mesh(body, new THREE.IcosahedronGeometry(0.27, 0), skinMat, 0, 0.66, 0); torso.scale.set(1, 1.15, 0.8); torso.rotation.x = 0.55;
  mesh(body, new THREE.BoxGeometry(0.36, 0.16, 0.3), rag, 0, 0.42, 0);
  const head = new THREE.Group(); head.position.set(0, 0.95, 0.2); body.add(head);
  const skull = mesh(head, new THREE.DodecahedronGeometry(0.16, 0), skinMat); skull.scale.set(1.05, 0.9, 1);
  for (const s of [-1, 1]) {
    const ear = mesh(head, new THREE.ConeGeometry(0.05, 0.26, 4), skinMat, s * 0.2, 0.06, -0.02); ear.rotation.z = -s * 1.25; ear.rotation.x = -0.3;
    mesh(head, new THREE.SphereGeometry(0.032, 5, 4), eyeMat, s * 0.065, 0.03, 0.13);
  }
  mesh(head, new THREE.BoxGeometry(0.16, 0.05, 0.04), new THREE.MeshBasicMaterial({ color: '#120604' }), 0, -0.07, 0.13);
  for (const s of [-1, 1]) mesh(head, new THREE.BoxGeometry(0.018, 0.03, 0.01), new THREE.MeshBasicMaterial({ color: '#e8dcb0' }), s * 0.045, -0.06, 0.155);
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * 0.25, 0.78, 0.08); body.add(sh);
    mesh(sh, new THREE.BoxGeometry(0.07, 0.42, 0.07), skinMat, 0, -0.2, 0);
    arms.push(sh);
  }
  const weapon = new THREE.Group(); weapon.position.set(0, -0.4, 0.04); arms[1].add(weapon);
  if (stab) { mesh(weapon, new THREE.CylinderGeometry(0.015, 0.015, 1.2, 5), wood, 0, 0.1, 0.25).rotation.x = Math.PI / 2; mesh(weapon, new THREE.ConeGeometry(0.04, 0.16, 4), steel, 0, 0.1, 0.92).rotation.x = Math.PI / 2; }
  else { const b = mesh(weapon, new THREE.BoxGeometry(0.05, 0.02, 0.48), steel, 0, 0, 0.26); b.rotation.y = 0.05; mesh(weapon, new THREE.BoxGeometry(0.14, 0.03, 0.03), wood, 0, 0, 0.02); for (let k = 0; k < 3; k++) mesh(weapon, new THREE.BoxGeometry(0.03, 0.02, 0.04), steel, 0.035, 0, 0.12 + k * 0.12); }
  const legs = [];
  for (const s of [-1, 1]) { const hip = new THREE.Group(); hip.position.set(s * 0.12, 0.42, 0); body.add(hip); mesh(hip, new THREE.BoxGeometry(0.08, 0.42, 0.08), skinMat, 0, -0.2, 0); legs.push(hip); }
  g.scale.setScalar(1.05);
  return { group: g, body, head, arms, legs, weapon };
}

export class ChamberScene {
  constructor(canvas, { reduceMotion = false, lowFlash = false, onEvent, seed = Date.now(), bug = null } = {}) {
    this.reduce = reduceMotion; this.lowFlash = lowFlash; this.onEvent = onEvent;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(1);
    this.scale = 0.34;
    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color('#05080d');
    scene.fog = new THREE.Fog('#070b12', 6, 30);
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.05, 60); scene.add(this.camera);
    this.lamp = new THREE.PointLight('#d9ffc2', 9, 9, 1.6); this.camera.add(this.lamp); // the same headlamp as the mine
    scene.add(new THREE.AmbientLight('#4a5a70', 2.4));
    scene.add(new THREE.HemisphereLight('#86a6cc', '#1a1d14', 1.5));
    const moon = new THREE.DirectionalLight('#a9d2ff', 0.9); moon.position.set(-6.6, 6.3, -4.2); moon.target.position.set(0, 0, 0); scene.add(moon); scene.add(moon.target); // the window's light, catching every edge
    this.pos = new THREE.Vector2(C.spawn.x, C.spawn.z); this.yaw = C.spawn.yaw; this.pitch = 0.04; this.bob = 0;
    this.input = { f: 0, s: 0, t: 0, run: false };
    this.bugLook = bug;
    this.ambush = createAmbush(seed >>> 0, { bug: bug ? { name: bug.name || null } : null });
    this.goblins = new Map(); this.shake = 0; this.aimed = false; this.doorShut = 0; this.raycaster = new THREE.Raycaster();
    this.eyeMat = new THREE.MeshBasicMaterial({ color: '#ffd23a', fog: false });
    this.build(seeded(seed >>> 0 || 5));
    this.hands = buildMineHands();
    if (this.ambush.bug) this.buildBug();
    this.last = performance.now();
    this.loop = this.loop.bind(this);
    this.resize();
    this.stopWatching = watchViewport(canvas, () => this.resize());
    this.raf = requestAnimationFrame(this.loop);
  }

  build(r) {
    const s = this.scene, H = C.height, W2 = C.halfW;
    const wallMat = new THREE.MeshLambertMaterial({ map: stoneTex(r, [7, 3]) });
    const wallMatShort = new THREE.MeshLambertMaterial({ map: stoneTex(r, [9, 3]) });
    const floor = mesh(s, new THREE.PlaneGeometry(W2 * 2, C.zMax - C.zMin), new THREE.MeshLambertMaterial({ map: floorTex(r, [7, 9]) }), 0, 0, 0); floor.rotation.x = -Math.PI / 2;
    const ceil = mesh(s, new THREE.PlaneGeometry(W2 * 2, C.zMax - C.zMin), new THREE.MeshLambertMaterial({ map: stoneTex(r, [7, 9], { blocks: false }), color: '#6f7a88' }), 0, H, 0); ceil.rotation.x = Math.PI / 2;
    // the long walls, and the back wall
    const west = mesh(s, new THREE.PlaneGeometry(C.zMax - C.zMin, H), wallMatShort, -W2, H / 2, 0); west.rotation.y = Math.PI / 2;
    const east = mesh(s, new THREE.PlaneGeometry(C.zMax - C.zMin, H), wallMatShort, W2, H / 2, 0); east.rotation.y = -Math.PI / 2;
    mesh(s, new THREE.PlaneGeometry(W2 * 2, H), wallMat, 0, H / 2, C.zMin);
    // the south wall, with the Doors in it
    const dw = C.door.halfW, dh = 2.4, south = (w, h, x, y) => { const m = mesh(s, new THREE.PlaneGeometry(w, h), wallMat, x, y, C.zMax); m.rotation.y = Math.PI; };
    south(W2 - dw, H, -(dw + (W2 - dw) / 2), H / 2); south(W2 - dw, H, dw + (W2 - dw) / 2, H / 2); south(dw * 2, H - dh, 0, dh + (H - dh) / 2);
    // a heavy cornice and ribs across the vault
    const trim = lam('#3a4048');
    for (const z of [-6.6, -2.2, 2.2, 6.6]) { mesh(s, new THREE.BoxGeometry(W2 * 2, 0.35, 0.4), trim, 0, H - 0.18, z); }
    for (const x of [-W2 + 0.15, W2 - 0.15]) mesh(s, new THREE.BoxGeometry(0.3, 0.3, C.zMax - C.zMin), trim, x, H - 0.6, 0);
    // pillars: fluted, chipped, one snapped off halfway
    const pillarMat = new THREE.MeshLambertMaterial({ map: stoneTex(r, [2, 3], { blocks: false, acid: false }), color: '#9aa3ad', flatShading: true });
    for (const p of C.pillars) {
      const h = p.broken ? 2.3 : H;
      const col = mesh(s, new THREE.CylinderGeometry(p.r * 0.9, p.r, h, 10), pillarMat, p.x, h / 2, p.z); col.rotation.y = r() * Math.PI;
      mesh(s, new THREE.BoxGeometry(p.r * 2.5, 0.3, p.r * 2.5), trim, p.x, 0.15, p.z);
      if (!p.broken) mesh(s, new THREE.BoxGeometry(p.r * 2.4, 0.36, p.r * 2.4), trim, p.x, H - 0.5, p.z);
      else for (let k = 0; k < 7; k++) { const rk = mesh(s, new THREE.DodecahedronGeometry(0.12 + r() * 0.22, 0), pillarMat, p.x + (r() - 0.5) * 2.2, 0.08, p.z + (r() - 0.5) * 2.2); rk.rotation.set(r() * 3, r() * 3, r() * 3); }
    }
    // dark doorways in the walls: where the goblins live
    const hole = new THREE.MeshBasicMaterial({ color: '#010203' });
    const archShape = new THREE.Shape(); archShape.moveTo(-0.65, 0); archShape.lineTo(-0.65, 1.7); archShape.absarc(0, 1.7, 0.65, Math.PI, 0, true); archShape.lineTo(0.65, 0); archShape.closePath();
    const archGeo = new THREE.ShapeGeometry(archShape, 8);
    this.archLights = [];
    for (const [ax, az] of C.arches) {
      const a = new THREE.Group(); s.add(a);
      a.position.set(ax === -W2 ? -W2 + 0.02 : ax === W2 ? W2 - 0.02 : ax, 0, az === C.zMin ? C.zMin + 0.02 : az);
      a.rotation.y = ax === -W2 ? Math.PI / 2 : ax === W2 ? -Math.PI / 2 : 0;
      mesh(a, archGeo, hole);
      for (const sx of [-1, 1]) mesh(a, new THREE.BoxGeometry(0.16, 1.8, 0.16), trim, sx * 0.72, 0.9, 0.04);
      mesh(a, new THREE.BoxGeometry(1.7, 0.18, 0.18), trim, 0, 2.45, 0.04);
      const cold = new THREE.PointLight('#5f8fc4', 1.6, 3.2, 1.6); cold.position.set(0, 1.2, 0.9); a.add(cold); // a draught of cold light from each doorway
    }
    // Hidden secret door on the east wall opposite the well: completely invisible until the skeleton drops,
    // and even then only a subtle hairline dark stone seam / barely ajar edge (not apparent from across the room).
    const sd = C.secretDoor;
    const sdGroup = new THREE.Group();
    sdGroup.position.set(W2 - 0.015, 0, sd.z);
    sdGroup.rotation.y = -Math.PI / 2;
    sdGroup.visible = false;
    const seamMat = new THREE.MeshBasicMaterial({ color: '#050608' });
    const slabMat = new THREE.MeshStandardMaterial({ map: stoneTex(seeded(77), [1, 2], { acid: false }), roughness: 0.95, color: '#8f96a0' });
    // Dark recessed slit behind the barely-ajar stone slab
    mesh(sdGroup, new THREE.PlaneGeometry(sd.halfW * 2, sd.h), seamMat, 0, sd.h / 2, 0.005);
    // Stone slab itself, blending with the wall and pivoted slightly ajar on the hinge side
    const sdSlab = mesh(sdGroup, new THREE.BoxGeometry(sd.halfW * 1.92, sd.h - 0.06, 0.08), slabMat, -0.05, sd.h / 2, 0.02);
    sdSlab.rotation.y = -0.06;
    // Hairline dark outline grooves
    mesh(sdGroup, new THREE.BoxGeometry(0.03, sd.h, 0.03), seamMat, sd.halfW, sd.h / 2, 0.03);
    mesh(sdGroup, new THREE.BoxGeometry(sd.halfW * 2, 0.03, 0.03), seamMat, 0, sd.h, 0.03);
    s.add(sdGroup);
    this.secretDoorGroup = sdGroup;
    // the window high in the west wall, where the light comes in
    const [lx, ly, lz] = C.light.from, [tx, ty, tz] = C.light.to;
    const win = mesh(s, new THREE.PlaneGeometry(1.0, 1.3), new THREE.MeshBasicMaterial({ color: '#dff3ff', fog: false }), -W2 + 0.03, ly, lz); win.rotation.y = Math.PI / 2;
    const spot = new THREE.SpotLight('#d4f0ff', 1100, 0, 0.24, 0.6, 2); spot.position.set(lx + 0.3, ly, lz); spot.target.position.set(tx, ty, tz); s.add(spot); s.add(spot.target);
    this.spot = spot;
    const bounce = new THREE.PointLight('#8ec3ea', 6, 9, 1.4); bounce.position.set(tx, 2.4, tz); s.add(bounce);
    // the beam itself: two nested cones of pale light, brightest where it comes in
    const from = new THREE.Vector3(lx, ly, lz), to = new THREE.Vector3(tx, ty - 0.05, tz), axis = from.clone().sub(to), len = axis.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize());
    this.beams = [];
    for (const [rTop, rBot, op] of [[0.45, 0.95, 0.95], [0.75, 1.7, 0.38]]) {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uColor: { value: new THREE.Color('#bfe6ff') }, uTime: { value: 0 }, uOpacity: { value: op } },
        vertexShader: ['varying vec2 vUv; varying vec3 vN; varying vec3 vV;', 'void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }'].join('\n'),
        fragmentShader: ['uniform vec3 uColor; uniform float uTime; uniform float uOpacity; varying vec2 vUv; varying vec3 vN; varying vec3 vV;',
          'void main() { float edge = pow(abs(dot(vN, vV)), 1.5); float along = smoothstep(0.0, 0.18, vUv.y) * (0.4 + 0.6 * vUv.y);',
          '  float drift = 0.85 + 0.15 * sin(uTime * 0.6 + vUv.y * 9.0 + vUv.x * 12.0);', '  gl_FragColor = vec4(uColor, edge * along * drift * uOpacity); }'].join('\n'),
      });
      const beam = mesh(s, new THREE.CylinderGeometry(rTop, rBot, len, 20, 1, true), mat); beam.position.copy(from.clone().add(to).multiplyScalar(0.5)); beam.quaternion.copy(q);
      this.beams.push(mat);
    }
    // the pool of light on the floor round the tomb
    const pool = mesh(s, new THREE.CircleGeometry(1.9, 20), new THREE.MeshBasicMaterial({ color: '#9fd6ff', transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }), tx + 0.3, 0.012, tz + 0.1); pool.rotation.x = -Math.PI / 2; pool.scale.set(1.25, 1, 1);
    // dust turning in the light
    const N = this.reduce ? 60 : 130, pts = new Float32Array(N * 3); this.motes = [];
    for (let i = 0; i < N; i++) { const k = r(), rad = (0.35 + k * 0.9) * Math.sqrt(r()), a = r() * Math.PI * 2; this.motes.push({ k, rad, a, sp: 0.1 + r() * 0.25, ph: r() * 6 }); }
    this.moteGeo = new THREE.BufferGeometry(); this.moteGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.moteAxis = { from, to, side1: new THREE.Vector3(0, 0, 1).cross(axis).normalize(), side2: null };
    this.moteAxis.side2 = axis.clone().normalize().cross(this.moteAxis.side1).normalize();
    s.add(new THREE.Points(this.moteGeo, new THREE.PointsMaterial({ color: '#e6f6ff', size: 0.025, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })));
    this.stepMotes(0);
    // Balin's tomb
    const T = C.tomb, tombMat = lam('#7c8590', { map: tombTex(), emissive: '#06080a', flatShading: false }), lidMat = lam('#9aa4ae', { emissive: '#07090b' });
    const tomb = new THREE.Group(); tomb.position.set(T.x, 0, T.z); s.add(tomb);
    const side = [lidMat, lidMat, lidMat, lidMat, tombMat, tombMat];
    mesh(tomb, new THREE.BoxGeometry(T.halfW * 2, T.h - 0.17, T.halfD * 2), side, 0, (T.h - 0.17) / 2, 0);
    mesh(tomb, new THREE.BoxGeometry(T.halfW * 2 + 0.2, 0.17, T.halfD * 2 + 0.16), lidMat, 0, T.h - 0.085, 0);
    mesh(tomb, new THREE.BoxGeometry(T.halfW * 2 + 0.3, 0.12, T.halfD * 2 + 0.3), trim, 0, 0.06, 0);
    const book = new THREE.Group(); book.position.set(0.55, T.h + 0.02, 0.18); book.rotation.set(0, 0.35, 0); tomb.add(book); // the Book of Mazarbul, open at the last page
    for (const sx of [-1, 1]) { const pg = mesh(book, new THREE.BoxGeometry(0.2, 0.03, 0.27), lam('#cbb98e', { emissive: '#1a160c' }), sx * 0.1, 0.015, 0); pg.rotation.z = -sx * 0.08; }
    mesh(book, new THREE.BoxGeometry(0.44, 0.015, 0.3), lam('#4a2418'), 0, -0.005, 0);
    // the well, its windlass and bucket, and the skeleton propped against it
    const Wl = C.well, well = new THREE.Group(); well.position.set(Wl.x, 0, Wl.z); s.add(well); this.well = well;
    const wellStone = new THREE.MeshLambertMaterial({ map: stoneTex(r, [4, 1], { acid: false }), color: '#a2abb5', side: THREE.DoubleSide });
    mesh(well, new THREE.CylinderGeometry(Wl.plinth, Wl.plinth + 0.06, 0.16, 8), trim, 0, 0.08, 0);
    mesh(well, new THREE.CylinderGeometry(Wl.r, Wl.r + 0.04, 0.6, 12, 1, true), wellStone, 0, 0.46, 0);
    const rim = mesh(well, new THREE.TorusGeometry(Wl.r - 0.06, 0.09, 5, 14), lam('#7e8792'), 0, 0.77, 0); rim.rotation.x = Math.PI / 2;
    mesh(well, new THREE.CylinderGeometry(Wl.r - 0.12, Wl.r - 0.12, 7, 12, 1, true), new THREE.MeshBasicMaterial({ color: '#020304', side: THREE.BackSide }), 0, -2.75, 0);
    const pit = mesh(well, new THREE.CircleGeometry(Wl.r - 0.1, 14), new THREE.MeshBasicMaterial({ color: '#000000' }), 0, 0.2, 0); pit.rotation.x = -Math.PI / 2;
    const beamWood = lam('#3b2c1c');
    for (const sx of [-1, 1]) mesh(well, new THREE.BoxGeometry(0.1, 1.35, 0.1), beamWood, sx * (Wl.r + 0.02), 0.82, -0.15);
    this.crank = mesh(well, new THREE.CylinderGeometry(0.06, 0.06, Wl.r * 2 + 0.2, 6), beamWood, 0, 1.42, -0.15); this.crank.rotation.z = Math.PI / 2;
    const bucket = new THREE.Group(); bucket.position.set(0.5, 0.86, -0.25); bucket.rotation.z = 0.25; well.add(bucket); this.bucket = bucket;
    mesh(bucket, new THREE.CylinderGeometry(0.14, 0.11, 0.22, 8), lam('#5a3e24'), 0, 0.11, 0);
    for (const y of [0.04, 0.18]) mesh(bucket, new THREE.TorusGeometry(0.13 + (y - 0.04) * 0.15, 0.012, 3, 10), lam('#4b4f52'), 0, y, 0).rotation.x = Math.PI / 2;
    this.chain = mesh(well, new THREE.CylinderGeometry(0.012, 0.012, 1, 4), lam('#666b6f', { emissive: '#0a0a0a' }), 0, 0, 0);
    this.bucketFall = null;
    const sk = buildSkeleton(); sk.group.position.set(C.skeleton.x, 0, C.skeleton.z); s.add(sk.group); this.skeleton = sk;
    this.skeletonHit = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.2, 0.9), new THREE.MeshBasicMaterial({ visible: false })); this.skeletonHit.position.set(C.skeleton.x, 0.6, C.skeleton.z + 0.1); s.add(this.skeletonHit);
    this.tumble = null;
    // chests, toppled and looted
    const woodMat = lam('#4a3320', { emissive: '#0a0604' }), iron = lam('#3c4044');
    for (const c of C.chests) {
      const ch = new THREE.Group(); ch.position.set(c.x, 0, c.z); ch.rotation.y = c.rot; s.add(ch);
      mesh(ch, new THREE.BoxGeometry(c.halfW * 2, 0.5, c.halfD * 2), woodMat, 0, 0.25, 0);
      for (const bx of [-0.6, 0.6]) mesh(ch, new THREE.BoxGeometry(0.05, 0.52, c.halfD * 2 + 0.02), iron, bx * c.halfW, 0.26, 0);
      const lid = new THREE.Group(); lid.position.set(0, 0.5, -c.halfD); lid.rotation.x = -1.9 + r() * 0.4; ch.add(lid);
      mesh(lid, new THREE.BoxGeometry(c.halfW * 2, 0.08, c.halfD * 2), woodMat, 0, 0.04, c.halfD);
    }
    // the floor: rubble, bones, broken spears, a helmet nobody came back for, and acid that found its way down
    const boneMat = lam('#cbbd98', { emissive: '#141108' }), rubble = lam('#5d6570');
    for (let i = 0; i < 70; i++) {
      const x = (r() - 0.5) * (W2 * 2 - 1), z = C.zMin + 0.6 + r() * (C.zMax - C.zMin - 2.4);
      if (chamberBlocked(x, z, { r: 0.1 }) || Math.abs(x) < 1 && z > 5) continue;
      const k = r();
      if (k < 0.45) { const rk = mesh(s, new THREE.DodecahedronGeometry(0.06 + r() * 0.16, 0), rubble, x, 0.05, z); rk.rotation.set(r() * 3, r() * 3, r() * 3); rk.scale.y = 0.6; }
      else if (k < 0.75) { const b = mesh(s, new THREE.CylinderGeometry(0.02, 0.025, 0.25 + r() * 0.2, 5), boneMat, x, 0.03, z); b.rotation.set(Math.PI / 2, 0, r() * 3); }
      else if (k < 0.9) { const sp = mesh(s, new THREE.CylinderGeometry(0.014, 0.014, 1 + r() * 0.8, 4), lam('#3a2a1a'), x, 0.04, z); sp.rotation.set(Math.PI / 2, 0, r() * 3); }
      else { const hm = mesh(s, new THREE.SphereGeometry(0.13, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), lam('#585e63', { emissive: '#08090a' }), x, 0.0, z); hm.rotation.set(r() - 0.5, 0, 2.6 + r()); }
    }
    for (const [x, z] of [[-5.6, -7.6], [6.1, 3.4], [5.2, -7.9]]) { // acid seeping in, as everywhere else on Shaft 7
      const pd = mesh(s, new THREE.CircleGeometry(0.35, 10), new THREE.MeshBasicMaterial({ color: '#4fc22a' }), x, 0.014, z); pd.rotation.x = -Math.PI / 2;
      const gl = new THREE.PointLight('#6dff3a', 2.2, 3.2, 1.6); gl.position.set(x, 0.4, z); s.add(gl);
    }
    // the Doors, from the inside: standing open onto the tunnel, until something shuts them
    const doorMat = lam('#252c35', { emissive: '#04070a' });
    this.innerLeaves = [];
    for (const sx of [-1, 1]) {
      const hinge = new THREE.Group(); hinge.position.set(sx * dw, 0, C.zMax - 0.03); s.add(hinge);
      mesh(hinge, new THREE.BoxGeometry(dw, dh, 0.08), doorMat, -sx * dw / 2, dh / 2, 0);
      this.innerLeaves.push({ hinge, side: sx });
    }
    const passage = mesh(s, new THREE.BoxGeometry(dw * 2, dh, 1.4), new THREE.MeshLambertMaterial({ color: '#0e140c', side: THREE.BackSide }), 0, dh / 2, C.zMax + 0.7);
    void passage;
    const tunnelGlow = new THREE.PointLight('#8dff5a', 2.5, 4, 1.6); tunnelGlow.position.set(0, 1, C.zMax + 1); s.add(tunnelGlow); this.tunnelGlow = tunnelGlow;
  }

  stepMotes(t) {
    const a = this.moteAxis, p = this.moteGeo.attributes.position.array;
    const v = new THREE.Vector3();
    this.motes.forEach((m, i) => {
      const k = (m.k + t * m.sp * 0.02) % 1, ang = m.a + t * m.sp * 0.4;
      v.copy(a.to).lerp(a.from, k);
      const rad = m.rad * (1 - k * 0.5) + Math.sin(t * 0.7 + m.ph) * 0.06;
      v.addScaledVector(a.side1, Math.cos(ang) * rad).addScaledVector(a.side2, Math.sin(ang) * rad);
      p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z;
    });
    this.moteGeo.attributes.position.needsUpdate = true;
  }

  blocked(x, z) { return chamberBlocked(x, z, { doorOpen: !this.doorShut, skeleton: this.ambush.phase === 'calm' }); }
  walk(dt) {
    const { f, s } = this.input;
    if (this.dying != null || !(f || s)) return 0;
    const sp = (this.input.run ? RUN_SPEED : WALK_SPEED) * dt * (f && s ? 0.75 : 1);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const dx = (fx * f + rx * s) * sp, dz = (fz * f + rz * s) * sp, x0 = this.pos.x, z0 = this.pos.y;
    if (!this.blocked(this.pos.x + dx, this.pos.y)) this.pos.x += dx;
    if (!this.blocked(this.pos.x, this.pos.y + dz)) this.pos.y += dz;
    this.bob += dt * 9;
    if (!this.exited && !this.doorShut && chamberExit(this.pos.x, this.pos.y)) { this.exited = true; this.onEvent?.('exit'); }
    if (!this.exited && !this.secretEntered && secretDoorTriggered(this.pos.x, this.pos.y, this.ambush)) {
      this.secretEntered = true;
      this.onEvent?.('secret-door', this.ambush);
    }
    return Math.hypot(this.pos.x - x0, this.pos.y - z0);
  }
  /** The pick comes down. Returns what it hit: 'skeleton', 'goblin', 'stone' or 'air'. */
  swing() {
    if (this.dying != null) return 'none';
    const now = performance.now(); if (now - (this.swungAt || 0) < 300) return 'none'; this.swungAt = now;
    whackMineHands(this.hands);
    const a = this.ambush;
    if (a.phase === 'calm' && skeletonInReach(this.pos.x, this.pos.y, this.yaw)) { this.knock(); return 'skeleton'; }
    const n = swingAtGoblins(a, this.pos.x, this.pos.y, this.yaw);
    if (n) { if (!this.reduce) { this.shake = Math.max(this.shake, 0.9); this.hitStop = 0.07; } this.flashHit = performance.now(); return 'goblin'; }
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    return chamberBlocked(this.pos.x + fx * 1.2, this.pos.y + fz * 1.2, { r: 0.05 }) ? 'stone' : 'air';
  }
  knock() {
    if (!knockSkeleton(this.ambush)) return;
    this.tumble = { t: 0, skull: { x: 0, y: 0, z: 0, vx: 0.4, vy: 2.2, vz: -0.8 } };
    if (!this.reduce) this.shake = Math.max(this.shake, 0.5);
  }
  /** A tap on the skeleton swings at it (it still has to be in reach). */
  tapsSkeleton(clientX, clientY) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(v, this.camera);
    return this.raycaster.intersectObject(this.skeletonHit, false).length > 0;
  }
  /** Face the skeleton (tests and the e2e script). */
  faceSkeleton() { this.yaw = Math.atan2(-(C.skeleton.x - this.pos.x), -(C.skeleton.z - this.pos.y)); }

  stepTumble(dt) {
    const tb = this.tumble; if (!tb) return;
    tb.t += dt;
    const sk = this.skeleton, b = sk.body, k = tb.t;
    if (k < 0.6) { b.rotation.x = -((k / 0.6) ** 2) * 1.3; } // he tips back over the rim
    else {
      const u = k - 0.6;
      b.rotation.x = -1.3 - u * 5; b.rotation.z = u * 2.2;
      b.position.z = -0.12 - Math.min(1, u * 2.4) * 0.95; b.position.y = 0.16 + Math.min(0.25, u * 1.2) - u * u * 9.8 * 0.5;
      if (b.position.y < -6) b.visible = false;
    }
    if (k > 0.2) { // the axe clatters after him
      const u = k - 0.2; sk.axe.rotation.z = -0.32 - u * 6; sk.axe.position.z = 0.08 - Math.min(1, u * 2) * 1.05; sk.axe.position.y = 0.16 + Math.min(0.2, u) - u * u * 4.9;
      if (sk.axe.position.y < -6) sk.axe.visible = false;
    }
    sk.head.rotation.x += dt * 4;
    // the bucket and chain go in after him
    const bt = k - 0.55;
    if (bt > 0) {
      this.bucket.position.x = 0.5 - Math.min(1, bt * 2.5) * 0.5; this.bucket.position.y = 0.86 - bt * bt * 4.9; this.bucket.rotation.z = 0.25 + bt * 7;
      if (this.bucket.position.y < -6) this.bucket.visible = false;
      this.crank.rotation.x = bt * 30; // the windlass spins
    }
    const by = this.bucket.position.y, top = 1.42; // the chain from the crank to the bucket
    this.chain.visible = this.bucket.visible;
    this.chain.scale.y = Math.max(0.01, top - by - 0.2); this.chain.position.set(this.bucket.position.x * 0.6, (top + by + 0.2) / 2, -0.2);
    if (k > 4) this.tumble.done = true;
  }

  /** Your bug, the same floating pixel sprite that follows you through the tunnels. */
  buildBug() {
    const look = this.bugLook || {};
    const g = new THREE.Group();
    let m;
    const species = BY_ID[look.species];
    if (species) {
      const tex = bugTexture(THREE, species, look.style || null);
      m = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    } else {
      m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: '#c8e06a' })); m.scale.set(1.4, 0.7, 1);
    }
    m.position.y = 0.55; g.add(m);
    const glow = new THREE.PointLight('#b6ff7a', 4.2, 3.2); glow.position.set(0, 0.7, 0); g.add(glow);
    this.scene.add(g);
    this.bugMesh = { group: g, mesh: m, glow };
  }
  syncBug(now) {
    const b = this.ambush.bug, bm = this.bugMesh; if (!b || !bm) return;
    if (b.state === 'gone' || b.y < -5) { bm.group.visible = false; return; }
    const t = now / 1000;
    bm.group.position.set(b.x, b.y + (this.reduce ? 0 : Math.abs(Math.sin(t * (b.state === 'fight' ? 12 : 6))) * 0.08), b.z);
    // the sprite turns to face the camera, like in the tunnels; it shakes when the pack has it
    bm.mesh.rotation.z = (b.state === 'overpowered' || b.state === 'drag' || b.state === 'down') && !this.reduce ? Math.sin(t * 30) * 0.45 : (b.lunge > 0 ? -0.3 : 0);
    bm.mesh.rotation.y = 0;
    if (b.lunge > 0.2) bm.group.position.y += 0.25;
  }

  syncGoblins(now, dt) {
    for (const g of this.ambush.goblins) {
      let m = this.goblins.get(g.id);
      if (!m) { m = buildGoblin(g.skin, g.stab, this.eyeMat); this.goblins.set(g.id, m); this.scene.add(m.group); m.seen = 0; }
      m.seen += dt;
      const t = now / 1000 + g.id, run = g.knocked > 0 ? 0 : 1, gr = m.group;
      const lift = this.reduce ? goblinLift(g) * 0.4 : goblinLift(g);
      gr.position.set(g.x, lift + (this.reduce ? 0 : Math.abs(Math.sin(t * 11)) * 0.06 * run), g.z);
      if (g.busy) gr.rotation.y = Math.atan2(this.ambush.bug.x - g.x, this.ambush.bug.z - g.z);
      else gr.rotation.y = Math.atan2(this.pos.x - g.x, this.pos.y - g.z);
      if (g.knocked > 0 && g.flung && !this.reduce) { // tumbling head over heels as it flies back
        const u = 1 - g.knocked / (g.knockMax || 1);
        m.body.rotation.x = -u * Math.PI * 2 * (u < 0.8 ? 1 : 1) ;
        if (u > 0.8) m.body.rotation.x = -Math.PI * 1.6 * (1 - u) / 0.2 - 0.0;
        m.body.rotation.z = (g.spin || 0) * u;
      } else { m.body.rotation.x = g.knocked > 0 ? -0.6 : 0.15 + g.lunge * 1.6; m.body.rotation.z = 0; }
      for (const [i, l] of m.legs.entries()) l.rotation.x = this.reduce ? 0 : Math.sin(t * 14 + i * Math.PI) * 0.8 * run;
      m.arms[0].rotation.x = -0.4 + Math.sin(t * 9) * 0.4;
      m.arms[1].rotation.x = g.lunge > 0 ? -2.4 + (0.28 - g.lunge) * 9 : -1.2 + Math.sin(t * 7) * 0.3;
      m.head.rotation.z = this.reduce ? 0 : Math.sin(t * 5) * 0.2;
      gr.scale.setScalar(1.05 * Math.min(1, m.seen * 4));
    }
  }

  resize() {
    const c = this.renderer.domElement, w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
    if (!w || !h || (this.sizedW === w && this.sizedH === h)) return;
    this.sizedW = w; this.sizedH = h;
    const [bw, bh] = bufferSize(w, h, this.scale);
    this.renderer.setSize(bw, bh, false);
    this.camera.aspect = w / h;
    const minH = (76 * Math.PI) / 180;
    this.camera.fov = Math.min(105, Math.max(72, (2 * Math.atan(Math.tan(minH / 2) / this.camera.aspect) * 180) / Math.PI));
    this.camera.updateProjectionMatrix();
    if (this.hands) resizeMineHands(this.hands, w / h);
  }

  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    if (now - (this.sizeAt || 0) > 400) { this.sizeAt = now; this.resize(); }
    if (this.dying == null) this.yaw -= this.input.t * TURN * dt;
    const moved = this.walk(dt);
    const a = this.ambush, phase0 = a.phase;
    let adt = dt; if (this.hitStop > 0) { this.hitStop -= dt; adt = dt * 0.08; }
    stepAmbush(a, adt, this.pos.x, this.pos.y);
    if (this.secretDoorGroup) this.secretDoorGroup.visible = secretDoorUnlocked(a);
    while (a.events.length) {
      const e = a.events.shift();
      if (e === 'doors-slam') { this.doorShut = now; if (!this.reduce) this.shake = Math.max(this.shake, 1.2); }
      if (e === 'splash' && !this.reduce) this.shake = Math.max(this.shake, 0.9);
      if (e === 'drum' && !this.reduce) this.shake = Math.max(this.shake, 0.35);
      if (e === 'hit' && !this.reduce) this.shake = Math.max(this.shake, 1.1);
      if (e === 'dead') this.dying = now;
      this.onEvent?.(e, a);
    }
    if (phase0 !== a.phase) this.onEvent?.('phase', a);
    this.stepTumble(dt);
    this.syncGoblins(now, dt);
    this.syncBug(now);
    const aim = a.phase === 'calm' && skeletonAimed(this.pos.x, this.pos.y, this.yaw);
    if (aim !== this.aimed) { this.aimed = aim; this.onEvent?.('aim', aim); }
    // the Doors slam shut behind you when the drums start
    const shut = this.doorShut ? Math.min(1, (now - this.doorShut) / (this.reduce ? 1 : 260)) : 0;
    for (const l of this.innerLeaves) l.hinge.rotation.y = l.side * (1 - shut) * 1.7;
    this.tunnelGlow.intensity = 2.5 * (1 - shut);
    // light
    const t = now / 1000;
    for (const b of this.beams) b.uniforms.uTime.value = t;
    if (!this.reduce) this.stepMotes(t);
    let lamp = 9;
    if (!this.reduce && !this.lowFlash && (a.phase === 'drums' || a.phase === 'swarm')) lamp -= 2.2 * Math.max(0, Math.sin(t * 23) * Math.sin(t * 3.1));
    this.lamp.intensity += (lamp - this.lamp.intensity) * (1 - Math.exp(-dt * 8));
    // camera
    const dying = this.dying != null ? Math.min(1, (now - this.dying) / (this.reduce ? 1 : 1100)) : 0;
    const e = 1 - (1 - dying) ** 3;
    this.camera.position.set(this.pos.x, EYE - e * 1.05 + (dying ? 0 : Math.sin(this.bob) * 0.045), this.pos.y);
    this.camera.rotation.set(this.pitch + e * 0.35, this.yaw, e * 1.2, 'YXZ');
    if (this.shake > 0 && !this.reduce) {
      const k = this.shake;
      this.camera.position.x += (Math.random() - 0.5) * 0.07 * k; this.camera.position.y += (Math.random() - 0.5) * 0.05 * k;
      this.camera.rotation.z += (Math.random() - 0.5) * 0.04 * k; this.shake = Math.max(0, this.shake - dt * 3.2);
    }
    this.renderer.render(this.scene, this.camera);
    if (this.hands) {
      stepMineHands(this.hands, dt, { distance: moved, mining: false, hidden: this.dying != null, reduce: this.reduce });
      if (this.hands.group.visible) drawMineHands(this.hands, this.renderer);
    }
    this.raf = requestAnimationFrame(this.loop);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.stopWatching?.();
    const res = new Set();
    for (const root of [this.scene, this.hands?.scene, this.hands?.blit].filter(Boolean)) root.traverse((o) => {
      if (o.geometry) res.add(o.geometry);
      for (const m of [].concat(o.material || [])) { res.add(m); if (m.map) res.add(m.map); }
    });
    for (const x of res) x.dispose?.();
    this.hands?.target.dispose();
    this.renderer.dispose();
  }
}
