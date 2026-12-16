import { travelFraction, turnRate } from './motion.js';
import * as T from 'three';
import { height, distance, waterLevel } from '../../../server/valley/land.js';
import { trailGrass, hides, isPredator, shelterRadius } from '../../../server/valley/dinosaurField.js';
import { animalHide } from './animalHide.js';
import { Facets, disposeTree } from './facets.js';
import { fern } from './landscape.js';
import { loadDinosaurModels, makeDinosaur } from './dinosaurModels.js';

// Broad yellow leaf tips are visible from the trail. Keep the centre low so
// crouching miners can watch through the fronds. The normal cutaway applies.
function cover(scene) {
  const f = new Facets();
  for (let i = 0; i < 10; i++) {
    const theta = i * 2.4,
      size = 1.15 + 0.48 * Math.sin(i * 7) ** 2;
    const base = new T.Vector3(Math.sin(theta) * 1.72, -0.38, Math.cos(theta) * 1.72);
    fern(f, 13, base, size, i % 2 ? 0x214624 : 0x146049, i % 2 ? 0xe8b633 : 0x91b745);
    fern(f, 6, base, size * 0.67, 0x245b40, 0xfad247);
  }
  const plants = new T.InstancedMesh(
    f.geometry(),
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    hides.length
  );
  plants.frustumCulled = false;
  plants.name = 'Gold ferns';
  scene.add(plants);
  const mat = new T.Matrix4();
  return (me, threat, marks) => {
    plants.count = 0;
    for (const h of hides) {
      const d = distance(h, me);
      if (d > 103) continue;
      mat.makeScale(1, Math.min(1, (103 - d) * 0.06), 1);
      mat.setPosition(h.x, height(h.x, h.z), h.z);
      plants.setMatrixAt(plants.count++, mat);
      if (threat && d < 26) marks.ring(h.x, h.z, shelterRadius, 0.115, 0xf5d65c, 0.8);
    }
    plants.instanceMatrix.needsUpdate = true;
    plants.visible = plants.count > 0;
  };
}

// The county hard hat appears only for the miner who spotted it.
// Local offsets sit between the horns or just ahead of a crest.
const crowns = {
  stegosaurus: [0.44, 0.36],
  ankylosaurus: [0.52, 0.38],
  pachycephalosaurus: [0.69, 0.22],
  allosaurus: [0.68, 0.4],
  dilophosaurus: [0.57, 0.31],
  triceratops: [0.38, 0.695],
  brachiosaurus: [0.607, 0.563],
  parasaurolophus: [0.397, 0.524],
  brontosaurus: [0.635, 0.432],
};
function hardHat(species, head) {
  const f = new Facets();
  const gold = 0xfbb127,
    coal = 0x332a26,
    steel = 0x766957;
  f.oval(0, 0.015, 0, 0.286, 0.262, 0.292, gold, 16, 10);
  f.oval(0, 0.058, 0, 0.288, 0.081, 0.298, coal, 16, 6);
  f.oval(0, 0.057, 0, 0.291, 0.035, 0.3, steel, 16, 6);
  f.oval(0, 0, 0.042, 0.328, 0.031, 0.392, gold, 18, 6);
  for (const s of [-1, 0, 1]) f.oval(s * 0.113, 0.119, -0.021, 0.03, 0.164 - Math.abs(s) * 0.028, 0.201, gold, 8, 8);
  // Press the crown in above the right temple.
  for (let i = 0; i < f.points.length; i += 3) {
    const k = Math.max(0, 1 - Math.hypot(f.points[i] + 0.175, f.points[i + 1] - 0.208, f.points[i + 2] - 0.06) / 0.121);
    f.points[i] += 0.057 * k;
    f.points[i + 1] -= 0.053 * k;
  }
  f.rod([0, 0.132, 0.2], [0, 0.132, 0.332], 0.116, 0.109, coal, 12);
  f.rod([0, 0.132, 0.329], [0, 0.132, 0.347], 0.092, 0.092, 0xfff3bc, 12);
  for (const x of [-0.045, 0.045]) f.rod([x, 0.04, 0.351], [x, 0.223, 0.351], 0.009, 0.009, steel);
  const hat = new T.Mesh(
    f.geometry(),
    new T.MeshPhongMaterial({ vertexColors: true, side: T.DoubleSide, shininess: 37 })
  );
  hat.name = 'Lost hardhat';
  const [y, z] = crowns[species];
  hat.position.set(0, y, z);
  hat.rotation.set(0.175, -0.21, -0.139);
  hat.scale.setScalar(1.35);
  head.add(hat);
  return hat;
}

