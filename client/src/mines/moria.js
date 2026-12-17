// The Doors of Durin, Shaft 7 edition (a parody, obviously). Pure data and rules so the tests can read them without a
// browser: where the door goes in a shift's maze, what opens it, the Chamber of Mazarbul's floor plan, and the
// goblin ambush that follows anyone who knocks the skeleton down the well. Nothing here touches the shift, the
// bucket or anybody's money. Dying in here is a cutscene.
import { WALK_SPEED } from '../../../server/engine/mine-movement.js';

export const TILE = 2.2;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Seconds of plain walking from the lift to a tile this many tunnel tiles away. */
export const walkSeconds = (steps) => steps * TILE / WALK_SPEED;

/**
 * Where the door goes: a bare rock face beside a tunnel tile 10-20 seconds' walk from the lift, preferring the
 * tunnel that leads to the first pool (so a miner walks straight past it) and a face you walk toward rather than
 * one beside you. Deterministic for a maze. Returns { x, y, dx, dy, steps, seconds } (tile, and the direction from
 * that tile into the rock), or null if the maze has nowhere sensible.
 */
export function placeMoriaDoor(maze, { min = 10, max = 20, ideal = 12 } = {}) {
  const { grid, dist, pool } = maze || {};
  if (!grid || !dist || maze.training) return null; // the regular shaft only: not a new miner's practice tunnel
  // The shortest way from the lift to the first pool, and which way you face along it.
  const heading = new Map();
  if (pool && dist[pool.y]?.[pool.x] > 0) {
    let x = pool.x, y = pool.y, guard = 0;
    while (dist[y][x] > 0 && guard++ < 999) {
      const prev = DIRS.map(([dx, dy]) => [x + dx, y + dy]).find(([X, Y]) => grid[Y]?.[X] === 0 && dist[Y][X] === dist[y][x] - 1);
      if (!prev) break;
      heading.set(x + ',' + y, [x - prev[0], y - prev[1]]); // walking from prev into (x, y)
      [x, y] = prev;
    }
  }
  const pick = (lo, hi) => {
    let best = null;
    for (let y = 1; y < grid.length - 1; y++) for (let x = 1; x < grid[y].length - 1; x++) {
      if (grid[y][x] !== 0 || dist[y][x] <= 2) continue;
      const s = walkSeconds(dist[y][x]);
      if (s < lo || s > hi) continue;
      const head = heading.get(x + ',' + y);
      for (const [dx, dy] of DIRS) {
        if (grid[y + dy]?.[x + dx] !== 1) continue; // plain rock only: never rubble, never the open side
        let score = Math.abs(s - ideal) + (head ? 0 : 5);
        if (head && head[0] === dx && head[1] === dy) score -= 1.5; // you walk straight at it round a bend
        if (head && head[0] === -dx && head[1] === -dy) score += 3; // behind you as you come in
        if (!best || score < best.score - 1e-9) best = { x, y, dx, dy, steps: dist[y][x], seconds: Math.round(s * 10) / 10, score };
      }
    }
    return best;
  };
  const best = pick(min, max) || pick(6, 30) || pick(2, 999);
  if (!best) return null;
  const { score, ...at } = best;
  return at;
}

