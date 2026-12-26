// Regression tests for bot/agent anti-abuse fixes across Blackjack, Mines, and Fight Guntrad.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Blackjack, GUNTRAD_PACE_MS, GUNTRAD_MAX_ROUNDS_PER_HOUR } from '../server/blackjack/index.js';
import { cleanSettings, GUNTRAD_MAX_BET_X, RULE_TEXT } from '../server/blackjack/table.js';
import { GUNTRAD_RESHUFFLE_AT, RESHUFFLE_AT, reshuffleAtFor } from '../server/blackjack/game.js';
import { Mines, MAX_SHIFTS_PER_HOUR, MAX_SHIFTS_PER_DAY } from '../server/mines.js';
import { FIGHT_MAX_REFUND } from '../server/engine/game.js';
import { PokerService, FIGHT_COOLDOWN_MS, FIGHT_DAILY_WIN_CAP } from '../server/service.js';

function tmp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-antibot-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('Blackjack vs. Guntrad reshuffles every round, clamps maxBetX to 10x, and enforces pacing', (t) => {
  assert.equal(GUNTRAD_RESHUFFLE_AT, 52);
  assert.equal(reshuffleAtFor({ house: { mode: 'guntrad' } }), 52);
  assert.equal(reshuffleAtFor({ house: { mode: 'player' } }), RESHUFFLE_AT);
  assert.equal(cleanSettings({ house: 'guntrad', minBet: 5, maxBetX: 50 }).maxBetX, GUNTRAD_MAX_BET_X);
  assert.equal(cleanSettings({ house: 'guntrad', minBet: 5, maxBetX: 50 }).max, 50);
  assert.equal(cleanSettings({ house: 'me', minBet: 5, maxBetX: 50 }).maxBetX, 50);
  assert.ok(RULE_TEXT({}, 'guntrad').some((l) => /fresh every round/.test(l)));
  assert.ok(RULE_TEXT({}, 'player').some((l) => /18 cards/.test(l)));

  const dir = tmp(t);
  const store = new Store(dir);
  const p = { id: 'p1', name: 'Botter', bankroll: 5000, txns: [] };
  store.players.p1 = p;
  let now = 1_800_000_000_000;
  const accounts = new Accounts({ store, now: () => now });
  const bj = new Blackjack({ store, accounts, getPlayer: (id) => store.players[id], now: () => now, tickMs: 0, paceMs: GUNTRAD_PACE_MS });
  const v = bj.create(p, { settings: { house: 'guntrad', buyIn: 500, minBet: 5, maxBetX: 20, bots: 0, continuous: true } });
  const tbl = bj.table(v.code);
  assert.equal(tbl.limits.max, 50, 'clamped to 10x minBet');
  bj.start(p, v.code);

  // First round bets fine; stand until round finishes (auto-starts next round with fresh 52-card deck)
  const playOut = () => {
    const cur = bj.view(p, v.code);
    if (cur.round?.phase === 'betting') bj.bet(p, v.code, { bet: 5 });
    for (let k = 0; k < 10; k++) {
      const s = bj.view(p, v.code);
      if (s.round?.phase === 'insurance') bj.insure(p, v.code, false);
      else if (s.round?.phase === 'play' && s.round.myTurn) bj.act(p, v.code, 'stand');
      else break;
    }
  };
  playOut();
  const deckAfterRound = bj.table(v.code).lanes[0].deck.length;
  assert.equal(deckAfterRound, 52, 'Guntrad reshuffles a fresh 52-card deck for every round');

  // Immediate next-round bet is blocked by pacing
  assert.throws(() => bj.bet(p, v.code, { bet: 5 }), (e) => e.status === 429 && /shuffling/.test(e.message));
  now += GUNTRAD_PACE_MS;
  playOut();

  // Hourly cap blocks further Guntrad rounds
  const rec = bj.guntradPace.get(p.id);
  rec.recent = Array.from({ length: GUNTRAD_MAX_ROUNDS_PER_HOUR }, () => now - 1000);
  rec.lastRoundKey = 'old';
  now += GUNTRAD_PACE_MS;
  assert.throws(() => bj.bet(p, v.code, { bet: 5 }), (e) => e.status === 429 && /smoke break/.test(e.message));
});

