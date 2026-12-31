// Lobby "Whose turn" panel and the send-your-bug Slack nudge, against a mocked Slack Web API.
// Nothing here talks to the real slack.com: every request goes to the in-process fetch stub below.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { pokeMessage, partnerOf, heldFor, NUDGE_COOLDOWN_MS } from '../server/whoseTurn.js';

const TOKEN = 'xoxb-test-not-real';
const USERS = { 'ann@x.test': 'UANN', 'bob@x.test': 'UBOB', 'cat@x.test': 'UCAT' }; // dan@x.test is not in the workspace

function mockSlack() {
  const m = { calls: [], dms: [] };
  m.fetch = async (url, init) => {
    const u = new URL(url); const method = u.pathname.replace('/api/', '');
    const body = init.body ? JSON.parse(init.body) : Object.fromEntries(u.searchParams);
    m.calls.push({ method, body, host: u.host });
    const res = (json) => ({ status: 200, json: async () => json });
    if (init.headers.authorization !== `Bearer ${TOKEN}`) return res({ ok: false, error: 'invalid_auth' });
    if (method === 'users.lookupByEmail') return USERS[body.email] ? res({ ok: true, user: { id: USERS[body.email], team_id: 'T1' } }) : res({ ok: false, error: 'users_not_found' });
    if (method === 'conversations.open') return res({ ok: true, channel: { id: `D${body.users}` } });
    if (method === 'chat.postMessage') { m.dms.push({ to: body.channel.slice(1), text: body.text, blocks: body.blocks }); return res({ ok: true, ts: '1' }); }
    return res({ ok: false, error: 'unknown_method' });
  };
  return m;
}

async function boot({ token = TOKEN } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-wt-'));
  const clock = { t: 1_800_000_000_000 };
  const slack = mockSlack();
  const origWarn = console.warn; console.warn = () => {};
  const { app, service, shutdown } = createApp({ dataDir: dir, devLogin: true, now: () => clock.t, env: token ? { SLACK_BOT_TOKEN: token, PUBLIC_URL: 'https://buffalobillsacademy.com' } : {}, slackFetch: slack.fetch, slackRetryMs: 1, snapshots: false });
  const server = app.listen(0); await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (c, m, p, b) => fetch(base + p, { method: m, headers: { ...(c ? { cookie: c } : {}), 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined })
    .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null), cookie: r.headers.get('set-cookie')?.split(';')[0] }));
  const login = async (name) => (await call(null, 'POST', '/auth/dev', { name, email: `${name.toLowerCase()}@x.test` })).cookie;
  const stop = () => { console.warn = origWarn; server.close(); shutdown(); fs.rmSync(dir, { recursive: true, force: true }); };
  const pokes = () => slack.dms.filter((d) => /to remind you it's your turn|says it's your turn/.test(d.text));
  return { clock, slack, service, call, login, stop, pokes, idle: () => service.slack.idle() };
}

async function table(s, c, names, name = 'Porch Game') {
  const [host, ...rest] = names;
  const tb = await s.call(c[host], 'POST', '/api/tables', { name, settings: { buyIn: 100, smallBlind: 1, bigBlind: 2, nextHandDelaySeconds: 0, turnSeconds: 86400 } });
  const code = tb.body.code || tb.body.table?.code;
  for (const n of rest) await s.call(c[n], 'POST', `/api/tables/${code}/join`);
  await s.call(c[host], 'POST', `/api/tables/${code}/start`);
  await s.idle();
  return code;
}
const actorName = (s, code) => { const t = s.service.store.getTable(code); return t.seats[t.hand.toAct].name.toLowerCase(); };
async function act(s, c, code) {
  const who = actorName(s, code);
  const v = await s.call(c[who], 'GET', `/api/tables/${code}`);
  await s.call(c[who], 'POST', `/api/tables/${code}/action`, { type: v.body.legal?.canCheck ? 'check' : 'call', handNumber: v.body.hand.number });
  await s.idle();
}
async function cookies(s, names) { const c = {}; for (const n of names) c[n.toLowerCase()] = await s.login(n); return c; }

const personOf = (v, id) => v.people.find((p) => p.id === id);
const idOf = async (s, c) => (await s.call(c, 'GET', '/api/me')).body.id;

