// The Heeshee Mazode must never be drawn inside rock. Reported: "the heeshee mazode just glitched through the level
// when I was about to catch him". The page used to glide it in a straight line toward the server's spot, which cut every
// corner and, when a late heartbeat threw the spot back a few tiles, ran it through the wall; and its steal lunge
// headed straight at you, round corners, through the wall. It now moves only along the server's route (open tiles).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HeesheeMazode, LUNGE_RANGE } from '../client/src/mines/heeshee.js';
import { shiftMaze } from '../server/engine/mine-tiers.js';
import { chaseRoute, CHASE_SPEED, routePoint, mazodeAt, FLEE_MS } from '../server/engine/mazode-chase.js';

const TILE = 2.2, BODY = 0.55;
const solidAt = (grid, x, z) => grid[Math.round(z / TILE)]?.[Math.round(x / TILE)] !== 0;
/** How far the body circle (radius BODY) pokes into any solid cell (cells are TILE squares centred on their tile). */
function poke(grid, x, z) {
  let worst = 0; const cx = Math.round(x / TILE), cy = Math.round(z / TILE);
  for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
    if (grid[j]?.[i] === 0) continue;
    const nx = Math.max(i * TILE - TILE / 2, Math.min(i * TILE + TILE / 2, x)), nz = Math.max(j * TILE - TILE / 2, Math.min(j * TILE + TILE / 2, z));
    worst = Math.max(worst, BODY - Math.hypot(x - nx, z - nz));
  }
  return worst;
}
const lcg = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

/** Run the page's chase for `ms` of server time at `fps`, with the clock skew wobbling by up to ±wobble ms every heartbeat. */
function runChase({ seed, wobble, fps = 60, ms = 60_000, phase = 'chase', caughtDist }) {
  const m = shiftMaze({ seed, cells: 7, tier: 1 }), grid = m.grid;
  const open = []; grid.forEach((row, y) => row.forEach((v, x) => v === 0 && open.push([x, y])));
  const [sx, sy] = open[(seed * 7) % open.length];
  const route = chaseRoute(grid, { x: sx, y: sy }, seed * 99991);
  const h = new HeesheeMazode(m, { armed: true }); h.state = 'chased';
  const view = phase === 'flee' ? { phase: 'flee', startedAt: 0, speed: CHASE_SPEED, caughtAt: 0, caughtDist, fleeAt: 0, fleeUntil: FLEE_MS, serverNow: 0 }
    : { phase: 'chase', startedAt: 0, speed: CHASE_SPEED, slowAt: 20_000, serverNow: 0 };
  h.x = sx * TILE; h.z = sy * TILE; h.follow(view, route, 0);
  const rnd = lcg(seed + 1), dt = 1 / fps, real = Date.now;
  let worst = 0, solid = 0, frames = 0;
  try {
    for (let t = 0; t < ms; t += dt * 1000) {
      if (Math.floor(t / 250) !== Math.floor((t - dt * 1000) / 250)) h.chase.skew = (rnd() - 0.5) * 2 * wobble;
      Date.now = () => t;
      h.update(dt, { x: -50, z: -50, yaw: 0, elapsedMs: 1e9 });
      frames++; worst = Math.max(worst, poke(grid, h.x, h.z)); if (solidAt(grid, h.x, h.z)) solid++;
    }
  } finally { Date.now = real; }
  return { worst, solid, frames };
}

test('its route is open floor, one step at a time (so following the route can never enter rock)', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const m = shiftMaze({ seed, cells: 7, tier: 1 }), grid = m.grid;
    const route = chaseRoute(grid, m.start, seed * 31);
    route.tiles.forEach(([x, y], i) => {
      assert.equal(grid[y][x], 0, `seed ${seed} step ${i} is rock`);
      if (i) assert.equal(Math.abs(x - route.tiles[i - 1][0]) + Math.abs(y - route.tiles[i - 1][1]), 1, `seed ${seed} step ${i} jumps`);
    });
  }
});

