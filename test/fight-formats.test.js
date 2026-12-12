// The Barn's two fight formats. A bug bout is one named bug against one named bug and nobody subs, money or not.
// A player challenge is squad against squad: up to three bugs a side in a chosen order, the same number on both
// sides, even money or nothing, the next bug walking in after a knockout whoever is steering, and round one waiting
// up to five minutes for the challenger.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, CHALLENGE_HOLD_MS, idOf } from '../server/barn.js';
import { Shop } from '../server/shop.js';
import { Mines } from '../server/mines.js';
import { Pvp } from '../server/pvp.js';
import { Fights, FIGHT } from '../server/fights.js';
import { describeTurn } from '../server/turnCopy.js';
import { challengeMessage, acceptedMessage } from '../server/slack.js';
import { TAUNTS } from '../server/engine/taunts.js';
import { keptOf, keptLine } from '../client/src/barn/evoBadge.js';
import { rivals, canSquad, squadTerms, squadBlocker } from '../client/src/barn/ringModel.js';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-formats-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2026-12-08T12:00:00Z') }, now = () => clock.now;
  const store = new Store(dir), accounts = new Accounts({ store, now });
  const fights = new Fights({ now });
  const barn = new Barn({ store, accounts, fights, now, incubateMs: 1000, eggInt: () => 0 });
  let wild = 0;
  /** A player with `levels.length` standing bugs; the first is the partner. Returns their bug ids in that order. */
  const player = (id, levels = [8], cash = 1000) => {
    const p = store.players[id] = { id, name: id[0].toUpperCase() + id.slice(1), kind: 'password', login: { username: id }, createdAt: clock.now };
    accounts.ensure(p); p.bankroll = cash; store.savePlayers();
    barn.layEgg(id); clock.now += 2000; barn.view(id);
    barn.doc.pens[id].xp = 40 * (levels[0] - 1) ** 2; barn.save();
    for (const level of levels.slice(1)) { wild += 1; clock.now += 5; barn.adopt(id, { wildId: `w${wild}`, battleId: `b${wild}`, species: ['mantispa', 'lamprima', 'sagra'][wild % 3], level }); }
    return barn.view(id).stable.bugs.map((bug) => bug.id);
  };
  const cash = (id) => store.players[id].bankroll;
  /** Run the fight with only `watchers` looking, a second at a time, until it ends. */
  const play = (fight, watchers = []) => {
    for (let guard = 0; guard < 4000 && !fight.over; guard++) { clock.now += 1000; for (const w of watchers) barn.liveFight(w, fight.id); fights.sweep(); }
    assert.ok(fight.over, 'the fight ended');
  };
  return { clock, store, barn, fights, player, cash, play };
}

test('a bug bout is one bug against one bug with no subs, staked or free', (t) => {
  const f = fixture(t);
  const [annLead] = f.player('ann', [8, 8, 8]), [bobLead] = f.player('bob', [8, 8]);
  for (const stake of [0, 50]) {
    f.barn.challenge('ann', { to: 'bob', bug: annLead, their: bobLead, stake });
    const call = f.barn.view('bob').challenges.incoming[0];
    f.barn.acceptChallenge('bob', call.id, { risk: call.risk });
    const fight = f.fights.get(call.id);
    assert.deepEqual(fight.squadEnabled, [false, false], `stake ${stake}`);
    assert.deepEqual(fight.S.party.map((p) => p.length), [1, 1]);
    assert.equal(fight.hold, null, 'a bout starts at once');
    assert.equal(fight.format, undefined);
    assert.equal(f.fights.view(fight, 'bob').canSwap, undefined);
    assert.equal(f.fights.line(fight, 'bob', [], { swap: 1, act: true }), false, 'nobody to tag in');
    f.play(fight);
    assert.ok(!fight.S.rounds.some((r) => r.effect === 'swap'));
    // put both back on their feet for the next stake
    for (const id of ['ann', 'bob']) { const pen = f.barn.doc.pens[id]; delete pen.faintedAt; delete pen.healthLeft; pen.boutAt = 0; } f.barn.save();
  }
});

