import { musicDuck } from '../audio/fmBus.js';
import { createDrums, playCue } from '../bunkmanji/sounds.js';
import { biomeAmbience, fieldSounds, forestSound } from './fieldSounds.js';
import { nearestPass, traces } from '../../../server/valley/traces.js';
import { denLevels, denSound } from './denAudio.js';
import { dinosaurSound } from './dinosaurAudio.js';
import { pursuer } from '../../../server/valley/dinosaurField.js';
import { encounterSound } from './encounterAudio.js';
import { preferences } from './preferences.js';
import { stormCell, thunderPan, hearsFracture } from './weatherCues.js';
import { fieldBank, fieldCuts, sessionBank, sessionCuts, soundBank } from './soundBank.js';
import { lyriaBank } from './lyriaBank.js';
import { sfxBank, fieldClips } from './sfxBank.js';
import { cartCharge, doorOpening } from '../mines/earlyShift.js';
import { gateCatch, movingGate } from '../mines/shaftEffects.js';
import { musicEnvelope, underscore } from './score.js';
import { stepLength } from '../../../server/valley/catalog.js';
import { region } from '../../../server/valley/land.js';
const hz = (key) => 440 * 2 ** ((key - 69) / 12);
const vary = (low, high) => low + Math.random() * (high - low);
const dinoFallbacks = {
  canopyCall: ['bellow', 1],
  frill: ['throat', 1.28],
  crest: ['bellow', 1.46],
  dinoStepLight0: ['step0', 2.2],
  dinoStepLight1: ['step1', 2.2],
  dinoStepLight2: ['step2', 2.2],
  dinoStepMed0: ['step0', 1.05],
  dinoStepMed1: ['step1', 1.05],
  dinoStepMed2: ['step2', 1.05],
  dinoStepHeavy0: ['step0', 0.78],
  dinoStepHeavy1: ['step1', 0.78],
  dinoStepHeavy2: ['step2', 0.78],
};

