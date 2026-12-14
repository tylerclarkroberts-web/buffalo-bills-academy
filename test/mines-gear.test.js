import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Mines, rollScare, SCARE_CHANCE, FAUN_CHANCE, HEESHEE_CHANCE, DEEP_SCARE_CHANCE, DEEP_HEESHEE_CHANCE } from '../server/mines.js';
import { Shop } from '../server/shop.js';
import { CATALOG, ITEM } from '../server/catalog/index.js';
import { MINE_ITEMS, SHAFTS } from '../server/catalog/mine.js';

const version = { rulesVersion: 2 };
// payout roll 20000 = an ordinary bucket ($80 per 100 units with these pinned rolls); 0 = the motherlode.
function fixture(t, { own = {}, payout = 20000, pool = 99999, cave = 99, twin = 99 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-gear-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: 1_800_000_000_000 };
  const store = new Store(dir); const accounts = new Accounts({ store, now: () => clock.now });
  const mines = new Mines({ store, accounts, now: () => clock.now, owned: () => own,
    randInt: (n) => (n === 100000 ? payout : 0), scareInt: (n) => n - 1, poolInt: () => pool, caveInt: () => (typeof cave === 'function' ? cave() : cave), twinInt: () => twin, vein: () => ({ veinMs: 60000, cells: 7 }) });
  const player = store.players.miner = { id: 'miner', name: 'Miner' }; accounts.ensure(player);
  const call = (fn, s, extra) => mines[fn](player, s.shiftId, { ...version, poolId: s.currentPoolId, ...extra });
  /** Walk the chain, draining every pool, until the bucket settles. */
  const fill = (s) => {
    for (let guard = 0; guard < 5000 && !s.result; guard++) {
      const p = s.pools.find((x) => x.id === s.currentPoolId);
      if (p.quantity === null) { s = call('probe', s); continue; }
      call('extract', s, { action: 'start' }); clock.now += 500; s = call('extract', s, { action: 'continue' });
    }
    return s;
  };
  return { clock, mines, player, call, fill, start: (extra) => mines.start(player, { ...version, ...extra }) };
}

test('mine gear is in the store catalog and every shaft permit exists', () => {
  for (const x of MINE_ITEMS) assert.equal(CATALOG.includes(ITEM[x.id]), true);
  for (const s of SHAFTS) assert.ok(!s.permit || ITEM[s.permit], `${s.id}: no permit item`);
  assert.deepEqual(SHAFTS.map((s) => s.id), ['7', '13']);
  assert.deepEqual(SHAFTS.map((s) => s.quality), [1, 3]);
  assert.equal(MINE_ITEMS.some((x) => x.cap), false, 'nobody sells a bigger bucket: everyone carries 100 units');
  assert.equal(ITEM['mine-rod'], undefined, 'dowsing rod is not in the catalog');
});

test('retired Shaft 13 gear keeps its refund price and no longer promises a paid mining shift', () => {
  const permit = ITEM['mine-permit13'], claw = ITEM['part-hoist'];
  assert.deepEqual([permit.retired, claw.retired], [true, true]);
  assert.deepEqual([permit.price, claw.price], [3000, 6000]);
  assert.match(permit.desc, /free/);
  assert.doesNotMatch(permit.desc, /×3|\$40/);
});

test('Shaft 7 is one plain bucket of plain acid, whatever permits you hold', (t) => {
  const f = fixture(t, { own: { 'mine-permit13': 1 } });
  const s = f.start();
  assert.equal(s.capacity, 100); assert.equal(s.shaft, '7'); assert.equal(f.player.bankroll, 1000);
  const done = f.fill(s);
  assert.equal(done.result.amount, 80); assert.equal(done.result.capacity, 100);
});

