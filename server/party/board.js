// THE GFR Party board: Dead Bug Gulch, a Mario Party style map bigger than the phone. Six zones (the Academy town, the
// Barn, the river, the Acid Mine, Squatch Mesa and the canyon) on one painted valley. A main loop runs round it with:
//   - Main Street: a fork in town that cuts north to the old bridge;
//   - the bridge: a gate. Open, it carries Main Street over the river up the gulch; flooded, Main Street detours east;
//   - the canyon slide: a one-way shortcut off the mesa straight down the stampede canyon (a hazard zone);
//   - the minecart: land on the cart space and the rails carry you up the mine to the mesa;
//   - the raft: land on the raft space and the river carries you downstream to the west ford.
// Every path is one-way (spaces only know `next`). Built from hand-placed waypoints sampled at an even step so the
// spacing stays tidy; shared by the server (rules) and the browser (art). World units: 900 x 1600 (the painted map
// is drawn at that size). Pure data, no I/O.

export const W = 900, H = 1600;
export const SPACE_R = 24;
const STEP = 66;

// Waypoints. The loop starts under the Academy gate and runs east through town, up past the Barn, over the east ford,
// up through the mine, across the mesa, down the canyon rim, over the west ford and back through town.
const LOOP = [[460, 1300], [560, 1328], [655, 1300], [745, 1255], [815, 1190], [790, 1110], [700, 1068], [612, 1020], [570, 950],
  [600, 862], [655, 795], [715, 735], [770, 672], [850, 610], [868, 530], [820, 462], [735, 425], [665, 372], [600, 300], [520, 262],
  [430, 262], [350, 300], [282, 362], [196, 410], [118, 470], [80, 560], [104, 650], [70, 742], [84, 840], [150, 905], [232, 960],
  [385, 1005], [415, 1095], [372, 1188], [300, 1262], [372, 1326]];
// Main Street: from the fork in town north under the arch sign to the bridge landing.
const STREET = [[655, 1300], [596, 1218], [528, 1150], [500, 1060], [492, 968], [500, 880]];
// Over the bridge (the gate) and up the gulch between the canyon and the mine, onto the mesa.
const BRIDGE = [[500, 880], [415, 798], [345, 748], [405, 660], [462, 580], [484, 500], [500, 420], [520, 262]];
// The canyon slide: off the mesa's west edge, one way, through the stampede canyon to the west ford.
const CANYON = [[282, 362], [300, 452], [262, 540], [210, 622], [238, 708], [222, 800], [150, 905]];
// Ride lines (art + animation only; no spaces on them).
export const RAILS = [[715, 735], [650, 660], [628, 560], [690, 500], [790, 520], [830, 600], [760, 640], [700, 560], [690, 470], [665, 372]];
export const RIVER_RIDE = [[600, 862], [520, 845], [430, 860], [330, 880], [240, 905], [150, 905]];
/** Where the river runs (for the art and the flood): y of the river's middle at a given x. */
export const riverY = (x) => 920 - (x / 900) * 190;

// Space kinds. "Good" kinds put you on the blue side for team mini games; "bad" ones on the red side.
export const KINDS = {
  start: { label: 'Academy gate', good: true },
  blue: { label: 'Nugget', good: true },
  red: { label: 'Snakebite', good: false },
  event: { label: 'Bulletin', good: false },
  lucky: { label: "Calhoun's wheel", good: true },
  shop: { label: 'General store', good: true },
  hazard: { label: 'Hazard', good: false },
  cart: { label: 'Minecart', good: true },
  raft: { label: 'Raft', good: true },
};
/** Which zone a point is in (drives the hazard that fires there and the zone banner). */
export function zoneAt(x, y) {
  if (Math.abs(y - riverY(x)) < 72) return 'river';
  if (y < 340) return 'mesa';
  if (x >= 560 && y < 780) return 'mine';
  if (x < 400 && y < 860) return 'canyon';
  if (x >= 540 && y < 1240 && y >= 900) return 'barn';
  return 'town';
}
export const ZONES = {
  town: { label: "Academy Town" }, barn: { label: 'The Barn' }, river: { label: 'Muddy River' },
  mine: { label: 'Acid Mine' }, mesa: { label: 'Squatch Mesa' }, canyon: { label: 'Stampede Canyon' },
};
/** What each zone's hazard space does (the rules read `HAZARDS[zone]`). */
export const HAZARDS = { canyon: 'stampede', river: 'flood', mine: 'heeshee', mesa: 'heeshee', town: 'stampede', barn: 'stampede' };

