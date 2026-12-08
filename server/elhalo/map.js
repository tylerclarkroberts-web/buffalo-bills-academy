// EL HALO horde map, shared by the server (collision, enemy routes, hit checks) and the client (world.js draws it).
// Pure data and maths: no three.js, no DOM. An original layout of the long-box-canyon kind: solid cliff walls on both
// sides (the visible rock face is the same plane the server collides with), a shallow creek winding down the middle, rolling hills, an adobe fort at each end, and three buildings you
// can run through (a mission, La Michoacana ice-cream parlour and a mansion). Every door and window is open: no boards.
// Units are metres; x runs across the canyon, z runs along it (north is -z).

export const BOUNDS = { x0: -24, x1: 24, z0: -64, z1: 64 };
export const STEP = 0.45;      // what you can walk up without jumping
// The visible rock face sits on this rectangle (world.js draws it there). Bodies are kept a
// radius inside the face so nobody melts into the mesh. Thick slabs just outside the face stop
// rays, leaps, launches, the jeep, and anything else that would otherwise pass through the rock.
export const CANYON_THICK = 8;
export const CANYON_Y0 = -20;
export const CANYON_Y1 = 40;
export const CANYON_WALLS = [
  { x0: BOUNDS.x0 - CANYON_THICK, x1: BOUNDS.x0, y0: CANYON_Y0, y1: CANYON_Y1, z0: BOUNDS.z0 - CANYON_THICK, z1: BOUNDS.z1 + CANYON_THICK, k: 'canyon' },
  { x0: BOUNDS.x1, x1: BOUNDS.x1 + CANYON_THICK, y0: CANYON_Y0, y1: CANYON_Y1, z0: BOUNDS.z0 - CANYON_THICK, z1: BOUNDS.z1 + CANYON_THICK, k: 'canyon' },
  { x0: BOUNDS.x0, x1: BOUNDS.x1, y0: CANYON_Y0, y1: CANYON_Y1, z0: BOUNDS.z0 - CANYON_THICK, z1: BOUNDS.z0, k: 'canyon' },
  { x0: BOUNDS.x0, x1: BOUNDS.x1, y0: CANYON_Y0, y1: CANYON_Y1, z0: BOUNDS.z1, z1: BOUNDS.z1 + CANYON_THICK, k: 'canyon' },
];
export function inCanyon(x, z, r = 0) {
  return x >= BOUNDS.x0 + r && x <= BOUNDS.x1 - r && z >= BOUNDS.z0 + r && z <= BOUNDS.z1 - r;
}
export function clampInCanyon(o, r = 0) {
  o.x = Math.max(BOUNDS.x0 + r, Math.min(BOUNDS.x1 - r, o.x));
  o.z = Math.max(BOUNDS.z0 + r, Math.min(BOUNDS.z1 - r, o.z));
  return o;
}
// Push a circle of radius r out of the rock face. Used by collide, leap landings, launches, the jeep.
export function canyonCollide(o, r = 0) {
  for (const c of CANYON_WALLS) {
    const q = pushOut(o.x, o.z, r, c);
    if (q) { o.x = q.x; o.z = q.z; }
  }
  return clampInCanyon(o, r);
}

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const creekX = (z) => 2.6 * Math.sin(z * 0.055 + 0.6) + 1.2 * Math.sin(z * 0.13);

function hills(x, z) {
  const base = 0.9 * Math.sin(x * 0.17 + 0.8) * Math.cos(z * 0.06) + 0.7 * Math.sin(z * 0.09 + x * 0.04 + 1.3) + 0.35 * Math.cos(x * 0.31 - z * 0.13);
  const ex = Math.max(0, Math.abs(x) - 15), ez = Math.max(0, Math.abs(z) - 57);
  return 0.9 + base + ex * ex * 0.045 + ez * ez * 0.06;
}
function creekCut(x, z, h) {
  const d = Math.abs(x - creekX(z));
  if (d < 1.8) return h - 1.1;
  if (d < 4.5) return h - 1.1 * (1 - smooth((d - 1.8) / 2.7));
  return h;
}

