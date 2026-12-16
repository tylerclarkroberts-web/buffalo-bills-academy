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
  function start(track, buffer, dest, volume, loop = false) {
    if (!buffer || disposed) return;
    const source = ctx.createBufferSource(), level = ctx.createGain();
    track.source = source;
    track.level = level;
    playing.add(source);
    source.buffer = buffer;
    source.loop = loop;
    level.gain.value = loop ? 0 : volume;
    if (loop) level.gain.setTargetAtTime(volume, ctx.currentTime, .32);
    source.connect(level);
    level.connect(dest);
    source.onended = () => {
      playing.delete(source);
      level.disconnect();
      track.source = null;
    };
    source.start();
  }
  return {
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
