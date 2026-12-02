import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {
  DEFAULT_SETTINGS, cleanSettings, loadSettings, saveSettings, STORAGE_KEY,
  isNearSquare, isTallNarrow, needsRotatePrompt, isLargeScreen, thumbPockets,
  graphicsTier, graphicsOpts, stickValue, STICK_RADIUS, STICK_DEAD,
  lookDelta, hitRole, createPointerMap, bindPad, applyPadLayout, LOOK_BASE,
  PAD_BUTTONS, HUD_BAND, stickFollow, STICK_FOLLOW, aimGrip, ASSIST_GRIP, ASSIST_CONE, adsOnRelease, TAP_MS, BUTTON_SLOP,
  haptic, canHaptic, SETTINGS_V,
} from '../client/src/mines/elhalo/controls.js';
import { PAD_ICONS, ICON_SIZE, iconPath } from '../client/src/mines/elhalo/padIcons.js';

test('rotate prompt: only tall narrow phones, never a near-square unfolded Duo', () => {
  assert.equal(isTallNarrow(390, 844), true);
  assert.equal(needsRotatePrompt(390, 844), true);
  assert.equal(needsRotatePrompt(360, 660), true, 'folded outer is still a tall phone');
  assert.equal(isNearSquare(1000, 900), true);
  assert.equal(isNearSquare(900, 1000), true);
  assert.equal(needsRotatePrompt(1000, 900), false);
  assert.equal(needsRotatePrompt(900, 1000), false);
  assert.equal(needsRotatePrompt(844, 390), false, 'landscape phone: already sideways');
  assert.equal(isLargeScreen(1000, 900), true);
  assert.equal(isLargeScreen(390, 844), false);
});

test('thumb pockets stay in reach on a big screen instead of the far corners', () => {
  const phone = thumbPockets(844, 333, { l: 0, r: 0, b: 0 });
  assert.ok(phone.stick.left >= 10 && phone.acts.right >= 10);
  assert.ok(phone.lookRight === 422);
  const duo = thumbPockets(1000, 900, { l: 0, r: 0, b: 20 });
  assert.equal(duo.large, true);
  assert.ok(duo.stick.width <= 360, 'stick pocket does not stretch across a 1000px panel');
  assert.ok(duo.acts.width <= 230);
  assert.ok(duo.stick.left >= 20, 'inset from the far left corner');
  assert.ok(duo.acts.right >= 20, 'inset from the far right corner');
  assert.ok(duo.stick.left + duo.stick.width < 500, 'left thumb stays on the left half');
  assert.ok(1000 - duo.acts.right - duo.acts.width > 500, 'right thumb stays on the right half');
});

test('graphics: phones stay on the light tier; a big or strong screen steps up', () => {
  assert.equal(graphicsTier({ w: 390, h: 844, coarse: true, dpr: 3, cores: 6 }), 'low');
  assert.equal(graphicsTier({ w: 1000, h: 900, coarse: true, dpr: 2, cores: 6 }), 'high');
  assert.equal(graphicsTier({ w: 1280, h: 720, coarse: false, dpr: 2, cores: 8 }), 'high');
  assert.equal(graphicsTier({ w: 900, h: 600, coarse: false, dpr: 1, cores: 2 }), 'med');
  assert.equal(graphicsTier({ w: 844, h: 390, coarse: true, reduceMotion: true }), 'low');
  assert.equal(graphicsOpts('high').dpr, 2);
  assert.ok(graphicsOpts('low').scale > 1.25, 'phones start sharper than the old fixed 1.25');
  assert.equal(graphicsOpts('low').phoneDogs, true);
  assert.ok(graphicsOpts('high').particles > graphicsOpts('low').particles);
  assert.ok(graphicsOpts('low').far < graphicsOpts('high').far);
});

test('settings clamp, default auto-fire off, and survive localStorage', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.equal(loadSettings(storage).autoFire, false);
  const saved = saveSettings({ hipSens: 9, adsSens: 0.1, accel: -2, assist: 4, autoFire: 1, invert: 'yes' }, storage);
  assert.equal(saved.hipSens, 2.4);
  assert.equal(saved.adsSens, 0.4);
  assert.equal(saved.accel, 0);
  assert.equal(saved.assist, 1);
  assert.equal(saved.autoFire, true);
  assert.equal(saved.invert, true);
  assert.equal(store.get(STORAGE_KEY).includes('hipSens'), true);
  assert.deepEqual(loadSettings(storage), saved);
  assert.equal(cleanSettings(null).hipSens, DEFAULT_SETTINGS.hipSens);
});

