// Pure procedural Three.js geometry builders for Colonia's low-poly Polytopia-style board.
// Supports 4x4 chunked terrain builds, unit elevation perches, soft instanced fog clouds, and city diffing.
// No DOM/window dependencies so Node unit tests can import and verify every builder directly.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLONIA_Q, COLONIA_MESHES } from './coloniaMeshesData.js';

export const COLORS = ['#ff3b5c', '#2994ff', '#ffaa1d', '#a838f0'];
export const CHUNK_SIZE = 4;

export function playerColor(g, ownerIdx, seats = null) {
  if (ownerIdx == null || ownerIdx < 0) return '#94a3b8';
  return g?.players?.[ownerIdx]?.color
    || seats?.[ownerIdx]?.color
    || COLORS[Math.abs(ownerIdx) % COLORS.length];
}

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
  weevils: {
    grassA: 0x9bd64e,
    grassB: 0x8cc742,
    soil: 0x6c5132,
    treeA: 0x379430,
    treeB: 0x4fb344,
    trunk: 0x694726,
    rock: 0x7b98aa,
    snow: 0xe6f9ff,
    shallow: 0x3dc4ed,
    deep: 0x1a75b8,
    style: 'weevils',
  },
  cleanup: {
    grassA: 0x8ca642,
    grassB: 0x7e9638,
    soil: 0x4f3622,
    treeA: 0x3e6e29,
    treeB: 0x528a36,
    trunk: 0x4d321c,
    rock: 0x758591,
    snow: 0xdbe6ec,
    shallow: 0x3baec9,
    deep: 0x1a688a,
    style: 'cleanup',
  },
  picasso: {
    grassA: 0xd8b25a,
    grassB: 0xc9a34c,
    soil: 0x734936,
    treeA: 0x8f3f6c,
    treeB: 0xb84f86,
    trunk: 0x593424,
    rock: 0x9d86a8,
    snow: 0xfff0f6,
    shallow: 0x49c6e8,
    deep: 0x236eb8,
    style: 'picasso',
  },
  globeheads: {
    grassA: 0x62b85c,
    grassB: 0x54a84e,
    soil: 0x554337,
    treeA: 0x4b4899,
    treeB: 0x675fc2,
    trunk: 0x4f392c,
    rock: 0x7f7ba6,
    snow: 0xede9fe,
    shallow: 0x4cb8eb,
    deep: 0x2867b2,
    style: 'globeheads',
  },
  diving: {
    grassA: 0x52c4a0,
    grassB: 0x44b390,
    soil: 0x4e4a38,
    treeA: 0x158a73,
    treeB: 0x21a68c,
    trunk: 0x4e3c28,
    rock: 0x679ca8,
    snow: 0xe0fbff,
    shallow: 0x2de0f0,
    deep: 0x117ca8,
    style: 'diving',
  },
  caddis: {
    grassA: 0xa69e82,
    grassB: 0x979075,
    soil: 0x635542,
    treeA: 0x5c7542,
    treeB: 0x728f52,
    trunk: 0x5a4834,
    rock: 0x8f8a7c,
    snow: 0xf1efe8,
    shallow: 0x46b3c7,
    deep: 0x226b87,
    style: 'caddis',
  },
  lacewings: {
    grassA: 0x8ee053,
    grassB: 0x7ecf45,
    soil: 0x614e2e,
    treeA: 0x3aa832,
    treeB: 0x58c94b,
    trunk: 0x5c4223,
    rock: 0x7ea69b,
    snow: 0xecffe8,
    shallow: 0x47d4e6,
    deep: 0x1c84a8,
    style: 'lacewings',
  },
  lanterns: {
    grassA: 0xa38e4d,
    grassB: 0x948042,
    soil: 0x523d28,
    treeA: 0x8f5622,
    treeB: 0xb87228,
    trunk: 0x4a2f1a,
    rock: 0x6f738a,
    snow: 0xfff3d6,
    shallow: 0x45b5d9,
    deep: 0x1e6091,
    style: 'lanterns',
  },
  cicadas: {
    grassA: 0x78963c,
    grassB: 0x6b8732,
    soil: 0x574429,
    treeA: 0x3b5c22,
    treeB: 0x4e752e,
    trunk: 0x4f371e,
    rock: 0x74857a,
    snow: 0xeaf2e1,
    shallow: 0x3bb5c9,
    deep: 0x196985,
    style: 'cicadas',
  },
  bertholdia: {
    grassA: 0x6da856,
    grassB: 0x5e9649,
    soil: 0x593a44,
    treeA: 0x7a2b46,
    treeB: 0x9c385a,
    trunk: 0x4d2a33,
    rock: 0x7c6f8a,
    snow: 0xfce7f3,
    shallow: 0x40b2d6,
    deep: 0x205d94,
    style: 'bertholdia',
  },
  longhorns: {
    grassA: 0x948f7c,
    grassB: 0x85806e,
    soil: 0x47413c,
    treeA: 0x445c3c,
    treeB: 0x57734d,
    trunk: 0x3d2e22,
    rock: 0x626b7a,
    snow: 0xe2e8f0,
    shallow: 0x449ec2,
    deep: 0x1f567d,
    style: 'longhorns',
  },
  steeze: {
    grassA: 0x2d7a47,
    grassB: 0x389457,
    soil: 0x243b2a,
    treeA: 0x1e5631,
    treeB: 0x2b6e3f,
    trunk: 0x4b3621,
    rock: 0xc2b280,
    snow: 0xf8fafc,
    shallow: 0x2a86a8,
    deep: 0x164a6e,
    style: 'steeze',
  },
  skaters: {
    grassA: 0x72d6cf,
    grassB: 0x62c4bd,
    soil: 0x3d5c63,
    treeA: 0x20948b,
    treeB: 0x32b5aa,
    trunk: 0x3f4e4f,
    rock: 0x76b4c7,
    snow: 0xe6ffff,
    shallow: 0x5ef2ff,
    deep: 0x1b96c4,
    style: 'skaters',
  },
  lice: {
    grassA: 0xd6c79c,
    grassB: 0xc7b88d,
    soil: 0x6e5942,
    treeA: 0x8a7d4a,
    treeB: 0xa3955a,
    trunk: 0x614b34,
    rock: 0x9e9585,
    snow: 0xfbf8ef,
    shallow: 0x58bdd4,
    deep: 0x287899,
    style: 'lice',
  },
  clearing: {
    grassA: 0x9c8256,
    grassB: 0x8c7349,
    soil: 0x543c24,
    treeA: 0x596b2b,
    treeB: 0x708538,
    trunk: 0x4a3119,
    rock: 0x857869,
    snow: 0xf5ebd6,
    shallow: 0x49adc2,
    deep: 0x216582,
    style: 'clearing',
  },
  grotto: {
    grassA: 0x3e638c,
    grassB: 0x34557a,
    soil: 0x202b45,
    treeA: 0x1d406e,
    treeB: 0x2a5791,
    trunk: 0x22273d,
    rock: 0x4b5e85,
    snow: 0xdbeafe,
    shallow: 0x3b82f6,
    deep: 0x172554,
    style: 'grotto',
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

export const CAP_NAMES = {
  ants: ['Shaft 4', 'Big Crumb', 'Breakroom', 'Picnic', 'Sugar Shack'],
  ironclads: ['Scrap Yard', 'Anvil', 'Hardhat', 'Tool Shed', 'Deep Quarry'],
  sticks: ['Thick Brush', 'Hollow Log', 'Moss Bank', 'Dry Twig', 'Tall Pine'],
  bombardiers: ['Dew Pond', 'Sulphur Pit', 'Hot Kettle', 'Fizz Creek', 'Shaft 9'],
  weevils: ['Flour Bin', 'Oat Silo', 'Cracker Box', 'Biscuit Tin', 'Dry Pantry'],
  cleanup: ['Old Dump', 'Grease Trap', 'Mulch Yard', 'Back Alley', 'Compost Bay'],
  picasso: ['Salon', 'Easel Hall', 'Red Frame', 'Paint Vat', 'Studio B'],
  globeheads: ['Horn Knob', 'Oak Gall', 'Bulb Yard', 'Odd Twig', 'Crown Sap'],
  diving: ['Deep End', 'Pier 3', 'Reef Dock', 'High Dive', 'Tide Pool'],
  caddis: ['Pebble Works', 'Slate Mill', 'Creek Bed', 'Grit Pit', 'Gravel Yard'],
  lacewings: ['Gauze Ward', 'Triage Tent', 'Mint Patch', 'Splint Shed', 'Clean Bed'],
  lanterns: ['Beacon Rock', 'Wick House', 'Glow Ridge', 'Torch Post', 'Spark Hall'],
  cicadas: ['Bark Choir', 'Husk Yard', 'July Oak', 'Shell Grove', 'Buzz Hollow'],
  bertholdia: ['Sonar Loft', 'Echo Barn', 'Static Post', 'Chirp Ridge', 'Moth Tower'],
  longhorns: ['Saw Pit', 'Timber Mill', 'Bore Yard', 'Lumber Shed', 'Chip Heap'],
  steeze: ['18th Green', 'Pro Shop', 'Back Nine', 'Poppy Hills', 'Black Horse'],
  skaters: ['Glass Pond', 'Surf Line', 'Flat Calm', 'Wake Point', 'Ripple'],
  lice: ['Warm Collar', 'Coop 4', 'Fluff Bed', 'Feather Hall', 'Roost'],
  clearing: ['Stump Yard', 'Bare Patch', 'Chewed Log', 'Flat Earth', 'Open Lot'],
  grotto: ['Damp Cave', 'Blue Drip', 'Dark Hollow', 'Spore Arch', 'Grotto'],
};

export const TOWN_NAMES = {
  ants: ['Crumbton', 'Pantry', 'Lunchbox', 'Ant Hill B', 'Tile 9', 'Snickers', 'West Mound', 'Overflow'],
  ironclads: ['Slag Heap', 'Billet', 'Bolt', 'Gravel Pit', 'Rivet', 'Sump', 'Ore Cart', 'Ditch'],
  sticks: ['Leaf Pile', 'Sapling', 'Backwoods', 'Stump', 'Bark', 'Shrub', 'Timber', 'Thicket'],
  bombardiers: ['Vent', 'Smokestack', 'Fizz', 'Brine', 'Stew', 'Sump Pump', 'Boil', 'Ashbank'],
  weevils: ['Grainery', 'Wheat', 'Bran', 'Rye', 'Snoutville', 'Mealworm', 'Cereal', 'Husk'],
  cleanup: ['Sweep', 'Bucket', 'Scrub', 'Rags', 'Mop Head', 'Drain', 'Trash Bin', 'Bin 4'],
  picasso: ['Sketch', 'Canvas', 'Plinth', 'Palette', 'Critic Row', 'Bust', 'Gouache', 'Gallery B'],
  globeheads: ['Knob', 'Bough', 'Stem', 'Leaf Node', 'Galls', 'Bump', 'Branch', 'Sprout'],
  diving: ['Buoy', 'Shoal', 'Eddy', 'Wake', 'Puddle', 'Jetty', 'Cove', 'Weir'],
  caddis: ['Shale', 'Flint', 'Grit', 'Mortar', 'Cobble', 'Silt', 'Bank', 'Quarry B'],
  lacewings: ['Bandage', 'Gauze', 'Salve', 'Poultice', 'Cot', 'Ward 2', 'Balm', 'Wing'],
  lanterns: ['Wick', 'Sconce', 'Oil Pot', 'Flint', 'Glimmer', 'Bulb', 'Matchbox', 'Spark'],
  cicadas: ['Husk', 'Chime', 'Drone', 'Trill', 'Molting', 'Brood II', 'Chirp', 'Hum'],
  bertholdia: ['Static', 'Ping', 'Noise', 'Click', 'Fuzz', 'Hiss', 'Scale', 'Chaff'],
  longhorns: ['Plank', 'Kerf', 'Sawdust', 'Splinter', 'Joint', 'Plane', 'Bore', 'Logjam'],
  steeze: ['Tee Box', 'Sand Trap', 'Fairway 4', 'Cart Path', 'Cold Plunge', 'Stall 4', 'Turn Dog', 'Putting Lab'],
  skaters: ['Film', 'Skim', 'Drift', 'Plash', 'Slick', 'Crest', 'Pool', 'Trough'],
  lice: ['Nook', 'Plume', 'Down', 'Quill', 'Seam', 'Bunk', 'Cot', 'Perch'],
  clearing: ['Mulch', 'Chip', 'Sod', 'Dirt', 'Flat', 'Scrape', 'Lawn', 'Dust'],
  grotto: ['Glow', 'Drip', 'Shadow', 'Silt', 'Ledge', 'Silk', 'Snare', 'Echo'],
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

const BAKED_SLICE_CACHE = new Map();

function decodeB64(b64, TypedArray) {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(b64, 'base64');
    return new TypedArray(buf.buffer, buf.byteOffset, buf.byteLength / TypedArray.BYTES_PER_ELEMENT);
  }
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TypedArray(bytes.buffer);
}

function getBakedSlices(id) {
  let slices = BAKED_SLICE_CACHE.get(id);
  if (slices) return slices;
  const entry = COLONIA_MESHES[id];
  if (!entry) throw new Error(`Unknown baked mesh: ${id}`);
  const verts = decodeB64(entry.v, Int16Array);
  const idx = decodeB64(entry.i, Uint16Array);
  slices = [];
  let cursor = 0;
  for (const [hex, triCount] of entry.m) {
    const count = triCount * 3;
    const pos = new Float32Array(count * 3);
    for (let k = 0; k < count; k++) {
      const vi = idx[cursor + k] * 3;
      pos[k * 3] = verts[vi] / COLONIA_Q;
      pos[k * 3 + 1] = verts[vi + 1] / COLONIA_Q;
      pos[k * 3 + 2] = verts[vi + 2] / COLONIA_Q;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    slices.push({ geo, hex });
    cursor += count;
  }
  BAKED_SLICE_CACHE.set(id, slices);
  return slices;
}

export function bakedBox(id) {
  return COLONIA_MESHES[id]?.box || [1, 1, 1];
}

export function bakedColors(id) {
  return COLONIA_MESHES[id]?.m || [];
}

/** Stamp a baked GLB model from coloniaMeshesData into parts (minY = 0, centered X/Z, facing +Z). */
export function stampMesh(parts, id, {
  x = 0, y = 0, z = 0,
  rx = 0, ry = 0, rz = 0,
  scale = 1, sx = 1, sy = 1, sz = 1,
  mapColor = null,
} = {}) {
  const slices = getBakedSlices(id);
  const ux = scale * sx;
  const uy = scale * sy;
  const uz = scale * sz;
  for (let i = 0; i < slices.length; i++) {
    const sl = slices[i];
    const col = mapColor ? mapColor(sl.hex, i, slices.length) : sl.hex;
    if (col === null || col === undefined) continue;
    const g = sl.geo.clone();
    if (ux !== 1 || uy !== 1 || uz !== 1) g.scale(ux, uy, uz);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    if (x || y || z) g.translate(x, y, z);
    parts.push([g, col]);
  }
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL4 = new THREE.CylinderGeometry(1, 1, 1, 4);
const CYL5 = new THREE.CylinderGeometry(1, 1, 1, 5);
const CYL6 = new THREE.CylinderGeometry(1, 1, 1, 6);
const CYL8 = new THREE.CylinderGeometry(1, 1, 1, 8);
const CONE4 = new THREE.ConeGeometry(1, 1, 4);
const CONE5 = new THREE.ConeGeometry(1, 1, 5);
const CONE6 = new THREE.ConeGeometry(1, 1, 6);
const CONE8 = new THREE.ConeGeometry(1, 1, 8);
const ICO0 = new THREE.IcosahedronGeometry(1, 0);
const DOD0 = new THREE.DodecahedronGeometry(1, 0);
const OCTA = new THREE.OctahedronGeometry(1, 0);
const DOME = new THREE.SphereGeometry(1, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.56);
const SPHERE_SOFT = new THREE.SphereGeometry(1, 10, 8);
const MTN_BASE = new THREE.CylinderGeometry(0.28, 1, 1, 5);
const MTN_SNOW = new THREE.CylinderGeometry(0.28, 0.56, 1, 5);

function addBox(parts, w, h, d, x, y, z, col, ry = 0, rx = 0, rz = 0) {
  parts.push([xf(BOX, x, y, z, rx, ry, rz, w, h, d), col]);
}

function addCone(parts, r, h, x, y, z, col, sides = 4, ry = 0, rx = 0, rz = 0) {
  const base = sides === 5 ? CONE5 : sides === 6 ? CONE6 : sides === 8 ? CONE8 : CONE4;
  parts.push([xf(base, x, y, z, rx, ry, rz, r, h, r), col]);
}

function addCyl(parts, r, h, x, y, z, col, sides = 6, ry = 0, rx = 0, rz = 0) {
  const base = sides === 4 ? CYL4 : sides === 5 ? CYL5 : sides === 8 ? CYL8 : CYL6;
  parts.push([xf(base, x, y, z, rx, ry, rz, r, h, r), col]);
}

function addDome(parts, rxS, ryS, rzS, x, y, z, col) {
  parts.push([xf(DOME, x, y, z, 0, 0, 0, rxS, ryS, rzS), col]);
}

export function mountainHeight(idx, hasBuilding = false) {
  return (0.42 + hash2(idx, 5, 13) * 0.12) * (hasBuilding ? 0.68 : 1);
}

// Ground-level Y for 1x1 tile perimeter frames so selection/cursor squares wrap around tiles instead of floating
export function tileFrameY(tile) {
  return tile?.t === 'water' && tile?.b !== 'bridge' ? -0.025 : 0.012;
}

const BUILD_MARKER_Y = {
  canopy: 0.46,
  kiln: 0.46,
  vent: 0.45,
  brood: 0.34,
  compost: 0.32,
  tap: 0.39,
  works: 0.39,
  garden: 0.37,
  granary: 0.45,
  midden: 0.33,
  gallery: 0.40,
  gall: 0.36,
  weir: 0.22,
  gravel: 0.30,
  aphidary: 0.32,
  lamproom: 0.42,
  twignursery: 0.30,
  scalestore: 0.34,
  sawmill: 0.34,
  buoy: 0.34,
  hostel: 0.42,
  larder: 0.44,
  snare: 0.39,
  mine: 0.44,
  stone: 0.38,
  port: 0.34,
  bridge: 0.16,
  temple: 0.38,
  foresttemple: 0.38,
  mtntemple: 0.38,
  watertemple: 0.34,
  market: 0.40,
  altar: 0.42,
  wisdom: 0.46,
  bazaar: 0.42,
  tomb: 0.44,
};

// Elevation-aware perch for move bullseyes so they sit atop mountains (+ any rock building), ruins, forests, bridges, and city courtyards
export function markerTransform(tile, mound = null, idx = 0) {
  if (!tile) return { ox: 0, oy: 0.04, oz: 0 };
  if (tile.t === 'water') {
    if (tile.b === 'bridge') return { ox: 0, oy: BUILD_MARKER_Y.bridge, oz: 0 };
    if (tile.ruin) return { ox: 0, oy: 0.34, oz: 0 };
    return { ox: 0, oy: (tile.b === 'port' || tile.b === 'buoy') ? 0.055 : (tile.b ? (BUILD_MARKER_Y[tile.b] ?? 0.14) : -0.015), oz: 0 };
  }
  if (mound) return { ox: 0.21, oy: (mound.wall ? 0.115 : 0.035) + 0.028, oz: 0.21 };
  if (tile.t === 'rock') return { ox: 0, oy: mountainHeight(idx, !!tile.b) + (tile.b ? (BUILD_MARKER_Y[tile.b] ?? 0.34) : 0.028), oz: 0 };
  if (tile.ruin) return { ox: 0, oy: 0.34, oz: 0 };
  if (tile.b) return { ox: 0, oy: BUILD_MARKER_Y[tile.b] ?? 0.28, oz: 0 };
  if (tile.t === 'forest') return { ox: 0, oy: 0.22, oz: 0 };
  return { ox: 0, oy: 0.042, oz: 0 };
}

// Builds either a full 1x1 perimeter frame (cornerLen <= 0) or 4 corner brackets (cornerLen > 0)
export function buildTileFrameGeometry({ outer = 0.495, band = 0.062, height = 0.036, cornerLen = 0 } = {}) {
  const segs = [];
  const y = height / 2;
  const pushBox = (w, h, d, x, py, z) => {
    const g = xf(BOX, x, py, z, 0, 0, 0, w, h, d);
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (nonIdx !== g) g.dispose();
    if (nonIdx.getAttribute('uv')) nonIdx.deleteAttribute('uv');
    if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
    segs.push(nonIdx);
  };

  if (cornerLen <= 0) {
    const side = Math.max(0.02, (outer - band) * 2);
    pushBox(outer * 2, height, band, 0, y, outer - band / 2);
    pushBox(outer * 2, height, band, 0, y, -(outer - band / 2));
    pushBox(band, height, side, outer - band / 2, y, 0);
    pushBox(band, height, side, -(outer - band / 2), y, 0);
  } else {
    const armZ = Math.max(0.01, cornerLen - band);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        pushBox(cornerLen, height, band, sx * (outer - cornerLen / 2), y, sz * (outer - band / 2));
        pushBox(band, height, armZ, sx * (outer - band / 2), y, sz * (outer - band - armZ / 2));
      }
    }
  }

  const merged = mergeGeometries(segs, false);
  for (const s of segs) s.dispose();
  merged.computeBoundingSphere();
  return merged;
}

// Where a unit stands on a tile so it perches clearly on the front-right courtyard of cities, atop mountains, or on bridges
export function unitStandTransform(tile, mound, idx, isRaft = false) {
  if (!tile) return { ox: 0, oy: 0, oz: 0 };
  if (tile.t === 'water') return { ox: 0, oy: tile.b === 'bridge' && !isRaft ? 0.055 : -0.05, oz: 0 };
  if (mound && !isRaft) return { ox: 0.21, oy: mound.wall ? 0.115 : 0.035, oz: 0.21 };
  if (tile.t === 'rock' && !isRaft) {
    return { ox: 0, oy: mountainHeight(idx, !!tile.b), oz: 0 };
  }
  return { ox: 0, oy: 0, oz: 0 };
}

export function citySignature(m, tile, ownerColor = '') {
  if (!m || !tile) return '';
  return `${m.owner}:${ownerColor}:${m.cap >= 0 ? 1 : 0}:${m.level}:${m.wall ? 1 : 0}:${m.shop ? 1 : 0}:${m.parks || 0}:${m.embassies?.length || 0}:${tile.c || ''}`;
}

const mixA = new THREE.Color();
const mixB = new THREE.Color();
function mixHexRgb(a, b, t = 0.5) {
  mixA.set(a);
  mixB.set(b);
  return mixA.lerp(mixB, t).getHex();
}

function mapTreeColor(cli, i) {
  const leaf = i % 2 === 0 ? cli.treeA : cli.treeB;
  return (hex) => ((hex & 0xff) >= ((hex >> 16) & 0xff) ? leaf : cli.trunk);
}

export const MOUND_STYLE = {
  ants: 'anthill', weevils: 'anthill', cleanup: 'anthill', lice: 'anthill',
  sticks: 'timber', globeheads: 'timber', lacewings: 'timber', cicadas: 'timber', bertholdia: 'timber', clearing: 'timber',
  ironclads: 'carapace', caddis: 'carapace', longhorns: 'carapace', bombardiers: 'carapace',
  diving: 'aquatic', skaters: 'aquatic',
  grotto: 'grotto', lanterns: 'grotto',
  picasso: 'atelier',
  steeze: 'monolith',
};

// Sculpted bug-architecture mounds with strict back-left footprint so front-right garrison court (0.21, 0.21) never clips
export function buildCityGroup(m, tribe = 'ants', ownerIdx = null, mats = null, ownerColor = null) {
  const group = new THREE.Group();
  group.name = `city-${m.x}-${m.y}`;
  const parts = [];

  const accent = ownerColor || (ownerIdx != null && ownerIdx >= 0 ? COLORS[ownerIdx % COLORS.length] : '#94a3b8');
  const accentHex = new THREE.Color(accent).getHex();
  const accentDark = new THREE.Color(accent).multiplyScalar(0.72).getHex();
  const style = MOUND_STYLE[tribe] || 'anthill';
  const cli = CLIMATE_3D[tribe] || CLIMATE_3D.ants;
  const gold = 0xf8c630;
  const lvl = Math.max(1, m.level || 1);

  const pal = style === 'anthill'
    ? { base: 0x7a4f2d, wall: 0x9c6b3d, alt: 0xb9834e, roof: accentHex, trim: 0x451a03, light: 0xfde68a }
    : style === 'timber'
      ? { base: 0x4d341f, wall: 0x6b4728, alt: 0x855a34, roof: cli.treeB, trim: accentHex, light: 0xd9f99d }
      : style === 'carapace'
        ? { base: 0x475569, wall: 0x64748b, alt: 0x94a3b8, roof: accentHex, trim: 0x1e293b, light: 0xfef08a }
        : style === 'aquatic'
          ? { base: 0x3f4e4f, wall: 0x8d5f35, alt: 0xd6d3d1, roof: accentHex, trim: 0x155e75, light: 0x67e8f9 }
          : style === 'grotto'
            ? { base: 0x334155, wall: 0x4b5e85, alt: 0x64748b, roof: tribe === 'lanterns' ? 0xf59e0b : 0x38bdf8, trim: accentHex, light: tribe === 'lanterns' ? 0xfef08a : 0x67e8f9 }
            : style === 'atelier'
              ? { base: 0x9d86a8, wall: 0xf1f5f9, alt: 0xffe4f2, roof: accentHex, trim: 0xd6457f, light: 0xfde047 }
              : style === 'monolith'
                ? { base: 0x2d7a47, wall: 0xf1f5f9, alt: 0x389457, roof: accentHex, trim: 0x1e293b, light: 0xfef08a }
                : { base: 0x334155, wall: 0x475569, alt: 0x64748b, roof: accentHex, trim: 0x1e293b, light: 0xfef08a };

  const baseY = m.wall ? 0.11 : 0.032;
  if (m.wall) {
    addBox(parts, 0.86, 0.075, 0.86, 0, 0.0375, 0, pal.base);
    addBox(parts, 0.78, 0.04, 0.78, 0, 0.095, 0, pal.wall);
  } else {
    const plinthSize = [0.64, 0.68, 0.72, 0.76, 0.8][Math.min(4, lvl - 1)];
    if (style === 'aquatic') {
      addBox(parts, plinthSize, 0.028, plinthSize, 0, 0.014, 0, pal.wall);
      for (const [sx, sz] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]]) {
        addCyl(parts, 0.026, 0.055, sx, -0.01, sz, pal.base, 6);
      }
    } else {
      addBox(parts, plinthSize, 0.032, plinthSize, 0, 0.016, 0, pal.base);
    }
    if (lvl >= 3) {
      addBox(parts, 0.4, 0.022, 0.36, -0.2, 0.038, -0.2, pal.wall);
    }
  }

  const lvlExtra = Math.min(3, Math.max(0, lvl - 5));
  const keepScale = 0.36 + Math.min(4, lvl - 1) * 0.042 + lvlExtra * 0.02;
  const wingScale = 0.22 + Math.min(4, lvl - 1) * 0.022;

  // All structures placed in non-overlapping back-left slots keeping >=0.30 clearance from (0.21, 0.21)
  const isCap = m.cap >= 0 && m.owner >= 0;
  const nodes = [
    { kind: 'keep', x: -0.17, z: -0.18, s: keepScale, flag: lvl >= 2 || isCap, crown: isCap },
    { kind: 'wing', x: -0.29, z: 0.02, s: wingScale, ry: 0.4 },
  ];
  if (lvl >= 2) {
    nodes.push({ kind: 'wing', x: 0.09, z: -0.27, s: wingScale * 1.05, ry: -0.35 });
    nodes.push({ kind: 'sub', x: -0.29, z: -0.14, s: wingScale * 0.92, ry: 0.2 });
  }
  if (lvl >= 3) {
    nodes.push({ kind: 'spire', x: -0.07, z: -0.3, s: wingScale * 1.08, ry: 0.5 });
  }
  if (lvl >= 4) {
    nodes.push({ kind: 'wing', x: 0.23, z: -0.28, s: wingScale * 1.05, ry: -0.6 });
    nodes.push({ kind: 'spire', x: -0.18, z: -0.29, s: wingScale * 1.12, ry: 0.1 });
  }
  if (lvl >= 5) {
    nodes.push({ kind: 'sub', x: -0.29, z: 0.17, s: wingScale * 1.02, ry: 0.8 });
    nodes.push({ kind: 'spire', x: 0.05, z: -0.32, s: wingScale * 1.16, ry: -0.2 });
  }

  const recolorCastle = (colBase, colRoof) => (hex, i, n) => {
    const r = (hex >> 16) & 255;
    const b = hex & 255;
    if (b > r + 25) return colRoof;
    return i >= n - 2 ? pal.base : colBase;
  };

  for (let i = 0; i < nodes.length; i++) {
    const nd = nodes[i];
    const bodyCol = i % 2 === 0 ? pal.wall : pal.alt;
    const nodeStartIdx = parts.length;
    if (style === 'anthill') {
      const id = nd.kind === 'wing' ? 'mound_brood' : nd.kind === 'sub' ? 'mound_cocoon' : 'mound_termite';
      const sc = nd.kind === 'wing' ? nd.s * 0.82 : nd.s;
      stampMesh(parts, id, {
        x: nd.x,
        y: baseY,
        z: nd.z,
        ry: nd.ry || 0,
        scale: sc,
        sy: nd.kind === 'keep' ? 1.18 : 1.05,
        mapColor: (hex, idx, n) => (idx === n - 1 ? accentHex : mixHexRgb(hex, bodyCol, 0.45)),
      });
    } else if (style === 'timber') {
      const id = nd.kind === 'keep' ? 'bldg_mushroom_hut' : nd.kind === 'spire' ? 'mound_wasp' : 'mound_beehive';
      stampMesh(parts, id, {
        x: nd.x,
        y: baseY,
        z: nd.z,
        ry: nd.ry || 0,
        scale: nd.s * (nd.kind === 'keep' ? 0.92 : 0.85),
        mapColor: (hex, idx) => (idx === 0 ? pal.roof : mixHexRgb(hex, bodyCol, 0.35)),
      });
    } else if (style === 'carapace') {
      const id = nd.kind === 'keep' ? 'bldg_castle' : 'bldg_tower';
      stampMesh(parts, id, {
        x: nd.x,
        y: baseY,
        z: nd.z,
        ry: nd.ry || 0,
        scale: nd.s * (nd.kind === 'keep' ? 0.95 : 0.88),
        mapColor: recolorCastle(bodyCol, accentHex),
      });
    } else if (style === 'aquatic') {
      const id = nd.kind === 'keep' ? 'bldg_tower' : nd.kind === 'sub' ? 'bldg_dock' : 'mound_beehive';
      stampMesh(parts, id, {
        x: nd.x,
        y: baseY,
        z: nd.z,
        ry: nd.ry || 0,
        scale: nd.s * 0.88,
        mapColor: id === 'bldg_tower' ? recolorCastle(pal.alt, accentHex) : (hex, idx) => (idx === 0 ? accentHex : hex),
      });
    } else if (style === 'grotto') {
      const id = nd.kind === 'keep' ? 'prop_crystal_col' : nd.kind === 'spire' ? 'prop_crystal' : 'prop_mushroom_glow';
      stampMesh(parts, id, {
        x: nd.x,
        y: baseY,
        z: nd.z,
        ry: nd.ry || 0,
        scale: nd.s * (nd.kind === 'keep' ? 1.05 : 0.92),
        mapColor: (hex, idx) => {
          if (idx === 0) return pal.roof;
          if (idx === 1) return tribe === 'lanterns' ? 0xfbbf24 : accentHex;
          return mixHexRgb(hex, pal.wall, 0.55);
        },
      });
    } else if (style === 'monolith') {
      // Pro Shop clubhouse + putting-green motif in back-left
      const id = nd.kind === 'keep' ? 'bldg_market' : 'bldg_tower';
      stampMesh(parts, id, {
        x: nd.x,
        y: baseY,
        z: nd.z,
        ry: nd.ry || 0,
        scale: nd.s * (nd.kind === 'keep' ? 0.94 : 0.86),
        mapColor: recolorCastle(i % 2 === 0 ? 0xf8fafc : 0xe2e8f0, accentHex),
      });
    } else {
      // Atelier (Picasso): crisp cubist studio pavilion & painted towers
      const id = nd.kind === 'keep' ? 'bldg_market' : 'bldg_tower';
      stampMesh(parts, id, {
        x: nd.x,
        y: baseY,
        z: nd.z,
        ry: nd.ry || 0.25,
        scale: nd.s * (nd.kind === 'keep' ? 0.96 : 0.88),
        mapColor: recolorCastle(i % 2 === 0 ? 0xf8fafc : 0xffe4f2, accentHex),
      });
    }

    if (nd.flag) {
      let keepTopY = baseY + nd.s * 0.6;
      for (let pi = nodeStartIdx; pi < parts.length; pi++) {
        const pAttr = parts[pi][0]?.getAttribute('position');
        if (!pAttr) continue;
        for (let vi = 0; vi < pAttr.count; vi++) {
          const py = pAttr.getY(vi);
          if (py > keepTopY) keepTopY = py;
        }
      }
      const poleY = keepTopY - 0.015;
      if (nd.crown) {
        addCyl(parts, 0.014, 0.2, nd.x, poleY + 0.1, nd.z, gold, 6);
        addBox(parts, 0.125, 0.065, 0.016, nd.x + 0.06, poleY + 0.145, nd.z, accentHex);
        addCyl(parts, 0.032, 0.03, nd.x, poleY + 0.215, nd.z, gold, 6);
        parts.push([xf(OCTA, nd.x, poleY + 0.255, nd.z, 0, 0, 0, 0.028, 0.034, 0.028), gold]);
      } else {
        addCyl(parts, 0.011, 0.11, nd.x, poleY + 0.055, nd.z, 0x5c3a1d, 4);
        addBox(parts, 0.085, 0.045, 0.014, nd.x + 0.04, poleY + 0.09, nd.z, accentHex);
      }
    }
  }

  // Framing tree outside all mound & courtyard slots
  stampMesh(parts, 'tree_cone', {
    x: -0.33,
    y: baseY,
    z: -0.06,
    scale: 0.15,
    mapColor: mapTreeColor(cli, 0),
  });

  if (m.wall) {
    // Fortified outer parapet leaving front-right courtyard opening (x > -0.04 && z > -0.04) clear even for Giants
    const wy = 0.095;
    const wh = 0.125;
    const rCol = pal.wall;
    const bCol = accentDark;
    addBox(parts, 0.84, wh, 0.055, 0, wy + wh / 2, -0.4, rCol);
    addBox(parts, 0.055, wh, 0.84, -0.4, wy + wh / 2, 0, rCol);
    addBox(parts, 0.055, wh, 0.31, 0.4, wy + wh / 2, -0.245, rCol);
    addBox(parts, 0.31, wh, 0.055, -0.245, wy + wh / 2, 0.4, rCol);
    for (const [cx, cz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, -0.075], [-0.075, 0.4]]) {
      addBox(parts, 0.09, wh + 0.045, 0.09, cx, wy + (wh + 0.045) / 2, cz, bCol);
    }
  }

  if (m.shop) {
    stampMesh(parts, 'bldg_smelter', {
      x: -0.29,
      y: baseY,
      z: -0.29,
      scale: 0.2,
      mapColor: recolorCastle(0xc78942, gold),
    });
  }

  const parkCount = Math.min(3, m.parks || 0);
  const parkSpots = [[0.31, -0.14], [-0.15, 0.29], [-0.3, 0.3]];
  for (let i = 0; i < parkCount; i++) {
    const [px, pz] = parkSpots[i];
    stampMesh(parts, 'prop_obelisk', {
      x: px,
      y: baseY,
      z: pz,
      scale: 0.21,
      mapColor: (hex, idx) => (idx === 0 ? gold : 0x94a3b8),
    });
  }

  if (m.embassies?.length) {
    stampMesh(parts, 'bldg_market', {
      x: 0.28,
      y: baseY,
      z: -0.32,
      scale: 0.18,
      mapColor: recolorCastle(0xf8fafc, gold),
    });
  }

  if (style === 'monolith') {
    // Unconditional back-left putting green, pin flag, and STEEZE's lavender golf ball (clear of courtyard)
    addCyl(parts, 0.09, 0.008, -0.04, baseY + 0.004, -0.14, 0x15803d, 10);
    addCyl(parts, 0.009, 0.24, -0.02, baseY + 0.12, -0.15, 0xf8fafc, 6);
    addBox(parts, 0.075, 0.045, 0.012, 0.018, baseY + 0.21, -0.15, accentHex);
    addDome(parts, 0.022, 0.024, 0.022, -0.06, baseY + 0.008, -0.11, 0xb9a0e8);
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

function addTreeShape(parts, cli, wx, wz, th, tr, i) {
  const st = cli.style;
  if (st === 'grotto' || st === 'lanterns') {
    const mushroomCol = i % 2 === 0 ? cli.treeA : cli.treeB;
    stampMesh(parts, 'prop_mushroom_glow', {
      x: wx,
      y: 0,
      z: wz,
      ry: i * 0.9,
      scale: th * 1.02,
      sx: 1.1,
      sz: 1.1,
      mapColor: (hex, idx) => (idx === 0 ? mushroomCol : idx === 1 ? cli.snow : cli.trunk),
    });
    return;
  }
  const treeId = st === 'diving' || st === 'skaters'
    ? 'tree_palm'
    : st === 'picasso'
      ? 'tree_cone'
      : (st === 'sticks' || st === 'cicadas' || st === 'bertholdia' || st === 'clearing' || st === 'weevils' || st === 'cleanup')
        ? 'tree_oak'
        : (st === 'ironclads' && i % 2 === 0 ? 'tree_oak' : 'tree_pine');
  const scale = treeId === 'tree_palm' ? th * 0.95 : th * 1.12;
  stampMesh(parts, treeId, {
    x: wx,
    y: 0,
    z: wz,
    ry: i * 0.85,
    scale,
    sx: 0.92 + tr * 2.5,
    sz: 0.92 + tr * 2.5,
    mapColor: mapTreeColor(cli, i),
  });
}

function addForest(parts, cli, x, z, seed, opts = true) {
  const { dense = true, hasAphids = false, hasRoad = false } = typeof opts === 'boolean' ? { dense: opts } : (opts || {});

  if (hasAphids) {
    // Frame the outer rim so the sunlit clearing showcases sculpted wild aphids
    const rim = [
      [-0.31, -0.28, 0.25, 0.06],
      [0.3, -0.29, 0.24, 0.06],
      [-0.34, 0.18, 0.21, 0.05],
      [0.34, 0.16, 0.22, 0.05],
    ];
    rim.forEach(([ox, oz, th, tr], i) => {
      addTreeShape(parts, cli, x + ox, z + oz, th, tr, i);
    });
    return;
  }

  const count = dense ? 6 : 4;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + hash2(seed + i, 1, 7) * 0.55;
    const rad = dense ? 0.21 + hash2(seed + i, 2, 11) * 0.14 : 0.26 + hash2(seed + i, 2, 11) * 0.07;
    let ox = Math.cos(a) * rad;
    let oz = Math.sin(a) * rad;
    if (hasRoad && Math.hypot(ox, oz) < 0.24) {
      const sc = 0.26 / Math.max(0.05, Math.hypot(ox, oz));
      ox *= sc;
      oz *= sc;
    }
    const th = 0.2 + hash2(seed + i, 3, 19) * 0.1;
    const tr = 0.04 + hash2(seed + i, 4, 29) * 0.025;
    addTreeShape(parts, cli, x + ox, z + oz, th, tr, i);
  }
  if (dense && !hasRoad) {
    stampMesh(parts, 'prop_log', {
      x: x + 0.03,
      y: 0,
      z: z + 0.14,
      ry: 0.45,
      scale: 0.22,
      mapColor: () => cli.trunk,
    });
  }
}

