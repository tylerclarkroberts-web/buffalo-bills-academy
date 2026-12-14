import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { World, newWorld } from '../server/valley/world.js';
import { clearLine, blocked, region, distance } from '../server/valley/land.js';
import { lavaDistance } from '../server/valley/lava.js';
import { canReply, fieldReward, traces, nearestPass, validTraces } from '../server/valley/traces.js';
import {
  individual,
  appearance,
  sizeName,
  validSpecimen,
  validCollection,
  rememberSpecimen,
  exhibits,
} from '../server/valley/expedition.js';
import { makeDeepTime } from '../client/src/valley/deepTime.js';
import { makeBug } from '../client/src/valley/figures.js';
import { disposeTree } from '../client/src/valley/facets.js';

function trip(save = newWorld(0)) {
  const world = new World(
    save,
    () => 1020000,
    () => 'Home'
  );
  const join = (id) => world.connect(id, id, { species: 'lamprima', bornAt: 1, level: 8 });
  const p = join('hunter'),
    h = world.profile(p);
  const act = (act, params) => world.action(p, { act, ...params });
  return { world, p, h, join, act };
}

test('each regional trace is reachable at flood, private, single-use and guarded against remote and combat use', () => {
  const { world, p, h, join, act } = trip();
  const other = join('observer');
  for (const n of traces) {
    assert.equal(region(n.x, n.z), n.area);
    assert.ok(!blocked(n.x, n.z, false, 1.04) && lavaDistance(n.x, n.z) > 5);
    const read = () => act('use', { id: n.id });
    read();
    assert.equal(h.traces?.length || 0, n.area);
    Object.assign(p, { x: n.x, z: n.z + 2, safe: false, hunt: 'busy' });
    assert.ok(clearLine(n, p, 1.04));
    read();
    assert.equal(h.traces?.length || 0, n.area);
    p.hunt = null;
    act('waypoint', n);
    assert.ok(h.waypoint);
    read();
    read();
    assert.equal(h.waypoint, null);
    assert.equal(h.traces.length, n.area + 1);
    assert.ok(!world.snapshot(p).nodes.some((a) => a.id === n.id));
    Object.assign(other, { x: n.x, z: n.z });
    assert.ok(world.snapshot(other).nodes.some((a) => a.id === n.id));
  }
  assert.equal(world.profile(other).traces, undefined);
  assert.equal(h.dossier, undefined);
  assert.equal(h.book.length, 0);
  const back = trip(structuredClone(world.doc));
  assert.deepEqual(back.h.traces, h.traces);
  assert.equal(back.h.reply, undefined);
});

test('camp radio reply needs the missing notes and the first echo. Only a full manifest unlocks Ghost canvas', () => {
  const { h, p, act } = trip();
  const answer = (tones = 'LHL') => act('reply', { tones });
  h.traces = [0, 1, 2];
  answer();
  assert.equal(h.reply, undefined);
  h.dossier = 1;
  assert.ok(canReply(h));
  p.safe = false;
  answer();
  p.safe = true;
  answer('HLH');
  assert.equal(h.reply, undefined);
  answer();
  assert.ok(h.reply);
  act('canvas', { color: 4 });
  assert.notEqual(h.canvas, 4);
  h.traces = traces.map((n) => n.area);
  act('canvas', { color: 4 });
  assert.ok(fieldReward(h) && validTraces(h) && validCollection(h));
  assert.equal(h.canvas, 4);
  for (const invalid of [null, {}, [0, 0, 0], [7, 8], ['1'], [-1]])
    assert.equal(validTraces({ traces: invalid }), false);
  assert.equal(validTraces({ reply: true }), false);
});

test('field codes, pattern and size outlive inspection and collection, public displays never reveal owner data', () => {
  const { h, world, p } = trip();
  const sizes = new Set(),
    marks = new Set();
  for (let i = 0; i < 16384; i++) {
    const a = individual('darwinylus', 'field' + i);
    sizes.add(sizeName(a));
    if (a.mark) marks.add(a.mark);
    assert.match(a.code, /^[A-Z0-9]{5}$/);
    assert.ok(validSpecimen({ ...a, caught: 1, discoverer: 'A', area: 0 }));
  }
  assert.equal(marks.size, 9);
  assert.equal(sizes.size, 5);
  const w = world.wilds[0];
  world.spawn(w);
  assert.equal(rememberSpecimen(h, w), true);
  const a = h.sightings[w.species];
  assert.ok(validCollection(h));
  assert.equal(rememberSpecimen(h, { ...w, specimen: { ...w.specimen, cm: 1 } }), false);
  assert.equal(a.code, w.specimen.code);
  h.records = { [w.species]: { ...w.specimen, discoverer: p.name, caught: 1, area: 0 } };
  h.book.push(w.species);
  const display = exhibits(h)[0].specimen;
  assert.equal(display.code, a.code);
  assert.equal(display.discoverer, undefined);
  assert.equal(display.caught, undefined);
  assert.equal(display.cm, w.specimen.cm);
  assert.equal(appearance(display).code, a.code);
  const restored = trip(structuredClone(world.doc));
  assert.deepEqual(restored.h.sightings, h.sightings);
});

test('bind-space patterns alter the coat without detaching a limb or changing the skeleton', () => {
  const hashes = new Set();
  let plain;
  for (const mark of [
    undefined,
    'Tiger bars',
    'Porcelain spots',
    'Jade stripes',
    'Ember rings',
    'Moon veins',
    'Split shell',
  ]) {
    const bug = makeBug({ species: 'darwinylus', specimen: { mark, scale: 190, code: 'SALT7' } }, true);
    const { color, skinIndex, position } = bug.mesh.geometry.attributes;
    assert.equal(position.count, color.count);
    if (!plain) plain = skinIndex.array;
    assert.deepEqual(skinIndex.array, plain);
    hashes.add(color.array.reduce((a, b) => a + b, 0).toFixed(2));
    disposeTree(bug.mesh);
  }
  assert.equal(hashes.size, 7);
});

test('shared sky crossings and ground landmarks use bounded reusable meshes and respect reduced motion', () => {
  const scene = new T.Scene(),
    time = makeDeepTime(scene);
  const p = { x: 0, z: 0 };
  assert.equal(nearestPass(0, p), undefined);
  assert.equal(nearestPass(92, p).gap, 0);
  for (const n of traces) time.update(0, n, false, false, false);
  assert.equal(scene.children.length, 8);
  for (const mesh of scene.children) assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
  time.update(92, p, false, false, false);
  const wing = scene.children.find((o) => o.isSkinnedMesh && o.visible && distance(o.position, p) < 10);
  assert.ok(wing && distance(wing.position, p) < 10);
  const angle = wing.skeleton.bones[1].rotation.z;
  time.update(92.4, p, false, false, false);
  assert.notEqual(wing.skeleton.bones[1].rotation.z, angle);
  time.update(92.5, p, true, true, true);
  assert.ok(scene.children.every((m) => !m.visible || !m.isSkinnedMesh));
  for (let i = 0; i < 500; i++) time.update(i, p, false, false, false);
  assert.ok(scene.children.length <= 17);
  disposeTree(scene);
});
