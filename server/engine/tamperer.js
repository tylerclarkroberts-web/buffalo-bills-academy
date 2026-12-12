// The tamperers: a pair of strangers who sometimes corner a miner, get rough, wreck the geiger counter and run.
// Shared by the server (whether a shift gets them at all) and the browser (where the wrecked meter points next).
// Cosmetic for money: pay, acid and timing never read any of this. Real acid stays where it is and stays mineable;
// only the meter lies.
import { geigerBars } from './maze.js';

/** Odds per shift: one in three, one in two once the Heeshee Mazode has ever taken one of your bugs. */
export const TAMPER_ODDS = 1 / 3;
export const TAMPER_ODDS_AFTER_HEESHEE = 1 / 2;
const ROLL = 6; // 2 of 6 normally, 3 of 6 after a Heeshee loss: exact thirds and halves from one integer roll
export const tamperOdds = (lostBug = false) => (lostBug ? TAMPER_ODDS_AFTER_HEESHEE : TAMPER_ODDS);
/** One roll from the encounter source: null, or which of the two shows up and how many tiles in they wait for you. */
export function rollTamperer(randInt, lostBug = false) {
  if (randInt(ROLL) >= (lostBug ? 3 : 2)) return null;
  return { who: randInt(2) + 1, afterTiles: 4 + randInt(4) };
}
/** How long they rough you up once they have you (the rush in adds about half a second): no walking, turning or swinging. */
export const TAMPER_HOLD_MS = 3600;
/** Tunnel tiles that must lie between a decoy and the nearest real acid. */
export const DECOY_MIN_ACID = 8;
/** Get this close (in tunnel tiles) and the "vein" jumps somewhere deeper. */
export const DECOY_RELOCATE_STEPS = 1.6;

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Walking distance (tiles) from the nearest of several points to every open tile; -1 for rock and anything sealed off. */
export function distFromMany(grid, pts) {
  const W = grid.length, d = Array.from({ length: W }, () => new Array(W).fill(-1)), q = [];
  for (const p of pts || []) {
    const x = Math.round(p.x), y = Math.round(p.y);
    if (grid[y]?.[x] === 0 && d[y][x] < 0) { d[y][x] = 0; q.push([x, y]); }
  }
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    for (const [dx, dy] of STEPS) { const X = x + dx, Y = y + dy; if (grid[Y]?.[X] === 0 && d[Y][X] < 0) { d[Y][X] = d[y][x] + 1; q.push([X, Y]); } }
  }
  return d;
}
/** Lift distance for every tile, from maze.dist when the maze carries it. */
function liftDist(maze) {
  if (maze.dist) return maze.dist;
  const s = maze.start || { x: 1, y: 1 };
  return distFromMany(maze.grid, [s]);
}

/**
 * Where the wrecked meter says the acid is: deep in the mine (far from the lift), well away from every real pool,
 * away from where it already sent you, and a fair walk from where you stand. Dead ends score a little extra: a
 * meter that leads you down a blind tunnel is the joke. Relaxes its demands rather than return nothing.
 *   acid  - real acid tiles ({x, y}), every pool of the shift
 *   from  - the miner's tile, or null
 *   avoid - earlier decoys
 */
export function decoySpot(maze, { acid = [], from = null, avoid = [], rand = Math.random, minAcid = DECOY_MIN_ACID } = {}) {
  const g = maze.grid, W = g.length, lift = liftDist(maze);
  const acidD = acid.length ? distFromMany(g, acid) : null;
  const meD = from ? distFromMany(g, [from]) : null;
  const oldD = avoid.length ? distFromMany(g, avoid) : null;
  let deepest = 0;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (g[y][x] === 0 && lift[y]?.[x] > deepest) deepest = lift[y][x];
  const here = from ? Math.max(0, lift[Math.round(from.y)]?.[Math.round(from.x)] ?? 0) : 0;
  const tries = [
    { acid: minAcid, deep: Math.max(deepest * 0.55, here + 2), me: 8, old: 8 },
    { acid: minAcid, deep: deepest * 0.45, me: 6, old: 6 },
    { acid: Math.max(5, Math.round(minAcid * 0.75)), deep: deepest * 0.3, me: 5, old: 4 },
    { acid: 4, deep: 0, me: 3, old: 2 },
    { acid: 0, deep: 0, me: 0, old: 0 },
  ];
  for (const t of tries) {
    let best = null, bestScore = -Infinity;
    for (let y = 1; y < W - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (g[y][x] !== 0) continue;
      const L = lift[y]?.[x]; if (!(L >= 0)) continue;
      const a = acidD ? acidD[y][x] : 99; if (acidD && a < 0) continue;
      if (a < t.acid || L < t.deep) continue;
      const m = meD ? meD[y][x] : 99; if (meD && (m < 0 || m < t.me)) continue;
      const o = oldD ? oldD[y][x] : 99; if (oldD && o >= 0 && o < t.old) continue;
      const open = STEPS.filter(([dx, dy]) => g[y + dy]?.[x + dx] === 0).length;
      const score = L + 0.6 * Math.min(a, 30) + (open === 1 ? 6 : 0) + 0.15 * Math.min(m, 40) + rand() * 4;
      if (score > bestScore) { bestScore = score; best = { x, y }; }
    }
    if (best) return { ...best, depth: lift[best.y][best.x], acidSteps: acidD ? acidD[best.y][best.x] : null };
  }
  return null;
}

/** The wrecked meter: it reads as if the vein were far bigger than any real one (warm from 25 tiles out, hot inside 8), so the lie feels close the whole way in. */
export function sabotagedBars(steps, facing = 0) {
  return geigerBars(steps, 80, facing);
}

/**
 * The chase, one frame: path steps to the decoy now. Close enough and it moves on (deeper, away from the acid and
 * from where it already was). Returns { bars, decoy, moved }.
 */
export function chaseStep(state, maze, { steps, facing = 0, acid = [], from = null, rand = Math.random }) {
  let moved = false;
  if (!state.decoy || steps <= DECOY_RELOCATE_STEPS) {
    if (state.decoy) state.trail = [...(state.trail || []), { x: state.decoy.x, y: state.decoy.y }].slice(-6);
    const next = decoySpot(maze, { acid, from, avoid: state.trail || [], rand });
    if (next) { state.decoy = next; moved = true; state.hops = (state.hops || 0) + (state.trail?.length ? 1 : 0); }
  }
  return { bars: moved ? 6 : sabotagedBars(steps, facing), decoy: state.decoy, moved };
}
