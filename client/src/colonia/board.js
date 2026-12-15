// Three.js Orthographic 3D board stage: 4x4 chunked terrain diffing, instanced soft fog clouds,
// per-unit & per-city diffing, death ghosts / fog fades, smart picking, and zero-rerender projection.

import * as THREE from 'three';
import { PICK, dist, isSieged, maxHp } from '../../../server/colonia/rules.js';
import {
  CHUNK_SIZE, CLOUD_GEO, COLORS, MAT_CLOUD, MAT_SOLID, MAT_WATER,
  buildBasePedestal, buildChunkMeshes, buildCityGroup, buildTileFrameGeometry,
  chunkSignature, cityName, citySignature, hash2, markerTransform, playerColor, tileFrameY, unitStandTransform,
} from './meshes3d.js';
import { buildUnitGroup, garrisonScale } from './units3d.js';

export { COLORS, playerColor };

export const DEFAULT_YAW = Math.PI / 4;

export function cameraPanDelta(dx, dy, viewHalfH, height, yaw = DEFAULT_YAW) {
  const worldPerPx = (viewHalfH * 2) / Math.max(1, height);
  return [
    (-dx * Math.sin(yaw) - dy * Math.cos(yaw) * 1.15) * worldPerPx,
    (dx * Math.cos(yaw) - dy * Math.sin(yaw) * 1.15) * worldPerPx,
  ];
}

const KEY_TO_BASE_DELTA = {
  left: [-1, 0],
  arrowleft: [-1, 0],
  a: [-1, 0],
  right: [1, 0],
  arrowright: [1, 0],
  d: [1, 0],
  up: [0, -1],
  arrowup: [0, -1],
  w: [0, -1],
  down: [0, 1],
  arrowdown: [0, 1],
  s: [0, 1],
};

export function screenDirToGridDelta(dirKey, yaw = DEFAULT_YAW) {
  const base = KEY_TO_BASE_DELTA[String(dirKey || '').toLowerCase()];
  if (!base) return null;
  let [dx, dy] = base;
  const q = ((Math.round((yaw - DEFAULT_YAW) / (Math.PI / 2)) % 4) + 4) % 4;
  for (let i = 0; i < q; i++) [dx, dy] = [-dy, dx];
  return [dx || 0, dy || 0];
}

// ---------------------------------------------------------------- event timeline
const QUIET = new Set(['end', 'left', 'peace_offer', 'peace_respond', 'peace_break']);
const ease = (p) => p * p * (3 - 2 * p);
const mix = (a, b, p) => a + (b - a) * p;

function eventDur(e) {
  if (e.k === 'move') return Math.min(560, Math.max(220, (e.path?.length || 1) * 135));
  if (e.k === 'attack') return 580;
  if (e.k === 'ruin' && e.explorerPath?.length > 1) return 1100;
  if (e.k === 'research') return e.opened?.length ? 360 : 120;
  return 340;
}

// A rival's go plays slower, with a beat before each action for the camera to get there first.
const RIVAL_PACE = 2, RIVAL_LEAD = 450;

export function makeTimeline(events, slow = () => false) {
  let at = 0;
  const slots = (events || [])
    .filter((e) => !QUIET.has(e.k))
    .map((e) => {
      const lead = slow(e) ? RIVAL_LEAD : 0;
      const s = { e, at: at + lead, lead, dur: eventDur(e) * (lead ? RIVAL_PACE : 1) };
      at += lead + s.dur;
      return s;
    });
  return { slots, end: at };
}

