import * as THREE from 'three';

/**
 * The first-person pickaxe: no hands, just the tool poking in from the lower right with its grip off screen.
 * It has its own scene so it shares the mine's pixelated renderer but never disappears inside a wall.
 */
export function buildMineHands() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.01, 5);
  const group = new THREE.Group(); scene.add(group);
  scene.add(new THREE.AmbientLight('#d8dfc4', 1.5));
  const lamp = new THREE.DirectionalLight('#fff1cc', 2.2); lamp.position.set(-1, 2, 3); scene.add(lamp);
  const material = color => new THREE.MeshLambertMaterial({ color, flatShading: true });
  const wood = material('#9c6b3d'), wrap = material('#4a3020'), iron = material('#3d4649'), steel = material('#a9b6ba');
  const part = (geo, mat, x, y, z, w, h, d) => {
    const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, z); mesh.scale.set(w, h, d); pickaxe.add(mesh); return mesh;
  };
  // `grip` is where a hand would be: the swing pivots there, and it sits just below the screen.
  const grip = new THREE.Group(); grip.name = 'mine-grip'; group.add(grip);
  const pickaxe = new THREE.Group(); pickaxe.name = 'mine-pickaxe'; grip.add(pickaxe);
  pickaxe.rotation.y = -.86;
  // The haft: an oval of ash that swells toward the butt, with a leather wrap where it is held and a knob so it cannot slip.
  part(new THREE.CylinderGeometry(.8, 1.12, 1, 8), wood, 0, .25, 0, .036, .8, .028);
  part(new THREE.CylinderGeometry(1, 1.06, 1, 8), wrap, 0, -.02, 0, .046, .2, .036);
  part(new THREE.CylinderGeometry(1.1, .9, 1, 8), wood, 0, -.15, 0, .05, .05, .04);
  // The eye: a forged iron block the head is drawn out from, with the haft's end showing through the top.
  part(new THREE.BoxGeometry(1, 1, 1), iron, 0, .612, 0, .1, .116, .098);
  part(new THREE.CylinderGeometry(1, 1, 1, 8), wood, 0, .682, 0, .03, .03, .024);
  // The head: one bar of steel curving down to a point at each end, diamond in section so a ridge runs along its top.
  // [x, y of the middle, half height, half width]; the first is the point that strikes.
  const sections = [
    [-.44, .4, .004, .004], [-.37, .462, .017, .013], [-.26, .535, .03, .024], [-.13, .59, .04, .034], [-.05, .606, .046, .04],
    [.05, .606, .046, .04], [.13, .59, .04, .034], [.23, .54, .03, .024], [.31, .478, .017, .013], [.36, .428, .004, .004],
  ];
  const vertices = [], indices = [];
  for (const [x, y, height, width] of sections) {
    const i = vertices.length / 3;
    vertices.push(x, y + height, 0, x, y, width, x, y - height, 0, x, y, -width);
    if (i) for (let j = 0; j < 4; j++) {
      const next = (j + 1) % 4;
      indices.push(i - 4 + j, i - 4 + next, i + next, i - 4 + j, i + next, i + j);
    }
  }
  const end = vertices.length / 3 - 4;
  indices.push(0, 2, 1, 0, 3, 2, end, end + 1, end + 2, end, end + 2, end + 3);
  const head = new THREE.BufferGeometry();
  head.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  head.setIndex(indices); head.computeVertexNormals();
  const blade = new THREE.Mesh(head, steel); blade.name = 'pick-head'; pickaxe.add(blade);
  // Drawn small then stretched over the view, so the pick's pixels are chunkier than the tunnel's.
  const target = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const blit = new THREE.Scene();
  blit.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: target.texture, transparent: true, depthTest: false, depthWrite: false })));
  const hands = { scene, camera, group, grip, pickaxe, blade, steel, target, blit, blitCamera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), walk: 0, walking: 0, mining: 0, speed: 1, t: 0 };
  resizeMineHands(hands, 1);
  return hands;
}

/**
 * The Chimera Pickaxe (server/engine/chimera.js): the bug that drank the purple acid has grown into the pick. Chitin
 * plates up the haft, veins that pulse, a serrated jaw under the head, mandibles at the point, wing stubs, hanging
 * feelers and one eye in the iron that blinks and looks about. Coloured from the bug (`tint`). Swings three times as fast.
 * Passing null takes it out again (a plain pick).
 */
