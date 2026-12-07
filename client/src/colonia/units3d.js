// Procedural Three.js low-poly 3D bug figurines for Colonia (11 units x 4 tribes + rafts + Barn Behemoth).
// buildUnitGroup is pure Node-safe; unitThumbUrl uses a single cached 96x96 offscreen WebGLRenderer in browsers.

import * as THREE from 'three';
import { TRIBES } from '../../../server/colonia/rules.js';
import { BY_ID } from '../../../server/engine/creatures.js';
import { shiftPal } from '../barn/varietyArt.js';
import { COLORS, MAT_SOLID, paint } from './meshes3d.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL4 = new THREE.CylinderGeometry(1, 1, 1, 4);
const CYL6 = new THREE.CylinderGeometry(1, 1, 1, 6);
const CONE4 = new THREE.ConeGeometry(1, 1, 4);
const CONE5 = new THREE.ConeGeometry(1, 1, 5);
const CONE6 = new THREE.ConeGeometry(1, 1, 6);
const ICO0 = new THREE.IcosahedronGeometry(1, 0);
const DOD0 = new THREE.DodecahedronGeometry(1, 0);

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
const addCone = (p, r, h, x, y, z, c, sides = 5, rx = 0, ry = 0, rz = 0) => p.push([xf(sides === 4 ? CONE4 : sides === 6 ? CONE6 : CONE5, x, y, z, rx, ry, rz, r, h, r), c]);
const addCyl = (p, r, h, x, y, z, c, sides = 6, rx = 0, ry = 0, rz = 0) => p.push([xf(sides === 4 ? CYL4 : CYL6, x, y, z, rx, ry, rz, r, h, r), c]);
const addOrb = (p, rxS, ryS, rzS, x, y, z, c, rx = 0, ry = 0, rz = 0) => p.push([xf(ICO0, x, y, z, rx, ry, rz, rxS, ryS, rzS), c]);

export const TRIBE_LOOK = {
  ants: { shell: 0xc2410c, dark: 0x7c2d12, light: 0xfb923c, crest: 'horn' },
  ironclads: { shell: 0x475569, dark: 0x1e293b, light: 0x94a3b8, crest: 'plate' },
  sticks: { shell: 0x6b4423, dark: 0x3f6212, light: 0x84cc16, crest: 'leaf' },
  bombardiers: { shell: 0x334155, dark: 0x0f172a, light: 0xfacc15, crest: 'goggle' },
  weevils: { shell: 0x2563eb, dark: 0x1e3a8a, light: 0x93c5fd, crest: 'snout' },
  cleanup: { shell: 0x7a4a2b, dark: 0x451a03, light: 0xa3e635, crest: 'plate' },
  picasso: { shell: 0xd6457f, dark: 0x831843, light: 0xfde047, crest: 'beret' },
  globeheads: { shell: 0x7c3aed, dark: 0x4c1d95, light: 0xd8b4fe, crest: 'globes' },
  diving: { shell: 0x0e7490, dark: 0x164e63, light: 0x67e8f9, crest: 'fin' },
  caddis: { shell: 0x78716c, dark: 0x44403c, light: 0xd6d3d1, crest: 'plate' },
  lacewings: { shell: 0x65a30d, dark: 0x365314, light: 0xd9f99d, crest: 'wing' },
  lanterns: { shell: 0xea580c, dark: 0x7c2d12, light: 0xfef08a, crest: 'lantern' },
  cicadas: { shell: 0x4f5d2f, dark: 0x2a3318, light: 0xbef264, crest: 'antenna' },
  bertholdia: { shell: 0x9f1239, dark: 0x4c0519, light: 0xfda4af, crest: 'wing' },
  longhorns: { shell: 0x334155, dark: 0x0f172a, light: 0xf59e0b, crest: 'horn' },
  steeze: { shell: 0x111827, dark: 0x030712, light: 0x64748b, crest: 'void' },
  skaters: { shell: 0x0891b2, dark: 0x155e75, light: 0xa5f3fc, crest: 'fin' },
  lice: { shell: 0xd6c79c, dark: 0x786c4d, light: 0xfef9c3, crest: 'antenna' },
  clearing: { shell: 0x6e5a3a, dark: 0x3f301b, light: 0xd97706, crest: 'horn' },
  grotto: { shell: 0x1e3a8a, dark: 0x172554, light: 0x38bdf8, crest: 'lantern' },
};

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