function evaluateTimeline(tl, t, isCalm = false, game = null, seats = null) {
  const pos = new Map();
  const unborn = new Set();
  const dead = new Map();
  const marks = [];
  const opening = new Map();
  const rings = [];
  const shots = [];
  const blasts = [];
  const bursts = [];
  let shake = 0;

  const hold = (id, x, y) => { if (!pos.has(id)) pos.set(id, { x, y }); };

  for (const s of tl.slots) {
    const e = s.e;
    const p = (t - s.at) / s.dur;
    const now = p >= 0 && p < 1;
    const later = p < 0;

    if (e.k === 'move') {
      if ((now || later) && e.opened) {
        const op = later ? 0 : p;
        for (const [ox, oy] of e.opened) opening.set(`${ox},${oy}`, op);
      }
      if (e.toFog && e.id !== undefined) dead.set(e.id, { type: e.type, owner: e.p, x: e.x, y: e.y, s, walking: true, fromFog: !!e.fromFog });
      if (now) {
        const pts = [[e.fx, e.fy], ...(e.path || [[e.x, e.y]])];
        const segs = Math.max(1, pts.length - 1);
        const idx = Math.min(segs - 1, Math.floor(p * segs));
        const sp = p * segs - idx;
        const a = pts[idx];
        const b = pts[idx + 1] || a;
        const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
        const alpha = (e.fromFog && p < 0.35 ? p / 0.35 : 1) * (e.toFog && p > 0.65 ? Math.max(0, 1 - (p - 0.65) / 0.35) : 1);
        pos.set(e.id, {
          x: mix(a[0], b[0], ease(sp)),
          y: mix(a[1], b[1], ease(sp)),
          hop: isCalm ? 0 : Math.sin(Math.PI * sp) * 0.32,
          yaw,
          alpha,
        });
      } else if (later) {
        hold(e.id, e.fx, e.fy);
      }
    }

    if (e.k === 'attack') {
      const hasFx = e.fx !== undefined && e.fy !== undefined;
      const hasTo = e.x !== undefined && e.y !== undefined;
      if (e.killed && hasTo && e.foeId !== undefined) dead.set(e.foeId, { type: e.foeType, owner: e.foe, x: e.x, y: e.y, s });
      if (e.died && hasFx && e.id !== undefined) dead.set(e.id, { type: e.type, owner: e.p, x: e.fx, y: e.fy, s });
      for (const sp of e.splash || []) if (sp.killed) dead.set(sp.id, { type: sp.type, owner: sp.owner, x: sp.x, y: sp.y, s });
      if (later) {
        if (hasFx && e.id !== undefined) hold(e.id, e.fx, e.fy);
        if (hasTo && e.foeId !== undefined) hold(e.foeId, e.x, e.y);
      }
      if (now) {
        const sx0 = hasFx ? e.fx : (hasTo ? e.x - 1 : 0);
        const sy0 = hasFx ? e.fy : (hasTo ? e.y - 1 : 0);
        const tx0 = hasTo ? e.x : sx0 + 1;
        const ty0 = hasTo ? e.y : sy0 + 1;
        const range = dist(sx0, sy0, tx0, ty0);
        const yaw = Math.atan2(tx0 - sx0, ty0 - sy0);

        if (range > 1 || e.fromFog || e.toFog) {
          if (hasFx && e.id !== undefined) pos.set(e.id, { x: sx0, y: sy0, yaw });
          const bomb = e.type === 'bomber';
          const hitAt = bomb ? 0.4 : 0.32;
          if (p < hitAt) {
            if (hasFx && hasTo) {
              const q = p / hitAt;
              shots.push({
                x: mix(sx0, tx0, q),
                y: mix(sy0, ty0, q),
                arc: isCalm ? 0.2 : Math.sin(Math.PI * q) * (bomb ? 1.1 : 0.52),
                kind: bomb ? 'bomb' : 'spit',
              });
            }
          } else if (bomb && p < 0.72 && hasTo) {
            const bp = (p - hitAt) / 0.32;
            blasts.push({ x: tx0, y: ty0, p: bp });
            if (!isCalm) shake = Math.sin(bp * 28) * (1 - bp) * 0.14;
          } else if (!bomb && p < 0.56 && hasTo) {
            rings.push({ x: tx0, y: ty0, p: (p - hitAt) / 0.24, color: 0x9cf55b });
          }
          if (hasTo && e.foeId !== undefined) {
            pos.set(e.foeId, {
              x: tx0 + (!isCalm && p > hitAt && p < 0.65 ? Math.sin(p * 60) * 0.07 : 0),
              y: ty0,
              yaw: yaw + Math.PI,
            });
          }
        } else {
          let q = 0;
          if (p < 0.32) q = isCalm ? 0.2 : 0.44 * ease(p / 0.32);
          else if (p < 0.44) {
            q = isCalm ? 0.2 : 0.44;
            rings.push({ x: tx0, y: ty0, p: (p - 0.32) / 0.12, color: 0xffffff });
          } else {
            q = e.took ? 0.44 + 0.56 * ease((p - 0.44) / 0.56) : (isCalm ? 0.2 : 0.44) * (1 - ease((p - 0.44) / 0.36));
          }
          if (e.id !== undefined) pos.set(e.id, { x: mix(sx0, tx0, q), y: mix(sy0, ty0, q), yaw });
          let dq = 0;
          if (e.back && !e.killed && p > 0.5 && p < 0.78 && !isCalm) dq = 0.28 * Math.sin((Math.PI * (p - 0.5)) / 0.28);
          if (e.foeId !== undefined) {
            pos.set(e.foeId, {
              x: mix(tx0, sx0, dq) + (!isCalm && p > 0.34 && p < 0.52 ? Math.sin(p * 65) * 0.06 : 0),
              y: mix(ty0, sy0, dq),
              yaw: yaw + Math.PI,
            });
          }
        }
        if (p > 0.36 && hasTo) marks.push({ text: `-${e.dmg}`, x: tx0, y: ty0, p: (p - 0.36) / 0.64, color: '#ff5a4a' });
        if (p > 0.42 && e.parasiteSugar && hasFx) marks.push({ text: `+${e.parasiteSugar} 🍬`, x: sx0, y: sy0, p: (p - 0.42) / 0.58, color: '#fde047' });
        if (p > 0.45 && e.fedMound) {
          marks.push({ text: `+${e.fedMound.pop}`, x: e.fedMound.mx, y: e.fedMound.my, p: (p - 0.45) / 0.55, color: '#b8ff7a' });
          if (e.fedMound.grew) rings.push({ x: e.fedMound.mx, y: e.fedMound.my, p: (p - 0.45) / 0.55, color: 0xfde047 });
        }
        if (p > 0.38) {
          for (const sp of e.splash || []) {
            marks.push({ text: `-${sp.dmg}`, x: sp.x, y: sp.y, p: (p - 0.38) / 0.62, color: '#ffb23a' });
            if (p > 0.55 && sp.killed) bursts.push({ x: sp.x, y: sp.y, p: (p - 0.55) / 0.45, color: playerColor(game, sp.owner, seats) });
          }
        }
        if (p > 0.54 && e.back && hasFx) marks.push({ text: `-${e.back}`, x: sx0, y: sy0, p: (p - 0.54) / 0.46, color: '#ffb23a' });
        if (p > 0.55 && e.killed && hasTo) bursts.push({ x: tx0, y: ty0, p: (p - 0.55) / 0.45, color: playerColor(game, e.foe, seats) });
        if (p > 0.55 && e.died && hasFx) bursts.push({ x: sx0, y: sy0, p: (p - 0.55) / 0.45, color: playerColor(game, e.p, seats) });
      }
    }

    if (e.k === 'heal' && now) {
      rings.push({ x: e.x, y: e.y, p, color: 0x5be36b });
      const isSteezeHeal = game.players?.[e.p]?.tribe === 'steeze';
      marks.push({ text: isSteezeHeal ? `Cap's crooked +${e.hp}` : `+${e.hp} hp`, x: e.x, y: e.y, p, color: '#8eff9c' });
    }
    if (e.k === 'link' && now) {
      rings.push({ x: e.x, y: e.y, p, color: 0xffd23a });
      if (e.cx !== undefined) rings.push({ x: e.cx, y: e.cy, p, color: 0xffd23a });
      marks.push({ text: 'Linked +1', x: e.x, y: e.y, p, color: '#ffd23a' });
    }
    if ((e.k === 'train' || e.choice === 'giant') && e.id !== undefined) {
      if (later) unborn.add(e.id);
      if (now) rings.push({ x: e.x, y: e.y, p, color: new THREE.Color(playerColor(game, e.p, seats)).getHex() });
    }
    if (e.k === 'pick' && now) marks.push({ text: PICK[e.choice]?.name || e.choice, x: e.x, y: e.y, p, color: '#fff36b' });
    if (e.k === 'ruin') {
      if ((now || later) && e.opened) {
        const op = later ? 0 : p;
        for (const [ox, oy] of e.opened) opening.set(`${ox},${oy}`, op);
      }
      if (now) {
        rings.push({ x: e.x, y: e.y, p, color: 0xfde047 });
        marks.push({ text: e.note || (e.reward === 'sugar' ? '+10 sugar' : e.reward === 'tech' ? 'A tech!' : 'Relic!'), x: e.x, y: e.y, p, color: '#fff36b' });
        if (e.explorerPath?.length > 1) {
          const pts = e.explorerPath;
          const segs = pts.length - 1;
          const idx = Math.min(segs - 1, Math.floor(p * segs));
          const sp = p * segs - idx;
          shots.push({
            x: mix(pts[idx][0], pts[idx + 1][0], ease(sp)),
            y: mix(pts[idx][1], pts[idx + 1][1], ease(sp)),
            arc: 0.45 + Math.sin(p * Math.PI * 6) * 0.12,
            kind: 'explorer',
          });
        }
      }
    }
    if (e.k === 'research' && e.opened) {
      for (const [ox, oy] of e.opened) opening.set(`${ox},${oy}`, later ? 0 : p);
    }
    if (e.k === 'collect' && now) {
      rings.push({ x: e.x, y: e.y, p, color: 0xfbbf24 });
      marks.push({ text: `+${e.sugar || 8} sugar`, x: e.x, y: e.y, p, color: '#fde047' });
    }
    if (e.k === 'infiltrate' && now) {
      rings.push({ x: e.x, y: e.y, p, color: 0xef4444 });
      marks.push({ text: `Riot! +${e.loot || 1} 🍬`, x: e.x, y: e.y, p, color: '#fca5a5' });
    }
    if (e.k === 'convert' && now) {
      rings.push({ x: e.x, y: e.y, p, color: 0xa855f7 });
      marks.push({ text: 'Converted!', x: e.x, y: e.y, p, color: '#e9d5ff' });
    }
    if (e.k === 'disband' && now) {
      rings.push({ x: e.x, y: e.y, p, color: 0xfacc15 });
      marks.push({ text: `+${e.sugar || 1} 🍬`, x: e.x, y: e.y, p, color: '#fde047' });
    }
    if (e.k === 'clear_forest' && now) {
      rings.push({ x: e.x, y: e.y, p, color: 0xd97706 });
      marks.push({ text: '+1 🍬', x: e.x, y: e.y, p, color: '#fde047' });
    }
    if (e.k === 'burn_forest' && now) {
      rings.push({ x: e.x, y: e.y, p, color: 0xf97316 });
      if (e.mx !== undefined) marks.push({ text: '+1 food', x: e.mx, y: e.my, p, color: '#b8ff7a' });
    }
    if (e.k === 'grow_forest' && now) {
      rings.push({ x: e.x, y: e.y, p, color: 0x22c55e });
      marks.push({ text: 'Woods +1', x: e.x, y: e.y, p, color: '#86efac' });
    }
    if (e.k === 'destroy' && now) {
      rings.push({ x: e.x, y: e.y, p, color: 0xf87171 });
      marks.push({ text: 'Torn down', x: e.x, y: e.y, p, color: '#fca5a5' });
    }
    if (e.k === 'embassy' && now) {
      rings.push({ x: e.x, y: e.y, p, color: 0xfacc15 });
      marks.push({ text: 'Embassy!', x: e.x, y: e.y, p, color: '#fde68a' });
    }
    if (e.k === 'road' && now) rings.push({ x: e.x, y: e.y, p, color: 0xe2c58f });
    if (e.vet && p > 0.6 && now && e.x !== undefined) marks.push({ text: '★ Veteran', x: e.x, y: e.y, p: (p - 0.6) / 0.4, color: '#ffd23a' });
    if (e.k === 'capture' && now) {
      rings.push({ x: e.x, y: e.y, p, color: new THREE.Color(playerColor(game, e.p, seats)).getHex() });
      marks.push({ text: 'Taken!', x: e.x, y: e.y, p, color: '#ffffff' });
    }
    if (e.k === 'clear' && now) {
      rings.push({ x: e.x, y: e.y, p, color: 0xd97706 });
      marks.push({ text: 'Cleared!', x: e.x, y: e.y, p, color: '#fde68a' });
    }
    if ((e.k === 'gather' || e.k === 'build') && now) {
      if (e.opened && e.k === 'build') {
        for (const [ox, oy] of e.opened) opening.set(`${ox},${oy}`, p);
      }
      rings.push({ x: e.x, y: e.y, p, color: 0xffffff });
      if (e.pop) marks.push({ text: `+${e.pop}`, x: e.mx, y: e.my, p, color: '#b8ff7a' });
      if (e.grew) {
        rings.push({ x: e.mx, y: e.my, p, color: 0xfde047 });
        if (p > 0.2) marks.push({ text: `⬆ Level ${e.level}!`, x: e.mx, y: e.my, p: (p - 0.2) / 0.8, color: '#fde047' });
      }
    }
    if (e.k === 'build' && later && e.opened) {
      for (const [ox, oy] of e.opened) opening.set(`${ox},${oy}`, 0);
    }
  }

  const ghosts = [];
  for (const [id, d] of dead) {
    const p = (t - d.s.at) / d.s.dur;
    if (p >= 1 || (d.walking && d.fromFog && p < 0)) continue;
    const mv = pos.get(id);
    ghosts.push({
      id,
      type: d.type,
      owner: d.owner,
      walking: !!d.walking,
      ...(mv || d),
      alpha: p < 0 ? 1 : d.walking ? (mv?.alpha ?? 1) : (p > 0.55 ? Math.max(0, 1 - (p - 0.55) / 0.45) : 1),
    });
  }

  return { pos, unborn, ghosts, marks, opening, rings, shots, blasts, bursts, shake };
}