// ---- buildings. Openings: side n|s|e|w, u = metres from the low corner along that side, w = width.
export const BUILDINGS = [
  { id: 'mision', name: 'LA MISIÓN', en: 'THE MISSION', x0: -20, x1: -10, z0: -31, z1: -17, h: 4.6, wall: 0.45, open: true,
    openings: [{ side: 'e', u: 7, w: 1.8, door: true }, { side: 'e', u: 11.5, w: 1.3 }, { side: 'n', u: 5, w: 1.3 }, { side: 'w', u: 4, w: 1.3 }, { side: 'w', u: 10, w: 1.3 }, { side: 's', u: 5, w: 1.3 }],
    buy: { kind: 'ammo', x: -19.2, z: -24, label: 'PARQUE', en: 'PARK', cost: 500 } },
  // La Michoacana: a pink-and-white paletería. The storefront (two wide windows either side of the door) faces the creek.
  { id: 'michoacana', name: 'LA MICHOACANA', en: 'THE MICHOACANA', x0: 9, x1: 22, z0: -2, z1: 8, h: 4.2, wall: 0.45, open: true,
    openings: [{ side: 'w', u: 2.3, w: 2.6 }, { side: 'w', u: 5, w: 1.8, door: true }, { side: 'w', u: 7.7, w: 2.6 }, { side: 'n', u: 6.5, w: 1.3 }, { side: 's', u: 10.5, w: 1.3 }],
    buy: { kind: 'ammo', x: 12, z: -1.2, label: 'PARQUE', en: 'PARK', cost: 500 } },
  { id: 'mansion', name: 'LA MANSIÓN', en: 'THE MANSION', x0: -21, x1: -8, z0: 22, z1: 34, h: 5.2, wall: 0.45, open: true,
    openings: [{ side: 'e', u: 6, w: 2, door: true }, { side: 'e', u: 2.4, w: 1.3 }, { side: 'e', u: 9.6, w: 1.3 }, { side: 'n', u: 6.5, w: 1.3 }, { side: 's', u: 6.5, w: 1.3 }, { side: 'w', u: 6, w: 1.3 }],
    buy: { kind: 'grenade', x: -17.5, z: 33.2, label: 'PIÑATAS', en: 'PIÑATAS', cost: 750 } },
];
// La Michoacana's freezer cases: a long one on the back wall, a glass-front one along the south wall (solid, waist high)
export const CASES = [{ x0: 20.45, x1: 21.5, z0: 0.2, z1: 5.8, h: 1.05, glass: 'top' }, { x0: 11.5, x1: 16.5, z0: 6.65, z1: 7.5, h: 1.15, glass: 'front' }];
// the elote man and his cart, out front of La Michoacana on the creek side. Harmless scenery: no collider, nobody aims at him.
export const ELOTE = { x: 7.5, z: 11, yaw: Math.PI * 0.75, range: 2.4 };
// the plaza trouble bell out front of La Michoacana: ring it during free-roam to kick off wave 1
export const START_BELL = { x: 4.8, z: 3.0, range: 2.3 };
// forts at each end (cover, a roof deck you reach by an outside stair; no boards). s=+1 north, s=-1 south (turned round).
export const FORTS = [
  { id: 'norte', name: 'FORTÍN NORTE', en: 'NORTH FORT', s: 1 },
  { id: 'sur', name: 'FORTÍN SUR', en: 'SOUTH FORT', s: -1 },
];
const FORT = { x0: -6, x1: 6, z0: -58, z1: -48, h: 3.2, wall: 0.5 };
const fortRect = (f) => (f.s > 0 ? { x0: FORT.x0, x1: FORT.x1, z0: FORT.z0, z1: FORT.z1 } : { x0: -FORT.x1, x1: -FORT.x0, z0: -FORT.z1, z1: -FORT.z0 });

// flattened pads under everything you build on
const PADS = [
  ...BUILDINGS.map((b) => ({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 })),
  ...FORTS.map((f) => { const r = fortRect(f); return { x0: r.x0 - 2.6, x1: r.x1 + 2.6, z0: r.z0, z1: r.z1 }; }),
].map((p) => ({ ...p, y: Math.round(hills((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2) * 4) / 4 }));
const padOf = (r) => PADS.find((p) => p.x0 <= r.x0 && p.x1 >= r.x1 && p.z0 <= r.z0 && p.z1 >= r.z1);

export function terrain(x, z) {
  let h = creekCut(x, z, hills(x, z));
  let bw = 0, by = 0;
  for (const p of PADS) {
    const dx = Math.max(p.x0 - 1 - x, 0, x - p.x1 - 1), dz = Math.max(p.z0 - 1 - z, 0, z - p.z1 - 1);
    const w = 1 - smooth(Math.hypot(dx, dz) / 4);
    if (w > bw) { bw = w; by = p.y; }
  }
  if (bw > 0) h = h + (by - h) * bw;
  return h;
}

// ---- spawns
// La Bufadora: a rocky blowhole in the creek just before Fortín Sur, near the south mouth of the canyon.
export const BUFADORA = ((z = 45.5) => {
  const x = creekX(z);
  return { x, z, r: 2.2, rockR: 3.15 };
})();

export const ENEMY_SPAWNS = [[-22.5, -40], [22.5, -28], [-22.5, -4], [22.5, 20], [-22.5, 46], [22.5, 44], [0, -62.5], [-12, -62], [12, -62], [0, 62.5], [12, 62], [-12, 62]];
export const PLAYER_SPAWNS = [[0, -44], [3.5, -44], [-3.5, 44], [0, 44], [2, -8], [-4, 12], [6, 18], [-2, -20]];
// ammo crates and grenades turn up at these spots now and then (out in the open, never inside a wall)
export const AMMO_SPOTS = [[0, -30], [-6, -6], [16, -14], [6, 14], [-4, 32], [14, 30], [-16, 4], [2, -40], [-2, 40]];
export const NADE_SPOTS = [[-8, -40], [18, 16], [-18, 14], [8, -10], [0, 52], [0, -52], [12, 44]];
export const JEEP_SPAWN = { x: 0, z: -2, yaw: 0 };
// ---- the supply truck's drive through the canyon: in from the north tunnel, two stops, out the south tunnel
export const TRUCK_TUNNELS = [
  { id: 'norte', x: 11, z: BOUNDS.z0, nz: -1, width: 4.4, height: 4.6, depth: 9 },
  { id: 'sur', x: -14.8, z: BOUNDS.z1, nz: 1, width: 4.4, height: 4.6, depth: 9 },
];
export const TRUCK_PATH = [[11, -70], [11, -44], [9, -30], [7.5, -18], [3, -4], [-1, 10], [-1, 22], [1.5, 37], [-14, 45], [-15.09, 70]];
export const truckGround = (x, z) => terrain(
  Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, x)),
  Math.max(BOUNDS.z0, Math.min(BOUNDS.z1, z)),
);

