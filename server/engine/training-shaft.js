// The training shaft: a new miner's first ten clock-ins happen in a private, hand-dug tunnel instead of the shared
// Shaft 7 maze. No branches, no visitors, one pool that fills the whole bucket. Shared by the server (the shift, its
// pool and its pay) and the browser (the tunnels it draws), like the rest of engine/.
import { distFrom } from './maze.js';

export const TRAINING_TRIPS = 10;
/** 6 cells a side: the smallest maze a shift may have (13 x 13 tiles). Everything outside the path is rock. */
export const TRAINING_CELLS = 6;
/**
 * The stored pool roll for a training deposit. acidFillAmount (server/mines.js) maps 5000..29999 to "fills the bucket",
 * so the one pool is always exactly the whole job; the roll still goes through the ordinary fill rule.
 */
export const TRAINING_POOL_ROLL = 5000;

// Each trip is a list of corners, walked in straight lines from the lift at (1,1). The last corner is the pool,
// except the first three, where the pool glows two steps in front of you (close enough to see from the lift; any closer
// and it sits under the camera) and the tunnel runs a little past it
// (room for the egg a brand-new miner finds on the first shift).
const PATHS = {
  1: { path: [[1, 1], [5, 1]], pool: [3, 1] },
  2: { path: [[1, 1], [5, 1]], pool: [3, 1] },
  3: { path: [[1, 1], [5, 1]], pool: [3, 1] },
  4: { path: [[1, 1], [7, 1]] },
  5: { path: [[1, 1], [9, 1]] },
  6: { path: [[1, 1], [11, 1]] },
  7: { path: [[1, 1], [7, 1], [7, 7]] },
  8: { path: [[1, 1], [5, 1], [5, 7], [11, 7]] },
  9: { path: [[1, 1], [9, 1], [9, 5], [3, 5]] },
  10: { path: [[1, 1], [11, 1], [11, 7], [3, 7], [3, 11], [9, 11]] },
};

/** Which part of the ramp a clock-in is: 1-3 right there, 4-6 one straight tunnel, 7-9 a turn or two, 10 a longer walk. */
export function trainingTier(trip) {
  const n = Number(trip);
  if (!Number.isInteger(n) || n < 1 || n > TRAINING_TRIPS) return null;
  return n <= 3 ? 'front' : n <= 6 ? 'straight' : n <= 9 ? 'turns' : 'long';
}

/** The shift's trip number, or null for a shift that is not in the training shaft. */
export const trainingTripOf = (shift) => (trainingTier(shift?.training) ? Number(shift.training) : null);

const mazes = new Map();
/** The tunnels for one training trip, in the same shape makeMaze returns (grid, size, start, pool, steps, facing, dist). */
export function trainingMaze(trip) {
  const n = Number(trip);
  if (!trainingTier(n)) throw new Error('No such training trip: ' + trip);
  if (mazes.has(n)) return mazes.get(n);
  const W = 2 * TRAINING_CELLS + 1;
  const grid = Array.from({ length: W }, () => new Array(W).fill(1));
  const { path, pool = path[path.length - 1] } = PATHS[n];
  for (let i = 1; i < path.length; i++) {
    let [x, y] = path[i - 1]; const [tx, ty] = path[i];
    grid[y][x] = 0;
    while (x !== tx || y !== ty) { x += Math.sign(tx - x); y += Math.sign(ty - y); grid[y][x] = 0; }
  }
  const dist = distFrom(grid, 1, 1);
  // Every path leaves the lift heading east, the direction makeMaze calls facing 0.
  const maze = { grid, size: W, start: { x: 1, y: 1 }, pool: { x: pool[0], y: pool[1] }, steps: dist[pool[1]][pool[0]], facing: 0, dist, training: n };
  mazes.set(n, maze);
  return maze;
}

/** How many corners a trip's walk takes from the lift to the pool (the "one or two turns" promise, in tests). */
export function trainingTurns(trip) {
  const { path, pool } = PATHS[Number(trip)] || {};
  if (!path) return null;
  return pool ? 0 : path.length - 2;
}
