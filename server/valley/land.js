// Metres. Ground, collision and landmarks match on both sides of the wire.
// Ridge and river falloffs adapted from Briar Isle's shared terrain.
import { denFloor, denBlocked } from './den.js';

export const CORE_LIMIT = 456;
export const LIMIT = 700;
export const regions = [
  'Boot Marsh', 'Amberwood', 'The Dead Sea', 'Red Gorge',
  'Fern Hollow', 'Glasswood', 'Salt Flats', 'Cinder Ridge',
];
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Spawn rolls use distance from camp, independent of survey boundaries.
export const remoteness = ({ x, z }) => fade(125, 810, Math.hypot(x, z));
export const inCamp = (p) => Math.hypot(p.x, p.z) <= 68;
// The tram needs a 4 m aisle. Preserve every saved 28 m square lot intact
// between the rails, the arrival plaza and the camp boundary (radius 68).
export const plots = [
  [16, 35], [46, 16], [46, -16], [16, -35],
  [-16, -35], [-46, -16], [-46, 16], [-16, 35],
].map(([x, z]) => ({ x, z }));
export function randomStream(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function fade(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// A gravel bar about once every 100 m offers a crossing. The radar samples
// the same beds that the miner stands on, even where two channels meet.
export const MAX_WADE = 0.85;
const { sin, cos, abs, min, max, floor, hypot } = Math;
const channels = [
  {
    start: -432,
    end: 432,
    width: 15,
    offset: 0,
    bank: (x) => -151 + 28 * cos(x * 0.031) - 15 * sin(x * 0.015) - 7 * sin(x * 0.059) - 196 * fade(67, 350, x),
  },
  {
    start: -426,
    end: 432,
    width: 12,
    offset: 46,
    bank: (x) => 197 + 36 * sin(x * 0.024) + 17 * cos(x * 0.056) - 36 * sin(x * 0.009),
  },
  {
    start: -336,
    end: 240,
    width: 10,
    offset: -16,
    vertical: true,
    bank: (z) => -258 + 30 * cos(z * 0.028) + 13 * sin(z * 0.052),
  },
  {
    start: -330,
    end: 408,
    width: 9,
    offset: 17,
    vertical: true,
    bank: (z) => 314 + 26 * sin(z * 0.021) + 19 * cos(z * 0.047),
  },
  {
    start: -619,
    end: 516,
    width: 9,
    offset: 34,
    vertical: true,
    outer: true,
    bank: (z) => -564 + 27 * cos(z * 0.028) + 20 * sin(z * 0.049),
  },
  {
    start: -523,
    end: 605,
    width: 11,
    offset: 6,
    outer: true,
    bank: (x) => 563 + 32 * sin(x * 0.018) + 13 * cos(x * 0.063),
  },
];

// Survey districts still index the same journal. Their divides meander through
// the hills and follow the western reach of the northern river into the delta.
// Keep signed distances so a hard survey decision and soft vegetation agree.
export function divides(x, z) {
  const westBank = fade(-227, -315, x) * fade(-585, -425, x);
  const bend = (44 * sin(x * .016) + 21 * sin(x * .036)) * fade(0, 189, abs(x));
  const south = z - (bend + westBank * (channels[0].bank(max(-432, x)) - bend));
  const east = x - (46 * sin(z * .014) + 23 * sin(z * .032)) * fade(80, 202, abs(z));
  const rim = hypot(x, z) - CORE_LIMIT + 27 * sin(x * .017 + z * .008)
    + 21 * cos(z * .023 - x * .006) + 10 * sin(z * .039 + x * .027)
    + 41 * fade(-340, -458, x) * fade(153, 30, abs(z))
    - 88 * fade(172, 42, hypot(x - 369, z + 335));
  return { east, south, rim };
}

export function region(x, z) {
  const { east, south, rim } = divides(x, z);
  return (east > 0 ? 1 : 0) + (south < 0 ? 2 : 0) + (rim > 0 ? 4 : 0);
}

// The meadow spills beyond the safe ring. Fingers of jungle reach down
// between open patches, then thin out again on the way to the river basins.
export function habitat(x, z) {
  const { east, south, rim } = divides(x, z);
  const edge = hypot(x, z) + 7 * sin(.065*x + .033*z) + 5 * cos(.081*z - .021*x);
  const meadow = fade(92, 72, edge);
  // A tongue of bare ground around the first Red Gorge vent.
  const clearing = fade(18, 44, hypot(x - 131, z + 70));
  const jungle = clearing * (1 - meadow) * fade(205, 136, edge + 18 * sin(.039*x - .024*z));
  return {
    east: fade(-36, 36, east),
    north: fade(36, -36, south),
    outer: fade(-36, 36, rim),
    meadow,
    jungle,
  };
}

// Blend the shoulders where two basins meet. The rim stays well clear of
// the outer river channels, the migration trails and the den entrance.
function joinRim(a, b) {
  const width = 72;
  return max(a, b) + max(0, width - abs(a - b)) ** 2 / (4 * width);
}

// Positive inside the valley. Use the same contour for the cliffs, map,
// movement and projecting old saves onto the new terrain.
export function rimDistance(x, z) {
  const spur = 17 + 11 * sin(.018*x + .014*z) + 6 * cos(.036*z - .013*x);
  const valley = 558 - hypot(x, z);
  const west = 305 - hypot(x + 395, (z - 74) * .63);
  const salt = 265 - hypot(x + 435, z + 435);
  const pans = 207 - hypot((x + 189) * .78, z + 493);
  const cinder = 220 - hypot(x - 478, z + 480);
  const ledge = 151 - hypot(x - 517, z + 127);
  const glass = 244 - hypot(x - 456, (z - 368) * .74);
  const river = 174 - hypot(x * .32, z - 525);
  const hollow = 289 - hypot(x + 409, z - 410);
  const vents = 120 - hypot((x - 176) * .66, z + 492);
  const north = joinRim(joinRim(salt, pans), joinRim(vents, cinder));
  const south = joinRim(joinRim(hollow, river), glass);
  const centre = joinRim(valley, max(west, ledge));
  return joinRim(centre, max(north, south)) - spur * fade(23, 96, hypot(x - 540, z + 672));
}

function channelAt(c, t) {
  const gravel = abs(t - c.offset - 108 * Math.round((t - c.offset) / 108));
  const r = c.width + 2.1 * sin(t * 0.083) + 1.3 * cos(t * 0.041);
  const depth = 0.39 + (1.89 + 0.36 * cos(t * 0.05)) * fade(8, 26, gravel);
  const h = c.bank(t);
  return { x: c.vertical ? h : t, z: c.vertical ? t : h, r, depth };
}
const lakes = [
  { x: -123, z: -288, rx: 87, rz: 56 },
  { x: -315, z: -182, rx: 72, rz: 80 },
  { x: -108, z: -139, rx: 59, rz: 43 },
  { x: -310, z: -346, rx: 66, rz: 49 },
  { x: -161, z: 283, rx: 68, rz: 36 },
  { x: -336, z: 228, rx: 44, rz: 57 },
  { x: -90, z: 121, rx: 31, rz: 23 },
  { x: 173, z: 313, rx: 50, rz: 39 },
  { x: 332, z: -116, rx: 30, rz: 42 },
];

// Shallow salt pans around deeper tidal pools give the outer marine species
// room to roam. The mineral shelves reach all the way into the water.
const outerPools = [
  { x: -127, z: -567, rx: 86, rz: 63, depth: 1.54 },
  { x: -274, z: -617, rx: 93, rz: 54, depth: 0.72 },
  { x: -367, z: -539, rx: 60, rz: 49, depth: 1.2 },
  { x: -523, z: -630, rx: 116, rz: 46, depth: 1.14 },
  { x: -601, z: -461, rx: 59, rz: 111, depth: 1.53 },
  { x: -534, z: -268, rx: 43, rz: 100, depth: 0.65 },
  { x: -615, z: -163, rx: 54, rz: 115, depth: 1.24 },
  { x: -615, z: 375, rx: 41, rz: 62 },
  { x: -247, z: 594, rx: 98, rz: 39 },
  { x: 303, z: 568, rx: 69, rz: 38 },
  { x: 593, z: 252, rx: 64, rz: 98 },
];

// Dive bowls occupy the middle of existing lakes. The last two values are
// bowl radius and extra depth. Keep shorelines, gravel bars and dry routes.
export const diveBowls = [
  [-161, 283, 26, 5.3],
  [173, 313, 27, 5.8],
  [-315, -182, 44, 7.5],
  [332, -116, 21, 4.7],
  [-127, -567, 41, 7.9],
  [593, 252, 48, 6.9],
];

// The channel beds ease into a flatter sandy bank before the hills start.
// Wide pools have irregular outlines and broad littoral shelves for marine bugs.
function basin(h, d, radius, depth) {
  if (d > radius) {
    const edge = d - radius;
    return min(h, edge * (0.12 + (0.4 * edge) / (edge + 34)));
  }
  return min(h, -depth * (1 - (d / radius) ** 2));
}

export const TERRAIN_STEP = 2;
const EXTENT = LIMIT + 2 * 48;
const stride = (2 * EXTENT) / TERRAIN_STEP + 1;
// Each integer grid row cuts a given river at the same position.
for (const c of channels) {
  c.rows = Array.from({ length: stride }, (_, i) => channelAt(c, min(c.end, max(c.start, i * TERRAIN_STEP - EXTENT))));
}
function poolsHeight(pools, x, z, h, knolls) {
  for (const pool of pools) {
    const dx = (x - pool.x) / pool.rx,
      dz = (z - pool.z) / pool.rz;
    if (abs(dx) > 5 || abs(dz) > 5) continue;
    const dist = hypot(dx, dz);
    const inlet = 0.09 * sin(x * 0.066 + z * 0.035) + 0.06 * cos(z * 0.091 + 0.017 * x);
    const d = dist + inlet * min(1, dist) * fade(2, 1.05, dist);
    const radius = min(pool.rx, pool.rz);
    h = basin(h, d * radius, radius, pool.depth ?? 1.59 + 0.22 * knolls);
  }
  return h;
}

function elevation(x, z) {
  const r = hypot(x, z);
  if (r <= 72) return 1.45;
  const north = fade(75, -65, z),
    east = fade(-45, 95, x);
  const spur = sin(0.023 * x + 0.012 * z + 1.28 * sin(0.015 * z));
  const hill = cos(0.029 * x + 1.34 * sin(0.019 * z)) * sin(0.026 * z + 0.47 * cos(0.031 * x));
  const ridges = (0.5 + 0.5 * spur) ** 2;
  const knolls = 0.72 * sin(0.075 * x + 0.044 * z) + 0.52 * cos(0.082 * z) * sin(0.068 * x);
  const low = 1.14 + 1.36 * hill + (6.3 + north * 4.5) * ridges + knolls;
  const high = 9.6 + 6.3 * hill + (14 + 10 * north) * ridges + 1.54 * knolls;
  let h = max(0.22, low + (high - low) * east);
  const outer = fade(-8, 75, divides(x, z).rim);
  h = poolsHeight(lakes, x, z, h, knolls);
  if (outer) {
    const hollow = max(0.35, low * 1.6 + 3.8 * hill + 3);
    const salt = 0.76 + 0.37 * hill + 0.25 * knolls;
    const glass = max(1, high * 0.72 + 5.3 * hill);
    const rim = abs(hypot(x - 581, z + 568) - 54);
    const cinder = 14 + high * 0.78 + 25 * fade(54, 0, rim) + 2 * knolls;
    const west = hollow + (salt - hollow) * north;
    const plateau = west + (glass + (cinder - glass) * north - west) * east;
    h += outer * (poolsHeight(outerPools, x, z, plateau, knolls) - h);
  }
  // Cut channels after blending the hills so the watercourse stays
  // continuous wherever a winding district boundary crosses it.
  for (const c of channels) {
    if (c.outer && !outer) continue;
    const t = c.vertical ? z : x;
    const q = c.rows[(t + EXTENT) / TERRAIN_STEP];
    const dx = x - q.x,
      dz = z - q.z;
    if (abs(dx) > 136 || abs(dz) > 136) continue;
    const bed = basin(h, hypot(dx, dz), q.r, q.depth);
    h = c.outer ? h + outer * (bed - h) : bed;
  }
  if (outer) {
    // Leave a dry tongue of land down each diagonal, even across the salt pans.
    const path = fade(14, 6, abs(abs(x) - abs(z)));
    h = max(h, -3 + path * fade(590, 635, r) * 3.45);
  }
  // The Bone Orchard crossing runs along a raised spit through the salt
  // pans. Keep the gold fern cover and the patrol lane above the high tide.
  const spit = fade(56, 17, abs(x + 472 - .22 * (z + 425))) * fade(136, 86, abs(z + 427));
  h = max(h, -3 + 4.6 * spit);
  // Keep the first climb beyond the camp boundary gentle.
  h = min(h, 1.45 + (r - 72) * 0.39);
  // Keep a dry foothold beside the ford in the Dead Sea delta.
  const jetty = fade(17, 6, hypot(x + 120, z + 141));
  const crossing = fade(15, 6, abs(x - 0.851 * z)) * fade(94, 114, -z) * fade(225, 170, -z);
  const cliff = 25 + 8 * hill + 4 * knolls;
  const edge = cliff * fade(22 + 5 * spur, -11, rimDistance(x, z));
  let bed = 1.45 + fade(72, 108, r) * (max(h, -3 + jetty * 4.3, -3 + crossing * 2.57) - 1.45) + edge;
  if (bed < -1.05) {
    for (const [cx, cz, radius, depth] of diveBowls) {
      if (abs(x - cx) > radius || abs(z - cz) > radius) continue;
      const bowl = fade(radius, radius * 0.29, hypot(x - cx, z - cz));
      bed -= bowl * fade(-1.05, -1.36, bed) * (depth + knolls * 0.32);
    }
  }
  return denFloor(x, z, bed);
}

// Heights on both the server and the client interpolate *the same two triangles*
// as the ground mesh. A step onto a ford therefore agrees with the visible bank.
const cache = new Float32Array(stride * stride).fill(NaN);
function vertex(i, j) {
  const k = i + stride * j;
  if (Number.isNaN(cache[k])) cache[k] = elevation(i * TERRAIN_STEP - EXTENT, j * TERRAIN_STEP - EXTENT);
  return cache[k];
}
export function height(x, z) {
  const u = min(stride - 2, max(0, (x + EXTENT) / TERRAIN_STEP));
  const v = min(stride - 2, max(0, (z + EXTENT) / TERRAIN_STEP));
  const i = floor(u),
    j = floor(v),
    dx = u - i,
    dz = v - j;
  const a = vertex(i, j);
  if (!dx && !dz) return a;
  const b = vertex(i + 1, j + 1);
  return dx >= dz
    ? a * (1 - dx) + b * dz + vertex(i + 1, j) * (dx - dz)
    : a * (1 - dz) + b * dx + vertex(i, j + 1) * (dz - dx);
}

// The two connected western basins amplify the tide. Inland channels
// rise less so ordinary gravel fords stay open even during an eclipse.
// The surface vertex shader uses the same smoothstep on its 2 m grid.
export const tidalScale = (x, z) => 0.34 + 0.66 * fade(35, 108, min(-x, -z));
export const waterLevel = (x, z, sea = 0) => sea * tidalScale(x, z);
export const waterDepth = (x, z, sea) => max(0, waterLevel(x, z, sea) - height(x, z));
export const pond = (x, z, sea) => height(x, z) < waterLevel(x, z, sea);
export const deepWater = (x, z, sea) => waterDepth(x, z, sea) > MAX_WADE;
export const surface = (x, z, sea) => max(waterLevel(x, z, sea), height(x, z));
export const trees = [],
  rocks = [];
const cells = new Map(),
  key = (x, z) => Math.floor(x / 16) * 1000 + Math.floor(z / 16);
function obstacle(x, z, tree, size) {
  const o = { x, z, size, r: (tree ? 0.56 : 1.05) * size + 0.4 };
  // Root the canopy in existing solid footprints. Let fern trees take
  // over dry boulders as the forest thickens, without blocking new paths.
  const cover = habitat(x, z).jungle;
  if (cover > 0 && height(x, z) > .35 && cover > .45 + .44 * sin(3*x + z)) {
    o.jungle = true;
    if (!tree) o.size *= 1.35;
    tree = true;
  }
  (tree ? trees : rocks).push(o);
  const k = key(x, z);
  if (!cells.has(k)) cells.set(k, []);
  cells.get(k).push(o);
}
// Only the historical planting grid uses the old quadrants. Changing the
// sequence of random draws would move thousands of solid trunks and boulders.
const plantingZone = (x, z) => (x > 0 ? 1 : 0) + (z < 0 ? 2 : 0);
const rng = randomStream(1994);
for (let i = 0; i < 3600; i++) {
  const x = (rng() * 2 - 1) * (CORE_LIMIT - 1),
    z = (rng() * 2 - 1) * (CORE_LIMIT - 1);
  if (hypot(x, z) < 79 || abs(x) < 5 || abs(z) < 5 || abs(x + z) < 5) continue;
  const tree = rng() < [0.74, 0.86, 0.08, 0.21][plantingZone(x, z)] && !pond(x, z);
  obstacle(x, z, tree, 0.72 + rng() * 1.36);
}
const fringe = randomStream(13571);
for (let i = 0; i < 10400; i++) {
  const x = (fringe() * 2 - 1) * (LIMIT - 1),
    z = (fringe() * 2 - 1) * (LIMIT - 1);
  const area = plantingZone(x, z);
  if (max(abs(x), abs(z)) <= CORE_LIMIT || abs(x) < 6 || abs(z) < 6 || abs(abs(x) - abs(z)) < 8) continue;
  if (fringe() > [1, 0.86, 0.42, 0.65][area]) continue;
  const tree = fringe() < [0.9, 0.86, 0, 0.12][area] && !pond(x, z);
  const size = 0.74 + fringe() * 1.36;
  if (max(abs(x), abs(z)) > CORE_LIMIT + 3) obstacle(x, z, tree, size);
}
// The Bunkmanji outcrop (engine/bunkmanji.js): a knot of rock just past the camp ring with something buried in it.
export const BUNKMANJI_ROCK = { x: -80, z: 38, r: 1.7, yaw: Math.atan2(80, -38) };
// A flier or a swimming miner can cross the channel, but never the bank's obstacles.
export function blocked(x, z, crossWater = false, sea = 0) {
  // The central basin alone covers 558 m minus a maximum 34 m spur.
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(z) ||
    (x * x + z * z > 510 * 510 && rimDistance(x, z) < 0) ||
    denBlocked(x, z) ||
    (!crossWater && deepWater(x, z, sea)) ||
    (Math.abs(x) < 5.2 && Math.abs(z - 18) < 2.4) ||
    (x - BUNKMANJI_ROCK.x) ** 2 + (z - BUNKMANJI_ROCK.z) ** 2 < BUNKMANJI_ROCK.r ** 2
  )
    return true;
  const k = key(x, z);
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++) {
      const cell = cells.get(k + a * 1000 + b);
      if (cell?.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < o.r ** 2)) return true;
    }
  return false;
}
export function clearLine(a, b, sea = 0, crossWater = false) {
  const n = Math.ceil(distance(a, b) / 0.6);
  for (let i = 1; i < n; i++) if (blocked(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, crossWater, sea)) return false;
  return true;
}

// Snap old saves or wildlife destinations onto a nearby bank. Only run the
// spiral for points blocked by a trunk, rock or the deeper part of a channel.
export function nearestGround(x, z, sea = 0) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return { x: 0, z: 8 };
  x = min(LIMIT, max(-LIMIT, x));
  z = min(LIMIT, max(-LIMIT, z));
  // Bring legacy corners past the steep cliff face before searching for
  // a nearby bank. Leave valid positions on the rim untouched.
  if (rimDistance(x, z) < 0) {
    do {
      x *= .99;
      z *= .99;
    } while (rimDistance(x, z) < 28);
  }
  if (!blocked(x, z, false, sea)) return { x, z };
  for (let i = 1; i <= 256; i++) {
    const angle = i * 2.39996323,
      r = i * 0.42;
    const a = x + cos(angle) * r,
      b = z + sin(angle) * r;
    if (!blocked(a, b, false, sea)) return { x: a, z: b };
  }
  return { x: 0, z: 8 };
}
