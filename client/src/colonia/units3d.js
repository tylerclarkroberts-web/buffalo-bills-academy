// Sculpted Three.js 3D bug figurines for Colonia (20 colonies x 11 roles + Barn Behemoth + rafts/warships).
// Uses CC BY 4.0 (Polyfork) and CC0 1.0 (Kenney) baked low-poly meshes paired with each Barn species palette & role gear.
// Pure Node-and-browser safe (zero async network fetches); unitThumbUrl uses a single cached 96x96 offscreen renderer.

import * as THREE from 'three';
import { TRIBES } from '../../../server/colonia/rules.js';
import { BY_ID } from '../../../server/engine/creatures.js';
import { shiftPal } from '../barn/varietyArt.js';
import { COLORS, MAT_SOLID, paint, stampMesh, bakedBox, bakedColors } from './meshes3d.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL6 = new THREE.CylinderGeometry(1, 1, 1, 6);
const CYL8 = new THREE.CylinderGeometry(1, 1, 1, 8);
const CONE4 = new THREE.ConeGeometry(1, 1, 4);
const ICO0 = new THREE.IcosahedronGeometry(1, 0);

function xf(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const g = geo.clone();
  if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  if (x || y || z) g.translate(x, y, z);
  return g;
}

const addBox = (p, w, h, d, x, y, z, c, rx = 0, ry = 0, rz = 0) => p.push([xf(BOX, x, y, z, rx, ry, rz, w, h, d), c]);
const addCone = (p, r, h, x, y, z, c, rx = 0, ry = 0, rz = 0) => p.push([xf(CONE4, x, y, z, rx, ry, rz, r, h, r), c]);
const addCyl = (p, r, h, x, y, z, c, sides = 8, rx = 0, ry = 0, rz = 0) => p.push([xf(sides === 6 ? CYL6 : CYL8, x, y, z, rx, ry, rz, r, h, r), c]);
const addOrb = (p, rxS, ryS, rzS, x, y, z, c, rx = 0, ry = 0, rz = 0) => p.push([xf(ICO0, x, y, z, rx, ry, rz, rxS, ryS, rzS), c]);

const tmpA = new THREE.Color();
const tmpB = new THREE.Color();
function mixHex(a, b, t = 0.25) {
  tmpA.set(a);
  tmpB.set(b);
  return tmpA.lerp(tmpB, t).getHex();
}

export const TRIBE_LOOK = {
  ants:        { shell: 0xc2410c, dark: 0x7c2d12, light: 0xfb923c, crest: 'horn' },
  ironclads:   { shell: 0x475569, dark: 0x1e293b, light: 0x94a3b8, crest: 'plate' },
  sticks:      { shell: 0x6b4423, dark: 0x3f6212, light: 0x84cc16, crest: 'leaf' },
  bombardiers: { shell: 0x334155, dark: 0x0f172a, light: 0xfacc15, crest: 'goggle' },
  weevils:     { shell: 0x2563eb, dark: 0x1e3a8a, light: 0x93c5fd, crest: 'snout' },
  cleanup:     { shell: 0x7a4a2b, dark: 0x451a03, light: 0xa3e635, crest: 'plate' },
  picasso:     { shell: 0xd6457f, dark: 0x831843, light: 0xfde047, crest: 'beret' },
  globeheads:  { shell: 0x7c3aed, dark: 0x4c1d95, light: 0xd8b4fe, crest: 'globes' },
  diving:      { shell: 0x0e7490, dark: 0x164e63, light: 0x67e8f9, crest: 'fin' },
  caddis:      { shell: 0x78716c, dark: 0x44403c, light: 0xd6d3d1, crest: 'plate' },
  lacewings:   { shell: 0x65a30d, dark: 0x365314, light: 0xd9f99d, crest: 'wing' },
  lanterns:    { shell: 0xea580c, dark: 0x7c2d12, light: 0xfef08a, crest: 'lantern' },
  cicadas:     { shell: 0x4f5d2f, dark: 0x2a3318, light: 0xbef264, crest: 'antenna' },
  bertholdia:  { shell: 0x9f1239, dark: 0x4c0519, light: 0xfda4af, crest: 'wing' },
  longhorns:   { shell: 0x334155, dark: 0x0f172a, light: 0xf59e0b, crest: 'horn' },
  steeze:      { shell: 0x1b1b22, dark: 0x1c1612, light: 0xf8fafc, crest: 'void' },
  skaters:     { shell: 0x0891b2, dark: 0x155e75, light: 0xa5f3fc, crest: 'fin' },
  lice:        { shell: 0xd6c79c, dark: 0x786c4d, light: 0xfef9c3, crest: 'antenna' },
  clearing:    { shell: 0x6e5a3a, dark: 0x3f301b, light: 0xd97706, crest: 'horn' },
  grotto:      { shell: 0x1e3a8a, dark: 0x172554, light: 0x38bdf8, crest: 'lantern' },
};

