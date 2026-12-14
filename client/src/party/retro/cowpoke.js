// A toy-sized rider. Six jointed meshes, no textures, one unit from soles to hat.
// Local measurements are hundredths. +Z is forward. The caller moves the root.
import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial } from 'three';
import { shade } from '../../avatar/genbust.js';
import { traitsOf } from './traits.js';

const gold = '#ffbe28', cream = '#fff5d6', ink = '#231827', boot = '#813e25';

// Join rings into a faceted solid. Rings are [height, half-width, half-depth, forward offset].
// Build each moving part in one buffer so a new hat detail doesn't cost a draw call.
function part(parent, material, x, y, draw) {
  const xyz = [], rgb = [], paint = new Color();
  function face(color, a, b, c, d) {
    paint.set(color);
    const tri = (u, v, w) => {
      xyz.push(...u, ...v, ...w);
      for (let i = 0; i < 3; i++) rgb.push(paint.r, paint.g, paint.b);
    };
    tri(a, b, c);
    if (d) tri(a, c, d);
  }
  function solid(color, dx, profile, sides = 8, curl = 0) {
    let last;
    for (const [height, rx, rz, z = 0] of profile) {
      const ring = Array.from({ length: sides }, (_, i) => {
        const a = (i + 0.5) * Math.PI * 2 / sides;
        return [dx + rx * Math.sin(a), height + curl * Math.sin(a) ** 4, z + rz * Math.cos(a)];
      });
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        if (last) face(color, last[i], last[j], ring[j], ring[i]);
        else face(color, [dx, height, z], ring[j], ring[i]);
      }
      last = ring;
    }
    const [height, , , z = 0] = profile.at(-1);
    for (let i = 0; i < sides; i++) face(color, [dx, height, z], last[i], last[(i + 1) % sides]);
  }
  draw(solid, face);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(rgb, 3));
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, 0);
  parent.add(mesh);
  return mesh;
}

