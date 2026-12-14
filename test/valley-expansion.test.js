import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  CORE_LIMIT,
  LIMIT,
  MAX_WADE,
  blocked,
  clearLine,
  height,
  region,
  regions,
  waterDepth,
} from '../server/valley/land.js';
import { makeLandscape } from '../client/src/valley/landscape.js';
import { disposeTree } from '../client/src/valley/facets.js';

const diagonals = [
  [-1, 1],
  [1, 1],
  [-1, -1],
  [1, -1],
];

test('old region IDs survive up to the former wall and the four outer trails are open', () => {
  assert.equal(CORE_LIMIT, 456);
  assert.equal(LIMIT, 700);
  assert.deepEqual(regions.slice(4), ['Fern Hollow', 'Glasswood', 'Salt Flats', 'Cinder Ridge']);
  for (const [i, [sx, sz]] of diagonals.entries()) {
    const point = (r) => ({ x: sx * r, z: sz * r });
    assert.equal(region(sx * CORE_LIMIT, sz * CORE_LIMIT), i);
    assert.equal(region(sx * (CORE_LIMIT + 1), sz), i + 4);
    assert.equal(region(sx, sz * (CORE_LIMIT + 1)), i + 4);
    assert.ok(clearLine(point(CORE_LIMIT), point(LIMIT)), regions[i + 4]);
    assert.ok(!blocked(sx * LIMIT, sz * LIMIT));
    assert.ok(blocked(sx * (LIMIT + 1), sz));
    assert.ok(blocked(sx, sz * (LIMIT + 1)));
  }
});

test('miners can reach most of each region and wade into the salt pans from camp', () => {
  // Flood the survey grid, checking every edge against actual movement obstacles.
  // An 8 m grid can miss small gaps between rocks, hence a little tolerance.
  const step = 8;
  const key = (x, z) => x * (2 * LIMIT + 1) + z;
  const visited = new Set([key(0, 0)]),
    queue = [{ x: 0, z: 0 }];
  const reached = regions.map(() => 0),
    open = regions.map(() => 0);
  let shallows = 0;
  for (const p of queue) {
    const area = region(p.x, p.z);
    reached[area]++;
    if (area === 6 && waterDepth(p.x, p.z) > 0) shallows++;
    for (const [dx, dz] of [
      [step, 0],
      [-step, 0],
      [0, step],
      [0, -step],
    ]) {
      const x = p.x + dx,
        z = p.z + dz;
      if (visited.has(key(x, z)) || blocked(x, z) || !clearLine(p, { x, z })) continue;
      visited.add(key(x, z));
      queue.push({ x, z });
    }
  }
  const edge = Math.floor(LIMIT / step) * step;
  for (let x = -edge; x <= edge; x += step)
    for (let z = -edge; z <= edge; z += step) if (!blocked(x, z)) open[region(x, z)]++;
  for (const [i, name] of regions.entries()) assert.ok(reached[i] > open[i] * 0.95, name);
  assert.ok(shallows > reached[6] / 5);
  assert.ok(waterDepth(-127, -567) > MAX_WADE && blocked(-127, -567));
  assert.ok(height(527, -568) > height(581, -568) + 20, 'the crater has a raised rim');
});

test('walking across a streaming boundary keeps nearby plants, including those underfoot', () => {
  const scene = new THREE.Scene();
  const update = makeLandscape(scene);
  for (const [x, z] of [
    [-130, 124],
    [-501, 545],
    [550, 558],
    [149, 125],
    [95, -215],
  ]) {
    const patch = () => {
      const nearby = new Set();
      for (const m of scene.children) {
        if (!m.isInstancedMesh) continue;
        for (let i = 0; i < m.count; i++) {
          const transform = m.instanceMatrix.array.subarray(i * 16, i * 16 + 16);
          if (Math.hypot(transform[12] - x, transform[14] - z) < 20) {
            nearby.add(
              m.name + ':' + transform.join(',') + ':' + m.instanceColor.array.subarray(i * 3, i * 3 + 3).join(',')
            );
          }
        }
      }
      return nearby;
    };
    update(x - 5.1, z, 0, 0.5, 'clear', false, false, 2);
    const expected = patch();
    assert.ok(expected.size > 100);
    for (const [dx, low] of [
      [0, false],
      [5.1, false],
      [5.1, true],
      [0, true],
      [-5.1, true],
    ]) {
      update(x + dx, z, 1, 0.5, 'clear', low, false, 2);
      const current = patch();
      assert.equal(current.size, expected.size, 'nearby instance count');
      for (const plant of expected) assert.ok(current.has(plant), 'species, tint and transform remain stable');
    }
  }
  disposeTree(scene);
});

