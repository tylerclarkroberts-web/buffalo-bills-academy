import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, BATTLE_XP, WIN_BONUS_XP, FARM_NAME, jarCatchLine, idOf } from '../server/barn.js';
import { Shop } from '../server/shop.js';
import { Mines } from '../server/mines.js';
import { Pvp } from '../server/pvp.js';
import { Circuit } from '../server/circuit.js';
import { xpFor } from '../server/engine/creatures.js';
import { fightXp } from '../server/engine/bug-combat.js';
import { wildAt } from '../server/engine/wild-roam.js';
import { newWorld, World } from '../server/valley/world.js';
import { requirement } from '../server/valley/research.js';
import { fieldJars } from './support/field-jars.js';

const V = { rulesVersion: 2 };

function mineFixture(t, { jarRoll = 0 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-replace-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2026-11-16T19:00:00Z') }, now = () => clock.now;
  const f = { clock, jarRoll };
  f.store = new Store(dir);
  f.accounts = new Accounts({ store: f.store, now });
  f.barn = new Barn({ store: f.store, accounts: f.accounts, now, incubateMs: 1000, eggInt: (n) => (n === 100000 ? 99999 : 0) });
  f.shop = new Shop({ store: f.store, accounts: f.accounts, barn: f.barn, now });
  f.mines = new Mines({ store: f.store, accounts: f.accounts, barn: f.barn, now, randInt: (n) => (n === 100000 ? 50000 : 0), scareInt: (n) => n - 1, poolInt: () => 40000, wormInt: (n) => n - 1 });
  f.mines.owned = (id) => f.shop.doc.inv[id]?.own;
  f.barn.mines = f.mines;
  f.pvp = new Pvp({ store: f.store, accounts: f.accounts, mines: f.mines, shop: f.shop, barn: f.barn, avatars: null, now, randInt: (n) => (n === 1000 ? f.jarRoll : 0) });
  f.circuit = new Circuit({ store: f.store, barn: f.barn, accounts: f.accounts, now, randInt: () => 0 });
  f.circuit.shop = f.shop;
  f.miner = (id) => {
    const player = f.store.players[id] = { id, name: id.toUpperCase(), kind: 'password', login: { username: id }, createdAt: clock.now - 30 * 86400e3 };
    f.accounts.ensure(player);
    player.bankroll = 5000;
    f.store.savePlayers();
    return player;
  };
  f.ann = f.miner('ann');
  f.partner = (level = 10, species = 'bocydium') => {
    f.barn.layEgg('ann');
    clock.now += 2000;
    f.barn.view('ann');
    f.barn.doc.pens.ann.species = species;
    f.barn.doc.pens.ann.xp = xpFor(level);
    f.barn.save();
    return f.barn.doc.pens.ann;
  };
  let seedN = 0;
  f.seed = (species, level = 3, name = null) => {
    seedN++;
    const caught = f.barn.adopt('ann', { wildId: `seed-w-${seedN}`, battleId: `seed-b-${seedN}`, species, level, name });
    return caught;
  };
  f.walkUp = (wildIndex = 0) => {
    const s = f.mines.start(f.ann, V);
    f.pvp.tick(f.ann, { ...V, shiftId: s.shiftId });
    const wild = s.wilds[wildIndex];
    Object.assign(f.pvp.presence.get('ann'), wildAt(wild, clock.now));
    return { s, wild };
  };
  return f;
}

test('battling a wild bug of an already-kept species pays XP, and walking away or missing leaves the kept copy intact', (t) => {
  const f = mineFixture(t, { jarRoll: 999 });
  const partner = f.partner(8);
  const { s, wild } = f.walkUp(0);
  // Seed an existing copy of the exact wild species in a bench stall
  const existing = f.seed(wild.species, 2, 'OldCopy');
  f.shop.buy(f.ann, 'jar');

  const met = f.pvp.meetWild(f.ann, { shiftId: s.shiftId, wildId: wild.id });
  const battle = f.pvp.battles.get(met.battle.id);
  const xpBefore = partner.xp;
  battle.fight.S.hp[1] = 0;
  f.pvp.fights.finish(battle.fight, 0);

  const expectedXp = fightXp({ won: true, base: BATTLE_XP, bonus: WIN_BONUS_XP, odds: met.battle.line, level: 8, foeLevel: battle.wild.level });
  assert.equal(f.barn.doc.pens.ann.xp, xpBefore + expectedXp, 'full battle XP awarded against owned species');

  const view = f.pvp.battleView(battle, 'ann');
  assert.deepEqual(view.jar.replaces, { name: 'OldCopy', level: 2 });
  assert.equal(view.jar.farm, false);

  // Missing a throw leaves the old copy completely untouched
  const miss = f.pvp.jar(f.ann, { battleId: battle.id });
  assert.equal(miss.held, false);
  assert.ok(f.barn.penOf('ann', idOf(existing)), 'old copy remains after missed jar');
  assert.equal(f.barn.strays().length, 0);
});

test('Shaft 7 catch-and-replace swaps out partner, bench stall (with full stalls), or GFR Farms copy cleanly', (t) => {
  // 1. Replace a bench stall copy when all stalls are full -> freed stall accepts new catch (jar.farm === false)
  {
    const f = mineFixture(t, { jarRoll: 0 });
    f.partner(10, 'bocydium');
    const { s, wild } = f.walkUp(0);
    const stallOld = f.seed(wild.species, 2, 'StallOld');
    const other = f.seed('halobates', 3, 'OtherBug');
    assert.equal(f.barn.bugs('ann').length, 3, 'all 3 stalls occupied');
    assert.ok(other);

    f.shop.buy(f.ann, 'jar');
    const met = f.pvp.meetWild(f.ann, { shiftId: s.shiftId, wildId: wild.id });
    const battle = f.pvp.battles.get(met.battle.id);
    battle.fight.S.hp[1] = 0;
    f.pvp.fights.finish(battle.fight, 0);

    const v = f.pvp.battleView(battle, 'ann');
    assert.equal(v.jar.farm, false, 'vacating a stall keeps the new catch in the barn');
    assert.deepEqual(v.jar.replaces, { name: 'StallOld', level: 2 });

    const res = f.pvp.jar(f.ann, { battleId: battle.id });
    assert.equal(res.held, true);
    assert.equal(res.battle.over.replaced, 'StallOld');
    assert.equal(res.battle.over.farm, undefined);
    assert.equal(f.barn.bugs('ann').filter((b) => b.species === wild.species).length, 1);
    assert.equal(f.barn.farmBugs('ann').length, 0);
    assert.equal(f.barn.penOf('ann', idOf(stallOld)), null);
    assert.ok(f.barn.strays().some((st) => st.id === `stray:ann:${stallOld.bornAt}` && st.name === 'StallOld'));
    assert.match(jarCatchLine(res.battle.over.caught, { farm: false, replaced: 'StallOld' }), /takes a stall, and StallOld was let go/);
  }

  // 2. Replace a GFR Farms copy when all stalls are full -> new catch goes to GFR Farms (jar.farm === true)
  {
    const f = mineFixture(t, { jarRoll: 0 });
    f.partner(10, 'bocydium');
    const { s, wild } = f.walkUp(0);
    f.seed('halobates', 3, 'Stall2');
    f.seed('pyrops', 3, 'Stall3');
    const farmOld = f.seed(wild.species, 4, 'FarmOld');
    assert.equal(f.barn.whereIs('ann', farmOld), 'farm');

    f.shop.buy(f.ann, 'jar');
    const met = f.pvp.meetWild(f.ann, { shiftId: s.shiftId, wildId: wild.id });
    const battle = f.pvp.battles.get(met.battle.id);
    battle.fight.S.hp[1] = 0;
    f.pvp.fights.finish(battle.fight, 0);

    const v = f.pvp.battleView(battle, 'ann');
    assert.equal(v.jar.farm, true);
    assert.deepEqual(v.jar.replaces, { name: 'FarmOld', level: 4, farm: true });

    const res = f.pvp.jar(f.ann, { battleId: battle.id });
    assert.equal(res.held, true);
    assert.equal(res.battle.over.replaced, 'FarmOld');
    assert.equal(res.battle.over.farm, true);
    const farmMatching = f.barn.farmBugs('ann').filter((b) => b.species === wild.species);
    assert.equal(farmMatching.length, 1);
    assert.notEqual(idOf(farmMatching[0]), idOf(farmOld));
    assert.ok(f.barn.strays().some((st) => st.id === `stray:ann:${farmOld.bornAt}`));
    assert.match(jarCatchLine(res.battle.over.caught, { farm: true, replaced: 'FarmOld' }), new RegExp(`${FARM_NAME}, and FarmOld was let go`));
  }

  // 3. Replace the active partner when fighting with a stall bug
  {
    const f = mineFixture(t, { jarRoll: 0 });
    const { s, wild } = f.walkUp(0);
    const partnerOld = f.partner(10, wild.species);
    partnerOld.name = 'PartnerOld';
    f.barn.save();
    const fighter = f.seed('halobates', 9, 'Fighter');

    f.shop.buy(f.ann, 'jar');
    const met = f.pvp.meetWild(f.ann, { shiftId: s.shiftId, wildId: wild.id, bug: idOf(fighter) });
    const battle = f.pvp.battles.get(met.battle.id);
    battle.fight.S.hp[1] = 0;
    f.pvp.fights.finish(battle.fight, 0);

    const res = f.pvp.jar(f.ann, { battleId: battle.id });
    assert.equal(res.held, true);
    assert.equal(res.battle.over.replaced, 'PartnerOld');
    assert.equal(f.barn.doc.pens.ann.species, wild.species, 'new catch fills the vacated partner slot');
    assert.notEqual(idOf(f.barn.doc.pens.ann), idOf(partnerOld));
    assert.equal(f.barn.bugs('ann').filter((b) => b.species === wild.species).length, 1);
  }
});

test('blocked replacement (heesheeHeld, taken, sick, open bout) exposes replaceBlocked and refuses 409 before taking a jar', (t) => {
  for (const flag of ['heesheeHeld', 'taken', 'sick', 'openBout']) {
    const f = mineFixture(t, { jarRoll: 0 });
    f.partner(10, 'bocydium');
    const { s, wild } = f.walkUp(0);
    const blockedBug = f.seed(wild.species, 3, 'LockedBug');
    if (flag === 'openBout') f.store.players.ann.barnBouts = { open: { petBornAt: blockedBug.bornAt } };
    else if (flag !== 'heesheeHeld') blockedBug[flag] = true;
    f.barn.save();
    f.shop.buy(f.ann, 'jar');

    const met = f.pvp.meetWild(f.ann, { shiftId: s.shiftId, wildId: wild.id });
    const battle = f.pvp.battles.get(met.battle.id);
    battle.fight.S.hp[1] = 0;
    f.pvp.fights.finish(battle.fight, 0);
    if (flag === 'heesheeHeld') {
      blockedBug.heesheeHeld = true;
      f.barn.save();
    }

    const v = f.pvp.battleView(battle, 'ann');
    assert.ok(v.jar.replaceBlocked, `expected replaceBlocked for ${flag}`);
    assert.equal(v.jar.replaces, undefined);

    assert.throws(() => f.pvp.jar(f.ann, { battleId: battle.id }), (err) => err.status === 409);
    assert.equal(f.shop.jars('ann'), 1, `jar must not be spent when blocked by ${flag}`);
    assert.ok(f.barn.penOf('ann', idOf(blockedBug)), `blocked bug must remain for ${flag}`);
  }
});

test('Bug Circuit wild stop exposes yours + jar.replaces, pays battle XP, and replaces on jar', (t) => {
  const f = mineFixture(t);
  f.partner(10, 'bocydium');
  const me = f.circuit.me('ann');
  for (const id of ['foff', 'salad', 'landon', 'notacop']) me.done[id] = 1;
  const wild1Species = f.circuit.bugsOf('ann', me, f.circuit.stopOf('wild1'))[0].species;
  const oldWild1 = f.seed(wild1Species, 3, 'CircuitOld');
  f.shop.buy(f.ann, 'jar');

  const started = f.circuit.fight('ann', 'ANN', { stop: 'wild1' });
  const fight = f.barn.fights.get(started.live);
  fight.S.hp[1] = 0;
  f.barn.fights.finish(fight, 0);

  assert.deepEqual(fight.extra.yours, { name: 'CircuitOld', level: 3, evo: 0 });
  assert.deepEqual(fight.extra.jar.replaces, { name: 'CircuitOld', level: 3 });

  const jarred = f.circuit.jar('ann', { fight: fight.id });
  assert.equal(jarred.held, true);
  assert.equal(jarred.fight.over.replaced, 'CircuitOld');
  assert.match(jarred.fight.verdict, /takes a stall, and CircuitOld was let go/);
  assert.equal(f.barn.bugs('ann').filter((b) => b.species === wild1Species).length, 1);
  assert.equal(f.barn.penOf('ann', idOf(oldWild1)), null);
  assert.ok(f.barn.strays().some((st) => st.id === `stray:ann:${oldWild1.bornAt}`));
});

test('Shaft 13 Valley blocks replacing active expedition partner, deduplicates pack haul, and replaces on camp deposit without creating strays', (t) => {
  // 1. Active partner of same species blocks capture and directs swapping partners
  let time = 1020000;
  const w = new World(newWorld(time), () => time, () => 'Banked');
  const p = w.connect('miner', 'Scout', { species: 'hallucinochrysa', level: 8, bornAt: 1 });
  const h = w.profile(p);
  h.tier = 4;
  h.reports.push(0, 1, 2, 3);
  h.book.push('hallucinochrysa', 'isotelus');
  fieldJars(w, p, 2, 'jar-velvet');
  const sameBug = w.wilds.find((b) => b.species === 'hallucinochrysa');
  w.spawn(sameBug);
  Object.assign(p, { x: sameBug.x, z: sameBug.z, safe: false, hunt: sameBug.id, jarChoice: 'jar-velvet' });
  Object.assign(sameBug, { owner: p.id, ready: 4, window: 4.8 });
  assert.equal(requirement(h, p, 'hallucinochrysa'), 'Swap partners at the Barn to replace');
  w.action(p, { act: 'capture', id: sameBug.id });
  assert.equal(p.haul.length, 0);

  // 2. Pack at full capacity (tier 1 -> capacity 2) still lets you catch-and-replace a species already in haul
  h.tier = 1;
  const isoA = w.wilds.find((b) => b.species === 'isotelus');
  const isoB = { ...structuredClone(isoA), id: 'isotelus-extra' };
  w.wilds.push(isoB);
  p.haul = [
    { species: 'isotelus', level: 3, id: 'old-iso', specimen: { discoverer: 'Scout' } },
    { species: 'opabinia', level: 4, id: 'old-opa', specimen: { discoverer: 'Scout' } },
  ];
  w.spawn(isoB);
  Object.assign(p, { x: isoB.x, z: isoB.z, safe: false, hunt: isoB.id, jarChoice: 'jar-velvet' });
  Object.assign(isoB, { owner: p.id, ready: 4, window: 4.8 });
  w.action(p, { act: 'capture', id: isoB.id });
  assert.equal(p.haul.length, 2, 'pack size stays at capacity');
  assert.equal(p.haul.filter((c) => c.species === 'isotelus').length, 1);
  assert.notEqual(p.haul.find((c) => c.species === 'isotelus').id, 'old-iso');

  // 3. Barn.depositValley replaces existing Barn/GFR Farms copies of Valley species without creating strays
  const f = mineFixture(t);
  f.partner(10, 'bocydium');
  const oldIso = f.seed('isotelus', 2, 'OldIso');
  const receipt = f.barn.depositValley('ann', 'trip-1', [
    { species: 'isotelus', level: 6 },
    { species: 'isotelus', level: 7, shiny: true },
  ]);
  assert.match(receipt, /1 replaced/);
  const keptIsos = f.barn.bugs('ann').filter((b) => b.species === 'isotelus');
  assert.equal(keptIsos.length, 1);
  assert.notEqual(idOf(keptIsos[0]), idOf(oldIso));
  assert.equal(keptIsos[0].shiny, true);
  assert.equal(f.barn.strays().some((st) => st.species === 'isotelus'), false, 'Valley species never become Shaft 7 strays');
});
