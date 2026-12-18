// Pose only the visual rig. Match snapshots and collision positions stay unchanged.
import { groundAt, terrain } from '../../../../server/elhalo/map.js';

const clamp=(x,limit=1)=>Math.max(-limit,Math.min(limit,x));
const ease=(a,b,s)=>a+(b-a)*s;

// Each stride advances with distance. For the planted half, solve a hip and
// knee triangle to carry the foot back at walking speed. The other foot lifts.
export function stride(phase,run,hip,ground,duck=0) {
  const swing=Math.sin(phase);
  const lift=Math.max(0,Math.cos(phase));
  const step=-run*.39*swing;
  const shin=.445, thigh=hip-shin;
  const drop=hip-.032-.073*run-duck-ground-lift*run*.19;
  const length=Math.hypot(drop,step);
  const knee=Math.acos(clamp((length*length-thigh*thigh-shin*shin)/(2*thigh*shin)));
  const angle=Math.atan2(step,drop)-Math.atan2(shin*Math.sin(knee),thigh+shin*Math.cos(knee));
  return {angle,knee};
}

// The hips face the crosshair. Solve sideways reach separately so strafing
// doesn't produce a forward kick. Sample the surface under each moving boot.
function playerStep(m, c, i, phase, run, compression, sin, cos, detailed) {
  const s=m.motion, leg=m.legs[i], knee=m.knees[i];
  const side=i ? 1 : -1;
  const stride=Math.sin(phase)*run*(.39-.15*s.duck);
  const forward=stride*s.front;
  const lateral=stride*s.side + side*(.046+.112*s.duck);
  const scale=m.root.scale.y;
  const x=scale*(leg.position.x+lateral), z=-forward*scale;
  const floor=detailed && s.air<.25
    ? clamp((groundAt(c.x+x*cos+z*sin,c.z+z*cos-x*sin,c.y)-c.y)/scale,.14) : 0;
  const swing=Math.max(0,Math.cos(phase));
  const lift=run*swing*swing*(.174-.089*s.duck);
  const thigh=Math.abs(knee.position.y), shin=leg.position.y-thigh;
  const drop=Math.max(.2,leg.position.y-compression-floor-lift);
  const vertical=Math.hypot(drop,lateral);
  const bend=Math.acos(clamp((vertical*vertical+forward*forward-thigh*thigh-shin*shin)/(2*thigh*shin)));
  const hip=Math.atan2(-forward,vertical)-Math.atan2(shin*Math.sin(bend),thigh+shin*Math.cos(bend));
  leg.rotation.order='YZX';
  // Lead with the knee that was already swinging, then extend the boots
  // on descent. Freeze the lead until the next takeoff.
  const lead=side*s.lead;
  const tuck=1-s.extend;
  leg.rotation.x=ease(hip,-.37-tuck*(.48+lead*.34),s.air);
  leg.rotation.z=-Math.atan2(lateral,drop);
  knee.rotation.x=ease(bend,.54+tuck*(.65-lead*.21),s.air);
}