test('Red Gorge forest roots use the existing collision map and clear out beyond the river', () => {
  const scene = new THREE.Scene();
  const update = makeLandscape(scene);
  update(95, -215, 0, 0.5, 'clear', false, false, 2, {}, 'ultra');
  const batches = ['tree ferns', 'strata', 'cycads', 'horsetails', 'sedge'].map((name) =>
    scene.getObjectByName('Gorge ' + name)
  );
  for (const mesh of batches) {
    assert.ok(mesh.visible && mesh.count > 0 && mesh.receiveShadow);
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
    for (let i = 0; i < mesh.count; i++) {
      const [x, y, z] = mesh.instanceMatrix.array.subarray(i * 16 + 12, i * 16 + 15);
      assert.equal(region(x, z), 3);
      assert.ok(Math.abs(y - height(x, z)) < 0.14, mesh.name + ' follows the bank');
      if (mesh.castShadow) assert.ok(blocked(x, z, true), mesh.name + ' stays on an existing obstacle');
    }
  }
  assert.ok(batches[0].castShadow && batches[1].castShadow);
  const detail = scene.getObjectByName('conifer').geometry;
  const distant = scene.getObjectByName('fir').geometry;
  assert.ok(distant.attributes.position.count < detail.attributes.position.count / 2);
  detail.computeBoundingBox();
  distant.computeBoundingBox();
  assert.equal(detail.boundingBox.max.y, distant.boundingBox.max.y, 'crown height survives the handoff');
  update(-430, 220, 1, 0.5, 'clear', true, true, 2);
  assert.ok(batches.every((mesh) => !mesh.visible && !mesh.count));
  disposeTree(scene);
});

test('detail changes fade at render frequency without rebuilding the forest on every frame', () => {
  const scene = new THREE.Scene();
  const update = makeLandscape(scene);
  update(149, 125, 0, 0.5, 'clear', false, false);
  const tree = scene.getObjectByName('amber');
  const shader = { vertexShader: '', fragmentShader: '', uniforms: {} };
  tree.material.onBeforeCompile(shader);
  const { viewScale, walker, coverBand } = shader.uniforms;
  const far = { vertexShader: '', fragmentShader: '', uniforms: {} };
  scene.getObjectByName('distant').material.onBeforeCompile(far);
  assert.deepEqual(coverBand.value.toArray().slice(0, 2), far.uniforms.coverBand.value.toArray().slice(2));
  const version = tree.instanceMatrix.version;
  const full = viewScale.value;
  update(150, 125, 0, 0.5, 'clear', true, true, 1 / 60);
  const partial = viewScale.value;
  assert.equal(walker.value.x, 150);
  assert.equal(tree.instanceMatrix.version, version);
  update(150, 125, 0, 0.5, 'clear', true, true, 2);
  assert.ok(full > partial && partial > viewScale.value);
  assert.ok(tree.instanceMatrix.version > version);
  disposeTree(scene);
});

test('each outer habitat streams distinct, finite vegetation and ground in both detail modes', () => {
  const scene = new THREE.Scene();
  const update = makeLandscape(scene);
  for (const low of [false, true]) {
    const habitats = new Set();
    for (const [sx, sz] of diagonals) {
      update(560 * sx, 560 * sz, 24, 0.42, 'clear', low, low, 2);
      const active = [];
      for (const obj of scene.children) {
        if (obj.isInstancedMesh && obj.count) {
          assert.ok(obj.instanceMatrix.array.every(Number.isFinite));
          active.push(obj.id);
        }
        if (obj.geometry?.index && obj.geometry.attributes.color) {
          assert.ok(obj.geometry.attributes.color.array.every(Number.isFinite));
        }
      }
      habitats.add(active.join(','));
    }
    assert.equal(habitats.size, 4);
  }
  disposeTree(scene);
});
