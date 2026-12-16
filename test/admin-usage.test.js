// Back office Usage tab: the metric math (active users, stickiness, time, retention, engagement), the first-party
// beacon's counting and server-side caps, its storage (new monthly files only), and the admin-only API.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { Store } from '../server/store.js';
import { buildUsage, usagePlayer, engagementByDay, UsageLog, routeOf, routeArea, shiftDay, dayDiff, daysBetween, weekOf, dowOf, median, splitHours, MAX_BEAT_MS, FIRST_BEAT_MS } from '../server/admin/usage.js';
import { createMeter, routeKey, IDLE_MS, SEND_MS, NEW_SESSION_MS, TICK_MS } from '../client/src/usageMeter.js';

const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-usage-')); dirs.push(d); return d; };
const HOUR = 3600e3, DAY = 86400e3;
// Noon in Denver on Wed Dec 16 2026 (MST, UTC-7)
const NOW = Date.parse('2026-12-16T19:00:00Z');
const at = (day, hour = 12) => Date.parse(day + 'T00:00:00Z') + (hour + 7) * HOUR; // Denver wall clock (MST)
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

test('route keys match on both ends and skip the back office', () => {
  for (const [p, r] of [['/', '/'], ['/t/ABCD', '/t'], ['/bj/XY12?x=1', '/bj'], ['/mines', '/mines'], ['/Players/123', '/players'], ['/admin', null], ['/admin/bj-preview', null], ['/api/me', null], ['/%3Cscript%3E', null]]) {
    assert.equal(routeOf(p), r, p);
    assert.equal(routeKey(p), r, 'client: ' + p);
  }
  assert.equal(routeArea('/t'), 'poker'); assert.equal(routeArea('/bj'), 'blackjack'); assert.equal(routeArea('/zzz'), 'other');
});

test('Denver day arithmetic is plain calendar math, DST included', () => {
  assert.equal(shiftDay('2026-11-01', 1), '2026-11-02'); // DST ended Nov 1 2026
  assert.equal(shiftDay('2026-03-08', -1), '2026-03-07');
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
  assert.equal(dayDiff('2026-10-30', '2026-11-02'), 3);
  assert.deepEqual(daysBetween('2026-12-14', '2026-12-16'), ['2026-12-14', '2026-12-15', '2026-12-16']);
  assert.equal(weekOf('2026-12-16'), '2026-12-14'); assert.equal(weekOf('2026-12-14'), '2026-12-14'); assert.equal(weekOf('2026-12-13'), '2026-12-07');
  assert.equal(dowOf('2026-12-16'), 'Wed');
  assert.equal(median([5, 1, 3]), 3); assert.equal(median([4, 1, 3, 2]), 2.5); assert.equal(median([]), 0);
  const parts = splitHours(at('2026-12-15', 23) + 30 * 60e3, at('2026-12-16', 0) + 30 * 60e3);
  assert.deepEqual(parts.map((x) => [x.day, x.hour, x.ms]), [['2026-12-15', 23, 30 * 60e3], ['2026-12-16', 0, 30 * 60e3]]);
});