test('GET /api/whose-turn: grouped by who is up, with a running total, the longest wait, You first and a crown', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = await cookies(s, ['Ann', 'Bob', 'Cat']);
  assert.equal((await s.call(null, 'GET', '/api/whose-turn')).status, 401);
  assert.deepEqual((await s.call(c.ann, 'GET', '/api/whose-turn')).body.people, [], 'no tables, nobody up');
  const code = await table(s, c, ['ann', 'bob', 'cat']);
  const up = actorName(s, code);
  s.clock.t += 2 * 3600e3;
  for (const n of ['ann', 'bob', 'cat']) {
    const v = (await s.call(c[n], 'GET', '/api/whose-turn')).body;
    assert.equal(v.people.length, 1);
    const [p] = v.people;
    assert.equal(p.name.toLowerCase(), up); assert.equal(p.you, n === up); assert.equal(p.count, 1); assert.ok(p.avatar);
    assert.equal(v.serverNow - p.since, 2 * 3600e3, 'longest wait');
    assert.deepEqual(p.tables.map((x) => [x.code, x.name, x.path, x.game]), [[code, 'Porch Game', `/t/${code}`, 'holdem']]);
    assert.equal(v.top, null, 'no crown with only one player up');
    if (n === up) assert.equal(p.nudge, undefined, 'no nudge on your own turn');
    else assert.deepEqual(p.nudge, { ok: false, why: 'off', tables: 0 });
  }
  assert.equal(s.slack.calls.length, 0, 'listing never calls Slack');
});

test('running total: the same player up at several tables is one row with the count; You sort first; crown on the most', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = await cookies(s, ['Ann', 'Bob', 'Cat']);
  const ids = { ann: await idOf(s, c.ann), bob: await idOf(s, c.bob), cat: await idOf(s, c.cat) };
  // three heads-up tables; make Bob up at two of them and Ann (the viewer) up at one
  const want = [['bob', 'One'], ['bob', 'Two'], ['ann', 'Three']];
  for (const [who, name] of want) {
    const code = await table(s, c, ['ann', who === 'ann' ? 'cat' : 'bob'], name);
    let g = 0; while (actorName(s, code) !== who && g++ < 6) await act(s, c, code);
    assert.equal(actorName(s, code), who);
    s.clock.t += 3600e3;
  }
  const v = (await s.call(c.ann, 'GET', '/api/whose-turn')).body;
  assert.deepEqual(v.people.map((p) => [p.id, p.count]), [[ids.ann, 1], [ids.bob, 2]], 'You first, then by games held up');
  assert.equal(v.top, ids.bob, 'Bob wears the crown');
  const bob = personOf(v, ids.bob);
  assert.deepEqual(bob.tables.map((x) => x.name), ['One', 'Two'], 'oldest wait first');
  assert.equal(bob.since, bob.tables[0].since);
  assert.deepEqual(bob.nudge, { ok: false, why: 'off', tables: 0 });
  const r = await s.call(c.ann, 'POST', '/api/whose-turn/nudge', { to: ids.bob });
  assert.equal(r.status, 503, JSON.stringify(r.body));
  assert.equal(s.pokes().length, 0);
  assert.equal(personOf((await s.call(c.bob, 'GET', '/api/whose-turn')).body, ids.bob).doorstep.others.length, 0);
});

test('nudge one table: manual Slack nudges are disabled and send nothing', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = await cookies(s, ['Ann', 'Bob', 'Cat']);
  const code = await table(s, c, ['ann', 'bob', 'cat']);
  const up = actorName(s, code);
  const sender = ['ann', 'bob', 'cat'].find((n) => n !== up);
  const upId = await idOf(s, c[up]);
  const before = s.pokes().length;
  s.clock.t += 3 * 3600e3;
  for (const body of [{ game: 'holdem', code }, { to: upId }]) {
    const r = await s.call(c[sender], 'POST', '/api/whose-turn/nudge', body);
    assert.equal(r.status, 503, JSON.stringify(r.body));
  }
  assert.equal((await s.call(c[up], 'POST', '/api/whose-turn/nudge', { game: 'holdem', code })).status, 400, 'not yourself');
  assert.equal((await s.call(c[sender], 'POST', '/api/whose-turn/nudge', { game: 'holdem', code, to: 'someone-else' })).status, 409, 'stale target');
  assert.equal(s.pokes().length, before);
  assert.deepEqual(s.service.store.loadDoc('turn-nudges', { pokes: {} }).pokes, {});
});

test('nudges: no player can send a Slack nudge, and none are saved', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = await cookies(s, ['Ann', 'Bob', 'Cat']);
  const code = await table(s, c, ['ann', 'bob', 'cat']);
  const up = actorName(s, code);
  const others = ['ann', 'bob', 'cat'].filter((n) => n !== up);
  for (const n of others) assert.equal((await s.call(c[n], 'POST', '/api/whose-turn/nudge', { game: 'holdem', code })).status, 503);
  assert.equal(s.pokes().length, 0);
  assert.deepEqual(s.service.store.loadDoc('turn-nudges', { pokes: {} }).pokes, {});
});