test('stick dead zone: small wiggles do not move you; the knob still follows', () => {
  const still = stickValue(3, 0);
  assert.equal(still.x, 0);
  assert.equal(still.y, 0);
  assert.ok(still.knobX > 0);
  const half = stickValue(STICK_RADIUS / 2, 0);
  assert.ok(half.x > 0 && half.x < 1);
  const full = stickValue(200, 0);
  assert.ok(Math.abs(full.x - 1) < 1e-9);
  assert.equal(full.knobX, STICK_RADIUS);
  const dead = stickValue(STICK_RADIUS * STICK_DEAD, 0);
  assert.equal(dead.x, 0);
});

test('look: hip/ADS sliders, mild acceleration, assist slowdown, invert', () => {
  const hip = lookDelta(10, 0, { settings: { hipSens: 1, adsSens: 1, accel: 0, assist: 0 } });
  const ads = lookDelta(10, 0, { settings: { hipSens: 1, adsSens: 0.5, accel: 0, assist: 0 }, zoom: true });
  assert.ok(Math.abs(hip.yaw + 10 * LOOK_BASE) < 1e-9);
  assert.ok(Math.abs(ads.yaw) < Math.abs(hip.yaw));
  const flick = lookDelta(40, 0, { settings: { hipSens: 1, accel: 0.35, assist: 0 } });
  const slow = lookDelta(2, 0, { settings: { hipSens: 1, accel: 0.35, assist: 0 } });
  assert.ok(Math.abs(flick.yaw / 40) > Math.abs(slow.yaw / 2), 'flicks are a little faster per pixel');
  const raw = lookDelta(10, 0, { settings: { assist: 0.4 }, aiming: false });
  const aided = lookDelta(10, 0, { settings: { assist: 0.4 }, aiming: true });
  assert.ok(Math.abs(aided.yaw) < Math.abs(raw.yaw), 'aim assist slows the look on a target');
  const inv = lookDelta(0, 10, { settings: { invert: true, accel: 0, assist: 0 } });
  const nrm = lookDelta(0, 10, { settings: { invert: false, accel: 0, assist: 0 } });
  assert.equal(Math.sign(inv.pitch), -Math.sign(nrm.pitch));
});

test('a left-thumb stick, a right-thumb look and FIRE never steal each other', () => {
  const layout = thumbPockets(844, 333);
  layout.stick = { left: layout.stick.left, top: 333 - layout.stick.bottom - layout.stick.height, width: layout.stick.width, height: layout.stick.height };
  const fire = { role: 'fire', id: 'fire', x: 760, y: 220, width: 70, height: 110 };
  const map = createPointerMap();
  const stick = map.down(1, layout.stick.left + 40, layout.stick.top + 80, layout, [fire]);
  assert.equal(stick.role, 'stick');
  const look = map.down(2, 700, 80, layout, [fire]);
  assert.equal(look.role, 'look');
  const fireRec = map.down(3, 780, 260, layout, [fire]);
  assert.equal(fireRec.role, 'fire');
  // sliding the stick finger onto the right half must not start a look or steal FIRE
  const moved = map.move(1, 800, 80);
  assert.equal(moved.rec.role, 'stick');
  assert.equal(map.get(2).role, 'look');
  assert.equal(map.get(3).role, 'fire');
  // a second finger in the stick pocket is ignored (one stick)
  assert.equal(map.down(4, layout.stick.left + 20, layout.stick.top + 20, layout, [fire]), null);
  // lifting the look finger leaves move + fire running
  map.up(2);
  assert.equal(map.get(1).role, 'stick');
  assert.equal(map.get(3).role, 'fire');
  assert.equal(map.get(2), null);
  // a new right-thumb look can start while the stick is still held
  assert.equal(map.down(5, 600, 100, layout, [fire]).role, 'look');
});

