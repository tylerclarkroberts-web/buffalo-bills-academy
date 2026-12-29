import { test } from 'node:test';
import { approach, sentryCurl } from '../client/src/valley/inspector.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { ROSTER } from '../server/engine/creatures.js';
import { varietyFor } from '../server/engine/variety.js';
import { species, furniture } from '../server/valley/catalog.js';
import { flightProfile } from '../server/valley/flight.js';
import { plots } from '../server/valley/land.js';
import { makeBug, makeMiner } from '../client/src/valley/figures.js';
import { makeLandscape } from '../client/src/valley/landscape.js';
import { arrivalFrame, duration, impact, landing, makeArrival, vista } from '../client/src/valley/arrival.js';
import { makeCamp } from '../client/src/valley/camp.js';
import { disposeTree } from '../client/src/valley/facets.js';

const hash = (attribute) => createHash('sha256').update(attribute.array).digest('hex');

function check(figure, name) {
  const { mesh, height } = figure;
  assert.ok(mesh.isSkinnedMesh && mesh.skeleton.bones.length > 2, name);
  assert.ok(height > 0 && Number.isFinite(height), name);
  const a = mesh.geometry.attributes;
  assert.ok(a.position.count / 3 <= 6000, name);
  for (const att of Object.values(a)) {
    assert.equal(att.count, a.position.count, name);
    assert.ok(att.array.every(Number.isFinite), name);
  }
  assert.ok(
    a.skinIndex.array.every((i) => i < mesh.skeleton.bones.length),
    name
  );
  figure.pose(1.8, 0.05, 6, { hp: 80, attack: 0.3, hurt: 0.06, guard: 0.18 }, false);
  mesh.updateMatrixWorld();
  mesh.skeleton.update();
  assert.ok(mesh.skeleton.boneMatrices.every(Number.isFinite), name);
  assert.ok(
    mesh.skeleton.bones.some((b) => Math.abs(b.rotation.x) + Math.abs(b.rotation.y) > 0),
    name
  );
  disposeTree(mesh);
}

test('every Barn species has a posed 3D companion, and every Valley encounter has its own shape', () => {
  check(makeMiner('test'), 'miner');
  for (const { id } of ROSTER) check(makeBug({ species: id }), id);
  const geometries = new Set();
  for (const id of Object.keys(species)) {
    const figure = makeBug({ species: id }, true);
    geometries.add(hash(figure.mesh.geometry.attributes.position));
    check(figure, id);
  }
  assert.equal(geometries.size, Object.keys(species).length);
});

test('outer valley species keep their anatomy, motion preferences and Barn upgrades', () => {
  const ids = Object.keys(species).filter((id) => species[id].area >= 4);
  assert.equal(ids.length, 28);
  for (const id of ids) {
    const rig = makeBug({ species: id }, true);
    const { mesh } = rig;
    assert.equal(rig.airborne, ['mazothairos', 'cascoplecia', 'jeholopsyche', 'meganeuropsis', 'clatrotitan', 'coxoplectoptera'].includes(id), id);
    assert.equal(rig.swimmer, ['aegirocassis', 'pambdelurion', 'hurdia', 'hibbertopterus'].includes(id), id);
    const pose = (time, reduced, state = {}) => {
      rig.pose(time, 0.05, 0, { hp: 100, ...state }, reduced);
      mesh.updateMatrixWorld();
      mesh.skeleton.update();
      assert.ok(mesh.skeleton.boneMatrices.every(Number.isFinite), id);
      return mesh.skeleton.bones.slice(1).map((b) => b.matrix.toArray());
    };
    // A breathing root alone would move every vertex but leave the limbs rigid.
    assert.notDeepEqual(pose(0.25, false), pose(0.71, false), id + ' articulated idle');
    assert.deepEqual(pose(1, true), pose(1.72, true), id + ' reduced idle');
    pose(2, false, { wind: 0.92 });
    pose(2.2, false, { attack: 0.31 });
    const shiny = makeBug({ species: id, shiny: true });
    assert.notEqual(hash(mesh.geometry.attributes.color), hash(shiny.mesh.geometry.attributes.color), id);
    check(shiny, id);
    check(makeBug({ species: id, evo: 1, style: { variety: { ...varietyFor('test', id), base: 'tracks' } } }), id);
    check(makeBug({ species: id, evo: 2 }), id);
    disposeTree(mesh);
  }
});

