// Slice #2 tests ("The Battle Feel"): diagonal battle layout, matchup pills, snappy turn-mode clock,
// 3-bug Stall squads (swap, manual snack, KO auto-tag-in, Barn HP settlement, 1v1 staked wager protection).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn } from '../server/barn.js';
import { Fights, FIGHT } from '../server/fights.js';
import { matchupTag, squadMatchupTag, edge, typeOf } from '../server/engine/bug-types.js';
import { BY_ID } from '../server/engine/creatures.js';
import { simulateBout, startBout, stepBout, LUNCH_CAP } from '../server/engine/bout.js';
import { layout, planBout, drawBout, roundStart } from '../client/src/barn/boutFx.js';

function mockCanvas(t) {
  const texts = [];
  const context = () => new Proxy({ pixels: [] }, {
    get: (o, k) => (k in o ? o[k]
      : k === 'measureText' ? () => ({ width: 40 })
      : k === 'createRadialGradient' ? () => ({ addColorStop() {} })
      : k === 'fillRect' ? (...a) => o.pixels.push(a)
      : k === 'fillText' ? (str) => { texts.push(String(str)); }
      : () => {}),
    set: (o, k, v) => { o[k] = v; return true; },
  });
  class Canvas { constructor(w, h) { this.width = w; this.height = h; this.ctx = context(); } getContext() { return this.ctx; } }
  const old = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = Canvas;
  t.after(() => { if (old === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = old; });
  return { Canvas, texts };
}

const mkFighter = (species, name = species, level = 10, extra = {}) => ({
  species,
  name,
  level,
  mood: 80,
  gear: 0,
  battle: { stance: 'balanced', specials: ['technique', 'signature'] },
  ...extra,
});

function barnFixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-slice2-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2026-12-01T12:00:00Z') }, now = () => clock.now;
  const store = new Store(dir), accounts = new Accounts({ store, now });
  const fights = new Fights({ now });
  const barn = new Barn({ store, accounts, fights, now, incubateMs: 1000, eggInt: () => 0 });
  const player = (id, cash = 1000) => {
    const p = store.players[id] = { id, name: id, kind: 'password', login: { username: id }, createdAt: clock.now };
    accounts.ensure(p);
    p.bankroll = cash;
    store.savePlayers();
    return id;
  };
  return { clock, store, barn, fights, player };
}

test('matchupTag and squadMatchupTag reflect advantage, non-damaging neutrality, and fire ant water immunity', () => {
  const all = Object.keys(BY_ID);
  const advPair = (() => {
    for (const a of all) for (const b of all) {
      if (a !== 'solenopsis' && edge(typeOf(a), typeOf(b)) > 0) return [a, b];
    }
    return null;
  })();
  assert.ok(advPair, 'found a type-advantaged species pair');
  const [att, def] = advPair;

  assert.deepEqual(matchupTag(att, def, 'strike'), { edge: 1, label: '2× CRUSHES', tone: 'super' });
  assert.deepEqual(matchupTag(def, att, 'strike'), { edge: -1, label: '½× WEAK', tone: 'weak' });
  assert.equal(matchupTag(att, def, 'heal'), null, 'heal moves do not get weakness/crush pills');
  assert.equal(matchupTag(att, def, 'clam'), null, 'Clam Up does not get weakness/crush pills');
  assert.equal(matchupTag(att, def, 'swap'), null, 'swap does not get weakness/crush pills');
  assert.deepEqual(squadMatchupTag(att, def), { edge: 1, label: '2× CRUSHES', tone: 'super' });
  assert.deepEqual(squadMatchupTag(def, att), { edge: -1, label: '½× WEAK', tone: 'weak' });

  const waterBug = all.find((id) => typeOf(id) === 'water');
  assert.ok(waterBug, 'found a water-type species');
  assert.equal(matchupTag('solenopsis', waterBug, 'strike'), null, 'Fire Ant takes/gives neutral with Water');
  assert.equal(matchupTag(waterBug, 'solenopsis', 'strike'), null, 'Water vs Fire Ant stays neutral');
  assert.deepEqual(squadMatchupTag('solenopsis', waterBug), { edge: 0, label: 'EVEN', tone: 'even' });
});

