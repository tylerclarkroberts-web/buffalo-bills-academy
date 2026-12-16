import * as T from 'three';
import { ritualCast, ritualMagic } from './ritualCast.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// The export keeps all hinge positions relative to their parent. Each load owns
// its meshes so leaving the shrine during a download can safely dispose it.
async function paintedStage(url) {
  const { scene: root } = await new GLTFLoader().loadAsync(url.href);
  const paint = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const glow = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  const joints = {};
  root.traverse(node => {
    if (!node.isMesh) return;
    joints[node.name] = node;
    node.material.dispose();
    const lit = node.name.startsWith('Lit');
    node.material = lit ? glow : paint;
    node.castShadow = !lit && node.name !== 'Temple' && node.name !== 'Cavern';
    node.receiveShadow = !lit;
  });

  return { root, joints, paint, glow };
}

export function loadPressStage() {
  return paintedStage(new URL('./assets/press.glb', import.meta.url));
}

export async function loadRitualStage() {
  const { root, joints, paint, glow } = await paintedStage(new URL('./assets/ritual.glb', import.meta.url));
  const { Dial, Hands, GateLeft, GateRight } = joints;
  const cast = ritualCast(root, joints);
  const magic = ritualMagic(root);
  const { smoothstep } = T.MathUtils;
  let openedAt = null;
  const turn = 2 * Math.PI;
  const handAngle = t => Math.floor(t % 52) * turn / 52;

  function tick(t, { speaker, phase, reduced, elapsed, closeUp, gaze } = {}) {
    const time = reduced ? 0 : t;
    const opening = phase === 'open';
    if (opening) openedAt ??= time;
    else openedAt = null;
    const e = elapsed ?? (opening ? time - openedAt : 0);
    const release = !opening ? 0 : reduced ? 4 : e;
    // The second hand latches on thirteen. The broken seal retreats into
    // the cornice before the two door leaves travel into the pyramid.
    const wind = smoothstep(release, 0, 1.26);
    const lift = smoothstep(release, 1.26, 1.92);
    const gap = smoothstep(release, 1.5, 3.12);
    const start = handAngle(openedAt ?? time);
    Hands.rotation.z = start + (2 * turn + .1 - start) * (1 - (1 - wind) ** 2);
    Dial.position.y = 3 + 1.43 * lift;
    Dial.position.z = -4.78 + .42 * Math.sin(lift * Math.PI);
    Dial.scale.setScalar(1 - lift);
    Dial.visible = lift < 1;
    GateLeft.position.x = -1.33 * gap;
    GateRight.position.x = 1.33 * gap;
    paint.color.setScalar(closeUp ? .38 : 1);
    glow.color.setScalar(closeUp ? .38 : 1);
    const bindings = cast(time, { phase, speaker, reduced, closeUp, e, release, gaze });
    magic(time, bindings, { closeUp, release, reduced, wind, gap });
  }

  function dispose() {
    const geometries = new Set(), paints = new Set();
    root.traverse(node => {
      if (node.geometry) geometries.add(node.geometry);
      if (node.material) paints.add(node.material);
      if (node.isInstancedMesh) node.dispose();
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of paints) material.dispose();
    root.removeFromParent();
  }
  tick(0);
  return { root, tick, dispose };
}
