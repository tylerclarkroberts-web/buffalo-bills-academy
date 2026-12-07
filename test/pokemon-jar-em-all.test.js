import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Shop } from '../server/shop.js';
import { Briefcase } from '../server/briefcase.js';
import { Barn, idOf } from '../server/barn.js';
import { Mines, VELVET_FIND_RATE, rollCaveAmbushes } from '../server/mines.js';
import { Pvp, WILD, STICK_JAR_CHANCE } from '../server/pvp.js';
import { Circuit } from '../server/circuit.js';
import { ITEM } from '../server/catalog/index.js';
import { BUG_ITEMS } from '../server/catalog/bug.js';
import { SHAFTS } from '../server/catalog/mine.js';
import { JAR_IDS, JAR_TIERS, isShopVacBoosted, jarChanceFor, missShakes } from '../server/engine/jars.js';
import { PIX_NAMES } from '../client/src/store/pixart.js';
import { xpFor } from '../server/engine/creatures.js';
import { makeMaze, rng } from '../server/engine/maze.js';
import { daySeed } from '../server/engine/daily-maze.js';
import { wildAt } from '../server/engine/wild-roam.js';

function makeEnv(t, { pvpInt = null, randInt = null, vein = null, shiftInt = null } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-jar-em-all-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: 1_800_000_000_000 };
  const now = () => clock.now;
  const store = new Store(dir);
  const accounts = new Accounts({ store, now });
  const barn = new Barn({ store, accounts, now, incubateMs: 1 });
  const shop = new Shop({ store, accounts, barn, now });
  const briefcase = new Briefcase({ shop });
  const mines = new Mines({
    store,
    accounts,
    now,
    ...(vein ? { vein } : {}),
    shiftInt: shiftInt || (() => 0),
    owned: (id) => shop.inv(id).own,
    payItem: (id, itemId, opts) => shop.payItem(id, itemId, opts),
  });
  mines.barn = barn;
  mines.shop = shop;
  barn.mines = mines;

  const pvp = new Pvp({ store, accounts, barn, mines, fights: barn.fights, now, randInt: pvpInt || (() => 0) });
  pvp.shop = shop;
  mines.busy = (id) => pvp.inBattle.has(id);

  const circuit = new Circuit({ store, barn, accounts, fights: barn.fights, now, randInt: randInt || (() => 0) });
  circuit.shop = shop;

  const pid = 'p1';
  const player = { id: pid, name: 'JarTester', bankroll: 5000 };
  store.players[pid] = player;
  const hatch = (level = 10, species = 'lamprima') => {
    if (barn.has(pid)) barn.adopt(pid, { wildId: `w-${Math.random()}`, battleId: `b-${Math.random()}`, species, level });
    else { barn.layEgg(pid); clock.now += 10; barn.view(pid); }
    const pen = barn.bugs(pid).at(-1);
    pen.species = species;
    pen.xp = xpFor(level);
    barn.save();
    return pen;
  };
  return { clock, store, accounts, shop, briefcase, barn, mines, pvp, circuit, pid, player, hatch };
}

