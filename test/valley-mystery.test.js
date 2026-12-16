import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { newWorld, World } from '../server/valley/world.js';
import { blocked, clearLine, region } from '../server/valley/land.js';
import { caseFiles, caseMissing, caseSites, validCase } from '../server/valley/mystery.js';
import { makeMystery } from '../client/src/valley/mystery.js';
import { disposeTree } from '../client/src/valley/facets.js';

function fixture(save = newWorld(0)) {
  const world = new World(
    save,
    () => 0,
    () => {}
  );
  const join = (id) => world.connect(id, id, { species: 'lamprima', level: 8, bornAt: 1 });
  const p = join('miner');
  const h = world.profile(p);
  function move({ x, z }) {
    Object.assign(p, { x, z, safe: false });
    Object.assign(p.partner, { x: x + 1, z });
  }
  function inspect(site) {
    world.action(p, { act: 'use', id: site.id });
  }
  return { world, p, h, move, inspect, join };
}

test('old saves need no migration and all five leads can be reached during a storm surge', () => {
  assert.ok(validCase({}));
  assert.ok(validCase({ dossier: caseFiles.length, followCase: false }));
  for (const dossier of [-1, 1.2, null, '4', caseFiles.length + 1]) assert.equal(validCase({ dossier }), false);
  assert.equal(validCase({ followCase: 'yes' }), false);
  assert.deepEqual(
    caseFiles.map(({ x, z }) => region(x, z)),
    [0, 1, 5, 7, 3]
  );
  for (const { x, z, name } of caseFiles) {
    assert.equal(blocked(x, z, false, 1.04), false, name);
    assert.ok(clearLine({ x, z: z + 5 }, { x, z }, 1.04), name);
  }
});

test('the county signal shares the compass with ordinary trails and can be paused', () => {
  const { world, p, h } = fixture();
  world.action(p, { act: 'survey', area: 1 });
  world.action(p, { act: 'casefile', follow: true });
  assert.equal(h.route, null);
  assert.equal(world.snapshot(p).guide.id, caseFiles[0].id);
  world.action(p, { act: 'pin', species: 'hallucinochrysa' });
  assert.equal(h.followCase, false);
  world.action(p, { act: 'casefile', follow: true });
  assert.equal(h.pin, null);
  world.action(p, { act: 'casefile', follow: false });
  assert.equal(h.followCase, false);
  world.action(p, { act: 'casefile', follow: 1 });
  assert.equal(h.followCase, false);
});

test('discoveries require the correct site, range, clear sight and a break in the hunt', () => {
  const { p, h, move, inspect } = fixture();
  const first = caseFiles[0];
  move({ x: first.x, z: first.z + 5.1 });
  inspect(first);
  assert.equal(h.dossier, undefined);
  move({ x: first.x, z: first.z - 4.6 });
  inspect(first);
  assert.equal(h.dossier, undefined);
  move(caseFiles[1]);
  inspect(caseFiles[1]);
  assert.equal(h.dossier, undefined);
  move(first);
  p.hunt = 'other';
  inspect(first);
  p.hunt = null;
  p.partner.hp = 0;
  inspect(first);
  assert.equal(h.dossier, undefined);
  p.partner.hp = 1;
  inspect(first);
  inspect(first);
  assert.equal(h.dossier, 1);
});

test('one miner can solve the hidden return line without changing another miner’s trail or the chair ending', () => {
  const { world, p, h, join, move, inspect } = fixture();
  const other = join('other');
  world.action(p, { act: 'casefile', follow: true });
  for (const [index, site] of caseFiles.slice(0, 4).entries()) {
    move(site);
    const snapshot = world.snapshot(p);
    assert.equal(snapshot.guide.id, site.id);
    assert.equal(snapshot.guide.label, 'Field recording');
    assert.deepEqual(
      snapshot.nodes.filter((n) => n.kind === 'case').map((n) => n.id),
      [site.id]
    );
    inspect(site);
    assert.equal(h.dossier, index + 1);
  }
  const last = caseFiles.at(-1);
  move(last);
  inspect(last);
  assert.match(caseMissing(h), /notebook/);
  assert.equal(h.followCase, false);
  h.foundBoot = true;
  assert.match(caseMissing(h), /Cinder Ridge/);
  assert.deepEqual(caseSites(h), []);
  const card = world.doc.nodes.find((n) => n.kind === 'card' && n.area === 7);
  move(card);
  inspect(card);
  assert.equal(caseMissing(h), null);
  move(last);
  inspect(last);
  assert.equal(h.dossier, caseFiles.length);
  assert.equal(!!h.inspector, false);
  assert.deepEqual(caseSites(h), []);
  assert.equal(caseSites(world.profile(other))[0].id, caseFiles[0].id);
  const restored = fixture(JSON.parse(JSON.stringify(world.doc)));
  assert.equal(restored.h.dossier, caseFiles.length);
  const chair = restored.world.doc.nodes.find((n) => n.kind === 'chair');
  restored.move(chair);
  restored.inspect(chair);
  assert.equal(!!restored.h.inspector, false);
});

test('all discovery shots render finite geometry and honor reduced motion and camera release', () => {
  const scene = new T.Scene();
  const draw = makeMystery(scene);
  const camera = new T.PerspectiveCamera(68, 0.52);
  const center = new T.Vector3();
  const view = { reduced: true };
  for (const [index, site] of caseFiles.entries()) {
    const s = { me: 'me', players: [{ ...site, id: 'me' }], home: { dossier: index + 1 }, nodes: [], time: 1 };
    s.nodes = [{ ...site, kind: 'case' }];
    draw(s, view, 0.1, camera, center);
    assert.ok(scene.children.every((o) => !o.visible), 'no equipment at a live signal');
    view.discovery = { index, start: performance.now() };
    draw(s, view, 0.1, camera, center);
    const frame = camera.position.clone();
    assert.ok(frame.distanceTo(center) > 0);
    const group = scene.children[index];
    assert.deepEqual(scene.children.filter((o) => o.visible), [group]);
    s.nodes = [];
    for (const mesh of group.children) assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
    view.discovery.start -= 6500;
    draw(s, view, 0.1, camera, center);
    assert.deepEqual(camera.position, frame);
    view.reduced = false;
    draw(s, view, 0.1, camera, center);
    assert.notDeepEqual(camera.position, frame);
    view.reduced = true;
    view.discovery = null;
    camera.position.set(99, 99, 99);
    draw(s, view, 0.1, camera, center);
    assert.deepEqual(camera.position.toArray(), [99, 99, 99]);
    assert.ok(scene.children.every((o) => !o.visible), 'equipment vanishes when the echo ends');
  }
  disposeTree(scene);
});
