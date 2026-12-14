import * as T from 'three';
import { CORE_LIMIT, randomStream } from '../../../server/valley/land.js';

const size = 512;
const pixel = (x, y) => 4 * ((y & (size - 1)) * size + (x & (size - 1)));
const byte = (v) => Math.min(255, Math.max(0, v));

// Four seamless masks in one linear texture. Keep the bytes around for a
// return trip. Each renderer owns and disposes its own GPU copy.
let sediment;
function sedimentTile() {
  const rng = randomStream(4513);
  const bytes = new Uint8Array(size * size * 4);
  const noise = new Float32Array(size * size);

  // Red is soil at several grain sizes. Blue follows the boundaries
  // between irregular plates of rock, with a darker seam at each edge.
  for (let n = 4; n <= size; n *= 2) {
    const table = Float32Array.from({ length: n * n }, rng);
    const gain = 115 * (4 / n) ** 0.29;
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
        noise[y * size + x] += (a * (1 - fy) + b * fy - 0.5) * gain;
      }
    }
  }
  // Compare the nearest two seeds anywhere across the repeat seam.
  const plates = Float32Array.from({ length: 16 * 16 * 3 }, rng);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = pixel(x, y);
      const u = x / 32,
        v = y / 32;
      const col = Math.floor(u),
        row = Math.floor(v);
      let first = 4,
        second = 4,
        tint = 0;
      for (let j = row - 1; j <= row + 1; j++) {
        for (let i = col - 1; i <= col + 1; i++) {
          const p = ((i & 15) + (j & 15) * 16) * 3;
          const d = (u - i - plates[p]) ** 2 + (v - j - plates[p + 1]) ** 2;
          if (d < first) {
            second = first;
            first = d;
            tint = plates[p + 2];
          } else if (d < second) second = d;
        }
      }
      bytes[k] = byte(128 + noise[k / 4]);
      bytes[k + 1] = bytes[k + 3] = 128;
      const edge = Math.min(1, (Math.sqrt(second) - Math.sqrt(first)) * 6);
      bytes[k + 2] = byte(16 + edge * (115 + tint * 78) - first * 48);
    }
  }

  // Green is gravel with a recessed rim. Alpha holds curled leaf litter
  // and twigs. Draw across wrap boundaries so the tile has no cut edges.
  for (let i = 0; i < 3100; i++) {
    const leaf = i >= 2100;
    const cx = Math.floor(rng() * size),
      cy = Math.floor(rng() * size);
    const a = rng() * 6.28,
      c = Math.cos(a),
      s = Math.sin(a);
    const length = leaf ? 6 + rng() * 10 : 1.8 + 6 * rng() ** 3;
    const width = leaf ? 0.7 + (i % 3 ? 0.19 * length : 0) : length * (0.45 + 0.47 * rng());
    const bend = rng() - 0.5,
      shade = 53 + rng() * 67;
    const radius = Math.ceil(length * 1.2);
    for (let y = -radius; y <= radius; y++)
      for (let x = -radius; x <= radius; x++) {
        const u = (x * c + y * s) / length;
        const v = (y * c - x * s) / width + bend * u * u;
        const d = u * u + (leaf ? Math.abs(v) : v * v);
        if (d > 1.25) continue;
        const k = pixel(cx + x, cy + y) + (leaf ? 3 : 1);
        if (d > 0.94) bytes[k] = Math.min(bytes[k], 52 + (d - 0.94) * 150);
        else bytes[k] = byte(128 + shade * (1 - d * 0.68) + (leaf && v > 0 ? -35 : 0));
      }
  }
  return bytes;
}