/** Three players: Ann plays every day, Bob joined Dec 10 and came back Dec 11 and 17... Cy wandered off. */
function fixture() {
  const players = {
    ann: { id: 'ann', name: 'Ann', kind: 'google', google: { email: 'ann@example.com' }, createdAt: at('2026-11-01'), mining: { history: [] } },
    bob: { id: 'bob', name: 'Bob', kind: 'password', login: { username: 'bob' }, createdAt: at('2026-12-10') },
    cy: { id: 'cy', name: 'Cy', createdAt: at('2026-11-20') },
  };
  const ledger = [{ t: at('2026-11-01', 9), p: 'ann', type: 'start', amt: 1000 }];
  for (const d of daysBetween('2026-12-01', '2026-12-16')) ledger.push({ t: at(d, 20), p: 'ann', type: 'slots', amt: -1 });
  ledger.push({ t: at('2026-12-10', 10), p: 'bob', type: 'shop', amt: -5 }, { t: at('2026-12-11', 10), p: 'bob', type: 'shop', amt: -5 });
  ledger.push({ t: at('2026-11-20', 10), p: 'cy', type: 'slots', amt: 1 }, { t: at('2026-11-21', 10), p: 'cy', type: 'slots', amt: 1 }, { t: at('2026-11-27', 10), p: 'cy', type: 'slots', amt: 1 });
  const events = [
    { t: at('2026-12-15', 21), k: 'bj-hand', p: 'ann', amt: 5 }, { t: at('2026-12-15', 21), k: 'bj-hand', p: null, amt: 0 },
    { t: at('2026-12-16', 8), k: 'shift-start', p: 'bob' }, { t: at('2026-12-16', 9), k: 'shift-end', p: 'bob' },
    { t: at('2026-12-16', 7), k: 'login', p: 'bob', how: 'password' },
  ];
  const access = { since: at('2026-12-01'), players: {
    // Ann: one 60-minute phone visit from 11:30pm Dec 15 to 12:30am Dec 16 (30 minutes on each day)
    ann: { last: at('2026-12-16', 0) + 30 * 60e3, visits: [{ s: at('2026-12-15', 23) + 30 * 60e3, e: at('2026-12-16', 0) + 30 * 60e3, dev: 'iPhone · Safari', n: 40, areas: { mines: 40 * 60e3, poker: 20 * 60e3 } }], devices: { 'iPhone · Safari': { n: 40, last: at('2026-12-16') } } },
    // Bob: two short desktop visits on Dec 16
    bob: { last: at('2026-12-16', 9), visits: [{ s: at('2026-12-16', 8), e: at('2026-12-16', 8) + 10 * 60e3, dev: 'Windows · Chrome', n: 8, areas: { mines: 10 * 60e3 } }, { s: at('2026-12-16', 9), e: at('2026-12-16', 9) + 20 * 60e3, dev: 'Windows · Chrome', n: 9, areas: { barn: 20 * 60e3 } }] },
  } };
  const battles = [{ type: 'bout', at: at('2026-12-16', 10), sides: [{ pid: 'bob' }, { pid: 'ann' }] }];
  const tables = [{ code: 'ABCD', log: [
    { t: at('2026-12-16', 6), hand: 3, ev: { k: 'deal' } },
    { t: at('2026-12-16', 6), hand: 3, ev: { k: 'act', seat: 1 }, frame: { seats: [{ seat: 0, playerId: 'ann' }, { seat: 1, playerId: 'bob' }] } },
    { t: at('2026-12-16', 6), hand: 3, ev: { k: 'act', seat: 0 }, frame: { seats: [{ seat: 0, playerId: 'ann' }, { seat: 1, playerId: 'bob' }] } },
  ] }];
  const tracked = { '2026-12-16': { ann: { ms: 10 * 60e3, v: 4, mm: 10 * 60e3, r: { '/mines': [8 * 60e3, 2], '/': [2 * 60e3, 2] }, h: { 0: 10 * 60e3 }, s: [{ id: 's1', a: 1, b: 2, in: '/', out: '/mines', v: 4, ms: 10 * 60e3, m: 1 }] } } };
  return { now: NOW, players, ledger, events, access, sessions: {}, battles, tables, tracked, trackedSince: at('2026-12-16', 0) };
}

test('DAU / WAU / MAU, stickiness, new vs returning and sign-ups', () => {
  const u = buildUsage(fixture(), { range: 30 });
  const day = (d) => u.daily.find((x) => x.day === d);
  assert.equal(u.daily.length, 30); assert.equal(u.from, '2026-11-17'); assert.equal(u.to, '2026-12-16');
  assert.deepEqual([day('2026-12-16').dau, day('2026-12-16').wau, day('2026-12-16').mau], [2, 2, 3]); // Ann + Bob today; Cy (Nov 27) is still inside 30 days
  assert.equal(day('2026-12-10').new, 1, 'Bob is new on his first day'); assert.equal(day('2026-12-10').returning, 1);
  assert.equal(day('2026-12-10').signups, 1);
  assert.equal(day('2026-11-20').new, 1, 'Cy joined Nov 20');
  assert.equal(day('2026-11-27').dau, 1);
  assert.equal(day('2026-11-27').mau, 1, 'Ann had not played since Nov 1');
  assert.equal(u.kpis.dauToday, 2); assert.equal(u.kpis.mau, 3);
  assert.equal(u.kpis.stickiness, 66.7);
  assert.equal(day('2026-12-16').totalUsers, 3, 'cumulative players'); assert.equal(day('2026-11-17').totalUsers, 1);
  assert.equal(u.kpis.totalUsers, 3); assert.equal(u.kpis.signedIn, 2); assert.equal(u.kpis.guests, 1);
  assert.equal(u.kpis.newUsers, 2, 'Cy and Bob signed up in range');
  assert.equal(u.kpis.uniqueActive, 3);
});

