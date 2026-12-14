import test from 'node:test';
import assert from 'node:assert/strict';
import { World, newWorld } from '../server/valley/world.js';
import { blocked, region, plots, distance } from '../server/valley/land.js';
import { individual, provenance, validCollection } from '../server/valley/expedition.js';

function fixture() {
  let now = 1_740_390_000_000;
  const game = new World(
    newWorld(now),
    () => now,
    () => 'One to Barn'
  );
  const join = (id) => game.connect(id, id, { name: 'Custard', species: 'lamprima', bornAt: 1, level: 8 });
  const p = join('Scout');
  const h = game.profile(p);
  const act = (act, extra = {}) => game.action(p, { act, ...extra });
  const tick = (n = 1) => {
    for (let j = 0; j < n; j++) {
      now += 50;
      game.clock();
      game.stepMiner(p);
    }
  };
  return { game, p, h, join, act, tick };
}

test('one shared First Acid seep per region, one canister per miner and no money in the field', () => {
  const { game, p, h, join, act, tick } = fixture();
  const seeps = game.doc.nodes.filter((n) => n.kind === 'acid');
  assert.deepEqual(seeps.map((n) => n.area), [0, 1, 2, 3, 4, 5, 6, 7]);
  for (const n of seeps) {
    assert.equal(region(n.x, n.z), n.area);
    assert.ok(distance(n, { x: 0, z: 0 }) >= 165);
    assert.equal(blocked(n.x, n.z, false, 1.04), false);
    assert.ok(!game.snapshot(p).nodes.includes(n), 'no map-wide signal');
  }
  const q = join('Dale');
  const [first, second] = seeps;
  const before = { ...first };
  const take = (n) => act('use', { id: n.id });
  const visit = (miner, site) => Object.assign(miner, { x: site.x, z: site.z, safe: false });
  take(first);
  assert.ok(!p.acid);
  visit(p, first);
  visit(q, first);
  take(second);
  assert.ok(!p.acid, 'no remote bottling');
  assert.ok(game.snapshot(p).nodes.some((n) => n.id === first.id));
  take(first);
  assert.equal(p.acid.value, 1300);
  assert.equal(first.until, game.t + 1200);
  assert.ok(distance(first, before) >= 75);
  game.action(q, { act: 'use', id: first.id });
  assert.ok(!q.acid);
  visit(q, first);
  game.action(q, { act: 'use', id: first.id });
  assert.ok(!q.acid, 'new site is still cooling down');
  visit(p, second);
  take(second);
  assert.ok(!second.until, 'full hands leave the other seep untouched');
  game.t = first.until;
  game.action(q, { act: 'use', id: first.id });
  assert.equal(q.acid.value, 1300);
  game.leave(q, true);
  assert.match(game.doc.rescues[q.id].lines.join(' '), /Lost First Acid/);
  assert.ok(!game.profile(q).acid);
  Object.assign(p, { x: 0, z: 8 });
  tick();
  assert.equal(h.acid.value, 1300);
  assert.equal(h.acid.loaded, false);
  assert.ok(!p.acid && !h.stock.acid);
  visit(p, second);
  take(second);
  assert.ok(!p.acid && !second.until, 'ship the safe canister before filling another');
  game.leave(p);
  assert.equal(h.acid.value, 1300, 'leaving the valley cannot lose camp freight');
});

test('a preferred site is reused when free and the house moves intact if occupied', () => {
  const { game, p, h, join, act } = fixture();
  h.stock.wood = 3;
  act('build', { kind: 'lamp', x: 8, z: 2, yaw: 0 });
  const stop = () => game.disconnect('Scout');
  stop();
  assert.equal(join('Scout').slot, p.slot);
  stop();
  const next = join('Dale');
  const rejoined = join('Scout');
  assert.notEqual(next.slot, rejoined.slot);
  assert.ok(distance(rejoined, { x: 0, z: 10 }) < 6);
  const visible = game.snapshot(next).plots.find((o) => o.id === rejoined.id);
  assert.equal(visible.layout[1].x, plots[rejoined.slot].x + 8);
  assert.equal(visible.layout[1].z, plots[rejoined.slot].z + 2);
  assert.equal(visible.stock, undefined);
});

