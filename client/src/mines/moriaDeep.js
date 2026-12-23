// Deep Moria escape sequence: bent dark-stone descending hallway (hiding the vaulted hall until you step out),
// 34-goblin horde & pillar-climbing, lost bug rescue, unseen Balrog firelight/shadow + collapsing ceiling rockfall
// (crushing you if you don't reach the bridge fast enough), and smokey Balrog reveal when you look back from
// the far side of the Bridge of Khazad-dûm. Pure data + rules so Node tests can verify every beat without a browser.
import { RADIUS, facingTo } from './moria.js';

export const DEEP_RADIUS = RADIUS;
export const HALL_Y = -11.2;
export const HALL_HEIGHT = 28; // towering vaulted ceiling (28m high!)

export const DEEP = {
  // Zone 1: Dark stone descending hallway with a true 90-degree L-dogleg bend so the vaulted hall is
  // geometrically hidden until you round the final stone corner and step out of the tunnel archway.
  //   Leg 1 (descending South->North along -Z): x in [-1.95, +1.95], z: 1.5 -> -46.0 (end wall at z = -49.9)
  //   Leg 2 (90-degree bend East along +X):     x: -1.95 -> +12.0,   z in [-49.9, -46.0] (center z = -47.95)
  //   Leg 3 (90-degree bend North into Hall):   x in [8.1, 12.0],    z: -46.0 -> -56.0 (center x = 10.05)
  tunnel: {
    zStart: 1.5,
    bendZ: -47.95,     // center Z of the east-west dogleg leg
    zEnd: -56,         // where Leg 3 opens into the enormous vaulted hall
    exitX: 10.05,      // center X of Leg 3 (opens cleanly between inner x=6.2 and outer x=13.2 pillars)
    halfW: 1.95,
    height: 3.55,
    slope: 0.195,
  },
  // Zone 2: Enormous vaulted hall (z: -56 -> -126, x: -19 -> +19)
  hall: { halfW: 19, zStart: -56, zEnd: -126, y: HALL_Y, height: HALL_HEIGHT },
  // Grand colonnade of spiral/carved stone pillars (inner & outer rows)
  pillars: [
    ...[-64, -74, -84, -94, -104, -114].flatMap((z) => [
      { x: -6.2, z, r: 1.05, inner: true },
      { x: 6.2, z, r: 1.05, inner: true },
      { x: -13.2, z, r: 0.95, inner: false },
      { x: 13.2, z, r: 0.95, inner: false },
    ]),
  ],
  // Lost bug waits down the grand central aisle
  lostBug: { x: 0, z: -96 },
  // East chasm archway leading out of the vaulted hall onto the Bridge of Khazad-dûm
  chasmArch: { x: 19, z: -96, halfW: 2.65 },
  // Zone 3: Narrow arched Bridge of Khazad-dûm over the bottomless abyss
  bridge: {
    z: -96,
    approachStart: 19,
    spanStart: 25,
    spanEnd: 61,
    revealX: 57,       // reaching the far side of the bridge reveals the smokey Balrog behind you!
    safeX: 59,         // past the collapsing ceiling rockfall zone
    landingEnd: 70,
    halfW: 1.02,       // narrow, crazy no-railing stone bridge (~2.04m wide)
    fallMargin: 1.08,
    landingHalfW: 2.85,
    archRise: 2.6,     // graceful upward curve over the chasm
    exitX: 67.4,
  },
  // Unseen Balrog presence surges from the deep north archway; revealed at near bridgehead only from far side
  balrogSpawn: { x: 0, z: -124 },
  balrogBridgeHead: { x: 24.4, z: -96 },
  spawn: { x: 0, z: -0.6, yaw: 0 },
};

// The Mythril Coat: tucked behind a toppled, broken pillar in the shadowed north-west corner of the vaulted hall,
// far off the aisle from the lost bug to the east bridge. Only shows once you have found your bug, and only until
// you have claimed it. Pure placement + visibility rules so Node tests can check them.
export const MYTHRIL = {
  x: -17.1, z: -124.1,     // the coat, lying in the rubble behind the broken pillar
  pillar: { x: -16.1, z: -122.6, r: 0.95 }, // the fallen pillar hiding it from the aisle
  nearDist: 3.6,           // close enough to notice and pick it up (comfortable even when stopped by the pillar)
  itemId: 'gear-mythril',
  name: 'Mythril Coat',
};
export const MYTHRIL_FOUND_LINE = 'YOU FOUND THE MYTHRIL COAT!';

