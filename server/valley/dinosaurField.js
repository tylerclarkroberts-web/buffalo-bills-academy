import { blocked, clearLine, distance, height, pond, surface } from './land.js';
import { lavaDistance } from './lava.js';
import { dinosaurTrails } from './dinosaurTrails.js';

export const dinosaurs = {
  triceratops: { name: 'Triceratops', pace: 1.56, note: 'Three horns. Four feet. One extremely thorough lawn mower.' },
  brachiosaurus: {
    name: 'Brachiosaurus',
    pace: 1.36,
    note: 'The top of the tree went missing first. I have withdrawn my complaint against the wind.',
  },
  parasaurolophus: {
    name: 'Parasaurolophus',
    pace: 1.9,
    note: 'Answered the shift whistle. Still waiting on a timecard.',
  },
  brontosaurus: {
    name: 'Brontosaurus',
    pace: 1.42,
    note: 'We were both here for the ferns. He took the top floor.',
  },
  velociraptor: {
    name: 'Velociraptor',
    pace: 3.6,
    predator: true,
    note: 'I kept an eye on the one in front of me. This used up both of my eyes.',
  },
  spinosaurus: {
    name: 'Spinosaurus',
    pace: 2.45,
    predator: true,
    note: 'The sail went upstream. I waited for the boat. There was no boat.',
  },
  tyrannosaurus: {
    predator: true,
    name: 'Tyrannosaurus rex',
    pace: 2.35,
    note: 'I counted the teeth twice. I would like to be transferred to payroll.',
  },
};
// Only a beam aimed at a creature can give you away. Line of sight,
// darkness and species-specific cover are checked by the caller.
export const lampReaches = (p, a) =>
  p.lamp && distance(p, a) <= 35 && Math.cos(p.yaw - Math.atan2(a.x - p.x, p.z - a.z)) >= Math.cos(Math.PI / 6);
export const predator = 'tyrannosaurus';
export const isPredator = (species) => !!dinosaurs[species]?.predator;

// Shared by observation, pursuit and footfalls. Facing is deliberately
// separate so a miner can turn towards a sound and see its source.
export function sightLine(a, p, sea) {
  const amphibious = a.species === 'spinosaurus';
  if (!clearLine(a, p, sea, amphibious)) return false;
  const eye = surface(a.x, a.z, sea) + (a.species === 'velociraptor' ? 1.56 : a.swimming ? 1.2 : 3.8),
    body = surface(p.x, p.z, sea) + (p.swimming ? 0.4 : p.sneaking ? 0.82 : 1.5);
  const n = Math.ceil(distance(a, p) / 1.5);
  for (let i = 1; i < n; i++) {
    const f = i / n;
    if (height(a.x + (p.x - a.x) * f, a.z + (p.z - a.z) * f) > eye + (body - eye) * f) return false;
  }
  return true;
}

// Only one pack member can commit to a pounce at a time. The HUD, Look
// button and sound mix should all track that particular animal.
export function pursuer(animals = []) {
  return animals.find((a) => a.targeting && a.aim) || animals.find((a) => a.targeting);
}
export const shelterRadius = 2.45;
export function validDinosaurLog(log) {
  return (
    log === undefined ||
    (Array.isArray(log) &&
      new Set(log).size === log.length &&
      log.every((id) => typeof id === 'string' && Object.hasOwn(dinosaurs, id)))
  );
}

// Follow distance along the path, including bends.
function crossing({ points }, fraction) {
  let left = 0;
  for (let i = 1; i < points.length; i++) left += distance(points[i - 1], points[i]) * fraction;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      d = distance(a, b);
    if (d > 0 && left <= d) {
      const dx = (b.x - a.x) / d,
        dz = (b.z - a.z) / d;
      return { x: a.x + dx * left, z: a.z + dz * left, dx, dz };
    }
    left -= d;
  }
}
export const crossings = dinosaurTrails.map((route) => {
  const { x, z } = crossing(route, 0.5);
  return { area: route.area, x, z };
});

// Gold-tipped ferns use the same positions on both sides of the wire.
export const hides = [];
for (const route of dinosaurTrails) {
  for (const f of [0.22, 0.5, 0.78]) {
    const c = crossing(route, f);
    for (const offset of [9, -9, 13, -13, 18, -18, 23, -23]) {
      const x = c.x + c.dz * offset,
        z = c.z - c.dx * offset;
      if (
        !clearLine(c, { x, z }, 1.04) ||
        Math.hypot(x, z) < 76 ||
        lavaDistance(x, z) < 5 ||
        hides.some((h) => distance(h, { x, z }) < 9)
      )
        continue;
      if (
        [
          [0, 0],
          [2, 0],
          [-2, 0],
          [0, 2],
          [0, -2],
        ].some(([u, v]) => blocked(x + u, z + v, false, 1.04) || pond(x + u, z + v, 1.04))
      )
        continue;
      hides.push({ x, z, area: route.area });
      break;
    }
  }
}
export const nearbyHide = (p) =>
  hides.find((h) => Math.abs(h.x - p.x) < shelterRadius && distance(h, p) < shelterRadius);
