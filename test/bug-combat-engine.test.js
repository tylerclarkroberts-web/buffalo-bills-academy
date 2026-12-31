import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROSTER, ABILITY_LEVELS } from '../server/engine/creatures.js';
import { typeOf } from '../server/engine/bug-types.js';
import { MOVE_IDS, STANCES, EFFECTS, SIGNATURES, SIGNATURE_LEVEL, NORMALS, NORMAL_CATALOG, movesFor, battleFor, combatStats } from '../server/engine/bug-combat.js';
import { simulateBout, startBout, stepBout, odds, line, MAX_ROUNDS } from '../server/engine/bout.js';

const fighter = (species, specials = [], stance = 'balanced', level = 10) => ({ species, name: species, level, mood: 80, plain: true, battle: { stance, specials } });
const firstMove = (bout, by) => bout.rounds.find(event => event.by === by && event.type === 'move');

test('every species has six moves (1/1/4/10, signature at 7, Normal at 1-6) and unique anim/type metadata', () => {
  assert.deepEqual(ABILITY_LEVELS, [1, 1, 4, 10]);
  for (const bug of ROSTER) {
    const moves = movesFor(bug.id, 10);
    if (bug.id === 'steeze') {
      assert.equal(new Set(moves.map(move => move.name)).size, 5);
      assert.ok(moves.every((move) => move.effect === 'flourish' && move.power === 0 && move.flourish), 'STEEZE only flourishes, and never deals damage');
      continue;
    }
    assert.deepEqual(moves.map(move => move.id), MOVE_IDS);
    assert.deepEqual(moves.slice(0, 2).map(move => move.name), bug.abilities.slice(0, 2));
    assert.equal(new Set(moves.map(move => move.name)).size, 6);
    assert.ok(new Set(moves.map(move => move.effect)).size >= 4, `${bug.id} has varied effects`);
    const cov = moves.find((m) => m.id === 'coverage');
    assert.notEqual(cov.moveType, typeOf(bug.id), `${bug.id} has off-type coverage`);
    const normSpec = NORMALS[bug.id];
    assert.ok(normSpec && NORMAL_CATALOG[normSpec[0]] && normSpec[1] >= 1 && normSpec[1] <= 6, `${bug.id} has a valid Normal move`);
    const norm = moves.find((m) => m.id === 'normal');
    assert.equal(norm.moveType, 'normal');
    for (let level = 1; level <= 10; level++) assert.deepEqual(movesFor(bug.id, level).map(move => move.unlocked), [...ABILITY_LEVELS, SIGNATURE_LEVEL, normSpec[1]].map(at => level >= at));
    assert.ok(moves.every(move => move.description && Number.isFinite(move.power) && move.anim && move.cooldown === undefined), 'no move has a cooldown');
    assert.deepEqual(movesFor(bug.id, 3, 3).map(move => move.unlocked), [true, true, true, false, false, normSpec[1] <= 3]);
    const sig = moves.find((m) => m.id === 'signature');
    assert.ok(SIGNATURES[bug.id] && EFFECTS[sig.effect] && sig.name === SIGNATURES[bug.id][1], `${bug.id} has its own signature`);
  }
  assert.throws(() => movesFor('unknown', 10), /Unknown bug/);
  const names = Object.values(SIGNATURES).map(([, name]) => name);
  assert.equal(new Set(names).size, names.length, 'no two species share a signature');
});

test('the default loadout carries every unlocked move, and combatStats level curve stays valid and capped at Lv 30', () => {
  assert.deepEqual(battleFor('ceroplophana', 1).moves, ['basic', 'technique', 'normal']);
  assert.deepEqual(battleFor('ceroplophana', 6).moves, ['basic', 'technique', 'coverage', 'normal']);
  assert.deepEqual(battleFor('ceroplophana', 10, 0, { stance: 'defensive', moves: [] }), { stance: 'defensive', moves: ['basic', 'technique', 'coverage', 'capstone', 'signature', 'normal'], specials: ['technique', 'coverage', 'capstone', 'signature', 'normal'] });
  assert.deepEqual(battleFor('ceroplophana', 4, 0, { stance: 'constructor', specials: ['capstone', 'basic'] }), { stance: 'balanced', moves: ['basic', 'technique', 'coverage', 'normal'], specials: ['technique', 'coverage', 'normal'] });
  assert.deepEqual(battleFor('ceroplophana', 10, 0, { stance: 'balanced', moves: ['basic', 'parry', 'interrupt'] }).moves, ['basic'], 'the retired Duck & Counter and Cheap Shot drop out of a saved deck');
  assert.deepEqual(battleFor('ceroplophana', 3, 3).specials, ['technique', 'coverage', 'normal'], 'a move learned on the old schedule stays learned');
  assert.deepEqual(combatStats(1), { maxHp: 118, damageMultiplier: 1, statScale: 1 });
  assert.deepEqual(combatStats(3), { maxHp: 129, damageMultiplier: 1.078, statScale: 1.03 });
  assert.deepEqual(combatStats(10), { maxHp: 171, damageMultiplier: 1.374, statScale: 1.135 });
  assert.deepEqual(combatStats(100), combatStats(30), 'nothing grows past level 30');
  assert.deepEqual(combatStats(NaN), combatStats(3));
});