test('walking beetles plant opposing tripods and carry each foot forward on its return', () => {
  const rig = makeBug({ species: 'lamprima', id: 'b' }, true);
  const { mesh } = rig;
  // The six hip pivots and the tarsus at the end of each shin in the rest pose.
  const feet = mesh.skeleton.bones
    .filter((b) => Math.abs(b.userData.pivot.x) === 0.17)
    .map((hip) => {
      const shin = hip.children[0];
      const { x, z } = hip.userData.pivot;
      const place = (0.32 - z) / 0.69;
      const toe = new THREE.Vector3(
        Math.sign(x) * (0.85 + 0.11 * Math.sin(place * Math.PI)),
        0.055,
        z + 0.57 - place * 1.16
      );
      return { shin, local: toe.sub(shin.userData.pivot), low: Infinity, high: -Infinity, last: null, contacts: 0 };
    });
  assert.equal(feet.length, 6);
  for (let i = 0; i < 90; i++) {
    mesh.position.z = (i * 2.1) / 60;
    rig.pose(i / 60, 1 / 60, 2.1, { hp: 20 }, false);
    mesh.updateMatrixWorld();
    let planted = 0;
    for (const foot of feet) {
      const toe = foot.local.clone().applyMatrix4(foot.shin.matrixWorld);
      foot.low = Math.min(foot.low, toe.y);
      foot.high = Math.max(foot.high, toe.y);
      if (toe.y < 0.056) {
        planted++;
        if (foot.last && Math.abs(foot.last.z - toe.z) < 0.002) foot.contacts++;
        foot.last = toe;
      } else foot.last = null;
    }
    assert.ok(planted >= 3);
  }
  for (const foot of feet) {
    assert.ok(foot.low > 0.05 && foot.high > 0.2, 'leg lifts clear of the substrate');
    assert.ok(foot.contacts > 20, 'foot stays planted in world space as the beetle advances');
  }
  disposeTree(mesh);
});

test('partners brace before contact, wild bugs recoil, and reduced motion keeps the attack cue', () => {
  for (const reduced of [false, true]) {
    for (const wild of [false, true]) {
      const rig = makeBug({ species: 'pulmonoscorpius' }, wild);
      const body = rig.mesh.skeleton.bones[0];
      const pose = (state) => {
        rig.pose(1.5, 1 / 60, 0, { hp: 80, ...state }, reduced);
        return body.position.z;
      };
      const ready = pose(wild ? { wind: 0.92 } : { swing: { id: 'rival' }, attack: 0.33 });
      const strike = pose({ attack: wild ? 0.42 : 0.23 });
      const settle = pose({ attack: 0.03 });
      assert.ok(ready < -0.04 && strike > 0.1 && settle < 0.01);
      assert.ok(pose({ hurt: 0.3 }) < 0);
      disposeTree(rig.mesh);
    }
  }
});

