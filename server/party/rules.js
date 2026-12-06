// Hoedown rules: the board game itself, with no money and no clock. Pure and deterministic: every random thing comes
// from g.rng (a 32-bit seed kept in the state), so a test, a replay or a restart gets the same game. The service
// (index.js) owns seats, deadlines, CPU timing and all real money; this file only ever moves nuggets and buckles,
// which are board points that exist inside one game.
//
// A round: every seat takes a turn (use an item, roll, walk, land), then everyone plays the same mini game. Each turn
// leaves a list of events (roll, step, land…) in g.feed so the browser can animate what happened while you were away.
import { BOARD, KINDS } from './board.js';

const gateOpen = (g, id) => { const sp = BOARD.spaces[id]; return !sp.needs || (g.gates?.[sp.needs] ?? true); };
/** Where you can go from a space right now (a flooded bridge is off the menu). */
export function exits(g, id) { const n = BOARD.spaces[id].next.filter((to) => gateOpen(g, to)); return n.length ? n : [BOARD.spaces[id].next[0]]; }
import { MINIGAMES, MG, cleanScore } from './minigames.js';

export const START_NUGGETS = 10;
export const BUCKLE_PRICE = 20;
export const MAX_ITEMS = 3;
export const SPACE_NUGGETS = { blue: 3, red: -3 };
export const LAST_CALL = 3;               // the last 3 rounds: blue and red spaces count double
export const MG_PRIZE = { ffa: [10, 5, 2], team: 10, tie: 3 };
export const TRAP_TOLL = 10;
export const FEED_KEEP = 60;

export const ITEMS = {
  dice2: { name: 'Snake Eyes', desc: 'Roll two dice this turn.', price: 6 },
  loaded: { name: 'Loaded Die', desc: 'Pick your roll, 1 to 6.', price: 8 },
  lasso: { name: 'Lasso', desc: 'Swap places with any rival.', price: 10 },
  trap: { name: 'Tumbleweed Trap', desc: `Leave it where you stand. The next rival to stop there pays you ${TRAP_TOLL}.`, price: 5 },
  whistle: { name: "Calhoun's Whistle", desc: 'Hop to the space right before the Gold Buckle.', price: 15 },
};
export const ITEM_IDS = Object.keys(ITEMS);

// The bulletin board ("!" spaces). Copy lives in the browser; the server only applies the effect.
export const EVENTS = ['faun', 'foreman', 'tumbleweed', 'heeshee', 'calhoun', 'stampede', 'acid', 'charity', 'buckle'];
// Calhoun's wheel.
export const WHEEL = ['n5', 'n10', 'item', 'n3', 'n15', 'item', 'n5', 'swap'];
export const BONUSES = [
  { id: 'gunslinger', name: 'Fastest Gun', why: 'most mini game wins' },
  { id: 'richest', name: 'Richest Varmint', why: 'most nuggets held at once' },
  { id: 'trouble', name: 'Trouble Magnet', why: 'most bulletin spaces' },
];

