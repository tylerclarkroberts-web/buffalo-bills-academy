import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { Store } from '../server/store.js';
import { MATCH } from '../server/elhalo/rules.js';

async function boot(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poker-public-'));
  const { app, service, shutdown, elhalo } = createApp({ dataDir, env: {}, marketSources: {}, snapshots: false });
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
    return { get: (url) => call('GET', url), post: (url, body = {}) => call('POST', url, body) };
  };
  const anon = client();
  const player = async (name) => { const { body } = await anon.post('/players', { name }); return { ...body, api: client(body.token) }; };
  return { dataDir, service, elhalo, anon, player };
}
const settings = { buyIn: 100, smallBlind: 1, bigBlind: 2, maxPlayers: 3 };
async function table(host, name, extra = {}) {
  const res = await host.api.post('/tables', { name, settings, ...extra });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.code;
}

test('visibility defaults private, rejects invalid choices, and persists without publishing legacy tables', async (t) => {
  const s = await boot(t); const host = await s.player('Host'); const viewer = await s.player('Viewer');
  const hidden = await table(host, 'Invite only');
  const listed = await table(host, 'Open room', { visibility: 'public' });
  const legacy = await table(host, 'Older room');
  delete s.service.getTable(legacy).visibility;
  s.service.store.saveTable(s.service.getTable(legacy));
  const before = s.service.store.allTables().length;
  const bank = (await host.api.get('/me')).body.bankroll;
  for (const visibility of [null, '', 'PUBLIC', true, {}, ['public']]) {
    assert.equal((await host.api.post('/tables', { settings, visibility })).status, 400);
  }
  assert.equal((await host.api.post('/tables', { settings, visibility: 'public', bots: { count: 1 } })).status, 400);
  assert.equal(s.service.store.allTables().length, before, 'invalid creation writes no tables');
  assert.equal((await host.api.get('/me')).body.bankroll, bank, 'invalid creation charges no buy-in');
  const disk = new Store(s.dataDir);
  assert.equal(disk.getTable(hidden).visibility, 'private');
  assert.equal(disk.getTable(listed).visibility, 'public');
  assert.equal(disk.getTable(legacy).visibility, undefined);
  assert.equal((await s.anon.get(`/tables/${legacy}`)).body.visibility, 'private');
  assert.deepEqual((await viewer.api.get('/public-tables')).body.map((x) => x.code), [listed]);
  assert.equal((await host.api.get('/my-tables')).body.find((x) => x.code === hidden).visibility, 'private');
  assert.equal((await host.api.get(`/tables/${listed}`)).body.visibility, 'public');
  assert.equal((await viewer.api.post(`/tables/${hidden}/join`)).status, 200, 'private tables still accept invite-link joins');
});