// ---- static geometry. Every box: { x0,x1,y0,y1,z0,z1, k: kind, b: owner id, solid, sill? }
function sideSegs(len, openings) { // split a wall side into solid runs between the openings
  const cuts = openings.map((o) => [o.u - o.w / 2, o.u + o.w / 2]).sort((a, b) => a[0] - b[0]);
  const out = []; let at = 0;
  for (const [a, b] of cuts) { if (a > at) out.push([at, a]); at = b; }
  if (at < len) out.push([at, len]);
  return out;
}
function sideBox(r, side, u0, u1, y0, y1, t) { // a slab along one side of rect r, from u0 to u1 along it
  if (side === 'n') return { x0: r.x0 + u0, x1: r.x0 + u1, z0: r.z0, z1: r.z0 + t, y0, y1 };
  if (side === 's') return { x0: r.x0 + u0, x1: r.x0 + u1, z0: r.z1 - t, z1: r.z1, y0, y1 };
  if (side === 'w') return { x0: r.x0, x1: r.x0 + t, z0: r.z0 + u0, z1: r.z0 + u1, y0, y1 };
  return { x0: r.x1 - t, x1: r.x1, z0: r.z0 + u0, z1: r.z0 + u1, y0, y1 };
}
const sideLen = (r, side) => (side === 'n' || side === 's' ? r.x1 - r.x0 : r.z1 - r.z0);