test('chase: the drawn Heeshee never pokes into rock, on any seed, frame rate or late heartbeat', () => {
  for (const wobble of [0, 150, 500, 1500]) for (const fps of [60, 20]) {
    let worst = 0, solid = 0;
    for (let seed = 1; seed <= 12; seed++) { const r = runChase({ seed, wobble, fps, ms: 45_000 }); worst = Math.max(worst, r.worst); solid += r.solid; }
    assert.equal(solid, 0, `wobble ${wobble} ms, ${fps} fps: centre inside rock`);
    assert.ok(worst < 1e-6, `wobble ${wobble} ms, ${fps} fps: body pokes ${worst.toFixed(3)} m into rock`);
  }
});

test('flee (three times your pace after a wrong riddle) never pokes into rock either', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const r = runChase({ seed, wobble: 400, phase: 'flee', caughtDist: 6, ms: FLEE_MS });
    assert.ok(r.worst < 1e-6 && r.solid === 0, `seed ${seed}: pokes ${r.worst.toFixed(3)} m`);
  }
});

test('it is drawn exactly where the server says when the heartbeat is on time, and never wanders off the route', () => {
  const m = shiftMaze({ seed: 5, cells: 7, tier: 1 }), route = chaseRoute(m.grid, m.start, 77);
  const h = new HeesheeMazode(m, { armed: true }); h.state = 'chased';
  const view = { phase: 'chase', startedAt: 0, speed: CHASE_SPEED, slowAt: 20_000, serverNow: 0 };
  h.x = m.start.x * TILE; h.z = m.start.y * TILE; h.follow(view, route, 0);
  const real = Date.now; let off = 0;
  try {
    for (let t = 0; t < 30_000; t += 1000 / 60) {
      Date.now = () => t; h.update(1 / 60, { x: -50, z: -50, yaw: 0, elapsedMs: 1e9 });
      if (t > 1000) { const at = mazodeAt(view, route, t); off = Math.max(off, Math.hypot(h.x - at.x * TILE, h.z - at.y * TILE)); }
    }
  } finally { Date.now = real; }
  assert.ok(off < 0.5, `drawn ${off.toFixed(2)} m from the server's spot`); // the same smoothing lag as before: well under a tile
});

test('reloading the page mid-chase puts it straight on the route, wherever the chase has got to', () => {
  const m = shiftMaze({ seed: 9, cells: 7, tier: 1 }), route = chaseRoute(m.grid, m.start, 4);
  const h = new HeesheeMazode(m, { armed: true }); h.state = 'chased';
  const view = { phase: 'chase', startedAt: 0, speed: CHASE_SPEED, slowAt: 20_000, serverNow: 30_000 };
  h.follow(view, route, 0); const real = Date.now; Date.now = () => 30_000;
  try { h.update(1 / 60, { x: -50, z: -50, yaw: 0, elapsedMs: 1e9 }); } finally { Date.now = real; }
  const at = mazodeAt(view, route, 30_000);
  assert.ok(Math.hypot(h.x - at.x * TILE, h.z - at.y * TILE) < 0.01);
  assert.equal(poke(m.grid, h.x, h.z), 0);
});

test('the steal lunge never cuts through a wall to reach you round a corner', () => {
  // . . . . .      open: (1,1) (1,2) (2,2)   — rock at (2,1) between the Heeshee and you
  // . o # . .
  // . o o . .
  const grid = Array.from({ length: 5 }, () => new Array(5).fill(1));
  grid[1][1] = 0; grid[2][1] = 0; grid[2][2] = 0;
  const h = new HeesheeMazode({ grid, pool: { x: 3, y: 3 }, start: { x: 1, y: 1 } }, { armed: true, hasBug: true, afterMs: 0, rand: () => 0 });
  h.update(0.05, { x: 1.1 * TILE, z: 1.1 * TILE, yaw: 0, elapsedMs: 1 });
  const p = { x: 1.95 * TILE, z: 1.85 * TILE, yaw: 0, elapsedMs: 2000 };
  h.x = 1.2 * TILE; h.z = 1.0 * TILE; h.state = 'wandering'; h.next = null;
  assert.equal(poke(grid, h.x, h.z), 0, 'starts clear of rock');
  assert.ok(Math.hypot(p.x - h.x, p.z - h.z) < LUNGE_RANGE, 'in lunge range as the crow flies');
  assert.ok(solidAt(grid, (h.x + p.x) / 2, (h.z + p.z) / 2), 'the straight line to you crosses rock');
  for (let i = 0; i < 40; i++) {
    h.update(0.02, p);
    assert.ok(!solidAt(grid, h.x, h.z), `frame ${i}: lunged into rock at ${(h.x / TILE).toFixed(2)},${(h.z / TILE).toFixed(2)}`);
    assert.ok(poke(grid, h.x, h.z) < 1e-6, `frame ${i}: body pokes ${poke(grid, h.x, h.z).toFixed(3)} m into rock`);
  }
});

