import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, newWorld } from '../server/valley/world.js';
import {
  lampSeconds,
  drainLamp,
  switchLamp,
  leaveSite,
  preyFor,
  timeSlip,
  TimeSlips,
  carrion,
} from '../server/valley/nightShift.js';
import { crossings } from '../server/valley/dinosaurField.js';
import { fieldSounds } from '../client/src/valley/fieldSounds.js';
import { Ecology } from '../server/valley/ecology.js';

function trip() {
  let now = 75000;
  const fighter = { species: 'lamprima', level: 8, bornAt: 1 };
  const boot = (doc) =>
    new World(
      doc,
      () => now,
      () => {}
    );
  const w = boot(newWorld(now));
  const enter = (world, id) => world.connect(id, id, fighter);
  const p = enter(w, 'first');
  const q = enter(w, 'second');
  return {
    p,
    q,
    w,
    enter,
    boot,
    advance: (seconds) => {
      now += seconds * 1000;
      w.clock();
    },
  };
}
test('a lamp runs on server time, charges at the perimeter and cannot be refilled with a packet or reconnect', () => {
  const { p, q, w, enter, boot } = trip();
  w.action(p, { act: 'lamp' });
  assert.ok(p.lamp);
  w.action(p, { act: 'lamp' });
  assert.ok(p.lamp, 'ignore a double tap');
  Object.assign(p, crossings[0], { safe: false, battery: 90 });
  Object.assign(q, crossings[0], { safe: false });
  w.action(p, { act: 'move', x: 0, z: 0, yaw: 1, battery: lampSeconds, lamp: false });
  w.step();
  assert.ok(p.battery < 90 && p.lamp);
  const onlooker = w.snapshot(q).players.find((a) => a.id === p.id);
  assert.ok(onlooker.lamp);
  assert.equal(onlooker.battery, undefined);
  const saved = structuredClone(w.doc);
  const restarted = boot(saved);
  const resumed = enter(restarted, p.id);
  assert.equal(resumed.battery, p.battery);
  assert.equal(resumed.lamp, true);
  assert.match(drainLamp(resumed, 100), /Recharge/);
  assert.equal(resumed.lamp, false);
  assert.equal(resumed.battery, 0);
  switchLamp(resumed, 500, () => {});
  assert.equal(resumed.lamp, false);
  Object.assign(resumed, { x: 0, z: 0 });
  restarted.step();
  assert.equal(resumed.battery, lampSeconds);
  delete saved.runs.first.lamp;
  delete saved.runs.first.battery;
  delete saved.sites;
  const legacy = boot(saved);
  assert.equal(legacy.players.first.battery, lampSeconds);
  assert.equal(legacy.players.first.lamp, false);
  assert.deepEqual(legacy.doc.sites, []);
});
test('another miner sees a temporary anonymous kill site, never the dropped contents or a loot action', () => {
  const { w, p, q, advance, boot, enter } = trip();
  for (const person of [p, q]) Object.assign(person, crossings[0], { safe: false });
  p.haul = [{ id: 'unsafe', species: 'darwinylus' }];
  p.acid = { value: 500 };
  w.leave(p, true, 'rex', 'animal');
  const body = w.snapshot(q).remains.find((v) => v.kind === 'miner');
  assert.ok(body);
  assert.equal(w.players.first, undefined);
  assert.equal(
    w.snapshot(q).nodes.some((v) => v.id === body.id),
    false
  );
  assert.doesNotMatch(JSON.stringify(body), /first|unsafe|darwinylus|acid/);
  assert.deepEqual(boot(structuredClone(w.doc)).doc.sites[0], body);
  const restored = boot(structuredClone(w.doc));
  const witness = enter(restored, q.id);
  assert.equal(restored.snapshot(witness).remains.length, 1);
  Object.assign(q, { x: 0, z: 0, safe: true });
  assert.equal(w.snapshot(q).remains.length, 0);
  advance(361);
  Object.assign(q, crossings[0], { safe: false });
  assert.equal(w.snapshot(q).remains.length, 0);
  w.step();
  assert.ok(!w.doc.sites.some((s) => s.id === body.id));
});
test('invalid remains are discarded on load without losing active miners or exposing extra fields', () => {
  const { w, p, boot, enter } = trip();
  Object.assign(p, crossings[0], { safe: false, battery: 42 });
  const body = leaveSite(w.doc, p, 'miner', w.t, w.sky.sea);
  for (const sites of [{}, [null], 'invalid']) {
    const restored = boot({ ...structuredClone(w.doc), sites });
    assert.deepEqual(restored.doc.sites, []);
    assert.equal(enter(restored, p.id).battery, 42);
    restored.step();
  }
  const saved = structuredClone(w.doc);
  saved.siteNo = 'private';
  saved.sites = [
    null,
    { ...body, id: 'private' },
    { ...body, kind: 'not a site' },
    { ...body, x: '12' },
    { ...body, yaw: null },
    { ...body, until: body.until + 1 },
    { ...body, at: w.t - 360, until: w.t, id: 'miner-' + (w.t - 360) + '-1' },
    { ...body, owner: p.id, haul: ['private'] },
    body,
  ];
  const restored = boot(saved);
  const witness = enter(restored, p.id);
  assert.deepEqual(restored.snapshot(witness).remains, [body]);
  const next = leaveSite(restored.doc, witness, 'miner', restored.t, restored.sky.sea);
  assert.equal(next.id, 'miner-' + w.t + '-2');
});

