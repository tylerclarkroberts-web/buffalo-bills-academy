import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { SEATED, FIDGETS, FRAME_SIZE, POSE_FRAMES, watchPose, watchSays, watchLine, pickPose, WATCH_TIP_MS, WATCH_SMOKE_MS, WATCH_SAY_MS } from '../client/src/table/calhounPose.js';

// The poker leaderboard and the Roly Polyex (server/pokerBoard.js).
async function fixture(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-pokerboard-'));
  const { app, service, shutdown } = createApp({ dataDir, devLogin: true, env: {} });
  const server = app.listen(0); await new Promise((r) => server.once('listening', r));
  t.after(() => { server.close(); shutdown(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const as = async (name) => {
    const login = await fetch(base + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email: name.toLowerCase() + '@example.com' }) });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const request = (method, url, body) => fetch(base + url, { method, headers: { 'content-type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined });
    const me = await (await request('GET', '/api/me')).json();
    return { request, id: me.id, me: async () => (await request('GET', '/api/me')).json() };
  };
  let n = 0;
  // A finished money-backed table where each player has cashed out `cashOut` for a `buyIn`: net = cashOut - buyIn.
  const table = (nets) => {
    const code = 'T' + (++n) + 'ABCD';
    const ledger = Object.fromEntries(Object.entries(nets).map(([id, net]) => [id, { buyIn: 100, cashOut: 100 + net }]));
    service.store.saveTable({ id: 'id' + n, code, name: code, econ: true, status: 'closed', visibility: 'private', seats: [], ledger, log: [], settings: { buyIn: 100 }, createdAt: 1, handNumber: 3, version: 1 });
  };
  const hands = (p, won, played = won + 5) => { p.stats = { handsPlayed: played, handsWon: won, biggestPot: 10, chipsWon: 0 }; };
  // One finished hand won by `id`, through the same hook the live table uses.
  const hand = (id, number) => service.recordHands({ lastHand: null, hand: null }, { lastHand: { number, winners: [{ playerId: id, amount: 10 }], pots: [{ amount: 10 }] } });
  return { service, as, table, hands, hand, board: service.pokerBoard };
}

test('money ranking is net poker winnings, hands won breaks ties; hands ranking the other way round', async (t) => {
  const f = await fixture(t);
  const [a, b, c] = [await f.as('Ann'), await f.as('Bo'), await f.as('Cy')];
  const P = (x) => f.service.store.players[x.id];
  f.hands(P(a), 5); f.hands(P(b), 9); f.hands(P(c), 2);
  f.table({ [a.id]: 80, [b.id]: 80, [c.id]: 200 });
  f.table({ [a.id]: -30, [b.id]: -30, [c.id]: -60 }); // a, b: 50 each; c: 140
  const { money, hands } = f.board.ranked();
  assert.deepEqual(money.map((r) => [r.name, r.net]), [['Cy', 140], ['Bo', 50], ['Ann', 50]]);
  assert.deepEqual(hands.map((r) => [r.name, r.handsWon]), [['Bo', 9], ['Ann', 5], ['Cy', 2]]);
  const page = await (await a.request('GET', '/api/poker/board')).json();
  assert.equal(page.money[0].name, 'Cy'); assert.equal(page.hands[0].name, 'Bo'); assert.ok(page.leaderRule);
});

test('practice (non-money) tables never count toward money won', async (t) => {
  const f = await fixture(t);
  const a = await f.as('Ann');
  f.hands(f.service.store.players[a.id], 4);
  f.service.store.saveTable({ id: 'play', code: 'PLAYAAAA', name: 'p', econ: false, status: 'closed', seats: [], ledger: { [a.id]: { buyIn: 100, cashOut: 900 } }, log: [], settings: { buyIn: 100 }, createdAt: 1, handNumber: 1, version: 1 });
  assert.equal(f.board.ranked().money[0].net, 0);
  assert.equal(f.board.update(), null, 'nobody is up on real money, so nobody holds it');
});

test('the watch goes to the money leader after a hand, is worn on the avatar, and a tie keeps the holder', async (t) => {
  const f = await fixture(t);
  const [a, b] = [await f.as('Ann'), await f.as('Bo')];
  const P = (x) => f.service.store.players[x.id];
  f.hands(P(a), 3); f.hands(P(b), 3);
  f.table({ [a.id]: 100, [b.id]: 40 });
  f.hand(a.id, 1);
  assert.equal(f.board.holder(), a.id);
  assert.equal((await a.me()).avatar.watch, true); assert.equal((await b.me()).avatar.watch, undefined);
  f.table({ [b.id]: 60 }); // dead heat at 100 each; hands tie at 3: Ann keeps it (strictly ahead is required)
  f.hand(b.id, 2);
  assert.equal(f.board.holder(), a.id);
  f.hands(P(b), 4); f.hand(b.id, 3); // same money, more hands won: now strictly ahead
  assert.equal(f.board.holder(), b.id);
  assert.equal((await b.me()).avatar.watch, true); assert.equal((await a.me()).avatar.watch, undefined);
  assert.equal((await (await a.request('GET', '/api/players/' + b.id + '/profile')).json()).rolyPolyex?.since > 0, true);
});

test('gain and loss are each seen once per player, even offline, and the rest get one announcement', async (t) => {
  const f = await fixture(t);
  const [a, b, c] = [await f.as('Ann'), await f.as('Bo'), await f.as('Cy')];
  const P = (x) => f.service.store.players[x.id];
  f.hands(P(a), 3); f.hands(P(b), 3); f.hands(P(c), 1);
  f.table({ [a.id]: 100, [b.id]: 40 });
  f.hand(a.id, 1);
  let wa = (await a.me()).watch;
  assert.equal(wa.moment.kind, 'gain'); assert.equal(wa.moment.to, 'Ann'); assert.equal(wa.holder.id, a.id);
  assert.equal((await c.me()).watch.news.to, 'Ann', 'everyone else gets the announcement');
  assert.equal((await c.me()).watch.moment, undefined);
  f.table({ [b.id]: 200 });
  f.hand(b.id, 2); // Ann is offline for all of this
  wa = (await a.me()).watch;
  assert.equal(wa.moment.kind, 'gain', 'she still sees the gain first, then the loss');
  await a.request('POST', '/api/poker/watch/ack', { id: wa.moment.id });
  wa = (await a.me()).watch;
  assert.equal(wa.moment.kind, 'loss'); assert.equal(wa.moment.to, 'Bo');
  await a.request('POST', '/api/poker/watch/ack', { id: wa.moment.id });
  wa = (await a.me()).watch;
  assert.equal(wa.moment, undefined); assert.equal(wa.news, undefined, 'nothing repeats once seen');
  const wb = (await b.me()).watch; assert.equal(wb.moment.kind, 'gain'); assert.equal(wb.moment.to, 'Bo');
  await b.request('POST', '/api/poker/watch/ack', { id: wb.moment.id });
  assert.equal((await b.me()).watch.moment, undefined);
  // The doc survives a restart (it is a store doc), so offline players are not forgotten.
  assert.equal(JSON.parse(fs.readFileSync(path.join(f.service.store.dir, 'rolypolyex.json'), 'utf8')).holder, b.id);
});

test('the watch drops to nobody when the holder falls to zero and nobody else is up', async (t) => {
  const f = await fixture(t);
  const a = await f.as('Ann');
  f.hands(f.service.store.players[a.id], 3);
  f.table({ [a.id]: 50 }); f.hand(a.id, 1);
  assert.equal(f.board.holder(), a.id);
  f.table({ [a.id]: -50 }); f.hand(a.id, 2);
  assert.equal(f.board.holder(), null);
  const w = (await a.me()).watch;
  assert.equal(w.moment.kind, 'gain'); await a.request('POST', '/api/poker/watch/ack', { id: w.moment.id });
  const w2 = (await a.me()).watch; assert.equal(w2.moment.kind, 'loss'); assert.equal(w2.moment.vacant, true);
});

test('the watch never touches a bankroll', async (t) => {
  const f = await fixture(t);
  const [a, b] = [await f.as('Ann'), await f.as('Bo')];
  const before = [a, b].map((x) => f.service.store.players[x.id].bankroll);
  f.hands(f.service.store.players[a.id], 3); f.hands(f.service.store.players[b.id], 3);
  f.table({ [a.id]: 100, [b.id]: 40 }); f.hand(a.id, 1); f.table({ [b.id]: 200 }); f.hand(b.id, 2);
  assert.deepEqual([a, b].map((x) => f.service.store.players[x.id].bankroll), before);
});

test('the table view says who holds the watch and carries the line for a fresh change', async (t) => {
  const f = await fixture(t);
  const a = await f.as('Ann');
  f.hands(f.service.store.players[a.id], 3);
  f.table({ [a.id]: 100 }); f.hand(a.id, 1);
  const tv = f.board.tableView();
  assert.equal(tv.holder, a.id); assert.match(tv.line, /Ann took the Roly Polyex/); assert.ok(tv.at > 0);
});

// ---- Calhoun ----
test("Calhoun tips his hat, says \"I'll smoke to that\", then lights up; opt-outs get the tip and a smoke-free line", () => {
  assert.equal(watchLine(false), "I'll smoke to that.");
  assert.equal(watchLine(true), "I'll tip my hat to that.");
  assert.equal(watchPose(-1), null);
  assert.equal(watchPose(0), 'sit-hat-tip');
  assert.equal(watchPose(WATCH_TIP_MS - 1), 'sit-hat-tip');
  assert.equal(watchPose(WATCH_TIP_MS), 'sit-smoke');
  assert.equal(watchPose(WATCH_TIP_MS + WATCH_SMOKE_MS), null);
  assert.equal(watchPose(0, true), 'sit-hat-tip');
  assert.equal(watchPose(WATCH_TIP_MS + 100, true), null, 'no smoke for people who opted out of tobacco');
  assert.equal(watchSays(0), true); assert.equal(watchSays(WATCH_SAY_MS - 1), true); assert.equal(watchSays(WATCH_SAY_MS), false);
  for (let t = 0; t < 12000; t += 50) assert.notEqual(watchPose(t, true), 'sit-smoke');
});

test('the hat-tip frame is a seated frame on the shared canvas and never part of the idle fidgets', () => {
  assert.ok(SEATED.includes('sit-hat-tip')); assert.ok(POSE_FRAMES.includes('sit-hat-tip'));
  assert.deepEqual(FRAME_SIZE['sit-hat-tip'], FRAME_SIZE.sit);
  assert.ok(!FIDGETS.includes('sit-hat-tip'));
  assert.equal(pickPose({}), 'sit');
});

test('the client wires the watch where avatars and moments show', () => {
  const src = (f) => fs.readFileSync(new URL(`../client/src/${f}`, import.meta.url), 'utf8');
  assert.match(src('avatar/Bust.jsx'), /avatar\?\.watch && <WristWatch/, 'the holder wears it on every Bust');
  assert.match(src('Shell.jsx'), /<WatchMoments me=\{me\}/, 'gain, loss and announcement mount in the shell');
  assert.match(src('table/Calhoun.jsx'), /useWatchSequence\(useTableWatchKey\(view\), noSmoke\)/, 'every seat sees him tip his hat at the table');
  assert.match(src('WatchMoments.jsx'), /m\.noSmoke/, 'the reveal respects the tobacco opt-out');
  assert.match(src('BattleBoard.jsx'), /\['poker', 'Poker'\]/, 'Poker tab on the leaderboard');
  assert.match(src('Home.jsx'), /poker-lb-link/, 'link from the poker lobby');
});
