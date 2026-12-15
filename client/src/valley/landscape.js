// Briar Isle's atmospheric sky, instanced foliage and faceted ground, rebuilt in
// world-space cells. Only the neighbourhood around a miner is generated.
import * as T from 'three';
import { height, region, habitat, divides, LIMIT, TERRAIN_STEP, randomStream, trees, rocks, plots } from '../../../server/valley/land.js';
import { den, inDen } from '../../../server/valley/den.js';
import { rootedRocks } from '../../../server/valley/haunts.js';
import { Facets } from './facets.js';
import { volcano } from './volcano.js';
import { lava } from './lava.js';
import { lavaDistance } from '../../../server/valley/lava.js';
import { tempest } from './tempest.js';
import { canopyLife } from './canopy.js';
import { pondSurface } from './riverWater.js';
import { vineGeometry, gorgeConifer, gorgeFlora, fernGeometry, hardwoodGeometry } from './gorgeFlora.js';
import { foliageAtlas } from './foliageAtlas.js';
import { brushField, bendStems } from './brushField.js';
import { leafSurface, rootShadows } from './fieldMaterials.js';
import { valleyHaze } from './valleyHaze.js';
import { valleySky } from './sky.js';
import { fracturePulse } from './weatherCues.js';
import { gorgeRim } from './gorgeRim.js';
import { gorgeGround } from './gorgeGround.js';
import { trampled } from './deepTime.js';
import { understory } from './understory.js';

const { sin, cos, PI, min, max, abs, hypot, floor } = Math;
const V = T.Vector3;
const tau = PI * 2;
const polar = (a, r, y) => new V(sin(a) * r, y, cos(a) * r);
// Each site faces the plaza. Dirt spurs meet the ring and fade into the tent pads.
function campRoad(x, z) {
  const u = abs(x), v = abs(z);
  return min(abs(hypot(x, z) - 19), u, v,
    hypot(u - 16, max(0, v - 35)), hypot(v - 16, max(0, u - 46)));
}
// Only the tent pads are worn bare. Short grass can grow right up to the
// marker posts, and furniture still uses the whole level site.
const tentPad = (x, z) => plots.some(p => (x - p.x) ** 2 + (z - p.z) ** 2 < 14);

function atmosphere(scene, water) {
  const sun = new T.DirectionalLight(0xffe6b5, 2.14);
  const skyLight = new T.HemisphereLight(0xebfbff, 0xd4b5a1, 1.82);
  const sky = valleySky(water);
  const haze = valleyHaze(scene, sky.material.uniforms);
  // Long folds run into shorter spurs. Closed harmonics keep the skyline
  // continuous at the join behind camp, with a little scree along the lip.
  const rng = randomStream(13194), peaks = new Facets();
  for (let ring = 0; ring < 2; ring++) {
    const cols = [];
    for (let j = 0; j < 768; j++) {
      const a = j * tau / 768, t = a + ring * 1.21;
      const mass = sin(t * 9) * 7 + sin(18 * t + sin(13 * t)) * 5 + 16 * abs(sin(14 * t + 1.2 * sin(7 * t)));
      const spur = 4 * sin(47 * t) + 2.3 * cos(89 * t) + 1.51 * sin(211 * t) + 2 * rng();
      const r = 263 + 75 * ring, h = 12 + mass + 15 * ring + spur;
      cols.push([polar(a, r - 17, -58), polar(a, r, h * .33),
        polar(a + .014, r + 14 + spur, h * .7), polar(a + .032, r + 23, h)]);
    }
    for (let j = 0; j < cols.length; j++) {
      const p = cols[j], q = cols[(j + 1) % cols.length];
      const shade = .84 + .19 * sin(51 * j * tau / cols.length) + .12 * rng();
      for (let k = 0; k < 3; k++) {
        const c = (ring ? [0x7dabae, 0x719caa, 0x7da6bc] : [0x396a66, 0x38667a, 0x467b82])[k];
        peaks.tri(p[k], q[k], q[k + 1], c, shade);
        peaks.tri(p[k], p[k + 1], q[k + 1], c, shade);
      }
    }
  }
  const ridge = new T.Mesh(peaks.geometry(), new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide }));
  ridge.material.onBeforeCompile = shader => {
    shader.uniforms.horizon = sky.material.uniforms.horizon;
    shader.uniforms.cloudMap = water.cloudMap;
    shader.vertexShader = 'varying vec3 ridgePoint;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      ridgePoint = position;
    `);
    shader.fragmentShader = 'varying vec3 ridgePoint; uniform vec3 horizon; uniform sampler2D cloudMap;\n'
      + shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec2 uv = ridgePoint.xz * .014 + ridgePoint.y * vec2(.008, .005);
        vec4 rock = texture2D(cloudMap, uv);
        float snow = smoothstep(45., 53., ridgePoint.y + rock.r*12. - 6. + 8.*(rock.a-.5));
        outgoingLight *= .61 + .63*rock.r + .33*(rock.g-.5);
        outgoingLight = mix(outgoingLight, horizon*1.15, snow);
        outgoingLight = mix(horizon, outgoingLight, .67*smoothstep(-3., 54., ridgePoint.y));
        #include <opaque_fragment>
      `);
  };
  sun.name = 'Valley sunlight';
  const shadow = sun.shadow;
  shadow.bias = -0.00025;
  shadow.normalBias = 0.055;
  shadow.radius = 1.55;
  scene.add(sky, ridge, sun, sun.target, skyLight);
  scene.fog = new T.FogExp2(0xc4e6ec, 0.0091);
  const rim = gorgeRim(scene, water.cloudMap);
  const tint = new T.Color();
  function illuminate(x, z, time, day, weather, low, forecast, reduced) {
    const angle = (day - 0.25) * tau, lit = min(1, max(0, sin(angle) * 2.5 + 0.48));
    const dusk = max(0, 1 - abs(sin(angle)) * 3.1);
    const { gale = 0, volcanic = 0 } = forecast;
    const flash = reduced || weather === 'ash' ? 0 : forecast.flash || 0;
    const mist = forecast.fog;
    haze.update(low, mist);
    const skyData = sky.material.uniforms;
    skyData.skyTop.value.setHex(0x030a1a).lerp(tint.setHex(0x184965), lit);
    skyData.dusk.value = dusk;
    skyData.cover.value = min(1, .09 + .72*gale + .47*volcanic + .4 * mist);
    const rift = weather === 'rift';
    const age = rift && !reduced ? (forecast.time ?? 120) % 300 : 120;
    skyData.fracture.value = rift ? min(1, age / 4, (300 - age) / 7) : 0;
    skyData.riftTime.value = age;
    skyData.toll.value = rift && !reduced ? fracturePulse(age) : 0;
    skyData.horizon.value.setHex(0x162936).lerp(tint.setHex(0x9ec1c8), lit)
      .lerp(tint.setHex(0xf59463), dusk * 0.81);
    if (rift) {
      const strength = skyData.fracture.value;
      skyData.skyTop.value.lerp(tint.setHex(0x362553), .76 * strength);
      skyData.horizon.value.lerp(tint.setHex(0x758b9c), strength * (.22 + .39 * skyData.toll.value));
    }
    const { outer, east, north } = habitat(x, z);
    if (outer) {
      const haze = [0x7bc191, 0xb1a2ed, 0xffecc5, 0xe59065][region(x, z) % 4];
      const blend = 2 * min(abs(east - .5), abs(north - .5));
      skyData.horizon.value.lerp(tint.setHex(haze), (.055 + .37 * lit) * outer * blend);
    }
    skyData.skyTop.value.lerp(tint.setHex(0x101929), gale).lerp(tint.setHex(0x34202b), volcanic);
    skyData.horizon.value.lerp(tint.setHex(0x3f5768), gale * (.57 + .43*lit)).lerp(tint.setHex(0xe77c44), volcanic * .73);
    if (flash) skyData.horizon.value.lerp(tint.setHex(0xe5f9fe), flash * .22);
    skyData.daylight.value = lit;
    // Clouds, surface reflections and shadows share a single sun direction.
    skyData.moon.value.set(.41, .275 + .067 * (1. - lit), -1).normalize();
    skyData.sun.value.set(cos(angle) * 1.25 + 0.38, 0.145 + abs(sin(angle)) * 0.88, -0.85)
      .normalize().lerp(skyData.moon.value, 1 - lit).normalize();
    scene.fog.color.copy(skyData.horizon.value);
    // A light shower lets the sun through. Dense fog, squalls and falling
    // ash hide the far bank while keeping nearby threats readable.
    scene.fog.density = (.0084 + .012 * mist + .012 * gale * gale + .011 * volcanic + .0027 * (1-lit)) * (low ? 1.19 : 1);
    // A small shadow camera travels with the miner. Snap to the texel
    // grid to keep rock edges steady when the camera moves.
    const ultra = water.quality.value >= 3;
    const cinematic = water.quality.value === 4;
    sun.castShadow = water.quality.value >= 2;
    const half = cinematic ? 53 : ultra ? 42 : 28;
    const resolution = cinematic ? 4096 : ultra ? 2048 : 1024;
    shadow.normalBias = cinematic ? .024 : ultra ? .039 : .058;
    shadow.radius = cinematic ? 2.5 : 1.65;
    if (shadow.map && (!sun.castShadow || shadow.mapSize.x !== resolution)) {
      shadow.dispose();
      shadow.map = null;
    }
    if (sun.castShadow && shadow.mapSize.x !== resolution) {
      shadow.mapSize.set(resolution, resolution);
      Object.assign(shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 175 });
      shadow.camera.updateProjectionMatrix();
    }
    const unit = half * 2 / resolution;
    sun.target.position.set(Math.round(x / unit) * unit, Math.round(height(x, z) / unit) * unit, Math.round(z / unit) * unit);
    sun.position.copy(sun.target.position).addScaledVector(skyData.sun.value, 83);
    sun.color.setHex(0x74b2fa).lerp(tint.setHex(0xffe0b5), lit);
    sun.color.lerp(tint.setHex(0xff915f), dusk * .75).lerp(tint.setHex(0xff8742), volcanic);
    sun.intensity = (1 - .8 * gale) * (.81 + lit * 3.19 - dusk * .19) + flash * .88;
    skyLight.color.setHex(0x6f94ca).lerp(tint.setHex(0xd1e9ff), lit);
    skyLight.groundColor.setHex(0x587189).lerp(tint.setHex(0xac9884), lit);
    skyLight.color.lerp(tint.setHex(0x90a7c7), gale).lerp(tint.setHex(0xffc89b), volcanic);
    skyLight.intensity = .49 + .38 * lit - gale * .16 + flash * .4;
    if (forecast.den) {
      const depth = forecast.den.depth;
      sun.intensity *= 1 - 0.995 * depth;
      skyLight.intensity *= 1 - 0.77 * depth;
      skyLight.color.lerp(tint.setHex(0x85a5de), depth);
      scene.fog.color.lerp(tint.setHex(0x171521), depth);
    }
    ridge.position.set(x * 0.95, 0, z * 0.95);
    ridge.material.color.copy(scene.fog.color).lerp(tint.setHex(0xffffff), lit * 0.66);
    ridge.material.color.lerp(tint.setHex(0x3b4961), gale).lerp(tint.setHex(0xab6351), volcanic);
    rim(x, z, lit, gale, volcanic, mist > .5);
  }
  return { illuminate, haze, skyUniforms: sky.material.uniforms };
}

