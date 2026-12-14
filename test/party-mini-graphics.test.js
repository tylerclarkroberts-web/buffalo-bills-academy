import test from 'node:test';
import assert from 'node:assert/strict';
import { MINIGAMES } from '../server/party/minigames.js';
import { create as cart } from '../client/src/party/games/minecart.js';
import { trackCamera } from '../client/src/party/retro/minigameScene.js';
import { keyboard, keyHint } from '../client/src/party/retro/minigameKeys.js';

test('racing lanes converge in the distance and match collision coordinates at the rider', () => {
  for (const [w, h] of [[320, 480], [640, 900]]) {
    for (const [horizon, y] of [[h * .29, h * .78], [h * .31, h * .58]]) {
      const cam = trackCamera(w, horizon, y);
      assert.equal(cam.y(cam.scale(0)), y);
      for (const lane of [w * .2, w / 2, w * .8]) {
        assert.equal(cam.x(lane, cam.scale(0)), lane);
        assert.equal(cam.x(lane, 0), w / 2);
      }
      const far = cam.scale(600), near = cam.scale(90);
      assert.ok(cam.y(far) > horizon && cam.y(far) < cam.y(near) && cam.y(near) < y);
      assert.ok(cam.x(0, far) > cam.x(0, near) && cam.x(w, far) < cam.x(w, near));
    }
  }
});

test('Acid Express switches one lane per key or tap, stopping at both edges', () => {
  const game = cart({ w: 320, h: 480, seed: 13 });
  const keys = keyboard('minecart', null, game, 320, 480);
  for (const lane of [0, 0]) {
    keys.key('ArrowLeft', true); keys.key('ArrowLeft', false);
    assert.equal(game.lane, lane);
  }
  for (const lane of [1, 2, 2]) {
    game.down(267, 300); game.up(267, 300);
    assert.equal(game.lane, lane);
  }
});

test('keyboard cursor uses the same hit coordinates as touch, clamps at edges and releases on blur', () => {
  const hits = [];
  const keys = keyboard('lasso', null, { down: (x, y) => hits.push([x, y]) }, 320, 480);
  keys.key('ArrowRight', true); keys.update(1);
  keys.key(' ', true); keys.key(' ', false);
  keys.key('ArrowLeft', true); keys.key('ArrowRight', false);
  keys.update(.25); keys.reset(); keys.update(1); keys.key(' ', true);
  assert.deepEqual(hits, [[320, 240], [200, 240]]);
});

test('every mini game has a keyboard hint and timed button games accept Space', () => {
  for (const m of MINIGAMES) assert.ok(keyHint(m.id), m.id);
  for (const id of ['quickdraw', 'chili']) {
    let taps = 0;
    const keys = keyboard(id, null, { down: () => taps++ }, 320, 480);
    keys.key('ArrowLeft', true); keys.key(' ', true); keys.key(' ', false);
    assert.equal(taps, 1);
  }
});