test('look starts on the right half even while the stick is held; the left half does not start a look', () => {
  const layout = { width: 800, height: 300, lookRight: 400, stick: { left: 0, top: 120, width: 300, height: 180 } };
  assert.equal(hitRole(100, 40, layout, []).role, 'ignore', 'above the stick, still the left half');
  assert.equal(hitRole(100, 200, layout, []).role, 'stick');
  assert.equal(hitRole(500, 40, layout, []).role, 'look');
  const fire = { role: 'fire', id: 'fire', x: 700, y: 180, width: 80, height: 100 };
  assert.equal(hitRole(720, 200, layout, [fire]).role, 'fire');
});

test('bindPad routes two simultaneous pointers by id onto one pad element', () => {
  const pad = {
    listeners: {},
    rect: { left: 0, top: 0, right: 800, bottom: 300, width: 800, height: 300 },
    getBoundingClientRect() { return this.rect; },
    setPointerCapture() {},
    addEventListener(ev, fn) { (this.listeners[ev] ??= []).push(fn); },
    removeEventListener(ev, fn) { this.listeners[ev] = (this.listeners[ev] || []).filter((f) => f !== fn); },
    fire(ev, e) { for (const fn of this.listeners[ev] || []) fn(e); },
  };
  const layout = { width: 800, height: 300, lookRight: 400, stick: { left: 0, top: 120, width: 300, height: 180 } };
  const events = [];
  const unbind = bindPad(pad, {
    layout: () => layout,
    buttons: () => [{ role: 'fire', id: 'fire', x: 700, y: 180, width: 80, height: 100 }],
    onStickStart: () => events.push('stick-start'),
    onStickMove: () => events.push('stick-move'),
    onStickEnd: () => events.push('stick-end'),
    onLook: () => events.push('look'),
    onFire: (on) => events.push(on ? 'fire-on' : 'fire-off'),
  });
  const ev = (type, id, x, y) => ({ pointerId: id, pointerType: 'touch', button: 0, clientX: x, clientY: y, preventDefault() {} });
  pad.fire('pointerdown', ev('down', 1, 80, 200));
  pad.fire('pointerdown', ev('down', 2, 500, 80));
  pad.fire('pointermove', ev('move', 1, 90, 190));
  pad.fire('pointermove', ev('move', 2, 540, 90));
  pad.fire('pointerup', ev('up', 2, 540, 90));
  pad.fire('pointermove', ev('move', 1, 100, 180));
  assert.deepEqual(events.filter((n) => n === 'stick-start'), ['stick-start']);
  assert.ok(events.includes('stick-move'));
  assert.ok(events.includes('look'));
  assert.equal(events.filter((n) => n === 'look').length, 1);
  assert.ok(events.filter((n) => n.startsWith('stick-move')).length >= 2, 'stick still moves after the look finger lifts');
  unbind();
});

test('applyPadLayout writes thumb-pocket variables without remounting', () => {
  const el = { style: new Map(), dataset: {}, styleSet: null };
  el.style.setProperty = (k, v) => el.style.set(k, v);
  applyPadLayout(el, thumbPockets(1000, 900));
  assert.equal(el.dataset.large, '1');
  assert.ok(el.style.get('--stick-w').endsWith('px'));
  assert.ok(el.style.get('--acts-right').endsWith('px'));
});

// ---- the pad without a pop-up: every button on an arc around FIRE, ACCIÓN above the stick

const SCREENS = [
  [640, 300], [667, 375], [844, 390], [932, 430],            // phones on their side, shortest first
  [390, 844], [360, 660], [320, 568],                        // upright, after JUGAR ASÍ
  [1024, 768], [1180, 820], [1366, 1024], [768, 1024],       // tablets
  [1000, 900], [884, 1104],                                  // unfolded
];
// a notch and a home bar where a phone really has them: at the sides when it is turned, top and bottom when upright
const safesFor = (w, h) => [{}, w > h ? { l: 47, r: 47, b: 21 } : { t: 47, b: 34 }];
const box = (b) => { const w = b.width ?? b.size, h = b.height ?? b.size; return { l: b.x - w / 2, t: b.y - h / 2, r: b.x + w / 2, b: b.y + h / 2, w, h }; };

