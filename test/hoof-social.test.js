import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { Store } from '../server/store.js';
import { HoofSocial, feedHandsOfTable, HOOF_SOCIAL_LIVE, FEED_WINDOW_MS, FEED_KEEP_MS, rankScore } from '../server/hoofSocial.js';

// Hoof Social (server/hoofSocial.js): big Hold'em wins and losses from the last 24 hours, with reactions and comments.

const P = { ann: 'p-ann', bo: 'p-bo', cy: 'p-cy' };
const NAME = { [P.ann]: 'Ann', [P.bo]: 'Bo', [P.cy]: 'Cy' };
const NOW = 1_800_000_000_000;
const H = 3600 * 1000;

/**
 * A finished hand on a table log. acts: [seat, action, amount, allIn?]. shown: {seat: cards} shown at showdown.
 * voluntary: {seat: cards} shown by choice after a fold win.
 */
function handLines(n, { at, seats = [0, 1, 2], acts, winners, board = ['As', 'Kd', '7c', '2h', '9s'], shown = {}, voluntary = {}, fold = false, pots = null, start = true }) {
  const frame = (lastHand = null) => ({ seats: seats.map((s) => ({ seat: s, playerId: ['p-ann', 'p-bo', 'p-cy'][s], name: NAME[['p-ann', 'p-bo', 'p-cy'][s]] })), hand: null, lastHand });
  const lines = [];
  let seq = n * 100;
  const push = (text, ev, fr = frame()) => lines.push({ t: at - 1000, hand: n, seq: ++seq, text, ...(ev ? { ev } : {}), frame: fr });
  if (start) push(`--- Hand #${n} --- Ann has the button`, { k: 'hand', button: 0 });
  for (const [seat, a, amt, allIn] of acts) push('act', { k: 'act', seat, a, amt, allIn: !!allIn });
  const result = {
    number: n, board, endedAt: at,
    winners: winners.map(([seat, amount]) => ({ seat, playerId: ['p-ann', 'p-bo', 'p-cy'][seat], name: NAME[['p-ann', 'p-bo', 'p-cy'][seat]], amount })),
    shown: Object.fromEntries([...Object.entries(shown), ...Object.entries(voluntary)].map(([s, cards]) => [s, { playerId: ['p-ann', 'p-bo', 'p-cy'][+s], name: NAME[['p-ann', 'p-bo', 'p-cy'][+s]], cards, hand: null, voluntary: !!voluntary[s] }])),
    ...(pots ? { pots } : {}),
  };
  for (const [s, cards] of Object.entries(shown)) push('shows', { k: 'reveal', number: n, seat: +s, playerId: ['p-ann', 'p-bo', 'p-cy'][+s], cards });
  for (const [s, cards] of Object.entries(voluntary)) push('shows voluntarily', { k: 'reveal', number: n, seat: +s, playerId: ['p-ann', 'p-bo', 'p-cy'][+s], cards, voluntary: true });
  if (fold) push(`${result.winners[0].name} wins 1 (everyone else folded)`, { k: 'win', wins: [] });
  else push('Pot pushed', { k: 'win', wins: [], showdown: true }, frame(result));
  if (fold) lines.push({ t: at, hand: n, seq: ++seq, text: 'after', frame: frame(result) });
  return lines;
}

function table(code, hands, extra = {}) {
  return {
    id: code, code, name: `Table ${code}`, hostId: P.ann, settings: { buyIn: 2000, bigBlind: 20 }, status: 'playing', createdAt: 1, version: 1,
    seats: [], buttonSeat: 0, handNumber: 99, hand: null, lastHand: null,
    ledger: Object.fromEntries(Object.entries(NAME).map(([id, name]) => [id, { name, buyIn: 2000, cashOut: 0 }])),
    log: hands.flat(), visibility: 'public', ...extra,
  };
}

// Ann puts in 1500, Bo 1500, Cy 100: contested pot 3100.
const bigShowdown = (n, at, extra = {}) => handLines(n, {
  at, acts: [[0, 'post', 10], [1, 'post', 20], [2, 'call', 20], [0, 'raise', 1490], [1, 'call', 1480], [2, 'call', 80]],
  winners: [[0, 3100]], shown: { 0: ['Ah', 'Ad'], 1: ['Kc', 'Kh'] }, ...extra,
});

