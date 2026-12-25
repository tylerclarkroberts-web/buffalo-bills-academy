// One-time Dec 24 Promptness restore: Tyler streak 6 + wheel spin, Geoffrey streak 2 + $20, KornHog streak 1 + $10.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { PromptnessBonus, PROMPTNESS_DOC } from '../server/promptness-bonus.js';
import { migrateDec24PromptnessRestore, DEC24_RESTORE_ID } from '../server/promptnessDec24Restore.js';
import { createApp } from '../server/app.js';

const TYLER = 'e46409fa-9698-4546-a5e9-987eb90defcf';
const GEOFFREY = '3fa8f8da-4043-49ad-a554-12c773a9862d';
const KORNHOG = '1ad2daf1-ce7b-4e9d-a374-45f595f4dd6b';
const KEETCH = '1c5f5482-c94a-4743-a1fd-49ecbe424e3b';
const BRIAN = '48ce5944-d75d-4af9-8206-0a30104aa37c';
const PARTY = { game: 'party', tableId: 'KC2L7', at: 1798176548972 };
const NOW = Date.UTC(2026, 11, 25, 7, 30, 0);

function liveLikeDoc(lastSettledDay = '2026-12-24') {
  return {
    currentDay: '2026-12-25', lastSettledDay,
    dailyWanted: {},
    players: {
      [TYLER]: { streak: 0, lastQualifiedDay: '2026-12-23', lastPaidDay: '2026-12-23', lastPaidAmount: 69, totalEarned: 208, bestStreak: 5, spinsEarned: 1, spinsUsed: 1, history: [] },
      [GEOFFREY]: { streak: 0, lastQualifiedDay: '2026-12-23', lastPaidDay: '2026-12-23', lastPaidAmount: 10, totalEarned: 40, bestStreak: 2, spinsEarned: 0, spinsUsed: 0, history: [] },
      [KORNHOG]: { streak: 0, lastQualifiedDay: '2026-12-22', lastPaidDay: '2026-12-22', lastPaidAmount: 40, totalEarned: 70, bestStreak: 3, spinsEarned: 0, spinsUsed: 0, history: [] },
      [KEETCH]: { streak: 0, lastQualifiedDay: '2026-12-23', lastPaidDay: '2026-12-23', lastPaidAmount: 69, totalEarned: 100, bestStreak: 5, spinsEarned: 1, spinsUsed: 0, history: [] },
      [BRIAN]: { streak: 3, lastQualifiedDay: '2026-12-24', lastPaidDay: '2026-12-24', lastPaidAmount: 40, totalEarned: 70, bestStreak: 3, spinsEarned: 0, spinsUsed: 0, history: [] },
    },
    payouts: { ['2026-12-24:' + BRIAN]: { day: '2026-12-24', playerId: BRIAN, streak: 3, amount: 40, paid: true, at: 1798182017747 } },
    spins: { ['2026-12-23:' + TYLER]: { id: '2026-12-23:' + TYLER, day: '2026-12-23', playerId: TYLER, streak: 5, grantedAt: 1, spunAt: 2, prize: null } },
    notices: { [GEOFFREY]: { id: '2026-12-23:cash', day: '2026-12-23', kind: 'cash', streak: 1, amount: 10, dismissed: false } },
    warnSent: {},
    dailyMissed: {
      '2026-12-24': {
        [TYLER]: [PARTY], [GEOFFREY]: [PARTY], [KORNHOG]: [PARTY],
        [KEETCH]: [{ game: 'scum', tableId: 'S1', at: 1 }, { game: 'holdem', tableId: 'T1', at: 2 }],
      },
    },
  };
}

function seed(dir, doc = liveLikeDoc()) {
  const store = new Store(dir);
  for (const [id, name, bankroll] of [[TYLER, 'Tyler', 6963.3], [GEOFFREY, 'Geoffrey', 17749.53], [KORNHOG, 'KornHog', 1109.63], [KEETCH, 'KeetchBeast', 15838.31], [BRIAN, 'Brian', 11121.72]]) {
    store.players[id] = { id, name, createdAt: 1, bankroll, txns: [] };
  }
  store.savePlayers();
  store.saveDoc(PROMPTNESS_DOC, doc);
  return store;
}

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-dec24-restore-'));
  const store = seed(dir);
  const accounts = new Accounts({ store, now: () => NOW });
  const promptness = new PromptnessBonus({ store, accounts, now: () => NOW, tickMs: 0 });
  return { dir, store, accounts, promptness };
}