test('Acid Mines enforces 20 shifts/hour and 30 shifts/day caps', (t) => {
  const dir = tmp(t);
  const store = new Store(dir);
  let now = 1_800_000_000_000;
  const p = { id: 'm1', name: 'BotMiner', bankroll: 1000, txns: [], mining: { shifts: 5, earned: 500, history: [], recentStarts: [] } };
  store.players.m1 = p;
  const accounts = new Accounts({ store, now: () => now });
  const mines = new Mines({ store, accounts, now: () => now });

  p.mining.recentStarts = Array.from({ length: MAX_SHIFTS_PER_HOUR }, (_, i) => now - (i + 1) * 60_000);
  assert.throws(() => mines.start(p, { rulesVersion: 2 }), (e) => e.status === 429 && /elevator cable/.test(e.message));

  p.mining.recentStarts = Array.from({ length: MAX_SHIFTS_PER_DAY }, (_, i) => now - (i + 1) * 20 * 60_000);
  assert.throws(() => mines.start(p, { rulesVersion: 2 }), (e) => e.status === 429 && /come back tomorrow/.test(e.message));
});

test('Fight Guntrad caps blind refund, enforces cooldown, daily win cap, and requires live streaming', (t) => {
  const dir = tmp(t);
  let now = 1_800_000_000_000;
  const svc = new PokerService({ dataDir: dir, now: () => now });
  t.after(() => svc.shutdown());
  const a = svc.createPlayer('Ann');
  const b = svc.createPlayer('Bob');
  a.bankroll = 5000; b.bankroll = 5000;
  const tbl = svc.createTable(a, { name: 'High', settings: { buyIn: 500, bigBlind: 200, smallBlind: 100, nextHandDelaySeconds: 0 } });
  svc.join(tbl.code, b);
  svc.start(tbl.code, a);
  const raw = svc.getTable(tbl.code);
  const bb = svc.store.players[raw.seats[raw.hand.bbSeat].playerId];
  assert.equal(raw.hand.fightOffer.refund, FIGHT_MAX_REFUND, 'big blind refund capped at $50');

  svc.fightStart(tbl.code, bb);
  const f = svc.getTable(tbl.code).fight;
  assert.throws(() => svc.fightSubmit(tbl.code, bb, { id: f.id, log: [[10, 1]], frames: 300 }), (e) => e.status === 400 && /not streamed live/.test(e.message));
  svc.fightForfeit(tbl.code, bb, f.id);

  // Advance hands normally until bb is Big Blind again with a fresh persisted fightOffer
  const h0 = svc.getTable(tbl.code).hand.number;
  for (let i = 0; i < 6; i++) {
    const cur = svc.getTable(tbl.code);
    if (cur.hand && cur.hand.number !== h0 && cur.hand.fightOffer?.playerId === bb.id && cur.hand.fightOffer.status === 'open') break;
    if (cur.hand) {
      const actor = svc.store.players[cur.seats[cur.hand.toAct].playerId];
      svc.act(tbl.code, actor, { type: 'fold', handNumber: cur.hand.number });
    }
    now += 1000;
    svc.runDue();
  }
  assert.equal(svc.getTable(tbl.code).hand.fightOffer?.playerId, bb.id, 'bb is back on the big blind');
  assert.throws(() => svc.fightStart(tbl.code, bb), (e) => e.status === 429 && /five minutes/.test(e.message));

  // Daily win cap blocks once $100 won today
  now += FIGHT_COOLDOWN_MS + 1000;
  svc.store.players[bb.id].txns.push({ t: now - 1000, type: 'guntrad', amount: FIGHT_DAILY_WIN_CAP, note: 'Beat Guntrad', balance: bb.bankroll });
  svc.store.savePlayers();
  assert.throws(() => svc.fightStart(tbl.code, bb), (e) => e.status === 429 && /covered enough/.test(e.message));
});
