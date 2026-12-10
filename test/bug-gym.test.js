// The Bug Gym: five paths, their outcomes, what they do in the ring and in the Acid Mines, and roid rage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn } from '../server/barn.js';
import { Shop } from '../server/shop.js';
import { Mines } from '../server/mines.js';
import { Pvp, WILD } from '../server/pvp.js';
import { xpFor } from '../server/engine/creatures.js';
import { startBout, line, simulateBout } from '../server/engine/bout.js';
import { PATHS, PATH_IDS, FIT_CAP, ROID_POWER, POWER_CAP, gymAt, gymEffects, gymView, gymFighter, trainStep, gymReadyAt, nextGymMidnight } from '../server/engine/gym.js';
import { BugGuide, BALK_S } from '../client/src/mines/bugGuide.js';
import { wildAt } from '../server/engine/wild-roam.js';

const V = { rulesVersion: 2 };
const HOUR = 3600e3;

function fixture(t, { gymInt, rageInt } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-gym-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2031-06-15T18:00:00Z') }, now = () => clock.now;
  const store = new Store(dir), accounts = new Accounts({ store, now });
  const barn = new Barn({ store, accounts, now, incubateMs: 1000, eggInt: (n) => (n === 100000 ? 99999 : 0), gymInt: gymInt || (() => 0) });
  const shop = new Shop({ store, accounts, barn, now });
  const mines = new Mines({ store, accounts, barn, now, randInt: (n) => (n === 100000 ? 50000 : 0), scareInt: (n) => n - 1, poolInt: () => 40000, wormInt: (n) => n - 1 });
  mines.owned = (id) => shop.doc.inv[id]?.own;
  const pvp = new Pvp({ store, accounts, mines, shop, barn, avatars: null, now, randInt: () => 0, jarInt: () => 0, rageInt: rageInt || (() => 0) });
  const player = store.players.ann = { id: 'ann', name: 'ANN', kind: 'password', login: { username: 'ann' }, createdAt: clock.now - 30 * 86400e3 };
  accounts.ensure(player); player.bankroll = 2000; store.savePlayers();
  barn.layEgg('ann'); clock.now += 2000; barn.view('ann');
  barn.doc.pens.ann.xp = xpFor(9); // compare Gym effects at the original level-9 matchup
  for (const k of ['hunger', 'mood', 'clean']) barn.doc.pens.ann.stats[k] = { v: 90, at: clock.now };
  barn.save();
  const bug = () => barn.view('ann').pen;
  // the effect tests stack sessions hours apart: `newDay` lifts the one-workout-a-day lock (tested on its own below)
  const newDay = () => { delete barn.doc.pens.ann.gymLastAt; };
  const train = (p) => { newDay(); const r = barn.train('ann', p); clock.now += 2 * HOUR; return r; }; // past every cooldown, little decay
  return { clock, store, accounts, barn, shop, mines, pvp, player, bug, train, newDay };
}

/** Win rate of `a` against `b` over many seeds, from the real fight engine. */
function winRate(a, b, n = 200) {
  let w = 0;
  for (let i = 0; i < n; i++) {
    w += simulateBout(a, b, `seed-${i}`).winner === 0 ? 1 : 0;
  }
  return w / n;
}

test('every path exists with the agreed flavour', () => {
  assert.deepEqual(PATH_IDS, ['clean', 'spar', 'overwork', 'roids', 'cooldown']);
  assert.equal(PATHS.roids.needs.mood, -40, 'roids tank mood by 40');
  assert.equal(PATHS.roids.roid * ROID_POWER, 0.12, 'one vial is +12% damage');
  assert.equal(POWER_CAP, FIT_CAP + 0.3);
});

test('clean workout: modest power, mood up, a little Energy, zero mine penalty, zero rage', (t) => {
  const f = fixture(t);
  const r = f.train('clean');
  assert.equal(r.gym.delta.mood, 6);
  assert.equal(r.gym.after.power, 0.01);
  assert.ok(r.gym.xp > 0);
  const g = f.bug().gym;
  assert.equal(r.gym.delta.energy, PATHS.clean.energy);
  assert.equal(g.tired, false); assert.equal(g.mineSpeed, 1); assert.equal(g.rage, 0); assert.equal(g.juiced, false);
});