test('jar tiers define exact pricing, store pixart icons, catch odds and shake range', () => {
  assert.deepEqual(JAR_IDS, ['jar-mayo', 'jar', 'jar-shopvac', 'jar-velvet']);
  assert.ok(Array.isArray(BUG_ITEMS));
  assert.equal(ITEM['jar-mayo'].price, 40);
  assert.equal(ITEM.jar.price, 150);
  assert.equal(ITEM['jar-shopvac'].price, 450);
  assert.equal(ITEM['jar-velvet'].price, 0);
  assert.equal(ITEM['jar-velvet'].award, true);
  assert.equal(JAR_TIERS['jar-velvet'].master, true);

  for (const pix of ['jar_mayo', 'jar_tupper', 'jar_vac', 'jar_crown']) {
    assert.ok(PIX_NAMES.includes(pix), `expected pixart sprite ${pix}`);
  }

  // A flat 0.60 a throw for ordinary wild bugs (the Stick Insect has its own 0.30); other bases below just exercise the multipliers
  const common = jarChanceFor('jar-mayo', { species: 'lamprima', baseChance: 0.6, shaft: '7' });
  assert.ok(Math.abs(common.chance - 0.39) < 1e-9);
  assert.equal(jarChanceFor('jar', { species: 'lamprima', baseChance: 0.6, shaft: '7' }).chance, 0.6);

  // Shop-Vac on slow non-flier vs Flier / SPD 5+ / Rare / deep shaft / dryococelus
  assert.equal(isShopVacBoosted({ species: 'ceroplophana', shaft: '7' }), false);
  const stdVac = jarChanceFor('jar-shopvac', { species: 'ceroplophana', baseChance: 0.48, shaft: '7' });
  assert.equal(stdVac.boosted, false);
  assert.ok(Math.abs(stdVac.chance - 0.648) < 1e-9);

  assert.equal(isShopVacBoosted({ species: 'phrictus', shaft: '7' }), true);
  const flierVac = jarChanceFor('jar-shopvac', { species: 'phrictus', baseChance: 0.6, shaft: '7' });
  assert.equal(flierVac.boosted, true);
  assert.equal(flierVac.chance, 0.95); // capped at 0.95

  const rareVac = jarChanceFor('jar-shopvac', { species: 'phloeodes', baseChance: 0.33, shaft: '7' });
  assert.equal(rareVac.boosted, true);
  assert.ok(Math.abs(rareVac.chance - 0.726) < 1e-9);

  const deepVac = jarChanceFor('jar-shopvac', { species: 'ceroplophana', baseChance: 0.48, shaft: '8' });
  assert.equal(deepVac.boosted, true);
  assert.equal(deepVac.chance, 0.95);

  const stickVac = jarChanceFor('jar-shopvac', { species: 'dryococelus', baseChance: STICK_JAR_CHANCE, shaft: '12' });
  assert.equal(stickVac.boosted, false); // the boss gets the plain 1.35× on its own 30%, never the surge
  assert.ok(Math.abs(stickVac.chance - 0.405) < 1e-9);

  const velvet = jarChanceFor('jar-velvet', { species: 'dryococelus', baseChance: 0.01, shaft: '7' });
  assert.deepEqual(velvet, { chance: 1, boosted: true, master: true });

  for (const s of [0, 0.25, 0.5, 0.99]) {
    const shakes = missShakes(0.6, s);
    assert.ok(Number.isInteger(shakes) && shakes >= 1 && shakes <= 3);
  }
});

test('shop accounts multiple jar tiers, blocks direct velvet purchases, and refunds the thrown tier on settleJar', (t) => {
  const { shop, briefcase, player, pid, hatch } = makeEnv(t);
  hatch(5);
  assert.throws(() => shop.buy(player, 'jar-velvet'), /earned/i);

  shop.buy(player, 'jar-mayo');
  shop.buy(player, 'jar-shopvac');
  shop.grantItem(pid, 'jar-velvet', 1);
  assert.equal(shop.jars(pid), 3);
  assert.deepEqual(shop.jarsByKind(pid), {
    'jar-mayo': 1,
    jar: 0,
    'jar-shopvac': 1,
    'jar-velvet': 1,
  });
  const bag = briefcase.view(player);
  assert.equal(bag.total, 3);
  assert.equal(bag.items.find((it) => it.id === 'jar-mayo')?.count, 1);
  assert.equal(bag.items.find((it) => it.id === 'jar-shopvac')?.count, 1);
  assert.equal(bag.items.find((it) => it.id === 'jar-velvet')?.count, 1);

  // Priority when Good Tupperware is absent: JAR_IDS order picks 'jar-mayo' first, then 'jar-shopvac'
  assert.equal(shop.pickDefaultJar(pid), 'jar-mayo');
  assert.equal(shop.takeJar(pid, null, 'jar-mayo'), 'jar-mayo');
  assert.equal(shop.pickDefaultJar(pid), 'jar-shopvac');

  // Crash/aborted pending throw refunds exact jarKind
  const taken = shop.takeJar(pid, { wildId: 'w1', battleId: 'b1' }, 'jar-shopvac');
  assert.equal(taken, 'jar-shopvac');
  assert.equal(shop.doc.inv[pid].pendingJar.item, 'jar-shopvac');
  assert.equal(shop.doc.inv[pid].own['jar-shopvac'] || 0, 0);

  // Reading jarsByKind automatically runs settleJar and refunds the un-caught tier
  assert.equal(shop.jarsByKind(pid)['jar-shopvac'], 1);
  assert.equal(shop.doc.inv[pid].pendingJar, undefined);
  assert.equal(shop.pickDefaultJar(pid), 'jar-shopvac');
});