test('1v1 RNG and simulateBout outcomes are identical with or without a single-bug party', () => {
  const a = mkFighter('pheropsophus', 'Boom', 8, { health: 70 });
  const b = mkFighter('helicopsyche', 'Casey', 8, { health: 70 });
  const direct = simulateBout(a, b, 'rng-invariant-seed');
  const withParty = simulateBout({ ...a, party: [a] }, { ...b, party: [b] }, 'rng-invariant-seed');
  assert.equal(direct.winner, withParty.winner);
  assert.deepEqual(direct.hp, withParty.hp);
  assert.deepEqual(direct.rounds, withParty.rounds);
});

test('voluntary swap and manual snack preserve HP/cooldowns, emit swap round, and respect Fights active vs startFighters', () => {
  const lunch = { name: 'Bug Banquet', heal: LUNCH_CAP };
  const lead = mkFighter('pheropsophus', 'Lead', 10, { lunch, health: 85 });
  const reserve = mkFighter('mantispa', 'Reserve', 10, { health: 92 });
  const foe = mkFighter('lamprima', 'Foe', 10, { health: 90 });

  const S = startBout({ ...lead, party: [lead, reserve] }, foe, 'swap-snack-seed');
  S.allowKoSwap = [true, false];
  S.by = 0;
  S.side[0].readyAt.technique = 5;
  S.side[0].weaken = 0.8;
  S.hp[0] = Math.max(20, S.hp[0] - 25);
  const savedLeadHp = S.hp[0];

  const swapEvents = stepBout(S, 'swap:1');
  assert.equal(swapEvents[0].effect, 'swap');
  assert.equal(swapEvents[0].by, 0);
  assert.equal(swapEvents[0].swapTo, 1);
  assert.equal(S.active[0], 1);
  assert.equal(S.party[0][0].hp, savedLeadHp, 'outgoing HP stored on party slot 0');
  assert.equal(S.party[0][0].state.readyAt.technique, 5, 'outgoing cooldown preserved');
  assert.equal(S.party[0][0].state.weaken, 1, 'status cleared on swap out');
  assert.equal(S.side[0].c.name, 'Reserve');

  // Reserve enters after voluntary swap; packed lunch auto-eats only below half health
  S.hp[0] = Math.floor(S.maxHp[0] * 0.4);
  S.side[0].lunch = lunch;
  S.side[0].ate = false;
  const snackEvents = stepBout(S, 'basic', 'basic');
  const lunchEv = snackEvents.find((e) => e.moveId === 'lunch');
  assert.ok(lunchEv && lunchEv.healed > 0);
  assert.equal(S.side[0].ate, true);

  // Server Fights.line swap test: fighters updates while startFighters keeps lead
  let tNow = 1000;
  const f = new Fights({ now: () => tNow });
  const bout = f.start({
    id: 'swap-fight',
    kind: 'bout',
    players: ['p1', null],
    fighters: [{ ...lead, party: [lead, reserve] }, foe],
    seed: 'fights-swap',
    watching: ['p1'],
    squadEnabled: [true, false],
  });
  bout.S.by = 0;
  tNow += FIGHT.animIntroMs + 50;
  assert.equal(f.line(bout, 'p1', [], { swap: 1, act: true }), true);
  assert.equal(bout.startFighters[0].species, 'pheropsophus');
  assert.equal(bout.fighters[0].species, 'mantispa');
  const v = f.view(bout, 'p1', 0, { turnMode: true });
  assert.equal(v.party.find((p) => p.active).slot, 1);
  assert.equal(v.party.length, 2);
});

