import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { SEATED, FIDGETS, FRAME_SIZE, POSE_FRAMES, watchPose, watchSays, watchLine, pickPose, WATCH_TIP_MS, WATCH_SMOKE_MS, WATCH_SAY_MS } from '../client/src/table/calhounPose.js';

// The poker leaderboard, the Roly Polyex (1st), the Grand Cicada (2nd) and the Casi-roach (last) (server/pokerBoard.js).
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
  assert.equal(f.board.second(), b.id);
  assert.equal((await a.me()).avatar.watch, 'roly'); assert.equal((await b.me()).avatar.watch, 'cicada');
  f.table({ [b.id]: 60 }); // dead heat at 100 each; hands tie at 3: Ann keeps it (strictly ahead is required)
  f.hand(b.id, 2);
  assert.equal(f.board.holder(), a.id);
  assert.equal(f.board.second(), b.id);
  f.hands(P(b), 4); f.hand(b.id, 3); // same money, more hands won: now strictly ahead
  assert.equal(f.board.holder(), b.id);
  assert.equal(f.board.second(), a.id);
  assert.equal((await b.me()).avatar.watch, 'roly'); assert.equal((await a.me()).avatar.watch, 'cicada');
  const bp = await (await a.request('GET', '/api/players/' + b.id + '/profile')).json();
  const ap = await (await a.request('GET', '/api/players/' + a.id + '/profile')).json();
  assert.equal(bp.rolyPolyex?.since > 0, true);
  assert.equal(ap.grandCicada?.since > 0, true);
  assert.equal(bp.grandCicada, undefined); assert.equal(ap.rolyPolyex, undefined);
});

test('gain and loss are each seen once per player, even offline, and the rest get one announcement', async (t) => {
  const f = await fixture(t);
  const [a, b, c] = [await f.as('Ann'), await f.as('Bo'), await f.as('Cy')];
  const P = (x) => f.service.store.players[x.id];
  f.hands(P(a), 3); f.hands(P(b), 3); f.hands(P(c), 1);
  f.table({ [a.id]: 100, [b.id]: 40 });
  f.hand(a.id, 1);
  let wa = (await a.me()).watch;
  assert.equal(wa.moment.kind, 'gain'); assert.equal(wa.moment.to, 'Ann'); assert.equal(wa.moment.watch, 'roly'); assert.equal(wa.holder.id, a.id);
  assert.equal(wa.second.id, b.id);
  const wc0 = (await c.me()).watch;
  assert.equal(wc0.news.to, 'Ann', 'everyone else gets one announcement for both watches');
  assert.equal(wc0.news.secondTo, 'Bo'); assert.equal(wc0.news.watch, 'both');
  assert.equal(wc0.moment, undefined);
  let wb = (await b.me()).watch;
  assert.equal(wb.moment.kind, 'gain'); assert.equal(wb.moment.watch, 'cicada'); assert.equal(wb.moment.to, 'Bo');
  f.table({ [b.id]: 200 });
  f.hand(b.id, 2); // Ann is offline for all of this: she dropped 1st to 2nd, Bo rose 2nd to 1st
  wa = (await a.me()).watch;
  assert.equal(wa.moment.kind, 'gain', 'she still sees the gain first, then the swap');
  await a.request('POST', '/api/poker/watch/ack', { id: wa.moment.id });
  wa = (await a.me()).watch;
  assert.equal(wa.moment.kind, 'swap-down'); assert.equal(wa.moment.to, 'Bo');
  assert.equal((await a.me()).watch.moment.kind, 'swap-down', 'one moment, not a loss then a cicada gain');
  await a.request('POST', '/api/poker/watch/ack', { id: wa.moment.id });
  wa = (await a.me()).watch;
  assert.equal(wa.moment, undefined); assert.equal(wa.news, undefined, 'nothing repeats once seen');
  wb = (await b.me()).watch; assert.equal(wb.moment.kind, 'gain'); assert.equal(wb.moment.watch, 'cicada');
  await b.request('POST', '/api/poker/watch/ack', { id: wb.moment.id });
  wb = (await b.me()).watch; assert.equal(wb.moment.kind, 'swap-up'); assert.equal(wb.moment.to, 'Bo');
  await b.request('POST', '/api/poker/watch/ack', { id: wb.moment.id });
  assert.equal((await b.me()).watch.moment, undefined);
  // The doc survives a restart (it is a store doc), so offline players are not forgotten.
  const doc = JSON.parse(fs.readFileSync(path.join(f.service.store.dir, 'rolypolyex.json'), 'utf8'));
  assert.equal(doc.holder, b.id); assert.equal(doc.second, a.id);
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
  assert.equal(tv.holder, a.id); assert.equal(tv.second, null); assert.match(tv.line, /Ann took the Roly Polyex/); assert.ok(tv.at > 0);
});

