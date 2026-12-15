import * as T from 'three';
import { randomStream } from '../../../server/valley/land.js';
import { stormCell } from './weatherCues.js';

const tau = 2 * Math.PI;

// Two banks of rolling cloud on the same bearings as the ordinary sky.
// Vertex interpolation breaks the cloud lips into facets, even on phones.
function shelf() {
  return new T.Mesh(
    new T.SphereGeometry(250, 176, 12, 0, tau, 0, Math.PI / 2),
    new T.ShaderMaterial({
      side: T.BackSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        clock: { value: 0 },
        weight: { value: 0 },
        flash: { value: 0 },
        eclipse: { value: false },
        transit: { value: 0 },
        sun: { value: new T.Vector3() },
      },
      vertexShader: `
      uniform float clock;
      varying vec3 bearing, rolls;
      void main() {
        bearing = position;
        float a = atan(position.x, .0001-position.z);
        float w = a + clock*.012;
        float crest = .16 + .035*sin(3.*w) + .019*cos(8.*w + clock*.03);
        rolls.x = crest - .026*abs(sin(12.*w + sin(7.*a))) + .008*sin(47.*w);
        rolls.y = .075 + crest*.84 - .037*abs(sin(9.*w + clock*.11)) + .009*sin(33.*w);
        rolls.z = .46 + .26*cos(5.*w) + .13*sin(32.*w) + .12*cos(71.*w);
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*position,1.);
      }`,
      fragmentShader: `
      uniform vec3 sun;
      uniform float weight, flash, transit;
      uniform bool eclipse;
      varying vec3 bearing, rolls;
      void main() {
        vec3 n = normalize(bearing);
        float a = n.y - rolls.x, b = n.y - rolls.y;
        vec3 haze = mix(vec3(.019,.082,.126), vec3(.17,.36,.38), rolls.z);
        vec3 first = mix(vec3(.013,.028,.062), vec3(.16,.27,.34), smoothstep(.006,.11,a));
        vec3 second = mix(vec3(.014,.019,.049), vec3(.061,.106,.196), smoothstep(.01,.18,b));
        vec3 cloud = mix(haze, first, smoothstep(-.005,.006,a));
        cloud = mix(cloud, second, smoothstep(-.004,.004,b));
        float shelf = n.y - .122 - rolls.y*.91 - .051*rolls.z;
        cloud *= .66 + .56*rolls.z;
        cloud += vec3(.05,.068,.113) * exp(-abs(shelf)*27.);
        cloud = mix(cloud, vec3(.012,.018,.052), smoothstep(.31,.84,n.y));
        cloud += vec3(.17,.27,.48) * flash * (.15 + .55*rolls.z) * (1.-smoothstep(.24,.52,n.y));
        if (eclipse) {
          vec3 p = n - sun;
          float r = length(p), d = abs(r - .044);
          float theta = atan(p.y, p.x + .00001);
          float rays = .6 + .16*sin(13.*theta) + .12*sin(31.*theta) + .1*sin(53.*theta);
          cloud += vec3(.86,.27,.055)*exp(-d*15.)*rays;
          cloud += vec3(1.,.72,.26)*(1.-smoothstep(.046,.053,r));
          float shadow = length(p - vec3(transit,0.,0.));
          cloud = mix(vec3(.008,.006,.021),cloud,smoothstep(.041,.043,shadow));
        }
        gl_FragColor = vec4(cloud, weight*smoothstep(.043,.142,n.y));
        #include <colorspace_fragment>
      }`,
    })
  );
}