test('fiber replaces metal once without resetting supplies, pickup cooldowns or loose packs', () => {
  const { game, p, h } = fixture();
  const pickup = game.doc.nodes.find((n) => n.kind === 'fiber');
  assert.ok(pickup);
  assert.ok(!game.doc.nodes.some((n) => n.kind === 'scrap'));
  assert.equal(p.items.fiber, 0);
  assert.equal(h.stock.fiber, 0);

  // A saved trip and a partially collected pickup from before fiber was introduced.
  Object.assign(pickup, { kind: 'scrap', x: 0, z: 84, until: game.t + 60 });
  Object.assign(p, { x: pickup.x, z: pickup.z, safe: false });
  p.items = { wood: 1, stone: 0, resin: 0, scrap: 2 };
  h.stock = { wood: 4, stone: 2, resin: 2, scrap: 3 };
  h.lastTrip = { first: false, at: game.t, supplies: '3 scrap · 1 wood', names: [], receipt: 'Home.' };
  h.book = ['darwinylus', 'isotelus', 'hallucigenia'];
  game.doc.rescues.other = { id: 'rescue', lines: ['Oops', 'Oops', 'Lost 2 scrap.'] };
  const reload = (save) => new World(JSON.parse(JSON.stringify(save)), game.now, () => 'Supplies banked.');
  const once = reload(game.doc);
  assert.ok(once.dirty);
  const twice = reload(once.doc);
  const miner = twice.players[p.id];
  const camp = twice.profile(miner);
  const node = twice.doc.nodes.find((n) => n.id === pickup.id);
  assert.deepEqual(node, { ...pickup, kind: 'fiber' });
  assert.equal(camp.lastTrip.supplies, '3 fiber · 1 wood');
  assert.equal(twice.doc.rescues.other.lines[2], 'Lost 2 fiber.');
  assert.deepEqual(miner.items, { wood: 1, stone: 0, resin: 0, fiber: 2 });
  assert.deepEqual(camp.stock, { wood: 4, stone: 2, resin: 2, fiber: 3 });
  const gather = () => twice.action(miner, { act: 'use', id: node.id });
  gather();
  assert.equal(miner.items.fiber, 2);
  twice.t = node.until;
  gather();
  assert.equal(miner.items.fiber, 4);
  twice.action(miner, { act: 'bait', kind: 'sap' });
  assert.equal(miner.items.fiber, 3);
  assert.equal(miner.items.wood, 0);
  Object.assign(miner, { x: 0, z: 8 });
  twice.stepMiner(miner);
  assert.equal(camp.stock.fiber, 6);
  assert.equal(miner.items.fiber, 0);
  twice.action(miner, { act: 'upgrade' });
  assert.equal(camp.tier, 2);
  assert.equal(camp.stock.fiber, 5);
});

test('wild markings survive resets, field loss gives no record, and giants are rare', () => {
  const { game, p, h } = fixture();
  const animal = game.wilds[0];
  game.spawn(animal);
  const old = structuredClone(animal.specimen);
  game.reset(animal);
  assert.deepEqual(animal.specimen, old);
  const restored = new World(
    JSON.parse(JSON.stringify(game.doc)),
    () => game.t * 1000,
    () => {}
  );
  assert.deepEqual(restored.wilds[0].specimen, old);
  let giants = 0;
  for (let i = 0; i < 8192; i++) if (individual('isotelus', 'roll' + i).giant) giants++;
  assert.ok(giants > 1 && giants < 40);
  p.haul.push({ species: animal.species, specimen: provenance(animal, p, game.t) });
  p.items.fiber = 3;
  game.leave(p, true);
  assert.match(game.doc.rescues[p.id].lines[2], /3 fiber/);
  assert.deepEqual(h.book, []);
  assert.equal(h.records, undefined);
});

