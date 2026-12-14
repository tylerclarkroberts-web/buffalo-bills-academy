// Admin dealer-POV preview: pure mock state, never a real table or ledger write.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PREVIEW_SEATS, initialPreviewState, previewStep, previewView, previewTouchesLedger } from '../client/src/bj/povPreview.js';

test('mock seats look like real players and never use Guntrad', () => {
  const v = previewView(initialPreviewState(0), 0);
  assert.equal(v.mock, true);
  assert.equal(v.house.pov, true);
  assert.equal(v.house.isMe, true);
  assert.equal(v.status, 'playing');
  assert.equal(v.seats.length, 4);
  assert.equal(v.canTip, false, 'real tip buttons stay off; tips are mock-only');
  const names = v.seats.map((s) => s.name);
  assert.deepEqual(names, PREVIEW_SEATS.map((s) => s.name));
  for (const s of v.seats) {
    assert.equal(s.avatar.kind, 'gen');
    assert.ok(s.avatar.seed);
    assert.doesNotMatch(JSON.stringify(s), /guntrad/i);
  }
  assert.doesNotMatch(JSON.stringify(v), /guntrad/i);
  assert.equal(previewTouchesLedger(), false);
});

function runUntil(state, now, pred, limit = 80) {
  let s = state, t = now;
  for (let i = 0; i < limit; i++) {
    s = previewStep(s, 'tick', t);
    if (pred(s, t)) return s;
    t += 400;
  }
  return s;
}

test('autopilot loops a hand: gestures land, then a settle, then the next deal', () => {
  let s = initialPreviewState(1000);
  s = runUntil(s, 1000, (x) => (x.log || []).some((e) => e.ev?.k === 'hit'));
  const kinds = new Set((s.log || []).map((e) => e.ev?.k).filter(Boolean));
  assert.ok(kinds.has('hit'), 'hit gesture is in the log');
  s = runUntil(s, 1000 + 400 * 20, (x) => (x.log || []).some((e) => e.ev?.k === 'stand') && (x.log || []).some((e) => e.ev?.k === 'double'));
  const later = new Set((s.log || []).map((e) => e.ev?.k));
  assert.ok(later.has('stand') && later.has('double'), `got ${[...later]}`);
  s = runUntil(s, 1000, (x) => x.last && x.last.results?.some((r) => r.out === 'blackjack' || r.out === 'bust'));
  assert.ok(s.last, 'the hand settled');
  assert.ok(s.last.results.some((r) => r.out === 'blackjack'), 'blackjack result');
  assert.ok(s.last.results.some((r) => r.out === 'bust'), 'bust result');
  const v = previewView(s, s.settledAt || 20000);
  assert.ok(v.last && v.round.phase === 'betting');
});
