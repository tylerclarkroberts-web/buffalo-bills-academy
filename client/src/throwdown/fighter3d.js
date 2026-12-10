// Thorax Throwdown fighters: the same sculpted low-poly bug figurines Colonia uses (baked CC BY 4.0 Polyfork / CC0 Kenney
// meshes, tinted with each Barn species' palette), stood up as full-size 3D fighters for a side-view stage. No plinth,
// no role gear: just the bug, its colours and a team-coloured ring on the floor.
import * as THREE from 'three';
import { BY_ID } from '../../../server/engine/creatures.js';
import { shiftPal } from '../barn/varietyArt.js';
import { stampMesh, bakedBox, paint } from '../colonia/meshes3d.js';
import { modelForSpecies, makeBugTintMapper } from '../colonia/units3d.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { sprite, studioEnv } from './gfx.js';
import { spriteOf, placeholderArt, loadGuestArt, leanOf } from './guestArt.js';
import { GUEST_BY_ID } from '../../../server/throwdown/fighters.js';
import { buildGuestModel } from './guestModels.js';
export const modelOf = (sp) => GUEST_BY_ID[sp]?.look?.model || null;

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

/** Geometry for one species, about 1.45 world units long, feet at y = 0, facing +Z (rotate it to face +/-X). Smooth-shaded
 *  within each colour piece (so shells catch a glossy highlight) while the pieces keep their crisp seams. */
export function fighterGeometry(sp, opts = {}) {
  const key = `${sp}|${opts.variety ? JSON.stringify(opts.variety) : ''}`;
  if (GEO_CACHE.has(key)) return GEO_CACHE.get(key);
  const look = lookOf(sp, opts);
  const modelId = modelForSpecies(sp, BY_ID[sp]?.look);
  const [bx, by, bz] = bakedBox(modelId);
  const span = Math.max(bx, bz);
  const scale = 1.45 / Math.max(0.6, span);
  const ys = by < 0.43 ? 1.3 : 1.05; // flat bugs get a little more height so they read from the side
  const parts = [];
  stampMesh(parts, modelId, { scale, sy: ys, mapColor: makeBugTintMapper(modelId, look, look.eye) });
  let geo = paint(parts);
  geo.deleteAttribute('normal');
  geo = mergeVertices(geo, 1e-4);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  // the ink outline wants one smooth normal per corner across colour seams, or it cracks into spikes
  const ink = new THREE.BufferGeometry(); ink.setAttribute('position', geo.getAttribute('position').clone()); ink.setIndex(geo.getIndex().clone());
  const inkG = mergeVertices(ink, 1e-3); inkG.computeVertexNormals(); inkG.userData = { shared: true };
  geo.userData = { shared: true, h: bb.max.y, len: bb.max.z - bb.min.z, zMin: bb.min.z, zMax: bb.max.z, ink: inkG };
  GEO_CACHE.set(key, geo);
  return geo;
}

// Procedural animation in the vertex shader: legs (everything low on the body) step in a tripod gait, tuck in the air,
// antennae / the head end sway, and the abdomen breathes. Shared by the body and its ink outline so they move together.
const ANIM_HEAD = `
uniform float uGait, uStride, uLift, uTuck, uTime, uLegTop, uZMin, uLen, uH, uOutline;
vec3 ttAnimate(vec3 p) {
  float legW = clamp((uLegTop - p.y) / uLegTop, 0.0, 1.0);
  float side = p.x > 0.0 ? 1.0 : 0.0;
  float u = clamp((p.z - uZMin) / uLen, 0.0, 0.999);
  float seg = floor(u * 3.0);
  float ph = uGait + 3.14159 * (seg + side);
  p.z += sin(ph) * uStride * legW;
  p.y += max(0.0, cos(ph)) * uLift * legW;
  p.y += legW * uTuck * 0.16; p.x *= 1.0 - legW * uTuck * 0.25;
  float head = smoothstep(0.72, 1.0, u) * smoothstep(uLegTop, uH * 0.85, p.y);
  p.y += sin(uTime * 0.21 + p.z * 7.0) * 0.035 * head;
  p.x += cos(uTime * 0.17 + p.z * 5.0) * 0.03 * head;
  float abd = smoothstep(0.42, 0.0, u) * (1.0 - legW);
  float br = 1.0 + sin(uTime * 0.09) * 0.03 * abd;
  p.x *= br; p.y = mix(p.y, uH * 0.45 + (p.y - uH * 0.45) * br, abd);
  return p;
}`;

function animUniforms(geo) {
  const d = geo.userData;
  return {
    uGait: { value: 0 }, uStride: { value: 0 }, uLift: { value: 0 }, uTuck: { value: 0 }, uTime: { value: 0 },
    uLegTop: { value: d.h * 0.36 }, uZMin: { value: d.zMin }, uLen: { value: Math.max(0.2, d.len) }, uH: { value: d.h }, uOutline: { value: 0.035 },
    uRim: { value: new THREE.Color(1, 1, 1) }, uRimK: { value: 1.25 },
  };
}

