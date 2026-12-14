import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { disposeTree } from './facets.js';
import { height } from '../../../server/valley/land.js';

const loadVisitor = () => new GLTFLoader().loadAsync(new URL('./assets/faun.glb', import.meta.url).href);
const { sin, cos, PI, min, max } = Math;
const clamp = (x) => max(0, min(1, x));
const stride = 1.05;

function leg(model, side) {
  const thigh = model.getObjectByName(side + 'Thigh');
  const shin = model.getObjectByName(side + 'Shin');
  const foot = model.getObjectByName(side + 'Foot');
  const a = shin.position.length();
  const b = foot.position.length();
  const upper = Math.atan2(shin.position.z, -shin.position.y);
  const lower = Math.atan2(foot.position.z, -foot.position.y);
  // The cloven toes stay flat for the planted half of the stride. Solve
  // backwards from the hock so the knee and heel bend in opposite directions.
  return (phase, moving, bob) => {
    const swing = phase >= 0.5;
    const t = (phase % 0.5) * 2;
    const lift = swing ? sin(PI * t) ** 2 : 0;
    const z = -0.08 + moving * stride * 0.25 * (swing ? -cos(PI * t) : 1 - 2 * t);
    const down = 0.737 + bob - moving * 0.145 * lift;
    const length = Math.hypot(z, down),
      angle = Math.atan2(z, down);
    thigh.rotation.x = upper - angle - Math.acos(clamp((a * a + length * length - b * b) / (2 * a * length)));
    shin.rotation.x =
      lower - angle + Math.acos(clamp((b * b + length * length - a * a) / (2 * b * length))) - thigh.rotation.x;
    foot.rotation.x = -thigh.rotation.x - shin.rotation.x + moving * lift * 0.21;
  };
}

function animate(model) {
  const hips = model.getObjectByName('Haunches');
  const chest = model.getObjectByName('Chest');
  const head = model.getObjectByName('Head');
  const eyes = model.getObjectByName('Eyes');
  const tail = model.getObjectByName('Tuft');
  const scarf = model.getObjectByName('Muffler');
  const parasol = model.getObjectByName('Parasol');
  const arm = model.getObjectByName('Arm');
  const forearm = model.getObjectByName('Forearm');
  const left = leg(model, 'Left'),
    right = leg(model, 'Right');
  // All joints share one material. The same coverage test across the whole
  // silhouette lets it dissolve without the far ear showing through the face.
  const fade = { value: 1 };
  hips.material.onBeforeCompile = (shader) => {
    shader.uniforms.arrival = fade;
    shader.fragmentShader =
      'uniform float arrival;\n' +
      shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
      if (arrival < 1. && fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))) > arrival) discard;`
      );
  };
  model.name = 'Visiting faun';
  model.traverse((node) => {
    if (node.isMesh) node.receiveShadow = node.castShadow = true;
  });
  let previous,
    phase = 0,
    moving = 0;
  return (visit, time, reduced, age) => {
    model.visible = !!visit && visit.fade > 0;
    if (!model.visible) {
      previous = undefined;
      return false;
    }
    const { x, y, z, yaw, pace } = visit;
    const wave = visit.wave == null ? null : visit.wave + age;
    const t = reduced ? 0 : time;
    const dt = previous == null ? 0 : min(0.15, max(0, time - previous));
    // Shift weight over the planted leg instead of snapping out of a step.
    const strideWeight = clamp(pace / 0.6);
    moving = reduced ? 0 : previous == null ? strideWeight : moving + (strideWeight - moving) * min(1, 12 * dt);
    phase = reduced ? 0 : (phase + (dt * pace) / stride) % 1;
    const step = sin(phase * 2 * PI) * moving;
    const weight = cos(phase * 2 * PI) * moving;
    const bob = -0.025 * weight ** 2;
    const salute = wave != null && wave >= 0 && wave < 2.4;
    const raised = salute ? (reduced ? 1 : clamp(min(wave, 2.4 - wave) / 0.45)) : 0;
    const hello = raised ** 2 * (3 - 2 * raised);
    // His crossing is straight. Fill the gap between 10 Hz positions with
    // at most one packet of travel and keep the shadow on the same ground.
    const lead = reduced ? 0 : pace * min(age, 0.1);
    const px = x + lead * sin(yaw),
      pz = z + lead * cos(yaw);
    model.position.set(px, lead ? height(px, pz) : y, pz);
    const delta = yaw - model.rotation.y;
    model.rotation.y += Math.atan2(sin(delta), cos(delta)) * (previous == null || reduced ? 1 : min(1, dt * 15));
    previous = time;
    fade.value = visit.fade;
    hips.position.y = 0.947 + bob;
    left(phase, moving, bob);
    right((phase + 0.5) % 1, moving, bob);
    tail.rotation.y = sin(t * 3.9) * 0.23 - step * 0.32;
    chest.rotation.set(0.075 * moving + 0.017 * sin(t * 2), 0.093 * weight, 0.037 * step);
    head.rotation.set(
      0.052 * sin(2 * t) - 0.04 * moving,
      (1 - hello) * (0.31 * sin(t * 0.91) + 0.1 * sin(t * 2.3)),
      0.17 * hello
    );
    eyes.scale.y = max(0.07, clamp(Math.abs((t % 4.3) - 2) * 15));
    scarf.rotation.set(-0.11 + 0.07 * sin(t * 3) - 0.14 * moving, 0, -0.13 + 0.055 * sin(t * 2.2));
    parasol.rotation.set(-chest.rotation.x + 0.045 * sin(t), 0.1 * sin(0.7 * t), -0.06 - step * 0.025);
    arm.rotation.set(0.31 * weight - 0.24 * hello, 0, -0.07 - 1.2 * hello);
    forearm.rotation.z = hello * (-1.74 + (reduced || !salute ? 0 : 0.36 * sin(wave * 10)));
    return model.position;
  };
}

export function valleyFaun(scene, load = loadVisitor) {
  let pose,
    pending,
    disposed = false;
  return {
    update(visit, time, reduced, age = 0) {
      if (disposed) return false;
      if (pose) return pose(visit, time, reduced, age);
      if (visit && !pending) {
        pending = load()
          .then(({ scene: model }) => {
            if (disposed) return disposeTree(model);
            try {
              model.visible = false;
              pose = animate(model);
              scene.add(model);
            } catch (error) {
              disposeTree(model);
              throw error;
            }
          })
          .catch(() => {});
      }
      return false;
    },
    dispose() {
      // The scene owns attached geometry. Ignore any outstanding delivery.
      disposed = true;
    },
  };
}
