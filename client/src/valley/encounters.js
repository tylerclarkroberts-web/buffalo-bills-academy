import * as T from 'three';
import { Facets } from './facets.js';
import { makeBug } from './figures.js';

const { PI, cos, sin, max } = Math;
const colors = {
  archaea: 0xffc6ac,
  sirenobethylus: 0xff805a,
  meganeuropsis: 0x84f8ce,
  pambdelurion: 0xf7d18a,
  sanctacaris: 0xc298ff,
  pterygotus: 0x5be3f5,
  clatrotitan: 0xb6f56c,
  coxoplectoptera: 0xffd27a,
  hurdia: 0x86c8ff,
  hibbertopterus: 0x8ce0b4,
  brontoscorpio: 0xff8e5a,
  dynastes: 0xffa838,
  goliathscorpio: 0xff3b30,
  acidpulex: 0x8eff38,
  jaekelopterus: 0x91dfff,
  anomalocaris: 0x4ed6d8,
  archaboilus: 0xd9fc65,
  cascoplecia: 0xc7acff,
  aegirocassis: 0x81ffcf,
  gigatitan: 0xffb450,
  secondhand: 0xca96ff,
  uniontick: 0xf6cf54,
};

function berryCluster() {
  const f = new Facets();
  for (let i = 0; i < 6; i++) {
    const a = i * PI / 3;
    f.rod([0, 0.21, 0], [0.87 * sin(a), 0.36, 0.87 * cos(a)], 0.24, 0, 0x79ab3e);
    f.oval(0.38 * sin(a), 0.38, 0.38 * cos(a), 0.21, 0.24, 0.21, i % 2 ? 0xbe262d : 0xf36d20, 7, 4);
  }
  f.oval(0, 0.59, 0, 0.31, 0.32, 0.31, 0xffad30);
  f.rod([0, 0.88, 0], [0.17, 1.09, 0], 0.069, 0.034, 0x72822f);
  return new T.Mesh(f.geometry(), new T.MeshLambertMaterial({ vertexColors: true }));
}

// Reuse the ordinary ring pool. Keep the exterior and any safe inner edge
// visible throughout, including with reduced motion or sound turned off.
function warning(ring, aim, wind, tint) {
  const { r, inner = 0 } = aim;
  function circle({ x, z }) {
    ring(x, z, r, 0.18, tint);
    ring(x, z, r, r - inner, tint, 0.16 + wind * 0.17);
    if (inner) ring(x, z, inner, 0.16, 0x81ffcd);
    ring(x, z, max(0.17, inner + (r - inner) * wind), 0.1, 0xfff4bb, 0.95);
  }
  circle(aim);
  aim.wings?.forEach(circle);
}

export function makeEncounters(scene, floor, { ring }, fx) {
  let berries, copies, hunt, count, caught;

  // Copies never enter the actor or picking maps. They have no collision,
  // attack, shadow or owner. There is only one Second Hand in the valley.
  function rewind(w, time, dt, reduced) {
    const anchor = w.aim.returnTo || w;
    const tint = colors.secondhand;
    const angle = reduced ? 0 : -w.wind * PI * 2;
    ring(anchor.x, anchor.z, 1.54, 0.14, tint);
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2;
      ring(anchor.x + 1.25 * sin(a), anchor.z + 1.25 * cos(a), 0.12, 0.12, 0xfff8b2);
    }
    ring(anchor.x + 0.73 * sin(angle), anchor.z - 0.73 * cos(angle), 0.22, 0.22, tint);
    copies ??= [-1, 1].map((side) => {
      const rig = makeBug({ species: w.species, id: w.id + side }, true);
      const m = rig.mesh.material;
      m.transparent = true;
      m.opacity = 0.39;
      m.depthWrite = false;
      m.emissive.setHex(0x613598);
      scene.add(rig.mesh);
      return { ...rig, side };
    });
    for (const ghost of copies) {
      const { mesh, side } = ghost;
      const delta = side * (reduced ? 4.3 : 2.8 + 2.6 * w.wind);
      const x = w.x + delta * cos(w.yaw),
        z = w.z + delta * sin(w.yaw);
      mesh.visible = true;
      mesh.position.set(x, floor(x, z) + 0.24, z);
      mesh.rotation.y = PI - w.yaw + side * 0.53;
      ghost.pose(time, dt, 0, w, reduced);
    }
  }

  function begin(s, actors, time, reduced) {
    if (berries) berries.visible = false;
    if (copies) for (const { mesh } of copies) mesh.visible = false;
    const n = s.haul?.length || 0;
    if (n > count && hunt && !reduced) {
      const source = actors.get(hunt);
      const id = s.haul[n - 1].species;
      if (source?.sample?.species === id && colors[id]) {
        const point = source.mesh.position;
        caught = { x: point.x, z: point.z, tint: colors[id], time };
        fx.burst(point, 27, caught.tint, 6.25);
      }
    }
    count = n;
    hunt = s.hunt;
    if (caught && !reduced) {
      const age = time - caught.time;
      if (age > 0.87) caught = null;
      else {
        const { x, z, tint } = caught;
        ring(x, z, 0.6 + age * 4.3, 0.13, tint, 1 - age);
        ring(x, z, 3.9 - age * 4.1, 0.09, 0xfff5cc, 1 - age);
      }
    }
  }

  function draw(w, a, me, time, dt, reduced, warningColor) {
    if (w.aim) warning(ring, w.aim, w.wind, warningColor);
    const tint = colors[w.species];
    if (!tint) return;
    const { x, z } = w;
    const d = Math.hypot(x - me.x, z - me.z);
    if (d > 42) a.notice = undefined;
    else if (d <= 24 && a.notice == null) a.notice = time;
    if (!reduced && a.notice != null && time - a.notice < 1.45 && !w.aim && !w.ready) {
      const t = (time - a.notice) / 1.45;
      ring(x, z, a.radius + t * 4.4, 0.13, tint, 1 - t);
    }
    if (w.encounter?.call) {
      const beat = reduced ? 0.5 : (time * 0.63) % 1;
      for (const t of [beat, (beat + 0.5) % 1]) ring(x, z, 2 + 8 * t, 0.17, tint, 1 - t * 0.82);
    }
    if (w.encounter?.lunch) {
      if (!berries) {
        berries = berryCluster();
        scene.add(berries);
      }
      const bx = x + 2.4 * cos(w.yaw),
        bz = z + 2.4 * sin(w.yaw);
      berries.visible = true;
      berries.position.set(bx, floor(bx, bz), bz);
      berries.rotation.y = PI - w.yaw;
    }
    const move = w.aim?.move;
    if (move === 'rewind') rewind(w, time, dt, reduced);
    if (move === 'breach') {
      const swell = reduced ? 0.4 : sin(PI * w.wind);
      if (a.wet) a.mesh.position.y -= a.height * swell * 0.71;
      ring(x, z, 1.6 + 1.7 * swell, 0.11, tint);
      ring(x, z, 1.1 + 1.3 * swell, 0.08, tint);
    }
    if (w.species === 'gigatitan' && w.attack > 0 && !reduced) {
      ring(x, z, 1 + 5.3 * (1 - w.attack / 0.42), 0.21, tint, w.attack * 1.9);
    }
  }
  return { begin, draw };
}