test('time: visits split at midnight, per player-day medians, sessions, phones, foreground', () => {
  const u = buildUsage(fixture(), { range: 7 });
  const td = (d) => u.timeDaily.find((x) => x.day === d);
  assert.equal(td('2026-12-15').ms, 30 * 60e3, "half of Ann's hour lands on the 15th");
  assert.equal(td('2026-12-16').ms, 30 * 60e3 + 30 * 60e3, "the other half plus Bob's 30 minutes");
  assert.equal(td('2026-12-15').visits, 1); assert.equal(td('2026-12-16').visits, 2, 'visits count on the day they start');
  assert.equal(td('2026-12-16').users, 2);
  // player-days: ann 15th 30m, ann 16th 30m, bob 16th 30m
  assert.equal(u.kpis.medianPerUserDayMs, 30 * 60e3); assert.equal(u.kpis.avgPerUserDayMs, 30 * 60e3);
  assert.equal(u.kpis.visits, 3);
  assert.equal(u.kpis.medianVisitMs, 20 * 60e3);
  assert.equal(u.kpis.mobileShare, 66.7, 'an hour of 90 minutes was on an iPhone');
  assert.equal(u.kpis.totalMs, 90 * 60e3);
  assert.deepEqual(Object.fromEntries(u.areas.map((a) => [a.area, a.ms])), { mines: 50 * 60e3, barn: 20 * 60e3, poker: 20 * 60e3 }); assert.equal(u.areas[0].area, 'mines');
  assert.equal(u.heat.time[3][0], 30 * 60e3, 'Wed 12a (Ann after midnight)');
  assert.equal(u.heat.time[2][23], 30 * 60e3, 'Tue 11p');
  // tracked foreground
  assert.equal(u.kpis.trackedMs, 10 * 60e3); assert.equal(u.kpis.pageViews, 4); assert.equal(u.kpis.trackedSessions, 1);
  const mines = u.routes.find((r) => r.route === '/mines');
  assert.deepEqual([mines.ms, mines.views, mines.users, mines.exits, mines.entries], [8 * 60e3, 2, 1, 1, 0]);
  assert.equal(u.routes.find((r) => r.route === '/').entries, 1);
  assert.equal(u.heat.tracked[3][0], 10 * 60e3);
});

test('engagement per day comes from the games own records', () => {
  const u = buildUsage(fixture(), { range: 7 });
  const s = (k) => u.engagement.find((x) => x.key === k);
  assert.equal(s('bj-hands').total, 2); assert.equal(s('bj-hands').users, 1);
  assert.equal(s('mine-shifts').total, 1, 'shift-start only, not shift-end');
  assert.equal(s('battle-bout').total, 1); assert.equal(s('battle-bout').users, 2);
  assert.equal(s('poker-actions').total, 2); assert.equal(s('poker-actions').users, 2);
  assert.equal(s('poker-hands').total, 1, 'one hand, however many lines');
  assert.equal(s('logins').total, 1);
  assert.equal(s('ledger-slot-spins').total, 7, "Ann's daily spin, Dec 10-16");
  assert.equal(s('ledger-store-purchases').total, 2, "Bob's shopping, Dec 10 and 11");
  assert.equal(s('bj-hands').byDay.length, 7);
});

