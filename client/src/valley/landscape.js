// Briar Isle's atmospheric sky, instanced foliage and faceted ground, rebuilt in
// world-space cells. Only the neighbourhood around a miner is generated.
import * as T from 'three';
import { height, region, LIMIT, MAX_WADE, TERRAIN_STEP, randomStream, trees, rocks } from '../../../server/valley/land.js';
import { Facets } from './facets.js';

const { sin, cos, PI, min, max, abs, hypot, floor } = Math;
const V = T.Vector3;
const tau = PI * 2;
const polar = (a, r, y) => new V(sin(a) * r, y, cos(a) * r);
const campRoad = (x, z) => {
  const d = hypot(x, z);
  return min(abs(d - 19), abs(d - 49), abs(x), abs(z), abs(abs(x) - abs(z)) / 1.414);
};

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
  return (x, z, time, day, weather, low) => {
    const angle = (day - 0.25) * tau, noon = max(0, sin(angle)), lit = min(1, max(0, sin(angle) * 2.5 + 0.48));
    const dusk = max(0, 1 - abs(sin(angle)) * 4);
    const rain = weather === 'storm' || weather === 'rain', mist = weather === 'mist';
    const skyData = sky.material.uniforms;
    skyData.skyTop.value.setHex(0x102044).lerp(tint.setHex(rain ? 0x617e9b : 0x1788d6), lit);
    skyData.horizon.value.setHex(0x576b91).lerp(tint.setHex(rain ? 0xb5c4ca : 0xcfedf0), lit)
      .lerp(tint.setHex(0xffad71), dusk * 0.85);
    if (weather === 'rift') skyData.skyTop.value.lerp(tint.setHex(0xdd68ff), 0.63);
    skyData.daylight.value = lit;
    skyData.sun.value.set(cos(angle) * 0.65 + 0.28, 0.135 + abs(sin(angle)) * 0.107, -1);
    scene.fog.color.copy(skyData.horizon.value);
    scene.fog.density = (mist ? 0.018 : rain ? 0.013 : 0.0084) * (low ? 1.19 : 1);
    sun.position.set(42 + cos(angle) * 22, 46 + noon * 27, 26);
    sun.color.setHex(0xbbccff).lerp(tint.setHex(0xffdfa5), lit);
    sun.intensity = (rain ? 0.78 : 1) * (0.96 + lit * 1.21);
    skyLight.color.setHex(0x99b7fe).lerp(tint.setHex(0xebfbff), lit);
    skyLight.groundColor.setHex(0x819bb8).lerp(tint.setHex(0xd4c49b), lit);
    skyLight.intensity = 1.68 + 0.24 * lit;
    ridge.position.set(x * 0.95, 0, z * 0.95);
    bank.position.set(x, 0, z);
    bank.rotation.y = time * 0.0013;
    bank.material.color.copy(scene.fog.color).lerp(tint.setHex(0xffffff), lit * 0.77);
    ridge.material.color.copy(bank.material.color);
  };
}

