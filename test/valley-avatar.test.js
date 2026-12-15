import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PerspectiveCamera, PointLight, Scene, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { hashSeed, headParts, headPartsFromHash, looks } from '../server/avatar/genbust.js';
import { World, newWorld } from '../server/valley/world.js';
import { arrivalFrame, makeArrival } from '../client/src/valley/arrival.js';
import { disposeTree } from '../client/src/valley/facets.js';
import { makeMiner } from '../client/src/valley/figures.js';
import { minerPortrait } from '../client/src/valley/minerFace.js';
import { loadModels } from '../client/src/valley/models.js';
import { echoes } from '../client/src/valley/timeEcho.js';

const fighter = { species: 'lamprima', level: 7, bornAt: 4 };
const colors = { skin: '#6e4429', jacket: '#a080d0' };

test('nearby miners share Academy colors and a face reference, with no wardrobe, image or seed text', () => {
  const world = new World(newWorld(0), () => 1020000);
  const join = (id, avatar) => world.connect(id, id, fighter, avatar);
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
  assert.deepEqual(view(observer, photo).face, { photo: hashSeed('private-version') });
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
  join('photo', { kind: 'photo', v: 42, skinTone: colors.skin });
  assert.notDeepEqual(view(observer, photo).face, first, 'a new photo invalidates a cached portrait');
  join('photo', { kind: 'gen', seed: 'other' });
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

test('the landing, replay and double share the field portrait through late model loads and skips', async () => {
  const { miner } = await loadModels(async (url) => {
    if (!url.endsWith('/miner.glb')) throw Error('No bug meshes');
    const data = await readFile(new URL(url));
    return new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  });
  assert.ok(miner);
  const me = { id: 'miner', partner: fighter, colors, face: { gen: hashSeed('Crew10') } };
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
  scene.add(makeMiner(me.id, miner, colors, portrait).mesh);
  disposeTree(scene);
  assert.equal(disposals, 1, 'the scene releases the shared texture once');
});
