import { alienEffects } from './alienEffects.js';
import { makeAcidPool } from './acid.js';
import { createFire } from './fire.js';
// EL HALO engine (horde): one three.js scene (the canyon), a second tiny scene for the first-person gun, a third for
// the lobby's rotating character preview, and DOM HUD updates by ref (no React re-render per frame). The match runs on
// the server (server/elhalo/match.js): this file predicts your own movement, gun and (when you drive) the jeep, draws
// everyone else smoothly between the server's ~10 updates a second, and turns the server's events into confetti,
// sounds and HUD. Free play: nothing here touches money.
import * as THREE from 'three';
import { fbm2 } from './textures.js';
import { hardImpact, finishSurface, vehicleFinish, tracerBody } from './combatArt.js';
import { impactScars } from './impactScars.js';
import { buildWorld, terrain, PICADO } from './world.js';
import { loadSierra, fitArms, fitScenery } from './sierra.js';
import { winterScene } from './winter.js';
import { holidayTrain, loadCaboose, loadFreight } from './winterTrain.js';
import { outfit, ornament } from './winterGear.js';
import { holidayNamesEs, holidayNames } from './winterCast.js';
import { iceAt, stepBoots, winterFloor, dogFloor } from '../../../../server/elhalo/winter.js';
import { picadoSpans } from './world.js';
import { loadCast, loadWinterCast, disposeCast } from './cast.js';
import { holdLongGun, releaseGrip, workWeapon } from './grip.js';
import { poseWeapon, makeEnemy, fitTrim, fitSunCrest, makeViewModels, makePinata, makePickup, makePlayerModel, makeEnemyShot, makeTruck, makeJeep, makeSticky, makeRocket, makeNeedle, makePlasmaOrb, makeGrenadeRound, makeBoltProj,
  makeBleedRing, setBleed, makeWeaponDisplay, makeThirdPersonGun, viewMuzzle, PLAYER_COLORS, makeDog, makeEloteCart, makeBubble, makeLandRing, makeChile, makeFiestaMallet, makeWaterHorse, makeBarrel, makeSalsaPuddle, makeEquipField, makeGib } from './models.js';
import * as L from './logic.js';
import { t as tr, loadEnglish } from './translate.js';
import { LOCKER, bunkerCell } from '../../../../server/elhalo/bunker.js';
import { FREIGHT_KINDS, BOUNDS, ELOTE, START_BELL, aimingAtBell, TRUCK_PATH, trainCover, freightCeiling, freightLanding, trainRun, TUNNELS, JEEP_SPAWN, BUFADORA, hotSpring, FORT_BARRELS, CAMO_SPOT, OVERSHIELD_SPOT, truckGround, truckAt, truckBody, truckTop, truckPush, truckCarry, cabooseLanding, groundAt as floorAtHeight, collide, stepBody, ceilingAt, fortStairOnly, wallDist, creekX, creekWaterY, canyonSpanX, sealIndoors,
  SECRET, BLAST_DOORS, MINIGUN, CRACK, FLOOD, floodFront, ORBITAL, inOrbitalShelter, inRadio, slideDam, passageRoof } from '../../../../server/elhalo/map.js';
import { dogsAt, DOG_COUNT, DOG_PLANS, ELOTE_LINES } from '../../../../server/elhalo/critters.js';
import { stickFollow, aimGrip, adsOnRelease, haptic, roleOf } from './controls.js'; // the touch pad's extras
import { createAudio, orbitalDelay } from './audio.js';
import { connect, join, leave, inputSender, post } from './net.js';
import { pushSample, sampleAt, clockOffset, easeClock, createBlastShake, createScaleGovernor } from './smooth.js';
import { pottery } from './weather.js';
import { driveJeep, resetDrive } from './drive.js';
import { tyrePrints } from './ride.js';
import { alignSleeve, poseHands } from './handling.js';
import { animateBody, fallPose } from './motion.js';
import { activeCamo } from './camo.js';
import { arrival, surfaceAt, surfaceHit, tunnelFlow } from '../../../../server/elhalo/flood.js';
import { railAt, cartDistance, parkedCart, CALL_BOXES } from '../../../../server/elhalo/minecart.js';
import { optics } from './canyonLight.js';
import { physicalKit, surfaceLibrary, reflections } from './ultra.js';
import { loadSettings, saveSettings, stickValue, lookDelta, readGamepad, GP_BUTTONS, GP_TURN, bindPad, createPointerMap, applyPadLayout, thumbPockets, graphicsTier, graphicsOpts } from './controls.js';

const { EYE, CROUCH_EYE } = L;
const CROUCH_SPEED = 0.55, RADIUS = 0.38, GRAV = 15.2, JUMP = 7.8, SPEED = 5.4;
const TYPES = L.ENEMY_TYPES, WIDS = L.WEAPON_IDS;
const CLASSIC = { luchador: 'LUCHADOR', mariachi: 'MARIACHI', granjero: 'GRANJERO', padre: 'PADRE', chupacabra: 'CHUPACABRAS', llorona: 'LA LLORONA', cucuy: 'EL CUCUY', nahual: 'NAHUAL', lechuza: 'LECHUZA', volador: 'VOLADOR', gordo: 'LA DOÑA' };
const CLASSIC_EN = { luchador: 'LUCHADOR', mariachi: 'MARIACHI', granjero: 'FARMER', padre: 'PRIEST', chupacabra: 'CHUPACABRAS', llorona: 'THE WAILING WOMAN', cucuy: 'THE UNDER-THE-BED THING', nahual: 'NAHUAL', lechuza: 'OWL-WITCH', volador: 'FLYER', gordo: 'LA DOÑA' };
const ST = ['walk', 'hit', 'grab', 'tackle', 'shoot', 'bless', 'idle', 'climb', 'swoop', 'wail', 'windup', 'leap', 'slam'];
const MARIGOLD = [[1, 0.6, 0.05], [1, 0.75, 0.1], [0.95, 0.45, 0.05]];
const GOLD = [[1, 0.9, 0.4], [1, 1, 0.8], [1, 0.8, 0.2]];
const STEAM = [[0.95, 0.95, 0.95], [0.85, 0.85, 0.88], [1, 1, 1]];
const WATER = [[0.62, 0.9, 1], [0.85, 0.97, 1], [1, 1, 1], [0.45, 0.8, 0.95]]; // drops off the creek
const MIST = [[0.88, 0.95, 1], [0.95, 0.98, 1]];
const SMOKE = [[0.25, 0.22, 0.25], [0.4, 0.36, 0.38], [0.15, 0.13, 0.16]];
const WISP = [[0.85, 0.92, 1], [0.6, 0.75, 1], [1, 1, 1]];
const BLUE = [[0.25, 0.85, 1], [0.6, 0.95, 1], [1, 1, 1]];
const PINK = [[1, 0.3, 0.75], [1, 0.6, 0.9], [0.8, 0.2, 1]];
const DUST = [[0.75, 0.6, 0.42], [0.6, 0.48, 0.34], [0.86, 0.74, 0.55]];
const DEATH = { chupacabra: [[0.42, 0.48, 0.4], [0.45, 0.08, 0.1], [0.2, 0.22, 0.2]], llorona: WISP, cucuy: SMOKE, nahual: [[0.45, 0.42, 0.38], [0.9, 0.86, 0.75], [1, 0.55, 0.1]], lechuza: [[0.42, 0.3, 0.2], [0.9, 0.84, 0.72], [1, 1, 1]] };
// what each kind of enemy is made of: the colour its chunks and its plasma burst wear. The folklore four keep the
// palette they die in; the party four have a colour of their own.
const PARTY = { luchador: [0.95, 0.3, 0.55], mariachi: [0.16, 0.16, 0.22], granjero: [0.82, 0.58, 0.24], padre: [0.95, 0.82, 0.3] };
const gibColor = (type) => DEATH[type]?.[0] || PARTY[type] || PICADO[0];
const hexOf = (c) => (Math.round(c[0] * 255) << 16) | (Math.round(c[1] * 255) << 8) | Math.round(c[2] * 255);
const TRACER = { rayo: 0xbaff30, escopetita: 0xff6314, chispas: 0x7dff5a, francotirador: 0xffffff, torreta: 0xffc04a, rafaga: 0xfff0b0, laser: 0xff3040, revolver: 0xffe4a0, cuates: 0xffd26a, carabina: 0x7dff88, aguijon: 0xff5ce0, haz: 0x3ef0ff, arpon: 0xffd07a, plasma: 0x45d9ff, clavadora: 0xff9a3c };
const ACID = [[.14,.82,.01],[.6,1,.04],[.88,1,.28]];
const FLASH = { rayo: 0xbaff30, escopetita: 0xff6314, chispas: 0x7dff5a, agujas: 0xff4fc0, laser: 0xff3040, cohetes: 0xffa040, plasma: 0x45d9ff, carabina: 0x6dff88, aguijon: 0xff5ce0, lanzallamas: 0xff7b24, haz: 0x3ef0ff, acido: 0x8cff3a, trabuco: 0xff9a3c, arpon: 0xffe09a };
const SEND_MS = 100;
const lookArr = (s) => (typeof s === 'string' ? s.split('').map((c) => c.charCodeAt(0) - 48) : Array.isArray(s) ? s : L.DEFAULT_LOOK.slice());
// the English behind a line of Spanish: the dictionary is a fixed table, so one lookup per string and then it is free
const enCache = new Map();
const TR = (s) => { if (!s) return null; let v = enCache.get(s); if (v === undefined) { if (enCache.size > 400) enCache.clear(); v = tr(s); enCache.set(s, v); } return v; };

export function createGame({ canvas, root, touch = false, reduceMotion = false, muted = false, musicLevel = 0, english = loadEnglish(), onMode = () => {}, onInfo = () => {}, onBoard = () => {} }) {
  const R = (() => { let s = (Date.now() & 0xffff) + 7; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
  let PAD = !!touch, controls = loadSettings(), crouched = false, adsHeld = false, englishOn = !!english, gfxTier;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const baseTier = (w, h) => graphicsTier({ w, h, coarse: PAD, dpr: window.devicePixelRatio, cores: navigator.hardwareConcurrency, reduceMotion });
  const ultra = !PAD && !reduceMotion && renderer.extensions.has('EXT_color_buffer_float')
    && new URLSearchParams(location.search).get('elhaloGfx') !== 'high'
    && baseTier(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight) === 'high';
  const surfaces = ultra ? surfaceLibrary() : null;
  const pickTier = ultra ? () => 'ultra' : baseTier;
  gfxTier = pickTier(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
  const gfx0 = graphicsOpts(gfxTier);

  // how many pixels we draw per CSS pixel: starts sharp, and smooth.js trades it for frames only when that helps
  let govMax = Math.min(window.devicePixelRatio || 1, gfx0.dpr), gov = createScaleGovernor({ max: govMax, start: gfx0.scale });
  renderer.setPixelRatio(gov.scale);
  renderer.autoClear = false;
  let cast = {}, disposed = false;
  const art = ultra ? loadSierra().catch(() => null) : null;
  const costumes = loadCast(undefined, ultra, art).catch(() => null);
  const scene = new THREE.Scene();
  // 0.15 (was 0.05) keeps depth precision on the far canyon walls; the viewmodel has its own camera.
  const CAM_NEAR = 0.15;
  const camera = new THREE.PerspectiveCamera(PAD ? 74 : 70, 1, CAM_NEAR, gfx0.far); camera.rotation.order = 'YXZ'; scene.add(camera);
  const underwaterFog = new THREE.Fog(0x145668,.4,13);
  const world = buildWorld(scene, { lowEnd: gfx0.phoneDogs, tier: gfxTier, surfaces, touch: PAD, reduceMotion });
  const rich = world.lighting.live && !reduceMotion;
  let winter = false, festival, winterLoad, winterCast, NAME=CLASSIC, NAME_EN=CLASSIC_EN;

  // Keep the match running on the normal rigs until the seasonal library is ready.
  function replaceCast(library) {
    for (const e of ents.en.values()) {
      const previous = e.m.root;
      e.m = dress(makeEnemy(e.type, R, library));
      e.m.root.position.copy(previous.position);
      e.m.root.quaternion.copy(previous.quaternion);
      for (const shout of shouts) if (shout.en === e) e.m.root.add(shout.b);
      scene.remove(previous);
      disposeTree(previous);
      scene.add(e.m.root);
    }
  }
  const slide = { x:0, z:0 };
  const groundAt = (...args) => winterFloor(winter, floorAtHeight, ...args);
  function dress(model) {
    if (rich) for (const m of new Set(model.mats || [])) {
      if (!m?.isMeshLambertMaterial || !m.vertexColors) continue;
      if (model.kind === 'player' && m !== model.mesh.material) model.hem = finishSurface(m,'poncho');
      else finishSurface(m,model.kind || 'fabric');
    }
    if (ultra) {
      const body = model.mesh?.material;
      const swaps = physicalKit(model.root, surfaces, m => model.kind === 'player' && m === body ? 'armor' : 'cloth');
      if (model.mats) model.mats = model.mats.map(m => swaps.get(m) || m);
    }
    return model;
  }
  const river = world.secrets.flood;
  const waterAt = (x,z) => winter && river.age.value < 0 && !hotSpring(x,z) ? null : surfaceAt(x,z,river.age.value);
  const waterHit = (o,d,len) => surfaceHit(o,d,len,river.age.value);
  world.shade.start(renderer); // the canyon's renderer-level settings (the sun's shadow map; on phones a one-off bake) live in world.js

  const lens = optics(renderer,world.lighting.live,ultra);
  // first-person guns in their own scene so they never clip into walls
  const vmScene = new THREE.Scene(), vmCam = new THREE.PerspectiveCamera(55, 1, 0.01, 10);
  const fill = new THREE.HemisphereLight(0xe4efff, 0x89574a, 1.55);
  const key = new THREE.DirectionalLight(), rim = new THREE.DirectionalLight(0x92ddff, 1.25);
  rim.position.set(1.2, .5, -1);
  vmScene.add(fill, key, rim);
  const camo = activeCamo(reduceMotion);
  const vm = makeViewModels({ detailed: rich, ultra }); const vmRig = new THREE.Group(); vmScene.add(vmRig);
  for (const g of Object.values(vm.guns)) vmRig.add(g);
  vmRig.add(vm.flash);
  vmRig.add(vm.slashArc);
  vmRig.add(vm.throwRig);
  if (ultra) physicalKit(vmRig,surfaces,'gear');

  // the lobby preview: your hero on a little turntable, drawn into the box the panel leaves for it
  const pvScene = new THREE.Scene(), pvCam = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
  pvScene.add(new THREE.HemisphereLight(0xffe0c0, 0x4a2a3a, 2.4)); const pl1 = new THREE.DirectionalLight(0xffc080, 2); pl1.position.set(2, 3, 3); pvScene.add(pl1);
  const pvRim = new THREE.DirectionalLight(0x40e0ff, 1.2); pvRim.position.set(-3, 2, -2); pvScene.add(pvRim);
  const mirrors = ultra ? reflections(renderer, scene, world.water, vmScene, pvScene) : null;
  const pvSpin = new THREE.Group(); pvScene.add(pvSpin);
  { const disk = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.14, 10), new THREE.MeshLambertMaterial({ color: 0x7a3a2a, flatShading: true })); disk.position.y = -0.07; pvSpin.add(disk);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.035, 4, 20), new THREE.MeshBasicMaterial({ color: 0xffc23a })); rim.rotation.x = Math.PI / 2; pvSpin.add(rim); }
  pvCam.position.set(0, 1.55, 6.2); pvCam.lookAt(0, 1.3, 0);
  let pvModel = null, pvLook = null, pvColor = 0, previewOutfit = L.DEFAULT_LOOK;
  function setPreview(look, color = pvColor) {
    const key = `${lookArr(look).join('')}:${color}:${winter}`; if (pvModel && key === pvLook) return; pvLook = key; pvColor = color;
    if (pvModel) { pvSpin.remove(pvModel.root); disposeTree(pvModel.root); }
    previewOutfit = lookArr(look);
    pvModel = dress(makePlayerModel(color, null, previewOutfit, cast, rich, winter));
    pvModel.arms[1].rotation.x = -.72;
    holdLongGun(pvModel,'rifle',-.27,0);
    pvModel.legs[0].rotation.z=.095;
    pvModel.legs[1].rotation.z=-.095;
    pvSpin.add(pvModel.root);
  }

  // pooled effects: one Points cloud for confetti/dust/petals/sparks, tracers, beams, blast flashes
  const PN = gfx0.particles;
  // Each particle is one of four looks, all in the same cloud: paper (confetti that tumbles and comes to rest), a puff
  // (dust, steam, smoke: soft, swelling as it thins) a spark, or wispy steam. aLook = life left 1..0, a seed (negative once it has
  // landed), the look, and its size in metres.
  const pGeo = new THREE.BufferGeometry(), pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3), pLook = new Float32Array(PN * 4);
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3)); pGeo.setAttribute('aLook', new THREE.BufferAttribute(pLook, 4));
  const parts = Array.from({ length: PN }, () => ({ life: 0, span: 1, vx: 0, vy: 0, vz: 0, drag: 0, g: 0 }));
  for (let i = 0; i < PN; i++) pPos[i * 3 + 1] = -999;
  const pMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uPx: { value: 400 }, uMax: { value: 120 }, uAmb: { value: new THREE.Color(1, 1, 1) } }]),
    vertexColors: true, fog: true, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 aLook; uniform float uPx; uniform float uMax; varying vec3 vCol; varying vec4 vLook;
      #include <fog_pars_vertex>
      void main() {
        vCol = color; vLook = aLook;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float puff = step(0.5, aLook.z) * step(aLook.z, 1.5) + step(2.5, aLook.z);
        gl_PointSize = min(uMax, aLook.w * mix(1.0, 0.7 + 1.5 * (1.0 - aLook.x), puff) * uPx / max(0.1, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime; uniform vec3 uAmb; varying vec3 vCol; varying vec4 vLook;
      #include <fog_pars_fragment>
      void main() {
        vec2 p = gl_PointCoord - 0.5; vec3 c = vCol; float a = 1.0, seed = abs(vLook.y);
        if (vLook.z < 0.5) { // paper: a little rectangle turning end over end, lying flat and still once it lands
          float fly = step(0.0, vLook.y), ang = seed * 6.283 + fly * uTime * (2.0 + seed * 4.0);
          float flip = mix(0.3, abs(cos(uTime * (4.0 + seed * 7.0) + seed * 40.0)), fly);
          vec2 q = vec2(cos(ang) * p.x + sin(ang) * p.y, cos(ang) * p.y - sin(ang) * p.x);
          if (abs(q.x) > 0.36 || abs(q.y) > 0.06 + 0.2 * flip) discard;
          c *= 0.7 + 0.3 * flip; a = min(1.0, vLook.x * 6.0);
        } else if (vLook.z < 1.5) { // puff
          float d = length(p) * 2.0; if (d > 1.0) discard;
          a = (1.0 - d * d) * 0.4 * smoothstep(0.0, 0.4, vLook.x); c *= uAmb; // dust and smoke take the hour's light
        } else if (vLook.z < 2.5) { // spark: a hot dot
          float d = length(p) * 2.0; if (d > 1.0) discard;
          a = (1.0 - d) * min(1.0, vLook.x * 3.0); c = mix(c, vec3(1.0), (1.0 - d) * 0.6);
        } else { // Cylinder and stack steam. Let each wisp roll as it expands.
          float age = 1.0 - vLook.x;
          vec2 phase = vec2(seed * 24.0, seed * 41.0) + age * vec2(2.3, -3.1);
          vec2 q = p + .067 * sin(p.yx * 12.0 + phase) + .029 * sin(p * 26.0 - phase.yx);
          float cloud = 1.0 - smoothstep(.04, .43, length(q));
          a = cloud * .32 * smoothstep(0.0, .6, vLook.x);
          c *= uAmb * (.86 + .14 * cloud);
        }
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const points = new THREE.Points(pGeo, pMat); points.frustumCulled = false; points.renderOrder = 3; scene.add(points);
  const pSize = new THREE.Vector2();
  points.onBeforeRender = (r, sc, cam) => { // sizes are in metres: turn that into pixels for this camera and canvas
    const h = r.getDrawingBufferSize(pSize).y; pMat.uniforms.uPx.value = h * 0.5 * cam.projectionMatrix.elements[5]; pMat.uniforms.uMax.value = h * 0.2;
    pMat.uniforms.uTime.value = (performance.now() / 1000) % 600; pMat.uniforms.uAmb.value.setRGB(1 - 0.84 * nightK, 1 - 0.78 * nightK, 1 - 0.6 * nightK);
  };
  let pNext = 0;
  const LOOK = { paper: 0, puff: 1, spark: 2, steam: 3 };
  // pale, greyish colours come out as puffs, bright ones as paper (or sparks, if nothing pulls them down); `look` overrides
  const emit = (x, y, z, n, colors, { speed = 4, up = 2, life = 1.2, g = 9, drag = 1.5, look, size = 1, vx = 0, vy = 0, vz = 0 } = {}) => {
    for (let k = 0; k < n; k++) {
      const i = pNext; pNext = (pNext + 1) % PN; const p = parts[i], c = colors[k % colors.length];
      const a = R() * Math.PI * 2, e = (R() - 0.3) * Math.PI * 0.5, s = speed * (0.3 + R() * 0.7);
      p.vx = vx + Math.cos(a) * Math.cos(e) * s; p.vz = vz + Math.sin(a) * Math.cos(e) * s; p.vy = vy + Math.sin(e) * s + up * R(); p.life = p.span = life * (0.5 + R() * 0.5); p.g = g; p.drag = drag;
      const hi = Math.max(c[0], c[1], c[2]), kd = LOOK[look] ?? ((hi - Math.min(c[0], c[1], c[2])) / (hi || 1) < 0.48 ? 1 : g <= 0 ? 2 : 0);
      pPos[i * 3] = x; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = z; pCol.set(c, i * 3);
      pLook[i * 4] = 1; pLook[i * 4 + 1] = 0.05 + R() * 0.95; pLook[i * 4 + 2] = kd; pLook[i * 4 + 3] = size * (kd === 3 ? 0.64 : kd === 1 ? 0.5 : kd === 2 ? 0.16 : 0.21) * (touch ? 1.25 : 1) * (0.75 + R() * 0.5);
    }
  };
  const trainSteam = (x,y,z,count,options) => emit(x,y,z,touch ? Math.ceil(count/2) : count,STEAM,options);
  const tracers = Array.from({ length: 48 }, () => { const m = rich ? tracerBody() : new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 1), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.85, depthWrite: false })); m.visible = false; m.life = 0; scene.add(m); return m; });
  let trNext = 0;
  const beams = Array.from({length:4},()=>{
    const beam=new THREE.Group();
    for(const [width,color] of [[.042,0xfff9dc],[.111,0xff1740],[.24,0xff1636]]) {
      beam.add(new THREE.Mesh(new THREE.BoxGeometry(width,width,1),new THREE.MeshBasicMaterial({
        color,transparent:true,depthWrite:false,fog:false,blending:THREE.AdditiveBlending,
      })));
    }
    beam.visible=false;
    scene.add(beam);
    return beam;
  });
  let bmNext = 0;
  const flashGeo = new THREE.IcosahedronGeometry(1, 1), coreGeo = new THREE.IcosahedronGeometry(1, 0), ringGeo = new THREE.RingGeometry(0.8, 1, 24), rippleGeo = new THREE.RingGeometry(0.62, 1, 28), orbitalBeamGeo = new THREE.PlaneGeometry(6,85);
  // Hot filament and a soft, tapered corona share a single impact streak.
  const lance=new THREE.DataTexture(new Uint8Array(128*32*4),128,32);
  for(let i=0;i<128*32;i++) {
    const h=(i>>7)/31, r=Math.abs(i%128-63.5)/64*(1+h*1.2);
    const core=Math.exp(-r*r*145), glow=Math.exp(-r*r*6);
    lance.image.data.set([255,123+132*core,31+220*core,
      255*Math.min(1,core+.53*glow)*(1-h*.38)],i*4);
  }
  lance.magFilter=lance.minFilter=THREE.LinearFilter;
  lance.needsUpdate=true;
  const blasts = [];
  const blastShake = createBlastShake(reduceMotion);
  // Blast flashes and rings come back to a pool per look and are never disposed mid-fight: freeing the last material
  // of a kind lets three drop its shader, and the next blast would link it all over again. Spares wait hidden in the scene.
  // Shared billboards let the fire break into turbulent, rising plumes
  // without building a separate particle emitter for every shell.
  const plumeGeo = new THREE.PlaneGeometry(2,2);
  const plume = new THREE.DataTexture(new Uint8Array(128*128*4),128,128);
  for (let i=0; i<128*128; i++) {
    const x=(i%128-63.5)/64, y=((i>>7)-63.5)/64;
    const noise = fbm2(x*5+6,y*5+2,5), r = Math.hypot(x,y);
    const a = (1-THREE.MathUtils.smoothstep(r + (noise-.5)*.76,.26,.89))*(1-THREE.MathUtils.smoothstep(r,.86,.99));
    const c = Math.min(255, 62 + 240*noise);
    plume.image.data.set([c,c,c,a*255],i*4);
  }
  plume.magFilter = plume.minFilter = THREE.LinearFilter;
  plume.needsUpdate = true;
  const BLAST_LOOK = { lance:{ map:lance, blending:THREE.AdditiveBlending, fog:false }, cloud: { map:plume, fog:false }, add: { blending: THREE.AdditiveBlending, fog: false }, addBoth: { blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }, plain: { side: THREE.DoubleSide } };
  if (ultra) BLAST_LOOK.cloud.onBeforeCompile = shader => {
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      // Advect nested lobes as each pooled plume expands and cools.
      float age=1.-opacity;
      vec2 q=vMapUv-.5;
      vec2 flow=vec2(sin(4.*age+q.y*6.)*.083,age*-.16);
      vec4 body=texture2D(map,vMapUv);
      vec4 curl=texture2D(map,.5+q*1.24+flow);
      vec4 soot=texture2D(map,.5+q.yx*.84-flow);
      float density=body.a*(.37+.43*curl.a+.46*soot.r);
      float heat=smoothstep(.12,.69,diffuse.r-diffuse.b);
      float fire=smoothstep(.23,.86,density+.35*curl.r-age*.53);
      float edge=smoothstep(.07,.82,soot.r)*(.47+curl.r*.72);
      vec3 smoke=mix(vec3(.055,.04,.039),vec3(.36,.28,.216),edge);
      vec3 core=diffuse*(1.4+fire*2.6)+vec3(.98,.52,.16)*pow(fire,5.);
      diffuseColor.rgb=mix(mix(diffuse,smoke,.53)*edge,core,heat*fire);
      diffuseColor.a*=smoothstep(0.,.83,density);
    `);
  };
  const blastPool = { lance: [], cloud: [], add: [], addBoth: [], plain: [] };
  function blastMesh(look, geo, color, op, x, y, z) {
    let m = blastPool[look].pop();
    if (!m) { m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...BLAST_LOOK[look] })); m.userData.look = look; scene.add(m); }
    m.geometry = geo; m.material.color.setHex(color); m.material.opacity = op;
    m.position.set(x, y, z); m.rotation.set(0, 0, 0); m.scale.setScalar(1); m.renderOrder = 0; m.visible = true; // rotation.set resets the quaternion too
    return m;
  }
  // one real light flashes with each blast; it is always in the scene (dark) so lighting it compiles nothing mid-fight
  const blastLight = gfxTier === 'low' ? null : new THREE.PointLight(0xffc070, 0, 20, 1.5);
  if (blastLight) scene.add(blastLight);
  const alien = alienEffects(scene, touch || gfxTier==='low', reduceMotion);
  const flames = createFire(scene, touch || gfxTier === 'low', reduceMotion);
  // ---- what a kill leaves behind, what a round makes where it lands, and what your own shield breaks into.
  // Gibs are pooled per enemy type (the colour is baked into the piece, so a type keeps its own pool) and come back
  // to it when they have settled; shards and rings are pooled the same way. Nothing here is left behind in a wave.
  const gibRoot = new THREE.Group(); scene.add(gibRoot);
  const gibs = [];
  const gibPool = new Map(); // enemy type -> spare chunks
  function spawnGibs(type, x, y, z) {
    const color = gibColor(type), n = reduceMotion ? 3 : touch ? 5 : 8, spin = reduceMotion ? 0 : 1;
    let pool = gibPool.get(type);
    if (!pool) { pool = []; gibPool.set(type, pool); }
    for (let i = 0; i < n; i++) {
      let m = pool.pop();
      if (!m) { m = makeGib(color, 0.14 + R() * 0.12, R() * 6); gibRoot.add(m); }
      const a = R() * Math.PI * 2, sp = 3 + R() * 4;
      m.visible = true; m.position.set(x + (R() - 0.5) * 0.5, y + R() * 0.7, z + (R() - 0.5) * 0.5);
      m.rotation.set(R() * 3, R() * 3, R() * 3); m.scale.setScalar(1);
      gibs.push({ m, pool, vx: Math.cos(a) * sp, vy: 2 + R() * 4, vz: Math.sin(a) * sp, sx: (R() - 0.5) * 14 * spin, sy: (R() - 0.5) * 14 * spin, sz: (R() - 0.5) * 14 * spin, life: 4, bounced: false });
    }
  }
  function tickGibs(dt) {
    for (let i = gibs.length - 1; i >= 0; i--) {
      const g = gibs[i];
      g.life -= dt;
      if (g.life <= 0) { g.m.visible = false; g.pool.push(g.m); gibs.splice(i, 1); continue; }
      g.vy -= 16 * dt;
      g.m.position.x += g.vx * dt; g.m.position.y += g.vy * dt; g.m.position.z += g.vz * dt;
      g.m.rotation.x += g.sx * dt; g.m.rotation.y += g.sy * dt; g.m.rotation.z += g.sz * dt;
      const gy = terrain(g.m.position.x, g.m.position.z);
      if (g.m.position.y <= gy + 0.06) { // it lands, bounces once and then stays where it fell
        g.m.position.y = gy + 0.06;
        if (!g.bounced) { g.bounced = true; g.vy = -g.vy * 0.35; g.vx *= 0.6; g.vz *= 0.6; g.sx *= 0.4; g.sy *= 0.4; g.sz *= 0.4; }
        else { g.vy = 0; g.vx *= 0.9; g.vz *= 0.9; }
      }
      g.m.scale.setScalar(Math.min(1, g.life / 0.7) ** 2); // the last of it shrinks away instead of popping
    }
  }
  // your own shield breaking: shards of it off you, and a bright ring where it was
  const shardRoot = new THREE.Group(); scene.add(shardRoot);
  const shards = [], shardPool = [], shardGeo = new THREE.BoxGeometry(0.035, 0.34, 0.035);
  const SHIELD_COL = [0.12, 0.78, 0.75]; // the teal of the HUD's shield bar
  function shatterShield() {
    const n = reduceMotion ? 5 : 12, spin = reduceMotion ? 0 : 1;
    for (let i = 0; i < n; i++) {
      let m = shardPool.pop();
      if (!m) { m = new THREE.Mesh(shardGeo, new THREE.MeshBasicMaterial({ color: hexOf(SHIELD_COL), transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); shardRoot.add(m); }
      const a = R() * Math.PI * 2, e = (R() - 0.5) * 1.5, sp = 4 + R() * 6;
      m.visible = true; m.position.set(pos.x, pos.y + 1.2, pos.z); m.rotation.set(R() * 3, R() * 3, R() * 3); m.material.opacity = 0.9;
      shards.push({ m, vx: Math.cos(a) * Math.cos(e) * sp, vy: Math.sin(e) * sp + 3, vz: Math.sin(a) * Math.cos(e) * sp, sx: (R() - 0.5) * 30 * spin, sy: (R() - 0.5) * 30 * spin, sz: (R() - 0.5) * 30 * spin, life: 0.55 });
    }
    const rg = blastMesh('addBoth', ringGeo, hexOf(SHIELD_COL), 0.9, pos.x, pos.y + 1.2, pos.z); rg.quaternion.copy(camera.quaternion);
    blasts.push({ m: rg, life: 0.35, dur: 0.35, big: 2.2, op: 0.9 });
  }
  function tickShards(dt) {
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i];
      s.life -= dt;
      if (s.life <= 0) { s.m.visible = false; shardPool.push(s.m); shards.splice(i, 1); continue; }
      s.vy -= 9 * dt;
      s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt; s.m.position.z += s.vz * dt;
      s.m.rotation.x += s.sx * dt; s.m.rotation.y += s.sy * dt; s.m.rotation.z += s.sz * dt;
      s.m.material.opacity = 0.9 * (s.life / 0.55);
    }
  }
  // a round that lands: a hot flash, a few sparks and a thin ring, in the colour of whatever it hit
  const AXIS_Z = new THREE.Vector3(0, 0, 1);
  function plasmaBurst(x, y, z, color, dir, size = 1) {
    const fl = blastMesh('add', flashGeo, color, 1, x, y, z); fl.rotation.set(R() * 3, R() * 3, R() * 3);
    blasts.push({ m: fl, life: 0.14, dur: 0.14, big: 1.5 * size, op: 0.95, ease: true });
    if (!reduceMotion) { // the ring races out along the shot; without motion it stays a flash
      const rg = blastMesh('addBoth', ringGeo, color, 0.7, x, y, z);
      if (dir) rg.quaternion.setFromUnitVectors(AXIS_Z, new THREE.Vector3(dir.x, dir.y, dir.z).normalize());
      blasts.push({ m: rg, life: 0.3, dur: 0.3, big: 2.4 * size, op: 0.7 });
    }
    emit(x, y, z, reduceMotion ? 3 : 8, [[1, 0.95, 0.75], [1, 0.78, 0.35]], { speed: 9, up: 2.5, life: 0.35, g: 12, drag: 2.4, look: 'spark' });
  }
  // a round into the creek: a ring on the water, a spout of drops that falls back, a breath of mist. size 1 is a rifle
  // round; every shotgun pellet throws its own, so a blast of buckshot spreads a patch of them
  function splash(w, size = 1) {
    if (!near(w.x, w.z, 70)) return;
    if(winter) {
      emit(w.x,w.y+.06,w.z,reduceMotion?3:12,[[.75,.88,1],[1,1,1]],{speed:2,up:3,life:.65,g:10});
      return;
    }
    world.disturb(w.x,w.z,size);
    const few = (touch ? 0.6 : 1) * (reduceMotion ? 0.5 : 1);
    emit(w.x, w.y + 0.05, w.z, Math.max(4, Math.round(20 * size * few)), WATER, { speed: 1.2 * size, up: 4.5 + 2.6 * size, life: 0.85, g: 12, drag: 0.6, look: 'spark' }); // the spout
    emit(w.x, w.y + 0.05, w.z, Math.max(3, Math.round(10 * size * few)), WATER, { speed: 3.2 * size, up: 1.6, life: 0.5, g: 12, drag: 1, look: 'spark' }); // the crown
    emit(w.x, w.y + 0.15, w.z, Math.max(2, Math.round(6 * size * few)), MIST, { speed: 1.1 * size, up: 1.6 * size, life: 1.1, g: -0.1, drag: 1.4, look: 'puff' });
    const rg = blastMesh('plain', rippleGeo, 0xf2fdff, 0.85, w.x, w.y + 0.1, w.z); rg.rotation.x = -Math.PI / 2;
    blasts.push({ m: rg, life: 0.8, dur: 0.8, big: 2.2 * size, op: 0.85, s0: 0.15 * size });
    if (near(w.x, w.z, 35)) sfx('waterSplash', panTo(w.x, w.z), Math.min(1, 0.35 * size) * volTo(w.x, w.z, 35));
  }
  // a blast in or over the creek: a white column of water that rains back down, a skirt of spray, rings racing out.
  // Under the surface (a grenade resting on the bed) it is bigger: the water takes the whole blast.
  function waterBlast(x, wy, z, p = 1, under = false) {
    world.disturb(x,z,p*2);
    const k = (under ? 1.25 : 0.8) * p, few = (touch ? 0.6 : 1) * k;
    emit(x, wy + 0.1, z, Math.round(70 * few), WATER, { speed: 2.2 * k, up: 13 * k, life: 1.9, g: 13, drag: 0.35, look: 'spark' }); // the column
    emit(x, wy + 0.3, z, Math.round(32 * few), MIST, { speed: 1.7, up: 9 * k, life: 1.7, g: 6, drag: 0.6, look: 'puff' }); // its white body
    emit(x, wy + 0.1, z, Math.round(40 * few), WATER, { speed: 7.5 * k, up: 4.5 * k, life: 1.2, g: 12, drag: 0.8, look: 'spark' }); // the skirt
    emit(x, wy + 0.3, z, Math.round(16 * few), MIST, { speed: 2.6 * k, up: 3 * k, life: 2.4, g: -0.5, drag: 1.2, look: 'puff' }); // mist that hangs
    for (const [life, big, op] of [[0.9, 4.5 * k, 0.8], [1.6, 7 * k, 0.5]]) {
      const rg = blastMesh('plain', rippleGeo, 0xeefcff, op, x, wy + 0.1, z); rg.rotation.x = -Math.PI / 2;
      blasts.push({ m: rg, life, dur: life, big: big / life, op, s0: 0.4 });
    }
    if (near(x, z, 60)) sfx('waterSplash', panTo(x, z), volTo(x, z, 60));
  }
  // the enemy a round landed on: its colour, if it is still standing there
  function foeNear(x, y, z) {
    let best = null, bd = 2.4;
    for (const e of ents.en.values()) { const c = e.to; if (!c) continue; const d = Math.hypot(c.x - x, c.y + 1 - y, c.z - z); if (d < bd) { bd = d; best = e; } }
    return best;
  }

  const audio = (() => { try { return createAudio(); } catch { return null; } })();
  if (audio) { audio.season(false,true); audio.setMuted(muted); audio.setMusicLevel(musicLevel); }
  const SFX_COOL = { boom: 45, die: 40, chime: 40, bounce: 40, mariachiNote: 45, bolt: 40, throw: 40, whoosh: 40, smack: 40, slam: 45, slash: 40, mazoHit: 40, crystalHit: 45 };
  const sfxAtMs = Object.create(null);
  const sfx = (name, ...a) => {
    if (!audio || muted) return;
    const cool = SFX_COOL[name];
    if (cool) { const now = performance.now(); if (now - (sfxAtMs[name] || 0) < cool) return; sfxAtMs[name] = now; }
    try { audio[name](...a); } catch { /* sound is optional */ }
  };
  let remoteScuffAt = 0;
  const allowRemoteScuff = () => { const now = performance.now(); if (now - remoteScuffAt < 35 || blasts.length >= 36) return false; remoteScuffAt = now; return true; };
  const near = (x, z, r = 28) => Math.hypot(x - pos.x, z - pos.z) < r;
  const panTo = (x, z) => L.hitRelative(pos.x, pos.z, yaw, x, z).pan;
  const volTo = (x, z, r = 45) => Math.max(0.15, 1 - Math.hypot(x - pos.x, z - pos.z) / r);

  // Positional cues take their own arguments first, then pan and gain.
  const sfxAt = (name, x, z, range, ...args) => {
    if (!audio || muted) return;
    const distance = Math.hypot(x - pos.x, z - pos.z);
    if (distance < range) sfx(name, ...args, panTo(x, z), Math.max(0.15, 1 - distance / range));
  };

  const enemyCue = (type, x, z, range, classic, ...args) => {
    if (winter) sfxAt('winterAttack',x,z,range,type);
    else sfxAt(classic,x,z,range,...args);
  };

  // ---- local state
  let mode = 'loading', t = 0, raf = 0, last = performance.now(), frames = 0, fps = 60, fpsT = 0, fpsN = 0;
  let stepLift = 0;
  let P = L.createPlayer(), pos = { x: 0, y: 2, z: 0 }, vy = 0, onGround = true, inJet = false, yaw = 0, pitch = 0;
  let banner = { text: '', en: null, sub: '', subEn: null, until: 0, big: false }, bannerQ = [], medal = { text: '', en: null, until: 0 }, ammoToast = { n: 0, until: 0 }, shake = 0, vmKick = 0, swing = -1, hurtFlash = 0, shieldFlash = 0, shieldPop = 0, alarmT = 0, bob = 0, stepDist = 0.65, emptyT = 0, hitMark = 0, headMark = 0, barrelSpin = 0;
  const atk = { kind: 'bash', t: -1, dur: L.ATTACKS.bash.dur, combo: 0, lastAt: -9 };
  const dmgHits = [];
  // the gun in your hands: a swap drops the old one out of view first, then brings the new one up
  let vmLast = null, swapFrom = null, swapK = 1;
  const beginSwap = () => { if (reduceMotion) { swapFrom = null; swapK = 1; return; } swapFrom = vmLast || P.current; swapK = 0; };
  // ---- the announcer. A banner carries its English too: the room reads it back for the tooltip.
  // Big lines (a wave, the truck, the bull) hold the banner until they are read; small ones (a pickup, a wrong
  // turn) never push a big line off, they wait their turn. A big line cuts in front of a small one.
  const showBanner = (b) => { banner = { text: b.text, en: b.en ?? TR(b.text), sub: b.sub || '', subEn: b.sub ? (b.subEn ?? TR(b.sub)) : null, until: t + b.dur, big: !!b.big }; };
  const announce = (b) => {
    if (!b.text) { banner = { text: '', en: null, sub: '', subEn: null, until: 0, big: false }; bannerQ.length = 0; return; }
    const live = !!banner.text && t < banner.until;
    if (b.big) { if (live && banner.big) { if (bannerQ.length < 3) bannerQ.push(b); } else { bannerQ.length = 0; showBanner(b); } }
    else if (live && banner.big) { if (bannerQ.length < 3) bannerQ.push(b); }
    else showBanner(b);
  };
  const say = (text, until, en) => announce({ text, en, dur: Math.max(0.5, until - t) });
  const big = (text, dur, en, sub, subEn) => announce({ text, en, sub, subEn, dur, big: true });
  // the announcer's medals, in our own words: a second and a third kill in a hurry, then it is just a tanda
  let runN = 0, runAt = -9;
  const medalSay = (text, dur, en) => { medal = { text, en: en ?? TR(text), until: t + dur }; };
  const medalFor = () => { runN = t - runAt < 3.2 ? runN + 1 : 1; runAt = t; if (runN >= 2) sfx('medal', runN); if (runN === 2) medalSay('¡DOBLE!', 1.6); else if (runN === 3) medalSay('¡TRIPLE!', 1.6); else if (runN > 3) medalSay('¡TANDA!', 1.6); };
  // Right mouse held: the sniper looks down its scope; the burst rifle uses a clean 2x optic; other guns raise slightly.
  const zoomOf = (id) => { const w = L.WEAPONS[id]; return w?.zoom || (w && w.kind !== 'melee' ? 1.35 : 0); };
  const scopeKind = () => { if (!zoom) return null; const w = L.WEAPONS[P.current]; if (!w?.zoom) return null; return (w.scope === 'optic' || w.zoom < 3) ? 'optic' : 'sniper'; };
  const scoped = () => !!scopeKind();
  let aimK = 0; // 0..1: how far the gun has come up
  let overview = false, autopilot = null, zoom = false, charging = null, burstQ = 0, burstT = 0, lunge = null, nadeKind = 'frag', wvSeen = -1, nightK = 0, engineT = 0, actTap = false;
  let restAt = 0; // when the trigger was last down (touch: the gun reloads itself after a rest)
  let gunBase = 0;
  let veh = null; // the jeep, while you drive it: { x, y, z, yaw, spd }
  const spent = { frag: 0, sticky: 0 };
  const input = { keys: new Set(), fire: false, fireHeld: false, act: false, look: [0, 0], stick: [0, 0], edges: new Set() };

  // ---- the shared world as the server last told us
  let rechargeUntil = 0;
  let snap = null, me = null, myId = null, joined = false, joining = false, roaming = false, lastAg = null, prevSt = null, shieldWasLow = false;
  let pending = [], sendT = 0, status = 'connecting', infoKey = '';
  // the town's locals: street dogs (fewer on phones; the stuck pair always) and the elote man with his cart
  const nFree = Math.min(DOG_PLANS.length, touch ? DOG_COUNT.phone : DOG_COUNT.free);
  const dogs = [...Array.from({ length: nFree }, (_, i) => ({ i, m: makeDog(i) })), { i: DOG_PLANS.length, m: makeDog(4), pair: 'a' }, { i: DOG_PLANS.length + 1, m: makeDog(5), pair: 'b' }];
  for (const d of dogs) scene.add(d.m.root);
  let dogT = 0, barkT = 3;
  const cart = makeEloteCart(); cart.root.position.set(ELOTE.x, terrain(ELOTE.x, ELOTE.z), ELOTE.z); cart.root.rotation.y = ELOTE.yaw; scene.add(cart.root);
  const eloteBubbles = ELOTE_LINES.map((l) => { const b = makeBubble(l, { w: 2.3 }); b.position.set(0, 2.75, 0.75); b.visible = false; cart.root.add(b); return b; });
  let eloteBubblesEn = null;
  function syncEloteBubbles() {
    if (englishOn && !eloteBubblesEn) {
      eloteBubblesEn = ELOTE_LINES.map((l) => { const b = makeBubble(TR(l) || l, { w: 2.4 }); b.position.set(0, 2.75, 0.75); b.visible = false; cart.root.add(b); return b; });
    }
    eloteBubbles.forEach((b, i) => { b.visible = !englishOn && i === eloteSay; });
    if (eloteBubblesEn) eloteBubblesEn.forEach((b, i) => { b.visible = englishOn && i === eloteSay; });
  }
  let eloteSay = -1, steamT = 0, spillT = 0;
  let floodAt = 0, orbitalAt = 0, abuelaBy = null, draftT = 0, roared = false, heardSurge = false, keypad = null; // La Presa's secrets: flood & orbital clocks, LA ABUELA, the keypad when it is up
  let chileMesh = null, chilePower = null, earSteam = 0, schnuttinUntil = 0, mazoOn = false;
  const horses = [];
  let riverT = 0, worldMazo = new Map();
  const mazoVm = makeFiestaMallet(); mazoVm.scale.setScalar(0.5); mazoVm.position.set(0.28, -0.35, -0.55); mazoVm.rotation.set(0.4, 0.15, 0.5); mazoVm.visible = false; vmRig.add(mazoVm);
  const myPower = () => me?.pw || null;
  const powerOf = (id) => (snap?.pw || []).find((r) => r[0] === id)?.[1] || null;
  const shouts = []; // ¡ÁGUILA! bubbles riding on the enemy that shouted
  const rings = []; // landing marks on the ground
  let serverT = 0, serverAt = 0;
  const ents = { en: new Map(), pl: new Map(), pj: new Map(), gr: new Map(), pk: new Map(), pr: new Map(), br: new Map(), sa: new Map(), acid: new Map(), eq: new Map() };
  const firstBarrel = makeBarrel();
  const deckBarrels = FORT_BARRELS.map((b,i) => { const m = i ? makeBarrel(firstBarrel) : firstBarrel; m.position.set(b.x, b.y + 0.42, b.z); scene.add(m); return m; });
  const fixedChiles = Object.entries(L.FIXED_CHILES).map(([key, id]) => {
    const spot = key === 'cm' ? CAMO_SPOT : OVERSHIELD_SPOT;
    const item = makeChile(id);
    item.position.set(spot.x, groundAt(spot.x, spot.z, 50), spot.z);
    item.visible = false;
    scene.add(item);
    return { key, item };
  });
  const dying = [];
  const sender = inputSender();
  const truck = makeTruck(rich,ultra); truck.root.visible = false; scene.add(truck.root);
  let train;
  const trains=new Map();
  let cabooseArt;
  const cargoArt=new Map();
  function preloadCargo(){
    for(const kind of FREIGHT_KINDS){
      if(!cargoArt.has(kind)) cargoArt.set(kind,loadFreight(kind).catch(()=>null));
    }
  }
  let truckObj = null, truckGun = null, truckGunIdx = -1, truckStart = null, truckWas = null, onTruck = false, boarding = false; // truckStart: the match time its clock read 0
  const pots = pottery(scene,world.lighting,(x,y,z)=>{
    sfxAt('potBreak', x, z, 36);
    if (!reduceMotion) emit(x,y,z,9,[[.7,.18,.04],[.06,.55,.48],[.98,.53,.14]],{speed:2,up:2.6,life:.52,g:8});
  });
  const tracks = reduceMotion || gfxTier === 'low' ? null : tyrePrints(scene);
  const wheelSplash = (p) => {
    if (near(p.x, p.z, 32)) sfx('waterSplash', panTo(p.x, p.z), 0.55 * volTo(p.x, p.z, 32));
  };
  const wheelContact = (p,yaw,wet,y) => {
    if (wet) emit(p.x,y+.05,p.z,2,BLUE,{speed:1.7,up:2.4,life:.48,g:6});
    else {
      if(!winter) tracks?.add(p,yaw);
      if (rich && near(p.x,p.z,34)) emit(p.x,p.y+.13,p.z,2,DUST,{look:'puff',speed:1.3,up:1.2,life:1.15,g:.3,size:1.6});
      emit(p.x,p.y+.09,p.z,1,DUST,{speed:1,up:1,life:.7,g:1});
    }
  };
  const jeep = makeJeep(rich,ultra); jeep.root.visible = false; scene.add(jeep.root);
  const damagePaint = rich ? [vehicleFinish(jeep.root), vehicleFinish(truck.root)] : [];
  if (ultra) for (const v of [jeep,truck]) physicalKit(v.root,surfaces,'vehicle');
  let jeepObj = null, localDriver = null;
  // NORTE VS SUR puts two Toros out: `jeep`/`jeepObj` is the one you're in (or the first), the rest borrow spare bodies
  const toroObjs = new Map(), extraJeeps = new Map(), jeepPool = [];
  const toroMesh = (id) => (jeepObj && (id == null || id === jeepObj.id) ? jeep : extraJeeps.get(id) || jeep);
  const toroNow = (id, now) => (jeepObj && (!id || id === jeepObj.id) ? jeepNow(now) : toroObjs.has(id) ? cur(toroObjs.get(id), now) : jeepNow(now));

  // Never hold the lobby or a live match for the art download. Keep actors
  // already mid-action on their original rigs until the next spawn.
  Promise.all([costumes,art]).then(([loaded,library]) => {
    if (library) {
      if (!disposed) {
        fitArms(vm,library);
        fitScenery(world,library);
      }
      for (const g of Object.values(library)) g.dispose();
    }
    if (!loaded) return;
    if (disposed) { disposeCast(loaded); return; }
    cast = loaded;
    if (cast.sol) fitSunCrest(vm, cast.sol);
    if (cast.player.sculpted) cast.player.weaponKit=vm;
    pvLook = null;
    setPreview(previewOutfit);
    for (const d of dogs) {
      const old = d.m;
      d.m = makeDog(d.pair ? (d.pair === 'a' ? 4 : 5) : d.i, cast);
      outfit(d.m.root,'dog',winter);
      d.m.phase = old.phase;
      scene.remove(old.root);
      disposeTree(old.root);
      scene.add(d.m.root);
    }
    if (cast.troca) fitTrim(truck, cast.troca);
    if (cast.toro) { fitTrim(jeep, cast.toro); for (const m of [...jeepPool, ...extraJeeps.values()]) fitTrim(m, cast.toro); }
    if (cast.elote) fitTrim(cart, cast.elote);
  });
  // where things are between updates (smooth.js): drawn a tick and a half in the past, sliding between the positions the
  // server sent. `to` and `from` are the two newest of those.
  const LAG = 1.5 / L.MATCH.tickHz, COAST = 1 / L.MATCH.tickHz;
  const clockSeen = []; let clockOff = Infinity, drawOff = Infinity; // our clock minus the match clock: best estimate, and the eased one we draw by
  const lerpTo = (o, x, y, z, yw, st) => { const b = pushSample(o.buf || (o.buf = []), st, x, y, z, yw); o.to = b[b.length - 1]; o.from = b[b.length - 2] || o.to; o.dur = Math.max(1, (o.to.t - o.from.t) * 1000); };
  const cur = (o, now, lag = LAG) => sampleAt(o.buf, now / 1000 - drawOff - lag, COAST);
  const seatAt = (j, seat) => { const fx = -Math.sin(j.yaw), fz = -Math.cos(j.yaw), rx = Math.cos(j.yaw), rz = -Math.sin(j.yaw); return seat === 'd' ? { x: j.x + fx * 0.25 - rx * 0.45, y: j.y - 0.25, z: j.z + fz * 0.25 - rz * 0.45 } : (seat === 'p' || seat === 3) ? { x: j.x + fx * 0.25 + rx * 0.45, y: j.y + 0.15, z: j.z + fz * 0.25 + rz * 0.45 } : { x: j.x - fx * 1.15, y: j.y + 0.85, z: j.z - fz * 1.15 }; };
  const jeepNow = (now) => (veh ? veh : jeepObj ? cur(jeepObj, now) : null);
  let cartYaw = null, lastJoint = -1;
  const cartNow = now => {
    const [d, dir, at] = snap.cart;
    return dir && Number.isFinite(drawOff) ? cartDistance(dir, now/1000-drawOff-at) : d;
  };
  // the truck right now (not a tick and a half ago like the rest): solid, so you bump into what you see
  const truckTime = now => truckStart !== null && Number.isFinite(drawOff) ? now / 1000 - drawOff - truckStart : null;
  const truckNow = now => {
    const time=truckTime(now);
    return truckObj && time!==null ? truckBody(truckAt(time,!!truckObj.plan,truckObj.plan ?? undefined)) : null;
  };

  const padTags = new Map(); // PvP: a countdown over an empty pad near you
  function onSnap(msg) {
    const s = msg.s, now = performance.now();
    if (!snap || !!s.winter !== winter || (s.ph==='idle') !== (snap.ph==='idle')) {
      audio?.season(!!s.winter,s.ph==='idle');
    }
    if (!!s.winter !== winter) {
      winter = !!s.winter;
      setPreview(previewOutfit);
      if (localDriver) {
        jeep.root.remove(localDriver.root);
        disposeTree(localDriver.root);
        localDriver = null;
      }
      NAME=winter?holidayNamesEs:CLASSIC;
      if (winter && !winterLoad) {
        winterLoad = loadWinterCast().then(library => {
          if (disposed) return disposeCast(library);
          winterCast = library;
          if (winter) replaceCast(library);
        }).catch(error => console.warn('Winter cast unavailable', error));
      } else if (winterCast) replaceCast(winter ? winterCast : cast);
      NAME_EN=winter?holidayNames:CLASSIC_EN;
      underwaterFog.color.setHex(winter?0xb1cee7:0x145668);
      if (winter) festival ??= winterScene(scene,world,picadoSpans(),gfx0.phoneDogs,reduceMotion,englishOn);
      for (const m of [jeep,...extraJeeps.values(),...jeepPool]) outfit(m.root,'jeep',winter);
      train?.setActive(false);
      train=trains.get(winter);
      for (const d of dogs) outfit(d.m.root,'dog',winter);
      slide.x=slide.z=0;
    }
    if (winter || festival?.active) festival.sync(s,s.trackReset,camera.position);
    if ((s.ph === 'lobby') !== (snap?.ph === 'lobby')) {
      if (snap?.ph==='lobby') {
        closeKeypad();
        banner.until=0; bannerQ.length=0;
      }
      world.traces?.clear();
      world.brush?.clear();
      scars.clear();
      for (const scorch of damagePaint) scorch.clear();
    }
    clockOff = clockOffset(clockSeen, now / 1000 - s.t);
    const previousFloodAge = snap?.sc?.[3] ?? -1;
    const wasMounted = me?.seat === 'm';
    const wasGunner = me?.seat === 'g';
    me = msg.me; myId = me.id; snap = s;
    // One local crackle at most per snapshot, even across a whole trail.
    if (s.fires?.length && mode === 'playing' && Math.random() < .42) {
      let closest, distance = 14;
      for (const patch of s.fires) {
        const d = Math.hypot(pos.x-patch[0],pos.y-patch[1],pos.z-patch[2]);
        if (d < distance) { distance = d; closest = patch; }
      }
      if (closest) sfx('crackle', 1-distance/14, panTo(closest[0],closest[2]));
    }
    if (me.seat === 'g' && !wasGunner && s.jp) {
      yaw = gunBase = s.js?.find(q=>q[0]===me.jid)?.[4] ?? s.jp[3]; pitch = 0; zoom = false; charging = null; burstQ = 0;
    }
    if (me.look) vm.wearPoncho(Number(me.look[0]));
    if (me.seat === 'm' && !wasMounted) {
      yaw = MINIGUN.yaw; pitch = -.4; zoom = false; aimK = 0;
      input.look[0] = input.look[1] = 0;
    }
    // enemies
    const seen = new Set();
    for (const r of s.en) {
      const [id, ti, x, y, z, yw, hp, st, flash, haste, extra = 0] = r; seen.add(id);
      let e = ents.en.get(id);
      const type = TYPES[ti], lift = L.ENEMIES[type]?.float || 0;
      if (!e) {
        const m = dress(makeEnemy(type, R, winter && winterCast ? winterCast : cast)); m.root.position.set(x, y + lift, z); m.root.rotation.y = yw; scene.add(m.root);
        e = { id, type, m, phase: R() * 6, seed: R() * 10, jt: 0, atkT: 0, shotT: 0, prevSt: 'walk' }; ents.en.set(id, e);
        if (mode !== 'loading') emit(x, y + 0.8, z, 20, L.FOLKLORE.includes(type) || type === 'chupacabra' ? SMOKE : MARIGOLD, { speed: 3, up: 3, life: 1.2, g: 4 });
      }
      lerpTo(e, x, y + lift, z, yw, s.t); e.hp = hp; e.st = ST[st] || 'walk'; if (flash) e.flash = 1; e.haste = haste; e.extra = extra; e.needles = r[11] || 0;
    }
    for (const [id, e] of ents.en) if (!seen.has(id)) { ents.en.delete(id); if (tabHidden()) { scene.remove(e.m.root); disposeTree(e.m.root); continue; } const c = cur(e, now); const { root } = e.m;
      const vx=e.hitX || Math.sin(c.yaw), vz=e.hitZ || Math.cos(c.yaw);
      if (e.m.bar) e.m.bar.visible=false;
      const kill = !reduceMotion && s.ev?.find(k => k[0] === 'k' && k[1] === id && k[7] === 'pilar' && k.length >= 10);
      const wash = !reduceMotion && s.ev?.find(k => k[0] === 'wash' && k[1] === id);
      let launch;
      if (wash) {
        const dir={x:0,y:0,z:1};
        launch={vx:0,vz:13,vy:6,spin:6,
          limit:Math.max(0,wallDist({x:c.x,y:c.y+1,z:c.z},dir,13,true)-.4)};
      } else if (kill) {
        const dx=kill[3]-kill[8], dz=kill[5]-kill[9];
        const angle=Math.hypot(dx,dz)<.1 ? R()*Math.PI*2 : Math.atan2(dz,dx);
        const speed=8+R()*6;
        const dir={x:Math.cos(angle),y:0,z:Math.sin(angle)};
        launch={vx:dir.x*speed,vz:dir.z*speed,vy:11+R()*5,spin:(R()-.5)*11,
          limit:Math.max(0,wallDist({x:c.x,y:c.y+1,z:c.z},dir,28,true)-.45)};
      }
      dying.push({m:e.m,launch,age:0,duration:reduceMotion ? .25 : launch ? 2.2 : .61,x:c.x,y:c.y,z:c.z,
        vx:vx*.42,vz:vz*.42,tilt:root.rotation.x,scale:root.scale.x,roll:(e.hitTw||.11)*2,
        sign:vx*Math.sin(c.yaw)+vz*Math.cos(c.yaw)>0 ? 1 : -1});
    }
    // Remote players. The local chase-camera model rides on the cart.
    const seenP = new Set();
    for (const r of s.pl) {
      const [id, name, x, y, z, yw, pt, flags, , , , , , , color, bleed, wIdx = 0, seat, , look, , team = -1, , , , jid = 0] = r;
      if (id === myId || (flags & 8)) continue; seenP.add(id);
      let p = ents.pl.get(id);
      if (p && (p.winter !== winter || p.look !== look || p.color !== color || (cast.player && !p.m.mesh))) { scene.remove(p.m.root); disposeTree(p.m.root); ents.pl.delete(id); p = null; }
      if (!p) { const m = dress(makePlayerModel(color, name, lookArr(look), cast, rich, winter)); m.root.position.set(x, y, z); scene.add(m.root); p = { id, name, m, phase: 0, color, look, winter, wIdx: -1, recoil: 0, swingT: 0, swingKind: 'bash', throwT: 0 }; ents.pl.set(id, p); }
      if (p.wIdx !== wIdx && p.m.gunMount) {
        p.draw=p.wIdx<0 ? 0 : 1;
        p.reload=0;
        p.m.gunMount.clear();
        p.m.gunMount.add(makeThirdPersonGun(WIDS[wIdx] || 'rifle',cast.player?.weaponKit));
        p.wIdx=wIdx;
      }
      lerpTo(p, x, y, z, yw, s.t); p.flags = flags; p.needles = r[26] || 0; p.pitch = pt; p.bleed = bleed; p.seat = seat; p.team = team; p.jid = jid;
    }
    for (const [id, p] of ents.pl) if (!seenP.has(id)) { scene.remove(p.m.root); disposeTree(p.m.root); if (p.ring) { scene.remove(p.ring); disposeTree(p.ring); } ents.pl.delete(id); }
    // notes, grenades, rockets and needles, pickups
    syncSimple(ents.pj, s.pj, (kind) => shapeOf(`pj${winter}_${kind}`, () => winter ? ornament(kind) : makeEnemyShot(kind)), s.t);
    syncSimple(ents.gr, (s.gr || []).map((g) => [g[0], g[1], g[2], g[3], g[4]]), (kind) => { if(winter) return shapeOf('bauble'+kind,()=>ornament(kind+4)); if (kind === 1) return shapeOf('sticky', makeSticky); const c = Math.floor(R() * PICADO.length); return shapeOf(`pinata${c}`, () => makePinata(PICADO[c])); }, s.t);
    const seenPr = new Set();
    for (const [id, kind, x, y, z, vx = 0, vy = 0, vz = 0] of s.pr || []) {
      seenPr.add(id); let o = ents.pr.get(id);
      if (!o) {
        const mesh = kind === 0 ? shapeOf('rocket', makeRocket)
          : kind === 2 ? shapeOf('plasma_orb', () => makePlasmaOrb(0x7dff5a, 0.24))
            : kind === 3 ? shapeOf('grenade_shot', () => makeGrenadeRound(0xff7b24))
              : kind === 4 ? shapeOf('fuel_rod', () => makePlasmaOrb(0x8cff3a, 0.22))
                : kind === 5 ? shapeOf('bolt_orange', () => makeBoltProj(0xff9a3c))
                  : kind === 6 ? shapeOf('bolt_cyan', () => makeBoltProj(0x45d9ff))
                    : shapeOf('needle', makeNeedle);
        o = { m: mesh, kind, vx, vy, vz, at: now };
        o.m.position.set(x, y, z);
        if (Math.hypot(vx, vy, vz) > 0.01) o.m.lookAt(x - vx, y - vy, z - vz);
        scene.add(o.m); ents.pr.set(id, o);
      }
      o.vx = vx; o.vy = vy; o.vz = vz; o.at = now;
      lerpTo(o, x, y, z, 0, s.t);
    }
    for (const [id, o] of ents.pr) if (!seenPr.has(id)) { scene.remove(o.m); disposeTree(o.m); ents.pr.delete(id); }
    const seenK = new Set();
    for (const [n, kind, x, y, z, w, rack] of s.pk) {
      const id = rack ? `r${n}` : n; seenK.add(id); if (ents.pk.has(id)) continue; // a gun moving to the rack comes back under a new key
      const m = kind === 'weapon' ? makePickup(kind, w) : kind === 'equip' ? shapeOf(`pkeq_${w}`, () => makePickup('equip', w)) : shapeOf(`pk${kind}`, () => makePickup(kind));
      // Fixed PvP guns have negative IDs. Float them broadside below eye
      // level so walking over one never puts the barrel through the camera.
      const fixed = kind === 'weapon' && n < 0;
      if (fixed) m.children[0]?.rotation.set(0, 0, 0);
      if (rack) { m.children[0]?.rotation.set(Math.PI / 2, 0, 0); m.rotation.y = Math.PI / 2; } // stood up on its hook, side on to the room
      m.position.set(x, y + 0.1, z); scene.add(m);
      ents.pk.set(id, { m, y: fixed ? y + .38 : rack ? y + .9 : y, flat: kind === 'weapon' && !fixed });
    }
    for (const [id, k] of ents.pk) if (!seenK.has(id)) { scene.remove(k.m); disposeTree(k.m); ents.pk.delete(id); }
    const seenPad = new Set();
    if (s.ph === 'pvp') for (const [i, secs, y = 0] of s.pd || []) {
      const d = L.PVP_PADS[i]; if (!d || !secs || !near(d.x, d.z, 12)) continue;
      seenPad.add(i);
      const text = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
      let o = padTags.get(i);
      if (o?.text !== text) {
        if (o) { scene.remove(o.b); o.b.material.map.dispose(); o.b.material.dispose(); }
        const b = makeBubble(text, { color: '#3a2a10', bg: '#ffe9b0', w: 1.1 }); b.position.set(d.x, y + 1.3, d.z); scene.add(b);
        padTags.set(i, o = { b, text });
      }
    }
    for (const [i, o] of padTags) if (!seenPad.has(i)) { scene.remove(o.b); o.b.material.map.dispose(); o.b.material.dispose(); padTags.delete(i); }
    const brData = s.br || [3], brMask = brData[0] ?? 3;
    deckBarrels.forEach((m, i) => { m.visible = !!(brMask & (1 << i)); });
    const seenB = new Set();
    for (const [id, x, y, z, dir] of brData.slice(1)) {
      seenB.add(id); let o = ents.br.get(id);
      if (!o) { o = { m: makeBarrel(firstBarrel), dir }; o.m.position.set(x, y + 0.42, z); scene.add(o.m); ents.br.set(id, o); }
      lerpTo(o, x, y + 0.42, z, 0, s.t); o.dir = dir;
    }
    for (const [id, o] of ents.br) if (!seenB.has(id)) { scene.remove(o.m); disposeTree(o.m); ents.br.delete(id); }
    const activeAcid = new Set();
    for (const [id,x,y,z,rem] of s.acid || []) {
      activeAcid.add(id);
      let m = ents.acid.get(id);
      if (!m) {
        m = makeAcidPool(id,x,y,z,L.WEAPONS.acido.poolRadius,waterAt);
        scene.add(m);
        ents.acid.set(id,m);
      }
      m.material.opacity = .94*Math.min(1,rem/.65);
    }
    for (const [id,m] of ents.acid) if (!activeAcid.has(id)) {
      scene.remove(m);
      disposeTree(m);
      ents.acid.delete(id);
    }
    const seenS = new Set();
    for (const [id, x, y, z, rem] of s.sa || []) {
      seenS.add(id); let o = ents.sa.get(id);
      if (!o) { o = { m: makeSalsaPuddle(L.SALSA.radius), rem }; o.m.position.set(x, y, z); scene.add(o.m); ents.sa.set(id, o); }
      o.rem = rem;
    }
    for (const [id, o] of ents.sa) if (!seenS.has(id)) { scene.remove(o.m); disposeTree(o.m); ents.sa.delete(id); }
    const seenEq = new Set();
    for (const [id, kind, x, y, z, rem] of s.eq || []) {
      seenEq.add(id); let o = ents.eq.get(id);
      if (!o) { o = { m: makeEquipField(kind, L.EQUIP[kind]?.radius || 3.8), kind, rem }; o.m.position.set(x, y, z); scene.add(o.m); ents.eq.set(id, o); }
      lerpTo(o, x, y, z, 0, s.t); o.rem = rem;
    }
    for (const [id, o] of ents.eq) if (!seenEq.has(id)) { scene.remove(o.m); disposeTree(o.m); ents.eq.delete(id); }
    syncChile(s);
    {
      if (Array.isArray(s.sc)) {
        const doors = s.doors || 0;
        for (const d of BLAST_DOORS) if (((doors ^ SECRET.doors) & d.bit) &&
            Math.hypot(pos.x-d.x,pos.y-d.floor,pos.z-d.z)<10) sfx('shutter',!!(doors & d.bit));
        SECRET.doors = doors;
        SECRET.crack = !!s.sc[0];
        SECRET.parked = s.cart && !s.cart[1] ? parkedCart(s.cart[0]) : null;
        // In PvP the age restarts even if we missed the ready snapshot between releases.
        const release = s.sc[3] >= 0 ? (s.sc[5] || 1) : 0;
        if (SECRET.flood !== release || (release && (!floodAt || s.sc[3] < previousFloodAge))) {
          floodAt = release ? performance.now() / 1000 - s.sc[3] : 0;
          roared = s.sc[3] > FLOOD.delay + 15;
          heardSurge = false;
          if (release && s.sc[3] < FLOOD.delay) sfx('siren');
          SECRET.flood = release;
        }
        abuelaBy = s.sc[4] || null;
        const orbOn = s.sc[6] !== undefined && s.sc[6] >= 0 ? 1 : 0;
        // The elapsed time is also sent to late joiners. The one-shot
        // orbital flag stays set for the match after the shutter reopens.
        const open = !orbOn || s.sc[6] >= ORBITAL.duration;
        if (open !== SECRET.radioOpen && inRadio(pos.x,pos.y,pos.z)) sfx('shutter',open);
        SECRET.radioOpen = open;
        if (!!SECRET.orbital !== !!orbOn || (orbOn && (!orbitalAt || s.sc[6] <= ORBITAL.duration+.6))) {
          orbitalAt = orbOn ? performance.now() / 1000 - s.sc[6] : 0;
          SECRET.orbital = orbOn;
        }
        if (typeof s.sc[7] === 'string') world.secrets?.setOrbitalCode?.(s.sc[7]);
      }
    }
    for (const {key,item} of fixedChiles) {
      item.visible = !!s[key] || !!s[key+'At'];
      if (Array.isArray(s[key])) item.position.fromArray(s[key]);
    }
    // the match clock (dogs and the elote man run off it, so everyone sees the same thing)
    serverT = s.t; serverAt = now;
    if (s.el !== undefined && s.el !== eloteSay) { eloteSay = s.el; syncEloteBubbles(); if (s.el >= 0) sfxAt('elote', ELOTE.x, ELOTE.z, 22, s.el); }
    // the supply truck
    if (s.tk) {
      const [x,z,yw,wi,stopped,elapsed,code,layout=null,supply]=s.tk;
      if (!truckObj) { truckObj = {}; truck.root.visible = true; }
      if(code!=null){
        if(!train){
          const model=holidayTrain(truck,winter);
          trains.set(winter,model);
          preloadCargo();
          for(const [kind,loaded] of cargoArt){
            loaded.then(art=>{ if(art && !disposed) model.fitFreight(kind,art); });
          }
          train=model;
          // Keep the playable fallback until the textured car is ready.
          cabooseArt ??= loadCaboose().catch(()=>null);
          cabooseArt.then(art=>{ if(art && !disposed) model.fitCaboose(art); });
        }
        if(truckObj.plan?.code!==code || truckObj.plan.freight!==layout){
          truckObj.plan=trainRun(code,layout);
          train.setActive(true);
        }
        train.load(layout,supply);
      } else {
        train?.setActive(false);
        truckObj.plan=null;
      }
      truck.show.visible=wi>=0;
      lerpTo(truckObj, x, truckGround(x, z), z, yw, s.t);
      const st = s.t - elapsed; if (truckStart === null || Math.abs(st - truckStart) > 0.05) truckStart = Number.isFinite(st) ? st : null;
      if (wi>=0 && wi !== truckGunIdx) { if (truckGun) truck.show.remove(truckGun); truckGun = makeWeaponDisplay(WIDS[wi],cast.player?.weaponKit); truck.show.add(truckGun); truckGunIdx = wi; }
      truckObj.stopped = !!stopped;
    } else if (truckObj) { truckObj = null; truckStart = null; onTruck = boarding = false; truckWas = null; truck.root.visible = false; }
    // El Toro: every one of them (s.js); the one you're in is the one your client predicts and rides
    const toroRows = s.js || (s.jp ? [[-1, ...s.jp]] : []), seenJ = new Set();
    for (const [id, x, y, z, yw, driver, gunner, ty, tp, passenger = null, hp = 100, team = -1, dead = 0, flats = 0, air = 0] of toroRows) {
      seenJ.add(id);
      let o = toroObjs.get(id); if (!o) { o = { id }; toroObjs.set(id, o); }
      lerpTo(o, x, y, z, yw, s.t); Object.assign(o, { driver, gunner, passenger, traverse: ty-yw, tp, hp, team, dead: !!dead, flats, air });
    }
    for (const id of [...toroObjs.keys()]) if (!seenJ.has(id)) toroObjs.delete(id);
    const pjid = msg.me?.jid && toroObjs.has(msg.me.jid) ? msg.me.jid : toroRows[0]?.[0];
    jeepObj = pjid !== undefined ? toroObjs.get(pjid) || null : null;
    jeep.root.visible = !!jeepObj;
    for (const [id, m] of extraJeeps) if (!toroObjs.has(id) || toroObjs.get(id) === jeepObj) { m.root.visible = false; jeepPool.push(m); extraJeeps.delete(id); }
    for (const [id, o] of toroObjs) if (o !== jeepObj && !extraJeeps.has(id)) {
      let m = jeepPool.pop();
      if (!m) { m = makeJeep(); outfit(m.root,'jeep',winter); if (cast.toro) fitTrim(m, cast.toro); scene.add(m.root); }
      m.root.visible = true; extraJeeps.set(id, m);
    }
    // you
    if (me.in) {
      const shCap = me.shMax || L.SHIELD.max, prevSh = P.shield;
      if (me.st !== 'alive' || me.sh < shCap - 5) {
        shieldWasLow = me.st === 'alive';
        rechargeUntil = 0;
      } else if (shieldWasLow && me.sh >= shCap - .5) {
        shieldWasLow = false;
        rechargeUntil = t + .6;
        sfx('recharge');
      }
      if (me.st === 'alive' && prevSh > 1 && me.sh <= 0.5 && shieldPop < 0.5) shieldPop = 1;
      P.shield = me.sh; P.health = me.hp;
      if (me.nd) { spent.frag = 0; spent.sticky = 0; }
      const syncedWa = syncWeapons();
      if (lastAg === null) lastAg = me.ag;
      if (me.ag > lastAg) {
        let gained = 0;
        if (syncedWa) {
          const w = L.WEAPONS[P.current];
          if (w && !w.mounted && w.kind !== 'melee') gained = (me.ag - lastAg) * L.ammoPack(P.current);
        } else {
          for (let k = lastAg; k < me.ag; k++) for (const id of Object.keys(P.weapons)) {
            const before = P.weapons[id].reserve;
            L.addAmmo(P, id, L.ammoPack(id));
            if (id === P.current) gained += P.weapons[id].reserve - before;
          }
        }
        lastAg = me.ag;
        if (gained > 0) ammoToast = { n: gained, until: t + 1.8 };
      }
      if (me.corr) { slide.x=slide.z=0; stepLift = 0; onTruck = boarding = false; pos.x = me.corr[0]; pos.y = me.corr[1]; pos.z = me.corr[2]; vy = 0; lunge = null; if (me.corr.length > 3) { inJet = false; yaw = me.corr[3]; pitch = 0; } }
      // the jeep: get in, drive, get out
      if (me.seat === 'd' && !veh && jeepObj) { const j = cur(jeepObj, now); veh = { x: j.x, y: j.y, z: j.z, yaw: j.yaw }; resetDrive(veh); yaw = j.yaw; pitch = -0.12; }
      if (me.seat !== 'd') veh = null;
      if (me.vc && veh) { veh.x = me.vc[0]; veh.y = me.vc[1]; veh.z = me.vc[2]; veh.yaw = me.vc[3]; resetDrive(veh); }
      if (prevSt && prevSt !== me.st) {
        if (me.st === 'downed') { sfx('shieldDown'); say('¡CAÍSTE!', t + 2); zoom = false; }
        if (me.st === 'dead') {
          if (s.ph === 'pvp') { const kb = me.kb && me.kb !== myId ? nameOf(me.kb) : null; say(kb ? `TE BAJÓ ${kb}` : '¡TE MORISTE!', t + 2.5, kb ? `${kb} GOT YOU` : 'YOU DIED!'); zoom = false; sfx('shieldDown'); }
          else say('TE DESANGRASTE', t + 2.5);
        }
        if (me.st === 'alive' && prevSt !== 'alive') { say(prevSt === 'downed' ? '¡DE PIE!' : '¡OTRA VEZ!', t + 1.6); sfx('pickup'); }
      }
      if (me.st !== 'alive') dmgHits.length = 0;
      prevSt = me.st;
      if (!joined && !joining) joined = true;
      if (s.ph !== 'lobby') roaming = false;
      // the lobby hands over to the match (and the match, when it ends, back to the lobby)
      if (mode === 'lobby' && s.ph !== 'lobby') enterPlay();
      else if ((mode === 'playing' || mode === 'paused') && s.ph === 'lobby' && !roaming && !me.ready) { input.fire = false; input.keys.clear(); zoom = false; if (document.pointerLockElement === canvas) document.exitPointerLock?.(); setMode('lobby'); }
    } else if (joined && !joining) { joined = false; roaming = false; prevSt = null; veh = null; dmgHits.length = 0; if (mode !== 'title') setMode('title'); }
    // Attach to the predicted cart so the driver never lags behind it.
    if (veh && me.in && cast.player && !localDriver) {
      const color = s.pl.find(r => r[0] === myId)?.[14] ?? pvColor;
      localDriver = dress(makePlayerModel(color, null, lookArr(me.look), cast, rich, winter));
      localDriver.gunMount.visible = false;
      localDriver.root.position.set(-.42, .36, -.07);
      localDriver.root.scale.setScalar(.79);
      for (const leg of localDriver.legs) leg.rotation.x = -1.4;
      for (const arm of localDriver.arms) arm.rotation.x = -1.17;
      for (const knee of localDriver.knees || []) if (knee) knee.rotation.x=1.28;
      jeep.root.add(localDriver.root);
    } else if (localDriver && (!veh || !me.in)) {
      jeep.root.remove(localDriver.root);
      disposeTree(localDriver.root);
      localDriver = null;
    }
    for (const e of s.ev) event(e);
    nightTarget = s.nt ? 1 : 0;
    if (mode === 'loading') setMode('title');
    info();
  }
  let nightTarget = 0;
  // your guns: the server says which two you carry (ws), which is in hand (cw) and bumps wv whenever that changes
  function syncWeapons() {
    const ws = me.ws || L.START_WEAPONS;
    let syncedFromWa = false;
    if (me.wv !== wvSeen || ws.some((id) => !P.weapons[id])) {
      const fresh = prevSt === 'dead' || wvSeen < 0;
      const hadWv = wvSeen >= 0, prevCur = P.current;
      const old = P.weapons; P.weapons = {};
      ws.forEach((id, i) => {
        const wa = me.wa?.[i];
        const slot = !fresh && old[id] ? old[id] : L.loadout(id);
        if (wa && !L.WEAPONS[id]?.mounted) {
          slot.mag = wa[0];
          slot.reserve = wa[1];
          slot.reloadUntil = 0;
          syncedFromWa = true;
        }
        P.weapons[id] = slot;
      });
      if (old.torreta) P.weapons.torreta = old.torreta;
      wvSeen = me.wv;
      if (P.weapons[me.cw]) P.current = me.cw; else P.current = ws[0];
      P.other = ws.find((id) => id !== P.current) || ws[0];
      if (hadWv && P.current !== prevCur && (!me.seat || me.seat === 'p')) beginSwap();
      charging = null; burstQ = 0;
    }
    if (me.seat === 'g' || me.seat === 'm') { if (!P.weapons.torreta) P.weapons.torreta = L.loadout('torreta'); if (P.current !== 'torreta') { P.current = 'torreta'; zoom = false; } }
    else if (P.weapons.torreta) { delete P.weapons.torreta; if (P.current === 'torreta') { P.current = ws[0]; P.other = ws[1] || ws[0]; } }
    P.nades = { frag: me.nd ? me.nd[0] : 0, sticky: me.nd ? me.nd[1] : 0 };
    return syncedFromWa;
  }
  // projectiles and loot: each kind is built once and handed out as clones sharing its geometry and material (nothing
  // recolours them per instance), so disposeTree leaves them be; the originals go at teardown
  const shapes = new Map();
  function shapeOf(key, make) { let o = shapes.get(key); if (!o) shapes.set(key, o = make()); const c = o.clone(); c.userData.shared = true; return c; }
  function syncSimple(map, rows, make, st) {
    const seen = new Set();
    for (const [id, x, y, z, kind] of rows) { seen.add(id); let o = map.get(id); if (!o) { o = { m: make(kind), kind }; o.m.position.set(x, y, z); scene.add(o.m); map.set(id, o); } lerpTo(o, x, y, z, 0, st); }
    for (const [id, o] of map) if (!seen.has(id)) { scene.remove(o.m); disposeTree(o.m); map.delete(id); }
  }
  const nameOf = (id) => (snap?.pl.find((r) => r[0] === id)?.[1]) || '?';
  const wname = (id) => L.WEAPONS[id]?.name || id;
  // the English name of whoever did it: "you" is the only word the dictionary cannot fix on its own
  const whoEn = (id) => (id === myId ? (TR('TÚ') || 'YOU') : nameOf(id));
  // A hidden tab has no frame loop, but the stream keeps coming: anything only drawn or heard would pile up for the
  // paused loop and play back all at once on return. These kinds are looks and sounds only ('lp' keeps its leap path).
  const tabHidden = () => typeof document !== 'undefined' && document.hidden;
  const SHOW_ONLY = new Set(['pin','ion','s', 'sg', 'x', 'lx', 'ag', 'rk', 'nd', 'swing', 'cl', 'tk', 'wash', 'bfe', 'blk', 'ffb']);
  function event(e) {
    const k = e[0];
    if (SHOW_ONLY.has(k) && tabHidden()) return;
    if (k === 'pin') {
      const [,enemy,player,x,y,z,dx,dy,dz] = e;
      if (!near(x,z,110)) return;
      const target = enemy!=null ? ents.en.get(enemy) : ents.pl.get(player);
      if (target || (enemy==null && player==null && y>(waterAt(x,z) ?? -Infinity)))
        alien.pin(t,target,x,y,z,dx,dy,dz);
      if (!reduceMotion) emit(x,y,z,12,GOLD,{speed:7,up:2,g:9,life:.32,look:'spark'});
      sfxAt('metalHit',x,z,38);
      return;
    }
    if (k === 'ion') {
      if (near(e[1],e[3],50)) plasmaBurst(e[1],e[2],e[3],0x40deff,null,.64);
      return;
    }
    if (k === 's') { // somebody else's round: a flash at their muzzle, a streak to where it went, and what it did there
      if (e[1] === myId) return;
      const sh = ents.pl.get(e[1]); if (sh) sh.recoil = 1;
      const id = WIDS[e[9]] || 'rifle', F = L.feelOf(id), o = { x: e[2], y: e[3], z: e[4] }, b = { x: e[5], y: e[6], z: e[7] };
      const len = Math.hypot(b.x - o.x, b.y - o.y, b.z - o.z) || 1, d = { x: (b.x - o.x) / len, y: (b.y - o.y) / len, z: (b.z - o.z) / len }, seen = near(o.x, o.z, 60);
      if (id==='haz') {
        b.contact=!!e[8] || len<L.WEAPONS.haz.range*1.5-.05;
        const power=alien.focus(e[1],t,o,b,e[8]);
        if (seen) sfx('focus',e[1],volTo(o.x,o.z,60),panTo(o.x,o.z),power);
        return;
      }
      bursts.push({ by: e[1], id, F, targets: [b], seen, o });
      if (id==='laser' && len<219.8) scars.laser(world,o,d,len);
      if (e[8]) { // it landed on somebody: a plasma burst in their own colour
        const foe = e[8] === 1 ? foeNear(b.x, b.y, b.z) : null;
        const col = foe ? gibColor(foe.type) : SHIELD_COL;
        plasmaBurst(b.x, b.y, b.z, hexOf(col), d, 1);
        emit(b.x, b.y, b.z, 5, [col], { speed: 3, life: 0.5 });
      } else if (seen && len < Math.min(220, (L.WEAPONS[id].range || 140) * 1.5) - 0.2) {
        const w = waterHit(o, d, len);
        if (w) splash(w, id === 'francotirador' ? 1.5 : id === 'laser' ? 1.3 : 1);
        else { if(id!=='laser' && allowRemoteScuff()) scuff(o, d, len, id === 'francotirador' ? 0.16 : 0.1); plasmaBurst(b.x, b.y, b.z, 0xffc978, d, 0.7); }
      }
      heard(id, o.x, o.z);
    } else if (k === 'sg') { // somebody else's shotgun: the server rolled the real pellets, these are for show
      if (e[1] === myId) return;
      const sh = ents.pl.get(e[1]); if (sh) sh.recoil = 1;
      const id = WIDS[e[8]] || 'escopeta', w = L.WEAPONS[id] || L.WEAPONS.escopeta, F = L.feelOf(id), o = { x: e[2], y: e[3], z: e[4] }, targets = [], seen = near(o.x, o.z, 60);
      bursts.push({ by: e[1], id, F, targets, seen, o });
      for (let i = 0; i < Math.min(6, w.pellets || 6); i++) {
        const d = { x: e[5] + (R() - 0.5) * 2 * w.spread, y: e[6] + (R() - 0.5) * 2 * w.spread, z: e[7] + (R() - 0.5) * 2 * w.spread }, l = Math.hypot(d.x, d.y, d.z) || 1; d.x /= l; d.y /= l; d.z /= l;
        const reach = seen ? wallDist(o, d, w.range) : w.range;
        targets.push({ x: o.x + d.x * reach, y: o.y + d.y * reach, z: o.z + d.z * reach });
        const wet = seen && reach < w.range - 0.05 ? waterHit(o, d, reach) : null;
        if (wet) splash(wet, 0.85); else if (seen && i < 3 && reach < w.range - 0.05 && allowRemoteScuff()) scuff(o, d, reach, 0.07, 2);
        if (i === 0 && seen && !wet) plasmaBurst(o.x + d.x * reach, o.y + d.y * reach, o.z + d.z * reach, 0xffc978, d, 0.6);
      }
      heard(id, o.x, o.z);
    } else if (k === 'hm') { if (e[1] === myId) { if (e[2]) { headMark = 0.35; hitMark = 0.2; sfx('headshot'); } else { hitMark = 0.15; sfx('hitmark'); } if (e[3]) { say('¡POR LA ESPALDA!', t + 1.8); sfx('kill'); hitMark = Math.max(hitMark, 0.3); } } }
    else if (k === 'k') {
      const type = TYPES[e[2]];
      if (winter) {
        const crumbs=type==='luchador'?[[.52,.18,.04],[1,.73,.35]]:type==='granjero'?[[1,1,1],[.72,.87,1]]:[[1,1,1],[1,.06,.11],[.1,.7,.23]];
        emit(e[3],e[4]+.85,e[5],reduceMotion?6:32,crumbs,{speed:3,up:3,life:.8,g:8});
      } else emit(e[3], e[4] + 1, e[5], 55, DEATH[type] || (type === 'padre' ? [...GOLD, ...MARIGOLD] : [...PICADO, ...MARIGOLD]), { speed: 5, up: 4, life: 1.6, g: DEATH[type] ? 2 : 7 });
      if (!winter && e[7] !== 'pilar' && near(e[3], e[5], 40) && gibs.length < 90) spawnGibs(type, e[3], e[4] + 0.7, e[5]); // it comes apart in pieces
      if (near(e[3], e[5], 40)) {
        const dieKind = L.FOLKLORE.includes(type) ? 'folklore' : type === 'chupacabra' ? 'beast' : type === 'gordo' ? 'heavy' : 'party';
        const dPan = panTo(e[3], e[5]), dVol = volTo(e[3], e[5], 40);
        if(winter) sfx('chime',dPan,dVol,type); else sfx('die', dieKind, dPan, dVol);
        if (e[7] === 'jeep') sfx('roadkill', dPan, dVol);
      }
      if (e[6] === myId) { sfx('kill'); hitMark = Math.max(hitMark, 0.28); medalFor(); } // yours: the reticle holds its flash a beat longer
      const how = e[7] === 'melee' ? ' (¡ZAS!)' : e[7] === 'grenade' ? ' (PIÑATA)' : e[7] === 'barrel' ? ' (¡TEPACHE!)' : e[7] === 'salsa' ? ' (¡ENCHILADO!)' : e[7] === 'head' ? ' (¡CABEZA!)' : e[7] === 'jeep' ? ' (¡ATROPELLADO!)' : e[7] === 'agua' ? (winter?' (¡AVALANCHA!)':' (¡AGUAS!)') : e[7] === 'pilar' ? ' (¡PILAR DE OTOÑO!)' : '';
      const howEn = e[7] === 'melee' ? ' (ZAS!)' : e[7] === 'grenade' ? ' (PIÑATA)' : e[7] === 'barrel' ? ' (TEPACHE!)' : e[7] === 'salsa' ? ' (ENCHILADO!)' : e[7] === 'head' ? ' (HEAD!)' : e[7] === 'jeep' ? ' (RUN OVER!)' : e[7] === 'agua' ? (winter?' (BURIED!)':' (WASHED AWAY!)') : e[7] === 'pilar' ? ' (PILLAR OF AUTUMN!)' : '';
      if (e[6]) feed(`${e[6] === myId ? 'TÚ' : nameOf(e[6])} ✶ ${NAME[type]}${how}`, e[6] === myId, '', `${whoEn(e[6])} ✶ ${NAME_EN[type] || L.ENEMIES[type]?.en || NAME[type]}${howEn}`);
    }
    else if (k === 'x') explode(e[1], e[2], e[3], e[4] || 0);
    else if (k === 'bn') { const g = ents.gr.get(e[1]); if (g && near(g.to.x, g.to.z, 40)) { sfxAt('bounce', g.to.x, g.to.z, 40, e[2] ?? 0.5); emit(g.to.x, g.to.y, g.to.z, 4, DUST, { speed: 1.5, up: 1.5, life: 0.5, g: 5 }); } } // a piñata off the ground or a wall
    else if (k === 'h') {
      if (e[1] !== myId) return;
      const [, , hx, hz, amt = 12, onSh = 0, broke = 0] = e;
      const hit = L.pushDamageHit(dmgHits, { px: pos.x, pz: pos.z, x: hx, z: hz, amount: amt, onShield: !!onSh, shieldBroke: !!broke });
      const rel = L.hitRelative(pos.x, pos.z, yaw, hx, hz);
      if (onSh && !broke) { shieldFlash = 1; sfx('shieldHit', rel.pan, hit.weight); }
      else { hurtFlash = 1; if (onSh) shieldFlash = 1; sfx('hurt', rel.pan, hit.weight); }
      if (broke) { shieldPop = 1; sfx('shieldDown'); shatterShield(); }
      if (!reduceMotion) {
        shake = Math.max(shake, (hit.flesh ? 0.22 : 0.09) * hit.weight);
        if (!rel.omni) spr.roll.v += rel.side * (hit.flesh ? 1.5 : 0.75);
      }
      if (PAD) tick(broke ? 28 : hit.flesh ? 18 : 10);
    }
    else if (k === 'pvp') {
      const how = e[3] === 'head' ? ' (¡CABEZA!)' : e[3] === 'melee' ? ' (¡ZAS!)' : e[3] === 'jeep' ? ' (¡ATROPELLADO!)' : e[3] === 'grenade' ? ' (PIÑATA)' : e[3] === 'barrel' ? ' (¡TEPACHE!)' : e[3] === 'cart' ? ' (¡CARRITO!)' : e[3] === 'agua' ? (winter?' (¡AVALANCHA!)':' (¡AGUAS!)') : e[3] === 'pilar' ? ' (¡PILAR DE OTOÑO!)' : e[3] === 'traicion' ? ' (¡TRAICIÓN!)' : '';
      const howEn = e[3] === 'head' ? ' (HEAD!)' : e[3] === 'melee' ? ' (ZAS!)' : e[3] === 'jeep' ? ' (RUN OVER!)' : e[3] === 'grenade' ? ' (PIÑATA)' : e[3] === 'barrel' ? ' (TEPACHE!)' : e[3] === 'cart' ? ' (MINECART!)' : e[3] === 'agua' ? (winter?' (BURIED!)':' (WASHED AWAY!)') : e[3] === 'pilar' ? ' (PILLAR OF AUTUMN!)' : e[3] === 'traicion' ? ' (BETRAYAL!)' : '';
      feed(`${e[1] === myId ? 'TÚ' : nameOf(e[1])} ➜ ${e[2] === myId ? 'TÚ' : nameOf(e[2])}${how}`, e[1] === myId || e[2] === myId, 'pvp', `${whoEn(e[1])} ➜ ${whoEn(e[2])}${howEn}`);
      if (e[1] === myId && e[2] !== myId && snap?.ph === 'pvp') { sfx('kill'); hitMark = Math.max(hitMark, 0.28); if (e[3] === 'jeep') sfx('roadkill'); }
    }
    else if (k === 'rip') { /* the feed already said who; this one only times your wait (personal.rs) */ }
    else if (k === 'sui') feed(`${e[1] === myId ? 'TÚ' : nameOf(e[1])} SE ELIMINÓ SOLITO`, e[1] === myId, 'pvp', `${whoEn(e[1])} TOOK THEMSELVES OUT`);
    else if (k === 'ks') {
      const n = e[2], lbl = n >= 12 ? 'IMPARABLE' : n >= 8 ? 'DESATADO' : n >= 5 ? 'EN LLAMAS' : 'EN RACHA', lblEn = n >= 12 ? 'UNSTOPPABLE' : n >= 8 ? 'UNLEASHED' : n >= 5 ? 'ON FIRE' : 'ON A ROLL';
      feed(`${e[1] === myId ? 'TÚ' : nameOf(e[1])} · ${lbl} (${n})`, e[1] === myId, 'pvp', `${whoEn(e[1])} · ${lblEn} (${n})`);
      if (e[1] === myId) { say(`¡${lbl}!`, t + 1.8, `${lblEn}!`); sfx('pickup'); }
    }
    else if (k === 'pad') { // a power weapon: coming up, or on its pad now
      const d = L.PVP_PADS.find((q) => q.id === e[1]); if (!d) return;
      const w = L.WEAPONS[d.item], [placeEs, placeEn] = L.PAD_PLACES[d.id] || ['EL CAÑÓN', 'THE CANYON'];
      if (e[2]) { feed(`¡${w?.name || d.item} EN ${placeEs}!`, false, 'pad', `${w?.en || d.item} AT ${placeEn}!`); sfxAt('beep', d.x, d.z, 60, true); }
      else feed(`${w?.name || d.item} · ${placeEs} EN 10`, false, 'pad', `${w?.en || d.item} · ${placeEn} IN 10`);
    }
    else if (k === 'tx') { // El Toro goes up
      if (Number.isFinite(e[3])) { explode(e[3], e[4] + 0.8, e[5], 2); emit(e[3], e[4] + 1, e[5], touch ? 30 : 60, SMOKE, { speed: 3, up: 3, life: 2.2, g: -0.5, look: 'puff' }); }
      feed(e[2] ? `${e[2] === myId ? 'TÚ' : nameOf(e[2])} DESTROZÓ AL TORO` : 'EL TORO REVENTÓ', e[2] === myId, 'pvp', e[2] ? `${whoEn(e[2])} WRECKED EL TORO` : 'EL TORO BLEW UP');
      if (e[2] === myId) say('¡OLÉ!', t + 1.6, 'OLÉ!');
    }
    else if (k === 'tw') { const tm = L.TEAMS[e[2]]; feed(tm ? `EL TORO DEL ${tm.name} REGRESA EN 10` : 'EL TORO REGRESA EN 10', false, '', tm ? `THE ${tm.en} TORO IS BACK IN 10` : 'EL TORO IS BACK IN 10'); }
    else if (k === 'tt') feed('LA GRÚA SE LLEVÓ AL TORO A SU CASA', false, '', 'THE TOW TRUCK TOOK EL TORO HOME');
    else if (k === 'rs') { if (e[1] === myId) { sfx('pickup'); } }
    else if (k === 'pvp0') {
      const m = L.MODES[e[1]];
      if (e[1] === 'teams') { const mine = L.TEAMS[me?.team]; big('¡NORTE VS SUR!', 2.6, 'NORTH VS SOUTH!', mine ? `ERES DEL ${mine.name} · A ${e[2]}` : `A ${e[2]}`, mine ? `YOU'RE ${mine.en} · FIRST TO ${e[2]}` : `FIRST TO ${e[2]}`); }
      else big(`¡${m?.name || 'A DARLE'}!`, 2.6, `${m?.en || 'GO'}!`, `EL PRIMERO A ${e[2]}`, `FIRST TO ${e[2]}`);
      sfx('wave');
    }
    else if (k === 'dn') feed(`${e[1] === myId ? 'TÚ' : nameOf(e[1])} CAYÓ`, e[1] === myId, '', `${whoEn(e[1])} FELL`);
    else if (k === 'dd') feed(`${e[1] === myId ? 'TÚ' : nameOf(e[1])} SE DESANGRÓ`, e[1] === myId, '', `${whoEn(e[1])} BLED OUT`);
    else if (k === 'rv') feed(`${nameOf(e[2])} LEVANTÓ A ${e[1] === myId ? 'TI' : nameOf(e[1])}`, e[1] === myId || e[2] === myId, '', `${nameOf(e[2])} REVIVED ${e[1] === myId ? 'YOU' : nameOf(e[1])}`);
    else if (k === 'j') feed(`${e[2]} ENTRÓ`, false, '', `${e[2]} JOINED`);
    else if (k === 'l') feed(`${nameOf(e[1])} SALIÓ`, false, '', `${nameOf(e[1])} LEFT`);
    else if (k === 'ag') { // the tell: a volador crouches and shouts, La Doña winds up a belly flop
      const en = ents.en.get(e[1]); if (en) { const gordo = en.type === 'gordo', b = makeBubble(winter ? (gordo?'HO HO HO!':'¡NAVIDAD!') : gordo ? (englishOn ? 'HERE I COME!' : '¡AHÍ VOY!') : (englishOn ? 'EAGLE!' : '¡ÁGUILA!'), { color: gordo ? '#5a1010' : '#8a0c47', bg: gordo ? '#ffe36a' : '#fff8f0', w: gordo ? 2.4 : 2.2 }); b.position.set(0, gordo ? 3.2 : 2.7, 0); en.m.root.add(b); shouts.push({ b, en, life: 1.5 });
        if (near(en.to.x, en.to.z, 45)) { const pan = panTo(en.to.x, en.to.z), vol = volTo(en.to.x, en.to.z, 45); if(winter) sfx('winterAttack',en.type,pan,vol); else if (gordo) sfx('huff', true, pan, vol); else sfx('aguila', pan, vol); } if (!gordo && near(en.to.x, en.to.z, 22)) feed(winter?'¡UN ELFO! ¡MUÉVETE!':'¡UN VOLADOR! ¡MUÉVETE!'); }
    }
    else if (k === 'lp') { const en = ents.en.get(e[1]);
      if (en) en.arc = { from: { x: e[8], y: e[9] + (L.ENEMIES[en.type]?.float || 0), z: e[10] }, to: { x: e[2], y: e[3], z: e[4] }, t0: performance.now(), dur: e[5] * 1000, apex: e[7] || 0 };
      if (tabHidden()) return;
      if (en?.type === 'volador') enemyCue('volador',e[8],e[10],26,'grunt',true);
      const m = makeLandRing(ents.en.get(e[1])?.type === 'gordo' ? 0xffa020 : 0xff3040); m.position.set(e[2], e[3] + 0.06, e[4]); m.scale.setScalar(e[6] || 2.5); scene.add(m); rings.push({ m, life: e[5] + 0.25, dur: e[5] + 0.25 }); }
    else if (k === 'lx') { // the landing: dust ring, a thud and the ground shakes (harder for La Doña, who also shouts ¡TORTA!)
      const big = !!e[5], dd = Math.hypot(e[1] - pos.x, e[3] - pos.z);
      emit(e[1], e[2] + 0.2, e[3], touch ? 60 : 110, DUST, { speed: big ? 8 : 6, up: 2, life: 1.2, g: 6, drag: 1.4 });
      const ring = blastMesh('plain', ringGeo, big ? 0xd8b080 : 0xffe0b0, 0.9, e[1], e[2] + 0.15, e[3]);
      ring.rotation.x = -Math.PI / 2; blasts.push({ m: ring, life: 0.3, big: (e[4] || 2.5) * 3 });
      shake = Math.max(shake, Math.max(0, (big ? 1.0 : 0.6) - dd / (big ? 18 : 14)));
      sfxAt('thud', e[1], e[3], 50, big);
      if (big) { // La Doña's slam: a huge floating ¡TORTA! and a shout
        const b = makeBubble(winter?'HO HO HO!':englishOn ? 'CAKE!' : '¡TORTA!', { color: '#4a1208', bg: '#ffe36a', w: 4.2 });
        b.position.set(e[1], e[2] + 3.15, e[3]); scene.add(b);
        shouts.push({ b, en: null, life: 2.0, world: true });
        if(!winter) sfxAt('torta', e[1], e[3], 50);
        if (dd < 22) say(winter?'HO HO HO!':'¡TORTA!', t + 1.5);
      }
    }
    else if (k === 'kb') { if (e[1] === myId) { if (banner?.text !== '¡TORTA!') say('¡TE APLASTARON!', t + 1.4); shake = Math.max(shake, 0.6); } }
    else if (k === 'gb') { const en = ents.en.get(e[1]); if (en) enemyCue(en.type,en.to.x,en.to.z,25,'huff',false); }
    else if (k === 'gs') { const en = ents.en.get(e[1]); if (en && e[2]) { en.atkT = 0.45; sfxAt('smack', en.to.x, en.to.z, 25); } }
    else if (k === 'el') {
      if (e[1] === myId) {
        if (e[2]) {
          const id = e[3], slot = P.weapons[id];
          if (slot && Number.isFinite(e[4])) { slot.mag = e[4]; slot.reserve = Number.isFinite(e[5]) ? e[5] : slot.reserve; slot.reloadUntil = 0; }
          say('¡Elote y balas!', t + 1.8);
          if ((e[7] || 0) > 0) pushPick('hp', '✚', `+${e[7]} SALUD`, `+${e[7]} HEALTH`, e[7]);
          if ((e[6] || 0) > 0) pushPick('frag', '✶', (n) => `+${n} PIÑATA${n > 1 ? 'S' : ''}`, (n) => `+${n} PIÑATA${n > 1 ? 'S' : ''}`, e[6]);
        } else say('¡QUÉ RICO ELOTE! +30', t + 1.6);
        sfx('pickup');
      } else feed(`${nameOf(e[1])} SE COMPRÓ UN ELOTE`, false, '', `${nameOf(e[1])} BOUGHT CORN`);
    }
    else if (k === 'pk') {
      if (e[2] !== myId) return;
      const amt = Number(e[5]) || 0;
      if (e[3] === 'equip') sfx('equip', e[4]);
      else sfx('pickup');
      if (e[3] === 'health') pushPick('hp', '✚', (n) => `+${n} SALUD`, (n) => `+${n} HEALTH`, amt || 40);
      else if (e[3] === 'ammo') { if (amt > 0) pushPick('ammo', '▮', (n) => `+${n} BALAS`, (n) => `+${n} AMMO`, amt); }
      else if (e[3] === 'chaleco') pushPick('shield', '◈', (n) => `+${n} ESCUDO`, (n) => `+${n} SHIELD`, amt || L.ARMOR.amount);
      else if (e[3] === 'equip') {
        const eqSpec = L.EQUIP[e[4]];
        if (eqSpec) { pushPick('equip', '⬡', eqSpec.name, eqSpec.en, 0); say(`¡${eqSpec.name}!`, t + 1.5, `¡${eqSpec.en}!`); }
      }
      else if (e[3] === 'frag') pushPick('frag', '✶', (n) => `+${n} PIÑATA${n > 1 ? 'S' : ''}`, (n) => `+${n} PIÑATA${n > 1 ? 'S' : ''}`, amt || 1);
      else if (e[3] === 'sticky') pushPick('sticky', '◆', (n) => `+${n} PEGAJOSA${n > 1 ? 'S' : ''}`, (n) => `+${n} STICK${n > 1 ? 'IES' : 'Y'}`, amt || 1);
      else if (e[3] === 'weapon') {
        const id = e[4], w = L.WEAPONS[id], slot = P.weapons[id];
        if (amt > 0 && w) pushPick('ammo', '▮', `+${amt} ${w.name}`, `+${amt} ${w.en}`, amt);
        else if (w) pushPick('ammo', '▸', w.name, w.en, 0);
        if (w) say(`¡${wname(id)}!`, t + 1.5, `¡${w.en}!`);
        if (slot && w && !me?.wa) L.refillWeapon(P, id);
        if (P.current === id) beginSwap();
      }
    }
    else if (k === 'camoUp') {
      emit(e[1] ?? CAMO_SPOT.x, (e[2] ?? 1) + 0.5, e[3] ?? CAMO_SPOT.z, 18, BLUE, { speed: 2.2, up: 2, life: 0.9, g: -0.4 });
    }
    else if (k === 'osUp') {
      emit(e[1] ?? OVERSHIELD_SPOT.x, (e[2] ?? 1) + 0.5, e[3] ?? OVERSHIELD_SPOT.z, 20, GOLD, { speed: 2.4, up: 2.2, life: 0.9, g: -0.4 });
    }
    else if (k === 'rkl' || (k === 'rk' && typeof e[1] === 'number')) { const n = e[1]; say(`EL MAYORDOMO COLGÓ ${n} ${n === 1 ? 'ARMA' : 'ARMAS'} EN LA ARMERÍA DEL BÚNKER`, t + 2.4, `THE BUTLER HUNG ${n} ${n === 1 ? 'GUN' : 'GUNS'} IN THE BUNKER ARMORY`); sfxAt('swap', (LOCKER.slots[0]+LOCKER.slots.at(-1))/2, LOCKER.z, 22); }
    else if (k === 'dr') {
      if (e[1] === myId) { say(`SOLTASTE ${wname(e[2])}`, t + 1.3, `DROPPED ${L.WEAPONS[e[2]]?.en || wname(e[2])}`); }
      else { const pl = ents.pl.get(e[1]); if (pl) sfxAt('swap', pl.to.x, pl.to.z, 18); }
    }
    else if (k === 'wave') { big(`OLEADA ${e[1]}`, 2.4); sfx('wave'); }
    else if (k === 'clear') { big(`¡OLEADA ${e[1]} LIMPIA!`, 3); sfx('pickup'); }
    else if (k === 'over') { say('', 0); sfx('death'); }
    else if (k === 'new') { big('OTRA RONDA', 2); }
    else if (k === 'go') { big('¡VÁMONOS!', 2); sfx('beep', true); }
    else if (k === 'bel') { feed(`${e[1] === myId ? 'TÚ' : nameOf(e[1])} TOCÓ LA CAMPANA`, e[1] === myId, '', `${whoEn(e[1])} RANG THE BELL`); sfxAt('bell', START_BELL.x, START_BELL.z, 120); }
    else if (k === 'sc') { // a secret opens
      if (e[1] === 'crack') {
        big('¡SE ABRIÓ LA MINA!', 3, 'THE MINE IS OPEN!', 'EL PASO ALTO', 'EL PASO ALTO');
        if (near(CRACK.x, CRACK.z, 60)) { emit(CRACK.x + 0.4, CRACK.y + 1.5, CRACK.z, 40, DUST, { speed: 4, up: 3, life: 1.6, g: 6, drag: 1.4 }); emit(CRACK.x + 0.4, CRACK.y + 1, CRACK.z, 18, SMOKE, { speed: 1.5, up: 1.4, life: 2.4, g: -0.4, look: 'puff' }); }
      } else if (e[1] === 'key' && e[2]===myId) sfx('unlock');
    }
    else if (k === 'cx') { if (e[1] === myId) { sfx('buzz'); if (keypad) { keypad.code = ''; keypad.el.classList.remove('wrong'); void keypad.el.offsetWidth; keypad.el.classList.add('wrong'); paintKeypad(); } } }
    else if (k === 'fl' && e.length === 2) {
      if (e[1]) feed(winter?`${nameOf(e[1])} PROVOCÓ UNA AVALANCHA`:`${nameOf(e[1])} ABRIÓ LAS COMPUERTAS`,e[1]===myId,'',winter?`${whoEn(e[1])} TRIGGERED THE AVALANCHE`:`${whoEn(e[1])} OPENED THE FLOODGATES`);
      // The warning must beat the water, even if a pickup is queued.
      showBanner({text:winter?'¡AVALANCHA!':'¡AGUAS!', en:winter?'AVALANCHE!':'FLOODGATES OPEN!', dur:3.5, big:true,
        sub:'¡SAL DEL TÚNEL Y SUBE!', subEn:'CLEAR THE TUNNEL · GET TO HIGH GROUND!'});
    }
    else if (k === 'ob') {
      closeKeypad();
      sfx('orbitalCall');
      // A queued wave banner mustn't delay the warning until after impact.
      const caller=e[1] ? nameOf(e[1])+' ' : '';
      const sheltered=inRadio(pos.x,pos.y,pos.z);
      showBanner({text:'¡EL PILAR DE OTOÑO!',en:'THE PILLAR OF AUTUMN!',dur:4.2,big:true,
        sub:sheltered ? 'COMPUERTA SELLADA' : caller+'PIDIÓ BOMBARDEO · ¡A CUBIERTO!',
        subEn:sheltered ? 'BLAST DOOR SEALED' : caller+'CALLED BOMBARDMENT · TAKE COVER!'});
      banner.orbital=true;
    }
    else if (k === 'bi') orbitalExplode(e[1], e[2], e[3], !!e[4]);
    else if (k === 'plunge') {
      const [,x,y,z] = e;
      if (near(x,z,65)) {
        if (reduceMotion) splash({x,y,z},1.35);
        else waterBlast(x,y,z,1.25);
        sfxAt('plunge',x,z,55);
      }
    }
    else if (k === 'sw8') {
      if (e[1] === myId && !reduceMotion) floodSplash(pos.x - Math.sin(yaw), waterAt(pos.x,pos.z) ?? pos.y, pos.z - Math.cos(yaw));
    }
    else if (k === 'freight') {
      preloadCargo();
      const portal=TUNNELS[e[1]];
      sfxAt('trainWhistle',portal.x,portal.z,220);
    }
    else if (k === 'freightLoot' && e[1]===myId) {
      sfx('pickup');
      say('SUMINISTROS DEL TREN',t+1.8,'TRAIN SUPPLIES');
    }
    else if (k === 'tr' && truckObj?.plan?.freight!=null) {
      say('ARMA EN LA CALLE PRINCIPAL',t+3,'WEAPON ON MAIN STREET');
    }
    else if (k === 'tr') {
      const portal=winter && TUNNELS[e[2]];
      const route=truckObj?.plan?.calls?.join(' → ');
      const suffix=route ? ' · '+route : '';
      big(winter?'¡LLEGÓ EL EXPRESO NAVIDEÑO!':'¡LLEGÓ LA TROCA!', 3, undefined, wname(e[1])+suffix, (L.WEAPONS[e[1]]?.en || wname(e[1]))+suffix);
      sfxAt(winter?'trainWhistle':'honk', ...(portal ? [portal.x,portal.z] : TRUCK_PATH[0]), 200);
    }
    else if (k === 'tg') {
      if (e[1] === myId) { say(`¡${wname(e[2])}!`, t + 1.8, `¡${L.WEAPONS[e[2]]?.en || wname(e[2])}!`); sfx('pickup'); beginSwap(); }
      else feed(`${nameOf(e[1])} AGARRÓ ${wname(e[2])}`, false, '', `${nameOf(e[1])} TOOK ${L.WEAPONS[e[2]]?.en || wname(e[2])}`);
    }
    else if (k === 'tg0') {
      const portal=TUNNELS[e[1]];
      if(portal && !winter) say('SE VA EL TREN',t+1.6,'TRAIN DEPARTING');
      else big(winter?'SE VA EL EXPRESO NAVIDEÑO':'SE VA LA TROCA', 1.6);
      if (!portal) sfxAt('honk', ...TRUCK_PATH.at(-1), 200);
    }
    else if (k === 'jp') {
      const tm = L.TEAMS[e[2]];
      if (tm) feed(`EL TORO DEL ${tm.name} ESTÁ LISTO`, false, '', `THE ${tm.en} TORO IS READY`);
      else { big('¡LLEGÓ EL TORO!', 2.4); feed('EL TORO TE ESPERA EN EL CENTRO'); }
      sfxAt('engine', JEEP_SPAWN.x, JEEP_SPAWN.z, 100);
    }
    else if (k === 'je') { feed(`${e[1] === myId ? 'TÚ' : nameOf(e[1])} ${e[2] === 'd' ? 'MANEJA EL TORO' : e[2] === 'p' ? 'VA DE COPILOTO' : 'A LA TORRETA'}`, e[1] === myId, '', `${whoEn(e[1])} ${e[2] === 'd' ? 'DRIVE EL TORO' : e[2] === 'p' ? 'RIDES SHOTGUN' : 'AT THE GUN'}`); if (e[1] === myId) {
        if (e[2] === 'm') sfx('mech','grab');
        else sfx('engine');
        zoom = false;
      } }
    else if (k === 'jx') { if (e[1] === myId) sfx('swap'); }
    else if (k === 'cartCall') {
      const box = CALL_BOXES[e[1] > 0 ? 1 : 0];
      if (near(box.x,box.z,5)) sfx('beep');
    }
    else if (k === 'cartStop') {
      const q = railAt(e[1]);
      sfxAt('railClack',q.x,q.z,15,false);
    }
    else if (k === 'night') { big('CAE LA NOCHE…', 3); sfx('night'); }
    else if (k === 'sh') {
      const en = ents.en.get(e[1]);
      if (en?.type === 'lechuza') {
        const { x, z } = en.to;
        const { front, side } = L.hitRelative(pos.x, pos.z, yaw, x, z);
        if (Math.hypot(x-pos.x,z-pos.z) < 32) sfx('screech', side * 1.35, volTo(x, z, 32), Math.max(0, -front));
      } else if (en) enemyCue(en.type,en.to.x,en.to.z,60,en.type === 'chupacabra' ? 'shriek' : 'wail');
    }
    else if (k === 'wl') { const en = ents.en.get(e[1]); if (en) { const c = en.to; if (near(c.x, c.z, 40)) { enemyCue('llorona',c.x,c.z,40,'wail'); if (near(c.x, c.z, 10)) shake = Math.max(shake, 0.25); } emit(c.x, c.y + 1.6, c.z, 24, WISP, { speed: 3, up: 1, life: 1.4, g: -1, drag: 2 }); } }
    else if (k === 'bk') { const en = ents.en.get(e[1]); if (en) { const c = en.to; emit(c.x, c.y + 1, c.z, 30, WISP, { speed: 2, up: 2, life: 1, g: -2 }); sfxAt('wail', c.x, c.z, 20); } }
    else if (k === 'nh') { const en = ents.en.get(e[1]); if (en) { const c = en.to; emit(c.x, c.y + 0.8, c.z, 40, SMOKE, { speed: 3, up: 2, life: 1.2, g: -1 }); sfxAt(e[2] ? 'howl' : 'growl', c.x, c.z, 35); } }
    else if (k === 'cl') {
      const en = ents.en.get(e[1]);
      if (en) en.atkT = .42;
      sfxAt('grunt',e[2],e[3],22,false);
      sfxAt('smack',e[2],e[3],20);
    }
    else if (k === 'fl') {
      const ox = e[2], oy = e[3], oz = e[4], dx = e[5], dy = e[6], dz = e[7];
      if (e[1] !== myId && near(ox, oz, 60)) {
        flames.pulse(e[1], t, { x:ox, y:oy, z:oz }, { x:dx, y:dy, z:dz });
        const distance = Math.hypot(ox-pos.x, oz-pos.z);
        if (distance < 30) sfx('flame', e[1], 1-distance/30, panTo(ox,oz));
      }
    }
    else if (k === 'rk' || k === 'nd') {
      const q = ents.pr.get(e[2]);
      if (q) q.launchBy = e[1];
      if (e[1] !== myId) {
        const p = ents.pl.get(e[1]);
        if (p) { p.recoil = 1; heard(WIDS[e[3]] || (k === 'rk' ? 'cohetes' : 'agujas'), p.to.x, p.to.z); }
      }
    }
    else if (k === 'cb') { if (e[1] === myId) { say('¡SUPERCOMBINADO!', t + 1.2); sfx('combine'); } }
    else if (k === 'st') { const g = ents.gr.get(e[1]); if (g) sfxAt('stick', g.to.x, g.to.z, 30); }
    else if (k === 'sw') { if (e[1] !== myId) { const p = ents.pl.get(e[1]); if (p) { p.swingT = 0.42; p.swingKind = e[2] === 'martillo' ? 'slam' : 'slashR'; if (near(p.to.x, p.to.z, 15)) sfx(p.swingKind === 'slam' || WIDS[p.wIdx] === 'martillo' ? 'slam' : 'slash', volTo(p.to.x, p.to.z, 15), Math.max(0, (Math.hypot(p.to.x - pos.x, p.to.z - pos.z) - 4) / 14), panTo(p.to.x, p.to.z)); } } }
    else if (k === 'bl') { const en = ents.en.get(e[1]); if (en) { en.shotT = 0.38; const c = cur(en, performance.now()); emit(c.x, c.y + 2.2, c.z, 30, GOLD, { speed: 3, up: 1, life: 1.2, g: -1, drag: 2 }); enemyCue('padre',c.x,c.z,25,'bless'); } }
    else if (k === 'nt') { const en = ents.en.get(e[1]); if (en) { en.shotT = 0.35; enemyCue(en.type,en.to.x,en.to.z,30,en.type === 'mariachi' ? 'mariachiNote' : en.type === 'granjero' ? 'throw' : en.type === 'padre' ? 'bless' : 'bolt'); } }
    else if (k === 'blk' || k === 'ffb') { if (e[1] === myId) sfx('blockHit'); else { const p = ents.pl.get(e[1]); if (p) sfxAt('blockHit', p.to.x, p.to.z, 18); } }
    else if (k === 'tk') {
      const en = ents.en.get(e[1]);
      if (en) {
        en.atkT = .4;
        sfxAt('whoosh',en.to.x,en.to.z,20);
        if (en.type === 'luchador') enemyCue(en.type,en.to.x,en.to.z,26,'grunt',true);
      }
    }
    else if (k === 'ml') { if (e[1] !== myId) { const p = ents.pl.get(e[1]); if (p) { p.swingT = 0.36; p.swingKind = 'bash'; sfxAt('whoosh', p.to.x, p.to.z, 15); } } }
    else if (k === 'g') { if (e[1] !== myId) { const p = ents.pl.get(e[1]); if (p) { p.throwT = 0.34; sfxAt('throw', p.to.x, p.to.z, 32); } } }
    else if (k === 'buy') { if (e[1] === myId) { sfx('pickup'); const msg = e[2] === 'ammo' ? '¡PARQUE!' : e[2] === 'salsa' ? '¡SALSA BRAVA!' : e[2] === 'barrel' ? '¡OTRO BARRIL!' : '¡PIÑATAS!'; say(msg, t + 1.2); } }
    else if (k === 'broke') { if (e[1] === myId) { sfx('empty'); say('NO TE ALCANZA', t + 1.2); } }
    else if (k === 'bfw') {
      big('LA BUFADORA…', 2.2);
      if (near(BUFADORA.x, BUFADORA.z, 40)) { const bp = panTo(BUFADORA.x, BUFADORA.z), bv = volTo(BUFADORA.x, BUFADORA.z, 40); sfx('rumble', bp, bv); sfx('gurgle', bp, bv); shake = Math.max(shake, 0.28); }
    }
    else if (k === 'bfb') {
      say('¡LA BUFADORA!', t + 1.8);
      if (near(BUFADORA.x, BUFADORA.z, 55)) { sfx('blow', panTo(BUFADORA.x, BUFADORA.z), volTo(BUFADORA.x, BUFADORA.z, 55)); shake = Math.max(shake, 0.7); }
      if (!reduceMotion) emit(BUFADORA.x, world.bufadora.y + 1, BUFADORA.z, touch ? 40 : 90, [...BLUE, ...STEAM], { speed: 6, up: 14, life: 1.6, g: 8, drag: 1.1 });
    }
    else if (k === 'bfl') { if (e[1] === myId) { vy = e[2] || L.BUFADORA_RULES.launchVy; inJet = true; onGround = false; shake = Math.max(shake, 0.85); } }
    else if (k === 'bfe') { const en = ents.en.get(e[1]); if (en) { sfxAt('waterSplash', en.to.x, en.to.z, 40); emit(en.to.x, en.to.y + 0.4, en.to.z, 18, BLUE, { speed: 3, up: 8, life: 1.1, g: 6 }); } }
    else if (k === 'chile') { const cx = e[2] ?? 15.2, cz = e[4] ?? 2.8; sfxAt('chileSpawn', cx, cz, 55); }
    else if (k === 'poof') {
      // popped out of a building (or off a rock) so GIGANTISMO can land in the open
      const [, id, x0, y0, z0, x1, y1, z1] = e;
      emit(x0, y0 + 1.2, z0, 22, STEAM, { speed: 2.4, up: 3.2, life: 0.8, g: -0.4 });
      emit(x1, y1 + 1.2, z1, 28, [...STEAM, ...GOLD], { speed: 3, up: 4, life: 0.9, g: -0.5 });
      pop(x0, y0 + 1.4, z0, 0xfff4d0, 1.6, 0.18);
      pop(x1, y1 + 1.6, z1, 0xffe08a, 2.2, 0.22);
      if (id === myId) { pos.x = x1; pos.y = y1; pos.z = z1; vy = 0; lunge = null; shake = Math.max(shake, 0.35); }
      else {
        const pl = ents.pl.get(id);
        if (pl) { pl.buf = []; lerpTo(pl, x1, y1, z1, pl.to?.yaw || 0, snap?.t || 0); }
      }
      if (near(x1, z1, 28) || near(x0, z0, 28)) sfx('whoosh');
    }
    else if (k === 'eat') {
      const mine = e[1] === myId, spec = L.CHILE_BY_ID[e[2]];
      if (mine) {
        earSteam = 4.2;
        sfx('spicy');
        say('¡PICOSO!', t + 1.2);
        setTimeout(() => { if (spec && myPower()===spec.id) say(spec.name, t + 2.2, spec.en); }, 700);
        if (e[2] === 'mazo') setMazo(true);
      } else {
        const p = ents.pl.get(e[1]);
        if (p) { p.earSteam = 3.5; emit(p.to.x, p.to.y + 1.85, p.to.z, 18, STEAM, { speed: 0.6, up: 1.6, life: 1.2, g: -0.7 }); }
      }
    }
    else if (k === 'schnuttin') { if (e[1] === myId) saySchnuttin(); }
    else if (k === 'caballos') { if (e[1] !== myId) say('¡CABALLOS DE AGUA!', t + 3.5, 'WATER HORSES!'); if (e[1] === myId || near(0, 0, 80)) { sfx('caballos', panTo(0, 0), volTo(0, 0, 80)); if (!reduceMotion) shake = Math.max(shake, 0.85); } }
    else if (k === 'wash') splash({x:e[2], y:waterAt(e[2],e[4]) ?? e[3], z:e[4]},1.1);
    else if (k === 'fling') { /* server carries the body; a little spray marks the hit */ const en = ents.en.get(e[1]); if (e[5] === myId || (en && near(en.to.x, en.to.z, 32))) sfx('mazoHit', true, en ? panTo(en.to.x, en.to.z) : 0, en ? volTo(en.to.x, en.to.z, 32) : 1); if (en) emit(en.to.x, en.to.y + 0.8, en.to.z, 10, GOLD, { speed: 4, up: 4, life: 0.7, g: 4 }); }
    else if (k === 'swing') { if (e[1] === myId || near(e[2], e[4], 22)) sfx('mazoHit', false, panTo(e[2], e[4]), volTo(e[2], e[4], 22)); }
    else if (k === 'pw0') { if (e[1] === myId) { if (e[2] === 'mazo') setMazo(false); if (e[2] === 'schnuttin') schnuttinUntil = 0; } }
    else if (k === 'brk') { sfxAt('barrelKick', e[3], e[5], 45); if (e[1] === myId) say('¡AGUA VA!', t + 1.2); emit(e[3], e[4] + 0.5, e[5], 16, MARIGOLD, { speed: 4, up: 3, life: 0.7, g: 8 }); }
    else if (k === 'brx') { if (near(e[1], e[3], 55)) { sfx('barrelBoom', panTo(e[1], e[3]), volTo(e[1], e[3], 55)); shake = Math.max(shake, 0.35); blastShake.hit(performance.now()/1000, .0035 * volTo(e[1], e[3], 55)); } emit(e[1], e[2] + 0.5, e[3], 38, [...MARIGOLD, ...GOLD], { speed: 6, up: 4, life: 1.1, g: 8 }); }
    else if (k === 'sa') { sfxAt('salsaPour', e[2], e[4], 35); if (e[1] === myId) say('¡CHARCO DE SALSA!', t + 1.1); emit(e[2], e[3] + 0.25, e[4], 20, [[0.9, 0.14, 0.08], [1, 0.45, 0.08], [1, 0.8, 0.15]], { speed: 3, up: 2, life: 0.7, g: 7 }); }
    else if (k === 'eqd') {
      const [, , pid, kind, x, y, z] = e, eqSpec = L.EQUIP[kind];
      sfxAt('equip', x, z, 45, kind);
      emit(x, y + 0.35, z, 24, kind === 'regenerador' ? GOLD : BLUE, { speed: 3.5, up: 2.5, life: 0.9, g: 2 });
      if (pid === myId && eqSpec) say(`¡${eqSpec.name}!`, t + 1.2, `¡${eqSpec.en}!`);
    }
    else if (k === 'eqx') {
      const [, , x, y, z, kind] = e;
      if (kind === 'drenaje') {
        sfxAt('boom', x, z, 45);
        emit(x, y + 0.4, z, 42, BLUE, { speed: 7, up: 3.5, life: 1.0, g: 5 });
        const fl = blastMesh('add', flashGeo, 0x70e8ff, 0.9, x, y + 0.4, z);
        blasts.push({ m: fl, life: 0.22, dur: 0.22, big: 9, op: 0.9, ease: true });
      } else {
        emit(x, y + 0.3, z, 14, kind === 'regenerador' ? GOLD : BLUE, { speed: 2, up: 1.5, life: 0.7, g: 1 });
      }
    }
    else if (k === 'dgf') {
      const [, di, pid, kind, x, y, z] = e, dg = dogs[di];
      if (dg) {
        dg.happyT = 2.4;
        const b = makeBubble(englishOn ? 'WOOF!' : '¡GUAU!', { color: '#5a2208', bg: '#fff4d4', w: 1.6 });
        b.position.set(0, 1.45, 0);
        dg.m.root.add(b);
        shouts.push({ b, en: { m: dg.m }, dog: true, life: 1.8 });
      }
      sfxAt('bark', x, z, 32);
      emit(x, y + 0.3, z, 14, GOLD, { speed: 2.4, up: 2.2, life: 0.85, g: 4 });
      if (pid === myId) feed(kind === 'health' ? '¡BUEN PERRO! TRAJO SALUD' : '¡BUEN PERRO! TRAJO PARQUE', true, '', kind === 'health' ? 'GOOD DOG! BROUGHT HEALTH' : 'GOOD DOG! BROUGHT AMMO');
    }
    else if (k === 'stk') {
      const st = L.streakTier(e[2]);
      if (e[1] === myId && st) { say(`¡RACHA ${e[2]} · ${st.name}!`, t + 2.2, `STREAK ${e[2]} · ${TR(st.name) || st.name}!`); sfx('pickup'); }
      if (st) feed(`${e[1] === myId ? 'TÚ' : nameOf(e[1])} · RACHA ${e[2]} (${st.name})`, e[1] === myId, '', `${whoEn(e[1])} · STREAK ${e[2]} (${TR(st.name) || st.name})`);
    }
    else if (k === 'st0') {
      feed(`${e[3] ? `${e[3] === myId ? 'TÚ' : nameOf(e[3])} ROMPIÓ LA RACHA DE ` : 'CAYÓ LA RACHA DE '}${e[1] === myId ? 'TI' : nameOf(e[1])} (${e[2]})`, e[1] === myId || e[3] === myId, e[3] ? 'pvp' : '', `${e[3] ? `${whoEn(e[3])} BROKE THE STREAK OF ` : 'THE STREAK ENDED FOR '}${e[1] === myId ? 'YOU' : nameOf(e[1])} (${e[2]})`);
    }
    else if (k === 'hi') {
      const lbl = e[2] === 'remate' ? 'REMATE' : e[2] === 'santo' ? 'NADIE SE QUEDA' : 'BIEN ENCHILADO';
      const lblEn = e[2] === 'remate' ? 'FINISHER' : e[2] === 'santo' ? 'NOBODY LEFT BEHIND' : 'WELL CHILI\'D UP';
      feed(`${e[1] === myId ? 'TÚ' : nameOf(e[1])} · ¡${lbl}! +${e[3]} PTS`, e[1] === myId, '', `${whoEn(e[1])} · ¡${lblEn}! +${e[3]} PTS`);
    }
    else if (k === 'rw' && e[1] === myId) {
      const [, , wave, cash, xp, bug, lvl, unlocked, already, rDiff] = e;
      const d = rDiff && rDiff !== 'normal' ? L.DIFFICULTIES[rDiff] : null;
      const dEs = d ? ` (${d.name})` : '', dEn = d ? ` (${d.en})` : '';
      if (!wave) { // a PvP match: a little money, no XP
        if (cash > 0) feed(`¡LA RETA PAGÓ! +$${cash}`, true, '', `THE MATCH PAID! +$${cash}`);
        else if (already) feed('YA COBRASTE LAS RETAS DE HOY', false, '', "TODAY'S PAID MATCHES ARE DONE");
        return;
      }
      if (cash > 0) feed(`¡OLEADA ${wave}!${dEs} +$${cash}${xp > 0 ? ` · +${xp} XP ${bug}${lvl ? ` (¡NV.${lvl}!)` : ''}` : ''}`, true, '', `WAVE ${wave}!${dEn} +$${cash}${xp > 0 ? ` · +${xp} XP ${bug}${lvl ? ` (LV.${lvl}!)` : ''}` : ''}`);
      else if (already) feed(`OLEADA ${wave} · BONO DE HOY YA COBRADO`, false, '', `WAVE ${wave} · TODAY'S BONUS ALREADY PAID`);
      if (unlocked) { feed(`¡DESBLOQUEADO: ${unlocked}!`, true, '', `UNLOCKED: ${unlocked}!`); big(`¡NUEVO LOOK: ${unlocked}!`, 2.8, `NEW LOOK: ${TR(unlocked) || unlocked}!`); }
    }
  }
  function feed(text, mine = false, cls = '', en) {
    const f = H.feed; if (!f) return;
    const e2 = en === undefined ? TR(text) : en; // the English rides along on the row, like every other piece of copy
    const d = document.createElement('div');
    d.textContent = englishOn && e2 ? e2 : text;
    d.className = `${mine ? 'me' : ''} ${cls}`.trim();
    d.setAttribute('data-es', text);
    if (e2) d.setAttribute('data-en', e2);
    f.appendChild(d); while (f.children.length > 5) f.removeChild(f.firstChild);
    setTimeout(() => d.remove(), 5000);
  }
  function pushPick(tone, glyph, esSpec, enSpec, qty = 1) {
    const host = H.pickfeed; if (!host) return;
    const last = host.lastElementChild;
    const canMerge = qty > 0 && typeof esSpec === 'function' && last && last.dataset.tone === tone && (performance.now() - Number(last.dataset.at || 0)) < 1400;
    const total = canMerge ? (Number(last.dataset.n || 0) + qty) : qty;
    const es = typeof esSpec === 'function' ? esSpec(total) : esSpec;
    const en = typeof enSpec === 'function' ? enSpec(total) : (enSpec || TR(es) || es);
    const el = canMerge ? last : document.createElement('div');
    el.className = `elh-pick-item ${tone}`;
    el.dataset.tone = tone;
    el.dataset.n = String(total);
    el.dataset.at = String(performance.now());
    el.setAttribute('data-es', `${glyph} ${es}`);
    el.setAttribute('data-en', `${glyph} ${en}`);
    el.textContent = `${glyph} ${englishOn ? en : es}`;
    if (canMerge) clearTimeout(Number(el.dataset.tid || 0));
    else {
      host.appendChild(el);
      while (host.children.length > 3) host.removeChild(host.firstChild);
    }
    el.dataset.tid = String(setTimeout(() => { el.remove(); }, 2400));
  }
  function roster() {
    if (!snap) return [];
    return snap.pl.filter((r) => !(r[7] & 8)).map((r) => ({ id: r[0], name: r[1], color: r[14], ready: !!r[18], host: r[0] === snap.host, me: r[0] === myId, look: r[19], team: r[21] ?? -1 }));
  }
  function info() {
    if (!snap) return;
    const ro = roster();
    const i = { winter, players: ro.length, names: ro.map((r) => r.name), roster: ro, wave: snap.wv, phase: snap.ph, cd: snap.cd, joined, st: me?.st, last: snap.last || null, myId, status,
      ready: !!me?.ready, host: !!me?.host, hostName: ro.find((r) => r.host)?.name || null, look: me?.look || null, myColor: ro.find((r) => r.me)?.color ?? null, seat: me?.seat || null, night: !!snap.nt, bestWave: me?.bw || 0, streak: me?.sk || 0,
      df: snap.df || 'normal', ff: snap.ff ? 1 : 0, md: snap.md || 'horda', lk: snap.lk || 0, lm: snap.lm || 0, team: me?.team ?? -1 };
    const key = JSON.stringify(i);
    if (key !== infoKey) { infoKey = key; onInfo(i); }
  }
  const setMode = (m, extra = {}) => { if (m !== 'playing' && charging !== null) sfx('stopCharge'); mode = m; onMode(m, extra); };
  function enterPlay() {
    inJet = false; vy = 0; say(snap?.ph === 'lobby' ? '¡A PASEAR! DISPARA A LA CAMPANA DE LA TORRE' : snap?.ph === 'wave' ? `OLEADA ${snap.wv}` : snap?.ph === 'pvp' ? '¡A LA RETA!' : '¡A DARLE!', t + (snap?.ph === 'lobby' ? 2.6 : 2));
    setMode('playing'); info();
  }

  // ---- world queries for your own movement
  const fwd = () => new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  const eyeH = () => {
    const base = crouched && me?.st === 'alive' && !me?.seat ? CROUCH_EYE : EYE;
    const height = myPower() === 'gigante' ? base * L.CHILE.giganteScale : base;
    return Math.min(height, passageRoof(pos.x,pos.z,pos.y) - pos.y - .36);
  };
  // The operator stands on the rear pad, but looks and fires from the
  // traverse axis. Aiming down or turning cannot put the base in view.
  const eye = () => me?.seat === 'm'
    ? { x:MINIGUN.x, y:MINIGUN.y + EYE, z:MINIGUN.z }
    : { x:pos.x, y:pos.y + eyeH() - stepLift, z:pos.z };
  const bursts = [];
  function muzzleOf(by) {
    if (by === myId) return viewMuzzle(vmRig.visible && vm.guns[vmLast], vm.muzzle[vmLast], vmCam, camera);
    const p = ents.pl.get(by);
    const mount = p?.seat === 2 ? toroMesh(p.jid).turret : p?.seat === 4 ? world.secrets.abuelaGun : p?.m.gunMount?.children[0];
    return mount?.userData.muzzle && mount.localToWorld(mount.userData.muzzle.clone());
  }
  const enemyCenter = (e, now) => { const c = cur(e, now); return { x: c.x, y: c.y + L.ENEMIES[e.type].height * 0.5, z: c.z }; };
  const enemyHead = (e, now) => { const c = cur(e, now); return L.headOf(e.type, c.x, c.y, c.z, c.yaw); };
  // what the crosshair is on: { d, head } (local guess; the server decides the real hits)
  function aimRay(o, d, maxD = 140) {
    let hitD = Math.min(wallDist(o, d, maxD), trainCover(truckWas,o,d)), hit = null, head = false; const now = performance.now();
    for (const e of ents.en.values()) {
      const tb = L.raySphere(o, d, enemyCenter(e, now), L.ENEMIES[e.type].radius * 1.4), hd = enemyHead(e, now), th = L.raySphere(o, d, hd, hd.r);
      const hh = th < Infinity && th <= tb + 0.45 + L.ENEMIES[e.type].head.f * 1.4, tt = hh ? th : Math.min(tb, th); if (tt < hitD) { hitD = tt; hit = e; head = hh; }
    }
    for (const p of ents.pl.values()) { if (p.flags & 14) continue; const c = cur(p, now); const tb = L.raySphere(o, d, { x: c.x, y: c.y + 1, z: c.z }, 0.52), th = L.raySphere(o, d, { x: c.x, y: c.y + 1.62, z: c.z }, 0.27); const tt = Math.min(tb, th); if (tt < hitD) { hitD = tt; hit = p; head = th <= tb + 0.45; } }
    return { d: hitD, hit, head };
  }

  // ---- gun feel (the numbers are in gunfeel.js): the kick that settles, the bloom, the gun's weight in your hands,
  // brass, marks on the walls, and what a round does to whatever it hits
  const aimS = L.newAim();
  const gf = { lastP: 0, lastY: 0, steerAt: -9, turnP: 0, turnY: 0, mx: 0, pulse: 0, ret: 1, since: 9, firedId: null, ejectAt: -1, cycSaid: true, throwT: 0, rlP: 0, rlId: null, flashK: 1, flashRoll: 0, tink: 0, wasAir: false, lastVy: 0, heardAt: 0 };
  const spr = Object.fromEntries(['back', 'rise', 'roll', 'twist', 'swx', 'swy', 'lean', 'dip'].map((k) => [k, { x: 0, v: 0 }]));
  const casings = ['brass', 'shell'].flatMap((kind) => vm.casings[kind].map((m) => ({ m, kind, life: 0, vx: 0, vy: 0, vz: 0, sx: 0, sz: 0 })));
  for (const c of casings) { c.m.scale.setScalar(0.55); vmRig.add(c.m); }
  vmRig.add(vm.glow);
  if (ultra) for (const c of casings) c.m.material = vm.rifle.children[0].material;
  // pops: quick bright flashes out in the world (someone else's muzzle, a round landing)
  const popGeo = new THREE.OctahedronGeometry(1, 0);
  const pops = Array.from({ length: 20 }, () => { const m = new THREE.Mesh(popGeo, new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.9, depthWrite: false })); m.visible = false; m.life = 0; m.dur = 0.06; m.size = 0.1; scene.add(m); return m; });
  let popNext = 0;
  function pop(x, y, z, color = 0xffe9a0, size = 0.12, dur = 0.06) {
    const m = pops[popNext]; popNext = (popNext + 1) % pops.length;
    m.material.color.setHex(color); m.position.set(x, y, z); m.rotation.set(R() * 3, R() * 3, R() * 3); m.size = size; m.dur = m.life = dur; m.scale.setScalar(size); m.material.opacity = 0.9; m.visible = true;
  }
  const scars = impactScars(scene, rich);
  // where a round meets the world: the spot, and which way that bit of wall or ground faces
  function surface(o, d, dist) {
    const at = (dd, s) => ({ x: o.x + dd.x * s, y: o.y + dd.y * s, z: o.z + dd.z * s });
    const hard = wallDist(o, d, dist + 1, true);
    if (hard > dist + 0.05) { // the ground: wallDist finds it in half-metre steps, so back up to the surface, then read the slope
      let lo = Math.max(0, dist - 0.5), hi = dist;
      for (let i = 0; i < 6; i++) { const mid = (lo + hi) / 2, q = at(d, mid); if (q.y < terrain(q.x, q.z)) hi = mid; else lo = mid; }
      const p = at(d, lo), e = 0.2, h = terrain(p.x, p.z), nx = -(terrain(p.x + e, p.z) - h) / e, nz = -(terrain(p.x, p.z + e) - h) / e, l = Math.hypot(nx, 1, nz);
      return { p, n: { x: nx / l, y: 1 / l, z: nz / l } };
    }
    // a wall or a rock: two more rays, a hair to the side and a hair above, give the face; at an edge they disagree and the mark just faces the shooter
    const p = at(d, hard), rl = Math.hypot(d.x, d.z) || 1, r = { x: -d.z / rl, y: 0, z: d.x / rl }, u = { x: -d.y * d.x / rl, y: rl, z: -d.y * d.z / rl };
    const side = (v) => { const dd = { x: d.x + v.x * 0.012, y: d.y + v.y * 0.012, z: d.z + v.z * 0.012 }, l = Math.hypot(dd.x, dd.y, dd.z); dd.x /= l; dd.y /= l; dd.z /= l; const s = wallDist(o, dd, hard + 2, true); return Math.abs(s - hard) < 0.3 ? at(dd, s) : null; };
    const a = side(r), b = a && side(u);
    let n = { x: -d.x, y: -d.y, z: -d.z };
    if (b) {
      const ax = a.x - p.x, ay = a.y - p.y, az = a.z - p.z, bx = b.x - p.x, by = b.y - p.y, bz = b.z - p.z;
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz);
      if (l > 1e-9) { if (nx * d.x + ny * d.y + nz * d.z > 0) { nx = -nx; ny = -ny; nz = -nz; } n = { x: nx / l, y: ny / l, z: nz / l }; }
    }
    return { p, n };
  }
  // a round lands on a wall or the ground: a puff of dust, a spark, and a mark that stays a while
  function scuff(o, d, dist, size = 0.1, dust = touch ? 3 : 5) {
    const proxy = surface(o,d,dist);
    const patch = scars.conform(world,o,d,dist,size,proxy.p);
    const {p,n} = patch || proxy;
    pots.impact(p);
    if (rich && dist < 42) {
      if (Math.abs(n.y) < .45 && hardImpact(p)) {
        // Throw sparks back along the reflected shot, without another hit test.
        const dot = 2*(d.x*n.x+d.y*n.y+d.z*n.z);
        const q = { x:p.x+d.x-dot*n.x, y:p.y+d.y-dot*n.y, z:p.z+d.z-dot*n.z };
        tracer(p,q,0xffad55,0);
        emit(p.x,p.y,p.z,5,GOLD,{look:'spark',speed:4,up:2,life:.32,g:8});
      } else {
        emit(p.x,p.y,p.z,4,DUST,{look:'paper',speed:2.8,up:1.7,life:.4,g:9,size:.34});
      }
    }
    emit(p.x + n.x * 0.06, p.y + n.y * 0.06, p.z + n.z * 0.06, dust, DUST, { speed: 1.6, up: 1.2, life: 0.6, g: 5 });
    pop(p.x + n.x * 0.05, p.y + n.y * 0.05, p.z + n.z * 0.05, 0xfff1c0, size * 1.5 * Math.min(1, dist / 3), 0.06); // smaller up close, where it would fill the view
    if (patch !== undefined) return; // no floating stamp if the ray missed the visible mesh
    // the mark only goes where the wall you see is the wall the map knows: flat walls and the ground. A boulder is a
    // rough box to the map and the canyon face is lumpier than its slab, so a mark there would float or sink.
    const q = { x: p.x, z: p.z }; collide(q, 0.01, p.y - 0.5, 1);
    if (Math.hypot(q.x - p.x, q.z - p.z) < 0.06 && p.x > BOUNDS.x0 + 0.1 && p.x < BOUNDS.x1 - 0.1 && p.z > BOUNDS.z0 + 0.1 && p.z < BOUNDS.z1 - 0.1) scars.mark(p, n, size);
  }
  // whatever got hit rocks back from the round and straightens up again. Looks only: the server moves the body.
  function rock(e, dx, dz, k) {
    const l = Math.hypot(dx, dz) || 1, st = L.ENEMIES[e.type], wt = st.heavy ? 0.25 : st.etereo ? 0.3 : e.type === 'cucuy' ? 0.5 : 1;
    e.hitK = Math.min(1.4, (e.hitK > 0 ? e.hitK : 0) + k * wt); e.hitX = dx / l; e.hitZ = dz / l; e.hitTw = (R() - 0.5) * 0.5; e.rockAt = t;
  }
  function hitReact(e, m, c, dt) {
    if (e.flash === 1 && t - (e.rockAt ?? -9) > 0.45) rock(e, Math.sin(c.yaw), Math.cos(c.yaw), 0.5); // somebody else's round, or a blast: back off its heels
    const k = e.hitK; if (!(k > 0)) return;
    e.hitK = Math.max(0, k - dt * (k > 0.6 ? 5 : 3.2));
    const s = Math.min(1, k), lean = e.hitX * Math.sin(c.yaw) + e.hitZ * Math.cos(c.yaw) > 0 ? 1 : -1; // hit from behind, it pitches forward instead
    m.root.position.x += e.hitX * s * 0.16; m.root.position.z += e.hitZ * s * 0.16;
    m.root.rotation.x += lean * s * 0.28; m.root.rotation.y += e.hitTw * s;
  }
  // one of my rounds lands (r from aimRay): what it hit rocks back and sheds confetti; a wall coughs dust and keeps the mark
  function strike(o, d, r, id, reach, share = 1) {
    const hp = { x: o.x + d.x * r.d, y: o.y + d.y * r.d, z: o.z + d.z * r.d };
    if (r.hit) {
      if (id==='carabina') plasmaBurst(hp.x,hp.y,hp.z,0x67ff9c,d,.68);
      else if (id==='aguijon') plasmaBurst(hp.x,hp.y,hp.z,0xff5ce0,d,.52);
      else if (id==='arpon') pop(hp.x,hp.y,hp.z,0xffad38,.19,.09);
      else emit(hp.x, hp.y, hp.z, share < 1 ? 3 : 6, id === 'chispas' ? [[0.5, 1, 0.4], [0.8, 1, 0.6]] : PICADO, { speed: share < 1 ? 2 : 2.5, up: 1, life: share < 1 ? 0.4 : 0.5 });
      if (r.hit.type) { rock(r.hit, d.x, d.z, L.feelOf(id).hit * share); if (r.head) pop(hp.x, hp.y, hp.z, 0xffe36a, 0.2 * Math.min(1, r.d / 4), 0.09); }
    } else if (r.d < reach - 0.05) {
      const w = waterHit(o, d, r.d);
      if (w) splash(w, id === 'francotirador' ? 1.5 : id === 'laser' ? 1.3 : share < 1 ? 0.85 : 1);
      else if(id!=='laser') scuff(o, d, r.d, id === 'francotirador' ? 0.16 : share < 1 ? 0.07 : 0.1, share < 1 ? 2 : undefined);
    }
    return hp;
  }
  // spent brass (or a shell) out of the port: a glint across the corner of the view, then a tinkle
  function eject(kind) {
    const c = casings.find((q) => q.kind === kind && q.life <= 0), g = vm.guns[P.current];
    if (!c || !g || !kind) return;
    c.life = 0.55; c.m.visible = true; c.m.position.set(g.position.x + 0.03, g.position.y + 0.045, g.position.z - 0.02); c.m.rotation.set(R() * 3, R() * 3, R() * 3);
    c.vx = 0.5 + R() * 0.45; c.vy = 1 + R() * 0.45; c.vz = 0.1 + R() * 0.25; c.sx = 12 + R() * 10; c.sz = 8 + R() * 10;
    if (kind === 'shell' || L.WEAPONS[P.current].rate < 5 || (gf.tink = (gf.tink + 1) % 3) === 0) sfx('casing', kind, 0.32 + R() * 0.2);
  }
  // Resolve after recoil, body animation and both camera projections have
  // settled for this frame. Hit tests still use the original aim ray.
  function focusEnd() {
    const o=eye(), d=fwd(), reach=L.WEAPONS.haz.range*1.5;
    const r=aimRay(o,d,reach);
    return { x:o.x+d.x*r.d, y:o.y+d.y*r.d, z:o.z+d.z*r.d, contact:r.d<reach-.05 };
  }
  function drawBursts() {
    for (const { by, id, F, targets, seen, o } of bursts) {
      // Through a scope the gun is hidden. Looking end-on down a tracer
      // at the eye draws its white end cap over the entire reticle.
      if (by === myId && scoped() && id!=='laser' && id!=='arpon') continue;
      const mz = by===myId && scoped()
        ? new THREE.Vector3(.23,-.22,-.68).applyQuaternion(camera.quaternion).add(camera.position)
        : muzzleOf(by) || o;
      for (const b of targets) {
        if (id === 'laser') beam(mz, b);
        else tracer(mz, b, TRACER[id], F.streak);
      }
      if (rich && seen && F.flash > 0 && id !== 'laser' && near(mz.x,mz.z,26)) {
        emit(mz.x,mz.y,mz.z,3,GOLD,{speed:2.1,up:.35,g:3,life:.102,look:'spark',size:.47});
      }
      if (seen) pop(mz.x, mz.y, mz.z, FLASH[id], 0.16 * F.flash, 0.05);
    }
    bursts.length = 0;
  }
  // somebody else's gun: quieter and duller the farther off it is, and never a whole firing line in one frame
  function heard(id, x, z) {
    const dist = Math.hypot(x - pos.x, z - pos.z), now = performance.now();
    const range=id==='laser'?165:75;
    if (dist > range || now - gf.heardAt < 40) return;
    gf.heardAt = now; sfx('gun', id, Math.min(0.95, Math.pow(1 - dist / range, 1.4) + 0.05), Math.max(0, Math.min(1, (dist - 10) / 55)), 0, panTo(x, z));
  }
  // every frame: the springs, the pump and the bolt, brass in the air, tracers in flight, pops
  function gunFx(dt) {
    const id = P.current, F = L.feelOf(id), calm = reduceMotion ? 0 : 1, lim = (v, m) => Math.max(-m, Math.min(m, v));
    gf.since += dt; gf.pulse = Math.max(0, gf.pulse - dt * 9); vmKick = Math.max(0, vmKick - dt * 14); swapK = Math.min(1, swapK + dt / 0.34); if (swapK >= 1) swapFrom = null; gf.throwT = Math.max(0, gf.throwT - dt);
    gf.ret = L.reticleScale(aimS, id, { air: !onGround && !me?.seat, pulse: gf.pulse });
    if (mode !== 'playing') gf.turnP = gf.turnY = gf.mx = 0;
    // the gun's weight: it comes home on its spring, trails the view when you turn, leans when you strafe, floats when you fall and thumps when you land
    for (const k of ['back', 'rise', 'roll', 'twist']) L.spring(spr[k], 0, F.stiff, F.damp, dt);
    L.spring(spr.swx, calm * lim(gf.turnY * 0.011, 0.04), 110, 15, dt); L.spring(spr.swy, calm * lim(-gf.turnP * 0.009, 0.03), 110, 15, dt);
    L.spring(spr.lean, calm * -gf.mx * 0.06, 60, 12, dt);
    const air = !onGround && !me?.seat;
    if (gf.wasAir && !air && calm) spr.dip.v -= Math.min(1.2, Math.abs(gf.lastVy) * 0.1);
    L.spring(spr.dip, air ? calm * lim(-vy * 0.006, 0.04) : 0, 140, 14, dt);
    gf.wasAir = air; gf.lastVy = vy;
    // the pump or the bolt is worked a beat after the round, and the empty leaves with it
    if (gf.firedId === id && F.cycle && !gf.cycSaid && gf.since >= F.cycle[1]) { gf.cycSaid = true; sfx('mech', F.cycle[0]); }
    if (gf.ejectAt >= 0 && gf.since >= gf.ejectAt) { gf.ejectAt = -1; if (gf.firedId === id) eject(F.eject); }
    for (const c of casings) {
      if (c.life <= 0) continue;
      c.life -= dt; if (c.life <= 0) { c.m.visible = false; continue; }
      c.vy -= 6.5 * dt; c.m.position.x += c.vx * dt; c.m.position.y += c.vy * dt; c.m.position.z += c.vz * dt; c.m.rotation.x += c.sx * dt; c.m.rotation.z += c.sz * dt;
    }
    for (const m of tracers) {
      const f = m.fly; if (!m.visible || !f) continue;
      f.head += f.speed * dt; const tail = Math.max(0, f.head - f.streak), head = Math.min(f.len, f.head);
      if (tail >= f.len) { m.visible = false; m.fly = null; continue; }
      const mid = (tail + head) / 2; m.position.set(f.ax + f.dx * mid, f.ay + f.dy * mid, f.az + f.dz * mid); m.scale.z = Math.max(0.01, head - tail); m.life = 1;
    }
    for (const m of pops) {
      if (!m.visible) continue;
      m.life -= dt; if (m.life <= 0) { m.visible = false; continue; }
      const k = m.life / m.dur; m.scale.setScalar(m.size * (1.7 - 0.7 * k)); m.material.opacity = 0.9 * k;
    }
  }

  function shoot(id = P.current, meta = null) {
    const w = L.WEAPONS[id], F = L.feelOf(id), slot = P.weapons[id];
    const o = eye(), f = fwd(); // aim first: the kick lands after the round is out
    if (w.kind === 'flame') sfx('flame', myId);
    else if (id!=='haz') sfx('gun', id, 1, 0, slot && w.mag >= 6 && !w.mounted && !w.heat ? Math.max(0, 1 - slot.mag / (w.mag * 0.25)) : 0, 0, w.heat ? 1-slot.mag/w.mag : 0); // the last quarter of a magazine sounds like it
    // bloom: tight for the first round, opening while the trigger is held (the reticle shows it)
    const spread = (w.spread || 0) * L.spreadMult(aimS, id) * (onGround ? 1 : 1.6) * (scopeKind() === 'optic' ? 0.16 : scoped() ? 0.2 : zoom ? 0.65 : 1);
    // the kick: up and a little sideways, and the weapons block of update() gives it back. Reduced motion keeps the
    // camera still; on a phone it is a third as strong, and skipped altogether while a finger is steering.
    const kick = L.kickAim(aimS, id, R, reduceMotion || (PAD && t - gf.steerAt < 0.12) ? 0 : (scoped() ? 0.5 : 1) * (PAD ? 0.35 : 1));
    pitch = Math.min(1.45, pitch + kick.up); yaw -= kick.side;
    // the gun in your hands
    // Tracers and the flash both read this anchor after the pose settles.
    if (w.paired) vm.muzzle[id].x *= -1;
    vmKick = 1; gf.pulse = 1; gf.since = 0; gf.firedId = id; gf.cycSaid = !F.cycle; gf.flashK = F.flash * (0.8 + R() * 0.4); gf.flashRoll = R() * Math.PI;
    spr.back.x += F.vm[0]; spr.rise.x += F.vm[1] * (0.85 + R() * 0.3); spr.roll.x += (R() - 0.5) * 2 * F.vm[2]; spr.twist.x += (R() - 0.5) * F.vm[2];
    if (F.shake) shake = Math.max(shake, F.shake);
    if (F.eject) { if (F.ejectAt) gf.ejectAt = F.ejectAt; else eject(F.eject); }
    const projKind = meta === 'c' || w.kind === 'pellets' || w.kind === 'rocket' || w.kind === 'needle' || w.kind === 'grenade_shot' || w.kind === 'fuel_rod' || w.kind === 'bolt';
    const aim = projKind ? f.clone() : new THREE.Vector3(f.x + (R() - 0.5) * 2 * spread, f.y + (R() - 0.5) * 2 * spread, f.z + (R() - 0.5) * 2 * spread).normalize();
    const targets = [];
    if (meta === 'c') {
      emit(o.x + aim.x * 0.7, o.y + aim.y * 0.7 - 0.1, o.z + aim.z * 0.7, touch ? 8 : 14, [[0.5, 1, 0.35], [0.85, 1, 0.65]], { speed: 4, up: 0.4, life: 0.3 });
    } else if (w.kind === 'pellets') { // the server rolls the real spread; draw our own
      for (let i = 0; i < w.pellets; i++) {
        const d = new THREE.Vector3(f.x + (R() - 0.5) * 2 * w.spread, f.y + (R() - 0.5) * 2 * w.spread, f.z + (R() - 0.5) * 2 * w.spread).normalize();
        targets.push(strike(o, d, aimRay(o, d, w.range * 1.6), id, w.range * 1.6, 1 / 3));
      }
    } else if (w.kind === 'flame') {
      flames.pulse(myId, t, o, f);
      if (!reduceMotion) {
        const r = Math.min(4, wallDist(o, f, w.range));
        emit(o.x+f.x*r, o.y+f.y*r, o.z+f.z*r, 2, MARIGOLD, { speed: 1.8, up: 2, life: .42, g: 2 });
      }
    } else if (w.kind === 'stream') {
      const reach=w.range*1.5, r=aimRay(o,aim,reach);
      const end=aim.clone().multiplyScalar(r.d).add(o);
      const power=alien.focus(myId,t,o,end,r.hit);
      sfx('focus',myId,1,0,power);
      if (!reduceMotion && r.d<reach-.05)
        emit(end.x,end.y,end.z,4,[[.22,.94,1],[.83,1,1]],{speed:3,up:1,life:.17,g:2,look:'spark'});
    } else if (!w.kind || w.kind === 'beam' || w.kind === 'needle_rifle') {
      const reach = Math.min(220, (w.range || 140) * 1.5), hp = strike(o, aim, aimRay(o, aim, reach), id, reach);
      if (w.kind==='beam') {
        const dist=wallDist(o,aim,reach);
        if (dist<reach-.05) scars.laser(world,o,aim,dist);
        targets.push({ x:o.x+aim.x*dist, y:o.y+aim.y*dist, z:o.z+aim.z*dist });
        blastShake.hit(performance.now()/1000,.006);
      } else targets.push(hp);
    }
    if (targets.length) bursts.push({ by: myId, id, F, targets, o });
    const ev = ['s', +o.x.toFixed(2), +o.y.toFixed(2), +o.z.toFixed(2), +aim.x.toFixed(4), +aim.y.toFixed(4), +aim.z.toFixed(4)];
    if (meta) ev.push(meta);
    pending.push(ev);
  }
  // a streak that flies from the muzzle to where the round landed (gunFx moves it), in 60 to 120 ms whatever the
  // distance so it is always seen. streak 0, or a shot at arm's length, draws the whole line at once.
  function tracer(a, b, color = 0xffe08a, streak = 6) {
    const m = tracers[trNext]; trNext = (trNext + 1) % tracers.length;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz), wide = color === 0xffffff ? 2 : 1;
    m.material.color.setHex(color); m.visible = true;
    if (!streak || len < 1.5) { m.fly = null; m.position.set(a.x + dx / 2, a.y + dy / 2, a.z + dz / 2); m.scale.set(wide, wide, Math.max(0.01, len)); m.lookAt(b.x, b.y, b.z); m.life = wide > 1 ? 0.18 : 0.05; return; }
    const run = Math.min(streak, len * 0.7);
    m.fly = { ax: a.x, ay: a.y, az: a.z, dx: dx / len, dy: dy / len, dz: dz / len, len, streak: run, head: run * 0.5, speed: len / Math.min(0.12, Math.max(0.06, len / 230)) };
    // Show the first stretch touching the barrel even on slow frames.
    const mid = m.fly.head / (2 * len);
    m.position.set(a.x + dx * mid, a.y + dy * mid, a.z + dz * mid);
    m.lookAt(b.x, b.y, b.z); m.scale.set(0.8, 0.8, m.fly.head); m.life = 1;
  }
  function beam(a, b) {
    const m = beams[bmNext]; bmNext = (bmNext + 1) % beams.length;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz);
    m.position.set(a.x + dx / 2, a.y + dy / 2, a.z + dz / 2); m.scale.set(1, 1, Math.max(0.01, len)); m.lookAt(b.x, b.y, b.z); m.visible = true; m.life = .38;
    if(len<219) {
      const dir={x:dx/(len||1),y:dy/(len||1),z:dz/(len||1)};
      pop(b.x-dir.x*.09,b.y-dir.y*.09,b.z-dir.z*.09,0xff4824,.48,.17);
      plasmaBurst(b.x,b.y,b.z,0xff5121,dir,1.45);
      sfxAt('laserImpact',b.x,b.z,90);
    }
  }
  function throwNade() {
    const left = (k) => (P.nades[k] || 0) - spent[k];
    let kind = nadeKind; if (left(kind) <= 0) kind = kind === 'frag' ? 'sticky' : 'frag';
    if (left(kind) <= 0) { sfx('empty'); return; }
    spent[kind]++; sfx('throw'); gf.throwT = 0.3; spr.dip.v -= 0.35;
    const o = eye(); pending.push(['g', +o.x.toFixed(2), +o.y.toFixed(2), +o.z.toFixed(2), kind]);
  }
  // The radio is the only coded device.
  function openKeypad() {
    if (keypad || !root) return;
    const title = englishOn ? 'ORBITAL CODE' : 'CÓDIGO ORBITAL';
    const el = document.createElement('div'); el.className = 'elh-keypad';
    el.innerHTML = `<div class="kp-title">${title}</div><div class="kp-screen"></div><div class="kp-keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'].map((k) => `<button type="button" data-k="${k}">${k}</button>`).join('')}</div><div class="kp-hint">${PAD ? (englishOn ? 'TAP OUTSIDE TO LEAVE' : 'TOCA AFUERA PARA SALIR') : englishOn ? 'TYPE IT · ENTER · ESC TO LEAVE' : 'TECLÉALO · ENTER · ESC PARA SALIR'}</div>`;
    el.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); const b = ev.target.closest('button'); if (b) { ev.preventDefault(); keypadKey(b.dataset.k); } else if (ev.target === el) closeKeypad(); });
    root.appendChild(el); keypad = { el, code: '', relock: document.pointerLockElement === canvas }; paintKeypad();
    input.fire = false; input.keys.clear(); zoom = false;
    if (keypad.relock) document.exitPointerLock?.();
  }
  function closeKeypad() {
    if (!keypad) return;
    const { el, relock } = keypad;
    el.remove(); keypad = null;
    if (relock && mode === 'playing' && document.hasFocus()) lock();
  }
  function paintKeypad() { if (keypad) keypad.el.querySelector('.kp-screen').textContent = (keypad.code + '____').slice(0, 4).split('').join(' '); }
  function keypadKey(k) {
    if (!keypad) return;
    if (k === 'OK') { if (keypad.code.length === 4) { pending.push(['code', keypad.code, 'orbital']); keypad.sent = keypad.code; } return; }
    if (k === '⌫') keypad.code = keypad.code.slice(0, -1);
    else if (/^\d$/.test(k) && keypad.code.length < 4) { keypad.code += k; keypad.el.classList.remove('wrong'); sfx('beep'); }
    paintKeypad();
  }
  function orbitalExplode(x, y, z, big = false) {
    const dd=Math.hypot(x-pos.x,z-pos.z), far=Math.min(1,Math.max(0,(dd-16)/110));
    const booth=inRadio(pos.x,pos.y,pos.z), sheltered=inOrbitalShelter(pos.x,pos.y,pos.z);
    const vol=booth ? 1.08-.37*far : sheltered ? .82-.23*far : volTo(x,z,155);
    sfx('orbitalBoom',panTo(x,z),vol,far,sheltered,big,dd,booth);
    // An angular kick remains visible across the valley. In the booth,
    // leave out the extra positional jitter so the window stays readable.
    const strength = (big ? .008 : .0055) * (1 - .3 * far);
    blastShake.hit(performance.now()/1000 + orbitalDelay(dd), strength);
    if (!booth) shake = Math.max(shake, sheltered ? (big ? .65 : .42) : Math.max(.38, (big ? 1.55 : 1.25) - dd/95));
    if (sheltered && big && !reduceMotion && !booth) {
      emit(pos.x+(R()-.5)*4,pos.y+2.2,pos.z+(R()-.5)*4,touch?4:9,DUST,
        {speed:.7,up:-.4,life:1.5,g:3.5,drag:1.2,look:'puff'});
    }
    const small=touch || gfxTier==='low', scale=big?5.55:3.95;
    const wy=waterAt(x,z), wet=wy!==null && y<wy+2.5;
    if (rich && wy===null) world.traces.burn(x,z,big?6.6:4);
    if (wet) waterBlast(x,wy,z,big?4.5:3,false);

    // Specify final radius independently of lifetime in the shared pool.
    const impactAt=performance.now();
    function burst(geo,look,tint,height,life,radius,op) {
      const m=blastMesh(look,geo,tint,op,x,y+height,z);
      const b={m,life,dur:life,big:(radius-1)/life,op,ease:true,impactAt};
      blasts.push(b);
      return b;
    }
    const glare=reduceMotion ? .28 : Math.min(1,dd/13);
    burst(orbitalBeamGeo,'lance',0xfff7ef,42.5,.36,big?2.25:1.72,.94*glare);
    burst(coreGeo,'addBoth',0xffefab,1.2,.22,scale*1.73,.76*glare);
    burst(plumeGeo,'cloud',0xff5110,scale*.81,.89,scale*5.35,1);
    burst(plumeGeo,'cloud',0xffd161,scale*.6,.58,scale*4.22,.97).m.renderOrder=1;
    burst(ringGeo,'plain',0xffc66e,.2,.92,ORBITAL.blastRadius*(big?1.85:1.41),.5*glare).m.rotation.x=-Math.PI/2;
    if (!reduceMotion) {
      // Lobes rise at different speeds. A rolling skirt follows the
      // pressure wave while the smoke column hangs above the fireball.
      const count=small ? 5 : big ? 13 : 9;
      for(let i=0;i<count;i++) {
        const skirt=i%4===0, smoke=i%4===1;
        const a=i*2.4+R()*.68, r=scale*(skirt?1.26:.36+R()*.94);
        const dx=Math.sin(a)*r, dz=Math.cos(a)*r;
        const tint=skirt ? (wet?0xc2eaff:0xc19767) : smoke ? 0x604b43 : i%2?0xff7115:0xffb236;
        const life=skirt?1.26:smoke?2.7:1.08+R()*.71;
        const b=burst(plumeGeo,'cloud',tint,skirt?.67:scale*.64,life,scale*(skirt?2.2:3.62),skirt?.67:.97);
        b.m.position.x+=dx; b.m.position.z+=dz;
        b.rise=skirt ? 2.8 : (smoke ? 4.85 : 3.85)*scale*(.72+R()*.64);
        b.spin=R()*6;
        b.driftX=dx*(skirt?1.52:.49); b.driftZ=dz*(skirt?1.52:.49);
        b.cooling=skirt?.31:smoke?.58:1.89;
      }
      emit(x,y+1.3,z,small?32:big?92:67,[[1,.87,.28],[1,.46,.04],[1,.15,.018]],
        {speed:big?34:25,up:big?21:15,life:2.12,g:16,drag:.81,look:'spark',size:1.72});
      if(!wet) emit(x,y+1,z,small?10:32,[[.17,.096,.06],[.41,.25,.143]],
        {speed:20,up:18,life:2.26,g:19,drag:.63,look:'paper',size:1.87});
    }
    emit(x,y+1.8,z,small?13:big?38:26,SMOKE,
      {speed:7.5,up:9.2,life:3.86,g:-1.8,drag:1.13,look:'puff',size:2.22});
    if(blastLight && !reduceMotion && (!sheltered || (booth && dd>11))) {
      blastLight.color.setHex(0xff9c38);
      blastLight.position.set(x,y+5,z);
      blastLight.intensity=big?162:110;
    }
  }
  function explode(x, y, z, kind = 0) {
    const dd = Math.hypot(x - pos.x, z - pos.z);
    if (dd < 55) {
      const vol = volTo(x, z, 55), far = Math.max(0, (dd - 8) / 47), pan = panTo(x, z);
      if (kind === 4) sfx('slam', vol, far, pan);
      else if (kind!==3) sfx('boom', pan, vol, far, kind, dd);
    }
    const isRocket = kind === 2, scaleK = isRocket ? 1.45 : kind === 3 ? 1.18 : 1;
    const kick = Math.max(0, (isRocket ? .95 : kind === 4 ? .9 : .7) - dd / (isRocket ? 34 : 25));
    shake = Math.max(shake, kick);
    if (kind !== 4) blastShake.hit(performance.now()/1000, kick * .007);
    const wy = waterAt(x, z), under = wy !== null && y < wy - 0.02;
    if (wy !== null && y < wy + 2.2) waterBlast(x, wy, z, isRocket ? 1.35 : kind === 4 ? 0.6 : 1, under);
    if (under && kind !== 4) { // gone off in the creek: the water takes the fire, a white column goes up instead
      if (blastLight && dd < 55) { blastLight.color.setHex(0xdff8ff); blastLight.position.set(x, wy + 0.8, z); blastLight.intensity = 45; }
      return;
    }
    if (kind===3) {
      alien.shatter(t,x,y,z);
      plasmaBurst(x,y,z,0xff39ce,null,2.3);
      sfxAt('crystalHit',x,z,45);
      if (!reduceMotion) emit(x,y,z,touch ? 18 : 38,PINK,{speed:12,up:3,life:.52,g:8,look:'spark'});
      if (blastLight && !reduceMotion && dd<40) {
        blastLight.color.setHex(0xff34c9);
        blastLight.position.set(x,y+.4,z);
        blastLight.intensity=76;
      }
      return;
    }
    const explosive = kind===0 || kind===1 || kind===2 || kind===5;
    if (kind===6) {
      emit(x,y+.15,z,reduceMotion ? 6 : touch ? 24 : 45,ACID,{speed:6,up:4,life:.96,g:13,drag:.6,look:'puff'});
      emit(x,y+.2,z,12,ACID,{speed:2.7,up:1,life:.85,g:-1.1,look:'puff'});
      if (blastLight && dd<55) {
        blastLight.color.setHex(0x88ff12);
        blastLight.position.set(x,y+.8,z);
        blastLight.intensity = reduceMotion ? 14 : 59;
      }
      return;
    }
    if (!explosive) {
      const cols = kind===3 ? PINK : kind===4 ? DUST : [...PICADO,...MARIGOLD,[1,1,1]];
      emit(x,y+.2,z,touch ? 105 : 165,cols,{speed:kind===4 ? 7 : 9,up:kind===4 ? 2 : 5,life:1.9,g:5.5,drag:1.15});
    }
    const color = kind === 1 ? 0x7fe8ff : kind === 3 ? 0xff6ad0 : kind === 4 ? 0xd8b080 : isRocket ? 0xff7b29 : 0xffd27a;
    const gy = terrain(Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, x)), Math.max(BOUNDS.z0, Math.min(BOUNDS.z1, z)));
    const flash = (geo, look, col, atX, atY, atZ, life, big, op) => {
      const m = blastMesh(look, geo, col, op, atX, atY, atZ);
      blasts.push({ m, life, dur: life, big, op, ease: true });
      return m;
    };
    world.brush?.push(x,y,z,3.4*scaleK);
    if (rich && kind !== 4) {
      scars.blast(x,y,z,scaleK);
      if (wy === null && Math.abs(y-gy)<2.6) world.traces.burn(x,z,1.85*scaleK);
      for (const scorch of damagePaint) scorch(x,y,z);
    }
    if (kind === 4) { flash(ringGeo, 'plain', color, x, gy + 0.15, z, 0.32, 17, 0.85).rotation.x = -Math.PI / 2; return; }
    if (explosive) {
      flames.detonate(t,x,y,z,isRocket);
      if (!reduceMotion) {
        emit(x,y+.18,z,touch ? 12 : 24,kind===1 ? BLUE : MARIGOLD,
          {speed:17*scaleK,up:6,life:.65,g:15,drag:1.45,look:'spark'});
        // Ground bursts throw a low skirt of dust out ahead of the hot gas.
        const floor = groundAt(x,z,y);
        if (Math.abs(y-floor)<2.2 && wy===null && blasts.length < 44) {
          const count = touch ? 5 : 8;
          for (let i=0; i<count; i++) {
            const angle=i*2*Math.PI/count+R()*.32, speed=(3.8+R()*2)*scaleK;
            const m=blastMesh('cloud',plumeGeo,0xb59775,.57,x,floor+.18,z);
            blasts.push({m,life:.87,dur:.87,s0:.16,big:1.63*scaleK,op:.57,ease:true,
              spin:angle,rise:.94,cooling:.55,driftX:Math.sin(angle)*speed,driftZ:Math.cos(angle)*speed});
          }
        }
      }
      if (blastLight && dd<55) {
        blastLight.color.setHex(kind===1 ? color : 0xff9b44);
        blastLight.position.set(x,y+.85,z);
        blastLight.intensity = reduceMotion ? 18 : isRocket ? 138 : 78;
      }
      return;
    }
    if (rich) {
      // The core burns out quickly. The outer lobes roll up and cool to soot.
      flash(coreGeo,'addBoth',0xffefb9,x,y,z,.105,13*scaleK,.86);
      for (let i=0;i<7;i++) {
        const a = i*2.4, spread = (.3+i*.13)*scaleK;
        const dx = Math.cos(a)*spread, dz = Math.sin(a)*spread;
        const life = .48 + .095*i, smoke = i>4;
        const hue = smoke ? 0x645857 : kind===3 ? color : i%2 ? 0xff5712 : 0xffc052;
        const m = blastMesh('cloud',plumeGeo,hue,1,x+dx,y+.18,z+dz);
        m.renderOrder = 8-i;
        if (!smoke) m.material.color.multiplyScalar(3.5);
        blasts.push({m,life,dur:life,big:2.55*scaleK/life,s0:.32,op:smoke ? .71 : 1,
          ease:true,spin:a,rise:(smoke?5.4:2.6)*scaleK,driftX:dx,driftZ:dz});
      }
    } else {
      flash(coreGeo, 'addBoth', 0xfffbe6, x, y, z, 0.14, 22 * scaleK, 1).rotation.set(R() * 3, R() * 3, R() * 3);
      flash(flashGeo, 'add', color, x, y, z, 0.28, 16 * scaleK, 0.85).renderOrder = 1;
      flash(flashGeo, 'plain', color, x, y, z, 0.42, 14 * scaleK, 0.58).renderOrder = 2;
    }
    if (!reduceMotion && !rich) {
      const aura = flash(ringGeo, 'addBoth', color, x, y, z, 0.26, 23 * scaleK, 0.8);
      aura.quaternion.copy(camera.quaternion);
    }
    if (y - gy < 3.0) flash(ringGeo, 'plain', color, x, gy + 0.12, z, 0.46, 19 * scaleK, rich ? .24 : .72).rotation.x = -Math.PI / 2;
    emit(x, y + 0.3, z, touch ? 14 : 24, [[1, 0.96, 0.72], [1, 0.74, 0.26]], { speed: 14, up: 6, life: 0.6, g: 13, drag: 2.2, look: 'spark' });
    emit(x, y + 0.5, z, touch ? 10 : 14, SMOKE, { speed: 2.4, up: 2.2, life: 2.6, g: -1.4, drag: 1.35, look: 'puff' });
    emit(x, y + 0.35, z, touch ? 5 : 6, [[1, 0.55, 0.12], [1, 0.32, 0.06]], { speed: 2.2, up: 2.8, life: 0.9, g: -2.2, drag: 1.8, look: 'puff' });
    if (y - gy < 3.0) emit(x, gy + 0.2, z, touch ? 6 : 12, DUST, { speed: 6.5, up: 1.6, life: 1.1, g: 3, drag: 1.8, look: 'puff' });
    if (blastLight && dd < 55) { blastLight.color.setHex(color); blastLight.position.set(x, y + 0.8, z); blastLight.intensity = 75; }
  }
  function bash() { // F: the stock smack with whatever is in hand
    if (!L.tryMelee(P, t)) return;
    swing = 0; atk.kind = 'bash'; atk.t = 0; atk.dur = L.ATTACKS.bash.dur;
    sfx('whoosh'); pending.push(['m']);
  }
  // the machete and the hammer: pick the nearest thing in front within lunge range and close the gap fast
  function weaponSwing() {
    const id = P.current, w = L.WEAPONS[id], now = performance.now();
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    let best = null, bd = (w.lunge || 0) + (w.reach || 2.6);
    const consider = (c) => {
      const dx = c.x - pos.x, dy = c.y - pos.y, dz = c.z - pos.z, d = Math.hypot(dx, dz), l = Math.hypot(dx, dy, dz) || 1;
      if (d < bd && d > 0.01 && (dx * fx + dz * fz) / d > 0.7 && Math.abs(dy) < 2.5
        && wallDist({ x: pos.x, y: pos.y + 1.0, z: pos.z }, { x: dx / l, y: dy / l, z: dz / l }, l, true) >= l - 0.35) {
        bd = d; best = c;
      }
    };
    for (const e of ents.en.values()) consider(cur(e, now));
    for (const p of ents.pl.values()) if (!(p.flags & 14)) consider(cur(p, now));
    swing = 0;
    atk.combo = t - atk.lastAt < 0.85 ? (atk.combo + 1) % 2 : 0; atk.lastAt = t;
    atk.kind = w.slam ? 'slam' : (atk.combo === 0 ? 'slashR' : 'slashL');
    atk.t = 0; atk.dur = L.ATTACKS[atk.kind].dur;
    if (!me?.seat && best && bd > w.reach * 0.75) {
      lunge = { x: best.x, z: best.z, stop: w.reach * 0.6, until: t + Math.min(0.32, (bd - w.reach * 0.6) / 20 + 0.05) };
      pending.push(['L']); sfx('lunge');
    } else land();
  }
  function land() {
    const w = L.WEAPONS[P.current], alreadyRaised = !!lunge;
    lunge = null;
    pending.push(['m', 'w']); sfx(w.slam ? 'slam' : 'slash');
    if (w.slam) {
      shake = Math.max(shake, 0.5); swing = 0;
      // A lunge holds the raised pose. Standing swings need the full visible arc.
      atk.t = alreadyRaised ? atk.dur * L.ATTACKS.slam.raised : 0;
    }
    else shake = Math.max(shake, 0.1);
  }

  // ---- input
  const onKeyDown = (e) => {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const k = e.code;
    if (mode === 'playing' && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(k)) e.preventDefault();
    padOn = false;
    if (mode !== 'playing') { if (k === 'Enter' && mode === 'title') api.start(); return; }
    if (keypad) { // digits, rub out, enter; escape walks away from it
      e.preventDefault();
      const dg = /^(Digit|Numpad)(\d)$/.exec(k);
      if (dg) keypadKey(dg[2]); else if (k === 'Backspace') keypadKey('⌫'); else if (k === 'Enter' || k === 'NumpadEnter') keypadKey('OK'); else if (k === 'Escape' || k === 'KeyE') closeKeypad();
      return;
    }
    if (!input.keys.has(k)) { input.edges.add(k); if (k === 'KeyE') actTap = true; }
    input.keys.add(k);
  };
  const onKeyUp = (e) => input.keys.delete(e.code);
  const onMouseMove = (e) => { if (document.pointerLockElement === canvas && mode === 'playing') { input.look[0] += e.movementX; input.look[1] += e.movementY; } };
  const onMouseDown = (e) => {
    if (PAD || keypad || mode !== 'playing') return;
    padOn = false;
    if (e.button === 2) { if (zoomOf(P.current) && me?.st === 'alive' && me?.seat !== 'd') zoom = true; return; }
    if (e.button !== 0) return;
    input.fire = true; input.edges.add('trigger'); if (document.pointerLockElement !== canvas) lock();
  };
  const onMouseUp = (e) => { if (e.button === 0) input.fire = false; if (e.button === 2) zoom = false; };
  const onContext = (e) => e.preventDefault();
  const onWheel = () => { if (mode === 'playing') input.edges.add('Swap'); };
  // ---- a controller, when one is plugged in. Sticks and buttons send no events, so the pad is read once a frame;
  // its buttons land on the same edges and flags the keyboard and the touch pad use. padOn: the pad was the last
  // thing touched, so prompts name its buttons.
  let padWas = {}, padMove = [0, 0], padOn = false;
  function pollPad(dt) {
    let gp = null;
    try { for (const q of navigator.getGamepads?.() || []) if (q?.connected && (!gp || (q.mapping === 'standard' && gp.mapping !== 'standard'))) gp = q; } catch { /* not allowed here */ }
    const s = readGamepad(gp), h = s.held, went = (k) => h[k] && !padWas[k];
    const keyLeft = !!gp?.buttons?.[14]?.pressed;
    const bDown = gp?.buttons?.[13], bUp = gp?.buttons?.[12];
    const dDown = !!(bDown && (typeof bDown.value === 'number' ? bDown.value > 0.3 : bDown.pressed));
    const dUp = !!(bUp && (typeof bUp.value === 'number' ? bUp.value > 0.3 : bUp.pressed));
    if (s.move[0] || s.move[1] || s.look[0] || s.look[1] || dDown || dUp || keyLeft || GP_BUTTONS.some((k) => h[k])) padOn = true;
    padMove = mode === 'playing' ? s.move : [0, 0];
    if (mode === 'title') { if (went('jump') || went('pause')) api.start(); }
    else if (mode === 'lobby') { if (went('jump')) api.enter(); if (went('pause') && me?.host) api.begin(); }
    else if (mode === 'paused') { if (went('pause')) api.resume(); }
    else if (mode === 'playing') {
      const lx = s.look[0] * Math.abs(s.look[0]), ly = s.look[1] * Math.abs(s.look[1]); // squared: small corrections near the middle, a full turn at the rim
      if (lx || ly) { const d = lookDelta(lx * GP_TURN * dt, ly * GP_TURN * 0.7 * dt, { settings: controls, zoom, zoomBy: zoomOf(P.current) || 1, aiming: aimGripNow(), dt: dt * 1000 }); yaw += d.yaw; pitch += d.pitch; }
      if (h.fire !== !!padWas.fire) { input.fire = h.fire; if (!h.fire) input.fireHeld = false; }
      if (h.zoom !== !!padWas.zoom) zoom = h.zoom && !!zoomOf(P.current) && me?.st === 'alive' && me?.seat !== 'd';
      for (const k of ['jump', 'melee', 'swap', 'nadekind', 'grenade', 'crouch']) if (went(k)) input.edges.add(k);
      if (keyLeft && !padWas._left) input.edges.add('KeyK');
      if (dDown && !padWas._down) input.edges.add(me?.seat ? 'seat' : 'drop');
      if (dUp && !padWas._up) input.edges.add('equip');
      // X is the action while one is on offer (held, for the ones that take a moment), and reload when none is
      if (went('use')) { if (me?.pr) { input.keys.add('KeyE'); actTap = true; } else input.edges.add('reload'); }
      if (!h.use && padWas.use) input.keys.delete('KeyE');
      if (h.scores !== !!padWas.scores) onBoard(h.scores);
      if (went('pause')) pause();
    }
    padWas = { ...h, _left:keyLeft, _down: dDown, _up: dUp };
  }
  let lockedOnce = false, unlockAt = 0;
  const lock = () => { try { const r = canvas.requestPointerLock?.(); if (r?.catch) r.catch(() => {}); } catch { /* not allowed here */ } };
  const onLockChange = () => {
    if (document.pointerLockElement === canvas) { lockedOnce = true; return; }
    if (keypad) return; // the radio needs a free cursor without pausing the game
    unlockAt = performance.now(); input.fire = false; zoom = false;
    if (mode === 'playing' && lockedOnce) pause();
  };
  window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove); canvas.addEventListener('mousedown', onMouseDown); window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', onContext);
  canvas.addEventListener('wheel', onWheel, { passive: true });
  document.addEventListener('pointerlockchange', onLockChange);

  // touch pad: one pointerId router on the pad so the left-thumb stick, a right-thumb
  // look and FIRE never steal each other's fingers. Fold/resize only moves the pockets.
  const offs = [];
  let unbindPad = null, padLayout = { width: 0, height: 0, lookRight: 0, stick: null }, padKey = '', padEl = null, padSeen = {}, landLock = false;
  const padRoot = () => root.querySelector('[data-test=elhalo-pad]');
  const readSafe = () => {
    const cs = getComputedStyle(root.closest('.m-elh') || root);
    const n = (k) => parseFloat(cs.getPropertyValue(k)) || 0;
    return { l: n('--safe-l'), r: n('--safe-r'), t: n('--safe-t'), b: n('--safe-b') };
  };
  // Runs every frame the pad is up: the spots are only rewritten when the pad's size or the
  // safe area changes (rotate, fold, resize), then the buttons catch up with the match.
  function layoutPad() {
    const pad = padRoot();
    if (!pad || pad.hidden) return;
    const r = pad.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    const safe = readSafe(), key = `${r.width}|${r.height}|${safe.l}|${safe.r}|${safe.t}|${safe.b}`;
    if (key !== padKey || pad !== padEl) {
      if (pad !== padEl) padSeen = {};
      padKey = key; padEl = pad;
      const pockets = thumbPockets(r.width, r.height, safe);
      applyPadLayout(pad, pockets);
      padLayout = {
        ...pockets,
        stick: { left: pockets.stick.left, top: r.height - pockets.stick.bottom - pockets.stick.height, width: pockets.stick.width, height: pockets.stick.height },
      };
      lockLandscape();
    }
    syncPad(pad);
  }
  // what the pad's own buttons show: grenade counts, the sticky only when you hold one, crouch and scope latches
  const padSet = (pad, id, what, v) => {
    const key = id + what; if (padSeen[key] === v) return; padSeen[key] = v;
    const el = pad.querySelector(`[data-pad-btn="${id}"]`); if (!el) return;
    if (what === 'n') { const n = el.querySelector('b'); if (n) n.textContent = String(v); el.classList.toggle('empty', !v); }
    else el.classList.toggle(what, !!v);
  };
  function syncPad(pad) {
    if (adsHeld && (!L.WEAPONS[P.current]?.zoom || (me?.seat && me?.seat !== 'p'))) adsHeld = false; // the scope does not follow you onto another gun
    const frag = Math.max(0, (P.nades.frag || 0) - spent.frag), sticky = Math.max(0, (P.nades.sticky || 0) - spent.sticky);
    padSet(pad, 'grenade', 'n', frag || sticky); padSet(pad, 'grenade', 'sticky', !frag && sticky > 0); // one button: piñatas first, then stickies
    padSet(pad, 'ads', 'held', adsHeld);
  }
  function buttonRects() {
    const pad = padRoot();
    if (!pad) return [];
    const pr = pad.getBoundingClientRect(), out = [];
    for (const b of pad.querySelectorAll('[data-pad-btn]')) {
      if (!b.getClientRects().length) continue;
      const what = b.dataset.padBtn;
      if (what === 'act' && !b.classList.contains('ready')) continue;
      const r = b.getBoundingClientRect();
      out.push({ role: roleOf(what), id: what, round: what !== 'act', x: r.left - pr.left, y: r.top - pr.top, width: r.width, height: r.height });
    }
    return out;
  }
  const fullscreenEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  function requestFs() {
    const el = root.closest('.app') || root.closest('.m-elh') || root;
    if (!el || fullscreenEl()) return;
    try { (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => {}); } catch { /* not allowed */ }
  }
  // Android, once fullscreen and in a match: hold the screen sideways, so a phone with
  // auto-rotate off still gets the wide view. The lobby is left alone. iPhone has no such lock.
  function lockLandscape() {
    const pad = padRoot();
    if (landLock || !PAD || !pad || pad.hidden || !fullscreenEl()) return;
    try { const p = screen.orientation?.lock?.('landscape'); if (p?.then) { landLock = true; p.catch(() => { landLock = false; }); } } catch { /* not this browser */ }
  }
  const onFsChange = () => { if (fullscreenEl()) lockLandscape(); else landLock = false; };
  const tick = (ms = 8) => { if (controls.haptics) haptic(ms); };
  function detachPad() {
    if (unbindPad) { unbindPad(); unbindPad = null; }
    document.removeEventListener('fullscreenchange', onFsChange);
    if (landLock) { landLock = false; try { screen.orientation?.unlock?.(); } catch { /* nothing to undo */ } }
    padKey = ''; padEl = null;
    input.stick = [0, 0]; input.fire = false; input.act = false; adsHeld = false;
  }
  function attachPad() {
    const pad = padRoot();
    if (!pad || unbindPad) return;
    const pointers = createPointerMap();
    const pocket = () => pad.querySelector('[data-pad=stick]'), base = () => pad.querySelector('[data-pad=base]'), knob = () => pad.querySelector('[data-pad=knob]');
    const flash = (id, on) => pad.querySelector(`[data-pad-btn="${id}"]`)?.classList.toggle('on', on);
    let baseAt = null, swapHold = 0, swapDropped = false; // the stick ring's centre while a thumb is on it, in the stick pocket's own pixels
    const clearSwapHold = () => { if (swapHold) { clearTimeout(swapHold); swapHold = 0; } };
    const putBase = () => { const b = base(); if (b && baseAt) { b.style.left = `${baseAt.x}px`; b.style.top = `${baseAt.y}px`; } };
    document.addEventListener('fullscreenchange', onFsChange);
    const unbind = bindPad(pad, {
      pointers,
      layout: () => padLayout,
      buttons: buttonRects,
      onGesture: () => requestFs(),
      onStickStart(absX, absY) {
        const r = pocket()?.getBoundingClientRect();
        if (r) { baseAt = { x: absX - r.left, y: absY - r.top }; putBase(); base()?.classList.add('on'); }
        const k = knob(); if (k) k.style.transform = '';
        input.stick = [0, 0];
      },
      onStickMove(rec) {
        const c = stickFollow(rec.sx, rec.sy, rec.lastX, rec.lastY);
        if (baseAt && (c.x !== rec.sx || c.y !== rec.sy)) { baseAt.x += c.x - rec.sx; baseAt.y += c.y - rec.sy; rec.sx = c.x; rec.sy = c.y; putBase(); }
        const v = stickValue(rec.lastX - rec.sx, rec.lastY - rec.sy);
        const k = knob(); if (k) k.style.transform = `translate(${v.knobX}px, ${v.knobY}px)`;
        padOn = false; input.stick = [v.x, v.y];
      },
      onStickEnd() {
        input.stick = [0, 0]; baseAt = null;
        const k = knob(), b = base();
        if (k) k.style.transform = '';
        if (b) { b.classList.remove('on'); b.style.left = ''; b.style.top = ''; } // back to its idle spot
      },
      onLook(dx, dy, rec, dt) {
        const d = lookDelta(dx, dy, { settings: controls, zoom, zoomBy: L.WEAPONS[P.current]?.zoom || 1, aiming: aimGripNow(), dt });
        yaw += d.yaw; pitch = Math.max(-1.45, Math.min(1.45, pitch + d.pitch));
      },
      onFire(on) {
        padOn = false; input.fire = on; if (on) { input.edges.add('trigger'); tick(10); }
        // A short tap can begin and end between two frames.
        if (on && L.WEAPONS[P.current]?.kind === 'melee') input.edges.add('swing');
        flash('fire', on);
      },
      onAds(on, rec) { // tap to latch the scope, tap again to drop it; a long press or a drag is a peek
        if (on) { rec.wasOn = adsHeld; adsHeld = true; tick(); }
        else adsHeld = adsOnRelease(rec);
        flash('ads', on);
      },
      onAct(on) {
        input.act = on; if (on) { actTap = true; tick(); }
        flash('act', on);
      },
      onButton(id) {
        flash(id, true); setTimeout(() => flash(id, false), 180);
        tick();
        if (id === 'grenade') nadeKind = (P.nades.frag || 0) - spent.frag > 0 ? 'frag' : 'sticky'; // piñatas first, then stickies; an empty hand only clicks
        if (id === 'swap') {
          clearSwapHold(); swapDropped = false;
          swapHold = setTimeout(() => { swapHold = 0; swapDropped = true; tick(14); input.edges.add('drop'); }, 420);
          return;
        }
        input.edges.add(id);
      },
      onButtonUp(id) {
        if (id !== 'swap') return;
        clearSwapHold();
        if (!swapDropped) input.edges.add('swap');
        swapDropped = false;
      },
    });
    unbindPad = () => { clearSwapHold(); unbind(); };
    layoutPad();
  }
  offs.push(() => detachPad());
  if (PAD) attachPad();

  // ---- HUD by ref
  const H = {}; for (const el of root.querySelectorAll('[data-h]')) H[el.dataset.h] = el;
  const keyTap=e=>{ e.stopPropagation(); if(mode==='playing') input.edges.add('KeyK'); };
  H.keyDrop?.addEventListener('pointerdown',keyTap);
  const seatTap = e => { e.stopPropagation(); if (mode==='playing') input.edges.add('seat'); };
  H.seatSwitch?.addEventListener('click',seatTap);
  const prev = {};
  // the English behind a line of Spanish rides along on data-en, so the tooltip can show it
  const set = (k, prop, v, en) => { const key = k + prop; if (!H[k]) return; const shown = prop === 'text' && englishOn && v ? (en || TR(v) || v) : v; if (prev[key] !== shown) { prev[key] = shown; if (prop === 'text') H[k].textContent = shown; else if (prop === 'w') H[k].style.transform = `scaleX(${v})`; else if (prop.startsWith('.')) H[k].classList.toggle(prop.slice(1), v); else if (prop === 'rot') H[k].style.transform = `rotate(${v}rad)`; else if (prop === 'op') H[k].style.opacity = v; else if (prop === 'data-w') H[k].setAttribute('data-w', v); else if (prop.startsWith('--')) H[k].style.setProperty(prop, v); } if (en !== undefined) { const ek = key + ':en'; if (prev[ek] !== en) { prev[ek] = en; if (en) H[k].setAttribute('data-en', en); else H[k].removeAttribute('data-en'); } } };

  // ---- the motion tracker: a small radar of the horde, halo style. It only draws; it never eats a click.
  // The way you are looking is the top of the dial: every blip is placed by how far it is and which way it lies.
  const RADAR_RANGE = 28, RADAR_BLIPS = 40;
  const RADAR_ROLE = { melee: '#ffb14a', ranged: '#31c7c0', special: '#a06bff' };
  let radarCtx = null, radarSized = false, radarSweep = 0, radarEl = null;
  const radarCanvas = () => (H.radar && H.radar.isConnected ? H.radar : root.querySelector('[data-h="radar"]'));
  function drawRadar(now, dt) {
    const cv = radarCanvas(); if (!cv) return;
    if (radarEl !== cv) { radarEl = cv; radarCtx = cv.getContext('2d'); radarSized = false; }
    if (!radarCtx) radarCtx = cv.getContext('2d');
    const ctx = radarCtx; if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), size = cv.clientWidth || 104;
    if (!radarSized || cv.width !== Math.round(size * dpr)) { cv.width = Math.round(size * dpr); cv.height = Math.round(size * dpr); radarSized = true; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    if (!joined) return; // not in a match: no radar
    const cx = size / 2, cy = size / 2, rad = size / 2 - 3, k = rad / RADAR_RANGE;
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,226,160,0.22)';
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,226,160,0.12)';
    ctx.beginPath(); ctx.moveTo(cx - rad, cy); ctx.lineTo(cx + rad, cy); ctx.moveTo(cx, cy - rad); ctx.lineTo(cx, cy + rad); ctx.stroke();
    if (!reduceMotion) { // the sweep: a slow hand going round the dial (no hand if the room wants no motion)
      radarSweep = (radarSweep + dt * 1.15) % (Math.PI * 2);
      const g = ctx.createLinearGradient(cx, cy, cx + Math.cos(radarSweep) * rad, cy + Math.sin(radarSweep) * rad);
      g.addColorStop(0, 'rgba(255,214,120,0.3)'); g.addColorStop(1, 'rgba(255,214,120,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(radarSweep) * rad, cy + Math.sin(radarSweep) * rad); ctx.stroke();
    }
    // the horde: one blip each, coloured by what it does, brighter when it just moved
    const f = fwd(), fl = Math.hypot(f.x, f.z);
    const fx = fl > 0.01 ? f.x / fl : -Math.sin(yaw), fz = fl > 0.01 ? f.z / fl : -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw); // your right hand, on the dial
    let blips = 0;
    for (const e of ents.en.values()) {
      if (blips >= RADAR_BLIPS) break;
      const c = cur(e, now); if (!c) continue;
      const dx = c.x - pos.x, dz = c.z - pos.z, d = Math.hypot(dx, dz);
      if (d > RADAR_RANGE) continue;
      const moved = e.lastX === undefined ? 0 : Math.hypot(c.x - e.lastX, c.z - e.lastZ);
      e.lastX = c.x; e.lastZ = c.z;
      e.hot = moved > 0.04 ? 1 : Math.max(0, (e.hot || 0) - dt * 1.5);
      const sx = cx + (dx * rx + dz * rz) * k, sy = cy - (dx * fx + dz * fz) * k;
      ctx.globalAlpha = Math.max(0.3, 1 - d / RADAR_RANGE) * (0.55 + 0.45 * e.hot);
      ctx.fillStyle = RADAR_ROLE[L.ENEMIES[e.type]?.role || 'melee'] || RADAR_ROLE.melee;
      ctx.beginPath(); ctx.arc(sx, sy, 1.5 + 1.3 * e.hot, 0, Math.PI * 2); ctx.fill();
      blips++;
    }
    // PvP: teammates always show; anyone else only while they run or shoot (crouch-walk to stay off it)
    if (snap?.ph === 'pvp') for (const p of ents.pl.values()) {
      const f = p.flags || 0; if (f & 12) continue;
      const mate = snap.md === 'teams' && p.team === me?.team;
      if (!mate && ((f & 256 && !(f & 512)) || (!(f & 16) && (!(f & 1) || (f & L.CROUCH_FLAG))))) continue;
      const c = cur(p, now); if (!c) continue;
      const dx = c.x - pos.x, dz = c.z - pos.z, d = Math.hypot(dx, dz);
      if (d > RADAR_RANGE) continue;
      const sx = cx + (dx * rx + dz * rz) * k, sy = cy - (dx * fx + dz * fz) * k;
      ctx.globalAlpha = mate ? 0.9 : Math.max(0.45, 1 - d / RADAR_RANGE);
      ctx.fillStyle = mate ? '#6fb0ff' : '#ff4a3a';
      ctx.beginPath(); ctx.arc(sx, sy, mate ? 2.4 : 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // you: a little arrow in the middle, pointing where you look
    ctx.fillStyle = '#fff0c8';
    ctx.beginPath(); ctx.moveTo(cx, cy - 4.5); ctx.lineTo(cx + 3.2, cy + 3.5); ctx.lineTo(cx, cy + 1.4); ctx.lineTo(cx - 3.2, cy + 3.5); ctx.closePath(); ctx.fill();
  }
  // how hot the fight is: the horde on top of you, and the horde that is left. The music swells with it.
  let nextSpray = 0;
  function floodSplash(x,y,z) {
    if (!near(x,z,85)) return;
    const spray = z > 70 ? 3 : 6 + R()*3;
    emit(x,y+.1,z, touch ? 3 : 6, winter ? [[1,1,1],[.72,.87,1],[.33,.21,.12]] : WATER, { speed: 4, up: spray, life: 1.2, g: 10, drag: .8, look: 'spark' });
    emit(x,y+.2,z, 2, MIST, { speed: 2, up: 2.4, life: .9, g: .5, drag: 1.4, look: 'puff' });
  }
  const pipeImpact = (x,z) => sfxAt('pipeDrop', x, z, 8);
  let tension = 0;
  function tensionStep(dt) {
    let close = 0, alive = 0;
    for (const e of ents.en.values()) { alive++; const c = e.to; if (!c) continue; if (Math.hypot(c.x - pos.x, c.z - pos.z) < 20) close++; }
    const want = Math.min(1, (close / 5) * 0.65 + Math.min(1, alive / 18) * 0.35);
    tension += (want - tension) * Math.min(1, dt * 2.2);
    if (audio && audio.setTension) audio.setTension(tension);
    // The wind gets through the shaft first. The spillway comes into focus at the hatch.
    const climb = THREE.MathUtils.smoothstep(pos.y,4,26) *
      Math.max(THREE.MathUtils.smoothstep(-pos.x,34,40),THREE.MathUtils.smoothstep(-pos.z,63,76));
    if (audio && audio.setCreek) {
      if (mode === 'playing' && joined) {
        const cx = creekX(Math.max(BOUNDS.z0, Math.min(BOUNDS.z1, pos.z)));
        const dCreek = Math.abs(pos.x - cx), dFall = Math.hypot(pos.x, pos.z + 76);
        const creekV = Math.max(0, 1 - dCreek / 14) * 0.08 + Math.max(0, 1 - dFall / 24) * 0.14 + climb*.105;
        const spill = dFall < 24 || climb > .1;
        const targetX = spill ? 0 : cx, targetZ = spill ? -76 : pos.z;
        const pan = L.hitRelative(pos.x, pos.z, yaw, targetX, targetZ).pan;
        const age = floodAt ? performance.now()/1000 - floodAt : -1;
        const drain = Math.max(0,1-Math.hypot(pos.x,76-pos.z)/36);
        const wash = age > FLOOD.delay && age < FLOOD.duration
          ? Math.max(.16*Math.max(0,1-Math.abs(floodFront(age)-pos.z)/45),
            .2*drain*THREE.MathUtils.smoothstep(age,15,19)*THREE.MathUtils.smoothstep(FLOOD.duration-age,0,6)) : 0;
        const flow=tunnelFlow(pos,age);
        const rush=flow ? Math.max(.14*flow.depth,
          .32*Math.max(0,1-Math.abs(age-flow.arrival)/2.5)) : 0;
        audio.setCreek((winter ? 0 : creekV) + wash + rush, rush > wash ? 0 : wash > creekV ? panTo(0,76) : pan);
      } else audio.setCreek(0, 0);
    }
    if (audio && audio.setAmbience) {
      if (mode === 'playing' && joined) {
        audio.setAmbience({
          climb,
          machinery: pos.z < -41 && pos.x>23 && (pos.z<-70 || pos.x>40)
            ? Math.max(THREE.MathUtils.smoothstep(pos.x,40,50),THREE.MathUtils.smoothstep(pos.y,5,16))
            : bunkerCell(pos.x,pos.z) ? .92 : 0,
          night: nightK,
          combat: tension,
          indoors: ceilingAt(pos.x, pos.z, pos.y, 1.8) < pos.y + 8 ? 1 : 0,
        });
      } else audio.setAmbience({ active: false });
    }
  }

  function removeChile() {
    scene.remove(chileMesh);
    chileMesh.traverse(o=>{
      if (!o.isSprite) o.geometry?.dispose();
      o.material?.map?.dispose();
      o.material?.dispose();
    });
  }
  function syncChile(s) {
    let remaining=0;
    for (const [,id,left] of s.pw || []) if (id==='caballos') remaining=Math.max(remaining,left);
    // A late packet mustn't pull a galloping horse back up the creek.
    riverT=riverT>0 && remaining<riverT+.5 ? Math.min(riverT,remaining) : remaining;
    const ch = s.ch;
    if (!ch) {
      if (chileMesh) { removeChile(); chileMesh = null; chilePower = null; }
      return;
    }
    const [id, power, x, y, z] = ch;
    if (chilePower !== power || !chileMesh) {
      if (chileMesh) { removeChile(); }
      chileMesh = makeChile(power);
      scene.add(chileMesh);
      chilePower = power;
    }
    chileMesh.position.set(x,y,z);
  }
  function saySchnuttin() {
    sfx('schnuttin');
    schnuttinUntil = t + 3.6;
    if (audio?.hasFoley?.('voiceSchnuttin')) return;
    try {
      if (typeof speechSynthesis !== 'undefined') {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance('Last man schnuttin his pants');
        u.rate = 1.05; u.pitch = 1.15; u.volume = muted ? 0 : 1;
        speechSynthesis.speak(u);
      }
    } catch { /* TTS is a bonus; the synth line still plays */ }
  }
  function setMazo(on) {
    if (on === mazoOn) { if (on && audio && !muted) audio.mazoStart?.(); return; }
    mazoOn = on;
    mazoVm.visible = !!on;
    if (audio) {
      try { if (on && !muted) audio.mazoStart(); else audio.mazoStop(); } catch { /* optional */ }
    }
  }
  // Use the replicated power clock so spectators and reconnecting players see
  // the same pass as the server, even if they missed the pickup event.
  let hoofAt=0;
  function tickCaballos(dt) {
    if (riverT<=0 && !horses.length) return;
    riverT=Math.max(0,riverT-dt);
    const age=L.CHILE.duration-riverT;
    river.swell.value=Math.min(1,riverT*3,age*2);
    if (!riverT) {
      for (const h of horses) { scene.remove(h); disposeTree(h); }
      horses.length=0;
      hoofAt=0;
      return;
    }
    if (!horses.length) {
      for (let i=0;i<(touch ? 6 : 9);i++) {
        const h=makeWaterHorse();
        h.scale.setScalar(i%3===1 ? 1.88 : 1.56);
        scene.add(h);
        horses.push(h);
      }
    }
    const herd=L.stampede(age);
    let nearest=Infinity, lead;
    for (let i=0;i<horses.length;i++) {
      const h=horses[i], lane=i%3-1, row=Math.floor(i/3);
      const phase=age*12+i*2.31;
      let x,z,rise=0,alpha=.87;
      if (!herd) {
        // Stagger both cliffs, with the first rider crossing the shop doorway.
        const side=i%2 ? 1 : -1;
        const u=Math.min(1,Math.max(0,(age-row*.19)/1.25));
        z=3-side*Math.ceil(i/2)*7+(age-1.32)*4;
        const [lo,hi]=canyonSpanX(z);
        const wall=side>0 ? hi-1 : lo+1;
        x=wall+(creekX(z)-wall)*(1-(1-u)**1.6);
        rise=15*(1-u*u)**2;
        const turn=Math.max(0,(u-.7)/.3);
        h.rotation.set(-.59*(1-u),side*Math.PI*(.5+.5*turn),0,'YXZ');
        alpha*=Math.min(1,age*4,(2-age)*3);
        if (u===1 && !h.userData.landed) {
          h.userData.landed=true;
          splash({x,y:creekWaterY(z),z},1.3);
        }
      } else {
        z=herd.front-(1+row*4.6+Math.abs(lane)*1.1);
        x=creekX(z)+lane*2.18+.17*Math.sin(i+age*3);
        h.rotation.set(0,Math.atan2(creekX(z)-creekX(z+1),-1),0);
        alpha*=Math.min(1,Math.max(0,(BOUNDS.z1-Math.abs(z))*.32));
      }
      h.visible=alpha>.01;
      if (!h.visible) continue;
      const y=waterAt(x,z) ?? creekWaterY(z);
      h.position.set(x,y+rise+.17*Math.sin(phase)+.1,z);
      h.userData.gallop(phase,alpha);
      const dist=Math.hypot(x-pos.x,z-pos.z);
      if (dist<nearest) { nearest=dist; lead=h.position; }
      if (!reduceMotion && rise<.3 && dist<48 && R()<dt*12) {
        world.disturb(x,z,.67);
        emit(x,y+.28,z,touch ? 2 : 5,WATER,{look:'spark',speed:2.8,up:3.6,life:.52,g:9});
        emit(x,y+.32,z,1,MIST,{look:'puff',speed:1,up:1.8,life:.82,g:.3,size:1.6});
      }
    }
    if (lead && nearest<39 && t>=hoofAt) {
      hoofAt=t+.52;
      sfxAt('hooves',lead.x,lead.z,39);
    }
  }
  function tickEarSteam(dt) {
    if (earSteam > 0 && me?.st === 'alive') {
      earSteam -= dt;
      const heavy = earSteam > 1.5;
      if (R() < dt * (heavy ? 28 : 10)) {
        const o = eye();
        const rx = Math.cos(yaw), rz = -Math.sin(yaw);
        const side = R() < 0.5 ? 1 : -1;
        emit(o.x + rx * 0.16 * side, o.y + 0.06, o.z + rz * 0.16 * side, 1, STEAM, { speed: 0.15, up: 1.4, life: 0.9, g: -0.8, drag: 1.2 });
      }
    }
  }

  function hud() {
    const id = P.current, s = P.weapons[id] || { mag: 0, reserve: 0 }, w = L.WEAPONS[id];
    const hpMax = me?.hpMax || L.HEALTH.max, shMax = me?.shMax || L.SHIELD.max;
    set('shield', 'w', Math.min(1, P.shield / shMax).toFixed(3));
    set('health', 'w', (P.health / hpMax).toFixed(3));
    const down = P.shield <= 0.5, chargingS = P.shield < shMax && P.shield > 0.5;
    set('bars', '.down', down); set('bars', '.charging', chargingS && shieldFlash < 0.2); set('bars', '.flash', shieldFlash > 0.5);
    set('bars', '.low', P.health < hpMax * 0.35);
    const melee = w.kind === 'melee', driving = me?.seat === 'd';
    const cap = Math.max(1, w.mag || 1);
    const low = !driving && !melee && s.mag > 0 && s.mag <= Math.ceil(cap * 0.25);
    const dry = !driving && s.mag === 0 && (melee || (!w.reserve && !w.heat) || s.reserve <= 0);
    const needReload = !driving && !melee && s.mag === 0 && (s.reserve > 0 || w.heat);
    let read;
    if (driving) read = jeepObj ? `${jeepObj.hp ?? 100}%` : '—';
    else if (melee) read = w.mag ? String(s.mag) : '∞';
    else if (w.heat) read = `${Math.round(s.mag)}%`;
    else if (w.mounted) read = String(s.mag);
    else read = `${s.mag} / ${s.reserve}`;
    set('magread', 'text', read);
    set('mag', 'text', driving ? '—' : w.heat ? `${Math.round(s.mag)}%` : String(s.mag));
    set('reserve', 'text', driving || melee || w.mounted || w.heat ? (melee ? '⚡' : w.heat ? '°' : '') : String(s.reserve));
    set('wname', 'text', driving ? 'EL TORO' : w.name, driving ? null : L.WEAPONS[id]?.en);
    set('wicon', 'data-w', driving ? 'jeep' : id);
    set('ammo', '.reloading', L.reloading(P, t)); set('ammo', '.empty', dry); set('ammo', '.low', low);
    const hint = dry && !melee ? 'SIN BALAS' : (needReload || low ? 'RECARGA' : (melee && w.mag ? '⚡' : ''));
    set('ammohint', 'text', hint, TR(hint));
    const reloadK = L.streakTier(me?.sk || 0)?.reloadK || 1;
    const rl = L.reloading(P, t);
    const span = (w.reload || 1) * reloadK;
    const rp = rl ? Math.max(0, Math.min(1, 1 - (s.reloadUntil - t) / span)) : 0;
    set('reloadfill', 'w', rp.toFixed(3));
    set('ammotoast', 'text', ammoToast.n ? `+${ammoToast.n}` : '');
    set('ammotoast', '.on', t < ammoToast.until);
    const other = (me?.ws || []).find((q) => q !== id), canOwnGuns = !me?.seat || me?.seat === 'p';
    const slotsEs = other && canOwnGuns ? `${padOn ? 'Y' : PAD ? '⇄' : 'Q'} ${L.WEAPONS[other].name}` : '';
    set('slots', 'text', slotsEs, other && canOwnGuns ? `${padOn ? 'Y' : PAD ? '⇄' : 'Q'} ${L.WEAPONS[other].en}` : '');
    const f = Math.max(0, (P.nades.frag || 0) - spent.frag), st2 = Math.max(0, (P.nades.sticky || 0) - spent.sticky);
    const eqSpec = me?.eq && L.EQUIP[me.eq];
    const eqEs = eqSpec && me?.seat !== 'd' ? ` · ${PAD ? '⬡' : padOn ? '▲' : 'V'} ${eqSpec.name}` : '';
    const eqEn = eqSpec && me?.seat !== 'd' ? ` · ${PAD ? '⬡' : padOn ? '▲' : 'V'} ${eqSpec.en}` : '';
    set('nades', 'text', `${nadeKind === 'frag' ? '▸' : ' '}✶${f} ${nadeKind === 'sticky' ? '▸' : ' '}◆${st2}${me?.sl ? ` · SALSA ${me.sl}` : ''}${eqEs}`, `${nadeKind === 'frag' ? '▸' : ' '}✶${f} ${nadeKind === 'sticky' ? '▸' : ' '}◆${st2}${me?.sl ? ` · SALSA ${me.sl}` : ''}${eqEn}`);
    set('equipbtn', '.show', !!eqSpec && me?.seat !== 'd');
    const nadeEs = nadeKind === 'frag' ? '✶ PIÑATA' : '◆ PEGAJOSA';
    set('nadekind', 'text', nadeEs, TR(nadeEs) || (nadeKind === 'frag' ? '✶ PIÑATA' : '◆ STICKY'));
    const pvpOn = snap?.ph === 'pvp' || (snap?.md && snap.md !== 'horda' && (snap.ph === 'break' || snap.ph === 'over'));
    if (pvpOn) { // PvP: your kills (or the two teams) against the limit, and the clock
      const rows = snap.pl.filter((r) => !(r[7] & 8)), mine = rows.find((r) => r[0] === myId);
      const clock = `${Math.floor((snap.tl || 0) / 60)}:${String((snap.tl || 0) % 60).padStart(2, '0')}`;
      if (snap.md === 'teams') {
        const ts = snap.ts || [0, 0];
        set('score', 'text', `${ts[0]} – ${ts[1]}`);
        const myT = L.TEAMS[me?.team];
        const lEs = `${clock}${myT ? ` · ERES DEL ${myT.name}` : ''}`;
        set('left', 'text', lEs, `${clock}${myT ? ` · YOU'RE ${myT.en}` : ''}`);
      } else {
        set('score', 'text', String(mine?.[23] ?? 0));
        const lead = rows.filter((r) => r[0] !== myId).sort((a, b) => (b[23] || 0) - (a[23] || 0))[0];
        const lEs = `${clock}${lead ? ` · ${lead[1]} ${lead[23] || 0}` : ''}`;
        set('left', 'text', lEs, lEs);
      }
      set('wave', 'text', String(snap.lk || 0));
    } else {
    set('score', 'text', (me?.pts ?? 0).toLocaleString()); set('wave', 'text', String(Math.max(1, snap?.wv || 1)));
    const stTag = (me?.sk || 0) >= L.STREAK.paradoAt ? ` · ★${L.streakTier(me.sk).name}` : '';
    const plan = truckObj?.plan;
    const route = plan?.calls?.filter((_,i) => plan.departures[i] > snap.tk[5]).join(' → ').toUpperCase();
    const leftEs = (snap?.ph === 'lobby' ? 'PASEO · APUNTA A LA CAMPANA DE LA TORRE' : snap?.ph === 'wave' ? `${snap.left} EN CAMINO` : snap?.ph === 'break' ? `SIGUIENTE EN ${snap.cd}` : snap?.ph === 'truck' ? `${plan?.freight!=null?'TREN':winter?(route || 'EXPRESO NAVIDEÑO'):'LA TROCA'} · ${snap.cd}s` : '') + stTag;
    set('left', 'text', leftEs, TR(leftEs));
    }
    const countEs = `${snap ? snap.pl.filter((r) => !(r[7] & 8)).length : 0} EN LA CANCHA`;
    set('count', 'text', countEs, TR(countEs));
    const watching=!SECRET.radioOpen && inRadio(pos.x,pos.y,pos.z);
    // The warning uses server time so the window is clear when the first shell lands.
    if (banner.orbital && snap?.sc?.[6]>=4.2) banner.until=t;
    if (banner.text && t >= banner.until) { const nx = bannerQ.shift(); if (nx) showBanner(nx); else banner = { text: '', en: null, sub: '', subEn: null, until: 0, big: false }; }
    const bLive = !!banner.text && t < banner.until && me?.air == null &&
      !(watching && snap.sc[6]>=ORBITAL.warn);
    set('banner', 'text', bLive ? banner.text : '', bLive ? banner.en : null); set('bannerwrap', '.on', bLive);
    set('bannersub', 'text', bLive ? banner.sub : '', bLive ? banner.subEn : null);
    set('medal', 'text', t < medal.until ? medal.text : '', t < medal.until ? medal.en : null); set('medal', '.on', t < medal.until);
    const pw = myPower();
    // Borrow the timed power slot while submerged, then restore the current power.
    set('chile', '.watching', watching);
    set('chile', '.drowning', me?.air != null);
    if (me?.air != null) {
      set('chile', '.on', true);
      set('chilename', 'text', winter?'¡ENTERRADO!':'¡SUBE A RESPIRAR!', winter?'BURIED · CLIMB!':'GET TO HIGH GROUND!');
      set('chiletime', 'text', Math.max(1,Math.ceil(me.air)) + 's');
      set('chilebar', 'w', (me.air / FLOOD.drownSecs).toFixed(3));
    } else {
      const pwl = me?.pwl || 0, spec = pw && L.CHILE_BY_ID[pw];
      const revealed = pw === 'invis' && me?.cmr;
      set('chile', '.on', !!spec && pwl > 0);
      if (spec) set('chile', '--pepper', spec.color);
      set('chilename', 'text', revealed ? '¡VISIBLE!' : spec?.name || '', revealed ? 'REVEALED!' : spec?.en || '');
      set('chiletime', 'text', String(Math.ceil(pwl)));
      set('chilebar', 'w', Math.min(1,pwl/L.CHILE.duration).toFixed(3));
    }
    set('schnuttin', 'text', t < schnuttinUntil ? 'LAST MAN SCHNUTTIN HIS PANTS' : '');
    set('schnuttin', '.on', t < schnuttinUntil);
    set('vig', '.submerged', submerged);
    set('vig', '.pink', pw === 'schnuttin');
    const st = me?.st || 'alive';
    set('shieldalert', '--pop', (reduceMotion ? Math.min(0.4, shieldPop * 0.45) : shieldPop * 0.85).toFixed(3));
    set('shieldalert', '.on', shieldPop > 0.02);
    set('shieldalert', '.down', down && st === 'alive');
    set('vig', '.hurt', hurtFlash > 0.15); set('vig', '.shield', shieldFlash > 0.15 && hurtFlash <= 0.15); set('vig', '.down', (down && st === 'alive') || st === 'downed');
    set('vig', '.low', st === 'alive' && P.health < hpMax * 0.35); // running out of blood: the edges go red
    const dmg = st === 'alive' && dmgHits.length ? L.damageHudState(pos.x, pos.z, yaw, dmgHits) : { top: 0, right: 0, bottom: 0, left: 0, flesh: false, arcs: [] };
    set('dmgedges', '.flesh', dmg.flesh);
    set('dmgT', 'op', dmg.top.toFixed(2));
    set('dmgR', 'op', dmg.right.toFixed(2));
    set('dmgB', 'op', dmg.bottom.toFixed(2));
    set('dmgL', 'op', dmg.left.toFixed(2));
    for (let i = 0; i < 4; i++) {
      const a = dmg.arcs[i], dk = `dir${i}`;
      set(dk, 'op', a ? a.op.toFixed(2) : '0');
      set(dk, '.flesh', !!(a && a.flesh));
      if (a) set(dk, 'rot', a.angle.toFixed(2));
    }
    set('reticle', '.on', !driving && aimingAt()); set('reticle', '.pistol', id === 'pistol' || id === 'rayo' || id === 'chispas' || id === 'revolver' || id === 'chata'); set('reticle', '.hit', hitMark > 0); set('reticle', '.head', headMark > 0);
    const nextSeat = me?.pr?.next;
    set('seatSwitch','.on', !!nextSeat && st==='alive');
    if (nextSeat) {
      const prefix=padOn ? '↓ · ' : PAD ? '' : 'X · ';
      set('seatSwitch','text',prefix+({d:'CONDUCIR',g:'A LA TORRETA',p:'AL COPILOTO'})[nextSeat],
        prefix+({d:'TAKE WHEEL',g:'TAKE GUN',p:'RIDE SHOTGUN'})[nextSeat]);
    } else set('seatSwitch','text','',null);
    set('keyDrop','.on',!!me?.hasKey && st==='alive' && !me.seat);
    const dropHint=padOn?'← ':PAD?'':'K ';
    set('keyLabel','text',dropHint+'SOLTAR',dropHint+'DROP');
    const sk = scopeKind();
    set('optic','.laser',id==='laser');
    set('opticLabel','text',id==='laser'?'2.5×':'2×');
    set('optic','--charge',charging===null?'0':Math.min(1,(t-charging)/w.charge).toFixed(2));
    set('reticle', '.wide', w.kind === 'pellets'); set('reticle', '.melee', melee); set('reticle', '.off', driving || !!sk);
    set('reticle', '--charge', charging !== null ? Math.min(1, (t - charging) / (w.charge || 1)).toFixed(2) : '0');
    set('reticle', '--bloom', gf.ret.toFixed(2));
    set('scope', '.on', sk === 'sniper'); set('optic', '.on', sk === 'optic'); set('zoombtn', '.show', !!w.zoom && (!me?.seat || me?.seat === 'p'));
    set('hs', '.on', headMark > 0);
    const pr = me?.pr, E = padOn ? 'X' : PAD ? 'ACCIÓN' : 'E', HOLD = padOn ? 'MANTÉN X' : PAD ? 'MANTÉN ACCIÓN' : 'MANTÉN E';
    const ptxt = !pr ? '' :
      pr.k === 'revive' ? `${HOLD} · LEVANTA A ${pr.label}` :
      pr.k === 'truck' ? `${E} · AGARRA ${pr.label}` :
      pr.k === 'swap' ? `${E} · CAMBIAR POR ${pr.label}` :
      pr.k === 'pickup' ? `${E} · AGARRAR ${pr.label}` :
      pr.k === 'exit' ? `${E} · BAJAR` :
      pr.k === 'buy' ? `${E} · ${pr.label} ${pr.cost} PTS` :
      pr.ready === false ? pr.label : `${E} · ${pr.label}`;
    const freight = !pr && !sk && onGround && !onTruck && !me?.seat && freightLanding(truckWas,pos);
    const board = freight || !pr && !sk && onGround && !onTruck && !me?.seat && cabooseLanding(truckWas,pos);
    const jumpKey = padOn ? 'A · ' : PAD ? '' : 'ESPACIO · ';
    set('prompt','text',board ? jumpKey+(freight?'SUBE AL TREN':'SALTA AL FURGÓN') : ptxt,
      board ? (padOn?'A · ':PAD?'':'SPACE · ')+(freight?'BOARD TRAIN':'HOP ON THE CABOOSE') : TR(ptxt));
    set('prompt', '.on', (!!pr || !!board) && !keypad && !(sk && (pr.k==='swap' || pr.k==='pickup')) && !(watching && pr.k==='orbital') && st === 'alive');
    set('promptbar', 'w', pr && pr.p ? Math.min(1, pr.p).toFixed(2) : '0');
    set('pbar', '.on', !!(pr && pr.p));
    set('actbtn', '.ready', !!pr && !((pr.k === 'cartCall' || pr.k === 'orbital' || pr.k === 'lever' || pr.k === 'blastDoor') && pr.ready === false) && st === 'alive');
    set('down', '.on', st !== 'alive' && joined);
    const pvpDead = st === 'dead' && snap?.ph === 'pvp';
    const kbName = pvpDead && me?.kb && me.kb !== myId ? nameOf(me.kb) : null, back = Math.max(1, Math.ceil(me?.rs || 0));
    const downEs = snap?.ph === 'over' ? '' : pvpDead ? `${kbName ? `TE BAJÓ ${kbName} · ` : ''}REGRESAS EN ${back}` : st === 'downed' ? '¡CAÍSTE! QUE TE LEVANTEN' : st === 'dead' ? 'VUELVES LA PRÓXIMA OLEADA' : '';
    set('down', 'text', downEs, pvpDead ? `${kbName ? `${kbName} GOT YOU · ` : ''}BACK IN ${back}` : TR(downEs));
    set('bleed', '.on', false); set('bleed', '--k', '0');
  }
  // What the crosshair is on, worked out once a frame however many callers and touch-moves ask.
  // aimingAt(): a foe or a friend is under it. aimGripNow(): 0..1 for the pad's aim assist, which
  // only cares about foes and also counts a near miss, unless a wall is in the way.
  let aimFrame = -1, aimOn = false, aimNear = 0;
  function scanAim() {
    aimFrame = frames;
    const o = eye(), d = fwd(), r = aimRay(o, d, 60);
    aimOn = !!r.hit; aimNear = 0;
    if (!PAD) return;
    if (r.hit && ents.en.get(r.hit.id) === r.hit) { aimNear = 1; return; }
    const now = performance.now(); let to = null, far = 0;
    for (const e of ents.en.values()) {
      const c = enemyCenter(e, now), vx = c.x - o.x, vy = c.y - o.y, vz = c.z - o.z, dist = Math.hypot(vx, vy, vz);
      if (dist > 60 || dist < 0.5) continue;
      const cos = (vx * d.x + vy * d.y + vz * d.z) / dist; if (cos < 0.97) continue;
      const g = aimGrip(Math.acos(Math.min(1, cos)), Math.atan2(L.ENEMIES[e.type].radius * 1.4, dist));
      if (g > aimNear) { aimNear = g; to = { x: vx / dist, y: vy / dist, z: vz / dist }; far = dist; }
    }
    if (to && wallDist(o, to, far) < far - 0.6) aimNear = 0;
  }
  function aimingAt() { if (aimFrame !== frames) scanAim(); return aimOn; }
  function aimGripNow() { if (aimFrame !== frames) scanAim(); return aimNear; }

  function dropHeld() {
    if (me?.st !== 'alive' || me?.seat) return;
    if ((me?.ws || []).length < 2 || !P.other || !P.weapons[P.other]) {
      sfx('empty');
      say('ÚLTIMA ARMA', t + 1.1, 'LAST GUN');
      return;
    }
    pending.push(['d']);
    const dropId = P.current, keep = P.other;
    P.current = keep;
    P.other = keep;
    delete P.weapons[dropId];
    beginSwap(); sfx('swap'); zoom = false; charging = null; burstQ = 0; lunge = null; aimS.heat = 0; aimS.run = 0; gf.firedId = null; gf.ejectAt = -1;
  }

  // ---- the loop
  function useEquip() {
    if (!me?.eq || me?.st !== 'alive' || me?.seat === 'd') return;
    const f = fwd();
    pending.push(['eq', +f.x.toFixed(3), +f.y.toFixed(3), +f.z.toFixed(3)]);
    me.eq = null;
  }
  function update(dt) {
    if (me?.seat) stepLift = 0;
    const alive = me?.st === 'alive', seat = me?.seat || null;
    if (input.look[0] || input.look[1]) {
      const ly = controls.invert ? -input.look[1] : input.look[1];
      const sens = 0.0023 / (zoom ? zoomOf(P.current) || 1 : 1);
      yaw -= input.look[0] * sens; pitch -= ly * sens; input.look[0] = input.look[1] = 0;
    }
    if (input.keys.has('ArrowLeft')) yaw += 2.4 * dt; if (input.keys.has('ArrowRight')) yaw -= 2.4 * dt;
    pitch = Math.max(-1.45, Math.min(1.45, pitch));
    let mx = input.stick[0] + padMove[0], mz = -input.stick[1] - padMove[1];
    if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) mz += 1; if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) mz -= 1;
    if (input.keys.has('KeyD')) mx += 1; if (input.keys.has('KeyA')) mx -= 1;
    if (autopilot && !seat) { // test hook: walk to a spot
      const dx = autopilot.x - pos.x, dz = autopilot.z - pos.z, d = Math.hypot(dx, dz);
      if (d < 0.4) autopilot = null; else { const lx = dx / d, lz = dz / d; mz = -(lx * Math.sin(yaw) + lz * Math.cos(yaw)); mx = lx * Math.cos(yaw) - lz * Math.sin(yaw); }
    }
    const ml = Math.hypot(mx, mz); if (seat === 'd') { mx = Math.max(-1, Math.min(1, mx)); mz = Math.max(-1, Math.min(1, mz)); }
    else if (ml > 1) { mx /= ml; mz /= ml; }
    if (seat !== 'c') cartYaw = null;
    if (seat === 'c' && snap.cart) {
      const d = cartNow(performance.now()), q = railAt(d), dir = snap.cart[1];
      pos.x=q.x; pos.y=q.y+.2; pos.z=q.z; vy=0; onGround=true;
      // Smooth out the short wheelbase at corners while leaving free look intact.
      const ahead = railAt(d, 3.5), turn = Math.atan2(-ahead.tx*dir,-ahead.tz*dir);
      if (cartYaw == null) { yaw=turn; pitch=dir*.16-.1; }
      else yaw += Math.atan2(Math.sin(turn-cartYaw),Math.cos(turn-cartYaw));
      cartYaw=turn;
    }
    else if (seat === 'd' && veh) drive(dt, mz, mx);
    else if (seat === 'm') { pos.x = MINIGUN.sx; pos.y = MINIGUN.y; pos.z = MINIGUN.sz; vy = 0; onGround = true; }
    else if (seat) {
      const j = jeepNow(performance.now());
      if (j) {
        if (seat === 'g') {
          yaw += Math.atan2(Math.sin(j.yaw-gunBase), Math.cos(j.yaw-gunBase));
          gunBase = j.yaw;
        }
        const s = seatAt(j, seat); pos.x = s.x; pos.y = s.y; pos.z = s.z;
      }
      vy = 0; onGround = true;
    }
    const tb = seat ? null : truckNow(performance.now());
    if (!alive || !tb?.cars || !truckWas?.cars || lunge) boarding = false;
    if (!seat) {
      if ((onTruck || boarding) && truckWas && tb) {
        // Turn with the car under your feet. The locomotive may already be
        // around the bend while the caboose is still on the straight.
        const from = boarding ? truckWas.cars.at(boarding.index) : truckWas;
        const to = boarding ? tb.cars.at(boarding.index) : tb;
        // Let an approaching door catch up before matching its speed.
        const ahead=boarding && boarding.index>=0 && (pos.x-from.x)*from.s+(pos.z-from.z)*from.c<-.15;
        const q = ahead ? {...pos,yaw} : truckCarry(from,to,{x:pos.x,z:pos.z,y:pos.y,yaw});
        pos.y = q.y; stepBody(pos, q.x - pos.x, q.z - pos.z, RADIUS, pos.y, 1.8);
        gf.lastY += q.yaw-yaw; yaw = q.yaw;
      }
      const x0 = pos.x, z0 = pos.z, y0 = pos.y;
      const bulky = myPower() === 'gigante';
      const rad = bulky ? RADIUS * L.CHILE.giganteRadius : RADIUS;
      const tall = bulky ? L.CHILE.giganteHeight : 1.8;
      if (alive) {
        const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
        const landing = boarding && (boarding.index===-1 ? cabooseLanding(tb) : freightLanding(tb,null,boarding.index));
        if (landing) {
          // Keep the ordinary jump arc and approach the deck at walking
          // speed relative to it. Resume free movement as soon as we land.
          const dx=landing.x-pos.x, dz=landing.z-pos.z;
          const k=Math.min(1,SPEED*dt/Math.max(.001,Math.hypot(dx,dz)));
          stepBody(pos,dx*k,dz*k,rad,pos.y,tall);
        } else if (lunge) { // close the gap, then strike
          const ldx = lunge.x - pos.x, ldz = lunge.z - pos.z, d = Math.hypot(ldx, ldz), step = Math.min(Math.max(0, d - lunge.stop), 20 * dt);
          const dx = d > 0.01 ? ldx / d * step : 0, dz = d > 0.01 ? ldz / d * step : 0;
          stepBody(pos, dx, dz, rad, pos.y, tall);
          const moved = Math.hypot(pos.x - x0, pos.z - z0);
          if (d - moved <= lunge.stop + 0.05 || t >= lunge.until || (step > 0.05 && moved < step * 0.3)) land();
        } else {
          const spd = SPEED * (crouched ? CROUCH_SPEED : 1) * (myPower() === 'schnuttin' ? L.CHILE.schnuttinSpeed : 1);
          const icy = winter && me?.air == null && onGround && iceAt(pos.x,pos.z,pos.y);
          stepBoots(slide, (fx*mz+rx*mx)*spd, (fz*mz+rz*mx)*spd, dt, icy);
          stepBody(pos,slide.x*dt,slide.z*dt,rad,pos.y,tall);
        }
        let px = 0, pz = 0;
        const now = performance.now();
        for (const e of ents.en.values()) { const c = cur(e, now), dx = (pos.x + px) - c.x, dz = (pos.z + pz) - c.z, d = Math.hypot(dx, dz), m = RADIUS + L.ENEMIES[e.type].radius * 0.9; if (d < m && d > 1e-4 && Math.abs(c.y - pos.y) < 1.5) { px += dx / d * (m - d); pz += dz / d * (m - d); } }
        if (!veh) for (const o of toroObjs.values()) { const j = cur(o, now); if (!j) continue; const dx = (pos.x + px) - j.x, dz = (pos.z + pz) - j.z, d = Math.hypot(dx, dz); if (d < 2 && d > 1e-4 && Math.abs(j.y - pos.y) < 1.6) { px += dx / d * (2 - d); pz += dz / d * (2 - d); } }
        if (tb) { const q = { x: pos.x + px, z: pos.z + pz }; if (truckPush(tb, q, rad, pos.y, tall)) { px = q.x - pos.x; pz = q.z - pos.z; } }
        if (px || pz) stepBody(pos, px, pz, rad, pos.y, tall);
        if (bulky) sealIndoors(pos, rad, pos.y, tall);
        if (input.edges.has('KeyC') || input.edges.has('crouch')) crouched = !crouched;
        if ((input.edges.has('Space') || input.edges.has('jump')) && onGround) {
          boarding = !onTruck && !lunge && (freightLanding(tb,pos) || (cabooseLanding(tb,pos) && {index:-1}));
          if (boarding && boarding.index>=0) boarding.until=t+.55;
          vy = JUMP * (myPower() === 'schnuttin' ? L.CHILE.schnuttinJump : 1);
          onGround = false; crouched = false;
        }
      }
      // gravity. Stepping or jumping off a roof is just a drop: no fall damage, and the server lets you come down.
      vy -= GRAV * (myPower() === 'schnuttin' ? L.CHILE.schnuttinGravity : 1) * dt; pos.y += vy * dt;
      if (vy > 0) {
        const doorway=boarding && boarding.index>=0 ? freightLanding(tb,null,boarding.index) : null;
        const ceil = Math.min(ceilingAt(pos.x, pos.z, y0, tall),freightCeiling(tb,pos)-.09,(doorway?.ceiling ?? Infinity)-.09) - tall;
        if (pos.y > ceil) { pos.y = Math.max(y0, ceil); vy = 0; }
      }
      // A low boxcar roof cuts a jump short. Let the rider catch the
      // sill while the open doorway comes alongside, then release normally.
      if (boarding && boarding.index>=0 && t<boarding.until && vy<=0) {
        const car=tb.cars[boarding.index];
        const sill=car.y+.8;
        if (pos.y<sill && y0>=sill-.08) { pos.y=sill; vy=0; }
      }
      // A descending stair can lower the roof faster than gravity lowers
      // the player, even after the upward part of the jump has ended.
      const roof = passageRoof(pos.x,pos.z,y0);
      if (pos.y > roof - Math.min(tall,1.92)) {
        pos.y = roof - Math.min(tall,1.92);
        vy = Math.min(0,vy);
      }
      if (alive) slideDam(pos,rad,y0,pos.y);
      if (alive && !inJet) fortStairOnly(pos, x0, z0, y0, rad, pos.y);
      // On descent the jet can clear a roof's entire thickness in one frame.
      // Search from the previous foot height before accepting the new one.
      const feet = onGround || vy < 0 ? y0 : pos.y;
      const gTruck = truckTop(tb, pos.x, pos.z, pos.y);
      const gy = Math.max(groundAt(pos.x, pos.z, feet), gTruck), wasAir = !onGround, impactSpeed = -vy;
      if (pos.y <= gy) { pos.y = gy; vy = 0; onGround = true; } else if (pos.y - gy > 0.05) onGround = false;
      // Physics clears a whole tread at once. Ease that rise out of the eye
      // and aim together. Gravity already provides the blend on the way down.
      const rise = pos.y-y0;
      if (!wasAir && onGround && rise>.06 && rise<=.46) stepLift=Math.min(.44,stepLift+rise);
      stepLift *= Math.exp(-17*dt);
      if (stepLift<.001) stepLift=0;
      if (onGround) { boarding = false; inJet = false; }
      onTruck = onGround ? gTruck >= gy : onTruck && Number.isFinite(gTruck); // carry a jump only while still over the truck
      const inCreek = pos.y <= (waterAt(pos.x,pos.z) ?? -Infinity) + .22;
      if (alive && wasAir && onGround && impactSpeed > 2.2) sfx('land', Math.min(1, (impactSpeed - 2) / 9), inCreek);
      if (alive && onGround && !wasAir && ml > 0.12) {
        // Count ground covered after collisions, including diagonal and analog movement.
        stepDist += Math.hypot(pos.x - x0, pos.z - z0) / (crouched ? 1.9 : 2.1);
        if (stepDist >= 1) {
          stepDist %= 1;
          if (inCreek) world.disturb(pos.x,pos.z,.32);
          else if(!winter) world.traces?.step(pos.x,pos.y,pos.z,yaw);
          world.brush?.push(pos.x,pos.y,pos.z,.95);
          sfx('footstep', inCreek, crouched ? 0.45 : Math.min(1, ml));
        }
      } else stepDist = 0.65;
    } else onTruck = false;
    truckWas = tb;
    if (alive && onGround && ml > 0.1 && !seat && !reduceMotion) bob += dt * 9; else bob *= 0.9;
    // weapons
    L.tickReload(P, t);
    { // the view first. Whatever you steered since last frame pays off the kick; then the gun gives the rest back.
      const dP = pitch - gf.lastP, dY = yaw - gf.lastY;
      gf.turnP = dP / Math.max(dt, 1e-3); gf.turnY = dY / Math.max(dt, 1e-3); gf.mx = mx;
      if (Math.abs(dP) + Math.abs(dY) > 1e-5) { gf.steerAt = t; if (PAD) { aimS.up = 0; aimS.side = 0; } else L.steerAim(aimS, dP, dY); } // a finger on the glass always wins: nothing is handed back under it
      const back = L.settleAim(aimS, P.current, dt);
      if (!reduceMotion) { pitch -= back.up; yaw += back.side; }
    }
    const id = P.current, w = L.WEAPONS[id], s = P.weapons[id];
    if (PAD && !padOn) { // (a controller on a phone zooms with its own trigger)
      const canAds = !!w?.zoom && (!seat || seat === 'p');
      zoom = canAds && (adsHeld || (input.fire && w.kind!=='beam'));
    } else if (zoom && !zoomOf(id)) zoom = false;
    const reloadK = L.streakTier(me?.sk || 0)?.reloadK || 1;
    if (PAD && alive && s && seat !== 'd' && w.kind !== 'melee') { // a phone has no reload or smack button either
      if (input.fire) restAt = t; // the gun tops itself up once you have stopped shooting for a moment
      else if (t - restAt > 1.2 && !w.mounted && s.mag < (w.mag || 0) / 2 && s.reserve > 0 && L.startReload(P, t, reloadK)) { charging = null; burstQ = 0; }
      if (input.fire && (s.mag === 0 || L.reloading(P, t))) { const r = aimRay(eye(), fwd(), 2.4); if (r.hit && ents.en.has(r.hit.id)) bash(); } // and FIRE smacks when it cannot shoot and something is in your face
    }
    if (alive && me?.pr?.next && (input.edges.has('KeyX') || input.edges.has('seat')))
      pending.push(['seat',me.pr.next]);
    if (alive && s && seat !== 'd') {
      if (input.edges.has('KeyR') || input.edges.has('reload')) { if (L.startReload(P, t, reloadK)) { charging = null; burstQ = 0; } }
      if (seat !== 'g' && seat !== 'm' && (input.edges.has('KeyQ') || input.edges.has('Digit1') || input.edges.has('Digit2') || input.edges.has('Swap') || input.edges.has('swap'))) {
        const ws = me?.ws || [], want = input.edges.has('Digit1') ? ws[0] : input.edges.has('Digit2') ? ws[1] : null;
        if ((!want || want !== P.current) && P.other && P.weapons[P.other]) { L.swapWeapon(P); beginSwap(); sfx('swap'); zoom = false; charging = null; burstQ = 0; lunge = null; aimS.heat = 0; aimS.run = 0; gf.firedId = null; gf.ejectAt = -1; }
      }
      if (!seat && me?.hasKey && input.edges.has('KeyK')) pending.push(['dk']);
      if (!seat && (input.edges.has('KeyX') || input.edges.has('drop'))) dropHeld();
      if (input.edges.has('KeyT') || input.edges.has('nadekind')) { nadeKind = nadeKind === 'frag' ? 'sticky' : 'frag'; sfx('swap'); }
      if (input.edges.has('KeyG') || input.edges.has('grenade')) throwNade();
      if (input.edges.has('KeyF') || input.edges.has('melee')) bash();
      if (input.edges.has('KeyV') || input.edges.has('Digit3') || input.edges.has('equip')) useEquip();
      const cw = L.WEAPONS[P.current], cs = P.weapons[P.current];
      const auto = PAD && controls.autoFire && aimingAt();
      const ring = snap?.ph === 'lobby' && (input.fire || input.edges.has('trigger')) && aimingAtBell(eye(), fwd());
      if (ring && !input.fireHeld) { pending.push(['bell']); input.fireHeld = true; }
      const firing = !ring && (input.fire || auto);
      if (alive) L.tickHeat(P, t, dt);
      if (cw.kind === 'beam') { // hold to charge, it fires itself when full; let go early and it fizzles
        if (firing && charging === null && !input.fireHeld && cs.mag > 0 && !L.reloading(P, t) && t >= cs.nextShot) { charging = t; sfx('charge'); input.fireHeld = true; }
        if (charging !== null && !firing) charging = null;
        if (charging !== null && t - charging >= cw.charge) { charging = null; if (L.tryFire(P, t, reloadK)) shoot(); }
        if (firing && cs.mag === 0 && t > emptyT) { if (!L.startReload(P, t, reloadK)) sfx('empty'); emptyT = t + 0.4; }
      } else if (cw.charge && cw.chargeRadius) { // spark pistol: tap fires a spark, hold-and-release fires an overcharged plasma orb
        if (firing && charging === null && !input.fireHeld && cs.mag > 0 && !L.reloading(P, t) && t >= cs.nextShot) { charging = t; sfx('charge'); input.fireHeld = true; }
        if (charging !== null && !firing) {
          const held = t - charging; charging = null;
          if (held >= cw.charge && cs.mag >= (cw.chargeCost || 5)) { if (L.tryFire(P, t, reloadK, cw.chargeCost || 5)) shoot(P.current, 'c'); }
          else if (L.tryFire(P, t, reloadK)) shoot(P.current);
        }
        if (firing && cs.mag === 0 && t > emptyT) { if (!L.startReload(P, t, reloadK)) sfx('empty'); emptyT = t + 0.4; }
      } else if (cw.kind === 'melee') {
        if ((firing || input.edges.has('swing')) && !input.fireHeld && !lunge) { if (L.tryFire(P, t, reloadK)) weaponSwing(); else if (cs.mag === 0 && t > emptyT) { sfx('empty'); emptyT = t + 0.3; } input.fireHeld = true; }
      } else if (firing && (cw.auto || auto || !input.fireHeld) && swing < 0 && burstQ === 0) {
        if (L.tryFire(P, t, reloadK)) { shoot(); if (cw.burst) { burstQ = Math.min(cw.burst - 1, cs.mag); burstT = t + cw.burstGap; } }
        else if (cs.mag === 0 && cs.reserve === 0 && !cw.mounted && t > emptyT) { sfx('empty'); emptyT = t + 0.3; }
        if (!cw.auto) input.fireHeld = true;
      }
      if (burstQ > 0 && t >= burstT) { if (cs.mag > 0 && !L.reloading(P, t)) { cs.mag--; shoot(); burstQ--; burstT = t + cw.burstGap; if (cs.mag === 0) L.startReload(P, t, reloadK); } else burstQ = 0; }
    }
    if (charging === null) audio?.stopCharge?.();
    gf.lastP = pitch; gf.lastY = yaw; // from here to the next frame, any change to the view is the player's
    { // a reload's clicks and clunks follow the reload, however long this gun takes, and stop if you swap away
      const rs = P.weapons[P.current];
      if (alive && rs && L.reloading(P, t)) {
        const p = 1 - (rs.reloadUntil - t) / ((L.WEAPONS[P.current].reload || 1) * reloadK);
        if (gf.rlId !== P.current || p < gf.rlP) { gf.rlId = P.current; gf.rlP = 0; }
        if (P.current === 'escopetita' && gf.rlP < 0.18 && p >= 0.18) { eject('shell'); eject('shell'); }
        for (const cue of L.reloadCues(L.feelOf(P.current).reload, gf.rlP, p, P.current)) {
          sfx('mech', cue);
          if (cue === 'vent' && !reduceMotion) emit(pos.x - Math.sin(yaw) * 0.45, pos.y + eyeH() - 0.12, pos.z - Math.cos(yaw) * 0.45, 5, STEAM, { speed: 0.7, up: 1.2, life: 0.55, g: -0.8 });
        }
        gf.rlP = p;
      } else { gf.rlId = null; gf.rlP = 0; }
    }
    if (!(input.fire || (PAD && controls.autoFire && aimingAt()))) input.fireHeld = false;
    input.edges.clear();
    if (P.shield <= 0.5 && alive && t > alarmT) { sfx('alarm'); alarmT = t + 0.6; }
    hurtFlash = Math.max(0, hurtFlash - dt * 2.5); shieldFlash = Math.max(0, shieldFlash - dt * 3); shieldPop = Math.max(0, shieldPop - dt * 1.9); hitMark = Math.max(0, hitMark - dt); headMark = Math.max(0, headMark - dt);
    L.tickDamageHits(dmgHits, dt);
  }
  // EL TORO, from the driver's seat: arcade handling, checked by the server like your feet are
  function drive(dt, throttle, steer) {
    const v = veh;
    v.flats = jeepObj?.flats || 0;
    if (jeepObj?.air) {
      Object.assign(v, cur(jeepObj, performance.now(), 0));
      resetDrive(v);
    } else driveJeep(v, dt, throttle, steer, waterAt, truckNow(performance.now()),winter);
    const s = seatAt(v, 'd'); pos.x = s.x; pos.y = s.y; pos.z = s.z;
    if (Math.abs(v.spd) > 2 && t > engineT) { sfx('engine'); engineT = t + 0.45; }
  }
  function sendInput(now) {
    if (!joined || now - sendT < SEND_MS) return;
    sendT = now;
    if (actTap && !keypad) {
      if (me?.pr?.k === 'orbital' && me?.pr?.ready !== false) openKeypad();
    }
    if (keypad && (me?.pr?.k !== 'orbital' || me?.st !== 'alive')) closeKeypad();
    const act = input.act || input.keys.has('KeyE') || actTap; // a quick tap still reaches the server once
    const msg = { p: [+pos.x.toFixed(2), +pos.y.toFixed(2), +pos.z.toFixed(2)], yaw: +yaw.toFixed(3), pitch: +pitch.toFixed(3), w: P.current, wv: wvSeen, act, ev: pending }; // wv: which weapon list our pick refers to
    if (crouched) msg.crouch = true;
    if (gf.rlId===P.current && L.reloading(P,t)) msg.rp=L.reloadStep(gf.rlP);
    const curSlot = P.weapons[P.current];
    if (curSlot && !L.WEAPONS[P.current]?.mounted) msg.am = [curSlot.mag, curSlot.reserve];
    if (me?.seat === 'g') msg.traverse = +(yaw - gunBase).toFixed(4);
    if (veh) msg.veh = [+veh.x.toFixed(2), +veh.y.toFixed(2), +veh.z.toFixed(2), +veh.yaw.toFixed(3)];
    if (sender.send(msg)) { pending = []; actTap = false; }
    else if (pending.length > 40) pending = pending.slice(-40);
  }

  function animate(dt, now) {
    const tt = now / 1000;
    for (const e of ents.en.values()) {
      const c = cur(e, now), m = e.m, ty = e.type;
      if (e.arc) { const k = (now - e.arc.t0) / e.arc.dur; if (k >= 0 && k < 1) { const A = e.arc; c.x = A.from.x + (A.to.x - A.from.x) * k; c.z = A.from.z + (A.to.z - A.from.z) * k; c.y = A.from.y + (A.to.y - A.from.y) * k + A.apex * 4 * k * (1 - k); } else if (k >= 1.3) e.arc = null; }
      const moved = Math.hypot(e.to.x - e.from.x, e.to.z - e.from.z) / (e.dur / 1000);
      if (moved < 0.5) e.stillFor = (e.stillFor || 0) + dt; else { if ((e.stillFor || 0) > 0.6 && moved > 1.5 && !(e.startle > 0)) e.startle = 0.35; e.stillFor = 0; } // stood still, then set off: it noticed you
      m.root.position.set(c.x, c.y, c.z); m.root.rotation.y = c.yaw;
      e.phase += dt * Math.min(ty === 'chupacabra' ? 18 : 9, moved * 2.2 + 0.3);
      const sw = Math.sin(e.phase) * Math.min(ty === 'chupacabra' ? 1.1 : 0.8, moved * 0.25);
      const st = e.st;
      m.lod?.(!near(c.x, c.z, (gfxTier === 'low' ? 12 : 22) * (zoom ? 2 : 1)));
      if (m.cape && !reduceMotion) {
        const lift = st === 'leap' || st === 'tackle' ? .68 : Math.min(.4, moved * .06);
        m.cape.rotation.x = -lift * (1 + .16 * Math.sin(e.phase * 2));
      }
      e.atkT = Math.max(0, (e.atkT || 0) - dt); e.shotT = Math.max(0, (e.shotT || 0) - dt);
      if (st === 'slam' && e.prevSt !== 'slam' && !reduceMotion) {
        emit(c.x,c.y+.12,c.z,ty==='gordo'?22:9,DUST,{speed:4,up:2,life:.55,g:7});
      }
      if (st === 'shoot' && e.prevSt !== 'shoot') e.shotT = 0.35;
      e.prevSt = st;
      if (m.kind === 'nahual') {
        const wolf = !!(e.extra & 1), form = wolf ? m.wolf : m.man;
        m.wolf.root.visible = wolf; m.man.root.visible = !wolf;
        m.legs = form.legs; m.arms = form.arms; m.quadNow = wolf;
        if (form.eyes) m.eyes = form.eyes;
      }
      const quad = m.kind === 'quad' || m.quadNow;
      m.legs[0].rotation.x = sw; m.legs[1].rotation.x = -sw;
      m.root.rotation.x = st === 'tackle' ? -0.45 : st === 'swoop' ? 0.5 : 0; m.root.rotation.z = 0;
      if (st !== 'windup' && st !== 'leap' && st !== 'slam' && st !== 'grab') { e.wind = 0; if (m.arms[0].rotation.z && m.kind !== 'fly') { m.arms[0].rotation.z = 0; m.arms[1].rotation.z = 0; } if (m.body) m.body.rotation.x = 0; }
      if (m.bar) { m.bar.quaternion.copy(m.root.quaternion).invert().multiply(camera.quaternion); m.barFg.scale.x = Math.max(0.01, (e.hp || 100) / 100); }
      if (quad) {
        // The two diagonal pairs alternate, just like the dogs in the street.
        m.legs[1].rotation.x = sw;
        m.arms[0].rotation.x = m.arms[1].rotation.x = -sw;
      }
      else if (m.kind === 'fly') { const f = Math.sin(tt * (st === 'swoop' ? 6 : 13) + e.seed); m.arms[0].rotation.z = f * 0.7; m.arms[1].rotation.z = -f * 0.7; m.root.position.y += Math.sin(tt * 3 + e.seed) * 0.15; }
      else if (m.kind === 'float') { m.root.position.y += Math.sin(tt * 1.6 + e.seed) * 0.12; const up = st === 'wail' ? -2.6 : -1.35 + Math.sin(tt * 2 + e.seed) * 0.1; m.arms[0].rotation.x = up; m.arms[1].rotation.x = up; m.mats[0].opacity = 0.6 + 0.3 * Math.abs(Math.sin(tt * 7.3 + e.seed)) * (Math.sin(tt * 1.3) > 0.7 ? 0.3 : 1); }
      else if (st === 'climb') { const a = Math.sin(tt * 10 + e.seed); m.arms[0].rotation.x = -2.6 + a * 0.4; m.arms[1].rotation.x = -2.6 - a * 0.4; m.legs[0].rotation.x = a * 0.5; m.legs[1].rotation.x = -a * 0.5; }
      else if (st === 'windup') { // crouched, arms flung wide: about to go
        const q = Math.min(1, (e.wind = (e.wind || 0) + dt) / 0.4); m.root.position.y -= 0.25 * q; m.arms[0].rotation.z = 1.4 * q; m.arms[1].rotation.z = -1.4 * q; m.arms[0].rotation.x = m.arms[1].rotation.x = -0.3;
        m.legs[0].rotation.x = 0.5 * q; m.legs[1].rotation.x = 0.5 * q; if (ty === 'gordo') m.body.rotation.x = -0.25 * q;
      }
      else if (st === 'leap') { // the diving eagle: wings out, body tipped forward / La Doña comes down skirt-and-all, first
        e.wind = 0; m.arms[0].rotation.z = 1.5; m.arms[1].rotation.z = -1.5; m.arms[0].rotation.x = m.arms[1].rotation.x = -0.5;
        m.root.rotation.x = ty === 'gordo' ? -0.9 : -0.75; m.legs[0].rotation.x = 0.4; m.legs[1].rotation.x = 0.2;
      }
      else if (st === 'slam') { e.wind = 0; m.root.rotation.x = ty === 'gordo' ? -0.35 : -0.2; m.arms[0].rotation.z = 0.6; m.arms[1].rotation.z = -0.6; m.arms[0].rotation.x = m.arms[1].rotation.x = -1.0; }
      else if (st === 'grab') { const q = Math.sin(tt * 18) * 0.08; m.arms[0].rotation.z = 0.9 + q; m.arms[1].rotation.z = -0.9 - q; m.arms[0].rotation.x = m.arms[1].rotation.x = -1.3; m.body.rotation.x = 0.15; }
      else if (e.atkT > 0) {
        const ak = Math.sin(Math.min(1, e.atkT / 0.45) * Math.PI);
        if (ty === 'cucuy' || ty === 'gordo') { m.arms[0].rotation.x = -0.7 - ak * 1.4; m.arms[1].rotation.x = -0.8 - ak * 1.5; if (m.body) m.body.rotation.x = ak * 0.28; }
        else if (ty === 'granjero') { m.arms[1].rotation.x = -1.6 + ak * 0.9; m.arms[0].rotation.x = -1.2 + ak * 0.5; m.arms[1].rotation.z = -ak * 0.2; }
        else { m.arms[1].rotation.x = -1.4 - ak * 0.7; m.arms[1].rotation.z = -ak * 0.55; m.arms[0].rotation.x = -0.9 + ak * 0.25; m.root.rotation.y += ak * 0.35; }
      }
      else if (st === 'hit') { const a = Math.sin(tt * 14 + e.seed); m.arms[0].rotation.x = -1.3 + a * 0.6; m.arms[1].rotation.x = -1.3 - a * 0.6; }
      else if (st === 'shoot' || e.shotT > 0) {
        const rk = e.shotT > 0 ? Math.sin(Math.min(1, e.shotT / 0.35) * Math.PI) : 0;
        if (ty === 'mariachi') { m.arms[1].rotation.x = -1.35 - rk * 0.4; m.arms[0].rotation.x = -1.1 - rk * 0.2; }
        else if (ty === 'padre') { m.arms[1].rotation.x = -1.8 - rk * 0.35; m.arms[0].rotation.x = -1.2 + rk * 0.2; }
        else { m.arms[1].rotation.x = -1.5 - rk * 0.35; m.arms[0].rotation.x = -0.9 - rk * 0.2; }
      }
      else if (st === 'bless') { m.arms[0].rotation.x = -2.7; m.arms[1].rotation.x = -2.7; }
      else if (st === 'tackle') { m.arms[0].rotation.x = -1.6; m.arms[1].rotation.x = -1.6; }
      else if (ty === 'mariachi' && moved < 0.5) { m.arms[1].rotation.x = -1.2 + Math.sin(tt * 3 + e.seed) * 0.15; m.arms[0].rotation.x = -0.4; }
      else if (moved < 0.5) { // standing about: it shifts its weight, picks at nothing, keeps an eye on you
        const a = Math.sin(tt * 1.3 + e.seed), b = Math.sin(tt * 0.7 + e.seed * 2);
        m.arms[0].rotation.x = -0.25 + a * 0.18; m.arms[1].rotation.x = -0.25 - a * 0.18; m.root.rotation.z = b * 0.06;
      }
      else { m.arms[0].rotation.x = -sw * 0.8; m.arms[1].rotation.x = ty === 'granjero' ? -0.5 : ty === 'cucuy' ? -0.6 - sw * 0.5 : sw * 0.8; }
      if (e.startle > 0 && (st === 'walk' || !st)) { const q = e.startle / 0.35; e.startle = Math.max(0, e.startle - dt); m.root.position.y += Math.sin(q * Math.PI) * 0.2; m.root.rotation.x -= Math.sin(q * Math.PI) * 0.16; } // the hop of one that has just seen you
      if (ty === 'padre') m.arms[0].rotation.z = Math.sin(tt * 2 + e.seed) * 0.3; // the censer swings
      if (ty === 'chupacabra') { // jerky: every so often it twitches, snaps its head round, freezes
        e.jt -= dt; if (e.jt <= 0) { e.jt = 0.12 + R() * 0.5; e.jx = (R() - 0.5) * 0.5; e.jz = (R() - 0.5) * 0.35; }
        m.root.rotation.z = e.jz; m.root.rotation.y += e.jx; m.root.position.y += Math.abs(Math.sin(e.phase)) * 0.12;
      }
      if (e.extra & 32 && !reduceMotion && R()<dt*15)
        emit(c.x,c.y+.78,c.z,2,ACID,{ speed:.86, up:.59, life:.56, g:3, look:'puff' });
      if (e.extra & 4 && R() < dt * 10) emit(c.x, c.y + 1.4, c.z, 1, BLUE, { speed: 1, up: 1, life: 0.4, g: 0 });
      if (e.extra & 8 && R() < dt * 10) emit(c.x, c.y + 0.25, c.z, 1, [[0.95, 0.25, 0.08], [1, 0.6, 0.1]], { speed: 1.2, up: 1.8, life: 0.5, g: 3 });
      if (e.haste && R() < dt * 6) emit(c.x, c.y + 1.2, c.z, 1, GOLD, { speed: 0.5, up: 1, life: 0.6, g: -1 });
      if (!quad) animateBody(m.man || m,c,dt,tt,st,e.atkT>0 || e.shotT>0,near(c.x,c.z,14),reduceMotion);
      if (rich && m.spine && !quad && near(c.x,c.z,25)) {
        // Opposing shoulder and hip motion when winding up or absorbing a hit.
        const reach = Math.sin(Math.min(1, Math.max(0,e.atkT || 0)/.45)*Math.PI);
        const kick = Math.min(1, Math.max(0,e.shotT || 0)/.35);
        m.spine.rotation.y += reach*.31 - kick*.12;
        m.spine.rotation.x += kick*.09 + (e.hitK || 0)*.1;
        m.spine.rotation.z += reach*.14;
      }
      if (e.flash === 1 || e.hitK > 0) hitReact(e, m, c, dt);
      if (e.flash > 0) { // the hit flash, then back to its own glow (La Llorona's is not black)
        e.flash = Math.max(0, e.flash - dt * 6);
        for (const mt of m.mats) { mt.userData.glow ??= mt.emissive.getHex(); if (e.flash > 0) mt.emissive.setScalar(e.flash * 0.6); else mt.emissive.setHex(mt.userData.glow); }
      }
      if (m.eyes && nightK > 0.3 && R() < dt * 0.3) m.eyes.visible = false; else if (m.eyes && !m.eyes.visible && R() < dt * 8) m.eyes.visible = true; // they blink
    }
    for (let i = shouts.length - 1; i >= 0; i--) { const sh = shouts[i]; sh.life -= dt; sh.b.material.opacity = Math.min(1, sh.life * 3); if (sh.life <= 0 || (!sh.dog && sh.en && !ents.en.has(sh.en.id))) { if (sh.en?.m) sh.en.m.root.remove(sh.b); else scene.remove(sh.b); sh.b.material.map.dispose(); sh.b.material.dispose(); shouts.splice(i, 1); } }
    for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.life -= dt; const k = 1 - r.life / r.dur; r.m.userData.fill.material.opacity = 0.15 + 0.35 * k; r.m.userData.ring.material.opacity = 0.6 + 0.4 * Math.abs(Math.sin(tt * 14)); if (r.life <= 0) { scene.remove(r.m); disposeTree(r.m); rings.splice(i, 1); } }
    critters(dt, now, tt);
    for (let i=dying.length-1; i>=0; i--) {
      const d=dying[i];
      if (rich && !d.landed && d.age >= d.duration*.66) {
        d.landed = true;
        const p = d.m.root.position, wet = waterAt(p.x,p.z);
        if (wet != null && p.y < wet+.7) splash({x:p.x,y:wet,z:p.z},.64);
        else if (Math.abs(p.y-terrain(p.x,p.z))<.8)
          emit(p.x,p.y,p.z,8,DUST,{look:'puff',speed:2,up:.8,life:.6,g:1});
      }
      if (fallPose(d,dt,reduceMotion)) { scene.remove(d.m.root); disposeTree(d.m.root); dying.splice(i,1); }
    }
    const jNow = jeepNow(now);
    for (const p of ents.pl.values()) {
      const c = cur(p, now), m = p.m, f = p.flags || 0, pw = powerOf(p.id);
      const faded = pw === 'invis' || !!(f & 256);
      const downed = !!(f & 2), seated = !!p.seat;
      const riding = p.seat === 5 && snap.cart ? railAt(cartNow(now)) : null;
      const pPos = riding ? { ...riding, y:riding.y+.2 } : p.seat === 4 ? { ...c, x: MINIGUN.sx, y: MINIGUN.y, z: MINIGUN.sz } : (seated && (jNow || p.jid)) ? seatAt(toroNow(p.jid, now) || jNow, p.seat === 1 ? 'd' : p.seat === 2 ? 'g' : 'p') : c;
      m.root.visible = !(f & 4);
      m.lod?.(!rich || !near(pPos.x, pPos.z, zoom ? 44 : 22));
      m.root.position.set(pPos.x, pPos.y, pPos.z); m.root.rotation.y = c.yaw;
      const sc = pw === 'gigante' ? L.CHILE.giganteScale : 1;
      m.root.scale.setScalar(sc);
      for (const mt of (m.mats || [])) {
        if (mt) {
          mt.transparent = pw === 'schnuttin';
          if (mt.emissive) mt.emissive.set(pw === 'schnuttin' ? 0xff66bb : pw === 'invuln' ? 0x7c0404 : 0x000000);
        }
      }
      p.recoil = Math.max(0, (p.recoil || 0) - dt * 5);
      p.swingT = Math.max(0, (p.swingT || 0) - dt);
      p.throwT = Math.max(0, (p.throwT || 0) - dt);
      if (m.gunMount) m.gunMount.visible = !downed && (!seated || p.seat === 3) && pw !== 'mazo';
      if (!m.spine) {
        m.body.rotation.x = downed ? -1.35 : 0;
        m.body.position.y = downed ? .3 : 0;
      }
      m.tag.position.y = downed ? 1.2 : 2.95;
      m.tag.visible = !(seated && me?.seat) && (!faded || !!(f & 512)); // riding together: no name tag in your face
      if (f & 1 && !downed && !seated) p.phase += dt * 9; const sw = f & 1 && !downed && !seated ? Math.sin(p.phase) * 0.6 : 0;
      const sitting = seated && p.seat !== 4; // La Abuela is operated standing up.
      m.legs[0].rotation.x = sitting ? -1.4 : sw; m.legs[1].rotation.x = sitting ? -1.4 : -sw;
      releaseGrip(m);
      const aimX = (f & 16) || p.seat === 2 || p.seat === 3 || p.seat === 4 ? -1.5 - (p.pitch || 0) : -1.05 - (p.pitch || 0) * 0.35;
      const swK = p.swingT > 0 ? Math.sin((p.swingT / 0.42) * Math.PI) : 0;
      const thK = p.throwT > 0 ? Math.sin((p.throwT / 0.34) * Math.PI) : 0;
      m.arms[1].rotation.x = aimX - p.recoil * 0.38 - swK * (p.swingKind === 'slam' ? 1.3 : 0.95);
      m.arms[1].rotation.z = swK * (p.swingKind === 'bash' ? 0.4 : -0.45);
      m.arms[0].rotation.x = p.throwT > 0 ? -2.2 + thK * 1.4 : (f & 16 || seated ? -1.2 - p.recoil * 0.25 : -0.65 - sw * 0.35);
      m.arms[0].rotation.z = swK * 0.2;
      // Use the same interpolated clock for the boots and the moving truck.
      const support=!seated && !downed ? Math.max(groundAt(c.x,c.z,c.y),
        truckTop(truckNow(now),c.x,c.z,c.y)) : c.y;
      animateBody(m,c,dt,tt,downed?'down':sitting?'seated':'player',true,near(c.x,c.z,16),reduceMotion,!!(f & L.CROUCH_FLAG),c.y-support);
      if (m.hem && m.motion) {
        const stride = seated || downed || reduceMotion ? 0 : m.motion.speed;
        const phase = m.motion.phase;
        const gust=reduceMotion || seated || downed ? 0 : .018*Math.sin(tt*2.6+c.x*.21)*Math.cos(tt*1.7+c.z*.12);
        m.hem.set(stride*Math.sin(phase-.55)*.052+gust, stride*Math.cos(phase*2-.65)*.025+.09*m.motion.duck,
          stride*m.motion.front*.064-.08*m.motion.duck, stride*m.motion.side*.064);
      }
      const weapon=WIDS[p.wIdx];
      const busy=p.throwT || p.swingT || seated || downed || !m.gunMount?.visible;
      const progress=busy || reduceMotion ? 0 : L.remoteReload(f);
      p.draw=busy || reduceMotion || (f&16) ? 0 : Math.max(0,p.draw-dt/.28);
      // Smooth packet spacing without continuing to reload after a swap or shot.
      p.reload=!progress || progress<p.reload ? progress :
        p.reload+(progress-p.reload)*(1-Math.exp(-dt*24));
      const work=m.gunMount && workWeapon(m,weapon,p.reload);
      if (m.gunMount?.visible) {
        // Lower the stock gradually between bursts. A shot always gets the
        // exact firing pose, even on a single-snapshot trigger pull.
        const aimed = !!(f & 16);
        p.shoulder = aimed ? 1 : (p.shoulder || 0)*Math.exp(-dt*5);
        const ready = reduceMotion ? 1 : p.shoulder;
        const pitch = (p.pitch || 0) + p.recoil*.082;
        const draw=p.draw*p.draw*(3-2*p.draw);
        const carry = !busy && holdLongGun(m,weapon,
          pitch - (1-ready)*.21, .58+.42*ready, p.recoil,work,draw,true);
        if (!carry && draw) m.arms[1].rotation.x+=draw*.72;
        const melee = WIDS[p.wIdx]==='machete' || WIDS[p.wIdx]==='martillo';
        if (!carry) poseWeapon(m,melee ? .25+swK : pitch - (aimed ? 0 : .18));
      }
      if (rich && m.spine && !downed && !seated) {
        m.spine.rotation.x += p.recoil*.082;
        m.spine.rotation.y += p.recoil*.09 - thK*.35;
        m.spine.rotation.z -= swK*.24;
      }
      // the revive + ring over a downed friend (never bleeds out)
      if (downed) {
        if (!p.ring) { p.ring = makeBleedRing(); scene.add(p.ring); }
        p.ring.visible = true; p.ring.position.set(c.x, c.y + 1.5, c.z); p.ring.quaternion.copy(camera.quaternion); setBleed(p.ring, 1);
      } else if (p.ring) p.ring.visible = false;
      if (p.earSteam > 0) {
        p.earSteam -= dt;
        if (R() < dt * 16) {
          const rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw), side = R() < 0.5 ? 1 : -1;
          emit(c.x + rx * 0.2 * side * sc, c.y + 1.85 * sc, c.z + rz * 0.2 * side * sc, 1, STEAM, { speed: 0.2, up: 1.5, life: 0.9, g: -0.7 });
        }
      }
      let mal = worldMazo.get(p.id);
      if (pw === 'mazo') {
        if (!mal) { mal = makeFiestaMallet(); mal.scale.setScalar(1.15); scene.add(mal); worldMazo.set(p.id, mal); }
        mal.visible = true;
        mal.position.set(c.x - Math.sin(c.yaw) * 0.7, c.y + 1.1, c.z - Math.cos(c.yaw) * 0.7);
        mal.rotation.set(Math.sin(tt * 16) * 1.2, c.yaw, 0.2);
      } else if (mal) { mal.visible = false; }
    }
    for (const [id, mal] of worldMazo) if (!ents.pl.has(id) || powerOf(id) !== 'mazo') { scene.remove(mal); disposeTree(mal); worldMazo.delete(id); }
    for (const o of ents.pj.values()) { const c = cur(o, now); o.m.position.set(c.x, c.y, c.z); if (o.kind === 2) { o.m.rotation.x = 0; o.m.rotation.y += dt * 5; } else { o.m.rotation.y += dt * 8; o.m.rotation.x += dt * 5; } }
    for (const o of ents.gr.values()) { const c = cur(o, now); o.m.position.set(c.x, c.y, c.z); if (o.kind !== 1) { o.m.rotation.y += dt * 8; o.m.rotation.x += dt * 5; } else o.m.rotation.y += dt * 3; }
    let i = 0; for (const k of ents.pk.values()) { if (k.flat) { k.m.position.y = k.y + 0.05; continue; } k.m.rotation.y += dt * 1.6; k.m.position.y = k.y + 0.15 + Math.sin(now / 330 + i++) * 0.08; }
    for (const {key,item} of fixedChiles) {
      if (!item.visible) continue;
      const remaining = snap[key] ? 0 : Math.max(1, Math.ceil(snap[key+'At'] - snap.t));
      item.userData.animate(t,camera.position.distanceTo(item.position),englishOn,reduceMotion,remaining);
    }
    if (chileMesh) chileMesh.userData.animate(t,camera.position.distanceTo(chileMesh.position),englishOn,reduceMotion);
    tickEarSteam(dt);
    tickCaballos(dt);
    if (myPower() === 'mazo') setMazo(true);
    else if (mazoOn) setMazo(false);
    if (myPower() === 'schnuttin' && R() < dt * 14) emit(pos.x, pos.y + 0.2, pos.z, 1, PINK, { speed: 0.6, up: 0.4, life: 0.5, g: 1 });
    deckBarrels.forEach((m, i) => { if (m.visible) m.rotation.z = Math.sin(tt * 1.4 + i) * 0.04; });
    for (const o of ents.br.values()) {
      const c = cur(o, now, 0);
      o.m.position.set(c.x, c.y, c.z);
      o.m.rotation.x += dt * 13 * (o.dir || 1);
      if (R() < dt * 24) emit(c.x, c.y - 0.15, c.z, 1, [...MARIGOLD, ...DUST], { speed: 2, up: 1.5, life: 0.6, g: 5 });
    }
    if (!reduceMotion) for (const m of ents.acid.values()) {
      const {x,y,z} = m.position;
      if (R()<dt*9) emit(x+(R()-.5)*2,y+.15,z+(R()-.5)*2,1,ACID,
        { speed:.38, up:.84, life:.68, g:-.5, look:'puff' });
    }
    for (const o of ents.sa.values()) {
      const k = Math.max(0.1, Math.min(1, (o.rem ?? 10) / 2));
      if (o.m.userData.mats) for (const q of o.m.userData.mats) q.mat.opacity = q.op * k;
      if (R() < dt * 4) emit(o.m.position.x + (R() - 0.5) * 1.8, o.m.position.y + 0.12, o.m.position.z + (R() - 0.5) * 1.8, 1, [[1, 0.35, 0.1], [1, 0.7, 0.2]], { speed: 0.3, up: 0.9, life: 0.5, g: -0.5 });
    }
    for (const o of ents.eq.values()) {
      const c = cur(o, now, 0);
      o.m.position.set(c.x, c.y, c.z);
      const fade = Math.max(0.15, Math.min(1, (o.rem ?? 10) / 1.2));
      if (o.m.userData.mats) for (const q of o.m.userData.mats) q.mat.opacity = q.op * fade;
      if (o.m.userData.ring) o.m.userData.ring.rotation.z = tt * 1.5;
      if (o.m.userData.core) o.m.userData.core.rotation.y = tt * 2.4;
      if (o.kind === 'regenerador' && R() < dt * 7) emit(c.x + (R() - 0.5) * 2.6, c.y + 0.2, c.z + (R() - 0.5) * 2.6, 1, GOLD, { speed: 0.4, up: 1.6, life: 0.8, g: -0.4 });
      else if (o.kind === 'drenaje' && R() < dt * 9) emit(c.x + (R() - 0.5) * 2.2, c.y + 0.3 + R() * 0.6, c.z + (R() - 0.5) * 2.2, 1, BLUE, { speed: 1.8, up: 0.8, life: 0.35, g: 1 });
    }
    // the truck rolls through, the gun on offer spins over the bed
    if (truckObj) {
      const c = truckNow(now) || truckBody(truckAt(snap.tk[5],!!truckObj.plan,truckObj.plan ?? undefined)) || { ...cur(truckObj,now), plan:truckObj.plan };
      const stopped = c.stopped ?? truckObj.stopped;
      if (truckObj.plan) {
        train.tick(c,truckTime(now) ?? snap.tk[5],dt,reduceMotion,stopped,
          (name,source,...args)=>sfxAt(name,source.x,source.z,name==='trainWhistle'?80:38,...args),
          near(c.x,c.z,55) ? trainSteam : null);
      } else truck.ride(c, truck.root.position, dt, reduceMotion, wheelContact, wheelSplash, waterAt);
      truck.root.position.set(c.x, c.y, c.z); truck.root.rotation.y = c.yaw;
      truck.show.rotation.y += dt * 1.8; truck.show.position.y = (truck.show.userData.baseY ?? 3.6) + Math.sin(tt * 2) * 0.12;
      if (!truckObj.plan && !stopped && near(c.x, c.z, 30) && t > engineT) { sfx('engine', panTo(c.x, c.z), volTo(c.x, c.z, 30)); engineT = t + 0.6; }
    }
    const j = jeepNow(now);
    world.wake.w = 0;
    if (j) {
      const old = jeep.root.position;
      const travel = Math.hypot(j.x-old.x, j.z-old.z);
      // Local prediction carries only the transform. Occupancy comes from the snapshot.
      if (!reduceMotion && jeepObj?.driver && dt > 0 && travel < 2 && j.y < (waterAt(j.x,j.z) ?? -Infinity)+.12) {
        const sign = (j.x-old.x)*Math.sin(j.yaw) + (j.z-old.z)*Math.cos(j.yaw);
        world.wake.set(j.x, j.z, sign > 0 ? j.yaw+Math.PI : j.yaw, Math.min(1, travel/(dt*9)));
      }
      jeep.ride(j,old,dt,reduceMotion || !jeepObj?.driver,wheelContact,jeepObj?.driver ? wheelSplash : null,waterAt,jeepObj?.flats);
      jeep.root.position.set(j.x, j.y, j.z); jeep.root.rotation.y = j.yaw;
      // Park the unmanned gun in vehicle space. Even a server yaw one
      // tick behind local steering made the old turret swing on every turn.
      const gunner = jeepObj?.gunner;
      const { traverse, tp } = jeepObj;
      jeep.turret.rotation.set(gunner ? tp : 0, gunner ? traverse : 0, 0, 'YXZ');
      if (!reduceMotion && gunner && ents.pl.get(gunner)?.recoil>0) jeep.rotor.rotation.z+=dt*26;
      jeep.turret.visible = me?.seat !== 'g' && !jeepObj?.dead;
      jeep.root.rotation.z = jeepObj?.dead ? 0.32 : 0; // a wreck sits crooked and smokes
      if ((jeepObj?.dead || jeepObj?.hp < 30) && R() < dt * (jeepObj.dead ? 14 : 4)) emit(j.x, j.y + 1.2, j.z, 1, SMOKE, { speed: 0.6, up: 2.2, life: 1.6, g: -0.6, look: 'puff' });
    }
    for (const [id, m] of extraJeeps) { // the other Toros
      const o = toroObjs.get(id), c = o && cur(o, now); if (!c) continue;
      m.ride(c, m.root.position, dt, reduceMotion || !o.driver, wheelContact, o.driver ? wheelSplash : null, waterAt,o.flats);
      m.root.position.set(c.x, c.y, c.z); m.root.rotation.y = c.yaw; m.root.rotation.z = o.dead ? 0.32 : 0;
      m.turret.rotation.set(o.gunner?o.tp:0,o.gunner?o.traverse:0,0,'YXZ');
      if (!reduceMotion && o.gunner && ents.pl.get(o.gunner)?.recoil>0) m.rotor.rotation.z+=dt*26;
      m.turret.visible = !o.dead;
      if ((o.dead || o.hp < 30) && R() < dt * (o.dead ? 14 : 4)) emit(c.x, c.y + 1.2, c.z, 1, SMOKE, { speed: 0.6, up: 2.2, life: 1.6, g: -0.6, look: 'puff' });
      if (o.driver && near(c.x, c.z, 30) && t > (o.engineT || 0)) { sfx('engine', panTo(c.x, c.z), volTo(c.x, c.z, 30) * 0.6); o.engineT = t + 0.8; }
    }
    world.flattenCacti(j,dt, scars.uproot);
    world.brush?.tick(dt,me?.st==='alive' && !me.seat ? pos : null,j);
    pots.tick(dt,j,pos);
    tracks?.tick(dt);
    if (world.secrets) {
      const fSince = floodAt ? performance.now() / 1000 - floodAt : -1, orbSince = orbitalAt ? performance.now() / 1000 - orbitalAt : -1, sec = world.secrets;
      sec.keys(snap?.fk,now/1000);
      sec.set(fSince, orbSince);
      sec.doors(SECRET.doors, dt);
      sec.crates.tick(dt);
      if (snap?.cart) {
        const d = cartNow(now), joint = Math.floor(d/1.86);
        sec.railway(d,tt,snap.cart[1]);
        if (snap.cart[1] && lastJoint !== joint) {
          const q=railAt(d);
          sfxAt('railClack',q.x,q.z,15,snap.cart[1]>0);
        }
        lastJoint = joint;
      }
      if (mode==='playing' && joined) {
        if(pos.x>61 && pos.z>48) sec.leaks(dt,reduceMotion,pipeImpact);
        if(pos.x>22 && pos.z<-40) sec.plant.userData.tick(dt,reduceMotion,pipeImpact);
      }
      if (fSince > FLOOD.delay && fSince < FLOOD.duration) {
        const front = floodFront(fSince);
        if (!roared) { roared = true; sfx('floodRoar',1,panTo(0,FLOOD.z0),volTo(0,FLOOD.z0,90)); }
        // The recorded wave peaks about two seconds in. Hear it pass once,
        // wherever the player is standing when the local bore arrives.
        if (!heardSurge) {
          const localAge = fSince-arrival(pos.x,pos.z);
          if (localAge>=-2) {
            heardSurge = true;
            if (localAge<.5) sfx('surge');
          }
        }
        if (!reduceMotion && (nextSpray -= dt) <= 0) {
          nextSpray = (touch ? .09 : .045) * (.55 + R());
          sec.flood.spray(R, floodSplash);
          sec.spillways.spray(fSince,R,(x,y,z) => {
            if (!near(x,z,85)) return;
            floodSplash(x,y,z);
            // Heavy spray rolls out ahead of the jet, above the churning foot.
            emit(x,y+1.2,z+1.65,touch ? 2 : 4,MIST,{speed:3,up:4,life:2,g:.8,drag:1.3,look:'puff',size:4.6});
          });
          const sprayTunnel=(x,y,z,impact) => {
            if (!near(x,z,28)) return;
            emit(x,y,z,touch ? 3 : 7,WATER,{speed:2,up:2.7,life:.47,g:10,drag:.6,look:'spark'});
            if (impact) {
              emit(x,y,z,touch ? 1 : 2,MIST,{speed:1.6,up:1.2,life:.75,g:.8,drag:1.4,look:'puff',size:1.8});
            } else if (R()<.3) emit(x,y,z,1,MIST,{speed:1.6,up:1.3,life:.36,g:.7,drag:1.4,look:'puff'});
          };
          if (SECRET.crack) sec.sluice.spray(fSince,R,sprayTunnel);
        }
        const dz = Math.abs(front - pos.z);
        if (dz < 16 && !reduceMotion) shake = Math.max(shake, .17 * (1 - dz / 16));
      }
      if (!SECRET.crack && near(CRACK.x, CRACK.z, 5) && (draftT -= dt) <= 0) { // a draught escapes between the crates
        draftT = 2 + R() * 2; emit(CRACK.x + 0.2, CRACK.y + 0.8 + R() * 2.2, CRACK.z + (R() - 0.5) * 1.4, 1, DUST, { speed: 0.4, up: 0.15, life: 1.8, g: -0.05, drag: 0.5, size:.32, look: 'puff' });
      }
      const gunner = abuelaBy ? ents.pl.get(abuelaBy) : null;
      sec.abuela.visible = me?.seat !== 'm';
      sec.abuelaGun.rotation.y = gunner ? cur(gunner, performance.now()).yaw : MINIGUN.yaw;
      sec.abuelaGun.rotation.x = gunner ? Math.max(-1.15, Math.min(.65, gunner.pitch || 0)) : 0;
      if (gunner?.recoil > 0 && !reduceMotion) sec.rotor.rotation.z += dt * 26;
    }
    if (world.bellRing) {
      world.bellRing.visible = snap?.ph === 'lobby';
      if (world.bellRing.visible) {
        world.bellRing.material.opacity = 0.55 + 0.3 * Math.sin(tt * 3.5);
        world.bellRing.scale.setScalar(0.96 + 0.08 * Math.sin(tt * 3.5));
      }
    }
    world.night?.tick(reduceMotion ? 0 : tt);
    gunFx(dt);
  }

  // the dogs and the elote man, off the match clock (smooth: no waiting for the next update)
  function critters(dt, now, tt) {
    const st = snap ? serverT + Math.min(0.5, (now - serverAt) / 1000) : tt;
    dogT = st;
    const all = dogsAt(st);
    for (const d of dogs) {
      const s = all[d.i], m = d.m; if (!s) continue;
      m.root.position.set(s.x, dogFloor(winter, s.x, s.z), s.z); m.root.rotation.y = s.yaw;
      m.lod?.(!near(s.x, s.z, zoom ? 26 : 13));
      if (d.happyT > 0) d.happyT = Math.max(0, d.happyT - dt);
      const sp = d.happyT > 0 ? 18 : s.gait === 3 ? 22 : s.gait === 2 ? 14 : s.gait === 1 ? 8 : s.gait === 4 ? 11 : 0;
      m.phase += dt * sp; const a = s.gait === 0 && !(d.happyT > 0) ? 0 : Math.sin(m.phase) * (s.gait === 3 ? 0.9 : s.gait === 4 ? 0.7 : 0.5);
      m.legs[0].rotation.x = a; m.legs[1].rotation.x = a; m.legs[2].rotation.x = -a; m.legs[3].rotation.x = -a;
      m.root.position.y += (s.gait === 3 ? Math.abs(Math.sin(m.phase)) * 0.08 : 0) + (d.happyT > 0 ? Math.abs(Math.sin(tt * 15)) * 0.14 : 0);
      m.head.rotation.x = s.gait === 0 ? 0.55 + Math.sin(tt * 7 + d.i) * 0.12 : s.gait === 4 ? -0.15 + Math.sin(tt * 3 + d.i) * 0.1 : 0; // sniffing / looking back at the other one
      m.head.rotation.y = s.gait === 0 ? Math.sin(tt * 1.3 + d.i) * 0.5 : s.gait === 4 ? Math.sin(tt * 2.1 + d.i * 2) * 0.6 : 0;
      m.tail.rotation.y = s.gait === 4 ? 0 : Math.sin(tt * (d.happyT > 0 ? 22 : 12) + d.i) * 0.6; m.tail.rotation.x = s.gait === 4 ? 0.9 : 0; // the pair: tails tucked, stuck
    }
    if (near(dogs[0].m.root.position.x, dogs[0].m.root.position.z, 18) && (barkT -= dt) <= 0) { barkT = 5 + R() * 9; sfx('bark', panTo(dogs[0].m.root.position.x, dogs[0].m.root.position.z), volTo(dogs[0].m.root.position.x, dogs[0].m.root.position.z, 18)); }
    // the elote man fans the grill, now and then holds up an elote; steam off the pot
    const v = cart.vendor, sayIt = eloteSay >= 0;
    v.arms[1].rotation.x = -1.2 + Math.sin(tt * 9) * 0.25; v.arms[1].rotation.z = Math.sin(tt * 9) * 0.2;
    v.arms[0].rotation.x = sayIt ? -2.6 + Math.sin(tt * 6) * 0.15 : -0.3 + Math.sin(tt * 1.4) * 0.1;
    v.root.position.y = Math.abs(Math.sin(tt * 2.2)) * 0.03; v.root.rotation.y = Math.PI + Math.sin(tt * 0.5) * 0.25;
    if ((steamT -= dt) <= 0 && near(ELOTE.x, ELOTE.z, 35)) { steamT = touch ? 0.25 : 0.12; const c = cart.root; emit(c.position.x + Math.sin(ELOTE.yaw) * 0.3, c.position.y + 1.75, c.position.z + Math.cos(ELOTE.yaw) * 0.3, 1, STEAM, { speed: 0.3, up: 1.2, life: 1.4, g: -0.6, drag: 1 }); }
  }

  function effects(dt, now) {
    if ((spillT -= dt) <= 0 && near(0, BOUNDS.z0, 70)) { // spray off the foot of the dam's spillway
      spillT = touch ? 0.1 : 0.05;
      emit((R() - 0.5) * 5, creekWaterY(BOUNDS.z0) + river.foot.value + 0.3, BOUNDS.z0 + 0.3 + R() * 0.8, 1, MIST, { speed: 1.4, up: 2.6, life: 1.8, g: -0.15, drag: 1.1, look: 'puff' });
    }
    for (let i = 0; i < PN; i++) {
      const p = parts[i]; if (p.life <= 0) continue;
      p.life -= dt; if (p.life <= 0) { pPos[i * 3 + 1] = -999; continue; }
      const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt;
      pPos[i * 3] += p.vx * dt; pPos[i * 3 + 1] += p.vy * dt; pPos[i * 3 + 2] += p.vz * dt;
      const x = Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, pPos[i * 3])), z = Math.max(BOUNDS.z0, Math.min(BOUNDS.z1, pPos[i * 3 + 2]));
      const gy = terrain(x, z);
      const highWater = creekWaterY(z)+(river.age.value >= 0 ? FLOOD.depth+.4 : 0);
      if (pPos[i * 3 + 1] < highWater && pPos[i * 3 + 1] < (waterAt(x,z) ?? -Infinity)) { p.life = 0; pPos[i * 3 + 1] = -999; continue; }
      if (pPos[i * 3 + 1] < gy + 0.03) { pPos[i * 3 + 1] = gy + 0.03; p.vy = 0; p.vx *= 0.5; p.vz *= 0.5; pLook[i * 4 + 1] = -Math.abs(pLook[i * 4 + 1]); }
      pLook[i * 4] = p.life / p.span;
    }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true; pGeo.attributes.aLook.needsUpdate = true;
    for (const tr of tracers) if (tr.visible) { tr.life -= dt; if (tr.life <= 0) tr.visible = false; }
    for (const b of beams) if (b.visible) {
      b.life-=dt;
      const f=Math.max(0,b.life/.38);
      b.children[0].material.opacity=f*f;
      b.children[1].material.opacity=.93*f;
      b.children[2].material.opacity=.27*f;
      b.scale.x=b.scale.y=.45+f*.74;
      if(b.life<=0) b.visible=false;
    }
    for (let i = blasts.length - 1; i >= 0; i--) { // each flash swells and fades over its own short life (the fast ones ease out)
      const b=blasts[i], dur=b.dur || .3;
      // Strikes arrive on the server clock, even on a slow GPU. Movement's
      // capped timestep would leave dozens of old flashes in the viewport.
      const step=b.impactAt===undefined ? dt : Math.min(b.life,Math.max(0,(now-b.impactAt)/1000));
      if(b.impactAt!==undefined) b.impactAt+=step*1000;
      b.life-=step;
      const q=Math.max(0,b.life/dur);
      if (b.m.geometry === rippleGeo && river.age.value>=0) {
        const at = b.m.position, level = waterAt(at.x,at.z);
        if (level == null) b.life = 0;
        else at.y = level+.09;
      }
      if (b.rise) {
        if (rich) b.spin += step*(b.driftX>0 ? .56 : -.46);
        b.m.position.y += step*b.rise*(q+step/(2*dur));
        b.m.position.x += step*b.driftX; b.m.position.z += step*b.driftZ;
        b.m.material.color.multiplyScalar(Math.exp(-(b.cooling ?? 2)*step));
      }
      b.m.scale.setScalar((b.s0 ?? 1) + dur * b.big * (b.ease ? 1 - q * q : 1 - q)); b.m.material.opacity = q * (b.op ?? 0.8);
      if (b.m.geometry === plumeGeo) { b.m.quaternion.copy(camera.quaternion); b.m.rotateZ(b.spin ?? 0); }
      if (b.m.geometry === orbitalBeamGeo) {
        b.m.scale.y=1;
        b.m.rotation.y=Math.atan2(pos.x-b.m.position.x,pos.z-b.m.position.z);
      }
      if (b.life <= 0) { b.m.visible = false; blastPool[b.m.userData.look].push(b.m); blasts.splice(i, 1); }
    }
    if (blastLight && blastLight.intensity > 0) blastLight.intensity = Math.max(0, blastLight.intensity - dt * 300);
    tickGibs(dt); tickShards(dt);
    world.water.material.emissive.setRGB(0.04, 0.2 + Math.sin(performance.now() / 400) * 0.04, 0.25);
    const bf = snap?.bf;
    const bfPh = !bf ? 'idle' : (bf[0] ? 'blow' : 'warn');
    const matchTime = Number.isFinite(drawOff) ? now / 1000 - drawOff : snap?.t ?? 0;
    const bfLeft = bf ? Math.max(0, bf[1] - Math.max(0, matchTime - snap.t)) : 0;
    world.bufadora.tick(bfPh, bfLeft, matchTime, waterAt(BUFADORA.x, BUFADORA.z));
    if (bfPh === 'warn' && near(BUFADORA.x, BUFADORA.z, 28)) shake = Math.max(shake, 0.08);
    // night falls (or lifts) over a few seconds
    if (Math.abs(nightK - nightTarget) > 0.001) { nightK += Math.sign(nightTarget - nightK) * Math.min(Math.abs(nightTarget - nightK), dt / 3.5); world.night?.set(nightK); }
  }

  function drawProjectiles(dt, now) {
    for (const o of ents.pr.values()) {
      const age = Math.max(0, Math.min(0.14, (now - (o.at || now)) / 1000));
      const point = o.m.position.set(o.to.x + o.vx * age, o.to.y + o.vy * age, o.to.z + o.vz * age);
      // Only a live launch event starts at the barrel. A player joining
      // mid-flight sees the projectile directly on its server trajectory.
      if (o.launchBy != null) {
        o.origin = muzzleOf(o.launchBy);
        o.launchBy = null;
        o.launched = now;
      }
      if (o.origin) {
        const t = (now - o.launched) / 65;
        if (t < 1) point.lerp(o.origin, (1 - t) ** 2);
        else o.origin = null;
      }
      const { x: px, y: py, z: pz } = point;
      const dx = o.vx || (o.to.x - o.from.x), dy = o.vy || (o.to.y - o.from.y), dz = o.vz || (o.to.z - o.from.z);
      if (Math.hypot(dx, dy, dz) > 0.01) o.m.lookAt(px - dx, py - dy, pz - dz);
      if (o.kind === 0) {
        if (R() < dt * 55) emit(px, py, pz, 1, SMOKE, { speed: 0.45, up: 0.55, life: 0.9, g: -0.6, look: 'puff' });
        if (!reduceMotion && R() < dt * 45) emit(px, py, pz, 1, [[1, 0.85, 0.35], [1, 0.45, 0.1]], { speed: 1.8, up: 0.3, life: 0.25, g: 4, look: 'spark' });
      } else if (o.kind === 6 && !reduceMotion) {
        emit(px,py,pz,2,[[.1,.56,1],[.46,1,1]],{speed:.73,life:.14,g:0,look:'spark'});
      } else if (o.kind === 4 && !reduceMotion) {
        emit(px,py,pz,1,ACID,{speed:.55,up:.1,life:.27,g:2,look:'puff'});
      } else if (o.kind === 1 && !reduceMotion && R() < dt * 24) {
        emit(px, py, pz, 1, PINK, { speed: 0.7, up: 0.2, life: 0.22, g: 0, look: 'spark' });
      }
    }
  }

  function placeCamera(dt) {
    vmRig.visible = false;
    const baseFov = camera.userData.base || 70;
    const wantFov = zoom ? baseFov / (zoomOf(P.current) || 1) : baseFov;
    if (Math.abs(camera.fov - wantFov) > 0.05) { camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 18); camera.updateProjectionMatrix(); }
    if (overview) { camera.position.set(34, 58, 66); camera.lookAt(-2, 0, 6); return; }
    if (mode === 'title' || mode === 'loading' || mode === 'lobby' || !joined) {
      const a = performance.now() / 14000;
      camera.position.set(Math.sin(a) * 26, 22, Math.cos(a) * 46); camera.lookAt(0, 1, Math.cos(a) * 12); return;
    }
    const st = me?.st || 'alive';
    const sh = reduceMotion ? 0 : shake; shake = Math.max(0, shake - dt * 2);
    if (me?.seat === 'd' && veh) { // chase camera behind EL TORO
      const back = 7.5, cx = veh.x + Math.sin(veh.yaw) * back, cz = veh.z + Math.cos(veh.yaw) * back;
      const cy = Math.max(veh.y + 3.4, groundAt(cx, cz, veh.y + 6) + 1.2);
      camera.position.set(cx + (R() - 0.5) * sh * 0.2, cy, cz);
      camera.lookAt(veh.x - Math.sin(veh.yaw) * 4, veh.y + 1.2, veh.z - Math.cos(veh.yaw) * 4);
      return;
    }
    const by = Math.sin(bob) * 0.04, bx = Math.cos(bob * 0.5) * 0.03;
    const lift = st === 'downed' ? -1.05 : st === 'dead' ? 2.5 : 0;
    camera.position.set(pos.x + (R() - 0.5) * sh * 0.2, pos.y + eyeH() - stepLift + by + lift + (reduceMotion || !onGround ? 0 : Math.max(-.065,spr.dip.x*.62)) + (R() - 0.5) * sh * 0.2, pos.z);
    if (me?.seat === 'm') camera.position.set(MINIGUN.x, MINIGUN.y + EYE, MINIGUN.z);
    camera.position.y = Math.min(camera.position.y,passageRoof(pos.x,pos.z,pos.y)-.32);
    camera.rotation.set(st === 'dead' ? Math.min(pitch, -0.5) : pitch, yaw, st === 'downed' ? 0.3 : 0);
    aimK += ((zoom && st === 'alive' ? 1 : 0) - aimK) * Math.min(1, dt * 14);
    if (st !== 'alive' || scoped()) return;
    vmRig.visible = true;
    const c = P.current;
    const swingingMazo = myPower() === 'mazo';
    if (vmKick > 0.9) swapK = 1; // you fired: the gun in your hands is the one you fired
    const dropping = swapK < 0.4 && swapFrom && vm.guns[swapFrom] && !swingingMazo ? swapFrom : null; // the old gun, on its way down
    vmLast = dropping || c;
    const home = vm.home[vmLast] || vm.home.rifle, F = L.feelOf(vmLast), W = L.WEAPONS[vmLast];
    for (const [id, g] of Object.entries(vm.guns)) g.visible = !swingingMazo && id === vmLast;
    mazoVm.visible = swingingMazo;
    if (swingingMazo) {
      const sw = Math.sin(t * 16);
      mazoVm.rotation.set(0.2 + sw * 1.4, 0.15, 0.4 + sw * 0.5);
      mazoVm.position.set(0.22 + sw * 0.08, -0.3 - Math.abs(sw) * 0.1, -0.45);
    }
    // everything that moves the gun, each on its own terms (gunFx runs the springs and timers):
    //   rl     a reload: out of the firing position, a jolt as each part goes out or in, the handle racked at the end
    //   sw     a swing (the stock smack, the machete, the hammer): fast out, slower back
    //   draw   a gun just swapped to, coming up from below; thr: the off hand throwing a grenade
    //   cyc    the pump or the bolt being worked after a round
    //   spr.*  the kick (back, rise, roll, twist) and the gun's weight (swx/swy trail the view, lean, dip)
    const ws = P.weapons[vmLast], reloadK = L.streakTier(me?.sk || 0)?.reloadK || 1;
    if (vmLast === 'rifle') vm.rounds?.(ws?.mag ?? 0);
    const rl = !dropping && L.reloading(P, t) && ws ? L.reloadPose(F.reload, 1 - (ws.reloadUntil - t) / ((W.reload || 1) * reloadK), vmLast, reduceMotion) : L.reloadPose(F.reload, 0, vmLast);
    if (swing >= 0) { swing += dt; if (swing > 0.3) swing = -1; }
    if (atk.t >= 0) { atk.t += dt; if (atk.t >= atk.dur) atk.t = -1; }
    const melee = W.kind === 'melee', ap = L.attackPose(atk.t >= 0 ? atk.kind : 'bash', atk.t >= 0 ? Math.min(1, atk.t / atk.dur) : 0, { lunge: lunge ? 1 : 0 });
    const chg = charging !== null ? Math.min(1, (t - charging) / (W.charge || 1)) : 0;
    const out = dropping ? swapK / 0.4 : Math.min(1, Math.max(0, 1 - (swapK - 0.4) / 0.6)), draw = out * out, thr = Math.sin((gf.throwT / 0.3) * Math.PI); // a swap: the old gun down and out, then the new one up
    const cyc = gf.firedId === vmLast ? L.cyclePose(F.cycle, gf.since) : 0, bolt = F.cycle?.[0] === 'bolt';
    const idle = reduceMotion ? 0 : 1 - Math.min(1, rl.away + draw); // breathing, when nothing else is going on
    const moveBob = !reduceMotion && onGround && !me?.seat ? 1 : 0;
    const bobX = Math.sin(bob * 0.5) * 0.008 * moveBob * idle, bobY = Math.abs(Math.sin(bob * 0.5)) * -0.008 * moveBob * idle;
    if (!reduceMotion) camera.rotation.set(pitch + ap.camP, yaw + ap.camY, ap.camR);
    const g = vm.guns[vmLast];
    g.position.set(
      home.x * (1 - 0.6 * aimK) + bx * 0.5 + bobX + spr.swx.x + ap.x + rl.side + (R() - 0.5) * chg * 0.01 - thr * 0.05 + Math.sin(t * 0.9) * 0.0018 * idle,
      home.y + 0.03 * aimK + by * 0.5 + bobY + spr.swy.x + spr.dip.x + ap.y + rl.lift - draw * 0.34 - thr * 0.1 + Math.sin(t * 1.7) * 0.0022 * idle,
      home.z + spr.back.x + ap.z + rl.back + cyc * 0.014);
    g.rotation.set(
      spr.rise.x + ap.rx + rl.pitch - draw * 0.9 - spr.swy.x * 1.5 - thr * 0.25 + cyc * (bolt ? 0.07 : -0.03),
      0.06 + ap.ry + rl.yaw + spr.twist.x - spr.swx.x * 2,
      spr.roll.x + spr.lean.x + ap.rz + rl.roll + draw * 0.5 + thr * 0.3 + cyc * (bolt ? 0.28 : 0.05) + Math.sin(t * 1.1) * 0.004 * idle);
    // Lift the hammer into view at rest. The hands follow the same arc.
    if (vmLast === 'martillo') {
      g.rotation.x += .69;
      g.rotation.y += .41;
    }
    const parts = vm.parts[vmLast];
    if (parts) {
      const recBack = gf.firedId === vmLast ? Math.max(0, 1 - gf.since / 0.075) : 0;
      if (parts.updateAction) {
        const fraction = ws ? THREE.MathUtils.clamp(ws.mag / W.mag, 0, 1) : 1;
        parts.updateAction(fraction, rl, reduceMotion ? 0 : recBack);
      }
      if (parts.spear) parts.spear.visible = !!ws?.mag || rl.progress > .62;
      if (parts.arc) {
        parts.arc.visible = rl.ventOpen < .05;
        parts.arc.scale.set(1+3*chg, 1+chg*.55, 1+3*chg);
      }
      const setHome = (obj) => { if (obj?.userData?.home) { const h = obj.userData.home; obj.position.set(h.x, h.y, h.z); obj.rotation.set(h.rx, h.ry, h.rz); } return obj?.userData?.home; };
      const lh = setHome(parts.leftHand), rh = setHome(parts.rightHand);
      if (lh && parts.leftHand) {
        if (!reduceMotion) {
          parts.leftHand.rotation.z -= .36*draw + .19*thr;
          parts.leftHand.position.y -= draw*.047;
          parts.leftHand.position.z += .022*draw;
        }
        parts.leftHand.visible = thr <= 0.02 && !lh.hidden;
      }
      if (rh && parts.rightHand) {
        parts.rightHand.rotation.z = rh.rz + ap.rz*.15 + (reduceMotion ? 0 : .11*draw - rl.away*.065);
      }
      if (parts.pump) { const h = setHome(parts.pump); parts.pump.position.z = (h?.z || 0) + Math.min(1, cyc + rl.rack) * 0.09; }
      if (parts.bolt) { const h = setHome(parts.bolt); parts.bolt.rotation.z = (h?.rz || 0) + Math.min(1, cyc * 2.2 + rl.rack * 2) * 0.7; parts.bolt.position.z = (h?.z || 0) + Math.max(0, Math.min(1, cyc * 1.6 - 0.6 + rl.rack)) * 0.06; }
      if (parts.slide) { const h = setHome(parts.slide); parts.slide.position.z = (h?.z || 0) + Math.max(recBack * 0.055, rl.rack * 0.065); }
      if (parts.handle) { const h = setHome(parts.handle); parts.handle.position.z = (h?.z || 0) + Math.max(recBack * 0.03, rl.rack * 0.07); }
      if (parts.latch) { const h = setHome(parts.latch); parts.latch.rotation.z = (h?.rz || 0) + rl.ventOpen * 0.55; }
      if (parts.barrels) { const h = setHome(parts.barrels); parts.barrels.rotation.x = (h?.rx || 0) - rl.ventOpen * 0.72; }
      if (parts.shell) {
        const h = setHome(parts.shell);
        if (vmLast === 'escopetita') {
          parts.shell.visible = rl.ventOpen > 0.2 && rl.shellIn > 0.03;
          parts.shell.position.z = (h?.z || 0) - rl.shellIn * 0.09;
        } else {
          parts.shell.visible = rl.shellIn > 0.03;
          parts.shell.position.y = (h?.y || 0) + rl.shellIn * 0.055;
          parts.shell.position.z = (h?.z || 0) - rl.shellIn * 0.035;
        }
      }
      if (parts.upper) { const h = setHome(parts.upper); parts.upper.position.y = (h?.y || 0) + rl.ventOpen * 0.025; parts.upper.rotation.x = (h?.rx || 0) + rl.ventOpen * 0.08 + chg*.08; }
      if (parts.lower) { const h = setHome(parts.lower); parts.lower.position.y = (h?.y || 0) - rl.ventOpen * 0.022; parts.lower.rotation.x = (h?.rx || 0) - rl.ventOpen * 0.07 - chg*.08; }
      poseHands(parts,vmLast,rl,recBack,thr,reduceMotion);
      alignSleeve(parts.leftHand,-1);
      alignSleeve(parts.rightHand,1);
      if (parts.crystals) {
        const ammoF = ws && W.mag ? ws.mag / W.mag : 1, showAll = rl.magOut > 0.25;
        for (const nd of parts.crystals.userData?.needles || []) {
          const vis = showAll || (nd.userData.i / 8) < ammoF;
          nd.visible = vis;
          nd.scale.setScalar(vis ? 1 : 0.2);
        }
      }
      if (parts.fins) {
        [parts.fins.userData?.left, parts.fins.userData?.right].forEach((fn, i) => {
          if (!fn) return;
          const h = setHome(fn);
          fn.rotation.z = (h?.rz || 0) + (i === 0 ? -1 : 1) * (rl.ventOpen * 0.48 + chg * 0.2);
        });
      }
      if (parts.core) parts.core.scale.setScalar(1 + chg * 0.35 + (ap.trail || 0) * 0.25 + (ap.crush || 0) * 0.3 + rl.prime * 0.15);
      if (vmLast === 'torreta' && parts.barrel) {
        if (gf.firedId === 'torreta' && gf.since < 0.22) barrelSpin += dt * 26;
        parts.barrel.rotation.z = barrelSpin;
        if (parts.belt) { const h = setHome(parts.belt); parts.belt.position.y = (h?.y || 0) + (gf.firedId === 'torreta' && gf.since < 0.09 ? Math.sin(t * 70) * 0.006 : 0); }
      }
    }
    vm.slashArc.visible = melee && !reduceMotion && ap.trail > 0.05;
    if (vm.slashArc.visible) {
      vm.slashMat.opacity = ap.trail * 0.2;
      vm.slashMat.color.setHex(vmLast === 'martillo' ? 0xc285ff : vmLast === 'machete' ? 0x88faff : 0xffe4a0);
      vm.slashArc.position.set(0.02, -0.02, -0.44);
      vm.slashArc.rotation.set(atk.kind === 'slam' ? 0.85 : 0.25, (atk.kind === 'slashL' ? -1 : 1) * (0.45 - ap.trail * 0.8), ap.trailRoll);
      vm.slashArc.scale.setScalar(vmLast === 'martillo' ? 1.35 : melee ? 1.0 : 0.72);
    }
    vm.throwRig.visible = thr > 0.02;
    if (vm.throwRig.visible) {
      const tk = 1 - gf.throwT / 0.3, tr = vm.throwRig.userData;
      if (tr.frag) tr.frag.visible = nadeKind !== 'sticky';
      if (tr.sticky) tr.sticky.visible = nadeKind === 'sticky';
      vm.throwRig.position.set(-0.22 + tk * 0.08, -0.26 + Math.sin(tk * Math.PI) * 0.22, -0.32 - tk * 0.26);
      vm.throwRig.rotation.set(-0.6 + tk * 2.1, tk * 1.2, 0.2);
    }
    // the flash: two or three frames of it, a new size and angle every round, and a light on the gun; the laser glows as it charges
    const fl = vmLast !== 'haz' && vmLast !== 'lanzallamas' && vmKick > 0.45 && !melee && F.flash > 0, col = FLASH[vmLast] || 0xffd060;
    vm.flash.visible = fl || chg > 0.05; vm.glow.intensity = fl ? 0.7 * F.flash : chg * 0.5;
    if (vm.flash.visible) {
      g.updateMatrix(); vm.flash.position.copy(vm.muzzle[vmLast]).applyMatrix4(g.matrix); vm.flash.rotation.set(0, g.rotation.y, fl ? gf.flashRoll : t * 9);
      vm.flash.scale.setScalar(fl ? gf.flashK * (0.3 + vmKick * 0.25) : chg * 0.9); vm.flashMat.color.setHex(col); vm.glow.color.setHex(col); vm.glow.position.copy(vm.flash.position);
    }
    if (vmLast==='plasma' && ws && !reduceMotion) {
      const heat = 1-ws.mag/W.mag;
      g.updateMatrix();
      vm.glow.position.copy(vm.muzzle[vmLast]).applyMatrix4(g.matrix);
      vm.glow.color.setHex(heat>.8 ? 0xff6129 : 0x32cbff);
      vm.glow.intensity += heat*heat*.52;
    } else if (vmLast==='haz' && gf.firedId==='haz' && gf.since<.17) {
      g.updateMatrix();
      vm.glow.position.copy(vm.muzzle[vmLast]).applyMatrix4(g.matrix);
      vm.glow.color.setHex(0x23eaff);
      vm.glow.intensity=.42;
    }
  }

  // the lobby preview draws into the rectangle the panel left for it
  function renderPreview(now) {
    const el = (mode === 'title' || mode === 'lobby' || mode === 'loading') && root.querySelector('[data-preview]');
    if (!el || !pvModel) return;
    const cr = canvas.getBoundingClientRect(), r = el.getBoundingClientRect();
    const x = r.left - cr.left, y = r.top - cr.top, w = r.width, h = r.height;
    if (w < 20 || h < 20) return;
    pvSpin.rotation.y = now / 1600;
    if (!reduceMotion) {
      pvModel.legs[0].rotation.x = Math.sin(now / 500) * .05;
      if (pvModel.holding) holdLongGun(pvModel,'rifle',-.27+.025*Math.sin(now/730),0);
      else pvModel.arms[0].rotation.x = Math.sin(now / 700) * .1;
    }
    pvCam.aspect = w / h; pvCam.fov = w / h < 0.8 ? 38 : 30; pvCam.updateProjectionMatrix();
    renderer.setScissorTest(true); renderer.setViewport(x, cr.height - y - h, w, h); renderer.setScissor(x, cr.height - y - h, w, h);
    renderer.clearDepth(); renderer.render(pvScene, pvCam);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, cr.width, cr.height);
  }

  let submerged = false;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const raw = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, raw); last = now; // a long frame slows the game clock instead of tunnelling through walls
    t += dt; drawOff = easeClock(drawOff, clockOff, dt);
    // measured in real time: the scale governor has to be able to see a slow machine (a clamped step can never read under 20)
    fpsT += raw; fpsN++; if (fpsT >= 1) { fps = fpsN / fpsT; fpsT = 0; fpsN = 0; if (!ultra && gov.tick(fps) !== renderer.getPixelRatio()) renderer.setPixelRatio(gov.scale); }
    pollPad(dt);
    if (joined && (mode === 'playing' || mode === 'paused')) { if (mode === 'playing') update(dt); else if (!me?.seat) { const y0 = pos.y; vy -= GRAV * dt; pos.y += vy * dt; const gy = Math.max(groundAt(pos.x, pos.z, y0), truckTop(truckNow(now), pos.x, pos.z, pos.y)); if (pos.y <= gy) { pos.y = gy; vy = 0; inJet = false; } onTruck = boarding = false; } sendInput(now); }
    else if (joined && mode === 'lobby') sendInput(now);
    animate(dt, now);
    effects(dt, now);
    placeCamera(dt);
    // Apply after the weapon pose, without changing aim or magnifying
    // shake through a scope. placeCamera resets the rotation each frame.
    const kick = blastShake.sample(now/1000);
    if (kick && mode === 'playing' && !overview) camera.rotateX(kick * camera.fov / 70);
    resize();
    drawBursts();
    alien.draw(t,myId,muzzleOf,focusEnd,ents.en,ents.pl,L.ENEMIES);
    flames.draw(t, myId, eye, fwd, muzzleOf, L.WEAPONS.lanzallamas.range, wallDist,
      blastLight, ents.en.values(), e => enemyCenter(e, now), snap?.fires, waterHit);
    drawProjectiles(dt, now);
    world.traces?.tick(t);
    world.lighting.tick(t,nightK,camera.position,dt);

    for (const p of ents.pl.values()) if (p.flags & 256) camo.apply(p.m.root, p.flags & 512, t);
    const cloaked = myPower() === 'invis';
    if (cloaked && localDriver) camo.apply(localDriver.root, me.cmr, t);
    if (winter) festival.tick(camera,t,nightK);
    const atmosphere = scene.fog, cameraPos = camera.position;
    submerged = cameraPos.y < (waterAt(cameraPos.x,cameraPos.z) ?? -Infinity);
    mirrors?.update(camera,nightK,submerged,world.lighting.indoors);
    lens?.start();
    if (submerged) scene.fog = underwaterFog;
    renderer.clear(); renderer.render(scene, camera);
    lens?.composite(camera,world.sunLight,nightK,world.lighting.indoors);
    scene.fog = atmosphere;
    camo.restore();
    if (vmRig.visible && (mode === 'playing' || mode === 'paused')) {
      // The view scene stays fixed to the screen. Turn the sun into camera space
      // so highlights travel around the gloves as you turn, even under moonlight.
      key.position.copy(world.sunLight.position).transformDirection(camera.matrixWorldInverse);
      key.color.copy(world.sunLight.color);
      const light = world.lighting.local;
      vm.shelter.value.copy(light);
      key.intensity = world.lighting.indoors ? 0 : 2.1 * light.w * (1-nightK) + .92 * nightK * light.y;
      fill.intensity = 1.55 - .86 * nightK;
      fill.color.setRGB((.78-.56*nightK)*light.x, (.86-.4*nightK)*light.y, light.z);
      rim.intensity = .35 + .9 * light.y;
      if (!reduceMotion) vm.shield.value.set(shieldFlash * .55, t < rechargeUntil ? 1.12 - (rechargeUntil - t) * 1.7 : -1);
      if (cloaked) camo.apply(vmRig, me.cmr, t);
      renderer.clearDepth(); renderer.render(vmScene, vmCam);
      camo.restore();
    }
    lens?.finish(world.lighting, submerged ? t : -1);
    renderPreview(now);
    if (joined && (mode === 'playing' || mode === 'paused')) hud();
    drawRadar(now, dt);
    tensionStep(dt);
    frames++;
  }
  let W = 0, Hh = 0;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    layoutPad();
    if (w === W && h === Hh) return;
    renderer.setSize(w, h, false);
    W = w; Hh = h;
    gfxTier = pickTier(w, h);
    const gfx = graphicsOpts(gfxTier);
    const max = Math.min(window.devicePixelRatio || 1, gfx.dpr);
    if (max !== govMax) { govMax = max; gov = createScaleGovernor({ max, start: gov.scale }); } // browser zoom, another monitor
    renderer.setPixelRatio(gov.scale);
    camera.near = CAM_NEAR; camera.far = gfx.far;
    const a = w / h, deg = Math.PI / 180, base = PAD ? 74 : 70;
    camera.aspect = a; camera.userData.base = a >= 1 ? base : Math.min(82, 2 * Math.atan(Math.tan(36 * deg) / a) / deg); camera.fov = camera.userData.base; camera.updateProjectionMatrix();
    vmCam.aspect = a; vmCam.fov = a >= 1 ? 55 : 2 * Math.atan(Math.tan(31 * deg) / a) / deg; vmCam.updateProjectionMatrix();
  }
  function pause() { if (mode !== 'playing') return; input.fire = false; input.act = false; input.keys.clear(); zoom = false; adsHeld = false; setMode('paused'); }
  function disposeTree(o) { if (o.userData?.shared) return;
    o.traverse(c => {
      for (let q = c; q && q !== o; q = q.parent) if (q.userData?.shared) return;
      if (c.isSkinnedMesh) {
        // Buffer geometry is owned by the cast, shared by every live copy.
        c.skeleton.dispose();
        c.material.dispose();
      } else c.geometry?.dispose();
      c.material?.map?.dispose();
    });
  }

  const net = connect({ onSnap, onStatus: (s) => { status = s; info(); if (s === 'replaced') { joined = false; setMode('title', { note: 'Opened in another tab.' }); } } });
  onMode('loading', {});
  setPreview(L.DEFAULT_LOOK);
  raf = requestAnimationFrame(frame);

  const api = {
    // join the match. In the lobby you wait there (pick your look, get ready); a match already running drops you in.
    async start() {
      if (joining || mode === 'playing') return;
      if (audio) { audio.resume(); audio.music(true); }
      if (joined) { if (snap?.ph === 'lobby') setMode('lobby'); else { if (!PAD) lock(); setMode('playing'); } return; }
      joining = true;
      const r = await join().catch(() => ({ ok: false, data: { error: 'No connection to the canyon.' } }));
      joining = false;
      if (!r.ok) { if (document.pointerLockElement) document.exitPointerLock?.(); setMode('title', { note: r.data?.error || 'Could not get in.' }); return; }
      const m = r.data.me; myId = m.id; me = m; joined = true; lastAg = m.ag; P = L.createPlayer(m.ws || L.START_WEAPONS); wvSeen = -1; prevSt = m.st; syncWeapons();
      if (m.corr) { slide.x=slide.z=0; pos = { x: m.corr[0], y: m.corr[1], z: m.corr[2] }; if (m.corr.length > 3) yaw = m.corr[3]; }
      pitch = 0; vy = 0;
      if (!snap || snap.ph === 'lobby' || snap.ph === 'idle') { setMode('lobby'); info(); return; }
      if (!PAD) lock();
      enterPlay();
    },
    async enter() {
      if (!joined) return false;
      roaming = true;
      if (audio) { audio.resume(); audio.music(true); }
      const r = await post('/ready', { ready: true }).catch(() => null);
      // An immediate tap can beat the first lobby snapshot after joining.
      if (r?.ok && mode === 'lobby' && roaming) {
        if (!PAD) lock();
        enterPlay();
      }
      return !!r?.ok;
    },
    async backToLobby() {
      roaming = false;
      input.fire = false; input.act = false; input.keys.clear(); zoom = false;
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      await post('/ready', { ready: false }).catch(() => null);
      if (snap?.ph === 'lobby') { setMode('lobby'); info(); }
    },
    async ready(onOff) {
      if (onOff) return api.enter();
      roaming = false;
      const r = await post('/ready', { ready: false }).catch(() => null);
      return r?.ok;
    },
    async setDifficulty(id) { const r = await post('/difficulty', { difficulty: id }).catch(() => null); return r?.ok; },
    // the body carries both spellings of the flag: the server reads whichever one it knows
    async setFriendlyFire(on) { const r = await post('/ff', { on: !!on, ff: !!on }).catch(() => null); return r?.ok; },
    // the host's PvP knobs: the mode, the kill limit and the clock; anyone picks a side for NORTE VS SUR
    async setMode(mode, opts = {}) { const r = await post('/mode', { mode, ...opts }).catch(() => null); return r?.ok; },
    async setTeam(team) { const r = await post('/team', { team }).catch(() => null); return r?.ok; },
    async begin() { const r = await post('/begin').catch(() => null); return r?.ok ? true : (r?.data?.error || false); },
    async leaveLobby() { if (!joined) return; await leave().catch(() => {}); joined = false; setMode('title'); },
    async again() { const r = await post('/again').catch(() => null); return r?.ok ? true : (r?.data?.error || false); },
    setLook(look, color) { setPreview(look, color ?? pvColor); },
    resume() { if (mode !== 'paused') return; setMode('playing'); if (audio) { audio.resume(); audio.music(true); } if (!PAD) lock(); },
    pause,
    get mode() { return mode; },
    justUnlocked: () => performance.now() - unlockAt < 400,
    locked: () => document.pointerLockElement === canvas,
    setMuted(m) { muted = m; if (audio) audio.setMuted(m); },
    setMusicLevel(i) { if (audio) { audio.resume(); audio.music(true); return audio.setMusicLevel(i); } return i; },
    musicPlaying: () => !!audio?.musicPlaying,
    board() {
      if (!snap) return [];
      const pvp = !!snap.md && snap.md !== 'horda';
      const rows = snap.pl.map((r) => ({ id: r[0], name: r[1], kills: r[10], pvp: r[11], deaths: r[12], score: r[13], heads: r[20] || 0, team: r[21] ?? -1, assists: r[22] || 0, frags: r[23] || 0, color: PLAYER_COLORS[r[14] % PLAYER_COLORS.length], me: r[0] === myId, away: !!(r[7] & 8), downed: !!(r[7] & 2), dead: !!(r[7] & 4) }))
        .sort(pvp ? (a, b) => (snap.md === 'teams' ? (a.team - b.team) : 0) || b.frags - a.frags || a.deaths - b.deaths : (a, b) => b.score - a.score);
      rows.meta = { md: snap.md || 'horda', ts: snap.ts || [0, 0], lk: snap.lk || 0, tl: snap.tl || 0 }; // the board's header: mode, team score, limit, clock
      return rows;
    },
    // read-outs + hooks for the browser checks
    state: () => ({ mode, joined, myId, st: me?.st, wave: snap?.wv || 0, phase: snap?.ph, left: snap?.left, pts: me?.pts, shield: Math.round(P.shield), health: Math.round(P.health),
      grenades: (P.nades.frag || 0) - spent.frag, sticky: (P.nades.sticky || 0) - spent.sticky, nadeKind,
      weapon: P.current, slots: me?.ws || [], mag: P.weapons[P.current]?.mag ?? 0, reserve: P.weapons[P.current]?.reserve ?? 0, pos: { x: +pos.x.toFixed(2), y: +pos.y.toFixed(2), z: +pos.z.toFixed(2) }, yaw: +yaw.toFixed(3), pitch: +pitch.toFixed(3), onGround,
      castReady: !!cast.luchador, detailedEnemies: [...ents.en.values()].filter(e => e.m.mesh).length,
      enemies: ents.en.size, enemyTypes: [...ents.en.values()].map((e) => e.type), others: [...ents.pl.values()].map((p) => p.name), othersAt: [...ents.pl.values()].map((p) => ({ name: p.name, ...cur(p, performance.now()), flags: p.flags, look: p.look, team: p.team, jid: p.jid, color: p.color })),
      prompt: me?.pr || null, refillWave: snap?.sc?.[5] || 0, fps: Math.round(fps), frames, status, audio: audio ? audio.ctx.state : 'none', music: !!audio?.musicPlaying,
      truck: truckObj ? (({ x, y, z, yaw }) => ({ x, y, z, yaw, weapon: WIDS[truckGunIdx], riding: onTruck }))(truckNow(performance.now()) || cur(truckObj, performance.now())) : null, jeep: jeepObj ? { ...jeepNow(performance.now()), driver: jeepObj.driver, gunner: jeepObj.gunner, passenger: jeepObj.passenger } : null, seat: me?.seat || null, equip: me?.eq || null,
      winter, night: nightK, nightOn: !!snap?.nt, ready: !!me?.ready, host: !!me?.host, look: me?.look || null, roster: roster(), zoom, headMark: headMark > 0, hitMark: hitMark > 0, lunging: !!lunge,
      pickups: [...ents.pk.values()].length, projectiles: ents.pr.size, nadesLive: ents.gr.size, salsa: me?.sl || 0, salsas: ents.sa.size, equips: ents.eq.size, barrelsReady: snap?.br?.[0] ?? 3, barrelsRolling: ents.br.size, bestWave: me?.bw || 0, streak: me?.sk || 0,
      foes: [...ents.en.values()].map((e) => { const c = cur(e, performance.now()); return { id: e.id, type: e.type, st: e.st, hp: e.hp, x: +c.x.toFixed(2), y: +c.y.toFixed(2), z: +c.z.toFixed(2) }; }), rings: rings.length,
      dogs: dogs.map((d) => ({ i: d.i, x: +d.m.root.position.x.toFixed(2), y: +d.m.root.position.y.toFixed(3), z: +d.m.root.position.z.toFixed(2), yaw: +d.m.root.rotation.y.toFixed(2), pair: d.pair || null })), dogT: +dogT.toFixed(3), shop: world.shop?.children.length || 0,
      elote: { x: ELOTE.x, z: ELOTE.z, say: eloteSay, line: eloteSay >= 0 ? ELOTE_LINES[eloteSay] : null },
      bf: snap?.bf || 0, vy: +vy.toFixed(3), bufadora: BUFADORA, crouched, adsHeld, english: englishOn, gfxTier, gfxScale: renderer.getPixelRatio(), controls: { ...controls }, chile: snap?.ch || 0, power: myPower(), powerLeft: me?.pwl || 0, camo: myPower() === 'invis' ? me.pwl : 0, camoUp: !!snap?.cm, intocableUp: !!snap?.os, overshieldUp: !!snap?.os, powers: snap?.pw || [], schnuttin: t < schnuttinUntil, horses: horses.length, river: riverT > 0,
      dmgEdges: (() => { const d = L.damageHudState(pos.x, pos.z, yaw, dmgHits); return { top: +d.top.toFixed(2), right: +d.right.toFixed(2), bottom: +d.bottom.toFixed(2), left: +d.left.toFixed(2), arcs: d.arcs.length }; })(),
      last: snap?.last || null, matchMode: snap?.md || 'horda', team: me?.team ?? -1, timeLeft: snap?.tl || 0, teamScore: snap?.ts || [0, 0], respawnIn: me?.rs || 0, killedBy: me?.kb || null,
      toros: [...toroObjs.values()].map((o) => ({ id: o.id, team: o.team, hp: o.hp, dead: o.dead, driver: o.driver })), pads: (snap?.pd || []).map(([i, secs]) => ({ id: L.PVP_PADS[i]?.id, secs })) }),
    aimAt(x, y, z) { const o = eye(); yaw = Math.atan2(-(x - o.x), -(z - o.z)); pitch = Math.atan2(y - o.y, Math.hypot(x - o.x, z - o.z)); },
    aimAtNearest(head = false) { const now = performance.now(); const e = [...ents.en.values()].sort((a, b) => Math.hypot(a.to.x - pos.x, a.to.z - pos.z) - Math.hypot(b.to.x - pos.x, b.to.z - pos.z))[0]; if (!e) return false; const c = head ? enemyHead(e, now) : enemyCenter(e, now); api.aimAt(c.x, c.y, c.z); return true; },
    aimAtPlayer(name, head = false) { const p = [...ents.pl.values()].find((q) => q.name === name); if (!p) return false; const c = cur(p, performance.now()); api.aimAt(c.x, c.y + (head ? 1.62 : 1), c.z); return true; },
    face(yw, pt = 0) { yaw = yw; pitch = pt; },
    walkTo(x, z) { autopilot = { x, z }; },
    fire(onOff) { input.fire = !!onOff; if (!onOff) input.fireHeld = false; },
    act(onOff) { input.act = !!onOff; },
    press(what) { input.edges.add(what); },
    hold(code, onOff) { if (onOff) { if (!input.keys.has(code)) input.edges.add(code); input.keys.add(code); } else input.keys.delete(code); },
    setZoom(onOff) { zoom = !!onOff && !!zoomOf(P.current); },
    overview(onOff) { overview = !!onOff; },
    // e2e / screenshot hook: force magazine state, a reload bar, a +N toast or a banner
    setAmmo({ mag, reserve, weapon, reload, toast, banner: bn, sub, subEn, small, medal: md, medalEn: mdEn } = {}) {
      if (weapon && L.WEAPONS[weapon]) {
        if (!P.weapons[weapon]) P.weapons[weapon] = L.loadout(weapon);
        P.current = weapon;
      }
      const slot = P.weapons[P.current];
      if (slot) {
        if (mag !== undefined) slot.mag = mag;
        if (reserve !== undefined) slot.reserve = reserve;
        if (reload) slot.reloadUntil = t + (L.WEAPONS[P.current].reload || 1.2);
        else if (reload === false) slot.reloadUntil = 0;
      }
      if (toast) ammoToast = { n: toast, until: t + 2.2 };
      else if (toast === 0 || toast === false) ammoToast = { n: 0, until: 0 };
      if (bn) big(bn, 2.2, undefined, sub, subEn); else if (bn === '' || bn === false) announce({ text: '' });
      if (small) say(small, t + 1.4);
      if (md) medalSay(md, 1.6, mdEn);
      hud();
    },
    setControls(partial) { controls = saveSettings({ ...controls, ...partial }); return { ...controls }; },
    getControls: () => ({ ...controls }),
    setEnglish(v) {
      englishOn = !!v;
      festival?.setEnglish(englishOn);
      syncEloteBubbles();
      if (H.feed) for (const d of H.feed.children) {
        const es = d.getAttribute('data-es'), en = d.getAttribute('data-en');
        if (englishOn && en) d.textContent = en;
        else if (es) d.textContent = es;
      }
      if (H.pickfeed) for (const d of H.pickfeed.children) {
        const es = d.getAttribute('data-es'), en = d.getAttribute('data-en');
        if (englishOn && en) d.textContent = en;
        else if (es) d.textContent = es;
      }
      hud();
      return englishOn;
    },
    setPadMode(v) { const next = !!v; if (next === PAD) { if (next) layoutPad(); return; } PAD = next; if (PAD) attachPad(); else detachPad(); },
    layoutPad,
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      if (joined) leave().catch(() => {});
      net.close();
      window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown); window.removeEventListener('mouseup', onMouseUp); canvas.removeEventListener('wheel', onWheel); canvas.removeEventListener('contextmenu', onContext);
      H.keyDrop?.removeEventListener('pointerdown',keyTap);
      H.seatSwitch?.removeEventListener('click',seatTap);
      document.removeEventListener('pointerlockchange', onLockChange);
      offs.forEach((f) => f());
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      if (audio) { try { audio.mazoStop(); } catch {} audio.close(); }
      if (truckGun) truck.show.remove(truckGun);
      for (const sc of [scene, vmScene, pvScene, ...shapes.values()]) sc.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        if (o.isSkinnedMesh) o.skeleton.dispose();
        else if (o.geometry) o.geometry.dispose();
        const m = o.material;
        if (m) (Array.isArray(m) ? m : [m]).forEach(x => { x.map?.dispose(); x.normalMap?.dispose(); x.metalnessMap?.dispose(); x.dispose(); });
      });
      flames.dispose();
      camo.dispose();
      disposeCast(cast);
      if (winterCast) disposeCast(winterCast);
      world.lighting.dispose();
      mirrors?.dispose();
      surfaces?.dispose();
      lens?.dispose();
      renderer.dispose();
    },
  };
  return api;
}