test('the longest specimen is shown, and only appearance travels to visitors', () => {
  const { game, p, h, act, tick, join } = fixture();
  const other = join('Dale');
  const id = 'darwinylus';
  const bank = (cm) => {
    p.safe = false;
    p.haul = [
      {
        species: id,
        level: 3,
        cost: 0,
        specimen: { ...individual(id, '1'), cm, area: 0, caught: 1, discoverer: p.name },
      },
    ];
    tick();
  };
  act('canvas', { color: 1 });
  assert.equal(h.canvas, undefined);
  bank(87);
  assert.ok(h.lastTrip.first);
  act('canvas', { color: 1 });
  act('canvas', { color: 2 });
  assert.equal(h.canvas, 1);
  bank(78);
  assert.equal(h.records[id].cm, 87);
  bank(92);
  assert.equal(h.records[id].cm, 92);
  assert.ok(!h.lastTrip.first && validCollection(h));
  const site = game.snapshot(other).plots.find((s) => s.id === p.id);
  assert.equal(site.exhibits[0].species, id);
  assert.equal(site.exhibits[0].specimen.discoverer, undefined);
  assert.equal(site.canvas, 1);
  assert.equal(site.count, 1);
});

test('cooking spends once in camp, boosts the next scans and wears off on the server clock', () => {
  const { game, p, h, act } = fixture();
  h.stock.wood = h.stock.resin = 2;
  p.safe = false;
  act('cook');
  assert.equal(p.meal, undefined);
  p.safe = true;
  act('cook');
  act('cook');
  assert.equal(h.stock.wood, 1);
  assert.equal(h.stock.resin, 1);
  act('scan');
  const time = p.scan - game.t;
  game.t = p.meal + 1;
  act('scan');
  assert.equal(p.scan - game.t, time - 6);
});

test('sleep, affection and recall never divert a fighting partner', () => {
  const { p, act, tick, game } = fixture();
  Object.assign(p, plots[p.slot]);
  Object.assign(p.partner, pickPet(p));
  tick(165);
  assert.equal(p.partner.behavior, 'sleep');
  act('feed');
  tick();
  assert.equal(p.partner.behavior, 'feed');
  tick(61);
  act('pet');
  tick();
  assert.equal(p.partner.behavior, 'joy');
  const q = game.connect('B', 'Dale', { species: 'isotelus', level: 3, bornAt: 2 });
  Object.assign(q, plots[p.slot]);
  p.duel = q.id;
  p.end = game.t + 8;
  tick();
  assert.equal(p.partner.behavior, undefined);
  p.duel = null;
  tick(150);
  act('recall');
  tick();
  assert.equal(p.partner.behavior, undefined);
  function pickPet(miner) {
    return { x: miner.x + 1, z: miner.z };
  }
});

test('personal markers survive trips, reject invalid coordinates and yield to an explicit objective', () => {
  const { h, act, p, game, join } = fixture();
  act('waypoint', { x: 47.7, z: -130 });
  act('waypoint', { x: Infinity, z: 0 });
  act('waypoint', { x: 712, z: 47 });
  assert.equal(game.snapshot(p).guide.x, 48);
  game.disconnect(p.id);
  const again = join(p.id);
  assert.equal(game.snapshot(again).guide.z, -130);
  game.action(again, { act: 'casefile', follow: true });
  assert.equal(h.waypoint, null);
  assert.ok(h.followCase);
  game.action(again, { act: 'pin', species: 'isotelus' });
  assert.ok(!h.followCase);
  assert.equal(h.pin, 'isotelus');
});

test('returning from the far side of camp still shows your own trophy and exhibit', () => {
  const { game, join, tick, act, p, h } = fixture();
  const guest = join('Dale');
  const far = plots[guest.slot];
  const length = Math.hypot(far.x, far.z);
  Object.assign(p, { x: (-67 * far.x) / length, z: (-67 * far.z) / length, safe: false });
  assert.ok(distance(p, far) > 110);
  Object.assign(game.profile(guest), { book: ['darwinylus', 'gigatitan'], display: 'darwinylus' });
  tick();
  const remote = game.snapshot(p).plots.find((o) => o.id === guest.id);
  assert.equal(remote.trophy.species, 'gigatitan');
  assert.equal(remote.exhibits[0].species, 'darwinylus');
  act('sit');
  tick();
  assert.equal(game.snapshot(guest).players.find((o) => o.id === p.id).gesture, 'sit');
  act('move', { x: 0, z: 1, yaw: 0 });
  tick();
  assert.ok(!p.gesture);
  assert.ok(validCollection(h));
  for (const bad of [
    { canvas: 4 },
    { site: -1 },
    { records: { isotelus: { cm: 1 } } },
    { waypoint: { x: Infinity, z: 2 } },
    { lastTrip: { names: {} } },
  ])
    assert.equal(validCollection({ ...h, ...bad }), false);
});
