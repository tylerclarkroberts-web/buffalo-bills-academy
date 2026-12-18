// Deep Moria 3D scene: long dark descending tunnel, enormous 28m vaulted hall (spiral pillars, checkered floor,
// violet shadows & distant fiery glow), lost bug rescue, goblins crawling up the pillars, red light & slow
// approaching Balrog, and the narrow arched Bridge of Khazad-dûm over the chasm to the exit.
import * as THREE from 'three';
import {
  DEEP, DEEP_RADIUS, HALL_Y, HALL_HEIGHT, deepFloorY, deepBlocked,
  createDeepState, stepDeep, swingDeepGoblins,
} from './moriaDeep.js';
import { goblinLift } from './moria.js';
import { buildGoblin } from './moriaChamber.js';
import { BY_ID } from '../../../server/engine/creatures.js';
import { bugTexture } from '../barn/sprite.js';
import { buildMineHands, drawMineHands, resizeMineHands, stepMineHands, whackMineHands } from './hands.js';
import { bufferSize, watchViewport } from './viewport.js';

const EYE = 1.5;
const TURN = 2.25;
const DEEP_WALK = 4.6; // comfortably outruns tunnel goblins (3.35-3.8 m/s) on both desktop and mobile
const DEEP_RUN = 6.0;

function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}

