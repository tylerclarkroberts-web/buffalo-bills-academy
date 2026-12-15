import * as T from 'three';
import { height, waterLevel, distance } from '../../../server/valley/land.js';
import { diveSites } from '../../../server/valley/diving.js';
import { Facets, randomStream, disposeTree } from './facets.js';

const { PI, sin, cos, min, max } = Math;
const V = T.Vector3;

// Each bed has a different silhouette when it first appears through the silt.
function fossil(site) {
  const f = new Facets(),
    bone = 0xffdd80,
    shadow = 0xd36822;
  const ray = (a, r) => [cos(a) * r, 0.34, sin(a) * r];
  if (site.id === 'fan' || site.id === 'lily') {
    for (let i = 0; i < 15; i++) {
      const a = site.id === 'fan' ? 0.3 + i * 0.18 : (i * 2 * PI) / 15;
      f.rod(ray(a, 0.04), ray(a, 0.88), 0.026, 0.08, i % 2 ? bone : shadow);
    }
  } else if (site.id === 'jaw') {
    for (let i = 0; i < 13; i++) {
      const a = i * 0.33 - 0.4;
      f.rod(ray(a, 0.79), ray(a + 0.33, 0.79), 0.101, 0.1, bone);
      f.rod(ray(a, 0.79), [cos(a) * 0.55, 0.69, sin(a) * 0.55], 0.112, 0.01, 0xfff9d2);
    }
  } else if (site.id === 'coil') {
    for (let i = 0; i < 32; i++) {
      const a = i * 0.36,
        r = 0.04 + i * 0.025;
      f.rod(ray(a, r), ray(a + 0.36, r + 0.025), 0.05 + r * 0.16, 0.04 + r * 0.16, i % 4 ? bone : shadow);
    }
  } else if (site.id === 'plate') {
    for (let i = 0; i < 8; i++) {
      f.oval(0, 0.33 + i * 0.015, i * 0.21 - 0.74, 0.67 - i * 0.049, 0.17, 0.21, i % 2 ? bone : shadow);
    }
  } else {
    for (let i = 0; i < 10; i++) {
      const a = (i * PI) / 5;
      f.rod(ray(a, 0.17), [cos(a) * 0.72, i % 2 ? 0.7 : 1.04, sin(a) * 0.72], 0.102, 0.01, bone);
    }
  }
  const mesh = new T.Mesh(f.geometry(), new T.MeshPhongMaterial({ vertexColors: true, emissive: 0xffad31 }));
  mesh.position.set(site.x, height(site.x, site.z), site.z);
  mesh.name = site.name;
  return mesh;
}

