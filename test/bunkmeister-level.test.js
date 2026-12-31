import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const player = (id, level) => ({ id, pokerStatus: { level } });

test('Bunkmeister FM UI and audio unlock at poker level 2, with one unlock notification', async (t) => {
  const mem = new Map([['bba.bunkmeister', JSON.stringify({ on: true, open: true, vol: 0.7, track: 1, pos: 0 })]]);
  let coarse = false;
  let created = 0;
  const handlers = {};
  globalThis.window = new EventTarget();
  window.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  window.matchMedia = () => ({ matches: coarse, addEventListener() {}, removeEventListener() {} });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaSession: { setActionHandler(n, f) { handlers[n] = f; } } } });
  globalThis.Audio = class extends EventTarget {
    constructor() { super(); created++; }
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
  let me = player('new', 1);
  t.mock.method(globalThis, 'fetch', async (url) => ({
    ok: true,
    json: async () => String(url).endsWith('/auth/config') ? { google: false, dev: false, guest: true } : me,
  }));

  const vite = await createServer({ root, configFile: path.join(root, 'vite.config.js'), logLevel: 'silent', server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try {
    const ui = await vite.ssrLoadModule('/client/src/audio/BunkmeisterPlayer.jsx');
    const engine = await vite.ssrLoadModule('/client/src/audio/fmEngine.js');
    const api = await vite.ssrLoadModule('/client/src/api.js');
    const access = await vite.ssrLoadModule('/client/src/audio/fmAccess.js');
    const bus = await vite.ssrLoadModule('/client/src/audio/fmBus.js');
    const { fm, state, bootFm } = engine;
    const render = () => [
      React.createElement(ui.default, { key: 'p' }),
      React.createElement(ui.BunkmeisterHeaderPill, { key: 'h' }),
      React.createElement(ui.BunkmeisterEntry, { key: 'c' }),
      React.createElement(ui.BunkmeisterEntry, { key: 'v', variant: 'promo' }),
    ].map(e => renderToStaticMarkup(e)).join('');

    assert.equal(render(), '', 'hidden while the session is loading');
    await fm.play();
    assert.equal(created, 0, 'no audio before the session is known');

    await api.refreshSession();
    fm.setAccess(access.fmAvailable(me), { discard: true });
    for (coarse of [false, true]) assert.equal(render(), '', 'level 1 sees no FM UI');
    assert.equal(access.takeFmUnlockToast(me), false);

    bootFm();
    await fm.play();
    fm.toggle(); fm.next(); fm.prev();
    await fm.playTrack(2);
    await fm.openAndPlay();
    fm.setOpen(true);
    fm.setInMine(true); fm.setInMine(false);
    for (const e of ['pointerdown', 'keydown', 'touchend']) window.dispatchEvent(new Event(e));
    await Promise.resolve();
    assert.equal(created, 0);
    assert.equal(state().playing, false);
    assert.equal(state().wantOn, false);
    assert.equal(bus.fmPlaying(), false);
    assert.equal(JSON.parse(mem.get('bba.bunkmeister')).on, false);

    me = player('new', 2);
    await api.refreshSession();
    fm.setAccess(access.fmAvailable(me));
    assert.equal(state().playing, false, 'unlocking does not restore ignored playback');
    assert.equal(state().wantOn, false);
    coarse = false;
    let html = render();
    assert.match(html, /data-test="bunkmeister-player"/);
    assert.match(html, /data-test="bunkmeister-card"/);
    assert.match(html, /class="slots-promo bx-promo bmfm-promo"/);
    coarse = true;
    html = render();
    assert.match(html, /bmfm-hdr-pill/);
    coarse = false;

    await fm.openAndPlay();
    assert.equal(state().playing, true);
    assert.equal(bus.fmPlaying(), true);
    assert.equal(access.takeFmUnlockToast(me), true);
    assert.equal(access.takeFmUnlockToast(me), false);
    assert.equal(access.takeFmUnlockToast(player('new', 3)), false);
    assert.equal(access.takeFmUnlockToast(player('veteran', 3)), false, 'existing level 2+ players are not notified');

    // Another player on the same browser can get their own notification, even after being away.
    assert.equal(access.takeFmUnlockToast(player('away', 1)), false);
    assert.equal(access.takeFmUnlockToast(player('away', 3)), true);
    assert.equal(access.takeFmUnlockToast(player('away', 3)), false);

    fm.setInMine(true);
    assert.equal(fm._audio().paused, true);
    coarse = false;
    assert.doesNotMatch(renderToStaticMarkup(React.createElement(ui.default)), /bunkmeister-player/);
    fm.setInMine(false);
    await Promise.resolve();
    assert.equal(state().playing, true);

    // Switching to a locked account or signing out stops the station and blocks every control.
    fm.setAccess(false, { discard: true });
    assert.equal(fm._audio().paused, true);
    assert.equal(bus.fmPlaying(), false);
    await fm.play();
    handlers.play(); handlers.nexttrack(); handlers.previoustrack();
    for (const e of ['pointerdown', 'keydown', 'touchend']) window.dispatchEvent(new Event(e));
    fm.setInMine(true); fm.setInMine(false);
    await Promise.resolve();
    assert.equal(fm._audio().paused, true);
    assert.equal(state().playing, false);

    me = null;
    await api.refreshSession();
    for (coarse of [false, true]) assert.equal(render(), '');

    me = player('veteran', 3);
    await api.refreshSession();
    fm.setAccess(access.fmAvailable(me));
    coarse = false;
    assert.match(render(), /data-test="bunkmeister-pill"/);
    await fm.play();
    assert.equal(state().playing, true);
    fm.pause();

    for (const bad of [null, {}, player('x', 1), player('x', undefined), player('x', 'bad')]) {
      assert.equal(access.fmAvailable(bad), false);
    }
  } finally {
    await vite.close();
  }
});
