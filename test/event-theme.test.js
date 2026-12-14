// Desert Resort Night (Thanksgiving 2026, over): the skin copy that still ships stays neutral.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('the skin copy stays a neutral desert-resort look: no caricature language', () => {
  const files = [
    'client/src/themes/desert-resort.css',
    'client/src/themes/event-theme.js',
    'server/engine/event-theme.js',
    'client/src/themes/event-store.js',
    'client/src/table/Dealer.jsx',
    'client/src/avatar/Bust.jsx',
  ].map((f) => readFileSync(path.join(ROOT, f), 'utf8')).join('\n').toLowerCase();
  for (const word of ['headdress', 'war paint', 'tomahawk', 'teepee', 'tipi', 'wigwam', 'redskin', 'squaw', 'powwow', 'indian casino', 'chief ', 'sacred']) {
    assert.equal(files.includes(word), false, `forbidden term: ${word}`);
  }
  assert.match(files, /desert resort night/);
});