function addResource(parts, res, x, z, climate = null) {
  if (res === 'crumb') {
    if (climate === 'steeze') {
      // Porcelain plate of chicken fingers + ketchup cup (the only dish STEEZE will touch)
      addCyl(parts, 0.18, 0.02, x, 0.01, z, 0xf8fafc, 12);
      addCyl(parts, 0.14, 0.012, x, 0.022, z, 0xe2e8f0, 10);
      addBox(parts, 0.14, 0.036, 0.044, x - 0.02, 0.042, z - 0.04, 0xd97706);
      addBox(parts, 0.135, 0.036, 0.044, x - 0.01, 0.042, z + 0.02, 0xf59e0b);
      addBox(parts, 0.125, 0.036, 0.042, x + 0.01, 0.072, z - 0.01, 0xea580c);
      addCyl(parts, 0.036, 0.026, x + 0.09, 0.034, z + 0.06, 0xf8fafc, 8);
      addCyl(parts, 0.026, 0.012, x + 0.09, 0.044, z + 0.06, 0xdc2626, 8);
      return;
    }
    // Sculpted pastry crumbs & wild blackberry treat on a leaf platter
    addCyl(parts, 0.17, 0.018, x, 0.009, z, 0x5c3e24, 8);
    stampMesh(parts, 'prop_croissant', { x: x - 0.07, y: 0.018, z: z + 0.05, ry: 0.5, scale: 0.2 });
    stampMesh(parts, 'prop_berry', { x: x + 0.09, y: 0.018, z: z - 0.05, ry: -0.4, scale: 0.16 });
  } else if (res === 'aphid') {
    // Broad emerald host leaves topped with 3 sculpted golden-amber honeydew aphids
    addBox(parts, 0.28, 0.02, 0.2, x - 0.05, 0.015, z + 0.05, 0x22a84a, 0.35);
    addBox(parts, 0.26, 0.02, 0.18, x + 0.06, 0.018, z - 0.04, 0x2ecc71, -0.45);
    const bugs = [
      [-0.12, 0.08, 0.3, 0xff9f1c, 0x78350f],
      [0.12, 0.04, -0.5, 0xffb703, 0x78350f],
      [-0.01, -0.09, 0.9, 0xfacc15, 0x713f12],
    ];
    for (const [ox, oz, ry, col, legCol] of bugs) {
      stampMesh(parts, 'bug_aphid', {
        x: x + ox,
        y: 0.024,
        z: z + oz,
        ry,
        scale: 0.16,
        mapColor: (hex, idx) => (idx === 0 ? col : idx === 1 ? 0xfff6a1 : legCol),
      });
    }
  } else if (res === 'fish') {
    addCyl(parts, 0.19, 0.014, x, -0.052, z, 0xc7f4ff, 8);
    addCyl(parts, 0.11, 0.016, x, -0.044, z, 0xe0f2fe, 8);
    stampMesh(parts, 'prop_fish', {
      x: x - 0.04,
      y: -0.045,
      z: z + 0.02,
      ry: 0.55,
      rz: 0.35,
      scale: 0.22,
      mapColor: (hex, idx) => (idx % 2 === 0 ? 0x38bdf8 : 0xfb923c),
    });
    stampMesh(parts, 'prop_fish', {
      x: x + 0.07,
      y: -0.052,
      z: z - 0.04,
      ry: -0.7,
      rz: 0.2,
      scale: 0.17,
      mapColor: (hex, idx) => (idx % 2 === 0 ? 0x7dd3fc : 0xfde047),
    });
  } else if (res === 'amber') {
    // Gleaming sunken fossilized amber pearl resting on a coral-shell cradle
    addCyl(parts, 0.18, 0.016, x, -0.046, z, 0x94a3b8, 8);
    addDome(parts, 0.11, 0.045, 0.11, x, -0.04, z, 0xd97706);
    parts.push([xf(OCTA, x, 0.02, z, 0.3, 0.5, 0, 0.085, 0.095, 0.085), 0xfbbf24]);
    parts.push([xf(ICO0, x + 0.07, -0.02, z + 0.05, 0, 0, 0, 0.036, 0.036, 0.036), 0xfef08a]);
  } else if (res === 'quartz') {
    addCyl(parts, 0.2, 0.036, x, 0.018, z + 0.12, 0x64748b, 6);
    stampMesh(parts, 'prop_crystal', {
      x,
      y: 0.032,
      z: z + 0.12,
      scale: 0.34,
      mapColor: (hex, idx) => ([0xe879f9, 0x6cecff, 0xc084fc, 0xf0abfc][idx % 4]),
    });
  }
}

