// The Briefcase: a read-only inventory of the signed-in player's own items, across the store bag and bummed smokes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { Shop } from '../server/shop.js';
import { Briefcase, BUMMED, GROUPS, groupOf, usedFor, previewOf } from '../server/briefcase.js';
import { ITEM } from '../server/catalog/index.js';

test('every catalog item lands in a named group, and use-lines are specific', () => {
  assert.ok(GROUPS.length >= 6);
  for (const x of Object.values(ITEM)) {
    const g = groupOf(x);
    assert.ok(GROUPS.some((row) => row.id === g), `${x.id} -> ${g}`);
  }
  assert.equal(groupOf(BUMMED), 'smokes');
  assert.equal(usedFor(ITEM['tob-rollie']), 'Give to Calhoun, or light up at a table');
  assert.equal(usedFor(ITEM['tob-filtered']), 'Give to Calhoun, or light up at a table');
  assert.equal(usedFor(ITEM['tob-cigar']), 'Light up at a Hold\'em table');
  assert.equal(usedFor(ITEM.jar), 'Throw it in the mines or on the circuit');
  assert.match(usedFor(ITEM['mine-straw']), /Acid Mines/);
  assert.match(usedFor(ITEM['gag-pie']), /table/);
  assert.match(usedFor(BUMMED), /Acid Mines/);
  assert.equal(usedFor(ITEM['food-crickets']), 'Feed to a bug');
  assert.equal(usedFor(ITEM['food-leaf']), 'Feed to a bug');
  assert.equal(usedFor(ITEM['heal-jerky']), 'Heal a bug');
  assert.equal(usedFor(ITEM['heal-juice']), 'Heal a bug');
});

function setup(doc = {}, smokes = 0) {
  const docs = new Map([['shop', { inv: doc }]]);
  const players = { ann: { id: 'ann', name: 'Ann' }, bob: { id: 'bob', name: 'Bob' } };
  const store = { players, loadDoc: (id, fallback) => docs.get(id) || fallback, saveDoc: (id, d) => docs.set(id, d) };
  const accounts = { ensure() {}, requireFunds() {}, change() {} };
  const barn = { petView: () => ({}), bugs: () => [], farmBugs: () => [], penOf: () => null };
  const shop = new Shop({ store, accounts, barn, now: () => 0 });
  const npcs = { smokes: (pid) => (pid === 'ann' ? smokes : 0) };
  const bag = new Briefcase({ shop, npcs, barn, now: () => 0 });
  return { bag, shop, store, docs, ...players };
}

test('view lists owned shop items with counts, and skips empty or unknown ids', () => {
  const { bag } = setup({ ann: { own: { 'tob-rollie': 1, jar: 4, 'mine-straw': 1, 'no-such': 2, 'gag-pie': 0 } } });
  const v = bag.view({ id: 'ann' });
  assert.equal(v.empty, false);
  assert.equal(v.items.find((x) => x.id === 'tob-rollie').count, 1);
  assert.equal(v.items.find((x) => x.id === 'jar').count, 4);
  assert.equal(v.items.find((x) => x.id === 'mine-straw').count, 1);
  assert.equal(v.items.find((x) => x.id === 'no-such'), undefined);
  assert.equal(v.items.find((x) => x.id === 'gag-pie'), undefined);
  assert.equal(v.total, 6);
  assert.equal(v.kinds, 3);
  assert.ok(v.groups.some((g) => g.id === 'smokes' && g.count === 1));
  assert.ok(v.groups.some((g) => g.id === 'bugs' && g.count === 4));
  assert.ok(v.groups.some((g) => g.id === 'mine' && g.count === 1));
});

test('bummed smokes from the mines show up as their own row, counted separately from shop cigarettes', () => {
  const { bag } = setup({ ann: { own: { 'tob-filtered': 1 } } }, 12);
  const v = bag.view({ id: 'ann' });
  const bummed = v.items.find((x) => x.id === BUMMED.id);
  assert.equal(bummed.count, 12);
  assert.equal(bummed.source, 'mines');
  assert.equal(v.items.find((x) => x.id === 'tob-filtered').count, 1);
  assert.equal(v.total, 13);
  assert.equal(v.groups.find((g) => g.id === 'smokes').count, 13);
});

