// Extinct bugs hatched from Shaft 13 fossils and amber (#176): roster, secrecy, Shaft 13 exclusivity,
// carry-out peril (escape, blackout, PvP), GFR Farms cold storage, and 5d/6d incubation with speedups.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, idOf, DEFAULT_INCUBATE_MS, AMBER_INCUBATE_MS, STONE_INCUBATE_MS, FOSSIL_WARM_SHAVE_MS, FOSSIL_ACID_SHAVE_MS } from '../server/barn.js';
import { Mines, FOSSIL_CHANCE, rollCaveAmbushes } from '../server/mines.js';
import { Foreman } from '../server/foreman.js';
import { BY_ID } from '../server/engine/creatures.js';
import { undergrowth } from '../server/valley/catalog.js';
import { historySites } from '../server/valley/naturalHistory.js';
import { EXTINCT_IDS, ANCIENT_TYPES, EXTINCT_FOSSIL, fossilKindOf, isExtinct, rarityOf, typeOf } from '../server/engine/bug-types.js';
import { factsFor, factCard } from '../server/engine/bug-facts.js';
import { SPECIES_TOOL } from '../server/engine/tools.js';
import { movesFor, traitFor, effectiveStats, statTotal } from '../server/engine/bug-combat.js';
import { farthest } from '../server/engine/maze.js';
import { shiftMaze } from '../server/engine/mine-tiers.js';
import { drawBug } from '../client/src/barn/sprite.js';
import { drawFossil } from '../client/src/barn/draw.js';
import { introLine } from '../client/src/barn/boutFx.js';

const DAY = 24 * 3600e3;

