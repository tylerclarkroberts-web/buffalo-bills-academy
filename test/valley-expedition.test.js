import test from 'node:test';
import assert from 'node:assert/strict';
import { World, newWorld } from '../server/valley/world.js';
import { blocked, region, plots, distance } from '../server/valley/land.js';
import { firstAcidValue, firstAcidSeconds, shipmentValue, acidCart, acidValueTier, SEEP_COOLDOWN_S } from '../server/valley/catalog.js';
import { individual, provenance, validCollection } from '../server/valley/expedition.js';

test('cart quotes use the original distance, preserve old cargo and reward the guide who mined it', () => {
  const at = metres => ({ x: metres, z: acidCart.z });
  assert.equal(firstAcidValue(null, at(189)), 750);
  assert.equal(firstAcidValue(null, at(190)), 810);
  assert.equal(firstAcidValue(null, at(265)), 990);
  assert.equal(firstAcidValue(null, at(1000)), 2550);
  assert.equal(firstAcidValue(null, { ...at(265), dangerMult: 1.75 }), Math.round(990 * 1.75));
  assert.equal(shipmentValue({ origin: at(265), dangerMult: 1.75 }), Math.round(990 * 1.75));
  assert.equal(acidValueTier(900), 'low');
  assert.equal(acidValueTier(1600), 'medium');
  assert.equal(acidValueTier(2400), 'high');
  assert.equal(shipmentValue({ origin: at(265), lifetimePartner: true }), 1188);
  assert.equal(shipmentValue({}), 650);
  assert.equal(shipmentValue({ lifetimePartner: true }), 780);
  assert.equal(firstAcidSeconds(), 24);
  assert.equal(firstAcidSeconds(30), 8);
});

function fixture() {
  let now = 1_740_390_000_000;
  const game = new World(
    newWorld(now),
    () => now,
    () => 'One to Barn'
  );
  game.geyserRng = () => 0.99;
  const join = (id) => game.connect(id, id, { name: 'Custard', species: 'lamprima', bornAt: 1, level: 8 });
  const p = join('Scout');
  const h = game.profile(p);
  const act = (act, extra = {}) => game.action(p, { act, ...extra });
  const tick = (n = 1, miner = p) => {
    for (let j = 0; j < n; j++) {
      now += 50;
      game.clock();
      game.stepMiner(miner);
    }
  };
  const mine = (miner, node) => {
    for (let i = 0; i <= firstAcidSeconds() * 4 && !miner.acid; i++) {
      game.action(miner, { act: 'mine', id: node.id });
      tick(5, miner);
    }
  };
  return { game, p, h, join, act, tick, mine };
}

test('one shared First Acid seep per region, one canister per miner and no money in the field', () => {
  const { game, p, h, join, act, tick, mine } = fixture();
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
  const take = (n) => act('mine', { id: n.id });
  const visit = (miner, site) => Object.assign(miner, { x: site.x, z: site.z, safe: false });
  take(first);
  assert.ok(!p.acid);
  visit(p, first);
  visit(q, first);
  take(second);
  assert.ok(!p.acid, 'no remote bottling');
  assert.ok(game.snapshot(p).nodes.some((n) => n.id === first.id));
  act('use', { id: first.id });
  assert.ok(!p.acid && !first.until, 'a legacy tap is not a full cut');
  mine(p, first);
  const payout = firstAcidValue(p.partner, before);
  assert.equal(p.acid.value, payout);
  assert.deepEqual(p.acid.origin, { x: before.x, z: before.z });
  assert.ok(Math.abs(first.until - game.t - SEEP_COOLDOWN_S) < 0.26);
  assert.ok(distance(first, before) >= 75);
  game.action(q, { act: 'mine', id: first.id });
  assert.ok(!q.acid);
  visit(q, first);
  game.action(q, { act: 'mine', id: first.id });
  assert.ok(!q.acid, 'new site is still cooling down');
  visit(p, second);
  take(second);
  assert.ok(!second.until, 'full hands leave the other seep untouched');
  first.until = game.t;
  const nextPayout = firstAcidValue(q.partner, first);
  mine(q, first);
  assert.equal(q.acid.value, nextPayout);
  game.leave(q, true);
  assert.match(game.doc.rescues[q.id].lines.join(' '), /Lost First Acid/);
  assert.ok(!game.profile(q).acid);
  Object.assign(p, { x: 0, z: 8 });
  tick();
  assert.equal(h.acid.value, payout);
  assert.equal(h.acid.loaded, false);
  assert.ok(!p.acid && !h.stock.acid);
  visit(p, second);
  take(second);
  assert.ok(!p.acid && !second.until, 'ship the safe canister before filling another');
  game.leave(p);
  assert.equal(h.acid.value, payout, 'leaving the valley cannot lose camp freight');
});

