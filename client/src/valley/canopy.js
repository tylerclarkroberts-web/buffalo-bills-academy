import * as T from 'three';
import { Facets, randomStream } from './facets.js';
import { surface, region } from '../../../server/valley/land.js';

const { sin, cos, PI, min, max, hypot } = Math;
const clamp = (n) => max(0, min(1, n));
const wrap = (n, period) => n - period * Math.round(n / period);

function batch(scene, geometry, material, count) {
  const m = new T.InstancedMesh(geometry, material, count);
  m.frustumCulled = false;
  scene.add(m);
  return m;
}

// A distant griffinfly, built separately from the huntable rigs. Each
// forewing leads its hindwing through the downstroke before a long glide.
function griffin(scene) {
  const body = new Facets(),
    wing = new Facets();
  body.oval(0, 0, 0, 0.38, 0.35, 0.81, 0x123c47);
  body.oval(0, 0.04, -0.75, 0.36, 0.32, 0.29, 0x163334);
  for (const side of [-1, 1]) {
    body.oval(0.24 * side, 0.12, -0.84, 0.19, 0.22, 0.25, 0x58d6a6);
    for (let i = 0; i < 3; i++) {
      const z = i * 0.3 - 0.36;
      body.rod([0, 0, z], [0.43 * side, -0.46, z - 0.18], 0.045, 0.018, 0x163334);
    }
  }
  for (let i = 0; i < 9; i++) {
    const z = 0.54 + i * 0.34,
      r = 0.185 - 0.011 * i;
    body.rod([0, 0, z], [0, 0, z + 0.35], r, r - 0.01, i % 3 ? 0x124854 : 0xe59f48);
  }
  const v = (x, z) => new T.Vector3(x, 0.1 * sin(x), z);
  const base = v(0, 0),
    tip = v(3.55, -0.58),
    band = v(2.83, -0.6),
    edge = v(3.15, -0.14);
  wing.tri(base, band, v(2.4, 0.19), 0x77b5a8);
  wing.tri(band, edge, v(2.4, 0.19), 0x417d7b);
  wing.tri(band, tip, edge, 0xe5a952);
  wing.rod([0, 0, 0], [2.85, 0.04, -0.62], 0.048, 0.026, 0x1e4454);
  const thorax = batch(scene, body.geometry(), new T.MeshLambertMaterial({ vertexColors: true }), 5);
  const sails = batch(
    scene,
    wing.geometry(),
    new T.MeshLambertMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.83,
      depthWrite: false,
    }),
    20
  );
  const rig = new T.Object3D(),
    joint = new T.Object3D();
  return (x, z, sky, low, reduced) => {
    const t = sky.time ?? 0;
    const flock = sky.event === 'Migration';
    const stride = flock ? 360 : 840;
    const lane = Math.round((z + 44) / 176);
    const pass = wrap(t * 9.5 + lane * 123 - x, stride);
    thorax.count = sails.count = 0;
    if (!reduced && sky.weather !== 'storm' && sky.weather !== 'ash' && Math.abs(pass) < 160) {
      for (let i = 0; i < (flock ? 5 : 2); i++) {
        const xx = x + pass - i * 6.8,
          zz = lane * 176 - 44 + 13 * sin(xx * 0.023) + (i % 2 ? 7 : -5) * i;
        const a = t * 1.63 + 3.8 * i;
        const scale =
          clamp((137 - hypot(x - xx, z - zz)) / 32) * clamp((88 - Math.abs(lane * 176 - 44 - z)) / 21) * (i ? 0.73 : 1);
        if (!scale) continue;
        rig.position.set(xx, max(0, surface(xx, zz, sky.sea)) + 15 + sin(a * 0.46) * 2 + i * 1.7, zz);
        rig.rotation.set(0.09 * cos(a * 0.46), -PI / 2 - 0.29 * cos(xx * 0.023), 0.17 * sin(a * 0.72), 'YXZ');
        rig.scale.setScalar(scale);
        rig.updateMatrix();
        thorax.setMatrixAt(thorax.count++, rig.matrix);
        const flap = clamp(2.5 * sin(a) + 1.4);
        for (const side of [-1, 1])
          for (const pair of [0, 1]) {
            joint.position.set(side * 0.21, 0.12, pair * 0.57 - 0.27);
            joint.rotation.set(0, -side * pair * 0.25, side * (0.12 + flap * 0.71 * sin(a * 13 - pair * 1.72)));
            joint.scale.set(side * (1 - pair * 0.11), 1, 1);
            joint.updateMatrix();
            sails.setMatrixAt(sails.count++, joint.matrix.premultiply(rig.matrix));
          }
      }
    }
    for (const m of [thorax, sails]) {
      m.visible = m.count > 0;
      if (m.visible) m.instanceMatrix.needsUpdate = true;
    }
  };
}

