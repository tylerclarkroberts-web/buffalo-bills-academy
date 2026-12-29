// Where the Doors of Durin go (client/src/mines/moria.js). On the server side so other hidden things can stay clear of them.
import { WALK_SPEED } from './mine-movement.js';

const TILE = 2.2;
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
