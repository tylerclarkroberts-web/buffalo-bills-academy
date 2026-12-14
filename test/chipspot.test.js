// Bet chip placement on the phone felt (client/src/table/chipspot.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chipSpot, rectAt } from '../client/src/table/chipspot.js';

const hit = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
// a 351×479 phone felt box, like the six-seat table in the browser checks
const felt = { cx: 175, cy: 263, rx: 140, ry: 153 };
const chip = { hw: 30, hh: 11 };

test('a chip lands on the felt, clear of every block, close to its seat', () => {
  const seat = rectAt(70, 190, 48, 50); // upper-left seat with its name plate
  const board = { x0: 98, x1: 252, y0: 250, y1: 290 };
  const pot = { x0: 110, x1: 240, y0: 298, y1: 326 };
  const blocks = [seat, board, pot];
  const at = chipSpot({ from: { x: 70, y: 190 }, chip, blocks, felt });
  assert.equal(at.clear, true);
  const r = rectAt(at.x, at.y, chip.hw, chip.hh);
  for (const b of blocks) assert.equal(hit(r, b), false);
  assert.ok(((at.x - felt.cx) / felt.rx) ** 2 + ((at.y - felt.cy) / felt.ry) ** 2 <= 1, 'on the felt');
  assert.ok(Math.hypot(at.x - 70, at.y - 190) < 110, 'still next to its own seat');
});

test('chip piles: change stays loose, and every chip is counted', async () => {
  const { chipPiles } = await import('../client/src/util.js');
  const counts = (n) => chipPiles(n).map((p) => p[1]);
  assert.deepEqual(counts(525), [5, 9, 7, 3]); // 5×1 + 9×5 + 7×25 + 3×100
  assert.deepEqual(counts(16), [6, 2]);
  assert.deepEqual(counts(2), [2]);
  assert.deepEqual(counts(0), []);
  assert.ok(chipPiles(1e9).every((p) => p[1] <= 10) && chipPiles(1e9).length <= 8);
});
