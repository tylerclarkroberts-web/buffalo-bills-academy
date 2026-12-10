// The Bug Gym's Energy (every workout spends it, time and Cool Down give it back) and Training that fades when neglected.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn } from '../server/barn.js';
import { xpFor } from '../server/engine/creatures.js';
import { Mines } from '../server/mines.js';
import { startBout, stepBout, simulateBout } from '../server/engine/bout.js';
import { battleFor } from '../server/engine/bug-combat.js';
import { PATHS, GEAR, GUIDE_ENERGY, FLEX_PER_ROID, ENERGY_PER_HOUR, TIRED_BELOW, TIRED_SLOW, SLOWEST, FIT_GRACE_DAYS, FIT_FADE_PER_DAY, FIT_FLOOR, gymAt, gymEffects, gymView, trainStep } from '../server/engine/gym.js';
import { statRows, STAT_GROUPS } from '../client/src/barn/bugStats.js';

const HOUR = 3600e3, DAY = 24 * HOUR, T0 = Date.parse('2031-06-15T18:00:00Z');
const NEEDS = { hunger: 90, mood: 90 };
const step = (p, gym, now = T0) => trainStep(p, { gym, needs: NEEDS, now, roll: () => 0 });

test('every workout moves Energy, and only Cool Down gives it back', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(PATHS).map(([id, p]) => [id, p.energy || 0])), { clean: -15, spar: -30, overwork: -50, roids: 0, cooldown: 30 });
  for (const id of ['clean', 'spar', 'overwork']) {
    const r = step(id);
    assert.equal(r.gym.energy, 100 + PATHS[id].energy);
    assert.equal(r.delta.energy, PATHS[id].energy);
  }
  assert.equal(step('cooldown', { energy: 40, at: T0 }).gym.energy, 70);
  assert.equal(step('cooldown', { energy: 90, at: T0 }).gym.energy, 100, 'never past full');
  assert.throws(() => step('cooldown', { energy: 100, roid: 0, at: T0 }), /Nothing to cool down/);
});

test('Energy comes back 30 a day; a routine either holds, gains or runs dry', () => {
  assert.equal(ENERGY_PER_HOUR * 24, 30);
  assert.equal(gymAt({ energy: 10, at: T0 }, T0 + 12 * HOUR).energy, 25);
  assert.equal(gymAt({ energy: 10, at: T0 }, T0 + 10 * DAY).energy, 100);
  const daily = (pick, days) => { let gym, refused = 0;
    for (let d = 0; d < days; d++) { try { gym = step(pick, gym, T0 + d * DAY).gym; } catch { refused++; } }
    return { energy: gymAt(gym, T0 + days * DAY).energy, refused }; };
  assert.deepEqual(daily('clean', 14), { energy: 100, refused: 0 }, 'Cardio every day never runs out');
  assert.deepEqual(daily('spar', 14), { energy: 100, refused: 0 }, 'Sparring every day holds level');
  assert.ok(daily('overwork', 14).refused >= 4, 'Double Shift every day runs it dry');
});

test('a workout it cannot afford is refused and costs nothing; the knee brace makes Double Shift cheaper', () => {
  assert.throws(() => step('spar', { energy: 29, at: T0 }), /Too tired for Sparring Pit: it takes 30 Energy and it has 29/);
  assert.throws(() => step('clean', { energy: 0, at: T0 }), /Too tired for Cardio/);
  const brace = { energy: 35, at: T0, gear: { brace: T0 + DAY } };
  assert.equal(step('overwork', brace).gym.energy, 35 + GEAR.brace.overworkEnergy);
  assert.throws(() => step('overwork', { energy: 35, at: T0 }), /Too tired/);
});

test('tired below 30: slower in the mine and off the mark, worst at 0, and nothing else', () => {
  assert.deepEqual(gymEffects({ energy: TIRED_BELOW }), gymEffects({ energy: 100 }));
  const half = gymEffects({ energy: 15 }), spent = gymEffects({ energy: 0 });
  assert.equal(half.mineSpeed, 0.7); assert.equal(half.slow, 0.075);
  assert.equal(spent.mineSpeed, SLOWEST); assert.equal(spent.slow, TIRED_SLOW);
  assert.equal(spent.balk, 0); assert.equal(spent.rage, 0); assert.equal(spent.power, 0);
  assert.equal(gymView({ energy: 29, at: T0 }, T0).tired, true);
  assert.equal(gymView({ energy: 30, at: T0 }, T0).tired, false);
});

