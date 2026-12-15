// Optional ElevenLabs Foley sound effects and voiced character/announcer clips under public/elhalo/foley/.
// Missing clips fail quietly per name so procedural Web Audio in audio.js carries on.
export const FOLEY_URL = '/elhalo/foley/';

export const ELHALO_FOLEY = {
  // Weapons, explosions & melee
  rocketLaunch: {
    durationSeconds: 1.1,
    promptInfluence: 0.45,
    prompt:
      'Shoulder-fired rocket launcher ignition thump and pressurized whoosh exhaust trail in an open desert canyon, punchy game foley, no music.',
  },
  boom: {
    durationSeconds: 1.6,
    promptInfluence: 0.45,
    prompt:
      'Punchy fiesta confetti bomb and grenade explosion with crisp bass thump, debris scatter, and sandstone canyon slapback echo, game foley, no music.',
  },
  combine: {
    durationSeconds: 1.4,
    promptInfluence: 0.5,
    prompt:
      'Sci-fi crystalline pink needle supercombine detonation, rapid crystal hum swelling into a sharp glass shatter blast, game foley, no music.',
  },
  energySlash: {
    durationSeconds: 0.7,
    promptInfluence: 0.5,
    prompt:
      'Sci-fi plasma energy machete high-frequency blade hum and brisk air slash whoosh, dry close game foley, no music.',
  },
  gravitySlam: {
    durationSeconds: 1.3,
    promptInfluence: 0.5,
    prompt:
      'Massive futuristic gravity warhammer slamming dirt and rock with a deep sub-bass concussive shockwave pulse, punchy game foley, no music.',
  },
  mazoHit: {
    durationSeconds: 0.8,
    promptInfluence: 0.45,
    prompt:
      'Comical hollow carnival rubber fairground mallet whacking something with a punchy thwack and buoyant cartoon springy boing, game foley, no music.',
  },
  pinataBounce: {
    durationSeconds: 0.7,
    promptInfluence: 0.5,
    prompt:
      'Hollow papier-mache pinata bouncing on dirt with a papery knock and brief dry rattle of wrapped candies inside, close foley, no music.',
  },
  stickyLatch: {
    durationSeconds: 0.6,
    promptInfluence: 0.5,
    prompt:
      'Alien glowing sticky grenade slapping onto stone and arming with two crisp metallic high-tech beeps, dry close game foley, no music.',
  },
  barrelKick: {
    durationSeconds: 1.0,
    promptInfluence: 0.45,
    prompt:
      'Heavy liquid-filled oak wooden barrel kicked over and rolling along wooden fort planks, hollow slosh and wood rumble, foley, no music.',
  },
  barrelBoom: {
    durationSeconds: 1.4,
    promptInfluence: 0.45,
    prompt:
      'Fermented wooden barrel bursting apart into wet splash and fiery low boom with splintering oak staves, game foley, no music.',
  },
  salsaPour: {
    durationSeconds: 1.0,
    promptInfluence: 0.45,
    prompt:
      'Thick hot chili salsa pouring and splashing onto warm flagstone with a fierce spicy skillet sizzle, close foley, no music.',
  },
  // Shields & gun handling
  shieldDown: {
    durationSeconds: 0.9,
    promptInfluence: 0.5,
    prompt:
      'Futuristic energy shield failing with three crisp descending warning beeps and an electric static power-down shatter, clean game foley, no music.',
  },
  shieldRecharge: {
    durationSeconds: 1.2,
    promptInfluence: 0.5,
    prompt:
      'Sci-fi deflector shield smoothly energizing upward with a clean harmonic rising electronic hum and lock-in chime, game foley, no music.',
  },
  gunRack: {
    durationSeconds: 0.6,
    promptInfluence: 0.5,
    prompt:
      'Crisp tactical rifle steel charging handle pulled back and snapped forward, dry close firearm handling foley, no music.',
  },
  shotgunPump: {
    durationSeconds: 0.6,
    promptInfluence: 0.5,
    prompt:
      'Crisp 12-gauge pump-action shotgun slide racked back and forth, tight mechanical metal-and-wood clack, dry foley, no music.',
  },
  // Horde & folklore cast
  lloronaWail: {
    durationSeconds: 2.5,
    promptInfluence: 0.45,
    prompt:
      'Haunting spectral weeping woman ghost wail echoing down a rocky midnight desert canyon, chilling wind and eerie reverb, creature vocal, no music.',
  },
  chupaShriek: {
    durationSeconds: 1.1,
    promptInfluence: 0.5,
    prompt:
      'Gaunt spiny chupacabra creature screeching with a feral wet hiss and rapid snapping fangs, dry monster foley, no music.',
  },
  nahualHowl: {
    durationSeconds: 1.8,
    promptInfluence: 0.45,
    prompt:
      'Spectral desert wolf shapeshifter howling into the night canyon air with guttural breath resonance, natural creature sound, no music.',
  },
  nahualGrowl: {
    durationSeconds: 1.0,
    promptInfluence: 0.45,
    prompt:
      'Low snarling wolf-beast chest growl transitioning out of a fluttering cloak snap, tense creature foley, no music.',
  },
  lechuzaScreech: {
    durationSeconds: 1.1,
    promptInfluence: 0.45,
    prompt:
      'Huge nocturnal owl-witch shrieking sharply from overhead with heavy leathery wingbeat gusts, creepy wildlife foley, no music.',
  },
  mariachiNote: {
    durationSeconds: 0.8,
    promptInfluence: 0.45,
    prompt:
      'Punchy single Mexican vihuela acoustic chord strum paired with a quick bright brass trumpet staccato stab, dry close sound effect.',
  },
  padreBless: {
    durationSeconds: 1.1,
    promptInfluence: 0.45,
    prompt:
      'Brass hand censer chain jingling softly followed by a warm resonant sanctuary altar bell harmonic shimmer, close foley, no music.',
  },
  aguilaCry: {
    durationSeconds: 1.1,
    promptInfluence: 0.45,
    prompt:
      'Piercing red-tailed hawk screech diving through brisk desert wind with snapping cape fabric, outdoor wildlife foley, no music.',
  },
  donaThud: {
    durationSeconds: 1.2,
    promptInfluence: 0.45,
    prompt:
      'Massive heavyweight body slam landing hard on canyon dirt with a deep dust-plume thump and shockwave rumble, game foley, no music.',
  },
  // Canyon setpieces, vehicles & town locals
  plazaBell: {
    durationSeconds: 1.6,
    promptInfluence: 0.45,
    prompt:
      'Large cast-bronze Spanish mission plaza bell struck once cleanly, rich metallic shimmer echoing over open desert stone walls, no music.',
  },
  bufadoraGurgle: {
    durationSeconds: 2.0,
    promptInfluence: 0.45,
    prompt:
      'Subterranean coastal sea cave water churning, bubbling and compressing air inside dark hollow rock before an eruption, foley, no music.',
  },
  bufadoraBlow: {
    durationSeconds: 2.2,
    promptInfluence: 0.45,
    prompt:
      'Massive marine blowhole geyser erupting skyward with pressurized sea spray blast and roaring canyon mist thunder, outdoor foley, no music.',
  },
  caballosStampede: {
    durationSeconds: 2.6,
    promptInfluence: 0.45,
    prompt:
      'Thundering spectral herd of water-horses plunging down stone canyon walls into rushing river rapids, hooves and heavy water surge, no music.',
  },
  waterSplash: {
    durationSeconds: 1.1,
    promptInfluence: 0.45,
    prompt:
      'Heavy wet plunge and chaotic churning water splash in a rocky canyon creek, crisp outdoor foley, no music.',
  },
  truckHorn: {
    durationSeconds: 1.0,
    promptInfluence: 0.45,
    prompt:
      'Cheerful vintage Mexican pickup truck twin-tone horn two quick honks echoing across a desert plaza, outdoor vehicle foley, no music.',
  },
  engineRev: {
    durationSeconds: 0.9,
    promptInfluence: 0.45,
    prompt:
      'Rumble of a rugged off-road V8 4x4 truck engine revving briefly over gravel, dry outdoor vehicle foley, no music.',
  },
  roadkill: {
    durationSeconds: 0.9,
    promptInfluence: 0.45,
    prompt:
      'Heavy steel off-road bumper slamming into a target with a solid comical thump and metallic suspension clunk, game foley, no music.',
  },
  streetDogBark: {
    durationSeconds: 0.8,
    promptInfluence: 0.45,
    prompt:
      'Scrappy medium street dog letting out two playful yappy barks in a sunlit town plaza, natural outdoor animal foley, no music.',
  },
  eloteHorn: {
    durationSeconds: 0.7,
    promptInfluence: 0.5,
    prompt:
      'Small brass squeeze-bulb bicycle horn giving two cheerful street-cart honks on a plaza sidewalk, dry close foley, no music.',
  },
  waterfallLoop: {
    durationSeconds: 3.0,
    promptInfluence: 0.45,
    prompt:
      'Steady natural canyon creek and modest stone waterfall water flow rushing softly over rocks, smooth even outdoor ambience, no music.',
  },
};

