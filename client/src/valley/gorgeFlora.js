import * as T from 'three';
import { height, region, rocks, randomStream } from '../../../server/valley/land.js';
import { Facets } from './facets.js';
import { bark, fern, grass, palm, pine, twig, sheet, foliageAtlas } from './foliageAtlas.js';

const { PI, sin, cos, abs } = Math;
const V = T.Vector3;
const turn = 2.39996;
const radial = (a, r, y) => new V(r * cos(a), y, r * sin(a));

// Sag along the branch, fold around its midrib, and twist the outer leaflets.
// The same profile at either distance keeps the crown centred during fades.
function frond(s, tile, origin, angle, span, rise, bow, width, tint, steps, fold = 0) {
  const across = fold ? 2 : 1;
  const roll = sin(angle * 3.7) * .46;
  function point(t, v) {
    const twist = angle + .12 * t * cos(angle * 7);
    const y = rise * t + bow * t * (1 - t);
    return origin.clone().add(radial(twist, span * t, y))
      .add(radial(twist + PI / 2, width * v, width * (v * roll * (.2 + t) - fold * abs(v))));
  }
  for (let j = 0; j < steps; j++) {
    const a = j / steps, b = (j + 1) / steps;
    for (let k = 0; k < across; k++) {
      const x = k / across, y = (k + 1) / across;
      const l = 2 * x - 1, r = 2 * y - 1;
      s.strip(tile, point(a, l), point(a, r), point(b, l), point(b, r), x, y, a, b, tint,
        (1.04 + .48 * a) * (k ? .94 : 1.12));
    }
  }
}

function trunk(s, top, radius, tint, sides = 8) {
  const ring = (i, t) => radial(i * 2 * PI / sides, radius * (1 - .49 * t) * (1 + .12 * sin(i * 7)),
    t * (top.y + 1.25) - 1.25).add(new V(top.x * t, 0, top.z * t));
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    s.strip(bark, ring(i, 0), ring(j, 0), ring(i, 1), ring(j, 1),
      i / sides, (i + 1) / sides, 0, 1, tint, .94 + .15 * sin(i * 9));
  }
}

export function gorgeConifer(f, far = false) {
  const s = sheet(f);
  trunk(s, new V(0, 12.2, 0), .58, 0x704333, far ? 5 : 9);
  if (!far) {
    for (let i = 0; i < 7; i++) {
      const a = i * turn;
      const knee = radial(a, .79, .61), root = radial(a + .21, 1.46, -.39);
      f.rod([0, 1.82, 0], knee.toArray(), .29, .24, 0x87573a, 4);
      f.rod(knee.toArray(), root.toArray(), .24, .052, 0x623e2d, 4);
    }
  }
  const rng = randomStream(624);
  for (let i = 0; i < 47; i++) {
    const t = i / 46, a = i * turn + .32 * rng();
    const h = 3.87 + 8.22 * t + .22 * rng();
    const span = (4.43 - 3.31 * t * t) * (.74 + .38 * rng());
    const lift = t * 2.1 - .79 + .61 * rng();
    const tint = [0x22564c, 0x23624c, 0x39734c, 0x59854a, 0x89a94d][Math.floor(t * 4.99)];
    const base = new V(0, h, 0);
    // Keep the top spires identical where they meet the sky.
    const flat = far && t < .84;
    frond(s, pine, base, a, span, lift, -2.19 + 1.7 * t, span * .49, tint, flat ? 2 : 3, flat ? 0 : .46);
    if (!far && i % 3 === 0) {
      f.rod([0, h, 0], radial(a, span * .42, h + lift * .42 - .43 + t * .31).toArray(), .121, .042, 0x6e4532, 3);
    }
  }
  return s.geometry();
}