export function gorgeGround(material, water) {
  sediment ??= sedimentTile();
  const tile = new T.DataTexture(sediment, size, size);
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.magFilter = T.LinearFilter;
  tile.minFilter = T.LinearMipmapLinearFilter;
  tile.generateMipmaps = true;
  tile.needsUpdate = true;
  material.addEventListener('dispose', () => tile.dispose());
  return (shader) => {
    shader.uniforms.sediment = { value: tile };
    shader.uniforms.tide = water.sea;
    shader.uniforms.riverDetail = water.quality;
    shader.uniforms.rainfall = water.rainfall;
    shader.uniforms.soilDay = water.daylight;
    shader.uniforms.soilSky = water.skyTop;
    shader.uniforms.soilClock = water.clock;
    shader.uniforms.soilNoise = water.cloudMap;
    shader.fragmentShader =
      `
      uniform sampler2D sediment;
      uniform float tide, riverDetail, rainfall, soilDay, soilClock;
      uniform vec3 soilSky;
      uniform vec2 rootOrigin;
      uniform sampler2D rootMap, soilNoise;
    ` +
      shader.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      vec2 bank = groundPoint.xz;
      float dist = length(vViewPosition);
      float reach = 1. - smoothstep(13., 52. + riverDetail * 14., dist);
      float level = tide * (.34 + .66 * smoothstep(35.,108.,min(-bank.x,-bank.y)));
      float y = groundPoint.y - level;
      float slope = 1. - clamp(dot(normal, viewMatrix[1].xyz), 0., 1.);
      vec2 flank = smoothstep(vec2(-32.), vec2(32.), vec2(bank.x, -bank.y));
      float outer = smoothstep(${CORE_LIMIT - 30}.,${CORE_LIMIT + 30}., max(abs(bank.x), abs(bank.y)));
      float wild = smoothstep(67., 103., length(bank));
      float iron = flank.x * flank.y * wild;
      float salt = (1. - flank.x) * flank.y * outer;
      float forest = wild * (1. - flank.y);

      // Warp three different scales in world space so the texture doesn't
      // repeat in stripes across a hillside or slide while walking.
      vec2 shelf = bank + groundPoint.y * vec2(.18,.43);
      vec4 broad = texture2D(sediment, shelf / 54.);
      vec4 soil = texture2D(sediment, (shelf + 0.54 * broad.rr) / 14.1);
      vec4 scree = texture2D(sediment, (bank.yx * vec2(-1.,1.) + soil.rr * .094) / 5.8);
      vec4 grit = vec4(.5);
      if (riverDetail > .5) {
        grit = texture2D(sediment, mat2(.78,.63,-.63,.78) * shelf / 2.13);
      }
      float earth = dot(vec4(broad.r,soil.r,scree.r,grit.r), vec4(.35,.33,.2,.12));
      float flecks = (scree.r - .5) * .43 + (grit.r - .5) * .63;
      float wet = 1. - smoothstep(.015, .29, y + .26 * flecks);
      float bed = 1. - smoothstep(.1, 1.04, y + .46 * flecks);
      float rock = smoothstep(.08,.28,slope + .135 * (earth - .5) + .1 * flecks) * wild;
      float band = sin(y * 4.1 + 6.1 * earth + 1.43 * soil.r + bank.x * .24);
      float ironBand = smoothstep(.48,.96,band) * smoothstep(1.6, 8., y) * iron;
      float sand = max(bed, salt);
      float rubble = smoothstep(.37,.59,soil.r + .23 * flecks) * wild;
      float moss = smoothstep(.49,.65,earth + .24 * flecks + forest * .06)
        * smoothstep(.15,1.15,y) * (1. - smoothstep(2.,8.+forest*12.,y)) * (1. - rock)
        * (1. - salt) * wild * (1. - outer * .7);
      float plates = mix(scree.b, soil.b, .65);
      float gravel = (scree.g - .5) * (.67 + .38 * sand + .85 * rubble) + (soil.g - .5) * (.99 * rubble);
      float leaves = (soil.a - .5) * (.32 + .85 * wild + 1.25 * forest) * (1. - sand) * (1. - rock);
      float fractures = (plates - .5) * (.43 + .48 * iron + 1.14 * rock + .79 * salt);
      vec3 clay = diffuseColor.rgb;
      clay *= mix(vec3(.46,.42,.37), vec3(1.27,1.31,1.15), smoothstep(.25,.73,earth));
      float mulch = smoothstep(.36,.64,broad.r - .32*(scree.b-.5) + .61*flecks);
      clay *= mix(vec3(.85,.68,.52), vec3(1.16,1.13,1.09),mulch);
      clay *= 1. - ironBand * .28;
      clay = mix(clay, vec3(.106,.158,.044) * (earth + .43), moss * .83);
      clay = mix(clay, clay * vec3(.74,.82,.92) + vec3(.044,.03,.031), rock * .8);
      clay *= 1. - .48 * wet * smoothstep(-.47,.0,y);
      clay *= max(.29, 1. + reach * (.77 * flecks + gravel*1.34 + fractures + .38 * (grit.b - .5)));
      clay *= mix(vec3(1.), vec3(2.42,1.08,.58), max(0.,leaves) * reach);
      diffuseColor.rgb = clay * (1. + leaves * reach);

      // The fine footprint map stays registered to each stem. Fade it before
      // either its edge or the compact foliage cut, even between batch rebuilds.
      vec2 local = bank - rootOrigin;
      float contact = texture2D(rootMap, (local*4. + .5)/384.).r;
      float radius = length(local - 48.);
      diffuseColor.rgb *= 1. - contact * (1.-smoothstep(15.,22.+min(riverDetail,1.)*9.,radius));

      // Pores in the clay fill first. Flat hollows reflect sky long before the
      // neighbouring gravel, while the river leaves a slick strip at all tides.
      float hollows = 1.-smoothstep(.28,.59,earth + .23*flecks + .21*gravel);
      float glaze = max(wet, rainfall*(.41+.59*hollows)*(1.-smoothstep(.05,.34,slope)));
      roughnessFactor = mix(.88+.1*flecks,.23+.16*gravel,glaze);
      diffuseColor.rgb *= 1. - .32 * rainfall * (.42+.58*hollows);
      if (riverDetail > .5) {
        vec4 clouds = texture2D(soilNoise,bank*.0034 + soilClock*vec2(.0017,.00054));
        diffuseColor.rgb *= .68 + .37*smoothstep(.18,.7,clouds.r);
      }

      // Derivatives yield a surface gradient in view space. Match the
      // height to the real metre scale, leaving the collision mesh untouched.
      if (riverDetail > .5) {
        float relief = reach * (.022 * earth + .012 * flecks + .024 * gravel
          + .067 * fractures + .012 * leaves + .005 * grit.b - .009 * ironBand);
        if (riverDetail > 3.5) {
          vec4 flint = texture2D(sediment,(bank+grit.rr*.011)*.84);
          relief += reach * .006 * (flint.b + flint.r);
          diffuseColor.rgb *= 1. + reach * (.32*(flint.r-.5)+.13*(flint.b-.5));
        }
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
        vec3 across = cross(dy, normal), down = cross(normal, dx);
        float det = dot(dx, across);
        vec3 bump = dFdx(relief) * across + dFdy(relief) * down;
        // Suppress sparkle when an entire pebble fits inside a pixel.
        bump *= sign(det) / max(abs(det), .0000001);
        normal = normalize(normal - bump * (1.-glaze*.46) * inversesqrt(1. + 6. * dot(bump, bump)));
      }
    `
        )
        .replace(
          '#include <opaque_fragment>',
          `
        vec3 eye = normalize(vViewPosition);
        float fresnel = pow(1.-clamp(dot(normal,eye),0.,1.),3.);
        outgoingLight += (soilSky + vec3(.03,.044,.055)) * glaze * (.045 + .74*fresnel);

        // The two work lamps and the eight survey posts cast warm pools on
        // the station floor. No extra scene lights or per-object shader variants.
        if (soilDay < 1. && dot(bank,bank) < 27.*27.) {
          vec2 localLamp = vec2(abs(bank.x)-5.1,bank.y-2.);
          vec2 octant = abs(bank);
          vec2 pole = vec2(max(octant.x,octant.y),min(octant.x,octant.y)) - vec2(17.55,7.27);
          float pool = exp(-.092*dot(localLamp,localLamp)) + .71*exp(-.115*dot(pole,pole));
          outgoingLight += diffuseColor.rgb * vec3(.89,.43,.135) * pool * (1.-soilDay);
        }
        #include <opaque_fragment>
      `
        );
  };
}
