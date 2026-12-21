// EL HALO surfaces, painted at load: desert earth, dry scrub, sand, sandstone and plaster. No image files: each is a small
// canvas grown from noise that repeats without a seam, so the canyon has blades, grit and bedding up close with
// nothing to download. world.js lays them over the ground, the cliffs and the town.
import { surfaceShader } from './townSurfaces.js';
import * as THREE from 'three';
import { rng } from '../../../../server/elhalo/map.js';

// ---- noise in world space (no need to repeat): for where the dirt shows through, how the cliff bulges
const hash = (x, y) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise2(x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0), b = hash(x0 + 1, y0), c = hash(x0, y0 + 1), d = hash(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
export function fbm2(x, y, octaves = 4) {
  let s = 0, amp = 0.5, n = 0;
  for (let o = 0; o < octaves; o++) { s += noise2(x, y) * amp; n += amp; amp *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; }
  return s / n;
}

// ---- noise that repeats over the unit square, for the textures
function tiling(R, base, octaves) {
  const ls = Array.from({ length: octaves }, (_, o) => { const p = base << o, a = new Float32Array(p * p); for (let i = 0; i < a.length; i++) a[i] = R(); return { p, a }; });
  return (u, v) => {
    let s = 0, amp = 0.5, n = 0;
    for (const { p, a } of ls) {
      const x = u * p, y = v * p, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const i0 = ((x0 % p) + p) % p, i1 = (i0 + 1) % p, j0 = ((y0 % p) + p) % p, j1 = (j0 + 1) % p;
      const q = a[j0 * p + i0], r = a[j0 * p + i1], t = a[j1 * p + i0], w = a[j1 * p + i1];
      s += (q + (r - q) * sx + (t - q) * sy + (q - r - t + w) * sx * sy) * amp; n += amp; amp *= 0.5;
    }
    return s / n;
  };
}

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// paint(u, v, grain) -> [r, g, b] 0..255 for every pixel; then `strokes(ctx, S, R)` may draw on top (drawn nine times
// over, shifted by the canvas size, so anything that crosses an edge comes back in on the other side)
function make(S, seed, paint, strokes) {
  const R = rng(seed), cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(S, S), d = img.data, f = paint(R);
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i += 4) { const c = f(x / S, y / S, R()); d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; }
  ctx.putImageData(img, 0, 0);
  if (strokes) for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const Q = rng(seed + 99); ctx.save(); ctx.translate(ox, oy); strokes(ctx, S, Q); ctx.restore(); }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// short blades lying every which way, seen from above
function blades(ctx, S, R) {
  const n = Math.round(S * S / 26);
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = R() * S, y = R() * S, a = R() * Math.PI * 2, l = S / 512 * (4 + R() * 9), k = R();
    ctx.strokeStyle = k < 0.4 ? `rgba(${58 + R() * 30 | 0},${66 + R() * 30 | 0},${30 + R() * 16 | 0},0.55)` : k < 0.7 ? `rgba(${128 + R() * 40 | 0},${140 + R() * 36 | 0},${66 + R() * 26 | 0},0.5)` : `rgba(${196 + R() * 40 | 0},${178 + R() * 30 | 0},${112 + R() * 30 | 0},0.5)`;
    ctx.lineWidth = S / 512 * (0.8 + R() * 1.1);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (R() - 0.5) * 3, y + Math.sin(a) * l * 0.5 + (R() - 0.5) * 3, x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
  }
}
// pebbles with a lit side and a shadow, and a few hairline cracks
function pebbles(count, tone) {
  return (ctx, S, R) => {
    const k = S / 512;
    for (let i = 0; i < count; i++) {
      const x = R() * S, y = R() * S, r = k * (1.2 + R() * R() * 5), a = R() * 3;
      ctx.fillStyle = 'rgba(40,22,14,0.35)'; ctx.beginPath(); ctx.ellipse(x + r * 0.35, y + r * 0.4, r, r * 0.75, a, 0, 7); ctx.fill();
      const v = tone[0] + R() * tone[1];
      ctx.fillStyle = `rgb(${v | 0},${v * tone[2] | 0},${v * tone[3] | 0})`; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.75, a, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,220,0.25)'; ctx.beginPath(); ctx.ellipse(x - r * 0.25, y - r * 0.25, r * 0.5, r * 0.35, a, 0, 7); ctx.fill();
    }
  };
}
function cracks(count, dark, across) {
  return (ctx, S, R) => {
    const k = S / 512; ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      let x = R() * S, y = R() * S, a = across ? (R() - 0.5) * 0.5 : R() * Math.PI * 2;
      ctx.strokeStyle = dark; ctx.lineWidth = k * (0.6 + R() * 1.2); ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0, n = 5 + R() * 14; s < n; s++) { a += (R() - 0.5) * 0.9; x += Math.cos(a) * k * 9; y += Math.sin(a) * k * 9; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  };
}

