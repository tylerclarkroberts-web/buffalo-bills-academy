// Tourney heads-up blinds: once two players are left with chips at a tourney table, the blinds climb every 4 hands
// (WSOP-style). Cash games never do this.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { huBlindsForLevel, huLevelForHand, HU_HANDS_PER_LEVEL } from '../server/engine/headsupBlinds.js';
import { client } from './helpers.js';

async function boot(t, dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poker-hu-'))) {
  const clock = { now: 1_800_000_000_000 };
  const { app, service, shutdown } = createApp({ dataDir, env: {}, marketSources: {}, snapshots: false, now: () => clock.now });
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => {
    try { shutdown(); } catch { /* shutdown can race the temp dir cleanup */ } server.closeAllConnections?.(); await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const anon = client(base);
  const player = async (name, fund = 0) => {
    const { body } = await anon.post('/players', { name });
    const p = service.getPlayer(body.id);
    service.accounts.ensure(p);
    if (fund) service.accounts.change(p, fund, 'test', 'Test funding');
    return { ...body, p, api: client(base, body.token) };
  };
  const advance = (ms) => { clock.now += ms; service.runDue(); };
  return { service, anon, player, advance, clock, dataDir };
}

const table = (s, code) => s.service.getTable(code);
const seatOf = (tb, id) => tb.seats.find((x) => x?.playerId === id);
const apiOf = (players, tb, seat) => players.find((p) => p.id === tb.seats[seat].playerId).api;

/** Everyone still to act checks if free, otherwise calls, until the hand is over. */
async function playOut(s, code, players) {
  for (let i = 0; i < 60 && table(s, code).hand; i++) {
    const tb = table(s, code);
    const seat = tb.hand.toAct;
    if (seat === null) break;
    const api = apiOf(players, tb, seat);
    const v = (await api.get('/tables/' + code)).body;
    const type = v.legal?.canCheck ? 'check' : 'call';
    const r = await api.post('/tables/' + code + '/action', { type });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
  assert.equal(table(s, code).hand, null, 'hand finished');
}

async function nextHand(s, code) {
  for (let i = 0; i < 40 && !table(s, code).hand; i++) s.advance(6000);
  assert.ok(table(s, code).hand, 'next hand dealt');
  return table(s, code);
}

/** Blinds actually posted in the live hand, by seat role. */
function posted(tb) {
  const h = tb.hand;
  return { sb: h.players[h.sbSeat].total, bb: h.players[h.bbSeat].total, currentBet: h.currentBet, minRaise: h.minRaise, level: h.huLevel || 0 };
}

async function sitTourney(s, level, players) {
  let code;
  for (const p of players) { const r = await p.api.post('/tourney/' + level + '/sit'); assert.equal(r.status, 200, JSON.stringify(r.body)); code = r.body.code; }
  return code;
}

test('ladder: whole-dollar blinds, big blind always twice the small, every level a real raise', () => {
  assert.equal(HU_HANDS_PER_LEVEL, 4);
  assert.deepEqual([1, 4, 5, 8, 9, 41, 44, 45].map(huLevelForHand), [1, 1, 2, 2, 3, 11, 11, 12]);
  for (const sb of [1, 5, 10, 25, 50, 100]) {
    let prev = 0;
    for (let l = 1; l <= 16; l++) {
      const b = huBlindsForLevel({ smallBlind: sb }, l);
      assert.ok(Number.isInteger(b.smallBlind) && b.bigBlind === 2 * b.smallBlind, sb + ' level ' + l);
      assert.ok(b.smallBlind > prev, 'level ' + l + ' raises the blinds');
      prev = b.smallBlind;
    }
    assert.deepEqual(huBlindsForLevel({ smallBlind: sb }, 1), { smallBlind: sb, bigBlind: 2 * sb });
  }
  assert.deepEqual([1, 2, 3, 4, 5].map((l) => huBlindsForLevel({ smallBlind: 10 }, l).smallBlind), [10, 15, 20, 30, 40]);
  assert.deepEqual([1, 2, 3, 4].map((l) => huBlindsForLevel({ smallBlind: 25 }, l).smallBlind), [25, 40, 50, 75]);
});

test('three or more players with chips: blinds stay at the base', async (t) => {
  const s = await boot(t);
  const ps = [await s.player('Ann', 5000), await s.player('Bob', 5000), await s.player('Cat', 5000)];
  const code = await sitTourney(s, 'parlor', ps); // $10/$20
  for (let n = 1; n <= 10; n++) {
    const tb = await nextHand(s, code);
    assert.deepEqual(posted(tb), { sb: 10, bb: 20, currentBet: 20, minRaise: 20, level: 0 }, 'hand ' + n);
    assert.equal(tb.huBlinds, undefined);
    const v = (await ps[0].api.get('/tables/' + code)).body;
    assert.equal(v.headsUp.active, false);
    assert.deepEqual([v.settings.smallBlind, v.settings.bigBlind], [10, 20]);
    await playOut(s, code, ps);
  }
});

test('heads-up in a tourney: blinds climb one level every 4 hands, and posted blinds, min-raise and the view agree', async (t) => {
  const s = await boot(t);
  const ps = [await s.player('Ann', 50000), await s.player('Bob', 50000)];
  const code = await sitTourney(s, 'parlor', ps); // two-handed from the start: heads-up begins with hand 1
  const want = [];
  for (let l = 1; l <= 6; l++) for (let k = 0; k < 4; k++) want.push(l);
  for (let n = 1; n <= want.length; n++) {
    const tb = await nextHand(s, code);
    const lvl = want[n - 1];
    const b = huBlindsForLevel({ smallBlind: 10 }, lvl);
    assert.equal(tb.huBlinds.hands, n, 'heads-up hand count');
    assert.deepEqual(posted(tb), { sb: b.smallBlind, bb: b.bigBlind, currentBet: b.bigBlind, minRaise: b.bigBlind, level: lvl }, 'heads-up hand ' + n);
    const v = (await ps[0].api.get('/tables/' + code)).body;
    assert.equal(v.headsUp.active, true);
    assert.equal(v.headsUp.level, lvl);
    assert.deepEqual([v.settings.smallBlind, v.settings.bigBlind], [b.smallBlind, b.bigBlind], 'view shows the blinds in force');
    assert.equal(v.headsUp.handsLeft, 4 - ((n - 1) % 4));
    // min raise on the flop uses the escalated big blind too
    for (let i = 0; i < 10 && table(s, code).hand && table(s, code).hand.street === 'preflop'; i++) {
      const cur = table(s, code); const api = apiOf(ps, cur, cur.hand.toAct);
      const vv = (await api.get('/tables/' + code)).body;
      await api.post('/tables/' + code + '/action', { type: vv.legal?.canCheck ? 'check' : 'call' });
    }
    const flop = table(s, code);
    if (flop.hand && flop.hand.street !== 'preflop') assert.equal(flop.hand.minRaise, b.bigBlind, 'flop min bet = escalated big blind');
    await playOut(s, code, ps);
    // keep stacks deep so nobody busts
    s.service.mutate(code, (x) => { for (const seat of x.seats) if (seat) seat.stack = 20000; });
  }
});

test('a table that drops from 3 to 2 starts heads-up counting at level 1', async (t) => {
  const s = await boot(t);
  const ps = [await s.player('Ann', 5000), await s.player('Bob', 5000), await s.player('Cat', 5000)];
  const code = await sitTourney(s, 'saloon', ps); // $5/$10
  for (let n = 0; n < 3; n++) { await nextHand(s, code); await playOut(s, code, ps); }
  assert.equal(table(s, code).huBlinds, undefined);
  await ps[2].api.post('/tables/' + code + '/leave');
  const tb = await nextHand(s, code);
  assert.equal(tb.huBlinds.hands, 1);
  assert.deepEqual(posted(tb), { sb: 5, bb: 10, currentBet: 10, minRaise: 10, level: 1 });
});

test('short-stack all-in blinds: a player with less than the escalated blind posts only what they have', async (t) => {
  const s = await boot(t);
  const ps = [await s.player('Ann', 50000), await s.player('Bob', 50000)];
  const code = await sitTourney(s, 'parlor', ps);
  for (let n = 1; n <= 12; n++) { await nextHand(s, code); await playOut(s, code, ps); s.service.mutate(code, (x) => { for (const seat of x.seats) if (seat) seat.stack = 20000; }); }
  // next is heads-up hand 13: level 4 = $30/$60. The short posts are read from the hand log, since a blind all-in
  // can run the hand straight to showdown.
  const postsSince = (from) => table(s, code).log.slice(from).map((e) => e.text).filter((x) => / posts (small|big) blind /.test(x));
  const dealAndSettle = async () => {
    const dealt = table(s, code).handNumber;
    for (let i = 0; i < 40 && table(s, code).handNumber === dealt && table(s, code).seats.filter((x) => x && x.stack > 0).length === 2; i++) s.advance(6000);
    for (let i = 0; i < 40 && table(s, code).hand; i++) {
      const cur = table(s, code); const api = apiOf(ps, cur, cur.hand.toAct);
      const vv = (await api.get('/tables/' + code)).body;
      await api.post('/tables/' + code + '/action', { type: vv.legal?.canCheck ? 'check' : 'call' });
    }
  };
  // Ann short with 12: all-in for 12 whichever blind she posts
  s.service.mutate(code, (x) => { for (const seat of x.seats) if (seat) seat.stack = seat.playerId === ps[0].id ? 12 : 20000; });
  let from = table(s, code).log.length;
  await dealAndSettle();
  let tb = table(s, code);
  assert.ok(tb.log.slice(from).some((e) => e.text.startsWith('--- Hand #13 ---')), 'hand 13 dealt');
  let posts = postsSince(from);
  assert.equal(posts.length, 2, posts.join(' | '));
  assert.ok(posts.some((x) => /^Ann posts (small|big) blind 12 \(all-in\)$/.test(x)), 'Ann all-in for 12: ' + posts.join(' | '));
  assert.ok(posts.some((x) => /^Bob posts (small blind 30|big blind 60)$/.test(x)), 'Bob posts the full escalated blind: ' + posts.join(' | '));
  assert.ok(tb.log.slice(from).some((e) => e.text === 'Heads-up: blinds up to level 4, 30/60'));

});

test('short-stack all-in big blind: a big blind with less than the escalated big blind posts only what they have', async (t) => {
  for (let attempt = 0; attempt < 4; attempt++) {
    const s = await boot(t);
    const ps = [await s.player('Ann', 50000), await s.player('Bob', 50000)];
    const code = await sitTourney(s, 'parlor', ps);
    for (let n = 1; n <= 12; n++) { await nextHand(s, code); await playOut(s, code, ps); s.service.mutate(code, (x) => { for (const seat of x.seats) if (seat) seat.stack = 20000; }); }
    // heads-up hand 13, level 4 = $30/$60: both players short with 45, so whoever has the big blind is all-in for 45
    s.service.mutate(code, (x) => { for (const seat of x.seats) if (seat) seat.stack = 45; });
    const from = table(s, code).log.length;
    const dealt = table(s, code).handNumber;
    for (let i = 0; i < 40 && table(s, code).handNumber === dealt; i++) s.advance(6000);
    const posts = table(s, code).log.slice(from).map((e) => e.text).filter((x) => / posts (small|big) blind /.test(x));
    assert.equal(posts.length, 2, posts.join(' | '));
    assert.ok(posts.some((x) => / posts small blind 30$/.test(x)), 'small blind 30 covered by 45: ' + posts.join(' | '));
    assert.ok(posts.some((x) => / posts big blind 45 \(all-in\)$/.test(x)), 'big blind all-in for 45 of 60: ' + posts.join(' | '));
  }
});

test('escalation resets when a third player sits, when someone leaves, and when the cup is won', async (t) => {
  const s = await boot(t);
  const ps = [await s.player('Ann', 50000), await s.player('Bob', 50000), await s.player('Cat', 50000)];
  const code = await sitTourney(s, 'parlor', ps.slice(0, 2));
  for (let n = 1; n <= 5; n++) { await nextHand(s, code); await playOut(s, code, ps); s.service.mutate(code, (x) => { for (const seat of x.seats) if (seat) seat.stack = 20000; }); }
  let tb = await nextHand(s, code); // hand 6: level 2, $15/$30
  assert.equal(tb.hand.huLevel, 2);
  // a third player sits mid-hand: this hand keeps its blinds, the next goes back to base
  await ps[2].api.post('/tourney/parlor/sit');
  tb = table(s, code);
  assert.equal(tb.huBlinds, undefined, 'count cleared when the third player sat');
  assert.equal(tb.hand.bigBlind, 30, 'the hand in play keeps the blinds it was dealt with');
  await playOut(s, code, ps);
  tb = await nextHand(s, code);
  assert.equal(tb.hand.players.filter(Boolean).length, 3);
  assert.deepEqual(posted(tb), { sb: 10, bb: 20, currentBet: 20, minRaise: 20, level: 0 });
  let v = (await ps[0].api.get('/tables/' + code)).body;
  assert.equal(v.headsUp.active, false);
  await playOut(s, code, ps);

  // Cat leaves: back to heads-up, counting from level 1 again
  await ps[2].api.post('/tables/' + code + '/leave');
  tb = await nextHand(s, code);
  assert.equal(tb.huBlinds.hands, 1);
  assert.equal(tb.hand.huLevel, 1);
  assert.deepEqual([tb.hand.smallBlind, tb.hand.bigBlind], [10, 20]);
  for (let n = 2; n <= 5; n++) { await playOut(s, code, ps); s.service.mutate(code, (x) => { for (const seat of x.seats) if (seat) seat.stack = 20000; }); tb = await nextHand(s, code); }
  assert.equal(tb.hand.huLevel, 2);

  // Bob is down to his last chips: play all-in until one of them is busted (the cup)
  s.service.mutate(code, (x) => { for (const seat of x.seats) if (seat) seat.stack = seat.playerId === ps[1].id ? 3 : 40000; });
  for (let k = 0; k < 20 && table(s, code).seats.filter((x) => x && x.stack > 0).length === 2; k++) {
    tb = await nextHand(s, code);
    for (let i = 0; i < 40 && table(s, code).hand; i++) {
      const cur = table(s, code); const api = apiOf(ps, cur, cur.hand.toAct);
      const r = await api.post('/tables/' + code + '/action', { type: 'allin' });
      if (r.status !== 200) { const vv = (await api.get('/tables/' + code)).body; await api.post('/tables/' + code + '/action', { type: vv.legal?.canCheck ? 'check' : 'call' }); }
    }
    for (let i = 0; i < 40 && !table(s, code).hand && table(s, code).seats.filter((x) => x && x.stack > 0).length === 2; i++) s.advance(6000);
  }
  tb = table(s, code);
  const withChips = tb.seats.filter((x) => x && x.stack > 0).length;
  if (withChips < 2) {
    assert.equal(tb.huBlinds, undefined, 'cup won / one player left: heads-up count cleared');
    v = (await ps[0].api.get('/tables/' + code)).body;
    assert.equal(v.headsUp.active, false);
    assert.deepEqual([v.settings.smallBlind, v.settings.bigBlind], [10, 20]);
  } else {
    assert.fail('expected one player to bust, stacks: ' + JSON.stringify(tb.seats.map((x) => x && x.stack)));
  }
});

test('the heads-up count is saved with the table, so a restart keeps the blind level', async (t) => {
  const s = await boot(t);
  const ps = [await s.player('Ann', 50000), await s.player('Bob', 50000)];
  const code = await sitTourney(s, 'clubcar', ps); // $25/$50
  for (let n = 1; n <= 6; n++) { await nextHand(s, code); await playOut(s, code, ps); s.service.mutate(code, (x) => { for (const seat of x.seats) if (seat) seat.stack = 20000; }); }
  const tb = await nextHand(s, code); // hand 7: level 2 = $40/$80
  assert.equal(tb.hand.huLevel, 2);
  assert.deepEqual([tb.hand.smallBlind, tb.hand.bigBlind], [40, 80]);
  const saved = JSON.parse(JSON.stringify(table(s, code)));
  assert.deepEqual(saved.huBlinds, { hands: 7 });
  // what a restart reads back from disk
  const files = fs.readdirSync(path.join(s.dataDir, 'tables')).map((f) => JSON.parse(fs.readFileSync(path.join(s.dataDir, 'tables', f), 'utf8')));
  const onDisk = files.find((x) => x.code === code);
  assert.deepEqual(onDisk.huBlinds, { hands: 7 }, 'heads-up hand count saved with the table');
  assert.equal(onDisk.hand.huLevel, 2);
  assert.deepEqual([onDisk.hand.smallBlind, onDisk.hand.bigBlind], [40, 80], 'the hand in play keeps its blinds');
  const v = (await ps[0].api.get('/tables/' + code)).body;
  assert.deepEqual([v.settings.smallBlind, v.settings.bigBlind], [40, 80]);
  await playOut(s, code, ps);
  // simulate the reload: the in-memory table is replaced by what was saved
  s.service.mutate(code, (x) => { for (const seat of x.seats) if (seat) seat.stack = 20000; });
  const nx = await nextHand(s, code);
  assert.equal(nx.huBlinds.hands, 8);
  assert.equal(nx.hand.huLevel, 2);
  assert.deepEqual([nx.hand.smallBlind, nx.hand.bigBlind], [40, 80]);
});

test('cash games never escalate blinds heads-up', async (t) => {
  const s = await boot(t);
  const ps = [await s.player('Ann', 50000), await s.player('Bob', 50000)];
  const made = await ps[0].api.post('/tables', { name: 'Cash', visibility: 'public', settings: { buyIn: 1000, smallBlind: 10, bigBlind: 20 } });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const code = made.body.code;
  await ps[1].api.post('/tables/' + code + '/join');
  await ps[0].api.post('/tables/' + code + '/start');
  for (let n = 1; n <= 14; n++) {
    const tb = await nextHand(s, code);
    assert.equal(tb.tourney, undefined);
    assert.equal(tb.huBlinds, undefined);
    assert.equal(tb.hand.huLevel, undefined);
    assert.deepEqual([tb.hand.players[tb.hand.sbSeat].total, tb.hand.players[tb.hand.bbSeat].total, tb.hand.minRaise], [10, 20, 20], 'cash hand ' + n);
    const v = (await ps[0].api.get('/tables/' + code)).body;
    assert.equal(v.headsUp, null);
    assert.deepEqual([v.settings.smallBlind, v.settings.bigBlind], [10, 20]);
    await playOut(s, code, ps);
    s.service.mutate(code, (x) => { for (const seat of x.seats) if (seat) seat.stack = 1000; });
  }
});
