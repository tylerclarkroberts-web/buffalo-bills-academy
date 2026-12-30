// Server-authoritative tree climbing & rock distraction mechanics for Shaft 13.
// Pure constants and deterministic geometry helpers are also imported by the client.
import { deepWater, distance, inCamp, nearestGround, rocks, trees } from './land.js';
import { lavaDistance } from './lava.js';

export const CLIMB_TREE_MIN_SIZE = 1.25;
export const CLIMB_RANGE = 2.6;
export const CLIMB_DURATION = 1.0;
export const CLIMB_HAUL_DURATION = 1.5;
export const TREE_COOLDOWN = 20;
export const TREE_WAIT_MIN = 8;
export const TREE_WAIT_MAX = 15;

export const MAX_ROCKS = 3;
export const ROCK_REGEN_SECONDS = 45;
export const ROCK_THROW_COOLDOWN = 1.6;
export const ROCK_MIN_DIST = 4;
export const ROCK_MAX_DIST = 26;
export const ROCK_DEFAULT_DIST = 15;
export const ROCK_NOISE_BASE_RADIUS = 28;
export const ROCK_NOISE_SNEAK_BONUS = 6;
export const ROCK_PURSUIT_BASE_CHANCE = 0.12;
export const ROCK_GUARD_MAX_PULL = 34;
export const ROCK_NUISANCE_MAX_PULL = 28;
export const ROCK_PILE_RANGE = 3.2;
export const ROCK_PILE_COOLDOWN = 30;

const CELL_SIZE = 16;
const cellKey = (x, z) => Math.floor(x / CELL_SIZE) * 1000 + Math.floor(z / CELL_SIZE);

// Build deterministic climbable tree index from server/valley/land.js trees.
export const climbableTrees = [];
const treeCells = new Map();
for (let i = 0; i < trees.length; i++) {
  const tr = trees[i];
  if (tr.size < CLIMB_TREE_MIN_SIZE) continue;
  if (inCamp(tr) || deepWater(tr.x, tr.z, 0) || lavaDistance(tr.x, tr.z) < 4) continue;
  const perchY = Number((3.3 + Math.min(2.1, (tr.size - CLIMB_TREE_MIN_SIZE) * 2.2)).toFixed(2));
  const entry = {
    id: 'tree-' + i,
    index: i,
    x: tr.x,
    z: tr.z,
    size: tr.size,
    r: tr.r,
    perchY,
  };
  climbableTrees.push(entry);
  const k = cellKey(tr.x, tr.z);
  if (!treeCells.has(k)) treeCells.set(k, []);
  treeCells.get(k).push(entry);
}

// Build deterministic rock pickup piles beside selected boulders outside camp.
export const rockPiles = [];
const pileCells = new Map();
for (let i = 0; i < rocks.length; i += 14) {
  const rk = rocks[i];
  if (inCamp(rk) || deepWater(rk.x, rk.z, 0) || lavaDistance(rk.x, rk.z) < 4) continue;
  const angle = (i * 2.39996) % (Math.PI * 2);
  const offset = rk.r + 0.85;
  const x = Number((rk.x + Math.sin(angle) * offset).toFixed(2));
  const z = Number((rk.z - Math.cos(angle) * offset).toFixed(2));
  if (inCamp({ x, z }) || deepWater(x, z, 0)) continue;
  const entry = {
    id: 'pile-' + i,
    x,
    z,
    r: 0.7,
  };
  rockPiles.push(entry);
  const k = cellKey(x, z);
  if (!pileCells.has(k)) pileCells.set(k, []);
  pileCells.get(k).push(entry);
}

export function nearestClimbableTree(p, maxGap = CLIMB_RANGE) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return null;
  const k = cellKey(p.x, p.z);
  let best = null;
  let bestGap = maxGap;
  for (let a = -1; a <= 1; a++) {
    for (let b = -1; b <= 1; b++) {
      const cell = treeCells.get(k + a * 1000 + b);
      if (!cell) continue;
      for (const tr of cell) {
        const gap = distance(p, tr) - tr.r;
        if (gap <= bestGap) {
          bestGap = gap;
          best = tr;
        }
      }
    }
  }
  return best;
}

export function climbableTreesNear(p, radius = 26) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return [];
  const span = Math.ceil(radius / CELL_SIZE);
  const k = cellKey(p.x, p.z);
  const out = [];
  for (let a = -span; a <= span; a++) {
    for (let b = -span; b <= span; b++) {
      const cell = treeCells.get(k + a * 1000 + b);
      if (!cell) continue;
      for (const tr of cell) {
        if (distance(p, tr) <= radius) out.push(tr);
      }
    }
  }
  return out;
}

