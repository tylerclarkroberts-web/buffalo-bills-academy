// Cue start and length in seconds. Each local recording has 125 ms of
// silence between cuts. See public/credits/Shaft-13-Sounds-LICENSE.txt.
export const cuts = {
  step0: [0, 1.7],
  step1: [1.825, 1.7],
  step2: [3.65, 1.7],
  roar: [5.475, 2.85],
  throat: [8.45, 2.65],
  bellow: [11.225, 3.2],
  shriek: [14.55, 1.1],
  answer: [15.775, 1.18],
  sail: [17.08, 2.34],
  steel: [19.545, 3.1],
  scrape: [22.77, 0.58],
  bow: [23.475, 7.8],
  cello: [31.4, 8.1],
  pulse: [39.625, 1.58],
  dust: [41.33, 7.53],
  payroll: [48.985, 3.433],
};

// The session recordings load independently. A failed or slow score must
// never delay the calls that warn the player of an attack.
export const sessionCuts = {
  sniff: [0, 2.12],
  snort: [2.245, 2.12],
  silk: [4.49, 0.22],
  hook: [4.835, 0.22],
  wake: [5.18, 0.88],
  tail: [6.185, 0.88],
  chirp: [7.19, 0.16],
  claw: [7.475, 0.39],
  glass: [7.99, 1.13],
  flutter: [9.245, 0.129],
  valley: [9.499, 13.45],
  flight: [23.074, 23.86],
  advert: [47.059, 14.44],
};

// Each outdoor bed has two-second equal-power fades printed into both ends.
// Overlap those fades in play, without leaving an infinite loop on a lost socket.
export const fieldCuts = {
  canopy: [0, 13.2],
  swamp: [13.325, 15.6],
  rain: [29.05, 9.12],
  camp: [38.295, 30.92],
  dusk: [69.34, 14.15],
};

export function fieldBank() {
  return soundBank(fieldCuts, new URL('./assets/shaft-field.mp3', import.meta.url));
}

export function sessionBank() {
  return soundBank(sessionCuts, new URL('./assets/shaft-session.mp3', import.meta.url));
}

export function soundBank(index = cuts, url = new URL('./assets/valley-sounds.mp3', import.meta.url)) {
  let decoded;
  let pending;
  return {
    get ready() {
      return !!decoded;
    },
    load(ctx) {
      if (pending) return pending;
      pending = fetch(url)
        .then((response) => {
          if (!response.ok) throw Error('Valley audio unavailable');
          return response.arrayBuffer();
        })
        .then((bytes) => ctx.decodeAudioData(bytes))
        .then((buffer) => {
          decoded = buffer;
          return true;
        })
        .catch(() => {
          pending = null;
          return false;
        });
      return pending;
    },
    // Never queue a missed warning for later. Use the synthesized cue at
    // its original time if the connection or decoder is slow.
    play(ctx, channel, route, name, at, gain, pan = 0, rate = 1, cutoff = 0, envelope, send = 0) {
      if (!decoded) return false;
      const [start, duration] = index[name];
      const src = ctx.createBufferSource();
      const level = ctx.createGain();
      src.buffer = decoded;
      src.playbackRate.value = rate;
      // Footfalls use a short, tapered slice. The jaw snap still gets the
      // full recording. Offset is in source seconds, decay in playback seconds.
      const { offset = 0, decay } = envelope || {};
      if (decay) {
        level.gain.setValueAtTime(0, at);
        level.gain.linearRampToValueAtTime(gain, at + decay * 0.05);
        level.gain.exponentialRampToValueAtTime(gain * 0.01, at + decay * 0.95);
        level.gain.linearRampToValueAtTime(0, at + decay);
      } else level.gain.value = gain;
      if (cutoff) {
        const muffle = ctx.createBiquadFilter();
        muffle.frequency.value = cutoff;
        src.connect(muffle).connect(level);
      } else src.connect(level);
      route(level, pan, channel, send);
      src.start(at, start + offset, decay ? Math.min(duration - offset, decay * rate) : duration - offset);
      return true;
    },
  };
}
