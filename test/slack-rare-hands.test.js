import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import * as G from '../server/engine/game.js';
import { SlackClient, SLACK_ALLOWED_POSTS } from '../server/slack.js';
import { SLACK_RARE_HAND_MIN_POT, SLACK_RARE_HAND_KIND, qualifyingSlackHand } from '../server/slackRareHands.js';

const CARDS = {
  fullHouse: { ann: ['Qh', 'Qs'], bo: ['2c', '3d'], board: ['Ts', '5s', 'Qd', 'Td', '9c'] },
  quads: { ann: ['Qh', 'Qs'], bo: ['2c', '3d'], board: ['Qd', 'Qc', '5s', 'Td', '9c'] },
  straightFlush: { ann: ['5h', '6h'], bo: ['2c', '3d'], board: ['7h', '8h', '9h', 'Kd', 'Ac'] },
  royal: { ann: ['Ah', 'Kh'], bo: ['2c', '3d'], board: ['Qh', 'Jh', 'Th', '5d', '9c'] },
  flush: { ann: ['Ah', '2h'], bo: ['2c', '3d'], board: ['5h', '8h', 'Kh', 'Td', '9c'] },
  pair: { ann: ['Ah', '2h'], bo: ['Kc', '3d'], board: ['5h', '8c', 'Ad', 'Td', '9s'] },
  split: { ann: ['2c', '3d'], bo: ['2d', '3c'], board: ['As', 'Ad', 'Ac', 'Kd', 'Ks'] },
};