function buildStatic() {
  const boxes = [], openings = [], circles = [], doors = [];
  const add = (b, k, owner, solid = true, extra = {}) => { boxes.push({ ...b, k, b: owner, solid, ...extra }); };
  for (const bd of BUILDINGS) {
    const pad = padOf(bd), y = pad.y, t = bd.wall;
    for (const side of ['n', 's', 'e', 'w']) {
      const ops = bd.openings.filter((o) => o.side === side);
      const len = sideLen(bd, side);
      for (const [a, b] of sideSegs(len, ops)) add(sideBox(bd, side, a, b, y - 0.6, y + bd.h, t), 'wall', bd.id, true, { noStand: true });
      for (const o of ops) {
        const top = o.door ? 2.4 : 2.1, sill = o.door ? 0 : 0.95;
        if (sill) add(sideBox(bd, side, o.u - o.w / 2, o.u + o.w / 2, y - 0.6, y + sill, t), 'sill', bd.id, true, { sill: true, windowTop: y + top, noStand: true });
        add(sideBox(bd, side, o.u - o.w / 2, o.u + o.w / 2, y + top, y + bd.h, t), 'lintel', bd.id, true, { noStand: true });
        const bar = sideBox(bd, side, o.u - o.w / 2, o.u + o.w / 2, y + sill, y + top, t);
        const cx = (bar.x0 + bar.x1) / 2, cz = (bar.z0 + bar.z1) / 2;
        const nx = side === 'e' ? 1 : side === 'w' ? -1 : 0, nz = side === 's' ? 1 : side === 'n' ? -1 : 0; // outward normal
        openings.push({ i: openings.length, b: bd.id, side, door: !!o.door, open: true, w: o.w, y0: y + sill, y1: y + top, x: cx, z: cz, y,
          nx, nz, out: { x: cx + nx * 1.3, z: cz + nz * 1.3 }, in: { x: cx - nx * 1.3, z: cz - nz * 1.3 }, box: { ...bar, y0: y - 0.6, y1: y + top } });
      }
    }
    add({ x0: bd.x0 - 0.3, x1: bd.x1 + 0.3, z0: bd.z0 - 0.3, z1: bd.z1 + 0.3, y0: y + bd.h, y1: y + bd.h + 0.3 }, 'roof', bd.id, false);
    if (bd.id === 'mision') { // bell tower at the front corner, solid
      add({ x0: -12.6, x1: -9.4, z0: -33.6, z1: -30.4, y0: y - 0.6, y1: y + 8.6 }, 'tower', bd.id, true, { noStand: true });
    }
    if (bd.id === 'michoacana') for (const c of CASES) add({ ...c, y0: y - 0.6, y1: y + c.h }, 'case', bd.id, true, { glass: c.glass });
  }
  for (const f of FORTS) {
    const r = fortRect(f), pad = padOf(r), y = pad.y, t = FORT.wall, s = f.s;
    const orient = (b) => (s > 0 ? b : { x0: -b.x1, x1: -b.x0, z0: -b.z1, z1: -b.z0, y0: b.y0, y1: b.y1 });
    // doorways: two facing the canyon, one facing the end wall
    const facing = s > 0 ? 's' : 'n', back = s > 0 ? 'n' : 's';
    const ops = { [facing]: [{ u: 3, w: 1.8 }, { u: 9, w: 1.8 }], [back]: [{ u: 6, w: 1.8 }], e: [], w: [] };
    for (const side of ['n', 's', 'e', 'w']) {
      for (const [a, b] of sideSegs(sideLen(r, side), ops[side])) add(sideBox(r, side, a, b, y - 0.6, y + FORT.h, t), 'fortwall', f.id, true, { noStand: true });
      for (const o of ops[side]) {
        add(sideBox(r, side, o.u - o.w / 2, o.u + o.w / 2, y + 2.4, y + FORT.h, t), 'lintel', f.id, true, { noStand: true });
        const b = sideBox(r, side, o.u - o.w / 2, o.u + o.w / 2, 0, 1, t), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
        const nx = side === 'e' ? 1 : side === 'w' ? -1 : 0, nz = side === 's' ? 1 : side === 'n' ? -1 : 0;
        doors.push({ f: f.id, x: cx, z: cz, out: { x: cx + nx * 1.3, z: cz + nz * 1.3 }, in: { x: cx - nx * 1.3, z: cz - nz * 1.3 } });
      }
    }
    const deckY = y + FORT.h + 0.05, paraH = 0.95, merlonH = 1.45, pt = 0.42;
    add({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, y0: y + FORT.h - 0.2, y1: deckY }, 'deck', f.id);
    // one outside staircase per fort (2.0 m clear tread so even La Doña climbs cleanly), guarded on the outer and back edges
    for (let i = 0; i < 7; i++) {
      const za = -48.4 - (i + 1) * 1.05, zb = -48.4 - i * 1.05, topY = y + (i + 1) * 0.41;
      add(orient({ x0: 6.0, x1: 8.0, z0: za, z1: zb, y0: y - 0.6, y1: topY }), 'step', f.id);
      add(orient({ x0: 8.0, x1: 8.4, z0: za, z1: zb, y0: y - 0.6, y1: Math.min(deckY + merlonH, topY + 1.25) }), 'parapet', f.id, true, { noStand: true });
    }
    // level top stair landing and its outer + back walls
    add(orient({ x0: 6.0, x1: 8.0, z0: -58.0, z1: -55.75, y0: y - 0.6, y1: deckY }), 'step', f.id);
    add(orient({ x0: 8.0, x1: 8.4, z0: -58.0, z1: -55.75, y0: y - 0.6, y1: deckY + merlonH }), 'parapet', f.id, true, { noStand: true });
    add(orient({ x0: 6.0 - pt, x1: 8.4, z0: -58.4, z1: -58.0, y0: y - 0.6, y1: deckY + merlonH }), 'parapet', f.id, true, { noStand: true });
    // higher solid battlements on top of the deck: 0.95 m breastwork + 1.45 m merlons, open at the 2.25 m stair landing
    const paraRuns = [
      { axis: 'x', fix0: -48 - pt, fix1: -48, u0: -6, u1: 6 },
      { axis: 'x', fix0: -58, fix1: -58 + pt, u0: -6, u1: 6 - pt },
      { axis: 'z', fix0: -6, fix1: -6 + pt, u0: -58 + pt, u1: -48 - pt },
      { axis: 'z', fix0: 6 - pt, fix1: 6, u0: -55.75, u1: -48 - pt },
    ];
    for (const run of paraRuns) {
      const mk = (a, b, y0, y1) => orient(run.axis === 'x' ? { x0: a, x1: b, z0: run.fix0, z1: run.fix1, y0, y1 } : { x0: run.fix0, x1: run.fix1, z0: a, z1: b, y0, y1 });
      add(mk(run.u0, run.u1, y + FORT.h, deckY + paraH), 'parapet', f.id, true, { noStand: true });
      for (let u = run.u0; u + 0.6 <= run.u1; u += 2.4) {
        add(mk(u, Math.min(run.u1, u + 1.4), deckY + paraH, deckY + merlonH), 'parapet', f.id, true, { noStand: true });
      }
    }
  }
  // boulders (circle colliders), placed off the pads and out of the creek
  const R = rng(4242);
  for (let i = 0, tries = 0; i < 16 && tries < 400; tries++) {
    const x = BOUNDS.x0 + 2 + R() * (BOUNDS.x1 - BOUNDS.x0 - 4), z = BOUNDS.z0 + 6 + R() * (BOUNDS.z1 - BOUNDS.z0 - 12);
    if (Math.abs(x - creekX(z)) < 4) continue;
    if (PADS.some((p) => x > p.x0 - 3 && x < p.x1 + 3 && z > p.z0 - 3 && z < p.z1 + 3)) continue;
    if ([...ENEMY_SPAWNS, ...PLAYER_SPAWNS].some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 4)) continue;
    const r = 0.8 + R() * 0.9, y = terrain(x, z);
    circles.push({ x, z, r, y0: y - 0.5, y1: y + r * 1.1, k: 'rock' }); i++;
  }
  // ---- cacti, shrubs and the loose rock along the foot of the cliffs. Scattered here, not in world.js, so the server
  // stops you at exactly what is drawn. Each asks first whether the spot is free: the boulders, the elote cart, the
  // crates, La Bufadora, the jeep, the truck's road, where people, the horde and pickups appear, and whatever was
  // scattered before it. `stops` are their colliders.
  const plants = [], talus = [], stops = [];
  const taken = [...circles.map((c) => ({ x: c.x, z: c.z, r: c.r + 0.3 })), { x: ELOTE.x, z: ELOTE.z, r: 2.2 }, { x: START_BELL.x, z: START_BELL.z, r: 1.6 }, { x: BUFADORA.x, z: BUFADORA.z, r: BUFADORA.r + 1.2 }, { x: JEEP_SPAWN.x, z: JEEP_SPAWN.z, r: 3 },
    ...BUILDINGS.map((b) => ({ x: b.buy.x, z: b.buy.z, r: 1 })), ...[...PLAYER_SPAWNS, ...ENEMY_SPAWNS, ...AMMO_SPOTS, ...NADE_SPOTS].map(([x, z]) => ({ x, z, r: 1.4 }))];
  const road = TRUCK_PATH.slice(1).map(([x, z], i) => [{ x: TRUCK_PATH[i][0], z: TRUCK_PATH[i][1] }, { x, z }]);
  const free = (x, z, r) => taken.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + r) && !road.some(([a, b]) => segHitsRect(a, b, { x0: x, x1: x, z0: z, z1: z }, r + 1.6));
  const nearPad = (x, z, m) => PADS.some((p) => x > p.x0 - m && x < p.x1 + m && z > p.z0 - m && z < p.z1 + m);
  const P = rng(1987);
  for (let i = 0, tries = 0; i < 26 && tries < 400; tries++) {
    const x = BOUNDS.x0 + 1 + P() * (BOUNDS.x1 - BOUNDS.x0 - 2), z = BOUNDS.z0 + 3 + P() * (BOUNDS.z1 - BOUNDS.z0 - 6);
    if (Math.abs(x - creekX(z)) < 3.5 || nearPad(x, z, 3) || !free(x, z, 0.9)) continue;
    const y = terrain(x, z), k = P(); i++; taken.push({ x, z, r: 0.9 });
    if (k < 0.45) { // saguaro: a trunk, and an arm or two that you cannot duck through either
      const h = 2.2 + P() * 1.8, arms = [-1, 1].filter(() => P() < 0.8).map((s) => ({ s, at: h * (0.4 + P() * 0.25), len: 0.9 + P() * 0.6 }));
      plants.push({ k: 'saguaro', x, z, y, h, arms });
      stops.push({ x, z, r: 0.24, y0: y - 0.2, y1: y + h, k: 'cactus' });
      for (const a of arms) stops.push({ x0: x + (a.s > 0 ? 0.2 : -0.73), x1: x + (a.s > 0 ? 0.73 : -0.2), z0: z - 0.13, z1: z + 0.13, y0: y + a.at, y1: y + a.at + a.len, k: 'cactus' });
    } else if (k < 0.78) { plants.push({ k: 'nopal', x, z, y }); stops.push({ x, z, r: 0.6, y0: y - 0.2, y1: y + 2, k: 'cactus' }); }
    else plants.push({ k: 'shrub', x, z, y }); // a dry shrub: you push through it
  }
  const caveZ = ENEMY_SPAWNS.filter(([x]) => Math.abs(x) >= 20).map(([, z]) => z), T = rng(77);
  for (let i = 0, tries = 0; i < 70 && tries < 700; tries++) {
    const side = Math.floor(T() * 4), into = 0.35 + T() * T() * 2.2;
    const x = side === 0 ? BOUNDS.x0 + into : side === 1 ? BOUNDS.x1 - into : BOUNDS.x0 + 1 + T() * (BOUNDS.x1 - BOUNDS.x0 - 2);
    const z = side === 2 ? BOUNDS.z0 + into : side === 3 ? BOUNDS.z1 - into : BOUNDS.z0 + 1 + T() * (BOUNDS.z1 - BOUNDS.z0 - 2);
    const r = 0.2 + T() * (i % 6 === 0 ? 0.75 : 0.4), sq = 0.5 + T() * 0.35; // sq: how squat it lies
    if ((side < 2 && caveZ.some((cz) => Math.abs(z - cz) < 3.6)) || nearPad(x, z, 1.4) || Math.abs(x - creekX(z)) < 2.5 || !free(x, z, r)) continue;
    const y = terrain(x, z); i++; taken.push({ x, z, r });
    talus.push({ x, z, y, r, sq });
    // smaller than that is gravel underfoot. `over`: low enough to step onto wherever you come at it from (they lie on
    // the steep foot of the walls, so from below even a small one would stand taller than a step)
    if (r >= 0.35) stops.push({ x, z, r, y0: y - 0.5, y1: y + r * (0.25 + sq), k: 'talus', over: r * (0.25 + sq) <= STEP });
  }
  return { boxes, openings, circles, doors, plants, talus, stops };
}
export function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export const MAP = buildStatic();
export const OPENINGS = MAP.openings;
export const SOLIDS = [...MAP.boxes.filter((b) => b.solid), ...MAP.circles, ...MAP.stops];
export const fortRects = FORTS.map((f) => ({ id: f.id, ...fortRect(f), y: padOf(fortRect(f)).y, h: FORT.h, doors: MAP.doors.filter((d) => d.f === f.id) }));
export const STATIONS = [
  ...BUILDINGS.map((b, i) => ({ i, b: b.id, ...b.buy, y: padOf(b).y })),
  { i: 3, b: 'norte', kind: 'salsa', x: -5.1, z: -53, label: 'SALSA BRAVA', cost: 300, y: fortRects[0].y },
  { i: 4, b: 'sur', kind: 'salsa', x: 5.1, z: 53, label: 'SALSA BRAVA', cost: 300, y: fortRects[1].y },
];
export const buildingAt = (x, z) => BUILDINGS.find((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) || null;
// inside a fort, down on its floor (not up on the deck)
export const fortAt = (x, z, y) => fortRects.find((f) => x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1 && (y === undefined || y < f.y + 2.4)) || null;
// obstacle rects (slightly padded) enemies walk round when they are not trying to get in
export const OBSTACLES = [
  ...BUILDINGS.map((b) => ({ id: b.id, x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 })),
  { id: 'mision_tower', x0: -12.6, x1: -9.4, z0: -33.6, z1: -30.4 },
  ...fortRects.map((f) => (f.id === 'norte' ? { id: f.id, x0: f.x0, x1: f.x1 + 2.4, z0: f.z0 - 0.4, z1: f.z1 } : { id: f.id, x0: f.x0 - 2.4, x1: f.x1, z0: f.z0, z1: f.z1 + 0.4 })),
];
// the single way up each fort: bottom of the stair, its top landing, then onto the deck
export const FORT_ROUTES = Object.fromEntries(fortRects.map((f) => {
  const s = f.id === 'norte' ? 1 : -1;
  return [f.id, [[{ x: 7.0 * s, z: -46.8 * s }, { x: 7.0 * s, z: -56.85 * s }, { x: 4.2 * s, z: -56.85 * s }]]];
}));
export const FORT_DECK = FORT.h + 0.05; // deck surface above the fort's pad
// one kickable tepache barrel perched at the top landing of each fort's staircase
export const FORT_BARRELS = fortRects.map((f, i) => {
  const s = f.id === 'norte' ? 1 : -1, deckY = f.y + FORT_DECK;
  return {
    i, f: f.id, s,
    x: 5.45 * s, z: -55.95 * s, y: deckY,
    startX: 7.0 * s, startZ: -56.1 * s, startY: deckY,
    endZ: -42.5 * s,
  };
});
// choke points where a player can pour Salsa Brava: every doorway and each fort's single staircase
export const CHOKE_SPOTS = [
  ...OPENINGS.filter((o) => o.door).map((o) => ({ id: `door_${o.b}_${o.i}`, kind: 'door', x: o.x, z: o.z, y: o.y })),
  ...MAP.doors.map((d, i) => ({ id: `fdoor_${d.f}_${i}`, kind: 'door', x: d.x, z: d.z, y: fortRects.find((f) => f.id === d.f).y })),
  ...fortRects.flatMap((f) => {
    const s = f.id === 'norte' ? 1 : -1;
    const x = 7.0 * s, zBot = -48.6 * s, zMid = -52.6 * s;
    return [
      { id: `stair_bot_${f.id}`, kind: 'stair', x, z: zBot, y: groundAt(x, zBot, f.y + 2) },
      { id: `stair_mid_${f.id}`, kind: 'stair', x, z: zMid, y: groundAt(x, zMid, f.y + 4) },
    ];
  }),
];

export const TRUCK_STOPS = [{ at: 3, secs: 7 }, { at: 6, secs: 7 }]; // stop at these path points
export const TRUCK_SPEED = 11;
function truckPlan() {
  const legs = []; let t = 0;
  for (let i = 0; i < TRUCK_PATH.length - 1; i++) {
    const [ax, az] = TRUCK_PATH[i], [bx, bz] = TRUCK_PATH[i + 1], len = Math.hypot(bx - ax, bz - az);
    legs.push({ a: [ax, az], b: [bx, bz], t0: t, t1: t + len / TRUCK_SPEED }); t += len / TRUCK_SPEED;
    const stop = TRUCK_STOPS.find((s) => s.at === i + 1);
    if (stop) { legs.push({ a: [bx, bz], b: [bx, bz], t0: t, t1: t + stop.secs, stop: true, yaw: Math.atan2(-(bx - ax), -(bz - az)) }); t += stop.secs; }
  }
  return { legs, secs: t };
}
export const TRUCK = truckPlan();
// where the truck is `t` seconds into its drive: { x, z, yaw, stopped, done }
export function truckAt(t) {
  const L = TRUCK.legs;
  if (t >= TRUCK.secs) { const l = L[L.length - 1]; return { x: l.b[0], z: l.b[1], yaw: Math.atan2(-(l.b[0] - l.a[0]), -(l.b[1] - l.a[1])), stopped: false, done: true }; }
  const l = L.find((q) => t <= q.t1) || L[0];
  if (l.stop) return { x: l.a[0], z: l.a[1], yaw: l.yaw, stopped: true, done: false };
  const k = Math.max(0, Math.min(1, (t - l.t0) / (l.t1 - l.t0)));
  return { x: l.a[0] + (l.b[0] - l.a[0]) * k, z: l.a[1] + (l.b[1] - l.a[1]) * k, yaw: Math.atan2(-(l.b[0] - l.a[0]), -(l.b[1] - l.a[1])), stopped: false, done: false };
}

// ---- queries
export function groundAt(x, z, feet) {
  let h = terrain(x, z);
  for (const c of SOLIDS) {
    if (c.noStand) continue;
    if (c.r) { if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r && c.y1 <= feet + STEP && c.y1 > h) h = c.y1; }
    else if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1 && c.y1 <= feet + STEP && c.y1 > h) h = c.y1;
  }
  return h;
}

