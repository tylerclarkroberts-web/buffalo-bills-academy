import * as T from 'three';
import { CORE_LIMIT, randomStream } from '../../../server/valley/land.js';
import { Facets } from './facets.js';

// Far cliffs have no collision. Keep the entire apron beyond even Ultra's
// streamed terrain, framing the river with a notch toward Cinder Ridge.
export function gorgeRim(scene) {
  const rng = randomStream(37091);
  const f = new Facets();
  const { sin, cos, PI, abs, min, max } = Math;
  const tau = PI * 2;
  function outcrop(angle, height, width, distance) {
    const n = 9;
    const facets = [];
    for (let i = 0; i < n; i++) {
      const a = (tau * (i + rng() * 0.38)) / n;
      const r = 0.75 + 0.31 * rng();
      facets.push([sin(a) * r, cos(a) * r, 0.65 + 0.38 * rng()]);
    }
    const skew = width * (rng() - 0.5) * 0.46;
    let prev;
    for (const [t, radius, pigment] of [
      [-0.46, 1.32, 0x99747c],
      [0.39, 1.06, 0x976877],
      [0.47, 0.81, 0xd59170],
      [0.52, 0.76, 0xb8725b],
      [0.78, 0.68, 0x974f4e],
      [0.8, 0.72, 0xe79262],
      [0.94, 0.67, 0xab5451],
      [1, 0.55, 0xf6a063],
      [1.03, 0, 0xf7c583],
    ]) {
      const ring = facets.map(([x, z]) => {
        const r = distance + z * radius * width * 0.67;
        const side = x * radius * width + t * skew;
        return new T.Vector3(
          r * sin(angle) + side * cos(angle),
          height * t + side * 0.125 + radius * z * 4,
          r * cos(angle) - side * sin(angle)
        );
      });
      if (prev) {
        for (let j = 0; j < n; j++) {
          const k = (j + 1) % n;
          const shade = facets[j][2] * (1 + 0.32 * facets[j][0]);
          f.tri(prev[j], ring[j], prev[k], pigment, shade);
          if (radius) f.tri(prev[k], ring[j], ring[k], pigment, shade);
        }
      }
      prev = ring;
    }
  }
  for (let i = 0; i < 21; i++) {
    const a = 0.22 + i * 0.18;
    const gap = min(1, abs(a - 2.35) * 4.3);
    const h = (46 + rng() * 86) * (0.36 + 0.64 * gap);
    const w = 23 + rng() * 39;
    outcrop(a, h, w, 366);
    outcrop(a + 0.063, h * (0.62 + 0.31 * rng()), w * 0.47, 333);
    outcrop(a - 0.06, h * 0.54, w * 0.62, 325);
  }
  const mat = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false });
  const haze = { value: 0 };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.haze = haze;
    shader.uniforms.horizon = { value: scene.fog.color };
    shader.vertexShader =
      'varying float altitude;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      altitude = position.y;
    `
      );
    shader.fragmentShader =
      'uniform vec3 horizon; uniform float haze; varying float altitude;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        outgoingLight = mix(horizon, outgoingLight, haze * smoothstep(-12., 105., altitude));
        #include <opaque_fragment>
      `
      );
  };
  const cliffs = new T.Mesh(f.geometry(), mat);
  cliffs.name = 'Ironstone rim';
  scene.add(cliffs);
  return (x, z, light, gale, volcanic, mist) => {
    const edge = min(x, -z, CORE_LIMIT - max(abs(x), abs(z)));
    const strength = min(1, max(0, (edge - 4) / 55));
    cliffs.visible = strength > 0;
    if (!cliffs.visible) return;
    cliffs.position.set(x * 0.98, -128 * (1 - strength), z * 0.98);
    mat.color.copy(scene.fog.color).lerp(white, light * 0.89);
    haze.value = (mist ? 0.29 : 0.71) * (1 - 0.5 * gale) * (1 - 0.33 * volcanic);
  };
}

const white = new T.Color(0xffffff);