test('an empty bag, and another player\'s items, stay out of your view', () => {
  const { bag } = setup({ bob: { own: { jar: 9, 'tob-cigar': 1 } } }, 0);
  const empty = bag.view({ id: 'ann' });
  assert.equal(empty.empty, true);
  assert.deepEqual(empty.items, []);
  assert.equal(empty.total, 0);
  const bob = bag.view({ id: 'bob' });
  assert.equal(bob.total, 10);
  assert.ok(bob.items.every((x) => x.id === 'jar' || x.id === 'tob-cigar'));
  assert.equal(bag.view(null).empty, true);
});

test('preview prefers cigarettes and jars, and a read does not write shop.json', () => {
  const { bag, docs } = setup({ ann: { own: { 'tob-rollie': 1, jar: 5, 'mine-headlamp': 1, 'gag-pie': 1 } } }, 3);
  const before = JSON.stringify(docs.get('shop'));
  const v = bag.view({ id: 'ann' });
  assert.equal(docs.get('shop') && JSON.stringify(docs.get('shop')), before);
  const ids = previewOf(v.items).map((x) => x.id);
  assert.ok(ids.includes(BUMMED.id) || ids.includes('tob-rollie'));
  assert.ok(ids.includes('jar'));
  assert.ok(ids.length <= 3);
});

test('gym gear currently on a bug is listed, even though it is not in the store bag', () => {
  const now = 1_000_000;
  const docs = new Map([['shop', { inv: { ann: { own: {} } } }]]);
  const store = { players: {}, loadDoc: (id, fallback) => docs.get(id) || fallback, saveDoc: (id, d) => docs.set(id, d) };
  const shop = new Shop({ store, accounts: { ensure() {} }, barn: { petView: () => ({}) }, now: () => now });
  const pen = { stage: 'creature', name: 'Lamprima', gym: { gear: { banana: now + 14 * 86400e3 } } };
  const barn = { bugs: (pid) => (pid === 'ann' ? [pen] : []), farmBugs: () => [], penOf: () => pen };
  const v = new Briefcase({ shop, npcs: { smokes: () => 0 }, barn, now: () => now }).view({ id: 'ann' });
  const row = v.items.find((x) => x.id === 'gym-banana');
  assert.ok(row, JSON.stringify(v.items));
  assert.equal(row.count, 1);
  assert.equal(row.source, 'gym');
  assert.match(row.wornBy, /Lamprima/);
  assert.equal(row.daysLeft, 14);
});

async function boot() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-briefcase-'));
  const { app, service, shutdown } = createApp({ dataDir: dir, devLogin: true, env: {} });
  const server = app.listen(0); await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (c, m, p, b) => fetch(base + p, { method: m, headers: { ...(c ? { cookie: c } : {}), 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined })
    .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null), cookie: r.headers.get('set-cookie')?.split(';')[0] }));
  const login = async (name) => (await call(null, 'POST', '/auth/dev', { name, email: `${name.toLowerCase()}@x.test` })).cookie;
  const stop = () => { server.close(); shutdown(); fs.rmSync(dir, { recursive: true, force: true }); };
  return { call, login, stop, service };
}

test('GET /api/briefcase is 401 when signed out', async () => {
  const s = await boot();
  try {
    const r = await s.call(null, 'GET', '/api/briefcase');
    assert.equal(r.status, 401);
    assert.ok(r.body?.error);
  } finally { s.stop(); }
});

