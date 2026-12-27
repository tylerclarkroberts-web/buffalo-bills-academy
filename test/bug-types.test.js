// Bug types: the chart is consistent, every species has a place in it, an edge is worth what the notes say, and each
// type's perk does what its card says from level 1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulateBout, startBout, stepBout, odds } from '../server/engine/bout.js';
import { ROSTER } from '../server/engine/creatures.js';
import { TYPES, MOVE_TYPES, NORMAL_TYPE, WHY, LIVE_TYPES, MODERN_TYPES, ANCIENT_TYPES, BOUNTY_TYPES, EXTINCT_IDS, isExtinct, isValleySpecies, fossilKindOf, RARITY, EDGE, typeOf, rarityOf, edge, weakTo, typeEdge, moveTypeEdge, matchupTag } from '../server/engine/bug-types.js';
import { TRAIT, traitFor, LATE_BLOOM_BONUS, combatStats, effectiveStats, statTotal, RARITY_POWER_BONUS } from '../server/engine/bug-combat.js';
import { factCard } from '../server/engine/bug-facts.js';
import { species as fieldGuide } from '../server/valley/catalog.js';

test('the field guide and Barn agree on thirty-eight extinct species and two time anomalies', () => {
  const valley = ROSTER.filter(b => isValleySpecies(b.id));
  assert.deepEqual(valley.map(b => b.id).sort(), Object.keys(fieldGuide).sort());
  assert.equal(valley.length, 50);
  assert.deepEqual(valley.filter(b => !isExtinct(b.id)).map(b => b.id), ['secondhand', 'uniontick']);
  for (const { id, sources } of valley) {
    assert.equal(rarityOf(id), 3);
    assert.ok(ANCIENT_TYPES.includes(typeOf(id)));
    assert.equal(!!fossilKindOf(id), EXTINCT_IDS.includes(id), 'only the original nine have old fossil saves');
    if (!EXTINCT_IDS.includes(id)) assert.equal(statTotal(effectiveStats(id)), 17);
    const card = factCard(id, { evo: 1 });
    assert.equal(card.kind, isExtinct(id) ? 'science' : 'lore');
    if (isExtinct(id)) assert.ok(sources.some(s => s.startsWith('https://')), id);
    assert.ok(card.lore.some(line => line.key === 'stage2'), id);
  }
});

