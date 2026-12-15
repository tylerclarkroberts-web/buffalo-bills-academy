// Dead Bug Gulch. X/Z use the server's exact x/y trail coordinates, Y is height.
// Batch the scenery into vertex-coloured triangles. The same tiny grain tile wraps
// across the sand, rocks and planks, with shadows painted into the ground.
import * as T from 'three';
import { BOARD, RAILS, RIVER_RIDE, riverY } from '../../../../server/party/board.js';

const TAU = Math.PI * 2;
const ink = 0x292043, gold = 0xffcd23, white = 0xfff9d7, wood = 0x90482c;
const spaces = BOARD.spaces;
const sun = new T.Vector3(-0.55, 0.9, 0.35).normalize();
const random = () => {
  let seed = 1785;
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
};

function paint() {
  const positions = [], colors = [], uv = [];
  const a = new T.Vector3(), b = new T.Vector3(), origin = new T.Vector3(), c = new T.Color();
  function triangle(p, q, r, tint, shade = true) {
    origin.fromArray(p);
    const n = a.fromArray(q).sub(origin).cross(b.fromArray(r).sub(origin)).normalize();
    c.set(tint);
    if (shade) c.multiplyScalar(0.55 + 0.56 * Math.max(0, n.dot(sun)));
    const side = Math.abs(n.x) > 0.7, top = Math.abs(n.y) > 0.7;
    for (const [x, y, z] of [p, q, r]) {
      positions.push(x, y, z);
      colors.push(c.r, c.g, c.b);
      uv.push((side ? z : x) / 64, (top ? z : y) / 64);
    }
  }
  function quad(p, q, r, s, color, lit) {
    triangle(p, q, r, color, lit);
    triangle(p, r, s, color, lit);
  }
  // A polygon with an optional bevel, taper or alternating star radius.
  function drum(x, y, z, rx, rz, h, color, sides = 10, taper = 1, angle = 0, inset = 1) {
    function vertex(i, upper) {
      const t = i * TAU / sides + angle, k = (upper ? taper : 1) * (i % 2 ? inset : 1);
      return [x + Math.sin(t) * rx * k, y + (upper ? h : 0), z - Math.cos(t) * rz * k];
    }
    for (let i = 0; i < sides; i++) {
      const p = vertex(i, true), q = vertex(i + 1, true);
      if (h) quad(vertex(i, false), p, q, vertex(i + 1, false), color);
      if (taper) triangle([x, y + h, z], q, p, color);
    }
  }
  // Rotate a box in the ground plane, then pitch it along its length (roof, ramp, etc.).
  function box(x, y, z, w, h, d, color, yaw = 0, pitch = 0) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const points = [];
    for (let i = 0; i < 8; i++) {
      const u = (i & 1 ? 1 : -1) * w / 2, v = (i & 2 ? 1 : -1) * h / 2, l = (i & 4 ? 1 : -1) * d / 2;
      const f = l * cp - v * sp;
      points.push([x + u * cs + f * sn, y + v * cp + l * sp, z - u * sn + f * cs]);
    }
    for (const face of [[2, 6, 7, 3], [4, 5, 7, 6], [1, 0, 2, 3], [5, 1, 3, 7], [0, 4, 6, 2], [0, 1, 5, 4]]) {
      quad(...face.map(i => points[i]), color);
    }
  }
  function finish(map) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    if (map) geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, map: map || null, side: T.DoubleSide }));
    return mesh;
  }
  return { box, drum, quad, triangle, finish };
}

