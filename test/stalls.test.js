// Stalls: a barn keeps several bugs, one of them the partner. A stalled bug lives on the partner's clock (only GFR
// Farms stops it), needs looking after and earns XP for it. Any standing bug can be sent to a bout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, STALLS, STALL_COSTS, CARE_XP, DAY_XP, DECAY_PER_HOUR, STARVE_MS, BOUT_XP, STALL_HEAL_PER_HOUR, STALL_HEAL_FED_BONUS, STALL_HEAL_FED_MIN } from '../server/barn.js';

const HOUR = 3600e3, DAY = 24 * HOUR;
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-stalls-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2026-11-16T12:00:00Z') }, now = () => clock.now;
  const store = new Store(dir), accounts = new Accounts({ store, now });
  const barn = new Barn({ store, accounts, now, incubateMs: 1000, eggInt: () => 0 });
  const player = (id, cash = 0) => { const p = store.players[id] = { id, name: id, kind: 'password', login: { username: id }, createdAt: clock.now }; accounts.ensure(p); p.bankroll = cash; store.savePlayers(); return id; };
  /** Pick an egg up and wait for it to hatch. Returns the owner's bugs as the page sees them, partner first. */
  const hatch = (id) => { barn.layEgg(id); clock.now += 2000; return barn.view(id).stable.bugs; };
  let catches = 0;
  const catchWild = (id) => {
    catches++;
    barn.adopt(id, { wildId: `wild-${catches}`, battleId: `fight-${catches}`, species: 'onymacris', level: 1, health: 25 });
    return barn.view(id).stable.bugs;
  };
  return { clock, store, barn, player, hatch, catchWild };
}

test('a barn holds three, the first is the partner, and a paid stall makes room for a fourth', t => {
  const { barn, store, player, hatch, catchWild } = fixture(t), ann = player('ann', 2000);
  hatch(ann);
  assert.equal(barn.rollEgg(ann), false, 'even with two empty stalls');
  assert.throws(() => barn.layEgg(ann), /empty barn/);
  catchWild(ann);
  const bugs = catchWild(ann);
  assert.equal(bugs.length, STALLS);
  assert.deepEqual(bugs.map(b => b.partner), [true, false, false]);
  assert.equal(new Set(bugs.map(b => b.id)).size, 3, 'each has its own id');
  assert.equal(barn.view(ann).pen.id, bugs[0].id, 'pages that know one bug get the partner');
  assert.throws(() => barn.layEgg(ann), /empty barn/);
  assert.equal(catchWild(ann).length, STALLS, 'every stall taken: the catch goes to GFR Farms instead');
  assert.equal(barn.view(ann).stable.farm.length, 1);
  const view = barn.buildStall(ann);
  assert.deepEqual([view.stable.stalls, view.stable.nextStall, store.players[ann].bankroll], [STALLS + 1, STALL_COSTS[1], 2000 - STALL_COSTS[0]]);
  assert.throws(() => barn.buildStall(ann), /need \$2,000/, 'the next one costs more than is left');
  assert.deepEqual(STALL_COSTS, [1500, 2000, 2000], 'the fourth $1,500; the fifth and sixth $2,000 each');
  assert.equal(barn.stalls(ann), STALLS + 1, 'and nothing was built');
  assert.equal(catchWild(ann).length, 4);
  assert.equal(barn.view(ann).stable.farm.length, 1, 'the farm bug stays at the farm until it is brought back');
});

test('a stalled bug gets hungry and bored as fast as the partner, and care still counts for it', t => {
  const { barn, clock, player, hatch, catchWild } = fixture(t), ann = player('ann');
  hatch(ann); const [, stalled] = catchWild(ann);
  const before = barn.view(ann).stable.bugs;
  clock.now += 20 * HOUR;
  const after = barn.view(ann).stable.bugs;
  for (const k of [0, 1]) for (const need of ['hunger', 'mood']) assert.equal(before[k].needs[need] - after[k].needs[need], Math.round(DECAY_PER_HOUR[need] * 20), `bug ${k} ${need}`);
  // Looked after in its stall: the need goes up, the XP is its own, and the partner's cooldown is untouched.
  const xp = after[1].xp, cared = barn.care(ann, 'play', stalled.id).stable.bugs;
  assert.equal(cared[1].xp, xp + CARE_XP);
  assert.ok(cared[1].needs.mood > after[1].needs.mood);
  assert.ok(cared[1].cool.play > 0 && cared[0].cool.play === 0);
  assert.throws(() => barn.care(ann, 'play', 12345), /not in your barn/);
  // Kept fed, its day bonus comes every day like the partner's.
  const fed = barn.care(ann, 'feed', stalled.id).stable.bugs[1].xp;
  clock.now += DAY;
  assert.equal(barn.view(ann).stable.bugs[1].xp, fed + DAY_XP);
});

