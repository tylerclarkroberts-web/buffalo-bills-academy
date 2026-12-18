// Touch layout, look feel and multi-touch routing for EL HALO.
// The #1 rule: each finger keeps the role it started with (stick, look, or FIRE)
// until it lifts, so you can move with the left thumb and aim/fire with the right
// at the same time. Roles are assigned by pointerId, not by which element is on top.

export const STORAGE_KEY = 'bba.elhalo.controls';
export const SETTINGS_V = 2; // v2: the scoped look is divided by the scope's zoom, so an old ADS slider is reset
export const STICK_RADIUS = 46;
export const STICK_DEAD = 0.12;
export const STICK_FOLLOW = 1.3; // past this many radii the stick's centre trails the thumb
export const LOOK_BASE = 0.0042 * 1.7; // old pad feel (sens 0.0042 × the 1.7 drag scale)
export const LOOK_ACCEL = { from: 150, full: 2000, gain: 1.8 }; // px per second; gain × the accel setting at a full flick
export const ASSIST_GRIP = 1.3;  // × the assist setting: how much the look slows on a foe
export const ASSIST_CONE = 0.06; // radians of forgiveness around a foe before the slow-down lets go
export const BUTTON_SLOP = 12;   // px a finger may wander on a button before it starts to look
export const TAP_MS = 260;

export const DEFAULT_SETTINGS = Object.freeze({
  v: SETTINGS_V,
  hipSens: 1,
  adsSens: 1,
  accel: 0.35,
  assist: 0.35,
  autoFire: false,
  invert: false,
  haptics: true,
});

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const num = (v, d) => { const n = +v; return Number.isFinite(n) ? n : d; };

export function cleanSettings(raw = {}) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    v: SETTINGS_V,
    hipSens: clamp(num(s.hipSens, DEFAULT_SETTINGS.hipSens), 0.4, 2.4),
    adsSens: clamp(num(s.adsSens, DEFAULT_SETTINGS.adsSens), 0.4, 2.4),
    accel: clamp(num(s.accel, DEFAULT_SETTINGS.accel), 0, 1),
    assist: clamp(num(s.assist, DEFAULT_SETTINGS.assist), 0, 1),
    autoFire: !!s.autoFire,
    invert: !!s.invert,
    haptics: s.haptics !== false,
  };
}

