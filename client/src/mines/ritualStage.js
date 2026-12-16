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

  function tick(t, { speaker, speech, cue, phase, reduced, elapsed, closeUp, gaze, watch } = {}) {
    const time = reduced ? 0 : t;
    const opening = phase === 'unlock' || phase === 'open';
    if (opening) openedAt ??= time;
    else openedAt = null;
    const e = elapsed ?? 0;
    const release = phase === 'open' ? 7 : phase === 'unlock' ? e : 0;
    // The hand turns under his fingers, then separate bolts pull free
    // before the lock rises vertically on its runners.
    const wind = smoothstep(release, 1.9, 2.31);
    const bolt = smoothstep(release, 2.3, 2.54);
    const lift = smoothstep(release, 2.85, 3.95);
    const gap = smoothstep(release, 3.6, 6);
    const start = handAngle(openedAt ?? time);
    Hands.rotation.z = start + (turn + .1 - start) * wind;
    Dial.position.y = 3 + 3.6 * lift;
    Dial.position.z = -4.78 + .57 * smoothstep(release, 2.6, 3.1);
    for (const side of [-1,1]) {
      const bar = side < 0 ? joints.BoltLeft : joints.BoltRight;
      bar.position.set(-side * .678 * bolt, Dial.position.y - 3, Dial.position.z + 4.78);
    }
    GateLeft.position.x = -1.33 * gap;
    GateRight.position.x = 1.33 * gap;
    paint.color.setScalar(closeUp ? .38 : 1);
    glow.color.setScalar(closeUp ? .38 : 1);
    const bindings = cast(time, { phase, speaker, speech, cue, reduced, closeUp, e, release, gaze, watch });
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