function crown(s, origin, radius, count, tile, steps, fold = 0) {
  for (let j = 0; j < count; j++) {
    const age = j / count, span = radius * (.58 + .61 * age + .1 * cos(j * 5.13));
    const rise = radius * (1.11 - 1.96 * age + .087 * sin(j * 4));
    const tint = [0xccda5c, 0x83bf49, 0x3e9748, 0x23835a, 0x236c53][Math.floor(age * 5)];
    frond(s, tile, origin, turn * j, span, rise, radius * (.61 + age * 1.85),
      radius * (.176 + .057 * sin(j * 3.5)), tint, steps, fold);
  }
}

// Frame the station with the same vegetation as the nearby river.
export function campFern(s, origin, radius, tall = false) {
  if (tall) crown(s, origin, radius, 17, palm, 5, .35);
  else for (let j = 0; j < 10; j++) {
    const age = j / 10;
    frond(s, fern, origin, j * turn + origin.x, radius * (.23 + age), radius * (1.1 - age),
      radius * (1.04 + age), radius * .21, j < 4 ? 0x92bc43 : 0x328448, 3);
  }
}

function reedHeads(f, base, scale) {
  for (let j = 0; j < 5; j++) {
    const tip = base.clone().add(radial(j * turn, .72 * scale, -(.74 + .35 * sin(j * 4.3)) * scale));
    f.rod(base.toArray(), tip.toArray(), .048 * scale, .024 * scale, 0x748746, 3);
    f.oval(tip.x, tip.y, tip.z, .117 * scale, .31 * scale, .117 * scale, j % 2 ? 0xd77724 : 0xf9a831, 4, 3);
  }
}

// Woody runners leave a trunk and hang in a loose curtain. Each branch
// includes its own attachment, so it can grow on a fern or a tall hardwood.
export function vineGeometry(f) {
  const s = sheet(f);
  for (let i = 0; i < 3; i++) {
    const angle = i*turn, h = 6.3 - i*.91;
    const joint = radial(angle, 1.76 + .37*i, h);
    f.rod([0,h-.93,0],joint.toArray(),.118,.048,0x513c21,4);
    for (let j = 0; j < 3; j++) {
      const origin = joint.clone().lerp(new V(0,h-.93,0),j*.13);
      const drop = h * (.49 + .37*sin(2.8+i*5+j*4)**2);
      let prev = origin;
      for (let k = 1; k <= 6; k++) {
        const t = k/6, phase = i*4+j*2+k*.71;
        const next = origin.clone().add(radial(phase,t*(.19+.067*j),-drop*t));
        f.rod(prev.toArray(),next.toArray(),.043-.024*t,.038-.023*t,j ? 0x465123 : 0x637033,3);
        if (j !== 2 && k%2) {
          frond(s,twig,prev,phase,.44+.21*t,-.71, .33, .37, k < 3 ? 0x657d37 : 0x839b52,2);
        }
        prev = next;
      }
    }
    // Lower rosettes live on the bark, well below the main crown.
    const base = radial(angle - .42,.54,1.44+i*1.13);
    for (let k = 0; k < 6; k++) {
      frond(s,fern,base,angle-1.82+k*.52,.94+.4*sin(k*7),.37-.24*k,1.84,.26,
        k < 2 ? 0x90be58 : 0x408144,3);
    }
  }
  return s.geometry();
}

