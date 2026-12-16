import * as T from 'three';
import { height } from '../../../server/valley/land.js';

export function echoes(scene) {
  let swarm, card;
  return (s, reduced, hidden) => {
    if (swarm) swarm.visible = false;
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
        c.fillText('SURVEY', 20, 121);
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
    if (e.kind !== 'glowbugs') return;
    if (!swarm) {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(24 * 3), 3));
      swarm = new T.Points(geometry, new T.PointsMaterial({
        color: 0xffe378, size: .17, transparent: true, depthWrite: false,
        blending: T.AdditiveBlending,
      }));
      swarm.frustumCulled = false;
      scene.add(swarm);
    }
    const t = reduced ? 3 : s.time - e.at;
    const points = swarm.geometry.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const d = Math.min(12, t * 1.64) + .29 * Math.sin(i * 1.8 + t * 2.6);
      const side = .37 * Math.sin(i * 4.1 + t);
      const x = e.x + Math.sin(e.yaw) * d + Math.cos(e.yaw) * side;
      const z = e.z - Math.cos(e.yaw) * d + Math.sin(e.yaw) * side;
      points.setXYZ(i, x, height(x, z) + .69 + .43 * Math.sin(i * .95 + t * 3.2), z);
    }
    points.needsUpdate = true;
    swarm.visible = true;
    swarm.material.opacity = life * .92;
  };
}
