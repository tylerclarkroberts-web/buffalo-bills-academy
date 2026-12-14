// The mines faun: 20% of shifts, never with the visitor, lingers between visits and steps aside for the miner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Mines, rollScare, SCARE_CHANCE, FAUN_CHANCE, HEESHEE_CHANCE } from '../server/mines.js';
import { FaunFollower, APPEAR_AFTER_MS, BODY_RADIUS } from '../client/src/mines/faunFollower.js';
import { tileOf, TILE } from '../client/src/mines/stalker.js';

test('encounter roll is 28% visitor, 20% faun, 20% Heeshee, and never two at once', () => {
  let scare = 0, faun = 0, heeshee = 0, both = 0, neither = 0;
  for (let r = 0; r < 100000; r++) {
    const out = rollScare(() => r);
    const n = !!out.scare + !!out.faun + !!out.heeshee;
    if (n > 1) both++;
    else if (out.scare) scare++;
    else if (out.faun) faun++;
    else if (out.heeshee) heeshee++;
    else neither++;
  }
  assert.equal(scare, SCARE_CHANCE);
  assert.equal(faun, FAUN_CHANCE);
  assert.equal(heeshee, HEESHEE_CHANCE);
  assert.equal(both, 0);
  assert.equal(scare + faun + heeshee + neither, 100000);
  assert.deepEqual(rollScare(() => 0), { scare: true, faun: false, heeshee: false });
  assert.deepEqual(rollScare(() => SCARE_CHANCE), { scare: false, faun: true, heeshee: false });
  assert.deepEqual(rollScare(() => SCARE_CHANCE + FAUN_CHANCE), { scare: false, faun: false, heeshee: true });
  assert.deepEqual(rollScare(() => 99999), { scare: false, faun: false, heeshee: false });
});

function minesFixture(t, scareInt) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-faun-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: 1_800_000_000_000 };
  const store = new Store(dir);
  const accounts = new Accounts({ store, now: () => clock.now });
  const mines = new Mines({
    store, accounts, now: () => clock.now,
    randInt: (n) => (n === 100000 ? 50000 : 0),
    scareInt, vein: () => ({ veinMs: 60000, cells: 7 }),
  });
  const player = store.players.miner = { id: 'miner', name: 'Miner' };
  accounts.ensure(player);
  return { mines, player, start: () => mines.start(player, { rulesVersion: 2 }) };
}

test('clock-in sends faun on a faun roll and never with the visitor', (t) => {
  const faunShift = minesFixture(t, () => SCARE_CHANCE).start();
  assert.equal(faunShift.faun, true);
  assert.equal(faunShift.scare, null);

  const scareShift = minesFixture(t, () => 0).start();
  assert.ok(scareShift.scare);
  assert.equal(scareShift.faun, undefined);

  const quiet = minesFixture(t, (n) => n - 1).start();
  assert.equal(quiet.scare, null);
  assert.equal(quiet.faun, undefined);
  assert.equal(quiet.heeshee, undefined);

  const heesheeShift = minesFixture(t, () => SCARE_CHANCE + FAUN_CHANCE).start();
  assert.equal(heesheeShift.heeshee, true);
  assert.equal(heesheeShift.faun, undefined);
  assert.equal(heesheeShift.scare, null);
});

// A one-wide north-south corridor ending in a dead end at (3,5), with a cross passage at (3,1).
const G = [
  '#########',
  '#.......#',
  '###.#####',
  '###.#####',
  '###.#####',
  '###.#####',
  '#########',
].map((r) => [...r].map((c) => (c === '#' ? 1 : 0)));
const MAZE = { grid: G, pool: { x: 7, y: 1 }, start: { x: 1, y: 1 } };
const at = (tx, ty) => ({ x: tx * TILE, z: ty * TILE });

function feed(fn, p, dt = 1 / 60, frames = 1) {
  for (let i = 0; i < frames; i++) fn.update(dt, { t: i * dt, yaw: 0, elapsedMs: APPEAR_AFTER_MS + 500, pushing: false, ...p });
}

test('an unarmed faun never appears; an armed one trots in after the delay and bleats', () => {
  const off = new FaunFollower(MAZE, { armed: false });
  feed(off, { ...at(1, 1), elapsedMs: 99999 });
  assert.equal(off.state, 'off');
  assert.equal(off.blocks(off.x, off.z, 0.38), false);

  const fn = new FaunFollower(MAZE, { armed: true, afterMs: APPEAR_AFTER_MS, rand: () => 0 });
  fn.update(0.05, { t: 0, ...at(1, 1), yaw: -Math.PI / 2, elapsedMs: 500, pushing: false });
  assert.equal(fn.state, 'dormant');
  fn.update(0.05, { t: 1, ...at(1, 1), yaw: -Math.PI / 2, elapsedMs: APPEAR_AFTER_MS + 10, pushing: false });
  assert.equal(fn.state, 'following');
  assert.deepEqual(fn.events.filter((e) => e === 'appear' || e === 'bleat').slice(0, 2), ['appear', 'bleat']);
  const [tx, ty] = tileOf(fn.x, fn.z);
  assert.equal(G[ty][tx], 0, 'spawns on open tunnel');
  assert.ok(Math.abs(tx - MAZE.pool.x) + Math.abs(ty - MAZE.pool.y) > 1, 'not on the acid');
});

test('he is solid up close and you can stand beside him out of his body', () => {
  const fn = new FaunFollower(MAZE, { armed: true, rand: () => 0 });
  fn.update(0.05, { t: 0, ...at(1, 1), yaw: -Math.PI / 2, elapsedMs: APPEAR_AFTER_MS + 10, pushing: false });
  assert.equal(fn.blocks(fn.x, fn.z, 0.38), true);
  assert.equal(fn.blocks(fn.x + BODY_RADIUS + 0.38 + 0.05, fn.z, 0.38), false);
});

test('he steps toward the wall before contact and stays aside for a slow walk out of a dead end', () => {
  const fn = new FaunFollower(MAZE, { armed: true, rand: () => 0 });
  fn.state = 'following'; fn.x = 3 * TILE; fn.z = 4 * TILE;
  let z = 5 * TILE;
  for (let i = 0; i < 160; i++) {
    z -= .025;
    assert.equal(fn.blocks(3 * TILE, z, .38), false, 'centre of the passage stays walkable');
    feed(fn, { x: 3 * TILE, z }, .05);
    if (i === 32) {
      const offset = Math.abs(fn.x - 3 * TILE);
      assert.ok(offset > 0 && offset < TILE / 2, 'visible sidestep stays inside the tunnel');
      feed(fn, { x: 3 * TILE, z }, .05, 80); // stop partway through the pass
    }
  }
  assert.deepEqual(fn.events.filter(e => e === 'yield'), ['yield']);
  assert.equal(fn.z, 4 * TILE, 'no retreat down the middle of the same tunnel');
  assert.ok(Math.abs(fn.x - 3 * TILE) > .6);
  assert.equal(fn.blocks(fn.x, fn.z, .38), false, 'can turn around and walk right back');
});

test('he yields even in a two-tile alcove with the pool at his feet', () => {
  const tight = ['####', '#.##', '#.##', '####'].map(r => [...r].map(c => c === '#' ? 1 : 0));
  const fn = new FaunFollower({ grid: tight, pool: { x: 1, y: 1 } }, { armed: true, rand: () => 0 });
  fn.state = 'following'; fn.x = TILE; fn.z = TILE;
  feed(fn, at(1, 2), .05, 40);
  assert.equal(fn.blocks(TILE, TILE, .38), false);
  assert.equal(fn.z, TILE, 'does not swap onto the miner');
});
