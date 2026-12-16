import { Euler, Quaternion, Vector3 as V } from 'three';
import { height, waterLevel } from '../../../server/valley/land.js';

const { sin, cos, min, max, PI } = Math;
function ease(t, from, to) {
  const x = max(0, min(1, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
}

// The jaw, miner and camera all sample the same beat, even on a slow phone.
export function feedingPose({ t, attacker, cause }) {
  if (cause === 'raptor') return { t, attacker, cause };
  if (cause === 'spino') {
    const grip = ease(t, 0.03, 0.31);
    const lift = ease(t, 0.32, 1.11);
    const drag = ease(t, 1.54, 2.6);
    return {
      cause,
      t,
      attacker,
      grip,
      lift,
      drag,
      toss: 0,
      gulp: 0,
      shake: 0.26 * sin(12 * t) * lift * (1 - drag),
      reach: 1 - lift + drag,
      tip: 0.19 * lift - 0.52 * drag,
      gape: 0.91 - 0.47 * grip,
    };
  }
  const grip = ease(t, 0.08, 0.35);
  const lift = ease(t, 0.42, 1.36);
  const toss = ease(t, 1.61, 2.05);
  const gulp = ease(t, 2.01, 2.75);
  const shake = 0.17 * sin((t - 1.16) * 15) * lift * (1 - toss);
  return {
    t,
    attacker,
    grip,
    lift,
    toss,
    gulp,
    shake,
    reach: (0.82 + grip * 0.15) * (1 - lift),
    tip: 0.9 * (toss - ease(t, 2.53, 3.35)) + 0.16 * sin(11 * t) * (gulp - ease(t, 2.86, 3.28)),
    gape: 0.84 - 0.31 * grip + 0.44 * toss - 0.86 * ease(t, 2.37, 2.83),
  };
}

// Rotate about the miner's hips, independently of the feet at the mesh origin.
function pelvis(mesh, point) {
  mesh.position.copy(point).sub(new V(0, 0.91, 0).applyQuaternion(mesh.quaternion));
}

function feed(meal, rex, miner, center, camera, sea) {
  const { t, grip, lift, toss, gulp, shake } = meal;
  const { mesh } = miner;
  const head = rex.head;
  const rest = mesh.position.clone();
  rest.y += 0.91;
  const arc = sin(PI * toss);
  // Broadside between the teeth, then a flick turns the helmet down the throat.
  // Follow the bisector of the two jaws as they open. Otherwise the helmet
  // would poke out under the chin when the miner turns lengthwise.
  const pitch = meal.gape * 0.48;
  const sail = meal.cause === 'spino';
  const along = sail ? 1.75 : 1.35 + 0.45 * arc - 2.27 * gulp;
  const mouth = head.localToWorld(new V(0, -0.16 - along * sin(pitch), 0.31 + along * cos(pitch)));
  const roll = new Euler(pitch * toss, (PI / 2) * toss, -PI / 2 + shake, 'XYZ');
  const carried = head.getWorldQuaternion(new Quaternion()).multiply(new Quaternion().setFromEuler(roll));
  mesh.quaternion.copy(rex.mesh.quaternion).slerp(carried, grip);
  pelvis(mesh, rest.lerp(mouth, grip));
  miner.fall(t, (0.76 - 0.19 * grip) * (1 - toss), 0, lift * (1 - toss), grip * (1 - toss));
  mesh.visible = gulp < 0.97;

  // Stay on the same side of the action. Let the head climb into the frame,
  // tracking the skull rather than orbiting the miner as the jaws close.
  head.localToWorld(center.set(0, -0.15, sail ? 1.32 : 1.02));
  center.y += 0.09 - 0.24 * lift;
  const yaw = rex.mesh.rotation.y + 0.58 + 0.15 * lift - 0.04 * toss;
  const boom = max(3.68 - 0.38 * lift + 0.31 * gulp, 2.55 / camera.aspect);
  camera.position.copy(center).add(new V(sin(yaw) * boom, 0.85 - 1.02 * lift, cos(yaw) * boom));
  if (sail) {
    center.y = max(center.y, waterLevel(center.x, center.z, sea) - 0.3);
    const eye = camera.position;
    eye.y = max(eye.y, waterLevel(eye.x, eye.z, sea) + 0.78);
  }
}

function collapse(death, miner, me, attacker, center, camera, sea) {
  const { cause, t } = death;
  const { mesh } = miner;
  const shark = cause === 'shark',
    lava = cause === 'lava',
    poison = cause === 'venom';
  const pass = shark && me.shark;
  const dir = pass
    ? Math.atan2(pass.dx, pass.dz)
    : attacker
      ? Math.atan2(attacker.x - me.x, attacker.z - me.z)
      : PI - (me.heading ?? me.yaw);
  const forward = new V(sin(dir), 0, cos(dir));
  const side = new V(forward.z, 0, -forward.x);
  const drop = poison ? ease(t, 0.47, 1.44) : lava ? ease(t, 0.35, 1.26) : ease(t, 0.14, 0.91);
  const impact = ease(t, 0, 0.28);
  const kick = sin(PI * impact);
  const hips = mesh.position.clone();
  const water = waterLevel(me.x, me.z, sea);
  const deep = me.dive || 0;
  if (shark) {
    if (pass) {
      hips.x += (pass.x - hips.x) * impact;
      hips.z += (pass.z - hips.z) * impact;
    }
    hips.addScaledVector(forward, min(3.8, max(0, t - 0.15) * 4.1));
    hips.y = water - deep + 0.24 * kick - 1.68 * drop;
    mesh.rotation.set(0.34 + drop * 1.6, dir, -0.46 * impact, 'YXZ');
  } else if (death.attacker?.startsWith('megamonodontium-') && attacker) {
    const drag = ease(t, 0.16, 1.3);
    hips.lerp(attacker, drag);
    hips.y += 0.4 * kick - 2.6 * ease(t, 0.82, 1.75);
    mesh.rotation.set(-1.25 * drag, dir, 0.19 * sin(14 * t) * (1 - drag), 'YXZ');
  } else if (poison) {
    const knees = ease(t, 0.13, 0.68);
    hips.addScaledVector(side, -0.45 * drop);
    hips.y += 0.91 - 0.39 * knees - 0.28 * drop;
    mesh.rotation.set(0, dir, 1.47 * drop + 0.16 * sin(t * 10) * (1 - drop), 'YXZ');
  } else {
    const bounce = max(0, 1 - Math.abs(t - 1.03) * 8) * (lava ? 0 : 0.095);
    hips.addScaledVector(forward, -(lava ? 0.24 : 0.91) * ease(t, 0, 0.87));
    hips.y += 0.91 + (lava ? 0.36 : 0.14) * kick - 0.62 * drop + bounce;
    hips.y = max(hips.y, height(hips.x, hips.z) + 0.22);
    mesh.rotation.set(-1.46 * drop - 0.2 * kick, dir, 0.21 * drop, 'YXZ');
  }
  miner.fall(t, poison ? 0 : (0.61 + 0.39 * kick) * (1 - drop), poison ? 0.94 * impact : 0, drop);
  pelvis(mesh, hips);
  center.copy(hips);
  if (death.attacker?.startsWith('megamonodontium-') && attacker)
    center.y = max(center.y, attacker.y + 0.28);
  center.y += shark ? 0.12 + drop * 0.55 : 0.15;
  // Leave the assailant in the near edge of the shot for a melee strike.
  const reach = max(3.15 + 0.56 * drop, 2.14 / camera.aspect);
  const angle = shark ? 1.59 : attacker ? 1.31 : 0.76;
  if (attacker) center.addScaledVector(forward, 0.49);
  camera.position
    .copy(center)
    .addScaledVector(side, reach * sin(angle))
    .addScaledVector(forward, reach * cos(angle));
  camera.position.y += 0.79 + 1.23 * drop;
  if (shark && deep > 0.5) camera.position.y = water - deep + 0.24;
  else if (shark) camera.position.y = water + 0.92;
}

export function drawRescue(death, meal, hunter, me, actors, camera, center, glow, sea, fx) {
  const { cause, t } = death;
  const miner = actors.get(me.id);
  const attacker = hunter?.mesh.position || actors.get(death.attacker)?.mesh.position;
  const tint = { dilophosaurus: 0xbaff25, herd: 0xd39b53, lava: 0xff6118, venom: 0xace65e, shark: 0xa4f4ff, bug: 0xffbc73 }[cause] || 0xffdfab;
  if (hunter && cause === 'raptor') {
    collapse({ cause, t: max(0, t - 0.18) }, miner, me, attacker, center, camera, sea);
  } else if (hunter) feed(meal, hunter, miner, center, camera, sea);
  else collapse(death, miner, me, attacker, center, camera, sea);
  if(cause==='dilophosaurus'){
    miner.mesh.scale.y=1-.9*ease(t,.38,1.95);
    center.y-=.52*ease(t,.38,1.8);
  }
  const eye = camera.position;
  eye.y = max(eye.y, height(eye.x, eye.z) + 0.45);
  glow.color.setHex(tint);
  glow.position.copy(eye).lerp(center, 0.39);
  glow.position.y += 0.88;
  glow.intensity = (cause === 'lava' ? 20 : 7) * (1 - ease(t, 1.9, 3.55));
  miner.mesh.material.emissive.setHex(cause === 'lava' ? 0x852502 : cause==='dilophosaurus'?0x537815:0);
  if (!death.burst && t >= 0.16) {
    death.burst = true;
    fx.burst(center, hunter ? 8 : 29, tint, cause === 'lava' ? 5.3 : 2.64, cause === 'shark' && !me.dive);
  }
}
