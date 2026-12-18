import { Vector3, Quaternion, Euler, MathUtils } from 'three';

// Third-person grips in the mount's local coordinates. Moving the weapon
// drives both wrists, including while recoiling or looking uphill.
const grips = {
  rifle: [[0,-.085,-.055],[-.041,-.073,-.316]],
  rafaga: [[0,-.078,-.078],[-.04,-.065,-.33]],
  cohetes: [[.044,-.049,.003],[-.034,-.042,-.28]],
  escopeta: [[0,-.061,.015],[-.036,-.054,-.277]],
  francotirador: [[0,-.056,-.013],[-.035,-.055,-.29]],
  laser: [[0,-.096,-.136],[-.035,-.074,-.344]],
};
const down = new Vector3(0,-1,0), halfTurn = new Quaternion(0,1,0,0);
const palm = new Vector3(0,-.302,.137);
const handAxis = new Vector3(0,palm.y,-palm.z).normalize();
const axis = new Vector3(), pole = new Vector3(), lower = new Vector3(), upper = new Vector3();
const target = new Vector3(), trigger = new Vector3(), socket = new Vector3();
const rotation = new Quaternion(), wrist = new Quaternion(), angles = new Euler();

// Solve the elbow triangle in torso space. The pole keeps each elbow
// outside the ribs. Shoulder travel absorbs the last few cm of reach.
function reach(hero,i,point) {
  const arm=hero.arms[i], elbow=hero.elbows[i], sign=i ? 1 : -1;
  const a=-elbow.position.y, b=palm.length();
  arm.position.copy(arm.userData.rest);
  arm.position.x=sign*(i ? .402 : .32);
  axis.subVectors(point,arm.position);
  const length=axis.length(), d=MathUtils.clamp(length,Math.abs(a-b)+.001,a+b-.009);
  axis.normalize();
  arm.position.addScaledVector(axis,length-d);
  const along=(a*a-b*b+d*d)/(2*d);
  pole.set(sign*.52,-1,.22);
  pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  upper.copy(axis).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
  lower.copy(axis).multiplyScalar(d).sub(upper).normalize();
  arm.quaternion.setFromUnitVectors(down,upper.normalize()).multiply(halfTurn);
  wrist.setFromUnitVectors(handAxis,lower).multiply(halfTurn);
  elbow.quaternion.copy(arm.quaternion).invert().multiply(wrist);
  arm.userData.lift=MathUtils.smoothstep(-upper.z,.03,.99);
}

export function releaseGrip(hero) {
  if (!hero.holding) return;
  for (let i=0;i<2;i++) {
    const arm=hero.arms[i];
    arm.position.copy(arm.userData.rest);
    arm.userData.lift=undefined;
    arm.rotation.set(0,Math.PI,0,'YXZ');
    hero.elbows[i].rotation.set(-.18,0,0);
  }
  hero.holding=false;
}

export function holdLongGun(hero,id,pitch,aim=1,recoil=0) {
  const grip=grips[id];
  if (!grip || !hero.elbows?.[1]) return false;
  for (const arm of hero.arms) arm.userData.rest ||= arm.position.clone();
  hero.holding=true;
  rotation.setFromEuler(angles.set(pitch,(1-aim)*1.08,(1-aim)*-.16,'YXZ'));
  // Undo torso lean in the mount before solving either wrist. A planted
  // crouch or a hard strafe must not point the barrel into the ground.
  if (hero.spine) rotation.premultiply(wrist.copy(hero.spine.quaternion).invert());
  const high=Math.sin(pitch), launcher=id==='cohetes';
  trigger.set(launcher ? .208 : .184,1.49+.176*aim+.235*high+(launcher ? .074 : 0),
    -.505+.036*aim+.046*recoil+.073*high*high);
  socket.fromArray(grip[0]).applyQuaternion(rotation);
  target.fromArray(grip[1]).applyQuaternion(rotation).sub(socket).add(trigger);
  reach(hero,0,target);
  reach(hero,1,trigger);
  const mount=hero.gunMount;
  wrist.invert();
  mount.quaternion.copy(wrist).multiply(rotation);
  mount.position.copy(palm).sub(socket.applyQuaternion(wrist));
  return true;
}