export function addBuildingMeshParts(parts, b, x, z, ownerIdx, seed, dir = 'ew', ownerColor = null) {
  const accent = ownerColor || (ownerIdx != null && ownerIdx >= 0 ? COLORS[ownerIdx % COLORS.length] : '#f59e0b');
  const accentHex = new THREE.Color(accent).getHex();
  // Rock buildings perch flush atop the truncated mountain peak instead of sinking at y=0.25
  const my = mountainHeight(seed, true) - 0.004;
  const recolorBldg = (wallCol, roofCol) => (hex, idx, n) => {
    const r = (hex >> 16) & 255;
    const bl = hex & 255;
    if (bl > r + 25) return roofCol;
    return idx >= n - 2 ? 0x64748b : wallCol;
  };

  if (b === 'garden') {
    addBox(parts, 0.62, 0.038, 0.62, x, 0.019, z, 0x5c3e24);
    addBox(parts, 0.5, 0.025, 0.5, x, 0.044, z, 0x3b2a19);
    stampMesh(parts, 'prop_mushroom_clust', {
      x: x - 0.08,
      y: 0.054,
      z: z - 0.04,
      scale: 0.3,
      mapColor: (hex, idx) => (idx % 3 === 0 ? 0x9b5de5 : idx % 3 === 1 ? 0xf15bb5 : 0xf4ecd8),
    });
    stampMesh(parts, 'prop_mushroom_glow', {
      x: x + 0.14,
      y: 0.054,
      z: z + 0.11,
      scale: 0.24,
      mapColor: (hex, idx) => (idx === 0 ? 0xfee440 : 0xf4ecd8),
    });
  } else if (b === 'tap') {
    addBox(parts, 0.56, 0.03, 0.52, x, 0.015, z, 0x4d341f);
    stampMesh(parts, 'tree_oak', {
      x: x - 0.08,
      y: 0.028,
      z: z - 0.05,
      scale: 0.34,
      mapColor: (hex) => ((hex & 0xff) >= ((hex >> 16) & 0xff) ? 0x1ea838 : 0x724923),
    });
    addCyl(parts, 0.075, 0.115, x + 0.14, 0.08, z + 0.11, 0xbd7a2c, 6);
    addCyl(parts, 0.082, 0.02, x + 0.14, 0.125, z + 0.11, 0x475569, 6);
    addBox(parts, 0.12, 0.026, 0.026, x + 0.04, 0.115, z + 0.04, 0xffc633, -0.7);
  } else if (b === 'mine') {
    addBox(parts, 0.44, 0.032, 0.42, x, my + 0.016, z, 0x6b4728);
    stampMesh(parts, 'bldg_headframe', {
      x: x - 0.03,
      y: my + 0.03,
      z: z - 0.02,
      scale: 0.38,
      mapColor: (hex, idx) => (idx === 0 ? 0x92400e : hex),
    });
    stampMesh(parts, 'prop_crystal', {
      x: x + 0.11,
      y: my + 0.03,
      z: z + 0.1,
      scale: 0.16,
      mapColor: (hex, idx) => (idx % 2 === 0 ? 0xe879f9 : 0x6cecff),
    });
  } else if (b === 'port') {
    stampMesh(parts, 'bldg_dock', { x, y: -0.055, z, scale: 0.62 });
    addCyl(parts, 0.02, 0.3, x + 0.18, 0.16, z - 0.12, 0x5c3a1d, 6);
    addBox(parts, 0.15, 0.095, 0.02, x + 0.11, 0.26, z - 0.12, accentHex);
  } else if (b === 'bridge') {
    const ns = dir === 'ns';
    // Masonry piers + arched timber plank deck + team-trimmed side rails fitting inside 1x1 tile
    for (const [px, pz] of ns ? [[-0.2, -0.34], [0.2, -0.34], [-0.2, 0.34], [0.2, 0.34]] : [[-0.34, -0.2], [-0.34, 0.2], [0.34, -0.2], [0.34, 0.2]]) {
      addBox(parts, 0.08, 0.14, 0.08, x + px, -0.02, z + pz, 0x475569);
    }
    addBox(parts, ns ? 0.44 : 0.9, 0.04, ns ? 0.9 : 0.44, x, 0.03, z, 0x78350f);
    addBox(parts, ns ? 0.36 : 0.88, 0.035, ns ? 0.88 : 0.36, x, 0.055, z, 0xd6a670);
    for (const sgn of [-1, 1]) {
      addBox(parts, ns ? 0.045 : 0.88, 0.065, ns ? 0.88 : 0.045, x + (ns ? sgn * 0.2 : 0), 0.085, z + (ns ? 0 : sgn * 0.2), accentHex);
    }
  } else if (b === 'compost') {
    addBox(parts, 0.56, 0.045, 0.56, x, 0.022, z, 0x6c4c29);
    for (const [px, pz, w, d] of [[0, 0.24, 0.5, 0.045], [0, -0.24, 0.5, 0.045], [-0.24, 0, 0.045, 0.5], [0.24, 0, 0.045, 0.5]]) {
      addBox(parts, w, 0.1, d, x + px, 0.085, z + pz, 0x854d0e);
    }
    addDome(parts, 0.21, 0.17, 0.21, x, 0.045, z, 0x4f772d);
    stampMesh(parts, 'prop_mushroom_clust', { x: x + 0.04, y: 0.14, z, scale: 0.16 });
  } else if (b === 'works') {
    addBox(parts, 0.58, 0.035, 0.52, x, 0.017, z, 0x7c5832);
    stampMesh(parts, 'bldg_mill', {
      x: x - 0.05,
      y: 0.032,
      z: z - 0.02,
      scale: 0.44,
      mapColor: recolorBldg(0xd98a2b, 0xffca3a),
    });
    addCyl(parts, 0.085, 0.14, x + 0.17, 0.1, z + 0.12, 0xfbbf24, 6);
  } else if (b === 'kiln') {
    addBox(parts, 0.56, 0.038, 0.54, x, 0.019, z, 0x57534e);
    stampMesh(parts, 'bldg_kiln', {
      x,
      y: 0.036,
      z,
      scale: 0.4,
      mapColor: (hex, idx) => (idx === 2 ? 0xff922b : hex),
    });
  } else if (b === 'brood') {
    addCyl(parts, 0.28, 0.036, x, 0.018, z, 0x7c2d12, 8);
    stampMesh(parts, 'mound_brood', {
      x: x - 0.03,
      y: 0.034,
      z: z - 0.02,
      scale: 0.42,
      mapColor: (hex, idx) => (idx === 0 ? 0xd97706 : hex),
    });
    stampMesh(parts, 'mound_cocoon', { x: x + 0.14, y: 0.034, z: z + 0.12, ry: 0.5, scale: 0.18, mapColor: () => 0xfde68a });
    stampMesh(parts, 'mound_cocoon', { x: x - 0.14, y: 0.034, z: z + 0.15, ry: -0.3, scale: 0.16, mapColor: () => 0xfbbf24 });
  } else if (b === 'stone') {
    addBox(parts, 0.46, 0.036, 0.46, x, my + 0.018, z, 0x64748b);
    stampMesh(parts, 'bldg_castle', {
      x,
      y: my + 0.034,
      z,
      scale: 0.42,
      mapColor: recolorBldg(0xcbd5e1, accentHex),
    });
  } else if (b === 'canopy') {
    addForest(parts, CLIMATE_3D.sticks, x, z, seed, false);
    addBox(parts, 0.44, 0.036, 0.44, x, 0.14, z, 0xa1622e);
    stampMesh(parts, 'bldg_mushroom_hut', {
      x,
      y: 0.156,
      z,
      scale: 0.3,
      mapColor: (hex, idx) => (idx === 0 ? 0x22c55e : hex),
    });
  } else if (b === 'vent') {
    addCyl(parts, 0.28, 0.036, x, 0.018, z, 0x44403c, 8);
    stampMesh(parts, 'mound_termite', {
      x: x - 0.03,
      y: 0.034,
      z: z - 0.02,
      scale: 0.4,
      mapColor: (hex, idx) => (idx === 0 ? 0xca8a04 : idx === 2 ? 0xfef08a : 0x57534e),
    });
    addCyl(parts, 0.06, 0.13, x + 0.16, 0.09, z + 0.12, 0xf59e0b, 6);
  } else if (b === 'granary') {
    addBox(parts, 0.48, 0.034, 0.46, x, 0.017, z, 0x78350f);
    stampMesh(parts, 'bldg_granary', {
      x: x - 0.02,
      y: 0.032,
      z,
      scale: 0.4,
    });
    stampMesh(parts, 'prop_croissant', { x: x + 0.16, y: 0.032, z: z + 0.12, ry: 0.4, scale: 0.14 });
  } else if (b === 'midden') {
    addBox(parts, 0.56, 0.04, 0.56, x, 0.02, z, 0x5c3e24);
    addDome(parts, 0.2, 0.15, 0.2, x - 0.04, 0.04, z - 0.02, 0x6b4c2e);
    stampMesh(parts, 'prop_log', { x: x + 0.05, y: 0.04, z: z + 0.13, ry: 0.45, scale: 0.28 });
    stampMesh(parts, 'prop_mushroom_clust', { x: x + 0.06, y: 0.11, z: z - 0.03, scale: 0.2 });
  } else if (b === 'gallery') {
    addBox(parts, 0.6, 0.045, 0.56, x, 0.022, z, 0xe2e8f0);
    stampMesh(parts, 'bldg_market', {
      x: x - 0.05,
      y: 0.044,
      z: z - 0.04,
      scale: 0.4,
      mapColor: recolorBldg(0xf8fafc, 0xd6457f),
    });
    stampMesh(parts, 'prop_obelisk', {
      x: x + 0.17,
      y: 0.044,
      z: z + 0.13,
      scale: 0.24,
      mapColor: (hex, idx) => (idx === 0 ? 0xfde047 : 0x94a3b8),
    });
  } else if (b === 'gall') {
    addBox(parts, 0.48, 0.036, 0.48, x, 0.018, z, 0x55361d);
    stampMesh(parts, 'prop_stump', { x, y: 0.034, z, scale: 0.22, mapColor: () => 0x6b4423 });
    stampMesh(parts, 'mound_wasp', { x: x - 0.08, y: 0.07, z: z + 0.04, scale: 0.22, mapColor: () => 0xa855f7 });
    stampMesh(parts, 'mound_beehive', { x: x + 0.1, y: 0.06, z: z - 0.05, scale: 0.2, mapColor: () => 0xfbbf24 });
  } else if (b === 'weir') {
    for (const [ox, oz, ry] of [[-0.15, 0, 0.45], [0.15, 0, -0.45]]) {
      addBox(parts, 0.05, 0.16, 0.46, x + ox, 0.01, z + oz, 0x8d5f35, ry);
    }
    stampMesh(parts, 'mound_beehive', { x, y: -0.02, z: z - 0.1, scale: 0.2, mapColor: () => 0xd97706 });
    stampMesh(parts, 'prop_fish', { x, y: 0.02, z: z + 0.09, ry: 0.3, scale: 0.18, mapColor: () => 0x38bdf8 });
  } else if (b === 'gravel') {
    addBox(parts, 0.44, 0.034, 0.42, x, my + 0.017, z, 0x9ca3af);
    stampMesh(parts, 'bldg_smelter', {
      x: x - 0.03,
      y: my + 0.032,
      z,
      scale: 0.36,
      mapColor: recolorBldg(0xd6d3d1, 0x64748b),
    });
    addCone(parts, 0.12, 0.13, x + 0.13, my + 0.09, z + 0.08, 0xd6d3d1, 5);
  } else if (b === 'aphidary') {
    addBox(parts, 0.56, 0.036, 0.52, x, 0.018, z, 0x5c3e24);
    addBox(parts, 0.44, 0.12, 0.38, x, 0.095, z, 0xa7f3d0);
    addBox(parts, 0.48, 0.035, 0.42, x, 0.165, z, 0x854d0e);
    stampMesh(parts, 'bug_aphid', {
      x: x - 0.08,
      y: 0.18,
      z: z + 0.04,
      ry: 0.4,
      scale: 0.16,
      mapColor: (hex, idx) => (idx === 0 ? 0x84cc16 : 0xfef08a),
    });
    stampMesh(parts, 'bug_aphid', {
      x: x + 0.09,
      y: 0.18,
      z: z - 0.05,
      ry: -0.6,
      scale: 0.15,
      mapColor: (hex, idx) => (idx === 0 ? 0xfbbf24 : 0xfff6a1),
    });
  } else if (b === 'lamproom') {
    addBox(parts, 0.42, 0.03, 0.42, x, my + 0.015, z, 0x475569);
    stampMesh(parts, 'gear_lantern', {
      x,
      y: my + 0.028,
      z,
      scale: 0.34,
      mapColor: (hex, idx) => (idx === 2 ? 0xfef08a : idx === 0 ? 0xf08a24 : 0x334155),
    });
  } else if (b === 'twignursery') {
    addBox(parts, 0.48, 0.036, 0.48, x, 0.018, z, 0x4a321a);
    stampMesh(parts, 'prop_log', { x: x - 0.02, y: 0.032, z: z + 0.04, ry: 0.4, scale: 0.32 });
    stampMesh(parts, 'prop_log', { x: x + 0.02, y: 0.038, z: z - 0.04, ry: -0.8, scale: 0.32 });
    stampMesh(parts, 'mound_cocoon', { x, y: 0.09, z, scale: 0.22, mapColor: () => 0xa3e635 });
  } else if (b === 'scalestore') {
    addBox(parts, 0.56, 0.036, 0.52, x, 0.018, z, 0x593a44);
    stampMesh(parts, 'bldg_market', {
      x,
      y: 0.034,
      z,
      scale: 0.42,
      mapColor: recolorBldg(0x9f1239, 0xfda4af),
    });
  } else if (b === 'sawmill') {
    addBox(parts, 0.44, 0.034, 0.4, x, my + 0.017, z, 0x78350f);
    stampMesh(parts, 'bldg_mill', {
      x: x - 0.03,
      y: my + 0.032,
      z: z - 0.02,
      scale: 0.34,
      mapColor: recolorBldg(0x92400e, 0xd97706),
    });
    stampMesh(parts, 'prop_log', { x: x + 0.1, y: my + 0.032, z: z + 0.1, ry: 0.5, scale: 0.2 });
    addCyl(parts, 0.08, 0.02, x + 0.09, my + 0.11, z + 0.02, 0xcbd5e1, 8, 0, 0, Math.PI / 2);
  } else if (b === 'buoy') {
    stampMesh(parts, 'bldg_buoy', {
      x,
      y: -0.04,
      z,
      scale: 0.36,
      mapColor: (hex) => {
        const r = (hex >> 16) & 255;
        const bl = hex & 255;
        if (r > bl + 35) return accentHex;
        return 0xf8fafc;
      },
    });
  } else if (b === 'hostel') {
    addBox(parts, 0.56, 0.036, 0.5, x, 0.018, z, 0x6b4e34);
    stampMesh(parts, 'bldg_mushroom_hut', {
      x,
      y: 0.034,
      z,
      scale: 0.38,
      mapColor: (hex, idx) => (idx === 0 ? 0x92400e : idx === 1 ? 0xe8d9b0 : hex),
    });
  } else if (b === 'larder') {
    addBox(parts, 0.56, 0.04, 0.52, x, 0.02, z, 0x6b7280);
    stampMesh(parts, 'bldg_granary', {
      x,
      y: 0.038,
      z,
      scale: 0.38,
      mapColor: (hex, idx) => (idx % 3 === 0 ? 0xd6d3d1 : 0x854d0e),
    });
  } else if (b === 'snare') {
    addBox(parts, 0.48, 0.028, 0.48, x, 0.014, z, 0x1e293b);
    for (const [px, pz] of [[-0.2, 0.06], [0.2, -0.06]]) {
      addCyl(parts, 0.022, 0.24, x + px, 0.13, z + pz, 0x475569, 6);
    }
    stampMesh(parts, 'bldg_web', {
      x,
      y: 0.025,
      z,
      ry: -0.28,
      scale: 0.34,
      mapColor: () => 0x7dd3fc,
    });
    parts.push([xf(ICO0, x, 0.16, z, 0, 0, 0, 0.055, 0.055, 0.055), 0x38bdf8]);
  } else if (b === 'temple') {
    addBox(parts, 0.56, 0.05, 0.56, x, 0.025, z, 0xcbd5e1);
    addBox(parts, 0.4, 0.06, 0.4, x, 0.08, z, 0xe2e8f0);
    for (const [ox, oz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
      addCyl(parts, 0.032, 0.18, x + ox, 0.14, z + oz, 0xf8fafc, 6);
    }
    addCone(parts, 0.16, 0.15, x, 0.25, z, accentHex, 4);
    parts.push([xf(OCTA, x, 0.32, z, 0, 0.4, 0, 0.05, 0.06, 0.05), 0xfde047]);
  } else if (b === 'foresttemple') {
    addBox(parts, 0.52, 0.045, 0.52, x, 0.022, z, 0x5c3e24);
    addBox(parts, 0.36, 0.11, 0.36, x, 0.1, z, 0x78350f);
    addCone(parts, 0.28, 0.14, x, 0.21, z, 0x16a34a, 4);
    addCone(parts, 0.18, 0.11, x, 0.3, z, 0x22c55e, 4);
    for (const [ox, oz] of [[-0.18, 0.18], [0.18, -0.18]]) {
      addCyl(parts, 0.025, 0.12, x + ox, 0.1, z + oz, 0xfacc15, 6);
    }
  } else if (b === 'mtntemple') {
    addBox(parts, 0.44, 0.04, 0.44, x, my + 0.02, z, 0x94a3b8);
    for (const [ox, oz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) {
      addCyl(parts, 0.028, 0.16, x + ox, my + 0.12, z + oz, 0xe2e8f0, 6);
    }
    addDome(parts, 0.14, 0.14, 0.14, x, my + 0.2, z, 0xf59e0b);
    parts.push([xf(OCTA, x, my + 0.32, z, 0, 0, 0, 0.04, 0.055, 0.04), 0xfef08a]);
  } else if (b === 'watertemple') {
    addCyl(parts, 0.28, 0.12, x, -0.02, z, 0x0ea5e9, 8);
    addCyl(parts, 0.22, 0.05, x, 0.06, z, 0xe0f2fe, 8);
    for (const [ox, oz] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]]) {
      addCyl(parts, 0.024, 0.16, x + ox, 0.16, z + oz, 0xf8fafc, 6);
    }
    addDome(parts, 0.14, 0.12, 0.14, x, 0.22, z, 0x38bdf8);
    parts.push([xf(ICO0, x, 0.29, z, 0, 0, 0, 0.045, 0.045, 0.045), 0xfde047]);
  } else if (b === 'market') {
    addBox(parts, 0.56, 0.036, 0.52, x, 0.018, z, 0x78350f);
    stampMesh(parts, 'bldg_market', {
      x: x - 0.04,
      y: 0.034,
      z: z - 0.02,
      scale: 0.42,
      mapColor: recolorBldg(0xf59e0b, accentHex),
    });
    addBox(parts, 0.11, 0.09, 0.11, x + 0.17, 0.08, z + 0.14, 0xfbbf24);
  } else if (b === 'altar') {
    addCyl(parts, 0.3, 0.045, x, 0.022, z, 0xf8fafc, 8);
    addCyl(parts, 0.2, 0.045, x, 0.065, z, 0xe2e8f0, 8);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      addCyl(parts, 0.026, 0.16, x + Math.cos(a) * 0.16, 0.15, z + Math.sin(a) * 0.16, 0xffffff, 6);
    }
    parts.push([xf(OCTA, x, 0.27, z, 0, 0.4, 0, 0.07, 0.095, 0.07), 0x4ade80]);
  } else if (b === 'wisdom') {
    addCyl(parts, 0.26, 0.05, x, 0.025, z, 0x475569, 8);
    addCyl(parts, 0.14, 0.28, x, 0.19, z, 0xf8fafc, 8);
    addCone(parts, 0.16, 0.14, x, 0.38, z, 0x0ea5e9, 8);
    for (const [ox, oz] of [[-0.16, 0.12], [0.16, -0.12]]) {
      parts.push([xf(OCTA, x + ox, 0.2, z + oz, 0, 0, 0, 0.04, 0.05, 0.04), 0x38bdf8]);
    }
  } else if (b === 'bazaar') {
    addBox(parts, 0.62, 0.042, 0.58, x, 0.021, z, 0x92400e);
    stampMesh(parts, 'bldg_market', {
      x: x - 0.1,
      y: 0.04,
      z: z - 0.06,
      scale: 0.34,
      mapColor: recolorBldg(0xfbbf24, accentHex),
    });
    stampMesh(parts, 'prop_obelisk', {
      x: x + 0.15,
      y: 0.04,
      z: z + 0.12,
      scale: 0.3,
      mapColor: (hex, idx) => (idx === 0 ? 0xfacc15 : 0x38bdf8),
    });
  } else if (b === 'tomb') {
    addBox(parts, 0.58, 0.05, 0.58, x, 0.025, z, 0x78350f);
    addCone(parts, 0.26, 0.34, x, 0.22, z, 0xfbbf24, 4, Math.PI / 4);
    for (const [ox, oz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) {
      addCyl(parts, 0.03, 0.15, x + ox, 0.12, z + oz, 0xfde047, 4);
    }
    parts.push([xf(OCTA, x, 0.39, z, 0, 0.4, 0, 0.045, 0.055, 0.045), 0xf43f5e]);
  }
}

