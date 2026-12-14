import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Run once, before attaching animated meshes, lights or hit targets. Each group is
// a separate joint. Only explicitly listed flat Lambert paints can share a shader.
export function batchJoints(root, paints = []) {
  const painted = paints.length ? new THREE.MeshLambertMaterial({ flatShading: true, vertexColors: true }) : null;
  const joints = [];
  root.traverse(o => { if (o.isGroup) joints.push(o); });
  for (const joint of joints) {
    const batches = new Map();
    for (const piece of joint.children) {
      if (!piece.isMesh) continue;
      const material = paints.includes(piece.material) ? painted : piece.material;
      if (!batches.has(material)) batches.set(material, []);
      batches.get(material).push(piece);
    }
    for (const [material, pieces] of batches) {
      if (material !== painted && pieces.length === 1) continue;
      const indexed = pieces.every(piece => piece.geometry.index);
      const baked = pieces.map(piece => {
        piece.updateMatrix();
        const geo = !indexed && piece.geometry.index ? piece.geometry.toNonIndexed() : piece.geometry.clone();
        geo.applyMatrix4(piece.matrix);
        if (material === painted) {
          const rgb = new Float32Array(geo.attributes.position.count * 3);
          for (let i = 0; i < rgb.length; i += 3) piece.material.color.toArray(rgb, i);
          geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
        }
        joint.remove(piece);
        return geo;
      });
      joint.add(new THREE.Mesh(mergeGeometries(baked), material));
      baked.forEach(geo => geo.dispose());
    }
  }
}
