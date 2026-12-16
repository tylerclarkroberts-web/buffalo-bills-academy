// The daily maze estimate is seeded. Optional --valley samples fresh, random worlds.
import assert from 'node:assert/strict';
import { tierInfo } from '../server/engine/mine-tiers.js';
import { OUTCOMES, acidFillAmount, richAt, BUCKET_CAPACITY, EXTRACTION_RATE } from '../server/mines.js';
import { SHAFTS } from '../server/catalog/mine.js';
import { rng } from '../server/engine/maze.js';
import { dailyMine } from '../server/engine/daily-maze.js';

const N = Number(process.argv.slice(2).find(arg => arg !== '--valley') || 5000);
assert.ok(Number.isInteger(N) && N > 0 && N <= 100000, 'Use an integer from 1 to 100000 shifts.');
const random = rng(41917), randInt = n => Math.floor(random() * n);
const valley = process.argv.includes('--valley');
const totalOdds = OUTCOMES.reduce((sum, o) => sum + o.odds, 0);
const speed = 3.6 / 2.2;
for (const shaft of SHAFTS) {
if (valley && shaft.id !== '7') continue;
const modes = ['bucket, unguided', 'bucket, ideal route'].map(name => ({ name, times: [], filled: 0, collected: 0, worth: 0, pay: 0 }));
for (let i = 0; i < N; i++) {
  const day = new Date(Date.UTC(2026, 0, 1) + i * 86400e3).toISOString().slice(0, 10);
  const { chain, maze, tier } = dailyMine(day, null, shaft);
  const efficiency = 0.45 + random() * 0.35;
  const rolls = chain.map(() => randInt(100000));
  for (const mode of modes) {
    const travelEfficiency = mode === modes[0] ? efficiency : 1;
    let elapsed = 0, collected = 0, worth = 0;
    for (let p = 0; p < chain.length && collected < BUCKET_CAPACITY; p++) {
      elapsed += chain.legs[p] / (speed * travelEfficiency);
      const take = acidFillAmount(BUCKET_CAPACITY, rolls[p], BUCKET_CAPACITY - collected);
      elapsed += take / EXTRACTION_RATE;
      collected += take; worth += take * richAt(maze.dist[chain[p].y][chain[p].x]) / 1000;
    }
    assert.ok(collected > 0 && collected <= BUCKET_CAPACITY && elapsed >= collected / EXTRACTION_RATE);
    if (valley) for (const o of OUTCOMES) {
      const gross = o.id === 'normal' ? (o.min + o.max) / 2 * tierInfo(tier).pay * worth : o.amount * collected;
      mode.pay += gross * o.odds / totalOdds / BUCKET_CAPACITY;
    }
    mode.times.push(elapsed); mode.collected += collected; mode.worth += worth; mode.filled += collected === BUCKET_CAPACITY ? 1 : 0;
  }
}
const fmt = s => `${Math.floor(Math.round(s) / 60)}m${String(Math.round(s) % 60).padStart(2, '0')}s`;
console.log(`${shaft.name}: ${N} daily mazes with seeded fill rolls; unguided walking efficiency 45–80%, ideal route 100%.`);
for (const { name, times, collected, worth, filled } of modes) {
  times.sort((a, b) => a - b);
  const q = p => times[Math.floor((times.length - 1) * p)];
  const average = times.reduce((a, b) => a + b, 0) / times.length;
  console.log(`${name.padEnd(24)} median ${fmt(q(.5))} · mean ${fmt(average)} · p10 ${fmt(q(.1))} · p90 ${fmt(q(.9))} · ${(100 * filled / N).toFixed(1)}% full · mean ${(collected / N).toFixed(1)} units · richness ×${(worth / collected).toFixed(2)} · ${(60 * worth / times.reduce((a, b) => a + b, 0)).toFixed(1)} plain units of pay a minute`);
}
if (valley) await compareValley(modes[1]);
}
console.log('Times run until the plain 100-unit bucket fills or deposits run out; no guaranteed final fill or availability waits.');
console.log('Includes walking and the actual extraction rate. The maze uses a plain bucket and no gear. Plain unit estimates exclude gear, hazard pay, shaft spills, network delay, scenery pauses, and actual guide behavior.');

// Compare from the cart back to the cart. Valley placements are random on
// each fresh save. Count failed attempts at full time, with zero receipts.
async function compareValley({ times, pay }) {
  const { World, newWorld } = await import('../server/valley/world.js');
  const { acidCart, firstAcidSeconds, firstAcidValue } = await import('../server/valley/catalog.js');
  const runs = Math.min(N, 500);
  const trips = [0, 1].map(() => ({ metres: 0, seconds: 0, cash: 0 }));
  const range = n => Math.hypot(n.x - acidCart.x, n.z - acidCart.z);
  for (let i = 0; i < runs; i++) {
    const doc = newWorld(0);
    new World(doc, () => 0);
    const seeps = doc.nodes.filter(n => n.kind === 'acid').sort((a, b) => range(a) - range(b));
    trips.forEach((trip, j) => {
      const metres = range(seeps[j]);
      trip.metres += metres;
      trip.seconds += 2 * metres / (4.8 * .8) + firstAcidSeconds() + 5;
      trip.cash += firstAcidValue(null, seeps[j]);
    });
  }
  const baseTime = times.reduce((a, b) => a + b, 0) / N, basePay = pay / N;
  console.log(`Shaft 7, ideal walk, weighted outcomes and hazard pay: $${basePay.toFixed(2)} in ${baseTime.toFixed(0)}s, $${(basePay * 60 / baseTime).toFixed(2)}/min.`);
  console.log(`Valley estimates over ${runs} fresh worlds: 80% walking efficiency both ways, plain pick, 5s at cart. No combat delays or bonuses.`);
  for (const [i, { metres, seconds, cash }] of trips.entries()) {
    const value = cash / runs / basePay, duration = seconds / runs / baseTime, rate = value / duration;
    console.log(`${i ? 'Second nearest' : 'Nearest'} seep · ${(metres / runs).toFixed(0)}m out · $${(cash / runs).toFixed(0)} in ${(seconds / runs).toFixed(0)}s · ${value.toFixed(2)}× pay · ${duration.toFixed(2)}× time · ${rate.toFixed(2)}× per minute if all return · ${(rate * .8).toFixed(2)}× if 80% return`);
  }
}