test('pvp.jar throws explicit tier, velvet catches 100%, failed throw nicks shift.hp via jarSmack, and preserves pen.health', (t) => {
  const forceRoll = 999; // miss for non-master jars (999/1000 = 0.999)
  const f = makeEnv(t, { pvpInt: () => forceRoll });
  f.hatch(10);
  f.shop.buy(f.player, 'jar-mayo');
  f.shop.buy(f.player, 'jar-mayo');
  f.shop.grantItem(f.pid, 'jar-velvet', 1);

  let shift = null, wilds = [];
  for (let i = 0; i < 48; i++) {
    f.clock.now += 15 * 60_000;
    shift = f.mines.start(f.player, { rulesVersion: 2, shaft: '7' });
    wilds = f.pvp.wildsFor(f.mines.doc.active[f.pid], f.pid);
    if (wilds.length > 0) break;
    f.mines.commit(f.pid, null);
  }
  assert.ok(wilds.length > 0, 'expected wild window with at least one wild bug');
  const w = wilds[0];
  const atPos = wildAt(w, f.clock.now);
  f.pvp.tick(f.player, { rulesVersion: 2, restart: true, shiftId: shift.shiftId, x: atPos.x, y: atPos.y });
  Object.assign(f.pvp.presence.get(f.pid), atPos);
  const met = f.pvp.meetWild(f.player, { shiftId: shift.shiftId, wildId: w.id, at: f.clock.now });
  const battle = f.pvp.battles.get(met.battle.id);
  battle.fight.S.hp[1] = 0;
  f.pvp.fights.finish(battle.fight, 0);

  const penBefore = f.barn.view(f.pid).pen.health;
  const hpBefore = f.mines.doc.active[f.pid].hp ?? 100;

  // Miss with Mayo Jar -> deducts jar-mayo, pops lid, free swing nicks shift.hp, pen.health untouched
  const missed = f.pvp.jar(f.player, { battleId: met.battle.id, jar: 'jar-mayo' });
  assert.equal(missed.held, false);
  assert.ok(missed.shakes >= 1 && missed.shakes <= 3);
  assert.equal(missed.freeSwing?.dmg, 5);
  assert.equal(f.mines.doc.active[f.pid].hp, Math.max(5, hpBefore - 5));
  assert.equal(f.barn.view(f.pid).pen.health, penBefore);
  assert.deepEqual(Object.keys(missed.battle.jar).sort(), ['chance', 'farm', 'have', 'keeps', 'left', 'room']);
  assert.ok(Array.isArray(missed.battle.jarOptions));

  // Second throw with Crown Royal Velvet Bag -> 100% guaranteed catch even when pvpInt = 999
  const caught = f.pvp.jar(f.player, { battleId: met.battle.id, jar: 'jar-velvet' });
  assert.equal(caught.held, true);
  assert.equal(caught.shakes, 1);
  assert.equal(caught.jar, 'jar-velvet');
  assert.equal(caught.battle.over.caughtJar, 'jar-velvet');
  assert.ok(caught.battle.over.caughtId);
  assert.equal(caught.freeSwing, undefined);
  assert.equal(f.shop.jarsByKind(f.pid)['jar-velvet'], 0);
});

