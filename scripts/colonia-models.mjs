// Bakes Colonia's low-poly .glb models into client/src/colonia/coloniaMeshesData.js, and writes
// client/public/credits/Colonia-Models-LICENSE.txt.
//
// Sources: free CC BY 4.0 (Polyfork) and CC0 1.0 (Kenney) models fetched into cacheDir (outside the git repo),
// plus original models made for Colonia in Blender (client/src/colonia/assets/*.glb, built by scripts/colonia-*.py).
// Unless --no-shade is given, Blender then computes per-vertex ambient occlusion for every mesh
// (scripts/colonia-shade.py); without Blender the bake still succeeds, just without that shading.
//
// Usage:
//   node scripts/colonia-models.mjs [cacheDir] [--no-shade] [--blender <path>]
//
// Only .glb mesh files and Kenney colormap.png textures are fetched into cacheDir (outside the git repo).
// Never fetches or redistributes Polyfork .mjs source files.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import * as THREE from 'three';
import { PNG } from 'pngjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const ARGS = process.argv.slice(2);
const argValue = (name) => (ARGS.includes(name) ? ARGS[ARGS.indexOf(name) + 1] : null);
const CACHE_DIR = path.resolve(ARGS.find((a, i) => !a.startsWith('--') && ARGS[i - 1] !== '--blender') || path.join(os.tmpdir(), 'colonia-glb-cache'));
const SHADE = !ARGS.includes('--no-shade');
const ASSETS_DIR = path.join(ROOT, 'client', 'src', 'colonia', 'assets');
const SHADE_PY = path.join(ROOT, 'scripts', 'colonia-shade.py');
const OUT_JS = path.join(ROOT, 'client', 'src', 'colonia', 'coloniaMeshesData.js');
const OUT_LICENSE = path.join(ROOT, 'client', 'public', 'credits', 'Colonia-Models-LICENSE.txt');

const Q = 16384;
const pf = (id) => `https://polyfork.dev/cdn/${id}.glb`;
const kn = (kit, file) => `https://raw.githubusercontent.com/shorepine/kenney/main/3d/${kit}/${file}`;

// Curated manifest: [sourceType, idOrKit, titleOrFile, opts]
// opts: rotY (rad), rotX, rotZ, maxColors (default 12), cellDiv (optional vertex-cluster grid to reduce tris)
// src 'own' entries name a file in client/src/colonia/assets and one node inside it; every model in that directory
// that is not listed here is baked under its node name. The sibling .json legend (written by the kit) lists each
// role and its colour; that order fixes the colour-slice order in the bake.
// ao: 'none' for models that float or are carried (gear, boats) and so have no ground beneath them.
const MANIFEST = {
  // === Insects & Steeze ===
  bug_ant:        { src: 'pf', id: 'wood-ant-base', title: 'Wood Ant', cellDiv: 48, maxColors: 10 },
  bug_queen:      { src: 'pf', id: 'ant-queen-base', title: 'Ant Queen', cellDiv: 48, maxColors: 10 },
  // Every other kind has an original model (bug_<kind>) in client/src/colonia/assets/bugs-*.glb, baked by node name.
  bug_stag:       { src: 'pf', id: 'stag-beetle-base', title: 'Stag Beetle', cellDiv: 46, maxColors: 10 },
  bug_mantis:     { src: 'pf', id: 'praying-mantis-base', title: 'Praying Mantis', cellDiv: 48, maxColors: 10 },
  bug_skater:     { src: 'pf', id: 'pond-skater-base', title: 'Pond Skater', cellDiv: 54, maxColors: 10 },
  bug_larva:      { src: 'pf', id: 'swallowtail-caterpillar-base', title: 'Swallowtail Caterpillar', cellDiv: 44, maxColors: 10 },
  bug_moth:       { src: 'pf', id: 'honey-moth-base', title: 'Honey Moth', cellDiv: 44, maxColors: 10 },
  bug_lacewing:   { src: 'pf', id: 'butterfly-base', title: 'Butterfly', cellDiv: 44, maxColors: 12 },
  bug_snail:      { src: 'pf', id: 'snail-base', title: 'Snail', cellDiv: 44, maxColors: 10 },
  char_steeze:    { src: 'kn', kit: 'mini-characters', file: 'character-male-a.glb', maxColors: 12 },
  golf_club:      { src: 'kn', kit: 'minigolf', file: 'club-blue.glb', maxColors: 8 },

  // === Unit Weapons, Gear & Naval Hulls ===
  // Original models: scripts/colonia-gear.py -> client/src/colonia/assets/gear.glb (gear_*, boat_*), baked by node name.

  // === Mounds, Flora, Resources, Ruins & Buildings ===
  // Original models: scripts/colonia-terrain.py, colonia-mounds-{a,b}.py, colonia-buildings.py and colonia-props.py
  // -> client/src/colonia/assets/{terrain,mounds-a,mounds-b,buildings,props}.glb, baked by node name.
  // The third-party entries left below are drawn only by Throwdown's stages (client/src/throwdown/stages3d.js).
  mound_termite:       { src: 'pf', id: 'termite-mound-9bc94b', title: 'Termite Mound', maxColors: 8 },
  mound_beehive:       { src: 'pf', id: 'beehive-2e70bf', title: 'Beehive', maxColors: 8 },
  prop_mushroom_clust: { src: 'pf', id: 'mushroom-cluster-18dc1d', title: 'Mushroom Cluster', maxColors: 10 },
  prop_crystal_col:    { src: 'pf', id: 'lair-crystal-column-877d1a', title: 'Glowing Crystal Cluster', maxColors: 10 },
  bldg_headframe:      { src: 'pf', id: 'mine-headframe-735cf4', title: 'Mine Headframe', maxColors: 10 },
  bldg_mill:           { src: 'kn', kit: 'hexagon', file: 'building-mill.glb', maxColors: 12 },
};