/** Points every ~`step` along a polyline, not including the last point (closed: back to the first). */
function sample(pts, step, closed) {
  const path = closed ? [...pts, pts[0]] : pts;
  const segs = []; let total = 0;
  for (let i = 0; i < path.length - 1; i++) { const [x1, y1] = path[i], [x2, y2] = path[i + 1]; const l = Math.hypot(x2 - x1, y2 - y1); segs.push({ x1, y1, x2, y2, l, at: total }); total += l; }
  const n = Math.max(2, Math.round(total / step)), d = total / n, out = [];
  for (let k = 0; k < n; k++) {
    const want = k * d, s = segs.find((g) => want <= g.at + g.l + 1e-6) || segs[segs.length - 1], f = (want - s.at) / s.l;
    out.push([Math.round(s.x1 + (s.x2 - s.x1) * f), Math.round(s.y1 + (s.y2 - s.y1) * f)]);
  }
  return out;
}

// Hand-tuned kinds, in walking order. Loop index 0 is the gate. Specials (forks, rides, hazards, buckle spots) are
// pinned afterwards by position so the pattern can stay a simple rhythm.
const LOOP_KINDS = 'S b e b b b r b l b e b r b b e b l b r b b b e b r b l b e b b r b e b l b r b b e b'.split(' ');
const STREET_KINDS = 'b e l b'.split(' ');
const BRIDGE_KINDS = 'b l b e b r b'.split(' ');
const CANYON_KINDS = 'h b h e h b h'.split(' ');
const MAP = { S: 'start', b: 'blue', r: 'red', e: 'event', l: 'lucky', s: 'shop', h: 'hazard' };