export function roadLinksFor(g, x, y) {
  const S = g.size;
  const tile = x >= 0 && y >= 0 && x < S && y < S ? g.tiles[y * S + x] : null;
  const isSeaHub = (nt) => !!nt && (nt.b === 'port' || nt.b === 'buoy');
  if (!tile || (!tile.road && tile.b !== 'bridge' && tile.m == null && !isSeaHub(tile))) return [];
  const tAt = (nx, ny) => (nx >= 0 && ny >= 0 && nx < S && ny < S ? g.tiles[ny * S + nx] : null);
  const isNet = (nt) => !!nt && (nt.road || nt.b === 'bridge' || nt.m != null || isSeaHub(nt));
  const links = [];

  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dz === 0) continue;
      const nt = tAt(x + dx, y + dz);
      if (!isNet(nt)) continue;
      const connects = tile.road || tile.b === 'bridge' || nt.road || nt.b === 'bridge' || (tile.m != null && isSeaHub(nt)) || (isSeaHub(tile) && nt.m != null);
      if (!connects) continue;
      if (dx === 0 || dz === 0) {
        links.push([dx, dz]);
      } else {
        const touchesHub = tile.m != null || nt.m != null || isSeaHub(tile) || isSeaHub(nt);
        if (touchesHub || (!isNet(tAt(x + dx, y)) && !isNet(tAt(x, y + dz)))) {
          links.push([dx, dz]);
        }
      }
    }
  }
  return links;
}