// Every model in client/src/colonia/assets/*.glb that the manifest does not name is baked under its node name
for (const file of fs.readdirSync(ASSETS_DIR).filter((f) => f.endsWith('.glb')).sort()) {
  const legends = JSON.parse(fs.readFileSync(path.join(ASSETS_DIR, file.replace(/\.glb$/, '.json')), 'utf8'));
  for (const node of Object.keys(legends)) {
    if (MANIFEST[node]) continue;
    MANIFEST[node] = { src: 'own', file, node };
  }
}

fs.mkdirSync(CACHE_DIR, { recursive: true });

async function cachedFetch(url, relPath) {
  const dst = path.join(CACHE_DIR, relPath);
  if (fs.existsSync(dst)) return fs.readFileSync(dst);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status} fetching ${url}`);
  const buf = Buffer.from(await r.arrayBuffer());
  fs.writeFileSync(dst, buf);
  return buf;
}

function parseGlb(buf) {
  if (buf.toString('utf8', 0, 4) !== 'glTF') throw new Error('Invalid GLB magic');
  const totalLen = buf.readUInt32LE(8);
  let off = 12;
  let json = null;
  let bin = Buffer.alloc(0);
  while (off < totalLen) {
    const chunkLen = buf.readUInt32LE(off);
    const chunkType = buf.readUInt32LE(off + 4);
    const data = buf.subarray(off + 8, off + 8 + chunkLen);
    if (chunkType === 0x4E4F534A) json = JSON.parse(data.toString('utf8'));
    else if (chunkType === 0x004E4942) bin = data;
    off += 8 + chunkLen;
  }
  return { json, bin };
}

function readAccessor(json, bin, idx) {
  const acc = json.accessors[idx];
  const bv = json.bufferViews[acc.bufferView];
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[acc.type];
  const compSize = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[acc.componentType];
  const stride = bv.byteStride || comps * compSize;
  const base = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  // Normalized integers become fractions, which an integer array would truncate to zero
  const out = (acc.componentType === 5123 || acc.componentType === 5125) && !acc.normalized
    ? new Uint32Array(acc.count * comps)
    : new Float32Array(acc.count * comps);
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  for (let i = 0; i < acc.count; i++) {
    const o = base + i * stride;
    for (let c = 0; c < comps; c++) {
      const p = o + c * compSize;
      let val = 0;
      if (acc.componentType === 5126) val = dv.getFloat32(p, true);
      else if (acc.componentType === 5123) val = dv.getUint16(p, true);
      else if (acc.componentType === 5125) val = dv.getUint32(p, true);
      else if (acc.componentType === 5121) val = dv.getUint8(p);
      else if (acc.componentType === 5122) val = dv.getInt16(p, true);
      else if (acc.componentType === 5120) val = dv.getInt8(p);
      if (acc.normalized && acc.componentType === 5121) val /= 255;
      if (acc.normalized && acc.componentType === 5123) val /= 65535;
      out[i * comps + c] = val;
    }
  }
  return { data: out, comps, count: acc.count };
}

function samplePng(png, u, v) {
  const cu = Math.max(0, Math.min(1, u));
  const cv = Math.max(0, Math.min(1, v));
  const x = Math.round(cu * (png.width - 1));
  const y = Math.round(cv * (png.height - 1));
  const idx = (y * png.width + x) * 4;
  return (png.data[idx] << 16) | (png.data[idx + 1] << 8) | png.data[idx + 2];
}

const tmpColor = new THREE.Color();
function linToSrgbHex(r, g, b) {
  tmpColor.setRGB(Math.max(0, Math.min(1, r)), Math.max(0, Math.min(1, g)), Math.max(0, Math.min(1, b)), THREE.LinearSRGBColorSpace);
  return tmpColor.getHex();
}

function extractTriangles(glbBuf, colormapPng, entryOpts) {
  const { json, bin } = parseGlb(glbBuf);
  const tris = []; // { p: [[x,y,z],[x,y,z],[x,y,z]], hex }

  function visitNode(nodeIdx, parentMat) {
    const n = json.nodes[nodeIdx];
    const local = new THREE.Matrix4();
    if (n.matrix) {
      local.fromArray(n.matrix);
    } else if (n.translation || n.rotation || n.scale) {
      const pos = new THREE.Vector3(...(n.translation || [0, 0, 0]));
      const quat = new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1]));
      const sc = new THREE.Vector3(...(n.scale || [1, 1, 1]));
      local.compose(pos, quat, sc);
    }
    const worldMat = n.skin !== undefined ? parentMat.clone() : parentMat.clone().multiply(local);

    if (n.mesh !== undefined) {
      const mesh = json.meshes[n.mesh];
      for (const prim of mesh.primitives) {
        if ((prim.mode ?? 4) !== 4) continue;
        const posAcc = readAccessor(json, bin, prim.attributes.POSITION);
        const colAcc = prim.attributes.COLOR_0 !== undefined ? readAccessor(json, bin, prim.attributes.COLOR_0) : null;
        const uvAcc = prim.attributes.TEXCOORD_0 !== undefined ? readAccessor(json, bin, prim.attributes.TEXCOORD_0) : null;
        const idxAcc = prim.indices !== undefined ? readAccessor(json, bin, prim.indices) : null;
        const mat = prim.material !== undefined ? json.materials?.[prim.material] : null;
        const baseFactor = mat?.pbrMetallicRoughness?.baseColorFactor;
        const fallbackHex = baseFactor ? linToSrgbHex(baseFactor[0], baseFactor[1], baseFactor[2]) : 0xcccccc;

        const verts = [];
        const v3 = new THREE.Vector3();
        for (let i = 0; i < posAcc.count; i++) {
          v3.set(posAcc.data[i * 3], posAcc.data[i * 3 + 1], posAcc.data[i * 3 + 2]).applyMatrix4(worldMat);
          verts.push([v3.x, v3.y, v3.z]);
        }

        const vertHex = (vi) => {
          if (colAcc) {
            const c = colAcc.comps;
            return linToSrgbHex(colAcc.data[vi * c], colAcc.data[vi * c + 1], colAcc.data[vi * c + 2]);
          }
          if (uvAcc && colormapPng) {
            return samplePng(colormapPng, uvAcc.data[vi * 2], uvAcc.data[vi * 2 + 1]);
          }
          return fallbackHex;
        };

        const triCount = idxAcc ? idxAcc.count / 3 : posAcc.count / 3;
        for (let t = 0; t < triCount; t++) {
          const i0 = idxAcc ? idxAcc.data[t * 3] : t * 3;
          const i1 = idxAcc ? idxAcc.data[t * 3 + 1] : t * 3 + 1;
          const i2 = idxAcc ? idxAcc.data[t * 3 + 2] : t * 3 + 2;
          let hex = fallbackHex;
          if (colAcc) {
            const c = colAcc.comps;
            const r = (colAcc.data[i0 * c] + colAcc.data[i1 * c] + colAcc.data[i2 * c]) / 3;
            const g = (colAcc.data[i0 * c + 1] + colAcc.data[i1 * c + 1] + colAcc.data[i2 * c + 1]) / 3;
            const b = (colAcc.data[i0 * c + 2] + colAcc.data[i1 * c + 2] + colAcc.data[i2 * c + 2]) / 3;
            hex = linToSrgbHex(r, g, b);
          } else if (uvAcc && colormapPng) {
            const u = (uvAcc.data[i0 * 2] + uvAcc.data[i1 * 2] + uvAcc.data[i2 * 2]) / 3;
            const v = (uvAcc.data[i0 * 2 + 1] + uvAcc.data[i1 * 2 + 1] + uvAcc.data[i2 * 2 + 1]) / 3;
            hex = samplePng(colormapPng, u, v);
          } else {
            hex = vertHex(i0);
          }
          tris.push({ p: [verts[i0], verts[i1], verts[i2]], hex });
        }
      }
    }

    for (const child of n.children || []) visitNode(child, worldMat);
  }

  const rootNodes = json.scenes?.[json.scene ?? 0]?.nodes || [0];
  const ident = new THREE.Matrix4();
  if (entryOpts?.node) {
    const idx = json.nodes.findIndex((n) => n.name === entryOpts.node);
    if (idx < 0) throw new Error(`no node named ${entryOpts.node} in the .glb`);
    visitNode(idx, ident);
  } else {
    for (const rn of rootNodes) visitNode(rn, ident);
  }

  // Optional rotation alignment before normalizing bounds
  const { rotX = 0, rotY = 0, rotZ = 0 } = entryOpts || {};
  if (rotX || rotY || rotZ) {
    const eul = new THREE.Euler(rotX, rotY, rotZ);
    const v3 = new THREE.Vector3();
    for (const tr of tris) {
      for (const pt of tr.p) {
        v3.set(pt[0], pt[1], pt[2]).applyEuler(eul);
        pt[0] = v3.x; pt[1] = v3.y; pt[2] = v3.z;
      }
    }
  }

  return tris;
}

function quantizeColors(tris, maxColors = 12) {
  const uniq = new Set(tris.map((t) => t.hex));
  if (uniq.size <= maxColors) return tris;

  const toRgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  const freq = new Map();
  for (const t of tris) freq.set(t.hex, (freq.get(t.hex) || 0) + 1);
  const sorted = [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([h]) => toRgb(h));

  // Farthest-point seeding starting from most common color
  const centroids = [sorted[0]];
  while (centroids.length < maxColors && centroids.length < sorted.length) {
    let bestC = null, bestD = -1;
    for (const c of sorted) {
      let minD = Infinity;
      for (const s of centroids) {
        const d = (c[0] - s[0]) ** 2 + (c[1] - s[1]) ** 2 + (c[2] - s[2]) ** 2;
        if (d < minD) minD = d;
      }
      if (minD > bestD) { bestD = minD; bestC = c; }
    }
    if (!bestC) break;
    centroids.push(bestC);
  }

  // 4 k-means refinement iterations weighted by triangle count
  for (let it = 0; it < 4; it++) {
    const sums = centroids.map(() => [0, 0, 0, 0]);
    for (const [hex, cnt] of freq) {
      const c = toRgb(hex);
      let bi = 0, bd = Infinity;
      for (let k = 0; k < centroids.length; k++) {
        const s = centroids[k];
        const d = (c[0] - s[0]) ** 2 + (c[1] - s[1]) ** 2 + (c[2] - s[2]) ** 2;
        if (d < bd) { bd = d; bi = k; }
      }
      sums[bi][0] += c[0] * cnt;
      sums[bi][1] += c[1] * cnt;
      sums[bi][2] += c[2] * cnt;
      sums[bi][3] += cnt;
    }
    for (let k = 0; k < centroids.length; k++) {
      if (sums[k][3] > 0) {
        centroids[k] = [sums[k][0] / sums[k][3], sums[k][1] / sums[k][3], sums[k][2] / sums[k][3]];
      }
    }
  }

  const palette = centroids.map(([r, g, b]) => (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b));
  const remap = new Map();
  for (const hex of freq.keys()) {
    const c = toRgb(hex);
    let bi = 0, bd = Infinity;
    for (let k = 0; k < centroids.length; k++) {
      const s = centroids[k];
      const d = (c[0] - s[0]) ** 2 + (c[1] - s[1]) ** 2 + (c[2] - s[2]) ** 2;
      if (d < bd) { bd = d; bi = k; }
    }
    remap.set(hex, palette[bi]);
  }
  return tris.map((t) => ({ p: t.p, hex: remap.get(t.hex) }));
}

function normalizeAndPack(rawTris, opts, legend = null) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const t of rawTris) {
    for (const [x, y, z] of t.p) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
  }
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const span = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1e-6);
  const box = [
    +((maxX - minX) / span).toFixed(4),
    +((maxY - minY) / span).toFixed(4),
    +((maxZ - minZ) / span).toFixed(4),
  ];

  // Center X/Z at 0, ground Y at 0, fit max dimension into [-0.5..+0.5] / [0..1]
  let tris = rawTris.map((t) => ({
    hex: t.hex,
    role: t.role,
    p: t.p.map(([x, y, z]) => [(x - cx) / span, (y - minY) / span, (z - cz) / span]),
  }));

  // Own models already have one colour per role, and the legend fixes how many slices they get
  if (!legend) tris = quantizeColors(tris, opts.maxColors || 12);

  // Weld vertices (optionally with cell clustering to keep high-tri meshes compact)
  const grid = opts.cellDiv || Q;
  const quantKey = ([x, y, z]) => `${Math.round(x * grid)},${Math.round(y * grid)},${Math.round(z * grid)}`;

  // Precompute grid cell centroids when cellDiv is used so vertices snap smoothly without jagged artifacts
  const cellSum = new Map();
  if (opts.cellDiv) {
    for (const t of tris) {
      for (const pt of t.p) {
        const k = quantKey(pt);
        let s = cellSum.get(k);
        if (!s) { s = [0, 0, 0, 0]; cellSum.set(k, s); }
        s[0] += pt[0]; s[1] += pt[1]; s[2] += pt[2]; s[3] += 1;
      }
    }
  }

  // Slices follow the legend's role order for own models, first appearance otherwise
  const byHex = new Map();
  if (legend) {
    legend.roles.forEach((role, i) => {
      const hex = parseInt(legend.hex[i].slice(1), 16);
      const groupTris = tris.filter((t) => t.hex === hex);
      if (groupTris.length) byHex.set(hex, { role, tris: groupTris });
    });
  } else {
    for (const t of tris) {
      if (!byHex.has(t.hex)) byHex.set(t.hex, []);
      byHex.get(t.hex).push(t);
    }
  }

  const vertMap = new Map();
  const pos = [];
  const idx = [];
  const m = [];
  const roles = [];

  for (const [hex, group] of byHex) {
    const groupTris = legend ? group.tris : group;
    let kept = 0;
    for (const t of groupTris) {
      const ix = t.p.map((pt) => {
        const k = quantKey(pt);
        if (!vertMap.has(k)) {
          const v = opts.cellDiv
            ? cellSum.get(k).slice(0, 3).map((s) => Math.round((s / cellSum.get(k)[3]) * Q))
            : pt.map((c) => Math.round(c * Q));
          vertMap.set(k, pos.length / 3);
          pos.push(v[0], v[1], v[2]);
        }
        return vertMap.get(k);
      });
      if (ix[0] === ix[1] || ix[1] === ix[2] || ix[0] === ix[2]) continue;
      // Drop zero-area sliver triangles
      const ax = pos[ix[0] * 3], ay = pos[ix[0] * 3 + 1], az = pos[ix[0] * 3 + 2];
      const bx = pos[ix[1] * 3] - ax, by = pos[ix[1] * 3 + 1] - ay, bz = pos[ix[1] * 3 + 2] - az;
      const cxV = pos[ix[2] * 3] - ax, cyV = pos[ix[2] * 3 + 1] - ay, czV = pos[ix[2] * 3 + 2] - az;
      const cross = (by * czV - bz * cyV) ** 2 + (bz * cxV - bx * czV) ** 2 + (bx * cyV - by * cxV) ** 2;
      if (cross < 1e-4) continue;
      idx.push(ix[0], ix[1], ix[2]);
      kept++;
    }
    if (kept > 0) {
      m.push([hex, kept]);
      if (legend) roles.push(group.role);
    }
  }

  if (pos.length / 3 > 65535 || pos.some((x) => Math.abs(x) > 32767)) {
    throw new Error(`Mesh exceeds 16-bit packing limits (verts=${pos.length / 3})`);
  }
  const b64 = (arr) => Buffer.from(arr.buffer).toString('base64');
  const posArr = Int16Array.from(pos);
  const idxArr = Uint16Array.from(idx);
  // Small meshes index with one byte per corner; the game reads w to pick the array type
  const narrow = posArr.length / 3 <= 256;
  let marks;
  if (legend?.marks) {
    marks = Object.fromEntries(Object.entries(legend.marks).map(([name, mk]) => [name, Array.isArray(mk)
      ? [(mk[0] - cx) / span, (mk[1] - minY) / span, (mk[2] - cz) / span].map((v) => +v.toFixed(4))
      : +(mk / span).toFixed(4)]));
  }
  return {
    box,
    m,
    roles,
    marks,
    w: narrow ? 1 : 2,
    v: b64(posArr),
    i: b64(narrow ? Uint8Array.from(idxArr) : idxArr),
    pos: posArr,
    idx: idxArr,
    trisOut: idx.length / 3,
    vertsOut: pos.length / 3,
  };
}

const hexRgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];

// Match every triangle of an own model to the legend role whose colour it carries
function applyRoles(tris, legend, label) {
  const roles = legend.roles.map((role, i) => ({ role, rgb: hexRgb(parseInt(legend.hex[i].slice(1), 16)) }));
  for (let i = 0; i < roles.length; i++) {
    for (let j = 0; j < i; j++) {
      if (roles[i].rgb.every((c, k) => Math.abs(c - roles[j].rgb[k]) <= 2)) {
        throw new Error(`${label}: roles ${roles[j].role} and ${roles[i].role} are too close in colour to tell apart; give each role its own`);
      }
    }
  }
  for (const t of tris) {
    const rgb = hexRgb(t.hex);
    const hit = roles.find((r) => r.rgb.every((c, k) => Math.abs(c - rgb[k]) <= 2));
    if (!hit) throw new Error(`${label}: a triangle has colour #${t.hex.toString(16).padStart(6, '0')}, which is not one of the legend's roles`);
    t.role = hit.role;
  }
}