test('field species keep their own passive traits when fighting in the Barn', () => {
  const fighter = species => ({ species, name: species, level: 10, mood: 60 });
  const open = (a, b) => startBout(fighter(a), fighter(b), 'valley traits');
  const basic = s => odds(s, 0).basic;
  const wound = s => { s.hp[1] = Math.floor(s.maxHp[1] / 3); s.side[1].damaged = true; };
  for (const id of ['hallucinochrysa', 'kalligramma']) {
    const fight = open('lamprima', id), before = basic(fight).hit;
    wound(fight);
    assert.ok(basic(fight).hit > before, id);
  }
  const tick = open('uniontick', 'lamprima'), full = basic(tick).dmg[1];
  wound(tick);
  assert.ok(basic(tick).dmg[1] > full);
  const crab = open('opabinia', 'callichimaera'), first = basic(crab).dmg[1];
  wound(crab);
  assert.ok(basic(crab).dmg[1] < first);
  const clock = open('lamprima', 'secondhand'), start = basic(clock).hit;
  clock.side[0].attacks = 2;
  assert.ok(basic(clock).hit < start);
  clock.side[0].attacks++;
  assert.equal(basic(clock).hit, start);
  const beetle = open('darwinylus', 'lamprima'), opening = basic(beetle).hit;
  beetle.side[0].landed++;
  assert.ok(basic(beetle).hit > opening);
  const ant = open('ceratomyrmex', 'lamprima'), clamp = basic(ant).dmg[1];
  ant.side[0].landed++;
  assert.ok(basic(ant).dmg[1] < clamp);
  const scout = open('opabinia', 'lamprima'), sight = odds(scout, 0).technique.hit;
  scout.side[0].t = null;
  assert.ok(odds(scout, 0).technique.hit < sight);

  // Match an active trait against the same side with only its trait removed.
  // Using the technique avoids an accuracy cap on the fastest small fliers.
  const active = [
    ['euphoberia', 'guard'], ['mazothairos', 'aim'], ['eophyllium', 'evade'],
    ['archaboilus', 'power', s => s.side[0].landed++], ['cascoplecia', 'aim'],
    ['aethiocarenus', 'evade', wound], ['mesophyletis', 'power', s => { s.side[1].guard = 0.5; }],
    ['jeholopsyche', 'aim', wound], ['marrella', 'evade', s => s.side[0].attacks++],
    ['wiwaxia', 'guard'], ['aegirocassis', 'power', s => { s.hp[0] = 1; }],
    ['tokummia', 'power'], ['mongolarachne', 'aim', s => { s.side[1].attacks = 2; }],
    ['gigatitan', 'power'], ['mazoscolopendra', 'power', s => { s.side[1].venom = 2; }], ['rhyniella', 'evade'],
    ['archaea', 'aim', s => s.side[1].landed++], ['megamonodontium', 'evade'], ['douglassarachne', 'guard', wound],
    ['sirenobethylus', 'power', s => { s.side[1].attacks = 2; }], ['deinocroton', 'guard', s => { s.side[1].landed = 2; }],
    ['meganeuropsis', 'aim'], ['pambdelurion', 'power', s => { s.side[0].attacks = 2; }],
  ];
  for (const [id, effect, prepare] of active) {
    const defending = effect === 'guard' || effect === 'evade';
    const fight = defending ? open('lamprima', id) : open(id, effect === 'aim' ? 'rhyniella' : 'lamprima');
    prepare?.(fight);
    const value = () => effect === 'aim' ? odds(fight, 0).technique.hit
      : effect === 'evade' ? basic(fight).hit : basic(fight).dmg[1];
    const withTrait = value();
    fight.side[defending ? 1 : 0].t = null;
    assert.ok(defending ? withTrait < value() : withTrait > value(), id);
  }
});