test('a lacewing settles its wings to feed, takes off, and holds a steady hover under reduced motion', () => {
  const rig = makeBug({ species: 'kalligramma' }, true);
  const root = rig.mesh.skeleton.bones[0];
  const wings = root.children.filter((b) => Math.abs(b.userData.pivot.x) === 0.13);
  assert.equal(wings.length, 4);
  const pose = (t, reduced, behavior) => {
    rig.pose(t, 0.05, 0, { hp: 80, behavior }, reduced);
    return wings.map((w) => w.rotation.z);
  };
  assert.notDeepEqual(pose(0, false), pose(0.05, false));
  const hover = root.position.y;
  pose(0.1, false, 'feed');
  assert.ok(wings.every((w) => Math.abs(w.rotation.y) > 0.1 && Math.abs(w.rotation.y) < 0.8));
  for (let i = 2; i <= 20; i++) pose(i / 20, false, 'feed');
  assert.ok(hover - root.position.y > 0.6);
  assert.ok(wings.every((w) => Math.abs(w.rotation.y) > 0.9));
  assert.deepEqual(pose(2, true), pose(3, true));
  assert.ok(root.position.y > 1.2);
  disposeTree(rig.mesh);
});

test('live flyers bank into turns and pitch through dives without doubling the server height', () => {
  for (const id of Object.keys(species)) {
    const rig = makeBug({ species: id, altitude: 0 }, true);
    const { mesh } = rig;
    assert.equal(rig.airborne, !!flightProfile(id), id);
    if (rig.airborne) {
      const body = mesh.skeleton.bones[0];
      const pose = (altitude, bank, climb, reduced = false) => {
        for (let i = 0; i < 8; i++) rig.pose(i / 20, 0.05, 5, { hp: 30, altitude, bank, climb }, reduced);
        mesh.updateMatrixWorld();
        mesh.skeleton.update();
        assert.ok(mesh.skeleton.boneMatrices.every(Number.isFinite), id);
        return body.rotation.clone();
      };
      const rest = body.position.y;
      const up = pose(4, 0.52, 5);
      assert.ok(up.z > 0.3 && up.x < 0, id + ' climbs right');
      assert.ok(Math.abs(body.position.y - rest) < 0.15, id + ' leaves elevation to the scene');
      const down = pose(3, -0.52, -6);
      assert.ok(down.z < -0.3 && down.x > 0.3, id + ' dives left');
      assert.deepEqual(pose(4, 0.52, 5, true), pose(3, -0.52, -6, true), id + ' steady under reduced motion');
      pose(0, 0, 0, true);
      assert.equal(body.rotation.z, 0, id + ' legs down, bank neutral');
    }
    disposeTree(mesh);
  }
});

test('pollen beetles lift the hard wing covers before unfolding the beating hindwings', () => {
  const { mesh, pose } = makeBug({ species: 'darwinylus', altitude: 0 }, true);
  const thorax = mesh.skeleton.bones[0];
  const covers = thorax.children.filter((b) => Math.abs(b.userData.pivot.x) === 0.21);
  const folded = thorax.children.filter((b) => Math.abs(b.userData.pivot.x) === 0.18);
  assert.equal(covers.length, 2);
  assert.equal(folded.length, 2);
  const at = (altitude) => pose(1, 1 / 60, 2, { hp: 40, altitude }, false);
  at(0.1);
  assert.ok(covers.every((b) => b.rotation.x > 0.25));
  assert.ok(folded.every((b) => b.scale.x < 0.01));
  at(2.3);
  assert.ok(covers.every((b) => b.rotation.x > 0.8));
  assert.ok(folded.every((b) => b.scale.x === 1));
  const beat = folded[0].rotation.z;
  at(2.3);
  assert.notEqual(folded[0].rotation.z, beat);
  at(0);
  assert.ok(covers.every((b) => b.rotation.x === 0));
  assert.ok(folded.every((b) => b.scale.x < 0.01));
  disposeTree(mesh);
});

test('the shiny palette, evolution and botched Stage II bases survive the trip', () => {
  const id = 'hallucinochrysa',
    variety = varietyFor('test', id);
  const signatures = new Set(),
    tints = new Set();
  for (const state of [
    {},
    { shiny: true },
    { evo: 2, style: { botched: 'haywire' } },
    ...['rotor', 'wheels', 'tracks', 'slug'].map((base) => ({ evo: 1, style: { botched: true, variety: { ...variety, base } } })),
  ]) {
    const figure = makeBug({ species: id, ...state });
    signatures.add(hash(figure.mesh.geometry.attributes.position));
    tints.add(hash(figure.mesh.geometry.attributes.color));
    check(figure, id);
  }
  assert.equal(signatures.size, 6);
  assert.equal(tints.size, 7);
});

