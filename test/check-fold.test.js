import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as G from '../server/engine/game.js';
import { createApp } from '../server/app.js';
import { Store } from '../server/store.js';
import { makeTable } from './helpers.js';

function advanceToFlop(t, ctx) {
  while (t.hand && t.hand.street === 'preflop') {
    const seat = t.hand.toAct;
    const L = G.legalActions(t, seat);
    G.act(t, t.seats[seat].playerId, { type: L.canCheck ? 'check' : 'call' }, ctx);
  }
  assert.equal(t.hand.street, 'flop');
}

test('setCheckFold validates turn, hand, street, folded, all-in, and sitting-out states', () => {
  const { t, ctx } = makeTable(['Ann', 'Bob', 'Cat']);
  // Lobby / no hand
  assert.throws(() => G.setCheckFold(t, 'p0', true, ctx), /No hand in progress/);
  // Clearing when no hand is a safe no-op
  G.setCheckFold(t, 'p0', false, ctx);

  G.startGame(t, t.hostId, ctx);
  const toAct = t.hand.toAct;
  const actorId = t.seats[toAct].playerId;
  const waiterSeat = (toAct + 1) % 3;
  const waiterId = t.seats[waiterSeat].playerId;

  // Cannot arm on your own turn (prevents accidental double-act race)
  assert.throws(() => G.setCheckFold(t, actorId, true, ctx), /already your turn/);
  // Clearing on your own turn is harmless
  G.setCheckFold(t, actorId, false, ctx);

  // Stale handNumber or street rejected
  assert.throws(() => G.setCheckFold(t, waiterId, true, ctx, { handNumber: 999 }), /hand is over/);
  assert.throws(() => G.setCheckFold(t, waiterId, true, ctx, { street: 'river' }), /betting round is over/);

  // Valid arm & disarm while waiting
  G.setCheckFold(t, waiterId, true, ctx, { handNumber: t.hand.number, street: t.hand.street });
  assert.equal(t.hand.players[waiterSeat].checkFold, true);
  G.setCheckFold(t, waiterId, false, ctx);
  assert.equal(t.hand.players[waiterSeat].checkFold, false);

  // Folded player cannot arm
  G.act(t, actorId, { type: 'fold' }, ctx);
  assert.throws(() => G.setCheckFold(t, actorId, true, ctx), /not in this hand/);

  // All-in player cannot arm
  const nextActor = t.hand.toAct;
  const nextId = t.seats[nextActor].playerId;
  G.act(t, nextId, { type: 'allin' }, ctx);
  assert.equal(t.hand.players[nextActor].allIn, true);
  assert.throws(() => G.setCheckFold(t, nextId, true, ctx), /already all-in/);
});

test('auto-checks when action checks around and clears on street advance so player sees the next card', () => {
  const { t, ctx } = makeTable(['Ann', 'Bob', 'Cat']);
  G.startGame(t, t.hostId, ctx);
  advanceToFlop(t, ctx);

  const first = t.hand.toAct;
  const second = (first + 1) % 3;
  const third = (first + 2) % 3;
  const stackBefore = t.seats[second].stack;

  // Second player arms check/fold on the flop
  G.setCheckFold(t, t.seats[second].playerId, true, ctx, { handNumber: t.hand.number, street: 'flop' });
  assert.equal(t.hand.players[second].checkFold, true);

  // First player checks -> second player should immediately auto-check, turn lands on third
  G.act(t, t.seats[first].playerId, { type: 'check' }, ctx);
  assert.equal(t.hand.street, 'flop');
  assert.equal(t.hand.toAct, third);
  assert.equal(t.hand.players[second].folded, false);
  assert.equal(t.hand.players[second].checkFold, false, 'cleared after executing');
  assert.equal(t.seats[second].stack, stackBefore, 'never deducts chips');
  // Log uses (auto-check), not leaking check/fold fold-intent
  assert.match(t.log.at(-1).text, /checks \(auto-check\)$/);

  // Third player checks -> advances to turn, everyone's checkFold is false and first is up to act
  G.act(t, t.seats[third].playerId, { type: 'check' }, ctx);
  assert.equal(t.hand.street, 'turn');
  assert.equal(t.hand.toAct, first);
  for (const p of t.hand.players) if (p) assert.equal(p.checkFold, false);

  // First checks on turn -> second gets a REAL turn to see the turn card (does NOT auto-check)
  G.act(t, t.seats[first].playerId, { type: 'check' }, ctx);
  assert.equal(t.hand.street, 'turn');
  assert.equal(t.hand.toAct, second);
});

