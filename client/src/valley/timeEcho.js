import * as T from 'three';
import { makeMiner } from './figures.js';
import { minerPortrait } from './minerFace.js';
import { disposeTree } from './facets.js';
import { height } from '../../../server/valley/land.js';

export function echoes(scene) {
  let ghost, card, prior;
  return (s, me, time, reduced, hidden, fieldPortrait) => {
    if (ghost) ghost.mesh.visible = false;
    if (card) card.visible = false;
    const e = s.slip;
    if (hidden || !e) return;
    const life = Math.min(1, s.time - e.at, e.until - s.time);
    if (e.kind === 'timecard') {
      if (!card) {
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 208;
        const c = canvas.getContext('2d');
        c.fillStyle = '#f0cc87';
        c.fillRect(0, 0, 128, 208);
        c.fillStyle = '#311705';
        c.font = 'bold 19px monospace';
        c.fillText('ACID MINE', 12, 28);
        for (let i = 0; i < 9; i++) {
          c.fillRect(9, 46 + 16 * i, 110, 2);
          c.fillRect(12 + ((i * 37) % 93), 50 + 16 * i, 7, 8);
        }
        c.fillStyle = '#880a07';
        c.font = 'bold 24px monospace';
        c.fillText('DECEASED', 6, 121);
        card = new T.Mesh(
          new T.PlaneGeometry(0.35, 0.58),
          new T.MeshBasicMaterial({ map: new T.CanvasTexture(canvas), side: T.DoubleSide })
        );
        scene.add(card);
      }
      card.position.set(e.x, height(e.x, e.z) + 0.95, e.z);
      card.rotation.set(-0.67, -e.yaw, 0.32);
      card.visible = true;
      card.scale.setScalar(life);
    }
    if (e.kind !== 'double') return;
    if (ghost && fieldPortrait && ghost.portrait !== fieldPortrait) {
      // A camp change replaced the field actor, which owns the shared map.
      ghost.mesh.material.map = null;
      disposeTree(ghost.mesh);
      ghost = null;
    }
    if (!ghost) {
      ghost = makeMiner(me.id, null, me.colors, fieldPortrait ?? minerPortrait(me));
      ghost.mesh.material.transparent = true;
      ghost.mesh.material.depthWrite = false;
      ghost.mesh.material.color.setHex(0x67abac);
      scene.add(ghost.mesh);
    }
    const dt = Math.max(0, Math.min(0.08, time - (prior ?? time)));
    prior = time;
    const elapsed = s.time - e.at;
    const d = reduced ? 4 : Math.min(12, elapsed * 1.8);
    const x = e.x + Math.sin(e.yaw) * d,
      z = e.z - Math.cos(e.yaw) * d;
    const mesh = ghost.mesh;
    mesh.position.set(x, height(x, z), z);
    mesh.rotation.y = Math.PI - e.yaw - (reduced ? 0 : Math.PI * T.MathUtils.smoothstep(elapsed, 6.5, 7.4));
    mesh.visible = true;
    ghost.pose(time, dt, d < 12 && !reduced ? 1.8 : 0, {}, reduced);
    mesh.material.opacity = life * 0.68;
    mesh.material.emissive.setRGB(0.023, 0.21, 0.19);
  };
}
