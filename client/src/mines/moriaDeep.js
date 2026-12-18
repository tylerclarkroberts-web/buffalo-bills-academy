// Deep Moria escape sequence: pure geometry, collision, goblin chase & pillar-climbing, lost bug rescue,
// Balrog slow approach, and the narrow arched Bridge of Khazad-dûm. Pure data + rules so Node tests can verify
// every beat without a browser.
import { RADIUS, facingTo } from './moria.js';

export const DEEP_RADIUS = RADIUS;
export const HALL_Y = -11.2;
export const HALL_HEIGHT = 28; // towering vaulted ceiling (28m high!)

export const DEEP = {
  // Zone 1: Long dark descending hallway (z: 0 -> -56, floor slopes from y=0 down to y=-11.2)
  tunnel: { zStart: 1.5, zEnd: -56, halfW: 1.95, height: 3.7, slope: 0.2 },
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
    landingEnd: 68,
    halfW: 1.02, // narrow, crazy no-railing stone bridge (~2.04m wide)
    fallMargin: 1.08,
    landingHalfW: 2.75,
    archRise: 2.6, // graceful upward curve over the chasm
    exitX: 65.4,
  },
  // Balrog emerges from the blazing far archway at the north end of the vaulted hall
  balrogSpawn: { x: 0, z: -124 },
  balrogStopX: 27.2, // stops at the near edge of the bridge, roaring in flame
  spawn: { x: 0, z: -0.6, yaw: 0 },
};