test('watched KO auto-swaps squadmate, unwatched sim does not, and Barn.keepHealth settles multi-bug HP', (t) => {
  const { clock, store, barn, fights, player } = barnFixture(t);
  const p1 = player('alice', 5000);
  const p2 = player('bob', 5000);

  barn.layEgg(p1);
  barn.layEgg(p2);
  clock.now += 2000;
  barn.view(p1);
  barn.view(p2);
  barn.adopt(p1, { wildId: 'w1', battleId: 'b1', species: 'mantispa', level: 8, health: 90 });

  const lead1 = barn.refresh(p1);
  const lead2 = barn.refresh(p2);
  const { lead, list } = barn.squadFighters(p1, lead1);
  assert.equal(list.length, 2, 'alice has 2 standing squad bugs');
  assert.equal(lead.party.length, 2);

  // A Barn bout is one bug each, money on it or not; only a player challenge brings the squad
  const f1Spec = barn.fighter(p1, lead1);
  const f2Spec = barn.fighter(p2, lead2);
  barn.startFight('free-bout', [
    { player: store.players[p1], pen: lead1, fighter: f1Spec },
    { player: store.players[p2], pen: lead2, fighter: f2Spec },
  ], [0, 0], false, p1);
  const freeFight = fights.get('free-bout');
  assert.deepEqual(freeFight.squadEnabled, [false, false]);
  assert.equal(freeFight.S.party[0].length, 1);
  fights.finish(freeFight, 0, 'forfeit');

  barn.startFight('staked-bout', [
    { player: store.players[p1], pen: lead1, fighter: barn.fighter(p1, lead1) },
    { player: store.players[p2], pen: barn.refresh(p2), fighter: barn.fighter(p2, barn.refresh(p2)) },
  ], [100, 100], false, p1);
  const stakedFight = fights.get('staked-bout');
  assert.deepEqual(stakedFight.squadEnabled, [false, false]);
  assert.equal(stakedFight.S.party[0].length, 1);

  // Simulate KO auto-swap when watched vs unwatched
  const a1 = mkFighter('menacanthus', 'GlassOne', 1, { health: 10, plain: true });
  const a2 = mkFighter('dryococelus', 'TankTwo', 12, { health: 100 });
  const bigFoe = mkFighter('lamprima', 'Crusher', 15, { health: 120, plain: true });

  const runKoCheck = (allowKoSwap) => {
    const S = startBout({ ...a1, party: [a1, a2] }, bigFoe, 'ko-swap-seed');
    S.allowKoSwap = [allowKoSwap, false];
    S.hp[0] = 1;
    for (let guard = 0; guard < 8 && S.party[0][0].hp > 0 && !S.over; guard++) {
      S.by = 1;
      const evs = stepBout(S, 'basic');
      const koSwapEv = evs.find((e) => e.effect === 'swap' && e.koSwap);
      if (koSwapEv) return { S, koSwapEv };
    }
    return { S, koSwapEv: null };
  };
  const watched = runKoCheck(true);
  assert.equal(watched.S.over, false, 'fight continues while reserve stands');
  assert.equal(watched.S.active[0], 1, 'KO auto-swaps to slot 1');
  assert.equal(watched.koSwapEv.koSwap, true);
  assert.equal(watched.koSwapEv.swapTo, 1);

  const unwatched = runKoCheck(false);
  assert.equal(unwatched.S.over, true, 'unwatched/auto bout stops when lead drops without KO tag-in');
  assert.equal(unwatched.S.winner, 1);

  // Verify Barn.keepHealth zeroes fallen squadmate and saves survivor HP using squad bornAt
  const mockFight = {
    kind: 'mines',
    players: [p1, null],
    fighters: [list[0], bigFoe],
    bugs: [list[0].bornAt, null],
    S: {
      party: [[
        { slot: 0, bornAt: list[0].bornAt, hp: 50, maxHp: 100, entered: true },
        { slot: 1, bornAt: list[1].bornAt, hp: 0, maxHp: 100, entered: true },
      ], null],
      active: [0, 0],
      hp: [50, 80],
      maxHp: [100, 100],
    },
  };
  barn.keepHealth(mockFight);
  const kept = barn.bugs(p1);
  assert.equal(kept[0].healthLeft, 50, 'surviving lead saves 50% healthLeft');
  assert.ok(!kept[0].faintedAt);
  assert.ok(kept[1].faintedAt > 0, 'fallen bench squadmate marked fainted');
});