test('Barn.rename and POST /api/barn/name validate names, enforce uniqueness, and block fixed names', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-rename-api-'));
  const clock = { now: 1_800_000_000_000 };
  const running = createApp({ dataDir: dir, now: () => clock.now, devLogin: true, env: { BARN_INCUBATE_MS: '1' } });
  const server = await new Promise((resolve) => {
    const s = running.app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    running.shutdown();
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const dev = await fetch(`${base}/auth/dev`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Renamer', email: 'renamer@example.test' }),
  });
  assert.equal(dev.status, 200);
  const devBody = await dev.json();
  const pid = devBody.id;
  const cookie = dev.headers.get('set-cookie').split(';')[0];
  const api = async (method, url, body) => {
    const res = await fetch(`${base}${url}`, {
      method,
      headers: { 'content-type': 'application/json', cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };

  const barn = running.service.barn;
  barn.layEgg(pid);
  clock.now += 10;
  barn.view(pid);
  const first = barn.bugs(pid)[0];
  barn.adopt(pid, { wildId: 'w-second', battleId: 'b-second', species: 'steeze', level: 5 });
  const second = barn.bugs(pid)[1];
  barn.adopt(pid, { wildId: 'w-third', battleId: 'b-third', species: 'lamprima', level: 4 });
  const third = barn.bugs(pid)[2];
  // 4th bug exceeds STALLS (3) and goes to GFR Farms automatically
  barn.adopt(pid, { wildId: 'w-fourth', battleId: 'b-fourth', species: 'bocydium', level: 4 });
  const fourth = barn.farmBugs(pid)[0];
  assert.ok(fourth);

  const ok = await api('POST', '/api/barn/name', { bug: idOf(first), name: 'Lord Mayo' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.name, 'Lord Mayo');

  // Re-using own name succeeds; same name on stalled bug clashes (409)
  const selfKeep = await api('POST', '/api/barn/name', { bug: idOf(first), name: 'Lord Mayo' });
  assert.equal(selfKeep.status, 200);
  const clash = await api('POST', '/api/barn/name', { bug: idOf(third), name: 'Lord Mayo' });
  assert.equal(clash.status, 409);

  // Renaming the first bug frees its old name for the GFR Farms bug
  const renameFirst = await api('POST', '/api/barn/name', { bug: idOf(first), name: 'Sir Tupper' });
  assert.equal(renameFirst.status, 200);
  const reuseOld = await api('POST', '/api/barn/name', { bug: idOf(fourth), name: 'Lord Mayo' });
  assert.equal(reuseOld.status, 200);
  assert.equal(reuseOld.body.name, 'Lord Mayo');

  // Fixed-name bug (Steeze) cannot be renamed
  const fixedErr = await api('POST', '/api/barn/name', { bug: idOf(second), name: 'Not Steeze' });
  assert.equal(fixedErr.status, 409);
});

test('Circuit awards Crown Royal Velvet Bag on Ribbon 8 and Grand Champion first clears and supports jar tiers', (t) => {
  const forceRoll = 999; // force non-master misses
  const f = makeEnv(t, { randInt: () => forceRoll });
  const pen = f.hatch(18);
  f.shop.grantItem(f.pid, 'jar-mayo', 1);
  f.shop.grantItem(f.pid, 'jar-velvet', 1);

  const me = f.circuit.me(f.pid);
  for (const id of ['foff', 'salad', 'landon', 'notacop', 'pugh', 'follower', 'ambassador', 'barry', 'nephew5', 'marjorie', 'hollis', 'gunt', 'korn']) {
    me.done[id] = 1;
  }
  const fake = (id, winner, hp, foeName = 'RivalBug', foeSpecies = 'cicadella') => ({
    id,
    line: 0.5,
    fighters: [
      { name: pen.name, owner: 'JarTester', species: pen.species, level: 18 },
      { name: foeName, owner: 'Rival', species: foeSpecies, level: 16 },
    ],
    S: { hp, maxHp: [100, 100] },
    over: { winner },
  });

  // Ribbon 8 (Off Track Jack) grants Velvet Bag on first clear
  const jack = f.circuit.stopOf('jack');
  me.run = { stop: 'jack', foe: 2, foeHp: null, out: [], hp: {}, won: [], live: null };
  const fJack = fake('r-jack', 0, [50, 0]);
  f.circuit.settle(f.pid, jack, { id: idOf(pen), bornAt: pen.bornAt }, jack.bugs[2], fJack);
  assert.ok(fJack.extra.spoils.some((s) => /Crown Royal Velvet Bag/.test(s)));
  assert.equal(f.shop.jarsByKind(f.pid)['jar-velvet'], 2);

  // Grand Champion: spoils[0] stays rosette, Velvet Bag awarded once on first clear (not on rematch)
  const champ = f.circuit.stopOf('champion');
  const c1 = fake('r-champ-1', 0, [50, 0]);
  f.circuit.settle(f.pid, champ, { id: idOf(pen), bornAt: pen.bornAt }, f.circuit.champion().bug, c1);
  assert.equal(c1.extra.spoils[0], 'The Grand Champion rosette');
  assert.ok(c1.extra.spoils.some((s) => /Crown Royal Velvet Bag/.test(s)));
  assert.equal(f.shop.jarsByKind(f.pid)['jar-velvet'], 3);

  const c2 = fake('r-champ-2', 0, [50, 0]);
  f.circuit.settle(f.pid, champ, { id: idOf(pen), bornAt: pen.bornAt }, f.circuit.champion().bug, c2);
  assert.equal(f.shop.jarsByKind(f.pid)['jar-velvet'], 3);

  // Circuit wild fight: knock out real fight, miss with jar-mayo, catch 100% with jar-velvet
  delete me.done.wild1;
  const wf = f.circuit.fight(f.pid, 'JarTester', { stop: 'wild1' });
  const realFight = f.barn.fights.get(wf.live);
  realFight.S.hp[1] = 0;
  f.barn.fights.finish(realFight, 0);

  const jarMiss = f.circuit.jar(f.pid, { fight: realFight.id, jar: 'jar-mayo' });
  assert.equal(jarMiss.held, false);
  assert.ok(jarMiss.shakes >= 1 && jarMiss.shakes <= 3);
  assert.ok(jarMiss.freeSwing);

  const jarMaster = f.circuit.jar(f.pid, { fight: realFight.id, jar: 'jar-velvet' });
  assert.equal(jarMaster.held, true);
  assert.equal(jarMaster.shakes, 1);
  assert.equal(jarMaster.jar, 'jar-velvet');
  assert.equal(realFight.extra.over.caughtJar, 'jar-velvet');
});

test('Mines cave-in ambushes hide from public/wild views, respect 15s elevator grace, and Velvet Bag can drop from probe without touching pool payouts', (t) => {
  const f = makeEnv(t);
  const maze = makeMaze({ size: 19, seed: 42 });
  assert.ok(VELVET_FIND_RATE['7'] > 0 && VELVET_FIND_RATE.earl > VELVET_FIND_RATE['7']);

  // Grant deep Earl permit so all shafts work cleanly
  const earlPermit = SHAFTS.find((s) => s.id === 'earl').permit;
  f.shop.grantItem(f.pid, earlPermit, 1);

  let rawShift = null;
  for (let i = 0; i < 30; i++) {
    f.clock.now += 86_400_000;
    f.mines.start(f.player, { rulesVersion: 2, shaft: 'earl' });
    const candShift = f.mines.doc.active[f.pid];
    if (candShift.caveAmbushes?.length > 0) {
      rawShift = candShift;
      break;
    }
    f.mines.commit(f.pid, null);
  }
  assert.ok(rawShift && rawShift.caveAmbushes.length > 0, 'expected at least one shift with hidden caveAmbush locations');
  const spot = rawShift.caveAmbushes[0];

  const pub = f.mines.publicShift(rawShift);
  assert.equal(pub.caveAmbushes, undefined);
  const visibleWilds = f.pvp.wildsFor(rawShift, f.pid);
  assert.ok(visibleWilds.every((w) => !String(w.id).startsWith('ambush:')));

  // Grace period (< 15s) prevents springing
  assert.equal(f.mines.checkCaveAmbush(f.pid, rawShift.id, spot.x, spot.y, rawShift.startedAt + 5000), null);

  // Past grace (>= 15s), stepping on spot springs the ambush once via pvp.tick and pvp.meetWild accepts it
  f.hatch(10);
  f.clock.now = rawShift.startedAt + 16_000;
  f.pvp.tick(f.player, { rulesVersion: 2, restart: true, shiftId: rawShift.id, x: spot.x, y: spot.y });
  const pr = f.pvp.presence.get(f.pid);
  Object.assign(pr, { x: spot.x, y: spot.y });
  const tick = f.pvp.tick(f.player, { rulesVersion: 2, restart: true, shiftId: rawShift.id, x: spot.x, y: spot.y });
  assert.ok(tick.ambushBug && String(tick.ambushBug.id).startsWith('ambush:'));
  assert.equal(f.mines.checkCaveAmbush(f.pid, rawShift.id, spot.x, spot.y, f.clock.now), null);

  const met = f.pvp.meetWild(f.player, { shiftId: rawShift.id, wildId: tick.ambushBug.id, at: f.clock.now });
  assert.equal(met.battle.them.species, tick.ambushBug.species);

  // Verify Mines.probe deterministic Velvet Bag find does NOT alter pool quantities
  let velvetShiftId = null;
  for (let i = 0; i < 1000; i++) {
    const testId = `velvet-seed-${i}`;
    if (rng(daySeed(`velvet:${testId}:p0`))() < VELVET_FIND_RATE.earl) {
      velvetShiftId = testId;
      break;
    }
  }
  assert.ok(velvetShiftId, 'expected deterministic seed triggering VELVET_FIND_RATE.earl');

  const cloneWithoutShop = structuredClone(rawShift);
  cloneWithoutShop.id = velvetShiftId;
  cloneWithoutShop.velvetFound = null;
  cloneWithoutShop.index = 0;
  cloneWithoutShop.pools[0] = { ...cloneWithoutShop.pools[0], id: 'p0', quantity: null, remaining: null, cave: false };
  rawShift.id = velvetShiftId;
  rawShift.velvetFound = null;
  rawShift.index = 0;
  rawShift.pools[0] = { ...rawShift.pools[0], id: 'p0', quantity: null, remaining: null, cave: false };
  f.mines.commit(f.pid, rawShift);

  const savedShop = f.mines.shop;
  f.mines.shop = savedShop;
  const withVelvet = f.mines.probe(f.player, velvetShiftId, { rulesVersion: 2, poolId: 'p0' });
  assert.equal(withVelvet.velvetFound, 'p0');
  assert.equal(f.shop.jarsByKind(f.pid)['jar-velvet'], 1);

  f.mines.shop = null;
  f.mines.commit(f.pid, cloneWithoutShop);
  const withoutVelvet = f.mines.probe(f.player, velvetShiftId, { rulesVersion: 2, poolId: 'p0' });
  assert.equal(withoutVelvet.velvetFound, undefined);
  assert.equal(withVelvet.pools[0].quantity, withoutVelvet.pools[0].quantity);
});
