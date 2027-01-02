// Mini / Major / Grand progressives: separate pots per machine, exact contribution math, bet-proportional odds,
// settlement that reconciles to the cent, persistence, old saves, and the pick-em reveal order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { BETS, SLOTS } from '../server/slots/index.js';
import { Progressive, PROGRESSIVE, TIERS, loadProgressive } from '../server/slots/progressive.js';
import { buildPicks, PICK_TIERS, PICK_TILES } from '../client/src/slots/pickem.js';

const player = { id: 'p1', name: 'Spinner' };
const never = (n) => n - 1;
const money = (n) => Math.round(n * 100) / 100;
function seeded(seed) { let s = seed >>> 0; return (n) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return Math.floor((s / 4294967296) * n); }; }
const machine = (over = {}) => { const doc = {}; return { doc, jp: new Progressive({ doc, now: () => 1000, rng: never, ...over }) }; };

test('two machines keep separate pots', () => {
  const a = machine(), b = machine();
  for (let i = 0; i < 100; i++) a.jp.spin(player, 100);
  assert.deepEqual([a.jp.view().mini, a.jp.view().major, a.jp.view().grand], [140, 310, 100050]);
  assert.deepEqual([b.jp.view().mini, b.jp.view().major, b.jp.view().grand], [50, 250, 100000]);
});

test('contributions are whole mills: 100k mixed bets drift by nothing', () => {
  const { doc, jp } = machine(); const bets = seeded(7); let wagered = 0;
  for (let i = 0; i < 100_000; i++) { const bet = BETS[bets(BETS.length)]; wagered += bet; assert.equal(jp.spin(player, bet), null); }
  for (const t of TIERS) assert.equal(doc.progressive.pots[t], PROGRESSIVE.seed[t] * 1000 + PROGRESSIVE.feedMills[t] * wagered);
  assert.equal(TIERS.reduce((a, t) => a + PROGRESSIVE.feedMills[t], 0), 20, '2.0% of every bet');
});

test('money is conserved across thousands of wins: seeds + feed = paid + what is still in the pots', () => {
  const { doc, jp } = machine({ rng: seeded(99) }); const bets = seeded(3);
  let put = TIERS.reduce((a, t) => a + PROGRESSIVE.seed[t] * 1000, 0), paid = 0, wins = 0;
  for (let i = 0; i < 400_000; i++) {
    const bet = BETS[bets(BETS.length)]; put += 20 * bet;
    const w = jp.spin(player, bet);
    if (w) { wins++; paid += Math.round(w.amount * 100) * 10; put += PROGRESSIVE.seed[w.tier] * 1000; assert.equal(Math.round(w.amount * 100) / 100, w.amount); }
  }
  assert.ok(wins > 500, `only ${wins} wins`);
  assert.equal(put, paid + TIERS.reduce((a, t) => a + doc.progressive.pots[t], 0));
});

test('the bonus chance is exactly proportional to the bet, and the tier weights are 639 / 160 / 1 out of 800', () => {
  for (const bet of BETS) {
    let hits = 0;
    for (let roll = 0; roll < PROGRESSIVE.odds; roll++) if (machine({ rng: (n) => (n === PROGRESSIVE.odds ? roll : 0) }).jp.spin(player, bet)) hits++;
    assert.equal(hits, bet, `$${bet} must win ${bet} in ${PROGRESSIVE.odds}`);
  }
  const count = { mini: 0, major: 0, grand: 0 };
  for (let roll = 0; roll < 800; roll++) count[machine({ rng: (n) => (n === 800 ? roll : 0) }).jp.spin(player, 1).tier]++;
  assert.deepEqual(count, { mini: 639, major: 160, grand: 1 });
  assert.deepEqual(PROGRESSIVE.weights, count);
  assert.equal(PROGRESSIVE.odds * 800, 10_000_000, 'Grand is 1 in 10,000,000 per $1 bet');
});

test('long-run return added by the progressive is the 2% feed plus 1.72% of seed money ($100k Grand)', () => {
  const feed = TIERS.reduce((a, t) => a + PROGRESSIVE.feedMills[t], 0) / 1000;
  const seeds = TIERS.reduce((a, t) => a + (PROGRESSIVE.seed[t] * PROGRESSIVE.weights[t]) / 800, 0) / PROGRESSIVE.odds;
  assert.equal(money(feed * 100), 2);
  assert.equal(money(seeds * 100), 1.72);
  assert.equal(money((PROGRESSIVE.seed.grand / 10_000_000) * 100), 1.0, 'the $100,000 Grand seed costs 1.0%');
});

test('a win pays the whole cents, resets that pot only, and records who hit it', () => {
  const doc = {};
  const jp = new Progressive({ doc, now: () => 555, rng: never });
  jp.spin(player, 1); // mini 50.009
  jp.force = 'mini';
  const w = jp.spin(player, 1); // 50.018 -> pays 50.01, keeps 0.008
  assert.deepEqual({ tier: w.tier, amount: w.amount, playerId: w.playerId, playerName: w.playerName, at: w.at }, { tier: 'mini', amount: 50.01, playerId: 'p1', playerName: 'Spinner', at: 555 });
  assert.equal(doc.progressive.pots.mini, 50_008);
  assert.equal(doc.progressive.pots.major, 250_012);
  assert.equal(jp.view().lastWin.id, w.id);
  for (let i = 0; i < 25; i++) jp.spin(player, 1);
  assert.equal(jp.view().recentWins.length, PROGRESSIVE.keep);
  jp.forget('p1');
  assert.deepEqual([jp.view().lastWin, jp.view().recentWins], [null, []]);
});