test('a stall bug left from the old slow clock keeps its needs on load, then drains at the partner\'s pace', t => {
  const { barn, clock, store, player, hatch, catchWild } = fixture(t), ann = player('ann');
  hatch(ann); catchWild(ann);
  // Stalled ten days ago under the old rules: two days on its slow clock, fed and played with one of them ago.
  const pen = barn.doc.bench[ann][0], benchedAt = clock.now - 10 * DAY, ownNow = benchedAt + 2 * DAY;
  pen.benchedAt = benchedAt; pen.bornAt = pen.eggAt = benchedAt - DAY; pen.fedAt = pen.dayXpAt = ownNow - DAY;
  for (const need of ['hunger', 'mood']) pen.stats[need] = { v: 100, at: ownNow - DAY };
  delete barn.doc.stallClockMigrated; barn.save();
  const load = () => new Barn({ store: new Store(store.dir), accounts: new Accounts({ store, now: () => clock.now }), now: () => clock.now, incubateMs: 1000, eggInt: () => 0 });
  const needs = () => load().view(ann).stable.bugs[1].needs;
  assert.deepEqual(needs(), { ...needs(), hunger: Math.round(100 - DECAY_PER_HOUR.hunger * 24), mood: Math.round(100 - DECAY_PER_HOUR.mood * 24) }, 'one day of hunger, as the old clock had it');
  clock.now += 10 * HOUR;
  assert.equal(needs().mood, Math.round(100 - DECAY_PER_HOUR.mood * 34), 'and ten more hours at full pace');
});

test('choosing a partner swaps the two without a jump in either bug\'s needs', t => {
  const { barn, clock, player, hatch, catchWild } = fixture(t), ann = player('ann');
  hatch(ann); catchWild(ann);
  clock.now += 40 * HOUR;
  const [first, second] = barn.view(ann).stable.bugs;
  const after = barn.setPartner(ann, second.id);
  assert.equal(after.pen.id, second.id);
  assert.deepEqual(after.stable.bugs.map(b => [b.id, b.partner, b.needs]), [[second.id, true, second.needs], [first.id, false, first.needs]]);
  assert.equal(barn.setPartner(ann, second.id).pen.id, second.id, 'asking twice is harmless');
});

test('a stalled bug starves as fast as the partner; laying the partner to rest brings the next bug forward', t => {
  const { barn, clock, player, hatch, catchWild } = fixture(t), ann = player('ann');
  hatch(ann); const [, stalled] = catchWild(ann);
  clock.now += STARVE_MS / 2;
  barn.care(ann, 'feed', stalled.id);
  clock.now += STARVE_MS / 2 + DAY;
  let bugs = barn.view(ann).stable.bugs;
  assert.deepEqual(bugs.map(b => b.stage), ['dead', 'creature'], 'three weeks unfed kills the partner; the stall bug was fed halfway');
  const view = barn.bury(ann);
  assert.deepEqual(view.stable.bugs.map(b => [b.id, b.partner]), [[stalled.id, true]]);
  clock.now += STARVE_MS / 2;
  bugs = barn.view(ann).stable.bugs;
  assert.equal(bugs[0].stage, 'dead');
});

