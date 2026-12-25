import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { progressOf } from '../server/promptness-bonus.js';
import { createApp } from '../server/app.js';

const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bba-promptness-ux-'));
const mstNoon = (y, m, d) => Date.UTC(y, m - 1, d, 19, 0, 0);
const mstAfterMidnight = (y, m, d) => Date.UTC(y, m - 1, d, 7, 5, 0);

function makeTable(code, playerIds, { toActId = null, now = Date.now() } = {}) {
  const seats = playerIds.map((pid) => ({ playerId: pid, name: pid, stack: 100 }));
  const t = {
    code, name: `Table ${code}`, status: 'playing', bots: null, seats,
    ledger: Object.fromEntries(playerIds.map((pid) => [pid, { name: pid, in: 100, out: 0 }])),
    settings: { maxPlayers: 9, buyIn: 100, smallBlind: 1, bigBlind: 2, turnSeconds: 86400 },
    createdAt: 1,
  };
  if (toActId) {
    const seat = playerIds.indexOf(toActId);
    t.hand = { number: 1, street: 'preflop', toAct: seat, deadline: now + 5 * 3600e3, startedAt: now, currentBet: 2, players: seats.map(() => ({ bet: 0, total: 0 })) };
  }
  return t;
}

async function boot(dir, clockRef, pushes) {
  const { app, service, promptnessBonus, alerts, shutdown } = createApp({
    dataDir: dir, now: () => clockRef.t,
    env: { ...process.env, PROMPTNESS_TICK_MS: '0', COLONIA_TICK_MS: '0' },
    pushSend: async (sub, body) => { pushes.push(JSON.parse(body)); },
  });
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  return { app, service, promptnessBonus, alerts, shutdown, server, port: server.address().port };
}

