import test from 'node:test';
import assert from 'node:assert/strict';

test('Bunkmeister FM is silent underground and resumes the same track and position only if it was playing', async () => {
  const mem = new Map();
  const handlers = {};
  globalThis.window = new EventTarget();
  window.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaSession: { setActionHandler(n, f) { handlers[n] = f; } } } });
  globalThis.Audio = class extends EventTarget {
    paused = true;
    currentTime = 0;
    duration = 200;
    play() {
      if (this.paused) { this.paused = false; this.dispatchEvent(new Event('play')); }
      return Promise.resolve();
    }
    pause() {
      if (!this.paused) { this.paused = true; this.dispatchEvent(new Event('pause')); }
    }
  };
  const { fm, state, bootFm } = await import('../client/src/audio/fmEngine.js');
  const { fmPlaying } = await import('../client/src/audio/fmBus.js');
  fm.setAccess(true);
  bootFm();

  await fm.play();
  fm.next();
  await Promise.resolve();
  const a = fm._audio();
  a.currentTime = 37.5;
  const src = a.src;
  assert.equal(state().playing, true);
  assert.equal(fmPlaying(), true);

  fm.setInMine(true);
  assert.equal(a.paused, true);
  assert.equal(state().inMine, true);
  assert.equal(fmPlaying(), false);
  window.dispatchEvent(new Event('pointerdown'));
  window.dispatchEvent(new Event('keydown'));
  window.dispatchEvent(new Event('touchend'));
  await fm.play();
  fm.toggle();
  await fm.openAndPlay();
  fm.next(); fm.prev();
  handlers.play(); handlers.nexttrack(); handlers.previoustrack(); handlers.pause();
  handlers.seekto({ seekTime: 3 });
  await Promise.resolve();
  assert.equal(a.paused, true);
  assert.equal(fmPlaying(), false);
  assert.equal(a.src, src);
  assert.equal(a.currentTime, 37.5);

  // Transitioning between mining scenes keeps it suspended.
  fm.setInMine(true);
  assert.equal(a.paused, true);
  fm.setInMine(false);
  await Promise.resolve();
  assert.equal(a.paused, false);
  assert.equal(state().inMine, false);
  assert.equal(state().track, 1);
  assert.equal(a.src, src);
  assert.equal(a.currentTime, 37.5);
  assert.equal(fmPlaying(), true);

  fm.pause();
  fm.setInMine(true);
  window.dispatchEvent(new Event('pointerdown'));
  fm.setInMine(false);
  await Promise.resolve();
  assert.equal(a.paused, true);
  assert.equal(state().playing, false);
  assert.equal(fmPlaying(), false);
  assert.equal(a.currentTime, 37.5);

  // Entering while playback is still starting pauses it, and leaving resumes it.
  const pending = fm.play();
  fm.setInMine(true);
  await pending;
  assert.equal(a.paused, true);
  assert.equal(fmPlaying(), false);
  fm.setInMine(false);
  await Promise.resolve();
  assert.equal(state().playing, true);
  fm.pause();
});
