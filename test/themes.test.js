// v23: multi-table themes. Pure rules (theme by table count, emotes, tea, table picking) plus the Japanese line
// bank and the 8-bit Japanese tunes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { themeForCount, pickTables, nextTurn, MAX_TABLES } from '../client/src/themes/theme-core.js';
import { JP_TUNES, compileJP } from '../client/src/table/tunes-jp.js';

test('theme follows the number of tables', () => {
  assert.equal(themeForCount(0), 'saloon');
  assert.equal(themeForCount(1), 'saloon');
  assert.equal(themeForCount(2), 'jade');
  assert.equal(themeForCount(3), 'anime');
  assert.equal(themeForCount(4), 'arcade');
  assert.equal(themeForCount(9), 'arcade');
  assert.equal(themeForCount(undefined), 'saloon');
  for (const n of [1, 2, 3, 4]) assert.equal(themeForCount(n, { plain: true }), 'saloon', 'themes off = the normal look');
});

test('picking tables: only seated, open ones, at most 4, in the order asked', () => {
  const T = (code, o = {}) => ({ code, seated: true, status: 'playing', ...o });
  const mine = [T('AAAA'), T('BBBB'), T('CCCC', { seated: false }), T('DDDD', { status: 'closed' }), T('EEEE'), T('FFFF'), T('GGGG')];
  assert.deepEqual(pickTables(mine), ['AAAA', 'BBBB', 'EEEE', 'FFFF']);
  assert.equal(pickTables(mine).length, MAX_TABLES);
  assert.deepEqual(pickTables(mine, ['eeee', 'CCCC', 'AAAA', 'DDDD', 'AAAA']), ['EEEE', 'AAAA']);
  assert.deepEqual(pickTables([], ['AAAA']), []);
});

test('next turn wraps around and skips the focused pane', () => {
  const codes = ['A', 'B', 'C', 'D'];
  assert.equal(nextTurn(codes, { A: true, C: true }, 'A'), 'C');
  assert.equal(nextTurn(codes, { A: true, C: true }, 'C'), 'A');
  assert.equal(nextTurn(codes, { B: true }, 'B'), 'B', 'only the focused one waiting: stays');
  assert.equal(nextTurn(codes, {}, 'A'), null);
  assert.equal(nextTurn([], {}, null), null);
});

test('8-bit Japanese tunes compile, stay in their scales, and credit their sources', () => {
  assert.ok(JP_TUNES.length >= 4);
  const NOTE = (m) => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][m % 12];
  for (const t of JP_TUNES) {
    const { events, beats } = compileJP(t);
    assert.equal(beats, t.bars.length * t.bpb);
    assert.ok(t.title && t.by && t.year, `${t.id} credits`);
    for (const e of events) {
      if (e.midi === undefined) continue;
      assert.ok(t.scale.includes(NOTE(e.midi)), `${t.id}: ${e.voice} ${NOTE(e.midi)} is outside ${t.scale.join(' ')}`);
    }
    assert.ok(events.some((e) => e.voice === 'lead8') && events.some((e) => e.voice === 'taiko') && events.some((e) => e.voice === 'koto'));
  }
  assert.throws(() => compileJP({ id: 'bad', bpb: 4, bars: [['A4:1', 'A2']] }), /expected 4/);
});
