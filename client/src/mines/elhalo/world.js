// EL HALO: the canyon. Drawn from the shared map (server/elhalo/map.js) so what you see is what the server collides
// with: a long box canyon at sunset, cliff walls, a shallow creek winding down the middle over rolling grass, an adobe
// fort at each end, and three open buildings: la misión (bell tower), La Michoacana (a pink-and-white paletería with
// its hand-painted sign and freezer cases) and la mansión. The ground and the cliffs are smooth and wear surfaces
// painted at load (textures.js); the town is a few hundred boxes merged into a handful of meshes, plaster-grained,
// with clay-tiled roofs. No boards anywhere: every door and window is open.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { frost } from './winter.js';
import { BOUNDS, BUFADORA, BUILDINGS, MAP, OPENINGS, STATIONS, FORT_BARRELS, ENEMY_SPAWNS, TUNNELS, TRUCK_PATH, DAM, MINE_RAMP, GATEHOUSE, APRON, CREST_WALL, GUN_DECK, GUN_SLAB, SPILL_SLAB, DAM_WALLS, damBack, damPoint, wallAt, VOIDS, SECRET_HOLES, CASES, START_BELL, TOWER, CAVE, CAVE_SPURS, RIDGE_RAMP, RIDGE_PASS, RIDGE_FACE, CANYON_POLY, CANYON_WALLS, creekX, creekWaterY, terrain, groundAt, fortRects, canyonSpanX, canyonOutDist, pointInPoly, segHitsRect, rng } from '../../../../server/elhalo/map.js';
import { mission } from './mision.js';
import { buildBufadora } from './bufadora.js';
import { logoCanvas, signCanvas } from './michoacana.js';
import { landscape } from './panteon.js';
import { portal, sandstone, sandstoneShelf, ridgeStone, abutment, carveEastWorks } from './scenery.js';
import { railClearance } from './railPaths.js';
import { secretParts, buildSecrets } from './secrets.js';
import { buildFlood } from './flood.js';
import { GROUNDED } from './models.js';
import { battlefield } from './combatArt.js';
import { daylight, eastBluffs, sandstoneCut, roadShoulders, sediment, trail } from './showcase.js';
import { pricklyPear, saguaro, undergrowth, cactusSkin } from './flora.js';
import { joshuaTree, brokenAdobe, roadsideCover } from './desert.js';
import { finish, townGeometry, supplyCase, supplyPlaque } from './townSurfaces.js';
import { buildTextures, groundMaterial, grainMaterial, rockMaterial, fbm2 } from './textures.js';

import { canyonAir } from './weather.js';
import { canyonLight } from './canyonLight.js';
export { BOUNDS, terrain };
// Late afternoon: the sun stands over the west rim, a little to the south, so the rim throws a ragged shadow across
// the west third of the floor and every box shows three tones. At night the same light swings round to the moon.
const LANTERNS = [...porchLights, [0, 7.6, -48], [0, 7.6, 48], [TOWER.x1-.3, TOWER.h+3.66, TOWER.z1-.32]];
const SUN_DIR = new THREE.Vector3(-0.64, 0.72, 0.28).normalize();
const MOON_DIR = new THREE.Vector3(60, 70, -80).normalize();
const HAZE = [0.807, 0.376, 0.235]; // the horizon by day, and so the fog
const MIST = [0.014, 0.024, 0.062]; // and by night: moonlit mist, not a black wall
export const PICADO = [[0.95, 0.2, 0.55], [1, 0.62, 0.1], [0.2, 0.75, 0.85], [0.55, 0.85, 0.2], [0.98, 0.9, 0.2], [0.6, 0.35, 0.9]];
const C = {
  // (the old light was orange enough to colour pale rock by itself; under a whiter sun the rock and ground carry their own)
  grass: [0.6, 0.57, 0.25], grass2: [0.53, 0.52, 0.22], dry: [0.78, 0.6, 0.32], sand: [0.86, 0.66, 0.4], mud: [0.5, 0.34, 0.22],
  rock: [0.62, 0.34, 0.23], rock2: [0.72, 0.41, 0.26], rock3: [0.52, 0.27, 0.2], tile: [0.78, 0.42, 0.28], tile2: [0.7, 0.36, 0.24],
  wood: [0.42, 0.26, 0.15], dark: [0.16, 0.09, 0.07], roof: [0.72, 0.3, 0.2], cactus: [0.32, 0.55, 0.3], agave: [0.45, 0.62, 0.55],
  // sandstone strata and talus: warm, sunlit, never a dark foot band
  scree: [0.80, 0.57, 0.31], dirt: [0.68, 0.48, 0.26],
  stoneA: [0.78, 0.44, 0.25], stoneB: [0.86, 0.55, 0.32], stoneC: [0.70, 0.35, 0.19], stoneD: [0.90, 0.64, 0.37],
};
const MPINK = [0.98, 0.52, 0.72], MWHITE = [0.99, 0.97, 0.95];
const WALL = { mision: [0.96, 0.91, 0.82], michoacana: MPINK, mansion: [0.98, 0.7, 0.68], norte: [0.84, 0.64, 0.44], sur: [0.84, 0.64, 0.44] };

