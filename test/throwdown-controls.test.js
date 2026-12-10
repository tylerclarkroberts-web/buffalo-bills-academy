// Thorax Throwdown controls: up (stick up, W, ArrowUp, gamepad stick/d-pad up) is only a direction. Jumping comes only
// from the Jump button, the jump keys (Space/C/I) and the gamepad's X/Y.
// Plus the C-stick (touch ring, keys, right stick) and Grab (button, keys, bumpers).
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

// ---------------------------------------------------------------- C-stick and Grab
const ring = { getBoundingClientRect: () => ({ left: 20, top: 70, width: 92, height: 92 }) }; // centre (66, 116), r 46
const at = (dx, dy, id = 7) => ({ pointerId: id, clientX: 66 + dx, clientY: 116 + dy });

test('C-stick (touch ring): a quick flick reaches the game for a couple of frames, even if it is over before the next frame', () => {
  const c = new Controls();
  c.cstickDown(at(0, 0), ring); c.cstickMove(at(30, 2)); c.cstickUp(at(30, 2)); // all between two frames
  let i = c.read();
  assert.equal(i.smashX, 1); assert.equal(i.smashY, 0); assert.equal(i.attack, false, 'no A needed');
  assert.equal(c.read().smashX, 1, 'latched for a second frame');
  assert.equal(c.read().smashX, 0, 'then gone');
  // up / down / left
  for (const [dx, dy, k, v] of [[0, -30, 'smashY', 1], [0, 30, 'smashY', -1], [-30, 0, 'smashX', -1]]) {
    c.cstickDown(at(0, 0), ring); c.cstickMove(at(dx, dy)); i = c.read(); c.cstickUp(at(dx, dy));
    assert.equal(i[k], v, `${dx},${dy} -> ${k} ${v}`);
    c.read(); c.read();
  }
  // inside the dead zone: nothing
  c.cstickDown(at(0, 0), ring); c.cstickMove(at(10, 8)); i = c.read();
  assert.equal(i.smashX, 0); assert.equal(i.smashY, 0);
  c.cstickUp(at(10, 8));
});

test('C-stick held: the direction stays set every frame (that is what charges the smash) until the thumb comes back or lifts', () => {
  const c = new Controls();
  c.cstickDown(at(0, 0), ring); c.cstickMove(at(35, 0));
  for (let k = 0; k < 30; k++) assert.equal(c.read().smashX, 1, `frame ${k}`);
  c.cstickMove(at(2, 1)); // back to the middle: released
  c.read(); c.read();
  assert.equal(c.read().smashX, 0);
  c.cstickMove(at(0, -35)); assert.equal(c.read().smashY, 1, 'pushed again, up this time');
  c.cstickUp(at(0, -35)); c.read(); c.read();
  assert.deepEqual([c.read().smashX, c.read().smashY], [0, 0]);
  // the move stick and the C-stick work at the same time (two thumbs)
  c.stickDown({ pointerId: 1, clientX: 100, clientY: 300 }, zone); c.stickMove({ pointerId: 1, clientX: 40, clientY: 300 }, zone);
  c.cstickDown(at(0, 0, 2), ring); c.cstickMove(at(0, 35, 2));
  const i = c.read();
  assert.ok(i.x < -0.8); assert.equal(i.smashY, -1);
});

test('C-stick keys (T F G H, numpad 8 4 2 6) and Grab keys (O, E); W is only up', () => {
  const c = new Controls();
  for (const [code, k, v] of [['KeyT', 'smashY', 1], ['KeyG', 'smashY', -1], ['KeyF', 'smashX', -1], ['KeyH', 'smashX', 1], ['Numpad8', 'smashY', 1], ['Numpad2', 'smashY', -1], ['Numpad4', 'smashX', -1], ['Numpad6', 'smashX', 1]]) {
    c.keys.clear(); c.keys.add(code);
    const i = c.read(); assert.equal(i[k], v, code); assert.equal(i.attack, false, `${code} needs no A`);
  }
  for (const code of ['KeyO', 'KeyE']) { c.keys.clear(); c.keys.add(code); assert.equal(c.read().grab, true, `${code} grabs`); }
  c.keys.clear(); c.keys.add('KeyW');
  const w = c.read(); assert.equal(w.y, 1); assert.equal(w.grab, false); assert.equal(w.smashY, 0); assert.equal(w.jump, false);
});

test('Grab button, and the gamepad: right stick is the C-stick, bumpers grab, triggers guard', () => {
  const c = new Controls();
  c.btnDown('grab', { currentTarget: {} }); assert.equal(c.read().grab, true);
  c.btnUp('grab', {}); assert.equal(c.read().grab, false);
  const pad = { axes: [0, 0, 0.9, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };
  const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [pad] }, configurable: true });
  try {
    let i = c.read(); assert.equal(i.smashX, 1); assert.equal(i.attack, false);
    pad.axes = [0, 0, 0, -0.9]; i = c.read(); assert.equal(i.smashY, 1, 'right stick up');
    pad.axes = [0, 0, 0, 0];
    for (const b of [4, 5]) { pad.buttons[b] = { pressed: true }; i = c.read(); assert.equal(i.grab, true, `bumper ${b} grabs`); assert.equal(i.shield, false); pad.buttons[b] = { pressed: false }; }
    for (const b of [6, 7]) { pad.buttons[b] = { pressed: true }; i = c.read(); assert.equal(i.shield, true, `trigger ${b} guards`); assert.equal(i.grab, false); pad.buttons[b] = { pressed: false }; }
  } finally { if (had) Object.defineProperty(globalThis, 'navigator', had); else delete globalThis.navigator; }
});
