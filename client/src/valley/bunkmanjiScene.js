// Bunkmanji in the valley's 3D: the outcrop it is buried in, and whichever haunting the server says is coming.
import * as THREE from 'three';
import { buriedPatch, createHazard, disposeObject } from '../bunkmanji/hazards3d.js';
import { bunkmanjiSpot13 } from '../../../server/engine/bunkmanji.js';
import { height } from '../../../server/valley/land.js';

export function makeBunkmanji(scene) {
  const spot = bunkmanjiSpot13(), ground = height(spot.x, spot.z);
  const rock = new THREE.Group();
  rock.position.set(spot.x, ground, spot.z);
  rock.rotation.y = spot.yaw; // its flat face (+z here) looks back at camp
  const stone = new THREE.MeshLambertMaterial({ color: '#6f6258', flatShading: true });
  for (const [x, y, z, r, sy] of [[0, 0.9, -0.55, 1.35, 1.25], [-1.1, 0.45, -0.3, 0.8, 1], [1.15, 0.55, -0.45, 0.9, 1.1], [0.3, 2.1, -0.8, 0.75, 1], [-0.55, 1.6, -0.9, 0.7, 1.2]]) {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), stone);
    m.position.set(x, y, z); m.scale.y = sy; m.rotation.set(x, y * 2, z); m.castShadow = true; rock.add(m);
  }
  const wall = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.8, 0.7), stone);
  wall.position.set(0, 0.85, 0.45); rock.add(wall);
  scene.add(rock);
  let patch = null, opened = null, haunt = null;
  const drop = () => { haunt?.h.dispose(); haunt = null; };
  return {
    update(s, me, yaw) {
      const b = s.bunkmanji;
      rock.visible = !!b && Math.hypot(me.x - spot.x, me.z - spot.z) < 160;
      if (b && opened !== b.found) {
        if (patch) { rock.remove(patch); disposeObject(patch); }
        opened = b.found; patch = buriedPatch({ opened }); patch.position.set(0, 0.95, 0.81); rock.add(patch);
      }
      const e = b?.event;
      if (!e) return drop();
      if (haunt?.id !== e.id) {
        drop();
        // Off to one side of where the camera looks, so the miner is not standing in front of it.
        const from = yaw + 0.5;
        haunt = { id: e.id, angle: Math.atan2(Math.sin(from), -Math.cos(from)), start: performance.now() - e.age * 1000, h: createHazard(e.kind, { far: 11 }) };
        scene.add(haunt.h.group);
      }
      haunt.h.group.position.set(me.x, height(me.x, me.z), me.z);
      haunt.h.group.rotation.y = haunt.angle;
      haunt.h.update((performance.now() - haunt.start) / 1000, { rescued: !!e.result?.rescued });
    },
    dispose() { drop(); scene.remove(rock); disposeObject(rock); },
  };
}
