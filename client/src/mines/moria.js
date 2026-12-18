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

/**
 * Mobile / touch input match for "mellon": accepts exact isMellon(text), swipe-typed trailing spaces
 * ("Mellon "), punctuation ("mellon!"), and rolling multi-word input where the final word ends in "mellon"
 * (e.g. "friend mellon" or "friendmElLoN"), while rejecting "melon", "mel lon", "mellons", and "mellon friend".
 */
export function matchesMellonInput(text) {
  if (isMellon(text)) return true;
  const raw = String(text ?? '').normalize('NFKC').trim();
  if (!raw) return false;
  const parts = raw.split(/\s+/);
  const last = parts[parts.length - 1].toLowerCase().replace(/[^a-z]/g, '');
  return last.endsWith('mellon');
}

/**
 * Detect touch / coarse-pointer devices (iPhone, iPhone Duo folded & unfolded, iPad, Android)
 * without gating on viewport width so wide unfolded foldables (e.g. 951x669) still get touch UI
 * and desktop fine-pointer mice/keyboards remain 100% untouched.
 */
export function isTouchMoriaEnv(
  win = typeof window !== 'undefined' ? window : null,
  nav = typeof navigator !== 'undefined' ? navigator : null,
) {
  if (!win) return false;
  const mm = typeof win.matchMedia === 'function' ? (q) => !!win.matchMedia(q)?.matches : () => false;
  if (mm('(pointer: coarse)')) return true;
  const touchPoints = Number(nav?.maxTouchPoints || 0);
  return touchPoints > 0 && mm('(hover: none)');
}

export const MORIA_INSCRIPTION = 'ENNYN DURIN ARAN MORIA. PEDO MELLON A MINNO.';

/*
 * The closed Doors hide in the rock: from a few paces off the wall is plain rock, and the carving and its blue glow
 * come up as you walk close, then sink back into the rock as you walk away. Metres from the Doors' face.
 */
export const MORIA_FADE = { full: 2.3, gone: 5.2 };
/** How much of the Doors shows at this distance: 0 (plain rock) from MORIA_FADE.gone, 1 within MORIA_FADE.full. */
export function doorReveal(dist, { full = MORIA_FADE.full, gone = MORIA_FADE.gone } = {}) {
  if (!Number.isFinite(dist) || dist >= gone) return 0;
  if (dist <= full) return 1;
  const t = (gone - dist) / (gone - full);
  return t * t * (3 - 2 * t);
}
/** Close enough to the closed Doors that they are well out of the rock and will hear you type. */
export const MORIA_HEAR = 3.2;
export const hearsWord = (dist) => Number.isFinite(dist) && dist <= MORIA_HEAR;

/*
 * Typing the word straight on the keyboard while you stand at the closed Doors. No box, no prompt: the letters you
 * press go into a rolling buffer, and when it ends in "mellon" the Doors open. A pause, or walking away, forgets it.
 */
export const MELLON_IDLE_MS = 2500;
export function createMellonListener() { return { buf: '', at: -Infinity }; }
export function resetMellon(listener) { listener.buf = ''; listener.at = -Infinity; return listener; }
/** Feed one key (a KeyboardEvent.key). Returns true when the letters so far end in mellon. */
export function hearLetter(listener, key, now, { idle = MELLON_IDLE_MS } = {}) {
  if (typeof key !== 'string') return false;
  const k = key.normalize('NFKC').toLowerCase();
  if (k.length !== 1 || k < 'a' || k > 'z') return false;
  if (now - listener.at > idle) listener.buf = '';
  listener.at = now;
  listener.buf = (listener.buf + k).slice(-12);
  return listener.buf.endsWith('mellon');
}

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
  // Hidden secret stone door on the opposite (east) wall from the well (-2.4, -6.9); only unlocks after the skeleton drops.
  secretDoor: { x: 7, z: 3.1, halfW: 0.72, h: 2.65 },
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
/** True once the skeleton has been knocked into the well and the player is still alive. */
export const secretDoorUnlocked = (a) => !!a && a.phase !== 'calm' && a.phase !== 'dead';
/** Walking right up to the subtle stone seam on the east wall after knocking the skeleton down pushes it open. */
export function secretDoorTriggered(x, z, a, C = CHAMBER, r = RADIUS) {
  if (!secretDoorUnlocked(a)) return false;
  const sd = C.secretDoor;
  return x >= C.halfW - r - 0.32 && Math.abs(z - sd.z) < sd.halfW;
}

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
export function createAmbush(seed = 1, { bug = null } = {}) {
  const a = { phase: 'calm', t: 0, hp: PLAYER_HP, goblins: [], spawned: 0, drumsPlayed: 0, nextDrum: 0, nextShriek: 0, events: [], r: rng(seed), seed, deadAt: null, hits: 0, bug: null, px: CHAMBER.spawn.x, pz: CHAMBER.spawn.z };
  if (bug) a.bug = { ...bug, state: 'with-you', x: CHAMBER.spawn.x + 0.9, z: CHAMBER.spawn.z - 0.4, y: 0, face: 0, lunge: 0, t: 0, target: null, scrapped: 0 };
  return a;
}