test('no Slack id: nudges stay disabled without looking up the player', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = await cookies(s, ['Ann', 'Dan']);
  const code = await table(s, c, ['ann', 'dan']);
  let guard = 0;
  while (actorName(s, code) !== 'dan' && guard++ < 6) await act(s, c, code);
  assert.equal(actorName(s, code), 'dan');
  const calls = s.slack.calls.length;
  const r = await s.call(c.ann, 'POST', '/api/whose-turn/nudge', { game: 'holdem', code });
  assert.equal(r.status, 503);
  const v = (await s.call(c.ann, 'GET', '/api/whose-turn')).body;
  assert.deepEqual(v.people[0].nudge, { ok: false, why: 'off', tables: 0 });
  assert.deepEqual(s.service.store.loadDoc('turn-nudges', { pokes: {} }).pokes, {});
  assert.equal(s.slack.calls.length, calls);
  assert.equal(s.pokes().length, 0);
});

test('Slack off (no token, as in dev): the panel still lists turns, nudges are disabled and nothing is fetched', async (t) => {
  const s = await boot({ token: '' }); t.after(s.stop);
  const c = await cookies(s, ['Ann', 'Bob']);
  const code = await table(s, c, ['ann', 'bob']);
  const up = actorName(s, code); const other = up === 'ann' ? 'bob' : 'ann';
  const v = (await s.call(c[other], 'GET', '/api/whose-turn')).body;
  assert.deepEqual(v.people[0].nudge, { ok: false, why: 'off', tables: 0 });
  assert.equal((await s.call(c[other], 'POST', '/api/whose-turn/nudge', { game: 'holdem', code })).status, 503);
  assert.equal((await s.call(c[other], 'POST', '/api/whose-turn/nudge', { to: v.people[0].id })).status, 503);
  assert.equal(s.slack.calls.length, 0);
});

test('bot tables never nudge', async (t) => {
  const s = await boot(); t.after(s.stop);
  const tn = s.service.turnNudges;
  const viewer = { id: 'ann-id' };
  assert.equal(tn.blocked(viewer, { actorId: 'someone', bots: true, game: 'holdem', code: 'X', key: 'k' }), 'bots');
  assert.equal(tn.blocked(viewer, { actorId: 'bot-1', bots: false, game: 'holdem', code: 'X', key: 'k' }), 'bots');
  assert.equal(tn.blocked(viewer, { actorId: 'ann-id', bots: false, game: 'holdem', code: 'X', key: 'k' }), 'you');
});