test('a player challenge requires the same number of bugs in each owner’s chosen order', (t) => {
  const f = fixture(t);
  const ann = f.player('ann', [8, 8, 8]), bob = f.player('bob', [8, 8, 8]);
  const bad = (body, re) => assert.throws(() => f.barn.challengePlayer('ann', body), re);
  bad({ to: 'bob', bugs: [], stake: 0 }, /one to 3/);
  bad({ to: 'bob', bugs: [ann[0], ann[0]], stake: 0 }, /one to 3/);
  bad({ to: 'bob', bugs: [...ann, 99], stake: 0 }, /one to 3/);
  bad({ to: 'bob', bugs: ann, stake: 55 }, /steps of \$10/);
  bad({ to: 'ann', bugs: ann, stake: 0 }, /yourself/);
  bad({ to: 'bob', bugs: ann, stake: 5000 }, /./);

  const order = [ann[2], ann[0]];
  const heard = [];
  f.barn.onChallenge = (facts) => heard.push(facts);
  f.barn.challengePlayer('ann', { to: 'bob', bugs: order, stake: 50 });
  assert.equal(f.cash('ann'), 1000, 'nothing is held until they accept');
  assert.deepEqual(heard.map((x) => [x.toId, x.squad, x.stake]), [['bob', 2, 50]]);
  f.barn.challengePlayer('ann', { to: 'bob', bugs: order, stake: 50 }); // the same again is harmless
  assert.throws(() => f.barn.challengePlayer('ann', { to: 'bob', bugs: order, stake: 0 }), /Withdraw/);

  const seen = f.barn.view('bob').playerChallenges.incoming;
  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0].bugs.map((bug) => bug.id), order);
  assert.equal(seen[0].fit, 2);
  assert.equal(seen[0].line, undefined, 'no betting line on a player challenge');
  assert.equal(f.barn.view('ann').playerChallenges.outgoing[0].toName, 'Bob');
  assert.equal(f.barn.challengeCount('bob'), 1);
  assert.throws(() => f.barn.acceptPlayerChallenge('ann', seen[0].id, { bugs: [ann[0]] }), /expired or been withdrawn/);
  assert.throws(() => f.barn.acceptPlayerChallenge('bob', seen[0].id, { bugs: [] }), /one to 3/);
  for (const bugs of [[bob[0]], bob]) {
    assert.throws(() => f.barn.acceptPlayerChallenge('bob', seen[0].id, { bugs }), /Pick exactly 2 bugs/);
  }
  assert.deepEqual([f.cash('ann'), f.cash('bob')], [1000, 1000], 'a mismatched lineup never takes a stake');
  assert.equal(f.fights.get(seen[0].id), null);

  const gone = [];
  f.barn.onAccepted = (facts) => gone.push(facts);
  f.barn.acceptPlayerChallenge('bob', seen[0].id, { bugs: [bob[1], bob[0]] });
  const fight = f.fights.get(seen[0].id);
  assert.equal(fight.format, 'challenge');
  assert.deepEqual(fight.S.party.map((p) => p.length), [2, 2]);
  assert.deepEqual(fight.S.party[0].map((e) => e.id), order, "the challenger's picks, in their order");
  assert.deepEqual(fight.S.party[1].map((e) => e.id), [bob[1], bob[0]], "the accepter's picks, in their order");
  assert.deepEqual(fight.squadEnabled, [true, true]);
  assert.deepEqual([f.cash('ann'), f.cash('bob')], [950, 950], 'even money, held from both');
  assert.deepEqual(gone, [{ id: seen[0].id, toId: 'ann', from: 'Bob', count: 2, stake: 50, holdMs: CHALLENGE_HOLD_MS }]);
  assert.equal(f.barn.view('bob').playerChallenges.incoming.length, 0);

  f.clock.now += CHALLENGE_HOLD_MS;
  f.play(fight);
  const winner = fight.over.winner, ids = ['ann', 'bob'];
  assert.notEqual(winner, null);
  assert.equal(f.cash(ids[winner]), 1050); assert.equal(f.cash(ids[1 - winner]), 950);
  const receipt = f.store.players.ann.barnBouts.lastBout;
  assert.equal(receipt.stake, 50); assert.equal(receipt.against, 50);
  assert.equal(receipt.you.party, undefined, 'the receipt names the lead, not the whole squad');
  assert.equal(f.barn.view('bob').fights.find((x) => x.id === fight.id)?.format, 'challenge', 'the Ring tags it as a Grudge Match');
});