export function createCowpoke(person) {
  const { skin, hair, style, beard, brows, smirk, hat, shirt } = traitsOf(person);
  const team = person?.color || shirt;
  const root = new Group(), rig = new Group();
  rig.scale.setScalar(0.01);
  root.add(rig);
  const mat = new MeshLambertMaterial({ vertexColors: true });
  const body = part(rig, mat, 0, 24, (solid, face) => {
    solid(team, 0, [[-2, 14, 11], [17, 17, 12], [24, 12, 10]]);
    solid(ink, 0, [[0, 15, 12], [6, 16, 12]]);
    face(gold, [-5, -1, 12], [5, -1, 12], [5, 7, 12], [-5, 7, 12]);
    face(boot, [-2, 1, 12.2], [2, 1, 12.2], [2, 5, 12.2], [-2, 5, 12.2]);
    // Knotted bandanna, point out front, tails flying behind.
    solid(cream, 0, [[19, 16, 13], [25, 14, 13]]);
    face(cream, [-10, 21, 12], [0, 10, 14], [10, 21, 12]);
    face(gold, [-6, 20, 12.5], [0, 14, 14], [6, 20, 12.5]);
    face(cream, [0, 24, -10], [12, 10, -17], [4, 24, -13]);
    face(cream, [-4, 25, -12], [-17, 19, -17], [4, 20, -13]);
  });
  const head = part(body, mat, 0, 24, (solid, face) => {
    const long = style === 'long' || style === 'bun';
    solid(skin, 0, [[0, 11, 11], [7, 20, 18], [24, 21, 18], [33, 17, 15]]);
    if (style !== 'bald') {
      solid(hair, 0, [[long ? 1 : 9, 15, 10, -9], [22, 23, 14, -6], [34, 18, 14]]);
      face(hair, [-17, 33, 17], [-12, 24, 17], [3, 34, 19]);
      if (style === 'quiff') face(hair, [-9, 33, 20], [-3, 24, 19], [11, 32, 18]);
    }
    for (const d of [-1, 1]) {
      solid(skin, d * 19, [[9, 2, 2], [14, 5, 5], [19, 3, 4]], 5);
      if (long) solid(hair, d * 18, [[-6, 1, 2, 8], [5, 5, 8, 7], [29, 5, 6, 7]], 5);
      const x = d * 8;
      solid(ink, x, [[11, 1.8, 1, 17], [13, 3.2, 2, 17], [19, 3.2, 2, 17], [21, 1.8, 1, 17]], 6);
      face('#ffffff', [x - 2, 17, 19], [x + 0.5, 17, 19], [x + 0.5, 20, 19], [x - 2, 20, 19]);
      const tilt = brows ? d * 1.1 : -d * 0.4;
      face(ink, [x - 4, 23 - tilt, 17.5], [x + 4, 23 + tilt, 17.5],
        [x + 4, 25 + tilt, 17.5], [x - 4, 25 - tilt, 17.5]);
      if (beard) solid(hair, d * 10, [[0, 4, 4, 10], [6, 6, 5, 12], [13, 2, 2, 12]], 5);
    }
    if (beard) solid(hair, 0, [[-2, 8, 6, 9], [4, 14, 5, 12]], 7);
    solid(shade(skin, -0.13), 0, [[10, 2.6, 2, 17], [12, 3.5, 4.5, 17], [15, 1, 1, 17]], 5);
    face(ink, [-6, 8 - smirk, 17.3], [0, 5, 17.3], [6, 8 + smirk, 17.3], [0, 8, 17.3]);
    // Curled brim, contrast piping and a brass sheriff's star.
    solid(shade(hat, -0.3), 0, [[29, 32, 25], [31, 35, 28]], 12, 7);
    solid(shade(hat, 0.14), 0, [[31, 35, 28], [33, 34, 27]], 12, 7);
    solid(shade(hat, 0.08), 0, [[31, 22, 20], [49, 19, 17], [52, 16, 15]], 10);
    solid(team, 0, [[33, 23, 21], [40, 22, 20]], 10);
    const star = Array.from({ length: 10 }, (_, i) => {
      const a = i * Math.PI / 5, r = i % 2 ? 3.6 : 7.2;
      return [Math.sin(a) * r, 38 + Math.cos(a) * r, 20.3];
    });
    star.forEach((v, i) => face(gold, [0, 38, 23], star[(i + 1) % star.length], v));
  });
  head.name = 'head';
  const limbs = [-1, 1].map((d) => {
    const leg = part(rig, mat, d * 8, 24, (solid) => {
      solid('#35417c', 0, [[-14, 7, 7], [2, 8, 8]], 6);
      solid(boot, 0, [[-23, 9, 12, 3], [-18, 9, 12, 3], [-16, 8, 8], [-10, 9, 9]], 6);
      solid(ink, 0, [[-24, 9, 12, 3], [-22, 9.5, 12.5, 3]], 6);
      solid(gold, 0, [[-13, 9, 9], [-11, 9, 9]], 6);
    });
    const arm = part(body, mat, d * 15, 16, (solid) => {
      solid(team, 0, [[-14, 6, 7], [1, 7, 7], [5, 4, 4]], 6);
      solid(cream, 0, [[-16, 7, 7], [-12, 7, 7]], 6);
      solid('#ffb45a', 0, [[-26, 4, 5, 2], [-22, 8, 8, 1], [-16, 7, 7]], 6);
    });
    return { d, leg, arm };
  });
  root.userData.pose = (t, mode, lookUp = 0) => {
    const win = mode === 'win', hop = mode === 'hop', walk = mode === 'walk';
    const stride = walk ? Math.sin(t * 12) : 0, sway = Math.sin(t * (win ? 8 : 3));
    body.position.y = 24 + Math.abs(stride) * 2 + sway * (win ? 2 : 0.45);
    body.rotation.y = stride * 0.2;
    head.rotation.set(-lookUp - (win ? 0.15 : 0), -stride * 0.13, sway * 0.04);
    for (const { d, leg, arm } of limbs) {
      leg.rotation.x = d * (hop ? 0.7 : stride * 0.78);
      arm.rotation.x = -d * stride * 0.75 - 0.14;
      arm.rotation.z = d * (win ? 2.22 + sway * 0.22 : hop ? 1.4 : 0.32 + sway * 0.05);
      if (mode === 'reach' && d > 0) arm.rotation.set(0, 0, 1.57);
    }
  };
  root.userData.pose(0, 'idle');
  return root;
}
