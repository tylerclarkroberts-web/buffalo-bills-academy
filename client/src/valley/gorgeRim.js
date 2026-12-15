import * as T from 'three';
import { divides, randomStream } from '../../../server/valley/land.js';
import { Facets } from './facets.js';

// Far cliffs have no collision. Keep the entire apron beyond even Ultra's
// streamed terrain, framing the river with a notch toward Cinder Ridge.
export function gorgeRim(scene, cloudMap) {
  const rng = randomStream(37091);
  const f = new Facets();
  const { sin, cos, PI, abs, min, max } = Math;
  const tau = PI * 2;
  function outcrop(angle, height, width, distance) {
    const n = 17;
    const facets = [];
    for (let i = 0; i < n; i++) {
      const a = (tau * (i + rng() * 0.38)) / n;
      const r = 0.62 + 0.51 * rng();
      facets.push([sin(a) * r, cos(a) * r, 0.53 + 0.59 * rng(), .58 + .41 * rng()]);
    }
    const skew = width * (rng() - 0.5) * 0.46;
    const crest = .3 + .69 * rng();
    const pitch = rng() * .45 - .14;
    let prev;
    for (const [t, radius, pigment] of [
      [-0.46, 1.32, 0x99747c],
      [0.35, 1.06, 0x976877],
      [0.46, .80, 0x9b5e53],
      [0.49, .78, 0xd78764],
      [0.64, .68, 0x90463e],
      [0.72, .72, 0xbd6643],
      [0.75, .65 * crest, 0xda8051],
      [0.96, .56 * crest, 0xa35441],
      [0.99, .58 * crest, 0xc96a41],
      [1, .47 * crest, 0xe59354],
      [1.03, 0, 0xf7c583],
    ]) {
      const ring = facets.map(([x, z, , edge]) => {
        const r = distance + z * radius * width * 0.67;
        const side = x * radius * width + t * skew;
        return new T.Vector3(
          r * sin(angle) + side * cos(angle),
          height * t * (1 - (1 - edge) * (t > .8 ? .32 : .19) * radius) + side * pitch + radius * z * 4,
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
    shader.uniforms.stoneMap = cloudMap;
    shader.uniforms.horizon = { value: scene.fog.color };
    shader.vertexShader =
      'varying vec3 mass;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      mass = position;
    `
      );
    shader.fragmentShader =
      'uniform sampler2D stoneMap; uniform vec3 horizon; uniform float haze; varying vec3 mass;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        float x = atan(mass.x, mass.z) * 340.;
        float y = mass.y + x * .06;
        vec4 cliff = texture2D(stoneMap, vec2(.0095*x, y*.0024));
        vec4 bands = texture2D(stoneMap, vec2(x*.0013, (y + cliff.a * 5.)*.023));
        float shelf = smoothstep(.65, .77, bands.r);
        float fissure = smoothstep(.19,.54,cliff.r*.61 + cliff.g*.39);
        outgoingLight *= .29 + .52*fissure + .28*cliff.a + .32*(bands.r-.5);
        outgoingLight += vec3(.14, .073, .027) * shelf * haze;
        vec3 aerial = mix(horizon,horizon*vec3(.48,.68,.84),smoothstep(3.,95.,mass.y));
        outgoingLight = mix(aerial, outgoingLight, haze * smoothstep(-14., 110., mass.y));
        #include <opaque_fragment>
      `
      );
  };
  const cliffs = new T.Mesh(f.geometry(), mat);
  cliffs.name = 'Ironstone rim';
  scene.add(cliffs);
  return (x, z, light, gale, volcanic, mist) => {
    const { east, south, rim } = divides(x, z);
    const edge = min(east, -south, -rim);
    const strength = min(1, max(0, (edge - 4) / 55));
    cliffs.visible = strength > 0;
    if (!cliffs.visible) return;
    cliffs.position.set(x * 0.98, -128 * (1 - strength), z * 0.98);
    mat.color.copy(scene.fog.color).lerp(white, light * 0.89);
    haze.value = (mist ? 0.27 : 0.73) * (1 - 0.5 * gale) * (1 - 0.33 * volcanic);
  };
}

const white = new T.Color(0xffffff);
