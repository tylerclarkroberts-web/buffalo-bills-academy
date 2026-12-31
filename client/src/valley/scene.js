import { travelFraction, turnRate } from './motion.js';
import { bestGrappleTree } from '../../../server/valley/grapple.js';
import * as T from 'three';
import { height, blocked, clearLine, waterLevel, surface } from '../../../server/valley/land.js';
import { species } from '../../../server/valley/catalog.js';
import { riverLife } from './riverLife.js';
import { exhibitPositions } from './displays.js';
import { diveScene } from './dive.js';
import { sharkSchool } from './sharks.js';
import { duration as sightingDuration } from '../../../server/valley/sightings.js';
import { valleyFaun } from './faun.js';
import { wildMeals } from './wildMeals.js';
import { makeTerritories } from './territories.js';
import { makeNightField } from './nightField.js';
import { animalHide } from './animalHide.js';
import { renderBudget } from './renderBudget.js';
import { makeLandscape } from './landscape.js';
import { foliageAtlas } from './foliageAtlas.js';
import { makeDescent } from '../mines/descentScene.js';
import { cartCharge } from '../mines/earlyShift.js';
import { sentryCurl } from './inspector.js';
import { inspector, burrow } from '../../../server/valley/mystery.js';
import { makeArrival } from './arrival.js';
import { drawRescue, feedingPose } from './rescue.js';
import { hitsBody } from '../../../server/valley/dinosaurBodies.js';
import { makeVisitors } from './dinosaurs.js';
import { makeGoats } from './goats.js';
import { makeDeepTime } from './deepTime.js';
import { denBlocked, den, inDen, keepsakes } from '../../../server/valley/den.js';
import { makeVisitorDen } from './visitorDen.js';
import { makeNaturalHistory } from './naturalHistory.js';
import { makeMystery } from './mystery.js';
import { makeCamp } from './camp.js';
import { makeBug, makeMiner } from './figures.js';
import { minerPortrait } from './minerFace.js';
import { loadModels, refine } from './models.js';
import { makeEncounters } from './encounters.js';
import { disposeTree } from './facets.js';
import { makeBunkmanji } from './bunkmanjiScene.js';
import { createCampaignLayer } from './campaign/campaignScene.js';

const { abs, atan2, cos, exp, hypot, max, min, PI, sin } = Math;
const V = T.Vector3;
const angle = (a) => atan2(sin(a), cos(a));
const distance = (a, b) => hypot(a.x - b.x, a.z - b.z);
const scentColors = { pollen: 0xffeb62, sap: 0xff983d, brine: 0x87ffff };
const warnColors = {
  cloud: 0xff7419,
  flash: 0xe75dff,
  venom: 0xe341a3,
  pull: 0xe9511d,
  rush: 0xff4434,
  leap: 0xff5b15,
  drain: 0xdc2349,
  rewind: 0xac63ff,
};

// Cut away just the scenery between the camera and the miner. A whole trunk
// disappearing, or a camera snapping to the player's neck, makes dodges hard to read.
function cutaway(scene, miner) {
  const materials = new Set();
  scene.traverse(({ material }) => {
    if ((material?.isMeshLambertMaterial || material?.userData?.rock) && material.side === T.DoubleSide && !material.userData.groundCover) {
      materials.add(material);
    }
  });
  for (const mat of materials) {
    const original = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, renderer) => {
      original.call(mat, shader, renderer);
      shader.uniforms.miner = { value: miner };
      shader.fragmentShader =
        'uniform vec3 miner;\n' +
        shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          `
      #include <clipping_planes_fragment>
      vec3 hero = -(viewMatrix * vec4(miner, 1.)).xyz;
      #ifdef VALLEY_CART
        // Clear the wheels and jar too when looking straight down the rails.
        float cover = smoothstep(-.18, .31, hero.z - vViewPosition.z);
        float radius = 4.8;
      #else
        float cover = smoothstep(.16, 1.35, hero.z - vViewPosition.z)
          * smoothstep(-.56, .03, dot(hero - vViewPosition, viewMatrix[1].xyz));
        float radius = mix(5.8, 2.04, smoothstep(1.2, 5., vViewPosition.z));
      #endif
      if (cover > 0.) {
        vec2 offset = vViewPosition.xy - hero.xy * (vViewPosition.z / max(.01,hero.z));
        float fade = mix(1., smoothstep(.72, 1., length(offset) / radius), cover);
        if (fade < fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))))) discard;
      }
    `
        );
    };
  }
}

// Ground indicators follow hills and shallow water. During wind-up the outside
// edge is always the actual hit radius, the inner sweep shows time remaining.
function indicators(scene, floor) {
  const pool = [];
  let count = 0;
  function ring(x, z, radius, thickness, color, opacity = 1, bed = false) {
    let m = pool[count++];
    if (!m) {
      const geometry = new T.RingGeometry(0.5, 1, 48).rotateX(-PI / 2);
      m = new T.Mesh(
        geometry,
        new T.MeshBasicMaterial({
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
          fog: false,
          toneMapped: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        })
      );
      m.frustumCulled = false;
      m.renderOrder = 3;
      scene.add(m);
      pool.push(m);
    }
    m.visible = true;
    m.material.color.setHex(color);
    m.material.opacity = opacity;
    const pos = m.geometry.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const a = ((j % 49) * PI) / 24,
        r = j < 49 ? max(0, radius - thickness) : radius;
      const px = x + r * cos(a),
        pz = z + r * sin(a);
      pos.setXYZ(j, px, (bed ? height : floor)(px, pz) + 0.115, pz);
    }
    pos.needsUpdate = true;
  }
  return {
    ring,
    finish(hide = false) {
      for (let i = hide ? 0 : count; i < pool.length; i++) pool[i].visible = false;
      count = 0;
    },
  };
}

// Only fly a jar into the pack once the server has awarded a new catch.
// A rival claiming it, a failed seal, or a lost connection cannot trigger it.
function fieldJar(scene) {
  const jar = new T.Group();
  const brass = new T.MeshPhongMaterial({ color: 0xffb526, shininess: 38 });
  const glass = new T.MeshPhongMaterial({ color: 0x88ffe3, transparent: true, opacity: 0.53, depthWrite: false });
  const core = new T.Mesh(new T.OctahedronGeometry(0.24), new T.MeshBasicMaterial({ color: 0x6cf8df }));
  jar.add(new T.Mesh(new T.CylinderGeometry(0.39, 0.39, 0.82, 12), glass), core);
  for (const side of [-1, 1]) {
    const lid = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, side === 1 ? 0.16 : 0.081, 12), brass);
    lid.position.y = side * 0.43;
    jar.add(lid);
  }
  scene.add(jar);
  const start = new V(),
    end = new V();
  let previous = 0,
    hunt = null,
    caught = -10;
  return (s, actors, time, reduced) => {
    const source = actors.get(hunt),
      n = s.haul?.length || 0;
    if (source && n > previous && !reduced) {
      caught = time;
      start.copy(source.mesh.position);
      start.y += 0.85;
    }
    previous = n;
    hunt = s.hunt;
    const progress = (time - caught) / 0.89;
    jar.visible = progress < 1 && !reduced;
    if (!jar.visible) return;
    end.copy(actors.get(s.me).mesh.position);
    end.y += 1.25;
    jar.position.lerpVectors(start, end, progress);
    jar.position.y += 1.9 * sin(progress * PI);
    jar.scale.setScalar(1 - progress ** 3);
    jar.rotation.z = 0.52 * sin(progress * PI * 2);
    core.rotation.y = progress * 7;
  };
}