function paint(g, c) {
  g = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// Shadows by tier: 'live' (desktop: a sun shadow map drawn every frame, so the horde casts too), 'still' (weaker
// laptops and tablets: the same map drawn once for the town and cliffs), 'baked' (phones: no shadow map at run time,
// the ground carries a shade texture painted once at load). Everyone gets a soft blob under each character.
const floorOf = (id) => OPENINGS.find((o) => o.b === id)?.y ?? fortRects.find((q) => q.id === id)?.y ?? 0;

const FORT_BUNTING = 3.5; // cord height over a fort's wall top: the flags clear the merlons and hang over a defender's head
export function picadoSpans() {
  const mis = BUILDINGS.find((b) => b.id === 'mision'), misY = floorOf('mision');
  const mich = BUILDINGS.find((b) => b.id === 'michoacana'), michY = floorOf('michoacana');
  const man = BUILDINGS.find((b) => b.id === 'mansion'), manY = floorOf('mansion');
  const midZ = (mich.z0 + mich.z1) / 2;
  const spans = [
    // La Misión east facade brackets flanking the rose-window gable
    // (the wind swings a flag's free edge to the left of a -> end, so facade spans run with the wall on their right)
    { b: 'mision', a: [mis.x1 + .45, misY + 4.85, -27.65], end: [mis.x1 + .45, misY + 4.85, -31.28] },
    { b: 'mision', a: [mis.x1 + .45, misY + 4.85, -18.72], end: [mis.x1 + .45, misY + 4.85, -22.35] },
    // La Michoacana storefront
    { b: 'michoacana', a: [mich.x1 + 0.12, michY + 4.18, midZ + 4.78], end: [mich.x1 + 0.12, michY + 4.18, midZ + 3.62] },
    { b: 'michoacana', a: [mich.x1 + 0.12, michY + 4.18, midZ - 3.62], end: [mich.x1 + 0.12, michY + 4.18, midZ - 4.78] },
    // La Mansión porch columns & upper eave pilasters
    { b: 'mansion', a: [man.x1 + 0.6, manY + 2.74, 23.0], end: [man.x1 + 0.6, manY + 2.74, 25.6] },
    { b: 'mansion', a: [man.x1 + 0.6, manY + 2.74, 30.4], end: [man.x1 + 0.6, manY + 2.74, 33.0] },
    { b: 'mansion', a: [man.x1 + 0.14, manY + 5.75, 33.8], end: [man.x1 + 0.14, manY + 5.75, 22.2] },
  ];
  for (const f of fortRects) {
    const zFront = f.id === 'norte' ? -48.35 : 57.65;
    spans.push({ b: f.id, a: [-5.75, f.y + f.h + FORT_BUNTING, zFront], end: [5.75, f.y + f.h + FORT_BUNTING, zFront] });
  }
  return spans;
}

import { surface } from './ultra.js';
import { porchLights, portales, cargoStack, sidePorch } from './portales.js';
import { lintel, brushField, riverGardens, stationLights } from './ultraLandscape.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export function buildWorld(scene, { surfaces = null, lowEnd = false, tier = lowEnd ? 'low' : 'high', touch = false, reduceMotion = false } = {}) {
  const shadows = tier === 'low' ? 'baked' : (tier === 'high' || tier === 'ultra') && !touch ? 'live' : 'still';
  const R = rng(1987);
  const patch=[], gardenParts=[];
  const parts = [];
  const timber = new Set([C.wood,C.dark]);
  const enamel = new Set();
  const box = (x0, x1, y0, y1, z0, z1, col, surface) => { const size=[x1-x0,y1-y0,z1-z0];
    const g = surfaces && Math.min(...size)>.107 && Math.max(...size)<12
      ? new RoundedBoxGeometry(...size,2,Math.min(.046,Math.min(...size)*.14))
      : new THREE.BoxGeometry(...size);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); const part = paint(g,col);
    part.userData.finish = surface ?? (timber.has(col) ? (y1-y0 > Math.max(x1-x0,z1-z0) ? finish.boards : finish.beam)
      : enamel.has(col) ? finish.enamel : 0);
    parts.push(part);
  };
  const cyl = (x, z, r0, r1, y0, y1, col, seg = 10) => { const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, seg); g.translate(x, (y0 + y1) / 2, z); parts.push(paint(g, col)); };
  const pick = (arr) => arr[Math.floor(R() * arr.length)];
  const tint = (c, k) => c.map((v) => Math.min(1, v * k));
  const indoors = (c) => (shadows === 'baked' ? [c[0] * 0.5, c[1] * 0.52, c[2] * 0.72] : c); // where no shadow map can do it

  // ---- walls, sills, lintels, roofs, the tower, fort decks and stairs, straight from the map
  // A painted band along the foot of each wall (a guardapolvo, as on any street in Mexico), standing a finger proud;
  // clay tiles on the roofs, laid a hand past the walls as eaves.
  const DADO = { mision: [0.66, 0.3, 0.18], mansion: [0.72, 0.33, 0.38], norte: tint(WALL.norte, 0.78), sur: tint(WALL.sur, 0.78) }, DADO_H = 0.85;
  const roofParts = [];
  const tiled = (x0, x1, y0, y1, z0, z1, col) => {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, p.getX(i) / 1.3, p.getZ(i) / 1.3); else if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, p.getZ(i) / 1.3, p.getY(i) / 1.3); else uv.setXY(i, p.getX(i) / 1.3, p.getY(i) / 1.3);
      c.set(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); roofParts.push(g);
  };
  for (const b of MAP.boxes) {
    if (b.k === 'motor' || b.k === 'grate' || b.k === 'cave_rock' || b.k === 'cave_roof' || b.k === 'ridge_face') continue;
    if (b.k === 'crate') { cargoStack(b,box,parts,paint); continue; }
    if (['stoneStep','footbridge','bridgeRail','outcrop','overhang','cave_brow','cave_fin','tomb','gardenWall','bench','benchBack'].includes(b.k)) continue;
    if (b.k === 'gable') continue; // continuous curved profile in mission()
    if (b.k === 'roof' && b.b === 'mision') {
      // Clay on top, pale plaster below. Keep tiles behind the stone facade.
      box(b.x0,b.x1,b.y0,b.y1-.09,b.z0,b.z1,[1,.9,.72],finish.stucco);
      tiled(b.x0,b.x1,b.y1-.09,b.y1,b.z0,b.z1,[1,.94,.85]);
      continue;
    }
    if (b.k === 'tstep') {
      box(b.x0,b.x1,b.y0,b.y1-.075,b.z0,b.z1,[.62,.39,.21],finish.stucco);
      box(b.x0,b.x1,b.y1-.075,b.y1,b.z0,b.z1,[.95,.76,.5],finish.tile);
      continue;
    }
    if (b.k === 'barricade' || b.k === 'freight') {
      roadsideCover(b,box,parts,paint);
      if (b.k==='barricade' || b.count===2) {
        parts.push(undergrowth({x:b.x1+.35,z:b.z0,k:'shrub'},.51,lowEnd));
      }
      continue;
    }
    if (b.k === 'ruin') {
      brokenAdobe(b,box,parts,paint);
      continue;
    }
    const base = WALL[b.b] || C.sand;
    if (b.b === 'michoacana') { // pink above, white below, a white cornice; the freezer cases are drawn by hand further down
      if (b.k === 'case') continue;
      if (b.k === 'roof') { box(b.x0, b.x1, b.y0, b.y1, b.z0, b.z1, MWHITE); continue; }
      const split = b.y0 + 1.6;
      if (b.y0 < split) box(b.x0, b.x1, b.y0, Math.min(split, b.y1), b.z0, b.z1, MWHITE, b.k==='floor' ? finish.tile : finish.stucco);
      if (b.y1 > split) box(b.x0, b.x1, Math.max(split, b.y0), b.y1, b.z0, b.z1, MPINK, finish.stucco);
      if (b.k === 'wall' || b.k === 'lintel') box(b.x0 - 0.06, b.x1 + 0.06, b.y1 - 0.28, b.y1, b.z0 - 0.06, b.z1 + 0.06, MWHITE);
      continue;
    }
    const col = b.k === 'roof' ? C.roof : b.k === 'floor' ? indoors([0.6, 0.4, 0.25]) : b.k === 'rail' ? [1, 1, 1] : b.k === 'step' ? tint(base, 0.85) : (b.k === 'deck') ? tint(base, 0.92) : b.k === 'parapet' ? tint(base, 0.96) : b.k === 'sill' ? tint(base, 0.9) : (b.k === 'lintel' || b.k === 'tower_cap' || b.k === 'clock') ? tint(base, 0.95) : base;
    if (b.k === 'roof') { tiled(b.x0 - 0.16, b.x1 + 0.16, b.y0, b.y1, b.z0 - 0.16, b.z1 + 0.16, [1, 0.96, 0.92]); continue; }
    if (b.k === 'balcony') { box(b.x0,b.x1,b.y0,b.y1,b.z0,b.z1,[1,.87,.72],finish.tile); continue; }
    if (b.k === 'deck') { box(b.x0 + 0.02, b.x1 - 0.02, b.y0, b.y1, b.z0 + 0.02, b.z1 - 0.02, col); continue; }
    if (b.k === 'rail') { // a balustrade: a capping rail, a plinth, and turned posts between (it stops you like a wall all the same)
      const alongX = b.x1 - b.x0 > b.z1 - b.z0, len = alongX ? b.x1 - b.x0 : b.z1 - b.z0, n = Math.max(1, Math.round(len / 0.32)), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      box(b.x0, b.x1, b.y1 - 0.1, b.y1, b.z0, b.z1, col); box(b.x0, b.x1, b.y0, b.y0 + 0.12, b.z0, b.z1, col);
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; cyl(alongX ? b.x0 + len * t : cx, alongX ? cz : b.z0 + len * t, 0.05, 0.04, b.y0 + 0.12, b.y1 - 0.1, col, 6); }
      continue;
    }
    if (b.k==='deck' && (b.b==='sur'||b.b==='norte')) {
      // Project the fascia past the wall and lintel below the parapet.
      box(b.x0-.035,b.x1+.035,b.y0,b.y1,b.z0-.035,b.z1+.035,col,finish.beam);
      continue;
    }
    const band = (b.k === 'wall' || b.k === 'sill' || b.k === 'tower') && DADO[b.b] ? floorOf(b.b) + DADO_H : -Infinity;
    if (band > b.y0 + 0.05) box(b.x0 - 0.025, b.x1 + 0.025, b.y0, Math.min(band, b.y1), b.z0 - 0.025, b.z1 + 0.025, DADO[b.b], finish.dado);
    if (band < b.y1) box(b.x0, b.x1, Math.max(band, b.y0), b.y1, b.z0, b.z1, col,
      b.k==='floor' ? finish.tile : b.k==='deck' ? finish.beam : finish.stucco);
  }
  // window and door frames in a trim colour, so the openings read from far away
  const treeParts=[];
  const canopy=landscape({parts,paint,box,cyl,lowEnd,treeParts});
  scene.add(canopy);
  const TRIM = { michoacana: [0.85, 0.12, 0.45], mansion: [1, 1, 1] };
  enamel.add(TRIM.michoacana);
  for (const o of OPENINGS) {
    if (o.b==='mision') continue;
    if (surfaces && o.b==='mansion' && o.side==='n' && o.door) lintel(o,parts,paint);
    const t = TRIM[o.b], horiz = o.nz !== 0, hw = o.w / 2 + 0.12, d = 0.08;
    const along = (u0, u1, y0, y1) => (horiz ? box(o.x + u0, o.x + u1, y0, y1, o.z + o.nz * 0.25 - d, o.z + o.nz * 0.25 + d, t) : box(o.x + o.nx * 0.25 - d, o.x + o.nx * 0.25 + d, y0, y1, o.z + u0, o.z + u1, t));
    const lip = 0.012; // the frame stands a finger into its opening: a face lying in the wall's own plane would flicker
    const jambBase=o.door ? o.y0 : o.y0+lip;
    along(-hw, hw, o.y1 - lip, o.y1 + 0.14);
    along(-hw, -hw + 0.12 + lip, jambBase, o.y1-lip);
    along(hw - 0.12 - lip, hw, jambBase, o.y1-lip);
    if (!o.door) along(-hw, hw, o.y0 - 0.1, o.y0 + lip);
    // Painted diamonds on the lintels, flush with the outer face of the frame.
    // Bake them into the town batch, keeping every opening clear.
    const glaze = o.b === 'michoacana' ? MWHITE : o.b === 'mansion' ? [.025, .37, .4] : [1, .62, .16];
    const count = Math.floor((hw - .09) / .21);
    for (let i = -count; i <= count; i++) {
      const u = i * .21, size = (i & 1) ? .048 : .085;
      const tile = new THREE.PlaneGeometry(size, size);
      tile.rotateZ(Math.PI / 4).rotateY(Math.atan2(o.nx, o.nz));
      tile.translate(o.x + (horiz ? u : o.nx * .337), o.y1 + .064, o.z + (horiz ? o.nz * .337 : u));
      parts.push(paint(tile, glaze));
    }
    // Turquoise shutters folded back against the mansion wall.
    const sh = o.b === 'mansion' && o.y1-o.y0 < 2 ? [0.1, 0.5, 0.52] : null;
    if (sh) timber.add(sh);
    if (sh) for (const sd of [-1, 1]) {
      const u0 = sd < 0 ? -hw - o.w / 2 - 0.04 : hw + 0.04, u1 = u0 + o.w / 2, dd = 0.03, off = 0.29;
      if (horiz) box(o.x + u0, o.x + u1, o.y0, o.y1, o.z + o.nz * off - dd, o.z + o.nz * off + dd, sh); else box(o.x + o.nx * off - dd, o.x + o.nx * off + dd, o.y0, o.y1, o.z + u0, o.z + u1, sh);
      for (const fy of [0.18, 0.5, 0.82]) { const yy = o.y0 + (o.y1 - o.y0) * fy; if (horiz) box(o.x + u0, o.x + u1, yy - 0.03, yy + 0.03, o.z + o.nz * (off + 0.04) - dd, o.z + o.nz * (off + 0.04) + dd, tint(sh, 0.7)); else box(o.x + o.nx * (off + 0.04) - dd, o.x + o.nx * (off + 0.04) + dd, yy - 0.03, yy + 0.03, o.z + u0, o.z + u1, tint(sh, 0.7)); }
    }
  }
  // building dressing
  for (const b of BUILDINGS) {
    const y = OPENINGS.find((o) => o.b === b.id).y;
    // tiled floor inside
    box(b.x0 + 0.4, b.x1 - 0.4, y - 0.02, y + 0.03, b.z0 + 0.4, b.z1 - 0.4, indoors(b.id === 'mansion' ? [0.92, 0.9, 0.86] : b.id === 'michoacana' ? MWHITE : C.tile), finish.tile);
    if (b.id === 'mision') mission(b,y,box,cyl,parts,paint,surfaces);
    if (b.id === 'michoacana') {
      // pink-and-white checker floor
      for (let x = b.x0 + 0.5, i = 0; x < b.x1 - 0.5; x += 1, i++) for (let z = b.z0 + 0.5, j = 0; z < b.z1 - 0.5; z += 1, j++) if ((i + j) % 2) box(x, x + 1, y + 0.03, y + 0.04, z, z + 1, indoors([1, 0.72, 0.84]), finish.tile);
      // Lower the loose edge toward the street. A half-disc finishes each
      // stripe in the same batch, leaving the actual door at full height.
      const berry = [.91,.044,.27], mint = [.04,.62,.56], wafer = [.98,.52,.18];
      const mid = (b.z0+b.z1)/2, stripe = (b.z1-b.z0)/17;
      for (let k = 0; k < 17; k++) {
        const z = b.z0+(k+.5)*stripe, col = k%2 ? MWHITE : berry;
        const cloth = new THREE.BoxGeometry(1.26,.055,stripe).rotateZ(-.29);
        parts.push(paint(cloth.translate(b.x1+.55,y+2.44,z), col));
        const edge = new THREE.CircleGeometry(stripe/2, 10, Math.PI, Math.PI).rotateY(Math.PI/2);
        parts.push(paint(edge.translate(b.x1+1.15,y+2.27,z), col));
      }
      for (const s of [-1,1]) {
        const z = mid + s*4.78;
        box(b.x1-.05, b.x1+.1, y, y+4.25, z-.15, z+.15, berry);
        box(b.x1+.09, b.x1+.14, y+.2, y+4.22, z-.063, z+.063, MWHITE);
        for (let i = 0; i < 4; i++) {
          const spot = new THREE.CircleGeometry(.104,8).rotateY(Math.PI/2);
          parts.push(paint(spot.translate(b.x1+.052, y+2.86+i*.33, mid+s*4.15), i%2 ? mint : berry));
        }
      }
      box(b.x1-.34, b.x1+.34, y+4.45, y+4.59, b.z0-.32, b.z1+.32, berry);
      // Three scoops over the sign. The cherry gets its own stem.
      const coneX = b.x1+.09, base = y+4.56;
      cyl(coneX, mid, .22, .71, base, base+1.25, wafer, 12);
      for (let i = 0; i < 4; i++) {
        const r = .35 + .11*i, h = base+.29+i*.28;
        cyl(coneX, mid, r, r+.023, h, h+.07, [.68,.235,.057], 12);
      }
      for (const [u,h,r,col] of [[-.39,1.48,.605,mint],[.39,1.56,.65,MPINK],[0,2.26,.63,MWHITE],[.09,2.92,.195,berry]]) {
        const scoop = new THREE.SphereGeometry(r, 12, 7);
        parts.push(paint(scoop.translate(coneX,base+h,mid+u), col));
      }
      const stem = new THREE.CylinderGeometry(.026,.042,.44,5).rotateX(.46);
      parts.push(paint(stem.translate(coneX,base+3.19,mid+.21), C.wood));
      // a counter with a register by the door, and café tables out front with little umbrellas
      box(b.x1 - 4.4, b.x1 - 2.2, y, y + 1.0, b.z0 + 0.5, b.z0 + 1.0, MWHITE); box(b.x1 - 4.4, b.x1 - 2.2, y + 1.0, y + 1.06, b.z0 + 0.45, b.z0 + 1.05, [0.93, 0.22, 0.52]);
      box(b.x1 - 4.27, b.x1 - 3.77, y + 1.06, y + 1.36, b.z0 + 0.55, b.z0 + 0.9, [0.3, 0.3, 0.32]);
      for (const [tx, tz] of [[-7.8, -0.6], [-7.8, 6.6]]) {
        const ty = terrain(tx, tz); cyl(tx, tz, 0.45, 0.45, ty + 0.72, ty + 0.78, MWHITE, 10); cyl(tx, tz, 0.05, 0.05, ty, ty + 2.2, [0.85, 0.85, 0.85], 5);
        const um = new THREE.ConeGeometry(1.2, 0.5, 8); um.translate(tx, ty + 2.35, tz); parts.push(paint(um, [1, 0.55, 0.75]));
        for (const s of [-1, 1]) { box(tx + s * 0.7 - 0.2, tx + s * 0.7 + 0.2, ty + 0.42, ty + 0.47, tz - 0.2, tz + 0.2, [0.93, 0.22, 0.52]); box(tx + s * 0.88 - 0.03, tx + s * 0.88 + 0.03, ty + 0.47, ty + 0.95, tz - 0.2, tz + 0.2, [0.93, 0.22, 0.52]); }
      }
      enamel.add(MWHITE);
      // freezer cases: white bodies with a recessed tray of nieves (tubs) or shelves of paletas behind glass
      const FLAV = [[1, 0.45, 0.6], [0.55, 0.85, 0.3], [1, 0.62, 0.15], [0.98, 0.95, 0.88], [0.45, 0.28, 0.18], [0.7, 0.4, 0.85], [1, 0.85, 0.3], [0.95, 0.2, 0.25]];
      for (const c of CASES) {
        for(let i=0;i<5;i++) {
          const h=y+.11+i*.042;
          box(c.x0-.013,c.x0+.01,h,h+.018,c.z0+.12,c.z0+.58,C.dark,finish.enamel);
        }
        box(c.x0-.018,c.x0,y+.36,y+.393,c.z0+.12,c.z0+.22,mint,finish.enamel);
        if (c.glass === 'top') {
          box(c.x0, c.x1, y, y + c.h - 0.22, c.z0, c.z1, MWHITE);
          box(c.x0, c.x1, y + c.h - 0.22, y + c.h, c.z0, c.z0 + 0.06, MWHITE); box(c.x0, c.x1, y + c.h - 0.22, y + c.h, c.z1 - 0.06, c.z1, MWHITE);
          box(c.x0, c.x0 + 0.06, y + c.h - 0.22, y + c.h, c.z0, c.z1, MWHITE); box(c.x1 - 0.06, c.x1, y + c.h - 0.22, y + c.h, c.z0, c.z1, MWHITE);
          let k = 0; for (let z = c.z0 + 0.3; z < c.z1 - 0.2; z += 0.45) for (const x of [c.x0 + 0.3, c.x1 - 0.3]) { cyl(x, z, 0.19, 0.19, y + c.h - 0.24, y + c.h - 0.1, [0.75, 0.78, 0.8], 8); cyl(x, z, 0.17, 0.17, y + c.h - 0.1, y + c.h - 0.06, FLAV[k++ % FLAV.length], 8); }
        } else {
          box(c.x0, c.x1, y, y + 0.55, c.z0, c.z1, MWHITE); box(c.x0, c.x1, y + c.h - 0.06, y + c.h, c.z0, c.z1, MWHITE);
          box(c.x0, c.x1, y + c.h - 0.06, y + c.h + 0.35, c.z1 - 0.04, c.z1, [0.93, 0.22, 0.52]); // a pink header strip on the wall side
          let k = 0; for (const sy of [y + 0.56, y + 0.86]) { box(c.x0 + 0.05, c.x1 - 0.05, sy - 0.02, sy, c.z0 + 0.1, c.z1 - 0.05, [0.85, 0.88, 0.9]); for (let x = c.x0 + 0.18; x < c.x1 - 0.1; x += 0.2) { const f = FLAV[k++ % FLAV.length]; box(x - 0.05, x + 0.05, sy, sy + 0.17, c.z0 + 0.28, c.z0 + 0.32, f); box(x - 0.012, x + 0.012, sy + 0.17, sy + 0.25, c.z0 + 0.29, c.z0 + 0.31, [0.9, 0.78, 0.55]); } }
        }
      }
      // one corner keeps a bit of the old ranch: an agave patch out back
      for (let i = 0; i < 12; i++) { const x = -22 + (i % 6) * 1.7 + R() * 0.4, z = 11.5 + Math.floor(i / 6) * 2.2, yy = terrain(x, z); patch.push([x,z]); for (let k = 0; k < 7; k++) { const g = new THREE.ConeGeometry(0.09, 0.9, 3); g.translate(0, 0.45, 0); g.rotateZ(0.5 + R() * 0.3); g.rotateY((k / 7) * Math.PI * 2); g.translate(x, yy, z); (surfaces ? gardenParts : parts).push(paint(g, C.agave)); } }
    }
    if (b.id === 'mansion') {
      const F = y + b.floor;
      sidePorch(y,F,box,cyl);
      const teal = [.025,.31,.34], ochre = [.93,.49,.13];
      const porch = b.x1+.6;
      for (const z of [23, 25.6, 30.4, 33]) {
        cyl(porch, z, .2, .158, y, F-.18, MWHITE, 10);
        for (const h of [y+.12, F-.58]) {
          cyl(porch, z, .256, .256, h, h+.08, teal);
          cyl(porch, z, .24, .24, h+.08, h+.14, ochre);
        }
        box(porch-.31, porch+.31, F-.44, F-.18, z-.31, z+.31, MWHITE);
      }
      // The balcony keeps its clear deck. Jacaranda window boxes hang
      // outside the rail and the carved trim stays above the windows.
      const rail = MAP.boxes.find(q => q.b === b.id && q.k === 'rail' && q.z1-q.z0 > 6);
      if (rail) {
        box(rail.x1, rail.x1+.055, rail.y0-.14, rail.y0+.02, rail.z0, rail.z1, teal);
        for (const z of [24.4,31]) {
          const x = rail.x1+.17, h = rail.y0+.42;
          box(x-.19, x+.19, h-.34, h, z-.91, z+.91, C.tile);
          box(x-.21, x+.21, h-.09, h+.04, z-.95, z+.95, ochre);
          for (let i = -3; i <= 3; i++) {
            const crown = new THREE.IcosahedronGeometry(.236,0);
            parts.push(paint(crown.translate(x, h+.09, z+i*.245), [.052,.34,.124]));
            const flower = new THREE.IcosahedronGeometry(.132,0);
            parts.push(paint(flower.translate(x+.12, h+.24, z+i*.245), i%2 ? [.55,.085,.73] : [.98,.062,.26]));
          }
        }
      }
      for (const z of [b.z0+.2,b.z1-.2]) {
        box(b.x1-.03,b.x1+.11,y,y+b.h,z-.18,z+.18,MWHITE);
        for (let i=0; i<10; i++) box(b.x1+.105,b.x1+.14,y+.1+i*.58,y+.52+i*.58,z-.12,z+.12,teal);
      }
      box(b.x1,b.x1+.13,y+b.h-.22,y+b.h-.05,b.z0,b.z1,teal);
      for (let i = 0; i < 23; i++) {
        const z = b.z0+.5+.5*i;
        box(b.x1+.042,b.x1+.24,y+b.h-.145,y+b.h,z-.064,z+.064,MWHITE);
      }
      // a white band round the house where the upper floor is (the balcony carries it across the front)
      box(-21.1, -7.95, F - 0.17, F - 0.01, 21.9, 22.05, [1, 1, 1]); box(-21.1, -7.95, F - 0.17, F - 0.01, 33.95, 34.1, [1, 1, 1]); box(-21.1, -20.95, F - 0.17, F - 0.01, 22.05, 33.95, [1, 1, 1]);
      cyl(-14.5, 28, 0.7, 0.45, F - 0.62, F - 0.47, [1, 0.85, 0.3], 8); cyl(-14.5, 28, 0.03, 0.03, F - 0.47, F - 0.18, C.dark, 4); // chandelier, under the upper floor
      box(-20.3, -18.3, F, F + 0.45, 26.2, 28.6, [0.55, 0.15, 0.25]); box(-20.5, -20.3, F, F + 1.1, 26.2, 28.6, C.wood); // a bed upstairs
      box(-20.4, -19.4, y, y + 0.9, 24, 26.5, [0.55, 0.15, 0.25]); box(-15.5, -13.5, y, y + 0.75, 27, 29, C.wood); // sofa, table
    }
  }
  const masonry = (g, col) => parts.push(paint(g, col));
  // fort dressing: central stone-collared flagpole, corner banner posts, grated river culverts and recessed channel curbs
  for (const f of fortRects) {
    const fx = f.id === 'sur' ? -4.85 : 0, fz = (f.z0 + f.z1) / 2, flagY = f.y + f.h;
    cyl(fx, fz, 0.24, 0.16, flagY, flagY + 0.35, C.rock3, 8);
    cyl(fx, fz, 0.06, 0.045, flagY + 0.3, flagY + 5.05, C.dark, 6);
    cyl(fx, fz, 0.1, 0.1, flagY + 5.02, flagY + 5.18, [0.95, 0.72, 0.25], 8);
    const flag = f.id === 'norte' ? [0.1, 0.62, 0.62] : [0.95, 0.3, 0.5];
    box(fx + 0.05, fx + 1.05, flagY + 3.92, flagY + 4.92, fz - 0.03, fz + 0.03, flag);
    box(fx + 1.05, fx + 1.85, flagY + 3.95, flagY + 4.88, fz - 0.025, fz + 0.025, tint(flag, 0.88));
    masonry(new THREE.BoxGeometry(0.28, 0.28, 0.08).rotateZ(Math.PI / 4).translate(fx + 0.92, flagY + 4.42, fz), MWHITE);
    const zFront = f.id === 'norte' ? -48.35 : 57.65;
    for (const px of [-5.75, 5.75]) {
      cyl(px, zFront, 0.08, 0.065, flagY, flagY + FORT_BUNTING + 0.07, C.wood, 6);
      cyl(px, zFront, 0.09, 0.09, flagY + FORT_BUNTING + 0.05, flagY + FORT_BUNTING + 0.17, [0.95, 0.72, 0.25], 6);
    }
    const archTrim = tint(WALL.norte, 0.62), curbTop = f.y + 0.04;
    for (const g of f.grates) {
      const facing = g.side === 'n' ? -1 : 1, z = (g.z0+g.z1)/2, front = z+facing*.33;
      // Matching flag colours carry round both faces of each fort.
      box(f.x0-.04,f.x1+.04,f.y+3.06,f.y+3.28,front-.11,front+.11,archTrim);
      box(f.x0,f.x1,f.y+3.28,f.y+3.35,front-.08,front+.08,flag);
      for (const s of [-1,1]) {
        const x = s*2.48, banner = front+facing*.094;
        box(x-.346,x+.346,f.y+1.36,f.y+3,front-.079,front+.079,flag);
        masonry(new THREE.BoxGeometry(.305,.305,.049).rotateZ(Math.PI/4).translate(x,f.y+2.28,banner),[1,.85,.48]);
        for (const h of [1.49,2.85]) box(x-.34,x+.34,f.y+h,f.y+h+.051,banner-.021,banner+.021,MWHITE);
      }
      // Recessed iron intake, mineral stains and a chipped stone cap. Keep
      // the slots open below the waterline so the same creek flows through.
      const iron = [.067,.063,.06], rust = [.28,.115,.047], top = g.y1;
      for (const x of [g.x0-.12,g.x1+.12]) {
        box(x-.14,x+.14,g.y0,top,g.z0-.08,g.z1+.08,archTrim);
        box(x-.15,x+.15,g.y0,top-.48,g.z0-.09,g.z1+.09,tint(archTrim,.61));
      }
      box(g.x0-.32,g.x1+.32,top,top+.21,g.z0-.12,g.z1+.12,archTrim);
      box(g.x0-.25,g.x1+.25,top+.21,top+.27,g.z0-.08,g.z1+.08,C.rock3);
      for (let i=0; i<15; i++) {
        const x = g.x0 + (i+.5)*(g.x1-g.x0)/15;
        box(x-.035,x+.035,g.y0,top,z-.052,z+.052,iron);
        box(x-.039,x+.039,g.y0,top-.68+.09*Math.sin(i*7),z-.057,z+.057,rust);
      }
      for (const h of [top-.12,top-.69]) {
        box(g.x0,g.x1,h-.045,h+.045,z-.07,z+.07,iron);
        for (const x of [-1.42,-.72,0,.72,1.42]) box(x-.026,x+.026,h-.026,h+.026,z-.085,z+.085,C.rock3);
      }
      const door = f.doors.find(d=>d.side===g.side);
      for (const end of [-1,1]) {
        const x = door.x + end*(door.w/2+.075);
        box(x-.094,x+.094,f.y-.24,f.y+2.37,g.z0-.069,g.z1+.069,archTrim);
      }
      box(door.x-1.13,door.x+1.13,f.y+2.37,f.y+2.58,g.z0-.1,g.z1+.1,archTrim);
    }
    box(-1.62, -1.26, f.y - 0.7, curbTop, f.z0 + 0.5, f.z1 - 0.5, archTrim);
    box(1.26, 1.62, f.y - 0.7, curbTop, f.z0 + 0.5, f.z1 - 0.5, archTrim);
  }
  // the four corner tunnels, square to their rock face: a stone portal arch, jambs and a lintel, and a dark lined bore
  // behind (separated from the portal, nothing coplanar, so nothing flickers). u runs across the mouth, d back into the rock.
  // A recessed unlit terminus masks the terrain skirt beyond each bore.
  const darkness = (x,y,z,yaw,w,h,depth) => {
    const g = new THREE.PlaneGeometry(w,h).translate(0,0,depth).rotateY(yaw).translate(x,y,z);
    const end = new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0x060508,side:THREE.DoubleSide}));
    scene.add(end);
  };
  for (const tn of TUNNELS) {
    const y = terrain(tn.x, tn.z), hw = tn.width / 2, H = tn.height, D = tn.depth, yaw = Math.atan2(tn.nx, tn.nz);
    darkness(tn.x,y+H*.5,tn.z,yaw,2*hw+.2,H+.4,4.3);
    const L = (u0,u1,y0,y1,d0,d1,col) => {
      const g = paint(new THREE.BoxGeometry(u1-u0,y1-y0,d1-d0,1,1,Math.ceil(d1-d0)),col);
      g.translate((u0+u1)/2,(y0+y1)/2,(d0+d1)/2);
      const {position,color}=g.attributes;
      for(let i=0;i<position.count;i++) {
        const light=1-.995*smooth(position.getZ(i)/4.2);
        color.setXYZ(i,col[0]*light,col[1]*light,col[2]*light);
      }
      parts.push(g.rotateY(yaw).translate(tn.x,0,tn.z));
    };
    portal(masonry, tn.x - tn.nx * 0.73, y, tn.z - tn.nz * 0.73, Math.atan2(-tn.nx, -tn.nz), hw, H, D);
    for (const s of [-1, 1]) {
      L(s < 0 ? -hw - 0.75 : hw, s < 0 ? -hw : hw + 0.75, y - 0.5, y + H + 0.6, -0.65, 0.36, C.rock3); // jambs
      L(s < 0 ? -hw - 0.45 : hw + 0.05, s < 0 ? -hw - 0.05 : hw + 0.45, y - 0.4, y + H + 0.16, 0.4, D, [0.05, 0.03, 0.035]); // the bore's walls
    }
    // Riveted steel sets recede into the bore. Keep the truck's full clearance.
    for (let d = 1; d < D; d += 2.65) {
      for (const side of [-1, 1]) {
        const u = side * hw;
        L(u - .085, u + .085, y, y + H, d, d + .18, C.dark);
        L(u - .115, u + .115, y, y + .72, d - .04, d + .22, C.rock3);
        for (const h of [.17, .44]) L(u - .12, u + .12, y + h, y + h + .12, d - .05, d + .23, [.85,.49,.08]);
      }
      L(-hw, hw, y + H - .12, y + H + .18, d, d + .18, C.dark);
    }
    L(-hw - 0.85, hw + 0.85, y + H, y + H + 0.52, -0.71, 0.42, C.wood);
    L(-hw - 0.85, hw + 0.85, y + H + 0.52, y + H + 0.88, -0.69, 0.4, C.rock2);
    L(-hw - 0.45, hw + 0.45, y + H + 0.16, y + H + 0.58, 0.4, D, [0.04, 0.025, 0.03]);
    L(-hw - 0.15, hw + 0.15, y - 0.35, y - 0.02, -0.65, D, [0.14, 0.09, 0.07]);
    L(-hw - 0.45, hw + 0.45, y - 0.4, y + H + 0.58, D, D + 0.5, [0.02, 0.01, 0.015]);
  }
  // La Boca del Río: South River Cavern outlet arch + recessed drainage bore & iron grate bars at (0, BOUNDS.z1)
  {
    const cz = BOUNDS.z1, wy = creekWaterY(cz), rw = 2.8, rH = 3.2;
    darkness(0,wy+1,cz,0,2*rw,4.7,3.2);
    portal(masonry, 0, wy, cz-.76, Math.PI, rw, rH, 8);
    box(-rw - 0.85, -rw - 0.05, wy - 1.2, wy + rH + 0.4, cz - 0.65, cz + 0.36, C.rock3);
    box(rw + 0.05, rw + 0.85, wy - 1.2, wy + rH + 0.4, cz - 0.65, cz + 0.36, C.rock3);
    box(-rw - 0.95, rw + 0.95, wy + rH, wy + rH + 0.75, cz - 0.72, cz + 0.42, C.rock2);
    box(-rw - 0.35, -rw + 0.02, wy - 1.0, wy + rH + 0.15, cz + 0.40, cz + 8.5, [0.04, 0.025, 0.035]);
    box(rw - 0.02, rw + 0.35, wy - 1.0, wy + rH + 0.15, cz + 0.40, cz + 8.5, [0.04, 0.025, 0.035]);
    box(-rw - 0.35, rw + 0.35, wy + rH + 0.15, wy + rH + 0.55, cz + 0.40, cz + 8.5, [0.03, 0.02, 0.03]);
    box(-rw - 0.35, rw + 0.35, wy - 1.0, wy + rH + 0.55, cz + 8.0, cz + 8.6, [0.015, 0.01, 0.02]);
    for (let bx = -2.0; bx <= 2.01; bx += 0.8) cyl(bx, cz + 2.4, 0.07, 0.07, wy - 0.8, wy + rH, C.dark, 6);
  }
  // La Cueva del Eco interior seam: keep both cave entrances raw carved sandstone (no brick portals here).
  // Seams of aquamarine along the gallery's dark ceiling edges. Keep the
  // centre open, and leave the pickup silhouettes on the floor alone.
  const vault = terrain(CAVE.mid.x,CAVE.mid.z) + CAVE.roof.clearH;
  for (let i = 0; i < 29; i++) {
    const x = i%2 ? 36.6 : CAVE.pillar.x1+.38;
    const z = -50+i*3.6;
    for (let k = -1; k <= 1; k++) {
      const h = 1.14 + .28*Math.sin(i*7) - .33*Math.abs(k);
      const crystal = new THREE.CylinderGeometry(.19,.124,h,5,1,true);
      crystal.rotateZ(k*.38).translate(x+k*.29,vault+.31-h*.5,z+k*.19);
      masonry(crystal, k ? [.073,.43,.56] : [.091,.677,.653]);
      const tip = new THREE.ConeGeometry(.125,.36,5);
      tip.rotateZ(Math.PI+k*.38).translate(x+k*(.36+h*.19),vault+.15-h,z+k*.19);
      masonry(tip,[.44,.98,.84]);
    }
  }
  // cacti and dry shrubs, where the map put them (map.js scatters them, so the server stops you at the same ones)
  const nopales = new THREE.InstancedMesh(pricklyPear(lowEnd), new THREE.MeshLambertMaterial({ vertexColors: true }),
    MAP.plants.filter(p => p.k === 'nopal').length);
  for (const tree of MAP.circles) {
    if (tree.k === 'yucca') joshuaTree(tree,treeParts,paint,lowEnd,!!surfaces);
  }
  // Batch the tall cacti separately so only their vertices need uploading
  // as El Toro pushes them flat. Both species spring back behind the jeep.
  const stalks = [], cacti = [];
  let plant = 0, vertices = 0;
  for (const p of MAP.plants) {
    const { x, z, y } = p;
    if (p.k === 'saguaro') {
      const first = vertices;
      const column = saguaro(p,lowEnd);
      stalks.push(column);
      vertices += column.attributes.position.count;
      cacti.push({ x,y,z,first,end:vertices,k:1 });
    } else if (p.k === 'nopal') {
      cacti.push({ x,y,z,index:plant,k:1 });
      nopales.setMatrixAt(plant++, new THREE.Matrix4().makeRotationY(R() * Math.PI).setPosition(x, y, z));
    }
    parts.push(undergrowth(p,p.k==='shrub' ? .5+R()*.4 : 1,lowEnd));
  }

  // La Presa El Tapón, the blocks on it (the curved face itself is drawn further down, with its own material): along
  // the crest a road between two parapets, corbels under the downstream one, tall pillars standing out of the face,
  // lamps; over the spillway a bridge; out in the reservoir, two intake towers. r is measured from
  // the dam's plan centre, a is the plan angle (0 = its middle).
  {
    const { r: R, cx: CX, cz: CZ, th: TH, crest: Yc, road, chute: A0 } = DAM, rf = R - 0.15 + damBack(Yc), CW = 0.066;
    const CON = [0.8, 0.74, 0.64], CON2 = [0.7, 0.65, 0.56], CREAM = [0.9, 0.86, 0.76];
    // an annular-sector block: radii r0..r1, angles a0..a1, heights y0..y1, cut into straight pieces about a metre wide
    const arcBox = (r0, r1, y0, y1, a0, a1, col, n = Math.max(1, Math.ceil(Math.abs(a1 - a0) * r1 / 1.1))) => {
      for (let i = 0; i < n; i++) {
        // Neighbouring wedges meet at a radial edge. Overlapping rectangular
        // segments used to put two differently shaded faces on the same plane.
        const g=new THREE.BoxGeometry(1,y1-y0,1), p=g.attributes.position;
        for(let v=0;v<p.count;v++){
          const a=a0+(a1-a0)*(i+(p.getX(v)>.0 ? 1 : 0))/n;
          const r=p.getZ(v)>0 ? r0 : r1;
          p.setXYZ(v,CX+r*Math.sin(a),(y0+y1)/2+p.getY(v),CZ-r*Math.cos(a));
        }
        g.computeVertexNormals();
        parts.push(paint(g,col));
      }
    };
    const deck = GUN_DECK;
    const {a0:h0,a1:h1,r,hw}=MINE_RAMP;
    // Cut the long west access ramp independently of the short pump stairs.
    arcBox(rf,rf+road,Yc-.8,Yc,-TH-.012,h0,CON);
    arcBox(rf,rf+road,Yc-.8,Yc,h1,.325,CON);
    arcBox(rf,rf+road,Yc-.8,Yc,.425,TH+.012,CON);
    arcBox(rf,rf+4.95,Yc-.8,Yc,.325,.425,CON);
    arcBox(rf+7.45,rf+road,Yc-.8,Yc,.325,.425,CON);
    arcBox(rf,r-hw,Yc-.8,Yc,h0,h1,CON);
    arcBox(r+hw,rf+road,Yc-.8,Yc,h0,h1,CON);
    const wall=CREST_WALL;
    arcBox(wall.r0,wall.r1,Yc,wall.y,wall.a0,wall.a1,CON);
    arcBox(rf-.42,rf+.2,Yc-.45,Yc,wall.a0,wall.a1,CON2);
    arcBox(rf + road - 0.4, rf + road, Yc, Yc + 1, -TH - 0.012, TH + 0.012, CON); // upstream parapet
    // The upstream skirt remains visible as the water falls. A conduit runs
    // along the inside of the parapet, interrupted by junction boxes.
    const iron = [.135,.15,.14], pipe = [.26,.28,.25], rust = [.49,.21,.09];
    // Cantilever over the last sluice. The steel stringers sit above the
    // shutter housing, and the low curb leaves the canyon visible at the gun.
    const {r0:nose,r1,a0:left,a1:right,depth} = GUN_SLAB;
    arcBox(nose,r1,Yc-depth,Yc,left,right,CON);
    arcBox(nose-.04,nose+.12,Yc-.53,Yc-.39,left,right,iron);
    arcBox(nose,deck.r0,Yc,Yc+deck.curb,left,right,CON2);
    arcBox(nose-.02,deck.r0+.02,Yc+deck.curb,Yc+deck.curb+.035,left,right,pipe);
    {
      const a0=left,a1=deck.a0;
      arcBox(nose+.25,rf,Yc,Yc+deck.curb,a0,a1,CON2,1);
      arcBox(nose+.25,rf,Yc+deck.curb,Yc+deck.curb+.035,a0-.0003,a1+.0003,pipe,1);
      for (let i=0;i<4;i++) arcBox(nose+.52+i*.75,nose+.75+i*.75,Yc+deck.curb+.035,Yc+deck.curb+.043,a0,a1,[.95,.62,.16],1);
    }
    for (let j=-2;j<=2;j++) {
      const a = (left+right)/2+j*.022;
      arcBox(nose+.1,rf,Yc-.73,Yc-.535,a-.002,a+.002,iron,1);
      arcBox(nose+.06,rf,Yc-.75,Yc-.69,a-.003,a+.003,pipe,1);
    }
    // The return climbs through the last bed of the upstream skirt.
    // End it inside the abutment before it crosses the pipe gallery.
    arcBox(rf+road-.38,rf+road,Yc-6,Yc-.75,-TH,.397,CON2);
    arcBox(rf+road-.45,rf+road+.04,Yc+.96,Yc+1.04,-TH,TH,CON2);
    for (const h of [.25,.43]) arcBox(rf+road-.53,rf+road-.46,Yc+h,Yc+h+.065,-TH,TH,pipe);
    for (let i=-8;i<=8;i++) {
      const a = i*.054;
      arcBox(rf+road-.55,rf+road-.39,Yc+.17,Yc+.61,a-.0007,a+.0007,iron,1);
      if (i%3 === 0) {
        arcBox(rf+road-.63,rf+road-.4,Yc+.16,Yc+.66,a-.003,a+.003,pipe,1);
        arcBox(rf+road-.65,rf+road-.62,Yc+.47,Yc+.58,a-.002,a+.002,rust,1);
      }
      // Slotted storm drains at the low edge of the deck.
      arcBox(rf+road-1.04,rf+road-.66,Yc,Yc+.021,a-.005,a+.005,iron,1);
      for (let j=-3;j<=3;j++) arcBox(rf+road-1,rf+road-.71,Yc+.021,Yc+.029,a+j*.0012-.0003,a+j*.0012+.0003,pipe,1);
    }
    const PILLARS = [-0.4, -0.26, -0.12, 0.12, 0.26];
    for (let a = -TH + 0.03; a < TH - 0.02; a += 2.4 / rf) { // corbels under the cornice
      if (Math.abs(a - A0) < CW + 0.02 || PILLARS.some((p) => Math.abs(a - p) < 0.03)) continue;
      arcBox(rf - 0.6, rf + 0.3, Yc - 2.6, Yc - 0.45, a - 0.006, a + 0.006, CON2, 1);
    }
    for (const a of PILLARS) { // the pillars, out of the face from well down, up past the parapet
      arcBox(rf - 1.3, rf + 1.2, Yc - 7.5, Yc + 3, a - 0.018, a + 0.018, CON, 1);
      arcBox(rf - 1.45, rf + 1.35, Yc + 3, Yc + 3.35, a - 0.021, a + 0.021, CON2, 1);
      for (const h of [.17,2.63]) arcBox(rf+1.18,rf+1.25,Yc+h,Yc+h+.12,a-.018,a+.018,CON2,1);
      for (const side of [-1,1]) {
        const end = a + side*.015;
        arcBox(rf+1.19,rf+1.24,Yc+.29,Yc+2.63,end-.0007,end+.0007,iron,1);
        for (const h of [.48,1.87,2.4]) arcBox(rf+1.2,rf+1.26,Yc+h,Yc+h+.045,end-.001,end+.001,rust,1);
      }
      for (const s of [-1, 1]) arcBox(rf - 1.31, rf - 1.25, Yc - 3, Yc + 2.4, a + s * 0.008 - 0.0015, a + s * 0.008 + 0.0015, CON2, 1); // fluting
    }
    for (const a of [-0.33, -0.19, 0.19]) { // lamps along the parapet
      const [x, z] = damPoint(a, Yc, 0);
      cyl(x, z, 0.07, 0.05, Yc + 1.1, Yc + 3.2, C.dark, 6);
      box(x - 0.2, x + 0.2, Yc + 3.2, Yc + 3.6, z - 0.2, z + 0.2, [1, 0.84, 0.45]);
      box(x - 0.26, x + 0.26, Yc + 3.6, Yc + 3.72, z - 0.26, z + 0.26, C.dark);
    }
    // the spillway: training walls down both sides of the chute, piers, and the bridge over it
    for (const s of [-1, 1]) {
      const a = A0 + s * (CW - 0.004);
      for (let y = -1; y < Yc - 0.8; y += 0.5) { const r = R - 0.15 + damBack(y + 0.25); arcBox(r - 0.7, r + 0.4, y, y + 0.5, a - 0.004, a + 0.004, CON2, 1); }
      arcBox(rf - 0.7, rf - 0.1, Yc - 0.8, Yc + 1.1, a - 0.006, a + 0.006, CON, 1); // the parapet closes over the chute
    }
    // Header over the permanent chute, flush with the four drop gates.
    const lip=SPILL_SLAB;
    arcBox(lip.r0,lip.r1,lip.y-lip.depth,lip.y,lip.a0,lip.a1,iron);
    secretParts({ box, cyl, arcBox }); // the mine portal, the hatch's railing, the gatehouse
    for (const a of [-0.22, 0.22]) { // intake towers standing in the reservoir
      const [x, z] = damPoint(a, Yc, -16);
      cyl(x, z, 2.1, 1.9, Yc - 6, Yc + 4.5, CON2, 20);
      for (const h of [-1.4,.15,3.86]) cyl(x,z,2.12,2.12,Yc+h,Yc+h+.21,h<0 ? iron : rust,20);
      for (let j=0;j<12;j++) {
        const a = j * Math.PI/6, dx = Math.sin(a)*1.96, dz = Math.cos(a)*1.96;
        const vent = new THREE.BoxGeometry(.49,1.13,.055).rotateY(a).translate(x+dx,Yc+2.97,z+dz);
        parts.push(paint(vent,iron));
        cyl(x+dx,z+dz,.035,.035,Yc+5,Yc+5.74,pipe,6);
      }
      const hoop = new THREE.TorusGeometry(1.96,.04,5,24).rotateX(Math.PI/2).translate(x,Yc+5.74,z);
      parts.push(paint(hoop,rust));
      cyl(x, z, 2.3, 2.3, Yc + 4.5, Yc + 5, CON2, 14);
      cyl(x, z, 1.5, 0.4, Yc + 5, Yc + 6.6, CREAM, 14);
      for (let k = 0; k < 8; k++) { const t = k / 8 * Math.PI * 2; box(x + Math.cos(t) * 2.05 - 0.1, x + Math.cos(t) * 2.05 + 0.1, Yc - 1, Yc + 4.3, z + Math.sin(t) * 2.05 - 0.1, z + Math.sin(t) * 2.05 + 0.1, CON2); }
    }
  }

  // barrel chocks at each fort's stair top
  for (const b of FORT_BARRELS) {
    box(b.x - 0.48, b.x - 0.34, b.y, b.y + 0.16, b.z - 0.3, b.z + 0.3, C.wood);
    box(b.x + 0.34, b.x + 0.48, b.y, b.y + 0.16, b.z - 0.3, b.z + 0.3, C.wood);
  }
  // Hanging cords for every anchored picado span (in `town` static mesh so flags hang from a real string).
  const spans = picadoSpans();
  for (const { a, end } of spans) {
    const NSEG = 10;
    const pt = (t) => [a[0] + (end[0] - a[0]) * t, a[1] + (end[1] - a[1]) * t - Math.sin(t * Math.PI) * 0.45, a[2] + (end[2] - a[2]) * t];
    for (let i = 0; i < NSEG; i++) {
      const p0 = pt(i / NSEG), p1 = pt((i + 1) / NSEG);
      const segLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) + 0.01;
      const g = new THREE.BoxGeometry(0.022, 0.022, segLen);
      const o = new THREE.Object3D();
      o.position.set((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2);
      o.lookAt(p1[0], p1[1], p1[2]);
      o.updateMatrix();
      g.applyMatrix4(o.matrix);
      parts.push(paint(g, C.dark));
    }
  }

  const tex = buildTextures(lowEnd ? 256 : 512);
  const mat = grainMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, shadowSide: THREE.FrontSide }), tex, DAM);
  const detailedTown = shadows === 'live';
  const walls = detailedTown ? grainMaterial(new (surfaces ? THREE.MeshStandardMaterial : THREE.MeshLambertMaterial)({
    vertexColors:true, flatShading:!surfaces, shadowSide:THREE.FrontSide
  }),tex,DAM,true) : mat;
  const stations=STATIONS.map(s=>{
    const plaque=supplyPlaque(s,parts,paint);
    scene.add(plaque);
    // The church counter is already a carved cabinet. Keep the shop's
    // ammo chest beside the till instead of burying it in the counter.
    if(s.b!=='mision') {
      const col=s.kind==='ammo' ? [.1,.55,.55] : s.kind==='salsa' ? [.9,.18,.08] : [.95,.35,.6];
      const crate=supplyCase(paint,col,false).rotateY(s.yaw)
        .translate(s.b==='michoacana'?-11.49:s.x,s.y+.355,s.z);
      crate.userData.finish=finish.enamel;
      parts.push(crate);
    }
    return plaque;
  });
  portales(parts,paint);
  const trunks = new THREE.Mesh(townGeometry(treeParts,detailedTown), walls); scene.add(trunks);
  const town = new THREE.Mesh(townGeometry(parts,detailedTown), walls); scene.add(town);
  const tall = new THREE.Mesh(mergeGeometries(stalks),new THREE.MeshLambertMaterial({vertexColors:true}));
  const pos = tall.geometry.attributes.position, heights = pos.array.slice();
  const matrix = new THREE.Matrix4();
  function flattenCacti(jeep, dt, uproot) {
    const sin = jeep && Math.sin(jeep.yaw), cos = jeep && Math.cos(jeep.yaw);
    for (const c of cacti) {
      const dx=jeep && c.x-jeep.x, dz=jeep && c.z-jeep.z;
      const hit = jeep && Math.abs(jeep.y-c.y)<1.4
        && Math.abs(dx*cos-dz*sin)<1.24
        && Math.abs(dx*sin+dz*cos)<2.65;
      const k = hit ? .055 : Math.min(1,c.k+dt*1.8);
      if (k===c.k) continue;
      if (c.k===1) uproot?.(c);
      c.k=k;
      if (c.index != null) {
        nopales.getMatrixAt(c.index,matrix);
        matrix.elements[5]=k;
        nopales.setMatrixAt(c.index,matrix);
        nopales.instanceMatrix.needsUpdate=true;
      } else {
        for (let i=c.first;i<c.end;i++) pos.setY(i,c.y+(heights[3*i+1]-c.y)*k);
        pos.needsUpdate=true;
      }
    }
  }
  scene.add(nopales,tall);
  const stoneTargets = [];
  const solid = [town, trunks, nopales, tall, canopy]; // what throws and takes the sun's shadow
  const tiles = new THREE.MeshLambertMaterial({ map: tex.tiles, vertexColors: true, shadowSide: THREE.FrontSide });
  if (roofParts.length) {
    const roofs = new THREE.Mesh(mergeGeometries(roofParts), tiles);
    scene.add(roofs);
    solid.push(roofs);
  }

  // ---- ground: baked desert earth, sand along the creek, a little dry scrub where the water reaches. One smooth
  // sheet; textures.js blends the surfaces by the `splat` on each vertex.
  const step = surfaces ? .38 : lowEnd ? 2 : 1.5, GW = 120, GH = 196;
  const W = BOUNDS.x1 - BOUNDS.x0 + 10, Hl = BOUNDS.z1 - BOUNDS.z0 + 10;
  const gg = new THREE.PlaneGeometry(W, Hl, Math.round(W / step), Math.round(Hl / step)); gg.rotateX(-Math.PI / 2);
  const gp = gg.attributes.position;
  const trackDistance=railClearance();
  const inside = (x, z) => [Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, x)), Math.max(BOUNDS.z0, Math.min(BOUNDS.z1, z))];
  for (let i = 0; i < gp.count; i++) {
    let gx = gp.getX(i); const gz = gp.getZ(i);
    // El Paso Alto: the columns at its face move out to its top and foot edges, so the ground's drop stays inside the stone
    if (gx >= RIDGE_FACE.x0 && gx < RIDGE_FACE.x1 + step && Math.abs(gz) < RIDGE_FACE.z1 + step) gp.setX(i, gx = gx > RIDGE_FACE.x1 ? RIDGE_FACE.x1 + 0.02 : RIDGE_FACE.x0 - 0.02);
    const [x, z] = inside(gx, gz);
    // Bed the ballast and bridge approaches into the snow. The rail bed
    // covers the cut, so collision keeps the original walking surface.
    let y = terrain(x, z)-.047*(1-smooth((trackDistance(gx,gz)-.95)/.8));
    // keep terrain skirt below recessed tunnel & river-cavern floor slabs so nothing flickers
    const inTun = TUNNELS.some((tn) => Math.abs((gx - tn.x) * tn.tx + (gz - tn.z) * tn.tz) < tn.width * 0.5 + 1.2 && (gx - tn.x) * tn.nx + (gz - tn.z) * tn.nz > -0.45);
    const inCav = Math.abs(gx) < 3.5 && gz > BOUNDS.z1 - 0.35;
    if (inTun || inCav) y -= 1.8;
    if (gx < -35.7 && Math.abs(gz + 4) < 3) y = Math.min(y,4.58); // below the mine sleepers
    if (gx>44.5 && Math.abs(gz+48)<4) y-=.38;
    // The ground extends beyond the cliff. Tuck it under the descending
    // floors without pulling the walkable approach away from its sill.
    if (gx>=44.8 && gz>45 && gz<52) y=Math.min(y,-.36-.65*(gx-45));
    if (gx>=37.8 && gz>-3 && gz<10) y=Math.min(y,.31-.53*Math.max(0,gx-39));
    if (gx>=-18 && gx<=-6 && gz>=75.9) y=Math.min(y,1.14-.62*Math.max(0,gz-80));
    if (gx>29 && gz>=61) y=Math.min(y,.52-.57*Math.max(0,gz-62));
    gp.setY(i, y);
  }
  gg.computeVertexNormals();
  const gn = gg.attributes.normal, gcol = new Float32Array(gp.count * 3), gsplat = new Float32Array(gp.count * 3), guv = new Float32Array(gp.count * 2);
  const pads = [...BUILDINGS, ...fortRects, TOWER];
  const padDist = (x, z) => { let d = 99; for (const b of pads) d = Math.min(d, Math.max(b.x0 - x, x - b.x1, b.z0 - z, z - b.z1)); return d; };
  for (let i = 0; i < gp.count; i++) {
    const [x, z] = inside(gp.getX(i), gp.getZ(i));
    const cd = Math.abs(x - creekX(z)), nearWall = Math.min(x - BOUNDS.x0, BOUNDS.x1 - x, z - BOUNDS.z0, BOUNDS.z1 - z);
    const inCave = x > 25.8 && Math.abs(z)<54;
    const onTrail = inCave || (x < -24 && Math.abs(z) < 56) || (x<RIDGE_RAMP.x1 && Math.abs(z-RIDGE_RAMP.z)<3);
    const patch = fbm2(x * 0.07, z * 0.07), speck = fbm2(x * 0.33 + 40, z * 0.33);
    const rock = 1 - smooth((gn.getY(i) - 0.74) / 0.14);
    const sand = (1 - smooth((cd - 1.7) / 2.1)) * (1 - rock);
    const worn = Math.max(onTrail ? 0.85 : 0, 1 - smooth((nearWall - 1) / 5), 1 - smooth((padDist(x, z) - 0.4) / 3));
    const strip = smooth((cd - 2.4) / 1.2) * (1 - smooth((cd - 4) / 2)) * smooth((speck - 0.5) / 0.12);
    const garden = smooth((x-1)/3)*smooth((25-x)/3)*smooth((27-Math.abs(z-5))/6);
    const path = smooth((Math.min(Math.abs(z+8),Math.abs(z-22),Math.abs(x-23),Math.abs(x-2.5))-.7)/1.25);
    const scrub = Math.max(garden*path,strip, smooth((patch - 0.68) / 0.05)) * 0.8 * (1 - worn) * (1 - rock) * (1 - sand);
    gsplat.set([scrub, sand, rock], i * 3);
    const k = (0.86 + 0.28 * fbm2(x * 0.045 + 9, z * 0.045)) * (1 - 0.12 * worn) * (1 - 0.4 * (1 - smooth(cd / 1.5))) * (inCave ? 0.58 : 1);
    const pale = smooth((patch - 0.3) / 0.25) * (1 - scrub);
    const bore = 1 - 0.88 * Math.max(smooth((gp.getZ(i) - BOUNDS.z1) / 1.2), smooth((BOUNDS.z0 - gp.getZ(i)) / 1.2)); // the floor of a tunnel, back past the rock face, in the dark
    gcol.set([k * bore * (1 + 0.05 * pale), k * bore * (1 + 0.03 * pale), k * bore * (1 - 0.02 * pale)], i * 3);
    guv[i * 2] = gp.getX(i) / GW + 0.5; guv[i * 2 + 1] = 0.5 - gp.getZ(i) / GH;
  }
  gg.setAttribute('color', new THREE.BufferAttribute(gcol, 3)); gg.setAttribute('splat', new THREE.BufferAttribute(gsplat, 3)); gg.setAttribute('uv', new THREE.BufferAttribute(guv, 2));
  // The same through road serves La Troca and the December locomotive.
  const road = TRUCK_PATH.slice(1).map(([x,z],i)=>[...TRUCK_PATH[i],x,z]);
  const current = { value: 0 };
  const brush=shadows==='live' && !reduceMotion ? brushField() : null;
  if (surfaces) riverGardens(scene,current,brush);
  const groundMat = groundMaterial(tex, road, current, !!surfaces);
  const ground = new THREE.Mesh(gg, groundMat); scene.add(ground); solid.push(ground);

  // ---- canyon cliffs: one smooth skin of sandstone right round the canyon. Its foot stands on BOUNDS (the same
  // rectangle collide() and canyonCollide() use), so you stop at rock that looks like rock, and from there it only
  // ever moves back into the rock: leaning with height, stepped at two ledges, fluted into buttresses and alcoves.
  // It is a single surface, so nothing overlaps to shimmer and there are no see-through gaps. Over the lip it runs
  // back as the canyon's ridgeline until the country beyond (buildBeyond) passes under it. The strata are painted on
  // in bands; talus lies at its foot.
  const ridgeOf = (x, z) => 12.4 + 3.45 * Math.sin(z * 0.10 + x * 0.08)
    + 2.3 * Math.sin(z * 0.27 + x * 0.19 + 1.1) + 1.4 * Math.sin(x * 0.41 - z * 0.17 + 0.4)
    + 2.4 * smooth((fbm2(x*.048,z*.048)-.38)/.26);
  const rockMat = rockMaterial(tex);
  const showcase = shadows === 'live';
  let traces;
  if (showcase) {
    sediment(rockMat);
    const contact = trail(groundMat);
    for(const p of [...MAP.plants,...MAP.circles]) contact(p.x,p.z,p.r ? p.r+.55 : .87);
    for(const b of MAP.boxes) {
      if (!['ruin','freight','barricade'].includes(b.k)) continue;
      for(let x=b.x0;x<=b.x1;x+=.27) for(const z of [b.z0,b.z1]) contact(x,z,.43);
    }
    traces = battlefield(groundMat);
    const bluffs = new THREE.Mesh(eastBluffs(!!surfaces), rockMat);
    bluffs.name='Canyon bluffs';
    // Pick a bounded number of tufts from the painted grass patches. Keep
    // them off the truck lane and share the existing wind and shadow pass.
    const grass = [], scatter = rng(742);
    for(let i=0;i<15000 && grass.length<480;i++) {
      const v=Math.floor(scatter()*gp.count);
      if(gsplat[3*v]<.34) continue;
      const x=gp.getX(v)+scatter()-.5, z=gp.getZ(v)+scatter()-.5;
      if (!pointInPoly(x,z) || Math.abs(z)>71 || x>24 || x< -24) continue;
      if (road.some(([ax,az,bx,bz])=>segHitsRect({x:ax,z:az},{x:bx,z:bz},{x0:x,x1:x,z0:z,z1:z},2.3))) continue;
      grass.push([x,z]);
    }
    const verge = new THREE.Mesh(roadShoulders(contact,grass,trackDistance), new THREE.MeshLambertMaterial({
      vertexColors: true, side: THREE.DoubleSide, flatShading: true,
    }));
    scene.add(bluffs, verge);
    verge.receiveShadow = true;
    if (!reduceMotion) verge.material.onBeforeCompile = shader => {
      brush?.apply(shader,'uv.x');
      shader.uniforms.gustTime = current;
      shader.vertexShader = 'uniform float gustTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float gust = gustTime*2.4 + position.z*.87 + position.x*.39;
        transformed.x += uv.x * (.085*sin(gust) + .024*sin(2.8*gust));
        transformed.z += uv.x * .039*cos(gust*1.8);`);
    };
    solid.push(bluffs); stoneTargets.push(bluffs);
  }
  {
    // The holes the rock face opens for: the corner tunnels and La Boca del Río, each cut square, straight back to its
    // depth and up to `top` (inside its liner's ceiling), between two columns set inside the portal's stone jambs, so
    // neither the cut's sides nor its roof show round the portal. The dam's walls are pushed back whole, behind it.
    // k: the wall it is in.
    const OPEN = [
      ...TUNNELS.map((tn) => ({ k: tn.wall, x: tn.x, z: tn.z, hw: tn.width / 2, top: terrain(tn.x, tn.z) + tn.height + 0.4, depth: tn.depth + 1.4 })),
      { k: wallAt(19, 76), x: 0, z: BOUNDS.z1, hw: 2.8, top: creekWaterY(BOUNDS.z1) + 3.2 + 0.35, depth: 8.5 },
      // Cut the actual tunnel cross-section out of the face, without pushing back the surrounding rock.
      ...SECRET_HOLES.map((h) => {
        const mouth = (h.id === 'crack' ? VOIDS[0] : VOIDS.find(v => v.id === h.id))?.segs[0];
        return { k: wallAt(...h.wall), x: h.x, z: h.z, hw: mouth?.hw ?? h.hw, top: h.floor + (mouth?.ceil ?? h.height), bottom: h.floor - .2, secret: h.id };
      }),
      ...DAM_WALLS.map((k) => { const w = CANYON_WALLS[k]; return { k, x: (w.ax + w.bx) / 2, z: (w.az + w.bz) / 2, hw: w.len / 2 + 1, top: 999, depth: 16 }; }),
    ];
    const segBase = lowEnd ? 3.2 : showcase ? 1.1 : 2.0, FAN = lowEnd ? 3 : 4, cols = [];
    const DAM_ENDS = [CANYON_WALLS[DAM_WALLS[0]], CANYON_WALLS[DAM_WALLS.at(-1)]].map((w, i) => (i ? [w.bx, w.bz] : [w.ax, w.az]));
    let run = 0;
    // how far back into the rock a column can lean before it would pass the line where the neighbouring face, leaning
    // back too, meets it (a rock corner jutting into the canyon): past that the two faces crossed and folded into a fin
    const reach = (bx, bz, nx, nz) => {
      const ok = (o) => canyonOutDist(bx + nx * o, bz + nz * o) >= o - 0.05;
      let o = 0;
      while (o < 30 && ok(o + 0.5)) o += 0.5;
      if (o >= 30) return Infinity;
      for (let lo = o, hi = o + 0.5, i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = o = m; else hi = m; }
      return o;
    };
    // The wider west bend comes close to the rising mine. Leave stone
    // between the visible canyon face and the bore, even at the upper ledges.
    const mine = VOIDS[0].segs;
    const col = (bx, bz, nx, nz, s, wall, k = -1) => {
      const rc = reach(bx, bz, nx, nz), qx = bx + nx * 5, qz = bz + nz * 5, yb = terrain(bx - nx * 0.25, bz - nz * 0.25);
      let H = (ridgeOf(qx, qz) + 2.4 * (fbm2(qx * 0.11, qz * 0.11) - 0.5)) * (0.55 + 0.45 * smooth(rc / 7)); // a narrow nose of rock stands lower than the walls behind it
      const nearEnd = Math.min(...DAM_ENDS.map(([ex, ez]) => Math.hypot(bx - ex, bz - ez))); // the rock the dam's ends are keyed into stands over its crest
      if (k < 0 || !DAM_WALLS.includes(k)) H += Math.max(0, DAM.crest + 2.5 - (yb + H)) * smooth((11 - nearEnd) / 6);
      const cave = bx>37 && Math.abs(bz)<54 ? 1 : 0;
      const open = k < 0 ? null : OPEN.find((p) => p.k === k && Math.abs((bx - p.x) * CANYON_WALLS[k].tx + (bz - p.z) * CANYON_WALLS[k].tz) <= p.hw + 0.12) || null;
      const portal = k < 0 ? null : OPEN.filter(p => p.secret && p.k === k).sort((a,b)=>Math.abs(a.z-bz)-Math.abs(b.z-bz))[0];
      const bore = bx < -30 && bz < -8 && mine.find(t => bz <= t.az && bz >= t.bz);
      let setback = Infinity;
      if (bore) {
        const u = (bz - bore.az) / (bore.bz - bore.az);
        H = Math.max(H, bore.ay + u*(bore.by-bore.ay) + bore.ceil + 2.5 - yb);
        setback = Math.max(.5, bx - (bore.ax + u*(bore.bx-bore.ax)) - bore.hw - .95);
      }
      cols.push({ portal, setback, bx, bz, nx, nz, s, qx, qz, yb, H, cave, open, reach: rc, flute: smooth((fbm2(qx * 0.05 + 1, qz * 0.05) - 0.28) / 0.44),
        L1: yb + H * (0.34 + 0.1 * fbm2(qx * 0.03 + 5, qz * 0.03)), L2: yb + H * (0.66 + 0.08 * fbm2(qx * 0.03, qz * 0.03 + 7)) });
    };
    const N = CANYON_WALLS.length;
    for (let k = 0; k < N; k++) {
      const prev = CANYON_WALLS[(k + N - 1) % N], w = CANYON_WALLS[k];
      // Round every corner (concave and convex) with smooth normal interpolation so crests never fold into sky fins
      for (let f = 0; f < FAN; f++) {
        const a = f / FAN, mx = prev.nx + (w.nx - prev.nx) * a, mz = prev.nz + (w.nz - prev.nz) * a, l = Math.hypot(mx, mz) || 1;
        col(w.ax, w.az, mx / l, mz / l, run + f * 0.35, false, DAM_WALLS.includes(k) && DAM_WALLS.includes((k + N - 1) % N) ? k : -1); // between two of the dam's walls: behind it too
      }
      run += FAN * 0.35;
      const holes = OPEN.filter((p) => p.k === k), fine = Math.abs(w.nz) > 0.85 || holes.length > 0;
      const n = Math.max(2, Math.ceil(w.len / (surfaces ? .34 : fine && !lowEnd ? 0.8 : segBase)));
      const cut = holes.flatMap((p) => {
        const uc = (p.x - w.ax) * w.tx + (p.z - w.az) * w.tz;
        if (p.secret) return [uc - p.hw, uc, uc + p.hw];
        return [-0.55, -0.1, 0.1, 0.55].map((e) => uc + Math.sign(e) * p.hw + e); });
      const us = [...cut, ...Array.from({ length: n }, (_, i) => w.len * (i + 0.5) / n).filter((u) => cut.every((q) => Math.abs(q - u) > 0.25))].filter((u) => u > 0.12 && u < w.len).sort((a, b) => a - b);
      for (const u of us) col(w.ax + w.tx * u, w.az + w.tz * u, w.nx, w.nz, run + u, true, k);
      run += w.len;
    }
    // Smooth rim normals & reach across neighbouring columns so corners round back smoothly at height
    let rnx = cols.map((c) => c.nx), rnz = cols.map((c) => c.nz);
    for (let pass = 0; pass < 4; pass++) {
      const nx2 = new Float64Array(cols.length), nz2 = new Float64Array(cols.length);
      for (let i = 0; i < cols.length; i++) {
        const i0 = (i - 1 + cols.length) % cols.length, i1 = (i + 1) % cols.length;
        const sx = rnx[i0] + rnx[i] * 2 + rnx[i1], sz = rnz[i0] + rnz[i] * 2 + rnz[i1], sl = Math.hypot(sx, sz) || 1;
        nx2[i] = sx / sl; nz2[i] = sz / sl;
      }
      rnx = Array.from(nx2); rnz = Array.from(nz2);
    }
    cols.forEach((c, i) => { c.rnx = rnx[i]; c.rnz = rnz[i]; });
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 1; i < cols.length; i++) cols[i].reach = Math.min(cols[i].reach, cols[i - 1].reach + 2 * (cols[i].s - cols[i - 1].s));
      for (let i = cols.length - 2; i >= 0; i--) cols[i].reach = Math.min(cols[i].reach, cols[i + 1].reach + 2 * (cols[i + 1].s - cols[i].s));
    }
    // Smooth the *outer* rim in metres along the perimeter. Extending each
    // face normal separately across a tight corner folds it back on itself.
    const RIM = 21;
    for (const [i,c] of cols.entries()) {
      let x=0, z=0, weight=0;
      const at = j => cols[(j+cols.length)%cols.length];
      const distance = (a,b) => (a.s-b.s+run)%run;
      for (const dir of [-1,1]) for (let j=dir>0 ? i+1 : i;;j+=dir) {
        const p=at(j), d=dir>0 ? distance(p,c) : distance(c,p);
        if (d>18) break;
        const w=(1-smooth(d/18))*distance(at(j+1),at(j-1));
        x+=w*(p.bx+RIM*p.nx); z+=w*(p.bz+RIM*p.nz); weight+=w;
      }
      c.rx=x/weight; c.rz=z/weight;
    }
    cols.push({ ...cols[0], s: run });
    // how far back into the rock the face stands at height y
    const back = (c, y) => {
      const h = y - c.yb, hf = Math.max(0, h) / c.H, up = smooth(h / 3);
      let d = 1.5 * hf * hf + 2.6 * c.flute * up
        + 0.9 * smooth((y - c.L1) / 0.8) + 1.2 * smooth((y - c.L2) / 0.8)
        + 0.7 * (fbm2(c.qx * 0.4 + y * 0.13, c.qz * 0.4 + y * 0.31) - 0.5) * up
        + 1.6 * smooth((hf - 0.86) / 0.14) ** 2;
      // Recess the softer beds between ledges. Only carve outward, fading
      // to the original surface at the foot, skyline and tunnel surrounds.
      if (showcase && !c.open) {
        d += sandstoneCut(c.qx,c.qz,h,c.H);
        if (surfaces) {
          const vein=h+.47*Math.sin(c.qx*.51+c.qz*.33)+.29*fbm2(c.qx,c.qz);
          const fissure=1-Math.abs(2*fbm2(c.qx*.47+h*.047,c.qz*.47-h*.06)-1);
          const seam=Math.max(0,Math.cos(vein*3.6))**5;
          d+=up*(1-smooth((hf-.82)/.18))*(.68*fissure**9+.32*seam+
            .49*(fbm2(c.qx*1.5+vein*.6,c.qz*1.5+vein*2.7)-.5));
        }
      }
      d = Math.max(h < 3 ? 0 : -0.35, d);
      if (c.portal && (!c.open || c.open.secret)) {
        const p = c.portal;
        const lateral=p.z===76 ? Math.abs(c.bx-p.x) : Math.abs(c.bz-p.z);
        d *= smooth(Math.max(y-p.top-1.8,lateral-p.hw)/2);
      } else if (c.open && y <= c.open.top + 1e-3) return c.open.depth;
      return Math.min(c.setback, c.reach, d * Math.min(1, c.reach / 10) * (1 - 0.85 * c.cave * (1 - smooth((h - 3.6) / 2))));
    };
    const PAL = [C.stoneC, C.stoneA, C.stoneB, C.stoneD, C.stoneA, C.scree].map((c) => c.map((v) => v * 1.22));
    const SCRUB = [0.62, 0.56, 0.3];
    const NF = surfaces ? 86 : lowEnd ? 11 : showcase ? 30 : 17, NT = lowEnd ? 6 : 10, RN = NF + NT, M = cols.length;
    const pos = new Float32Array(M * RN * 3), colr = new Float32Array(M * RN * 3), uv = new Float32Array(M * RN * 2), idx = [];
    // Signed distance below each local crest, independent of cliff height and detail level.
    const snowCap = new Float32Array(M * RN);
    const lintel = 3;
    cols.forEach((c, i) => {
      const yTop = c.yb + c.H, dTop = back(c, yTop);
      const rowY = (j) => c.yb - 1.5 + (c.H + 1.5) * j / (NF - 1);
      let jo = -1; if (c.open && c.open.top < c.yb + c.H) for (let j = 0; j < NF - 1; j++) if (rowY(j) <= c.open.top) jo = j;
      for (let j = 0; j < RN; j++) {
        let y, o;
        if (j < NF) {
          const p = c.open;
          if (p?.secret) {
            // Every column meets the same sill and lintel, even on the coarse mobile grid.
            y = j <= lintel ? p.bottom + (p.top - p.bottom) * j / lintel
              : p.top + (yTop - p.top) * (j - lintel) / (NF - 1 - lintel);
          } else {
            // A full-height setback (dam) has no header. Never use its sentinel height as a vertex.
            y = jo < 0 ? rowY(j) : j === jo ? p.top : j === jo + 1 ? p.top + .3 : rowY(j);
          }
          o = back(c, y);
        }
        else {
          o = dTop;
          y = yTop;
        }
        const dirK = c.open ? 0 : smooth(j / (NF - 1)) * 0.85 * (1 - smooth((c.reach - 18) / 8));
        const ex = c.nx + (c.rnx - c.nx) * dirK, ez = c.nz + (c.rnz - c.nz) * dirK, el = Math.hypot(ex, ez) || 1;
        const q = i * RN + j;
        let x = c.bx + (ex / el) * o, z = c.bz + (ez / el) * o;
        if (j>=NF) {
          const t=(j-NF+1)/NT;
          x+=(c.rx-x)*t; z+=(c.rz-z)*t;
          // The canyon floor's end-bank curve is only defined inside the
          // playable map. Extrapolating it here made the southern cliffs soar.
          const crown=c.yb+ridgeOf(x,z)+1.8+2.4*(fbm2(x*.16,z*.16)-.5);
          y+=smooth(t*1.7)*(crown-y)+1.3*Math.sin(t*Math.PI)-7*smooth((t-.72)/.28);
          o+=t*(RIM-dTop);
        }
        // The river bank rises quadratically outside the map. Sink the hidden
        // rim under the reservoir and keep the abutments at either end.
        const basin = smooth((-z - 75)/5) * smooth((29-Math.abs(x-DAM.cx))/5);
        y -= Math.max(0,y - 17) * basin;
        // Carry the west rim over the uphill tunnel, including the last
        // landing behind the abutment. Keep the visible cliff face intact.
        if (j >= NF-1 && x < -20 && z < -10) {
          const cover = Math.min(26.3, 8 + (-z-4)*.25);
          y += Math.max(0,cover-y)*smooth((-x-20)/2)*smooth((-z-10)/7);
        }
        pos.set([x,y,z], q * 3);
        snowCap[q] = j < NF ? y-yTop+Math.min(2.8,c.H*.18) : 2.8;
        uv.set([c.s / run * Math.round(run / 7), (j < NF ? y : yTop + (o - dTop)) / 7], q * 2);
        const band = (y - c.yb) * 0.21 + 1.6 * fbm2(c.qx * 0.02 + 3, c.qz * 0.02) + 0.4 * fbm2(c.qx * 0.15, c.qz * 0.15 + y * 0.6), b0 = Math.floor(band);
        const a = PAL[((b0 % PAL.length) + PAL.length) % PAL.length], b = PAL[(((b0 + 1) % PAL.length) + PAL.length) % PAL.length], f = smooth((band - b0 - 0.35) / 0.3);
        const top = j < NF ? 0 : smooth((j - NF + 1) / 2) * (0.5 + 0.5 * fbm2(c.qx * 0.2, c.qz * 0.2 + j));
        const k = (0.88 + 0.24 * fbm2(c.qx * 0.5 + y, c.qz * 0.5 - y * 0.4)) * (1 - 0.3 * smooth((fbm2((c.qx + c.qz) * 0.55, y * 0.05 + 9) - 0.56) / 0.2) * (j < NF ? 1 : 0));
        for (let m = 0; m < 3; m++) colr[q * 3 + m] = ((a[m] + (b[m] - a[m]) * f) * (1 - top) + SCRUB[m] * top) * k;
        if (i < M - 1 && j < RN - 1) {
          const hole = j < lintel && c.open === cols[i + 1].open && c.open?.secret;
          if (!hole) idx.push(q, q + RN, q + 1, q + RN, q + RN + 1, q + 1);
        }
      }
    });
    if (showcase) {
      // Estimate local sky occlusion from the four adjacent rock samples.
      // Darken recessed corners without baking the sun direction into them.
      for (let i=0;i<M;i++) for(let j=1;j<NF-1;j++) {
        const c=cols[i];
        if (c.open) continue;
        const v=(i*RN+j)*3;
        let recess=0;
        for(const u of [v-3,v+3,((i+M-2)%(M-1)*RN+j)*3,((i+1)%(M-1)*RN+j)*3]) {
          const dx=pos[v]-pos[u], dz=pos[v+2]-pos[u+2];
          recess+=(dx*c.nx+dz*c.nz)/Math.max(.35,Math.hypot(dx,pos[v+1]-pos[u+1],dz));
        }
        const shade=1-.195*Math.min(1.8,Math.max(0,recess));
        for(let k=0;k<3;k++) colr[v+k]*=shade;
      }
    }
    // Relax upper crest rows laterally so adjacent wall corners blend smoothly without any protruding fin
    for (let pass = 0; pass < 2; pass++) {
      for (let j = NF - 1; j < RN; j++) {
        const yTmp = new Float32Array(M - 1);
        for (let i = 0; i < M - 1; i++) {
          const i0 = (i - 1 + (M - 1)) % (M - 1), i1 = (i + 1) % (M - 1);
          yTmp[i] = 0.25 * pos[(i0 * RN + j) * 3 + 1] + 0.5 * pos[(i * RN + j) * 3 + 1] + 0.25 * pos[(i1 * RN + j) * 3 + 1];
        }
        for (let i = 0; i < M - 1; i++) pos[(i * RN + j) * 3 + 1] = yTmp[i];
        pos[((M - 1) * RN + j) * 3 + 1] = pos[j * 3 + 1];
      }
    }
    // Carry the upper rim over the turbine hall at the back of the NE tunnel.
    for(let i=0;i<M;i++) for(let j=NF;j<RN;j++) {
      const k=(i*RN+j)*3;
      if(pos[k]>28 && pos[k+2]<-62) pos[k+1]=Math.max(pos[k+1],25);
      if(pos[k]<-27 && pos[k+2]<-61) pos[k+1]=Math.max(pos[k+1],27.2);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('snowCap', new THREE.BufferAttribute(snowCap,1));
    rg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); rg.setAttribute('color', new THREE.BufferAttribute(colr, 3)); rg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    // The opening is permanent. A separate stack of crates seals the mine.
    carveEastWorks(pos,idx);
    rg.setIndex(idx); rg.computeVertexNormals();
    const rn = rg.attributes.normal, last = (M - 1) * RN, va = new THREE.Vector3(), vb = new THREE.Vector3(); // the join: both ends share one shading
    for (let j = 0; j < RN; j++) { va.fromBufferAttribute(rn, j).add(vb.fromBufferAttribute(rn, last + j)).normalize(); rn.setXYZ(j, va.x, va.y, va.z); rn.setXYZ(last + j, va.x, va.y, va.z); }
    const cliffs = new THREE.Mesh(rg, rockMat); cliffs.name='Canyon walls'; scene.add(cliffs); solid.push(cliffs); stoneTargets.push(cliffs);
  }

  // Hard cover reaches the server's top plane. Loose fragments stay small.
  const coverParts=[];
  const rockParts = [ridgeStone(RIDGE_FACE,MAP.boxes.filter(b=>b.k==='ridge_face'),terrain,fbm2,lowEnd),
    abutment(DAM,-1,fbm2,lowEnd), abutment(DAM,1,fbm2,lowEnd)];
  // A continuous sandstone shoulder supports the crest and the control room.
  {
    const house=GATEHOUSE;
    // Bed into the canyon rim above the truck portal. Keep the ledges
    // between the valley and the galleries, including the upper pump hall.
    const buttress=(x,z,w,d,y0,y1,angle=0)=>{
      const cliff=sandstoneShelf({x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,y0,y1,k:'cave_rock'},fbm2,lowEnd);
      cliff.translate(-x,0,-z).rotateY(-angle).translate(x,0,z);
      const positions=cliff.getAttribute('position');
      const faces=Array.from({length:positions.count},(_,i)=>i);
      carveEastWorks(positions.array,faces);
      cliff.setIndex(faces);
      rockParts.push(cliff.toNonIndexed());
    };
    // Keep a solid rock cap above the upper pump room and behind the stairwell.
    buttress(32.4,-74.3,10.4,9.1,24.42,25.58,.08);
    buttress(31.8,-87.7,10.3,6.4,24.35,30.6);
    buttress(30.6,-85.9,10.7,4.85,24.35,29.1);
    buttress(33.9,-81.6,5.1,6.4,24.35,28.8);
    buttress(22.5,-73.8,7.4,4.5,7,23.7,.58);
    buttress(26.4,-70.6,6.7,4.8,7,22.2,.59);
    buttress(31.8,-69.1,9.3,2.8,4,24.85);
    buttress(34,-66.6,8,6.3,1,20,.59);
    buttress(39.5,-63,8.7,6.7,1,21,.59);
    buttress((house.x0+house.x1)/2,(house.z0+house.z1)/2,
      house.x1-house.x0+1.8,house.z1-house.z0+1.1,14,house.y-.5);
    buttress((APRON.x0+house.x0)/2,-76.6,house.x0-APRON.x0+.4,4.7,4,house.y-.6);
  }
  for (const c of MAP.circles) {
    if (c.k !== 'rock') continue;
    const y = c.y0 + .5;
    (surfaces ? coverParts : rockParts).push(sandstone(c.x, y, c.z, c.r, c.y1-y, tint(C.rock2, 1.05 + R()*.24), R, !lowEnd));
  }
  for(const b of MAP.boxes){
    if(!['outcrop','overhang','cave_brow','cave_fin'].includes(b.k)) continue;
    const form=b.k==='cave_fin' ? {...b,y1:b.y1+1.4} : b;
    rockParts.push(sandstoneShelf(form,fbm2,lowEnd));
  }
  // Where a projecting shelf meets the parent cliff, leave successively
  // shorter, darker beds beneath it. Leave the walking strip clear.
  for(const b of MAP.boxes) if(b.k==='overhang'){
    const z=(b.z0+b.z1)/2, wall=canyonSpanX(z)[0];
    rockParts.push(sandstoneShelf({...b,x1:Math.min(-34.87,wall+1.42),
      z0:b.z0-.7,z1:b.z1+.45,y0:b.y0-1.68,y1:b.y0+1.45},fbm2,lowEnd));
    rockParts.push(sandstoneShelf({...b,x1:b.x1-.85,
      z0:b.z0+.62,z1:b.z1+.93,y0:b.y1-.78,y1:b.y1+1.11},fbm2,lowEnd));
  }
  // Broken shoulders and pebble fans follow the curved dirt ascent.
  const erode=rng(7864);
  for(const side of [-1,1]) for(let i=0;i<(lowEnd?18:39);i++){
    const t=erode(), x=RIDGE_RAMP.x1+(RIDGE_RAMP.x0-RIDGE_RAMP.x1)*t;
    const z=RIDGE_RAMP.z+.35*Math.sin(t*Math.PI*2)+side*(1.39+erode()*1.52);
    const r=.08+.46*erode()**2;
    rockParts.push(sandstone(x,terrain(x,z)-.046,z,r,r*.72,C.stoneA,erode,!lowEnd));
  }
  // Fractured toes break up the longer beds where they meet the trail.
  for(const b of MAP.boxes) if(b.k==='outcrop'){
    for(const side of [-1,1]) for(let i=0;i<5;i++){
      const x=b.x0+erode()*(b.x1-b.x0), z=(side<0?b.z0:b.z1)+side*erode()*.48;
      const r=.14+.46*erode()**2;
      rockParts.push(sandstone(x,terrain(x,z)-.08,z,r,r*(.54+erode()*.44),C.stoneD,erode,!lowEnd));
    }
  }
  for (const q of MAP.talus) {
    if (lowEnd && q.r < .35) continue;
    rockParts.push(sandstone(q.x, q.y, q.z, q.r, q.r*(.25+q.sq), R()<.5 ? C.scree : C.stoneA, R, false));
  }
  // scree fallen off El Paso Alto's face, over the ground's slope into its foot
  const fall = rng(2611);
  for (let z = RIDGE_FACE.z0 + .4; z < RIDGE_FACE.z1; z += .45 + fall()*2.8) {
    const count = 2 + Math.floor(fall()*5);
    for (let i=0;i<count;i++) {
      const x = RIDGE_FACE.x1 + fall()*.86, dz = z+fall()*1.6-.8;
      const r = (.12 + fall()*.48)/(1+i*.25);
      rockParts.push(sandstone(x,terrain(x,dz)-.04,dz,r,r*(.48+fall()*.78),fall()<.5 ? C.scree : C.stoneA,fall,false));
    }
  }
  // wet boulders either side of the spillway's foot
  const spring = rng(381), wy = creekWaterY(BOUNDS.z0);
  for (const s of [-1,1]) {
    for (const [x,z,r,h] of [[3.7,.5,1.14,1.7],[4.3,1.7,.82,1.07],[3.2,2.2,.54,.66]]) {
      rockParts.push(sandstone(s*x,wy-.31,BOUNDS.z0+z,r,h,tint(C.rock,.75),spring,!lowEnd));
    }
  }
  // Natural stratified sandstone formation for La Cueva del Eco (matches cliff strata palette & seamlessly merges east)
  {
    const caveFloorY = terrain(CAVE.mid.x, CAVE.mid.z);
    const ceilY = caveFloorY + CAVE.roof.clearH;
    const CAVE_PAL = [C.stoneC, C.stoneA, C.stoneB, C.stoneD, C.stoneA, C.scree].map((c) => c.map((v) => v * 1.22));
    const CAVE_SCRUB = [0.62, 0.56, 0.3];
    const finishSandstone = (g, topBlend = 0) => {
      g.computeVertexNormals(); g = g.toNonIndexed();
      const p = g.attributes.position, c = new Float32Array(p.count * 3), u = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) {
        const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
        const band = (py - caveFloorY) * 0.22 + 1.2 * fbm2(px * 0.04 + 3, pz * 0.04) + 0.35 * fbm2(px * 0.16, pz * 0.16 + py * 0.55);
        const b0 = Math.floor(band);
        const a = CAVE_PAL[((b0 % CAVE_PAL.length) + CAVE_PAL.length) % CAVE_PAL.length];
        const b = CAVE_PAL[(((b0 + 1) % CAVE_PAL.length) + CAVE_PAL.length) % CAVE_PAL.length];
        const f = smooth((band - b0 - 0.35) / 0.3);
        const scrub = topBlend ? smooth((py - topBlend) / 2.2) * (0.35 + 0.45 * fbm2(px * 0.15, pz * 0.15)) : 0;
        const lit = 0.82 + 0.24 * fbm2(px * 0.35 + py * 0.12, pz * 0.35);
        for (let m = 0; m < 3; m++) c[i * 3 + m] = ((a[m] + (b[m] - a[m]) * f) * (1 - scrub) + CAVE_SCRUB[m] * scrub) * lit;
        // Use a plan projection for flat triangles. Projecting by
        // height on the vault smears one texel across the entire roof.
        const j=i-i%3;
        const flat=Math.abs(g.attributes.normal.getY(j))>.66;
        u[i*2]=(flat ? px : px+pz*.6)/6;
        u[i*2+1]=(flat ? pz : py)/6;
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
      return g;
    };
    for(const spur of CAVE_SPURS){
      rockParts.push(sandstoneShelf({...spur,k:'cave_rock',y0:-1.7,y1:ceilY+2.5},fbm2,lowEnd));
    }
    // Natural arched cave brow & terraced upper sandstone headland spanning both mouths without flat slabs
    {
      const NZ = lowEnd ? 76 : 140, NV = lowEnd ? 18 : 32;
      const browPos = new Float32Array((NZ + 1) * (NV + 1) * 3), browIdx = [];
      const mouthArch = (z) => {
        const nBell = Math.exp(-(((z + 15.2) / 4.2) ** 2));
        const sBell = Math.exp(-(((z - 17.8) / 4.2) ** 2));
        return Math.max(nBell, sBell, Math.exp(-(((z+51)/4.5)**2)));
      };
      for (let iz = 0; iz <= NZ; iz++) {
        const tz = iz / NZ, z = CAVE.roof.z0 + (CAVE.roof.z1-CAVE.roof.z0)*tz;
        const arch = mouthArch(z), endSink = smooth((Math.abs(z) - 48.5) / 5.5);
        const browLow = ceilY + .12 + .62 * arch - .24 * endSink;
        const topY = ceilY + 9.2 - 3.4 * endSink + 1.8 * Math.sin(z * 0.16 + 0.5) + 1.2 * fbm2(z * 0.12, 4);
        const lipX = 25.85 + 0.85 * Math.sin(z * 0.22 + 0.9) + 1.1 * smooth((Math.abs(z) - 46) / 9) + 0.5 * arch;
        for (let iv = 0; iv <= NV; iv++) {
          const tv = iv / NV;
          let x, y;
          if (tv < 0.22) { // underside ceiling sloping back inside cave without ever dipping below ceilY
            const k = tv / 0.22;
            x = 46 + (lipX - 46) * k;
            const folds=fbm2(x*.57+3,z*.42)+.25*Math.sin(x*1.33+z*.26);
            y=ceilY+.05+(browLow-ceilY-.05)*smooth(k)+.44*(folds-.32);
          } else { // tiered sandstone cliff face climbing back into the east rim
            const k = (tv - 0.22) / 0.78;
            const step1 = smooth((k - 0.28) / 0.14) * 2.1;
            const step2 = smooth((k - 0.62) / 0.14) * 2.8;
            const rough = 0.72 * (fbm2(z * 0.22 + k * 2, k * 4.5) - 0.5) * Math.sin(k * Math.PI);
            x = lipX + step1 + step2 + (46 - (lipX + 4.9)) * (k ** 1.35) + rough;
            y = browLow + (topY - browLow) * smooth(k) + 0.35 * (fbm2(x * 0.2, z * 0.2) - 0.5);
          }
          const q = iz * (NV + 1) + iv;
          // Erode the ends in depth so the exposed rims have a broken silhouette.
          const edge=smooth((Math.abs(z)-48)/7);
          const cut=edge*Math.sign(z-1.5)*(.32*Math.sin(x*.45+y*.24)+.15*Math.sin(y*1.92+x*.3));
          browPos.set([x, y, z+cut], q * 3);
          if (iz < NZ && iv < NV) {
            const a = q, b = a + 1, c = a + NV + 1, d = c + 1;
            browIdx.push(a, c, b, b, c, d);
          }
        }
      }
      // Complete the cross-section over the crest and down its buried back.
      // Both portals use the same boundary vertices as the vault. The cap has
      // its own normals so light can't bleed around the rim into the tunnel.
      for (let iz=0;iz<NZ;iz++) {
        const a=iz*(NV+1), b=a+NV, c=a+NV+1, d=c+NV;
        browIdx.push(b,d,a, a,d,c);
      }
      for (const end of [0,NZ]) {
        const points=[], positions=[];
        for (let j=0;j<=NV;j++) {
          const q=(end*(NV+1)+j)*3;
          points.push(new THREE.Vector2(browPos[q],browPos[q+1]));
          positions.push(browPos[q],browPos[q+1],browPos[q+2]);
        }
        const cap=new THREE.BufferGeometry();
        cap.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
        const tris=THREE.ShapeUtils.triangulateShape(points,[]).flat();
        cap.setIndex(end ? tris : tris.reverse());
        rockParts.push(finishSandstone(cap,ceilY+6.4));
      }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.BufferAttribute(browPos, 3));
      bg.setIndex(browIdx);
      rockParts.push(finishSandstone(bg, ceilY + 6.4));
    }
    // Broken beds around the end faces. Keep their lowest points over the path.
    const capRng=rng(1148);
    for (const z of [CAVE.roof.z0,CAVE.roof.z1]) {
      for (const [x,dy,r,h] of [[29.6,1.41,2.7,2.48],[33.2,1.48,3.25,2.62],
        [36.4,1.55,3.06,3.1],[33.9,3.36,2.76,1.93],[37.6,3.98,2.66,2.72]]) {
        rockParts.push(sandstone(x,ceilY+dy,z-Math.sign(z)*1.44,r,h,C.stoneA,capRng,!lowEnd));
      }
    }
    // Weathered sandstone shoulders flanking the cave openings (strictly outside walkable paths)
    for (const [sx, sy, sz, sr, sh, col] of [
      [27.4, caveFloorY - 0.2, -20.8, 2.5, 4.6, C.stoneA],
      [27.6, caveFloorY - 0.2, 23.6, 2.6, 4.8, C.stoneA],
      [27.6, ceilY - .5, -20.5, 1.9, 3.4, C.stoneD],
      [27.8, ceilY - .5, 23.3, 2.0, 3.5, C.stoneD],
      [29.2, ceilY + 2.8, -5.0, 2.2, 4.2, C.stoneB],
      [29.2, ceilY + 2.8, 7.8, 2.2, 4.0, C.stoneB],
    ]) rockParts.push(sandstone(sx, sy, sz, sr, sh, tint(col, 1.12), R, !lowEnd));
    // Rubble collects on the protected side of each bend.
    for(const b of MAP.boxes) if(b.k==='cave_fin' && b.z1-b.z0>3) {
      const end=b.x0<30 ? b.x1 : b.x0;
      for(let i=0;i<(lowEnd?8:21);i++){
        const s=capRng()<.5 ? 1 : -1, x=end+(b.x0<30 ? -1:1)*capRng()*3.1;
        const z=(s>0?b.z1:b.z0)+s*capRng()*.74;
        const r=.081+.46*capRng()**2;
        rockParts.push(sandstone(x,terrain(x,z)-.05,z,r,r*.77,C.stoneC,capRng,!lowEnd));
      }
    }
    // Bundles of tapering calcite hang from the vault instead of floating
    // rocks. Stop well above the player and the lamp line.
    for (let i = 0; i < 30; i++) {
      const x = 31.1 + R()*4, z = -49 + i*3.34;
      for (let k = 0; k < (lowEnd ? 2 : 4); k++) {
        const h = 1.02 + R()*.55 - k*.14;
        const tooth = new THREE.CylinderGeometry(.34+.15*R(), .027, h, 6, 1, true);
        tooth.translate(x+.42*Math.sin(k*2), ceilY+.48-h/2, z+.42*Math.cos(k*2));
        const g = tooth.toNonIndexed(), p = g.attributes.position, c = [];
        for (let j = 0; j < p.count; j++) c.push(...tint(C.stoneD, p.getY(j)<ceilY ? 1.18 : .45));
        g.setAttribute('color', new THREE.Float32BufferAttribute(c,3));
        rockParts.push(g);
      }
    }
  }
  let coverMesh, gardenMesh;
  if (surfaces) {
    coverMesh=new THREE.Mesh(mergeGeometries(coverParts),rockMat);
    gardenMesh=new THREE.Mesh(mergeGeometries(gardenParts),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.67}));
    scene.add(coverMesh,gardenMesh);
    solid.push(coverMesh,gardenMesh);
  }
  const rocks = new THREE.Mesh(mergeGeometries(rockParts), rockMat); rocks.name = "Canyon sandstone"; scene.add(rocks); solid.push(rocks); stoneTargets.unshift(rocks,coverMesh);

  const laserTargets = [town,ground,...stoneTargets];
  // ---- La Presa El Tapón's face: one curved sheet of concrete, wall to wall and from the creek bed to the crest,
  // leaning back as it climbs. Its pour blocks, joints and the seep streaks under the crest are painted on in its shader.
  {
    const { r: R, cx: CX, cz: CZ, th: TH, crest: Yc } = DAM, NA = lowEnd ? 40 : 64, NY = lowEnd ? 18 : 30, a0 = -TH - 0.012, a1 = TH + 0.012, p = [], col = [], ix = [];
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NA; i++) {
      const a = a0 + (a1 - a0) * i / NA, y = -1.5 + (Yc + 1.5) * j / NY, [x, z] = damPoint(a, y);
      p.push(x, y, z);
      const k = 0.95 + 0.1 * fbm2(x * 0.05, y * 0.08) - 0.12 * (1 - smooth((y - 1) / 3)); // darker where the creek splashes it
      col.push(0.8 * k, 0.74 * k, 0.64 * k);
    }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { const q = j * (NA + 1) + i; ix.push(q, q + 1, q + NA + 2, q, q + NA + 2, q + NA + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals();
    // Paint into the concrete shader in arc metres. One continuous stencil
    // follows the curved batter even where the lean changes across a letter.
    const cv=document.createElement('canvas');
    cv.width=lowEnd ? 2048 : 4096; cv.height=cv.width/16;
    const ctx=cv.getContext('2d'), wear=rng(1962);
    ctx.scale(cv.width/4096,cv.width/4096);
    ctx.font='900 174px "Arial Black", Arial, sans-serif';
    ctx.textAlign='center';
    ctx.lineJoin='round';
    for (const [text,x,width] of [['PRESA EL TAPÓN',995,1210],['1962',3096,510]]) {
      ctx.lineWidth=19;
      ctx.strokeStyle='#392b24'; ctx.strokeText(text,x,208,width);
      ctx.strokeStyle='#16373b'; ctx.strokeText(text,x,198,width);
      ctx.fillStyle='#fff0c5'; ctx.fillText(text,x,198,width);
      for (const side of [-1,1]) {
        ctx.fillStyle='#94452c';
        ctx.fillRect(x+side*(width/2+43)-26,127,52,19);
        ctx.fillStyle='#16373b';
        ctx.fillRect(x+side*(width/2+43)-26,155,52,9);
      }
    }
    ctx.globalCompositeOperation='destination-out';
    for (let i=0;i<5800;i++) {
      ctx.globalAlpha=.15+.65*wear();
      ctx.fillRect(wear()*4096,wear()*256,1+wear()*6,1+wear()*4);
    }
    const stencil=new THREE.CanvasTexture(cv);
    stencil.colorSpace=THREE.SRGBColorSpace;
    stencil.anisotropy=4;
    const m = new THREE.MeshLambertMaterial({ vertexColors:true, map:stencil });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.tGrain = { value: tex.concrete };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDam;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDam = (modelMatrix * vec4(transformed, 1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '').replace('#include <common>', '#include <common>\nuniform sampler2D tGrain;\nvarying vec3 vDam;').replace('#include <color_fragment>', `#include <color_fragment>
        float u = atan(vDam.x - ${CX.toFixed(3)}, ${CZ.toFixed(3)} - vDam.z) * ${R.toFixed(2)}; // metres along the arc
        vec2 slabUV=vec2(u,vDam.y);
        vec3 paste=texture2D(tGrain,slabUV*.147).rgb;
        vec3 aggregate=texture2D(tGrain,slabUV.yx*.62).rgb;
        vec2 stencilUV=vec2(.5+u/42.,.5+(vDam.y-15.75)/2.625);
        vec4 paint=texture2D(map,stencilUV);
        diffuseColor.rgb=mix(diffuseColor.rgb,paint.rgb,paint.a);
        diffuseColor.rgb *= (.38+.62*paste)*(.46+.54*aggregate);
        // Chamfered pour joints and paired form-tie sockets, filtered at distance.
        vec2 cell=slabUV/vec2(2.4,1.5);
        vec2 edge=fract(cell), fw=max(fwidth(cell),vec2(.001));
        vec2 gap=abs(edge-.5);
        vec2 joint=smoothstep(.486-fw,.495+fw,gap)*min(vec2(1.),.021/fw);
        vec2 lip=smoothstep(.966-fw,.988+fw,edge)*min(vec2(1.),.022/fw);
        diffuseColor.rgb *= 1.-.46*max(joint.x,joint.y)+.18*max(lip.x,lip.y);
        vec2 tie=(gap-vec2(.34,.28))*vec2(2.4,1.5);
        float socket=length(tie), blur=max(.004,fwidth(socket));
        diffuseColor.rgb *= 1.-.65*(1.-smoothstep(.026-blur,.036+blur,socket))*min(1.,.035/blur);
        float grain=texture2D(tGrain,vec2(u*.36,vDam.y*.025)).g;
        float run=smoothstep(.015,.4,1.-grain);
        float streak=(.22+.78*run)*smoothstep(6.,25.,vDam.y);
        float rust=streak*(1.-smoothstep(.008,.085,abs(edge.x-.5)-.41+grain*.035));
        float wet=1.-smoothstep(.3,5.8,vDam.y-run*1.9);
        float spray=1.-smoothstep(2.9,4.6,abs(u+.5)-run*.55);
        diffuseColor.rgb *= 1.-vec3(.08,.14,.19)*streak-vec3(.1,.22,.3)*rust;
        diffuseColor.rgb *= 1.-vec3(.48,.36,.32)*max(wet,spray*.83);
        diffuseColor.rgb *= .93+.14*fract(sin(dot(floor(cell), vec2(13.3,78.1))) * 4123.);`);
    };
    const face = new THREE.Mesh(g, m); scene.add(face); solid.push(face); laserTargets.push(face);
  }
  const christmas = { value: 0, day: { value: 1 } };
  const creek = buildCreek(scene, { christmas, lowEnd, showcase, current, reduceMotion, currents: tex.currents, groundGeometry: gg });
  const water = creek.mesh;

  // ---- the spillway: a sheet of water down the dam's face, white where it breaks, into a churning pool at its foot
  {
    const nwy = creekWaterY(BOUNDS.z0), AW = 0.058, XS = lowEnd ? 32 : 88, YS = lowEnd ? 40 : 108, p = [], ix = [];
    for (let j = 0; j <= YS; j++) for (let i = 0; i <= XS; i++) {
      const y = nwy - 0.3 + (DAM.lip + 0.1 - nwy + 0.3) * j / YS, over = smooth((y - DAM.lip + 0.5) / 0.6); // shooting out of the outlet at the top
      p.push(...(([x, z]) => [x, y, z])(damPoint(DAM.chute - AW + 2 * AW * i / XS, y, 0.23 + 0.08 * over)));
    }
    for (let j = 0; j < YS; j++) for (let i = 0; i < XS; i++) { const q = j * (XS + 1) + i; ix.push(q, q + 1, q + XS + 1, q + 1, q + XS + 2, q + XS + 1); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); sg.setIndex(ix); sg.computeVertexNormals();
    // Parametrize a continuous discharge by flight time. The crest pushes
    // water outward, gravity accelerates it, and separate ropes break away.
    const clock = reduceMotion ? {value:0} : current;
    const height = DAM.lip + .1 - nwy;
    const drop = new THREE.Vector3(-Math.sin(DAM.chute),0,Math.cos(DAM.chute));
    const S = DAM.r * AW;
    const wf = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ color: 0x62dce8, emissive: 0x165564, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    wf.material.onBeforeCompile = shader => {
      shader.uniforms.flow = clock;
      shader.uniforms.outflow = {value:drop};
      shader.uniforms.foot = creek.flood.foot;
      shader.uniforms.currents = {value:tex.currents};
      const varying = 'varying vec3 fall;\n';
      shader.vertexShader = 'uniform float flow; uniform vec3 outflow;\n' + varying + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        fall = vec3(position.x, position.y - ${nwy.toFixed(4)},0.);
        float elapsed = sqrt(max(0., 2.*(${height.toFixed(3)} - fall.y)/9.81));
        float phase = flow - elapsed;
        float u = fall.x/${S.toFixed(3)};
        float strand = sin(17.*u+phase*5.)*.13 + sin(36.*u-phase*7.)*.09 + sin(8.*u+phase*3.)*.21;
        float spread = elapsed*(.66 + strand) + .055*sin(57.*u+phase*11.);
        transformed += outflow*spread;
        transformed.x += .055*elapsed*sin(21.*u+phase*4.);
        fall.z = strand;
      `);
      shader.fragmentShader = 'uniform float flow, foot; uniform sampler2D currents;\n' + varying + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float x = fall.x / ${S.toFixed(2)};
        float h = fall.y-foot;
        if (h < -.1) discard;
        // Streaks stretch as the falling sheet accelerates toward the pool.
        float run = sqrt(max(0.,2.*(${height.toFixed(3)}-fall.y)/9.81));
        vec2 uv = vec2(x*.92,(run-flow)*1.54);
        vec3 jets = texture2D(currents,uv).rgb-.5;
        vec3 lace = texture2D(currents,uv*vec2(2.1,1.47)+jets.xy*.21-vec2(0.,flow*.18)).rgb;
        float rough = smoothstep(.35,.78,lace.b+jets.g);
        float spray = 1. - smoothstep(.1,2.6,h + jets.r);
        float white = smoothstep(-.23,.44,jets.r+.55*lace.g-.19);
        diffuseColor.rgb = mix(vec3(.05,.42,.56), vec3(.86,1.,1.), min(1., .12+.48*white+.32*rough+.55*spray+.56*fall.z+.1*run));
        diffuseColor.a = (.68 + .21*white + .12*spray + .26*fall.z) * (1.-smoothstep(.95,1.02,abs(x)));
      `);
    };
    scene.add(wf);
    // Droplets rebound from the foot of the sheet with a ballistic arc.
    // The same rise uniform keeps their launch points on the flooded pool.
    if (!reduceMotion) {
      const count=lowEnd ? 96 : 440, random=rng(842), origins=[];
      const drops=new THREE.BufferGeometry();
      for(let i=0;i<count;i++) origins.push((random()*2-1)*S*.93,random(),random());
      drops.setAttribute('position',new THREE.Float32BufferAttribute(origins,3));
      const [,z]=damPoint(DAM.chute,nwy,1.6);
      const spray=new THREE.Points(drops,new THREE.ShaderMaterial({
        uniforms:{clock,foot:creek.flood.foot},
        transparent:true, depthWrite:false,
        vertexShader:`
          uniform float clock,foot;
          varying float opacity;
          void main(){
            float speed=2.+position.z*4.;
            float t=fract(clock*4.905/speed+position.y);
            float age=t*speed/4.905;
            vec3 p=vec3(position.x,foot+age*(speed-4.905*age),age*(1.+position.y*2.6));
            p.x+=age*sin(position.y*77.);
            vec4 mv=modelViewMatrix*vec4(p,1.);
            gl_Position=projectionMatrix*mv;
            gl_PointSize=clamp((50.+position.y*125.)/max(1.,-mv.z),1.,32.);
            opacity=(1.-t*t)*.62;
          }`,
        fragmentShader:`
          varying float opacity;
          void main(){
            float r=length(gl_PointCoord-.5);
            gl_FragColor=vec4(.8,.97,1.,opacity*(1.-smoothstep(.04,.5,r)));
            #include <colorspace_fragment>
          }`,
      }));
      spray.position.set(0,nwy,z);
      spray.frustumCulled=false;
      scene.add(spray);
    }
  }

  // ---- La Bufadora: a rocky blowhole near the south mouth of the creek
  const bufadora = buildBufadora(scene, {lowEnd, reduceMotion, rock:tex.rock});
  solid.push(bufadora.rocks);

  // ---- La Michoacana's paint: the sign over the storefront, the round logo on the side wall and inside, glass on the cases

  const shop = buildShop(scene);

  // ---- wall crates: buy ammo, piñatas or salsa with points
  const flicker = surfaces ? stationLights(scene, STATIONS) : null;
  // ---- papel picado strung strictly between physical anchors (cords added above into `town`)
  const picado = buildPicado(R, spans.map((s) => [s.a, s.end]));
  scene.add(picado); picado.castShadow = shadows !== 'baked';

  // ---- the sky, the sun, clouds, far mountains, and the country beyond the rim (so the canyon sits in a landscape)
  const sky = buildSky(scene, R, { lowEnd, ultra:!!surfaces, christmas });
  if (showcase) daylight(sky);
  const beyond = buildBeyond(tex, lowEnd,!!surfaces); scene.add(beyond);

  // ---- light: a warm sun, a cool fill from the sky and a little pink bounce off the rock
  scene.fog = new THREE.Fog(new THREE.Color().setRGB(...HAZE), 46, 246);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(0xffffff, 1); sunLight.position.copy(SUN_DIR).multiplyScalar(140); scene.add(sunLight, sunLight.target);
  // the sunlit east wall throws a little warm light back across the canyon, so things standing in the rim's shade keep their shape
  const bounce = new THREE.DirectionalLight(0xffffff, 0); bounce.position.set(0.8, 0.25, -0.35); scene.add(bounce);
  const shade = sunShadows(scene, { sunLight, hemi, solid, ground, groundMat, creek, shadows });
  const lighting = canyonLight({shadows,reduceMotion,lamps:LANTERNS});
  const air = reduceMotion || shadows==='baked' ? null : canyonAir(scene,picado,creek.flood.foot);
  if (!lowEnd) {
    cactusSkin(nopales.material);
    cactusSkin(tall.material);
  }
  if (walls !== mat) surface(walls,surfaces,'town');
  surface(groundMat,surfaces,'soil');
  surface(rockMat,surfaces,'rock');
  lighting.apply(canopy.material,'plant');
  lighting.apply(tall.material,'plant');
  lighting.apply(nopales.material,'plant');
  lighting.apply(mat);
  if (walls !== mat) lighting.apply(walls);
  lighting.apply(groundMat,'ground');
  lighting.apply(rockMat,'rock');
  const blobs = buildBlobs(scene, shadows, lighting);
  const night = buildNight(scene, { sky, hemi, sunLight, bounce, lowEnd, shade, creek, ultra:!!surfaces });
  const secrets = buildSecrets(scene, { mat, tex, walls, detailedTown, christmas, flood: creek.flood, lowEnd, reduceMotion });

  const bellRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.45, 24),
    new THREE.MeshBasicMaterial({ color: 0xffc83a, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }),
  );
  bellRing.rotation.x = -Math.PI / 2;
  bellRing.position.set(START_BELL.x, START_BELL.deck + 0.08, START_BELL.z);
  scene.add(bellRing);

  // One hook a frame, called by the renderer as it starts on this scene: the sky stays centred on the camera (so
  // nothing far away clips), the creek runs, the blob shadows find their feet.
  const before = scene.onBeforeRender;
  scene.onBeforeRender = (renderer, sc, camera, target) => {
    before.call(scene, renderer, sc, camera, target);
    if (scene.overrideMaterial) return; // skip only the one-off shadow bake, including on HDR displays
    const t = performance.now() / 1000;
    air?.(t,night.k,lighting.local);
    flicker?.(t);
    sky.tick(reduceMotion ? 0 : t, camera); creek.tick(reduceMotion ? 0 : t, sky.skyMesh.material.map); blobs.tick(night.k);
    secrets.tickLake(t, night.k);
  };
  frost(groundMat,christmas,'ground');
  frost(tiles,christmas,'tiles');
  for (const m of new Set([mat,walls])) frost(m,christmas);
  frost(rockMat,christmas,'rim');
  frost(beyond.material,christmas,'hills');
  return { christmas, canopy, trunks, cacti, tall, stoneTargets, laserTargets, brush, coverMesh, gardenMesh, patch, water, lighting, traces, disturb: creek.disturb, wake: creek.wake, picado, stations, night, shop, bufadora, shade, bellRing, nopales, flattenCacti, sunLight, secrets };
}

// ---- the sun's shadow, three ways (see buildWorld). start(renderer) is called once, right after the world is built.
function sunShadows(scene, { sunLight, hemi, solid, ground, groundMat, creek, shadows }) {
  const sh = sunLight.shadow, v = new THREE.Vector3();
  let renderer = null, rt = null;
  // The map is fitted sideways to what receives (the floor, and the cliff faces up to deck height) and in depth to
  // what casts (the rims, well above and behind), which is all a shadow from one direction needs.
  const RECV = new THREE.Box3(new THREE.Vector3(BOUNDS.x0 - .5, -2.5, BOUNDS.z0 - 14), new THREE.Vector3(BOUNDS.x1 + .5, DAM.crest + 4, BOUNDS.z1 + .5));
  const CAST = new THREE.Box3(new THREE.Vector3(BOUNDS.x0 - 22, -3, BOUNDS.z0 - 22), new THREE.Vector3(BOUNDS.x1 + 22, 42, BOUNDS.z1 + 22));
  const corners = (b, f) => { for (let i = 0; i < 8; i++) f(v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z)); };
  function refit() {
    if (!sunLight.castShadow) return;
    const cam = sh.camera;
    cam.position.copy(sunLight.position); cam.lookAt(sunLight.target.position); cam.updateMatrixWorld();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    corners(RECV, (p) => { p.applyMatrix4(cam.matrixWorldInverse); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); });
    corners(CAST, (p) => { p.applyMatrix4(cam.matrixWorldInverse); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); });
    cam.left = x0; cam.right = x1; cam.bottom = y0; cam.top = y1; cam.near = Math.max(0.5, -z1 - 2); cam.far = -z0 + 2; cam.updateProjectionMatrix();
    if (renderer && shadows === 'still') renderer.shadowMap.needsUpdate = true;
  }
  for (const m of solid) { m.castShadow = true; m.receiveShadow = shadows !== 'baked'; }
  creek.mesh.receiveShadow = shadows !== 'baked';
  sh.radius = 2.25; sh.bias = -0.00028; sh.normalBias = 0.042; sh.mapSize.setScalar(shadows === 'live' ? 4096 : 2048);
  if (shadows !== 'baked') { sunLight.castShadow = true; refit(); }

  // Phones: draw the shadow map once, paint what it says onto a texture laid over the ground (and the creek), then
  // throw the map away. `dir` and the two light levels say which hour to paint (it is done again when night falls).
  function bake(dir, sunUp, skyUp) {
    const r = renderer; if (!r) return;
    if (!rt) { rt = new THREE.WebGLRenderTarget(1024, 2048); rt.texture.generateMipmaps = true; rt.texture.minFilter = THREE.LinearMipmapLinearFilter; }
    const cam = new THREE.OrthographicCamera(-60, 60, 98, -98, 1, 400); cam.position.set(0, 200, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0);
    // in shade only the sky's fill is left: that share of the light, colour by colour, is the tint
    const tint = new THREE.Color().setRGB(skyUp.r / (skyUp.r + sunUp.r), skyUp.g / (skyUp.g + sunUp.g), skyUp.b / (skyUp.b + sunUp.b));
    const brush = new THREE.ShadowMaterial({ color: tint, opacity: 1, fog: false });
    const was = { pos: sunLight.position.clone(), target: r.getRenderTarget(), color: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha() };
    sunLight.position.copy(dir).multiplyScalar(140); sunLight.castShadow = true; sh.radius = 2; refit();
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true;
    ground.receiveShadow = true; scene.overrideMaterial = brush; r.setRenderTarget(rt); r.setClearColor(0xffffff, 1);
    const top = (o) => { while (o.parent && o.parent !== scene) o = o.parent; return o; }, keep = new Set(solid.map(top)), hid = [];
    const only = (ok) => { for (const o of scene.children) if (!o.isLight && o.visible && !ok(o)) { o.visible = false; hid.push(o); } };
    only((o) => keep.has(o)); r.clear(); r.render(scene, cam);     // everything solid, so the shadow map gets drawn
    only((o) => o === ground); r.clear(); r.render(scene, cam);    // then the ground alone, wearing its shade
    for (const o of hid) o.visible = true;
    scene.overrideMaterial = null; r.setRenderTarget(was.target); r.setClearColor(was.color, was.alpha);
    sunLight.castShadow = false; sunLight.position.copy(was.pos); if (sh.map) { sh.map.dispose(); sh.map = null; }
    r.shadowMap.enabled = false; r.shadowMap.autoUpdate = true; ground.receiveShadow = false; brush.dispose();
    if (groundMat.map !== rt.texture) { groundMat.map = rt.texture; groundMat.needsUpdate = true; creek.setShade(rt.texture); }
  }
  return {
    kind: shadows, refit, bake,
    start(r) {
      renderer = r;
      if (shadows === 'baked') { this.onStart?.(); return; } // buildNight paints the shade for whichever hour it is
      r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
      if (shadows === 'still') { r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true; }
    },
    get ready() { return !!renderer; },
  };
}

// ---- a soft dark blob under everything that stands on the ground, all in one draw call. models.js hands over each
// character's root as it is made (GROUNDED); a root that has left the scene drops out. On the 'live' tier, where real
// shadows fall too, the blob is only a faint contact shadow.
function buildBlobs(scene, shadows, lighting) {
  const MAX = 96;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 4, 32, 32, 31); gr.addColorStop(0, '#fff'); gr.addColorStop(0.55, '#aaa'); gr.addColorStop(1, '#000');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const day = shadows === 'live' ? 0.45 : 0.52;
  const m = new THREE.MeshBasicMaterial({ color: 0x1c0f2e, alphaMap: new THREE.CanvasTexture(cv), transparent: true, opacity: day, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m, MAX);
  mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 1; scene.add(mesh);
  const list = [], M = new THREE.Matrix4(), ax = new THREE.Vector3(), ay = new THREE.Vector3(), az = new THREE.Vector3(), P = new THREE.Vector3();
  const inScene = (o) => { for (; o; o = o.parent) { if (o === scene) return true; if (!o.visible) return false; } return false; };
  const attached = (o) => { while (o.parent) o = o.parent; return o === scene; };
  function tick(nightK) {
    while (GROUNDED.length) { // new arrivals: let them take the sun's shadow, and throw one where that is drawn live (small parts, like a dog's legs, are left out)
      const e = GROUNDED.pop(); if (!attached(e.root)) continue;
      list.push(e);
      e.root.traverse(o => {
        if (!o.isMesh || !(o.material.isMeshLambertMaterial || o.material.isMeshStandardMaterial) || o.material.transparent) return;
        lighting.apply(o.material,'actor');
        if (shadows === 'baked') return;
        o.receiveShadow = true;
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        o.castShadow = shadows === 'live' && o.geometry.boundingSphere.radius > .23;
      });
    }
    let n = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i], root = e.root;
      if (!attached(root)) { list.splice(i, 1); continue; }
      if (n >= MAX || !inScene(root)) continue;
      const w = root.matrixWorld.elements, px = w[12], py = w[13], pz = w[14];
      const cx = Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, px)), cz = Math.max(BOUNDS.z0, Math.min(BOUNDS.z1, pz));
      const gy = groundAt(cx, cz, py + 0.3), up = Math.max(0, py - gy), k = Math.hypot(w[0], w[1], w[2]) / (1 + up * 0.22);
      if (k < 0.05) continue;
      // lie along the slope when on open ground (decks and floors are level)
      const e2 = 0.35, ty = terrain(cx, cz);
      if (Math.abs(gy - ty) < 0.05) ay.set(terrain(cx - e2, cz) - terrain(cx + e2, cz), 2 * e2, terrain(cx, cz - e2) - terrain(cx, cz + e2)).normalize(); else ay.set(0, 1, 0);
      az.set(w[8], 0, w[10]); if (az.lengthSq() < 1e-6) az.set(0, 0, 1);
      ax.crossVectors(ay, az).normalize(); az.crossVectors(ax, ay).normalize();
      M.makeBasis(ax.multiplyScalar(e.r * k), ay, az.multiplyScalar(e.rz * k)); M.setPosition(P.set(px, gy + 0.05, pz));
      mesh.setMatrixAt(n++, M);
    }
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
    m.opacity = day * (1 - 0.45 * nightK);
  }
  return { mesh, tick };
}


// a ring of low-poly stones around a dark hole in the creek, plus the geyser jet (hidden until it blows)
// A gas giant over the west rim. A single sky quad carries the marbled
// cloud belts, atmosphere and both halves of the tilted rings. No sky texture
// download, light source or full-screen pass.
function ringedPlanet() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { dusk: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 p;
      void main() {
        p = position.xy / 64.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float dusk;
      void main() {
        vec2 q = mat2(.96, -.28, .28, .96) * p;
        float r = length(q);
        float rings = length(q * vec2(1., 4.8));
        float disk = 1. - smoothstep(.994, 1., r);
        float rim = max(0., 1. - abs(r-1.) * 7.);
        float z = sqrt(max(0., 1. - r*r));
        float latitude = q.y + .19*z + .021*sin(q.x*10.+q.y*6.) + .006*cos(q.x*23.-q.y*9.);
        float belt = .48 + .22*sin(23.*latitude) + .12*sin(54.*latitude) + .066*cos(123.*latitude);
        float sun = smoothstep(-.3, .85, dot(vec3(q,z), vec3(-.89,.45,-.12)));
        vec3 sea = mix(vec3(.026,.096,.25), vec3(.081,.51,.62), belt);
        vec3 color = mix(vec3(.017,.022,.09), sea, sun);
        color += vec3(.43,.78,.99) * (rim*rim*.65 + sun*.31);
        float alpha = max(disk * (.72+.28*dusk), .52*rim*rim);
        // The near half of the rings passes in front of the atmosphere.
        if (rings > 1.21 && rings < 2.09 && (q.y < 0. || r > 1.)) {
          float gap = smoothstep(.01,.037,abs(rings-1.72));
          float band = smoothstep(1.21,1.53,rings)*(1.-smoothstep(1.82,2.09,rings));
          float dust = (.56+.18*sin(73.*rings)+.1*cos(121.*rings))*gap*band;
          dust += .45*(1.-smoothstep(.0,.018,abs(rings-1.96)));
          color = mix(color, vec3(1.,.8,.54), dust);
          alpha = max(alpha, dust);
        }
        gl_FragColor = vec4(color * (1. - dusk*.55), alpha);
        #include <colorspace_fragment>
      }`,
  });
  const planet = new THREE.Mesh(new THREE.PlaneGeometry(272, 152), mat);
  planet.position.set(-.85,.55,-.18).setLength(258);
  planet.lookAt(0, 0, 0);
  planet.renderOrder = .5;
  return planet;
}