test('Training holds a week after the last real workout, then slips a point a day down to half its best', () => {
  const gym = { fit: 0.2, fitBest: 0.2, fitAt: T0, at: T0, energy: 100 };
  const fit = (d) => gymView(gym, T0 + d * DAY).fit;
  assert.equal(fit(0), 0.2); assert.equal(fit(FIT_GRACE_DAYS), 0.2);
  assert.equal(fit(FIT_GRACE_DAYS + 1), 0.19); assert.equal(fit(FIT_GRACE_DAYS + 4), 0.16);
  assert.equal(fit(40), 0.2 * FIT_FLOOR, 'never below half its best');
  assert.equal(FIT_FADE_PER_DAY, 0.01);
  assert.deepEqual(gymView(gym, T0 + 2 * DAY).fade, { in: 5 * DAY, floor: 0.1 });
  assert.deepEqual(gymView(gym, T0 + 9 * DAY).fade, { in: 0, floor: 0.1 });
  assert.equal(gymView(gym, T0 + 40 * DAY).fade, undefined, 'at the floor there is nothing left to warn about');
  assert.equal(gymView({ fit: 0.1, at: T0 }, T0 + 400 * DAY).fit, 0.1, 'Training with no clock yet does not fade');
});

test('a real workout banks the faded Training and restarts the clock; the vial and the ice bath do neither', () => {
  const gym = { fit: 0.2, fitBest: 0.2, fitAt: T0, at: T0, energy: 100, roid: 50 };
  const late = T0 + (FIT_GRACE_DAYS + 5) * DAY; // slipped to 0.15
  const cardio = step('clean', gym, late).gym;
  assert.equal(Math.round(cardio.fit * 1000), 160, 'from where it had slipped to, not from the old peak');
  assert.equal(cardio.fitAt, late); assert.equal(cardio.fitBest, 0.2);
  assert.equal(gymView(cardio, late + 3 * DAY).fit, 0.16, 'and it holds again');
  for (const p of ['roids', 'cooldown']) {
    const after = step(p, { ...gym, at: late - HOUR }, late).gym; // Juice and Energy last settled an hour ago, so there is something to flush
    assert.equal(after.fit, 0.2); assert.equal(after.fitAt, T0);
    assert.equal(gymView(after, late).fit, 0.15, 'still fading from the last real workout, counted once');
    assert.equal(gymView(after, late + DAY).fit, 0.14);
  }
});

function barnFixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-gym-energy-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: T0 }, now = () => clock.now;
  const store = new Store(dir), accounts = new Accounts({ store, now });
  const barn = new Barn({ store, accounts, now, incubateMs: 1000, eggInt: (n) => (n === 100000 ? 99999 : 0), gymInt: () => 0 });
  const player = store.players.ann = { id: 'ann', name: 'ANN', kind: 'password', login: { username: 'ann' }, createdAt: clock.now - 30 * DAY };
  accounts.ensure(player); player.bankroll = 2000; store.savePlayers();
  barn.layEgg('ann'); clock.now += 2000; barn.view('ann');
  barn.doc.pens.ann.xp = xpFor(9);
  barn.save();
  return { clock, store, accounts, barn, player, pen: () => barn.doc.pens.ann, bug: () => barn.view('ann').pen };
}

test('Training earned before it could fade starts its clock when the bug is next looked at, so nobody loses any on day one', (t) => {
  const f = barnFixture(t);
  f.pen().gym = { fit: 0.18, roid: 0, strain: 40, at: f.clock.now - 60 * DAY }; // an old save: trained two months ago
  f.barn.save();
  assert.equal(f.bug().gym.fit, 0.18);
  assert.equal(f.pen().gym.fitAt, f.clock.now); assert.equal(f.pen().gym.fitBest, 0.18);
  f.clock.now += FIT_GRACE_DAYS * DAY; f.barn.feed?.('ann');
  assert.equal(f.bug().gym.fit, 0.18, 'a full week of grace from then');
  f.clock.now += 3 * DAY;
  f.pen().fedAt = f.clock.now; // keep it alive for the look
  assert.equal(f.bug().gym.fit, 0.15);
});