export function loadSettings(storage) {
  try {
    const raw = (storage ?? globalThis.localStorage)?.getItem(STORAGE_KEY);
    const saved = raw ? JSON.parse(raw) : {};
    if (saved && saved.v !== SETTINGS_V) delete saved.adsSens;
    return cleanSettings(saved);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings, storage) {
  const clean = cleanSettings(settings);
  try { (storage ?? globalThis.localStorage)?.setItem(STORAGE_KEY, JSON.stringify(clean)); } catch { /* private mode */ }
  return clean;
}

export function isNearSquare(w, h) {
  const a = Math.min(w, h) / Math.max(w, 1, h);
  return a >= 0.75;
}

// Tall, phone-like portrait (390×844, a folded 360×660). A near-square unfolded
// Duo (about 1000×900 or 900×1000) is not tall-narrow.
export function isTallNarrow(w, h) {
  return h > w && !isNearSquare(w, h);
}

export function needsRotatePrompt(w, h) {
  return isTallNarrow(w, h);
}

export function isLargeScreen(w, h) {
  return Math.min(w, h) >= 700 || w * h >= 700 * 800;
}

// The right thumb's buttons sit on an arc around FIRE (degrees: 180 is left of it, 90 above),
// so each is a single sweep away. Three, and no more: jump, swap, grenade. The rest looks after
// itself on a phone (game.js): the gun reloads once you stop shooting, FIRE smacks when the gun
// is dry and something is in your face, and the grenade button throws a sticky once the piñatas
// are gone. Crouching is a keyboard nicety (the server never hears of it), so a phone goes
// without. The scope shows only on a gun that has one.
const ARCS = [
  [['jump', 180], ['swap', 135], ['grenade', 90]],
  [['ads', 135], ['equip', 90]],
];
export const PAD_BUTTONS = ['fire', ...ARCS.flat().map(([id]) => id), 'act'];
export const HUD_BAND = 56; // the top strip belongs to the score, bars and ammo

// Thumb pockets stay in reach on a big or unfolded screen instead of sitting
// in the far corners of a ~1000px panel. On a phone they fill the lower sides.
// Everything is in pad pixels; btn.* are centres (x, y from the top left) and sizes.
export function thumbPockets(w, h, safe = {}) {
  const large = isLargeScreen(w, h);
  const narrow = w < 520; // an upright phone: the buttons share the width with the stick
  const lift = large ? Math.round(h * 0.06) : 0; // a tablet is held higher than its bottom corners
  const padL = Math.max(10, (safe.l || 0) + (large ? 22 : 10));
  const padR = Math.max(10, (safe.r || 0) + (large ? 22 : 10));
  const padB = Math.max(10, (safe.b || 0) + (large ? 20 : 10)) + lift;

  const basis = narrow ? w * 0.92 : Math.min(w, h);
  const B = clamp(Math.round(basis * 0.14), 48, large ? 58 : 56);
  const F = clamp(Math.round(basis * 0.225), 72, large ? 94 : 92);
  const gap = B <= 50 ? 6 : 8;
  const r1 = Math.max(F / 2 + gap + B / 2, (B + 5) / 0.7654); // 45° apart on the first arc must clear
  const radii = [r1, r1 + B + gap, r1 + 2 * (B + gap)];
  const fx = w - padR - F / 2, fy = h - padB - F / 2;
  const btn = { fire: { x: fx, y: fy, size: F } };
  let reach = F / 2;
  ARCS.forEach((arc, i) => {
    for (const [id, deg] of arc) {
      const a = deg * Math.PI / 180;
      btn[id] = { x: fx + Math.cos(a) * radii[i], y: fy - Math.sin(a) * radii[i], size: B };
      reach = Math.max(reach, -Math.cos(a) * radii[i] + B / 2, Math.sin(a) * radii[i] + B / 2);
    }
  });
  const actsW = F / 2 + reach;

  const top = Math.max(HUD_BAND, (safe.t || 0) + HUD_BAND);
  const zoneW = Math.max(120, Math.min(w * 0.5 - 4, w - padR - actsW - 12));
  const stickW = Math.min(zoneW - padL, large ? Math.min(360, w * 0.38) : Math.max(200, w * 0.46));
  // ACCIÓN lives above the left thumb: it holds a revive while the right thumb keeps shooting,
  // and it is out of the way of a thumb coming back down on the stick.
  const actW = Math.min(stickW, Math.round(B * 2.3)), actH = Math.max(48, B);
  const stickH = Math.min(large ? Math.min(260, h * 0.4) : clamp(h * 0.5, 150, 220), h - padB - top - actH - 8);
  btn.act = { x: padL + actW / 2, y: h - padB - stickH - 8 - actH / 2, width: actW, height: actH };

  return {
    stick: { left: padL, bottom: padB, width: stickW, height: stickH },
    rest: { x: large ? 110 : h < 340 ? 80 : 90, y: large ? 110 : h < 340 ? 80 : 96 }, // the idle ring, from the pocket's bottom left
    zone: { left: 0, top, width: zoneW, height: Math.max(0, h - top) }, // where a left thumb may land
    acts: { right: padR, bottom: padB, width: actsW, height: actsW },
    btn,
    lookRight: w * 0.5,
    width: w,
    height: h,
    large,
  };
}

export function graphicsTier({ w, h, coarse, dpr, cores, reduceMotion } = {}) {
  if (reduceMotion) return 'low';
  const big = isLargeScreen(w || 0, h || 0);
  const strong = (cores || 1) >= 6 && (dpr || 1) >= 2;
  if (big || (strong && !coarse)) return 'high';
  if (coarse && !big) return 'low';
  return 'med';
}

// The tier is the detail budget. `dpr` is the most pixels per CSS pixel we ever draw and `scale` is where a visit
// starts. Ultra holds that scale for visual review. The other tiers adjust with frame rate.
export function graphicsOpts(tier) {
  return {
    low: { dpr: 2, scale: 1.5, particles: 600, far: 320, phoneDogs: true },
    med: { dpr: 2, scale: 1.5, particles: 800, far: 400, phoneDogs: false },
    ultra: { dpr: 2, scale: 2, particles: 1800, far: 500, phoneDogs: false },
    high: { dpr: 2, scale: 2, particles: 1100, far: 460, phoneDogs: false },
  }[tier] || graphicsOpts('med');
}

export function stickValue(dx, dy, { radius = STICK_RADIUS, dead = STICK_DEAD } = {}) {
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return { x: 0, y: 0, knobX: 0, knobY: 0 };
  const span = Math.min(d, radius);
  const knobX = (dx / d) * span, knobY = (dy / d) * span;
  const raw = span / radius;
  if (raw <= dead) return { x: 0, y: 0, knobX, knobY };
  const scaled = (raw - dead) / (1 - dead);
  return { x: (dx / d) * scaled, y: (dy / d) * scaled, knobX, knobY };
}

// A thumb that slides past the rim drags the stick's centre along behind it, so turning
// back is immediate instead of a long trip home. Returns the (possibly moved) centre.
export function stickFollow(sx, sy, x, y, { radius = STICK_RADIUS, follow = STICK_FOLLOW } = {}) {
  const dx = x - sx, dy = y - sy, d = Math.hypot(dx, dy), max = radius * follow;
  if (d <= max) return { x: sx, y: sy };
  const k = (d - max) / d;
  return { x: sx + dx * k, y: sy + dy * k };
}

// Returns yaw/pitch deltas (radians) for a pixel drag. Slow moves stay 1:1 for small
// corrections; a quick flick turns further. The speed is in px per second (dt is the ms
// since this finger last moved), so a 120 Hz phone feels like a 60 Hz one. A scope divides
// the look by its zoom, the way the mouse does. Aim assist slows the look near a foe:
// aiming is 0..1 (true counts as 1).
export function lookDelta(dx, dy, { settings, zoom = false, zoomBy = 1, aiming = false, dt = 1000 / 60 } = {}) {
  const s = cleanSettings(settings);
  const mx = dx;
  const my = s.invert ? -dy : dy;
  const speed = Math.hypot(mx, my) / (clamp(num(dt, 1000 / 60), 4, 100) / 1000);
  const accel = 1 + LOOK_ACCEL.gain * s.accel * clamp((speed - LOOK_ACCEL.from) / (LOOK_ACCEL.full - LOOK_ACCEL.from), 0, 1);
  const sens = LOOK_BASE * (zoom ? s.adsSens / Math.max(1, num(zoomBy, 1)) : s.hipSens);
  const grip = aiming === true ? 1 : clamp(num(aiming, 0), 0, 1);
  const assist = 1 - Math.min(0.6, ASSIST_GRIP * s.assist) * grip;
  const k = sens * accel * assist;
  return { yaw: -mx * k, pitch: -my * k };
}

// ---- a controller. Browsers hand over an Xbox, PlayStation or Switch Pro pad in one standard layout: the sticks as
// axes 0 to 3, and the buttons in this order (named here as on an Xbox pad: A B X Y LB RB LT RT View Menu L3).
export const GP_BUTTONS = ['jump', 'melee', 'use', 'swap', 'nadekind', 'grenade', 'zoom', 'fire', 'scores', 'pause', 'crouch'];
export const GP_DEAD = 0.16; // a worn stick never quite centres: nothing happens inside this
export const GP_TURN = 420;  // a right stick held at the rim looks like a finger dragging this many px a second
export const GP_HINT = 'A to join · sticks move and look · RT fire · LT zoom · A jump · X reload or action · Y swap · B smack · RB grenade · LB grenade type · Menu pause · View scores · Down drop · Up equip';
// A stick as a pair in -1..1: nothing inside the dead zone, then a smooth climb from its edge to 1 at the rim.
export function gpStick(x, y, dead = GP_DEAD) {
  const sx = num(x, 0), sy = num(y, 0), d = Math.hypot(sx, sy);
  if (!(d > dead)) return [0, 0];
  const k = Math.min(1, (d - dead) / (1 - dead)) / d;
  return [sx * k, sy * k];
}
// One reading of a pad (or of no pad): both sticks, and which actions are held. A trigger counts from a third of the way down.
export function readGamepad(gp) {
  const a = gp?.axes || [], held = {};
  GP_BUTTONS.forEach((name, i) => { const b = gp?.buttons?.[i]; held[name] = num(b?.value, b?.pressed ? 1 : 0) > 0.3; });
  return { move: gpStick(a[0], a[1]), look: gpStick(a[2], a[3]), held };
}

// How firmly aim assist holds: 1 with the crosshair on the foe, easing to 0 a few degrees
// off it. off is the angle from the crosshair to the foe's middle, body its angular radius.
export function aimGrip(off, body, cone = ASSIST_CONE) {
  if (!(off >= 0) || !(body >= 0)) return 0;
  if (off <= body) return 1;
  return clamp(1 - (off - body) / cone, 0, 1);
}

// The scope button: a tap latches it (tap again to drop it); a long press or a drag is a
// peek that ends when the finger lifts. wasOn is whether it was latched before this press.
export function adsOnRelease({ wasOn = false, heldMs = 0, far = 0 } = {}) {
  if (wasOn) return false;
  return heldMs <= TAP_MS && far <= BUTTON_SLOP;
}

export function haptic(ms = 8, nav = globalThis.navigator) {
  try { return !!nav?.vibrate?.(ms); } catch { return false; }
}
export const canHaptic = (nav = globalThis.navigator) => typeof nav?.vibrate === 'function';

function inRect(x, y, r) {
  if (!r) return false;
  const left = r.left ?? r.x ?? 0, top = r.top ?? r.y ?? 0;
  if (r.round) return Math.hypot(x - (left + r.width / 2), y - (top + r.height / 2)) <= Math.min(r.width, r.height) / 2 + 3;
  return x >= left && y >= top && x <= left + r.width && y <= top + r.height;
}

// Decide the role for a new finger. Existing roles are never stolen.
export function hitRole(x, y, layout, buttons = []) {
  for (const b of buttons) {
    if (inRect(x, y, b)) return { role: b.role, id: b.id };
  }
  const zone = layout?.zone || layout?.stick;
  if (zone && inRect(x, y, zone)) return { role: 'stick' };
  if (layout && x >= (layout.lookRight ?? (layout.width || 0) * 0.5)) return { role: 'look' };
  return { role: 'ignore' };
}

export function createPointerMap() {
  const byId = new Map();
  let stickId = null;
  const api = {
    down(pointerId, x, y, layout, buttons, forced, time = 0) {
      if (byId.has(pointerId)) return byId.get(pointerId);
      const hit = forced || hitRole(x, y, layout, buttons);
      let role = hit.role;
      if (role === 'ignore') return null;
      if (role === 'stick' && stickId != null && stickId !== pointerId) return null;
      // lookSide: this finger landed on the look half, so once it drags it may turn the view
      const lookSide = !!layout && x >= (layout.lookRight ?? (layout.width || 0) * 0.5);
      const rec = { role, id: hit.id, sx: x, sy: y, lastX: x, lastY: y, t0: time, lastT: time, far: 0, lookSide, dragging: false };
      byId.set(pointerId, rec);
      if (role === 'stick') stickId = pointerId;
      return rec;
    },
    move(pointerId, x, y, time) {
      const rec = byId.get(pointerId);
      if (!rec) return null;
      const dx = x - rec.lastX, dy = y - rec.lastY;
      const dt = time === undefined ? undefined : time - rec.lastT;
      rec.lastX = x; rec.lastY = y; if (time !== undefined) rec.lastT = time;
      rec.far = Math.max(rec.far, Math.hypot(x - rec.sx, y - rec.sy));
      return { rec, dx, dy, dt };
    },
    up(pointerId, time) {
      const rec = byId.get(pointerId);
      byId.delete(pointerId);
      if (rec?.role === 'stick' && stickId === pointerId) stickId = null;
      if (rec && time !== undefined) rec.heldMs = time - rec.t0;
      return rec || null;
    },
    get: (pointerId) => byId.get(pointerId) || null,
    has: (pointerId) => byId.has(pointerId),
    get stickId() { return stickId; },
    size: () => byId.size,
    // Fold / rotate / resize must not drop fingers or retarget them.
    keep() { return api; },
    clear() { byId.clear(); stickId = null; },
  };
  return api;
}

export function isCoarse(win = globalThis) {
  return !!win.matchMedia?.('(pointer: coarse)')?.matches;
}

export function watchCoarse(onChange, win = globalThis) {
  const mq = win.matchMedia?.('(pointer: coarse)');
  if (!mq) return () => {};
  const fn = () => onChange(!!mq.matches);
  if (mq.addEventListener) mq.addEventListener('change', fn);
  else mq.addListener?.(fn);
  return () => {
    if (mq.removeEventListener) mq.removeEventListener('change', fn);
    else mq.removeListener?.(fn);
  };
}

export function applyPadLayout(el, layout) {
  if (!el || !layout) return;
  const s = layout.stick, a = layout.acts, px = (n) => `${Math.round(n * 10) / 10}px`;
  el.style.setProperty('--stick-left', px(s.left));
  el.style.setProperty('--stick-bottom', px(s.bottom));
  el.style.setProperty('--stick-w', px(s.width));
  el.style.setProperty('--stick-h', px(s.height));
  el.style.setProperty('--acts-right', px(a.right));
  el.style.setProperty('--acts-bottom', px(a.bottom));
  el.style.setProperty('--acts-w', px(a.width));
  if (layout.rest) { el.style.setProperty('--rest-x', px(layout.rest.x)); el.style.setProperty('--rest-y', px(layout.rest.y)); }
  // each button takes its own spot: --x/--y are its top left, --w/--h its size
  for (const b of el.querySelectorAll?.('[data-pad-btn]') || []) {
    const at = layout.btn?.[b.dataset.padBtn];
    if (!at) continue;
    const bw = at.width ?? at.size, bh = at.height ?? at.size;
    b.style.setProperty('--x', px(at.x - bw / 2));
    b.style.setProperty('--y', px(at.y - bh / 2));
    b.style.setProperty('--w', px(bw));
    b.style.setProperty('--h', px(bh));
  }
  el.dataset.large = layout.large ? '1' : '0';
  el.dataset.laid = '1';
}

export function roleOf(what) {
  if (what === 'fire') return 'fire';
  if (what === 'act') return 'act';
  if (what === 'ads') return 'ads';
  return what ? 'button' : 'ignore';
}

// Bind one set of pointer listeners to the pad root (capture) so buttons,
// the look half and the stick all share the same pointerId map.
export function bindPad(pad, hooks) {
  if (!pad) return () => {};
  const pointers = hooks.pointers || createPointerMap();
  const point = (e) => {
    const r = pad.getBoundingClientRect();
    return { id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top, absX: e.clientX, absY: e.clientY };
  };
  const down = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    hooks.onGesture?.(e);
    const p = point(e);
    const btnEl = e.target?.closest?.('[data-pad-btn]');
    const forced = btnEl ? { role: roleOf(btnEl.dataset.padBtn), id: btnEl.dataset.padBtn } : null;
    const rec = pointers.down(p.id, p.x, p.y, hooks.layout(), hooks.buttons?.() || [], forced, e.timeStamp);
    if (!rec) return;
    try { pad.setPointerCapture?.(p.id); } catch { /* already gone */ }
    e.preventDefault();
    if (rec.role === 'stick') hooks.onStickStart?.(p.absX, p.absY, rec);
    if (rec.role === 'fire') hooks.onFire?.(true, rec);
    if (rec.role === 'ads') hooks.onAds?.(true, rec);
    if (rec.role === 'act') hooks.onAct?.(true, rec);
    if (rec.role === 'button' && rec.id) hooks.onButton?.(rec.id, rec);
  };
  const move = (e) => {
    const p = point(e);
    const ev = pointers.move(p.id, p.x, p.y, e.timeStamp);
    if (!ev) return;
    e.preventDefault();
    const rec = ev.rec;
    if (rec.role === 'stick') { hooks.onStickMove?.(rec, ev.dx, ev.dy, p.absX, p.absY); return; }
    if (rec.role === 'look' || rec.role === 'fire') { hooks.onLook?.(ev.dx, ev.dy, rec, ev.dt); return; }
    // any other button on the look half: a tap stays a tap, a real drag turns the view
    if (!rec.lookSide) return;
    if (!rec.dragging) { rec.dragging = rec.far > BUTTON_SLOP; return; }
    hooks.onLook?.(ev.dx, ev.dy, rec, ev.dt);
  };
  const up = (e) => {
    if (e.type === 'pointerup') hooks.onGesture?.(e); // a lifted finger is what a phone counts as a gesture
    const rec = pointers.up(e.pointerId, e.timeStamp);
    if (!rec) return;
    if (rec.role === 'stick') hooks.onStickEnd?.(rec);
    if (rec.role === 'fire') hooks.onFire?.(false, rec);
    if (rec.role === 'ads') hooks.onAds?.(false, rec);
    if (rec.role === 'act') hooks.onAct?.(false, rec);
    if (rec.role === 'button' && rec.id) hooks.onButtonUp?.(rec.id, rec);
  };
  const opts = { capture: true, passive: false };
  pad.addEventListener('pointerdown', down, opts);
  pad.addEventListener('pointermove', move, opts);
  pad.addEventListener('pointerup', up, opts);
  pad.addEventListener('pointercancel', up, opts);
  pad.addEventListener('lostpointercapture', up, opts);
  pad.addEventListener('contextmenu', (e) => e.preventDefault());
  return () => {
    pad.removeEventListener('pointerdown', down, opts);
    pad.removeEventListener('pointermove', move, opts);
    pad.removeEventListener('pointerup', up, opts);
    pad.removeEventListener('pointercancel', up, opts);
    pad.removeEventListener('lostpointercapture', up, opts);
    pointers.clear();
  };
}
