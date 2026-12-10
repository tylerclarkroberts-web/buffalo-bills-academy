// Party mode (local board-game stub): pure rules, no server, no network, no saved player data.
// Everything here is plain data in and plain data out, so Node's test runner can import it directly and a later
// online phase can run the same functions on the server. Randomness is a seeded 32-bit generator kept in the state
// (g.seed), so replaying the same seed gives the same dice.
//
// In-game "coins" are board points for one game only. They are NOT the site's play money, bankroll, credits or ledger,
// and nothing here reads or writes them.
//
// A round: every seat rolls once and walks, in seat order. When the last seat has moved, the round ends and the
// "between rounds" minigame slot opens (a placeholder in the stub). After the last round, the game is over.

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
export const ROUND_CHOICES = [3, 5, 10];
export const START_COINS = 10;
export const GOLDEN_PRICE = 20;        // coins for one Golden Bug
export const COIN_SPACE = 3;
export const BAD_SPACE = 3;            // coins lost on a red space
export const EVENT_BONUS = 5;
export const LOG_KEEP = 40;

// Playable characters: the existing Academy roster plus the barn's bugs. `color` is the placeholder token colour;
// there is no art in the stub on purpose (no private art, no portraits).
export const CHARACTERS = [
  { id: 'guntrad', name: 'Guntrad', color: '#e0b43c' },
  { id: 'the-foreman', name: 'The Foreman', color: '#c8602a' },
  { id: 'ratjar', name: 'Ratjar', color: '#8a8f5a' },
  { id: 'nosferstu', name: 'Nosferstu', color: '#6d4aa8' },
  { id: 'heeshee-mazode', name: 'Heeshee Mazode', color: '#3f9a8c' },
  { id: 'joe-herkimer', name: 'Joe Herkimer', color: '#3d63c9' },
  { id: 'pit-boss-guntrad', name: 'Pit Boss Guntrad', color: '#b8323c' },
  { id: 'barn-bug', name: 'Your barn bug', color: '#5aa83f' },
];

// Space kinds on the loop.
export const SPACE_KINDS = {
  start: { label: 'Start', short: 'S', color: '#f4efe6' },
  coin: { label: `+${COIN_SPACE} coins`, short: '+', color: '#4f8fe0' },
  bad: { label: `-${BAD_SPACE} coins`, short: '-', color: '#d0504a' },
  event: { label: 'Event', short: '!', color: '#4caf6a' },
  item: { label: 'Item', short: 'I', color: '#e08a2e' },
  golden: { label: 'Golden Bug', short: '★', color: '#f2c230' },
};

// One loop of 24 spaces on an ellipse, in walking order, clockwise from the start at the top.
const LOOP_KINDS = ['start', 'coin', 'coin', 'event', 'coin', 'bad', 'coin', 'item',
  'coin', 'bad', 'event', 'coin', 'coin', 'item', 'bad', 'coin',
  'event', 'coin', 'bad', 'coin', 'item', 'coin', 'event', 'bad'];

export function buildBoard({ cx = 500, cy = 320, rx = 400, ry = 230 } = {}) {
  const n = LOOP_KINDS.length;
  return LOOP_KINDS.map((kind, id) => {
    const a = -Math.PI / 2 + (id / n) * Math.PI * 2;
    return { id, kind, x: Math.round(cx + Math.cos(a) * rx), y: Math.round(cy + Math.sin(a) * ry) };
  });
}
export const BOARD = buildBoard();
// Where the Golden Bug can sit: not the start, and spread around the loop.
export const GOLDEN_SPOTS = [4, 8, 12, 16, 20];

// ---------------------------------------------------------------- seeded random
function nextRand(g) {
  let s = (g.seed + 0x6d2b79f5) | 0;
  g.seed = s;
  s = Math.imul(s ^ (s >>> 15), s | 1);
  s ^= s + Math.imul(s ^ (s >>> 7), s | 61);
  return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
}
export const rollDie = (g) => 1 + Math.floor(nextRand(g) * 6);

const clampCoins = (n) => Math.max(0, n);
const log = (g, text) => { g.log.push(text); if (g.log.length > LOG_KEEP) g.log.splice(0, g.log.length - LOG_KEEP); };
// Seat number in front of the name, so two seats with the same character still read apart in the log.
const who = (p) => `P${p.seat + 1} ${p.name}`;

// ---------------------------------------------------------------- setup
/**
 * seats: [{ character }] with 2 to 4 entries. rounds: 3, 5 or 10.
 * Returns a fresh game in phase 'roll'.
 */
export function createGame({ seats, rounds = 5, seed = Date.now() >>> 0 } = {}) {
  const list = Array.isArray(seats) ? seats.slice(0, MAX_PLAYERS) : [];
  if (list.length < MIN_PLAYERS) throw new Error(`Party mode needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players`);
  const g = {
    v: 1,
    seed: seed >>> 0,
    board: BOARD,
    rounds: ROUND_CHOICES.includes(rounds) ? rounds : 5,
    round: 1,
    turn: 0,
    phase: 'roll',            // 'roll' -> 'moved' (show what the space did) -> next turn; 'minigame'; 'over'
    lastRoll: null,
    goldenAt: GOLDEN_SPOTS[0],
    players: list.map((s, i) => {
      const c = CHARACTERS.find((x) => x.id === s?.character) || CHARACTERS[i % CHARACTERS.length];
      return { seat: i, character: c.id, name: c.name, color: c.color, pos: 0, coins: START_COINS, golden: 0, items: 0 };
    }),
    log: [],
  };
  g.goldenAt = GOLDEN_SPOTS[Math.floor(nextRand(g) * GOLDEN_SPOTS.length)];
  log(g, `${g.players.length} players, ${g.rounds} rounds. ${who(g.players[0])} rolls first.`);
  return g;
}

