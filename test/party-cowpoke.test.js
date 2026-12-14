import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3 } from 'three';
import { createCowpoke } from '../client/src/party/retro/cowpoke.js';
import { drawRider, headSprite, portrait } from '../client/src/party/retro/sprites.js';

const rider = { id: 'cousin', color: '#e5161d', hat: '#7a2f2a', avatar: { kind: 'gen', seed: 'Cousin Earwig' } };

test('a rider stands one unit tall and its joints leave the board placement alone', () => {
  const model = createCowpoke(rider);
  const bounds = new Box3().setFromObject(model);
  assert.equal(bounds.min.y, 0);
  assert.equal(bounds.max.y, 1);
  model.position.set(21, 9, 82);
  model.scale.setScalar(48);
  model.rotation.y = 1.2;
  const poses = new Set();
  for (const mode of ['idle', 'walk', 'hop', 'win']) {
    model.userData.pose(0.12, mode, 0.32);
    model.updateMatrixWorld();
    assert.deepEqual(model.position.toArray(), [21, 9, 82]);
    assert.equal(model.rotation.y, 1.2);
    assert.equal(model.scale.y, 48);
    const joints = [];
    model.traverse((part) => { if (part.isMesh) joints.push(...part.matrixWorld.elements); });
    assert.ok(joints.every(Number.isFinite));
    poses.add(joints.join(','));
  }
  assert.equal(poses.size, 4);
});

test('sprites work with 2D canvas alone and keep seat colours, stride and avatar separate', (t) => {
  const saved = globalThis.document;
  t.after(() => { if (saved === undefined) delete globalThis.document; else globalThis.document = saved; });
  globalThis.document = { createElement(kind) {
    assert.equal(kind, 'canvas');
    return { getContext(type) {
      assert.equal(type, '2d');
      return {
        createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: ({ data }) => { this.pixels = data; },
      };
    } };
  } };
  const head = headSprite(rider);
  assert.ok(head.pixels.some(value => value > 0));
  const drawn = [];
  const ctx = { drawImage(image) { drawn.push(image); } };
  drawRider(ctx, head, rider.color, 78, 0);
  drawRider(ctx, head, rider.color, 78, Math.PI / 2);
  drawRider(ctx, head, '#22a6ff', 78, 0);
  assert.strictEqual(drawn[0], portrait(rider));
  assert.notDeepEqual(drawn[0].pixels, drawn[1].pixels);
  assert.notDeepEqual(drawn[0].pixels, drawn[2].pixels);
  const photo = { ...rider, avatar: { kind: 'photo', seed: rider.avatar.seed } };
  assert.strictEqual(portrait(photo), drawn[0]);
});
