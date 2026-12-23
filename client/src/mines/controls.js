export { WALK_SPEED, RUN_SPEED } from '../../../server/engine/mine-movement.js';

// A fixed deadzone absorbs sideways thumb drift without a steering jump while walking.
export function stickTurn(x) {
  return Math.abs(x) <= 0.3 ? 0 : Math.sign(x) * Math.min(1, (Math.abs(x) - 0.3) / 0.7) * 0.9;
}

/**
 * The phone walking pad (MovePad) reports two numbers, forward and turn. Moria's scenes read them from
 * their input object, the same way the mine's own move() does.
 */
export function applyPadInput(input, forward, turn) {
  if (!input) return;
  input.f = Number.isFinite(forward) ? forward : 0;
  input.t = Number.isFinite(turn) ? turn : 0;
}
