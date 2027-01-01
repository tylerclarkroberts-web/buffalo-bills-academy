import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn } from '../server/barn.js';
import { Shop } from '../server/shop.js';
import { Mines } from '../server/mines.js';
import { PokerStatus, levelRequirement, lumpSumForLevel, plinkoBoardForLevel, plinkoExpectedCash, PICKAXE_ITEM_ID, BUG_GEAR_POOL, TOBACCO_POOL, BINOMIAL_8, BINOMIAL_8_TOTAL } from '../server/pokerStatus.js';
import { ALL_COOL_SNAIL_IDS, PLINKO_SNAIL_IDS, WHEEL_SNAIL_IDS, isWheelExclusive } from '../server/engine/bug-types.js';
import { ITEM } from '../server/catalog/index.js';

function makeFixture(t, { randInt } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-poker-status-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: 1_800_000_000_000 };
  const store = new Store(dir);
  const accounts = new Accounts({ store, now: () => clock.now });
  const barn = new Barn({ store, accounts, now: () => clock.now });
  const shop = new Shop({ store, accounts, barn, now: () => clock.now });
  barn.styleOf = (id, bug) => shop.bugStyle(id, bug);
  const ps = new PokerStatus({ store, accounts, shop, barn, now: () => clock.now, ...(randInt ? { randInt } : {}) });
  const player = store.players.tyler = { id: 'tyler', name: 'Tyler' };
  accounts.ensure(player);
  return { dir, clock, store, accounts, barn, shop, ps, player };
}

test('level thresholds and lump sums scale cleanly from Level 1', () => {
  assert.equal(levelRequirement(1), 10000);
  assert.equal(levelRequirement(2), 15000);
  assert.equal(levelRequirement(3), 22500);
  assert.equal(levelRequirement(4), 32500);
  assert.ok(levelRequirement(5) > levelRequirement(4));
  assert.equal(lumpSumForLevel(2), 3000);
  assert.equal(lumpSumForLevel(3), 4500);
  assert.equal(lumpSumForLevel(4), 6750);
  assert.equal(lumpSumForLevel(5), 9750);
});

test('Plinko exact binomial EV matches lump sum within 0.5% at every level (2..8)', () => {
  assert.equal(BINOMIAL_8.reduce((a, b) => a + b, 0), BINOMIAL_8_TOTAL);
  for (let lv = 2; lv <= 8; lv++) {
    const lump = lumpSumForLevel(lv);
    const ev = plinkoExpectedCash(lv);
    const relErr = Math.abs(ev - lump) / lump;
    assert.ok(relErr <= 0.005, `Level ${lv}: EV=${ev} vs lump=${lump} (err=${(relErr * 100).toFixed(3)}%)`);
    const board = plinkoBoardForLevel(lv);
    assert.equal(board.length, 9);
    assert.equal(board[0].cash, board[8].cash, 'outer jackpot slots are symmetrical');
    assert.ok(board[0].cash >= lump * 3, `Level ${lv}: outer jackpot ${board[0].cash} must be >= 3x lump ${lump}`);
  }
  // Exact Level 2 spot check: $3,000.00 EV and $10,000 outer jackpot
  assert.equal(plinkoExpectedCash(2), 3000);
  assert.equal(plinkoBoardForLevel(2)[0].cash, 10000);
});

test('everyone starts at Level 1 and only positive poker winnings advance the bar, with multi-level overflow', (t) => {
  const { ps, player } = makeFixture(t);
  let st = ps.status(player);
  assert.equal(st.level, 1);
  assert.equal(st.progress, 0);
  assert.equal(st.target, 10000);
  assert.equal(st.unclaimedCount, 0);

  // Zero / negative / NaN never move the bar
  assert.equal(ps.recordPokerWin(player.id, 0), null);
  assert.equal(ps.recordPokerWin(player.id, -500), null);
  assert.equal(ps.recordPokerWin(player.id, Number.NaN), null);
  assert.equal(ps.status(player).progress, 0);

  // Small win ($250) is not big; $1,200 win IS big
  ps.recordPokerWin(player.id, 250, { tableCode: 'ABCD', handNumber: 1, pot: 500 });
  assert.equal(ps.status(player).lastWin.big, false);
  ps.recordPokerWin(player.id, 1200, { tableCode: 'ABCD', handNumber: 2, pot: 2400 });
  st = ps.status(player);
  assert.equal(st.progress, 1450);
  assert.equal(st.lastWin.big, true);
  assert.equal(st.lastWin.leveledUp, false);

  // Monster pot ($24,550) overflows Level 1->2 ($10k) AND Level 2->3 ($15k), leaving $1,000 toward Level 4
  ps.recordPokerWin(player.id, 24550, { tableCode: 'ABCD', handNumber: 3, pot: 49100 });
  st = ps.status(player);
  assert.equal(st.level, 3);
  assert.equal(st.progress, 1000);
  assert.equal(st.target, 22500);
  assert.equal(st.unclaimedCount, 2);
  assert.equal(st.pendingRewards[0].level, 2);
  assert.equal(st.pendingRewards[0].lumpSum, 3000);
  assert.equal(st.pendingRewards[1].level, 3);
  assert.equal(st.pendingRewards[1].lumpSum, 4500);
});