test('auto-folds when facing a bet (both before acting and after checking earlier on the street)', () => {
  const { t, ctx } = makeTable(['Ann', 'Bob', 'Cat']);
  G.startGame(t, t.hostId, ctx);
  advanceToFlop(t, ctx);

  const first = t.hand.toAct;
  const second = (first + 1) % 3;
  const third = (first + 2) % 3;

  // First checks, then arms check/fold so if someone behind bets they fold without waiting
  G.act(t, t.seats[first].playerId, { type: 'check' }, ctx);
  const firstStack = t.seats[first].stack;
  G.setCheckFold(t, t.seats[first].playerId, true, ctx);

  // Third also arms check/fold before second acts
  const thirdStack = t.seats[third].stack;
  G.setCheckFold(t, t.seats[third].playerId, true, ctx);

  const totalChips = G.chipsOnTable(t);

  // Second bets -> third auto-folds AND first auto-folds -> second wins uncontested!
  G.act(t, t.seats[second].playerId, { type: 'bet', amount: 40 }, ctx);
  assert.equal(t.hand, null, 'hand finishes immediately when everyone else auto-folds');
  assert.equal(t.lastHand.winners.length, 1);
  assert.equal(t.lastHand.winners[0].seat, second);
  assert.equal(t.seats[first].stack, firstStack, 'auto-folded player loses zero additional chips');
  assert.equal(t.seats[third].stack, thirdStack, 'auto-folded player loses zero additional chips');
  assert.equal(G.chipsOnTable(t), totalChips, 'chip conservation holds');
  const recentLogs = t.log.slice(-5).map((e) => e.text).join('\n');
  assert.match(recentLogs, /folds \(auto-fold\)/);
});

test('chained check-around across multiple players with checkFold armed advances street and clears all flags', () => {
  const { t, ctx } = makeTable(['Ann', 'Bob', 'Cat']);
  G.startGame(t, t.hostId, ctx);
  advanceToFlop(t, ctx);

  const first = t.hand.toAct;
  const second = (first + 1) % 3;
  const third = (first + 2) % 3;

  G.setCheckFold(t, t.seats[second].playerId, true, ctx);
  G.setCheckFold(t, t.seats[third].playerId, true, ctx);

  // First checks -> second auto-checks -> third auto-checks -> flop ends -> turn is dealt -> first is up on turn
  G.act(t, t.seats[first].playerId, { type: 'check' }, ctx);
  assert.equal(t.hand.street, 'turn');
  assert.equal(t.hand.board.length, 4);
  assert.equal(t.hand.toAct, first);
  for (const p of t.hand.players) if (p) assert.equal(p.checkFold, false);
});

test('armed checkFold does NOT fold a player who wins uncontested when everyone else folds', () => {
  const { t, ctx } = makeTable(['Ann', 'Bob', 'Cat']);
  G.startGame(t, t.hostId, ctx);
  const first = t.hand.toAct;
  const second = (first + 1) % 3;
  const third = (first + 2) % 3;

  // Third arms check/fold preflop
  G.setCheckFold(t, t.seats[third].playerId, true, ctx);

  // First folds, second folds -> third wins uncontested (never auto-folded!)
  G.act(t, t.seats[first].playerId, { type: 'fold' }, ctx);
  G.act(t, t.seats[second].playerId, { type: 'fold' }, ctx);
  assert.equal(t.hand, null);
  assert.equal(t.lastHand.winners.length, 1);
  assert.equal(t.lastHand.winners[0].seat, third);
});

test('sit-out and leave clear checkFold cleanly', () => {
  const { t, ctx } = makeTable(['Ann', 'Bob', 'Cat']);
  G.startGame(t, t.hostId, ctx);
  const first = t.hand.toAct;
  const second = (first + 1) % 3;
  const third = (first + 2) % 3;

  G.setCheckFold(t, t.seats[second].playerId, true, ctx);
  G.setSittingOut(t, t.seats[second].playerId, true, ctx);
  assert.equal(t.hand.players[second].checkFold, false);

  G.setCheckFold(t, t.seats[third].playerId, true, ctx);
  G.leaveTable(t, t.seats[third].playerId, ctx);
  assert.equal(t.hand.players[third].checkFold, false);
});

