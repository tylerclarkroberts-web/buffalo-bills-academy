// Thorax Throwdown's graphics kit: quality tiers (auto-detected, overridable), procedural textures (no image files),
// a soft studio environment for glossy shells, and the post chain (MSAA, bloom, grading, impact frames).
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// ---------------------------------------------------------------- quality
export const TIERS = {
  high: { name: 'high', lines: 1080, dpr: 2, msaa: 4, bloom: 1, shadow: 2048, clearcoat: true, density: 1, octaves: 5 },
  medium: { name: 'medium', lines: 720, dpr: 1.5, msaa: 2, bloom: 0.6, shadow: 1024, clearcoat: false, density: 0.65, octaves: 4 },
  low: { name: 'low', lines: 460, dpr: 1, msaa: 0, bloom: 0, shadow: 0, clearcoat: false, density: 0.35, octaves: 3 },
};
export const QUALITY_KEY = 'tt.quality';
export function qualityPref() {
  try { const v = localStorage.getItem(QUALITY_KEY); return TIERS[v] ? v : 'auto'; } catch { return 'auto'; }
}
export function setQualityPref(v) { try { if (v === 'auto') localStorage.removeItem(QUALITY_KEY); else localStorage.setItem(QUALITY_KEY, v); } catch { /* private mode */ } }
/** The tier to start on: the saved choice, else a guess from the device (phones start on medium, small ones on low). */
export function startTier() {
  const p = qualityPref();
  if (p !== 'auto') return p;
  if (typeof window === 'undefined') return 'medium';
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 8;
  if (!coarse) return cores <= 2 ? 'medium' : 'high';
  return mem <= 3 || cores <= 4 ? 'low' : 'medium';
}
export const lowerTier = (t) => (t === 'high' ? 'medium' : t === 'medium' ? 'low' : null);