test('an untrained guide leads to the nearest active seep, yields to recall, and reports the next refill', () => {
  const { game, p, h, act, tick } = fixture();
  const seeps = game.doc.nodes.filter(n => n.kind === 'acid').sort((a, b) => distance(p, a) - distance(p, b));
  assert.ok(!h.notebook && !h.reports.length && !h.book.length);
  h.waypoint = { x: 30, z: 40, label: 'My marker' };
  seeps[0].until = game.t + 80;
  act('findAcid', { id: seeps[7].id });
  const view = game.snapshot(p);
  assert.ok(view.findingAcid);
  assert.equal(view.guide.id, seeps[1].id);
  assert.equal(view.guide.value, firstAcidValue(p.partner, seeps[1]));
  assert.equal(view.guide.x, seeps[1].x);
  tick(20);
  assert.ok(distance(p.partner, seeps[1]) < distance(p, seeps[1]) - 2, 'the bug actually walks ahead');
  act('recall');
  assert.ok(!game.snapshot(p).findingAcid);
  assert.deepEqual(game.snapshot(p).guide, h.waypoint);
  act('findAcid');
  act('findAcid');
  assert.ok(!game.snapshot(p).findingAcid);
  seeps.forEach((n, i) => { n.until = game.t + 65 + i; });
  act('findAcid');
  assert.match(game.snapshot(p).notice, /1:05/);
});

test('the pick only advances on ticks during a sustained hold and preserves progress on the same seep', () => {
  const { game, p, act, tick } = fixture();
  const site = game.doc.nodes.find(n => n.kind === 'acid');
  const press = () => act('mine', { id: site.id, seconds: 0, value: 500000, progress: 1 });
  const cut = () => game.snapshot(p).players.find(m => m.id === p.id).mining;
  press();
  assert.ok(!cut());
  Object.assign(p, { x: site.x, z: site.z, safe: false });
  for (let i = 0; i < 100; i++) press();
  assert.equal(cut().progress, 0);
  tick(10);
  const gained = cut().progress;
  assert.ok(gained > 0 && gained < .1);
  act('stopMining');
  tick(22);
  assert.ok(cut().paused);
  assert.equal(cut().progress, gained);
  press();
  tick(5);
  const afterResume = cut().progress;
  assert.ok(afterResume > gained);
  tick(20);
  assert.ok(cut().paused, 'a lost release cannot keep swinging');
  tick(60);
  assert.ok(cut().paused && cut().progress >= afterResume - 1e-6, 'saved progress stays on the same seep after pausing');
  p.x += 8;
  tick();
  assert.ok(!cut(), 'walking away clears the active bar');
  p.x = site.x;
  tick();
  assert.ok(cut().paused && cut().progress >= afterResume - 1e-6, 'returning to the seep keeps saved progress');
  press();
  tick(4);
  assert.ok(cut().progress > afterResume, 'resuming continues from saved progress instead of zero');
  p.hurt = .3;
  tick();
  assert.ok(!cut());
  p.hurt = 0;
  press();
  tick(3);
  assert.ok(cut());
  const hunting = game.dinosaurs.hunting;
  game.dinosaurs.hunting = () => true;
  tick();
  assert.ok(!cut(), 'pursuit cancels the active cut before the first bite');
  press();
  assert.ok(!cut(), 'cannot start a new cut while chased');
  game.dinosaurs.hunting = hunting;
  press();
  tick(3);
  p.partner.hp = 0;
  tick();
  assert.ok(!cut());
  assert.ok(!p.acid && !site.until);
});

test('nextAcid lets the miner ask their bug for a different active seep', () => {
  const { game, p, act } = fixture();
  act('findAcid');
  const firstId = game.snapshot(p).guide.id;
  act('nextAcid');
  const secondId = game.snapshot(p).guide.id;
  assert.ok(secondId && secondId !== firstId, 'switches to a different seep');
  act('nextAcid');
  const thirdId = game.snapshot(p).guide.id;
  assert.ok(thirdId && thirdId !== firstId && thirdId !== secondId, 'cycles through distinct seeps');
});

test('a dropped hold or evacuation cannot finish a cut, and two miners cannot share one canister', () => {
  const { game, p, join, tick } = fixture();
  const site = game.doc.nodes.find(n => n.kind === 'acid');
  const stand = m => Object.assign(m, { x: site.x, z: site.z, safe: false });
  const press = m => game.action(m, { act: 'mine', id: site.id });
  press(stand(p));
  tick(6);
  game.disconnect(p.id);
  tick(10);
  assert.ok(!game.snapshot(join(p.id)).players.find(m => m.id === p.id).mining);
  const other = stand(join('Dale'));
  const quitter = stand(join('Doris'));
  press(quitter);
  game.action(quitter, { act: 'evacuate' });
  assert.ok(!game.players[quitter.id] && !game.profile(quitter).acid && !site.until);
  for (let i = 0; i <= firstAcidSeconds() * 4; i++) {
    press(p);
    press(other);
    tick(5);
    game.stepMiner(other);
  }
  assert.ok(p.acid && !other.acid);
  assert.ok(!game.snapshot(other).players.find(m => m.id === other.id).mining);
  const old = structuredClone(game.doc);
  const resumed = new World(old, () => game.t * 1000, () => 'Home');
  assert.equal(resumed.doc.nodes.find(n => n.id === site.id).until, site.until);
  assert.deepEqual(resumed.players[p.id].acid, p.acid);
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
