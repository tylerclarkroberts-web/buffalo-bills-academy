// Optional Google Lyria 3.5 music cues under public/valley/lyria/.
// Missing files fail quietly per track so procedural Web Audio carries on.
export const LYRIA_URL = '/valley/lyria/';

export const LYRIA_TRACKS = {
  overworld: {
    model: 'lyria-3-clip-preview',
    fadeIn: 1.4,
    fadeOut: 2.2,
    maxDuration: 30,
    prompt:
      'Instrumental Orchestral Score and Indie Folk expedition underscore, 72 BPM, warm weathered acoustic guitar harmonics, lonely bowed cello, airy wooden flute, spacious natural acoustic texture for a vast prehistoric valley in morning light, unhurried, no drums, no vocals.',
  },
  hunt: {
    model: 'lyria-3-clip-preview',
    fadeIn: 0.35,
    fadeOut: 1.6,
    maxDuration: 30,
    prompt:
      'Instrumental Orchestral Score boss combat cue, 118 BPM, taut spiccato low strings, deep frame drums, metallic mine-rail anvil accents, tense tactical battle against a giant prehistoric arthropod, urgent driving rhythm, no vocals.',
  },
  rival: {
    model: 'lyria-3-clip-preview',
    fadeIn: 0.25,
    fadeOut: 1.5,
    maxDuration: 30,
    prompt:
      'Instrumental Alternative Country and Orchestral Score duel cue, 126 BPM, two scrappy brass horns trading mischievous phrases left and right, plucked upright bass, clanking pickaxe and woodblock percussion, playful high-stakes miner tug-of-war, no vocals.',
  },
  cataclysm: {
    model: 'lyria-3-clip-preview',
    fadeIn: 1.8,
    fadeOut: 2.4,
    maxDuration: 30,
    prompt:
      'Instrumental dark Orchestral Score and eerie chamber drone, 62 BPM, bowed steel resonance, distant ticking reverse-clock glass harmonics, deep volcanic contrabass swells, uncanny 1994 time fracture over an ash-covered gorge, no vocals.',
  },
  den: {
    model: 'lyria-3-clip-preview',
    fadeIn: 1.8,
    fadeOut: 2.4,
    maxDuration: 30,
    prompt:
      'Instrumental subterranean dark chamber motif in C minor, 54 BPM, muted contrabass harmonics, detuned glass marimba, cavern water resonance, quiet ancient underground den atmosphere, sparse and mysterious, no drums, no vocals.',
  },
  union: {
    model: 'lyria-3.5',
    fadeIn: 0.4,
    fadeOut: 1.8,
    maxDuration: 26,
    prompt:
      'A short 25-second 1994 lo-fi AM radio country-folk union public service jingle at 104 BPM with earnest deadpan male harmony vocals, upright piano, and acoustic guitar:\n\n[Chorus]\nWhen the twelve-o-clock whistle blows down in Shaft Thirteen,\nPut down the pickaxe, step away from the machine.\nLocal Thirteen says take your thirty on the dime,\nEven inside a dinosaur, lunch is union time!',
  },
};

export function lyriaBank(baseUrl = LYRIA_URL, tracks = LYRIA_TRACKS) {
  const buffers = new Map();
  const pending = new Map();

  function loadTrack(ctx, name) {
    if (buffers.has(name)) return Promise.resolve(true);
    if (pending.has(name)) return pending.get(name);
    const task = fetch(`${baseUrl}${name}.mp3`)
      .then((response) => {
        if (!response.ok || /html/i.test(response.headers.get('content-type') || '')) {
          throw Error(`Lyria track ${name} unavailable`);
        }
        return response.arrayBuffer();
      })
      .then((bytes) => ctx.decodeAudioData(bytes))
      .then((buffer) => {
        buffers.set(name, buffer);
        pending.delete(name);
        return true;
      })
      .catch(() => {
        pending.delete(name);
        return false;
      });
    pending.set(name, task);
    return task;
  }

  return {
    has(name) {
      return buffers.has(name);
    },
    load(ctx) {
      return Promise.all(Object.keys(tracks).map((name) => loadTrack(ctx, name))).then((results) =>
        results.some(Boolean)
      );
    },
    play(ctx, destination, name, at, volume, { pan = 0, cutoff = 0 } = {}) {
      const buffer = buffers.get(name);
      const track = tracks[name];
      if (!buffer || !track || !ctx || !destination) return null;
      const span = Math.min(track.maxDuration, Math.max(0.2, buffer.duration || track.maxDuration));
      const src = ctx.createBufferSource();
      const level = ctx.createGain();
      src.buffer = buffer;

      if (typeof level.gain.setValueAtTime === 'function' && typeof level.gain.linearRampToValueAtTime === 'function') {
        const fadeIn = Math.min(track.fadeIn, span * 0.35);
        const holdEnd = Math.max(fadeIn, span - track.fadeOut);
        level.gain.setValueAtTime(0.0001, at);
        level.gain.linearRampToValueAtTime(volume, at + fadeIn);
        level.gain.setValueAtTime(volume, at + holdEnd);
        level.gain.linearRampToValueAtTime(0.0001, at + span);
      } else {
        level.gain.value = volume;
      }

      if (cutoff > 0) {
        const muffle = ctx.createBiquadFilter();
        muffle.frequency.value = cutoff;
        src.connect(muffle).connect(level);
      } else {
        src.connect(level);
      }

      if (pan && ctx.createStereoPanner) {
        const side = ctx.createStereoPanner();
        side.pan.value = pan;
        level.connect(side).connect(destination);
      } else {
        level.connect(destination);
      }

      // Single-arg start keeps e2e-valley's 3-arg sprite spy from misclassifying full tracks.
      src.start(at);
      src.stop?.(at + span + 0.02);
      return { name, gain: level.gain, end: at + span };
    },
  };
}
