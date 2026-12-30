import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS, nextIndex, prevIndex, normalizePrefs, loadPrefs, savePrefs, KEY, fmtTime } from '../client/src/audio/fmPlaylist.js';
import { fmPlaying, setFmPlaying, subscribeFm, musicDuck } from '../client/src/audio/fmBus.js';

test('Bunkmeister FM has eight tracks, each with a title and a served URL', () => {
  assert.equal(TRACKS.length, 8);
  for (const t of TRACKS) {
    assert.ok(t.title && t.title.length > 2);
    assert.match(t.src, /^\/bunkmeister-fm\/\d\d-[a-z0-9-]+\.m4a$/);
    assert.ok(t.duration > 30);
  }
  assert.equal(new Set(TRACKS.map((t) => t.src)).size, 8);
});

test('the playlist loops forever: track 8 wraps to track 1, and previous wraps back', () => {
  assert.equal(nextIndex(0), 1);
  assert.equal(nextIndex(6), 7);
  assert.equal(nextIndex(7), 0);
  assert.equal(prevIndex(0), 7);
  assert.equal(prevIndex(3), 2);
  let i = 0;
  const seen = [];
  for (let k = 0; k < 17; k++) { seen.push(i); i = nextIndex(i); }
  assert.deepEqual(seen.slice(0, 8), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(seen[8], 0);
  assert.equal(seen[16], 0);
  assert.equal(nextIndex(99), 1); // bad stored index falls back to the first track
});

test('saved player settings are clamped and restored', () => {
  assert.deepEqual(normalizePrefs(null), { on: false, vol: 0.7, track: 0, pos: 0, open: false });
  assert.deepEqual(normalizePrefs({ on: true, vol: 4, track: 7, pos: 12.5, open: true }), { on: true, vol: 1, track: 7, pos: 12.5, open: true });
  assert.equal(normalizePrefs({ vol: -1 }).vol, 0);
  assert.equal(normalizePrefs({ track: 12 }).track, 0);
  assert.equal(normalizePrefs({ track: 3, pos: 9999 }).pos, 0); // past the end of the song: start it over
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v) };
  savePrefs(storage, { on: true, vol: 0.4, track: 5, pos: 30, open: false });
  assert.ok(mem.has(KEY));
  assert.deepEqual(loadPrefs(storage), { on: true, vol: 0.4, track: 5, pos: 30, open: false });
  mem.set(KEY, '{broken');
  assert.equal(loadPrefs(storage).track, 0);
  assert.equal(fmtTime(236), '3:56');
});

function fakeCtx() {
  const calls = [];
  const param = () => ({
    value: 1,
    cancelScheduledValues() {},
    setTargetAtTime(v) { this.value = v; calls.push(v); },
  });
  return { currentTime: 0, calls, createGain: () => ({ gain: param(), connect(d) { this.dest = d; return d; } }) };
}

test('fmBus: game music ducks while FM plays and comes back when it pauses', () => {
  setFmPlaying(false);
  const ctx = fakeCtx();
  const dest = {};
  const duck = musicDuck(ctx, dest);
  assert.equal(duck.dest, dest);
  assert.equal(duck.gain.value, 1);
  const seen = [];
  const off = subscribeFm((on) => seen.push(on));
  setFmPlaying(true);
  assert.equal(fmPlaying(), true);
  assert.equal(duck.gain.value, 0);
  setFmPlaying(true); // no duplicate notification
  setFmPlaying(false);
  assert.equal(duck.gain.value, 1);
  assert.deepEqual(seen, [false, true, false]);
  off();
  setFmPlaying(true);
  assert.deepEqual(seen, [false, true, false]);
  setFmPlaying(false);
});

test('fmBus: a duck created while FM is already playing starts silent', () => {
  setFmPlaying(true);
  const duck = musicDuck(fakeCtx());
  assert.equal(duck.gain.value, 0);
  setFmPlaying(false);
  assert.equal(duck.gain.value, 1);
});
