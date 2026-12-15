import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Vector3 } from 'three';
import { STAGE_TWO_TOOL } from '../client/src/barn/stageTwoArt.js';
import { flyingPet } from '../server/valley/flight.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ROSTER } from '../server/engine/creatures.js';
import { varietyFor } from '../server/engine/variety.js';
import { species } from '../server/valley/catalog.js';
import { disposeTree } from '../client/src/valley/facets.js';
import { makeBug, makeMiner } from '../client/src/valley/figures.js';
import { clockParts, timeMachine, tram } from '../client/src/valley/timeMachine.js';
import { travelFraction, turnRate } from '../client/src/valley/motion.js';
import { arrivalFrame, crossing, rideDuration } from '../client/src/valley/arrival.js';
import { Group } from 'three';
import { library, loadModels, refine } from '../client/src/valley/models.js';

async function loadAssets(missing) {
  const files = [];
  let bytes = 0;
  const models = await loadModels(async (url) => {
    const path = new URL(url);
    const file = path.pathname.split('/').pop();
    files.push(file);
    if (file === missing) throw Error('No signal');
    const data = await readFile(path);
    bytes += data.byteLength;
    return new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  });
  if (!missing) {
    assert.deepEqual(files.sort(), ['heads.glb', 'miner.glb', 'shells.glb', 'wings.glb']);
    assert.ok(bytes < 1_350_000, `figure downloads total ${bytes} bytes`);
  }
  return models;
}

function pivots(mesh) {
  return mesh.skeleton.bones.map((bone) => [bone.parent.userData.index, ...bone.userData.pivot]);
}

function checkRig(name, original, figure) {
  const { mesh } = figure;
  const { geometry, skeleton } = mesh;
  const { position, color, normal, skinIndex, skinWeight } = geometry.attributes;
  assert.ok(mesh.isSkinnedMesh && mesh.material.vertexColors, name);
  assert.equal(mesh.getObjectsByProperty('isMesh', true).length, 1, name);
  assert.deepEqual(pivots(mesh), pivots(original.mesh), name + ' joint hierarchy');
  assert.ok(geometry.index, name + ' fell back to procedural facets');
  const triangles = geometry.index.count / 3;
  assert.ok(triangles > 0 && triangles < 23_000, `${name} has ${triangles} triangles`);
  assert.ok(geometry.index.array.every((i) => i < position.count), name + ' vertex indices');
  for (const attr of [position, normal, color, skinIndex, skinWeight]) {
    assert.equal(attr.count, position.count, name);
    assert.ok(attr.array.every(Number.isFinite), name);
  }
  assert.ok(color.array.every((c) => c >= 0) && color.array.some((c) => c > 0), name + ' palette');
  assert.ok(skinIndex.array.every((i) => i >= 0 && i < skeleton.bones.length), name + ' bone indices');
  assert.ok(skinWeight.array.every((w, i) => w === (i % 4 === 0 ? 1 : 0)), name + ' rigid weights');
  figure.pose(1.8, 0.05, 6, { hp: 80, attack: 0.3, running: true, altitude: 2 }, false);
  mesh.updateMatrixWorld();
  skeleton.update();
  assert.ok(skeleton.boneMatrices.every(Number.isFinite), name);
  disposeTree(mesh);
  disposeTree(original.mesh);
}

test('Blender miner, wild encounters and evolved partners keep their pivots and one draw per rig', async () => {
  const { miner, bugs } = await loadAssets();
  checkRig('miner', makeMiner('Ada'), makeMiner('Ada', miner));
  for (const id of Object.keys(species)) {
    const data = { species: id };
    checkRig(id, makeBug(data, true), makeBug(data, true, bugs));
  }
  const variety = { ...varietyFor('test', 'lamprima'), base: 'tracks' };
  for (const data of [
    { species: 'lamprima', evo: 1, style: { variety } },
    { species: 'meganeura', evo: 2, shiny: true },
    { species: 'pseudocreobotra', evo: 2 },
  ]) {
    checkRig(data.species, makeBug(data), makeBug(data, false, bugs));
  }
});