function effects(scene, floor) {
  const total = 192,
    dot = new T.Object3D(),
    color = new T.Color();
  const pieces = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial(), total);
  pieces.frustumCulled = false;
  pieces.count = 0;
  scene.add(pieces);
  const live = Array.from({ length: total }, () => ({ pos: new V(), vel: new V(), left: 0 }));
  let cursor = 0,
    n = 0;
  return {
    burst(p, count, tint, rise = 3.5, splash = false, lift = 0.61) {
      for (let i = 0; i < count; i++) {
        const part = live[cursor++ % total],
          a = i * 2.4;
        part.pos.copy(p);
        part.pos.y = splash ? floor(p.x, p.z) + 0.045 : part.pos.y + lift;
        part.vel.set(sin(a) * (1 + (i % 3)), rise + cos(i * 3), cos(a) * (1 + (i % 3)));
        part.splash = splash;
        part.left = splash ? 0.29 : 0.54;
        part.tint = i % 4 ? tint : 0xffffd8;
      }
    },
    // A few drifting grains over the dish, sharing the existing particle draw.
    scent(node, time) {
      const y = floor(node.x, node.z);
      for (let j = 0; j < 5 && n < total; j++) {
        const age = (time * 0.49 + j / 5) % 1;
        const a = j * 2.4 + node.x + age * 1.3;
        dot.position.set(node.x + 0.39 * sin(a), y + 0.73 + age * 1.19, node.z + 0.39 * cos(a));
        dot.rotation.set(0, a, 0.2 * sin(a));
        dot.scale.set(0.063, 0.102, 0.063).multiplyScalar(sin(age * PI));
        dot.updateMatrix();
        pieces.setMatrixAt(n, dot.matrix);
        pieces.setColorAt(n++, color.setHex(scentColors[node.bait] || 0xffeb62));
      }
    },
    tick(dt, reduced) {
      for (const p of live) {
        if ((p.left -= dt) <= 0 || reduced) continue;
        if (n >= total) continue;
        p.vel.y -= 13 * dt;
        p.pos.addScaledVector(p.vel, dt);
        dot.position.copy(p.pos);
        dot.rotation.set(p.left * 7, n * 5, p.left * 11);
        dot.scale.set(0.083, 0.23, 0.091).multiplyScalar((p.splash ? 0.43 : 1) * min(1, p.left * 6));
        dot.updateMatrix();
        pieces.setMatrixAt(n, dot.matrix);
        pieces.setColorAt(n++, color.setHex(p.tint));
      }
      pieces.count = n;
      if (n) {
        pieces.instanceMatrix.needsUpdate = true;
        pieces.instanceColor.needsUpdate = true;
      }
      n = 0;
    },
  };
}