/** Resolve which Barn species (`server/engine/bugs.js`) this unit represents. */
export function speciesOfUnit(tribe = 'ants', type = 'grunt', hero = null) {
  if (type === 'giant') {
    if (hero?.sp && BY_ID[hero.sp]) return hero.sp;
    return TRIBES[tribe]?.cast?.giant || 'megachile';
  }
  return TRIBES[tribe]?.cast?.[type] || TRIBES.ants.cast[type] || 'solenopsis';
}

const SPECIES_MODEL = {
  // Specific iconic species overrides
  ampulex: 'bug_queen',
  megachile: 'bug_bee',
  dasymutilla: 'bug_ant',
  meganeura: 'bug_queen',
  brevisana: 'bug_queen',
  trachelophorus: 'bug_ladybird',
  eupholus: 'bug_ladybird',
  pachyrhynchus: 'bug_ladybird',
  gyrinus: 'bug_ladybird',
  chrysochroa: 'bug_firefly',
  melanophila: 'bug_firefly',
  dytiscus: 'bug_firefly',
  sagra: 'bug_firefly',
  photuris: 'bug_firefly',
  nympha: 'bug_larva',
  titanomyrma: 'bug_queen',
};

const KIND_MODEL = {
  ant: 'bug_ant',
  chafer: 'bug_stag',
  dung: 'bug_stag',
  stag: 'bug_stag',
  longhorn: 'bug_stag',
  tiger: 'bug_stag',
  shield: 'bug_ladybird',
  weevil: 'bug_ladybird',
  darkling: 'bug_firefly',
  ground: 'bug_firefly',
  jewel: 'bug_firefly',
  frogleg: 'bug_firefly',
  roach: 'bug_woodlouse',
  louse: 'bug_woodlouse',
  waterbug: 'bug_woodlouse',
  'tree-lobster': 'bug_woodlouse',
  mantis: 'bug_mantis',
  stick: 'bug_mantis',
  assassin: 'bug_mantis',
  cricket: 'bug_hopper',
  leafhopper: 'bug_hopper',
  treehopper: 'bug_hopper',
  lanternfly: 'bug_hopper',
  skater: 'bug_skater',
  larva: 'bug_larva',
  antlion: 'bug_larva',
  moth: 'bug_moth',
  lacewing: 'bug_lacewing',
  cicada: 'bug_queen',
  dragonfly: 'bug_queen',
  caddis: 'bug_snail',
  photo: 'char_steeze',
  millipede: 'bug_woodlouse',
  trilobite: 'bug_woodlouse',
  flea: 'bug_hopper',
  eurypterid: 'bug_stag',
  scorpion: 'bug_mantis',
  'queen-ant': 'bug_queen',
  lobopod: 'bug_larva',
  'tailed-spider': 'bug_ant',
  radiodont: 'bug_stag',
};

function modelForSpecies(spId, spLook) {
  if (SPECIES_MODEL[spId]) return SPECIES_MODEL[spId];
  return KIND_MODEL[spLook?.kind] || 'bug_ant';
}

function makeBugTintMapper(meshId, look, eyeCol) {
  const cols = bakedColors(meshId);
  const c = new THREE.Color();
  const lums = cols.map(([h]) => {
    c.set(h);
    return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
  });
  const sorted = [...lums].sort((a, b) => a - b);
  const lo = sorted[0] ?? 0;
  const hi = sorted[sorted.length - 1] ?? 1;
  const span = Math.max(0.04, hi - lo);
  const minThreshold = lo + span * 0.08;

  return (origHex, sliceIdx) => {
    const lum = lums[sliceIdx] ?? 0.3;
    const t = Math.max(0, Math.min(1, (lum - lo) / span));
    // Preserve smallest darkest eye/claw details as eyeCol, unless entire species is obsidian
    if (lum <= minThreshold && lo < 0.03 && sliceIdx === lums.indexOf(lo)) {
      return eyeCol;
    }
    if (t < 0.25) return mixHex(look.dark, look.shell, t / 0.25);
    if (t < 0.65) return mixHex(look.shell, look.light, (t - 0.25) / 0.4);
    return mixHex(look.light, look.accent || look.light, (t - 0.65) / 0.35);
  };
}

