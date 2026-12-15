import * as T from 'three';
import { BOARD } from '../../../../server/party/board.js';
import { buildGulch, buckleMesh, rideMesh } from './gulch.js';
import { createCowpoke } from './cowpoke.js';

const spaces = BOARD.spaces;
const mix = (a, b, f) => a + (b - a) * f;
const limit = n => Math.max(0, Math.min(n, 1));

// Pull the camera up as we zoom out, so the entire board fits even on a phone.
export function framing(w, h) {
  const fit = Math.min(w / 1020, h / 1340);
  const follow = Math.min(w / 312, h / 273);
  function pitch(scale, x, z) {
    // Look further down along the street behind the Academy. Otherwise its
    // pitched roof can hide the route to the bridge.
    const street = limit((165 - Math.abs(x - 455)) / 100) * limit((110 - Math.abs(z - 1110)) / 60);
    return mix(1.51, 0.54 + street * 0.43, limit((scale - fit) / (follow - fit)));
  }
  return { fit, follow, pitch };
}

function piece(person) {
  const model = createCowpoke(person);
  const shadow = new T.Mesh(new T.CircleGeometry(18, 12), new T.MeshBasicMaterial({ color: 0x402039, opacity: 0.46, transparent: true }));
  const ring = new T.Mesh(new T.RingGeometry(16, 20, 16), new T.MeshBasicMaterial({ color: person.color }));
  shadow.rotation.x = ring.rotation.x = -Math.PI / 2;
  return { model, shadow, ring };
}

// Server playback owns all positions and timing. A step only interpolates the gap
// to its announced destination; skips and jumps across the board snap immediately.
function updatePiece(p, seat, state, now, t, still) {
  const { disp, hops, activeSeat, bumps, roll } = state;
  const at = disp.at?.[seat], pos = disp.pos[seat], s = spaces[pos];
  const group = disp.pos.map((v, i) => v === pos && !disp.at?.[i] ? i : null).filter(i => i != null);
  const riding = !!at, n = riding ? 1 : group.length;
  const k = riding ? 0 : group.indexOf(seat) - (n - 1) / 2;
  const size = n > 2 ? 48 : 56;
  const x = at ? at[0] : s.x + k * size * 0.67;
  const z = at ? at[1] : s.y + Math.abs(k) * 4 - (n > 1 ? 13 : 0);
  const { model, shadow, ring } = p;
  if (x !== p.x || z !== p.z || p.hop !== hops[seat]) {
    const start = model.position;
    const snap = still || p.x == null || Math.hypot(x - start.x, z - start.z) > 145;
    p.fromX = snap ? x : start.x; p.fromZ = snap ? z : start.z;
    p.step = !snap && !riding && p.hop !== hops[seat];
    p.x = x; p.z = z; p.hop = hops[seat]; p.start = snap ? now - 400 : now;
  }
  if (bumps[seat]?.k !== p.lastBump) {
    p.lastBump = bumps[seat]?.k;
    p.winUntil = bumps[seat]?.v > 0 ? now + 800 : 0;
  }
  const f = still ? 1 : limit((now - p.start) / (riding ? 170 : 224));
  const step = p.step && f < 1, tossing = !still && roll === seat;
  const lift = step ? 18 * 4 * f * (1 - f) : tossing ? 11 * Math.abs(Math.sin(t * 10)) : 0;
  const feet = riding ? (pos === BOARD.cart ? 20 : 11) : 9;
  model.position.set(mix(p.fromX, x, f), feet + lift, mix(p.fromZ, z, f));
  const turn = step ? Math.atan2(x - p.fromX, z - p.fromZ) : 0.21 - k * 0.3;
  model.rotation.y = turn;
  model.scale.setScalar(size);
  model.userData.pose(still ? 0 : t + seat, step ? 'hop' : tossing || (!still && now < p.winUntil) ? 'win' : riding ? 'walk' : 'idle', 0.32);
  shadow.position.set(model.position.x, 8.8, model.position.z);
  ring.position.copy(shadow.position);
  ring.scale.setScalar(activeSeat === seat ? 1.12 + 0.04 * Math.sin(t * 6) : 0.75);
  shadow.visible = ring.visible = !riding;
  p.height = size;
}