test('the chart: nothing beats itself or its own beater, every pairing has its reason, and every type beats four and loses to four', () => {
  const keys = Object.keys(TYPES), pairs = keys.flatMap((a) => TYPES[a].beats.map((b) => `${a}>${b}`));
  assert.deepEqual(Object.keys(WHY).sort(), pairs.sort(), 'one reason for each pairing, and no others');
  assert.equal(keys.length, 12);
  assert.equal(pairs.length, 48);
  assert.deepEqual(BOUNTY_TYPES, MODERN_TYPES);
  for (const a of keys) {
    assert.ok(TYPES[a].beats.every((b) => keys.includes(b) && b !== a && !TYPES[b].beats.includes(a)), `${a} beats real types, never itself, never both ways`);
    assert.deepEqual([TYPES[a].beats.length, weakTo(a).length], [4, 4], `${a} beats four and loses to four`);
    for (const b of keys) assert.equal(edge(a, b) + edge(b, a), 0, `${a} and ${b} agree on who beats whom`);
  }
  assert.deepEqual(LIVE_TYPES, keys, 'every type has species');
  const everyday = ['flier', 'brawler', 'shell', 'toxic', 'ambush', 'dazzle'], later = ['fire', 'sonic', 'water'];
  for (const type of everyday) { // among themselves the six are even too, and each beats one of the three later types and loses to one
    assert.equal(TYPES[type].beats.filter((b) => everyday.includes(b)).length, 2, `${type} beats two of the six`);
    assert.equal(weakTo(type).filter((b) => everyday.includes(b)).length, 2, `${type} loses to two of the six`);
  }
  for (const type of later) assert.equal(TYPES[type].beats.filter((b) => later.includes(b)).length, 1, `${type} beats one of the other two`);
  for (const type of ANCIENT_TYPES) { // the Ancient Triad forms its own 3-cycle and splits 3-3 against the 9 modern types
    assert.equal(TYPES[type].beats.filter((b) => ANCIENT_TYPES.includes(b)).length, 1, `${type} beats one ancient type`);
    assert.equal(TYPES[type].beats.filter((b) => MODERN_TYPES.includes(b)).length, 3, `${type} beats three modern types`);
    assert.equal(weakTo(type).filter((b) => MODERN_TYPES.includes(b)).length, 3, `${type} loses to three modern types`);
  }
  for (const type of MODERN_TYPES) assert.ok(ROSTER.filter((bug) => typeOf(bug.id) === type).length >= 3, `${type} has at least three species`);
  for (const type of ANCIENT_TYPES) assert.ok(ROSTER.filter((bug) => typeOf(bug.id) === type).length >= 3, `${type} has three extinct species`);
  for (const bug of ROSTER) {
    assert.ok(TYPES[typeOf(bug.id)] && RARITY[rarityOf(bug.id)], `${bug.id} has a type and a rarity`);
    assert.ok(bug.stats && Number.isInteger(bug.stats.hp) && bug.stats.hp >= 1 && bug.stats.hp <= 7, `${bug.id} has valid hp stat`);
    for (const k of ['atk', 'def', 'spd']) assert.ok(Number.isInteger(bug.stats[k]) && bug.stats[k] >= 1 && bug.stats[k] <= 7, `${bug.id} has valid ${k} stat`);
    assert.ok(typeof bug.archetype === 'string' && bug.archetype.length > 0, `${bug.id} has an archetype`);
    assert.ok(bug.facts.length >= 5 && bug.sources.length >= 1, `${bug.id} has its facts and where they came from`);
  }
  const late = ROSTER.filter((b) => b.lateBloomer);
  assert.ok(late.length >= 5, 'late bloomers exist on the roster');
  for (const b of late) {
    assert.ok(statTotal(effectiveStats(b.id, 1)) >= statTotal(effectiveStats(b.id, 0)) + statTotal(LATE_BLOOM_BONUS[1]) - 2, `${b.id} surges on evolution`);
    assert.ok(statTotal(effectiveStats(b.id, 2)) > statTotal(effectiveStats(b.id, 1)), `${b.id} grows further at Stage III`);
  }
  assert.deepEqual(ROSTER.filter((bug) => rarityOf(bug.id) === 3).map((bug) => bug.id), [
    'pheropsophus', 'brevisana', 'halobates', 'phloeodes', 'arachnocampa', 'peruphasma', 'ampulex', 'colobopsis', 'menacanthus',
    'arthropleura', 'isotelus', 'titanomyrma', 'pseudopulex', 'jaekelopterus', 'pulmonoscorpius',
    'hallucigenia', 'chimerarachne', 'anomalocaris',
    'hallucinochrysa', 'darwinylus', 'ceratomyrmex', 'kalligramma', 'opabinia', 'callichimaera', 'secondhand', 'uniontick',
    'euphoberia', 'mazothairos', 'eophyllium', 'archaboilus',
    'cascoplecia', 'aethiocarenus', 'mesophyletis', 'jeholopsyche',
    'marrella', 'wiwaxia', 'aegirocassis', 'tokummia',
    'mongolarachne', 'gigatitan', 'mazoscolopendra', 'rhyniella',
    'archaea', 'megamonodontium', 'douglassarachne', 'sirenobethylus', 'deinocroton', 'meganeuropsis', 'pambdelurion',
    'pterygotus', 'brontoscorpio', 'hibbertopterus', 'hurdia', 'sanctacaris', 'clatrotitan', 'coxoplectoptera',
    'dynastes', 'goliathscorpio', 'acidpulex',
    'chrysomallon', 'polymita', 'conus', 'janthina',
    'cypraea', 'papustyla',
  ]);
  assert.equal(EXTINCT_IDS.length, 9);
  for (const id of EXTINCT_IDS) {
    assert.ok(isExtinct(id), id);
    assert.equal(rarityOf(id), 3, `${id} is Rare`);
    assert.ok(ANCIENT_TYPES.includes(typeOf(id)), `${id} has an ancient type`);
  }
  assert.deepEqual([typeEdge('nemoptera', 'lamprima'), typeEdge('lamprima', 'nemoptera'), typeEdge('nemoptera', 'eupholus'), typeEdge('nemoptera', 'nemoptera')], [EDGE.strong, EDGE.weak, 1, 1], 'Flier on Brawler, Brawler on Flier, no edge, same type');
  assert.deepEqual([moveTypeEdge('water', 'fire'), moveTypeEdge('fire', 'water')], [2, 0.5], 'honest 2x / 0.5x move-type multipliers');
  assert.equal(MOVE_TYPES.normal, NORMAL_TYPE);
  for (const t of LIVE_TYPES) {
    assert.equal(moveTypeEdge('normal', t), 1, `normal always hits ${t} for 100%`);
    assert.equal(moveTypeEdge(t, 'normal'), 1, `${t} hits normal for 100%`);
  }
  assert.equal(moveTypeEdge('normal', 'water', { attSpecies: 'solenopsis', defSpecies: 'dytiscus' }), 1);
  assert.equal(matchupTag('normal', 'eupholus', 'tackle', 'lamprima'), null, 'Normal moves never get weakness/crush pills');
  assert.equal(matchupTag('water', 'pyrrhocoris', 'strike')?.label, '2× CRUSHES', 'move matchup chip shows 2× CRUSHES');
  assert.equal(matchupTag('fire', 'dytiscus', 'strike')?.label, '½× WEAK', 'resisted move matchup chip shows ½× WEAK');
  assert.deepEqual([typeEdge(null, 'lamprima'), typeEdge('lamprima', null), typeEdge('nobody', 'lamprima')], [1, 1, 1], 'a fighter with no type has no edge either way');
});

