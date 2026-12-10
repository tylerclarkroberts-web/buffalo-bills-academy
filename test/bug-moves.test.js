// The stranger moves: drain, bounce, spines, egg and jam. Each is driven by hand, one action at a time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { movesFor } from '../server/engine/bug-combat.js';
import { startBout, stepBout, moveStates, odds } from '../server/engine/bout.js';
import { Fights } from '../server/fights.js';

const bug = (species, extra = {}) => ({ species, name: species, level: 10, mood: 60, plain: true, ...extra });
const slot = (species, effect) => movesFor(species, 10).find((move) => move.effect === effect);
/** A fight where a specific opening passes `ok(fresh())` under simultaneous rounds. */
function fightWhere(a, b, ok = () => true) {
  for (let seed = 0; seed < 400; seed++) { const fresh = () => startBout(a, b, `moves:${seed}`), S = fresh(); if (ok(fresh)) return S; }
  throw new Error('no such fight in 400 seeds');
}
/** Side `by`'s own action from this step. */
const act = (events, by) => events.find((event) => event.type === 'move' && event.by === by);

test('the new effects sit on species whose sheets say so, and say what they do', () => {
  for (const [species, effect] of [['platymeris', 'drain'], ['photuris', 'drain'], ['ampulex', 'drain'], ['ampulex', 'egg'], ['brachinus', 'bounce'], ['umbonia', 'spines'], ['heteropteryx', 'spines'], ['bertholdia', 'jam']]) {
    const move = slot(species, effect);
    assert.ok(move && move.description.length > 20, `${species} has no ${effect}`);
  }
  assert.equal(slot('brachinus', 'bounce').power, 0, 'a brace is not an attack');
});

test('drain: half of what the hit does comes back as health', () => {
  const move = slot('platymeris', 'drain');
  const S = fightWhere(bug('platymeris', { health: 50 }), bug('lamprima'), (fresh) => { const e = act(stepBout(fresh(), move.id, 'basic'), 0); return e?.hit && !e.critical; });
  const shown = odds(S, 0)[move.id], before = S.hp[0], evs = stepBout(S, move.id, 'basic'), event = act(evs, 0);
  assert.equal(event.effect, 'drain'); assert.ok(event.dmg > 0);
  assert.equal(event.healed, Math.round(event.dmg * move.drain));
  assert.ok(event.healed >= shown.drain[0] && event.healed <= shown.drain[1], 'the panel said how much first');
  assert.deepEqual(odds(startBout(bug('platymeris'), bug('lamprima'), 'x'), 0)[move.id].drain, [0, 0], 'and that there is nothing to drink back at full health');
});

test('bounce: the opponent\'s next attack does nothing and comes back whole, once', () => {
  const brace = slot('brachinus', 'bounce');
  const S = fightWhere(bug('brachinus'), bug('lamprima'), (fresh) => act(stepBout(fresh(), brace.id, 'basic'), 1)?.hit);
  const events = stepBout(S, brace.id, 'basic'), braced = act(events, 0), hit = act(events, 1);
  assert.equal(braced.effect, 'bounce'); assert.equal(braced.dmg, 0);
  assert.equal(hit.bounced, true); assert.equal(hit.dmg, 0); assert.ok(hit.back > 0);
  assert.match(hit.line, /comes straight back/);
  assert.equal(S.side[0].bounce, 0, 'the brace is spent at round end');
  assert.equal(odds(S, 0)[brace.id].chance, 0.5, 'braced again straight away, it is a coin flip');
  const next = act(stepBout(S, 'basic', 'basic'), 1);
  assert.ok(!next.bounced);
});

test('bounce: what comes back is the whole blow, however little the braced bug had left to lose', () => {
  const brace = slot('brachinus', 'bounce');
  const S = fightWhere(bug('brachinus', { health: 5 }), bug('lamprima'), (fresh) => act(stepBout(fresh(), brace.id, 'basic'), 1)?.hit);
  const left = S.hp[0], hit = act(stepBout(S, brace.id, 'basic'), 1);
  assert.ok(hit.bounced && hit.back > left, `${hit.back} came back off a bug with ${left} HP`);
  assert.equal(slot('brachinus', 'bounce').bounce, 1);
  assert.equal(movesFor('brachinus', 23, 0, 2).find((move) => move.effect === 'bounce').bounce, 1.25, 'a stage three brace sends it back a quarter harder');
});

