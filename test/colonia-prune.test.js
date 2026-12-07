// Colonia prune: a lobby nobody started in two weeks is dropped (it holds no money); a fresh lobby stays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Colonia, LOBBY_DAYS } from '../server/colonia/index.js';

test('prune drops lobbies older than two weeks and keeps fresh ones and running games', () => {
  const clock = Date.UTC(2026, 11, 6), old = clock - LOBBY_DAYS * 86400e3 - 1;
  const colonia = new Colonia({ store: { loadDoc: (k, d) => d, saveDoc() {} }, now: () => clock, tickMs: 0 });
  colonia.doc.tables = {
    STALE: { status: 'lobby', createdAt: old },
    FRESH: { status: 'lobby', createdAt: clock - 1000 },
    LONG: { status: 'playing', createdAt: old },
  };
  colonia.prune();
  assert.deepEqual(Object.keys(colonia.doc.tables).sort(), ['FRESH', 'LONG']);
});
