import { feelOf, reloadPose } from './gunfeel.js';
import { Vector3, Quaternion, Euler, MathUtils } from 'three';

// Third-person grips in the mount's local coordinates. Moving the weapon
// drives both wrists, including while recoiling or looking uphill.
const grips = {
  rifle: [[0,-.085,-.055],[-.041,-.073,-.316]],
  rafaga: [[0,-.078,-.078],[-.04,-.065,-.33]],
  cuates: [[.116,-.062,-.057],[-.116,-.062,-.057]],
  clavadora: [[0,-.062,-.055],[-.024,-.066,-.314]],
  carabina: [[0,-.012,-.093],[-.025,-.045,-.34]],
  aguijon: [[0,-.061,-.061],[-.025,-.035,-.351]],
  trabuco: [[0,-.062,-.05],[-.032,-.044,-.39]],
  lanzallamas: [[0,-.072,-.014],[-.112,-.114,-.237]],
  haz: [[0,-.055,-.029],[-.043,-.017,-.295]],
  acido: [[.02,-.003,-.078],[-.039,-.005,-.218]],
  arpon: [[0,-.056,-.085],[-.046,-.025,-.397]],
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

// World weapons share their mesh buffers with pickups. Move only the nodes
// on this player's clone, and always restore from home after an interruption.
const sidearms={
  pistol:[[0,-.06,-.039],[-.055,-.102,-.082]],
  rayo:[[0,-.078,.08],[-.047,-.062,-.118]],
  chispas:[[0,-.011,0],[-.047,-.062,-.206]],
  revolver:[[0,-.065,-.031],[-.055,-.105,-.069]],
  chata:[[0,-.025,-.043],[-.049,-.087,-.109]],
  plasma:[[0,.024,-.195],[-.045,-.066,-.218]],
  agujas:[[0,-.071,-.024],[-.052,-.103,-.089]],
  escopetita:[[0,-.046,.026],[-.044,-.051,-.195]],
};

export function workWeapon(hero,id,progress) {
  const gun=hero.gunMount.children[0]?.children[0];
  if (!gun || (!progress && !hero.working)) return null;
  hero.working=progress>0;
  const pose=reloadPose(feelOf(id).reload,progress,id);
  const {magOut,rack,shellIn,ventOpen}=pose;
  const feed=hero.feedPoint ||= new Vector3();
  feed.set(-.045,-.19+.11*shellIn,-.04);
  for(const part of gun.children) {
    const h=part.userData.home;
    if (!h) continue;
    switch(part.name) {
      case 'mag':
      case 'cell': {
        const launcher=id==='cohetes';
        part.position.set(h.x-.095*magOut,h.y-(id==='agujas' ? -.15 : .19)*magOut,
          h.z+(launcher ? .25 : .035)*magOut);
        feed.copy(part.position);
        feed.x-=launcher ? .14 : .045;
        feed.y-=.033;
        break;
      }
      case 'barrels': part.rotation.x=h.rx-.72*ventOpen; break;
      case 'pump': part.position.z=h.z+.09*rack; break;
      case 'handle':
      case 'slide':
      case 'bolt': part.position.z=h.z+.064*rack; break;
    }
  }
  if (!progress) return null;
  feed.multiplyScalar(gun.scale.x).add(gun.position);
  return pose;
}

export function holdLongGun(hero,id,pitch,aim=1,recoil=0,work=null,draw=0,brace=false) {
  const grip=grips[id] || (brace && sidearms[id]);
  if (!grip || !hero.elbows?.[1]) return false;
  for (const arm of hero.arms) arm.userData.rest ||= arm.position.clone();
  hero.holding=true;
  const away=work?.away || 0;
  pitch+=.26*away-.64*draw;
  rotation.setFromEuler(angles.set(pitch,(1-aim)*1.08+.45*away,(1-aim)*-.16-.55*away,'YXZ'));
  // Undo torso lean in the mount before solving either wrist. A planted
  // crouch or a hard strafe must not point the barrel into the ground.
  if (hero.spine) rotation.premultiply(wrist.copy(hero.spine.quaternion).invert());
  const high=Math.sin(pitch), launcher=id==='cohetes';
  trigger.set(launcher ? .208 : .184,1.49+.176*aim+.235*high+(launcher ? .074 : 0),
    -.505+.036*aim+.046*recoil+.073*high*high);
  trigger.y-=.15*away+.17*draw;
  trigger.z-=.085*away;
  socket.fromArray(grip[0]).applyQuaternion(rotation);
  target.fromArray(grip[1]);
  if(work) {
    const p=work.progress;
    const loading=MathUtils.smoothstep(p,0,.13)*(1-MathUtils.smoothstep(p,.64,.79));
    const rack=MathUtils.smoothstep(p,.73,.82)*(1-MathUtils.smoothstep(p,.9,1));
    target.lerp(hero.feedPoint,loading);
    target.y+=.063*rack;
    target.z+=.12*rack+.07*work.rack;
  }
  target.applyQuaternion(rotation).sub(socket).add(trigger);
  reach(hero,0,target);
  reach(hero,1,trigger);
  const mount=hero.gunMount;
  wrist.invert();
  mount.quaternion.copy(wrist).multiply(rotation);
  mount.position.copy(palm).sub(socket.applyQuaternion(wrist));
  return true;
}
