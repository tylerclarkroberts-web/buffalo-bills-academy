// Bakes free low-poly CC BY 4.0 (Polyfork) and CC0 1.0 (Kenney) .glb assets into
// client/src/colonia/coloniaMeshesData.js, and writes client/public/credits/Colonia-Models-LICENSE.txt.
//
// Usage:
//   node scripts/colonia-models.mjs [cacheDir]
//
// Only .glb mesh files and Kenney colormap.png textures are fetched into cacheDir (outside the git repo).
// Never fetches or redistributes Polyfork .mjs source files.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import * as THREE from 'three';
import { PNG } from 'pngjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const CACHE_DIR = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'colonia-glb-cache'));
const OUT_JS = path.join(ROOT, 'client', 'src', 'colonia', 'coloniaMeshesData.js');
const OUT_LICENSE = path.join(ROOT, 'client', 'public', 'credits', 'Colonia-Models-LICENSE.txt');

const Q = 16384;
const pf = (id) => `https://polyfork.dev/cdn/${id}.glb`;
const kn = (kit, file) => `https://raw.githubusercontent.com/shorepine/kenney/main/3d/${kit}/${file}`;

// Curated manifest: [sourceType, idOrKit, titleOrFile, opts]
// opts: rotY (rad), rotX, rotZ, maxColors (default 12), cellDiv (optional vertex-cluster grid to reduce tris)
const MANIFEST = {
  // === Insects & Steeze ===
  bug_ant:        { src: 'pf', id: 'wood-ant-base', title: 'Wood Ant', cellDiv: 48, maxColors: 10 },
  bug_queen:      { src: 'pf', id: 'ant-queen-base', title: 'Ant Queen', cellDiv: 48, maxColors: 10 },
  bug_bee:        { src: 'pf', id: 'honeybee-base', title: 'Honeybee', cellDiv: 44, maxColors: 10 },
  bug_stag:       { src: 'pf', id: 'stag-beetle-base', title: 'Stag Beetle', cellDiv: 46, maxColors: 10 },
  bug_ladybird:   { src: 'pf', id: 'seven-spot-ladybird-base', title: 'Seven-Spot Ladybird', cellDiv: 44, maxColors: 10 },
  bug_firefly:    { src: 'pf', id: 'firefly-base', title: 'Firefly', cellDiv: 44, maxColors: 10 },
  bug_woodlouse:  { src: 'pf', id: 'pill-woodlouse-base', title: 'Pill Woodlouse', cellDiv: 44, maxColors: 10 },
  bug_mantis:     { src: 'pf', id: 'praying-mantis-base', title: 'Praying Mantis', cellDiv: 48, maxColors: 10 },
  bug_hopper:     { src: 'pf', id: 'meadow-grasshopper-base', title: 'Meadow Grasshopper', cellDiv: 46, maxColors: 10 },
  bug_skater:     { src: 'pf', id: 'pond-skater-base', title: 'Pond Skater', cellDiv: 54, maxColors: 10 },
  bug_larva:      { src: 'pf', id: 'swallowtail-caterpillar-base', title: 'Swallowtail Caterpillar', cellDiv: 44, maxColors: 10 },
  bug_moth:       { src: 'pf', id: 'honey-moth-base', title: 'Honey Moth', cellDiv: 44, maxColors: 10 },
  bug_lacewing:   { src: 'pf', id: 'butterfly-base', title: 'Butterfly', cellDiv: 44, maxColors: 12 },
  bug_snail:      { src: 'pf', id: 'snail-base', title: 'Snail', cellDiv: 44, maxColors: 10 },
  bug_aphid:      { src: 'pf', id: 'green-aphid-base', title: 'Green Aphid', cellDiv: 42, maxColors: 10 },
  char_steeze:    { src: 'kn', kit: 'mini-characters', file: 'character-male-a.glb', maxColors: 12 },
  golf_club:      { src: 'kn', kit: 'minigolf', file: 'club-blue.glb', maxColors: 8 },

  // === Unit Weapons, Gear & Naval Hulls ===
  gear_sword:     { src: 'pf', id: 'arming-sword-401972', title: 'Arming Sword', maxColors: 8 },
  gear_spear:     { src: 'pf', id: 'yari-spear-e72c1f', title: 'Yari Spear', rotY: Math.PI / 2, maxColors: 8 },
  gear_halberd:   { src: 'pf', id: 'ji-halberd-1257ef', title: 'Ji Halberd', maxColors: 8 },
  gear_shield:    { src: 'pf', id: 'heater-shield-c51b76', title: 'Heater Shield', maxColors: 8 },
  gear_mortar:    { src: 'pf', id: 'infantry-mortar-5b6799', title: 'Infantry Mortar', maxColors: 8 },
  gear_pickaxe:   { src: 'pf', id: 'mining-pickaxe-90bdf6', title: 'Mining Pickaxe', maxColors: 8 },
  gear_staff:     { src: 'pf', id: 'living-wood-druid-staff-fd83c1', title: 'Living-Wood Druid Staff', maxColors: 10 },
  gear_lantern:   { src: 'pf', id: 'miner-lantern-c13511', title: 'Miner Lantern', maxColors: 10 },
  gear_banner:    { src: 'pf', id: 'nobori-banner-ae4d88', title: 'Nobori Banner', maxColors: 8 },
  boat_raft:      { src: 'kn', kit: 'pirate', file: 'boat-row-small.glb', maxColors: 8 },
  boat_warship:   { src: 'kn', kit: 'pirate', file: 'boat-row-large.glb', maxColors: 10 },
  gear_cannon:    { src: 'kn', kit: 'pirate', file: 'cannon.glb', maxColors: 8 },

  // === Mounds, Flora, Resources, Ruins & Buildings ===
  mound_termite:       { src: 'pf', id: 'termite-mound-9bc94b', title: 'Termite Mound', maxColors: 8 },
  mound_brood:         { src: 'pf', id: 'brood-nest-1d3e6b', title: 'Brood Nest', maxColors: 10 },
  mound_cocoon:        { src: 'pf', id: 'ant-pupa-cocoon-3e6ebd', title: 'Ant Pupa Cocoon', maxColors: 8 },
  mound_wasp:          { src: 'pf', id: 'wasp-paper-nest-68a6c0', title: 'Wasp Paper Nest', cellDiv: 40, maxColors: 10 },
  mound_beehive:       { src: 'pf', id: 'beehive-2e70bf', title: 'Beehive', maxColors: 8 },
  bldg_mushroom_hut:   { src: 'pf', id: 'mushroom-cottage-1135d1', title: 'Mushroom Cottage', maxColors: 12 },
  prop_mushroom_glow:  { src: 'pf', id: 'glowing-bonnet-mushroom-13f518', title: 'Glowing Bonnet Mushroom', maxColors: 10 },
  prop_mushroom_clust: { src: 'pf', id: 'mushroom-cluster-18dc1d', title: 'Mushroom Cluster', maxColors: 10 },
  prop_crystal:        { src: 'pf', id: 'crystal-cluster-624138', title: 'Crystal Cluster', maxColors: 8 },
  prop_crystal_col:    { src: 'pf', id: 'lair-crystal-column-877d1a', title: 'Glowing Crystal Cluster', maxColors: 10 },
  bldg_headframe:      { src: 'pf', id: 'mine-headframe-735cf4', title: 'Mine Headframe', maxColors: 10 },
  bldg_kiln:           { src: 'pf', id: 'pottery-kiln-44f24b', title: 'Pottery Kiln', maxColors: 10 },
  bldg_granary:        { src: 'pf', id: 'stilted-granary-3e7d7d', title: 'Stilted Granary', cellDiv: 40, maxColors: 10 },
  bldg_web:            { src: 'pf', id: 'orb-web-133aba', title: 'Orb Web', maxColors: 8 },
  prop_berry:          { src: 'pf', id: 'fallen-blackberry-27dc5a', title: 'Fallen Blackberry', cellDiv: 32, maxColors: 10 },
  prop_croissant:      { src: 'kn', kit: 'food', file: 'croissant.glb', maxColors: 8 },
  prop_fish:           { src: 'kn', kit: 'survival', file: 'fish.glb', maxColors: 8 },
  bldg_buoy:           { src: 'kn', kit: 'watercraft', file: 'buoy-flag.glb', maxColors: 8 },
  bldg_dock:           { src: 'kn', kit: 'pirate', file: 'structure-platform-dock-small.glb', maxColors: 10 },
  bldg_mill:           { src: 'kn', kit: 'hexagon', file: 'building-mill.glb', maxColors: 12 },
  bldg_smelter:        { src: 'kn', kit: 'hexagon', file: 'building-smelter.glb', maxColors: 12 },
  bldg_tower:          { src: 'kn', kit: 'hexagon', file: 'building-tower.glb', maxColors: 12 },
  bldg_castle:         { src: 'kn', kit: 'hexagon', file: 'building-castle.glb', maxColors: 12 },
  bldg_market:         { src: 'kn', kit: 'hexagon', file: 'building-market.glb', maxColors: 12 },
  prop_ruin_col:       { src: 'kn', kit: 'nature', file: 'statue_columnDamaged.glb', noTex: true, maxColors: 8 },
  prop_obelisk:        { src: 'kn', kit: 'nature', file: 'statue_obelisk.glb', noTex: true, maxColors: 8 },
  tree_pine:           { src: 'kn', kit: 'nature', file: 'tree_pineDefaultA.glb', noTex: true, maxColors: 8 },
  tree_oak:            { src: 'kn', kit: 'nature', file: 'tree_oak.glb', noTex: true, maxColors: 8 },
  tree_cone:           { src: 'kn', kit: 'nature', file: 'tree_cone.glb', noTex: true, maxColors: 8 },
  tree_palm:           { src: 'kn', kit: 'nature', file: 'tree_palmShort.glb', noTex: true, maxColors: 8 },
  prop_stump:          { src: 'kn', kit: 'nature', file: 'stump_roundDetailed.glb', noTex: true, maxColors: 8 },
  prop_log:            { src: 'kn', kit: 'nature', file: 'log.glb', noTex: true, maxColors: 8 },
};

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
  const out = acc.componentType === 5123 || acc.componentType === 5125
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
  for (const rn of rootNodes) visitNode(rn, ident);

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

