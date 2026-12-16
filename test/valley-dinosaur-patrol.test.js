import test from 'node:test';
import assert from 'node:assert/strict';
import { conditions } from '../server/valley/catalog.js';
import { clearLine, distance, pond, waterDepth } from '../server/valley/land.js';
import { dinosaurTrails, riverTrails } from '../server/valley/dinosaurTrails.js';
import { crossings, dinosaurs, isPredator, predator, validDinosaurLog } from '../server/valley/dinosaurField.js';
import { DinosaurVisits, rollDinosaur } from '../server/valley/dinosaurs.js';

const sea = conditions(1290).sea;
const herbivores = Object.keys(dinosaurs).filter((id) => !isPredator(id));
const miner = ({ x, z }) => ({ x, z, hp: 100, yaw: 0, running: true });
const face = (p, animal) => Math.atan2(animal.x - p.x, p.z - animal.z);
const noBite = () => assert.fail('A grazing animal sent someone to the office');

test('the local predator roll divides equally among hunters and preserves all seven grazers', () => {
  for (const chance of [0.06, 0.3, 0.6]) {
    const rolls = Array.from({ length: 3500 }, (_, i) => rollDinosaur((i + 0.5) / 3500, true, chance));
    for (const hunter of Object.keys(dinosaurs).filter(isPredator))
      assert.equal(rolls.filter((id) => id === hunter).length, Math.round(700 * chance));
    assert.equal(rollDinosaur(chance * 0.9, false, chance), 'velociraptor');
    for (const id of herbivores) assert.equal(rolls.filter((v) => v === id).length, Math.round(500 * (1 - chance)));
    assert.equal(rollDinosaur(0, true, chance), predator);
    assert.equal(rollDinosaur(chance, true, chance), herbivores[0]);
  }
});

test('shared visits get riskier with distance, including shoreline-only encounters', (t) => {
  t.mock.method(Math, 'random', () => 0.19);
  function visit(area, ...places) {
    const visits = new DinosaurVisits();
    visits.due.set(area, 1);
    visits.schedule(places.map(miner), 2);
    return visits.visits.get(area)?.species;
  }
  assert.ok(herbivores.includes(visit(1, crossings[1])));
  assert.ok(isPredator(visit(5, crossings[5])));
  const near = { x: 84, z: 94 },
    far = { x: 270, z: 225 };
  assert.ok(isPredator(visit(1, far)));
  assert.ok(herbivores.includes(visit(1, near, far)));
  assert.ok(herbivores.includes(visit(1, far, near)));
  assert.equal(visit(1, { x: 96, z: 305 }), undefined);
  assert.equal(visit(6, riverTrails[6][1]), 'spinosaurus');
});

test('the visit clock waits for a nearby miner, an unoccupied entrance and a regional cooldown', (t) => {
  t.mock.method(Math, 'random', () => 0.5);
  const visits = new DinosaurVisits();
  const { points } = dinosaurTrails[0];
  const a = miner(points[0]);
  const b = miner(points.at(-1));
  visits.schedule([miner({ x: 0, z: 4 }), miner({ x: -420, z: 420 }), { ...a, duel: 'other' }, { ...b, hp: 0 }], 0);
  assert.equal(visits.due.size, 0);
  visits.schedule([a, b], 2);
  const when = visits.due.get(0);
  assert.ok(when >= 67 && when <= 162);
  visits.schedule([a], when - 2);
  assert.equal(visits.visits.size, 0, 'early');
  visits.schedule([a, b], when);
  assert.equal(visits.visits.size, 0, 'both entrances occupied');
  visits.schedule([a], when + 2);
  const animal = visits.visits.get(0);
  assert.equal(distance(animal, points.at(-1)), 0);
  assert.ok(herbivores.includes(animal.species));
  assert.equal(visits.view(a, animal.start)[0].fade, 0);
  assert.equal(visits.view(a, animal.start + 2)[0].fade, 1);
  assert.equal(visits.view(b, animal.start + 2)[0].id, animal.id);
  assert.equal(visits.view(miner({ x: -420, z: 420 }), animal.start + 2).length, 0);
  const next = visits.due.get(0);
  assert.ok(next >= animal.start + 250 && next <= animal.start + 420);
  visits.tick([b], next - 2, 0.05, sea, () => ({}));
  assert.equal(visits.visits.get(0), animal, 'still watched by the second miner');
  assert.equal(visits.view(b, next)[0].fade, 1);
  visits.tick([], next + 7, 0.05, sea);
  visits.schedule([], next);
  assert.equal(visits.visits.size, 0, 'no one in this region');
  visits.schedule([b], next + 10);
  const later = visits.visits.get(0);
  assert.notEqual(later.id, animal.id);
  assert.equal(distance(later, points[0]), 0);
});

