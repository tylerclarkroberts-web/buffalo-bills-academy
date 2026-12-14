// The Foreman typing test on phone keyboards: composed words, autocorrect and predictive text count as honest typing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TYPING_PROMPT, emptyTypingTrace, recordTypingInput, endTypingComposition, verifyTypingTrace, shouldBlockTypingInput, publicTypingTrace } from '../server/foremanTyping.js';

/** A composing keyboard (Gboard etc.) re-sends the word so far with each key, then ends the composition. */
function composeWord(trace, word) {
  for (let i = 1; i <= word.length; i++) recordTypingInput(trace, 'insertCompositionText', word.slice(0, i));
  endTypingComposition(trace);
}

test('phone keyboards that compose words are counted letter by letter, not as dumps', () => {
  const tr = emptyTypingTrace();
  for (const w of TYPING_PROMPT.split(' ')) { composeWord(tr, w); recordTypingInput(tr, 'insertText', ' '); }
  const text = TYPING_PROMPT + ' ';
  assert.equal(tr.maxInsert, 1); assert.equal(tr.chars, text.length); assert.equal(tr.inserts, text.length);
  assert.deepEqual(verifyTypingTrace(text, publicTypingTrace(tr)), { ok: true, fail: null });
  assert.ok(!('comp' in publicTypingTrace(tr)), 'the composing word is not sent');
});

test('a backspace inside a composition is a delete; a tapped suggestion or in-place rewrite does not count as typing', () => {
  const tr = emptyTypingTrace();
  recordTypingInput(tr, 'insertCompositionText', 'T'); recordTypingInput(tr, 'insertCompositionText', 'Ty');
  recordTypingInput(tr, 'insertCompositionText', 'T');
  assert.deepEqual([tr.inserts, tr.chars, tr.deletes], [2, 2, 1]);
  recordTypingInput(tr, 'insertCompositionText', 'Tyler'); // suggestion: 4 letters at once
  assert.deepEqual([tr.inserts, tr.chars, tr.maxInsert, tr.blocked], [2, 2, 1, 1]);
  recordTypingInput(tr, 'insertCompositionText', 'Taylor'); // autocorrect rewrote it
  assert.deepEqual([tr.inserts, tr.blocked], [2, 2]);
  recordTypingInput(tr, 'insertCompositionText', 'Ta'); // shorter but not a prefix: rewrite, not typing
  assert.equal(tr.inserts, 2);
});

test('a multi-letter insertText from autocorrect or predictive text is stopped before it lands, so honest typing after it still passes', () => {
  assert.equal(shouldBlockTypingInput('insertText', 'number '), true);
  assert.equal(shouldBlockTypingInput('insertReplacementText', 'number'), true);
  assert.equal(shouldBlockTypingInput('insertText', '. '), false, "iOS double-space period still allowed");
  const tr = emptyTypingTrace();
  assert.equal(recordTypingInput(tr, 'insertText', 'Tyler ').blocked, true); // the page prevents it: nothing typed
  for (const ch of TYPING_PROMPT) recordTypingInput(tr, 'insertText', ch);
  assert.deepEqual(verifyTypingTrace(TYPING_PROMPT, publicTypingTrace(tr)), { ok: true, fail: null });
});