test('public directory is an authenticated safe summary of joinable human tables', async (t) => {
  const s = await boot(t); const host = await s.player('Tyler'); const pal = await s.player('Pal'); const viewer = await s.player('Viewer');
  const open = await table(host, 'Friday Night', { visibility: 'public', settings: { ...settings, maxPlayers: 2 } });
  const playing = await table(host, 'In progress', { visibility: 'public' });
  await pal.api.post(`/tables/${playing}/join`); await host.api.post(`/tables/${playing}/start`);
  await table(host, 'Hidden room');
  const full = await table(host, 'Full room', { visibility: 'public', settings: { ...settings, maxPlayers: 2 } });
  await pal.api.post(`/tables/${full}/join`);
  const closed = await table(host, 'Closed room', { visibility: 'public' });
  await host.api.post(`/tables/${closed}/close`);
  const bot = await table(host, 'Practice', { bots: { count: 1 } });
  assert.equal(s.service.getTable(bot).visibility, 'private');
  s.service.getTable(bot).visibility = 'public'; // Even an old/malformed bot record cannot enter discovery.
  const departed = await s.player('Departed');
  const abandoned = await table(departed, 'Abandoned lobby', { visibility: 'public' });
  assert.equal((await departed.api.post(`/tables/${abandoned}/leave`)).status, 200);
  s.service.forgetPlayer(departed.id);
  assert.equal((await s.anon.get('/public-tables')).status, 401);
  const rows = (await viewer.api.get('/public-tables')).body;
  assert.ok(!rows.some((x) => x.code === abandoned), 'a lobby with a deleted host cannot be started');
  assert.deepEqual(rows.map((x) => x.code).sort(), [open, playing].sort());
  const row = rows.find((x) => x.code === open);
  assert.deepEqual(Object.keys(row).sort(), ['code', 'name', 'hostName', 'players', 'maxPlayers', 'buyIn', 'smallBlind', 'bigBlind', 'turnSeconds', 'status', 'createdAt', 'game', 'openSeats'].sort());
  assert.equal(row.hostName, 'Tyler'); assert.equal(row.players, 1); assert.equal(row.maxPlayers, 2); assert.equal(row.buyIn, 100);
  assert.equal(rows.find((x) => x.code === playing).status, 'playing');
  assert.deepEqual((await host.api.get('/public-tables')).body, [], 'already seated tables stay under Your tables');
  const joined = await viewer.api.post(`/tables/${playing}/join`);
  assert.equal(joined.status, 200);
  assert.equal(joined.body.seats.find((x) => x?.playerId === viewer.id).waiting, true, 'joiners wait for the next hand');
  assert.deepEqual((await viewer.api.get('/public-tables')).body.map((x) => x.code), [open]);
  assert.equal((await viewer.api.post(`/tables/${open}/join`)).status, 200);
  const raced = await pal.api.post(`/tables/${open}/join`);
  assert.equal(raced.status, 400); assert.match(raced.body.error, /full/i, 'capacity is checked again at join');
});

test('other profiles hide private names and links but retain lifetime totals and game counts', async (t) => {
  const s = await boot(t); const host = await s.player('Host'); const pal = await s.player('Pal');
  const hidden = await table(host, 'Secret Saturday', { settings: { ...settings, maxPlayers: 2 } });
  const listed = await table(host, 'Public Friday', { visibility: 'public' });
  const legacy = await table(host, 'Legacy secret');
  delete s.service.getTable(legacy).visibility;
  await pal.api.post(`/tables/${hidden}/join`); await host.api.post(`/tables/${hidden}/start`);
  const tb = s.service.getTable(hidden);
  const actor = tb.seats[tb.hand.toAct].playerId === host.id ? host : pal;
  assert.equal((await actor.api.post(`/tables/${hidden}/action`, { type: 'fold', handNumber: tb.hand.number })).status, 200);
  const self = (await host.api.get('/profile')).body;
  assert.equal(self.poker.games.length, 3); assert.equal(self.poker.gamesPlayed, 3);
  assert.notEqual(self.poker.lifetimeNet, 0, 'a private game contributes to lifetime net');
  assert.equal((await host.api.get(`/players/${host.id}/profile`)).body.poker.games.length, 3);
  for (const reader of [s.anon, pal.api]) {
    const profile = (await reader.get(`/players/${host.id}/profile`)).body;
    assert.deepEqual(profile.poker.games.map((x) => x.code), [listed]);
    assert.equal(profile.poker.gamesPlayed, 3);
    assert.equal(profile.poker.lifetimeNet, self.poker.lifetimeNet);
    const serialized = JSON.stringify(profile);
    for (const privateValue of [hidden, legacy, 'Secret Saturday', 'Legacy secret']) assert.ok(!serialized.includes(privateValue), privateValue);
  }
});