// Project refracted light onto the same two-metre triangles as the riverbed.
// The second pass is local to the garden and only drawn underwater.
function caustics(site, clock) {
  const x0 = 2 * Math.floor((site.x - site.radius) / 2);
  const z0 = 2 * Math.floor((site.z - site.radius) / 2);
  const n = site.radius + 2;
  const points = [],
    indices = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = x0 + i * 2,
        z = z0 + j * 2;
      points.push(x, height(x, z) + 0.025, z);
      const k = n * j + i;
      if (i && j) indices.push(k - n - 1, k - 1, k, k - n - 1, k, k - n);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setIndex(indices);
  return new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { clock, level: { value: 0 }, basin: { value: new V(site.x, site.z, site.radius) } },
      vertexShader: `
      varying vec3 point;
      void main() {
        point = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
      fragmentShader: `
      varying vec3 point;
      uniform float clock, level;
      uniform vec3 basin;
      void main() {
        float edge = 1. - smoothstep(.5, .92, length(point.xz-basin.xy) / basin.z);
        float mask = edge * smoothstep(1., 2., -point.y) * (1. - smoothstep(8., 20., length(cameraPosition - point)));
        vec2 p = point.xz + .25 * vec2(sin(.74*clock + point.z), cos(.63*clock + point.x));
        float a = sin(p.x * 2.24 + clock) + cos(3.9 * p.y - .51 * clock);
        float b = sin(dot(p,vec2(2.73, 1.54)) - .47 * clock) + cos(dot(p,vec2(1.36, -2.2)) + clock);
        float net = 1. - smoothstep(.025,.19, min(abs(a), abs(b)));
        gl_FragColor = vec4(.35,.92,.79, (.037 + .17 * net) * mask * level);
      }`,
    })
  );
}

function garden(site) {
  const group = new T.Group(),
    shell = fossil(site);
  const rock = new Facets(),
    plant = new Facets();
  const random = randomStream(173 * site.x + site.z);
  const grove = site.id === 'coil' || site.id === 'plate';
  const color = { coil: 0xaaca43, fan: 0xeb6b45, jaw: 0xdd3751, lily: 0xffb623, crown: 0xcc72f1, plate: 0x2fdab6 }[
    site.id
  ];
  // Keep the shaft around the fossil open from every direction.
  rock.oval(site.x, shell.position.y - 0.21, site.z, 1.25, 0.5, 1.25, 0x325755, 11, 5);
  for (let i = 0; i < 110; i++) {
    const a = i * 2.4;
    const radius = 4.2 + random() * (site.radius * 0.81 - 4.2);
    const x = site.x + sin(a) * radius,
      z = site.z + cos(a) * radius;
    const y = height(x, z) - 0.08;
    const room = waterLevel(x, z, -0.98) - y - 0.36;
    if (room < 0.7) continue;
    const h = min(room, (grove ? 4.8 : 2.4) * (0.3 + random() * 0.7));
    if (i % 3 === 0) rock.oval(x, y, z, 1.55, h * 0.39, 1.19, i % 2 ? 0x22585c : 0x4a6660, 6, 3, 0.22);
    if (grove || i % 5 === 1) {
      // Each clump forms a fan of tapering twisted blades. Vertex colour
      // runs from the dim root to translucent-looking chartreuse tips.
      for (let j = 0; j < 5; j++) {
        const bend = a + 2.4 * j;
        const length = h * (1 - j * 0.118);
        let l, r;
        for (let k = 0; k <= 7; k++) {
          const v = k / 7,
            w = (0.03 + 0.135 * sin(v * PI)) * (k === 7 ? 0.05 : 1);
          const u = x + 0.47 * v * cos(bend) + 0.14 * sin(v * 9 + a);
          const b = z + 0.53 * v * sin(bend) + 0.1 * sin(v * 8 + bend);
          const left = new V(u - w * sin(bend + v * 2), y + v * length, b + w * cos(bend + v * 2));
          const right = new V(2 * u - left.x, left.y, 2 * b - left.z);
          if (k > 0) {
            const leaf = j % 2 ? 0x28a48b : grove ? color : 0x6bb93d;
            plant.tri(l, r, left, leaf, 0.24 + 0.7 * v);
            plant.tri(r, right, left, leaf, 0.29 + 0.78 * v);
          }
          l = left;
          r = right;
        }
      }
    } else if (site.id === 'crown' || i % 6 === 0) {
      for (let j = 0; j < 4; j++) {
        const u = x + cos(j * 2.4) * 0.37,
          b = z + sin(j * 2.4) * 0.37;
        const top = y + h * (1 - j * 0.18);
        rock.rod([x, y, z], [u, top, b], 0.112, 0.18, color, 7);
        rock.rod([u, top, b], [u, top + 0.025, b], 0.145, 0.125, 0x482c60, 7);
      }
    } else {
      // Branching sea fans and the feeding arms of stalked crinoids.
      const lily = site.id === 'lily';
      const joint = [x, y + h * (lily ? 0.76 : 0.3), z];
      rock.rod([x, y, z], joint, 0.102, 0.048, color);
      for (let j = -3; j < 4; j++) {
        const side = lily ? j * 0.9 : a;
        const span = lily ? 0.49 : j * 0.24;
        const mid = [x + cos(side) * span, y + h * (lily ? 0.87 : 0.62), z + sin(side) * span];
        rock.rod(joint, mid, 0.052, 0.037, color);
        for (const s of [-1, 1]) {
          const tip = [mid[0] + s * 0.115, y + h * (0.8 + random() * 0.2), mid[2] + s * 0.12];
          rock.rod(mid, tip, 0.04, 0.018, j % 2 ? color : 0xffae52, 4);
        }
      }
    }
  }
  const stone = new T.Mesh(rock.geometry(), new T.MeshPhongMaterial({ vertexColors: true, shininess: 8 }));
  const fronds = new T.Mesh(plant.geometry(), new T.MeshPhongMaterial({ vertexColors: true, side: T.DoubleSide }));
  const clock = { value: 0 };
  fronds.material.onBeforeCompile = (shader) => {
    shader.uniforms.swell = clock;
    shader.vertexShader =
      'uniform float swell;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      transformed.x += sin(swell + position.z + position.y) * .17 * color.g;
      transformed.z += cos(swell + position.x + position.y * .8) * .11 * color.g;
    `
      );
  };
  const pores = new T.BufferGeometry();
  const motes = [];
  for (let i = 0; i < 480; i++) {
    const a = i * 2.4,
      d = 0.6 + 18 * random();
    motes.push(site.x + sin(a) * d, shell.position.y + random() * -shell.position.y, site.z + cos(a) * d);
  }
  pores.setAttribute('position', new T.Float32BufferAttribute(motes, 3));
  const plankton = new T.Points(
    pores,
    new T.PointsMaterial({
      size: 0.055,
      color: 0xa8ffe6,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
  );
  group.name = site.habitat;
  const light = caustics(site, clock);
  group.add(shell, stone, fronds, plankton, light);
  return { group, site, shell, clock, plankton, light };
}

// Move the boom below the surface with the diver. Check every step against
// the actual bed so swimming up a steep wall cannot put the camera in rock.
export function diveCamera(body, camera, center, sea, yaw, pitch, sub) {
  const amount = min(1, sub / 0.9);
  const axisX = -sin(yaw),
    axisZ = cos(yaw);
  const head = body.y + 1.12;
  let back = 0.5;
  for (let d = 0.5; d <= 5.3; d += 0.24) {
    const x = body.x + axisX * d,
      z = body.z + axisZ * d;
    const level = waterLevel(x, z, sea);
    if (height(x, z) > min(level - 0.78, head + 0.14 * d)) break;
    back = d;
  }
  const x = body.x + axisX * back,
    z = body.z + axisZ * back;
  const y = min(waterLevel(x, z, sea) - 0.17, head + back * (0.09 + pitch * 0.34));
  const eye = new V(x, max(height(x, z) + 0.36, y), z);
  camera.position.lerp(eye, amount);
  center.lerp(new V(body.x - axisX * 1.5, head + 0.16, body.z - axisZ * 1.5), amount);
}

export function diveScene(scene) {
  let bed;
  const haze = new T.Color(0x116572);
  return function draw(s, body, camera, center, sea, yaw, pitch, t, low, reduced) {
    const sub = waterLevel(body.x, body.z, sea) - body.y - 1.04;
    // Don't rebuild a garden when a swimmer straddles the visibility radius.
    const site = diveSites.find((a) => distance(a, body) < a.radius + (bed?.site === a ? 32 : 22));
    if (bed && bed.site !== site) {
      disposeTree(bed.group);
      bed = null;
    }
    if (site) {
      if (!bed) {
        bed = garden(site);
        scene.add(bed.group);
      }
      const clock = reduced ? 0 : t;
      bed.clock.value = clock * 1.3;
      bed.light.visible = !low && sub > 0.5;
      bed.light.material.uniforms.level.value = (s.night ? 0.28 : 1) * min(1, max(0, sub - 0.5));
      bed.plankton.visible = !low && sub > 0.25;
      bed.plankton.position.y = 0.34 * sin(clock);
      bed.shell.material.emissiveIntensity = s.home.diveLog?.includes(site.id) ? 0.07 : 0.84 + 0.33 * sin(3 * clock);
    }
    if (sub <= 0.001) return;
    diveCamera(body, camera, center, sea, yaw, pitch, sub);
    const blend = min(1, max(0, (waterLevel(camera.position.x, camera.position.z, sea) - camera.position.y) * 4));
    scene.fog.color.lerp(haze, blend);
    scene.fog.density += (0.07 - scene.fog.density) * blend;
  };
}
