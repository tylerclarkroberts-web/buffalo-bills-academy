import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { conditions, species } from '../server/valley/catalog.js';
import { blocked, deepWater } from '../server/valley/land.js';
import { NaturalHistory, historySites, validNaturalHistory } from '../server/valley/naturalHistory.js';
import { newWorld, World } from '../server/valley/world.js';
import { ROSTER } from '../server/engine/creatures.js';
import { makeNaturalHistory } from '../client/src/valley/naturalHistory.js';
import { disposeTree } from '../client/src/valley/facets.js';

const places = Object.fromEntries(historySites.map((site) => [site.id, site]));
const night = conditions(144);
const rain = conditions(449);
const sky = (id) => id === 'burmaculex' ? rain : night;
const visitor = ({ id, x, z }) => ({
  x, z: z + (id === 'megarachne' ? 12 : 3), yaw: 0, lamp: true, swimming: id === 'cameroceras',
});

test('six sightings and two secrets are reachable, private and outside the catch and Barn rosters', () => {
  const book = new NaturalHistory(), home = {};
  for (const site of historySites) {
    const { id, seconds = 2 } = site;
    const p = visitor(site);
    const weather = sky(id);
    assert.ok(!Object.hasOwn(species, id) && !ROSTER.some((v) => v.id === id));
    assert.ok(!blocked(p.x, p.z, p.swimming, weather.sea), id);
    assert.equal(deepWater(p.x, p.z, weather.sea), p.swimming);
    home.waypoint = { x: site.x, z: site.z };
    for (let k = 0; k < seconds * 20; k++) assert.equal(book.step(p, home, k / 20, weather), undefined);
    assert.deepEqual(book.view(p), { id, at: 0 });
    assert.equal(book.view({ ...p }), undefined);
    assert.ok(book.step(p, home, seconds, weather));
    assert.equal(home.waypoint, null);
    assert.equal(book.step(p, home, seconds + 0.05, weather), undefined);
  }
  assert.deepEqual(home, { waypoint: null, history: historySites.map((site) => site.id) });
  assert.ok(validNaturalHistory(home));
});

test('notes require an uninterrupted look, correct conditions and the first Inspector clue', () => {
  const book = new NaturalHistory();
  for (const [id, weather, patch] of [
    ['megarachne', night, {}],
    ['platyceramus', rain, {}],
    ['burmaculex', night, {}],
    ['cameroceras', night, { swimming: false }],
    ['nursery', conditions(1000), {}],
    ['nursery', night, { lamp: false }],
    ['nursery', night, { yaw: Math.PI }],
    ['nursery', night, { speed: 1 }],
    ['nursery', night, { target: 'bug' }],
  ]) {
    const p = { ...visitor(places[id]), ...patch };
    book.step(p, {}, 0, weather);
    assert.equal(book.view(p), undefined, id);
  }
  const p = visitor(places.nursery), home = {};
  book.step(p, home, 0, night);
  book.step(p, home, 10, night);
  assert.equal(book.view(p).at, 10);
  book.step(p, home, 10.05, night, true);
  assert.equal(book.view(p), undefined);
  assert.deepEqual(home, {});
});

test('old profiles load and invalid or out-of-order field records are rejected', () => {
  assert.ok(validNaturalHistory({}));
  for (const history of ['tracks', ['megarachne'], ['tracks', 'tracks'], ['constructor'], ['arthropleura'], null])
    assert.equal(validNaturalHistory({ history }), false);
});

test('the nursery survives a restart without a jar, an active target, a pack item or a trophy', () => {
  let now = 144000;
  const create = (doc) => new World(doc, () => now, () => assert.fail('wildlife must never be deposited'));
  const w = create(newWorld(now));
  w.doc.wilds = [];
  const p = w.connect('a', 'Watcher', { species: 'lamprima', level: 4, bornAt: 1 });
  Object.assign(p, visitor(places.nursery), { safe: false });
  Object.assign(p.partner, { x: p.x + 1, z: p.z });
  w.action(p, { act: 'attack', id: 'nursery' });
  w.action(p, { act: 'catch', id: 'nursery' });
  for (let i = 0; i < 125; i++) {
    now += 50;
    w.step();
  }
  const s = w.snapshot(p);
  assert.equal(s.history.id, 'nursery');
  assert.deepEqual(s.home.history, ['nursery']);
  assert.deepEqual(s.home.book, []);
  assert.deepEqual(s.haul, []);
  assert.ok(!s.target && !s.hunt);
  const restored = create(structuredClone(w.doc));
  assert.deepEqual(restored.doc.profiles.a.history, ['nursery']);
  assert.equal(restored.history.view(restored.players.a), undefined);
});

test('wildlife rigs share scene disposal and the two reveals yield to movement, cutscenes and reduced motion', () => {
  const scene = new T.Scene(), draw = makeNaturalHistory(scene);
  const camera = new T.PerspectiveCamera(40, 0.58), center = new T.Vector3();
  for (const site of historySites) {
    const me = visitor(site);
    const state = { ...sky(site.id), history: { id: site.id, at: 1 } };
    const look = (p, reduced = false, cut = false) => {
      camera.position.set(0, 0, 0);
      draw(state, p, 4, reduced, false, camera, center, cut);
      return camera.position.length() > 0;
    };
    assert.equal(look(me), !!site.seconds);
    assert.ok(!look(me, true) && !look(me, false, true) && !look({ ...me, speed: 1 }));
    scene.updateMatrixWorld();
    const mesh = scene.getObjectByName(site.name);
    assert.ok(mesh.visible && mesh.isSkinnedMesh);
    assert.equal(mesh.geometry.attributes.position.count, mesh.geometry.attributes.skinIndex.count);
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(mesh.skeleton.bones.every((bone) => bone.matrixWorld.elements.every(Number.isFinite)));
  }
  draw(night, { x: 0, z: 0 }, 0, false, true, camera, center, false);
  assert.ok(scene.children.every((o) => !o.visible));
  assert.equal(scene.children.length, historySites.length);
  let released = 0;
  for (const child of scene.children) child.geometry.addEventListener('dispose', () => released++);
  disposeTree(scene);
  assert.equal(released, historySites.length);
});
