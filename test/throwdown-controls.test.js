// Thorax Throwdown controls: up (stick up, W, ArrowUp, gamepad stick/d-pad up) is only a direction. Jumping comes only
// from the Jump button, the jump keys (Space/C/I) and the gamepad's X/Y.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.window ??= { addEventListener() {}, removeEventListener() {} };
const { Controls } = await import('../client/src/throwdown/controls.js');

const zone = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 300 }) };

test('stick up, W, ArrowUp and gamepad up never set jump', () => {
  const c = new Controls();
  for (const code of ['KeyW', 'ArrowUp']) {
    c.keys.clear(); c.keys.add(code);
    const i = c.read();
    assert.equal(i.y, 1, `${code} is up`); assert.equal(i.jump, false, `${code} does not jump`);
  }
  c.keys.clear();
  // touch stick dragged straight up
  c.stickDown({ pointerId: 1, clientX: 100, clientY: 200 }, zone);
  c.stickMove({ pointerId: 1, clientX: 100, clientY: 100 }, zone);
  let i = c.read();
  assert.ok(i.y > 0.8, 'stick up is up'); assert.equal(i.jump, false, 'stick up does not jump');
  c.stickUp({ pointerId: 1 });

  // gamepad: left stick up and d-pad up
  const pad = { axes: [0, -1, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };
  const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [pad] }, configurable: true });
  try {
    i = c.read();
    assert.ok(i.y > 0.8, 'gamepad stick up is up'); assert.equal(i.jump, false, 'gamepad stick up does not jump');
    pad.axes[1] = 0; pad.buttons[12] = { pressed: true };
    i = c.read();
    assert.equal(i.y, 1, 'd-pad up is up'); assert.equal(i.jump, false, 'd-pad up does not jump');
    pad.buttons[12] = { pressed: false };
    for (const b of [2, 3]) { pad.buttons[b] = { pressed: true }; assert.equal(c.read().jump, true, `gamepad button ${b} jumps`); pad.buttons[b] = { pressed: false }; }
  } finally { if (had) Object.defineProperty(globalThis, 'navigator', had); else delete globalThis.navigator; }
});

test('the Jump button and the jump keys (Space/C/I) jump', () => {
  const c = new Controls();
  for (const code of ['Space', 'KeyC', 'KeyI']) {
    c.keys.clear(); c.keys.add(code);
    assert.equal(c.read().jump, true, `${code} jumps`);
  }
  c.keys.clear();
  c.btnDown('jump', { currentTarget: {} });
  assert.equal(c.read().jump, true, 'the Jump button jumps');
  c.btnUp('jump', {});
  assert.equal(c.read().jump, false);
});