function measureSliceBounds(parts, fromIdx) {
  const v = new THREE.Vector3();
  const box = new THREE.Box3();
  for (let i = fromIdx; i < parts.length; i++) {
    const pos = parts[i][0]?.getAttribute('position');
    if (!pos) continue;
    for (let j = 0; j < pos.count; j++) {
      v.fromBufferAttribute(pos, j);
      box.expandByPoint(v);
    }
  }
  if (box.isEmpty()) return { minX: -0.1, maxX: 0.1, minY: 0, maxY: 0.2, minZ: -0.1, maxZ: 0.1 };
  return {
    minX: box.min.x, maxX: box.max.x,
    minY: box.min.y, maxY: box.max.y,
    minZ: box.min.z, maxZ: box.max.z,
  };
}

let glowTex = null;
function getGlowTexture() {
  if (glowTex || typeof document === 'undefined') return glowTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.45, 'rgba(230,248,255,0.45)');
    grad.addColorStop(1, 'rgba(230,248,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

/** Stamp the sculpted species mesh centered inside the unit plinth footprint and return its measured 3D bounds. */
function buildSpeciesBody(p, { spId, spLook, look, teamHex, baseY, s, eyeCol, altColor = false }) {
  const modelId = modelForSpecies(spId, spLook);
  const [bx, by, bz] = bakedBox(modelId);
  const horiz = Math.max(0.42, bx, bz);
  const maxSpanX = 0.34 * s;
  const maxSpanY = 0.34 * s;
  let scale = Math.min(maxSpanX / horiz, maxSpanY / Math.max(0.42, by));
  if (modelId === 'char_steeze') scale = 0.31 * s;

  const yStretch = by < 0.43 ? 1.28 : 1.0;
  const xStretch = bx < 0.35 ? 1.25 : 1.0;
  const startIdx = p.length;

  if (modelId === 'char_steeze') {
    // Stylized STEEZE figurine from Kenney character-male-a: catalogue white golf polo, dark slacks & hair
    stampMesh(p, modelId, {
      x: 0,
      y: baseY,
      z: 0,
      scale,
      sx: xStretch,
      sy: 1.08,
      mapColor: (hex, i) => {
        if (i <= 1) return 0xf8fafc;
        if (i === 2) return 0xd1d5db;
        if (i === 5) return look.shell;
        if (i === 6) return 0xfacc15;
        if (i === 7 || i === 8) return altColor ? look.light : 0xffffff;
        if (i === 9) return look.dark;
        return hex;
      },
    });
  } else {
    stampMesh(p, modelId, {
      x: 0,
      y: baseY,
      z: 0,
      scale,
      sx: xStretch,
      sy: yStretch,
      mapColor: makeBugTintMapper(modelId, look, eyeCol),
    });
  }

  const box = measureSliceBounds(p, startIdx);
  const cx = (box.minX + box.maxX) / 2;
  const cz = (box.minZ + box.maxZ) / 2;

  // Compact species-distinctive anatomical landmarks kept tightly inside footprint
  if (spLook?.globes) {
    for (const [gx, gz] of [[-0.065, 0.055], [0.065, 0.055], [-0.045, -0.015], [0.045, -0.015]]) {
      addOrb(p, 0.024 * s, 0.024 * s, 0.024 * s, cx + gx * s, box.maxY + 0.026 * s, cz + gz * s, look.accent || 0xeae0c0);
    }
  } else if (spLook?.horn === 'tall' || spLook?.horn === 'clypeal') {
    addCone(p, 0.02 * s, 0.075 * s, cx, box.maxY + 0.02 * s, box.maxZ * 0.65, look.accent || 0xfde047, -0.45);
  } else if (spLook?.threads) {
    // Glowworm Grotto (Arachnocampa): compact bioluminescent cyan organ integrated into tail tip (no protruding orb!)
    addOrb(p, 0.038 * s, 0.032 * s, 0.04 * s, cx, baseY + (box.maxY - baseY) * 0.55, box.minZ + 0.022 * s, 0x5af0d8);
  } else if (spLook?.lamp) {
    // Firefly abdomen lantern glow
    addOrb(p, 0.036 * s, 0.028 * s, 0.036 * s, cx, baseY + (box.maxY - baseY) * 0.45, box.minZ + 0.02 * s, 0xd8f060);
  } else if (spLook?.thorn) {
    addCone(p, 0.022 * s, 0.075 * s, cx, box.maxY + 0.025 * s, cz - 0.01 * s, look.accent || 0xc83a2a, -0.35);
  }

  const out = measureSliceBounds(p, startIdx);
  // Measure front-center head surface height so giant hats sit cleanly on the head even on winged bugs
  let headTopY = -Infinity;
  const v = new THREE.Vector3();
  for (let i = startIdx; i < p.length; i++) {
    const pos = p[i][0]?.getAttribute('position');
    if (!pos) continue;
    for (let j = 0; j < pos.count; j++) {
      v.fromBufferAttribute(pos, j);
      if (Math.abs(v.x) <= 0.068 * s && v.z >= out.maxZ * 0.2) {
        if (v.y > headTopY) headTopY = v.y;
      }
    }
  }
  out.headTopY = headTopY > baseY + 0.05 ? headTopY : (baseY + (out.maxY - baseY) * 0.78);
  return out;
}

/** Attach calibrated sculpted Polyfork/Kenney role gear directly onto body bounds without protrusion or floating gaps. */
function addRoleKit(p, { type, spId, tribe, box, look, teamHex, baseY, s, hero, shiny }) {
  const limR = 0.182 * s;
  const clampZ = (z) => Math.max(-limR + 0.03 * s, Math.min(limR - 0.03 * s, z));
  const clampX = (x) => Math.max(-limR + 0.03 * s, Math.min(limR - 0.03 * s, x));
  const flankR = clampX(Math.max(0.095 * s, Math.min(0.155 * s, box.maxX)));
  const flankL = clampX(Math.min(-0.095 * s, Math.max(-0.155 * s, box.minX)));
  const midY = baseY + Math.max(0.05 * s, (box.maxY - baseY) * 0.52);
  const topY = Math.max(baseY + 0.1 * s, box.maxY - 0.02 * s);
  const frontZ = clampZ(Math.max(0.075 * s, box.maxZ * 0.65));

  // Crisp player-colored shoulder/harness collar on every unit so ownership reads instantly
  addCyl(p, 0.034 * s, 0.024 * s, flankL * 0.72, midY + 0.01 * s, 0.015 * s, teamHex, 6);
  addCyl(p, 0.034 * s, 0.024 * s, flankR * 0.72, midY + 0.01 * s, 0.015 * s, teamHex, 6);

  if (type === 'grunt') {
    if (spId === 'steeze') {
      stampMesh(p, 'golf_club', {
        x: flankR * 0.92,
        y: baseY + 0.015 * s,
        z: 0.02 * s,
        rx: 0.2,
        rz: -0.08,
        scale: 0.27 * s,
        mapColor: (hex, i) => (i === 0 ? teamHex : hex),
      });
    } else {
      stampMesh(p, 'gear_sword', {
        x: flankR * 0.95,
        y: baseY + 0.02 * s,
        z: 0.03 * s,
        rx: 0.32,
        rz: -0.06,
        scale: 0.27 * s,
      });
    }
  } else if (type === 'shield') {
    stampMesh(p, 'gear_shield', {
      x: flankR * 0.78,
      y: baseY + 0.01 * s,
      z: clampZ(frontZ * 0.85),
      ry: -0.38,
      scale: 0.22 * s,
      mapColor: (hex, i, n) => (i < Math.max(1, Math.floor(n / 2)) ? teamHex : hex),
    });
  } else if (type === 'spitter') {
    // Compact dorsal twin acid canisters + glowing venom drop (zero protruding rear ball!)
    for (const sx of [-1, 1]) {
      const ax = clampX(sx * 0.072 * s);
      addCyl(p, 0.026 * s, 0.08 * s, ax, topY + 0.015 * s, -0.02 * s, 0x334155, 6, 0.22);
      addOrb(p, 0.028 * s, 0.03 * s, 0.028 * s, ax, topY + 0.058 * s, -0.01 * s, 0x84cc16);
    }
    addOrb(p, 0.024 * s, 0.022 * s, 0.024 * s, 0, midY - 0.01 * s, clampZ(box.maxZ), 0xa3e635);
  } else if (type === 'hopper') {
    stampMesh(p, 'gear_spear', {
      x: flankR * 0.95,
      y: midY + 0.04 * s,
      z: 0.01 * s,
      rx: -0.22,
      scale: 0.26 * s,
    });
    addBox(p, 0.016 * s, 0.05 * s, 0.09 * s, flankR * 0.95, midY + 0.05 * s, 0.04 * s, teamHex, -0.22);
  } else if (type === 'stinger') {
    stampMesh(p, 'gear_spear', {
      x: flankR * 0.88,
      y: midY + 0.02 * s,
      z: 0.025 * s,
      rx: -0.1,
      scale: 0.26 * s,
    });
    addCone(p, 0.025 * s, 0.08 * s, 0, topY + 0.04 * s, clampZ(box.minZ + 0.04 * s), teamHex, 0.6);
  } else if (type === 'borer') {
    stampMesh(p, 'gear_pickaxe', {
      x: flankR * 0.88,
      y: midY + 0.01 * s,
      z: 0.02 * s,
      rx: 0.25,
      scale: 0.18 * s,
    });
    stampMesh(p, 'gear_lantern', {
      x: flankL * 0.9,
      y: midY,
      z: 0.03 * s,
      scale: 0.125 * s,
    });
  } else if (type === 'nurse') {
    for (const sx of [-1, 1]) {
      const mx = clampX(sx * (Math.min(0.14, Math.abs(box.maxX)) + 0.014 * s));
      addBox(p, 0.042 * s, 0.068 * s, 0.08 * s, mx, midY, -0.02 * s, 0xf8fafc);
      addBox(p, 0.046 * s, 0.016 * s, 0.048 * s, mx, midY + 0.005 * s, -0.02 * s, 0xef4444);
      addBox(p, 0.046 * s, 0.048 * s, 0.016 * s, mx, midY + 0.005 * s, -0.02 * s, 0xef4444);
    }
    if (tribe === 'steeze') {
      // Nurse Hikari's crooked cap perched jauntily off-center
      const capY = Math.min(0.56 * s, box.headTopY + 0.024 * s);
      const capZ = clampZ(box.maxZ * 0.45);
      addBox(p, 0.13 * s, 0.042 * s, 0.078 * s, 0.026 * s, capY, capZ, 0xf8fafc, 0, 0, -0.26);
      addBox(p, 0.044 * s, 0.014 * s, 0.016 * s, 0.026 * s, capY + 0.004 * s, capZ + 0.036 * s, 0xef4444, 0, 0, -0.26);
      addBox(p, 0.014 * s, 0.034 * s, 0.016 * s, 0.026 * s, capY + 0.004 * s, capZ + 0.036 * s, 0xef4444, 0, 0, -0.26);
    }
    stampMesh(p, 'gear_staff', {
      x: flankR * 0.92,
      y: baseY + 0.01 * s,
      z: 0.03 * s,
      scale: 0.32 * s,
    });
  } else if (type === 'mystic') {
    stampMesh(p, 'gear_staff', {
      x: flankR * 0.9,
      y: baseY + 0.01 * s,
      z: 0.02 * s,
      scale: 0.33 * s,
      mapColor: (hex, i) => (i === 0 ? 0xa855f7 : hex),
    });
    addOrb(p, 0.04 * s, 0.04 * s, 0.04 * s, flankR * 0.9, Math.min(0.58, topY + 0.12 * s), 0.02 * s, 0xc084fc);
    for (const sx of [-1, 1]) {
      addBox(p, 0.04 * s, 0.055 * s, 0.07 * s, clampX(sx * 0.12 * s), midY + 0.03 * s, -0.02 * s, 0x38bdf8);
    }
    addOrb(p, 0.032 * s, 0.032 * s, 0.032 * s, 0, Math.min(0.58, box.headTopY + 0.03 * s), clampZ(box.maxZ * 0.35), 0xa855f7);
  } else if (type === 'bomber') {
    stampMesh(p, 'gear_mortar', {
      x: 0,
      y: topY - 0.025 * s,
      z: clampZ(-0.02 * s),
      rx: 0.25,
      scale: 0.18 * s,
      mapColor: (hex, i) => (i === 1 ? teamHex : hex),
    });
  } else if (type === 'reaper') {
    stampMesh(p, 'gear_halberd', {
      x: flankR * 0.92,
      y: baseY + 0.01 * s,
      z: 0.02 * s,
      rx: 0.2,
      scale: 0.34 * s,
      mapColor: (hex, i) => (i === 0 ? teamHex : hex),
    });
    addCone(p, 0.032 * s, 0.1 * s, 0, topY + 0.04 * s, clampZ(box.minZ + 0.04 * s), 0xff2a55, -0.35);
  } else if (type === 'scout') {
    stampMesh(p, 'gear_banner', {
      x: clampX(-0.065 * s),
      y: baseY + 0.015 * s,
      z: clampZ(-0.035 * s),
      scale: 0.34 * s,
      mapColor: (hex) => {
        const r = (hex >> 16) & 255;
        const g = (hex >> 8) & 255;
        const b = hex & 255;
        if (r > g + 35 && r > b + 35) return teamHex;
        return hex;
      },
    });
    stampMesh(p, 'gear_lantern', {
      x: flankR * 0.9,
      y: baseY + 0.04 * s,
      z: clampZ(frontZ * 0.65),
      scale: 0.14 * s,
      mapColor: (hex, i) => (i === 2 ? 0xfef08a : hex),
    });
  } else if (type === 'cloak') {
    // Dark stealth cowl + cape cloak + twin curved chitin daggers
    addCone(p, 0.095 * s, 0.15 * s, 0, Math.min(0.56, box.headTopY + 0.045 * s), clampZ(box.maxZ * 0.25), 0x1e293b);
    addBox(p, 0.14 * s, 0.13 * s, 0.065 * s, 0, midY + 0.02 * s, clampZ(box.minZ + 0.02 * s), 0x0f172a, 0.28);
    addBox(p, 0.12 * s, 0.028 * s, 0.04 * s, 0, midY + 0.075 * s, clampZ(box.minZ + 0.03 * s), teamHex, 0.28);
    stampMesh(p, 'gear_sword', { x: flankR * 0.85, y: baseY + 0.02 * s, z: clampZ(0.04 * s), rx: 0.5, scale: 0.19 * s });
    stampMesh(p, 'gear_sword', { x: flankL * 0.85, y: baseY + 0.02 * s, z: clampZ(0.04 * s), rx: 0.5, ry: Math.PI, scale: 0.19 * s });
  } else if (type === 'giant') {
    stampMesh(p, 'gear_halberd', {
      x: flankR * 0.85,
      y: baseY + 0.01 * s,
      z: 0.02 * s,
      rx: 0.22,
      scale: 0.4,
    });
    stampMesh(p, 'gear_banner', {
      x: clampX(-0.095),
      y: baseY + 0.015 * s,
      z: -0.04,
      scale: 0.38,
      mapColor: (hex) => {
        const r = (hex >> 16) & 255;
        const g = (hex >> 8) & 255;
        const b = hex & 255;
        if (r > g + 35 && r > b + 35) return teamHex;
        return look.accent || (shiny ? 0x67e8f9 : hex);
      },
    });
    const hat = hero?.bughat ?? hero?.style?.bughat;
    if (hat) {
      const hatName = String(hat);
      const hy = box.headTopY + 0.004;
      const hz = clampZ(box.maxZ * 0.55);
      if (hatName.includes('crown')) {
        addCyl(p, 0.068, 0.045, 0, hy + 0.02, hz, 0xfacc15, 6);
      } else if (hatName.includes('cowboy')) {
        addCyl(p, 0.105, 0.018, 0, hy + 0.01, hz, 0x78350f, 8);
        addBox(p, 0.095, 0.055, 0.095, 0, hy + 0.04, hz, 0x92400e);
      } else if (hatName.includes('party')) {
        addCone(p, 0.065, 0.13, 0, hy + 0.06, hz, 0xf43f5e);
      } else if (hatName.includes('hard')) {
        addBox(p, 0.12, 0.032, 0.12, 0, hy + 0.02, hz, 0xfbbf24);
      } else {
        addCyl(p, 0.095, 0.018, 0, hy + 0.01, hz, 0x1e293b, 8);
        addCyl(p, 0.055, 0.075, 0, hy + 0.05, hz, 0x1e293b, 8);
      }
    }
  }
}

const UNIT_GEO_CACHE = new Map();

function buildUnitGeometry({ type, tribe, teamHex, altColor = false, vet, raft, rammer, warship, hero }) {
  const spId = speciesOfUnit(tribe, type, hero);
  const spLook = BY_ID[spId]?.look;
  const baseLook = TRIBE_LOOK[tribe] || TRIBE_LOOK.ants;
  const rawPal = spLook?.pal || null;
  const variety = type === 'giant' ? (hero?.variety ?? hero?.style?.variety ?? null) : null;
  const heroPal = type === 'giant' && hero?.pal ? (variety ? shiftPal(hero.pal, variety) : hero.pal) : (rawPal && variety ? shiftPal(rawPal, variety) : rawPal);
  const shiny = type === 'giant' && !!(hero?.shiny ?? hero?.style?.shiny);

  const look = heroPal
    ? {
        dark: type === 'giant' ? (heroPal[1] || baseLook.dark) : mixHex(heroPal[1] || baseLook.dark, baseLook.dark, 0.2),
        shell: type === 'giant' ? (heroPal[2] || baseLook.shell) : mixHex(heroPal[2] || baseLook.shell, baseLook.shell, 0.2),
        light: type === 'giant' ? (heroPal[3] || baseLook.light) : mixHex(heroPal[3] || baseLook.light, baseLook.light, 0.2),
        accent: heroPal[4] || heroPal[3] || baseLook.light || 0xfde047,
        crest: baseLook.crest,
      }
    : { ...baseLook, accent: baseLook.light };

  if (altColor && !(type === 'giant' && hero?.pal)) {
    const teamNum = new THREE.Color(teamHex).getHex();
    const darkTarget = mixHex(teamNum, 0x0f172a, 0.45);
    const lightTarget = mixHex(teamNum, 0xffffff, 0.35);
    look.dark = mixHex(look.dark, darkTarget, 0.75);
    look.shell = mixHex(look.shell, teamNum, 0.78);
    look.light = mixHex(look.light, lightTarget, 0.74);
    look.accent = mixHex(teamNum, 0xffffff, 0.48);
  }

  const parts = [];
  const baseS = type === 'giant' ? 1.28 : 1.0;
  const s = raft ? baseS * 0.8 : baseS;
  let baseY = 0.022;

  if (raft) {
    if (warship && type !== 'cloak') {
      stampMesh(pOrParts(parts), 'boat_warship', { x: 0, y: 0, z: 0, scale: 0.64 });
      stampMesh(parts, 'gear_cannon', { x: 0, y: 0.11, z: 0.17, scale: 0.16 });
      // Team heraldry bulwark & mast banner
      addBox(parts, 0.03, 0.065, 0.34, -0.22, 0.14, 0, teamHex);
      addBox(parts, 0.03, 0.065, 0.34, 0.22, 0.14, 0, teamHex);
      addCyl(parts, 0.018, 0.38, -0.15, 0.26, -0.06, 0x5c3a1d, 6);
      addBox(parts, 0.02, 0.17, 0.22, -0.15, 0.34, -0.06, teamHex);
    } else if (rammer && type !== 'cloak') {
      stampMesh(parts, 'boat_raft', { x: 0, y: 0, z: 0, scale: 0.6 });
      // Iron battering ram prow + team shields
      addCone(parts, 0.068, 0.14, 0, 0.075, 0.28, 0x94a3b8, 4, 0, Math.PI / 2);
      addBox(parts, 0.026, 0.055, 0.28, -0.2, 0.11, 0, teamHex);
      addBox(parts, 0.026, 0.055, 0.28, 0.2, 0.11, 0, teamHex);
      addCyl(parts, 0.016, 0.32, -0.14, 0.23, -0.06, 0x5c3a1d, 6);
      addBox(parts, 0.018, 0.14, 0.19, -0.14, 0.29, -0.06, teamHex);
    } else {
      stampMesh(parts, 'boat_raft', { x: 0, y: 0, z: 0, scale: 0.58 });
      addCyl(parts, 0.015, 0.3, -0.14, 0.22, -0.06, 0x5c3a1d, 6);
      addBox(parts, 0.018, 0.13, 0.18, -0.14, 0.28, -0.06, teamHex);
    }
    baseY = 0.095;
  } else {
    // Crisp dark-trimmed team plinth (radius <= 0.175 standard, <= 0.224 giant)
    addCyl(parts, 0.175 * baseS, 0.018, 0, 0.009, 0, 0x0f172a, 8);
    addCyl(parts, 0.152 * baseS, 0.024, 0, 0.012, 0, teamHex, 8);
    if (tribe === 'steeze') {
      // Signature lavender #b9a0e8 golf ball on a white tee
      addCyl(parts, 0.008 * baseS, 0.022 * baseS, -0.105 * baseS, 0.032 * baseS, 0.095 * baseS, 0xf8fafc, 6);
      addOrb(parts, 0.02 * baseS, 0.02 * baseS, 0.02 * baseS, -0.105 * baseS, 0.05 * baseS, 0.095 * baseS, 0xb9a0e8);
    }
  }

  const eyeCol = type === 'reaper' ? 0xff2a55 : 0x0f172a;
  const box = buildSpeciesBody(parts, { spId, spLook, look, teamHex, baseY, s, eyeCol, altColor });
  addRoleKit(parts, { type, spId, tribe, box, look, teamHex, baseY, s, hero, shiny });

  if (vet) {
    if (raft) {
      addBox(parts, 0.09, 0.032, 0.05, 0, 0.135, 0.24, 0xfacc15);
    } else {
      addCyl(parts, 0.184 * baseS, 0.014, 0, 0.007, 0, 0xfacc15, 8);
      addBox(parts, 0.08 * baseS, 0.026, 0.036 * baseS, 0, 0.014, 0.155 * baseS, 0xfacc15);
    }
  }

  const geo = paint(parts);
  geo.userData = { shared: true };
  return geo;
}

function pOrParts(parts) { return parts; }

export function buildUnitGroup({ type = 'grunt', tribe = 'ants', owner = 0, color = null, altColor = false, vet = false, raft = false, rammer = false, warship = false, hero = null, spent = false, solidMat = MAT_SOLID } = {}) {
  const group = new THREE.Group();
  group.name = `unit-${type}-${owner ?? 'self'}`;

  const teamHex = color || (owner == null ? (TRIBES[tribe]?.color || COLORS[0]) : COLORS[Math.abs(owner) % COLORS.length]);
  const heroKey = type === 'giant' && hero
    ? `${hero.sp || ''}:${Array.isArray(hero.pal) ? hero.pal.join(',') : ''}:${hero.shiny ?? hero.style?.shiny ? 1 : 0}:${hero.bughat ?? hero.style?.bughat ?? ''}:${hero.variety || hero.style?.variety ? JSON.stringify(hero.variety || hero.style?.variety) : ''}`
    : '';
  const cacheKey = `${type}|${tribe}|${teamHex}|${altColor ? 1 : 0}|${vet ? 1 : 0}|${raft ? 1 : 0}|${rammer ? 1 : 0}|${warship ? 1 : 0}|${heroKey}`;

  let geo = UNIT_GEO_CACHE.get(cacheKey);
  if (!geo) {
    geo = buildUnitGeometry({ type, tribe, teamHex, altColor, vet, raft, rammer, warship, hero });
    UNIT_GEO_CACHE.set(cacheKey, geo);
  }

  const mesh = new THREE.Mesh(geo, solidMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // 1:1 world scale so bounds match stand/mound clearance checks accurately
  mesh.scale.setScalar(1);
  group.add(mesh);

  const tex = getGlowTexture();
  if (tex) {
    const s = type === 'giant' ? 1.28 : 1.0;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }));
    sp.name = 'ready-glow';
    sp.position.set(0, (raft ? 0.12 : 0) + 0.3 * s, 0);
    sp.scale.set(0.62 * s, 0.62 * s, 1);
    sp.visible = !spent;
    group.add(sp);
  }

  mesh.rotation.y = Math.PI * 0.12;
  return group;
}