test('an owner with the fight open is waited for (five minutes, then the bug takes over); act:true goes at once; legacy timing stays', () => {
  let tNow = 10000;
  const f = new Fights({ now: () => tNow });
  const a = mkFighter('pheropsophus', 'A', 6);
  const b = mkFighter('lamprima', 'B', 6);

  // Solo turnMode bout
  const solo = f.start({ id: 'solo-turn', kind: 'bout', players: ['p1', null], fighters: [a, b], seed: 'tm-1', watching: ['p1'] });
  solo.S.by = 0;
  const v0 = f.view(solo, 'p1', 0, { turnMode: true });
  assert.equal(v0.turnMode, true);
  assert.ok(v0.msLeft >= FIGHT.pickMs, 'opening the fight arms the five-minute pick clock');
  tNow += FIGHT.animIntroMs + 50;
  assert.equal(f.line(solo, 'p1', ['basic'], { act: true }), true);
  assert.ok(solo.S.rounds.length >= 1, 'turnMode advances round immediately once animIntroMs elapsed');
  const after = solo.S.rounds.length;
  tNow += FIGHT.pickMs - 10_000; f.sweep();
  assert.equal(solo.S.rounds.length, after, 'the next round waits for the owner, nearly five minutes later');
  tNow += 20_000; f.sweep();
  assert.ok(solo.S.rounds.length > after, 'then the bug picks');
  assert.deepEqual([solo.turnMode[0], solo.auto[0]], [false, true], 'and keeps picking until its owner picks again');

  // "Leave it to <bug>", then coming back
  const left = f.start({ id: 'leave-turn', kind: 'bout', players: ['p1', null], fighters: [a, b], seed: 'tm-3', watching: ['p1'] });
  f.view(left, 'p1', 0, { turnMode: true });
  assert.equal(f.leave(left, 'p1'), true);
  assert.ok(left.nextAt <= Math.max(tNow, left.animUntil), 'its bug picks this round straight away');
  const back = f.view(left, 'p1', 0, { turnMode: true });
  assert.deepEqual([back.turnMode, back.auto], [undefined, true], 'opening it again does not take over by itself');
  tNow = left.animUntil + 1;
  f.line(left, 'p1', ['basic'], { act: true });
  assert.deepEqual([left.turnMode[0], left.auto[0]], [true, false], 'picking a move does');

  // PvP: the same clock for both corners
  const pvp = f.start({ id: 'pvp-turn', kind: 'bout', players: ['p1', 'p2'], fighters: [a, b], seed: 'tm-pvp', watching: ['p1', 'p2'] });
  pvp.S.by = 0;
  const vp = f.view(pvp, 'p1', 0, { turnMode: true });
  assert.ok(vp.msLeft >= FIGHT.pickMs, 'PvP waits five minutes too');

  // Legacy timed bout (turnMode not requested) preserves legacy timing
  const legacy = f.start({ id: 'legacy-timed', kind: 'bout', players: ['p1', null], fighters: [a, b], seed: 'tm-2', watching: ['p1'] });
  const vl = f.view(legacy, 'p1', 0);
  assert.equal(vl.turnMode, undefined);
  assert.equal(vl.msLeft, FIGHT.introMs);
});