test('first boot awards the Grand Cicada to current second with a normal gain', async (t) => {
  const f = await fixture(t);
  const [a, b] = [await f.as('Ann'), await f.as('Bo')];
  const P = (x) => f.service.store.players[x.id];
  f.hands(P(a), 5); f.hands(P(b), 4);
  f.table({ [a.id]: 200, [b.id]: 80 });
  // Pretend the Roly Polyex was already awarded (live data after v179) and the Cicada is new.
  f.board.doc.holder = a.id; f.board.doc.since = 1; f.board.save();
  const e = f.board.update();
  assert.equal(e.watch, 'cicada'); assert.equal(e.secondTo, b.id); assert.equal(e.to, null);
  assert.equal(f.board.holder(), a.id); assert.equal(f.board.second(), b.id);
  const wb = (await b.me()).watch;
  assert.equal(wb.moment.kind, 'gain'); assert.equal(wb.moment.watch, 'cicada'); assert.equal(wb.moment.to, 'Bo');
  assert.equal((await a.me()).watch.moment, undefined, 'the leader is not given a cicada moment');
  assert.equal((await a.me()).watch.news.secondTo, 'Bo');
});

test('taking second, dropping from first to second, and rising from second to first each notify once', async (t) => {
  const f = await fixture(t);
  const [a, b, c] = [await f.as('Ann'), await f.as('Bo'), await f.as('Cy')];
  const P = (x) => f.service.store.players[x.id];
  f.hands(P(a), 5); f.hands(P(b), 4); f.hands(P(c), 3);
  f.table({ [a.id]: 300, [b.id]: 100, [c.id]: 40 });
  f.hand(a.id, 1);
  // Clear first-boot both-watches moments so the next moves stand alone.
  for (const p of [a, b, c]) {
    const w = (await p.me()).watch;
    if (w.moment) await p.request('POST', '/api/poker/watch/ack', { id: w.moment.id });
    const w2 = (await p.me()).watch;
    if (w2.news) await p.request('POST', '/api/poker/watch/ack', { id: w2.news.id });
  }
  // After first boot Cy already has the Casi-roach (last of three). Cy taking second is one event:
  // Cicada gain for Cy (the roach-loss is collapsed), Casi-roach gain for Bo (the cicada-loss is collapsed).
  assert.equal(f.board.last(), c.id);
  f.table({ [c.id]: 80 }); f.hand(c.id, 2);
  assert.equal(f.board.holder(), a.id); assert.equal(f.board.second(), c.id); assert.equal(f.board.last(), b.id);
  const wc = (await c.me()).watch;
  assert.equal(wc.moment.kind, 'gain'); assert.equal(wc.moment.watch, 'cicada'); assert.equal(wc.moment.from, 'Bo');
  const wb = (await b.me()).watch;
  assert.equal(wb.moment.kind, 'gain', 'one moment, not a cicada loss then a Casi-roach gain');
  assert.equal(wb.moment.watch, 'roach'); assert.equal(wb.moment.to, 'Bo');
  assert.equal((await a.me()).watch.moment, undefined);
  assert.equal((await a.me()).watch.news.secondTo, 'Cy');
  assert.equal((await a.me()).watch.news.lastTo, 'Bo');
  assert.equal((await a.me()).watch.news.watch, 'cicada+roach');
  await c.request('POST', '/api/poker/watch/ack', { id: wc.moment.id });
  assert.equal((await c.me()).watch.moment, undefined, 'cicada gain is not followed by a roach loss');
  await b.request('POST', '/api/poker/watch/ack', { id: wb.moment.id });
  const tv1 = f.board.tableView();
  assert.match(tv1.line, /Cy is now the Number One Loser/);
  assert.match(tv1.line, /Casi-roach crawled onto Bo/);

  // Cy rises to first: Ann drops to second (Bo is third). One event, swap-up for Cy, swap-down for Ann, no second moment.
  f.table({ [c.id]: 250 }); f.hand(c.id, 3);
  assert.equal(f.board.holder(), c.id); assert.equal(f.board.second(), a.id);
  const cy = (await c.me()).watch;
  assert.equal(cy.moment.kind, 'swap-up'); assert.equal(cy.moment.to, 'Cy'); assert.equal(cy.moment.from, 'Ann');
  const an = (await a.me()).watch;
  assert.equal(an.moment.kind, 'swap-down'); assert.equal(an.moment.to, 'Cy');
  assert.equal((await b.me()).watch.moment, undefined);
  const news = (await b.me()).watch.news;
  assert.equal(news.watch, 'both'); assert.equal(news.to, 'Cy'); assert.equal(news.secondTo, 'Ann');
  const tv2 = f.board.tableView();
  assert.match(tv2.line, /Cy took the Roly Polyex/);
  assert.match(tv2.line, /Number One Loser/);
  await c.request('POST', '/api/poker/watch/ack', { id: cy.moment.id });
  assert.equal((await c.me()).watch.moment, undefined, 'swap-up is not followed by a cicada loss');
  await a.request('POST', '/api/poker/watch/ack', { id: an.moment.id });
  assert.equal((await a.me()).watch.moment, undefined, 'swap-down is not followed by a roly loss');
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
  assert.equal(watchLine(false, 'cicada'), null);
  assert.equal(watchPose(0, false, 'cicada'), null, 'Calhoun stays out of a Grand Cicada-only moment');
  assert.equal(watchLine(false, 'roach'), null);
  assert.equal(watchPose(0, false, 'roach'), null, 'Calhoun stays out of a Casi-roach-only moment');
  for (const k of ['cicada', 'roach']) {
    for (let t = 0; t < 12000; t += 50) {
      assert.equal(watchPose(t, false, k), null);
      assert.notEqual(watchLine(false, k), "I'll smoke to that.");
    }
  }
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
  assert.match(src('avatar/Bust.jsx'), /avatar\.watch === 'cicada' \|\| avatar\.watch === 'roach'/, 'the Bust picks the Cicada, the Casi-roach, or the Roly Polyex');
  assert.match(src('avatar/GrandCicada.jsx'), /GRAND CICADA/, 'original Grand Cicada dial text');
  assert.match(src('avatar/GrandCicada.jsx'), /SPRING DRIVE/);
  assert.match(src('avatar/CasiRoach.jsx'), /CASI-ROACH/, 'original Casi-roach label');
  assert.match(src('Shell.jsx'), /<WatchMoments me=\{me\}/, 'gain, loss and announcement mount in the shell');
  assert.match(src('table/Calhoun.jsx'), /kind === 'cicada' \|\| kind === 'roach'/, 'Calhoun does not react to a Cicada- or Casi-roach-only change');
  assert.match(src('table/Calhoun.jsx'), /useWatchSequence\(useTableWatchKey\(view\), noSmoke\)/, 'the Roly Polyex still gets the hat tip at the table');
  assert.match(src('WatchMoments.jsx'), /m\.noSmoke/, 'the reveal respects the tobacco opt-out');
  assert.match(src('WatchMoments.jsx'), /swap-down/, 'dropping from first to second is one moment');
  assert.match(src('WatchMoments.jsx'), /One Loser/, 'the Cicada crowns them the Number One Loser');
  assert.match(src('WatchMoments.jsx'), /Silver means you’re almost in first place/);
  assert.doesNotMatch(src('WatchMoments.jsx'), /gc-calhoun|A nod to that/);
  assert.match(src('WatchMoments.jsx'), /cr-reveal/, 'the Casi-roach has its own gain card');
  assert.match(src('PokerBoard.jsx'), /pb-hero-cicada/, 'the leaderboard shows the Grand Cicada');
  assert.match(src('PokerBoard.jsx'), /pb-hero-roach/, 'the leaderboard shows the Casi-roach');
  assert.match(src('BattleBoard.jsx'), /\['poker', 'Poker'\]/, 'Poker tab on the leaderboard');
  assert.match(src('Home.jsx'), /poker-lb-link/, 'link from the poker lobby');
  assert.match(src('People.jsx'), /grandCicada/, 'the profile names the Grand Cicada');
  assert.match(src('People.jsx'), /casiRoach/, 'the profile names the Casi-roach');
  assert.match(src('TablePage.jsx'), /seat-cicada/, 'a seat name plate can wear the Cicada');
  assert.match(src('TablePage.jsx'), /seat-roach/, 'a seat name plate can wear the Casi-roach');
});