test('retention cohorts, streaks and who has gone quiet', () => {
  const u = buildUsage(fixture(), { range: 'all' });
  // Ann: first Nov 1, back Nov 2? no. Bob: Dec 10, back Dec 11 (D1 yes), Dec 17 not yet due. Cy: Nov 20, D1 yes, D7 yes (Nov 27).
  assert.deepEqual(u.retention.overall.d1, { n: 2, of: 3, pct: 66.7 });
  assert.deepEqual(u.retention.overall.d7, { n: 1, of: 2, pct: 50 }, "Bob's day 7 (Dec 17) hasn't happened");
  assert.deepEqual(u.retention.overall.d30, { n: 1, of: 1, pct: 100 }, 'only Ann is 30 days in, and she played Dec 1');
  assert.equal(u.retention.overall.w1.n, 1);
  const bobWeek = u.retention.cohorts.find((c) => c.week === '2026-12-07');
  assert.equal(bobWeek.size, 1); assert.equal(bobWeek.d1.pct, 100); assert.equal(bobWeek.d7.of, 0);
  const ann = u.people.find((p) => p.id === 'ann');
  assert.equal(ann.streak, 16); assert.equal(ann.bestStreak, 16); assert.equal(ann.activeDaysAll, 16);
  assert.equal(ann.topArea, 'mines'); assert.equal(ann.mobileShare, 100);
  assert.deepEqual(u.quiet.map((x) => [x.id, x.daysSince]), [['cy', 19]]);
  assert.equal(u.from, '2026-11-01', "'all' starts at the first sign of anyone");
});

test('hiding admins removes them everywhere; the drill-down covers one player', () => {
  const u = buildUsage(fixture(), { range: 7, exclude: new Set(['ann']) });
  assert.equal(u.kpis.totalUsers, 2); assert.equal(u.kpis.dauToday, 1);
  assert.ok(!u.people.some((p) => p.id === 'ann'));
  assert.equal(u.engagement.find((x) => x.key === 'poker-actions').total, 1);
  assert.equal(u.kpis.trackedMs, 0);
  const d = usagePlayer(fixture(), 'ann', { range: 7 });
  assert.equal(d.person.name, 'Ann'); assert.equal(d.daily.length, 7);
  assert.equal(d.daily.at(-1).trackedMs, 10 * 60e3); assert.equal(d.daily.at(-1).active, true);
  assert.equal(d.routes[0].route, '/mines');
  assert.ok(d.engagement.some((x) => x.key === 'bj-hands'));
  assert.equal(usagePlayer(fixture(), 'nobody', { range: 7 }), null);
});

test('the meter counts only a visible, recently touched tab, and batches every 30 s', () => {
  let t = 1_000_000; const sent = []; let ids = 0;
  const m = createMeter({ now: () => t, send: (b, beacon) => sent.push({ ...b, beacon }), newId: () => 'sid' + (++ids) });
  m.view('/mines');
  for (let i = 0; i < 4; i++) { t += TICK_MS; m.tick(true); } // 20 s of play
  t += TICK_MS; m.tick(false); // hidden: no time
  m.view('/t/ABCD');
  assert.equal(sent.length, 0);
  t += TICK_MS; m.tick(true); // 30 s since start: one batch
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].items, [{ r: '/mines', v: 1, ms: 20000 }, { r: '/t', v: 1, ms: 5000 }]);
  // idle: nobody touched it for longer than IDLE_MS
  t += IDLE_MS; m.tick(true); m.flush(false);
  assert.equal(sent.length, 1, 'nothing to send while idle');
  m.input(); t += TICK_MS; m.tick(true); m.view('/admin'); t += TICK_MS; m.tick(true);
  const b = m.flush(true);
  assert.deepEqual(b.items, [{ r: '/t', v: 0, ms: TICK_MS }], 'the back office itself is never counted');
  assert.equal(sent.at(-1).beacon, true);
  // a long break starts a new session id
  m.view('/'); t += NEW_SESSION_MS + 1; m.resume(); t += TICK_MS; m.tick(true); m.flush(false);
  assert.equal(sent.at(-1).sid, 'sid2');
  // a long gap between ticks (a sleeping laptop) can't add more than two ticks
  t += 3600e3; m.input(); m.tick(true); // the tick ships it (30 s since the last send)
  const big = sent.at(-1);
  assert.equal(big.sid, 'sid3', 'an hour away is a new session too');
  assert.ok(big.items[0].ms <= 2 * TICK_MS);
  assert.ok(SEND_MS === 30e3);
});

