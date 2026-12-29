import test from 'node:test';
import assert from 'node:assert/strict';

test('Hobbit Hole audio unlocks in a gesture, follows saved mute settings, and recovers from iOS interruption', async () => {
  const saved = { window: globalThis.window, localStorage: globalThis.localStorage };
  const store = new Map([['bba.slots.muted', '1']]);
  const contexts = [];
  class Param {
    constructor() { this.value = 1; }
    setValueAtTime(v) { this.value = v; }
    linearRampToValueAtTime(v) { this.value = v; }
    exponentialRampToValueAtTime(v) { this.value = v; }
    cancelScheduledValues() {}
  }
  class Context {
    constructor() { this.state = 'suspended'; this.currentTime = 0; this.sampleRate = 48000; this.destination = {}; this.started = []; contexts.push(this); }
    node() { return { connect() {}, disconnect() {}, gain: new Param(), frequency: new Param(), start: () => {}, stop() {} }; }
    createGain() { return this.node(); }
    createBiquadFilter() { return this.node(); }
    createBuffer(_c, n) { return { getChannelData: () => new Float32Array(n) }; }
    createBufferSource() { const n = this.node(); n.start = () => this.started.push('buffer'); return n; }
    createOscillator() { const n = this.node(); n.start = () => this.started.push('osc:' + this.state); return n; }
    resume() { this.resumes = (this.resumes || 0) + 1; if (this.allow !== false) this.state = 'running'; return Promise.resolve(); }
  }
  try {
    globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
    globalThis.window = { webkitAudioContext: Context };
    const a = await import('../client/src/slots/hobbitSfx.js?audio-test');
    assert.equal(a.isMuted(), true, 'first visit inherits the other slot machine mute');
    a.unlockHobbit(); a.hobbitSfx.spinStart();
    assert.equal(contexts.length, 0);

    a.setMuted(false);
    assert.equal(store.get('bba.hobbitSlots.muted'), '0');
    const c = contexts[0];
    assert.equal(c.state, 'running');
    assert.ok(c.started.includes('buffer'));

    for (const name of ['spinStart', 'reelStop', 'winSmall', 'winBig', 'cheapRentTrigger', 'bunkCreak', 'fiveInOneBed', 'jackpotTrigger', 'flip', 'jackpot']) {
      const before = c.started.length;
      a.hobbitSfx[name](1);
      assert.ok(c.started.length > before, name + ' makes sound');
    }

    a.setMuted(true);
    const mutedCount = c.started.length;
    a.hobbitSfx.spinStart(); a.hobbitSfx.winBig();
    assert.equal(c.started.length, mutedCount);
    // Another tab can change the saved preference.
    store.set('bba.hobbitSlots.muted', '0');
    assert.equal(a.isMuted(), false);

    c.state = 'interrupted';
    a.unlockHobbit();
    assert.equal(c.state, 'running');
    a.hobbitSfx.reelStop(0);
    assert.equal(c.started.at(-1), 'osc:running');

    c.state = 'closed';
    a.unlockHobbit();
    assert.equal(contexts.length, 2);
    a.silenceHobbit();
  } finally {
    if (saved.window === undefined) delete globalThis.window; else globalThis.window = saved.window;
    if (saved.localStorage === undefined) delete globalThis.localStorage; else globalThis.localStorage = saved.localStorage;
  }
});
