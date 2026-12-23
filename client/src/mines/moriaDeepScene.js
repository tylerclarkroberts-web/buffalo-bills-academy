// Deep Moria 3D scene: Acid Mines dark pixelated horror aesthetic — oppressive black abyssal fog, grounded
// headlamp falloff, weathered dwarven stone, 28m soaring vaulted hall fading into blackness, goblins scrambling
// up the spiral pillars, an enormous ~16.5m sculpted Shadow-and-Flame Balrog with curved ram horns & roaring
// fiery maw, and the narrow arched Bridge of Khazad-dûm over a bottomless dark chasm.
import * as THREE from 'three';
import {
  DEEP, DEEP_RADIUS, HALL_Y, HALL_HEIGHT, deepFloorY, deepBlocked, hallRevealBlend,
  createDeepState, stepDeep, swingDeepGoblins, MYTHRIL, mythrilAvailable, mythrilNear,
  LEMBAS, lembasAvailable, lembasNear,
} from './moriaDeep.js';
import { goblinLift } from './moria.js';
import { BY_ID } from '../../../server/engine/creatures.js';
import { bugTexture } from '../barn/sprite.js';
import { buildMineHands, drawMineHands, resizeMineHands, stepMineHands, whackMineHands } from './hands.js';
import { bufferSize, watchViewport } from './viewport.js';

const EYE = 1.48;
const TURN = 2.25;
const DEEP_WALK = 4.6; // comfortably outruns tunnel goblins (3.35-3.8 m/s) on desktop and mobile
const DEEP_RUN = 6.0;

function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}

