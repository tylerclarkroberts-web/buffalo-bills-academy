import * as T from 'three';
import { haunts, stumps, casts } from '../../../server/valley/haunts.js';
import { distance, height, randomStream, rocks, trees, waterLevel } from '../../../server/valley/land.js';
import { Facets, disposeTree } from './facets.js';
import { fern, foliageAtlas, palm, sheet, twig } from './foliageAtlas.js';

const V = T.Vector3;
const { sin, cos, PI, max, min } = Math;
const turn = 2.399963;
const amber = new T.Color().setRGB(4.5, 1.7, 0.15);
const foxfire = new T.Color().setRGB(0.34, 3.3, 1.9);

// A single Lambert material also participates in the scene's camera cutaway.
// Only eye facets and mushroom gills carry overbright vertex colours.
function surface(atlas, sky) {
  const darkness = { value: 0 },
    clock = { value: 0 };
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, map: atlas, alphaTest: 0.34 });
  material.customProgramCacheKey = () => 'valley-haunts';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.darkness = darkness;
    shader.uniforms.weathering = sky?.material.uniforms.cloudMap || { value: atlas };
    shader.uniforms.hauntClock = clock;
    shader.vertexShader =
      'varying vec3 shellPoint; uniform float hauntClock;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       shellPoint = position;
       #ifdef USE_INSTANCING
         // Sweep the long hind paddles and scuttle the smaller beetles.
         float size = length(instanceMatrix[0].xyz);
         if ((size < .5 || instanceMatrix[3].y < 0.) && abs(position.x) > 1.28 && position.z < 1.7) {
           float stroke = sin(hauntClock * (size < .5 ? 15. : 4.) + 1.7 * position.z + instanceMatrix[3].x);
           transformed.z += stroke * smoothstep(1.28, 2.3, abs(position.x)) * .23;
         }
       #endif`
      );
    shader.fragmentShader =
      'varying vec3 shellPoint; uniform sampler2D weathering; uniform float darkness;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
       if (vViewPosition.z < 58.) {
         vec2 surfaceUV = vec2(shellPoint.x + .69*shellPoint.z, shellPoint.y - .42*shellPoint.z);
         vec4 grain = texture2D(weathering, surfaceUV * vec2(.59,.18));
         vec4 stains = texture2D(weathering, surfaceUV * .057);
         diffuseColor.rgb *= .95 + .72*(grain.a - .5) + .65*(grain.g - .5) + .51*(stains.r - .5);
       }
       if (max(vColor.r, vColor.g) > 1.6) {
         totalEmissiveRadiance += vColor.rgb * darkness;
         diffuseColor.rgb *= 0.28;
       }`
      );
  };
  return { material, darkness, clock };
}

// A strip of tapered segments. Cap only the open ends. The centreline is
// also used for canes, silk, tendons and curved insect limbs.
function arc(f, points, radii, colour, sides = 5) {
  let previous;
  const up = new V(0, 1, 0);
  const right = new V(1, 0, 0);
  let across;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const axis = points[min(i + 1, points.length - 1)]
      .clone()
      .sub(points[max(0, i - 1)])
      .normalize();
    const normal = axis
      .clone()
      .cross(across || (Math.abs(axis.y) > 0.95 ? right : up))
      .normalize();
    across = normal.clone().cross(axis);
    const ring = [];
    for (let j = 0; j < sides; j++) {
      const angle = (j * PI * 2) / sides;
      ring.push(
        p
          .clone()
          .addScaledVector(normal, cos(angle) * radii[i])
          .addScaledVector(across, sin(angle) * radii[i])
      );
    }
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      const light = 0.88 + 0.13 * sin(j * turn + i * 0.3);
      if (previous) {
        f.tri(previous[j], ring[j], previous[k], colour, light);
        f.tri(ring[j], ring[k], previous[k], colour, light);
      }
      if (!i || i === points.length - 1) f.tri(p, ring[j], ring[k], colour, 0.65);
    }
    previous = ring;
  }
}

function fronds(s, p, r, leaf, count, colour) {
  for (let i = 0; i < count; i++) {
    const a = i * turn + p.z;
    const span = r * (0.85 + 0.18 * sin(i * 1.7));
    const tip = new V(sin(a), 0, cos(a)).multiplyScalar(span);
    const across = new V(-cos(a), 0.09, sin(a)).multiplyScalar(span * 0.34);
    const centre = (t) =>
      p
        .clone()
        .addScaledVector(tip, t)
        .add(new V(0, span * (1.04 - 1.38 * t) * t, 0));
    const side = (t, sign) => centre(t).addScaledVector(across, sign);
    for (let k = 0; k < 3; k++) {
      const a = k / 3,
        b = (k + 1) / 3;
      s.strip(leaf, side(a, -1), side(a, 1), side(b, -1), side(b, 1), 0, 1, a, b, colour, 0.8 + k * 0.15);
    }
  }
}

// Use the trunks and boulders that already block movement. The waterlogged
// stumps grow on submerged outcrops, leaving the fossil and dive lanes open.
function forest({ f, s, rng, anchors }, flooded) {
  for (const { x, z, r } of anchors) {
    const y = height(x, z);
    const crown = max(0, y) + (flooded ? 9 : 14) + 11 * rng();
    const base = new V(x, y - 0.8, z);
    const fork = new V(x + rng() * 1.8 - 0.9, crown - 6, z + rng() * 1.8 - 0.9);
    const top = new V(x + rng() * 3 - 1.5, crown, z + rng() * 3 - 1.5);
    const bark = flooded ? 0x50493a : 0x594934;
    arc(f, [base, new V(x, y + 2, z), fork, top], [r, r * 0.47, r * 0.3, 0.12], bark, 7);
    if (!flooded) fronds(s, top, 7 + rng() * 4, palm, 14, 0x719341);
    for (let i = 0; i < 4; i++) {
      const a = i * turn + z + rng() * 0.49;
      const elbow = new V(fork.x + sin(a) * 2, fork.y + 1 + i, fork.z + cos(a) * 2);
      const span = 3.4 + 4 * rng();
      const end = new V(x + sin(a) * span, crown + rng() * 4 - 3, z + cos(a) * span);
      const joint = elbow.clone().lerp(end, 0.58);
      joint.y -= rng() * 1.1;
      arc(f, [fork, elbow, joint, end], [0.4, 0.26, 0.19, 0.06], bark);
      if (flooded) {
        const split = end.clone().add(new V(sin(a + 2) * 1.4, 1.65, cos(a + 2) * 1.4));
        arc(f, [joint, split], [0.13, 0.023], bark, 4);
        const drape = joint.clone().add(new V(0.35, -1.7 - rng() * 3, -0.2));
        for (const flip of [-1, 1]) {
          const side = new V(0.7, 0, flip * 0.72);
          s.strip(
            fern,
            joint.clone().sub(side),
            joint.clone().add(side),
            drape.clone().sub(side),
            drape.clone().add(side),
            0,
            1,
            0,
            1,
            0x889a57,
            1
          );
        }
      }
      if (!flooded || rng() < 0.3) fronds(s, end, flooded ? 2.4 : 5, twig, 8, flooded ? 0x697447 : 0x568238);
      const tip = end.clone();
      tip.y = max(4, end.y - 4 - rng() * (flooded ? 6 : 10));
      const mid = end.clone().lerp(tip, 0.54);
      mid.x += 0.55;
      arc(f, [end, mid, tip], [0.11, 0.075, 0.025], 0x506033, 4);
      if (flooded) {
        const knee = new V(x + sin(a) * r, y + 2.1, z + cos(a) * r);
        const foot = new V(x + sin(a) * r * 1.4, y - 1.1, z + cos(a) * r * 1.4);
        arc(f, [new V(x, y + 3, z), knee, foot], [0.46, 0.28, 0.16], 0x494337);
      }
    }
  }
}

// Broad hind paddles, grasping forelegs and an air bubble under the wing cases.
function boatman(f) {
  f.oval(0, 0, 0, 0.79, 0.42, 1.61, 0x182932, 12, 7);
  f.oval(0, -0.23, -0.74, 0.5, 0.28, 0.64, 0x789a96);
  f.oval(0, 0, 1.25, 0.52, 0.36, 0.46, 0x283834);
  for (const sign of [-1, 1]) {
    f.oval(0.35 * sign, 0.19, 1.46, 0.21, 0.16, 0.21, amber);
    f.oval(0.35 * sign, 0.16, -0.21, 0.36, 0.29, 1.22, 0x37534a, 9, 6);
    for (let i = 0; i < 3; i++) {
      const z = i * 0.67 - 0.52;
      const mid = new V(1.36 * sign, 0.16, z + 0.38);
      const tail = new V(sign * (i ? 1.66 : 2.35), -0.21, z + (i === 2 ? 1.12 : -0.87));
      arc(f, [new V(0.48 * sign, 0, z), mid, tail], [0.09, i ? 0.08 : 0.19, 0.035], 0x806438);
      if (i === 2) f.rod(tail.toArray(), [sign, -0.29, z + 1.12], 0.08, 0, 0xbf9553);
    }
  }
}

function blackwater(b) {
  forest(b, true);
  const courses = [
    [584, 248, 3.6, 2.4],
    [599, 263, 3.8, 4.1],
    [594, 244, 2.5, 1.55],
  ];
  b.animate('Diving beetles', boatman, courses.length, (o, i, t, me, sea) => {
    const [x, z, r, depth] = courses[i];
    const a = t * (0.35 + i * 0.053) + i * turn;
    o.position.set(x + r * cos(a), waterLevel(x, z, sea) - depth + 0.39 * sin(2 * a), z + r * sin(a));
    o.rotation.set(-0.17 * cos(2 * a), -a, 0.13 * sin(5 * a), 'YXZ');
    o.scale.setScalar(i === 1 ? 1.2 : 0.89);
  });
}

function spider(f) {
  f.oval(0, 0.15, -0.88, 1.11, 0.94, 1.39, 0x2c1914, 11, 7);
  f.oval(0, 0, 0.54, 0.86, 0.62, 0.99, 0x241919, 10, 6);
  for (const sign of [-1, 1]) {
    f.oval(sign * 0.31, 0.28, 1.37, 0.2, 0.16, 0.16, amber);
    f.oval(sign * 0.59, 0.14, 1.18, 0.1, 0.1, 0.11, amber);
    arc(
      f,
      [new V(sign * 0.37, -0.12, 1.24), new V(sign * 0.44, -0.29, 1.91), new V(sign * 0.19, -0.93, 1.74)],
      [0.22, 0.13, 0.026],
      0x965336
    );
    for (let i = 0; i < 4; i++) {
      const reach = (i - 1.5) * 1.78,
        width = sign * (2.55 + 0.65 * sin(i));
      const elbow = new V(width * 0.71, 0.97, reach * 0.81);
      const knee = new V(width, 0.55, reach * 1.25);
      const tip = new V(width * 0.93, -1.39, reach * 1.43);
      arc(f, [new V(sign * 0.45, 0, reach * 0.22), elbow, knee, tip], [0.2, 0.14, 0.12, 0.019], 0x261913);
      f.oval(...elbow.toArray(), 0.17, 0.18, 0.18, 0xa36534, 6, 3);
    }
  }
}

function understory(b) {
  forest(b, false);
  const { f, rng } = b;
  const silk = 0xd5d2ad;
  const webs = [
    [97, 68, 12.7],
    [84, 57, 13],
    [105, 86, 15],
  ];
  for (const [x, z, y] of webs) {
    // Hang the clutch from a sagging web between surrounding crowns.
    const hub = new V(x, y + 5, z);
    const ray = (a, r) => new V(x + cos(a) * r, hub.y + r * (0.2 + 0.14 * sin(3 * a)), z + sin(a) * r);
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6;
      f.rod(hub.toArray(), ray(a, 10).toArray(), 0.04, 0.018, silk, 3);
      for (let r = 2; r <= 8; r += 2) f.rod(ray(a, r).toArray(), ray(a + PI / 6, r).toArray(), 0.022, 0.022, silk, 3);
      if (i % 3) {
        const p = ray(a, 5 + rng() * 3);
        const base = p.clone();
        base.y -= 3 + rng() * 4;
        f.rod(p.toArray(), base.toArray(), 0.05, 0.25, silk);
        f.oval(...base.toArray(), 0.69, 1.12, 0.64, silk, 7, 5);
        for (let j = 0; j < 7; j++)
          f.oval(
            base.x + 0.52 * cos(j * turn),
            base.y - 0.83 + j * 0.19,
            base.z + 0.48 * sin(j * turn),
            0.21,
            0.25,
            0.21,
            j % 2 ? 0xbbae82 : 0xfaf0c4,
            5,
            3
          );
      }
    }
    f.rod(hub.toArray(), [x, y + 0.4, z], 0.05, 0.025, silk);
  }
  b.animate('Silk sentries', spider, webs.length, (o, i, t, me) => {
    const [x, z, y] = webs[i];
    o.position.set(x, y + 0.48 * sin(0.68 * t + i), z);
    o.rotation.set(0.44, Math.atan2(me.x - x, me.z - z), 0.07 * cos(0.7 * t), 'YXZ');
    o.scale.setScalar(i ? 0.78 : 1);
  });
}

function orchard({ f, rng, animate }) {
  const bone = 0xe6ce98,
    marrow = 0x94643d;
  // Two spines arched over the salt. The long ribs root on existing
  // boulders. Broken tips leave the paths below the sternum passable.
  for (const [x, y, z, size] of [
    [-493, 4.4, -452, 1],
    [-471.2, 8.4, -441, 1.24],
  ]) {
    const p = (u, v, w) => new V(x + u * size, y + v * size, z + w * size);
    const spine = [];
    for (let i = -5; i <= 5; i++) {
      const h = 12 - 0.14 * i * i;
      const w = i * 1.64;
      const root = p(0, h, w);
      spine.push(root);
      f.oval(...root.toArray(), 0.96 * size, 0.82 * size, 0.93 * size, bone);
      f.rod(root.toArray(), p(0, h + 1.8, w - 0.44).toArray(), size * 0.46, size * 0.18, marrow);
      for (const sign of [-1, 1]) {
        const d = sign * (1 - i * i * 0.012);
        const reach = i === 0 ? -2 : 5.3 + 2 * rng();
        arc(
          f,
          [
            root,
            p(2.9 * d, h - 0.62, w),
            p(5.2 * d, h - 2.3, w + 0.39),
            p(6.7 * d, (h + reach) * 0.45, w + 0.45),
            p((i ? 6.2 : 5.9) * d, reach, w),
          ],
          [0.59, 0.46, 0.39, 0.33, i ? 0.13 : 0.45].map((r) => r * size),
          bone,
          7
        );
      }
    }
    arc(
      f,
      spine,
      spine.map(() => 0.67 * size),
      marrow,
      7
    );
    const tail = [spine[0]];
    for (let i = 1; i < 8; i++) {
      const q = p(0.091 * i * i, 8.5 - i * 0.64, -8.2 - 1.4 * i);
      tail.push(q);
      const r = (1 - 0.09 * i) * size;
      f.oval(...q.toArray(), r, r * 0.9, r * 1.2, bone, 7, 4);
    }
    arc(
      f,
      tail,
      tail.map((_, i) => size * (0.54 - i * 0.062)),
      marrow
    );
    for (const side of [-1, 1]) {
      for (const i of [-2, 2]) {
        const leg = p(side * 5.9, 0, 0);
        const knee = p(side * 6.24, 3.46, i * 1.32);
        const socket = p(side * 5.3, 9, i * 1.64);
        arc(f, [leg, knee, socket], [0.4, 0.39, 0.52], bone, 7);
        f.oval(...knee.toArray(), 0.52, 0.62, 0.72, bone);
      }
    }
  }
  // A broad skull, open orbits, chipped teeth and a strip of hide.
  const skull = new V(-494.2, 6.5, -444);
  const snout = new V(-494.2, 4.6, -441);
  const neck = [skull, new V(-494.3, 8.7, -442.4), new V(-493.8, 11, -442.6), new V(-493, 12.9, -443.8)];
  arc(f, neck, [1.59, 0.82, 0.72, 0.69], marrow, 8);
  for (const p of neck) f.oval(...p.toArray(), 1.24, 0.94, 1.11, bone);
  f.oval(...skull.toArray(), 1.96, 1.82, 1.87, bone, 10, 6);
  f.oval(-494.2, 4.4, -441.6, 1.28, 0.65, 1.34, marrow);
  arc(f, [skull, snout], [1.88, 1.19], bone, 9);
  for (const side of [-1, 1]) {
    const x = skull.x + 1.46 * side;
    f.oval(x, 6.69, -443.93, 0.75, 0.93, 0.98, 0x32291f);
    f.oval(x - side * 0.81, 5.25, -440.67, 0.27, 0.36, 0.34, 0x433122);
    arc(
      f,
      [new V(x, 5.4, -443), new V(x + 0.5 * side, 6.6, -445), new V(x + side, 8, -445), new V(x, 7.82, -443)],
      [0.35, 0.39, 0.44, 0.27],
      bone
    );
    for (let i = 0; i < 5; i++)
      f.rod(
        [x - 0.5 * side, 5.1 - 0.18 * i, -442.9 + i * 0.5],
        [x - 0.53 * side, 4.2 - 0.18 * i - rng() * 0.4, -442.8 + i * 0.5],
        0.21,
        0.03,
        bone
      );
  }
  for (let i = 0; i < 7; i++) {
    f.oval(-488 + i * 0.54, 6.5, -452.26, 0.88, 2.65 - 0.6 * rng(), 1.96, i % 3 ? 0x53241b : 0x833a21, 8, 5);
  }
  animate(
    'Carrion beetles',
    (beetle) => {
      boatman(beetle);
      for (const sign of [-1, 1]) beetle.oval(0.38 * sign, 0.32, -0.28, 0.36, 0.27, 1.18, 0x76311c);
    },
    13,
    (o, i, t) => {
      const a = i * turn + 0.31 * t + 0.12 * sin(3 * t + i);
      o.position.set(-486.4 + 1.8 * cos(a), 8.59 + 0.18 * sin(i) + 0.13 * sin(a * 4), -452.26 + 1.43 * sin(a));
      o.rotation.set(0.28, -a, -0.65, 'YXZ');
      o.scale.setScalar(0.18 + 0.05 * sin(i));
    }
  );
}

// A cast is open along the back, with a dark interior, curled claws and
// paired ridges on each joint. One of the empty eye sockets is occupied.
function husk(f, occupied) {
  const shell = 0xc67932,
    lip = 0xedb864;
  const p = (i, a) => {
    const r = 1.55 + 0.67 * sin(i * 0.5);
    return new V(r * sin(a), i * 1.1, r * cos(a) - 0.04 * i * i);
  };
  for (let i = 0; i < 7; i++) {
    const edge = [];
    for (let j = 0; j <= 16; j++) {
      const a = 0.6 + (2 * PI - 1.2) * (j / 16);
      const top = p(i + 1, a),
        base = p(i, a);
      edge.push(top);
      if (j) {
        const end = edge[j - 1];
        const start = p(i, a - (2 * PI - 1.2) / 16);
        const shade = 0.56 + 0.21 * sin(j * 7 + i);
        f.tri(base, start, end, shell, shade);
        f.tri(end, top, base, shell, shade + 0.15);
      }
    }
    arc(
      f,
      edge,
      edge.map(() => 0.12),
      i % 2 ? shell : lip
    );
    for (const sign of [-1, 1]) {
      if (i >= 3 && i < 6) {
        const root = p(i, sign);
        const knee = new V(3.22 * sign, root.y + 1.98, root.z + 0.3);
        const claw = new V(2.54 * sign, root.y + 1, root.z + 2.25);
        arc(f, [root, knee, claw, new V(sign * 1.74, root.y + 0.29, claw.z - 0.69)], [0.31, 0.26, 0.15, 0.022], shell);
      }
    }
  }
  for (const sign of [-1, 1]) {
    const eye = p(6, sign * 0.72);
    f.oval(...eye.toArray(), 0.52, 0.66, 0.56, 0x3c2415);
    if (occupied) f.oval(eye.x, eye.y, eye.z + 0.47, 0.18, 0.34, 0.21, amber);
    arc(
      f,
      [eye, new V(sign, 8.1, -0.2), new V(sign * 2.7, 9.3, 1.47), new V(sign * 3.6, 8.6, 2.95)],
      [0.13, 0.1, 0.07, 0.011],
      lip
    );
  }
}

function molting({ f, animate }) {
  for (const {
    rock: { x, z, r },
  } of casts) {
    f.oval(x, height(x, z), z, r, r, r, 0x473444, 9, 5, 0.42);
  }
  for (const occupied of [false, true]) {
    animate(
      occupied ? 'The tenant' : 'Empty casts',
      (f) => husk(f, occupied),
      occupied ? 1 : casts.length - 1,
      (o, i, t) => {
        const {
          rock: { x, z },
          yaw,
          scale: size,
        } = casts[occupied ? 0 : i + 1];
        const moment = (t % 33) - 16;
        const twitch = occupied ? Math.exp(-1.5 * moment * moment) : 0;
        o.position.set(x, height(x, z) + 1, z);
        o.rotation.set(-0.13 + 0.14 * twitch, yaw + twitch * 0.38, twitch * 0.08 * sin(10 * t), 'YXZ');
        o.scale.setScalar(size);
      }
    );
  }
}

function fungi({ f, anchors, rng }) {
  for (const p of anchors) {
    const h = height(p.x, p.z);
    if (h < -1.2) continue;
    for (let i = 0; i < 7; i++) {
      const r = p.r + 0.45 + rng() * 1.1;
      const a = p.x + i * 0.31;
      const x = p.x + r * sin(a),
        z = p.z + r * cos(a);
      const y = height(x, z),
        w = 0.13 + 0.23 * rng();
      f.rod([x, y - 0.24, z], [x, y + 1.4 * w, z], 0.28 * w, 0.18 * w, 0x96a06c, 4);
      f.oval(x, y + 1.4 * w, z, w, 0.38 * w, w, foxfire, 6, 3);
    }
  }
}

function vapour(b) {
  const mist = b.site.id === 'blackwater';
  const positions = [];
  for (const { x, z } of b.anchors) {
    for (let i = 0; i < 3; i++) positions.push(x + b.rng() * 5, (mist ? 0 : height(x, z)) + b.rng() * 4, z);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  const material = new T.PointsMaterial({
    color: mist ? 0x68847c : 0xf9d3a1,
    transparent: true,
    depthWrite: false,
    size: 11,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       diffuseColor.a *= 1. - smoothstep(.02, .49, length(gl_PointCoord - .5));`
    );
  };
  const veil = new T.Points(geometry, material);
  veil.name = mist ? 'River mist' : 'Steam';
  b.landmark.add(veil);
  b.motions.push((t, me, sea, low, night) => {
    veil.visible = !low;
    veil.position.set(2 * sin(0.37 * t), mist ? waterLevel(me.x, me.z, sea) : 1 + sin(t * 0.58), 0);
    material.opacity = night ? 0.055 : 0.13;
  });
}

