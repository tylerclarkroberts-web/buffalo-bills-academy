// Bunkmanji: the haunted board game buried in the mines. Pure rules shared by the server and the browser:
// where it is buried in each shaft, how loud its drums are, the board, and the curse that follows whoever digs it up.
// Nothing here touches money, the bucket or storage.
import { rng } from './maze.js';
import { placeMoriaDoor } from './moria-door.js';
import { BUNKMANJI_ROCK } from '../valley/land.js';

export const TILE = 2.2;
/** How far the drums carry, in metres. */
export const DRUM_RANGE = 20;
export const DIG_MS = 3500;

/** 0 beyond the drum range, rising smoothly to 1 at the wall (the last metre is already full volume). */
export function bunkmanjiDrumGain(dist) {
  if (!Number.isFinite(dist) || dist >= DRUM_RANGE) return 0;
  const t = Math.min(1, (DRUM_RANGE - dist) / (DRUM_RANGE - 1));
  return t * t * (3 - 2 * t);
}

// ---------- Where it is buried ----------

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const gap = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/**
 * Shaft 7: a plain rock face beside a tunnel tile, well away from the lift, every pool and the Doors of Durin.
 * The same maze and pools always give the same face, on the server and in the browser. Null in the training shaft.
 * Returns { x, y, dx, dy, wx, wz }: the tile you stand on, the way into the rock, and the face in world metres.
 */
export function bunkmanjiSpot7(maze, pools = []) {
  const { grid, dist } = maze || {};
  if (!grid || !dist || maze.training) return null;
  const acid = [...pools, maze.pool].filter(Boolean);
  // The door prefers the tunnel to whichever pool is current, which moves as you mine: keep clear of all of them.
  const doors = acid.map((pool) => placeMoriaDoor({ ...maze, pool })).filter(Boolean);
  const lift = maze.start || { x: 1, y: 1 };
  const faces = [];
  for (let y = 1; y < grid.length - 1; y++) for (let x = 1; x < grid[y].length - 1; x++) {
    if (grid[y][x] !== 0 || dist[y][x] < 0) continue;
    for (const [dx, dy] of DIRS) if (grid[y + dy]?.[x + dx] === 1) faces.push({ x, y, dx, dy });
  }
  const pick = (liftGap, poolGap, doorGap) => faces.filter((f) => dist[f.y][f.x] >= liftGap && gap(f, lift) >= Math.min(liftGap, 4)
    && acid.every((p) => gap(f, p) >= poolGap) && doors.every((d) => gap(f, d) >= doorGap));
  const open = [pick(8, 3, 4), pick(6, 2, 3), pick(4, 1, 2), pick(3, 1, 1)].find((list) => list.length);
  if (!open) return null;
  // Seeded by the walls themselves, so every crew down the same tunnels finds it in the same place.
  let seed = 2166136261;
  for (const row of grid) for (const v of row) seed = Math.imul(seed ^ (v + 1), 16777619);
  const f = open[Math.floor(rng(seed >>> 0)() * open.length)];
  return { ...f, wx: (f.x + f.dx / 2) * TILE, wz: (f.y + f.dy / 2) * TILE };
}

/** Shaft 13: a rock outcrop out in the valley, just past the camp ring. `face` is where you stand to dig. */
export function bunkmanjiSpot13() {
  const { x, z, r, yaw } = BUNKMANJI_ROCK;
  return { x, z, r, yaw, face: { x: x + Math.sin(yaw) * (r + 0.7), z: z + Math.cos(yaw) * (r + 0.7) } };
}
export const DIG_REACH_13 = 4;

// ---------- The board ----------

export const BOARD_GOAL = 16;
export const BOARD_PATIENCE = 8; // after this many turns the centre stops asking for an exact roll

/** Spaces 1..15 on the spiral; 16 is the medallion. `move` is applied once on landing (never chained). */
export const SPACES = [
  { name: 'The First Drum', clue: 'You woke the drum, it learned your feet. It taps them softly while you sleep.' },
  { name: 'Vine Bend', clue: 'The vines down here have knuckles, dear. They only hold the ones they hear.' },
  { name: 'Quicksand', clue: 'The floor breathes in, the floor is kind, it keeps two steps you leave behind.', move: -2 },
  { name: 'Moth Lantern', clue: 'A lantern lit by no one’s hand says, in your mother’s voice, “Just stand.”' },
  { name: 'Stampede', clue: 'Their eyes are wet, their knees bend back. They carry you along the track.', move: 2 },
  { name: 'The Old Idol', clue: 'He smiles with teeth. You count a score. You count again. He has some more.' },
  { name: 'Monkey Business', clue: 'A small pink hand, a grown man’s grin. It takes one die. It puts it in.', steal: true },
  { name: 'Bone Bridge', clue: 'The bridge is ribs, the ribs still rise. Don’t look between them. Those are eyes.' },
  { name: 'Van Bunk’s Blind', clue: 'He will not blink, he will not tire: “Dear guest, go back.” His smile is wire.', move: -3 },
  { name: 'Whisper Gallery', clue: 'The walls say back the things you said, a half a second just ahead.' },
  { name: 'Flood Surge', clue: 'Black water lifts you, warm as skin, and sets you where it wants you in.', move: 1 },
  { name: 'Carnivorous Fern', clue: 'It waves at you with all its hands. It practised. Now it understands.' },
  { name: 'Lion’s Leap', clue: 'He says your name. He says it wrong. You leap before he says it long.', move: 2 },
  { name: 'Spider’s Ledger', clue: 'She writes your name in something red and leaves a space for “lately fled.”' },
  { name: 'The Last Door', clue: 'So close, the middle starts to hum. It has your voice. It says, “Come, come.”', move: -1 },
];
export const CENTER_CLUE = 'The eye is wide, the drum is near. Now say its name, and say it clear.';
export const START_CLUE = 'You dug me up. You brushed my face. Now roll, or I will take your place.';