test('first boot awards the Casi-roach to current last with a normal gain', async (t) => {
  const f = await fixture(t);
  const [a, b, c] = [await f.as('Ann'), await f.as('Bo'), await f.as('Cy')];
  const P = (x) => f.service.store.players[x.id];
  f.hands(P(a), 5); f.hands(P(b), 4); f.hands(P(c), 2);
  f.table({ [a.id]: 200, [b.id]: 80, [c.id]: -40 });
  f.board.doc.holder = a.id; f.board.doc.since = 1;
  f.board.doc.second = b.id; f.board.doc.secondSince = 1; f.board.save();
  const e = f.board.update();
  assert.equal(e.watch, 'roach'); assert.equal(e.lastTo, c.id);
  assert.equal(f.board.holder(), a.id); assert.equal(f.board.second(), b.id); assert.equal(f.board.last(), c.id);
  const wc = (await c.me()).watch;
  assert.equal(wc.moment.kind, 'gain'); assert.equal(wc.moment.watch, 'roach'); assert.equal(wc.moment.to, 'Cy');
  assert.equal((await a.me()).watch.moment, undefined);
  assert.equal((await b.me()).watch.moment, undefined);
  assert.equal((await a.me()).watch.news.lastTo, 'Cy');
  const page = await (await a.request('GET', '/api/poker/board')).json();
  assert.equal(page.last, c.id); assert.ok(page.lastRule);
  const prof = await (await a.request('GET', '/api/players/' + c.id + '/profile')).json();
  assert.equal(prof.casiRoach?.since > 0, true);
  assert.equal((await c.me()).avatar.watch, 'roach');
});

