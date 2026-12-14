import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { newWorld, World } from '../server/valley/world.js';
import { Ecology } from '../server/valley/ecology.js';
import { conditions, species } from '../server/valley/catalog.js';
import { makeTerritories } from '../client/src/valley/territories.js';
import { disposeTree } from '../client/src/valley/facets.js';

function visit(id = 'chimerarachne-0', seconds = 100) {
  let ms = seconds * 1000;
  const world = new World(
    newWorld(ms),
    () => ms,
    () => assert.fail('no deposit')
  );
  world.doc.wilds = world.wilds.filter((w) => w.id === id);
  const join = (id) => world.connect(id, id, { species: 'lamprima', level: 8, bornAt: 1 });
  const p = join('miner');
  Object.assign(p, { x: 94, z: 30, safe: false, yaw: -Math.PI / 2 });
  Object.assign(p.partner, { x: 94, z: 31 });
  const tick = (count = 1) => {
    while (count--) {
      ms += 50;
      world.step();
    }
  };
  tick();
  return { world, p, join, tick, w: world.wilds[0], view: () => world.snapshot(p) };
}

test('the den and resident survive a weather change and restart, then another individual inherits the same den', () => {
  const { world, w, p, view } = visit('pulmonoscorpius-1', 810);
  Object.assign(p, { x: -96, z: 80 });
  const den = { ...w.home };
  const original = structuredClone(w.specimen);
  world.sky = conditions(100);
  world.stepWild(w, [p]);
  assert.ok(w.hidden);
  assert.equal(view().wilds.length, 0);
  assert.deepEqual(view().habitats[0], { kind: 'den', ...den, yaw: w.rhythm });
  const restored = new World(structuredClone(world.doc), world.now, () => {});
  const resident = restored.wilds[0];
  restored.stepWild(resident, []);
  assert.ok(!resident.hidden);
  assert.deepEqual(resident.specimen, original);
  assert.deepEqual(resident.home, den);
  restored.retire(resident);
  restored.stepWild(resident, []);
  assert.ok(resident.hidden);
  restored.t = resident.respawn + 1;
  restored.stepWild(resident, []);
  assert.ok(!resident.hidden);
  assert.equal(resident.cycle, 1);
  assert.deepEqual(resident.home, den);
});

test('only the stalked miner gets a warning. A night hunter locks its pounce and cannot follow a dodge', () => {
  for (const dodge of [false, true]) {
    const { world, p, join, tick, w, view } = visit();
    const observer = join('witness');
    Object.assign(observer, { x: 103, z: 30, safe: false });
    assert.equal(view().wilds[0].watching, true);
    assert.ok(!world.snapshot(observer).wilds[0].watching);
    tick(49);
    assert.ok(!w.aim && p.hp === 100);
    tick(1);
    assert.deepEqual(w.aim, { x: 94, z: 30, r: 3.35, pounce: true });
    assert.deepEqual(world.snapshot(observer).wilds[0].aim, w.aim);
    tick(28);
    assert.equal(p.hp, 100);
    assert.ok(w.wind > 0.8 && w.x > 87);
    if (dodge) world.action(p, { act: 'dodge' });
    tick(5);
    assert.equal(p.hp, dodge ? 100 : 78);
    assert.equal(observer.hp, 100);
    assert.ok(!p.hunt && !w.owner && !w.aim);
  }
});

test('sneaking, swimming, camp and a separate hunt interrupt a night stalk. A stale pounce cannot hit on reload', () => {
  const { p, world, w, tick, view } = visit();
  world.action(p, { act: 'move', yaw: p.yaw, x: 0, z: 0, sneak: true });
  tick(3);
  assert.ok(!view().wilds[0].watching);
  for (const field of ['safe', 'swimming', 'hunt', 'duel']) {
    const previous = p[field];
    p[field] = true;
    p.sneaking = false;
    world.moveWild(w, [p], species[w.species]);
    assert.ok(!w.aim && !w.aggro && w.behavior !== 'prowl', field);
    p[field] = previous;
  }
  const ambush = visit();
  ambush.tick(50);
  assert.ok(ambush.w.aim?.pounce);
  const reload = new World(
    structuredClone(ambush.world.doc),
    () => 108000,
    () => {}
  );
  const saved = reload.connect('miner', 'miner');
  reload.step();
  assert.equal(saved.hp, 100);
  assert.ok(!reload.wilds[0].aim);
});