function drifting(scene, fog, count, haze) {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: fog ? T.NormalBlending : T.AdditiveBlending,
    uniforms: { tint: { value: new T.Color() }, strength: { value: 1 } },
    vertexShader: `
      varying vec2 v;
      void main(){
        v = uv * 2. - 1.;
        vec4 center = viewMatrix * instanceMatrix[3];
        center.xy += position.xy * vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `
      varying vec2 v;
      uniform vec3 tint;
      uniform float strength;
      void main(){
        float w = max(0.,1.-dot(v,v));
        float k = ${fog ? 'w*w' : 'w*w*.33+pow(w,22.)'};
        gl_FragColor = vec4(tint,k*strength);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = batch(scene, new T.PlaneGeometry(), material, count);
  const rng = randomStream(fog ? 8719 : 73791);
  const points = Array.from({ length: count }, () => [rng() - 0.5, rng() - 0.5, rng() * 6.28]);
  const matrix = new T.Matrix4();
  return (x, z, time, s, low, reduced) => {
    const dusk = clamp((Math.abs((s.day ?? 0.5) - 0.5) - 0.22) * 16);
    const dawn = clamp(1 - Math.abs((s.day ?? 0.5) - 0.25) * 12);
    const weight = fog
      ? max(dawn, .8 * (s.fog ?? Number(s.weather === 'mist')))
      : dusk * (1 - (s.gale || 0)) * (1 - (s.volcanic || 0));
    mesh.visible = weight > 0.02;
    if (!mesh.visible) return;
    if (fog) material.uniforms.tint.value.copy(haze);
    else material.uniforms.tint.value.setHex(region(x, z) === 5 ? 0x7efffa : 0xf0ff79);
    material.uniforms.strength.value = (fog ? 0.23 : 0.94) * weight;
    const field = fog ? 176 : 46;
    const t = reduced ? 0 : time;
    mesh.count = 0;
    for (let i = 0; i < (low ? count / 2 : count); i++) {
      const [u, v, k] = points[i];
      const px = x + wrap(u * field + (fog ? t * 1.34 : sin(k + t * 0.81) * 1.89) - x, field);
      const pz = z + wrap(v * field + 1.38 * cos(t * 0.39 + i) - z, field);
      const d = hypot(px - x, pz - z);
      const visibility = clamp(3 - (6 * d) / field) * clamp(fog ? (d - 9) / 16 : (d - 1) / 2);
      if (!visibility) continue;
      const y = surface(px, pz, s.sea);
      const size = visibility * (fog ? 46 + 3 * k : 0.23 + 0.21 * sin(t * 2.7 + i * 2.4));
      const h = fog ? 1.8 + k * 0.32 : 0.51 + 0.43 * k + 0.32 * cos(k + 1.62 * t);
      matrix.makeScale(size, fog ? size * 0.12 : size, 1).setPosition(px, y + h, pz);
      mesh.setMatrixAt(mesh.count++, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
}

export function canopyLife(scene, haze) {
  let last, clock;
  const fly = griffin(scene),
    lights = drifting(scene, false, 160),
    mist = drifting(scene, true, 48, haze);
  return (x, z, time, sky, low, reduced) => {
    // Ease the shared 10 Hz flight path between snapshots.
    const dt = max(0, time - (last ?? time));
    last = time;
    if (clock == null || Math.abs(clock - sky.time) > 1) clock = sky.time;
    else clock += dt + (sky.time - clock) * min(1, dt * 5);
    fly(x, z, { time: clock, sea: sky.sea, event: sky.event, weather: sky.weather }, low, reduced);
    lights(x, z, time, sky, low, reduced);
    mist(x, z, time, sky, low, reduced);
  };
}
