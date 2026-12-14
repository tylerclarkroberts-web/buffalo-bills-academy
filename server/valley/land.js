// Metres. Ground, collision and landmarks match on both sides of the wire.
// Ridge and river falloffs adapted from Briar Isle's shared terrain.
export const LIMIT = 456;
export const region = (x, z) => (x > 0 ? 1 : 0) + (z < 0 ? 2 : 0);
export const regions = ['Boot Marsh', 'Amberwood', 'The Dead Sea', 'Red Spillway'];
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const inCamp = (p) => Math.hypot(p.x, p.z) <= 68;
export const plots = Array.from({ length: 8 }, (_, i) => ({
  x: Math.round(49 * Math.sin((i * Math.PI) / 4)),
  z: Math.round(49 * Math.cos((i * Math.PI) / 4)),
}));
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
];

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

  for (const c of channels) {
    const t = c.vertical ? z : x;
    const q = c.rows[(t + EXTENT) / TERRAIN_STEP];
    const dx = x - q.x,
      dz = z - q.z;
    if (abs(dx) > 136 || abs(dz) > 136) continue;
    h = basin(h, hypot(dx, dz), q.r, q.depth);
  }
  for (const pool of lakes) {
    const dx = (x - pool.x) / pool.rx,
      dz = (z - pool.z) / pool.rz;
    if (abs(dx) > 5 || abs(dz) > 5) continue;
    const dist = hypot(dx, dz);
    const inlet = 0.09 * sin(x * 0.066 + z * 0.035) + 0.06 * cos(z * 0.091 + 0.017 * x);
    const d = dist + inlet * min(1, dist) * fade(2, 1.05, dist);
    const radius = min(pool.rx, pool.rz);
    h = basin(h, d * radius, radius, 1.59 + 0.22 * knolls);
  }
  // Keep the first climb beyond the camp boundary gentle.
  h = min(h, 1.45 + (r - 72) * 0.39);
  // The surveyor's arch and its trail need a dry footing in the Dead Sea delta.
  const jetty = fade(17, 6, hypot(x + 120, z + 141));
  const crossing = fade(15, 6, abs(x - 0.851 * z)) * fade(94, 114, -z) * fade(225, 170, -z);
  const edge = 27 * fade(437, 469, max(abs(x), abs(z)));
  return 1.45 + fade(72, 108, r) * (max(h, -3 + jetty * 4.3, -3 + crossing * 2.57) - 1.45) + edge;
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

export const waterDepth = (x, z) => max(0, -height(x, z));
export const pond = (x, z) => height(x, z) < 0;
export const deepWater = (x, z) => height(x, z) < -MAX_WADE;
export const trees = [],
  rocks = [];
const cells = new Map(),
  key = (x, z) => Math.floor(x / 16) * 1000 + Math.floor(z / 16);
const rng = randomStream(1994);
for (let i = 0; i < 3600; i++) {
  const x = (rng() * 2 - 1) * 455,
    z = (rng() * 2 - 1) * 455;
  if (Math.hypot(x, z) < 79 || Math.abs(x) < 5 || Math.abs(z) < 5 || Math.abs(x + z) < 5) continue;
  const tree = rng() < [0.74, 0.86, 0.08, 0.21][region(x, z)] && !pond(x, z);
  const size = 0.72 + rng() * 1.36;
  const o = { x, z, size, r: (tree ? 0.56 : 1.05) * size + 0.4 };
  (tree ? trees : rocks).push(o);
  const k = key(x, z);
  if (!cells.has(k)) cells.set(k, []);
  cells.get(k).push(o);
}
export function blocked(x, z) {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(z) ||
    max(abs(x), abs(z)) > LIMIT ||
    deepWater(x, z) ||
    (Math.abs(x) < 3 && Math.abs(z - 18) < 2.4)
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
export function clearLine(a, b) {
  const n = Math.ceil(distance(a, b) / 0.6);
  for (let i = 1; i < n; i++) if (blocked(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false;
  return true;
}

// Snap old saves or wildlife destinations onto a nearby bank. Only run the
// spiral for points blocked by a trunk, rock or the deeper part of a channel.
export function nearestGround(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return { x: 0, z: 8 };
  x = min(LIMIT, max(-LIMIT, x));
  z = min(LIMIT, max(-LIMIT, z));
  if (!blocked(x, z)) return { x, z };
  for (let i = 1; i <= 256; i++) {
    const angle = i * 2.39996323,
      r = i * 0.42;
    const a = x + cos(angle) * r,
      b = z + sin(angle) * r;
    if (!blocked(a, b)) return { x: a, z: b };
  }
  return { x: 0, z: 8 };
}