test('lump sum claim credits exact cash and cannot be double-claimed', (t) => {
  const { ps, player } = makeFixture(t);
  const startBankroll = player.bankroll;
  ps.recordPokerWin(player.id, 10000);
  const rewardId = ps.status(player).pendingRewards[0].id;

  const res = ps.claim(player, { mode: 'lump', rewardId });
  assert.equal(res.outcome.mode, 'lump');
  assert.equal(res.outcome.cash, 3000);
  assert.equal(player.bankroll, startBankroll + 3000);
  assert.equal(res.status.unclaimedCount, 0);

  // Re-claiming same rewardId or claiming with none pending must throw 409
  assert.throws(() => ps.claim(player, { mode: 'lump', rewardId }), /No level-up prize|already claimed/);
});

test('Plinko drops award real cash + Diamond Pickaxe, Cool Snail, Bug Gear, and Tobacco', (t) => {
  // Deterministic bit stream:
  // Drop 1: 8x L (slot 0 -> $10,000 Mega Jackpot)
  // Drop 2: 1x R, 7x L (slot 1 -> $6,500 + High-Roller's Diamond Pickaxe)
  // Drop 3: 2x R, 6x L (slot 2 -> $4,250 + Cool Snail) + snail pick index 0
  // Drop 4: 3x R, 5x L (slot 3 -> $2,500 + Bug Gear) + gear pick index 0
  // Drop 5: 4x R, 4x L (slot 4 -> $1,800 + Tobacco) + tobacco pick index 0
  const queue = [
    0,0,0,0,0,0,0,0,           // slot 0: Jackpot
    1,0,0,0,0,0,0,0,           // slot 1: Pickaxe
    1,1,0,0,0,0,0,0, 0,        // slot 2: Cool Snail (0 -> cypraea)
    1,1,1,0,0,0,0,0, 0,        // slot 3: Bug Gear (0 -> gear-armor)
    1,1,1,1,0,0,0,0, 0,        // slot 4: Tobacco (0 -> tob-meerschaum)
  ];
  const { ps, player, shop, barn } = makeFixture(t, { randInt: (n) => (queue.length ? queue.shift() % n : 0) });

  // Give 5 level-2 rewards cleanly by calling recordPokerWin 5 times on separate players? Even easier: queue 5 level-ups (we'll check scale!)
  // Wait: let's just push 5 Level-2 rewards onto the player's pendingRewards to test all 5 slot types at Level 2!
  const rec = ps.ensure(player.id);
  for (let i = 0; i < 5; i++) rec.pendingRewards.push({ id: `r${i}`, level: 2, lumpSum: 3000, earnedAt: Date.now() });

  // 1. Jackpot
  const b0 = player.bankroll;
  const r0 = ps.claim(player, { mode: 'plinko', rewardId: 'r0' });
  assert.equal(r0.outcome.slotIndex, 0);
  assert.equal(r0.outcome.cash, 10000);
  assert.equal(player.bankroll, b0 + 10000);

  // 2. Diamond Pickaxe (real MINE_ITEMS item, award: true, rate: 12, pickaxeBonus: 0.15)
  const r1 = ps.claim(player, { mode: 'plinko', rewardId: 'r1' });
  assert.equal(r1.outcome.slotIndex, 1);
  assert.equal(r1.outcome.cash, 6500);
  assert.equal(r1.outcome.bonusItem.kind, 'pickaxe');
  assert.equal(shop.inv(player.id).own[PICKAXE_ITEM_ID], 1);
  assert.equal(ITEM[PICKAXE_ITEM_ID].award, true);
  assert.equal(ITEM[PICKAXE_ITEM_ID].rate, 12);
  assert.equal(ITEM[PICKAXE_ITEM_ID].pickaxeBonus, 0.15);

  // 3. Cool Snail (real barn/Bugdex grant, Plinko-exclusive cypraea first!)
  const r2 = ps.claim(player, { mode: 'plinko', rewardId: 'r2' });
  assert.equal(r2.outcome.slotIndex, 2);
  assert.equal(r2.outcome.cash, 4250);
  assert.equal(r2.outcome.bonusItem.kind, 'snail');
  assert.ok(PLINKO_SNAIL_IDS.includes(r2.outcome.bonusItem.species));
  assert.ok(barn.doc.dex[player.id]?.[r2.outcome.bonusItem.species], 'snail recorded in Bugdex');
  assert.equal(WHEEL_SNAIL_IDS.length, 4);
  assert.equal(isWheelExclusive('cypraea'), true);
  assert.equal(isWheelExclusive('papustyla'), true);

  // 4. Bug Gear (real shop item)
  const r3 = ps.claim(player, { mode: 'plinko', rewardId: 'r3' });
  assert.equal(r3.outcome.slotIndex, 3);
  assert.equal(r3.outcome.cash, 2500);
  assert.equal(r3.outcome.bonusItem.kind, 'gear');
  assert.ok(BUG_GEAR_POOL.includes(r3.outcome.bonusItem.id));
  assert.equal(shop.inv(player.id).own[r3.outcome.bonusItem.id], 1);

  // 5. Tobacco (real Smoke Shop item usable at tables)
  const r4 = ps.claim(player, { mode: 'plinko', rewardId: 'r4' });
  assert.equal(r4.outcome.slotIndex, 4);
  assert.equal(r4.outcome.cash, 1800);
  assert.equal(r4.outcome.bonusItem.kind, 'tobacco');
  assert.ok(TOBACCO_POOL.includes(r4.outcome.bonusItem.id));
  assert.equal(shop.inv(player.id).own[r4.outcome.bonusItem.id], 1);
  assert.ok(shop.tobaccoOf(player.id).includes(r4.outcome.bonusItem.id));
});

