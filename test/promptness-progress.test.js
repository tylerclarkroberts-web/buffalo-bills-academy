import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { progressOf, WARN_AT } from '../server/promptness-bonus.js';
import { SHAME_MIN } from '../server/wanted.js';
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
  assert.equal(WARN_AT, SHAME_MIN - 2);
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
  assert.match(p2.today.text, /On track for tonight's midnight \$40 payout \(8\/6 games · Clean sheet\)/);
  const p4 = progressOf({ streak: 4, activePokerGames: 6 });
  assert.match(p4.today.text, /midnight Wheel spin/);
  const p6 = progressOf({ streak: 6, activePokerGames: 1 });
  assert.equal(p6.label, 'Wheel Spins Unlocked · 6d streak');
  assert.equal(p6.pct, 100);
  assert.equal(p6.today.text, 'Play in 5 more active poker games to qualify tonight (1/6)');
  const pw = progressOf({ streak: 3, activePokerGames: 7, wantedToday: true });
  assert.equal(pw.today.text, 'Wanted poster today — streak resets at midnight; fresh Day 1 starts tomorrow');
  assert.ok(pw.milestones.every((m) => !m.next));
  assert.equal(progressOf({ streak: 0, activePokerGames: 5 }).today.text, 'Play in 1 more active poker game to qualify tonight (5/6)');
});

test('pre-wanted warning window (5-6 waiting games) and one push per warning episode', async () => {
  const dir = tmpDir();
  const clock = { t: mstNoon(2026, 12, 10) };
  const pushes = [];
  const b = await boot(dir, clock, pushes);
  try {
    const alice = b.service.createPlayer('Alice');
    const bob = b.service.createPlayer('Bob');
    // make push "wanted" without real VAPID keys
    b.alerts.pusher.enabled = true;
    b.alerts.pushTo = async (p, payload) => { pushes.push(payload); return { ok: true }; };
    b.service.store.players[alice.id].notify = { subs: [{ id: 'd1', endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'a', auth: 'b' } }] };
    const setWaiting = (n) => {
      for (let i = 1; i <= 8; i++) b.service.store.saveTable(makeTable('W' + i, [alice.id, bob.id], { toActId: i <= n ? alice.id : bob.id, now: clock.t }));
    };
    setWaiting(4);
    assert.equal(b.promptnessBonus.status(alice).warning, null);
    b.promptnessBonus.scanWarnings();
    assert.equal(pushes.length, 0);

    setWaiting(5);
    const w = b.promptnessBonus.status(alice).warning;
    assert.ok(w, 'warning at 5 waiting games');
    assert.equal(w.count, 5);
    assert.equal(w.away, 2);
    assert.equal(w.table.path, '/t/W1');
    assert.match(w.headline, /holding up 5 games — 2 more and a wanted poster goes up/);
    assert.equal(b.promptnessBonus.scanWarnings().length, 1);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(pushes.length, 1);
    assert.equal(pushes[0].title, 'Wanted poster warning');
    assert.match(pushes[0].body, /promptness bonus/);
    // same episode again: no double notification
    b.promptnessBonus.scanWarnings();
    b.promptnessBonus.tick();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(pushes.length, 1);

    setWaiting(6);
    const w6 = b.promptnessBonus.status(alice).warning;
    assert.equal(w6.count, 6);
    assert.equal(w6.away, 1);
    b.promptnessBonus.scanWarnings();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(pushes.length, 2, 'new episode (6 waiting) notifies once more');
    b.promptnessBonus.scanWarnings();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(pushes.length, 2);

    setWaiting(2);
    assert.equal(b.promptnessBonus.status(alice).warning, null);

    // HTTP status carries progress + warning fields
    setWaiting(5);
    const res = await (await fetch(`http://127.0.0.1:${b.port}/api/promptness`, { headers: { Authorization: `Bearer ${alice.token}` } })).json();
    assert.equal(res.progress.of, 5);
    assert.equal(res.warning.count, 5);
    assert.match(res.rule, /6\+ active poker games/);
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
    assert.match(note, /wanted poster, which resets your streak/);
    assert.match(note, /Wheel spins unlocked \(5d streak\)/);
  } finally {
    b.server.close(); b.shutdown();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