test('sparring: a sharp bout pays more than a rough scrap; neither adds rage', (t) => {
  const sharp = fixture(t, { gymInt: () => 0 }).train('spar').gym;
  const rough = fixture(t, { gymInt: () => 99 }).train('spar').gym;
  assert.equal(sharp.outcome, 'sharp'); assert.equal(rough.outcome, 'rough');
  assert.ok(sharp.xp > rough.xp);
  assert.ok(sharp.after.power > rough.after.power);
  assert.ok(sharp.delta.hunger < 0, 'costs fed');
  for (const r of [sharp, rough]) { assert.equal(r.after.rage, 0); assert.equal(r.after.mineSpeed, 1); assert.equal(r.delta.energy, PATHS.spar.energy); }
});

test('overwork: faster power, drains mood and half its Energy; a second one leaves it tired and slow, a third is refused', (t) => {
  const f = fixture(t);
  const r = f.train('overwork').gym;
  assert.equal(r.after.power, PATHS.overwork.fit);
  assert.ok(r.after.power > PATHS.clean.fit * 3);
  assert.equal(r.delta.mood, -20);
  assert.equal(r.after.energy, 50);
  assert.equal(r.after.mineSpeed, 1, 'one double shift leaves it fit to walk');
  assert.equal(r.after.rage, 0, 'and tiredness never causes rage');
  f.clock.now -= 2 * HOUR - 16 * 60e3; // the 15 minute cooldown only
  f.newDay(); f.barn.train('ann', 'overwork'); f.clock.now += 16 * 60e3;
  const g = f.bug().gym;
  assert.ok(g.energy < 30 && g.tired, `energy ${g.energy}`);
  assert.ok(g.mineSpeed < 1 && g.slow > 0, 'tired: slow in the mine and off the mark');
  assert.equal(g.rage, 0);
  f.newDay();
  assert.throws(() => f.barn.train('ann', 'overwork'), /Too tired for Double Shift/);
});

test('steroids clearly tank mood and make the bug way stronger, with a heavy balk/rage downside', (t) => {
  const f = fixture(t);
  const before = f.bug();
  const r = f.train('roids').gym;
  assert.equal(r.delta.mood, -40, 'mood drops 40 points');
  assert.equal(r.before.needs.mood - r.after.needs.mood, 40);
  assert.equal(r.after.power, 0.12, '+12% damage from one vial');
  assert.ok(r.after.bulk > 0, 'and more health');
  assert.equal(r.cost, 250); assert.equal(f.store.players.ann.bankroll, 2000 - 250);
  assert.ok(r.after.balk >= 0.2); assert.equal(r.after.mineSpeed, 1, 'juice does not tire it'); assert.ok(r.after.rage >= 0.2);
  assert.ok(f.bug().needs.mood < before.needs.mood - 35, 'the Barn mood meter shows it');
  f.train('roids');
  const g = f.bug().gym;
  assert.ok(g.power >= 0.22, `two vials: ${g.power}`);
  assert.ok(g.rage >= 0.45, `rage ${g.rage}`);
  assert.ok(g.balk >= 0.4, `balk ${g.balk}`);
  assert.ok(f.bug().needs.mood <= 15, 'two vials: miserable');
});

