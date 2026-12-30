// "Kyle the Lamanite" slot math — exact 1-to-1 symbol skin over Tootin' Weenies (./math.js).
// Every reel weight, paytable multiple, bonus trigger, and RNG draw is delegated verbatim to ./math.js
// so the theoretical RTP (~98.13% with progressives) and hit rate are mathematically identical.
import { M, CFG, spin as runTootinSpin, evaluate as evalTootin } from './math.js';

export { CFG };

export const TOOTIN_TO_KYLE = Object.freeze({
  // Low-pay themed Friberg-palette icons
  acorn: 'bow',
  shroom: 'sling',
  cone: 'bracer',
  berry: 'cimeter',
  // Mid-pay Kyle faces (upgraded during The Great Rebuke & Wilderness Upgrade free spins)
  straw: 'kyle_prom',
  sticks: 'kyle_bolo',
  stone: 'kyle_boat',
  // Top-pay Kyle faces
  pip: 'kyle_whitecap',
  bramble: 'kyle_buzz',
  boulder: 'kyle_shades',
  // Special symbols
  W: 'kyle_wild',
  S: 'kyle_rebuke',
  G: 'kyle_coin',
});

export const KYLE_TO_TOOTIN = Object.freeze(
  Object.fromEntries(Object.entries(TOOTIN_TO_KYLE).map(([k, v]) => [v, k])),
);

export const KYLE_LOW = ['bow', 'sling', 'bracer', 'cimeter'];
export const KYLE_MID = ['kyle_prom', 'kyle_bolo', 'kyle_boat'];
export const KYLE_HIGH = ['kyle_whitecap', 'kyle_buzz', 'kyle_shades'];
export const KYLE_PAYING = [...KYLE_LOW, ...KYLE_MID, ...KYLE_HIGH];
export const KYLE_WILD = 'kyle_wild';
export const KYLE_SCATTER = 'kyle_rebuke';
export const KYLE_COIN = 'kyle_coin';

export const KYLE_PAYS = Object.freeze(
  Object.fromEntries(Object.entries(M.pays).map(([k, v]) => [TOOTIN_TO_KYLE[k], [...v]])),
);

const mapSym = (s) => TOOTIN_TO_KYLE[s] ?? s;
const mapGrid = (g) => g.map(mapSym);
const mapWins = (wins) => wins.map((w) => ({ ...w, sym: mapSym(w.sym) }));

/** Map a Tootin' Weenies spin result 1-to-1 into Kyle the Lamanite symbol IDs without touching any payout. */
export function mapSpinResult(res) {
  return {
    ...res,
    grid: mapGrid(res.grid),
    wins: mapWins(res.wins),
    toot: res.toot
      ? {
          ...res.toot,
          withHouses: mapGrid(res.toot.withHouses),
          grid: mapGrid(res.toot.grid),
          wins: mapWins(res.toot.wins),
        }
      : null,
    free: res.free
      ? {
          ...res.free,
          spins: res.free.spins.map((s) => ({
            ...s,
            grid: mapGrid(s.grid),
            shown: mapGrid(s.shown),
            wins: mapWins(s.wins),
          })),
        }
      : null,
  };
}

/** One spin using the exact Tootin' Weenies engine & RNG sequence, remapped 1-to-1 to Kyle symbols. */
export function spin(rng, m = M) {
  return mapSpinResult(runTootinSpin(rng, m));
}

/** 243-ways evaluation over a Kyle symbol grid (delegates directly to ./math.js). */
export function evaluate(grid, m = M) {
  const ev = evalTootin(grid.map((s) => KYLE_TO_TOOTIN[s] ?? s), m);
  return { wins: mapWins(ev.wins), total: ev.total };
}
