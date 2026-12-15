import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// The export keeps all hinge positions relative to their parent. Each load owns
// its meshes so leaving the shrine during a download can safely dispose it.
async function paintedStage(url) {
  const { scene: root } = await new GLTFLoader().loadAsync(url.href);
  const paint = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const glow = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  const joints = {};
  const buffers = [];
  root.traverse(node => {
    if (!node.isMesh) return;
    joints[node.name] = node;
    buffers.push(node.geometry);
    node.material.dispose();
    const lit = node.name.startsWith('Lit');
    node.material = lit ? glow : paint;
    node.castShadow = !lit && node.name !== 'Temple' && node.name !== 'Cavern';
    node.receiveShadow = !lit;
  });

  return { root, joints, buffers, paint, glow };
}

export function loadPressStage() {
  return paintedStage(new URL('./assets/press.glb', import.meta.url));
}

export async function loadRitualStage() {
  const { root, joints, buffers, paint, glow } = await paintedStage(new URL('./assets/ritual.glb', import.meta.url));
  let lastTime = 0, openedAt = null;
  let auditorTalk = 0, witnessTalk = 0, bow = 0;
  const turn = 2 * Math.PI;
  const handAngle = t => Math.floor(t % 52) * turn / 52;

  function tick(t, { speaker, phase, reduced } = {}) {
    const time = reduced ? 0 : t;
    const ease = reduced ? 1 : 1 - Math.exp(-9 * Math.max(0, time - lastTime));
    lastTime = time;
    auditorTalk += (Number(!reduced && speaker === 'auditor') - auditorTalk) * ease;
    witnessTalk += (Number(!reduced && speaker === 'witness') - witnessTalk) * ease;
    bow += (Number(phase === 'ledge' || phase === 'fall') - bow) * ease;
    const { Auditor, Witness, LocustHead, MothHead, Stamp, Scroll, Hands, WingL, WingR } = joints;
    const breath = Math.sin(time * 1.6);
    const pulse = Math.sin(time * 7.3);
    const flutter = Math.sin(time * 2.3) * .045;
    Auditor.rotation.y = .52;
    Witness.rotation.y = -.52;
    LocustHead.rotation.x = .08 + bow * .24 + auditorTalk * pulse * .067 + breath * .021;
    LocustHead.rotation.y = .04 + .12 * Math.sin(time * .84);
    MothHead.rotation.x = .13 + bow * .15 + witnessTalk * pulse * .065 - .047 * breath;
    MothHead.rotation.z = -.073 + flutter;
    Stamp.rotation.x = auditorTalk * (-.28 + pulse * .081) - .043 * breath;
    Scroll.rotation.x = witnessTalk * (-.16 + .028 * pulse) + .041 * breath;
    WingL.rotation.y = -.27 + flutter;
    WingR.rotation.y = .27 - flutter;
    if (phase === 'open') {
      // The second hand spins backwards before latching on hour thirteen.
      openedAt ??= time;
      const amount = reduced ? 1 : Math.min(1, Math.max(0, (time - openedAt) / 2.2));
      const start = handAngle(openedAt);
      Hands.rotation.z = start + (2 * turn + .1 - start) * (1 - (1 - amount) ** 2);
    } else {
      openedAt = null;
      Hands.rotation.z = handAngle(time);
    }
  }

  function dispose() {
    for (const geometry of buffers) geometry.dispose();
    paint.dispose();
    glow.dispose();
    root.removeFromParent();
  }
  tick(0);
  return { root, tick, dispose };
}