test('every evolved Barn partner keeps its rig when the Blender parts arrive', async () => {
  const { bugs } = await loadAssets();
  for (const { id } of ROSTER) {
    if (id === 'steeze') continue;
    for (const evo of [1, 2]) {
      const data = { species: id, evo, style: { variety: varietyFor('test', id) } };
      const plain = makeBug(data), detailed = makeBug(data, false, bugs);
      assert.equal(plain.airborne, flyingPet(data), id);
      assert.ok(plain.mesh.geometry.attributes.position.count / 3 <= 6000, id);
      if (evo === 1) assert.ok(plain.mesh.skeleton.getBoneByName('mining-' + STAGE_TWO_TOOL[id]), id);
      checkRig(id + ' stage ' + (evo + 1), plain, detailed);
    }
  }
});

test('clean Stage II takes its species paint, wings and tool from the Barn, while a botch can keep its chassis', () => {
  const species = 'pyrops';
  const variety = { ...varietyFor('test', species), base: 'tracks', hue: 97 };
  const normal = { species, evo: 1 };
  const saved = { ...normal, style: { variety } };
  const botch = { ...normal, style: { variety, botched: 'haywire' } };
  const a = makeBug(normal), b = makeBug(saved), c = makeBug(botch);
  assert.equal(flyingPet(saved), true);
  assert.equal(flyingPet(botch), false);
  assert.equal(c.airborne, false);
  for (const key of ['position', 'color'])
    assert.deepEqual(a.mesh.geometry.attributes[key].array, b.mesh.geometry.attributes[key].array);
  assert.ok(!c.mesh.skeleton.getBoneByName('mining-lamp-pick'));
  for (const fig of [a, b, c]) disposeTree(fig.mesh);
});

test('facial markings survive evolution on the head joint', () => {
  for (const evo of [1, 2]) {
    const data = { species: 'lamprima', evo };
    const plain = makeBug(data);
    const marked = makeBug({ ...data, specimen: { mark: 'Old scar' } });
    const headVertices = ({ mesh }) => {
      const index = mesh.skeleton.getBoneByName('head').userData.index;
      const { skinIndex } = mesh.geometry.attributes;
      let count = 0;
      for (let i = 0; i < skinIndex.count; i++) if (skinIndex.getX(i) === index) count++;
      return count;
    };
    const extra = marked.mesh.geometry.attributes.position.count - plain.mesh.geometry.attributes.position.count;
    assert.ok(extra > 0);
    assert.equal(headVertices(marked) - headVertices(plain), extra);
    disposeTree(marked.mesh);
    disposeTree(plain.mesh);
  }
});

test('partners keep their accessories and planted stance in both stages, including a dragonfly landing', () => {
  const v = new Vector3();
  for (const species of ['lamprima', 'pyrops', 'meganeura', 'arthropleura', 'secondhand', 'pseudocreobotra']) {
    for (const evo of [1, 2]) {
      const data = { species, evo, hp: 60 };
      const plain = makeBug(data);
      const dressed = makeBug({ ...data, style: { bughat: { shape: 'party' }, bugacc: { shape: 'shades' } } });
      assert.notDeepEqual(plain.mesh.geometry.attributes.position.array, dressed.mesh.geometry.attributes.position.array);
      const { mesh } = dressed;
      const pose = (t, extra = {}) => {
        dressed.pose(t, 0.05, 0, { ...data, altitude: 0, ...extra }, true);
        mesh.updateMatrixWorld(true);
        mesh.skeleton.update();
        return mesh.skeleton.boneMatrices.slice();
      };
      const rest = pose(0);
      assert.deepEqual(pose(1), rest, 'reduced idle stays still');
      let bottom = Infinity;
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++)
        bottom = Math.min(bottom, mesh.getVertexPosition(i, v).y);
      assert.ok(Math.abs(bottom) < 0.04, species + ' stance ' + bottom);
      assert.notDeepEqual(pose(2, { guard: 1 }), rest);
      assert.notDeepEqual(pose(3, { attack: 0.24 }), rest);
      assert.notDeepEqual(pose(4, { hp: 0 }), rest);
      disposeTree(mesh);
      disposeTree(plain.mesh);
    }
  }
});

