// Hoedown board: Dead Bug Gulch. One loop of spaces around a desert town, plus a risky shortcut through the old
// mine. Built from hand-placed waypoints so the spacing stays even; shared by the server (rules) and the browser (art).
// World units: 720 × 1280 (a phone held upright). Pure data, no I/O.

export const W = 720, H = 1280;
export const SPACE_R = 21;

// The loop, clockwise from the Academy gate at the bottom.
const LOOP = [[360, 1150], [500, 1168], [612, 1110], [650, 990], [600, 880], [640, 770], [655, 650], [600, 540], [640, 420], [610, 300], [520, 215], [400, 178], [280, 196], [175, 250], [100, 350], [118, 470], [80, 590], [112, 700], [82, 810], [120, 930], [92, 1040], [170, 1132], [260, 1168]];
// The mine shortcut: leaves the loop on the east side and comes back out on the west, under the mesa.
const CUT = [[600, 540], [500, 585], [400, 560], [300, 600], [200, 585], [118, 470]];
const STEP = 70;

/** Points every `step` along a polyline (open), not including the last point. */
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

// Space kinds. "Good" kinds put you on the blue side for team mini games; "bad" ones on the red side.
export const KINDS = {
  start: { label: 'Academy gate', good: true },
  blue: { label: 'Nugget', good: true },
  red: { label: 'Snakebite', good: false },
  event: { label: 'Bulletin', good: false },
  lucky: { label: "Calhoun's wheel", good: true },
  shop: { label: 'General store', good: true },
};

// Hand-tuned pattern for the loop (index 0 is the gate) and the shortcut.
const LOOP_KINDS = 'S b b e b r b l b b e b s b r b b l e b b r b e b b s b l b r b e b b r b l b b e b r b l b b'.split(' ');
const CUT_KINDS = 'r e l r e'.split(' ');
const MAP = { S: 'start', b: 'blue', r: 'red', e: 'event', l: 'lucky', s: 'shop' };

function build() {
  const loopPts = sample(LOOP, STEP, true);
  const spaces = loopPts.map(([x, y], i) => ({ id: i, x, y, kind: (i && LOOP_KINDS[i] === 'S') ? 'blue' : MAP[LOOP_KINDS[i]] || 'blue', next: [(i + 1) % loopPts.length], route: 'loop' }));
  spaces[0].kind = 'start';
  const near = ([x, y]) => spaces.reduce((b, s) => (Math.hypot(s.x - x, s.y - y) < Math.hypot(b.x - x, b.y - y) ? s : b), spaces[0]);
  const fork = near(CUT[0]), join = near(CUT[CUT.length - 1]);
  const mid = sample(CUT, STEP, false).slice(1);
  const ids = mid.map(([x, y], k) => { const id = spaces.length; spaces.push({ id, x, y, kind: MAP[CUT_KINDS[k % CUT_KINDS.length]] || 'red', next: [], route: 'mine' }); return id; });
  ids.forEach((id, k) => { spaces[id].next = [k + 1 < ids.length ? ids[k + 1] : join.id]; });
  fork.next = [fork.next[0], ids[0]]; fork.fork = true;
  if (fork.kind !== 'blue') fork.kind = 'blue';
  // Where the Gold Buckle may sit: plain blue spaces spread around the map, never on the shortcut or the gate.
  const blues = spaces.filter((s) => s.route === 'loop' && s.kind === 'blue' && !s.fork && s.id > 2);
  const buckleSpots = [0.08, 0.27, 0.45, 0.62, 0.8, 0.94].map((f) => blues[Math.min(blues.length - 1, Math.floor(f * blues.length))].id);
  const prev = spaces.map(() => []);
  for (const s of spaces) for (const n of s.next) prev[n].push(s.id);
  return { id: 'gulch', name: 'Dead Bug Gulch', w: W, h: H, start: 0, fork: fork.id, join: join.id, spaces, buckleSpots: [...new Set(buckleSpots)], prev };
}

export const BOARD = build();
export const spaceAt = (id) => BOARD.spaces[id];
/** Landmarks for the art (and for event copy): where each building sits on the map. */
export const LANDMARKS = {
  academy: { x: 360, y: 1235, label: "Buffalo Bill's Academy" },
  saloon: { x: 250, y: 930, label: 'The Rusty Spur' },
  barn: { x: 470, y: 900, label: 'The Barn' },
  mine: { x: 360, y: 470, label: 'Acid Mines' },
  mesa: { x: 360, y: 300, label: 'Squatch Mesa' },
  river: { y: 735 },
};
