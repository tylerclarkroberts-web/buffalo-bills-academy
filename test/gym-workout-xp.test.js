// The Bug Gym's workout cards list the XP the bug actually gets: after the Breathing Mask and the level fade.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn } from '../server/barn.js';
import { xpFor, levelFor } from '../server/engine/creatures.js';
import { PATHS, PATH_IDS, workoutXp } from '../server/engine/gym.js';
import { fadedXp } from '../server/engine/bug-combat.js';

const DAY = 86400e3;
function fixture(t, { level = 1, roll = 0, mask = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-gym-xp-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2031-06-15T18:00:00Z') }, now = () => clock.now;
  const store = new Store(dir), accounts = new Accounts({ store, now });
  const barn = new Barn({ store, accounts, now, incubateMs: 1000, eggInt: (n) => (n === 100000 ? 99999 : 0), gymInt: () => roll });
  const player = store.players.ann = { id: 'ann', name: 'ANN', kind: 'password', login: { username: 'ann' }, createdAt: clock.now - 30 * DAY };
  accounts.ensure(player); player.bankroll = 5000; store.savePlayers();
  barn.layEgg('ann'); clock.now += 2000; barn.view('ann');
  barn.doc.pens.ann.xp = xpFor(level);
  for (const k of ['hunger', 'mood', 'clean']) barn.doc.pens.ann.stats[k] = { v: 90, at: clock.now };
  if (mask) barn.doc.pens.ann.gym = { ...(barn.doc.pens.ann.gym || {}), gear: { mask: clock.now + 5 * DAY } };
  barn.save();
  return { barn, clock, pen: () => barn.doc.pens.ann, view: () => barn.view('ann').pen };
}

const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

test('every workout pays exactly the XP workoutXp lists, at every level, with and without the Breathing Mask', (t) => {
  for (const level of LEVELS) for (const mask of [false, true]) for (const [p, roll] of [['clean', 0], ['spar', 0], ['spar', 99], ['overwork', 0], ['roids', 0], ['cooldown', 0]]) {
    const f = fixture(t, { level, roll, mask });
    if (p === 'cooldown') { f.pen().gym = { ...(f.pen().gym || {}), energy: 40, at: f.clock.now }; f.barn.save(); }
    const before = f.pen().xp;
    assert.equal(levelFor(before, f.pen().cap), level);
    const r = f.barn.train('ann', p).gym;
    const listed = workoutXp(p, f.view().level, mask);
    const want = p === 'spar' ? listed[r.outcome] : listed;
    if (p === 'spar') assert.equal(r.outcome, roll === 0 ? 'sharp' : 'rough');
    assert.equal(r.xp, want, `${p} at level ${level}${mask ? ' with mask' : ''}: result card +${r.xp}, listed ${want}`);
    assert.equal(f.pen().xp - before, want, `${p} at level ${level}${mask ? ' with mask' : ''}: bug gained ${f.pen().xp - before}, listed ${want}`);
  }
});

test('workoutXp is the path XP, then the mask, then the level fade', () => {
  for (const level of LEVELS) {
    assert.equal(workoutXp('clean', level), fadedXp(PATHS.clean.xp, level));
    assert.equal(workoutXp('overwork', level), fadedXp(PATHS.overwork.xp, level));
    assert.deepEqual(workoutXp('spar', level), { rough: fadedXp(PATHS.spar.rough.xp, level), sharp: fadedXp(PATHS.spar.sharp.xp, level) });
    assert.equal(workoutXp('clean', level, true), fadedXp(Math.round(PATHS.clean.xp * 1.5), level));
    assert.equal(workoutXp('overwork', level, true), fadedXp(Math.round(PATHS.overwork.xp * 1.5), level));
    assert.deepEqual(workoutXp('spar', level, true), { rough: fadedXp(12, level), sharp: fadedXp(21, level) });
    for (const id of ['roids', 'cooldown']) { assert.equal(workoutXp(id, level), 0); assert.equal(workoutXp(id, level, true), 0); }
  }
  assert.equal(workoutXp('nope', 3), 0);
  for (const id of PATH_IDS) assert.ok(PATHS[id]);
  // the numbers a level-9 bug sees on the Sparring Pit card: 3-5 XP, not the raw 8-14
  assert.deepEqual(workoutXp('spar', 9), { rough: 3, sharp: 5 });
  assert.deepEqual(workoutXp('spar', 5), { rough: 8, sharp: 14 });
});

test('the Gym page lists the Sparring Pit XP from workoutXp for the selected bug, not the raw path XP', () => {
  const src = fs.readFileSync(new URL('../client/src/barn/Gym.jsx', import.meta.url), 'utf8');
  assert.match(src, /workoutXp\('spar', level, mask\)/);
  assert.match(src, /EFFECT\[id\]\(bug\.level, maskOn\)/);
  assert.doesNotMatch(src, /\$\{PATHS\.spar\.rough\.xp\}–\$\{PATHS\.spar\.sharp\.xp\} XP`,/);
});
