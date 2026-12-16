// Short voiced hums. Each character has a register and cadence, with a
// slightly different contour per line. Render into the normal speech channel
// so mouth motion, fades, music ducking and the sound toggle stay in sync.
function mumble(ctx, cue) {
  const [pitch, pace] = cue.startsWith('nurse') ? [205, .18]
    : cue.startsWith('osama') ? [112, .24]
    : cue.startsWith('jafar') ? [145, .19]
    : cue.startsWith('heeshee') ? [174, .15] : [91, .25];
  let seed = 0;
  for (const c of cue) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const beats = 3 + seed % 3, rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil((beats + .5) * pace * rate), rate);
  const samples = buffer.getChannelData(0);
  let phase = 0;
  for (let i = 0; i < beats; i++) {
    const last = i === beats - 1;
    const start = Math.floor(i * pace * rate);
    const length = Math.floor(pace * rate * (last ? 1.45 : .9));
    const tone = pitch * (.9 + ((seed >>> (i * 4)) & 15) / 60);
    for (let j = 0; j < length; j++) {
      const t = j / length, vowel = Math.sin(Math.PI * t);
      phase += 2 * Math.PI * tone * (1 + .09 * vowel - (last ? .24 : .08) * t) / rate;
      samples[start + j] = .14 * vowel * (Math.sin(phase) + .48 * Math.sin(2 * phase)
        + .32 * vowel * Math.sin(3 * phase) + .15 * Math.sin(5 * phase));
    }
  }
  return buffer;
}

// One current song and one speech line. Decoding a long song may take
// longer than the scene it belongs to. Never start a stale cue.
export function shaftSound(ctx, music, effects) {
  const playing = new Set(), sounds = new Map();
  let song, speech, disposed = false;
  function decode(file) {
    return fetch('/shaft13/' + file + '.mp3')
      .then(r => r.ok ? r.arrayBuffer() : Promise.reject())
      .then(bytes => ctx.decodeAudioData(bytes))
      .catch(() => null);
  }
  function fade(track, time) {
    if (!track?.source) return;
    track.level.gain.setTargetAtTime(0, ctx.currentTime, time / 4);
    track.source.stop(ctx.currentTime + time);
  }
  // Keep dialogue audible through the long gaps in a sentence. Only the
  // current voice may bring the score back up when its recording ends.
  function mix() {
    if (!disposed && song?.source)
      song.level.gain.setTargetAtTime(speech?.source ? .18 : .45, ctx.currentTime, speech?.source ? .065 : .32);
  }
  function start(track, buffer, dest, volume, loop = false) {
    if (!buffer || disposed) return;
    const source = ctx.createBufferSource(), level = ctx.createGain();
    track.source = source;
    track.level = level;
    playing.add(source);
    source.buffer = buffer;
    source.loop = loop;
    level.gain.value = loop ? 0 : volume;
    if (loop || track === speech) mix();
    source.connect(level);
    level.connect(dest);
    source.onended = () => {
      playing.delete(source);
      level.disconnect();
      track.source = null;
      if (track === speech) mix();
    };
    track.started = ctx.currentTime;
    source.start();
  }
  return {
    // Sample a short window of the decoded line to let the speaker go
    // still during pauses, even when the player lingers on the same page.
    get speechLevel() {
      const buffer = speech?.source?.buffer;
      if (!buffer) return 0;
      const samples = buffer.getChannelData(0);
      const first = Math.floor((ctx.currentTime - speech.started) * buffer.sampleRate);
      const end = Math.min(samples.length, first + Math.floor(buffer.sampleRate * .05));
      let peak = 0;
      for (let i = first; i < end; i += 16) peak = Math.max(peak, Math.abs(samples[i]));
      return Math.min(1, peak * 6);
    },
    get scored() { return !!song?.source; },
    music(file) {
      if (song?.file === file) return;
      fade(song, .72);
      const track = song = { file };
      if (file) decode(file).then(buffer => {
        if (song === track) start(track, buffer, music, .45, true);
      });
    },
    speech(file) {
      fade(speech, .06);
      const track = speech = { file };
      mix();
      if (!file) return;
      if (file !== 'followerMany' && file !== 'followerGuide') {
        start(track, mumble(ctx, file), effects, 1);
        return;
      }
      decode(file).then(buffer => {
        if (speech === track) start(track, buffer, effects, 1);
      });
    },
    fx(file, volume) {
      if (!sounds.has(file)) sounds.set(file, decode(file));
      const requested = ctx.currentTime;
      sounds.get(file).then(buffer => {
        if (ctx.currentTime - requested < .4) start({}, buffer, effects, volume);
      });
    },
    dispose() {
      disposed = true;
      for (const source of playing) source.stop();
      sounds.clear();
    },
  };
}
