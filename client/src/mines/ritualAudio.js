import { sfxBank, fieldClips } from '../valley/sfxBank.js';

const names = ['volcanoRumble', 'punchClock', 'mineGate', 'clothDash0', 'bugTrill', 'chitinClick', 'bootStep0', 'lavaSizzle'];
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

  let step = 0, phase, next = 0, rumble = 0, cueIndex = 0, cues = [];
  function tick({ elapsed }) {
    while (cueIndex < cues.length && elapsed >= cues[cueIndex][0]) cues[cueIndex++][1]();
    if (['fall', 'saving', 'open', 'rescue'].includes(phase)) return;
    const t = ctx.currentTime;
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
    cues = [];
    cueIndex = 0;
    const at = (s, fn) => cues.push([still ? s * .15 : s, fn]);
    const t = ctx.currentTime;
    main.gain.cancelScheduledValues(t);
    main.gain.setTargetAtTime(document.hidden ? 0 : .8, t, .03);
    // Leave room for the last hiss without bringing the strings back up.
    music.gain.setTargetAtTime(['fall', 'saving'].includes(phase) ? 0 : options.music / 100, t, .04);
    if (phase === 'arrival') at(.7, () => clip('punchClock', .38, .72));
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
      at(2.13, () => clip('bugTrill', .38, 1.05));
    }
    if (phase === 'open') {
      at(.25, () => clip('mineGate', .38, .75));
      at(1.33, () => clip('punchClock', .47, .83));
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
    dispose() {
      document.removeEventListener('visibilitychange', visibility);
      main.disconnect();
    },
  };
}