function canvasTex(w, h, draw, repeat = [1, 1], { nearest = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (nearest) {
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
  } else {
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
  }
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const rgb = (r, g, b) => `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;

/** Acid Mines speckled dark dwarven stone (matching moriaChamber.js). */
function darkStoneTex(r, repeat, { blocks = true, damp = false } = {}) {
  return canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#1b1e24'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 950; i++) {
      const v = 18 + Math.floor(r() * 38);
      g.fillStyle = rgb(v, v * 1.01, v * 1.08);
      g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1 + Math.floor(r() * 3), 1 + Math.floor(r() * 2));
    }
    if (blocks) {
      g.fillStyle = 'rgba(0,0,0,0.72)';
      for (let y = 0; y < h; y += 16) {
        g.fillRect(0, y, w, 1);
        for (let x = ((y / 16) % 2) ? 0 : 16; x < w; x += 32) g.fillRect(x, y, 1, 16);
      }
    }
    if (damp) {
      for (let i = 0; i < 3; i++) {
        const x = Math.floor(r() * w);
        g.fillStyle = 'rgba(40,56,42,0.35)';
        g.fillRect(x, 0, 1, 10 + Math.floor(r() * 28));
      }
    }
  }, repeat);
}

/** Weathered dark basalt & slate checkered stone floor for the enormous vaulted hall. */
/** Ultra-dark rough basalt/charcoal stone masonry for the claustrophobic descending tunnel (no washed-out blue!). */
function deepBasaltTex(r, repeat) {
  return canvasTex(96, 96, (ctx, w, h) => {
    ctx.fillStyle = '#07080b';
    ctx.fillRect(0, 0, w, h);
    const rows = 8;
    const rh = h / rows;
    for (let row = 0; row < rows; row++) {
      const y = row * rh;
      let x = (row % 2) * -14;
      while (x < w) {
        const bw = 18 + Math.floor(r() * 18);
        const shade = 18 + Math.floor(r() * 18);
        ctx.fillStyle = `rgb(${shade},${shade + 1},${shade + 4})`;
        ctx.fillRect(x + 1, y + 1, bw - 2, rh - 2);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(x + 1, y + rh - 3, bw - 2, 2);
        ctx.fillStyle = 'rgba(95,105,120,0.08)';
        ctx.fillRect(x + 2, y + 1, bw - 4, 1);
        for (let k = 0; k < 5; k++) {
          ctx.fillStyle = r() < 0.65 ? 'rgba(0,0,0,0.38)' : 'rgba(65,70,82,0.14)';
          ctx.fillRect(x + 2 + Math.floor(r() * Math.max(1, bw - 4)), y + 2 + Math.floor(r() * Math.max(1, rh - 4)), 2, 2);
        }
        x += bw;
      }
    }
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = 'rgba(4,5,8,0.45)';
      ctx.fillRect(Math.floor(r() * w), 0, 2, h);
    }
  }, repeat);
}

/** Way scarier Deep Moria goblin/orc: gaunt hunched silhouette, darker mottled ash/olive skin, jagged spinal ridges,
 *  snarling fanged jaw, piercing glowing pale-amber eyes, and notched iron cleaver / spear / bone club. */
function buildDeepGoblin(skin, stab, eyeMat) {
  const palettes = ['#2a3127', '#252932', '#332924'];
  const skinMat = new THREE.MeshLambertMaterial({ color: palettes[skin % palettes.length], flatShading: true });
  const darkRag = new THREE.MeshLambertMaterial({ color: '#14151a', flatShading: true });
  const ironMat = new THREE.MeshLambertMaterial({ color: '#454852', flatShading: true });
  const boneMat = new THREE.MeshLambertMaterial({ color: '#9c927d', flatShading: true });
  const fangMat = new THREE.MeshBasicMaterial({ color: '#dcd2b8', fog: false });
  const mawMat = new THREE.MeshBasicMaterial({ color: '#120608' });

  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const torso = addMesh(body, new THREE.BoxGeometry(0.46, 0.56, 0.3), skinMat, 0, 0.88, 0.04);
  torso.rotation.x = 0.28;
  addMesh(body, new THREE.BoxGeometry(0.48, 0.24, 0.32), darkRag, 0, 0.56, 0.02);
  for (const sx of [-1, 1]) {
    const pad = addMesh(body, new THREE.BoxGeometry(0.18, 0.14, 0.26), ironMat, sx * 0.27, 1.1, 0.05);
    pad.rotation.z = sx * -0.25;
  }
  for (let i = 0; i < 4; i++) {
    const sp = addMesh(body, new THREE.ConeGeometry(0.05, 0.16, 4), boneMat, 0, 1.12 - i * 0.13, -0.14 - i * 0.02);
    sp.rotation.x = -0.9;
  }

  const head = new THREE.Group();
  head.position.set(0, 1.24, 0.16);
  addMesh(head, new THREE.BoxGeometry(0.36, 0.3, 0.34), skinMat, 0, 0.04, 0);
  addMesh(head, new THREE.BoxGeometry(0.38, 0.08, 0.14), skinMat, 0, 0.14, 0.14);
  addMesh(head, new THREE.BoxGeometry(0.28, 0.1, 0.12), mawMat, 0, -0.07, 0.14);
  for (const fx of [-0.09, -0.03, 0.03, 0.09]) {
    addMesh(head, new THREE.ConeGeometry(0.018, 0.065, 3), fangMat, fx, -0.04, 0.2).rotation.x = Math.PI;
    addMesh(head, new THREE.ConeGeometry(0.016, 0.055, 3), fangMat, fx * 0.9, -0.1, 0.19);
  }
  for (const sx of [-1, 1]) {
    addMesh(head, new THREE.BoxGeometry(0.085, 0.05, 0.04), eyeMat, sx * 0.088, 0.06, 0.17);
    const ear = addMesh(head, new THREE.ConeGeometry(0.055, 0.26, 4), skinMat, sx * 0.24, 0.06, -0.02);
    ear.rotation.z = sx * -1.25;
  }
  body.add(head);

  const legs = [];
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(sx * 0.14, 0.56, 0);
    addMesh(leg, new THREE.BoxGeometry(0.14, 0.56, 0.15), skinMat, 0, -0.28, 0);
    addMesh(leg, new THREE.BoxGeometry(0.15, 0.1, 0.24), darkRag, 0, -0.54, 0.05);
    body.add(leg);
    legs.push(leg);
  }

  const arms = [];
  for (const [i, sx] of [-1, 1].entries()) {
    const arm = new THREE.Group();
    arm.position.set(sx * 0.3, 1.08, 0.06);
    addMesh(arm, new THREE.BoxGeometry(0.11, 0.54, 0.11), skinMat, 0, -0.24, 0.04);
    if (i === 1) {
      if (stab === 'spear') {
        addMesh(arm, new THREE.CylinderGeometry(0.025, 0.025, 1.35, 5), darkRag, 0, -0.45, 0.45).rotation.x = Math.PI / 2;
        addMesh(arm, new THREE.ConeGeometry(0.065, 0.28, 4), ironMat, 0, -0.45, 1.15).rotation.x = Math.PI / 2;
      } else if (stab === 'cleaver') {
        addMesh(arm, new THREE.BoxGeometry(0.05, 0.14, 0.68), ironMat, 0, -0.46, 0.34);
        addMesh(arm, new THREE.BoxGeometry(0.05, 0.08, 0.22), ironMat, 0, -0.53, 0.52);
      } else {
        addMesh(arm, new THREE.CylinderGeometry(0.06, 0.03, 0.64, 5), boneMat, 0, -0.46, 0.28).rotation.x = Math.PI / 2;
      }
    }
    body.add(arm);
    arms.push(arm);
  }

  return { group, body, head, legs, arms };
}

function checkerFloorTex(repeat) {
  const r = seeded(303);
  return canvasTex(64, 64, (g, w, h) => {
    const half = w / 2;
    for (let ty = 0; ty < 2; ty++) {
      for (let tx = 0; tx < 2; tx++) {
        const light = (tx + ty) % 2 === 0;
        g.fillStyle = light ? '#34363d' : '#121318';
        g.fillRect(tx * half, ty * half, half, half);
        for (let i = 0; i < 220; i++) {
          const v = light ? 36 + Math.floor(r() * 32) : 10 + Math.floor(r() * 18);
          g.fillStyle = rgb(v, v * 0.99, v * 1.06);
          g.fillRect(tx * half + Math.floor(r() * half), ty * half + Math.floor(r() * half), 2, 1);
        }
      }
    }
    g.fillStyle = 'rgba(0,0,0,0.82)';
    g.fillRect(0, 0, w, 1); g.fillRect(0, half, w, 1);
    g.fillRect(0, 0, 1, h); g.fillRect(half, 0, 1, h);
    // weathered cracks
    g.fillStyle = 'rgba(0,0,0,0.5)';
    for (let i = 0; i < 4; i++) {
      let x = r() * w, y = r() * h;
      for (let s = 0; s < 12; s++) { g.fillRect(Math.floor(x), Math.floor(y), 1, 1); x += r() * 2 - 0.5; y += r() * 2 - 1; }
    }
  }, repeat);
}

/** Dark carved spiral-fluted basalt pillar texture. */
function spiralPillarTex(repeat) {
  const r = seeded(404);
  return canvasTex(64, 128, (g, w, h) => {
    g.fillStyle = '#1e2026'; g.fillRect(0, 0, w, h);
    for (let band = -3; band < 10; band++) {
      const y0 = band * 20;
      g.strokeStyle = 'rgba(66, 68, 78, 0.55)';
      g.lineWidth = 5;
      g.beginPath(); g.moveTo(0, y0); g.lineTo(w, y0 + 36); g.stroke();
      g.strokeStyle = 'rgba(4, 4, 7, 0.85)';
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, y0 + 5); g.lineTo(w, y0 + 41); g.stroke();
    }
    for (let i = 0; i < 900; i++) {
      const v = 18 + Math.floor(r() * 34);
      g.fillStyle = rgb(v, v * 0.99, v * 1.05);
      g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1, 2);
    }
  }, repeat);
}

/** Ancient weathered dark-grey dwarven masonry for the Chasm & Bridge of Khazad-dûm. */
function chasmStoneTex(repeat) {
  const r = seeded(505);
  return canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#383633'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const v = 34 + Math.floor(r() * 42);
      g.fillStyle = rgb(v * 1.02, v * 0.99, v * 0.94);
      g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2, 1);
    }
    g.fillStyle = 'rgba(0,0,0,0.72)';
    for (let y = 0; y < h; y += 16) {
      g.fillRect(0, y, w, 1);
      for (let x = ((y / 16) % 2) ? 0 : 16; x < w; x += 32) g.fillRect(x, y, 1, 16);
    }
  }, repeat);
}

/** Charred black volcanic crust split by glowing molten orange-crimson magma veins (for Balrog hide). */
function volcanicMagmaTex() {
  const r = seeded(666);
  const map = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#090607'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      const v = 6 + Math.floor(r() * 18);
      g.fillStyle = rgb(v * 1.15, v * 0.85, v * 0.85);
      g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2, 2);
    }
    // Jagged glowing molten fissures
    for (let c = 0; c < 18; c++) {
      let x = r() * w, y = r() * h;
      g.strokeStyle = c % 3 === 0 ? '#ffb833' : '#ff3d00';
      g.lineWidth = c % 4 === 0 ? 2.2 : 1.3;
      g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 8; s++) {
        x += (r() - 0.5) * 26; y += (r() - 0.5) * 26;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }, [2, 2]);
  return map;
}

/** Soft organic radial fire/smoke sprite texture for Balrog mane, flames, and billowing shadow smoke. */
function softCloudTex(inner, mid, outer) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 3, 32, 32, 30);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.45, mid);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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
  const segs = 6;
  for (const side of [-1, 1]) {
    const sx = side < 0 ? x1 : x2;
    const sz = side < 0 ? z1 : z2;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const hFrac = Math.pow(u, 0.72);
      const yFrac = Math.sin(u * Math.PI * 0.5);
      pts.push(new THREE.Vector3(sx + (mx - sx) * hFrac, yBase + (yPeak - yBase) * yFrac, sz + (mz - sz) * hFrac));
    }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, thickness * 0.5, 5, false);
    parent.add(new THREE.Mesh(geo, mat));
  }
}

/**
 * Colossal ~16.5m tall sculpted Shadow-and-Flame Balrog (inspired directly by the LOTR Fellowship Balrog):
 * Massive curved ridged ram horns, heavy overhanging volcanic brow, sunken white-hot glaring eyes,
 * roaring fanged fiery maw, charred magma-cracked obsidian hide, billowing fire/smoke mane,
 * 21m tattered shadow wings, blazing flame sword, and crackling fiery whip.
 */
function buildBalrog() {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const magmaTex = volcanicMagmaTex();
  const hideMat = new THREE.MeshLambertMaterial({
    map: magmaTex,
    color: new THREE.Color('#221414'),
    emissive: new THREE.Color('#c82800'),
    emissiveMap: magmaTex,
    emissiveIntensity: 0.28,
    flatShading: true,
  });
  const darkObsidian = new THREE.MeshLambertMaterial({ color: '#0c080a', emissive: '#220500', emissiveIntensity: 0.35, flatShading: true });
  const hornMat = new THREE.MeshLambertMaterial({ color: '#1b1414', emissive: '#260800', emissiveIntensity: 0.25, flatShading: true });
  const wingMembrane = new THREE.MeshLambertMaterial({ color: '#070508', emissive: '#1e0400', emissiveIntensity: 0.3, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
  const hotCore = new THREE.MeshBasicMaterial({ color: '#fff3b8', fog: false });
  const moltenMat = new THREE.MeshBasicMaterial({ color: '#ff6600', fog: false });
  const fangMat = new THREE.MeshBasicMaterial({ color: '#d8c4a0', fog: false });

  const fireTex = softCloudTex('rgba(255,245,175,0.95)', 'rgba(255,88,0,0.68)', 'rgba(180,15,0,0)');
  const smokeTex = softCloudTex('rgba(8,5,7,0.96)', 'rgba(22,10,8,0.78)', 'rgba(8,4,6,0)');
  const emberSmokeTex = softCloudTex('rgba(36,12,6,0.9)', 'rgba(18,7,7,0.68)', 'rgba(6,4,6,0)');
  const eyeGlowTex = softCloudTex('rgba(255,250,210,1)', 'rgba(255,115,0,0.75)', 'rgba(255,30,0,0)');

  // 1. Massive digitigrade/hoofed legs (6.2m tall)
  const legs = [];
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(sx * 1.95, 6.2, 0);
    const thigh = addMesh(leg, new THREE.CylinderGeometry(1.15, 0.85, 3.4, 7), hideMat, 0, -1.6, 0.2);
    thigh.rotation.x = -0.18;
    const shin = addMesh(leg, new THREE.CylinderGeometry(0.82, 0.65, 3.2, 7), darkObsidian, 0, -4.4, -0.15);
    shin.rotation.x = 0.14;
    // Heavy cloven hooves
    addMesh(leg, new THREE.BoxGeometry(1.4, 0.85, 2.0), darkObsidian, 0, -5.8, 0.35);
    body.add(leg);
    legs.push(leg);
  }

  // 2. Colossal hunched V-shaped demonic volcanic torso & jagged shoulders (y: 6.0 -> 13.0)
  const pelvis = addMesh(body, new THREE.CylinderGeometry(1.75, 1.55, 2.2, 7), darkObsidian, 0, 6.7, 0);
  pelvis.scale.set(1.15, 1.0, 0.85);
  const torso = addMesh(body, new THREE.CylinderGeometry(3.35, 1.75, 4.9, 8), hideMat, 0, 9.9, 0.3);
  torso.scale.set(1.18, 1.0, 0.78);
  // Sculpted broad demonic pectoral plates
  for (const sx of [-1, 1]) {
    const pec = addMesh(body, new THREE.DodecahedronGeometry(1.55, 0), hideMat, sx * 1.45, 10.6, 1.45);
    pec.scale.set(1.15, 0.82, 0.65);
  }
  // Hunched volcanic spine & upper back hump
  const hump = addMesh(body, new THREE.DodecahedronGeometry(2.6, 1), hideMat, 0, 11.4, -1.1);
  hump.scale.set(1.2, 0.95, 1.0);
  // Jagged volcanic shoulder pauldrons & dorsal obsidian spikes
  for (const sx of [-1, 1]) {
    const sh = addMesh(body, new THREE.DodecahedronGeometry(1.95, 0), hideMat, sx * 3.65, 11.4, 0.35);
    sh.scale.set(1.15, 0.95, 1.0);
    for (let k = 0; k < 3; k++) {
      const sp = addMesh(body, new THREE.ConeGeometry(0.38, 1.8 - k * 0.3, 5), darkObsidian, sx * (3.2 + k * 0.6), 12.8 - k * 0.2, -0.2 - k * 0.4);
      sp.rotation.z = -sx * (0.4 + k * 0.22);
      sp.rotation.x = -0.3;
    }
  }
  for (let i = 0; i < 5; i++) {
    const sp = addMesh(body, new THREE.ConeGeometry(0.36, 1.6, 5), darkObsidian, 0, 12.2 - i * 0.9, -2.3 - i * 0.15);
    sp.rotation.x = -0.85;
  }

  // 3. TERRIFYING SCULPTED HEAD (matching Tyler's LOTR Balrog reference image!)
  const head = new THREE.Group();
  head.position.set(0, 13.0, 2.2);
  // Volcanic cranium & angular snout
  const skull = addMesh(head, new THREE.DodecahedronGeometry(1.75, 1), hideMat, 0, 0.2, -0.1);
  skull.scale.set(1.08, 1.05, 1.15);
  // Heavy menacing overhanging volcanic brow plates angled fiercely inward
  for (const sx of [-1, 1]) {
    const brow = addMesh(head, new THREE.BoxGeometry(1.25, 0.48, 0.95), darkObsidian, sx * 0.68, 0.72, 1.35);
    brow.rotation.z = -sx * 0.32;
    brow.rotation.y = sx * 0.18;
    // Sculpted demonic cheekbones
    const cheek = addMesh(head, new THREE.DodecahedronGeometry(0.58, 0), darkObsidian, sx * 0.92, -0.15, 1.15);
    cheek.scale.set(1.1, 0.7, 1.2);
  }
  // Bestial nose bridge / molten nostrils
  addMesh(head, new THREE.BoxGeometry(0.68, 0.65, 1.15), darkObsidian, 0, 0.1, 1.45);
  for (const sx of [-1, 1]) {
    addMesh(head, new THREE.SphereGeometry(0.14, 5, 5), moltenMat, sx * 0.2, -0.12, 1.98);
  }

  // Sunken, fiercely glaring white-hot orange eyes (visible first through the blackness!)
  const eyeSprites = [];
  for (const sx of [-1, 1]) {
    const eye = addMesh(head, new THREE.BoxGeometry(0.42, 0.16, 0.15), hotCore, sx * 0.64, 0.42, 1.66);
    eye.rotation.z = -sx * 0.28;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: eyeGlowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    halo.position.set(sx * 0.64, 0.42, 1.78);
    halo.scale.set(1.45, 0.95, 1);
    head.add(halo);
    eyeSprites.push(halo);
  }

  // Gaping roaring maw with articulated lower jaw, jagged fangs, and blazing molten furnace throat!
  const mawCore = addMesh(head, new THREE.SphereGeometry(0.85, 8, 6), moltenMat, 0, -0.68, 1.25);
  mawCore.scale.set(1.05, 0.85, 0.8);
  addMesh(head, new THREE.SphereGeometry(0.55, 7, 5), hotCore, 0, -0.68, 1.42);
  // Upper fangs
  for (let i = -3; i <= 3; i++) {
    const f = addMesh(head, new THREE.ConeGeometry(0.08, 0.36 + (Math.abs(i) === 2 ? 0.18 : 0), 4), fangMat, i * 0.2, -0.45, 1.88 - Math.abs(i) * 0.08);
    f.rotation.x = Math.PI;
  }
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.75, 0.95);
  addMesh(jaw, new THREE.BoxGeometry(1.45, 0.48, 1.35), darkObsidian, 0, -0.45, 0.35);
  for (let i = -2; i <= 2; i++) {
    addMesh(jaw, new THREE.ConeGeometry(0.08, 0.34 + (Math.abs(i) === 2 ? 0.14 : 0), 4), fangMat, i * 0.24, -0.1, 0.88 - Math.abs(i) * 0.06);
  }
  head.add(jaw);

  // MASSIVE CURVED RIDGED RAM HORNS (TubeGeometry sweeping wide, curling down & forward around the face!)
  for (const sx of [-1, 1]) {
    const pts = [
      new THREE.Vector3(sx * 1.15, 0.95, 0.1),
      new THREE.Vector3(sx * 2.55, 1.55, 0.05),
      new THREE.Vector3(sx * 3.75, 0.75, 0.45),
      new THREE.Vector3(sx * 3.65, -0.95, 1.15),
      new THREE.Vector3(sx * 2.65, -2.15, 1.85),
      new THREE.Vector3(sx * 1.65, -2.35, 2.35),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    // Tapered segmented horn using thick base & narrowing tip tubes + volcanic horn ridges
    for (let seg = 0; seg < 10; seg++) {
      const u0 = seg / 10, u1 = (seg + 1) / 10;
      const subPts = [curve.getPoint(u0), curve.getPoint((u0 + u1) / 2), curve.getPoint(u1)];
      const rad = 0.68 * (1 - u0 * 0.8) + 0.08;
      const subGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(subPts), 3, rad, 6, false);
      head.add(new THREE.Mesh(subGeo, hornMat));
      // Ridged dark torus ring at each segment
      if (seg < 8) {
        const pt = curve.getPoint(u0 + 0.04);
        const tan = curve.getTangent(u0 + 0.04);
        const ridge = new THREE.Mesh(new THREE.TorusGeometry(rad * 1.06, 0.075, 4, 7), darkObsidian);
        ridge.position.copy(pt);
        ridge.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
        head.add(ridge);
      }
    }
  }

  // Roaring organic crown/mane of living fire & dark billowing smoke erupting behind the head & shoulders!
  const flames = [];
  const smokes = [];
  const r = seeded(999);
  for (let i = 0; i < 18; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: fireTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      opacity: 0.72 + r() * 0.25,
    }));
    const ang = (i / 18) * Math.PI * 1.5 - Math.PI * 0.75;
    const bx = Math.sin(ang) * (1.2 + r() * 1.4);
    const by = 1.4 + r() * 2.6;
    const bz = -0.3 - r() * 1.8;
    sp.position.set(bx, by, bz);
    const sc = 1.8 + r() * 2.2;
    sp.scale.set(sc, sc * 1.35, 1);
    head.add(sp);
    flames.push({ sp, bx, by, bz, sc, ph: r() * Math.PI * 2 });
  }
  // Heavy billowing dark smoke clouds shrouding torso, legs, hips, arms & wings so ONLY his terrifying fiery face
  // burns clearly out of the smoke while his colossal body is only faintly visible!
  for (let i = 0; i < 34; i++) {
    const frontBody = i < 20;
    const sm = new THREE.Sprite(new THREE.SpriteMaterial({
      map: i % 3 === 0 ? emberSmokeTex : smokeTex,
      transparent: true,
      depthWrite: false,
      opacity: frontBody ? (0.82 + r() * 0.16) : (0.72 + r() * 0.22),
    }));
    const bx = frontBody ? (r() - 0.5) * 8.8 : (r() - 0.5) * 14.5;
    const by = frontBody ? (1.8 + r() * 9.6) : (4.5 + r() * 12.5);
    const bz = frontBody ? (1.4 + r() * 3.0) : (-0.8 - r() * 3.2);
    sm.position.set(bx, by, bz);
    const sc = frontBody ? (5.2 + r() * 4.4) : (6.5 + r() * 5.8);
    sm.scale.set(sc, sc, 1);
    body.add(sm);
    smokes.push({ sm, bx, by, bz, sc, ph: r() * Math.PI * 2 });
  }
  body.add(head);

  // 4. VAST TATTERED SHADOW-AND-SMOKE WINGS (~21m wingspan!)
  const wings = [];
  for (const sx of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(sx * 2.1, 11.6, -1.5);
    // Arching demonic wing bone arm
    const bonePts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(sx * 4.2, 4.4, -0.8),
      new THREE.Vector3(sx * 8.6, 5.2, -1.4),
      new THREE.Vector3(sx * 10.6, 2.2, -0.8),
    ];
    wing.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bonePts), 10, 0.34, 5, false), darkObsidian));
    // Tattered jagged wing membrane
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(sx * 4.2, 4.4);
    shape.lineTo(sx * 8.6, 5.2);
    shape.lineTo(sx * 10.6, 2.2);
    shape.lineTo(sx * 8.5, -1.2);
    shape.lineTo(sx * 7.2, 0.2);
    shape.lineTo(sx * 5.6, -3.0);
    shape.lineTo(sx * 4.1, -1.1);
    shape.lineTo(sx * 2.4, -3.6);
    shape.lineTo(sx * 0.8, -1.8);
    shape.closePath();
    addMesh(wing, new THREE.ShapeGeometry(shape), wingMembrane, 0, 0, 0);
    // Glowing inner wing fingers
    for (const [fx, fy] of [[5.6, -2.6], [8.3, -0.8]]) {
      const finger = new THREE.CatmullRomCurve3([new THREE.Vector3(sx * 4.2, 4.2, -0.6), new THREE.Vector3(sx * fx, fy, -0.5)]);
      wing.add(new THREE.Mesh(new THREE.TubeGeometry(finger, 4, 0.14, 4, false), hideMat));
    }
    body.add(wing);
    wings.push(wing);
  }

  // 5. Heavy Clawed Arms: Right arm wields a blazing jagged flame sword; Left arm trails a writhing fire whip!
  const rightArm = new THREE.Group();
  rightArm.position.set(-4.1, 11.1, 0.4);
  addMesh(rightArm, new THREE.CylinderGeometry(0.85, 0.65, 5.4, 7), hideMat, 0, -2.5, 0.6).rotation.x = -0.32;
  addMesh(rightArm, new THREE.DodecahedronGeometry(0.85, 0), darkObsidian, 0, -5.0, 1.5); // fist
  // Smoldering dark obsidian blade with faint ember edge (shrouded in smoke, never a flat orange stick!)
  const sword = new THREE.Group();
  sword.position.set(0, -5.0, 1.8);
  const smolderMat = new THREE.MeshLambertMaterial({ color: '#1c0c08', emissive: '#a82600', emissiveIntensity: 0.45, flatShading: true });
  addMesh(sword, new THREE.BoxGeometry(0.36, 0.65, 6.2), darkObsidian, 0, 0, 3.0);
  addMesh(sword, new THREE.BoxGeometry(0.18, 0.25, 6.0), smolderMat, 0, 0, 3.0);
  rightArm.add(sword);
  body.add(rightArm);

  const leftArm = new THREE.Group();
  leftArm.position.set(4.1, 11.1, 0.4);
  addMesh(leftArm, new THREE.CylinderGeometry(0.85, 0.65, 5.4, 7), hideMat, 0, -2.5, 0.6).rotation.x = -0.32;
  addMesh(leftArm, new THREE.DodecahedronGeometry(0.85, 0), darkObsidian, 0, -5.0, 1.5);
  const whipSegs = [];
  const whipMat = new THREE.MeshLambertMaterial({ color: '#240b06', emissive: '#b83200', emissiveIntensity: 0.5 });
  for (let i = 0; i < 10; i++) {
    const seg = addMesh(leftArm, new THREE.BoxGeometry(0.18, 0.18, 0.85), i % 3 === 0 ? whipMat : darkObsidian, 0, -5.0 - i * 0.2, 1.8 + i * 0.75);
    whipSegs.push(seg);
  }
  body.add(leftArm);

  // Blazing molten orange-red firelight radiating from the Balrog's core & maw
  const fireLight = new THREE.PointLight('#ff3b00', 220, 62, 1.25);
  fireLight.position.set(0, 10.5, 3.8);
  group.add(fireLight);

  return { group, body, head, jaw, legs, wings, rightArm, leftArm, flames, smokes, eyeSprites, whipSegs, fireLight, hideMat };
}

/**
 * A glowing stone lashed to the crown of the pickaxe head, Deep Moria only: a faceted pale ice-blue crystal with
 * a few jagged shards and a soft additive halo, like Gandalf's staff in Moria. Attached only to this scene's own
 * hands instance, so the normal Acid Mines and Chamber of Mazarbul pickaxe are untouched.
 */
function attachGlowingStone(hands) {
  if (!hands?.pickaxe) return null;
  const g = new THREE.Group();
  g.name = 'deep-glow-stone';
  g.position.set(0, 0.715, 0);
  const crystalMat = new THREE.MeshBasicMaterial({ color: '#e6f5ff', fog: false });
  const shardMat = new THREE.MeshBasicMaterial({ color: '#b9dcff', fog: false });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), crystalMat);
  crystal.scale.set(0.85, 1.25, 0.85);
  crystal.rotation.y = 0.5;
  g.add(crystal);
  for (const [x, z, h, tilt] of [[-0.038, 0.012, 0.05, 0.45], [0.036, -0.01, 0.042, -0.5], [0.006, 0.036, 0.034, 0.2]]) {
    const sh = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), shardMat);
    sh.scale.set(0.7, h / 0.026, 0.7);
    sh.position.set(x, -0.012, z);
    sh.rotation.z = tilt;
    g.add(sh);
  }
  // Leather thongs lashing the stone to the pick head
  const thong = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.007, 4, 10), new THREE.MeshLambertMaterial({ color: '#5a3a22' }));
  thong.rotation.x = Math.PI / 2;
  thong.position.y = -0.028;
  g.add(thong);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: softCloudTex('rgba(240,250,255,0.95)', 'rgba(150,205,255,0.45)', 'rgba(90,160,255,0)'),
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false, opacity: 0.62,
  }));
  halo.position.y = 0.012;
  halo.scale.setScalar(0.2);
  g.add(halo);
  // A small cool light inside the hands scene so the pick head itself catches the crystal's glow
  const glow = new THREE.PointLight('#cfe8ff', 0.55, 0.9, 1.4);
  glow.position.y = 0.03;
  g.add(glow);
  hands.pickaxe.add(g);
  return { group: g, crystal, halo };
}

export class MoriaDeepScene {
  constructor(canvas, { reduceMotion = false, lowFlash = false, seed = 7, lostBug = null, onEvent } = {}) {
    this.reduce = reduceMotion;
    this.lowFlash = lowFlash;
    this.onEvent = onEvent;
    this.state = createDeepState(seed, { lostBug });
    this.pos = new THREE.Vector2(DEEP.spawn.x, DEEP.spawn.z);
    this.yaw = DEEP.spawn.yaw;
    this.pitch = 0.04;
    this.bob = 0;
    this.shake = 0;
    this.roarPulse = 0;
    this.hitStop = 0;
    this.fallY = 0;
    this.fallVy = 0;
    this.input = { f: 0, t: 0, s: 0, run: false };
    this.goblins = new Map();
    // Acid Mines low-res pixelated buffer (matching ChamberScene's 0.34, slightly sharper for huge scale)
    this.scale = 0.42;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(1);

    this.scene = new THREE.Scene();
    // Oppressive pitch-black darkness & dense abyssal fog so the cavern feels colossal & endless!
    this.baseFogColor = new THREE.Color('#040407');
    this.redFogColor = new THREE.Color('#190402');
    this.scene.background = this.baseFogColor.clone();
    this.scene.fog = new THREE.FogExp2(this.baseFogColor.getHex(), 0.0125);

    this.camera = new THREE.PerspectiveCamera(78, 1, 0.08, 150);
    this.camera.rotation.order = 'YXZ';

    // Grounded Acid Mines headlamp (tight atmospheric pool that illuminates nearby weathered stone)
    // The glowing stone lashed to your pickaxe (Gandalf's staff light in Moria): a cool pale ice-blue radial light
    // that throws far enough to pick the towering spiral pillars and vaulted ribs out of the darkness.
    this.hallLightBlend = 0;
    this.lamp = new THREE.PointLight('#cfe4ff', 22, 19, 1.65);
    this.scene.add(this.lamp);
    this.upBounce = new THREE.PointLight('#b0ceef', 5, 12, 1.4);
    this.scene.add(this.upBounce);
    this.ambient = new THREE.AmbientLight('#171a22', 0.24);
    this.scene.add(this.ambient);
    this.hemi = new THREE.HemisphereLight('#242733', '#060609', 0.18);
    this.scene.add(this.hemi);

    this.eyeMat = new THREE.MeshBasicMaterial({ color: '#ffd23a', fog: false });
    this.buildTunnel();
    this.buildVaultedHall();
    this.buildChasmAndBridge();
    this.buildLostBug();
    this.buildMythrilCorner();
    this.buildLembasCorner();
    this.balrogMesh = buildBalrog();
    this.balrogMesh.group.visible = false;
    this.scene.add(this.balrogMesh.group);
    this.buildUnseenPresence();
    this.rockMeshes = new Map();
    this.dustPuffs = [];
    this.rockGeo = new THREE.DodecahedronGeometry(1, 0);
    this.rockMat = new THREE.MeshLambertMaterial({ map: darkStoneTex(seeded(808), [2, 2]), color: '#3b3e47', flatShading: true });
    this.dustTex = softCloudTex('rgba(58,54,52,0.75)', 'rgba(34,32,34,0.42)', 'rgba(12,12,14,0)');
    this.buildMotesAndEmbers();

    this.hands = buildMineHands();
    this.pickStone = attachGlowingStone(this.hands);
    this.resize();
    this.unwatch = watchViewport(canvas, () => this.resize());
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }

  /** Zone 1: Way darker basalt-stone descending hallway with a real 90-degree L-dogleg bend so the
   *  vaulted hall is completely hidden until you round the final stone corner and step through the archway! */
  buildTunnel() {
    const s = this.scene, T = DEEP.tunnel, hw = T.halfW, h = T.height;
    const wallMat = new THREE.MeshLambertMaterial({ map: deepBasaltTex(seeded(101), [12, 2]) });
    const shortWallMat = new THREE.MeshLambertMaterial({ map: deepBasaltTex(seeded(103), [4, 2]) });
    const floorMat = new THREE.MeshLambertMaterial({ map: deepBasaltTex(seeded(102), [2, 18]) });
    const shortFloorMat = new THREE.MeshLambertMaterial({ map: deepBasaltTex(seeded(104), [5, 2]) });
    const ribMat = new THREE.MeshLambertMaterial({ color: '#15171d' });
    const stepMat = new THREE.MeshLambertMaterial({ color: '#1c1e26' });

    const bendSouthZ = T.bendZ + hw;
    const bendNorthZ = T.bendZ - hw;
    const yLeg1Start = 0;
    const yLeg1End = deepFloorY(0, T.bendZ);
    const yLeg2End = deepFloorY(T.exitX, T.bendZ);

    // --- LEG 1: Straight dark descending stone passage (z: 1.5 -> -49.9, x in [-1.95, +1.95]) ---
    const leg1Len = T.zStart - bendNorthZ;
    const leg1Slope = Math.atan((yLeg1Start - yLeg1End) / (T.zStart - T.bendZ));
    const leg1Hyp = Math.hypot(leg1Len, leg1Len * Math.tan(leg1Slope));
    const leg1MidZ = (T.zStart + bendNorthZ) / 2;
    const leg1MidY = (yLeg1Start + yLeg1End) / 2;

    const fl1 = addMesh(s, new THREE.PlaneGeometry(hw * 2 + 0.4, leg1Hyp), floorMat, 0, leg1MidY, leg1MidZ);
    fl1.rotation.x = -Math.PI / 2 + leg1Slope;
    const cl1 = addMesh(s, new THREE.PlaneGeometry(hw * 2 + 0.4, leg1Hyp), wallMat, 0, leg1MidY + h, leg1MidZ);
    cl1.rotation.x = Math.PI / 2 + leg1Slope;

    const w1L = addMesh(s, new THREE.PlaneGeometry(leg1Hyp, h + 1.4), wallMat, -hw, leg1MidY + h / 2, leg1MidZ);
    w1L.rotation.y = Math.PI / 2; w1L.rotation.order = 'YXZ'; w1L.rotation.z = leg1Slope;

    const e1Len = T.zStart - bendSouthZ;
    const e1Hyp = Math.hypot(e1Len, e1Len * Math.tan(leg1Slope));
    const e1MidZ = (T.zStart + bendSouthZ) / 2;
    const e1MidY = (yLeg1Start + deepFloorY(0, bendSouthZ)) / 2;
    const w1R = addMesh(s, new THREE.PlaneGeometry(e1Hyp, h + 1.4), wallMat, hw, e1MidY + h / 2, e1MidZ);
    w1R.rotation.y = -Math.PI / 2; w1R.rotation.order = 'YXZ'; w1R.rotation.z = -leg1Slope;

    addMesh(s, new THREE.PlaneGeometry(hw * 2 + 0.5, h + 1), shortWallMat, 0, h / 2, T.zStart);
    addMesh(s, new THREE.PlaneGeometry(hw * 2 + 0.6, h + 1.6), shortWallMat, 0, yLeg1End + h / 2, bendNorthZ);

    for (let z = -2.5; z >= bendSouthZ + 1.5; z -= 5.0) {
      const fy = deepFloorY(0, z);
      for (const sx of [-1, 1]) addMesh(s, new THREE.BoxGeometry(0.42, h + 0.2, 0.55), ribMat, sx * (hw - 0.14), fy + h / 2, z);
      addMesh(s, new THREE.BoxGeometry(hw * 2, 0.45, 0.55), ribMat, 0, fy + h - 0.18, z);
    }
    for (let z = -1.2; z >= bendSouthZ + 0.8; z -= 1.55) {
      const fy = deepFloorY(0, z);
      addMesh(s, new THREE.BoxGeometry(hw * 1.94, 0.14, 0.36), stepMat, 0, fy + 0.03, z);
    }

    // --- LEG 2: 90-degree dark bend East (x: -1.95 -> +12.0, z in [-49.9, -46.0]) ---
    const leg2XMin = -hw, leg2XMax = T.exitX + hw;
    const leg2Len = leg2XMax - leg2XMin;
    const leg2MidX = (leg2XMin + leg2XMax) / 2;
    const leg2MidY = (yLeg1End + yLeg2End) / 2;
    const leg2Slope = Math.atan((yLeg1End - yLeg2End) / leg2Len);
    const leg2Hyp = Math.hypot(leg2Len, yLeg1End - yLeg2End);

    const fl2 = addMesh(s, new THREE.PlaneGeometry(leg2Hyp, hw * 2 + 0.4), shortFloorMat, leg2MidX, leg2MidY, T.bendZ);
    fl2.rotation.x = -Math.PI / 2; fl2.rotation.z = -leg2Slope;
    const cl2 = addMesh(s, new THREE.PlaneGeometry(leg2Hyp, hw * 2 + 0.4), shortWallMat, leg2MidX, leg2MidY + h, T.bendZ);
    cl2.rotation.x = Math.PI / 2; cl2.rotation.z = leg2Slope;

    const s2Len = leg2XMax - hw;
    const s2W = addMesh(s, new THREE.PlaneGeometry(s2Len, h + 1.6), shortWallMat, hw + s2Len / 2, leg2MidY + h / 2, bendSouthZ);
    s2W.rotation.y = Math.PI;
    const n2Len = (T.exitX - hw) - leg2XMin;
    addMesh(s, new THREE.PlaneGeometry(n2Len, h + 1.6), shortWallMat, leg2XMin + n2Len / 2, leg2MidY + h / 2, bendNorthZ);
    const e2W = addMesh(s, new THREE.PlaneGeometry(hw * 2 + 0.6, h + 1.8), shortWallMat, leg2XMax, yLeg2End + h / 2, T.bendZ);
    e2W.rotation.y = -Math.PI / 2;

    for (const rx of [3.2, 6.8]) {
      const fy = deepFloorY(rx, T.bendZ);
      for (const sz of [-1, 1]) addMesh(s, new THREE.BoxGeometry(0.55, h + 0.2, 0.42), ribMat, rx, fy + h / 2, T.bendZ + sz * (hw - 0.14));
      addMesh(s, new THREE.BoxGeometry(0.55, 0.45, hw * 2), ribMat, rx, fy + h - 0.18, T.bendZ);
    }

    // --- LEG 3: Final 90-degree turn North into the Vaulted Hall (x in [8.1, 12.0], z: -49.9 -> -56.0) ---
    const leg3Len = bendNorthZ - T.zEnd;
    const leg3MidZ = (bendNorthZ + T.zEnd) / 2;
    const leg3MidY = (yLeg2End + HALL_Y) / 2;
    const leg3Slope = Math.atan((yLeg2End - HALL_Y) / leg3Len);
    const leg3Hyp = Math.hypot(leg3Len, yLeg2End - HALL_Y);

    const fl3 = addMesh(s, new THREE.PlaneGeometry(hw * 2 + 0.4, leg3Hyp), shortFloorMat, T.exitX, leg3MidY, leg3MidZ);
    fl3.rotation.x = -Math.PI / 2 + leg3Slope;
    const cl3 = addMesh(s, new THREE.PlaneGeometry(hw * 2 + 0.4, leg3Hyp), shortWallMat, T.exitX, leg3MidY + h, leg3MidZ);
    cl3.rotation.x = Math.PI / 2 + leg3Slope;

    for (const sx of [-1, 1]) {
      const w3 = addMesh(s, new THREE.PlaneGeometry(leg3Hyp + 0.4, h + 1.4), shortWallMat, T.exitX + sx * hw, leg3MidY + h / 2, leg3MidZ);
      w3.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      w3.rotation.order = 'YXZ';
      w3.rotation.z = sx > 0 ? -leg3Slope : leg3Slope;
    }
    for (const sx of [-1, 1]) addMesh(s, new THREE.BoxGeometry(0.55, h + 0.4, 0.7), ribMat, T.exitX + sx * (hw - 0.1), HALL_Y + h / 2, T.zEnd + 0.25);
    addMesh(s, new THREE.BoxGeometry(hw * 2 + 0.4, 0.55, 0.7), ribMat, T.exitX, HALL_Y + h - 0.15, T.zEnd + 0.25);
  }

  /** Zone 2: Enormous dark 28m Vaulted Hall fading up into abyssal shadow, pierced by distant amber glow. */
  buildVaultedHall() {
    const s = this.scene, H = DEEP.hall, T = DEEP.tunnel, A = DEEP.chasmArch;
    const hallLen = H.zStart - H.zEnd;
    const hallMidZ = (H.zStart + H.zEnd) / 2;

    const floorMat = new THREE.MeshLambertMaterial({ map: checkerFloorTex([12, 22]) });
    const fl = addMesh(s, new THREE.PlaneGeometry(H.halfW * 2, hallLen), floorMat, 0, H.y, hallMidZ);
    fl.rotation.x = -Math.PI / 2;

    const wallMat = new THREE.MeshLambertMaterial({ map: darkStoneTex(seeded(201), [12, 6]), color: '#6b707c' });
    const vaultMat = new THREE.MeshLambertMaterial({ color: '#14151c' });
    const ribMat = new THREE.MeshLambertMaterial({ color: '#2b2d38' });
    const pillarMat = new THREE.MeshLambertMaterial({ map: spiralPillarTex([2, 5]), color: '#8f94a0' });
    const plinthMat = new THREE.MeshLambertMaterial({ color: '#1f2129' });

    const west = addMesh(s, new THREE.PlaneGeometry(hallLen, H.height), wallMat, -H.halfW, H.y + H.height / 2, hallMidZ);
    west.rotation.y = Math.PI / 2;

    // East wall split around the tall 18m Grand Chasm Archway so the colossal Balrog towers visibly behind it!
    const archH = 18.5;
    const eastSouthLen = H.zStart - (A.z + A.halfW);
    const eastNorthLen = (A.z - A.halfW) - H.zEnd;
    const eSouth = addMesh(s, new THREE.PlaneGeometry(eastSouthLen, H.height), wallMat, H.halfW, H.y + H.height / 2, H.zStart - eastSouthLen / 2);
    eSouth.rotation.y = -Math.PI / 2;
    const eNorth = addMesh(s, new THREE.PlaneGeometry(eastNorthLen, H.height), wallMat, H.halfW, H.y + H.height / 2, H.zEnd + eastNorthLen / 2);
    eNorth.rotation.y = -Math.PI / 2;
    const eTop = addMesh(s, new THREE.PlaneGeometry(A.halfW * 2 + 0.4, H.height - archH), wallMat, H.halfW, H.y + archH + (H.height - archH) / 2, A.z);
    eTop.rotation.y = -Math.PI / 2;
    for (const sz of [-1, 1]) {
      addMesh(s, new THREE.BoxGeometry(1.5, archH, 1.2), plinthMat, H.halfW - 0.2, H.y + archH / 2, A.z + sz * (A.halfW + 0.5));
    }
    addGothicArch(s, ribMat, H.halfW - 0.2, A.z - A.halfW - 0.3, H.halfW - 0.2, A.z + A.halfW + 0.3, H.y + 13.5, H.y + 19.5, 0.85);

    // North & South walls
    addMesh(s, new THREE.PlaneGeometry(H.halfW * 2, H.height), wallMat, 0, H.y + H.height / 2, H.zEnd);
    // South wall split around Leg 3 tunnel opening at x = T.exitX (10.05)
    const sLeftW = (T.exitX - T.halfW) - (-H.halfW);
    const sRightW = H.halfW - (T.exitX + T.halfW);
    const swL = addMesh(s, new THREE.PlaneGeometry(sLeftW, H.height), wallMat, -H.halfW + sLeftW / 2, H.y + H.height / 2, H.zStart);
    swL.rotation.y = Math.PI;
    const swR = addMesh(s, new THREE.PlaneGeometry(sRightW, H.height), wallMat, (T.exitX + T.halfW) + sRightW / 2, H.y + H.height / 2, H.zStart);
    swR.rotation.y = Math.PI;
    const sTop = addMesh(s, new THREE.PlaneGeometry(T.halfW * 2 + 0.4, H.height - T.height), wallMat, T.exitX, H.y + T.height + (H.height - T.height) / 2, H.zStart);
    sTop.rotation.y = Math.PI;

    const ceil = addMesh(s, new THREE.PlaneGeometry(H.halfW * 2 + 2, hallLen + 2), vaultMat, 0, H.y + H.height, hallMidZ);
    ceil.rotation.x = Math.PI / 2;

    // 24 Colossal Spiral Stone Pillars rising into the dark vaulted blackness
    const pillarH = 20.0;
    for (const p of DEEP.pillars) {
      addMesh(s, new THREE.CylinderGeometry(p.r, p.r * 1.08, pillarH, 10), pillarMat, p.x, H.y + pillarH / 2, p.z);
      addMesh(s, new THREE.BoxGeometry(p.r * 2.55, 0.65, p.r * 2.55), plinthMat, p.x, H.y + 0.32, p.z);
      addMesh(s, new THREE.CylinderGeometry(p.r * 1.24, p.r * 1.32, 0.55, 9), plinthMat, p.x, H.y + 0.85, p.z);
      addMesh(s, new THREE.CylinderGeometry(p.r * 1.55, p.r * 1.05, 1.3, 9), plinthMat, p.x, H.y + pillarH - 0.3, p.z);
    }

    const zRows = [-64, -74, -84, -94, -104, -114];
    for (const z of zRows) {
      addGothicArch(s, ribMat, -6.2, z, 6.2, z, H.y + pillarH - 0.5, H.y + 27.2, 0.72);
      addGothicArch(s, ribMat, -13.2, z, -6.2, z, H.y + pillarH - 1.0, H.y + 24.5, 0.55);
      addGothicArch(s, ribMat, 6.2, z, 13.2, z, H.y + pillarH - 1.0, H.y + 24.5, 0.55);
      addGothicArch(s, ribMat, -19, z, -13.2, z, H.y + pillarH - 1.5, H.y + 23.0, 0.45);
      addGothicArch(s, ribMat, 13.2, z, 19, z, H.y + pillarH - 1.5, H.y + 23.0, 0.45);
    }
    for (let i = 0; i < zRows.length - 1; i++) {
      const z1 = zRows[i], z2 = zRows[i + 1];
      for (const x of [-6.2, 6.2]) {
        addGothicArch(s, ribMat, x, z1, x, z2, H.y + pillarH - 1.2, H.y + 24.2, 0.58);
      }
      addGothicArch(s, ribMat, -6.2, z1, 6.2, z2, H.y + pillarH - 0.5, H.y + 27.5, 0.42);
      addGothicArch(s, ribMat, 6.2, z1, -6.2, z2, H.y + pillarH - 0.5, H.y + 27.5, 0.42);
    }

    // Distant fiery amber portal piercing through the black darkness at the far end (z = -126)
    const portalShape = new THREE.Shape();
    portalShape.moveTo(-2.6, 0);
    portalShape.lineTo(-2.6, 6.8);
    portalShape.quadraticCurveTo(-2.2, 11.4, 0, 13.8);
    portalShape.quadraticCurveTo(2.2, 11.4, 2.6, 6.8);
    portalShape.lineTo(2.6, 0);
    portalShape.closePath();
    this.portalMat = new THREE.MeshBasicMaterial({ color: '#ff9624', fog: false });
    addMesh(s, new THREE.ShapeGeometry(portalShape, 10), this.portalMat, 0, H.y, H.zEnd + 0.12);
    addGothicArch(s, ribMat, -3.2, H.zEnd + 0.35, 3.2, H.zEnd + 0.35, H.y + 7.2, H.y + 14.8, 0.65);

    // Subtle cold shadowy slate light high in the vaults so the towering gothic arches loom out of the black abyss
    for (const z of [-72, -102]) {
      const vl = new THREE.PointLight('#52486e', 88, 56, 1.35);
      vl.position.set(0, H.y + 19, z);
      s.add(vl);
    }
    // Warm distant amber glow at the far archway piercing the blackness
    this.farGlow = new THREE.PointLight('#ff7b18', 115, 58, 1.35);
    this.farGlow.position.set(0, H.y + 6.0, H.zEnd + 5.0);
    s.add(this.farGlow);

    // Crimson-red Balrog warning light (starts at 0, blooms dramatically BEFORE the Balrog steps out of the dark!)
    this.redLight = new THREE.PointLight('#ff1800', 0, 92, 1.15);
    this.redLight.position.set(0, H.y + 9.5, H.zEnd + 6);
    s.add(this.redLight);
  }

  /** Zone 3: Dark Bottomless Chasm & Weathered Narrow Arched Bridge of Khazad-dûm. */
  buildChasmAndBridge() {
    const s = this.scene, B = DEEP.bridge, H = DEEP.hall;
    const stoneMat = new THREE.MeshLambertMaterial({ map: chasmStoneTex([4, 4]), color: '#868077' });
    const darkRockMat = new THREE.MeshLambertMaterial({ map: chasmStoneTex([6, 8]), color: '#3b3732' });
    const bridgeDeckMat = new THREE.MeshLambertMaterial({ map: chasmStoneTex([12, 1]), color: '#9c958a' });

    // Approach stone landing (x: 19..25)
    addMesh(s, new THREE.BoxGeometry(6.4, 3.2, B.landingHalfW * 2), stoneMat, 22, H.y - 1.6, B.z);
    for (const sz of [-1, 1]) {
      addMesh(s, new THREE.BoxGeometry(5.5, 11, 2.2), darkRockMat, 21.5, H.y + 4.5, B.z + sz * (B.landingHalfW + 1.0));
    }

    // Sheer dark cliff walls plunging into the bottomless abyss
    for (const cx of [23.2, 62.8]) {
      addMesh(s, new THREE.BoxGeometry(4.2, 64, 72), darkRockMat, cx, H.y - 32.5, B.z);
    }
    // Monumental dark gothic chasm arches rising out of the shadow
    for (const sz of [-1, 1]) {
      addMesh(s, new THREE.BoxGeometry(58, 84, 3), darkRockMat, 43, H.y + 8, B.z + sz * 32);
      for (const px of [28, 38, 48, 58]) {
        addMesh(s, new THREE.BoxGeometry(2.6, 68, 2.6), stoneMat, px, H.y + 10, B.z + sz * 15.5);
        addMesh(s, new THREE.BoxGeometry(3.4, 1.4, 3.4), stoneMat, px, H.y + 24, B.z + sz * 15.5);
      }
      for (const [x1, x2] of [[28, 38], [38, 48], [48, 58]]) {
        addGothicArch(s, stoneMat, x1, B.z + sz * 15.5, x2, B.z + sz * 15.5, H.y + 20, H.y + 32, 1.15);
      }
    }
    for (const ax of [32, 43, 54]) {
      addGothicArch(s, stoneMat, ax, B.z - 15.5, ax, B.z + 15.5, H.y + 18, H.y + 35, 1.25);
    }

    // Narrow Arched Bridge of Khazad-dûm (weathered dark dwarven stone, ZERO railings!)
    const span = B.spanEnd - B.spanStart;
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
      const deck = addMesh(s, new THREE.BoxGeometry(hyp, 0.75, B.halfW * 2), bridgeDeckMat, xm, ym - 0.37, B.z);
      deck.rotation.z = ang;
      const u = (xm - B.spanStart) / span;
      const ribDepth = 1.2 + Math.pow(Math.abs(u - 0.5) * 2, 1.6) * 5.8;
      addMesh(s, new THREE.BoxGeometry(segLen + 0.06, ribDepth, B.halfW * 1.45), stoneMat, xm, ym - 0.7 - ribDepth / 2, B.z);
    }

    // Far stone landing & Cool Pale-Blue Daylight Exit Archway
    addMesh(s, new THREE.BoxGeometry(10, 3.2, B.landingHalfW * 2 + 0.6), stoneMat, 66, H.y - 1.6, B.z);
    for (const sz of [-1, 1]) {
      addMesh(s, new THREE.BoxGeometry(2.2, 12, 1.6), stoneMat, 68.4, H.y + 6.0, B.z + sz * (B.landingHalfW + 0.3));
    }
    addGothicArch(s, stoneMat, 68.4, B.z - B.landingHalfW, 68.4, B.z + B.landingHalfW, H.y + 8.5, H.y + 13.5, 0.9);
    const exitGlowMat = new THREE.MeshBasicMaterial({ color: '#cfe8ff', fog: false });
    const exitPlane = addMesh(s, new THREE.PlaneGeometry(B.landingHalfW * 1.8, 10.5), exitGlowMat, 69.2, H.y + 5.25, B.z);
    exitPlane.rotation.y = -Math.PI / 2;
    const exitLight = new THREE.PointLight('#a6d4ff', 42, 34, 1.4);
    exitLight.position.set(64.0, H.y + 4.5, B.z);
    s.add(exitLight);

    // Dramatic fiery orange glow from the Balrog's side of the chasm (ramps up when Balrog arrives) + dim cold mist fill
    this.chasmFireLight = new THREE.PointLight('#ff4a0e', 28, 65, 1.3);
    this.chasmFireLight.position.set(23, H.y + 11, B.z);
    s.add(this.chasmFireLight);
    const chasmMist = new THREE.PointLight('#6a7280', 36, 72, 1.4);
    chasmMist.position.set(44, H.y + 18, B.z);
    s.add(chasmMist);
  }

  /** The north-west corner of the vaulted hall: a toppled, broken dwarven pillar and rubble, and behind it, half
   *  buried, the Mythril Coat. No marker, no glow: the mail is dark tarnished silver that only gives a faint
   *  silvery-blue sheen when your lamp is close. Hidden until you have found your bug; gone once claimed. */
  buildMythrilCorner() {
    const s = this.scene, M = MYTHRIL, y = HALL_Y;
    const g = new THREE.Group();
    const stone = new THREE.MeshLambertMaterial({ map: darkStoneTex(seeded(311), [2, 2]), color: '#5a5e68' });
    const rubble = new THREE.MeshLambertMaterial({ map: darkStoneTex(seeded(313), [1, 1]), color: '#474b55', flatShading: true });
    // fallen pillar lying on its side, snapped in two, angled across the corner
    const shaft = addMesh(g, new THREE.CylinderGeometry(M.pillar.r * 0.92, M.pillar.r, 3.4, 9), stone, M.pillar.x, y + M.pillar.r * 0.9, M.pillar.z);
    shaft.rotation.z = Math.PI / 2; shaft.rotation.y = 0.62;
    const stub = addMesh(g, new THREE.CylinderGeometry(M.pillar.r * 0.8, M.pillar.r * 1.05, 1.5, 9), stone, M.pillar.x + 1.9, y + 0.75, M.pillar.z + 1.25);
    stub.rotation.z = 0.18;
    addMesh(g, new THREE.BoxGeometry(M.pillar.r * 2.5, 0.5, M.pillar.r * 2.5), rubble, M.pillar.x + 1.9, y + 0.25, M.pillar.z + 1.25);
    const rnd = seeded(317);
    for (let i = 0; i < 9; i++) {
      const rx = M.x + (rnd() - 0.5) * 2.6, rz = M.z + (rnd() - 0.5) * 2.4, sc = 0.22 + rnd() * 0.38;
      const rock = addMesh(g, new THREE.DodecahedronGeometry(sc, 0), rubble, rx, y + sc * 0.55, rz);
      rock.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    }
    // the coat: folded rings of mail draped over a broken stone, mostly the colour of the rubble
    const coat = new THREE.Group();
    this.mythrilMat = new THREE.MeshLambertMaterial({ color: '#4d5560', emissive: '#6f93b8', emissiveIntensity: 0.0 });
    const mail = addMesh(coat, new THREE.SphereGeometry(0.42, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), this.mythrilMat, 0, 0.12, 0);
    mail.scale.set(1.25, 0.62, 0.95); mail.rotation.y = 0.5;
    const fold = addMesh(coat, new THREE.TorusGeometry(0.3, 0.07, 5, 12), this.mythrilMat, 0.05, 0.2, 0.02);
    fold.rotation.x = Math.PI / 2 - 0.25;
    const hem = addMesh(coat, new THREE.BoxGeometry(0.62, 0.05, 0.18), this.mythrilMat, -0.22, 0.15, 0.3);
    hem.rotation.y = -0.4;
    // a couple of dull ring links catching the light
    this.mythrilGlint = new THREE.MeshBasicMaterial({ color: '#bcd6ee', transparent: true, opacity: 0.0, fog: true });
    for (const [gx, gz] of [[-0.12, 0.1], [0.14, -0.06], [0.02, 0.22]]) {
      const link = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.012, 4, 8), this.mythrilGlint);
      link.position.set(gx, 0.33, gz); link.rotation.x = Math.PI / 2 + 0.3;
      coat.add(link);
    }
    coat.position.set(M.x, y, M.z);
    g.add(coat);
    g.visible = false;
    s.add(g);
    this.mythril = { group: g, coat, claimed: false, near: false, claiming: false, found: false };
  }

  /** Called by the React layer with the server's view: already claimed coats never appear. */
  setMythrilClaimed(claimed) {
    if (this.mythril) this.mythril.claimed = !!claimed;
  }

  syncMythril(now) {
    const m = this.mythril;
    if (!m) return;
    const show = mythrilAvailable(this.state, m.claimed) && !m.found;
    m.group.visible = show;
    const d = Math.hypot(this.pos.x - MYTHRIL.x, this.pos.y - MYTHRIL.z);
    // faint sheen only within a few metres: nothing carries across the hall
    const close = Math.max(0, Math.min(1, (6.5 - d) / 4.0));
    const shimmer = this.reduce ? 1 : 0.82 + Math.sin(now / 700) * 0.18;
    this.mythrilMat.emissiveIntensity = show ? 0.22 * close * shimmer : 0;
    this.mythrilGlint.opacity = show ? 0.55 * close * shimmer : 0;
    const near = show && mythrilNear(this.pos.x, this.pos.y);
    if (near !== m.near) { m.near = near; this.onEvent?.('mythril-near', { near }, this.state); }
  }

  /** Swing / tap while standing over the coat picks it up instead of swinging at air. */
  tryMythrilPickup() {
    const m = this.mythril;
    if (!m || m.claiming || m.found || !m.near) return false;
    if (!mythrilAvailable(this.state, m.claimed)) return false;
    m.claiming = true;
    this.onEvent?.('mythril-pickup', {}, this.state);
    return true;
  }

  mythrilResult(ok) {
    const m = this.mythril;
    if (!m) return;
    m.claiming = false;
    if (ok) { m.found = true; m.claimed = true; m.group.visible = false; if (m.near) { m.near = false; this.onEvent?.('mythril-near', { near: false }, this.state); } }
  }

  /** The north-east corner of the vaulted hall: a fallen column drum and rubble, and behind it, in the shadow of the
   *  corner, one piece of Lembas bread wrapped in a mallorn leaf. No marker, no glow: the leaf is a dull olive that only
   *  gives a faint gold-green sheen when your lamp is close. Gone once you have eaten it. */
  buildLembasCorner() {
    const s = this.scene, L = LEMBAS, y = HALL_Y;
    const g = new THREE.Group();
    const stone = new THREE.MeshLambertMaterial({ map: darkStoneTex(seeded(321), [2, 2]), color: '#565a64' });
    const rubble = new THREE.MeshLambertMaterial({ map: darkStoneTex(seeded(323), [1, 1]), color: '#444851', flatShading: true });
    // a broken column drum lying on its side across the corner, with its snapped neighbour beside it
    const drum = addMesh(g, new THREE.CylinderGeometry(L.drum.r * 0.95, L.drum.r, 1.7, 10), stone, L.drum.x, y + L.drum.r * 0.92, L.drum.z);
    drum.rotation.z = Math.PI / 2; drum.rotation.y = -0.78;
    const chunk = addMesh(g, new THREE.CylinderGeometry(L.drum.r * 0.7, L.drum.r * 0.82, 0.9, 9), stone, L.drum.x - 1.55, y + 0.42, L.drum.z + 0.55);
    chunk.rotation.z = 0.22; chunk.rotation.y = 0.4;
    const rnd = seeded(327);
    for (let i = 0; i < 8; i++) {
      const rx = L.x + (rnd() - 0.5) * 2.4, rz = L.z + (rnd() - 0.5) * 2.2, sc = 0.2 + rnd() * 0.34;
      const rock = addMesh(g, new THREE.DodecahedronGeometry(sc, 0), rubble, rx, y + sc * 0.5, rz);
      rock.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    }
    // the lembas: a small pale wafer in a folded mallorn leaf, tied with a thin cord
    const bread = new THREE.Group();
    this.lembasLeafMat = new THREE.MeshLambertMaterial({ color: '#3f4a2c', emissive: '#9fb35a', emissiveIntensity: 0.0, flatShading: true });
    const leaf = addMesh(bread, new THREE.SphereGeometry(0.34, 7, 5), this.lembasLeafMat, 0, 0.1, 0);
    leaf.scale.set(1.35, 0.42, 0.8); leaf.rotation.y = -0.45;
    const fold = addMesh(bread, new THREE.ConeGeometry(0.2, 0.5, 4), this.lembasLeafMat, 0.3, 0.13, 0.08);
    fold.rotation.z = -Math.PI / 2 + 0.2; fold.rotation.y = 0.3;
    this.lembasCrumbMat = new THREE.MeshLambertMaterial({ color: '#b9a77a', emissive: '#e8d59a', emissiveIntensity: 0.0 });
    const wafer = addMesh(bread, new THREE.CylinderGeometry(0.15, 0.16, 0.07, 8), this.lembasCrumbMat, -0.2, 0.17, -0.04);
    wafer.rotation.z = 0.12;
    const cord = addMesh(bread, new THREE.TorusGeometry(0.2, 0.014, 4, 10), new THREE.MeshLambertMaterial({ color: '#6b5a3a' }), 0.02, 0.12, 0);
    cord.rotation.x = Math.PI / 2; cord.scale.set(1.3, 0.85, 1);
    bread.position.set(L.x, y, L.z);
    g.add(bread);
    g.visible = false;
    s.add(g);
    this.lembas = { group: g, bread, used: false, near: false, claiming: false, done: false };
  }

  /** Called by the React layer with the server's view: a player who already ate it never sees it again. */
  setLembasUsed(used) {
    if (this.lembas) this.lembas.used = !!used;
  }

  syncLembas(now) {
    const m = this.lembas;
    if (!m) return;
    const show = lembasAvailable(this.state, m.used) && !m.done;
    m.group.visible = show;
    const d = Math.hypot(this.pos.x - LEMBAS.x, this.pos.y - LEMBAS.z);
    const close = Math.max(0, Math.min(1, (6.0 - d) / 3.8));
    const shimmer = this.reduce ? 1 : 0.84 + Math.sin(now / 820) * 0.16;
    this.lembasLeafMat.emissiveIntensity = show ? 0.2 * close * shimmer : 0;
    this.lembasCrumbMat.emissiveIntensity = show ? 0.16 * close * shimmer : 0;
    const near = show && lembasNear(this.pos.x, this.pos.y);
    if (near !== m.near) { m.near = near; this.onEvent?.('lembas-near', { near }, this.state); }
  }

  /** Swing / tap while standing over the lembas picks it up instead of swinging at air. */
  tryLembasPickup() {
    const m = this.lembas;
    if (!m || m.claiming || m.done || !m.near) return false;
    if (!lembasAvailable(this.state, m.used)) return false;
    m.claiming = true;
    this.onEvent?.('lembas-pickup', {}, this.state);
    return true;
  }

  /** Server answered: eaten removes it for good; not eaten (no bug / already level 10 / error) leaves it in place. */
  lembasResult(eaten) {
    const m = this.lembas;
    if (!m) return;
    m.claiming = false;
    if (eaten) { m.done = true; m.used = true; m.group.visible = false; if (m.near) { m.near = false; this.onEvent?.('lembas-near', { near: false }, this.state); } }
  }

  /** Your actual lost bug waiting in the dark vaulted hall (warm familiar emerald-gold glow). */
  buildLostBug() {
    const info = this.state.bug.info;
    const g = new THREE.Group();
    let m;
    const species = info?.species ? BY_ID[info.species] : null;
    if (species) {
      const tex = bugTexture(THREE, species, info.style || null);
      m = new THREE.Mesh(
        new THREE.PlaneGeometry(0.95, 0.95),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }),
      );
    } else {
      m = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 10, 8),
        new THREE.MeshBasicMaterial({ color: '#d8ff72', fog: false }),
      );
      m.scale.set(1.4, 0.75, 1);
    }
    m.position.y = 0.75;
    g.add(m);
    const glow = new THREE.PointLight('#9eff66', 9, 9, 1.5);
    glow.position.set(0, 1.0, 0);
    g.add(glow);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.85, 24),
      new THREE.MeshBasicMaterial({ color: '#b4ff7a', transparent: true, opacity: 0.4, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    g.add(ring);
    g.position.set(this.state.bug.x, this.state.bug.y, this.state.bug.z);
    this.scene.add(g);
    this.bugMesh = { group: g, mesh: m, glow, ring };
  }

  /** Floating cavern dust motes (Acid Mines atmosphere) + fiery ash/embers when the Balrog approaches. */
  /** Unseen Balrog presence in the vaulted hall: moving fiery crimson-orange light + 14 huge rolling dark shadow/smoke
   *  plumes surging across the towering pillars — inferring the Balrog is coming without showing a 3D model yet! */
  buildUnseenPresence() {
    const g = new THREE.Group();
    this.presenceGroup = g;
    this.presenceLight = new THREE.PointLight('#ff2e00', 0, 88, 1.15);
    this.presenceLight.position.set(0, 12, 4);
    g.add(this.presenceLight);
    this.presenceBackLight = new THREE.PointLight('#ff7b14', 0, 62, 1.25);
    this.presenceBackLight.position.set(0, 6, -3);
    g.add(this.presenceBackLight);

    const shadowTex = softCloudTex('rgba(5,3,5,0.92)', 'rgba(18,6,6,0.62)', 'rgba(4,2,4,0)');
    const r = seeded(777);
    this.shadowPlumes = [];
    for (let i = 0; i < 14; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: shadowTex, transparent: true, depthWrite: false, opacity: 0,
      }));
      const bx = (r() - 0.5) * 20;
      const by = 4 + r() * 16;
      const bz = (r() - 0.5) * 14;
      const sc = 10 + r() * 11;
      sp.position.set(bx, by, bz);
      sp.scale.set(sc, sc, 1);
      g.add(sp);
      this.shadowPlumes.push({ sp, bx, by, bz, sc, ph: r() * Math.PI * 2 });
    }
    g.position.set(DEEP.balrogSpawn.x, HALL_Y, DEEP.balrogSpawn.z);
    this.scene.add(g);
  }

  buildMotesAndEmbers() {
    const N = this.reduce ? 50 : 140;
    const pos = new Float32Array(N * 3);
    this.emberData = [];
    const r = seeded(808);
    for (let i = 0; i < N; i++) {
      this.emberData.push({
        ox: (r() - 0.5) * 34,
        oz: (r() - 0.5) * 44,
        y: r() * 22,
        vy: 0.45 + r() * 1.6,
        ph: r() * Math.PI * 2,
      });
    }
    this.emberGeo = new THREE.BufferGeometry();
    this.emberGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.emberMat = new THREE.PointsMaterial({
      color: '#a8b8c8', size: 0.14, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.scene.add(new THREE.Points(this.emberGeo, this.emberMat));
  }

  swing() {
    if (this.state.phase === 'escaped' || this.state.phase === 'fell' || this.state.phase === 'caught') return 'none';
    const now = performance.now();
    if (now - (this.swungAt || 0) < 280) return 'none';
    this.swungAt = now;
    whackMineHands(this.hands);
    if (this.tryMythrilPickup()) return 'mythril';
    if (this.tryLembasPickup()) return 'lembas';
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
    if (ph === 'escaped' || ph === 'fell' || ph === 'crushed' || !(f || s)) return 0;
    const sp = (this.input.run ? DEEP_RUN : DEEP_WALK) * dt * (f && s ? 0.78 : 1);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const dx = (fx * f + rx * s) * sp, dz = (fz * f + rz * s) * sp;
    const x0 = this.pos.x, z0 = this.pos.y;
    if (!deepBlocked(this.pos.x + dx, this.pos.y, DEEP_RADIUS)) this.pos.x += dx;
    if (!deepBlocked(this.pos.x, this.pos.y + dz, DEEP_RADIUS)) this.pos.y += dz;
    this.bob += dt * (this.input.run ? 11.5 : 9.0);
    return Math.hypot(this.pos.x - x0, this.pos.y - z0);
  }

  syncBug(now) {
    const b = this.state.bug, bm = this.bugMesh;
    if (!bm) return;
    const t = now / 1000;
    const hop = this.reduce ? 0 : Math.abs(Math.sin(t * (b.found ? 9 : 4.5))) * 0.14;
    bm.group.position.set(b.x, b.y + hop, b.z);
    bm.mesh.lookAt(this.camera.position.x, b.y + 0.75, this.camera.position.z);
    bm.ring.visible = !b.found;
    if (!b.found) bm.ring.scale.setScalar(1 + Math.sin(t * 4) * 0.15);
  }

  syncGoblins(now) {
    for (const g of this.state.goblins) {
      let m = this.goblins.get(g.id);
      if (!m) {
        m = buildDeepGoblin(g.skin, g.stab, this.eyeMat);
        this.goblins.set(g.id, m);
        this.scene.add(m.group);
      }
      const t = now / 1000 + g.id;
      const gr = m.group;
      const lift = this.reduce ? goblinLift(g) * 0.4 : goblinLift(g);

      if (g.state === 'climb' && g.pillar) {
        gr.position.set(g.x, g.y, g.z);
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
      gr.scale.setScalar(g.scale || 1.22);
    }
  }

  /** Render real falling dark-stone boulders from the vaulted ceiling + dust plumes on floor impact! */
  syncRocks(now, dt) {
    const activeIds = new Set();
    for (const rk of this.state.rocks) {
      activeIds.add(rk.id);
      let m = this.rockMeshes.get(rk.id);
      if (!m) {
        m = new THREE.Mesh(this.rockGeo, this.rockMat);
        m.scale.set(rk.radius * 1.15, rk.radius * 0.88, rk.radius * 1.05);
        this.scene.add(m);
        this.rockMeshes.set(rk.id, m);
      }
      m.position.set(rk.x, rk.y, rk.z);
      m.rotation.set(rk.rotX, rk.rotY, 0);
      if (rk.landed && !m.userData.puffed) {
        m.userData.puffed = true;
        const puff = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.dustTex, transparent: true, depthWrite: false, opacity: 0.72,
        }));
        puff.position.set(rk.x, rk.groundY + 0.6, rk.z);
        puff.scale.set(rk.radius * 2.4, rk.radius * 1.8, 1);
        this.scene.add(puff);
        this.dustPuffs.push({ sp: puff, age: 0, maxAge: 1.4, baseScale: rk.radius * 2.4 });
      }
    }
    for (const [id, m] of this.rockMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(m);
        this.rockMeshes.delete(id);
      }
    }
    for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
      const p = this.dustPuffs[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.sp);
        p.sp.material.dispose();
        this.dustPuffs.splice(i, 1);
      } else {
        const u = p.age / p.maxAge;
        p.sp.position.y += dt * 1.1;
        const sc = p.baseScale * (1 + u * 2.2);
        p.sp.scale.set(sc, sc * 0.78, 1);
        p.sp.material.opacity = 0.72 * (1 - u);
      }
    }
  }

  syncBalrog(now, dt) {
    const B = this.state.balrog, bm = this.balrogMesh;
    const t = now / 1000;
    const rl = B.redLight;
    const flicker = 1 + Math.sin(t * 9.5) * 0.14 + Math.sin(t * 17) * 0.08;
    this.roarPulse = Math.max(0, this.roarPulse - dt * 1.2);

    // Unseen Balrog firelight & rolling dark shadow plumes surge across the vaulted hall!
    this.redLight.intensity = rl * 220 * flicker;
    if (this.presenceGroup) {
      this.presenceGroup.position.set(B.x, HALL_Y, B.z);
      this.presenceLight.intensity = rl * (260 + this.roarPulse * 110) * flicker;
      this.presenceBackLight.intensity = rl * 130 * flicker;
      for (const sp of this.shadowPlumes) {
        sp.sp.material.opacity = B.visible ? 0.28 : Math.min(0.84, rl * 0.88);
        sp.sp.position.x = sp.bx + Math.sin(t * 0.85 + sp.ph) * 2.4;
        sp.sp.position.y = sp.by + Math.cos(t * 0.65 + sp.ph) * 1.6;
      }
    }
    if (rl > 0.05) {
      this.portalMat.color.set('#ff1e00').lerp(new THREE.Color('#ff8418'), 0.25 + Math.sin(t * 8) * 0.2);
      const fc = this.baseFogColor.clone().lerp(this.redFogColor, rl * 0.85);
      this.scene.background.copy(fc);
      this.scene.fog.color.copy(fc);
      this.chasmFireLight.intensity = 28 + rl * 210 * flicker;
    }

    bm.group.visible = B.visible;
    if (B.visible) {
      bm.group.position.set(B.x, B.y, B.z);
      bm.group.rotation.y = B.yaw;
      const walkPhase = B.stride * 1.85; // slow, earth-shaking heavy stride
      bm.legs[0].rotation.x = Math.sin(walkPhase) * 0.42;
      bm.legs[1].rotation.x = -Math.sin(walkPhase) * 0.42;
      bm.body.position.y = Math.abs(Math.sin(walkPhase)) * 0.48;
      bm.body.rotation.z = Math.sin(walkPhase) * 0.04;
      // Jaw opens wide in a terrifying roar on footsteps & emergence!
      bm.jaw.rotation.x = 0.22 + this.roarPulse * 0.48 + Math.sin(t * 5) * 0.08;
      bm.wings[0].rotation.y = -0.2 + Math.sin(t * 1.9) * 0.18;
      bm.wings[1].rotation.y = 0.2 - Math.sin(t * 1.9) * 0.18;
      bm.rightArm.rotation.x = -0.25 + Math.sin(walkPhase) * 0.3;
      bm.leftArm.rotation.x = -0.2 - Math.sin(walkPhase) * 0.25;
      bm.fireLight.intensity = (240 + this.roarPulse * 95) * flicker;
      bm.hideMat.emissiveIntensity = 0.24 + Math.sin(t * 5) * 0.08 + this.roarPulse * 0.14;

      // Living flame crown & billowing dark smoke
      for (const f of bm.flames) {
        const wave = Math.sin(t * 11 + f.ph);
        f.sp.position.y = f.by + wave * 0.42;
        f.sp.scale.set(f.sc * (0.9 + wave * 0.15), f.sc * (1.25 + Math.cos(t * 9 + f.ph) * 0.3), 1);
      }
      for (const sm of bm.smokes) {
        sm.sm.position.y = sm.by + Math.sin(t * 1.4 + sm.ph) * 0.8;
        sm.sm.position.x = sm.bx + Math.cos(t * 1.1 + sm.ph) * 0.6;
      }
      for (const [i, seg] of bm.whipSegs.entries()) {
        seg.position.x = Math.sin(t * 10 - i * 0.5) * (0.16 + i * 0.18);
      }
    }

    // Cavern dust motes shift into rising fiery embers when Balrog approaches!
    if (rl > 0.1) {
      this.emberMat.color.set('#ff5e14');
      this.emberMat.opacity = Math.min(0.85, 0.35 + rl * 0.55);
      this.emberMat.size = 0.18;
    }
    const arr = this.emberGeo.attributes.position.array;
    const cx = B.visible ? B.x : this.pos.x;
    const cz = B.visible ? B.z : this.pos.y;
    for (let i = 0; i < this.emberData.length; i++) {
      const e = this.emberData[i];
      e.y = (e.y + e.vy * (rl > 0.1 ? 2.2 : 0.6) * dt) % 24;
      arr[i * 3] = cx + e.ox + Math.sin(t * 1.3 + e.ph) * 0.7;
      arr[i * 3 + 1] = HALL_Y + e.y;
      arr[i * 3 + 2] = cz + e.oz + Math.cos(t * 1.1 + e.ph) * 0.7;
    }
    this.emberGeo.attributes.position.needsUpdate = true;
  }

  resize() {
    const c = this.renderer.domElement;
    const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
    if (!w || !h || (this.sizedW === w && this.sizedH === h)) return;
    this.sizedW = w; this.sizedH = h;
    const [bw, bh] = bufferSize(w, h, this.scale);
    this.renderer.setSize(bw, bh, false);
    this.camera.aspect = w / h;
    const minH = (76 * Math.PI) / 180;
    this.camera.fov = Math.min(104, Math.max(74, (2 * Math.atan(Math.tan(minH / 2) / this.camera.aspect) * 180) / Math.PI));
    this.camera.updateProjectionMatrix();
    if (this.hands) resizeMineHands(this.hands, w / h);
  }

  loop(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (now - (this.sizeAt || 0) > 400) { this.sizeAt = now; this.resize(); }

    const ph = this.state.phase;
    if (ph !== 'escaped' && ph !== 'fell' && ph !== 'crushed') {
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
        this.shake = Math.max(this.shake, Math.max(0.45, Math.min(1.85, 2.0 - dist / 35)));
        this.roarPulse = Math.max(this.roarPulse, 0.55);
      } else if (type === 'balrog-reveal' || type === 'balrog-roar' || type === 'balrog-light') {
        if (!this.reduce) this.shake = Math.max(this.shake, 1.8);
        this.roarPulse = 1.0;
      } else if (type === 'rock-crash') {
        const dist = ev?.dist ?? 18;
        if (!this.reduce) this.shake = Math.max(this.shake, Math.max(0.2, Math.min(1.4, 1.5 - dist / 24)));
      } else if (type === 'rock-crushed') {
        if (!this.reduce) this.shake = 2.6;
      } else if (type === 'goblin-swipe') {
        if (!this.reduce) this.shake = Math.max(this.shake, 0.8);
      }
      this.onEvent?.(type, ev, this.state);
    }

    if (this.state.phase === 'fell') {
      this.fallVy += 18 * dt;
      this.fallY -= this.fallVy * dt;
      this.pitch = Math.max(-1.2, this.pitch - dt * 1.4);
    }

    const fy = deepFloorY(this.pos.x, this.pos.y) + this.fallY;
    const bob = this.reduce || !moved ? 0 : Math.sin(this.bob) * 0.055;
    this.shake = Math.max(0, this.shake - dt * 2.2);
    const sx = this.shake && !this.reduce ? (Math.random() - 0.5) * 0.18 * this.shake : 0;
    const sy = this.shake && !this.reduce ? (Math.random() - 0.5) * 0.16 * this.shake : 0;

    this.camera.position.set(this.pos.x + sx, fy + EYE + bob + sy, this.pos.y);
    const lookingBackAtBalrog = this.state.balrog.visible && this.pos.x >= DEEP.bridge.revealX - 2 && Math.sin(this.yaw) > 0.35;
    const targetPitch = this.state.phase === 'fell'
      ? this.pitch
      : (lookingBackAtBalrog ? 0.17 : (this.pos.y < -55 && this.pos.x < 18 ? 0.14 : 0.02));
    if (this.state.phase !== 'fell') this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 3);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.lamp.position.set(this.pos.x, fy + EYE + 0.1, this.pos.y);
    this.upBounce.position.set(this.pos.x, fy + EYE + 3.2, this.pos.y);
    const targetBlend = hallRevealBlend(this.pos.x, this.pos.y);
    this.hallLightBlend += (targetBlend - this.hallLightBlend) * Math.min(1, dt * 3.8);
    const hb = this.hallLightBlend;
    if (this.ambient) this.ambient.intensity = 0.24 + hb * 0.44;
    if (this.hemi) this.hemi.intensity = 0.18 + hb * 0.36;
    if (this.pickStone) {
      const t = now / 1000;
      const breathe = this.reduce ? 1 : 1 + Math.sin(t * 2.1) * 0.07 + Math.sin(t * 5.3) * 0.03;
      const rl = this.state.balrog.redLight || 0;
      const dim = 1 - rl * 0.35;
      this.lamp.intensity = (22 + hb * 133) * breathe * dim;
      this.lamp.distance = 19 + hb * 49;
      this.lamp.decay = 1.65 - hb * 0.55;
      this.upBounce.intensity = (5 + hb * 59) * breathe * dim;
      this.upBounce.distance = 12 + hb * 40;
      this.pickStone.halo.material.opacity = (0.34 + hb * 0.3 + (breathe - 1) * 1.4) * (1 - rl * 0.2);
      this.pickStone.halo.scale.setScalar((0.14 + hb * 0.07) * breathe);
    }

    this.syncBug(now);
    this.syncGoblins(now);
    this.syncRocks(now, dt);
    this.syncBalrog(now, dt);
    this.syncMythril(now);
    this.syncLembas(now);

    const hideHands = this.state.phase === 'escaped' || this.state.phase === 'fell' || this.state.phase === 'crushed';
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