const builders = { orchard, blackwater, understory, molting };

function build(site, landmark) {
  const f = new Facets(),
    s = sheet(f),
    motions = [];
  const forest = site.id === 'understory';
  const anchors =
    site.id === 'blackwater'
      ? stumps
      : (forest ? trees : rocks)
          .filter((p) => distance(site, p) < site.radius)
          .sort((a, b) => distance(site, a) - distance(site, b))
          .slice(0, forest ? 16 : 19);
  const pose = new T.Object3D();
  function animate(name, sculpt, count, move) {
    const body = new Facets();
    sculpt(body);
    const actors = new T.InstancedMesh(sheet(body).geometry(), landmark.material, count);
    actors.name = name;
    actors.instanceMatrix.setUsage(T.DynamicDrawUsage);
    actors.frustumCulled = false;
    actors.receiveShadow = true;
    landmark.add(actors);
    motions.push((t, me, sea, low) => {
      actors.count = low && count > 8 ? 7 : count;
      for (let i = 0; i < actors.count; i++) {
        move(pose, i, t, me, sea);
        pose.updateMatrix();
        actors.setMatrixAt(i, pose.matrix);
      }
      actors.instanceMatrix.needsUpdate = true;
    });
  }
  const b = { f, s, rng: randomStream(9477 + site.area), anchors, site, animate, landmark, motions };
  builders[site.id](b);
  const outline = f.points.length / 3;
  fungi(b);
  if (site.id === 'blackwater' || site.id === 'molting') vapour(b);
  landmark.geometry.dispose();
  landmark.geometry = s.geometry();
  return { outline, motions };
}

