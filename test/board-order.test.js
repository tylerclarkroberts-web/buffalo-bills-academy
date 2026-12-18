// How a leaderboard table orders its rows (client/src/boardOrder.js): the first click on a heading puts the best
// figure first, the second turns it round, and a row with no figure stays at the bottom either way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boardOrder, nextSort } from '../client/src/boardOrder.js';
import { compareBattles } from '../client/src/battleRank.js';

const row = (id, name, v) => ({ id, name, v });
const col = { key: 'v', label: 'V', get: (r) => r.v };
const names = (rows, c, dir) => boardOrder(rows, c, dir).map((r) => r.name);

test('a figure sorts biggest first, then smallest first; a tie is by name and the rows are left alone', () => {
  const rows = [row('a', 'Ann', 5), row('b', 'Bo', 40), row('c', 'Cy', -12), row('d', 'Di', 40)];
  assert.deepEqual(names(rows, col, 'desc'), ['Bo', 'Di', 'Ann', 'Cy']);
  assert.deepEqual(names(rows, col, 'asc'), ['Cy', 'Ann', 'Bo', 'Di']);
  assert.deepEqual(rows.map((r) => r.name), ['Ann', 'Bo', 'Cy', 'Di'], 'the board is not reordered in place');
});

test('a zero is a figure and sorts between the gains and the losses; no figure is last both ways', () => {
  const rows = [row('a', 'Ann', null), row('b', 'Bo', 0), row('c', 'Cy', -3), row('d', 'Di', 9), row('e', 'Eve', NaN)];
  assert.deepEqual(names(rows, col, 'desc'), ['Di', 'Bo', 'Cy', 'Ann', 'Eve']);
  assert.deepEqual(names(rows, col, 'asc'), ['Cy', 'Bo', 'Di', 'Ann', 'Eve']);
});

test('clicking a heading: a new column starts with the best first, the same column flips', () => {
  assert.deepEqual(nextSort({ key: 'wealth', dir: 'desc' }, 'bugs'), { key: 'bugs', dir: 'desc' });
  assert.deepEqual(nextSort({ key: 'bugs', dir: 'desc' }, 'bugs'), { key: 'bugs', dir: 'asc' });
  assert.deepEqual(nextSort({ key: 'bugs', dir: 'asc' }, 'bugs'), { key: 'bugs', dir: 'desc' });
  assert.deepEqual(nextSort({ key: 'bugs', dir: 'asc' }, 'net'), { key: 'net', dir: 'desc' });
});

test('a column with a ranking rule of its own keeps it: win % first, and the other way on the second click', () => {
  const fight = (name, w, l) => ({ name, total: { w, l, d: 0, n: w + l, pct: w / (w + l) }, by: {} });
  const rows = [fight('Ada', 9, 12), fight('Bess', 12, 7), fight('Cy', 12, 9), fight('Dot', 1, 0)];
  const pct = { key: 'pct', label: 'Win %', get: (r) => r.total.pct, compare: (a, b) => compareBattles(a, b) };
  assert.deepEqual(names(rows, pct, 'desc'), ['Bess', 'Cy', 'Ada', 'Dot'], 'one fight does not top the board');
  assert.deepEqual(names(rows, pct, 'asc'), ['Dot', 'Ada', 'Cy', 'Bess']);
});
