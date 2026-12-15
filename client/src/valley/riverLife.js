import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { waterLevel, waterDepth } from '../../../server/valley/land.js';
import { diveSites } from '../../../server/valley/diving.js';
import { disposeTree } from './facets.js';

// Elliptical reaches surveyed against the low-tide bed. The two gravel fords,
// mineral springs and exposed rocks stay clear of even the outermost fins.
const reaches = [
  [30, -147, 7.4, -0.87],
  [54, -167, 4.8, -0.74],
  [71, -171, 7.4, -0.74],
  [86, -188, 7.4, -0.92],
  [135, -214, 7.4, 0],
  [158, -205, 7.4, 0.51],
  [184, -198, 7.4, -0.12],
  [241, -272, 7.4, -1.5],
  [266, -304, 7.4, -1.3],
  [290, -327, 7.4, -0.93],
  [339, -280, 7.4, 0.97],
  [379, -322, 7.4, 0.92],
  [405, -310, 7.4, -0.3],
  ...diveSites.map(({ x, z }) => [x, z, 7.4, 0, true]),
].map(([x, z, radius, slope, reef]) => {
  const length = Math.hypot(1, slope);
  return { x, z, radius, reef, dx: 1 / length, dz: slope / length };
});
const { cos, sin, min, max } = Math;
const loadFish = () => new GLTFLoader().loadAsync(new URL('./assets/bothriolepis.glb', import.meta.url).href);

// One Blender hierarchy supplies joint pivots for every fish. Copy the seven
// posed world matrices to instance buffers instead of cloning seven draws per animal.
function shoal(parent, model) {
  const parts = ['Armor', 'Tail', 'Fluke', 'PectoralL', 'PectoralR', 'TipL', 'TipR'].map((name) =>
    model.getObjectByName(name)
  );
  if (parts.some((node) => !node?.isMesh)) throw new Error('Invalid Bothriolepis rig');
  const [, tail, fluke, left, right, tipL, tipR] = parts;
  const meshes = parts.map((node) => {
    const mesh = new T.InstancedMesh(node.geometry, node.material, reaches.length * 4);
    mesh.name = 'Bothriolepis ' + node.name;
    mesh.material.color.setScalar(1.3);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.visible = false;
    parent.add(mesh);
    return mesh;
  });
  // Stay on the surveyed beds. A passing sailback breaks the formation
  // as each fish accelerates past it and then settles on the far side.
  const schools = new Map(reaches.map((r) => [r, [0, 0, 0, 0]]));
  let previous;
  return (x, z, time, sea, low, reduced, dinosaurs = []) => {
    const dt = reduced ? 0 : min(0.1, max(0, time - (previous ?? time)));
    previous = time;
    const t = reduced ? 0 : time;
    const range = low ? 19 : 32;
    let count = 0;
    for (const r of reaches) {
      if (Math.abs(r.x - x) > range + r.radius || Math.abs(r.z - z) > range + r.radius) continue;
      const phase = t * (1.1 / r.radius) + r.x * 0.91;
      const school = schools.get(r);
      const sail =
        !reduced &&
        dinosaurs.find(
          (d) => d.species === 'spinosaurus' && d.swimming && d.fade > 0 && Math.hypot(d.x - r.x, d.z - r.z) < 20
        );
      for (let i = 0; i < 4; i++) {
        // Small lag and a wider turn for the adult at the front of each group.
        const a = phase - 0.68 * i + 0.16 * sin(phase * 2 - i) + (reduced ? 0 : school[i]);
        const u = r.radius * (1 - i * 0.074);
        const v = r.radius * (i % 2 ? 0.33 : 0.51);
        const px = r.x + u * cos(a) * r.dx - v * sin(a) * r.dz;
        const pz = r.z + u * cos(a) * r.dz + v * sin(a) * r.dx;
        const d = Math.hypot(px - x, pz - z);
        if (d >= range) continue;
        if (sail) {
          const escape = max(0, 1 - Math.hypot(px - sail.x, pz - sail.z) / 13);
          school[i] += (dt * (6.8 + i * 0.64) * escape) / u;
        } else if (i && school[i] !== school[0] && !reduced) {
          // Let stragglers close up again without swimming backwards.
          const gap = school[0] - school[i];
          school[i] += max(-dt * 0.07, min(dt * 0.34, Math.atan2(sin(gap), cos(gap))));
        }
        const stroke = t * (4.1 + i * 0.39) + i * 2 + r.z + (reduced ? 0 : school[i] * 14);
        const size = (1.83 - i * 0.24) * min(1, (range - d) / 6);
        const depth = r.reef
          ? max(0.35, waterDepth(px, pz, sea) - (1.7 + 0.39 * i + 0.47 * cos(a * 3.0 + i)))
          : 0.32 + 0.048 * cos(a * 3.0 + i);
        model.position.set(px, waterLevel(px, pz, sea) - depth, pz);
        const yaw = Math.atan2(-u * sin(a) * r.dx - v * cos(a) * r.dz, -u * sin(a) * r.dz + v * cos(a) * r.dx);
        model.rotation.set(0.04 * sin(a * 3), yaw - 0.043 * sin(stroke), -0.073, 'YXZ');
        model.scale.setScalar(size);
        tail.rotation.y = 0.22 * sin(stroke);
        fluke.rotation.y = 0.35 * sin(stroke - 0.82);
        left.rotation.y = -(right.rotation.y = 0.12 * sin(stroke * 0.5));
        tipL.rotation.y = -(tipR.rotation.y = 0.22 * sin(stroke * 0.5 - 0.68));
        model.updateMatrixWorld();
        for (let j = 0; j < parts.length; j++) meshes[j].setMatrixAt(count, parts[j].matrixWorld);
        count++;
      }
    }
    for (const mesh of meshes) {
      mesh.count = count;
      mesh.visible = count > 0;
      if (count) mesh.instanceMatrix.needsUpdate = true;
    }
    return count;
  };
}

export function riverLife(scene, load = loadFish) {
  let draw,
    pending,
    disposed = false;
  return {
    update(x, z, time, sea, low, reduced, dinosaurs) {
      if (disposed) return;
      if (draw) return draw(x, z, time, sea, low, reduced, dinosaurs);
      // Fetch once on approach. The ambient schools still work if offline.
      if (!pending && reaches.some((r) => Math.hypot(x - r.x, z - r.z) < 85)) {
        pending = load()
          .then(({ scene: model }) => {
            if (disposed) disposeTree(model);
            else {
              try {
                draw = shoal(scene, model);
              } catch (error) {
                disposeTree(model);
                throw error;
              }
            }
          })
          .catch(() => {});
      }
      return 0;
    },
    dispose() {
      // Attached geometry and materials are owned by disposeTree(scene).
      disposed = true;
    },
  };
}