function disposeGroup(group) {
  group.traverse((o) => {
    if (o.isMesh && o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
    if (o.isSprite && o.material && !o.material.userData?.shared) o.material.dispose();
  });
}

const GROUND_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export function createBoardStage(hostEl, { onTap, onHover, onCancelSelect, onProject, onError } = {}) {
  const isCanvas = hostEl?.tagName === 'CANVAS';
  const canvas = isCanvas ? hostEl : document.createElement('canvas');
  if (!isCanvas && hostEl) {
    canvas.className = 'co-canvas';
    canvas.setAttribute('data-test', 'colonia-canvas');
    hostEl.prepend(canvas);
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    if (!isCanvas) canvas.remove();
    onError?.(e?.message || 'WebGL is unavailable on this device.');
    return {
      setState() {},
      setAnim() {},
      setCursor() {},
      setHover() {},
      setProjectHandler() {},
      panToTile() {},
      ensureTileVisible() {},
      zoomBy() {},
      rotateStep() {},
      rotateBy() {},
      resetYaw() {},
      getYaw() { return DEFAULT_YAW; },
      dispose() {},
    };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const stageMats = {
    solid: MAT_SOLID.clone(),
    water: MAT_WATER.clone(),
    cloud: MAT_CLOUD.clone(),
  };

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 140);

  const hemi = new THREE.HemisphereLight(0xd9f2ff, 0x263142, 1.15);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff4dd, 1.48);
  sun.position.set(14, 22, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 55;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const rim = new THREE.DirectionalLight(0x8ec5ff, 0.35);
  rim.position.set(-12, 9, -12);
  scene.add(rim);

  const terrainGroup = new THREE.Group();
  const cityGroup = new THREE.Group();
  const cloudGroup = new THREE.Group();
  const markerGroup = new THREE.Group();
  const pickTargetGroup = new THREE.Group();
  const unitGroup = new THREE.Group();
  const ghostGroup = new THREE.Group();
  const fxGroup = new THREE.Group();
  scene.add(terrainGroup, cityGroup, markerGroup, pickTargetGroup, unitGroup, ghostGroup, cloudGroup, fxGroup);

  const ringGeo = new THREE.RingGeometry(0.30, 0.42, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const hitOuterGeo = new THREE.RingGeometry(0.28, 0.46, 24);
  hitOuterGeo.rotateX(-Math.PI / 2);
  const moveOuterGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.024, 20);
  const moveMidGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.028, 20);
  const movePipGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.034, 14);
  const stepGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.024, 12);
  const pickDiscGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.08, 16);
  const selGeo = buildTileFrameGeometry({ outer: 0.495, band: 0.062, height: 0.036 });
  const curGeo = buildTileFrameGeometry({ outer: 0.495, band: 0.052, height: 0.032, cornerLen: 0.22 });
  const terrGeo = buildTileFrameGeometry({ outer: 0.485, band: 0.034, height: 0.022, cornerLen: 0.15 });
  const torusGeo = new THREE.TorusGeometry(0.45, 0.055, 8, 24);
  torusGeo.rotateX(Math.PI / 2);
  const orbGeo = new THREE.IcosahedronGeometry(0.12, 1);
  const cubeGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);

  const matSel = new THREE.MeshBasicMaterial({ color: 0xfff36b, side: THREE.DoubleSide });
  const matSelXray = new THREE.MeshBasicMaterial({ color: 0xfff36b, side: THREE.DoubleSide, transparent: true, opacity: 0.42, depthTest: false, depthWrite: false });
  const matCur = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
  const matCurXray = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, side: THREE.DoubleSide, transparent: true, opacity: 0.35, depthTest: false, depthWrite: false });
  const matHover = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, side: THREE.DoubleSide, transparent: true, opacity: 0.78 });
  const matHoverXray = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, side: THREE.DoubleSide, transparent: true, opacity: 0.3, depthTest: false, depthWrite: false });
  const matMoveDark = new THREE.MeshBasicMaterial({ color: 0x0b1324, transparent: true, opacity: 0.92 });
  const matMove = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.96 });
  const matMoveHot = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
  const matMoveWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const matMoveXray = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78, depthTest: false, depthWrite: false });
  const matHitDark = new THREE.MeshBasicMaterial({ color: 0x1e070b, side: THREE.DoubleSide, transparent: true, opacity: 0.86, depthTest: false, depthWrite: false });
  const matHit = new THREE.MeshBasicMaterial({ color: 0xff3b5c, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
  const matAim = new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
  const matPick = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const matTerr = COLORS.map((c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, transparent: true, opacity: 0.45 }));

  let projectCb = onProject || null;
  let game = null;
  let seats = [];
  let hero = null;
  let sel = null;
  let aim = null;
  let cursor = null;
  let hoverTile = null;
  let moves = [];
  let hits = [];
  let me = -1;
  let myTurn = false;
  let readyIds = new Set();
  let anim = null;
  let isCalm = false;

  let pedestalMesh = null;
  let boardSize = 0;
  const chunkMap = new Map();
  const cityMap = new Map();
  const unitMap = new Map();
  const ghostMap = new Map();
  let cloudInst = null;
  const dummy = new THREE.Object3D();

  const ORBIT_R = 24 * Math.SQRT2;
  const CAM_Y = 24 * 0.92;
  let targetX = 0;
  let targetZ = 0;
  let goalX = 0;
  let goalZ = 0;
  let camYaw = DEFAULT_YAW;
  let goalYaw = DEFAULT_YAW;
  let viewHalfH = 3.6;
  let goalHalfH = 3.6;
  let width = 800;
  let height = 600;
  let dirty = true;
  let disposed = false;
  let rafId = 0;

  const zoomLimits = () => ({ min: 2.2, max: Math.max(6.0, (game?.size || 15) * 0.65) });

  function requestRender() {
    dirty = true;
    if (!disposed && !rafId) rafId = requestAnimationFrame(tick);
  }

  function clampPan(gx, gz) {
    const lim = game ? (game.size - 1) / 2 + 0.5 : 7;
    return [Math.max(-lim, Math.min(lim, gx)), Math.max(-lim, Math.min(lim, gz))];
  }

  function updateCamera(shake = 0) {
    const aspect = Math.max(0.3, width / Math.max(1, height));
    camera.left = -viewHalfH * aspect;
    camera.right = viewHalfH * aspect;
    camera.top = viewHalfH;
    camera.bottom = -viewHalfH;
    camera.updateProjectionMatrix();
    camera.position.set(
      targetX + Math.cos(camYaw) * ORBIT_R + shake,
      CAM_Y,
      targetZ + Math.sin(camYaw) * ORBIT_R - shake * 0.5,
    );
    camera.lookAt(targetX + shake, 0, targetZ - shake * 0.5);
    camera.updateMatrixWorld();
    sun.position.set(Math.cos(camYaw - 0.165) * 17.2, 22, Math.sin(camYaw - 0.165) * 17.2);
    rim.position.set(Math.cos(camYaw + Math.PI) * 17, 9, Math.sin(camYaw + Math.PI) * 17);
  }

  function resize() {
    if (disposed) return;
    const rect = canvas.parentElement?.getBoundingClientRect() || canvas.getBoundingClientRect();
    width = Math.max(100, Math.round(rect.width));
    height = Math.max(100, Math.round(rect.height));
    renderer.setSize(width, height, false);
    requestRender();
  }

  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  if (ro && canvas.parentElement) ro.observe(canvas.parentElement);
  window.addEventListener('resize', resize);
  resize();

  function syncHighlights() {
    while (markerGroup.children.length) markerGroup.remove(markerGroup.children[0]);
    while (pickTargetGroup.children.length) pickTargetGroup.remove(pickTargetGroup.children[0]);
    if (!game) return;
    const S = game.size;
    const half = (S - 1) / 2;

    const addFrame = (tx, ty, geo, mat, xrayMat, yOff = 0, order = 10) => {
      const t = game.tiles[ty * S + tx];
      const y = tileFrameY(t) + yOff;
      const base = new THREE.Mesh(geo, mat);
      base.position.set(tx - half, y, ty - half);
      markerGroup.add(base);
      if (xrayMat) {
        const xray = new THREE.Mesh(geo, xrayMat);
        xray.position.set(tx - half, y, ty - half);
        xray.renderOrder = order;
        markerGroup.add(xray);
      }
    };

    if (sel) {
      const st = game.tiles[sel.y * S + sel.x];
      const sm = st?.m !== undefined ? game.mounds[st.m] : null;
      if (sm && sm.owner === me && hits.length === 0) {
        const tm = matTerr[me % matTerr.length];
        for (let i = 0; i < game.tiles.length; i++) {
          const ot = game.tiles[i];
          if (!ot || ot.own !== st.m) continue;
          const ox = i % S;
          const oy = Math.floor(i / S);
          if (ox === sel.x && oy === sel.y) continue;
          addFrame(ox, oy, terrGeo, tm, null, 0.004, 8);
        }
      }
    }

    if (hoverTile && (!sel || hoverTile.x !== sel.x || hoverTile.y !== sel.y) && game.tiles[hoverTile.y * S + hoverTile.x]) {
      addFrame(hoverTile.x, hoverTile.y, curGeo, matHover, matHoverXray, 0.004, 9);
    }
    if (cursor) {
      addFrame(cursor.x, cursor.y, curGeo, matCur, matCurXray, 0.008, 10);
    }
    if (sel) {
      addFrame(sel.x, sel.y, selGeo, matSel, matSelXray, 0.002, 11);
    }

    const hoveredMove = hoverTile ? moves.find((mv) => mv.x === hoverTile.x && mv.y === hoverTile.y) : null;
    if (hoveredMove?.path?.length > 1) {
      for (let i = 0; i < hoveredMove.path.length - 1; i++) {
        const [px, py] = hoveredMove.path[i];
        const idx = py * S + px;
        const t = game.tiles[idx];
        const m = t?.m !== undefined ? game.mounds[t.m] : null;
        const tr = markerTransform(t, m, idx);
        const pip = new THREE.Mesh(stepGeo, matMoveXray);
        pip.position.set(px - half + tr.ox, tr.oy, py - half + tr.oz);
        pip.renderOrder = 11;
        markerGroup.add(pip);
      }
    }

    for (const mv of moves) {
      const idx = mv.y * S + mv.x;
      const t = game.tiles[idx];
      const m = t?.m !== undefined ? game.mounds[t.m] : null;
      const tr = markerTransform(t, m, idx);
      const wx = mv.x - half + tr.ox;
      const wz = mv.y - half + tr.oz;
      const isHovered = !!(hoverTile && hoverTile.x === mv.x && hoverTile.y === mv.y);

      const dark = new THREE.Mesh(moveOuterGeo, matMoveDark);
      dark.position.set(wx, tr.oy, wz);
      markerGroup.add(dark);

      const ring = new THREE.Mesh(moveMidGeo, isHovered ? matMoveHot : matMove);
      ring.position.set(wx, tr.oy + 0.004, wz);
      markerGroup.add(ring);

      const pip = new THREE.Mesh(movePipGeo, matMoveWhite);
      pip.position.set(wx, tr.oy + 0.008, wz);
      markerGroup.add(pip);

      const xray = new THREE.Mesh(moveMidGeo, matMoveXray);
      xray.position.set(wx, tr.oy + 0.006, wz);
      xray.renderOrder = 12;
      markerGroup.add(xray);

      const hitDisc = new THREE.Mesh(pickDiscGeo, matPick);
      hitDisc.position.set(wx, tr.oy + 0.02, wz);
      hitDisc.userData = { tx: mv.x, ty: mv.y };
      pickTargetGroup.add(hitDisc);
    }

    for (const h of hits) {
      const aimed = (aim && aim.x === h.x && aim.y === h.y) || (hoverTile && hoverTile.x === h.x && hoverTile.y === h.y);
      const idx = h.y * S + h.x;
      const t = game.tiles[idx];
      const m = t?.m !== undefined ? game.mounds[t.m] : null;
      const foe = game.units.find((u) => u.x === h.x && u.y === h.y);
      const st = unitStandTransform(t, m, idx, !!foe?.raft);
      const wx = h.x - half + st.ox;
      const wy = st.oy + 0.03;
      const wz = h.y - half + st.oz;

      const back = new THREE.Mesh(hitOuterGeo, matHitDark);
      back.position.set(wx, wy, wz);
      back.scale.setScalar(aimed ? 1.15 : 1);
      back.renderOrder = 13;
      markerGroup.add(back);

      const r = new THREE.Mesh(ringGeo, aimed ? matAim : matHit);
      r.position.set(wx, wy + 0.005, wz);
      r.scale.setScalar(aimed ? 1.15 : 1);
      r.renderOrder = 14;
      markerGroup.add(r);

      const hitDisc = new THREE.Mesh(pickDiscGeo, matPick);
      hitDisc.position.set(wx, wy + 0.04, wz);
      hitDisc.userData = { tx: h.x, ty: h.y };
      pickTargetGroup.add(hitDisc);
    }
  }

  function syncTerrainChunks() {
    if (!game) return;
    const S = game.size;
    const half = (S - 1) / 2;
    const nChunks = Math.ceil(S / CHUNK_SIZE);

    if (boardSize !== S) {
      boardSize = S;
      if (pedestalMesh) {
        terrainGroup.remove(pedestalMesh);
        pedestalMesh.geometry.dispose();
      }
      pedestalMesh = buildBasePedestal(S, stageMats);
      terrainGroup.add(pedestalMesh);

      for (const ch of chunkMap.values()) {
        if (ch.solid) { terrainGroup.remove(ch.solid); ch.solid.geometry.dispose(); }
        if (ch.water) { terrainGroup.remove(ch.water); ch.water.geometry.dispose(); }
      }
      chunkMap.clear();

      if (cloudInst) cloudGroup.remove(cloudInst);
      cloudInst = new THREE.InstancedMesh(CLOUD_GEO, stageMats.cloud, S * S);
      cloudInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      cloudInst.receiveShadow = true;
      cloudGroup.add(cloudInst);

      const r = S * 0.78;
      sun.shadow.camera.left = -r;
      sun.shadow.camera.right = r;
      sun.shadow.camera.top = r;
      sun.shadow.camera.bottom = -r;
      sun.shadow.camera.far = Math.max(65, S * 2.6);
      sun.shadow.camera.updateProjectionMatrix();
    }

    for (let cy = 0; cy < nChunks; cy++) {
      for (let cx = 0; cx < nChunks; cx++) {
        const key = `${cx},${cy}`;
        const sig = chunkSignature(game, cx, cy);
        const cur = chunkMap.get(key);
        if (cur && cur.sig === sig) continue;
        if (cur) {
          if (cur.solid) { terrainGroup.remove(cur.solid); cur.solid.geometry.dispose(); }
          if (cur.water) { terrainGroup.remove(cur.water); cur.water.geometry.dispose(); }
        }
        const built = buildChunkMeshes(game, cx, cy, stageMats);
        if (built.solidMesh) terrainGroup.add(built.solidMesh);
        if (built.waterMesh) terrainGroup.add(built.waterMesh);
        chunkMap.set(key, { sig, solid: built.solidMesh, water: built.waterMesh });
      }
    }

    // Diff cities by mound index
    const seenMounds = new Set();
    for (let mi = 0; mi < game.mounds.length; mi++) {
      const m = game.mounds[mi];
      if (!m) continue;
      const tile = game.tiles[m.y * S + m.x];
      if (!tile) continue;
      seenMounds.add(mi);
      const ownerCol = m.owner >= 0 ? playerColor(game, m.owner, seats) : '';
      const sig = citySignature(m, tile, ownerCol);
      const cur = cityMap.get(mi);
      if (cur && cur.sig === sig) continue;
      if (cur) {
        cityGroup.remove(cur.group);
        disposeGroup(cur.group);
      }
      const grp = buildCityGroup(m, tile.c || 'ants', m.owner, stageMats, ownerCol || null);
      grp.position.set(m.x - half, 0, m.y - half);
      cityGroup.add(grp);
      cityMap.set(mi, { sig, group: grp });
    }
    for (const [mi, entry] of cityMap) {
      if (!seenMounds.has(mi)) {
        cityGroup.remove(entry.group);
        disposeGroup(entry.group);
        cityMap.delete(mi);
      }
    }
  }

  function syncUnits() {
    if (!game) return;
    const liveIds = new Set();
    for (const u of game.units) {
      liveIds.add(u.id);
      const ownerTribe = game.players[u.owner]?.tribe || 'ants';
      const seat = seats[u.owner];
      const uHero = u.owner === me ? hero : seat?.hero || null;
      const isWarship = !!(u.warship || (game.players[u.owner]?.techs || []).includes('warship'));
      const isRammer = !!(u.rammer || (game.players[u.owner]?.techs || []).includes('ramming'));
      const hPal = Array.isArray(uHero?.pal) ? uHero.pal.join(',') : '';
      const hShiny = uHero?.shiny ?? uHero?.style?.shiny ? 1 : 0;
      const hHat = uHero?.bughat ?? uHero?.style?.bughat ?? '';
      const hVar = uHero?.variety ?? uHero?.style?.variety;
      const hVarKey = hVar ? `${hVar.hue || 0},${hVar.tone || 0},${hVar.morph || ''}` : '';
      const styleTag = u.type === 'giant' && uHero ? `${uHero.sp || ''}:${hPal}:${hShiny}:${hHat}:${hVarKey}` : '';
      const uColor = playerColor(game, u.owner, seats);
      const uAlt = !!(game.players[u.owner]?.altColor || seats[u.owner]?.altColor);
      const sig = `${u.type}|${ownerTribe}|${u.owner}|${uColor}|${uAlt ? 1 : 0}|${u.vet ? 1 : 0}|${u.raft ? 1 : 0}|${isRammer ? 1 : 0}|${isWarship ? 1 : 0}|${styleTag}`;

      let entry = unitMap.get(u.id);
      if (!entry || entry.sig !== sig) {
        if (entry) {
          unitGroup.remove(entry.group);
          if (entry.fadeMat) entry.fadeMat.dispose();
          disposeGroup(entry.group);
        }
        const grp = buildUnitGroup({
          type: u.type,
          tribe: ownerTribe,
          owner: u.owner,
          color: uColor,
          altColor: uAlt,
          vet: !!u.vet,
          raft: !!u.raft,
          rammer: isRammer,
          warship: isWarship,
          hero: uHero,
          solidMat: stageMats.solid,
        });
        grp.userData = { unitId: u.id, tx: u.x, ty: u.y };
        unitGroup.add(grp);
        const geo = grp.children[0]?.geometry;
        if (geo && !geo.boundingBox) geo.computeBoundingBox();
        entry = { sig, group: grp, fadeMat: null, top: geo?.boundingBox?.max.y ?? 0.45, gs: geo ? garrisonScale(geo) : 1 };
        unitMap.set(u.id, entry);
      }
    }

    for (const [id, entry] of unitMap) {
      if (!liveIds.has(id)) {
        unitGroup.remove(entry.group);
        if (entry.fadeMat) entry.fadeMat.dispose();
        disposeGroup(entry.group);
        unitMap.delete(id);
      }
    }
  }

  function setGroupAlpha(entry, alpha) {
    const a = Math.max(0, Math.min(1, alpha ?? 1));
    if (a >= 0.99) {
      entry.group.traverse((o) => {
        if (o.isMesh && o.material !== stageMats.solid) o.material = stageMats.solid;
      });
      return;
    }
    if (!entry.fadeMat) {
      entry.fadeMat = stageMats.solid.clone();
      entry.fadeMat.transparent = true;
    }
    entry.fadeMat.opacity = a;
    entry.group.traverse((o) => {
      if (o.isMesh) o.material = entry.fadeMat;
    });
  }

  function projectToScreen(wx, wy, wz) {
    const v = new THREE.Vector3(wx, wy, wz);
    v.project(camera);
    return {
      x: (v.x * 0.5 + 0.5) * width,
      y: (-v.y * 0.5 + 0.5) * height,
      inView: v.x >= -1.25 && v.x <= 1.25 && v.y >= -1.25 && v.y <= 1.25,
    };
  }

  function renderFrame() {
    if (disposed || !game) return;
    const S = game.size;
    const half = (S - 1) / 2;

    const yawDiff = Math.atan2(Math.sin(goalYaw - camYaw), Math.cos(goalYaw - camYaw));
    const camMoving = Math.abs(targetX - goalX) > 0.004 || Math.abs(targetZ - goalZ) > 0.004 || Math.abs(viewHalfH - goalHalfH) > 0.004 || Math.abs(yawDiff) > 0.002;
    if (camMoving) {
      targetX += (goalX - targetX) * 0.22;
      targetZ += (goalZ - targetZ) * 0.22;
      viewHalfH += (goalHalfH - viewHalfH) * 0.22;
      camYaw += yawDiff * 0.22;
    }

    const sc = anim ? evaluateTimeline(anim.tl, anim.t, isCalm, game, seats) : null;
    updateCamera(sc?.shake || 0);

    // Update InstancedMesh fog clouds in one GPU buffer update
    if (cloudInst) {
      for (let i = 0; i < S * S; i++) {
        const x = i % S;
        const y = Math.floor(i / S);
        const tile = game.tiles[i];
        let s = tile ? 0 : 1;
        const openP = sc?.opening.get(`${x},${y}`);
        if (openP !== undefined) s = openP < 0.62 ? 1 : Math.max(0, 1 - (openP - 0.62) / 0.38);
        if (s <= 0.02) {
          dummy.scale.setScalar(0.0001);
          dummy.position.set(x - half, -10, y - half);
        } else {
          dummy.position.set(x - half, 0.14 + (1 - s) * 0.12, y - half);
          dummy.rotation.set(0, hash2(x, y, 17) * Math.PI * 2, 0);
          dummy.scale.setScalar(s);
        }
        dummy.updateMatrix();
        cloudInst.setMatrixAt(i, dummy.matrix);
      }
      cloudInst.instanceMatrix.needsUpdate = true;
    }

    while (fxGroup.children.length) {
      const c = fxGroup.children[0];
      fxGroup.remove(c);
      if (c.material) c.material.dispose();
    }

    // Position live units & project overlays
    const unitScreen = [];
    for (const u of game.units) {
      const entry = unitMap.get(u.id);
      if (!entry) continue;
      if (sc?.unborn.has(u.id)) {
        entry.group.visible = false;
        continue;
      }
      entry.group.visible = true;
      const mv = sc?.pos.get(u.id);
      const ux = mv ? mv.x : u.x;
      const uy = mv ? mv.y : u.y;
      const rIdx = Math.round(uy) * S + Math.round(ux);
      const tile = game.tiles[rIdx];
      const mound = tile?.m !== undefined ? game.mounds[tile.m] : null;
      const { ox, oy, oz } = unitStandTransform(tile, mound, rIdx, !!u.raft);
      const hop = mv?.hop || 0;
      const wx = ux - half + ox;
      const wz = uy - half + oz;
      entry.group.position.set(wx, oy + hop, wz);
      const k = mound ? entry.gs : 1;
      entry.group.scale.setScalar(k);
      if (mv?.yaw !== undefined) entry.group.rotation.y = mv.yaw;
      else if (u.dir) entry.group.rotation.y = u.dir > 0 ? 0.3 : -0.3;
      entry.group.userData.tx = Math.round(ux);
      entry.group.userData.ty = Math.round(uy);
      setGroupAlpha(entry, mv?.alpha ?? (u.cloaked && u.owner === me ? 0.68 : 1));

      const pt = projectToScreen(wx, oy + hop + entry.top * k + 0.03, wz);
      if (pt.inView) {
        // the badge sits just inside whichever corner of the bug's tile is furthest right on screen
        const cy = oy + hop + entry.top * k * 0.75, tx = ux - half, tz = uy - half;
        let corner = null;
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const c = projectToScreen(tx + sx * 0.36, cy, tz + sz * 0.36);
          if (!corner || c.x > corner.x) corner = c;
        }
        const mHp = maxHp(u);
        const hot = hits.some((h) => h.x === u.x && h.y === u.y);
        const aimed = !!(aim && aim.x === u.x && aim.y === u.y);
        unitScreen.push({
          id: u.id,
          type: u.type,
          owner: u.owner,
          color: playerColor(game, u.owner, seats),
          hp: u.hp,
          maxHp: mHp,
          hurt: u.hp < mHp,
          ready: !anim && myTurn && u.owner === me && readyIds.has(u.id),
          vet: !!u.vet,
          x: pt.x,
          y: pt.y,
          bx: corner.x - pt.x,
          by: corner.y - pt.y,
          bs: Math.round(Math.max(28, Math.min(56, (corner.x - pt.x) * 0.95))), // badge grows with zoom
          hot,
          aimed,
        });
      }
    }

    // Sync dying or vanishing-into-fog unit ghosts
    const activeGhosts = new Set();
    for (const g of sc?.ghosts || []) {
      if (g.walking && game.units.some((u) => u.id === g.id)) continue;
      activeGhosts.add(g.id);
      let entry = ghostMap.get(g.id);
      if (!entry) {
        const tribe = game.players[g.owner]?.tribe || 'ants';
        const gCol = playerColor(game, g.owner, seats);
        const gAlt = !!(game.players[g.owner]?.altColor || seats[g.owner]?.altColor);
        const grp = buildUnitGroup({ type: g.type, tribe, owner: g.owner, color: gCol, altColor: gAlt, solidMat: stageMats.solid });
        ghostGroup.add(grp);
        entry = { group: grp, fadeMat: null };
        ghostMap.set(g.id, entry);
      }
      const rIdx = Math.round(g.y) * S + Math.round(g.x);
      const tile = game.tiles[rIdx];
      const mound = tile?.m !== undefined ? game.mounds[tile.m] : null;
      const { ox, oy, oz } = unitStandTransform(tile, mound, rIdx, false);
      entry.group.position.set(g.x - half + ox, oy + (g.walking ? (g.hop || 0) : -(1 - g.alpha) * 0.14), g.y - half + oz);
      if (g.yaw !== undefined) entry.group.rotation.y = g.yaw;
      entry.group.rotation.z = g.walking ? 0 : (1 - g.alpha) * 1.15;
      setGroupAlpha(entry, g.alpha);
    }
    for (const [id, entry] of ghostMap) {
      if (!activeGhosts.has(id)) {
        ghostGroup.remove(entry.group);
        if (entry.fadeMat) entry.fadeMat.dispose();
        disposeGroup(entry.group);
        ghostMap.delete(id);
      }
    }

    // Add transient shots, blasts, rings, bursts
    if (sc) {
      for (const s of sc.shots) {
        const mesh = new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ color: s.kind === 'bomb' ? 0x1e293b : s.kind === 'explorer' ? 0xfde047 : 0xa3e635 }));
        mesh.position.set(s.x - half, 0.25 + s.arc, s.y - half);
        mesh.scale.setScalar(s.kind === 'bomb' ? 1.15 : s.kind === 'explorer' ? 0.95 : 0.85);
        fxGroup.add(mesh);
      }
      for (const b of sc.blasts) {
        const ring = new THREE.Mesh(torusGeo, new THREE.MeshBasicMaterial({ color: 0xff7b00, transparent: true, opacity: 1 - b.p }));
        ring.position.set(b.x - half, 0.08, b.y - half);
        ring.scale.setScalar(0.35 + b.p * 2.2);
        fxGroup.add(ring);
      }
      for (const r of sc.rings) {
        const ring = new THREE.Mesh(torusGeo, new THREE.MeshBasicMaterial({ color: r.color, transparent: true, opacity: 1 - r.p }));
        ring.position.set(r.x - half, 0.06, r.y - half);
        ring.scale.setScalar(0.4 + r.p * 1.15);
        fxGroup.add(ring);
      }
      for (const bu of sc.bursts) {
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 + bu.p;
          const cube = new THREE.Mesh(cubeGeo, new THREE.MeshBasicMaterial({ color: bu.color, transparent: true, opacity: 1 - bu.p }));
          cube.position.set(bu.x - half + Math.cos(a) * bu.p * 0.45, 0.2 + Math.sin(bu.p * Math.PI) * 0.35, bu.y - half + Math.sin(a) * bu.p * 0.45);
          cube.rotation.set(bu.p * 4, k, bu.p * 3);
          fxGroup.add(cube);
        }
      }
    }

    renderer.render(scene, camera);

    if (projectCb) {
      const cityScreen = [];
      const tagOffX = Math.cos(camYaw) * 0.36;
      const tagOffZ = Math.sin(camYaw) * 0.36;
      for (let mi = 0; mi < game.mounds.length; mi++) {
        const m = game.mounds[mi];
        if (!m) continue;
        const tile = game.tiles[m.y * S + m.x];
        if (!tile) continue;
        const pt = projectToScreen(m.x - half + tagOffX, -0.04, m.y - half + tagOffZ);
        if (!pt.inView) continue;
        cityScreen.push({
          idx: mi,
          name: cityName(game.nameSeed || 1, m.x, m.y, tile.c || 'ants', m.cap >= 0),
          level: m.level || 1,
          pop: Math.max(0, m.pop || 0),
          cap: m.cap >= 0,
          isMineCap: m.cap >= 0 && m.owner === me,
          connected: !!m.connected,
          embassies: m.embassies || [],
          rioting: !!m.rioting,
          owner: m.owner,
          color: playerColor(game, m.owner, seats),
          sieged: isSieged(game, m),
          hasPick: !!(m.owner === me && m.picks?.length),
          x: pt.x,
          y: pt.y,
        });
      }

      const markScreen = (sc?.marks || []).map((mk) => {
        const pt = projectToScreen(mk.x - half, 0.65 + mk.p * 0.55, mk.y - half);
        return { text: mk.text, color: mk.color, p: mk.p, x: pt.x, y: pt.y };
      });

      let aimScreen = null;
      if (aim) {
        const pt = projectToScreen(aim.x - half, 0.92, aim.y - half);
        aimScreen = { x: pt.x, y: pt.y, tx: aim.x, ty: aim.y };
      }

      projectCb({ cities: cityScreen, units: unitScreen, marks: markScreen, aim: aimScreen, yaw: camYaw });
    }

    dirty = camMoving || !!anim;
  }

  function tick() {
    rafId = 0;
    if (disposed) return;
    if (dirty) renderFrame();
    if (dirty && !disposed) rafId = requestAnimationFrame(tick);
  }
  requestRender();

  const raycaster = new THREE.Raycaster();
  const hitVec = new THREE.Vector3();

  function pickTile(clientX, clientY) {
    if (!game) return null;
    const S = game.size;
    const half = (S - 1) / 2;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);

    // Intersect invisible action hit discs first so mountain-top move bullseyes & attack rings are always tappable
    if (pickTargetGroup.children.length > 0) {
      const mHits = raycaster.intersectObjects(pickTargetGroup.children, false);
      if (mHits.length && mHits[0].object?.userData?.tx !== undefined) {
        return { x: mHits[0].object.userData.tx, y: mHits[0].object.userData.ty };
      }
    }

    // Intersect actual 3D terrain chunks first so mountains/walls hit accurately
    let terrainTile = null;
    const tHits = raycaster.intersectObjects(terrainGroup.children, true);
    if (tHits.length) {
      const p = tHits[0].point;
      const tx = Math.round(p.x + half);
      const ty = Math.round(p.z + half);
      if (tx >= 0 && ty >= 0 && tx < S && ty < S) terrainTile = { x: tx, y: ty };
    } else if (raycaster.ray.intersectPlane(GROUND_PLANE, hitVec)) {
      const tx = Math.round(hitVec.x + half);
      const ty = Math.round(hitVec.z + half);
      if (tx >= 0 && ty >= 0 && tx < S && ty < S) terrainTile = { x: tx, y: ty };
    }

    // If terrain tile under cursor is a move or attack target, keep it so tall foreground units cannot steal taps
    if (terrainTile && (moves.some((m) => m.x === terrainTile.x && m.y === terrainTile.y) || hits.some((h) => h.x === terrainTile.x && h.y === terrainTile.y))) {
      return terrainTile;
    }

    const uHits = raycaster.intersectObjects(unitGroup.children, true);
    if (uHits.length) {
      let obj = uHits[0].object;
      while (obj && obj.parent !== unitGroup) obj = obj.parent;
      if (obj?.userData?.tx !== undefined) return { x: obj.userData.tx, y: obj.userData.ty };
    }

    return terrainTile;
  }

  const activePtrs = new Map();
  let dragMoved = 0;
  let lastDrag = null;
  let dragMode = 'pan';
  let pinchDist = null;
  let pinchAngle = null;
  let twistAccum = 0;
  let multiTouch = false;

  const panByScreen = (dx, dy) => {
    const [wx, wz] = cameraPanDelta(dx, dy, viewHalfH, height, camYaw);
    const [cx, cz] = clampPan(goalX + wx, goalZ + wz);
    goalX = cx;
    goalZ = cz;
    targetX = cx;
    targetZ = cz;
    requestRender();
  };

  const onContextMenu = (e) => e.preventDefault();

  const onDown = (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    activePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePtrs.size === 1 && !multiTouch) {
      dragMoved = 0;
      dragMode = (e.button === 2 || e.shiftKey || e.altKey) ? 'rotate' : 'pan';
      lastDrag = { x: e.clientX, y: e.clientY };
      pinchDist = null;
      pinchAngle = null;
      twistAccum = 0;
    } else if (activePtrs.size >= 2) {
      multiTouch = true;
      const [a, b] = [...activePtrs.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      pinchAngle = Math.atan2(b.y - a.y, b.x - a.x);
      twistAccum = 0;
      lastDrag = null;
    }
  };

  const onMove = (e) => {
    if (activePtrs.has(e.pointerId)) {
      activePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePtrs.size >= 2 && pinchDist != null) {
        const [a, b] = [...activePtrs.values()];
        const nd = Math.hypot(a.x - b.x, a.y - b.y);
        const na = Math.atan2(b.y - a.y, b.x - a.x);
        if (nd > 5) {
          const { min, max } = zoomLimits();
          goalHalfH = Math.max(min, Math.min(max, goalHalfH * (pinchDist / nd)));
          viewHalfH = goalHalfH;
          pinchDist = nd;
          requestRender();
        }
        if (pinchAngle != null) {
          const da = Math.atan2(Math.sin(na - pinchAngle), Math.cos(na - pinchAngle));
          twistAccum += da;
          pinchAngle = na;
          if (Math.abs(twistAccum) > 0.07) {
            goalYaw += da;
            camYaw = goalYaw;
            requestRender();
          }
        }
        return;
      }
      if (!multiTouch && lastDrag) {
        const dx = e.clientX - lastDrag.x;
        const dy = e.clientY - lastDrag.y;
        dragMoved += Math.hypot(dx, dy);
        lastDrag = { x: e.clientX, y: e.clientY };
        if (dragMoved > 5) {
          if (dragMode === 'rotate') {
            goalYaw += dx * 0.0085;
            camYaw = goalYaw;
            requestRender();
          } else {
            panByScreen(dx, dy);
          }
        }
      }
      return;
    }
    if (e.pointerType === 'mouse' && onHover) {
      onHover(pickTile(e.clientX, e.clientY));
    }
  };

  const onUp = (e) => {
    activePtrs.delete(e.pointerId);
    if (activePtrs.size < 2) {
      pinchDist = null;
      pinchAngle = null;
    }
    if (!multiTouch && dragMoved < 8) {
      if (e.button === 2 && e.pointerType === 'mouse') {
        onCancelSelect?.();
      } else if (e.button === 0 || e.pointerType !== 'mouse') {
        const t = pickTile(e.clientX, e.clientY);
        if (t && onTap) onTap(t);
      }
    }
    if (activePtrs.size === 0) {
      lastDrag = null;
      multiTouch = false;
    }
  };

  const onCancel = (e) => {
    activePtrs.delete(e.pointerId);
    if (activePtrs.size < 2) {
      pinchDist = null;
      pinchAngle = null;
    }
    if (activePtrs.size === 0) {
      lastDrag = null;
      multiTouch = false;
    }
  };

  const onLeave = (e) => {
    if (e.pointerType === 'mouse' && activePtrs.size === 0) onHover?.(null);
  };

  const onWheel = (e) => {
    e.preventDefault();
    const { min, max } = zoomLimits();
    goalHalfH = Math.max(min, Math.min(max, goalHalfH * (e.deltaY > 0 ? 1.1 : 0.91)));
    requestRender();
  };

  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  return {
    setState(next) {
      const prevGame = game;
      game = next.game;
      seats = next.seats || [];
      hero = next.hero || null;
      sel = next.sel || null;
      aim = next.aim || null;
      moves = next.moves || [];
      hits = next.hits || [];
      me = next.me ?? -1;
      myTurn = !!next.myTurn;
      readyIds = next.readyIds || new Set();
      anim = next.anim || null;
      isCalm = !!next.calm;

      for (let i = 0; i < matTerr.length; i++) matTerr[i].color.set(playerColor(game, i, seats));

      if (game !== prevGame || boardSize !== game?.size) syncTerrainChunks();
      syncUnits();
      syncHighlights();
      requestRender();
    },
    setAnim(nextAnim) {
      anim = nextAnim;
      requestRender();
    },
    setCursor(nextCursor) {
      cursor = nextCursor;
      syncHighlights();
      requestRender();
    },
    setHover(nextHover) {
      if (hoverTile?.x === nextHover?.x && hoverTile?.y === nextHover?.y) return;
      hoverTile = nextHover || null;
      syncHighlights();
      requestRender();
    },
    setProjectHandler(fn) {
      projectCb = fn;
      requestRender();
    },
    panToTile(tx, ty, snap = false) {
      if (!game) return;
      const half = (game.size - 1) / 2;
      const [cx, cz] = clampPan(tx - half, ty - half);
      goalX = cx;
      goalZ = cz;
      if (snap || isCalm) {
        targetX = goalX;
        targetZ = goalZ;
      }
      requestRender();
    },
    ensureTileVisible(tx, ty, bottomInsetPx = 0) {
      if (!game) return;
      const half = (game.size - 1) / 2;
      const pt = projectToScreen(tx - half, 0, ty - half);
      const topLim = 95;
      const botLim = Math.max(topLim + 60, height - bottomInsetPx);
      const marginX = Math.min(90, width * 0.14);
      if (pt.x >= marginX && pt.x <= width - marginX && pt.y >= topLim && pt.y <= botLim) return;

      // Bias camera center downward in rotated screen-space so tile shifts upward above drawer
      const worldOffsetY = ((bottomInsetPx * 0.42) / Math.max(1, height)) * viewHalfH * 2;
      const [cx, cz] = clampPan(
        tx - half + worldOffsetY * Math.cos(goalYaw),
        ty - half + worldOffsetY * Math.sin(goalYaw),
      );
      goalX = cx;
      goalZ = cz;
      if (isCalm) {
        targetX = goalX;
        targetZ = goalZ;
      }
      requestRender();
    },
    zoomBy(factor) {
      const { min, max } = zoomLimits();
      goalHalfH = Math.max(min, Math.min(max, goalHalfH * factor));
      requestRender();
    },
    rotateStep(steps = 1) {
      const q = Math.round((goalYaw - DEFAULT_YAW) / (Math.PI / 2)) + steps;
      goalYaw = DEFAULT_YAW + q * (Math.PI / 2);
      if (isCalm) camYaw = goalYaw;
      requestRender();
    },
    rotateBy(rad) {
      goalYaw += rad;
      camYaw = goalYaw;
      requestRender();
    },
    resetYaw() {
      goalYaw = DEFAULT_YAW;
      if (isCalm) camYaw = goalYaw;
      requestRender();
    },
    getYaw() {
      return goalYaw;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);

      for (const entry of unitMap.values()) {
        if (entry.fadeMat) entry.fadeMat.dispose();
        disposeGroup(entry.group);
      }
      unitMap.clear();
      for (const entry of ghostMap.values()) {
        if (entry.fadeMat) entry.fadeMat.dispose();
        disposeGroup(entry.group);
      }
      ghostMap.clear();
      for (const ch of chunkMap.values()) {
        if (ch.solid) ch.solid.geometry.dispose();
        if (ch.water) ch.water.geometry.dispose();
      }
      chunkMap.clear();
      for (const c of cityMap.values()) disposeGroup(c.group);
      cityMap.clear();
      while (fxGroup.children.length) {
        const c = fxGroup.children[0];
        fxGroup.remove(c);
        if (c.material) c.material.dispose();
      }
      if (cloudInst) cloudInst.dispose();
      if (pedestalMesh) pedestalMesh.geometry.dispose();

      stageMats.solid.dispose();
      stageMats.water.dispose();
      stageMats.cloud.dispose();
      ringGeo.dispose();
      hitOuterGeo.dispose();
      moveOuterGeo.dispose();
      moveMidGeo.dispose();
      movePipGeo.dispose();
      stepGeo.dispose();
      pickDiscGeo.dispose();
      selGeo.dispose();
      curGeo.dispose();
      terrGeo.dispose();
      torusGeo.dispose();
      orbGeo.dispose();
      cubeGeo.dispose();
      matSel.dispose();
      matSelXray.dispose();
      matCur.dispose();
      matCurXray.dispose();
      matHover.dispose();
      matHoverXray.dispose();
      matMoveDark.dispose();
      matMove.dispose();
      matMoveHot.dispose();
      matMoveWhite.dispose();
      matMoveXray.dispose();
      matHitDark.dispose();
      matHit.dispose();
      matAim.dispose();
      matPick.dispose();
      for (const m of matTerr) m.dispose();

      try {
        renderer.dispose();
        renderer.forceContextLoss?.();
      } catch { /* context already lost */ }
      if (!isCanvas) canvas.remove();
    },
  };
}