export function createBoardScene(canvas, people, fail) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
  if (!gl) return null;
  const renderer = new T.WebGLRenderer({ canvas, context: gl, antialias: false, alpha: false });
  renderer.autoClear = false;
  const scene = new T.Scene(), cast = new T.Scene();
  const camera = new T.PerspectiveCamera(48, 1, 2, 5200);
  const gate = buildGulch(scene);
  scene.fog = new T.Fog(0xffe0a8, 500, 1400);
  renderer.setClearColor(0x61c6ff);
  const sun = new T.DirectionalLight(0xfff2d6, 2.1);
  sun.position.set(-4, 6, 5);
  cast.add(sun, new T.HemisphereLight(0xfffafd, 0xffc4af, 2.05));
  const pieces = people.map(piece);
  for (const p of pieces) cast.add(p.shadow, p.ring, p.model);
  const buckle = buckleMesh(), raft = rideMesh(false), cart = rideMesh(true);
  cast.add(buckle, raft, cart);
  const point = new T.Vector3();
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let state, frame, lastDraw = 0, cx, cz, distance, pitch;
  const ui = canvas.parentElement;

  function draw(now) {
    const { w, h, view, free, disp } = state;
    if (!w || !h || document.hidden) return;
    const still = motion.matches;
    const t = still ? 0 : now * 0.001;
    const dt = now - lastDraw;
    lastDraw = now;
    // Keep a small framebuffer independent of DPR. HUD and touch hitboxes use CSS pixels.
    const ratio = Math.min(1, 440 / Math.min(w, h), 900 / Math.max(w, h));
    const width = Math.round(w * ratio), height = Math.round(h * ratio);
    if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false);
    const f = still || free || cx == null ? 1 : 1 - Math.exp(-dt / 125);
    const ease = (a, b) => f === 1 ? b : mix(a, b, f);
    const framingNow = framing(w, h);
    const d = h / (view.scale * 2 * Math.tan(camera.fov * Math.PI / 360));
    cx = ease(cx, view.cx); cz = ease(cz, view.cy);
    distance = ease(distance, d);
    pitch = ease(pitch, framingNow.pitch(view.scale, cx, cz));
    const wide = limit((pitch - 0.54) / 0.97);
    const aim = (1 - wide) * 24;
    camera.aspect = w / h;
    camera.position.set(cx, aim + Math.sin(pitch) * distance, cz + Math.cos(pitch) * distance);
    camera.lookAt(cx, aim, cz);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    scene.fog.near = distance + 110 + wide * 600;
    scene.fog.far = distance + 860 + wide * 1300;
    gate.visible = disp.gates?.bridge === false;
    raft.visible = cart.visible = false;
    for (let seat = 0; seat < pieces.length; seat++) {
      const p = pieces[seat];
      updatePiece(p, seat, state, now, t, still);
      if (disp.at?.[seat]) {
        const ride = disp.pos[seat] === BOARD.cart ? cart : raft;
        ride.visible = true;
        ride.position.set(p.model.position.x, 6, p.model.position.z);
      }
    }
    const bk = spaces[disp.bk];
    buckle.visible = !!bk;
    if (bk) {
      const occupied = disp.pos.includes(bk.id);
      buckle.position.set(bk.x, (occupied ? 96 : 46) + 4 * Math.sin(t * 3), bk.y);
      buckle.rotation.set(-pitch, Math.sin(t * 1.8) * 0.75, 0.1);
      buckle.scale.setScalar(1 + 0.65 * wide);
    }
    renderer.clear();
    renderer.render(scene, camera);
    // A tall hat or a foreground building should never hide whose turn it is.
    renderer.clearDepth();
    renderer.render(cast, camera);
    for (const node of ui.querySelectorAll('[data-anchor]')) {
      const { seat, anchor } = node.dataset;
      if (seat != null) {
        const p = pieces[seat];
        point.copy(p.model.position); point.y += p.height + 5;
      } else if (anchor === 'buckle') point.copy(buckle.position);
      else {
        const s = spaces[anchor];
        point.set(s.x, 10, s.y);
      }
      point.project(camera);
      const left = Math.round((point.x + 1) * w / 2), top = Math.round((1 - point.y) * h / 2);
      const hidden = Math.abs(point.z) > 1 || left < 0 || left > w || top < 0 || top > h;
      if (node.hidden !== hidden) node.hidden = hidden;
      node.style.transform = 'translate(' + left + 'px,' + top + 'px)';
    }
  }

  function tick(now) {
    if (now - lastDraw >= 1000 / 30 - 1) draw(now);
    if (!motion.matches && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function render(next = state) {
    state = next;
    cancelAnimationFrame(frame);
    draw(performance.now());
    if (!motion.matches && !document.hidden) frame = requestAnimationFrame(tick);
  }
  const refresh = () => render();
  motion.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);
  canvas.addEventListener('webglcontextlost', fail);
  return {
    render,
    dispose() {
      cancelAnimationFrame(frame);
      motion.removeEventListener('change', refresh);
      document.removeEventListener('visibilitychange', refresh);
      canvas.removeEventListener('webglcontextlost', fail);
      for (const root of [scene, cast]) root.traverse(o => {
        o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.dispose();
      });
      renderer.dispose();
    },
  };
}