test('steroid power is real in the ring: bigger hits and more HP, but it stops listening, so the edge is a modest one', (t) => {
  const f = fixture(t);
  const clean = f.barn.fighter('ann', f.barn.doc.pens.ann);
  assert.equal(clean.gym, undefined, 'an untrained bug carries nothing extra');
  f.train('roids'); f.clock.now -= HOUR; f.train('roids');
  const juiced = f.barn.fighter('ann', f.barn.doc.pens.ann);
  assert.ok(juiced.gym >= 0.22 && juiced.bulk > 0);
  assert.equal(juiced.slow, undefined, 'only a tired bug is slow off the mark');
  assert.ok(juiced.flex >= 0.14 && juiced.flex <= 0.16, `two vials: about one turn in six flexing (${juiced.flex})`);
  const S0 = startBout(clean, clean, 'x'), S1 = startBout({ ...juiced, mood: clean.mood }, clean, 'x'); // same condition: the gym alone
  assert.ok(S1.side[0].boost / S0.side[0].boost >= 1.22, 'damage multiplier');
  assert.ok(S1.maxHp[0] > S0.maxHp[0], 'more health');
  const even = winRate({ ...clean, mood: 90 }, { ...clean, mood: 90 });
  const muscle = winRate({ ...juiced, flex: 0, mood: 90 }, { ...clean, mood: 90 });
  const roided = winRate({ ...juiced, mood: 90 }, { ...clean, mood: 90 });
  assert.ok(muscle > even + 0.25, `the muscle alone: ${muscle} vs mirror ${even}`);
  assert.ok(roided < muscle - 0.15, `the flexing costs it most of that: ${roided} vs ${muscle}`);
  assert.ok(roided > 0.45 && roided < 0.75, `still worth a vial, no longer a sure thing: ${roided}`);
  assert.ok(Math.abs(line({ ...juiced, mood: 90 }, { ...clean, mood: 90 }) - roided) < 0.12, 'the betting line prices the flexing in');
});

test('cool-down flushes roid load and gives Energy back; the dirty edge tapers with it; time does both too', (t) => {
  const f = fixture(t);
  f.train('roids'); f.train('overwork');
  const hot = f.bug().gym;
  const r = f.train('cooldown').gym;
  assert.ok(r.after.roid < hot.roid && r.after.energy > hot.energy);
  assert.ok(r.after.power < hot.power, 'less juice, less power');
  assert.ok(r.after.rage < hot.rage);
  assert.ok(r.delta.mood > 0);
  f.clock.now += 6 * 24 * HOUR;
  const g = f.bug().gym;
  assert.equal(g.roid, 0); assert.equal(g.energy, 100); assert.equal(g.rage, 0); assert.equal(g.mineSpeed, 1);
  assert.ok(g.power > 0, 'Training outlasts the juice');
  assert.throws(() => f.barn.train('ann', 'cooldown'), /Nothing to cool down/);
});

test('cooldowns, money, hunger and limits are enforced', (t) => {
  const f = fixture(t);
  f.barn.train('ann', 'clean');
  f.newDay();
  assert.throws(() => f.barn.train('ann', 'clean'), (e) => e.status === 429);
  f.player.bankroll = 10; f.store.savePlayers();
  assert.throws(() => f.barn.train('ann', 'roids'), /\$|fund|afford|enough/i);
  f.player.bankroll = 2000; f.store.savePlayers();
  assert.ok(trainStep('overwork', { gym: { energy: 50, at: 0 }, needs: { hunger: 90, mood: 90, clean: 90 }, now: 0 }), 'with just enough Energy it still lifts');
  assert.throws(() => trainStep('overwork', { gym: { energy: 49, at: 0 }, needs: { hunger: 90, mood: 90, clean: 90 }, now: 0 }), /Too tired for Double Shift: it takes 50 Energy and it has 49/);
  assert.ok(trainStep('roids', { gym: { energy: 0, at: 0 }, needs: { hunger: 90, mood: 90, clean: 90 }, now: 0 }), 'the vial takes no Energy');
  assert.throws(() => trainStep('clean', { gym: null, needs: { hunger: 2, mood: 90, clean: 90 }, now: 0 }), /hungry/);
  assert.throws(() => trainStep('roids', { gym: { roid: 100, at: 0 }, needs: { hunger: 90, mood: 90, clean: 90 }, now: 0 }), /no room/);
  assert.throws(() => f.barn.train('ann', 'bench-press'), /machine/);
  f.clock.now += 25 * HOUR;
  f.barn.doc.pens.ann.faintedAt = f.clock.now; f.barn.save();
  assert.throws(() => f.barn.train('ann', 'spar'), /fainted/);
});

