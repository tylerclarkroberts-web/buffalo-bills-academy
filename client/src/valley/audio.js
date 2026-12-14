import { nearestPass, traces } from '../../../server/valley/traces.js';
import { dinosaurSound } from './dinosaurAudio.js';
import { pursuer } from '../../../server/valley/dinosaurField.js';
import { encounterSound } from './encounterAudio.js';
import { preferences } from './preferences.js';
// Original score for The Early Shift. The clock's open fifth becomes the
// horn call above camp. The descent and server already tick regularly, so
// schedule ahead on Web Audio's clock without a separate background timer.
import { stepLength } from '../../../server/valley/catalog.js';
const hz = (key) => 440 * 2 ** ((key - 69) / 12);
const vary = (low, high) => low + Math.random() * (high - low);

// Bass, three string parts, expression, then [entrance, pitch, duration].
// Pitches in MIDI, time in eighth notes. Leave room for the valley calls.
const score = [
  // Through the tree line. The high D arrives as the camera clears camp.
  [38, 50, 57, 65, 0.74, [3, 50, 2], [5, 57, 3]],
  [34, 53, 57, 62, 1.12, [0, 62, 5], [5, 64, 1], [6, 65, 2]],
  [41, 53, 57, 60, 1.03, [0, 60, 5], [6, 57, 2]],
  [36, 52, 55, 62, 0.84, [0, 55, 5]],
  [38, 50, 57, 64, 0.81, [1, 57, 2], [3, 62, 3], [6, 65, 2]],
  [43, 50, 58, 65, 0.96, [0, 67, 3], [3, 65, 2], [5, 62, 3]],
  [34, 53, 60, 65, 0.83, [0, 60, 3], [4, 58, 3]],
  [33, 52, 57, 61, 0.64, [0, 57, 4]],
  // Under the canopy. A woodwind takes the middle eight above moving bass.
  [38, 53, 57, 62, 0.68],
  [36, 52, 57, 60, 0.64, [2, 64, 3], [5, 60, 1], [6, 57, 2]],
  [34, 50, 53, 57, 0.75, [0, 62, 6]],
  [29, 48, 57, 65, 0.79, [3, 60, 2], [5, 65, 3]],
  [31, 50, 58, 65, 0.8, [0, 62, 4], [4, 58, 2], [6, 55, 2]],
  [38, 50, 57, 65, 0.7, [0, 57, 5]],
  [39, 51, 58, 67, 0.9, [2, 58, 2], [4, 63, 4]],
  [36, 52, 55, 62, 1.01, [0, 64, 4], [6, 55, 2]],
  // Out over the ridge. The brass returns a third higher, then falls away.
  [41, 48, 57, 65, 1.08, [0, 53, 3], [3, 60, 3], [6, 65, 2]],
  [36, 52, 55, 64, 1.16, [0, 67, 5], [5, 64, 1], [6, 60, 2]],
  [38, 50, 57, 65, 1.21, [0, 69, 5], [5, 67, 1], [6, 65, 2]],
  [34, 53, 58, 62, 1.04, [0, 62, 6]],
  [31, 50, 59, 67, 1.03, [0, 55, 2], [2, 62, 3], [5, 67, 3]],
  [34, 53, 57, 65, 0.94, [0, 65, 4], [4, 60, 2], [6, 58, 2]],
  [33, 52, 57, 62, 0.82, [0, 57, 5]],
  [33, 52, 57, 61, 0.58],
];