export function makeHaunts(scene, atlas) {
  const { material, darkness, clock } = surface(atlas || foliageAtlas(), scene.getObjectByName('Valley sky'));
  const group = new T.Group();
  scene.add(group);
  const sites = haunts.map((site) => {
    // Register the shared material for the first-frame camera cutaway.
    // Defer geometry until the miner could see it through the distance fog.
    const landmark = new T.Mesh(new T.BufferGeometry(), material);
    landmark.name = site.name;
    landmark.visible = false;
    landmark.receiveShadow = true;
    group.add(landmark);
    return { site, landmark };
  });
  return {
    update(s, me, time, quality, low, hidden) {
      group.visible = !hidden;
      if (hidden) return;
      clock.value = time;
      darkness.value = s.night ? 1 : 0;
      for (const entry of sites) {
        const { site, landmark } = entry;
        const d = distance(site, me) - site.radius;
        landmark.visible = d < (low ? 170 : 215);
        if (!landmark.visible) continue;
        entry.parts ??= build(site, landmark);
        const { outline, motions } = entry.parts;
        const close = d < (low ? 25 : 55);
        landmark.castShadow = close && (quality === 'high' || quality === 'ultra' || quality === 'cinematic');
        landmark.geometry.setDrawRange(0, close ? Infinity : outline);
        // Keep the casts on the skyline. Smaller animals move only up close.
        for (const child of landmark.children) child.visible = close || site.id === 'molting';
        if (close || site.id === 'molting') for (const motion of motions) motion(time, me, s.sea, low, s.night);
      }
    },
    dispose() {
      if (atlas) material.map = null; // The landscape owns the shared atlas.
      disposeTree(group);
    },
  };
}
