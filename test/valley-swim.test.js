import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { World, newWorld } from '../server/valley/world.js';
import { deepWater, distance, MAX_WADE, blocked } from '../server/valley/land.js';
import { approachSeconds, biteRadius } from '../server/valley/swim.js';
import { makeMiner } from '../client/src/valley/figures.js';
import { sharkSchool } from '../client/src/valley/sharks.js';
import { disposeTree } from '../client/src/valley/facets.js';

function crossing() {
  let now = 1_200_000;
  const world = new World(
    newWorld(now),
    () => now,
    () => assert.fail('a crossing must not bank cargo')
  );
  world.doc.wilds = [];
  const join = (id) => world.connect(id, id, { species: 'lamprima', level: 8, bornAt: 1 });
  const p = join('diver');
  Object.assign(p, { x: 36, z: -132, safe: false });
  Object.assign(p.partner, { x: 37, z: -132 });
  function step(n = 1, x = 0, z = -1) {
    while (n--) {
      world.action(p, { act: 'move', run: true, yaw: 0, x, z });
      now += 50;
      world.step();
    }
  }
  return { world, p, step, join };
}

test('a passing fin commits to one bite, visible to a friend without damaging them', () => {
  const { world, p, step, join } = crossing();
  const friend = join('spectator');
  Object.assign(friend, { x: 36, z: -136, safe: false });
  step(38);
  assert.ok(p.swimming && p.partner.swimming && !p.running && p.depth > MAX_WADE);
  assert.equal(p.shark, undefined);
  for (let i = 0; i < 30 && !p.shark; i++) step();
  const pass = { ...p.shark };
  assert.ok(pass.at === world.t + approachSeconds && distance(pass, p) > biteRadius);
  assert.deepEqual(world.snapshot(friend).players.find((q) => q.id === p.id).shark, pass);
  for (let d = -11; d <= 5; d += 0.5) {
    const x = pass.x + pass.dx * d,
      z = pass.z + pass.dz * d;
    assert.ok(deepWater(x, z, world.sky.sea) && !blocked(x, z, true, world.sky.sea));
  }
  step(39);
  assert.equal(p.hp, 100);
  assert.deepEqual(p.shark, pass);
  step(6);
  assert.equal(p.hp, 72);
  assert.equal(p.partner.hp, p.partner.maxHp);
  assert.equal(friend.hp, 100);
  step(30);
  assert.equal(p.hp, 72);
  assert.equal(p.shark, undefined);
});

test('change course or time a burst to avoid the attack, including with a KO partner', () => {
  for (const dodge of [true, false]) {
    const { world, p, step } = crossing();
    p.partner.hp = 0;
    p.acid = { value: 1300 };
    for (let i = 0; i < 80 && !p.shark; i++) step();
    assert.ok(p.shark);
    if (dodge) {
      step(Math.round(approachSeconds * 20) - 9);
      step(5, 0, 0);
      world.action(p, { act: 'dodge' });
      step(5);
      assert.ok(distance(p, p.shark) < biteRadius && p.dodge > 0);
    } else step(37, 1, 0);
    assert.equal(p.hp, 100);
    assert.ok(distance(p, p.partner) === 0 && p.partner.hp === 0);
    for (let i = 0; i < 520 && p.depth; i++) step(); // a full canister slows the haul (0.58x)
    assert.ok(!p.swimming && p.z < -165);
    assert.equal(p.acid.value, 1300);
    assert.equal(world.profile(p).acid, undefined);
  }
});

test('entering deep water drops a claim and blocks a new hunt, even at close range', () => {
  const { world, p, step } = crossing();
  step(23);
  const wild = { id: 'darwinylus-3', species: 'darwinylus', cycle: 0 };
  world.wilds.push(wild);
  world.spawn(wild);
  Object.assign(wild, { x: p.x, z: p.z + 1, owner: p.id });
  p.target = p.hunt = wild.id;
  p.haul = [{ id: 'saved', species: 'darwinylus' }];
  step(8);
  assert.ok(p.swimming && !p.hunt && !p.target && !wild.owner);
  world.action(p, { act: 'attack', id: wild.id });
  assert.equal(p.target, null);
  assert.match(p.notice, /shallows/);
  assert.equal(p.haul[0].id, 'saved');
});

test('a reconnect keeps a swimming miner afloat and a lethal bite uses the usual Foreman rescue', () => {
  const { world, p, step } = crossing();
  step(56);
  assert.ok(p.shark);
  const restored = new World(
    structuredClone(world.doc),
    () => world.t * 1000 + 35000,
    () => assert.fail('unexpected bank')
  );
  const q = restored.connect(p.id, p.name, {});
  restored.step();
  assert.ok(q.swimming && distance(p, q) < 0.1 && q.hp === 100 && !q.shark);
  p.hp = 28;
  p.acid = { value: 1300 };
  step(40);
  assert.equal(world.players[p.id], undefined);
  assert.equal(world.doc.rescues[p.id].cause, 'shark');
  assert.equal(world.doc.rescues[p.id].id, p.run);
  assert.equal(world.profile(p).acid, undefined);
});

test('mining rig floats and kicks, returning to a standing pose on shore', () => {
  const miner = makeMiner('swimmer');
  const bones = miner.mesh.skeleton.bones;
  for (let i = 0; i < 12; i++) miner.pose(i * 0.05, 0.05, 3.1, {}, false, 0, 1.65);
  assert.ok(bones[1].rotation.x > 0.9);
  assert.ok(Math.abs(bones[7].rotation.x - bones[12].rotation.x) > 0.2);
  miner.mesh.updateMatrixWorld();
  assert.ok(bones[3].getWorldPosition(new T.Vector3()).y > 1.04);
  miner.pose(1, 0.05, 0, {}, true, 0, 0);
  assert.ok(bones[1].rotation.x < 0.1);
  disposeTree(miner.mesh);
});

test('the fin, strike ring, and one splash share the hit clock and support reduced motion', () => {
  const scene = new T.Scene(),
    draw = sharkSchool(scene).draw;
  const me = { id: 'a', x: 36, z: -150, shark: { x: 36, z: -152, dx: 0, dz: 1, at: 10 } };
  const rings = [],
    splashes = [];
  const render = (t, reduced = false) =>
    draw([me], me, t, 0, reduced, { ring: (...args) => rings.push(args) }, { burst: (p) => splashes.push(p) });
  render(8.2, true);
  const fin = scene.getObjectByName('Cladoselache');
  assert.ok(fin.visible && fin.isSkinnedMesh);
  assert.equal(rings[0][2], biteRadius);
  const start = fin.position.z;
  render(10, true);
  assert.ok(start < fin.position.z && fin.position.z < me.shark.z);
  assert.equal(splashes.length, 0);
  render(10.05);
  render(10.1);
  assert.equal(splashes.length, 1);
  render(12);
  assert.ok(!fin.visible);
  disposeTree(scene);
});
