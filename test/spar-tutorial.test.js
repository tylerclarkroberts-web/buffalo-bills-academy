import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readBarnUrl, barnUrl } from '../client/src/barn/circuitNav.js';
import {
  LOANERS,
  SPAR_LESSONS,
  buildSparBoutView,
  createSparSession,
  explainSparMath,
  fighterFromPen,
  pickDummyFor,
  stepSparSession,
} from '../server/engine/spar.js';
import { startBout } from '../server/engine/bout.js';

test('Barn URL navigation supports the Spar room without changing default room parsing', () => {
  assert.deepEqual(readBarnUrl(''), { room: 'stalls', tab: 'card', bug: null, pin: null, area: null, stop: null });
  assert.equal(readBarnUrl('?room=spar').room, 'spar');
  assert.equal(barnUrl({ room: 'spar' }), '/barn?room=spar');
});

test('fighterFromPen starts fainted or hurt bugs at 100% HP and leaves source pen & lunch unmutated', () => {
  const pen = {
    id: 'bug-1',
    species: 'pyrops',
    name: 'Candlefly',
    level: 8,
    health: 0,
    fainted: true,
    condition: 88,
    gearBonus: 0.04,
    defenseBonus: 0.03,
    lunch: { name: 'Sugarcane Nub', heal: 12 },
    gym: { power: 0.06, bulk: 0.02, slow: 0 },
    battle: { stance: 'aggressive', specials: ['signature', 'tactic'] },
  };
  const before = JSON.stringify(pen);
  const f = fighterFromPen(pen);
  assert.equal(f.health, 100);
  assert.equal(f.mood, 88);
  assert.equal(f.gear, 0.04);
  assert.equal(f.defense, 0.03);
  assert.equal(f.gym, 0.06);
  assert.deepEqual(f.lunch, { name: 'Sugarcane Nub', heal: 12 });
  assert.notEqual(f.lunch, pen.lunch);
  assert.equal(JSON.stringify(pen), before);
});

test('all 5 Coach Deb Pugh guided drills complete cleanly when following the prompt', () => {
  assert.equal(SPAR_LESSONS.length, 5);
  for (const lesson of SPAR_LESSONS) {
    const s = createSparSession({ drill: lesson.id });
    const v0 = buildSparBoutView(s);
    assert.equal(v0.kind, 'spar');
    assert.equal(v0.spar.coach.done, false);

    if (lesson.id === 'surge') {
      assert.equal(v0.spar.coach.target, 'interrupt');
      stepSparSession(s, 'interrupt');
      assert.equal(s.S.side[0].grit, 3);
      const v1 = buildSparBoutView(s);
      assert.equal(v1.spar.coach.target, 'surge');
      assert.ok(v1.surge);
      stepSparSession(s, 'surge:capstone');
    } else {
      assert.ok(v0.spar.coach.target);
      stepSparSession(s, v0.spar.coach.target);
    }

    assert.equal(s.done, true, `expected drill ${lesson.id} to complete`);
    const vEnd = buildSparBoutView(s);
    assert.equal(vEnd.spar.coach.done, true);
    assert.equal(vEnd.healthAfter, 100);
  }
});

test('explainSparMath documents DEF mitigation, Pierce Def-cap, 2x/0.5x type math and active bonuses', () => {
  const you = fighterFromPen(LOANERS[1], {
    level: 7,
    gear: 0.05,
    defense: 0.04,
    lunch: { name: 'Honey Drop', heal: 10 },
    gym: 0.05,
  });
  const shellTarget = pickDummyFor('odontomachus', 'weak', 7);
  shellTarget.species = 'eupholus';
  const S = startBout(you, shellTarget, 'spar:math-test');

  const strikeMath = explainSparMath(S, 0, 'basic');
  assert.match(strikeMath.dodgeLine, /DEF.*cuts damage/);
  assert.ok(strikeMath.favouredIncludes.includes('Condition'));
  assert.ok(strikeMath.bonuses.some((line) => line.includes('Store gear')));
  assert.ok(strikeMath.bonuses.some((line) => line.includes('Gym: +5% dmg')));
  assert.ok(strikeMath.bonuses.some((line) => line.includes('Honey Drop')));

  const pierceMath = explainSparMath(S, 0, 'technique');
  assert.match(pierceMath.dodgeLine, /pierces Def.*tests SPD/);
});

test('all 6 unlocked moves are available by default at level 10, while custom subsets still work in free spar', () => {
  const fullYou = fighterFromPen({ species: 'pyrops', name: 'Full Lantern', level: 10 }, { level: 10 });
  const them = pickDummyFor('pyrops', 'even', 10);
  const fullSess = createSparSession({ you: fullYou, them, seed: 'spar:full-deck' });
  const fullView = buildSparBoutView(fullSess);
  assert.deepEqual(fullView.moves.map((m) => m.id), ['basic', 'technique', 'coverage', 'capstone', 'parry', 'interrupt']);

  const customMoves = ['basic', 'capstone', 'parry', 'interrupt'];
  const you = fighterFromPen({ species: 'pyrops', name: 'Lantern Lab', level: 10 }, {
    level: 10,
    battle: { stance: 'aggressive', moves: customMoves },
  });
  const s = createSparSession({ you, them, seed: 'spar:custom-deck' });
  const v = buildSparBoutView(s);
  assert.deepEqual(v.moves.map((m) => m.id), customMoves);
  stepSparSession(s, 'interrupt');
  assert.equal(s.S.round, 1);
  assert.ok(s.S.rounds.length >= 1);
});
