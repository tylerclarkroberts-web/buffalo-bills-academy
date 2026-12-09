// Guest fighters who already exist in the game as low-poly models (server/throwdown/fighters.js, look.model): the
// Foreman (mines/foremanScene.js), Nosferstu, the visitor from the tunnels (mines/visitorMesh.js), and the Heeshee
// Mazode (mines/heesheeMesh.js). Each is the same model the mines draw, stood on y = 0, facing +z, scaled to a height.
// All of it is code (no picture files), so nothing here is private.
import * as THREE from 'three';
import { buildForemanRig } from '../mines/foremanScene.js';
import { buildVisitor } from '../mines/visitorMesh.js';
import { buildHeeshee } from '../mines/heesheeMesh.js';

const BUILD = {
  foreman: () => ({ root: buildForemanRig().rig }),
  visitor: () => { const v = buildVisitor(); v.group.visible = true; for (const m of v.mats) { m.transparent = false; m.opacity = 1; m.fog = false; } return { root: v.group }; },
  heeshee: () => { const h = buildHeeshee(); h.group.visible = true; return { root: h.group, parts: h }; },
};
export const MODELS = Object.keys(BUILD);

/** One model, feet on y = 0 and centred, scaled so it stands `height` units tall. `height` comes back as built. */
export function buildGuestModel(name, height) {
  const { root, parts } = BUILD[name]();
  const holder = new THREE.Group(); holder.add(root);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3());
  const k = height / Math.max(0.01, size.y);
  root.scale.multiplyScalar(k);
  root.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, -((box.min.z + box.max.z) / 2) * k);
  return { holder, parts: parts || null, width: Math.max(size.x, size.z) * k };
}