function addLegs(parts, y, col, span = 0.2, len = 0.12) {
  for (const z of [-0.1, 0, 0.1]) {
    for (const sx of [-1, 1]) {
      addBox(parts, len, 0.032, 0.032, sx * span, y, z, col, 0, 0, sx * -0.45);
    }
  }
}

function addHead(parts, x, y, z, r, look, teamHex, eyeCol = 0x111827) {
  // Toy-proportion chunky head + bright eyes + tribe headgear
  addOrb(parts, r, r * 0.9, r * 0.95, x, y, z, look.shell);
  addBox(parts, r * 0.3, r * 0.3, r * 0.25, x - r * 0.42, y + r * 0.15, z + r * 0.72, eyeCol);
  addBox(parts, r * 0.3, r * 0.3, r * 0.25, x + r * 0.42, y + r * 0.15, z + r * 0.72, eyeCol);
  if (look.crest === 'horn') {
    addCone(parts, r * 0.22, r * 0.85, x - r * 0.4, y + r * 0.85, z + r * 0.1, teamHex, 4, 0.3, 0, 0.25);
    addCone(parts, r * 0.22, r * 0.85, x + r * 0.4, y + r * 0.85, z + r * 0.1, teamHex, 4, 0.3, 0, -0.25);
  } else if (look.crest === 'plate') {
    addBox(parts, r * 1.4, r * 0.38, r * 1.3, x, y + r * 0.72, z, teamHex);
  } else if (look.crest === 'leaf') {
    addCone(parts, r * 0.35, r * 0.9, x, y + r * 0.95, z, look.light, 4, -0.25);
  } else if (look.crest === 'snout') {
    addCyl(parts, r * 0.24, r * 1.15, x, y - r * 0.05, z + r * 1.05, look.shell, 6, Math.PI / 2.2);
  } else if (look.crest === 'beret') {
    addCyl(parts, r * 0.95, r * 0.32, x - r * 0.12, y + r * 0.72, z, teamHex, 6, 0.15, 0, 0.25);
  } else if (look.crest === 'globes') {
    addOrb(parts, r * 0.42, r * 0.42, r * 0.42, x - r * 0.48, y + r * 0.95, z, look.light);
    addOrb(parts, r * 0.42, r * 0.42, r * 0.42, x + r * 0.48, y + r * 0.95, z, look.light);
  } else if (look.crest === 'fin') {
    addBox(parts, r * 0.22, r * 0.95, r * 1.1, x, y + r * 0.88, z - r * 0.1, look.light, -0.25);
  } else if (look.crest === 'wing') {
    addBox(parts, r * 0.9, r * 0.16, r * 0.45, x - r * 0.7, y + r * 0.85, z - r * 0.1, look.light, 0, 0, 0.45);
    addBox(parts, r * 0.9, r * 0.16, r * 0.45, x + r * 0.7, y + r * 0.85, z - r * 0.1, look.light, 0, 0, -0.45);
  } else if (look.crest === 'lantern') {
    addOrb(parts, r * 0.38, r * 0.38, r * 0.38, x, y + r * 1.0, z + r * 0.35, look.light);
  } else if (look.crest === 'antenna') {
    addBox(parts, r * 0.16, r * 0.95, r * 0.16, x - r * 0.4, y + r * 0.9, z + r * 0.2, look.light, 0.35, 0, 0.25);
    addBox(parts, r * 0.16, r * 0.95, r * 0.16, x + r * 0.4, y + r * 0.9, z + r * 0.2, look.light, 0.35, 0, -0.25);
  } else if (look.crest === 'void') {
    addBox(parts, r * 1.25, r * 0.22, r * 0.4, x, y + r * 0.2, z + r * 0.75, 0xfef08a);
  } else {
    addCyl(parts, r * 0.36, 0.06, x - r * 0.4, y + r * 0.15, z + r * 0.78, 0xfef08a, 6, Math.PI / 2);
    addCyl(parts, r * 0.36, 0.06, x + r * 0.4, y + r * 0.15, z + r * 0.78, 0xfef08a, 6, Math.PI / 2);
  }
}