export function blade(f, angle, origin, length, reach, width, c, tip) {
  const a = origin, tipPoint = polar(angle, length, reach).add(a);
  const mid = polar(angle, length * 0.41, reach * 0.7 + length * 0.32).add(a);
  const l = polar(angle + PI / 2, width, -width * 0.39).add(mid);
  const r = polar(angle - PI / 2, width, -width * 0.39).add(mid);
  f.tri(a, mid, l, c); f.tri(a, r, mid, c, 0.75);
  f.tri(mid, tipPoint, l, tip); f.tri(mid, r, tipPoint, tip, 0.79);
}

export function fern(f, n = 9, base = new V(), size = 1, color = 0x167762, tip = 0x8dda65) {
  for (let j = 0; j < n; j++) {
    const t = j / n;
    blade(f, j * 2.4, base, size * (0.35 + t), size * (1.32 - t * 1.23), size * 0.19, color, tip);
  }
}

// A faceted shaft capped by a point. Short broad ones are the mineral
// deposits along the salt pans, tall branching ones form the Glasswood canopy.
export function crystal(f, a, b, width, body, cap) {
  const shoulder = a.map((v, i) => v + (b[i] - v) * .74);
  f.rod(a, shoulder, width, width * .81, body, 5);
  f.rod(shoulder, b, width * .81, 0, cap, 5);
}

function vegetation(type) {
  const f = new Facets();
  const rng = randomStream(1619);
  if (type === 'vine') return vineGeometry(f);
  if (type === 'fan' || type === 'treeFern' || type === 'cycad' || type === 'fern' || type === 'grass' ||
      type === 'agave' || type === 'lycopod') return fernGeometry(f, type);
  if (type === 'glass' || type === 'farGlass') {
    const far = type === 'farGlass';
    crystal(f, [0,-1,0], [.05,13.4,.12], .65, 0x444876, 0xc7ecff);
    for (let j = 0; j < (far ? 3 : 6); j++) {
      const a = j * 2.4, p = polar(a, 2.6 + rng(), 9.9 + j*.72);
      const branch = [0,4+j*.61,0];
      const base = polar(a, 1.83, 7+j*.51);
      f.rod(branch,base.toArray(),.29,.24,0x5c538f,4);
      crystal(f, base.toArray(), p.toArray(), .93, j%2 ? 0x56cfe5 : 0x9781db, j%2 ? 0xb6fffd : 0xffbfff);
      if (!far) crystal(f, base.toArray(), polar(a-.8, 2.57, 9+j*.52).toArray(), .52, 0x6085da, 0xb7eaff);
    }
  } else if (type === 'salt' || type === 'shard') {
    const salt = type === 'salt';
    for (let j = 0; j < 4; j++) {
      const b = polar(2.4 * j, .46, -.42), t = polar(2.4 * j, 1.13, 3.57 - j*.79);
      crystal(f, b.toArray(), t.toArray(), .63 - .1*j, salt ? 0x9cbec4 : 0x765fc4, salt ? 0xfffaeb : 0x8ef9ff);
    }
  } else if (type === 'slag') {
    for (let j = 0; j < 3; j++) {
      const x = .44*cos(j*2.4), z = .44*sin(j*2.4), y = 4.1-j*1.1;
      f.rod([x,-.95,z], [x,y,z], .77,.61, j === 1 ? 0x57434c : 0x3c3543,6);
      f.rod([x,y,z], [x,y+.21,z], .62,.6, 0xff792c,6);
      f.rod([x,y+.21,z], [x,y+.66,z], .64,.53, 0x322c39,6);
    }
  } else if (type === 'snag') {
    f.rod([0,-1,0],[0,8.3,0],.7,.25,0x2f2533,6);
    for (let j = 0; j < 5; j++) {
      const a = j*2.4, end = polar(a,2.6-j*.24,4.6+j);
      f.rod([0,3.2+j,0],end.toArray(),.32,.14,0x443544,5);
      f.rod(end.toArray(),polar(a,2.58-j*.24,6.1+j).toArray(),.14,.02,0xb44723,4);
    }
  } else if (type === 'conifer' || type === 'fir') {
    return gorgeConifer(f, type === 'fir');
  } else if (type === 'amber' || type === 'moss' || type === 'distant') {
    return hardwoodGeometry(f, type);
  } else if (type === 'horsetail') {
    for (let j = 0; j < 4; j++) {
      const x = .3*cos(j*2.4), z = .3*sin(j*2.4), h = 1.1+rng()*1.2;
      const base = new V(x, -.24, z), top = base.clone().add(new V(.07,h,.05));
      f.rod(base.toArray(),top.toArray(),.075,.05,0x7cb13a,4);
      f.rod(top.toArray(), [top.x,top.y+.28,top.z], .133, .045, 0xd97d36,5);
      for (let i=0;i<5;i++) {
        const a = i * 2.4 + j;
        f.tri(base, base.clone().add(polar(a+.4,.27,.71)), base.clone().add(polar(a,.46,h*.76)), i%2 ? 0x638f30 : 0xb5d05a);
      }
    }
  } else if (type === 'lily') {
    for (let j=0;j<9;j++) {
      const a=j*tau/10;
      f.tri(new V(),polar(a,.48,.018),polar(a+tau/10,.48,.018),j%2?0x539342:0x81ac36);
    }
    for (let j=0;j<6;j++) blade(f,j*2.4,new V(),.18,.13,.062,0xff93ab,0xffe3c6);
  } else if (type === 'fungi') {
    for (let j=0;j<4;j++) {
      const x=.32*cos(j*2.4), z=.32*sin(j*2.4), h=.61 - j*.11;
      f.rod([x,-.13,z],[x,h,z],.066,.04,0xffdda3,4);
      f.rod([x,h-.03,z],[x,h+.21,z],.31-j*.027,.092,j===1?0xffb73c:0xd96234,6);
    }
  } else if (type === 'pebbles') {
    for (let j=0;j<4;j++) f.oval(.42*cos(2.4*j),.034,.48*sin(2.4*j),.32-j*.042,.18-j*.022,.21,0xc2aa91,4,2);
  } else if (type === 'flower') {
    fern(f, 5, new V(), 0.57);
    for (let j = 0; j < 4; j++) {
      const p = polar(j * 2.4, 0.34, 0.46 + j * 0.093);
      f.rod([0, 0, 0], p.toArray(), 0.024, 0.02, 0x457830, 3);
      f.oval(p.x, p.y, p.z, 0.13, 0.22, 0.13, j % 2 ? 0xf44834 : 0xffd640, 5, 3);
    }
  } else if (type === 'coral') {
    for (let j = 0; j < 8; j++) {
      const end = polar(j * 2.4, 0.59, 0.55 + rng() * 0.67);
      f.rod([0, -0.11, 0], end.toArray(), 0.21, 0.09, j % 2 ? 0xe1726b : 0x6b56b0);
      f.oval(...end.toArray(), 0.113, 0.16, 0.113, j % 2 ? 0xffdbaf : 0x7ef9e4, 5, 3);
    }
  } else if (type === 'dust') f.oval(0, 0, 0, 1, 0.02, 1, 0x6d5926, 9, 3);
  else if (type === 'rock') f.oval(0, 0.34, 0, 1.11, 1.59, 0.98, 0xdde4ed, 7, 4, 0.4);
  else if (type === 'basalt') {
    // Fractured basalt with iron-stained faces. The broken fins share the
    // boulder's footprint, with a different exposure on each river bend.
    f.oval(-.04, .51, 0, 1.14, 1.57, 1.06, 0x553b41, 6, 4, .56);
    f.oval(-.32, 1.73, -.17, .87, 2.43, .68, 0x473845, 5, 4, 1.15);
    f.oval(.39, 1.01, .23, .68, 1.93, .72, 0x73504e, 5, 3, -.78);
    f.oval(-.74, .84, .49, .44, 1.53, .56, 0x875346, 5, 3, .5);
    f.oval(.67, .13, -.55, .5, .99, .52, 0xa4674b, 5, 3, .14);
  }
  return f.geometry();
}

