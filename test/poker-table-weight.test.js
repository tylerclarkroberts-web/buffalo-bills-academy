// Closed Hold'em tables shrink on disk after two weeks without changing a single lifetime number, and live table views
// send only the log lines a page has not seen yet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { PokerBoard } from '../server/pokerBoard.js';
import { mergeLog, logCursor } from '../client/src/table/replay.js';

const DAY = 24 * 3600e3;
async function boot(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poker-weight-'));
  const clock = { now: Date.now() };
  const { app, service, shutdown } = createApp({ dataDir, env: {}, now: () => clock.now });
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => {
    shutdown(); server.closeAllConnections?.(); await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const client = (token) => {
    const call = async (method, url, body) => {
      const res = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
      return { status: res.status, body: await res.json() };
    };
    return { get: (url) => call('GET', url), post: (url, body = {}) => call('POST', url, body), patch: (url, body = {}) => call('PATCH', url, body) };
  };
  const anon = client();
  const player = async (name) => { const { body } = await anon.post('/players', { name }); return { ...body, api: client(body.token) }; };
  return { dataDir, service, clock, anon, player };
}
const settings = { buyIn: 100, smallBlind: 1, bigBlind: 2, maxPlayers: 2, nextHandDelaySeconds: 0 };

/** A two-player table with a few hands played (the big blind wins each one when the other folds). */
async function playedTable(s, host, pal, name, hands = 6) {
  const { body: { code } } = await host.api.post('/tables', { name, settings });
  assert.equal((await pal.api.post(`/tables/${code}/join`)).status, 200);
  assert.equal((await host.api.post(`/tables/${code}/start`)).status, 200);
  for (let i = 0; i < hands; i++) {
    let tb = s.service.getTable(code);
    if (!tb.hand) { s.service.runDue(); tb = s.service.getTable(code); }
    const who = tb.seats[tb.hand.toAct].playerId === host.id ? host : pal;
    const res = await who.api.post(`/tables/${code}/action`, { type: 'fold', handNumber: tb.hand.number });
    assert.equal(res.status, 200, JSON.stringify(res.body));
  }
  return code;
}
const numbers = async (s, ...ps) => ({
  profiles: await Promise.all(ps.map(async (p) => {
    const { poker } = (await p.api.get('/profile')).body;
    return { lifetimeNet: poker.lifetimeNet, gamesPlayed: poker.gamesPlayed, games: poker.games };
  })),
  publicProfiles: await Promise.all(ps.map(async (p) => (await s.anon.get(`/players/${p.id}/profile`)).body.poker)),
  leaderboard: (await s.anon.get('/leaderboard?sort=poker')).body,
  board: (await s.anon.get('/poker/board')).body,
  nets: new PokerBoard({ store: s.service.store, now: s.service.now }).nets(),
});

test('closed tables older than two weeks keep their ledger and seats but drop replay frames, and no lifetime number moves', async (t) => {
  const s = await boot(t);
  const host = await s.player('Host'); const pal = await s.player('Pal');
  const old = await playedTable(s, host, pal, 'Old closed');
  await pal.api.post(`/tables/${old}/leave`);
  assert.equal((await host.api.post(`/tables/${old}/close`)).body.status, 'closed');
  s.clock.now += 10 * DAY;
  const recent = await playedTable(s, host, pal, 'Recently closed');
  assert.equal((await host.api.post(`/tables/${recent}/close`)).body.status, 'closed');
  const open = await playedTable(s, host, pal, 'Still open'); // stacks still on it
  s.clock.now += 5 * DAY; // old: closed 15 days ago; recent and open: 5 days

  const file = (code) => path.join(s.dataDir, 'tables', `${code}.json`);
  const disk = (code) => JSON.parse(fs.readFileSync(file(code), 'utf8'));
  const before = { numbers: await numbers(s, host, pal), size: fs.statSync(file(old)).size, old: disk(old), recent: fs.readFileSync(file(recent), 'utf8'), open: fs.readFileSync(file(open), 'utf8') };
  assert.ok(before.old.log.some((e) => e.frame), 'a played table logs frames');

  assert.equal(s.service.slimClosedTables(), 1);
  const after = disk(old);
  assert.ok(fs.statSync(file(old)).size < before.size / 2, `${before.size} -> ${fs.statSync(file(old)).size}`);
  assert.ok(after.log.length <= 50 && after.log.length > 0);
  assert.ok(after.log.every((e) => !e.frame && !e.ev && typeof e.text === 'string' && Number.isInteger(e.seq)));
  assert.equal(after.log.at(-1).text, 'The host closed the table');
  const { log: _a, ...restAfter } = after; const { log: _b, ...restBefore } = before.old;
  assert.deepEqual(restAfter, restBefore, 'ledger, seats, version and everything but the log are untouched');
  assert.equal(fs.readFileSync(file(recent), 'utf8'), before.recent, 'a table closed under two weeks ago is untouched');
  assert.equal(fs.readFileSync(file(open), 'utf8'), before.open, 'an open table is untouched');
  assert.deepEqual(s.service.getTable(old), after, 'memory matches disk');

  assert.deepEqual(await numbers(s, host, pal), before.numbers, 'profiles, leaderboard and poker titles read the same');
  assert.equal(s.service.slimClosedTables(), 0, 'slimming twice changes nothing');
  const page = (await host.api.get(`/tables/${old}`)).body;
  assert.equal(page.status, 'closed'); assert.equal(page.log.length, after.log.length);
});

test('a view asked ?since=<seq> carries only newer log lines, and the page stitches them back into the full log', async (t) => {
  const s = await boot(t);
  const host = await s.player('Host'); const pal = await s.player('Pal');
  const code = await playedTable(s, host, pal, 'Live', 2);
  const full = (await host.api.get(`/tables/${code}`)).body;
  assert.equal(full.logSince, undefined);
  const cursor = logCursor(full.log);
  const same = (await host.api.get(`/tables/${code}?since=${cursor}`)).body;
  assert.deepEqual(same.log, []); assert.equal(same.logSince, cursor);
  assert.deepEqual(mergeLog(full.log, same).log, full.log);

  const tb = s.service.getTable(code);
  const who = tb.seats[tb.hand.toAct].playerId === host.id ? host : pal;
  const acted = (await who.api.post(`/tables/${code}/action?since=${cursor}`, { type: 'call', handNumber: tb.hand.number })).body;
  assert.ok(acted.log.length > 0 && acted.log.every((e) => e.seq > cursor), 'an action answers with the new lines only');
  const now = (await host.api.get(`/tables/${code}`)).body;
  const delta = (await host.api.get(`/tables/${code}?since=${cursor}`)).body;
  assert.ok(JSON.stringify(delta).length < JSON.stringify(now).length / 2);
  assert.deepEqual(mergeLog(full.log, delta).log, now.log);

  // A cursor the server can't honour (ahead of its log, or junk) gets the whole log.
  for (const q of [cursor + 999, -1, 'x', 1.5]) {
    const v = (await host.api.get(`/tables/${code}?since=${q}`)).body;
    assert.equal(v.logSince, undefined, String(q)); assert.deepEqual(v.log, now.log);
  }
});

test('mergeLog drops lines the server has let go of and keeps the last 300', () => {
  const line = (seq) => ({ seq, hand: 1, t: seq, text: `line ${seq}` });
  const held = Array.from({ length: 300 }, (_, i) => line(i + 1));
  const merged = mergeLog(held, { code: 'X', logSince: 300, logStart: 11, log: [line(301), line(302)] }).log;
  assert.equal(merged.length, 292);
  assert.deepEqual([merged[0].seq, merged.at(-1).seq], [11, 302]);
  const capped = mergeLog(held, { code: 'X', logSince: 300, logStart: 1, log: [line(301)] }).log;
  assert.deepEqual([capped.length, capped[0].seq], [300, 2]);
  const whole = { code: 'X', log: [line(5)] };
  assert.equal(mergeLog(held, whole), whole, 'a full view replaces the held log');
  assert.equal(logCursor([]), null); assert.equal(logCursor([{ text: 'old line' }, line(4)]), 4);
});

test('renaming a player updates closed tables on disk without bumping their version', async (t) => {
  const s = await boot(t);
  const host = await s.player('Host'); const pal = await s.player('Pal');
  const code = await playedTable(s, host, pal, 'Done', 1);
  await host.api.post(`/tables/${code}/close`);
  const version = s.service.getTable(code).version;
  assert.equal((await pal.api.patch('/me', { name: 'Pal Renamed' })).status, 200);
  const tb = JSON.parse(fs.readFileSync(path.join(s.dataDir, 'tables', `${code}.json`), 'utf8'));
  assert.equal(tb.ledger[pal.id].name, 'Pal Renamed');
  assert.equal(tb.version, version);
});
