import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { World, newWorld } from '../server/valley/world.js';
import { startTrainerAmbush } from '../server/valley/trainers.js';
import { inCamp, rimDistance } from '../server/valley/land.js';
import {
  SCATTERED_RUNES,
  FULL_COSMIC_LEASE_TEXT,
  SNEAK_GEAR,
  FACTIONS,
  CAMPAIGN_NPCS,
  STEALTH_OBJECTIVES,
  validCampaign,
  ensureCampaign,
  stealthStats,
} from '../server/valley/campaign/index.js';
import {
  PATROL_DEFS,
  NUISANCE_SPECIES,
  NUISANCE_GRACE_SECONDS,
  computeDetectionRadii,
  evaluateDetection,
} from '../server/valley/campaign/nuisanceDinos.js';

function makeWorld(opts = {}) {
  let clock = 1_700_000_000_000;
  let medicCharges = 0;
  let bankCalls = 0;
  const doc = newWorld(() => clock);
  const world = new World(
    doc,
    () => clock,
    () => { bankCalls++; return 'banked'; },
    () => ({ next: clock + 60_000, text: 'sifted' }),
    () => ({ value: 0, at: clock }),
    { jarsByKind: () => ({ tupperware: 1 }), spend: () => { throw new Error('Poker bankroll must NEVER be touched by Shaft 13 sneak gear!'); } },
    () => { medicCharges++; return true; },
    () => ({ purse: 0, xp: 0, jars: 0, newLevel: 5 })
  );
  const p = world.connect('p1', 'Tyler', {
    id: 'bug1',
    species: 'arthropleura',
    name: 'Arthro',
    level: 10,
    hp: 100,
    maxHp: 100,
    attack: 20,
    defense: 15,
    speed: 15,
    type: 'brawler',
  });
  return {
    world,
    doc,
    p,
    h: world.profile(p),
    advance(sec) {
      const steps = Math.round(sec / 0.05);
      for (let i = 0; i < steps; i++) {
        clock += 50;
        world.step();
      }
    },
    getMedicCharges: () => medicCharges,
    getBankCalls: () => bankCalls,
  };
}

test('backwards-compatible save migration preserves legacy profiles and active trainer battles', () => {
  // Legacy profile without campaign field
  const legacyProfile = { book: [], stock: { wood: 4, stone: 4, resin: 4, fiber: 4 } };
  assert.equal(validCampaign(legacyProfile), true);

  // Lazy initialization adds campaign cleanly without touching existing fields
  const c = ensureCampaign(legacyProfile);
  assert.equal(c.act, 0);
  assert.equal(c.scrip, 25);
  assert.equal(c.runes.length, 0);
  assert.equal(legacyProfile.stock.wood, 4);

  // Valid campaign passes validator
  assert.equal(validCampaign(legacyProfile), true);

  // Malformed campaign states are rejected
  assert.equal(validCampaign({ campaign: { act: -1, scrip: 100 } }), false);
  assert.equal(validCampaign({ campaign: { ...c, runes: ['fake-rune'] } }), false);
  assert.equal(validCampaign({ campaign: { ...c, runes: ['rune-1', 'rune-1'] } }), false);
  assert.equal(validCampaign({ campaign: { ...c, ownedGear: ['not-real-gear'] } }), false);

  // Active trainer battle on a player stays untouched when campaign initializes
  const { world, p } = makeWorld();
  const briggs = world.trainers.find((tr) => tr.id === 'dead-sea-briggs');
  p.trainerBattle = startTrainerAmbush(p, briggs, world.t, world.now());
  const view = world.snapshot(p);
  assert.equal(view.trainerBattle.trainerId, 'dead-sea-briggs');
  assert.equal(view.campaign.act, 0);
  assert.equal(view.campaign.runeTotal, 13);
});

