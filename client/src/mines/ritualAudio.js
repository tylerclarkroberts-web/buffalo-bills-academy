import { musicDuck } from '../audio/fmBus.js';
import { shaftSound } from './shaftSound.js';
import { interceptAt, strikes } from './guideTiming.js';
import { gateCatch, guideCall, movingGate } from './shaftEffects.js';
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
  const master = bus(ctx.destination, document.hidden ? 0 : .8);
  const main = bus(master, 1);
  // Leave the bug audible when the rest of the room goes silent.
  const voice = bus(master, options.effects / 100);
  const music = bus(musicDuck(ctx, main), options.music / 100), effects = bus(main, options.effects / 100); // Bunkmeister FM quiets the score
  const pyramidGate = movingGate(ctx, effects, foley);
  const cage = movingGate(ctx, effects, foley);
  const air = bus(musicDuck(ctx, main), options.ambient / 100); // ...and the room's ambience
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
  // One rescue, with its own timing for the five reduced-motion stills.
  // The press and gate share a fader so their long tails fall away before
  // the little helmet taps. Keep them on the effects volume throughout.
  function trap(at) {
    const machine = bus(effects, 1);
    const beatAt = (normal, reduced, play) => at(still ? reduced : normal, play);
    at(0, () => {
      clip('bootStep0', .33, .86);
      note(38, .044, 2.3, true);
    });
    if (!still) {
      at(.42, () => clip('bootStep0', .28, 1.07));
      at(.93, () => clip('bootStep0', .46, .8));
    }
    beatAt(1.1, .49, () => {
      clip('railJoint0', .52, 1.31);
      ring(effects, 1374, .068, .12, 911);
    });
    beatAt(1.21, .61, () => {
      guideCall(ctx, voice, 'alarm');
      clip('clothDash0', .34, 1.19);
    });
    beatAt(1.65, .85, () => {
      track.fx('clasp', .49);
      clip('chitinClick', .25, 1.39);
    });
    beatAt(1.95, 1.7, () => {
      clip('cartBrake', .12, 1.68);
      clip('clothDash1', .55, .79);
    });
    // The weight drops just after the guide gets a grip on the cuff.
    beatAt(2.14, 2.09, () => {
      clip('clothDash0', .36, .68, machine);
      ring(machine, 315, .084, .49, 57, .28);
    });
    beatAt(2.6, 2.55, () => {
      const force = still ? .63 : 1;
      clip('titanSlam', .46 * force, .79, machine);
      clip('punchClock', .37 * force, .71, machine);
      ring(machine, 126, .21 * force, .35, 41);
      ring(machine, 732, .047 * force, .49, 714);
    });
    beatAt(2.85, 2.8, () => {
      clip('fieldHit', .52, .8);
      clip('clothDash0', .38, .73);
    });
    beatAt(3.35, 3, () => {
      clip('cartBrake', .13, 1.07, machine);
      clip('railJoint1', .24, .78, machine);
      ring(machine, 83, .054, .47, 154, .13);
    });
    beatAt(3.61, 3.17, () => clip('mineGate', .32, 1.25, machine));
    beatAt(4.1, 3.4, () => {
      machine.gain.setTargetAtTime(0, ctx.currentTime, .105);
      note(50, .062, 2.1);
      note(57, .045, 1.8, false, 0, .14);
      clip('bugTrill', .13, 1.12);
    });
    beatAt(4.51, 3.72, () => taps(false, 0, .31));
  }

  // A helmet has a bright metallic ring. The miner answers with a
  // lower, gloved knock. Keep the spacing identical down by the furnace.
  function taps(glove = false, delay = 0, spacing = .26) {
    const start = ctx.currentTime + delay;
    for (const gap of [0, spacing]) {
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
  function tick({ elapsed, sprinting }) {
    // Match the 14% hold and 1.65 s lift in rite-raise.
    if (phase === 'explore' && !still) cage(Math.min(1, Math.max(0, (elapsed - .231) / 1.419)));
    while (cueIndex < cues.length && elapsed >= cues[cueIndex][0]) {
      const [at, play] = cues[cueIndex++];
      // Unmuting halfway through a scene must not replay missed one-shots.
      if (elapsed - at < .2) play();
    }
    if (['ambush','hurt','bandage','cavein','pinned','lever','loose'].includes(phase)) return;
    if (['trap', 'fall', 'saving', 'unlock', 'open', 'rescue', 'block', 'check', 'trust', 'snatch', 'thief', 'pursuit', 'fetch'].includes(phase)) return;
    const t = ctx.currentTime;
    if (phase === 'run') {
      if (t < next) return;
      next = t + (sprinting ? .216 : .316);
      clip('bootStep0', .37, (step++ % 2 ? .92 : 1.05)*(sprinting ? 1.12 : 1));
      if (step % 5 === 2) clip('railJoint0', .17, 1.24);
      return;
    }
    if (['reach', 'collapse', 'pull', 'safe'].includes(phase)) {
      if (t >= rumble) {
        clip('waterDrip0', .21, .81, air);
        rumble = t + 5;
      }
      if (t < next || ['collapse', 'pull', 'safe'].includes(phase)) return;
      next = t + beat;
      note(38 + (step % 2 ? 7 : 0), .071, .83);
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
    const previous = phase;
    phase = shot.phase;
    const quiet = ['trap','arrival','corridor','chamber','demand','remember','choose'].includes(phase);
    const hush = ['fall', 'saving', 'unlock', 'open', 'return'].includes(phase);
    track.music(shot.shaft7 ? (shot.bug.trips === 2 ? 'pursuit' : 'fifth')
      : phase === 'explore' ? 'stairs' : phase === 'rescue' ? 'exhale'
      : hush ? null : quiet ? 'silence' : 'undertow');
    track.speech(shot.voice);
    if (phase === 'block') track.fx('threads', .65);
    if (phase === 'chamber' && previous === 'corridor') clip('mineGate', .35, .82);
    cues = [];
    cueIndex = 0;
    const short = still && phase !== 'unlock' && phase !== 'trap' && phase !== 'ambush';
    const at = (s, fn) => cues.push([short ? s * .15 : still && phase === 'unlock' ? s * .56 : s, fn]);
    const t = ctx.currentTime;
    main.gain.cancelScheduledValues(t);
    main.gain.setTargetAtTime(1, t, .03);
    // Leave room for the last hiss without bringing the strings back up.
    music.gain.setTargetAtTime(['fall', 'saving'].includes(phase) ? 0 : options.music / 100, t, .04);
    if (phase === 'trap') trap(at);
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
    if (phase === 'ambush') {
      at(.25, () => clip('bugTrill', .36, .71));
      for (const [i, hit] of strikes.entries()) {
        at(hit-.47, () => clip('clothDash0', .37, 1.06-.12*i));
        at(hit, () => {
          clip('fieldHit', .58, 1.08-.13*i);
          ring(effects, 125, .18, .43, 41);
        });
        at(hit+.58, () => clip('chitinClick', .29, .8+.14*i));
      }
      // Heartbeat in the dark. The guide goes quiet before it jumps.
      for (const t of [6.35, 7.02, 7.79, 8.66]) {
        at(t, () => ring(effects, 98, .19, .26, 43, .027));
        at(t+.15, () => ring(effects, 91, .12, .27, 44, .024));
      }
      at(interceptAt-.78, () => clip('bugTrill', .28, 1.19));
      at(interceptAt-.46, () => clip('clothDash1', .32, .86));
      at(interceptAt, () => clip('titanSlam', .37, 1.21));
      at(interceptAt+.96, () => clip('fieldHit', .29, .81));
      at(interceptAt+2.41, () => clip('chitinClick', .22, .72));
    }
    if (phase === 'cavein') {
      at(.06, () => clip('railJoint1', .45, .72));
      at(1.14, () => clip('titanSlam', .39, .86));
      at(1.46, () => clip('fieldHit', .25, .65));
    }
    if (phase === 'lever') at(.16, () => clip('cartBrake', .3, .68 + .15 * shot.stomps));
    if (phase === 'bandage' || phase === 'loose') {
      at(.25, () => clip('clothDash1', .24, .76));
      at(1.33, () => { note(57,.06,3); clip('bugTrill', .29, .9); });
      if (phase === 'loose') at(1.65, () => taps());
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
    if (phase === 'run') { step = 0; next = t; }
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
    if (shot.cue === 'bound') at(2.65, () => track.fx('threads', .65));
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
      if (phase === 'fall') {
        // Only a confirmed receipt reaches the fall. Finish before the hiss.
        at(still ? 0 : 1.31, () => guideCall(ctx, voice, 'fall', still));
        at(2.4, () => {
          main.gain.setTargetAtTime(.6, ctx.currentTime, .08);
          clip('lavaSizzle', .58, .71);
        });
      }
    }
    if (phase === 'rescue') {
      at(.77, () => clip('clothDash0', .42, .8));
      at(1.18, () => { note(50,.08,3); note(57,.07,3,false,0,.13); note(65,.08,2.8,false,0,.25); });
      if (shot.savedMe) at(1.48, () => taps());
      at(2.13, () => clip('bugTrill', .19, 1.05));
    }
    if (phase === 'unlock') {
      // The clock is a lock. Let the bolts, runners and boots fill the room.
      at(1.9, () => clip('cartBrake', .17, 1.1));
      at(2.3, () => clip('punchClock', .63, .76));
      at(2.52, () => clip('railJoint0', .57, .75));
      at(2.92, () => clip('railJoint1', .51, .63));
      at(3.6, () => clip('mineGate', .47, .59));
      at(4.72, () => clip('bootStep0', .29, .72));
      at(5.34, () => clip('bootStep0', .22, .77));
      at(6, () => gateCatch(ctx, effects, false));
    }
  }
  function visibility() {
    master.gain.setTargetAtTime(document.hidden ? 0 : .8, ctx.currentTime, .035);
  }
  document.addEventListener('visibilitychange', visibility);
  return {
    cue, tick,
    get speechLevel() { return track.speechLevel; },
    walk({ walked, opening }) {
      if (opening != null) pyramidGate(opening);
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
      master.disconnect();
    },
  };
}
