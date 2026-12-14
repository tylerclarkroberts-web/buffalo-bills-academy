import test from 'node:test';
import assert from 'node:assert/strict';
import { World, newWorld } from '../server/valley/world.js';
import { plots, distance } from '../server/valley/land.js';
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
  p.items.scrap = 3;
  game.leave(p, true);
  assert.match(game.doc.rescues[p.id].lines[2], /3 scrap/);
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
