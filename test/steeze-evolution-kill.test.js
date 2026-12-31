import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, KILL_PROMPT_TTL_MS, idOf } from '../server/barn.js';
import { xpFor, levelFor, givenName } from '../server/engine/creatures.js';
import { movesFor, effectiveStats, archetypeOf } from '../server/engine/bug-combat.js';
import { startBout, stepBout } from '../server/engine/bout.js';
import { STEEZE_ID, STEEZE_EVO_LEVEL, STEEZE_EVO_NAME } from '../server/engine/steeze.js';
import { factCard } from '../server/engine/bug-facts.js';

function makeEnv() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-steeze-evo-'));
  let now = Date.UTC(2026, 11, 30, 18, 0, 0);
  const clock = () => now;
  const store = new Store(dir);
  const accounts = new Accounts(store);
  const pA = accounts.ensure({ id: 'p-geoff', name: 'Geoff', bankroll: 500 });
  const pB = accounts.ensure({ id: 'p-victim', name: 'Victim', bankroll: 500 });
  const pC = accounts.ensure({ id: 'p-other', name: 'Bystander', bankroll: 500 });
  store.players[pA.id] = pA;
  store.players[pB.id] = pB;
  store.players[pC.id] = pC;
  store.savePlayers();
  const barn = new Barn({ store, accounts, now: clock, eggInt: () => 0, evoInt: () => 1 });
  return {
    dir, store, accounts, barn, pA, pB, pC,
    now: () => now,
    advance: (ms) => { now += ms; },
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

test('STEEZE stays unchanged at level 10 and automatically evolves into CLUBHOUSE STEEZE at level 11 with $0 cost', (t) => {
  const env = makeEnv();
  t.after(env.cleanup);
  const { barn, pA, store } = env;

  const steeze = barn.adopt(pA.id, { wildId: 'w-st', battleId: 'b-st', species: STEEZE_ID, level: 10 });
  assert.equal(levelFor(steeze.xp, steeze.cap), 10);
  assert.equal(steeze.evo || 0, 0);
  assert.equal(givenName(STEEZE_ID, steeze.name, 0), 'STEEZE');
  assert.ok(movesFor(STEEZE_ID, 10, 0, 0).every((m) => m.effect === 'flourish' && m.power === 0));

  // Grant enough XP to cross level 11 (xpFor(11) = 4000)
  const needed = xpFor(STEEZE_EVO_LEVEL) - steeze.xp;
  const cashBefore = store.players[pA.id].bankroll;
  barn.grantXp(pA.id, steeze.bornAt, needed, 'lvl11-push');

  const updated = barn.penOf(pA.id, idOf(steeze));
  assert.equal(levelFor(updated.xp, updated.cap), 11);
  assert.equal(updated.evo, 1);
  assert.equal(updated.name, STEEZE_EVO_NAME);
  assert.equal(givenName(STEEZE_ID, updated.name, updated.evo), STEEZE_EVO_NAME);
  assert.equal(store.players[pA.id].bankroll, cashBefore, 'no money moves on STEEZE evolution');
  assert.ok(barn.view(pA.id).dex.includes('steeze:1'), 'Bugdex records steeze:1');

  const news = barn.evoNewsOf(pA.id);
  assert.ok(news, 'evoNews fires for evolved STEEZE');
  assert.equal(news.form, 'steeze:1');
  assert.equal(news.stage, 1);

  const card = factCard(STEEZE_ID, { evo: 1 });
  assert.ok(card.lore.some((l) => /CLUBHOUSE STEEZE/.test(l.text) && /golf polo/i.test(l.text) && /calves/i.test(l.text)));
});

test('Evolved CLUBHOUSE STEEZE dominates PvP against top bugs at equal level while Lv 10 STEEZE stays harmless', () => {
  assert.deepEqual(effectiveStats(STEEZE_ID, 0), { hp: 4, atk: 3, def: 3, spd: 3 });
  assert.deepEqual(effectiveStats(STEEZE_ID, 1), { hp: 8, atk: 8, def: 7, spd: 8 });
  assert.equal(archetypeOf(STEEZE_ID, 1), 'Clubhouse Apex');

  const topFoes = ['acidpulex', 'dynastes', 'goliathscorpio', 'dryococelus', 'meganeura', 'jaekelopterus', 'heteropteryx'];
  let wins = 0, total = 0;
  for (const foeSp of topFoes) {
    for (let i = 0; i < 30; i++) {
      const S = startBout(
        { species: STEEZE_ID, name: STEEZE_EVO_NAME, level: 11, evo: 1 },
        { species: foeSp, name: foeSp, level: 11, evo: 0 },
        `pvp-sim:${foeSp}:${i}`,
      );
      let g = 0;
      while (!S.over && g++ < 80) stepBout(S);
      if (S.winner === 0) wins++;
      total++;
    }
  }
  assert.ok(wins / total >= 0.95, `expected >=95% win rate, got ${wins}/${total}`);

  // Pre-evo STEEZE still cannot deal damage
  const preS = startBout(
    { species: STEEZE_ID, name: 'STEEZE', level: 10, evo: 0 },
    { species: 'manticora', name: 'Manticora', level: 10, evo: 0 },
    'pre-evo-check',
  );
  let g = 0;
  while (!preS.over && g++ < 80) stepBout(preS);
  assert.equal(preS.winner, 1, 'Lv 10 STEEZE still loses to a normal fighter');
});

test('PvP Kill prompt: Kill marks victim bug dead, notifies victim, is idempotent, and moves $0', (t) => {
  const env = makeEnv();
  t.after(env.cleanup);
  const { barn, pA, pB, pC, store } = env;

  const steeze = barn.adopt(pA.id, { wildId: 'w1', battleId: 'b1', species: STEEZE_ID, level: 10 });
  barn.grantXp(pA.id, steeze.bornAt, xpFor(11) - steeze.xp, 'evo11');
  const victimBug = barn.adopt(pB.id, { wildId: 'w2', battleId: 'b2', species: 'manticora', level: 11 });

  // Run a real PvP Barn bout where Geoff's CLUBHOUSE STEEZE beats Victim's Manticora
  barn.openBout(pA.id, { bug: idOf(steeze), stake: 0 });
  const openId = store.players[pA.id].barnBouts.open.id;
  barn.joinBout(pB.id, openId, { bug: idOf(victimBug) });

  // Advance fight to completion
  const fight = barn.fights.get(openId);
  assert.ok(fight, 'bout started');
  for (let i = 0; i < 80 && !fight.over; i++) barn.fights.advance(fight);
  assert.equal(fight.over.winner, 0, 'CLUBHOUSE STEEZE wins the bout');

  // Prompt exists for killer ONLY
  const kp = barn.killPromptFor(openId, pA.id);
  assert.ok(kp && kp.status === 'pending', 'kill prompt is pending for STEEZE owner');
  assert.equal(barn.killPromptFor(openId, pB.id), null, 'victim cannot see or trigger kill prompt');
  assert.throws(() => barn.decideKill(pC.id, { fightId: openId, decision: 'kill' }), /Only the STEEZE owner/);

  const cashA = store.players[pA.id].bankroll;
  const cashB = store.players[pB.id].bankroll;

  // Execute Kill
  const res1 = barn.decideKill(pA.id, { fightId: openId, decision: 'kill' });
  assert.equal(res1.decision, 'killed');
  assert.equal(res1.killed, true);

  // Victim bug is now dead with killedBy metadata
  const deadPen = barn.penOf(pB.id, idOf(victimBug));
  assert.equal(deadPen.stage, 'dead');
  assert.ok(deadPen.diedAt > 0);
  assert.equal(deadPen.killedBy.playerId, pA.id);
  assert.equal(deadPen.killedBy.bugName, STEEZE_EVO_NAME);

  // Victim receives in-game notification
  const notice = barn.killNoticeOf(pB.id);
  assert.ok(notice && notice.id === openId && notice.seen === false);
  barn.ackKillNotice(pB.id, notice.id);
  assert.equal(barn.killNoticeOf(pB.id), null);

  // Idempotence: second Kill or Spare does nothing and never duplicates notices
  const res2 = barn.decideKill(pA.id, { fightId: openId, decision: 'kill' });
  assert.equal(res2.alreadyDecided, true);
  assert.equal(res2.decision, 'killed');
  assert.equal((barn.doc.killNotices[pB.id] || []).length, 1, 'no duplicate kill notice');

  // Zero money moved
  assert.equal(store.players[pA.id].bankroll, cashA);
  assert.equal(store.players[pB.id].bankroll, cashB);
});

test('PvP Kill prompt: Spare leaves victim bug alive and blocks subsequent Kill', (t) => {
  const env = makeEnv();
  t.after(env.cleanup);
  const { barn, pA, pB } = env;

  const steeze = barn.adopt(pA.id, { wildId: 'w1', battleId: 'b1', species: STEEZE_ID, level: 10 });
  barn.grantXp(pA.id, steeze.bornAt, xpFor(11) - steeze.xp, 'evo11');
  const victimBug = barn.adopt(pB.id, { wildId: 'w2', battleId: 'b2', species: 'lamprima', level: 11 });

  const prompt = barn.offerKillPrompt({
    fightId: 'fight-spare-1',
    kind: 'barn',
    killerId: pA.id,
    victimId: pB.id,
    killerFighter: barn.fighter(pA.id, barn.penOf(pA.id, idOf(steeze))),
    victimBornAt: victimBug.bornAt,
  });
  assert.ok(prompt);

  const res = barn.decideKill(pA.id, { fightId: 'fight-spare-1', decision: 'spare' });
  assert.equal(res.decision, 'spared');
  assert.equal(barn.penOf(pB.id, idOf(victimBug)).stage, 'creature');
  assert.equal(barn.killNoticeOf(pB.id), null);

  // Trying to Kill after Spare is rejected idempotently
  const retry = barn.decideKill(pA.id, { fightId: 'fight-spare-1', decision: 'kill' });
  assert.equal(retry.alreadyDecided, true);
  assert.equal(retry.decision, 'spared');
  assert.equal(barn.penOf(pB.id, idOf(victimBug)).stage, 'creature');
});

test('PvP Kill prompt: expires automatically as Spare after TTL and never applies to NPCs, self, or Lv 10 STEEZE', (t) => {
  const env = makeEnv();
  t.after(env.cleanup);
  const { barn, pA, pB, advance } = env;

  const steeze = barn.adopt(pA.id, { wildId: 'w1', battleId: 'b1', species: STEEZE_ID, level: 10 });
  const victimBug = barn.adopt(pB.id, { wildId: 'w2', battleId: 'b2', species: 'lamprima', level: 10 });

  // Lv 10 STEEZE cannot trigger kill prompt
  assert.equal(barn.offerKillPrompt({
    fightId: 'fight-lv10',
    kind: 'barn',
    killerId: pA.id,
    victimId: pB.id,
    killerFighter: barn.fighter(pA.id, barn.penOf(pA.id, idOf(steeze))),
    victimBornAt: victimBug.bornAt,
  }), null);

  // Evolve STEEZE to Lv 11
  barn.grantXp(pA.id, steeze.bornAt, xpFor(11) - steeze.xp, 'evo11');
  const fighter11 = barn.fighter(pA.id, barn.penOf(pA.id, idOf(steeze)));

  // NPC (null victimId) and self-fight (victimId === killerId) never trigger kill prompt
  assert.equal(barn.offerKillPrompt({ fightId: 'npc-1', kind: 'circuit', killerId: pA.id, victimId: null, killerFighter: fighter11, victimBornAt: victimBug.bornAt }), null);
  assert.equal(barn.offerKillPrompt({ fightId: 'self-1', kind: 'barn', killerId: pA.id, victimId: pA.id, killerFighter: fighter11, victimBornAt: steeze.bornAt }), null);

  // Valid PvP prompt expires after KILL_PROMPT_TTL_MS as Spare
  const prompt = barn.offerKillPrompt({ fightId: 'fight-exp', kind: 'mine', killerId: pA.id, victimId: pB.id, killerFighter: fighter11, victimBornAt: victimBug.bornAt });
  assert.ok(prompt);
  advance(KILL_PROMPT_TTL_MS + 1000);

  const late = barn.decideKill(pA.id, { fightId: 'fight-exp', decision: 'kill' });
  assert.equal(late.decision, 'expired');
  assert.equal(barn.penOf(pB.id, idOf(victimBug)).stage, 'creature', 'expired prompt acts as Spare');
});