test('all nuisance dinosaur patrols, NPCs, objectives, and 13 runes occupy valid in-rim coordinates', () => {
  assert.equal(SCATTERED_RUNES.length, 13);
  assert.equal(FACTIONS.length, 8);
  assert.equal(SNEAK_GEAR.length, 5);
  assert.ok(PATROL_DEFS.length >= 10);

  for (const r of SCATTERED_RUNES) {
    assert.ok(rimDistance(r.x, r.z) > 0, 'Rune inside valley rim: ' + r.id);
  }
  for (const npc of CAMPAIGN_NPCS) {
    assert.ok(rimDistance(npc.x, npc.z) > 0, 'NPC inside valley rim: ' + npc.id);
  }
  for (const obj of STEALTH_OBJECTIVES) {
    assert.ok(!inCamp(obj) && rimDistance(obj.x, obj.z) > 0, 'Objective outside camp & inside rim: ' + obj.id);
  }
  for (const def of PATROL_DEFS) {
    assert.ok(NUISANCE_SPECIES[def.species], 'Known species: ' + def.species);
    for (const wp of def.waypoints) {
      assert.ok(!inCamp(wp), 'Patrol stays outside Camp Zero: ' + def.id);
      assert.ok(rimDistance(wp.x, wp.z) > 0, 'Patrol inside valley rim: ' + def.id);
    }
  }
});

test('dinosaur stealth detection math: sneak + cover + sneak gear help, but a hard floor keeps it difficult', () => {
  const spec = NUISANCE_SPECIES.velociraptor;
  const baseStealth = stealthStats({ ownedGear: [], equippedGear: [] });
  const tier1 = stealthStats({ ownedGear: ['soft-moccasins'], equippedGear: ['soft-moccasins'] });
  const gearedStealth = stealthStats({
    ownedGear: ['chrono-boots', 'thermal-poncho', 'dino-musk'],
    equippedGear: ['chrono-boots', 'thermal-poncho', 'dino-musk'],
  });
  // One item per slot, so the strongest legal loadout is Chrono boots + Thermal poncho + Dino-Musk.
  const maxed = stealthStats({
    ownedGear: ['chrono-boots', 'thermal-poncho', 'dino-musk'],
    equippedGear: ['chrono-boots', 'thermal-poncho', 'dino-musk'],
    masterTimePunch: true,
  });

  assert.equal(baseStealth.detectionMult, 1);
  assert.ok(tier1.detectionMult < 1 && tier1.detectionMult >= 0.9, 'Tier 1 is a modest edge');
  assert.ok(tier1.detectionMult < baseStealth.detectionMult);
  assert.ok(gearedStealth.detectionMult < tier1.detectionMult, 'Best wearable kit beats Tier 1');
  assert.ok(gearedStealth.detectionMult >= 0.52, 'Best kit stays above the 52% detection floor');
  assert.ok(gearedStealth.alertRateMult >= 0.58, 'Best kit stays above the 58% alert floor');
  assert.ok(maxed.detectionMult >= 0.52, 'Even all gear plus the relic cannot drop detection below 52%');
  assert.ok(maxed.alertRateMult >= 0.58, 'Even all gear plus the relic cannot drop alert buildup below 58%');
  assert.ok(maxed.detectionMult < gearedStealth.detectionMult, 'The relic helps a little on top of the best kit');
  assert.ok(gearedStealth.sneakSpeedMult > 1.15, 'Chrono-Muffle Boots still speed up sneaking');

  const walkingPlayer = { x: 0, z: -18, sneaking: false, running: false, speed: 4.8 };
  const sneakingPlayer = { x: 0, z: -18, sneaking: true, running: false, speed: 2.1 };

  const baseWalk = computeDetectionRadii(spec, walkingPlayer, baseStealth, false);
  const baseSneak = computeDetectionRadii(spec, sneakingPlayer, baseStealth, false);
  const gearedSneak = computeDetectionRadii(spec, sneakingPlayer, gearedStealth, false);
  const gearedSneakCover = computeDetectionRadii(spec, sneakingPlayer, gearedStealth, true);

  assert.ok(baseSneak.sightRange < baseWalk.sightRange * 0.6, 'Crouching still shrinks the cone versus walking upright');
  assert.ok(gearedSneak.sightRange < baseSneak.sightRange, 'Gear shrinks a crouched cone');
  assert.ok(gearedSneak.sightRange > baseSneak.sightRange * 0.7, 'Gear does not erase the crouched cone');
  assert.ok(gearedSneakCover.sightRange < gearedSneak.sightRange, 'Cover still helps');
  assert.ok(baseWalk.sightRange > spec.sightRange, 'Walking upright is easier to spot than the raw sight range');

  const dino = { species: 'velociraptor', x: 0, z: 0, yaw: 0, alert: 0 };
  const r1 = evaluateDetection(dino, walkingPlayer, baseStealth, 1.0, false);
  assert.equal(r1.detected, true);
  assert.equal(r1.state, 'suspicious');
  const r2 = evaluateDetection({ ...dino, alert: r1.alert }, walkingPlayer, baseStealth, 3.0, false);
  assert.equal(r2.state, 'spotted');

  // Close, crouched, and fully geared: still inside the cone. Gear is not invisibility.
  const closeSneak = { x: 0, z: -8, sneaking: true, running: false, speed: 2.1 };
  const close = evaluateDetection(dino, closeSneak, maxed, 0.4, false);
  assert.equal(close.detected, true, 'A close crouched approach is still detected even with every bonus');
});

