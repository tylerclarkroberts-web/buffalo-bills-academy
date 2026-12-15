// A local shot of the real lift, then a view north over the active camp.
// Use the traveler's own rigs without moving a collider or manufacturing a catch.
import { tram } from './timeMachine.js';
import * as T from 'three';
import { makeBug, makeMiner } from './figures.js';
import { minerPortrait } from './minerFace.js';
import { refine } from './models.js';
import { disposeTree } from './facets.js';
import { height } from '../../../server/valley/land.js';

const { sin, cos, PI, min, max } = Math;
const clamp = (x) => min(1, max(0, x));
function ease(x) {
  x = clamp(x);
  return x * x * (3 - 2 * x);
}
export const impact = 1.47;
export const vista = 3.36;
const returnAt = 6.72;
export const duration = 8.45;
const rail = height(0, 13) + 0.08;

export const crossing = 3.65;
export const rideDuration = 5.35;
export const CART_COMMIT = 102;
export const CART_PORTAL = 115;
export const CART_MAX_SPEED = 32;
export const CART_MAX_REVERSE = 13;
const CART_INITIAL_SPEED = 4.2;
const CART_ACCEL = 23;
const CART_REVERSE_ACCEL = 14;
const CART_BRAKE = 30;

export function createCartRide() {
  return {
    ride: true,
    distance: 0,
    speed: CART_INITIAL_SPEED,
    accel: 0,
    throttle: 0,
    committed: false,
    crossed: false,
    t: 0,
    liftTime: 0,
    blend: 0,
    title: 0,
    shot: 'tunnel',
    shade: 1,
    bars: 0,
    done: false,
  };
}

export function stepCartRide(prev, rawThrottle, rawDt) {
  const dt = Math.min(0.1, Math.max(0, rawDt || 0));
  const t = prev.t + dt;
  if (prev.crossed) {
    const exitDuration = rideDuration - crossing;
    const liftTime = prev.liftTime + dt;
    const blend = ease((liftTime - 1.13) / 0.57);
    const done = liftTime >= exitDuration;
    const shot = blend < 1 ? 'lift' : 'camp';
    const shade = Math.max(1 - ease(liftTime / 0.24), ease((blend - 0.5) * 2));
    const bars = 1 - blend;
    return { ...prev, throttle: 0, speed: 0, accel: 0, t, liftTime, blend, shot, shade, bars, done };
  }
  const throttle = prev.committed ? 1 : Math.sign(rawThrottle || 0);
  let nextSpeed;
  if (prev.committed) {
    const base = Math.max(prev.speed, 8);
    const pull = base < 25 ? 28 : 0;
    nextSpeed = Math.min(34, base + pull * dt);
  } else if (throttle > 0) {
    if (prev.speed < 0) {
      const decel = CART_BRAKE + 0.25 * -prev.speed;
      const tStop = -prev.speed / decel;
      nextSpeed = tStop >= dt ? prev.speed + decel * dt : CART_ACCEL * (dt - tStop);
    } else {
      nextSpeed = prev.speed + CART_ACCEL * Math.max(0, 1 - prev.speed / CART_MAX_SPEED) * dt;
    }
  } else if (throttle < 0) {
    if (prev.speed > 0) {
      const decel = CART_BRAKE + 0.25 * prev.speed;
      const tStop = prev.speed / decel;
      nextSpeed = tStop >= dt ? prev.speed - decel * dt : -CART_REVERSE_ACCEL * (dt - tStop);
    } else {
      nextSpeed = prev.speed - CART_REVERSE_ACCEL * Math.max(0, 1 - Math.abs(prev.speed) / CART_MAX_REVERSE) * dt;
    }
  } else {
    const loss = (1.8 + 0.18 * Math.abs(prev.speed)) * dt;
    nextSpeed = Math.abs(prev.speed) <= loss ? 0 : prev.speed - Math.sign(prev.speed) * loss;
  }
  let distance = prev.distance + (prev.speed + nextSpeed) * 0.5 * dt;
  if (distance <= 0) {
    distance = 0;
    if (nextSpeed < 0) nextSpeed = 0;
  }
  const accel = dt > 0 ? (nextSpeed - prev.speed) / dt : 0;
  const committed = prev.committed || distance >= CART_COMMIT;
  if (distance >= CART_PORTAL) {
    return {
      ...prev,
      distance: CART_PORTAL,
      speed: nextSpeed,
      accel: 0,
      throttle: 0,
      committed: true,
      crossed: true,
      t,
      liftTime: 0,
      blend: 0,
      shot: 'lift',
      shade: 1,
      bars: 1,
      done: false,
    };
  }
  const fadeIn = 1 - ease(t / 0.24);
  const portalGlow = committed ? ease((distance - (CART_PORTAL - 5.5)) / 5.5) : 0;
  const shade = Math.max(fadeIn, portalGlow);
  const bars = committed ? ease((distance - CART_COMMIT) / (CART_PORTAL - CART_COMMIT)) : 0;
  return {
    ...prev,
    distance,
    speed: nextSpeed,
    accel,
    throttle,
    committed,
    crossed: false,
    t,
    liftTime: 0,
    blend: 0,
    shot: 'tunnel',
    shade,
    bars,
    done: false,
  };
}