test('only the latest sixteen live sites survive a restart', () => {
  const { w, boot } = trip();
  const sites = Array.from({ length: 20 }, () => leaveSite(w.doc, crossings[0], 'grazer', w.t, w.sky.sea));
  const restored = boot({ ...structuredClone(w.doc), sites });
  assert.deepEqual(restored.doc.sites, sites.slice(-16));
});

test('carcasses use bounded storage, attract real scavengers and expire without creating pickups', () => {
  const doc = {};
  assert.equal(leaveSite(doc, { x: 0, z: 0 }, 'miner', 10, 0), undefined);
  const land = carrion(60, 0);
  assert.ok(land);
  for (let i = 0; i < 22; i++) leaveSite(doc, land, 'grazer', 30 + i, 0);
  assert.equal(doc.sites.length, 16);
  const ecology = new Ecology();
  ecology.scavenge(doc.sites, 59);
  const site = doc.sites.at(-1);
  assert.ok(ecology.scraps.has(site.id));
  assert.deepEqual(ecology.remains(land, 59), []);
});
test('predators pass over owned, rare, pinned, giant, shiny, watched and boot specimens', () => {
  const a = { ...crossings[0], species: 'tyrannosaurus', yaw: 0 };
  const w = { x: a.x, z: a.z - 1.1, home: a, hp: 40, id: 'bugs', species: 'darwinylus' };
  const p = { x: a.x, z: a.z + 40, id: 'visitor' };
  const bite = () => preyFor(a, [w], [p], () => p, 0);
  assert.equal(bite(), w);
  for (const [key, value] of Object.entries({
    owner: 'miner',
    contest: {},
    shiny: true,
    aim: {},
    boot: true,
    specimen: { giant: true },
    altitude: 3,
  })) {
    w[key] = value;
    assert.equal(bite(), undefined, key);
    delete w[key];
  }
  p.pin = w.species;
  assert.equal(bite(), undefined);
  delete p.pin;
  p.target = w.id;
  assert.equal(bite(), undefined);
  delete p.target;
  p.z = a.z + 9;
  assert.equal(bite(), undefined);
  p.z += 40;
  w.species = 'archaboilus';
  assert.equal(bite(), undefined);
});
test('private field sightings need their real host, have a cooldown and yield to combat', () => {
  const event = new TimeSlips();
  const p = { ...crossings[0], yaw: 0, partner: { hp: 1 } };
  const hat = { ...p, species: 'brontosaurus', id: 'host' };
  assert.equal(timeSlip('hat', p, 100, 0, [], []), undefined);
  assert.equal(timeSlip('hat', p, 100, 0, [hat], []).beast, 'host');
  assert.equal(timeSlip('timecard', p, 100, 0, [], []), undefined);
  const site = { ...p, kind: 'grazer' };
  assert.equal(timeSlip('timecard', p, 100, 0, [], [site]).kind, 'timecard');
  event.step(p, 100, { sea: 0 }, [], [], () => 0);
  event.step(p, 180, { sea: 0 }, [], [], () => 0);
  assert.equal(event.view(p, 180).kind, 'report');
  assert.equal(event.view({ ...p }, 180), undefined);
  assert.equal(event.view(p, 200), undefined);
  event.step(p, 280, { sea: 0 }, [], [], () => 0);
  assert.equal(event.view(p, 280), undefined);
  p.hunt = 'hunt';
  event.step(p, 281, { sea: 0 }, [], [], () => 0);
  assert.equal(event.view(p, 281), undefined);
  p.hunt = null;
  event.step(p, 282, { sea: 0 }, [], [], () => 0);
  event.step(p, 350, { sea: 0 }, [], [], () => 0);
  assert.equal(event.view(p, 350), undefined, 'an interruption cannot reroll a slip');
});
test('field ambience leaves branch sounds to real footfalls and low health gives two pulses', () => {
  const notes = [],
    sounds = fieldSounds(
      (...s) => notes.push(s),
      (...s) => notes.push(s),
      (...s) => notes.push(s)
    );
  const p = { ...crossings[0], yaw: 0, hp: 30 };
  const frame = { wilds: [], dinosaurs: [] };
  sounds.ambient(frame, p, 1, {}, false);
  assert.equal(notes.length, 0);
  const d = { x: p.x + 4, z: p.z, fade: 1, id: 'pack', species: 'velociraptor' };
  sounds.ambient({ ...frame, dinosaurs: [d] }, p, 2, { animals: [{ ...d, x: d.x - 0.5 }] }, false);
  assert.equal(notes.length, 0, 'no independent swish or impact between steps');
  sounds.effects(frame, p, 3, {});
  assert.equal(notes.length, 2);
  sounds.effects(frame, p, 3.1, {});
  assert.equal(notes.length, 2);
});