test('nuisance dinosaur encounter resolves cleanly and grants post-encounter grace cooldown (no stun-lock)', () => {
  const { world, p, h, advance } = makeWorld();
  // Place player directly in front of Boot Marsh Compsognathus Pack (past tutorial clearing)
  h.notebook = true;
  h.countyCatch = 'first';
  const dino = world.nuisanceDinos.dinos[0];
  p.safe = false;
  p.sneaking = false;
  for (let step = 0; step < 8 && !p.nuisanceEncounter; step++) {
    p.x = dino.x + Math.sin(dino.yaw) * 5;
    p.z = dino.z - Math.cos(dino.yaw) * 5;
    p.speed = 4.8;
    advance(0.5);
  }
  assert.ok(p.nuisanceEncounter, 'Standing un-sneaked in front of patrol triggers nuisance encounter');
  assert.equal(p.nuisanceEncounter.dinoId, dino.id);

  // Movement is blocked while encounter is active
  const beforeX = p.x;
  world.action(p, { act: 'move', x: 1, z: 0, yaw: 0 });
  advance(0.2);
  assert.equal(p.x, beforeX);

  // Resolve with distract (forced clean roll = 0.1)
  const scripBefore = ensureCampaign(h).scrip;
  world.action(p, { act: 'campaignNuisanceResolve', choice: 'distract', _testRoll: 0.1 });
  assert.equal(p.nuisanceEncounter, null);
  assert.equal(ensureCampaign(h).scrip, scripBefore + 10);
  assert.ok(p.nuisanceGraceUntil >= world.t + NUISANCE_GRACE_SECONDS - 0.1);

  // During grace cooldown, standing next to the dino cannot re-trigger an encounter!
  advance(3.0);
  assert.equal(p.nuisanceEncounter, null);
});