export function arrivalFrame(t, still, ride = false) {
  if (ride) {
    const u = clamp(t / crossing);
    // Ease off the brake, then coast through the split without stopping.
    const distance = 115 * (u < .26 ? u*u / .52 : u - .13) / .87;
    const blend = ease((t - crossing - 1.13) / .57);
    return {
      ride, distance, t, blend, title: 0,
      shot: t < crossing ? 'tunnel' : blend < 1 ? 'lift' : 'camp',
      shade: Math.max(1 - ease(t/.24), 1 - ease(Math.abs(t - crossing)/.24), ease((blend - .5) * 2)),
    };
  }
  const shot = t < vista ? 'lift' : t < returnAt ? 'valley' : 'camp';
  const title = ease((t - 4.14) / 0.57) * ease((6.69 - t) / 0.55);
  const shade = 1 - ease(t / 0.42);
  const blend = ease((t - returnAt) / (duration - returnAt));
  // A requested replay with reduced motion is a series of still compositions.
  return { shot, title, shade, blend, t: still ? { lift: 2.52, valley: 4.3, camp: duration }[shot] : t };
}

// A pair of staggered ballistic arcs. The miner braces in mid-air, absorbs
// the landing through knees and elbows, then follows the wings overhead.
export function landing(t, pet = false) {
  const dt = t - impact - (pet ? 0.17 : 0);
  const u = clamp(1 + dt / 0.8);
  const x = (pet ? -1.15 : 0.82) * u;
  const y = rail + (1 - u) * (1.65 + 3.14 * u);
  const z = 17.1 - (pet ? 4.05 : 4.6) * u;
  const brace = ease((u - 0.1) * 1.5) * ease((0.15 - dt) / 0.24);
  const crouch = ease((dt + 0.03) / 0.14) * ease((0.74 - dt) / 0.61);
  const look = ease((dt - 0.64) / 0.64);
  return { x, y, z, brace, crouch, look, scale: ease(u * 4) };
}