const dec24Txns = (p) => (p.txns || []).filter((x) => x.type === 'promptness-bonus' && String(x.note).includes('[promptness:2026-12-24]'));

test('restores Tyler, Geoffrey and KornHog exactly as a poker-only Dec 24 settlement would have', () => {
  const { dir, store, accounts, promptness } = setup();
  try {
    const before = JSON.parse(JSON.stringify(store.players));
    const r = migrateDec24PromptnessRestore({ store, accounts, promptness, now: () => NOW });
    assert.equal(r.restored.length, 3);
    const d = promptness.doc;

    const t = d.players[TYLER];
    assert.equal(t.streak, 6);
    assert.equal(t.bestStreak, 6);
    assert.equal(t.lastQualifiedDay, '2026-12-24');
    assert.equal(t.lastPaidDay, '2026-12-23');
    assert.equal(t.spinsEarned, 2);
    assert.equal(store.players[TYLER].bankroll, before[TYLER].bankroll, 'wheel spin is not cash');
    const spin = d.spins['2026-12-24:' + TYLER];
    assert.deepEqual(spin, { id: '2026-12-24:' + TYLER, day: '2026-12-24', playerId: TYLER, streak: 6, grantedAt: NOW, spunAt: null, prize: null });
    assert.equal(promptness.unclaimedSpinsFor(TYLER).length, 1);
    assert.equal(d.notices[TYLER].id, '2026-12-24:wheel');
    assert.equal(d.notices[TYLER].title, '🎡 Promptness Wheel spin unlocked! (Day 6 streak)');
    assert.equal(d.notices[TYLER].dismissed, false);
    const ts = promptness.status(store.players[TYLER], NOW);
    assert.equal(ts.streak, 6);
    assert.equal(ts.unclaimedSpins, 1);

    const g = d.players[GEOFFREY];
    assert.equal(g.streak, 2); assert.equal(g.bestStreak, 2); assert.equal(g.lastQualifiedDay, '2026-12-24');
    assert.equal(g.lastPaidDay, '2026-12-24'); assert.equal(g.lastPaidAmount, 20); assert.equal(g.totalEarned, 60);
    assert.equal(store.players[GEOFFREY].bankroll, Math.round((before[GEOFFREY].bankroll + 20) * 100) / 100);
    assert.deepEqual(d.payouts['2026-12-24:' + GEOFFREY], { day: '2026-12-24', playerId: GEOFFREY, streak: 2, amount: 20, paid: true, at: NOW });
    const gt = dec24Txns(store.players[GEOFFREY]);
    assert.equal(gt.length, 1);
    assert.equal(gt[0].amount, 20);
    assert.equal(gt[0].note, 'Promptness bonus: day 2 streak [promptness:2026-12-24]');
    assert.equal(d.notices[GEOFFREY].title, '💰 $20 promptness bonus — Day 2 streak');
    assert.equal(d.notices[GEOFFREY].body, '2 of 5 days to Wheel Spins. 6+ active poker games and no missed poker turns keeps your streak alive.');

    const k = d.players[KORNHOG];
    assert.equal(k.streak, 1); assert.equal(k.bestStreak, 3); assert.equal(k.lastQualifiedDay, '2026-12-24');
    assert.equal(k.lastPaidDay, '2026-12-24'); assert.equal(k.lastPaidAmount, 10); assert.equal(k.totalEarned, 80);
    assert.equal(store.players[KORNHOG].bankroll, Math.round((before[KORNHOG].bankroll + 10) * 100) / 100);
    assert.equal(dec24Txns(store.players[KORNHOG])[0].note, 'Promptness bonus: day 1 streak [promptness:2026-12-24]');
    assert.equal(d.notices[KORNHOG].id, '2026-12-24:cash');

    for (const id of [KEETCH, BRIAN]) {
      assert.deepEqual(d.players[id], liveLikeDoc().players[id], id + ' promptness record untouched');
      assert.equal(store.players[id].bankroll, before[id].bankroll);
      assert.equal(d.notices[id], undefined);
    }
    assert.equal(d.spins['2026-12-24:' + KEETCH], undefined);
    const mig = store.loadDoc('migrations', { done: {} });
    assert.ok(mig.done[DEC24_RESTORE_ID]);

    // Saved to disk too.
    const onDisk = JSON.parse(fs.readFileSync(path.join(dir, PROMPTNESS_DOC + '.json'), 'utf8'));
    assert.equal(onDisk.players[TYLER].streak, 6);
    promptness.shutdown();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('second run and reboot are no-ops; interrupted runs never double-pay or double-spin', () => {
  const { dir, store, accounts, promptness } = setup();
  try {
    migrateDec24PromptnessRestore({ store, accounts, promptness, now: () => NOW });
    const snap = () => JSON.stringify({ p: store.players, d: promptness.doc, m: store.loadDoc('migrations', {}) });
    const once = snap();
    assert.equal(migrateDec24PromptnessRestore({ store, accounts, promptness, now: () => NOW + 5 }).skipped, 'done');
    assert.equal(snap(), once);

    // migrations.json lost/reset: per-player guards still prevent a second reward.
    store.saveDoc('migrations', { done: {} });
    const again = migrateDec24PromptnessRestore({ store, accounts, promptness, now: () => NOW + 9 });
    assert.ok(again.results.every((x) => x.skipped), JSON.stringify(again.results));
    assert.equal(store.players[GEOFFREY].bankroll, 17769.53);
    assert.equal(store.players[KORNHOG].bankroll, 1119.63);
    assert.equal(promptness.doc.players[TYLER].spinsEarned, 2);
    promptness.shutdown();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('finishes an interrupted cash credit without paying twice, and waits until Dec 24 has settled', () => {
  const { dir, store, accounts, promptness } = setup();
  try {
    // Simulate a crash after Geoffrey's pending payout row was written and the $20 credited, before paid: true.
    promptness.doc.payouts['2026-12-24:' + GEOFFREY] = { day: '2026-12-24', playerId: GEOFFREY, streak: 2, amount: 20, paid: false, at: NOW };
    accounts.change(store.players[GEOFFREY], 20, 'promptness-bonus', 'Promptness bonus: day 2 streak [promptness:2026-12-24]');
    promptness.save();
    promptness.shutdown();
    const pb2 = new PromptnessBonus({ store, accounts, now: () => NOW, tickMs: 0 }); // reconcile finishes the pending row
    migrateDec24PromptnessRestore({ store, accounts, promptness: pb2, now: () => NOW });
    assert.equal(store.players[GEOFFREY].bankroll, 17769.53, 'no double credit');
    assert.equal(dec24Txns(store.players[GEOFFREY]).length, 1);
    assert.equal(pb2.doc.players[GEOFFREY].streak, 2);
    assert.equal(pb2.doc.players[GEOFFREY].totalEarned, 60);
    assert.equal(pb2.doc.payouts['2026-12-24:' + GEOFFREY].paid, true);
    pb2.shutdown();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }

  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-dec24-early-'));
  try {
    const store = seed(dir2, liveLikeDoc('2026-12-23'));
    const accounts = new Accounts({ store, now: () => NOW });
    const pb = new PromptnessBonus({ store, accounts, now: () => NOW, tickMs: 0 });
    assert.equal(migrateDec24PromptnessRestore({ store, accounts, promptness: pb, now: () => NOW }).skipped, 'dec 24 not settled yet');
    assert.equal(store.players[GEOFFREY].bankroll, 17749.53);
    assert.equal(store.loadDoc('migrations', { done: {} }).done[DEC24_RESTORE_ID], undefined);
    pb.shutdown();
  } finally { fs.rmSync(dir2, { recursive: true, force: true }); }
});

test('server boot runs the restore once and a restart changes nothing', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-dec24-boot-'));
  seed(dir);
  const boot = () => createApp({ dataDir: dir, now: () => NOW, devLogin: true, env: { PROMPTNESS_TICK_MS: '0', BJ_TICK_MS: '0', SCUM_TICK_MS: '0', PARTY_TICK_MS: '0', BICHOS_TICK_MS: '0', COLONIA_TICK_MS: '0' } });
  const files = () => ['players.json', 'promptness-bonus.json', 'migrations.json'].map((f) => fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8') : '');
  try {
    let b = boot();
    const d = b.promptnessBonus.doc;
    assert.equal(d.players[TYLER].streak, 6);
    assert.equal(b.promptnessBonus.unclaimedSpinsFor(TYLER).length, 1);
    assert.equal(d.players[GEOFFREY].streak, 2);
    assert.equal(d.players[KORNHOG].streak, 1);
    assert.equal(b.service.store.players[GEOFFREY].bankroll, 17769.53);
    assert.equal(b.service.store.players[KORNHOG].bankroll, 1119.63);
    b.shutdown();
    const after1 = files();
    b = boot();
    b.shutdown();
    assert.deepEqual(files(), after1, 'restart is identical');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
