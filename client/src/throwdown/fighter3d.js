// Thorax Throwdown fighters: the same sculpted low-poly bug figurines Colonia uses (baked CC BY 4.0 Polyfork / CC0 Kenney
// meshes, tinted with each Barn species' palette), stood up as full-size 3D fighters for a side-view stage. No plinth,
// no role gear: just the bug, its colours and a team-coloured ring on the floor.
import * as THREE from 'three';
import { BY_ID } from '../../../server/engine/creatures.js';
import { shiftPal } from '../barn/varietyArt.js';
import { stampMesh, bakedBox, paint } from '../colonia/meshes3d.js';
import { modelForSpecies, makeBugTintMapper } from '../colonia/units3d.js';

export const TEAM_HEX = ['#ff3b5c', '#2994ff', '#ffb11d', '#a838f0'];
const GEO_CACHE = new Map();
const hexNum = (h) => new THREE.Color(h).getHex();

/** The bug's colours: dark, shell, light, accent, eye. A barn bug's own variety shifts them like everywhere else. */
export function lookOf(sp, { variety = null } = {}) {
  const b = BY_ID[sp] || BY_ID.solenopsis;
  let pal = b.look?.pal || ['#111', '#333', '#777', '#bbb', '#fd4'];
  if (variety) { try { pal = shiftPal(pal, variety); } catch { /* plain palette */ } }
  return { eye: hexNum(pal[0]), dark: hexNum(pal[1]), shell: hexNum(pal[2]), light: hexNum(pal[3]), accent: hexNum(pal[4] || pal[3]), kind: b.look?.kind };
}

/** Geometry for one species, about 1.25 world units long, feet at y = 0, facing +Z (rotate it to face +/-X). */
export function fighterGeometry(sp, opts = {}) {
  const key = `${sp}|${opts.variety ? JSON.stringify(opts.variety) : ''}|${opts.team ?? ''}`;
  if (GEO_CACHE.has(key)) return GEO_CACHE.get(key);
  const look = lookOf(sp, opts);
  const modelId = modelForSpecies(sp, BY_ID[sp]?.look);
  const [bx, by, bz] = bakedBox(modelId);
  const span = Math.max(bx, bz);
  const scale = 1.45 / Math.max(0.6, span);
  const ys = by < 0.43 ? 1.3 : 1.05; // flat bugs get a little more height so they read from the side
  const parts = [];
  stampMesh(parts, modelId, { scale, sy: ys, mapColor: makeBugTintMapper(modelId, look, look.eye) });
  const geo = paint(parts);
  geo.computeBoundingBox();
  geo.userData = { shared: true, h: geo.boundingBox.max.y, len: geo.boundingBox.max.z - geo.boundingBox.min.z };
  GEO_CACHE.set(key, geo);
  return geo;
}

/** A fighter: outer group (moved by the sim) > pivot (posed by the animation) > mesh. */
export function buildFighter(sp, { team = 0, variety = null } = {}) {
  const group = new THREE.Group();
  const pivot = new THREE.Group();
  const geo = fighterGeometry(sp, { variety });
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x000000 });
  const mesh = new THREE.Mesh(geo, mat);
  // centre the body over the feet so spins turn around its middle
  const bb = geo.boundingBox, cy = (bb.max.y + bb.min.y) / 2, cz = (bb.max.z + bb.min.z) / 2;
  mesh.position.set(0, -cy, -cz);
  pivot.position.y = cy;
  pivot.add(mesh);
  group.add(pivot);
  // team colour: a flat low-poly ring on the floor under the bug (the shadow sits inside it)
  const collar = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 10), new THREE.MeshBasicMaterial({ color: TEAM_HEX[team % 4], transparent: true, opacity: 0.9, depthWrite: false }));
  collar.rotation.x = -Math.PI / 2; collar.position.y = 0.025;
  group.add(collar);
  group.userData = { pivot, mesh, mat, collar, h: geo.userData.h };
  return group;
}

// One small offscreen renderer for portraits (select grid, HUD), kept while the game is open (browsers cap live WebGL
// contexts, and making a new one per portrait would evict the preview's), released when idle or when the page closes.
let thumb = null, idle = 0;
export function releaseThumbs() { clearTimeout(idle); try { thumb?.renderer.dispose(); thumb?.renderer.forceContextLoss?.(); } catch { /* gone */ } thumb = null; }
const THUMBS = new Map();
export function fighterThumb(sp, { variety = null, size = 112 } = {}) {
  if (typeof document === 'undefined') return '';
  const key = `${sp}|${variety ? JSON.stringify(variety) : ''}|${size}`;
  if (THUMBS.has(key)) return THUMBS.get(key);
  try {
    if (thumb && thumb.renderer.getContext().isContextLost?.()) thumb = null;
    if (!thumb) {
      const canvas = document.createElement('canvas');
      const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, preserveDrawingBuffer: true });
      renderer.setPixelRatio(1);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffffff, 0x6b5a7a, 1.7));
      const key1 = new THREE.DirectionalLight(0xfff1d6, 2.1); key1.position.set(2, 4, 3); scene.add(key1);
      const rim = new THREE.DirectionalLight(0xd8e8ff, 2.4); rim.position.set(-3, 2, -3); scene.add(rim);
      const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
      thumb = { canvas, renderer, scene, cam };
    }
    thumb.renderer.setSize(size, size, false);
    const g = buildFighter(sp, { variety });
    g.userData.collar.visible = false;
    g.rotation.y = Math.PI / 2 - 0.55;
    const h = g.userData.h;
    thumb.cam.position.set(0.25, h * 0.75 + 0.6, 2.75);
    thumb.cam.lookAt(0, h * 0.42, 0);
    thumb.scene.add(g);
    thumb.renderer.render(thumb.scene, thumb.cam);
    const url = thumb.canvas.toDataURL('image/png');
    thumb.scene.remove(g); g.userData.mat.dispose();
    THUMBS.set(key, url);
    clearTimeout(idle);
    idle = setTimeout(releaseThumbs, 20000);
    return url;
  } catch { return ''; }
}