test('a player challenge waits for every pick, and a one-bug challenge starts without substitutes', (t) => {
  const f = fixture(t);
  const ann = f.player('ann', [8, 8, 8]), bob = f.player('bob', [8, 8, 8]);
  f.barn.challengePlayer('ann', { to: 'bob', bugs: ann, stake: 0 });
  const id = f.barn.view('bob').playerChallenges.incoming[0].id;
  for (const bug of ann) f.barn.penOf('ann', bug).faintedAt = f.clock.now;
  assert.match(f.barn.view('bob').playerChallenges.incoming[0].wait, /no bug standing/);
  assert.throws(() => f.barn.acceptPlayerChallenge('bob', id, { bugs: bob }), /no bug standing/);
  delete f.barn.penOf('ann', ann[1]).faintedAt; delete f.barn.penOf('ann', ann[2]).faintedAt;
  assert.match(f.barn.view('bob').playerChallenges.incoming[0].wait, /needs all 3 bugs fit/);
  assert.throws(() => f.barn.acceptPlayerChallenge('bob', id, { bugs: bob }), /needs all 3 bugs fit/);
  f.barn.dropPlayerChallenge('ann', id);
  f.barn.challengePlayer('ann', { to: 'bob', bugs: [ann[1]], stake: 0 });
  const soloId = f.barn.view('bob').playerChallenges.incoming[0].id;
  f.barn.acceptPlayerChallenge('bob', soloId, { bugs: [bob[2]] });
  const fight = f.fights.get(soloId);
  assert.deepEqual(fight.S.party.map((p) => p.length), [1, 1]);
  assert.equal(fight.S.party[0][0].id, ann[1], 'the one chosen bug leads');
  assert.equal(fight.S.party[1][0].id, bob[2]);
  assert.deepEqual(fight.squadEnabled, [false, false]);
});

test('a saved player challenge closes if any named bug leaves the stable', (t) => {
  const f = fixture(t);
  const ann = f.player('ann', [8, 8]), bob = f.player('bob', [8, 8]);
  f.barn.challengePlayer('ann', { to: 'bob', bugs: ann, stake: 50 });
  const id = f.barn.view('bob').playerChallenges.incoming[0].id;
  f.barn.penOf('ann', ann[1]).stage = 'dead';
  f.barn.save();
  assert.equal(f.barn.view('bob').playerChallenges.incoming.length, 0);
  assert.throws(() => f.barn.acceptPlayerChallenge('bob', id, { bugs: bob }), /expired or been withdrawn/);
  assert.deepEqual([f.cash('ann'), f.cash('bob')], [1000, 1000]);
});

test('either owner can drop a player challenge, and a stranger cannot', (t) => {
  const f = fixture(t);
  const ann = f.player('ann', [8]); f.player('bob', [8]); f.player('cy', [8]);
  f.barn.challengePlayer('ann', { to: 'bob', bugs: ann, stake: 0 });
  const id = f.barn.doc.playerChallenges[0].id;
  assert.throws(() => f.barn.dropPlayerChallenge('cy', id), /not your challenge/);
  f.barn.dropPlayerChallenge('bob', id);
  assert.equal(f.barn.doc.playerChallenges.length, 0);
  f.barn.challengePlayer('ann', { to: 'bob', bugs: ann, stake: 0 });
  f.clock.now += 25 * 3600e3; f.barn.view('bob');
  assert.equal(f.barn.doc.playerChallenges.length, 0, 'it stands for a day');
});