export const DEEP_TIMING = {
  surroundDuration: 1.7,
  fleeDuration: 2.3,
  redLightLead: 2.1, // you see the red light & hear giant footsteps before the Balrog fully emerges
  footstepInterval: 1.45,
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

/** Floor elevation y at (x, z) across the descending tunnel, vaulted hall, and arched bridge. */
export function deepFloorY(x, z, D = DEEP) {
  if (z > D.tunnel.zEnd) {
    const d = Math.max(0, -z);
    return d === 0 ? 0 : Math.max(D.hall.y, -d * D.tunnel.slope);
  }
  const B = D.bridge;
  if (x >= B.spanStart && x <= B.spanEnd) {
    const u = (x - B.spanStart) / (B.spanEnd - B.spanStart);
    return D.hall.y + Math.sin(u * Math.PI) * B.archRise;
  }
  return D.hall.y;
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

/** Solid wall & pillar collision for Deep Moria. Note: bridge sides are NOT walled (you can fall off!). */
export function deepBlocked(x, z, r = DEEP_RADIUS, D = DEEP) {
  const T = D.tunnel, H = D.hall, B = D.bridge, A = D.chasmArch;
  // Back cap at secret door entry
  if (z > T.zStart - r) return true;
  // Zone 1: descending tunnel
  if (z > T.zEnd + r * 0.5) {
    return Math.abs(x) > T.halfW - r;
  }
  // Zone 3: east of hall wall (chasm archway, approach, bridge, far landing)
  if (x > H.halfW - r) {
    // Passing through the archway / approach ledge (x: 19..25): walls narrow toward the bridge
    if (x <= B.spanStart) {
      const u = Math.max(0, Math.min(1, (x - A.x) / (B.spanStart - A.x)));
      const hw = A.halfW * (1 - u) + (B.halfW + 0.35) * u;
      return Math.abs(z - B.z) > hw - r * 0.5;
    }
    // On the bridge span itself: NO side walls! (Falling is checked separately via isOffBridge)
    if (x < B.spanEnd) return false;
    // Far landing beyond the bridge
    if (x > B.landingEnd - r) return true;
    return Math.abs(z - B.z) > B.landingHalfW - r;
  }
  // Zone 2: Enormous vaulted hall
  if (x < -H.halfW + r) return true;
  if (z < H.zEnd + r) return true;
  // South wall of hall (z = -56) except the tunnel opening
  if (z > H.zStart - r && Math.abs(x) > T.halfW - r * 0.5) return true;
  // East wall of hall (x = +19) is handled above when x > H.halfW - r, except if z is outside chasmArch
  // Check pillars
  for (const p of D.pillars) {
    if (Math.hypot(x - p.x, z - p.z) < p.r + r) return true;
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

/** Create a fresh Deep Moria escape state. */
export function createDeepState(seed = 7, { lostBug = null } = {}) {
  const r = rng(seed);
  const goblins = [];
  // 7 tunnel pursuers spawning just behind you so the chase begins immediately
  for (let i = 0; i < 7; i++) {
    goblins.push({
      id: i + 1,
      x: (r() - 0.5) * 2.1,
      z: 0.9 + i * 1.35,
      y: 0,
      speed: 3.35 + r() * 0.45, // comfortably slower than player walk (4.4) / sprint (5.8)
      skin: Math.floor(r() * 3),
      stab: r() < 0.5 ? 'dagger' : 'club',
      state: 'chase', // 'chase' | 'surround' | 'bolt' | 'climb'
      knocked: 0, knockMax: 0, kx: 0, kz: 0, flung: false, spin: 0,
      cool: 0.8 + r() * 0.6, lunge: 0,
      pillar: null, climbAngle: 0, climbSpeed: 6.5 + r() * 3.0, climbMax: 16 + r() * 9,
      ringAngle: (i / 14) * Math.PI * 2,
      zone: 'tunnel',
    });
  }
  // 7 hall goblins lurking between the towering pillars
  const hallSpawns = [
    [-9.5, -68], [9.5, -70], [-10, -82], [10, -84], [-8.5, -100], [8.5, -102], [0, -112],
  ];
  for (let i = 0; i < hallSpawns.length; i++) {
    const [gx, gz] = hallSpawns[i];
    goblins.push({
      id: 8 + i,
      x: gx, z: gz, y: HALL_Y,
      speed: 3.45 + r() * 0.45,
      skin: Math.floor(r() * 3),
      stab: r() < 0.5 ? 'dagger' : 'club',
      state: 'chase',
      knocked: 0, knockMax: 0, kx: 0, kz: 0, flung: false, spin: 0,
      cool: 1.0 + r() * 0.5, lunge: 0,
      pillar: null, climbAngle: 0, climbSpeed: 6.8 + r() * 3.2, climbMax: 17 + r() * 9,
      ringAngle: ((7 + i) / 14) * Math.PI * 2,
      zone: 'hall',
    });
  }
  return {
    phase: 'tunnel', // 'tunnel' | 'hall' | 'surrounded' | 'flee' | 'balrog' | 'escaped' | 'fell' | 'caught'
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
    balrog: {
      redLight: 0, // 0..1 intensity of crimson glow
      visible: false,
      x: DEEP.balrogSpawn.x,
      z: DEEP.balrogSpawn.z,
      y: HALL_Y,
      yaw: 0,
      stride: 0,
      nextStep: 0.4,
      atBridge: false,
    },
    nextShriek: 1.1,
    events: [],
    r,
  };
}

function emit(s, type, data) { s.events.push(data === undefined ? type : { type, ...data }); }

/** Pickaxe swing in Deep Moria: knocks chasing goblins back so you're never cornered unfairly. */
export function swingDeepGoblins(s, px, pz, yaw) {
  if (s.phase === 'escaped' || s.phase === 'fell' || s.phase === 'caught') return 0;
  let n = 0;
  for (const g of s.goblins) {
    if (g.state === 'climb' || g.state === 'bolt') continue;
    const { dist, facing } = facingTo(px, pz, yaw, g.x, g.z);
    if (dist <= 2.9 && (facing >= 0.25 || dist <= 1.1) && g.knocked <= 0) {
      const d = dist || 1;
      g.knocked = g.knockMax = 1.2;
      g.kx = ((g.x - px) / d) * 8.0;
      g.kz = ((g.z - pz) / d) * 8.0;
      g.flung = true;
      g.spin = (s.r() - 0.5) * 2;
      g.cool = Math.max(g.cool, 1.4);
      n++;
    }
  }
  if (n) emit(s, 'bonk');
  return n;
}

/** Advance Deep Moria simulation by dt seconds. */
export function stepDeep(s, dt, px, pz) {
  if (s.phase === 'escaped' || s.phase === 'fell' || s.phase === 'caught') return s;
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
  if (s.phase === 'tunnel' && pz <= DEEP.tunnel.zEnd + 1.5) {
    s.phase = 'hall';
    s.phaseT = 0;
    emit(s, 'enter-hall');
  }

  if ((s.phase === 'hall' || s.phase === 'tunnel') && !s.bug.found) {
    const bd = Math.hypot(px - s.bug.x, pz - s.bug.z);
    if (bd <= 2.5) {
      s.bug.found = true;
      s.phase = 'surrounded';
      s.phaseT = 0;
      emit(s, 'bug-found');
      // Pull nearby goblins into an encircling ring around the player
      let idx = 0;
      for (const g of s.goblins) {
        g.state = 'surround';
        g.knocked = 0;
        const ang = (idx++ / s.goblins.length) * Math.PI * 2;
        g.ringAngle = ang;
        // Bring far-behind tunnel goblins up into the hall so the encirclement feels real
        if (Math.hypot(g.x - px, g.z - pz) > 15) {
          g.x = Math.max(-16, Math.min(16, px + Math.cos(ang) * 11));
          g.z = Math.max(-122, Math.min(-59, pz + Math.sin(ang) * 11));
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
    // Subtle early red glow starts creeping in near end of flee
    const u = Math.min(1, s.phaseT / DEEP_TIMING.fleeDuration);
    s.balrog.redLight = Math.max(s.balrog.redLight, u * 0.25);
    if (s.phaseT >= DEEP_TIMING.fleeDuration) {
      s.phase = 'balrog';
      s.phaseT = 0;
      s.balrog.nextStep = 0.2;
      emit(s, 'balrog-light');
    }
  }

  // Periodic goblin shrieks while chasing or fleeing
  if ((s.phase === 'tunnel' || s.phase === 'hall' || s.phase === 'surrounded' || s.phase === 'flee') && s.t >= s.nextShriek) {
    s.nextShriek = s.t + (s.phase === 'flee' ? 0.55 : 1.7 + s.r() * 1.4);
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
      // Hall goblins wait until the player enters the hall
      if (g.zone === 'hall' && s.phase === 'tunnel') continue;
      // Don't chase onto the bridge once Balrog is out
      const dx = px - g.x, dz = pz - g.z, d = Math.hypot(dx, dz) || 1;
      if (d > 0.95) {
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
      const tx = px + Math.cos(g.ringAngle) * 4.4;
      const tz = pz + Math.sin(g.ringAngle) * 4.4;
      const dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz) || 1;
      const step = Math.min(d, 7.0 * dt);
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
        const sp = 9.5 * dt;
        g.x += (dx / d) * Math.min(d, sp);
        g.z += (dz / d) * Math.min(d, sp);
      }
      g.y = deepFloorY(g.x, g.z);
    } else if (g.state === 'climb') {
      // Crawl vertically up the towering stone pillars into the dark vaulted ceiling!
      const top = HALL_Y + g.climbMax;
      if (g.y < top) {
        g.y = Math.min(top, g.y + g.climbSpeed * dt);
        g.climbAngle += dt * 0.65 * (g.id % 2 ? 1 : -1); // spiraling slightly around the carved pillar
        const p = g.pillar;
        g.x = p.x + Math.cos(g.climbAngle) * (p.r + 0.14);
        g.z = p.z + Math.sin(g.climbAngle) * (p.r + 0.14);
      }
    }
  }

  // Step Balrog
  if (s.phase === 'balrog') {
    const B = s.balrog;
    // Ramp crimson red light first
    B.redLight = Math.min(1, 0.25 + (s.phaseT / DEEP_TIMING.redLightLead) * 0.85);
    // Giant slow footsteps with camera shake!
    B.nextStep -= dt;
    if (B.nextStep <= 0) {
      B.nextStep = DEEP_TIMING.footstepInterval;
      emit(s, 'balrog-step', { dist: Math.hypot(px - B.x, pz - B.z) });
    }
    if (!B.visible && s.phaseT >= DEEP_TIMING.redLightLead) {
      B.visible = true;
      emit(s, 'balrog-emerge');
    }
    if (B.visible) {
      B.stride += dt;
      // Path: stride slowly south down the center aisle to z=-96, then turn east toward the Bridge edge!
      let tx, tz;
      if (B.z < DEEP.bridge.z - 1.5 && px < 14) {
        // Track player in the hall while moving down the center aisle
        tx = Math.max(-5, Math.min(5, px * 0.55));
        tz = Math.min(DEEP.bridge.z, pz);
      } else {
        // Head straight for the bridge archway and near edge of the Bridge of Khazad-dûm
        tx = Math.min(DEEP.balrogStopX, Math.max(B.x, px));
        tz = DEEP.bridge.z;
      }
      const dx = tx - B.x, dz = tz - B.z, d = Math.hypot(dx, dz);
      if (d > 0.25) {
        const sp = (B.x > 16 ? 3.15 : 2.75) * dt; // slow, menacing, towering pursuit
        B.x += (dx / d) * Math.min(d, sp);
        B.z += (dz / d) * Math.min(d, sp);
        B.yaw = Math.atan2(dx, dz);
      } else if (B.x >= DEEP.balrogStopX - 0.6 && !B.atBridge) {
        B.atBridge = true;
        emit(s, 'balrog-roar');
      }
      B.y = deepFloorY(B.x, B.z);
      // Caught by the Balrog if you linger right in front of it
      if (Math.hypot(px - B.x, pz - B.z) < 3.3 && px < DEEP.bridge.spanStart + 2.5) {
        s.phase = 'caught';
        s.phaseT = 0;
        emit(s, 'balrog-caught');
      }
    }
  }

  return s;
}

/** Subtitle line for the bottom of the screen during the Deep Moria escape. */
export function deepLine(s) {
  if (!s) return '';
  if (s.phase === 'tunnel') return s.t < 3.4 ? 'YOU LASH A GLOWING STONE TO YOUR PICKAXE.' : s.t < 7.5 ? 'THE SECRET PASSAGE SLOPES DEEP INTO THE DARK.' : '';
  if (s.phase === 'hall') {
    if (s.phaseT < 3.5) return 'AN ENORMOUS VAULTED HALL OPENS BEFORE YOU.';
    return s.bug.info?.name ? `FIND ${String(s.bug.info.name).toUpperCase()} IN THE HALL!` : 'FIND YOUR LOST BUG IN THE HALL!';
  }
  if (s.phase === 'surrounded') {
    const nm = s.bug.info?.name ? String(s.bug.info.name).toUpperCase() : 'YOUR BUG';
    return `YOU FOUND ${nm}! — THE GOBLINS SURROUND YOU.`;
  }
  if (s.phase === 'flee') return 'THE GOBLINS ARE SCATTERING UP THE PILLARS...';
  if (s.phase === 'balrog') {
    if (!s.balrog.visible) return 'GIANT FOOTSTEPS SHAKE THE STONE. A RED LIGHT BURNS AHEAD.';
    if (s.px < DEEP.bridge.approachStart - 1) return 'A BALROG! RUN EAST TO THE BRIDGE!';
    if (s.px < DEEP.bridge.spanEnd) return 'CROSS THE BRIDGE! DO NOT LOOK DOWN!';
    return 'THE EXIT IS RIGHT AHEAD!';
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
  caughtTitle: 'SHADOW AND FLAME',
  caughtLine: 'The Balrog overtook you before you reached the bridge. You wake up outside the Doors in Shaft 7 — your lost bug is still down there waiting.',
  backButton: '[ RETURN TO SHAFT 7 ]',
};