test('the opening pick clock expires even while the player keeps polling', () => {
  let now = 10000;
  const fights = new Fights({ now: () => now });
  const fighters = [mkFighter('pheropsophus', 'A', 6), mkFighter('lamprima', 'B', 6)];
  const fight = fights.start({ id: 'solo', kind: 'circuit', players: ['p1', null], fighters, seed: 'clock', watching: ['p1'] });
  const view = () => fights.view(fight, 'p1', 0, { turnMode: true });
  const deadline = now + view().msLeft;
  assert.equal(deadline, now + FIGHT.animIntroMs + FIGHT.pickMs);

  while (now < deadline - 1) {
    now = Math.min(deadline - 1, now + 1000);
    fights.sweep();
    assert.equal(view().msLeft, deadline - now);
  }
  assert.equal(fight.S.round, 0);
  now = deadline;
  fights.sweep();
  assert.equal(fight.S.round, 1, 'the first round auto-plays on time despite repeated polls');
  assert.equal(view().auto, true);
});

test('boutFx diagonal layout, swap beat duration invariant, and SUPER EFFECTIVE / GO callout rendering', (t) => {
  const { texts } = mockCanvas(t);
  const wide = layout(800, 420);
  assert.equal(wide.tall, false);
  assert.ok(wide.home[0][0] < wide.home[1][0], 'hero bottom-left, foe top-right horizontally');
  assert.ok(wide.home[0][1] > wide.home[1][1], 'hero foreground lower on screen than foe');
  assert.ok(wide.scale[0] > wide.scale[1], 'foreground hero scales larger than background foe');

  const a = mkFighter('pheropsophus', 'Hero', 10);
  const res = mkFighter('mantispa', 'Sub', 10);
  const b = mkFighter('helicopsyche', 'Foe', 10);
  const replay = {
    id: 'slice2-fx',
    you: a,
    them: b,
    startFighters: [a, b],
    party: [[a, res], [b]],
    maxHp: [100, 100],
    result: 'won',
    rounds: [
      { by: 0, type: 'move', effect: 'strike', moveId: 'basic', tier: 1, eff: 1, hit: true, dmg: 22, hp: [100, 78], line: 'Hero strikes!', turn: 1 },
      { by: 0, type: 'move', effect: 'swap', moveId: 'swap', swapTo: 1, fighter: res, hit: true, dmg: 0, hp: [100, 78], line: 'Sub tags in!', turn: 2 },
    ],
  };
  const plan = planBout(replay);
  assert.equal(plan.beats.length, 2);
  assert.equal(plan.beats[1].kind, 'swap');
  for (const beat of plan.beats) {
    assert.ok(beat.dur - beat.impactAt - beat.stop >= 1300, `beat ${beat.i} keeps >= 1300ms reading gap`);
  }

  const Canvas = globalThis.OffscreenCanvas;
  const ctx = new Canvas(800, 420).getContext();
  const fx = { parts: [], texts: [], fired: new Set(), shed: new Set(), last: 0 };
  drawBout(ctx, { W: 800, H: 420, bout: replay, plan, t: plan.beats[0].at + plan.beats[0].impactAt + 80, reduced: false, fx });
  drawBout(ctx, { W: 800, H: 420, bout: replay, plan, t: plan.beats[1].at + plan.beats[1].impactAt + 80, reduced: false, fx });
  assert.ok(texts.includes('2× CRUSHES!'), 'renders 2× CRUSHES! text callout');
  assert.ok(texts.includes('GO!'), 'renders GO! swap tag-in callout');
});

test('a live ring that falls behind jumps to the start of the newest round, so a busy round still plays every blow', () => {
  const beats = [1, 1, 2, 2, 2].map((round) => ({ r: { round } })); // round 2: two attacks and a poison tick
  assert.equal(roundStart(beats, 4), 2, 'the first blow of the newest round, not the one before the last');
  assert.equal(roundStart(beats, 1), 0);
  assert.equal(roundStart([{ r: {} }, { r: {} }], 1), 1, 'old blows without a round number stand alone');
});