test('pad buttons: big enough, on screen, clear of the HUD strip and never overlapping, at every size', () => {
  for (const [w, h] of SCREENS) for (const safe of safesFor(w, h)) {
    const at = `${w}x${h} safe ${JSON.stringify(safe)}`;
    const p = thumbPockets(w, h, safe);
    assert.deepEqual(Object.keys(p.btn).sort(), [...PAD_BUTTONS].sort(), at);
    const ids = Object.keys(p.btn);
    for (const id of ids) {
      const b = box(p.btn[id]);
      assert.ok(b.w >= 48 && b.h >= 48, `${id} is a thumb-sized target at ${at}`);
      assert.ok(b.l >= (safe.l || 0) && b.r <= w - (safe.r || 0) && b.b <= h - (safe.b || 0), `${id} is on screen at ${at}`);
      assert.ok(b.t >= HUD_BAND - 1, `${id} stays below the score and ammo at ${at}`);
    }
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = p.btn[ids[i]], c = p.btn[ids[j]];
      if (a.size && c.size) { // two round buttons: their circles must not touch
        assert.ok(Math.hypot(a.x - c.x, a.y - c.y) >= (a.size + c.size) / 2 + 2, `${ids[i]} and ${ids[j]} are apart at ${at}`);
      } else {
        const A = box(a), C = box(c);
        assert.ok(A.r <= C.l || C.r <= A.l || A.b <= C.t || C.b <= A.t, `${ids[i]} and ${ids[j]} are apart at ${at}`);
      }
    }
    // the left thumb's ground stops short of the right thumb's buttons, and ACCIÓN sits in it
    const leftmost = Math.min(...ids.filter((id) => id !== 'act').map((id) => box(p.btn[id]).l));
    assert.ok(p.zone.left + p.zone.width <= leftmost, `stick ground and buttons are apart at ${at}`);
    assert.ok(p.zone.left + p.zone.width <= p.lookRight, `stick ground stays on the left half at ${at}`);
    assert.ok(box(p.btn.act).r <= p.zone.left + p.zone.width, `ACCIÓN is by the left thumb at ${at}`);
    assert.ok(box(p.btn.act).b <= h - p.stick.bottom - p.stick.height, `ACCIÓN is above the stick pocket at ${at}`);
    assert.ok(p.btn.fire.size > p.btn.jump.size, 'FIRE is the big one');
  }
});

test('pad buttons: FIRE keeps its corner; a tablet lifts the whole pad off the bottom edge', () => {
  const phone = thumbPockets(667, 375);
  assert.ok(667 - box(phone.btn.fire).r <= 12 && 375 - box(phone.btn.fire).b <= 12, 'bottom-right corner on a phone');
  assert.ok(phone.btn.jump.x < phone.btn.fire.x && Math.abs(phone.btn.jump.y - phone.btn.fire.y) < 1, 'JUMP is still left of FIRE');
  const tablet = thumbPockets(1024, 768);
  assert.ok(768 - box(tablet.btn.fire).b >= 50, 'not jammed into the corner of a tablet');
  assert.equal(tablet.stick.bottom, tablet.acts.bottom, 'both thumbs lift together');
});

test('stick: the centre trails a thumb that slides past the rim, and stays put inside it', () => {
  assert.deepEqual(stickFollow(100, 100, 100 + STICK_RADIUS, 100), { x: 100, y: 100 });
  const far = stickFollow(100, 100, 300, 100);
  assert.ok(Math.abs(300 - far.x - STICK_RADIUS * STICK_FOLLOW) < 1e-9, 'the centre follows to within the leash');
  assert.equal(far.y, 100);
  const v = stickValue(300 - far.x, 0);
  assert.ok(Math.abs(v.x - 1) < 1e-9, 'still full tilt');
  const back = stickValue(300 - 70 - far.x, 0); // the thumb comes back 70px
  assert.ok(back.x < 0, 'reversing takes hold at once instead of after a long trip home');
});

test('look: the same swipe turns the same amount at 60 Hz and 120 Hz', () => {
  const settings = { hipSens: 1, accel: 0.35, assist: 0 };
  const sum = (n, dx, dt) => { let y = 0; for (let i = 0; i < n; i++) y += lookDelta(dx, 0, { settings, dt }).yaw; return y; };
  for (const pxPerSec of [120, 600, 1200, 3000]) {
    const at60 = sum(6, pxPerSec / 60, 1000 / 60), at120 = sum(12, pxPerSec / 120, 1000 / 120);
    assert.ok(Math.abs(at60 - at120) < 1e-9, `${pxPerSec} px/s`);
  }
  const slow = lookDelta(2, 0, { settings, dt: 1000 / 60 }), flick = lookDelta(40, 0, { settings, dt: 1000 / 60 });
  assert.ok(Math.abs(slow.yaw + 2 * LOOK_BASE) < 1e-9, 'a slow drag is 1:1 for small corrections');
  assert.ok(Math.abs(flick.yaw / 40) > LOOK_BASE * 1.5, 'a flick turns well past 1:1');
  assert.ok(Math.abs(lookDelta(40, 0, { settings: { ...settings, accel: 0 } }).yaw + 40 * LOOK_BASE) < 1e-9, 'accel 0 is flat');
});