test('open games lists available public and known private seats in games the viewer has not joined', async (t) => {
  const s = await boot(t); const host = await s.player('Host'); const guest = await s.player('Guest'); const stranger = await s.player('Stranger');
  const listed = await table(host, 'Public game', { visibility: 'public', settings: { ...settings, maxPlayers: 2 } });
  const privatePoker = await table(host, 'Old private game');
  delete s.service.getTable(privatePoker).visibility;
  const closed = await table(host, 'Closed game', { visibility: 'public' });
  await host.api.post('/tables/' + closed + '/close');
  await table(host, 'Solo game', { bots: { count: 1 } });
  const definitions = [
    ['bj', '/bj', { name: 'House table', settings: { house: 'player', buyIn: 200, minBet: 5, bots: 0 } }],
    ['scum', '/scum', { name: 'Scum table', settings: { bots: 0, maxSeats: 4 } }],
    ['bichos', '/bichos', { name: 'Bichos match', mode: 'friends', theme: 'minas' }],
    ['colonia', '/colonia', { name: 'Colonia match', mode: 'friends' }],
  ];
  const known = [['holdem', '/t/' + privatePoker, '/tables/' + privatePoker, privatePoker]];
  for (const [game, path, body] of definitions) {
    const created = await host.api.post(path + '/tables', body);
    assert.equal(created.status, 200, JSON.stringify(created.body));
    const { code } = created.body;
    known.push([game, path + '/' + code, path + '/tables/' + code, code]);
  }
  const rows = async (p) => (await p.api.get('/open-games')).body.tables;
  assert.equal((await s.anon.get('/open-games')).status, 401);
  assert.deepEqual((await rows(stranger)).map((r) => r.code), [listed]);
  assert.equal((await s.anon.get(known[0][2])).status, 200, 'anonymous readers with the link still see poker');
  assert.deepEqual((await rows(guest)).map((r) => r.code), [listed], 'anonymous opens do not confer access on another account');
  assert.deepEqual(await rows(host), [], 'current players and the human blackjack house see none of their games');
  for (const [game, path, apiPath, code] of known) {
    assert.equal((await guest.api.get(apiPath)).status, 200);
    assert.ok((await rows(guest)).some((r) => r.game === game && r.path === path && r.code === code && !r.seated && r.private && r.seats > 0));
  }
  assert.equal(new Store(s.dataDir).players[guest.id].openGameInvites.length, known.length);
  assert.deepEqual((await rows(stranger)).map((r) => r.code), [listed], 'an opened invite is private to the reader');
  assert.equal((await guest.api.post('/tables/' + privatePoker + '/join')).status, 200);
  assert.ok(!(await rows(guest)).some((r) => r.code === privatePoker), 'joining hides a game even with a seat still open');
  assert.equal((await guest.api.post('/tables/' + privatePoker + '/leave')).status, 200);
  assert.ok((await rows(guest)).some((r) => r.code === privatePoker && r.seats === 2), 'leaving shows the available seat again');
  assert.equal((await guest.api.post('/tables/' + listed + '/join')).status, 200);
  assert.ok(!(await rows(stranger)).some((r) => r.code === listed), 'full table drops out for outsiders too');
  await guest.api.post('/tables/' + listed + '/leave');
  assert.ok((await rows(stranger)).some((r) => r.code === listed && r.seats === 1 && !r.private));
  for (const [game, , apiPath, code] of known.filter(([g]) => ['bichos', 'colonia'].includes(g))) {
    assert.equal((await host.api.post(apiPath + '/start', { cpu: 1 })).status, 200, game);
    assert.ok(!(await rows(guest)).some((r) => r.code === code), 'started grid games no longer take new players');
  }
});

test('open games respects the Party gate and shows targeted Barn and live canyon openings', async (t) => {
  const s = await boot(t); const host = await s.player('Host'); const guest = await s.player('Guest'); const stranger = await s.player('Stranger');
  s.service.partyOk.can = (p) => [host.id, guest.id].includes(p?.id);
  const made = await host.api.post('/party/tables', { rounds: 6, cpu: 3 });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const now = s.service.now();
  s.service.barn.doc.playerChallenges.push({ id: 'bench-challenge', from: host.id, to: guest.id, at: now, expiresAt: now + 10000 });
  s.elhalo.match.join(host.id, { name: 'Host', nowMs: now });
  const rows = async (p) => (await p.api.get('/open-games')).body.tables;
  const seen = await rows(guest);
  assert.equal(seen[0].code, 'bench-challenge', 'directed invite is listed first');
  assert.equal(seen[0].path, '/barn?room=ring');
  assert.ok(seen.some((r) => r.game === 'party' && r.code === made.body.code && r.seats === 3));
  assert.ok(seen.some((r) => r.game === 'elhalo' && r.path === '/elhalo' && r.seats === MATCH.maxPlayers - 1));
  assert.deepEqual((await rows(stranger)).map((r) => r.game), ['elhalo']);
  assert.deepEqual(await rows(host), [], 'the host is already in the Party and canyon and sent the challenge');
  s.service.barn.doc.playerChallenges[0].expiresAt = now;
  s.elhalo.match.leave(host.id);
  assert.deepEqual((await rows(guest)).map((r) => r.game), ['party']);
  assert.equal((await guest.api.post('/party/tables/' + made.body.code + '/join')).status, 200);
  assert.deepEqual(await rows(guest), [], 'joining the Party hides it while CPU seats can still be replaced');
  s.elhalo.match.join(host.id, { name: 'Host', nowMs: now });
  s.elhalo.match.join(guest.id, { name: 'Guest', nowMs: now });
  s.elhalo.match.setOnline(guest.id, false);
  assert.deepEqual(await rows(guest), [], 'a disconnected player is still in the canyon');
  s.elhalo.match.leave(guest.id);
  assert.deepEqual((await rows(guest)).map((r) => r.game), ['elhalo'], 'leaving the canyon makes it available again');
});

