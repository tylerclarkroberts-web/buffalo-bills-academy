// Cue start and length in seconds. One local download with 125 ms of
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
};

export function soundBank() {
  let decoded;
  let pending;
  return {
    load(ctx) {
      if (pending) return pending;
      pending = fetch(new URL('./assets/valley-sounds.mp3', import.meta.url))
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
    play(ctx, channel, route, name, at, gain, pan = 0, rate = 1, cutoff = 0) {
      if (!decoded) return false;
      const [start, duration] = cuts[name];
      const src = ctx.createBufferSource();
      const level = ctx.createGain();
      src.buffer = decoded;
      src.playbackRate.value = rate;
      level.gain.value = gain;
      if (cutoff) {
        const muffle = ctx.createBiquadFilter();
        muffle.frequency.value = cutoff;
        src.connect(muffle).connect(level);
      } else src.connect(level);
      route(level, pan, channel);
      src.start(at, start, duration);
      return true;
    },
  };
}
