// Metres per full gait cycle, shared by the feet on the rig and in the mix.
const strides = {
  triceratops: 2.7,
  brachiosaurus: 4.5,
  parasaurolophus: 3.1,
  brontosaurus: 5.85,
  stegosaurus: 3,
  ankylosaurus: 2.52,
  pachycephalosaurus: 2.22,
  dilophosaurus: 2.35,
  allosaurus: 3.54,
  velociraptor: 1.33,
  spinosaurus: 3.53,
  tyrannosaurus: 4.2,
};

export function dinosaurStride(species, run) {
  return strides[species] + run * (species === 'velociraptor' ? 1.21 : 5);
}

// Spend the interval between authoritative snapshots travelling to the newest
// pose. Wrap headings across north and never extrapolate through a wall.
export function travelFraction(actor, timestamp, dt, jump) {
  if (actor.sampleTime !== timestamp) {
    const interval = timestamp - actor.sampleTime;
    actor.remaining = !jump && interval > 0 && interval <= 0.25 ? interval : 0;
    actor.sampleTime = timestamp;
  }
  const fraction = actor.remaining > dt ? dt / actor.remaining : 1;
  actor.remaining = Math.max(0, actor.remaining - dt);
  return fraction;
}

export function turnRate(actor, step, dt) {
  const target = Math.max(-1, Math.min(1, step / (dt * 2.7)));
  actor.steer = (actor.steer || 0) + (target - (actor.steer || 0)) * (1 - Math.exp(-8 * dt));
  return actor.steer;
}