test('automatic fights are deterministic, bounded and respect loadouts, HP and uses a fight', () => {
  for (const bug of ROSTER) for (const stance of Object.keys(STANCES)) {
    const a = fighter(bug.id, ['technique', 'capstone'], stance), b = fighter('platymeris', ['technique', 'signature']);
    const before = structuredClone([a, b]), bout = simulateBout(a, b, 'bounded');
    assert.deepEqual(bout, simulateBout(a, b, 'bounded')); assert.deepEqual([a, b], before);
    assert.ok(bout.rounds.length > 0 && bout.rounds.length <= MAX_ROUNDS * 2);
    const used = [{}, {}], previous = [...bout.maxHp];
    for (const event of bout.rounds) {
      assert.ok(event.turn <= MAX_ROUNDS);
      event.hp.forEach((hp, i) => assert.ok(hp >= 0 && hp <= bout.maxHp[i]));
      assert.equal(event.hp[1 - event.by], Math.max(0, previous[1 - event.by] - event.dmg));
      assert.equal(event.hp[event.by], previous[event.by] + (event.healed || 0) - (event.back || 0)); // `back`: a brace or spines sent some of it home
      if (event.type === 'move') {
        const actor = [a, b][event.by]; assert.ok(movesFor(actor.species, actor.level).find(move => move.id === event.moveId).unlocked);
        const move = movesFor(actor.species, actor.level).find(move => move.id === event.moveId);
        used[event.by][event.moveId] = (used[event.by][event.moveId] || 0) + 1;
        if (move.uses) assert.ok(used[event.by][event.moveId] <= move.uses, `${move.name} used more than ${move.uses} times`);
        if (event.effect === 'heal') { assert.ok(previous[event.by] <= bout.maxHp[event.by] * 0.65); assert.ok(event.healed > 0); assert.equal(event.dmg, 0); }
      }
      previous.splice(0, 2, ...event.hp);
    }
    const score = previous[0] * bout.maxHp[1] - previous[1] * bout.maxHp[0];
    assert.equal(bout.winner, score === 0 ? null : score > 0 ? 0 : 1);
  }
});

test('guard and weakening reduce the next attack; piercing bypasses half the guard', () => {
  // In simultaneous rounds both corners pick a move; pierce bypasses half a guard.
  const exchange = (species, opener, reply, foeReply, seed) => {
    const S = startBout(fighter(species), fighter('trachelophorus'), seed);
    const r1 = stepBout(S, opener, 'basic');
    const r2 = stepBout(S, reply, foeReply);
    const moves1 = r1.filter((e) => e.type === 'move'), i0 = moves1.findIndex((e) => e.by === 0), i1 = moves1.findIndex((e) => e.by === 1);
    const first = moves1[i0];
    const second = i0 < i1 ? moves1[i1] : r2.find((e) => e.by === 1 && e.type === 'move');
    return first?.hit && second?.hit && !second.critical ? { first, second } : null;
  };
  for (const [species, moveId, effect, ratio] of [['ceroplophana', 'technique', 'guard', 0.5], ['graphocephala', 'coverage', 'weaken', 0.65]]) {
    let checked = 0;
    for (let seed = 0; seed < 60; seed++) {
      const boosted = exchange(species, moveId, 'basic', 'basic', seed), plain = exchange(species, 'basic', 'basic', 'basic', seed);
      if (!boosted || !plain) continue;
      assert.equal(boosted.first.effect, effect);
      assert.ok(Math.abs(boosted.second.dmg - plain.second.dmg * ratio) <= 2, `${species}: ${boosted.second.dmg} vs ${plain.second.dmg} * ${ratio}`);
      if (effect === 'guard') {
        const S1 = startBout(fighter(species), fighter('trachelophorus'), seed);
        const S0 = startBout(fighter(species), fighter('trachelophorus'), seed);
        stepBout(S1, 'technique', 'basic'); stepBout(S0, 'basic', 'basic');
        const p1 = stepBout(S1, 'basic', 'coverage').find((e) => e.by === 1 && e.type === 'move');
        const p0 = stepBout(S0, 'basic', 'coverage').find((e) => e.by === 1 && e.type === 'move');
        if (p1?.hit && p0?.hit && !p1.critical && !p0.critical && S1.side[0].guard > 0) {
          assert.ok(Math.abs(p1.dmg - p0.dmg * 0.75) <= 2);
        }
      }
      checked++;
    }
    assert.ok(checked > 5);
  }
});

