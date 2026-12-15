import * as T from 'three';
import { randomStream } from '../../../server/valley/land.js';

// Tileable density, wisps, grain and ridges. One immutable CPU copy for
// repeat visits, one GPU upload per landscape, shared with the river.
let samples;
function weatherMap() {
  const width = 512;
  if (!samples) {
    const rng = randomStream(7384);
    samples = new Uint8Array(width * width * 4);
    const layer = (start, end, channel) => {
      const field = new Float32Array(width * width);
      let amplitude = 1;
      for (let n = start; n <= end; n *= 2) {
        const grid = Float32Array.from({ length: n * n }, () => rng() - 0.5);
        const fade = (x) => x * x * (3 - 2 * x);
        for (let y = 0; y < width; y++) {
          const v = (y * n) / width,
            j = Math.floor(v),
            dy = fade(v - j);
          const row = j * n,
            next = ((j + 1) % n) * n;
          for (let x = 0; x < width; x++) {
            const u = (x * n) / width,
              i = Math.floor(u),
              k = (i + 1) % n,
              dx = fade(u - i);
            const a = grid[row + i] * (1 - dx) + grid[row + k] * dx;
            const b = grid[next + i] * (1 - dx) + grid[next + k] * dx;
            field[y * width + x] += amplitude * (a * (1 - dy) + b * dy);
          }
        }
        amplitude *= 0.58;
      }
      for (let i = 0; i < field.length; i++)
        samples[i * 4 + channel] = Math.min(255, Math.max(0, 128 + field[i] * 131));
    };
    layer(5, 320, 0);
    layer(32, 256, 1);
    layer(11, 352, 3);
    for (let i = 2; i < samples.length; i += 4) samples[i] = rng() * 256;
  }
  const tex = new T.DataTexture(samples, width, width);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// Draw the sky at far depth. The upper deck spreads towards the horizon,
// the lower one casts its own soft shadow along the current sun bearing.
export function valleySky(water) {
  const cloudMap = weatherMap();
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      skyTop: { value: new T.Color() },
      horizon: { value: new T.Color() },
      sun: { value: new T.Vector3() },
      moon: { value: new T.Vector3() },
      daylight: { value: 1 },
      dusk: { value: 0 },
      cover: { value: 0 },
      fracture: { value: 0 },
      riftTime: { value: 0 },
      toll: { value: 0 },
      cloudMap: { value: cloudMap },
      clock: water.clock,
      quality: water.quality,
    },
    vertexShader: `
      varying vec3 skyDir;
      void main() {
        skyDir = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
      }`,
    fragmentShader: `
      varying vec3 skyDir;
      uniform vec3 skyTop, horizon, sun, moon;
      uniform sampler2D cloudMap;
      uniform float daylight, clock, cover, quality, dusk, fracture, riftTime, toll;

      float stars(vec2 field) {
        vec2 cell = floor(field);
        float star = fract(sin(dot(cell,vec2(41.3,19.17)))*9532.472);
        return step(.963,star) * (1.-smoothstep(.015,.17, length(fract(field)-.5)));
      }

      // One cratered moon. Its displaced echo only appears during a rift.
      vec3 lunar(vec3 sky, vec3 n, vec3 axis, float radius, vec3 tint) {
        float d = length(n - axis) / radius;
        if (d > 2.2) return sky;
        float edge = sqrt(max(0., 1.-d*d));
        vec3 normal = normalize((n - axis)/radius - axis*edge);
        vec2 uv = normal.xy*.33;
        vec4 rock = texture2D(cloudMap,uv);
        float maria = smoothstep(.27,.63,rock.a*.74+rock.r*.26+(rock.g-.5)*.36);
        float pock = abs(texture2D(cloudMap,uv*2.3).a-.51);
        float relief = .78 + .58*rock.g - .13*exp(-48.*pock);
        float phase = smoothstep(-.19,.82,dot(normal, normalize(mix(vec3(-.82,.41,.73),sun,daylight)-axis*.48)));
        vec3 face = tint * (mix(.31,.91,maria)*relief*phase + .11*pow(1.-edge,3.));
        float opacity = (1.-smoothstep(.985,1.,d)) * (1.-cover) * (.96-daylight*.32);
        sky += tint * .08 * exp(-abs(d-1.)*4.) * (1.-cover);
        return mix(sky, sky*(.27+daylight*.6) + face, opacity);
      }

      void main() {
        vec3 n = normalize(skyDir);
        float y = max(n.y,0.);
        float height = 1. - exp(-4.1*y);
        float d = length(n-sun);
        vec3 rgb = mix(horizon, skyTop, height);
        vec3 solar = mix(vec3(.37,.65,1.),vec3(1.,.88,.61),daylight);
        solar = mix(solar,vec3(1.,.45,.14),dusk*.84);
        float hot = exp(-4.6*d);
        rgb += solar * (.87*hot + .19*exp(-1.65*d)) * (1.-.82*cover) * (.065 + .935*daylight);

        if (y > .005) {
          vec2 uv = n.xz*(.12/(y+.085)) + vec2(.0017,.00054)*clock;
          vec4 skyNoise = texture2D(cloudMap,uv);
          if (daylight < .96) {
            vec2 field = n.xz / (y+.34) * 138.;
            float nebula = exp(-8.*abs(dot(n,vec3(.49,.72,.4))+.16));
            rgb += (1.-daylight) * smoothstep(.06,.37,y) * (1.-cover) *
              (vec3(.77,.92,1.)*stars(field) + vec3(.11,.17,.36)*nebula*skyNoise.a);
          }
          rgb = lunar(rgb,n,moon,.133,vec3(.85,.91,.94));
          if (fracture > 0.) {
            vec3 echo = lunar(rgb,n,normalize(moon+vec3(.16,.086,0.)),.086,vec3(.56,.3,.92));
            rgb = mix(rgb, echo, fracture);
          }

          vec2 drift = vec2(.00095,-.0007)*clock;
          float warp = skyNoise.a-.5;
          vec2 wisps = uv*vec2(.89,2.1)+warp*.045-drift;
          vec4 high = texture2D(cloudMap,wisps);
          vec3 rim = mix(vec3(.054,.1,.16),vec3(1.,.96,.85),daylight);
          rim = mix(rim,vec3(1.,.55,.26),dusk*.86);
          float veil = smoothstep(.4,.76,high.r + .15*(high.g-.5));
          rgb = mix(rgb,rim,.24*veil*smoothstep(.03,.38,y));
          vec2 p = uv + .04*vec2(warp,skyNoise.g-.5);
          vec4 base = texture2D(cloudMap,p);
          float density = .72*base.r + .28*base.a + .19*(base.g-.5);
          if (quality > .5) density += .092*(texture2D(cloudMap,p*4.2+drift).g-.5);
          float mass = smoothstep(.43,.68,density+.16*cover);
          float opacity = smoothstep(.456,.624,density+.16*cover)*smoothstep(.014,.117,y);
          vec2 towardsLight = normalize(sun.xz - n.xz*sun.y/(y+.085));
          vec4 side = texture2D(cloudMap,p+towardsLight*.015);
          float light = clamp(.56 + 4.1*(density-dot(side.ra,vec2(.72,.28))) - .22*mass,.0,1.);
          vec3 shadow = mix(vec3(.008,.015,.032),vec3(.23,.36,.46), daylight);
          shadow = mix(shadow,vec3(.21,.118,.21),dusk*.68);
          vec3 cloud = mix(shadow,rim,light);
          cloud += solar * (.26+.9*hot) * (1.-mass) * (.05+.95*daylight);
          cloud *= (1.-.64*cover);
          rgb = mix(rgb,cloud, opacity*.94);
          rgb += (1.-.93*mass) * (1.-cover) * solar *
            (.91*daylight*exp(-19.*d) + 3.2*daylight*(1.-smoothstep(.022,.024,d)));
          if (fracture > 0.) {
            // A moving slit onto a second, midnight sky. Bend the edges
            // around the whole dome without a seam at the camera's back.
            float t = riftTime * .17;
            float axis = n.x*3.9 + n.z*2.7;
            float arch = .26 + .092*sin(axis + t*.33)
                        + .046*sin(2.3*axis - t) + .014*sin(n.z*27. + n.x*17. + t);
            float h = y - arch + .042*(skyNoise.a-.5) + .019*(high.r-.5);
            float width = max(.002,.017 + .019*sin(1.6*axis + t) + .036*(high.r-.5)) * (1. + 1.47*toll);
            float edge = abs(h) - width;
            float threads = .07 + .86*smoothstep(.33,.75,high.g);
            float opening = (1.-smoothstep(-.002,.007,edge))*fracture;
            vec3 voidSky = vec3(.003,.006,.013) + vec3(.038,.014,.123)*skyNoise.a*skyNoise.r;
            vec2 field = n.xz / (y + .64) * 97.;
            voidSky += vec3(.86,.93,1.) * stars(field) * (1. + .6*toll);
            rgb = mix(rgb, voidSky, opening);

            vec3 glint = mix(vec3(.09,.56,.51),vec3(.48,.24,.53),smoothstep(-.01,.01,h));
            float rimLight = exp(-abs(edge)*252.) + .17*exp(-abs(edge)*39.);
            float curtain = exp(-max(0., edge)*10.)*smoothstep(.0,.034,edge);
            float fibres = .5 + .5*sin(axis*33. + 4.*sin(axis*6. + t*.46) + t);
            if (quality > .5) fibres *= .58 + .42*sin(148.*axis + 2.*t);
            float light = rimLight * (.23 + threads) + curtain * (.12 + .48*fibres) * threads;
            rgb *= 1.-.38*fracture*exp(-max(0.,edge)*6.);
            rgb += glint * light * fracture * (.56 + .49*toll);
          }
        }
        gl_FragColor = vec4(rgb,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  material.addEventListener('dispose', () => cloudMap.dispose());
  const sky = new T.Mesh(new T.SphereGeometry(30, 28, 20), material);
  for (const key of ['sun', 'skyTop', 'cloudMap', 'daylight', 'horizon']) water[key] = material.uniforms[key];
  sky.name = 'Valley sky';
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}
