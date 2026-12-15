import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildStick, poseStick } from '../client/src/mines/stickMesh.js';
import { legendSparks, wildRenderer } from '../client/src/mines/wildRenderer.js';

function view() {
  const camera = new THREE.PerspectiveCamera(90, 1, .05, 10);
  return new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
}

test('wild light spill survives culling and the busiest view reuses its lights', () => {
  const scene = new THREE.Scene(), render = wildRenderer(scene), wilds = new Map();
  const lights = () => scene.children.filter(o => o.isPointLight);
  for (let i = 0; i < 5; i++) {
    const group = new THREE.Group(), glow = new THREE.PointLight('#deab19', 2, 3.2);
    group.position.set(i ? 50 : 6, 0, -3);
    group.add(glow); scene.add(group);
    wilds.set(i, { group, glow, mesh: new THREE.Object3D() });
  }
  const update = () => { scene.updateMatrixWorld(); render(wilds, view(), 100, false); };
  update();
  assert.equal(wilds.get(0).group.visible, false);
  assert.equal(lights().length, 2);
  assert.equal(lights().filter(l => l.intensity).length, 1, 'only the near glow spills into view');
  assert.equal(lights()[0].position.x, 6);
  for (const w of wilds.values()) w.group.position.x = 0;
  update();
  const all = lights();
  assert.equal(all.filter(l => l.intensity).length, 5, 'no close bug is starved of light');
  wilds.clear(); update();
  assert.equal(lights().length, 5);
  assert.ok(all.every(l => l.intensity === 0));
});

test('the tree lobster keeps its joints and hit target, pausing only unseen details', t => {
  const old = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ({
    fillRect() {}, getImageData: () => ({ data: new Uint8Array(4) }), putImageData() {},
  }) }) };
  t.after(() => { if (old === undefined) delete globalThis.document; else globalThis.document = old; });
  const stick = buildStick(), { group, hit } = stick;
  assert.equal(hit.parent, stick.body);
  assert.equal(stick.legs.length, 6);
  const scene = new THREE.Scene(), render = wildRenderer(scene), glow = new THREE.PointLight('#ffffff', 2, 5);
  scene.add(group); group.add(glow);
  const sparks = legendSparks(group);
  const wilds = new Map([[1, { group, stick, glow, sparks, mesh: hit }]]);
  let draws = 0;
  group.traverse(o => { if (o.isMesh && o.material.visible) draws++; });
  assert.ok(draws <= 42, 'stick and sparks used ' + draws + ' meshes');
  const update = (z, now, reduce = false) => {
    poseStick(stick, { x: 0, z, heading: 0, now, reduce, surface: { kind: 'floor' }, animate: false });
    scene.updateMatrixWorld(); render(wilds, view(), now, reduce);
  };
  update(-3, 90);
  const hip = stick.legs[0].hip, angle = hip.rotation.x, version = sparks.instanceMatrix.version;
  update(-30, 260);
  assert.equal(group.visible, false);
  assert.equal(group.position.z, -30);
  assert.equal(hip.rotation.x, angle);
  assert.equal(sparks.instanceMatrix.version, version);
  update(-3, 360);
  assert.ok(group.visible);
  assert.notEqual(hip.rotation.x, angle);
  assert.ok(sparks.instanceMatrix.version > version);
  update(-3, 500, true);
  const frozen = sparks.instanceMatrix.array.slice();
  update(-3, 850, true);
  assert.deepEqual(sparks.instanceMatrix.array, frozen);
  assert.equal(Math.abs(hip.rotation.x), 0);
  stick.dispose(); sparks.dispose(); sparks.geometry.dispose(); sparks.material.dispose();
});
