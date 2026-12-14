import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PerspectiveCamera, PointLight, Scene, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { looks } from '../server/avatar/genbust.js';
import { World, newWorld } from '../server/valley/world.js';
import { arrivalFrame, makeArrival } from '../client/src/valley/arrival.js';
import { disposeTree } from '../client/src/valley/facets.js';
import { makeMiner } from '../client/src/valley/figures.js';
import { loadModels } from '../client/src/valley/models.js';

const fighter = { species: 'lamprima', level: 7, bornAt: 4 };
const colors = { skin: '#6e4429', jacket: '#a080d0' };

test('nearby miners see the same two Academy colors, with no avatar metadata in snapshots or saves', () => {
  const world = new World(newWorld(0), () => 1020000);
  const join = (id, avatar) => world.connect(id, id, fighter, avatar);
  const observer = join('observer');
  const generated = join('miner', { kind: 'gen', seed: 'private-seed' });
  const photo = join('photo', { kind: 'photo', v: 'private-version', skinTone: colors.skin });
  const dyes = (p, target) => world.snapshot(p).players.find((q) => q.id === target.id).colors;
  const face = looks('private-seed');
  assert.deepEqual(dyes(observer, generated), { skin: face.skin, jacket: face.shirt });
  assert.deepEqual(dyes(observer, photo), { skin: colors.skin, jacket: looks(photo.id).shirt });
  assert.deepEqual(dyes(photo, observer), { skin: looks(observer.id).skin, jacket: looks(observer.id).shirt });

  // A second tab can take over a run with a new shirt and tone.
  assert.equal(join('miner', {
    kind: 'gen', seed: 'private-seed', skinTone: colors.skin,
    wear: { skin: { c: colors.jacket }, hat: { id: 'private-hat' } },
  }), generated);
  assert.deepEqual(dyes(generated, generated), colors);
  assert.deepEqual(dyes(observer, generated), colors);
  assert.doesNotMatch(JSON.stringify(world.snapshot(observer)), /private-(seed|version|hat)/);
  assert.doesNotMatch(JSON.stringify(world.doc), /private-(seed|version|hat)|#6e4429|#a080d0/);
});

test('the landing and replay keep the field miner colors when the Blender mesh arrives late', async () => {
  const { miner } = await loadModels(async (url) => {
    if (!url.endsWith('/miner.glb')) throw Error('No bug meshes');
    const data = await readFile(new URL(url));
    return new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  });
  assert.ok(miner);
  const me = { id: 'miner', partner: fighter, colors };
  const scene = new Scene();
  const models = {};
  for (const replay of [false, true]) {
    const clip = makeArrival(scene, me, models);
    for (const detail of replay ? [miner] : [null, miner]) {
      models.miner = detail;
      clip.draw(arrivalFrame(1.5, replay), new PerspectiveCamera(), new Vector3(), new PointLight(), 0.05, replay);
      const field = makeMiner(me.id, detail, colors);
      const expected = field.mesh.geometry.attributes.color.array;
      let match = false;
      scene.traverse((obj) => {
        if (obj.isSkinnedMesh) {
          const actual = obj.geometry.attributes.color.array;
          if (actual.length === expected.length && actual.every((v, i) => v === expected[i])) match = true;
        }
      });
      assert.ok(match, 'landing matches the field rig');
      for (const change of [{ skin: '#f6dccb' }, { jacket: '#e04040' }]) {
        const other = makeMiner(me.id, detail, { ...colors, ...change });
        assert.ok(other.mesh.geometry.attributes.color.array.some((v, i) => v !== expected[i]));
        disposeTree(other.mesh);
      }
      disposeTree(field.mesh);
    }
    clip.dispose();
  }
});