const animal = (species, x) => ({
  id: species + '-1',
  species,
  x,
  z: 0,
  hp: 50,
  home: { x, z: 0 },
  rhythm: 1,
  yaw: 0,
});

test('a close pursuit sheds a casing that feeds a scavenger exactly once without removing a collectible', () => {
  const sky = conditions(810),
    watchers = [{ x: 120, z: 0 }],
    still = () => {};
  const predator = animal('pulmonoscorpius', 101.7),
    prey = animal('hallucinochrysa', 100);
  const scavenger = animal('rhyniella', 101);
  const eco = new Ecology(),
    t = 29 - predator.species.length;
  const pair = [prey, predator];
  eco.survey(pair, watchers, t, sky);
  for (const w of pair) eco.roam(w, t, sky, still);
  eco.finish(t, watchers, sky.sea);
  assert.ok(eco.feeding(predator, t + 5));
  assert.equal(eco.remains(watchers[0], t)[0].kind, 'molt');
  assert.ok(pair.every((w) => !w.owner && w.hp === 50));
  eco.roam(prey, t + 2, sky, still);
  assert.equal(prey.behavior, 'shelter');
  assert.equal(eco.roam(scavenger, t + 2, sky, still), false);
  assert.equal(eco.roam(scavenger, t + 8, sky, still), true);
  assert.ok(eco.feeding(scavenger, t + 9));
  assert.deepEqual(eco.remains(watchers[0], t + 9), []);
  assert.equal(eco.roam(animal('marrella', 101), t + 9, sky, still), false);
});

test('clutch raids depend on incubation, a clear bank and an unclaimed predator', () => {
  const players = [{ x: 119, z: 0 }],
    sky = conditions(810);
  for (const state of ['ripe', 'hatching', 'claimed', 'interrupted']) {
    const eco = new Ecology(),
      thief = animal('chimerarachne', 101);
    eco.sightings.broods.push({ x: 100, z: 0, start: state === 'hatching' ? 8 : 17 });
    if (state === 'claimed') thief.owner = 'miner';
    eco.survey([thief], players, 19, sky);
    if (state === 'interrupted') thief.owner = 'miner';
    eco.roam(thief, 19, sky, () => {});
    assert.equal(eco.sightings.broods.length, state === 'ripe' ? 0 : 1);
    assert.equal(!!eco.feeding(thief, 20), state === 'ripe');
    if (state === 'ripe') assert.equal(eco.remains(players[0], 20)[0].kind, 'shells');
  }
});

test('burrows, empty clutches, moults, worn migration trails and eyes share bounded scenery batches', () => {
  const scene = new T.Scene(),
    render = makeTerritories(scene);
  const me = { x: -96, z: 80 };
  const habitats = ['den', 'shells', 'molt'].map((kind, i) => ({ kind, x: -95 + i, z: 81 }));
  render.begin({ habitats }, me, false);
  const figure = { radius: 1, mesh: new T.Object3D(), mouth: (v) => v.set(-96, 2, 80) };
  render.warn({ aim: { pounce: true }, wind: 0.82 }, figure, true);
  render.end();
  assert.equal(figure.mesh.position.y, 0, 'reduced motion preserves the warning without the jump');
  assert.equal(scene.children.length, 5);
  for (const obj of scene.children) {
    assert.ok(obj.visible && obj.count > 0 && obj.count <= obj.instanceMatrix.count, obj.name);
    assert.ok(obj.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(obj.instanceMatrix.array.every(Number.isFinite));
  }
  render.begin({}, { x: 0, z: 0 }, false);
  render.end();
  assert.ok(scene.children.every((o) => !o.visible));
  disposeTree(scene);
});
