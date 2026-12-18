// Miner health: below Shaft 7 a cave-in, a worm left drinking and standing in the pool all take health off the miner.
// At zero they black out: no pay, and the Foreman has a scene of his own before they clock in again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Mines, wormTierOf } from '../server/mines.js';
import { Pvp } from '../server/pvp.js';
import { Barn } from '../server/barn.js';
import { Shop } from '../server/shop.js';
import { Foreman, RANTS } from '../server/foreman.js';
import { MINER_HP, HARM } from '../server/catalog/mine.js';
import { dailyLayout, mineDay } from '../server/engine/daily-maze.js';
import { WORM_SUCK_DELAY_MS } from '../server/engine/worms.js';

const V = { rulesVersion: 2 }, LIFT = { x: 1, y: 1 };

function fixture(t, { cave = 99 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-health-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2026-11-12T19:00:00Z') }, now = () => clock.now;
  const store = new Store(dir), accounts = new Accounts({ store, now });
  const barn = new Barn({ store, accounts, now }), shop = new Shop({ store, accounts, barn, now });
  const foreman = new Foreman({ store, accounts, now, randInt: () => 0 });
  const mines = new Mines({
    store, accounts, barn, foreman, now, owned: () => ({ 'mine-permit13': 1 }),
    randInt: (n) => (n === 100000 ? 20000 : 0), scareInt: (n) => n - 1, poolInt: () => 0, // every pool is a 1% puddle
    caveInt: () => cave, twinInt: () => 99, wormInt: (n) => n - 1, // no worm lands unless a test puts one there
    layout: (at) => dailyLayout(mineDay(at), 5), // Dead Man's Dig: worms are in play
  });
  const pvp = new Pvp({ store, accounts, mines, shop, barn, avatars: null, now, randInt: (n) => Math.floor(n / 2) });
  const ann = store.players.ann = { id: 'ann', name: 'ann', kind: 'password', login: { username: 'ann' }, createdAt: clock.now - 30 * 86400e3 };
  accounts.ensure(ann); ann.mining.shifts = 10; store.savePlayers();
  const call = (fn, s, extra) => mines[fn](ann, s.shiftId, { ...V, poolId: s.currentPoolId, ...extra });
  /** Walk up to the next pool and drain it. Returns the state after the look, and after the last drop. */
  const nextPool = (s) => {
    const seen = call('probe', s); if (!seen.pools) return [seen, seen];
    call('extract', seen, { action: 'start' }); clock.now += 500;
    return [seen, call('extract', seen, { action: 'continue' })];
  };
  return { clock, mines, pvp, foreman, ann, call, nextPool, start: (shaft) => mines.start(ann, { ...V, shaft }) };
}

test('a cave-in lands on the miner, bucket or no bucket; the third one blacks them out and the Foreman takes over', (t) => {
  const f = fixture(t, { cave: 0 }); // every pool below Shaft 7 brings the roof down
  const bankroll = f.ann.bankroll - 40; // the fare
  let s = f.start('13'), seen;
  assert.equal(s.hp, undefined, 'no meter until something lands');
  [seen, s] = f.nextPool(s);
  assert.deepEqual([seen.hp, seen.hurtBy, seen.spill], [MINER_HP - HARM.cave, 'cave', undefined], 'an empty bucket spills nothing, and it still hurts');
  [seen, s] = f.nextPool(s);
  assert.equal(seen.hp, MINER_HP - 2 * HARM.cave); assert.ok(seen.spill.lost > 0);
  assert.equal(f.call('probe', seen).hp, seen.hp, 'looking again does not bring it down again');
  assert.ok(s.collected > 0, 'still carrying acid going into the third');

  const out = f.call('probe', s);
  assert.equal(out.result, undefined, 'the haul stayed down there');
  assert.equal(out.pending.reason, 'blackout');
  assert.ok(RANTS.blackout.some(([shout]) => out.pending.lines[0].startsWith(shout)), 'his blackout scene, not the empty-bucket one');
  assert.equal(f.mines.doc.active.ann, undefined);
  assert.equal(f.ann.bankroll, bankroll); assert.equal(f.ann.mining.shifts, 10, 'not a shift, and not a cent');

  assert.throws(() => f.start('13'), (e) => e.code === 'foreman', 'he wants his sum first');
  const held = f.foreman.doc.pending.ann;
  assert.equal(f.foreman.answer(f.ann, held.id, String(held.problem.answer)).correct, true);
  assert.equal(f.start('13').hp, undefined, 'patched up: the next shift starts whole');
});

test('a worm that has started drinking also bites, three points a second; Shaft 7 is safe', (t) => {
  for (const [shaft, hurts] of [['13', true], ['7', false]]) {
    const f = fixture(t); f.start(shaft);
    f.clock.now += 8000; // past the landing grace
    f.mines.tickWorms(f.ann, { pose: LIFT, spawn: true });
    f.clock.now += WORM_SUCK_DELAY_MS;
    assert.equal(f.mines.tickWorms(f.ann, { pose: LIFT }).hp, undefined, 'the first second is free');
    f.clock.now += 1000;
    const v = f.mines.tickWorms(f.ann, { pose: LIFT });
    assert.deepEqual([v.hp, v.hurtBy], hurts ? [MINER_HP - HARM.worm, 'worm'] : [undefined, undefined], `shaft ${shaft}`);
    f.clock.now += 1000;
    assert.equal(f.mines.tickWorms(f.ann, { pose: LIFT, slash: v.worms[0].id }).hp, hurts ? MINER_HP - 2 * HARM.worm : undefined, 'billed for the beat it was cut on');
    f.clock.now += 1000;
    assert.equal(f.mines.tickWorms(f.ann, { pose: LIFT }).hp, hurts ? MINER_HP - 2 * HARM.worm : undefined, 'cut off: it stops');
  }
});

test('standing in the pool burns; mining from its edge does not', (t) => {
  const f = fixture(t); const s = f.start('13'), pool = s.pools[0];
  const at = (metres) => ({ x: pool.x + metres / 2.2, y: pool.y });
  f.mines.tickWorms(f.ann, { pose: at(1.5) });
  f.clock.now += 1000;
  assert.equal(f.mines.tickWorms(f.ann, { pose: at(1.5) }).hp, undefined, 'in reach of the MINE button, clear of the acid');
  f.clock.now += 1000;
  const v = f.mines.tickWorms(f.ann, { pose: at(0.3) });
  assert.deepEqual([v.hp, v.hurtBy], [MINER_HP - HARM.acid, 'acid']);
  f.clock.now += 400;
  assert.equal(f.mines.tickWorms(f.ann, { hold: true }).hp, MINER_HP - HARM.acid - 2, 'a mining pulse carries no pose: still where they last stood');
});

test('the heartbeat that takes the last of it ends the shift with the blackout scene', (t) => {
  const f = fixture(t); const s = f.start('13'), tick = () => f.pvp.tick(f.ann, { ...V, shiftId: s.shiftId, ...LIFT });
  f.mines.commit('ann', { ...f.mines.doc.active.ann, hp: 2, collected: 40000, worth: 40000 });
  f.clock.now += 8000; tick();
  f.mines.tickWorms(f.ann, { pose: LIFT, spawn: true });
  f.clock.now += WORM_SUCK_DELAY_MS; assert.equal(tick().hp, 2);
  f.clock.now += 1000;
  const v = tick();
  assert.equal(v.ended, true); assert.equal(v.result, undefined); assert.equal(v.pending.reason, 'blackout');
  assert.equal(f.mines.doc.active.ann, undefined);
  assert.equal(f.mines.doc.completed.ann.result, null, 'forty units in the bucket and none of it paid');
});

test('Shaft 13 spawns biting worms even on a Greenhorn Gulch (Tier 1) day', (t) => {
  assert.equal(wormTierOf({ shaft: '7', tier: 1 }), 1);
  assert.equal(wormTierOf({ shaft: '13', tier: 1 }), 3);
  assert.equal(wormTierOf({ shaft: '13', tier: 5 }), 5);
  assert.equal(wormTierOf({ shaft: '13' }), null);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-worms13-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2026-11-12T19:00:00Z') }, now = () => clock.now;
  const store = new Store(dir), accounts = new Accounts({ store, now });
  const mines = new Mines({
    store, accounts, now, owned: () => ({ 'mine-permit13': 1 }),
    randInt: (n) => (n === 100000 ? 20000 : 0), scareInt: (n) => n - 1, poolInt: () => 0,
    caveInt: () => 99, twinInt: () => 99, wormInt: () => 0,
    layout: (at, shaft) => dailyLayout(mineDay(at), 1, shaft),
  });
  const ann = store.players.ann = { id: 'ann', name: 'ann' };
  accounts.ensure(ann); ann.bankroll = 1000;

  const s7 = mines.start(ann, { ...V, shaft: '7' });
  const spot7 = s7.pools[1];
  for (let i = 0; i < 6; i++) { mines.tickWorms(ann, { pose: spot7 }); clock.now += 2000; }
  assert.equal(mines.tickWorms(ann, { pose: spot7 }).worms.length, 0, 'Tier 1 Shaft 7 has no worms');

  mines.commit('ann', null);
  clock.now = Date.parse('2026-11-12T19:00:00Z');
  const s13 = mines.start(ann, { ...V, shaft: '13' });
  mines.commit('ann', { ...mines.doc.active.ann, collected: 10000, worth: 10000 });
  const spot13 = s13.pools[1];
  for (let i = 0; i < 6; i++) { mines.tickWorms(ann, { pose: spot13 }); clock.now += 2000; }
  assert.ok(mines.tickWorms(ann, { pose: spot13 }).worms.length >= 1, 'Tier 1 Shaft 13 still lands worms');
});