test('any standing bug can be sent to a bout, and the fight\'s XP and record land on that bug', t => {
  const { barn, clock, player, hatch, catchWild } = fixture(t), ann = player('ann'), bob = player('bob');
  hatch(ann); const [annPartner, annStalled] = catchWild(ann); const [bobBug] = hatch(bob);
  barn.openBout(ann, { stake: 0, bug: annStalled.id });
  const open = barn.view(bob).bouts[0];
  assert.equal(open.fighter.name, annStalled.name);
  barn.joinBout(bob, open.id, { bug: bobBug.id });
  clock.now += 10 * 60e3; // nobody is watching: it runs to the end
  const [partner, fought] = barn.view(ann).stable.bugs;
  assert.deepEqual([partner.xp, partner.record], [annPartner.xp, { w: 0, l: 0, d: 0 }]);
  assert.ok(fought.xp >= annStalled.xp + BOUT_XP);
  assert.equal(fought.record.w + fought.record.l + fought.record.d, 1);
  assert.equal(barn.view(ann).lastBout.id, open.id, 'the Barn page is handed the newest fight of any of them');
  // A challenge names both bugs.
  clock.now += 2 * HOUR; barn.heal(ann, { bug: annStalled.id }); barn.heal(bob); // the loser has had its hour's rest
  barn.challenge(bob, { to: ann, their: annStalled.id, stake: 0 });
  const sent = barn.view(ann).challenges.incoming[0];
  assert.deepEqual([sent.toBug, sent.toBugName, sent.fromBugName], [annStalled.id, annStalled.name, bobBug.name]);
  barn.acceptChallenge(ann, sent.id);
  clock.now += 10 * 60e3;
  const again = barn.view(ann).stable.bugs[1].record;
  assert.equal(again.w + again.l + again.d, 2);
});

test('injured stall bugs recover 10%/hr base, 20%/hr when fed >= 70, and pause at 0% fed', t => {
  const { barn, clock, player, hatch, catchWild } = fixture(t), ann = player('ann');
  hatch(ann);
  catchWild(ann);
  // Injure both bugs: partner at 40%, stalled at 40% with hunger at 50 (below STALL_HEAL_FED_MIN).
  barn.doc.pens[ann].healthLeft = 40;
  const stalled = barn.doc.bench[ann][0];
  stalled.healthLeft = 40;
  stalled.healthAt = clock.now;
  stalled.stats.hunger = { v: 50, at: clock.now };
  barn.save();

  let view = barn.view(ann).stable.bugs;
  assert.equal(view[0].stallHeal, undefined, 'partner does not passively recover');
  assert.deepEqual(view[1].stallHeal, { rate: STALL_HEAL_PER_HOUR, wellFed: false, paused: false });

  // After 2 hours: partner stays at 40%, stalled recovers 20% -> 60%.
  clock.now += 2 * HOUR;
  view = barn.view(ann).stable.bugs;
  assert.equal(view[0].health, 40);
  assert.equal(view[1].health, 60);

  // Feed the stalled bug above 70: rate doubles to 20%/hr.
  barn.care(ann, 'feed', view[1].id);
  view = barn.view(ann).stable.bugs;
  assert.ok(view[1].needs.hunger >= STALL_HEAL_FED_MIN);
  assert.deepEqual(view[1].stallHeal, { rate: STALL_HEAL_PER_HOUR * STALL_HEAL_FED_BONUS, wellFed: true, paused: false });

  // After 1 hour: recovers 20% -> 80%. After 2 more hours: caps at 100% and clears stallHeal/healthLeft.
  clock.now += HOUR;
  assert.equal(barn.view(ann).stable.bugs[1].health, 80);
  clock.now += 2 * HOUR;
  const full = barn.view(ann).stable.bugs[1];
  assert.equal(full.health, 100);
  assert.equal(full.stallHeal, undefined);
  assert.equal(barn.doc.bench[ann][0].healthLeft, undefined);
  assert.equal(barn.doc.bench[ann][0].healthAt, undefined);

  // At 0% hunger, recovery pauses and feeding later does not retroactively heal.
  const raw = barn.doc.bench[ann][0];
  raw.healthLeft = 30;
  raw.healthAt = clock.now;
  raw.stats.hunger = { v: 0, at: clock.now };
  barn.save();
  assert.deepEqual(barn.view(ann).stable.bugs[1].stallHeal, { rate: 0, wellFed: false, paused: true });
  clock.now += 5 * HOUR;
  assert.equal(barn.view(ann).stable.bugs[1].health, 30);
  barn.care(ann, 'feed', raw.id);
  assert.equal(barn.view(ann).stable.bugs[1].health, 30, 'feeding does not retroactively heal paused time');
});

