import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { stickTurn, stickForward, stickSprint, stickPad, applyPadInput, STICK_SPRINT_AT } from '../client/src/mines/controls.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
// A point on the stick's circle at an angle: 90 degrees is straight forward (screen up is negative y).
const at = (deg, mag = 1) => [Math.cos(deg * Math.PI / 180) * mag, -Math.sin(deg * Math.PI / 180) * mag];
const oldForward = (y) => (Math.abs(y) < 0.12 ? 0 : -Math.sign(y) * Math.min(1, (Math.abs(y) - 0.12) / 0.88) ** 0.85);

test('a diagonal forward push walks at full speed and still turns', () => {
  for (const deg of [45, 135]) {
    const [x, y] = at(deg);
    const pad = stickPad(x, y);
    assert.ok(Math.abs(pad.f - 1) < 1e-9, deg + ' degrees: forward ' + pad.f);
    assert.equal(pad.t, stickTurn(x));
    assert.notEqual(pad.t, 0, 'diagonal still steers');
    assert.ok(Math.abs(oldForward(y) - 0.71) < 0.02, 'the old mapping lost speed here: ' + oldForward(y));
  }
  // shallower diagonals too, as long as the stick is at its edge
  for (const deg of [25, 60, 120, 155]) {
    const [x, y] = at(deg);
    assert.ok(Math.abs(stickForward(x, y) - 1) < 1e-9, deg + ' degrees');
  }
});

test('straight ahead is unchanged, and a partial diagonal follows the whole deflection', () => {
  assert.equal(stickForward(0, -1), 1);
  assert.equal(stickForward(0, -0.5), oldForward(-0.5));
  const [x, y] = at(45, 0.6);
  assert.ok(Math.abs(stickForward(x, y) - oldForward(-0.6)) < 1e-9, 'speed comes from the total deflection');
  assert.ok(stickForward(x, y) > oldForward(y), 'faster than the old vertical-only mapping');
});

test('pure sideways input turns in place with no forward speed', () => {
  for (const x of [-1, -0.8, -0.5, 0.5, 0.8, 1]) {
    for (const y of [0, 0.05, -0.05, 0.11, -0.11]) {
      const pad = stickPad(x, y);
      const l = Math.hypot(x, y), cx = l > 1 ? x / l : x; // the pad clamps to the stick's circle
      assert.equal(pad.f, 0);
      assert.equal(pad.t, stickTurn(cx));
      assert.equal(pad.run, false);
    }
  }
  assert.notEqual(stickPad(1, 0).t, 0);
});

test('backward works the same way: full speed straight back and on a full diagonal back', () => {
  assert.equal(stickForward(0, 1), -1);
  for (const deg of [225, 315]) {
    const [x, y] = at(deg);
    const pad = stickPad(x, y);
    assert.ok(Math.abs(pad.f + 1) < 1e-9, deg + ' degrees: forward ' + pad.f);
    assert.notEqual(pad.t, 0);
    assert.equal(pad.run, false, 'backing up never sprints');
  }
});

test('phone sprint starts at a full forward push and stays off at a partial push', () => {
  assert.equal(STICK_SPRINT_AT, 0.85);
  assert.equal(stickSprint(0, -1), true);
  assert.equal(stickSprint(0, -0.9), true);
  assert.equal(stickSprint(0, -0.85), true);
  assert.equal(stickSprint(0, -0.8), false);
  assert.equal(stickSprint(0, -0.5), false);
  assert.equal(stickSprint(0, 0), false);
  // full diagonal forward pushes sprint too; a sideways push does not
  assert.equal(stickSprint(...at(45)), true);
  assert.equal(stickSprint(...at(135)), true);
  assert.equal(stickSprint(1, 0), false);
  assert.equal(stickSprint(0, 1), false);
  assert.equal(stickPad(0, -1).run, true);
});

test('phone sprint stays disabled during a Heeshee Mazode chase', () => {
  assert.equal(stickSprint(0, -1, true), false);
  assert.equal(stickPad(...at(45), { chasing: true }).run, false);
  assert.equal(stickPad(0, -1, { chasing: true }).f, 1, 'walking speed is unchanged during the chase');
  assert.equal(stickPad(0, -1, { chasing: false }).run, true);
  const mines = read('../client/src/mines/Mines.jsx');
  assert.ok(mines.includes('s.input.run = run === true && !s.chasing;'), 'the mine refuses a phone sprint while chasing');
  assert.ok(mines.includes("<MovePad apply={move} chasing={mazode?.phase === 'chase'} />"), 'the pad knows about the chase');
  const scene = read('../client/src/mines/scene.js');
  assert.ok(scene.includes('this.input.run && !this.chasing ? RUN_SPEED : WALK_SPEED'), 'the scene still walks during a chase');
});