test('walking legs never carry the shell from the opposite side of a bug', async () => {
  const { bugs } = await loadAssets();
  for (const model of [null, bugs]) {
    for (const { id } of ROSTER) {
      const { mesh } = makeBug({ species: id }, false, model);
      const { position, skinIndex } = mesh.geometry.attributes;
      // Each knee hangs from a hip with a bind-space x of +/-0.17 m.
      const sides = mesh.skeleton.bones.map(({ parent }) => {
        const hip = parent.userData.pivot?.x;
        return Math.abs(hip) === 0.17 ? Math.sign(hip) : 0;
      });
      if (id === 'lamprima') assert.equal(sides.filter(Boolean).length, 6);
      for (let i = 0; i < skinIndex.count; i++) {
        const side = sides[skinIndex.getX(i)];
        if (side && side * position.getX(i) < -0.001) {
          assert.fail(id + ' knee carries geometry across the body on the ' + (model ? 'Blender' : 'fallback') + ' rig');
        }
      }
      disposeTree(mesh);
    }
  }
});

test('losing a wing download falls back to procedural bugs and keeps the Blender miner', async () => {
  const { miner, bugs } = await loadAssets('wings.glb');
  assert.equal(bugs, null);
  checkRig('miner', makeMiner('Ada'), makeMiner('Ada', miner));
  const bug = makeBug({ species: 'kalligramma' }, true, bugs);
  assert.equal(bug.mesh.geometry.index, null);
  bug.pose(1, 0.05, 3, { hp: 80, altitude: 2 }, false);
  bug.mesh.updateMatrixWorld();
  bug.mesh.skeleton.update();
  assert.ok(bug.mesh.skeleton.boneMatrices.every(Number.isFinite));
  disposeTree(bug.mesh);
});

test('late bug models preserve a flying pose even if the miner download fails', async () => {
  const { miner, bugs } = await loadAssets('miner.glb');
  assert.equal(miner, null);
  const data = { species: 'kalligramma', altitude: 2 };
  const bug = makeBug(data, true);
  const { mesh } = bug;
  const { skeleton, material } = mesh;
  let released = false;
  mesh.geometry.addEventListener('dispose', () => (released = true));
  bug.pose(2, 0.05, 5, { ...data, bank: 0.6 }, false);
  mesh.updateMatrixWorld();
  skeleton.update();
  const flying = skeleton.boneMatrices.slice();
  refine(bug, makeBug(data, true, bugs));
  assert.ok(released && mesh.geometry.index);
  assert.equal(bug.mesh, mesh);
  assert.equal(mesh.material, material);
  assert.equal(mesh.skeleton, skeleton);
  const root = skeleton.bones[0];
  const hips = root.children.filter((bone) => Math.abs(bone.userData.pivot.x) === 0.17);
  assert.equal(hips.length, 6);
  for (const hip of hips) {
    const knee = root.worldToLocal(hip.children[0].getWorldPosition(hip.position.clone()));
    assert.ok(knee.y < 0, 'the knee stays below the thorax in flight');
  }
  mesh.updateMatrixWorld();
  skeleton.update();
  assert.deepEqual(skeleton.boneMatrices, flying);
  disposeTree(mesh);
});

test('painted shapes keep miner dyes, custom Barn skins and the county millipede distinct', async () => {
  const models = await loadAssets();
  const colors = (figure) => figure.mesh.geometry.attributes.color.array;
  const a = makeMiner('a', models.miner);
  // Seeds 97, 100 and 102 give the same skin, then the same jacket.
  const jacket = makeMiner('d', models.miner);
  const skin = makeMiner('f', models.miner);
  const changes = (other) => {
    const channels = colors(other);
    let count = 0;
    for (const [i, v] of colors(a).entries()) if (v !== channels[i]) count++;
    return count;
  };
  const dyed = changes(jacket);
  assert.ok(dyed > 0 && dyed < colors(a).length);
  assert.ok(changes(skin) > 0 && changes(skin) < colors(a).length);
  const bug = { species: 'lamprima' };
  const plain = makeBug(bug, false, models.bugs);
  const style = { bugskin: { pal: ['#372a39', '#634135', '#b74917', '#f89b55', '#68d5c2'] } };
  const custom = makeBug({ ...bug, style }, false, models.bugs);
  assert.ok(colors(custom).some((v, i) => v !== colors(plain)[i]));
  for (const figure of [a, jacket, skin, plain, custom]) disposeTree(figure.mesh);
  const w = { species: 'arthropleura', county: true, specimen: { mark: 'Ember rings', scale: 140 } };
  checkRig('county millipede', makeBug(w, true), makeBug(w, true, models.bugs));
});