function grainTile(rand) {
  const data = new Uint8Array(32 * 32 * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = data[i + 1] = data[i + 2] = 206 + rand() * 49;
    data[i + 3] = 255;
  }
  const texture = new T.DataTexture(data, 32, 32);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function valley(p, rand) {
  const { drum, box, triangle, quad } = p;
  const ground = (x, z) => {
    const bank = Math.abs(z - riverY(x));
    if (bank < 110 || (x > 520 && z > 878 && z < 1160)) return 0x9ace50;
    if (z < 440) return 0xe59b54;
    return z < 770 ? 0xf3ad61 : 0xf4c87a;
  };
  const color = new T.Color();
  const point = (x, z) => [x + rand() * 26, -rand() * 1.2, z + rand() * 26];
  let last;
  // Extend the valley past the playable rim on ultrawide and short landscape screens.
  quad([-8000, -3, -2500], [-8000, -3, 3500], [9000, -3, 3500], [9000, -3, -2500], 0xedaf61);
  for (let z = -350; z <= 2120; z += 68) {
    const row = [];
    for (let x = -890; x < 1800; x += 68) {
      const i = row.push(point(x, z)) - 1;
      if (last && i) {
        const sand = () => color.set(ground(x, z)).multiplyScalar(0.93 + rand() * 0.1);
        triangle(last[i - 1], row[i - 1], row[i], sand());
        triangle(last[i - 1], row[i], last[i], sand());
      }
    }
    last = row;
  }

  // The broad, shallow river includes the entire raft run and both fords.
  for (const [width, y, tint] of [[73, 0.05, 0xf5d58c], [60, 0.17, 0x86f5de], [52, 0.28, 0x27c5e1], [39, 0.37, 0x1a97d1]]) {
    const at = (x, dz) => [x, y, riverY(x) + dz];
    quad(at(-8000, -width), at(-8000, width), at(9000, width), at(9000, -width), tint);
  }
  for (let i = 0; i < 110; i++) {
    const x = rand() * 1250 - 175;
    box(x, 0.55, riverY(x) + (rand() - 0.5) * 98, 4 + rand() * 24, 0.1, 1.8, 0xacf9fa, 0.21);
  }

  function mesa(x, z, w, h) {
    let y = -2, r = w;
    for (const [k, ratio, col] of [[0.29, 0.76, 0xc3563d], [0.33, 0.82, 0xe67347], [0.09, 0.96, 0xffaa59], [0.22, 0.96, 0xd65d44], [0.07, 1.05, 0xffb25f]]) {
      drum(x, y, z, r, r * 0.76, h * k, col, 8, ratio);
      y += h * k; r *= ratio;
    }
  }
  for (let z = 80; z < 1840; z += 134) {
    for (const side of [-1, 1]) mesa(450 + side * (680 + rand() * 160), z, 100 + rand() * 110, 100 + rand() * 205);
  }
  for (let x = -340; x < 1400; x += 142) mesa(x, -90 + rand() * 80, 110 + rand() * 130, 126 + rand() * 145);
  for (const m of [[194, 190, 95, 127], [380, 96, 110, 83], [582, 90, 156, 110], [733, 180, 130, 135],
    [20, 325, 93, 110], [376, 473, 50, 66], [325, 588, 34, 54], [-38, 643, 57, 82], [944, 388, 80, 104],
    [1048, 1180, 108, 160], [-90, 1190, 117, 144], [642, 1510, 64, 38], [24, 1410, 131, 106]]) mesa(...m);

  function cactus(x, z, k) {
    drum(x + 5, 0.24, z, 13 * k, 7 * k, 0, 0xb27e42);
    drum(x, -2, z, 5 * k, 5 * k, 38 * k, 0x1e965d, 7, 0.84);
    for (const s of [-1, 1]) {
      const y = (15 + s * 4) * k;
      box(x + s * 6 * k, y, z, 11 * k, 6 * k, 6 * k, 0x39af57);
      drum(x + s * 10 * k, y - 2 * k, z, 3.6 * k, 3.6 * k, (14 + rand() * 7) * k, 0x46bd55, 6, 0.88);
    }
    drum(x, 36 * k, z, 3.5 * k, 3.5 * k, 4 * k, 0xff3e5f, 5, 0.74);
  }
  const near = (x, z, pad) => spaces.some(s => Math.hypot(x - s.x, z - s.y) < pad)
    || RAILS.some(([u, v]) => Math.hypot(x - u, z - v) < pad);
  for (let i = 0; i < 1550; i++) {
    const x = rand() * 1400 - 250, z = rand() * 1470 + 60, bank = Math.abs(z - riverY(x));
    if (bank < 62 || near(x, z, 30)) continue;
    const street = x > 140 && x < 580 && z > 1110 && z < 1380;
    const yard = x > 610 && x < 890 && z > 850 && z < 1100;
    const bridge = x > 380 && x < 525 && z > 774 && z < 1010;
    if (i < 220 && !near(x, z, 64) && !street && !yard && !bridge) {
      if (ground(x, z) === 0x9ace50) {
        drum(x, 0.3, z, 19, 10, 0, 0x739339);
        drum(x, -2, z, 4, 4, 29, wood, 6, 0.74);
        drum(x, 19, z, 23, 23, 18, 0x40953b, 7, 0.75);
        drum(x, 37, z, 17, 17, 13, 0x7cca45, 7, 0.5);
      } else cactus(x, z, 0.55 + rand());
    } else if (i % 4 === 0) {
      for (let j = -1; j <= 1; j++) triangle([x - 2, 0, z], [x + 2, 0, z], [x + j * 7, 4 + rand() * 8, z], j ? 0x779b39 : 0xb1c049, false);
    } else if (i % 5 === 0) {
      drum(x, -1, z, 6, 5, rand() * 6 + 3, 0xb47a57, 5, 0.65);
    } else drum(x, 0.09, z, 1 + rand() * 6, 2, 0, bank < 100 ? 0x82b84b : 0xdf9d56, 5);
  }
}

// Wooden storefronts around the start, a cattle yard and a very dubious mine.
function landmarks(p, sign) {
  const { box, drum, triangle } = p;
  function building(x, z, w, h, wall, roof, name) {
    const back = z - 26;
    drum(x + 12, 0.23, back, w * 0.79, 56, 0, 0xb8814b);
    box(x, h / 2 - 1, back, w, h + 2, 52, wall);
    for (let i = 4; i < h; i += 8) box(x, i, z, w, 1.1, 1, wood);
    // Ridge with a gable at either end.
    for (const s of [-1, 1]) {
      box(x, h + 7, back + s * 14, w + 10, 5, 34, roof, 0, -s * 0.48);
      triangle([x + s * w / 2, h, z], [x + s * w / 2, h, z - 52], [x + s * w / 2, h + 15, back], wall);
      box(x + s * (w / 2 - 2), h / 2, z, 5, h, 6, white);
      box(x + s * w * 0.29, 24, z, 19, 22, 4, wood);
      box(x + s * w * 0.29, 24, z + 2, 15, 17, 2, 0x425189);
      box(x + s * w * 0.29, 24, z + 4, 2, 19, 1, white);
      box(x + s * w * 0.29, 24, z + 4, 16, 2, 1, white);
      box(x + s * 0.42 * w, 17, z + 16, 4, 34, 4, wood);
    }
    box(x, 17, z + 1, 28, 34, 6, 0x612e29);
    box(x, 16, z + 4, 21, 32, 2, 0x381e2c);
    box(x, 38, z + 9, w + 5, 5, 23, roof, 0, -0.25);
    box(x, 1.2, z + 12, w, 3, 24, 0xb9773d);
    box(x, h + 5, z + 6, w * 0.9, 26, 6, wood);
    sign(name, x, h + 5, z + 9.5, w * 0.84, 21);
  }
  building(453, 1223, 103, 59, 0xf6bd52, 0xe83f36, 'ACADEMY');
  building(217, 1120, 121, 64, 0xef8754, 0x418591, 'SALOON');
  building(830, 1057, 100, 53, 0x5fbfba, 0xe9533a, 'STORE');
  building(744, 967, 130, 66, 0xe54132, 0x3c5472, 'BUG BARN');
  building(292, 245, 105, 51, 0xeb7b49, 0x245f69, 'STORE');
  // Silo, fence posts, rails, and two extremely square livestock.
  drum(836, -2, 928, 24, 24, 79, 0xffde9a, 10);
  drum(836, 77, 928, 26, 26, 24, 0xda3538, 10, 0.16);
  for (const [x, z, count] of [[680, 888, 7], [668, 1013, 6], [170, 1180, 4], [500, 1404, 4], [77, 1024, 4], [605, 1142, 4]]) {
    for (let i = 0; i <= count; i++) box(x + i * 27, 9, z, 5, 21, 5, wood);
    for (const y of [6, 15]) box(x + count * 13.5, y, z + 2, count * 27 + 5, 3, 3, 0xe99450);
  }
  for (const [x, z] of [[640, 936], [845, 987]]) {
    drum(x, 0.25, z, 24, 13, 0, 0x7da63a);
    box(x, 16, z, 32, 17, 17, white);
    box(x - 4, 17, z, 11, 17, 18, ink);
    box(x + 15, 22, z, 13, 16, 16, ink);
    box(x + 21, 18, z, 8, 7, 14, 0xfe9988);
    for (const s of [-1, 1]) {
      box(x + 16, 24, z + 8 * s, 3, 4, 2, white);
      box(x + 14, 30, z + 8 * s, 4, 5, 3, white);
      for (const t of [-1, 1]) box(x + 10 * s, 6, z + 5 * t, 5, 13, 5, 0x443040);
    }
  }
  drum(810, -2, 318, 100, 68, 78, 0x945355, 8, 0.69);
  drum(810, 76, 318, 76, 52, 26, 0xbd6451, 8, 0.9);
  box(811, 26, 384, 57, 55, 7, 0x211830);
  for (const s of [-1, 1]) {
    box(811 + 30 * s, 26, 388, 10, 58, 10, wood);
    for (let i = 0; i < 3; i++) {
      const x = 811 + (49 + 11 * i) * s;
      drum(x, -2, 389, 9, 9, 16, 0x9941dc, 5);
      drum(x, 14, 389, 9, 9, i === 1 ? 26 : 13, 0xe584ff, 5, 0);
    }
  }
  box(811, 57, 388, 80, 20, 9, wood);
  sign('ACID MINE', 811, 57, 393, 72, 17);
  for (const [x, z, name] of [[473, 189, 'SQUATCH MESA'], [187, 539, 'CANYON'], [307, 819, 'MUDDY RIVER']]) {
    for (const s of [-1, 1]) box(x + 20 * s, 12, z, 4, 26, 4, wood);
    box(x, 28, z, 76, 17, 5, wood);
    sign(name, x, 28, z + 3, 73, 15);
  }
}

function trails(p, gate, sign) {
  const { box, drum, triangle } = p;
  const segment = (a, b) => {
    const dx = b.x - a.x, dz = b.y - a.y;
    return { x: (a.x + b.x) / 2, z: (a.y + b.y) / 2, yaw: Math.atan2(dx, dz), d: Math.hypot(dx, dz) };
  };
  for (const s of spaces) for (const to of s.next) {
    const t = spaces[to], { x, z, yaw, d } = segment(s, t);
    const plank = Math.abs(z - riverY(x)) < 93;
    box(x, 1.4, z, 30, 2, d, plank ? 0x723835 : 0xbf7340, yaw);
    box(x, 2.5, z, 24, 0.55, d, plank ? 0xd99247 : 0xffe5a2, yaw);
    if (plank) {
      for (let k = -d / 2; k < d / 2; k += 9) box(x + Math.sin(yaw) * k, 3, z + Math.cos(yaw) * k, 31, 1, 7, 0xffb762, yaw);
      for (const side of [-19, 19]) drum(x + Math.cos(yaw) * side, -1, z - Math.sin(yaw) * side, 3, 3, 11, wood, 6);
    }
    // A chevron on each edge, including the detour along the flooded bridge.
    const pt = (u, v) => [x + Math.cos(yaw) * u + Math.sin(yaw) * v, 3.8, z - Math.sin(yaw) * u + Math.cos(yaw) * v];
    for (const sgn of [-1, 1]) p.quad(pt(0, 6), pt(sgn * 7, 0), pt(sgn * 7, -5), pt(0, 1), 0x88442c, false);
    if (t.id === BOARD.bridge) {
      gate.box(x, 14, z, 60, 12, 4, white, yaw);
      for (const i of [-24, -8, 8, 24]) gate.box(x + Math.cos(yaw) * i, 14, z - Math.sin(yaw) * i, 8, 12.5, 5, 0xee3131, yaw);
      sign('FLOODED', x, 30, z, 65, 16, true);
    }
  }
  for (let i = 1; i < RAILS.length; i++) {
    const [ax, az] = RAILS[i - 1], [bx, bz] = RAILS[i];
    const { x, z, yaw, d } = segment({ x: ax, y: az }, { x: bx, y: bz });
    for (let k = -d / 2; k < d / 2; k += 10) box(x + k * Math.sin(yaw), 1, z + k * Math.cos(yaw), 18, 2, 4, wood, yaw);
    for (const u of [-5, 5]) box(x + Math.cos(yaw) * u, 2, z - Math.sin(yaw) * u, 2, 2, d + 6, ink, yaw);
  }
  for (let i = 1; i < RIVER_RIDE.length; i++) {
    const [ax, az] = RIVER_RIDE[i - 1], [bx, bz] = RIVER_RIDE[i];
    for (let j = 0; j < 6; j++) drum(ax + (bx - ax) * j / 6, 0.75, az + (bz - az) * j / 6, 2, 2, 0, white, 5);
  }

  for (const { kind, x, y: z } of spaces) {
    const tile = (r, color, sides = 12, h = 3, y = 4, inset = 1) => drum(x, y, z, r, r, h, color, sides, 1, 0, inset);
    const mark = (width, depth, color, dz = 0) => box(x, 8.35, z + dz, width, 0.6, depth, color);
    tile(24, ink, 12, 3.7, 0.6);
    if (kind === 'blue') {
      tile(22, gold);
      tile(18, 0xe3940b, 12, 0.3, 7);
      tile(16, 0xffdf3c, 12, 0.4, 7.3);
      mark(20, 5, ink); mark(5, 20, ink);
    } else if (kind === 'red') {
      tile(23, 0x28f5ff, 6); tile(19, ink, 6, 0.7, 7);
      mark(21, 6, white);
    } else if (kind === 'event') {
      tile(22, 0xff811d); tile(20, 0xffaf31, 4, 0.7, 7);
      mark(6, 16, ink, -5); mark(6, 6, ink, 9);
    } else if (kind === 'lucky') {
      tile(22, 0xeb2346); tile(19, white, 10, 0.8, 7, 0.44);
    } else if (kind === 'hazard') {
      tile(22, 0xffcb00);
      triangle([x - 16, 7.5, z + 11], [x, 7.5, z - 18], [x + 16, 7.5, z + 11], ink, false);
      mark(4, 9, gold, -3); mark(4, 3, gold, 6);
    } else if (kind === 'shop') {
      tile(22, 0x9641df);
      mark(19, 15, white, 4);
      for (const dx of [-4, 4]) box(x + dx, 8.35, z - 6, 3, 0.5, 9, white);
      mark(11, 3, white, -10);
    } else if (kind === 'start') {
      tile(23, 0x39ce80);
      triangle([x - 7, 8, z - 13], [x - 7, 8, z + 13], [x + 12, 8, z], white, false);
    } else {
      tile(22, white);
      mark(26, 9, wood, 5);
      if (kind === 'cart') {
        for (const dx of [-7, 7]) drum(x + dx, 8.6, z + 11, 4, 4, 0, ink, 8);
        mark(27, 5, ink, -3);
      } else triangle([x - 6, 8, z - 16], [x - 6, 8, z], [x + 12, 8, z], 0xff3a38, false);
    }
  }
}

export function buildGulch(scene) {
  const rand = random();
  const land = paint(), board = paint(), shut = paint(), gate = new T.Group();
  function sign(name, x, y, z, w, h, closed = false) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 32;
    const ctx = c.getContext('2d');
    ctx.fillStyle = closed ? '#d22837' : '#4e2830'; ctx.fillRect(0, 0, 128, 32);
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff1a8'; ctx.font = '900 24px Arial, sans-serif';
    ctx.fillText(name, 64, 25, 121);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }));
    mesh.position.set(x, y, z);
    (closed ? gate : scene).add(mesh);
  }
  valley(land, rand);
  landmarks(land, sign);
  trails(board, shut, sign);
  gate.add(shut.finish());
  scene.add(land.finish(grainTile(rand)), board.finish(), gate);
  return gate;
}

