// The summit is beyond the playable valley. Its satellite vents use the actual
// basalt stacks inside the bowl, so smoke never starts on a footpath.
import * as T from 'three';
import { height, rocks } from '../../../server/valley/land.js';
import { Facets, randomStream } from './facets.js';

const { sin, cos, PI, hypot, min, max } = Math;
const summit = 352;

function mountain(haze, heat, clock) {
  const rng = randomStream(130013);
  const rock = new Facets();
  const rings = [
    [51, summit],
    [84, 326],
    [151, 251],
    [238, 173],
    [362, 99],
    [464, 32],
    [538, -60],
  ];
  let last;
  for (const [radius, h] of rings) {
    const ring = [];
    for (let i = 0; i < 64; i++) {
      const angle = ((i + rng() * 0.65) * PI) / 32;
      const spur = 0.1 * sin(7 * angle) + 0.12 * sin(3 * angle) + 0.07 * sin(18 * angle);
      const r = radius * 1.13 * (1 + spur + 0.14 * rng());
      ring.push(new T.Vector3(sin(angle) * r, h + (rng() - 0.5) * min(33, radius * 0.24), cos(angle) * r));
    }
    if (last) {
      for (let i = 0; i < ring.length; i++) {
        const j = (i + 1) % ring.length;
        const color = i % 4 === 0 ? 0x4a3f56 : 0x332d45;
        rock.tri(ring[i], ring[j], last[i], color, 0.6 + 1.6 * rng());
        rock.tri(ring[j], last[j], last[i], color, 0.72 + 0.68 * rng());
      }
    }
    last = ring;
  }
  const material = new T.ShaderMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    uniforms: { haze, heat, clock },
    vertexShader: `
      varying vec3 point, tint;
      void main() {
        tint = color;
        point = position;
        // Keep the foot of the virtual cone behind the physical basin
        // even when looking downhill from the closest part of the rim.
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        eye.xyz *= .16 + 176. / length(eye.xyz);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      varying vec3 point, tint;
      uniform vec3 haze;
      uniform float heat, clock;
      void main() {
        float h = point.y / ${summit}.;
        float a = atan(point.x, point.z);
        float gully = sin(5.*a + .6*sin(7.*a + 12.*h) + .18*sin(47.*h + 2.*a));
        float fork = sin(11.*a + 5.*h + .36*sin(35.*h + 9.*a));
        float d = min(abs(gully), abs(fork)*2.2 + abs(gully)*.15);
        float reach = smoothstep(.79-.62*heat,1.,h + .17*sin(a*9.));
        float flow = .65 + .35*sin(h*31. + a*5. + clock*2.3);
        float width = .04 + reach*(.07+.19*heat)*flow;
        float seam = (1.-smoothstep(.04,1.,d/width)) * reach;
        float rim = smoothstep(.95, 1., h);
        vec3 hot = vec3(1., .17+.41*flow, .018) * (seam+rim);
        hot += vec3(.95,.046,.006) * (1.-smoothstep(0., width*3., d)) * reach;
        vec3 stone = mix(tint, vec3(.59,.056,.011), (.22+.55*heat)*smoothstep(.71,1.03,h));
        vec3 rgb = mix(haze, stone, smoothstep(-.06,1.,h)*.92);
        gl_FragColor = vec4(rgb + hot*(.44+.78*heat), 1.);
        #include <colorspace_fragment>
      }`,
  });
  return new T.Mesh(rock.geometry(), material);
}