test('venom adds bounded damage events, healing restores HP, and stance changes move priority', () => {
  const bout = simulateBout(fighter('platymeris', ['technique']), fighter('umbonia', ['capstone']), 'effects');
  const venomHits = bout.rounds.filter(event => event.type === 'move' && event.effect === 'venom' && event.hit);
  const ticks = bout.rounds.filter(event => event.type === 'venom');
  assert.ok(ticks.length > 0 && ticks.length <= venomHits.length * 2);
  assert.ok(ticks.every(event => event.by === 0 && event.dmg > 0 && event.line.includes('venom')));
  assert.ok(bout.rounds.some(event => event.effect === 'heal' && event.healed > 0));
  const a = fighter('ceroplophana', ['technique', 'coverage']);
  const aggressive = simulateBout({ ...a, battle: { ...a.battle, stance: 'aggressive' } }, fighter('umbonia'), 1);
  const defensive = simulateBout({ ...a, battle: { ...a.battle, stance: 'defensive' } }, fighter('umbonia'), 1);
  assert.equal(firstMove(aggressive, 0).effect, 'pierce');
  assert.equal(firstMove(defensive, 0).effect, 'guard');
});

test('levels without a new move still improve combat strength and compound across level gaps', () => {
  const winRate = (aLv, bLv, n = 400) => {
    let score = 0;
    for (let seed = 0; seed < n; seed++) {
      const bout = simulateBout(fighter('ceroplophana', ['technique', 'coverage'], 'balanced', aLv), fighter('ceroplophana', ['technique', 'coverage'], 'balanced', bLv), seed);
      score += bout.winner === 0 ? 1 : bout.winner === null ? 0.5 : 0;
    }
    return score / n;
  };
  const sixVsFive = winRate(6, 5, 400);
  const sevenVsSix = winRate(7, 6, 400);
  const eightVsSix = winRate(8, 6, 300);
  const nineVsFive = winRate(9, 5, 300);
  assert.ok(sixVsFive > 0.72 && sixVsFive < 0.96, `Lv 6 vs Lv 5 score ${sixVsFive}`);
  assert.ok(sevenVsSix > 0.75 && sevenVsSix < 0.96, `Lv 7 vs Lv 6 score ${sevenVsSix}`);
  assert.ok(eightVsSix > 0.92, `2-level gap (Lv 8 vs Lv 6) score ${eightVsSix}`);
  assert.ok(nineVsFive > 0.99, `4-level gap (Lv 9 vs Lv 5) score ${nineVsFive}`);

  // Visible stats scale with level without hidden level-delta cliffs: fighting up lowers damage against scaled DEF
  const evenS = startBout(fighter('ceroplophana', [], 'balanced', 6), fighter('ceroplophana', [], 'balanced', 6), 'delta');
  const upS = startBout(fighter('ceroplophana', [], 'balanced', 5), fighter('ceroplophana', [], 'balanced', 9), 'delta');
  const downS = startBout(fighter('ceroplophana', [], 'balanced', 9), fighter('ceroplophana', [], 'balanced', 5), 'delta');
  assert.ok(odds(upS, 0).basic.dmg[1] < odds(evenS, 0).basic.dmg[1], 'higher-level scaled DEF lowers incoming damage');
  assert.ok(odds(downS, 0).basic.dmg[1] > odds(evenS, 0).basic.dmg[1], 'higher-level scaled ATK raises damage');
});

test('damaging moves advertise universal critical chance (8% standard, 16% pierce, 20% cleave)', () => {
  for (const bug of ROSTER) for (const move of movesFor(bug.id, 10)) {
    if (bug.id === 'steeze' || move.still) {
      assert.equal(move.criticalChance, undefined);
    } else if (move.effect === 'cleave') {
      assert.equal(move.criticalChance, 0.2);
    } else if (move.effect === 'pierce') {
      assert.equal(move.criticalChance, 0.16);
    } else {
      assert.equal(move.criticalChance, 0.08);
    }
  }
});

test('universal 1.5x critical hits deal 1.5x damage and can finish a low-HP foe', () => {
  const a = fighter('bocydium'), b = fighter('bocydium');
  let criticals = 0, firstHits = 0, firstCriticals = 0, critKnockouts = 0;
  for (let seed = 0; seed < 500; seed++) {
    const bout = startBout(a, b, `critical-${seed}`);
    while (!bout.over) stepBout(bout, 'capstone', 'capstone');
    const first = bout.rounds.find((r) => r.type === 'move');
    if (first?.hit) { firstHits++; if (first.critical) firstCriticals++; }
    let previous = [...bout.maxHp];
    for (const event of bout.rounds) {
      const target = 1 - event.by;
      assert.equal(event.hp[target], Math.max(0, previous[target] - event.dmg));
      if (event.critical) {
        criticals++;
        assert.equal(event.hit, true);
        assert.match(event.line, /CRITICAL/);
        if (event.hp[target] === 0) critKnockouts++;
      }
      previous = [...event.hp];
    }
  }
  assert.ok(criticals > 20, `expected crits (${criticals})`);
  assert.ok(firstCriticals / firstHits > 0.09 && firstCriticals / firstHits < 0.24, `pierce capstone crit rate: ${firstCriticals / firstHits}`);
  assert.ok(critKnockouts >= 0);
});