function injectAnim(mat, U, { outline = false, rim = false } = {}) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${ANIM_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed = ttAnimate(transformed);${outline ? '\ntransformed += normalize(normal) * uOutline;' : ''}`);
    if (rim) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform float uRimK;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float ttF = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.6);
          totalEmissiveRadiance += uRim * ttF * uRimK;`);
    }
  };
  mat.customProgramCacheKey = () => `ttFighter${outline ? 'O' : ''}${rim ? 'R' : ''}${mat.type}`;
}

let GLOSS = true;
/** Clearcoat shells on the best tier only (it costs a second specular lobe). */
export function setFighterGloss(on) { GLOSS = !!on; }

/** A fighter: outer group (moved by the sim) > pivot (posed by the animation) > mesh + ink outline. */
export function buildFighter(sp, { team = 0, variety = null, outline = true } = {}) {
  if (spriteOf(sp)) return buildSpriteFighter(sp, { team });
  if (modelOf(sp)) return buildModelFighter(sp, { team });
  const group = new THREE.Group();
  const pivot = new THREE.Group();
  const geo = fighterGeometry(sp, { variety });
  const U = animUniforms(geo);
  U.uRim.value.set(TEAM_HEX[team % 4]).lerp(new THREE.Color(1, 1, 1), 0.55);
  const mat = GLOSS
    ? new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05, clearcoat: 0.85, clearcoatRoughness: 0.22, envMapIntensity: 0.9, emissive: 0x000000 })
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.06, envMapIntensity: 1.0, emissive: 0x000000 });
  injectAnim(mat, U, { rim: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  // centre the body over the feet so spins turn around its middle
  const bb = geo.boundingBox, cy = (bb.max.y + bb.min.y) / 2, cz = (bb.max.z + bb.min.z) / 2;
  mesh.position.set(0, -cy, -cz);
  pivot.position.y = cy;
  pivot.add(mesh);
  let ink = null;
  if (outline) {
    const im = new THREE.MeshBasicMaterial({ color: 0x120a10, side: THREE.BackSide });
    injectAnim(im, U, { outline: true });
    ink = new THREE.Mesh(geo.userData.ink, im); ink.position.copy(mesh.position); pivot.add(ink);
  }
  group.add(pivot);
  // team colour: a soft glowing ring on the floor under the bug
  const collar = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: sprite('ring'), color: TEAM_HEX[team % 4], transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  collar.rotation.x = -Math.PI / 2; collar.position.y = 0.03; collar.renderOrder = 2;
  group.add(collar);
  group.userData = { pivot, mesh, ink, mat, collar, anim: U, h: geo.userData.h, len: geo.userData.len };
  return group;
}

/** A guest drawn as a person: one camera-facing plane (bottom-centre on the feet) whose texture swaps by pose, with the same
 *  userData the scene expects of a bug (pivot at the body's middle, mat for flashes, team collar, dummy anim uniforms).
 *  Starts as a silhouette and swaps to the private art when it has loaded. */
function buildSpriteFighter(sp, { team }) {
  const S = spriteOf(sp), group = new THREE.Group(), pivot = new THREE.Group();
  let art = placeholderArt(sp);
  const H = art.poses.idle.h;
  const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshStandardMaterial({ map: art.poses.idle.tex, alphaTest: 0.4, roughness: 0.9, metalness: 0, envMapIntensity: 0.6, emissive: 0x000000, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -H / 2; pivot.add(mesh); pivot.position.y = H / 2;
  group.add(pivot);
  const collar = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: sprite('ring'), color: TEAM_HEX[team % 4], transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  collar.rotation.x = -Math.PI / 2; collar.position.y = 0.03; collar.renderOrder = 2;
  group.add(collar);
  const state = { name: 'idle', flip: 1 };
  const apply = () => {
    const p = art.poses[state.name] || art.poses.idle;
    if (mat.map !== p.tex) { mat.map = p.tex; mat.needsUpdate = true; }
    mesh.scale.set(p.w * (Math.abs(state.flip) < 0.04 ? 0.04 : state.flip) * (S.faces || 1), p.h, 1);
  };
  const api = { set(name, flip = 1) { state.name = name; state.flip = flip; apply(); }, art: () => art, lean: (name) => leanOf(S, name) };
  const U = { uGait: { value: 0 }, uStride: { value: 0 }, uLift: { value: 0 }, uTuck: { value: 0 }, uTime: { value: 0 } };
  group.userData = { pivot, mesh, ink: null, mat, collar, anim: U, h: H, len: 1.35, sprite: api };
  apply();
  loadGuestArt(sp).then((a) => { if (a && a.ok && group.userData.mat) { art = a; apply(); } });
  return group;
}

/** A guest who already exists as a low-poly model in the mines (look.model: the Foreman, Nosferstu, the Heeshee Mazode):
 *  the same userData contract as a bug. It turns side-on to face where it is going and leans into its moves (`lean`). */
function buildModelFighter(sp, { team }) {
  const L = modelOf(sp), group = new THREE.Group(), pivot = new THREE.Group();
  const H = L.height, { holder, parts } = buildGuestModel(L.name, H);
  holder.position.y = -H / 2; pivot.add(holder); pivot.position.y = H / 2;
  group.add(pivot);
  const mat = new THREE.MeshStandardMaterial({ emissive: 0x000000 }); // the scene's flash target; the model keeps its own look
  const flashOn = [];
  holder.traverse((o) => { if (o.isMesh && o.material?.emissive) flashOn.push({ m: o.material, base: o.material.emissive.clone(), k: o.material.emissiveIntensity ?? 1 }); });
  const collar = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: sprite('ring'), color: TEAM_HEX[team % 4], transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  collar.rotation.x = -Math.PI / 2; collar.position.y = 0.03; collar.renderOrder = 2;
  group.add(collar);
  const api = {
    set(name, flip = 1) {
      holder.rotation.y = Math.max(-1, Math.min(1, flip)) * (Math.PI / 2 - 0.35); // side-on, a little toward the camera
      const hot = mat.emissive.getHex() !== 0; // the scene's hit / invulnerable flash, copied onto the model
      for (const f of flashOn) { if (hot) { f.m.emissive.copy(mat.emissive); f.m.emissiveIntensity = mat.emissiveIntensity; } else { f.m.emissive.copy(f.base); f.m.emissiveIntensity = f.k; } }
      if (parts?.leftArm && parts?.rightArm) { const reach = name === 'punch' ? -1.2 : name === 'jump' ? -0.6 : name === 'hurt' ? 0.5 : 0; parts.rightArm.rotation.x = reach; parts.leftArm.rotation.x = reach * 0.4; }
      api.pose = name;
    },
    art: () => ({ ok: true }), lean: (name) => L.lean?.[name] || 0, pose: 'idle', model: L.name,
  };
  const U = { uGait: { value: 0 }, uStride: { value: 0 }, uLift: { value: 0 }, uTuck: { value: 0 }, uTime: { value: 0 } };
  group.userData = { pivot, mesh: holder, ink: null, mat, collar, anim: U, h: H, len: 1.35, sprite: api, model: true };
  api.set('idle', 1);
  return group;
}

export function disposeFighter(g) {
  if (g.userData.model) { g.userData.mesh.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); } }); g.userData.mat.dispose(); g.userData.collar.material.dispose(); g.userData.collar.geometry.dispose(); return; } g.userData.mat.dispose(); g.userData.ink?.material.dispose(); g.userData.collar.material.dispose(); g.userData.collar.geometry.dispose(); if (g.userData.sprite) g.userData.mesh.geometry.dispose(); }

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
      renderer.toneMapping = THREE.NeutralToneMapping;
      const scene = new THREE.Scene();
      scene.environment = studioEnv(renderer); scene.environmentIntensity = 0.8;
      scene.add(new THREE.HemisphereLight(0xffffff, 0x6b5a7a, 1.1));
      const key1 = new THREE.DirectionalLight(0xfff1d6, 2.4); key1.position.set(2, 4, 3); scene.add(key1);
      const rim = new THREE.DirectionalLight(0xd8e8ff, 2.6); rim.position.set(-3, 2, -3); scene.add(rim);
      const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
      thumb = { canvas, renderer, scene, cam };
    }
    thumb.renderer.setSize(size, size, false);
    const g = buildFighter(sp, { variety, outline: false });
    g.userData.collar.visible = false;
    const h = g.userData.h;
    if (g.userData.model) { g.userData.sprite.set('idle', 0.45); thumb.cam.position.set(0.1, h * 0.8, h * 1.25); thumb.cam.lookAt(0, h * 0.68, 0); }
    else { g.rotation.y = Math.PI / 2 - 0.55; thumb.cam.position.set(0.25, h * 0.75 + 0.6, 2.75); thumb.cam.lookAt(0, h * 0.42, 0); }
    thumb.scene.add(g);
    thumb.renderer.render(thumb.scene, thumb.cam);
    const url = thumb.canvas.toDataURL('image/png');
    thumb.scene.remove(g); disposeFighter(g);
    THUMBS.set(key, url);
    clearTimeout(idle);
    idle = setTimeout(releaseThumbs, 20000);
    return url;
  } catch { return ''; }
}