/*
 * Your bug, if you brought one into the chamber. It stays by your side until the goblins pour in, then rushes them
 * and scraps with a few. A few seconds later a pack overpowers it, swarms it, and drags it to the well and down.
 * Times in seconds from the swarm. It never comes back up (not in this build, anyway).
 */
export const BUG_AT = { overpower: 2.2, drag: 2.8, well: 4.1, down: 4.8 };
function stepBug(a, dt, px, pz) {
  const b = a.bug; if (!b || b.state === 'gone') return;
  const since = a.t - AMBUSH_AT.swarm;
  b.lunge = Math.max(0, b.lunge - dt);
  if (b.state === 'with-you') {
    // trots along at your side
    const tx = px + 0.9, tz = pz - 0.3, dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz);
    if (d > 0.15) { const k = Math.min(d, 3.2 * dt); b.x += dx / d * k; b.z += dz / d * k; b.face = Math.atan2(dx, dz); }
    if (a.phase === 'swarm') { b.state = 'fight'; b.t = 0; say(a, 'bug-fight'); }
    return;
  }
  b.t += dt;
  const live = a.goblins.filter((g) => g.knocked <= 0 && !g.busy);
  if (b.state === 'fight') {
    let tgt = a.goblins.find((g) => g.id === b.target && g.knocked <= 0) || null;
    if (!tgt && live.length) { tgt = live.reduce((m, g) => Math.hypot(g.x - b.x, g.z - b.z) < Math.hypot(m.x - b.x, m.z - b.z) ? g : m); b.target = tgt.id; }
    if (tgt) {
      const dx = tgt.x - b.x, dz = tgt.z - b.z, d = Math.hypot(dx, dz) || 1e-6;
      b.face = Math.atan2(dx, dz);
      if (d > 0.7) { const k = Math.min(d - 0.65, 4.2 * dt); b.x += dx / d * k; b.z += dz / d * k; }
      else if (b.lunge <= 0) { // it scraps: the goblin goes flying, and gets right back up
        b.lunge = 0.45; tgt.knocked = tgt.knockMax = 0.9; tgt.kx = dx / d * 6; tgt.kz = dz / d * 6; tgt.flung = true; b.scrapped++; say(a, 'bug-hit');
        b.target = null;
      }
    }
    if (since >= BUG_AT.overpower) {
      b.state = 'overpowered'; b.t = 0; say(a, 'bug-overpowered');
      // a pack piles onto it
      const pack = a.goblins.filter((g) => !g.busy).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z)).slice(0, 4);
      for (const g of pack) { g.busy = 'pile'; g.knocked = 0; }
      b.pack = pack.map((g) => g.id);
    }
    return;
  }
  const pack = a.goblins.filter((g) => (b.pack || []).includes(g.id));
  const ring = (cx, cz, spread) => pack.forEach((g, i) => { const ang = i / Math.max(1, pack.length) * Math.PI * 2 + b.t * 2; const tx = cx + Math.cos(ang) * spread, tz = cz + Math.sin(ang) * spread; g.x += (tx - g.x) * Math.min(1, dt * 6); g.z += (tz - g.z) * Math.min(1, dt * 6); });
  if (b.state === 'overpowered') {
    ring(b.x, b.z, 0.55);
    b.y = Math.abs(Math.sin(b.t * 18)) * 0.08; // struggling
    if (since >= BUG_AT.drag) { b.state = 'drag'; b.t = 0; for (const g of pack) g.busy = 'drag'; say(a, 'bug-drag'); }
    return;
  }
  const w = CHAMBER.well;
  if (b.state === 'drag') {
    const dx = w.x - b.x, dz = (w.z + w.plinth + 0.3) - b.z, d = Math.hypot(dx, dz);
    const k = Math.min(1, b.t / (BUG_AT.well - BUG_AT.drag));
    if (d > 0.05) { const step = Math.min(d, 2.2 * dt); b.x += dx / d * step; b.z += dz / d * step; }
    b.face = Math.atan2(dx, dz);
    b.y = Math.abs(Math.sin(b.t * 16)) * 0.1;
    ring(b.x, b.z, 0.5);
    if (since >= BUG_AT.well || d < 0.08) { b.state = 'down'; b.t = 0; say(a, 'bug-well'); }
    return;
  }
  if (b.state === 'down') {
    // over the rim and down the shaft, squeaking
    const k = Math.min(1, b.t / 0.75);
    b.x += (w.x - b.x) * Math.min(1, dt * 5); b.z += (w.z - b.z) * Math.min(1, dt * 5);
    b.y = 0.9 * Math.sin(k * Math.PI * 0.5) * (k < 0.35 ? 1 : 1) - Math.max(0, k - 0.3) * 9;
    ring(w.x, w.z + w.plinth * 0.6, 0.9);
    if (b.t >= 0.8) {
      b.state = 'gone'; b.taken = true; say(a, 'bug-taken');
      for (const g of pack) g.busy = null; // back to you
    }
  }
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
  if (a.phase === 'calm') { if (a.bug) stepBug(a, dt, px, pz); return a; }
  if (a.phase === 'dead') return a;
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
  if (a.phase !== 'swarm') { if (a.bug) stepBug(a, dt, px, pz); }
  if (a.t >= AMBUSH_AT.swarm && a.phase !== 'swarm') { a.phase = 'swarm'; say(a, 'swarm'); }
  a.px = px; a.pz = pz;
  if (a.phase === 'swarm') {
    const since = a.t - AMBUSH_AT.swarm;
    while (a.spawned < GOBLINS && since >= a.spawned * 0.16) { a.goblins.push(spawnGoblin(a, a.spawned)); a.spawned++; say(a, 'spawn'); }
    for (const g of a.goblins) {
      g.lunge = Math.max(0, g.lunge - dt); g.cool -= dt;
      if (g.knocked > 0) {
        g.knocked -= dt;
        const k = g.knockMax ? Math.max(0, g.knocked / g.knockMax) : 0; // slows as it skids
        g.x += g.kx * dt * (0.35 + 0.65 * k); g.z += g.kz * dt * (0.35 + 0.65 * k); pushOut(g);
        if (g.knocked <= 0) { g.flung = false; g.knockMax = 0; }
        continue;
      }
      if (g.busy) continue; // busy with your bug
      const dx = px - g.x, dz = pz - g.z, d = Math.hypot(dx, dz) || 1e-6;
      if (d > ATTACK_RANGE * 0.8) { const step = Math.min(d - ATTACK_RANGE * 0.75, g.speed * dt); g.x += dx / d * step; g.z += dz / d * step; }
      if (d <= ATTACK_RANGE && g.cool <= 0) {
        const dmg = 2 + Math.floor(a.r() * 2); // a big battle, but you still go down quickly
        a.hp = Math.max(0, a.hp - dmg); g.cool = 0.75 + a.r() * 0.55; g.lunge = 0.28; say(a, 'hit');
      }
    }
    // they jostle: nobody stands inside anybody else
    for (let i = 0; i < a.goblins.length; i++) for (let j = i + 1; j < a.goblins.length; j++) {
      const p = a.goblins[i], q = a.goblins[j], dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d > 0 && d < 0.62) { const k = (0.62 - d) / 2 / d; p.x -= dx * k; p.z -= dz * k; q.x += dx * k; q.z += dz * k; }
    }
    for (const g of a.goblins) if (g.knocked <= 0) pushOut(g);
    stepBug(a, dt, px, pz);
    if (since >= OVERWHELM_S) a.hp = 0;
    if (a.hp <= 0) { a.phase = 'dead'; a.deadAt = a.t; say(a, 'dead'); }
  }
  return a;
}