export function soundscape() {
  let ac, bus, grains, echo, waves, hall, ensemble;
  let enabled = false;
  const playEncounter = encounterSound();
  const dinosaurs = dinosaurSound(tone, noise);
  let volumes = preferences(),
    channels,
    channel = 'effects';
  function mix(values) {
    volumes = values;
    if (bus)
      for (const [name, node] of Object.entries(channels)) {
        node.gain.setTargetAtTime(values[name] / 100, ac.currentTime, 0.028);
      }
  }
  let beat = 0,
    nextBeat = 0,
    nextBed = 0,
    nextThunder = 0,
    nextWings = 0,
    nextCall = 0;
  let last,
    foot = 0,
    stride = 0;

  // MineAudio owns the context for the whole visit. Give each scene its
  // own mix so a mute or a scene change cuts even notes scheduled ahead.
  function resume() {
    if (enabled && (ac?.state === 'suspended' || ac?.state === 'interrupted') && !document.hidden)
      ac.resume().catch(() => {});
  }
  function enable(ctx) {
    if (ac !== ctx) {
      pause();
      ac = ctx;
      grains = waves = hall = null;
    }
    enabled = true;
    resume();
  }
  function pause() {
    if (bus) {
      const retiring = bus;
      retiring.gain.setTargetAtTime(0, ac.currentTime, 0.018);
      setTimeout(() => retiring.disconnect(), 160);
      bus = null;
    }
    ensemble = echo = null;
    last = null;
    dinosaurs.reset();
    stride = 0;
    beat = nextBeat = nextBed = nextThunder = nextWings = nextCall = 0;
  }
  function connect() {
    if (!enabled || !ac || document.hidden || ac.state === 'closed') return false;
    if (bus) return true;
    bus = ac.createGain();
    bus.gain.value = 1.14;
    bus.connect(ac.destination);
    channels = { music: ac.createGain(), ambient: ac.createGain(), effects: ac.createGain() };
    for (const [name, node] of Object.entries(channels)) {
      node.gain.value = volumes[name] / 100;
      node.connect(bus);
    }
    // A single quiet reflection on pitched sounds. Dry transients stay crisp.
    echo = ac.createDelay(1);
    echo.delayTime.value = 0.235;
    const send = ac.createGain();
    send.gain.value = 0.15;
    echo.connect(send).connect(channels.effects);
    if (!grains) {
      grains = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
      const data = grains.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
    }
    return true;
  }

  function route(gain, pan, output) {
    if (pan && ac.createStereoPanner) {
      const side = ac.createStereoPanner();
      side.pan.value = pan;
      gain.connect(side).connect(output);
    } else gain.connect(output);
  }

  function voice(source, at, length, volume, attack, pan, pitched) {
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(gain);
    route(gain, pan, channels[channel]);
    if (pitched && channel === 'effects') gain.connect(echo);
  }
  function tone(at, from, to, length, volume, shape = 'sine', pan = 0, attack = 0.007) {
    const osc = ac.createOscillator();
    osc.type = shape;
    osc.frequency.setValueAtTime(from, at);
    if (from !== to) osc.frequency.exponentialRampToValueAtTime(to, at + length);
    voice(osc, at, length, volume, attack, pan, true);
    osc.start(at);
    osc.stop(at + length + 0.01);
  }
  function filteredNoise(at, from, to, length) {
    const src = ac.createBufferSource(),
      filter = ac.createBiquadFilter();
    src.buffer = grains;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + length);
    src.connect(filter);
    src.start(at, vary(0, 0.4));
    src.stop(at + length + 0.01);
    return filter;
  }
  function noise(at, from, to, length, volume, pan = 0, attack = 0.006) {
    voice(filteredNoise(at, from, to, length), at, length, volume, attack, pan, false);
  }
  // Overlap swells to keep the wind and surf continuous between snapshots.
  // Like the short effects, each voice ends on its own if the socket stalls.
  function swell(at, from, to, volume, pan) {
    const amp = ac.createGain();
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(volume, at + 1.18);
    amp.gain.linearRampToValueAtTime(0, at + 2.56);
    filteredNoise(at, from, to, 2.56).connect(amp);
    route(amp, pan, channels.ambient);
  }
  function bell(at, key, gain, pan = 0) {
    const f = hz(key);
    tone(at, f, f, 1.38, gain, 'triangle', pan);
    tone(at, f * 2.02, f * 2, 0.58, gain * 0.3, 'sine', -pan);
  }
  function chime(at, keys, gain, spacing = 0.118) {
    keys.forEach((key, n) => bell(at + spacing * n, key, gain));
  }

  function orchestra() {
    if (!waves) {
      const color = (...partials) => ac.createPeriodicWave(new Float32Array(partials.length + 1), [0, ...partials]);
      waves = {
        horn: color(1, 0.69, 0.42, 0.26, 0.14, 0.07, 0.03),
        bow: color(1, 0.48, 0.36, 0.21, 0.15, 0.11, 0.07, 0.05, 0.03, 0.02),
        flute: color(1, 0.14, 0.09, 0.024),
      };
      // A short stereo hall made from the same noise as the wind. Only the
      // orchestra feeds it so danger cues and footsteps stay dry and local.
      hall = ac.createBuffer(2, ac.sampleRate * 1.8, ac.sampleRate);
      const wind = grains.getChannelData(0);
      for (let ch = 0; ch < 2; ch++) {
        const data = hall.getChannelData(ch);
        for (let i = 0; i < data.length; i++) {
          const t = i / ac.sampleRate;
          data[i] = wind[i + ch * ac.sampleRate] * Math.min(1, t / 0.08) * Math.exp(-3.3 * t);
        }
      }
    }
    ensemble = ac.createGain();
    ensemble.connect(channels.music);
    const space = ac.createConvolver(),
      damp = ac.createBiquadFilter(),
      send = ac.createGain();
    space.buffer = hall;
    damp.type = 'lowpass';
    damp.frequency.value = 2300;
    send.gain.value = 0.75;
    ensemble.connect(space).connect(damp).connect(send).connect(channels.music);
  }

  // Let long notes breathe. Bow strokes overlap and drift past one another,
  // while the horn leans up into its note and the flute speaks more quickly.
  function play(part, at, key, span, volume, pan, cents = 0) {
    if (!ensemble) orchestra();
    const osc = ac.createOscillator(),
      amp = ac.createGain();
    const bow = part === 'bow',
      attack = Math.min(span * 0.38, bow ? 1.24 : part === 'horn' ? 0.32 : 0.14),
      end = at + span + Math.min(span * 0.5, bow ? 1.18 : 0.52);
    osc.setPeriodicWave(waves[part]);
    osc.frequency.value = hz(key);
    osc.detune.setValueAtTime(cents + (bow ? vary(-4, 4) : -11), at);
    osc.detune.linearRampToValueAtTime(cents, at + attack);
    osc.detune.linearRampToValueAtTime(cents + vary(-4, 4), end);
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(volume * 0.74, at + attack);
    amp.gain.linearRampToValueAtTime(volume, at + span * 0.65);
    amp.gain.linearRampToValueAtTime(volume * 0.59, at + span);
    amp.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(amp);
    route(amp, pan, ensemble);
    osc.start(at);
    osc.stop(end + 0.01);
  }

  function playBeat(zone, at, tick, interval) {
    const bar = Math.floor(tick / 8) % score.length,
      n = tick % 8,
      chord = score[bar];
    if (zone === 'rail') {
      if (n === 0) {
        const bass = hz(chord[0]);
        tone(at, bass, bass, interval * 9, 0.089, 'triangle', 0, 0.085);
        bell(at, chord[2], 0.057);
      }
      if (!(n % 2)) noise(at, n % 4 ? 1260 : 1850, 720, 0.12, 0.035, n % 4 ? -0.28 : 0.28);
      return;
    }

    const hunt = zone === 'hunt' || zone === 'rival',
      dusk = zone === 'dusk',
      swell = chord[4] * (hunt ? 0.64 : dusk ? 0.69 : zone === 'camp' ? 0.88 : 1);
    if (!n) {
      play('bow', at, chord[0], interval * 8, 0.084 * swell, 0);
      for (let k = 1; k < 4; k++) {
        const pan = (2 - k) * 0.42;
        play('bow', at, chord[k], interval * 8, 0.034 * swell, pan - 0.28, -5);
        play('bow', at + 0.047, chord[k], interval * 8, 0.032 * swell, pan + 0.28, 5);
      }
    }
    if (zone === 'rival' && !(n % 2)) {
      // Two miners trade answers across the stereo field.
      play('horn', at, chord[n % 4 ? 2 : 1], interval * 1.14, 0.065, n % 4 ? 0.54 : -0.54);
      tone(at + interval * 0.5, 238, 74, 0.2, 0.06, 'triangle');
    }
    if (hunt) {
      // Double time underneath the same harmony so entering a fight never
      // cuts off a held note or starts the theme over.
      if ([0, 3, 4, 6].includes(n)) tone(at, 146, 45, 0.42, 0.145, 'triangle');
      if (n === 2 || n === 6) noise(at, 1170, 240, 0.32, 0.14);
      play('bow', at, chord[n % 2 ? 1 : 0], interval * 0.58, 0.073, -0.21);
      if (n % 2) play('bow', at + interval / 2, chord[2], interval * 0.42, 0.052, 0.28);
    }
    const reprise = Math.floor(tick / (8 * score.length)) % 2;
    const wind = dusk || (bar >= 8 && bar < 16) || (reprise && bar < 8);
    for (let i = 5; i < chord.length; i++) {
      const [start, key, length] = chord[i];
      if (n !== start) continue;
      if (wind) play('flute', at, key + 12, length * interval, 0.052 * swell, 0.31);
      else play('horn', at, key, length * interval, 0.097 * swell, -0.2);
      if (!hunt && !dusk && bar >= 16 && length >= 3) {
        play(reprise ? 'flute' : 'bow', at + 0.08, key + 12, length * interval, 0.03 * swell, 0.48);
      }
    }
  }
  function rhythm(zone) {
    const now = ac.currentTime;
    const interval = 30 / { rail: 72, camp: 71, grass: 68, dusk: 60, hunt: 76, rival: 82 }[zone];
    if (nextBeat < now) nextBeat = now;
    while (nextBeat <= now + 0.23) {
      playBeat(zone, nextBeat, beat++, interval);
      nextBeat += interval;
    }
  }

  function discovery() {
    // Fan out through the chord that's already sounding on the first visit
    // to a region. No fixed-key jingle fighting the score underneath.
    const chord = score[Math.floor(Math.max(0, beat - 1) / 8) % score.length];
    for (let k = 1; k <= 3; k++) {
      play('flute', ac.currentTime + 0.27 * (k - 1), chord[k] + 12, k === 3 ? 1.22 : 0.36, 0.049, (k - 2) * 0.44);
    }
  }

  function step(kind) {
    const at = ac.currentTime,
      pan = foot++ % 2 ? -0.22 : 0.22;
    const wet = kind === 'wade',
      rail = kind === 'rail',
      fast = kind === 'run';
    // Keep all boot contacts well below the orchestra, including splashes.
    tone(at, vary(145, 184), 62, 0.18, fast ? 0.015 : 0.011, 'triangle', pan);
    noise(at, wet ? 840 : 490, 122, 0.24, 0.033, pan);
    noise(at + 0.035, wet ? 3400 : 1800, 580, wet ? 0.46 : 0.16, wet ? 0.023 : 0.013, pan);
    if (wet) tone(at + 0.086, vary(265, 416), 930, 0.18, 0.004, 'sine', -pan);
    if (rail) tone(at + 0.025, 425, 405, 0.27, 0.004, 'triangle', pan);
  }

  function cue(kind) {
    if (!connect()) return;
    const at = ac.currentTime;
    switch (kind) {
      case 'whistleLow':
      case 'whistleHigh': {
        const hz = kind === 'whistleLow' ? 372 : 558;
        tone(at, hz * 0.89, hz, 0.36, 0.077);
        tone(at + 0.035, hz * 2, hz * 1.98, 0.32, 0.024);
        noise(at, 1650, 900, 0.23, 0.032);
        break;
      }
      case 'radio':
        noise(at, 3200, 680, 0.46, 0.093);
        tone(at + 0.12, 883, 879, 0.18, 0.034, 'triangle');
        tone(at + 0.43, 659, 631, 0.27, 0.049, 'triangle');
        break;
      case 'tap':
        tone(at, 465, 714, 0.124, 0.072);
        break;
      case 'rail':
      case 'step':
      case 'run':
      case 'wade':
        step(kind);
        break;
      case 'punch':
        for (let k = 0; k < 5; k++) {
          tone(at + k * 0.16, 85 * 1.29 ** k, 690 * 1.29 ** k, 1.84, 0.076, 'sine', (k - 2) * 0.32, 0.44);
        }
        noise(at, 100, 3400, 1.72, 0.18, 0, 0.74);
        chime(at + 1.56, [62, 69, 74, 81], 0.12, 0.12);
        break;
      case 'rift':
        // The punch clock rings backwards as the gap opens over camp.
        [81, 74, 69, 62].forEach((key, i) => bell(at + i * 0.094, key, 0.065, 0.54 - i * 0.36));
        noise(at, 2940, 110, 1.4, 0.34, 0, 0.43);
        tone(at, hz(62), hz(38), 1.5, 0.118, 'triangle', 0, 0.31);
        break;
      case 'landing':
        // A pair of work boots, then a much smaller set of feet.
        tone(at, 142, 42, 0.46, 0.25, 'triangle', -0.12);
        noise(at, 930, 165, 0.41, 0.46, -0.12);
        noise(at + 0.17, 2160, 430, 0.26, 0.24, 0.34);
        tone(at + 0.18, 360, 167, 0.17, 0.097, 'triangle', 0.34);
        break;
      case 'vista':
        // Leather-thin wing beats pass close to the camera and recede.
        for (let i = 0; i <= 12; i++) {
          const x = (i - 6) / 6;
          noise(at + i * 0.079, 1120 - 390 * x, 248, 0.16, 0.32 - 0.27 * x * x, x * 0.9, 0.026);
        }
        tone(at, 179, 94, 1.32, 0.091, 'triangle', -0.24, 0.47);
        bell(at + 0.56, 69, 0.069, -0.23);
        bell(at + 0.8, 74, 0.079, 0.23);
        break;
      case 'drip':
        tone(at, 360, 940, 0.25, 0.105, 'sine', 0.4);
        break;
      case 'capture':
        noise(at, 740, 2900, 0.37, 0.24);
        tone(at, 295, 1300, 0.42, 0.089);
        break;
      case 'skill':
        tone(at, 97, 320, 0.56, 0.14, 'triangle');
        tone(at + 0.08, 150, 790, 0.35, 0.081);
        noise(at, 280, 2500, 0.37, 0.32);
        break;
      case 'guard':
        chime(at, [55, 62, 67], 0.105, 0.043);
        break;
      case 'recall':
        chime(at, [81, 74], 0.098);
        break;
      case 'scan':
        tone(at, 390, 1170, 0.74, 0.085);
        bell(at + 0.33, 81, 0.067);
        break;
      case 'dodge':
        noise(at, 480, 2100, 0.34, 0.32, -0.32, 0.086);
        break;
      case 'attack':
      case 'duel':
        tone(at, 365, 675, 0.25, 0.095, 'triangle');
        break;
      case 'use':
        chime(at, [65, 72], 0.083);
        break;
      case 'hit':
        tone(at, 189, 44, 0.42, 0.21, 'triangle');
        noise(at, 2100, 165, 0.35, 0.37);
        break;
      case 'warning':
        noise(at, 390, 1800, 0.52, 0.25, 0, 0.15);
        tone(at, 215, 493, 0.51, 0.11, 'triangle', 0, 0.11);
        break;
      case 'rival':
        chime(at, [62, 61, 55], 0.125, 0.18);
        break;
      case 'strike':
        tone(at, 235, 102, 0.22, 0.14);
        noise(at, 3150, 520, 0.19, 0.22);
        break;
      case 'found':
        chime(at, [74, 81], 0.105);
        break;
      case 'shipment':
        // Two axles, picking up speed until the time clock swallows them.
        for (const offset of [0, 0.16, 0.43, 0.55, 0.76, 0.85, 0.99, 1.06]) {
          noise(at + offset, 1200, 230, 0.095, 0.097);
          tone(at + offset, 286, 109, 0.12, 0.06, 'triangle');
        }
        noise(at + 0.88, 270, 2450, 0.39, 0.12, 0, 0.16);
        chime(at + 1.18, [74, 81, 86], 0.09, 0.08);
        break;
      case 'caught':
        chime(at, [65, 69, 72, 79], 0.11, 0.086);
        break;
      case 'home':
        chime(at, [62, 65, 69, 72, 74], 0.098);
        break;
      case 'down':
        chime(at, [65, 62, 57, 50], 0.1, 0.194);
        break;
    }
  }

  // Retire the entire hunt (including queued danger calls). The new bus
  // obeys the effects slider and can be cut with a single pause on skip.
  function fall(cause) {
    pause();
    if (!connect()) return;
    channel = 'effects';
    const t = ac.currentTime;
    if (cause === 'rex') {
      // Jaws close, a low growl as the head lifts, then a toss and a gulp.
      noise(t, 320, 1640, 0.38, 0.27, -0.28, 0.15);
      noise(t + 0.35, 2400, 180, 0.25, 0.34);
      tone(t + 0.36, 159, 44, 0.49, 0.18, 'triangle');
      for (const f of [62, 73, 136]) {
        tone(t + 0.45, f, f * 1.55, 1.37, 0.057, 'triangle', 0, 0.37);
      }
      noise(t + 0.57, 227, 680, 1.25, 0.26, 0, 0.39);
      noise(t + 1.61, 290, 1940, 0.58, 0.24, 0.31, 0.19);
      tone(t + 2.35, 104, 285, 0.16, 0.12, 'triangle');
      noise(t + 2.44, 630, 72, 0.75, 0.39);
      tone(t + 2.46, 246, 58, 0.59, 0.14);
      tone(t + 2.64, 123, 42, 0.54, 0.088, 'triangle');
    } else if (cause === 'raptor') {
      // A rush of feathers, the knockdown, then two more landings.
      noise(t, 890, 3110, 0.37, 0.22, -0.39, 0.12);
      for (const [delay, pan] of [
        [0.32, 0],
        [0.81, 0.62],
        [1.23, -0.55],
      ]) {
        noise(t + delay, 2210, 240, 0.27, 0.23, pan);
        tone(t + delay, 177, 47, 0.39, 0.13, 'triangle', pan);
        tone(t + delay + 0.11, 430 + pan * 145, 173, 0.57, 0.054, 'sawtooth', pan, 0.075);
      }
      noise(t + 0.51, 870, 213, 1.38, 0.23, 0.1, 0.13);
    } else if (cause === 'spino') {
      // The long jaws clap shut, shake the pack, then pull it down.
      noise(t, 480, 2590, 0.46, 0.24, 0, 0.17);
      noise(t + 0.35, 2950, 258, 0.27, 0.35);
      tone(t + 0.36, 155, 39, 0.69, 0.16, 'triangle');
      for (const f of [61, 68, 126]) tone(t + 0.51, f, f * 1.63, 1.38, 0.056, 'sawtooth', 0, 0.24);
      for (const [delay, pan] of [
        [1.04, -0.53],
        [1.26, 0.47],
        [1.48, -0.37],
      ])
        noise(t + delay, 221, 1140, 0.36, 0.32, pan, 0.072);
      noise(t + 1.79, 2040, 73, 0.85, 0.32, 0.1, 0.13);
      tone(t + 1.9, 134, 35, 0.57, 0.17, 'triangle');
    } else if (cause === 'shark') {
      noise(t, 2090, 94, 1.64, 0.33, 0, 0.08);
      tone(t + 0.09, 152, 38, 1.36, 0.14, 'triangle');
      for (let i = 0; i < 8; i++) {
        const f = vary(148, 320);
        tone(t + 0.22 + i * 0.13, f, f * 2.6, 0.14, 0.042 - i * 0.004, 'sine', vary(-0.55, 0.55));
      }
    } else {
      if (cause === 'lava') {
        noise(t, 4110, 480, 1.9, 0.27, 0, 0.2);
        for (const delay of [0.03, 0.17, 0.35, 0.42, 0.87, 1.1]) {
          noise(t + delay, 2120, 120, 0.24, 0.18, vary(-0.53, 0.53));
        }
      } else if (cause === 'venom') {
        for (const delay of [0, 0.51, 1.22]) {
          tone(t + delay, 119, 53, 0.22, 0.16 - delay * 0.08);
          tone(t + delay + 0.13, 90, 45, 0.17, 0.11 - delay * 0.06);
        }
      } else if (cause === 'bug') {
        noise(t, 3610, 745, 0.23, 0.32);
        tone(t + 0.03, 312, 66, 0.32, 0.13, 'triangle');
      }
      // Air past the helmet, then boots and pack hitting the ground.
      const impact = t + (cause === 'venom' ? 1.05 : 0.63);
      noise(t, 1350, 280, impact - t, 0.18, 0.25, 0.24);
      tone(impact, 132, 41, 0.52, 0.15, 'triangle');
      noise(impact, 1040, 135, 0.41, 0.24);
    }
    // The lift's clock-out bell even rings inside a dinosaur.
    const out = t + ({ rex: 2.98, raptor: 2.08, spino: 2.47 }[cause] ?? 1.5);
    tone(out, hz(69), hz(69), 0.31, 0.049, 'triangle');
    tone(out + 0.13, hz(62), hz(62), 0.38, 0.053, 'triangle');
  }

  function tunnel(distance, progress) {
    if (!connect() || progress) return;
    channel = 'music';
    rhythm('rail');
    channel = 'effects';
    const t = ac.currentTime;
    if (t < nextBed) return;
    nextBed = t + 1.6;
    noise(t, 465, 120, 2.58, 0.14, -0.46, 0.72);
    if (distance > 72) {
      const power = Math.min(1, (distance - 72) / 36);
      tone(t, 147, 146, 2.93, 0.055 * power + 0.003, 'triangle', -0.2, 0.65);
      bell(t + 0.75, 69, 0.049 * power + 0.007, 0.45);
    }
  }

  function thunder(s, now) {
    // A flash belongs to the shared clock. Never replay a past strike when
    // joining, returning to the tab or receiving a backlog of snapshots.
    if (!s.thunder || !last || s.thunder <= last.thunder || now < nextThunder) return;
    const gap = s.time - last.time;
    if (!(gap > 0 && gap < 0.8)) return;
    nextThunder = now + 3.6;
    const at = now + vary(0.85, 1.25),
      pan = vary(-0.62, 0.62),
      power = s.hunt ? 0.55 : vary(0.8, 1) * (s.weather === 'rain' ? 0.72 : s.weather === 'ash' ? 0.43 : 1);
    noise(at, 1430, 170, 0.64, 0.18 * power, pan, 0.024);
    noise(at + 0.07, 342, 73, 2.41, 0.63 * power, pan, 0.12);
    tone(at + 0.12, 74, 35, 1.78, 0.071 * power, 'triangle', pan, 0.16);
    swell(at + 0.19, 164, 58, 0.39 * power, -pan);
    swell(at + 1.38, 111, 63, 0.21 * power, pan * 0.4);
  }

  function eruption(s, p, now) {
    const dx = 581 - p.x,
      dz = -568 - p.z,
      distance = Math.hypot(dx, dz),
      near = 1 / (1 + (distance / 175) ** 2),
      pan = (dx * Math.cos(p.yaw || 0) + dz * Math.sin(p.yaw || 0)) / Math.max(1, distance);
    const volume = s.volcanic * (0.24 + near * 0.76);
    swell(now, vary(109, 189), 54, 0.47 * volume, pan * 0.48);
    if (Math.random() < 0.32) noise(now + 0.34, 277, 82, 2.43, 0.51 * volume, pan, 0.13);
    // A faint hot-rock crackle only carries as far as the rim.
    if (distance < 125) {
      for (let i = 0; i < 4; i++)
        noise(now + vary(0, 1.16), vary(1340, 3600), 380, vary(0.09, 0.27), 0.12 * volume, vary(-0.9, 0.9));
    }
  }

  // Let a nearby miner hear the catch even when it's just out of view.
  // Only sound a beat on crossing it in consecutive live snapshots.
  const beats = { fish: [0.55], prey: [0.46], duel: [0.125, 0.375, 0.625, 0.875], court: [0.2, 0.57] };
  function wildlife(s, p, now) {
    if (!last || s.time <= last.time || s.time - last.time > 0.45) return;
    if (s.faun?.line && s.faun.wave != null && !last.hello) {
      // The familiar little two-part bleat under the umbrella.
      tone(now, 345, 244, 0.16, 0.041, 'sawtooth');
      tone(now + 0.14, 305, 196, 0.44, 0.033, 'sawtooth');
      tone(now + 0.15, 610, 395, 0.4, 0.03, 'triangle');
    }
    for (const w of s.wilds) {
      const e = w.interaction;
      if (!e || e.role || !beats[e.kind]) continue;
      const d = Math.hypot(w.x - p.x, w.z - p.z);
      if (d >= 27) continue;
      const prior = last.wilds.find((a) => a.id === w.id)?.interaction;
      if (prior?.kind !== e.kind || !beats[e.kind].some((u) => prior.progress < u && e.progress >= u)) continue;
      const pan = ((w.x - p.x) * Math.cos(p.yaw) + (w.z - p.z) * Math.sin(p.yaw)) / Math.max(1, d);
      const vol = 1 - d / 27;
      if (e.kind === 'fish') {
        noise(now, 2200, 390, 0.42, 0.17 * vol, pan);
        tone(now + 0.09, 413, 660, 0.1, 0.047 * vol, 'sine', pan);
      } else if (e.kind === 'court') {
        tone(now, 920, 1530, 0.15, 0.047 * vol, 'sine', pan);
        tone(now + 0.32, 1140, 880, 0.21, 0.031 * vol, 'sine', -pan);
      } else {
        noise(now, 1740, 218, 0.14, 0.11 * vol, pan);
        tone(now, 248, 88, 0.1, 0.069 * vol, 'triangle', pan);
      }
    }
  }

  function outdoors(s, p, waterDepth) {
    const now = ac.currentTime;
    const storm = s.weather === 'storm';
    const gale = s.gale ?? (storm ? 1 : s.weather === 'rain' ? 0.64 : 0);
    const stream = p.depth > 0 || (!s.safe && p.z < 0 && p.x < 0);
    thunder(s, now);
    if (now >= nextBed) {
      nextBed = now + vary(1.05, 1.27);
      noise(now, stream ? 1340 : 526, 244, 2.59, stream ? 0.081 : 0.053, 0.38, 0.91);
      if (gale) swell(now, vary(319, 745), 148, 0.23 * gale, vary(-0.74, 0.74));
      if (storm || s.weather === 'rain') {
        swell(now, 3400, 2600, 0.094 * gale, -0.36);
        swell(now + 0.38, 4900, 3480, 0.064 * gale, 0.42);
      }
      if (s.volcanic) eruption(s, p, now);
      if (s.surge && !s.safe) {
        // Sample the actual banks. High ground above the flood stays quiet.
        let wet = p.depth > 0 ? 4 : 0;
        if (waterDepth) {
          for (let i = 0; i < 8; i++) {
            const angle = (i * Math.PI) / 4;
            if (waterDepth(p.x + 12 * Math.sin(angle), p.z + 12 * Math.cos(angle), s.sea) > 0) wet++;
          }
        }
        if (wet) {
          const surf = s.surge * Math.min(1, wet / 5);
          swell(now, 740, 210, 0.19 * surf, -0.31);
          swell(now + 0.5, 2040, 824, 0.11 * surf, 0.46);
        }
      }
    }
    // A short, directional flutter on a close pass leaves room for the
    // warning cue. Perched animals and the miner's own partner stay quiet.
    if (now >= nextWings && !s.hunt) {
      const flyby = s.wilds.find(
        (w) =>
          w.altitude > 0.8 &&
          ['fly', 'flee', 'lured'].includes(w.behavior) &&
          Math.hypot(w.x - p.x, w.z - p.z, w.altitude) < 10
      );
      if (flyby) {
        const dx = flyby.x - p.x,
          dz = flyby.z - p.z;
        const side = (dx * Math.cos(p.yaw || 0) + dz * Math.sin(p.yaw || 0)) / Math.max(1, Math.hypot(dx, dz));
        const volume = 0.082 * (1 - Math.hypot(dx, dz, flyby.altitude) / 12);
        const broad = flyby.species === 'kalligramma' || flyby.species === 'mazothairos';
        for (let i = 0; i < 3; i++)
          noise(
            now + i * (broad ? 0.15 : 0.085),
            broad ? 990 : 1720,
            420,
            broad ? 0.24 : 0.14,
            volume,
            side * 0.8,
            0.035
          );
        nextWings = now + 2.8;
      }
    }
    if (now < nextCall) return;
    nextCall = now + vary(3.8, 8.2);
    const pan = vary(-0.8, 0.8);
    if (storm || s.weather === 'ash') return;
    if (s.weather === 'rift') {
      noise(now, 243, 65, 2.29, 0.44, pan, 0.09);
      tone(now, 104, 41, 2.62, 0.11, 'triangle', pan);
    } else if (s.night) {
      for (let k = 0; k < 4; k++) tone(now + k * 0.13, 2260, 2020, 0.1, 0.017, 'sine', pan);
    } else if (stream) {
      for (let k = 0; k < 2; k++) tone(now + k * 0.28, 263, 114, 0.32, 0.058, 'triangle', pan);
    } else {
      const f = vary(1140, 1400);
      tone(now, f, f * 1.44, 0.23, 0.037, 'sine', pan);
      tone(now + 0.17, f * 1.29, f * 0.78, 0.32, 0.033, 'sine', pan);
    }
  }

  // React to confirmed contact, catches and banking. Holding a key against
  // a rock or repeatedly receiving the same state should never make noise.
  function update(s, p, waterDepth) {
    if (!connect()) return;
    const wild = s.wilds.find((w) => w.id === s.hunt);
    const warning = s.wilds.find((w) => w.wind > 0 && w.aim && Math.hypot(p.x - w.aim.x, p.z - w.aim.z) < 11);
    const hunter = !s.safe && pursuer(s.dinosaurs);
    const predator = hunter?.mode !== 'search' && hunter;
    const combat = s.hunt || warning || predator;
    channel = 'music';
    rhythm(wild?.contest || p.duel ? 'rival' : combat ? 'hunt' : s.safe ? 'camp' : s.night ? 'dusk' : 'grass');
    channel = 'ambient';
    outdoors(s, p, waterDepth);
    if (!combat && !p.duel) wildlife(s, p, ac.currentTime);
    dinosaurs.ambient(s, p, ac.currentTime, combat || p.duel);
    channel = 'effects';
    dinosaurs.danger(predator, p, ac.currentTime, s.dinosaurs);
    playEncounter(s, p, ac.currentTime, tone, noise, bell);
    const pass = nearestPass(s.time, p);
    if (last) {
      if (p.diving && !last.diving) {
        noise(ac.currentTime, 770, 128, 0.91, 0.083);
        for (let i = 0; i < 5; i++)
          tone(ac.currentTime + i * 0.096, 161 + i * 35, 369 + i * 47, 0.13, 0.023, 'sine', i % 2 ? 0.26 : -0.26);
      }
      if (s.home?.diveLog?.length > last.dives) cue('found');
      const found = s.home?.traces;
      if (found?.length > last.traceCount) {
        const pitch = traces[found.at(-1)]?.pitch;
        cue(pitch ? 'whistle' + pitch : 'radio');
      }
      if (s.home?.reply && !last.reply) cue('radio');
      if (pass && pass.gap > -115 && pass.gap < 15 && pass.slot !== last.callSlot && !p.dive) {
        channel = 'ambient';
        const at = ac.currentTime;
        const pan = pass.flip * 0.52;
        noise(at, 190, 62, 2.9, 0.14, pan);
        for (const f of [1, 1.024, 1.5, 2.02]) {
          tone(at, 53 * f, 93 * f, 0.82, 0.049 / f, 'triangle', pan, 0.33);
          tone(at + 0.56, 93 * f, 39 * f, 2.1, 0.055 / f, 'triangle', -pan, 0.19);
        }
        if (pass.flock) tone(at + 1.82, 173, 87, 1.26, 0.042, 'triangle', -pan, 0.14);
        last.callSlot = pass.slot;
        channel = 'effects';
      }
      if (s.wilds.some((w) => w.watching) && !last.wilds.some((w) => w.watching)) {
        // A double scrape before the committed pounce, distinct from the strike cue.
        for (const offset of [0, 0.18]) {
          noise(ac.currentTime + offset, 740, 165, 0.23, 0.068);
          tone(ac.currentTime + offset, 211, 77, 0.19, 0.041, 'triangle');
        }
      }
      if (p.shark?.at > s.time && p.shark.at !== last.bite) {
        noise(ac.currentTime, 360, 1250, 0.86, 0.062);
        tone(ac.currentTime, 112, 44, 0.94, 0.065, 'triangle');
        cue('warning');
      }
      if (s.timers?.lava > s.time && last.lava !== s.timers.lava) noise(ac.currentTime, 4200, 540, 0.68, 0.067);
      const travel = Math.hypot(p.x - last.x, p.z - last.z);
      if (travel > 0.01 && travel < 4 && !p.dodge && !p.sneaking) {
        stride += travel;
        const length = p.swimming ? 2.5 : stepLength(p);
        if (stride >= length) {
          if (p.swimming) noise(ac.currentTime, 660, 1880, 0.56, 0.034, foot++ % 2 ? -0.28 : 0.28);
          else step(p.depth > 0 ? 'wade' : p.running ? 'run' : 'step');
          stride %= length;
        }
      } else stride = 0;
      if (!warning && !s.hunt && !p.duel && s.home?.areas?.length > last.areas) discovery();
      if (last.hp > p.hp || last.pet > p.partner.hp) cue('hit');
      if (last.pet > 0 && !p.partner.hp) cue('down');
      if (last.hunt === s.hunt && wild && wild.hp < last.hpWild) cue('strike');
      if (!last.contest && wild?.contest) cue('rival');
      if (wild?.ready && !last.ready && wild.owner === p.id) cue('found');
      if (s.haul.length > last.count) cue('caught');
      if (s.fossilAt > last.fossil || s.home?.tier > last.tier) cue('caught');
      if (last.pieces && s.home?.layout.length !== last.pieces) cue('strike');
      if (!last.safe && s.safe && (last.count || last.supplies)) cue('home');
    }
    if (warning && warning.id !== last?.danger) cue('warning');
    last = {
      time: s.time,
      thunder: s.thunder ?? 0,
      wilds: s.wilds,
      hello: !!s.faun?.line,
      x: p.x,
      z: p.z,
      hp: p.hp,
      pet: p.partner.hp,
      safe: s.safe,
      areas: s.home?.areas?.length,
      count: s.haul.length,
      hunt: s.hunt,
      ready: wild?.ready,
      hpWild: wild?.hp,
      contest: wild?.contest,
      danger: warning?.id,
      callSlot: last?.callSlot,
      traceCount: s.home?.traces?.length || 0,
      diving: p.diving,
      dives: s.home?.diveLog?.length || 0,
      reply: s.home?.reply,
      bite: p.shark?.at,
      lava: s.timers?.lava,
      fossil: s.fossilAt,
      tier: s.home?.tier,
      pieces: s.home?.layout.length,
      supplies: !!s.acid || Object.values(s.items).some(Boolean),
    };
  }

  return {
    enable,
    mix,
    disable() {
      enabled = false;
      pause();
    },
    resume,
    pause,
    fall,
    tunnel,
    cue,
    update,
  };
}