export function setChimeraHands(hands, chimera) {
  if (!hands) return;
  if (hands.chimera) { hands.pickaxe.remove(hands.chimera.group); hands.chimera.group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); hands.chimera = null; }
  hands.blade.material = hands.steel; hands.speed = 1;
  if (!chimera) return;
  const tint = chimera.tint || {}, col = (c, d) => new THREE.Color(c || d);
  const shellC = col(tint.shell, '#15100f'), plateC = col(tint.plate, '#2b1c1d'), veinC = col(tint.vein, '#d01f3c'), eyeC = col(tint.eye, '#ffc93a');
  const lam = (color, emissive = null, k = 0, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...(emissive ? { emissive, emissiveIntensity: k } : {}), ...extra });
  const shell = lam(shellC, veinC, .08), plate = lam(plateC, veinC, .12), vein = lam(veinC, veinC, .9), bone = lam(new THREE.Color('#d9c8a2').lerp(plateC, .25), veinC, .05);
  const sclera = lam(eyeC, eyeC, .85), iris = lam(new THREE.Color('#2a0508').lerp(veinC, .35), veinC, .6), pupil = lam('#050203');
  const wingM = lam(veinC, veinC, .35, { side: THREE.DoubleSide, transparent: true, opacity: .82 });
  const group = new THREE.Group(); group.name = 'chimera'; hands.pickaxe.add(group);
  const mesh = (geo, mat, parent = group) => { const m = new THREE.Mesh(geo, mat); parent.add(m); return m; };
  hands.blade.material = shell; // the steel is chitin now
  // the haft: overlapping carapace plates, each with a thorn, that swell and settle as it breathes
  const plates = [];
  for (let i = 0; i < 6; i++) {
    const y = -.06 + i * .105, ring = new THREE.Group(); ring.position.set(0, y, 0); ring.rotation.y = i * .9; group.add(ring);
    const p = mesh(new THREE.CylinderGeometry(1, 1.18, 1, 6), plate, ring); p.scale.set(.052, .07, .045);
    const thorn = mesh(new THREE.ConeGeometry(1, 1, 4), bone, ring); thorn.scale.set(.012, .045, .012); thorn.position.set(.05, .012, 0); thorn.rotation.z = -1.25;
    plates.push(ring);
  }
  // veins: two that wind up the haft into the head, and pulse
  const veins = [];
  for (const phase of [0, Math.PI]) {
    const pts = []; for (let k = 0; k <= 24; k++) { const u = k / 24, a = phase + u * Math.PI * 5; pts.push(new THREE.Vector3(Math.cos(a) * .05, -.12 + u * .74, Math.sin(a) * .043)); }
    veins.push(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, .0075, 5), vein));
  }
  // the jaw: a serrated row of teeth down the underside of the head, longest in the middle
  const teeth = [];
  for (let i = 0; i < 11; i++) {
    const x = -.38 + i * .066, y = .4 + .2 * Math.cos((x + .04) * 3.3) - .035, len = .028 + .03 * Math.sin((i / 10) * Math.PI);
    const t = mesh(new THREE.ConeGeometry(1, 1, 4), bone); t.scale.set(.011, len, .011); t.position.set(x, y - len * .4, 0); t.rotation.z = Math.PI + (x < 0 ? .35 : -.35);
    teeth.push(t);
  }
  // mandibles at the striking point, and a hooked spur at the back
  const mandibles = [];
  for (const side of [-1, 1]) {
    const m = new THREE.Group(); m.position.set(-.42, .42, side * .02); group.add(m);
    const horn = mesh(new THREE.ConeGeometry(1, 1, 5), bone, m); horn.scale.set(.016, .12, .016); horn.position.set(-.035, -.03, 0); horn.rotation.set(side * .35, 0, 2.1);
    mandibles.push(m);
  }
  const spur = mesh(new THREE.ConeGeometry(1, 1, 5), bone); spur.scale.set(.018, .1, .018); spur.position.set(.37, .47, 0); spur.rotation.z = -.5;
  // wing stubs off the back of the head (a stick insect's red wings, if that is what went in)
  const wings = [];
  for (const side of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(.16, .6, side * .03); group.add(w);
    const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(.17, .05); shape.lineTo(.13, .1); shape.lineTo(.03, .07); shape.lineTo(0, 0);
    const wing = mesh(new THREE.ShapeGeometry(shape), wingM, w); wing.rotation.x = side * .5;
    wings.push(w);
  }
  // feelers hanging from under the eye: chains that writhe
  const tendrils = [];
  for (let k = 0; k < 3; k++) {
    let parent = new THREE.Group(); parent.position.set(-.05 + k * .05, .555, .02 - k * .02); group.add(parent);
    const chain = [parent];
    for (let j = 0; j < 5; j++) {
      const seg = mesh(new THREE.CylinderGeometry(1, .8, 1, 5), j % 2 ? plate : vein, parent); seg.scale.set(.008 - j * .001, .04, .008 - j * .001); seg.position.y = -.02;
      const next = new THREE.Group(); next.position.y = -.04; parent.add(next); chain.push(next); parent = next;
    }
    tendrils.push(chain);
  }
  // the eye, set into the iron where the haft goes through, facing you: lids that blink, an iris that looks about
  const eye = new THREE.Group(); eye.position.set(0, .615, .052); group.add(eye);
  const ball = mesh(new THREE.SphereGeometry(1, 10, 8), sclera, eye); ball.scale.set(.04, .034, .022);
  const look = new THREE.Group(); eye.add(look);
  const ir = mesh(new THREE.SphereGeometry(1, 10, 8), iris, look); ir.scale.set(.021, .021, .01); ir.position.z = .016;
  const slit = mesh(new THREE.BoxGeometry(1, 1, 1), pupil, look); slit.scale.set(.005, .03, .004); slit.position.z = .025;
  const lids = [];
  for (const side of [1, -1]) {
    const lid = mesh(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), shell, eye); lid.scale.set(.045, .038 * side, .028); lid.position.z = .002;
    lids.push(lid);
  }
  const brow = mesh(new THREE.TorusGeometry(1, .22, 5, 12), plate, eye); brow.scale.set(.046, .04, .03);
  hands.chimera = { group, plates, veins, teeth, mandibles, wings, tendrils, eye, look, lids, vein, plate, sclera, blink: 0, nextBlink: 2, gaze: { x: 0, y: 0 }, gazeTo: { x: .3, y: 0 }, nextGaze: 1, twitch: 0 };
  hands.speed = CHIMERA_SWING;
}
const CHIMERA_SWING = 3; // server/engine/chimera.js CHIMERA_SWING_MULT
/** Where the pick's eye should look (-1..1 across and up the screen), e.g. a miner it could lunge at; null lets it wander. */
export function chimeraLook(hands, at) { if (hands?.chimera) hands.chimera.target = at || null; }
/** The pick goes for someone: a hard snap forward, and the jaw opens. */
export function lungeMineHands(hands) { if (hands) { hands.lunge = LUNGE_S; hands.whack = 0; } }
const LUNGE_S = 0.32;

