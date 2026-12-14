import * as T from 'three';
import { CORE_LIMIT, randomStream } from '../../../server/valley/land.js';

// One seamless tile supplies independent scales of clay mottling, sand and
// rounded gravel. These are linear masks, so the actual pigment still comes
// from the biome and the stone beneath a plant stays tied to its world position.
function sedimentTile() {
  const rng = randomStream(4513);
  const size = 256;
  const bytes = new Uint8Array(size * size * 4);
  const noise = new Float32Array(size * size);
  for (let n = 4; n <= 128; n *= 2) {
    const table = Float32Array.from({ length: n * n }, rng);
    const mask = n - 1;
    for (let y = 0; y < size; y++) {
      const v = (y * n) / size,
        j = Math.floor(v);
      const dy = v - j,
        fy = dy * dy * (3 - 2 * dy);
      const row = j * n,
        next = ((j + 1) & mask) * n;
      for (let x = 0; x < size; x++) {
        const u = (x * n) / size,
          i = Math.floor(u),
          k = (i + 1) & mask;
        const dx = u - i,
          fx = dx * dx * (3 - 2 * dx);
        const a = table[row + i] * (1 - fx) + table[row + k] * fx;
        const b = table[next + i] * (1 - fx) + table[next + k] * fx;
        noise[y * size + x] += (a * (1 - fy) + b * fy) / Math.sqrt(n);
      }
    }
  }
  for (let i = 0; i < noise.length; i++) {
    bytes[i * 4] = Math.min(255, noise[i] * 170);
    bytes[i * 4 + 1] = rng() * 255;
    bytes[i * 4 + 2] = 128;
    bytes[i * 4 + 3] = 255;
  }
  // Cut the downstream edge in shade and catch the light on the upstream lip.
  for (let i = 0; i < 720; i++) {
    const cx = Math.floor(rng() * size),
      cy = Math.floor(rng() * size);
    const rx = 1.2 + 5 * rng() ** 3,
      ry = rx * (0.46 + rng() * 0.54);
    const tint = 118 + rng() * 65;
    for (let y = -6; y <= 6; y++)
      for (let x = -6; x <= 6; x++) {
        const r = (x / rx) ** 2 + (y / ry) ** 2;
        if (r > 1.16) continue;
        const offset = ((cx + x) & 255) + size * ((cy + y) & 255);
        bytes[4 * offset + 2] = r > 0.92 ? 58 : tint + (x / rx - y / ry) * 41;
      }
  }
  const tile = new T.DataTexture(bytes, size, size);
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.magFilter = T.LinearFilter;
  tile.minFilter = T.LinearMipmapLinearFilter;
  tile.generateMipmaps = true;
  tile.needsUpdate = true;
  return tile;
}

export function gorgeGround(material, water) {
  const tile = sedimentTile();
  material.addEventListener('dispose', () => tile.dispose());
  return (shader) => {
    shader.uniforms.sediment = { value: tile };
    shader.uniforms.tide = water.sea;
    shader.uniforms.riverDetail = water.quality;
    shader.fragmentShader =
      `
      uniform sampler2D sediment;
      uniform float tide, riverDetail;
    ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 bank = groundPoint.xz;
      float exposure = smoothstep(15., 57., min(bank.x, -bank.y))
        * (1. - smoothstep(${CORE_LIMIT - 32}., ${CORE_LIMIT}., max(bank.x, -bank.y)))
        * smoothstep(80., 114., length(bank));
      if (exposure > 0.) {
        float dist = length(vViewPosition);
        float reach = 1. - smoothstep(22., 64. + riverDetail * 13., dist);
        vec3 strata = texture2D(sediment, bank / 27. + groundPoint.y * vec2(.009, .031)).rgb;
        vec3 gravel = texture2D(sediment, (bank + groundPoint.y * vec2(.09, .29)) / 5.6).rgb;
        float drift = strata.r * .76 + gravel.r * .24;
        float y = groundPoint.y - tide * .34;
        float bed = 1. - smoothstep(.12, .69, y + .41 * (drift - .5));
        float wet = 1. - smoothstep(.04, .23, y + .09 * (gravel.r - .5));
        float moss = smoothstep(.48, .67, drift + .16 * (gravel.g - .5))
          * smoothstep(.29, 1.6, y) * (1. - smoothstep(2., 7., y));
        float band = sin(y * 4.5 + 7.2 * strata.r + 1.9 * gravel.r + bank.x * .24);
        float iron = smoothstep(.66, .95, band) * smoothstep(2.2, 6.4, y);
        vec3 clay = diffuseColor.rgb;
        clay *= mix(vec3(.68, .61, .63), vec3(1.25, 1.43, 1.49), smoothstep(.19,.8,drift));
        clay = mix(clay, vec3(.11,.18,.034) * (drift + .44), moss * .89);
        clay *= 1. - .26 * iron;
        clay *= 1. - .32 * wet * smoothstep(-.43, .0, y);
        clay *= 1. + reach * ((.31 + .94 * bed) * (gravel.b - .5) + .39 * (strata.g - .5));
        if (riverDetail > .5 && reach > 0.) {
          vec3 sand = texture2D(sediment, bank.yx * vec2(-.48,.71)).rgb;
          clay *= 1. + reach * (.31 * (sand.g - .5) + (.38 + .41 * bed) * (sand.b - .5));
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, clay, exposure);
      }
    `
      );
  };
}