// Push a circle (x, z, r) out of a box's footprint. Returns the corrected position or null.
export function pushOut(x, z, r, b) {
  const cx = Math.max(b.x0, Math.min(x, b.x1)), cz = Math.max(b.z0, Math.min(z, b.z1));
  const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return null;
  if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; return { x: x + dx * k, z: z + dz * k }; }
  const opts = [[b.x0 - r - x, 0], [b.x1 + r - x, 0], [0, b.z0 - r - z], [0, b.z1 + r - z]];
  opts.sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]));
  return { x: x + opts[0][0], z: z + opts[0][1] };
}

// Move o {x,z} out of everything solid for a body of radius r standing at `feet`, `height` tall. enemy: windows stay closed.
export function collide(o, r, feet, height, enemy = false) {
  const h = enemy ? Math.min(height, 2.35) : height; // tall enemies (el cucuy) stoop through 2.4m doorways
  for (let pass = 0; pass < 2; pass++) {
    for (const c of SOLIDS) {
      const y1 = enemy && c.windowTop ? c.windowTop : c.y1;
      if (c.over || y1 <= feet + STEP || c.y0 >= feet + h) continue;
      if (c.r) { const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-6) { o.x = c.x + dx / d * m; o.z = c.z + dz / d * m; } }
      else { const q = pushOut(o.x, o.z, r, c); if (q) { o.x = q.x; o.z = q.z; } }
    }
    canyonCollide(o, r);
  }
}

