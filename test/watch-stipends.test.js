import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { WatchStipends, denverDayStart, WATCH_STIPENDS_LIVE } from '../server/watchStipends.js';

const H = 3600e3, D = 24 * H;
const mt = (day, hour = 12) => denverDayStart(day) + hour * H;

function world({ live = true, start = mt('2026-12-31', 9) } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-watch-stip-'));
  const clock = { t: start };
  const now = () => clock.t;
  const store = new Store(dir);
  const accounts = new Accounts({ store, now });
  const mk = (id, name) => { store.players[id] = { id, name, bankroll: 1000, txns: [] }; };
  mk('kyle', 'Kyle'); mk('tyler', 'Tyler'); mk('chris', 'Christopher'); mk('bentz', 'Bentz'); mk('alt', 'bent');
  store.savePlayers();
  const board = { doc: { holder: 'kyle', since: start - 5 * D, second: 'tyler', secondSince: start - 5 * D, last: 'chris', lastSince: start - 6 * D } };
  const open = () => new WatchStipends({ store, accounts, board, now, live, log: { error() {} } });
  const ws = open();
  const bal = (id) => store.players[id].bankroll;
  const set = (w, id, since) => {
    const k = { roly: ['holder', 'since'], cicada: ['second', 'secondSince'], roach: ['last', 'lastSince'] }[w];
    board.doc[k[0]] = id; board.doc[k[1]] = id ? since : null;
  };
  const paidKeys = () => Object.entries(ws.doc.paid).filter(([, r]) => r.paid && !r.skipped).map(([k]) => k).sort();
  return { dir, clock, now, store, accounts, board, ws, open, bal, set, paidKeys };
}
const ledger = (dir) => { const f = path.join(dir, 'ledger.jsonl'); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []; };
const weekly = (w, who) => w.paidKeys().filter((k) => k.startsWith('watch-weekly:roly:' + who));

test('gate constant is on by default', () => { assert.equal(WATCH_STIPENDS_LIVE, true); });

test('daily stipend pays each holder once per Mountain day, at the right amounts', () => {
  const w = world();
  const r = w.ws.tick();
  assert.equal(r.paid.length, 3);
  assert.equal(w.bal('kyle'), 1200);
  assert.equal(w.bal('chris'), 1100);
  assert.equal(w.bal('tyler'), 1030);
  w.ws.tick(); w.clock.t += 3 * H; w.ws.tick();
  assert.equal(w.bal('kyle'), 1200, 'no second payout the same day');
  w.clock.t = mt('2027-01-01', 0.1); w.ws.tick();
  assert.equal(w.bal('kyle'), 1400);
  assert.equal(w.bal('chris'), 1200);
  assert.equal(w.bal('tyler'), 1060);
  const keys = w.paidKeys();
  assert.ok(keys.includes('watch-stipend:roly:2026-12-31'));
  assert.ok(keys.includes('watch-stipend:roach:2027-01-01'));
  const tx = w.store.players.kyle.txns.filter((x) => x.type === 'watch-stipend');
  assert.equal(tx.length, 2);
  assert.equal(tx[0].note, 'watch-stipend:roly:2026-12-31');
});

test('idempotent across restarts and retries, even if the stipend doc lost the record', () => {
  const w = world();
  w.ws.tick();
  w.open().tick();
  assert.equal(w.bal('kyle'), 1200);
  const f = path.join(w.dir, 'watch-stipends.json');
  const doc = JSON.parse(fs.readFileSync(f, 'utf8')); doc.paid = {}; fs.writeFileSync(f, JSON.stringify(doc));
  fs.writeFileSync(path.join(w.dir, 'ledger.jsonl'), [['kyle', 'roly'], ['tyler', 'cicada'], ['chris', 'roach']].map(([p, x]) => JSON.stringify({ p, note: 'watch-stipend:' + x + ':2026-12-31' })).join('\n') + '\n');
  w.store.players.kyle.txns = [];
  w.open().tick();
  assert.equal(w.bal('kyle'), 1200, 'ledger note stops a double pay');
  assert.equal(w.bal('tyler'), 1030);
  assert.equal(w.bal('chris'), 1100);
});

