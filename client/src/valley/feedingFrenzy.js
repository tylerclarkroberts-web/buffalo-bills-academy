import * as T from 'three';
import { blocked, distance, waterDepth, waterLevel } from '../../../server/valley/land.js';
import { Facets, disposeTree } from './facets.js';

const { min, max, sin, cos, atan2 } = Math;
const V = T.Vector3;

// Short armoured jaws, a plated forehead and a forked, separately driven
// tail. These scavengers never enter the shark or collectible populations.
function shoal() {
  const body = new Facets(),
    tail = new Facets();
  body.oval(0, 0, 0, 0.16, 0.2, 0.41, 0x206068, 8, 4);
  body.oval(0, 0.045, 0.23, 0.18, 0.18, 0.22, 0x854829, 7, 4);
  body.oval(0, -0.093, 0.28, 0.12, 0.07, 0.19, 0xe9af65, 6, 3);
  for (const side of [-1, 1]) {
    body.oval(0.13 * side, 0.11, 0.32, 0.048, 0.046, 0.049, 0xffce54, 5, 3);
    body.tri(new V(0, 0, 0.16), new V(0.32 * side, -0.11, -0.19), new V(0, -0.1, -0.19), 0xd07b36);
    tail.tri(new V(0, 0.08, 0), new V(0, 0.21 * side, -0.41), new V(0, -0.08, -0.21), 0xe88632);
  }
  body.tri(new V(0, 0.14, 0.15), new V(0, 0.33, -0.14), new V(0, 0.1, -0.29), 0x49241e);
  tail.rod([0, 0, 0], [0, 0, -0.26], 0.11, 0.043, 0x373b39);
  return [body.geometry(), tail.geometry()];
}

export function makeFrenzy(scene) {
  const group = new T.Group();
  const skin = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const cloud = new T.MeshBasicMaterial({
    color: 0x820d0b,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    opacity: 0.52,
  });
  cloud.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 stain;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       stain = uv - vec2(.5);`
      );
    shader.fragmentShader =
      'varying vec2 stain;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
       float rim = length(stain) + .07*sin(stain.x*17.)*sin(stain.y*23.);
       diffuseColor.a *= 1.-smoothstep(.02,.44,rim);`
      );
  };
  const [body, tail] = shoal();
  const limit = 28;
  function batch(name, geometry, material) {
    const mesh = new T.InstancedMesh(geometry, material, limit);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.name = name;
    group.add(mesh);
    return mesh;
  }
  const fins = batch('Scavenger tails', tail, skin);
  const fish = batch('Scavenger shoal', body, skin);
  const blood = batch('Suspended blood', new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), cloud);
  const pose = new T.Object3D(),
    hinge = new T.Matrix4();
  scene.add(group);
  return {
    update(s, me, time, low, hidden) {
      group.visible = !hidden;
      if (hidden) return;
      fish.count = fins.count = blood.count = 0;
      for (const site of s.remains || []) {
        const range = distance(site, me);
        if (range > (low ? 23 : 42) || waterDepth(site.x, site.z, s.sea) <= 0.3) continue;
        const age = s.time - site.at;
        const fade = min(1, age / 2, (site.until - s.time) * 0.25, (112 - age) / 20, (42 - range) / 6);
        if (fade <= 0) continue;
        // Each orbit narrows for a dart at the remains. Speed the tail on
        // the approach and break the surface at the end of the rush.
        for (let i = 0; i < (low ? 6 : 11) && fish.count < limit; i++) {
          const phase = time * (1.92 + i * 0.046) + 3.81 * i;
          const angle = time * (1.11 + 0.046 * i) + 2.4 * i;
          const rush = (0.5 + 0.5 * cos(phase)) ** 4;
          const r = 0.51 + (1.52 + 0.85 * sin(i)) * (1 - rush);
          const x = site.x + r * sin(angle),
            z = site.z + r * cos(angle);
          const depth = waterDepth(x, z, s.sea);
          if (depth < 0.52 || blocked(x, z, true)) continue;
          const level = waterLevel(x, z, s.sea);
          const scale = min(1, (depth - 0.52) * 4) * fade * (0.89 + 0.31 * sin(i * 7));
          const y = level - min(depth * 0.5, 0.24 + 0.067 * (i % 5)) * (1 - 0.84 * rush);
          pose.position.set(x, y, z);
          pose.rotation.set(
            -0.29 * rush,
            angle + Math.PI * 0.5 - atan2(4 * sin(phase) * rush, r),
            0.44 * sin(phase),
            'YXZ'
          );
          pose.scale.setScalar(scale);
          pose.updateMatrix();
          fish.setMatrixAt(fish.count++, pose.matrix);
          hinge
            .makeRotationY(0.6 * sin(phase * 8))
            .setPosition(0, 0, -0.3)
            .premultiply(pose.matrix);
          fins.setMatrixAt(fins.count++, hinge);
          if (i % 2 || blood.count === limit) continue;
          pose.position.set(x, level - 0.12 - i * 0.02, z);
          pose.rotation.set(0, angle, 0);
          pose.scale.set(scale * 2.4, 1, scale * 3.2);
          pose.updateMatrix();
          blood.setMatrixAt(blood.count++, pose.matrix);
        }
      }
      for (const batch of group.children) {
        batch.visible = batch.count > 0;
        if (batch.visible) batch.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      disposeTree(group);
    },
  };
}