function fixture({ tables = [], live } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-hoof-'));
  fs.mkdirSync(path.join(dir, 'tables'));
  const players = Object.fromEntries(Object.entries(NAME).map(([id, name]) => [id, { id, name, kind: 'google', google: { email: `${name}@example.com` }, bankroll: 5000, createdAt: 1 }]));
  fs.writeFileSync(path.join(dir, 'players.json'), JSON.stringify(players));
  for (const t of tables) fs.writeFileSync(path.join(dir, 'tables', `${t.code}.json`), JSON.stringify(t));
  const store = new Store(dir);
  const feed = new HoofSocial({ store, now: () => NOW, ...(live === undefined ? {} : { live }) });
  return { dir, store, feed };
}

test('gate is a code constant, on by default', () => {
  assert.equal(HOOF_SOCIAL_LIVE, true);
});

test('selection: contested pot must be strictly over $1,000', () => {
  // Exactly $1,000 contested: Ann 500, Bo 500.
  const exact = handLines(1, { at: NOW - H, acts: [[0, 'raise', 500], [1, 'call', 500]], winners: [[0, 1000]], shown: { 0: ['Ah', 'Ad'], 1: ['Kc', 'Kh'] } });
  const over = handLines(2, { at: NOW - H, acts: [[0, 'raise', 501], [1, 'call', 501]], winners: [[0, 1002]], shown: { 0: ['Ah', 'Ad'], 1: ['Kc', 'Kh'] } });
  const { feed } = fixture({ tables: [table('AAAAAA', [exact, over])] });
  const ids = feed.feed(P.cy).items.map((i) => i.id);
  assert.deepEqual(ids, ['AAAAAA:2']);
  assert.equal(feed.feed(P.cy).items[0].pot, 1002);
});

test('selection: only hands from the last 24 hours', () => {
  const recent = bigShowdown(1, NOW - 24 * H + 60_000);
  const old = bigShowdown(2, NOW - 24 * H - 60_000);
  const middle = bigShowdown(3, NOW - 12 * H);
  const boundary = bigShowdown(4, NOW - 24 * H);
  const { feed } = fixture({ tables: [table('BBBBBB', [recent, old, middle, boundary])] });
  const view = feed.feed(P.cy);
  assert.deepEqual(view.items.map((i) => i.id), ['BBBBBB:3', 'BBBBBB:1']);
  assert.equal(FEED_WINDOW_MS, 24 * H);
  assert.equal(view.windowHours, 24);
  assert.ok(FEED_KEEP_MS >= FEED_WINDOW_MS);
});

test('ranking: pot size counts, and recency halves the weight every 12 hours', () => {
  const at = (hours, pot = 3100) => ({ at: NOW - hours * H, pot });
  assert.equal(rankScore(at(0), NOW), 3100);
  assert.equal(rankScore(at(12), NOW), 1550);
  assert.equal(rankScore(at(24), NOW), 775);
  assert.equal(rankScore(at(-1), NOW), 3100);
  assert.ok(rankScore(at(23, 8500), NOW) < rankScore(at(5, 4000), NOW));
  assert.ok(rankScore(at(20, 12000), NOW) > rankScore(at(1, 1500), NOW));

  const older = bigShowdown(1, NOW - 20 * H);
  const newer = bigShowdown(2, NOW - 2 * H);
  const { feed } = fixture({ tables: [table('RANKAA', [older, newer])] });
  assert.deepEqual(feed.feed(P.cy).items.map((i) => i.id), ['RANKAA:2', 'RANKAA:1']);
});

test('page subtitle: last 24 hours, from the server or as the initial fallback', () => {
  const jsx = fs.readFileSync(new URL('../client/src/HoofSocial.jsx', import.meta.url), 'utf8');
  assert.ok(jsx.includes("Big Hold'em wins and losses · last {d?.windowHours || 24} hours"));
});

test('selection: private tables and tourneys are included, bot practice is excluded', () => {
  const { feed } = fixture({ tables: [
    table('PRIVAA', [bigShowdown(1, NOW - H)], { visibility: 'private' }),
    table('LEGACY', [bigShowdown(1, NOW - H)], { visibility: undefined }),
    table('TOURNA', [bigShowdown(1, NOW - H)], { tourney: 'baron' }),
    table('BOTSAA', [bigShowdown(1, NOW - H)], { bots: { count: 1 }, visibility: 'private' }),
    table('PUBLIC', [bigShowdown(1, NOW - H)]),
  ] });
  const items = feed.feed(P.cy).items;
  assert.deepEqual(items.map((i) => i.id).sort(), ['LEGACY:1', 'PRIVAA:1', 'PUBLIC:1', 'TOURNA:1']);
  assert.equal(items.find((i) => i.id === 'PRIVAA:1').kind, 'private');
  assert.equal(items.find((i) => i.id === 'PRIVAA:1').table, 'Private table');
  assert.equal(items.find((i) => i.id === 'TOURNA:1').kind, 'tourney');
});

