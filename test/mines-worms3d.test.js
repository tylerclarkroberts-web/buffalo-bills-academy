// The 3D acid worms (client/src/mines/wormMesh.js, WormLayer.js): grotesque low-poly trilobites with a phone-sized
// budget, a writhe that is a little wrong, skittering legs, eyes that follow you, shell pieces and loose legs for the
// knife, and the flat fallback when there is no WebGL.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWorm, wormMaterials, wormTriangles, MAX_TRIS, MAX_MESHES } from '../client/src/mines/wormMesh.js';
import { createWormLayer } from '../client/src/mines/WormLayer.js';

const seeded = (s = 7) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
const meshes = (w) => { let n = 0; w.group.traverse((o) => { if (o.isMesh) n++; }); return n; };

test('a creature fits the phone budget: few triangles, few draw calls', () => {
  const mats = wormMaterials();
  for (let i = 1; i <= 5; i++) {
    const w = buildWorm(mats, { rand: seeded(i) });
    for (let t = 0; t < 60; t++) w.update(1 / 30, t % 2 ? { x: 0.3, y: 0.2 } : null);
    assert.ok(wormTriangles(w) <= MAX_TRIS, `${wormTriangles(w)} triangles`);
    assert.ok(meshes(w) <= MAX_MESHES, `${meshes(w)} meshes`);
    w.dispose();
  }
});

test('no WebGL: the layer does not start and the flat worms stand in', () => {
  const canvas = { getContext: () => null, addEventListener() {}, removeEventListener() {}, style: {}, width: 0, height: 0, clientWidth: 0, clientHeight: 0 };
  assert.equal(createWormLayer(canvas, {}), null);
  assert.equal(createWormLayer(null, {}), null);
});
