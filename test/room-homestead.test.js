import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Box3, Group } from 'three';
import { buildHomestead, HOMESTEAD_PIECES } from '../client/src/room/homestead.js';
import { ROOM_FLOOR_SCALE as S, defaultFurniture } from '../server/catalog/room.js';
import { ROOM_GRADE } from '../client/src/room/scene-model.js';

async function readAsset(request) {
  const bytes = await readFile(new URL(request.url));
  return { status: 200, arrayBuffer: () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
}

function actions(home) {
  return home.picks.map(mesh => [mesh.name, mesh.userData.selection.kind, mesh.userData.selection.action]);
}
const expected = [['kitchenStove', 'houseAction', 'cook'], ['kitchenCoffeeMachine', 'houseAction', 'coffee'], ['bathtub', 'houseAction', 'bath'], ['toilet', 'houseAction', 'flush'], ['chair', 'houseAction', 'coffee'], ['chair', 'houseAction', 'rock']];
// What the room scene does with saved furniture: put each fitting where it was left.
function place(home, root, furniture = defaultFurniture()) {
  for (const id of HOMESTEAD_PIECES) {
    home.pieces[id].position.set(furniture[id].x, 0, furniture[id].z);
    home.pieces[id].rotation.y = furniture[id].r * Math.PI / 2; home.pieces[id].visible = !furniture[id].off;
  }
  home.update(undefined, furniture); root.updateMatrixWorld(true);
}

test('local GLB supplies the nine furnishings and pickable actions in the expanded floor plan', async t => {
  t.mock.method(globalThis, 'fetch', readAsset);
  const root = new Group(), home = buildHomestead(root);
  await home.ready; place(home, root);
  assert.deepEqual(actions(home), expected);
  const pump = root.getObjectByName('Ranch windpump and stock trough');
  assert.ok(pump.isMesh);
  const pumpBounds = new Box3().setFromObject(pump);
  assert.ok(pumpBounds.min.x > 4.3 * S && pumpBounds.max.z < -3 * S);
  assert.ok(pumpBounds.max.y > 4 + ROOM_GRADE && pumpBounds.max.y < 4.4 + ROOM_GRADE, 'the windpump stands on the lowered ground');
  assert.ok(pumpBounds.min.y < ROOM_GRADE - 0.1 && pumpBounds.min.y > ROOM_GRADE - 0.2);
  const chairs = []; root.traverse(part => { if (part.name === 'chair') chairs.push(part); });
  assert.equal(chairs.length, 2, 'the second porch chair is a copy of the first');
  assert.notEqual(chairs[0].geometry, chairs[1].geometry);
  for (const name of ['bathtub', 'bathroomSink', 'toilet', 'bedSingle', 'kitchenStove', 'kitchenCabinet', 'kitchenCoffeeMachine', 'chair', 'pottedPlant']) {
    const part = root.getObjectByName(name);
    assert.ok(part?.isMesh && part.geometry.attributes.color, name);
    const bounds = new Box3().setFromObject(part);
    if (name === 'chair' || name === 'pottedPlant') assert.ok(bounds.min.x >= 4.13 * S && bounds.max.x <= 6.1 * S && bounds.min.z >= -3.25 * S && bounds.max.z <= 3.42 * S, name);
    else if (name.startsWith('kitchen')) assert.ok(bounds.min.z >= 3.25 * S && bounds.max.z <= 7.15 * S, name);
    else assert.ok(bounds.min.z >= -7.05 * S && bounds.max.z <= -3 * S, name);
  }
  const spray = root.getObjectByName('Watering the lawn chair');
  assert.equal(spray.visible, false);
  home.setSprinkler(true);
  assert.equal(spray.visible, true);
  const disposed = t.mock.fn();
  root.getObjectByName('chair').geometry.addEventListener('dispose', disposed);
  home.dispose(); home.dispose();
  assert.equal(disposed.mock.callCount(), 1);
  assert.equal(root.children.length, 0);
});

test('an unavailable model file leaves visible, pickable household fixtures', async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('Offline'); });
  const root = new Group(), home = buildHomestead(root);
  await home.ready;
  assert.deepEqual(actions(home), expected);
  assert.ok(home.picks.every(mesh => mesh.visible && mesh.geometry.attributes.position.count > 0));
  home.dispose();
});

test('leaving before the models arrive releases the scene and suppresses its redraw', async t => {
  let finish;
  t.mock.method(globalThis, 'fetch', request => new Promise(resolve => { finish = () => resolve(readAsset(request)); }));
  const onReady = t.mock.fn(), root = new Group(), home = buildHomestead(root, { onReady });
  home.dispose();
  finish();
  await home.ready;
  assert.equal(root.children.length, 0);
  assert.equal(home.picks.length, 0);
  assert.equal(onReady.mock.callCount(), 0);
});