test('a Grudge Match can carry a taunt: shown to the accepter and quoted in Slack; only one from the list', (t) => {
  const f = fixture(t);
  const ann = f.player('ann', [8]); f.player('bob', [8]);
  assert.throws(() => f.barn.challengePlayer('ann', { to: 'bob', bugs: ann, stake: 0, taunt: TAUNTS.length }), /Name a player/);
  assert.throws(() => f.barn.challengePlayer('ann', { to: 'bob', bugs: ann, stake: 0, taunt: 'your mum' }), /Name a player/);
  const told = [];
  f.barn.onChallenge = (facts) => told.push(facts);
  f.barn.challengePlayer('ann', { to: 'bob', bugs: ann, stake: 0, taunt: 2 });
  assert.equal(f.barn.view('bob').playerChallenges.incoming[0].taunt, TAUNTS[2]);
  assert.equal(told[0].taunt, TAUNTS[2]);
  const msg = challengeMessage(told[0], { publicUrl: 'https://x' });
  assert.ok(msg.text.includes(TAUNTS[2]) && msg.blocks[0].text.text.includes(TAUNTS[2]), 'the call-out quotes it');
  f.barn.dropPlayerChallenge('ann', f.barn.doc.playerChallenges[0].id);
  f.barn.challengePlayer('ann', { to: 'bob', bugs: ann, stake: 0 });
  assert.equal(f.barn.view('bob').playerChallenges.incoming[0].taunt, undefined, 'no taunt is fine');
});

test('a Grudge Match left to run out is brought up for a week; a decline, or one the challenger could not fight, is not', (t) => {
  const f = fixture(t);
  const ann = f.player('ann', [8]); f.player('bob', [8]); f.player('cy', [8]);
  f.barn.challengePlayer('ann', { to: 'bob', bugs: ann, stake: 0 });
  f.barn.challengePlayer('ann', { to: 'cy', bugs: ann, stake: 0 });
  f.barn.dropPlayerChallenge('cy', f.barn.doc.playerChallenges.find((c) => c.to === 'cy').id); // Cy declined
  f.clock.now += 25 * 3600e3;
  const mine = f.barn.view('ann'), theirs = f.barn.view('bob');
  assert.deepEqual(mine.rivals.bob.rot, { by: 'them', at: mine.rivals.bob.rot.at });
  assert.deepEqual(theirs.rivals.ann.rot.by, 'you');
  assert.equal(mine.rivals.cy.rot, undefined, 'a decline is not a snub');
  assert.deepEqual(mine.rots.map((r) => [r.by, r.on]), [['Bob', 'Ann']], 'the last day of them, for Lately');
  f.clock.now += 2 * 86400e3;
  assert.deepEqual(f.barn.view('ann').rots, [], 'Lately only for a day');
  assert.equal(f.barn.view('ann').rivals.bob.rot.by, 'them', 'the row for a week');
  f.clock.now += 6 * 86400e3;
  assert.equal(f.barn.view('ann').rivals.bob.rot, undefined);
  // held up on the challenger's side: no snub
  f.barn.challengePlayer('ann', { to: 'cy', bugs: ann, stake: 500 });
  f.store.players.ann.bankroll = 0; f.store.savePlayers();
  f.clock.now += 25 * 3600e3;
  assert.equal(f.barn.view('ann').rivals.cy.rot, undefined, 'Ann could not cover it, so Cy is off the hook');
});

test('in the barn now: a friend whose Barn page looked in the last 20 seconds, and only from the page', (t) => {
  const f = fixture(t);
  f.player('ann', [8]); f.player('bob', [8]);
  assert.equal(f.barn.view('ann').rivals.bob.here, undefined);
  f.barn.view('bob', { seen: true });
  assert.equal(f.barn.view('ann').rivals.bob.here, true);
  f.clock.now += 21e3;
  assert.equal(f.barn.view('ann').rivals.bob.here, undefined, 'gone after 20 s');
  f.barn.view('bob');
  assert.equal(f.barn.view('ann').rivals.bob.here, undefined, 'a look from elsewhere (no seen) does not count');
});

