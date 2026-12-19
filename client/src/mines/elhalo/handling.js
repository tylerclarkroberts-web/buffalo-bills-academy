import {Quaternion,Vector3} from 'three';

const forward=new Vector3(0,0,1), direction=new Vector3(), inverse=new Quaternion();

// Aim the sleeve from its wrist socket at an elbow just outside the frame.
// The glove can stay on the magazine while the arm swings under the stock.
export function alignSleeve(hand,side) {
  if (!hand.visible) return;
  const gun=hand.parent;
  const sleeve=hand.children[0].children[0];
  if (!sleeve) return;
  // Keep the elbow below its own wrist as it crosses the screen.
  const wrist=direction.copy(sleeve.position).applyQuaternion(hand.quaternion)
    .add(hand.position).multiplyScalar(gun.scale.x).applyQuaternion(gun.quaternion).add(gun.position);
  direction.set(wrist.x*.72+side*.084,-.49,-.045).sub(gun.position)
    .applyQuaternion(inverse.copy(gun.quaternion).invert()).divideScalar(gun.scale.x)
    .sub(hand.position).applyQuaternion(inverse.copy(hand.quaternion).invert()).sub(sleeve.position);
  sleeve.scale.z=Math.min(1.6,Math.max(.87,direction.length()/.4));
  sleeve.quaternion.setFromUnitVectors(forward,direction.normalize());
}

// Local weapon space. The magazine, pump and hand share a clock even when
// a streak speeds up the reload. Every transform is absolute, so a swap
// halfway through a reload needs no cleanup on the outgoing weapon.
const ease=t=>t<=0 ? 0 : t>=1 ? 1 : t*t*(3-2*t);
const mix=(a,b,t)=>a+(b-a)*t;

export function poseHands(parts,id,rl,kick,throwing,calm) {
  const {leftHand:left,rightHand:right,mag,cell,pump,handle,slide,shell}=parts;
  const p=rl.progress, out=rl.magOut;
  const home=left.userData.home;
  const pulse=(a,b,c,d)=>ease((p-a)/(b-a))*(1-ease((p-c)/(d-c)));
  const grip=pulse(.012,.125,.63,.76);
  const rack=(handle || slide || parts.bolt) ? pulse(.72,.81,.91,.993) : 0;
  const tube=id==='cohetes';
  const item=mag || cell;
  if (item) {
    const h=item.userData.home;
    // Clear the well before swinging towards the belt. The twin launcher
    // cassette and the energy cells come out along their own axes.
    const sweep=calm ? 0 : pulse(.21,.37,.38,.54);
    const travel=calm ? .42 : 1;
    item.position.set(h.x-.102*sweep-(cell ? .092*out : 0),
      h.y+travel*out*(tube ? -.095 : id==='agujas' ? .132 : cell ? -.075 : -.166)-.062*sweep,
      h.z+travel*out*(tube ? .32 : id==='pistol' ? .042 : cell ? -.033 : -.024));
    item.rotation.set(h.rx+.21*sweep,h.ry,h.rz-.21*sweep);
  }
  const fitted=!!left.children[0].children.length;
  const fingers=left.children[0].morphTargetInfluences;
  const trigger=right.children[0].morphTargetInfluences;
  trigger[1]=kick;
  trigger[0]=.22*rl.away;
  fingers[0]=0;
  if (throwing>.02) return;
  if (pump && !rl.away) left.position.z=home.z+pump.position.z-pump.userData.home.z;
  if (!rl.away) return;
  left.visible=!home.hidden || rl.handActive>.015;
  if (parts.action && (id==='trabuco' || id==='chata' || id==='revolver')) {
    const drum=parts.action.position;
    const radius=id==='revolver' ? .052 : .096;
    left.position.set(mix(home.x,drum.x-radius,grip),mix(home.y,drum.y-.032,grip),mix(home.z,drum.z,grip));
    left.rotation.z=home.rz+(fitted ? 1.18 : -.83)*grip;
    fingers[0]=grip*.52;
  } else if (item) {
    const pos=item.position;
    const reach=grip+ rack*(1-grip);
    const loadX=pos.x-(tube ? .145 : cell ? .044 : .051);
    const loadY=pos.y-(tube ? .045 : cell ? .015 : .041);
    const loadZ=pos.z+(tube ? .16 : .027);
    const action=handle || slide;
    const x=action ? Math.min(-.054,action.position.x-.018) : -.06;
    const z=action ? action.position.z+.054 : .17+rl.rack*.06;
    left.position.set(mix(mix(home.x,loadX,grip),x,rack)-.054*Math.sin(reach*Math.PI),
      mix(mix(home.y,loadY,grip),slide ? .002 : .017,rack),
      mix(mix(home.z,loadZ,grip),z,rack));
    left.rotation.set(home.rx+.31*grip+.16*rack,home.ry-.36*reach,
      home.rz+(fitted ? 1.38 : -.97)*grip+(fitted ? .78 : -.45)*rack+item.rotation.z);
    fingers[0]=Math.sin(Math.PI*reach);
  } else if (shell) {
    const feed=pulse(.035,.115,.68,.79);
    const port=direction.copy(shell.position);
    if (parts.barrels) port.applyQuaternion(parts.barrels.quaternion).add(parts.barrels.position);
    left.position.set(mix(home.x,port.x-.044,feed),
      mix(home.y,port.y-.133+.11*rl.shellIn,feed),
      mix(home.z,port.z+.04,feed)+(pump ? rl.rack*.09 : 0));
    left.rotation.z=home.rz+(fitted ? 1.12 : -.62)*feed;
    fingers[0]=feed*(1-rl.shellIn)*.78;
  }
}