test('nudge copy: your partner bug by name and species; fainted, Heeshee-held and no-bug fall back; the count', () => {
  const base = { from: 'Kash', table: 'Graveyard <Game>', url: 'https://buffalobillsacademy.com/t/ABCD' };
  const ok = pokeMessage({ ...base, bug: { name: 'Phloeodes III', species: 'Ironclad Beetle', state: 'ok' }, heldMs: 5 * 3600e3 });
  assert.equal(ok.text, "Kash sent Phloeodes III the Ironclad Beetle to remind you it's your turn at Graveyard <Game>. https://buffalobillsacademy.com/t/ABCD");
  assert.match(ok.blocks[0].text.text, /^🐛 Kash sent \*Phloeodes III the Ironclad Beetle\* to remind you it's your turn at \*Graveyard &lt;Game&gt;\*\./);
  assert.match(ok.blocks[0].text.text, /You've had it for 5 hours\. Phloeodes III will sit here until you go\./);
  assert.equal(ok.blocks[1].elements[0].text.text, 'Open the table');
  const same = pokeMessage({ ...base, bug: { name: 'Lamprima', species: 'Lamprima', state: 'ok' } });
  assert.match(same.text, /^Kash sent Lamprima to remind you/);
  assert.match(pokeMessage({ ...base, bug: { name: 'Lamprima', species: 'Lamprima', state: 'fainted' } }).blocks[0].text.text, /tried to send Lamprima, but it's fainted/);
  assert.match(pokeMessage({ ...base, bug: { name: 'Lamprima', species: 'Lamprima', state: 'held' } }).blocks[0].text.text, /The Heeshee Mazode has Kash's Lamprima/);
  assert.match(pokeMessage({ ...base, bug: null }).text, /^Kash says it's your turn at Graveyard <Game>\./);
  assert.match(pokeMessage({ ...base, bug: null, game: 'scum' }).text, /at SCUM Graveyard <Game>\./);
  const many = pokeMessage({ from: 'Kash', bug: { name: 'Lamprima', species: 'Golden Stag Beetle', state: 'ok' }, count: 4, heldMs: 26 * 3600e3,
    tables: [{ name: 'A', url: 'u/a' }, { name: 'B', url: 'u/b', game: 'scum' }, { name: 'C', url: 'u/c' }, { name: 'D', url: 'u/d' }] });
  assert.match(many.blocks[0].text.text, /at \*A\*, SCUM \*B\* and 2 more\.\nYou're holding up 4 games\. The oldest has waited 26 hours\. Lamprima will sit here until you go\./);
  assert.equal(many.blocks[1].elements.length, 3, 'at most three table buttons');
  const three = pokeMessage({ from: 'Kash', bug: null, count: 3, tables: [{ name: 'A', url: 'u/a' }, { name: 'B', url: 'u/b' }, { name: 'C', url: 'u/c' }] });
  assert.match(three.text, /it's your turn at A, B and C\. You're holding up 3 games\. u\/a$/);
  assert.equal(heldFor(null), null); assert.equal(heldFor(30e3), 'a minute'); assert.equal(heldFor(40 * 60e3), '40 minutes'); assert.equal(heldFor(3 * 86400e3), '3 days');
});

test('partnerOf: a hatched living partner, fainted, held by the Heeshee, an egg or none', () => {
  const barn = (pen, extra = {}) => ({ doc: { pens: pen ? { p1: pen } : {} }, deathAt: () => Infinity, ...extra });
  assert.equal(partnerOf(barn(null), 'p1'), null);
  assert.equal(partnerOf(barn({ stage: 'egg', species: 'x' }), 'p1'), null);
  const live = { stage: 'creature', species: 'lamprima', name: 'Lampy', xp: 2947 };
  const ok = partnerOf(barn(live), 'p1');
  assert.equal(ok.state, 'ok'); assert.equal(ok.name, 'Lampy'); assert.equal(ok.speciesId, 'lamprima'); assert.equal(ok.level, 9, 'level for the sprite');
  assert.equal(partnerOf(barn({ ...live, faintedAt: 1 }), 'p1').state, 'fainted');
  assert.equal(partnerOf(barn({ ...live, heesheeHeld: true }), 'p1').state, 'held');
  assert.equal(partnerOf(barn(live, { mines: { doc: { active: { p1: { heesheeStolen: true } } } } }), 'p1').state, 'held', 'stolen on the live shift');
  assert.equal(partnerOf(barn(live, { deathAt: () => 0 }), 'p1', 5), null, 'a dead bug stays home');
});

test('panel helpers: wait heat, labels and the headline', async () => {
  const { heldShort, heatOf, heatColor, nudgeLabel, headline } = await import('../client/src/turns/whoseTurnUi.js');
  assert.equal(heldShort(0), ''); assert.equal(heldShort(30e3), 'now'); assert.equal(heldShort(40 * 60e3), '40m'); assert.equal(heldShort(5 * 3600e3), '5h'); assert.equal(heldShort(50 * 3600e3), '2d');
  assert.equal(heatOf(0), 0); assert.equal(heatOf(9 * 3600e3), 0.5); assert.equal(heatOf(99 * 3600e3), 1);
  assert.match(heatColor(0), /^hsl\(168 /, 'calm teal'); assert.match(heatColor(0.5), /^hsl\(42 /, 'amber'); assert.match(heatColor(1), /^hsl\(2 /, 'hot red');
  const bug = { name: 'Lamprima', state: 'ok' };
  assert.equal(nudgeLabel({ ok: true }, bug), 'Send Lamprima');
  assert.equal(nudgeLabel({ ok: true }, { name: 'Lamprima', state: 'fainted' }), 'Nudge');
  assert.equal(nudgeLabel({ ok: true }, null), 'Nudge');
  assert.equal(nudgeLabel({ ok: false, why: 'sent' }, bug), 'Nudged ✓');
  assert.equal(nudgeLabel({ ok: false, why: 'no-slack' }, bug), 'No Slack');
  assert.deepEqual(headline([], null), { lead: 'All quiet.', rest: " Nobody's holding anything up." });
  const people = [{ id: 'me', you: true, count: 1, name: 'Tyler' }, { id: 'k', name: 'Kash', count: 4 }];
  assert.deepEqual(headline(people, 'k'), { lead: 'Kash', rest: ' is holding up 4 games.', n: 4 });
  assert.deepEqual(headline(people, 'me'), { lead: 'You', rest: ' are holding up a game.', n: 1 });
});

test('disabled nudges leave previously saved nudge history alone', async (t) => {
  const s = await boot(); t.after(s.stop);
  const c = await cookies(s, ['Ann', 'Bob']);
  const code = await table(s, c, ['ann', 'bob']);
  const up = actorName(s, code); const other = up === 'ann' ? 'bob' : 'ann';
  const me = await idOf(s, c[other]);
  const tn = s.service.turnNudges;
  for (let i = 0; i < 10; i++) tn.doc.pokes['holdem:OLD' + i + ':' + me + ':x' + i] = { key: 'k', at: s.clock.t - 60e3 };
  const r = await s.call(c[other], 'POST', '/api/whose-turn/nudge', { game: 'holdem', code });
  assert.equal(r.status, 503);
  assert.equal(Object.keys(tn.doc.pokes).length, 10);
  assert.equal(s.pokes().length, 0);
});