// Single shared 96x96 offscreen WebGLRenderer for unit portrait thumbnails; auto-releases WebGL context after idle
let thumbCtx = null;
let thumbIdle = 0;
const THUMB_CACHE = new Map();

function releaseThumbCtx() {
  if (!thumbCtx) return;
  try {
    thumbCtx.mat?.dispose();
    thumbCtx.renderer.dispose();
    thumbCtx.renderer.forceContextLoss?.();
  } catch { /* context already released */ }
  thumbCtx = null;
}

export function unitThumbUrl(type, tribe = 'ants', owner = 0, hero = null, color = null, altColor = false) {
  if (typeof document === 'undefined') return '';
  const teamHex = color || (owner == null ? (TRIBES[tribe]?.color || COLORS[0]) : COLORS[Math.abs(owner) % COLORS.length]);
  const hPal = Array.isArray(hero?.pal) ? hero.pal.join(',') : '';
  const hShiny = hero?.shiny ?? hero?.style?.shiny ? 1 : 0;
  const hHat = hero?.bughat ?? hero?.style?.bughat ?? '';
  const hVar = hero?.variety ?? hero?.style?.variety;
  const hVarKey = hVar ? `${hVar.hue || 0},${hVar.tone || 0},${hVar.morph || ''}` : '';
  const styleKey = type === 'giant' ? `${hero?.sp || ''}:${hPal}:${hShiny}:${hHat}:${hVarKey}` : '';
  const key = `${type}|${tribe}|${owner ?? 'self'}|${teamHex}|${altColor ? 1 : 0}|${styleKey}`;
  const hit = THUMB_CACHE.get(key);
  if (hit) return hit;

  if (!thumbCtx) {
    try {
      const canvas = document.createElement('canvas');
      const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(96, 96, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const scene = new THREE.Scene();
      const cam = new THREE.OrthographicCamera(-0.4, 0.4, 0.45, -0.35, 0.1, 20);
      cam.position.set(2.4, 1.9, 2.4);
      cam.lookAt(0, 0.18, 0);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x64748b, 1.55));
      const keyLight = new THREE.DirectionalLight(0xfff8e6, 1.65);
      keyLight.position.set(3, 5, 2.5);
      scene.add(keyLight);
      const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.85);
      rimLight.position.set(-2.5, 2.2, -2.5);
      scene.add(rimLight);
      thumbCtx = { canvas, renderer, scene, cam, mat: MAT_SOLID.clone() };
    } catch {
      return '';
    }
  }

  clearTimeout(thumbIdle);
  const group = buildUnitGroup({ type, tribe, owner, color: teamHex, altColor, hero, spent: true, solidMat: thumbCtx.mat });
  group.rotation.y = 0.25;
  thumbCtx.scene.add(group);
  thumbCtx.renderer.render(thumbCtx.scene, thumbCtx.cam);
  const url = thumbCtx.canvas.toDataURL('image/png');
  thumbCtx.scene.remove(group);
  group.traverse((o) => {
    if (o.isMesh && o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
    if (o.isSprite && o.material && !o.material.userData?.shared) o.material.dispose();
  });

  THUMB_CACHE.set(key, url);
  thumbIdle = setTimeout(releaseThumbCtx, 250);
  return url;
}

// Shared with Thorax Throwdown's fighters (client/src/throwdown/fighter3d.js): which baked model a species wears and its palette tint.
export { modelForSpecies, makeBugTintMapper };