async function boot(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poker-check-fold-'));
  const clock = { t: 1000 };
  const { app, service, shutdown } = createApp({ dataDir, env: {}, now: () => clock.t });
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => {
    shutdown(); server.closeAllConnections?.(); await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const client = (token) => {
    const call = async (method, route, body) => {
      const res = await fetch(base + route, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
      const text = await res.text(); let json; try { json = JSON.parse(text); } catch { json = { error: text }; }
      return { status: res.status, body: json };
    };
    return { get: (route) => call('GET', route), post: (route, body = {}) => call('POST', route, body) };
  };
  const anon = client();
  const player = async (name) => { const res = await anon.post('/players', { name }); assert.equal(res.status, 200); return { ...res.body, api: client(res.body.token) }; };
  return { dataDir, service, anon, player };
}

test('HTTP checkfold route persists to disk, keeps pre-action private, and avoids spurious turn notifications', async (t) => {
  const s = await boot(t);
  const ann = await s.player('Ann');
  const bob = await s.player('Bob');
  const cat = await s.player('Cat');
  const byId = { [ann.id]: ann, [bob.id]: bob, [cat.id]: cat };

  const created = await ann.api.post('/tables', { settings: { buyIn: 1000, smallBlind: 10, bigBlind: 20, maxPlayers: 3, turnSeconds: 3600, nextHandDelaySeconds: 5 } });
  assert.equal(created.status, 200);
  const code = created.body.code;
  assert.equal((await bob.api.post(`/tables/${code}/join`)).status, 200);
  assert.equal((await cat.api.post(`/tables/${code}/join`)).status, 200);
  assert.equal((await ann.api.post(`/tables/${code}/start`)).status, 200);

  // Unauthenticated rejected
  assert.equal((await s.anon.post(`/tables/${code}/checkfold`, { on: true })).status, 401);

  const tbl = s.service.getTable(code);
  const firstSeat = tbl.hand.toAct;
  const secondSeat = (firstSeat + 1) % 3;
  const thirdSeat = (firstSeat + 2) % 3;
  const firstP = byId[tbl.seats[firstSeat].playerId];
  const secondP = byId[tbl.seats[secondSeat].playerId];
  const thirdP = byId[tbl.seats[thirdSeat].playerId];

  // Track every toAct playerId seen by onTableChanged
  const notifiedToAct = [];
  const prevHook = s.service.onTableChanged;
  s.service.onTableChanged = (draft, actorId) => {
    const cur = draft.hand && draft.hand.toAct !== null ? draft.seats[draft.hand.toAct]?.playerId : null;
    notifiedToAct.push(cur);
    prevHook?.(draft, actorId);
  };

  // Second player arms check/fold via HTTP
  const armRes = await secondP.api.post(`/tables/${code}/checkfold`, { on: true, handNumber: tbl.hand.number, street: tbl.hand.street });
  assert.equal(armRes.status, 200);
  assert.equal(armRes.body.me.checkFold, true);

  // Verify persistence on disk
  const disk = new Store(s.dataDir).getTable(code);
  assert.equal(disk.hand.players[secondSeat].checkFold, true);

  // Privacy: other players NEVER see secondP's checkFold anywhere in their view
  const firstView = await firstP.api.get(`/tables/${code}`);
  assert.equal(firstView.status, 200);
  assert.equal(firstView.body.me.checkFold, false);
  for (const seat of firstView.body.seats) {
    if (seat) assert.equal('checkFold' in seat, false, 'seat payload must not expose checkFold');
  }
  assert.equal(JSON.stringify(firstView.body).includes('"checkFold":true'), false);

  // Reset tracked notifications before firstP raises
  notifiedToAct.length = 0;

  // First player raises -> second player auto-folds -> turn lands directly on thirdP!
  const raiseRes = await firstP.api.post(`/tables/${code}/action`, { type: 'raise', amount: 60, handNumber: tbl.hand.number });
  assert.equal(raiseRes.status, 200);
  assert.equal(raiseRes.body.hand.toAct, thirdSeat);
  assert.equal(raiseRes.body.seats[secondSeat].folded, true);

  // Spurious notification check: secondP was NEVER the toAct player in onTableChanged!
  assert.deepEqual(notifiedToAct, [thirdP.id]);

  // /api/turns check: secondP has no turn, thirdP has the turn
  const secondTurns = await secondP.api.get('/turns');
  assert.equal(secondTurns.body.turns.length, 0);
  const thirdTurns = await thirdP.api.get('/turns');
  assert.equal(thirdTurns.body.turns.length, 1);
  assert.equal(thirdTurns.body.turns[0].code, code);
});