// ---------------------------------------------------------------- procedural textures
const TEX = new Map();
function rnd(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function canvasTex(key, size, draw, { srgb = true, repeat = true } = {}) {
  if (TEX.has(key)) return TEX.get(key);
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'); draw(x, size, rnd(key.length * 7919 + size));
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  TEX.set(key, t);
  return t;
}
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
function grain(x, n, r, amt = 18, count = 2600) {
  for (let i = 0; i < count; i++) { const v = (r() - 0.5) * amt; x.fillStyle = v > 0 ? `rgba(255,255,255,${v / 100})` : `rgba(0,0,0,${-v / 100})`; x.fillRect(r() * n, r() * n, 1 + r() * 2, 1 + r() * 2); }
}

/** Tiling surface textures, drawn once per page. */
export function texture(kind) {
  const N = 256;
  switch (kind) {
    case 'hay': return canvasTex('hay', N, (x, n, r) => {
      x.fillStyle = '#e8b93a'; x.fillRect(0, 0, n, n);
      for (let i = 0; i < 900; i++) { const y = r() * n, x0 = r() * n, len = 18 + r() * 50, a = (r() - 0.5) * 0.35; x.strokeStyle = hsl(40 + r() * 14, 70 + r() * 20, 48 + r() * 26, 0.85); x.lineWidth = 1 + r() * 1.6; x.beginPath(); x.moveTo(x0, y); x.lineTo(x0 + Math.cos(a) * len, y + Math.sin(a) * len); x.stroke(); }
      for (let k = -1; k <= 1; k++) { x.save(); x.translate(0, n * 0.5); x.globalAlpha = 1; x.fillStyle = 'rgba(120,70,20,0.35)'; x.fillRect(k * n, -3, n * 3, 6); x.restore(); }
      grain(x, n, r, 12);
    });
    case 'barnwood': return canvasTex('barnwood', N, (x, n, r) => {
      const w = n / 6;
      for (let i = 0; i < 6; i++) {
        x.fillStyle = hsl(4 + r() * 5, 62 + r() * 10, 36 + r() * 6); x.fillRect(i * w, 0, w, n);
        for (let k = 0; k < 26; k++) { x.strokeStyle = `rgba(60,10,5,${0.1 + r() * 0.2})`; x.lineWidth = 1; x.beginPath(); const gx = i * w + r() * w; x.moveTo(gx, 0); x.bezierCurveTo(gx + (r() - 0.5) * 8, n * 0.3, gx + (r() - 0.5) * 8, n * 0.6, gx + (r() - 0.5) * 6, n); x.stroke(); }
        x.fillStyle = 'rgba(30,5,2,0.55)'; x.fillRect(i * w, 0, 2, n);
        x.fillStyle = 'rgba(255,200,180,0.12)'; x.fillRect(i * w + 2, 0, 2, n);
        for (const ny of [n * 0.12, n * 0.62]) { x.fillStyle = 'rgba(40,30,30,0.8)'; x.beginPath(); x.arc(i * w + w / 2, ny, 2.2, 0, 7); x.fill(); }
      }
      grain(x, n, r, 16);
    });
    case 'plank': return canvasTex('plank', N, (x, n, r) => {
      const h = n / 4;
      for (let i = 0; i < 4; i++) {
        x.fillStyle = hsl(26 + r() * 6, 52 + r() * 10, 38 + r() * 8); x.fillRect(0, i * h, n, h);
        for (let k = 0; k < 18; k++) { x.strokeStyle = `rgba(70,35,10,${0.12 + r() * 0.22})`; x.lineWidth = 1 + r(); x.beginPath(); const gy = i * h + r() * h; x.moveTo(0, gy); x.bezierCurveTo(n * 0.3, gy + (r() - 0.5) * 6, n * 0.7, gy + (r() - 0.5) * 6, n, gy); x.stroke(); }
        if (r() > 0.4) { x.strokeStyle = 'rgba(60,30,8,0.45)'; x.lineWidth = 1.5; x.beginPath(); x.ellipse(r() * n, i * h + h / 2, 7, 3, 0, 0, 7); x.stroke(); }
        x.fillStyle = 'rgba(30,14,4,0.6)'; x.fillRect(0, i * h, n, 2);
        x.fillStyle = 'rgba(255,220,170,0.16)'; x.fillRect(0, i * h + 2, n, 2);
        const off = (i % 2) * n * 0.5; x.fillStyle = 'rgba(30,14,4,0.5)'; x.fillRect((off + n * 0.25) % n, i * h, 2, h);
      }
      grain(x, n, r, 14);
    });
    case 'dirt': return canvasTex('dirt', N, (x, n, r) => {
      const g = x.createLinearGradient(0, 0, 0, n); g.addColorStop(0, '#8a5a32'); g.addColorStop(1, '#6a4224'); x.fillStyle = g; x.fillRect(0, 0, n, n);
      for (let i = 0; i < 7; i++) { x.fillStyle = `rgba(${r() > 0.5 ? '40,20,8' : '180,120,70'},${0.08 + r() * 0.1})`; const y = r() * n; x.beginPath(); x.moveTo(0, y); for (let k = 0; k <= 8; k++) x.lineTo((k / 8) * n, y + Math.sin(k * 1.3 + i) * 5 + r() * 4); x.lineTo(n, y + 12); x.lineTo(0, y + 12); x.fill(); }
      for (let i = 0; i < 120; i++) { const px = r() * n, py = r() * n, rr = 1.5 + r() * 4.5; x.fillStyle = hsl(25 + r() * 15, 15 + r() * 20, 30 + r() * 30); x.beginPath(); x.ellipse(px, py, rr, rr * 0.7, r() * 3, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.15)'; x.beginPath(); x.ellipse(px - rr * 0.25, py - rr * 0.3, rr * 0.4, rr * 0.25, 0, 0, 7); x.fill(); }
      for (let i = 0; i < 14; i++) { x.strokeStyle = 'rgba(200,170,120,0.35)'; x.lineWidth = 1; x.beginPath(); let px = r() * n, py = r() * n; x.moveTo(px, py); for (let k = 0; k < 5; k++) { px += (r() - 0.5) * 18; py += r() * 10; x.lineTo(px, py); } x.stroke(); }
      grain(x, n, r, 20);
    });
    case 'grass': return canvasTex('grass', N, (x, n, r) => {
      x.fillStyle = '#5fbf1c'; x.fillRect(0, 0, n, n);
      for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${r() > 0.5 ? '200,255,90' : '30,110,10'},0.12)`; x.beginPath(); x.arc(r() * n, r() * n, 8 + r() * 26, 0, 7); x.fill(); }
      for (let i = 0; i < 2400; i++) { const px = r() * n, py = r() * n, l = 3 + r() * 7; x.strokeStyle = hsl(85 + r() * 25, 60 + r() * 30, 30 + r() * 35, 0.9); x.lineWidth = 1; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 3, py - l); x.stroke(); }
      for (let i = 0; i < 30; i++) { x.fillStyle = r() > 0.5 ? '#fff6a8' : '#ffffff'; x.beginPath(); x.arc(r() * n, r() * n, 1.4, 0, 7); x.fill(); }
    });
    case 'rock': return canvasTex('rock', N, (x, n, r) => {
      x.fillStyle = '#3b2f52'; x.fillRect(0, 0, n, n);
      for (let i = 0; i < 40; i++) { const px = r() * n, py = r() * n, s = 14 + r() * 40; x.fillStyle = hsl(260 + r() * 25, 18 + r() * 15, 18 + r() * 16, 0.9); x.beginPath(); x.moveTo(px, py); for (let k = 1; k < 6; k++) { const a = (k / 6) * 6.28 + r() * 0.5; x.lineTo(px + Math.cos(a) * s * (0.6 + r() * 0.5), py + Math.sin(a) * s * (0.6 + r() * 0.5)); } x.closePath(); x.fill(); x.strokeStyle = 'rgba(10,5,20,0.5)'; x.lineWidth = 1.5; x.stroke(); x.strokeStyle = 'rgba(200,180,255,0.12)'; x.beginPath(); x.moveTo(px - s * 0.4, py - s * 0.5); x.lineTo(px + s * 0.3, py - s * 0.55); x.stroke(); }
      for (let i = 0; i < 18; i++) { x.fillStyle = r() > 0.5 ? 'rgba(80,255,240,0.5)' : 'rgba(255,90,240,0.45)'; x.fillRect(r() * n, r() * n, 2, 2); }
      grain(x, n, r, 18);
    });
    case 'steel': return canvasTex('steel', N, (x, n, r) => {
      x.fillStyle = '#7d7f88'; x.fillRect(0, 0, n, n);
      const s = n / 8;
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const cx = i * s + s / 2, cy = j * s + s / 2, flip = (i + j) % 2; x.save(); x.translate(cx, cy); x.rotate(flip ? 0.6 : -0.6); x.fillStyle = 'rgba(30,30,40,0.35)'; x.fillRect(-s * 0.32, -2.5 + 1, s * 0.64, 5); x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(-s * 0.32, -2.5, s * 0.64, 3); x.restore(); }
      for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(120,70,30,${r() * 0.18})`; x.beginPath(); x.arc(r() * n, r() * n, 4 + r() * 14, 0, 7); x.fill(); }
      grain(x, n, r, 14);
    });
    case 'hazard': return canvasTex('hazard', N, (x, n) => {
      x.fillStyle = '#ffc928'; x.fillRect(0, 0, n, n);
      x.fillStyle = '#18181f'; for (let i = -4; i < 8; i++) { x.beginPath(); x.moveTo(i * n / 4, 0); x.lineTo(i * n / 4 + n / 8, 0); x.lineTo(i * n / 4 + n / 8 + n, n); x.lineTo(i * n / 4 + n, n); x.fill(); }
      x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, 0, n, 6); x.fillRect(0, n - 6, n, 6);
    });
    case 'metal': return canvasTex('metal', 512, (x, n, r) => {
      x.fillStyle = '#5b6078'; x.fillRect(0, 0, n, n);
      // panels of varying size with seams, bolts and a brushed sheen
      const cells = [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.25], [0.5, 0.25, 0.25, 0.25], [0.75, 0.25, 0.25, 0.25], [0, 0.5, 0.25, 0.5], [0.25, 0.5, 0.75, 0.5]];
      for (const [a, b, w, h] of cells) {
        const X = a * n, Y = b * n, W = w * n, H = h * n, l = 36 + r() * 14;
        const g = x.createLinearGradient(X, Y, X + W, Y + H); g.addColorStop(0, hsl(232, 14, l + 6)); g.addColorStop(1, hsl(236, 16, l - 6)); x.fillStyle = g; x.fillRect(X, Y, W, H);
        for (let k = 0; k < 60; k++) { x.fillStyle = `rgba(255,255,255,${r() * 0.05})`; x.fillRect(X, Y + r() * H, W, 1); }
        x.strokeStyle = 'rgba(10,10,25,0.85)'; x.lineWidth = 3; x.strokeRect(X + 1.5, Y + 1.5, W - 3, H - 3);
        x.strokeStyle = 'rgba(210,220,255,0.25)'; x.lineWidth = 1; x.strokeRect(X + 4, Y + 4, W - 8, H - 8);
        for (const [bx, by] of [[X + 10, Y + 10], [X + W - 10, Y + 10], [X + 10, Y + H - 10], [X + W - 10, Y + H - 10]]) { x.fillStyle = '#2a2d3c'; x.beginPath(); x.arc(bx, by, 3.4, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.45)'; x.beginPath(); x.arc(bx - 1, by - 1, 1.3, 0, 7); x.fill(); }
      }
      // a few glowing service slots
      for (let i = 0; i < 5; i++) { const X = r() * n * 0.8 + 20, Y = r() * n * 0.8 + 20; x.fillStyle = 'rgba(20,20,35,0.9)'; x.fillRect(X, Y, 34, 7); x.fillStyle = 'rgba(120,200,255,0.7)'; x.fillRect(X + 3, Y + 2, 28 * r(), 3); }
      grain(x, n, r, 10, 4000);
    });
    case 'leaf': return canvasTex('leaf', N, (x, n, r) => {
      const g = x.createLinearGradient(0, 0, 0, n); g.addColorStop(0, '#3fc23a'); g.addColorStop(0.5, '#2fae34'); g.addColorStop(1, '#1f8f2c'); x.fillStyle = g; x.fillRect(0, 0, n, n);
      x.strokeStyle = 'rgba(210,255,150,0.75)'; x.lineWidth = 4; x.beginPath(); x.moveTo(0, n / 2); x.lineTo(n, n / 2); x.stroke();
      x.lineWidth = 1.8; for (let i = 0; i < 9; i++) { const sx = (i / 9) * n + 8; for (const d of [-1, 1]) { x.beginPath(); x.moveTo(sx, n / 2); x.quadraticCurveTo(sx + 22, n / 2 + d * 40, sx + 40, n / 2 + d * 110); x.stroke(); } }
      for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(${r() > 0.5 ? '255,255,200' : '0,60,0'},${r() * 0.08})`; x.beginPath(); x.arc(r() * n, r() * n, 2 + r() * 6, 0, 7); x.fill(); }
    }, { repeat: false });
    default: return null;
  }
}

/** Soft sprite textures for effects (alpha-only white shapes, tinted by the material). */
export function sprite(kind) {
  const N = 128;
  return canvasTex(`fx-${kind}`, N, (x, n, r) => {
    const c = n / 2;
    if (kind === 'soft') { const g = x.createRadialGradient(c, c, 0, c, c, c); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); }
    else if (kind === 'flare') { const g = x.createRadialGradient(c, c, 0, c, c, c); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,255,255,0.9)'); g.addColorStop(0.3, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); for (const a of [0, Math.PI / 2]) { x.save(); x.translate(c, c); x.rotate(a); const l = x.createLinearGradient(-c, 0, c, 0); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(0.5, 'rgba(255,255,255,0.9)'); l.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = l; x.fillRect(-c, -2, n, 4); x.restore(); } }
    else if (kind === 'spark') { const g = x.createLinearGradient(0, 0, n, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,1)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, c); x.lineTo(n * 0.8, c - 7); x.quadraticCurveTo(n, c, n * 0.8, c + 7); x.closePath(); x.fill(); }
    else if (kind === 'ring') { const g = x.createRadialGradient(c, c, c * 0.55, c, c, c); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.45, 'rgba(255,255,255,1)'); g.addColorStop(0.6, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); }
    else if (kind === 'smoke') { for (let i = 0; i < 14; i++) { const px = c + (r() - 0.5) * n * 0.45, py = c + (r() - 0.5) * n * 0.45, rr = n * (0.16 + r() * 0.18); const g = x.createRadialGradient(px, py, 0, px, py, rr); g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); } }
    else if (kind === 'star4') { x.translate(c, c); x.fillStyle = '#fff'; x.beginPath(); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, rr = k % 2 ? c * 0.12 : c * 0.95; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.fill(); const g = x.createRadialGradient(0, 0, 0, 0, 0, c * 0.5); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-c, -c, n, n); }
    else if (kind === 'burst') { x.translate(c, c); x.fillStyle = '#fff'; x.beginPath(); for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2, rr = k % 2 ? c * (0.3 + r() * 0.1) : c * (0.75 + r() * 0.25); x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.fill(); }
    else if (kind === 'cloud') { for (let i = 0; i < 22; i++) { const px = c + (r() - 0.5) * n * 0.7, py = c + (r() - 0.35) * n * 0.28, rr = n * (0.1 + r() * 0.16); const g = x.createRadialGradient(px, py - rr * 0.3, 0, px, py, rr); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.7, 'rgba(235,242,255,0.7)'); g.addColorStop(1, 'rgba(220,232,255,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); } }
  }, { repeat: false });
}

// ---------------------------------------------------------------- lighting helpers
const ENV = new WeakMap();
/** A soft studio environment (for glossy shells) generated once per renderer. */
export function studioEnv(renderer) {
  if (ENV.has(renderer)) return ENV.get(renderer);
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose(); ENV.set(renderer, env);
  return env;
}

/**
 * Triplanar stage material: world-space top texture on up-facing surfaces, side texture elsewhere, an optional underside
 * texture below `underY`, multiplied by vertex colours (which carry the baked occlusion and trims).
 */
export function triMaterial({ top, side, under = null, topScale = 0.5, sideScale = 0.5, underY = -1, roughness = 0.85, metalness = 0, color = 0xffffff, emissive = 0x000000 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness, color, emissive });
  const U = { tTop: { value: top }, tSide: { value: side }, tUnder: { value: under || side }, uTopS: { value: topScale }, uSideS: { value: sideScale }, uUnderY: { value: underY }, uHasUnder: { value: under ? 1 : 0 } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTWP; varying vec3 vTWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTWP = (modelMatrix * vec4(position, 1.0)).xyz; vTWN = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTWP; varying vec3 vTWN; uniform sampler2D tTop, tSide, tUnder; uniform float uTopS, uSideS, uUnderY, uHasUnder;')
      .replace('#include <map_fragment>', `
        vec3 tn = normalize(vTWN);
        vec2 suv = abs(tn.x) > 0.7 ? vTWP.zy : vTWP.xy;
        vec3 cSide = texture2D(tSide, suv * uSideS).rgb;
        vec3 cTop = texture2D(tTop, vTWP.xz * uTopS).rgb;
        float tw = smoothstep(0.5, 0.8, tn.y);
        vec3 tc = mix(cSide, cTop, tw);
        if (uHasUnder > 0.5) tc = mix(tc, texture2D(tUnder, suv * uSideS).rgb, smoothstep(uUnderY + 0.25, uUnderY - 0.25, vTWP.y) * (1.0 - tw));
        diffuseColor.rgb *= tc;`);
  };
  mat.customProgramCacheKey = () => `tri${under ? 1 : 0}`;
  return mat;
}

// ---------------------------------------------------------------- post
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uImpact: { value: 0 }, uImpactTint: { value: new THREE.Color(1, 0.3, 0.35) },
    uFlash: { value: 0 }, uAberr: { value: 0 }, uVig: { value: 0.32 }, uSat: { value: 1.1 }, uContrast: { value: 1.06 },
    uWarm: { value: new THREE.Vector3(1.03, 1.0, 0.96) }, uCool: { value: new THREE.Vector3(0.96, 0.99, 1.06) }, uGrain: { value: 0.025 }, uAspect: { value: 1.7 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uImpact, uFlash, uAberr, uVig, uSat, uContrast, uGrain, uAspect; uniform vec3 uImpactTint, uWarm, uCool;
    varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5;
      vec3 c;
      if (uAberr > 0.001) { vec2 o = d * uAberr * 0.025; c = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b); }
      else c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, uSat);
      c = (c - 0.5) * uContrast + 0.5;
      c *= mix(uCool, uWarm, smoothstep(0.15, 0.75, l));
      float v = smoothstep(0.85, 0.2, length(d * vec2(uAspect * 0.62, 1.0)));
      c *= mix(1.0 - uVig, 1.0, v);
      c += (h(vUv * 911.0 + fract(uTime)) - 0.5) * uGrain;
      // impact frame: a stark two-tone silhouette of the hit, held for a couple of frames
      if (uImpact > 0.0) { float s = step(0.42, l); vec3 two = mix(vec3(0.02, 0.01, 0.03), mix(vec3(1.0), uImpactTint, 0.25), s); c = mix(c, two, uImpact); }
      c = mix(c, vec3(1.0, 0.98, 0.92), uFlash);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

/** The post chain. `tier` decides MSAA samples and bloom; everything else is one cheap grading pass. */
export class Post {
  constructor(renderer, scene, camera, tier) {
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    this.build(tier);
  }

  build(tier) {
    this.dispose();
    const T = TIERS[tier] || TIERS.medium; this.tier = T;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: T.msaa });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = null;
    if (T.bloom) {
      const b = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4 * T.bloom + 0.15, 0.45, 1.7);
      const set = b.setSize.bind(b), k = T.bloom >= 1 ? 1 : 0.6; b.setSize = (w, h) => set(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)));
      this.composer.addPass(b); this.bloom = b;
    }
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    if (this.size) this.setSize(...this.size);
  }

  get u() { return this.grade.uniforms; }

  setSize(w, h, pr) {
    this.size = [w, h, pr];
    this.composer.setPixelRatio(pr); this.composer.setSize(w, h);
    this.u.uAspect.value = w / Math.max(1, h);
  }

  render(dt) { this.u.uTime.value += dt * 0.016; this.composer.render(); }

  dispose() {
    if (!this.composer) return;
    this.composer.renderTarget1.dispose(); this.composer.renderTarget2.dispose();
    for (const p of this.composer.passes) p.dispose?.();
    this.composer = null;
  }
}