export function buildUnitGroup({ type = 'grunt', tribe = 'ants', owner = 0, vet = false, raft = false, warship = false, hero = null, spent = false, solidMat = MAT_SOLID } = {}) {
  const group = new THREE.Group();
  group.name = `unit-${type}-${owner ?? 'self'}`;
  const parts = [];

  const teamHex = owner == null ? (TRIBES[tribe]?.color || COLORS[0]) : COLORS[Math.abs(owner) % COLORS.length];
  const baseLook = TRIBE_LOOK[tribe] || TRIBE_LOOK.ants;
  const rawPal = type === 'giant' ? (hero?.pal || (hero?.sp && BY_ID[hero.sp]?.look?.pal) || null) : null;
  const variety = hero?.variety ?? hero?.style?.variety ?? null;
  const heroPal = rawPal ? (variety ? shiftPal(rawPal, variety) : rawPal) : null;
  const shiny = type === 'giant' && !!(hero?.shiny ?? hero?.style?.shiny);
  const look = heroPal
    ? {
        dark: heroPal[1] || baseLook.dark,
        shell: heroPal[2] || baseLook.shell,
        light: heroPal[3] || baseLook.light,
        accent: heroPal[4] || heroPal[3] || 0xfde047,
        crest: baseLook.crest,
      }
    : baseLook;

  const riderY = raft ? 0.16 : 0;

  // Naval raft or war-raft hull under the bug
  if (raft) {
    const hullW = warship ? 0.62 : 0.5;
    const hullL = warship ? 0.68 : 0.56;
    const logCol = 0x8b5a2b;
    addCyl(parts, 0.075, hullL, -hullW * 0.34, 0.04, 0, logCol, 6, Math.PI / 2);
    addCyl(parts, 0.075, hullL, 0, 0.04, 0, 0xa16a36, 6, Math.PI / 2);
    addCyl(parts, 0.075, hullL, hullW * 0.34, 0.04, 0, logCol, 6, Math.PI / 2);
    addBox(parts, hullW * 0.94, 0.045, hullL * 0.76, 0, 0.1, 0, 0xc2854c);
    // Mast + crisp Polytopia colored sail
    const mx = -0.17;
    addCyl(parts, 0.024, warship ? 0.52 : 0.42, mx, warship ? 0.36 : 0.31, -0.05, 0x5c3a1d, 4);
    addBox(parts, 0.03, warship ? 0.24 : 0.2, warship ? 0.32 : 0.26, mx + 0.02, warship ? 0.44 : 0.38, -0.04, teamHex);
    if (warship) {
      // Mounted bow cannon / ballista
      addBox(parts, 0.16, 0.08, 0.2, 0.16, 0.16, 0.2, 0x334155);
      addCyl(parts, 0.045, 0.22, 0.16, 0.2, 0.3, 0x1e293b, 6, Math.PI / 2.4);
    }
  }

  // Ground shadow disc / base plinth for readability against dense forests
  if (!raft) {
    addCyl(parts, type === 'giant' ? 0.28 : 0.2, 0.028, 0, 0.015, 0, teamHex, 6);
  }

  const s = type === 'giant' ? 1.42 : 1.0;

  if (type === 'grunt') {
    addLegs(parts, riderY + 0.07, look.dark);
    addOrb(parts, 0.16, 0.12, 0.19, 0, riderY + 0.18, -0.06, look.dark);
    addOrb(parts, 0.14, 0.12, 0.14, 0, riderY + 0.24, 0.06, teamHex);
    addHead(parts, 0, riderY + 0.37, 0.12, 0.13, look, teamHex);
    // Wooden club / spear held on right side
    addBox(parts, 0.045, 0.28, 0.045, 0.2, riderY + 0.28, 0.14, 0x6a3d1c, 0.25, 0, -0.15);
    addBox(parts, 0.07, 0.1, 0.07, 0.22, riderY + 0.4, 0.18, look.light, 0.25, 0, -0.15);
  } else if (type === 'shield') {
    addLegs(parts, riderY + 0.07, look.dark, 0.22);
    addOrb(parts, 0.19, 0.15, 0.2, 0, riderY + 0.22, -0.04, look.shell);
    addHead(parts, 0, riderY + 0.36, 0.06, 0.13, look, teamHex);
    // Wide armored tower shield on front
    addBox(parts, 0.34, 0.34, 0.06, 0, riderY + 0.24, 0.24, teamHex);
    addBox(parts, 0.24, 0.24, 0.075, 0, riderY + 0.24, 0.245, 0xe2e8f0);
  } else if (type === 'spitter') {
    addLegs(parts, riderY + 0.07, look.dark);
    // Glowing green acid sac abdomen
    addOrb(parts, 0.17, 0.15, 0.21, 0, riderY + 0.22, -0.12, 0x84cc16);
    addOrb(parts, 0.13, 0.11, 0.13, 0, riderY + 0.26, 0.05, look.shell);
    addHead(parts, 0, riderY + 0.37, 0.14, 0.12, look, teamHex);
    // Acid nozzle barrel
    addCyl(parts, 0.042, 0.22, 0, riderY + 0.33, 0.28, 0x1e293b, 6, Math.PI / 2.2);
  } else if (type === 'hopper') {
    addLegs(parts, riderY + 0.09, look.dark, 0.22, 0.16);
    addOrb(parts, 0.15, 0.11, 0.22, 0, riderY + 0.21, 0, look.shell);
    addHead(parts, 0, riderY + 0.34, 0.15, 0.12, look, teamHex);
    // Swept translucent-look cyan dragonfly wings + lance
    addBox(parts, 0.42, 0.025, 0.14, -0.22, riderY + 0.34, -0.08, 0xbae6fd, 0.2, 0.35, 0.35);
    addBox(parts, 0.42, 0.025, 0.14, 0.22, riderY + 0.34, -0.08, 0xbae6fd, 0.2, -0.35, -0.35);
    addCone(parts, 0.035, 0.44, 0.2, riderY + 0.28, 0.18, teamHex, 4, Math.PI / 2.3);
  } else if (type === 'stinger') {
    addLegs(parts, riderY + 0.08, look.dark, 0.2);
    addOrb(parts, 0.13, 0.11, 0.18, 0, riderY + 0.22, -0.02, look.dark);
    addHead(parts, 0, riderY + 0.4, 0.1, 0.11, look, teamHex);
    // Twin curved mantis scythes + arched scorpion tail stinger
    addBox(parts, 0.05, 0.22, 0.05, -0.18, riderY + 0.34, 0.2, look.light, -0.5, 0, 0.2);
    addBox(parts, 0.05, 0.22, 0.05, 0.18, riderY + 0.34, 0.2, look.light, -0.5, 0, -0.2);
    addBox(parts, 0.05, 0.24, 0.05, 0, riderY + 0.38, -0.18, teamHex, 0.55);
    addCone(parts, 0.045, 0.12, 0, riderY + 0.49, -0.1, 0xfef08a, 4, 1.3);
  } else if (type === 'borer') {
    addLegs(parts, riderY + 0.07, look.dark, 0.22);
    addOrb(parts, 0.19, 0.14, 0.2, 0, riderY + 0.2, -0.04, look.dark);
    addHead(parts, 0, riderY + 0.31, 0.1, 0.12, look, teamHex);
    // Huge spiral metallic nose drill
    addCone(parts, 0.11, 0.3, 0, riderY + 0.26, 0.28, 0xcbd5e1, 5, Math.PI / 2);
    addCyl(parts, 0.115, 0.06, 0, riderY + 0.26, 0.16, 0xf59e0b, 5, Math.PI / 2);
  } else if (type === 'nurse') {
    addLegs(parts, riderY + 0.07, look.dark);
    addOrb(parts, 0.16, 0.13, 0.18, 0, riderY + 0.2, -0.03, 0xf8fafc);
    // Red medic cross on white shell + glowing mint heal lantern
    addBox(parts, 0.16, 0.04, 0.05, 0, riderY + 0.33, -0.03, 0xef4444);
    addBox(parts, 0.05, 0.04, 0.16, 0, riderY + 0.33, -0.03, 0xef4444);
    addHead(parts, 0, riderY + 0.35, 0.12, 0.11, look, teamHex);
    addOrb(parts, 0.065, 0.065, 0.065, 0.19, riderY + 0.34, 0.16, 0x4ade80);
  } else if (type === 'bomber') {
    addLegs(parts, riderY + 0.08, look.dark, 0.24);
    addOrb(parts, 0.22, 0.16, 0.22, 0, riderY + 0.21, -0.02, look.shell);
    addHead(parts, 0, riderY + 0.33, 0.16, 0.12, look, teamHex);
    // Heavy dorsal artillery mortar + glowing fuse core
    addCyl(parts, 0.11, 0.26, 0, riderY + 0.38, -0.02, 0x1e293b, 6, 0.55);
    addCyl(parts, 0.085, 0.05, 0, riderY + 0.49, 0.05, 0xff7b00, 6, 0.55);
  } else if (type === 'reaper') {
    addLegs(parts, riderY + 0.09, look.dark, 0.23);
    addOrb(parts, 0.17, 0.14, 0.22, 0, riderY + 0.24, -0.04, 0x1e1b24);
    addHead(parts, 0, riderY + 0.41, 0.12, 0.13, look, teamHex, 0xff2a55);
    // Dual jagged obsidian-crimson scythe blades
    addBox(parts, 0.04, 0.34, 0.08, -0.22, riderY + 0.38, 0.16, teamHex, -0.45, 0, 0.25);
    addBox(parts, 0.04, 0.34, 0.08, 0.22, riderY + 0.38, 0.16, teamHex, -0.45, 0, -0.25);
    addCone(parts, 0.08, 0.26, 0, riderY + 0.44, -0.18, 0xff2a55, 4, -0.4);
  } else if (type === 'scout') {
    addLegs(parts, riderY + 0.06, look.dark, 0.17);
    addOrb(parts, 0.12, 0.1, 0.15, 0, riderY + 0.18, -0.02, look.light);
    addHead(parts, 0, riderY + 0.31, 0.1, 0.11, look, teamHex);
    // Tall scout pennant + brass spyglass
    addCyl(parts, 0.018, 0.38, -0.15, riderY + 0.32, -0.06, 0x5c3a1d, 4);
    addBox(parts, 0.02, 0.12, 0.16, -0.15, riderY + 0.45, -0.13, teamHex);
    addCyl(parts, 0.032, 0.16, 0.13, riderY + 0.33, 0.18, 0xfbbf24, 6, Math.PI / 2);
  } else {
    // 'giant' — Barn Partner Behemoth! Massive armored beetle colossus
    addLegs(parts, riderY + 0.1 * s, look.dark, 0.22 * s, 0.15 * s);
    addOrb(parts, 0.21 * s, 0.17 * s, 0.22 * s, 0, riderY + 0.22 * s, -0.03 * s, look.shell);
    addOrb(parts, 0.18 * s, 0.15 * s, 0.16 * s, 0, riderY + 0.31 * s, 0.06 * s, teamHex);
    addHead(parts, 0, riderY + 0.41 * s, 0.14 * s, 0.14 * s, look, look.light);
    // Giant rhinoceros beetle horn + massive war hammer (+ Barn partner hat/crown when styled)
    addCone(parts, 0.065 * s, 0.32 * s, 0, riderY + 0.56 * s, 0.22 * s, look.accent || (shiny ? 0x67e8f9 : 0xfde047), 4, 0.65);
    addBox(parts, 0.05 * s, 0.34 * s, 0.05 * s, 0.24 * s, riderY + 0.3 * s, 0.12 * s, 0x5c3a1d);
    addBox(parts, 0.14 * s, 0.12 * s, 0.18 * s, 0.24 * s, riderY + 0.46 * s, 0.12 * s, look.dark);
    const hat = hero?.bughat ?? hero?.style?.bughat;
    if (hat) {
      const hatName = String(hat);
      if (hatName.includes('crown')) {
        addCyl(parts, 0.13 * s, 0.08 * s, 0, riderY + 0.58 * s, 0.12 * s, 0xfacc15, 6);
      } else if (hatName.includes('cowboy')) {
        addCyl(parts, 0.21 * s, 0.03 * s, 0, riderY + 0.55 * s, 0.14 * s, 0x78350f, 6);
        addBox(parts, 0.18 * s, 0.1 * s, 0.2 * s, 0, riderY + 0.61 * s, 0.14 * s, 0x92400e);
      } else if (hatName.includes('party')) {
        addCone(parts, 0.12 * s, 0.24 * s, 0, riderY + 0.67 * s, 0.14 * s, 0xf43f5e, 6);
      } else if (hatName.includes('hard')) {
        addBox(parts, 0.24 * s, 0.05 * s, 0.24 * s, 0, riderY + 0.56 * s, 0.14 * s, 0xfbbf24);
      } else {
        addCyl(parts, 0.18 * s, 0.03 * s, 0, riderY + 0.55 * s, 0.14 * s, 0x1e293b, 6);
        addCyl(parts, 0.1 * s, 0.12 * s, 0, riderY + 0.62 * s, 0.14 * s, 0x1e293b, 6);
      }
    }
  }

  // Veteran gold crown halo
  if (vet) {
    addCyl(parts, 0.11 * s, 0.04, 0, riderY + (type === 'giant' ? 0.72 : 0.52), 0.11 * s, 0xfacc15, 6);
  }

  const mesh = new THREE.Mesh(paint(parts), solidMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.scale.setScalar(type === 'giant' ? 1 : (raft ? 1.05 : 1.12));
  group.add(mesh);

  // Ready glow halo attached with visible toggle so board.js flips spent/ready in O(1) without rebuilding geometry
  const tex = getGlowTexture();
  if (tex) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }));
    sp.name = 'ready-glow';
    sp.position.set(0, riderY + 0.34 * s, -0.02);
    sp.scale.set(0.68 * s, 0.68 * s, 1);
    sp.visible = !spent;
    group.add(sp);
  }

  // Slight tilt for lively figurine stance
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