function findBlender() {
  const candidates = [argValue('--blender'), process.env.BLENDER];
  if (process.platform === 'win32') {
    const base = 'C:\\Program Files\\Blender Foundation';
    if (fs.existsSync(base)) {
      const versions = fs.readdirSync(base).filter((d) => /^Blender\b/i.test(d)).sort().reverse();
      for (const v of versions) candidates.push(path.join(base, v, 'blender.exe'));
    }
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Blender.app/Contents/MacOS/Blender');
  }
  return candidates.find((c) => c && fs.existsSync(c)) || 'blender';
}

// One Blender run shades every packed mesh: ambient occlusion per vertex, one byte each
function shadeWithBlender(packedAll) {
  const blender = findBlender();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'colonia-shade-'));
  const job = path.join(dir, 'job.bin');
  const result = path.join(dir, 'out.bin');
  try {
    const header = { models: [] };
    const chunks = [];
    let offset = 0;
    for (const [key, p] of Object.entries(packedAll)) {
      const verts = Float32Array.from(p.pos, (v) => v / Q);
      const tris = Uint32Array.from(p.idx);
      header.models.push({
        name: key,
        verts: [offset, verts.length / 3],
        tris: [offset + verts.byteLength, tris.length / 3],
        ground: p.ground,
      });
      chunks.push(Buffer.from(verts.buffer), Buffer.from(tris.buffer));
      offset += verts.byteLength + tris.byteLength;
    }
    const head = Buffer.from(JSON.stringify(header), 'utf8');
    const headLen = Buffer.alloc(4);
    headLen.writeUInt32LE(head.length, 0);
    fs.writeFileSync(job, Buffer.concat([headLen, head, ...chunks]));

    const r = spawnSync(blender, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', SHADE_PY, '--', job, result], {
      encoding: 'utf8',
      timeout: 900000,
      maxBuffer: 64 * 1024 * 1024,
    });
    if (r.error?.code === 'ENOENT') {
      console.warn(`\nNo Blender at ${blender}: baking without ambient occlusion (pass --blender <path> or set BLENDER).`);
      return {};
    }
    if (r.error) throw r.error;
    if (r.status !== 0) throw new Error(`Blender shading failed (exit ${r.status}):\n${(r.stderr || r.stdout || '').slice(-2000)}`);

    const data = fs.readFileSync(result);
    const size = data.readUInt32LE(0);
    const body = data.subarray(4 + size);
    const ao = {};
    for (const m of JSON.parse(data.toString('utf8', 4, 4 + size)).models) {
      ao[m.name] = body.subarray(m.ao[0], m.ao[0] + m.ao[1]).toString('base64');
    }
    return ao;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const out = {};