export const ELHALO_VOICES = {
  voiceTorta: {
    text: '¡¡TORTA!!',
    voiceId: 'FGY2WhTYpPnrIDTdsKH5',
    fallbackVoiceId: 'EXAVITQu4vr4xnSDxMaL',
    modelId: 'eleven_multilingual_v2',
    stability: 0.28,
    similarityBoost: 0.8,
    style: 0.85,
  },
  voiceAhiVoy: {
    text: '¡Ahí voy!',
    voiceId: 'FGY2WhTYpPnrIDTdsKH5',
    fallbackVoiceId: 'EXAVITQu4vr4xnSDxMaL',
    modelId: 'eleven_multilingual_v2',
    stability: 0.32,
    similarityBoost: 0.8,
    style: 0.8,
  },
  voiceAguila: {
    text: '¡¡ÁGUILA!!',
    voiceId: 'SOYHLrjzK2X1ezoPC6cr',
    fallbackVoiceId: 'IKne3meq5aSn9XLyUdCD',
    modelId: 'eleven_multilingual_v2',
    stability: 0.3,
    similarityBoost: 0.8,
    style: 0.85,
  },
  voiceSchnuttin: {
    text: 'Last man... schnuttin his pants!',
    voiceId: 'YOq2y2Up4RgXP2HyXjE5',
    fallbackVoiceId: 'pNInz6obpgDQGcFmaJgB',
    modelId: 'eleven_multilingual_v2',
    stability: 0.35,
    similarityBoost: 0.85,
    style: 0.75,
  },
  voiceDoble: {
    text: '¡DOBLE!',
    voiceId: 'YOq2y2Up4RgXP2HyXjE5',
    fallbackVoiceId: 'pNInz6obpgDQGcFmaJgB',
    modelId: 'eleven_multilingual_v2',
    stability: 0.4,
    similarityBoost: 0.85,
    style: 0.65,
  },
  voiceTriple: {
    text: '¡TRIPLE!',
    voiceId: 'YOq2y2Up4RgXP2HyXjE5',
    fallbackVoiceId: 'pNInz6obpgDQGcFmaJgB',
    modelId: 'eleven_multilingual_v2',
    stability: 0.4,
    similarityBoost: 0.85,
    style: 0.65,
  },
  voiceTanda: {
    text: '¡TANDA!',
    voiceId: 'YOq2y2Up4RgXP2HyXjE5',
    fallbackVoiceId: 'pNInz6obpgDQGcFmaJgB',
    modelId: 'eleven_multilingual_v2',
    stability: 0.4,
    similarityBoost: 0.85,
    style: 0.65,
  },
  voiceElote1: {
    text: '¡Elotes! ¡Elotes calientitos!',
    voiceId: 'N2lVS1w4EtoT3dr4eOWO',
    fallbackVoiceId: 'IKne3meq5aSn9XLyUdCD',
    modelId: 'eleven_multilingual_v2',
    stability: 0.38,
    similarityBoost: 0.78,
    style: 0.7,
  },
  voiceElote2: {
    text: '¡Esquites con chile y limón!',
    voiceId: 'N2lVS1w4EtoT3dr4eOWO',
    fallbackVoiceId: 'IKne3meq5aSn9XLyUdCD',
    modelId: 'eleven_multilingual_v2',
    stability: 0.38,
    similarityBoost: 0.78,
    style: 0.7,
  },
  voiceElote3: {
    text: '¡Pásele, pásele, hay elotes!',
    voiceId: 'N2lVS1w4EtoT3dr4eOWO',
    fallbackVoiceId: 'IKne3meq5aSn9XLyUdCD',
    modelId: 'eleven_multilingual_v2',
    stability: 0.38,
    similarityBoost: 0.78,
    style: 0.7,
  },
};

export const FOLEY_CLIPS = [...Object.keys(ELHALO_FOLEY), ...Object.keys(ELHALO_VOICES)];
