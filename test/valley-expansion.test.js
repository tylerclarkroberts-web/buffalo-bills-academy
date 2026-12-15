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
  habitat,
  trees,
  rimDistance,
  region,
  regions,
  waterDepth,
} from '../server/valley/land.js';
import { lavaFlows } from '../server/valley/lava.js';
import { makeLandscape } from '../client/src/valley/landscape.js';
import { disposeTree } from '../client/src/valley/facets.js';

const diagonals = [
  [-1, 1],
  [1, 1],
  [-1, -1],
  [1, -1],
];

test('the four diagonal approaches reach their original districts inside a rounded rim', () => {
  assert.deepEqual(regions.slice(4), ['Fern Hollow', 'Glasswood', 'Salt Flats', 'Cinder Ridge']);
  assert.ok(blocked(608, 0, true) && !blocked(-608, 0, true), 'eastern cliffs reach farther inland');
  assert.ok(blocked(132, -612, true) && !blocked(-132, -612, true), 'the salt pans open to the north');
  for (const path of lavaFlows) {
    for (const [x, z, radius] of path) assert.ok(rimDistance(x, z) > radius, 'lava stays on the valley floor');
  }
  // The playable outline must fit inside the saved world and the chart.
  for (let t = -LIMIT; t <= LIMIT; t++) {
    for (const edge of [-LIMIT, LIMIT]) {
      assert.ok(rimDistance(t, edge) < 0 && rimDistance(edge, t) < 0);
    }
  }
  for (const [i, [sx, sz]] of diagonals.entries()) {
    const point = (r) => ({ x: sx * r, z: sz * r });
    assert.equal(region(sx * 230, sz * 230), i);
    assert.equal(region(sx * CORE_LIMIT, sz * CORE_LIMIT), i + 4);
    assert.ok(clearLine(point(CORE_LIMIT), point(590)), regions[i + 4]);
    assert.ok(!blocked(sx * 590, sz * 590));
    assert.ok(rimDistance(sx * 665, sz * 665) < 0 && blocked(sx * 665, sz * 665, true));
    assert.ok(blocked(sx * (LIMIT + 1), sz));
    assert.ok(blocked(sx, sz * (LIMIT + 1)));
  }
});

test('the marsh follows a river bend, with a soft transition on either bank', () => {
  for (const [x, z] of [[-400, -135], [-375, -145], [-350, -162], [-325, -186]]) {
    assert.ok(waterDepth(x, z) > 0);
    assert.equal(region(x, z - 5), 2);
    assert.equal(region(x, z + 5), 0);
    assert.ok(Math.abs(habitat(x, z).north - .5) < .03);
    assert.ok(habitat(x, z - 20).north > .8);
    assert.ok(habitat(x, z + 20).north < .2);
  }
});

test('the camp clearing opens into jungle on every side', () => {
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const cover = (r) => habitat(r * Math.sin(a), r * Math.cos(a));
    assert.equal(cover(58).meadow, 1);
    assert.ok(cover(109).jungle > .8);
    assert.equal(cover(260).jungle, 0);
    const sector = trees.filter((o) => o.jungle && Math.hypot(o.x, o.z) < 165 &&
      Math.cos(Math.atan2(o.x, o.z) - a) > Math.cos(Math.PI / 8));
    assert.ok(sector.length >= 5, 'tree cover on bearing ' + i * 45);
    assert.ok(sector.every((o) => blocked(o.x, o.z, true)));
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