// Sub-step horizontal displacement (dx, dz) so fast sprints, lunges, knockbacks, or stairs track step elevation smoothly.
export function stepBody(o, dx, dz, r, feet, height, enemy = false) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.18));
  let curFeet = feet;
  for (let i = 0; i < n; i++) {
    o.x += dx / n;
    o.z += dz / n;
    collide(o, r, curFeet, height, enemy);
    curFeet = Math.max(curFeet, groundAt(o.x, o.z, curFeet));
  }
  return o;
}

// Lowest underside of a solid box above the body at (x, z), or Infinity.
export function ceilingAt(x, z, feet, height) {
  let ceil = Infinity;
  for (const c of SOLIDS) {
    if (c.r || c.over) continue;
    if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1 && c.y0 >= feet + height - 0.15 && c.y0 < ceil) ceil = c.y0;
  }
  return ceil;
}

export const onFortDeck = (x, z, y) => fortRects.find((f) => x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1 && y > f.y + 2.4) || null;
export const onFortStair = (x, z, y) => fortRects.find((f) => y > f.y + 0.15 && (f.id === 'norte'
  ? x >= 5.7 && x <= 8.3 && z >= -58.2 && z <= -47.6
  : x >= -8.3 && x <= -5.7 && z >= 47.6 && z <= 58.2)) || null;