test('legacy barn.json bugs with no gym fields read as all zeros and fight exactly as before', (t) => {
  const f = fixture(t);
  const pen = f.barn.doc.pens.ann;
  assert.equal(pen.gym, undefined);
  const v = f.bug().gym;
  assert.deepEqual([v.power, v.roid, v.energy, v.tired, v.mineSpeed, v.rage, v.juiced], [0, 0, 100, false, 1, 0, false]);
  assert.deepEqual(gymFighter(undefined, 0), {});
  assert.deepEqual(gymAt(undefined, 123), { fit: 0, roid: 0, energy: 100 });
  assert.deepEqual(gymAt({ fit: 0.1, roid: 0, strain: 60, at: 123 }, 123), { fit: 0.1, roid: 0, energy: 100 }, 'a bug saved with strain and no Energy is rested');
  assert.deepEqual(gymEffects(), { power: 0, bulk: 0, mineSpeed: 1, rage: 0, balk: 0, flex: 0, slow: 0 });
  const fighter = f.barn.fighter('ann', pen);
  for (const k of ['gym', 'bulk', 'slow', 'flex']) assert.equal(k in fighter, false);
  assert.equal(gymView({ junk: true }, 5).power, 0, 'garbage reads as zero');
});

test('mines: a juiced guide balks and a tired one walks slower; both are exposed to the mine, a clean one is not', (t) => {
  const f = fixture(t);
  assert.equal(f.mines.guideBug('ann').gym, undefined, 'clean bug: no gym in the mine');
  f.train('roids'); f.train('roids');
  const guide = f.mines.guideBug('ann');
  assert.ok(guide.gym.mineSpeed === 1 && guide.gym.rage > 0 && guide.gym.balk > 0);
  const tired = gymEffects({ energy: 10 });
  assert.ok(tired.mineSpeed <= 0.7 && tired.balk === 0 && tired.rage === 0, 'tired: slow, never balky or dangerous');
  const s = f.mines.start(f.player, V);
  assert.ok(s.bug.gym, 'the shift hands the page the gym state');
  // the client guide: same corridor, same time, the juiced one gets less far
  const grid = [[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], [1, ...Array(22).fill(0), 1], [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]];
  const maze = { grid, pool: { x: 22, y: 1 }, start: { x: 1, y: 1 } };
  const run = (bug, rng) => {
    const g = new BugGuide(maze, { armed: true, bug, afterMs: 0, rng });
    const p = { x: 2.2, z: 2.2, yaw: 0, elapsedMs: 10 };
    g.update(0.01, p); const x0 = g.x;
    for (let i = 0; i < 400; i++) { p.x = g.x; g.update(0.02, p); }
    return { dist: g.x - x0, events: g.events };
  };
  const clean = run({ species: 'onymacris' }, () => 0.99);
  const slow = run({ species: 'onymacris', gym: { mineSpeed: tired.mineSpeed, balk: 0 } }, () => 0.99);
  assert.ok(slow.dist < clean.dist * 0.8, `tired ${slow.dist} vs clean ${clean.dist}`);
  const balky = run({ species: 'onymacris', gym: { mineSpeed: 1, balk: 1 } }, () => 0);
  assert.ok(balky.events.includes('balk'));
  assert.ok(balky.dist < clean.dist, 'a balk stops it dead for a while');
  assert.ok(BALK_S > 1);
});

function wildFight(f) {
  const s = f.mines.start(f.player, V);
  const wild = s.wilds.find((w) => !w.force);
  assert.ok(wild, 'a wild bug on shift');
  f.pvp.tick(f.player, { ...V, shiftId: s.shiftId });
  Object.assign(f.pvp.presence.get('ann'), wildAt(wild, f.clock.now));
  f.pvp.meetWild(f.player, { shiftId: s.shiftId, wildId: wild.id });
  const battle = f.pvp.battles.get(f.pvp.inBattle.get('ann'));
  assert.ok(battle, 'the fight started');
  return { s, wild, battle };
}