test('round one waits five minutes for the challenger, and starts the moment they open the fight', (t) => {
  for (const early of [false, true]) {
    const f = fixture(t);
    const ann = f.player('ann', [8, 8]), bob = f.player('bob', [8, 8]);
    f.barn.challengePlayer('ann', { to: 'bob', bugs: ann, stake: 0 });
    const id = f.barn.doc.playerChallenges[0].id;
    f.barn.acceptPlayerChallenge('bob', id, { bugs: bob });
    const fight = f.fights.get(id);
    assert.equal(fight.hold.side, 0);
    f.clock.now += 60e3;
    const waiting = f.barn.liveFight('bob', id).fight;
    assert.equal(waiting.hold.name, 'Ann');
    assert.equal(waiting.hold.msLeft, CHALLENGE_HOLD_MS - 60e3);
    f.barn.lineUp('bob', id, { moves: ['basic'], act: true });
    f.clock.now += 60e3; f.fights.sweep(); // nobody is watching now: a fight not on hold would run to its end here
    assert.equal(fight.S.rounds.length, 0, 'nothing happens while it waits');
    assert.equal(fight.over, null);
    if (early) {
      const mine = f.barn.liveFight('ann', id).fight;
      assert.equal(mine.hold, undefined, 'she is here: the wait is over');
      assert.equal(fight.hold, null);
      assert.equal(fight.nextAt, f.clock.now + FIGHT.introMs);
      assert.equal(f.barn.liveFight('bob', id).fight.hold, undefined);
    } else {
      f.clock.now = fight.hold.until - 1; f.fights.sweep();
      assert.equal(fight.S.rounds.length, 0, 'still waiting at 4:59');
      f.clock.now += 1; assert.equal(f.barn.liveFight('bob', id).fight.hold, undefined, 'five minutes are up');
    }
    f.clock.now += FIGHT.introMs; f.barn.liveFight('bob', id); f.fights.sweep();
    assert.ok(fight.S.rounds.length > 0, 'round one');
  }
});

test('an absent side is played by the AI: its next bug walks in after a knockout, in order, and it never tags out on purpose', (t) => {
  const f = fixture(t);
  const ann = f.player('ann', [6, 6, 6]), bob = f.player('bob', [9, 9, 9]);
  f.barn.challengePlayer('ann', { to: 'bob', bugs: ann, stake: 0 });
  const id = f.barn.doc.playerChallenges[0].id;
  f.barn.acceptPlayerChallenge('bob', id, { bugs: bob });
  const fight = f.fights.get(id);
  f.clock.now += CHALLENGE_HOLD_MS; // ann never turns up
  f.play(fight, ['bob']);
  assert.deepEqual(fight.turnMode, [false, false], 'nobody picked a move by hand');
  const swaps = fight.S.rounds.filter((r) => r.effect === 'swap');
  assert.ok(swaps.length >= 2, 'bugs walked in after knockouts');
  assert.ok(swaps.every((r) => r.koSwap), 'the AI never tags out on purpose');
  for (const side of [0, 1]) assert.deepEqual(swaps.filter((r) => r.by === side).map((r) => r.swapTo), swaps.filter((r) => r.by === side).map((_, n) => n + 1), 'in walking order');
  const loser = 1 - fight.over.winner, ids = ['ann', 'bob'];
  assert.ok(fight.S.party[loser].every((e) => e.hp <= 0), 'it ends when a whole squad is down');
  assert.ok(f.barn.bugs(ids[loser]).every((pen) => pen.faintedAt), "the loser's three all need the Bug Center");
  assert.ok(f.barn.bugs(ids[1 - loser]).some((pen) => !pen.faintedAt));
});

test('the challenger can walk in at any round and take the controls from the AI', (t) => {
  const f = fixture(t);
  const ann = f.player('ann', [8, 8]), bob = f.player('bob', [8, 8]);
  f.barn.challengePlayer('ann', { to: 'bob', bugs: ann, stake: 0 });
  const id = f.barn.doc.playerChallenges[0].id;
  f.barn.acceptPlayerChallenge('bob', id, { bugs: bob });
  const fight = f.fights.get(id);
  f.clock.now = fight.hold.until - 1000; f.barn.liveFight('bob', id); // bob sat through the wait; ann never came
  for (let n = 0; n < 60 && fight.S.turn < 4; n++) { f.clock.now += 1000; f.barn.liveFight('bob', id); f.fights.sweep(); }
  assert.ok(fight.S.turn >= 4 && !fight.over, 'two rounds in, the AI in her corner');
  assert.equal(fight.turnMode[0], false);
  const mine = f.barn.liveFight('ann', id, fight.S.rounds.length, { turnMode: true }).fight;
  assert.equal(mine.turnMode, true); assert.equal(mine.canSwap, true);
  f.clock.now = Math.max(f.clock.now, fight.animUntil) + 1;
  const before = fight.S.rounds.length;
  f.barn.lineUp('ann', id, { swap: 1, act: true }); // a tag-out, which only a hand can do
  f.barn.lineUp('bob', id, { moves: ['basic'], act: true });
  const tag = fight.S.rounds.slice(before).find((r) => r.by === 0 && r.effect === 'swap');
  assert.ok(tag && !tag.koSwap, 'her pick was played');
  assert.equal(fight.S.active[0], 1);
});