test('purchasing sneak gear uses Valley Scrip only (zero poker bankroll touch) and boosts sneak speed', () => {
  const { world, p, h, getBankCalls } = makeWorld();
  const c = ensureCampaign(h);
  assert.equal(c.scrip, 25);
  assert.deepEqual(SNEAK_GEAR.map((g) => g.cost), [750, 2000, 4500, 9000, 18000]);

  // Starting stipend cannot buy even Tier 1.
  world.action(p, { act: 'campaignBuyGear', gearId: 'soft-moccasins' });
  assert.ok(!c.ownedGear.includes('soft-moccasins'));
  assert.equal(c.scrip, 25);

  // Buy Soft-Soled Moccasins (750 Scrip)
  c.scrip = 750;
  world.action(p, { act: 'campaignBuyGear', gearId: 'soft-moccasins' });
  assert.equal(c.scrip, 0);
  assert.ok(c.ownedGear.includes('soft-moccasins'));
  assert.ok(c.equippedGear.includes('soft-moccasins'));
  assert.equal(stealthStats(c).rating, 8);
  assert.equal(getBankCalls(), 0, 'Zero poker bankroll interaction');

  // Cannot buy expensive gear without enough Scrip
  world.action(p, { act: 'campaignBuyGear', gearId: 'thermal-poncho' });
  assert.ok(!c.ownedGear.includes('thermal-poncho'));

  // Optional Valley Material -> Scrip trade works without touching poker bankroll
  h.stock.wood = 4;
  world.action(p, { act: 'campaignTradeMaterial', material: 'wood' });
  assert.equal(h.stock.wood, 0);
  assert.equal(c.scrip, 6);
  assert.equal(getBankCalls(), 0);

  // Equipping Chrono-Muffle Boots replaces boots slot and boosts sneak speed
  c.scrip = 9000;
  world.action(p, { act: 'campaignBuyGear', gearId: 'chrono-boots' });
  assert.ok(c.equippedGear.includes('chrono-boots'));
  assert.ok(!c.equippedGear.includes('soft-moccasins'), 'Same slot auto-swaps cleanly');
  assert.equal(stealthStats(c).sneakSpeedMult, 1.22);
});

test('Prologue + Act I quest progression, branching dialogue flags, faction affinity, and stealth side quests', () => {
  const { world, p, h } = makeWorld();
  const c = ensureCampaign(h);
  assert.equal(c.act, 0);
  assert.ok(c.activeQuests.includes('mq-prologue'));

  // 1. Prologue at Camp Zero: Inspect Intake Clock sticker -> Conspiracy I clue + start Act I
  world.action(p, { act: 'campaignTalk', npcId: 'npc-heeshee', nodeId: 'intro', choiceId: 'inspect' });
  assert.equal(c.flags.CONSPIRACY_I_1972_CONSOLE, true);
  assert.equal(c.factions['room-37'], 8);
  world.action(p, { act: 'campaignTalk', npcId: 'npc-heeshee', nodeId: 'stickerReply', choiceId: 'startAct1' });
  assert.equal(c.act, 1);
  assert.ok(c.completedQuests.includes('mq-prologue'));
  assert.ok(c.activeQuests.includes('mq-1-1'));

  // 2. Quest 1.1: Camp Chrono-9 (Kip Vance) + Silent Relay stealth side quest
  p.safe = false;
  p.x = -135;
  p.z = 135;
  world.action(p, { act: 'campaignTalk', npcId: 'npc-kip', nodeId: 'intro', choiceId: 'relay' });
  assert.ok(c.activeQuests.includes('sq-silent-relay'));
  world.action(p, { act: 'campaignTalk', npcId: 'npc-kip', nodeId: 'relayReply', choiceId: 'advance' });
  assert.ok(c.completedQuests.includes('mq-1-1'));
  assert.ok(c.activeQuests.includes('mq-1-2'));

  // Complete Silent Relay while sneaking for +30 Stealth Bonus!
  const scripBeforeObj = c.scrip;
  p.x = -175;
  p.z = 185;
  p.sneaking = true;
  world.action(p, { act: 'campaignInteractObjective', objectiveId: 'obj-chrono-relay' });
  assert.ok(c.completedQuests.includes('sq-silent-relay'));
  assert.equal(c.scrip, scripBeforeObj + 90 + 30);

  // 3. Quest 1.2: Surveyor Barge Zog-7 (Shop Steward Greg)
  p.x = -170;
  p.z = -146;
  world.action(p, { act: 'campaignTalk', npcId: 'npc-greg', nodeId: 'intro', choiceId: 'nixonWatch' });
  assert.equal(c.flags.GREG_HAS_NIXON_WATCH, true);
  assert.ok(c.activeQuests.includes('sq-nixon-dead-drop'));
  world.action(p, { act: 'campaignTalk', npcId: 'npc-greg', nodeId: 'watchReply', choiceId: 'advance' });
  assert.ok(c.completedQuests.includes('mq-1-2'));
  assert.ok(c.activeQuests.includes('mq-1-3'));

  // 4. Quest 1.3: Glasswood Abbey (Sister Maren — Grammar Intervention -> Master Gear #1 & Act I complete!)
  p.x = 360;
  p.z = 290;
  world.action(p, { act: 'campaignTalk', npcId: 'npc-maren', nodeId: 'intro', choiceId: 'grammar' });
  assert.equal(c.flags.ACT1_GRAMMAR_INTERVENTION, true);
  assert.equal(c.flags.MASTER_GEAR_1_RECOVERED, true);
  assert.ok(c.allies.includes('Sister Maren'));
  world.action(p, { act: 'campaignTalk', npcId: 'npc-maren', nodeId: 'grammarWin', choiceId: 'finishAct1' });
  assert.ok(c.completedQuests.includes('mq-1-3'));
  assert.equal(c.act, 2);
});