// Dither only the part of a close body between the player and the camera.
// A twelve-metre animal crossing behind you shouldn't cover the escape route.
function create(scene, d, me) {
  const rig = makeDinosaur(d.species);
  const mesh = rig.mesh;
  const fade = { value: 1 },
    base = mesh.material.onBeforeCompile;
  mesh.material.customProgramCacheKey = () => 'valley-giants';
  mesh.material.onBeforeCompile = (shader, renderer) => {
    base.call(mesh.material, shader, renderer);
    shader.uniforms.visibility = fade;
    shader.uniforms.eyePoint = { value: me };
    shader.fragmentShader =
      'uniform float visibility; uniform vec3 eyePoint;\n' +
      shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `
      #include <clipping_planes_fragment>
      vec3 m = -(viewMatrix * vec4(eyePoint, 1.)).xyz;
      float f = smoothstep(.15,1.5,m.z-vViewPosition.z);
      float r = length(vViewPosition.xy-m.xy*(vViewPosition.z/max(.1,m.z)));
      if (visibility >= 0. && visibility*mix(1.,smoothstep(.6,2.5,r),f) < fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard;
    `
      );
  };
  animalHide(mesh, 'dino');
  scene.add(mesh);
  return { rig, mesh, fade, dive: d.submerged || 0, x: d.x, z: d.z, yaw: d.yaw };
}

function grassAndSpit(scene) {
  const f = new Facets();
  for (let i = 0; i < 19; i++) {
    const a = i * 2.4,
      r = 0.43 * Math.sqrt(i / 19),
      x = r * Math.sin(a),
      z = r * Math.cos(a);
    const h = 1.1 + 0.56 * Math.sin(23 * i) ** 2;
    const tip = new T.Vector3(x + 0.26 * Math.sin(a), h, z + 0.26 * Math.cos(a));
    const side = 0.11 * Math.cos(a),
      front = 0.11 * Math.sin(a);
    f.tri(
      new T.Vector3(x - side, -0.29, z + front),
      new T.Vector3(x + side, -0.29, z - front),
      tip,
      [0x589133, 0x39662c, 0x95aa40, 0x798d2c][i % 4]
    );
    if (i % 5 === 0) f.rod(tip.toArray(), [tip.x + 0.08, h + 0.21, tip.z], 0.045, 0.012, 0xf8c550, 4);
  }
  const grass = new T.InstancedMesh(
    f.geometry(),
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    4096
  );
  const acid = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshBasicMaterial({ color: 0xbfff1d }), 32);
  grass.name = 'Long grass';
  acid.name = 'Acid spit';
  grass.frustumCulled = acid.frustumCulled = false;
  scene.add(grass, acid);
  const obj = new T.Object3D();
  return (s, me, time, reduced, marks, hide) => {
    grass.count = acid.count = 0;
    for (const patch of [...trailGrass, ...(me.grass || [])]) {
      const gap = distance(patch, me);
      if (gap > 90) continue;
      const n = Math.ceil(patch.r ** 2 * 5);
      for (let i = 0; i < n && grass.count < 4096; i++) {
        const a = i * 2.4,
          r = patch.r * Math.sqrt(i / n);
        const x = patch.x + Math.sin(a) * r,
          z = patch.z + Math.cos(a) * r;
        const dx = x - me.x,
          dz = z - me.z;
        const cut = Math.min(1, 0.18 + Math.hypot(dx, dz) * 0.24);
        obj.position.set(x, height(x, z), z);
        obj.scale.set(1, cut * Math.min(1, (90 - gap) / 9), 1);
        obj.rotation.set(0, a, reduced ? 0 : 0.067 * Math.sin(time * 2 + x));
        obj.updateMatrix();
        grass.setMatrixAt(grass.count++, obj.matrix);
      }
    }
    if (!hide)
      for (const drop of s.spit || []) {
        const { x, z, pool, flight } = drop;
        obj.position.set(x, height(x, z) + (pool ? 0.09 : 2.34 * (1 - flight) + 2.1 * Math.sin(Math.PI * flight)), z);
        obj.rotation.set(0, 0, 0);
        if (pool) {
          obj.scale.set(2.2, 0.12, 2.2);
          marks.ring(x, z, 2.2, 0.14, 0xd4ff39);
        } else obj.scale.setScalar(0.32);
        obj.updateMatrix();
        acid.setMatrixAt(acid.count++, obj.matrix);
      }
    grass.instanceMatrix.needsUpdate = acid.instanceMatrix.needsUpdate = true;
  };
}

