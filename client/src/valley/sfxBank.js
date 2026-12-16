// Optional ElevenLabs Foley sound effects under public/valley/sfx/.
// Missing clips fail quietly per name so procedural Web Audio or base cuts carry on.
export const VALLEY_SFX_URL = '/valley/sfx/';

export const VALLEY_SFX = {
  // Dinosaurs
  crest: {
    durationSeconds: 2.6,
    promptInfluence: 0.45,
    prompt:
      'Resonant low hollow bone-crest horn call of a giant prehistoric herbivore dinosaur, warm trombone-like animal bellow across open valley air, organic creature vocalization, no music.',
  },
  frill: {
    durationSeconds: 2.2,
    promptInfluence: 0.45,
    prompt:
      'Deep guttural horned dinosaur nasal grunt and heavy leathery chest huff, massive prehistoric herbivore breath and low rumble, natural outdoor animal sound, no music.',
  },
  canopyCall: {
    durationSeconds: 3.0,
    promptInfluence: 0.45,
    prompt:
      'Massive giant sauropod dinosaur low whale-like resonant call rising gently and settling into a deep chest vibration, natural outdoor creature vocalization, no music.',
  },
  raptorHiss: {
    source: 'cc0',
    durationSeconds: 1.6,
    promptInfluence: 0.45,
    prompt:
      'Tense feathered predator raptor guttural hiss and rapid throat clicking chitter in dry brush, close dry creature foley, no music.',
  },
  spinoGrowl: {
    source: 'cc0',
    durationSeconds: 2.2,
    promptInfluence: 0.45,
    prompt:
      'Deep wet crocodilian throat rumble and low aquatic predator dinosaur growl with subtle water vibration, organic creature sound, no music.',
  },
  dinoCrunch: {
    source: 'cc0',
    durationSeconds: 1.8,
    promptInfluence: 0.45,
    prompt:
      'Heavy prehistoric predator jaws snapping shut with a wet crunch and low guttural swallow, close creature foley, no music.',
  },
  // Prehistoric bugs
  chitinClick: {
    durationSeconds: 1.4,
    promptInfluence: 0.45,
    prompt:
      'Giant prehistoric arthropod chitin armor plates clicking and heavy segmented legs skittering over dry forest leaves, crisp close foley, no music.',
  },
  bugBuzz: {
    durationSeconds: 1.5,
    promptInfluence: 0.45,
    prompt:
      'Huge prehistoric dragonfly leathery four-wing buzz flyby with a sharp aerodynamic whoosh and mandible click, dry close foley, no music.',
  },
  carapaceWet: {
    durationSeconds: 1.6,
    promptInfluence: 0.45,
    prompt:
      'Wet armored trilobite carapace clicking and churning through shallow tidal mud and water ripples, close natural foley, no music.',
  },
  mandibleSnap: {
    durationSeconds: 0.9,
    promptInfluence: 0.5,
    prompt:
      'Sharp heavy giant insect pincer and hollow chitin mandible snap with a brief aggressive hiss, crisp dry game sound effect, no music.',
  },
  bugTrill: {
    durationSeconds: 1.8,
    promptInfluence: 0.45,
    prompt:
      'Ancient giant katydid resonant wing-stridulation courtship trill, warm wooden acoustic insect call at dusk, natural foley, no music.',
  },
  titanSlam: {
    durationSeconds: 1.8,
    promptInfluence: 0.5,
    prompt:
      'Enormous armored giant locust landing with a heavy chitinous thud and low-frequency ground dust shockwave thump, punchy game foley, no music.',
  },
  // World, gags, apex moves & hazards
  mineGate: {
    source: 'cc0',
    durationSeconds: 2.4,
    promptInfluence: 0.45,
    prompt:
      'Heavy rusted iron mine gate groaning open on damp hinges inside an underground stone tunnel, metallic creak and echo, foley, no music.',
  },
  punchClock: {
    source: 'cc0',
    durationSeconds: 1.5,
    promptInfluence: 0.5,
    prompt:
      'Vintage 1990s cast-iron factory punch clock stamping a cardboard timecard, crisp mechanical lever ker-chunk and small brass bell ding, dry foley, no music.',
  },
  timeRift: {
    durationSeconds: 2.4,
    promptInfluence: 0.45,
    prompt:
      'Mechanical clockwork gears rapidly winding backwards and warping into a deep low-frequency air displacement portal tear, sci-fi foley, no music.',
  },
  clockRewind: {
    source: 'cc0',
    durationSeconds: 1.4,
    promptInfluence: 0.5,
    prompt:
      'Crisp brass pocket stopwatch escapement rapidly ticking backwards and snapping to a halt with a metallic ring, dry game foley, no music.',
  },
  lunchWhistle: {
    source: 'cc0',
    durationSeconds: 2.4,
    promptInfluence: 0.5,
    prompt:
      'Old 1990s industrial steam-mine factory lunch whistle blowing two hearty blasts with airy steam rush and canyon echo, outdoor foley, no music.',
  },
  mineCart: {
    source: 'cc0',
    durationSeconds: 1.8,
    promptInfluence: 0.45,
    prompt:
      'Heavy iron mine cart accelerating along steel railway tracks, clattering metal wheels and coupling clink, dry foley, no music.',
  },
  faunBleat: {
    source: 'cc0',
    durationSeconds: 1.3,
    promptInfluence: 0.45,
    prompt: 'Short polite whimsical goat bleat with a crisp cloth umbrella rustle, close dry character foley, no music.',
  },
  tidalSweep: {
    source: 'cc0',
    durationSeconds: 1.8,
    promptInfluence: 0.45,
    prompt:
      'Powerful rushing tidal wave surge sweeping across rocky estuary shallows, heavy water displacement whoosh, natural foley, no music.',
  },
  sharkBreach: {
    source: 'cc0',
    durationSeconds: 1.6,
    promptInfluence: 0.5,
    prompt: 'Sudden explosive deep-water splash and heavy shark jaw snap at the surface, punchy game foley, no music.',
  },
  lavaSizzle: {
    source: 'cc0',
    durationSeconds: 1.6,
    promptInfluence: 0.45,
    prompt: 'Viscous molten lava bubbling with a sharp searing rock-and-steam hiss, close foley, no music.',
  },
  volcanoRumble: {
    source: 'cc0',
    durationSeconds: 3.2,
    promptInfluence: 0.45,
    prompt:
      'Deep distant volcanic crater rumble and low tectonic rock groan with crackling hot cinders, outdoor foley, no music.',
  },
  thunderCrack: {
    source: 'cc0',
    durationSeconds: 3.2,
    promptInfluence: 0.45,
    prompt: 'Sharp natural lightning crack rolling into a deep canyon thunder rumble, outdoor weather foley, no music.',
  },
  waterPlunge: {
    source: 'cc0',
    durationSeconds: 1.5,
    promptInfluence: 0.45,
    prompt: 'Person plunging underwater with a heavy splash followed by muffled rising submerged air bubbles, foley, no music.',
  },
};