const CELL = 48, step = TERRAIN_STEP;
// Pick submerged rock footprints once. The mineral crust stays fixed while
// the broken circles of foam follow the water through floods and low tide.
const springs = new Set();
for (const p of rocks) {
  if (region(p.x, p.z) !== 3 || p.size <= 1.21 || height(p.x, p.z) >= 0) continue;
  if (![...springs].some(q => hypot(p.x - q.x, p.z - q.z) < 51)) springs.add(p);
}

// Bake the shadow under each canopy once into the ground colours. Sharing a
// grid means two chunks have identical shading where their edges meet.
const shadowStride = 1 + 2 * LIMIT / step;
const undergrowth = new Float32Array(shadowStride ** 2).fill(1);
for (const plants of [trees, rocks]) for (const p of plants) {
  const tree = plants === trees;
  const radius = (tree ? 7.4 : 1.95) * p.size;
  const x = p.x - (tree ? p.size : .46), z = p.z - (tree ? p.size * 1.54 : .38);
  const span = Math.ceil(radius / step);
  const ix = Math.round((x + LIMIT) / step), iz = Math.round((z + LIMIT) / step);
  for (let i = max(0, ix-span); i <= min(shadowStride - 1, ix+span); i++) {
    for (let j = max(0, iz-span); j <= min(shadowStride - 1, iz+span); j++) {
      const d = ((i * step - x - LIMIT) ** 2 + (j * step - z - LIMIT) ** 2) / radius ** 2;
      if (d > 1) continue;
      const key = j * shadowStride + i;
      undergrowth[key] = max(.23, undergrowth[key] * (.31 + .69*d));
    }
  }
}

