import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three';
import { BOARD, H, W } from '../server/party/board.js';
import { framing } from '../client/src/party/retro/boardScene.js';
import { buildGulch } from '../client/src/party/retro/gulch.js';

function cameraAt(x, z, h, scale, pitch, aim) {
  const distance = h / (2 * scale * Math.tan(24 * Math.PI / 180));
  return new Vector3(x, aim + distance * Math.sin(pitch), z + distance * Math.cos(pitch));
}

test('whole map fits every trail space from a short landscape to a tall phone', () => {
  for (const [w, h] of [[320, 320], [390, 715], [750, 160], [1440, 660]]) {
    const { fit, follow, pitch } = framing(w, h);
    assert.ok(fit < follow);
    const camera = new PerspectiveCamera(48, w / h, 2, 5200);
    camera.position.copy(cameraAt(W / 2, H / 2, h, fit, pitch(fit, W / 2, H / 2), 0));
    camera.lookAt(W / 2, 0, H / 2); camera.updateMatrixWorld();
    for (const { id, x, y } of BOARD.spaces) {
      const pt = new Vector3(x, 9, y).project(camera);
      assert.ok(Math.max(Math.abs(pt.x), Math.abs(pt.y), Math.abs(pt.z)) < 1, `space ${id} at ${w}×${h}`);
    }
  }
});

test('the follow camera has a clear line of sight to the rider on every space', (t) => {
  // Only the text painted on wooden signs needs a canvas.
  const saved = globalThis.document;
  t.after(() => { if (saved === undefined) delete globalThis.document; else globalThis.document = saved; });
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };
  const scene = new Scene();
  const gate = buildGulch(scene);
  scene.remove(gate);
  scene.updateMatrixWorld();
  const blocked = [];
  const h = 480, { follow, pitch } = framing(360, h);
  for (const { id, x, y } of BOARD.spaces) {
    const eye = cameraAt(x, y, h, follow, pitch(follow, x, y), 24);
    const delta = new Vector3(x, 10, y).sub(eye);
    const ray = new Raycaster(eye, delta.clone().normalize(), 0, delta.length());
    if (ray.intersectObjects(scene.children).length) blocked.push(id);
  }
  assert.deepEqual(blocked, []);
});
