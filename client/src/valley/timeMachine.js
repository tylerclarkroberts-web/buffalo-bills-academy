import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { library } from './models.js';

export const clockParts = ['Housing', 'Hands', 'Gear', 'Door', 'Tram', 'Wheelset', 'Inspector'];
const file = new URL('./assets/clock.glb', import.meta.url);
let parts;

// Keep the small stand-ins live during download. Share CPU data across the two
// scenes, but let each renderer dispose its own buffers and materials.
function painted(parent, name, geometry, color, material) {
  const mesh = new T.Mesh(geometry, new T.MeshLambertMaterial({ color, side: T.DoubleSide }));
  mesh.name = name;
  parent.add(mesh);
  let released = false;
  geometry.addEventListener('dispose', () => { released = true; });
  if (typeof document !== 'undefined') {
    parts ??= library((url) => new GLTFLoader().loadAsync(url), file, clockParts).catch(() => null);
    parts.then((all) => {
      if (!all || released) return;
      const { position, normal, color, index } = all[name];
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(position.array, 3));
      g.setAttribute('normal', new T.BufferAttribute(normal.array, 3));
      g.setAttribute('color', new T.BufferAttribute(color.array, 4, color.normalized));
      g.setIndex(new T.BufferAttribute(index, 1));
      geometry.dispose();
      mesh.material.dispose();
      mesh.geometry = g;
      mesh.material = material;
    });
  }
  return mesh;
}
const enamel = () => new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });

export function surveyor(scene, material) {
  return painted(scene, 'Inspector', new T.BoxGeometry(.6, 1.25, .4).translate(0, .625, 0), 0xa77743, material);
}

export function tram(scene) {
  const mat = enamel();
  const cart = new T.Group();
  scene.add(cart);
  const body = new T.Group();
  cart.add(body);
  painted(body, 'Tram', new T.BoxGeometry(2.18, .94, 2.35).translate(0, 1.15, 0), 0x984228, mat);
  const wheels = [-.77, .77].map((z) => {
    const axle = painted(cart, 'Wheelset', new T.CylinderGeometry(.37, .37, 2.45, 10).rotateZ(Math.PI / 2), 0x303648, mat);
    axle.position.set(0, .46, z);
    return axle;
  });
  // One low corner even at rest. Rock the loose box and its passengers,
  // keeping the running gear on the rails and the camera off the suspension.
  function roll(distance, motion) {
    const sway = Math.sin(.34 * distance) + .47 * Math.sin(.73 * distance);
    const rattle = Math.sin(.91 * distance) * Math.sin(.42 * distance);
    body.rotation.z = -.025 + motion * .021 * sway;
    body.rotation.x = .009 + motion * .018 * rattle;
    body.position.y = motion * .019 * Math.abs(rattle);
    for (const pair of wheels) pair.rotation.x = -distance / .366;
  }
  return { cart, body, roll };
}

function vortex() {
  const mat = new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, charge: { value: 0 } },
    vertexShader: `
      varying vec2 p;
      void main() {
        p = 2. * uv - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float time, charge;
      varying vec2 p;
      void main() {
        float r = length(p);
        float a = atan(p.y, p.x + .00001);
        float t = time * .6;
        float depth = log(.08 + r);
        float swirl = 6. * depth - t + .23 * sin(5.*a + 12.*r + t);
        float cloud = sin(4.*a + swirl) * cos(7.*a - swirl + t);
        float layers = pow(.5 + .5 * sin(6.*swirl + 1.6*cloud), 5.);
        float flow = (.65 + .35 * cloud) * (.18 + .8*layers);
        float edge = 1. - smoothstep(.01,.12,abs(r-.97));
        float dial = smoothstep(.94,.99,cos(13.*a - time)) * step(.81,r) * step(r,.92);
        vec3 light = vec3(.003,.036,.063) + vec3(.012,.43,.4)*flow*(.4+r);
        light += vec3(.25,.97,1.)*(edge + pow(max(0.,1.-r),6.)*2. + charge*flow);
        // Branching corona. Quantize its path, but let the vortex drift continuously.
        float tick = floor(13. * time);
        float fracture = .024*sin(39.*a+tick)+.009*cos(106.*a-tick)+.006*sin(279.*a+tick);
        float bolt = abs(r - .83 + fracture + .074*sin(6.*a+tick));
        float glow = (.7 + .65 * charge) * smoothstep(.15,.73,sin(5.*a+tick));
        light += vec3(.31,.73,1.) * glow * (.45*exp(-bolt*42.) + 2.6*exp(-bolt*250.));
        gl_FragColor = vec4(mix(light,vec3(1.,.6,.12),dial),1.);
        #include <colorspace_fragment>
      }`,
  });
  return new T.Mesh(new T.CircleGeometry(3.56, 80), mat);
}

