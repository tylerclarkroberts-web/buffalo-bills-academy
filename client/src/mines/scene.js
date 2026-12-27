// three.js renderer for one Acid Mines shift: low-res first-person tunnels, headlamp, glowing pool, drips.
import * as THREE from 'three';
import { visibleInstances, supportGeometry, wallFaces } from './tunnel.js';
import { buildVisitor } from './visitorMesh.js';
import { GuideDefense } from './guideDefense.js';
import { rng, distFrom, pathSteps, geigerFacing, RUBBLE } from '../../../server/engine/maze.js';
import { lineOfSight } from './stalker.js';
import { buildFaun, trotFaun } from './faunMesh.js';
import { buildHeeshee, poseHeeshee } from './heesheeMesh.js';
import { wildRenderer, legendSparks } from './wildRenderer.js';
import { buildStick, poseStick } from './stickMesh.js';
import { buildSteeze } from './steezeMesh.js';
import { buildTamperer } from './tampererMesh.js';
import { buildGuideMesh } from './guideAppearance.js';
import { buildLifesizeGuide, lifesizePose, CLUTCH_SCALE } from './lifesizeGuide.js';
if (typeof window !== 'undefined') window.__poseStick = poseStick;
import { proximity } from './heeshee.js';
import { buildFind } from './finds.js';
import { BY_ID } from '../../../server/engine/creatures.js';
import { rarityOf } from '../../../server/engine/bug-types.js';
import { bugTexture, bugScale } from '../barn/sprite.js';
import { OtherMiners, buildMiner } from './miners.js';
import { danceStep } from './dance.js';
import { danceId } from '../../../server/engine/dances.js';
import { buildCrewMember, disposeCrewMember } from './crewMesh.js';
import { bufferSize, watchViewport } from './viewport.js';
import { buildMineHands, drawMineHands, resizeMineHands, stepMineHands, whackMineHands, setChimeraHands, chimeraLook, lungeMineHands } from './hands.js';
import { buildNpc, poseNpc, showSmokes, stumbleNpc } from './npcMesh.js';
import { buildMineEntrance } from './entrance.js';
import { WALK_SPEED, RUN_SPEED } from './controls.js';
import { wildAt } from '../../../server/engine/wild-roam.js';
import { placeMoriaDoor, hearsWord, MORIA_HEAR } from './moria.js';
import { buriedPatch, createHazard, disposeObject } from '../bunkmanji/hazards3d.js';
import { buildMoriaDoor, stepMoriaDoor } from './moriaDoor.js';

export const TILE = 2.2, WALL_H = 2.6, EYE = 1.35, RADIUS = 0.38, TURN = 2.3;
const BUG_GLOW = 1.6; // a bug billboard's own light at rest

// How each shaft looks, in elevator order (Shaft 7, Shaft 13): deeper is darker and blood-red.
// `rock` multiplies the grey speckle in the wall and floor textures. The acid stays green in Shaft 7 and turns red in Shaft 13. How far you
// can see is the caller's business (fogFar, lampReach): a headlamp changes that, never the colour of the rock.
// `acid` is the colour the shaft's acid leans toward: still acid-green, with something of the rock in it.
const LOOKS = [
  { bg: '#020402', ambient: '#3a5a2a', ambientI: 0.55, lamp: '#d9ffc2', rock: [1, 1.1, 0.9], rockBase: '#1b1f18', floorBase: '#10130e', ceil: '#7a8a70', beam: '#3b2f1d' },
  { bg: '#050101', ambient: '#571a1a', ambientI: 0.22, acid: '#ff4a2a', lamp: '#ffc4b0', rock: [1.5, 0.45, 0.45], rockBase: '#200d0d', floorBase: '#120707', ceil: '#7a4a4a', beam: '#1c1210' },
];

/** A shaft's own shade of acid: the usual green pulled part of the way toward the shaft's colour. */
function acidOf(look) {
  const to = look.acid && new THREE.Color(look.acid);
  return (hex) => { const c = new THREE.Color(hex); return to ? c.lerp(to, 0.4) : c; };
}
const plainAcid = acidOf({});

function canvasTex(w, h, draw, { repeat = [1, 1] } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function rockTexture(r, look, acid = plainAcid) {
  const [tr, tg, tb] = look.rock;
  return canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = look.rockBase; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const v = 18 + Math.floor(r() * 40); g.fillStyle = `rgb(${Math.round(v * tr)},${Math.round(v * tg)},${Math.round(v * tb)})`; g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1 + Math.floor(r() * 3), 1 + Math.floor(r() * 2)); }
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, Math.floor(r() * h), w, 1); }
    for (let i = 0; i < 4; i++) { // acid streaks
      const x = Math.floor(r() * w); let y = 0; g.globalAlpha = 0.55; g.fillStyle = `#${acid('#78ff3c').getHexString()}`;
      const len = 10 + r() * 40; for (; y < len; y++) g.fillRect(x + (r() < 0.1 ? 1 : 0), y, 1, 1);
      g.globalAlpha = 0.8; g.fillStyle = `#${acid('#aaff5a').getHexString()}`; g.fillRect(x - 1, y, 3, 2); g.globalAlpha = 1;
    }
  });
}
export function shaft7RockTexture(random) { return rockTexture(random, LOOKS[0]); }
function floorTexture(r, look) {
  const [tr, tg, tb] = look.rock;
  return canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = look.floorBase; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { const v = 12 + Math.floor(r() * 26); g.fillStyle = `rgb(${Math.round(v * tr)},${Math.round(v * tg)},${Math.round(v * tb)})`; g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2, 1); }
    g.fillStyle = 'rgba(30,40,24,.9)'; g.fillRect(28, 0, 2, h); g.fillRect(36, 0, 2, h); // rails
  });
}
function hazardTexture() {
  return canvasTex(64, 64, (g) => {
    g.fillStyle = '#0b0b06'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#e6ff00'; g.beginPath(); g.moveTo(32, 6); g.lineTo(60, 56); g.lineTo(4, 56); g.closePath(); g.fill();
    g.fillStyle = '#0b0b06'; g.beginPath(); g.moveTo(32, 16); g.lineTo(52, 51); g.lineTo(12, 51); g.closePath(); g.fill();
    g.fillStyle = '#e6ff00'; g.fillRect(30, 24, 4, 16); g.fillRect(30, 43, 4, 4);
  });
}
// v79: the plank nailed across a cave-in. Hand-painted, misspelled by nobody, ignored by everybody.
function caveSignTexture() {
  return canvasTex(128, 40, (g, w, h) => {
    g.fillStyle = '#5a3a1c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(30,16,6,.5)'; g.fillRect(0, 4 + i * 6 + (i % 2), w, 1); }
    g.fillStyle = '#2a1a0a'; g.fillRect(4, 18, 4, 4); g.fillRect(w - 8, 18, 4, 4);
    g.fillStyle = '#ff5a2a'; g.font = 'bold 22px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CAVE-IN', w / 2, h / 2 + 1);
  });
}
// The red door beside the lift. Whatever is behind it is still at work.
function doorTexture() {
  return canvasTex(64, 128, (g, w, h) => {
    g.fillStyle = '#b74d3b'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) { const v = Math.floor(Math.random() * 24); g.fillStyle = `rgb(${120 + v},${42 + v},${29 + v})`; g.fillRect(Math.floor(Math.random() * w), Math.floor(Math.random() * h), 2, 1); }
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(4, 40, w - 8, 2); g.fillRect(4, 86, w - 8, 2); // panel seams
    g.fillStyle = '#4a463d'; for (const y of [8, 36, 46, 82, 92, 120]) for (const x of [8, 22, 42, 56]) g.fillRect(x, y, 2, 2); // rivets
    g.fillStyle = '#3b3830'; g.fillRect(48, 60, 9, 4); // handle
    g.fillStyle = '#e4cba1'; g.font = 'bold 11px monospace'; g.fillText('HALL', 18, 62);
    g.fillStyle = 'rgba(80,40,10,.35)'; for (let i = 0; i < 6; i++) g.fillRect(Math.floor(Math.random() * w), 100 + Math.floor(Math.random() * 20), 1, 8); // rust runs
  });
}
function liftSignTexture() {
  return canvasTex(128, 40, (g, w, h) => {
    g.fillStyle = '#302b1d'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#9d8051'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4);
    g.fillStyle = '#f5e3b1'; g.font = 'bold 24px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SURFACE', w / 2, h / 2 + 1);
    g.fillStyle = '#14160f'; g.fillRect(5, 5, 4, 4); g.fillRect(w - 9, h - 9, 4, 4);
  });
}
function poolTexture(acid = plainAcid) {
  const lo = acid('#28c814'), hi = acid('#a0ff3c');
  return canvasTex(64, 64, (g, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = Math.sin(x * 0.4) + Math.sin(y * 0.33 + x * 0.1) + Math.sin((x + y) * 0.21);
      g.fillStyle = `#${lo.clone().lerp(hi, (v + 3) / 6).getHexString()}`; g.fillRect(x, y, 1, 1);
    }
  });
}

function disposeMeshes(root, textures = true) {
  const resources = new Set();
  root.traverse((o) => {
    if (o.isInstancedMesh) resources.add(o);
    if (o.geometry && !o.isSprite) resources.add(o.geometry);
    for (const material of [].concat(o.material || [])) {
      resources.add(material);
      if (textures && material.map) resources.add(material.map);
    }
  });
  for (const resource of resources) resource.dispose();
}

export class MineScene {
  constructor(canvas, maze, { onNear, onStep, stalker, bugGuide, faun, heeshee, tamperer, bonding = false, guards, localStart, reduceMotion = false, lowFlash = false, onDread, onEvent, fogFar = 17, lampReach = 11, depth = 0, ambient = 1, flicker = 0, lampPower = 1 } = {}) {
    this.flicker = flicker; this.lampPower = lampPower; this.lowFlash = lowFlash;
    this.maze = maze; this.onNear = onNear; this.onStep = onStep;
    this.stalker = stalker || null; this.bugGuide = bugGuide || null; this.faun = faun || null; this.heeshee = heeshee || null; this.tamperer = tamperer || null; this.tamperLook = 0; this.tamperRoll = 0; this.decoy = null; this.shake = 0; this.heesheeNear = 0; this.localStart = localStart ?? Date.now(); this.reduce = reduceMotion; this.onDread = onDread; this.onEvent = onEvent;
    const r = rng(maze.grid.length * 7919 + maze.pool.x * 31 + maze.pool.y);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(1);
    this.scale = 0.34; // render small, upscale with pixelated CSS for the CRT look
    this.scene = new THREE.Scene();
    this.wilds = new Map();
    this.npcs = new Map(); // the old-timers (setNpcs)
    const look = LOOKS[depth] || LOOKS[0], acid = this.acid = acidOf(look);
    this.scene.background = new THREE.Color(look.bg);
    this.scene.fog = new THREE.Fog(look.bg, 2.5, fogFar); // deeper shafts are darker; a headlamp pushes it back
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.05, 60);
    this.scene.add(this.camera);
    this.ambientLight = new THREE.AmbientLight(look.ambient, look.ambientI * ambient); this.scene.add(this.ambientLight);
    this.base = { fogNear: 2.5, fogFar, lampReach, ambient: this.ambientLight.intensity }; // what Horror Night darkens from
    this.lamp = new THREE.PointLight(look.lamp, 16 * lampPower, lampReach, 1.6);
    this.camera.add(this.lamp);

