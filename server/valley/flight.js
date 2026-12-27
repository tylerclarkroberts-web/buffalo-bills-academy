// Patrol and elevation are simulated once, so everyone sees the same dive.
// Height is in metres above the ground or water, independent of rig scale.
import { blocked, deepWater, distance, surface, inCamp } from './land.js';
import { BY_ID } from '../engine/creatures.js';

const profiles = {
  sirenobethylus: { cruise: 3.1, speed: 5.2, turn: 2.3, period: 3.7 },
  meganeuropsis: { cruise: 6.3, speed: 8.4, turn: 1.5, period: 6.1 },
  clatrotitan: { cruise: 5.4, speed: 7.2, turn: 1.6, period: 5.8 },
  coxoplectoptera: { cruise: 3.8, speed: 6.1, turn: 2.5, period: 3.9 },
  darwinylus: { cruise: 2.3, speed: 3.8, turn: 1.9, period: 4.3 },
  titanomyrma: { cruise: 3.9, speed: 4.8, turn: 1.3, period: 6.4 },
  kalligramma: { cruise: 4.6, speed: 3.6, turn: 1.1, period: 7.3 },
  mazothairos: { cruise: 5.5, speed: 6.1, turn: 1.2, period: 8.7 },
  jeholopsyche: { cruise: 3.2, speed: 4.2, turn: 1.8, period: 4.9 },
  cascoplecia: { cruise: 4.2, speed: 6.5, turn: 2.8, period: 3.2 },
};
export const flightProfile = (id) => profiles[id];
const winged = new Set(['dragonfly', 'lacewing', 'moth', 'cicada', 'lanternfly', 'caddisfly', 'queen-ant']);
export function flyingPet(b) {
  // Clean Stage II has its own anatomy. Only a botched rebuild can
  // actually be riding the stored variety chassis instead of its wings.
  if ((b.evo || b.style?.evo) === 1 && (b.style?.botched || b.botched) && b.style?.variety?.base) return false;
  return (
    !!profiles[b.species] ||
    b.species === 'megachile' ||
    b.species === 'ampulex' ||
    winged.has(BY_ID[b.species]?.look.kind)
  );
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const turn = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const floorAt = (a, sea) => surface(a.x, a.z, sea);
const above = (a, sea) => floorAt(a, sea) + (a.altitude || 0);

// Preserve normal ground reach on slopes. An overhead pass by itself
// can never count as a hit by the partner standing under it.
export function withinReach(a, b, sea) {
  const gap = distance(a, b);
  if (gap > 2.85) return false;
  if (!a.altitude && !b.altitude) return true;
  const vertical = Math.abs(above(a, sea) - above(b, sea));
  return vertical <= 1.85 && Math.hypot(gap, vertical) <= 2.85;
}

// Bank into a turn rather than pivoting on the spot. Insects can cross
// channels, but their landing spots and melee encounters need solid footing.
export function patrol(w, t, dt, profile, migration, sea) {
  const overWater = deepWater(w.x, w.z, sea);
  if (!w.dest || (!overWater && (t >= w.wanderAt || distance(w, w.dest) < 2.3))) {
    w.dest = w.home;
    for (let i = 0; i < 9; i++) {
      const a = w.yaw + (Math.random() - 0.5) * (i < 4 ? 2.4 : 6.28);
      const radius = (migration ? 20 : 8) + Math.random() * 12;
      const spot = { x: w.home.x + radius * Math.sin(a), z: w.home.z - radius * Math.cos(a) };
      if (distance(w, spot) >= 7 && !blocked(spot.x, spot.z, false, sea) && !inCamp(spot)) {
        w.dest = spot;
        break;
      }
    }
    w.wanderAt = t + 5 + Math.random() * 3;
  }
  const phase = ((t + (w.rhythm || 0)) * Math.PI * 2) / profile.period;
  const direction = Math.atan2(w.dest.x - w.x, w.z - w.dest.z);
  const bend = turn(direction - w.yaw + 0.28 * Math.sin(phase * 1.3));
  const yaw = w.yaw + clamp(bend, -profile.turn * dt, profile.turn * dt);
  const speed =
    profile.speed * (migration ? 1.23 : 1) * (1 + 0.16 * Math.sin(phase)) * (1 - 0.18 * Math.min(2, Math.abs(bend)));
  const step = speed * dt;
  w.behavior = 'fly';
  for (const offset of [0, 0.4, -0.4, 0.88, -0.88, 1.55, -1.55, Math.PI]) {
    const a = yaw + offset;
    const x = w.x + Math.sin(a) * step,
      z = w.z - Math.cos(a) * step;
    if (inCamp({ x, z }) || blocked(x, z, true) || (deepWater(x, z, sea) && w.altitude < 1.1)) continue;
    if (distance(w.home, { x, z }) > 32 && distance(w.home, { x, z }) >= distance(w, w.home)) continue;
    w.x = x;
    w.z = z;
    w.yaw = a;
    return;
  }
  w.dest = null;
}

function lift(a, desired, dt, previous, rate) {
  const last = previous.y;
  const floor = floorAt(a, previous.sea);
  const delta = floor + desired - last;
  const y = last + clamp(delta, -dt * rate, dt * rate);
  a.altitude = Math.abs(delta) <= dt * rate ? desired : clamp(y - floor, 0, 8);
  a.climb = clamp((above(a, previous.sea) - last) / dt, -rate, rate);
  const roll = clamp((turn(a.yaw - previous.yaw) / dt) * 0.29, -0.65, 0.65);
  a.bank = (a.bank || 0) + (roll - (a.bank || 0)) * (1 - Math.exp(-dt * 6));
  if (a.altitude < 0.08) a.bank = 0;
}

export function beforeFlight(a, sea) {
  return { sea, y: above(a, sea), yaw: a.yaw };
}

export function wildFlight(w, t, dt, previous, profile) {
  const phase = ((t + (w.rhythm || 0)) * Math.PI * 2) / profile.period;
  const cruise = profile.cruise;
  let desired = cruise * (1 + 0.22 * Math.sin(phase) + 0.09 * Math.cos(phase * 2.7));
  let rate = 3.9;
  if (w.ready || w.exposed > t || w.attack > 0) {
    desired = 0;
    rate = 11;
  } else if (w.aim) {
    // The wind-up lifts the animal, then it folds into a dive before impact.
    const dive = clamp((w.wind - 0.26) / 0.64, 0, 1);
    desired = Math.min(cruise + 0.8, 4.5) * (1 - dive * dive * (3 - 2 * dive));
    rate = 12;
  } else if (w.owner) {
    desired = 1.24 + 0.29 * Math.sin(phase * 2);
  } else if (w.behavior === 'feed' || w.behavior === 'sleep' || w.behavior === 'shelter') {
    desired = 0;
  } else if (w.behavior === 'lured') {
    desired = Math.min(desired, Math.max(0.1, (w.foodDistance - 1.5) * 0.49));
  } else if (w.behavior === 'flee') {
    desired = cruise + 2;
    rate = 6;
  } else if (w.behavior === 'defend' || w.behavior === 'stalk') {
    desired = 2.2 + 0.56 * Math.sin(phase * 1.4);
  }
  lift(w, desired, dt, previous, rate);
}

export function partnerFlight(p, previous, target, t, dt) {
  const b = p.partner;
  if (!b.hp) {
    b.altitude = b.climb = b.bank = 0;
    return;
  }
  let desired = 1.18 + Math.min(1.1, p.speed * 0.13) + 0.21 * Math.sin(2.7 * t + p.slot);
  if (target)
    desired = target.altitude > 0 ? clamp(above(target, previous.sea) - floorAt(b, previous.sea), 0, 7) : 0.48;
  else if (p.duel || b.swing || b.attack > 0) desired = 0.52;
  else if (p.sneaking || (p.safe && p.speed < 0.1)) desired = 0;
  lift(b, desired, dt, previous, 6.5);
}