const packedAll = {};
const kenneyMaps = new Map();
const pfCredits = [];
const knCredits = new Map();
const ownCredits = new Map();

for (const [key, entry] of Object.entries(MANIFEST)) {
  let glbBuf;
  let png = null;
  let legend = null;
  if (entry.src === 'own') {
    glbBuf = fs.readFileSync(path.join(ASSETS_DIR, entry.file));
    const legends = JSON.parse(fs.readFileSync(path.join(ASSETS_DIR, entry.file.replace(/\.glb$/, '.json')), 'utf8'));
    legend = legends[entry.node];
    if (!legend) throw new Error(`${entry.file}: the legend has no model named ${entry.node}`);
    if (!ownCredits.has(entry.file)) ownCredits.set(entry.file, []);
    ownCredits.get(entry.file).push(entry.node);
  } else if (entry.src === 'pf') {
    glbBuf = await cachedFetch(pf(entry.id), path.join('pf', `${entry.id}.glb`));
    pfCredits.push(entry);
  } else {
    if (!entry.noTex) {
      if (!kenneyMaps.has(entry.kit)) {
        const pngBuf = await cachedFetch(kn(entry.kit, 'Textures/colormap.png'), path.join('kn', entry.kit, 'colormap.png'));
        kenneyMaps.set(entry.kit, PNG.sync.read(pngBuf));
      }
      png = kenneyMaps.get(entry.kit);
    }
    glbBuf = await cachedFetch(kn(entry.kit, entry.file), path.join('kn', entry.kit, entry.file));
    if (!knCredits.has(entry.kit)) knCredits.set(entry.kit, []);
    knCredits.get(entry.kit).push(entry.file);
  }

  const rawTris = extractTriangles(glbBuf, png, entry);
  if (legend) applyRoles(rawTris, legend, `${entry.file}:${entry.node}`);
  const packed = normalizeAndPack(rawTris, entry, legend);
  packed.ground = entry.ao === 'none' || legend?.ground === false ? null : 0;
  packedAll[key] = packed;
  out[key] = { box: packed.box, m: packed.m, v: packed.v, i: packed.i };
  if (packed.roles.length) out[key].r = packed.roles;
  if (packed.marks) out[key].k = packed.marks;
  if (packed.w === 1) out[key].w = 1;
  const kb = ((packed.v.length + packed.i.length) / 1024).toFixed(1);
  console.log(`${key.padEnd(20)} box=[${packed.box.join(',')}] tris=${String(rawTris.length).padStart(4)}->${String(packed.trisOut).padStart(4)} cols=${String(packed.m.length).padStart(2)} ${kb}KB`);
}