    const { grid, size } = maze;
    const wallMat = new THREE.MeshLambertMaterial({ map: rockTexture(r, look, acid) });
    this.wallMaterial = wallMat;
    // The Doors of Durin (moria.js): Shaft 7 only, on a rock face 10-20 seconds in. Their face drops its plain rock plane.
    const moriaAt = !depth ? placeMoriaDoor(maze) : null;
    const moriaFace = moriaAt && [(moriaAt.x + moriaAt.dx / 2) * TILE, (moriaAt.y + moriaAt.dy / 2) * TILE];
    const faces = wallFaces(grid, TILE, WALL_H).filter((m) => !moriaFace || Math.abs(m.elements[12] - moriaFace[0]) > 0.01 || Math.abs(m.elements[14] - moriaFace[1]) > 0.01);
    const walls = new THREE.InstancedMesh(new THREE.PlaneGeometry(TILE, WALL_H), wallMat, faces.length);
    faces.forEach((matrix, i) => walls.setMatrixAt(i, matrix));
    this.scene.add(walls);
    const batches = [];
    this.caveIns = [];
    for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) if (grid[y][x] === RUBBLE) this.caveIns.push(this.addCaveIn(x, y, grid, r, look, wallMat));
    const floorT = floorTexture(r, look); floorT.repeat.set(size, size);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(size * TILE, size * TILE), new THREE.MeshLambertMaterial({ map: floorT }));
    floor.rotation.x = -Math.PI / 2; floor.position.set((size - 1) * TILE / 2, 0, (size - 1) * TILE / 2); this.scene.add(floor);
    this.floor = floor;
    const ceilT = rockTexture(r, look, acid); ceilT.repeat.set(size, size);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(size * TILE, size * TILE), new THREE.MeshLambertMaterial({ map: ceilT, color: look.ceil }));
    ceil.rotation.x = Math.PI / 2; ceil.position.set(floor.position.x, WALL_H, floor.position.z); this.scene.add(ceil);

    // Support beams every few tiles of open corridor, and hazard signs on some walls.
    const supports = [];
    const hazMat = new THREE.MeshBasicMaterial({ map: hazardTexture(), transparent: false });
    for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
      if (grid[y][x]) continue;
      const horiz = !grid[y][x - 1] && !grid[y][x + 1] && grid[y - 1][x] && grid[y + 1][x];
      const vert = !grid[y - 1][x] && !grid[y + 1][x] && grid[y][x - 1] && grid[y][x + 1];
      const moriaTile = moriaAt && x === moriaAt.x && y === moriaAt.y;
      if ((horiz || vert) && r() < 0.45 && !moriaTile) {
        supports.push(new THREE.Matrix4().makeRotationY(horiz ? Math.PI / 2 : 0).setPosition(x * TILE, 0, y * TILE));
      }
      if (r() < 0.07) {
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => grid[y + dy][x + dx]);
        if (dirs.length) {
          const [dx, dy] = dirs[Math.floor(r() * dirs.length)];
          if (moriaTile && dx === moriaAt.dx && dy === moriaAt.dy) continue; // no hazard sign on the Doors
          const s = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), hazMat);
          s.position.set(x * TILE + dx * (TILE / 2 - 0.01), 1.5, y * TILE + dy * (TILE / 2 - 0.01));
          s.lookAt(x * TILE, 1.5, y * TILE); this.scene.add(s);
        }
      }
    }

    if (supports.length) {
      const beamMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(look.beam).multiplyScalar(2), vertexColors: true });
      batches.push(visibleInstances(this.scene, supportGeometry(), beamMat, supports));
    }

    // The acid pool.
    const { pool } = maze;
    this.poolPos = new THREE.Vector3(pool.x * TILE, 0, pool.y * TILE);
    this.poolTex = poolTexture(acid); this.poolTex.repeat.set(2, 2);
    const poolMesh = new THREE.Mesh(new THREE.CircleGeometry(0.95, 20), new THREE.MeshBasicMaterial({ map: this.poolTex, color: '#ffffff' }));
    poolMesh.rotation.x = -Math.PI / 2; poolMesh.position.copy(this.poolPos).setY(0.02); this.scene.add(poolMesh);
    this.poolMesh = poolMesh; this.crystals = [];
    this.poolLight = new THREE.PointLight(acid('#7dff3a'), 14, 9, 1.4); this.acidIn = true; // v67: setAcid(false) draws the pool damp until the server says the acid is in
    this.poolLight.position.copy(this.poolPos).setY(0.6); this.scene.add(this.poolLight);
    // crystals around the pool
    const crystalMat = new THREE.MeshBasicMaterial({ color: acid('#8dff5a') }); this.crystalMat = crystalMat;
    for (let k = 0; k < 7; k++) {
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.08 + r() * 0.12, 0), crystalMat);
      const a = r() * Math.PI * 2; c.position.set(this.poolPos.x + Math.cos(a) * (0.95 + r() * 0.15), 0.1, this.poolPos.z + Math.sin(a) * (0.95 + r() * 0.15)); c.scale.y = 2.2; this.scene.add(c); this.crystals.push(c);
    }

    // The lift and the Hall of Doors share the rear wall without changing the walkable maze.
    {
      const entrance = buildMineEntrance(maze, doorTexture(), liftSignTexture()); this.scene.add(entrance.group);
      this.door = entrance.door; this.lift = entrance.lift;
      const p = this.door.group.position;
      this.doorLight = new THREE.PointLight('#ff5a1f', 1.6, 2.2, 2); this.doorLight.position.set(p.x + this.door.normal.x * .3, .3, p.z + this.door.normal.y * .3); this.scene.add(this.doorLight);
      this.raycaster = new THREE.Raycaster();
    }
    this.moria = null;
    if (moriaAt) { this.moria = buildMoriaDoor(moriaAt, { tile: TILE, wallH: WALL_H, wallMat }); this.scene.add(this.moria.group); }

    // Dripping acid: small glowing drops that fall from the ceiling and respawn.
    this.drops = [];
    const dropGeo = new THREE.OctahedronGeometry(.035).scale(1, 2.4, 1);
    const open = []; for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) if (!grid[y][x]) open.push([x, y]);
    for (let k = 0; k < 70; k++) {
      const [x, y] = open[Math.floor(r() * open.length)];
      const dx = x * TILE + (r() - .5) * TILE * .8, dz = y * TILE + (r() - .5) * TILE * .8;
      this.drops.push({ matrix: new THREE.Matrix4().makeTranslation(dx, WALL_H, dz), y: WALL_H, v: 0, wait: r() * 3 });
    }
    const dropMat = new THREE.MeshBasicMaterial({ color: acid('#a8ff5e') });
    batches.push(visibleInstances(this.scene, dropGeo, dropMat, this.drops.map(d => d.matrix)));
    const frustum = new THREE.Frustum(), projection = new THREE.Matrix4();
    const renderWilds = wildRenderer(this.scene);
    this.scene.onBeforeRender = (_, scene, camera) => {
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      // Plane 4 is the far plane. Bring it to the fog limit for decoration only.
      frustum.planes[4].constant -= camera.far - scene.fog.far;
      for (const update of batches) update(frustum);
      renderWilds(this.wilds, frustum, this.last, this.reduce);
    };
    this.puddleGlints = [];
    for (const [x, y] of open) if (r() < 0.06) { // puddle glints
      const p = new THREE.Mesh(new THREE.CircleGeometry(0.18 + r() * 0.2, 8), new THREE.MeshBasicMaterial({ color: acid('#3c8a1c') }));
      p.rotation.x = -Math.PI / 2; p.position.set(x * TILE + (r() - 0.5), 0.015, y * TILE + (r() - 0.5)); this.scene.add(p);
      p.userData.tile = `${x},${y}`; this.puddleGlints.push(p);
    }
    this.addLooseRubble(open, grid, r, acid, wallMat);

    if (this.stalker) { this.visitor = buildVisitor(); this.scene.add(this.visitor.group); this.fade = 0; this.flick = 0; this.nextFlick = 1; this.lastDread = -1; }
    if (this.faun) { this.faunMesh = buildFaun(); this.scene.add(this.faunMesh.group); }
    if (this.heeshee) { this.heesheeMesh = buildHeeshee(); this.scene.add(this.heesheeMesh.group); }
    if (this.tamperer) { this.tampererMesh = buildTamperer(this.tamperer.who); this.scene.add(this.tampererMesh.group); }
    if (this.bugGuide?.armed) this.addBugGuide(this.bugGuide.bug);
    if (this.bugMesh && (bonding || guards?.heeshee || guards?.tamperer)) {
      this.defense = new GuideDefense(this, bonding ? null : guards);
    }
    this.pos = new THREE.Vector2(maze.start.x * TILE, maze.start.y * TILE);
    this.yaw = -maze.facing - Math.PI / 2; this.pitch = 0;
    this.input = { f: 0, s: 0, t: 0, run: false };
    this.bob = 0; this.mining = false; this.t0 = performance.now(); this.last = this.t0;
    this.resize();
    this.stopWatching = watchViewport(canvas, () => this.resize());
    this.loop = this.loop.bind(this);
    this.miners = new OtherMiners(this.scene, { reduceMotion: this.reduce });
    this.raf = requestAnimationFrame(this.loop);
  }
  /** v79: a cave-in: the roof is on the floor, to the ceiling, with a snapped beam. Solid in the grid (RUBBLE), so you go around. */
  addCaveIn(x, y, grid, r, look, wallMat) {
    const g = new THREE.Group(); g.position.set(x * TILE, 0, y * TILE); g.name = 'cave-in';
    const alongX = grid[y][x - 1] === 0 || grid[y][x + 1] === 0; // the hallway runs along x: its faces look down x
    const rockMat = new THREE.MeshLambertMaterial({ map: wallMat.map, color: '#d8c8a4', emissive: '#1c160c' }); // fresh-broken rock: paler than the walls
    const core = new THREE.Mesh(new THREE.BoxGeometry(alongX ? TILE * 0.45 : TILE, WALL_H, alongX ? TILE : TILE * 0.45), rockMat); core.position.y = WALL_H / 2; g.add(core);
    const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), rockMat, 22);
    const b = new THREE.Object3D();
    g.add(rocks);
    let index = 0;
    for (const side of [-1, 1]) for (let k = 0; k < 11; k++) {
      const rad = 0.22 + r() * 0.42, h = Math.min(WALL_H - rad * 0.5, rad * 0.6 + r() * (WALL_H - 0.2) * (k < 7 ? 0.55 : 1));
      b.scale.set(rad, rad * (0.7 + r() * 0.4), rad);
      const out = side * (TILE * 0.2 + r() * TILE * 0.32 * (1 - h / WALL_H)), across = (r() - 0.5) * TILE * 0.9;
      b.position.set(alongX ? out : across, h, alongX ? across : out); b.rotation.set(r() * 3, r() * 3, r() * 3);
      b.updateMatrix(); rocks.setMatrixAt(index++, b.matrix);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, TILE * 1.05), new THREE.MeshLambertMaterial({ color: look.beam }));
    beam.position.set(0, WALL_H * 0.55, 0); beam.rotation.set(0.7, alongX ? 0 : Math.PI / 2, 0.15); if (alongX) beam.position.x = (r() < 0.5 ? -1 : 1) * TILE * 0.3; else beam.position.z = (r() < 0.5 ? -1 : 1) * TILE * 0.3; g.add(beam);
    const signMat = new THREE.MeshBasicMaterial({ map: (this.caveSignTex ||= caveSignTexture()), side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.4), signMat);
      const at = side * TILE * 0.56; if (alongX) { sign.position.set(at, 1.45, 0); sign.rotation.y = side * Math.PI / 2; } else { sign.position.set(0, 1.45, at); sign.rotation.y = side > 0 ? 0 : Math.PI; }
      sign.rotation.z = (r() - 0.5) * 0.25; g.add(sign);
    }
    this.scene.add(g); return g;
  }
  /** Decorative loose scree + bioluminescent moss patches in dead-end alcoves so ambushes cannot be spotted by sight alone. */
  addLooseRubble(open, grid, r, acid, wallMat) {
    const alcoves = open.filter(([x, y]) => {
      const exits = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => grid[y + dy]?.[x + dx] === 0).length;
      return exits === 1 && (x !== 1 || y !== 1);
    });
    if (!alcoves.length) return;
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshLambertMaterial({ map: wallMat.map, color: '#8f846f', emissive: '#110d08' });
    const mossMat = new THREE.MeshBasicMaterial({ color: acid('#5ad848') });
    let placed = 0;
    for (const [x, y] of alcoves) {
      if (placed >= 5 || r() >= 0.45) continue;
      placed++;
      const g = new THREE.Group(); g.position.set(x * TILE, 0, y * TILE);
      for (let k = 0; k < 4; k++) {
        const rad = 0.08 + r() * 0.14, m = new THREE.Mesh(rockGeo, rockMat);
        m.scale.set(rad, rad * 0.65, rad);
        m.position.set((r() - 0.5) * 0.9, rad * 0.3, (r() - 0.5) * 0.9);
        g.add(m);
      }
      const moss = new THREE.Mesh(new THREE.CircleGeometry(0.16 + r() * 0.14, 7), mossMat);
      moss.rotation.x = -Math.PI / 2; moss.position.set((r() - 0.5) * 0.5, 0.012, (r() - 0.5) * 0.5);
      g.add(moss);
      this.scene.add(g);
    }
  }
  /**
   * v89: you, as the others see you. Hidden until you dance; then the camera swings round in front so you can watch
   * yourself. Your facing (`yaw`) never changes while you dance: dragging orbits the camera instead.
   */
  setSelf(who) {
    if (this.self || !who?.id) return;
    this.self = buildMiner({ id: who.id, name: who.name, avatar: who.avatar, bug: null });
    if (this.self.tag) this.self.tag.visible = false;
    this.self.group.visible = false; this.scene.add(this.self.group);
    this.hands = buildMineHands(); resizeMineHands(this.hands, this.camera.aspect);
    if (this.chimera) setChimeraHands(this.hands, this.chimera);
  }
  startDance(id) {
    const d = danceId(id); if (!d) return false;
    if (d !== this.dance) { this.dance = d; this.danceT = 0; }
    this.danceOrbit = 0; this.input.f = this.input.s = this.input.t = 0; this.input.run = false;
    return true;
  }
  stopDance() { this.dance = null; }
  /** Third-person camera spot: in front of you at `orbit` round from your face, pulled in short of any rock. */
  danceCam(orbit) {
    const a = this.yaw + orbit, dx = -Math.sin(a), dz = -Math.cos(a); // forward of your facing: the camera looks back at you
    let d = 0.4;
    while (d < 2.4) { const n = d + 0.1, x = this.pos.x + dx * n, z = this.pos.y + dz * n, tx = Math.round(x / TILE), tz = Math.round(z / TILE); if (this.maze.grid[tz]?.[tx] !== 0 || this.blockedTight(x, z)) break; d = n; }
    return { x: this.pos.x + dx * d, z: this.pos.y + dz * d, d };
  }
  // ---------- Bunkmanji (client/src/bunkmanji): the buried box, and the hauntings once it is out ----------
  setBunkmanji(spot, opened = false) {
    this.dropBunkmanji();
    if (!spot) return;
    const patch = buriedPatch({ opened });
    patch.position.set(spot.wx - spot.dx * 0.004, 0.85, spot.wz - spot.dy * 0.004);
    patch.rotation.y = Math.atan2(-spot.dx, -spot.dy); // looking back into the tunnel
    this.scene.add(patch);
    // grit sifting down the face, for anyone playing with the sound off
    const dust = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: '#b9976b', transparent: true, opacity: 0.7 });
    for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.05, 0.018), mat); m.position.set(((i * 37) % 17) / 17 - 0.5, 0, 0.07 + (i % 3) * 0.04); dust.add(m); }
    patch.add(dust);
    this.bunk = { spot, patch, dust, opened };
  }
  dropBunkmanji() {
    if (!this.bunk) return;
    this.scene.remove(this.bunk.patch); disposeObject(this.bunk.patch); this.bunk = null;
  }
  /** Where the buried box is from where you stand: metres away, how squarely you face it, and which side it is on. */
  bunkmanjiView() {
    if (!this.bunk) return null;
    const dx = this.bunk.spot.wx - this.pos.x, dz = this.bunk.spot.wz - this.pos.y, dist = Math.hypot(dx, dz) || 0.001;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    return { dist, facing: (fx * dx + fz * dz) / dist, right: dx * -fz + dz * fx, ahead: fx * dx + fz * dz, opened: this.bunk.opened };
  }
  /** A haunting comes down the longest open stretch near where you are looking, and turns your head toward it. */
  startHaunt(kind) {
    this.endHaunt();
    let best = { yaw: this.yaw, far: 0 };
    for (const off of [0, 0.5, -0.5, 1.05, -1.05, Math.PI / 2, -Math.PI / 2, Math.PI]) {
      const yaw = this.yaw + off, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      let far = 0;
      while (far < 8 && !this.blockedTight(this.pos.x + fx * (far + 0.3), this.pos.y + fz * (far + 0.3))) far += 0.3;
      if (far > best.far) best = { yaw, far };
      if (far >= 4.5) break;
    }
    const h = createHazard(kind, { far: Math.min(7, Math.max(2.2, best.far)) });
    this.scene.add(h.group);
    this.haunt = { h, yaw: best.yaw, start: performance.now(), rescued: false, companion: null, turning: true };
  }
  /** The server says the bug got there in time. */
  rescueHaunt(bug) {
    if (!this.haunt) return;
    const built = this.bugBillboard(BY_ID[bug?.species], bug?.style || null, '#b6ff7a');
    built.group.visible = true; built.mesh.position.y = 0;
    this.haunt.companion = built.group; this.haunt.rescued = true;
  }
  stepHaunt(now, dt) {
    const a = this.haunt, age = (now - a.start) / 1000;
    if (age < 0.9 && !this.input.t) this.yaw += Math.atan2(Math.sin(a.yaw - this.yaw), Math.cos(a.yaw - this.yaw)) * Math.min(1, dt * 6);
    a.h.group.position.set(this.pos.x, 0, this.pos.y);
    a.h.group.rotation.y = a.yaw + Math.PI;
    a.h.update(age, { rescued: a.rescued, companion: a.companion });
    if (age > 7) this.endHaunt();
  }
  endHaunt() {
    if (!this.haunt) return;
    const { h, companion } = this.haunt;
    if (companion && !companion.parent) disposeObject(companion);
    h.dispose(); this.haunt = null;
  }
  blockedTight(x, z) { const g = this.maze.grid, r = 0.18; for (const [ox, oz] of [[r, r], [-r, r], [r, -r], [-r, -r]]) if (g[Math.round((z + oz) / TILE)]?.[Math.round((x + ox) / TILE)] !== 0) return true; return false; }
  /** v71: the other miners on today's shift, as the server last reported them. */
  setOthers(list) { this.miners?.set(list); }
  /** The Chimera Pickaxe (hands.js): the bug in the pick, or null for a plain one. Survives setSelf building the hands. */
  setChimera(chimera) { this.chimera = chimera || null; if (this.hands) setChimeraHands(this.hands, this.chimera); }
  /**
   * Where a point on the tunnel floor (in tiles, `h` metres up) is on screen: x and y from 0 to 1 from the top left, and
   * whether it is in front of the camera at all. For the lunge's lock-on.
   */
  screenOf(x, y, h = 1.2) {
    const v = new THREE.Vector3(x * TILE, h, y * TILE).project(this.camera);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, front: v.z < 1 && v.z > -1 };
  }
  /** The lunge: dash to (x, y) tiles over `ms`, stopping at the first rock in the way; the pick thrusts. */
  lungeTo(x, y, ms = 220) {
    const from = { x: this.pos.x, y: this.pos.y }, to = { x: x * TILE, y: y * TILE };
    lungeMineHands(this.hands);
    if (!this.reduce) this.shake = Math.max(this.shake || 0, 0.35);
    this.dash = { from, to, t: 0, s: Math.max(0.05, ms / 1000) };
    return from;
  }
  /** Where the eye in the pick looks: a miner it could reach, or null to let it wander. */
  setChimeraLook(at) { chimeraLook(this.hands, at); }
  /**
   * Fit the drawing buffer and camera to the canvas as it is laid out now. Safe to call as often as you like: it
   * does nothing until the box changes, and it never sizes from a hidden (0×0) canvas. The buffer always has the
   * box's own aspect and the camera uses that same aspect, so nothing stretches (a turned phone used to leave a
   * stale or clamped buffer behind, squeezing the tunnel and the pick).
   */
  resize() {
    const c = this.renderer.domElement;
    const first = this.sizedW === undefined; // the very first fit may happen before layout: use the window until the canvas has a box
    const w = c.clientWidth || (first ? window.innerWidth : 0), h = c.clientHeight || (first ? window.innerHeight : 0);
    if (!w || !h) return;
    this.sizeCheckAt = performance.now();
    if (this.sizedW === w && this.sizedH === h) return;
    this.sizedW = w; this.sizedH = h;
    const [bw, bh] = bufferSize(w, h, this.scale);
    this.renderer.setSize(bw, bh, false);
    this.camera.aspect = w / h;
    // Keep at least ~76° of horizontal view, so tunnel walls stay visible on tall phone screens.
    const minH = (76 * Math.PI) / 180;
    this.baseFov = this.camera.fov = Math.min(105, Math.max(72, (2 * Math.atan(Math.tan(minH / 2) / this.camera.aspect) * 180) / Math.PI));
    this.camera.updateProjectionMatrix();
    if (this.hands) resizeMineHands(this.hands, w / h);
  }
  blocked(x, z) {
    const g = this.maze.grid;
    for (const [ox, oz] of [[RADIUS, RADIUS], [-RADIUS, RADIUS], [RADIUS, -RADIUS], [-RADIUS, -RADIUS]]) {
      const tx = Math.round((x + ox) / TILE), tz = Math.round((z + oz) / TILE);
      if (g[tz]?.[tx] !== 0) return true;
    }
    return !!this.stalker?.blocks(x, z, RADIUS) || !!this.faun?.blocks(x, z, RADIUS) || this.npcBlocks(x, z); // they take up room: walk around them
  }
  /** One frame of walking: each axis moves unless rock or a body is in the way, so you slide along both. */
  walk(dt) {
    const { f, s } = this.input;
    if (this.mining || this.dance || !(f || s)) { this.pushing = false; return; }
    const sp = (this.input.run && !this.chasing ? RUN_SPEED : WALK_SPEED) * dt * (f && s ? 0.75 : 1); // chasing the Heeshee: everyone walks, phone or keyboard
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw); // forward
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw); // right
    const dx = (fx * f + rx * s) * sp, dz = (fz * f + rz * s) * sp;
    const x = this.pos.x, z = this.pos.y, bx = this.blocked(x + dx, z), bz = this.blocked(x, z + dz);
    if (!bx) this.pos.x += dx;
    if (!bz) this.pos.y += dz;
    // A shove is a forward step that he stopped, on either axis: wedged between him and the wall still counts.
    const body = (X, Z) => !!(this.stalker?.blocks(X, Z, RADIUS) || this.faun?.blocks(X, Z, RADIUS));
    this.pushing = f > 0 && ((bx && body(x + dx, z)) || (bz && body(x, z + dz)));
    this.bob += dt * 9; this.onStep?.();
  }
  updateVisitor(now, dt) {
    const st = this.stalker, v = this.visitor;
    st.update(dt, { t: now / 1000, x: this.pos.x, z: this.pos.y, yaw: this.yaw, elapsedMs: Date.now() - this.localStart, pushing: this.pushing });
    const defended = st.present && this.defense?.ready && Math.hypot(st.x - this.pos.x, st.z - this.pos.y) <= 3.25 &&
      lineOfSight(this.maze.grid, this.pos.x, this.pos.y, st.x, st.z) && this.defense.intercept('visitor', st, v);
    if (defended) st.acidFound();
    while (st.events.length) {
      const e = st.events.shift();
      if (e === 'vanish' && !defended) this.fade = 1;
      this.onEvent?.(e, defended ? 'guide' : undefined);
    }
    const g = v.group;
    if (st.present) {
      g.visible = true; g.position.set(st.x, 0, st.z); g.rotation.y = st.facing;
      for (const m of v.mats) m.opacity = 1;
      if (!st.seen && !this.reduce) {
        // out of your gaze he isn't quite still: a twitch of the head, fingers flexing, the odd frame he isn't there
        v.head.rotation.z = Math.random() < 0.05 ? (Math.random() - 0.5) * 0.5 : v.head.rotation.z * 0.9;
        v.head.rotation.x = 0.18 + (Math.random() < 0.03 ? (Math.random() - 0.5) * 0.3 : 0);
        for (const hnd of v.hands) hnd.rotation.x = Math.sin(now / 160 + hnd.position.x * 9) * 0.12;
        this.nextFlick -= dt;
        if (this.nextFlick <= 0) { this.flick = 0.05 + Math.random() * 0.07; this.nextFlick = 0.8 + Math.random() * 2.2; }
        if (this.flick > 0) { this.flick -= dt; g.visible = false; }
        g.position.x += st.moving ? Math.sin(now / 240) * 0.02 : 0;
      } else { v.head.rotation.set(0.18, 0, 0); } // looked at: perfectly, unnaturally still
    } else if (this.fade > 0) { // the acid is found: he thins out and is gone
      this.fade = Math.max(0, this.fade - dt / (this.reduce ? 0.9 : 0.6));
      g.visible = this.reduce ? true : Math.random() < this.fade;
      for (const m of v.mats) m.opacity = this.fade;
      if (!this.fade) g.visible = false;
    } else g.visible = false;
    // camera unease: a slow breath in the field of view as he gets close
    const level = st.dread(this.pos.x, this.pos.y);
    this.dreadLevel = level;
    const fov = this.baseFov + (this.reduce ? 0 : level * 5 + Math.sin(now / 900) * 1.2 * level);
    if (Math.abs(this.camera.fov - fov) > 0.02) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    if (Math.abs(level - this.lastDread) > 0.02) { this.lastDread = level; this.onDread?.(level); }
  }

  updateFaun(now, dt) {
    const fn = this.faun, m = this.faunMesh; if (!fn || !m) return;
    fn.update(dt, { t: now / 1000, x: this.pos.x, z: this.pos.y, yaw: this.yaw, elapsedMs: Date.now() - this.localStart, pushing: this.pushing,
      busy: this.mining || !!this.dance || this.distanceToPool() < 1.8 });
    while (fn.events.length) {
      const ev = fn.events.shift();
      this.onEvent?.(ev === 'appear' ? 'faun-appear' : ev === 'bleat' ? 'faun-bleat' : ev === 'yield' ? 'faun-yield' : ev);
    }
    const g = m.group;
    if (!fn.present) { g.visible = false; return; }
    g.visible = true;
    g.position.set(fn.x, 0, fn.z);
    g.rotation.y = fn.facing + Math.PI * (this.reduce ? Number(fn.moon > 0) : fn.moon);
    trotFaun(m, now, fn.moving, this.reduce, fn.moon);
  }

  updateHeeshee(now, dt) {
    const h = this.heeshee, m = this.heesheeMesh; if (!h || !m) return;
    // Intercept the wind-up before stepLunge can clutch the partner or
    // emit a steal. A chase already in progress belongs to the server.
    if (h.state === 'lunging' && !h.chase && this.defense?.intercept('heeshee', h, m)) h.state = 'off';
    const los = !h.present || lineOfSight(this.maze.grid, this.pos.x, this.pos.y, h.x, h.z);
    h.update(dt, { t: now / 1000, x: this.pos.x, z: this.pos.y, yaw: this.yaw, elapsedMs: Date.now() - this.localStart, los });
    while (h.events.length) {
      const ev = h.events.shift();
      if (ev === 'steal' && !this.reduce) this.shake = 1;
      if (ev === 'steal') this.clutchBug();
      if (ev === 'gone' || ev === 'release') this.releaseClutch();
      if (ev === 'release') this.bugGuide?.giveBack(h.x, h.z);
      this.onEvent?.(ev === 'appear' ? 'heeshee-appear' : ev === 'noise' ? 'heeshee-noise' : ev === 'freeze' ? 'heeshee-freeze' : ev === 'lunge' ? 'heeshee-lunge' : ev === 'steal' ? 'heeshee-steal' : ev === 'squeal' ? 'heeshee-squeal' : ev === 'gone' ? 'heeshee-gone' : ev === 'slow' ? 'heeshee-slow' : ev === 'release' ? 'heeshee-release' : ev);
    }
    const g = m.group;
    if (!h.present) { g.visible = false; this.heesheeNear = 0; this.releaseClutch(); return; }
    g.visible = true;
    // the chase: a doubled-back stretch goes over your head, upside down along the roof
    const up = h.ceiling ? 1 : 0; h.roof = (h.roof || 0) + (up - (h.roof || 0)) * (this.reduce ? 1 : 1 - Math.exp(-dt * 10));
    const st = h.stagger; if (st) { st.amt = Math.max(0, st.amt - dt / (this.reduce ? 0.2 : 0.9)); if (!st.amt) h.stagger = null; }
    const kick = st ? st.amt * 0.45 : 0, kx = st ? st.wx * kick : 0, kz = st ? st.wz * kick : 0;
    g.position.set(h.x + kx, h.roof * WALL_H, h.z + kz);
    g.rotation.set(0, h.facing, h.roof * Math.PI);
    const dist = Math.hypot(this.pos.x - h.x, this.pos.y - h.z);
    this.heesheeNear = proximity(dist);
    const lunge = h.state === 'lunging' ? 1 : 0;
    poseHeeshee(m, now, { moving: h.moving, frozen: h.state === 'frozen', lunge, carry: !!h.carrying, fan: h.fan, snap: h.snap, reduce: this.reduce, laugh: h.laugh || 0, stagger: h.stagger });
    if (this.bugCarried) this.wriggleCarriedBug(now);
  }
  /** Parent the guide billboard into the Heeshee's right fist so the steal is unmistakable. */
  clutchBug() {
    const bug = this.bugMesh, hook = this.heesheeMesh?.carryHook || this.heesheeMesh?.rightHand;
    if (!bug || !hook || this.bugCarried) return;
    bug.group.removeFromParent();
    hook.add(bug.group);
    bug.group.position.set(0, 0, 0);
    bug.group.rotation.set(0, 0, 0);
    // A life-size standing figure has to shrink to fist scale; ordinary bug sprites stay a little larger than life.
    bug.group.scale.setScalar(bug.lifesize ? CLUTCH_SCALE : 1.35);
    bug.mesh.position.y = bug.lifesize ? (bug.restY || 0.84) * 0.15 : 0.16;
    if (bug.glow) {
      bug.glow.position.y = bug.lifesize ? 0.12 : 0.2;
      bug.glow.intensity = bug.lifesize ? 1.2 : 4.2;
      bug.glow.distance = bug.lifesize ? 2.4 : 6;
    }
    this.setGuideShown(true);
    this.bugCarried = true;
  }
  releaseClutch() {
    if (!this.bugCarried || !this.bugMesh) return;
    const g = this.bugMesh.group;
    g.removeFromParent();
    this.scene.add(g);
    this.setGuideShown(false);
    g.scale.setScalar(1);
    g.rotation.set(0, 0, 0);
    this.bugMesh.mesh.position.y = this.bugMesh.lifesize ? (this.bugMesh.restY || 0.84) : 0.55;
    if (this.bugMesh.glow) this.bugMesh.glow.position.y = this.bugMesh.lifesize ? (this.bugMesh.restY || 0.84) * 0.62 : 0.7;
    this.bugCarried = false;
  }
  wriggleCarriedBug(now) {
    const bug = this.bugMesh; if (!bug || this.reduce) return;
    const t = now / 1000;
    if (bug.lifesize) {
      bug.mesh.rotation.z = Math.sin(t * 9) * 0.12;
      bug.mesh.rotation.y = Math.sin(t * 7) * 0.1;
      bug.group.position.y = Math.sin(t * 11) * 0.02;
      if (bug.glow) bug.glow.intensity = 1.1 + 0.2 * Math.abs(Math.sin(t * 8));
      return;
    }
    // High-frequency struggle so the sprite is clearly a living bug in the fist, not a stuck prop.
    bug.mesh.rotation.z = Math.sin(t * 22) * 0.7;
    bug.mesh.rotation.y = Math.sin(t * 17) * 0.85;
    bug.group.position.y = Math.sin(t * 28) * 0.05;
    if (bug.glow) bug.glow.intensity = 3.4 + 1.4 * Math.abs(Math.sin(t * 14));
  }


  /** A bug as a small glowing billboard: its pixel sprite, readable from down the tunnel. The guide's light pulses (updateBugGuide); a wild bug's holds at BUG_GLOW. */
  bugBillboard(species, style, glowColor) {
    const g = new THREE.Group();
    let mesh;
    if (species) {
      const tex = bugTexture(THREE, species, style);
      mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    } else {
      // fallback low-poly beetle if the species sheet is missing
      mesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: '#c8e06a' }));
      mesh.scale.set(1.4, 0.7, 1);
    }
    mesh.position.y = 0.55; g.add(mesh);
    const glow = new THREE.PointLight(glowColor, BUG_GLOW, 3.2); glow.position.set(0, 0.7, 0); g.add(glow);
    g.visible = false; this.scene.add(g);
    return { group: g, mesh, glow };
  }
  /** Barn bug sprite as a small billboard that floats ahead toward the acid. */
  addBugGuide(bug) {
    const custom = buildGuideMesh(bug);
    if (custom || bug?.lifesize) {
      const built = custom || buildLifesizeGuide({ sprite: bug.sprite, height: bug.height, aspect: bug.aspect });
      built.group.visible = false;
      this.scene.add(built.group);
      this.bugMesh = { group: built.group, mesh: built.mesh, glow: built.glow || null, lifesize: true, restY: built.mesh.position.y, dispose: built.dispose };
    } else {
      this.bugMesh = this.bugBillboard(BY_ID[bug?.species], bug.style || null, '#b6ff7a');
    }
    const bg = this.bugGuide;
    this.setGuideShown(!!bg?.present);
    if (bg?.present) this.bugMesh.group.position.set(bg.x, 0, bg.z);
  }
  /**
   * Hide or show the guide without changing how many lights the scene has: three.js recompiles every lit material when
   * that count moves, and the frame stalls (this used to happen the moment you reached the acid). Its light just goes dark.
   */
  setGuideShown(on) {
    const m = this.bugMesh; if (!m) return;
    m.group.visible = true;
    for (const c of m.group.children) if (c !== m.glow) c.visible = on;
    if (m.glow && !on) m.glow.intensity = 0;
  }
  setWilds(wilds = []) {
    const ids = new Set(wilds.map(wild => wild.id));
    for (const [id, wild] of this.wilds) if (!ids.has(id)) {
      this.scene.remove(wild.group); wild.steeze?.dispose?.(); disposeMeshes(wild.group); this.wilds.delete(id);
    }
    for (const wild of wilds) if (!this.wilds.has(wild.id)) {
      // by rarity, like its card: a rare glows a soft gold, a legendary shifts through the rainbow with sparks rising off it
      const rarity = rarityOf(wild.species), legend = rarity === 4, shiny = !!wild.shiny;
      const at = wildAt(wild, Date.now() + (this.clockSkew || 0));
      if (wild.species === 'steeze') {
        const steeze = buildSteeze();
        steeze.group.position.set(at.x * TILE, 0, at.y * TILE);
        this.scene.add(steeze.group);
        this.wilds.set(wild.id, { ...wild, ...at, group: steeze.group, mesh: steeze.mesh, glow: null, steeze, heading: 0 });
      } else if (wild.species === 'dryococelus') {
        const stick = buildStick();
        const glow = new THREE.PointLight('#b48cff', BUG_GLOW * 2.2, 5.4);
        glow.position.set(0, 0.15, 0.1);
        stick.group.add(glow);
        const sparks = legendSparks(stick.group);
        stick.group.position.set(at.x * TILE, 0.2, at.y * TILE);
        this.scene.add(stick.group);
        this.wilds.set(wild.id, { ...wild, ...at, group: stick.group, mesh: stick.hit, glow, sparks, stick, heading: 0 });
      } else {
        const glowColor = shiny ? '#7af6ff' : legend ? '#b48cff' : rarity === 3 ? '#ffd84a' : '#ff5a3a';
        const sprite = this.bugBillboard(BY_ID[wild.species], shiny ? { shiny: true } : null, glowColor);
        if (legend || shiny) sprite.sparks = legendSparks(sprite.group);
        if (rarity === 3) sprite.gold = true;
        sprite.group.position.set(at.x * TILE, 0, at.y * TILE);
        sprite.group.visible = true;
        if (wild.species === 'menacanthus') {
          const s = bugScale(wild.level, wild.species);
          sprite.mesh.scale.set(s, s, s);
          sprite.mesh.position.y = 0.28;
          if (sprite.glow) sprite.glow.position.y = 0.4;
        }
        this.wilds.set(wild.id, { ...wild, ...at, ...sprite });
      }
    }
  }
  /** The old-timers on this shift (server/npcMiners.js view): each sits in its dead end, facing the tunnel. */
  setNpcs(list = []) {
    for (const n of list) {
      if (this.npcs.has(n.id)) continue;
      const m = buildNpc(n), wx = (n.x + (n.ox || 0)) * TILE, wz = (n.y + (n.oy || 0)) * TILE;
      m.group.position.set(wx, 0, wz); m.group.rotation.y = n.facing || 0;
      if (n.ox !== undefined) m.kickMax = 0.2; // against a hallway wall: a stagger has less room
      m.down = n.downMs > 0; m.fall = m.down ? 1 : 0; m.upAt = m.down ? performance.now() + n.downMs : 0;
      showSmokes(m, n.smokes || 0);
      this.scene.add(m.group);
      this.npcs.set(n.id, { ...n, m, wx, wz }); // a dead end, or the side of a hallway: never in the way
    }
  }
  npcBlocks(x, z) {
    for (const n of this.npcs.values()) if (Math.hypot(x - n.wx, z - n.wz) < RADIUS + 0.4) return true;
    return false;
  }
  /** The nearest old-timer: how far (metres) and how squarely you face them (1 = dead ahead). */
  npcView() {
    let best = null;
    for (const n of this.npcs.values()) {
      const dx = n.wx - this.pos.x, dz = n.wz - this.pos.y, d = Math.hypot(dx, dz) || 1;
      const facing = (-Math.sin(this.yaw) * dx + -Math.cos(this.yaw) * dz) / d;
      if (!best || d < best.dist) best = { npc: n, dist: d, facing };
    }
    return best || { npc: null, dist: 99, facing: -1 };
  }
  /** A swing of the pick; on an old-timer (`id`) it lands: a flinch and a little kick to the camera. */
  hitNpc(id) {
    const n = id && this.npcs.get(id); whackMineHands(this.hands);
    if (!n) return;
    // the swing's direction (you to them) in their own frame, so they stumble away from it
    const wx = n.wx - this.pos.x, wz = n.wz - this.pos.y, f = n.facing || 0;
    stumbleNpc(n.m, { x: wx * Math.cos(f) - wz * Math.sin(f), z: wx * Math.sin(f) + wz * Math.cos(f) }, (n.m.hits || 0) + 1);
    if (!this.reduce) this.shake = Math.max(this.shake, 0.22);
  }
  /** The chase: is the Heeshee in front of you and within a swing (and not up on the roof)? */
  heesheeInReach() {
    const h = this.heeshee; if (!h?.chase || h.ceiling || !h.present) return false;
    const dx = h.x - this.pos.x, dz = h.z - this.pos.y, d = Math.hypot(dx, dz) || 1;
    return d <= 1.75 * TILE && (-Math.sin(this.yaw) * dx + -Math.cos(this.yaw) * dz) / d > 0.35 && lineOfSight(this.maze.grid, this.pos.x, this.pos.y, h.x, h.z);
  }
  /** Your pick lands on the Heeshee: it lurches away from the blow (the same idea as the old-timers' stumble). */
  hitHeeshee() {
    const h = this.heeshee; whackMineHands(this.hands); if (!h) return;
    const wx = h.x - this.pos.x, wz = h.z - this.pos.y, len = Math.hypot(wx, wz) || 1, f = h.facing || 0;
    // the blow's direction in its own frame (front +z), so it staggers away from you whichever way it is facing
    h.stagger = { amt: 1, wx: wx / len, wz: wz / len, x: (wx * Math.cos(f) - wz * Math.sin(f)) / len, z: (wx * Math.sin(f) + wz * Math.cos(f)) / len };
    h.snap = 1;
    if (!this.reduce) this.shake = Math.max(this.shake, 0.3);
  }
  /** Down (ms on the server's clock) with `smokes` on the floor beside them, or back up (ms 0). */
  setNpcDown(id, ms, smokes = 0) {
    const n = this.npcs.get(id); if (!n) return;
    n.m.down = ms > 0; n.m.upAt = ms > 0 ? performance.now() + ms : 0;
    showSmokes(n.m, ms > 0 ? smokes : 0);
  }
  /** The server's count of hits in this beating (keeps the stumbles in step with it). */
  setNpcHits(id, hits) { const n = this.npcs.get(id); if (n && !n.m.down) n.m.hits = hits; }
  setNpcSmokes(id, count) { const n = this.npcs.get(id); if (n) showSmokes(n.m, count); }
  talkNpc(id, seconds = 2.6) { const n = this.npcs.get(id); if (n) n.m.talk = seconds; }
  updateNpcs(now, dt) {
    const t = performance.now(); let dip = 0;
    for (const n of this.npcs.values()) {
      const m = n.m;
      if (m.down && m.upAt && t >= m.upAt) { m.down = false; m.upAt = 0; showSmokes(m, 0); this.onEvent?.('npc-up', n.id); } // up again, and the smokes with him
      const dx = this.pos.x - n.wx, dz = this.pos.y - n.wz, d = Math.hypot(dx, dz);
      const look = Math.atan2(Math.sin(Math.atan2(dx, dz) - (n.facing || 0)), Math.cos(Math.atan2(dx, dz) - (n.facing || 0)));
      poseNpc(m, dt, now, { look, close: d < 6 ? 1 : 0, reduce: this.reduce });
      if (m.fall > 0.5 && d < 3.6) dip = Math.max(dip, 0.45 * (1 - d / 3.6) + 0.15); // look down at one on the floor
    }
    this.npcDip = this.reduce ? dip : (this.npcDip || 0) + (dip - (this.npcDip || 0)) * (1 - Math.exp(-dt * 5));
  }
  nearestWild() {
    let nearest = null;
    for (const wild of this.wilds.values()) {
      const tiles = Math.hypot(this.pos.x / TILE - wild.x, this.pos.y / TILE - wild.y);
      if (!nearest || tiles < nearest.tiles) nearest = { wild, tiles };
    }
    return nearest;
  }
  seesWild(wild) {
    const x = wild.x * TILE, z = wild.y * TILE;
    if (Math.hypot(this.pos.x - x, this.pos.y - z) >= 4 * TILE) return false;
    const camera = this.camera, point = camera.worldToLocal(wild.mesh.getWorldPosition(new THREE.Vector3()));
    if (this.scene.fog && -point.z >= this.scene.fog.far) return false;
    point.applyMatrix4(camera.projectionMatrix);
    return Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1 && Math.abs(point.z) <= 1 &&
      lineOfSight(this.maze.grid, camera.position.x, camera.position.z, x, z);
  }
  updateBugGuide(now, dt) {
    const bg = this.bugGuide, m = this.bugMesh; if (!bg || !m) return;
    bg.update(dt, { t: now / 1000, x: this.pos.x, z: this.pos.y, yaw: this.yaw, elapsedMs: Date.now() - this.localStart });
    while (bg.events.length) {
      const ev = bg.events.shift();
      this.onEvent?.(`bug-${ev}`); // appear, retarget, done, nobody, missing
    }
    const g = m.group;
    // While clutched, the Heeshee owns the sprite — don't snap it back to the guide path or hide it.
    if (this.bugCarried) return;
    if (!bg.present) { this.setGuideShown(false); return; }
    this.setGuideShown(true);
    if (m.lifesize) {
      // Feet on the floor, a small walk bounce, always facing the camera so it reads at any distance.
      const pose = lifesizePose({ moving: bg.moving, reduce: this.reduce, phase: bg.bob, down: bg.down });
      g.position.set(bg.x, pose.y, bg.z);
      g.rotation.y = this.yaw;
      m.mesh.rotation.z = pose.lean;
      if (m.glow) m.glow.intensity = 0.32 + (this.reduce ? 0 : 0.08 * Math.sin(now / 400));
    } else {
      const bob = this.reduce || bg.down ? 0 : Math.sin(bg.bob) * 0.06;
      g.position.set(bg.x, bob, bg.z);
      // billboard: face the camera so the pixel bug stays readable on phones
      g.rotation.y = this.yaw;
      if (m.glow) m.glow.intensity = 1.2 + (this.reduce ? 0 : 0.5 * Math.sin(now / 280));
      if (bg.down) m.mesh.rotation.z = Math.PI / 2; // on its side
      else if (!this.reduce && bg.moving) m.mesh.rotation.z = Math.sin(now / 90) * (bg.slow < 1 ? 0.5 : 0.18); // purple: it sways
      else m.mesh.rotation.z *= 0.85;
    }
  }
  /** The day's purple pool (server/mines.js, purpleSpot): there for every miner, mined by none. A dark rim, the liquid, a paler eye, and its own light. */
  addPurple({ x, y }, { calls = false } = {}) {
    const at = new THREE.Vector3(x * TILE, 0, y * TILE), flat = (mesh, h) => { mesh.rotation.x = -Math.PI / 2; mesh.position.copy(at).setY(h); this.scene.add(mesh); return mesh; };
    flat(new THREE.Mesh(new THREE.CircleGeometry(0.98, 24), new THREE.MeshBasicMaterial({ color: '#1c0b2e' })), 0.016);
    // its own blocky liquid: the acid's texture is green, and green times purple is mud
    const cv = Object.assign(document.createElement('canvas'), { width: 24, height: 24 }), g = cv.getContext('2d'), r = rng(0x9e3779b1);
    for (let i = 0; i < 576; i++) { g.fillStyle = ['#5a14a8', '#7a1fd6', '#7a1fd6', '#9b45ee', '#c07bff'][Math.floor(r() * 5)]; g.fillRect(i % 24, Math.floor(i / 24), 1, 1); }
    const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
    flat(new THREE.Mesh(new THREE.CircleGeometry(0.84, 24), new THREE.MeshBasicMaterial({ map: tex })), 0.022);
    this.purpleEye = flat(new THREE.Mesh(new THREE.CircleGeometry(0.3, 16), new THREE.MeshBasicMaterial({ color: '#f0d4ff', transparent: true, opacity: 0.55 })), 0.028);
    this.purpleLight = new THREE.PointLight('#a040ff', 18, 11, 1.3); this.purpleLight.position.copy(at).setY(0.7); this.scene.add(this.purpleLight);
    // Your bug is ready to evolve: the pool calls to it. A faint ring that swells and fades, and a little more light.
    if (calls) { this.purpleRing = flat(new THREE.Mesh(new THREE.RingGeometry(0.98, 1.2, 32), new THREE.MeshBasicMaterial({ color: '#d79bff', transparent: true, opacity: 0.4, depthWrite: false })), 0.03); this.purpleCalls = true; }
  }
  /** v67: 'acid' = glowing, minable; 'damp' = dark wet rock, not in yet. What you see is what you can mine. */
  setAcid(on) {
    on = !!on; if (on === this.acidIn) return; this.acidIn = on;
    this.poolMesh.material.color.set(on ? '#ffffff' : '#262b1c');
    this.poolLight.color.set(on ? this.acid('#7dff3a') : '#8a8a5a');
    this.crystalMat.color.set(on ? this.acid('#8dff5a') : '#3a4030');
  }
  /** The vein moved on: leave a dry crater where the glow was and light up the next pool. */
  setPool(x, y) {
    const crater = new THREE.Mesh(new THREE.CircleGeometry(0.9, 16), new THREE.MeshBasicMaterial({ color: '#2a2a1e' }));
    crater.rotation.x = -Math.PI / 2; crater.position.copy(this.poolPos).setY(0.015); this.scene.add(crater);
    const to = new THREE.Vector3(x * TILE, 0, y * TILE); const dx = to.x - this.poolPos.x, dz = to.z - this.poolPos.z;
    this.poolPos.copy(to);
    this.poolMesh.position.copy(to).setY(0.02); this.poolLight.position.copy(to).setY(0.6);
    for (const c of this.crystals) { c.position.x += dx; c.position.z += dz; }
    this.bugGuide?.setPool({ x, y }); this.faun?.setPool({ x, y }); this.heeshee?.setPool({ x, y });
  }
  /** Finite deposits share their liquid texture; confirmations only move the liquid surface. */
  setDeposits(pools, currentPoolId) {
    this.deposits ||= new Map();
    this.poolMesh.visible = false;
    for (const crystal of this.crystals) crystal.visible = false;
    const visible = pools.filter((p) => p.quantity !== null || p.id === currentPoolId);
    const ids = new Set(visible.map((p) => p.id));
    for (const [id, deposit] of this.deposits) if (!ids.has(id)) {
      this.scene.remove(deposit.group); disposeMeshes(deposit.group, false); this.deposits.delete(id);
    }
    for (const pool of visible) {
      let deposit = this.deposits.get(pool.id);
      if (!deposit) {
        const group = new THREE.Group(); group.name = `mine-deposit-${pool.id}`;
        const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.68, 1, 20, 1, true), new THREE.MeshLambertMaterial({ map: this.wallMaterial.map, color: '#66704c', emissive: '#111a08', side: THREE.BackSide }));
        const bottom = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshLambertMaterial({ color: '#28321c', emissive: '#0b1506' }));
        const rim = new THREE.Mesh(new THREE.RingGeometry(1, 1.08, 20), new THREE.MeshLambertMaterial({ color: '#53643a', emissive: '#172509' }));
        const liquid = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ map: this.poolTex, color: '#ffffff' }));
        for (const mesh of [bottom, rim, liquid]) mesh.rotation.x = -Math.PI / 2;
        rim.position.y = 0.012;
        group.add(wall, bottom, rim, liquid); this.scene.add(group);
        deposit = { group, wall, bottom, rim, liquid }; this.deposits.set(pool.id, deposit);
      }
      const units = pool.quantity > 0 ? pool.quantity : 35;
      const radius = 0.48 + Math.min(100, units) * 0.0052;
      const depth = pool.quantity === 0 ? 0.18 : 0.16 + Math.min(100, units) * 0.005;
      const fraction = pool.quantity === null ? 0.6 : pool.quantity > 0 ? Math.max(0, Math.min(1, pool.remaining / pool.quantity)) : 0;
      deposit.radius = radius; deposit.depth = depth;
      deposit.group.position.set(pool.x * TILE, 0, pool.y * TILE);
      deposit.wall.scale.set(radius, depth, radius); deposit.wall.position.y = -depth / 2;
      deposit.bottom.scale.setScalar(radius * 0.68); deposit.bottom.position.y = -depth + 0.005;
      deposit.rim.scale.setScalar(radius);
      deposit.liquid.position.y = -depth + 0.015 + fraction * (depth - 0.07);
      deposit.liquid.scale.setScalar(radius * (0.68 + 0.32 * (deposit.liquid.position.y + depth) / depth) * 0.98);
      deposit.liquid.visible = pool.quantity !== null && pool.remaining > 0; // damp (no liquid) until the server has filled it in: what you see is what you can mine
      deposit.liquid.material.color.set(pool.quantity === null ? '#8a9a6a' : '#ffffff'); // not looked at yet: duller
      deposit.liquid.material.fog = !this.horror?.target; // Horror Night: acid you can mine still glows through the dark
    }
    const floorKey = visible.map((p) => `${p.id}:${p.x},${p.y}:${this.deposits.get(p.id).radius}`).join('|');
    if (floorKey !== this.depositFloorKey) {
      this.depositFloorKey = floorKey;
      const extent = this.maze.size * TILE, half = extent / 2, center = (this.maze.size - 1) * TILE / 2;
      const shape = new THREE.Shape();
      shape.moveTo(-half, -half); shape.lineTo(half, -half); shape.lineTo(half, half); shape.lineTo(-half, half); shape.closePath();
      for (const pool of visible) {
        const hole = new THREE.Path();
        hole.absarc(pool.x * TILE - center, center - pool.y * TILE, this.deposits.get(pool.id).radius, 0, Math.PI * 2, true);
        shape.holes.push(hole);
      }
      const geometry = new THREE.ShapeGeometry(shape, 5), position = geometry.attributes.position, uv = geometry.attributes.uv;
      for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / extent + 0.5, position.getY(i) / extent + 0.5);
      this.floor.geometry.dispose(); this.floor.geometry = geometry;
      const tiles = new Set(visible.map((p) => `${p.x},${p.y}`));
      for (const glint of this.puddleGlints || []) glint.visible = !tiles.has(glint.userData.tile);
    }
    const target = pools.find((p) => p.id === currentPoolId);
    this.hasPoolTarget = !!target; // the pool light stays in the scene (dark with no target): adding or removing a light stalls a frame
    if (target) {
      this.poolPos.set(target.x * TILE, 0, target.y * TILE);
      this.poolLight.position.copy(this.poolPos).setY(0.6);
      this.maze.pool = { x: target.x, y: target.y };
      if (this.stalker) this.stalker.pool = this.maze.pool;
      this.faun?.setPool(this.maze.pool); this.heeshee?.setPool(this.maze.pool);
      this.bugGuide?.setPool(this.maze.pool);
    }
  }
  /** v30: this shift's egg (only when the server put one in it). Against a wall, never in the way: no collision. */
  addEgg(spot) {
    const g = new THREE.Group();
    const tex = canvasTex(32, 32, (c, w, h) => { c.fillStyle = '#e6d8b8'; c.fillRect(0, 0, w, h); for (let i = 0; i < 46; i++) { c.fillStyle = i % 3 ? '#6a4a2a' : '#5a9a3a'; c.fillRect(Math.floor(Math.random() * w), Math.floor(Math.random() * h), 2, 2); } });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshLambertMaterial({ map: tex, emissive: new THREE.Color('#4a3a1a') }));
    mesh.scale.set(1, 1.32, 1); mesh.position.y = 0.3; g.add(mesh);
    const nest = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.08, 5, 10), new THREE.MeshLambertMaterial({ color: '#7a5a22', emissive: new THREE.Color('#1a1206') }));
    nest.rotation.x = -Math.PI / 2; nest.position.y = 0.07; g.add(nest);
    const light = new THREE.PointLight('#ffd890', 2.4, 3.4); light.position.set(0, 0.8, 0); g.add(light);
    g.position.set((spot.x + spot.ox) * TILE, 0, (spot.y + spot.oy) * TILE);
    this.scene.add(g); this.egg = { group: g, mesh, light, gone: 0, goneAt: 0 };
  }
  /** Things other people left down here (see finds.js), each against the wall its spot names. Scenery: no collision. */
  addFinds(spots) {
    for (const s of spots) {
      const g = buildFind(s.id, canvasTex, (this.acid || plainAcid)('#8dff5a')); if (!g) continue;
      g.position.set((s.x + s.dx / 2) * TILE, 0, (s.y + s.dy / 2) * TILE); g.rotation.y = Math.atan2(-s.dx, -s.dy);
      g.name = `mine-find-${s.id}`; this.scene.add(g);
    }
  }
  eggView() {
    if (!this.egg || this.egg.gone) return { dist: 99, facing: -1 };
    const p = this.egg.group.position, dx = p.x - this.pos.x, dz = p.z - this.pos.y, d = Math.hypot(dx, dz) || 1;
    return { dist: d, facing: (-Math.sin(this.yaw) * dx + -Math.cos(this.yaw) * dz) / d };
  }
  /** 'take': it lifts toward you and is gone. 'sink': it settles into a crack in the floor. */
  removeEgg(how) { if (this.egg && !this.egg.gone) { this.egg.gone = how === 'take' ? 1 : 2; this.egg.goneAt = performance.now(); } }
  hitsEgg(clientX, clientY) {
    if (!this.egg || this.egg.gone) return false;
    const r = this.renderer.domElement.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.camera);
    const hit = this.raycaster.intersectObject(this.egg.mesh, false)[0];
    return !!hit && hit.distance < 3.5;
  }
  stepEgg(now) {
    const e = this.egg; if (!e || !e.group.visible) return;
    if (!e.gone) { e.mesh.rotation.z = this.reduce ? 0 : Math.sin(now / 160) * 0.16 * Math.max(0, Math.sin(now / 1300)); e.light.intensity = 2.2 + (this.reduce ? 0 : Math.sin(now / 500) * 0.4); return; }
    const a = Math.min(1, (now - e.goneAt) / (this.reduce ? 1 : 650));
    if (e.gone === 1) { e.group.position.y = a * 1.1; e.group.scale.setScalar(1 - a * 0.7); } else { e.group.position.y = -a * 0.45; e.light.intensity = 2.2 * (1 - a); }
    if (a >= 1) e.group.visible = false;
  }
  /** Nearby entrance controls must be on this side of the wall, with clear tunnel between you and them. */
  entranceView(target) {
    const unavailable = { dist: 99, facing: -1 };
    if (!target) return unavailable;
    const p = target.group.position, dx = p.x - this.pos.x, dz = p.z - this.pos.y, d = Math.hypot(dx, dz) || 1;
    if (d >= 2.1 || dx * target.normal.x + dz * target.normal.y >= 0) return unavailable;
    if (this.maze.grid[Math.round(this.pos.y / TILE)]?.[Math.round(this.pos.x / TILE)] !== 0 || !lineOfSight(this.maze.grid, this.pos.x, this.pos.y, p.x, p.z)) return unavailable;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    return { dist: d, facing: (fx * dx + fz * dz) / d };
  }
  doorView() { return this.entranceView(this.door); }
  /** The Doors of Durin, if this shaft has them: same rules as the mine door (this side, clear tunnel, within reach). */
  moriaView() { return this.entranceView(this.moria); }
  /** Standing close to the closed Doors, on their side, with clear tunnel between: they hear what you type. */
  moriaHears() {
    const m = this.moria; if (!m || m.state !== 'closed') return false;
    const p = m.group.position, dx = p.x - this.pos.x, dz = p.z - this.pos.y;
    if (!hearsWord(Math.hypot(dx, dz)) || dx * m.normal.x + dz * m.normal.y >= 0) return false;
    return lineOfSight(this.maze.grid, this.pos.x, this.pos.y, p.x, p.z);
  }
  hitsMoria(clientX, clientY) { return !!this.moria && this.hitsEntrance(this.moria, clientX, clientY, this.moria.state === 'closed' ? MORIA_HEAR : 2.1); }
  /** Mellon: the lines flare and the leaves grind open. Walking into the doorway then fires onEvent('moria-enter'). */
  openMoria() {
    const m = this.moria; if (!m || m.state !== 'closed') return false;
    m.state = 'open'; m.flare = 1; m.opening = performance.now();
    if (!this.reduce) this.shake = Math.max(this.shake || 0, 0.6);
    return true;
  }
  /** Back out of the chamber: stand on the tunnel tile facing away from the Doors, which are shut again. */
  moriaReturn() {
    const m = this.moria; if (!m) return;
    m.state = 'closed'; m.opening = null; m.open = 0; m.flare = 0;
    this.pos.set(m.at.x * TILE, m.at.y * TILE);
    this.yaw = Math.atan2(m.at.dx, m.at.dy); this.pitch = 0; // facing back down the tunnel
    this.input.f = this.input.s = this.input.t = 0; this.input.run = false; this.dash = null;
  }
  /** One frame of the Doors, and whether you have just walked into them while they stand open. */
  stepMoria(now, dt) {
    const m = this.moria;
    // How far you stand from the closed Doors, on their side of the wall: they fade in and out with it.
    const q = m.group.position;
    m.dist = Math.hypot(q.x - this.pos.x, q.z - this.pos.y);
    stepMoriaDoor(m, now, dt, this.reduce);
    if (m.state !== 'open' || m.open < 0.6) return;
    const p = m.group.position, vx = p.x - this.pos.x, vz = p.z - this.pos.y;
    const away = -(vx * m.normal.x + vz * m.normal.y), across = Math.abs(vx * m.normal.y - vz * m.normal.x);
    const view = this.entranceView(m);
    if (away < RADIUS + 0.25 && across < 0.62 && this.input.f > 0 && view.facing > 0.45) { m.state = 'entered'; this.onEvent?.('moria-enter'); }
  }
  liftView() { return this.entranceView(this.lift); }
  hitsEntrance(target, clientX, clientY, maxDist = 2.1) {
    const view = this.entranceView(target);
    if (view.dist >= maxDist || view.facing <= 0) return false;
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(v, this.camera);
    return this.raycaster.intersectObject(target.slab, false).length > 0;
  }
  hitsDoor(clientX, clientY) { return this.hitsEntrance(this.door, clientX, clientY); }
  hitsLift(clientX, clientY) { return this.hitsEntrance(this.lift, clientX, clientY); }
  /** Behind the door: stop drawing (and stop the visitor) until you come back. The shift clock is the server's and keeps going. */
  setPaused(p) {
    if (p === !!this.paused) return;
    this.paused = p;
    if (p) cancelAnimationFrame(this.raf); else { this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); }
  }
  distanceToPool() { return this.deposits && !this.hasPoolTarget ? 99 : Math.hypot(this.pos.x - this.poolPos.x, this.pos.y - this.poolPos.z); }
  /** Tiles to walk to the current pool through the tunnels: what the geiger reads. Reach stays straight-line (distanceToPool). */
  pathToPool() {
    if (this.deposits && !this.hasPoolTarget) return 99;
    const x = Math.round(this.poolPos.x / TILE), y = Math.round(this.poolPos.z / TILE), key = `${x},${y}`;
    if (this.poolDistKey !== key) { this.poolDistKey = key; this.poolDist = distFrom(this.maze.grid, x, y); }
    return pathSteps(this.poolDist, this.pos.x / TILE, this.pos.y / TILE);
  }
  /** The wrecked geiger's target (tiles), or null for the honest one. */
  setDecoy(p) { this.decoy = p ? { x: p.x, y: p.y } : null; }
  pathToDecoy() {
    const key = this.decoy.x + ',' + this.decoy.y;
    if (this.decoyKey !== key) { this.decoyKey = key; this.decoyDist = distFrom(this.maze.grid, this.decoy.x, this.decoy.y); }
    return pathSteps(this.decoyDist, this.pos.x / TILE, this.pos.y / TILE);
  }
  facingToDecoy() { return geigerFacing(this.decoyDist, this.pos.x / TILE, this.pos.y / TILE, this.yaw); }
  /**
   * The tamperers (tamperer.js): they rush you, turn you to face them, tip your head up at them, shove you back a
   * step at a time with the camera knocked sideways, then run. Reduced motion keeps the hold but drops the shaking.
   */
  updateTamperer(now, dt, moved) {
    const tp = this.tamperer, m = this.tampererMesh; if (!tp || !m) return;
    const busy = !!(this.mining || this.dance || this.covered || this.chasing || this.dash || this.paused || this.stalker?.present || this.heeshee?.state === 'lunging' || this.bugCarried);
    tp.update(dt, { x: this.pos.x, z: this.pos.y, yaw: this.yaw, elapsedMs: Date.now() - this.localStart, moved, busy });
    while (tp.events.length) {
      const ev = tp.events.shift();
      if (ev === 'rush' && this.defense?.intercept('tamperer', tp, m)) {
        tp.state = 'gone';
        continue;
      }
      if (ev === 'grab' || ev === 'shove') {
        if (!this.reduce) { this.shake = Math.max(this.shake, ev === 'grab' ? 1.6 : 1.2); this.tamperRoll = (Math.random() < 0.5 ? -1 : 1) * (0.1 + Math.random() * 0.12); }
        const dx = this.pos.x - tp.x, dz = this.pos.y - tp.z, L = Math.hypot(dx, dz) || 1, k = ev === 'grab' ? 0.3 : 0.2;
        const nx = this.pos.x + dx / L * k, nz = this.pos.y + dz / L * k;
        if (!this.blocked(nx, nz)) this.pos.set(nx, nz);
      }
      this.onEvent?.('tamper-' + ev);
    }
    const ease = (k) => 1 - Math.exp(-dt * k);
    const g = m.group;
    if (!tp.present) { g.visible = false; this.tamperLook += (0 - this.tamperLook) * ease(6); this.tamperRoll += (0 - this.tamperRoll) * ease(6); return; }
    if (tp.holding) {
      const want = Math.atan2(-(tp.x - this.pos.x), -(tp.z - this.pos.y));
      let d = want - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (this.reduce ? 1 : ease(tp.state === 'rush' ? 9 : 14));
      this.tamperLook += (0.36 - this.tamperLook) * (this.reduce ? 1 : ease(7));
      if (!this.reduce) this.shake = Math.max(this.shake, 0.45); // they never quite stop rattling you
    } else this.tamperLook += (0 - this.tamperLook) * ease(4);
    this.tamperRoll += (0 - this.tamperRoll) * ease(5);
    const toMe = Math.hypot(this.pos.x - tp.x, this.pos.y - tp.z) || 1, lunge = this.reduce ? 0 : tp.lurch * 0.32;
    g.visible = true;
    g.position.set(tp.x + (this.pos.x - tp.x) / toMe * lunge, tp.state === 'flee' && !this.reduce ? Math.abs(Math.sin(now / 75)) * 0.1 : 0, tp.z + (this.pos.y - tp.z) / toMe * lunge);
    g.rotation.y = this.yaw;
    const running = tp.state === 'flee' ? tp.t : 0;
    const lean = this.reduce ? 0 : tp.state === 'rough' ? Math.sin(now / 85) * 0.05 + tp.lurch * 0.08 : tp.state === 'flee' ? Math.sin(now / 55) * 0.05 : 0;
    m.setTurn?.(tp.state === 'flee' ? (this.reduce ? 1 : running / 0.26) : 0, lean); // they whip round: a quarter second and you see their back as they sprint off
    if (tp.state === 'flee' && !this.reduce) g.position.y += Math.abs(Math.sin(now / 95)) * 0.08; // the run
    m.group.scale.setScalar(1 + (this.reduce ? 0 : tp.lurch * 0.05));
  }
  facingToPool() {
    if (this.deposits && !this.hasPoolTarget) return 0;
    return geigerFacing(this.poolDist, this.pos.x / TILE, this.pos.y / TILE, this.yaw);
  }
  loop(now) {
    if (this.paused) return;
    // Camera cuts can use longer frames without affecting collision or inputs.
    const dt = Math.min(this.momentFrame ? .12 : .05, (now - this.last) / 1000); this.last = now;
    if (now - (this.sizeCheckAt || 0) > 400) this.resize(); // belt and braces: if no resize event ever came, the next look at the box still fixes the aspect
    // The guide borrows the live camera and sprites. Leave movement, NPCs
    // and the first-person hand pass alone until the shot releases them.
    if (this.momentFrame) {
      this.momentFrame(dt);
      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(this.loop);
      return;
    }
    const startX = this.pos.x, startY = this.pos.y;
    if (!this.dance && !this.tamperer?.holding) this.yaw -= this.input.t * TURN * dt; // held by the tamperers: they turn you
    if (this.dash) { // the lunge: a straight line, eased out, and it never goes into rock
      const d = this.dash; d.t = Math.min(1, d.t + dt / d.s);
      const u = 1 - (1 - d.t) ** 3, nx = d.from.x + (d.to.x - d.from.x) * u, nz = d.from.y + (d.to.y - d.from.y) * u;
      if (!this.blocked(nx, nz)) this.pos.set(nx, nz); else d.t = 1;
      if (d.t >= 1) this.dash = null;
    } else if (this.tamperer?.holding) this.pushing = false; else this.walk(dt);
    if (this.haunt) this.stepHaunt(now, dt);
    if (this.bunk && !this.bunk.opened) this.bunk.dust.children.forEach((m, i) => (m.position.y = 0.75 - ((now / (700 + i * 41) + i * 0.17) % 1) * 1.55));
    if (this.stalker) this.updateVisitor(now, dt);
    if (this.faun) this.updateFaun(now, dt);
    if (this.heeshee) this.updateHeeshee(now, dt);
    if (this.tamperer) this.updateTamperer(now, dt, Math.hypot(this.pos.x - startX, this.pos.y - startY));
    if (this.bugGuide) this.updateBugGuide(now, dt);
    if (this.npcs.size) this.updateNpcs(now, dt);
    const serverNow = Date.now() + (this.clockSkew || 0); // a wild bug is where the server's clock says it has roamed to
    for (const wild of this.wilds.values()) {
      const wasX = wild.x, wasY = wild.y;
      if (wild.id !== this.heldWild) Object.assign(wild, wildAt(wild, serverNow)); // one its miner has squared up to waits where it is; let go, it is back on its route
      if (wild.stick) {
        if (wild.x !== wasX || wild.y !== wasY) wild.heading = Math.atan2(wild.x - wasX, wild.y - wasY);
        poseStick(wild.stick, { grid: this.maze.grid, x: wild.x * TILE, z: wild.y * TILE, heading: wild.heading || 0, now, reduce: this.reduce, tile: TILE, wallH: WALL_H, surface: wild.freezeSurface || null, animate: false });
      } else {
        wild.group.position.set(wild.x * TILE, (wild.steeze || this.reduce) ? 0 : Math.sin(now / 300) * 0.05, wild.y * TILE); wild.group.rotation.y = this.yaw;
      }
      if (wild.glow) wild.glow.intensity = BUG_GLOW * (1 - 0.35 * (this.horror?.dark || 0)); // Horror Night: its light goes down with the acid's
      if (wild.gold) wild.glow.intensity *= this.reduce ? 1.5 : 1.5 + Math.sin(now / 520) * 0.2; // a rare: a soft gold light, barely breathing
      if (wild.sparks) { // a legendary: its light runs through the rainbow and pulses, and sparks rise off it (one still colour under reduced motion)
        wild.glow.intensity *= this.reduce ? 2.2 : 2.2 + Math.sin(now / 260) * 0.9;
        if (!this.reduce) wild.glow.color.setHSL((now / 3600) % 1, 0.85, 0.62);
      }
    }
    if (this.horror) this.updateHorror(now, dt);
    this.miners?.update(dt, now, this.yaw);
    const swing = this.mining ? Math.sin(now / 70) * 0.04 : 0;
    // v89: dancing pulls the camera out in front of you; stopping brings it straight back behind your eyes
    const target = this.dance ? 1 : 0;
    this.danceBlend = this.reduce ? target : (this.danceBlend || 0) + (target - (this.danceBlend || 0)) * (1 - Math.exp(-dt * 7));
    if (this.self) {
      const show = this.danceBlend > 0.02 && (this.dance || this.danceBlend > 0.3);
      this.self.group.visible = !!show;
      if (show) {
        this.self.group.position.set(this.pos.x, 0, this.pos.y); this.self.group.rotation.y = this.yaw + Math.PI;
        if (this.dance) { this.danceT = (this.danceT || 0) + dt; danceStep(this.self, this.dance, this.danceT, { reduce: this.reduce }); }
      }
    }
    if (this.danceBlend > 0.001) {
      const c = this.danceCam(this.danceOrbit || 0), k = this.danceBlend;
      const fpx = this.pos.x, fpz = this.pos.y;
      this.camera.position.set(fpx + (c.x - fpx) * k, EYE + (1.45 - EYE) * k, fpz + (c.z - fpz) * k);
      if (k > 0.999) this.camera.lookAt(this.pos.x, 0.95, this.pos.y);
      else {
        const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
        this.camera.lookAt(this.pos.x, 0.95, this.pos.y);
        this.camera.quaternion.copy(q0.slerp(this.camera.quaternion.clone(), k));
      }
    } else {
      this.camera.position.set(this.pos.x, EYE + Math.sin(this.bob) * 0.045 + swing, this.pos.y);
      this.camera.rotation.set(this.pitch - (this.npcDip || 0) + this.tamperLook, this.yaw, 0, 'YXZ');
      if (this.introLook) {
        const stick = [...this.wilds.values()].find((w) => w.stick);
        if (stick) {
          const q0 = this.camera.quaternion.clone();
          this.camera.lookAt(stick.group.position);
          this.camera.quaternion.copy(q0.slerp(this.camera.quaternion, this.reduce ? 1 : 0.18));
        } else {
          this.camera.rotation.set(this.pitch - 0.7, this.yaw, 0, 'YXZ');
        }
      }
    }
    if (this.shake > 0 && !this.reduce && !this.danceBlend) {
      const s = this.shake;
      this.camera.position.x += (Math.random() - 0.5) * 0.07 * s;
      this.camera.position.y += (Math.random() - 0.5) * 0.04 * s;
      this.camera.rotation.z += (Math.random() - 0.5) * 0.035 * s;
      this.shake = Math.max(0, this.shake - dt * 3.2);
    }
    if (this.tamperRoll && !this.danceBlend) this.camera.rotation.z += this.tamperRoll; // knocked sideways, and it eases back
    let lampLevel = 16;
    if (!this.reduce && !this.lowFlash) {
      lampLevel += this.flicker * 0.65 * Math.sin(now / 1450);
      lampLevel -= 1.2 * Math.max(this.dreadLevel || 0, this.heesheeNear);
      if (this.introDim) lampLevel -= 1.2;
    }
    const night = this.horror;
    // Keep enough light to navigate even when the beam is too weak to drive off the crew.
    if (night?.target) lampLevel *= 1 - night.dark * (0.62 - 0.45 * night.lamp);
    const lampTarget = lampLevel * this.lampPower;
    this.lamp.intensity += (lampTarget - this.lamp.intensity) * (1 - Math.exp(-dt * 3.5));

    if (this.purpleLight) { // a slow breath
      const k = this.reduce ? 0 : Math.sin(now / 1100);
      this.purpleLight.intensity = (this.purpleCalls ? 24 : 18) + k * 2; this.purpleEye.scale.setScalar(1 + k * 0.12);
      if (this.purpleRing) { const c = this.reduce ? 0.5 : (now / 1800) % 1; this.purpleRing.scale.setScalar(1 + c * 0.35); this.purpleRing.material.opacity = this.reduce ? 0.35 : 0.45 * (1 - c); }
    }
    this.poolLight.intensity = this.deposits && !this.hasPoolTarget ? 0 : this.acidIn ? 11 + (this.reduce ? 0 : Math.sin(now / 1000) * 0.85) : 1.6;
    if (night?.target) this.poolLight.intensity *= 1 - night.dark * 0.35;
    if (this.acidIn && !this.reduce) this.poolTex.offset.set(now / 9000, now / 13000);
    if (this.door) { const k = this.reduce ? 0.7 : 0.55 + 0.25 * Math.sin(now / 700); this.door.seamMat.opacity = k; this.doorLight.intensity = 1.2 + k; }
    if (this.moria) this.stepMoria(now, dt);
    for (const d of this.drops) {
      if (d.wait > 0) { d.wait -= dt; d.y = WALL_H - .02; }
      else {
        d.v += 9.8 * dt; d.y -= d.v * dt;
        if (d.y < 0) { d.v = 0; d.wait = .6 + Math.random() * 3; d.y = WALL_H; }
      }
      d.matrix.elements[13] = d.y; // Y translation only
    }
    this.stepEgg(now);
    // A wrecked geiger (the tamperers) reads a decoy deep in the mine instead of the pool; reach and mining stay real.
    if (this.decoy) this.onNear?.(this.distanceToPool(), this.pathToDecoy(), this.facingToDecoy());
    else this.onNear?.(this.distanceToPool(), this.pathToPool(), this.facingToPool());
    this.defense?.step(now, dt);
    // Under a bug battle or the map only the dimmed edges show: keep them alive at about 10 frames a second, not 144.
    const draw = !this.covered || now - (this.drawnAt || 0) >= 100;
    if (draw) { this.drawnAt = now; this.renderer.render(this.scene, this.camera); }
    if (this.hands) {
      stepMineHands(this.hands, dt, { distance: Math.hypot(this.pos.x - startX, this.pos.y - startY), mining: this.mining, hidden: !!this.dance || this.danceBlend > .001 || !!this.hideHands || !!this.tamperer?.holding, reduce: this.reduce });
      if (draw && this.hands.group.visible) {
        drawMineHands(this.hands, this.renderer);
      }
    }
    this.raf = requestAnimationFrame(this.loop);
  }
  /**
   * Horror Night (horror.js): `crew` and `flicker` come from the page. Nothing changes until lightsOut(); then the
   * fog closes in, the ambient light all but goes, the lamp flickers and the crew start to come. Cosmetic only:
   * the crew have no body (blocked() never sees them) and the acid keeps glowing.
   */
  setHorror({ crew, flicker }) { this.horror = { crew, flicker, dark: 0, target: 0, lamp: 1, meshes: new Map() }; }
  lightsOut() {
    const h = this.horror; if (!h || h.target) return;
    h.target = 1; h.crew.start();
    for (const d of this.deposits?.values() || []) { d.liquid.material.fog = false; d.liquid.material.needsUpdate = true; }
  }
  defendJump() {
    if (!this.defense?.ready || this.defense.guards || !this.horror) return false;
    // The mining scare normally fills the screen. Give it a body here so
    // the guide can run it off without covering the controls.
    const meshes = this.horror.meshes;
    if (!meshes.has('jump')) {
      const ghost = buildCrewMember();
      meshes.set('jump', ghost);
      this.scene.add(ghost.group);
    }
    return this.defense.intercept('crew', null, meshes.get('jump'));
  }
  updateHorror(now, dt) {
    const h = this.horror; if (!h.target) return;
    h.dark = Math.min(1, h.dark + dt / 1.4);
    const k = h.dark, b = this.base, fog = this.scene.fog;
    fog.near = b.fogNear + (0.6 - b.fogNear) * k;
    fog.far = b.fogFar + (Math.min(b.fogFar, 6.5) - b.fogFar) * k;
    this.lamp.distance = b.lampReach + (Math.min(b.lampReach, 7.5) - b.lampReach) * k;
    this.ambientLight.intensity = b.ambient * (1 - 0.9 * k);
    h.lamp = h.flicker.step(dt);
    h.crew.update(dt, { x: this.pos.x, z: this.pos.y, yaw: this.yaw, lamp: h.lamp });
    while (h.crew.events.length) this.onEvent?.(`crew-${h.crew.events.shift().kind}`);
    for (const m of h.crew.members) {
      let mesh = h.meshes.get(m.id);
      if (!mesh) { mesh = buildCrewMember(); h.meshes.set(m.id, mesh); this.scene.add(mesh.group); }
      if (m.state === 'in' && m.los && m.dist <= 3.25 && this.defense?.intercept('crew', m, mesh)) m.state = 'vanish';
      const g = mesh.group, there = m.state !== 'gone' && m.dist < fog.far + 2.5;
      g.visible = there;
      if (!there) continue;
      g.position.set(m.x, m.moving && !this.reduce ? Math.abs(Math.sin(now / 170 + m.id)) * 0.03 : 0, m.z);
      g.rotation.y = m.facing;
      mesh.head.rotation.z = m.tilt;
      // faces don't fog out, but they do fade with distance and when the lamp drops: a pale smile, then just the smile
      const shade = Math.max(0.18, (1 - m.dist / (fog.far + 3)) * (0.45 + 0.55 * h.lamp));
      for (const mat of mesh.mats) { mat.opacity = m.alpha; if (mat.map) mat.color.setScalar(Math.min(1, shade + 0.25)); else if (mat.isMeshBasicMaterial) mat.color.setRGB(0.81 * shade, 0.78 * shade, 0.7 * shade); }
    }
  }
  dispose() {
    cancelAnimationFrame(this.raf);
    this.stopWatching?.();
    this.miners?.dispose();
    if (this.haunt) this.endHaunt();
    if (this.bunk) this.dropBunkmanji();
    if (this.self) { this.scene.remove(this.self.group); disposeMeshes(this.self.group); this.self = null; }
    this.tampererMesh?.dispose?.();
    if (this.hands) { disposeMeshes(this.hands.scene); disposeMeshes(this.hands.blit, false); this.hands.target.dispose(); this.hands = null; }
    if (this.horror) for (const m of this.horror.meshes.values()) { this.scene.remove(m.group); disposeCrewMember(m); }
    disposeMeshes(this.scene);
    this.renderer.dispose();
  }
}
export { MINE_REACH } from './vein.js';