// ---- the sky: a dome that warms toward the sun, a paper-cut sun with rays, flat-bottomed clouds drifting, and two
// rings of mountains and mesas shaded by hand, sharing the canyon fog.
function buildSky(scene, R, { lowEnd, ultra, christmas }) {
  const RAD = 280, flat = Math.hypot(SUN_DIR.x, SUN_DIR.z);
  // the disc hangs lower than the light it stands for: it sits in the rose band and peeks over the west rim
  const at = (deg) => new THREE.Vector3(SUN_DIR.x / flat * Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180), SUN_DIR.z / flat * Math.cos(deg * Math.PI / 180));
  const DISC = at(25);
  const g = new THREE.SphereGeometry(RAD, lowEnd ? 24 : 32, lowEnd ? 12 : 16), p = g.attributes.position, c = new Float32Array(p.count * 3), d = new THREE.Vector3();
  const stops = [[-1, HAZE], [0, HAZE], [0.05, [1, 0.552, 0.254]], [0.15, [.97, .35, .215]], [0.32, [.426, .265, .412]], [0.58, [.063, .206, .417]], [1, [.008, .046, .163]]];
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize();
    let a = stops[0], b = stops[stops.length - 1];
    for (let k = 0; k < stops.length - 1; k++) if (d.y >= stops[k][0] && d.y <= stops[k + 1][0]) { a = stops[k]; b = stops[k + 1]; break; }
    const f = b[0] === a[0] ? 0 : (d.y - a[0]) / (b[0] - a[0]);
    const s = Math.max(0, d.dot(DISC)), warm = 0.35 * s ** 24 + 0.28 * s ** 4, away = 1 - 0.2 * Math.max(0, -(d.x * DISC.x + d.z * DISC.z));
    const glow = [1, 0.6, 0.28];
    for (let j = 0; j < 3; j++) c[i * 3 + j] = Math.min(1, (a[1][j] + (b[1][j] - a[1][j]) * f) * away + warm * glow[j]);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const skyMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  skyMesh.renderOrder = -3; scene.add(skyMesh);
  // the night sky is its own dome, faded in over the day one: navy overhead, a paler band low down, a glow round the moon
  const ng = g.clone(), nc = new Float32Array(p.count * 3), MOON = MOON_DIR;
  const nstops = [[-1, MIST], [0, MIST], [0.1, [0.03, 0.055, 0.15]], [0.4, [0.012, 0.02, 0.075]], [1, [0.003, 0.005, 0.026]]];
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize();
    let a = nstops[0], b = nstops[nstops.length - 1];
    for (let k = 0; k < nstops.length - 1; k++) if (d.y >= nstops[k][0] && d.y <= nstops[k + 1][0]) { a = nstops[k]; b = nstops[k + 1]; break; }
    const f = b[0] === a[0] ? 0 : (d.y - a[0]) / (b[0] - a[0]), s = Math.max(0, d.dot(MOON)) ** 8, glow = [0.035, 0.06, 0.14];
    for (let j = 0; j < 3; j++) nc[i * 3 + j] = a[1][j] + (b[1][j] - a[1][j]) * f + s * glow[j];
  }
  ng.setAttribute('color', new THREE.BufferAttribute(nc, 3));
  const nightMesh = new THREE.Mesh(ng, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, transparent: true, opacity: 0 }));
  nightMesh.renderOrder = -2; nightMesh.visible = false; scene.add(nightMesh);

  // sun, moon and stars ride in one group that stays centred on the camera
  const orbs = new THREE.Group(); scene.add(orbs);
  const planet = ringedPlanet(); orbs.add(planet);
  const sun = new THREE.Group(); orbs.add(sun);
  // (disc and rays are marked see-through only so they are drawn after the glow behind them, which would otherwise wash them out)
  const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(1, 0.84, 0.42), fog: false, depthWrite: false, transparent: true });
  const face = new THREE.Mesh(new THREE.CircleGeometry(10, 16), gold); face.renderOrder = 1; sun.add(face);
  const rayG = [];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, r0 = 12, r1 = i % 2 ? 16 : 19.5, w = 0.11; rayG.push(Math.cos(a - w) * r0, Math.sin(a - w) * r0, 0, Math.cos(a + w) * r0, Math.sin(a + w) * r0, 0, Math.cos(a) * r1, Math.sin(a) * r1, 0); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rayG, 3));
  const rays = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(1, 0.62, 0.22), fog: false, depthWrite: false, transparent: true })); rays.renderOrder = 1; sun.add(rays);
  // a glow disc for the sun and the moon: rings that fall off steeply (a straight ramp reads as a hard-edged disc on screen)
  const haloGeo = (rad, col) => {
    const pos = [], hc = [], N = 24, rings = [[0, 1], [0.3, 0.34], [0.62, 0.055], [1, 0]], at = (r, i) => [Math.cos((i / N) * Math.PI * 2) * r * rad, Math.sin((i / N) * Math.PI * 2) * r * rad, 0];
    for (let q = 0; q + 1 < rings.length; q++) for (let i = 0; i < N; i++) {
      const [r0, k0] = rings[q], [r1, k1] = rings[q + 1];
      for (const [r, k, j] of [[r0, k0, i], [r1, k1, i], [r1, k1, i + 1], [r0, k0, i], [r1, k1, i + 1], [r0, k0, i + 1]]) { pos.push(...at(r, j)); hc.push(col[0] * k, col[1] * k, col[2] * k); }
    }
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hg.setAttribute('color', new THREE.Float32BufferAttribute(hc, 3)); return hg;
  };
  const sunGlow = new THREE.Mesh(haloGeo(60, [0.5, 0.26, 0.09]), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }));
  sunGlow.position.z = -1; sun.add(sunGlow);
  const FWD = new THREE.Vector3(0, 0, 1), back = new THREE.Vector3();
  const place = (o, dir) => { o.position.copy(dir).multiplyScalar(250); o.quaternion.setFromUnitVectors(FWD, back.copy(dir).negate()); }; // face the middle of the group, where the camera is
  place(sun, DISC);

  // mountains and mesas: every face shaded toward the sun by hand, the feet washed into the haze
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), nn = new THREE.Vector3();
  const shaded = (geo, base, lit, hazeTop, hazeK) => {
    geo = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(geo.attributes)) if (k !== 'position') geo.deleteAttribute(k);
    const q = geo.attributes.position, col = new Float32Array(q.count * 3);
    for (let i = 0; i < q.count; i += 3) {
      va.fromBufferAttribute(q, i); vb.fromBufferAttribute(q, i + 1); vc.fromBufferAttribute(q, i + 2);
      nn.subVectors(vb, va).cross(vc.sub(va)).normalize(); vc.fromBufferAttribute(q, i + 2);
      const l = Math.max(0, Math.min(1, nn.dot(SUN_DIR) * 1.25 + 0.1)), dim = 0.72 + 0.28 * nn.y;
      [va, vb, vc].forEach((vv, j) => { const h = hazeK * (0.45 + 0.55 * (1 - smooth(vv.y / hazeTop))); for (let m = 0; m < 3; m++) { const cc = base[m] * dim + (lit[m] - base[m] * dim) * l; col[(i + j) * 3 + m] = cc + (HAZE[m] - cc) * h; } });
    }
    const line = new Float32Array(q.count);
    for (let i=0;i<q.count;i++) line[i]=q.getY(i)+3-hazeTop*.56;
    geo.setAttribute('snowCap', new THREE.BufferAttribute(line,1));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); return geo;
  };
  const far = [];
  const ring = (n, r0, r1, h0, h1, base, lit, hazeK) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + R() * 0.25, r = r0 + R() * (r1 - r0), h = h0 + R() * (h1 - h0), wide = h * (0.9 + R() * 0.7);
      const topR = R() < 0.55 ? wide * (0.38 + R() * 0.22) : wide * (0.24 + R() * 0.14);
      const geo = new THREE.CylinderGeometry(topR, wide * 0.85, h * 0.58, (9 + Math.floor(R() * 4))*(ultra ? 6 : 1), ultra ? 23 : 2);
      const p = geo.attributes.position;
      for (let vi = 0; vi < p.count; vi++) {
        const px = p.getX(vi), py = p.getY(vi), pz = p.getZ(vi);
        const scarp=ultra ? .13*(fbm2(px*.26,pz*.26+py*.08)-.5)+.044*Math.sin(py*1.47+i) : 0;
        const kink = 1 + scarp + 0.18 * Math.sin(px * 0.13 + pz * 0.17 + i) + 0.12 * Math.cos(py * 0.2 + i);
        p.setXYZ(vi, px * kink, py + (py > 0 ? 0.12 * h * Math.sin(px * 0.11 + pz * 0.09) : 0), pz * kink);
      }
      geo.scale(1 + R() * 0.5, 1, 1); geo.rotateY(R() * 6); geo.translate(Math.cos(a) * r, h * 0.27 - 3, Math.sin(a) * r);
      if (Math.sin(a) > -.53) far.push(shaded(geo, base, lit, h * 0.72, hazeK*.24));
    }
  };
  ring(lowEnd ? 12 : 18, 172, 196, 15, 32, [0.25, 0.085, 0.13], [0.88, 0.34, 0.15], 0.64);
  ring(lowEnd ? 16 : 24, 212, 244, 28, 56, [0.3, 0.13, 0.32], [0.9, 0.44, 0.28], 0.82);
  const farMesh = new THREE.Mesh(mergeGeometries(far), new THREE.MeshBasicMaterial({vertexColors:true}));
  // Use radial distance for the encircling range. Otherwise a mountain gets
  // progressively clearer as it moves to the edge of a wide field of view.
  farMesh.material.onBeforeCompile=shader=>{
    shader.uniforms.uChristmas=christmas;
    shader.vertexShader='uniform float uChristmas; attribute float snowCap;\n'+shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      float cap = smoothstep(-1.8,1.2,snowCap+1.2*sin(position.x*.6+position.z*.45));
      vColor.rgb = mix(vColor.rgb,vec3(.72,.84,1.)*(.67+.47*vColor.r),uChristmas*cap);
    `);
    shader.vertexShader=shader.vertexShader.replace('#include <fog_vertex>', `
      #ifdef USE_FOG
        // Let a trace of relief survive even at the farthest skyline.
        float rangeDist = length(mvPosition.xyz);
        vFogDepth = min(rangeDist, 170.) + 38. * (1. - exp(-max(0., rangeDist - 170.) / 38.));
      #endif
    `);
  };
  farMesh.renderOrder = -1; scene.add(farMesh);

  // clouds: a few squashed lumps each, peach on top and mauve underneath, wheeling slowly round the canyon
  const lumps = [], top = [.27, .2, .42], under = [1, .55, .34];
  for (let i = 0, n = lowEnd ? 5 : 9; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + R() * 0.5, e = 0.26 + R() * 0.62, r = 235, w = 30 + R() * 34;
    const cx = Math.cos(a) * Math.cos(e) * r, cy = Math.sin(e) * r, cz = Math.sin(a) * Math.cos(e) * r, tx = -Math.sin(a), tz = Math.cos(a);
    for (let k = 0, m = 3 + Math.floor(R() * 3); k < m; k++) {
      const geo = new THREE.IcosahedronGeometry(1, lowEnd ? 0 : 1), o = (k - (m - 1) / 2) * w * 0.42;
      geo.scale(w * (0.36 + R() * 0.26), w * (0.09 + R() * 0.07), w * (0.24 + R() * 0.16)); geo.rotateY(-a + Math.PI / 2 + (R() - 0.5) * 0.5);
      geo.translate(cx + tx * o, cy + (R() - 0.5) * w * 0.06, cz + tz * o);
      for (const key of Object.keys(geo.attributes)) if (key !== 'position') geo.deleteAttribute(key);
      const q = geo.attributes.position, col = new Float32Array(q.count * 3);
      for (let j = 0; j < q.count; j += 3) {
        va.fromBufferAttribute(q, j); vb.fromBufferAttribute(q, j + 1); vc.fromBufferAttribute(q, j + 2);
        nn.subVectors(vb, va).cross(vc.sub(va)).normalize(); const l = smooth(nn.y * 0.6 + 0.55);
        for (let v = 0; v < 3; v++) for (let ch = 0; ch < 3; ch++) col[(j + v) * 3 + ch] = under[ch] + (top[ch] - under[ch]) * l;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); lumps.push(geo);
    }
  }
  const clouds = new THREE.Mesh(mergeGeometries(lumps), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); clouds.renderOrder = -1; scene.add(clouds);

  return {
    skyMesh, nightMesh, farMesh, clouds, orbs, sun, planet, sunGlow, at, place, haloGeo,
    tick(t, camera) {
      skyMesh.position.copy(camera.position); skyMesh.updateMatrixWorld(); nightMesh.position.copy(camera.position); nightMesh.updateMatrixWorld();
      rays.rotation.z = t * 0.04; clouds.rotation.y = t * 0.003; clouds.updateMatrixWorld();
      orbs.position.copy(camera.position); orbs.updateMatrixWorld(true);
    },
  };
}

// ---- beyond the rim: the mesa the canyon is cut into, rolling down to a desert plain. A sheet that passes well under
// the cliff mesh where they overlap, so from inside the rim reads as a crest with country behind it. It wears the
// canyon floor's own earth, rock on the steep parts and scrub in patches, shaded smooth: as bare flat-shaded
// polygons the hills peeking over the rim looked unfinished next to the textured cliffs.
function buildBeyond(tex, lowEnd, ultra) {
  // A 24m triangle can bridge the rim and slice through the playable cave.
  // Keep the first rows as fine as desktop and simplify only the horizon.
  function axis(extent, inner) {
    const values = [];
    for (let a = -extent; a <= extent; a += ultra ? 3 : 12) {
      if (!lowEnd || Math.abs(a) <= inner || a % 24 === 0) values.push(a);
    }
    return values;
  }
  const xs = axis(360, 72), zs = axis(384, 120);
  const out = (x, z) => canyonOutDist(x, z);
  const height = (x, z) => {
    // under the rim it tucks down out of sight; by the tunnels and La Boca del Río it dives steeply, or its slope showed in the bores
    // Keep the coarse background triangles below the view down both entrance corridors.
    if (x>=24 && x<=84 && z<=-36 && z>=-96) return -9;
    if ((x>=24 && x<=96 && z>=-24 && z<=108) || (x>=-36 && x<=48 && z>=60 && z<=108)) return -12;
    if (x <= -36 && x >= -60 && z <= 0 && z >= -96) return -9;
    if (z < -78 && Math.abs(x) < 36 + (-78-z)*.7) return 9;
    if (SECRET_HOLES.some(h => Math.abs(z - h.z) <= 14 && Math.abs(x - h.x) <= h.depth + 12)) return -9;
    const o = out(x, z), bore = Math.min(...[...TUNNELS, { x: 0, z: BOUNDS.z1 }].map((t) => Math.hypot(x - t.x, z - t.z)));
    if (o < 10) return -9 - (bore < 30 ? 10 * (10 - o) : 0);
    const cx = Math.max(BOUNDS.x0 * 0.7, Math.min(BOUNDS.x1 * 0.7, x)), cz = Math.max(BOUNDS.z0 + 2, Math.min(BOUNDS.z1 - 2, z));
    const rim = 15 + 5.5 * Math.sin(z * 0.10 + x * 0.08) + 3.2 * Math.sin(z * 0.27 + x * 0.19 + 1.1) + 2.2 * Math.sin(x * 0.41 - z * 0.17 + 0.4) + Math.max(0, 4.2 * Math.sin(z * 0.07 + 0.8) * Math.sin(x * 0.11 + 1.7));
    const top = terrain(cx, cz) + rim*.71 + Math.min(o, 22)*.19 - 4;
    const plain = 6 + 5 * Math.sin(x * 0.021 + 1) * Math.cos(z * 0.017) + 3 * Math.sin(x * 0.05 - z * 0.043);
    const erosion=ultra ? smooth((o-14)/25)*(fbm2(x*.09,z*.09,5)-.5)*12 : 0;
    return top + (plain - top) * smooth((o - 22) / 130)+erosion;
  };
  const NX = xs.length, NZ = zs.length, pos = new Float32Array(NX * NZ * 3), near = new Uint8Array(NX * NZ), idx = [];
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const x = xs[i], z = zs[j], q = i * NZ + j;
    pos.set([x, height(x, z), z], q * 3); near[q] = out(x, z) < 10 ? 1 : 0;
  }
  for (let i = 0; i + 1 < NX; i++) for (let j = 0; j + 1 < NZ; j++) {
    const a = i * NZ + j, b = a + NZ, c = a + 1, d = b + 1;
    if (!(near[a] && near[c] && near[b])) idx.push(a, c, b);
    if (!(near[b] && near[c] && near[d])) idx.push(b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // earth by default, rock where it is steep, a little scrub in patches; the colour just varies the light a touch
  const n = g.attributes.normal, col = new Float32Array(NX * NZ * 3), splat = new Float32Array(NX * NZ * 3);
  for (let q = 0; q < NX * NZ; q++) {
    const x = pos[q * 3], z = pos[q * 3 + 2], rock = 1 - smooth((n.getY(q) - 0.72) / 0.16);
    const scrub = smooth((fbm2(x * 0.03 + 7, z * 0.03) - 0.62) / 0.1) * 0.7 * (1 - rock), k = 0.84 + 0.24 * fbm2(x * 0.02, z * 0.02 + 3);
    splat.set([scrub, 0, rock], q * 3); col.set([k, k * 0.97, k * 0.94], q * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('splat', new THREE.BufferAttribute(splat, 3));
  return new THREE.Mesh(g, groundMaterial(tex));
}

// ---- the creek. The surface ripples beneath the reflected sky, the current runs
// south in pale streaks, foam hugs the banks, and seen at a low angle it mirrors the sky. The game still sets
// material.emissive every frame; here that glow is turned well down so the creek can sit in shade like everything else.
function buildCreek(scene, { christmas, lowEnd, showcase, current, reduceMotion, currents, groundGeometry }) {
  const flood = buildFlood(lowEnd,reduceMotion,groundGeometry), g = flood.geometry;
  const wake = new THREE.Vector4(0, 0, 0, 0);
  const impacts = Array.from({length:4}, () => new THREE.Vector4(0,0,-20,0));
  let splashIndex = 0;
  const spring = new THREE.Vector3(BUFADORA.x,BUFADORA.z,BUFADORA.pool);
  const U = { uSpring:{value:spring}, uChristmas:christmas, uSnowDay:christmas.day, uDome:{value:null}, uImpact:{value:impacts}, uSwell: flood.swell, uCurrents: {value:currents}, uFloodAge: flood.age, uTime: current, uWake: { value: wake }, uGlow: { value: 0.28 }, uSky: { value: new THREE.Color() }, uShade: { value: null } };
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.88, emissive: 0x0a3a44, side: THREE.DoubleSide, forceSinglePass: true });
  m.addEventListener('dispose', () => currents.dispose());
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uSwell, uChristmas;\nattribute float aEdge;\nattribute vec3 flow;\nvarying vec3 vFlow;\nvarying float vEdge;\nvarying vec3 vWater;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.y += (1.-uChristmas)*clamp(aEdge * 2.5,0.,1.) * (1.-smoothstep(.0,.32,flow.z)) * .58 * (sin(position.z * 1.9 - uTime * 2.3) * 0.07 + sin(position.x * 2.6 + position.z * 1.1 + uTime * 1.7) * 0.06);
        transformed.y += uSwell * max(0.,aEdge) * (.19+.12*sin(position.z*1.6-uTime*7.));
        vEdge = aEdge; vWater = transformed; vFlow = flow;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec3 uSpring; uniform float uGlow, uFloodAge, uSwell, uChristmas, uSnowDay;\nuniform sampler2D uCurrents;\nvarying vec3 vFlow;\nuniform vec4 uWake;\nuniform vec3 uSky;\nvarying float vEdge;\nvarying vec3 vWater;\n#ifdef USE_SHADE\nuniform sampler2D uShade;\n#endif')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vEdge < 0. && vFlow.z < .002) discard;
        // Break up the grid with fine cross-currents. Fade the fine detail
        // where individual ripples would be smaller than a pixel.
        float detail = 1. - smoothstep(6., 26., length(vViewPosition));
        float run = vWater.z * 4.6 - uTime * 2.2;
        run += 1.24*sin(vWater.x*3.4 + vWater.z*1.7 + uTime*.61);
        vec2 ripple = sin(vec2(run + vWater.x*7., run*1.72 - vWater.x*5.) + sin(vWater.xz*3.3));
        // The two front corners of El Toro peel a V of white water back
        // from the tyres. It vanishes when the cart stops or leaves the creek.
        float spray = 0.;
        if (uWake.w > 0.) {
          vec2 delta = vWater.xz - uWake.xy;
          vec2 back = vec2(sin(uWake.z), cos(uWake.z));
          float trail = dot(delta, back) + 1.25;
          float side = abs(dot(delta, vec2(back.y,-back.x)));
          float path = side - (.92 + .25*trail) + ripple.x*.065;
          spray = (1.-smoothstep(.02,.34,abs(path))) * smoothstep(0.,.45,trail)
                * (1.-smoothstep(1.,5.6,trail)) * uWake.w;
        }
        float shore = vEdge + sin(vWater.z * 3. + uTime * 1.7) * .035 + ripple.x*.042*detail;
        float foam = 1. - smoothstep(.06, .18, shore);
        foam += (1.-smoothstep(.0,.03,abs(shore-.23))) * detail * (.3 + .24*ripple.y);
        foam = max(spray, foam);
        float drift = sin(vWater.x*14. + sin(run*.57) + 2.5*ripple.x);
        float lace = smoothstep(.72,1.,drift)*smoothstep(.22,.97,ripple.y)*detail;
        float pool = length((vWater.xz - vec2(0., ${(BOUNDS.z0+0.6).toFixed(1)})) * vec2(.6, 1.));
        float froth = sin(pool*11.-uTime*3.8 + 1.5*ripple.x);
        foam = max(foam, (1.-smoothstep(.45,2.88,pool))*(.73+.26*froth));
        diffuseColor.rgb *= .91 + .09*ripple.y*detail + lace*.48;
        // Fade out the old shoreline as the water spreads across the banks.
        // The same current texture distorts highlights, foam and reflections.
        float rise = smoothstep(.0,.32,vFlow.z);
        vec2 q = vWater.xz - vec2(0.,76.);
        float radius = length(q);
        float pull = (1.-smoothstep(2.,20.,radius))*smoothstep(15.,24.,uFloodAge)*rise;
        vec2 stream = mix(q,vec2(q.x*5./max(1.,radius),-radius),pull);
        stream.y -= uTime*1.35;
        vec3 swell = texture2D(uCurrents,stream*vec2(.046,.024)).rgb - .5;
        vec3 chop = texture2D(uCurrents,stream*vec2(.17,.074)+swell.xy*.21-vec2(0.,uTime*.076)).rgb - .5;
        vec2 runnel = stream*vec2(.41,.33) + chop.xy*.31 + vec2(.07,-.24)*uTime;
        runnel.y += vWater.y*.28;
        vec3 fizz = texture2D(uCurrents,runnel).rgb-.5;
        float frothMask = smoothstep(.02,.24,chop.b+.42*swell.g+.68*fizz.b);
        float wash = max(1.-smoothstep(.03,.42,vFlow.x),vFlow.y);
        wash = max(wash,pull*(.22+.58*frothMask));
        wash = clamp(wash*(.26+chop.r+swell.r+.81*fizz.g)+(.08+.66*wash)*frothMask,0.,1.);
        wash = max(wash,max(spray,(1.-smoothstep(.45,3.45,pool))*(.72+.27*froth)));
        vec3 body = mix(vec3(.095,.37,.36),vec3(.018,.14,.18),smoothstep(.1,3.2,vFlow.x));
        body *= 1.+.37*swell.r+.28*chop.g+.18*fizz.r;
        foam = mix(foam,wash,rise);
        foam = max(foam,uSwell*max(0.,vEdge)*(.21+.79*frothMask));
        diffuseColor.rgb = mix(diffuseColor.rgb,body,rise);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.81,.94,.91),foam*.87);
        // Let the sand and pebbles show through the shallow fringe.
        diffuseColor.a *= mix(.24+.76*smoothstep(.04,.8,vEdge+chop.g*.12),1.,max(foam,rise));
        diffuseColor.a = mix(diffuseColor.a,min(1.,.62+.38*smoothstep(.03,1.3,vFlow.x)+.25*foam),rise);
        if (vEdge < 0.) diffuseColor.a *= smoothstep(.0,.06,vFlow.z);
        if (!gl_FrontFacing) {
          diffuseColor.rgb = mix(vec3(.028,.22,.24),vec3(.28,.63,.63),foam);
          diffuseColor.a = 1.;
        }
        #ifdef USE_SHADE
          diffuseColor.rgb *= texture2D(uShade, vec2(vWater.x / 120.0 + 0.5, 0.5 - vWater.z / 196.0)).rgb;
        #endif`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= uGlow;')
      .replace('#include <opaque_fragment>', `vec3 toEye = normalize(vViewPosition);
        #if NUM_DIR_LIGHTS > 0
          // Each ripple tilts the normal toward or away from the sun.
          vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          vec2 slope = ripple * (.19-.12*rise) + swell.xy*2.6 + chop.xy*3.4 + fizz.xy*2.1;
          vec3 wave = mat3(viewMatrix) * vec3(slope.x, 0., slope.y);
          normal = normalize(normal + wave * (1.-uChristmas*(1.-rise)) * (.092 + foam*.09) * (.32+.68*detail));
          float tip = dot(normal, directionalLights[0].direction) - dot(upV, directionalLights[0].direction);
          outgoingLight *= 1.0 + clamp(tip * 2.9, -0.3, 0.35);
        #endif
        float fres = pow(1.0 - clamp(dot(normal, toEye), 0.0, 1.0), 5.0);
        // A cheap reflected sky gradient. No second camera or reflection map.
        vec3 ray = inverseTransformDirection(reflect(-toEye, normal), viewMatrix);
        float altitude = smoothstep(.04,.67,ray.y-.18*abs(ray.x));
        vec3 reflection = mix(uSky, vec3(.035,.23,.42)*uGlow*3., altitude);
        outgoingLight = mix(outgoingLight, reflection, (.08+fres*.59)*(1.-foam));
        outgoingLight += uGlow * vec3(.32,.79,.84) * (lace*.18 + spray*.54);
        #if NUM_DIR_LIGHTS > 0
          float shine = max(dot(normal, normalize(directionalLights[0].direction + toEye)), 0.);
          outgoingLight += directionalLights[0].color * pow(shine, 84.) * .19;
        #endif
        diffuseColor.a = mix(diffuseColor.a, 1.0, fres * 0.5);
        float springDistance = distance(vWater.xz,uSpring.xy);
        float warm = 1.-smoothstep(uSpring.z-.18,uSpring.z+.14,springDistance);
        vec3 thermal = mix(vec3(.015,.22,.26),vec3(.12,.76,.62),smoothstep(1.9,4.4,springDistance));
        outgoingLight = mix(outgoingLight,thermal*(.23+.77*uSnowDay),.46*warm*(1.-rise));
        if (uChristmas>.5) {
          // Fractures are fixed in world space. Only the avalanche carries moving powder.
          vec3 frost = texture2D(uCurrents,vWater.xz*.125).rgb-.5;
          vec3 grain = texture2D(uCurrents,vWater.xz*.64+frost.xy*.12).rgb-.5;
          vec2 crystal = vWater.xz * mat2(.63,-.21,.16,.41) + frost.xy*.14 + grain.xy*.033;
          vec2 cell = floor(crystal);
          float first = 4., second = 4.;
          for (int i=-1; i<=1; i++) for (int j=-1; j<=1; j++) {
            vec2 tile = cell + vec2(float(i),float(j));
            vec2 shift = fract(sin(vec2(dot(tile,vec2(5.1,7.8)),dot(tile,vec2(3.9,6.5))))*4173.);
            vec2 d = tile + .16 + .68*shift - crystal;
            float ds = dot(d,d);
            second = min(second,max(first,ds));
            first = min(first,ds);
          }
          float seam = 1.-smoothstep(.002,.018,second-first);
          float rim = 1.-smoothstep(.01,.53,vEdge+frost.b*.38+grain.r*.17);
          float vein = seam*smoothstep(-.33,.24,frost.r+grain.b*.44);
          vec3 ice = mix(vec3(.068,.24,.45),vec3(.45,.76,.93),.21+.49*frost.b+.18*grain.g);
          ice = mix(ice,vec3(.78,.94,1.),clamp(.67*rim+.57*vein,0.,1.));
          float sun = uSnowDay;
          ice = mix(ice*(.21+.79*sun),reflection,.14+.52*fres);
          vec3 powder = mix(vec3(.39,.57,.79),vec3(.96,.99,1.),.58+.33*frothMask+.38*chop.b+.22*fizz.r);
          vec3 moon = vec3(.13,.21,.39);
          // The snow breaks apart as the crest passes, exposing the water beneath.
          float snowCover = clamp(.22 + .68*vFlow.y + .4*chop.g + .25*frothMask,0.,1.);
          vec3 surge = mix(outgoingLight,powder*mix(moon,vec3(1.),sun),snowCover);
          outgoingLight = mix(mix(ice,outgoingLight,warm),surge,rise);
          diffuseColor.a = mix(.98,diffuseColor.a,warm*(1.-rise));
        }
        #include <opaque_fragment>`);
    if (showcase) {
      s.fragmentShader = 'uniform sampler2D uDome; uniform vec4 uImpact[4];\n' + s.fragmentShader
        .replace('float shore =', `
          // A hit displaces the reflected view as the wave front expands.
          float crest = 0.;
          for (int i=0;i<4;i++) {
            vec4 hit = uImpact[i];
            float age = mod(uTime-hit.z+3600.,3600.);
            vec2 delta = vWater.xz-hit.xy;
            float radiusHit = length(delta);
            float phase = radiusHit - age*3.8;
            float energy = hit.w*(1.-smoothstep(0.,1.55,age))*(1.-smoothstep(.02,.66,abs(phase)));
            ripple += delta/max(.03,radiusHit)*sin(phase*17.)*energy*3.;
            crest += energy*(.45+.45*cos(phase*17.));
          }
          float shore =`)
        .replace('foam = max(spray, foam);', 'foam = max(foam, max(spray, min(.84,crest)));')
        .replace('outgoingLight = mix(outgoingLight, reflection,', `
          vec2 uvSky = vec2(.65 - atan(ray.z,-ray.x)/6.283185,
                            .5 + asin(clamp(ray.y,0.,1.))/3.141593);
          vec3 dome = texture2D(uDome,uvSky,2.).rgb;
          float daylight = smoothstep(.04,.25,uGlow);
          reflection = mix(reflection,dome,daylight*step(.001,dot(dome,dome))*.86);
          // Broken shallows let the caustic-lit riverbed show through.
          diffuseColor.a *= 1.-.29*detail*(1.-fres)*(1.-foam)*(1.-rise);
          outgoingLight += vec3(.36,.62,.68)*crest*uGlow;
          outgoingLight = mix(outgoingLight, reflection,`);
    }
  };
  const mesh = new THREE.Mesh(g, m); scene.add(mesh);
  return {
    disturb(x,z,power) {
      if (!showcase || reduceMotion) return;
      impacts[splashIndex].set(x,z,current.value,Math.min(2,power));
      splashIndex = (splashIndex+1)%impacts.length;
    },
    mesh, flood, wake, sky: U.uSky.value, glow: U.uGlow,
    tick(t, panorama) { U.uTime.value = t % 3600; U.uDome.value = panorama; },
    setShade(tex) { U.uShade.value = tex; m.defines = { USE_SHADE: '' }; m.needsUpdate = true; },
  };
}