test('look: a scope divides the look by its zoom; aim assist is graded and capped', () => {
  const settings = { hipSens: 1, adsSens: 1, accel: 0, assist: 0.35 };
  const hip = lookDelta(10, 0, { settings }), scoped = lookDelta(10, 0, { settings, zoom: true, zoomBy: 3.2 });
  assert.ok(Math.abs(hip.yaw / scoped.yaw - 3.2) < 1e-9);
  assert.equal(lookDelta(10, 0, { settings, zoom: false, zoomBy: 3.2 }).yaw, hip.yaw, 'zoomBy only counts while scoped');
  const on = lookDelta(10, 0, { settings, aiming: 1 }), half = lookDelta(10, 0, { settings, aiming: 0.5 }), yes = lookDelta(10, 0, { settings, aiming: true });
  assert.ok(Math.abs(on.yaw) < Math.abs(half.yaw) && Math.abs(half.yaw) < Math.abs(hip.yaw));
  assert.equal(yes.yaw, on.yaw);
  assert.ok(Math.abs(on.yaw / hip.yaw - (1 - ASSIST_GRIP * 0.35)) < 1e-9);
  const max = lookDelta(10, 0, { settings: { ...settings, assist: 1 }, aiming: 1 });
  assert.ok(Math.abs(max.yaw / hip.yaw) >= 0.4 - 1e-9, 'the look never sticks');
});

test('aim grip: full on the foe, fading over a few degrees, nothing beyond', () => {
  assert.equal(aimGrip(0.01, 0.03), 1);
  assert.equal(aimGrip(0.03, 0.03), 1);
  const near = aimGrip(0.03 + ASSIST_CONE / 2, 0.03);
  assert.ok(Math.abs(near - 0.5) < 1e-9);
  assert.equal(aimGrip(0.03 + ASSIST_CONE, 0.03), 0);
  assert.equal(aimGrip(1, 0.03), 0);
  assert.equal(aimGrip(NaN, 0.03), 0);
});

test('scope button: a tap latches, the next tap drops it, a long press or a drag is a peek', () => {
  assert.equal(adsOnRelease({ wasOn: false, heldMs: 90, far: 2 }), true);
  assert.equal(adsOnRelease({ wasOn: true, heldMs: 90, far: 2 }), false);
  assert.equal(adsOnRelease({ wasOn: false, heldMs: TAP_MS + 200, far: 2 }), false);
  assert.equal(adsOnRelease({ wasOn: false, heldMs: 90, far: BUTTON_SLOP + 20 }), false);
});

test('round buttons are hit as circles; the left thumb\'s ground is the whole lower left', () => {
  const layout = thumbPockets(667, 375);
  const f = box(layout.btn.fire), m = box(layout.btn.swap);
  const rects = [
    { role: 'fire', id: 'fire', round: true, x: f.l, y: f.t, width: f.w, height: f.h },
    { role: 'button', id: 'swap', round: true, x: m.l, y: m.t, width: m.w, height: m.h },
  ];
  assert.equal(hitRole(layout.btn.fire.x, layout.btn.fire.y, layout, rects).role, 'fire');
  assert.equal(hitRole(layout.btn.swap.x, layout.btn.swap.y, layout, rects).id, 'swap');
  // the corner of FIRE's square that pokes into SWAP belongs to SWAP, though FIRE is first in the list
  assert.equal(hitRole(f.l + 5, f.t + 5, layout, rects).id, 'swap');
  // the sliver between the two circles is neither: it looks instead of guessing a press
  const dx = layout.btn.swap.x - layout.btn.fire.x, dy = layout.btn.swap.y - layout.btn.fire.y, d = Math.hypot(dx, dy);
  const mid = (layout.btn.fire.size / 2 + (d - layout.btn.swap.size / 2)) / 2;
  assert.equal(hitRole(layout.btn.fire.x + dx / d * mid, layout.btn.fire.y + dy / d * mid, layout, rects).role, 'look');
  assert.equal(hitRole(60, 150, layout, rects).role, 'stick', 'well above the idle ring is still the stick');
  assert.equal(hitRole(60, HUD_BAND - 10, layout, rects).role, 'ignore', 'the HUD strip is not');
});

