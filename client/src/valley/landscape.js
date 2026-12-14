// Briar Isle's atmospheric sky, instanced foliage and faceted ground, rebuilt in
// world-space cells. Only the neighbourhood around a miner is generated.
import * as T from 'three';
import { height, region, CORE_LIMIT, LIMIT, MAX_WADE, TERRAIN_STEP, randomStream, trees, rocks, plots } from '../../../server/valley/land.js';
import { Facets } from './facets.js';
import { volcano } from './volcano.js';
import { tempest } from './tempest.js';
import { canopyLife } from './canopy.js';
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
const plotGround = (x, z) => plots.some(p => abs(x - p.x) <= 14 && abs(z - p.z) <= 14);

function atmosphere(scene) {
  const sun = new T.DirectionalLight(0xffe6b5, 2.14);
  const skyLight = new T.HemisphereLight(0xebfbff, 0xd4b5a1, 1.82);
  const sky = new T.Mesh(new T.SphereGeometry(30, 28, 20), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    uniforms: {
      skyTop: { value: new T.Color() }, horizon: { value: new T.Color() },
      sun: { value: new V() }, daylight: { value: 1 },
    },
    vertexShader: `
      varying vec3 skyDir;
      void main() {
        skyDir = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
      }`,
    fragmentShader: `
      varying vec3 skyDir;
      uniform vec3 skyTop, horizon, sun;
      uniform float daylight;
      void main() {
        vec3 n = normalize(skyDir);
        vec3 rgb = mix(horizon,skyTop,smoothstep(-.1,.44,n.y));
        float d = distance(n,normalize(sun));
        rgb += mix(vec3(.31,.57,1.),vec3(1.,.84,.4),daylight) *
           (.50 * exp(-9.*d) + (1.-smoothstep(.036,.040,d))*1.65);
        if (n.y > .02 && daylight < .99) {
          vec2 field = n.xz / (n.y + .31) * 116.;
          vec2 cell = floor(field);
          float star = fract(sin(dot(cell,vec2(41.3,19.17)))*9532.472);
          float dotLight = 1.-smoothstep(.034,.18,length(fract(field)-.5));
          rgb += (1.-daylight)*step(.966,star)*smoothstep(.035,.26,n.y)*dotLight*vec3(.77,.92,1.);
        }
        gl_FragColor = vec4(rgb,1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  const rng = randomStream(13194), peaks = new Facets(), clouds = new Facets();
  for (let i = 0; i < 28; i++) {
    const a = i * 2.4, c = polar(a, 351, 39 + rng() * 94), r = 12 + rng() * 23;
    for (let j = -2; j <= 2; j++) {
      const w = r * (1 - abs(j) * 0.23);
      const x = c.x + j * r * cos(a), z = c.z - j * r * sin(a);
      clouds.oval(x, c.y, z, w * 1.44, w * 0.62, w * 1.42, 0xc0dcef, 7, 4);
      clouds.oval(x, c.y + 0.42 * w, z, w * 1.34, w * (0.76 + rng()), w * 1.36, 0xfffef4, 8, 5);
    }
  }
  for (let ring = 0; ring < 2; ring++) {
    const cols = [];
    for (let j = 0; j < 96; j++) {
      const a = j * tau / 96;
      const r = 258 + 75 * ring, h = 11 + rng() * 27 + 12 * ring + (j % 7 === 3 ? 19 : 0);
      cols.push([polar(a, r - 17, -58), polar(a, r, h * 0.33), polar(a + rng() * 0.031, r + 14, h * 0.82),
        polar(a + 0.04, r + 23, h)]);
    }
    for (let j = 0; j < cols.length; j++) {
      const p = cols[j], q = cols[(j + 1) % cols.length];
      for (let k = 0; k < 3; k++) {
        const c = (ring ? [0xaac9dc, 0x91b9d4, 0xb7d4e0] : [0x6faca6, 0x69a1ad, 0x83b3b9])[k];
        peaks.tri(p[k], q[k], q[k + 1], c, 0.87 + 0.13 * rng());
        peaks.tri(p[k], p[k + 1], q[k + 1], c);
      }
    }
  }
  const bank = new T.Mesh(clouds.geometry(), new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide }));
  const ridge = new T.Mesh(peaks.geometry(), bank.material.clone());
  scene.add(sky, bank, ridge, sun, skyLight);
  scene.fog = new T.FogExp2(0xc4e6ec, 0.0091);
  const tint = new T.Color();
  return (x, z, time, day, weather, low, forecast, reduced) => {
    const angle = (day - 0.25) * tau, noon = max(0, sin(angle)), lit = min(1, max(0, sin(angle) * 2.5 + 0.48));
    const dusk = max(0, 1 - abs(sin(angle)) * 4);
    const { gale = 0, volcanic = 0 } = forecast;
    const flash = reduced || weather === 'ash' ? 0 : forecast.flash || 0;
    const mist = weather === 'mist';
    const skyData = sky.material.uniforms;
    skyData.skyTop.value.setHex(0x102044).lerp(tint.setHex(0x1788d6), lit);
    skyData.horizon.value.setHex(0x576b91).lerp(tint.setHex(0xcfedf0), lit)
      .lerp(tint.setHex(0xffad71), dusk * 0.85);
    if (weather === 'rift') skyData.skyTop.value.lerp(tint.setHex(0xdd68ff), 0.63);
    const fringe = min(1, max(0, (max(abs(x),abs(z)) - CORE_LIMIT + 24) / 84));
    if (fringe) {
      const haze = [0x7bc191, 0xb1a2ed, 0xffecc5, 0xe59065][region(x, z) % 4];
      skyData.horizon.value.lerp(tint.setHex(haze), (.18 + .39 * lit) * fringe * min(1,abs(x)/55,abs(z)/55));
    }
    skyData.skyTop.value.lerp(tint.setHex(0x222e4d), gale).lerp(tint.setHex(0x4a3042), volcanic);
    skyData.horizon.value.lerp(tint.setHex(0x7295a5), gale).lerp(tint.setHex(0xff9b5c), volcanic * .93);
    if (flash) skyData.horizon.value.lerp(tint.setHex(0xe5f9fe), flash * .22);
    skyData.daylight.value = lit;
    skyData.sun.value.set(cos(angle) * 0.65 + 0.28, 0.135 + abs(sin(angle)) * 0.107, -1);
    scene.fog.color.copy(skyData.horizon.value);
    scene.fog.density = (mist ? 0.0165 : 0.0084 + .005 * gale + .003 * volcanic) * (low ? 1.19 : 1);
    sun.position.set(42 + cos(angle) * 22, 46 + noon * 27, 26);
    sun.color.setHex(0xbbccff).lerp(tint.setHex(0xffdfa5), lit);
    sun.color.lerp(tint.setHex(0xff8742), volcanic);
    sun.intensity = (1 - .53 * gale) * (.96 + lit * 1.21) + flash * .48;
    skyLight.color.setHex(0x99b7fe).lerp(tint.setHex(0xebfbff), lit);
    skyLight.groundColor.setHex(0x819bb8).lerp(tint.setHex(0xd4c49b), lit);
    skyLight.color.lerp(tint.setHex(0xb1c6e4), gale).lerp(tint.setHex(0xffc89b), volcanic);
    skyLight.intensity = 1.68 + 0.24 * lit - gale * .35 + flash * .26;
    ridge.position.set(x * 0.95, 0, z * 0.95);
    bank.position.set(x, 0, z);
    bank.rotation.y = time * 0.0013;
    bank.material.color.copy(scene.fog.color).lerp(tint.setHex(0xffffff), lit * 0.77);
    bank.material.color.lerp(tint.setHex(0x3b4961), gale).lerp(tint.setHex(0xab6351), volcanic);
    ridge.material.color.copy(bank.material.color);
  };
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
  if (type === 'treeFern') {
    // Paired pinnae along arching fronds, with dangling clusters of spores.
    f.rod([0, -1.32, 0], [0, 9.8, 0], .63, .51, 0x4e4937, 7);
    for (let j = 0; j < 9; j++) {
      const a = j * 2.4, l = 4.6 + 1.6 * rng();
      const spine = (u, v = 0) => polar(a, l*u, 9.7 + 6*u - (4 + j*.58)*u*u)
        .add(polar(a + PI/2, v, -abs(v)*.48));
      for (let k = 0; k < 8; k++) {
        const u = k/8, mid = spine(u), next = spine(u+.132), c = k > 4 ? 0x8bcb47 : j%2 ? 0x297052 : 0x1a7954;
        for (const side of [-1, 1]) {
          const edge = spine(u + .22, side * (.9 - u * .62));
          f.tri(mid, next, edge, c, side === 1 ? 1 : .73);
        }
      }
      if (j % 2) continue;
      const base = spine(.19), tip = base.clone().add(new V(0, -2.5-rng()*1.8, 0));
      f.rod(base.toArray(),tip.toArray(), .075, .05, 0x584c1f, 3);
      f.oval(tip.x, tip.y, tip.z, .33, .77, .33, j % 4 ? 0xffbd40 : 0xff8740, 5, 3);
    }
  } else if (type === 'glass' || type === 'farGlass') {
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
  } else if (type === 'amber' || type === 'moss' || type === 'conifer') {
    const amber = type === 'amber', pine = type === 'conifer';
    const wood = amber ? 0x783820 : 0x644938, height = amber ? 14 : pine ? 10 : 8;
    f.rod([0, -0.85, 0], [0.23, height * 0.63, 0], 0.65, 0.36, wood, 8);
    f.rod([0.23, height * 0.61, 0], [-0.28, height, 0], 0.36, 0.23, wood, 7);
    for (let j = 0; j < 5; j++) {
      const a = j * 2.4;
      f.rod([0, 1.6, 0], [1.56 * cos(a), -0.21, 1.56 * sin(a)], 0.24, 0.09, wood);
      if (pine) {
        f.rod([0, 3 + j * 1.55, 0], [0, 7 + j * 1.55, 0], 2.55 - j * 0.26, 0, [0x384b44, 0x546249, 0x8c6835][j % 3], 8);
        continue;
      }
      const x = 2.3 * cos(a), z = 2.3 * sin(a), h = height * (0.68 + j * 0.083);
      f.rod([0, h - 2.26, 0], [x, h, z], 0.27, 0.13, wood);
      if (amber) {
        f.oval(x, h + 0.57, z, 3.16, 1.82, 3.13, [0xb67321, 0xe69929, 0xd05c16, 0xcf9727, 0xf4be47][j], 6, 4);
        f.rod([x, h, z], [x, h - 4.6 - rng() * 2, z], 0.084, 0.028, 0x4f5c29);
        f.oval(0.54 * cos(a), 1.6 + j * 0.71, 0.54 * sin(a), 0.31, 0.76, 0.25, 0xffb429, 6, 4);
      } else {
        for (let k = 0; k < 7; k++) blade(f, k * 2.4, new V(x, h, z), 2.25, 1.37 - k * 0.36, 0.58, 0x13614f, 0x60af44);
        f.rod([x, h - 0.56, z], [x, h + 1.75, z], 0.37, 0.08, 0xbdcb50);
      }
    }
  } else if (type === 'lycopod') {
    // Spore cones on whorls of branches, with scales up the trunk.
    for (let j = 0; j < 3; j++) {
      const t = j * 2.4, x = j ? cos(t) * 1.87 : 0, z = j ? sin(t) * 1.87 : 0;
      const h = 11.6 - j * 1.63;
      f.rod([0, j ? 3 : -1.8, 0], [x, h, z], j ? 0.38 : 0.72, 0.13, 0x665139, 7);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        blade(f, a, new V(x, h - .78, z), 2.87, i * .37 - 1.54, .42, 0x276d4e, 0xb0da5a);
      }
      f.rod([x, h - 0.7, z], [x, h + 1.08, z], .31, .08, 0xf7aa3c, 5);
    }
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4;
      f.rod([0, 2, 0], [1.76 * cos(a), -0.6, 1.76 * sin(a)], .33, .12, 0x494037, 4);
      f.rod([0, 2.4 + k * .69, 0], [0, 2.57 + k * .69, 0], .67 - k * .032, .57 - k * .026, 0xd4a358, 7);
    }
  } else if (type === 'cycad') {
    f.rod([0, -.18, 0], [0, .71, 0], .25, .18, 0x985c2e);
    // Paired leaflets curl away from a long, arching central vein.
    for (let j = 0; j < 6; j++) {
      const a = 2.4*j;
      const frond = (u, v = 0) => polar(a, 1.51*u, .63 + 1.15*u - (1.32-j*.13)*u*u)
        .add(polar(a + PI/2, v, -abs(v)*.38));
      for (let i = 0; i < 6; i++) {
        const u = i*.16, c = i > 3 ? 0x9bc74b : 0x35834e;
        const here = frond(u), next = frond(u+.17);
        for (const side of [-1,1]) {
          const edge = frond(u+.31, side*(.27 - .14*u));
          f.tri(here, next, edge, c, side > 0 ? 1.14 : .78);
        }
      }
    }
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
  } else if (type === 'agave') {
    fern(f, 12, new V(), .89, 0x794451, 0xff9e52);
    f.rod([0,.12,0],[.08,1.58,0],.044,.036,0xf89438);
    f.rod([.08,1.58,0],[.11,1.97,0],.16,.03,0xffdd57);
  } else if (type === 'pebbles') {
    for (let j=0;j<4;j++) f.oval(.42*cos(2.4*j),.034,.48*sin(2.4*j),.32-j*.042,.18-j*.022,.21,0xc2aa91,4,2);
  } else if (type === 'fern') fern(f);
  else if (type === 'grass') {
    for (let j = 0; j < 4; j++) {
      const a = j * 2.4;
      f.tri(polar(a, 0.22, 0), polar(a + 1.2, 0.18, 0), polar(a, 0.38, 0.34 + j * 0.07), 0x9eca53);
    }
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
  } else if (type === 'distant') {
    f.rod([0, -1, 0], [0, 7, 0], .56, .29, 0x7c5539, 4);
    for (let i = 0; i < 3; i++) {
      const x = 1.64*cos(i*2.4), z = 1.64*sin(i*2.4);
      f.oval(x, 6.9 + i*.88, z, 3.21, 2.32, 3.18, 0xe6d894, 5, 3);
    }
  } else if (type === 'fir') {
    f.rod([0,-1,0],[0,10,0],.57,.22,0x624435,4);
    f.rod([0,4,0],[0,11,0],2.72,0,0x43594a,6);
    f.rod([0,8,0],[0,13,0],2.13,0,0x657a45,6);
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
  const radius = (tree ? 5.7 : 1.8) * p.size;
  const x = p.x - (tree ? p.size : .46), z = p.z - (tree ? p.size * 1.54 : .38);
  const span = Math.ceil(radius / step);
  const ix = Math.round((x + LIMIT) / step), iz = Math.round((z + LIMIT) / step);
  for (let i = max(0, ix-span); i <= min(shadowStride - 1, ix+span); i++) {
    for (let j = max(0, iz-span); j <= min(shadowStride - 1, iz+span); j++) {
      const d = ((i * step - x - LIMIT) ** 2 + (j * step - z - LIMIT) ** 2) / radius ** 2;
      if (d > 1) continue;
      const key = j * shadowStride + i;
      undergrowth[key] = max(.36, undergrowth[key] * (.46 + .54*d));
    }
  }
}

// Shared edge samples are identical between cells, including at the shallows.
function groundCell(cx, cz) {
  const g = new T.BufferGeometry(), positions = [], colors = [], indices = [];
  const count = CELL / step + 1, tint = new T.Color(), mix = new T.Color(), outer = new T.Color();
  for (let j = 0; j < count; j++) for (let i = 0; i < count; i++) {
    const x = cx * CELL + i * step, z = cz * CELL + j * step, y = height(x, z);
    const d = hypot(x, z), area = region(x, z);
    const noise = sin(x * 0.54 + z * 0.16) * cos(z * 0.42) + sin(x * 0.13 - z * 0.29);
    // Soft ecotones hide the edges between biomes. Moisture gathers in
    // low hollows and red scree gives way to streaks of basalt up high.
    const north = min(1,max(0,.5 - z/39 + noise*.083)), east = min(1,max(0,.5 + x/43 + noise*.08));
    tint.setHex(0x709c3f).lerp(mix.setHex(0x317e73), north);
    tint.lerp(mix.setHex(0xaf8839), east * (1 - north));
    tint.lerp(mix.setHex(0xab553c), east * north);
    const patch = sin(x*.15 + cos(z*.17)) * cos(z*.15) + .58*sin(x*.28 + z*.086);
    tint.lerp(mix.setHex(area === 3 ? 0xed7439 : 0x48612c), max(0,patch)*.21);
    if (y > 8) tint.lerp(mix.setHex(area === 3 ? 0x553e4d : 0x726543), min(.88, (y - 8) * .045));
    if (y < 1.12) tint.lerp(mix.setHex(area === 3 ? 0xd78047 : 0xf4d998), 1 - max(0, y / 1.12));
    if (y < -.1) tint.lerp(mix.setHex(area === 3 ? 0x732927 : 0x297980), min(1, .06-y*.88));
    const fringe = min(1, max(0, .5 + (max(abs(x),abs(z)) - CORE_LIMIT) / 54 + noise*.05));
    if (fringe > 0) {
      outer.setHex(0x246343).lerp(mix.setHex(0xe3ceb6), north);
      outer.lerp(mix.setHex(0x66639a), east * (1 - north));
      outer.lerp(mix.setHex(0x453844), east * north);
      const quadrant = area % 4;
      const streak = max(0,patch) * .34;
      outer.lerp(mix.setHex([0x94af3d, 0x3898ac, 0xf6f9de, 0x952f25][quadrant]), streak);
      if (quadrant === 3) outer.lerp(mix.setHex(0x292634), min(.79,max(0,y-27)*.038));
      if (y < 1.25) outer.lerp(mix.setHex(quadrant === 2 ? 0xfff2ce : 0xdaa674), 1 - max(0, y / 1.25));
      if (y < -.1) outer.lerp(mix.setHex(quadrant === 2 ? 0x398ba9 : 0x297980), min(1,.06-y*.88));
      const trail = min(1, max(0, (4.6 + noise*.51 - abs(abs(x)-abs(z))) * .36));
      if (trail) outer.lerp(mix.setHex([0xb48b50, 0xa395b3, 0xffebbc, 0xab6042][quadrant]), .56 * trail);
      tint.lerp(outer, fringe);
    }
    if (d < 96) {
      tint.lerp(mix.setHex(0x80b74d), min(1, (96 - d) * 0.047));
      if (plotGround(x, z)) tint.lerp(mix.setHex(0xbe9657), 0.49 + noise * 0.19);
      const path = max(0, min(1, (3 + noise * 0.48 - campRoad(x, z)) / 1.9, (92 - d) / 17));
      tint.lerp(mix.setHex(0xd4ab68), max(path, min(1, max(0, (12.1 - d) * 0.43))));
    }
    const shade = max(abs(x),abs(z)) > LIMIT ? 1 : undergrowth[((z+LIMIT) * shadowStride + x+LIMIT)/step];
    tint.multiplyScalar((1 + noise * .135) * shade);
    if (y < 1.05) g.userData.wet = true;
    positions.push(x, y, z);
    colors.push(tint.r, tint.g, tint.b);
    if (i && j) {
      const k = j * count + i;
      indices.push(k - count - 1, k - 1, k, k, k - count, k - count - 1);
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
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
  g.computeVertexNormals();
  return g;
}

// Reuse the ground vertices, flattened at sea level in the vertex shader.
// Interpolating the bed gives a precise line between the grassy banks, pale
// knee-deep gravel bars and the darker channels that stop the miner.
function pondSurface() {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog), clock: { value: 0 }, light: { value: 1 },
      wade: { value: MAX_WADE }, sea: { value: 0 }, chop: { value: 0 },
    },
    vertexShader: `
      varying vec3 sampleAt;
      attribute float froth;
      varying float spring;
      uniform float sea;
      #include <fog_pars_vertex>
      void main() {
        float level = sea * (.34 + .66*smoothstep(35.,108.,min(-position.x,-position.z)));
        sampleAt = vec3(position.x,level-position.y,position.z);
        spring = froth;
        vec4 mvPosition = viewMatrix * vec4(position.x,level,position.z,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 sampleAt;
      varying float spring;
      uniform float clock, light, wade, chop;
      #include <fog_pars_fragment>
      void main() {
        float depth = sampleAt.y;
        if(depth < 0.) discard;
        vec2 p = sampleAt.xz;
        float wave = sin(p.x*.63 + sin(p.y*.57 - clock*.59) + clock*.82);
        float small = sin(p.y*3. + p.x*.43 + sin(p.x*1.27+clock)) + cos(p.y*2.5 - clock*1.72);
        float glints = smoothstep(1.67,1.98,small + wave*.24);
        float lip = depth + small*.024;
        float foam = (1. - smoothstep(.02,.065,abs(lip - .102))) * (.52 + wave*.36);
        float crest = sin(p.x*.7 + p.y*1.3 - clock*3.6 + wave*1.7) + small*.33;
        foam = max(foam,chop*smoothstep(1.02,1.6,crest)*.72);
        if (spring > 0.) {
          float ripple = sin(25.*spring + clock*3.7 + .56*small);
          foam = max(foam,spring*smoothstep(.42,.92,ripple + .33*wave));
        }
        float dark = smoothstep(wade-.08,wade+.05,depth);
        float t = .32 + small*.044 + wave*.08;
        vec3 blue = mix(vec3(.027,.52,.45),vec3(.015,.085,.19),dark);
        vec3 red = mix(vec3(.86,.21,.037),vec3(.18,.014,.028),dark);
        vec3 rgb = mix(blue,red,smoothstep(60.,110.,p.x)*smoothstep(-22.,52.,-p.y));
        float brine = smoothstep(${CORE_LIMIT}.,${CORE_LIMIT + 50}.,max(-p.x,-p.y)) * smoothstep(0.,32.,min(-p.x,-p.y));
        rgb = mix(rgb,mix(vec3(.12,.73,.85),vec3(.042,.095,.24),dark),brine);
        float grazing = pow(1.-max(0.,normalize(cameraPosition-vec3(p.x,0.,p.y)).y),4.);
        rgb = mix(rgb*(t+.71),vec3(.51,.79,.86),grazing*.34);
        rgb = mix(rgb,vec3(.91,.99,1.),foam);
        gl_FragColor = vec4((rgb+glints*.53)*light, .42 + dark*.32 + foam*.28 + glints*.23);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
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
  particles.frustumCulled = false;
  scene.add(particles);
  return (x, z, time, kind, reduced, volcanic) => {
    const raining = kind === 'rain' || kind === 'storm';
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
      positions.setXYZ(i, pos[j] + .61 * sin(i + time * .71), drift, pos[j + 2]);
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

function landmarks(scene) {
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
  const details = [marsh, grove, shore, land, ...outerLandmarks()].map(f => new T.Mesh(f.geometry(), mat));
  scene.add(...details);
  return (x, z) => {
    const extent = max(abs(x),abs(z));
    details.forEach((m, i) => {
      m.visible = (i % 2 ? x > -150 : x < 150) && (i % 4 < 2 ? z > -150 : z < 150)
        && (i < 4 ? extent < CORE_LIMIT + 150 : extent > CORE_LIMIT - 150);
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
  grass: blades, pebbles: blades, chips: scrub, fern: scrub, coral: scrub, flower: scrub,
  agave: scrub, lily: scrub, horsetail: scrub, fungi: scrub, cycad: scrub,
};
const silhouettes = new Set(['distant', 'fir', 'farGlass']);
const flexible = new Set(['treeFern', 'amber', 'moss', 'conifer', 'lycopod', 'grass', 'fern', 'cycad',
  'flower', 'agave', 'horsetail']);

// Opaque, complementary coverage for both versions of each tree. The same
// screen pixel always belongs to one of them during the handoff. Testing the
// root (not the tip) keeps the transition stable as fronds bend in the wind.
function foliageMaterial(type, uniforms) {
  const dust = type === 'dust';
  const mat = dust
    ? new T.MeshBasicMaterial({ color: 0x183627, transparent: true, opacity: 0.25, depthWrite: false })
    : new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const [start,end] = bands[type];
  const wind = flexible.has(type);
  const floats = type === 'lily';
  mat.customProgramCacheKey = () => 'valley-cover-' + (dust ? 'shadow' : wind ? 'wind' : floats ? 'pad' : 'still');
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.uniforms.lowPlant = { value: bands[type] === scrub || bands[type] === blades };
    shader.uniforms.coverBand = { value: new T.Vector4(start, end, ...(silhouettes.has(type) ? canopy : [-2,-1])) };
    shader.vertexShader = `
      uniform bool lowPlant;
      uniform vec2 walker;
      uniform vec3 brush[4];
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
      transformed.xz += vec2(.083,.047) * (min(tip,1.) + tip*.14) * wind * gust;
      ` : ''}
      ${floats ? `
      float level = tide * (.34 + .66*smoothstep(35.,108.,min(-place.x,-place.y)));
      transformed.y += (max(level,instanceMatrix[3].y) - instanceMatrix[3].y + .016) / instanceMatrix[1].y;
      ` : ''}
      if (lowPlant) {
        ${wind ? `
        // Bend stems in world space, then undo the instance rotation.
        if (range < 21. && gust > 0.) {
          vec2 motion = vec2(0.);
          for (int i=0; i<4; i++) {
            vec2 away = place - brush[i].xy;
            float d = length(away);
            motion += away / max(.34,d) * (1.-smoothstep(.1,brush[i].z,d));
          }
          vec3 offset = vec3(motion.x,-.38*min(1.,length(motion)),motion.y);
          transformed += (offset * mat3(instanceMatrix)) * min(1.,tip) * .54 / instanceMatrix[1].y;
        }
        ` : ''}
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
      float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
      if (grain < coverage.x || grain >= coverage.y) discard;
      `}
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
  for (let i = 0; i < 68; i++) {
    const px = 12 * (a + rng()), pz = 12 * (b + rng()), n = rng(), size = 0.54 + rng() * 0.8;

    const radius = hypot(px, pz);
    if (radius < 72 && (plotGround(px, pz) || campRoad(px, pz) < 2.4 || radius < 10.9 ||
      (abs(abs(px) - 12) < 3.8 && abs(pz - 11) < 3.6))) continue;
    const h = height(px, pz), area = region(px, pz);
    const patch = sin(px*.15 + cos(pz*.17)) * cos(pz*.15) + .58*sin(px*.28 + pz*.086);
    const camp = radius < 75;
    if (h < 0) {
      if ((area === 2 || area === 6) && h > -.89 && n < .09) add('coral', px, h, pz, size, px);
      if ((area < 2 || area === 4) && h > -.73 && patch > .4 && n < .27) add('lily', px, h, pz, size, px);
      if (area < 2 && h > -.41 && patch < -.15 && n < .37) add('horsetail', px, h, pz, size, px);
      continue;
    }
    if (area === 4) {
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
    } else if (!camp && area === 3) {
      if (n < .086 && patch > -.28) add('agave',px,h-.09,pz,size,px);
      else if (n < .2 ) add('pebbles',px,h-.03,pz,size,px,0xef9977);
      else if (patch > .26 && n < .74) add('grass',px,h-.12,pz,size*1.21,px,0xff9649);
    } else if (n < .06 && patch > .1) {
      add('flower', px, h-.053, pz, size, px, area === 2 ? 0xf0c5ff : 0xffffff);
    } else if (n < .112 && !camp && patch > .31 && area < 2) {
      add('cycad', px, h-.073, pz, size * 1.08, px);
    } else if (n < .143 + max(0,patch)*.104) {
      add('fern', px, h-.045, pz, size * (!camp && area === 0 ? 1.21 : .84), px,
        !camp && area === 2 ? 0x83e2ff : 0xffffff);
    } else if (patch > -.98) {
      const shade = !camp && area === 1 ? 0xffb756 :
        !camp && area === 2 ? 0x65daba : patch < -.17 ? 0x68b283 : 0xe2ef9a;
      add('grass', px, h - .084, pz, size*(1+patch*.23), px, shade);
    }
  }
  return plants;
}

// Dense detail near the camera and much cheaper silhouettes at the treeline.
export function makeLandscape(scene) {
  const sky = atmosphere(scene), weatherFXUpdate = weatherFX(scene), updateLandmarks = landmarks(scene);
  const life = new T.Group();
  life.name = 'Ambient wildlife';
  scene.add(life);
  const erupt = volcano(scene), storm = tempest(scene);
  const overstory = canopyLife(life, scene.fog.color), animals = understory(life);
  const eruption = { value: 0 };
  const groundMaterial = new T.MeshLambertMaterial({ vertexColors: true });
  // A little grit for the banks and broken strata for the high red cliffs.
  // The texture stays in world space as the camera and streamed cells move.
  groundMaterial.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 groundPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      groundPoint = position;
    `);
    shader.uniforms.eruption = eruption;
    shader.fragmentShader = 'uniform float eruption; varying vec3 groundPoint;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = groundPoint.xz;
      vec2 cell = floor(p*3.8 + sin(p.yx*1.85));
      float fleck = fract(sin(dot(cell, vec2(7.942,14.162)))*1225.33);
      float grain = smoothstep(.75,.99,fleck) * (1.-smoothstep(8.,36.,length(vViewPosition)));
      float sandstone = smoothstep(4.,19.,groundPoint.y) * smoothstep(0.,80.,-p.y) * smoothstep(0.,80.,p.x);
      float seam = smoothstep(.67,.88,sin(groundPoint.y*1.78 + .053*p.x + sin(p.y*.11)));
      diffuseColor.rgb *= 1. - grain*.23 - seam*sandstone*.18;
      if (max(p.x,-p.y) > ${CORE_LIMIT}. && min(p.x,-p.y) > 0.) {
        // Hairline incandescent seams in the rock. The dark, grooved
        // surface stays solid, including along the lip of the crater.
        float heat = smoothstep(${CORE_LIMIT}.,${CORE_LIMIT + 84}.,max(p.x,-p.y)) * smoothstep(0.,54.,min(p.x,-p.y));
        float cracks = sin(p.x*.59 + p.y*.34 + sin(p.y*1.38)) + sin(groundPoint.y*.61 + p.y*.21);
        cracks += .22*sin(3.51*p.x + .48*p.y) + .09*sin(5.1*p.y);
        float vent = eruption * (1. - smoothstep(40.,170.,distance(p,vec2(581.,-568.))));
        float glow = (1.-smoothstep(.008,.062+.19*vent,abs(cracks))) * smoothstep(.17,.71,sin(p.y*.082-p.x*.15));
        diffuseColor.rgb += vec3(.72,.12,.012) * heat * glow * (1. + vent*2.);
      }
    `);
  };
  const water = pondSurface();
  const breeze = { value: 0 }, gust = { value: 0 };
  const walker = { value: new T.Vector2() }, viewScale = { value: 0 };
  const brush = { value: Array.from({length: 4}, () => new T.Vector3(0, 0, 1)) };
  const groups = new Map(), ground = new Map(), matrix = new T.Object3D(), tint = new T.Color();
  for (const [type, count] of Object.entries({
    treeFern: 270, glass: 220, farGlass: 600, salt: 320, shard: 190, chips: 90, slag: 380, snag: 140,
    amber: 240, moss: 270, conifer: 190, rock: 510, basalt: 220, lycopod: 160,
    distant: 840, fir: 210, grass: 4200, fern: 950, coral: 190, flower: 280, dust: 920,
    agave: 320, lily: 180, horsetail: 280, fungi: 90, cycad: 180, pebbles: 360,
  })) {
    const mat = foliageMaterial(type, { walker, viewScale, breeze, gust, brush, tide: water.uniforms.sea });
    const mesh = new T.InstancedMesh(vegetation(type === 'chips' ? 'shard' : type), mat, count);
    mesh.name = type;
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
    const radius = band => band[1] * scale + padding;
    const far = radius(horizon) ** 2, near = radius(canopy) ** 2;
    const distant = (canopy[0] * compactScale - padding) ** 2;
    const shade = radius(bands.dust) ** 2, stones = radius(bands.rock) ** 2;
    const range = radius(scrub), underTrees = (range + 4) ** 2;
    for (const list of [trees, rocks]) for (const o of list) {
      const d = (o.x - x) ** 2 + (o.z - z) ** 2;
      if (d > far) continue;
      const h = height(o.x, o.z), area = region(o.x, o.z);
      if (list === trees) {
        if (area === 7) add('snag',o.x,h,o.z,o.size,o.x);
        else if (d >= distant) {
          if (area === 3) add('fir',o.x,h,o.z,o.size,o.x);
          else if (area === 5) add('farGlass',o.x,h,o.z,o.size,o.x);
          else add('distant',o.x,h,o.z,o.size*(area === 1 ? 1.45 : area === 4 ? 1.16 : .92),o.x, area === 1 ? 0xff9821 : 0x3a946b);
        }
        if (d <= near && area !== 7) {
          const old = sin(o.x * .18) + .6 * cos(o.z * .38) > (area === 0 ? .36 : 1.05);
          const type = old && area < 3 ? 'lycopod' : ['moss','amber','moss','conifer','treeFern','glass',null,'snag'][area];
          add(type, o.x, h, o.z, o.size, o.x);
          if (area < 2 && d < underTrees) {
            for (let i = 0; i < 4; i++) {
              const a = i*2.4 + o.z, radius = o.r + 1.26 + .78*cos(o.x+i);
              const px = o.x + radius*sin(a), pz = o.z + radius*cos(a);
              const base = height(px,pz);
              if (base > .31) add(i===0 ? 'fungi' : 'fern', px, base - .044, pz, .94 + .23*cos(a), a);
            }
          }
        }
      } else if (springs.has(o)) continue;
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
    for (const mesh of groups.values()) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  const patches = new Map();
  let prevX = Infinity, prevZ = Infinity, prevScale;
  function terrain(x, z, low) {
    const keep = new Set(), r = low ? 144 : 193;
    for (let a = floor((x - r) / CELL); a <= floor((x + r) / CELL); a++) {
      for (let b = floor((z - r) / CELL); b <= floor((z + r) / CELL); b++) {
        const cx = (a + 0.5) * CELL, cz = (b + 0.5) * CELL;
        if (hypot(cx - x, cz - z) > r + CELL * 0.62 || max(abs(cx), abs(cz)) > LIMIT + CELL) continue;
        const key = a * 1000 + b;
        keep.add(key);
        if (!ground.has(key)) {
          const mesh = new T.Mesh(groundCell(a, b), groundMaterial);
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
  return (x, z, time, day, weather, low, reduced, dt = 1/60, s = {}) => {
    sky(x, z, time, day, weather, low, s, reduced);
    eruption.value = s.volcanic || 0;
    weatherFXUpdate(x, z, time, weather, reduced, eruption.value);
    storm(x, z, time, s, low, reduced);
    erupt(x, z, time, s, low, reduced);
    overstory(x, z, time, s, low, reduced);
    animals(x, z, time, s, low, reduced);
    updateLandmarks(x, z);
    breeze.value = time;
    gust.value = reduced ? 0 : .63 + 1.55 * (s.gale || 0);
    water.uniforms.sea.value = s.sea || 0;
    water.uniforms.chop.value = (s.surge || 0) * .5 + (s.gale || 0) * .45;
    water.uniforms.clock.value = reduced ? 0 : time;
    water.uniforms.light.value = max(0.54, sin((day - 0.25) * tau));
    walker.value.set(x, z);
    brush.value[0].set(x, z, 1.33);
    let slot = 1;
    const sweep = (a, radius) => {
      if (slot >= 4 || a.altitude > .65 || abs(x - a.x) > 13 || abs(z - a.z) > 13) return;
      brush.value[slot++].set(a.x, a.z, radius);
    };
    for (const w of s.wilds || []) sweep(w, 2.1);
    for (const p of s.players || []) {
      if (p.partner?.hp) sweep(p.partner, 1.37);
      if (p.id !== s.me) sweep(p, 1.33);
    }
    while (slot < 4) brush.value[slot++].set(999, 999, 1);
    // Hold the larger buffer until the last high-detail plant has faded.
    // Walking and quality changes both drive the shader at render frequency.
    const target = low ? compactScale : 1;
    const delta = target - viewScale.value, step = .24 * dt;
    viewScale.value = !viewScale.value || abs(delta) <= step ? target : viewScale.value + Math.sign(delta) * step;
    const scale = low && viewScale.value === compactScale ? compactScale : 1;
    if ((x - prevX) ** 2 + (z - prevZ) ** 2 < rebuildAt ** 2 && scale === prevScale) return;
    terrain(x, z, scale === compactScale);
    batch(x, z, scale);
    prevScale = scale; prevX = x; prevZ = z;
  };
}
