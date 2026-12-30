// Shaft 13 Grapple Gun: buy once with Valley Scrip, then zip to a distant climbable tree.
// Pure targeting helpers are shared with the client so the reticle matches the server's pick.
import { blocked, distance, height, inCamp, nearestGround, surface } from './land.js';
import { lavaDistance } from './lava.js';
import { climbableTreesNear, CLIMB_TREE_MIN_SIZE } from './treeRocks.js';

export const GRAPPLE_GUN_ID = 'grapple-gun';
export const GRAPPLE_GUN_COST = 1200;
export const GRAPPLE_GUN = {
  id: GRAPPLE_GUN_ID,
  name: 'Grapple Gun',
  cost: GRAPPLE_GUN_COST,
  origin: 'Camp Zero Rigging Locker',
  summary:
    'Press O or tap Grapple to zip up a sturdy tree within 25 m, out of dinosaur reach. 30s between shots.',
};

export const GRAPPLE_RANGE = 25;
export const GRAPPLE_MIN_DIST = 3.6;
export const GRAPPLE_CONE = Math.PI / 3; // ±60° of facing counts as "in view"
export const GRAPPLE_COOLDOWN = 30;
export const GRAPPLE_ZIP_MIN = 0.8;
export const GRAPPLE_ZIP_MAX = 1.2;
export const GRAPPLE_HAUL_MULT = 1.45;

export const ownsGrappleGun = (h) => h?.campaign?.grappleGun === true;

// Facing vector for a yaw (same convention as movement and rock throws).
const facing = (yaw) => ({ x: Math.sin(yaw), z: -Math.cos(yaw) });

// Line of sight to the trunk: obstacles along the way block, but the target trunk itself does not.
export function grappleLineClear(p, tr, sea = 0) {
  const d = distance(p, tr);
  const n = Math.max(1, Math.ceil(d / 0.6));
  const stop = Math.max(0, d - (tr.r + 0.3));
  for (let i = 1; i < n; i++) {
    const u = i / n;
    if (d * u >= stop) break;
    const x = p.x + (tr.x - p.x) * u;
    const z = p.z + (tr.z - p.z) * u;
    if (blocked(x, z, false, sea) || lavaDistance(x, z) <= 0) return false;
    const eye = surface(p.x, p.z, sea) + 1.25;
    const branch = surface(tr.x, tr.z, sea) + tr.perchY + 0.6;
    if (height(x, z) > eye + (branch - eye) * u) return false;
  }
  return true;
}

// Best climbable tree in view: within range, in the facing cone, clear line.
// Score favours trees near the centre of view, then nearer trees.
export function bestGrappleTree(p, yaw, sea = 0) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return null;
  const y = Number.isFinite(yaw) ? yaw : p.yaw || 0;
  const f = facing(y);
  let best = null;
  let bestScore = -Infinity;
  for (const tr of climbableTreesNear(p, GRAPPLE_RANGE)) {
    if (tr.size < CLIMB_TREE_MIN_SIZE) continue;
    const dx = tr.x - p.x;
    const dz = tr.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > GRAPPLE_RANGE || d < GRAPPLE_MIN_DIST) continue;
    const cosA = (dx * f.x + dz * f.z) / d;
    const angle = Math.acos(Math.max(-1, Math.min(1, cosA)));
    if (angle > GRAPPLE_CONE) continue;
    if (!grappleLineClear(p, tr, sea)) continue;
    const score = cosA * 1.6 - (d / GRAPPLE_RANGE) * 0.6 + Math.min(0.2, (tr.size - CLIMB_TREE_MIN_SIZE) * 0.2);
    if (score > bestScore) {
      bestScore = score;
      best = tr;
    }
  }
  return best;
}

export function grappleZipDuration(p, tr) {
  const d = distance(p, tr);
  const base = GRAPPLE_ZIP_MIN + (GRAPPLE_ZIP_MAX - GRAPPLE_ZIP_MIN) * Math.max(0, Math.min(1, (d - GRAPPLE_MIN_DIST) / (GRAPPLE_RANGE - GRAPPLE_MIN_DIST)));
  return Number((p.acid ? base * GRAPPLE_HAUL_MULT : base).toFixed(2));
}