/** "Speak, friend, and enter." Case doesn't matter, and nor do stray quotes or a triumphant exclamation mark. */
export function isMellon(text) {
  const t = String(text ?? '').normalize('NFKC').trim().replace(/^["'“”‘’«»\s]+|["'“”‘’«».!?\s]+$/g, '').toLowerCase();
  return t === 'mellon';
}

export const MORIA_INSCRIPTION = 'ENNYN DURIN ARAN MORIA. PEDO MELLON A MINNO.';
export const MORIA_TRANSLATION = 'THE DOORS OF DURIN, LORD OF SHAFT 7. SPEAK, FRIEND, AND ENTER.';
export const MORIA_SMALL_PRINT = 'I, NARVI, MADE THEM. THE FOREMAN DID NOT APPROVE THE OVERTIME.';
export const MORIA_WRONG = [
  'NOTHING. THE DOOR HAS HEARD WORSE.',
  'THE RUNES DON’T EVEN FLICKER.',
  '“OPEN SESAME” IS A DIFFERENT FRANCHISE.',
  'YOU SAY IT LOUDER. THE ROCK IS UNIMPRESSED.',
  'SOMETHING IN THE ACID BEHIND YOU STIRS. GUESS QUIETER.',
  'IT’S A RIDDLE, NOT A PASSWORD RESET.',
];
export const MORIA_HINT = 'WHAT’S THE ELVISH WORD FOR FRIEND?';
export const wrongLine = (tries) => MORIA_WRONG[Math.max(0, tries - 1) % MORIA_WRONG.length];

/*
 * The Chamber of Mazarbul, in metres. x runs left to right as you come in, z runs toward you: you enter through the
 * Doors at the south wall (z = +9) facing north. Balin's tomb sits in the middle under the shaft of light; the well
 * and its skeleton are back and to the left, like the film.
 */
export const RADIUS = 0.38;
export const CHAMBER = {
  halfW: 7, zMin: -9, zMax: 9, height: 6.4,
  door: { x: 0, z: 9, halfW: 0.9 },
  spawn: { x: 0, z: 7.7, yaw: 0 },
  pillars: [[-4.3, 4.4], [4.3, 4.4], [-4.3, -0.6], [4.3, -0.6], [-4.3, -5.4], [4.3, -5.4]].map(([x, z], i) => ({ x, z, r: 0.55, broken: i === 3 })),
  tomb: { x: 0, z: -1.6, halfW: 1.3, halfD: 0.62, h: 1.05 },
  well: { x: -2.4, z: -6.9, r: 0.82, plinth: 1.12 },
  skeleton: { x: -2.4, z: -5.92 },
  chests: [{ x: 3.1, z: 6.6, halfW: 0.5, halfD: 0.34, rot: 0.3 }, { x: -5.5, z: 2.1, halfW: 0.45, halfD: 0.32, rot: -0.5 }, { x: 5.6, z: -3.2, halfW: 0.42, halfD: 0.3, rot: 1.1 }],
  light: { from: [-6.6, 6.3, -4.2], to: [0, 1.05, -1.6] }, // the window high in the west wall, onto the tomb
  arches: [[-7, -2.8], [-7, 3.2], [7, -6.2], [7, 1.2], [7, 5.4], [-4.6, -9], [0.6, -9], [4.6, -9]], // dark doorways the goblins come out of
};

/** Rock, pillars, the tomb, the well, the skeleton (while he's there) and the chests. The doorway is a gap in the south wall while the Doors stand open. */
export function chamberBlocked(x, z, { doorOpen = true, r = RADIUS, skeleton = true } = {}) {
  const C = CHAMBER;
  if (x < -C.halfW + r || x > C.halfW - r || z < C.zMin + r) return true;
  if (z > C.zMax - r && !(doorOpen && Math.abs(x - C.door.x) < C.door.halfW - r * 0.5 && z < C.zMax + 0.8)) return true;
  for (const p of C.pillars) if (Math.hypot(x - p.x, z - p.z) < p.r + r) return true;
  const t = C.tomb;
  if (Math.abs(x - t.x) < t.halfW + r && Math.abs(z - t.z) < t.halfD + r) return true;
  if (Math.hypot(x - C.well.x, z - C.well.z) < C.well.plinth + r * 0.4) return true;
  if (skeleton && Math.hypot(x - C.skeleton.x, z - C.skeleton.z - 0.25) < 0.42 + r * 0.5) return true; // his legs, until he goes in
  for (const c of C.chests) if (Math.abs(x - c.x) < c.halfW + r && Math.abs(z - c.z) < c.halfD + r) return true;
  return false;
}
/** Walked back out through the Doors. */
export const chamberExit = (x, z) => z > CHAMBER.zMax - 0.05 && Math.abs(x - CHAMBER.door.x) < CHAMBER.door.halfW;

/** How squarely you face a point: 1 dead ahead, 0 beside you. Facing follows the mine's convention (-sin yaw, -cos yaw). */
export function facingTo(px, pz, yaw, x, z) {
  const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz) || 1;
  return { dist: Math.hypot(dx, dz), facing: (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / d };
}
/** A swing connects with the skeleton: generous, because nobody should have to pixel-hunt a dead dwarf. */
export function skeletonInReach(px, pz, yaw, sk = CHAMBER.skeleton) {
  const { dist, facing } = facingTo(px, pz, yaw, sk.x, sk.z);
  return dist <= 2.7 && facing >= 0.55;
}
/** Close enough, and looking his way: show the nudge hint. */
export function skeletonAimed(px, pz, yaw, sk = CHAMBER.skeleton) {
  const { dist, facing } = facingTo(px, pz, yaw, sk.x, sk.z);
  return dist <= 2.6 && facing >= 0.7;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/*
 * The ambush, as a clock that starts when the skeleton goes over: the clatter, the bucket and chain after it, the
 * crash at the bottom, a long silence, the drums, and then the goblins. Times in seconds from the knock.
 */
export const AMBUSH_AT = { clatter: 0, bucket: 0.55, splash: 3.6, drums: 6.4, swarm: 10.4 };
export const DRUMS = [0, 1.1, 2.2, 2.52, 3.3, 3.62]; // BOOM … BOOM … BOOM-BOOM … BOOM-BOOM (from AMBUSH_AT.drums)
export const GOBLINS = 16;
export const PLAYER_HP = 100;
export const ATTACK_RANGE = 1.05;
export const OVERWHELM_S = 11; // nobody outlasts the swarm: this long after it starts, it's over regardless

/** A fresh, calm chamber. The seed only varies goblin speeds, timings and doorways. */
export function createAmbush(seed = 1) {
  return { phase: 'calm', t: 0, hp: PLAYER_HP, goblins: [], spawned: 0, drumsPlayed: 0, nextDrum: 0, nextShriek: 0, events: [], r: rng(seed), seed, deadAt: null };
}
/** The pick connects with the skeleton. Only once: after that the chamber has other plans. */
export function knockSkeleton(a) {
  if (a.phase !== 'calm') return false;
  a.phase = 'falling'; a.t = 0; a.events.push('clatter');
  return true;
}
const say = (a, e) => a.events.push(e);

function spawnGoblin(a, i) {
  const C = CHAMBER, r = a.r, [ax, az] = C.arches[i % C.arches.length];
  // step out of the doorway into the hall
  const inX = ax === -C.halfW ? 1 : ax === C.halfW ? -1 : 0, inZ = az === C.zMin ? 1 : 0;
  const along = (r() - 0.5) * 0.8;
  return {
    id: i, x: ax + inX * 0.4 + (inX ? 0 : along), z: az + inZ * 0.4 + (inZ ? 0 : along),
    speed: 2.7 + r() * 1.5, cool: 0.4 + r() * 0.5, knocked: 0, kx: 0, kz: 0, lunge: 0, born: a.t,
    skin: Math.floor(r() * 3), stab: r() < 0.5,
  };
}
function pushOut(g) {
  const C = CHAMBER, gr = 0.32;
  for (const p of C.pillars) {
    const dx = g.x - p.x, dz = g.z - p.z, d = Math.hypot(dx, dz) || 1e-6;
    if (d < p.r + gr) { g.x = p.x + dx / d * (p.r + gr); g.z = p.z + dz / d * (p.r + gr); }
  }
  const t = C.tomb, ox = t.halfW + gr - Math.abs(g.x - t.x), oz = t.halfD + gr - Math.abs(g.z - t.z);
  if (ox > 0 && oz > 0) { if (ox < oz) g.x += Math.sign(g.x - t.x || 1) * ox; else g.z += Math.sign(g.z - t.z || 1) * oz; }
  const w = C.well, dx = g.x - w.x, dz = g.z - w.z, d = Math.hypot(dx, dz) || 1e-6;
  if (d < w.plinth + gr) { g.x = w.x + dx / d * (w.plinth + gr); g.z = w.z + dz / d * (w.plinth + gr); }
  g.x = Math.max(-C.halfW + gr, Math.min(C.halfW - gr, g.x)); g.z = Math.max(C.zMin + gr, Math.min(C.zMax - gr, g.z));
}

/** Advance the ambush by dt seconds with the player at (px, pz). Events pile up in a.events for the page to play. */
export function stepAmbush(a, dt, px, pz) {
  if (a.phase === 'calm' || a.phase === 'dead') return a;
  const before = a.t; a.t += dt;
  const crossed = (at) => before < at && a.t >= at;
  if (crossed(AMBUSH_AT.bucket)) say(a, 'bucket');
  if (crossed(AMBUSH_AT.splash)) { a.phase = 'echo'; say(a, 'splash'); }
  if (a.t >= AMBUSH_AT.drums && a.phase !== 'swarm' && a.phase !== 'drums') { a.phase = 'drums'; say(a, 'doors-slam'); }
  // the drums: the opening BOOM … BOOM … BOOM-BOOM, then they keep going, quicker, for as long as this lasts
  if (a.t >= AMBUSH_AT.drums) {
    const rel = a.t - AMBUSH_AT.drums;
    while (a.drumsPlayed < DRUMS.length && rel >= DRUMS[a.drumsPlayed]) { a.drumsPlayed++; say(a, 'drum'); }
    if (a.drumsPlayed >= DRUMS.length) {
      if (!a.nextDrum) a.nextDrum = AMBUSH_AT.drums + DRUMS[DRUMS.length - 1] + 0.62;
      while (a.t >= a.nextDrum) { say(a, 'drum'); a.nextDrum += a.phase === 'swarm' ? 0.42 : 0.55; }
    }
  }
  if (a.t >= AMBUSH_AT.drums + 3.1 && a.t >= a.nextShriek) { say(a, 'shriek'); a.nextShriek = a.t + 0.35 + a.r() * (a.phase === 'swarm' ? 0.5 : 1.1); }
  if (a.t >= AMBUSH_AT.swarm && a.phase !== 'swarm') { a.phase = 'swarm'; say(a, 'swarm'); }
  if (a.phase === 'swarm') {
    const since = a.t - AMBUSH_AT.swarm;
    while (a.spawned < GOBLINS && since >= a.spawned * 0.16) { a.goblins.push(spawnGoblin(a, a.spawned)); a.spawned++; say(a, 'spawn'); }
    for (const g of a.goblins) {
      g.lunge = Math.max(0, g.lunge - dt); g.cool -= dt;
      if (g.knocked > 0) { g.knocked -= dt; g.x += g.kx * dt; g.z += g.kz * dt; pushOut(g); continue; }
      const dx = px - g.x, dz = pz - g.z, d = Math.hypot(dx, dz) || 1e-6;
      if (d > ATTACK_RANGE * 0.8) { const step = Math.min(d - ATTACK_RANGE * 0.75, g.speed * dt); g.x += dx / d * step; g.z += dz / d * step; }
      if (d <= ATTACK_RANGE && g.cool <= 0) {
        const dmg = 8 + Math.floor(a.r() * 6);
        a.hp = Math.max(0, a.hp - dmg); g.cool = 0.75 + a.r() * 0.55; g.lunge = 0.28; say(a, 'hit');
      }
    }
    // they jostle: nobody stands inside anybody else
    for (let i = 0; i < a.goblins.length; i++) for (let j = i + 1; j < a.goblins.length; j++) {
      const p = a.goblins[i], q = a.goblins[j], dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d > 0 && d < 0.62) { const k = (0.62 - d) / 2 / d; p.x -= dx * k; p.z -= dz * k; q.x += dx * k; q.z += dz * k; }
    }
    for (const g of a.goblins) if (g.knocked <= 0) pushOut(g);
    if (since >= OVERWHELM_S) a.hp = 0;
    if (a.hp <= 0) { a.phase = 'dead'; a.deadAt = a.t; say(a, 'dead'); }
  }
  return a;
}

/** A pick swing during the swarm: every goblin in front of you and in reach is knocked back. Returns how many. */
export function swingAtGoblins(a, px, pz, yaw) {
  if (a.phase !== 'swarm') return 0;
  let n = 0;
  for (const g of a.goblins) {
    const { dist, facing } = facingTo(px, pz, yaw, g.x, g.z);
    if (dist <= 1.9 && facing >= 0.45 && g.knocked <= 0) {
      const d = dist || 1; g.knocked = 0.55; g.kx = (g.x - px) / d * 5.5; g.kz = (g.z - pz) / d * 5.5; g.cool = Math.max(g.cool, 0.7); n++;
    }
  }
  if (n) say(a, 'bonk');
  return n;
}
/** What the chamber says at the bottom of the screen right now. */
export function ambushLine(a) {
  if (a.phase === 'echo' && a.t >= AMBUSH_AT.splash + 1.2) return '…';
  if (a.phase === 'drums') return a.t < AMBUSH_AT.drums + 2.8 ? 'DRUMS.' : 'DRUMS IN THE DEEP.';
  if (a.phase === 'swarm') return a.t < AMBUSH_AT.swarm + 2.2 ? 'THEY ARE COMING.' : '';
  return '';
}
export const DEATH = {
  title: 'FOOL OF A TOOK!',
  line: 'THROW YOURSELF IN NEXT TIME AND RID US OF YOUR STUPIDITY.',
  small: 'The goblins took nothing. Your bucket, your shift and your money are exactly where you left them.',
  wake: '[ WAKE UP IN THE TUNNEL ]',
  back: 'YOU WAKE UP OUTSIDE THE DOOR. YOUR HEAD HURTS. THE DOOR IS SHUT AGAIN.',
};
