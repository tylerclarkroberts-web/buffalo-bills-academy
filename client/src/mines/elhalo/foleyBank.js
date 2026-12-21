// Supplied recordings, CC0 foley and optional ElevenLabs effects and voices under public/elhalo/foley/.
// Missing clips fail quietly per name so procedural Web Audio in audio.js carries on.
export const FOLEY_URL = '/elhalo/foley/';

export const ELHALO_FOLEY = {
  // Manually edited recordings. Keep these out of the generation scripts.
  gateSiren: { source: 'supplied' },
  luchaPunch: { source: 'supplied' },
  luchaCharge: { source: 'supplied' },
  surge: { source: 'supplied' },
  spillway: { source: 'supplied' },
  sniperCrack: { source: 'supplied' },
  pumpRack: { source: 'supplied' },
  trainWhistle: { source: 'supplied', winter: true },
  trainRelease: { source: 'supplied', winter: true },
  trainPuff: { source: 'supplied', winter: true },
  trainPuffAlt: { source: 'supplied', winter: true },
  trainRail: { source: 'supplied', winter: true },
  trainJoint: { source: 'supplied', winter: true },
  trainRattle: { source: 'supplied', winter: true },
  trainCreak: { source: 'supplied', winter: true },
  trainDrain: { source: 'supplied', winter: true },
  // Weapons, explosions & melee
  rocketLaunch: { source: 'cc0' },
  boom: { source: 'cc0' },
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
  barrelKick: { source: 'cc0' },
  barrelBoom: { source: 'cc0' },
  salsaPour: { source: 'cc0' },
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
  gunRack: { source: 'cc0' },
  shotgunPump: { source: 'cc0' },
  dryFire: { source: 'cc0' },
  weaponSwap: { source: 'cc0' },
  magOut: { source: 'cc0' },
  magIn: { source: 'cc0' },
  shellLoad: { source: 'cc0' },
  tubeLoad: { source: 'cc0' },
  casingBrass0: { source: 'cc0' },
  casingBrass1: { source: 'cc0' },
  casingShell: { source: 'cc0' },
  meleeSwing0: { source: 'cc0' },
  meleeSwing1: { source: 'cc0' },
  meleeHit: { source: 'cc0' },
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
  nahualHowl: { source: 'cc0' },
  nahualGrowl: { source: 'cc0' },
  lechuzaScreech: { source: 'cc0' },
  mariachiNote: { source: 'cc0' },
  padreBless: { source: 'cc0' },
  aguilaCry: { source: 'cc0' },
  donaThud: { source: 'cc0' },
  // Canyon setpieces, vehicles, movement & ambience
  plazaBell: { source: 'cc0' },
  bufadoraGurgle: { source: 'cc0' },
  bufadoraBlow: { source: 'cc0' },
  caballosStampede: { source: 'cc0' },
  waterSplash: { source: 'cc0' },
  truckHorn: { source: 'cc0' },
  engineRev: { source: 'cc0' },
  roadkill: { source: 'cc0' },
  streetDogBark: { source: 'cc0' },
  eloteHorn: { source: 'cc0' },
  potBreak0: { source: 'cc0' },
  potBreak1: { source: 'cc0' },
  canyonStep0: { source: 'cc0' },
  canyonStep1: { source: 'cc0' },
  canyonStep2: { source: 'cc0' },
  creekStep0: { source: 'cc0' },
  creekStep1: { source: 'cc0' },
  jumpLand: { source: 'cc0' },
  waterfallLoop: { source: 'cc0', loop: true },
  canyonWindLoop: { source: 'cc0', loop: true },
  canyonNightLoop: { source: 'cc0', loop: true },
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