// Choose dry, unobstructed ground at the foot of the destination tree.
function grappleLanding(p, tr, sea) {
  const angle = Math.atan2(p.x - tr.x, p.z - tr.z);
  for (const extra of [0.8, 1.4, 2.0]) {
    for (let k = 0; k < 12; k++) {
      const step = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2);
      const a = angle + step * Math.PI / 6;
      const d = tr.r + extra;
      const x = tr.x + Math.sin(a) * d;
      const z = tr.z + Math.cos(a) * d;
      if (!blocked(x, z, false, sea) && lavaDistance(x, z) > 0 && !inCamp({ x, z })) return { x, z };
    }
  }
  const spot = nearestGround(tr.x + Math.sin(angle) * (tr.r + 0.8), tr.z + Math.cos(angle) * (tr.r + 0.8), sea);
  return spot;
}

// Reasons the miner cannot fire right now, independent of targeting.
export function grappleBlockedReason(p, h, t, biting = false) {
  if (!ownsGrappleGun(h)) return 'unowned';
  if (!p || p.hp <= 0) return 'down';
  if (p.burned) return 'burned';
  if (p.tree) return 'inTree';
  if (p.safe || inCamp(p)) return 'camp';
  if (p.swimming || p.diving) return 'swimming';
  // Pursuit is fine (escaping is the point); only duels, trainer battles and nuisance encounters lock actions.
  if (p.duel || p.hunt || p.target || p.trainerBattle || p.nuisanceEncounter) return 'busy';
  if (p.hurt > 0 || biting) return 'bitten';
  const cd = (p.grappleCooldownUntil || 0) - t;
  if (cd > 0.05) return 'cooldown';
  return null;
}

export function startGrapple(p, h, m, t, sea, note, biting = false) {
  const why = grappleBlockedReason(p, h, t, biting);
  if (why === 'unowned') {
    note?.('No Grapple Gun · Buy one in the Shaft 13 store (Gear tab).');
    return false;
  }
  if (why === 'burned') {
    note?.('Too burned to grapple — crawl back to Nurse Hikari at camp.');
    return false;
  }
  if (why === 'camp') {
    note?.('Safe in camp — no need to grapple here.');
    return false;
  }
  if (why === 'bitten') {
    note?.('Bitten! Shake it off before grappling.');
    return false;
  }
  if (why === 'cooldown') {
    note?.('Grapple rewinding · Ready in ' + Math.ceil((p.grappleCooldownUntil || 0) - t) + 's');
    return false;
  }
  if (why) return false;
  const yaw = Number.isFinite(m?.yaw) ? m.yaw : p.yaw;
  const tr = bestGrappleTree(p, yaw, sea);
  if (!tr) {
    note?.('No sturdy tree in view within ' + GRAPPLE_RANGE + ' m.');
    return false;
  }
  const dur = grappleZipDuration(p, tr);
  const landing = grappleLanding(p, tr, sea);
  const angle = Math.atan2(p.x - tr.x, p.z - tr.z);
  const perchDist = Math.max(0.35, tr.r * 0.65);
  // Same perched state a normal climb uses, flagged as a grapple for the zip arc and rope.
  p.tree = {
    id: tr.id,
    x: tr.x,
    z: tr.z,
    r: tr.r,
    perchY: tr.perchY,
    perchX: Number((tr.x + Math.sin(angle) * perchDist).toFixed(2)),
    perchZ: Number((tr.z + Math.cos(angle) * perchDist).toFixed(2)),
    returnX: p.x,
    returnZ: p.z,
    landX: landing.x,
    landZ: landing.z,
    phase: 'climbing',
    start: t,
    ready: t + dur,
    startHp: p.hp,
    grapple: true,
  };
  p.grappleCooldownUntil = t + dur + GRAPPLE_COOLDOWN;
  p.sneaking = false;
  p.running = false;
  p.dodge = 0;
  p.speed = 0;
  p.vx = 0;
  p.vz = 0;
  p.input = null;
  p.altitude = 0.05;
  note?.('Grapple away!');
  return true;
}

export function grappleView(p, h, t, sea = 0, biting = false) {
  if (!ownsGrappleGun(h)) return { owned: false };
  const cd = Math.max(0, Number(((p.grappleCooldownUntil || 0) - t).toFixed(1)));
  const why = grappleBlockedReason(p, h, t, biting);
  let target = null;
  if (!why || why === 'cooldown') {
    const tr = bestGrappleTree(p, p.yaw, sea);
    if (tr) target = { id: tr.id, x: tr.x, z: tr.z, r: tr.r, perchY: tr.perchY };
  }
  return {
    owned: true,
    cooldown: cd,
    blocked: why,
    ready: !why && !!target,
    target,
    grappling: !!(p.tree && p.tree.grapple && p.tree.phase === 'climbing'),
  };
}