/** After finding your bug and before leaving the hall across the bridge (still west of the bridge span). */
export function mythrilAvailable(s, claimed = false) {
  if (!s || claimed || !s.bug?.found) return false;
  if (!['surrounded', 'flee', 'balrog'].includes(s.phase)) return false;
  return s.px < DEEP.bridge.spanStart;
}

// Lembas bread: one mallorn-leaf-wrapped wafer left in the shadowed north-east corner of the same vaulted hall,
// behind a fallen column drum and a heap of rubble, diagonally opposite the Mythril Coat's north-west corner.
// Shows once you step into the hall until you have eaten it (once per player). Pure placement + visibility rules.
export const LEMBAS = {
  x: 17.55, z: -124.45,     // the leaf-wrapped bread, tucked into the corner behind the fallen drum
  drum: { x: 16.35, z: -122.95, r: 0.9 }, // the fallen column drum hiding it from the hall
  nearDist: 3.6,           // close enough to notice and pick it up (comfortable even when stopped by the drum)
  name: 'Lembas bread',
  level: 10,
};
export const LEMBAS_FOUND_LINE = 'YOU FOUND LEMBAS BREAD!';

/** Anywhere in the vaulted hall (or the chase after it), still west of the bridge span, and not yet eaten. */
export function lembasAvailable(s, used = false) {
  if (!s || used) return false;
  if (!['hall', 'surrounded', 'flee', 'balrog'].includes(s.phase)) return false;
  return s.px < DEEP.bridge.spanStart;
}

/** Right up close to the hidden lembas. */
export function lembasNear(px, pz, L = LEMBAS) {
  return Math.hypot(px - L.x, pz - L.z) <= L.nearDist;
}

/** Right up close to the hidden coat. */
export function mythrilNear(px, pz, M = MYTHRIL) {
  return Math.hypot(px - M.x, pz - M.z) <= M.nearDist;
}

export const DEEP_TIMING = {
  surroundDuration: 1.7,
  fleeDuration: 2.2,
  redLightLead: 2.0,     // red firelight & giant footsteps surge before peak collapse
  footstepInterval: 1.38,
  collapseLimit: 21.0,   // fair window to sprint from lost bug to bridge & across; lingering gets you crushed!
};

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Floor elevation y at (x, z) across the 3-leg bent tunnel, vaulted hall, and arched bridge. */
export function deepFloorY(x, z, D = DEEP) {
  const T = D.tunnel, H = D.hall, B = D.bridge;
  if (z > T.zEnd) {
    const leg1EndZ = T.bendZ; // -47.95
    const yLeg1End = -Math.abs(leg1EndZ) * T.slope; // ~ -9.35
    const yLeg2End = -10.35;
    if (z >= T.bendZ + T.halfW && x <= T.halfW + 0.5) {
      // Leg 1 descending straight along -Z
      const d = Math.max(0, -z);
      return d === 0 ? 0 : Math.max(yLeg1End, -d * T.slope);
    }
    if (x < T.exitX - T.halfW) {
      // Leg 2 descending gently east along +X
      const u = Math.max(0, Math.min(1, (x - 0) / (T.exitX - 0)));
      return yLeg1End + (yLeg2End - yLeg1End) * u;
    }
    // Leg 3 descending the final step into the vaulted hall (z: bendZ -> zEnd)
    const u = Math.max(0, Math.min(1, (T.bendZ - z) / (T.bendZ - T.zEnd)));
    return yLeg2End + (H.y - yLeg2End) * u;
  }
  if (x >= B.spanStart && x <= B.spanEnd) {
    const u = (x - B.spanStart) / (B.spanEnd - B.spanStart);
    return H.y + Math.sin(u * Math.PI) * B.archRise;
  }
  return H.y;
}

/** 0 while deep in the dark stone tunnel, smoothly 1 once stepping out into the enormous vaulted hall. */
export function hallRevealBlend(x, z, D = DEEP) {
  const T = D.tunnel;
  if (z <= T.zEnd - 2.5) return 1;
  if (z >= T.zEnd + 4.5 || x < T.exitX - T.halfW - 1.2) return 0;
  return Math.max(0, Math.min(1, (T.zEnd + 4.5 - z) / 7.0));
}