test('cards: only showdown cards, never mucked or voluntarily shown cards', () => {
  const showdown = bigShowdown(1, NOW - H); // Cy folded and never showed
  const foldWin = handLines(2, { at: NOW - H, acts: [[0, 'raise', 1500], [1, 'call', 1500]], winners: [[0, 3000]], voluntary: { 0: ['2c', '2d'] }, fold: true });
  const { feed } = fixture({ tables: [table('CARDSA', [showdown, foldWin])] });
  const items = Object.fromEntries(feed.feed(P.cy).items.map((i) => [i.id, i]));
  const sd = items['CARDSA:1'];
  assert.deepEqual(sd.win.cards, ['Ah', 'Ad']);
  assert.deepEqual(sd.loss.cards, ['Kc', 'Kh']);
  assert.equal(sd.win.name, 'Ann');
  assert.equal(sd.loss.name, 'Bo');
  const fw = items['CARDSA:2'];
  assert.ok(fw.tags.includes('fold win'));
  assert.equal(fw.win.cards, null);
  assert.equal(fw.loss.cards, null);
  const stored = JSON.stringify(feed.doc.hands);
  assert.ok(!stored.includes('2c'), 'voluntary show is not stored');
  // The raw reader agrees.
  const raw = feedHandsOfTable(table('CARDSA', [foldWin]));
  assert.ok(raw[0].players.every((p) => !p.cards));
});

test('big winner and big loser use net chips, and the feed caps at 25', () => {
  const hands = [];
  for (let n = 1; n <= 30; n++) hands.push(bigShowdown(n, NOW - H));
  const { feed } = fixture({ tables: [table('CAPAAA', hands)] });
  const items = feed.feed(P.cy).items;
  assert.equal(items.length, 25);
  assert.equal(items[0].win.net, 1600);
  assert.equal(items[0].loss.net, -1500);
});

test('wording: covered is true only when the biggest loser lost the winner\'s whole net', () => {
  // Multi-way: Ann +1600, Bo -1500, Cy -100. Bo does not cover Ann's net.
  const multi = fixture({ tables: [table('MULTI1', [bigShowdown(1, NOW - H)])] });
  const m = multi.feed.feed(P.cy).items[0];
  assert.equal(m.win.net, 1600);
  assert.equal(m.loss.net, -1500);
  assert.equal(m.covered, false);
  assert.equal(m.loserCount, 2);
  // Heads-up: Ann puts in 1500 and wins the pot, Bo puts in 1500. Bo covers Ann's whole net.
  const hu = handLines(2, {
    at: NOW - H,
    seats: [0, 1],
    acts: [[0, 'post', 10], [1, 'post', 20], [0, 'raise', 1490], [1, 'call', 1480]],
    winners: [[0, 3000]],
    shown: { 0: ['Ah', 'Ad'], 1: ['Kc', 'Kh'] },
  });
  const heads = fixture({ tables: [table('HEADS1', [hu])] });
  const h = heads.feed.feed(P.cy).items[0];
  assert.ok(h.win && h.loss, 'heads-up hand has both sides');
  assert.equal(h.covered, true);
  assert.equal(h.loserCount, 1);
  assert.ok(-h.loss.net >= h.win.net - 0.005);
});

test('reactions: like and dislike toggle, are mutually exclusive, emoji toggle independently', () => {
  const { feed } = fixture({ tables: [table('REACTA', [bigShowdown(1, NOW - H)])] });
  const id = 'REACTA:1';
  let r = feed.react(P.ann, id, 'like');
  assert.equal(r.likes, 1); assert.equal(r.mine, 'like');
  r = feed.react(P.ann, id, 'dislike');
  assert.equal(r.likes, 0); assert.equal(r.dislikes, 1); assert.equal(r.mine, 'dislike');
  r = feed.react(P.bo, id, 'dislike');
  assert.equal(r.dislikes, 2);
  r = feed.react(P.ann, id, 'dislike');
  assert.equal(r.dislikes, 1); assert.equal(r.mine, null);
  r = feed.emoji(P.ann, id, '🔥');
  assert.equal(r.emoji.find((e) => e.e === '🔥').count, 1);
  r = feed.emoji(P.ann, id, '😂');
  assert.equal(r.emoji.find((e) => e.e === '😂').count, 1);
  assert.equal(r.emoji.find((e) => e.e === '🔥').count, 1);
  r = feed.emoji(P.ann, id, '🔥');
  assert.equal(r.emoji.find((e) => e.e === '🔥').count, 0);
  assert.throws(() => feed.emoji(P.ann, id, '💩'), /Unknown emoji/);
  assert.throws(() => feed.react(null, id, 'like'), /sign in/);
  // survives a restart
  const again = new HoofSocial({ store: feed.store, now: () => NOW });
  const view = again.feed(P.bo).items[0].reactions;
  assert.equal(view.dislikes, 1); assert.equal(view.mine, 'dislike');
});