test('concealed hunts emerge from their own substrate, with no wild props on a partner', async (t) => {
  const { bugs } = await loadAssets();
  for (const shapes of [null, bugs]) {
    const actor = (species, wild = true) => {
      const rig = makeBug({ species }, wild, shapes);
      t.after(() => disposeTree(rig.mesh));
      const { bones } = rig.mesh.skeleton;
      const pose = (state) => {
        rig.pose(0, 0.05, 0, { hp: 10, ...state }, true);
        rig.mesh.updateMatrixWorld();
      };
      return { rig, pose, root: bones[0], part: (name) => bones.find((b) => b.name === name) };
    };
    const spider = actor('archaea');
    spider.pose({ behavior: 'perch', ambush: 23.95 });
    const jaw = spider.part('Mandible');
    assert.ok(spider.root.position.y > 2 && Math.abs(jaw.rotation.y) > 0.3);
    spider.pose({ behavior: 'feed', ambush: 24.31 });
    const point = spider.root.position.clone();
    const contact = spider.rig.mouth(point).y;
    assert.ok(contact > 0 && contact < 0.42 && Math.abs(jaw.rotation.y) < 0.24);
    spider.pose({ behavior: 'feed', ambush: 25.5 });
    assert.ok(spider.rig.mouth(point).y > contact + 0.5);
    assert.equal(actor('archaea', false).part('Dragline'), undefined);

    const burrow = actor('megamonodontium');
    const lid = burrow.part('Hatch');
    burrow.pose({ behavior: 'buried' });
    assert.ok(burrow.root.position.y < -0.8 && lid.scale.x === 1);
    const hinge = lid.getWorldPosition(point.clone());
    assert.ok(hinge.y > 0 && hinge.y < 0.15);
    burrow.pose({ aim: { move: 'trapdoor' }, wind: 0.91 });
    assert.ok(burrow.root.position.y > 0 && lid.rotation.x < -1.2);
    assert.ok(lid.getWorldPosition(point).distanceTo(hinge) < 1e-6);
    burrow.pose({});
    assert.equal(lid.scale.x, 0);
    assert.equal(actor('megamonodontium', false).part('Hatch'), undefined);

    const tick = actor('deinocroton');
    tick.pose({ behavior: 'drinking' });
    assert.ok(tick.part('Abdomen').scale.y > 1.7 && tick.part('Quill').scale.x === 1);
    tick.pose({ aim: { move: 'latch' }, wind: 0.9 });
    assert.equal(tick.part('Abdomen').scale.y, 1);
    assert.equal(tick.part('Quill').scale.x, 0);
    assert.equal(actor('deinocroton', false).part('Quill'), undefined);
  }
});

