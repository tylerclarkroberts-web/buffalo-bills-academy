// Smoke test: the 3D characters and scenery no other test draws build and pose without throwing or producing NaN.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NPC_BY_ID } from '../server/engine/npc-miners.js';
import { buildHeeshee, poseHeeshee } from '../client/src/mines/heesheeMesh.js';
import { buildNpc, poseNpc, stumbleNpc, showSmokes } from '../client/src/mines/npcMesh.js';
import { roomFaun } from '../client/src/room/faun.js';
import { homesteadLandscape } from '../client/src/room/landscape.js';

const sound = (root, name) => {
  let meshes = 0;
  root.updateMatrixWorld(true);
  root.traverse((part) => {
    assert.ok(part.matrixWorld.elements.every(Number.isFinite), `${name}: a bad pose`);
    if (!part.isMesh) return;
    meshes++;
    assert.ok(part.geometry.attributes.position.array.every(Number.isFinite), `${name}: a bad vertex`);
  });
  assert.ok(meshes > 0, `${name}: nothing to draw`);
};

test('the Heeshee, the old-timers, the room faun and the yard all build and pose', () => {
  const heeshee = buildHeeshee();
  for (const pose of [{}, { moving: true }, { lunge: 1, fan: 1, snap: 1 }, { carry: true, laugh: 1 }, { reduce: true }]) {
    poseHeeshee(heeshee, 900, pose); sound(heeshee.group, 'Heeshee');
  }
  for (const npc of Object.values(NPC_BY_ID)) {
    const m = buildNpc(npc), run = () => { for (let t = 0; t < 1.5; t += 0.05) poseNpc(m, 0.05, t * 1000); sound(m.group, npc.id); };
    run(); stumbleNpc(m, { x: 0.3, z: -1 }, 7); run();
    m.down = true; showSmokes(m, 2); run();
    m.down = false; run();
  }
  sound(roomFaun(), 'room faun');
  sound(homesteadLandscape(), 'yard');
});