test('a deeper shaft needs its permit, charges the fare once and pays for better acid', (t) => {
  const locked = fixture(t);
  assert.throws(() => locked.start({ shaft: '13' }), (e) => e.status === 403);
  assert.equal(locked.player.bankroll, 1000);

  const f = fixture(t, { own: { 'mine-permit13': 1 } });
  assert.equal(f.mines.office(f.player).shafts.find((x) => x.id === '13').open, true);
  assert.equal(f.mines.office(f.player).shafts.find((x) => x.id === '13').quality, 3);
  let s = f.start({ shaft: '13' });
  assert.equal(s.capacity, 100); assert.equal(f.player.bankroll, 960);
  assert.equal(f.start({ shaft: '13' }).shiftId, s.shiftId, 'resuming is the same shift');
  assert.equal(f.player.bankroll, 960, 'resuming never charges again');
  s = f.call('probe', s);
  assert.equal(s.pools[0].quantity, 100, 'the bucket is 100 units in every shaft');
  assert.equal(s.pools[0].rich, 3, 'Shaft 13 acid is worth three times Shaft 7\'s');
  const done = f.fill(s);
  assert.equal(done.result.collected, 100); assert.equal(done.result.amount, 240); assert.equal(done.result.rich, 3);
  assert.equal(f.player.bankroll, 960 + 240);
});

test('the elevator turns away a miner who cannot cover the fare', (t) => {
  const f = fixture(t, { own: { 'mine-permit13': 1 } });
  f.player.bankroll = 39;
  assert.throws(() => f.start({ shaft: '13' }), (e) => e.status === 402);
  assert.equal(f.player.bankroll, 39); assert.equal(f.mines.doc.active.miner, undefined);
});

test('the straw and the shop-vac only change how fast the bucket fills', (t) => {
  for (const [own, units] of [[{}, 2.5], [{ 'mine-straw': 1 }, 5], [{ 'mine-straw': 1, 'mine-shopvac': 1 }, 25]]) {
    const f = fixture(t, { own });
    let s = f.start(); assert.equal(s.extractionRate, units * 2);
    s = f.call('probe', s); // default roll fills the whole bucket
    f.call('extract', s, { action: 'start' }); f.clock.now += 500;
    assert.equal(f.call('extract', s, { action: 'continue' }).collected, units);
  }
});

test('a rare find is one find, whatever the shaft', (t) => {
  const f = fixture(t, { own: { 'mine-permit13': 1 }, payout: 0 });
  const done = f.fill(f.start({ shaft: '13' }));
  assert.equal(done.result.outcome, 'motherlode'); assert.equal(done.result.collected, 100); assert.equal(done.result.amount, 10000); assert.equal(done.result.rich, undefined);
});

test('Shaft 13 can cave in and spill a quarter of the bucket; Shaft 7 never does', (t) => {
  const safe = fixture(t, { cave: 0 }); let s = safe.start();
  assert.equal(safe.fill(s).result.amount, 80, 'Shaft 7 ignores the cave-in roll');
  let rolls = 0; // the first two pools bring the roof down: a third would black the miner out (test/mines-health.test.js)
  const f = fixture(t, { own: { 'mine-permit13': 1 }, cave: () => (rolls++ < 2 ? 0 : 99), pool: 30000 }); s = f.start({ shaft: '13' });
  assert.equal(s.capacity, 100);
  assert.doesNotMatch(JSON.stringify(s), /"cave"/, 'the trap is never sent to the client');
  s = f.call('probe', s);
  assert.equal(s.pools[0].quantity, 50, 'halfway of the bucket');
  assert.equal(s.spill, undefined, 'an empty bucket has nothing to spill');
  while (s.currentPoolId === 'p0') { f.call('extract', s, { action: 'start' }); f.clock.now += 500; s = f.call('extract', s, { action: 'continue' }); }
  const carried = s.collected;
  assert.equal(carried, 50);
  s = f.call('probe', s);
  assert.deepEqual(s.spill, { poolId: 'p1', lost: carried * 0.25 }); assert.equal(s.collected, carried * 0.75);
  assert.equal(s.pools[1].quantity, 50, 'the next fill is clamped only to remaining space, which is still 62.5');
  assert.deepEqual(f.call('probe', s).spill, s.spill, 'asking again does not spill again');
  const done = f.fill(s);
  assert.equal(done.result.collected, 100); assert.equal(done.result.amount, 240, 'what is left after a spill is as good as it was');
});