function fakePad(width = 800, height = 300) {
  return {
    listeners: {},
    getBoundingClientRect() { return { left: 0, top: 0, right: width, bottom: height, width, height }; },
    setPointerCapture() {},
    addEventListener(ev, fn) { (this.listeners[ev] ??= []).push(fn); },
    removeEventListener(ev, fn) { this.listeners[ev] = (this.listeners[ev] || []).filter((f) => f !== fn); },
    fire(ev, e) { for (const fn of this.listeners[ev] || []) fn(e); },
  };
}
const touchEv = (type, id, x, y, timeStamp, btn) => ({ type, pointerId: id, pointerType: 'touch', button: 0, clientX: x, clientY: y, timeStamp, preventDefault() {},
  target: btn ? { closest: () => ({ dataset: { padBtn: btn } }) } : null });

test('a drag that starts on a right-thumb button turns the view; a tap on it does not; ACCIÓN on the left never does', () => {
  const pad = fakePad();
  const layout = { width: 800, height: 300, lookRight: 400, zone: { left: 0, top: 56, width: 380, height: 244 } };
  const looks = [], presses = [];
  const unbind = bindPad(pad, {
    layout: () => layout,
    onLook: (dx, dy, rec, dt) => looks.push({ dx, role: rec.role, dt }),
    onButton: (id) => presses.push(id),
    onAct: (on) => presses.push(on ? 'act-on' : 'act-off'),
    onFire: (on) => presses.push(on ? 'fire-on' : 'fire-off'),
  });
  // a tap on JUMP that wobbles a few pixels: one press, no look
  pad.fire('pointerdown', touchEv('pointerdown', 1, 600, 250, 0, 'jump'));
  pad.fire('pointermove', touchEv('pointermove', 1, 604, 251, 16));
  pad.fire('pointerup', touchEv('pointerup', 1, 604, 251, 60));
  assert.deepEqual(presses, ['jump']);
  assert.equal(looks.length, 0);
  // a drag from SWAP: still one press, and past the slop it looks, with the time since the last move
  pad.fire('pointerdown', touchEv('pointerdown', 2, 600, 200, 100, 'swap'));
  pad.fire('pointermove', touchEv('pointermove', 2, 600 - BUTTON_SLOP - 4, 200, 116));
  assert.equal(looks.length, 0, 'the slop itself is swallowed, so the view does not jump');
  pad.fire('pointermove', touchEv('pointermove', 2, 600 - BUTTON_SLOP - 14, 200, 132));
  assert.deepEqual(looks, [{ dx: -10, role: 'button', dt: 16 }]);
  pad.fire('pointerup', touchEv('pointerup', 2, 560, 200, 150));
  assert.deepEqual(presses, ['jump', 'swap']);
  // FIRE looks from the first pixel
  pad.fire('pointerdown', touchEv('pointerdown', 3, 740, 250, 200, 'fire'));
  pad.fire('pointermove', touchEv('pointermove', 3, 737, 250, 216));
  assert.equal(looks.at(-1).role, 'fire');
  pad.fire('pointerup', touchEv('pointerup', 3, 737, 250, 230));
  // holding ACCIÓN with the left thumb and sliding about: a hold, never a look
  const n = looks.length;
  pad.fire('pointerdown', touchEv('pointerdown', 4, 70, 120, 300, 'act'));
  pad.fire('pointermove', touchEv('pointermove', 4, 130, 160, 316));
  pad.fire('pointerup', touchEv('pointerup', 4, 130, 160, 3400));
  assert.equal(looks.length, n);
  assert.deepEqual(presses.slice(-2), ['act-on', 'act-off']);
  unbind();
});

