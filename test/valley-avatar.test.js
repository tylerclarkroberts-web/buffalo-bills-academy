import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PerspectiveCamera, PointLight, Scene, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { hashSeed, headParts, headPartsFromHash, looks } from '../server/avatar/genbust.js';
import { World, newWorld } from '../server/valley/world.js';
import { arrivalFrame, makeArrival } from '../client/src/valley/arrival.js';
import { disposeTree } from '../client/src/valley/facets.js';
import { makeMiner, sizeMiner } from '../client/src/valley/figures.js';
import { fitMinerPhoto, measureMinerPhoto, minerPortrait } from '../client/src/valley/minerFace.js';
import { validOutfit } from '../server/valley/locker.js';
import { loadMiner } from '../client/src/valley/models.js';
import { echoes } from '../client/src/valley/timeEcho.js';

const fighter = { species: 'lamprima', level: 7, bornAt: 4 };
const colors = { skin: '#6e4429', jacket: '#a080d0' };

test('nearby miners share Academy colors and a face reference, with no wardrobe, image or seed text', () => {
  const world = new World(newWorld(0), () => 1020000);
  const join = (id, avatar, outfit) => world.connect(id, id, fighter, avatar, outfit);
  const observer = join('observer');
  const generated = join('miner', { kind: 'gen', seed: 'private-seed' });
  const photo = join('photo', { kind: 'photo', v: 'private-version', skinTone: colors.skin });
  const view = (p, target) => world.snapshot(p).players.find((q) => q.id === target.id);
  const dyes = (p, target) => view(p, target).colors;
  const face = looks('private-seed');
  assert.deepEqual(dyes(observer, generated), { skin: face.skin, jacket: face.shirt });
  assert.deepEqual(dyes(observer, photo), { skin: colors.skin, jacket: looks(photo.id).shirt });
  assert.deepEqual(dyes(photo, observer), { skin: looks(observer.id).skin, jacket: looks(observer.id).shirt });
  assert.deepEqual(view(photo, observer).face, { gen: hashSeed(observer.id) });
  assert.deepEqual(view(observer, generated).face, { gen: hashSeed('private-seed') });
  assert.deepEqual(view(observer, photo).face, { gen: hashSeed(photo.id) }, 'photos require opt-in');
  join('photo', { kind: 'photo', v: 'private-version', skinTone: colors.skin }, { photo: true, zoom: 125 });
  assert.equal(view(observer, photo).face.photo, hashSeed('private-version'));
  assert.equal(view(observer, photo).face.fit.zoom, 125);
  assert.deepEqual(view(observer, photo).face, view(photo, photo).face);

  // A second tab can take over a run with a new shirt and tone.
  assert.equal(join('miner', {
    kind: 'gen', seed: 'private-seed', skinTone: colors.skin,
    wear: { skin: { c: colors.jacket }, hat: { id: 'private-hat' }, eyes: { id: 'private-glasses' } },
  }), generated);
  assert.deepEqual(dyes(generated, generated), colors);
  assert.deepEqual(dyes(observer, generated), colors);
  assert.doesNotMatch(JSON.stringify(world.snapshot(observer)), /private-|data:image/);
  assert.doesNotMatch(JSON.stringify(world.doc), /private-|"face":|"colors":|#6e4429|#a080d0/);
  const first = view(observer, photo).face;
  join('photo', { kind: 'photo', v: 42, skinTone: colors.skin }, { photo: true, zoom: 125 });
  assert.notDeepEqual(view(observer, photo).face, first, 'a new photo invalidates a cached portrait');
  join('photo', { kind: 'gen', seed: 'other' }, { photo: true, zoom: 125 });
  assert.deepEqual(view(observer, photo).face, { gen: hashSeed('other') });
  photo.x += 120;
  assert.equal(view(observer, photo), undefined);
});

test('the numeric face reference draws the same Academy features, even with a custom tone', () => {
  for (const seed of ['Crew2', 'Crew8', 'Crew10', 'Crew21', '🪲']) {
    const face = { gen: hashSeed(seed) };
    const expected = headParts(seed, colors.skin);
    const actual = headPartsFromHash(face.gen, colors.skin);
    assert.equal(JSON.stringify(actual), JSON.stringify(expected));
    const portrait = minerPortrait({ id: 'different', colors, face });
    assert.equal(portrait.style, expected.L.style);
    assert.equal(portrait.hair, expected.L.hair);
  }
});

function checkFace(mesh) {
  assert.equal(mesh.getObjectsByProperty('isMesh', true).length, 1);
  const { uv, skinIndex, position } = mesh.geometry.attributes;
  assert.equal(uv.count, position.count);
  let front = 0;
  for (let i = 0; i < uv.count; i++) {
    if (!uv.getX(i)) continue;
    assert.equal(skinIndex.getX(i), 3, 'portrait only moves with the neck');
    if (Math.abs(uv.getX(i) - 0.5) < 0.1 && Math.abs(uv.getY(i) - 0.5) < 0.12) {
      assert.ok(position.getZ(i) > 0.18, 'eyes only on the front');
      front++;
    }
  }
  assert.ok(front > 0);
}

function minerModel() {
  return loadMiner(async (url) => {
    const data = await readFile(new URL(url));
    return new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  });
}

test('a narrow, off-centre cutout fits the cheeks without zooming the chin out of view', () => {
  const data = new Uint8ClampedArray(240 * 300 * 4);
  const measure = () => measureMinerPhoto({ width: 240, height: 300, data });
  assert.equal(measure(), null);
  for (let y = 60; y < 260; y++) for (let x = 75; x < 195; x++) data[(y * 240 + x) * 4 + 3] = 255;
  const fit = fitMinerPhoto(measure());
  data[3] = 255;
  assert.deepEqual(fitMinerPhoto(measure()), fit, 'ignore a stray brush speck');
  const custom = fitMinerPhoto(measure(), { headWidth: 104, headHeight: 97, jaw: 105 });
  assert.deepEqual([custom.headWidth, custom.headHeight, custom.jaw], [104, 97, 105]);
  assert.ok(custom.zoom < fit.zoom && custom.width > fit.width);
  assert.ok(validOutfit(fit));
  assert.ok(fit.headWidth < 100 && fit.headHeight > 100 && fit.width > 100);
  assert.ok(fit.x < 0 && fit.y < 0, 'recenter both axes');
  const scale = 284 * fit.zoom / (100 * 300);
  assert.ok(Math.abs(120 * scale * fit.width / fit.headWidth - 260) < 3);
  assert.ok(Math.abs(200 * scale * 100 / fit.headHeight - 202) < 3);
  data.fill(0);
  data[3] = 255;
  assert.ok(validOutfit(fitMinerPhoto(measure())), 'even a damaged cutout stays inside the slider bounds');
});

test('head proportions follow the neck and a reversible jaw taper leaves hair and gear alone', async () => {
  const model = await minerModel();
  assert.ok(model);
  for (const detail of [null, model]) {
    const outfit = { glasses: 'round', head: 120, height: 90, weight: 130 };
    const rig = makeMiner('Ada', detail, colors, minerPortrait({ id: 'Ada', colors, face: { photo: 1 }, outfit }));
    const { mesh } = rig;
    const { position, normal, uv } = mesh.geometry.attributes;
    const xyz = position.array.slice(), normals = normal.array.slice();
    sizeMiner(mesh, { ...outfit, headWidth: 75, headHeight: 125, jaw: 65 });
    const neck = mesh.skeleton.bones[3].getWorldScale(new Vector3());
    assert.ok(neck.distanceTo(new Vector3(0.9, 1.5, 1.2)) < 1e-6);
    const hat = mesh.skeleton.bones.at(-1).getWorldScale(new Vector3());
    assert.ok(hat.distanceTo(new Vector3(1.08, 1.08, 1.2)) < 1e-6);
    assert.ok(Math.abs(rig.lampPosition(new Vector3()).y - (1.41 * 0.9 + 0.26 * 1.5 + 0.16 * 1.08)) < 1e-6);
    let changed = 0;
    for (let i = 0; i < position.count; i++) {
      if (position.getX(i) === xyz[3 * i]) continue;
      assert.ok(uv.getX(i) && position.getY(i) < 1.54 && Math.abs(position.getX(i)) < Math.abs(xyz[3 * i]));
      changed++;
    }
    assert.ok(changed > 0);
    sizeMiner(mesh, { ...outfit, jaw: 115 });
    sizeMiner(mesh, outfit);
    assert.deepEqual(position.array, xyz);
    assert.deepEqual(normal.array, normals);
    disposeTree(mesh);
  }
});

test('body changes leave the face round and the lamp attached on both rigs', async () => {
  const model = await minerModel();
  assert.ok(model);
  for (const detail of [null, model]) {
    const outfit = { style: 'long', hair: '#ba4512', glasses: 'round', weight: 135, height: 85, head: 120 };
    const make = overrides => makeMiner('Ada', detail, colors, minerPortrait({ id: 'Ada', colors,
      face: { photo: 1 }, outfit: { ...outfit, ...overrides } }));
    const miner = make({ helmet: '#00ffaa' }), other = make({});
    assert.equal(miner.portrait.hair, outfit.hair);
    assert.equal(miner.portrait.style, outfit.style);
    assert.deepEqual(miner.mesh.scale.toArray(), [1.35, 0.85, 1.28]);
    const head = miner.mesh.skeleton.bones[3].getWorldScale(new Vector3());
    assert.ok(head.distanceTo(new Vector3(1.2, 1.2, 1.2)) < 1e-6);
    const lamp = miner.lampPosition(new Vector3());
    assert.ok(Math.abs(lamp.y - (1.41 * 0.85 + 0.42 * 1.2)) < 1e-6);
    const dye = miner.mesh.geometry.attributes.color.array;
    assert.ok(dye.some((v, i) => v !== other.mesh.geometry.attributes.color.array[i]));
    checkFace(miner.mesh);
    disposeTree(miner.mesh);
    disposeTree(other.mesh);
  }
});

test('the landing, replay and double share the field portrait through late model loads and skips', async () => {
  const miner = await minerModel();
  assert.ok(miner);
  const me = { id: 'miner', partner: fighter, colors, face: { gen: hashSeed('Crew10') },
    outfit: { weight: 125, height: 110, head: 95, style: 'bun', glasses: 'shades' } };
  const portrait = minerPortrait(me);
  portrait.map = new Texture();
  let disposals = 0;
  portrait.map.addEventListener('dispose', () => disposals++);
  const scene = new Scene();
  const models = {};
  for (const replay of [false, true]) {
    const clip = makeArrival(scene, me, models, portrait);
    for (const detail of replay ? [miner] : [null, miner]) {
      models.miner = detail;
      clip.draw(arrivalFrame(1.5, replay), new PerspectiveCamera(), new Vector3(), new PointLight(), 0.05, replay);
      const field = makeMiner(me.id, detail, colors, minerPortrait(me));
      const expected = field.mesh.geometry.attributes.color.array;
      const cast = scene.getObjectsByProperty('isSkinnedMesh', true);
      const landing = cast.find(obj => obj.material.map === portrait.map);
      assert.ok(landing, 'landing keeps the field portrait');
      assert.deepEqual(landing.scale, field.mesh.scale);
      assert.deepEqual(landing.geometry.attributes.color.array, expected);
      checkFace(landing);
      for (const change of [{ skin: '#f6dccb' }, { jacket: '#e04040' }]) {
        const updated = { ...me, colors: { ...colors, ...change } };
        const other = makeMiner(me.id, detail, updated.colors, minerPortrait(updated));
        assert.ok(other.mesh.geometry.attributes.color.array.some((v, i) => v !== expected[i]));
        disposeTree(other.mesh);
      }
      disposeTree(field.mesh);
    }
    clip.dispose();
    assert.equal(disposals, 0, 'a skip cannot dispose the field texture');
  }
  const double = echoes(scene);
  double({ time: 2, slip: { kind: 'double', x: 1, z: 1, yaw: 0, at: 0, until: 8 } }, me, 2, false, false, portrait);
  assert.equal(scene.children[0].material.map, portrait.map);
  const updated = minerPortrait({ ...me, outfit: { height: 85, weight: 80 } });
  updated.map = new Texture();
  double({ time: 3, slip: { kind: 'double', x: 1, z: 1, yaw: 0, at: 0, until: 8 } }, me, 3, false, false, updated);
  assert.equal(scene.children.length, 1, 'a change at the tent replaces the old double');
  assert.equal(scene.children[0].material.map, updated.map);
  assert.equal(disposals, 0, 'the double never owns the field portrait');
  scene.add(makeMiner(me.id, miner, colors, portrait).mesh);
  disposeTree(scene);
  assert.equal(disposals, 1, 'the scene releases the shared texture once');
});