export function fernGeometry(f, type) {
  const s = sheet(f);
  if (type === 'lycopod') {
    trunk(s, new V(0, 11.6, 0), .78, 0x715539);
    for (let j = 0; j < 3; j++) {
      const top = radial(j * turn, j ? 1.87 : 0, 11.6 - j * 1.63);
      if (j) f.rod([0, 3, 0], top.toArray(), .36, .13, 0x785735, 6);
      for (let k = 0; k < 11; k++) {
        frond(s, pine, top, k * turn + j, 2.41 + .46 * sin(k * 3.8), 1.13 - k * .35, 1.95, .69,
          k < 4 ? 0xa9ce62 : 0x429959, 3);
      }
      f.rod(top.toArray(), [top.x, top.y + 1.48, top.z], .27, .06, 0xf2a63e, 6);
    }
    for (let k = 0; k < 7; k++) {
      f.rod([0, 2, 0], radial(k * turn, 1.76, -.6).toArray(), .33, .12, 0x5f4934, 4);
      const y = 2.4 + k * .69, r = .76 - k * .021;
      f.rod([0, y, 0], [0, y + .14, 0], r, r - .09, 0xb58247, 7);
    }
  } else if (type === 'agave') {
    for (let i = 0; i < 10; i++) {
      frond(s, palm, new V(), i * turn, .46 + .077 * i, 1.1 - .114 * i, .87, .19,
        i < 3 ? 0xe99440 : 0x8a5444, 3);
    }
    f.rod([0, .12, 0], [.08, 1.58, 0], .044, .036, 0xdb7f3c, 4);
    f.rod([.08, 1.58, 0], [.11, 1.97, 0], .15, .03, 0xffb83c, 5);
  } else if (type === 'treeFern') {
    const top = new V(.38, 9.73, 0);
    trunk(s, top, .69, 0x64583b);
    crown(s, top, 5.48, 15, fern, 5);
    reedHeads(f, top, 2.64);
  } else if (type === 'cycad') {
    f.rod([0, -.23, 0], [0, .58, 0], .26, .19, 0x765137);
    crown(s, new V(0, .56, 0), 1.36, 10, palm, 4);
  } else if (type === 'fan') {
    // A low spreading palm, with ragged tips and a second flush of young leaves.
    const base = new V(0,.27,0);
    f.rod([0,-.19,0],base.toArray(),.18,.14,0x66482f,5);
    for (let k = 0; k < 12; k++) {
      const a = k*turn, age = k/12;
      const length = .46 + age*1.5 + .18*sin(k*5.8);
      const rise = 1.72 - 1.95*age + .26*cos(k*3.3);
      frond(s,k%3 ? palm : fern,base,a,length,rise,.72 + age*2.25,.29+.14*age,
        [0x9ea94e,0x568336,0x25714b,0x19573a][Math.floor(k/3)],3,.49);
    }
  } else if (type === 'grass') {
    for (let i = 0; i < 3; i++) {
      const a = i * turn;
      const b = radial(a, .13, -.12);
      const t = b.clone().add(radial(a + .4, .184, .5 + .18 * sin(i * 3.8)));
      const w = radial(a + PI / 2, .54, 0);
      s.strip(grass, b.clone().sub(w), b.clone().add(w), t.clone().sub(w), t.clone().add(w),
        0, 1, 0, 1, i ? 0xc4d851 : 0x8bc457, 1.24);
    }
  } else {
    crown(s, new V(), 1.13, 8, fern, 3);
  }
  return s.geometry();
}

