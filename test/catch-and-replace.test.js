import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, BATTLE_XP, WIN_BONUS_XP, FARM_NAME, FARM_SPECIES_CAP, jarCatchLine, idOf } from '../server/barn.js';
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-modelb-'));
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
  f.seed = (species, level = 3, name = null, opts = {}) => {
    seedN++;
    return f.barn.adopt('ann', { wildId: `seed-w-${seedN}`, battleId: `seed-b-${seedN}`, species, level, name, ...opts });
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

test('battling an owned wild species pays battle XP, and jarring routes the duplicate straight to GFR Farms', (t) => {
  const f = mineFixture(t, { jarRoll: 0 });
  const partner = f.partner(10, 'bocydium');
  const { s, wild } = f.walkUp(0);
  // 1-per-species in active Barn even with a free 3rd stall open
  const existing = f.seed(wild.species, 2, 'ActiveCopy');
  assert.equal(f.barn.bugs('ann').length, 2);
  assert.equal(f.barn.room('ann'), true, 'still a free stall in Barn');
  f.shop.buy(f.ann, 'jar');

  const met = f.pvp.meetWild(f.ann, { shiftId: s.shiftId, wildId: wild.id });
  const battle = f.pvp.battles.get(met.battle.id);
  const xpBefore = partner.xp;
  battle.fight.S.hp[1] = 0;
  f.pvp.fights.finish(battle.fight, 0);

  const expectedXp = fightXp({ won: true, base: BATTLE_XP, bonus: WIN_BONUS_XP, odds: met.battle.line, level: 10, foeLevel: battle.wild.level });
  assert.equal(f.barn.doc.pens.ann.xp, xpBefore + expectedXp, 'full battle XP awarded against owned species');

  const view = f.pvp.battleView(battle, 'ann');
  assert.equal(view.jar.farm, true);
  assert.equal(view.jar.duplicate, true);
  assert.equal(view.jar.replaces, undefined);
  assert.deepEqual(view.yours, { name: 'ActiveCopy', level: 2, evo: 0 });

  const res = f.pvp.jar(f.ann, { battleId: battle.id });
  assert.equal(res.held, true);
  assert.equal(res.battle.over.farm, true);
  assert.equal(res.battle.over.duplicate, true);
  assert.equal(res.battle.over.replaced, undefined);
  assert.equal(f.barn.bugs('ann').filter((b) => b.species === wild.species).length, 1, 'active Barn still holds one copy');
  assert.ok(f.barn.penOf('ann', idOf(existing)), 'active copy untouched');
  const farmCopy = f.barn.farmBugs('ann').find((b) => b.id !== idOf(existing) && b.species === wild.species);
  assert.ok(farmCopy, 'duplicate routed to GFR Farms');
  assert.equal(farmCopy.caughtXp, xpFor(view.jar.keeps));
  assert.equal(f.barn.strays().length, 0, 'no stray released while under GFR Farms spare cap');
  assert.match(jarCatchLine(res.battle.over.caught, { farm: true, duplicate: true }), new RegExp(`already keep one in the barn, so ${res.battle.over.caught} is off to ${FARM_NAME}`));
});

test('GFR Farms holds up to FARM_SPECIES_CAP (3) spares per species; catching a 4th spare replaces the lowest GFR copy', (t) => {
  const f = mineFixture(t, { jarRoll: 0 });
  f.partner(10, 'bocydium');
  const { s, wild } = f.walkUp(0);
  f.seed(wild.species, 5, 'ActiveOne', { routeDuplicates: true });
  const spareLow = f.seed(wild.species, 2, 'FarmLow', { routeDuplicates: true });
  const spareMid = f.seed(wild.species, 4, 'FarmMid', { routeDuplicates: true });
  const spareHigh = f.seed(wild.species, 6, 'FarmHigh', { routeDuplicates: true });
  assert.equal(f.barn.farmSpeciesPens('ann', wild.species).length, FARM_SPECIES_CAP);
  f.shop.buy(f.ann, 'jar');

  const met = f.pvp.meetWild(f.ann, { shiftId: s.shiftId, wildId: wild.id });
  const battle = f.pvp.battles.get(met.battle.id);
  battle.fight.S.hp[1] = 0;
  f.pvp.fights.finish(battle.fight, 0);

  const v = f.pvp.battleView(battle, 'ann');
  assert.equal(v.jar.farm, true);
  assert.deepEqual(v.jar.replaces, { name: 'FarmLow', level: 2, farm: true });

  const res = f.pvp.jar(f.ann, { battleId: battle.id });
  assert.equal(res.held, true);
  assert.equal(res.battle.over.replaced, 'FarmLow');
  assert.equal(res.battle.over.farm, true);
  assert.equal(f.barn.farmSpeciesPens('ann', wild.species).length, FARM_SPECIES_CAP, 'spares capped at 3 per species');
  assert.ok(!f.barn.farmBugs('ann').some((b) => idOf(b) === idOf(spareLow)), 'lowest-level Farm spare removed');
  assert.ok(f.barn.farmBugs('ann').some((b) => idOf(b) === idOf(spareMid)));
  assert.ok(f.barn.farmBugs('ann').some((b) => idOf(b) === idOf(spareHigh)));
  assert.ok(f.barn.strays().some((st) => st.id === `stray:ann:${spareLow.bornAt}` && st.name === 'FarmLow'));
});

test('Bug Circuit wild stop routes duplicates to GFR Farms, and Barn.fromFarm swaps same-species bench or partner', (t) => {
  const f = mineFixture(t);
  f.partner(10, 'bocydium');
  const me = f.circuit.me('ann');
  for (const id of ['foff', 'salad', 'landon', 'notacop']) me.done[id] = 1;
  const wild1Species = f.circuit.bugsOf('ann', me, f.circuit.stopOf('wild1'))[0].species;
  const oldStall = f.seed(wild1Species, 3, 'CircuitOld');
  f.shop.buy(f.ann, 'jar');

  const started = f.circuit.fight('ann', 'ANN', { stop: 'wild1' });
  const fight = f.barn.fights.get(started.live);
  fight.S.hp[1] = 0;
  f.barn.fights.finish(fight, 0);

  assert.deepEqual(fight.extra.yours, { name: 'CircuitOld', level: 3, evo: 0 });
  assert.equal(fight.extra.jar.farm, true);
  assert.equal(fight.extra.jar.duplicate, true);

  const jarred = f.circuit.jar('ann', { fight: fight.id });
  assert.equal(jarred.held, true);
  assert.equal(jarred.fight.over.farm, true);
  assert.equal(jarred.fight.over.duplicate, true);
  assert.match(jarred.fight.verdict, /already keep one in the barn/);

  const farmCopy = f.barn.farmSpeciesPens('ann', wild1Species)[0];
  assert.ok(farmCopy);
  // Cannot swap against a different stall bug while active species already occupies Barn
  const other = f.seed('halobates', 2, 'Other');
  assert.throws(() => f.barn.fromFarm('ann', idOf(farmCopy), idOf(other)), /already in your barn/);

  // Swapping in same-species bench bug succeeds and keeps 1 per species in active Barn
  f.barn.fromFarm('ann', idOf(farmCopy));
  assert.equal(f.barn.whereIs('ann', farmCopy), 'stall');
  assert.equal(f.barn.whereIs('ann', oldStall), 'farm');
  assert.equal(f.barn.bugs('ann').filter((b) => b.species === wild1Species).length, 1);

  // Also test same-species partner swap (e.g. swapping a Shiny farm duplicate in as partner)
  const shinyBoc = f.seed('bocydium', 6, 'ShinyBoc', { shiny: true, routeDuplicates: true });
  assert.equal(f.barn.whereIs('ann', shinyBoc), 'farm');
  const oldPartner = f.barn.doc.pens.ann;
  f.barn.fromFarm('ann', idOf(shinyBoc), idOf(oldPartner));
  assert.equal(idOf(f.barn.doc.pens.ann), idOf(shinyBoc));
  assert.equal(f.barn.whereIs('ann', oldPartner), 'farm');
});

test('Shaft 13 Valley packs duplicates into haul up to capacity and depositValley routes spares to GFR Farms capped at 3', (t) => {
  let time = 1020000;
  const w = new World(newWorld(time), () => time, () => 'Banked');
  const p = w.connect('miner', 'Scout', { species: 'hallucinochrysa', level: 8, bornAt: 1 });
  const h = w.profile(p);
  h.tier = 4;
  h.reports.push(0, 1, 2, 3);
  h.book.push('hallucinochrysa', 'isotelus');
  fieldJars(w, p, 3, 'jar-velvet');
  const sameBug = w.wilds.find((b) => b.species === 'hallucinochrysa');
  w.spawn(sameBug);
  Object.assign(p, { x: sameBug.x, z: sameBug.z, safe: false, hunt: sameBug.id, jarChoice: 'jar-velvet' });
  Object.assign(sameBug, { owner: p.id, ready: 4, window: 4.8 });
  assert.equal(requirement(h, p, 'hallucinochrysa'), '');
  w.action(p, { act: 'capture', id: sameBug.id });
  assert.equal(p.haul.length, 1, 'can catch partner species spare into haul');

  // Barn.depositValley keeps 1 active + up to 3 GFR Farms spares, replacing 4th without creating Shaft 7 strays
  const f = mineFixture(t);
  f.partner(10, 'bocydium');
  const receipt = f.barn.depositValley('ann', 'trip-1', [
    { species: 'isotelus', level: 6 },
    { species: 'isotelus', level: 3 },
    { species: 'isotelus', level: 5 },
    { species: 'isotelus', level: 4 },
    { species: 'isotelus', level: 7, shiny: true },
  ]);
  assert.match(receipt, /1 to Barn · 4 to GFR Farms · 1 replaced/);
  assert.equal(f.barn.bugs('ann').filter((b) => b.species === 'isotelus').length, 1);
  assert.equal(f.barn.farmSpeciesPens('ann', 'isotelus').length, FARM_SPECIES_CAP);
  assert.equal(f.barn.strays().some((st) => st.species === 'isotelus'), false, 'Valley species never become Shaft 7 strays');
});
