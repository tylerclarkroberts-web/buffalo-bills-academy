// The room, movement and camera share a single cross section of Cinder Ridge.
// Local +Z points out of the mouth. Only the journal entries survive a visit.
export const den = { x: 540, y: 14.8, z: -672 };
// Step into the gap beneath the cut string on the shift roll.
export const resident = { x: den.x + 0.74, z: den.z - 7 };
export const sections = [
  // z, centre, tunnel radius, ridge radius, vault, crest
  [-13, 0, 0, 6, 4, 8],
  [-11.5, 0, 3.5, 9, 5, 11],
  [-9, 0, 6.2, 10, 6, 12],
  [-6, 0, 7.35, 10.5, 7.2, 12.5],
  [-2, 0, 7.3, 10, 7.3, 10.8],
  [1, 0, 6.1, 10, 6.5, 10],
  [3, 1.5, 4.5, 9.5, 6, 9],
  [5, 2.42, 2.95, 8, 5.8, 9],
  [8, 2.42, 2.65, 7.2, 5.4, 8.7],
  [11.5, 2, 2.95, 6.5, 5.5, 8],
];

export const keepsakes = [
  { id: 'roll', name: 'Shift roll', x: 0, z: -9.6, yaw: 0, w: 3.45, d: 0.95,
    text: 'Four wooden miners on strings. Three marked GUILTY. The cut string on hook five is tagged COUNTY.' },
  { id: 'coffin', name: 'Open coffin', x: -4.6, z: -5.3, yaw: 1.15, w: 2.3, d: 1,
    text: 'A rubbing of the Inspector’s timecard under the pillow. The space for OUT is blank.' },
  { id: 'supper', name: 'Table for two', x: 4.3, z: -4.5, yaw: -1.08, w: 2.12, d: 1.28,
    text: 'Two cups and a bowl of carved teeth. The gold one is engraved HEESHEE.' },
];

const clamp = (a) => Math.max(0, Math.min(1, a));
export const nearDen = (x, z) => Math.abs(x - den.x) < 15 && Math.abs(z - den.z) < 19;

export function denFloor(x, z, bed) {
  if (!nearDen(x, z)) return bed;
  const edge = Math.max(0, (Math.abs(x - den.x) - 8) / 7, (den.z - z - 12) / 7, (z - den.z - 5) / 14);
  return den.y + (bed - den.y) * edge * edge * (3 - 2 * edge);
}

function sectionAt(x, z, inside) {
  if (!nearDen(x, z)) return false;
  const local = z - den.z;
  if (local < sections[0][0] || local > sections.at(-1)[0]) return false;
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1], b = sections[i];
    if (local > b[0]) continue;
    const t = (local - a[0]) / (b[0] - a[0]);
    const dx = Math.abs(x - den.x - a[1] - (b[1] - a[1]) * t);
    const room = dx < a[2] + (b[2] - a[2]) * t - 0.65;
    return inside ? room : !room && dx <= a[3] + (b[3] - a[3]) * t + 0.3;
  }
}

export const denWall = (x, z) => sectionAt(x, z, false);
export const inDen = (x, z) => sectionAt(x, z, true);

export function denBlocked(x, z) {
  if (!nearDen(x, z)) return false;
  if (denWall(x, z)) return true;
  return keepsakes.some((k) => {
    const dx = x - den.x - k.x, dz = z - den.z - k.z;
    const c = Math.cos(k.yaw), s = Math.sin(k.yaw);
    return Math.abs(dx * c - dz * s) < k.w / 2 + 0.36 &&
      Math.abs(dx * s + dz * c) < k.d / 2 + 0.36;
  });
}

export function denSites(p) {
  if (p.safe || p.hunt || p.target || p.duel || p.z > den.z + 1 || !inDen(p.x, p.z)) return [];
  return keepsakes.filter((k) => Math.hypot(p.x - den.x - k.x, p.z - den.z - k.z) <= 3.6)
    .map(({ id, name, x, z }) => ({ id, kind: 'keepsake', name, x: x + den.x, z: z + den.z }));
}

export function validKeepsakes(h) {
  const ids = h.keepsakes;
  return ids === undefined || (Array.isArray(ids) && ids.length <= keepsakes.length &&
    ids.length === new Set(ids).size && ids.every((id) => keepsakes.some((k) => k.id === id)));
}

export class VisitorDen {
  reveals = new WeakMap();

  inspect(p, h, id, time) {
    if (!denSites(p).some((k) => k.id === id)) return;
    const read = (h.keepsakes ??= []);
    if (!read.includes(id)) read.push(id);
    this.step(p, h, time);
    return keepsakes.find((k) => k.id === id).text;
  }

  step(p, h, time, threatened = false) {
    if (h.keepsakes?.length !== keepsakes.length) return;
    if (threatened || p.hunt || p.duel || p.target || !inDen(p.x, p.z)) {
      this.reveals.delete(p);
    } else if (p.z < den.z + 1 && !this.reveals.has(p)) {
      this.reveals.set(p, time);
    }
  }

  view(p, h) {
    if (!inDen(p.x, p.z)) return;
    return { depth: clamp((den.z + sections.at(-1)[0] - p.z) / 10.5),
      found: h.keepsakes?.length || 0, reveal: this.reveals.get(p) };
  }
}
