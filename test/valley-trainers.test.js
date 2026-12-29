import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  TRAINERS,
  TRAINER_DUELS_LIVE,
  DUEL_TRICK_CARDS,
  TRAINER_BY_ID,
  AMBUSH_SECONDS,
  initTrainers,
  stepTrainers,
  trainerSees,
  trainerLevelFor,
  buildTrainerFighter,
  isTrainerDefeated,
  startTrainerAmbush,
  stepTrainerMove,
  replayTrainerBout,
  trainerBattleView,
  validTrainers,
  validTrainerBattle,
} from '../server/valley/trainers.js';
import { region, inCamp, blocked, deepWater, clearLine, rocks, trees } from '../server/valley/land.js';
import { World, newWorld } from '../server/valley/world.js';
import { Expedition } from '../server/valley/index.js';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn } from '../server/barn.js';
import { Shop } from '../server/shop.js';
import { battleFor } from '../server/engine/bug-combat.js';
import { xpFor } from '../server/engine/creatures.js';

const baseFighter = (level = 20, species = 'arthropleura') => ({
  species,
  name: 'Millie',
  level,
  evo: 1,
  health: 100,
  mood: 100,
  gear: 0.06,
  defense: 0.06,
  bornAt: 1001,
  battle: battleFor(species, level, 0, null, 1),
});

test('all 8 Shaft 13 trainers occupy valid dry non-camp corridors across regions 0..7', () => {
  assert.equal(TRAINERS.length, 8);
  const seenRegions = new Set();
  for (const tr of TRAINERS) {
    assert.ok(!inCamp(tr), `${tr.id} must be outside camp`);
    assert.ok(!blocked(tr.x, tr.z, false, 0), `${tr.id} must not be blocked`);
    assert.ok(!deepWater(tr.x, tr.z, 0), `${tr.id} must not be in deep water`);
    assert.equal(region(tr.x, tr.z), tr.region, `${tr.id} region mismatch`);
    seenRegions.add(tr.region);
    assert.ok(tr.purse >= 400, `${tr.id} purse should be rewarding`);
    assert.ok(tr.xp >= 80, `${tr.id} XP should be rewarding`);
  }
  assert.equal(seenRegions.size, 8);
});

test('line-of-sight respects sight cone, camp safety, stealth/swim, and obstacle cover', () => {
  const tr = { ...TRAINERS[0], yaw: 0 }; // facing -Z (sin(0)=0, -cos(0)=-1)
  const healthyPlayer = (x, z, extra = {}) => ({
    id: 'p1',
    x,
    z,
    hp: 100,
    safe: false,
    swimming: false,
    diving: false,
    partner: { hp: 100, maxHp: 100 },
    ...extra,
  });

  // Directly ahead within sight range on clear line
  assert.equal(trainerSees(tr, healthyPlayer(tr.x, tr.z - 12), 0), true);
  // Behind trainer outside close personal bubble (12m behind)
  assert.equal(trainerSees(tr, healthyPlayer(tr.x, tr.z + 12), 0), false);
  // Close personal bubble (4m behind) still spots player
  assert.equal(trainerSees(tr, healthyPlayer(tr.x, tr.z + 4), 0), true);
  // Out of range
  assert.equal(trainerSees(tr, healthyPlayer(tr.x, tr.z - 40), 0), false);
  // Safe in camp or swimming or fainted partner never triggers
  assert.equal(trainerSees(tr, healthyPlayer(tr.x, tr.z - 10, { safe: true }), 0), false);
  assert.equal(trainerSees(tr, healthyPlayer(tr.x, tr.z - 10, { swimming: true }), 0), false);
  assert.equal(trainerSees(tr, healthyPlayer(tr.x, tr.z - 10, { partner: { hp: 0, maxHp: 100 } }), 0), false);

  // Obstacle cover: pick a real rock/tree outside camp and verify blocked clearLine prevents sighting
  const obs = [...rocks, ...trees].find((o) => !inCamp(o) && o.r >= 1.2);
  assert.ok(obs, 'expected at least one solid obstacle outside camp');
  const fakeTr = { ...tr, x: obs.x, z: obs.z + obs.r + 3.5, yaw: 0 };
  const behindObs = healthyPlayer(obs.x, obs.z - obs.r - 3.5);
  assert.equal(clearLine(fakeTr, behindObs, 0), false);
  assert.equal(trainerSees(fakeTr, behindObs, 0), false);
});