function build() {
  const spaces = [];
  const add = (x, y, kind, route) => { const id = spaces.length; spaces.push({ id, x, y, kind, next: [], route, zone: zoneAt(x, y) }); return id; };
  const loopPts = sample(LOOP, STEP, true);
  const loop = loopPts.map(([x, y], i) => add(x, y, MAP[LOOP_KINDS[i % LOOP_KINDS.length]] || 'blue', 'loop'));
  loop.forEach((id, i) => { spaces[id].next = [loop[(i + 1) % loop.length]]; });
  spaces[0].kind = 'start';
  for (let i = 1; i < loop.length; i++) if (spaces[loop[i]].kind === 'start') spaces[loop[i]].kind = 'blue';
  const nearIn = (ids, [x, y]) => ids.reduce((b, id) => (Math.hypot(spaces[id].x - x, spaces[id].y - y) < Math.hypot(spaces[b].x - x, spaces[b].y - y) ? id : b), ids[0]);
  const nearLoop = (p) => nearIn(loop, p);

  /** A side route from `from` (an existing space) along `pts` to `to` (an existing space). Returns its new ids. */
  const branch = (pts, kinds, route, from, to) => {
    const mid = sample(pts, STEP, false).slice(1);
    const ids = mid.map(([x, y], k) => add(x, y, MAP[kinds[k % kinds.length]] || 'blue', route));
    ids.forEach((id, k) => { spaces[id].next = [k + 1 < ids.length ? ids[k + 1] : to]; });
    spaces[from].next.push(ids[0]);
    return ids;
  };

  // Main Street (fork A in town) to the bridge landing, which is itself a fork: bridge (gated) or the east detour.
  const forkA = nearLoop(STREET[0]);
  const street = branch(STREET, STREET_KINDS, 'street', forkA, -1);
  const landing = street[street.length - 1];
  const detourTo = nearLoop([575, 935]);
  spaces[landing].next = [detourTo];
  const mesaJoin = nearLoop(BRIDGE[BRIDGE.length - 1]);
  const bridge = branch(BRIDGE, BRIDGE_KINDS, 'bridge', landing, mesaJoin);
  spaces[bridge[0]].needs = 'bridge'; spaces[bridge[0]].bridge = true;
  // The canyon slide (fork C on the mesa's west edge), one way down to the west ford.
  const forkC = nearLoop(CANYON[0]);
  const fordW = nearLoop(CANYON[CANYON.length - 1]);
  const canyon = branch(CANYON, CANYON_KINDS, 'canyon', forkC, fordW);
  for (const id of [forkA, landing, forkC]) { spaces[id].fork = true; spaces[id].kind = 'blue'; }

  // Rides: the minecart at the foot of the mine rails, the raft at the east ford.
  const cart = nearLoop(RAILS[0]), cartTo = nearLoop(RAILS[RAILS.length - 1]);
  spaces[cart].kind = 'cart'; spaces[cart].ride = { to: cartTo, via: 'rails' };
  const raft = nearLoop(RIVER_RIDE[0]), raftTo = fordW;
  spaces[raft].kind = 'raft'; spaces[raft].ride = { to: raftTo, via: 'river' };
  // Hazards on the main loop: the flood at each ford, Heeshee at the mine mouth.
  for (const p of [[655, 795], [84, 840]]) { const id = nearLoop(p); if (!spaces[id].ride && !spaces[id].fork) spaces[id].kind = 'hazard'; }
  { const id = nearLoop([820, 462]); spaces[id].kind = 'hazard'; }
  // Two general stores: the Barn's and the trading post on the mesa's west edge.
  for (const p of [[790, 1110], [350, 300]]) { const id = nearLoop(p); if (!spaces[id].fork && !spaces[id].ride) spaces[id].kind = 'shop'; }
  for (const id of [cartTo, raftTo, mesaJoin, detourTo]) if (spaces[id].kind !== 'start') spaces[id].kind = 'blue';
  for (const s of spaces) s.zone = zoneAt(s.x, s.y);
  for (const s of spaces) if (s.kind === 'hazard') s.hazard = HAZARDS[s.zone] || 'stampede';

  // Where the Gold Buckle may sit: one plain blue loop space in each zone, never on a fork, a ride end or the gate.
  const taken = new Set([forkA, landing, forkC, cartTo, raftTo, mesaJoin, detourTo, 0, 1, 2]);
  const want = [[745, 1255], [700, 1068], [850, 610], [430, 262], [104, 650], [352, 1186]];
  const buckleSpots = want.map((p) => {
    const ids = loop.filter((id) => !taken.has(id) && !spaces[id].ride);
    const id = nearIn(ids, p); spaces[id].kind = 'blue'; taken.add(id); return id;
  });

  const prev = spaces.map(() => []);
  for (const s of spaces) for (const n of s.next) prev[n].push(s.id);
  return { id: 'gulch2', name: 'Dead Bug Gulch', w: W, h: H, start: 0, fork: forkA, forks: [forkA, landing, forkC], landing, bridge: bridge[0],
    cart, raft, spaces, buckleSpots, prev, routes: { loop, street, bridge, canyon } };
}

export const BOARD = build();
export const spaceAt = (id) => BOARD.spaces[id];
/** Landmarks on the painted map (for labels, event copy and the camera tour). */
export const LANDMARKS = {
  academy: { x: 460, y: 1215, label: "Buffalo Bill's Academy" },
  saloon: { x: 190, y: 1080, label: 'The Rusty Spur' },
  barn: { x: 750, y: 900, label: 'The Barn' },
  mine: { x: 800, y: 430, label: 'Acid Mine' },
  mesa: { x: 490, y: 220, label: 'Squatch Mesa' },
  canyon: { x: 190, y: 560, label: 'Stampede Canyon' },
  river: { x: 420, y: 800, label: 'Muddy River' },
};