export const currentPlayer = (g) => g.players[g.turn];

/** The space a player lands on after walking `steps` from `pos` (the loop wraps). */
export function landingOf(g, pos, steps) {
  let at = pos;
  const passed = [];
  for (let i = 0; i < steps; i++) { at = (at + 1) % g.board.length; passed.push(at); }
  return { at, passed };
}

// ---------------------------------------------------------------- a turn
/** The current seat rolls, walks, and lands. Returns a new state in phase 'moved'. */
export function roll(g0) {
  if (g0.phase !== 'roll') return g0;
  const g = structuredClone(g0);
  const p = currentPlayer(g);
  const die = rollDie(g);
  const { at, passed } = landingOf(g, p.pos, die);
  g.lastRoll = { seat: p.seat, die, from: p.pos, path: passed };
  p.pos = at;
  log(g, `${who(p)} rolled a ${die}.`);
  // Passing the Golden Bug's space is not enough; you have to stop on it (open question, see the design doc).
  land(g, p, g.board[at]);
  g.phase = 'moved';
  return g;
}

function land(g, p, space) {
  const kind = space.id === g.goldenAt ? 'golden' : space.kind;
  switch (kind) {
    case 'coin': p.coins += COIN_SPACE; log(g, `${who(p)} found ${COIN_SPACE} coins.`); break;
    case 'bad': { const lost = Math.min(BAD_SPACE, p.coins); p.coins = clampCoins(p.coins - BAD_SPACE); log(g, lost ? `${who(p)} dropped ${lost} coins down a mine shaft.` : `${who(p)} had no coins to drop.`); break; }
    case 'event': eventFor(g, p); break;
    case 'item': p.items += 1; log(g, `${who(p)} picked up an item (${p.items} held). Items do nothing yet.`); break;
    case 'golden':
      if (p.coins >= GOLDEN_PRICE) {
        p.coins -= GOLDEN_PRICE; p.golden += 1;
        log(g, `${who(p)} bought a Golden Bug for ${GOLDEN_PRICE} coins!`);
        moveGolden(g);
      } else log(g, `${who(p)} reached the Golden Bug but only has ${p.coins} coins (it costs ${GOLDEN_PRICE}).`);
      break;
    default: log(g, `${who(p)} is back at the start. Nothing happens here.`);
  }
}

const EVENTS = [
  (g, p) => { p.coins += EVENT_BONUS; log(g, `Event: the faun hands ${who(p)} ${EVENT_BONUS} coins. No explanation.`); },
  (g, p) => { const lost = Math.min(2, p.coins); p.coins -= lost; log(g, `Event: the Foreman fines ${who(p)} ${lost} coins for "posture".`); },
  (g, p) => { const others = g.players.filter((o) => o.seat !== p.seat && o.coins > 0); if (!others.length) { log(g, 'Event: Ratjar checked everyone\'s pockets. Empty.'); return; } const o = others[Math.floor(nextRand(g) * others.length)]; o.coins -= 1; p.coins += 1; log(g, `Event: Ratjar lifts a coin from ${who(o)} and gives it to ${who(p)}.`); },
];
function eventFor(g, p) { EVENTS[Math.floor(nextRand(g) * EVENTS.length)](g, p); }

function moveGolden(g) {
  const others = GOLDEN_SPOTS.filter((id) => id !== g.goldenAt);
  g.goldenAt = others[Math.floor(nextRand(g) * others.length)];
  log(g, `The Golden Bug scuttles off to space ${g.goldenAt}.`);
}

/**
 * Turn rotation. After the current seat has moved: hand the die to the next seat. After the last seat, the round is
 * over and the minigame slot opens; after the last round's minigame, the game ends.
 */
export function endTurn(g0) {
  if (g0.phase !== 'moved') return g0;
  const g = structuredClone(g0);
  g.lastRoll = null;
  if (g.turn < g.players.length - 1) {
    g.turn += 1;
    g.phase = 'roll';
    log(g, `${who(currentPlayer(g))}'s turn.`);
    return g;
  }
  g.turn = 0;
  if (g.round >= g.rounds) { g.phase = 'over'; log(g, 'Last round done.'); return g; }
  g.phase = 'minigame';
  log(g, `Round ${g.round} is over. Mini game time.`);
  return g;
}

/** Leave the between-rounds minigame slot and start the next round with seat 0. */
export function finishMinigame(g0, result = null) {
  if (g0.phase !== 'minigame') return g0;
  const g = structuredClone(g0);
  if (result?.coins) for (const [seat, n] of Object.entries(result.coins)) { const p = g.players[Number(seat)]; if (p) p.coins = clampCoins(p.coins + n); }
  g.round += 1;
  g.turn = 0;
  g.phase = 'roll';
  log(g, `Round ${g.round}. ${who(g.players[0])} rolls first.`);
  return g;
}

/** Final ranking: most Golden Bugs, then most coins. Ties share a rank. */
export function standings(g) {
  const sorted = [...g.players].sort((a, b) => b.golden - a.golden || b.coins - a.coins || a.seat - b.seat);
  let rank = 0;
  return sorted.map((p, i) => {
    const prev = sorted[i - 1];
    if (!prev || prev.golden !== p.golden || prev.coins !== p.coins) rank = i + 1;
    return { ...p, rank };
  });
}
