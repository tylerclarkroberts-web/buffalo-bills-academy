// Pure procedural Three.js geometry builders for Colonia's low-poly Polytopia-style board.
// Supports 4x4 chunked terrain builds, unit elevation perches, soft instanced fog clouds, and city diffing.
// No DOM/window dependencies so Node unit tests can import and verify every builder directly.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const COLORS = ['#ff3b5c', '#2994ff', '#ffaa1d', '#a838f0'];
export const CHUNK_SIZE = 4;

export const CLIMATE_3D = {
  ants: {
    grassA: 0x7ad618,
    grassB: 0x6ec614,
    soil: 0x6f4b28,
    treeA: 0x169c2d,
    treeB: 0x26ba39,
    trunk: 0x6a4321,
    rock: 0x7aa4b8,
    snow: 0xdff8ff,
    shallow: 0x3ecbf7,
    deep: 0x1983cb,
    style: 'ants',
  },
  sticks: {
    grassA: 0x4db936,
    grassB: 0x41a62d,
    soil: 0x57432a,
    treeA: 0x0f7c2d,
    treeB: 0x19993c,
    trunk: 0x55361d,
    rock: 0x69959e,
    snow: 0xd9f6f8,
    shallow: 0x31b9e6,
    deep: 0x1573b3,
    style: 'sticks',
  },
  ironclads: {
    grassA: 0xbba46e,
    grassB: 0xae9660,
    soil: 0x6b4e34,
    treeA: 0x588a2e,
    treeB: 0x73a63b,
    trunk: 0x5c3e26,
    rock: 0x7e97a8,
    snow: 0xe6f8ff,
    shallow: 0x42c2eb,
    deep: 0x1b79ba,
    style: 'ironclads',
  },
  bombardiers: {
    grassA: 0x5ecc6d,
    grassB: 0x50b95f,
    soil: 0x5f4a2e,
    treeA: 0x19944e,
    treeB: 0x28b363,
    trunk: 0x5d3d23,
    rock: 0x6c9eb5,
    snow: 0xdff8ff,
    shallow: 0x37d0f2,
    deep: 0x1680c4,
    style: 'bombardiers',
  },
};

export const MAT_SOLID = new THREE.MeshStandardMaterial({
  vertexColors: true,
  flatShading: true,
  roughness: 0.78,
  metalness: 0.04,
});

export const MAT_WATER = new THREE.MeshStandardMaterial({
  vertexColors: true,
  flatShading: true,
  roughness: 0.25,
  metalness: 0.08,
  transparent: true,
  opacity: 0.86,
});

export const MAT_CLOUD = new THREE.MeshLambertMaterial({
  vertexColors: true,
  transparent: true,
  opacity: 0.9,
  depthWrite: true,
});

const CAP_NAMES = {
  ants: ['Shaft 4', 'Big Crumb', 'Breakroom', 'Picnic', 'Sugar Shack'],
  ironclads: ['Scrap Yard', 'Anvil', 'Hardhat', 'Tool Shed', 'Deep Quarry'],
  sticks: ['Thick Brush', 'Hollow Log', 'Moss Bank', 'Dry Twig', 'Tall Pine'],
  bombardiers: ['Dew Pond', 'Sulphur Pit', 'Hot Kettle', 'Fizz Creek', 'Shaft 9'],
};

const TOWN_NAMES = {
  ants: ['Crumbton', 'Pantry', 'Lunchbox', 'Ant Hill B', 'Tile 9', 'Snickers', 'West Mound', 'Overflow'],
  ironclads: ['Slag Heap', 'Billet', 'Bolt', 'Gravel Pit', 'Rivet', 'Sump', 'Ore Cart', 'Ditch'],
  sticks: ['Leaf Pile', 'Sapling', 'Backwoods', 'Stump', 'Bark', 'Shrub', 'Timber', 'Thicket'],
  bombardiers: ['Vent', 'Smokestack', 'Fizz', 'Brine', 'Stew', 'Sump Pump', 'Boil', 'Ashbank'],
};