function addRoad(parts, g, x, y, wx, wz) {
  const S = g.size;
  const tile = g.tiles[y * S + x];
  if (!tile) return;
  const links = roadLinksFor(g, x, y);
  if (!tile.road && links.length === 0) return;

  const curb = 0x8c7254;
  const top = 0xe6d5b8;

  if (tile.road) {
    addBox(parts, 0.19, 0.018, 0.19, wx, 0.009, wz, curb);
    addBox(parts, 0.15, 0.024, 0.15, wx, 0.014, wz, top);
  }
  for (const [dx, dz] of links) {
    if (dx === 0 || dz === 0) {
      addBox(parts, dx ? 0.51 : 0.19, 0.018, dz ? 0.51 : 0.19, wx + dx * 0.255, 0.009, wz + dz * 0.255, curb);
      addBox(parts, dx ? 0.51 : 0.14, 0.024, dz ? 0.51 : 0.14, wx + dx * 0.255, 0.014, wz + dz * 0.255, top);
    } else {
      const ry = dx === dz ? Math.PI / 4 : -Math.PI / 4;
      addBox(parts, 0.18, 0.018, 0.73, wx + dx * 0.255, 0.009, wz + dz * 0.255, curb, ry);
      addBox(parts, 0.135, 0.024, 0.73, wx + dx * 0.255, 0.014, wz + dz * 0.255, top, ry);
    }
  }
}