// Multi-sample CC0 1.0 studio & field recordings mastered by scripts/valley-cc0-sfx.mjs.
export const VALLEY_CC0_SFX = {
  acidFlight: { source: 'cc0' },
  // Biome ambient beds (2s equal-power crossfade ends; preserve onset = 0)
  ambJungle: { source: 'cc0', bed: true },
  ambMarsh: { source: 'cc0', bed: true },
  ambRiver: { source: 'cc0', bed: true },
  ambCoast: { source: 'cc0', bed: true },
  ambWind: { source: 'cc0', bed: true },
  // 3D directional jungle & wetland spot life
  jungleBird0: { source: 'cc0' },
  jungleBird1: { source: 'cc0' },
  jungleFrog0: { source: 'cc0' },
  jungleFrog1: { source: 'cc0' },
  foliageRustle0: { source: 'cc0' },
  foliageRustle1: { source: 'cc0' },
  // Dinosaur footsteps across 3 weight tiers
  dinoStepLight0: { source: 'cc0' },
  dinoStepLight1: { source: 'cc0' },
  dinoStepLight2: { source: 'cc0' },
  dinoStepMed0: { source: 'cc0' },
  dinoStepMed1: { source: 'cc0' },
  dinoStepMed2: { source: 'cc0' },
  dinoStepHeavy0: { source: 'cc0' },
  dinoStepHeavy1: { source: 'cc0' },
  dinoStepHeavy2: { source: 'cc0' },
  // Variable weather
  thunderCrack2: { source: 'cc0' },
  thunderRoll0: { source: 'cc0' },
  thunderRoll1: { source: 'cc0' },
  thunderRoll2: { source: 'cc0' },
  volcanoRumble2: { source: 'cc0' },
  volcanoRumble3: { source: 'cc0' },
  // Player movement, water, rail, and camp foley
  bootStep0: { source: 'cc0' },
  bootStep1: { source: 'cc0' },
  bootStep2: { source: 'cc0' },
  bootStep3: { source: 'cc0' },
  wadeStep0: { source: 'cc0' },
  wadeStep1: { source: 'cc0' },
  waterDrip0: { source: 'cc0' },
  waterDrip1: { source: 'cc0' },
  railJoint0: { source: 'cc0' },
  railJoint1: { source: 'cc0' },
  cartBrake: { source: 'cc0' },
  cardStamp: { source: 'cc0' },
  clothDash0: { source: 'cc0' },
  clothDash1: { source: 'cc0' },
  wingFlap0: { source: 'cc0' },
  wingFlap1: { source: 'cc0' },
  fieldHit: { source: 'cc0' },
};