// `size` 512 on a desk, 256 on a phone. Colours are what you would see in flat light; the sun does the rest.
export function buildTextures(size = 512) {
  const S = size;
  const scrub = make(S, 11, (R) => {
    const big = tiling(R, 3, 4), fine = tiling(R, 24, 3);
    return (u, v, g) => {
      const m = big(u, v), f = fine(u, v);
      let c = mix([96, 98, 50], [138, 132, 66], sstep(0.3, 0.72, m)); // dry olive to sunlit sage
      c = mix(c, [176, 156, 92], sstep(0.55, 0.82, big(u + 0.37, v + 0.61)) * 0.7); // straw where it has dried right out
      const k = 0.78 + f * 0.36 + (g - 0.5) * 0.14;
      return [c[0] * k, c[1] * k, c[2] * k];
    };
  }, blades);
  const earth = make(S, 23, (R) => {
    const big = tiling(R, 3, 4), fine = tiling(R, 20, 4);
    return (u, v, g) => {
      const m = big(u, v), f = fine(u, v);
      let c = mix([160, 104, 64], [192, 136, 88], sstep(0.28, 0.74, m)); // baked desert earth
      c = mix(c, [216, 174, 124], sstep(0.56, 0.82, big(u + 0.5, v + 0.23)) * 0.65); // pale dust lying on it
      const k = 0.8 + f * 0.32 + (g - 0.5) * 0.16;
      return [c[0] * k, c[1] * k, c[2] * k];
    };
  }, (ctx, Sz, R) => { pebbles(Math.round(Sz * Sz / 700), [140, 70, 0.76, 0.6])(ctx, Sz, R); cracks(Math.round(Sz / 40), 'rgba(70,36,22,0.5)', false)(ctx, Sz, R); });
  // Crushed granite packed under the sleepers. Small tile with a mix of
  // pale chips and dark fines so it stays legible between two ties.
  const ballast = make(Math.min(256,S), 427, R => {
    const grit=tiling(R,31,2);
    return (u,v,g)=>{
      const k=82+grit(u,v)*93+g*66;
      return [k,k*.94,k*.9];
    };
  },pebbles(1650,[88,120,.93,.88]));
  const sand = make(S, 37, (R) => {
    const big = tiling(R, 4, 3), fine = tiling(R, 32, 3);
    return (u, v, g) => {
      const rip = 0.5 + 0.5 * Math.sin((v * 22 + big(u, v) * 5) * Math.PI * 2); // faint ripples left by the water
      const c = mix([186, 148, 102], [222, 190, 142], big(u + 0.2, v) * 0.7 + rip * 0.3);
      const k = 0.86 + fine(u, v) * 0.22 + (g - 0.5) * 0.18;
      return [c[0] * k, c[1] * k, c[2] * k];
    };
  }, pebbles(Math.round(S * S / 2600), [150, 70, 0.86, 0.72]));
  // sandstone, light and almost colourless: the cliff's own colours tint it. Bedding runs across, cracks wander.
  const rock = make(S, 51, (R) => {
    const big = tiling(R, 3, 4), fine = tiling(R, 16, 4), wide = tiling(R, 4, 4), mid = tiling(R, 8, 4); // stretched noise gets its own grid: a fraction of `fine` would not repeat at the edge
    return (u, v, g) => {
      const beds = wide(u, v * 12), thin = mid(u + 0.3, v * 18), m = big(u, v);
      let k = 0.7 + m * 0.26 + beds * 0.2 + (g - 0.5) * 0.08;
      k -= sstep(0.6, 0.72, thin) * 0.16; // dark bedding lines
      k -= sstep(0.68, 0.9, fine(u + 0.4, v + 0.1)) * 0.2; // pits and hollows
      return [246 * k, 236 * k, 224 * k];
    };
  }, (ctx, Sz, R) => { cracks(Math.round(Sz / 26), 'rgba(60,40,30,0.42)', true)(ctx, Sz, R); cracks(Math.round(Sz / 70), 'rgba(60,40,30,0.5)', false)(ctx, Sz, R); });
  // plaster and adobe: near white, hand-trowelled, a little weathered
  const plaster = make(S / 2, 67, (R) => {
    const big = tiling(R, 3, 3), fine = tiling(R, 16, 4), mid = tiling(R, 8, 4);
    return (u, v, g) => { const k = 0.82 + big(u, v) * 0.1 + mid(u, v * 4) * 0.1 + (g - 0.5) * 0.05 - sstep(0.7, 0.9, fine(u + 0.3, v + 0.6)) * 0.1; return [250 * k, 247 * k, 242 * k]; };
  }, cracks(6, 'rgba(90,70,60,0.28)', false));
  // clay roof tiles: barrel tiles in courses, each a slightly different firing
  const tiles = make(S / 2, 83, (R) => {
    const big = tiling(R, 4, 3), COLS = 5, ROWS = 4, shade = Array.from({ length: COLS * ROWS }, () => 0.82 + R() * 0.3);
    return (u, v, g) => {
      const cu = u * COLS, col = Math.floor(cu), rv = v * ROWS + (col % 2) * 0.5, row = ((Math.floor(rv) % ROWS) + ROWS) % ROWS, fu = cu - col, fv = rv - Math.floor(rv);
      const barrel = Math.sin(fu * Math.PI), lip = 1 - 0.45 * sstep(0.86, 1, fv) - 0.25 * sstep(0.12, 0, fv); // round across, a shadow under each lip
      const k = (0.42 + 0.62 * barrel) * lip * shade[row * COLS + col] * (0.9 + big(u, v) * 0.2 + (g - 0.5) * 0.08);
      return [206 * k, 104 * k, 66 * k];
    };
  });
  // Pitted service concrete. Long thin rust runs break up the broad damp patches.
  const concrete = make(S, 1962, (R) => {
    const damp = tiling(R, 4, 4), pits = tiling(R, 23, 3), runs = tiling(R, 6, 4);
    return (u, v, grain) => {
      const wet = sstep(.47, .76, damp(u, v) + .09 * (grain - .5));
      const rust = wet * sstep(.53, .75, runs(u * 5, v));
      const k = .99 - .15 * wet - .12 * sstep(.65, .82, pits(u, v) + .09 * (grain - .5)) - .08 * grain;
      return [255 * k, 255 * (k - .09 * rust), 255 * (k - .16 * rust)];
    };
  }, cracks(8, 'rgba(42,32,26,.32)', false));
  // Rough sawn pine & mine timbers: subtle plank seams and tight warm wood grain.
  const wood = make(S / 2, 1984, (R) => {
    const grain = tiling(R, 4, 4), fine = tiling(R, 16, 4), warp = tiling(R, 3, 3);
    const PLANKS = 4, tint = Array.from({ length: PLANKS }, () => 0.92 + R() * 0.14);
    return (u, v, g) => {
      const py = v * PLANKS, row = Math.floor(py) % PLANKS, fv = py - Math.floor(py);
      const seam = 1 - 0.18 * (1 - sstep(0.0, 0.05, fv) * sstep(0.0, 0.05, 1 - fv));
      const fiber = Math.sin((v * 22 + warp(u, v) * 2.0) * Math.PI * 2) * 0.5 + 0.5;
      const k = (0.8 + fiber * 0.12 + grain(u, v * 6) * 0.1 + fine(u, v * 8) * 0.06 + (g - 0.5) * 0.05) * seam * tint[row];
      return [242 * k, 218 * k, 194 * k];
    };
  });
  const currents = make(Math.min(S,256), 541, R => {
    const swell = tiling(R, 4, 4), froth = tiling(R, 11, 4);
    return (u,v) => [255*swell(u,v), 255*swell(u+.35,v+.52), 255*froth(u,v)];
  });
  currents.colorSpace = THREE.NoColorSpace;
  return { earth, scrub, sand, rock, plaster, concrete, tiles, wood, currents, ballast };
}