export function animateBody(m,c,dt,time,state,active,detailed,calm,crouched=false,clearance=0) {
  if (!m?.spine) return;
  const {root,spine,legs,knees,arms,elbows}=m;
  // The man and wolf share an outer root. Local compression must not accumulate.
  if (m.kind==='nahual') root.position.y=0;
  const s=m.motion ||= {x:c.x,z:c.z,y:c.y,yaw:c.yaw,phase:0,speed:0,side:0,front:0,turn:0,dip:0,air:0};
  const dx=c.x-s.x,dz=c.z-s.z,dy=c.y-s.y,distance=Math.hypot(dx,dz);
  const yaw=c.yaw-s.yaw, sin=Math.sin(c.yaw),cos=Math.cos(c.yaw);
  const blend=1-Math.exp(-dt*15), moving=distance<1.5 && distance>.0001 && dt>.0001;
  const pace=moving?Math.min(1,distance/(dt*3.9)):0;
  s.speed=ease(s.speed,pace,blend);
  s.side=ease(s.side,moving?(dx*cos-dz*sin)/distance:0,blend);
  s.front=ease(s.front,moving?(-dx*sin-dz*cos)/distance:0,blend);
  s.turn=ease(s.turn,clamp(Math.atan2(Math.sin(yaw),Math.cos(yaw)) / Math.max(.01,dt*4)),blend);
  s.x=c.x; s.z=c.z; s.y=c.y; s.yaw=c.yaw;
  if (moving) s.phase+=Math.min(distance*3.1,dt*15)*(1-s.air);
  const seated=state==='seated', down=state==='down', heavy=m.kind==='gordo';
  const charge=state==='windup', airborne=state==='leap', landed=state==='slam';
  if (landed && !s.landed) s.dip=1;
  s.landed=landed;
  s.dip*=Math.exp(-dt*7);
  const player=m.kind==='player' && state==='player';
  // A jump has zero vertical speed at its apex. Use distance from the
  // actual support surface with hysteresis to avoid a false landing there.
  const flying=player && clearance>(s.flying ? .055 : .15);
  if (!s.flying && flying) s.lead=Math.cos(s.phase)>0 ? -1 : 1;
  s.lead ??= 1;
  if (player && !flying && s.flying && Math.abs(dy)<1.2) {
    s.impact=Math.min(1,(s.descent || 0)/8);
    s.landing=0;
  }
  s.flying=flying;
  s.descent=flying ? Math.max(s.descent || 0,-dy/Math.max(dt,.001)) : 0;
  s.air=player ? ease(s.air,flying ? 1 : 0,blend) : 0;
  s.extend=ease(s.extend || 0,flying && s.descent>1 ? 1 : 0,blend);
  s.duck=player ? ease(s.duck || 0,crouched && !flying ? 1 : 0,blend) : 0;
  if (s.impact) {
    s.landing+=dt;
    const u=s.landing/.085;
    s.dip=s.impact*u*Math.exp(1-u);
    if (!player || u>7) s.impact=0;
  }
  const run=seated||down?0:s.speed*(1-s.air), dip=calm?0:s.dip;
  const walk=state==='walk' || state==='player' || state==='idle' || !state;
  const strideK=walk ? run : 0;
  const lean=calm||seated||down?0:1;
  const breath=lean*Math.sin(time*2.8+c.x*.12)*.013;
  spine.rotation.set(
    lean*(breath-.13*run+.12*s.front*run-.32*dip-(charge ? .18:0)),
    lean*(.13*strideK*Math.sin(s.phase)-.14*s.turn),
    lean*(-.13*s.turn*run-.1*s.side*run+breath*.52)
  );
  if (player) {
    spine.rotation.x-=.31*s.duck+.13*run*lean;
    spine.rotation.y+=lean*(.24*s.side*run-.09*s.turn);
    spine.rotation.z+=lean*.044*run*Math.cos(s.phase);
  }
  if (down) spine.rotation.x=-1.35;
  // The skirt conceals La Dona's knees. Keep the hem above the floor.
  if (heavy) {
    root.scale.y=1-(charge ? .09:0)-dip*.12;
    if (charge) root.position.y=c.y;
  }
  const bend=charge ? .17:0;
  const sink=.036+.06*run+.44*s.duck+.124*dip
    +lean*.045*run*Math.cos(2*s.phase);
  if (player) root.position.y=c.y-sink*root.scale.y;
  else if (knees[0] && !seated && !down && !airborne && (walk||charge||landed)) {
    const compression=.036+.054*run+bend+.11*dip;
    if (charge) root.position.y=c.y;
    root.position.y+= -compression+.052*run*Math.cos(2*s.phase);
  }
  for (let i=0; i<2; i++) {
    const sign=i?1:-1, phase=s.phase+i*Math.PI;
    const knee=knees[i], elbow=elbows[i];
    if (knee) {
      legs[i].rotation.z=0;
      if (player) playerStep(m,c,i,phase,strideK,sink,sin,cos,detailed);
      else if (seated) knee.rotation.x=1.15;
      else if (airborne) knee.rotation.x=.86+sign*.18;
      else if (!down && (walk||charge||landed)) {
        const offset=detailed ? clamp(terrain(c.x+sign*.19*cos,c.z-sign*.19*sin)-terrain(c.x,c.z),.095) : 0;
        const pose=stride(phase,strideK,legs[i].position.y,offset,bend+.11*dip);
        const turn=clamp(.5+.5*s.front);
        legs[i].rotation.x=ease(pose.angle+.75*Math.sin(phase)*strideK*(1-turn),-.8+sign*.3,s.air);
        legs[i].rotation.z=-s.side*strideK*Math.sin(phase)*.39;
        knee.rotation.x=ease(pose.knee,1,s.air);
      } else knee.rotation.x=down ? .43:.15;
    }
    if (elbow) {
      const fold=seated ? .45:down ? .54:active ? .18:.28+.48*run;
      elbow.rotation.x=ease(elbow.rotation.x,-fold,blend);
      // Preserve the authored reaching pose when carrying a prop.
      arms[i].rotation.x-=elbow.rotation.x*.48;
      if (walk && !active && !down && !seated) arms[i].rotation.x+=.15*strideK*Math.sin(phase);
    }
  }
}

// Give each defeated silhouette momentum, a fall and a short settle.
// Never add simulation bodies or leave anything obstructing the path.
export function fallPose(d,dt,calm) {
  d.age+=dt;
  const root=d.m.root, u=Math.min(1,d.age/d.duration);
  if (d.launch && !calm) {
    const {vx,vz,vy,spin,limit} = d.launch;
    const t = Math.min(d.age, limit/Math.hypot(vx,vz));
    const x = d.x+vx*t, z = d.z+vz*t;
    const y = d.y + d.age*(vy-9*d.age);
    const floor = terrain(x,z);
    if (y < floor) d.duration = Math.min(d.duration,d.age+.2);
    root.position.set(x, Math.max(floor+.28,y), z);
    root.rotation.x += dt*spin;
    root.rotation.z += dt*d.sign*4;
  } else if (!calm) {
    const t=Math.min(1,u*1.5);
    const pitch=t*t*(3-2*t), bounce=Math.max(0,Math.sin((u-.66)*Math.PI*3))*(u>.66 ? .1:0);
    root.rotation.x=d.tilt+pitch*d.sign*1.47;
    root.rotation.z+=dt*d.roll;
    root.position.set(d.x+d.vx*t,d.y+.28*pitch+bounce,d.z+d.vz*t);
    if (d.m.elbows) for (const b of d.m.elbows) if (b) b.rotation.x-=dt*.8;
    if (d.m.knees) for (const b of d.m.knees) if (b) b.rotation.x+=dt*.85;
  }
  root.scale.setScalar(d.scale*(calm?1-u:Math.min(1,(1-u)*4)));
  return u>=1;
}