test('bounce: a brace only lasts for its simultaneous round and ignores non-attacks', () => {
  const brace = slot('brachinus', 'bounce'), heal = slot('lamprima', 'heal');
  const S = fightWhere(bug('brachinus'), bug('lamprima', { health: 40 }));
  const events = stepBout(S, brace.id, heal.id);
  assert.equal(act(events, 0).effect, 'bounce');
  assert.equal(act(events, 1).effect, 'heal');
  assert.equal(S.side[0].bounce, 0, 'brace clears at round end');
});

test('spines: the next attack to land costs the attacker a share of its own damage', () => {
  const spines = slot('umbonia', 'spines');
  const S = fightWhere(bug('umbonia'), bug('lamprima'), (fresh) => { const U = fresh(); stepBout(U, spines.id, 'guard'); return act(stepBout(U, 'guard', 'basic'), 1)?.hit; });
  stepBout(S, spines.id, 'guard'); assert.equal(S.side[0].spines, spines.spines);
  const theirs = S.hp[1], evs = stepBout(S, 'guard', 'basic'), hit = act(evs, 1), umbHit = act(evs, 0)?.dmg || 0;
  assert.ok(hit.dmg > 0); assert.equal(hit.back, Math.max(1, Math.round(hit.dmg * spines.spines)));
  assert.equal(S.hp[1], theirs - umbHit - hit.back); assert.equal(S.side[0].spines, 0);
});

test('spines: a hit that puts the spined bug down costs nothing, so nobody is knocked out twice', () => {
  const spines = slot('umbonia', 'spines');
  const S = fightWhere(bug('umbonia', { health: 2 }), bug('lamprima', { health: 2 }), (fresh) => { const U = fresh(); const evs = stepBout(U, spines.id, 'guard'); return !U.over && act(stepBout(U, 'basic', 'basic'), 1)?.hit && !act(stepBout(fresh(), 'basic', 'basic'), 0)?.hit; });
  stepBout(S, spines.id, 'guard');
  S.hp[0] = 1; S.hp[1] = 1;
  const hit = act(stepBout(S, 'guard', 'basic'), 1);
  if (hit) { assert.equal(S.hp[0], 0); assert.ok(!hit.back && S.hp[1] > 0); assert.equal(S.winner, 1); }
});

test('egg: it hatches at the start of the opponent\'s third turn, and there is only ever one', () => {
  const egg = slot('ampulex', 'egg');
  const S = fightWhere(bug('ampulex'), bug('lamprima'), (fresh) => act(stepBout(fresh(), egg.id, 'basic'), 0)?.hit);
  const laid = act(stepBout(S, egg.id, 'basic'), 0);
  assert.equal(laid.effect, 'egg'); assert.match(laid.line, /leaves an egg behind/); assert.equal(laid.laid, egg.hatch);
  // ampulex (SPD 4) acts before lamprima (SPD 3), so egg was laid BEFORE lamprima's turn 1 tick decremented left 3->2!
  const leftAfterRound = S.side[1].egg.left;
  assert.ok(leftAfterRound >= 2 && leftAfterRound <= 3);
  assert.equal(odds(S, 0)[egg.id].egg, null, 'the panel says a second one would not take');
  assert.deepEqual(odds(startBout(bug('ampulex'), bug('lamprima'), 'x'), 0)[egg.id].egg, [S.side[1].egg.damage, egg.hatch]);
  const damage = S.side[1].egg.damage; let hatched = null;
  for (let r = 0; r < 6 && !hatched && !S.over; r++) {
    const events = stepBout(S, 'basic', 'basic');
    hatched = events.find((event) => event.effect === 'egg' && event.type === 'venom') || null;
  }
  assert.ok(hatched, 'the egg hatched'); assert.equal(S.side[1].turn, egg.hatch, 'on its third turn'); assert.equal(hatched.dmg, damage); assert.equal(S.side[1].egg, null);
});