export function buckleMesh() {
  const p = paint();
  p.box(0, 0, 0, 49, 34, 9, 0xb87516);
  p.box(0, 0, 0, 44, 29, 11, 0xffda25);
  p.box(0, 0, 0, 37, 22, 12, 0xff9e19);
  for (const side of [1, -1]) {
    for (let i = 0; i < 10; i++) {
      const pt = (j) => [Math.sin(j * TAU / 10) * (j % 2 ? 6 : 14), Math.cos(j * TAU / 10) * (j % 2 ? 6 : 14), side * 6.2];
      p.triangle([0, 0, side * 6.2], pt(i), pt(i + 1), 0xc62030, false);
    }
  }
  return p.finish();
}

export function rideMesh(rails) {
  const p = paint();
  if (rails) {
    p.box(0, 5, 0, 37, 12, 28, 0x395373);
    p.box(0, 12, 0, 41, 4, 32, 0x98bfd2);
    for (const s of [-1, 1]) for (const t of [-1, 1]) p.box(s * 11, 0, t * 14, 9, 9, 5, ink);
  } else {
    for (let i = -2; i <= 2; i++) p.box(i * 9, 0, 0, 8, 5, 35, wood);
    for (const s of [-1, 1]) p.box(0, 3, s * 10, 45, 2, 3, gold);
  }
  return p.finish();
}
