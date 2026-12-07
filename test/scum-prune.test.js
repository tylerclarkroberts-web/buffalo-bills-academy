// Scum forgets finished tables: closed ones a day after closing, finished games after 30 days. Never lobby or playing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scum } from '../server/scum/index.js';

const DAY = 24 * 3600e3;

test('prune: closed after a day, over after 30 days, lobby and playing kept; at boot and hourly from tick', () => {
  const clock = { t: 1_800_000_000_000 };
  const old = clock.t - 40 * DAY;
  const tables = {
    OLDCLO: { code: 'OLDCLO', status: 'closed', createdAt: old, log: [{ t: clock.t - 2 * 3600e3 }], seats: [] }, // no closedAt: the recent last log line outranks the old createdAt
    NEWCLO: { code: 'NEWCLO', status: 'closed', createdAt: old, closedAt: clock.t - 3600e3, log: [], seats: [] },
    OLDOVR: { code: 'OLDOVR', status: 'over', createdAt: old, endedAt: clock.t - 31 * DAY, log: [], seats: [] },
    NEWOVR: { code: 'NEWOVR', status: 'over', createdAt: old, endedAt: clock.t - 29 * DAY, log: [], seats: [] },
    LOBBY1: { code: 'LOBBY1', status: 'lobby', createdAt: old, log: [], seats: [] },
    PLAYIN: { code: 'PLAYIN', status: 'playing', createdAt: old, round: null, log: [], seats: [] },
  };
  let saves = 0;
  const store = { loadDoc: () => ({ tables }), saveDoc: () => { saves++; } };
  const s = new Scum({ store, getPlayer: () => null, now: () => clock.t, tickMs: 0 });
  assert.deepEqual(Object.keys(s.doc.tables).sort(), ['LOBBY1', 'NEWCLO', 'NEWOVR', 'OLDCLO', 'PLAYIN']);
  assert.equal(saves, 1, 'boot saves once because something went');

  clock.t += 2 * DAY;
  s.tick();
  assert.deepEqual(Object.keys(s.doc.tables).sort(), ['LOBBY1', 'PLAYIN'], 'a tick an hour later sweeps again');
  assert.equal(saves, 2);
  s.tick();
  assert.equal(saves, 2, 'nothing removed, nothing saved');
});