test('the phone pad passes its sprint on, and letting go stops it', () => {
  const input = { f: 0, s: 0, t: 0, run: false };
  applyPadInput(input, 1, 0, true);
  assert.equal(input.run, true);
  applyPadInput(input, 0, 0);
  assert.equal(input.run, false);
  const mines = read('../client/src/mines/Mines.jsx');
  assert.ok(!mines.includes('onPointerLeave={release}'), 'turn buttons no longer stop when the thumb drifts off');
  assert.equal((mines.match(/className="m-turn"[^>]*onLostPointerCapture=\{release\}/g) || []).length, 2);
  assert.ok(!/className="m-turn"[^>]*onPointerLeave/.test(mines));
});

test('the SWING reach cue uses the same check as the swing itself', () => {
  const mines = read('../client/src/mines/Mines.jsx');
  assert.ok(mines.includes("if (mazodeRef.current?.phase !== 'chase' || !scene.heesheeInReach()) return false;"));
  assert.ok(mines.includes("mark(mazodeRef.current?.phase === 'chase' && !!sc && typeof sc.heesheeInReach === 'function' && sc.heesheeInReach());"));
  const css = read('../client/src/mines/mines.css');
  assert.ok(!css.includes('.m-movement .m-pad > .m-turn:first-child { align-self: flex-start; }'), 'turn buttons share a baseline');
});

test('portrait phones: the movement pad never swallows taps on HOLD TO MINE', () => {
  const css = read('../client/src/mines/mines.css').replace(/\/\*[\s\S]*?\*\//g, '');
  // Flatten the stylesheet into { media, selector, body } rules.
  const rules = [];
  const walk = (text, media) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf('{', i);
      if (open < 0) break;
      const head = text.slice(i, open).trim();
      let depth = 1, j = open + 1;
      while (j < text.length && depth > 0) { if (text[j] === '{') depth++; else if (text[j] === '}') depth--; j++; }
      const body = text.slice(open + 1, j - 1);
      if (head.startsWith('@media')) walk(body, head);
      else if (!head.startsWith('@')) for (const sel of head.split(',').map((s) => s.trim())) rules.push({ media, sel, body });
      i = j;
    }
  };
  walk(css, '');
  const prop = (body, name) => { const m = body.match(new RegExp('(?:^|;)\\s*' + name + '\\s*:\\s*([^;]+)')); return m ? m[1].trim() : null; };
  const px = (v) => { const m = v && v.match(/(-?\d+(?:\.\d+)?)px/); return m ? Number(m[1]) : null; };

  // The wrapper lets taps through its empty padding; only the pad and TILT take input.
  const movement = rules.find((r) => r.sel === '.m-movement' && !r.media);
  assert.ok(movement, '.m-movement rule exists');
  assert.equal(prop(movement.body, 'pointer-events'), 'none', '.m-movement padding must not intercept taps');
  for (const sel of ['.m-movement .m-pad', '.m-movement .m-tilt']) {
    const hit = rules.filter((r) => r.sel === sel && prop(r.body, 'pointer-events') === 'auto');
    assert.ok(hit.length > 0, sel + ' still receives taps');
  }

  // HOLD TO MINE stacks above the movement wrapper.
  const mine = rules.find((r) => r.sel === '.m-mine' && !r.media);
  const mineZ = Number(prop(mine.body, 'z-index')), moveZ = Number(prop(movement.body, 'z-index'));
  assert.ok(mineZ > moveZ, '.m-mine z-index ' + mineZ + ' must be above .m-movement z-index ' + moveZ);

  // The wrapper reaches 56px + 128px pad + 52px TILT padding = 236px up from the bottom.
  const moveBottom = px(prop(movement.body, 'bottom'));
  const padTop = px(prop(rules.find((r) => r.sel === '.m-stick' && !r.media).body, 'height'));
  const tiltPad = rules.find((r) => r.sel === '.m-movement:has(> .m-tilt.off)' && !r.media);
  const tiltRoom = tiltPad ? px(prop(tiltPad.body, 'padding-top')) || 0 : 0;
  const reach = moveBottom + padTop + tiltRoom;

  // On narrow (portrait) phones the action prompts sit above that reach.
  const narrow = (r) => /max-width:\s*640px/.test(r.media) && !/landscape/.test(r.media);
  for (const sel of ['.m-mine', '.m-door-prompt', '.m-npc']) {
    const placed = rules.filter((r) => r.sel === sel && narrow(r) && prop(r.body, 'bottom'));
    assert.ok(placed.length > 0, sel + ' is placed on narrow phones');
    const bottom = px(prop(placed[placed.length - 1].body, 'bottom'));
    assert.ok(bottom >= 244, sel + ' bottom ' + bottom + 'px must clear the movement pad (reaches ' + reach + 'px)');
    assert.ok(bottom >= reach, sel + ' bottom ' + bottom + 'px is below the movement pad top ' + reach + 'px');
  }
  // Portrait phones must not pull .m-mine back down.
  for (const r of rules.filter((r) => r.sel === '.m-mine' && /portrait/.test(r.media) && prop(r.body, 'bottom'))) {
    assert.ok(px(prop(r.body, 'bottom')) >= 244, 'portrait .m-mine bottom stays above the pad');
  }
});