test('camp kit and nearby scenery stay finite across biomes and release discarded ground', () => {
  const scene = new THREE.Scene(),
    landscape = makeLandscape(scene),
    camp = makeCamp(scene);
  const base = plots[0];
  const layout = Object.keys(furniture).map((kind, i) => ({ kind, x: base.x + i, z: base.z, yaw: i }));
  const nodes = ['card', 'chair', 'relic', 'case', 'fiber', 'wood'].map((kind, i) => ({
    kind,
    id: kind,
    x: base.x + i,
    z: base.z + 8,
  }));
  camp.update({ plots: [{ ...base, id: 'me', layout }], nodes }, base, null, 1);
  for (const node of nodes) {
    const mesh = scene.children.find((o) => o.position.x === node.x && o.position.z === node.z);
    assert.ok(mesh?.geometry.attributes.position.count > 0, node.kind);
  }
  landscape(0, 0, 0, 0.5, 'clear', false, false);
  let released = 0;
  for (const child of scene.children) child.geometry?.addEventListener('dispose', () => released++);
  for (const [x, z] of [
    [-177, 118],
    [211, 147],
    [-322, -220],
    [212, -220],
  ]) {
    landscape(x, z, 30, 0, 'rain', true, true);
    assert.ok(scene.children.length < 180);
  }
  assert.ok(released > 0);
  const water = scene.children.filter((o) => o.geometry?.userData.wet);
  let foundSpring = false;
  for (const tile of water) {
    const { froth, position } = tile.geometry.attributes;
    assert.equal(froth.count, position.count);
    assert.ok(froth.array.every((n) => n >= 0 && n <= 1));
    if (froth.array.some((n) => n > 0.5)) foundSpring = true;
    assert.equal(tile.children[0].material.uniforms.clock.value, 0, 'reduced motion stills the spring');
  }
  assert.ok(foundSpring, 'foam on the surface at Red Gorge');
  for (const child of scene.children) {
    if (child.geometry) assert.ok(child.geometry.attributes.position.array.every(Number.isFinite));
  }
  camp.dispose();
  disposeTree(scene);
});

test('trail clues and bait have eight reusable shapes and point along the game bearing on hills', () => {
  const scene = new THREE.Scene();
  const camp = makeCamp(scene);
  const me = { x: 176, z: -221 };
  const nodes = [
    ...['prints', 'molt', 'feeding', 'nest', 'brush'].map((clue) => ({ kind: 'sign', clue })),
    ...['pollen', 'sap', 'brine'].map((bait) => ({ kind: 'bait', bait })),
  ].map((node, i) => ({ ...node, id: i, x: me.x + i, z: me.z, yaw: i * 0.57 }));
  const draw = (nodes) => {
    camp.update({ nodes, plots: [] }, me, null, 2);
    return scene.children.filter((obj) => obj.isMesh && obj.name !== 'Inspector');
  };
  const objects = draw(nodes);
  assert.equal(objects.length, nodes.length);
  const forms = new Set();
  for (const [i, obj] of objects.entries()) {
    const { position, color } = obj.geometry.attributes;
    assert.ok(position.count > 0 && position.count < 3000);
    assert.ok(position.array.every(Number.isFinite) && color.array.every(Number.isFinite));
    forms.add(hash(position));
    if (nodes[i].kind === 'sign') {
      const direction = obj.getWorldDirection(new THREE.Vector3());
      direction.y = 0;
      const { yaw } = nodes[i];
      assert.ok(direction.normalize().distanceTo(new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw))) < 1e-6);
    }
  }
  assert.equal(forms.size, nodes.length);
  const first = objects[0].geometry;
  const [same] = draw([{ ...nodes[0], yaw: Math.PI / 2 }]);
  assert.equal(same.geometry, first);
  assert.ok(same.getWorldDirection(new THREE.Vector3()).x > 0.7);
  assert.equal(draw([]).length, 0);
  let freed = 0;
  for (const { geometry } of objects) geometry.addEventListener('dispose', () => freed++);
  camp.dispose();
  assert.equal(freed, nodes.length);
  disposeTree(scene);
});