test('the Casi-roach goes to the lowest money net among bankroll-backed players, never 1st or 2nd, and a tie keeps it', async (t) => {
  const f = await fixture(t);
  const [a, b, c, d] = [await f.as('Ann'), await f.as('Bo'), await f.as('Cy'), await f.as('Di')];
  const P = (x) => f.service.store.players[x.id];
  f.hands(P(a), 5); f.hands(P(b), 4); f.hands(P(c), 3); f.hands(P(d), 3);
  f.table({ [a.id]: 300, [b.id]: 100, [c.id]: -20, [d.id]: -10 });
  f.hand(a.id, 1);
  assert.equal(f.board.last(), c.id, 'lowest net, not the third-place name');
  assert.notEqual(f.board.last(), f.board.holder());
  assert.notEqual(f.board.last(), f.board.second());
  f.table({ [d.id]: -10 }); // Di now also -20; hands tie at 3: Cy keeps it (strictly worse is required)
  f.hand(d.id, 2);
  assert.equal(f.board.last(), c.id);
  f.hands(P(d), 2); f.board.update(); // same money, fewer hands won: now strictly worse
  assert.equal(f.board.last(), d.id);
  const wc = (await c.me()).watch;
  // Cy still has the first-boot gain pending, then the relief.
  assert.equal(wc.moment.kind, 'gain'); await c.request('POST', '/api/poker/watch/ack', { id: wc.moment.id });
  const w2 = (await c.me()).watch;
  assert.equal(w2.moment.kind, 'loss'); assert.equal(w2.moment.watch, 'roach'); assert.equal(w2.moment.to, 'Di');
  assert.equal((await d.me()).avatar.watch, 'roach');
});

test('the Casi-roach stays vacant when the only other money player already wears the Grand Cicada', async (t) => {
  const f = await fixture(t);
  const [a, b] = [await f.as('Ann'), await f.as('Bo')];
  const P = (x) => f.service.store.players[x.id];
  f.hands(P(a), 5); f.hands(P(b), 4);
  f.table({ [a.id]: 100, [b.id]: 40 });
  f.hand(a.id, 1);
  assert.equal(f.board.holder(), a.id); assert.equal(f.board.second(), b.id);
  assert.equal(f.board.last(), null, 'last never goes to first or second');
  assert.equal((await b.me()).avatar.watch, 'cicada');
});
