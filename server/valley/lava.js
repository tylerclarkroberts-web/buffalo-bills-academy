import { TERRAIN_STEP as step } from './land.js';

// Downhill fissures. Each run goes from vent to cooling pool, with points
// [east, south, radius] in metres. Leave the diagonal survey route open.
export const lavaFlows = [
  [
    [145, -76, 2.5],
    [138, -73, 3.4],
    [131, -70, 3],
    [125, -66, 2.5],
    [117, -62, 3.8],
  ],
  [
    [436, -92, 3.2],
    [422, -96, 4.4],
    [411, -99, 3.5],
    [403, -99, 2.6],
    [399, -104, 4.4],
  ],
  [
    [281, -430, 2.7],
    [281, -438, 3.1],
    [275, -452, 4.6],
    [269, -466, 2.8],
    [266, -473, 4.3],
    [259, -476, 5.4],
  ],
  [
    [560, -508, 5],
    [554, -494, 3.6],
    [550, -487, 4],
    [543, -483, 2.8],
    [535, -477, 4.1],
    [526, -472, 5.5],
    [514, -470, 6],
  ],
  [
    [608, -525, 4.5],
    [602, -539, 3.6],
    [600, -547, 3.1],
    [596, -554, 3.5],
    [590, -560, 5.3],
    [583, -564, 5.6],
  ],
  [
    [420, -610, 3.2],
    [433, -614, 3.5],
    [449, -622, 4.1],
    [464, -628, 3.5],
    [471, -631, 3],
    [478, -634, 5.8],
  ],
  [
    [480, -261, 4.3],
    [485, -276, 3.6],
    [489, -292, 5.5],
    [493, -299, 3.1],
    [495, -307, 2.4],
  ],
  [
    [121, -540, 5],
    [128, -544, 3.2],
    [141, -553, 4.4],
    [149, -555, 6],
    [157, -555, 3.4],
    [172, -550, 2.9],
    [179, -547, 5.7],
  ],
  [
    [513, -539, 4.2],
    [499, -531, 2.9],
    [492, -527, 3.4],
    [486, -521, 4.3],
    [480, -507, 4.1],
    [480, -499, 3.4],
    [474, -493, 5.7],
  ],
];

// Paint the field on the exact same triangle grid as the terrain. Both the
// bright line in the renderer and the server's heat check interpolate these
// samples, including through bends. Broken edges follow the cooling crust.
export const lavaBeds = lavaFlows.map((path) => {
  const edge = (axis, sign) => step * sign * Math.ceil(Math.max(...path.map((p) => sign * p[axis] + p[2] + 12)) / step);
  const x = edge(0, -1),
    z = edge(1, -1);
  const width = (edge(0, 1) - x) / step + 1,
    depth = (edge(1, 1) - z) / step + 1;
  const field = new Float32Array(width * depth).fill(Infinity);
  for (let k = 1; k < path.length; k++) {
    const [u, v, r] = path[k - 1],
      [a, b, radius] = path[k];
    const dx = a - u,
      dz = b - v,
      lengthSq = dx * dx + dz * dz;
    for (let i = 0; i < field.length; i++) {
      const px = x + (i % width) * step - u,
        pz = z + Math.floor(i / width) * step - v;
      const t = Math.max(0, Math.min(1, (px * dx + pz * dz) / lengthSq));
      const d = Math.hypot(px - t * dx, pz - t * dz) - r - (radius - r) * t;
      field[i] = Math.min(d, field[i]);
    }
  }
  for (let i = 0; i < field.length; i++) {
    const a = x + (i % width) * step,
      b = z + Math.floor(i / width) * step;
    field[i] += 0.45 * Math.sin(a * 0.86 + b * 0.45) + 0.32 * Math.cos(b * 1.23 - a * 0.21);
  }
  return { x, z, width, depth, field };
});

export function lavaDistance(x, z) {
  let closest = Infinity;
  for (const bed of lavaBeds) {
    const u = (x - bed.x) / step,
      v = (z - bed.z) / step;
    if (u < 0 || v < 0 || u >= bed.width - 1 || v >= bed.depth - 1) continue;
    const i = Math.floor(u),
      j = Math.floor(v),
      dx = u - i,
      dz = v - j;
    const { field, width } = bed;
    const a = i + j * width,
      b = a + width + 1;
    const d =
      dx >= dz
        ? field[a] * (1 - dx) + field[b] * dz + field[a + 1] * (dx - dz)
        : field[a] * (1 - dz) + field[b] * dx + field[b - 1] * (dz - dx);
    closest = Math.min(closest, d);
  }
  return closest;
}

export function burnMiner(p, t) {
  if (p.timers.lava > t || lavaDistance(p.x, p.z) > 0) return;
  // One brief brush stings. Staying in the flow or dashing through it burns.
  p.timers.lava = t + 0.75;
  p.hp = Math.max(0, p.hp - 12);
  p.hurt = 0.36;
}