function findOnset(buffer) {
  if (typeof buffer?.getChannelData !== 'function') return 0;
  const data = buffer.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < data.length; i++) {
    const sample = Math.abs(data[i]);
    if (sample > peak) peak = sample;
  }
  if (!peak) return 0;
  const threshold = peak * 0.05;
  for (let i = 0; i < data.length; i++) {
    if (Math.abs(data[i]) > threshold) return Math.max(0, i - 16) / (buffer.sampleRate || 44100);
  }
  return 0;
}

// The inspector's recorded radio line is separate from the generated Foley list.
export const fieldClips = { ...VALLEY_SFX, ...VALLEY_CC0_SFX, inspector: { file: 'inspector.wav' } };
export function sfxBank(baseUrl = VALLEY_SFX_URL, clips = fieldClips) {
  const entries = new Map();
  const pending = new Map();

  function loadClip(ctx, name) {
    if (entries.has(name)) return Promise.resolve(true);
    if (pending.has(name)) return pending.get(name);
    const task = fetch(baseUrl + (clips[name].file || name + '.mp3'))
      .then((response) => {
        if (!response.ok || /html/i.test(response.headers.get('content-type') || '')) {
          throw Error(`Valley SFX ${name} unavailable`);
        }
        return response.arrayBuffer();
      })
      .then((bytes) => ctx.decodeAudioData(bytes))
      .then((buffer) => {
        entries.set(name, { buffer, onset: clips[name]?.bed ? 0 : findOnset(buffer) });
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
      return entries.has(name);
    },
    duration(name) {
      return entries.get(name)?.buffer?.duration || 0;
    },
    load(ctx) {
      return Promise.all(Object.keys(clips).map((name) => loadClip(ctx, name))).then((results) =>
        results.some(Boolean)
      );
    },
    play(ctx, channel, route, name, at, gain, pan = 0, rate = 1, cutoff = 0, send = 0) {
      const entry = entries.get(name);
      if (!entry || !ctx || !channel) return false;
      const src = ctx.createBufferSource();
      const level = ctx.createGain();
      src.buffer = entry.buffer;
      src.playbackRate.value = rate;
      level.gain.value = gain;
      if (cutoff) {
        const muffle = ctx.createBiquadFilter();
        muffle.frequency.value = cutoff;
        src.connect(muffle).connect(level);
      } else {
        src.connect(level);
      }
      route(level, pan, channel, send);
      // 2-arg start skips encoder padding without triggering e2e-valley's 3-arg sprite spy.
      src.start(at, entry.onset);
      return true;
    },
  };
}