function stepChimera(hands, dt, { mining, reduce, hidden }) {
  const c = hands.chimera; if (!c || hidden) return;
  const t = (hands.t += dt), calm = reduce ? 0 : 1, hungry = mining ? 1.8 : 1;
  // breathing: plates swell in a wave up the haft, the veins brighten with each beat
  c.plates.forEach((p, i) => { const k = 1 + calm * .07 * Math.sin(t * 2.2 * hungry - i * .8); p.scale.set(k, 1, k); });
  const beat = Math.max(0, Math.sin(t * 3.1 * hungry)) ** 3;
  c.vein.emissiveIntensity = .55 + .9 * beat * calm; c.plate.emissiveIntensity = .08 + .2 * beat * calm;
  // feelers writhe; mandibles and the jaw work when it is eating
  c.tendrils.forEach((chain, k) => chain.forEach((g, j) => { if (j) { g.rotation.z = calm * Math.sin(t * (2.4 + k * .5) + j * .9 + k) * (.22 + j * .05); g.rotation.x = calm * Math.cos(t * 1.9 + j + k * 2) * .18; } }));
  const chew = calm * (mining ? .5 + .5 * Math.sin(t * 22) : .12 + .12 * Math.sin(t * 1.4)) + (hands.lunge > 0 ? .9 : 0);
  c.mandibles.forEach((m, i) => { m.rotation.y = (i ? 1 : -1) * chew * .5; });
  c.wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * calm * (.15 + .25 * Math.max(0, Math.sin(t * (mining ? 30 : 4)))); });
  // a twitch now and then
  if (calm && (c.twitch -= dt) < -2.5 - Math.random() * 4) c.twitch = .12;
  c.group.rotation.z = c.twitch > 0 ? Math.sin(t * 90) * .04 : 0;
  // the eye: blinks every few seconds, looks where it is told or wanders, and stares wide when it is hungry
  if ((c.nextBlink -= dt) < 0) { c.blink = .16; c.nextBlink = 1.5 + Math.random() * 4; }
  c.blink = Math.max(0, c.blink - dt);
  const shut = calm ? Math.sin(Math.min(1, 1 - c.blink / .16) * Math.PI) * (c.blink > 0 ? 1 : 0) : 0, open = (1 - shut) * (mining || hands.lunge > 0 ? 1 : .8);
  c.lids[0].rotation.x = -open * 1.35; c.lids[1].rotation.x = open * 1.35;
  if (!c.target && (c.nextGaze -= dt) < 0) { c.gazeTo = { x: Math.random() * 2 - 1, y: Math.random() - .4 }; c.nextGaze = .6 + Math.random() * 2; }
  const want = c.target || c.gazeTo, k = 1 - Math.exp(-dt * (c.target ? 18 : 7));
  c.gaze.x += (want.x - c.gaze.x) * k; c.gaze.y += (want.y - c.gaze.y) * k;
  c.look.position.set(c.gaze.x * .014 * calm, c.gaze.y * .011 * calm, 0);
}