test('Shaft 13 never takes a twin-faun exit cut, and raises Stalker/Heeshee odds without the friendly faun', (t) => {
  const f = fixture(t, { own: { 'mine-permit13': 1 }, twin: 0 }); f.player.bankroll = 1000;
  const s = f.start({ shaft: '13' });
  const done = f.fill(s).result;
  assert.equal(done.twin, undefined);
  assert.equal(done.amount, 240);
  assert.equal(f.player.bankroll, 1000 - 40 + 240);

  let s7 = 0, f7 = 0, h7 = 0, s13 = 0, f13 = 0, h13 = 0;
  for (let r = 0; r < 100000; r += 100) {
    const o7 = rollScare(() => r, '7'), o13 = rollScare(() => r, '13');
    if (o7.scare) s7++; if (o7.faun) f7++; if (o7.heeshee) h7++;
    if (o13.scare) s13++; if (o13.faun) f13++; if (o13.heeshee) h13++;
  }
  assert.equal(s7, SCARE_CHANCE / 100); assert.equal(f7, FAUN_CHANCE / 100); assert.equal(h7, HEESHEE_CHANCE / 100);
  assert.equal(s13, DEEP_SCARE_CHANCE / 100); assert.equal(f13, 0); assert.equal(h13, DEEP_HEESHEE_CHANCE / 100);
});

test('legacy shaft permits (8, 12, earl) migrate cleanly to mine-permit13', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-permit-mig-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new Store(dir), accounts = new Accounts({ store, now: () => 1_800_000_000_000 });
  store.saveDoc('shop', {
    inv: {
      a: { own: { 'mine-permit8': 1 } },
      b: { own: { 'mine-permit12': 1, 'mine-permitearl': 1 } },
    },
  });
  const shop = new Shop({ store, accounts, barn: { petView: () => ({}), bugs: () => [] }, now: () => 1_800_000_000_000 });
  assert.deepEqual(shop.inv('a').own, { 'mine-permit13': 1 });
  assert.deepEqual(shop.inv('b').own, { 'mine-permit13': 1 });
});

test('retiring Shaft 13 refunds one permit and each owned claw exactly once, with a durable receipt', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-shaft-refund-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const now = () => 1_800_000_000_000;
  const store = new Store(dir), accounts = new Accounts({ store, now });
  const barn = { petView: () => ({ pen: { stage: 'creature' } }), bugs: () => [] };
  for (const id of ['a', 'b', 'c']) accounts.ensure(store.players[id] = { id });
  store.saveDoc('shop', { inv: {
    a: { own: { 'mine-permit8': 1, 'mine-permit12': 1, 'part-hoist': 2 } },
    b: { own: { 'mine-permit13': 1 } },
    c: { own: { 'part-drill': 1 } },
  } });
  new Shop({ store, accounts, barn, now, shaft13Open: false });
  assert.equal(store.players.a.bankroll, 1000, 'closed shaft does not trigger refunds');
  assert.equal(store.players.a.mining.shaft13Refund, undefined);
  const commit = store.commitPlayerDrafts;
  store.commitPlayerDrafts = () => { throw Error('disk unavailable'); };
  assert.throws(() => new Shop({ store, accounts, barn, now, shaft13Open: true }), /disk unavailable/);
  assert.equal(store.players.a.bankroll, 1000);
  assert.equal(store.players.a.mining.shaft13Refund, undefined);
  store.commitPlayerDrafts = commit;
  const shop = new Shop({ store, accounts, barn, now, shaft13Open: true });
  const { a, b, c } = store.players;
  assert.deepEqual([a.bankroll, b.bankroll, c.bankroll], [16000, 4000, 1000]);
  assert.equal(a.txns.at(-1).type, 'shaft13-refund');
  assert.equal(a.mining.earned, 0);
  assert.equal(shop.inv('a').own['part-hoist'], 2);
  assert.equal(shop.view(c).items.some((x) => ['part-hoist', 'mine-permit13'].includes(x.id)), false);
  assert.throws(() => shop.buy(c, 'mine-permit13', { confirm: true }), /stopped stocking/);
  a.txns = []; store.savePlayers();
  const fresh = new Store(dir);
  new Shop({ store: fresh, accounts: new Accounts({ store: fresh, now }), barn, now, shaft13Open: true });
  assert.equal(fresh.players.a.bankroll, 16000, 'receipt survives reboot and ledger truncation');
  assert.equal(fresh.players.b.bankroll, 4000);
});
