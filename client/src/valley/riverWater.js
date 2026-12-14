import * as T from 'three';
import { CORE_LIMIT, MAX_WADE } from '../../../server/valley/land.js';

// Each wet tile shares its bed geometry with this transparent pass. Project
// onto the same tidal plane as the server and keep depth in metres so the
// shallow/deep boundary never shifts with wind, light or graphics settings.
export function pondSurface() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      clock: { value: 0 },
      light: { value: 1 },
      wade: { value: MAX_WADE },
      sea: { value: 0 },
      chop: { value: 0 },
      quality: { value: 1 },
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
      uniform float clock, light, wade, chop, quality;
      uniform vec3 sun, skyTop;
      #include <fog_pars_fragment>

      void main() {
        if (depth < 0.) discard;
        vec2 p = surfacePoint.xz;
        vec3 toEye = cameraPosition - surfacePoint;
        vec3 view = normalize(toEye);
        float nearBank = 1. - smoothstep(10., 64., length(toEye));

        // Cross a long swell with smaller currents. World coordinates keep
        // the flow continuous across chunk edges while the camera moves.
        vec2 flow = sin(vec2(.37*p.x + .18*p.y, .44*p.y - .09*p.x) + clock*vec2(.41, -.58));
        vec2 q = p + .71 * flow.yx;
        vec2 wave = sin(vec2(.78*q.x + 1.51*q.y, 1.37*q.x - .64*q.y) + clock*vec2(-1.42, .96));
        vec2 slope = .027 * flow + .044 * wave;
        vec2 ripple = wave;
        if (quality > .5 && nearBank > 0.) {
          vec2 r = q + .33 * wave.yx;
          ripple = sin(vec2(2.91*r.x + 4.3*r.y, 1.73*r.x - 5.18*r.y) + clock*vec2(-2.37, 2.61));
          slope += .032 * nearBank * ripple;
          if (quality > 1.5) {
            vec2 fine = sin(r.yx * vec2(12.7, 9.1) + ripple + clock*vec2(-4.61, 3.84));
            slope += .018 * nearBank * fine;
            if (quality > 2.5) slope += .009 * nearBank * sin(18. * r + fine.yx - clock*4.5);
          }
        }

        float deep = smoothstep(wade - .08, wade + .06, depth);
        vec3 shallow = mix(vec3(.12, .76, .59), vec3(.015, .45, .45), smoothstep(.1, wade, depth));
        vec3 channel = mix(vec3(.009, .16, .24), vec3(.004, .048, .12), smoothstep(.86, 2.1, depth));
        float salt = smoothstep(${CORE_LIMIT}., ${CORE_LIMIT + 50}., max(-p.x, -p.y))
          * smoothstep(0., 32., min(-p.x, -p.y));
        shallow = mix(shallow, vec3(.12, .73, .85), salt);
        vec3 water = mix(shallow, channel, deep) * (.94 + .1 * flow.x + .055 * wave.y);
        if (quality > .5) {
          float lace = 1. - smoothstep(.01, .25, abs(ripple.x + ripple.y + .35 * wave.x));
          water += vec3(.07, .15, .11) * lace * nearBank * (1. - deep) * (.54 + .4 * flow.y);
        }

        // Reflect the live sky and its sun or moon without a second camera.
        // At a low viewing angle, break the horizon with the distant ridgeline.
        slope *= 1. + chop * 1.1;
        vec3 normal = normalize(vec3(slope.x, 1., slope.y));
        vec3 mirror = reflect(-view, normal);
        float grazing = pow(1. - clamp(dot(view, normal), 0., 1.), 3.);
        vec3 horizon = vec3(.67, .84, .92);
        #ifdef USE_FOG
          horizon = fogColor;
        #endif
        vec3 reflected = mix(horizon, skyTop, smoothstep(.1, .66, mirror.y));
        float ridge = .08 + .042 * sin(13. * mirror.x + 9. * mirror.z);
        reflected = mix(horizon * vec3(.18, .34, .39), reflected, smoothstep(ridge - .04, ridge + .04, mirror.y));
        float shine = clamp(dot(normalize(sun), mirror), 0., 1.);
        float glint = smoothstep(.989, .9999, shine);
        vec3 gleam = mix(vec3(.46, .73, 1.), vec3(1., .89, .65), smoothstep(.54, .84, light));
        vec3 rgb = mix(water * light, reflected, .12 + .45 * grazing);
        rgb += gleam * (.13 * pow(shine, 21.) + .86 * glint) * (1. - .78 * chop) * light;

        // Broken foam at the strand, storm crests, and widening rings from
        // the fixed mineral springs. The shallow bank stays visible beneath.
        float lip = depth + .035 * wave.x + .017 * ripple.y;
        float foam = (1. - smoothstep(.01, .061, abs(lip - .084))) * (.48 + .19 * flow.x + .17 * ripple.x);
        foam = max(foam, .79 * chop * smoothstep(1.33, 2.02, wave.x + .63 * ripple.y + .52 * flow.y));
        if (spring > 0.) {
          float ring = sin(26. * spring + clock * 3.7 + .51 * wave.y + .19 * ripple.x);
          foam = max(foam, spring * smoothstep(.53, .96, ring + .28 * ripple.x));
        }
        rgb = mix(rgb, vec3(.86, 1., .96) * light, foam);
        float clearView = 1. - smoothstep(7., 23., length(toEye));
        float alpha = .52 + .16 * deep + .08 * grazing + .31 * foam + .24 * glint
          - clearView * (.11 + .08 * deep) * (1. - grazing);
        gl_FragColor = vec4(rgb, min(.96, alpha) * smoothstep(0., .067, depth));
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