test('all 13 Scattered Runes collect end-to-end and unlock Legal Landlord, Master Time-Punch, and free Medic', () => {
  const { world, p, h, getMedicCharges } = makeWorld();
  const c = ensureCampaign(h);

  for (let i = 0; i < SCATTERED_RUNES.length; i++) {
    const r = SCATTERED_RUNES[i];
    p.safe = r.region === -1;
    p.x = r.x;
    p.z = r.z;
    world.action(p, { act: 'campaignCollectRune', runeId: r.id });
    assert.equal(c.runes.length, i + 1);
  }

  assert.equal(c.landlordUnlocked, true);
  assert.equal(c.masterTimePunch, true);
  assert.ok(c.completedQuests.includes('sq-thirteen-runes'));
  assert.ok(FULL_COSMIC_LEASE_TEXT.includes('LEGAL LANDLORD OF BUFFALO BILL\'S ACADEMY'));
  assert.equal(stealthStats(c).rating, 8);
  assert.equal(stealthStats(c).detectionMult, 0.93);

  // Verify Nurse Hikari's Medic Tent is now FREE ($0 fee)
  p.safe = true;
  p.x = 0;
  p.z = 12;
  p.hp = 50;
  world.action(p, { act: 'medic' });
  assert.equal(p.hp, 100);
  assert.equal(getMedicCharges(), 0, 'Master Time-Punch grants lifetime free Medic!');
});

test('UI touch controls are strictly gated on (pointer: coarse) and modals stay below TrainerBattle z-index 240', () => {
  const css = fs.readFileSync(new URL('../client/src/valley/campaign/campaign.css', import.meta.url), 'utf8');
  const valleyCss = fs.readFileSync(new URL('../client/src/valley/valley.css', import.meta.url), 'utf8');
  const valley = fs.readFileSync(new URL('../client/src/valley/Valley.jsx', import.meta.url), 'utf8');
  assert.ok(!valley.includes('s13-touch-sneak'), 'Keep only the Sneak button in the action row');
  assert.ok(/@media \(pointer: coarse\) \{\s*\.ev \.ev-burn-banner/.test(valleyCss), 'Touch burn HUD gated on pointer: coarse');
  assert.ok(!css.includes('max-width'), 'Never gate touch controls on viewport width');
  assert.ok(css.includes('z-index: 236') && css.includes('z-index: 237'), 'Campaign overlays stay below TrainerBattle z-index 240');
});