// Loose, overlapping sprays around a branching crown leave patches of sky
// between leaves. Retain the hanging resin and the marsh's pale spore cones.
export function hardwoodGeometry(f, type) {
  const s = sheet(f), amber = type === 'amber', rng = randomStream(640);
  if (type === 'distant') {
    trunk(s, new V(0, 9.3, 0), .64, 0x8e7249, 4);
    for (let j = 0; j < 16; j++) {
      const a = j * turn;
      frond(s, twig, radial(a, .94, 7.1 + 2.1 * rng()), a,
        3.1 + rng(), 2.71 - j * .35, 3.83, 2.2, 0xf9e69d, 2);
    }
    return s.geometry();
  }
  const h = amber ? 14 : 8, wood = amber ? 0x783820 : 0x644938;
  trunk(s, new V(.27, h, -.16), .72, wood);
  for (let j = 0; j < 6; j++) {
    const a = j * turn;
    f.rod([0, 1.65, 0], radial(a, 1.57, -.32).toArray(), .31, .079, wood, 4);
    const tip = radial(a, 2.48 - j * .17, h * (.67 + j * .067));
    f.rod([0, tip.y - 2.69, 0], tip.toArray(), .29, .105, wood);
    if (amber) {
      for (let k = 0; k < 13; k++) {
        const tint = [0xbe6421, 0xef9b28, 0xc74413, 0xce8d27, 0xffbe4f][Math.floor(rng() * 5)];
        frond(s, twig, tip, k * turn + j, 1.83 + 1.55 * rng(), 2.55 - k * .31, 1.82, 1.14, tint, 3);
      }
      f.rod(tip.toArray(), [tip.x, tip.y - 4.6 - rng() * 2, tip.z], .084, .028, 0x4f5c29);
      f.oval(.54 * cos(a), 1.6 + j * .71, .54 * sin(a), .31, .76, .25, 0xffb429, 6, 4);
    } else {
      for (let k = 0; k < 10; k++) {
        frond(s, palm, tip, k * turn + j, 1.97 + rng(), 1.68 - k * .39, 2.62, .66,
          k < 4 ? 0x7ebc48 : 0x287c56, 3);
      }
      f.rod([tip.x, tip.y - .56, tip.z], [tip.x, tip.y + 1.75, tip.z], .37, .08, 0xbdcb50);
    }
  }
  return s.geometry();
}

function treeFern(f) {
  const s = sheet(f);
  const top = new V(1.16, 5.04, .33);
  trunk(s, top, .44, 0x805539);
  for (let j = 0; j < 14; j++) {
    const start = top.clone().lerp(new V(), j * .035);
    const end = start.clone().add(radial(j * turn, .49, .31));
    f.rod(start.toArray(), end.toArray(), .19, .095, j % 2 ? 0x9e6e42 : 0x754032, 3);
  }
  crown(s, top, 3.6, 17, fern, 6, .51);
  reedHeads(f, top, 1);
  // Young fiddleheads curl over the mature canopy.
  for (let i = 0; i < 2; i++) {
    const a = i * turn;
    const p = top.clone().add(radial(a, 0.5, 3.04 - i * 0.68));
    f.rod(top.toArray(), p.toArray(), 0.095, 0.067, 0x9bb631, 4);
    let previous = p;
    for (let j = 1; j < 9; j++) {
      const arc = j * 0.79, r = 0.38 - j * 0.037;
      const next = p.clone().add(radial(a, 0.38 - r * cos(arc), r * sin(arc)));
      f.rod(previous.toArray(), next.toArray(), 0.073, 0.069, i ? 0xaad338 : 0xf8cb52, 3);
      previous = next;
    }
  }
  return s.geometry();
}

function sedge(f) {
  const s = sheet(f);
  for (let i = 0; i < 6; i++) {
    const a = i * turn;
    frond(s, grass, new V(0, -.14, 0), a, .19 + i * .097, .9 - i * .071, .83, .64,
      i === 4 ? 0xe3a846 : 0xb3cb59, 3);
  }
  return s.geometry();
}

function reed(f) {
  for (let i = 0; i < 3; i++) {
    const a = i * turn;
    const r = 0.58 - i * 0.13;
    const h = 1.66 - i * 0.34;
    const base = radial(a, r * 0.46, -0.21);
    const tip = radial(a, r, h);
    f.rod(base.toArray(), tip.toArray(), 0.073, 0.046, 0x759331, 4);
    f.rod(tip.toArray(), radial(a, r + 0.04, h + 0.29).toArray(), 0.13, 0.033, i ? 0xd47a31 : 0xffb731, 5);
    for (let j = 1; j < 5; j++) {
      const origin = base.clone().lerp(tip, j * 0.206);
      const end = origin.clone().add(new V(0, 0.14, 0));
      for (let k = 0; k < 6; k++) {
        const edge = origin.clone().add(radial(k * PI / 3 + j, 0.42 - j * 0.043, j * 0.068 - 0.05));
        f.tri(origin, end, edge, j < 3 ? 0x22845c : 0xb7c938);
      }
    }
  }
}

