// blackjack.json used to keep every table forever and rewrite itself every second of a pit-boss visit.
// Finished tables now go after 30 quiet days (seat stats folded into seatTotals so the admin numbers hold),
// telemetry forgets the pruned code, the jsonl trim runs daily, and the admin report lists data file sizes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Blackjack } from '../server/blackjack/index.js';
import { Telemetry, watchBlackjack } from '../server/admin/telemetry.js';
import { buildReport, dataFiles } from '../server/admin/report.js';

const DAY = 86400e3;
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-bj-prune-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const f = { now: 1_800_000_000_000, dir };
  f.store = new Store(dir);
  f.store.players = Object.fromEntries(['house', 'ann', 'bob'].map((id) => [id, { id, name: id, createdAt: f.now - 1000 }]));
  f.store.savePlayers();
  f.accounts = new Accounts({ store: f.store, now: () => f.now });
  for (const p of Object.values(f.store.players)) { f.accounts.ensure(p); f.accounts.change(p, 4000, 'dev', 'test float', { save: false }); }
  f.P = f.store.players;
  f.bj = new Blackjack({ store: f.store, accounts: f.accounts, getPlayer: (id) => f.P[id], now: () => f.now, tickMs: 0 });
  f.open = (host = 'ann') => f.bj.table(f.bj.create(f.P[host], { settings: { buyIn: 100, minBet: 5, bots: 0 } }).code);
  return f;
}
const finish = (t) => { t.status = 'over'; t.paidOut = true; for (const s of t.seats) if (s) { s.left = true; s.cashedOut = s.chips; s.chips = 0; } };

test('only finished, settled tables quiet for 30 days are pruned; seat stats survive in the admin report', (t) => {
  const f = fixture(t);
  const tel = new Telemetry({ store: f.store, now: () => f.now });
  t.after(() => clearInterval(tel.timer));
  watchBlackjack(f.bj, tel);
  const old = f.open(); old.seats[0].stats = { rounds: 4, wagered: 40, won: 30, lost: 20, bj: 1, biggest: 10 }; finish(old);
  const closed = f.open('bob'); finish(closed); closed.status = 'closed';
  const chips = f.open(); finish(chips); chips.seats[0].left = false; chips.seats[0].chips = 50; // somebody's money still on it
  const staked = f.open(); finish(staked); staked.house.staked = true;
  const unpaid = f.open(); finish(unpaid); unpaid.paidOut = false;
  const lobby = f.open();
  const recent = f.open(); finish(recent);
  for (const x of [old, closed, chips, staked, unpaid, lobby, recent]) tel.bjScan(x);
  const before = buildReport({ now: f.now, players: f.P, docs: { blackjack: f.bj.doc } })._detail.bjSeat.ann;

  f.now += 30 * DAY + 1;
  recent.log.at(-1).t = f.now - DAY; // last move yesterday
  assert.equal(f.bj.prune(), 2);
  assert.deepEqual(Object.keys(f.bj.doc.tables).sort(), [chips, staked, unpaid, lobby, recent].map((x) => x.code).sort());
  assert.equal(tel.doc.bjSeen[old.code], undefined, 'a reused code starts fresh');
  assert.equal(tel.doc.bjSeen[closed.code], undefined);
  assert.ok(tel.doc.bjSeen[chips.code] !== undefined);
  assert.deepEqual(f.bj.doc.seatTotals.ann, { tables: 1, rounds: 4, wagered: 40, won: 30, lost: 20, bj: 1, biggest: 10 });
  const after = buildReport({ now: f.now, players: f.P, docs: { blackjack: f.bj.doc } })._detail.bjSeat.ann;
  assert.deepEqual(after, before, 'admin numbers never drop');
  const saved = JSON.parse(fs.readFileSync(path.join(f.dir, 'blackjack.json'), 'utf8'));
  assert.equal(saved.tables[old.code], undefined, 'saved');
  assert.equal(f.bj.prune(), 0);
});

test('a pit-boss visit saves when he arrives and leaves, not every second he stands there', (t) => {
  const f = fixture(t);
  const v = f.bj.create(f.P.house, { settings: { house: 'me', buyIn: 200, houseBank: 1000, minBet: 5, maxBetX: 20 } });
  f.bj.join(f.P.ann, v.code, true);
  f.bj.start(f.P.house, v.code);
  f.bj.forcePit(f.P.house, v.code, {});
  assert.ok(f.bj.table(v.code).pit.visit, 'Brisk is on the floor');
  let saves = 0; const save = f.store.saveDoc.bind(f.store);
  f.store.saveDoc = (name, doc) => { if (name === 'blackjack') saves++; return save(name, doc); };
  for (let i = 0; i < 3; i++) { f.now += 1000; f.bj.tick(); }
  assert.equal(saves, 0);
  f.now += 10e3; f.bj.tick();
  assert.equal(f.bj.table(v.code).pit.visit, null);
  assert.equal(saves, 1, 'his exit is saved once');
});

test('the flush timer trims old jsonl lines once a day, not just at startup', (t) => {
  const f = fixture(t);
  const tel = new Telemetry({ store: f.store, now: () => f.now, retentionDays: 1 });
  t.after(() => clearInterval(tel.timer));
  tel.event('login', 'ann', {}, { t: f.now });
  f.now += DAY / 2; tel.flush();
  assert.equal(tel.readEvents().length, 1);
  f.now += DAY; tel.event('login', 'bob'); tel.flush();
  assert.deepEqual(tel.readEvents().map((e) => e.p), ['bob']);
});

test('data file sizes: top-level json and jsonl, poker tables as one row, largest first', (t) => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.dir, 'big.jsonl'), 'x'.repeat(5000));
  fs.writeFileSync(path.join(f.dir, 'note.txt'), 'ignored');
  fs.writeFileSync(path.join(f.store.tablesDir, 'ABC.json'), 'x'.repeat(30));
  fs.writeFileSync(path.join(f.store.tablesDir, 'DEF.json'), 'x'.repeat(20));
  const rows = dataFiles(f.dir);
  assert.equal(rows[0].name, 'big.jsonl');
  assert.deepEqual(rows.find((r) => r.name === 'tables/'), { name: 'tables/', n: 2, bytes: 50 });
  assert.ok(!rows.some((r) => r.name === 'note.txt'));
  assert.deepEqual(rows.map((r) => r.bytes), rows.map((r) => r.bytes).sort((a, b) => b - a));
});