/**
 * A pick swing during the swarm: every goblin in front of you and in reach (generous) is sent flying back across the
 * room. They tumble, skid, get right back up and charge again. None of them ever dies. Returns how many were hit.
 */
export function swingAtGoblins(a, px, pz, yaw) {
  if (a.phase !== 'swarm') return 0;
  let n = 0;
  for (const g of a.goblins) {
    const { dist, facing } = facingTo(px, pz, yaw, g.x, g.z);
    if (dist <= 2.7 && (facing >= 0.3 || dist <= 1.0) && g.knocked <= 0) {
      const d = dist || 1;
      g.knocked = g.knockMax = 1.25; g.kx = (g.x - px) / d * 8.5; g.kz = (g.z - pz) / d * 8.5; g.cool = Math.max(g.cool, 1.4);
      g.flung = true; g.spin = (a.r() - 0.5) * 2; g.busy = null;
      if (a.bug?.pack?.includes(g.id) && a.bug.state !== 'gone') a.bug.pack = a.bug.pack.filter((id) => id !== g.id);
      n++;
    }
  }
  if (n) { a.hits += n; say(a, 'bonk'); }
  return n;
}
/** How high a flung goblin is off the floor, for the tumble arc. */
export function goblinLift(g) {
  if (!(g.knocked > 0) || !g.knockMax || !g.flung) return 0;
  const u = 1 - g.knocked / g.knockMax;
  return Math.sin(Math.min(1, u / 0.75) * Math.PI) * 1.1 * (u < 0.75 ? 1 : 0) + (u >= 0.75 ? 0 : 0);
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
  small: 'Your bucket, your shift and your money are exactly where you left them.',
  smallBug: (name) => 'The goblins dragged ' + (name ? String(name) : 'your bug') + ' down the well, and it is not coming back up. Your bucket, your shift and your money are exactly where you left them.',
  wake: '[ WAKE UP IN THE TUNNEL ]',
  back: 'YOU WAKE UP OUTSIDE THE DOOR. YOUR HEAD HURTS. THE DOOR IS SHUT AGAIN.',
};
