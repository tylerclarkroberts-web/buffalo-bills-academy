// The same little two-syllable voice in the passage, at the ledge and
// back in the office. Bend each syllable separately, like a tiny reed.
export function guideCall(ctx, output, call, short = false) {
  const voice = ctx.createPeriodicWave(new Float32Array(5), Float32Array.of(0, 1, .24, .13, .055));
  function pip(delay, length, start, peak, end, volume) {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), env = ctx.createGain();
    osc.setPeriodicWave(voice);
    osc.frequency.setValueAtTime(start, t);
    osc.frequency.exponentialRampToValueAtTime(peak, t + length * .26);
    osc.frequency.exponentialRampToValueAtTime(end, t + length);
    if (call === 'fall') {
      const tremble = ctx.createOscillator(), depth = ctx.createGain();
      tremble.frequency.value = 11;
      depth.gain.value = 31;
      tremble.connect(depth).connect(osc.detune);
      tremble.start(t);
      tremble.stop(t + length);
    }
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(volume, t + .014);
    env.gain.linearRampToValueAtTime(volume * .62, t + length * .55);
    env.gain.exponentialRampToValueAtTime(.0001, t + length);
    osc.connect(env).connect(output);
    osc.start(t);
    osc.stop(t + length);
  }
  if (call === 'alarm') {
    pip(0, .11, 810, 1660, 1340, .105);
    pip(.13, .14, 940, 1880, 1230, .1);
  } else if (call === 'home') {
    pip(.15, .16, 720, 1130, 980, .1);
    pip(.35, .27, 970, 1570, 1790, .095);
  } else if (call === 'fall') {
    if (!short) pip(0, .21, 860, 940, 640, .079);
    pip(short ? 0 : .28, short ? .26 : .64, 745, 763, 275, .085);
  }
}

// The loose catch bounces against the frame. A closing gate lands harder.
export function gateCatch(ctx, output, closed, delay = 0) {
  const t = ctx.currentTime + delay;
  const strike = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .14), ctx.sampleRate);
  const samples = strike.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    const s = i / ctx.sampleRate;
    const crack = Math.exp(-s * 73) + (s < .063 ? 0 : .58 * Math.exp((.063 - s) * 98));
    samples[i] = (Math.random() - .5) * crack * (closed ? .42 : .31);
  }
  const src = ctx.createBufferSource();
  src.buffer = strike;
  src.connect(output);
  src.start(t);
  for (const [gap, hz, gain, length] of [
    [0, closed ? 102 : 195, .14, .19], [0, 823, .036, .29], [.063, closed ? 317 : 534, .052, .14],
  ]) {
    const osc = ctx.createOscillator(), env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(hz, t + gap);
    osc.frequency.exponentialRampToValueAtTime(hz * .91, t + gap + length);
    env.gain.setValueAtTime(0, t + gap);
    env.gain.linearRampToValueAtTime(gain, t + gap + .002);
    env.gain.exponentialRampToValueAtTime(.0001, t + gap + length);
    osc.connect(env).connect(output);
    osc.start(t + gap);
    osc.stop(t + gap + length);
  }
}

// Follow the actual door travel, including stopping and turning back halfway.
// The first reading only establishes position (e.g. unmuting under a gate).
export function movingGate(ctx, output, bank) {
  let last, direction = 0, slide, next = 0;
  const route = (node, pan, dest) => node.connect(dest);
  return opening => {
    const dir = Math.sign(opening - (last ?? opening));
    last = opening;
    const t = ctx.currentTime;
    const end = opening === 0 || opening === 1;
    if (slide && (dir !== direction || end)) {
      slide.gain.setTargetAtTime(0, t, .025);
      slide = null;
    }
    direction = dir;
    if (!dir || t < next) return;
    if (end) {
      const closed = opening === 0;
      bank.play(ctx, output, route, closed ? 'fieldHit' : 'railJoint1', t, .31, 0, closed ? .68 : .94);
      gateCatch(ctx, output, closed);
      next = t + .12;
    } else if (!slide) {
      slide = ctx.createGain();
      slide.connect(output);
      const rate = dir > 0 ? 1.28 : .84;
      if (!bank.play(ctx, slide, route, 'mineGate', t, .34, 0, rate)) gateCatch(ctx, slide, dir < 0);
      next = t + .1;
    }
  };
}
