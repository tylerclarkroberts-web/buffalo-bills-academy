// Original score for The Early Shift. The same D-minor clock motif travels
// from the rails to the campsite, then the partner takes it up during a hunt.
// The server and descent already tick regularly. Schedule a little ahead on
// Web Audio's clock rather than running a separate timer in the background.
import { stepLength } from '../../../server/valley/catalog.js';
const hz = (key) => 440 * 2 ** ((key - 69) / 12);
const vary = (low, high) => low + Math.random() * (high - low);
const chords = [
  [38, 57, 62, 65],
  [34, 53, 57, 62],
  [41, 57, 60, 64],
  [36, 55, 62, 64],
  [38, 53, 57, 64],
  [43, 58, 62, 65],
  [34, 53, 57, 62],
  [33, 52, 57, 61],
];
const melody = [
  [74, 0, 0, 69, 72, 0, 0, 0],
  [70, 0, 65, 0, 0, 0, 0, 69],
  [72, 0, 0, 0, 69, 0, 65, 0],
  [67, 0, 0, 0, 0, 0, 0, 0],
  [62, 0, 65, 69, 76, 0, 74, 0],
  [70, 0, 0, 67, 0, 0, 65, 0],
  [62, 0, 0, 0, 65, 0, 0, 69],
  [64, 0, 61, 0, 57, 0, 0, 0],
];

