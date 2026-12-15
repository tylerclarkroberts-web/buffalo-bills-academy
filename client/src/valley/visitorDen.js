import * as T from 'three';
import { den, sections, resident, denBlocked } from '../../../server/valley/den.js';
import { buildVisitor } from '../mines/visitorMesh.js';
import { Facets, randomStream } from './facets.js';
import { makeVisitorRelics } from './visitorRelics.js';

const { sin, cos, PI } = Math;
const V = T.Vector3;

// Fold one continuous skin over the chamber and back along its roof.
// The inner ring follows the walkable outline. The broken outer strata
// and mineral teeth can vary without changing the width of the passage.
function outcrop() {
  const f = new Facets(), rand = randomStream(133713);
  const shale = [0x433b3b, 0x68534a, 0x554641, 0x50484a, 0x756253];
  function stitch(a, b, dark) {
    for (let j = 1; j < a.length; j++) {
      const c = shale[Math.floor(rand() * shale.length)];
      const shade = (dark ? 0.54 : 1) * (0.67 + rand() * 0.5);
      f.tri(a[j - 1], b[j - 1], a[j], c, shade);
      f.tri(a[j], b[j - 1], b[j], c, shade * (0.8 + rand() * 0.45));
    }
  }
  function arch(z, x, r, top, outside) {
    const ring = [], lip = z === sections.at(-1)[0];
    for (let i = -2; i <= 22; i++) {
      const t = Math.max(0, Math.min(20, i)) * PI / 20;
      const up = sin(t), u = cos(t);
      const rise = i === -2 || i === 22 ? -2 : i === -1 || i === 21 ? 0.8 : 2.52;
      const rough = outside ? 1.45 : 0.36;
      const width = r ? r + (rand() - 0.45) * rough : 0;
      const py = rise + (top - 2.52) * Math.pow(up, 0.81) + (rand() - 0.5) * rough;
      const pz = z + (lip && outside ? 0.55 + rand() * 1.05 : (rand() - 0.5) * 0.36);
      ring.push(new V(x - width * u, py, r ? pz : z));
    }
    return ring;
  }
  let roof, inside;
  for (let i = 0; i < sections.length; i++) {
    const a = sections[Math.max(0, i - 1)], b = sections[i];
    const count = Math.max(1, Math.ceil((b[0] - a[0]) / 1.05));
    for (let n = 1; n <= count; n++) {
      const [z, x, w, r, h, top] = a.map((v, j) => v + (b[j] - v) * n / count);
      const ceiling = arch(z, x, w, h, false), shell = arch(z, x, r, top, true);
      if (inside) {
        stitch(ceiling, inside, true);
        stitch(roof, shell, false);
      } else {
        stitch(shell, ceiling, false);
      }
      inside = ceiling;
      roof = shell;
      for (const side of [-1, 1]) {
        const foot = x + side * (w + 0.12);
        const spire = 1.6 + rand() * 3.3;
        const c = shale[Math.floor(rand() * shale.length)];
        f.rod([foot, -0.7, z], [foot + 0.19 * side, spire, z + 0.18], 0.41 + rand() * 0.27, 0.31, c, 6);
        const edge = x + side * (r - 0.75);
        f.oval(edge, 1.1, z, 1.05, 2.1 + rand() * 3, 1.61, c, 6, 4, 0.58);
        for (let j = 0; w && j < 6; j++) {
          const s = 0.07 + rand() ** 3 * 0.54;
          f.oval(foot - side * rand() * 0.9, -0.04, z + rand(), s, s * 0.79, s * 1.22, c, 5, 3);
        }
      }
      for (let j = 0; j < 8; j++) {
        const p = ceiling[4 + Math.floor(rand() * 16)];
        const size = 0.07 + rand() ** 2 * 0.41;
        f.rod([p.x, p.y + 0.4, p.z], [p.x + 0.05, Math.max(3.99, p.y - 3.3 * size), p.z], size, 0.016, 0x4d4444);
      }
    }
  }
  stitch(inside, roof, false);
  for (let i = 2; i <= 22; i++) {
    const p = roof[i];
    const size = 0.64 + rand() * 1.15;
    f.oval(p.x, p.y - 0.08, p.z - 0.71, size, size * 1.14, size * 1.26, shale[i % 5], 6, 4, 0.45);
  }
  const mesh = new T.Mesh(f.geometry(), new T.MeshStandardMaterial({
    vertexColors: true, side: T.DoubleSide, roughness: 0.92,
  }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// This is the same follower as in Shaft 7. Keep his approach local to the
// observer, outside the combat and collecting systems.
function inhabitant(parent) {
  const { group, head, hands, mats } = buildVisitor();
  group.name = 'The other shift';
  parent.add(group);
  let last;
  return (reveal, me, yaw, time, dt, reduced) => {
    group.visible = reveal != null;
    if (!group.visible) {
      last = undefined;
      return;
    }
    const p = group.position;
    if (last !== reveal) {
      last = reveal;
      p.set(resident.x - den.x, 0, resident.z - den.z);
      // The last thing inspected might be the dolls directly behind him.
      if (Math.hypot(resident.x - me.x, resident.z - me.z) < 1.7) p.x = me.x > den.x ? -2 : 2;
    }
    const dx = me.x - den.x - p.x, dz = me.z - den.z - p.z, d = Math.hypot(dx, dz);
    const looking = dz * cos(yaw) - dx * sin(yaw) > 0.21 * d;
    if (!reduced && !looking && d > 2.16 && me.z < den.z + 2) {
      const stride = Math.min(d - 2.16, 1.08 * dt) / d;
      const x = p.x + dx * stride, z = p.z + dz * stride;
      if (!denBlocked(x + den.x, z + den.z)) p.set(x, 0, z);
    }
    group.rotation.y = Math.atan2(dx, dz);
    const age = Math.max(0, time - reveal);
    const opacity = Math.min(1, reduced ? 1 : age / 0.46, Math.max(0, (d - 0.48) / 0.8));
    for (const mat of mats) mat.opacity = opacity;
    group.visible = opacity > 0;
    head.rotation.z = reduced ? -0.12 : -0.24 * Math.min(1, age / 1.8);
    head.rotation.x = 0.16;
    hands[0].rotation.x = reduced ? 0 : -0.12 * Math.sin(age * 1.4);
  };
}

export function makeVisitorDen(scene, beacon, glow) {
  let rock, room, flicker, watch, lit = false;
  return (s, me, yaw, time, dt, reduced, busy) => {
    const range = Math.hypot(me.x - den.x, me.z - den.z);
    if (!rock && range < 218) {
      rock = outcrop();
      rock.position.set(den.x, den.y, den.z);
      scene.add(rock);
    }
    if (rock) rock.visible = range < 218;
    if (!room && range < 36) {
      room = new T.Group();
      room.position.set(den.x, den.y, den.z);
      scene.add(room);
      flicker = makeVisitorRelics(room);
      watch = inhabitant(room);
    }
    if (room) room.visible = range < 31;
    if (room?.visible) {
      flicker(time, reduced);
      watch(!busy ? s.den?.reveal : undefined, me, yaw, time, dt, reduced);
    }

    // Borrow the two existing point lights. No shader changes on crossing
    // the threshold, and a partner's Glow scan still takes precedence.
    const depth = busy ? 0 : s.den?.depth || 0;
    if (depth > 0) {
      const pulse = reduced ? 1 : 1 + 0.04 * sin(time * 7) + 0.06 * sin(time * 13.3);
      beacon.position.set(den.x - 3.24, den.y + 1.47, den.z - 5.61);
      beacon.color.setHex(0xff9e54);
      beacon.intensity = 15 * pulse * depth;
      if (!glow.intensity) {
        glow.position.set(den.x + 3.19, den.y + 1.78, den.z - 4.94);
        glow.color.setHex(0xffab67);
        glow.intensity = (30 - 14 * pulse) * depth;
      } else {
        glow.color.setHex(0x76ffdf);
      }
      lit = true;
    } else if (lit) {
      beacon.position.set(0, 4, 15.36);
      beacon.color.setHex(0x4deee8);
      beacon.intensity = 12;
      if (!busy) glow.color.setHex(0x76ffdf);
      lit = false;
    }
  };
}