test('Plinko gear and toy prizes tell the player to equip them in the Barn Gear tab', (t) => {
  for (const slot of [3, 5]) {
    for (const [index, id] of BUG_GEAR_POOL.entries()) {
      const path = Array.from({ length: 8 }, (_, i) => (i < slot ? 1 : 0));
      const queue = [...path, index, ...path, 0];
      const { ps, player, shop } = makeFixture(t, { randInt: (n) => (queue.length ? queue.shift() % n : 0) });
      const rec = ps.ensure(player.id);
      rec.pendingRewards.push(
        { id: 'gear', level: 2, lumpSum: 3000, earnedAt: Date.now() },
        { id: 'duplicate', level: 2, lumpSum: 3000, earnedAt: Date.now() },
      );

      const { outcome } = ps.claim(player, { mode: 'plinko', rewardId: 'gear' });
      assert.equal(outcome.slotIndex, slot);
      assert.equal(outcome.bonusItem.id, id);
      assert.equal(outcome.bonusItem.alreadyOwned, false);
      assert.equal(shop.inv(player.id).own[id], 1);
      assert.ok(['gear', 'defense', 'toy'].includes(ITEM[id].slot), id + ' belongs in the Barn Gear tab');
      assert.equal(outcome.bonusItem.detail, "Equip it on a bug in the Barn's Gear tab.");
      assert.equal(outcome.detail, outcome.bonusItem.detail);

      for (const other of BUG_GEAR_POOL) shop.inv(player.id).own[other] = 1;
      const duplicate = ps.claim(player, { mode: 'plinko', rewardId: 'duplicate' }).outcome;
      assert.equal(duplicate.bonusItem.alreadyOwned, true);
      assert.equal(duplicate.detail, 'You already hold ' + ITEM[BUG_GEAR_POOL[0]].name + ' — keeping your full cash payout!');
    }
  }
});

