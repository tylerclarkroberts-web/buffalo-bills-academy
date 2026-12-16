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
      if (file) decode(file).then(buffer => {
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