export function nearestRockPile(p, maxGap = ROCK_PILE_RANGE) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return null;
  const k = cellKey(p.x, p.z);
  let best = null;
  let bestDist = maxGap;
  for (let a = -1; a <= 1; a++) {
    for (let b = -1; b <= 1; b++) {
      const cell = pileCells.get(k + a * 1000 + b);
      if (!cell) continue;
      for (const pile of cell) {
        const d = distance(p, pile);
        if (d <= bestDist) {
          bestDist = d;
          best = pile;
        }
      }
    }
  }
  return best;
}

export function rockPilesNear(p, radius = 36) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return [];
  const span = Math.ceil(radius / CELL_SIZE);
  const k = cellKey(p.x, p.z);
  const out = [];
  for (let a = -span; a <= span; a++) {
    for (let b = -span; b <= span; b++) {
      const cell = pileCells.get(k + a * 1000 + b);
      if (!cell) continue;
      for (const pile of cell) {
        if (distance(p, pile) <= radius) out.push(pile);
      }
    }
  }
  return out;
}

export const isClimbing = (p) => p?.tree?.phase === 'climbing';
export const isPerched = (p) => p?.tree?.phase === 'perched';
export const inTree = (p) => Boolean(p?.tree);

export function treeAltitude(p, t) {
  if (!p?.tree) return 0;
  if (p.tree.phase === 'perched') return p.tree.perchY;
  const dur = Math.max(0.1, p.tree.ready - p.tree.start);
  const u = Math.max(0, Math.min(1, (t - p.tree.start) / dur));
  const eased = 1 - (1 - u) * (1 - u);
  return Number((p.tree.perchY * eased).toFixed(3));
}

export function ensureRockState(h, t) {
  if (!h) return { count: MAX_ROCKS, regenIn: 0 };
  if (!Number.isFinite(h.rocks)) {
    h.rocks = MAX_ROCKS;
    delete h.rockRegenAt;
  } else {
    h.rocks = Math.max(0, Math.min(MAX_ROCKS, Math.floor(h.rocks)));
  }
  if (h.rocks >= MAX_ROCKS) {
    delete h.rockRegenAt;
    return { count: MAX_ROCKS, regenIn: 0 };
  }
  if (!Number.isFinite(h.rockRegenAt)) {
    h.rockRegenAt = t + ROCK_REGEN_SECONDS;
  } else if (t >= h.rockRegenAt) {
    const gained = 1 + Math.floor((t - h.rockRegenAt) / ROCK_REGEN_SECONDS);
    h.rocks = Math.min(MAX_ROCKS, h.rocks + gained);
    if (h.rocks >= MAX_ROCKS) delete h.rockRegenAt;
    else h.rockRegenAt = t + ROCK_REGEN_SECONDS;
  }
  return {
    count: h.rocks,
    regenIn: h.rockRegenAt ? Math.max(0, Number((h.rockRegenAt - t).toFixed(1))) : 0,
  };
}

export function startClimb(p, t, sea, note) {
  if (!p || p.hp <= 0) return false;
  if (p.burned) {
    note?.('Too burned to climb — crawl back to Nurse Hikari at camp.');
    return false;
  }
  if (p.tree) return false;
  if (p.safe || inCamp(p)) {
    note?.('Safe in camp — no need to climb here.');
    return false;
  }
  if (p.swimming || p.diving || p.duel || p.hunt || p.target || p.trainerBattle || p.nuisanceEncounter) {
    return false;
  }
  const cd = (p.treeCooldownUntil || 0) - t;
  if (cd > 0.05) {
    note?.('Catch your breath · Climb ready in ' + Math.ceil(cd) + 's');
    return false;
  }
  const tr = nearestClimbableTree(p, CLIMB_RANGE);
  if (!tr) {
    note?.('Move closer to a sturdy tree trunk to climb.');
    return false;
  }
  const dur = p.acid ? CLIMB_HAUL_DURATION : CLIMB_DURATION;
  const angle = Math.atan2(p.x - tr.x, p.z - tr.z);
  const perchDist = Math.max(0.35, tr.r * 0.65);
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
    phase: 'climbing',
    start: t,
    ready: t + dur,
    startHp: p.hp,
  };
  p.sneaking = false;
  p.running = false;
  p.dodge = 0;
  p.speed = 0;
  p.vx = 0;
  p.vz = 0;
  p.input = null;
  p.altitude = 0.05;
  return true;
}

// Once perched after a grapple, come down beneath the destination tree.
// An unfinished zip returns to its starting point, as an interrupted climb does.
export function treeDescent(p, sea) {
  const tr = p.tree;
  if (tr.grapple && tr.phase === 'perched' && Number.isFinite(tr.landX) && Number.isFinite(tr.landZ))
    return nearestGround(tr.landX, tr.landZ, sea);
  return nearestGround(tr.returnX, tr.returnZ, sea);
}

