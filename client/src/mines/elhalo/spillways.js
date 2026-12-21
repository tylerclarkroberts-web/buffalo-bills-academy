// The crest gates fit between the concrete piers. The centre chute
// keeps running between releases, all five bays surge on the same clock.
import * as T from 'three';
import { DAM, FLOOD, terrain, creekWaterY } from '../../../../server/elhalo/map.js';
import { FALL_TIME, SPILL_SECONDS, SPILLWAYS, flightTo, floodHeight, opening, spillPoint } from '../../../../server/elhalo/flood.js';
import { casting, currentMaterial, sheet } from './sluice.js';

const smooth = T.MathUtils.smoothstep;
const travel = 2.94;
const drained = Math.max(...SPILLWAYS.map(gate=>gate.start))+SPILL_SECONDS+FALL_TIME;
function hardware(parent,gate,map) {
  const q = spillPoint(gate,0,0), mount = new T.Group();
  mount.position.set(q.x,q.y,q.z);
  mount.rotation.y = -gate.angle;
  parent.add(mount);
  const w = 2*Math.hypot(q.x-DAM.cx,q.z-DAM.cz)*Math.tan(gate.half);
  const iron=0x38403e, rust=0x944625, paint=0x39635f, rim=0xa79776;
  const box = (b,h,d,x,y,z,c) => [new T.BoxGeometry(b,h,d).translate(x,y,z),c];
  const frame = [
    box(w,travel,.14,0,-travel/2,-.4,0x101917),
    box(w+.14,.25,1.64,0,.18,-.57,iron),
    box(w,3.13,.21,0,-travel-1.53,.23,0xada091),
    box(w,.19,.32,0,-travel,.22,rust),
    box(w,.18,.32,0,-travel-3.04,.22,0x75604d),
  ];
  const panel = [box(w-.16,travel,.14,0,-travel/2,-.13,paint)];
  for (let i=0;i<5;i++) {
    panel.push(box(w-.16,.104,.13,0,-.17-i*.64,0,i ? iron : 0xf3b54f));
  }
  for (const s of [-1,1]) {
    const x=s*(w/2-.066);
    frame.push(box(.155,6.13,.62,x,-2.87,-.03,rust),
      box(.078,6.14,.14,x,-2.87,.3,rim),
      box(.13,2.8,.11,s*w*.35,-travel-1.5,.35,0x83796c));
    for (let i=0;i<8;i++) frame.push([new T.CylinderGeometry(.052,.052,.067,6)
      .rotateX(Math.PI/2).translate(x,-i*.79-.17,.39),iron]);
    panel.push(box(.092,travel,.13,s*w*.25,-travel/2,.048,iron));
  }
  const slide=casting(panel,map,{outdoors:true});
  slide.name = 'Drop gate';
  mount.add(casting(frame,map,{outdoors:true}),slide);
  return slide;
}

// Sample each column independently. Track the foot of the jet as the
// receiving water rises, then turn the last few rows out into whitewater.
function cascade(parent,gate,material,lowEnd) {
  const across=lowEnd ? 8 : 16, rows=lowEnd ? 20 : 36, fan=6;
  const {mesh,p,color,uv}=sheet(parent,across+1,rows+fan+1,material);
  const columns = Array.from({length:across+1},(_,i) => {
    const u = 2*i/across-1, {x,z}=spillPoint(gate,u,FALL_TIME);
    return {u,x,z,bed:Math.max(terrain(x,z),creekWaterY(z)),phase:x*3.71};
  });
  const q = {};
  return (since,t) => {
    const age = since-gate.start;
    mesh.visible = age>0 && age<SPILL_SECONDS+FALL_TIME;
    if (!mesh.visible) return;
    for (let i=0;i<=across;i++) {
      const {u,x,z,bed,phase} = columns[i];
      const pool = Math.max(bed,floodHeight(x,z,since));
      // Once the shutter shuts, let the last of the water fall away
      // from the lip. A late join uses the same head and tail positions.
      const hit = flightTo(pool);
      const head = Math.min(hit,age*(.982+.018*Math.cos(phase)));
      const tail = Math.min(head,Math.max(0,age-SPILL_SECONDS));
      const reach = smooth(age-hit,0,.35)*smooth(SPILL_SECONDS+hit-age,0,.65);
      for (let j=0;j<=rows+fan;j++) {
        const k=j*(across+1)+i, f=Math.min(1,j/rows), v=Math.max(0,(j-rows)/fan);
        const flight = tail+(head-tail)*f;
        const force = opening(age-flight);
        const a = phase+flight*15-t*13;
        const curl = Math.sin(a)*Math.cos(phase*.43+flight*22-t*17);
        const roll = Math.cos(phase*.83+t*5-8*v);
        const turbulent = smooth(flight,0,1.65);
        // The sheet narrows as the gate rises. Curl the leading edge
        // back underneath, then let the crest break outwards at impact.
        const span = .7+.3*smooth(force,0,.23);
        spillPoint(gate,u*span,flight,q);
        const foam = reach*Math.sin(Math.PI*v);
        const turn = (1-reach)*Math.min(1,head*2)*(head-tail)*v;
        const out = (.09+.43*curl-.46*u**6)*turbulent + v*reach*(3.2+.73*roll) - .57*turn;
        const y = q.y + foam*force*(1.79+.56*roll+.55*curl) - .32*v*reach
          + turbulent*.11*curl + turn*(v-.5);
        p.setXYZ(k,q.x+.18*turbulent*roll,y,q.z+out);
        uv.setXY(k,q.x*.62,-flight*5-2*v);
        const froth = Math.min(1,.08+.33*turbulent+.19*curl+.18*u**4+
          .41*foam+.19*smooth(f,.82,1)+.1*(1-force));
        color.setXYZ(k,.037+.74*froth,.315+.59*froth,.39+.59*froth);
      }
    }
    p.needsUpdate=color.needsUpdate=uv.needsUpdate=true;
  };
}

export function buildSpillways(parent,map,currents,lowEnd,reduced) {
  const time={value:0}, material=currentMaterial(currents,time);
  material.fog = true;
  const bays = SPILLWAYS.map(gate=>({
    gate, slide:gate.chute ? null : hardware(parent,gate,map),
    flow:cascade(parent,gate,material,lowEnd),
  }));
  let last;
  function set(since) {
    if (since<0 || since>=drained) since=-1;
    if (since===last) return;
    last=since;
    time.value = reduced ? 0 : since;
    for (const {gate,slide,flow} of bays) {
      if (slide) slide.position.y = -travel*opening(since-gate.start);
      flow(since,time.value);
    }
  }
  function spray(since,random,emit) {
    if (reduced || since<FLOOD.delay || since>=drained) return;
    const gate = SPILLWAYS[Math.floor(random()*SPILLWAYS.length)];
    if (opening(since-gate.start-FALL_TIME)<=0) return;
    const {x,z}=spillPoint(gate,random()*2-1,FALL_TIME);
    emit(x,Math.max(terrain(x,z),creekWaterY(z),floodHeight(x,z,since))+.4,z+1);
  }
  return {set,spray,frozen:material.userData.frozen};
}
