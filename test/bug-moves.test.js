// The stranger moves: drain, bounce, spines, egg and jam. Each is driven by hand, one action at a time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { movesFor } from '../server/engine/bug-combat.js';
import { startBout, stepBout, cooldowns, odds } from '../server/engine/bout.js';
import { Fights } from '../server/fights.js';

const bug = (species, extra = {}) => ({ species, name: species, level: 10, mood: 60, plain: true, ...extra });
const slot = (species, effect) => movesFor(species, 10).find((move) => move.effect === effect);
/** A fight where `first` (side 0) is to act, found by trying seeds; `ok` can ask more of the opening. */
function fightWhere(a, b, ok = () => true) { // `ok` gets a way to make the same fight again, to try the opening on
  for (let seed = 0; seed < 400; seed++) { const fresh = () => startBout(a, b, `moves:${seed}`), S = fresh(); if (S.by === 0 && ok(fresh)) return S; }
  throw new Error('no such fight in 400 seeds');
}
/** Side `by`'s own action from this step (venom and the like come as other events). */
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
  const S = fightWhere(bug('platymeris', { health: 50 }), bug('lamprima'), (fresh) => act(stepBout(fresh(), move.id), 0).hit);
  const shown = odds(S, 0)[move.id], before = S.hp[0], event = act(stepBout(S, move.id), 0);
  assert.equal(event.effect, 'drain'); assert.ok(event.dmg > 0);
  assert.equal(event.healed, Math.round(event.dmg * move.drain)); assert.equal(S.hp[0], before + event.healed);
  assert.ok(event.healed >= shown.drain[0] && event.healed <= shown.drain[1], 'the panel said how much first');
  assert.deepEqual(odds(startBout(bug('platymeris'), bug('lamprima'), 'x'), 0)[move.id].drain, [0, 0], 'and that there is nothing to drink back at full health');
});

test('bounce: the opponent\'s next attack does nothing and comes back whole, once', () => {
  const brace = slot('brachinus', 'bounce');
  const S = fightWhere(bug('brachinus'), bug('lamprima'), (fresh) => { const U = fresh(); stepBout(U, brace.id); return act(stepBout(U, 'basic'), 1).hit; });
  const braced = act(stepBout(S, brace.id), 0);
  assert.equal(braced.effect, 'bounce'); assert.equal(braced.dmg, 0); assert.equal(S.side[0].bounce, 1);
  const mine = S.hp[0], theirs = S.hp[1], hit = act(stepBout(S, 'basic'), 1);
  assert.equal(hit.bounced, true); assert.equal(hit.dmg, 0); assert.ok(hit.back > 0);
  assert.equal(S.hp[0], mine, 'the braced bug is untouched'); assert.equal(S.hp[1], theirs - hit.back, 'the attacker takes its own hit');
  assert.match(hit.line, /comes straight back/);
  assert.equal(S.side[0].bounce, 0, 'the brace is spent');
  assert.ok(cooldowns(S, 0)[brace.id] >= 4, 'and it is a long while before another');
  stepBout(S, 'basic'); const next = act(stepBout(S, 'basic'), 1);
  assert.ok(!next.bounced);
});

test('bounce: what comes back is the whole blow, however little the braced bug had left to lose', () => {
  const brace = slot('brachinus', 'bounce');
  const S = fightWhere(bug('brachinus', { health: 5 }), bug('lamprima'), (fresh) => { const U = fresh(); stepBout(U, brace.id); return act(stepBout(U, 'basic'), 1).hit; });
  stepBout(S, brace.id);
  const left = S.hp[0], hit = act(stepBout(S, 'basic'), 1);
  assert.ok(hit.bounced && hit.back > left, `${hit.back} came back off a bug with ${left} HP`);
  assert.equal(slot('brachinus', 'bounce').bounce, 1);
  assert.equal(movesFor('brachinus', 23, 0, 2).find((move) => move.effect === 'bounce').bounce, 1.25, 'a stage three brace sends it back a quarter harder');
});

test('bounce: a brace only covers the very next action, even if that was not an attack', () => {
  const brace = slot('brachinus', 'bounce'), heal = slot('lamprima', 'heal');
  const S = fightWhere(bug('brachinus'), bug('lamprima', { health: 40 }));
  stepBout(S, brace.id); assert.equal(S.side[0].bounce, 1);
  assert.equal(act(stepBout(S, heal.id), 1).effect, 'heal');
  assert.equal(S.side[0].bounce, 0, 'healing waits the brace out');
});

test('spines: the next attack to land costs the attacker a share of its own damage', () => {
  const spines = slot('umbonia', 'spines');
  const S = fightWhere(bug('umbonia'), bug('lamprima'), (fresh) => { const U = fresh(); stepBout(U, spines.id); return act(stepBout(U, 'basic'), 1).hit; });
  stepBout(S, spines.id); assert.equal(S.side[0].spines, spines.spines);
  const theirs = S.hp[1], hit = act(stepBout(S, 'basic'), 1);
  assert.ok(hit.dmg > 0); assert.equal(hit.back, Math.max(1, Math.round(hit.dmg * spines.spines)));
  assert.equal(S.hp[1], theirs - hit.back); assert.equal(S.side[0].spines, 0);
});

