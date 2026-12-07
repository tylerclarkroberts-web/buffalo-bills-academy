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
    grassA: 0x363b47,
    grassB: 0x2c303b,
    soil: 0x16181f,
    treeA: 0x1f2937,
    treeB: 0x334155,
    trunk: 0x111827,
    rock: 0x475569,
    snow: 0xcbd5e1,
    shallow: 0x274059,
    deep: 0x0f1b2b,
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
  steeze: ['Somehow', 'The Lift', 'Shaft Zero', 'Just Here', 'Sublevel'],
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
  steeze: ['Corner', 'Pipe', 'Crate', 'Shaft 2', 'Floor', 'Lamp', 'Vent', 'Wall'],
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

// Ground-level Y for 1x1 tile perimeter frames so selection/cursor squares wrap around tiles instead of floating
export function tileFrameY(tile) {
  return tile?.t === 'water' ? -0.025 : 0.012;
}

const BUILD_MARKER_Y = {
  canopy: 0.36,
  kiln: 0.36,
  vent: 0.30,
  brood: 0.28,
  compost: 0.26,
  tap: 0.22,
  works: 0.22,
  garden: 0.19,
  granary: 0.30,
  midden: 0.25,
  gallery: 0.32,
  gall: 0.28,
  weir: 0.16,
  gravel: 0.22,
  aphidary: 0.26,
  lamproom: 0.34,
  twignursery: 0.28,
  scalestore: 0.28,
  sawmill: 0.26,
  buoy: 0.26,
  hostel: 0.28,
  larder: 0.26,
  snare: 0.20,
};