test('looking at a healing stall bug heals it without rewriting barn.json, and a restart works out the same health', t => {
  const { barn, clock, store, player, hatch, catchWild } = fixture(t), ann = player('ann');
  hatch(ann); catchWild(ann);
  const stalled = barn.doc.bench[ann][0];
  stalled.healthLeft = 40; stalled.healthAt = clock.now; barn.save();
  let saves = 0; const save = store.saveDoc.bind(store);
  store.saveDoc = (name, data) => { if (name === 'barn') saves++; return save(name, data); };
  clock.now += 2 * HOUR;
  assert.equal(barn.view(ann).stable.bugs[1].health, 60, 'two hours at 10%/hr');
  clock.now += 30 * 60e3;
  assert.equal(barn.view(ann).stable.bugs[1].health, 65);
  assert.equal(saves, 0, 'reads never wrote');
  store.saveDoc = save;
  const again = new Barn({ store: new Store(store.dir), accounts: new Accounts({ store, now: () => clock.now }), now: () => clock.now, incubateMs: 1000, eggInt: () => 0 });
  assert.equal(again.view(ann).stable.bugs[1].health, 65, 'from the saved healthAt it comes out the same');
});

test('a table seat reads the partner straight off the pen: no Barn view and no save', t => {
  const { barn, store, player, hatch } = fixture(t), ann = player('ann'), bob = player('bob');
  hatch(ann);
  let views = 0, saves = 0; const view = barn.view.bind(barn), save = store.saveDoc.bind(store);
  barn.view = (...a) => { views++; return view(...a); };
  store.saveDoc = (name, data) => { if (name === 'barn') saves++; return save(name, data); };
  const pen = barn.doc.pens[ann], seat = barn.seatBug(ann);
  assert.deepEqual(Object.keys(seat).sort(), ['fainted', 'level', 'name', 'species', 'speciesName', 'stage', 'style']);
  assert.equal(seat.species, pen.species); assert.equal(seat.fainted, false);
  assert.equal(views + saves, 0);
  assert.equal(barn.seatBug(bob), null, 'nobody home');
  pen.faintedAt = Date.now(); assert.equal(barn.seatBug(ann).fainted, true);
  pen.heesheeHeld = true; assert.equal(barn.seatBug(ann), null, 'held by the Heeshee: not at the table');
});

test('stall recovery excludes fainted bugs and open bouts, and settles on partner swap', t => {
  const { barn, clock, player, hatch, catchWild } = fixture(t), ann = player('ann');
  hatch(ann);
  catchWild(ann);
  // Fainted bug in stall does not recover.
  const stalled = barn.doc.bench[ann][0];
  stalled.faintedAt = clock.now;
  stalled.healthLeft = 0;
  barn.save();
  clock.now += 3 * HOUR;
  assert.equal(barn.view(ann).stable.bugs[1].health, 0);
  assert.equal(barn.view(ann).stable.bugs[1].stallHeal, undefined);

  // Heal it, injure it, and post it in an open bout: paused while waiting in the ring.
  delete stalled.faintedAt;
  stalled.healthLeft = 50;
  stalled.healthAt = clock.now;
  barn.save();
  barn.openBout(ann, { stake: 0, bug: stalled.bornAt });
  assert.equal(barn.view(ann).stable.bugs[1].stallHeal, undefined);
  clock.now += 30 * 60e3;
  assert.equal(barn.view(ann).stable.bugs[1].health, 50);
  barn.cancelBout(ann);

  // Swap an injured partner into a stall, rest 1 hour, then swap it back to partner.
  const partner = barn.doc.pens[ann];
  partner.healthLeft = 50;
  partner.stats.hunger = { v: 80, at: clock.now };
  barn.save();
  barn.setPartner(ann, stalled.bornAt);
  clock.now += HOUR;
  const afterRest = barn.setPartner(ann, partner.eggAt || partner.bornAt);
  assert.equal(afterRest.pen.health, 70, 'partner swap settles 20%/hr well-fed recovery');
  assert.equal(barn.doc.pens[ann].healthAt, undefined);
});