test('the Barn view carries Energy and what the Stats tab needs; the sheet names every stat once', (t) => {
  const f = barnFixture(t);
  f.pen().gym = { fit: 0.08, fitBest: 0.08, fitAt: f.clock.now, roid: 40, energy: 20, at: f.clock.now };
  const pen = f.bug();
  assert.equal(pen.gym.energy, 20); assert.equal(pen.gym.tired, true);
  assert.equal(pen.gym.unruly, undefined); assert.equal(pen.gym.strain, undefined);
  const rows = statRows(pen);
  const ids = STAT_GROUPS.flatMap(([, list]) => list);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) { assert.ok(rows[id], id); assert.ok(rows[id].does && rows[id].change, `${id} says what it does and how to change it`); }
  assert.equal(new Set(ids.map((id) => rows[id].name)).size, ids.length, 'one name each');
  assert.equal(rows.rage.value, '24%');
  assert.match(rows.energy.does, /^Tired/);
  assert.match(rows.speed.value, /→/, 'a tired bug shows the Speed it really has');
  // the Damage total is the fight's own multiplier (engine/bout.js boost), less one
  const want = pen.combat.damageMultiplier * (1 + pen.gym.power) * (1 + pen.condition / 1000) - 1;
  assert.equal(rows.damage.value, `+${+(want * 100).toFixed(1)}%`);
  assert.deepEqual(rows.damage.parts.map(([k]) => k), ['Level 9', 'Training', 'Juice', 'Fed and Mood']);
  assert.equal(rows.condition, undefined, 'Condition is not a stat of its own: Fed and Mood say what the lower one is worth');
  for (const id of ['fed', 'mood']) assert.match(rows[id].does, /^The lower of Fed and Mood adds up to \+10% damage/);
  assert.match(rows.juice.does, /8% of its turns in a fight go on flexing/);
  assert.match(rows.grit.does, /Surge/); assert.match(rows.priority.does, /before Speed/);
  const clean = statRows({ ...pen, gym: undefined });
  assert.equal(clean.rage, undefined, 'no Juice, no rage row');
  assert.equal(clean.energy.value, '100');
});

test('a mine shift as the guide takes a little Energy from the partner; walking alone or with a fainted bug takes none', (t) => {
  const f = barnFixture(t);
  const mines = new Mines({ store: f.store, accounts: f.accounts, barn: f.barn, now: () => f.clock.now, randInt: (n) => (n === 100000 ? 50000 : 0), scareInt: (n) => n - 1, poolInt: () => 40000, wormInt: (n) => n - 1 });
  mines.owned = () => false;
  const V = { rulesVersion: 2 };
  f.pen().gym = { fit: 0.1, fitBest: 0.1, fitAt: f.clock.now - 3 * DAY, roid: 0, energy: 60, at: f.clock.now };
  f.barn.save();
  const s = mines.start(f.player, V);
  assert.equal(f.pen().gym.energy, 60 - GUIDE_ENERGY);
  assert.equal(f.pen().gym.fitAt, f.clock.now - 3 * DAY, 'a walk is not a workout: the fade clock is left alone');
  assert.equal(s.bug.gym, undefined, 'it walked this one as it came in');
  mines.start(f.player, V);
  assert.equal(f.pen().gym.energy, 60 - GUIDE_ENERGY, 'coming back to the same shift costs nothing more');
  assert.equal(GUIDE_ENERGY, 2);
  // straight to the helper: never below zero, never for a bug that is down
  f.pen().gym.energy = 2; f.barn.tireGuide('ann');
  assert.equal(f.pen().gym.energy, 0);
  f.pen().gym.energy = 50; f.pen().faintedAt = f.clock.now; f.barn.tireGuide('ann');
  assert.equal(f.pen().gym.energy, 50);
});

test('in a fight a juiced bug flexes through some turns; a clean bug never rolls for it', () => {
  assert.equal(gymEffects({ roid: 40 }).flex, 40 * FLEX_PER_ROID);
  assert.equal(gymEffects({ roid: 100 }).flex, 0.2);
  assert.equal(gymEffects({ roid: 0, energy: 0 }).flex, 0, 'tired is not juiced');
  const bug = { species: 'lamprima', name: 'A', level: 9, health: 100, mood: 70, gear: 0, defense: 0, battle: battleFor('lamprima', 9, 0) };
  const turns = (a) => { let flexed = 0, all = 0;
    for (let i = 0; i < 120; i++) for (const r of simulateBout(a, { ...bug, name: 'B' }, `flex-${i}`).rounds) if (r.by === 0 && r.type === 'move') { all++; if (r.flexed) flexed++; }
    return { flexed, all }; };
  assert.equal(turns(bug).flexed, 0);
  const juiced = turns({ ...bug, flex: 0.2 });
  assert.ok(juiced.flexed / juiced.all > 0.14 && juiced.flexed / juiced.all < 0.26, `about one turn in five: ${juiced.flexed}/${juiced.all}`);
  // flex 0 and no flex are the same fight, roll for roll
  const a = simulateBout(bug, { ...bug, name: 'B' }, 'same'), b = simulateBout({ ...bug, flex: 0 }, { ...bug, name: 'B' }, 'same');
  assert.deepEqual(a.rounds.map((r) => r.line), b.rounds.map((r) => r.line));
  // a hand pick is lost the same way: the turn is gone and says so
  let seen = null;
  for (let i = 0; i < 40 && !seen; i++) { const S = startBout({ ...bug, flex: 0.5 }, { ...bug, name: 'B' }, `hand-${i}`); seen = stepBout(S, 'basic', 'basic').find((r) => r.flexed); }
  assert.match(seen.line, /is not listening\. It flexes at the crowd and loses the turn\./);
  assert.equal(seen.dmg, 0); assert.equal(seen.skipped, true);
});