test('GET /api/briefcase returns only the signed-in player\'s items, with correct counts across sources', async () => {
  const s = await boot();
  try {
    const ann = await s.login('Ann');
    const bob = await s.login('Bob');
    const annId = (await s.call(ann, 'GET', '/api/me')).body.id;
    const bobId = (await s.call(bob, 'GET', '/api/me')).body.id;
    const iv = s.service.shop.inv(annId);
    iv.own['tob-rollie'] = 1;
    iv.own.jar = 3;
    iv.own['mine-straw'] = 1;
    iv.own['gag-tumbleweed'] = 1;
    s.service.shop.save();
    s.service.shop.inv(bobId).own.jar = 8;
    s.service.shop.save();
    s.service.mines.npcs.row(annId).smokes = 7;
    s.service.mines.npcs.save();
    s.service.mines.npcs.row(bobId).smokes = 99;
    s.service.mines.npcs.save();

    const a = await s.call(ann, 'GET', '/api/briefcase');
    assert.equal(a.status, 200);
    const ids = a.body.items.map((x) => x.id).sort();
    assert.deepEqual(ids, ['bummed-smokes', 'gag-tumbleweed', 'jar', 'mine-straw', 'tob-rollie'].sort());
    assert.equal(a.body.items.find((x) => x.id === 'jar').count, 3);
    assert.equal(a.body.items.find((x) => x.id === 'bummed-smokes').count, 7);
    assert.equal(a.body.total, 1 + 3 + 1 + 1 + 7);
    assert.equal(a.body.empty, false);
    assert.ok(!a.body.items.some((x) => x.count === 8 || x.count === 99), 'Bob\'s counts must not leak');

    const b = await s.call(bob, 'GET', '/api/briefcase');
    assert.equal(b.status, 200);
    assert.deepEqual(b.body.items.map((x) => x.id).sort(), ['bummed-smokes', 'jar'].sort());
    assert.equal(b.body.items.find((x) => x.id === 'jar').count, 8);
    assert.equal(b.body.items.find((x) => x.id === 'bummed-smokes').count, 99);
    assert.ok(!b.body.items.some((x) => x.id === 'tob-rollie' || x.id === 'mine-straw'));

    const empty = await s.call((await s.login('Cat')), 'GET', '/api/briefcase');
    assert.equal(empty.status, 200);
    assert.equal(empty.body.empty, true);
    assert.equal(empty.body.total, 0);
    assert.deepEqual(empty.body.items, []);
  } finally { s.stop(); }
});

test('GET /api/briefcase does not change balances, the ledger, or item counts', async () => {
  const s = await boot();
  try {
    const ck = await s.login('Dale');
    const me = (await s.call(ck, 'GET', '/api/me')).body;
    s.service.shop.inv(me.id).own.jar = 2;
    s.service.shop.save();
    const before = { bankroll: me.bankroll, txns: JSON.stringify((s.service.getPlayer(me.id).txns || [])), jars: s.service.shop.jars(me.id), canBet: me.canBet };
    const r = await s.call(ck, 'GET', '/api/briefcase');
    assert.equal(r.status, 200);
    const after = (await s.call(ck, 'GET', '/api/me')).body;
    assert.equal(after.bankroll, before.bankroll);
    assert.equal(JSON.stringify((s.service.getPlayer(me.id).txns || [])), before.txns);
    assert.equal(s.service.shop.jars(me.id), before.jars);
    assert.equal(after.canBet, before.canBet);
  } finally { s.stop(); }
});


test('bug food lists a Feed to a bug use, and hatched stall bugs are named for picking', () => {
  const docs = new Map([['shop', { inv: { ann: { own: { 'food-crickets': 2, 'heal-jerky': 1 } } } }]]);
  const store = { players: {}, loadDoc: (id, fallback) => docs.get(id) || fallback, saveDoc: (id, d) => docs.set(id, d) };
  const shop = new Shop({ store, accounts: { ensure() {} }, barn: { petView: () => ({}) }, now: () => 0 });
  const partner = { stage: 'creature', name: 'Manticora', bornAt: 100 };
  const stalled = { stage: 'creature', name: 'Phanaeus', bornAt: 200 };
  const farmed = { stage: 'creature', name: 'Farmer', bornAt: 300, farmedAt: 9 };
  const barn = { bugs: (pid) => (pid === 'ann' ? [partner, stalled] : []), farmBugs: (pid) => (pid === 'ann' ? [farmed] : []), penOf: () => partner };
  const v = new Briefcase({ shop, npcs: { smokes: () => 0 }, barn, now: () => 0 }).view({ id: 'ann' });
  const food = v.items.find((x) => x.id === 'food-crickets');
  assert.equal(food.use, 'food');
  assert.equal(food.used, 'Feed to a bug');
  assert.equal(food.food, 50);
  assert.equal(food.heal, 8);
  const jerky = v.items.find((x) => x.id === 'heal-jerky');
  assert.equal(jerky.use, 'heal');
  assert.equal(jerky.used, 'Heal a bug');
  assert.deepEqual(v.creatures, [{ id: 100, name: 'Manticora' }, { id: 200, name: 'Phanaeus' }]);
  assert.equal(v.bugs, 2);
});
