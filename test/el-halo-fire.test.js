import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { createFire } from '../client/src/mines/elhalo/fire.js';

test('fuel pulses extend one wall-limited plume and expire independently of burning enemies', () => {
  const scene = new Scene();
  const fire = createFire(scene, true, false);
  const batch = scene.children[0];
  const origin = { x:0, y:1, z:0 }, dir = { x:0, y:0, z:-1 };
  const enemy = { extra:0, m:{ root:{ visible:true, position:{ y:0 } } } };
  const draw = t => fire.draw(t, 'me', () => origin, () => dir, () => origin,
    11, () => 3, null, [enemy], () => origin);
  fire.pulse('me', 0, origin, dir);
  draw(.08);
  const count = batch.count;
  assert.ok(count > 0);
  assert.equal(batch.instanceMatrix.array[14], -3);
  fire.pulse('me', .1, origin, dir);
  draw(.11);
  assert.equal(batch.count, count);
  assert.equal(batch.instanceMatrix.array[14], -3);
  enemy.extra = 16;
  draw(.5);
  assert.ok(batch.count > 0 && batch.count < count);
  enemy.extra = 0;
  draw(.6);
  assert.equal(batch.visible, false);
  fire.dispose();
});

test('surface flames remain visible after the jet stops until the server clears them', () => {
  const scene = new Scene();
  const fire = createFire(scene, true, true);
  const batch = scene.children[0];
  const draw = patches => fire.draw(2, 'me', null, null, null, 11, null, null, [], null, patches);
  draw([[3,1,-4,2.5]]);
  assert.ok(batch.visible && batch.count > 0);
  draw([]);
  assert.equal(batch.visible, false);
  fire.dispose();
});