export function soundscape(lyria = lyriaBank(), sfx = sfxBank()) {
  let ac, bus, grains, echo, valleyConvolver, sceneBus, doors;
  const output = () => (channel === 'scene' ? sceneBus : channels[channel]);
  const bank = soundBank();
  const session = sessionBank();
  const recordings = fieldBank();
  const forest = forestSound(recordings);
  const biomes = biomeAmbience(sfx);
  const play = (name, at, gain, pan = 0, rate = 1, cutoff = 0, envelope, send = 0) => {
    if (Object.hasOwn(fieldClips, name)) {
      if (sfx.play(ac, output(), route, name, at, gain, pan, rate, cutoff, send)) return true;
      const alt = dinoFallbacks[name];
      return alt ? bank.play(ac, output(), route, alt[0], at, gain, pan, rate * alt[1], cutoff, envelope, send) : false;
    }
    const source = Object.hasOwn(sessionCuts, name) ? session : bank;
    return source.play(ac, output(), route, name, at, gain, pan, rate, cutoff, envelope, send);
  };
  let song,
    requestedCue,
    settledAt = 0,
    shipments = 0,
    nextCamp = 0,
    nextTravel = 0,
    nextAction = {};
  const field = fieldSounds(tone, noise, play);
  const den = denSound(tone, noise, play, (at) => Boolean(lyria.play(ac, channels.motif, 'den', at, 0.24)));
  let depthFilter, scoreLevel;
  let enabled = false;
  const playEncounter = encounterSound(play);
  const dinosaurs = dinosaurSound(tone, noise, play);
  let volumes = preferences(),
    channels,
    channel = 'effects';
  function balance(depth, quiet, fade, hush = false) {
    const levels = denLevels(volumes, depth, quiet);
    if (hush) levels.ambient *= .14;
    for (const [name, node] of Object.entries(channels)) {
      if (fade) node.gain.setTargetAtTime(levels[name] / 100, ac.currentTime, fade);
      else node.gain.value = levels[name] / 100;
    }
  }
  function mix(values) {
    volumes = values;
    if (bus) balance(last?.denDepth, last?.quiet, 0.028, last?.hush);
  }
  let beat = 0,
    nextBeat = 0,
    nextBed = 0,
    nextThunder = 0,
    nextRumble = 0,
    rumbleCount = 0,
    nextWings = 0,
    nextCall = 0,
    nextSpot = 0,
    spotCount = 0,
    nextSurge = 0,
    nextFoliage = 0;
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
    lyria.load(ctx).catch(() => false);
    sfx.load(ctx).catch(() => false);
    return Promise.all([bank.load(ctx), session.load(ctx), recordings.load(ctx)]).then(([ready]) => ready);
  }
  function pause() {
    if (bus) {
      const retiring = bus;
      retiring.gain.setTargetAtTime(0, ac.currentTime, 0.018);
      setTimeout(() => retiring.disconnect(), 160);
      bus = null;
    }
    sceneBus = null;
    doors = null;
    echo = null;
    valleyConvolver = null;
    song = null;
    last = null;
    den.reset();
    dinosaurs.reset();
    field.reset();
    forest.reset();
    biomes.reset();
    requestedCue = null;
    nextAction = {};
    settledAt = nextCamp = nextTravel = 0;
    stride = 0;
    beat = nextBeat = nextBed = nextThunder = nextRumble = nextWings = nextCall = nextSpot = nextSurge = nextFoliage = 0;
  }
  function connect() {
    if (!enabled || !ac || document.hidden || ac.state === 'closed') return false;
    if (bus) return true;
    bus = ac.createGain();
    bus.gain.value = 1.14;
    bus.connect(ac.destination);
    channels = {
      music: ac.createGain(),
      ambient: ac.createGain(),
      effects: ac.createGain(),
      room: ac.createGain(),
      motif: ac.createGain(),
    };
    balance();
    depthFilter = ac.createBiquadFilter();
    depthFilter.frequency.value = 19000;
    scoreLevel = ac.createGain();
    // Bunkmeister FM: music, ambience, the den room tone and its motif go quiet while the station plays; effects don't.
    const fmScore = musicDuck(ac), fmAmb = musicDuck(ac), fmRoom = musicDuck(ac), fmMotif = musicDuck(ac);
    scoreLevel.connect(fmScore).connect(depthFilter).connect(bus);
    fmAmb.connect(depthFilter);
    fmRoom.connect(bus);
    fmMotif.connect(bus);
    for (const [name, node] of Object.entries(channels)) {
      node.connect(name === 'music' ? scoreLevel : name === 'ambient' ? fmAmb : name === 'room' ? fmRoom : name === 'motif' ? fmMotif : bus);
    }
    // A single quiet reflection on pitched tones. Dry transients stay crisp.
    echo = ac.createDelay(1);
    echo.delayTime.value = 0.235;
    const send = ac.createGain();
    send.gain.value = 0.15;
    echo.connect(send).connect(channels.effects);
    // Wide outdoor valley impulse response for distant thunder, calls and footsteps.
    if (ac.createConvolver) {
      const sr = ac.sampleRate || 44100;
      const len = Math.floor(sr * 1.35);
      const ir = ac.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) {
        const data = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < len; i++) {
          const s = i / sr;
          lp += (Math.random() * 2 - 1 - lp) * (0.48 - 0.34 * Math.min(1, s / 1.2));
          data[i] = lp * Math.exp(-s * 3.2) * Math.min(1, s / 0.025) * 0.22;
        }
        for (const [at, amp] of [
          [0.072, 0.55],
          [0.158, 0.32],
          [0.285, 0.16],
        ]) {
          const i0 = Math.floor((at + ch * 0.013) * sr);
          for (let j = 0; j < 420 && i0 + j < len; j++) {
            data[i0 + j] += (Math.random() * 2 - 1) * amp * Math.exp(-j / 120);
          }
        }
      }
      const cv = ac.createConvolver();
      cv.buffer = ir;
      const wetLp = ac.createBiquadFilter();
      wetLp.frequency.value = 2300;
      const wet = ac.createGain();
      wet.gain.value = 0.85;
      cv.connect(wetLp).connect(wet).connect(channels.ambient);
      valleyConvolver = cv;
    }
    if (!grains) {
      grains = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
      const data = grains.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
    }
    return true;
  }

  function route(gain, pan, output, send = 0) {
    let tail = gain;
    if (pan && ac.createStereoPanner) {
      const side = ac.createStereoPanner();
      side.pan.value = pan;
      gain.connect(side).connect(output);
      tail = side;
    } else gain.connect(output);
    if (send > 0 && valleyConvolver && !last?.underwater) {
      const wet = ac.createGain();
      wet.gain.value = send;
      tail.connect(wet).connect(valleyConvolver);
    }
  }

  function voice(source, at, length, volume, attack, pan, pitched) {
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(gain);
    route(gain, pan, output());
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
  // The punch clock still stamps receipts, even during an evacuation.
  function stamp(at, power = 1) {
    if (play('cardStamp', at, 0.18 * power, -0.14, vary(0.95, 1.07))) return;
    play('scrape', at, 0.13 * power, -0.19, vary(1.17, 1.31));
    noise(at, 1900, 420, 0.089, 0.14 * power);
    tone(at + 0.05, 164, 79, 0.15, 0.071 * power, 'triangle');
  }

  // Retire just this cue. Cancel its scheduled hold and ending or they can
  // turn it back up long after a new song has taken over.
  function stopSong(fade = 0.3) {
    if (!song) return;
    const now = ac.currentTime;
    const { gain, end } = song;
    const level = gain.value;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(level, now);
    gain.linearRampToValueAtTime(0, Math.max(now, Math.min(now + fade, end)));
    song = null;
  }
  function feature(name, at, volume, fadeIn = 0.5, fadeOut = 1.8) {
    stopSong(3);
    const fromField = Object.hasOwn(fieldCuts, name);
    const [, length] = (fromField ? fieldCuts : sessionCuts)[name];
    function start(level) {
      musicEnvelope(level.gain, at, length, volume, fadeIn, fadeOut);
      level.connect(channels.music);
      song = { name, gain: level.gain, end: at + length };
    }
    (fromField ? recordings : session).play(ac, channels.music, start, name, at, volume);
  }
  function featureLyria(name, at, volume, options) {
    stopSong(3);
    song = lyria.play(ac, channels.music, name, at, volume, options);
  }

  function score(zone, predator, quiet, underwater, weather) {
    const now = ac.currentTime;
    const action = zone === 'hunt' || zone === 'rival';
    let cue = zone;
    if (predator) cue = 'flight';
    else if (zone === 'grass' || zone === 'dusk') {
      if (underwater) cue = 'den';
      else if ((weather === 'ash' || weather === 'rift') && lyria.has('cataclysm')) cue = 'cataclysm';
      else if (zone === 'grass') cue = 'overworld';
    }

    // Give a chase time to stick and a predator time to pick up the
    // trail again. Alarms still play on the first dangerous snapshot.
    if (cue !== requestedCue) {
      settledAt = now + (action ? 2 : requestedCue ? 4 : 0);
      requestedCue = cue;
    }
    if (song && now >= song.end) {
      song = null;
      nextBeat = now + 5;
    }
    if (now < settledAt || song?.name === cue) return;
    if (zone === 'camp' && ['valley', 'advert', 'union'].includes(song?.name)) return;

    if (action) {
      // A long or interrupted fight can keep its pulse without replaying
      // the opening bars every time the recording ends or the target changes.
      const ready = cue === 'flight' ? session.ready : lyria.has(cue);
      if (!ready || now < (nextAction[cue] ?? 0)) {
        stopSong(3);
        rhythm(zone);
        return;
      }
      if (cue === 'flight') feature(cue, now, 0.37, 2.5, 4);
      else featureLyria(cue, now, cue === 'rival' ? 0.27 : 0.26);
      nextAction[cue] = now + 60;
      return;
    }

    // Let each exploration phrase finish. Camp, water, daylight and weather
    // share a rest so a run across all four can't queue four different songs.
    if (song) {
      if (['camp', 'dusk', 'overworld', 'cataclysm', 'den'].includes(song.name)) return;
      stopSong(5);
      nextBeat = now + 5;
    }
    // The score bus ducks for stalking. Keep the playhead moving but
    // don't start a fresh phrase until the coast is clear.
    if (quiet || (cue === 'camp' && now < nextCamp)) return;
    const fieldCue = cue === 'camp' || cue === 'dusk';
    if (fieldCue && recordings.ready) {
      if (now < nextTravel) return;
      feature(cue, now, cue === 'camp' ? 0.22 : 0.18, 5, 6);
    } else if (now >= nextTravel && lyria.has(cue)) {
      if (cue === 'den') featureLyria(cue, now, 0.22, { cutoff: 620 });
      else featureLyria(cue, now, cue === 'cataclysm' ? 0.2 : 0.19);
    } else rhythm(zone);
    if (song) nextTravel = now + vary(75, 115);
  }
  function rhythm(zone) {
    const now = ac.currentTime;
    const interval = 30 / { rail: 64, camp: 48, grass: 47, dusk: 41, hunt: 84, rival: 92 }[zone];
    if (nextBeat < now) nextBeat = now;
    while (nextBeat <= now + 0.23) {
      // Long unscored stretches leave the brush and animal calls exposed.
      if ((zone !== 'grass' && zone !== 'dusk') || beat % 96 < 24) {
        underscore(zone, nextBeat, beat, play, tone, noise);
      }
      beat++;
      nextBeat += interval;
    }
  }

  function discovery() {
    channel = 'music';
    play('bow', ac.currentTime, 0.13, -0.35, 0.83);
    play('pulse', ac.currentTime + 0.12, 0.18, 0.46, 0.56);
    channel = 'effects';
  }

  function step(kind) {
    const at = ac.currentTime,
      pan = foot++ % 2 ? -0.22 : 0.22;
    const wet = kind === 'wade',
      rail = kind === 'rail',
      fast = kind === 'run';
    if (wet) {
      if (play(foot % 2 ? 'wadeStep0' : 'wadeStep1', at, 0.12, pan, vary(0.92, 1.08), 3600)) return;
    } else if (
      play(
        'bootStep' + (foot % 4),
        at,
        fast ? 0.082 : 0.055,
        pan,
        fast ? vary(1.03, 1.13) : vary(0.93, 1.05),
        fast ? 4400 : 3100
      )
    ) {
      if (rail) play('railJoint0', at + 0.015, 0.025, pan, vary(1.1, 1.25), 2600);
      return;
    }
    // Keep all boot contacts well below the orchestra, including splashes.
    tone(at, vary(145, 184), 62, 0.18, fast ? 0.015 : 0.011, 'triangle', pan);
    noise(at, wet ? 840 : 490, 122, 0.24, 0.033, pan);
    noise(at + 0.035, wet ? 3400 : 1800, 580, wet ? 0.46 : 0.16, wet ? 0.023 : 0.013, pan);
    if (wet) tone(at + 0.086, vary(265, 416), 930, 0.18, 0.004, 'sine', -pan);
    if (rail) tone(at + 0.025, 425, 405, 0.27, 0.004, 'triangle', pan);
  }

  // Fade the ride or the transmission on interruption. Creature warnings,
  // footsteps and the music keep their own channels.
  function stopScene() {
    doors = null;
    if (!sceneBus) return;
    const fading = sceneBus;
    sceneBus = null;
    fading.gain.setTargetAtTime(0, ac.currentTime, .016);
    setTimeout(() => fading.disconnect(), 140);
  }
  function sceneOutput() {
    if (!sceneBus) {
      sceneBus = ac.createGain();
      sceneBus.connect(channels.effects);
    }
    return sceneBus;
  }
  function sceneCue(kind, power = 1) {
    if (!connect()) return;
    sceneOutput();
    const at = ac.currentTime;
    const prior = channel;
    const scaled = arguments.length > 1;
    channel = 'scene';
    if (kind === 'gate' || kind === 'rift' || kind === 'charge') {
      cue(kind);
    } else if (kind === 'shut') {
      play('railJoint0', at, .32, 0, .71);
      gateCatch(ac, sceneBus, true, .11);
    } else if (kind === 'inspector') {
      if (!play('inspector', at, .54)) cue('radio');
    } else if (kind === 'joint') {
      // A pair of wheel flanges, then the loose chain takes up the slack.
      const gain = scaled ? 0.45 + 0.55 * power : 1;
      if (!play(foot++ % 2 ? 'railJoint0' : 'railJoint1', at, 0.22 * gain, 0, vary(0.94, 1.07))) {
        const gap = scaled ? Math.max(0.028, 0.064 - 0.026 * power) : 0.047;
        for (const delay of [0, gap]) {
          noise(at + delay, 860, 140, .096, .09 * gain);
          tone(at + delay, vary(180, 240), 71, .12, .047 * gain, 'triangle');
        }
        if (Math.random() < .33) {
          tone(at + .063, 1130, 982, .11, .013 * gain, 'triangle', .58);
          tone(at + .102, 840, 772, .085, .013 * gain, 'triangle', .55);
        }
      }
    } else if (kind === 'wheels' || kind === 'wheelsFast') {
      const fast = kind === 'wheelsFast';
      const rate = scaled ? (fast ? 1.02 + 0.16 * power : 0.86 + 0.16 * power) : fast ? 1.11 : .96;
      const gain = scaled ? 0.22 + 0.16 * power : .35;
      if (!play('mineCart', at, gain, 0, rate))
        noise(at, 135, 420, 1.74, scaled ? 0.11 + 0.1 * power : .18, 0, .47);
      if (fast && Math.random() < .28) {
        // Nobody on the manifest is sitting under the floorboards.
        if (!play('throat', at + .14, .15, -.25, .69, 550)) tone(at + .16, 91, 48, .56, .057, 'triangle');
      }
    } else if (kind === 'brake') {
      if (!play('cartBrake', at, .3 * power, -.12, vary(0.95, 1.05))) {
        play('scrape', at, .25 * power, -.24, .77);
        noise(at, 2700, 440, .85, .125 * power, .1, .18);
        tone(at, 970, 477, .74, .032 * power, 'triangle', -.3, .19);
        tone(at + .062, 1480, 720, .69, .015 * power, 'triangle', .38, .15);
      }
    }
    channel = prior;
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
        stamp(at, 0.38);
        break;
      case 'treeClimb':
        // Bark grip + rustling branches
        tone(at, 148, 220, 0.14, 0.08, 'triangle');
        noise(at + 0.03, 1850, 720, 0.28, 0.09);
        tone(at + 0.14, 180, 260, 0.12, 0.06, 'triangle');
        break;
      case 'grappleFire':
        // Spring clack, rope whir rising as the line pays out, soft wooden tock as the hook bites bark
        tone(at, 520, 180, 0.05, 0.09, 'square');
        noise(at + 0.01, 900, 2600, 0.42, 0.055);
        tone(at + 0.05, 240, 620, 0.38, 0.035, 'triangle');
        tone(at + 0.46, 210, 120, 0.12, 0.11, 'triangle');
        noise(at + 0.46, 1500, 500, 0.1, 0.07);
        break;
      case 'grappleLand':
        // Settling into the branches: leafy rustle and a gentle creak
        noise(at, 2400, 900, 0.26, 0.06);
        tone(at + 0.02, 170, 140, 0.22, 0.05, 'sine');
        break;
      case 'rockThrow':
        // Quick airy whoosh
        noise(at, 1400, 620, 0.14, 0.07);
        tone(at, 320, 210, 0.11, 0.04, 'sine');
        break;
      case 'goatBleat':
        // Soft two-note bleat, far and friendly
        tone(at, 520, 470, 0.16, 0.035, 'sawtooth');
        tone(at + 0.15, 470, 390, 0.22, 0.03, 'sawtooth');
        break;
      case 'goatPoof':
        // Gentle puff of wool
        noise(at, 900, 260, 0.32, 0.09);
        tone(at, 420, 640, 0.18, 0.035, 'sine');
        break;
      case 'meatThrow':
        noise(at, 1100, 480, 0.16, 0.06);
        tone(at, 260, 180, 0.12, 0.035, 'sine');
        break;
      case 'rockThunk':
        // Crisp pebble/stone thunk on dirt + brief rattle
        tone(at, 250, 88, 0.14, 0.15, 'triangle');
        noise(at, 980, 320, 0.12, 0.13);
        tone(at + 0.065, 340, 190, 0.06, 0.05, 'sine');
        break;
      case 'rail':
      case 'step':
      case 'run':
      case 'wade':
        step(kind);
        break;
      case 'charge':
        tone(at, 71, 354, .88, .07, 'triangle');
        noise(at, 160, 1700, .95, .17, 0, .72);
        for (let i = 0; i < 12; i++) noise(at + i*.071, 5200, 1060, .034, .09, i%2 ? -.45 : .45);
        break;
      case 'punch':
        if (play('punchClock', at, 0.46)) {
          play('steel', at, 0.16, -0.13, 1.35);
          stamp(at + 1.45);
          break;
        }
        play('steel', at, 0.33, -0.13, 1.41);
        play('dust', at, 0.23, 0.18, 1.67);
        noise(at, 100, 2100, 1.72, 0.18, 0, 0.74);
        stamp(at + 1.56);
        break;
      case 'rift': {
        // Only the arrival film needs space for its own score. The brief
        // reduced-motion crossing goes straight to the normal camp mix.
        if (channel === 'scene') {
          stopSong();
          nextCamp = at + 23;
        }
        // The recording is all clock teeth. Let the air rush past them.
        const gears = play('timeRift', at, .32);
        play('steel', at, gears ? .18 : .3, .42, .82);
        noise(at, 2940, 110, 1.4, gears ? .25 : .34, 0, .43);
        tone(at, hz(62), hz(38), 1.5, 0.118, 'triangle', 0, 0.31);
        break;
      }
      case 'landing':
        if (play('bootStep0', at, 0.24, -0.12, 0.86)) {
          play('bootStep1', at + 0.065, 0.18, 0.06, 0.92);
          play('dinoStepLight0', at + 0.18, 0.15, 0.34, 1.22);
          break;
        }
        // A pair of work boots, then a much smaller set of feet.
        tone(at, 142, 42, 0.46, 0.25, 'triangle', -0.12);
        noise(at, 930, 165, 0.41, 0.46, -0.12);
        noise(at + 0.17, 2160, 430, 0.26, 0.24, 0.34);
        tone(at + 0.18, 360, 167, 0.17, 0.097, 'triangle', 0.34);
        break;
      case 'vista': {
        feature('valley', at, 0.34);
        // Leather-thin wing beats pass close to the camera and recede.
        let flapped = false;
        for (let i = 0; i < 4; i++) {
          const x = (i - 1.5) / 1.5;
          flapped =
            play(i % 2 ? 'wingFlap1' : 'wingFlap0', at + i * 0.22, 0.22 - 0.09 * Math.abs(x), x * 0.7, 0.95 + x * 0.08, 0, undefined, 0.22) ||
            flapped;
        }
        if (!flapped) {
          for (let i = 0; i <= 12; i++) {
            const x = (i - 6) / 6;
            noise(at + i * 0.079, 1120 - 390 * x, 248, 0.16, 0.32 - 0.27 * x * x, x * 0.9, 0.026);
          }
        }
        if (!play('bellow', at + 0.56, 0.22, 0.47, 0.78, 1150, undefined, 0.35)) {
          tone(at, 179, 94, 1.32, 0.091, 'triangle', -0.24, 0.47);
        }
        break;
      }
      case 'drip':
        if (!play(foot++ % 2 ? 'waterDrip0' : 'waterDrip1', at, 0.18, 0.4, vary(0.93, 1.08))) {
          tone(at, 360, 940, 0.25, 0.105, 'sine', 0.4);
        }
        break;
      case 'gate':
        if (!play('mineGate', at, 0.42, -0.1)) {
          play('steel', at, 0.24, -0.22, 0.72);
          play('scrape', at + 0.08, 0.16, 0.26, 0.64);
          tone(at, 96, 47, 1.25, 0.085, 'triangle', -0.15, 0.22);
          noise(at, 820, 190, 0.95, 0.09, 0.18, 0.16);
        }
        break;
      case 'capture':
        noise(at, 740, 2900, 0.37, 0.24);
        stamp(at + 0.13);
        break;
      case 'skill':
        tone(at, 97, 320, 0.56, 0.14, 'triangle');
        tone(at + 0.08, 150, 790, 0.35, 0.081);
        noise(at, 280, 2500, 0.37, 0.32);
        break;
      case 'guard':
        stamp(at, 1.4);
        break;
      case 'recall':
        tone(at, 678, 414, 0.22, 0.054, 'triangle');
        break;
      case 'scan':
        tone(at, 390, 1170, 0.74, 0.085);
        bell(at + 0.33, 81, 0.067);
        break;
      case 'dodge':
        if (!play(foot++ % 2 ? 'clothDash0' : 'clothDash1', at, 0.26, -0.28, vary(0.94, 1.08))) {
          noise(at, 480, 2100, 0.34, 0.32, -0.32, 0.086);
        }
        break;
      case 'attack':
      case 'duel':
        if (!play('fieldHit', at, 0.26, 0, vary(0.95, 1.05))) {
          noise(at, 610, 175, 0.27, 0.23);
          tone(at, 139, 61, 0.23, 0.075, 'triangle');
        }
        break;
      case 'use':
        stamp(at, 0.61);
        break;
      case 'hit':
        if (!play('fieldHit', at, 0.36, 0, vary(0.8, 0.9), 2200)) {
          tone(at, 189, 44, 0.42, 0.21, 'triangle');
          noise(at, 2100, 165, 0.35, 0.37);
        }
        break;
      case 'warning':
        noise(at, 390, 1800, 0.52, 0.25, 0, 0.15);
        tone(at, 215, 493, 0.51, 0.11, 'triangle', 0, 0.11);
        break;
      case 'rival':
        play('steel', at, 0.21, 0, 1.42);
        bell(at, 52, 0.1);
        break;
      case 'strike':
        if (!play('fieldHit', at, 0.24, 0, vary(1.12, 1.24))) {
          tone(at, 235, 102, 0.22, 0.14);
          noise(at, 3150, 520, 0.19, 0.22);
        }
        break;
      case 'clearance':
        stamp(at, 1.25);
        play('glass', at + .21, .35);
        bell(at + .26, 62, .06);
        bell(at + .43, 69, .045);
        break;
      case 'found':
        stamp(at);
        bell(at + 0.12, 54, 0.055);
        break;
      case 'pickCut':
      case 'chimeraCut': {
        // Steel pick striking rock: crisp stone crack, brief metallic clink,
        // low rock thud, and a short grit scatter — no downward squeak sweep.
        noise(at, vary(2500, 3300), vary(1850, 2350), 0.032, 0.16, 0, 0.002);
        tone(at, vary(1850, 2150), vary(1760, 2040), 0.052, 0.034, 'triangle', 0, 0.002);
        tone(at, vary(3050, 3500), vary(2920, 3340), 0.038, 0.02, 'sine', 0, 0.002);
        tone(at, vary(160, 200), vary(88, 110), 0.052, 0.092, 'triangle', 0, 0.003);
        noise(at + 0.036, vary(1120, 1420), vary(660, 860), 0.072, 0.052, vary(-0.18, 0.18), 0.007);
        if (kind === 'chimeraCut') play('chitinClick', at + .045, .11, 0, vary(.7, .94));
        break;
      }
      case 'shipment':
        if (!play('mineCart', at, 0.38)) {
          // Two axles, picking up speed until the time clock swallows them.
          for (const offset of [0, 0.16, 0.43, 0.55, 0.76, 0.85, 0.99, 1.06]) {
            noise(at + offset, 1200, 230, 0.095, 0.097);
            tone(at + offset, 286, 109, 0.12, 0.06, 'triangle');
          }
          noise(at + 0.88, 270, 2450, 0.39, 0.12, 0, 0.16);
        }
        stamp(at + 1.18, 1.3);
        // The lift gets one guaranteed commercial, then occasional reruns.
        if (shipments === 0) feature('advert', at + 1.36, 0.28);
        else if (lyria.has('union') && (shipments === 1 || Math.random() < 0.25)) {
          featureLyria('union', at + 1.36, 0.25, { cutoff: 2600 });
        } else if (Math.random() < 0.25) {
          feature('advert', at + 1.36, 0.28);
        }
        shipments++;
        break;
      case 'caught':
        stamp(at);
        bell(at + 0.18, 58, 0.085);
        break;
      case 'home':
        stamp(at);
        play('pulse', at + 0.13, 0.19, 0.08, 0.88);
        break;
      case 'down':
        tone(at, 134, 44, 1.13, 0.13, 'triangle');
        play('steel', at, 0.14, 0, 1.1);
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
    if (cause === 'dilophosaurus') {
      play('lavaSizzle',t,.56,0,.83);
      play('waterPlunge',t+.2,.33,0,1.36);
    } else if (cause === 'rex' || cause==='allosaurus') {
      const crunched = play('dinoCrunch', t + 0.32, 0.46, 0, 0.96);
      const growled = play('throat', t + 0.29, 0.54, 0.19, 1.23);
      if (crunched && growled) {
        play('dinoStepHeavy0', t + 2.44, 0.36, 0, 0.88);
      } else {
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
      }
    } else if (cause === 'raptor') {
      if (play('raptorHiss', t + 0.05, 0.4, -0.25, 1.08)) {
        play('clothDash0', t, 0.26, -0.35, 1.1);
        for (const [delay, pan] of [
          [0.32, 0],
          [0.81, 0.62],
          [1.23, -0.55],
        ]) {
          play(pan < 0 ? 'answer' : 'shriek', t + delay, 0.33, pan, 1.18 + pan * 0.32);
          play('dinoStepMed0', t + delay, 0.22, pan, 1.15);
        }
      } else {
        // A rush of feathers, the knockdown, then two more landings.
        noise(t, 890, 3110, 0.37, 0.22, -0.39, 0.12);
        for (const [delay, pan] of [
          [0.32, 0],
          [0.81, 0.62],
          [1.23, -0.55],
        ]) {
          noise(t + delay, 2210, 240, 0.27, 0.23, pan);
          tone(t + delay, 177, 47, 0.39, 0.13, 'triangle', pan);
          play(pan < 0 ? 'answer' : 'shriek', t + delay, 0.33, pan, 1.18 + pan * 0.32);
        }
        noise(t + 0.51, 870, 213, 1.38, 0.23, 0.1, 0.13);
      }
    } else if (cause === 'spino') {
      const growled = play('spinoGrowl', t + 0.34, 0.44, 0.08, 0.94);
      const sailed = play('sail', t + 0.21, 0.42, -0.11, 1.14);
      if (growled && sailed) {
        play('waterPlunge', t + 1.78, 0.34, 0.1, 0.9);
      } else {
        // The long jaws clap shut, shake the pack, then pull it down.
        noise(t, 480, 2590, 0.46, 0.24, 0, 0.17);
        noise(t + 0.35, 2950, 258, 0.27, 0.35);
        tone(t + 0.36, 155, 39, 0.69, 0.16, 'triangle');
        tone(t + 0.51, 68, 84, 1.38, 0.075, 'triangle', 0, 0.24);
        for (const [delay, pan] of [
          [1.04, -0.53],
          [1.26, 0.47],
          [1.48, -0.37],
        ])
          noise(t + delay, 221, 1140, 0.36, 0.32, pan, 0.072);
        noise(t + 1.79, 2040, 73, 0.85, 0.32, 0.1, 0.13);
        tone(t + 1.9, 134, 35, 0.57, 0.17, 'triangle');
      }
    } else if (cause === 'shark') {
      if (!play('sharkBreach', t, 0.44)) {
        noise(t, 2090, 94, 1.64, 0.33, 0, 0.08);
        tone(t + 0.09, 152, 38, 1.36, 0.14, 'triangle');
        for (let i = 0; i < 8; i++) {
          const f = vary(148, 320);
          tone(t + 0.22 + i * 0.13, f, f * 2.6, 0.14, 0.042 - i * 0.004, 'sine', vary(-0.55, 0.55));
        }
      }
    } else {
      if (cause === 'lava') {
        if (!play('lavaSizzle', t, 0.4)) {
          noise(t, 4110, 480, 1.9, 0.27, 0, 0.2);
          for (const delay of [0.03, 0.17, 0.35, 0.42, 0.87, 1.1]) {
            noise(t + delay, 2120, 120, 0.24, 0.18, vary(-0.53, 0.53));
          }
        }
      } else if (cause === 'venom') {
        for (const delay of [0, 0.51, 1.22]) {
          tone(t + delay, 119, 53, 0.22, 0.16 - delay * 0.08);
          tone(t + delay + 0.13, 90, 45, 0.17, 0.11 - delay * 0.06);
        }
      } else if (cause === 'bug') {
        if (!play('mandibleSnap', t, 0.36)) {
          noise(t, 3610, 745, 0.23, 0.32);
          tone(t + 0.03, 312, 66, 0.32, 0.13, 'triangle');
        }
      }
      // Air past the helmet, then boots and pack hitting the ground.
      const impact = t + (cause === 'venom' ? 1.05 : 0.63);
      if (!play('bootStep0', impact, 0.26, 0, 0.85)) {
        noise(t, 1350, 280, impact - t, 0.18, 0.25, 0.24);
        tone(impact, 132, 41, 0.52, 0.15, 'triangle');
        noise(impact, 1040, 135, 0.41, 0.24);
      }
    }
    // The lift's clock-out bell even rings inside a dinosaur.
    const out = t + ({ rex: 2.98, raptor: 2.08, spino: 2.47 }[cause] ?? 1.5);
    tone(out, hz(69), hz(69), 0.31, 0.049, 'triangle');
    tone(out + 0.13, hz(62), hz(62), 0.38, 0.053, 'triangle');
  }

  function tunnel(distance, progress, ride = false) {
    if (!connect()) return;
    doors ??= movingGate(ac, sceneOutput(), sfx);
    doors(doorOpening(ride ? cartCharge(distance) : progress));
    if (progress) return;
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

  function thunder(s, p, now, busy) {
    // A flash belongs to the shared clock. Never replay a past strike when
    // joining, returning to the tab or receiving a backlog of snapshots.
    if (!s.thunder || !last || s.thunder <= last.thunder || now < nextThunder) return;
    const gap = s.time - last.time;
    if (!(gap > 0 && gap < 0.8)) return;
    nextThunder = now + 3.6;
    const { rand } = stormCell(s.thunder);
    const near = rand() * (s.weather === 'ash' ? 0.28 : s.weather === 'rain' ? 0.64 : s.weather === 'drizzle' ? 0.82 : 1);
    const at = now + 2.45 - near * 1.95;
    const pan = thunderPan(s, p);
    const power = (0.42 + 0.58 * near) * (busy ? 0.37 : s.safe ? 0.68 : 1);
    const clip =
      near > 0.62
        ? rand() < 0.5
          ? 'thunderCrack'
          : 'thunderCrack2'
        : near > 0.32
          ? ['thunderCrack2', 'thunderRoll0', 'thunderRoll1'][Math.floor(rand() * 3)]
          : ['thunderRoll0', 'thunderRoll1', 'thunderRoll2'][Math.floor(rand() * 3)];
    const gain = (near > 0.62 ? 0.44 : near > 0.32 ? 0.38 : 0.34) * power;
    const rate = near > 0.62 ? 0.9 + rand() * 0.18 : near > 0.32 ? 0.84 + rand() * 0.22 : 0.8 + rand() * 0.24;
    const cutoff = Math.round(
      near > 0.62
        ? (s.safe ? 1900 : 3800) + (s.safe ? 1400 : 4200) * near
        : near > 0.32
          ? (s.safe ? 900 : 1400) + (s.safe ? 900 : 2200) * near
          : (s.safe ? 520 : 720) + 900 * near
    );
    const send = near > 0.62 ? 0.26 : near > 0.32 ? 0.36 : 0.44;
    if (play(clip, at, gain, pan, rate, cutoff, undefined, send)) return;
    if (near > 0.4) noise(at, 740 + near * 850, 185, 0.49, 0.12 * near * power, pan, 0.038);
    noise(at, 210 + rand() * 180, 73, 2.35, 0.49 * power, pan, 0.41 - 0.32 * near);
    swell(at + 0.12, 130 + rand() * 85, 58, 0.44 * power, pan * 0.68);
    swell(at + 0.67 + rand() * 1.12, 105 + rand() * 97, 54, (0.13 + rand() * 0.22) * power, -pan * 0.52);
  }

  function eruption(s, p, now) {
    const dx = 581 - p.x,
      dz = -568 - p.z,
      distance = Math.hypot(dx, dz);
    if (distance >= 240) return;
    const near = 1 / (1 + (distance / 175) ** 2),
      pan = (dx * Math.cos(p.yaw || 0) + dz * Math.sin(p.yaw || 0)) / Math.max(1, distance);
    const volume = s.volcanic * (0.12 + near * 0.88);
    // Keep volcanic rumbles and rocky blasts inside the vent basin, spaced cleanly.
    if (s.volcanic > 0.16 && distance < 210 && now >= nextRumble) {
      nextRumble = now + vary(6.5, 14.5);
      const at = now + vary(0, 0.7);
      const clip = ['volcanoRumble', 'volcanoRumble2', 'volcanoRumble3'][rumbleCount++ % 3];
      const level = (1 - distance / 210) * volume;
      if (!play(clip, at, vary(0.24, 0.4) * level, pan, vary(0.78, 1.06), Math.round(460 + 2500 * near), undefined, 0.34)) {
        swell(at, vary(180, 325), 72, vary(0.34, 0.62) * volume, pan);
        swell(at + vary(0.7, 1.62), vary(95, 165), 48, 0.29 * volume, pan * 0.4);
      }
    }
    // A faint hot-rock crackle only carries as far as the rim.
    if (distance < 125 && Math.random() < 0.38) {
      if (!play('lavaSizzle', now + vary(0, 0.6), 0.18 * volume, vary(-0.7, 0.7), vary(0.88, 1.14))) {
        for (let i = 0; i < 4; i++)
          noise(now + vary(0, 1.16), vary(1340, 3600), 380, vary(0.09, 0.27), 0.12 * volume, vary(-0.9, 0.9));
      }
    }
  }

  // Let a nearby miner hear the catch even when it's just out of view.
  // Only sound a beat on crossing it in consecutive live snapshots.
  const beats = { fish: [0.55], prey: [0.46], duel: [0.125, 0.375, 0.625, 0.875], court: [0.2, 0.57] };
  function wildlife(s, p, now) {
    if (!last || s.time <= last.time || s.time - last.time > 0.45) return;
    if (s.faun?.line && s.faun.wave != null && !last.hello) {
      // The familiar little two-part bleat under the umbrella.
      if (!play('faunBleat', now, 0.26)) {
        tone(now, 345, 244, 0.16, 0.041, 'sawtooth');
        tone(now + 0.14, 305, 196, 0.44, 0.033, 'sawtooth');
        tone(now + 0.15, 610, 395, 0.4, 0.03, 'triangle');
      }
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
        if (!play('wadeStep0', now, 0.22 * vol, pan, 1.15)) {
          noise(now, 2200, 390, 0.42, 0.17 * vol, pan);
          tone(now + 0.09, 413, 660, 0.1, 0.047 * vol, 'sine', pan);
        }
      } else if (e.kind === 'court') {
        if (!play('bugTrill', now, 0.22 * vol, pan)) {
          tone(now, 920, 1530, 0.15, 0.047 * vol, 'sine', pan);
          tone(now + 0.32, 1140, 880, 0.21, 0.031 * vol, 'sine', -pan);
        }
      } else if (!play('mandibleSnap', now, 0.24 * vol, pan)) {
        noise(now, 1740, 218, 0.14, 0.11 * vol, pan);
        tone(now, 248, 88, 0.1, 0.069 * vol, 'triangle', pan);
      }
    }
  }

  // The same hoist, heard through two different lengths of cable. Beat
  // the low partials together as the sky opens, then pull them apart.
  function fractureEcho(now) {
    swell(now, 184, 513, 0.23, -0.51);
    tone(now, 81, 45, 3.9, 0.081, 'triangle', -0.42, 1.75);
    tone(now + 0.15, 79, 57, 3.7, 0.068, 'triangle', 0.51, 1.82);
    tone(now + 0.9, 164, 88, 2.78, 0.034, 'sawtooth', 0.16, 1.33);
    noise(now + 1.84, 1260, 166, 0.88, 0.092, -0.27, 0.28);
    swell(now + 1.45, 489, 84, 0.4, 0.58);
  }

  function outdoors(s, p, waterDepth, busy, quiet) {
    const now = ac.currentTime;
    const storm = s.weather === 'storm';
    const gale = s.gale ?? (storm ? 1 : s.weather === 'rain' ? 0.64 : s.weather === 'drizzle' ? 0.25 : 0);
    const stream = p.depth > 0 || (!s.safe && p.z < 0 && p.x < 0);
    const recorded = forest.update(ac, channels.ambient, s, busy, quiet);
    const biome = biomes.update(ac, channels.ambient, s, p, waterDepth, busy, quiet);
    thunder(s, p, now, busy);
    if (!busy && hearsFracture(s, last)) fractureEcho(now);
    if (now >= nextBed) {
      nextBed = now + vary(1.05, 1.27);
      if ((!recorded && !biome.hasRiver) || (stream && !biome.hasRiver)) {
        noise(now, stream ? 1340 : 526, 244, 2.59, stream ? 0.081 : 0.053, 0.38, 0.91);
      }
      if (gale && !biome.hasWind) swell(now, vary(319, 745), 148, 0.23 * gale, vary(-0.74, 0.74));
      if (!recorded && (storm || s.weather === 'rain' || s.weather === 'drizzle')) {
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
          if (now >= nextSurge) {
            nextSurge = now + vary(5.5, 9.5);
            if (!play('tidalSweep', now, 0.2 * surf, vary(-0.4, 0.4), vary(0.86, 1.02), 1800, undefined, 0.22) && !biome.hasCoast) {
              swell(now, 740, 210, 0.19 * surf, -0.31);
              swell(now + 0.5, 2040, 824, 0.11 * surf, 0.46);
            }
          } else if (!biome.hasCoast) {
            swell(now, 740, 210, 0.19 * surf, -0.31);
            swell(now + 0.5, 2040, 824, 0.11 * surf, 0.46);
          }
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
        for (let i = 0; i < 3; i++) {
          const at = now + i * (broad ? 0.15 : 0.085);
          const wingClip = broad ? (i % 2 ? 'wingFlap1' : 'wingFlap0') : 'flutter';
          if (!play(wingClip, at, broad ? volume * 1.4 : volume, side * 0.8, broad ? 0.94 : 1.32)) {
            noise(at, broad ? 990 : 1720, 420, broad ? 0.24 : 0.14, volume, side * 0.8, 0.035);
          }
        }
        nextWings = now + 2.8;
      }
    }
    // Directional jungle birds, marsh frogs and foliage rustles add stereo depth.
    const area = region(p.x, p.z);
    if (!busy && !quiet && !p.dive && !storm && s.weather !== 'ash' && now >= nextSpot) {
      const jungle = area === 1 || area === 4 || area === 5;
      const marsh = area === 0;
      if (jungle || marsh || s.safe) {
        nextSpot = now + vary(5.5, 11.5);
        const pan = vary(-0.85, 0.85);
        const scale = s.safe ? 0.52 : 1;
        const cutoff = s.safe ? 1650 : 4200;
        const pick = spotCount++ % 2;
        if (marsh || s.night) {
          const clip = Math.random() < 0.65 ? 'jungleFrog' + pick : 'foliageRustle' + pick;
          play(clip, now, (clip.startsWith('jungleFrog') ? 0.105 : 0.08) * scale, pan, vary(0.92, 1.08), cutoff, undefined, 0.3);
        } else {
          const clip = Math.random() < 0.7 ? 'jungleBird' + pick : 'foliageRustle' + pick;
          play(clip, now, (clip.startsWith('jungleBird') ? 0.095 : 0.075) * scale, pan, vary(0.94, 1.08), cutoff, undefined, 0.34);
        }
      }
    }
    if (now < nextCall) return;
    nextCall = now + vary(9, 23);
    const pan = vary(-0.8, 0.8);
    if (busy || storm || s.weather === 'ash' || s.dinosaurs?.length) return;
    if (s.weather === 'rift' && !biome.hasWind) swell(now, 243, 65, 0.11, pan);
    else if (s.night && !recorded) swell(now, 530, 142, 0.044, pan);
  }

  // React to confirmed contact, catches and banking. Holding a key against
  // a rock or repeatedly receiving the same state should never make noise.
  function update(s, p, waterDepth, visit, hideVisitors = false) {
    if (!connect()) return;
    const wild = s.wilds.find((w) => w.id === s.hunt);
    const warning = s.wilds.find((w) => w.wind > 0 && w.aim && Math.hypot(p.x - w.aim.x, p.z - w.aim.z) < 11);
    const hunter = !s.safe && pursuer(s.dinosaurs);
    const predator = hunter?.mode !== 'search' && hunter;
    const combat = s.hunt || warning || predator;
    const hush = !!visit && !visit.done && !combat && !p.duel;
    if (hush && visit.radio != null && !last?.radio && s.time - visit.radio < .32) sceneCue('inspector');
    if (!hush && last?.hush) stopScene();
    const quiet = hush || !combat && !p.duel && (s.dinosaurs?.some((d) => d.stalking) || s.wilds.some((w) => w.watching));
    if (!!quiet !== !!last?.quiet) scoreLevel.gain.setTargetAtTime(quiet ? 0 : 1, ac.currentTime, quiet ? 0.48 : 1.4);
    const underwater = p.dive > 0.2;
    const denDepth = underwater ? 0 : s.den?.depth || 0;
    const moved = denDepth !== (last?.denDepth || 0);
    if (moved || hush !== !!last?.hush || (denDepth && !!quiet !== !!last?.quiet))
      balance(denDepth, quiet, hush ? .22 : .4, hush);
    if (underwater !== !!last?.underwater || moved)
      depthFilter.frequency.setTargetAtTime(underwater ? 420 : 19000 * 0.04 ** denDepth, ac.currentTime, 0.12);
    channel = 'music';
    // A passing wind-up gets its warning below, without starting a hunt song.
    const zone = wild?.contest || p.duel ? 'rival' : s.hunt || predator ? 'hunt' : s.safe ? 'camp' : s.night ? 'dusk' : 'grass';
    score(zone, predator, quiet, underwater, s.weather);
    channel = 'ambient';
    outdoors(s, p, waterDepth, combat || p.duel || p.shark || p.dive, quiet);
    if (!combat && !p.duel && !quiet) wildlife(s, p, ac.currentTime);
    field.ambient(s, p, ac.currentTime, last, quiet);
    if (!hideVisitors) dinosaurs.ambient(s, p, ac.currentTime, combat || p.duel);
    const inside = denDepth && !quiet && !combat && !p.duel;
    if (inside) {
      channel = 'room';
      den.room(ac.currentTime);
      channel = 'motif';
      if (denDepth > 0.35) den.motif(ac.currentTime);
    }
    channel = 'effects';
    den.reveal(s, p, ac.currentTime, inside);
    dinosaurs.danger(predator, p, ac.currentTime, s.dinosaurs);
    field.effects(s, p, ac.currentTime, last);
    playEncounter(s, p, ac.currentTime, tone, noise, bell);
    const pass = nearestPass(s.time, p);
    if (last) {
      if (p.diving && !last.diving) {
        if (!play('waterPlunge', ac.currentTime, 0.34)) {
          noise(ac.currentTime, 770, 128, 0.91, 0.083);
          for (let i = 0; i < 5; i++)
            tone(ac.currentTime + i * 0.096, 161 + i * 35, 369 + i * 47, 0.13, 0.023, 'sine', i % 2 ? 0.26 : -0.26);
        }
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
      field.pounce(s, p, ac.currentTime, last);
      if (p.shark?.at > s.time && p.shark.at !== last.bite) {
        if (!play('sharkBreach', ac.currentTime, 0.38)) {
          noise(ac.currentTime, 360, 1250, 0.86, 0.062);
          tone(ac.currentTime, 112, 44, 0.94, 0.065, 'triangle');
        }
        cue('warning');
      }
      if (s.timers?.lava > s.time && last.lava !== s.timers.lava) {
        if (!play('lavaSizzle', ac.currentTime, 0.34)) noise(ac.currentTime, 4200, 540, 0.68, 0.067);
      }
      const travel = Math.hypot(p.x - last.x, p.z - last.z);
      if (travel > 0.01 && travel < 4 && !p.dodge && !p.sneaking) {
        stride += travel;
        const length = p.swimming ? 2.5 : stepLength(p);
        if (stride >= length) {
          if (p.swimming) {
            const side = foot++ % 2 ? -0.28 : 0.28;
            if (!play(foot % 2 ? 'wadeStep0' : 'wadeStep1', ac.currentTime, 0.085, side, vary(0.74, 0.84), 1150)) {
              noise(ac.currentTime, 660, 1880, 0.56, 0.034, side);
            }
          } else step(p.depth > 0 ? 'wade' : p.running ? 'run' : 'step');
          stride %= length;
        }
        const area = region(p.x, p.z);
        if (p.running && !p.depth && !s.safe && (area === 1 || area === 4 || area === 5) && ac.currentTime >= nextFoliage) {
          nextFoliage = ac.currentTime + vary(0.95, 1.9);
          play(spotCount++ % 2 ? 'foliageRustle0' : 'foliageRustle1', ac.currentTime, 0.048, foot % 2 ? 0.35 : -0.35, vary(0.9, 1.12), 2900);
        }
      } else stride = 0;
      if (!warning && !s.hunt && !p.duel && s.home?.areas?.length > last.areas) discovery();
      if (last.hp > p.hp || last.pet > p.partner.hp) cue('hit');
      if (last.pet > 0 && !p.partner.hp) cue('down');
      if (last.hunt === s.hunt && wild && wild.hp < last.hpWild) cue('strike');
      if (!last.contest && wild?.contest) cue('rival');
      if (wild?.ready && !last.ready && wild.owner === p.id) cue('found');
      if (s.haul.length > last.count && !play('glass', ac.currentTime, 0.5)) cue('caught');
      if (s.fossilAt > last.fossil || s.home?.tier > last.tier) cue('caught');
      if (last.pieces && s.home?.layout.length !== last.pieces) cue('strike');
      if (!last.safe && s.safe && (last.count || last.supplies)) cue('home');
    }
    if (warning && warning.id !== last?.danger) cue('warning');
    last = {
      time: s.time,
      thunder: s.thunder ?? 0,
      wilds: s.wilds,
      quiet,
      hush,
      radio: visit?.radio != null,
      lamp: p.lamp,
      underwater,
      denDepth,
      animals: s.dinosaurs,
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

  // Bunkmanji (client/src/bunkmanji): its drums and hauntings sit in the effects channel, so Valley mutes reach them.
  let drums;
  function bunkmanjiDrums(level, side) {
    if (!enabled || !channels?.effects) return;
    if (drums?.ctx !== ac) drums = createDrums(ac, channels.effects);
    drums.set(level, side);
  }
  function bunkmanjiCue(name) { if (enabled && channels?.effects) playCue(ac, channels.effects, name); }

  return {
    bunkmanjiDrums,
    bunkmanjiCue,
    enable,
    mix,
    disable() {
      enabled = false;
      pause();
    },
    resume,
    pause,
    stopSong,
    sceneCue,
    stopScene,
    fall,
    tunnel,
    cue,
    update,
  };
}