const PIXEL = 2; // pick pixels per tunnel pixel
export const WHACK_S = 0.3;
/** One swing of the pick at something in front of you (an old-timer: client/src/mines/npcMesh.js). */
export function whackMineHands(hands) { if (hands) hands.whack = WHACK_S; }

/** Draws the pick over whatever is already on the canvas. */
export function drawMineHands(hands, renderer) {
  const size = renderer.getSize(new THREE.Vector2()), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  const w = Math.max(1, Math.round(size.x / PIXEL)), h = Math.max(1, Math.round(size.y / PIXEL));
  if (hands.target.width !== w || hands.target.height !== h) hands.target.setSize(w, h);
  renderer.setRenderTarget(hands.target); renderer.setClearColor(0, 0); renderer.clear();
  renderer.render(hands.scene, hands.camera);
  renderer.setRenderTarget(null); renderer.setClearColor(color, alpha);
  const auto = renderer.autoClear; renderer.autoClear = false;
  renderer.render(hands.blit, hands.blitCamera); renderer.autoClear = auto;
}

export function resizeMineHands(hands, aspect) {
  hands.camera.aspect = aspect; hands.camera.updateProjectionMatrix();
  const halfHeight = Math.tan(25 * Math.PI / 180);
  hands.spread = halfHeight * aspect * (aspect < 1 ? .62 : .72);
  hands.height = -halfHeight * 1.12;
  hands.grip.scale.setScalar(.95 * Math.min(1, Math.sqrt(aspect / 1.1)));
  stepMineHands(hands, 0);
}

export function stepMineHands(hands, dt, { distance = 0, mining = false, hidden = false, reduce = false } = {}) {
  hands.group.visible = !hidden;
  hands.walk += distance * 4.5;
  hands.walking += ((distance > .0001 && !hidden && !reduce ? 1 : 0) - hands.walking) * (1 - Math.exp(-dt * 12));
  hands.mining = mining && !hidden && !reduce ? hands.mining + dt * (hands.speed || 1) : 0;
  stepChimera(hands, dt, { mining, reduce, hidden });
  const sway = reduce || hidden ? 0 : Math.sin(hands.walk) * hands.walking;
  const lift = reduce || hidden ? 0 : Math.abs(Math.cos(hands.walk)) * hands.walking;
  // one full swing (whackMineHands): up and over, then back, whatever else the pick is doing
  hands.whack = Math.max(0, (hands.whack || 0) - dt * (hands.speed || 1));
  hands.lunge = Math.max(0, (hands.lunge || 0) - dt);
  const whack = hands.whack > 0 && !hidden && !reduce ? Math.sin((1 - hands.whack / WHACK_S) * Math.PI) : 0;
  const lunge = hands.lunge > 0 && !hidden && !reduce ? Math.sin((1 - hands.lunge / LUNGE_S) * Math.PI) : 0; // thrust straight at them
  const strike = Math.max(whack * 1.15, hands.mining ? (1 - Math.cos(hands.mining * Math.PI * 4)) / 2 : 0);
  hands.grip.position.set(hands.spread * (1 - strike * .25 - lunge * .7) - sway * .012, hands.height - lift * .015 + lunge * .12, -1 - sway * .025 - strike * .14 - lunge * .35);
  hands.grip.rotation.set(-.1 - strike * .99, 0, .45 + sway * .035 + strike * .1);
}