test('UsageLog caps forged or replayed beats, rolls up per day, and writes only its own monthly file', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'players.json'), '{}');
  let t = NOW;
  const store = new Store(dir);
  const before = fs.readdirSync(dir).sort();
  const log = new UsageLog({ store, now: () => t, saveMs: 1e9 });
  const p = { id: 'ann' };
  assert.equal(log.beat(null, { sid: 'abcdef', items: [{ r: '/', v: 1 }] }), false, 'signed out: nothing');
  assert.equal(log.beat(p, { sid: 'x', items: [{ r: '/', v: 1 }] }), false, 'bad session id');
  assert.equal(log.beat(p, { sid: 'abcdef', items: [{ r: '/admin', v: 1, ms: 1000 }] }), false, 'back office ignored');
  // first beat claims 10 hours: capped at FIRST_BEAT_MS
  assert.equal(log.beat(p, { sid: 'abcdef', items: [{ r: '/mines', v: 1, ms: 10 * HOUR }, { r: '/', v: 1, ms: 0 }] }, IPHONE), true);
  let rec = log.days()['2026-12-16'].ann;
  assert.equal(rec.ms, FIRST_BEAT_MS); assert.equal(rec.v, 2); assert.equal(rec.mm, FIRST_BEAT_MS);
  // 30 s later a beat claiming 5 minutes gets 40 s (30 s + 10 s grace)
  t += 30e3;
  log.beat(p, { sid: 'abcdef', items: [{ r: '/t/ABCD', v: 1, ms: MAX_BEAT_MS }] }, IPHONE);
  rec = log.days()['2026-12-16'].ann;
  assert.equal(rec.r['/t'][0], 40e3);
  assert.equal(rec.s.length, 1); assert.equal(rec.s[0].in, '/mines'); assert.equal(rec.s[0].out, '/t'); assert.equal(rec.s[0].v, 3);
  assert.equal(rec.h[12], FIRST_BEAT_MS + 40e3, 'noon Denver');
  // a second tab is its own session
  log.beat(p, { sid: 'tab2-xyz', items: [{ r: '/barn', v: 1, ms: 5000 }] }, WIN);
  assert.equal(log.days()['2026-12-16'].ann.s.length, 2);
  // made-up tab ids don't mint time: 20 fresh tabs at once share the player's one bucket
  const beforeSpam = log.days()['2026-12-16'].ann.ms;
  for (let i = 0; i < 20; i++) log.beat(p, { sid: 'spam-' + i + '-xx', items: [{ r: '/barn', v: 0, ms: MAX_BEAT_MS }] }, WIN);
  assert.ok(log.days()['2026-12-16'].ann.ms - beforeSpam <= FIRST_BEAT_MS, 'at most one bucket of credit');
  log.flush();
  const after = fs.readdirSync(dir).sort();
  assert.deepEqual(after.filter((f) => !before.includes(f)), ['usage-2026-12.json'], 'one new file, nothing else touched');
  assert.equal(fs.readFileSync(path.join(dir, 'players.json'), 'utf8'), '{}');
  // reload from disk
  const again = new UsageLog({ store: new Store(dir), now: () => t, saveMs: 1e9 });
  assert.equal(again.days()['2026-12-16'].ann.ms, log.days()['2026-12-16'].ann.ms);
  assert.ok(again.since);
  // retention: months past the window go, everything else stays
  fs.writeFileSync(path.join(dir, 'usage-2025-01.json'), JSON.stringify({ v: 1, since: 1, days: {} }));
  fs.writeFileSync(path.join(dir, 'usage-2026-07.json'), JSON.stringify({ v: 1, since: 1, days: {} }));
  fs.writeFileSync(path.join(dir, 'usage-2026-06.json'), JSON.stringify({ v: 1, since: 1, days: {} }));
  fs.writeFileSync(path.join(dir, 'usage-notes.json'), '{}');
  const trimmed = new UsageLog({ store: new Store(dir), now: () => t, saveMs: 1e9 }); // default: Dec and the five months before
  const left = fs.readdirSync(dir);
  assert.ok(!left.includes('usage-2025-01.json')); assert.ok(!left.includes('usage-2026-06.json')); assert.ok(left.includes('usage-2026-07.json')); assert.ok(left.includes('usage-2026-12.json')); assert.ok(left.includes('usage-notes.json')); assert.ok(left.includes('players.json'));
  for (const l of [log, again, trimmed]) clearInterval(l.timer);
});