test('comments: 1-280 chars, one per 10 seconds, delete own or admin, persisted', () => {
  let now = NOW;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-hoof-'));
  fs.mkdirSync(path.join(dir, 'tables'));
  fs.writeFileSync(path.join(dir, 'players.json'), JSON.stringify(Object.fromEntries(Object.entries(NAME).map(([id, name]) => [id, { id, name, bankroll: 1 }]))));
  fs.writeFileSync(path.join(dir, 'tables', 'COMMAA.json'), JSON.stringify(table('COMMAA', [bigShowdown(1, NOW - H)])));
  const feed = new HoofSocial({ store: new Store(dir), now: () => now });
  const id = 'COMMAA:1';
  assert.throws(() => feed.comment(P.ann, id, '   '), /Write a comment/);
  assert.throws(() => feed.comment(P.ann, id, 'x'.repeat(281)), /280/);
  let list = feed.comment(P.ann, id, 'y'.repeat(280));
  assert.equal(list.length, 1);
  assert.throws(() => feed.comment(P.ann, id, 'too soon'), (e) => e.status === 429);
  now += 10_000;
  list = feed.comment(P.ann, id, '<b>bold</b> <script>x</script> https://example.com');
  assert.equal(list[1].text, '<b>bold</b> <script>x</script> https://example.com', 'stored as plain text; the client renders it as text');
  const annComment = list[0].id;
  assert.throws(() => feed.deleteComment(P.bo, id, annComment), (e) => e.status === 403);
  list = feed.deleteComment(P.bo, id, annComment, { admin: true });
  assert.equal(list.length, 1);
  list = feed.deleteComment(P.ann, id, list[0].id);
  assert.equal(list.length, 0);
  const again = new HoofSocial({ store: feed.store, now: () => now });
  assert.equal(again.feed(P.ann).items[0].comments.length, 0);
});

test('reactions and comments are pruned 7 days after the hand', () => {
  let now = NOW;
  const { feed, store } = fixture({ tables: [table('PRUNEA', [bigShowdown(1, NOW - H)])] });
  feed.now = () => now;
  feed.react(P.ann, 'PRUNEA:1', 'like');
  feed.comment(P.ann, 'PRUNEA:1', 'nice');
  now = NOW + 22 * H;
  const late = feed.feed(P.ann).items;
  assert.deepEqual(late.map((i) => i.id), ['PRUNEA:1']);
  assert.equal(late[0].comments.length, 1);
  now = NOW + 23 * H;
  assert.equal(feed.feed(P.ann).items.length, 0);
  assert.ok(feed.doc.hands['PRUNEA:1']);
  now = NOW + 6 * 24 * H;
  feed.feed(P.ann);
  assert.ok(feed.doc.reactions['PRUNEA:1']);
  now = NOW + 8 * 24 * H;
  feed.feed(P.ann);
  assert.equal(feed.doc.hands['PRUNEA:1'], undefined);
  assert.equal(feed.doc.reactions['PRUNEA:1'], undefined);
  assert.equal(feed.doc.comments['PRUNEA:1'], undefined);
  assert.ok(store.loadDoc('hoof-social', null));
});

