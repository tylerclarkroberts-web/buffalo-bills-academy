// Old Bichos matches leave bichos.json: closed after a day, finished tutorials after a day, other finished matches after 30.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Bichos } from '../server/bichos/index.js';

const H = 3600e3, DAY = 24 * H;

test('prune drops old closed and finished matches, never lobbies or live ones, and runs at most hourly from tick', () => {
  let clock = Date.UTC(2026, 11, 6, 12), saves = 0;
  const t = (code, status, extra = {}) => ({ code, status, mode: 'friends', seats: [], createdAt: clock - 60 * DAY, ...extra });
  const doc = { bonus: { p1: { tutorial: { at: 1 } } }, tables: {
    OLDCLO: t('OLDCLO', 'closed', { closedAt: clock - DAY - 1 }),
    NEWCLO: t('NEWCLO', 'closed', { closedAt: clock - H }),
    LEGACY: t('LEGACY', 'closed', { turnAt: clock - 2 * DAY }),               // no closedAt: falls back to turnAt
    TUTOLD: t('TUTOLD', 'over', { mode: 'tutorial', endedAt: clock - DAY - 1 }),
    OVER29: t('OVER29', 'over', { endedAt: clock - 29 * DAY }),
    OVER31: t('OVER31', 'over', { endedAt: clock - 31 * DAY }),
    LOBBY0: t('LOBBY0', 'lobby'),
    PLAYIN: t('PLAYIN', 'playing', { turnAt: clock - 60 * DAY }),
  } };
  const store = { players: {}, loadDoc: () => doc, saveDoc: () => { saves++; } };
  const b = new Bichos({ store, now: () => clock, tickMs: 0 });
  assert.deepEqual(Object.keys(doc.tables).sort(), ['LOBBY0', 'NEWCLO', 'OVER29', 'PLAYIN']);
  assert.equal(saves, 1, 'boot saves once because something went');
  assert.deepEqual(doc.bonus, { p1: { tutorial: { at: 1 } } }, 'bonus claims are not tables');

  b.maps.set('NEWCLO', {});
  clock += DAY; b.tick();                                  // NEWCLO is now a day and an hour old
  assert.ok(!doc.tables.NEWCLO && !b.maps.has('NEWCLO'));
  assert.equal(saves, 2);

  doc.tables.NEWCLO = t('NEWCLO', 'closed', { closedAt: clock - 2 * DAY });
  clock += 30 * 60e3; b.tick();                            // only half an hour since the last prune
  assert.ok(doc.tables.NEWCLO);
  assert.equal(saves, 2, 'nothing removed, nothing saved');
});

test('real close paths stamp closedAt, so a lobby that sat for days survives its host leaving', () => {
  let clock = Date.UTC(2026, 11, 6, 12);
  const doc = { tables: {} }, p = { id: 'p1', name: 'Tyler' };
  const b = new Bichos({ store: { players: {}, loadDoc: () => doc, saveDoc() {} }, now: () => clock, tickMs: 0 });
  const { code } = b.create(p, { mode: 'friends' });
  clock += 3 * DAY; b.leave(p, code);
  assert.equal(doc.tables[code].closedAt, clock);
  clock += 2 * H; b.tick();
  assert.deepEqual(b.leave(p, code), { ok: true, closed: true }, 'a second leave still finds it');
  clock += DAY; b.tick();
  assert.ok(!doc.tables[code]);

  const cpu = b.create(p, { mode: 'cpu' }).code;
  clock += H; b.create(p, { mode: 'cpu' });                 // a new quick match closes the old one
  assert.equal(doc.tables[cpu].closedAt, clock);
});