export const newBoard = () => ({ pos: 0, turns: 0, log: [], lastRoll: null, status: 'playing', stolen: false });

export const clueFor = (board) => (board.status !== 'playing' ? CENTER_CLUE : board.pos ? SPACES[board.pos - 1].clue : START_CLUE);

/**
 * One turn. `dice` are the server's two rolls (only the first counts after the monkeys steal one). The medallion
 * wants an exact roll and bounces you back by the overshoot, until it loses patience.
 */
export function applyRoll(board, dice) {
  if (board.status !== 'playing') return board;
  const used = board.stolen ? dice.slice(0, 1) : dice.slice(0, 2);
  const turns = board.turns + 1;
  let landed = board.pos + used.reduce((a, b) => a + b, 0), bounced = false;
  if (landed > BOARD_GOAL) {
    bounced = turns < BOARD_PATIENCE;
    landed = bounced ? BOARD_GOAL * 2 - landed : BOARD_GOAL;
  }
  const space = landed < BOARD_GOAL ? SPACES[landed - 1] : null;
  const pos = space?.move ? Math.max(1, Math.min(BOARD_GOAL - 1, landed + space.move)) : landed;
  const entry = { turn: turns, dice: used, from: board.pos, landed, to: pos, ...(space ? { name: space.name } : { name: 'Bunkmanji' }), ...(bounced ? { bounced: true } : {}) };
  return { pos, turns, log: [...board.log, entry].slice(-12), lastRoll: used, status: pos >= BOARD_GOAL ? 'center' : 'playing', stolen: !!space?.steal };
}

// ---------- The curse ----------

export const RESCUE_HP = 15;
export const HIT_GAP_MS = 30_000;
/** How long a hazard is on its way before it lands. */
export const STRIKE_MS = 3200;
export const HAZARD_MS = 6500;

export const HAZARDS = {
  monkeys_cop_car: { name: 'Monkeys in a Cop Car', damage: 30, warn: 'A SIREN. IT IS PLAYING TOO SLOW.', hit: 'THE MONKEYS SMILE ALL THE WAY THROUGH YOU.', rescue: (bug) => bug + ' seizes the wheel. The monkeys keep smiling into the wall.' },
  stampede: { name: 'Stampede', damage: 35, warn: 'THE FLOOR IS SHAKING, OUT OF TIME WITH ITSELF.', hit: 'THEY RUN OVER YOU. EVERY ONE LOOKS DOWN.', rescue: (bug) => bug + ' drags you behind a rock. One beast stops to watch you, then goes.' },
  crazy_hunter: { name: 'Crazy Hunter', damage: 40, warn: 'VAN BUNK: “THERE. YOU. ARE. THERE YOU ARE.”', hit: 'HIS MOUTH NEVER MOVES. THE GUN DOES.', rescue: (bug) => bug + ' bites through Van Bunk’s boot. There is no foot in it. He leaves anyway.' },
  mine_flood: { name: 'Mine Flood', damage: 25, warn: 'WARM BLACK WATER. IT IS COMING UP, NOT IN.', hit: 'SOMETHING UNDER THE WATER HOLDS YOUR ANKLES.', rescue: (bug) => bug + ' hauls you onto a ledge. The water stays where it was, looking.' },
  lion: { name: 'Lion', damage: 45, warn: 'SOMETHING IS SAYING HELLO, VERY LOW.', hit: 'IT LOOKS YOU IN THE EYES THE WHOLE TIME.', rescue: (bug) => bug + ' flies into one staring eye until the lion forgets your face.' },
};
export const HAZARD_KINDS = Object.keys(HAZARDS);
export const SOLO_LINE = 'No bug to save you—finish Bunkmanji to break the curse!';

/** The n-th haunting: each run of five is every hazard once, shuffled, and never the same one twice running. */
export function nextHazard(n, seed = 1) {
  const order = (round) => {
    const r = rng((seed ^ Math.imul(round + 1, 0x9e3779b1)) >>> 0), list = [...HAZARD_KINDS];
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    return list;
  };
  const round = Math.floor(n / HAZARD_KINDS.length), list = order(round);
  if (round && list[0] === order(round - 1).at(-1)) [list[0], list[1]] = [list[1], list[0]];
  return list[n % HAZARD_KINDS.length];
}

/** Milliseconds of quiet before the next haunting: the first comes quickly. */
export const curseDelayMs = (n, rand = Math.random) => (n ? 45_000 + rand() * 30_000 : 14_000 + rand() * 8_000);

/** Anything on this list holds the curse off. Callers pass flags; any truthy one blocks. */
export const CURSE_GUARDS = ['battle', 'moria', 'hall', 'chase', 'horror', 'bonding', 'menu', 'camp', 'training', 'away', 'busy'];
export const curseBlocked = (flags = {}) => CURSE_GUARDS.some((k) => !!flags[k]);

/** Real damage. A standing bug wins back RESCUE_HP and will not let a single haunting knock you out. */
export function curseDamage(hp, kind, bug) {
  const { damage } = HAZARDS[kind];
  const after = bug ? Math.min(hp, Math.max(1, hp - damage + RESCUE_HP)) : Math.max(0, hp - damage);
  return { kind, damage, healed: bug ? Math.max(0, after - Math.max(0, hp - damage)) : 0, rescued: !!bug, hpAfter: after };
}