function onFortLanding(f, x, z, y) {
  if (y < f.y + f.h - 0.65) return false;
  return f.id === 'norte' ? x >= 5.2 && x <= 8.2 && z >= -58.2 && z <= -55.5 : x >= -8.2 && x <= -5.2 && z >= 55.5 && z <= 58.2;
}
// Keep anyone outside a fort deck from landing on top of it without climbing the stairs; anyone already on the deck can drop off.
export function fortStairOnly(o, prevX, prevZ, prevY, r, y) {
  for (const f of fortRects) {
    if (y < f.y + f.h - 0.35) continue;
    const wasOnDeck = prevX > f.x0 && prevX < f.x1 && prevZ > f.z0 && prevZ < f.z1 && prevY >= f.y + f.h - 0.5;
    if (wasOnDeck || onFortLanding(f, prevX, prevZ, prevY)) continue;
    const q = pushOut(o.x, o.z, r, f);
    if (q) { o.x = q.x; o.z = q.z; }
  }
  return o;
}

// Ray against an axis-aligned box {x0,x1,y0,y1,z0,z1}: entry distance or Infinity (slab method).
export function rayBox(o, d, b) {
  let tmin = 0, tmax = Infinity;
  const ax = [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1], [o.z, d.z, b.z0, b.z1]];
  for (let i = 0; i < 3; i++) {
    const [oa, da, lo, hi] = ax[i];
    if (Math.abs(da) < 1e-9) { if (oa < lo || oa > hi) return Infinity; continue; }
    let t1 = (lo - oa) / da, t2 = (hi - oa) / da;
    if (t1 > t2) { const k = t1; t1 = t2; t2 = k; }
    if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return Infinity;
  }
  return tmin;
}