export function makeVisitors(scene, shadow, miner) {
  const animals = new Map(),
    plants = cover(scene),
    field = grassAndSpit(scene),
    blob = new T.Object3D();
  let loading = false,
    detail;
  return function draw(s, me, dt, now, reduced, hide, marks, meal) {
    const guests = s.dinosaurs || [];
    let predatorRig,
      refined = false;
    const pack = meal?.cause === 'raptor' && guests.find((d) => d.id === meal.attacker)?.pack;
    // No download for an empty trail. Keep the lightweight rig if either
    // asset is unavailable, and upgrade only once per visitor.
    if (guests.length && !loading) {
      loading = true;
      loadDinosaurModels()
        .then((parts) => {
          detail = parts;
        })
        .catch(() => {});
    }
    field(s, me, now, reduced, marks, hide);
    plants(me, !hide && guests.some((d) => d.targeting), marks);
    for (const [id, a] of animals)
      if (!guests.some((d) => d.id === id)) {
        disposeTree(a.mesh);
        animals.delete(id);
      }
    for (const d of guests) {
      let a = animals.get(d.id);
      if (!a) {
        a = create(scene, d, miner);
        animals.set(d.id, a);
      }
      const { mesh, rig } = a;
      const eating = meal && isPredator(d.species) && (meal.attacker === d.id || (!meal.attacker && d.targeting));
      const closing = pack && d.pack === pack;
      const sail = d.species === 'spinosaurus';
      if (!a.detailed && detail && !refined && distance(me, d) < (d.pack ? 36 : 54) && !meal) {
        refined = true;
        rig.refine(detail);
        a.detailed = true;
      }
      mesh.visible = !!eating || (!hide && (!me.dive || sail) && d.fade > 0);
      if (!mesh.visible) continue;
      const wearing = s.slip?.kind === 'hat' && s.slip.beast === d.id && !!crowns[d.species];
      if (wearing) a.hat ??= hardHat(d.species, rig.head);
      if (a.hat) a.hat.visible = wearing;
      const step = 1 - Math.exp(-dt * 16);
      // The server already rescued the miner. Finish the last pounce from
      // the animal's actual approach, with the two flankers closing behind.
      let target = d,
        pace = d.speed;
      if (closing) {
        const gap = distance(d, me);
        const travel = Math.min(Math.max(0, gap - (eating ? 1.32 : 2.06)), meal.t * (eating ? 14 : 5));
        const yaw = gap > 0.1 ? Math.atan2(me.x - d.x, d.z - me.z) : d.yaw;
        target = { x: d.x + Math.sin(yaw) * travel, z: d.z - Math.cos(yaw) * travel, yaw };
        pace = distance(target, me) > 2.1 ? 5 : 0;
      }
      const gap = distance(a, target);
      const fraction = closing ? step : travelFraction(a, s.time, dt, gap > 6);
      a.x += (target.x - a.x) * fraction;
      a.z += (target.z - a.z) * fraction;
      const delta = target.yaw - a.yaw;
      const rotation = Math.atan2(Math.sin(delta), Math.cos(delta)) * fraction;
      a.yaw += rotation;
      const steer = turnRate(a, -rotation, dt);
      if (!closing && gap <= 6) pace = Math.min(19, (gap * fraction) / dt);
      const { x, z, yaw } = a,
        dx = Math.sin(yaw),
        dz = -Math.cos(yaw);
      const y = height(x, z),
        front = height(x + dx * 1.5, z + dz * 1.5),
        back = height(x - dx * 1.5, z - dz * 1.5);
      const rise = Math.max(-0.36, Math.min(0.36, Math.atan((front - back) / 3)));
      const tilt = Math.atan((height(x + dz, z - dx) - height(x - dz, z + dx)) * 0.5);
      const floor = Math.max(y - 0.05, (front + back) * 0.5);
      const water = waterLevel(x, z, s.sea);
      const swim = sail ? Math.max(0, Math.min(1, (water - floor - 0.95) / 1.3)) : 0;
      a.dive += ((d.submerged || 0) - a.dive) * step;
      const sink = eating && sail ? meal.drag * 1.86 : a.dive;
      mesh.position.set(x, swim ? Math.max(floor, water - 2.35 - sink) : floor, z);
      mesh.rotation.set(-rise * (1 - swim), Math.PI - yaw, tilt * 0.56 * (1 - swim), 'YXZ');
      if (swim && !meal && !me.dive) {
        const mud = Math.min(1, a.dive * 0.5);
        const ripple = reduced ? 0.25 : (now * 0.77) % 1;
        marks.ring(x, z, 1.42 + ripple * 2.1, 0.1, 0xb9efdf, swim * (1 - ripple) * d.fade * 0.52);
        // Suspended silt betrays the animal even with its sail entirely
        // underwater. Retain a stationary mark for reduced motion.
        if (mud > 0 && distance(me, d) < 82) {
          const drift = Math.min(1, pace * 0.5);
          const alpha = swim * mud * d.fade;
          marks.ring(x - 1.35 * dx * drift, z - 1.35 * dz * drift, 1.9, 1.88, 0xad8452, alpha * 0.35);
          if (!reduced && drift > 0.1) {
            const trail = 1.8 + 2.6 * ripple;
            marks.ring(
              x - dx * trail,
              z - dz * trail,
              1.7 + 1.3 * ripple,
              0.22,
              0xd5b277,
              alpha * drift * (1 - ripple) * 0.48
            );
          }
        }
      }
      a.fade.value = d.fade;
      mesh.castShadow = d.fade > 0.6 && distance(me, d) < 65;
      if (eating) predatorRig = rig;
      if (closing) {
        a.fade.value = -1;
        const wind = eating ? Math.min(1, 0.65 + meal.t / 0.92) : 0.48;
        rig.pose(now + meal.t, dt, pace, { mode: 'bite', wind }, reduced);
      } else if (eating) {
        a.fade.value = -1; // No player-visibility cutaway through the animal's jaws.
        rig.pose(now + meal.t, dt, 0, d, false, meal);
      } else rig.pose(now, dt, pace, d, reduced, undefined, steer);
      if (shadow.count < shadow.instanceMatrix.count) {
        blob.position.set(x, y + 0.09, z);
        blob.rotation.set(-rise, Math.PI - yaw, tilt, 'YXZ');
        blob.scale.set((d.pack ? 0.66 : 1.95) * d.fade, 1, rig.length * 0.32 * d.fade);
        blob.updateMatrix();
        shadow.setMatrixAt(shadow.count++, blob.matrix);
      }
      if (!meal && d.targeting && d.aim) {
        const { x, z, r } = d.aim;
        marks.ring(x, z, r, 0.21, 0xff4026);
        marks.ring(x, z, r * d.wind, 0.1, 0xffb749);
      }
    }
    return predatorRig;
  };
}