export function unitThumbUrl(type, tribe = 'ants', owner = 0, hero = null) {
  if (typeof document === 'undefined') return '';
  const hPal = Array.isArray(hero?.pal) ? hero.pal.join(',') : '';
  const hShiny = hero?.shiny ?? hero?.style?.shiny ? 1 : 0;
  const hHat = hero?.bughat ?? hero?.style?.bughat ?? '';
  const hVar = hero?.variety ?? hero?.style?.variety;
  const hVarKey = hVar ? `${hVar.hue || 0},${hVar.tone || 0},${hVar.morph || ''}` : '';
  const styleKey = type === 'giant' ? `${hero?.sp || ''}:${hPal}:${hShiny}:${hHat}:${hVarKey}` : '';
  const key = `${type}|${tribe}|${owner ?? 'self'}|${styleKey}`;
  const hit = THUMB_CACHE.get(key);
  if (hit) return hit;

  if (!thumbCtx) {
    try {
      const canvas = document.createElement('canvas');
      const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(96, 96, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const scene = new THREE.Scene();
      const cam = new THREE.OrthographicCamera(-0.62, 0.62, 0.68, -0.45, 0.1, 20);
      cam.position.set(2.8, 2.4, 2.8);
      cam.lookAt(0, 0.24, 0);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x3b4d63, 1.35));
      const keyLight = new THREE.DirectionalLight(0xfff8e6, 1.5);
      keyLight.position.set(3, 5, 2.5);
      scene.add(keyLight);
      thumbCtx = { canvas, renderer, scene, cam, mat: MAT_SOLID.clone() };
    } catch {
      return '';
    }
  }

  clearTimeout(thumbIdle);
  const group = buildUnitGroup({ type, tribe, owner, hero, spent: true, solidMat: thumbCtx.mat });
  group.rotation.y = 0.25;
  thumbCtx.scene.add(group);
  thumbCtx.renderer.render(thumbCtx.scene, thumbCtx.cam);
  const url = thumbCtx.canvas.toDataURL('image/png');
  thumbCtx.scene.remove(group);
  group.traverse((o) => {
    if (o.isMesh && o.geometry) o.geometry.dispose();
    if (o.isSprite && o.material) o.material.dispose();
  });

  THUMB_CACHE.set(key, url);
  thumbIdle = setTimeout(releaseThumbCtx, 250);
  return url;
}