export function climbDown(p, t, sea, note) {
  if (!p?.tree) return false;
  const spot = treeDescent(p, sea);
  p.x = spot.x;
  p.z = spot.z;
  p.tree = null;
  p.altitude = 0;
  p.speed = 0;
  p.vx = 0;
  p.vz = 0;
  p.treeCooldownUntil = t + TREE_COOLDOWN;
  note?.('Climbed down · Keep quiet.');
  return true;
}

export function stepPlayerTree(p, t, sea, note) {
  if (!p?.tree) {
    if (p) p.altitude = 0;
    return;
  }
  if (p.hp <= 0 || p.burned) {
    const spot = treeDescent(p, sea);
    p.x = spot.x;
    p.z = spot.z;
    p.tree = null;
    p.altitude = 0;
    return;
  }
  if (p.tree.phase === 'climbing') {
    if (p.hp < p.tree.startHp) {
      // Interrupted mid-climb by a hit before reaching the branches!
      const spot = nearestGround(p.tree.returnX, p.tree.returnZ, sea);
      p.x = spot.x;
      p.z = spot.z;
      p.tree = null;
      p.altitude = 0;
      p.treeCooldownUntil = t + 5;
      note?.('Knocked off the trunk before reaching the branches!');
      return;
    }
    const dur = Math.max(0.1, p.tree.ready - p.tree.start);
    const u = Math.max(0, Math.min(1, (t - p.tree.start) / dur));
    if (p.tree.grapple) {
      // Grapple zip: smooth ease-in-out glide along the line, lifted into a gentle arc.
      const e = u * u * (3 - 2 * u);
      p.x = p.tree.returnX + (p.tree.perchX - p.tree.returnX) * e;
      p.z = p.tree.returnZ + (p.tree.perchZ - p.tree.returnZ) * e;
      const span = Math.hypot(p.tree.perchX - p.tree.returnX, p.tree.perchZ - p.tree.returnZ);
      const arc = Math.min(2.2, 0.6 + span * 0.07);
      p.altitude = Number((p.tree.perchY * e + 4 * arc * e * (1 - e)).toFixed(3));
    } else {
      p.x = p.tree.returnX + (p.tree.perchX - p.tree.returnX) * u;
      p.z = p.tree.returnZ + (p.tree.perchZ - p.tree.returnZ) * u;
      p.altitude = treeAltitude(p, t);
    }
    if (t >= p.tree.ready) {
      p.tree.phase = 'perched';
      p.x = p.tree.perchX;
      p.z = p.tree.perchZ;
      p.altitude = p.tree.perchY;
      note?.('Safe in the branches · Wait for dinosaurs to lose interest.');
    }
  } else {
    p.x = p.tree.perchX;
    p.z = p.tree.perchZ;
    p.altitude = p.tree.perchY;
  }
}

export function pickupRockPile(p, h, t, note) {
  if (!p || !h || p.burned || p.safe || p.tree || p.swimming || p.diving) return false;
  const { count } = ensureRockState(h, t);
  if (count >= MAX_ROCKS) {
    note?.('Pockets full (' + MAX_ROCKS + '/' + MAX_ROCKS + ' rocks).');
    return false;
  }
  const pile = nearestRockPile(p, ROCK_PILE_RANGE);
  if (!pile) {
    note?.('No rock pile within reach.');
    return false;
  }
  p.pileCooldowns ??= new Map();
  const readyAt = p.pileCooldowns.get(pile.id) || 0;
  if (readyAt > t) {
    note?.('Already scooped these pebbles · Try another pile.');
    return false;
  }
  h.rocks = MAX_ROCKS;
  delete h.rockRegenAt;
  p.pileCooldowns.set(pile.id, t + ROCK_PILE_COOLDOWN);
  note?.('Scooped up rocks (' + MAX_ROCKS + '/' + MAX_ROCKS + ').');
  return true;
}