test('weekly bonus at 7 days, again at 14, and reset when the watch changes hands', () => {
  const start = mt('2026-12-31', 9);
  const w = world({ start });
  w.ws.tick();
  w.clock.t = start + 2 * D - H; w.ws.tick();
  assert.equal(weekly(w, 'kyle').length, 0, 'not before 7 days');
  w.clock.t = start + 2 * D + 60e3; w.ws.tick();
  assert.equal(weekly(w, 'kyle').length, 1);
  assert.match(weekly(w, 'kyle')[0], /^watch-weekly:roly:kyle:\d+:week-1$/);
  assert.ok(w.store.players.kyle.txns.some((x) => x.type === 'watch-weekly' && x.amount === 1000));
  const before = w.bal('kyle');
  w.ws.tick();
  assert.equal(w.bal('kyle'), before, 'weekly paid once');
  w.clock.t = start + 9 * D + 60e3; w.ws.tick();
  assert.equal(weekly(w, 'kyle').length, 2);

  w.clock.t += H; w.set('roly', 'tyler', w.clock.t); w.set('cicada', null); w.ws.syncHolds(w.clock.t); w.ws.save();
  const tMoved = w.clock.t;
  w.clock.t = tMoved + 6 * D; w.ws.tick();
  assert.equal(weekly(w, 'tyler').length, 0);
  w.clock.t = tMoved + 7 * D + 60e3; w.ws.tick();
  assert.equal(weekly(w, 'tyler').length, 1);
  assert.ok(w.store.players.tyler.txns.some((x) => x.type === 'watch-weekly' && x.amount === 1000));
  w.clock.t += H; const back = w.clock.t; w.set('roly', 'kyle', back); w.ws.syncHolds(back);
  w.clock.t = back + 6 * D; w.ws.tick();
  assert.equal(weekly(w, 'kyle').length, 2);
  w.clock.t = back + 7 * D + 60e3; w.ws.tick();
  assert.equal(weekly(w, 'kyle').length, 3);
});

test('no same-day flip: a watch taken today pays nothing until held 24h and past a day start', () => {
  const w = world();
  w.ws.tick();
  const day2 = mt('2027-01-01', 8);
  w.clock.t = day2; w.set('roach', 'bentz', day2); w.ws.syncHolds(day2);
  w.ws.tick();
  assert.equal(w.bal('bentz'), 1000, 'new holder gets nothing the day they take it');
  assert.equal(w.bal('chris'), 1100, 'previous holder is not paid for a day they no longer hold it');
  w.clock.t = day2 + 10 * H; w.ws.tick();
  assert.equal(w.bal('bentz'), 1000);
  w.clock.t = mt('2027-01-02', 9); w.ws.tick();
  assert.equal(w.bal('bentz'), 1100);
});

test('alt transfer: one watch pays once per day however often it moves between accounts', () => {
  const w = world();
  w.ws.tick();
  let t = mt('2027-01-01', 1);
  w.clock.t = t; w.set('roly', 'bentz', t); w.ws.syncHolds(t); w.ws.tick();
  t += 2 * H; w.clock.t = t; w.set('roly', 'alt', t); w.ws.syncHolds(t); w.ws.tick();
  t += 2 * H; w.clock.t = t; w.set('roly', 'bentz', t); w.ws.syncHolds(t); w.ws.tick();
  assert.equal(w.bal('bentz'), 1000); assert.equal(w.bal('alt'), 1000);
  w.clock.t = mt('2027-01-02', 10); w.ws.tick();
  assert.equal((w.bal('bentz') - 1000) + (w.bal('alt') - 1000), 200, 'at most one stipend for the watch that day');
  for (let i = 0; i < 10; i++) {
    t = mt('2027-01-03', 10) + i * D;
    w.clock.t = t; w.set('roly', i % 2 ? 'bentz' : 'alt', t); w.ws.syncHolds(t); w.ws.tick();
  }
  assert.equal(weekly(w, 'bentz').length + weekly(w, 'alt').length, 0);
});