test('spines: a hit that puts the spined bug down costs nothing, so nobody is knocked out twice', () => {
  const spines = slot('umbonia', 'spines');
  const S = fightWhere(bug('umbonia', { health: 1 }), bug('lamprima', { health: 1 }), (fresh) => { const U = fresh(); stepBout(U, spines.id); return !U.over && act(stepBout(U, 'basic'), 1).hit; });
  stepBout(S, spines.id);
  const hit = act(stepBout(S, 'basic'), 1);
  assert.equal(S.hp[0], 0); assert.ok(!hit.back && S.hp[1] > 0); assert.equal(S.winner, 1);
});

test('egg: it hatches at the start of the opponent\'s third turn, and there is only ever one', () => {
  const egg = slot('ampulex', 'egg');
  const S = fightWhere(bug('ampulex'), bug('lamprima'), (fresh) => act(stepBout(fresh(), egg.id), 0).hit);
  const laid = act(stepBout(S, egg.id), 0);
  assert.equal(laid.effect, 'egg'); assert.match(laid.line, /leaves an egg behind/); assert.equal(S.side[1].egg.left, egg.hatch); assert.equal(laid.laid, egg.hatch);
  assert.equal(odds(S, 0)[egg.id].egg, null, 'the panel says a second one would not take');
  assert.deepEqual(odds(startBout(bug('ampulex'), bug('lamprima'), 'x'), 0)[egg.id].egg, [S.side[1].egg.damage, egg.hatch]);
  const damage = S.side[1].egg.damage; let hatched = null, turns = 0;
  while (!hatched && !S.over && turns < 10) {
    const events = stepBout(S, 'basic'); if (S.side[1].turn > turns) turns = S.side[1].turn;
    hatched = events.find((event) => event.effect === 'egg' && event.type === 'venom') || null;
  }
  assert.ok(hatched, 'the egg hatched'); assert.equal(S.side[1].turn, egg.hatch, 'on its third turn'); assert.equal(hatched.dmg, damage); assert.equal(S.side[1].egg, null);
});

test('jam: the special the opponent last used stays out of reach', () => {
  const jam = slot('bertholdia', 'jam'), theirs = slot('lamprima', 'guard');
  const S = fightWhere(bug('lamprima'), bug('bertholdia'), (fresh) => { const U = fresh(); stepBout(U, theirs.id); return act(stepBout(U, jam.id), 1).hit; });
  stepBout(S, theirs.id);
  const usual = cooldowns(S, 0)[theirs.id], hit = act(stepBout(S, jam.id), 1);
  assert.equal(hit.effect, 'jam'); assert.match(hit.line, /cannot find its/); assert.equal(hit.jammed, jam.jam);
  assert.equal(cooldowns(S, 0)[theirs.id], jam.jam, 'out of reach for the next three of its turns');
  assert.ok(cooldowns(S, 0)[theirs.id] > usual - 1);
  const tried = act(stepBout(S, theirs.id), 0);
  assert.notEqual(tried.moveId, theirs.id, 'lining it up anyway falls back to something else');
});


test('jam: the jammed bug\'s owner is shown which move, and for how many turns', () => {
  const jam = slot('bertholdia', 'jam'), theirs = slot('lamprima', 'guard');
  for (let seed = 0; seed < 400; seed++) {
    const fights = new Fights({ now: () => 0 });
    const fight = fights.start({ id: `jam${seed}`, kind: 'barn', players: ['a', null], fighters: [bug('lamprima'), bug('bertholdia')], seed: `view:${seed}` });
    if (fight.S.by !== 0) continue;
    fight.queue = [[theirs.id], [jam.id]]; fights.advance(fight); fights.advance(fight);
    if (!fight.S.rounds.at(-1).jammed) continue;
    const shown = () => fights.view(fight, 'a').moves.find((move) => move.id === theirs.id);
    assert.deepEqual([shown().jammed, shown().readyIn], [true, jam.jam]);
    assert.ok(fights.view(fight, 'a').moves.every((move) => move.id === theirs.id || !move.jammed), 'only that one');
    for (let turn = 1; turn < jam.jam; turn++) { fight.queue = [['basic'], ['basic']]; fights.advance(fight); fights.advance(fight); assert.deepEqual([shown().jammed, shown().readyIn], [true, jam.jam - turn]); }
    fight.queue = [['basic'], ['basic']]; fights.advance(fight); fights.advance(fight);
    assert.deepEqual([shown().jammed, shown().readyIn], [undefined, 0], 'and when it is back');
    return;
  }
  assert.fail('no such fight in 400 seeds');
});

test('left to themselves, the seven bugs use their new moves and the fight still ends', () => {
  const seen = new Set();
  for (const species of ['platymeris', 'photuris', 'ampulex', 'brachinus', 'umbonia', 'heteropteryx', 'bertholdia']) for (const stance of ['balanced', 'aggressive', 'defensive']) for (let seed = 0; seed < 6; seed++) {
    const S = startBout({ species, name: species, level: 10, battle: { stance } }, { species: 'lamprima', name: 'lamprima', level: 10 }, `auto:${seed}`);
    while (!S.over) for (const event of stepBout(S)) {
      if (event.by === 0 && event.type === 'move') seen.add(event.effect);
      if (event.bounced) seen.add('bounced'); if (event.type === 'venom' && event.effect === 'egg') seen.add('hatched');
    }
    assert.ok(S.rounds.filter((event) => event.type === 'move').length <= 32);
  }
  for (const effect of ['drain', 'bounce', 'bounced', 'spines', 'egg', 'hatched', 'jam']) assert.ok(seen.has(effect), `nobody used ${effect}`);
});