function blade(f, angle, origin, length, reach, width, c, tip) {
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

function vegetation(type) {
  const f = new Facets();
  const rng = randomStream(1619);
  if (type === 'amber' || type === 'moss' || type === 'conifer') {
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
  else if (type === 'obelisk') {
    f.rod([0, -0.48, 0], [0.25, 4.32, 0], 1.2, 0.61, 0x3b3441, 6);
    f.rod([0.25, 4.32, 0], [0.29, 4.87, 0], 0.6, 0.39, 0x674e58, 6);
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
  const count = CELL / step + 1, tint = new T.Color(), mix = new T.Color();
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
    if (d < 96) {
      tint.lerp(mix.setHex(0x80b74d), min(1, (96 - d) * 0.047));
      const path = max(0, min(1, (3 + noise * 0.48 - campRoad(x, z)) / 1.9, (92 - d) / 17));
      tint.lerp(mix.setHex(0xd4ab68), max(path, min(1, max(0, (12.1 - d) * 0.43))));
    }
    const shade = max(abs(x),abs(z)) > LIMIT ? 1 : undergrowth[((z+LIMIT) * shadowStride + x+LIMIT)/step];
    tint.multiplyScalar((1 + noise * .135) * shade);
    if (y < 0) g.userData.wet = true;
    positions.push(x, y, z);
    colors.push(tint.r, tint.g, tint.b);
    if (i && j) {
      const k = j * count + i;
      indices.push(k - count - 1, k - 1, k, k, k - count, k - count - 1);
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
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
      wade: { value: MAX_WADE },
    },
    vertexShader: `
      varying vec3 sampleAt;
      #include <fog_pars_vertex>
      void main() {
        sampleAt = position;
        vec4 mvPosition = viewMatrix * vec4(position.x,0.,position.z,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 sampleAt;
      uniform float clock, light, wade;
      #include <fog_pars_fragment>
      void main() {
        float depth = -sampleAt.y;
        if(depth < 0.) discard;
        vec2 p = sampleAt.xz;
        float wave = sin(p.x*.63 + sin(p.y*.57 - clock*.59) + clock*.82);
        float small = sin(p.y*3. + p.x*.43 + sin(p.x*1.27+clock)) + cos(p.y*2.5 - clock*1.72);
        float glints = smoothstep(1.67,1.98,small + wave*.24);
        float lip = depth + small*.024;
        float foam = (1. - smoothstep(.02,.065,abs(lip - .102))) * (.52 + wave*.36);
        float dark = smoothstep(wade-.11,wade+.07,lip);
        float t = .32 + small*.044 + wave*.08;
        vec3 blue = mix(vec3(.027,.52,.45),vec3(.015,.085,.19),dark);
        vec3 red = mix(vec3(.86,.21,.037),vec3(.18,.014,.028),dark);
        vec3 rgb = mix(blue,red,smoothstep(60.,110.,p.x)*smoothstep(-22.,52.,-p.y));
        float grazing = pow(1.-max(0.,normalize(cameraPosition-vec3(p.x,0.,p.y)).y),4.);
        rgb = mix(rgb*(t+.71),vec3(.51,.79,.86),grazing*.34);
        rgb = mix(rgb,vec3(.91,.99,1.),foam);
        gl_FragColor = vec4((rgb+glints*.53)*light, .46 + dark*.44 + foam*.29 + glints*.26);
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
  return (x, z, time, kind, reduced) => {
    const raining = kind === 'rain' || kind === 'storm';
    particles.visible = !reduced;
    if (reduced) return;
    const n = raining ? 510 : 92;
    particles.position.set(x, height(x, z) - 0.32, z);
    particles.material.color.setHex(raining ? 0xd7efff : kind === 'rift' ? 0xff8cff : 0xffed87);
    particles.material.size = raining ? 0.056 : 0.083;
    geo.setDrawRange(0, n);
    for (let i = 0; i < n; i++) {
      const j = i * 3, y = pos[j + 1];
      positions.setXYZ(i, pos[j] + 0.61 * sin(i + time * 0.71),
        raining ? 17 - (y + time * 12) % 17 : y * 0.4 + 0.66 * cos(time * 0.8 + i), pos[j + 2]);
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
function landmarks(scene) {
  const foam = [], land = new Facets(), shore = new Facets(), marsh = new Facets(), grove = new Facets();
  const rock = 0x403749, rust = 0x99512d;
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
  const pools = rocks.filter(o => region(o.x, o.z) === 3 && height(o.x, o.z) < 0 && o.size > 1.21);
  const gates = [];
  for (const p of pools) {
    if (gates.some(q => hypot(p.x - q.x, p.z - q.z) < 51)) continue;
    gates.push(p);
    const { x, z, size } = p, top = 8 + size * 3.1;
    const bank = rocks.find(o => hypot(o.x - x, o.z - z) < 39 && height(o.x, o.z) > 6);
    if (!bank) continue;
    const y = max(top, height(bank.x, bank.z) + 2);
    const a = [bank.x, y, bank.z], b = [x, top, z];
    land.rod([bank.x, height(bank.x, bank.z), bank.z], a, 0.89, 0.81, rock, 7);
    land.rod(a, b, 1.51, 1.32, rust, 10);
    land.rod([x, top + 1.26, z], [x, top - 2.73, z], 1.62, 1.45, rock, 9);
    for (let k = 0; k < 3; k++) {
      land.rod([x, top - k, z], [x, top - k - 0.26, z], 1.74, 1.72, 0xe1792f, 9);
    }
    const column = new T.Mesh(new T.CylinderGeometry(1.26, size * 1.13, top - 1.96, 13, 1, true),
      new T.ShaderMaterial({
        side: T.DoubleSide, fog: true, uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), time: { value: 0 } },
        vertexShader: `
          varying vec2 stream;
          #include <fog_pars_vertex>
          void main() {
            stream = uv;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `
          varying vec2 stream;
          uniform float time;
          #include <fog_pars_fragment>
          void main() {
            float bands = sin(stream.y*45. + time*12. + 4.*cos(stream.x*44.));
            vec3 rgb = mix(vec3(.63,.048,.006), vec3(1.,.56,.13), smoothstep(.36,.96,bands));
            gl_FragColor = vec4(rgb,1.);
            #include <colorspace_fragment>
            #include <fog_fragment>
          }`,
      }));
    column.position.set(x, (top - 2.77) / 2, z);
    scene.add(column);
    foam.push(column);
    for (let j = 0; j < 12; j++) {
      const a = j * 2.4;
      land.oval(x + size * cos(a), 0.11, z + size * sin(a), 0.71, 0.54, 0.71, j % 3 ? 0xe97828 : 0xffcf82, 6, 4);
    }
  }

  for (const [i, p] of rocks.entries()) {
    const { x, z, size } = p, h = height(x, z), area = region(x, z);
    if (area === 2 && i % 12 === 0 && size > 1.26 && h < 3) {
      const q = rocks.find(o => region(o.x, o.z) === 2 && Math.abs(o.z - z) < 5 && o.x - x > 8 && o.x - x < 18 && height(o.x,o.z) < 3);
      if (!q) continue;
      for (const a of [p, q]) {
        shore.rod([a.x, height(a.x, a.z) - 0.48, a.z], [a.x, 6.9, a.z], a.size, a.size * 1.52, 0x345067, 7);
      }
      shore.rod([x, 7.82, z], [q.x, 7, q.z], 3.14, 2.72, 0x396378, 7);
      for (let j = 1; j < 8; j++) {
        const bx = x + (q.x - x) * j / 8, bz = z + (q.z - z) * j / 8;
        shore.rod([bx, 5.48, bz], [bx, 4.52 - 0.73 * sin(j), bz], 0.44, 0, 0x6debe1, 5);
      }
    }
    if (area === 0 && i % 5 === 0 && size > 1.03) {
      marsh.box(x, h + 0.97, z, size * 1.76, 1.91, size * 1.47, rust, 0.32);
      for (const side of [-1,1]) {
        marsh.rod([x + side * 0.55, h + 1.04, z], [x + side * 0.79, h + 3.7, z], 0.39, 0.36, 0x4e5256);
        marsh.oval(x + side * 0.79, h + 3.7, z, 0.41, 0.107, 0.41, 0x282d3a);
      }
      fern(marsh, 7, new V(x, h + 1.96, z), 1.9);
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
  const details = [marsh, grove, shore, land].map(f => new T.Mesh(f.geometry(), mat));
  scene.add(...details);
  return (x, z, t) => {
    details.forEach((m, i) => { m.visible = (i % 2 ? x > -150 : x < 150) && (i < 2 ? z > -150 : z < 150); });
    for (const spray of foam) {
      spray.visible = hypot(x - spray.position.x, z - spray.position.z) < 149;
      spray.material.uniforms.time.value = t;
    }
  };
}

// Dense detail near the camera and much cheaper silhouettes at the treeline.
export function makeLandscape(scene) {
  const sky = atmosphere(scene), weatherFXUpdate = weatherFX(scene), updateLandmarks = landmarks(scene);
  const groundMaterial = new T.MeshLambertMaterial({ vertexColors: true });
  // A little grit for the banks and broken strata for the high red cliffs.
  // The texture stays in world space as the camera and streamed cells move.
  groundMaterial.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 groundPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      groundPoint = position;
    `);
    shader.fragmentShader = 'varying vec3 groundPoint;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = groundPoint.xz;
      vec2 cell = floor(p*3.8 + sin(p.yx*1.85));
      float fleck = fract(sin(dot(cell, vec2(7.942,14.162)))*1225.33);
      float grain = smoothstep(.75,.99,fleck) * (1.-smoothstep(8.,36.,length(vViewPosition)));
      float sandstone = smoothstep(4.,19.,groundPoint.y) * smoothstep(0.,80.,-p.y) * smoothstep(0.,80.,p.x);
      float seam = smoothstep(.67,.88,sin(groundPoint.y*1.78 + .053*p.x + sin(p.y*.11)));
      diffuseColor.rgb *= 1. - grain*.23 - seam*sandstone*.18;
    `);
  };
  const foliage = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const water = pondSurface();
  // Blades bend near their tips. Keep bases, rocks and the collision geometry still.
  const leaves = foliage.clone();
  const breeze = { value: 0 }, gust = { value: 0 };
  leaves.customProgramCacheKey = () => 'valley-wind';
  leaves.onBeforeCompile = shader => {
    shader.uniforms.breeze = breeze;
    shader.uniforms.gust = gust;
    shader.vertexShader = 'uniform float breeze, gust;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec2 place = instanceMatrix[3].xz;
      float wind = sin(.15*place.x + .42*place.y + breeze*1.62) + .44*sin(.29*place.x + .81*place.y + breeze*3.1);
      float tip = max(0., position.y);
      transformed.xz += vec2(.083,.047) * (min(tip,1.) + tip*.14) * wind * gust;
    `);
  };
  const groups = new Map(), ground = new Map(), matrix = new T.Object3D(), tint = new T.Color();
  for (const [type, count] of Object.entries({
    amber: 240, moss: 270, conifer: 190, rock: 510, obelisk: 220, lycopod: 160,
    distant: 840, fir: 210, grass: 4200, fern: 860, coral: 190, flower: 210, dust: 920,
    agave: 280, lily: 180, horsetail: 280, fungi: 90, cycad: 145, pebbles: 280,
  })) {
    const mat = type === 'dust' ? new T.MeshBasicMaterial({ color: 0x183627, transparent: true, opacity: 0.25, depthWrite: false }) : foliage;
    const wave = ['amber', 'moss', 'conifer', 'lycopod', 'grass', 'fern', 'cycad', 'flower', 'agave', 'horsetail'].includes(type);
    const m = new T.InstancedMesh(vegetation(type), wave ? leaves : mat, count);
    m.count = 0;
    m.frustumCulled = false;
    groups.set(type, m);
    scene.add(m);
  }
  function add(type, x, y, z, size, angle = 0, color = 0xffffff) {
    const mesh = groups.get(type);
    if (mesh.count >= mesh.instanceMatrix.count) return;
    matrix.position.set(x, y, z);
    matrix.scale.setScalar(size);
    matrix.rotation.y = angle;
    matrix.updateMatrix();
    mesh.setMatrixAt(mesh.count, matrix.matrix);
    mesh.setColorAt(mesh.count++, tint.setHex(color));
  }
  function batch(x, z, low) {
    for (const m of groups.values()) m.count = 0;
    const near = low ? 70 : 102;
    for (const list of [trees, rocks]) for (const o of list) {
      const d = (o.x - x) ** 2 + (o.z - z) ** 2;
      if (d > (low ? 162 : 204) ** 2) continue;
      const h = height(o.x, o.z), area = region(o.x, o.z);
      if (list === trees) {
        if (d > near ** 2) {
          if (area === 3) add('fir',o.x,h,o.z,o.size,o.x);
          else add('distant',o.x,h,o.z,o.size*(area === 1 ? 1.45 : .92),o.x, area === 1 ? 0xff9821 : 0x3a946b);
        }
        else {
          const old = sin(o.x * .18) + .6 * cos(o.z * .38) > (area === 0 ? .36 : 1.05);
          const type = old && area !== 3 ? 'lycopod' : ['moss', 'amber', 'moss', 'conifer'][area];
          add(type, o.x, h, o.z, o.size, o.x);
          if (area < 2 && d < 45 ** 2) {
            for (let i = 0; i < 4; i++) {
              const a = i*2.4 + o.z, radius = o.r + 1.26 + .78*cos(o.x+i);
              const px = o.x + radius*sin(a), pz = o.z + radius*cos(a);
              const base = height(px,pz);
              if (base > .31) add(i===0 ? 'fungi' : 'fern', px, base - .044, pz, .94 + .23*cos(a), a);
            }
          }
        }
      } else if (area === 3 && o.size > 1.35) add('obelisk', o.x, h, o.z, o.size, o.x);
      else if (d < 128 ** 2) add('rock', o.x, h, o.z, o.size, o.x, [0x697350, 0x8d6043, 0x5b818e, 0x534151][area]);
      if (d < 65 ** 2 && h > 0 && abs(height(o.x+1,o.z)-h) + abs(height(o.x,o.z+1)-h) < .18) {
        add('dust', o.x, h + .021, o.z, o.size * (list === trees ? 2.1 : 1.6));
      }
    }

    // Scatter in small deterministic patches. The nearest plants stay put as cells roll past.
    const range = low ? 37 : 54;
    for (let a = floor((x - range) / 12); a <= floor((x + range) / 12); a++) {
      for (let b = floor((z - range) / 12); b <= floor((z + range) / 12); b++) {
        const rng = randomStream((a * 1741523) ^ (b * 3782111));
        for (let i = 0; i < 68; i++) {
          const px = 12 * (a + rng()), pz = 12 * (b + rng()), n = rng(), size = 0.54 + rng() * 0.8;
          const d = (px - x) ** 2 + (pz - z) ** 2;
          if (d > range ** 2 || d < 5 || hypot(px, pz) < 72 && (campRoad(px, pz) < 2.4 || hypot(px, pz) < 10.9)) continue;
          const h = height(px, pz), area = region(px, pz);
          const patch = sin(px*.15 + cos(pz*.17)) * cos(pz*.15) + .58*sin(px*.28 + pz*.086);
          const camp = hypot(px,pz) < 75;
          const near = d < range ** 2 * .59;
          if (h < 0) {
            if (area === 2 && h > -.89 && n < .09) add('coral', px, h, pz, size, px);
            if (area < 2 && h > -.73 && patch > .4 && n < .27) add('lily', px, .016, pz, size, px);
            if (area < 2 && h > -.41 && patch < -.15 && n < .37) add('horsetail', px, h, pz, size, px);
            continue;
          }
          if (h < .58 && n < .31 && near) {
            add('pebbles', px, h, pz, size * .82, px);
          } else if (h < 1.06 && area < 2 && n < .28 && patch > .28) {
            add('horsetail', px, h-.14, pz, size * .87, px);
          } else if (!camp && area === 3) {
            if (n < .086 && patch > -.28) add('agave',px,h-.09,pz,size,px);
            else if (n < .2 && near) add('pebbles',px,h-.03,pz,size,px,0xef9977);
            else if (patch > .26 && near && n < .74) add('grass',px,h-.12,pz,size*1.21,px,0xff9649);
          } else if (n < .06 && patch > .1) {
            add('flower', px, h-.053, pz, size, px, area === 2 ? 0xf0c5ff : 0xffffff);
          } else if (n < .112 && !camp && patch > .31 && area < 2) {
            add('cycad', px, h-.073, pz, size * 1.08, px);
          } else if (n < .143 + max(0,patch)*.104) {
            add('fern', px, h-.045, pz, size * (!camp && area === 0 ? 1.21 : .84), px,
              !camp && area === 2 ? 0x83e2ff : 0xffffff);
          } else if (near && patch > -.98) {
            const shade = !camp && area === 1 ? 0xffb756 :
              !camp && area === 2 ? 0x65daba : patch < -.17 ? 0x68b283 : 0xe2ef9a;
            add('grass', px, h - .084, pz, size*(1+patch*.23), px, shade);
          }
        }
      }
    }
    for (const mesh of groups.values()) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  let prevX = Infinity, prevZ = Infinity, prevLow;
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
  return (x, z, time, day, weather, low, reduced) => {
    sky(x, z, time, day, weather, low);
    weatherFXUpdate(x, z, time, weather, reduced);
    updateLandmarks(x, z, time);
    breeze.value = time;
    gust.value = reduced ? 0 : weather === 'storm' ? 1.5 : .63;
    water.uniforms.clock.value = time;
    water.uniforms.light.value = max(0.54, sin((day - 0.25) * tau));
    if ((x - prevX) ** 2 + (z - prevZ) ** 2 < 25 && low === prevLow) return;
    terrain(x, z, low);
    batch(x, z, low);
    prevLow = low; prevX = x; prevZ = z;
  };
}