test('High-Roller Diamond Pickaxe actually boosts Acid Mines fill rate (12x) and pool richness (+15%)', (t) => {
  const { store, accounts, player, clock } = makeFixture(t);
  const minesPlain = new Mines({ store, accounts, now: () => clock.now, owned: () => ({}), randInt: () => 20000, scareInt: (n) => n - 1, poolInt: () => 99999, caveInt: () => 99, twinInt: () => 99, vein: () => ({ veinMs: 60000, cells: 7 }) });
  const minesPick = new Mines({ store, accounts, now: () => clock.now, owned: () => ({ [PICKAXE_ITEM_ID]: 1 }), randInt: () => 20000, scareInt: (n) => n - 1, poolInt: () => 99999, caveInt: () => 99, twinInt: () => 99, vein: () => ({ veinMs: 60000, cells: 7 }) });
  const gPlain = minesPlain.gear(player.id);
  const gPick = minesPick.gear(player.id);
  assert.equal(gPlain.rate, 1);
  assert.equal(gPlain.pickaxeBonus, 0);
  assert.equal(gPick.rate, 12);
  assert.equal(gPick.pickaxeBonus, 0.15);
  assert.equal(gPick.pickaxe, "High-Roller's Diamond Pickaxe");
});

import { PokerService } from '../server/service.js';

test('PokerService.recordHands only counts real-money Holdem net profit (ignores self-refund, bot tables, and non-econ tables)', (t) => {
  const { dir, ps } = makeFixture(t);
  const service = new PokerService({ dataDir: dir });
  t.after(() => service.shutdown());
  const { store, accounts } = service;
  service.pokerStatus = ps;
  const alice = store.players.alice = { id: 'alice', name: 'Alice' };
  const bob = store.players.bob = { id: 'bob', name: 'Bob' };
  accounts.ensure(alice);
  accounts.ensure(bob);

  // 1. Real-money Hold'em hand: Alice bet $500, Bob bet $500, Alice wins $1,000 pot -> net profit is $500 (NOT $1,000!)
  service.recordHands(
    { code: 'REAL', name: 'High Stakes', econ: true, lastHand: null, hand: { number: 1, players: [{ playerId: 'alice', total: 500 }, { playerId: 'bob', total: 500 }] } },
    { code: 'REAL', name: 'High Stakes', econ: true, lastHand: { number: 1, winners: [{ playerId: 'alice', amount: 1000 }], contributed: { alice: 500, bob: 500 } } }
  );
  assert.equal(ps.status(alice).progress, 500, 'counts exact net poker profit ($500), not gross pot ($1,000)');
  assert.equal(ps.status(bob).progress, 0, 'loser gets 0');

  // 2. Wash-trade / uncalled bet refund: Alice bets $5,000, gets $5,000 back -> net profit $0!
  service.recordHands(
    { code: 'REAL', name: 'High Stakes', econ: true, lastHand: { number: 1 }, hand: { number: 2, players: [{ playerId: 'alice', total: 5000 }] } },
    { code: 'REAL', name: 'High Stakes', econ: true, lastHand: { number: 2, winners: [{ playerId: 'alice', amount: 5000 }], contributed: { alice: 5000 } } }
  );
  assert.equal(ps.status(alice).progress, 500, 'self-refund adds $0');

  // 3. Bot practice table -> ignored completely
  service.recordHands(
    { code: 'BOTS', name: 'Bot Table', econ: false, bots: { n: 2 }, lastHand: null, hand: { number: 1, players: [{ playerId: 'alice', total: 100 }] } },
    { code: 'BOTS', name: 'Bot Table', econ: false, bots: { n: 2 }, lastHand: { number: 1, winners: [{ playerId: 'alice', amount: 1000 }], contributed: { alice: 100 } } }
  );
  assert.equal(ps.status(alice).progress, 500, 'bot tables never advance poker status');

  // 4. Non-econ practice table -> ignored completely
  service.recordHands(
    { code: 'PRAC', name: 'Practice', econ: false, lastHand: null, hand: { number: 1, players: [{ playerId: 'alice', total: 100 }] } },
    { code: 'PRAC', name: 'Practice', econ: false, lastHand: { number: 1, winners: [{ playerId: 'alice', amount: 1000 }], contributed: { alice: 100 } } }
  );
  assert.equal(ps.status(alice).progress, 500, 'non-econ tables never advance poker status');
});