test('a plain fight runner still leaves the knockout sub to a corner picking by hand', () => {
  let now = 1e9;
  const fights = new Fights({ now: () => now });
  const weak = { species: 'menacanthus', name: 'Glass', level: 1, health: 5 }, back = { species: 'sagra', name: 'Back', level: 9 }, foe = { species: 'lamprima', name: 'Foe', level: 12 };
  const run = (autoSub) => {
    const fight = fights.start({ id: `k${autoSub}`, kind: 'mine', players: ['a', null], fighters: [{ ...weak, party: [weak, back] }, foe], seed: 'ko', squadEnabled: [true, false], autoSub });
    now += 1000; fights.sweep();
    return fight.S.rounds.some((r) => r.koSwap);
  };
  assert.equal(run(false), false, 'wild and Circuit fights are unchanged');
  assert.equal(run(true), true);
});

test('mine PvP gives a miner who looks away their next bug too', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-formats-pvp-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2026-12-08T19:00:00Z') }, now = () => clock.now;
  const store = new Store(dir), accounts = new Accounts({ store, now });
  const barn = new Barn({ store, accounts, now, incubateMs: 1000, eggInt: () => 0 });
  const shop = new Shop({ store, accounts, barn, now });
  const mines = new Mines({ store, accounts, barn, now, randInt: () => 0 });
  const pvp = new Pvp({ store, accounts, mines, shop, barn, avatars: null, now, randInt: (n) => Math.floor(n / 2) });
  for (const id of ['ann', 'bob']) {
    const p = store.players[id] = { id, name: id, kind: 'password', login: { username: id }, createdAt: clock.now };
    accounts.ensure(p); store.savePlayers();
    barn.layEgg(id); clock.now += 2000; barn.view(id); barn.doc.pens[id].xp = 40 * 7 ** 2;
  }
  for (const pid of ['ann', 'bob']) barn.adopt(pid, { wildId: 'w-' + pid, battleId: 'b-' + pid, species: 'sagra', level: 8 });
  const battle = pvp.startBattle('two-each', 'ann', 'bob', ['ann', 'bob'].map(pid => barn.party(pid)));
  assert.equal(battle.fight.autoSub, true);
  assert.equal(battle.fight.S.party[0].length, 2);
  battle.fight.S.hp[0] = 1;
  clock.now += 60e3; pvp.fights.sweep(); // both miners have looked away
  assert.ok(battle.fight.S.rounds.some((r) => r.by === 0 && r.koSwap), "ann's second bug walked in on its own");
});

test('alerts: the challenge and the "accepted, you have five minutes" note read right', () => {
  const sent = describeTurn({ game: 'barn', id: 'x', from: 'Ann', squad: 3, stake: 50 });
  assert.equal(sent.title, 'Ann wants a Grudge Match');
  assert.match(sent.lines[0], /^3 bugs a side, \$50 each/);
  const go = describeTurn({ game: 'barn', id: 'x', from: 'Bob', go: true });
  assert.equal(go.tag, 'barn-go:x'); assert.match(go.title, /Bob took your Grudge Match/); assert.match(go.lines[0], /five minutes/);
  assert.match(challengeMessage({ id: 'x', from: 'Ann', squad: 1, bug: 'Pip', stake: 0 }, { publicUrl: 'https://x' }).blocks[0].text.text, /One bug a side, led by Pip\. No money/);
  assert.match(challengeMessage({ id: 'x', from: 'Ann', squad: 3, bug: 'Pip', stake: 0 }, { publicUrl: 'https://x' }).blocks[0].text.text, /\n3 bugs a side/);
  assert.match(acceptedMessage({ from: 'Bob', count: 2, stake: 50, holdMs: CHALLENGE_HOLD_MS }, { publicUrl: 'https://x' }).text, /waits 5 minutes/);
  assert.equal(describeTurn({ game: 'barn', id: 'x', from: 'Ann', bug: 'Pip', yours: 'Dot', stake: 0 }).title, "Ann's bug has called out yours", 'a bug bout challenge reads as before');
});