// ------------------------------------------------------------------ randomness
export function rand(g) {
  let a = (g.rng = (g.rng + 0x6d2b79f5) | 0);
  let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (g, n) => Math.floor(rand(g) * n);
const pick = (g, arr) => arr[ri(g, arr.length)];

// ------------------------------------------------------------------ setup
/** A fresh game for `n` seats (2–4). */
export function newGame({ seats, rounds = 10, seed = 1 }) {
  const g = { v: 1, rng: seed | 0 || 1, round: 1, rounds, phase: 'turn', order: [], turnIdx: 0, turn: null, pending: null,
    players: [], bucklePos: null, traps: {}, gates: { bridge: true }, feed: [], seq: 0, mg: null, mgDone: [], played: [], result: null, lastCall: false };
  for (let i = 0; i < seats; i++) g.players.push({ seat: i, nuggets: START_NUGGETS, buckles: 0, items: [], pos: BOARD.start, color: null,
    stats: { peak: START_NUGGETS, mgWins: 0, events: 0, reds: 0, blues: 0, moved: 0, bought: 0 } });
  // Turn order: a roll-off, highest first (ties keep seat order).
  const rolls = g.players.map((p) => ({ seat: p.seat, r: 1 + ri(g, 6) }));
  g.order = [...rolls].sort((a, b) => b.r - a.r || a.seat - b.seat).map((x) => x.seat);
  g.bucklePos = pick(g, BOARD.buckleSpots);
  push(g, { k: 'start', order: g.order, rolls, buckle: g.bucklePos });
  beginTurn(g);
  return g;
}

/** Where everyone stands right now (pos, nuggets, buckles, items) and where the buckle is: lets the browser start an
 *  animation from any point in the feed. */
export function snap(g) { return { pos: g.players.map((p) => p.pos), nug: g.players.map((p) => p.nuggets), buc: g.players.map((p) => p.buckles), items: g.players.map((p) => [...p.items]), bk: g.bucklePos, traps: { ...g.traps }, gates: { bridge: true, ...g.gates } }; }
const SNAP = new Set(['start', 'turn-end', 'mg-result', 'minigame', 'finale']);
function push(g, ev) {
  if (SNAP.has(ev.k)) ev = { ...ev, snap: snap(g) };
  g.seq += 1;
  // `n` in the feed is the event's sequence number; an event's own round number (mini games) moves to `round`.
  const { n, ...rest } = ev;
  g.feed.push({ ...rest, ...(n !== undefined ? { round: n } : {}), n: g.seq });
  if (g.feed.length > FEED_KEEP) g.feed.splice(0, g.feed.length - FEED_KEEP);
  return ev;
}
const P = (g, seat) => g.players[seat];
export const turnSeat = (g) => (g.phase === 'turn' ? g.order[g.turnIdx] : null);

function beginTurn(g) {
  g.turn = { seat: g.order[g.turnIdx], used: null, dice: 1, fixed: null, rolled: false };
  g.pending = null;
}

function addNuggets(g, seat, d, why) {
  const p = P(g, seat), before = p.nuggets;
  p.nuggets = Math.max(0, p.nuggets + d);
  p.stats.peak = Math.max(p.stats.peak, p.nuggets);
  return p.nuggets - before; // what actually moved (never below zero)
}

// ------------------------------------------------------------------ the turn
function need(g, seat, stage) {
  if (g.phase !== 'turn') throw new RuleError('It is mini game time.');
  if (turnSeat(g) !== seat) throw new RuleError('Not your turn.');
  if (stage === 'pre' && (g.turn.rolled || g.pending)) throw new RuleError('You already rolled.');
  if (stage === 'pending' && !g.pending) throw new RuleError('Nothing to decide.');
}
export class RuleError extends Error { constructor(m) { super(m); this.status = 409; } }

/** Use one item before rolling. `arg`: the target seat for the lasso, the number for the loaded die. */
export function useItem(g, seat, itemId, arg) {
  need(g, seat, 'pre');
  const p = P(g, seat);
  if (g.turn.used) throw new RuleError('One item per turn.');
  const idx = p.items.indexOf(itemId);
  if (idx < 0) throw new RuleError('You do not have that.');
  const ev = { k: 'item', seat, item: itemId };
  if (itemId === 'dice2') g.turn.dice = 2;
  else if (itemId === 'loaded') {
    const n = Math.floor(Number(arg));
    if (!(n >= 1 && n <= 6)) throw new RuleError('Pick a number from 1 to 6.');
    g.turn.fixed = n; ev.pick = n;
  } else if (itemId === 'lasso') {
    const t = Math.floor(Number(arg));
    if (!(t >= 0 && t < g.players.length) || t === seat) throw new RuleError('Pick a rival to lasso.');
    const a = P(g, seat).pos; P(g, seat).pos = P(g, t).pos; P(g, t).pos = a;
    ev.target = t; ev.from = a; ev.to = P(g, seat).pos;
  } else if (itemId === 'trap') {
    g.traps[p.pos] = seat; ev.at = p.pos;
  } else if (itemId === 'whistle') {
    const before = BOARD.prev[g.bucklePos].find((id) => BOARD.spaces[id].route === 'loop') ?? BOARD.prev[g.bucklePos][0];
    ev.from = p.pos; p.pos = before; ev.to = before;
  }
  p.items.splice(idx, 1);
  g.turn.used = itemId;
  push(g, ev);
  return ev;
}

/** Roll and walk. Returns the dice. The walk may stop for a decision (a fork, the buckle, the store). */
export function roll(g, seat) {
  need(g, seat, 'pre');
  const dice = g.turn.fixed ? [g.turn.fixed] : Array.from({ length: g.turn.dice }, () => 1 + ri(g, 6));
  g.turn.rolled = true;
  const steps = dice.reduce((a, b) => a + b, 0);
  push(g, { k: 'roll', seat, dice, loaded: !!g.turn.fixed });
  walk(g, seat, steps, null);
  return dice;
}

function walk(g, seat, left, chosen) {
  const p = P(g, seat);
  while (left > 0) {
    const opts = exits(g, p.pos);
    let to = opts[0];
    if (opts.length > 1) {
      if (chosen == null) { g.pending = { kind: 'fork', seat, left, options: [...opts] }; push(g, { k: 'fork', seat, at: p.pos, options: [...opts] }); return; }
      to = chosen; chosen = null;
    } else if (BOARD.spaces[p.pos].next.length > opts.length) push(g, { k: 'gate-shut', seat, at: p.pos, gate: 'bridge' });
    p.pos = to; left -= 1; p.stats.moved += 1;
    push(g, { k: 'step', seat, to, left });
    if (p.pos === g.bucklePos) {
      if (p.nuggets >= BUCKLE_PRICE) { g.pending = { kind: 'buckle', seat, left, price: BUCKLE_PRICE }; push(g, { k: 'buckle-offer', seat, at: p.pos, price: BUCKLE_PRICE }); return; }
      push(g, { k: 'buckle-broke', seat, at: p.pos, price: BUCKLE_PRICE });
    }
  }
  land(g, seat);
}

/** Answer whatever the walk stopped for. fork: a space id. buckle: true/false. shop: an item id or null. */
export function decide(g, seat, choice) {
  need(g, seat, 'pending');
  const d = g.pending;
  if (d.seat !== seat) throw new RuleError('Not your call.');
  if (d.kind === 'fork') {
    const to = Number(choice);
    if (!d.options.includes(to)) throw new RuleError('Pick a path.');
    g.pending = null; push(g, { k: 'fork-pick', seat, to });
    return walk(g, seat, d.left, to);
  }
  if (d.kind === 'buckle') {
    g.pending = null;
    if (choice === true || choice === 'buy') {
      const p = P(g, seat);
      addNuggets(g, seat, -d.price); p.buckles += 1; p.stats.bought += 1;
      const from = g.bucklePos;
      g.bucklePos = pick(g, BOARD.buckleSpots.filter((s) => s !== from));
      push(g, { k: 'buckle', seat, at: from, price: d.price, next: g.bucklePos });
    } else push(g, { k: 'buckle-pass', seat });
    return walk(g, seat, d.left, null);
  }
  if (d.kind === 'shop') {
    g.pending = null;
    if (choice) {
      const it = ITEMS[choice];
      if (!it || !d.offers.includes(choice)) throw new RuleError('The store does not carry that.');
      const p = P(g, seat);
      if (p.nuggets < it.price) throw new RuleError('Not enough nuggets.');
      if (p.items.length >= MAX_ITEMS) throw new RuleError(`Your saddlebag holds ${MAX_ITEMS}.`);
      addNuggets(g, seat, -it.price); p.items.push(choice);
      push(g, { k: 'bought', seat, item: choice, price: it.price });
    } else push(g, { k: 'shop-leave', seat });
    return endTurn(g);
  }
  throw new RuleError('Nothing to decide.');
}

function land(g, seat) {
  const p = P(g, seat), sp = BOARD.spaces[p.pos], kind = sp.kind;
  p.color = KINDS[kind]?.good === false ? 'red' : 'blue';
  // A rival's tumbleweed trap springs first.
  const owner = g.traps[p.pos];
  if (owner != null && owner !== seat) {
    delete g.traps[p.pos];
    const got = -addNuggets(g, seat, -TRAP_TOLL); addNuggets(g, owner, got);
    push(g, { k: 'trap', seat, owner, at: p.pos, amount: got });
  }
  const mult = g.lastCall ? 2 : 1;
  if (kind === 'blue' || kind === 'start') {
    p.stats.blues += 1;
    const d = addNuggets(g, seat, SPACE_NUGGETS.blue * mult);
    push(g, { k: 'land', seat, at: p.pos, kind, delta: d });
  } else if (kind === 'red') {
    p.stats.reds += 1;
    const d = addNuggets(g, seat, SPACE_NUGGETS.red * mult);
    push(g, { k: 'land', seat, at: p.pos, kind, delta: d });
  } else if (kind === 'event') {
    p.stats.events += 1;
    push(g, { k: 'land', seat, at: p.pos, kind, delta: 0 });
    runEvent(g, seat);
  } else if (kind === 'lucky') {
    push(g, { k: 'land', seat, at: p.pos, kind, delta: 0 });
    spin(g, seat);
  } else if (kind === 'hazard') {
    p.stats.reds += 1;
    push(g, { k: 'land', seat, at: p.pos, kind, delta: 0 });
    hazard(g, seat, sp);
  } else if (kind === 'cart' || kind === 'raft') {
    push(g, { k: 'land', seat, at: p.pos, kind, delta: 0 });
    const from = p.pos; p.pos = sp.ride.to; p.stats.moved += 1;
    push(g, { k: 'ride', seat, from, to: p.pos, via: sp.ride.via });
  } else if (kind === 'shop') {
    push(g, { k: 'land', seat, at: p.pos, kind, delta: 0 });
    const offers = shuffle(g, [...ITEM_IDS]).slice(0, 3);
    const cheapest = Math.min(...offers.map((o) => ITEMS[o].price));
    if (p.items.length < MAX_ITEMS && p.nuggets >= cheapest) { g.pending = { kind: 'shop', seat, offers }; push(g, { k: 'shop', seat, offers }); return; }
    push(g, { k: 'shop-skip', seat, why: p.items.length >= MAX_ITEMS ? 'full' : 'broke' });
  }
  endTurn(g);
}

/** A hazard space: what it does depends on the zone. Stampede (canyon): trampled for 5 and shoved back 2. Flash
 * flood (river): washed for 3 and the bridge floods shut. Heeshee (mine, mesa): steals an item, or 5 nuggets. */
function hazard(g, seat, sp) {
  const p = P(g, seat), id = sp.hazard || 'stampede', ev = { k: 'hazard', seat, at: p.pos, id, zone: sp.zone };
  const mult = g.lastCall ? 2 : 1;
  if (id === 'stampede') {
    ev.delta = addNuggets(g, seat, -5 * mult);
    let pos = p.pos; const path = [];
    for (let i = 0; i < 2; i++) { pos = BOARD.prev[pos].find((x) => BOARD.spaces[x].route === BOARD.spaces[pos].route) ?? BOARD.prev[pos][0]; path.push(pos); }
    p.pos = pos; ev.path = path;
  } else if (id === 'flood') {
    ev.delta = addNuggets(g, seat, -3 * mult);
    if (!g.gates) g.gates = { bridge: true };
    if (g.gates.bridge !== false) { g.gates.bridge = false; ev.bridge = false; }
  } else {
    if (p.items.length) { const i = ri(g, p.items.length); ev.item = p.items.splice(i, 1)[0]; } else ev.delta = addNuggets(g, seat, -5 * mult);
  }
  push(g, ev);
}

function shuffle(g, a) { for (let i = a.length - 1; i > 0; i--) { const j = ri(g, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function runEvent(g, seat) {
  const id = pick(g, EVENTS), p = P(g, seat), ev = { k: 'event', seat, id };
  const rivals = g.players.filter((q) => q.seat !== seat);
  if (id === 'faun') ev.delta = addNuggets(g, seat, 8);
  else if (id === 'foreman') {
    ev.delta = addNuggets(g, seat, -6);
    // The foreman's crew rebuilds a flooded bridge (you paid for the lumber).
    if (g.gates && g.gates.bridge === false) { g.gates.bridge = true; ev.bridge = true; }
  }
  else if (id === 'tumbleweed') {
    let pos = p.pos; const path = [];
    for (let i = 0; i < 3; i++) { pos = BOARD.spaces[pos].next[0]; path.push(pos); }
    p.pos = pos; ev.path = path;
  } else if (id === 'heeshee') {
    if (p.items.length) { const i = ri(g, p.items.length); ev.item = p.items.splice(i, 1)[0]; } else ev.delta = addNuggets(g, seat, -5);
  } else if (id === 'calhoun') {
    ev.from = {}; let total = 0;
    for (const q of rivals) { const got = -addNuggets(g, q.seat, -3); ev.from[q.seat] = got; total += got; }
    ev.delta = addNuggets(g, seat, total);
  } else if (id === 'stampede') {
    ev.moved = {};
    for (const q of rivals) { let pos = q.pos; for (let i = 0; i < 2; i++) pos = BOARD.prev[pos].find((x) => BOARD.spaces[x].route === BOARD.spaces[pos].route) ?? BOARD.prev[pos][0]; ev.moved[q.seat] = { from: q.pos, to: pos }; q.pos = pos; }
  } else if (id === 'acid') ev.delta = addNuggets(g, seat, -Math.floor(p.nuggets / 4));
  else if (id === 'charity') {
    const poor = [...g.players].sort((a, b) => a.nuggets - b.nuggets || a.seat - b.seat)[0];
    ev.to = poor.seat; ev.delta = addNuggets(g, poor.seat, 10);
  } else if (id === 'buckle') {
    const from = g.bucklePos; g.bucklePos = pick(g, BOARD.buckleSpots.filter((s) => s !== from)); ev.from = from; ev.next = g.bucklePos;
  }
  push(g, ev);
}

function spin(g, seat) {
  const slot = ri(g, WHEEL.length), out = WHEEL[slot], p = P(g, seat), ev = { k: 'wheel', seat, slot, out };
  if (out[0] === 'n') ev.delta = addNuggets(g, seat, Number(out.slice(1)));
  else if (out === 'item') { const it = pick(g, ITEM_IDS); if (p.items.length < MAX_ITEMS) { p.items.push(it); ev.item = it; } else ev.delta = addNuggets(g, seat, ITEMS[it].price); }
  else if (out === 'swap') {
    const rich = [...g.players].filter((q) => q.seat !== seat).sort((a, b) => b.nuggets - a.nuggets || a.seat - b.seat)[0];
    if (rich && rich.nuggets > p.nuggets) { const a = p.nuggets; p.nuggets = rich.nuggets; rich.nuggets = a; p.stats.peak = Math.max(p.stats.peak, p.nuggets); ev.with = rich.seat; }
    else ev.delta = addNuggets(g, seat, 5);
  }
  push(g, ev);
}

function endTurn(g) {
  push(g, { k: 'turn-end', seat: g.turn.seat });
  g.turn = null; g.pending = null;
  g.turnIdx += 1;
  if (g.turnIdx < g.order.length) return beginTurn(g);
  startMinigame(g);
}

// ------------------------------------------------------------------ mini games
/** Who plays with whom: by the colour of the space each player last landed on (4 players only). */
export function teamsFor(g) {
  const n = g.players.length;
  if (n < 4) return { mode: 'ffa', teams: g.players.map((p) => [p.seat]) };
  const blue = g.players.filter((p) => p.color !== 'red').map((p) => p.seat), red = g.players.filter((p) => p.color === 'red').map((p) => p.seat);
  if (blue.length === 2) return { mode: '2v2', teams: [blue, red] };
  if (blue.length === 1) return { mode: '1v3', teams: [blue, red] };
  if (red.length === 1) return { mode: '1v3', teams: [red, blue] };
  return { mode: 'ffa', teams: g.players.map((p) => [p.seat]) };
}

export function startMinigame(g, force) {
  const fresh = MINIGAMES.filter((m) => !g.played.includes(m.id));
  const pool = fresh.length ? fresh : MINIGAMES;
  const id = force || pick(g, pool).id;
  g.played = fresh.length ? [...g.played, id] : [id];
  const m = MG[id];
  let { mode, teams } = teamsFor(g);
  if (m.ffa || m.boss) { mode = 'ffa'; teams = g.players.map((p) => [p.seat]); }
  g.phase = 'minigame';
  g.mg = { n: g.round, id, mode, teams, seed: 1 + ri(g, 2 ** 30), scores: {} };
  if (id === 'spank') {
    // The birthday kid: whoever has had the fewest birthdays so far (a tie is a coin toss), so it goes round.
    g.bdays ||= {};
    const least = Math.min(...g.players.map((p) => g.bdays[p.seat] || 0));
    const kid = pick(g, g.players.filter((p) => (g.bdays[p.seat] || 0) === least)).seat;
    g.bdays[kid] = (g.bdays[kid] || 0) + 1;
    g.mg.bday = kid;
  }
  if (id === 'vespa') {
    // Two to a Vespa: with four players the table splits into two bikes (driver first, sidecar second); fewer than
    // four and everybody drives with a CPU sidecar. Teammates run the same seeded course on their own devices; the team
    // score is the average of the two (the existing team rule).
    if (g.players.length === 4) {
      const t = teams.length === 2 && teams.every((x) => x.length === 2) ? teams : [[g.players[0].seat, g.players[1].seat], [g.players[2].seat, g.players[3].seat]];
      g.mg.mode = '2v2'; g.mg.teams = t; g.mg.vroles = {};
      for (const pair of t) { g.mg.vroles[pair[0]] = 'driver'; g.mg.vroles[pair[1]] = 'sidecar'; }
    } else { g.mg.mode = 'ffa'; g.mg.teams = g.players.map((p) => [p.seat]); g.mg.vroles = {}; for (const p of g.players) g.mg.vroles[p.seat] = 'driver'; }
  }
  if (id === 'holly') { const b = g.players.find((p) => p.cast === 'breiden'); g.mg.breiden = b ? b.seat : null; }
  if (id === 'keetch') {
    // Everybody vs Connor. Connor at the table plays Connor (team B, alone); otherwise he's a CPU boss and the whole
    // table is the posse (pick 1 on the bet slip is the boss).
    const c = g.players.find((p) => p.cast === 'connor');
    if (c && g.players.length >= 2) { g.mg.mode = 'boss'; g.mg.teams = [g.players.filter((p) => p !== c).map((p) => p.seat), [c.seat]]; g.mg.connor = c.seat; }
    else { g.mg.mode = 'boss'; g.mg.teams = [g.players.map((p) => p.seat)]; g.mg.connor = null; g.mg.bossCpu = true; }
  }
  const extra = {}; for (const k of ['bday', 'breiden', 'connor', 'bossCpu', 'vroles']) if (g.mg[k] !== undefined) extra[k] = g.mg[k];
  push(g, { k: 'minigame', n: g.round, id, mode: g.mg.mode, teams: g.mg.teams, ...extra });
}

/** The posse's chance of beating Connor: 60% when both sides play like a decent friend, nudged by how well they
 *  actually played (each side's score against the game's usual spread), never below 45% or above 75%. */
export const KEETCH_BASE = 0.6;
export function keetchOdds(id, posseScores, connorScore = null) {
  const [mean, sd] = MG[id].cpu;
  const z = (v) => (v - mean) / sd;
  const team = posseScores.length ? posseScores.reduce((a, b) => a + b, 0) / posseScores.length : mean;
  const skill = 0.05 * (z(team) - (connorScore == null ? 0 : z(connorScore)));
  return Math.max(0.45, Math.min(0.75, KEETCH_BASE + skill));
}

/** One player's score for this round's game. Once each. */
export function submitScore(g, seat, score) {
  if (g.phase !== 'minigame' || !g.mg) throw new RuleError('No mini game right now.');
  if (g.mg.scores[seat] !== undefined) throw new RuleError('You already played this one.');
  const s = cleanScore(g.mg.id, score);
  if (s === null) throw new RuleError('That score does not add up.');
  g.mg.scores[seat] = s;
  return s;
}

/** A CPU's score: drawn from the game's spread, same every time for the same game and seat. */
export function cpuScore(g, seat) {
  const m = MG[g.mg.id], [mean, sd] = m.cpu;
  let h = (g.mg.seed ^ Math.imul(seat + 1, 0x9e3779b1)) >>> 0;
  const r = () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const z = (r() + r() + r() - 1.5) * 2; // ~ normal-ish in [-3, 3]
  return Math.max(0, Math.min(m.max, Math.round(mean + z * sd)));
}

/** Rank the teams (higher average first), hand out nuggets, and move on. Missing scores count as zero. */
export function finishMinigame(g, fill = {}) {
  if (g.phase !== 'minigame') throw new RuleError('No mini game to finish.');
  const mg = g.mg;
  for (const p of g.players) if (mg.scores[p.seat] === undefined) mg.scores[p.seat] = fill[p.seat] ?? 0;
  const teamScores = mg.teams.map((t) => t.reduce((a, s) => a + mg.scores[s], 0) / t.length);
  const order = teamScores.map((v, i) => i).sort((a, b) => teamScores[b] - teamScores[a]);
  let rankOf = teamScores.map((v) => 1 + teamScores.filter((x) => x > v).length);
  const awards = {};
  let winTeams = order.filter((i) => rankOf[i] === 1);
  let story = null;
  const allZero = teamScores.every((v) => v === 0);
  if (mg.id === 'spank') {
    // Birthday Spankings: the kid escapes by outlasting the best paddle (kid's score ≥ the best swatter's). Escaped:
    // kid first, then the paddles by swats. Caught: the paddles by swats, the kid last.
    const kidI = mg.teams.findIndex((t) => t[0] === mg.bday);
    const best = Math.max(0, ...teamScores.filter((v, i) => i !== kidI));
    const escaped = teamScores[kidI] >= best && !allZero;
    rankOf = teamScores.map((v, i) => {
      if (i === kidI) return escaped ? 1 : teamScores.length;
      return (escaped ? 2 : 1) + teamScores.filter((x, j) => j !== kidI && x > v).length;
    });
    winTeams = allZero ? [] : rankOf.map((r, i) => (r === 1 ? i : -1)).filter((i) => i >= 0);
    mg.teams.forEach((t, i) => { awards[t[0]] = allZero ? 0 : MG_PRIZE.ffa[rankOf[i] - 1] || 0; });
    story = { kind: 'spank', bday: mg.bday, escaped };
  } else if (mg.id === 'holly') {
    // Shoot Your Shot: Holly walks off on everybody. Unless Breiden is here: he gets the guitar and the win. Nobody can
    // bet on it (the ending is written in advance); the board payout is the winner's prize for Breiden, nothing else.
    const b = mg.breiden ?? null;
    rankOf = mg.teams.map((t) => (b == null ? teamScores.length : t[0] === b ? 1 : 2));
    winTeams = b == null ? [] : [mg.teams.findIndex((t) => t[0] === b)];
    mg.teams.forEach((t) => { awards[t[0]] = t[0] === b ? MG_PRIZE.ffa[0] : 0; });
    story = { kind: 'holly', breiden: b, ending: ri(g, 6) };
  } else if (mg.id === 'keetch') {
    // Keetch Ball: one server-side roll (never sent anywhere before it happens) at the posse's odds.
    const posse = mg.teams[0].map((s) => mg.scores[s]);
    const odds = keetchOdds(mg.id, posse, mg.connor == null ? null : mg.scores[mg.connor]);
    const posseWins = rand(g) < odds;
    winTeams = [posseWins ? 0 : 1];
    rankOf = mg.bossCpu ? [posseWins ? 1 : 2] : [posseWins ? 1 : 2, posseWins ? 2 : 1];
    for (const s of mg.teams[0]) awards[s] = posseWins ? MG_PRIZE.team : 0;
    if (!mg.bossCpu) awards[mg.connor] = posseWins ? 0 : MG_PRIZE.team;
    story = { kind: 'keetch', connor: mg.connor ?? null, bossCpu: !!mg.bossCpu, odds: Math.round(odds * 1000) / 1000, posseWins };
  } else if (mg.mode === 'ffa') {
    mg.teams.forEach((t, i) => { const prize = MG_PRIZE.ffa[rankOf[i] - 1] || 0; for (const s of t) awards[s] = prize; });
    if (allZero) { winTeams = []; for (const k of Object.keys(awards)) awards[k] = 0; }
  } else {
    const tie = winTeams.length > 1;
    mg.teams.forEach((t, i) => { for (const s of t) awards[s] = rankOf[i] === 1 ? (tie ? MG_PRIZE.tie : MG_PRIZE.team) : 0; });
    if (tie) winTeams = [];
  }
  for (const [s, a] of Object.entries(awards)) if (a) addNuggets(g, Number(s), a);
  const winners = winTeams.flatMap((i) => mg.teams[i] || []);
  for (const s of winners) P(g, s).stats.mgWins += 1;
  const result = { n: mg.n, id: mg.id, mode: mg.mode, teams: mg.teams, scores: { ...mg.scores }, teamScores, ranks: rankOf, winTeams, winners, awards, ...(story ? { story } : {}) };
  g.mgDone.push(result);
  if (g.mgDone.length > 30) g.mgDone.shift();
  push(g, { k: 'mg-result', ...result });
  g.mg = null;
  g.round += 1;
  if (g.round > g.rounds) { finale(g); return result; }
  g.phase = 'turn'; g.turnIdx = 0;
  if (!g.lastCall && g.rounds - g.round + 1 <= LAST_CALL) { g.lastCall = true; push(g, { k: 'last-call', rounds: g.rounds - g.round + 1 }); }
  beginTurn(g);
  return result;
}

// ------------------------------------------------------------------ the end
export function finale(g) {
  g.phase = 'done'; g.turn = null; g.pending = null;
  const stat = { gunslinger: (p) => p.stats.mgWins, richest: (p) => p.stats.peak, trouble: (p) => p.stats.events };
  const bonuses = BONUSES.map((b) => {
    const best = Math.max(...g.players.map(stat[b.id]));
    const seats = best > 0 ? g.players.filter((p) => stat[b.id](p) === best).map((p) => p.seat) : [];
    for (const s of seats) P(g, s).buckles += 1;
    return { id: b.id, seats, value: best };
  });
  const standings = ranking(g);
  g.result = { bonuses, standings };
  push(g, { k: 'finale', bonuses, standings });
  return g.result;
}

/** Buckles, then nuggets. Ties share a place (1, 1, 3). */
export function ranking(g) {
  const key = (p) => p.buckles * 100000 + p.nuggets;
  return g.players.map((p) => ({ seat: p.seat, buckles: p.buckles, nuggets: p.nuggets, place: 1 + g.players.filter((q) => key(q) > key(p)).length }))
    .sort((a, b) => a.place - b.place || a.seat - b.seat);
}

// ------------------------------------------------------------------ autopilot (CPUs and anyone out of time)
/**
 * Do the rest of this seat's turn. A CPU plays it the simple way: an item if one helps, roll, take the buckle, browse
 * cheap. `plain` is what happens to a person whose clock ran out: no items spent, roll, stay on the main road, take the
 * buckle if they can afford it (never worse than walking past it), leave the store without buying.
 */
export function autoTurn(g, seat, { plain = false } = {}) {
  let guard = 0;
  while (g.phase === 'turn' && turnSeat(g) === seat && guard++ < 50) {
    if (!g.turn.rolled && !g.pending) {
      const p = P(g, seat);
      if (!plain && !g.turn.used && p.items.length) {
        const it = p.items[0];
        try {
          if (it === 'lasso') { const lead = [...g.players].filter((q) => q.seat !== seat).sort((a, b) => b.buckles - a.buckles || b.nuggets - a.nuggets)[0]; useItem(g, seat, it, lead.seat); }
          else if (it === 'loaded') useItem(g, seat, it, 1 + ri(g, 6));
          else if (it === 'whistle') { if (p.nuggets >= BUCKLE_PRICE) useItem(g, seat, it); }
          else useItem(g, seat, it);
        } catch { /* keep it */ }
      }
      roll(g, seat);
    } else if (g.pending) {
      const d = g.pending;
      if (d.kind === 'fork') decide(g, seat, plain ? d.options[0] : d.options[ri(g, d.options.length)]);
      else if (d.kind === 'buckle') decide(g, seat, true);
      else if (d.kind === 'shop' && plain) decide(g, seat, null);
      else if (d.kind === 'shop') { const p = P(g, seat); const ok = d.offers.filter((o) => ITEMS[o].price <= p.nuggets - 5); decide(g, seat, ok.length && rand(g) < 0.6 ? ok[0] : null); }
    } else break;
  }
}

/** A practice run vs three CPU cousins: your score at seat 0, the cousins' CPU scores at 1-3, settled exactly the way a
 *  board round settles (birthday kid, Holly, Keetch's roll and all). Nothing is saved, paid or counted. */
export function practiceResult(id, myScore, { seed = 1, kid = null, breiden = false, connor = false } = {}) {
  const g = newGame({ seats: 4, rounds: 10, seed: seed | 0 || 1 });
  if (breiden) g.players[0].cast = 'breiden';
  if (connor) g.players[0].cast = 'connor';
  startMinigame(g, id);
  if (id === 'spank' && kid != null) g.mg.bday = kid;
  const mine = cleanScore(id, myScore);
  g.mg.scores[0] = mine ?? 0;
  const fill = {}; for (let s = 1; s < 4; s++) fill[s] = cpuScore(g, s);
  return finishMinigame(g, fill);
}