// Distance along a ray to the first wall, rock or bit of ground (capped at max).
export function wallDist(o, d, max, noGround = false) {
  let best = max;
  for (const c of SOLIDS) {
    const b = c.r ? { x0: c.x - c.r * 0.8, x1: c.x + c.r * 0.8, z0: c.z - c.r * 0.8, z1: c.z + c.r * 0.8, y0: c.y0, y1: c.y1 } : c;
    const h = rayBox(o, d, b); if (h < best) best = h;
  }
  for (const c of CANYON_WALLS) { const h = rayBox(o, d, c); if (h < best) best = h; }
  if (!noGround && d.y < 0.5) for (let s = 0.5; s < best; s += 0.5) { if (o.y + d.y * s < terrain(o.x + d.x * s, o.z + d.z * s)) { best = s; break; } }
  return best;
}
const inBox = (p, c) => p.x > c.x0 && p.x < c.x1 && p.z > c.z0 && p.z < c.z1 && p.y > c.y0 && p.y < c.y1;
export const insideSolid = (p) => SOLIDS.some((c) => (c.r ? (p.x - c.x) ** 2 + (p.z - c.z) ** 2 < c.r * c.r && p.y > c.y0 && p.y < c.y1 : inBox(p, c))) || CANYON_WALLS.some((c) => inBox(p, c));

// A building floor or a fort interior (the roof deck is not “inside”).
export function indoorAt(x, z, y) {
  const b = buildingAt(x, z);
  if (b) return b;
  const f = fortAt(x, z, y);
  return f && y < f.y + f.h - 0.15 ? f : null;
}

// Can a body of radius r and height h stand here without overlapping walls, rocks or the canyon face?
export function bodyClear(x, z, y, r, h) {
  if (![x, z, y, r, h].every(Number.isFinite) || !inCanyon(x, z, r)) return false;
  const q = { x, z };
  collide(q, r, y, h);
  if (Math.hypot(q.x - x, q.z - z) > 1e-3) return false;
  return !insideSolid({ x, y: y + Math.min(0.6, h * 0.25), z });
}

// Clear of solids and not inside a building or fort (the test a giant has to pass before they grow).
export function outdoorClear(x, z, y, r, h) {
  return !indoorAt(x, z, y) && bodyClear(x, z, y, r, h);
}

// While giant, the whole building (and fort) volume is solid, so you bounce off the outside and never walk in.
export function sealIndoors(o, r, feet, height) {
  for (const b of BUILDINGS) {
    const q = pushOut(o.x, o.z, r, b);
    if (q) { o.x = q.x; o.z = q.z; }
  }
  for (const f of fortRects) {
    if (feet >= f.y + f.h - 0.15) continue; // already on the deck: stay up there
    if (feet + height <= f.y) continue;
    const q = pushOut(o.x, o.z, r, f);
    if (q) { o.x = q.x; o.z = q.z; }
  }
}

// Nearest patch of open ground that is clear for a body of radius r and height h. Used to
// pop a player out of a building (or off a rock) before GIGANTISMO lands.
export function nearestOutdoor(x, z, y, r, h) {
  const here = groundAt(x, z, (Number.isFinite(y) ? y : 50) + 2);
  if (outdoorClear(x, z, here, r, h)) return { x, z, y: here, moved: false };
  let best = null, bestD = Infinity;
  const take = (sx, sz) => {
    if (!inCanyon(sx, sz, r)) return;
    // stand on the ground (or a low rock you could step onto), never on a wall or roof:
    // groundAt(..., 50) would put you on top of any tall box in that column
    const sy = groundAt(sx, sz, terrain(sx, sz) + 1);
    if (Math.abs(sy - terrain(sx, sz)) > 1.6) return;
    if (!outdoorClear(sx, sz, sy, r, h)) return;
    const d = Math.hypot(sx - x, sz - z);
    if (d < bestD) { bestD = d; best = { x: sx, z: sz, y: sy, moved: true }; }
  };
  // a step past each door, so the body is clear of the lintel
  for (const o of OPENINGS) take(o.out.x + o.nx * (r + 0.6), o.out.z + o.nz * (r + 0.6));
  for (const d of MAP.doors) {
    const ox = d.out.x - d.in.x, oz = d.out.z - d.in.z, len = Math.hypot(ox, oz) || 1;
    take(d.out.x + (ox / len) * (r + 0.6), d.out.z + (oz / len) * (r + 0.6));
  }
  for (let rad = 0.8; rad <= 36; rad += 0.8) {
    const n = Math.max(10, Math.round((Math.PI * 2 * rad) / 0.8));
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      take(x + Math.cos(a) * rad, z + Math.sin(a) * rad);
    }
    if (best && bestD <= rad + 0.05) break;
  }
  if (!best) for (const [sx, sz] of PLAYER_SPAWNS) take(sx, sz);
  return best || { x: 0, z: 0, y: groundAt(0, 0, 50), moved: true };
}


// Does the segment a→b (xz) cross rect r (padded by m)? Liang-Barsky.
export function segHitsRect(a, b, r, m = 0) {
  let t0 = 0, t1 = 1; const dx = b.x - a.x, dz = b.z - a.z;
  const p = [-dx, dx, -dz, dz], q = [a.x - (r.x0 - m), (r.x1 + m) - a.x, a.z - (r.z0 - m), (r.z1 + m) - a.z];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-9) { if (q[i] < 0) return false; continue; }
    const t = q[i] / p[i];
    if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return true;
}