export function hash2(x, y, salt = 0) {
  let h = (Math.imul(x + 11, 374761393) + Math.imul(y + 23, 668265263) + Math.imul(salt + 3, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function cityName(seed, x, y, tribe = 'ants', isCap = false) {
  const pool = isCap ? (CAP_NAMES[tribe] || CAP_NAMES.ants) : (TOWN_NAMES[tribe] || TOWN_NAMES.ants);
  const idx = Math.floor(hash2(x, y, (seed | 0) + (isCap ? 17 : 71)) * pool.length);
  return pool[idx];
}

// Merge array of [BufferGeometry, hexColor] into a single vertex-colored non-indexed BufferGeometry.
export function paint(parts) {
  if (!parts || parts.length === 0) return new THREE.BufferGeometry();
  const list = [];
  const tmp = new THREE.Color();
  for (let i = 0; i < parts.length; i++) {
    const [raw, hex] = parts[i];
    if (!raw) continue;
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (g.getAttribute('uv')) g.deleteAttribute('uv');
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position');
    if (!pos || pos.count === 0) continue;
    tmp.set(hex);
    const colors = new Float32Array(pos.count * 3);
    for (let j = 0; j < pos.count; j++) {
      colors[j * 3] = tmp.r;
      colors[j * 3 + 1] = tmp.g;
      colors[j * 3 + 2] = tmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    list.push(g);
  }
  if (list.length === 0) return new THREE.BufferGeometry();
  const merged = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  merged.computeBoundingSphere();
  return merged;
}

function xf(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const g = geo.clone();
  if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  if (x || y || z) g.translate(x, y, z);
  return g;
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL4 = new THREE.CylinderGeometry(1, 1, 1, 4);
const CYL6 = new THREE.CylinderGeometry(1, 1, 1, 6);
const CONE4 = new THREE.ConeGeometry(1, 1, 4);
const CONE5 = new THREE.ConeGeometry(1, 1, 5);
const CONE6 = new THREE.ConeGeometry(1, 1, 6);
const ICO0 = new THREE.IcosahedronGeometry(1, 0);
const DOD0 = new THREE.DodecahedronGeometry(1, 0);
const OCTA = new THREE.OctahedronGeometry(1, 0);
const SPHERE_SOFT = new THREE.SphereGeometry(1, 10, 8);
const MTN_BASE = new THREE.CylinderGeometry(0.28, 1, 1, 5);
const MTN_SNOW = new THREE.CylinderGeometry(0.28, 0.56, 1, 5);

function addBox(parts, w, h, d, x, y, z, col, ry = 0) {
  parts.push([xf(BOX, x, y, z, 0, ry, 0, w, h, d), col]);
}

function addCone(parts, r, h, x, y, z, col, sides = 4, ry = 0) {
  const base = sides === 5 ? CONE5 : sides === 6 ? CONE6 : CONE4;
  parts.push([xf(base, x, y, z, 0, ry, 0, r, h, r), col]);
}

function addCyl(parts, r, h, x, y, z, col, sides = 6) {
  const base = sides === 4 ? CYL4 : CYL6;
  parts.push([xf(base, x, y, z, 0, 0, 0, r, h, r), col]);
}

export function mountainHeight(idx, hasBuilding = false) {
  return (0.42 + hash2(idx, 5, 13) * 0.12) * (hasBuilding ? 0.68 : 1);
}

// Where a unit stands on a tile so it perches clearly in front of cities or atop mountains instead of burying inside
export function unitStandTransform(tile, mound, idx, isRaft = false) {
  if (!tile) return { ox: 0, oy: 0, oz: 0 };
  if (tile.t === 'water') return { ox: 0, oy: -0.05, oz: 0 };
  if (mound && !isRaft) return { ox: 0.16, oy: mound.wall ? 0.12 : 0.04, oz: 0.18 };
  if (tile.t === 'rock' && !isRaft) {
    return { ox: 0, oy: mountainHeight(idx, tile.b === 'mine' || tile.b === 'stone'), oz: 0 };
  }
  return { ox: 0, oy: 0, oz: 0 };
}

export function citySignature(m, tile) {
  if (!m || !tile) return '';
  return `${m.owner}:${m.level}:${m.wall ? 1 : 0}:${m.shop ? 1 : 0}:${m.parks || 0}:${tile.c || ''}`;
}

// Modular multi-tower low-poly citadel; towers sit slightly back (-z) to leave front apron clear for a garrison bug
export function buildCityGroup(m, tribe = 'ants', ownerIdx = null, mats = null) {
  const group = new THREE.Group();
  group.name = `city-${m.x}-${m.y}`;
  const parts = [];

  const accent = ownerIdx != null && ownerIdx >= 0 ? COLORS[ownerIdx % COLORS.length] : '#94a3b8';
  const accentDark = new THREE.Color(accent).multiplyScalar(0.72).getHex();
  const cream = tribe === 'ironclads' ? 0xd9dde6 : tribe === 'sticks' ? 0xd9c7a6 : 0xf4e8c8;
  const wallStone = 0x8b95a8;
  const wallDark = 0x677082;
  const gold = 0xf8c630;
  const lvl = Math.max(1, m.level || 1);

  const baseY = m.wall ? 0.11 : 0.03;
  if (m.wall) {
    addBox(parts, 0.8, 0.07, 0.8, 0, 0.035, 0, wallDark);
    addBox(parts, 0.72, 0.04, 0.72, 0, 0.09, 0, wallStone);
  } else {
    addBox(parts, 0.62, 0.03, 0.62, 0, 0.015, 0, wallDark);
  }

  const lvlCap = Math.min(lvl, 6);
  const towers = [
    { x: -0.06, z: -0.1, w: 0.18, h: 0.24 + lvlCap * 0.032, roof: 0.14, spire: lvl >= 3 },
    { x: -0.2, z: 0.04, w: 0.14, h: 0.19 + lvlCap * 0.015, roof: 0.11 },
    { x: 0.08, z: -0.02, w: 0.14, h: 0.21 + lvlCap * 0.018, roof: 0.12 },
  ];
  if (lvl >= 2) {
    towers.push({ x: -0.19, z: -0.18, w: 0.13, h: 0.23, roof: 0.11 });
    towers.push({ x: 0.09, z: -0.19, w: 0.14, h: 0.2, roof: 0.11 });
  }
  if (lvl >= 3) {
    towers.push({ x: -0.05, z: 0.1, w: 0.13, h: 0.18, roof: 0.1 });
  }
  if (lvl >= 4) {
    towers.push({ x: -0.25, z: -0.07, w: 0.12, h: 0.27, roof: 0.11 });
  }
  if (lvl >= 5) {
    towers.push({ x: 0.21, z: -0.12, w: 0.13, h: 0.3, roof: 0.12, spire: true });
    towers.push({ x: -0.06, z: -0.25, w: 0.14, h: 0.33, roof: 0.13, spire: true });
  }

  for (let i = 0; i < towers.length; i++) {
    const t = towers[i];
    addBox(parts, t.w, t.h, t.w, t.x, baseY + t.h / 2, t.z, i % 2 === 0 ? cream : 0xead8b1);
    addBox(parts, t.w + 0.018, 0.026, t.w + 0.018, t.x, baseY + t.h - 0.013, t.z, accentDark);
    addCone(parts, t.w * 0.86, t.roof, t.x, baseY + t.h + t.roof / 2, t.z, accent, 4, Math.PI / 4);
    addBox(parts, t.w * 0.3, 0.06, 0.018, t.x, baseY + 0.03, t.z + t.w / 2 + 0.004, 0x3b2618);
    if (t.h > 0.2) {
      addBox(parts, 0.03, 0.036, 0.014, t.x - t.w * 0.22, baseY + t.h * 0.65, t.z + t.w / 2 + 0.004, 0xffe680);
      addBox(parts, 0.03, 0.036, 0.014, t.x + t.w * 0.22, baseY + t.h * 0.65, t.z + t.w / 2 + 0.004, 0xffe680);
    }
    if (t.spire) {
      addBox(parts, 0.022, 0.06, 0.022, t.x, baseY + t.h + t.roof + 0.02, t.z, gold);
    }
  }

  addCone(parts, 0.048, 0.095, -0.23, baseY + 0.045, 0.19, 0x1aa433, 5);
  if (lvl >= 3) addCone(parts, 0.045, 0.09, 0.23, baseY + 0.045, -0.02, 0x22b83e, 5);

  if (m.wall) {
    const wy = 0.09;
    const wh = 0.13;
    addBox(parts, 0.84, wh, 0.06, 0, wy + wh / 2, 0.4, wallStone);
    addBox(parts, 0.84, wh, 0.06, 0, wy + wh / 2, -0.4, wallStone);
    addBox(parts, 0.06, wh, 0.84, -0.4, wy + wh / 2, 0, wallStone);
    addBox(parts, 0.06, wh, 0.84, 0.4, wy + wh / 2, 0, wallStone);
    for (const cx of [-0.4, 0.4]) {
      for (const cz of [-0.4, 0.4]) {
        addBox(parts, 0.11, wh + 0.05, 0.11, cx, wy + (wh + 0.05) / 2, cz, wallDark);
      }
    }
  }

  if (m.shop) {
    addBox(parts, 0.14, 0.11, 0.14, -0.24, baseY + 0.055, -0.22, 0xc78942);
    addCone(parts, 0.1, 0.075, -0.24, baseY + 0.145, -0.22, gold, 6);
  }

  if (m.parks > 0) {
    addBox(parts, 0.1, 0.07, 0.1, 0.25, baseY + 0.035, -0.24, wallStone);
    addCone(parts, 0.055, 0.18, 0.25, baseY + 0.16, -0.24, gold, 4, Math.PI / 4);
  }

  const mesh = new THREE.Mesh(paint(parts), mats?.solid || MAT_SOLID);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return group;
}

// Soft low-slung cloud bank geometry used for both InstancedMesh fog tiles and buildCloudPuff
export function buildCloudGeometry() {
  const parts = [
    [xf(SPHERE_SOFT, 0, 0.03, 0, 0, 0, 0, 0.46, 0.18, 0.44), 0xeef4ff],
    [xf(SPHERE_SOFT, -0.24, 0.01, 0.18, 0, 0, 0, 0.34, 0.15, 0.34), 0xdbe8ff],
    [xf(SPHERE_SOFT, 0.24, 0.02, -0.16, 0, 0, 0, 0.36, 0.16, 0.32), 0xe6efff],
    [xf(SPHERE_SOFT, 0.18, 0, 0.22, 0, 0, 0, 0.3, 0.13, 0.32), 0xc7d9f7],
    [xf(SPHERE_SOFT, -0.22, 0.01, -0.2, 0, 0, 0, 0.32, 0.14, 0.3), 0xd2e2fc],
  ];
  return paint(parts);
}

export const CLOUD_GEO = buildCloudGeometry();

export function buildCloudPuff(seed = 1, mats = null) {
  const mesh = new THREE.Mesh(CLOUD_GEO.clone(), mats?.cloud || MAT_CLOUD);
  mesh.rotation.y = (hash2(seed, 3, 19) * Math.PI) * 2;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

function addMountain(parts, cli, x, z, seed, hasBuilding = false) {
  const h = mountainHeight(seed, hasBuilding);
  const r = hasBuilding ? 0.32 : 0.43;
  const ry = hash2(seed, 9, 23) * Math.PI * 0.4;
  // Flat-topped 5-sided frustum so a unit stands cleanly on the snowy summit ledge
  parts.push([xf(MTN_BASE, x, h * 0.5, z, 0, ry, 0, r, h, r), cli.rock]);
  parts.push([xf(MTN_SNOW, x, h * 0.78 + 0.002, z, 0, ry, 0, r, h * 0.44, r), cli.snow]);
}

function addForest(parts, cli, x, z, seed, dense = true) {
  const count = dense ? 10 + Math.floor(hash2(seed, 2, 31) * 4) : 4;
  for (let i = 0; i < count; i++) {
    const gx = (i % 3) / 2 - 0.5;
    const gz = Math.floor(i / 3) / 3 - 0.5;
    const ox = gx * 0.58 + (hash2(seed + i, 1, 7) - 0.5) * 0.22;
    const oz = gz * 0.58 + (hash2(seed + i, 2, 11) - 0.5) * 0.22;
    const th = 0.14 + hash2(seed + i, 3, 19) * 0.13;
    const tr = 0.055 + hash2(seed + i, 4, 29) * 0.028;
    const col = i % 2 === 0 ? cli.treeA : cli.treeB;

    addCyl(parts, 0.018, th * 0.45, x + ox, th * 0.22, z + oz, cli.trunk, 4);
    if (cli.style === 'ironclads' && i % 3 === 0) {
      parts.push([xf(DOD0, x + ox, th * 0.72, z + oz, 0, i, 0, tr * 1.15, tr * 0.9, tr * 1.15), col]);
    } else {
      addCone(parts, tr * 1.15, th * 0.65, x + ox, th * 0.58, z + oz, col, 5, i * 0.6);
      addCone(parts, tr * 0.82, th * 0.55, x + ox, th * 0.88, z + oz, i % 3 === 0 ? 0x2fd347 : col, 5, i * 0.9);
    }
  }
}

function addResource(parts, res, x, z) {
  if (res === 'crumb') {
    const offs = [[-0.14, 0.1], [0.15, -0.09], [-0.02, -0.18]];
    for (let i = 0; i < offs.length; i++) {
      const [ox, oz] = offs[i];
      addCyl(parts, 0.015, 0.06, x + ox, 0.03, z + oz, 0x56391d, 4);
      parts.push([xf(DOD0, x + ox, 0.09, z + oz, 0.2, i, 0, 0.075, 0.075, 0.075), i === 1 ? 0xffe44d : 0x8ef729]);
    }
  } else if (res === 'aphid') {
    addBox(parts, 0.16, 0.02, 0.12, x - 0.12, 0.01, z + 0.12, 0x45cc2d, 0.4);
    parts.push([xf(ICO0, x - 0.12, 0.06, z + 0.12, 0, 0.3, 0, 0.065, 0.05, 0.08), 0xb8ff7a]);
    parts.push([xf(ICO0, x + 0.14, 0.055, z - 0.08, 0, 1.1, 0, 0.06, 0.048, 0.075), 0xa2f564]);
  } else if (res === 'fish') {
    addCyl(parts, 0.15, 0.015, x, -0.055, z, 0xc7f4ff, 6);
    parts.push([xf(ICO0, x - 0.02, -0.01, z, 0.3, 0.5, 0.4, 0.05, 0.035, 0.1), 0x88e5ff]);
  } else if (res === 'quartz') {
    const cols = [0xff5cd6, 0xc76bff, 0x6cecff];
    for (let i = 0; i < 3; i++) {
      const ox = (i - 1) * 0.14;
      const oz = i === 1 ? 0.24 : 0.16;
      parts.push([xf(CONE4, x + ox, 0.12, z + oz, 0.25, i * 0.8, (i - 1) * 0.35, 0.055, 0.18, 0.055), cols[i]]);
    }
  }
}

export function addBuildingMeshParts(parts, b, x, z, ownerIdx, seed) {
  const accent = ownerIdx != null && ownerIdx >= 0 ? COLORS[ownerIdx % COLORS.length] : '#f59e0b';
  if (b === 'garden') {
    addBox(parts, 0.62, 0.04, 0.62, x, 0.02, z, 0x5c3e24);
    for (const [ox, oz, s, c] of [[-0.15, -0.1, 1.0, 0x9b5de5], [0.16, 0.08, 0.85, 0xf15bb5], [0.02, 0.18, 0.72, 0xfee440]]) {
      addCyl(parts, 0.035 * s, 0.12 * s, x + ox, 0.08 * s, z + oz, 0xf4ecd8, 6);
      addCone(parts, 0.1 * s, 0.08 * s, x + ox, 0.15 * s, z + oz, c, 6);
    }
  } else if (b === 'tap') {
    addCyl(parts, 0.07, 0.22, x - 0.06, 0.11, z - 0.04, 0x724923, 6);
    addCone(parts, 0.2, 0.22, x - 0.06, 0.28, z - 0.04, 0x1ea838, 6);
    addCyl(parts, 0.075, 0.11, x + 0.14, 0.055, z + 0.12, 0xbd7a2c, 6);
    addBox(parts, 0.12, 0.03, 0.03, x + 0.04, 0.1, z + 0.04, 0xffc633);
  } else if (b === 'mine') {
    addBox(parts, 0.34, 0.04, 0.24, x, 0.02, z + 0.24, 0x6b4728);
    addBox(parts, 0.05, 0.22, 0.05, x - 0.14, 0.11, z + 0.26, 0x8d5f35);
    addBox(parts, 0.05, 0.22, 0.05, x + 0.14, 0.11, z + 0.26, 0x8d5f35);
    addBox(parts, 0.34, 0.05, 0.06, x, 0.22, z + 0.26, 0x9e6c3d);
    addBox(parts, 0.14, 0.09, 0.12, x, 0.07, z + 0.3, 0x4b5563);
    addBox(parts, 0.1, 0.04, 0.09, x, 0.12, z + 0.3, 0xe879f9);
  } else if (b === 'port') {
    addBox(parts, 0.56, 0.05, 0.42, x, 0.01, z, 0x9e6835);
    for (const [px, pz] of [[-0.24, -0.18], [0.24, -0.18], [-0.24, 0.18], [0.24, 0.18]]) {
      addCyl(parts, 0.035, 0.2, x + px, -0.02, z + pz, 0x69421f, 6);
    }
    addCyl(parts, 0.022, 0.3, x + 0.18, 0.15, z - 0.1, 0x5c3a1d, 4);
    addBox(parts, 0.14, 0.1, 0.02, x + 0.11, 0.24, z - 0.1, accent);
  } else if (b === 'compost') {
    addBox(parts, 0.54, 0.06, 0.54, x, 0.03, z, 0x6c4c29);
    addCone(parts, 0.25, 0.18, x, 0.12, z, 0x4f772d, 6);
    addCone(parts, 0.16, 0.12, x, 0.21, z, 0x90be6d, 5);
  } else if (b === 'works') {
    addBox(parts, 0.58, 0.04, 0.5, x, 0.02, z, 0x7c5832);
    addCyl(parts, 0.13, 0.18, x - 0.12, 0.11, z, 0xd98a2b, 6);
    addCyl(parts, 0.11, 0.15, x + 0.14, 0.095, z + 0.06, 0xffca3a, 6);
  } else if (b === 'kiln') {
    addCyl(parts, 0.24, 0.16, x, 0.08, z, 0xb54b2c, 6);
    addCone(parts, 0.24, 0.18, x, 0.22, z, 0x8f371e, 6);
    addCyl(parts, 0.07, 0.18, x, 0.32, z, 0x4b5563, 6);
    addBox(parts, 0.12, 0.09, 0.04, x, 0.06, z + 0.22, 0xff922b);
  } else if (b === 'brood') {
    addCone(parts, 0.28, 0.24, x, 0.12, z, 0xd97706, 6);
    addBox(parts, 0.14, 0.1, 0.06, x, 0.05, z + 0.22, 0x451a03);
    parts.push([xf(ICO0, x - 0.15, 0.07, z + 0.18, 0, 0, 0, 0.07, 0.05, 0.07), 0xfde68a]);
  } else if (b === 'stone') {
    addBox(parts, 0.62, 0.09, 0.62, x, 0.045, z, 0x8b95a8);
    addBox(parts, 0.44, 0.1, 0.44, x, 0.14, z, 0xa8b3c7);
    addBox(parts, 0.22, 0.12, 0.22, x, 0.24, z, 0xcbd5e1);
  } else if (b === 'canopy') {
    addForest(parts, CLIMATE_3D.sticks, x, z, seed, false);
    addBox(parts, 0.48, 0.05, 0.48, x, 0.18, z, 0xa1622e);
    addCone(parts, 0.24, 0.16, x, 0.28, z, 0x22c55e, 4, Math.PI / 4);
  } else if (b === 'vent') {
    addCone(parts, 0.26, 0.24, x, 0.12, z, 0xca8a04, 6);
    addCone(parts, 0.14, 0.14, x, 0.23, z, 0xfef08a, 6);
  }
}

function addRoad(parts, g, x, y, wx, wz) {
  const S = g.size;
  const tile = g.tiles[y * S + x];
  if (!tile || (!tile.road && tile.m == null)) return;
  const hasNet = (nx, ny) => {
    if (nx < 0 || ny < 0 || nx >= S || ny >= S) return false;
    const nt = g.tiles[ny * S + nx];
    return nt && (nt.road || nt.m != null || nt.b === 'port');
  };
  if (tile.road) {
    addBox(parts, 0.16, 0.025, 0.16, wx, 0.012, wz, 0xb8a384);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (hasNet(x + dx, y + dz)) {
        addBox(parts, dx ? 0.42 : 0.12, 0.022, dz ? 0.42 : 0.12, wx + dx * 0.26, 0.011, wz + dz * 0.26, 0xa79272);
      }
    }
  }
}

function addRuin(parts, x, z) {
  addBox(parts, 0.46, 0.05, 0.46, x, 0.025, z, 0x6b7280);
  addBox(parts, 0.09, 0.25, 0.09, x - 0.14, 0.15, z, 0x9ca3af, 0.12);
  addBox(parts, 0.09, 0.22, 0.09, x + 0.14, 0.14, z, 0x9ca3af, -0.08);
  addBox(parts, 0.4, 0.08, 0.11, x, 0.28, z, 0x8b95a8, 0.08);
  parts.push([xf(OCTA, x, 0.15, z, 0, 0.4, 0, 0.075, 0.09, 0.075), 0xfde047]);
}

function ownerOfTile(g, tile) {
  if (!tile) return null;
  if (tile.owner !== undefined && tile.owner >= 0) return tile.owner;
  if (tile.own != null) return g.mounds[tile.own]?.owner ?? null;
  return null;
}

function addTileBorders(parts, g, x, y, wx, wz) {
  const S = g.size;
  const tile = g.tiles[y * S + x];
  if (!tile || tile.own == null) return;
  const owner = ownerOfTile(g, tile);
  const col = owner != null && owner >= 0 ? COLORS[owner % COLORS.length] : '#e2e8f0';
  const tAt = (nx, ny) => (nx >= 0 && ny >= 0 && nx < S && ny < S ? g.tiles[ny * S + nx] : null);
  const edges = [
    [0, -1, 0, -0.47, true],
    [0, 1, 0, 0.47, true],
    [-1, 0, -0.47, 0, false],
    [1, 0, 0.47, 0, false],
  ];
  for (const [dx, dy, ex, ez, horiz] of edges) {
    const nb = tAt(x + dx, y + dy);
    if (nb && nb.own === tile.own) continue;
    for (let k = -2; k <= 2; k++) {
      const step = k * 0.18;
      const px = wx + ex + (horiz ? step : 0);
      const pz = wz + ez + (horiz ? 0 : step);
      addBox(parts, horiz ? 0.1 : 0.045, 0.075, horiz ? 0.045 : 0.1, px, 0.038, pz, k % 2 === 0 ? col : 0xffffff);
    }
  }
}

function tileSig(g, x, y) {
  const S = g.size;
  if (x < 0 || y < 0 || x >= S || y >= S) return 'o';
  const t = g.tiles[y * S + x];
  if (!t) return '.';
  const own = ownerOfTile(g, t);
  return `${t.t[0]}${t.res || ''}${t.b || ''}${t.road ? 'r' : ''}${t.ruin ? 'u' : ''}${t.m ?? ''}${t.own ?? ''}:${own ?? ''}${t.c || ''}`;
}

export function chunkSignature(g, cx, cy) {
  const S = g.size;
  const x0 = cx * CHUNK_SIZE;
  const y0 = cy * CHUNK_SIZE;
  const x1 = Math.min(S, x0 + CHUNK_SIZE);
  const y1 = Math.min(S, y0 + CHUNK_SIZE);
  let out = '';
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      out += tileSig(g, x, y);
      // Border pickets & road stubs depend on orthogonal neighbors
      out += `/${tileSig(g, x + 1, y)}/${tileSig(g, x - 1, y)}/${tileSig(g, x, y + 1)}/${tileSig(g, x, y - 1)}|`;
    }
  }
  return out;
}

export function buildBasePedestal(S, mats = null) {
  const parts = [];
  addBox(parts, S + 0.06, 0.24, S + 0.06, 0, -0.34, 0, 0x161b26);
  const mesh = new THREE.Mesh(paint(parts), mats?.solid || MAT_SOLID);
  mesh.receiveShadow = true;
  return mesh;
}

export function buildChunkMeshes(g, cx, cy, mats = null) {
  const S = g.size;
  const half = (S - 1) / 2;
  const solidParts = [];
  const waterParts = [];
  const tAt = (x, y) => (x >= 0 && y >= 0 && x < S && y < S ? g.tiles[y * S + x] : null);
  const isLand = (t) => t && t.t !== 'water';

  const x0 = cx * CHUNK_SIZE;
  const y0 = cy * CHUNK_SIZE;
  const x1 = Math.min(S, x0 + CHUNK_SIZE);
  const y1 = Math.min(S, y0 + CHUNK_SIZE);

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const idx = y * S + x;
      const wx = x - half;
      const wz = y - half;
      const tile = g.tiles[idx];

      if (!tile) {
        addBox(solidParts, 1.0, 0.22, 1.0, wx, -0.14, wz, 0x1e293b);
        continue;
      }

      const cli = CLIMATE_3D[tile.c] || CLIMATE_3D.ants;
      const checker = (x + y) % 2 === 0;

      if (tile.t === 'water') {
        const nearLand = [tAt(x + 1, y), tAt(x - 1, y), tAt(x, y + 1), tAt(x, y - 1)].some(isLand);
        addBox(solidParts, 1.0, 0.12, 1.0, wx, -0.22, wz, nearLand ? 0x1f628e : 0x123e61);
        addBox(waterParts, 1.0, 0.11, 1.0, wx, -0.09, wz, nearLand ? cli.shallow : cli.deep);
        if (tile.res === 'fish' && !tile.b) addResource(solidParts, 'fish', wx, wz);
        if (tile.b) addBuildingMeshParts(solidParts, tile.b, wx, wz, ownerOfTile(g, tile), idx);
        addTileBorders(solidParts, g, x, y, wx, wz);
        continue;
      }

      addBox(solidParts, 1.0, 0.24, 1.0, wx, -0.15, wz, cli.soil);
      addBox(solidParts, 1.0, 0.06, 1.0, wx, -0.03, wz, checker ? cli.grassA : cli.grassB);

      if (tile.t === 'rock') {
        addMountain(solidParts, cli, wx, wz, idx, tile.b === 'mine' || tile.b === 'stone');
      } else if (tile.t === 'forest' && tile.b !== 'canopy') {
        addForest(solidParts, cli, wx, wz, idx, tile.b !== 'tap');
      }

      if (tile.res && !tile.b) addResource(solidParts, tile.res, wx, wz);
      if (tile.b) addBuildingMeshParts(solidParts, tile.b, wx, wz, ownerOfTile(g, tile), idx);
      if (tile.ruin) addRuin(solidParts, wx, wz);
      addRoad(solidParts, g, x, y, wx, wz);
      addTileBorders(solidParts, g, x, y, wx, wz);
    }
  }

  const solidMesh = solidParts.length ? new THREE.Mesh(paint(solidParts), mats?.solid || MAT_SOLID) : null;
  if (solidMesh) {
    solidMesh.castShadow = true;
    solidMesh.receiveShadow = true;
  }
  const waterMesh = waterParts.length ? new THREE.Mesh(paint(waterParts), mats?.water || MAT_WATER) : null;
  if (waterMesh) waterMesh.receiveShadow = true;

  return { solidMesh, waterMesh };
}

// Convenience wrapper kept for pure Node unit tests and single-shot renders
export function buildBoardMeshes(g) {
  const S = g.size;
  const half = (S - 1) / 2;
  const chunks = Math.ceil(S / CHUNK_SIZE);
  const root = new THREE.Group();
  root.add(buildBasePedestal(S));
  let firstWater = null;
  for (let cy = 0; cy < chunks; cy++) {
    for (let cx = 0; cx < chunks; cx++) {
      const { solidMesh, waterMesh } = buildChunkMeshes(g, cx, cy);
      if (solidMesh) root.add(solidMesh);
      if (waterMesh) {
        if (!firstWater) firstWater = waterMesh;
        root.add(waterMesh);
      }
    }
  }
  const cities = [];
  const clouds = new Map();
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = y * S + x;
      const tile = g.tiles[idx];
      const wx = x - half;
      const wz = y - half;
      if (!tile) {
        const cloud = buildCloudPuff(idx + 17);
        cloud.position.set(wx, 0.16, wz);
        clouds.set(idx, cloud);
      } else if (tile.m != null && g.mounds[tile.m]) {
        const m = g.mounds[tile.m];
        const city = buildCityGroup(m, tile.c || 'ants', m.owner);
        city.position.set(wx, 0, wz);
        cities.push(city);
      }
    }
  }
  return { terrainMesh: root, waterMesh: firstWater, cities, clouds };
}
