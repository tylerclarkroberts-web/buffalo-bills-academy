import * as T from 'three';
import { height, TERRAIN_STEP as step, randomStream } from '../../../server/valley/land.js';
import { Facets } from './facets.js';
import { lavaBeds, lavaFlows } from '../../../server/valley/lava.js';

// Lay the lava on the actual ground triangles. The first component marks the
// damaging edge. Only the current, never that line, moves during eruptions.
function crust(bed, path) {
  const { x, z, width, depth, field } = bed;
  const positions = [],
    indices = [],
    uv = [];
  const dx = path.at(-1)[0] - path[0][0],
    dz = path.at(-1)[1] - path[0][1];
  const length = Math.hypot(dx, dz);
  const crumbs = new Facets();
  const rng = randomStream(1337 + x);
  const chips = [0x43313b, 0x372a33, 0x30232a, 0x732e22];

  for (let j = 0; j < depth; j++) {
    for (let i = 0; i < width; i++) {
      const u = x + i * step,
        v = z + j * step;
      positions.push(u, height(u, v) + 0.018, v);
      const k = i + j * width;
      uv.push(field[k], (dx * u + dz * v) / length, (dz * u - dx * v) / length);
      if (field[k] >= -0.16 && field[k] <= 1.62) {
        for (let n = 0; n < 4; n++) {
          const a = u + rng() * 1.54 - 0.77,
            b = v + rng() * 1.54 - 0.77;
          const w = 0.14 + rng() ** 2 * 0.56;
          crumbs.oval(a, height(a, b) - 0.07 * w, b, w, w * (0.28 + rng() * 0.32), w * 0.76, chips[n], 6, 3);
        }
      }
      if (i && j) {
        if (Math.min(field[k], field[k - 1], field[k - width], field[k - width - 1]) < 3.5)
          indices.push(k - width - 1, k - 1, k, k, k - width, k - width - 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('bed', new T.Float32BufferAttribute(uv, 3));
  return { stream: g, clinker: crumbs.geometry() };
}

function molten(cloudMap, clock, eruption) {
  const material = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { cloudMap, clock, eruption });
    shader.vertexShader =
      'attribute vec3 bed; varying vec3 channel; varying vec2 locationXZ;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       channel = bed; locationXZ = position.xz;`
      );
    shader.fragmentShader =
      `
      varying vec3 channel; varying vec2 locationXZ;
      uniform sampler2D cloudMap;
      uniform float clock, eruption;
    ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      // Sliding rafts of dark crust over a brighter, faster current. The
      // grain and stone use the same tileable noise as the sky and water.
      vec2 p = locationXZ;
      float d = channel.x;
      vec4 rock = texture2D(cloudMap, p * .102);
      float shore = d + (rock.a - .5) * 1.5;
      float drift = clock * .74;
      vec2 current = channel.yz - vec2(drift, 0.);
      vec4 folds = texture2D(cloudMap, current * vec2(.038, .107) + (rock.ra - .5) * .009);
      vec4 plates = texture2D(cloudMap, current * .061 + (folds.ra - .5) * .031);
      float seam = abs(plates.a - .49 + .24 * (folds.g - .5));
      float glass = smoothstep(.066, .16, seam + .19 * (folds.r - .5));
      float line = 1. - smoothstep(.008, .059, seam);
      float ripple = .5 + .5 * sin(3.4 * channel.y - 3.6 * drift + folds.a * 7. + 3. * d);
      float heat = clamp(.28 + .4 * folds.r + .19 * ripple + .34 * line + .15 * eruption, 0., 1.);
      vec3 liquid = mix(vec3(.98, .028, .002), vec3(1.6, .50, .075), heat * heat);
      liquid = mix(liquid, vec3(.052 + .12 * plates.g, .012, .018), .9 * glass);
      // One unbroken hot rim remains visible at night and with motion off.
      float lip = 1. - smoothstep(.0, .3, abs(d));
      vec3 coal = vec3(.071, .047, .058) * (.59 + rock.g + .7 * rock.b);
      coal.r += .19 * (1. - smoothstep(.15, 1.18, shore));
      vec3 surface = mix(liquid, coal, smoothstep(-.07, .07, d));
      diffuseColor.rgb = mix(surface, vec3(1.2, .27, .028), lip * (.47 + .47 * rock.a));
      diffuseColor.a *= 1. - smoothstep(.76, 2.94, shore);
    `
      );
  };
  return material;
}

export function lava(scene, cloudMap, eruption) {
  const clock = { value: 0 };
  const material = molten(cloudMap, clock, eruption);
  const cooled = new T.MeshLambertMaterial({ vertexColors: true });
  const flows = lavaBeds.map((bed, i) => {
    const { stream, clinker } = crust(bed, lavaFlows[i]);
    const mesh = new T.Mesh(stream, material);
    mesh.add(new T.Mesh(clinker, cooled));
    mesh.name = 'Molten rock';
    scene.add(mesh);
    return mesh;
  });

  // Short showers of incandescent droplets. One pooled draw for all nearby beds.
  const sparks = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial(), 96);
  sparks.name = 'Lava spatter';
  sparks.frustumCulled = false;
  scene.add(sparks);
  const rng = randomStream(19087),
    drops = [];
  for (const bed of lavaBeds) {
    const { x, z, field, width } = bed;
    for (let i = 0; i < field.length; i++) {
      if (field[i] > -1 || rng() > 0.42) continue;
      const u = x + (i % width) * step,
        v = z + Math.floor(i / width) * step;
      drops.push({
        x: u,
        z: v,
        y: height(u, v),
        phase: rng(),
        interval: 1.75 + rng() * 2.4,
        speed: 2.4 + rng() * 2.7,
        angle: rng() * 6.283,
      });
    }
  }
  const piece = new T.Object3D(),
    tint = new T.Color();
  return (x, z, time, low, reduced) => {
    clock.value = reduced ? 0 : time;
    for (let i = 0; i < flows.length; i++) {
      const bed = lavaBeds[i],
        radius = low ? 128 : 190;
      flows[i].visible =
        x >= bed.x - radius &&
        x <= bed.x + bed.width * step + radius &&
        z >= bed.z - radius &&
        z <= bed.z + bed.depth * step + radius;
    }
    let n = 0;
    if (!reduced)
      for (const drop of drops) {
        if ((drop.x - x) ** 2 + (drop.z - z) ** 2 > (low ? 20 : 50) ** 2) continue;
        const t = (time + drop.phase * drop.interval) % drop.interval;
        const speed = drop.speed * (1 + 0.4 * eruption.value);
        const rise = t * (speed - 4.9 * t);
        if (rise < 0) continue;
        piece.position.set(drop.x + Math.sin(drop.angle) * t, drop.y + rise, drop.z + Math.cos(drop.angle) * t);
        piece.scale.setScalar(Math.min(0.069, rise * 0.21));
        piece.scale.y *= 1 + 0.19 * Math.abs(speed - 9.8 * t);
        piece.rotation.y = drop.angle + t;
        piece.updateMatrix();
        sparks.setMatrixAt(n, piece.matrix);
        sparks.setColorAt(n++, tint.setRGB(1.5, Math.max(0.071, 0.69 - 0.69 * t), 0.017));
        if (n === sparks.instanceMatrix.count) break;
      }
    sparks.visible = n > 0;
    sparks.count = n;
    if (n) sparks.instanceColor.needsUpdate = sparks.instanceMatrix.needsUpdate = true;
  };
}