test('ring model: who you can call out, which of your bugs can go, and the words on the sheet', () => {
  const bug = (over = {}) => ({ id: 1, stage: 'creature', arena: true, species: 'sagra', ...over });
  const b = { bankroll: 40, stable: { bugs: [bug()] }, roster: [
    { ownerId: 'me', owner: 'Me', fights: true }, { ownerId: 'bob', owner: 'Bob', fights: true }, { ownerId: 'bob', owner: 'Bob', fights: false },
    ...[1, 2, 3, 4].map(() => ({ ownerId: 'cy', owner: 'Cy', fights: true })), { ownerId: 'di', owner: 'Di', fights: false }] };
  assert.deepEqual(rivals(b, 'me'), [{ id: 'cy', name: 'Cy', bugs: 3 }, { id: 'bob', name: 'Bob', bugs: 1 }]);
  assert.equal(canSquad(bug()), true);
  for (const off of [{ fainted: true }, { arena: false }, { heesheeHeld: true }, { species: 'steeze' }, { stage: 'egg' }]) assert.equal(canSquad(bug(off)), false, JSON.stringify(off));
  assert.equal(squadBlocker({ b, picked: [1], stake: 0 }), 'Pick who you are calling out.');
  assert.equal(squadBlocker({ b, target: { id: 'bob' }, picked: [], stake: 0 }), 'Pick at least one bug.');
  assert.equal(squadBlocker({ b, target: { id: 'bob' }, picked: [1], stake: 50 }), 'You need $50 for this one.');
  assert.equal(squadBlocker({ b, target: { id: 'bob' }, picked: [1], stake: 40 }), '');
  assert.equal(squadBlocker({ b, accepting: true, challenge: { wait: 'Waiting — Bob is in a fight' }, picked: [1] }), 'Waiting — Bob is in a fight');
  assert.equal(squadBlocker({ b, accepting: true, challenge: { bugs: [{}, {}] }, picked: [1] }), 'Pick exactly 2 bugs for this challenge.');
  assert.match(squadTerms({ count: 2, stake: 50 }), /^2 bugs a side · \$50 each · winner takes \$100$/);
  assert.match(squadTerms({ count: 1, stake: 0 }), /^One bug a side · No money/);
});

// The mine party: the partner and the two picked to come along, saved with the barn and used as the squad in the mine.
function mineFixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-party-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2026-12-08T19:00:00Z') }, now = () => clock.now;
  const store = new Store(dir), accounts = new Accounts({ store, now });
  const barn = new Barn({ store, accounts, now, incubateMs: 1000, eggInt: () => 0 });
  const shop = new Shop({ store, accounts, barn, now });
  const mines = new Mines({ store, accounts, barn, now, randInt: () => 0 });
  const pvp = new Pvp({ store, accounts, mines, shop, barn, avatars: null, now, randInt: (n) => Math.floor(n / 2) });
  let n = 0;
  /** A miner with a partner and `more` other stall bugs. Their bug ids, partner first. */
  const miner = (id, more = 0) => {
    const p = store.players[id] = { id, name: id, kind: 'password', login: { username: id }, createdAt: clock.now };
    accounts.ensure(p); store.savePlayers();
    barn.layEgg(id); clock.now += 2000; barn.view(id); barn.doc.pens[id].xp = 40 * 7 ** 2;
    barn.doc.stalls[id] = 4; barn.save();
    for (let i = 0; i < more; i++) { n += 1; clock.now += 5; barn.adopt(id, { wildId: `w${n}`, battleId: `b${n}`, species: ['mantispa', 'lamprima', 'sagra', 'chrysochroa'][i % 4], level: 8 }); }
    return barn.view(id).stable.bugs.map((bug) => bug.id);
  };
  return { clock, store, barn, pvp, miner };
}