export function throwRock(p, h, m, t, sea, stealth, thrownRocks, note, serialRef) {
  if (!p || !h || p.hp <= 0) return null;
  if (p.burned) {
    note?.('Too burned to throw rocks — crawl back to Nurse Hikari at camp.');
    return null;
  }
  if (p.safe || inCamp(p)) {
    note?.('Save your rocks for the wild.');
    return null;
  }
  if (p.swimming || p.diving || p.duel || p.hunt || p.trainerBattle || p.nuisanceEncounter || isClimbing(p)) {
    return null;
  }
  if ((p.rockThrowCooldownUntil || 0) > t) return null;
  const { count } = ensureRockState(h, t);
  if (count <= 0) {
    const secs = h.rockRegenAt ? Math.ceil(Math.max(1, h.rockRegenAt - t)) : ROCK_REGEN_SECONDS;
    note?.('Out of rocks · Grab a rock pile or wait ' + secs + 's.');
    return null;
  }

  let dx, dz;
  if (Number.isFinite(m?.x) && Number.isFinite(m?.z)) {
    dx = m.x - p.x;
    dz = m.z - p.z;
    const rawDist = Math.hypot(dx, dz);
    if (rawDist < 0.01) {
      dx = Math.sin(p.yaw) * ROCK_DEFAULT_DIST;
      dz = -Math.cos(p.yaw) * ROCK_DEFAULT_DIST;
    } else {
      const clamped = Math.max(ROCK_MIN_DIST, Math.min(ROCK_MAX_DIST, rawDist));
      dx = (dx / rawDist) * clamped;
      dz = (dz / rawDist) * clamped;
    }
  } else {
    const dist = Number.isFinite(m?.dist)
      ? Math.max(ROCK_MIN_DIST, Math.min(ROCK_MAX_DIST, m.dist))
      : ROCK_DEFAULT_DIST;
    dx = Math.sin(p.yaw) * dist;
    dz = -Math.cos(p.yaw) * dist;
  }

  const rawTarget = { x: p.x + dx, z: p.z + dz };
  const dest = nearestGround(rawTarget.x, rawTarget.z, sea);
  const travel = Math.hypot(dest.x - p.x, dest.z - p.z);
  const flight = Math.max(0.35, Math.min(0.85, 0.25 + travel * 0.025));

  h.rocks = Math.max(0, count - 1);
  if (h.rocks < MAX_ROCKS && !Number.isFinite(h.rockRegenAt)) {
    h.rockRegenAt = t + ROCK_REGEN_SECONDS;
  }
  p.rockThrowCooldownUntil = t + ROCK_THROW_COOLDOWN;

  const rock = {
    id: 'rock-' + (++serialRef.value),
    owner: p.id,
    fromX: Number(p.x.toFixed(2)),
    fromZ: Number(p.z.toFixed(2)),
    fromY: Number((p.altitude || 0).toFixed(2)),
    toX: Number(dest.x.toFixed(2)),
    toZ: Number(dest.z.toFixed(2)),
    start: t,
    landAt: t + flight,
    expireAt: t + flight + 2.6,
    sneaking: Boolean(p.sneaking),
    distractionBonus: Number(stealth?.distractionBonus || 0),
    landed: false,
  };
  thrownRocks.push(rock);
  return rock;
}

export function computeRockNoiseRadius(rock) {
  return (
    ROCK_NOISE_BASE_RADIUS +
    (rock?.sneaking ? ROCK_NOISE_SNEAK_BONUS : 0) +
    Math.round((rock?.distractionBonus || 0) * 42)
  );
}

export function clampPullPoint(home, target, maxDist) {
  if (!home || !target) return target;
  const d = distance(home, target);
  if (d <= maxDist || d < 0.001) return { x: target.x, z: target.z };
  const scale = maxDist / d;
  return {
    x: home.x + (target.x - home.x) * scale,
    z: home.z + (target.z - home.z) * scale,
  };
}

export function treeView(p, t) {
  const cd = Math.max(0, Number(((p.treeCooldownUntil || 0) - t).toFixed(1)));
  if (p.tree) {
    const dur = Math.max(0.1, p.tree.ready - p.tree.start);
    const progress = p.tree.phase === 'perched' ? 1 : Math.max(0, Math.min(1, (t - p.tree.start) / dur));
    return {
      state: p.tree.phase,
      id: p.tree.id,
      x: p.tree.x,
      z: p.tree.z,
      perchY: p.tree.perchY,
      progress: Number(progress.toFixed(2)),
      cooldown: 0,
      nearby: null,
      ...(p.tree.grapple
        ? { grapple: true, fromX: p.tree.returnX, fromZ: p.tree.returnZ }
        : {}),
    };
  }
  const near = !p.safe && !p.burned && !p.swimming && !p.diving && !p.duel && !p.hunt && !p.target
    ? nearestClimbableTree(p, CLIMB_RANGE)
    : null;
  return {
    state: null,
    cooldown: cd,
    nearby: near ? { id: near.id, x: near.x, z: near.z, r: near.r } : null,
  };
}

export function rockView(p, h, t) {
  const { count, regenIn } = ensureRockState(h, t);
  const cooldown = Math.max(0, Number(((p.rockThrowCooldownUntil || 0) - t).toFixed(2)));
  let pile = null;
  if (!p.safe && !p.burned && !p.tree && !p.swimming && !p.diving && count < MAX_ROCKS) {
    const found = nearestRockPile(p, ROCK_PILE_RANGE);
    if (found && !((p.pileCooldowns?.get(found.id) || 0) > t)) {
      pile = { id: found.id, x: found.x, z: found.z };
    }
  }
  return {
    count,
    max: MAX_ROCKS,
    regenIn,
    cooldown,
    pile,
  };
}