test('sneaking lowers the pack and bends the knees without sinking the boots, even in shallows', () => {
  for (const reduced of [false, true])
    for (const depth of [0, 0.6]) {
      const rig = makeMiner('Ada');
      const feet = rig.mesh.skeleton.bones.filter((b) => b.userData.pivot.y === 0.15);
      const position = (b) => b.getWorldPosition(new THREE.Vector3());
      function pose(i, sneaking, speed = 0) {
        rig.pose(i / 60, 1 / 60, speed, { hp: 100, sneaking }, reduced, 0, depth);
        rig.mesh.updateMatrixWorld();
        return position(rig.pack);
      }
      const high = pose(0, false);
      for (let i = 1; i <= 45; i++) pose(i, true);
      const low = pose(46, true);
      assert.ok(high.y - low.y > 0.075);
      assert.ok(low.z - high.z > 0.1);
      assert.ok(feet.every((f) => f.parent.rotation.x > 0.95));
      if (reduced) assert.deepEqual(low, pose(180, true));
      let lift = 0;
      for (let i = 0; i < 90; i++) {
        pose(i + 181, true, 2.3);
        const heights = feet.map((f) => position(f).y);
        const planted = Math.min(...heights);
        assert.ok(planted > 0.11 && planted < 0.18);
        lift = Math.max(lift, ...heights);
      }
      assert.ok(lift > (depth ? 0.32 : 0.19));
      disposeTree(rig.mesh);
    }
});

test('walking, running and wading articulate the boots and arms through a full cycle', () => {
  for (const [speed, running, depth] of [
    [4.8, false, 0],
    [10.5, true, 0],
    [3, false, 0.48],
  ]) {
    const rig = makeMiner('Ada');
    const feet = rig.mesh.skeleton.bones.filter((b) => b.userData.pivot.y === 0.15);
    const elbows = rig.mesh.skeleton.bones.filter((b) => b.userData.pivot.y === 1.03);
    assert.equal(feet.length, 2);
    assert.equal(elbows.length, 2);
    const heights = [];
    for (let frame = 0; frame < 120; frame++) {
      rig.pose(frame / 60, 1 / 60, speed, { running, hp: 100 }, false, 0, depth);
      rig.mesh.updateMatrixWorld();
      rig.mesh.skeleton.update();
      assert.ok(rig.mesh.skeleton.boneMatrices.every(Number.isFinite));
      heights.push(feet[0].getWorldPosition(new THREE.Vector3()).y);
    }
    assert.ok(Math.min(...heights) > 0.11, 'the boot stays at ground level during contact');
    assert.ok(Math.max(...heights) > (running || depth ? 0.33 : 0.22), 'the boot lifts on return');
    disposeTree(rig.mesh);
  }
});
test('arrival lands each traveler separately and hands back the unmodified camp camera', () => {
  const floor = landing(impact).y;
  assert.ok(landing(impact - 0.1).y > floor);
  assert.ok(landing(impact, true).y > floor);
  assert.ok(Math.abs(landing(impact + 0.17, true).y - floor) < 1e-8);
  assert.ok(landing(impact + 0.12).crouch > 0.9);
  assert.equal(landing(vista).crouch, 0);
  assert.equal(arrivalFrame(0, true).t, arrivalFrame(impact, true).t);
  assert.equal(arrivalFrame(vista, true).t, arrivalFrame(vista + 1, true).t);
  assert.equal(arrivalFrame(duration, false).title, 0);
  const me = Object.freeze({ id: 'miner', partner: Object.freeze({ id: 'pet', species: 'titanomyrma', hp: 80 }) });
  const scene = new THREE.Scene(),
    center = new THREE.Vector3(),
    light = new THREE.PointLight();
  for (const aspect of [0.5, 16 / 9]) {
    const camera = new THREE.PerspectiveCamera(54, aspect, 0.08, 760);
    const clip = makeArrival(scene, me);
    let freed = 0;
    scene.traverse((obj) => obj.geometry?.addEventListener('dispose', () => freed++));
    for (const t of [0, impact, impact + 0.11, vista, vista + 1, duration]) {
      camera.position.set(1, 6, 8);
      center.set(0, 2, 1);
      clip.draw(arrivalFrame(t, false), camera, center, light, 0.05, false);
      scene.updateMatrixWorld();
      scene.traverse((obj) => assert.ok(obj.matrixWorld.elements.every(Number.isFinite)));
    }
    assert.deepEqual(camera.position.toArray(), [1, 6, 8]);
    assert.deepEqual(center.toArray(), [0, 2, 1]);
    clip.dispose();
    assert.equal(scene.children.length, 0);
    assert.ok(freed > 0);
  }
});