test('in the ring the type that beats the other wins about four fights in five, and no type or species runs away with the field', () => {
  const fighter = (bug) => ({ species: bug.id, name: bug.id, level: 5, mood: 60 }), SEEDS = 8;
  const favoured = [0, 0], byType = Object.fromEntries(LIVE_TYPES.map((type) => [type, [0, 0]]));
  const rareTotals = [0, 0], triadByType = Object.fromEntries(ANCIENT_TYPES.map((type) => [type, [0, 0]]));
  for (const mine of ROSTER) {
    if (mine.id === 'steeze') continue; // a gag: his moves do no damage, so he is not on the type-balance card
    let won = 0, fought = 0;
    for (const theirs of ROSTER) if (theirs !== mine && theirs.id !== 'steeze') {
      let w = 0;
      for (let s = 0; s < SEEDS; s++) { const o = simulateBout(fighter(mine), fighter(theirs), `types:${s}`).winner; w += o === 0 ? 1 : o === null ? 0.5 : 0; }
      won += w; fought += SEEDS;
      if (edge(typeOf(mine.id), typeOf(theirs.id)) > 0) { favoured[0] += w; favoured[1] += SEEDS; }
      if (ANCIENT_TYPES.includes(typeOf(mine.id)) && ANCIENT_TYPES.includes(typeOf(theirs.id))) {
        triadByType[typeOf(mine.id)][0] += w; triadByType[typeOf(mine.id)][1] += SEEDS;
      }
    }
    byType[typeOf(mine.id)][0] += won; byType[typeOf(mine.id)][1] += fought;
    if (rarityOf(mine.id) === 3) { rareTotals[0] += won; rareTotals[1] += fought; }
    assert.ok(won / fought >= 0.10 && won / fought <= 0.92, `${mine.id} wins ${Math.round((100 * won) / fought)}% of its level 5 bouts`);
  }
  const edgeRate = favoured[0] / favoured[1];
  assert.ok(edgeRate > 0.80 && edgeRate < 0.96, `the favoured type wins ${Math.round(100 * edgeRate)}%`);
  for (const type of MODERN_TYPES) {
    const [won, fought] = byType[type];
    assert.ok(Math.abs(won / fought - 0.5) < 0.14, `${type} wins ${Math.round((100 * won) / fought)}% over the field`);
  }
  const rareMean = rareTotals[0] / rareTotals[1];
  for (const type of ANCIENT_TYPES) {
    const [won, fought] = byType[type];
    assert.ok(Math.abs(won / fought - rareMean) < 0.08, `${type} wins ${Math.round((100 * won) / fought)}% over the field vs rare mean ${Math.round(100 * rareMean)}%`);
    const [tw, tf] = triadByType[type];
    assert.ok(Math.abs(tw / tf - 0.5) < 0.14, `${type} wins ${Math.round((100 * tw) / tf)}% inside the Ancient Triad`);
  }
  // (with the perks on, levels 1 and 10 were measured too: every type within about five points of even, the edge 77% to 79%)
  // a plain fighter (tests, balance runs) has no type, so the same pairing fought plain does not lean
  let plain = 0;
  for (let s = 0; s < 200; s++) plain += simulateBout({ ...fighter(ROSTER.find((b) => b.id === 'phrictus')), plain: true }, { ...fighter(ROSTER.find((b) => b.id === 'lamprima')), plain: true }, `plain:${s}`).winner === 0 ? 1 : 0;
  assert.ok(plain / 200 > 0.35 && plain / 200 < 0.65, `with no types Flier against Brawler is ${Math.round(plain / 2)}%`);
});