test('a document from before progressives (or a damaged one) starts at the seeds and leaves players alone', () => {
  const players = { abc: { life: { spins: 3, wagered: 3, won: 1, biggest: 1 } } };
  const doc = { players: structuredClone(players) };
  assert.deepEqual(loadProgressive(doc).pots, { mini: 50_000, major: 250_000, grand: 100_000_000 });
  assert.deepEqual(doc.players, players);
  const bad = { progressive: { pots: { mini: null, major: 'x', grand: 111_234_567 }, recentWins: 'no' } };
  assert.deepEqual(loadProgressive(bad).pots, { mini: 50_000, major: 250_000, grand: 111_234_567 });
  assert.deepEqual(bad.progressive.recentWins, []);
});

test('the pick-em always ends on the third emblem of the paid tier', () => {
  const r = seeded(5); const rand = () => r(1_000_000) / 1_000_000; const lengths = new Set();
  for (const tier of PICK_TIERS) for (let i = 0; i < 3000; i++) {
    const { picks, rest } = buildPicks(tier, rand);
    lengths.add(picks.length);
    assert.equal(picks.at(-1), tier);
    assert.equal(picks.filter((t) => t === tier).length, 3);
    for (const other of PICK_TIERS.filter((t) => t !== tier)) assert.ok(picks.filter((t) => t === other).length <= 2);
    assert.equal(picks.length + rest.length, PICK_TILES);
  }
  assert.deepEqual([...lengths].sort(), [5, 6, 7]);
});

async function boot(dataDir, env, devLogin = true) {
  const clock = { t: 1_700_000_000_000 };
  const r = createApp({ dataDir, now: () => clock.t, devLogin, env: { BJ_TICK_MS: '0', ...env } });
  const server = await new Promise((res) => { const s = r.app.listen(0, () => res(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  const req = async (method, url, body) => {
    const x = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(cookie && { cookie }) }, body: body && JSON.stringify(body) });
    const set = x.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: x.status, body: await x.json() };
  };
  const stop = async () => { r.shutdown(); server.closeAllConnections?.(); await new Promise((res) => server.close(res)); };
  return { req, clock, stop, service: r.service };
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bba-progressive-'));

test('HTTP: old saves load, both machines settle wins into the ledger to the cent, and pots survive a restart', async () => {
  const dataDir = tmp();
  const old = { players: { ghost: { life: { spins: 9, wagered: 9, won: 4, biggest: 2 }, session: null, recent: [], breakUntil: 0 } } };
  for (const f of ['slots', 'slots-hobbit-hole']) fs.writeFileSync(path.join(dataDir, `${f}.json`), JSON.stringify(old));
  let s = await boot(dataDir, { SLOTS_TEST_JACKPOT: 'major' });
  let pots;
  try {
    await s.req('POST', '/auth/dev', { name: 'Spinner', email: 'jp@example.com' });
    const start = (await s.req('GET', '/api/slots')).body;
    assert.deepEqual([start.progressive.mini, start.progressive.major, start.progressive.grand, start.progressive.lastWin], [50, 250, 100000, null]);
    let bankroll = start.bankroll;
    for (const [url, title] of [['/api/slots', "Three Lil' Squatches"], ['/api/slots/hobbit-hole', 'The Hobbit Hole']]) {
      for (let i = 0; i < 3; i++) {
        s.clock.t += SLOTS.minGapMs;
        const r = (await s.req('POST', `${url}/spin`, { bet: 10 })).body;
        assert.equal(r.progressiveWin.tier, 'major');
        assert.equal(r.progressiveWin.amount, 250.06);
        bankroll = money(bankroll - 10 + r.win + r.progressiveWin.amount);
        assert.equal(r.bankroll, bankroll, 'credited in the same spin, so a refresh mid pick-em loses nothing');
        assert.equal(r.progressive.major, 250);
        assert.equal(r.progressive.lastWin.playerName, 'Spinner');
      }
      const p = Object.values(s.service.store.players)[0];
      assert.equal(money(p.txns.reduce((a, t) => a + t.amount, 0)), bankroll, 'statement reconciles');
      assert.equal(p.txns.filter((t) => t.note === `MAJOR progressive jackpot · ${title}`).length, 3);
    }
    pots = (await s.req('GET', '/api/slots/jackpots')).body;
    // each machine only saw its own three $10 spins
    assert.equal(pots['tootin-weenies'].mini, 50.27);
    assert.equal(pots['hobbit-hole'].mini, 50.27);
    assert.equal(pots['hobbit-hole'].recentWins.length, 3);
    assert.equal((await s.req('GET', '/api/slots')).body.session.won >= 750.18, true);
  } finally { await s.stop(); }
  for (const f of ['slots', 'slots-hobbit-hole']) {
    const saved = JSON.parse(fs.readFileSync(path.join(dataDir, `${f}.json`), 'utf8'));
    assert.deepEqual(saved.players.ghost.life, old.players.ghost.life);
    assert.equal(saved.progressive.recentWins.length, 3);
  }
  s = await boot(dataDir, {});
  try {
    assert.deepEqual(s.service.slots.jackpot.view(), pots['tootin-weenies']);
    assert.deepEqual(s.service.hobbitSlots.jackpot.view(), pots['hobbit-hole']);
  } finally { await s.stop(); }
});

test('the force hook is ignored without dev login', async () => {
  const s = await boot(tmp(), { SLOTS_TEST_JACKPOT: 'grand' }, false);
  try {
    assert.equal(s.service.slots.jackpot.force, null);
    assert.equal(s.service.hobbitSlots.jackpot.force, null);
    assert.equal((await s.req('GET', '/api/slots/jackpots')).status, 401);
  } finally { await s.stop(); }
});
