// Dec 27, 2026: one-time pardon of Kyle's pending heeshee-quit typing test w9s0r_x-p9za, which the old
// "5 seconds passed" rule handed out even though nothing showed he saw or heard the Heeshee Mazode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Foreman } from '../server/foreman.js';
import { migrateHeesheeQuitPardon, HEESHEE_QUIT_PARDON_ID, KYLE_ID, KYLE_LOCK_ID } from '../server/heesheeQuitPardon.js';
import { createApp } from '../server/app.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KYLE_LOCK = {
  id: 'w9s0r_x-p9za', kind: 'typing', reason: 'heeshee-quit', lines: ['You left the shift. File the report.'],
  prompt: 'Tyler Clark Roberts is number one. His eyes are number one. His heart is number one. His raw grit is number one. Tyler is number one.',
  promptIndex: 3, misses: 0, attemptStartedAt: null, at: 1798412497617,
};

function fixture(t, { kyle = true, lock = KYLE_LOCK } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-heeshee-quit-pardon-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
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
    bonuses: {}, notes: {}, typingLog: [],
  }));
  fs.writeFileSync(path.join(dir, 'migrations.json'), JSON.stringify({ done: { 'krampus kyle typing pardon v1': { at: 1 } } }));
  const boot = () => { const store = new Store(dir); const accounts = new Accounts({ store, now: Date.now }); return { store, foreman: new Foreman({ store, accounts, now: Date.now }), now: Date.now }; };
  return { dir, boot };
}
const readJson = (dir, f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));

test('pardon ids match the live lock', () => {
  assert.equal(KYLE_ID, '78cc8acb-ea3f-43e7-983e-7d16629bb4a5');
  assert.equal(KYLE_LOCK_ID, 'w9s0r_x-p9za');
});

test('Heeshee-quit pardon: clears exactly w9s0r_x-p9za for Kyle, leaves others alone, runs once', (t) => {
  const f = fixture(t);
  let s = f.boot();
  const playersBefore = fs.readFileSync(path.join(f.dir, 'players.json'), 'utf8');
  const zed = JSON.stringify(s.foreman.pending('zed')), amy = JSON.stringify(s.foreman.pending('amy'));
  assert.deepEqual(migrateHeesheeQuitPardon(s), { cleared: true });
  assert.equal(s.foreman.pending(KYLE_ID), null, 'Kyle can clock in again');
  assert.equal(JSON.stringify(s.foreman.pending('zed')), zed, "Zed's typing lock stays");
  assert.equal(JSON.stringify(s.foreman.pending('amy')), amy, "Amy's math lock stays");
  assert.equal(fs.readFileSync(path.join(f.dir, 'players.json'), 'utf8'), playersBefore, 'no money moves');
  const mig = readJson(f.dir, 'migrations.json');
  assert.equal(mig.done[HEESHEE_QUIT_PARDON_ID].cleared, true);
  assert.equal(mig.done[HEESHEE_QUIT_PARDON_ID].lockId, 'w9s0r_x-p9za');
  assert.ok(mig.done['krampus kyle typing pardon v1'], 'earlier migrations are kept');

  // Restart: no-op. A later, legitimate heeshee-quit lock for Kyle is not lifted.
  s = f.boot();
  const later = { ...KYLE_LOCK, id: 'laterLock123', at: 1798500000000 };
  const next = { ...s.foreman.doc, pending: { ...s.foreman.doc.pending, [KYLE_ID]: later } };
  s.store.saveDoc('foreman', next); s.foreman.doc = next;
  const before = fs.readFileSync(path.join(f.dir, 'foreman.json'), 'utf8');
  assert.deepEqual(migrateHeesheeQuitPardon(s), { skipped: 'done' });
  assert.equal(fs.readFileSync(path.join(f.dir, 'foreman.json'), 'utf8'), before);
  assert.equal(s.foreman.pending(KYLE_ID).id, 'laterLock123');
});

test('Heeshee-quit pardon: a different pending lock id for Kyle is not touched; no Kyle, nothing marked', (t) => {
  let f = fixture(t, { lock: { ...KYLE_LOCK, id: 'someOtherLock' } });
  let s = f.boot();
  assert.deepEqual(migrateHeesheeQuitPardon(s), { cleared: false });
  assert.equal(s.foreman.pending(KYLE_ID).id, 'someOtherLock');

  f = fixture(t, { lock: { ...KYLE_LOCK, kind: undefined, reason: 'quit', problem: { text: '2 + 2', answer: 4 } } });
  s = f.boot();
  assert.deepEqual(migrateHeesheeQuitPardon(s), { cleared: false });
  assert.equal(s.foreman.pending(KYLE_ID).id, 'w9s0r_x-p9za', 'same id but not a heeshee-quit typing lock: left alone');

  f = fixture(t, { lock: null });
  s = f.boot();
  assert.deepEqual(migrateHeesheeQuitPardon(s), { cleared: false });

  f = fixture(t, { kyle: false });
  s = f.boot();
  assert.deepEqual(migrateHeesheeQuitPardon(s), { skipped: 'no player' });
  assert.ok(!readJson(f.dir, 'migrations.json').done[HEESHEE_QUIT_PARDON_ID]);
  assert.ok(s.foreman.pending('zed'));
  assert.match(fs.readFileSync(path.join(root, 'server/app.js'), 'utf8'), /migrateHeesheeQuitPardon\(\{ store: service\.store, foreman, now: service\.now \}\)/, 'runs at boot');
});

test('Heeshee-quit pardon runs on app boot', async (t) => {
  const f = fixture(t);
  const r = createApp({ dataDir: f.dir, staticDir: path.join(f.dir, 'dist'), devLogin: true });
  t.after(() => { try { r.shutdown?.(); } catch { /* dir already gone */ } });
  const disk = readJson(f.dir, 'foreman.json');
  assert.equal(disk.pending[KYLE_ID], undefined, 'boot lifted the lock');
  assert.ok(disk.pending.zed, "Zed's lock stays");
  assert.equal(readJson(f.dir, 'migrations.json').done[HEESHEE_QUIT_PARDON_ID].cleared, true);
});
