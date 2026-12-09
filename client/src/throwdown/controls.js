// Thorax Throwdown input: keyboard, touch (a floating stick on the left, four buttons on the right) and gamepads, all
// merged into the engine's one input shape each frame: { x, y, attack, special, jump, shield, smashX, smashY }.
import { buzz } from '../bichos/haptics.js';

export const KEYS = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
  attack: ['KeyJ', 'KeyZ'], special: ['KeyK', 'KeyX'], jump: ['Space', 'KeyC', 'KeyI'], shield: ['KeyL', 'ShiftLeft', 'ShiftRight'], smash: ['KeyU'],
};
const has = (set, list) => list.some((k) => set.has(k));

export class Controls {
  constructor() {
    this.keys = new Set();
    this.touch = { x: 0, y: 0, attack: false, special: false, jump: false, shield: false, smashX: 0, smashY: 0 };
    this.stick = null; // { id, ox, oy }
    this.pendingA = null;
    this.onKey = (e) => {
      if (e.repeat && e.type === 'keydown') { if (Object.values(KEYS).flat().includes(e.code)) e.preventDefault(); return; }
      const all = Object.values(KEYS).flat();
      if (!all.includes(e.code)) return;
      e.preventDefault();
      if (e.type === 'keydown') this.keys.add(e.code); else this.keys.delete(e.code);
    };
    this.onBlur = () => { this.keys.clear(); this.releaseAll(); };
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKey);
    window.addEventListener('blur', this.onBlur);
  }
  dispose() { window.removeEventListener('keydown', this.onKey); window.removeEventListener('keyup', this.onKey); window.removeEventListener('blur', this.onBlur); }
  releaseAll() { Object.assign(this.touch, { x: 0, y: 0, attack: false, special: false, jump: false, shield: false, smashX: 0, smashY: 0 }); this.stick = null; this.pendingA = null; this.onStick?.(null); }

  // ---------------------------------------------------------------- touch: the stick
  stickDown(e, zone) {
    if (this.stick) return;
    const r = zone.getBoundingClientRect();
    this.stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, r: Math.min(64, r.height * 0.32) };
    zone.setPointerCapture?.(e.pointerId);
    this.onStick?.({ ox: e.clientX - r.left, oy: e.clientY - r.top, dx: 0, dy: 0 });
  }
  stickMove(e, zone) {
    const s = this.stick; if (!s || s.id !== e.pointerId) return;
    const r = zone.getBoundingClientRect();
    let dx = e.clientX - s.ox, dy = e.clientY - s.oy;
    const m = Math.hypot(dx, dy), max = s.r;
    if (m > max * 1.6) { s.ox += (dx / m) * (m - max * 1.6); s.oy += (dy / m) * (m - max * 1.6); dx = e.clientX - s.ox; dy = e.clientY - s.oy; } // the base follows a thumb that drifts
    const mm = Math.hypot(dx, dy), k = mm > max ? max / mm : 1;
    const nx = (dx * k) / max, ny = (-dy * k) / max;
    const dead = 0.18;
    this.touch.x = Math.abs(nx) < dead ? 0 : nx; this.touch.y = Math.abs(ny) < dead ? 0 : ny;
    this.onStick?.({ ox: s.ox - r.left, oy: s.oy - r.top, dx: dx * k, dy: dy * k });
  }
  stickUp(e) { if (!this.stick || this.stick.id !== e.pointerId) return; this.stick = null; this.touch.x = 0; this.touch.y = 0; this.onStick?.(null); }

  // ---------------------------------------------------------------- touch: buttons (A can be swiped for a smash)
  btnDown(name, e) {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    buzz('step');
    if (name === 'attack') { this.pendingA = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now() }; return; }
    this.touch[name] = true;
  }
  btnMove(name, e) {
    const p = this.pendingA; if (name !== 'attack' || !p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (Math.hypot(dx, dy) >= 22) {
      if (Math.abs(dx) > Math.abs(dy)) this.touch.smashX = Math.sign(dx); else this.touch.smashY = -Math.sign(dy);
      this.touch.attack = true; this.pendingA = null; buzz('press');
    }
  }
  btnUp(name, e) {
    if (name === 'attack') {
      if (this.pendingA && this.pendingA.id === e.pointerId) { this.pendingA = null; this.tapA = 2; } // a quick tap: press for a couple of frames
      this.touch.attack = false; this.touch.smashX = 0; this.touch.smashY = 0; return;
    }
    this.touch[name] = false;
  }

  /** The merged input for this frame. */
  read() {
    const K = this.keys;
    let x = (has(K, KEYS.right) ? 1 : 0) - (has(K, KEYS.left) ? 1 : 0);
    let y = (has(K, KEYS.up) ? 1 : 0) - (has(K, KEYS.down) ? 1 : 0);
    let attack = has(K, KEYS.attack), special = has(K, KEYS.special), jump = has(K, KEYS.jump), shield = has(K, KEYS.shield);
    let smashX = 0, smashY = 0;
    if (has(K, KEYS.smash)) { attack = true; if (Math.abs(y) > Math.abs(x)) smashY = y; else smashX = x || 0; if (!smashX && !smashY) smashX = this.lastFace || 1; }
    // touch
    const T = this.touch;
    if (this.pendingA && performance.now() - this.pendingA.at > 70) { this.pendingA = null; T.attack = true; }
    if (T.x || T.y) { x = T.x; y = T.y; }
    if (this.tapA > 0) { attack = true; this.tapA--; }
    attack = attack || T.attack; special = special || T.special; jump = jump || T.jump; shield = shield || T.shield;
    if (T.smashX || T.smashY) { smashX = T.smashX; smashY = T.smashY; }
    // gamepad
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const g = pads[0];
    if (g) {
      const ax = g.axes[0] || 0, ay = -(g.axes[1] || 0), b = (i) => !!g.buttons[i]?.pressed;
      if (Math.hypot(ax, ay) > 0.2) { x = ax; y = ay; }
      if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = 1; if (b(13)) y = -1;
      attack = attack || b(0); special = special || b(1); jump = jump || b(2) || b(3); shield = shield || b(4) || b(5) || b(6) || b(7);
      const cx = g.axes[2] || 0, cy = -(g.axes[3] || 0);
      if (Math.hypot(cx, cy) > 0.6) { attack = true; if (Math.abs(cx) > Math.abs(cy)) smashX = Math.sign(cx); else smashY = Math.sign(cy); }
    }
    if (x) this.lastFace = Math.sign(x);
    return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)), attack, special, jump, shield, smashX, smashY };
  }
}