// A storm cell forks in three places around the valley. Reuse the buffer,
// changing the path only when the server announces the next bolt.
function lightning() {
  const geometry = new T.BufferGeometry();
  const mainSteps = 22,
    forkSteps = 7,
    spacing = 4;
  const segments = 3 * (mainSteps + Math.floor(mainSteps / spacing) * forkSteps);
  const points = new T.BufferAttribute(new Float32Array(segments * 6 * 3), 3);
  geometry.setAttribute('position', points);
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { flash: { value: 0 } },
      vertexShader: `
      varying float glow, edge;
      void main() {
        edge = float(gl_VertexID % 2)*2.-1.;
        glow = smoothstep(9.,34.,position.y)*(1.-smoothstep(70.,98.,position.y));
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*position,1.);
      }`,
      fragmentShader: `
      uniform float flash;
      varying float glow, edge;
      void main() {
        float core = 1. - smoothstep(.08,.31,abs(edge));
        float bloom = 1. - abs(edge);
        gl_FragColor = vec4(vec3(.4,.58,1.)*bloom*.53 + core, glow*flash);
      }`,
    })
  );
  let last;
  function strike(seed) {
    if (seed === last) return;
    last = seed;
    const { rand, bearing } = stormCell(seed);
    let i = 0;
    for (let k = 0; k < 3; k++) {
      const angle = bearing(k);
      const s = Math.sin(angle),
        c = Math.cos(angle);
      const vertex = (u, v) => points.setXYZ(i++, s * 211 + u * c, v, -c * 211 + u * s);
      function fork(u, v, drift, width, main) {
        const steps = main ? mainSteps : forkSteps;
        for (let j = 0; j < steps; j++) {
          const x = u + drift + (rand() - 0.5) * (main ? 10 : 6);
          const y = v - (main ? 4 : rand() * 3.8);
          const w = main ? width : width * (1 - j / steps);
          // Alternate left and right vertices for the soft edge in the shader.
          vertex(x - w, y);
          vertex(u + w, v);
          vertex(u - w, v);
          vertex(u + w, v);
          vertex(x - w, y);
          vertex(x + w, y);
          if (main && (j + 1) % spacing === 0) fork(x, y, rand() < 0.5 ? -3 : 3, width * 0.66, false);
          u = x;
          v = y;
        }
      }
      fork(0, 96, rand() * 3 - 1.5, k === 0 ? 2.74 : 1.78, true);
    }
    points.needsUpdate = true;
  }
  return { mesh, strike };
}

// Wrap a fixed volume of drops in world space so walking doesn't drag the rain along.
function downpour() {
  const seed = randomStream(9587),
    drops = [];
  for (let i = 0; i < 3200; i++) {
    const x = seed() * 46,
      y = seed() * 26,
      z = seed() * 46;
    drops.push(x, y, z, x, y, z);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(drops, 3));
  return new T.LineSegments(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { clock: { value: 0 }, weight: { value: 0 } },
      vertexShader: `
      uniform float clock, weight;
      varying float opacity;
      void main() {
        vec3 box = vec3(46.,26.,46.);
        vec3 drift = vec3(8.*clock-2.5*cos(clock*.63), -18.*clock, 2.*clock);
        vec3 wind = vec3(8.+1.575*sin(clock*.63),-18.,2.);
        float speed = .78+.024*position.y;
        vec3 offset = mod(position - cameraPosition + drift*speed, box) - box*.5;
        float tail = float(gl_VertexID % 2);
        vec3 p = offset - tail*wind*.027*speed;
        float dist = length(offset);
        opacity = weight * (.48-.39*tail) * smoothstep(1.8,5.,dist)*(1.-smoothstep(14.,23.,dist));
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*p,1.);
      }`,
      fragmentShader: `
      varying float opacity;
      void main() { gl_FragColor = vec4(.72,.92,1.,opacity); }`,
    })
  );
}

export function tempest(scene) {
  const front = shelf(),
    rain = downpour(),
    { mesh: bolts, strike } = lightning();
  const clouds = front.material.uniforms,
    drops = rain.material.uniforms;
  for (const obj of [front, bolts, rain]) {
    obj.frustumCulled = false;
    obj.visible = false;
    scene.add(obj);
  }
  front.renderOrder = -6;
  bolts.renderOrder = -5;
  return (x, z, time, sky, low, reduced) => {
    const gale = sky?.gale || 0;
    front.visible = gale > 0;
    rain.visible = front.visible && !reduced;
    bolts.visible = rain.visible && sky.thunder > 0 && sky.flash > 0;
    if (!front.visible) return;
    const angle = ((sky.day ?? 0.5) - 0.25) * tau;
    clouds.sun.value.set(Math.cos(angle) * 0.65 + 0.28, 0.135 + Math.abs(Math.sin(angle)) * 0.107, -1).normalize();
    // Cross the sun during the warning and uncover it as the storm withdraws.
    clouds.eclipse.value = sky.event === 'Eclipse flood' || sky.floodWarning;
    const direction = sky.day < 0.5 ? -1 : 1;
    clouds.transit.value = reduced ? 0 : direction * 0.12 * Math.max(0, 1 - gale / 0.7);
    clouds.weight.value = Math.min(1, gale * 1.6);
    clouds.clock.value = reduced ? 0 : time;
    clouds.flash.value = bolts.visible ? sky.flash : 0;
    if (bolts.visible) {
      strike(sky.thunder);
      bolts.material.uniforms.flash.value = sky.flash;
    }
    drops.clock.value = time;
    const drizzle = sky.weather === 'drizzle';
    drops.weight.value = drizzle ? gale * 1.8 : gale;
    rain.geometry.setDrawRange(0, rain.geometry.attributes.position.count / (low ? 2 : 1) / (drizzle ? 4 : 1));
  };
}