async function serve(opts) {
  const { app, service, shutdown } = createApp({ devLogin: true, env: {}, ...opts });
  const server = app.listen(0); await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  return { base, service, close: async () => { shutdown?.(); await new Promise((r) => server.close(r)); } };
}
async function login(base, name) {
  const res = await fetch(base + '/players', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) });
  assert.equal(res.status, 200);
  const body = await res.json(); return { token: body.token, id: body.id };
}
const call = (who, method, url, body) => fetch(url, { method, headers: { 'content-type': 'application/json', ...(who ? { authorization: `Bearer ${who.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });

test('http: feed, reactions, comments, and admin delete', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-hoof-http-'));
  fs.mkdirSync(path.join(dir, 'tables'));
  fs.writeFileSync(path.join(dir, 'tables', 'HTTPAA.json'), JSON.stringify(table('HTTPAA', [bigShowdown(1, Date.now() - H)])));
  const s = await serve({ dataDir: dir });
  try {
    assert.equal((await call(null, 'GET', s.base + '/hoof-social')).status, 401);
    const ann = await login(s.base, 'Ann');
    const bo = await login(s.base, 'Bo');
    let d = await (await call(ann, 'GET', s.base + '/hoof-social')).json();
    assert.equal(d.items.length, 1);
    assert.equal((await (await call(null, 'GET', s.base + '/auth/config')).json()).hoofSocial, true);
    const r = await (await call(ann, 'POST', s.base + '/hoof-social/HTTPAA/1/react', { kind: 'like' })).json();
    assert.equal(r.likes, 1);
    const c = await call(ann, 'POST', s.base + '/hoof-social/HTTPAA/1/comments', { text: '<i>hi</i>' });
    assert.equal(c.status, 200);
    const list = await c.json();
    assert.equal(list[0].text, '<i>hi</i>');
    const del = await call(bo, 'DELETE', `${s.base}/hoof-social/HTTPAA/1/comments/${list[0].id}`);
    assert.equal(del.status, 403);
    d = await (await call(bo, 'GET', s.base + '/hoof-social')).json();
    assert.equal(d.items[0].comments.length, 1);
    assert.equal(d.items[0].reactions.likes, 1);
    assert.equal(d.items[0].reactions.mine, null);
  } finally { await s.close(); }
});

test('http: gate off returns 404 and stops recording', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-hoof-off-'));
  fs.mkdirSync(path.join(dir, 'tables'));
  fs.writeFileSync(path.join(dir, 'tables', 'OFFAAA.json'), JSON.stringify(table('OFFAAA', [bigShowdown(1, Date.now() - H)])));
  const s = await serve({ dataDir: dir });
  try {
    // Flip the live flag on the running instance: the same path the constant takes.
    s.service.hoofSocial.live = false;
    const ann = await login(s.base, 'Ann');
    assert.equal((await call(ann, 'GET', s.base + '/hoof-social')).status, 404);
    assert.equal((await call(ann, 'GET', s.base + '/hoof-social/events')).status, 404);
    assert.equal((await call(ann, 'POST', s.base + '/hoof-social/OFFAAA/1/react', { kind: 'like' })).status, 404);
    assert.equal((await call(ann, 'POST', s.base + '/hoof-social/OFFAAA/1/comments', { text: 'hi' })).status, 404);
  } finally { await s.close(); }
  const off = new HoofSocial({ store: new Store(dir), live: false });
  assert.equal(off.scanAll(), 0);
});

test('home module: compact tabbed feed below unchanged Up Now, with coarse-pointer hit areas', () => {
  const read = (f) => fs.readFileSync(new URL('../client/src/' + f, import.meta.url), 'utf8');
  const jsx = read('HoofSocial.jsx');
  const css = read('hoof-social.css');
  const mobile = read('MobileLobby.jsx');
  const home = read('Home.jsx');
  const compact = jsx.slice(jsx.indexOf('function CompactPost('), jsx.indexOf('/** One tweet-like post. */'));
  assert.ok(compact.includes('<Avatar p={author} size={28} />'));
  assert.ok(!compact.includes('hs-handle') && !compact.includes('hs-chips') && !compact.includes('💰'));
  assert.ok(jsx.includes("window.localStorage.setItem(HOME_TAB_KEY, next)"));
  assert.ok(jsx.includes("tabButton('hoof', 'Hoof Social')") && jsx.includes("tabButton('leaderboard', 'Leaderboard')"));
  assert.ok(css.includes('overscroll-behavior: contain'));
  assert.deepEqual([...css.matchAll(/@media[^{]+/g)].map((m) => m[0].trim()).filter((m, i, a) => a.indexOf(m) === i), ['@media (pointer: coarse)']);
  assert.ok(mobile.indexOf('<h2>Up Now') < mobile.indexOf('<HoofSocialModule'));
  assert.ok(home.includes('<HoofSocialModule leaderboard='));
  assert.equal(/(^|[},])\s*\.ml-(body|hd|empty|more|games-btn|list|u)\b[^,{]*\{/m.test(css.replace(/\.ml-body \.hs-embed/g, '')), false, 'Hoof Social does not restyle Up Now');
  const phone = read('mobile-lobby.css');
  assert.match(phone, /\.ml-hd h2 \{\s*font: 400 28px/);
});
