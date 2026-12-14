import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultFurniture } from '../server/catalog/room.js';
import { roomContextLines } from '../client/src/room/dialogue.js';

test('a displayed item and a stored purchase prompt different lines, and only the owner hears about storage', () => {
  const empty = { placements: [], furniture: defaultFurniture() };
  const baseline = roomContextLines(empty);
  const specific = (view, visitor) => roomContextLines(view, visitor).filter(line => !baseline.includes(line));
  for (const [itemId, display] of [
    ['odd-anvil', { placements: [{ anchorId: 'floor', itemId: 'odd-anvil' }] }],
    ['furn-pokertable', { furniture: { ...empty.furniture, poker: { ...empty.furniture.poker, off: false } } }],
  ]) {
    const stored = { ...empty, owned: [itemId] };
    const publicDisplay = { ...empty, ...display };
    const privateDisplay = { ...publicDisplay, owned: [itemId] };
    const storedLines = specific(stored);
    const displayedLines = specific(privateDisplay);
    assert.ok(storedLines.length && displayedLines.length, itemId);
    assert.ok(displayedLines.every(line => !storedLines.includes(line)), itemId);
    assert.deepEqual(specific(stored, true), [], 'private inventory is suppressed in visitor preview');
    assert.deepEqual(specific(publicDisplay, true), displayedLines, 'visitors see what is on display');
    assert.deepEqual(specific(privateDisplay, true), displayedLines, 'preview matches the public room');
  }
});