test('progressOf: 5-day milestone track, labels and plain-language today status', () => {
  const p0 = progressOf({ streak: 0, activePokerGames: 4 });
  assert.equal(p0.label, '0 of 5 days to Wheel Spins');
  assert.deepEqual(p0.milestones.map((m) => m.reward), ['$10', '$20', '$40', '$69', 'Wheel Spin']);
  assert.equal(p0.today.text, 'Play in 2 more active poker games to qualify tonight (4/6)');
  assert.equal(p0.milestones[0].next, true);
  const p2 = progressOf({ streak: 2, activePokerGames: 8 });
  assert.equal(p2.label, '2 of 5 days to Wheel Spins');
  assert.equal(p2.pct, 40);
  assert.deepEqual(p2.milestones.map((m) => m.done), [true, true, false, false, false]);
  assert.equal(p2.milestones[2].next, true);
  assert.equal(p2.today.tone, 'track');
  assert.match(p2.today.text, /On track for tonight's midnight \$40 payout \(8\/6 games · No missed poker turns\)/);
  const p4 = progressOf({ streak: 4, activePokerGames: 6 });
  assert.match(p4.today.text, /midnight Wheel spin/);
  const p6 = progressOf({ streak: 6, activePokerGames: 1 });
  assert.equal(p6.label, 'Wheel Spins Unlocked · 6d streak');
  assert.equal(p6.pct, 100);
  assert.equal(p6.today.text, 'Play in 5 more active poker games to qualify tonight (1/6)');
  const pw = progressOf({ streak: 3, activePokerGames: 7, missedToday: true });
  assert.equal(pw.today.text, 'Missed a poker turn today — streak resets at midnight; fresh Day 1 starts tomorrow');
  assert.ok(pw.milestones.every((m) => !m.next));
  assert.equal(progressOf({ streak: 0, activePokerGames: 5 }).today.text, 'Play in 1 more active poker game to qualify tonight (5/6)');
});

test('no pre-wanted-poster warnings or pushes; a missed turn today shows the missed-turn banner only', async () => {
  const dir = tmpDir();
  const clock = { t: mstNoon(2026, 12, 10) };
  const pushes = [];
  const b = await boot(dir, clock, pushes);
  try {
    const alice = b.service.createPlayer('Alice');
    const bob = b.service.createPlayer('Bob');
    b.alerts.pusher.enabled = true;
    b.alerts.pushTo = async (p, payload) => { pushes.push(payload); return { ok: true }; };
    b.service.store.players[alice.id].notify = { subs: [{ id: 'd1', endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'a', auth: 'b' } }] };
    for (let n = 4; n <= 8; n++) {
      for (let i = 1; i <= 8; i++) b.service.store.saveTable(makeTable('W' + i, [alice.id, bob.id], { toActId: i <= n ? alice.id : bob.id, now: clock.t }));
      assert.equal(b.promptnessBonus.status(alice).warning, null, 'holding up ' + n + ' games shows no wanted-poster warning');
      b.promptnessBonus.scanWarnings();
      b.promptnessBonus.tick();
    }
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(pushes.length, 0, 'no wanted-poster warning pushes');

    b.promptnessBonus.recordMissedTurn(alice.id, { now: clock.t, game: 'holdem', tableId: 'W1' });
    const w = b.promptnessBonus.status(alice).warning;
    assert.equal(w.kind, 'missed');
    assert.match(w.headline, /missed a poker turn today/);
    assert.doesNotMatch(w.headline + ' ' + w.detail, /wanted/i);
    b.promptnessBonus.scanWarnings();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(pushes.length, 0);

    const res = await (await fetch('http://127.0.0.1:' + b.port + '/api/promptness', { headers: { Authorization: 'Bearer ' + alice.token } })).json();
    assert.equal(res.progress.of, 5);
    assert.equal(res.missedToday, true);
    assert.equal(res.warning.kind, 'missed');
    assert.match(res.rule, /6\+ active poker games and no missed poker turns/);
  } finally {
    b.server.close(); b.shutdown();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('settlement records a dismissible celebration notice for cash and wheel spins; no money moves from notices', async () => {
  const dir = tmpDir();
  const clock = { t: mstNoon(2026, 12, 10) };
  const pushes = [];
  const b = await boot(dir, clock, pushes);
  try {
    const alice = b.service.createPlayer('Alice');
    const bob = b.service.createPlayer('Bob');
    for (let i = 1; i <= 6; i++) b.service.store.saveTable(makeTable('P' + i, [alice.id, bob.id]));
    assert.equal(b.promptnessBonus.status(alice).notice, null);
    for (let d = 0; d < 4; d++) { clock.t = mstAfterMidnight(2026, 12, 11 + d); b.promptnessBonus.tick(); }
    let st = b.promptnessBonus.status(alice);
    assert.equal(st.streak, 4);
    assert.equal(st.notice.kind, 'cash');
    assert.equal(st.notice.amount, 69);
    assert.match(st.notice.title, /\$69 promptness bonus — Day 4 streak/);
    assert.match(st.notice.body, /4 of 5 days to Wheel Spins/);
    assert.equal(st.progress.label, '4 of 5 days to Wheel Spins');

    const headers = { Authorization: `Bearer ${alice.token}`, 'content-type': 'application/json' };
    const before = b.service.store.players[alice.id].bankroll;
    const dis = await (await fetch(`http://127.0.0.1:${b.port}/api/promptness/notice/dismiss`, { method: 'POST', headers, body: JSON.stringify({ id: st.notice.id }) })).json();
    assert.equal(dis.notice, null);
    assert.equal(b.service.store.players[alice.id].bankroll, before);

    clock.t = mstAfterMidnight(2026, 12, 15); b.promptnessBonus.tick();
    st = b.promptnessBonus.status(alice);
    assert.equal(st.notice.kind, 'wheel');
    assert.match(st.notice.title, /Wheel spin unlocked/);
    assert.match(st.notice.body, /spin is ready/);
    assert.equal(st.progress.label, 'Wheel Spins Unlocked · 5d streak');

    const note = b.promptnessBonus.turnNote(alice.id);
    assert.match(note, /missed poker turn and resets your streak/);
    assert.doesNotMatch(note, /wanted/i);
    assert.match(note, /Wheel spins unlocked \(5d streak\)/);
  } finally {
    b.server.close(); b.shutdown();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
