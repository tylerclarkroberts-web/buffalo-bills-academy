// Hoedown prune: finished games are forgotten a month after they end, but never while a money move is still pending,
// and never an open table (lobby, playing, settling) however old.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Party, KEEP_ENDED_MS } from '../server/party/index.js';

test('prune drops month-old finished games only once every move landed, hourly from the tick', () => {
  let clock = Date.UTC(2026, 11, 6), saves = 0;
  const store = { players: {}, loadDoc: (k, d) => d, saveDoc: () => { saves++; } };
  const party = new Party({ store, accounts: {}, now: () => clock, tickMs: 0 });
  const old = clock - KEEP_ENDED_MS - 1;
  const done = (m) => ({ pid: 'p1', amount: -50, pool: 'pot', type: 'party-buyin', state: 'done', ...m });
  const row = (code, status, extra = {}) => ({ code, status, seats: [], money: { moves: [] }, ...extra });
  party.doc.tables = {
    OLD: row('OLD', 'done', { endedAt: old, money: { moves: [done(), done({ amount: 50, type: 'party-win' })] } }),
    GONE: row('GONE', 'cancelled', { endedAt: old }),
    QUIT: row('QUIT', 'abandoned', { endedAt: old }),
    HALF: row('HALF', 'done', { endedAt: old, money: { moves: [done(), done({ amount: 50, state: 'pending' })] } }),
    NEW: row('NEW', 'done', { endedAt: clock - 1000 }),
    LOBBY: row('LOBBY', 'lobby', { createdAt: old, money: { moves: [done()] } }),
    PAYING: row('PAYING', 'settling', { endedAt: old }),
    NOEND: row('NOEND', 'done'), // no endedAt: kept, never guessed old
  };
  assert.equal(party.escrow({ id: 'p1' }), 50, 'only the open lobby holds money');
  assert.equal(party.prune(), 3);
  assert.deepEqual(Object.keys(party.doc.tables).sort(), ['HALF', 'LOBBY', 'NEW', 'NOEND', 'PAYING']);
  assert.equal(saves, 1);
  assert.equal(party.prune(), 0); assert.equal(saves, 1, 'nothing removed, nothing saved');

  delete party.doc.tables.PAYING; // a fake settling game has nothing to settle: keep the tick's log clean
  party.doc.tables.NEW.endedAt = old;
  clock += 3599e3; party.tick(); assert.ok(party.doc.tables.NEW, 'not an hour yet');
  clock += 1e3; party.tick(); assert.equal(party.doc.tables.NEW, undefined, 'the hourly tick prunes');
});