if (SHADE) {
  const t0 = Date.now();
  const ao = shadeWithBlender(packedAll);
  for (const [key, bytes] of Object.entries(ao)) out[key].a = bytes;
  console.log(`Shaded ${Object.keys(ao).length} meshes with Blender in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

fs.mkdirSync(path.dirname(OUT_JS), { recursive: true });
fs.writeFileSync(OUT_JS, `// Generated by scripts/colonia-models.mjs from CC BY 4.0 (Polyfork), CC0 1.0 (Kenney) and original Colonia .glb models.
// Credits: client/public/credits/Colonia-Models-LICENSE.txt
// Do not edit by hand. Each mesh is normalized so max(dx, dy, dz) === 1, minY === 0, X/Z centered at 0.
// m: colour slices [hex, triangle count]; r: their role names (own models only);
// w: 1 when i holds one-byte indices; k: named anchors and sizes in normalized units (own models only);
// a: ambient occlusion per vertex, 0 (open sky) to 255 (fully enclosed).
export const COLONIA_Q = ${Q};
export const COLONIA_MESHES = {
${Object.entries(out).map(([key, e]) => {
  const fields = [`box: ${JSON.stringify(e.box)}`, `m: ${JSON.stringify(e.m)}`, `v: '${e.v}'`, `i: '${e.i}'`];
  if (e.r) fields.push(`r: ${JSON.stringify(e.r)}`);
  if (e.k) fields.push(`k: ${JSON.stringify(e.k)}`);
  if (e.w) fields.push(`w: ${e.w}`);
  if (e.a) fields.push(`a: '${e.a}'`);
  return `  ${JSON.stringify(key)}: { ${fields.join(', ')} },`;
}).join('\n')}
};
`);

fs.mkdirSync(path.dirname(OUT_LICENSE), { recursive: true });
const creditLines = [
  'Colonia 3D low-poly models (client/src/colonia/coloniaMeshesData.js) are baked by scripts/colonia-models.mjs',
  'from two free 3D asset libraries and from original models made for Colonia in Blender. Every mesh was',
  'normalized, rescaled, vertex-clustered where needed, recolored to match Colonia species/colony palettes,',
  'shaded with Blender-baked ambient occlusion, and packed into vertex-colored geometry.',
  '',
  '=== 1. Polyfork 3D Models (CC BY 4.0) ===',
  'License: Creative Commons Attribution 4.0 International (https://creativecommons.org/licenses/by/4.0/)',
  'Attribution required for each Polyfork asset listed below (only .glb mesh files used; no Polyfork .mjs files):',
  '',
  ...pfCredits.map((c) => `- "${c.title}" by Polyfork (https://polyfork.dev/asset/${c.id}), CC BY 4.0 — rescaled, recolored, and baked`),
  '',
  '=== 2. Kenney 3D Starter Kits (CC0 1.0 Universal) ===',
  'Created/distributed by Kenney (https://www.kenney.nl)',
  'License: Creative Commons Zero v1.0 Universal (https://creativecommons.org/publicdomain/zero/1.0/)',
  'Kits and models used (rescaled, recolored, and baked):',
  '',
  ...[...knCredits.entries()].map(([kit, files]) => `- 3d/${kit}: ${files.join(', ')}`),
  '',
  ...(ownCredits.size ? [
    '=== 3. Original models made for Colonia ===',
    'Modeled for this project in Blender with scripts/colonia_kit.py and the scripts/colonia-*.py beside it,',
    'shaded by scripts/colonia-shade.py, and part of this repository:',
    '',
    ...[...ownCredits.entries()].map(([file, nodes]) => `- client/src/colonia/assets/${file}: ${nodes.join(', ')}`),
    '',
  ] : []),
];
fs.writeFileSync(OUT_LICENSE, creditLines.join('\n'));

const sizeKB = (fs.statSync(OUT_JS).size / 1024).toFixed(1);
console.log(`\nWrote ${OUT_JS} (${sizeKB} KB)`);
console.log(`Wrote ${OUT_LICENSE}`);