test('engagementByDay ignores excluded players and out-of-range days', () => {
  const f = fixture();
  const days = ['2026-12-16'];
  const s = engagementByDay(f, { keep: (id) => id === 'bob', days, inRange: (d) => d === '2026-12-16' });
  assert.deepEqual(s.map((x) => [x.key, x.total]).sort(), [['battle-bout', 1], ['logins', 1], ['mine-shifts', 1], ['poker-actions', 1], ['poker-hands', 1]]);
});

const OWNER = '11111111-1111-4111-8111-111111111111';
const ownerSeed = () => ({ [OWNER]: { id: OWNER, name: 'Tyler', createdAt: 1, kind: 'dev', google: { sub: 'dev:tyler@example.com', email: 'tyler@example.com' }, bankroll: 1000, txns: [{ t: 1000, type: 'start', amount: 1000, note: 'Starting bankroll', balance: 1000 }] } });
function agent(base, ua = WIN) {
  let cookie = '';
  const call = async (method, url, body) => {
    const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', 'user-agent': ua, ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* empty */ }
    return { status: r.status, body: json };
  };
  return { get: (u) => call('GET', u), post: (u, b) => call('POST', u, b || {}) };
}

test('over HTTP: the beat is fire-and-forget, the metrics are owner-only, and money files are untouched', async (t) => {
  const dataDir = tmp();
  fs.writeFileSync(path.join(dataDir, 'players.json'), JSON.stringify(ownerSeed()));
  const { app, shutdown } = createApp({ dataDir, devLogin: true, env: { BJ_TICK_MS: '0', ADMIN_PLAYER_IDS: OWNER }, snapshots: false, marketSources: [] });
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  t.after(async () => { shutdown(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const anon = agent(base);
  assert.equal((await anon.post('/api/usage/beat', { sid: 'abcdef12', items: [{ r: '/', v: 1, ms: 5000 }] })).status, 204);
  assert.equal((await anon.get('/api/admin/usage-metrics')).status, 403);
  const other = agent(base, IPHONE);
  await other.post('/auth/dev', { email: 'connor@example.com', name: 'Connor' });
  const ledgerBefore = fs.existsSync(path.join(dataDir, 'ledger.jsonl')) ? fs.readFileSync(path.join(dataDir, 'ledger.jsonl'), 'utf8') : '';
  const bankBefore = (await other.get('/api/me')).body.bankroll;
  assert.equal((await other.post('/api/usage/beat', { sid: 'abcdef12', items: [{ r: '/mines', v: 1, ms: 20000 }] })).status, 204);
  assert.equal((await other.post('/api/usage/beat', { sid: 5, items: 'nope' })).status, 204);
  assert.equal((await other.get('/api/admin/usage-metrics')).status, 403);
  assert.equal((await other.get('/api/admin/usage-metrics/players/' + OWNER)).status, 403);
  assert.equal((await other.get('/api/me')).body.bankroll, bankBefore, 'no money moved');
  const ledgerAfter = fs.existsSync(path.join(dataDir, 'ledger.jsonl')) ? fs.readFileSync(path.join(dataDir, 'ledger.jsonl'), 'utf8') : '';
  assert.equal(ledgerAfter, ledgerBefore, 'the ledger is untouched by beats');
  const owner = agent(base);
  await owner.post('/auth/dev', { email: 'tyler@example.com', name: 'Tyler' });
  const r = await owner.get('/api/admin/usage-metrics?range=7');
  assert.equal(r.status, 200);
  assert.equal(r.body.kpis.pageViews, 1); assert.equal(r.body.kpis.trackedMs, 20000);
  assert.equal(r.body.routes[0].route, '/mines');
  assert.equal(r.body.daily.length >= 1, true);
  const hidden = await owner.get('/api/admin/usage-metrics?range=all&ex=1');
  assert.equal(hidden.body.excluded, 1); assert.ok(!hidden.body.people.some((p) => p.id === OWNER));
  const connor = r.body.people.find((p) => p.name === 'Connor');
  const d = await owner.get('/api/admin/usage-metrics/players/' + connor.id + '?range=30');
  assert.equal(d.status, 200); assert.equal(d.body.routes[0].route, '/mines');
  assert.equal((await owner.get('/api/admin/usage-metrics/players/nope')).status, 404);
  assert.equal((await owner.get('/api/admin/usage-metrics?range=bogus')).body.range, 30);
});
