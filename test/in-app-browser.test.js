import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inAppBrowser } from '../client/src/inAppBrowser.js';

const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const WKWEBVIEW = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';

test('Safari and the Messages/Mail Safari sheet are fine; embedded web views are not', () => {
  assert.equal(inAppBrowser(SAFARI), false);
  assert.equal(inAppBrowser('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126 Safari/537.36'), false);
  assert.equal(inAppBrowser('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36'), false);
  assert.equal(inAppBrowser(WKWEBVIEW), true);
  assert.equal(inAppBrowser(SAFARI + ' [FBAN/FBIOS;FBAV/450.0]'), true);
  assert.equal(inAppBrowser('Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36'), true);
  assert.equal(inAppBrowser(''), false);
});