function boot(t, { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-slack-rare-')), cleanup = true, down = false, channel = '#test-academy' } = {}) {
  const clock = { t: 1_800_000_000_000 };
  const calls = [];
  const slackFetch = async (url, init) => {
    const method = new URL(url).pathname.split('/api/')[1];
    calls.push({ method, body: init.body ? JSON.parse(init.body) : {} });
    if (down && method === 'chat.postMessage') throw new Error('offline');
    const body = method === 'users.lookupByEmail' ? { ok: true, user: { id: 'UANN' } } : { ok: true, channel: { id: 'D1' } };
    return { status: 200, json: async () => body };
  };
  const created = createApp({ dataDir: dir, devLogin: true, now: () => clock.t, snapshots: false, slackRetryMs: 1,
    env: { SLACK_BOT_TOKEN: 'xoxb-test-not-real', ...(channel ? { SLACK_ACADEMY_CHANNEL: channel } : {}) }, slackFetch });
  const { service } = created;
  for (const [id, name] of [['p-ann', 'Ann'], ['p-bo', 'Bo']]) {
    service.store.players[id] ||= { id, name, kind: 'google', google: { email: name.toLowerCase() + '@example.com' }, bankroll: 20000, createdAt: 1, stats: {} };
  }
  let stopped = false;
  const stop = () => { if (!stopped) { stopped = true; created.shutdown(); } };
  t.after(() => { stop(); if (cleanup) fs.rmSync(dir, { recursive: true, force: true }); });
  const posts = () => calls.filter((c) => c.method === 'chat.postMessage').map((c) => c.body);
  const idle = async () => { await service.slack.idle(); await service.slackRareHands.idle(); };
  let n = 0;
  async function play(kind, { pot = 3000, fold = false, visibility = 'public', bots = false, first = null, second = null } = {}) {
    const code = ('RARE' + (++n) + crypto.randomUUID().slice(0, 6)).toUpperCase();
    const ctx = service.ctx();
    const ann = service.store.players['p-ann'], bo = service.store.players['p-bo'];
    const table = G.createTable({ id: code, code, name: 'Porch <Game>', host: ann, settings: { buyIn: 10000, smallBlind: 1, bigBlind: 2, nextHandDelaySeconds: 3600 } }, ctx);
    G.joinTable(table, bo, undefined, ctx);
    table.visibility = visibility;
    if (bots) table.bots = { count: 1 };
    service.store.saveTable(table);
    const c = CARDS[kind];
    service.mutate(code, (d, x) => {
      if (first != null) d.seats[0].stack = first;
      if (second != null) d.seats[1].stack = second;
      G.startGame(d, ann.id, x);
      d.hand.players[0].hole = c.ann.slice();
      d.hand.players[1].hole = c.bo.slice();
      const used = new Set([...c.ann, ...c.bo, ...c.board]);
      const rest = d.hand.deck.filter((card) => !used.has(card));
      const burns = rest.splice(0, 3);
      // The engine takes cards from the end of the deck.
      d.hand.deck = [...rest, ...[burns[0], c.board[0], c.board[1], c.board[2], burns[1], c.board[3], burns[2], c.board[4]].reverse()];
    });
    let raised = false;
    for (let step = 0; step < 30; step++) {
      const d = service.store.getTable(code);
      if (!d.hand) break;
      const seat = d.hand.toAct;
      const l = G.legalActions(d, seat);
      let action;
      if (fold) action = { type: 'fold' };
      else if (first != null) action = seat === 0 && !raised ? { type: 'allin' } : l.canCheck ? { type: 'check' } : { type: 'call' };
      else if (!raised) action = { type: 'raise', amount: pot / 2 };
      else action = l.canCheck ? { type: 'check' } : { type: 'call' };
      raised = true;
      service.mutate(code, (dd, x) => G.act(dd, dd.seats[seat].playerId, action, x));
    }
    await idle();
    const done = service.store.getTable(code);
    assert.ok(done.lastHand, 'hand finished');
    return done;
  }
  return { ...created, dir, calls, posts, idle, play, clock, stop };
}

test('every rare hand with exactly a $3,000 pot posts once to the configured Academy channel', async (t) => {
  const s = boot(t);
  assert.equal(SLACK_RARE_HAND_MIN_POT, 3000);
  const kinds = [['fullHouse', 'Full House'], ['quads', 'Four of a Kind'], ['straightFlush', 'Straight Flush'], ['royal', 'Royal Flush']];
  for (const [kind, name] of kinds) {
    const before = s.posts().length;
    const d = await s.play(kind, { pot: 3000 });
    assert.equal(s.posts().length, before + 1, kind + ': ' + JSON.stringify(d.lastHand.pots));
    const p = s.posts().at(-1);
    assert.equal(p.channel, '#test-academy');
    assert.ok(p.text.includes('Ann'));
    assert.ok(p.text.includes('$3,000'));
    assert.ok(p.text.includes(name), p.text);
    assert.ok(p.text.includes('Porch &lt;Game&gt;'));
    assert.ok(p.text.includes('/t/' + d.code));
    s.service.onTableChanged(d, null);
    await s.idle();
    assert.equal(s.posts().length, before + 1, 'no duplicate');
  }
});

test('a rare hand under $3,000 does not post', async (t) => {
  const s = boot(t);
  const d = await s.play('fullHouse', { pot: 2998 });
  assert.equal(d.lastHand.pots[0].amount, 2998);
  await s.play('royal', { pot: 100 });
  assert.deepEqual(s.posts(), []);
});

test('a $3,000+ pot won by a flush, a pair or a fold does not post', async (t) => {
  const s = boot(t);
  await s.play('flush', { pot: 3000 });
  const d = await s.play('pair', { pot: 8000 });
  assert.equal(d.lastHand.pots[0].amount, 8000);
  const folded = await s.play('royal', { fold: true });
  assert.equal(folded.lastHand.winners[0].hand, null);
  assert.deepEqual(s.posts(), []);
  const foldWin = { winners: [{ seat: 0, name: 'Ann', hand: null }], pots: [{ amount: 9000, winners: [0] }] };
  assert.deepEqual(qualifyingSlackHand(foldWin), []);
  // A rare hand that won only a small pot doesn't count a larger side pot won by someone else.
  const side = { winners: [
    { seat: 0, name: 'Ann', hand: 'Four of a Kind, Queens' },
    { seat: 1, name: 'Bo', hand: 'Flush, Ace high' }],
    pots: [{ amount: 1000, winners: [0] }, { amount: 5000, winners: [1] }] };
  assert.deepEqual(qualifyingSlackHand(side), []);
});

test('uncalled bets and bot tables do not trigger posts; private tables expose no invite link', async (t) => {
  const s = boot(t);
  const d = await s.play('quads', { first: 4000, second: 1400 });
  assert.ok(d.lastHand.pots.some((p) => p.uncalled), JSON.stringify(d.lastHand.pots));
  assert.deepEqual(s.posts(), []);
  await s.play('royal', { pot: 4000, bots: true });
  assert.deepEqual(s.posts(), []);
  const priv = await s.play('royal', { pot: 4000, visibility: 'private' });
  assert.equal(s.posts().length, 1);
  assert.ok(!s.posts()[0].text.includes(priv.code));
});

test('split pots count the whole contested pot and send one post', async (t) => {
  const s = boot(t);
  await s.play('split', { pot: 2000 });
  assert.equal(s.posts().length, 0);
  const d = await s.play('split', { pot: 4000 });
  assert.equal(d.lastHand.winners.length, 2);
  assert.equal(s.posts().length, 1);
  assert.ok(s.posts()[0].text.includes('split the *$4,000* pot'), s.posts()[0].text);
});

test('hands finished before startup are not reposted after a restart', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-slack-rare-'));
  const a = boot(t, { dir, cleanup: false });
  const d = await a.play('royal', { pot: 3000 });
  assert.equal(a.posts().length, 1);
  a.stop();
  const b = boot(t, { dir, cleanup: false, channel: '' });
  t.after(() => { b.stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  b.service.onTableChanged(b.service.store.getTable(d.code), null);
  await b.idle();
  assert.deepEqual(b.posts(), []);
  await b.play('quads', { pot: 3200 });
  assert.equal(b.posts().length, 1);
  assert.equal(b.posts()[0].channel, '#buffalo-bills-academy');
});

test('slots, jackpots, mines, blackjack and other player events send nothing to Slack', async (t) => {
  const s = boot(t);
  const { service } = s;
  const ann = service.store.players['p-ann'];
  const eng = service.slotsEngagement;
  const spins = [
    { machine: 'tootin-weenies', bet: 5, win: 5000, x: 1000, grid: [] },
    { machine: 'tootin-weenies', bet: 5, win: 5000, x: 1000, grid: [], progressiveWin: { tier: 'grand', amount: 5000 } },
    { machine: 'hobbit-hole', bet: 5, win: 500, x: 100, grid: [], feature: 'cheapRent' },
  ];
  for (const spin of spins) {
    const r = eng.recordSpin(ann, spin);
    assert.equal(r.slackPosted, false);
    s.clock.t += 3600e3 * 2;
  }
  assert.equal(eng.maybePostSlack(ann, { machine: 'tootin-weenies', bet: 1, win: 25, x: 25, secretSymbol: { name: 'Secret', prize: 25 }, t: s.clock.t }), false);

  let observed = 0;
  const observe = s.alerts.observe.bind(s.alerts);
  s.alerts.observe = (...args) => { observed++; return observe(...args); };
  await s.play('pair', { pot: 100 });
  assert.ok(observed > 0, 'email and push observers still see poker turns');

  const server = s.app.listen(0);
  await new Promise((r) => server.once('listening', r));
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    const login = await fetch(base + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Miner', email: 'miner@example.com' }) });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const post = (p, body = {}) => fetch(base + p, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const start = await post('/api/mines/start', { rulesVersion: 2 });
    const started = await start.json();
    assert.equal(start.status, 200, JSON.stringify(started));
    const shiftId = started.shiftId || started.shift?.id || started.id;
    await post('/api/mines/quit', { shiftId });
  } finally { server.close(); }

  for (const kind of ['turn', 'reminder', 'bj-turn', 'bj-reminder', 'scum-turn', 'bichos-turn', 'colonia-turn', 'challenge', 'nudge', 'poke', 'mines', 'monorail', 'invite', 'new-player']) {
    const r = await service.slack.send(ann, { text: kind }, kind, null);
    assert.equal(r.error, 'slack_post_disabled');
  }
  const connected = await service.slack.connect(ann, 'ann@example.com');
  assert.equal(connected.source, 'manual');
  await assert.rejects(() => service.slack.test(ann), /Slack test messages are off/);
  await s.idle();
  assert.deepEqual(s.calls.filter((c) => c.method !== 'users.lookupByEmail'), []);
});

test('the central Slack sender drops every unlisted post, even when it bypasses the callers', async () => {
  const calls = [];
  const client = new SlackClient({ token: 'xoxb-test-not-real', fetchImpl: async (url, init) => {
    calls.push({ url, init }); return { status: 200, json: async () => ({ ok: true }) };
  } });
  assert.deepEqual([...SLACK_ALLOWED_POSTS], [SLACK_RARE_HAND_KIND]);
  const rare = (amount, hand = 'Royal Flush') => ({ winners: [{ seat: 0, name: 'Ann', hand }], pots: [{ amount, winners: [0] }] });
  for (const method of ['chat.postMessage', 'chat.postEphemeral', 'chat.scheduleMessage', 'chat.update', 'files.getUploadURLExternal', 'files.completeUploadExternal', 'conversations.open']) {
    assert.equal((await client.call(method, { channel: '#x', text: 'hi' })).error, 'slack_post_disabled');
  }
  await client.dm('U1', { text: 'hi' });
  await client.postChannel('#x', { text: 'hi' });
  await client.uploadImage({ channel: '#x', buffer: Buffer.from('x') });
  await client.postChannel('#x', { text: 'hi' }, { kind: 'slots', poker: rare(5000) });
  await client.postChannel('#x', { text: 'hi' }, { kind: SLACK_RARE_HAND_KIND, poker: rare(2999.99) });
  await client.postChannel('#x', { text: 'hi' }, { kind: SLACK_RARE_HAND_KIND, poker: rare(9000, 'Flush, Ace high') });
  assert.equal(calls.length, 0);
  assert.equal((await client.postChannel('#x', { text: 'rare' }, { kind: SLACK_RARE_HAND_KIND, poker: rare(3000) })).ok, true);
  assert.equal(calls.length, 1);
});

test('a Slack outage does not break a finished poker hand', async (t) => {
  const s = boot(t, { down: true });
  const warn = console.warn; console.warn = () => {};
  try {
    const d = await s.play('royal', { pot: 3000 });
    assert.equal(d.lastHand.winners[0].name, 'Ann');
  } finally { console.warn = warn; }
});