test('the mine party is the partner and two picks, kept until changed, and never blocks a fight', (t) => {
  const f = mineFixture(t), [partner, b1, b2, b3] = f.miner('ann', 3), stable = () => f.barn.view('ann').stable;
  assert.equal(stable().bugs.length, 4);
  assert.deepEqual(stable().party, [partner, b1, b2], 'nothing saved: the partner and the next two, as before');
  assert.deepEqual(stable().partyPicks, []);
  assert.deepEqual(f.barn.setParty('ann', { bugs: [b3, b1] }).stable.party, [partner, b3, b1], 'the two picked, in the order picked');
  assert.deepEqual(new Barn({ store: f.store, accounts: null, now: () => f.clock.now }).party('ann').map(idOf), [partner, b3, b1], 'saved with the barn');
  assert.deepEqual(f.barn.setParty('ann', { bugs: [partner, b3] }).stable.partyPicks, [b3], 'the partner is always in: naming it is not a pick');
  assert.deepEqual(stable().party, [partner, b3, b1], 'one pick short: the next fit bug fills in');
  assert.throws(() => f.barn.setParty('ann', { bugs: [b1, b2, b3] }), /partner makes three/);
  assert.throws(() => f.barn.setParty('ann', { bugs: [12345] }), /hatched, living bug of yours/);
  f.miner('bob', 1);
  assert.throws(() => f.barn.setParty('bob', { bugs: [b1] }), /of yours/, "not somebody else's bug");

  f.barn.setParty('ann', { bugs: [b3, b2] });
  f.barn.penOf('ann', b3).faintedAt = f.clock.now;
  assert.deepEqual(stable().party, [partner, b2, b1], 'a fainted pick is skipped and the next fit bug comes instead');
  assert.deepEqual(stable().partyPicks, [b3, b2], 'the pick is kept for when it is back up');
  delete f.barn.penOf('ann', b3).faintedAt;
  f.barn.setPartner('ann', b3);
  assert.deepEqual(stable().party, [b3, b2, b1], 'a pick made partner leads, and the next fit bug in stall order fills the gap');
  f.barn.doc.pens.ann.faintedAt = f.clock.now;
  assert.deepEqual(stable().party, [b2, b1, partner], 'a fainted partner sits out; the rest still go');
});

test('wild fights can bring mine party reserves, whichever bug leads', (t) => {
  const f = mineFixture(t), [partner, b1, b2, b3] = f.miner('ann', 3);
  f.barn.setParty('ann', { bugs: [b3, b2] });
  assert.deepEqual(f.barn.partyFighters('ann', f.barn.penOf('ann', partner)).list.map((x) => x.id), [partner, b3, b2]);
  assert.deepEqual(f.barn.partyFighters('ann', f.barn.penOf('ann', b2)).list.map((x) => x.id), [b2, partner, b3], 'another of the three leads; the partner is next');
  assert.deepEqual(f.barn.partyFighters('ann', f.barn.penOf('ann', b1)).list.map((x) => x.id), [b1, partner, b3], 'a bug from outside the party can still be sent: it leads two of them');
});

test('a wild bug of a species you keep says so, and one you do not is new', (t) => {
  const f = mineFixture(t), [, b1] = f.miner('ann', 2);
  assert.equal(f.barn.keeps('ann', 'chrysochroa'), null);
  assert.deepEqual(f.barn.keeps('ann', 'mantispa'), { name: f.barn.penOf('ann', b1).name || 'Mantispa', level: 8, evo: 0 });
  f.barn.adopt('ann', { wildId: 'wx', battleId: 'bx', species: 'mantispa', level: 3 });
  const second = f.barn.bugs('ann').at(-1); second.evo = 1; second.name = 'Gerald';
  assert.deepEqual(f.barn.keeps('ann', 'mantispa'), { name: 'Gerald', level: 3, evo: 1 }, 'the one further along is the one named');
  const stable = f.barn.view('ann').stable;
  assert.equal(keptLine(keptOf(stable, 'mantispa')), 'You have one: Gerald · Lv 3 · Stage II');
  assert.equal(keptLine(keptOf(stable, 'chrysochroa')), 'New to your barn');
  assert.equal(keptLine(keptOf({ bugs: [], farm: [{ species: 'sagra', name: 'Dot', level: 5, evo: 0 }] }, 'sagra')), 'You have one: Dot · Lv 5 · at the farm');
  assert.equal(keptOf({ bugs: [{ species: 'sagra', stage: 'egg' }] }, 'sagra'), null, 'an egg does not count');
});