// Elevation-aware perch for move bullseyes so they sit atop mountains, ruins, forests, and city aprons
export function markerTransform(tile, mound = null, idx = 0) {
  if (!tile) return { ox: 0, oy: 0.04, oz: 0 };
  if (tile.t === 'water') return { ox: 0, oy: (tile.b === 'port' || tile.b === 'buoy') ? 0.052 : (tile.b ? (BUILD_MARKER_Y[tile.b] ?? 0.14) : -0.015), oz: 0 };
  if (mound) return { ox: 0.16, oy: (mound.wall ? 0.12 : 0.04) + 0.028, oz: 0.18 };
  if (tile.t === 'rock') return { ox: 0, oy: mountainHeight(idx, !!tile.b) + 0.028, oz: 0 };
  if (tile.ruin) return { ox: 0, oy: 0.31, oz: 0 };
  if (tile.b) return { ox: 0, oy: BUILD_MARKER_Y[tile.b] ?? 0.14, oz: 0 };
  if (tile.t === 'forest') return { ox: 0, oy: 0.18, oz: 0 };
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

// Where a unit stands on a tile so it perches clearly in front of cities or atop mountains instead of burying inside
export function unitStandTransform(tile, mound, idx, isRaft = false) {
  if (!tile) return { ox: 0, oy: 0, oz: 0 };
  if (tile.t === 'water') return { ox: 0, oy: -0.05, oz: 0 };
  if (mound && !isRaft) return { ox: 0.16, oy: mound.wall ? 0.12 : 0.04, oz: 0.18 };
  if (tile.t === 'rock' && !isRaft) {
    return { ox: 0, oy: mountainHeight(idx, !!tile.b), oz: 0 };
  }
  return { ox: 0, oy: 0, oz: 0 };
}

export function citySignature(m, tile) {
  if (!m || !tile) return '';
  return `${m.owner}:${m.level}:${m.wall ? 1 : 0}:${m.shop ? 1 : 0}:${m.parks || 0}:${tile.c || ''}`;
}

// Modular multi-tower low-poly citadel; scales visibly across levels 1..5+ while keeping front-right apron clear
export function buildCityGroup(m, tribe = 'ants', ownerIdx = null, mats = null) {
  const group = new THREE.Group();
  group.name = `city-${m.x}-${m.y}`;
  const parts = [];

  const accent = ownerIdx != null && ownerIdx >= 0 ? COLORS[ownerIdx % COLORS.length] : '#94a3b8';
  const accentDark = new THREE.Color(accent).multiplyScalar(0.72).getHex();
  const cream = (tribe === 'ironclads' || tribe === 'caddis' || tribe === 'longhorns') ? 0xd9dde6
    : (tribe === 'sticks' || tribe === 'cicadas' || tribe === 'clearing') ? 0xd9c7a6
      : tribe === 'steeze' ? 0x334155
        : tribe === 'grotto' ? 0xc7d2fe
          : 0xf4e8c8;
  const wallStone = 0x8b95a8;
  const wallDark = 0x677082;
  const gold = 0xf8c630;
  const lvl = Math.max(1, m.level || 1);

  const baseY = m.wall ? 0.11 : 0.03;
  if (m.wall) {
    addBox(parts, 0.8, 0.07, 0.8, 0, 0.035, 0, wallDark);
    addBox(parts, 0.72, 0.04, 0.72, 0, 0.09, 0, wallStone);
  } else {
    const plinthSize = [0.46, 0.54, 0.62, 0.69, 0.76][Math.min(4, lvl - 1)];
    addBox(parts, plinthSize, 0.03, plinthSize, -0.03, 0.015, -0.03, wallDark);
    if (lvl >= 3) {
      addBox(parts, plinthSize * 0.74, 0.024, plinthSize * 0.74, -0.04, 0.042, -0.06, wallStone);
    }
  }

  const lvlExtra = Math.min(3, Math.max(0, lvl - 5));
  const keepH = lvl === 1 ? 0.19 : lvl === 2 ? 0.25 : lvl === 3 ? 0.31 : lvl === 4 ? 0.37 : 0.43 + lvlExtra * 0.03;
  const towers = [
    { x: -0.06, z: -0.1, w: 0.16 + Math.min(4, lvl - 1) * 0.012, h: keepH, roof: 0.11 + Math.min(4, lvl - 1) * 0.012, spire: lvl >= 3, flag: lvl >= 3 },
    { x: -0.18, z: 0.02, w: 0.11 + Math.min(3, lvl - 1) * 0.01, h: 0.13 + Math.min(4, lvl - 1) * 0.022, roof: 0.08 + Math.min(3, lvl - 1) * 0.01 },
  ];
  if (lvl >= 2) {
    towers.push({ x: 0.09, z: -0.04, w: 0.14, h: 0.2, roof: 0.11 });
    towers.push({ x: -0.19, z: -0.17, w: 0.13, h: 0.21, roof: 0.11 });
  }
  if (lvl >= 3) {
    towers.push({ x: 0.1, z: -0.19, w: 0.14, h: 0.24, roof: 0.11 });
  }
  if (lvl >= 4) {
    towers.push({ x: -0.25, z: -0.06, w: 0.12, h: 0.27, roof: 0.11 });
    towers.push({ x: -0.05, z: -0.24, w: 0.13, h: 0.3, roof: 0.12, spire: true });
  }
  if (lvl >= 5) {
    towers.push({ x: 0.22, z: -0.13, w: 0.14, h: 0.34, roof: 0.13, spire: true });
    towers.push({ x: -0.24, z: -0.22, w: 0.12, h: 0.29, roof: 0.11 });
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
      addBox(parts, 0.024, 0.065, 0.024, t.x, baseY + t.h + t.roof + 0.022, t.z, gold);
    }
    if (t.flag) {
      addBox(parts, 0.014, 0.11, 0.014, t.x, baseY + t.h + t.roof + 0.075, t.z, 0x5c3a1d);
      addBox(parts, 0.09, 0.048, 0.014, t.x + 0.045, baseY + t.h + t.roof + 0.105, t.z, accent);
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

  const parkCount = Math.min(3, m.parks || 0);
  const parkSpots = [[0.25, -0.24], [-0.26, 0.16], [0.26, 0.03]];
  for (let i = 0; i < parkCount; i++) {
    const [px, pz] = parkSpots[i];
    addBox(parts, 0.1, 0.07, 0.1, px, baseY + 0.035, pz, wallStone);
    addCone(parts, 0.055, 0.18, px, baseY + 0.16, pz, gold, 4, Math.PI / 4);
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

function addForest(parts, cli, x, z, seed, opts = true) {
  const { dense = true, hasAphids = false, hasRoad = false } = typeof opts === 'boolean' ? { dense: opts } : (opts || {});
  const darkA = 0x146c2e;
  const darkB = 0x1b8036;
  const darkC = 0x0f5624;

  if (hasAphids) {
    // Frame the back/outer rim so the sunlit central clearing showcases the golden aphids
    const rim = [
      [-0.31, -0.28, 0.24, 0.072],
      [0.3, -0.29, 0.23, 0.07],
      [-0.34, 0.16, 0.19, 0.062],
      [0.34, 0.14, 0.2, 0.064],
    ];
    rim.forEach(([ox, oz, th, tr], i) => {
      const col = i % 2 === 0 ? darkA : darkB;
      addCyl(parts, 0.018, th * 0.45, x + ox, th * 0.22, z + oz, cli.trunk, 4);
      addCone(parts, tr * 1.15, th * 0.65, x + ox, th * 0.58, z + oz, col, 5, i * 0.6);
      addCone(parts, tr * 0.82, th * 0.55, x + ox, th * 0.88, z + oz, darkC, 5, i * 0.9);
    });
    return;
  }

  const count = dense ? 7 : 4;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + hash2(seed + i, 1, 7) * 0.6;
    const rad = dense ? 0.22 + hash2(seed + i, 2, 11) * 0.16 : 0.28 + hash2(seed + i, 2, 11) * 0.08;
    let ox = Math.cos(a) * rad;
    let oz = Math.sin(a) * rad;
    if (hasRoad && Math.hypot(ox, oz) < 0.24) {
      const sc = 0.26 / Math.max(0.05, Math.hypot(ox, oz));
      ox *= sc;
      oz *= sc;
    }
    const th = 0.18 + hash2(seed + i, 3, 19) * 0.12;
    const tr = 0.062 + hash2(seed + i, 4, 29) * 0.025;
    const col = i % 3 === 0 ? darkC : i % 2 === 0 ? darkA : darkB;

    addCyl(parts, 0.02, th * 0.45, x + ox, th * 0.22, z + oz, cli.trunk, 4);
    if (cli.style === 'ironclads' && i % 3 === 0) {
      parts.push([xf(DOD0, x + ox, th * 0.72, z + oz, 0, i, 0, tr * 1.15, tr * 0.9, tr * 1.15), col]);
    } else {
      addCone(parts, tr * 1.15, th * 0.65, x + ox, th * 0.58, z + oz, col, 5, i * 0.6);
      addCone(parts, tr * 0.82, th * 0.55, x + ox, th * 0.88, z + oz, i % 2 === 0 ? darkB : col, 5, i * 0.9);
    }
  }
  if (dense && !hasRoad) {
    // Fallen mossy log so plain woods read clearly as timberland
    addBox(parts, 0.18, 0.045, 0.05, x + 0.04, 0.022, z + 0.16, cli.trunk, 0.35);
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
    // Broad emerald host leaves in the clearing topped with 3 golden-amber honeydew aphids
    addBox(parts, 0.28, 0.02, 0.2, x - 0.06, 0.015, z + 0.05, 0x22a84a, 0.35);
    addBox(parts, 0.26, 0.02, 0.18, x + 0.07, 0.018, z - 0.04, 0x2ecc71, -0.45);
    const bugs = [
      [-0.13, 0.08, 0.3, 0xff9f1c],
      [0.13, 0.04, -0.5, 0xffb703],
      [-0.01, -0.1, 0.9, 0xff9f1c],
    ];
    for (const [ox, oz, ry, col] of bugs) {
      const bx = x + ox;
      const bz = z + oz;
      parts.push([xf(ICO0, bx, 0.088, bz, 0, ry, 0, 0.095, 0.078, 0.12), col]);
      const hx = bx + Math.sin(ry) * 0.09;
      const hz = bz + Math.cos(ry) * 0.09;
      parts.push([xf(ICO0, hx, 0.085, hz, 0, ry, 0, 0.046, 0.042, 0.048), 0x451a03]);
      addBox(parts, 0.014, 0.014, 0.06, hx - 0.018, 0.11, hz + 0.02, 0x451a03, ry + 0.4);
      addBox(parts, 0.014, 0.014, 0.06, hx + 0.018, 0.11, hz + 0.02, 0x451a03, ry - 0.4);
      const gx = bx - Math.sin(ry) * 0.06;
      const gz = bz - Math.cos(ry) * 0.06;
      parts.push([xf(ICO0, gx, 0.145, gz, 0, 0, 0, 0.044, 0.044, 0.044), 0xfff6a1]);
    }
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
  } else if (b === 'granary') {
    addCyl(parts, 0.2, 0.22, x, 0.11, z, 0xb47b3c, 6);
    addCone(parts, 0.23, 0.14, x, 0.27, z, 0xfbbf24, 6);
    addBox(parts, 0.1, 0.1, 0.04, x, 0.05, z + 0.19, 0x451a03);
  } else if (b === 'midden') {
    addBox(parts, 0.54, 0.05, 0.54, x, 0.025, z, 0x5c3e24);
    addCone(parts, 0.24, 0.16, x - 0.04, 0.11, z, 0x6b4c2e, 6);
    addCone(parts, 0.14, 0.12, x + 0.12, 0.09, z + 0.1, 0x65a30d, 5);
  } else if (b === 'gallery') {
    addBox(parts, 0.62, 0.06, 0.56, x, 0.03, z, 0xe2e8f0);
    addBox(parts, 0.44, 0.2, 0.06, x, 0.16, z - 0.14, 0xf8fafc);
    addBox(parts, 0.34, 0.13, 0.075, x, 0.17, z - 0.14, 0xd6457f);
    addBox(parts, 0.12, 0.1, 0.12, x + 0.14, 0.11, z + 0.12, 0xfde047);
  } else if (b === 'gall') {
    addBox(parts, 0.44, 0.04, 0.44, x, 0.02, z, 0x55361d);
    parts.push([xf(ICO0, x - 0.1, 0.14, z + 0.04, 0, 0.2, 0, 0.12, 0.12, 0.12), 0xa855f7]);
    parts.push([xf(ICO0, x + 0.12, 0.12, z - 0.06, 0, 0.7, 0, 0.1, 0.1, 0.1), 0xfbbf24]);
  } else if (b === 'weir') {
    for (const [ox, oz, ry] of [[-0.14, 0, 0.45], [0.14, 0, -0.45]]) {
      addBox(parts, 0.05, 0.18, 0.46, x + ox, 0.01, z + oz, 0x8d5f35, ry);
    }
    addCyl(parts, 0.11, 0.18, x, 0.02, z - 0.12, 0xd97706, 6);
  } else if (b === 'gravel') {
    const my = 0.24;
    addBox(parts, 0.36, 0.08, 0.32, x, my + 0.04, z, 0x9ca3af);
    addCone(parts, 0.16, 0.15, x + 0.06, my + 0.14, z + 0.04, 0xd6d3d1, 5);
    addBox(parts, 0.14, 0.1, 0.14, x - 0.1, my + 0.11, z - 0.04, 0x64748b);
  } else if (b === 'aphidary') {
    addBox(parts, 0.56, 0.04, 0.5, x, 0.02, z, 0x5c3e24);
    addBox(parts, 0.44, 0.16, 0.38, x, 0.12, z, 0xa7f3d0);
    addBox(parts, 0.48, 0.04, 0.42, x, 0.21, z, 0x854d0e);
    parts.push([xf(ICO0, x - 0.1, 0.25, z + 0.08, 0, 0, 0, 0.06, 0.05, 0.06), 0xfbbf24]);
  } else if (b === 'lamproom') {
    const my = 0.24;
    addCyl(parts, 0.18, 0.14, x, my + 0.07, z, 0x475569, 6);
    addCyl(parts, 0.13, 0.11, x, my + 0.18, z, 0xfef08a, 6);
    addCone(parts, 0.17, 0.1, x, my + 0.28, z, 0xf08a24, 6);
  } else if (b === 'twignursery') {
    addBox(parts, 0.46, 0.04, 0.46, x, 0.02, z, 0x4a321a);
    addBox(parts, 0.34, 0.05, 0.06, x, 0.09, z + 0.06, 0x854d0e, 0.35);
    addBox(parts, 0.34, 0.05, 0.06, x, 0.09, z - 0.06, 0x854d0e, -0.35);
    parts.push([xf(ICO0, x, 0.14, z, 0, 0.2, 0, 0.09, 0.07, 0.12), 0xa3e635]);
  } else if (b === 'scalestore') {
    addBox(parts, 0.56, 0.04, 0.52, x, 0.02, z, 0x593a44);
    addBox(parts, 0.4, 0.18, 0.32, x, 0.13, z, 0x9f1239);
    addCone(parts, 0.26, 0.13, x, 0.28, z, 0xfda4af, 4, Math.PI / 4);
  } else if (b === 'sawmill') {
    const my = 0.24;
    addBox(parts, 0.4, 0.1, 0.3, x, my + 0.05, z, 0x78350f);
    addCyl(parts, 0.14, 0.03, x, my + 0.14, z, 0xcbd5e1, 6);
    addCyl(parts, 0.05, 0.24, x - 0.14, my + 0.11, z + 0.12, 0x92400e, 6);
  } else if (b === 'buoy') {
    addCyl(parts, 0.18, 0.08, x, -0.02, z, accent, 6);
    addCyl(parts, 0.04, 0.22, x, 0.11, z, 0xe2e8f0, 6);
    parts.push([xf(OCTA, x, 0.24, z, 0, 0, 0, 0.07, 0.08, 0.07), 0x67e8f9]);
  } else if (b === 'hostel') {
    addBox(parts, 0.54, 0.04, 0.48, x, 0.02, z, 0x6b4e34);
    addBox(parts, 0.42, 0.18, 0.34, x, 0.13, z, 0xe8d9b0);
    addCone(parts, 0.28, 0.14, x, 0.29, z, 0x92400e, 4, Math.PI / 4);
    addBox(parts, 0.09, 0.07, 0.03, x - 0.1, 0.14, z + 0.17, 0xfef08a);
    addBox(parts, 0.09, 0.07, 0.03, x + 0.1, 0.14, z + 0.17, 0xfef08a);
  } else if (b === 'larder') {
    addBox(parts, 0.56, 0.05, 0.52, x, 0.025, z, 0x6b7280);
    addBox(parts, 0.4, 0.14, 0.36, x, 0.12, z, 0x854d0e);
    addBox(parts, 0.44, 0.05, 0.4, x, 0.21, z, 0xd6d3d1);
  } else if (b === 'snare') {
    addBox(parts, 0.44, 0.03, 0.44, x, 0.015, z, 0x1e293b);
    addBox(parts, 0.38, 0.025, 0.04, x, 0.08, z, 0x7dd3fc, 0.65);
    addBox(parts, 0.38, 0.025, 0.04, x, 0.08, z, 0x7dd3fc, -0.65);
    parts.push([xf(ICO0, x, 0.12, z, 0, 0, 0, 0.075, 0.075, 0.075), 0x38bdf8]);
  }
}

export function roadLinksFor(g, x, y) {
  const S = g.size;
  const tile = x >= 0 && y >= 0 && x < S && y < S ? g.tiles[y * S + x] : null;
  const isSeaHub = (nt) => !!nt && (nt.b === 'port' || nt.b === 'buoy');
  if (!tile || (!tile.road && tile.m == null && !isSeaHub(tile))) return [];
  const tAt = (nx, ny) => (nx >= 0 && ny >= 0 && nx < S && ny < S ? g.tiles[ny * S + nx] : null);
  const isNet = (nt) => !!nt && (nt.road || nt.m != null || isSeaHub(nt));
  const links = [];

  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dz === 0) continue;
      const nt = tAt(x + dx, y + dz);
      if (!isNet(nt)) continue;
      const connects = tile.road || nt.road || (tile.m != null && isSeaHub(nt)) || (isSeaHub(tile) && nt.m != null);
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
  return `${t.t.slice(0, 2)}${t.cleared ? 'x' : ''}${t.res || ''}${t.b || ''}${t.road ? 'r' : ''}${t.ruin ? 'u' : ''}${t.m ?? ''}${t.own ?? ''}:${own ?? ''}${t.c || ''}`;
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
        addMountain(solidParts, cli, wx, wz, idx, !!tile.b);
      } else if (tile.t === 'forest' && tile.b !== 'canopy') {
        addForest(solidParts, cli, wx, wz, idx, {
          dense: !tile.b,
          hasAphids: tile.res === 'aphid' && !tile.b,
          hasRoad: !!tile.road,
        });
      }

      if (tile.cleared && !tile.b && tile.m == null) {
        addCyl(solidParts, 0.055, 0.045, wx - 0.16, 0.02, wz + 0.14, cli.trunk, 5);
        addCyl(solidParts, 0.045, 0.035, wx + 0.18, 0.015, wz - 0.12, cli.trunk, 5);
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