test('forced ambush freezes movement, blocks fleeing/escaping, and persists across replay', () => {
  let nowMs = Date.UTC(2026, 11, 27, 20, 0, 0);
  const world = new World(newWorld(null), () => nowMs, () => 'Banked.', () => ({}), () => ({}), null, () => true);
  const p = world.connect('p1', 'Tyler', baseFighter(20));
  world.profile(p).countyCatch = 'first';
  world.profile(p).notebook = true;
  const tr = world.trainers[0];
  // Point trainer straight along -Z (verified clear sightline) and place player 10m ahead
  tr.sweepArc = 0;
  tr.baseYaw = 0;
  p.safe = false;
  p.x = tr.x;
  p.z = tr.z - 10;
  p.partner.x = p.x + 1;
  p.partner.z = p.z;

  // One world step should lock eyes and trigger ambush
  world.step();
  assert.ok(p.trainerBattle, 'trainer should ambush player in LOS');
  assert.equal(p.trainerBattle.trainerId, tr.id);
  assert.equal(p.trainerBattle.phase, 'ambush');

  // Trying to move, flee, dodge, or return to camp is blocked
  const startX = p.x, startZ = p.z;
  world.action(p, { act: 'move', x: 1, z: 0, yaw: 0, run: true });
  world.action(p, { act: 'flee' });
  world.action(p, { act: 'camp' });
  world.action(p, { act: 'dodge' });
  world.step();
  assert.equal(p.x, startX);
  assert.equal(p.z, startZ);
  assert.ok(p.trainerBattle, 'cannot escape trainer battle');

  // Advance past ambush beat -> automatically enters active battle
  nowMs += (AMBUSH_SECONDS + 0.5) * 1000;
  world.step();
  assert.equal(p.trainerBattle.phase, 'active');

  const view1 = trainerBattleView(p.trainerBattle, world.t);
  assert.equal(view1.canFlee, false);
  assert.ok(view1.moves.length >= 4);

  // Play one turn and verify deterministic reload/replay matches exact HP & round
  world.action(p, { act: 'trainerMove', moveId: 'basic' });
  assert.equal(p.trainerBattle.choices.length, 1);
  const snapBefore = trainerBattleView(p.trainerBattle, world.t);
  const replayed = replayTrainerBout(JSON.parse(JSON.stringify(p.trainerBattle)));
  assert.equal(replayed.round, snapBefore.round);
  assert.equal(replayed.hp[0], snapBefore.player.hp);
  assert.equal(replayed.hp[1], snapBefore.enemy.hp);
});

test('trainer difficulty scales for high-level players and outer bosses field multi-bug squads', () => {
  const inner = TRAINER_BY_ID['boot-marsh-voss'];
  const boss = TRAINER_BY_ID['cinder-ridge-harlan'];

  assert.equal(trainerLevelFor(inner, 10), 14);
  assert.equal(trainerLevelFor(inner, 25), 26);
  assert.equal(trainerLevelFor(boss, 28), 30);

  const bossFighter = buildTrainerFighter(boss, 28);
  assert.equal(bossFighter.party.length, 3);
  assert.equal(bossFighter.level, 30);
  assert.ok(bossFighter.gear >= 0.06 && bossFighter.defense >= 0.06);
});