/** True if the player has stepped off the narrow Bridge of Khazad-dûm into the chasm. */
export function isOffBridge(x, z, D = DEEP) {
  const B = D.bridge;
  if (x > B.spanStart + 0.25 && x < B.spanEnd - 0.25) {
    return Math.abs(z - B.z) > B.fallMargin;
  }
  return false;
}

/** True when the player reaches the illuminated exit archway on the far side of the bridge. */
export function reachedDeepExit(x, z, D = DEEP) {
  const B = D.bridge;
  return x >= B.exitX && Math.abs(z - B.z) < B.landingHalfW;
}

/** Solid wall & pillar collision for Deep Moria. Bridge sides are NOT walled (you can fall off!). */
export function deepBlocked(x, z, r = DEEP_RADIUS, D = DEEP) {
  const T = D.tunnel, H = D.hall, B = D.bridge, A = D.chasmArch;
  // Back cap at secret door entry
  if (z > T.zStart - r) return true;

  // Zone 1: 3-leg bent dark stone tunnel (z > H.zStart + r*0.3)
  if (z > H.zStart) {
    const inLeg1 = Math.abs(x) <= T.halfW - r && z <= T.zStart - r && z >= T.bendZ - T.halfW + r;
    const inLeg2 = x >= -T.halfW + r && x <= T.exitX + T.halfW - r && Math.abs(z - T.bendZ) <= T.halfW - r;
    const inLeg3 = Math.abs(x - T.exitX) <= T.halfW - r && z <= T.bendZ + T.halfW - r && z >= H.zStart;
    return !(inLeg1 || inLeg2 || inLeg3);
  }

  // Zone 3: east of hall wall (chasm archway, approach, bridge, far landing)
  if (x > H.halfW - r) {
    if (x <= B.spanStart) {
      const u = Math.max(0, Math.min(1, (x - A.x) / (B.spanStart - A.x)));
      const hw = A.halfW * (1 - u) + (B.halfW + 0.35) * u;
      return Math.abs(z - B.z) > hw - r * 0.5;
    }
    if (x < B.spanEnd) return false;
    if (x > B.landingEnd - r) return true;
    return Math.abs(z - B.z) > B.landingHalfW - r;
  }

  // Zone 2: Enormous vaulted hall
  if (x < -H.halfW + r) return true;
  if (z < H.zEnd + r) return true;
  // South wall of hall (z = -56) except the Leg 3 tunnel opening at x = T.exitX
  if (z > H.zStart - r && Math.abs(x - T.exitX) > T.halfW - r * 0.5) return true;
  // The toppled broken pillar in the north-west corner (hides the Mythril Coat behind it)
  if (Math.hypot(x - MYTHRIL.pillar.x, z - MYTHRIL.pillar.z) < MYTHRIL.pillar.r + r) return true;
  // The fallen column drum in the north-east corner (hides the Lembas bread behind it)
  if (Math.hypot(x - LEMBAS.drum.x, z - LEMBAS.drum.z) < LEMBAS.drum.r + r) return true;
  // Pillars
  for (const p of D.pillars) {
    if (Math.hypot(x - p.x, z - p.z) < p.r + r) return true;
  }
  return false;
}

/** True if a straight line from (x1, z1) to (x2, z2) hits solid rock (used to verify blind tunnel bend). */
export function deepLineBlocked(x1, z1, x2, z2, D = DEEP) {
  const dist = Math.hypot(x2 - x1, z2 - z1);
  const steps = Math.max(8, Math.ceil(dist / 0.45));
  for (let i = 1; i < steps; i++) {
    const u = i / steps;
    if (deepBlocked(x1 + (x2 - x1) * u, z1 + (z2 - z1) * u, 0.08, D)) return true;
  }
  return false;
}

