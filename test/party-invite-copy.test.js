// The GFR Party lobby's "Copy invite link" button: the clipboard API, the old execCommand way, the share sheet, and the
// link shown for copying by hand. Browser objects are faked here; the real thing was checked in WebKit and Chromium.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyLink, legacyCopy, partyUrl } from '../client/src/party/inviteCopy.js';

function fakeDoc({ exec = true } = {}) {
  const log = { appended: 0, removed: 0, exec: [], selected: null };
  const make = (tag) => {
    const el = { tag, attrs: {}, style: {}, value: '',
      setAttribute(k, v) { this.attrs[k] = v; },
      focus() {}, select() { log.selected = 'select'; },
      setSelectionRange(a, b) { log.selected = [a, b, this.value]; },
      remove() { log.removed++; }, closest() { return null; } };
    return el;
  };
  const doc = {
    body: { appendChild() { log.appended++; } },
    activeElement: null,
    createElement: make,
    execCommand(cmd) { log.exec.push({ cmd, selected: log.selected }); if (exec === 'throw') throw new Error('no'); return exec; },
  };
  return { doc, log };
}

test('partyUrl is the full party link on this site, without query or hash', () => {
  assert.equal(partyUrl('KC2L7', { origin: 'https://buffalobillsacademy.com', pathname: '/party/KC2L7', search: '?x=1', hash: '#y' }), 'https://buffalobillsacademy.com/party/KC2L7');
  assert.equal(partyUrl('a b', { origin: 'http://localhost:3000' }), 'http://localhost:3000/party/a%20b');
});

test('the clipboard API works: copied, and the text is the full URL', async () => {
  const wrote = [];
  const { doc, log } = fakeDoc();
  assert.equal(await copyLink('https://buffalobillsacademy.com/party/KC2L7', { clipboard: { writeText: async (s) => { wrote.push(s); } } }, doc), 'copied');
  assert.deepEqual(wrote, ['https://buffalobillsacademy.com/party/KC2L7']);
  assert.equal(log.removed, log.appended, 'the hidden textarea is cleaned up');
});

test('no clipboard API (some in-app browsers): the old copy runs inside the tap and copies', async () => {
  const { doc, log } = fakeDoc();
  const p = copyLink('https://buffalobillsacademy.com/party/KC2L7', {}, doc);
  assert.equal(log.exec.length, 1, 'execCommand ran synchronously, before anything was awaited');
  assert.deepEqual(log.exec[0], { cmd: 'copy', selected: [0, 43, 'https://buffalobillsacademy.com/party/KC2L7'] });
  assert.equal(await p, 'copied');
});

test('clipboard API refuses: falls back to the old copy', async () => {
  const { doc } = fakeDoc();
  assert.equal(await copyLink('u', { clipboard: { writeText: () => Promise.reject(new Error('NotAllowedError')) } }, doc), 'copied');
  const sync = fakeDoc();
  assert.equal(await copyLink('u', { clipboard: { writeText: () => { throw new Error('nope'); } } }, sync.doc), 'copied');
});

test('nothing can copy: the share sheet, then the manual link', async () => {
  const shared = [];
  const a = fakeDoc({ exec: false });
  assert.equal(await copyLink('https://x/party/AAA', { share: async (d) => { shared.push(d.url); } }, a.doc), 'shared');
  assert.deepEqual(shared, ['https://x/party/AAA']);
  const b = fakeDoc({ exec: false });
  assert.equal(await copyLink('u', { share: async () => { const e = new Error('cancel'); e.name = 'AbortError'; throw e; } }, b.doc), 'shared');
  const c = fakeDoc({ exec: false });
  assert.equal(await copyLink('u', {}, c.doc), 'manual');
  const d = fakeDoc({ exec: 'throw' });
  assert.equal(await copyLink('u', { share: async () => { throw new Error('nope'); } }, d.doc), 'manual');
  assert.equal(legacyCopy('u', fakeDoc({ exec: 'throw' }).doc), false);
});