// A broken shelf of ironstone and a pale vein. Sink the base into the
// slope. Roots hang from cracks in the shelf, never across a footpath.
function shelf(f) {
  let previous;
  for (const [y, radius, tint] of [
    [-0.97, 1.08, 0], [0.15, 1.21, 0x643933], [0.34, 1.01, 0xad5439],
    [0.52, 1.09, 0x873c31], [0.61, 1.08, 0xe4a062], [0.89, 0.92, 0xb95836],
    [1.03, 0.58, 0xd78349], [1.16, 0, 0xa45735],
  ]) {
    const ring = [];
    for (let i = 0; i < 9; i++) {
      const a = 2 * PI * i / 9;
      ring.push(radial(a, radius * (0.91 + 0.13 * sin(a * 3 + y)), y + 0.32 * sin(a) * radius));
    }
    if (previous) {
      for (let i = 0; i < 9; i++) {
        const k = (i + 1) % 9;
        f.tri(previous[i], previous[k], ring[i], tint);
        if (radius) f.tri(previous[k], ring[k], ring[i], tint);
      }
    }
    previous = ring;
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 1.49;
    const b = radial(a, 0.89, 0.91 + 0.24 * sin(a));
    const c = radial(a + 0.22, 1.05, 0.63 + 0.31 * sin(a));
    const d = radial(a + 0.11, 1.12, 0.21 + 0.23 * sin(a));
    const tint = i % 2 ? 0x563132 : 0x773e27;
    f.rod([0, 1, 0], b.toArray(), 0.08, 0.065, tint, 3);
    f.rod(b.toArray(), c.toArray(), 0.07, 0.06, tint, 3);
    f.rod(c.toArray(), d.toArray(), 0.063, 0.047, tint, 3);
    f.rod(d.toArray(), radial(a + 0.38, 1.19, -0.38).toArray(), 0.05, 0, tint, 3);
  }
}