export function makeArrival(scene, me, models = {}, fieldPortrait) {
  const stage = new T.Group(),
    opening = new T.Group();
  scene.add(stage);
  stage.add(opening);
  const miner = makeMiner(me.id, models.miner, me.colors, fieldPortrait ?? minerPortrait(me)),
    pet = makeBug(me.partner, false, models.bugs);
  const visitor = (i) => makeBug({ id: 'pass-' + i, species: 'kalligramma' }, true, models.bugs);
  const visitors = [0, 1, 2].map((i) => {
    const bug = visitor(i);
    stage.add(bug.mesh);
    return bug;
  });
  const ground = new T.CircleGeometry(1, 20).rotateX(-PI / 2);
  const shade = new T.MeshBasicMaterial({ color: 0x372427, transparent: true, opacity: 0.32, depthWrite: false });
  const cast = [miner, pet].map((figure) => {
    const shadow = new T.Mesh(ground, shade);
    opening.add(figure.mesh, shadow);
    return { figure, shadow, proportions: figure.mesh.scale.clone() };
  });
  // Bands of light detach from the clock face and break into brass ticks.
  const waves = [0, 1, 2].map((j) => {
    const band = new T.Mesh(
      new T.RingGeometry(0.969, 1, 64),
      new T.MeshBasicMaterial({
        color: j === 1 ? 0xffda72 : 0xaefffa,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
      })
    );
    opening.add(band);
    return band;
  });
  const marks = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial(), 84);
  marks.frustumCulled = false;
  opening.add(marks);
  const part = new T.Object3D(),
    tint = new T.Color();
  function sparks(t) {
    let n = 0;
    for (let j = 0; j < 84; j++) {
      const a = j * 2.4;
      const dust = j >= 48;
      const lag = j % 2 ? 0 : 0.17;
      const age = dust ? (t - impact - lag) / 0.54 : (t - 0.29 - (j % 9) * 0.05) / 1.32;
      if (age <= 0 || age >= 1) continue;
      if (dust) {
        const radius = 0.16 + age * (0.8 + (j % 5) * 0.27);
        part.position.set(
          (lag ? -1.15 : 0.82) + radius * sin(a),
          rail + 1.9 * age * (1 - age),
          (lag ? 13.05 : 12.5) + radius * cos(a)
        );
        part.scale.setScalar((0.13 + 0.06 * sin(a)) * (1 - age));
      } else {
        const r = 1.18 + age * (1 + (j % 5) * 0.38),
          b = a - age * 1.4;
        part.position.set(r * sin(b), rail + 2.5 + r * cos(b), 17 - 5.8 * age);
        part.scale.set(0.048, 0.14 + (j % 4) * 0.07, 0.04).multiplyScalar(sin(PI * age));
      }
      part.rotation.set(age * 5, age * a, -a);
      part.updateMatrix();
      marks.setMatrixAt(n, part.matrix);
      marks.setColorAt(n++, tint.setHex(dust ? 0xeeba72 : j % 3 ? 0xd4fffe : 0xffca62));
    }
    marks.count = n;
    if (n) marks.instanceMatrix.needsUpdate = marks.instanceColor.needsUpdate = true;
  }
  let carriage;
  function draw(frame, camera, center, glow, dt, still) {
    const { shot, t, blend } = frame;
    if (models.miner && !miner.mesh.geometry.index)
      refine(miner, makeMiner(me.id, models.miner, me.colors, miner.portrait));
    if (models.bugs && !pet.mesh.geometry.index) refine(pet, makeBug(me.partner, false, models.bugs));
    if (models.bugs) {
      const i = visitors.findIndex((v) => !v.mesh.geometry.index);
      if (i >= 0) refine(visitors[i], visitor(i));
    }
    opening.visible = shot === 'lift';
    for (const v of visitors) v.mesh.visible = shot === 'valley';
    if (frame.ride && opening.visible) {
      carriage ??= tram(opening);
      const { cart, body, roll } = carriage;
      const u = clamp((frame.liftTime ?? (t - crossing)) / 1.28);
      const travel = 9 * (1 - (1-u)**3);
      cart.position.set(0, rail, 18 - travel);
      roll(frame.distance + travel, 1 - u);
      body.rotation.x -= Math.sin(u * Math.PI) * .055;
      miner.pose(t, dt, 0, me, false);
      miner.land(.3, .82, .3);
      miner.mesh.rotation.y = PI;
      miner.mesh.position.set(-.47, .61, .14);
      pet.pose(t, dt, 0, me.partner, false);
      pet.mesh.rotation.y = PI + .32;
      // Seat even the largest partner inside the side rails.
      pet.mesh.scale.setScalar(cast[1].proportions.x * Math.min(1, .58 / Math.max(.5, pet.radius)));
      pet.mesh.position.set(.47, 1.2, .12);
      if (miner.mesh.parent !== body) body.add(miner.mesh, pet.mesh);
      for (const { shadow } of cast) shadow.visible = false;
      for (const wave of waves) wave.visible = false;
      marks.visible = false;
      const boom = 5.5 + 2.2 * Math.max(0, 1 / camera.aspect - 1);
      camera.position.set(1.14 + 1.7*u, rail + 2.06 + 1.25*u, cart.position.z - boom);
      center.set(0, rail + 2.64 - .94*u, cart.position.z);
      glow.position.set(0, rail + 3.1, 16.4);
      glow.intensity = 26 + 98*(1-u);
    } else if (opening.visible) {
      const pull = ease(t / 1.61);
      const portrait = max(0, 1 / camera.aspect - 1);
      camera.position.set(1.7 - 2.74 * ease(t / vista), 3.21 - pull * 0.66, 11.9 - 4.16 * pull - 1.73 * portrait);
      center.set(0, 4.21 - 1.71 * pull, 17 - 4.27 * pull);
      glow.position.set(0, 4.1, 16.3);
      glow.intensity = 20 + 200 * ease(t / 0.77) * ease((1.48 - t) / 0.66);
      waves.forEach((wave, j) => {
        const a = clamp((t - 0.09 - 0.18 * j) / 1.16);
        wave.scale.setScalar(0.91 + a * 2.84);
        wave.position.set(0, rail + 2.5, 17.04 - 3.31 * a);
        wave.material.opacity = 0.89 * sin(PI * a);
      });
      sparks(t);
      for (const { figure, shadow, proportions } of cast) {
        const isPet = figure === pet;
        const pose = landing(t, isPet);
        const { x, y, z, brace, crouch, look, scale } = pose;
        const mesh = figure.mesh;
        figure.pose(t, dt, 0, isPet ? me.partner : me, still);
        if (!isPet) miner.land(brace, crouch, look);
        mesh.position.set(x, y, z);
        mesh.rotation.y = PI + (isPet ? -0.36 * look : 0.13 * look);
        mesh.rotation.x = isPet ? 0.35 * brace - 0.19 * crouch : 0;
        mesh.scale.copy(proportions).multiplyScalar(scale);
        if (isPet && !pet.airborne) mesh.scale.y *= 1 - 0.16 * crouch;
        const r = (figure.radius * scale) / (1 + (y - rail) * 0.45);
        shadow.scale.set(r, 1, r * 0.85);
        shadow.position.set(x, rail + 0.008, z);
      }
    } else if (shot === 'valley') {
      const age = t - vista;
      camera.position.set(-7 + age * 3.5, 17 + age * 4, 21 + age * 2);
      center.set(0, 9 + age * 1.42, -43);
      // The close insect crosses the lens, banks right and follows the
      // outgoing pair up the rails. All three are scenery, never hunt targets.
      visitors.forEach((v, j) => {
        const a = age + (j ? 0.97 + j * 0.26 : 0);
        const u = a - 0.63;
        const dx = (12 * u) / (1 + max(0, u) * 0.76);
        const dz = 6.8 + 1.92 * a + 7.7 * max(0, u) ** 2 + j * 3;
        v.mesh.position.set(-6 + dx - 8 * j, 12.76 + 3.62 * a + 0.97 * sin(a * 3 + j) - 0.145 * dz, 21 - dz);
        v.mesh.rotation.set(
          -0.09,
          PI - Math.atan2(12 / (1 + max(0, u) * 0.76) ** 2, 1.92 + 15.4 * max(0, u)),
          -0.58 * cos(2 * a),
          'YXZ'
        );
        v.pose(t, dt, 3, {}, still);
      });
    } else if (!still) {
      // Finish on the unmodified follow camera, even at the outer camp plots.
      camera.position.lerp(center, 0.42 * (1 - blend));
      camera.position.y -= 0.57 * (1 - blend);
      center.y += 0.21 * (1 - blend);
    }
  }
  return {
    draw,
    dispose() {
      // The real miner still needs this texture after the cutscene.
      if (fieldPortrait) miner.mesh.material.map = null;
      disposeTree(stage);
    },
  };
}