test('catch-up pays at most one missed day, and never days before the feature started', () => {
  const w = world();
  w.ws.tick();
  w.clock.t = mt('2027-01-04', 9); w.ws.tick();
  const daily = w.store.players.kyle.txns.filter((x) => x.type === 'watch-stipend').map((x) => x.note).sort();
  assert.deepEqual(daily, ['watch-stipend:roly:2026-12-31', 'watch-stipend:roly:2027-01-03', 'watch-stipend:roly:2027-01-04'], 'today plus one missed day (Jan 3), not Jan 1 and 2');
  const keys = w.paidKeys();
  assert.ok(keys.includes('watch-stipend:roly:2027-01-03'));
  assert.ok(!keys.includes('watch-stipend:roly:2027-01-01'));
  assert.ok(!keys.some((k) => k.endsWith('2026-12-30')));
});

test('weeks completed before the feature started are not back paid', () => {
  const start = mt('2026-12-31', 9);
  const w = world({ start });
  w.board.doc.since = start - 20 * D;
  w.ws.tick();
  assert.equal(weekly(w, 'kyle').length, 0);
  assert.equal(w.bal('kyle'), 1200);
  w.clock.t = start + 1 * D + 60e3; w.ws.tick();
  const wk = Object.entries(w.ws.doc.paid).filter(([k, r]) => k.startsWith('watch-weekly:roly') && !r.skipped);
  assert.equal(wk.length, 1);
  assert.equal(wk[0][1].week, 3);
});

test('gate off means no payouts, no notes, no deliveries', () => {
  const w = world({ live: false });
  w.ws.start(); w.ws.tick();
  assert.equal(w.bal('kyle'), 1000);
  assert.equal(w.ws.pendingFor('kyle'), null);
  assert.equal(w.ws.info(), null);
  w.ws.stop();
});

test('deliveries batch several payouts, show once, and acking never moves money', () => {
  const start = mt('2026-12-31', 9);
  const w = world({ start });
  w.ws.tick();
  w.clock.t = start + 2 * D + 60e3; w.ws.tick();
  const d = w.ws.pendingFor('kyle');
  assert.ok(d);
  assert.ok(d.items.length >= 2, 'daily and weekly batched');
  assert.equal(d.total, d.items.reduce((a, i) => a + i.amount, 0));
  const before = w.bal('kyle');
  w.ws.ack('kyle', d.id);
  assert.equal(w.ws.pendingFor('kyle'), null);
  assert.equal(w.bal('kyle'), before);
  assert.equal(w.open().pendingFor('kyle'), null, 'delivered stays delivered across restart');
});

test('ledger conservation: balances equal the sum of stipend ledger entries, no key twice', () => {
  const w = world();
  w.accounts.onLog = (p, e) => fs.appendFileSync(path.join(w.dir, 'ledger.jsonl'), JSON.stringify({ t: e.t, p: p.id, type: e.type, amt: e.amount, note: e.note }) + '\n');
  const ids = ['kyle', 'tyler', 'chris', 'bentz', 'alt'];
  const startTotal = ids.reduce((a, id) => a + w.bal(id), 0);
  w.ws.tick();
  for (let i = 1; i <= 16; i++) { w.clock.t = mt('2026-12-31', 9) + i * D; w.ws.tick(); w.ws.tick(); }
  const rows = ledger(w.dir).filter((r) => String(r.type).startsWith('watch-'));
  const sum = rows.reduce((a, r) => a + r.amt, 0);
  const endTotal = ids.reduce((a, id) => a + w.bal(id), 0);
  assert.equal(Math.round((endTotal - startTotal) * 100) / 100, Math.round(sum * 100) / 100);
  const notes = rows.map((r) => r.note);
  assert.equal(new Set(notes).size, notes.length, 'no key paid twice');
  assert.ok(rows.some((r) => r.type === 'watch-weekly'));
});

test('hidden players are not paid', () => {
  const w = world();
  w.store.players.kyle.hidden = true;
  w.ws.tick();
  assert.equal(w.bal('kyle'), 1000);
});
