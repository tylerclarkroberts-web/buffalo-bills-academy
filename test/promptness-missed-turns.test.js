// Promptness streak by missed turns: turn-clock timeouts on human tables count; voluntary actions and bot tables do not.
// Slack wanted posters are retired and can never be re-enabled by saved /data state.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';

const mstNoon = (y, m, d) => Date.UTC(y, m - 1, d, 19, 0, 0);

async function boot(t, { dataDir, clock, env = {}, slackFetch } = {}) {
  dataDir ||= fs.mkdtempSync(path.join(os.tmpdir(), 'bba-missed-'));
  const b = createApp({
    dataDir, now: () => clock.t, devLogin: true,
    env: { PROMPTNESS_TICK_MS: '0', BJ_TICK_MS: '0', SCUM_TICK_MS: '0', PARTY_TICK_MS: '0', BICHOS_TICK_MS: '0', COLONIA_TICK_MS: '0', ...env },
    slackFetch, slackRetryMs: 1, slackSendRetryMs: [],
  });
  const server = await new Promise((r) => { const s = b.app.listen(0, '127.0.0.1', () => r(s)); });
  t.after(async () => {
    await b.service.wanted?.idle?.();
    b.shutdown(); server.closeAllConnections?.(); await new Promise((r) => server.close(r));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const post = async (player, route, body = {}) => {
    const res = await fetch(base + route, { method: 'POST', headers: { 'content-type': 'application/json', ...(player ? { authorization: 'Bearer ' + player.token } : {}) }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => null);
    return { status: res.status, body: json };
  };
  const player = async (name) => {
    const p = (await post(null, '/players', { name })).body;
    b.service.accounts.change(b.service.getPlayer(p.id), 30000, 'test', 'Synthetic test funds');
    return p;
  };
  return { ...b, dataDir, post, player, base };
}

function mockSlack() {
  const m = { uploads: [], posts: [], calls: [] };
  m.fetch = async (url, init) => {
    if (String(url).includes('https://files.example/upload')) return { ok: true, status: 200, json: async () => ({ ok: true }) };
    const method = new URL(url).pathname.replace('/api/', '');
    m.calls.push(method);
    const res = (json) => ({ status: 200, ok: true, json: async () => json });
    if (method === 'conversations.list') return res({ ok: true, channels: [{ id: 'CACADEMY99', name: 'academy' }], response_metadata: { next_cursor: '' } });
    if (method === 'files.getUploadURLExternal') return res({ ok: true, upload_url: 'https://files.example/upload', file_id: 'F1' });
    if (method === 'files.completeUploadExternal') { m.uploads.push(method); return res({ ok: true, files: [{ id: 'F1' }] }); }
    if (method === 'chat.postMessage') { m.posts.push(JSON.parse(init.body)); return res({ ok: true, ts: '1' }); }
    if (method === 'users.lookupByEmail') return res({ ok: false, error: 'users_not_found' });
    return res({ ok: false, error: 'unknown_method' });
  };
  return m;
}

test('Slack wanted posters never post, even with saved /data state enabled: true, a queued poster, and the admin toggle on', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-wanted-live-'));
  fs.writeFileSync(path.join(dataDir, 'wanted-posters.json'), JSON.stringify({
    enabled: true, channel: '#academy', players: {}, lastPostedAt: 0,
    queue: [{ id: 'ann-live', count: 8, queuedAt: 1 }],
  }));
  const slack = mockSlack();
  const clock = { t: mstNoon(2026, 12, 20) };
  const b = await boot(t, { dataDir, clock, env: { SLACK_BOT_TOKEN: 'xoxb-test-not-real', SLACK_ACADEMY_CHANNEL: '#academy', SLACK_WANTED_POSTERS: '1' }, slackFetch: slack.fetch });
  const ann = { id: 'ann-live', name: 'Ann Wait', createdAt: 1, bankroll: 5000, txns: [] };
  const bob = { id: 'bob-live', name: 'Bob Pal', createdAt: 1, bankroll: 5000, txns: [] };
  b.service.store.players[ann.id] = ann; b.service.store.players[bob.id] = bob; b.service.store.savePlayers();
  for (let i = 0; i < 8; i++) {
    b.service.store.saveTable({
      code: 'WL' + i + 'XXX', name: 'Wait ' + i, status: 'open', hostId: bob.id,
      settings: { turnSeconds: 100, maxPlayers: 3, smallBlind: 1, bigBlind: 2, buyIn: 200 },
      seats: [{ playerId: ann.id, sittingOut: false, name: 'Ann' }, { playerId: bob.id, sittingOut: false, name: 'Bob' }],
      hand: { toAct: 0, deadline: clock.t + 80_000, startedAt: clock.t - 10_000 },
    });
  }
  const w = b.service.wanted;
  assert.equal(w.state.enabled, true, 'live state still loads as enabled: true');
  assert.equal(w.enabled, false, 'but posters are retired');
  assert.equal(w.status().retired, true);
  w.setConfig({ enabled: true });
  w.scan();
  w.flush(clock.t);
  await w.post(ann, 8, clock.t);
  await w.idle();
  assert.equal(slack.uploads.length, 0);
  assert.equal(slack.posts.filter((p) => /WANTED/.test(p.text || '')).length, 0);
  assert.deepEqual(w.state.queue, [], 'stale queued posters are dropped, never sent');
  assert.equal(b.promptnessBonus.status(ann).missedToday, false, 'no wanted-poster side effect on the streak');
});

test("Hold'em: a human whose turn clock runs out on a human table is marked missed today and loses the streak at midnight; voluntary folds do not count", async (t) => {
  const clock = { t: mstNoon(2026, 12, 20) };
  const b = await boot(t, { clock });
  const ann = await b.player('Ann'), bob = await b.player('Bob'), cal = await b.player('Cal');
  const mk = async (host, pal) => {
    const { code } = (await b.post(host, '/tables', { name: 'T', settings: { buyIn: 100, smallBlind: 1, bigBlind: 2, turnSeconds: 3600 } })).body;
    assert.equal((await b.post(pal, '/tables/' + code + '/join')).status, 200);
    assert.equal((await b.post(host, '/tables/' + code + '/start')).status, 200);
    return code;
  };
  const c1 = await mk(ann, bob);
  // Voluntary fold by whoever is to act: not a missed turn.
  let tb = b.service.getTable(c1);
  const actorId = tb.seats[tb.hand.toAct].playerId;
  const actor = [ann, bob].find((p) => p.id === actorId);
  assert.equal((await b.post(actor, '/tables/' + c1 + '/action', { type: 'fold' })).status, 200);
  const pb = b.promptnessBonus;
  assert.equal(pb.missedTurnOn(ann.id), false);
  assert.equal(pb.missedTurnOn(bob.id), false);

  // Next hand, let the clock run out on whoever is to act.
  clock.t += 60_000; b.service.runDue();
  tb = b.service.getTable(c1);
  if (!tb.hand) { clock.t += 60_000; b.service.runDue(); tb = b.service.getTable(c1); }
  assert.ok(tb.hand, 'a hand is in progress');
  const lateId = tb.seats[tb.hand.toAct].playerId;
  clock.t = tb.hand.deadline + 1000;
  b.service.runDue();
  assert.equal(pb.missedTurnOn(lateId), true, 'clock expiry marks the late player');
  const otherId = lateId === ann.id ? bob.id : ann.id;
  assert.equal(pb.missedTurnOn(otherId), false);
  const rows = pb.doc.dailyMissed[Object.keys(pb.doc.dailyMissed)[0]][lateId];
  assert.equal(rows[0].game, 'holdem');
  assert.equal(rows[0].tableId, c1);

  // Bot table timeout does not count.
  const botRes = await b.post(cal, '/tables', { name: 'Bots', bots: 2, settings: { buyIn: 100, smallBlind: 1, bigBlind: 2, turnSeconds: 3600, bots: 2 } });
  if (botRes.status === 200) {
    const bc = botRes.body.code;
    await b.post(cal, '/tables/' + bc + '/start');
    const bt = b.service.getTable(bc);
    if (bt?.hand) { clock.t = Math.max(clock.t, bt.hand.deadline + 1000); b.service.runDue(); }
  }
  assert.equal(pb.missedTurnOn(cal.id), false, 'bot table timeouts never count');
});

test('Scum: a human play-clock timeout on a human table does not count for the poker-only Promptness streak', async (t) => {
  const clock = { t: mstNoon(2026, 12, 20) };
  const b = await boot(t, { clock });
  const ann = await b.player('Ann'), bob = await b.player('Bob'), cal = await b.player('Cal'), dee = await b.player('Dee');
  const scum = b.scum;
  const human = (p) => b.service.getPlayer(p.id);
  const created = scum.create(human(ann), { name: 'Scum', settings: { turnSec: 600, maxSeats: 4, bots: 0 } });
  const code = created.code || created.table?.code;
  for (const p of [bob, cal]) scum.join ? scum.join(human(p), code) : scum.sit(human(p), code);
  scum.start(human(ann), code);
  scum.tick?.();
  const tb = scum.doc.tables[code];
  // Move through any exchange phase by letting clocks run.
  let guard = 0;
  while (tb.round && tb.round.phase !== 'play' && guard++ < 5) { clock.t += 601_000; scum.tick(); }
  assert.equal(tb.round.phase, 'play');
  const seat = tb.round.turn;
  const pid = tb.seats[seat].id;
  const before = Object.values(b.service.store.players).filter((p) => b.promptnessBonus.missedTurnOn(p.id)).length;
  clock.t = tb.round.deadline + 1000;
  scum.tick();
  assert.ok(pid, 'a scum seat timed out');
  assert.equal(b.promptnessBonus.missedTurnOn(pid), false, 'scum timeout does not count for ' + pid);
  assert.equal(Object.values(b.service.store.players).filter((p) => b.promptnessBonus.missedTurnOn(p.id)).length, before);
  assert.equal(b.promptnessBonus.status(b.service.getPlayer(pid)).missedToday, false);

  const withBot = scum.create(human(dee), { name: 'Scum bots', settings: { turnSec: 600, maxSeats: 4, bots: 1 } });
  const bc = withBot.code || withBot.table?.code;
  scum.join(human(ann), bc);
  scum.start(human(dee), bc);
  for (let i = 0; i < 12; i++) { clock.t += 601_000; scum.tick(); }
  assert.equal(b.promptnessBonus.missedTurnOn(dee.id), false, 'bot table never counts');
});
