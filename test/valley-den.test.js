import test from 'node:test';
import assert from 'node:assert/strict';
import { den, inDen, keepsakes, validKeepsakes } from '../server/valley/den.js';
import { blocked, clearLine } from '../server/valley/land.js';
import { World, newWorld } from '../server/valley/world.js';

const approach = { x: 543, z: -655 };
const room = { x: 540, z: -673 };
const beside = {
  coffin: { x: 537.8, z: -676 },
  supper: { x: 542.3, z: -676 },
  roll: { x: 540, z: -679 },
};
const sites = (s) => s.nodes.filter((n) => n.kind === 'keepsake').map((n) => n.id);
const join = (world, id) => world.connect(id, id, { species: 'lamprima', bornAt: 1, level: 8 });
function trip(doc = newWorld(0)) {
  const world = new World(doc, () => 1020000, () => assert.fail('unexpected camp deposit'));
  const p = join(world, 'miner');
  const inspect = (id) => world.action(p, { act: 'use', id });
  return { world, p, inspect, h: world.profile(p), view: () => world.snapshot(p) };
}

test('the cave has a two-way entrance at high water, solid walls and reachable furniture', () => {
  assert.ok(!inDen(approach.x, approach.z) && inDen(room.x, room.z));
  assert.ok(clearLine(approach, room, 1.04) && clearLine(room, approach, 1.04));
  for (const wall of [{ x: 552, z: -677 }, { x: 540, z: -689 }]) {
    assert.ok(!blocked(wall.x, wall.z));
    assert.ok(!clearLine(room, wall, 1.04, true), 'swimming cannot bypass the ridge');
  }
  for (const k of keepsakes) {
    const at = beside[k.id];
    assert.ok(blocked(den.x + k.x, den.z + k.z, true), k.name);
    assert.ok(!blocked(at.x, at.z) && clearLine(room, at, 1.04) && clearLine(at, room, 1.04), k.name);
  }
});

test('no remote or mid-fight inspections, and nothing in the room can be caught', () => {
  const { world, p, h, inspect, view } = trip();
  world.shop = { jarsByKind: () => ({ jar: 1 }), takeJar: () => assert.fail('unexpected jar use') };
  Object.assign(p, approach, { safe: false });
  assert.equal(view().den, undefined);
  assert.deepEqual(sites(view()), []);
  inspect('roll');
  Object.assign(p, room);
  inspect('roll');
  Object.assign(p, beside.roll);
  for (const field of ['hunt', 'target', 'duel']) {
    p[field] = 'busy';
    assert.deepEqual(sites(view()), []);
    inspect('roll');
    p[field] = null;
  }
  inspect('coffin');
  assert.equal(h.keepsakes, undefined);
  for (const id of Object.keys(beside)) {
    Object.assign(p, beside[id]);
    assert.deepEqual(sites(view()), [id]);
    world.action(p, { act: 'attack', id });
    world.action(p, { act: 'capture', id });
    assert.ok(!p.target && !p.hunt);
  }
  assert.deepEqual(p.haul, []);
  assert.deepEqual(h.book, []);
  assert.equal(view().jars, 1);
});

test('three distinct inspections reveal the resident only to that miner, and only for the visit', () => {
  const { world, p, h, inspect, view } = trip();
  const other = join(world, 'other');
  Object.assign(other, beside.roll, { safe: false });
  Object.assign(p, beside.coffin, { safe: false });
  world.dirty = false;
  inspect('coffin');
  assert.ok(world.dirty);
  inspect('coffin');
  assert.equal(view().den.found, 1);
  Object.assign(p, beside.supper);
  inspect('supper');
  assert.equal(view().den.reveal, undefined);
  Object.assign(p, beside.roll);
  inspect('roll');
  assert.deepEqual(h.keepsakes, ['coffin', 'supper', 'roll']);
  assert.equal(view().den.reveal, world.t);
  const peer = world.snapshot(other);
  assert.equal(peer.den.found, 0);
  assert.equal(peer.den.reveal, undefined);
  assert.deepEqual(sites(peer), ['roll']);
  assert.ok(!JSON.stringify(peer).includes(keepsakes.find((k) => k.id === 'roll').text));

  const back = trip(structuredClone(world.doc));
  assert.deepEqual(back.h.keepsakes, h.keepsakes);
  assert.equal(back.view().den.reveal, undefined, 'no saved reveal timer');
  back.world.doc.wilds = [];
  back.world.step();
  assert.equal(back.view().den.reveal, back.world.t);
  Object.assign(back.p, approach);
  back.world.step();
  assert.equal(back.view().den, undefined);
  Object.assign(back.p, room);
  assert.equal(back.view().den.reveal, undefined);
  back.world.step();
  assert.equal(back.view().den.reveal, back.world.t);
});

test('old profiles load but corrupted keepsake lists are rejected', () => {
  assert.ok(validKeepsakes({}));
  assert.ok(validKeepsakes({ keepsakes: ['supper', 'roll'] }));
  for (const ids of [null, 'roll', ['roll', 'roll'], ['constructor'], [1]])
    assert.equal(validKeepsakes({ keepsakes: ids }), false);
});

test('loading a pre-ridge expedition frees trapped miners, partners, pickups and claimed wilds in place', () => {
  const { world, p } = trip();
  const wild = world.wilds[0];
  world.spawn(wild);
  const wall = { x: 549, z: -677 };
  assert.ok(blocked(wall.x, wall.z));
  Object.assign(p, wall, { safe: false, hunt: wild.id });
  p.haul.push({ id: 'earlier', species: 'isotelus', level: 2 });
  Object.assign(wild, wall, { owner: p.id });
  for (const a of [p.partner, wild.home, world.doc.nodes[0]]) Object.assign(a, wall);

  const back = trip(structuredClone(world.doc));
  const claimed = back.world.wilds.find((w) => w.id === wild.id);
  for (const a of [back.p, back.p.partner, claimed, claimed.home, back.world.doc.nodes[0]]) {
    assert.ok(!blocked(a.x, a.z));
    assert.ok(Math.hypot(a.x - wall.x, a.z - wall.z) < 10, 'still at the ridge');
  }
  assert.deepEqual(back.p.haul, p.haul);
  assert.equal(back.p.hunt, claimed.id);
  assert.equal(claimed.owner, back.p.id);
  assert.deepEqual(claimed.specimen, wild.specimen);
});