function normalizeAndPack(rawTris, opts) {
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
    p: t.p.map(([x, y, z]) => [(x - cx) / span, (y - minY) / span, (z - cz) / span]),
  }));

  tris = quantizeColors(tris, opts.maxColors || 12);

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

  const byHex = new Map();
  for (const t of tris) {
    if (!byHex.has(t.hex)) byHex.set(t.hex, []);
    byHex.get(t.hex).push(t);
  }

  const vertMap = new Map();
  const pos = [];
  const idx = [];
  const m = [];

  for (const [hex, groupTris] of byHex) {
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
    if (kept > 0) m.push([hex, kept]);
  }

  if (pos.length / 3 > 65535 || pos.some((x) => Math.abs(x) > 32767)) {
    throw new Error(`Mesh exceeds 16-bit packing limits (verts=${pos.length / 3})`);
  }
  const b64 = (arr) => Buffer.from(arr.buffer).toString('base64');
  return {
    box,
    m,
    v: b64(Int16Array.from(pos)),
    i: b64(Uint16Array.from(idx)),
    trisOut: idx.length / 3,
    vertsOut: pos.length / 3,
  };
}

const out = {};
const kenneyMaps = new Map();
const pfCredits = [];
const knCredits = new Map();

for (const [key, entry] of Object.entries(MANIFEST)) {
  let glbBuf;
  let png = null;
  if (entry.src === 'pf') {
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
  const packed = normalizeAndPack(rawTris, entry);
  out[key] = { box: packed.box, m: packed.m, v: packed.v, i: packed.i };
  const kb = ((packed.v.length + packed.i.length) / 1024).toFixed(1);
  console.log(`${key.padEnd(20)} box=[${packed.box.join(',')}] tris=${String(rawTris.length).padStart(4)}->${String(packed.trisOut).padStart(4)} cols=${String(packed.m.length).padStart(2)} ${kb}KB`);
}

fs.mkdirSync(path.dirname(OUT_JS), { recursive: true });
fs.writeFileSync(OUT_JS, `// Generated by scripts/colonia-models.mjs from CC BY 4.0 (Polyfork) and CC0 1.0 (Kenney) .glb models.
// Credits: client/public/credits/Colonia-Models-LICENSE.txt
// Do not edit by hand. Each mesh is normalized so max(dx, dy, dz) === 1, minY === 0, X/Z centered at 0.
export const COLONIA_Q = ${Q};
export const COLONIA_MESHES = ${JSON.stringify(out, null, 1).replace(/\[\n\s+(\d+),\n\s+(\d+)\n\s+\]/g, '[$1, $2]').replace(/\[\n\s+([0-9.]+),\n\s+([0-9.]+),\n\s+([0-9.]+)\n\s+\]/g, '[$1, $2, $3]')};
`);

fs.mkdirSync(path.dirname(OUT_LICENSE), { recursive: true });
const creditLines = [
  'Colonia 3D low-poly models (client/src/colonia/coloniaMeshesData.js) are baked from two free',
  '3D asset libraries by scripts/colonia-models.mjs. Every mesh was normalized, rescaled, vertex-clustered,',
  'recolored where needed to match Colonia species/colony palettes, and packed into vertex-colored geometry.',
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
];
fs.writeFileSync(OUT_LICENSE, creditLines.join('\n'));

const sizeKB = (fs.statSync(OUT_JS).size / 1024).toFixed(1);
console.log(`\nWrote ${OUT_JS} (${sizeKB} KB)`);
console.log(`Wrote ${OUT_LICENSE}`);