// ---- la noche (wave 10+): the sun drops behind the rim and a moon comes up over the other one, the light swings
// round with them and goes blue, fog rolls down the canyon, the lanterns gutter. Everything is built up front and
// only faded, so turning night on costs no shader recompiles mid-fight. This also owns the hour's light levels by day.
function buildNight(scene, { sky, hemi, sunLight, bounce, lowEnd, shade, creek, ultra }) {
  const C3 = (r, g, b) => new THREE.Color().setRGB(r, g, b);
  const DAY = { fog: C3(...HAZE), near: 46, far: 246, hemiSky: C3(.41, .61, .96), hemiGround: C3(.68, .38, .27), hemiI: 1.49, sun: C3(1, .765, .523), sunI: 3.74, water: C3(0.9, 0.42, 0.36) };
  if (shade.kind === 'live') {
    DAY.hemiI = 1.03;
    DAY.sunI = 4.35;
    DAY.sun = C3(1, .84, .71);
    DAY.fog = C3(.8, .61, .48);
    if (ultra) {
      DAY.fog = C3(.49,.514,.59);
      DAY.near=48;
      DAY.far=256;
      DAY.sunI=5.06;
    }
  }
  const NIGHT = { fog: C3(...MIST), near: 10, far: 62, hemiSky: C3(0.11, 0.18, 0.41), hemiGround: C3(0.06, 0.048, 0.105), hemiI: 1.02, sun: C3(0.38, 0.56, 1), sunI: 1.52, water: C3(0.05, 0.09, 0.22) };
  const MOON = MOON_DIR.clone(), flat = Math.hypot(MOON.x, MOON.z);
  const moonAt = (deg) => new THREE.Vector3(MOON.x / flat * Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180), MOON.z / flat * Math.cos(deg * Math.PI / 180));
  const moonMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0, depthWrite: false });
  const disc = (r, x, y, z, c) => { const dg = new THREE.CircleGeometry(r, r > 5 ? 24 : 9); dg.translate(x, y, z); for (const k of Object.keys(dg.attributes)) if (k !== 'position') dg.deleteAttribute(k); const n = dg.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); dg.setAttribute('color', new THREE.BufferAttribute(a, 3)); return dg; };
  const moon = new THREE.Mesh(mergeGeometries([disc(11, 0, 0, 0, [0.82, 0.86, 1]), disc(2.6, -3.5, 3, 0.05, [0.62, 0.68, 0.88]), disc(1.7, 2.8, -1.2, 0.05, [0.64, 0.7, 0.9]), disc(3.3, 2.2, 5.2, 0.05, [0.66, 0.72, 0.9]), disc(1.3, -4.6, -4.4, 0.05, [0.62, 0.68, 0.88])]), moonMat);
  const halo = new THREE.Mesh(sky.haloGeo(36, [0.2, 0.27, 0.5]), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.z = -1; moon.add(halo); sky.orbs.add(moon);
  const sp = [], R = rng(4242);
  for (let i = 0; i < (lowEnd ? 160 : 320); i++) { const a = R() * Math.PI * 2, e = 0.15 + R() * 1.3, r = 270; sp.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const sc = []; for (let i = 0; i < sp.length / 3; i++) { const b = 0.3 + R() * R() * 0.7, warm = R() < 0.2; sc.push(b, b * (warm ? 0.86 : 0.94), b * (warm ? 0.7 : 1)); }
  sg.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ vertexColors: true, size: 2.4, sizeAttenuation: false, fog: false, transparent: true, opacity: 0, depthWrite: false }));
  stars.frustumCulled = false; sky.orbs.add(stars);
  // lanterns at the three buildings and the forts: a glowing box that flickers, and a few real lights (always present)
  const lamps = new THREE.Group(); scene.add(lamps);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffb24a });
  for (const [x, y, z] of LANTERNS) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.117,.117,.30,8), lampMat); m.position.set(x, y + terrain(x, z), z); lamps.add(m); }
  const lights = (lowEnd ? [0, 3] : [0, 2, 3, 4]).map((i) => { const [x, y, z] = LANTERNS[i]; const l = new THREE.PointLight(0xffa040, 0, 16, 1.6); l.position.set(x, y + terrain(x, z), z); scene.add(l); return l; });
  // each lantern gets a soft glow and (at the buildings) a pool of light on the ground; a few dozen fireflies keep to the creek
  const dot = document.createElement('canvas'); dot.width = dot.height = 64; { const x = dot.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); }
  const dotTex = new THREE.CanvasTexture(dot);
  const glowG = new THREE.BufferGeometry(); glowG.setAttribute('position', new THREE.Float32BufferAttribute(LANTERNS.flatMap(([x, y, z]) => [x, y + terrain(x, z), z]), 3));
  const glowMat = new THREE.PointsMaterial({ map: dotTex, color: 0xffa040, size: 3.4, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  // Additive sprites must fade to black or they add the mist colour back
  // onto the canyon even when the lantern itself is completely obscured.
  glowMat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>',
      'gl_FragColor.a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);');
  };
  const glows = new THREE.Points(glowG, glowMat); glows.visible = false; scene.add(glows);
  const NF = lowEnd ? 24 : 44, fly = [], fp = new Float32Array(NF * 3), fc = new Float32Array(NF * 3);
  for (let i = 0; i < NF; i++) { const z = BOUNDS.z0 + 6 + R() * (BOUNDS.z1 - BOUNDS.z0 - 12), x = creekX(z) + (R() - 0.5) * 11; fly.push({ x, z, y: terrain(x, z) + 0.5 + R() * 1.6, a: R() * 6.28, b: R() * 6.28, s: 0.4 + R() * 0.6 }); }
  const flyG = new THREE.BufferGeometry(); flyG.setAttribute('position', new THREE.BufferAttribute(fp, 3)); flyG.setAttribute('color', new THREE.BufferAttribute(fc, 3));
  const flies = new THREE.Points(flyG, new THREE.PointsMaterial({ map: dotTex, vertexColors: true, size: 0.34, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  flies.frustumCulled = false; flies.visible = false; scene.add(flies);
  let k = 0, painted = -1;
  const lerp = (a, b, t) => a + (b - a) * t, dir = new THREE.Vector3(), up = new THREE.Color(), fill = new THREE.Color();
  function set(v) {
    k = Math.max(0, Math.min(1, v));
    scene.fog.color.copy(DAY.fog).lerp(NIGHT.fog, k); scene.fog.near = lerp(DAY.near, NIGHT.near, k); scene.fog.far = lerp(DAY.far, NIGHT.far, k);
    hemi.color.copy(DAY.hemiSky).lerp(NIGHT.hemiSky, k); hemi.groundColor.copy(DAY.hemiGround).lerp(NIGHT.hemiGround, k); hemi.intensity = lerp(DAY.hemiI, NIGHT.hemiI, k);
    sunLight.color.copy(DAY.sun).lerp(NIGHT.sun, k); sunLight.intensity = lerp(DAY.sunI, NIGHT.sunI, k);
    bounce.color.setRGB(1, 0.5, 0.36); bounce.intensity = 0.55 * (1 - k);
    sunLight.position.copy(dir.copy(SUN_DIR).lerp(MOON_DIR, k).normalize()).multiplyScalar(140); shade.refit();
    sky.skyMesh.material.color.setRGB(lerp(1, 0.12, k), lerp(1, 0.14, k), lerp(1, 0.3, k)); sky.skyMesh.visible = k < 0.999;
    sky.planet.material.uniforms.dusk.value = k;
    sky.nightMesh.material.opacity = k; sky.nightMesh.visible = k > 0.001;
    sky.farMesh.material.color.setRGB(lerp(1, 0.01, k), lerp(1, 0.035, k), lerp(1, 0.22, k)); // blue silhouettes
    sky.clouds.material.color.setRGB(lerp(1, 0.05, k), lerp(1, 0.08, k), lerp(1, 0.2, k));
    creek.sky.copy(DAY.water).lerp(NIGHT.water, k); creek.glow.value = lerp(0.28, 0.2, k);
    // the sun sets as the moon rises
    sky.place(sky.sun, sky.at(lerp(25, -22, Math.min(1, k * 1.4)))); sky.sun.visible = k < 0.7; sky.sunGlow.material.opacity = Math.max(0, 1 - k * 1.6);
    sky.place(moon, moonAt(lerp(-12, 35, k)));
    moon.material.opacity = k; halo.material.opacity = k * 0.8; stars.material.opacity = k;
    for (let i=porchLights.length;i<lamps.children.length;i++) lamps.children[i].visible=k>.05;
    glows.visible = flies.visible = k > 0.05; moon.visible = stars.visible = k > 0.01;
    if (k <= 0.01) for (const l of lights) l.intensity = 0;
    // phones: repaint the ground's shade for whichever hour it now mostly is
    const hour = k >= 0.5 ? 1 : 0;
    if (shade.kind === 'baked' && shade.ready && hour !== painted) {
      painted = hour; const H = hour ? NIGHT : DAY, d = hour ? MOON_DIR : SUN_DIR;
      shade.bake(d, up.copy(H.sun).multiplyScalar(H.sunI * d.y), fill.copy(H.hemiSky).multiplyScalar(H.hemiI));
    }
  }
  function tick(t) { // the lanterns gutter, now and then everything blinks
    if (k <= 0.01) return;
    const f = 0.65 + 0.25 * Math.sin(t * 13.7) * Math.sin(t * 5.3) + (Math.sin(t * 0.9) > 0.97 ? -0.6 : 0);
    lights.forEach((l, i) => { l.intensity = k * 16 * Math.max(0, f + 0.15 * Math.sin(t * 7 + i * 2)); });
    lampMat.color.setRGB(.39+.86*k, .18+k*(.37+.25*f), .043+k*(.157+.1*f));
    glowMat.opacity = k * (0.5 + 0.5 * f);
    for (let i = 0; i < NF; i++) { // fireflies wander in slow loops and wink
      const q = fly[i], b = Math.max(0, Math.sin(t * q.s * 1.7 + q.b)) ** 3 * k;
      fp[i * 3] = q.x + Math.sin(t * q.s * 0.31 + q.a) * 1.8; fp[i * 3 + 1] = q.y + Math.sin(t * q.s * 0.53 + q.b) * 0.5; fp[i * 3 + 2] = q.z + Math.cos(t * q.s * 0.27 + q.a) * 1.8;
      fc[i * 3] = 0.75 * b; fc[i * 3 + 1] = b; fc[i * 3 + 2] = 0.25 * b;
    }
    flyG.attributes.position.needsUpdate = true; flyG.attributes.color.needsUpdate = true;
  }
  shade.onStart = () => set(k);
  set(0);
  return { set, tick, get k() { return k; } };
}

function buildShop(scene) {
  const b = BUILDINGS.find((q) => q.id === 'michoacana'), y = OPENINGS.find((o) => o.b === 'michoacana').y;
  const tex = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const signTex = tex(signCanvas()), logoTex = tex(logoCanvas(512));
  const g = new THREE.Group(); g.name = 'michoacana';
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.8), new THREE.MeshLambertMaterial({ map: signTex, emissive: 0x331122 }));
  sign.position.set(b.x1 + 0.04, y + 3.3, (b.z0 + b.z1) / 2); sign.rotation.y = Math.PI / 2; sign.name = 'sign'; g.add(sign);
  const logoMat = new THREE.MeshLambertMaterial({ map: logoTex, transparent: true, alphaTest: 0.05, emissive: 0x221111 });
  const side = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), logoMat); side.position.set(b.x1 - 3.4, y + 2.35, b.z1 + 0.04); g.add(side);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), logoMat); back.position.set(b.x0 + b.wall + 0.03, y + 2.45, 3); back.rotation.y = Math.PI / 2; g.add(back);
  const north = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), logoMat); north.position.set(b.x1 - 3.2, y + 2.3, b.z0 - 0.04); north.rotation.y = Math.PI; g.add(north);
  // glass over the freezer cases, all in one see-through mesh
  const gl = [];
  for (const c of CASES) {
    const geo = c.glass === 'top' ? new THREE.BoxGeometry(c.x1 - c.x0 - 0.1, 0.03, c.z1 - c.z0 - 0.1) : new THREE.BoxGeometry(c.x1 - c.x0 - 0.04, c.h - 0.6, 0.03);
    if (c.glass === 'top') geo.translate((c.x0 + c.x1) / 2, y + c.h - 0.02, (c.z0 + c.z1) / 2); else geo.translate((c.x0 + c.x1) / 2, y + 0.55 + (c.h - 0.6) / 2, c.z0 + 0.03);
    gl.push(geo);
  }
  const glass = new THREE.Mesh(mergeGeometries(gl), new THREE.MeshPhysicalMaterial({
    color:0x92e0ff, transparent:true, opacity:.23, roughness:.14, clearcoat:1, depthWrite:false
  })); g.add(glass);
  scene.add(g);
  return g;
}

