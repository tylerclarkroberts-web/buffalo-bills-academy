// The Vespa 2v2 team race, Keetch Ball with one ball, and the two-phase Wild Cow Milking: the rules and the copy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MG, PLAY } from '../server/party/minigames.js';
import { newGame, startMinigame, keetchOdds, practiceResult, MG_PRIZE } from '../server/party/rules.js';

test('Vespa Touge: four players split into two Vespas, driver first and sidecar second; fewer than four all drive', () => {
  const g = newGame({ seats: 4, rounds: 10, seed: 7 }); startMinigame(g, 'vespa');
  assert.equal(g.mg.mode, '2v2'); assert.equal(g.mg.teams.length, 2);
  for (const t of g.mg.teams) { assert.equal(t.length, 2); assert.equal(g.mg.vroles[t[0]], 'driver'); assert.equal(g.mg.vroles[t[1]], 'sidecar'); }
  assert.deepEqual([...g.mg.teams.flat()].sort(), [0, 1, 2, 3]);
  const g3 = newGame({ seats: 3, rounds: 10, seed: 7 }); startMinigame(g3, 'vespa');
  assert.equal(g3.mg.mode, 'ffa'); assert.ok(Object.values(g3.mg.vroles).every((x) => x === 'driver'));
  assert.ok(MG.vespa.live, 'still a live lobby game');
});

test('Vespa practice: you and a CPU partner against two CPUs, settled by team average', () => {
  for (const mine of [0, 4000]) {
    const r = practiceResult('vespa', mine, { seed: 31 });
    assert.deepEqual(r.teams, [[0, 1], [2, 3]]);
    const avg = (t) => (r.scores[t[0]] + r.scores[t[1]]) / 2;
    const [a, b] = [avg(r.teams[0]), avg(r.teams[1])];
    const awards = r.awards;
    if (a === b) assert.equal(awards[0], MG_PRIZE.tie);
    else { const win = a > b ? [0, 1] : [2, 3]; for (const s of win) assert.equal(awards[s], MG_PRIZE.team); for (const s of [0, 1, 2, 3].filter((x) => !win.includes(x))) assert.equal(awards[s] || 0, 0); }
  }
});

test('Vespa copy: driver and sidecar each have their own how-to; the rules explain the lean and the spin-out', () => {
  for (const k of ['driver', 'sidecar']) assert.ok(MG.vespa.roles[k].how.length >= 3 && MG.vespa.roles[k].controls, k);
  assert.match(MG.vespa.how.join(' '), /sidecar/i); assert.match(MG.vespa.how.join(' '), /spin/i);
  assert.match(PLAY.vespa.score, /sidecar/i); assert.match(PLAY.vespa.win, /team/i);
});

test('Keetch Ball: Connor holds the only ball; nobody else kicks or throws; still ~60% for the posse', () => {
  const copy = [...MG.keetch.how, ...MG.keetch.roles.posse.how, ...MG.keetch.roles.connor.how, PLAY.keetch.score, PLAY.keetch.note].join(' ');
  assert.match(copy, /only ball/i); assert.match(copy, /punch/i); assert.match(copy, /tackle/i); assert.match(copy, /dogpile/i);
  assert.doesNotMatch(copy, /\bboot\b|\bkick(ing)? (a|the) ball|toss(es)? a ball|throw a ball/i);
  assert.equal(keetchOdds('keetch', []), 0.6);
  assert.equal(Math.round(keetchOdds('keetch', [MG.keetch.cpu[0]]) * 100), 60);
  assert.ok(keetchOdds('keetch', [0]) >= 0.45 && keetchOdds('keetch', [99999]) <= 0.75);
  assert.ok(MG.keetch.roles.connor, 'Connor still has his own role');
});

test('Wild Cow Milking: grab then milk, long and hard, still play-anytime, CPU cousins score low', () => {
  const m = MG.cowmilk; assert.ok(!m.live, 'still async');
  assert.match(m.how.join(' '), /GRAB/); assert.match(m.how.join(' '), /MILK/);
  assert.match(PLAY.cowmilk.note, /break/i);
  assert.ok(m.secs >= 40);
  assert.ok(m.cpu[0] < m.max / 5, 'a cousin averages well under a fifth of the cap: they fail often');
  assert.ok(m.cpu[1] / m.cpu[0] > 0.5, 'and they are erratic');
});