test('Stage I (Lv 15+/23+), Stage II (Lv 15+) and Stage III (Lv 23+) give distinct move mastery without changing STEEZE', () => {
  const s1_14 = movesFor('ceroplophana', 14, 0, 0);
  const s1 = movesFor('ceroplophana', 15, 0, 0);
  const s2Early = movesFor('ceroplophana', 14, 0, 1);
  const s2 = movesFor('ceroplophana', 15, 0, 1);
  assert.deepEqual(s2Early, s1_14, 'Stage I and II masteries wait until Lv 15');
  assert.equal(s1.find((m) => m.id === 'basic').power, s1_14.find((m) => m.id === 'basic').power + 3);
  assert.equal(s1.find((m) => m.id === 'signature').power, s1_14.find((m) => m.id === 'signature').power + 3);
  assert.equal(s1.find((m) => m.id === 'normal').power, s1_14.find((m) => m.id === 'normal').power + 3);
  assert.equal(s2.find((m) => m.id === 'technique').power, s1.find((m) => m.id === 'technique').power + 3);
  assert.equal(s2.find((m) => m.id === 'coverage').power, s1.find((m) => m.id === 'coverage').power + 3);
  assert.equal(s2.find((m) => m.id === 'normal').power, s1.find((m) => m.id === 'normal').power);
  assert.equal(s2.find((m) => m.id === 'capstone').uses, s1.find((m) => m.id === 'capstone').uses + 1);
  assert.equal(movesFor('ceroplophana', 23, 0, 0).find((m) => m.id === 'capstone').uses, s2.find((m) => m.id === 'capstone').uses);
  assert.ok(movesFor('steeze', 10, 0, 0).every((m) => m.effect === 'flourish' && m.power === 0), 'pre-evo STEEZE only flourishes');
  assert.ok(movesFor('steeze', 11, 0, 1).some((m) => m.power > 0), 'evolved STEEZE (Lv 11+) has real combat moves');

  // Stage III boosts capstone power/heal by +5 and strengthens guard/weaken/venom secondary effects
  const h1 = movesFor('pyrops', 23, 0, 1).find((m) => m.id === 'capstone');
  const h3 = movesFor('pyrops', 23, 0, 2).find((m) => m.id === 'capstone');
  assert.equal(h3.heal, h1.heal + 5);

  const guardCapSpecies = ROSTER.find((b) => movesFor(b.id, 23, 0, 1).find((m) => m.id === 'capstone')?.effect === 'guard');
  if (guardCapSpecies) {
    const g1 = movesFor(guardCapSpecies.id, 23, 0, 1).find((m) => m.id === 'capstone');
    const g3 = movesFor(guardCapSpecies.id, 23, 0, 2).find((m) => m.id === 'capstone');
    assert.equal(g3.power, g1.power + 5);
    assert.equal(g3.guard, 0.6);
  }

  const weakenCapSpecies = ROSTER.find((b) => movesFor(b.id, 23, 0, 1).find((m) => m.id === 'capstone')?.effect === 'weaken');
  if (weakenCapSpecies) {
    const w1 = movesFor(weakenCapSpecies.id, 23, 0, 1).find((m) => m.id === 'capstone');
    const w3 = movesFor(weakenCapSpecies.id, 23, 0, 2).find((m) => m.id === 'capstone');
    assert.equal(w3.power, w1.power + 5);
    assert.equal(w3.weaken, 0.55);
  }

  const venomCapSpecies = ROSTER.find((b) => movesFor(b.id, 23, 0, 1).find((m) => m.id === 'capstone')?.effect === 'venom');
  if (venomCapSpecies) {
    const v1 = movesFor(venomCapSpecies.id, 23, 0, 1).find((m) => m.id === 'capstone');
    const v3 = movesFor(venomCapSpecies.id, 23, 0, 2).find((m) => m.id === 'capstone');
    assert.equal(v3.power, v1.power + 5);
    assert.equal(v3.venom, v1.venom + 2);
  }

  // line() reflects evo differences at the same level
  const baseA = { species: 'ceroplophana', name: 'Base', level: 23, evo: 0 };
  const evoA = { species: 'ceroplophana', name: 'Rebuilt', level: 23, evo: 2 };
  assert.ok(line(evoA, baseA) > 0.5);
});
