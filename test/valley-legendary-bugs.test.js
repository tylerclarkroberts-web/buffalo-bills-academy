import test from 'node:test';
import assert from 'node:assert/strict';
import { newWorld, World } from '../server/valley/world.js';
import {
  species,
  originalBook,
  undergrowth,
  deepStrata,
  legendaryTitans,
  isLegendaryTitan,
  isTunedAnomaly,
  collectionRarity,
} from '../server/valley/catalog.js';
import {
  LEGENDARY_CONFIG,
  legendaryLevel,
  ensureLegendaryState,
  pickWeightedLegendary,
  stepLegendaries,
  retireLegendary,
  activeLegendaryView,
} from '../server/valley/legendaries.js';
import { beginEncounter } from '../server/valley/encounters.js';
import { canUseDye, validCollection } from '../server/valley/expedition.js';
import { openingSeconds, research, sealWidth } from '../server/valley/research.js';
import { makeBug } from '../client/src/valley/figures.js';

const now = 2400 * 1e6 + 600_000;

test('catalog has 50 Shaft 13 species with 3 distinct Legendary Titans that do not collide with Thunder Scorpion', () => {
  assert.equal(Object.keys(species).length, 50);
  assert.equal(originalBook.length, 33);
  assert.equal(undergrowth.length, 7);
  assert.equal(deepStrata.length, 7);
  assert.deepEqual(legendaryTitans, ['dynastes', 'goliathscorpio', 'acidpulex']);

  // Distinct IDs and names from Thunder Scorpion (brontoscorpio) and all other species
  const names = Object.values(species).map((s) => s.name);
  assert.equal(new Set(names).size, names.length);
  assert.notEqual(species.goliathscorpio.name, species.brontoscorpio.name);

  for (const id of legendaryTitans) {
    assert.equal(species[id].rank, 3);
    assert.equal(collectionRarity(id), 4);
    assert.equal(isLegendaryTitan(id), true);
    assert.equal(isTunedAnomaly(id), false);
    assert.deepEqual(research({ tier: 1, tuned: false, book: [], reports: [], trails: {} }, id), []);
  }
  assert.equal(isTunedAnomaly('secondhand'), true);
  assert.equal(isTunedAnomaly('uniontick'), true);
});

test('version 7 migrates cleanly to version 8 adding 3 hidden Legendary Titans while preserving existing wilds and catches', () => {
  const doc = newWorld(now);
  doc.version = 7;
  delete doc.legendary;
  doc.wilds = doc.wilds.filter((w) => !legendaryTitans.includes(w.species));
  Object.assign(doc.wilds[0], { hidden: true, cycle: 14, shiny: true, respawn: now / 1000 + 888 });
  const before = structuredClone(doc.wilds);

  const world = new World(doc, () => now);
  assert.equal(doc.version, 8);
  assert.ok(world.dirty);
  assert.deepEqual(world.wilds.slice(0, before.length), before);
  assert.ok(doc.legendary && doc.legendary.activeId === null);

  for (const id of legendaryTitans) {
    const w = world.wilds.find((a) => a.species === id);
    assert.ok(w, id + ' added');
    assert.equal(w.hidden, true, id + ' starts hidden until an emergence window');
  }
});

test('legendaries are Level 25+, have brutal tight dodge windows, massive HP, and tighter seal windows', () => {
  const world = new World(newWorld(now), () => now);
  for (const id of legendaryTitans) {
    const cfg = LEGENDARY_CONFIG[id];
    assert.ok(cfg.minLevel >= 25, id + ' minLevel >= 25');
    for (const roll of [0, 0.25, 0.5, 0.99]) {
      const lv = legendaryLevel(id, roll);
      assert.ok(lv >= cfg.minLevel && lv <= cfg.maxLevel, id + ' level in range');
    }
    const w = world.wilds.find((a) => a.species === id);
    world.spawn(w);
    assert.ok(w.level >= 25, id + ' spawned at Lv 25+');
    assert.ok(w.maxHp >= 600, id + ' has boss-scale HP: ' + w.maxHp);

    // Every move in the 3-move kit has a fast, hard-to-dodge telegraph (< 0.9s)
    const target = { x: w.x + 3, z: w.z };
    const windups = [];
    for (let phase = 0; phase < 3; phase++) {
      w.phase = phase;
      w.from = 100;
      const ok = beginEncounter(w, target, 100, 0.05);
      assert.equal(ok, true, id + ' phase ' + phase);
      windups.push(w.at - 100);
    }
    assert.ok(windups.every((dt) => dt <= 0.87), id + ' windups <= 0.87s: ' + windups.join(','));
    assert.ok(openingSeconds(species[id]) <= 1.35, id + ' short exposed opening');
    assert.ok(sealWidth(id, 4, {}, 'jar-mason') < sealWidth('secondhand', 4, {}, 'jar-mason'), id + ' harder seal');
  }
  // Acidblood Flea is the fastest / hardest to dodge of all three
  assert.ok(LEGENDARY_CONFIG.acidpulex.minLevel >= 28);
  assert.ok(LEGENDARY_CONFIG.acidpulex.hpMult > LEGENDARY_CONFIG.goliathscorpio.hpMult);
  assert.ok(LEGENDARY_CONFIG.acidpulex.dmgMult > LEGENDARY_CONFIG.goliathscorpio.dmgMult);
});