// Each flag is a quad with a cut-paper texture (holes via alphaTest), coloured per vertex; one draw call for all of them.
function buildPicado(R, strings) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 80; const x = cv.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 70);
  for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(i * 8, 70); x.lineTo(i * 8 + 4, 80); x.lineTo(i * 8 + 8, 70); x.fill(); }
  x.globalCompositeOperation = 'destination-out';
  x.beginPath(); x.arc(32, 32, 11, 0, Math.PI * 2); x.fill();               // a sun in the middle
  x.globalCompositeOperation = 'source-over'; x.beginPath(); x.arc(32, 32, 6, 0, Math.PI * 2); x.fill();
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; x.beginPath(); x.arc(32 + Math.cos(a) * 18, 32 + Math.sin(a) * 18, 3, 0, Math.PI * 2); x.fill(); }
  for (const [px, py] of [[8, 8], [56, 8], [8, 58], [56, 58]]) { x.beginPath(); x.moveTo(px, py - 5); x.lineTo(px + 5, py); x.lineTo(px, py + 5); x.lineTo(px - 5, py); x.fill(); }
  x.fillRect(4, 3, 56, 2);
  const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter;
  const quads = [];
  for (const [a, b] of strings) {
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.floor((len - 0.35) / 0.78)), dir = [(b[0] - a[0]) / len, (b[2] - a[2]) / len];
    for (let i = 0; i < n; i++) {
      const t = 0.04 + 0.92 * ((i + 0.5) / n), sag = Math.sin(t * Math.PI) * 0.45;
      const g = new THREE.PlaneGeometry(0.62, 0.78); g.translate(0, -0.39, 0);
      g.rotateY(Math.atan2(-dir[1], dir[0]) + (R() - 0.5) * 0.14); g.rotateX((R() - 0.5) * 0.12);
      g.translate(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag, a[2] + (b[2] - a[2]) * t);
      // Preserve the four indexed corners and UVs for the holes and wind.
      const colour = PICADO[i % PICADO.length];
      g.setAttribute('color', new THREE.Float32BufferAttribute([...colour, ...colour, ...colour, ...colour], 3));
      quads.push(g);
    }
  }
  return new THREE.Mesh(mergeGeometries(quads), new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide }));
}