export function soundscape() {
  let ac, bus, grains, echo;
  let enabled = false;
  let beat = 0,
    nextBeat = 0,
    nextBed = 0,
    nextCall = 0,
    stage = '';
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
      grains = null;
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
    stage = '';
    last = null;
    stride = 0;
    beat = nextBeat = nextBed = nextCall = 0;
  }
  function connect() {
    if (!enabled || !ac || document.hidden || ac.state === 'closed') return false;
    if (bus) return true;
    bus = ac.createGain();
    bus.gain.value = 1.14;
    bus.connect(ac.destination);
    // A single quiet reflection on pitched sounds. Dry transients stay crisp.
    echo = ac.createDelay(1);
    echo.delayTime.value = 0.235;
    const send = ac.createGain();
    send.gain.value = 0.15;
    echo.connect(send).connect(bus);
    if (!grains) {
      grains = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
      const data = grains.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
    }
    return true;
  }

  function voice(source, at, length, volume, attack, pan, pitched) {
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(gain);
    if (pan && ac.createStereoPanner) {
      const side = ac.createStereoPanner();
      side.pan.value = pan;
      gain.connect(side).connect(bus);
    } else gain.connect(bus);
    if (pitched) gain.connect(echo);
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
  function noise(at, from, to, length, volume, pan = 0, attack = 0.006) {
    const src = ac.createBufferSource(),
      filter = ac.createBiquadFilter();
    src.buffer = grains;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + length);
    src.connect(filter);
    voice(filter, at, length, volume, attack, pan, false);
    src.start(at, vary(0, 0.4));
    src.stop(at + length + 0.01);
  }
  function bell(at, key, gain, pan = 0) {
    const f = hz(key);
    tone(at, f, f, 1.38, gain, 'triangle', pan);
    tone(at, f * 2.02, f * 2, 0.58, gain * 0.3, 'sine', -pan);
  }
  function chime(at, keys, gain, spacing = 0.118) {
    keys.forEach((key, n) => bell(at + spacing * n, key, gain));
  }

  function playBeat(zone, at, tick, interval) {
    const bar = Math.floor(tick / 8) % chords.length;
    const n = tick % 8,
      chord = chords[bar],
      lead = melody[bar][n];
    const underground = zone === 'rail',
      battle = zone === 'hunt';
    if (n === 0) {
      const bass = hz(chord[0]);
      tone(at, bass, bass, interval * 9, 0.089, 'triangle', 0, 0.085);
      for (let k = 1; k < 4; k++) {
        const f = hz(chord[k] - (underground ? 12 : 0));
        tone(at, f, f * 0.998, interval * 11, battle ? 0.032 : 0.043, 'sine', 0.42 * (k - 2), 0.45);
      }
    }
    if (underground) {
      // The pendulum grows into the valley melody as the clock draws near.
      if (!(n % 2)) noise(at, n % 4 ? 1260 : 1850, 720, 0.12, 0.095, n % 4 ? -0.28 : 0.28);
      if (lead && (n === 0 || n === 4)) bell(at, lead - 12, 0.057);
      return;
    }
    if (battle) {
      if ([0, 3, 4, 6].includes(n)) tone(at, 202, 51, 0.27, 0.15, 'triangle');
      if (n === 2 || n === 6) noise(at, 1900, 360, 0.26, 0.16);
      bell(at, chord[[0, 1, 2, 1, 0, 1, 3, 1][n]] + 12, 0.048, n % 2 ? -0.27 : 0.27);
    } else if (n === 2 || n === 5 || n === 7) {
      bell(at, chord[n === 2 ? 2 : n === 5 ? 1 : 3], 0.034, -0.37);
    }
    if (lead && (!battle || n % 2 === 0)) {
      const f = hz(lead);
      tone(at, f * 0.987, f, interval * 3, battle ? 0.06 : 0.076, 'triangle', 0.19, 0.046);
      tone(at, f * 2, f * 2, interval * 1.5, 0.019, 'sine', -0.13, 0.05);
    }
  }
  function rhythm(zone) {
    const now = ac.currentTime;
    const interval = 30 / { rail: 72, camp: 82, grass: 94, dusk: 76, hunt: 126 }[zone];
    if (zone !== stage) {
      stage = zone;
      if (zone === 'hunt') nextBeat = now; // no lag at first contact
    }
    if (nextBeat < now) nextBeat = now;
    while (nextBeat <= now + 0.23) {
      playBeat(zone, nextBeat, beat++, interval);
      nextBeat += interval;
    }
  }

  function step(kind) {
    const at = ac.currentTime,
      pan = foot++ % 2 ? -0.22 : 0.22;
    const wet = kind === 'wade',
      rail = kind === 'rail',
      fast = kind === 'run';
    tone(at, vary(145, 184), 62, 0.18, fast ? 0.185 : 0.14, 'triangle', pan);
    noise(at, wet ? 840 : 490, 122, 0.24, 0.41, pan);
    noise(at + 0.035, wet ? 3400 : 1800, 580, wet ? 0.46 : 0.16, wet ? 0.29 : 0.16, pan);
    if (wet) tone(at + 0.086, vary(265, 416), 930, 0.18, 0.049, 'sine', -pan);
    if (rail) tone(at + 0.025, 425, 405, 0.27, 0.053, 'triangle', pan);
  }

  function cue(kind) {
    if (!connect()) return;
    const at = ac.currentTime;
    switch (kind) {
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
      case 'gate':
        noise(at, 2300, 99, 0.64, 0.45);
        tone(at, 170, 62, 0.62, 0.16, 'triangle');
        bell(at + 0.04, 63, 0.11, -0.4);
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

  function tunnel(distance, progress) {
    if (!connect() || progress) return;
    rhythm('rail');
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

  function outdoors(s, p) {
    const now = ac.currentTime;
    const rain = s.weather === 'rain' || s.weather === 'storm';
    const stream = p.depth > 0 || (!s.safe && p.z < 0 && p.x < 0);
    if (now >= nextBed) {
      nextBed = now + 1.24;
      noise(now, stream ? 1340 : 526, 244, 2.59, stream ? 0.081 : 0.053, 0.38, 0.91);
      if (rain) {
        noise(now, 3400, 2600, 2.54, 0.094, -0.36, 0.86);
        noise(now + 0.38, 4900, 3480, 2.42, 0.064, 0.42, 0.89);
      }
    }
    if (now < nextCall) return;
    nextCall = now + vary(3.8, 8.2);
    const pan = vary(-0.8, 0.8);
    if (s.weather === 'storm' || s.weather === 'rift') {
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
  function update(s, p) {
    if (!connect()) return;
    const wild = s.wilds.find((w) => w.id === s.hunt);
    const warning = s.wilds.find((w) => w.wind > 0 && w.aim && Math.hypot(p.x - w.aim.x, p.z - w.aim.z) < 11);
    rhythm(s.hunt || p.duel || warning ? 'hunt' : s.safe ? 'camp' : s.night ? 'dusk' : 'grass');
    outdoors(s, p);
    if (last) {
      const travel = Math.hypot(p.x - last.x, p.z - last.z);
      if (travel > 0.01 && travel < 4 && !p.dodge) {
        stride += travel;
        const length = stepLength(p);
        if (stride >= length) {
          step(p.depth > 0 ? 'wade' : p.running ? 'run' : 'step');
          stride %= length;
        }
      } else stride = 0;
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
      x: p.x,
      z: p.z,
      hp: p.hp,
      pet: p.partner.hp,
      safe: s.safe,
      count: s.haul.length,
      hunt: s.hunt,
      ready: wild?.ready,
      hpWild: wild?.hp,
      contest: wild?.contest,
      danger: warning?.id,
      fossil: s.fossilAt,
      tier: s.home?.tier,
      pieces: s.home?.layout.length,
      supplies: Object.values(s.items).some(Boolean),
    };
  }

  return {
    enable,
    disable() {
      enabled = false;
      pause();
    },
    resume,
    pause,
    tunnel,
    cue,
    update,
  };
}
