// Christmas Eve 2026: Krampus lifts Kyle's Foreman typing-test lock and queues one visit explaining what happened.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Foreman } from '../server/foreman.js';
import { migrateKrampusPardon, KRAMPUS_PARDON_ID, KYLE_ID, KRAMPUS_VISIT_KEY } from '../server/krampusPardon.js';
import { createApp } from '../server/app.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KYLE_LOCK = {
  id: 'G0bYxBFygBWN', kind: 'typing', reason: 'heeshee-quit', lines: ['You left the shift. File the report.'],
  prompt: 'Tyler Clark Roberts is number one. His voice is number one. His pulse is number one. His backbone is number one. Tyler is number one.',
  promptIndex: 5, misses: 11, attemptStartedAt: null, at: 1798138678933,
};

function fixture(t, { kyle = true, lock = KYLE_LOCK } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-krampus-'));
  void dir;
  const players = {
    zed: { id: 'zed', name: 'Zed', kind: 'guest', createdAt: 1, bankroll: 321 },
    amy: { id: 'amy', name: 'Amy', kind: 'guest', createdAt: 1, bankroll: 654 },
    ...(kyle ? { [KYLE_ID]: { id: KYLE_ID, name: 'Kyle', kind: 'google', createdAt: 1, bankroll: 777 } } : {}),
  };
  fs.writeFileSync(path.join(dir, 'players.json'), JSON.stringify(players));
  fs.writeFileSync(path.join(dir, 'foreman.json'), JSON.stringify({
    pending: {
      ...(kyle && lock ? { [KYLE_ID]: lock } : {}),
      zed: { id: 'z', kind: 'typing', reason: 'heeshee-quit', lines: [], prompt: 'p', misses: 2, at: 1 },
      amy: { id: 'a', reason: 'quit', lines: [], problem: { text: '1 + 1', answer: 2 }, misses: 0, at: 1 },
    },
    bonuses: {}, notes: { amy: { id: 'n1', key: 'k', text: 'hello', at: 1 } }, typingLog: [{ k: 'submit', p: KYLE_ID }],
  }));
  fs.writeFileSync(path.join(dir, 'migrations.json'), JSON.stringify({ done: { 'first chimera pickaxe v1': { at: 1 } } }));
  const boot = () => { const store = new Store(dir); const accounts = new Accounts({ store, now: Date.now }); return { store, foreman: new Foreman({ store, accounts, now: Date.now }), now: Date.now }; };
  return { dir, boot };
}
const readJson = (dir, f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));

test('Krampus pardon: lifts Kyle\'s typing lock, queues his visit, leaves everyone else alone, runs once', (t) => {
  const f = fixture(t);
  let s = f.boot();
  const playersBefore = fs.readFileSync(path.join(f.dir, 'players.json'), 'utf8');
  const zed = JSON.stringify(s.foreman.pending('zed')), amy = JSON.stringify(s.foreman.pending('amy'));
  assert.deepEqual(migrateKrampusPardon(s), { cleared: true, visited: true });
  assert.equal(s.foreman.pending(KYLE_ID), null, 'Kyle can clock in again');
  const v = s.foreman.visitOf(KYLE_ID);
  assert.equal(v.kind, 'krampus'); assert.equal(v.key, KRAMPUS_VISIT_KEY); assert.ok(v.id);
  assert.equal(s.foreman.visitOf('zed'), null); assert.equal(s.foreman.visitOf('amy'), null);
  assert.equal(JSON.stringify(s.foreman.pending('zed')), zed, "Zed's typing lock stays");
  assert.equal(JSON.stringify(s.foreman.pending('amy')), amy, "Amy's math lock stays");
  assert.equal(s.foreman.noteOf('amy').text, 'hello', "Amy's note stays");
  assert.equal(fs.readFileSync(path.join(f.dir, 'players.json'), 'utf8'), playersBefore, 'no money moves');
  const disk = readJson(f.dir, 'foreman.json');
  assert.equal(disk.pending[KYLE_ID], undefined);
  assert.equal(disk.visits[KYLE_ID].kind, 'krampus');
  assert.deepEqual(disk.typingLog, [{ k: 'submit', p: KYLE_ID }], 'the attempt history is kept');
  const mig = readJson(f.dir, 'migrations.json');
  assert.equal(mig.done[KRAMPUS_PARDON_ID].cleared, true);
  assert.equal(mig.done[KRAMPUS_PARDON_ID].lockId, 'G0bYxBFygBWN');
  assert.ok(mig.done['first chimera pickaxe v1'], 'earlier migrations are kept');

  // Kyle dismisses the visit; a restart never brings it back and never re-locks him.
  assert.deepEqual(s.foreman.ackVisit(KYLE_ID, v.id), { visit: null });
  s = f.boot();
  const foremanBefore = fs.readFileSync(path.join(f.dir, 'foreman.json'), 'utf8');
  assert.deepEqual(migrateKrampusPardon(s), { skipped: 'done' });
  assert.equal(fs.readFileSync(path.join(f.dir, 'foreman.json'), 'utf8'), foremanBefore);
  assert.equal(s.foreman.visitOf(KYLE_ID), null);
  assert.equal(s.foreman.pending(KYLE_ID), null);
});