test('roid rage: a juiced bug that KOs a wild bug may kill it before the jar; capture is refused', (t) => {
  const rolls = [];
  const f = fixture(t, { rageInt: (n) => (rolls.push(n), 0) }); // the lowest roll: rage if there is any chance at all
  f.train('roids'); f.train('roids');
  const { battle, wild, s } = wildFight(f);
  assert.ok(battle.rage >= 0.45);
  const log = t.mock.method(console, 'log', () => {});
  battle.fight.S.hp[1] = 0; f.pvp.fights.finish(battle.fight, 0);
  assert.deepEqual(rolls, [10000]);
  assert.equal(battle.over.reason, 'fainted');
  assert.equal(battle.over.rage.killed, battle.wild.name);
  assert.equal(battle.over.jars, undefined, 'no jar phase');
  assert.ok(log.mock.calls.some((c) => /roid rage/.test(c.arguments[0])), 'logged');
  const view = f.pvp.battleView(battle, 'ann');
  assert.ok(view.over.rage, 'the page is told');
  assert.equal(view.jar, undefined, 'no jar button');
  f.shop.buy(f.player, 'jar');
  assert.throws(() => f.pvp.jar(f.player, { battleId: battle.id }), /saw red/);
  assert.equal(f.barn.bugs('ann').length, 1, 'nothing was adopted');
  assert.equal(f.mines.wildsFor(f.mines.doc.active.ann, 'ann').some((w) => w.id === wild.id), false, 'the wild bug is gone from the shift');
  assert.ok(s);
});

test('roid rage misses on a high roll, and a clean bug never rolls: the jar works as before', (t) => {
  const high = fixture(t, { rageInt: () => 9999 });
  high.train('roids');
  const a = wildFight(high).battle;
  a.fight.S.hp[1] = 0; high.pvp.fights.finish(a.fight, 0);
  assert.equal(a.over.rage, undefined); assert.equal(a.over.jars, WILD.throws);

  let rolled = 0;
  const clean = fixture(t, { rageInt: () => (rolled++, 0) });
  clean.train('clean'); clean.train('spar');
  const b = wildFight(clean).battle;
  assert.equal(b.rage, 0, '0% for a clean bug');
  b.fight.S.hp[1] = 0; clean.pvp.fights.finish(b.fight, 0);
  assert.equal(rolled, 0, 'never even rolled');
  assert.equal(b.over.rage, undefined); assert.equal(b.over.jars, WILD.throws);
  clean.shop.buy(clean.player, 'jar');
  const r = clean.pvp.jar(clean.player, { battleId: b.id });
  assert.equal(r.held, true, 'caught as usual');
});

test('rage chance scales with load: noticeable after one vial, dangerous at a full load', () => {
  const at = (roid, energy = 100) => gymEffects({ fit: 0, roid, energy }).rage;
  assert.equal(at(0), 0);
  assert.ok(at(40) >= 0.2 && at(40) < 0.3);
  assert.ok(at(80) >= 0.45);
  assert.equal(at(100), 0.6);
  assert.equal(at(0, 0), 0, 'a spent bug with nothing in it never rages');
  assert.equal(at(40, 0), at(40), 'Energy does not change the chance');
});