test('distinct attack tells remain legible with ambient motion reduced', async (t) => {
  const { bugs } = await loadAssets();
  const hunter = (species) => {
    const rig = makeBug({ species }, true, bugs);
    t.after(() => disposeTree(rig.mesh));
    const { bones } = rig.mesh.skeleton;
    const pose = (move, state = {}) =>
      rig.pose(0, 0.05, 0, { hp: 10, ...(move ? { aim: { move }, wind: 0.97 } : {}), ...state }, true);
    return { pose, root: bones[0], bones };
  };
  const wasp = hunter('sirenobethylus');
  const clamp = wasp.bones.filter((b) => b.name === 'Clamp');
  assert.equal(clamp.length, 2);
  wasp.pose('feint');
  assert.equal(wasp.root.rotation.y, 0);
  wasp.pose('clamp');
  assert.ok(wasp.root.rotation.y > 3 && clamp[1].rotation.x - clamp[0].rotation.x > 1);
  wasp.pose(null, { attack: 0.36 });
  assert.ok(clamp[1].rotation.x - clamp[0].rotation.x < 0);

  const briar = hunter('douglassarachne');
  const knee = briar.root.children.find((b) => Math.abs(b.userData.pivot.x) === 0.17);
  briar.pose(null, { behavior: 'thicket' });
  const curled = knee.quaternion.clone();
  briar.pose('thorns');
  assert.ok(knee.quaternion.angleTo(curled) > 0.7);

  const griffin = hunter('meganeuropsis');
  const wings = griffin.root.children.filter((b) => Math.abs(b.userData.pivot.x) === 0.136);
  assert.equal(wings.length, 4);
  griffin.pose('hook', { altitude: 1 });
  assert.ok(wings.every((w) => Math.abs(w.rotation.z) > 0.3));
  griffin.pose('plunge', { altitude: 1 });
  assert.ok(wings.every((w) => Math.abs(w.rotation.z) < 0.03 && Math.abs(w.rotation.y) > 1.2));

  const buried = hunter('pambdelurion');
  const teeth = buried.bones.filter((b) => b.name === 'Mouth plate');
  assert.equal(teeth.length, 12);
  buried.pose(null, { behavior: 'buried' });
  assert.ok(buried.root.position.y < 0 && teeth[0].parent.rotation.x < -1.5);
  const closed = teeth.map((b) => b.quaternion.clone());
  buried.pose('maw');
  assert.ok(teeth.every((b, i) => b.quaternion.angleTo(closed[i]) > 1));
});

test('painted clock parts load, the doors clear the car and both ends share one continuous ride', async () => {
  const parts = await library(async url => {
    const b = await readFile(new URL(url));
    return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
  }, new URL('../client/src/valley/assets/clock.glb', import.meta.url), clockParts);
  for (const { position, normal, index } of Object.values(parts)) {
    assert.ok(index.length > 0 && index.every(i => i < position.count));
    assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
  }
  const machine = timeMachine(new Group());
  const doors = machine.root.children.filter(m => m.name === 'Door');
  machine.update(0, 0);
  assert.ok(doors.length === 2 && doors.every(m => m.visible && m.position.x === 0));
  machine.update(2, 1);
  for (const key of ['Tram', 'Wheelset']) {
    const { position } = parts[key];
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      assert.ok(Math.abs(x) < Math.abs(doors[0].position.x));
      assert.ok(x*x + (position.getY(i)-2.36)**2 < 3.56**2);
    }
  }
  disposeTree(machine.root);
  assert.equal(arrivalFrame(0, false, true).shot, 'tunnel');
  assert.equal(arrivalFrame(crossing, false, true).shot, 'lift');
  assert.equal(arrivalFrame(rideDuration, false, true).shot, 'camp');
  assert.ok(rideDuration < 6);
});

test('the loose cart body rocks above level axles and settles when the brake catches', () => {
  const { cart, body, roll } = tram(new Group());
  const wheels = cart.children.filter(m => m.name === 'Wheelset');
  assert.equal(wheels.length, 2);
  roll(0, 0);
  const rest = body.quaternion.clone();
  roll(4, 1);
  assert.ok(body.quaternion.angleTo(rest) > .01);
  const moving = body.quaternion.clone();
  for (const wheel of wheels) {
    assert.equal(wheel.position.y, .46);
    assert.equal(wheel.rotation.x, -4 / .366);
    assert.equal(wheel.rotation.z, 0);
  }
  roll(8, 1);
  roll(4, 1);
  assert.ok(body.quaternion.equals(moving));
  roll(124, 0);
  assert.ok(body.quaternion.equals(rest));
  assert.equal(body.position.y, 0);
  disposeTree(cart);
});

test('snapshot interpolation covers equal ground per frame, stops at the packet and snaps on rescue', () => {
  for (const fps of [30, 60, 120]) {
    const a = {};
    let x = 0;
    assert.equal(travelFraction(a, 0, 1/fps), 1);
    for (let i = 1; i <= fps; i++) {
      const sample = Math.ceil(i * 10 / fps) / 10;
      x += (sample - x) * travelFraction(a, sample, 1/fps);
      assert.ok(Math.abs(x - i/fps) < 1e-6);
      assert.ok(turnRate(a, 1/fps, 1/fps) < 1);
    }
    assert.equal(travelFraction(a, 1, 1/fps), 1);
    assert.equal(travelFraction(a, 1.1, 1/fps, true), 1);
  }
});