test('Krampus pardon: a dismissed visit stays dismissed across boots, and a wrong id does not dismiss it', (t) => {
  const f = fixture(t);
  const s = f.boot();
  migrateKrampusPardon(s);
  const v = s.foreman.visitOf(KYLE_ID);
  assert.throws(() => s.foreman.ackVisit(KYLE_ID, 'nope'), /not waiting/);
  assert.equal(s.foreman.visitOf(KYLE_ID).id, v.id);
  assert.deepEqual(s.foreman.ackVisit('zed', null), { visit: null }, 'nobody else has a visit to dismiss');
  s.foreman.ackVisit(KYLE_ID, v.id);
  const again = f.boot();
  assert.equal(again.foreman.visitOf(KYLE_ID), null);
});

test('Krampus pardon: without the typing lock nothing is queued; a math lock is not touched; no Kyle, nothing marked', (t) => {
  let f = fixture(t, { lock: null });
  let s = f.boot();
  assert.deepEqual(migrateKrampusPardon(s), { cleared: false, visited: false });
  assert.equal(s.foreman.visitOf(KYLE_ID), null);

  f = fixture(t, { lock: { id: 'm', reason: 'quit', lines: [], problem: { text: '2 + 2', answer: 4 }, misses: 0, at: 1 } });
  s = f.boot();
  assert.deepEqual(migrateKrampusPardon(s), { cleared: false, visited: false });
  assert.equal(s.foreman.pending(KYLE_ID).id, 'm');

  f = fixture(t, { kyle: false });
  s = f.boot();
  assert.deepEqual(migrateKrampusPardon(s), { skipped: 'no player' });
  assert.ok(!readJson(f.dir, 'migrations.json').done[KRAMPUS_PARDON_ID]);
  assert.ok(s.foreman.pending('zed'));
  assert.match(fs.readFileSync(path.join(root, 'server/app.js'), 'utf8'), /migrateKrampusPardon\(\{ store: service\.store, foreman, now: service\.now \}\)/, 'runs at boot');
});

test('Krampus visit over HTTP: /api/me carries it for Kyle only, and dismissing clears it', async (t) => {
  const f = fixture(t);
  const crypto = await import('node:crypto');
  const sid = 'krampus-test-session', other = 'krampus-test-zed';
  const hash = (x) => crypto.createHash('sha256').update(x).digest('hex');
  fs.writeFileSync(path.join(f.dir, 'sessions.json'), JSON.stringify({ sessions: {
    [hash(sid)]: { playerId: KYLE_ID, created: Date.now(), exp: Date.now() + 86400e3 },
    [hash(other)]: { playerId: 'zed', created: Date.now(), exp: Date.now() + 86400e3 },
  } }));
  const r = createApp({ dataDir: f.dir, staticDir: path.join(f.dir, 'dist'), devLogin: true });
  const server = await new Promise((res) => { const s = r.app.listen(0, () => res(s)); });
  t.after(() => { try { r.shutdown?.(); } catch { /* dir already gone */ } server.close(); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const disk = readJson(f.dir, 'foreman.json');
  assert.equal(disk.pending[KYLE_ID], undefined, 'boot lifted the lock');
  const visit = disk.visits[KYLE_ID];
  assert.equal(visit.kind, 'krampus');
  const get = (cookie) => fetch(base + '/api/me', { headers: { cookie: 'bba_sid=' + cookie } }).then((x) => x.json());
  const post = (cookie, id) => fetch(base + '/api/visit/ack', { method: 'POST', headers: { cookie: 'bba_sid=' + cookie, 'content-type': 'application/json' }, body: JSON.stringify({ id }) });
  const me = await get(sid);
  assert.equal(me.id, KYLE_ID);
  assert.equal(me.visit?.kind, 'krampus');
  assert.equal((await get(other)).visit, undefined, 'nobody else sees a visit');
  assert.equal((await post(sid, 'wrong')).status, 409);
  assert.deepEqual(await (await post(sid, visit.id)).json(), { visit: null });
  assert.equal((await get(sid)).visit, undefined);
  assert.equal(readJson(f.dir, 'foreman.json').visits[KYLE_ID], undefined);
  assert.ok(readJson(f.dir, 'foreman.json').pending.zed, "Zed's lock stays");
});