function sites() {
  const rng = randomStream(93013);
  const ferns = [], shelves = [], cycads = [], reeds = [], tufts = [];
  // Root everything woody in the existing server-side rock footprints.
  // Choose the downhill shoulder, leaving the opposite face exposed.
  for (const o of rocks) {
    const { x, z, size } = o;
    if (region(x, z) !== 3 || x < 31 || z > -39 || abs(x + z) < 7) continue;
    const y = height(x, z);
    if (y < 0.08 || y > 9.2) continue;
    const angle = Math.atan2(height(x - 1, z) - height(x + 1, z), height(x, z - 1) - height(x, z + 1));
    shelves.push([x, y, z, size, angle, rng() < 0.5 ? 0xffebe2 : 0xffffff]);
    if (y > 5.9 || (y > 2 && rng() < 0.55)) continue;
    const dx = sin(angle) * size * 0.78, dz = cos(angle) * size * 0.78;
    ferns.push([
      x + dx, height(x + dx, z + dz) - 0.07, z + dz, 0.85 + rng() * 0.77,
      angle - PI / 2, rng() < 0.45 ? 0xffdc81 : 0xb8ffda,
    ]);
  }

  // Rosettes catch spray at the foot of each cliff. Keep the gravel
  // crossings open by putting the larger foliage on the high side.
  for (const [x, , z, size] of shelves) {
    for (let j = 0; j < 5; j++) {
      const a = z + j * turn;
      const r = size * 1.3 + 0.54 + rng() * 1.6;
      const px = x + r * sin(a), pz = z + r * cos(a), y = height(px, pz);
      if (y > 0.22 && y < 6.3) {
        cycads.push([px, y - 0.12, pz, 0.58 + rng() * 1.19, a, rng() < 0.5 ? 0xeaff90 : 0x94e5e0]);
      }
    }
  }

  // Short plants can bend aside. Generate little colonies on the damp
  // shelves from the actual bank heights, including sheltered tributaries.
  for (let x = 32; x < 448; x += 4) {
    for (let z = -448; z < -45; z += 4) {
      const cx = x + rng() * 4, cz = z + rng() * 4;
      if (abs(cx + cz) < 5 || cx * cx + cz * cz < 106 ** 2) continue;
      const h = height(cx, cz);
      if (h < -0.07 || h > 3.86 || sin(cx * 0.14) + cos(cz * 0.2) < -1.16) continue;
      if (h > 0.53 && rng() < 0.4) {
        cycads.push([cx, h - 0.11, cz, 0.79 + rng() * 0.86, cx, rng() < 0.29 ? 0xffcb70 : 0xd9fcb7]);
      } else if (h < 0.59 && rng() < 0.57) {
        reeds.push([cx, h, cz, 0.55 + rng() * 0.54, cz, rng() < 0.35 ? 0xffd487 : 0xcdffce]);
      }
      if (h > 1.21 && rng() < 0.68) continue;
      for (let j = 0; j < 3; j++) {
        const a = cx + j * turn;
        const px = cx + cos(a) * (1.06 + rng()), pz = cz + sin(a) * (1.06 + rng());
        const y = height(px, pz);
        if (y > -0.12) tufts.push([px, y - 0.08, pz, 0.56 + rng() * 0.71, a, j ? 0xefffb9 : 0xa4f6b3]);
      }
    }
  }
  // The banks now curve around other habitats, including in the old
  // northeast quadrant. Keep offset stems on the gorge side as well.
  const inGorge = ([x, , z]) => region(x, z) === 3;
  return { ferns: ferns.filter(inGorge), shelves, cycads: cycads.filter(inGorge),
    reeds: reeds.filter(inGorge), tufts: tufts.filter(inGorge) };
}

// Keep the same wind, player brushing, reduced motion and range fades as
// the rest of the forest. Refill only on the landscape's existing cadence.
export function gorgeFlora(scene, makeMaterial, atlas = foliageAtlas()) {
  const { ferns, shelves, cycads, reeds, tufts } = sites();
  const batches = [];
  const pose = new T.Object3D(), tint = new T.Color();
  function batch(name, type, plants, build) {
    const f = new Facets();
    const geometry = build(f) || f.geometry();
    const { material, range } = makeMaterial(type);
    if (geometry.attributes.uv) {
      material.map = atlas;
      material.alphaTest = .36;
    }
    const mesh = new T.InstancedMesh(geometry, material, plants.length);
    mesh.name = 'Gorge ' + name;
    mesh.castShadow = type === 'conifer' || type === 'rock';
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    scene.add(mesh);
    batches.push({ plants, range, mesh });
  }
  batch('tree ferns', 'conifer', ferns, treeFern);
  batch('strata', 'rock', shelves, shelf);
  batch('cycads', 'cycad', cycads, (f) => {
    const s = sheet(f);
    crown(s, new V(), 1.38, 11, palm, 4);
    return s.geometry();
  });
  batch('horsetails', 'horsetail', reeds, reed);
  batch('sedge', 'grass', tufts, sedge);
  return (x, z, scale) => {
    for (const { plants, range, mesh } of batches) {
      const radius = (range * scale + 7) ** 2;
      mesh.count = 0;
      for (const [px, py, pz, size, angle, color] of plants) {
        if ((px - x) ** 2 + (pz - z) ** 2 > radius) continue;
        pose.position.set(px, py, pz);
        pose.scale.setScalar(size);
        pose.rotation.y = angle;
        pose.updateMatrix();
        mesh.setMatrixAt(mesh.count, pose.matrix);
        mesh.setColorAt(mesh.count++, tint.setHex(color));
      }
      mesh.visible = mesh.count > 0;
      if (mesh.visible) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    }
  };
}