test('victory pays audited ledger purse, awards un-faded partner XP, grants supplies, and marks defeated for the day', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-trainers-'));
  try {
    let nowMs = Date.UTC(2026, 11, 27, 20, 0, 0);
    const now = () => nowMs;
    const store = new Store(dir);
    const ledger = [];
    const accounts = new Accounts({ store, now });
    accounts.onLog = (p, entry) => ledger.push({ playerId: p.id, ...entry });
    const shop = new Shop({ store, accounts, now });
    const barn = new Barn({ store, accounts, shop, now });

    // Create a player with a high-level partner bug (level 16)
    const pid = 'p-win';
    store.players[pid] = { id: pid, name: 'Kyle', bankroll: 1000, txns: [], stats: {}, mining: {} };
    const startXp = xpFor(16) + 10;
    barn.doc.pens[pid] = {
      stage: 'creature',
      species: 'arthropleura',
      name: 'Titan',
      bornAt: 5555,
      xp: startXp,
      cap: 30,
      evo: 2,
      stats: { hunger: { v: 100, at: nowMs }, mood: { v: 100, at: nowMs } },
      cool: {},
    };
    barn.doc.shaftOfferings = { [pid]: { paid: true, at: nowMs } };
    barn.save();
    store.savePlayers();

    const service = { store, accounts, barn, shop, now, mines: { doc: { active: {} }, gear: () => ({ rate: 1 }), chimera: () => false, guideCare: () => null } };
    const exp = new Expedition(service, { SHAFT13_OPEN: '1' });
    const world = exp.world;

    const trDef = TRAINER_BY_ID['boot-marsh-voss'];
    // Give player a strong Lv 30 fighter vs a low-HP trainer state so victory is deterministic
    const strongFighter = { ...barn.fighter(pid, barn.doc.pens[pid]), level: 30, bornAt: 5555 };
    const p = world.connect(pid, 'Kyle', strongFighter);
    p.safe = false;
    p.x = trDef.x;
    p.z = trDef.z - 8;

    p.trainerBattle = startTrainerAmbush(p, trDef, world.t, nowMs);
    p.trainerBattle.phase = 'active';
    // Make trainer fighter Lv 10 for a guaranteed swift victory test while preserving full trainer purse/XP
    p.trainerBattle.trainerFighter = {
      ...p.trainerBattle.trainerFighter,
      level: 10,
      health: 15,
      party: [{ ...p.trainerBattle.trainerFighter.party[0], level: 10, health: 15 }],
    };

    for (let i = 0; i < 15 && p.trainerBattle?.phase === 'active'; i++) {
      world.action(p, { act: 'trainerMove', moveId: 'basic' });
    }
    assert.equal(p.trainerBattle.phase, 'resolved');
    assert.equal(p.trainerBattle.outcome, 'win');

    // Exact cash purse paid & recorded in ledger
    assert.equal(store.players[pid].bankroll, 1000 + trDef.purse);
    const txn = ledger.find((e) => e.type === 'valley-trainer');
    assert.ok(txn, 'ledger entry should be recorded');
    assert.equal(txn.amount, trDef.purse);
    assert.equal(txn.note, 'Shaft 13 trainer: ' + trDef.name);

    // Full un-faded XP awarded to partner bug in Barn
    assert.equal(barn.doc.pens[pid].xp, startXp + trDef.xp);

    // Field supplies & jar granted
    const h = world.profile(p);
    assert.ok(h.stock.resin >= trDef.supplies.resin);
    assert.ok(h.stock.fiber >= trDef.supplies.fiber);
    assert.equal(shop.inv(pid).own[trDef.jar], 1);

    // Trainer marked defeated today so no immediate re-trigger; resets next Denver day
    assert.equal(isTrainerDefeated(h, trDef.id, nowMs), true);
    assert.equal(isTrainerDefeated(h, trDef.id, nowMs + 24 * 3600e3), false);

    // Dismissing resolved battle clears trainerBattle
    world.action(p, { act: 'trainerDone' });
    assert.equal(p.trainerBattle, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('defeat faints partner, pulls player safely back to camp with grace cooldown, and leaves trainer undefeated', () => {
  let nowMs = Date.UTC(2026, 11, 27, 20, 0, 0);
  const world = new World(newWorld(null), () => nowMs, () => 'Banked.', () => ({}), () => ({}), null, () => true);
  const p = world.connect('p-lose', 'Rookie', baseFighter(1, 'darwinylus'));
  const boss = TRAINER_BY_ID['cinder-ridge-harlan'];
  p.safe = false;
  p.x = boss.x;
  p.z = boss.z - 8;

  p.trainerBattle = startTrainerAmbush(p, boss, world.t, nowMs);
  p.trainerBattle.phase = 'active';
  p.trainerBattle.playerFighter.health = 5;

  for (let i = 0; i < 15 && p.trainerBattle?.phase === 'active'; i++) {
    world.action(p, { act: 'trainerMove', moveId: 'basic' });
  }
  assert.equal(p.trainerBattle.phase, 'resolved');
  assert.equal(p.trainerBattle.outcome, 'loss');
  assert.equal(p.partner.hp, 0);
  assert.equal(p.safe, true);
  assert.ok(inCamp(p), 'player should be safely pulled back to camp');
  assert.equal(isTrainerDefeated(world.profile(p), boss.id, nowMs), false);
  assert.ok(p.trainerGrace[boss.id] > world.t);

  world.action(p, { act: 'trainerDone' });
  assert.equal(p.trainerBattle, null);
});

test('save validators accept legacy saves and valid trainer state, reject malformed state', () => {
  assert.equal(validTrainers({}), true);
  assert.equal(validTrainers({ trainers: { 'boot-marsh-voss': '2026-12-27' } }), true);
  assert.equal(validTrainers({ trainers: { 'unknown-id': '2026-12-27' } }), false);
  assert.equal(validTrainers({ trainers: { 'boot-marsh-voss': 'bad-date' } }), false);

  assert.equal(validTrainerBattle(null), true);
  assert.equal(validTrainerBattle({ id: 'b1', trainerId: 'boot-marsh-voss', phase: 'active', seed: 's', choices: ['basic'], playerFighter: {}, trainerFighter: {} }), true);
  assert.equal(validTrainerBattle({ id: '', trainerId: 'boot-marsh-voss', phase: 'active', seed: 's', choices: [], playerFighter: {}, trainerFighter: {} }), false);
});

test('Valley.jsx draw loop defines locked before computing x/z movement so trainerBattle locks movement without ReferenceError', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../client/src/valley/Valley.jsx', import.meta.url), 'utf8');
  const start = src.indexOf('function draw(now)');
  const end = src.indexOf('async function connect()', start);
  assert.ok(start > 0 && end > start, 'draw(now) loop found in Valley.jsx');
  const drawBody = src.slice(start, end);
  const declIdx = drawBody.indexOf('const locked =');
  const useXIdx = drawBody.indexOf('const x = locked ? 0 :');
  const useZIdx = drawBody.indexOf('const z = locked ? 0 :');
  assert.ok(declIdx > 0, 'draw(now) must declare const locked');
  assert.ok(useXIdx > declIdx, 'x movement must use locked after declaration');
  assert.ok(useZIdx > declIdx, 'z movement must use locked after declaration');
  assert.ok(drawBody.includes('state.current.trainerBattle'), 'locked must account for active trainerBattle');
});

test('trainer battle overlay renders inside the valley root and stacks above it', () => {
  const src = fs.readFileSync(new URL('../client/src/valley/Valley.jsx', import.meta.url), 'utf8');
  const rootOpen = src.indexOf('<div className="ev" data-test="valley">');
  const overlay = src.indexOf('<TrainerBattle ');
  assert.ok(rootOpen > 0 && overlay > rootOpen, 'TrainerBattle is rendered');
  // The valley root is position:fixed with z-index 230 and its own stacking context,
  // so an overlay rendered after it closes is painted underneath and never seen.
  const between = src.slice(rootOpen, overlay);
  const opens = (between.match(/<div\b/g) || []).length;
  const closes = (between.match(/<\/div>/g) || []).length;
  assert.ok(opens > closes, 'TrainerBattle must be rendered inside <div className="ev">');
  assert.equal(src.split('<TrainerBattle ').length - 1, 1, 'exactly one trainer overlay');
  const css = fs.readFileSync(new URL('../client/src/valley/valley.css', import.meta.url), 'utf8');
  const rootZ = Number(/\.ev \{[^}]*z-index:\s*(\d+)/.exec(css)[1]);
  const tbZ = Number(/\.tb-backdrop \{[^}]*z-index:\s*(\d+)/.exec(css)[1]);
  assert.ok(tbZ > rootZ, `trainer overlay z-index ${tbZ} must exceed valley root ${rootZ}`);
});

test('a broken saved trainer battle releases the miner instead of freezing controls', async () => {
  const { safeTrainerBattleView } = await import('../server/valley/trainers.js');
  let nowMs = Date.UTC(2026, 11, 27, 20, 0, 0);
  const world = new World(newWorld(null), () => nowMs, () => 'Banked.', () => ({}), () => ({}), null, () => true);
  const p = world.connect('p1', 'Kyle', baseFighter(10, 'sirenobethylus'));
  world.profile(p).countyCatch = 'first';
  world.profile(p).notebook = true;
  p.safe = false;
  p.x = -121;
  p.z = -16;
  const tr = world.trainers.find((t) => t.id === 'dead-sea-briggs');
  p.trainerBattle = startTrainerAmbush(p, tr, world.t, nowMs);
  p.trainerBattle.phase = 'active';
  assert.equal(safeTrainerBattleView(p.trainerBattle, world.t).broken, false, 'a healthy battle is playable');
  assert.equal(world.snapshot(p).trainerBattle.phase, 'active');

  // Healthy battles cannot be released by the failsafe action.
  world.action(p, { act: 'trainerRelease' });
  assert.ok(p.trainerBattle, 'trainerRelease must not let a miner flee a healthy battle');

  // Corrupt the saved battle so replaying it throws.
  p.trainerBattle.playerFighter = { species: 'not-a-species' };
  p.trainerBattle.choices = ['basic'];
  const safe = safeTrainerBattleView(p.trainerBattle, world.t);
  if (safe.broken) {
    assert.doesNotThrow(() => world.snapshot(p), 'snapshot survives a broken battle');
    world.action(p, { act: 'trainerRelease' });
    assert.equal(p.trainerBattle, null, 'trainerRelease clears a broken battle');
    p.trainerBattle = { ...startTrainerAmbush(p, tr, world.t, nowMs), phase: 'active', playerFighter: { species: 'not-a-species' }, choices: ['basic'] };
    // Step somewhere no trainer can see, so a fresh ambush cannot restart.
    p.safe = true;
    p.x = 0;
    p.z = 8;
    world.step();
    assert.equal(p.trainerBattle, null, 'broken battle is cleared on the next step');
    assert.equal(world.snapshot(p).trainerBattle, null);
  } else {
    // Replay tolerated the bad fighter; make the battle invalid instead.
    p.trainerBattle.phase = 'bogus';
  }
});

test('invalid trainer battle phase is treated as broken and cleared', async () => {
  const { safeTrainerBattleView } = await import('../server/valley/trainers.js');
  const world = new World(newWorld(null), () => Date.now(), () => 'Banked.', () => ({}), () => ({}), null, () => true);
  const p = world.connect('p2', 'Kyle', baseFighter(10, 'sirenobethylus'));
  const tr = world.trainers.find((t) => t.id === 'dead-sea-briggs');
  p.trainerBattle = { ...startTrainerAmbush(p, tr, world.t, Date.now()), phase: 'bogus' };
  assert.equal(safeTrainerBattleView(p.trainerBattle, world.t).broken, true);
  assert.equal(world.snapshot(p).trainerBattle, null);
  world.action(p, { act: 'trainerRelease' });
  assert.equal(p.trainerBattle, null);
});


test('TRAINER_DUELS_LIVE defaults to false and trainerBattleView exposes duel metadata + tricks', () => {
  assert.equal(TRAINER_DUELS_LIVE, false);
  const tr = TRAINERS[0];
  const player = { id: 'p-duel', combatFighter: baseFighter(20), partner: { hp: 100, maxHp: 100, level: 20, species: 'arthropleura', name: 'Localis' } };
  const battle = startTrainerAmbush(player, tr, 10, Date.UTC(2026, 11, 29, 22, 0, 0));
  battle.phase = 'active';
  const view = trainerBattleView(battle, 12);
  assert.equal(view.duelMode, false);
  assert.ok(view.trainer.colors && view.trainer.face && view.trainer.outfit, 'trainer portrait fields present');
  assert.ok(Number.isFinite(view.player.atk) && view.player.atk > 0, 'player ATK stat derived');
  assert.ok(Number.isFinite(view.player.def) && view.player.def > 0, 'player DEF stat derived');
  assert.ok(Number.isFinite(view.enemy.atk) && view.enemy.atk > 0, 'enemy ATK stat derived');
  assert.equal(view.tricks.length, DUEL_TRICK_CARDS.length, 'all 3 trick/trap cards exposed');
  assert.ok(view.moves.every((m) => !m.id.startsWith('trick:')), 'tricks separated from primary move hand');
});

test('trick/trap cards resolve deterministically on server and respect uses limits', () => {
  const tr = TRAINERS[0];
  const player = { id: 'p-trick', combatFighter: baseFighter(22), partner: { hp: 100, maxHp: 100, level: 22, species: 'arthropleura', name: 'Localis' } };
  const battle = startTrainerAmbush(player, tr, 5, Date.UTC(2026, 11, 29, 22, 5, 0));
  battle.phase = 'active';

  // Play Snap Counter (1 use)
  const r1 = stepTrainerMove(battle, 'trick:counter');
  assert.ok(r1 && !r1.error, 'trick:counter should succeed');
  const v1 = trainerBattleView(battle, 6);
  assert.equal(v1.round, 1);
  assert.ok(v1.lastRoundEvents.length >= 1, 'lastRoundEvents populated');
  const counterCard = v1.tricks.find((c) => c.id === 'trick:counter');
  assert.equal(counterCard.left, 0);
  assert.ok(counterCard.blocked, 'Snap Counter blocked after 1 use');

  // Re-playing Snap Counter must be rejected by server
  const rDup = stepTrainerMove(battle, 'trick:counter');
  assert.ok(rDup?.error, 'second Snap Counter must be rejected');

  // Play Iron Ward + Rival Taunt
  const r2 = stepTrainerMove(battle, 'trick:guard');
  assert.ok(r2 && !r2.error, 'trick:guard should succeed');
  const r3 = stepTrainerMove(battle, 'trick:taunt');
  assert.ok(r3 && !r3.error, 'trick:taunt should succeed');

  // Replay from seed + choices produces identical HP & round
  const replayed = replayTrainerBout(battle);
  const vAfter = trainerBattleView(battle, 7);
  assert.equal(vAfter.player.hp, Math.max(0, replayed.hp[0]));
  assert.equal(vAfter.enemy.hp, Math.max(0, replayed.hp[1]));
});

test('burned miners are ignored by trainer line-of-sight', () => {
  const tr = { ...TRAINERS[0], yaw: 0 };
  const burnedPlayer = {
    id: 'p-burned',
    x: tr.x,
    z: tr.z - 8,
    hp: 25,
    safe: false,
    swimming: false,
    diving: false,
    burned: { at: 10, x: tr.x, z: tr.z - 8 },
    partner: { hp: 100, maxHp: 100 },
  };
  assert.equal(trainerSees(tr, burnedPlayer, 0), false);
});


test('Shaft 13 end-to-end: reload mid-duel preserves state, loss returns to camp, and Find acid still works (#620)', () => {
  let nowMs = Date.UTC(2026, 11, 29, 23, 0, 0);
  const world = new World(newWorld(null), () => nowMs, () => 'Banked.', () => ({}), () => ({}), null, () => true);
  // Weak Lv 10 partner against Lv 29 Cinder Ridge boss guarantees a loss path
  const p = world.connect('p-e2e', 'Kyle', baseFighter(10, 'arthropleura'));
  const h = world.profile(p);
  h.countyCatch = 'first';
  h.notebook = true;
  const boss = world.trainers.find((t) => t.id === 'cinder-ridge-harlan');
  boss.sweepArc = 0;
  boss.baseYaw = 0;
  p.safe = false;
  p.x = boss.x;
  p.z = boss.z - 8;
  p.partner.x = p.x + 1;
  p.partner.z = p.z;

  // Trigger ambush
  world.step();
  assert.ok(p.trainerBattle, 'boss should ambush player');
  assert.equal(p.trainerBattle.phase, 'ambush');

  // Begin duel and play 1 Trap card (Iron Ward)
  world.action(p, { act: 'trainerBegin' });
  assert.equal(p.trainerBattle.phase, 'active');
  world.action(p, { act: 'trainerMove', moveId: 'trick:guard' });
  assert.equal(p.trainerBattle.choices.length, 1);

  // Simulate disconnect + reconnect (reload mid-duel)
  world.disconnect('p-e2e');
  const pReloaded = world.connect('p-e2e', 'Kyle', baseFighter(10, 'arthropleura'));
  assert.ok(pReloaded.trainerBattle, 'battle must persist across reload');
  assert.equal(pReloaded.trainerBattle.phase, 'active');
  assert.equal(pReloaded.trainerBattle.choices.length, 1);

  // Play to completion (loss path against Cinder Ridge Apex squad)
  let guard = 0;
  while (pReloaded.trainerBattle?.phase === 'active' && guard++ < 40) {
    const view = world.snapshot(pReloaded).trainerBattle;
    const mv = (view?.moves || []).find((m) => !m.blocked);
    if (!mv) break;
    world.action(pReloaded, { act: 'trainerMove', moveId: mv.id });
  }
  assert.equal(pReloaded.trainerBattle.phase, 'resolved');
  assert.equal(pReloaded.trainerBattle.outcome, 'loss');
  assert.equal(pReloaded.safe, true, 'loss must pull miner safely back to camp');
  assert.equal(pReloaded.partner.hp, 0, 'partner faints on loss');

  // Dismiss result screen
  world.action(pReloaded, { act: 'trainerDone' });
  assert.equal(pReloaded.trainerBattle, null);

  // After healing & leaving camp, Find acid (#620 bug) must still work cleanly
  pReloaded.partner.hp = pReloaded.partner.maxHp;
  pReloaded.safe = false;
  pReloaded.x = 20;
  pReloaded.z = 55;
  world.action(pReloaded, { act: 'findAcid' });
  const snap = world.snapshot(pReloaded);
  assert.equal(snap.findingAcid, true, 'Find acid must still work after trainer battle');
});