test('alert, stalking, defensive and lured poses stay distinct without ambient motion', () => {
  const rig = makeBug({ species: 'pulmonoscorpius' }, true);
  const body = rig.mesh.skeleton.bones[0];
  const shapes = new Set();
  function pose(behavior) {
    rig.pose(1, 1 / 60, 0, { hp: 80, behavior }, true);
    rig.mesh.updateMatrixWorld();
    rig.mesh.skeleton.update();
    shapes.add(hash({ array: rig.mesh.skeleton.boneMatrices }));
    return body.position.y;
  }
  const idle = pose(null);
  assert.equal(pose('alert'), idle);
  assert.ok(pose('stalk') < idle);
  assert.ok(pose('defend') < idle);
  pose('lured');
  assert.equal(shapes.size, 5);
  disposeTree(rig.mesh);
});

test('all wild rigs can feed, sleep, flee, and move without invalid poses', () => {
  for (const id of Object.keys(species)) {
    const rig = makeBug({ species: id, id: id + '-1' }, true);
    for (const behavior of ['graze', 'feed', 'sleep', 'flee', 'stalk', 'alert', 'lured', 'defend', null]) {
      rig.pose(4, 0.07, 1.7, { behavior, hp: 20 }, false);
      rig.mesh.updateMatrixWorld();
      rig.mesh.skeleton.update();
      assert.ok(rig.mesh.skeleton.boneMatrices.every(Number.isFinite), id);
    }
    disposeTree(rig.mesh);
  }
});

test('the sentry uncurls on its own clock and the inspector transmits once unless interrupted', () => {
  const player = { x: -2, z: -74 };
  const advance = (visit, time, busy = false, notebook = false) =>
    approach(visit, { time, home: { notebook }, wilds: [] }, player, busy);
  assert.equal(sentryCurl(advance(null, 5, false, true), 5, false), 0, 'rejoining after pickup');
  assert.equal(advance(null, 5, true), undefined);
  const start = advance(null, 5);
  assert.equal(sentryCurl(start, 5, false), 1);
  assert.ok(Math.abs(sentryCurl(start, 5.775, false) - .5) < .001);
  assert.equal(sentryCurl(start, 5, true), 0);
  assert.equal(advance(start, 6).radio, null);
  assert.equal(sentryCurl(start, 7, false), 0);
  const speaking = advance(start, 7, false, true);
  assert.equal(speaking.radio, 7);
  assert.equal(advance(speaking, 8).radio, 7);
  assert.ok(advance(speaking, 11).done);
  const cut = advance(speaking, 8, true);
  assert.ok(cut.done && advance(cut, 11).done);
});
