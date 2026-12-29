import test from 'node:test';
import assert from 'node:assert/strict';
import { World, newWorld } from '../server/valley/world.js';
import { campaignGuide, validCampaign, ensureCampaign, SNEAK_GEAR } from '../server/valley/campaign/index.js';
import { LIMIT } from '../server/valley/land.js';

function makeWorld() {
  let clock = 1_700_000_000_000;
  const doc = newWorld(() => clock);
  const world = new World(
    doc,
    () => clock,
    () => 'banked',
    () => ({ next: clock + 60_000, text: 'sifted' }),
    () => ({ value: 0, at: clock }),
    { jarsByKind: () => ({ tupperware: 1 }), spend: () => { throw new Error('Must never touch bankroll'); } },
    () => true,
    () => ({ purse: 0, xp: 0, jars: 0, newLevel: 5 })
  );
  const p = world.connect('p1', 'Scout', {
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
    p,
    h: world.profile(p),
    advance(sec) {
      const steps = Math.round(sec / 0.05);
      for (let i = 0; i < steps; i++) {
        clock += 50;
        world.step();
      }
    },
  };
}

test('repeatable dialogue choices do not farm infinite Scrip or faction standing', () => {
  const { world, p, h } = makeWorld();
  const startScrip = h.campaign?.scrip ?? 25;
  world.action(p, { act: 'campaignTalk', npcId: 'npc-heeshee', nodeId: 'intro', choiceId: 'pragmatic' });
  const afterFirstScrip = h.campaign.scrip;
  const afterFirstFaction = h.campaign.factions['camp-zero'];
  assert.equal(afterFirstScrip, startScrip + 25);
  assert.equal(afterFirstFaction, 3);

  // Repeat the exact same choice — must NOT pay Scrip or faction standing a second time
  world.action(p, { act: 'campaignTalk', npcId: 'npc-heeshee', nodeId: 'intro', choiceId: 'pragmatic' });
  assert.equal(h.campaign.scrip, afterFirstScrip);
  assert.equal(h.campaign.factions['camp-zero'], afterFirstFaction);
  assert.equal(validCampaign(h), true);
});

test('explicitly tracked campaign quest takes priority over County Inspector on HUD compass and auto-advances on completion', () => {
  const { world, p, h } = makeWorld();
  // Before tracking, a new miner is pointed at Foreman Heeshee (Prologue), not the County Inspector
  const snapBefore = world.snapshot(p);
  assert.equal(snapBefore.guide?.id, 'mq-prologue');
  assert.equal(h.campaign?.trackedId ?? null, null, 'default guide does not write trackedId into the save');

  // Tracking mq-prologue puts Foreman Heeshee on the HUD compass immediately
  world.action(p, { act: 'campaignTrack', id: 'mq-prologue' });
  const snapTracked = world.snapshot(p);
  assert.equal(snapTracked.guide?.id, 'mq-prologue');

  // Completing mq-prologue automatically advances trackedId to mq-1-1
  world.action(p, { act: 'campaignTalk', npcId: 'npc-heeshee', nodeId: 'payReply', choiceId: 'startAct1' });
  assert.equal(h.campaign.trackedId, 'mq-1-1');
  assert.equal(campaignGuide(h)?.id, 'mq-1-1');
});

test('stealth objective grants stealth bonus within grace window after stopping sneak to press Retrieve', () => {
  const { world, p, h, advance } = makeWorld();
  p.safe = false;
  p.x = -175;
  p.z = 185;
  // Sneak briefly, then stop moving (so p.sneaking becomes false, but lastSneakedAt is fresh)
  world.action(p, { act: 'move', x: 0, z: 0, yaw: 0, sneak: true, run: false });
  advance(0.1);
  assert.equal(p.sneaking, true);
  advance(0.5); // p.input expires -> p.sneaking becomes false, still within 2.5s grace
  assert.equal(p.sneaking, false);

  const beforeScrip = h.campaign?.scrip ?? 25;
  world.action(p, { act: 'campaignInteractObjective', objectiveId: 'obj-chrono-relay' });
  // Base 90 + Stealth bonus 30 = 120
  assert.equal(h.campaign.scrip, beforeScrip + 120);
});

test('quick-flee from nuisance dinosaur clamps player inside world bounds and burned/dialogue miners are exempt', () => {
  const { world, p, advance } = makeWorld();
  p.safe = false;
  p.x = LIMIT - 2;
  p.z = 0;
  p.nuisanceEncounter = {
    dinoId: 'test',
    name: 'Test Raptor',
    dinoX: LIMIT - 10,
    dinoZ: 0,
    distractChance: 0.5,
    fleeCostHp: 10,
    shooCostPartnerHp: 10,
  };
  world.action(p, { act: 'campaignNuisanceResolve', choice: 'flee' });
  assert.ok(Math.abs(p.x) <= LIMIT && Math.abs(p.z) <= LIMIT, 'Flee stays inside LIMIT');

  // Burned miners are exempt from nuisance dinosaur ambushes
  const dino = world.nuisanceDinos.dinos[0];
  p.x = dino.x;
  p.z = dino.z - 2;
  p.nuisanceGraceUntil = 0;
  p.burned = { x: p.x, z: p.z, at: world.t };
  advance(3.0);
  assert.equal(p.nuisanceEncounter, null);
});


test('friendly camp NPCs provide an 8m sanctuary from nuisance ambushes while runes remain guarded', () => {
  const { world, p, advance } = makeWorld();
  p.safe = false;
  // Stand 2m from Sister Maren (360, 290) where nd-glass-dilo patrols nearby
  p.x = 361.5;
  p.z = 291.5;
  p.nuisanceGraceUntil = 0;
  p.inDialogueUntil = 0;
  advance(6.0);
  assert.ok(!p.nuisanceEncounter, 'Standing next to Sister Maren does not trigger nuisance ambush');
});

test('collecting a tracked rune advances to the next rune and finishing all 13 clears sq-thirteen-runes tracking', () => {
  const { world, p, h } = makeWorld();
  p.safe = false;
  // Track rune-1 and collect it -> should advance to rune-2
  world.action(p, { act: 'campaignTrack', id: 'rune-1' });
  p.x = 4;
  p.z = 19;
  world.action(p, { act: 'campaignCollectRune', runeId: 'rune-1' });
  assert.equal(h.campaign.trackedId, 'rune-2');

  // Track sq-thirteen-runes and collect all remaining runes -> trackedId clears
  world.action(p, { act: 'campaignTrack', id: 'sq-thirteen-runes' });
  const coords = [
    ['rune-2', -146, 146], ['rune-3', -182, -158], ['rune-4', 372, 302],
    ['rune-5', -358, -348], ['rune-6', 130, 120], ['rune-7', -360, 350],
    ['rune-8', 382, -396], ['rune-9', 184, -162], ['rune-10', -445, -425],
    ['rune-11', 470, 230], ['rune-12', 451, -420], ['rune-13', 503, -512],
  ];
  for (const [id, x, z] of coords) {
    p.x = x;
    p.z = z;
    world.action(p, { act: 'campaignCollectRune', runeId: id });
  }
  assert.equal(h.campaign.landlordUnlocked, true);
  assert.equal(h.campaign.trackedId, 'mq-prologue', 'Advances from completed 13-runes quest to remaining active main quest');
});

test('clearing the campaign compass is remembered, and tracking again restores it', () => {
  const { world, p, h } = makeWorld();
  world.action(p, { act: 'campaignTrack', id: null });
  assert.equal(campaignGuide(h), null);
  assert.notEqual(world.snapshot(p).guide?.id, 'mq-prologue');
  world.action(p, { act: 'campaignTrack', id: 'mq-prologue' });
  assert.equal(campaignGuide(h)?.id, 'mq-prologue');
  assert.equal(validCampaign(h), true);
});

test('repriced stealth gear: full set costs 5,900 Scrip and existing owners keep their gear', () => {
  const { world, p, h } = makeWorld();
  const c = ensureCampaign(h);
  assert.equal(SNEAK_GEAR.reduce((n, g) => n + g.cost, 0), 5900);
  // A save from before the reprice that already owns gear keeps it, with no Scrip change.
  c.ownedGear.push('fern-cloak');
  c.equippedGear.push('fern-cloak');
  c.scrip = 40;
  ensureCampaign(h);
  assert.ok(h.campaign.ownedGear.includes('fern-cloak'));
  assert.equal(h.campaign.scrip, 40);
  c.scrip = 600;
  world.action(p, { act: 'campaignBuyGear', gearId: 'dino-musk' });
  assert.ok(!c.ownedGear.includes('dino-musk'), 'Tier 3 costs 1,000 now');
  c.scrip = 1000;
  world.action(p, { act: 'campaignBuyGear', gearId: 'dino-musk' });
  assert.ok(c.ownedGear.includes('dino-musk'));
  assert.equal(c.scrip, 0);
});
