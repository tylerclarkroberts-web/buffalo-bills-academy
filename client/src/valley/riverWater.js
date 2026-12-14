import * as T from 'three';
import { CORE_LIMIT, MAX_WADE, LIMIT, height, rocks, trees } from '../../../server/valley/land.js';

// Project rough reflections against the actual obstacles. Two metres per
// texel, at the terrain's resolution. R stores height, G the footprint,
// B distinguishes foliage from stone and A sets the base of the crown.
// Heights encode 3 steps per metre from -2 m, covering the highest crown.
// All wet tiles share this survey, independent of streamed plant batches.
function bankProfile() {
  const size = LIMIT + 1;
  const data = new Uint8Array(size * size * 4);
  for (const list of [rocks, trees]) {
    const tree = list === trees;
    for (const o of list) {
      const ground = height(o.x, o.z);
      const rise = o.size * (tree ? 12 : 2.1);
      if (ground + rise < -1) continue;
      const cx = (o.x + LIMIT) * 0.5;
      const cz = (o.z + LIMIT) * 0.5;
      const radius = o.size * (tree ? 1.68 : 0.69) + 0.55;
      for (let z = Math.max(0, Math.ceil(cz - radius)); z <= Math.min(size - 1, cz + radius); z++) {
        for (let x = Math.max(0, Math.ceil(cx - radius)); x <= Math.min(size - 1, cx + radius); x++) {
          const d = ((x - cx) ** 2 + (z - cz) ** 2) / (radius * radius);
          if (d > 1) continue;
          const tip = 3 * (2 + ground + rise * (1 - d * 0.44));
          const offset = (z * size + x) * 4;
          if (tip <= data[offset]) continue;
          data[offset] = Math.min(255, tip);
          data[offset + 1] = Math.min(255, (1 - d) * 1.8 * 255);
          data[offset + 2] = tree ? 255 : 0;
          data[offset + 3] = tree ? Math.min(255, 3 * (2 + ground + rise * 0.48)) : 0;
        }
      }
    }
  }
  const map = new T.DataTexture(data, size, size);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Each wet tile shares its bed geometry with this transparent pass. Project
// onto the same tidal plane as the server and keep depth in metres so the
// shallow/deep boundary never shifts with wind, light or graphics settings.
export function pondSurface() {
  const banks = bankProfile();
  const material = new T.ShaderMaterial({
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      bankMap: { value: banks },
      cloudMap: { value: null },
      clock: { value: 0 },
      light: { value: 1 },
      wade: { value: MAX_WADE },
      sea: { value: 0 },
      chop: { value: 0 },
      quality: { value: 1 },
      rainfall: { value: 0 },
      sun: { value: new T.Vector3(0.28, 0.24, -1) },
      skyTop: { value: new T.Color(0x1788d6) },
    },
    vertexShader: `
      varying vec3 surfacePoint;
      varying float depth, spring;
      attribute float froth;
      uniform float sea;
      #include <fog_pars_vertex>
      void main() {
        float level = sea * (.34 + .66 * smoothstep(35., 108., min(-position.x, -position.z)));
        surfacePoint = vec3(position.x, level, position.z);
        depth = level - position.y;
        spring = froth;
        vec4 mvPosition = viewMatrix * vec4(surfacePoint, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 surfacePoint;
      varying float depth, spring;
      uniform float clock, light, wade, chop, quality, rainfall;
      uniform vec3 sun, skyTop, horizon;
      uniform sampler2D bankMap, cloudMap;
      #include <fog_pars_fragment>

      // Trace the reflected ray farther out on Ultra. The soft intersections
      // hide the coarse hull while letting the sky show through under trees.
      vec2 canopy(vec3 ray) {
        vec2 hit = vec2(0.);
        for (int i = 0; i < 19; ++i) {
          if (quality < 2.5 && i == 8 || quality < 3.5 && i == 11) break;
          float n = float(i) * (quality > 3.5 ? .56 : 1.);
          float travel = 1.3 + n * (1.36 + n * .43);
          vec3 sampleAt = surfacePoint + ray * travel;
          vec4 bank = texture2D(bankMap, sampleAt.xz / ${(LIMIT + 1) * 2}. + .5);
          float above = sampleAt.y + 2.;
          float occupied = bank.g * smoothstep(-.4, .65, bank.r * 85. - above);
          float leaves = smoothstep(-.45, .45, above - bank.a * 85.);
          occupied *= mix(.32, 1., leaves) * (1. - smoothstep(15., 72., travel));
          if (occupied > hit.x) hit = vec2(occupied, leaves * bank.b);
        }
        return hit;
      }

      void main() {
        if (depth < 0.) discard;
        vec2 p = surfacePoint.xz;
        vec3 toEye = cameraPosition - surfacePoint;
        float range = length(toEye);
        vec3 view = normalize(toEye);
        float detail = 1. - smoothstep(13., 76., range);

        // Longer swells carry short wind ripples across the surface. Use
        // world coordinates so the current never starts over at tile edges.
        vec2 flow = sin(vec2(.37*p.x + .18*p.y, .44*p.y - .09*p.x) + clock*vec2(.41, -.58));
        vec2 q = p + .48 * flow.yx;
        vec2 swell = sin(vec2(.78*q.x + 1.51*q.y, 1.37*q.x - .64*q.y) + clock*vec2(-1.12, .96));
        vec2 slope = .008 * flow + .014 * swell;
        vec2 chopUV = q * vec2(.017, .044) + vec2(.0033, -.009) * clock;
        vec2 broad = texture2D(cloudMap, chopUV).ag - .5;
        slope += broad * vec2(.097, .15);
        vec2 riffle = broad;
        vec2 wind = broad;
        if (quality > .5 && detail > 0.) {
          vec2 uv = q + broad * .17 + .09 * swell.yx;
          vec2 spun = mat2(.92,.39,-.39,.92) * uv;
          riffle = texture2D(cloudMap, spun * vec2(.029,.12) + clock*vec2(-.006,.037)).ag - .5;
          slope += detail * riffle * vec2(.094, .166);
          if (quality > 1.5) {
            wind = texture2D(cloudMap, uv.yx * vec2(.19, .115) + clock*vec2(.051, -.026)).ga - .5;
            slope += detail * wind.yx * vec2(.105, .138);
            if (quality > 2.5) {
              vec2 capillary = texture2D(cloudMap, spun * vec2(.22,.44) + clock*vec2(.021, .069)).ag - .5;
              slope += detail * capillary * .076;
            }
          }
        }
        // Short-lived rain rings perturb the reflection, independent of
        // the long swells. Freeze them along with the current in still mode.
        float ripple = 0.;
        if (rainfall > 0. && quality > .5 && range < 29.) {
          vec2 spot = mat2(.83,.56,-.56,.83) * p*1.71 + .17*swell;
          vec2 cell = floor(spot);
          vec2 drop = texture2D(cloudMap, (cell*vec2(81.,53.)+.5) / 512.).gb;
          vec2 delta = fract(spot) - .5 - .42*(drop-.5);
          float age = fract(dot(drop,vec2(6.7,2.51)) + clock * 1.42);
          float d = length(delta);
          float edge = d - .28*age;
          ripple = .43 * rainfall * smoothstep(.19,.65,drop.x) * (1.-smoothstep(10.,29.,range)) * (1.-age)
                 * (1.-smoothstep(.008,.058,abs(edge)));
          slope += .19*ripple * delta/max(.041,d);
        }
        slope *= (1. + chop * 1.16) * smoothstep(.01, .32, depth);
        vec3 normal = normalize(vec3(slope.x, 1., slope.y));
        vec3 mirror = reflect(-view, normal);
        float facing = clamp(dot(view, normal), 0., 1.);
        float fresnel = .023 + .977 * pow(1. - facing, 4.7);

        // Teal over the gravel, mineral blue beyond the ford. Keep the
        // navigation cue centred on the server's real wading limit.
        float deep = smoothstep(wade - .085, wade + .075, depth);
        float salt = smoothstep(${CORE_LIMIT}., ${CORE_LIMIT + 50}., max(-p.x, -p.y))
          * smoothstep(0., 32., min(-p.x, -p.y));
        float path = depth / max(.45, facing);
        vec3 shallow = mix(vec3(.057, .52, .37), vec3(.095, .66, .83), salt);
        vec3 water = mix(vec3(.003, .079, .106), shallow, exp(-1.11 * path));
        water *= mix(vec3(1.), vec3(.22, .41, .63), deep);
        water *= 1. + broad.x * .3 + riffle.x * .18;
        if (quality > .5) {
          float net = abs(.76 * riffle.x + .82 * broad.x + .118 * swell.x);
          float lightLine = 1. - smoothstep(.003, .048, net);
          water += vec3(.26,.47,.32) * lightLine * detail * (1. - deep) *
            max(0., .38 + broad.x) * smoothstep(.05,.26,depth) * light * (1. - chop);
        }

        // Use the same sky projection as the atmosphere. The reflected
        // canopy and low ridges interrupt both the sky and the sun glitter.
        vec3 reflected = mix(horizon, skyTop, 1. - exp(-3.45 * max(mirror.y, 0.)));
        vec2 skyUV = mirror.xz * (.12 / max(.06, mirror.y + .085)) + vec2(.0017,.00054) * clock;
        vec4 sky = texture2D(cloudMap, skyUV);
        float clouds = smoothstep(.43,.68, .72 * sky.r + .28 * sky.a + .19 * (sky.g - .5));
        reflected = mix(reflected, horizon * 1.16, clouds * .85);
        float ridge = .16 + (texture2D(cloudMap, mirror.xz * .85).r - .5) * .31;
        float land = 1. - smoothstep(ridge - .13, ridge + .16, mirror.y);
        reflected = mix(reflected, horizon * vec3(.094,.17,.21), land);
        vec2 hit = vec2(0.);
        float reach = smoothstep(-.025,.045,mirror.y) * (1. - smoothstep(.71,.92,mirror.y)) * detail;
        if (quality > 1.5 && reach > 0.) {
          hit = canopy(mirror);
          vec3 cover = mix(vec3(.059,.035,.031), vec3(.009,.043,.027), hit.y) * light;
          reflected = mix(reflected, cover, hit.x * reach);
        }

        float shine = clamp(dot(sun, mirror), 0., 1.);
        float glint = smoothstep(.9978, .99994, shine);
        vec3 gleam = mix(vec3(.4, .76, 1.), vec3(1., .88, .64), smoothstep(.04, .33, horizon.r));
        gleam = mix(gleam, vec3(1., .47, .21), smoothstep(.04,.37,horizon.r - horizon.b));
        float sunlight = (1. - chop * .79) * (1. - land) * (1. - hit.x * reach);
        float sheen = .097 + .86 * fresnel;
        vec3 rgb = mix(water * light, reflected, sheen);
        rgb += gleam * (.18 * pow(shine, 22.) + 1.38 * glint) * sunlight * light;

        // Lacy, retreating tide lines and the mineral bubbles that mark
        // river springs. Storm caps break only on the higher wave faces.
        rgb += ripple * vec3(.21,.34,.47) * light;
        float swash = depth + .046 * swell.x + .19 * riffle.x + .076 * wind.y;
        float lace = 1. - smoothstep(.005,.052, abs(swash - .1));
        float foam = lace * smoothstep(-.13,.17,wind.x + broad.y) * .62;
        foam += .23 * (1. - smoothstep(.05,.36,depth)) * smoothstep(.19,.37,wind.y + riffle.x);
        float crest = smoothstep(.32,.56,broad.y + riffle.x + .15*swell.x + wind.y*.54);
        if (quality > .5 && crest > 0.) {
          vec4 spindrift = texture2D(cloudMap,p*.27+clock*vec2(.051,.022));
          crest *= smoothstep(.24,.68,spindrift.g+.37*(spindrift.a-.5));
        }
        foam = max(foam, chop * crest);
        if (spring > 0.) {
          float ring = sin(28. * spring + clock * 3.7 + 2.8 * riffle.x + 1.5 * wind.y);
          foam = max(foam, spring * smoothstep(.39, .97, ring + wind.x * 2.2 - .19));
        }
        rgb = mix(rgb, vec3(.86, 1., .96) * light, foam);
        float clearView = 1. - smoothstep(8., 24., range);
        float alpha = .26 + .34 * (1. - exp(-1.38 * path)) + .17 * deep + .19 * fresnel
          - clearView * (.104 + .18 * deep) * (.43 + .57 * facing);
        alpha += .52 * foam + .61 * glint * sunlight;
        if (!gl_FrontFacing) {
          // Sunlit ripples overhead and a dark turquoise rim at grazing angles.
          float opening = smoothstep(.41,.91, -view.y + .14 * wind.x + .08 * riffle.x);
          rgb = mix(vec3(.004,.091,.13), vec3(.19,.75,.68), opening) * light;
          rgb += max(0., broad.x + .62 * wind.y) * vec3(.36,.72,.68) * light;
          alpha = .96 - .11 * opening;
        }
        gl_FragColor = vec4(rgb, min(.97, alpha) * smoothstep(0., .067, depth));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  material.addEventListener('dispose', () => banks.dispose());
  return material;
}