// Shared edge samples are identical between cells, including at the shallows.
function groundCell(cx, cz) {
  const g = new T.BufferGeometry(), positions = [], normals = [], colors = [], biomes = [], indices = [];
  const count = CELL / step + 1, tint = new T.Color(), mix = new T.Color(), outer = new T.Color();
  for (let j = 0; j < count; j++) for (let i = 0; i < count; i++) {
    const x = cx * CELL + i * step, z = cz * CELL + j * step, y = height(x, z);
    const d = hypot(x, z);
    const noise = sin(x * 0.54 + z * 0.16) * cos(z * 0.42) + sin(x * 0.13 - z * 0.29);
    // Soft ecotones hide the edges between biomes. Moisture gathers in
    // low hollows and red scree gives way to streaks of basalt up high.
    const { north, east, outer: fringe, meadow, jungle } = habitat(x, z);
    const quadrant = (east > .5 ? 1 : 0) + (north > .5 ? 2 : 0);
    const iron = north * east * (1 - jungle);
    biomes.push(east, north, fringe, jungle);
    tint.setHex(0x5a7438).lerp(mix.setHex(0x346459), north);
    tint.lerp(mix.setHex(0xaf8839), east * (1 - north));
    tint.lerp(mix.setHex(0x934930), east * north);
    const patch = sin(x*.15 + cos(z*.17)) * cos(z*.15) + .58*sin(x*.28 + z*.086);
    tint.lerp(mix.setHex(0x48612c).lerp(outer.setHex(0xed7439), iron), max(0,patch)*.21);
    if (y > 8) tint.lerp(mix.setHex(0x726543).lerp(outer.setHex(0x553e4d), iron), min(.88, (y - 8) * .045));
    if (fringe > 0) {
      outer.setHex(0x246343).lerp(mix.setHex(0xe3ceb6), north);
      outer.lerp(mix.setHex(0x66639a), east * (1 - north));
      outer.lerp(mix.setHex(0x453844), east * north);
      const streak = max(0,patch) * .34;
      outer.lerp(mix.setHex([0x94af3d, 0x3898ac, 0xf6f9de, 0x952f25][quadrant]), streak);
      if (quadrant === 3) outer.lerp(mix.setHex(0x292634), min(.79,max(0,y-27)*.038));
      tint.lerp(outer, fringe);
    }
    tint.lerp(mix.setHex(0x225336).lerp(outer.setHex(0x54843e), .48 + patch * .25), jungle);
    tint.lerp(mix.setHex(0x77a64c).lerp(outer.setHex(0xb9bd5a), .39 + patch * .24), meadow);
    if (y < 1.12) tint.lerp(mix.setHex(0xf4d998).lerp(outer.setHex(0xd78047), iron), 1 - max(0, y / 1.12));
    if (y < -.1) tint.lerp(mix.setHex(0x297980), min(1, .06-y*.88));
    if (d < 96) {
      if (tentPad(x, z)) tint.lerp(mix.setHex(0xbe9657), .31 + noise * .12);
      const path = max(0, min(1, (2.5 + noise * .56 - campRoad(x, z)) / 1.7, (92 - d) / 17));
      tint.lerp(mix.setHex(0xb48d5c), max(path, min(1, max(0, (8 - d) * .39))));
    }
    const shade = max(abs(x),abs(z)) > LIMIT ? 1 : undergrowth[((z+LIMIT) * shadowStride + x+LIMIT)/step];
    tint.multiplyScalar((1 + noise * .135) * shade);
    if (y < 1.05) g.userData.wet = true;
    positions.push(x, y, z);
    // Both neighbours use the same height samples along a streamed tile seam.
    const dx = height(x - step, z) - height(x + step, z);
    const dz = height(x, z - step) - height(x, z + step);
    // Creases see less sky than exposed ridges. Integrate the same four
    // neighbours on each side of a cell seam so the diffuse AO stays continuous.
    const bowl = height(x+step,z) + height(x-step,z) + height(x,z+step) + height(x,z-step) - 4*y;
    tint.multiplyScalar(1 - min(.32, max(0, bowl * .22)));
    const length = Math.sqrt(dx * dx + 4 * step * step + dz * dz);
    normals.push(dx / length, 2 * step / length, dz / length);
    colors.push(tint.r, tint.g, tint.b);
    if (i && j) {
      const k = j * count + i;
      indices.push(k - count - 1, k - 1, k, k, k - count, k - count - 1);
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setAttribute('biome', new T.Float32BufferAttribute(biomes, 4));
  if (g.userData.wet) {
    // Same world-space distance on both sides of each 48 m tile seam.
    const froth = new Float32Array(positions.length / 3);
    for (const p of springs) {
      if (max(abs(p.x - (cx+.5)*CELL), abs(p.z - (cz+.5)*CELL)) > CELL/2 + 8) continue;
      for (let i = 0; i < froth.length; i++) {
        const d = hypot(positions[i*3] - p.x, positions[i*3 + 2] - p.z);
        froth[i] = max(froth[i], 1 - d / 8);
      }
    }
    g.setAttribute('froth', new T.BufferAttribute(froth, 1));
  }
  g.setIndex(indices);
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  return g;
}

function weatherFX(scene) {
  const rng = randomStream(8033), pos = [];
  for (let i = 0; i < 510; i++) {
    pos.push(rng() * 43 - 21.5, rng() * 17, rng() * 43 - 21.5);
  }
  const geo = new T.BufferGeometry();
  const positions = new T.Float32BufferAttribute(pos, 3);
  geo.setAttribute('position', positions);
  const particles = new T.Points(geo, new T.PointsMaterial({
    color: 0xffebb0, size: 0.049, transparent: true, opacity: 0.76, depthWrite: false,
  }));
  particles.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec2 p = 2. * gl_PointCoord - 1.;
      diffuseColor.a *= 1. - smoothstep(.04,1.,dot(p,p));
      #include <opaque_fragment>
    `);
  };
  particles.frustumCulled = false;
  scene.add(particles);
  return (x, z, time, kind, reduced, volcanic) => {
    const raining = kind === 'drizzle' || kind === 'rain' || kind === 'storm';
    particles.visible = !reduced && !raining;
    if (!particles.visible) return;
    const area = region(x,z), spores = area === 4, ash = area === 7 || volcanic > .12;
    const n = Math.floor(ash ? 92 + 390 * volcanic : spores ? 185 : 92);
    particles.position.set(x, height(x, z) - 0.32, z);
    const dust = [0xd9ff73,0x95edff,0xfff9e8,0xff8e4a][area - 4] ?? 0xffed87;
    particles.material.color.setHex(ash && volcanic > .12 ? 0xffdec6 : kind === 'rift' ? 0xff8cff : dust);
    particles.material.size = ash ? .069 : spores ? .121 : .083;
    geo.setDrawRange(0, n);
    for (let i = 0; i < n; i++) {
      const j = i * 3, y = pos[j + 1];
      const drift = ash ? 12 - (y + time * 1.53) % 12 : y * .4 + .66 * cos(time * .8 + i);
      // Recycle motes beyond the viewer instead of dragging them with the miner.
      const px = T.MathUtils.euclideanModulo(pos[j] - x + 21.5, 43) - 21.5;
      const pz = T.MathUtils.euclideanModulo(pos[j+2] - z + 21.5, 43) - 21.5;
      positions.setXYZ(i, px + .61 * sin(i + time * .71), drift, pz);
    }
    positions.needsUpdate = true;
  };
}

// A few giant spiral casts still stand upright along the edge of the Dead Sea.
// Each is embedded in a solid boulder and tilted toward the nearest trail.
function spiralCast(f, rock, angle) {
  const {x,z,size} = rock, h = height(x,z) + size * 2.34;
  const at = (theta, offset = 0, depth = 0) => {
    const r = .063 + .74 * (theta / (tau * 2)) ** 2 + offset;
    return [x+size*(cos(angle)*r*cos(theta) + sin(angle)*depth),
      h+size*r*sin(theta), z+size*(cos(angle)*depth - sin(angle)*r*cos(theta))];
  };
  const count = 58;
  for (let i=0; i<count; i++) {
    const a=i*tau*2/count, b=(i+1)*tau*2/count;
    const r=.043 + .278*i/count;
    const c = i%3 === 1 ? 0xd6a26a : i%2 ? 0xe8c687 : 0xffda98;
    f.rod(at(a),at(b),r*size,(r+.006)*size,c,7);
    if(i>18 && i%3===1) f.rod(at(a),at(a+.057),size*(r+.017),size*(r+.015),0x915b39,7);
  }
  const mouth = at(2*tau);
  f.oval(...mouth,.28*size,.062*size,.28*size,0x674134,8,3);
}

// Scenic structures grow from existing collision anchors. Bridges and overhangs
// stay above head height so a visible route under them remains traversable.
// Pick an existing trunk or boulder for each skyline landmark so the miner
// can walk right up to its base. No extra invisible walls on the trail.
function outerLandmarks() {
  const groups = [new Facets(), new Facets(), new Facets(), new Facets()];
  for (const [i,f] of groups.entries()) {
    const candidates = (i ? rocks : trees).filter(p => p.size > 1.49 && region(p.x,p.z) === i+4);
    for (const [east,south] of [[125,570],[337,590],[535,561],[602,336],[552,125]]) {
      const dist = p => hypot(abs(p.x)-east,abs(p.z)-south);
      const rock = candidates.reduce((a,b) => dist(a) < dist(b) ? a : b);
      const {x,z,size} = rock, y = height(x,z), top = y + 14 + size*4;
      if (i === 0) {
        // A giant curling fiddlehead, still furled above the canopy.
        const point = t => {
          const r = 6.9 - .61*t, d = 6.9 - r*cos(t);
          return [x + d*cos(x), top + r*sin(t), z + d*sin(x)];
        };
        f.rod([x,y, z],point(0),.91,.8,0x578536,7);
        for (let j=0;j<38;j++) {
          const a = point(j*.24), b = point((j+1)*.24);
          f.rod(a,b,.8-j*.014,.79-j*.014,j < 18 ? 0x88bd38 : 0xb9d94a,6);
          if (j % 4 === 3) f.oval(...a,1.1,1.28,1.1,0xf3a136,6,4);
        }
      } else if (i === 1) {
        // Chimes growing down from the arms of a crystal tree.
        crystal(f, [x,y,z],[x,top+7,z],1.65,0x725da9,0xbdfcff);
        for (let j=0;j<7;j++) {
          const a=j*2.4, dx=7*cos(a), dz=7*sin(a);
          const end=[x+dx,top-j*.86,z+dz];
          crystal(f,[x,top-9-j*.59,z],end,1.27,0x9a7eda,0xffcefe);
          const base=[x+dx*.72,end[1]-2.1,z+dz*.72];
          f.rod(end,base,.16,.13,0xbfd7ff,4);
          crystal(f,base,[base[0],base[1]-4.7-j%3,base[2]],.53,0x68d2ea,0xaaffef);
        }
      } else if (i === 2) {
        // Broad layers of salt supported by a narrow, wave-cut foot.
        f.rod([x,y,z],[x,top-4,z],1.73,1.47,0xbb927f,7);
        for (let j=0;j<7;j++) {
          const h=top-9+j*.97, r=1.7+j*.85;
          f.rod([x,h,z],[x,h+1.06,z],r,r+.76,j%2 ? 0xc29e90 : 0xffecc6,8);
        }
        for (let j=0;j<8;j++) {
          const a=j*2.4, dx=2.7*cos(a), dz=2.7*sin(a);
          crystal(f,[x+dx,top-2.6,z+dz],[x+dx*2,top+2+j%4,z+dz*2],1.1,0xc5dfe3,0xfffff6);
        }
      } else {
        // A cluster of glowing basalt chimneys around a central vent.
        f.rod([x,y,z],[x,top,z],1.78,1.32,0x372936,6);
        for (let j=0;j<6;j++) {
          const a=j*tau/6, h=top-3-j;
          const base=[x+1.86*cos(a),h,z+1.86*sin(a)];
          f.rod([x+.9*cos(a),y+2,z+.9*sin(a)],base,.86,1.04,0x4e3846,6);
          f.rod(base,[base[0],h+.52,base[2]],1.08,.86,0xff6c1d,6);
        }
        f.rod([x,top-.6,z],[x,top+.56,z],1.52,1.86,0xff7625,6);
        for (let j=0;j<6;j++) {
          const r=1.44+j*.45;
          f.oval(x+j*.96,top+1+j*2.3,z+sin(j),r,r*.93,r,j<2 ? 0x984f41 : 0x675869,6,4);
        }
      }
    }
  }
  return groups;
}

// Use the same strata at the sulphur seeps and on the instanced outcrops.
function weatherStone(shader) {
  shader.vertexShader = 'varying vec3 rockPoint;\n' + shader.vertexShader.replace('#include <project_vertex>', `
    #ifdef USE_INSTANCING
      rockPoint = (instanceMatrix * vec4(transformed, 1.)).xyz;
    #else
      rockPoint = transformed;
    #endif
    #include <project_vertex>
  `);
  shader.fragmentShader = 'varying vec3 rockPoint; uniform sampler2D stoneMap; uniform float tide, rainfall;\n' + shader.fragmentShader.replace(
    '#include <normal_fragment_maps>', `
    #include <normal_fragment_maps>
    vec2 section = vec2(rockPoint.x + .7*rockPoint.z, rockPoint.y - .6*rockPoint.z);
    vec4 rind = texture2D(stoneMap, section*.104);
    float top = max(0., dot(normal, viewMatrix[1].xyz));
    vec4 streak = texture2D(stoneMap, vec2(.068*section.x, .38*rockPoint.y + .091*rind.a));
    float quartz = smoothstep(.706,.775,streak.a+.12*(rind.g-.5));
    float crack = 1.-smoothstep(.0,.026,abs(rind.r+.22*streak.r-.42));
    diffuseColor.rgb *= .84 + .91*(rind.a-.32) + .7*(streak.r-.5) + .47*(rind.g-.5) - .27*crack;
    diffuseColor.rgb += vec3(.059,.037,.025)*quartz*(.5+top);
    diffuseColor.rgb *= .66+.34*smoothstep(-.07,.46,rockPoint.y-tide*.34);
    vec4 grain = texture2D(stoneMap, section*.43 + streak.ra*.06);
    float wet = max(1.-smoothstep(.06,.62,rockPoint.y-tide*.34), rainfall*(.55+.45*top));
    roughnessFactor = mix(.87-.29*quartz,.26,wet);
    float lichen = smoothstep(.46,.76,grain.a*.57+.43*rind.a)*top;
    diffuseColor.rgb *= (.75+.43*grain.g) * (1.-.28*wet);
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.094,.124,.041),.62*lichen);
    float relief = .038*rind.g+.073*rind.a+.017*quartz-.02*crack+.012*grain.g;
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
    vec3 U = cross(dy,normal), V = cross(normal,dx);
    float det = dot(dx,U);
    vec3 bump = (dFdx(relief)*U + dFdy(relief)*V) * sign(det) / max(.0000001,abs(det));
    normal = normalize(normal - bump * inversesqrt(1.+5.*dot(bump,bump)));
  `);
}

function landmarks(scene, water) {
  const land = new Facets(), shore = new Facets(), marsh = new Facets(), grove = new Facets();
  for (const [x,z,angle] of [[-48,-133,.79],[-162,-148,.8],[-194,-270,1.14],[-343,-196,.78],[-307,-330,1.38]]) {
    let closest, radius=43;
    for (const o of rocks) {
      const d=hypot(x-o.x,z-o.z);
      if (d<radius && o.size>1.45 && height(o.x,o.z)>-.72) {
        closest=o;
        radius=d;
      }
    }
    if (closest) spiralCast(shore,closest,angle);
  }
  for (const { x, z, size } of springs) {
    const bed = height(x, z);
    // Iron-rich seeps surrounded by jagged sulphur deposits. Keep the
    // waist of each outcrop inside the same solid boulder as before.
    land.oval(x, bed, z, size, 1.14-bed, size*.91, 0x774542, 7, 5, .51);
    for (let j = 0; j < 8; j++) {
      const a = x + 2.4*j, dx = size*.67*cos(a), dz = size*.65*sin(a);
      const y = 1.12 + .84*sin(a*3) + .61*cos(a);
      land.oval(x+dx, y*.27, z+dz, size*.53, .72+y*.31, size*.49, j%3 ? 0xa85239 : 0xe78236, 6, 4, .24);
      crystal(land, [x+dx*.79, .01, z+dz*.79], [x+dx*1.24, y+.67, z+dz*1.31],
        .24 + .2*cos(j)**2, 0xe69436, 0xffeb99);
    }
  }

  for (const [i, p] of rocks.entries()) {
    const { x, z, size } = p, h = height(x, z), area = region(x, z);
    if (area === 2 && i % 12 === 0 && size > 1.26 && h < 3) {
      const q = rocks.find(o => region(o.x, o.z) === 2 && Math.abs(o.z - z) < 5 && o.x - x > 8 && o.x - x < 18 && height(o.x,o.z) < 3);
      if (!q) continue;
      // A narrow sea arch carved out under overlapping shelves of limestone.
      for (const a of [p, q]) {
        const base = height(a.x, a.z);
        shore.oval(a.x, base, a.z, a.size, 9-base, a.size*.98, 0x3b5768, 7, 6, .63);
      }
      for (let j = 0; j <= 7; j++) {
        const t = j/7, rise = sin(t*PI), bx = x + (q.x-x)*t, bz = z + (q.z-z)*t;
        const y = 6.5 + 2.82*rise + .43*sin(j*2.4);
        shore.oval(bx, y, bz, 2.12, 2.3 - rise*.6, 2 + .43*sin(j), 0x427180, 7, 4, .51*cos(j));
        shore.oval(bx, y+1.47, bz, 2.21, .97, 1.91, 0x73a3a0, 7, 3, .53*sin(j));
        if (j%3) crystal(shore, [bx,y,bz], [bx+.3,y-3.1,bz+.27], .47, 0x41898c, 0x84ecce);
      }
    }
    if (area === 0 && i % 5 === 0 && size > 1.03) {
      // A crown of fertile fronds with leaning, bead-like spore clusters.
      const crown = h + size*1.48;
      marsh.oval(x, h+size*.39, z, size, size*1.44, size, 0x505d35, 7, 4, .36);
      fern(marsh, 11, new V(x, crown, z), size*1.5);
      for (let j = 0; j < 3; j++) {
        const a = z + j*2.4, top = crown + size*(1.61+.57*sin(a));
        const tip = [x+size*cos(a), top, z+size*sin(a)];
        marsh.rod([x,crown,z],tip,.12,.064,0x81942e);
        for (let k = 0; k < 4; k++) {
          marsh.oval(tip[0]+k*.12*cos(a),top+k*.24,tip[2]+k*.12*sin(a),.29-k*.04,.26,.29-k*.04,
            k%2 ? 0xffc555 : 0xd67526,5,3);
        }
      }
    }
  }
  for (const [i, p] of trees.entries()) {
    if (region(p.x, p.z) !== 1 || i % 8 !== 0) continue;
    const { x, z } = p, h = height(x, z) + 5.1 * p.size;
    grove.rod([x, h - 1.28, z], [x + 2.41, h, z], 0.25, 0.16, 0x5a3a21);
    for (let j = 0; j < 6; j++) {
      const radius = 0.51 + sin(j * 0.61) * 0.56;
      grove.oval(x + 2.16, h - j * 0.36, z, radius, 0.46, radius, j % 2 ? 0xca791d : 0xffb228);
    }
    grove.oval(x + 2.16, h - 1, z + 1.03, 0.3, 0.31, 0.11, 0x392216);
  }
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const mineral = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide });
  mineral.userData.rock = true;
  mineral.customProgramCacheKey = () => 'valley-minerals';
  mineral.onBeforeCompile = shader => {
    shader.uniforms.stoneMap = water.cloudMap;
    shader.uniforms.rainfall = water.rainfall;
    shader.uniforms.tide = water.sea;
    weatherStone(shader);
  };
  const details = [marsh, grove, shore, land, ...outerLandmarks()].map(f =>
    new T.Mesh(f.geometry(), f === land ? mineral : mat));
  for (const m of details) m.castShadow = m.receiveShadow = true;
  scene.add(...details);
  return (x, z) => {
    const { east, south, rim } = divides(x, z);
    details.forEach((m, i) => {
      m.visible = (i % 2 ? east > -230 : east < 230) && (i % 4 < 2 ? south > -265 : south < 265)
        && (i < 4 ? rim < 230 : rim > -230);
    });
  };
}

// A batch is a buffer around the player, not the visible edge. Keep an extra
// stride of instances outside each fade so nothing visible is added or evicted.
const rebuildAt = 5, padding = rebuildAt + 1, compactScale = .74;
const canopy = [78, 102], horizon = [152, 193], scrub = [34, 50], blades = [27, 40];
const bands = {
  treeFern: canopy, glass: canopy, amber: canopy, moss: canopy, conifer: canopy, lycopod: canopy,
  distant: horizon, fir: horizon, farGlass: horizon, snag: horizon, basalt: horizon,
  salt: horizon, shard: horizon, slag: horizon, rock: [97, 130], dust: [42, 61],
  vine: [39, 61], fan: scrub,
  grass: blades, pebbles: blades, chips: scrub, fern: scrub, coral: scrub, flower: scrub,
  agave: scrub, lily: scrub, horsetail: scrub, fungi: scrub, cycad: scrub,
};
const silhouettes = new Set(['distant', 'fir', 'farGlass']);
const flexible = new Set(['vine', 'fan', 'treeFern', 'amber', 'moss', 'conifer', 'lycopod', 'grass', 'fern', 'cycad',
  'flower', 'agave', 'horsetail']);

// Opaque, complementary coverage for both versions of each tree. The same
// screen pixel always belongs to one of them during the handoff. Testing the
// root (not the tip) keeps the transition stable as fronds bend in the wind.
function foliageMaterial(type, uniforms, sky) {
  const dust = type === 'dust';
  const stone = type === 'rock' || type === 'basalt' || type === 'pebbles';
  const mat = dust
    ? new T.MeshBasicMaterial({ color: 0x183627, transparent: true, opacity: 0.25, depthWrite: false })
    : stone ? new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide })
    : new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const [start,end] = bands[type];
  const wind = flexible.has(type);
  const floats = type === 'lily';
  mat.userData.rock = stone;
  mat.userData.groundCover = bands[type] === blades;
  mat.customProgramCacheKey = () => (mat.userData.groundCover ? 'valley-turf-' : 'valley-cover-') + (dust ? 'shadow' : stone ? 'strata' : wind ? 'wind' : floats ? 'pad' : silhouettes.has(type) ? 'skyline' : 'still');
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.uniforms.lowPlant = { value: bands[type] === scrub || bands[type] === blades };
    shader.uniforms.coverBand = { value: new T.Vector4(start, end, ...(silhouettes.has(type) ? canopy : [-2,-1])) };
    shader.vertexShader = `
      uniform bool lowPlant;
      uniform vec2 walker;
      uniform sampler2D brush;
      uniform float tide;
      uniform vec4 coverBand;
      uniform float viewScale, breeze, gust;
      varying vec2 coverage;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec2 place = instanceMatrix[3].xz;
      float range = distance(place, walker) / viewScale;
      coverage = vec2(1. - smoothstep(coverBand.z, coverBand.w, range),
                      1. - smoothstep(coverBand.x, coverBand.y, range));
      ${wind ? `
      float wind = sin(.15*place.x + .42*place.y + breeze*1.62) + .44*sin(.29*place.x + .81*place.y + breeze*3.1);
      float tip = max(0., position.y);
      float flutter = sin(position.x*2.2 + position.z + 5.6*breeze + place.y);
      vec3 breezeOffset = vec3(.083,0.,.047) * (min(tip,1.) + tip*.14) * (wind+.17*flutter) * gust;
      transformed += (breezeOffset * mat3(instanceMatrix)) / instanceMatrix[1].y;
      ` : ''}
      ${floats ? `
      float level = tide * (.34 + .66*smoothstep(35.,108.,min(-place.x,-place.y)));
      transformed.y += (max(level,instanceMatrix[3].y) - instanceMatrix[3].y + .016) / instanceMatrix[1].y;
      ` : ''}
      if (lowPlant) {
        ${wind ? bendStems : ''}
        // Taper to the rooted base. Slightly stagger the distances so a whole
        // hillside of blades doesn't recede in a single visible wave.
        float stagger = 3. * fract(dot(place, vec2(.382,.618)));
        float growth = 1. - smoothstep(coverBand.x, coverBand.y - stagger, range);
        transformed *= vec3(sqrt(growth), growth, sqrt(growth));
        coverage = vec2(0., 1.);
      }
    `);
    shader.fragmentShader = 'varying vec2 coverage;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      ${dust ? 'diffuseColor.a *= coverage.y;' : `
      float coverageNoise = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
      if (coverageNoise < coverage.x || coverageNoise >= coverage.y) discard;
      `}
    `);
    if (stone) weatherStone(shader);
    if (wind) leafSurface(shader, sky);
    // Keep the silhouette of far crowns just below the mist's brightest
    // value so distant pines don't turn into white cutouts against the sky.
    if (silhouettes.has(type)) shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', `
      #include <fog_fragment>
      #ifdef USE_FOG
        gl_FragColor.rgb *= mix(vec3(1.), vec3(.80, .88, .90), fogFactor);
      #endif
    `);
  };
  return mat;
}

// World coordinates alone decide the species, tint and pose. Keep the same
// plants underfoot, including when the quality setting or cell centre changes.
function scatter(a, b) {
  const plants = [];
  const add = (...plant) => plants.push(plant);
  const rng = randomStream((a * 1741523) ^ (b * 3782111));
  for (let i = 0; i < 86; i++) {
    const px = 12 * (a + rng()), pz = 12 * (b + rng()), n = rng(), size = 0.54 + rng() * 0.8;

    const radius = hypot(px, pz);
    if (radius < 72 && (tentPad(px, pz) || campRoad(px, pz) < 1.72 || radius < 6.4 ||
      (abs(px + 7) < 3.2 && abs(pz + 3) < 3.3) ||
      (abs(abs(px) - 12) < 3.8 && abs(pz - 11) < 3.6))) continue;
    if (inDen(px, pz) || lavaDistance(px, pz) < 1.5 || trampled(px, pz)) continue;
    const h = height(px, pz), area = region(px, pz);
    const patch = sin(px*.15 + cos(pz*.17)) * cos(pz*.15) + .58*sin(px*.28 + pz*.086);
    const { meadow, jungle } = habitat(px, pz);
    const camp = meadow > .5;
    if (h < 0) {
      if ((area === 2 || area === 6) && h > -.89 && n < .09) add('coral', px, h, pz, size, px);
      if ((area < 2 || area === 4) && h > -.73 && patch > .4 && n < .27) add('lily', px, h, pz, size, px);
      if (area < 2 && h > -.41 && patch < -.15 && n < .37) add('horsetail', px, h, pz, size, px);
      continue;
    }
    if (camp) {
      if (n < .18 && patch > .16) add('flower', px, h-.043, pz, size, px, patch > .73 ? 0xffcc57 : 0xfff6dd);
      else if (patch > -.94) add('grass', px, h-.04, pz, size*(1.28 + patch*.39), px, patch < 0 ? 0x80c67e : 0xe4f8a4);
    } else if (jungle > .48 + .28 * patch) {
      if (n < .048) add('fan', px, h-.07, pz, size*1.14, px);
      else if (n < .11) add('cycad', px, h-.09, pz, size*1.17, px);
      else if (n < .35) add('fern', px, h-.08, pz, size*(1.29+.37*patch), px, 0xa9eba4);
      else if (n < .84) add('grass', px, h-.06, pz, size, px, 0x76b86c);
    } else if (area === 4) {
      if (n < .036 && patch > .44) add('fungi',px,h-.08,pz,size*1.5,px);
      else if (n < .097 && patch > 0) add('cycad',px,h-.12,pz,size*1.24,px);
      else if (n < .23 && patch > -.32) add('fern',px,h-.06,pz,size*(1.1+.41*patch),px,0xc1f7a7);
      else if (n < .72) add('grass',px,h-.09,pz,size,px,0x7cc989);
    } else if (area === 5) {
      if (n < .032 && patch > .34) add('chips',px,h,pz,size*.27,px);
      else if (n < .094 && patch > -.41) add('flower',px,h-.05,pz,size,px,0xec99ff);
      else if (n < .21) add('fern',px,h-.08,pz,size*.97,px,0x9bc8ff);
      else if (n < .8) add('grass',px,h-.08,pz,size,px,0x8ee1ff);
    } else if (area === 6) {
      if (h < .51 && n < .08 && patch < -.4) add('coral',px,h-.08,pz,size*.65,px);
      else if (n < .077) add('pebbles',px,h-.035,pz,size,px,0xf1f8ff);
      else if (n < .16 && patch > .72) add('grass',px,h-.065,pz,size,px,0xe88791);
    } else if (area === 7) {
      if (n < .057 && patch > .52) add('agave',px,h-.11,pz,size,px,0xff885e);
      else if (n < .116 && patch < .28) add('pebbles',px,h-.08,pz,size,px,0x73577f);
    } else if (h < .58 && n < .31) {
      add('pebbles', px, h, pz, size * .82, px);
    } else if (h < 1.06 && area < 2 && n < .28 && patch > .28) {
      add('horsetail', px, h-.14, pz, size * .87, px);
    } else if (area === 3) {
      if (n < .086 && patch > -.28) add('agave',px,h-.09,pz,size,px);
      else if (n < .2 ) add('pebbles',px,h-.03,pz,size,px,0xef9977);
      else if (patch > .26 && n < .74) add('grass',px,h-.12,pz,size*1.21,px,0xff9649);
    } else if (n < .06 && patch > .1) {
      add('flower', px, h-.053, pz, size, px, area === 2 ? 0xf0c5ff : 0xffffff);
    } else if (n < .112 && patch > .31 && area < 2) {
      add(n < .089 ? 'cycad' : 'fan', px, h-.073, pz, size * 1.08, px);
    } else if (n < .143 + max(0,patch)*.104) {
      add('fern', px, h-.045, pz, size * (area === 0 ? 1.21 : .84), px,
        area === 2 ? 0x83e2ff : 0xffffff);
    } else if (patch > -.98) {
      const shade = area === 1 ? 0xffb756 :
        area === 2 ? 0x65daba : patch < -.17 ? 0x68b283 : 0xe2ef9a;
      add('grass', px, h - .032, pz, size*(1.22+patch*.35), px, shade);
      // Uneven colonies, with tall heads at the wet margins and young
      // shoots in their lee. Reuse the same six-triangle grass batch.
      if (patch > .12 && n < .68) {
        const qx = px + .51*cos(pz*2.3), qz = pz + .53*sin(px);
        const y = height(qx,qz);
        if (y > .12 && !trampled(qx,qz)) add('grass',qx,y-.06,qz,size*.89,pz,0x80bd87);
      }
    }
  }
  return plants;
}

// Dense detail near the camera and much cheaper silhouettes at the treeline.
export function makeLandscape(scene, atlas = foliageAtlas()) {
  const water = pondSurface();
  const { illuminate, haze, skyUniforms } = atmosphere(scene, water.uniforms);
  const weatherFXUpdate = weatherFX(scene), updateLandmarks = landmarks(scene, water.uniforms);
  const life = new T.Group();
  life.name = 'Ambient wildlife';
  scene.add(life);
  const erupt = volcano(scene, water.uniforms.cloudMap), storm = tempest(scene);
  const overstory = canopyLife(life, scene.fog.color), animals = understory(life);
  const eruption = { value: 0 };
  const flows = lava(scene, water.uniforms.cloudMap, eruption);
  const groundMaterial = new T.MeshStandardMaterial({ vertexColors: true });
  const roots = rootShadows(groundMaterial);
  const sediment = gorgeGround(groundMaterial, water.uniforms);
  // A little grit for the banks and broken strata for the high red cliffs.
  // The texture stays in world space as the camera and streamed cells move.
  groundMaterial.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec4 biome; varying vec4 habitatMix; varying vec3 groundPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      groundPoint = position;
      habitatMix = biome;
    `);
    Object.assign(shader.uniforms, roots.uniforms);
    shader.uniforms.eruption = eruption;
    shader.fragmentShader = 'uniform float eruption; varying vec4 habitatMix; varying vec3 groundPoint;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = groundPoint.xz;

      if (habitatMix.z > 0.) {
        // Hairline incandescent seams in the rock. The dark, grooved
        // surface stays solid, including along the lip of the crater.
        float heat = habitatMix.x * habitatMix.y * habitatMix.z;
        float cracks = sin(p.x*.59 + p.y*.34 + sin(p.y*1.38)) + sin(groundPoint.y*.61 + p.y*.21);
        cracks += .22*sin(3.51*p.x + .48*p.y) + .09*sin(5.1*p.y);
        float vent = eruption * (1. - smoothstep(40.,170.,distance(p,vec2(581.,-568.))));
        float glow = (1.-smoothstep(.008,.062+.19*vent,abs(cracks))) * smoothstep(.17,.71,sin(p.y*.082-p.x*.15));
        heat *= smoothstep(10.,16.,distance(p,vec2(${den.x}.,${den.z}.)));
        diffuseColor.rgb += vec3(.72,.12,.012) * heat * glow * (1. + vent*2.);
      }
    `);
    sediment(shader);
  };
  const breeze = { value: 0 }, gust = { value: 0 };
  const walker = { value: new T.Vector2() }, viewScale = { value: 0 };
  const field = brushField();
  const brush = { value: field.texture };
  groundMaterial.addEventListener('dispose', () => field.texture.dispose());
  const foliage = type => foliageMaterial(type, { walker, viewScale, breeze, gust, brush, tide: water.uniforms.sea, stoneMap: water.uniforms.cloudMap, rainfall: water.uniforms.rainfall }, skyUniforms);
  const leafy = new Set(['vine', 'fan', 'conifer', 'fir', 'amber', 'moss', 'treeFern', 'cycad', 'fern', 'grass', 'lycopod', 'agave', 'distant']);
  const gorge = gorgeFlora(scene, type => ({ material: foliage(type), range: bands[type][1] }), atlas);
  const gorgePlants = scene.children.filter(mesh => mesh.isInstancedMesh && mesh.name.startsWith('Gorge '));
  const groups = new Map(), ground = new Map(), matrix = new T.Object3D(), tint = new T.Color();
  for (const [type, count] of Object.entries({
    vine: 90, fan: 140, treeFern: 270, glass: 220, farGlass: 600, salt: 320, shard: 190, chips: 90, slag: 380, snag: 140,
    amber: 240, moss: 270, conifer: 190, rock: 510, basalt: 220, lycopod: 160,
    distant: 840, fir: 210, grass: 4200, fern: 950, coral: 190, flower: 280, dust: 920,
    agave: 320, lily: 180, horsetail: 280, fungi: 90, cycad: 180, pebbles: 360,
  })) {
    const mat = foliage(type);
    if (leafy.has(type)) {
      mat.map = atlas;
      mat.alphaTest = .36;
    }
    const mesh = new T.InstancedMesh(vegetation(type === 'chips' ? 'shard' : type), mat, count);
    mesh.name = type;
    mesh.castShadow = bands[type] === canopy || type === 'basalt' || type === 'rock';
    mesh.receiveShadow = !silhouettes.has(type) && type !== 'dust';
    mesh.count = 0;
    mesh.frustumCulled = false;
    groups.set(type, mesh);
    scene.add(mesh);
  }
  // Dense patches used to drop the tail of a type's buffer, including plants
  // beside the miner. Grow just that batch and reuse its geometry and material.
  function grow(old) {
    const mesh = new T.InstancedMesh(old.geometry, old.material, old.count * 2);
    mesh.name = old.name;
    mesh.castShadow = old.castShadow;
    mesh.receiveShadow = old.receiveShadow;
    mesh.frustumCulled = false;
    mesh.count = old.count;
    mesh.instanceMatrix.array.set(old.instanceMatrix.array);
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count * 3), 3);
    mesh.instanceColor.array.set(old.instanceColor.array);
    old.removeFromParent();
    old.dispose();
    groups.set(mesh.name, mesh);
    scene.add(mesh);
    return mesh;
  }
  function add(type, x, y, z, size, angle = 0, color = 0xffffff, rise = 1) {
    let mesh = groups.get(type);
    if (mesh.count === mesh.instanceMatrix.count) mesh = grow(mesh);
    matrix.position.set(x, y, z);
    matrix.scale.set(size, size * rise, size);
    matrix.rotation.y = angle;
    matrix.updateMatrix();
    mesh.setMatrixAt(mesh.count, matrix.matrix);
    mesh.setColorAt(mesh.count++, tint.setHex(color));
  }
  function batch(x, z, scale) {
    for (const m of groups.values()) m.count = 0;
    haze.begin(x, z);
    const radius = band => band[1] * scale + padding;
    const far = radius(horizon) ** 2, near = radius(canopy) ** 2;
    const distant = (canopy[0] * compactScale - padding) ** 2;
    const shade = radius(bands.dust) ** 2, stones = radius(bands.rock) ** 2;
    const range = radius(scrub), underTrees = (range + 4) ** 2;
    for (const list of [trees, rocks]) for (const o of list) {
      const d = (o.x - x) ** 2 + (o.z - z) ** 2;
      if (d > far) continue;
      const h = height(o.x, o.z), area = o.jungle ? 0 : region(o.x, o.z);
      if (list === trees) {
        if (d < 100 ** 2 && area !== 7 && sin(o.x * 2.7) > -.21) {
          const rise = (area === 1 ? 13 : 9) * o.size;
          haze.shaft(o.x - 2.3*o.size, h + rise, o.z + 1.9*o.size, rise + 1.1);
        }
        if (area === 7) add('snag',o.x,h,o.z,o.size,o.x);
        else if (d >= distant) {
          if (o.jungle) add('distant',o.x,h,o.z,o.size*1.23,o.x,0x409c68);
          else if (area === 3) add('fir',o.x,h,o.z,o.size,o.x);
          else if (area === 5) add('farGlass',o.x,h,o.z,o.size,o.x);
          else add('distant',o.x,h,o.z,o.size*(area === 1 ? 1.45 : area === 4 ? 1.16 : .92),o.x, area === 1 ? 0xff9821 : 0x3a946b);
        }
        if (d <= near && area !== 7) {
          const old = sin(o.x * .18) + .6 * cos(o.z * .38) > (area === 0 ? .36 : 1.05);
          const type = o.jungle && !old ? (o.x % 3 > 1 ? 'moss' : 'treeFern')
            : old && area < 3 ? 'lycopod' : ['moss','amber','moss','conifer','treeFern','glass','moss','snag'][area];
          add(type, o.x, h, o.z, o.size, o.x, 0xffffff, o.jungle ? 1.21 : 1);
          const humid = area < 2 || area === 4;
          if (humid && d < radius(bands.vine) ** 2 && cos(o.z*1.73) > -.47) {
            add('vine',o.x,h,o.z,o.size,o.x,area === 1 ? 0xffce7f : 0xffffff,area === 1 ? 1.47 : 1);
          }
          if (humid && d < underTrees) {
            for (let i = 0; i < 8; i++) {
              const a = i*2.4 + o.z, radius = o.r + 1.26 + .78*cos(o.x+i);
              const px = o.x + radius*sin(a), pz = o.z + radius*cos(a);
              const base = height(px,pz);
              if (base <= .31) continue;
              if (i > 5) add('fan',px,base-.066,pz,1.02+.4*sin(a),a);
              else add(i === 0 ? 'fungi' : 'fern', px, base - .044, pz, .94 + .23*cos(a), a);
            }
          }
        }
      } else if (springs.has(o) || rootedRocks.has(o)) continue;
      else if (area === 3 && o.size > 1.35) {
        const rise = .52 + .39 * cos(o.x * .1) + .42 * sin(o.z) ** 2;
        add('basalt', o.x, h, o.z, o.size, o.x, h < 0 ? 0xaba1bd : 0xffffff, max(.39, rise));
      } else if (area === 5 && o.size > 1.23) add('shard', o.x, h, o.z, o.size, o.x);
      else if (area === 6 && o.size > 1.07) add('salt', o.x, h, o.z, o.size, o.x);
      else if (area === 7 && o.size > 1.31) add('slag', o.x, h, o.z, o.size, o.x);
      else if (d < stones) add('rock', o.x, h, o.z, o.size, o.x,
        [0x697350, 0x8d6043, 0x5b818e, 0x534151, 0x426545, 0x62598b, 0xefdebf, 0x574352][area]);
      if (d < shade && h > 0 && abs(height(o.x+1,o.z)-h) + abs(height(o.x,o.z+1)-h) < .18) {
        add('dust', o.x, h + .021, o.z, o.size * (list === trees ? 2.1 : 1.6));
      }
    }

    const active = new Set(), small = radius(blades) ** 2;
    for (let a = floor((x - range) / 12); a <= floor((x + range) / 12); a++) {
      for (let b = floor((z - range) / 12); b <= floor((z + range) / 12); b++) {
        const key = a * 1000 + b;
        active.add(key);
        if (!patches.has(key)) patches.set(key, scatter(a, b));
        for (const plant of patches.get(key)) {
          const [type, px, , pz] = plant;
          const d = (px - x) ** 2 + (pz - z) ** 2;
          if (d <= (bands[type] === blades ? small : range ** 2)) add(...plant);
        }
      }
    }
    for (const key of patches.keys()) if (!active.has(key)) patches.delete(key);
    roots.begin(x,z);
    for (const mesh of gorgePlants) roots.stamp(mesh);
    for (const mesh of groups.values()) {
      if (!silhouettes.has(mesh.name)) roots.stamp(mesh);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  const patches = new Map();
  let prevX = Infinity, prevZ = Infinity, prevScale;
  function terrain(x, z, scale) {
    const keep = new Set(), r = 193 * scale;
    for (let a = floor((x - r) / CELL); a <= floor((x + r) / CELL); a++) {
      for (let b = floor((z - r) / CELL); b <= floor((z + r) / CELL); b++) {
        const cx = (a + 0.5) * CELL, cz = (b + 0.5) * CELL;
        if (hypot(cx - x, cz - z) > r + CELL * 0.62 || max(abs(cx), abs(cz)) > LIMIT + CELL) continue;
        const key = a * 1000 + b;
        keep.add(key);
        if (!ground.has(key)) {
          const mesh = new T.Mesh(groundCell(a, b), groundMaterial);
          mesh.receiveShadow = true;
          if (mesh.geometry.userData.wet) {
            const surface = new T.Mesh(mesh.geometry, water);
            surface.renderOrder = 2;
            mesh.add(surface);
          }
          ground.set(key, mesh);
          scene.add(mesh);
        }
      }
    }
    for (const [k, mesh] of ground) if (!keep.has(k)) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      ground.delete(k);
    }
  }
  // Ease the sky across a district boundary without delaying gameplay,
  // lightning or tide samples. A fresh arrival sees the local front at once.
  let wind = 0, ash = 0, fog = 0;
  return (x, z, time, day, weather, low, reduced, dt = 1/60, s = {}, quality = 'auto') => {
    const rate = reduced || (x - prevX) ** 2 + (z - prevZ) ** 2 > 40 ** 2 ? 1 : dt;
    const approach = (from, to) => from + max(-rate, min(rate, to - from));
    wind = approach(wind, s.gale || 0);
    ash = approach(ash, s.volcanic || 0);
    fog = approach(fog, weather === 'mist' ? 1 : 0);
    s = { ...s, gale: wind, volcanic: ash, fog };
    const cinematic = quality === 'cinematic', ultra = cinematic || quality === 'ultra';
    water.uniforms.quality.value = low ? 0 : cinematic ? 4 : ultra ? 3 : quality === 'high' ? 2 : 1;
    illuminate(x, z, time, day, weather, low, s, reduced || !!s.den);
    eruption.value = s.volcanic || 0;
    flows(x, z, time, low, reduced);
    const sheltered = s.den?.depth > 0.1;
    weatherFXUpdate(x, z, time, weather, reduced || sheltered, eruption.value);
    storm(x, z, time, s, low, reduced || sheltered);
    erupt(x, z, time, s, low, reduced);
    overstory(x, z, time, s, low, reduced);
    animals(x, z, time, s, low, reduced);
    updateLandmarks(x, z);
    breeze.value = time;
    gust.value = reduced ? 0 : .63 + 1.55 * (s.gale || 0);
    water.uniforms.sea.value = s.sea || 0;
    water.uniforms.rainfall.value = s.gale || 0;
    water.uniforms.chop.value = (s.surge || 0) * .5 + (s.gale || 0) * .45;
    water.uniforms.clock.value = reduced ? 0 : time;
    water.uniforms.light.value = (.21 + .79 * water.uniforms.daylight.value) * (1 - .58 * (s.gale || 0));
    walker.value.set(x, z);
    field.update(x, z, dt, s, reduced);
    // Hold the larger buffer until the last high-detail plant has faded.
    // Walking and quality changes both drive the shader at render frequency.
    const target = low ? compactScale : ultra ? 1.19 : 1;
    const delta = target - viewScale.value, step = .24 * dt;
    viewScale.value = !viewScale.value || abs(delta) <= step ? target : viewScale.value + Math.sign(delta) * step;
    // Retain each discrete buffer until its outermost instances have faded.
    const scale = max(target, viewScale.value) > 1 ? 1.19 : viewScale.value === compactScale && low ? compactScale : 1;
    if ((x - prevX) ** 2 + (z - prevZ) ** 2 < rebuildAt ** 2 && scale === prevScale) return;
    terrain(x, z, scale);
    gorge(x, z, scale);
    batch(x, z, scale);
    prevScale = scale; prevX = x; prevZ = z;
  };
}
