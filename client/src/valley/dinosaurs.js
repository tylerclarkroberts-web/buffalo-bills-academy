import * as T from 'three';
import { height, distance } from '../../../server/valley/land.js';
import { hides, predator, shelterRadius } from '../../../server/valley/dinosaurField.js';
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
  scene.add(mesh);
  return { rig, mesh, fade, x: d.x, z: d.z, yaw: d.yaw };
}

export function makeVisitors(scene, shadow, miner) {
  const animals = new Map(),
    plants = cover(scene),
    blob = new T.Object3D();
  let loading = false,
    detail;
  return function draw(s, me, dt, now, reduced, hide, marks, meal) {
    const guests = s.dinosaurs || [];
    let predatorRig;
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
      const eating = meal && d.species === predator && (meal.attacker === d.id || (!meal.attacker && d.targeting));
      if (!a.detailed && detail && distance(me, d) < 54 && !eating) {
        rig.refine(detail);
        a.detailed = true;
      }
      mesh.visible = !!eating || (!hide && d.fade > 0);
      if (!mesh.visible) continue;
      const step = 1 - Math.exp(-dt * 16);
      a.x += (d.x - a.x) * step;
      a.z += (d.z - a.z) * step;
      const delta = d.yaw - a.yaw;
      a.yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * step;
      const { x, z, yaw } = a,
        dx = Math.sin(yaw),
        dz = -Math.cos(yaw);
      const y = height(x, z),
        front = height(x + dx * 1.5, z + dz * 1.5),
        back = height(x - dx * 1.5, z - dz * 1.5);
      const rise = Math.max(-0.36, Math.min(0.36, Math.atan((front - back) / 3)));
      const tilt = Math.atan((height(x + dz, z - dx) - height(x - dz, z + dx)) * 0.5);
      mesh.position.set(x, Math.max(y - 0.05, (front + back) * 0.5), z);
      mesh.rotation.set(-rise, Math.PI - yaw, tilt * 0.56, 'YXZ');
      a.fade.value = d.fade;
      mesh.castShadow = d.fade > 0.6 && distance(me, d) < 65;
      if (eating) {
        predatorRig = rig;
        a.fade.value = -1; // No player-visibility cutaway through the animal's jaws.
        rig.pose(now + meal.t, dt, 0, d, false, meal);
      } else rig.pose(now, dt, d.speed, d, reduced);
      if (shadow.count < shadow.instanceMatrix.count) {
        blob.position.set(x, y + 0.09, z);
        blob.rotation.set(-rise, Math.PI - yaw, tilt, 'YXZ');
        blob.scale.set(1.95 * d.fade, 1, rig.length * 0.32 * d.fade);
        blob.updateMatrix();
        shadow.setMatrixAt(shadow.count++, blob.matrix);
      }
      if (d.species === predator && d.targeting && d.aim) {
        const { x, z, r } = d.aim;
        marks.ring(x, z, r, 0.21, 0xff4026);
        marks.ring(x, z, r * d.wind, 0.1, 0xffb749);
      }
    }
    return predatorRig;
  };
}