// The physical opening is 7 m across. Its lower arc sits below the deck.
// The entrance faces the tunnel and the exit faces down the north tram line.
export function timeMachine(parent, material = enamel()) {
  const root = new T.Group();
  parent.add(root);
  painted(root, 'Housing', new T.TorusGeometry(4, .52, 8, 64).translate(0, 2.36, 0), 0xac7027, material);
  const hands = painted(root, 'Hands', new T.BoxGeometry(.1, 1, .04), 0x913530, material);
  hands.position.set(0, 7.12, .91);
  const gates = [], gears = [];
  for (const s of [-1, 1]) {
    const gate = painted(root, 'Door', new T.BoxGeometry(3.56, 5.88, .16).translate(1.78, 2.94, 0), 0x384653, material);
    gate.scale.x = s;
    gates.push(gate);
    for (const [x,y,k] of [[3.77,4.65,.86],[2.85,5.72,.54]]) {
      const gear = painted(root, 'Gear', new T.TorusGeometry(.9, .12, 5, 24), 0xd99a45, material);
      gear.position.set(s*x,y,.91);
      gear.scale.setScalar(k);
      gears.push(gear);
    }
  }
  const disc = vortex();
  disc.position.set(0, 2.36, .28);
  root.add(disc);
  const arcs = new T.BufferGeometry();
  const points = new T.BufferAttribute(new Float32Array(8 * 17 * 2 * 3), 3).setUsage(T.DynamicDrawUsage);
  arcs.setAttribute('position', points);
  const current = new T.LineSegments(arcs, new T.LineBasicMaterial({
    color: 0xa5efff, blending: T.AdditiveBlending, transparent: true, depthWrite: false,
  }));
  current.frustumCulled = false;
  root.add(current);
  const sparks = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({
    color: 0xb0ffff, size: .044, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
  }));
  const dust = new T.BufferAttribute(new Float32Array(192 * 3), 3);
  for (let i = 0; i < dust.count; i++) {
    const r = .38 + (i*37 % 101)*.03;
    dust.setXYZ(i, r*Math.cos(i*2.4), r*Math.sin(i*2.4), .44 + .33*Math.sin(i*7));
  }
  sparks.geometry.setAttribute('position', dust);
  sparks.position.y = 2.36;
  root.add(sparks);
  function update(t, opening, charge = 0) {
    const still = !t;
    hands.rotation.z = t * .84 + opening*19;
    gears.forEach((g,i) => { g.rotation.z = (i%2 ? -1 : 1)*(.24*t + opening*3) / g.scale.x; });
    for (const door of gates) {
      door.position.set(door.scale.x * opening * 3.7, 0, .46 - opening*.8);
      door.visible = opening < 1;
    }
    disc.material.uniforms.time.value = t;
    disc.material.uniforms.charge.value = charge;
    sparks.rotation.z = t * .46;
    sparks.material.opacity = .64 + .35 * charge;
    current.visible = !still;
    if (still) return;
    current.material.opacity = .52 + .39*charge;
    let n = 0;
    const pulse = Math.floor(t*14);
    for (let i = 0; i < 8; i++) {
      const s = i%2 ? -1 : 1;
      const angle = i*.63 + t*.51;
      for (let j = 0; j <= 17; j++) {
        const u = j/17;
        const jitter = Math.sin(Math.PI*u) * (.18 + .15*charge);
        const a = angle + u*.92;
        const x = i < 2 ? s*(3.79 - 2.41*u) : 3.44*Math.sin(a);
        const y = i < 2 ? 6.82 + .62*Math.sin(u*3.14) : 2.36 + 3.44*Math.cos(a);
        const k = 12*i + 75*j + pulse*17.1;
        const px = x + jitter*Math.sin(9.8*k), py = y + jitter*Math.cos(1.17*k);
        if (j) points.setXYZ(n++, px, py, .85);
        if (j < 17) points.setXYZ(n++, px, py, .85);
      }
    }
    points.needsUpdate = true;
  }
  return { root, update };
}