function setupUnit(t, { incubateMs = DEFAULT_INCUBATE_MS, fossilInt = null, forceFossil = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-fossil-unit-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2032-05-01T18:00:00Z') }, now = () => clock.now;
  const store = new Store(dir), accounts = new Accounts({ store, now });
  const barn = new Barn({ store, accounts, now, incubateMs });
  const foreman = new Foreman({ store, accounts, now });
  const shopDoc = { inv: { a: { own: { 'mine-permit13': 1 } }, b: { own: { 'mine-permit13': 1 } } } };
  const owned = (id) => shopDoc.inv[id]?.own || {};
  const mines = new Mines({
    store, accounts, now, barn, foreman, owned, fossilInt, forceFossil,
    randInt: (n) => Math.min(n - 1, Math.floor(n / 2)),
    scareInt: (n) => n - 1,
    poolInt: () => 50000,
    caveInt: () => 99,
    twinInt: () => 99,
    wormInt: (n) => n - 1,
  });
  store.players.a = { id: 'a', name: 'Alice', bankroll: 2000, txns: [], stats: {}, mining: { shifts: 0, earned: 0, jackpots: 0, best: 0, history: [], recentStarts: [], totalMs: 0, timedShifts: 0 }, holdings: {}, invest: { realized: 0 } };
  store.players.b = { id: 'b', name: 'Bob', bankroll: 2000, txns: [], stats: {}, mining: { shifts: 0, earned: 0, jackpots: 0, best: 0, history: [], recentStarts: [], totalMs: 0, timedShifts: 0 }, holdings: {}, invest: { realized: 0 } };
  store.savePlayers();
  return { clock, store, accounts, barn, foreman, mines, player: (id = 'a') => store.players[id] };
}

async function setupHttp(t, { incubateMs = String(DEFAULT_INCUBATE_MS), forceFossil = true, shaft13Open = true } = {}) {
  const prefix = path.join(os.tmpdir(), 'bba-fossil-http-');
  const dataDir = fs.mkdtempSync(prefix);
  const clock = { now: Date.parse('2032-05-01T18:00:00Z') };
  const { app, service, shutdown } = createApp({
    dataDir, now: () => clock.now, devLogin: true,
    env: { BARN_INCUBATE_MS: incubateMs, ...(forceFossil ? { MINE_TEST_FOSSIL: '1' } : {}), ...(shaft13Open ? {} : { SHAFT_13_OPEN: '0' }) },
    randInt: (n) => Math.min(n - 1, Math.floor(n / 2)),
    scareInt: (n) => n - 1,
    poolInt: () => 50000,
  });
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => {
    shutdown(); server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const client = (cookie) => async (method, url, body) => {
    const res = await fetch(base + url, {
      method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  const anon = client();
  const login = async (name) => {
    const res = await fetch(base + '/auth/dev', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, email: `${name}@example.test` }),
    });
    const body = await res.json();
    const cookie = res.headers.get('set-cookie').split(';')[0];
    return { id: body.id, api: client(cookie) };
  };
  return { clock, service, anon, login };
}

test('extinct roster, types, fossil kinds, fact sheets, kits, and tools meet the contract', () => {
  assert.deepEqual(EXTINCT_IDS, ['arthropleura', 'isotelus', 'hallucigenia', 'jaekelopterus', 'pulmonoscorpius', 'anomalocaris', 'titanomyrma', 'pseudopulex', 'chimerarachne']);
  const byType = Object.fromEntries(ANCIENT_TYPES.map((t) => [t, 0]));
  for (const id of EXTINCT_IDS) {
    const bug = BY_ID[id];
    assert.ok(bug, `${id} in BY_ID`);
    assert.equal(rarityOf(id), 3, `${id} is Rare`);
    assert.equal(isExtinct(id), true);
    const t = typeOf(id);
    assert.ok(ANCIENT_TYPES.includes(t), `${id} has an ancient type (${t})`);
    byType[t]++;
    const expectedKind = ['titanomyrma', 'pseudopulex', 'chimerarachne'].includes(id) ? 'amber' : 'stone';
    assert.equal(EXTINCT_FOSSIL[id], expectedKind);
    assert.equal(fossilKindOf(id), expectedKind);
    const bst = statTotal(effectiveStats(id, 0));
    assert.ok(bst >= 17 && bst <= 18, `${id} Stage I BST ${bst}`);
    assert.ok(bug.facts.length >= 5 && bug.sources.length >= 1, `${id} facts/sources`);
    const f = factsFor(id);
    assert.ok(f?.found && f?.eats && Array.isArray(f?.facts) && f.facts.length >= 2, `${id} FACTS`);
    assert.ok(factCard(id, { evo: 1 })?.lore?.some((l) => l.key === 'stage2'), `${id} STAGE_II_NAME`);
    assert.ok(SPECIES_TOOL[id], `${id} SPECIES_TOOL`);
    assert.equal(movesFor(id, 10).length, 6, `${id} 6-move kit`);
    const tr = traitFor(id);
    assert.ok(tr?.name && tr?.description, `${id} trait`);
  }
  assert.deepEqual(byType, { stone: 3, amber: 3, abyss: 3 });
  assert.equal(isExtinct('lamprima'), false);
  assert.equal(fossilKindOf('lamprima'), null);
});

test('Shaft 13 banks the seven undergrowth bugs, never incidental wildlife or journal clues', (t) => {
  const { barn } = setupUnit(t);
  const haul = undergrowth.map(species => ({ species, level: 5 }));
  assert.equal(haul.length, 7);
  for (const { id } of historySites) {
    assert.equal(BY_ID[id], undefined, id);
    assert.throws(() => barn.depositValley('a', id, [haul[0], { species: id, level: 1 }]), /Unknown valley specimen/);
  }
  assert.equal(barn.bugs('a').length, 0, 'a bad manifest cannot bank even the first bug');
  barn.depositValley('a', 'new-catches', haul);
  const kept = [...barn.bugs('a'), ...barn.farmBugs('a')];
  assert.deepEqual(kept.map(b => b.species), undergrowth);
  for (const bug of kept) {
    assert.ok(bug.valley && barn.doc.dex.a[bug.species], bug.species);
    assert.equal(fossilKindOf(bug.species), null, bug.species);
  }
});

test('extinct bugs never spawn from normal mine eggs, roaming wilds, or cave ambushes', (t) => {
  const { barn, mines, store } = setupUnit(t);
  let i = 0;
  barn.eggInt = (n) => (i++ % n);
  for (let k = 0; k < 200; k++) {
    delete barn.doc.pens.eggtest;
    barn.layEgg('eggtest');
    assert.equal(isExtinct(barn.doc.pens.eggtest.species), false, `egg roll ${k}`);
  }
  for (const shaft of ['7', '13']) {
    for (let tier = 1; tier <= 5; tier++) {
      for (const day of ['2032-05-01', '2032-05-02', '2032-05-03']) {
        const s = { rulesVersion: 2, seed: 7 + tier, cells: tier * 2 + 4, tier, pools: [], startedAt: 1, day, shaft };
        for (const w of mines.wildsFor(s)) assert.equal(isExtinct(w.species), false, `wild ${shaft}/${tier}/${w.species}`);
      }
    }
  }
  const s13 = { id: 'amb1', seed: 12345, cells: 14, tier: 5, pools: [{ x: 3, y: 3 }], shaft: '13' };
  const maze = shiftMaze(s13);
  for (let k = 0; k < 50; k++) {
    for (const a of rollCaveAmbushes({ ...s13, id: `amb${k}`, seed: 100 + k }, maze)) {
      assert.equal(isExtinct(a.species), false, `cave ambush ${a.species}`);
    }
  }
  store.players.p = { id: 'p', name: 'P', bankroll: 2000, mining: { recentStarts: [] } };
  barn.doc.pens.p = { stage: 'creature', species: 'lamprima', eggAt: 1, bornAt: 1, xp: 0 };
  const active = mines.start(store.players.a, { rulesVersion: 2, shaft: '13' });
  const poolId = active.currentPoolId;
  // Force pool cave ambush path in probe across several shifts
  for (let k = 0; k < 12; k++) {
    delete mines.doc.active.a;
    const sh = mines.start({ ...store.players.a, mining: { recentStarts: [] } }, { rulesVersion: 2, shaft: '13' });
    const raw = mines.doc.active.a;
    raw.pools[0].cave = true;
    const probed = mines.probe(store.players.a, sh.shiftId, { rulesVersion: 2, poolId: sh.currentPoolId });
    if (probed.ambushBug) assert.equal(isExtinct(probed.ambushBug.species), false);
  }
  assert.ok(poolId);
});

test('fossils spawn only in Shaft 13, use isolated RNG, keep deep placement, and preserve secrecy', (t) => {
  const hitUnit = setupUnit(t, { fossilInt: () => 0 });
  const missUnit = setupUnit(t, { fossilInt: (n) => (n === 100000 ? 99999 : 0) });
  // Shaft 7 NEVER spawns a fossil, even with forceFossil or zero roll.
  const uForced = setupUnit(t, { forceFossil: true, fossilInt: () => 0 });
  const s7 = uForced.mines.start(uForced.player('a'), { rulesVersion: 2, shaft: '7' });
  assert.equal(s7.fossil, undefined);
  assert.equal(uForced.mines.doc.active.a.fossil, undefined);

  // Shaft 13 with fossilInt hit vs miss produces identical non-fossil shift rolls.
  const pubHit = hitUnit.mines.start(hitUnit.player('a'), { rulesVersion: 2, shaft: '13' });
  const pubMiss = missUnit.mines.start(missUnit.player('a'), { rulesVersion: 2, shaft: '13' });
  assert.ok(pubHit.fossil && (pubHit.fossil.kind === 'amber' || pubHit.fossil.kind === 'stone'));
  assert.equal(pubMiss.fossil, undefined);
  const rawHit = hitUnit.mines.doc.active.a, rawMiss = missUnit.mines.doc.active.a;
  assert.equal(rawHit.outcome.outcome, rawMiss.outcome.outcome);
  assert.equal(rawHit.outcome.amount, rawMiss.outcome.amount);
  assert.deepEqual(rawHit.pools.map((p) => p.roll), rawMiss.pools.map((p) => p.roll));
  // Secrecy on public shift
  assert.equal(pubHit.fossil.species, undefined);
  assert.equal(pubHit.fossil.shiny, undefined);
  assert.equal(pubHit.fossil.carried, false);
  // Deep placement off pools
  const maze = shiftMaze(rawHit);
  const minDeep = Math.max(6, Math.floor(farthest(maze) * 0.55));
  assert.ok(maze.dist[rawHit.fossil.y][rawHit.fossil.x] >= minDeep || maze.dist[rawHit.fossil.y][rawHit.fossil.x] >= 3);
  assert.ok(!rawHit.pools.some((p) => p.x === rawHit.fossil.x && p.y === rawHit.fossil.y));

  // Resume keeps original fossil without re-rolling.
  hitUnit.clock.now += 10000;
  const resumed = hitUnit.mines.start(hitUnit.player('a'), { rulesVersion: 2, shaft: '13' });
  assert.equal(resumed.resumed, true);
  assert.deepEqual(resumed.fossil, pubHit.fossil);
  assert.ok(FOSSIL_CHANCE[1] < FOSSIL_CHANCE[5]);
});

test('Shaft 13 opens for free exploration only and old fossil eggs still hide their species until hatch', async (t) => {
  const { clock, service, login } = await setupHttp(t);
  const user = await login('fossilminer');
  const before = service.store.players[user.id].bankroll;
  const office = (await user.api('GET', '/api/mines/office')).body;
  const landing = office.shafts.find((s) => s.id === '13');
  assert.equal(landing.open, true);
  assert.equal(landing.fare, 0);
  assert.equal(landing.expedition, true);
  assert.equal(office.valley.open, true);
  assert.equal(office.valley.eligible, false, 'no partner for the time machine yet');
  assert.equal((await user.api('POST', '/api/mines/start', { rulesVersion: 2, shaft: '13' })).status, 409);
  assert.equal((await user.api('POST', '/api/mines/fossil', { rulesVersion: 2, shiftId: 'gone' })).status, 404);
  assert.equal((await user.api('POST', '/api/dev/fossil', {})).status, 404);
  assert.equal(service.mines.doc.active[user.id], undefined);
  assert.equal(service.store.players[user.id].bankroll, before);
  service.barn.layFossil(user.id, { species: 'arthropleura', kind: 'stone' });
  const foremanRes = await user.api('GET', '/api/mines/foreman');
  assert.equal(foremanRes.body.pending, null);

  // Secrecy in Barn view & Bugdex until hatched
  const barnView = await user.api('GET', '/api/barn?seen=1');
  assert.equal(barnView.status, 200);
  const pen = barnView.body.pen;
  assert.equal(pen.stage, 'egg');
  assert.equal(pen.fossil, 'stone');
  assert.equal(pen.species, undefined, 'Barn view hides extinct species until hatch');
  assert.equal(pen.shiny, undefined);
  assert.equal(EXTINCT_IDS.some((id) => barnView.body.dex?.includes(id)), false, 'not in Bugdex before hatch');

  // Fast-forward to hatch and confirm species + Bugdex
  clock.now += (pen.fossil === 'amber' ? AMBER_INCUBATE_MS : STONE_INCUBATE_MS) + 1000;
  const hatched = await user.api('GET', '/api/barn?seen=1');
  assert.equal(hatched.body.pen.stage, 'creature');
  assert.equal(isExtinct(hatched.body.pen.species), true);
  assert.ok(hatched.body.dex.includes(hatched.body.pen.species));
});

test('carry-out peril: empty fossil escape does NOT return a Heeshee-stolen bug, and blackout loses the fossil', (t) => {
  const { mines, barn, foreman, player } = setupUnit(t, { forceFossil: true, fossilInt: () => 0 });
  barn.doc.pens.a = { stage: 'creature', species: 'lamprima', name: 'Pincey', eggAt: 10, bornAt: 10, xp: 0, heesheeHeld: true, heesheeHeldAt: 100 };
  barn.save();
  const s = mines.start(player('a'), { rulesVersion: 2, shaft: '13', alone: true });
  mines.takeFossil(player('a'), s.shiftId, { rulesVersion: 2 });
  const esc = mines.quit(player('a'), s.shiftId, { rulesVersion: 2 });
  assert.equal(esc.result.outcome, 'fossil');
  assert.equal(esc.result.bugReturned, undefined);
  assert.ok(barn.heesheeHoldOf('a'), 'Heeshee hold stays until a paid acid shift');

  // Blackout while carrying loses fossil and sets fossilLost on completionView
  const s2 = mines.start(player('b'), { rulesVersion: 2, shaft: '13' });
  const kind2 = s2.fossil.kind;
  mines.takeFossil(player('b'), s2.shiftId, { rulesVersion: 2 });
  mines.doc.active.b.hp = 0;
  const black = mines.quit(player('b'), s2.shiftId, { rulesVersion: 2 });
  assert.equal(black.fossilLost, kind2);
  assert.ok(foreman.pending('b'));
  assert.equal(barn.bugs('b').length, 0);
});

test('PvP applyRaid steals a carried fossil even when the loser has 0 acid', (t) => {
  const { mines, player } = setupUnit(t, { forceFossil: true, fossilInt: () => 0 });
  const loserShift = mines.start(player('a'), { rulesVersion: 2, shaft: '13' });
  const winnerShift = mines.start(player('b'), { rulesVersion: 2, shaft: '13' });
  // Ensure winner does NOT already carry a fossil
  delete mines.doc.active.b.fossil;
  mines.takeFossil(player('a'), loserShift.shiftId, { rulesVersion: 2 });
  const kind = loserShift.fossil.kind;

  const out = mines.applyRaid({
    id: 'raid1', kind: 'ambush', at: mines.now(),
    winner: 'b', winnerName: 'Bob', loser: 'a', loserName: 'Alice',
    winnerShift: winnerShift.shiftId, loserShift: loserShift.shiftId,
    cash: 25, tobaccoNames: [],
  });
  assert.equal(out.acid, 0);
  assert.equal(out.fossilLost, kind);
  assert.equal(out.fossilStolen, kind);
  assert.equal(mines.doc.completed.a.result.fossilLost, kind);
  assert.equal(mines.doc.active.b.fossil.carried, true);
  assert.equal(mines.doc.active.b.fossil.kind, kind);
});

test('full-stall fossils overflow to GFR Farms cold storage, hide species, pause incubation, and preserve idOf on thaw', (t) => {
  const { barn, clock } = setupUnit(t, { incubateMs: DEFAULT_INCUBATE_MS });
  const put = (s, n) => barn.adopt('a', { wildId: `w${n}`, battleId: `b${n}`, species: s, level: 2 });
  put('lamprima', 1);
  const benchBug = put('chrysochroa', 2);
  put('pyrops', 3); // all 3 default stalls now full
  clock.now += 10;

  const landed = barn.layFossil('a', { species: 'arthropleura', kind: 'stone' });
  assert.equal(landed.where, 'farm');
  assert.equal(barn.farmBugs('a').length, 1);

  const vFull = barn.view('a');
  const farmed = vFull.stable.farm.find((b) => b.id === landed.id);
  assert.equal(farmed.stage, 'egg');
  assert.equal(farmed.fossil, 'stone');
  assert.equal(farmed.species, undefined, 'farmed fossil hides species');

  // Freeze for 2 days at GFR Farms, then thaw by swapping with benchBug
  clock.now += 2 * DAY;
  const swapped = barn.fromFarm('a', landed.id, idOf(benchBug));
  const thawed = swapped.stable.bugs.find((b) => b.id === landed.id);
  assert.ok(thawed, 'fossil keeps its primary id after thaw');
  assert.equal(thawed.stage, 'egg');
  assert.equal(thawed.fossil, 'stone');
  const rawThawed = barn.penOf('a', landed.id);
  assert.equal(rawThawed.hatchAt - rawThawed.eggAt, STONE_INCUBATE_MS + 2 * DAY);
  assert.equal(rawThawed.hatchFloorAt - rawThawed.eggAt, DEFAULT_INCUBATE_MS + 2 * DAY);
});

test('incubation clocks (5d Amber, 6d Stone) and active speedups (-2h lamp, -4h Shaft 13 acid) clamp at the 3d floor', (t) => {
  const { barn, mines, clock, player } = setupUnit(t, { incubateMs: DEFAULT_INCUBATE_MS });
  const amber = barn.layFossil('a', { species: 'titanomyrma', kind: 'amber' });
  clock.now += 10;
  const stone = barn.layFossil('a', { species: 'pulmonoscorpius', kind: 'stone' });
  const rawAmber = barn.penOf('a', amber.id), rawStone = barn.penOf('a', stone.id);
  assert.equal(rawAmber.hatchAt - rawAmber.eggAt, AMBER_INCUBATE_MS);
  assert.equal(rawStone.hatchAt - rawStone.eggAt, STONE_INCUBATE_MS);

  // Heat lamp shaves 2h (with 20m cooldown)
  barn.care('a', 'play', amber.id);
  assert.equal(barn.penOf('a', amber.id).hatchAt - rawAmber.eggAt, AMBER_INCUBATE_MS - FOSSIL_WARM_SHAVE_MS);
  assert.throws(() => barn.care('a', 'play', amber.id), (e) => e.status === 429);

  // Paid Shaft 13 settlement shaves 4h from existing active fossils without double-shaving a newly carried fossil
  mines.forceFossil = true;
  mines.fossilInt = () => 0;
  const sh = mines.start(player('a'), { rulesVersion: 2, shaft: '13' });
  // Advance past cooldown and give shift collected > 0 acid and carried fossil
  clock.now += 30 * 60e3;
  mines.takeFossil(player('a'), sh.shiftId, { rulesVersion: 2 });
  mines.doc.active.a.collected = 50000;
  mines.doc.active.a.worth = 150000;
  const beforeStoneHatch = barn.penOf('a', stone.id).hatchAt;
  const settled = mines.quit(player('a'), sh.shiftId, { rulesVersion: 2 });
  assert.equal(settled.result.fossilsSteeped, 2, 'steeped the 2 existing fossils');
  assert.ok(settled.result.fossil, 'deposited the newly carried fossil');
  const newId = settled.result.fossil.id;
  assert.equal(barn.penOf('a', stone.id).hatchAt, beforeStoneHatch - FOSSIL_ACID_SHAVE_MS);
  const newRaw = barn.penOf('a', newId);
  assert.equal(newRaw.hatchAt - newRaw.eggAt, newRaw.fossil === 'amber' ? AMBER_INCUBATE_MS : STONE_INCUBATE_MS, 'newly carried fossil starts un-steeped');

  // Hammering heat lamp stops cleanly at the 3-day floor
  for (let i = 0; i < 40; i++) {
    clock.now += 25 * 60e3;
    barn.care('a', 'play', stone.id);
  }
  const view = barn.petView('a', stone.id);
  assert.equal(barn.penOf('a', stone.id).hatchAt, barn.penOf('a', stone.id).hatchFloorAt);
  assert.equal(view.pen.atFloor, true);
  assert.equal(view.pen.stage, 'egg');
});

test('sealing Shaft 13 closes the elevator and keeps retired permits off the shelves', async (t) => {
  const { service, login } = await setupHttp(t, { shaft13Open: false, forceFossil: true });
  const user = await login('sealedminer');
  service.store.players[user.id].bankroll = 10000;
  service.store.savePlayers();

  const office = await user.api('GET', '/api/mines/office');
  assert.equal(office.status, 200);
  const s7 = office.body.shafts.find((s) => s.id === '7');
  const s13 = office.body.shafts.find((s) => s.id === '13');
  assert.equal(s7.open, true);
  assert.deepEqual({ open: s13.open, sealed: s13.sealed, status: s13.status }, { open: false, sealed: true, status: 'CLOSED FOR "SAFETY"' });

  const shop = await user.api('GET', '/api/shop');
  assert.equal(shop.status, 200);
  const permit = shop.body.items.find((x) => x.id === 'mine-permit13');
  assert.equal(permit, undefined);

  const buy = await user.api('POST', '/api/shop/buy', { id: 'mine-permit13', confirm: true });
  assert.equal(buy.status, 409);
  assert.match(buy.body.error, /stopped stocking/i);
  assert.equal(service.store.players[user.id].bankroll, 10000);

  // Even with the permit item manually in inventory, Shaft 13 stays closed until opened
  service.shop.doc.inv[user.id] = { own: { 'mine-permit13': 1 } };
  service.shop.save();
  const officeWithPermit = await user.api('GET', '/api/mines/office');
  assert.equal(officeWithPermit.body.shafts.find((s) => s.id === '13').open, false);
  assert.equal(officeWithPermit.body.shafts.find((s) => s.id === '13').sealed, true);

  const start13 = await user.api('POST', '/api/mines/start', { rulesVersion: 2, shaft: '13' });
  assert.equal(start13.status, 403);
  assert.match(start13.body.error, /for safety/i);
});

test('extinct drawBug motes, drawFossil clamp lamp, and extinct bout intros work deterministically', (t) => {
  const old = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = class {
    constructor(w, h) { this.width = w; this.height = h; }
    getContext() { return { set fillStyle(_) {}, fillRect() {}, drawImage() {} }; }
  };
  t.after(() => { if (old === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = old; });

  const makeCtx = () => {
    const fills = new Map();
    let style = '';
    const grad = () => ({ addColorStop() {} });
    return {
      fills, imageSmoothingEnabled: true, strokeStyle: '', lineWidth: 1,
      get fillStyle() { return style; },
      set fillStyle(v) { style = String(v); },
      fillRect() { fills.set(style, (fills.get(style) || 0) + 1); },
      createRadialGradient: grad, createLinearGradient: grad,
      drawImage() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
      ellipse() {}, arc() {}, fill() { fills.set(style, (fills.get(style) || 0) + 1); }, stroke() {}, save() {}, restore() {},
      translate() {}, scale() {}, rotate() {},
    };
  };

  for (const [id, outer, core] of [['arthropleura', '#e05a3a', '#ffb07a'], ['titanomyrma', '#ffb830', '#fff2a6'], ['anomalocaris', '#38b6d6', '#baf6ff']]) {
    const sCtx = makeCtx(), aCtx = makeCtx();
    drawBug(sCtx, BY_ID[id], { w: 128, h: 128, fill: 1, still: true, level: 10 });
    drawBug(aCtx, BY_ID[id], { w: 128, h: 128, fill: 1, still: false, t: 300, level: 10 });
    assert.ok((sCtx.fills.get(outer) || 0) >= 8 && (sCtx.fills.get(core) || 0) >= 4, `${id} still motes`);
    assert.ok((aCtx.fills.get(outer) || 0) >= 6 && (aCtx.fills.get(core) || 0) >= 3, `${id} animated motes`);
  }
  const plainCtx = makeCtx();
  drawBug(plainCtx, BY_ID.lamprima, { w: 128, h: 128, fill: 1, still: true, level: 10 });
  assert.equal((plainCtx.fills.get('#ffb830') || 0) + (plainCtx.fills.get('#e05a3a') || 0) + (plainCtx.fills.get('#38b6d6') || 0), 0);

  for (const kind of ['amber', 'stone']) {
    for (const p of [0, 0.5, 0.85]) {
      for (const still of [true, false]) {
        const ctx = makeCtx();
        drawFossil(ctx, { kind, w: 240, h: 220, t: 1250, p, still, poke: 0.2 });
        assert.ok((ctx.fills.get('#fff2b2') || 0) >= 1, `${kind} clamp lamp bulb renders`);
      }
    }
  }

  const lines = new Set();
  for (let i = 0; i < 40; i++) {
    const b = { id: `extinct-intro-${i}`, you: { species: 'arthropleura', name: 'Millie' }, them: { species: 'lamprima', name: 'Lamps' } };
    const line = introLine(b);
    assert.equal(line, introLine({ ...b }));
    lines.add(line);
  }
  assert.ok([...lines].some((l) => /300 million|Payroll|Carboniferous/i.test(l)), 'includes extinct-specific ring intros');
});