export function createScene(canvas, { onPickStrike, onRockLand, onGoatBleat } = {}) {
  const small = matchMedia('(pointer:coarse)').matches || canvas.clientWidth < 820;
  const renderer = new T.WebGLRenderer({ canvas, antialias: !small, powerPreference: 'high-performance' });
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.AgXToneMapping;
  renderer.toneMappingExposure = 1.28;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(54, 1, 0.08, 760);
  let sea = 0, bodies;
  const floor = (x, z) => surface(x, z, sea);
  const atlas = foliageAtlas();
  const land = makeLandscape(scene, atlas),
    fish = riverLife(scene),
    sharks = sharkSchool(scene),
    underwater = diveScene(scene),
    visitor = valleyFaun(scene),
    meals = wildMeals(scene),
    territories = makeTerritories(scene),
    camp = makeCamp(scene, atlas),
    mystery = makeMystery(scene),
    history = makeNaturalHistory(scene),
    deepTime = makeDeepTime(scene),
    marks = indicators(scene, floor),
    fx = effects(scene, floor),
    encounters = makeEncounters(scene, floor, marks, fx);
  const nightField = makeNightField(scene, camera, atlas);
  const bunkmanji = makeBunkmanji(scene);
  const campaignLayer = createCampaignLayer(scene, floor);
  const actors = new Map(),
    targets = new Map(),
    carryCatch = fieldJar(scene);
  // Keep light count fixed. Turning off an idle light must not recompile every material.
  const glow = new T.PointLight(0x76ffdf, 0, 18);
  const beacon = new T.PointLight(0x4deee8, 12, 10);
  beacon.position.set(0, 4, 15.36);
  scene.add(glow, beacon);
  const visitDen = makeVisitorDen(scene, beacon, glow);
  // Reusable thrown-rock pebbles for distraction arcs
  const rockGeo = new T.DodecahedronGeometry(0.18, 0);
  const rockMat = new T.MeshStandardMaterial({ color: 0x8e877b, roughness: 0.92, metalness: 0.05 });
  const rockMeshes = new Map();
  const landedRocks = new Set();
  // Grapple Gun rope and hook (hidden unless a zip is in flight)
  // A narrow reusable tube stays readable as a rope at a distance (WebGL lines are only one pixel wide).
  const ropeSegments = 16, ropeSides = 5;
  const ropeGeometry = new T.BufferGeometry();
  const ropePositions = new T.BufferAttribute(new Float32Array((ropeSegments + 1) * ropeSides * 3), 3);
  ropeGeometry.setAttribute('position', ropePositions);
  const ropeIndices = [];
  for (let i = 0; i < ropeSegments; i++) for (let j = 0; j < ropeSides; j++) {
    const a = i * ropeSides + j, b = i * ropeSides + (j + 1) % ropeSides;
    ropeIndices.push(a, a + ropeSides, b, b, a + ropeSides, b + ropeSides);
  }
  ropeGeometry.setIndex(ropeIndices);
  const grappleRope = new T.Mesh(
    ropeGeometry,
    new T.MeshBasicMaterial({ color: 0xf1dfb8, transparent: true, opacity: 0.95, fog: false, toneMapped: false, side: T.DoubleSide })
  );
  grappleRope.frustumCulled = false;
  grappleRope.visible = false;
  scene.add(grappleRope);
  const grappleHook = new T.Mesh(
    new T.OctahedronGeometry(0.16),
    new T.MeshStandardMaterial({ color: 0xb9b1a2, roughness: 0.45, metalness: 0.6 })
  );
  grappleHook.visible = false;
  scene.add(grappleHook);
  const grappleSight = new T.Mesh(
    new T.TorusGeometry(0.42, 0.055, 8, 28),
    new T.MeshBasicMaterial({ color: 0xffd68c, transparent: true, opacity: 0.85, fog: false, toneMapped: false, depthWrite: false })
  );
  grappleSight.visible = false;
  grappleSight.renderOrder = 4;
  scene.add(grappleSight);
  const guidePin = new T.Mesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial({ color: 0xffd137, fog: false }));
  const beam = new T.Mesh(
    new T.CylinderGeometry(0.39, 0.08, 1, 7),
    new T.MeshBasicMaterial({
      color: 0xffcf3e,
      fog: false,
      transparent: true,
      opacity: 0.41,
      depthWrite: false,
    })
  );
  scene.add(guidePin, beam);
  // Reusable acid geyser eruption plumes (server-triggered on 20% seep burst).
  const geyserPool = Array.from({ length: 4 }, () => {
    const g = new T.Group();
    const outer = new T.Mesh(
      new T.CylinderGeometry(1.45, 0.38, 1, 9, 1, true),
      new T.MeshBasicMaterial({ color: 0xc5ff21, transparent: true, opacity: 0.72, side: T.DoubleSide, depthWrite: false, fog: false })
    );
    outer.position.y = 0.5;
    const core = new T.Mesh(
      new T.CylinderGeometry(0.62, 0.22, 1, 7),
      new T.MeshBasicMaterial({ color: 0xfff57a, transparent: true, opacity: 0.88, depthWrite: false, fog: false })
    );
    core.position.y = 0.5;
    const drops = Array.from({ length: 8 }, (_, idx) => {
      const m = new T.Mesh(
        new T.OctahedronGeometry(0.24, 0),
        new T.MeshBasicMaterial({ color: idx % 2 ? 0xc5ff21 : 0xffbb2e, transparent: true, opacity: 0.9, fog: false })
      );
      g.add(m);
      return m;
    });
    g.add(outer, core);
    g.visible = false;
    g.userData = { outer, core, drops };
    scene.add(g);
    return g;
  });
  const trainerAlert = new T.Group();
  const alertBar = new T.Mesh(
    new T.BoxGeometry(0.18, 0.72, 0.18),
    new T.MeshBasicMaterial({ color: 0xff3b30, fog: false })
  );
  alertBar.position.y = 0.56;
  const alertDot = new T.Mesh(
    new T.BoxGeometry(0.18, 0.18, 0.18),
    new T.MeshBasicMaterial({ color: 0xff3b30, fog: false })
  );
  alertDot.position.y = 0.06;
  trainerAlert.add(alertBar, alertDot);
  trainerAlert.visible = false;
  scene.add(trainerAlert);
  const shadow = new T.InstancedMesh(
    new T.CircleGeometry(1, 16).rotateX(-PI / 2),
    new T.MeshBasicMaterial({
      color: 0x122427,
      depthWrite: false,
      transparent: true,
      opacity: 0.32,
    }),
    128
  );
  // Feather the contact shadow under the feet, including without a sun map.
  shadow.material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec2 footUV;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n footUV = uv * 2. - 1.;'
    );
    shader.fragmentShader = 'varying vec2 footUV;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.a *= 1. - smoothstep(.15, 1., dot(footUV, footUV));'
    );
  };
  shadow.frustumCulled = false;
  shadow.renderOrder = 2;
  scene.add(shadow);
  const transform = new T.Object3D(),
    minerPoint = new V();
  const drawDinosaurs = makeVisitors(scene, shadow, minerPoint);
  const drawGoats = makeGoats(scene);
  let arrival, descent;
  let inspection = 0,
    miningView = 0,
    cutYaw = 0,
    combatView = 0,
    flightView = 0,
    eyeLevel = null,
    sprintView = 0;
  const wakes = [];
  function ripple(point) {
    if (wakes.length >= 14) wakes.shift();
    wakes.push({ x: point.x, z: point.z, start: time });
    fx.burst(point, 7, 0x9ee7ff, 1.95, true);
  }
  const ray = new T.Raycaster(),
    center = new V(),
    axis = new V(),
    projected = new V();
  let frame = 0,
    time = 0,
    budget,
    dpr,
    low = small,
    quality,
    boomLength;
  let width = 0,
    tall = 0;
  function fit(setting, dt) {
    const w = max(1, canvas.clientWidth), h = max(1, canvas.clientHeight);
    if (quality !== setting || width !== w || tall !== h || dpr !== devicePixelRatio) {
      width = w;
      tall = h;
      dpr = devicePixelRatio;
      quality = setting;
      budget = renderBudget(width, tall, dpr, quality, small);
      camera.aspect = width / tall;
      camera.fov = camera.aspect < 1 ? 68 : 54;
      camera.updateProjectionMatrix();
    } else {
      const previous = budget.scale;
      const fps = budget.sample(dt);
      if (!fps) return;
      canvas.dataset.fps = String(Math.round(fps));
      canvas.dataset.draws = String(renderer.info.render.calls);
      if (previous === budget.scale) return;
    }
    low = budget.low;
    renderer.shadowMap.enabled = budget.shadows;
    shadow.material.opacity = budget.shadows ? 0.32 : 0.47;
    // One backing-store resize, even if both viewport and scale changed.
    renderer.setDrawingBufferSize(width, tall, budget.scale);
  }

  // Assemble nearby models over several frames, then retain each one until
  // the actor leaves view. Crossing the detail radius can't flicker the rig.
  const models = {};
  loadModels().then((loaded) => Object.assign(models, loaded));
  let observer, upgrades, curl;

  function actor(p, kind, dt, reduced, self, carrier = null) {
    const key = [
      p.chimera?.fusedAt,
      p.chimera?.tint?.vein,
      p.colors?.skin,
      p.colors?.jacket,
      p.face && JSON.stringify(p.face),
      p.outfit && JSON.stringify(p.outfit),
      p.species,
      p.evo,
      p.shiny,
      p.county,
      p.style?.botched,
      p.style?.variety?.seed,
      p.style?.bugskin?.id,
      p.style?.bughat?.shape,
      p.style?.bugacc?.shape,
      p.style?.gear?.shape,
      p.style?.defense?.shape,
      p.specimen?.scale,
      p.specimen?.mark,
      !p.county && p.specimen?.code,
      !p.county && p.specimen?.tint,
    ].join('/');
    let a = actors.get(p.id);
    const miner = kind === 'miner';
    const fresh = !a || a.key !== key;
    const nearby = self || distance(observer, p) < (low ? 19 : 35);
    const upgrade = (fresh || !a.detailed) && upgrades > 0 && nearby;
    const detail = upgrade ? (miner ? models.miner : models.bugs) : null;
    if (detail) upgrades--;
    if (fresh || detail) {
      const figure = miner
        ? makeMiner(p.id, detail, p.colors, fresh ? minerPortrait(p) : a.portrait, p)
        : makeBug(p, kind === 'wild', detail);
      if (!fresh) {
        refine(a, figure);
        a.detailed = true;
      } else {
        if (a) disposeTree(a.mesh);
        a = {
          ...figure,
          key,
          detailed: !!detail,
          size: figure.mesh.scale.x,
          hurt: 0,
          attack: 0,
          ready: 0,
          step: 0,
          velocity: 0,
          wet: false,
          nextSplash: 0,
        };
        if (!miner) animalHide(a.mesh, kind);
        a.mesh.castShadow = a.mesh.receiveShadow = true;
        a.mesh.position.set(p.x, floor(p.x, p.z), p.z);
        a.mesh.rotation.y = PI - (p.yaw || 0);
        actors.set(p.id, a);
        scene.add(a.mesh);
      }
    }
    const point = a.mesh.position;
    // Interpolate at render frequency instead of restarting a gait on every
    // 10 Hz packet. The local miner gets at most one tick of visual lead.
    const cut = miner && p.mining && !p.mining.paused && !p.mining.bug ? p.mining : null;
    const gap = cut && distance(p, cut);
    const heading = gap > 0.08 ? atan2(cut.x - p.x, p.z - cut.z) : miner ? (p.heading ?? p.yaw) : p.yaw;
    if (p !== a.sample) {
      a.sample = p;
      // Interpolate the actual world elevation with X/Z at packet cadence.
      // New arrivals and teleports appear at their correct height immediately.
      a.left = !a.frame || distance(point, p) > 6 ? 0 : 0.105;
      const aloft = a.airborne || p.aim?.move === 'leap' || (Number.isFinite(p.altitude) && p.altitude > 0.05);
      a.y = aloft && !carrier && Number.isFinite(p.altitude) ? floor(p.x, p.z) + p.altitude : null;
      a.x = p.x;
      a.z = p.z;
      if (cut) {
        // The seep is walkable. Plant the boots at its lip for the swing,
        // without changing the player's server position or stepping off a bank.
        const stride = gap - max(1.93, min(2.42, gap));
        const stance = { x: p.x + sin(heading) * stride, z: p.z - cos(heading) * stride };
        if (stride && !blocked(stance.x, stance.z, false, sea) && clearLine(p, stance, sea)) {
          a.x = stance.x;
          a.z = stance.z;
        }
      } else if (self && p.speed > 0 && !p.dodge) {
        const lead = Math.min(0.52, p.speed * 0.05);
        const x = p.x + sin(heading) * lead,
          z = p.z - cos(heading) * lead;
        if (!blocked(x, z, true, sea) && !hitsBody(bodies,x,z)) {
          a.x = x;
          a.z = z;
        }
      }
    }
    const amount = miner || kind === 'display'
      ? a.left > dt ? dt / a.left : 1
      : travelFraction(a, sampled, dt, distance(point, p) > 6);
    a.left -= dt;
    const move = cut && !reduced ? min(amount, 1 - exp(-dt * 10)) : amount;
    const dx = (a.x - point.x) * move,
      dz = (a.z - point.z) * move;
    point.x += dx;
    point.z += dz;
    const bed = height(point.x, point.z),
      level = waterLevel(point.x, point.z, sea),
      depth = max(0, level - bed);
    const surface = max(level, bed);
    if (a.y != null) point.y = max(surface, point.y + (a.y - point.y) * amount);
    else if (miner) {
      a.sub = (a.sub || 0) + ((p.dive || 0) - (a.sub || 0)) * amount;
      point.y = max(bed, level - 1.04 - a.sub);
    }
    else if (kind === 'display') point.y = surface + 0.17;
    else point.y = a.airborne ? surface : max(level - (a.swimmer ? 0.35 : 0.23), bed);
    const altitude = a.y != null ? point.y - surface : 0;
    const rotation = angle(PI - (heading || 0) - a.mesh.rotation.y) * (1 - exp(-dt * (miner ? 14 : 9)));
    a.mesh.rotation.y += rotation;
    const direction = a.mesh.rotation.y;
    const rise =
      height(point.x + 0.33 * sin(direction), point.z + 0.33 * cos(direction)) -
      height(point.x - 0.33 * sin(direction), point.z - 0.33 * cos(direction));
    const slope = min(0.54, max(-0.54, rise / 0.66));
    if (!miner && !carrier) {
      const grounded = a.airborne ? (a.y == null ? 0 : max(0, 1 - altitude * 2)) : 1;
      const pitch = p.swimming && !reduced ? 0.08 * sin(time * 4.8) : 0;
      const tilt = (pitch - Math.atan(slope) * (depth > 0.2 ? 0.15 : 1)) * grounded;
      a.mesh.rotation.x += (tilt - a.mesh.rotation.x) * (1 - exp(-10 * dt));
    }
    const rate = min(18, hypot(dx, dz) / dt);
    a.velocity += (rate - a.velocity) * (1 - exp(-dt * 16));
    a.frame = frame;
    if (!miner) a.mesh.scale.setScalar(a.size);
    if (miner) {
      const grade = cut ? max(-0.53, min(0.43, floor(cut.x, cut.z) - point.y - cut.progress * 0.14)) : 0;
      const impact = a.pose(time, dt, a.velocity, p, reduced, slope, depth, sinceSample, grade);
      if (impact) {
        if (self) onPickStrike?.(p.chimera);
        if (!reduced) {
          camp.strike(cut.id, time);
          fx.burst(impact, 7, 0xffb43e, 3.2, false, 0);
          fx.burst(impact, 5, 0xc7ff36, 4.6, false, 0);
        }
      }
    } else a.pose(time, dt, carrier ? 0 : a.velocity, p, reduced, a.y != null ? altitude : undefined,
      turnRate(a, rotation, dt), p.county && !p.owner ? curl : 0);
    const wet = !carrier && !a.airborne && !p.dive && depth > 0.045;
    if (wet && !reduced && (!a.wet || (a.velocity > 1 && a.nextSplash < time))) {
      ripple(point);
      a.nextSplash = time + (miner ? p.running ? 0.18 : 0.32 : 0.57);
    }
    a.wet = wet;
    if (carrier) {
      // A knocked-out partner rides across the pack, never under the miner's boots.
      a.mesh.scale.setScalar(0.39);
      a.mesh.rotation.y = carrier.mesh.rotation.y + PI * 0.48;
      carrier.pack.localToWorld(point.set(0, -0.05, -0.27));
      return a;
    }
    if (shadow.count < shadow.instanceMatrix.count) {
      transform.position.copy(point);
      transform.position.y = (altitude > 0 ? surface : bed) + 0.052;
      // Project the shadow onto both hillside axes, including underfoot in the shallows.
      const ground = altitude > 0 ? floor : height;
      const cross = ground(point.x + 0.5, point.z) - ground(point.x - 0.5, point.z);
      const forward = ground(point.x, point.z + 0.5) - ground(point.x, point.z - 0.5);
      transform.rotation.set(Math.atan(forward) * -1, 0, Math.atan(cross));
      const size = a.radius / (1 + altitude * 0.1);
      transform.scale.set(size * 0.89, 1, size * (kind === 'miner' ? 0.81 : 1.17));
      transform.updateMatrix();
      shadow.setMatrixAt(shadow.count++, transform.matrix);
    }
    if (p.hurt > a.hurt) fx.burst(point, 12, 0xff9047);
    if (p.attack > a.attack)
      fx.burst(point, 9, kind === 'wild' ? warnColors[species[p.species]?.pattern] || 0xff6233 : 0x5de8ff);
    if (p.ready > a.ready) fx.burst(point, 21, 0x76ffa1);
    if (a.shiny && !reduced && time >= a.step) {
      fx.burst(point, 4, 0xffea71, 2.66);
      a.step = time + 0.82;
    }
    a.hurt = p.hurt || 0;
    a.attack = p.attack || 0;
    a.ready = p.ready || 0;
    if (p.skill > 0) marks.ring(point.x, point.z, a.radius * 1.42, 0.13, 0xffa928);
    if (p.guard > 0 || p.dodge > 0) marks.ring(point.x, point.z, a.radius * 1.35, 0.15, 0x86ecff);
    // The hunter hangs by its dragline. Follow the animated thorax so
    // tapping its body works at the top, middle and bottom of the descent.
    const hanging = kind === 'wild' && p.species === 'archaea' && a.mesh.skeleton.bones[0];
    if (!self && (kind !== 'display' || distance(observer, p) <= 13))
      targets.set(p.id, {
        point: hanging
          ? point.clone().setY(point.y + (hanging.position.y - hanging.userData.pivot.y) * a.size)
          : point,
        radius: a.radius,
        height: a.height,
        kind,
        altitude,
        wingReach: altitude > 0.4 ? a.span * 0.86 : 0,
      });
    return a;
  }

  // Advance the shared 10 Hz cue between snapshots without mutating the
  // snapshot, so a jaw and its catch always arrive on the same frame.
  let sampled,
    sinceSample = 0;
  function moment(event) {
    return { ...event, progress: min(1, event.progress + sinceSample / sightingDuration[event.kind]) };
  }

  function draw(s, view, dt) {
    bodies = s.dinosaurs;
    const me = s?.players?.find((p) => p.id === s.me);
    if (!me) return;
    observer = me;
    upgrades = 2;
    sea = s.sea || 0;
    dt = min(0.12, max(0.001, dt || 0.016));
    fit(view.quality || 'auto', dt);
    const { yaw = 0, pitch = 0.35, distance: radius = 9, reduced, preview } = view;
    const film = view.film;
    if (film?.shot === 'tunnel') {
      descent ??= makeDescent(canvas, reduced, renderer);
      descent.draw(film.distance, 0, 0, film.t, cartCharge(film.distance), 0, film);
      return;
    }
    if (descent) {
      descent.dispose();
      descent = null;
    }
    const death = view.death;
    const meal = death && ['rex', 'spino', 'raptor', 'allosaurus'].includes(death.cause) ? feedingPose(death) : null;
    const target = !film && (view.target || s.target || s.hunt);
    frame++;
    time += dt;
    targets.clear();
    shadow.count = 0;
    sinceSample = sampled === s.time ? min(0.1, sinceSample + dt) : 0;
    sampled = s.time;
    curl = sentryCurl(view.inspectorVisit, s.time + sinceSample, reduced);
    if (s.den) {
      for (const k of keepsakes) {
        transform.position.set(den.x + k.x, den.y + 0.024, den.z + k.z);
        transform.rotation.set(0, k.yaw, 0);
        transform.scale.set(k.w * 0.76, 1, k.d * 0.89);
        transform.updateMatrix();
        shadow.setMatrixAt(shadow.count++, transform.matrix);
      }
    }
    const hideVisitors = view.discovery || film?.shot === 'lift';
    const faun = hideVisitors ? null : s.faun;
    const visitorPoint = visitor.update(faun, time, reduced, sinceSample);
    if (visitorPoint) {
      transform.position.copy(visitorPoint);
      transform.position.y += 0.045;
      transform.rotation.set(0, 0, 0);
      transform.scale.set(0.71 * faun.fade, 1, 0.57 * faun.fade);
      transform.updateMatrix();
      shadow.setMatrixAt(shadow.count++, transform.matrix);
    }
    territories.begin(s, me, hideVisitors);
    meals.begin();
    if (!hideVisitors)
      for (const e of s.broods || []) {
        if (distance(me, e) < 43) meals.draw({ interaction: moment(e) }, null, sea, reduced);
      }
    camp.update(s, me, preview, reduced ? 0 : time, film?.shot === 'lift');
    for (const p of s.players) {
      const miner = actor(p, 'miner', dt, reduced, p.id === me.id);
      const pet = actor(p.partner, 'pet', dt, reduced, false, p.partner.hp === 0 ? miner : null);
      if (p === me) {
        targets.delete(p.partner.id);
        if (meal) pet.mesh.visible = false;
        glow.position.copy(pet.mesh.position);
        glow.position.y += 1.55;
        glow.intensity = s.scan > s.time && p.partner.ability === 'Glow' ? 58 : 0;
        if (glow.intensity) marks.ring(glow.position.x, glow.position.z, 1.42, 0.072, 0x72fff3);
      } else if (p.partner.hp > 0) targets.get(p.partner.id).owner = p.id;
    }
    trainerAlert.visible = false;
    for (const tr of s.trainers || []) {
      const npc = actor(tr, 'miner', dt, reduced, false);
      targets.delete(tr.id);
      if (tr.bug && tr.bug.hp > 0) {
        actor(tr.bug, 'pet', dt, reduced, false);
        targets.delete(tr.bug.id);
      }
      if (!tr.defeated) {
        marks.ring(tr.x, tr.z, 1.35, 0.065, tr.alert ? 0xff3b30 : 0xffb703);
        const lookX = tr.x + sin(tr.yaw) * 4.2;
        const lookZ = tr.z - cos(tr.yaw) * 4.2;
        marks.ring(lookX, lookZ, 0.42, 0.045, tr.alert ? 0xff3b30 : 0xffd166);
      }
      if (tr.alert) {
        trainerAlert.visible = true;
        trainerAlert.position.set(
          npc.mesh.position.x,
          npc.mesh.position.y + 2.35 + (reduced ? 0 : 0.12 * sin(time * 9)),
          npc.mesh.position.z
        );
        trainerAlert.rotation.y = reduced ? 0 : time * 2.4;
      }
    }
    campaignLayer.update(s.campaign, time);
    // Highlight climbable tree trunk when within reach & rock pickup pile when nearby
    if (s.tree?.nearby && !s.tree?.state) {
      const tr = s.tree.nearby;
      marks.ring(tr.x, tr.z, (tr.r || 1.1) + 0.52, 0.11, 0x8ef5a2, 0.85);
    }
    // Grapple Gun: subtle warm reticle around the tree the hook would catch.
    const grappleTarget =
      s.grapple?.owned && !s.tree?.state && !s.safe && !me.swimming && !me.diving &&
      (!s.grapple.blocked || s.grapple.blocked === 'cooldown')
        ? bestGrappleTree(me, yaw, sea)
        : null;
    if (grappleTarget && s.grapple?.owned && !s.tree?.state) {
      const tr = grappleTarget;
      const pulse = reduced ? 0 : 0.08 * sin(time * 3.2);
      marks.ring(tr.x, tr.z, (tr.r || 1.1) + 0.95 + pulse, 0.07, 0xffd68c, s.grapple.blocked ? 0.35 : 0.8);
      marks.ring(tr.x, tr.z, (tr.r || 1.1) + 0.5, 0.045, 0xfff1cf, s.grapple.blocked ? 0.2 : 0.45);
      // Small warm hook-sight on the trunk at branch height, so the target reads even through undergrowth.
      grappleSight.visible = true;
      // Place the sight on the side of the trunk facing the miner so the trunk doesn't hide it.
      const toward = Math.atan2(me.x - tr.x, me.z - tr.z);
      const front = (tr.r || 1.1) + 0.15;
      grappleSight.position.set(
        tr.x + Math.sin(toward) * front,
        floor(tr.x, tr.z) + (tr.perchY || 3.6) + 0.15 + pulse * 1.5,
        tr.z + Math.cos(toward) * front
      );
      grappleSight.rotation.set(0, toward, 0);
      grappleSight.material.opacity = s.grapple.blocked ? 0.35 : 0.85;
    } else {
      grappleSight.visible = false;
    }
    // Grapple rope: a gently curved line from the miner up to the branches while zipping.
    if (s.tree?.grapple && s.tree.state === 'climbing' && me) {
      const prog = Math.max(0, Math.min(1, s.tree.progress || 0));
      const a = new V(me.x, floor(me.x, me.z) + (me.altitude || 0) + 1.25, me.z);
      const toward = Math.atan2(s.tree.fromX - s.tree.x, s.tree.fromZ - s.tree.z);
      const end = new V(
        s.tree.x + Math.sin(toward) * 0.65,
        floor(s.tree.x, s.tree.z) + (s.tree.perchY || 3.6) + 0.6,
        s.tree.z + Math.cos(toward) * 0.65
      );
      const b = a.clone().lerp(end, Math.min(1, 0.35 + prog * 4));
      const control = a.clone().lerp(b, 0.5);
      control.y += Math.min(1.1, a.distanceTo(b) * 0.06);
      const curve = new T.QuadraticBezierCurve3(a, control, b);
      const side = new V(b.z - a.z, 0, a.x - b.x);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      side.normalize();
      const tangent = new V(), normal = new V();
      for (let i = 0; i <= ropeSegments; i++) {
        const u = i / ropeSegments;
        const c = curve.getPoint(u);
        curve.getTangent(u, tangent);
        normal.crossVectors(tangent, side).normalize();
        for (let j = 0; j < ropeSides; j++) {
          const angle = (j / ropeSides) * Math.PI * 2;
          const x = Math.cos(angle) * 0.035, y = Math.sin(angle) * 0.035;
          ropePositions.setXYZ(i * ropeSides + j, c.x + side.x * x + normal.x * y, c.y + side.y * x + normal.y * y, c.z + side.z * x + normal.z * y);
        }
      }
      ropePositions.needsUpdate = true;
      grappleRope.visible = true;
      grappleHook.visible = true;
      grappleHook.position.copy(b);
    } else {
      grappleRope.visible = false;
      grappleHook.visible = false;
    }
    if (s.rocks?.pile && !s.tree?.state) {
      const pile = s.rocks.pile;
      marks.ring(pile.x, pile.z, 0.92, 0.08, 0xe8d5a8, 0.8);
    }
    // Render thrown rocks (parabolic flight arc + landing dust puff + expanding acoustic ripple)
    const activeRockIds = new Set();
    for (const r of s.thrownRocks || []) {
      activeRockIds.add(r.id);
      let mesh = rockMeshes.get(r.id);
      if (!mesh) {
        mesh = new T.Mesh(rockGeo, rockMat);
        mesh.castShadow = true;
        scene.add(mesh);
        rockMeshes.set(r.id, mesh);
      }
      const u = r.landed ? 1 : r.flight;
      const rx = r.fromX + (r.toX - r.fromX) * u;
      const rz = r.fromZ + (r.toZ - r.fromZ) * u;
      const startY = floor(r.fromX, r.fromZ) + (r.fromY || 0) + 1.25;
      const endY = floor(r.toX, r.toZ) + 0.16;
      const span = hypot(r.toX - r.fromX, r.toZ - r.fromZ);
      const peak = min(4.8, 1.35 + span * 0.13);
      const ry = startY + (endY - startY) * u + 4 * peak * u * (1 - u);
      mesh.position.set(rx, ry, rz);
      if (!r.landed && !reduced) {
        mesh.rotation.x += dt * 11;
        mesh.rotation.z += dt * 8;
      }
      if (r.landed) {
        if (!landedRocks.has(r.id)) {
          landedRocks.add(r.id);
          if (!reduced) fx.burst(new V(r.toX, endY, r.toZ), 9, 0xd8cdb8, 2.4);
          onRockLand?.(r);
        }
        if (r.sinceLand < 1.8) {
          const alpha = max(0, 0.72 - r.sinceLand * 0.39);
          marks.ring(r.toX, r.toZ, 0.65 + r.sinceLand * 5.2, 0.065, 0xffe49c, alpha);
        }
      }
    }
    for (const [rid, mesh] of rockMeshes) {
      if (!activeRockIds.has(rid)) {
        scene.remove(mesh);
        rockMeshes.delete(rid);
        landedRocks.delete(rid);
      }
    }
    // Campaign NPCs, runes and objectives can be tapped to target them.
    if (s.campaign) {
      for (const n of [...(s.campaign.npcs || []), ...(s.campaign.worldRunes || []), ...(s.campaign.objectives || [])]) {
        if (distance(me, n) > 40) continue;
        targets.set(n.id, { point: new V(n.x, floor(n.x, n.z), n.z), radius: 1.1, height: 2.2, kind: 'campaign' });
      }
    }
    guidePin.visible = beam.visible = false;
    if (!s.home.notebook && distance(me, burrow) < 74) {
      // The sentry is scenery until the miner searches the body.
      const id = 'county-' + me.id;
      actor({
        ...burrow, id, species: 'arthropleura', county: true, shiny: false, behavior: 'alert',
        yaw: atan2(me.x - burrow.x, burrow.z - me.z), specimen: { scale: 140, mark: 'Ember rings' },
      }, 'wild', dt, reduced, false);
      targets.delete(id);
    }
    const lead = s.guide;
    if (((s.findingAcid && lead?.kind === 'acid') || (s.findingGoats && lead?.kind === 'goat')) && me.partner.hp && !me.mining) {
      // Follow the partner's actual route around water and cliffs. Keep the
      // floating marker on the scout until they deliver us to the vein.
      const scout = actors.get(me.partner.id), at = scout.mesh.position;
      const near = distance(me, lead) < 8;
      const x = near ? lead.x : at.x, z = near ? lead.z : at.z;
      const y = near ? floor(x, z) + 2.36 : at.y + scout.height + 0.59;
      guidePin.visible = true;
      guidePin.material.color.setHex(0xcaff32);
      guidePin.position.set(x, y + (reduced ? 0 : 0.105 * sin(4 * time)), z);
      guidePin.rotation.y = reduced ? 0 : time * 1.5;
      guidePin.scale.set(0.17, 0.32, 0.17);
      marks.ring(x, z, near ? 1.54 : scout.radius * 1.36, 0.073, 0xcaff32);
      if (!near && !reduced && scout.velocity > 0.8 && time >= (scout.trail ?? 0)) {
        fx.burst(at, 2, 0xcaff32, 1.32);
        scout.trail = time + 0.12;
      }
    } else if (lead?.kind === 'medic') {
      const dMedic = distance(me, lead);
      guidePin.material.color.setHex(0x38f29c);
      beam.material.color.setHex(0x38f29c);
      const r = max(0.34, dMedic * 0.012), top = 2.2 + r * 7.2;
      guidePin.visible = beam.visible = true;
      guidePin.position.set(lead.x, floor(lead.x, lead.z) + top + (reduced ? 0 : 0.16 * sin(time * 3)), lead.z);
      guidePin.rotation.y = reduced ? 0 : time * 1.6;
      guidePin.scale.set(r, r * 1.55, r);
      beam.position.set(lead.x, floor(lead.x, lead.z) + top / 2, lead.z);
      beam.scale.y = top;
      if (dMedic < 50) marks.ring(lead.x, lead.z, 2.4 + (reduced ? 0 : 0.35 * sin(time * 4)), 0.14, 0x38f29c, 0.85);
    } else if ((lead?.id === inspector.id || lead?.kind === 'cart' || lead?.label === 'Arthropleura' ||
      (lead?.firstHunt && !s.hunt)) && distance(me, lead) > 10) {
      guidePin.material.color.setHex(0xffd137);
      beam.material.color.setHex(0xffcf3e);
      const r = max(0.32, distance(lead, me) * 0.011), top = 1.4 + r * 6.9;
      guidePin.visible = beam.visible = true;
      guidePin.position.set(lead.x, floor(lead.x, lead.z) + top + (reduced ? 0 : 0.14 * sin(time * 2)), lead.z);
      guidePin.rotation.y = reduced ? 0 : time;
      guidePin.scale.set(r, r * 1.58, r);
      beam.position.set(lead.x, floor(lead.x, lead.z) + top / 2, lead.z);
      beam.scale.y = top;
    }
    if (s.healing) {
      marks.ring(me.x, me.z, 1.35 + (reduced ? 0 : 0.25 * sin(time * 6)), 0.14, 0x38f29c, 0.9);
    }
    const activeGeysers = s.geysers || [];
    for (let gi = 0; gi < geyserPool.length; gi++) {
      const gm = geyserPool[gi];
      const ge = activeGeysers[gi];
      if (!ge) {
        gm.visible = false;
        continue;
      }
      gm.visible = true;
      const frac = min(1, max(0, ge.age / max(0.1, ge.duration)));
      const rise = frac < 0.08 ? frac / 0.08 : frac > 0.7 ? max(0, (1 - frac) / 0.3) : 1;
      const pulse = reduced ? 1 : 0.9 + 0.18 * sin(time * 18 + gi);
      const h = (0.8 + 7.2 * rise) * pulse;
      const gy = floor(ge.x, ge.z);
      gm.position.set(ge.x, gy, ge.z);
      const { outer, core, drops } = gm.userData;
      outer.scale.set(0.85 + 0.45 * rise, h, 0.85 + 0.45 * rise);
      outer.position.y = h * 0.5;
      outer.material.opacity = 0.76 * rise;
      core.scale.set(0.7 + 0.3 * rise, h * 0.92, 0.7 + 0.3 * rise);
      core.position.y = h * 0.46;
      core.material.opacity = 0.9 * rise;
      for (let di = 0; di < drops.length; di++) {
        const d = drops[di];
        const phase = ((ge.age * 1.65 + di * 0.37) % 1);
        const ang = di * 0.785 + ge.age * 1.8;
        const rad = (0.7 + phase * 3.1) * rise;
        const dy = max(0.15, h * 0.85 * sin(phase * PI));
        d.position.set(sin(ang) * rad, dy, cos(ang) * rad);
        d.scale.setScalar(max(0.01, (1 - phase * 0.55) * rise));
        d.material.opacity = 0.92 * rise * (1 - phase * 0.5);
      }
      marks.ring(ge.x, ge.z, 1.4 + (frac * 3.6) % 3.6, 0.16, 0xc5ff21, 0.82 * rise);
      marks.ring(ge.x, ge.z, 2.2 + ((frac * 3.6 + 1.8) % 3.6), 0.12, 0xffaa26, 0.65 * rise);
    }
    encounters.begin(s, actors, time, reduced);
    for (const raw of s.wilds) {
      if (distance(me, raw) > (low ? 72 : 101) && !raw.county && raw.id !== target) continue;
      const trap = death?.attacker === raw.id && raw.species === 'megamonodontium';
      const w = trap
        ? { ...raw, owner: null, aim: null, behavior: death.t < 0.92 ? 'alert' : 'buried', attack: 0.42, interaction: undefined }
        : raw.interaction ? { ...raw, interaction: moment(raw.interaction) } : raw;
      const a = actor(w, 'wild', dt, reduced, false);
      if (!hideVisitors) territories.warn(w, a, reduced);
      if (!hideVisitors && distance(me, w) < 43) {
        if (w.interaction) meals.draw(w, a, sea, reduced);
        else meals.warning(w, a, sea, s.time + sinceSample, dt, reduced);
      }
      encounters.draw(w, a, me, time, dt, reduced, warnColors[species[w.species]?.pattern] || 0xff4434);
      if (lead?.firstHunt && lead.id === w.id && !s.hunt && distance(me, w) <= 10)
        marks.ring(w.x, w.z, a.radius * 1.4, .09, 0xffce60);
      if (w.ready || w.exposed > s.time) {
        marks.ring(w.x, w.z, a.radius * 1.45, w.ready ? 0.21 : 0.091, w.ready ? 0x5eff99 : 0x6becfa);
      }
    }
    territories.end();
    meals.end();
    for (const h of s.plots) {
      if (!h.exhibits?.length || (distance(h, me) > (low ? 48 : 82) && h.id !== me.id)) continue;
      exhibitPositions(h).forEach(({ id, bug, x, z, radius }, i) => {
        const phase = i * 2.7 + (h.slot || 0) * 1.73 + (reduced ? 0 : time * 0.65);
        actor(
          {
            ...bug,
            exhibit: true,
            x: x + radius * sin(phase),
            z: z + radius * cos(phase),
            yaw: PI / 2 - phase,
            id,
          },
          'display',
          dt,
          reduced,
          false
        );
      });
    }
    for (const n of s.nodes) {
      if (n.kind === 'nest') continue;
      if (n.kind === 'bait') {
        // A feeding bug should be easy to select, even directly over the dish.
        if (distance(me, n) < 36) fx.scent(n, reduced ? 0 : time);
        continue;
      }
      if (distance(me, n) > 71) continue;
      const point = new V(n.x, floor(n.x, n.z), n.kind === 'case' ? n.z - 1.4 : n.z);
      targets.set(n.id, {
        point,
        radius: n.kind === 'case' ? 1.3 : n.kind === 'cart' ? 1.17 : 0.89,
        height: n.kind === 'case' ? 2.8 : n.kind === 'sign' && n.clue !== 'feeding' ? 0.78 : 1.54,
        kind: 'node',
      });
      if (n.kind === 'track' || n.kind === 'card' || n.kind === 'sign' || n.kind === 'trace')
        marks.ring(n.x, n.z, n.kind === 'sign' ? 1.19 : 0.95, 0.09, n.kind !== 'track' ? 0xffdd51 : 0x5dfce1);
    }
    for (let j = wakes.length - 1; j >= 0; j--) {
      const ripple = wakes[j],
        age = (time - ripple.start) / 0.78;
      if (age >= 1 || reduced) {
        wakes.splice(j, 1);
        continue;
      }
      marks.ring(ripple.x, ripple.z, 0.18 + age * 0.85, 0.047, 0xb4f4ff, 0.74 * (1 - age));
    }
    const hunter = drawDinosaurs(s, me, dt, s.time + sinceSample, reduced, !!(hideVisitors || preview), marks, meal);
    const sharkTime = death?.cause === 'shark' && me.shark ? me.shark.at + death.t - 0.15 : s.time + sinceSample;
    sharks.draw(s.players, me, sharkTime, sea, reduced, marks, fx);
    drawGoats(s, sea, dt, time, reduced, onGoatBleat);
    if (s.goatMeat?.goat && !s.tree?.state) {
      marks.ring(s.goatMeat.goat.x, s.goatMeat.goat.z, 0.95, 0.07, 0xf3d9a4, 0.8);
    }
    carryCatch(s, actors, time, reduced || !!death);
    for (const [id, a] of actors)
      if (a.frame !== frame) {
        if (a.ready > 0) fx.burst(a.mesh.position, 25, 0xabffdf, 4.9);
        disposeTree(a.mesh);
        actors.delete(id);
      }
    const focus = targets.get(target);
    if (focus) marks.ring(focus.point.x, focus.point.z, focus.radius * 1.65, 0.1, 0xffdf57);
    if (preview) marks.ring(preview.x, preview.z, 1.57, 0.1, 0x70fff1);
    marks.finish(!!death);
    shadow.instanceMatrix.needsUpdate = true;
    fx.tick(dt, reduced);

    const body = actors.get(me.id).mesh.position;
    land(body.x, body.z, reduced ? 0 : time, s.day, s.weather, low, reduced, dt, s, budget.detail);
    fish.update(body.x, body.z, time, sea, low, reduced, s.dinosaurs);
    if (frame === 1) cutaway(scene, minerPoint);
    minerPoint.copy(body);
    minerPoint.y += 1.02;
    center.copy(body);
    const aimHeight = body.y + 1.35 + min(me.depth || 0, 1.04) * 0.51 - (me.gesture === 'sit' ? 0.58 : 0);
    eyeLevel =
      eyeLevel === null || abs(aimHeight - eyeLevel) > 2.5
        ? aimHeight
        : eyeLevel + (aimHeight - eyeLevel) * (1 - exp(-dt * 12));
    center.y = eyeLevel;
    sprintView += ((me.running && !reduced ? 1 : 0) - sprintView) * (1 - exp(-dt * 5));
    // Tilt toward the sky without driving the back of the boom into the ground.
    // Look over the miner's shoulder at the remains. Keep the skull and the
    // book clear of the helmet, then release the camera on taking the book.
    const viewing = !reduced && !s.home.notebook && !s.target && !me.duel && !film &&
      (inspector.x - body.x) * sin(yaw) - (inspector.z - body.z) * cos(yaw) > 0;
    const approach = viewing ? min(1, max(0, (10 - distance(body, inspector)) / 5)) : 0;
    inspection += (approach - inspection) * (1 - exp(-dt * 4));
    // Ease toward the pick side so the glove, striking point and chips
    // stay visible past the helmet. Manual orbit still works during a cut.
    const digging = me.mining && !me.mining.paused && !me.mining.bug && !reduced && !death && !film;
    if (digging) cutYaw = atan2(me.mining.x - body.x, body.z - me.mining.z);
    miningView += ((digging ? 1 : 0) - miningView) * (reduced ? 1 : 1 - exp(-dt * 4.5));
    const boomPitch = max(0.09, pitch) + inspection * 0.16 + miningView * 0.13;
    const boomYaw = yaw - 0.38 * inspection - 0.72 * miningView;
    axis.set(-sin(boomYaw) * cos(boomPitch), sin(boomPitch), cos(boomYaw) * cos(boomPitch));
    // Pull in above rising ground, but leave trees and buildings to the cutaway.
    let reach = radius + sprintView * 0.78 - max(0, radius - 5.85) * miningView;
    for (let i = 1.25; i <= reach; i += 0.36) {
      const x = center.x + i * axis.x,
        z = center.z + i * axis.z;
      if (denBlocked(x, z)) {
        reach = max(0.45, i - 0.84);
        break;
      }
      if (floor(x, z) > center.y + axis.y * i - 0.18) {
        reach = max(1.2, i - 0.31);
        break;
      }
    }
    // Retract immediately at the near bank, then ease back out over the water.
    boomLength =
      reduced || boomLength == null ? reach : min(reach, boomLength + (reach - boomLength) * (1 - exp(-dt * 7)));
    reach = boomLength;
    camera.position.copy(center).addScaledVector(axis, reach);
    camera.position.y = max(
      camera.position.y,
      floor(camera.position.x, camera.position.z) + 0.56,
      body.y + 1.69 + 0.74 * max(0, 6.3 - reach)
    );
    const look = min(2.2, max(1.31, reach * 0.29));
    // Raise the boom in combat so a target immediately in front stays above the miner's head.
    // Keep the horizon low enough for a high pass, only while looking at
    // that target. Blend back down with it during a dive or landing.
    const ahead = focus?.altitude > 0 ? (focus.point.x - body.x) * sin(yaw) - (focus.point.z - body.z) * cos(yaw) : 0;
    const high = ahead > 0 ? min(1, ahead / 3) * min(1, max(0, focus.altitude - 1) / 4) : 0;
    const activeFight = focus && focus.kind !== 'node' ? 1 - high : 0;
    combatView += (activeFight - combatView) * (reduced ? 1 : 1 - exp(-dt * 5));
    flightView += (high - flightView) * (1 - exp(-dt * 5));
    camera.position.y += combatView * max(0, 1.7 - abs(pitch) * 1.91);
    if (s.den || inDen(camera.position.x, camera.position.z)) {
      camera.position.y = min(camera.position.y, den.y + 3.65);
    }
    if (reach > 5) center.y += (1 - combatView) * min(0.64, (reach - 5) * 0.16) + flightView * 1.46;
    center.y -= inspection * 0.75 + miningView * 0.2;
    center.x += sin(yaw) * look * (1 - miningView) + sin(cutYaw) * miningView;
    center.z -= cos(yaw) * look * (1 - miningView) + cos(cutYaw) * miningView;
    if (pitch < 0.09) center.y += Math.tan(0.09 - pitch) * (reach * cos(boomPitch) + look);
    if (preview) {
      minerPoint.set(0, 10000, 0);
      // The build editor's map uses up = north, so the matching preview never rotates its axes.
      const plot = s.plots.find((h) => h.id === me.id);
      if (plot) {
        center.set(plot.x, floor(plot.x, plot.z), plot.z);
        const boom = max(30, 30 / camera.aspect);
        camera.position.copy(center).add(new V(0, boom, boom * 0.37));
      }
    }
    if (film || arrival) {
      // The lift shot stages the two travelers locally. Reveal the live party
      // on the reverse angle, including after a skip on the very first frame.
      for (const actor of actors.values()) actor.mesh.visible = film?.shot !== 'lift';
      shadow.visible = film?.shot !== 'lift';
      if (film) {
        guidePin.visible = beam.visible = false;
        if (film.shot !== 'camp') minerPoint.set(0, 10000, 0);
        arrival ??= makeArrival(scene, me, models, actors.get(me.id).portrait);
        arrival.draw(film, camera, center, glow, dt, reduced);
      } else {
        arrival.dispose();
        arrival = null;
      }
    }
    const prize = view.homecoming && actors.get('display:' + me.id + ':0');
    if (prize && !film) {
      const arc = 0.52 - view.homecoming * 0.48;
      prize.mesh.rotation.y = arc - 0.39;
      center.copy(prize.mesh.position);
      center.y += prize.height * 0.5;
      const boom = max(3.8, 3.6 * prize.height, 2.45 / camera.aspect);
      camera.position.set(
        center.x + sin(arc) * boom,
        center.y + boom * (0.35 - view.homecoming * 0.14),
        center.z + cos(arc) * boom
      );
      minerPoint.copy(center);
      glow.position.copy(center);
      glow.position.y += 1.4;
      glow.intensity = 8;
    }
    if (!film && !preview && !view.discovery)
      underwater(s, body, camera, center, sea, yaw, boomPitch, time, low, reduced);
    mystery(s, view, dt, camera, center);
    history(s, me, s.time + sinceSample, reduced, low, camera, center,
      !!(film || death || preview || view.discovery || prize || me.dive));
    deepTime.update(s.time + sinceSample, me, low, reduced, !!(view.discovery || film || view.preview || me.dive));
    if (view.discovery) minerPoint.set(0, 10000, 0);
    const hideActors = !!view.discovery || film?.shot === 'lift';
    if (hideActors || !shadow.visible) {
      for (const a of actors.values()) a.mesh.visible = !hideActors;
      shadow.visible = !hideActors;
      if (hideActors) guidePin.visible = beam.visible = false;
    }
    if (death) {
      guidePin.visible = beam.visible = false;
      drawRescue(death, meal, hunter, me, actors, camera, center, glow, sea, fx);
      minerPoint.copy(center);
    }
    camera.lookAt(center);
    camera.updateMatrixWorld();
    camp.exposePostcard(renderer);
    nightField.update(s, me, time, quality, low, hideActors || !!film || !!death || !!preview, reduced, actors);
    visitDen(s, me, yaw, s.time + sinceSample, dt, reduced, !!(film || death || preview));
    bunkmanji.update(s, me, yaw);
    renderer.render(scene, camera);
  }

  function project(x, y, z) {
    const p = projected.set(x, y, z).project(camera);
    if (abs(p.x) > 1 || abs(p.y) > 1 || abs(p.z) > 1) return null;
    return { x: ((1 + p.x) * width) / 2, y: ((1 - p.y) * tall) / 2 };
  }
  function projectEntity(id) {
    const a = targets.get(id);
    return a ? project(a.point.x, a.point.y + a.height + 0.32, a.point.z) : null;
  }
  function pick(x, y) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera({ x: (2 * (x - r.left)) / r.width - 1, y: 1 - (2 * (y - r.top)) / r.height }, camera);
    let id = null,
      best = Infinity;
    for (const [key, a] of targets) {
      const center = a.point.clone();
      center.y += a.height * 0.48;
      const reach = ray.ray.origin.distanceTo(center);
      const radius = max(a.radius, a.wingReach || 0, a.height * 0.55, reach * (small ? 0.046 : 0.019));
      if (reach < best && ray.ray.distanceToPoint(center) <= radius) {
        best = reach;
        id = a.owner || key;
      }
    }
    return id;
  }

  function pickGround(x, y, baseY = 0) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera({ x: (2 * (x - r.left)) / r.width - 1, y: 1 - (2 * (y - r.top)) / r.height }, camera);
    const dy = ray.ray.direction.y;
    if (dy >= -0.02) return null;
    const tPlane = (baseY - ray.ray.origin.y) / dy;
    if (tPlane <= 0 || tPlane > 60) return null;
    const px = ray.ray.origin.x + ray.ray.direction.x * tPlane;
    const pz = ray.ray.origin.z + ray.ray.direction.z * tPlane;
    return { x: px, z: pz };
  }

  return {
    draw,
    pick,
    pickGround,
    project,
    projectEntity,
    dispose() {
      descent?.dispose();
      bunkmanji.dispose();
      nightField.dispose();
      fish.dispose();
      visitor.dispose();
      scene.getObjectByName('Valley sunlight').shadow.dispose();
      camp.dispose();
      disposeTree(scene);
      actors.clear();
      targets.clear();
      renderer.dispose();
    },
  };
}
