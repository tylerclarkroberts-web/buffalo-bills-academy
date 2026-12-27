export { WALK_SPEED, RUN_SPEED } from '../../../server/engine/mine-movement.js';

// A fixed deadzone absorbs sideways thumb drift without a steering jump while walking.
export function stickTurn(x) {
  return Math.abs(x) <= 0.3 ? 0 : Math.sign(x) * Math.min(1, (Math.abs(x) - 0.3) / 0.7) * 0.9;
}

/** Forward/back deadzone on the phone stick: inside it you only steer. */
export const STICK_FORWARD_DEADZONE = 0.12;
/** Push the stick at least this far (total deflection) while heading forward to sprint. */
export const STICK_SPRINT_AT = 0.85;

const clampStick = (x, y) => {
  let sx = Number.isFinite(x) ? x : 0, sy = Number.isFinite(y) ? y : 0;
  const l = Math.hypot(sx, sy); if (l > 1) { sx /= l; sy /= l; }
  return [sx, sy];
};

/**
 * The phone stick keeps tank-style steering: sideways input turns you (stickTurn).
 * Forward/back speed used to come from the vertical part alone, so a diagonal push, clamped to the
 * stick's circle, walked at about 71%. Once past the forward/back deadzone the speed now comes from the
 * whole deflection, so a full diagonal push walks at full speed while still turning.
 * Pure sideways input (vertical inside the deadzone) still turns in place.
 */
export function stickForward(x, y) {
  const [, sy] = clampStick(x, y);
  if (Math.abs(sy) < STICK_FORWARD_DEADZONE) return 0;
  const [sx] = clampStick(x, y);
  const mag = Math.hypot(sx, sy);
  return -Math.sign(sy) * Math.min(1, (mag - STICK_FORWARD_DEADZONE) / (1 - STICK_FORWARD_DEADZONE)) ** 0.85;
}

/**
 * Phone sprint: the stick pushed forward and near its edge, the same 1.5x run desktop gets from Shift.
 * Never while chasing the Heeshee Mazode (everyone walks then, phone or keyboard).
 */
export function stickSprint(x, y, chasing = false) {
  if (chasing) return false;
  const [sx, sy] = clampStick(x, y);
  return sy < -STICK_FORWARD_DEADZONE && Math.hypot(sx, sy) >= STICK_SPRINT_AT;
}

/** Everything the phone walking pad reports: forward, turn, and whether this push is a sprint. */
export function stickPad(x, y, { chasing = false } = {}) {
  const [sx] = clampStick(x, y);
  return { f: stickForward(x, y), t: stickTurn(sx), run: stickSprint(x, y, chasing) };
}

/**
 * The phone walking pad (MovePad) reports two numbers, forward and turn. Moria's scenes read them from
 * their input object, the same way the mine's own move() does.
 */
export function applyPadInput(input, forward, turn, run = false) {
  if (!input) return;
  input.f = Number.isFinite(forward) ? forward : 0;
  input.t = Number.isFinite(turn) ? turn : 0;
  input.run = run === true;
}
