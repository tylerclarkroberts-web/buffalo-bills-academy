import * as THREE from 'three';
import { palette, positions, paint } from './shaftSupport.js';

export function supportGeometry() {
  const colors = palette.map(hex => new THREE.Color('#' + hex).toArray());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions.map(mm => mm / 1000), 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(paint.flatMap(i => [...colors[i], ...colors[i], ...colors[i]]), 3));
  geometry.computeVertexNormals();
  return geometry;
}

// One draw per repeated shape. Trim moving drops and decorative frames to the visible tunnel.
// Keep solid walls and cave-in cores at full range so they still occlude unfogged characters.
export function visibleInstances(scene, geometry, material, transforms) {
  const batch = new THREE.InstancedMesh(geometry, material, transforms.length);
  batch.frustumCulled = false;
  batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(batch);
  geometry.computeBoundingSphere();
  const bounds = new THREE.Sphere();
  return frustum => {
    let count = 0;
    for (const matrix of transforms) {
      bounds.copy(geometry.boundingSphere).applyMatrix4(matrix);
      if (frustum.intersectsSphere(bounds)) batch.setMatrixAt(count++, matrix);
    }
    batch.count = count;
    batch.instanceMatrix.needsUpdate = true;
  };
}

// Keep faces beside cave-ins too. Gaps in the rubble can expose the wall behind it.
export function wallFaces(grid, tile, height) {
  const faces = [];
  const directions = [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]];
  for (let z = 0; z < grid.length; z++) for (let x = 0; x < grid[z].length; x++) {
    if (grid[z][x] !== 1) continue;
    for (const [dx, dz, angle] of directions) {
      const neighbor = grid[z + dz]?.[x + dx];
      if (neighbor == null || neighbor === 1) continue;
      faces.push(new THREE.Matrix4().makeRotationY(angle).setPosition((x + dx / 2) * tile, height / 2, (z + dz / 2) * tile));
    }
  }
  return faces;
}