function nearestPillar(x, z, D = DEEP) {
  let best = D.pillars[0], bestD = Infinity;
  for (const p of D.pillars) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

/** Waypoint target for tunnel goblins so they chase smoothly around the 90-degree bends! */
function chaseTargetFor(g, px, pz, D = DEEP) {
  const T = D.tunnel;
  // If goblin is still in Leg 1 and player has rounded into Leg 2, Leg 3, or Hall:
  if (g.z > T.bendZ + T.halfW && g.x < T.halfW + 0.6) {
    if (px > T.halfW + 0.6 || pz < T.bendZ - T.halfW) {
      return { tx: 0, tz: T.bendZ };
    }
  }
  // If goblin is in Leg 2 and player has turned north into Leg 3 or Hall:
  if (g.z >= T.bendZ - T.halfW - 0.6 && g.z <= T.bendZ + T.halfW + 0.6 && g.x < T.exitX - T.halfW) {
    if (pz < T.bendZ - T.halfW) {
      return { tx: T.exitX, tz: T.bendZ };
    }
  }
  // If goblin is in Leg 3 and player is already in the Hall:
  if (g.z > T.zEnd && g.x >= T.exitX - T.halfW - 0.5 && pz < T.zEnd - 1) {
    return { tx: T.exitX, tz: T.zEnd - 3 };
  }
  return { tx: px, tz: pz };
}

/** Create a fresh Deep Moria escape state with a terrifying 34-goblin horde. */
export function createDeepState(seed = 7, { lostBug = null } = {}) {
  const r = rng(seed);
  const goblins = [];
  const TOTAL_GOBLINS = 34;

  // 8 tunnel pursuers spawning just behind you in Leg 1
  for (let i = 0; i < 8; i++) {
    goblins.push({
      id: i + 1,
      x: (r() - 0.5) * 2.2,
      z: 0.7 + i * 1.15,
      y: 0,
      speed: 3.35 + r() * 0.45, // comfortably slower than player walk (4.4) / sprint (5.8)
      skin: Math.floor(r() * 3),
      stab: r() < 0.45 ? 'cleaver' : r() < 0.78 ? 'spear' : 'club',
      scale: 1.16 + r() * 0.18,
      state: 'chase', // 'chase' | 'surround' | 'bolt' | 'climb'
      knocked: 0, knockMax: 0, kx: 0, kz: 0, flung: false, spin: 0,
      cool: 0.8 + r() * 0.6, lunge: 0,
      pillar: null, climbAngle: 0, climbSpeed: 6.6 + r() * 3.4, climbMax: 16 + r() * 10,
      ringAngle: (i / TOTAL_GOBLINS) * Math.PI * 2,
      ringDist: 3.8 + (i % 3) * 1.25,
      zone: 'tunnel',
    });
  }

  // 26 hall goblins lurking between all 24 towering pillars — a massive, terrifying horde!
  const hallSpawns = [
    [-9.5, -62], [3.0, -64], [-15.5, -66], [15.5, -68],
    [-9.5, -70], [9.5, -72], [-3.2, -74], [-15.8, -76],
    [15.8, -78], [-10.0, -82], [10.0, -84], [-3.5, -86],
    [3.5, -88], [-15.2, -90], [15.2, -92], [-9.2, -96],
    [9.2, -96], [-15.5, -100], [15.5, -102], [-9.0, -104],
    [9.0, -106], [-3.4, -108], [3.4, -110], [-11.5, -114],
    [11.5, -116], [0, -118],
  ];
  for (let i = 0; i < hallSpawns.length; i++) {
    const [gx, gz] = hallSpawns[i];
    const idx = 8 + i;
    goblins.push({
      id: idx + 1,
      x: gx, z: gz, y: HALL_Y,
      speed: 3.45 + r() * 0.55,
      skin: Math.floor(r() * 3),
      stab: r() < 0.45 ? 'cleaver' : r() < 0.78 ? 'spear' : 'club',
      scale: 1.16 + r() * 0.22,
      state: 'chase',
      knocked: 0, knockMax: 0, kx: 0, kz: 0, flung: false, spin: 0,
      cool: 0.9 + r() * 0.6, lunge: 0,
      pillar: null, climbAngle: 0, climbSpeed: 6.8 + r() * 3.6, climbMax: 16 + r() * 10,
      ringAngle: (idx / TOTAL_GOBLINS) * Math.PI * 2,
      ringDist: 3.9 + (idx % 3) * 1.35,
      zone: 'hall',
    });
  }

  return {
    phase: 'tunnel', // 'tunnel' | 'hall' | 'surrounded' | 'flee' | 'balrog' | 'escaped' | 'fell' | 'crushed'
    t: 0,
    phaseT: 0,
    px: DEEP.spawn.x,
    pz: DEEP.spawn.z,
    py: deepFloorY(DEEP.spawn.x, DEEP.spawn.z),
    goblins,
    bug: {
      found: false,
      x: DEEP.lostBug.x,
      z: DEEP.lostBug.z,
      y: HALL_Y,
      info: lostBug ? { ...lostBug } : null,
    },
    // Unseen Balrog in hall & on bridge; revealed ONLY at near bridgehead once player reaches far side of bridge!
    balrog: {
      redLight: 0,      // 0..1 intensity of surging crimson-orange firelight
      visible: false,   // FALSE throughout hall & bridge crossing; TRUE only when px >= bridge.revealX!
      revealed: false,
      x: DEEP.balrogSpawn.x,
      z: DEEP.balrogSpawn.z,
      y: HALL_Y,
      yaw: 0,
      stride: 0,
      nextStep: 0.4,
      atBridge: false,
    },
    // Ceiling collapse & falling rocks/boulders during the Balrog sequence
    collapse: {
      t: 0,
      limit: DEEP_TIMING.collapseLimit,
      intensity: 0,     // 0..1 escalates over time
      nextRock: 0.3,
      rockSeq: 0,
    },
    rocks: [],          // active falling & landed 3D boulders
    nextShriek: 1.0,
    events: [],
    r,
  };
}

function emit(s, type, data) { s.events.push(data === undefined ? type : { type, ...data }); }

/** Pickaxe swing in Deep Moria: knocks chasing goblins back so you're never cornered unfairly. */
export function swingDeepGoblins(s, px, pz, yaw) {
  if (s.phase === 'escaped' || s.phase === 'fell' || s.phase === 'crushed') return 0;
  let n = 0;
  for (const g of s.goblins) {
    if (g.state === 'climb' || g.state === 'bolt') continue;
    const { dist, facing } = facingTo(px, pz, yaw, g.x, g.z);
    if (dist <= 3.0 && (facing >= 0.25 || dist <= 1.15) && g.knocked <= 0) {
      const d = dist || 1;
      g.knocked = g.knockMax = 1.25;
      g.kx = ((g.x - px) / d) * 8.2;
      g.kz = ((g.z - pz) / d) * 8.2;
      g.flung = true;
      g.spin = (s.r() - 0.5) * 2;
      g.cool = Math.max(g.cool, 1.4);
      n++;
    }
  }
  if (n) emit(s, 'bonk');
  return n;
}

function spawnFallingRock(s, px, pz, { direct = false } = {}) {
  const C = s.collapse;
  const ang = s.r() * Math.PI * 2;
  let x, z;
  if (direct) {
    x = px;
    z = pz;
  } else {
    // Cluster around the player's path through the hall & bridge approach (never unfairly clipping them before limit)
    const minDist = Math.max(2.4, 5.6 - C.intensity * 2.8);
    const maxDist = Math.max(8.5, 22 - C.intensity * 8);
    const dist = minDist + s.r() * (maxDist - minDist);
    x = Math.max(-17.5, Math.min(DEEP.bridge.spanStart + 6, px + Math.cos(ang) * dist));
    z = Math.max(DEEP.hall.zEnd + 3, Math.min(DEEP.hall.zStart - 3, pz + Math.sin(ang) * dist));
  }
  const groundY = deepFloorY(x, z);
  const startY = direct ? groundY + 11 : HALL_Y + 21 + s.r() * 7;
  const radius = direct ? 1.55 : 0.42 + s.r() * 0.85;
  s.rocks.push({
    id: ++C.rockSeq,
    x, z,
    y: startY,
    vy: direct ? -28 : -(4 + s.r() * 5),
    groundY,
    radius,
    rotX: s.r() * 6.28,
    rotY: s.r() * 6.28,
    spinX: (s.r() - 0.5) * 5,
    spinY: (s.r() - 0.5) * 5,
    landed: false,
    age: 0,
    direct,
  });
  if (s.rocks.length > 52) s.rocks.shift();
}

/** Advance Deep Moria simulation by dt seconds. */
export function stepDeep(s, dt, px, pz) {
  if (s.phase === 'escaped' || s.phase === 'fell' || s.phase === 'crushed') return s;
  s.t += dt;
  s.phaseT += dt;
  s.px = px;
  s.pz = pz;
  s.py = deepFloorY(px, pz);

  // Check bridge fall & exit first
  if (isOffBridge(px, pz)) {
    s.phase = 'fell';
    s.phaseT = 0;
    emit(s, 'bridge-fall');
    return s;
  }
  if (reachedDeepExit(px, pz)) {
    s.phase = 'escaped';
    s.phaseT = 0;
    emit(s, 'escaped');
    return s;
  }

  // Phase transitions
  if (s.phase === 'tunnel' && pz <= DEEP.tunnel.zEnd + 1.2) {
    s.phase = 'hall';
    s.phaseT = 0;
    emit(s, 'enter-hall');
  }

  if ((s.phase === 'hall' || s.phase === 'tunnel') && !s.bug.found) {
    const bd = Math.hypot(px - s.bug.x, pz - s.bug.z);
    if (bd <= 2.6) {
      s.bug.found = true;
      s.phase = 'surrounded';
      s.phaseT = 0;
      emit(s, 'bug-found');
      // Pull the entire horde into a dense multi-ring encirclement around the player!
      let idx = 0;
      for (const g of s.goblins) {
        g.state = 'surround';
        g.knocked = 0;
        const ang = (idx++ / s.goblins.length) * Math.PI * 2;
        g.ringAngle = ang;
        if (Math.hypot(g.x - px, g.z - pz) > 16) {
          const spawnR = 9.5 + (idx % 4) * 1.8;
          g.x = Math.max(-16.5, Math.min(16.5, px + Math.cos(ang) * spawnR));
          g.z = Math.max(-122, Math.min(-59, pz + Math.sin(ang) * spawnR));
          g.y = HALL_Y;
        }
      }
    }
  }

  if (s.phase === 'surrounded' && s.phaseT >= DEEP_TIMING.surroundDuration) {
    s.phase = 'flee';
    s.phaseT = 0;
    emit(s, 'goblins-flee');
    for (const g of s.goblins) {
      g.state = 'bolt';
      g.pillar = nearestPillar(g.x, g.z);
      g.climbAngle = Math.atan2(g.z - g.pillar.z, g.x - g.pillar.x);
    }
  }

  if (s.phase === 'flee') {
    const u = Math.min(1, s.phaseT / DEEP_TIMING.fleeDuration);
    s.balrog.redLight = Math.max(s.balrog.redLight, u * 0.28);
    if (s.phaseT >= DEEP_TIMING.fleeDuration) {
      s.phase = 'balrog';
      s.phaseT = 0;
      s.balrog.nextStep = 0.2;
      s.collapse.nextRock = 0.25;
      emit(s, 'balrog-light');
    }
  }

  // Periodic guttural orc/goblin snarls while chasing or fleeing
  if ((s.phase === 'tunnel' || s.phase === 'hall' || s.phase === 'surrounded' || s.phase === 'flee') && s.t >= s.nextShriek) {
    s.nextShriek = s.t + (s.phase === 'flee' ? 0.42 : 1.45 + s.r() * 1.25);
    emit(s, 'shriek');
  }

  // Found bug follows happily at your side!
  if (s.bug.found) {
    const tx = px - 0.85, tz = pz + 0.35;
    const dx = tx - s.bug.x, dz = tz - s.bug.z, d = Math.hypot(dx, dz);
    if (d > 0.15) {
      const k = Math.min(d, 7.2 * dt);
      s.bug.x += (dx / d) * k;
      s.bug.z += (dz / d) * k;
    }
    s.bug.y = deepFloorY(s.bug.x, s.bug.z);
  }

  // Step goblins
  for (const g of s.goblins) {
    g.lunge = Math.max(0, g.lunge - dt);
    g.cool = Math.max(0, g.cool - dt);
    if (g.knocked > 0) {
      g.knocked = Math.max(0, g.knocked - dt);
      const nx = g.x + g.kx * dt, nz = g.z + g.kz * dt;
      if (!deepBlocked(nx, nz, 0.35)) { g.x = nx; g.z = nz; }
      g.kx *= Math.pow(0.08, dt); g.kz *= Math.pow(0.08, dt);
      g.y = deepFloorY(g.x, g.z);
      continue;
    }
    if (g.state === 'chase') {
      if (g.zone === 'hall' && s.phase === 'tunnel') continue;
      const { tx, tz } = chaseTargetFor(g, px, pz);
      const dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz) || 1;
      const playerDist = Math.hypot(px - g.x, pz - g.z);
      if (playerDist > 0.95) {
        const sp = g.speed * dt;
        const nx = g.x + (dx / d) * sp, nz = g.z + (dz / d) * sp;
        if (!deepBlocked(nx, nz, 0.32)) { g.x = nx; g.z = nz; }
        else if (!deepBlocked(nx, g.z, 0.32)) g.x = nx;
        else if (!deepBlocked(g.x, nz, 0.32)) g.z = nz;
      } else if (g.cool <= 0 && (s.phase === 'tunnel' || s.phase === 'hall')) {
        g.cool = 1.6;
        g.lunge = 0.28;
        emit(s, 'goblin-swipe', { gx: g.x, gz: g.z });
      }
      g.y = deepFloorY(g.x, g.z);
    } else if (g.state === 'surround') {
      const distR = g.ringDist || 4.4;
      const tx = px + Math.cos(g.ringAngle) * distR;
      const tz = pz + Math.sin(g.ringAngle) * distR;
      const dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz) || 1;
      const step = Math.min(d, 7.6 * dt);
      const nx = g.x + (dx / d) * step, nz = g.z + (dz / d) * step;
      if (!deepBlocked(nx, nz, 0.3)) { g.x = nx; g.z = nz; }
      g.y = deepFloorY(g.x, g.z);
    } else if (g.state === 'bolt') {
      const p = g.pillar;
      const tx = p.x + Math.cos(g.climbAngle) * (p.r + 0.16);
      const tz = p.z + Math.sin(g.climbAngle) * (p.r + 0.16);
      const dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz);
      if (d < 0.45) {
        g.x = tx; g.z = tz;
        g.state = 'climb';
      } else {
        const sp = 9.8 * dt;
        g.x += (dx / d) * Math.min(d, sp);
        g.z += (dz / d) * Math.min(d, sp);
      }
      g.y = deepFloorY(g.x, g.z);
    } else if (g.state === 'climb') {
      const top = HALL_Y + g.climbMax;
      if (g.y < top) {
        g.y = Math.min(top, g.y + g.climbSpeed * dt);
        g.climbAngle += dt * 0.72 * (g.id % 2 ? 1 : -1);
        const p = g.pillar;
        g.x = p.x + Math.cos(g.climbAngle) * (p.r + 0.14);
        g.z = p.z + Math.sin(g.climbAngle) * (p.r + 0.14);
      }
    }
  }

  // Step unseen Balrog presence, falling rocks, collapse crush, & far-side smokey reveal!
  if (s.phase === 'balrog') {
    const B = s.balrog, C = s.collapse;
    B.redLight = Math.min(1, 0.28 + (s.phaseT / DEEP_TIMING.redLightLead) * 0.78);
    B.stride += dt;

    // Colossal slow footsteps & distant fiery roar shake the cavern
    B.nextStep -= dt;
    if (B.nextStep <= 0) {
      B.nextStep = DEEP_TIMING.footstepInterval;
      emit(s, 'balrog-step', { dist: Math.hypot(px - B.x, pz - B.z) });
    }

    // Advance the unseen Balrog's firelight/shadow source slowly down the hall toward the near bridgehead
    if (!B.revealed) {
      let tx, tz;
      if (B.z < DEEP.bridge.z - 2 && px < 14) {
        tx = Math.max(-4.5, Math.min(4.5, px * 0.45));
        tz = Math.min(DEEP.bridge.z, pz - 4);
      } else {
        tx = DEEP.balrogBridgeHead.x;
        tz = DEEP.balrogBridgeHead.z;
      }
      const dx = tx - B.x, dz = tz - B.z, d = Math.hypot(dx, dz);
      if (d > 0.3) {
        const sp = 2.6 * dt;
        B.x += (dx / d) * Math.min(d, sp);
        B.z += (dz / d) * Math.min(d, sp);
        B.yaw = Math.atan2(dx, dz);
      }
      B.y = deepFloorY(B.x, B.z);
    }

    // ONLY reveal the smokey Balrog at the near bridgehead once the player reaches the FAR side of the bridge!
    if (!B.revealed && px >= DEEP.bridge.revealX) {
      B.revealed = true;
      B.visible = true;
      B.atBridge = true;
      B.x = DEEP.balrogBridgeHead.x;
      B.z = DEEP.balrogBridgeHead.z;
      B.y = HALL_Y;
      B.yaw = Math.PI / 2; // facing East across the Bridge of Khazad-dûm toward you!
      emit(s, 'balrog-reveal');
    }

    // Falling rocks & ceiling collapse!
    const safeOnFarSide = px >= DEEP.bridge.safeX;
    if (!safeOnFarSide) {
      C.t += dt;
      C.intensity = Math.min(1, C.t / C.limit);
    } else {
      C.intensity = Math.max(0.35, C.intensity - dt * 0.2);
    }

    C.nextRock -= dt;
    if (C.nextRock <= 0) {
      const rate = safeOnFarSide ? 0.55 : Math.max(0.11, 0.48 - C.intensity * 0.36);
      C.nextRock = rate * (0.7 + s.r() * 0.6);
      const count = !safeOnFarSide && C.intensity > 0.65 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        spawnFallingRock(s, safeOnFarSide ? DEEP.bridge.approachStart + 3 : px, safeOnFarSide ? DEEP.bridge.z : pz);
      }
    }

    // Update falling stones & emit crash impacts
    for (const rk of s.rocks) {
      rk.age += dt;
      if (!rk.landed) {
        rk.vy -= 26 * dt;
        rk.y += rk.vy * dt;
        rk.rotX += rk.spinX * dt;
        rk.rotY += rk.spinY * dt;
        if (rk.y <= rk.groundY + rk.radius * 0.45) {
          rk.y = rk.groundY + rk.radius * 0.45;
          rk.landed = true;
          rk.age = 0;
          emit(s, 'rock-crash', { dist: Math.hypot(px - rk.x, pz - rk.z), radius: rk.radius });
        }
      }
    }

    // If the player didn't reach & cross the bridge fast enough -> CRUSHED BY FALLING STONE!
    if (!safeOnFarSide && C.t >= C.limit) {
      spawnFallingRock(s, px, pz, { direct: true });
      s.phase = 'crushed';
      s.phaseT = 0;
      emit(s, 'rock-crushed');
      return s;
    }
  }

  return s;
}