// ---- the three ways world.js wears them. All are ordinary lit materials with a few lines added to their shaders, so
// fog, shadows and the baked shade on phones keep working.
const WPOS_V = ['#include <common>', '#include <common>\nvarying vec3 vWPos;'], WPOS_V2 = ['#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(position, 1.0)).xyz;'];

// The ground: baked earth by default; `splat` on each vertex says how much scrub, sand and bare rock shows there.
// Each surface's own grain decides who wins along an edge, so a patch of scrub ends raggedly, not in a blur.
// road: segments [ax, az, bx, bz] of a dirt road worn paler than the ground round it, with two wheel ruts
export function groundMaterial(tex, road = [], current, physical = false) {
  const m = new (physical ? THREE.MeshStandardMaterial : THREE.MeshLambertMaterial)({ vertexColors: true });
  const segs = (road.length ? road : [[1e4, 1e4, 1e4, 1e4]]).map(([a, b, c, d]) => new THREE.Vector4(a, b, c, d));
  m.customProgramCacheKey = () => `ground-road-${segs.length}-${!!current}`;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tGrass: { value: tex.scrub }, tDirt: { value: tex.earth }, tSand: { value: tex.sand }, tRock: { value: tex.rock }, uRoad: { value: segs } });
    sh.vertexShader = sh.vertexShader.replace(WPOS_V[0], `${WPOS_V[1]}\nattribute vec3 splat;\nvarying vec3 vSplat;`).replace(WPOS_V2[0], `${WPOS_V2[1]}\nvSplat = splat;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D tGrass;\nuniform sampler2D tDirt;\nuniform sampler2D tSand;\nuniform sampler2D tRock;\nuniform vec4 uRoad[${segs.length}];\nvarying vec3 vWPos;\nvarying vec3 vSplat;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 gu = vWPos.xz;
        vec3 cg = texture2D(tGrass, gu * 0.29).rgb, cd = texture2D(tDirt, gu * 0.21).rgb;
        vec3 cs = texture2D(tSand, gu * 0.33).rgb, cr = texture2D(tRock, gu * 0.17).rgb * vec3(0.62, 0.34, 0.2);
        float wg = vSplat.x, ws = vSplat.y, wr = vSplat.z, wd = max(0.0, 1.0 - wg - ws - wr);
        vec4 w = vec4(wg * (0.3 + cg.g * 3.4), wd * (0.4 + cd.r * 1.5), ws * (0.5 + cs.g * 1.2), wr * (0.6 + cr.r * 2.0));
        w = w * w * w; w /= max(1e-4, w.x + w.y + w.z + w.w);
        float rd = 1e3;
        for (int i = 0; i < ${segs.length}; i++) {
          vec2 a = uRoad[i].xy, ab = uRoad[i].zw - a, pa = gu - a;
          rd = min(rd, length(pa - ab * clamp(dot(pa, ab) / max(dot(ab, ab), 1e-4), 0., 1.)));
        }
        float shoulder = (cd.g-.5)*.89 + (cs.r-.5)*.54 + (cg.g-.3)*.23;
        float onRoad = 1. - smoothstep(1.14, 2.15, rd + shoulder); // a ragged edge where the scrub starts
        float rut = 1. - .14 * (1. - smoothstep(.1, .28, abs(rd - .74)));
        vec3 dirt = vec3(.78, .58, .4) * (.8 + .4 * cd.r) * (.94 + .12 * cs.g) * rut; // pale packed dirt, a shade lighter than the earth round it
        float gravel = smoothstep(1.1,1.86,rd+shoulder)*(1.-smoothstep(1.86,2.8,rd+shoulder));
        dirt *= mix(vec3(1.),vec3(.79,.68,.58)*(.61+cr.r*1.65),gravel);
        diffuseColor.rgb *= mix(cg * w.x + cd * w.y + cs * w.z + cr * w.w, dirt, onRoad);`);
    if (current) {
      sh.uniforms.waterTime = current;
      sh.uniforms.currents = {value:tex.currents};
      sh.vertexShader = 'attribute vec2 wet; varying vec2 vWet;\n'+sh.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nvWet = wet;');
      sh.fragmentShader = 'uniform float waterTime; uniform sampler2D currents; varying vec2 vWet;\n'
        +sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          diffuseColor.rgb *= 1.-.31*vWet.y;
          if (vWet.x>.01) {
            vec2 uv = vWPos.xz*.23;
            vec3 bend = texture2D(currents,uv + waterTime*vec2(.022,-.052)).rgb-.5;
            float light = texture2D(currents,uv*1.5 + bend.xy*.23 + waterTime*vec2(-.061,.03)).g;
            float caustic = 1.-smoothstep(.0,.115,abs(light-.5+bend.b*.33));
            float depth = smoothstep(.01,.55,vWet.x);
            diffuseColor.rgb *= mix(vec3(1.),vec3(.53,.87,.98)+caustic*vec3(.27,.47,.48),depth);
          }`);
    }
  };
  return m;
}

// The town and anything else built from plain coloured boxes: its own colours, with plaster grain laid on from
// whichever side each face looks out of.
export function grainMaterial(base, tex, dam, detailed = false) {
  if (detailed) base.defines = { TOWN_FINISH:1 };
  base.onBeforeCompile = (sh) => {
    if (detailed) {
      sh.vertexShader = 'attribute vec3 surface; varying vec3 vSurface;\n'+sh.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface=surface;');
      sh.fragmentShader = 'varying vec3 vSurface;\n'+sh.fragmentShader;
    }
    sh.uniforms.tGrain = { value: tex.plaster };
    sh.uniforms.tPour = { value: tex.concrete };
    sh.uniforms.crest = { value: new THREE.Vector4(dam.cx,dam.cz,dam.rf,dam.crest) };
    sh.vertexShader = sh.vertexShader.replace(...WPOS_V).replace(...WPOS_V2);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tGrain, tPour; uniform vec4 crest;\nvarying vec3 vWPos;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 gn = abs(inverseTransformDirection(normal, viewMatrix));
        vec2 guv = gn.y > 0.6 ? vWPos.xz : (gn.x > gn.z ? vWPos.zy : vWPos.xy);
        vec3 grain = texture2D(tGrain, guv * .42).rgb;
        diffuseColor.rgb *= grain * 1.16;
        // Damp joints, worn paint and two tracks left by the maintenance truck.
        if (vWPos.y >= crest.w-.9 && vWPos.z < -74.) {
          vec2 offset = vWPos.xz-crest.xy;
          float u = atan(offset.x,-offset.y)*crest.z, v = length(offset)-crest.z;
          vec3 pour = texture2D(tPour,guv*.31).rgb;
          float dirt = smoothstep(.05,.31,1.-pour.g);
          diffuseColor.rgb *= pour * (1.05-.16*dirt);
          if (abs(vWPos.y-crest.w)<.01 && gn.y>.95) {
            float side = min(v-.3,6.6-v);
            float joint = abs(fract(u/3.5+.5)-.5)*3.5;
            float band = abs(side-.61);
            float worn = smoothstep(.74,.94,pour.g*grain.g);
            float paint = (1.-smoothstep(.045,.065,band))*worn;
            vec3 tar = vec3(.39,.385,.36);
            tar *= .57+.43*smoothstep(.0,.8,side);
            tar *= 1.-.19*(1.-smoothstep(.08,.39,abs(abs(v-3.4)-.86)));
            tar *= .6+.4*smoothstep(.01,.032+fwidth(u),joint);
            tar *= .93+.13*fract(sin(floor(u/3.5+.5)*51.)*437.);
            diffuseColor.rgb *= mix(tar,vec3(1.33,.87,.21),paint);
          } else if(gn.y<.5) {
            float streaks = texture2D(tPour,vec2(u*.52,vWPos.y*.07)).g;
            diffuseColor.rgb *= 1. - vec3(.22,.41,.51)*smoothstep(.11,.34,1.-streaks);
            diffuseColor.rgb *= .6+.4*smoothstep(.0,.45,vWPos.y-crest.w);
          }
        }
        float ridges = grain.g;
        ${surfaceShader}
        normal = normalize(normal - vec3(dFdx(ridges),dFdy(ridges),0.)*1.65);`);
  };
  return base;
}

// The cliffs and loose rock: sandstone over their own colours, smooth.
export function rockMaterial(tex) {
  return new THREE.MeshStandardMaterial({
    map: tex.rock, bumpMap: tex.rock, bumpScale: .058, roughness: .85, vertexColors: true,
  });
}