function addRuin(parts, x, z, onWater = false) {
  // Bug-themed Ancient Husk Shrine: weathered stone & coral base + bleached chitin mandible arches + glowing amber relic cocoon
  if (onWater) {
    addCyl(parts, 0.31, 0.08, x, -0.01, z, 0x334155, 8);
    addCyl(parts, 0.25, 0.045, x, 0.04, z, 0x475569, 8);
  }
  const dy = onWater ? 0.055 : 0;
  addBox(parts, 0.48, 0.04, 0.48, x, dy + 0.02, z, 0x57534e);
  addBox(parts, 0.36, 0.024, 0.36, x, dy + 0.05, z, 0x44403c);
  // Four curved ivory-chitin fossilized carapace ribs leaning inward into a mandible arch
  for (const [ox, oz, rz, rx] of [[-0.14, -0.09, -0.28, 0.12], [0.14, -0.09, 0.28, 0.12], [-0.14, 0.09, -0.28, -0.12], [0.14, 0.09, 0.28, -0.12]]) {
    addBox(parts, 0.062, 0.24, 0.062, x + ox, dy + 0.15, z + oz, 0xd6d3d1, rx, 0, rz);
  }
  addBox(parts, 0.24, 0.048, 0.22, x, dy + 0.27, z, 0xa8a29e, 0.05);
  // Glowing fossilized amber chrysalis core
  parts.push([xf(OCTA, x, dy + 0.15, z, 0.1, 0.45, 0, 0.072, 0.095, 0.072), 0xfbbf24]);
  parts.push([xf(ICO0, x, dy + 0.15, z, 0, 0, 0, 0.046, 0.046, 0.046), 0xfef08a]);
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
  const col = owner != null && owner >= 0 ? playerColor(g, owner) : '#e2e8f0';
  const tAt = (nx, ny) => (nx >= 0 && ny >= 0 && nx < S && ny < S ? g.tiles[ny * S + nx] : null);
  const links = roadLinksFor(g, x, y);
  const edges = [
    [0, -1, 0, -0.47, true],
    [0, 1, 0, 0.47, true],
    [-1, 0, -0.47, 0, false],
    [1, 0, 0.47, 0, false],
  ];
  for (const [dx, dy, ex, ez, horiz] of edges) {
    const nb = tAt(x + dx, y + dy);
    if (nb && nb.own === tile.own) continue;
    const orthoGate = links.some(([lx, lz]) => lx === dx && lz === dy);
    for (let k = -2; k <= 2; k++) {
      if (orthoGate && k === 0) continue;
      if (Math.abs(k) === 2) {
        const cornerGate = links.some(([lx, lz]) => (horiz
          ? (lz === dy && ((k === 2 && lx === 1) || (k === -2 && lx === -1)))
          : (lx === dx && ((k === 2 && lz === 1) || (k === -2 && lz === -1)))));
        if (cornerGate) continue;
      }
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
  const col = own != null && own >= 0 ? playerColor(g, own) : '';
  return `${t.t.slice(0, 2)}${t.deep ? 'd' : ''}${t.cleared ? 'x' : ''}${t.res || ''}${t.b || ''}${t.bridgeDir || ''}${t.road ? 'r' : ''}${t.ruin ? 'u' : ''}${t.m ?? ''}${t.own ?? ''}:${own ?? ''}:${col}${t.c || ''}`;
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
      // Border pickets & orthogonal/diagonal road stubs depend on all 8 neighbors
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx || dy) out += `/${tileSig(g, x + dx, y + dy)}`;
        }
      }
      out += '|';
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
        const shallow = !tile.deep;
        const own = ownerOfTile(g, tile);
        const ownCol = own != null && own >= 0 ? playerColor(g, own) : null;
        addBox(solidParts, 1.0, 0.12, 1.0, wx, -0.22, wz, shallow ? 0x1f628e : 0x123e61);
        addBox(waterParts, 1.0, 0.11, 1.0, wx, -0.09, wz, shallow ? cli.shallow : cli.deep);
        if ((tile.res === 'fish' || tile.res === 'amber') && !tile.b && !tile.ruin) addResource(solidParts, tile.res, wx, wz, tile.c);
        if (tile.b) addBuildingMeshParts(solidParts, tile.b, wx, wz, own, idx, tile.bridgeDir || 'ew', ownCol);
        if (tile.ruin) addRuin(solidParts, wx, wz, true);
        if (tile.road && tile.b !== 'bridge') addRoad(solidParts, g, x, y, wx, wz);
        addTileBorders(solidParts, g, x, y, wx, wz);
        continue;
      }

      addBox(solidParts, 1.0, 0.24, 1.0, wx, -0.15, wz, cli.soil);
      addBox(solidParts, 1.0, 0.06, 1.0, wx, -0.03, wz, checker ? cli.grassA : cli.grassB);

      if (tile.t === 'rock') {
        addMountain(solidParts, cli, wx, wz, idx, !!tile.b);
      } else if (tile.t === 'forest' && tile.b !== 'canopy') {
        addForest(solidParts, cli, wx, wz, idx, {
          dense: !tile.b,
          hasAphids: tile.res === 'aphid' && !tile.b,
          hasRoad: !!tile.road,
        });
      }

      if (tile.cleared && !tile.b && tile.m == null) {
        stampMesh(solidParts, 'prop_stump', { x: wx - 0.16, y: 0, z: wz + 0.14, scale: 0.12, mapColor: () => cli.trunk });
        stampMesh(solidParts, 'prop_stump', { x: wx + 0.18, y: 0, z: wz - 0.12, ry: 1.1, scale: 0.1, mapColor: () => cli.trunk });
      }
      if (tile.res && !tile.b) addResource(solidParts, tile.res, wx, wz, tile.c);
      if (tile.b) {
        const own = ownerOfTile(g, tile);
        const ownCol = own != null && own >= 0 ? playerColor(g, own) : null;
        addBuildingMeshParts(solidParts, tile.b, wx, wz, own, idx, 'ew', ownCol);
      }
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
        const city = buildCityGroup(m, tile.c || 'ants', m.owner, null, m.owner >= 0 ? playerColor(g, m.owner) : null);
        city.position.set(wx, 0, wz);
        cities.push(city);
      }
    }
  }
  return { terrainMesh: root, waterMesh: firstWater, cities, clouds };
}
