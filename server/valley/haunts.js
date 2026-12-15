import { distance, region, rocks } from './land.js';

// Map pins are approaches a miner can stand on even at high tide. The
// surrounding landmarks follow the existing habitat, patrols and obstacles.
export const haunts = [
  ['blackwater', 'Blackwater', 535, 240, 69, 'Dive east for the Armoured plate. Watch for a sail.'],
  ['orchard', 'Bone Orchard', -488, -456, 42, 'Look for First Acid near the ribs. Gold ferns hide you from the pack.'],
  ['understory', 'Understory', 99, 71, 48, 'Look for tailed spiders beneath the egg sacs.'],
  ['molting', 'Molting Grounds', 573, -558, 43, 'Search for coal centipedes at night. One husk still has a tenant.'],
].map(([id, name, x, z, radius, hint]) => ({ id, name, x, z, radius, area: region(x, z), hint }));

export const hauntAt = (p) => haunts.find((site) => distance(site, p) <= site.radius);

// Use existing solid footprints so a saved miner never wakes up inside a
// trunk or husk. The landscape skips its ordinary spires at these points.
const bank = haunts.find((site) => site.id === 'blackwater');
export const stumps = rocks.filter((p) => distance(bank, p) < 54);
export const casts = [
  [565.6, -556.5, 1.7, 1.23],
  [577, -537.1, Math.PI, 0.88],
  [591, -539, -2.5, 0.86],
  [597.8, -573.5, -1, 1.19],
  [611.2, -551.8, -2.1, 0.94],
  [561, -535.2, 2.5, 0.73],
].map(([x, z, yaw, scale]) => ({ rock: rocks.find((r) => distance(r, { x, z }) < 0.25), yaw, scale }));
export const rootedRocks = new Set([...stumps, ...casts.map((c) => c.rock)]);
