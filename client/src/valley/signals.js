import { commandSeconds } from '../../../server/valley/training.js';

// Each rig receives the same brief signal, even on another miner's screen.
// Advance between 10 Hz snapshots. The client never grants a hit or a guard.
export function signalClock() {
  let previous = 0,
    left = 0;
  return (partner, dt) => {
    const sample = partner?.commandLeft || 0;
    left = sample !== previous ? sample : Math.max(0, left - dt);
    previous = sample;
    return left > 0 && partner?.hp !== 0 ? Math.max(0, 1 - left / commandSeconds) : 0;
  };
}

export function partnerSignal(kind, phase, root, head, feelers) {
  const pulse = Math.sin(phase * Math.PI);
  const sweep = Math.sin(phase * 2 * Math.PI) * pulse;
  if (kind === 'guard') {
    // Fold antennae back and tuck behind the shell before absorbing a blow.
    head.rotation.x += 0.34 * pulse;
    root.rotation.x += 0.12 * pulse;
    for (const { bone, s } of feelers) bone.rotation.y += s * 0.89 * pulse;
  } else if (kind === 'scan') {
    head.rotation.y += 0.64 * sweep;
    head.rotation.x -= 0.33 * pulse;
    for (const { bone } of feelers) bone.rotation.x -= 0.57 * pulse;
  } else if (kind === 'recall') {
    head.rotation.x -= 0.36 * pulse;
    head.rotation.z += 0.41 * sweep;
    root.rotation.y += 0.31 * sweep;
  } else if (kind === 'skill' || kind === 'attack') {
    // Load onto the hind legs and then drive the head forward. The existing
    // foot solver plants the feet and the actual bite follows the hit timer.
    const load = kind === 'skill' ? 1 : 0.49;
    root.position.z -= load * 0.27 * sweep;
    root.rotation.x -= load * 0.21 * sweep;
    head.rotation.x -= load * 0.27 * sweep;
    for (const { bone, s } of feelers) bone.rotation.y -= s * 0.37 * pulse;
  }
}

export function minerSignal(kind, phase, torso, limbs) {
  const pulse = Math.sin(phase * Math.PI);
  const sweep = Math.sin(phase * 2 * Math.PI) * pulse;
  torso.rotation.y += pulse * (kind === 'guard' ? 0 : 0.25);
  for (const { s, arm, elbow } of limbs) {
    if (kind === 'guard') {
      // Cross both forearms in front of the chest.
      arm.rotation.x -= 0.91 * pulse;
      arm.rotation.z -= s * 0.31 * pulse;
      elbow.rotation.x -= 1.15 * pulse;
    } else if (s > 0) {
      if (kind === 'scan') {
        arm.rotation.x -= 0.92 * pulse;
        arm.rotation.z += 0.55 * pulse;
        elbow.rotation.x -= 1.73 * pulse;
      } else if (kind === 'recall') {
        arm.rotation.z += 1.22 * pulse;
        arm.rotation.x -= 0.65 * pulse;
        elbow.rotation.x -= 1.1 * pulse - 0.68 * sweep;
      } else {
        arm.rotation.x -= 1.72 * pulse;
        arm.rotation.z += (kind === 'skill' ? 1.2 : 0.42) * pulse;
        elbow.rotation.x -= 0.64 * Math.max(0, sweep);
      }
    }
  }
}