/** Subtitle line for the bottom of the screen during the Deep Moria escape. */
export function deepLine(s) {
  if (!s) return '';
  if (s.phase === 'tunnel') return s.t < 3.2 ? 'YOU LASH A GLOWING STONE TO YOUR PICKAXE.' : s.t < 7.2 ? 'THE DARK STONE PASSAGE SLOPES DEEP BELOW.' : '';
  if (s.phase === 'hall') {
    if (s.phaseT < 3.5) return 'AN ENORMOUS VAULTED HALL OPENS BEFORE YOU.';
    return s.bug.info?.name ? `FIND ${String(s.bug.info.name).toUpperCase()} IN THE HALL!` : 'FIND YOUR LOST BUG IN THE HALL!';
  }
  if (s.phase === 'surrounded') {
    const nm = s.bug.info?.name ? String(s.bug.info.name).toUpperCase() : 'YOUR BUG';
    return `YOU FOUND ${nm}! — A HORDE OF GOBLINS SURROUNDS YOU.`;
  }
  if (s.phase === 'flee') return 'THE GOBLINS ARE SCRAMBLING UP THE PILLARS...';
  if (s.phase === 'balrog') {
    if (s.balrog.visible) return 'TURN AROUND... THEN STEP INTO THE EXIT AHEAD!';
    if (s.phaseT < 2.8) return 'GIANT FOOTSTEPS SHAKE THE CAVERN. SHADOW AND FIRE SURGE AHEAD.';
    if (s.px < DEEP.bridge.approachStart - 1) return 'STONES ARE FALLING! RUN EAST TO THE BRIDGE!';
    return 'CROSS THE BRIDGE BEFORE THE CEILING COLLAPSES!';
  }
  return '';
}

export const DEEP_END = {
  escapedTitle: 'YOU ESCAPED MORIA!',
  escapedLine: (name) => name
    ? `You crossed the Bridge of Khazad-dûm and brought ${name} back from the deep.`
    : 'You crossed the Bridge of Khazad-dûm and made it out alive.',
  fellTitle: 'INTO THE CHASM',
  fellLine: 'You slipped from the narrow bridge into the shadow below. You wake up outside the Doors in Shaft 7 — your lost bug is still down there waiting.',
  crushedTitle: 'CRUSHED BY FALLING STONE',
  crushedLine: 'The vaulted ceiling collapsed before you made it across the bridge. You wake up outside the Doors in Shaft 7 — your lost bug is still down there waiting.',
  backButton: '[ RETURN TO SHAFT 7 ]',
};