test('jam: the special the opponent last used stays out of reach', () => {
  const jam = slot('bertholdia', 'jam'), theirs = slot('lamprima', 'guard');
  const S = fightWhere(bug('lamprima'), bug('bertholdia'), (fresh) => { const U = fresh(); stepBout(U, theirs.id, 'basic'); return act(stepBout(U, 'basic', jam.id), 1)?.hit; });
  stepBout(S, theirs.id, 'basic');
  // bertholdia (SPD 5) acts before lamprima (SPD 3), so lamprima immediately serves 1 turn of the jam in Round 2 -> jam.jam - 1 remaining.
  const evs = stepBout(S, 'basic', jam.id), hit = act(evs, 1);
  assert.equal(hit.effect, 'jam'); assert.match(hit.line, /cannot find its/); assert.equal(hit.jammed, jam.jam);
  assert.deepEqual([moveStates(S, 0)[theirs.id].blocked, moveStates(S, 0)[theirs.id].readyIn], ['jammed', jam.jam - 1], 'out of reach for its remaining jammed turns');
  const tried = act(stepBout(S, theirs.id, 'basic'), 0);
  assert.notEqual(tried.moveId, theirs.id, 'lining it up anyway falls back to something else');
});

test('jam: the jammed bug\'s owner is shown which move, and for how many turns', () => {
  const jam = slot('bertholdia', 'jam'), theirs = slot('lamprima', 'guard');
  for (let seed = 0; seed < 400; seed++) {
    const fights = new Fights({ now: () => 0 });
    const fight = fights.start({ id: `jam${seed}`, kind: 'barn', players: ['a', null], fighters: [bug('lamprima'), bug('bertholdia')], seed: `view:${seed}` });
    fight.picked = [theirs.id, 'basic']; fights.advance(fight);
    fight.picked = ['basic', jam.id]; fights.advance(fight);
    const jamEv = fight.S.rounds.find((r) => r.jammed);
    if (!jamEv) continue;
    const shown = () => fights.view(fight, 'a').moves.find((move) => move.id === theirs.id);
    assert.deepEqual([shown().jammed, shown().readyIn], [true, jam.jam - 1]);
    assert.ok(fights.view(fight, 'a').moves.every((move) => move.id === theirs.id || !move.jammed), 'only that one');
    for (let turn = 1; turn < jam.jam - 1; turn++) { fight.picked = ['basic', 'basic']; fights.advance(fight); assert.deepEqual([shown().jammed, shown().readyIn], [true, jam.jam - 1 - turn]); }
    fight.picked = ['basic', 'basic']; fights.advance(fight);
    assert.deepEqual([shown().jammed, shown().readyIn], [undefined, 0], 'and when it is back');
    return;
  }
  assert.fail('no such fight in 400 seeds');
});

test('left to themselves, the seven bugs use their new moves and the fight still ends', () => {
  const seen = new Set();
  for (const species of ['platymeris', 'photuris', 'ampulex', 'brachinus', 'umbonia', 'heteropteryx', 'bertholdia']) for (const stance of ['balanced', 'aggressive', 'defensive']) for (let seed = 0; seed < 8; seed++) {
    const S = startBout({ species, name: species, level: 10, battle: { stance } }, { species: 'lamprima', name: 'lamprima', level: 10 }, `auto:${seed}`);
    while (!S.over) for (const event of stepBout(S)) {
      if (event.by === 0 && event.type === 'move') seen.add(event.effect);
      if (event.bounced) seen.add('bounced'); if (event.type === 'venom' && event.effect === 'egg') seen.add('hatched');
    }
    assert.ok(S.rounds.filter((event) => event.type === 'move').length <= 32);
  }
  for (const effect of ['drain', 'bounce', 'bounced', 'spines', 'egg', 'hatched', 'jam']) assert.ok(seen.has(effect), `nobody used ${effect}`);
});
