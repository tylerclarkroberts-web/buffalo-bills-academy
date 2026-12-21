// Mine gear. The Acid Mines read ownership at clock-in (server/mines.js).
// Retired items retain their old price for refunds and their appearance for previous owners.
//   rate   fill-speed multiplier (the fastest one you own counts)
//   lamp   see farther; deeper shafts are darker
//   nephew works one small shift a day on his own (Mines.sendNephew)
const item = (x) => ({ ...x, kind: 'mine', cat: 'mine' });
export const MINE_ITEMS = [
  { id: 'mine-straw', name: 'Bendy Straw', price: 1200, emoji: '🥤', rate: 2, desc: 'Fills the bucket twice as fast. Directly violates the safety notice. Again.' },
  { id: 'mine-shopvac', name: 'Shop-Vac', price: 5000, emoji: '🌪️', rate: 10, desc: 'Fills the bucket ten times as fast. Dale says it is cheating. Dale also owns one.' },
  { id: 'mine-headlamp', name: 'Headlamp Helmet', price: 3500, emoji: '⛑️', lamp: true, desc: 'A helmet with a real flashlight taped to it. You can see down the tunnel. The tunnel can see you.' },
  { id: 'mine-nephew', name: 'The Foreman\'s Nephew', price: 2500, emoji: '🧒', pix: 'nephew', nephew: true, desc: 'Works one shift a day for you, on his own. He is twelve. He is not good at it. The Foreman keeps the hiring fee.' },
  { id: 'mine-permit13', name: 'Shaft 13 Permit', retired: true, price: 3000, emoji: '🎟️', desc: 'Retired. The lift is free. The pyramid has its own policy. Payroll refunds the permit. You keep the laminate.' },
  { id: 'mine-poker-pickaxe', name: "High-Roller's Diamond Pickaxe", price: 6500, emoji: '⛏️', rate: 12, pickaxeBonus: 0.15, award: true, desc: 'Won from Poker Status Plinko. Fills the bucket 12× as fast (beats the Shop-Vac) and chips +15% richer acid out of every pool. The Foreman refuses to make eye contact with it.' },
].map(item);

// Mech parts. Sold by the specialist at the Bug Center, not on the store's shelves, and fitted to a bug he has already
// rebuilt (one part a bug). The Acid Mines read the partner's part at clock-in (server/mines.js):
//   lamp     the next pool's amount shows before you reach it
//   plunger  once a shift, a pool that comes up under PLUNGER.under of the bucket gives PLUNGER.gives of it instead
//   hoist    retired with the Shaft 13 acid shift
//   drill    every unit of acid collected is worth DRILL more
export const PLUNGER = { under: 0.25, gives: 0.5 }, DRILL = 0.1;
export const PART_ITEMS = [
  { id: 'part-lamp', part: 'lamp', name: 'Lamp Eye', price: 2500, emoji: '🔦', desc: 'A hard-hat lamp where an eye was. Your bug sees how much acid the next pool holds before you walk there. It does not blink any more.' },
  { id: 'part-plunger', part: 'plunger', name: 'Plunger Arm', price: 4500, emoji: '🪠', desc: 'Once a shift, when a pool comes up nearly dry, your bug plunges it and half a bucket comes up. Do not ask what it was blocked with.' },
  { id: 'part-hoist', part: 'hoist', name: 'Hoist Claw', retired: true, price: 6000, emoji: '🏗️', desc: 'Retired from Shaft 13. Payroll refunds the claw. Your bug can still wear it to formal occasions.' },
  { id: 'part-drill', part: 'drill', name: 'Drill Arm', price: 10000, emoji: '🛠️', desc: 'Your bug drills alongside you. Every unit of acid you collect is worth a tenth more. It does not stop when you do.' },
].map((x) => ({ ...x, kind: 'bug', cat: 'parts', slot: 'part' }));

// Miner health (`hurt` in server/mines.js). Everyone comes down with MINER_HP, and Shaft 7 never takes any off. A
// cave-in lands once. A worm that has started drinking bites every second. Standing within `acidReach` metres of the
// middle of the live pool burns every second.
export const MINER_HP = 100, HARM = { cave: 35, worm: 3, acid: 5, acidReach: 0.8 };

/** Shafts in elevator order. `quality` is what its acid is worth next to Shaft 7's (it multiplies every pool's richness,
 *  see richAt in server/mines.js; the bucket is 100 units everywhere),
 *  `fare` is charged at clock-in and never refunded, `caveIn` is the percent chance that reaching a pool brings the
 *  roof down (the shaft's average: see Mines.start for how it grows with distance from the lift), `cells` how many cells a side its
 *  tunnels are bigger than the day's tier size, `pools` how many acid spots it has. Shaft 7 is free and safe. Every shaft digs its own tunnels each day (engine/daily-maze.js). */
export const SHAFTS = [
  { id: '7', name: 'SHAFT 7', quality: 1, fare: 0, dark: 0, cells: 2, pools: 8 },
  { id: '13', name: 'SHAFT 13', quality: 3, fare: 40, dark: 1, caveIn: 10, cells: 4, pools: 10, permit: 'mine-permit13' },
];

// The expedition controls access. The old fare and permit above are for legacy shifts.
export const SHAFT_13_SEALED_TAG = 'CLOSED FOR "SAFETY"';
export const SHAFT_13_SEALED_LINES = [
  'PAYROLL TAPED OVER THE BUTTON. THE INSPECTOR IS STILL ON THE CLOCK.',
  'CLOSED FOR "SAFETY." THIRTY-TWO YEARS AND THEY STILL CHARGE US TO LIGHT THE SIGN.',
  'SEALED BY ORDER OF THE FOREMAN. HE SAYS THERE IS NOTHING IN THE SHALE. HE SAYS IT TOO FAST.',
];
