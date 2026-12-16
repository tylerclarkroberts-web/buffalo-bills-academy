import { shaftSound } from './shaftSound.js';
import { sfxBank, fieldClips } from '../valley/sfxBank.js';

const names = ['volcanoRumble', 'punchClock', 'mineGate', 'clothDash0', 'bugTrill', 'chitinClick', 'bootStep0', 'lavaSizzle',
  'waterDrip0', 'railJoint0', 'railJoint1', 'cartBrake', 'clothDash1', 'fieldHit', 'titanSlam'];
const foley = sfxBank(undefined, Object.fromEntries(names.map(name => [name, fieldClips[name]])));
const beat = 60 / 58;
const bass = [38, 34, 41, 33, 38, 34, 31, 33];
const answer = [57, 53, 52, 50, 53, 52, 50, 49];
const notes = [74, null, 69, 65, null, null, 64, null, 65, null, 69, 67, null, null, 64, null,
  74, null, 69, 65, null, 64, 62, null, 67, null, 65, 64, null, null, null, null];

// Stay on the same pulse however long the player waits. The little answering
// phrase gets closer as the camera moves in, then the clock swallows it.
export function ritualAudio(ctx, options, still) {
  const bus = (dest, volume) => {
    const n = ctx.createGain();
    n.gain.value = volume;
    n.connect(dest);
    return n;
  };
  const main = bus(ctx.destination, .8);
  const music = bus(main, options.music / 100), effects = bus(main, options.effects / 100);
  const air = bus(main, options.ambient / 100);
  const track = shaftSound(ctx, music, effects);
  let distance = 0;
  const echo = ctx.createDelay();
  echo.delayTime.value = .31;
  const send = bus(echo, .18);
  echo.connect(music);
  const bow = ctx.createPeriodicWave(new Float32Array(9), Float32Array.from([0,1,.45,.23,.09,.12,.1,.025,.02]));
  const felt = ctx.createPeriodicWave(new Float32Array(7), Float32Array.from([0,1,.36,.15,.045,.025,.02]));
  foley.load(ctx);
  function clip(name, level, rate = 1, channel = effects) {
    foley.play(ctx, channel, (n, p, dest) => n.connect(dest), name, ctx.currentTime, level, 0, rate);
  }
  function note(midi, volume, duration, sustained = false, detune = 0, offset = 0) {
    if (track.scored) return; // Keep the live score as a fallback for missing recordings.
    const t = ctx.currentTime + offset;
    const osc = ctx.createOscillator(), env = bus(music, .0001);
    env.connect(send);
    osc.setPeriodicWave(sustained ? bow : felt);
    osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    osc.detune.value = detune;
    if (sustained) {
      const vibrato = ctx.createOscillator();
      vibrato.frequency.value = 4.6;
      vibrato.connect(bus(osc.detune, 4));
      vibrato.start(t); vibrato.stop(t + duration);
    }
    env.gain.linearRampToValueAtTime(volume, t + (sustained ? .6 : .009));
    if (sustained) env.gain.linearRampToValueAtTime(volume * .8, t + duration * .67);
    env.gain.exponentialRampToValueAtTime(.0001, t + duration);
    osc.connect(env); osc.start(t); osc.stop(t + duration);
  }

  // Dry, inharmonic stone strikes live on their own effects fader. Recorded
  // Foley can arrive late or contain extra clicks, so it never carries a count.
  const stones = bus(main, options.effects / 100);
  const ear = ctx.createStereoPanner?.();
  ear?.connect(stones);
  function ring(channel, hz, volume, length, end = hz, attack = .003) {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator(), env = bus(channel, .0001);
    osc.frequency.setValueAtTime(hz, t);
    if (end !== hz) osc.frequency.exponentialRampToValueAtTime(end, t + length * .6);
    env.gain.setValueAtTime(.0001, t);
    env.gain.linearRampToValueAtTime(volume, t + attack);
    env.gain.exponentialRampToValueAtTime(.0001, t + length);
    osc.connect(env); osc.start(t); osc.stop(t + length);
  }
  function stoneTap(index) {
    const hz = [392, 466.16, 587.33][index], out = ear || stones;
    ring(out, hz, .175, .24);
    ring(out, hz * 2.71, .069, .11);
    ring(out, hz * 5.38, .038, .036);
  }
  function slam(force) {
    clip('titanSlam', .46 * force, .79);
    clip('punchClock', .37 * force, .71);
    ring(effects, 126, .21 * force, .35, 41);
    ring(effects, 732, .047 * force, .49, 714);
  }
  function wind(speed) {
    clip('cartBrake', .16, speed);
    clip('railJoint1', .22, speed * .81);
    ring(effects, 83 * speed, .062, .47, 154 * speed, .13);
  }

  // A helmet has a bright metallic ring. The miner answers with a
  // lower, gloved knock. Keep the spacing identical down by the furnace.
  function taps(glove = false, delay = 0) {
    const start = ctx.currentTime + delay;
    for (const gap of [0, .26]) {
      const t = start + gap;
      for (const harmonic of [1, 2.37, 3.81]) {
        const ring = ctx.createOscillator();
        const env = bus(effects, .0001);
        ring.frequency.value = (glove ? 376 : 558) * harmonic;
        env.gain.linearRampToValueAtTime(.12 / harmonic, t + .002);
        env.gain.exponentialRampToValueAtTime(.0001, t + (glove ? .08 : .18));
        ring.connect(env);
        ring.start(t);
        ring.stop(t + .2);
      }
    }
  }

  let step = 0, phase, next = 0, rumble = 0, cueIndex = 0, cues = [];
  function tick({ elapsed }) {
    while (cueIndex < cues.length && elapsed >= cues[cueIndex][0]) cues[cueIndex++][1]();
    if (['fall', 'saving', 'open', 'rescue', 'block', 'check', 'trust', 'snatch', 'thief', 'pursuit', 'fetch'].includes(phase)) return;
    const t = ctx.currentTime;
    if (['hall', 'knock', 'stamp', 'crossing', 'unseal'].includes(phase)) return;
    if (phase === 'listen' || phase === 'checked') {
      // No ticking clock over an untimed choice. Hold the fifth open under
      // the changing upper voice until the gate resolves it into D minor.
      if (t >= rumble) {
        clip('volcanoRumble', .067, .75, air);
        rumble = t + 11;
      }
      if (t >= next) {
        note(38, .036, 6.8, true);
        note([57, 58, 64, 57][step++ % 4], .022, 5.8, true, -3, .29);
        next = t + 6 * beat;
      }
      return;
    }
    if (['approach', 'reach', 'collapse', 'pull', 'safe'].includes(phase)) {
      if (t >= rumble) {
        clip('waterDrip0', .21, .81, air);
        rumble = t + 5;
      }
      if (t < next || ['collapse', 'pull', 'safe'].includes(phase)) return;
      next = t + beat;
      if (phase === 'approach') {
        const pitch = [74, null, 69, 66, null, 64, 62, null][step % 8];
        if (pitch) note(pitch - 12, .082, 3.4);
        if (step % 4 === 0) note(38, .042, 4.5, true);
      } else note(38 + (step % 2 ? 7 : 0), .071, .83);
      step++;
      return;
    }
    if (t >= rumble) {
      clip('volcanoRumble', .16, .68, air);
      rumble = t + 9;
    }
    if (t < next) return;
    next = t + beat;
    const bar = Math.floor(step / 4) % bass.length;
    const close = !['arrival', 'demand'].includes(phase);
    if (step % 4 === 0) {
      note(bass[bar], .068, 4.8, true);
      note(bass[bar] + 7, .032, 4.3, true, -4, .08);
      if (close) note(answer[bar], .047, 3.9, true, 2, .24);
    }
    const pitch = notes[step % notes.length];
    if (pitch) {
      note(pitch - 12, close ? .102 : .06, 4.7);
      if (close) note(pitch + 12, .024, 2.5, false, 3, .036);
    }
    step++;
  }
  function cue(shot) {
    phase = shot.phase;
    const quiet = shot.press || ['arrival','chamber','approach'].includes(phase);
    track.music(shot.shaft7 ? (shot.bug.trips === 2 ? 'pursuit' : 'fifth')
      : phase === 'explore' ? 'stairs'
      : ['open','rescue'].includes(phase) ? 'exhale'
      : quiet ? 'silence' : 'falling');
    track.speech(phase === 'demand' && ![7,9].includes(shot.line) ? 'voice' + shot.line : null);
    if (shot.cue === 'bound' || phase === 'block') track.fx('threads', .65);
    if (phase === 'open') track.fx('ward', .7);
    cues = [];
    cueIndex = 0;
    // A still frame can be brief, but the three knocks keep their full spacing.
    const testing = phase === 'knock';
    const short = still && !testing && phase !== 'stamp';
    const at = (s, fn) => cues.push([short ? s * .15 : s, fn]);
    const t = ctx.currentTime;
    main.gain.cancelScheduledValues(t);
    main.gain.setTargetAtTime(document.hidden ? 0 : .8, t, .03);
    // Leave room for the last hiss without bringing the strings back up.
    music.gain.setTargetAtTime(testing || ['fall', 'saving'].includes(phase) ? 0 : options.music / 100, t, testing ? .012 : .04);
    air.gain.setTargetAtTime(testing ? 0 : options.ambient / 100, t, testing ? .012 : .09);
    effects.gain.setTargetAtTime(testing ? 0 : options.effects / 100, t, testing ? .012 : .04);
    if (phase === 'hall') {
      step = 0; next = rumble = t + (still ? .7 : 3);
      at(0, () => {
        clip('clothDash1', .3, .63, air);
        note(38, .051, 3.2, true);
        note(45, .03, 2.6, true, -5, .11);
      });
      if (!still) at(1.11, () => wind(1.22));
      at(1.63, () => taps());
    }
    if (phase === 'knock') {
      if (ear) ear.pan.value = ((shot.press.lane ?? 1) - 1) * .25;
      [.20, .56, .92].forEach((s, i) => {
        if (i < shot.press.echoes) at(s, () => stoneTap(i));
      });
    }
    if (phase === 'stamp') {
      at(.43, () => {
        track.fx('clasp', .64);
        clip('clothDash0', .56, 1.17);
        clip('bugTrill', .21, 1.43);
      });
      at(.83, () => slam(still ? .63 : 1));
      if (!still) at(1.07, () => clip('clothDash1', .25, .57, air));
      at(1.54, () => wind(.87));
    }
    if (phase === 'crossing') {
      at(.73, () => {
        clip('bootStep0', .43, .88);
        const hz = [146.83, 174.61, 220][shot.press.row];
        ring(effects, hz, .13, .68);
        ring(effects, hz * 2.03, .05, .24);
      });
      at(1.1, () => wind(1.31));
    }
    if (phase === 'unseal') {
      at(0, () => {
        clip('railJoint0', .42, .68);
        clip('mineGate', .45, .96);
        clip('volcanoRumble', .17, .87, air);
        note(38, .052, 4.5, true);
        note(57, .063, 3.7, false, 0, .23);
        note(53, .061, 3.1, false, 0, .82);
        note(50, .075, 2.8, false, 0, 1.46);
      });
      if (!still) {
        at(1.82, () => clip('fieldHit', .38, .64));
        at(2.04, () => clip('bootStep0', .52, .83));
        at(2.33, () => clip('bootStep0', .31, 1.12));
      }
    }
    if (phase === 'block') {
      at(0, () => note(32, .089, 3.5, true));
      for (let i = 0; i < 3; i++) at(.06 + .19*i, () => clip('bootStep0', .29 + i*.12, .9 - i*.08));
      at(.71, () => clip('cartBrake', .17, .71));
      at(1.09, () => clip('bugTrill', .35, 1.21));
      at(1.25, () => clip('clothDash0', .41, .94));
      at(1.55, () => clip('fieldHit', .62, .88));
      at(1.91, () => clip('railJoint0', .4, .78));
      at(2.37, () => clip('chitinClick', .3, 1.17));
      at(2.68, () => clip('titanSlam', .23, .67, air));
    }
    if (phase === 'trust') {
      at(.41, () => { note(50,.064,3); note(57,.066,3,false,0,.25); });
      at(1.08, () => { clip('bugTrill', .21, .89); note(66,.065,3); });
    }
    if (phase === 'collapse') {
      at(0, () => clip('railJoint0', .32, .61));
      at(.28, () => clip('fieldHit', .67, .72));
      at(.56, () => clip('clothDash1', .63, .67));
      at(.78, () => clip('titanSlam', .32, .68));
      at(1.39, () => clip('railJoint1', .52, .77));
    }
    if (phase === 'reach' && !shot.stomps) at(.62, () => clip('chitinClick', .4, 1.2));
    if (phase === 'pull') {
      at(.27, () => clip('clothDash0', .47, .8));
      at(.38, () => clip('cartBrake', .14, .89 + .11 * shot.stomps));
      at(1.2, () => clip('bootStep0', .45, .85));
    }
    if (phase === 'safe') {
      at(.32, () => {
        note(50,.095,4); note(57,.074,4,false,0,.14); note(66,.062,4,false,0,.3);
        clip('bugTrill', .21, 1.08);
      });
      at(1.45, () => taps());
    }
    if (phase === 'snatch') {
      at(0, () => { note(64,.096,.25); note(69,.08,.3,false,0,.115); });
      at(.17, () => clip('bootStep0', .46, 1.25));
      at(.55, () => clip('clothDash1', .54, 1.28));
      at(.78, () => clip('railJoint0', .58, 1.2));
      at(1.17, () => clip('bootStep0', .4, 1.4));
      at(1.42, () => clip('bootStep0', .34, 1.22));
      at(1.66, () => clip('bootStep0', .26, 1.35));
    }
    if (phase === 'pursuit') {
      at(0, () => clip('bugTrill', .38, 1.42));
      at(.3, () => clip('clothDash0', .6, 1.13));
      at(.61, () => clip('chitinClick', .57, 1.25));
      at(1.84, () => clip('fieldHit', .68, .79));
      at(2.28, () => clip('railJoint1', .56, 1.12));
      at(2.93, () => clip('chitinClick', .41, 1.19));
    }
    if (phase === 'fetch') {
      at(.5, () => note(62,.07,2));
      at(.78, () => note(69,.07,2));
      at(1.33, () => clip('railJoint0', .32, 1.21));
      at(1.52, () => { note(74,.085,3); clip('bugTrill', .25, 1.31); });
    }
    if (phase === 'arrival') {
      step = next = rumble = 0;
      at(.7, () => clip('punchClock', .38, .72));
    }
    if (phase === 'demand' && shot.speaker === 'heeshee') {
      at(.23, () => clip('railJoint0', .28, .59));
      at(.44, () => clip('clothDash1', .26, .65));
    }
    if (shot.cue === 'reveal') {
      at(.04, () => { note(26,.085,5,true); note(33,.056,4.4,true); });
      at(.71, () => clip('chitinClick', .33, .47));
    }
    if (shot.savedMe && phase === 'ledge' && shot.stomps < 2) at(.12, () => taps());
    if (phase === 'remember') at(.62, () => taps());
    if (phase === 'farewell') {
      step = 0; next = t;
      at(.52, () => clip('bugTrill', .23, .86));
    }
    if (phase === 'throw') {
      at(.56, () => clip('clothDash0', .6));
      at(1.79, () => clip('chitinClick', .65, .82));
    }
    if (phase === 'stomp') {
      at(.38, () => {
        clip('bootStep0', .85, .8 - .065 * shot.stomps);
        clip('chitinClick', .43, 1.1);
        if (shot.stomps === 3) main.gain.setTargetAtTime(0, ctx.currentTime + .13, .055);
      });
    }
    if (phase === 'fall' || phase === 'saving') {
      main.gain.setTargetAtTime(0, t, .027);
      if (phase === 'fall') at(2.4, () => {
        main.gain.setTargetAtTime(document.hidden ? 0 : .48, ctx.currentTime, .08);
        clip('lavaSizzle', .58, .71);
      });
    }
    if (phase === 'rescue') {
      at(.77, () => clip('clothDash0', .42, .8));
      at(1.18, () => { note(50,.08,3); note(57,.07,3,false,0,.13); note(65,.08,2.8,false,0,.25); });
      if (shot.savedMe) at(1.48, () => taps());
      at(2.13, () => clip('bugTrill', .38, 1.05));
    }
    if (phase === 'open') {
      at(.25, () => { note(57,.065,3.4,true); note(64,.049,3.1,true); });
      if (shot.savedMe) at(.55, () => taps());
      at(1.26, () => clip('punchClock', .47, .83));
      at(1.5, () => clip('mineGate', .43, .64));
      at(2.05, () => { note(38,.08,5,true); note(74,.055,5); note(69,.043,4,false,0,.84); });
    }
  }
  function visibility() {
    main.gain.cancelScheduledValues(ctx.currentTime);
    main.gain.setTargetAtTime(document.hidden || ['fall','saving'].includes(phase) ? 0 : .8, ctx.currentTime, .035);
  }
  document.addEventListener('visibilitychange', visibility);
  return {
    cue, tick,
    walk({ walked }) {
      distance += walked;
      if (distance > 1.33) {
        distance %= 1.33;
        track.fx('step', .31);
      }
    },
    reply() { taps(true); taps(false, .74); },
    dispose() {
      document.removeEventListener('visibilitychange', visibility);
      track.dispose();
      main.disconnect();
    },
  };
}