test('intermittent legendary spawns keep Acidblood Flea rarest, respect active windows, protect mid-fight, and apply cooldowns', () => {
  // Verify rarity ordering across 10,000 deterministic draws
  const counts = { dynastes: 0, goliathscorpio: 0, acidpulex: 0 };
  let seed = 1337;
  const detRng = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 10000; i++) {
    counts[pickWeightedLegendary({}, 1000, detRng)]++;
  }
  assert.ok(counts.dynastes > counts.goliathscorpio, 'Hercules Titan more common than Dread Emperor');
  assert.ok(counts.goliathscorpio > counts.acidpulex, 'Dread Emperor more common than Acidblood Flea');
  assert.ok(counts.acidpulex < 2000, 'Acidblood Flea is decisively the rarest (<20%): ' + counts.acidpulex);

  // Verify emergence, mid-fight protection, expiration despawn, and cooldown
  const doc = newWorld(now);
  const world = new World(doc, () => now);
  const state = ensureLegendaryState(doc, 1000);
  state.nextCheckAt = 1000;
  const notices = [];
  const fakePlayer = [{ id: 'p1' }];

  // Force emergence of acidpulex (rng returns 0.1 < 0.38, then 0.95 -> acidpulex bucket)
  const seq = [0.1, 0.95];
  let idx = 0;
  const emerged = stepLegendaries(doc, world.wilds, fakePlayer, 1000, (w) => world.spawn(w), (m) => notices.push(m), () => seq[idx++] ?? 0.5);
  assert.equal(emerged, true);
  assert.equal(state.activeId, 'acidpulex-0');
  assert.equal(notices.length, 1);

  const view = activeLegendaryView(doc, world.wilds, 1010);
  assert.ok(view && view.species === 'acidpulex' && view.rarest === true && view.level >= 28);

  // While owned/engaged, legendary must NOT despawn even past expiresAt
  const flea = world.wilds.find((w) => w.id === 'acidpulex-0');
  flea.owner = 'p1';
  const expiredMidFight = stepLegendaries(doc, world.wilds, fakePlayer, state.expiresAt + 10, (w) => world.spawn(w), (m) => notices.push(m));
  assert.equal(expiredMidFight, false);
  assert.equal(flea.hidden, false);

  // Once unengaged past expiresAt, it retreats underground and enters cooldown
  flea.owner = null;
  flea.aggro = null;
  const retreated = stepLegendaries(doc, world.wilds, fakePlayer, state.expiresAt + 10, (w) => world.spawn(w), (m) => notices.push(m), () => 0.5);
  assert.equal(retreated, true);
  assert.equal(state.activeId, null);
  assert.equal(flea.hidden, true);
  assert.ok(state.cooldowns.acidpulex > state.expiresAt + 3500);
  assert.ok(state.nextCheckAt > state.expiresAt + 700);
  assert.equal(activeLegendaryView(doc, world.wilds, state.expiresAt + 20), null);

  // Capturing retires with cooldown too
  flea.hidden = false;
  state.activeId = flea.id;
  retireLegendary(doc, flea, 5000, () => 0.5);
  assert.equal(flea.hidden, true);
  assert.equal(state.activeId, null);
  assert.ok(state.cooldowns.acidpulex >= 5000 + LEGENDARY_CONFIG.acidpulex.cooldownMin);
});

test('Acid-Etched camp canvas unlocks after catching all 3 Legendary Titans and 3D rigs render cleanly', () => {
  const h = { book: [...originalBook, ...undergrowth, ...deepStrata], canvas: 7, trophies: [], exhibits: {} };
  assert.equal(canUseDye(h, 7), false);
  assert.equal(validCollection(h), false);
  h.book.push(...legendaryTitans);
  assert.equal(canUseDye(h, 7), true);
  assert.equal(validCollection(h), true);

  for (const id of legendaryTitans) {
    const rig = makeBug({ species: id }, true);
    assert.ok(rig.mesh.geometry.attributes.position.count > 100, id + ' 3D rig built');
    rig.pose(1.5, 0.05, 0, { hp: 100, wind: 0.7, attack: 0.2 }, false);
    rig.mesh.updateMatrixWorld();
    rig.mesh.skeleton.update();
    assert.ok(rig.mesh.skeleton.boneMatrices.every(Number.isFinite), id + ' finite bones');
  }
});