// A column and its fountain use one instanced draw each, including all
// three near vents. Seeded launch phases let the pool recycle out of sight.
function vents(group, mouths, distant, haze, cloudMap) {
  const rng = randomStream(distant ? 3271 : 1327);
  // Face each wisp towards the camera. A different patch of the sky noise
  // rides with each one, so it can billow without a hard polygon boundary.
  const vapor = new T.MeshBasicMaterial({ fog: !distant, transparent: true, depthWrite: false });
  vapor.onBeforeCompile = (shader) => {
    shader.uniforms.cloudMap = cloudMap;
    shader.vertexShader =
      'varying vec2 puff, patchUV;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      vec4 mvPosition = modelViewMatrix * instanceMatrix[3];
      vec2 scale = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
      mvPosition.xy += position.xy * scale * length(modelViewMatrix[0].xyz);
      gl_Position = projectionMatrix * mvPosition;
      puff = uv * 2. - 1.;
      patchUV = puff * .19 + float(gl_InstanceID) * vec2(.71, .37);
    `
      );
    shader.fragmentShader =
      'uniform sampler2D cloudMap; varying vec2 puff, patchUV;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        vec4 n = texture2D(cloudMap, patchUV);
        float d = length(puff) - .54 * (n.r - .5) - .34 * (n.a - .5);
        diffuseColor.a *= .58 * (1. - smoothstep(.12, .86, d)) * (1. - smoothstep(.83, 1., length(puff)));
        diffuseColor.rgb *= .42 + .83*n.r + .25*n.g + .16*puff.y;
      `
      );
  };
  const smoke = new T.InstancedMesh(new T.PlaneGeometry(3, 3), vapor, 72);
  const sparks = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial({ fog: !distant }), 180);
  smoke.frustumCulled = sparks.frustumCulled = false;
  group.add(smoke, sparks);
  const seeds = Array.from({ length: sparks.count }, (_, i) => ({
    mouth: mouths[i % mouths.length],
    phase: rng(),
    a: i * 2.4,
    size: 0.62 + 0.53 * rng(),
    speed: 0.78 + rng() * 0.41,
  }));
  const instance = new T.Object3D(),
    tint = new T.Color(),
    warm = new T.Color(0xff4917);
  const violet = new T.Color(0xc6a2ed),
    steam = new T.Color(0xb5adad),
    ash = new T.Color(0x493947);
  return (time, heat, low, reduced, flash = 0) => {
    smoke.count = low ? 36 : 72;
    sparks.visible = heat > 0 && !reduced;
    sparks.count = low ? 72 : 180;
    instance.quaternion.identity(); // Discard the last spark’s rotation before placing the smoke.
    for (let i = 0; i < smoke.count; i++) {
      const { mouth: m, phase, a, size } = seeds[i];
      // Interleave extra puffs between the original launches so a change
      // in graphics quality doesn't reset any of the existing columns.
      const launch = (i % 36) + (i >= 36 ? 0.5 : 0) + phase * 0.21;
      const rise = (launch / 36 + time * 0.085) % 1;
      const wind = rise * rise;
      const width = m.r * (0.106 + wind * 0.89) * (0.62 + 1.42 * heat) * (distant ? 1 : 0.54);
      const swirl = width * (distant ? 1 : 0.51);
      const r = width * (1 - rise ** 5) * size * min(1, rise * 21);
      instance.position.set(
        m.x + swirl * cos(a) + m.r * (distant ? 1.65 : 0.64) * wind,
        m.y + rise * m.r * (1.36 + heat * 2.04),
        m.z + swirl * sin(a) + m.r * (distant ? 1 : 0.22) * wind
      );
      instance.scale.set(r, r * (1.53 - wind), r);
      instance.updateMatrix();
      smoke.setMatrixAt(i, instance.matrix);
      tint
        .copy(steam)
        .lerp(haze.value, 0.64)
        .lerp(ash, heat)
        .multiplyScalar(size * (0.75 + rise * 0.6));
      tint.lerp(warm, heat * max(0, 1 - rise * 3) ** 2);
      if (flash) tint.lerp(violet, 0.64 * flash * max(0, 1 - 4 * Math.abs(rise - 0.31)));
      smoke.setColorAt(i, tint);
    }
    smoke.instanceMatrix.needsUpdate = smoke.instanceColor.needsUpdate = true;
    if (!sparks.visible) return;
    for (let i = 0; i < sparks.count; i++) {
      const { mouth: m, phase, a, size, speed } = seeds[i];
      const t = (phase + time * speed * (distant ? 0.21 : 0.44)) % 1;
      const h = t * (1 - t) * 4;
      const spread = m.r * ((distant ? 0.26 : 0.04) + heat * t * speed * 1.52);
      const r = m.r * (distant ? 0.052 : 0.016) * heat * size * (1 - t * t);
      instance.position.set(m.x + spread * cos(a), m.y + (h * size - t * t) * heat * m.r, m.z + spread * sin(a));
      instance.rotation.set(0, PI / 2 - a, -Math.atan2(1.52 * speed, 4 * size * (1 - 2 * t) - 2 * t), 'YXZ');
      instance.scale.set(r, r * (1.54 + 4 * (1 - h)), r);
      instance.updateMatrix();
      sparks.setMatrixAt(i, instance.matrix);
      sparks.setColorAt(i, tint.setHex(i % 3 ? 0xffc644 : 0xff5120));
    }
    sparks.instanceMatrix.needsUpdate = sparks.instanceColor.needsUpdate = true;
  };
}

