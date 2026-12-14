import assert from 'node:assert/strict';
import test from 'node:test';
import { simSteps } from '../client/src/bj/povScene.js';
import { initialPreviewState, previewStep, previewView, previewTouchesLedger } from '../client/src/bj/povPreview.js';

test('a long frame drop advances at most two fixed steps, never a skip ahead', () => {
  const { steps, acc } = simSteps(0.5, 1 / 60, 2);
  assert.equal(steps, 2);
  assert.ok(acc > 0.4, `leftover ${acc} stays in the accumulator`);
});

test('the preview loop gets a new deal number each hand, including a loop back to the first script', () => {
  let s = initialPreviewState(0);
  s = previewStep(s, 'next-hand', 1);
  const first = s.dealNo;
  assert.equal(s.round.no, first);
  s = previewStep(s, 'next-hand', 2);
  const second = s.dealNo;
  s = previewStep(s, 'next-hand', 3);
  assert.ok(s.dealNo > second && second > first);
  const v = previewView(s, 3);
  assert.equal(v.round.no, s.dealNo);
  assert.equal(previewTouchesLedger(), false);
});