test('DEF reduces incoming damage instead of causing misses, crits deal 1.5x, and rarity shows on visible stats & move power', () => {
  const f = (species, more = {}) => ({ species, name: species, level: 1, mood: 60, ...more });
  const open = (a, b, more) => { const S = startBout(f(a, more), f(b, more), 'vis'); return { S, mine: odds(S, 0) }; };
  const near = (got, want, what) => assert.ok(Math.abs(got - want) <= 1, `${what}: ${got}, about ${want}`);

  // High-DEF Shell takes less damage on regular hits, but DEF does NOT reduce hit accuracy (only SPD does).
  const vsBalanced = open('lamprima', 'chrysochroa', { level: 10 }).mine;
  const vsShell = open('lamprima', 'eupholus', { level: 10 }).mine;
  assert.ok(vsShell.basic.dmg[1] < vsBalanced.basic.dmg[1], 'Shell DEF mitigates damage');
  assert.ok(vsShell.basic.hit >= vsBalanced.basic.hit, 'Shell high DEF does not inflate miss rate when slower');

  // Visible rarity strength: strictly tiered base stats + RARITY_POWER_BONUS, zero invisible rarity/type perks
  assert.deepEqual([RARITY_POWER_BONUS[1], RARITY_POWER_BONUS[2], RARITY_POWER_BONUS[3], RARITY_POWER_BONUS[4]], [0, 2, 4, 7]);
  for (const bug of ROSTER) {
    if (bug.id === 'steeze' || bug.lateBloomer) continue;
    const tot = statTotal(effectiveStats(bug.id, 0)), r = rarityOf(bug.id);
    if (r === 1) assert.ok(tot >= 13 && tot <= 14, `${bug.id} common BST ${tot}`);
    if (r === 2) assert.ok(tot >= 15 && tot <= 16, `${bug.id} uncommon BST ${tot}`);
    if (r === 3) assert.ok(tot >= 17 && tot <= 18, `${bug.id} rare BST ${tot}`);
    if (r === 4) assert.ok(tot >= 20, `${bug.id} legendary BST ${tot}`);
  }

  // Species Trait behaviors still work and emit trait metadata
  for (const bug of ROSTER) assert.ok(traitFor(bug.id).name && traitFor(bug.id).description, `${bug.id} has a trait`);
  const swim = open('onymacris', 'notonecta'), surprised = swim.mine.basic.hit;
  swim.S.side[1].met = true;
  assert.ok(odds(swim.S, 0).basic.hit - surprised >= 0.30 && odds(swim.S, 0).basic.hit > surprised);

  const hiss = open('pyrrhocoris', 'gromphadorhina'), hissedAt = hiss.mine.basic.dmg[1];
  hiss.S.side[0].attacks = 3;
  near(hissedAt, odds(hiss.S, 0).basic.dmg[1] * (1 - TRAIT.hiss), 'a strike at a cockroach that is still hissing');

  const iron = open('lamprima', 'phloeodes', { level: 10 });
  for (const move of Object.values(iron.mine)) if (move.dmg) assert.ok(move.dmg[1] <= Math.round(iron.S.maxHp[1] * TRAIT.iron));

  const lines = open('pyrrhocoris', 'arachnocampa'), free = lines.mine.basic.dmg[1];
  lines.S.side[0].attacks = 10;
  near(odds(lines.S, 0).basic.dmg[1], free * (1 - 10 * TRAIT.thread), 'a strike from ten threads in');

  let bursts = 0, saved = 0;
  for (let seed = 0; seed < 40; seed++) {
    const S = startBout(f('colobopsis'), f('onymacris'), `goo:${seed}`), goo = [];
    while (!S.over) goo.push(...stepBout(S, 'basic', 'basic').filter((r) => r.ability === 'Yellow Goo'));
    assert.ok(goo.length <= 1, 'only once a fight');
    if (S.winner === 1) assert.equal(goo.length, 1, 'it never goes down without bursting');
    for (const r of goo) {
      bursts++; assert.ok(r.dmg <= TRAIT.goo); assert.deepEqual(S.rounds.at(-1), r, 'the burst ends the fight either way');
      if (r.hp[1] === 0) { saved++; assert.deepEqual([r.hp[0], S.winner], [1, 0]); } else assert.deepEqual([r.hp[0], S.winner], [0, 1]);
    }
  }
  assert.ok(bursts >= 5 && saved >= 0, `${bursts} bursts, ${saved} of them won the fight`);
  near(open('colobopsis', 'pyrrhocoris').mine.basic.dmg[1], open('colobopsis', 'pyrrhocoris', { plain: true }).mine.basic.dmg[1] * (1 - TRAIT.minor), 'and it bites like a minor worker');

  let flashes = 0, halved = 0;
  for (let seed = 0; seed < 20; seed++) {
    const S = startBout(f('photuris', { level: 10 }), f('lamprima', { level: 10 }), `second-signal:${seed}`);
    while (!S.over) {
      const step = stepBout(S, 'basic', 'basic'), flashed = step.find((r) => /flashes its colours/.test(r.line));
      if (!flashed) continue;
      flashes++;
      assert.ok(S.hp[0] > 0 && S.hp[0] < S.maxHp[0] / 4); assert.equal(S.side[1].spots, TRAIT.encore);
      const full = (() => { S.side[1].spots = 0; const d = odds(S, 1).basic.dmg[0]; S.side[1].spots = TRAIT.encore; return d; })();
      if (full < S.hp[0]) { halved++; near(odds(S, 1).basic.dmg[0], full * (1 - TRAIT.encore), 'the startled bug\'s next strike'); }
      while (!S.over && S.side[1].spots) stepBout(S, 'basic', 'basic');
      assert.equal(S.side[1].spots, 0, 'the spots clear with its next attack');
      while (!S.over) assert.ok(!stepBout(S, 'basic', 'basic').some((r) => /flashes its colours/.test(r.line)), 'only once a fight');
    }
  }
  assert.ok(flashes >= 1 && halved >= 1, `Second Signal fired ${flashes} times`);
});