function canvasTex(w, h, draw, repeat = [1, 1], { pixel = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (pixel) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
  else { t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; }
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const rgb = (r, g, b) => `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;

function darkTunnelTex(r, repeat) {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#1b1822'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) {
      const v = 18 + Math.floor(r() * 34);
      g.fillStyle = rgb(v * 0.96, v * 0.9, v * 1.12);
      g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2 + Math.floor(r() * 4), 2 + Math.floor(r() * 3));
    }
    g.fillStyle = 'rgba(0,0,0,0.65)';
    for (let y = 0; y < h; y += 24) {
      g.fillRect(0, y, w, 2);
      for (let x = ((y / 24) % 2) ? 0 : 24; x < w; x += 48) g.fillRect(x, y, 2, 24);
    }
  }, repeat);
}

/** Checkered marble/slate stone floor for the enormous vaulted hall (Reference Image 1). */
function checkerFloorTex(repeat) {
  const r = seeded(303);
  return canvasTex(128, 128, (g, w, h) => {
    const half = w / 2;
    for (let ty = 0; ty < 2; ty++) {
      for (let tx = 0; tx < 2; tx++) {
        const light = (tx + ty) % 2 === 0;
        g.fillStyle = light ? '#463956' : '#181122';
        g.fillRect(tx * half, ty * half, half, half);
        // subtle stone marbling
        for (let i = 0; i < 180; i++) {
          const v = light ? 58 + Math.floor(r() * 34) : 14 + Math.floor(r() * 20);
          g.fillStyle = rgb(v * 1.05, v * 0.88, v * 1.18);
          g.fillRect(tx * half + Math.floor(r() * half), ty * half + Math.floor(r() * half), 2 + Math.floor(r() * 4), 1 + Math.floor(r() * 2));
        }
      }
    }
    // crisp dark grout lines
    g.fillStyle = 'rgba(6,3,10,0.75)';
    g.fillRect(0, 0, w, 2); g.fillRect(0, half - 1, w, 2);
    g.fillRect(0, 0, 2, h); g.fillRect(half - 1, 0, 2, h);
  }, repeat);
}

/** Carved spiral-fluted stone column texture (Reference Image 1). */
function spiralPillarTex(repeat) {
  const r = seeded(404);
  return canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#261e30'; g.fillRect(0, 0, w, h);
    // diagonal carved spiral stone bands
    for (let band = -4; band < 12; band++) {
      const y0 = band * 36;
      g.strokeStyle = 'rgba(84, 66, 98, 0.55)';
      g.lineWidth = 10;
      g.beginPath(); g.moveTo(0, y0); g.lineTo(w, y0 + 64); g.stroke();
      g.strokeStyle = 'rgba(8, 5, 14, 0.78)';
      g.lineWidth = 5;
      g.beginPath(); g.moveTo(0, y0 + 10); g.lineTo(w, y0 + 74); g.stroke();
    }
    for (let i = 0; i < 1800; i++) {
      const v = 22 + Math.floor(r() * 38);
      g.fillStyle = rgb(v * 1.02, v * 0.9, v * 1.1);
      g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2, 2);
    }
  }, repeat);
}

/** Pale weathered dwarven stonework for the Chasm & Bridge of Khazad-dûm (Reference Image 2). */
function chasmStoneTex(repeat) {
  const r = seeded(505);
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#625a50'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) {
      const v = 68 + Math.floor(r() * 52);
      g.fillStyle = rgb(v * 1.04, v * 0.98, v * 0.88);
      g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2 + Math.floor(r() * 4), 2 + Math.floor(r() * 3));
    }
    g.fillStyle = 'rgba(22,18,14,0.55)';
    for (let y = 0; y < h; y += 22) {
      g.fillRect(0, y, w, 2);
      for (let x = ((y / 22) % 2) ? 0 : 28; x < w; x += 56) g.fillRect(x, y, 2, 22);
    }
  }, repeat);
}

function addMesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

/** Build a pointed gothic arch rib between two points (x1,z1) and (x2,z2) rising from yBase to yPeak. */
function addGothicArch(parent, mat, x1, z1, x2, z2, yBase, yPeak, thickness = 0.55) {
  const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
  const dx = x2 - x1, dz = z2 - z1;
  const span = Math.hypot(dx, dz);
  const segs = 7;
  for (const side of [-1, 1]) {
    const sx = side < 0 ? x1 : x2;
    const sz = side < 0 ? z1 : z2;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      // Pointed gothic curve: steeper vertical rise early, sharp ogive meeting at apex
      const hFrac = Math.pow(u, 0.72);
      const yFrac = Math.sin(u * Math.PI * 0.5);
      const px = sx + (mx - sx) * hFrac;
      const pz = sz + (mz - sz) * hFrac;
      const py = yBase + (yPeak - yBase) * yFrac;
      pts.push(new THREE.Vector3(px, py, pz));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 8, thickness * 0.5, 5, false);
    const m = new THREE.Mesh(geo, mat);
    parent.add(m);
  }
  return span;
}

/** Colossal shadow-and-flame Balrog (~10.8m tall). */
function buildBalrog() {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const shadowMat = new THREE.MeshStandardMaterial({ color: '#12080a', roughness: 0.92, metalness: 0.15, emissive: '#3a0800', emissiveIntensity: 0.45 });
  const magmaMat = new THREE.MeshBasicMaterial({ color: '#ff5a00' });
  const coreMat = new THREE.MeshBasicMaterial({ color: '#ffcf40' });
  const wingMat = new THREE.MeshStandardMaterial({ color: '#0c0508', roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: 0.92, emissive: '#2c0600', emissiveIntensity: 0.35 });
  const flameMat = new THREE.MeshBasicMaterial({ color: '#ff4800', transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

  // Heavy striding legs
  const legs = [];
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(sx * 1.15, 3.8, 0);
    addMesh(leg, new THREE.CylinderGeometry(0.65, 0.52, 3.8, 8), shadowMat, 0, -1.9, 0);
    addMesh(leg, new THREE.BoxGeometry(0.95, 0.55, 1.35), shadowMat, 0, -3.55, 0.25);
    addMesh(leg, new THREE.BoxGeometry(0.22, 2.2, 0.7), magmaMat, 0, -1.6, 0.15);
    body.add(leg);
    legs.push(leg);
  }

  // Massive hunched obsidian torso with glowing magma chest fissures
  const torso = addMesh(body, new THREE.CylinderGeometry(1.95, 1.35, 4.2, 9), shadowMat, 0, 5.7, 0);
  torso.scale.set(1.15, 1, 0.85);
  // Broad horned shoulders
  for (const sx of [-1, 1]) {
    addMesh(body, new THREE.DodecahedronGeometry(1.25, 0), shadowMat, sx * 2.15, 7.2, 0.1);
    addMesh(body, new THREE.ConeGeometry(0.32, 1.4, 5), magmaMat, sx * 2.45, 8.2, 0.1).rotation.z = -sx * 0.45;
  }
  // Glowing molten ribs/cracks down the chest
  for (let i = 0; i < 4; i++) {
    addMesh(body, new THREE.BoxGeometry(2.1 - i * 0.22, 0.18, 0.25), i < 2 ? coreMat : magmaMat, 0, 6.9 - i * 0.65, 1.38 - i * 0.08);
  }
  addMesh(body, new THREE.BoxGeometry(0.35, 3.1, 0.25), coreMat, 0, 5.9, 1.4);

  // Demonic horned head with blazing eyes & roaring flame mane
  const head = new THREE.Group();
  head.position.set(0, 8.35, 0.65);
  addMesh(head, new THREE.DodecahedronGeometry(1.05, 0), shadowMat, 0, 0, 0);
  addMesh(head, new THREE.BoxGeometry(0.85, 0.5, 0.9), shadowMat, 0, -0.35, 0.55); // jaw
  addMesh(head, new THREE.BoxGeometry(0.65, 0.25, 0.4), coreMat, 0, -0.35, 0.92); // fiery maw
  for (const sx of [-1, 1]) {
    addMesh(head, new THREE.SphereGeometry(0.18, 6, 6), coreMat, sx * 0.36, 0.15, 0.85); // blazing eyes
    // Swept curved demon horns
    const h1 = addMesh(head, new THREE.ConeGeometry(0.28, 1.8, 6), shadowMat, sx * 0.9, 0.65, -0.15);
    h1.rotation.z = -sx * 0.85; h1.rotation.x = -0.25;
    const h2 = addMesh(head, new THREE.ConeGeometry(0.18, 1.5, 6), magmaMat, sx * 1.55, 1.35, 0.2);
    h2.rotation.z = -sx * 0.35; h2.rotation.x = 0.45;
  }
  // Roaring flame mane
  const flames = [];
  for (let i = 0; i < 10; i++) {
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.45 + (i % 3) * 0.2, 2.2 + (i % 4) * 0.5, 5), flameMat);
    const ang = (i / 10) * Math.PI * 2;
    fl.position.set(Math.cos(ang) * 0.85, 0.55 + (i % 3) * 0.35, Math.sin(ang) * 0.65 - 0.3);
    head.add(fl);
    flames.push(fl);
  }
  body.add(head);

  // Enormous sweeping shadow-and-smoke wings spanning ~12m wide
  const wings = [];
  for (const sx of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(sx * 1.3, 7.2, -0.8);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(sx * 3.8, 3.6);
    shape.lineTo(sx * 6.2, 2.4);
    shape.lineTo(sx * 5.1, -0.8);
    shape.lineTo(sx * 3.5, -2.4);
    shape.lineTo(sx * 1.8, -1.6);
    shape.closePath();
    addMesh(wing, new THREE.ShapeGeometry(shape), wingMat, 0, 0, 0);
    // Glowing fiery wing spars
    const spar = addMesh(wing, new THREE.CylinderGeometry(0.12, 0.06, 5.8, 5), magmaMat, sx * 2.5, 1.8, 0.05);
    spar.rotation.z = -sx * 0.92;
    body.add(wing);
    wings.push(wing);
  }

  // Arms: Right arm holds a blazing flaming sword; Left arm trails a fire whip!
  const rightArm = new THREE.Group();
  rightArm.position.set(-2.3, 7.0, 0.2);
  addMesh(rightArm, new THREE.CylinderGeometry(0.45, 0.36, 3.6, 7), shadowMat, 0, -1.6, 0.4).rotation.x = -0.35;
  // Flaming sword
  const sword = new THREE.Group();
  sword.position.set(0, -3.1, 1.1);
  addMesh(sword, new THREE.BoxGeometry(0.24, 0.24, 4.6), coreMat, 0, 0, 2.1);
  addMesh(sword, new THREE.BoxGeometry(0.48, 0.48, 4.4), flameMat, 0, 0, 2.1);
  rightArm.add(sword);
  body.add(rightArm);

  const leftArm = new THREE.Group();
  leftArm.position.set(2.3, 7.0, 0.2);
  addMesh(leftArm, new THREE.CylinderGeometry(0.45, 0.36, 3.6, 7), shadowMat, 0, -1.6, 0.4).rotation.x = -0.35;
  // Crackling fire whip segments
  const whipSegs = [];
  for (let i = 0; i < 8; i++) {
    const seg = addMesh(leftArm, new THREE.BoxGeometry(0.16, 0.16, 0.85), i % 2 ? coreMat : magmaMat, 0, -3.1 - i * 0.18, 1.1 + i * 0.7);
    whipSegs.push(seg);
  }
  body.add(leftArm);

  // Blazing firelight carried by the Balrog
  const fireLight = new THREE.PointLight('#ff3b00', 110, 48, 1.35);
  fireLight.position.set(0, 6.2, 2.4);
  group.add(fireLight);

  return { group, body, head, legs, wings, rightArm, leftArm, flames, whipSegs, fireLight };
}

export class MoriaDeepScene {
  constructor(canvas, { reduceMotion = false, lowFlash = false, seed = 7, lostBug = null, onEvent } = {}) {
    this.reduce = reduceMotion;
    this.lowFlash = lowFlash;
    this.onEvent = onEvent;
    this.state = createDeepState(seed, { lostBug });
    this.pos = new THREE.Vector2(DEEP.spawn.x, DEEP.spawn.z);
    this.yaw = DEEP.spawn.yaw;
    this.pitch = 0.04; // slight upward tilt to appreciate the soaring ceilings
    this.bob = 0;
    this.shake = 0;
    this.hitStop = 0;
    this.fallY = 0;
    this.fallVy = 0;
    this.input = { f: 0, t: 0, s: 0, run: false };
    this.goblins = new Map();
    this.scale = 2; // crisp detail for the towering vaults, Balrog & bridge

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.baseFogColor = new THREE.Color('#1e102c');
    this.redFogColor = new THREE.Color('#3a0906');
    this.scene.background = this.baseFogColor.clone();
    this.scene.fog = new THREE.FogExp2(this.baseFogColor.getHex(), 0.0085);

    this.camera = new THREE.PerspectiveCamera(80, 1, 0.1, 160);
    this.camera.rotation.order = 'YXZ';

    // Headlamp so the dark descending tunnel is atmospheric yet readable
    this.lamp = new THREE.PointLight('#ffe0b2', 14, 19, 1.45);
    this.scene.add(this.lamp);
    this.ambient = new THREE.HemisphereLight('#a974db', '#341e4a', 1.45);
    this.scene.add(this.ambient);

    this.eyeMat = new THREE.MeshBasicMaterial({ color: '#e8ff5a' });
    this.buildTunnel();
    this.buildVaultedHall();
    this.buildChasmAndBridge();
    this.buildLostBug();
    this.balrogMesh = buildBalrog();
    this.balrogMesh.group.visible = false;
    this.scene.add(this.balrogMesh.group);
    this.buildEmbers();

    this.hands = buildMineHands();
    this.resize();
    this.unwatch = watchViewport(canvas, () => this.resize());
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }

  /** Zone 1: Long dark descending stone tunnel (z: 1.5 -> -56, sloping down to y = -11.2). */
  buildTunnel() {
    const s = this.scene, T = DEEP.tunnel, r = seeded(101);
    const wallMat = new THREE.MeshStandardMaterial({ map: darkTunnelTex(r, [16, 2]), roughness: 0.95 });
    const floorMat = new THREE.MeshStandardMaterial({ map: darkTunnelTex(seeded(102), [2, 22]), roughness: 0.92 });
    const archMat = new THREE.MeshStandardMaterial({ color: '#2b2435', roughness: 0.9 });

    const len = Math.abs(T.zEnd - T.zStart);
    const slopeAngle = Math.atan(T.slope);
    const hyp = Math.hypot(len, len * T.slope);
    const midZ = (T.zStart + T.zEnd) / 2;
    const midY = (0 + HALL_Y) / 2;

    // Sloped floor & ceiling
    const fl = addMesh(s, new THREE.PlaneGeometry(T.halfW * 2 + 0.4, hyp), floorMat, 0, midY, midZ);
    fl.rotation.x = -Math.PI / 2 + slopeAngle;
    const cl = addMesh(s, new THREE.PlaneGeometry(T.halfW * 2 + 0.4, hyp), wallMat, 0, midY + T.height, midZ);
    cl.rotation.x = Math.PI / 2 + slopeAngle;

    // Left & right tunnel walls following the slope
    for (const sx of [-1, 1]) {
      const w = addMesh(s, new THREE.PlaneGeometry(hyp, T.height + 1.2), wallMat, sx * T.halfW, midY + T.height / 2, midZ);
      w.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      w.rotation.order = 'YXZ';
      w.rotation.z = sx > 0 ? -slopeAngle : slopeAngle;
    }
    // Back stone wall behind secret door
    addMesh(s, new THREE.PlaneGeometry(T.halfW * 2 + 0.5, T.height + 1), wallMat, 0, T.height / 2, T.zStart);

    // Heavy dwarven stone ribs & steps descending into the dark
    for (let z = -2; z >= T.zEnd + 1; z -= 5.2) {
      const fy = deepFloorY(0, z);
      for (const sx of [-1, 1]) {
        addMesh(s, new THREE.BoxGeometry(0.42, T.height, 0.55), archMat, sx * (T.halfW - 0.15), fy + T.height / 2, z);
      }
      addMesh(s, new THREE.BoxGeometry(T.halfW * 2, 0.45, 0.55), archMat, 0, fy + T.height - 0.2, z);
    }
    for (let z = -1; z >= T.zEnd + 1; z -= 1.6) {
      const fy = deepFloorY(0, z);
      addMesh(s, new THREE.BoxGeometry(T.halfW * 1.95, 0.12, 0.35), archMat, 0, fy + 0.02, z);
    }
  }

  /** Zone 2: Enormous Vaulted Hall matching Reference Image 1 (28m soaring ceilings, spiral pillars, checkered floor). */
  buildVaultedHall() {
    const s = this.scene, H = DEEP.hall, T = DEEP.tunnel, A = DEEP.chasmArch;
    const hallLen = H.zStart - H.zEnd; // 70m
    const hallMidZ = (H.zStart + H.zEnd) / 2; // -91

    // Checkered stone floor with subtle sheen
    const floorMat = new THREE.MeshStandardMaterial({
      map: checkerFloorTex([12, 22]),
      roughness: 0.38,
      metalness: 0.14,
    });
    const fl = addMesh(s, new THREE.PlaneGeometry(H.halfW * 2, hallLen), floorMat, 0, H.y, hallMidZ);
    fl.rotation.x = -Math.PI / 2;

    // Towering vaulted dark-stone walls & ceiling shell
    const wallMat = new THREE.MeshStandardMaterial({ map: darkTunnelTex(seeded(201), [12, 6]), roughness: 0.9, color: '#6b557f' });
    const vaultMat = new THREE.MeshStandardMaterial({ color: '#3d2554', roughness: 0.85 });
    const ribMat = new THREE.MeshStandardMaterial({ color: '#6b4d85', roughness: 0.78 });
    const pillarMat = new THREE.MeshStandardMaterial({ map: spiralPillarTex([2, 5]), color: '#cbb8df', roughness: 0.68, metalness: 0.08 });
    const plinthMat = new THREE.MeshStandardMaterial({ color: '#2a1e36', roughness: 0.85 });

    // West wall
    const west = addMesh(s, new THREE.PlaneGeometry(hallLen, H.height), wallMat, -H.halfW, H.y + H.height / 2, hallMidZ);
    west.rotation.y = Math.PI / 2;

    // East wall split around the Grand Chasm Archway at z = -96 (halfW = 2.65)
    const eastSouthLen = H.zStart - (A.z + A.halfW); // -56 - (-93.35) = 37.35
    const eastNorthLen = (A.z - A.halfW) - H.zEnd;   // -98.65 - (-126) = 27.35
    const eSouth = addMesh(s, new THREE.PlaneGeometry(eastSouthLen, H.height), wallMat, H.halfW, H.y + H.height / 2, H.zStart - eastSouthLen / 2);
    eSouth.rotation.y = -Math.PI / 2;
    const eNorth = addMesh(s, new THREE.PlaneGeometry(eastNorthLen, H.height), wallMat, H.halfW, H.y + H.height / 2, H.zEnd + eastNorthLen / 2);
    eNorth.rotation.y = -Math.PI / 2;
    // Upper wall above the Chasm Archway (archway height 11m)
    const eTop = addMesh(s, new THREE.PlaneGeometry(A.halfW * 2 + 0.4, H.height - 11), wallMat, H.halfW, H.y + 11 + (H.height - 11) / 2, A.z);
    eTop.rotation.y = -Math.PI / 2;
    // Sculpted frame around the East Chasm Archway so it's unmistakable when fleeing the Balrog
    for (const sz of [-1, 1]) {
      addMesh(s, new THREE.BoxGeometry(1.4, 11.5, 1.1), plinthMat, H.halfW - 0.2, H.y + 5.75, A.z + sz * (A.halfW + 0.45));
    }
    addGothicArch(s, ribMat, H.halfW - 0.2, A.z - A.halfW - 0.3, H.halfW - 0.2, A.z + A.halfW + 0.3, H.y + 8.5, H.y + 13.5, 0.75);

    // North end wall (z = -126) + South end wall (z = -56, split around tunnel mouth)
    addMesh(s, new THREE.PlaneGeometry(H.halfW * 2, H.height), wallMat, 0, H.y + H.height / 2, H.zEnd);
    const sSideW = H.halfW - T.halfW;
    for (const sx of [-1, 1]) {
      const sw = addMesh(s, new THREE.PlaneGeometry(sSideW, H.height), wallMat, sx * (T.halfW + sSideW / 2), H.y + H.height / 2, H.zStart);
      sw.rotation.y = Math.PI;
    }
    const sTop = addMesh(s, new THREE.PlaneGeometry(T.halfW * 2 + 0.4, H.height - T.height), wallMat, 0, H.y + T.height + (H.height - T.height) / 2, H.zStart);
    sTop.rotation.y = Math.PI;

    // Soaring arched vault roof shell (28m overhead!)
    const ceil = addMesh(s, new THREE.PlaneGeometry(H.halfW * 2 + 2, hallLen + 2), vaultMat, 0, H.y + H.height, hallMidZ);
    ceil.rotation.x = Math.PI / 2;

    // 24 Colossal Spiral Stone Pillars + Soaring Gothic Pointed Vault Arches!
    const pillarH = 19.5;
    for (const p of DEEP.pillars) {
      addMesh(s, new THREE.CylinderGeometry(p.r, p.r * 1.08, pillarH, 12), pillarMat, p.x, H.y + pillarH / 2, p.z);
      // Heavy tiered stone plinth base
      addMesh(s, new THREE.BoxGeometry(p.r * 2.55, 0.65, p.r * 2.55), plinthMat, p.x, H.y + 0.32, p.z);
      addMesh(s, new THREE.CylinderGeometry(p.r * 1.24, p.r * 1.32, 0.55, 10), plinthMat, p.x, H.y + 0.85, p.z);
      // Flared capital at top of shaft where vault ribs spring
      addMesh(s, new THREE.CylinderGeometry(p.r * 1.55, p.r * 1.05, 1.3, 10), plinthMat, p.x, H.y + pillarH - 0.3, p.z);
    }

    // Transverse soaring pointed gothic arches spanning across the central nave and side aisles
    const zRows = [-64, -74, -84, -94, -104, -114];
    for (const z of zRows) {
      // Grand central nave pointed arch rising to 27.2m!
      addGothicArch(s, ribMat, -6.2, z, 6.2, z, H.y + pillarH - 0.5, H.y + 27.2, 0.72);
      // Outer aisle arches
      addGothicArch(s, ribMat, -13.2, z, -6.2, z, H.y + pillarH - 1.0, H.y + 24.5, 0.55);
      addGothicArch(s, ribMat, 6.2, z, 13.2, z, H.y + pillarH - 1.0, H.y + 24.5, 0.55);
      addGothicArch(s, ribMat, -19, z, -13.2, z, H.y + pillarH - 1.5, H.y + 23.0, 0.45);
      addGothicArch(s, ribMat, 13.2, z, 19, z, H.y + pillarH - 1.5, H.y + 23.0, 0.45);
    }
    // Longitudinal arcade arches connecting pillars down the length of the hall
    for (let i = 0; i < zRows.length - 1; i++) {
      const z1 = zRows[i], z2 = zRows[i + 1];
      for (const x of [-6.2, 6.2]) {
        addGothicArch(s, ribMat, x, z1, x, z2, H.y + pillarH - 1.2, H.y + 24.2, 0.58);
      }
      // Diagonal groined vault ribs across the central nave!
      addGothicArch(s, ribMat, -6.2, z1, 6.2, z2, H.y + pillarH - 0.5, H.y + 27.5, 0.42);
      addGothicArch(s, ribMat, 6.2, z1, -6.2, z2, H.y + pillarH - 0.5, H.y + 27.5, 0.42);
    }

    // Distant fiery amber/gold archway at the far north end (z = -126), matching Reference Image 1!
    const portalShape = new THREE.Shape();
    portalShape.moveTo(-2.4, 0);
    portalShape.lineTo(-2.4, 6.2);
    portalShape.quadraticCurveTo(-2.1, 10.2, 0, 12.2);
    portalShape.quadraticCurveTo(2.1, 10.2, 2.4, 6.2);
    portalShape.lineTo(2.4, 0);
    portalShape.closePath();
    this.portalMat = new THREE.MeshBasicMaterial({ color: '#ffad3b', fog: false });
    addMesh(s, new THREE.ShapeGeometry(portalShape, 12), this.portalMat, 0, H.y, H.zEnd + 0.12);
    addGothicArch(s, ribMat, -3.0, H.zEnd + 0.35, 3.0, H.zEnd + 0.35, H.y + 6.5, H.y + 13.4, 0.65);

    // Atmospheric lighting: rich violet-purple upper-vault lights + warm amber center-aisle glow (Reference Image 1)!
    for (const z of [-74, -104]) {
      const vl = new THREE.PointLight('#a666e8', 220, 72, 1.15);
      vl.position.set(0, H.y + 20, z);
      s.add(vl);
    }
    this.farGlow = new THREE.PointLight('#ff942e', 210, 76, 1.15);
    this.farGlow.position.set(0, H.y + 5.5, H.zEnd + 4.5);
    s.add(this.farGlow);

    // Crimson Balrog arrival light (starts off at 0, blooms dramatically before the Balrog emerges!)
    this.redLight = new THREE.PointLight('#ff1800', 0, 85, 1.15);
    this.redLight.position.set(0, H.y + 7.5, H.zEnd + 5);
    s.add(this.redLight);
  }

  /** Zone 3: Monumental Chasm & Narrow Arched Bridge of Khazad-dûm matching Reference Image 2. */
  buildChasmAndBridge() {
    const s = this.scene, B = DEEP.bridge, H = DEEP.hall;
    const stoneMat = new THREE.MeshStandardMaterial({ map: chasmStoneTex([4, 4]), roughness: 0.82, color: '#cfc4b2' });
    const darkRockMat = new THREE.MeshStandardMaterial({ map: chasmStoneTex([6, 8]), roughness: 0.92, color: '#786c5e' });
    const bridgeDeckMat = new THREE.MeshStandardMaterial({ map: chasmStoneTex([12, 1]), roughness: 0.75, color: '#dcd2c0' });

    // Approach stone landing (x: 19..25, narrowing smoothly to the bridge)
    addMesh(s, new THREE.BoxGeometry(6.4, 3.2, B.landingHalfW * 2), stoneMat, 22, H.y - 1.6, B.z);
    // Low stone buttress flanks on approach
    for (const sz of [-1, 1]) {
      addMesh(s, new THREE.BoxGeometry(5.5, 9, 2.2), darkRockMat, 21.5, H.y + 3.5, B.z + sz * (B.landingHalfW + 1.0));
    }

    // Sheer chasm cliff faces plunging 45m down on both near (x = 24) and far (x = 62) sides!
    for (const cx of [23.2, 62.8]) {
      addMesh(s, new THREE.BoxGeometry(4.2, 56, 68), darkRockMat, cx, H.y - 28.5, B.z);
    }
    // Deep chasm side walls far out (z = -96 ± 34) with monumental towering stone arches rising out of the void!
    for (const sz of [-1, 1]) {
      addMesh(s, new THREE.BoxGeometry(58, 76, 3), darkRockMat, 43, H.y + 6, B.z + sz * 32);
      // Towering carved gothic chasm piers & arches (Reference Image 2's iconic towering arches!)
      for (const px of [28, 38, 48, 58]) {
        addMesh(s, new THREE.BoxGeometry(2.6, 62, 2.6), stoneMat, px, H.y + 8, B.z + sz * 15.5);
        addMesh(s, new THREE.BoxGeometry(3.4, 1.4, 3.4), stoneMat, px, H.y + 22, B.z + sz * 15.5);
      }
      for (const [x1, x2] of [[28, 38], [38, 48], [48, 58]]) {
        addGothicArch(s, stoneMat, x1, B.z + sz * 15.5, x2, B.z + sz * 15.5, H.y + 18, H.y + 30, 1.15);
      }
    }
    // Monumental transverse gothic arches soaring overhead across the chasm!
    for (const ax of [32, 43, 54]) {
      addGothicArch(s, stoneMat, ax, B.z - 15.5, ax, B.z + 15.5, H.y + 16, H.y + 33, 1.25);
    }

    // THE NARROW ARCHED BRIDGE OF KHAZAD-DÛM (x: 25..61, zero railings, graceful +2.6m arch!)
    const span = B.spanEnd - B.spanStart; // 36m
    const segs = 24;
    const segLen = span / segs;
    for (let i = 0; i < segs; i++) {
      const x1 = B.spanStart + i * segLen;
      const x2 = x1 + segLen;
      const xm = (x1 + x2) / 2;
      const y1 = deepFloorY(x1, B.z);
      const y2 = deepFloorY(x2, B.z);
      const ym = (y1 + y2) / 2;
      const ang = Math.atan2(y2 - y1, segLen);
      const hyp = Math.hypot(segLen, y2 - y1) + 0.08;
      // Narrow stone bridge deck (no railings!)
      const deck = addMesh(s, new THREE.BoxGeometry(hyp, 0.75, B.halfW * 2), bridgeDeckMat, xm, ym - 0.37, B.z);
      deck.rotation.z = ang;
      // Deeper sculpted stone arch rib underneath the deck
      const u = (xm - B.spanStart) / span;
      const ribDepth = 1.2 + Math.pow(Math.abs(u - 0.5) * 2, 1.6) * 5.8;
      addMesh(s, new THREE.BoxGeometry(segLen + 0.06, ribDepth, B.halfW * 1.45), stoneMat, xm, ym - 0.7 - ribDepth / 2, B.z);
    }

    // Far stone landing (x: 61..68) & Illuminated Exit Archway (x = 66.5, z = -96)
    addMesh(s, new THREE.BoxGeometry(8, 3.2, B.landingHalfW * 2 + 0.6), stoneMat, 65, H.y - 1.6, B.z);
    for (const sz of [-1, 1]) {
      addMesh(s, new THREE.BoxGeometry(2.2, 11, 1.6), stoneMat, 66.8, H.y + 5.5, B.z + sz * (B.landingHalfW + 0.3));
    }
    addGothicArch(s, stoneMat, 66.8, B.z - B.landingHalfW, 66.8, B.z + B.landingHalfW, H.y + 7.5, H.y + 12.2, 0.9);
    // Cool daylight exit glow drawing the player across the bridge to safety!
    const exitGlowMat = new THREE.MeshBasicMaterial({ color: '#d8f0ff', fog: false });
    const exitPlane = addMesh(s, new THREE.PlaneGeometry(B.landingHalfW * 1.8, 9.5), exitGlowMat, 67.6, H.y + 4.75, B.z);
    exitPlane.rotation.y = -Math.PI / 2;
    const exitLight = new THREE.PointLight('#bfe6ff', 55, 36, 1.25);
    exitLight.position.set(64.5, H.y + 4.5, B.z);
    s.add(exitLight);

    // Chasm ambient & fiery smoke glow on the west/near side of the bridge (Reference Image 2!)
    this.chasmFireLight = new THREE.PointLight('#ff6a1c', 190, 78, 1.1);
    this.chasmFireLight.position.set(24, H.y + 10, B.z);
    s.add(this.chasmFireLight);
    const cf = new THREE.PointLight('#d8c8b0', 210, 95, 1.1);
    cf.position.set(44, H.y + 18, B.z);
    s.add(cf);
  }

  /** Your actual lost bug waiting in the vaulted hall (or a golden stray beetle if none archived). */
  buildLostBug() {
    const info = this.state.bug.info;
    const g = new THREE.Group();
    let m;
    const species = info?.species ? BY_ID[info.species] : null;
    if (species) {
      const tex = bugTexture(THREE, species, info.style || null);
      m = new THREE.Mesh(
        new THREE.PlaneGeometry(0.95, 0.95),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
      );
    } else {
      m = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 10, 8),
        new THREE.MeshBasicMaterial({ color: '#d8ff72' }),
      );
      m.scale.set(1.4, 0.75, 1);
    }
    m.position.y = 0.75;
    g.add(m);
    const glow = new THREE.PointLight('#a6ff6e', 14, 10, 1.4);
    glow.position.set(0, 1.1, 0);
    g.add(glow);
    // Subtle pulsing ground ring so you can spot your lost bug across the huge hall
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.85, 24),
      new THREE.MeshBasicMaterial({ color: '#b4ff7a', transparent: true, opacity: 0.45, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    g.add(ring);
    g.position.set(this.state.bug.x, this.state.bug.y, this.state.bug.z);
    this.scene.add(g);
    this.bugMesh = { group: g, mesh: m, glow, ring };
  }

  /** Floating glowing embers that drift up through the hall & chasm once the Balrog approaches. */
  buildEmbers() {
    const N = this.reduce ? 40 : 120;
    const pos = new Float32Array(N * 3);
    this.emberData = [];
    const r = seeded(808);
    for (let i = 0; i < N; i++) {
      this.emberData.push({
        ox: (r() - 0.5) * 32,
        oz: (r() - 0.5) * 36,
        y: r() * 18,
        vy: 1.4 + r() * 2.8,
        ph: r() * Math.PI * 2,
      });
    }
    this.emberGeo = new THREE.BufferGeometry();
    this.emberGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.emberMat = new THREE.PointsMaterial({
      color: '#ff6a18', size: 0.16, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.scene.add(new THREE.Points(this.emberGeo, this.emberMat));
  }

  swing() {
    if (this.state.phase === 'escaped' || this.state.phase === 'fell' || this.state.phase === 'caught') return 'none';
    const now = performance.now();
    if (now - (this.swungAt || 0) < 280) return 'none';
    this.swungAt = now;
    whackMineHands(this.hands);
    const n = swingDeepGoblins(this.state, this.pos.x, this.pos.y, this.yaw);
    if (n) {
      if (!this.reduce) { this.shake = Math.max(this.shake, 0.7); this.hitStop = 0.05; }
      return 'goblin';
    }
    return 'air';
  }

  walk(dt) {
    const { f, s } = this.input;
    const ph = this.state.phase;
    if (ph === 'escaped' || ph === 'fell' || ph === 'caught' || !(f || s)) return 0;
    const sp = (this.input.run ? DEEP_RUN : DEEP_WALK) * dt * (f && s ? 0.78 : 1);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const dx = (fx * f + rx * s) * sp, dz = (fz * f + rz * s) * sp;
    const x0 = this.pos.x, z0 = this.pos.y;
    if (!deepBlocked(this.pos.x + dx, this.pos.y, DEEP_RADIUS)) this.pos.x += dx;
    if (!deepBlocked(this.pos.x, this.pos.y + dz, DEEP_RADIUS)) this.pos.y += dz;
    this.bob += dt * (this.input.run ? 12 : 9.5);
    return Math.hypot(this.pos.x - x0, this.pos.y - z0);
  }

  syncBug(now) {
    const b = this.state.bug, bm = this.bugMesh;
    if (!bm) return;
    const t = now / 1000;
    const hop = this.reduce ? 0 : Math.abs(Math.sin(t * (b.found ? 9 : 4.5))) * 0.14;
    bm.group.position.set(b.x, b.y + hop, b.z);
    // Billboard sprite toward camera
    bm.mesh.lookAt(this.camera.position.x, b.y + 0.75, this.camera.position.z);
    bm.ring.visible = !b.found;
    if (!b.found) {
      const sc = 1 + Math.sin(t * 4) * 0.15;
      bm.ring.scale.setScalar(sc);
    }
  }

  syncGoblins(now, dt) {
    for (const g of this.state.goblins) {
      let m = this.goblins.get(g.id);
      if (!m) {
        m = buildGoblin(g.skin, g.stab, this.eyeMat);
        this.goblins.set(g.id, m);
        this.scene.add(m.group);
      }
      const t = now / 1000 + g.id;
      const gr = m.group;
      const lift = this.reduce ? goblinLift(g) * 0.4 : goblinLift(g);

      if (g.state === 'climb' && g.pillar) {
        // Crawling vertically UP the towering stone pillars!
        gr.position.set(g.x, g.y, g.z);
        // Face inward toward the pillar and pitch vertically upward!
        gr.rotation.y = Math.atan2(g.pillar.x - g.x, g.pillar.z - g.z);
        m.body.rotation.x = -Math.PI * 0.46;
        m.body.rotation.z = Math.sin(t * 16) * 0.18;
        for (const [i, l] of m.legs.entries()) l.rotation.x = Math.sin(t * 22 + i * Math.PI) * 1.1;
        m.arms[0].rotation.x = -2.2 + Math.sin(t * 22) * 0.9;
        m.arms[1].rotation.x = -2.2 - Math.sin(t * 22) * 0.9;
      } else {
        const run = g.knocked > 0 ? 0 : 1;
        gr.position.set(g.x, g.y + lift + (this.reduce ? 0 : Math.abs(Math.sin(t * 11)) * 0.06 * run), g.z);
        if (g.state === 'bolt' && g.pillar) {
          gr.rotation.y = Math.atan2(g.pillar.x - g.x, g.pillar.z - g.z);
        } else {
          gr.rotation.y = Math.atan2(this.pos.x - g.x, this.pos.y - g.z);
        }
        m.body.rotation.x = g.knocked > 0 ? -0.7 : 0.18 + g.lunge * 1.4;
        m.body.rotation.z = 0;
        for (const [i, l] of m.legs.entries()) l.rotation.x = this.reduce ? 0 : Math.sin(t * 14 + i * Math.PI) * 0.85 * run;
        m.arms[0].rotation.x = -0.4 + Math.sin(t * 9) * 0.4;
        m.arms[1].rotation.x = g.lunge > 0 ? -2.3 : -1.1 + Math.sin(t * 7) * 0.3;
      }
      m.head.rotation.z = this.reduce ? 0 : Math.sin(t * 5) * 0.18;
      gr.scale.setScalar(1.08);
    }
  }

  syncBalrog(now, dt) {
    const B = this.state.balrog, bm = this.balrogMesh;
    const t = now / 1000;

    // Crimson red light blooms first before the Balrog steps into view!
    const rl = B.redLight;
    const pulse = 1 + Math.sin(t * 5.2) * 0.18;
    this.redLight.intensity = rl * 170 * pulse;
    if (rl > 0.05) {
      this.portalMat.color.set('#ff2a00').lerp(new THREE.Color('#ff8811'), 0.25 + Math.sin(t * 7) * 0.2);
      const fc = this.baseFogColor.clone().lerp(this.redFogColor, rl * 0.8);
      this.scene.background.copy(fc);
      this.scene.fog.color.copy(fc);
      this.chasmFireLight.intensity = 65 + rl * 110 * pulse;
    }

    bm.group.visible = B.visible;
    if (B.visible) {
      bm.group.position.set(B.x, B.y, B.z);
      bm.group.rotation.y = B.yaw;
      const walkPhase = B.stride * 2.2;
      bm.legs[0].rotation.x = Math.sin(walkPhase) * 0.48;
      bm.legs[1].rotation.x = -Math.sin(walkPhase) * 0.48;
      bm.body.position.y = Math.abs(Math.sin(walkPhase)) * 0.35;
      bm.wings[0].rotation.y = -0.25 + Math.sin(t * 2.4) * 0.2;
      bm.wings[1].rotation.y = 0.25 - Math.sin(t * 2.4) * 0.2;
      bm.rightArm.rotation.x = -0.3 + Math.sin(walkPhase) * 0.35;
      bm.leftArm.rotation.x = -0.2 - Math.sin(walkPhase) * 0.3;
      bm.fireLight.intensity = (120 + Math.sin(t * 11) * 28);
      for (const [i, fl] of bm.flames.entries()) {
        fl.scale.y = 0.85 + Math.sin(t * 14 + i * 1.7) * 0.35;
      }
      for (const [i, seg] of bm.whipSegs.entries()) {
        seg.position.x = Math.sin(t * 9 - i * 0.55) * (0.12 + i * 0.14);
      }
    }

    // Drifting glowing embers
    this.emberMat.opacity = Math.min(0.85, rl * 0.9);
    if (rl > 0.05) {
      const arr = this.emberGeo.attributes.position.array;
      const cx = B.visible ? B.x : 0;
      const cz = B.visible ? B.z : -112;
      for (let i = 0; i < this.emberData.length; i++) {
        const e = this.emberData[i];
        e.y = (e.y + e.vy * dt) % 22;
        arr[i * 3] = cx + e.ox + Math.sin(t * 1.8 + e.ph) * 0.8;
        arr[i * 3 + 1] = HALL_Y + e.y;
        arr[i * 3 + 2] = cz + e.oz + Math.cos(t * 1.5 + e.ph) * 0.8;
      }
      this.emberGeo.attributes.position.needsUpdate = true;
    }
  }

  resize() {
    const c = this.renderer.domElement;
    const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
    if (!w || !h || (this.sizedW === w && this.sizedH === h)) return;
    this.sizedW = w; this.sizedH = h;
    const [bw, bh] = bufferSize(w, h, this.scale);
    this.renderer.setSize(bw, bh, false);
    this.camera.aspect = w / h;
    const minH = (78 * Math.PI) / 180;
    this.camera.fov = Math.min(104, Math.max(76, (2 * Math.atan(Math.tan(minH / 2) / this.camera.aspect) * 180) / Math.PI));
    this.camera.updateProjectionMatrix();
    if (this.hands) resizeMineHands(this.hands, w / h);
  }

  loop(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (now - (this.sizeAt || 0) > 400) { this.sizeAt = now; this.resize(); }

    const ph = this.state.phase;
    if (ph !== 'escaped' && ph !== 'fell' && ph !== 'caught') {
      this.yaw -= this.input.t * TURN * dt;
    }
    const moved = this.walk(dt);

    let sdt = dt;
    if (this.hitStop > 0) { this.hitStop -= dt; sdt = dt * 0.1; }
    stepDeep(this.state, sdt, this.pos.x, this.pos.y);

    while (this.state.events.length) {
      const ev = this.state.events.shift();
      const type = typeof ev === 'string' ? ev : ev.type;
      if (type === 'balrog-step' && !this.reduce) {
        const dist = ev.dist || 25;
        this.shake = Math.max(this.shake, Math.max(0.35, Math.min(1.6, 1.8 - dist / 35)));
      } else if (type === 'balrog-emerge' || type === 'balrog-roar') {
        if (!this.reduce) this.shake = Math.max(this.shake, 1.5);
      } else if (type === 'goblin-swipe') {
        if (!this.reduce) this.shake = Math.max(this.shake, 0.8);
      }
      this.onEvent?.(type, ev, this.state);
    }

    // Falling into the chasm animation
    if (this.state.phase === 'fell') {
      this.fallVy += 18 * dt;
      this.fallY -= this.fallVy * dt;
      this.pitch = Math.max(-1.2, this.pitch - dt * 1.4);
    }

    const fy = deepFloorY(this.pos.x, this.pos.y) + this.fallY;
    const bob = this.reduce || !moved ? 0 : Math.sin(this.bob) * 0.055;
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const sx = this.shake && !this.reduce ? (Math.random() - 0.5) * 0.16 * this.shake : 0;
    const sy = this.shake && !this.reduce ? (Math.random() - 0.5) * 0.14 * this.shake : 0;

    this.camera.position.set(this.pos.x + sx, fy + EYE + bob + sy, this.pos.y);
    // Gently pitch up slightly when entering the giant vaulted hall so you naturally behold the 28m ceilings
    const targetPitch = this.state.phase === 'fell' ? this.pitch : (this.pos.y < -54 && this.pos.x < 18 ? 0.12 : 0.02);
    if (this.state.phase !== 'fell') this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 3);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.lamp.position.set(this.pos.x, fy + EYE + 0.1, this.pos.y);

    this.syncBug(now);
    this.syncGoblins(now, dt);
    this.syncBalrog(now, dt);
    const hideHands = this.state.phase === 'escaped' || this.state.phase === 'fell' || this.state.phase === 'caught';
    if (this.hands) stepMineHands(this.hands, dt, { distance: moved, mining: false, hidden: hideHands, reduce: this.reduce });

    this.renderer.render(this.scene, this.camera);
    if (this.hands?.group.visible) drawMineHands(this.hands, this.renderer);
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.unwatch?.();
    this.renderer.dispose();
  }
}