test('POST /barn/gym is wired', () => {
  const src = fs.readFileSync(new URL('../server/app.js', import.meta.url), 'utf8');
  assert.match(src, /api\.post\('\/barn\/gym'/);
});

test('one workout per bug per Pacific day: locked until midnight PT, blocked tries cost nothing', (t) => {
  const f = fixture(t);
  assert.equal(f.bug().gym.readyAt, 0, 'a legacy bug with no stamp is ready now');
  assert.equal(f.bug().gym.readyIn, 0);
  assert.equal(f.barn.doc.pens.ann.gymLastAt, undefined);
  const start = f.clock.now, midnight = nextGymMidnight(start), left = midnight - start;
  assert.equal(gymReadyAt(start), midnight);
  assert.ok(left < 24 * HOUR && left > 0, 'the fixture starts late morning PT, so midnight is sooner than 24h');
  f.barn.train('ann', 'clean'); // legacy bug: trains right away
  assert.equal(f.barn.doc.pens.ann.gymLastAt, start, 'stamped at the start of the workout');
  assert.equal(f.bug().gym.readyAt, midnight);
  assert.equal(f.bug().gymReadyAt, midnight);
  f.clock.now = start + 3 * HOUR; // past every per-path cooldown, still the same Pacific day
  const cash = f.store.players.ann.bankroll, pen = structuredClone(f.barn.doc.pens.ann);
  const left3 = midnight - f.clock.now, h = Math.floor(left3 / 3600e3), m = Math.ceil((left3 % 3600e3) / 60e3);
  const wait = m === 60 ? `${h + 1}h 00m` : `${h}h ${String(m).padStart(2, '0')}m`;
  for (const path of PATH_IDS) {
    assert.throws(() => f.barn.train('ann', path), (e) => e.status === 409 && e.code === 'gym_cooldown' && e.data.readyAt === midnight && e.data.readyIn === left3 && e.message.includes(`Next workout in ${wait}`), path);
  }
  assert.equal(f.store.players.ann.bankroll, cash, 'no $250 for a refused vial');
  assert.deepEqual(f.barn.doc.pens.ann, pen, 'a refused try changes nothing on the bug');
  assert.equal(f.bug().gym.readyIn, left3);
  f.clock.now = midnight - 1;
  assert.throws(() => f.barn.train('ann', 'roids'), (e) => e.code === 'gym_cooldown' && e.data.readyIn === 1);
  f.clock.now = midnight;
  const r = f.barn.train('ann', 'roids');
  assert.equal(r.gym.cost, 250);
  assert.equal(f.barn.doc.pens.ann.gymLastAt, midnight, 'a workout at midnight uses the new Pacific day');
  assert.equal(r.gym.after.readyAt, undefined, 'the result card numbers are the gym view only');
  assert.equal(f.bug().gym.readyAt, nextGymMidnight(midnight));
  assert.equal(f.bug().gym.readyIn, nextGymMidnight(midnight) - midnight);
});

test('the daily lock is per bug: a stall mate trains on its own stamp, both unlock at the same midnight PT', (t) => {
  const f = fixture(t);
  const pen = f.barn.doc.pens.ann;
  f.barn.doc.bench.ann = [{ ...structuredClone(pen), bornAt: pen.bornAt + 1, eggAt: (pen.eggAt || pen.bornAt) + 1, name: 'Spare', gym: undefined, gymLastAt: undefined }];
  f.barn.save();
  const ids = f.barn.view('ann').stable.bugs.map((b) => b.id);
  assert.equal(ids.length, 2);
  const [one, two] = ids;
  const start = f.clock.now, midnight = nextGymMidnight(start);
  f.barn.train('ann', 'clean', one);
  assert.throws(() => f.barn.train('ann', 'spar', one), (e) => e.code === 'gym_cooldown');
  f.clock.now += HOUR;
  const r = f.barn.train('ann', 'spar', two);
  assert.equal(r.gym.bug, two);
  const bugs = Object.fromEntries(f.barn.view('ann').stable.bugs.map((b) => [b.id, b]));
  assert.equal(bugs[one].gym.readyAt, midnight);
  assert.equal(bugs[two].gym.readyAt, midnight, 'both wait for the same Pacific midnight');
  assert.equal(bugs[one].gym.readyIn, midnight - f.clock.now);
  assert.equal(bugs[two].gym.readyIn, midnight - f.clock.now);
  assert.throws(() => f.barn.train('ann', 'cooldown', two), (e) => e.code === 'gym_cooldown', 'Cool Down & Stretch is no way around it');
});
