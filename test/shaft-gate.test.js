import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadRitualStage } from '../client/src/mines/ritualStage.js';

test('the Follower operates the lock and stands watch beside a clear haulage tunnel', async t => {
  // Read the real Blender export without an HTTP server.
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async function (url) {
    const bytes = await readFile(new URL(url));
    return this.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  });
  const stage = await loadRitualStage();
  t.after(stage.dispose);
  const actor = stage.root.getObjectByName('Follower');
  const face = actor.children.find(node => node.isGroup);
  const hand = stage.root.getObjectByName('SleeveRight').children[0];
  const watch = new Vector3(0, 2.8, .04);
  const ray = new Raycaster(new Vector3(.11, 2.92, -2), new Vector3(0, 0, -1));
  function frame(phase, elapsed) {
    stage.tick(elapsed, {phase, elapsed, watch});
    stage.root.updateMatrixWorld();
    return ray.intersectObjects(stage.root.children).find(hit => hit.object.name);
  }
  frame('unlock', 2.3);
  const tip = hand.localToWorld(new Vector3(0, -.291, -.013));
  assert.ok(tip.distanceTo(new Vector3(0, 3, -4.69)) < .05, 'fingers reach the centre pin');
  assert.equal(frame('unlock', 3.4).object.name, 'GateRight', 'clock clears before the leaves move');
  for (const [phase, elapsed] of [['unlock', 6.3], ['open', 45]]) {
    const hit = frame(phase, elapsed);
    assert.equal(hit.object.name, 'Haulage');
    assert.ok(hit.distance > 18, 'see past the gate and along the tracks');
    assert.ok(actor.visible && actor.scale.x === 1 && Math.abs(actor.position.x) > 1);
    const sight = watch.clone().sub(face.getWorldPosition(new Vector3())).normalize();
    assert.ok(face.getWorldDirection(new Vector3()).dot(sight) > .99, 'keeps looking at the player');
  }
});
