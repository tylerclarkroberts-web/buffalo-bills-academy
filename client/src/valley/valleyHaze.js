import * as T from 'three';
import { height } from '../../../server/valley/land.js';

const { sin, floor } = Math;

// One depth-tested draw for both low banks of mist and light through gaps in
// real crowns. The long axis of each shaft follows the same sun as the shadows.
// No screen-space filter or extra render of the valley, even on Cinematic.
export function valleyHaze(scene, sky) {
  const geometry = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry());
  const anchors = new T.InstancedBufferAttribute(new Float32Array(4 * 512), 4);
  geometry.setAttribute('anchor', anchors);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      cloudMap: sky.cloudMap,
      clock: sky.clock,
      quality: sky.quality,
      sun: sky.sun,
      daylight: sky.daylight,
      dusk: sky.dusk,
      horizon: sky.horizon,
      cover: sky.cover,
      fogBank: { value: 0 },
    },
    vertexShader: `
      attribute vec4 anchor;
      uniform vec3 sun;
      uniform float quality;
      varying vec4 band;
      varying float strength;
      void main() {
        vec3 origin = anchor.xyz;
        vec3 eye = cameraPosition - origin;
        float range = length(eye);
        float seed = dot(origin.xz, vec2(.14,.53));
        float jitter = fract(seed);
        float radius = 48. + 11. * quality;
        float ray = step(.01,anchor.w);
        band = vec4(uv, seed, ray);
        strength = smoothstep(5.,17.,range) * (1.-smoothstep(radius*.63,radius,range));
        vec3 point;
        if (ray > .5) {
          vec3 axis = cross(eye, sun);
          vec3 right = axis / max(.001,length(axis));
          float along = (1.-uv.y) * anchor.w;
          float span = mix(3.,6.7,jitter) * (1. + .08 * along);
          point = origin - sun * along / max(.36,sun.y) + right * position.x * span;
          strength *= (.67 + .62*jitter) * smoothstep(0.,.22,length(axis)/max(1.,range));
        } else {
          vec3 right = vec3(eye.z,0.,-eye.x) / max(.001,length(eye.xz));
          point = origin + right * position.x * (28. + jitter*23.);
          point.y += position.y * (5. + 5.5 * jitter);
          strength *= smoothstep(8.,24.,range) * (1.-smoothstep(.27,.8,abs(eye.y)/max(1.,range)));
        }
        gl_Position = projectionMatrix * viewMatrix * vec4(point,1.);
        if (strength <= 0.) gl_Position = vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: `
      varying vec4 band;
      varying float strength;
      uniform float daylight, clock, cover, dusk, fogBank, quality;
      uniform vec3 horizon;
      uniform sampler2D cloudMap;
      void main() {
        vec2 uv = band.xy;
        vec2 centre = uv*2. - 1.;
        float seed = band.z;
        float opacity = strength;
        vec3 tint;
        if (band.w > .5) {
          float feather = 1. - smoothstep(.08,1.,abs(centre.x));
          float edge = smoothstep(0.,.28,uv.y) * (1.-smoothstep(.56,1.,uv.y));
          vec2 shaft = vec2(.19*uv.x + seed, .012*uv.y - .007*clock);
          vec4 veil = texture2D(cloudMap,shaft);
          float gaps = smoothstep(.27,.81,veil.a + .45*(veil.g-.5));
          opacity *= edge * feather * (.049+.46*gaps) * (1.-.93*cover);
          opacity *= (.38 + .62 * daylight + .52 * dusk) * (quality > 3.5 ? 1.23 : 1.);
          tint = mix(vec3(.2,.36,.55),vec3(1.7,1.31,.77),daylight);
          tint = mix(tint,vec3(1.51,.64,.26),dusk*.79);
        } else {
          vec2 p = vec2(.61*uv.x + seed, .21*uv.y) + vec2(-.004,.0012)*clock;
          vec4 vapor = texture2D(cloudMap,p);
          float cloud = .62*vapor.r + .38*vapor.a;
          float edge = 1.-smoothstep(.02,.97,dot(centre,centre));
          opacity *= edge * smoothstep(.2,.78,cloud) * (.32 + .29*fogBank + .14*cover);
          tint = horizon * (1.19 + .38*cloud);
        }
        gl_FragColor = vec4(tint, opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Canopy light and valley mist';
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  scene.add(mesh);
  const shaft = (x, y, z, drop) => {
    const i = geometry.instanceCount;
    if (i >= anchors.count) return;
    anchors.setXYZW(i, x, y, z, drop);
    geometry.instanceCount++;
  };
  return {
    update(low, mist) {
      mesh.visible = !low;
      material.uniforms.fogBank.value = +mist;
    },
    begin(x, z) {
      geometry.instanceCount = 0;
      anchors.needsUpdate = true;
      // Overlap at the outer fade so crossing a grid line can't add visible fog.
      for (let i = floor(x / 23) - 5; i <= floor(x / 23) + 5; i++) {
        for (let j = floor(z / 23) - 5; j <= floor(z / 23) + 5; j++) {
          const px = i * 23 + 8 * sin(j * 4 + i),
            pz = j * 23 + 8 * sin(i * 7 + j * 2);
          const y = height(px, pz);
          if (y < 9 || sin(px) > 0.4) shaft(px, Math.max(y, 0) + 0.9, pz, 0);
        }
      }
      // The fern grove either side of the station arch.
      for (const side of [-1, 1])
        for (let i = 0; i < 3; i++) {
          shaft(side * (9.7 + 1.74 * i), 6.8 + i * 1.2, -6 - 6 * i, 7 + i * 1.2);
        }
    },
    shaft,
  };
}