test('the scope button hears how long and how far it was held', () => {
  const pad = fakePad();
  const layout = { width: 800, height: 300, lookRight: 400 };
  const seen = [];
  const unbind = bindPad(pad, { layout: () => layout, onAds: (on, rec) => seen.push(on ? 'on' : adsOnRelease({ wasOn: false, heldMs: rec.heldMs, far: rec.far })) });
  pad.fire('pointerdown', touchEv('pointerdown', 1, 700, 100, 1000, 'ads'));
  pad.fire('pointerup', touchEv('pointerup', 1, 700, 100, 1080));
  pad.fire('pointerdown', touchEv('pointerdown', 2, 700, 100, 2000, 'ads'));
  pad.fire('pointerup', touchEv('pointerup', 2, 700, 100, 2900));
  assert.deepEqual(seen, ['on', true, 'on', false]);
  unbind();
});

test('applyPadLayout gives every button its own box', () => {
  const mk = (id) => { const m = new Map(); return { dataset: { padBtn: id }, style: { setProperty: (k, v) => m.set(k, v), get: (k) => m.get(k) } }; };
  const kids = PAD_BUTTONS.map(mk);
  const vars = new Map();
  const el = { style: { setProperty: (k, v) => vars.set(k, v) }, dataset: {}, querySelectorAll: () => kids };
  const p = thumbPockets(667, 375);
  applyPadLayout(el, p);
  assert.equal(el.dataset.laid, '1');
  assert.ok(vars.get('--rest-x').endsWith('px'));
  for (const k of kids) {
    const b = box(p.btn[k.dataset.padBtn]);
    assert.ok(Math.abs(parseFloat(k.style.get('--x')) - b.l) < 0.06 && Math.abs(parseFloat(k.style.get('--y')) - b.t) < 0.06);
    assert.ok(Math.abs(parseFloat(k.style.get('--w')) - b.w) < 0.06 && Math.abs(parseFloat(k.style.get('--h')) - b.h) < 0.06);
  }
});

test('settings: vibration is on unless turned off; an ADS slider saved before the scope fix is reset once', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.equal(loadSettings(storage).haptics, true);
  assert.equal(saveSettings({ haptics: false }, storage).haptics, false);
  assert.equal(loadSettings(storage).haptics, false);
  store.set(STORAGE_KEY, JSON.stringify({ hipSens: 1.4, adsSens: 0.4, autoFire: true })); // saved by the old pad
  const old = loadSettings(storage);
  assert.equal(old.adsSens, DEFAULT_SETTINGS.adsSens);
  assert.equal(old.hipSens, 1.4);
  assert.equal(old.autoFire, true);
  saveSettings({ ...old, adsSens: 0.6 }, storage);
  assert.equal(loadSettings(storage).adsSens, 0.6, 'a slider set since then is kept');
  assert.equal(loadSettings(storage).v, SETTINGS_V);
});

test('haptic tick: quiet where the browser has no vibration', () => {
  const calls = [];
  assert.equal(haptic(8, { vibrate: (ms) => { calls.push(ms); return true; } }), true);
  assert.deepEqual(calls, [8]);
  assert.equal(haptic(8, {}), false);
  assert.equal(haptic(8, { vibrate() { throw new Error('blocked'); } }), false);
  assert.equal(canHaptic({ vibrate() {} }), true);
  assert.equal(canHaptic({}), false);
});

test('pad icons: every one is a full 12 by 12 drawing', () => {
  for (const id of ['jump', 'swap', 'ads']) {
    const rows = PAD_ICONS[id];
    assert.equal(rows.length, ICON_SIZE, id);
    for (const row of rows) { assert.equal(row.length, ICON_SIZE, id); assert.match(row, /^[.#]+$/, id); }
    assert.ok(rows.join('').split('#').length - 1 >= 20, `${id} has some ink`);
  }
  assert.equal(iconPath(['##.', '..#']), 'M0 0h2v1h-2zM2 1h1v1h-1z');
});

test('the pad stays simple: FIRE and three buttons, a scope only on a scoped gun, ACCIÓN only at a prompt', () => {
  assert.deepEqual(PAD_BUTTONS, ['fire', 'jump', 'swap', 'grenade', 'ads', 'act']);
  const room = fs.readFileSync(new URL('../client/src/mines/elhalo/ElHaloRoom.jsx', import.meta.url), 'utf8');
  const drawn = [...room.matchAll(/data-pad-btn="([a-z]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(drawn, [...PAD_BUTTONS].sort(), 'every button drawn has a place, and nothing else is drawn');
});