test('grazers finish every path in both directions at peak tide and depart after the last waypoint', () => {
  for (const { area, points } of dinosaurTrails) {
    for (const species of herbivores) {
      for (const reverse of [false, true]) {
        const visits = new DinosaurVisits();
        const a = visits.arrive(area, species, 0, reverse);
        const route = reverse ? [...points].reverse() : points;
        assert.equal(distance(a, route[0]), 0);
        let stops = 0,
          leaving = false;
        for (let frame = 1; frame <= 4000 && visits.visits.size; frame++) {
          const previous = a.mode;
          const time = frame / 20;
          visits.tick([], time, 0.05, sea);
          if (!visits.visits.size) break;
          if (a.mode === 'leave') {
            if (!leaving) assert.ok(distance(a, route.at(-1)) < 0.25, species + ' left early in area ' + area);
            leaving = true;
            const { fade } = visits.view(route.at(-1), time)[0];
            assert.equal(fade, 1);
          } else {
            assert.ok(!pond(a.x, a.z, sea));
            if (a.mode === 'graze' && previous === 'walk') {
              assert.ok(distance(a, route[++stops]) < 0.25);
            }
          }
        }
        assert.equal(stops, route.length - 2);
        assert.ok(leaving, species + ' did not depart in area ' + area);
        assert.equal(visits.visits.size, 0);
        assert.deepEqual(visits.view(route.at(-1), 200), []);
      }
    }
  }
});

test('Spinosaurus swims each fishing ground from either end at both tide extremes', () => {
  for (const { area } of dinosaurTrails) {
    if (!riverTrails[area]) continue;
    for (const reverse of [true, false]) {
      for (const tide of [sea, -0.98]) {
        const marker = riverTrails[area][1];
        assert.ok(waterDepth(marker.x, marker.z, tide) > 1.1, 'dry fishing marker in area ' + area);
        const visits = new DinosaurVisits();
        const a = visits.arrive(area, 'spinosaurus', 0, reverse);
        let water = 0,
          land = 0;
        for (let i = 1; i < 2000 && a.mode !== 'leave'; i++) {
          visits.tick([], i / 20, 0.05, tide);
          if (a.swimming) water++;
          else land++;
        }
        assert.ok(water > 60 && land > 60);
        assert.equal(a.mode, 'leave', 'stuck in area ' + area);
        assert.ok(distance(a, a.route.at(-1)) < 0.25);
      }
    }
  }
});

test('a passing grazer warns before hurting miners and only uninterrupted observers earn one journal entry', () => {
  const visits = new DinosaurVisits();
  const species = 'triceratops';
  const a = visits.arrive(0, species, 0);
  const watcher = miner(a.route[1]);
  const behind = miner({ x: -192, z: 230 });
  assert.ok(!clearLine(behind, a, sea));
  const runner = miner(a);
  a.herd = []; // Isolate the sight line to the lead animal.
  const people = [watcher, behind, runner];
  const logs = new Map(people.map((p) => [p, {}]));
  const notes = [];
  const tick = (frame, away = false) => {
    watcher.yaw = face(watcher, a) + (away ? Math.PI : 0);
    behind.yaw = face(behind, a);
    Object.assign(runner, { x: a.x, z: a.z, yaw: a.yaw + Math.PI });
    visits.tick(
      people,
      frame / 20,
      0.05,
      sea,
      (p) => logs.get(p),
      noBite,
      (p, text) => notes.push({ p, text })
    );
  };
  for (let i = 0; i <= 40; i++) tick(i, i === 20);
  assert.equal(logs.get(watcher).dinosaurLog, undefined);
  assert.equal(logs.get(behind).dinosaurLog, undefined);
  for (let i = 41; i <= 95; i++) tick(i);
  assert.deepEqual(logs.get(watcher).dinosaurLog, [species]);
  assert.ok(validDinosaurLog(logs.get(watcher).dinosaurLog));
  assert.equal(notes.filter(({ p, text }) => p === watcher && text.includes(dinosaurs[species].name)).length, 1);
  for (const p of people) {
    assert.equal(p.hp, 100);
    assert.equal(visits.hunting(p), p === runner, 'only crowding the animal triggers a warning');
  }
});