test('it never lunges or steals diagonally through sealed kitty-corner walls', () => {
  // . # .    open: (1,1) and (2,2) only — solid rock at (1,2) and (2,1)
  // # . .
  const grid = Array.from({ length: 5 }, () => new Array(5).fill(1));
  grid[1][1] = 0; grid[2][2] = 0;
  const h = new HeesheeMazode({ grid, pool: { x: 3, y: 3 }, start: { x: 1, y: 1 } }, { armed: true, hasBug: true, afterMs: 0, rand: () => 0 });
  h.x = 2 * TILE; h.z = 2 * TILE; h.state = 'wandering';
  const p = { x: 1.5 * TILE - 0.38, z: 1.5 * TILE - 0.38, yaw: 0, elapsedMs: 5000, los: false };
  assert.ok(Math.hypot(p.x - h.x, p.z - h.z) < LUNGE_RANGE, 'in Euclidean lunge range across diagonal corner');
  for (let i = 0; i < 60; i++) {
    h.update(1 / 60, p);
    assert.ok(poke(grid, h.x, h.z) < 1e-6, `frame ${i}: body pokes ${poke(grid, h.x, h.z).toFixed(3)} m into rock`);
  }
  assert.equal(h.events.includes('lunge'), false);
  assert.equal(h.events.includes('steal'), false);
  assert.deepEqual([Math.round(h.x / TILE), Math.round(h.z / TILE)], [2, 2]);
});

test('a fresh steal glides out from tile 0 even when the response arrives >64 ms into the chase, while a reload snaps to the route', () => {
  const m = shiftMaze({ seed: 9, cells: 7, tier: 1 }), route = chaseRoute(m.grid, m.start, 4);
  const view = { phase: 'chase', startedAt: 0, speed: CHASE_SPEED, slowAt: 20_000, serverNow: 250 };
  const real = Date.now;
  try {
    Date.now = () => 250;
    const h = new HeesheeMazode(m, { armed: true });
    h.state = 'fleeing';
    h.x = m.start.x * TILE; h.z = m.start.y * TILE;
    h.follow(view, route, 0);
    h.update(1 / 60, { x: m.start.x * TILE, z: m.start.y * TILE, yaw: 0, elapsedMs: 5000 });
    assert.ok(h.cd > 0 && h.cd < 1.0, `expected smooth glide from 0, got cd=${h.cd}`);
    assert.equal(poke(m.grid, h.x, h.z), 0);

    const h2 = new HeesheeMazode(m, { armed: true });
    h2.follow(view, route, 0);
    h2.update(1 / 60, { x: -50, z: -50, yaw: 0, elapsedMs: 1e9 });
    assert.ok(Math.abs(h2.cd - mazodeAt(view, route, 250).d) < 0.01);
  } finally { Date.now = real; }
});

test('during a chase turn it faces along the corridor segment it is currently drawn on, not the next wall early', () => {
  const grid = Array.from({ length: 5 }, () => new Array(5).fill(0));
  const route = { tiles: [[1, 1], [2, 1], [3, 1], [3, 2], [3, 3]], ceil: [0, 0, 0, 0, 0] };
  const h = new HeesheeMazode({ grid, pool: { x: 3, y: 3 }, start: { x: 1, y: 1 } }, { armed: true });
  const view = { phase: 'chase', startedAt: 0, speed: CHASE_SPEED, slowAt: 20_000, serverNow: 0 };
  h.follow(view, route, 0);
  h.cd = 1.5;
  h.facing = Math.PI / 2;
  const real = Date.now;
  try {
    Date.now = () => 0;
    h.update(1 / 60, { x: -50, z: -50, yaw: 0, elapsedMs: 1e9 });
  } finally { Date.now = real; }
  assert.ok(h.cd < 2, `expected drawn cd < 2, got ${h.cd}`);
  assert.ok(Math.abs(h.facing - Math.PI / 2) < 1e-4, `turned early toward next wall: facing=${h.facing}`);
});