test('host converts a private table to public: authorized, one way, idempotent, listed at once', async (t) => {
  const s = await boot(t); const host = await s.player('Host'); const pal = await s.player('Pal'); const viewer = await s.player('Viewer');
  const code = await table(host, 'Invite only', { settings: { ...settings, maxPlayers: 4 } });
  const url = `/tables/${code}/visibility`;
  assert.deepEqual((await viewer.api.get('/public-tables')).body, [], 'private tables are unlisted');
  assert.equal((await pal.api.post(url, { visibility: 'public' })).status, 403, 'a non-host cannot publish (even a seated player)');
  await pal.api.post(`/tables/${code}/join`);
  assert.equal((await pal.api.post(url, { visibility: 'public' })).status, 403);
  assert.equal((await s.anon.post(url, { visibility: 'public' })).status, 401);
  assert.equal((await host.api.post(`/tables/NOPE99/visibility`, { visibility: 'public' })).status, 404);
  for (const visibility of [undefined, 'private', 'PUBLIC', true, null]) assert.equal((await host.api.post(url, { visibility })).status, 400, String(visibility));
  assert.equal(s.service.getTable(code).visibility, 'private', 'rejected calls change nothing');
  const bank = (await host.api.get('/me')).body.bankroll;
  const version = s.service.getTable(code).version;
  const res = await host.api.post(url, { visibility: 'public' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.visibility, 'public');
  assert.ok(s.service.getTable(code).version > version);
  assert.equal((await host.api.get('/me')).body.bankroll, bank, 'publishing never touches bankrolls');
  assert.equal(new Store(s.dataDir).getTable(code).visibility, 'public', 'persists to disk');
  assert.equal((await viewer.api.get(`/tables/${code}`)).body.visibility, 'public');
  const rows = (await viewer.api.get('/public-tables')).body;
  assert.deepEqual(rows.map((x) => x.code), [code], 'listed straight away');
  assert.equal(rows[0].openSeats, 2);
  const again = s.service.getTable(code);
  const v2 = again.version; const logLen = again.log.length;
  const twice = await host.api.post(url, { visibility: 'public' });
  assert.equal(twice.status, 200); assert.equal(twice.body.visibility, 'public');
  assert.equal(s.service.getTable(code).version, v2, 'already public: no new version');
  assert.equal(s.service.getTable(code).log.length, logLen, 'already public: no new log line');
  assert.equal((await host.api.post(url, { visibility: 'private' })).status, 400, 'one way only');
  assert.equal(s.service.getTable(code).visibility, 'public');
  assert.equal((await pal.api.post(url, { visibility: 'public' })).status, 403, 'non-host still rejected once public');
});

test('making a table public is refused for closed and bot tables, and works mid-hand', async (t) => {
  const s = await boot(t); const host = await s.player('Host'); const pal = await s.player('Pal'); const viewer = await s.player('Viewer');
  const closed = await table(host, 'Closing', { settings: { ...settings, maxPlayers: 4 } });
  await host.api.post(`/tables/${closed}/close`);
  const closedTry = await host.api.post(`/tables/${closed}/visibility`, { visibility: 'public' });
  assert.equal(closedTry.status, 400); assert.match(closedTry.body.error, /closed/i);
  assert.equal(s.service.getTable(closed).visibility, 'private');
  const bots = await host.api.post('/tables', { settings, bots: { count: 1 } });
  const botTry = await host.api.post(`/tables/${bots.body.code}/visibility`, { visibility: 'public' });
  assert.equal(botTry.status, 400); assert.match(botTry.body.error, /bot/i);
  assert.deepEqual((await viewer.api.get('/public-tables')).body, []);
  const live = await table(host, 'Underway', { settings: { ...settings, maxPlayers: 4 } });
  await pal.api.post(`/tables/${live}/join`); await host.api.post(`/tables/${live}/start`);
  const hand = s.service.getTable(live).hand;
  assert.equal((await host.api.post(`/tables/${live}/visibility`, { visibility: 'public' })).status, 200);
  assert.equal(s.service.getTable(live).hand.number, hand.number, 'the hand in progress is untouched');
  const row = (await viewer.api.get('/public-tables')).body.find((x) => x.code === live);
  assert.equal(row.status, 'playing'); assert.equal(row.openSeats, 2);
});

test('public directory lists waiting and in-progress tables with an open seat, and only those', async (t) => {
  const s = await boot(t); const host = await s.player('Host'); const pal = await s.player('Pal'); const third = await s.player('Third'); const viewer = await s.player('Viewer');
  const nine = { ...settings, maxPlayers: 9 };
  const waiting = await table(host, 'Waiting room', { visibility: 'public', settings: nine });
  const underway = await table(host, 'Underway', { visibility: 'public', settings: nine });
  await pal.api.post(`/tables/${underway}/join`); await host.api.post(`/tables/${underway}/start`);
  const lateJoin = await third.api.post(`/tables/${underway}/join`);
  assert.equal(lateJoin.status, 200);
  const sat = lateJoin.body.seats.find((x) => x?.playerId === third.id);
  assert.equal(sat.waiting, true, 'a late joiner sits in from the next hand');
  assert.equal(lateJoin.body.hand.number, 1, 'the running hand is not disturbed');
  const fullPlaying = await table(host, 'Full and playing', { visibility: 'public', settings: { ...settings, maxPlayers: 2 } });
  await pal.api.post(`/tables/${fullPlaying}/join`); await host.api.post(`/tables/${fullPlaying}/start`);
  await table(host, 'Private underway', { settings: nine });
  const ended = await table(host, 'Ended', { visibility: 'public', settings: nine });
  await host.api.post(`/tables/${ended}/close`);
  const rows = (await viewer.api.get('/public-tables')).body;
  assert.deepEqual(rows.map((x) => x.code).sort(), [waiting, underway].sort(), 'waiting + in progress with a seat; not full, private or closed');
  const live = rows.find((x) => x.code === underway);
  assert.deepEqual([live.status, live.game, live.players, live.maxPlayers, live.openSeats], ['playing', 'holdem', 3, 9, 6]);
  const wait = rows.find((x) => x.code === waiting);
  assert.deepEqual([wait.status, wait.game, wait.players, wait.openSeats], ['lobby', 'holdem', 1, 8]);
  // A seat that opens mid-game (someone leaves) puts a full public table back on the list once their hand ends.
  await pal.api.post(`/tables/${fullPlaying}/leave`);
  let tb = s.service.getTable(fullPlaying);
  if (tb.hand) {
    assert.ok(!(await viewer.api.get('/public-tables')).body.some((x) => x.code === fullPlaying), 'the leaving seat is held until the hand ends');
    const actor = tb.seats[tb.hand.toAct]?.playerId === host.id ? host : pal;
    await actor.api.post(`/tables/${fullPlaying}/action`, { type: 'fold', handNumber: tb.hand.number });
    tb = s.service.getTable(fullPlaying);
  }
  assert.equal(tb.seats.filter(Boolean).length, 1, 'the leaver is out of the seat');
  const relisted = (await viewer.api.get('/public-tables')).body.find((x) => x.code === fullPlaying);
  assert.ok(relisted, 'freed seat relists the in-progress table'); assert.equal(relisted.openSeats, 1);
});