// Short discharges stay inside the ash column. The whole sky stays dark.
function plumeLightning(group) {
  const geo = new T.BufferGeometry();
  const vertices = new T.BufferAttribute(new Float32Array(3 * 10 * 2 * 3), 3);
  geo.setAttribute('position', vertices);
  const arc = new T.LineSegments(
    geo,
    new T.LineBasicMaterial({
      color: 0xffdbff,
      transparent: true,
      fog: false,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
  );
  arc.frustumCulled = false;
  group.add(arc);
  let strike;
  return (sky, reduced) => {
    arc.visible = !reduced && sky?.weather === 'ash' && sky.volcanic > 0.58 && sky.flash > 0;
    if (!arc.visible) return 0;
    if (sky.thunder !== strike) {
      strike = sky.thunder;
      const rng = randomStream(strike);
      let i = 0;
      for (const side of [-1, 0, 1]) {
        let x = -32,
          y = summit + 152,
          z = 65;
        for (let j = 0; j < 10; j++) {
          vertices.setXYZ(i++, x, y, z);
          x += (rng() - 0.42) * 32 + side * 6;
          z += (rng() - 0.4) * 28 + side * 5;
          y -= 4 + rng() * 14;
          vertices.setXYZ(i++, x, y, z);
        }
      }
      vertices.needsUpdate = true;
    }
    arc.material.opacity = sky.flash;
    return sky.flash;
  };
}

export function volcano(scene, cloudMap) {
  const range = new T.Group(),
    bowl = new T.Group();
  const haze = { value: new T.Color() },
    heat = { value: 0 },
    clock = { value: 0 };
  range.add(mountain(haze, heat, clock));
  const discharge = plumeLightning(range);
  const plume = vents(range, [{ x: 0, y: summit - 6, z: 0, r: 106 }], true, haze, cloudMap);
  const mouths = rocks
    .filter((p) => p.size > 1.31 && hypot(p.x - 581, p.z + 568) < 23)
    .map((p) => ({ x: p.x + 0.44 * p.size, z: p.z, y: height(p.x, p.z) + 4.2 * p.size, r: p.size * 5.1 }));
  const local = mouths.length && vents(bowl, mouths, false, haze, cloudMap);
  scene.add(range, bowl);
  return (x, z, time, sky, low, reduced) => {
    // Compress the distant mountain into the ring between terrain and sky,
    // preserving its bearing and its apparent height above the walker.
    const dx = 1284 - x,
      dz = -1255 - z;
    const scale = 210 / hypot(dx, dz);
    range.position.set(x + dx * scale, height(x, z) * (1 - scale), z + dz * scale);
    range.scale.setScalar(scale);
    heat.value = sky?.volcanic || 0;
    clock.value = reduced ? 0 : time;
    if (scene.fog) haze.value.copy(scene.fog.color);
    plume(clock.value, heat.value, low, reduced, discharge(sky, reduced));
    bowl.visible = hypot(x - 581, z + 568) < 210;
    if (bowl.visible && local) local(clock.value, heat.value, low, reduced);
  };
}
