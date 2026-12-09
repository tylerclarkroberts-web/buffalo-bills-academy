// Thorax Throwdown fighters: the same sculpted low-poly bug figurines Colonia uses (baked CC BY 4.0 Polyfork / CC0 Kenney
// meshes, tinted with each Barn species' palette), stood up as full-size 3D fighters for a side-view stage. No plinth,
// no role gear: just the bug, its colours and a team-coloured ring on the floor.
import * as THREE from 'three';
import { BY_ID } from '../../../server/engine/creatures.js';
import { GUEST_BY_ID } from '../../../server/throwdown/fighters.js';
import { shiftPal } from '../barn/varietyArt.js';
import { stampMesh, bakedBox, paint } from '../colonia/meshes3d.js';
import { modelForSpecies, makeBugTintMapper } from '../colonia/units3d.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sprite, studioEnv } from './gfx.js';

export const TEAM_HEX = ['#ff3b5c', '#2994ff', '#ffb11d', '#a838f0'];
const GEO_CACHE = new Map();
const hexNum = (h) => new THREE.Color(h).getHex();

/** The bug's colours: dark, shell, light, accent, eye. A barn bug's own variety shifts them like everywhere else. */
export function lookOf(sp, { variety = null } = {}) {
  const gl = GUEST_BY_ID[sp]?.look;
  if (gl) { const c = hexNum(gl.bands[Math.floor(gl.bands.length / 2)].color); return { eye: hexNum(gl.eye || '#111'), dark: c, shell: c, light: c, accent: c, kind: gl.model }; }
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
  const guest = GUEST_BY_ID[sp]?.look || null;
  const modelId = guest ? guest.model : modelForSpecies(sp, BY_ID[sp]?.look);
  const [bx, by, bz] = bakedBox(modelId);
  const span = Math.max(bx, bz);
  const scale = 1.45 / Math.max(0.6, span);
  const ys = by < 0.43 ? 1.3 : 1.05; // flat bugs get a little more height so they read from the side
  const parts = [];
  let geo;
  if (guest) geo = guestPaint(parts, modelId, guest, look, scale, ys);
  else {
    stampMesh(parts, modelId, { scale, sy: ys, mapColor: makeBugTintMapper(modelId, look, look.eye) });
    geo = paint(parts);
  }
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

const ICO = new THREE.IcosahedronGeometry(1, 1);
/** Cut every triangle that straddles the plane p[axis] = at into three, so colour bands end on a clean straight line. */
function splitAt(tris, axis, at) {
  const out = [];
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  for (const tri of tris) {
    const d = tri.map((p) => p[axis] - at);
    const pos = d.filter((x) => x > 1e-6).length, neg = d.filter((x) => x < -1e-6).length;
    if (!pos || !neg) { out.push(tri); continue; }
    // the lone vertex (alone on its side) goes first; rotating keeps the winding
    const lone = d.findIndex((x, i) => (x > 1e-6 ? pos === 1 : x < -1e-6 ? neg === 1 : false) && (pos === 1 || neg === 1) && ((x > 0 && pos === 1) || (x < 0 && neg === 1)));
    if (lone < 0) { out.push(tri); continue; }
    const a = tri[lone], b = tri[(lone + 1) % 3], c = tri[(lone + 2) % 3];
    const da = d[lone], db = d[(lone + 1) % 3], dc = d[(lone + 2) % 3];
    if (Math.abs(db) <= 1e-6 || Math.abs(dc) <= 1e-6) { // the plane runs through a corner: two pieces
      if (Math.abs(db) <= 1e-6) { const q = lerp(a, c, da / (da - dc)); out.push([a, b, q], [b, c, q]); }
      else { const q = lerp(a, b, da / (da - db)); out.push([a, q, c], [q, b, c]); }
      continue;
    }
    const ab = lerp(a, b, da / (da - db)), ac = lerp(a, c, da / (da - dc));
    out.push([a, ab, ac], [ab, b, c], [ab, c, ac]);
  }
  return out;
}
/** A guest fighter (server/throwdown/fighters.js): the baked bug model, stretched to the build in `look.scale`, cut on
 *  straight lines and repainted, in the same flat low-poly colours as every Barn bug: boots and legs low down, the head
 *  at the front (with a darker crown on top), the body in bands by height (`bandAxis: 'v'`: trousers, belt, shirt) or
 *  along it (`'u'`, tail to head). Extra low-poly pieces (fists, eyes) go on in the body's own units. */
function guestPaint(parts, modelId, L, look, scale, ys) {
  const [sx, sy, sz] = L.scale || [1, 1, 1];
  const skip = new Set(L.skip || []);
  stampMesh(parts, modelId, { scale, sx, sy: ys * sy, sz, mapColor: (hex, i) => (skip.has(i) ? null : 0xffffff) });
  // pieces that sit in holes in the shell (a ladybird's spots) get puffed out a touch so no seam shows once recoloured
  for (const [i, k] of Object.entries(L.puff || {})) parts[Number(i)]?.[0].scale(k, k, k);
  const raw = paint(parts);
  raw.computeBoundingBox();
  const bb = raw.boundingBox, h = bb.max.y, zMin = bb.min.z, len = Math.max(0.2, bb.max.z - bb.min.z);
  const P = raw.getAttribute('position');
  let tris = [];
  for (let t = 0; t < P.count; t += 3) tris.push([0, 1, 2].map((k) => [P.getX(t + k), P.getY(t + k), P.getZ(t + k)]));
  raw.dispose();
  const head = L.head || null, axisV = L.bandAxis === 'v';
  const cutsY = [L.bootTop ?? 0.1, L.legTop ?? 0.34, ...(axisV ? L.bands.map((b) => b.to) : []), ...(head ? [head.crownFrom ?? 0.62] : [])].filter((v) => v > 0 && v < 1);
  const cutsZ = [...(axisV ? [] : L.bands.map((b) => b.to)), ...(head ? [head.from] : [])].filter((u) => u > 0 && u < 1);
  for (const v of cutsY) tris = splitAt(tris, 1, v * h);
  for (const u of cutsZ) tris = splitAt(tris, 2, zMin + u * len);
  const C = (x) => new THREE.Color(x);
  const bands = L.bands.map((b) => ({ to: b.to, c: C(b.color) }));
  const legs = C(L.legs), boots = C(L.boots), hc = head && C(head.color), crown = head && C(head.crown || head.color);
  const pos = new Float32Array(tris.length * 9), col = new Float32Array(tris.length * 9);
  tris.forEach((tri, i) => {
    const v = (tri[0][1] + tri[1][1] + tri[2][1]) / 3 / h, u = ((tri[0][2] + tri[1][2] + tri[2][2]) / 3 - zMin) / len;
    let out;
    if (v < (L.bootTop ?? 0.1)) out = boots;
    else if (v < (L.legTop ?? 0.34)) out = legs;
    else if (head && u >= head.from) out = v > (head.crownFrom ?? 0.62) ? crown : hc;
    else { const q = axisV ? v : u; out = (bands.find((b) => q <= b.to) || bands[bands.length - 1]).c; }
    for (let k = 0; k < 3; k++) { pos.set(tri[k], i * 9 + k * 3); col.set([out.r, out.g, out.b], i * 9 + k * 3); }
  });
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.BufferAttribute(pos, 3)); body.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const extra = [];
  for (const e of L.extras || []) {
    const g = ICO.clone();
    g.scale(e.r * (e.sx ?? 1), e.r * (e.sy ?? 1), e.r * (e.sz ?? 1));
    g.translate(e.x * bb.max.x, e.y * h, zMin + e.z * len);
    extra.push([g, e.color]);
  }
  if (!extra.length) { body.computeVertexNormals(); return body; }
  const more = paint(extra); more.deleteAttribute('normal');
  const geo = mergeGeometries([body, more], false);
  geo.computeVertexNormals();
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

export function disposeFighter(g) { g.userData.mat.dispose(); g.userData.ink?.material.dispose(); g.userData.collar.material.dispose(); g.userData.collar.geometry.dispose(); }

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
    g.rotation.y = Math.PI / 2 - 0.55;
    const h = g.userData.h;
    thumb.cam.position.set(0.25, h * 0.75 + 0.6, 2.75);
    thumb.cam.lookAt(0, h * 0.42, 0);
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
