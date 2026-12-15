// Optional Google Lyria 3 music cues under public/elhalo/lyria/.
// Missing files fail quietly per track so procedural Web Audio in audio.js carries on.
export const ELHALO_LYRIA_URL = '/elhalo/lyria/';

export const ELHALO_LYRIA = {
  mazo: {
    model: 'lyria-3-clip-preview',
    loop: true,
    fadeIn: 0.12,
    fadeOut: 0.5,
    maxDuration: 30,
    prompt:
      'Instrumental frantic Mexican fairground banda brass and 8-bit arcade chiptune frenzy at 162 BPM in stacked fifths, punchy tuba oom-pah bassline, bright festive trumpets, carnival calliope organ, rapid snare rolls and woodblocks, chaotic joyful fairground hammer power-up theme, original melody, no vocals.',
  },
  nightfall: {
    model: 'lyria-3-clip-preview',
    loop: false,
    fadeIn: 0.15,
    fadeOut: 2.4,
    maxDuration: 8.5,
    prompt:
      'Instrumental eerie Mexican folklore gothic western stinger at 64 BPM, solemn mission church pipe organ minor chord, low ominous mariachi brass swell, hollow desert canyon night wind resonance, theatrical and mysterious, no drums, no vocals.',
  },
  gameover: {
    model: 'lyria-3-clip-preview',
    loop: false,
    fadeIn: 0.1,
    fadeOut: 2.5,
    maxDuration: 9.0,
    prompt:
      'Instrumental slow mournful spaghetti-western mariachi defeat cadence at 60 BPM, lone muted trumpet melody, weathered nylon-string acoustic guitar arpeggio, single distant bronze mission bell toll, tragicomic dust-bowl farewell, no vocals.',
  },
};

export const LYRIA_CLIPS = Object.keys(ELHALO_LYRIA);
