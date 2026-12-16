import * as T from 'three';
import { makeMiner } from '../valley/figures.js';
import { disposeTree } from '../valley/facets.js';

const { sin, cos, hypot, atan2, acos, sqrt, min, max, PI } = Math;
const { smoothstep, lerp, clamp } = T.MathUtils;

// Solve the actual bent bind pose. The shin starts 15 mm behind the
// knee, while the thigh angles forward by the same amount.
const thigh=hypot(.38,.015), shin=hypot(.33,.015);
const thighRest=atan2(.015,.38), shinRest=atan2(.015,.33);

function plant([hip,knee,ankle],fore,down,pitch) {
  const bend=acos(clamp((fore*fore+down*down-thigh*thigh-shin*shin)/(2*thigh*shin),-1,1));
  const swing=-atan2(fore,down)-atan2(shin*sin(bend),thigh+shin*cos(bend));
  hip.rotation.x=swing+thighRest;
  knee.rotation.x=bend-thighRest-shinRest;
  ankle.rotation.x=pitch-swing-bend;
}

// All tracks are functions of shot time. The press can cut straight to a
// reduced-motion frame or seek back to the first step without a physics reset.
export function makePressMiner(scene, minerModels) {
  const {mesh}=makeMiner('press',minerModels);
  const [pelvis,coat,pack,neck,...bones]=mesh.skeleton.bones;
  // The model faces +Z. Turning down the hall places the left wrist on +X.
  const near=bones.slice(0,5), far=bones.slice(5,10);
  const [nearArm,nearElbow]=near.slice(3), [farArm,farElbow]=far.slice(3);
  const grip=new T.Vector3(), head=new T.Vector3();
  mesh.rotation.y=PI;
  mesh.frustumCulled=false;
  mesh.castShadow=mesh.receiveShadow=true;
  scene.add(mesh);

  function pose(t,still=false) {
    const step=(a,b)=>smoothstep(t,a,b);
    const arc=(a,b)=>sin(PI*step(a,b));
    const plantFoot=step(.44,1.1), first=step(0,.44);
    const test=arc(1.09,1.65), tension=step(1.58,1.95);
    const snap=step(1.95,2.15), fly=step(2.02,2.58);
    const brace=step(2.29,2.66), seat=step(2.48,2.85);
    const bounce=still?0:arc(2.85,3.13);
    const check=step(3.46,4.29), nod=still?0:arc(4.3,4.93);
    const breath=still?0:.012*sin(t*4.17);

    // Opposite foot plants on the lip. Only the camera-side boot steps
    // onto the die. The wrist moves first, the heels leave later.
    const stride=1-clamp(1-t/1.1,0,1)**1.12;
    const z=1.8-1.26*stride-.026*test+1.527*fly+.033*seat;
    const fore=z-lerp(1.596,.102,plantFoot)-1.424*step(2.032,2.559);
    const trailing=z-lerp(2.027,1.014,first)-.756*step(2.12,2.56);
    const nearPitch=.21*arc(.44,.81)-.21*arc(.83,1.1)-.57*arc(2.09,2.76)-.35*seat;
    const farPitch=.17*arc(0,.38)+.057*plantFoot-.057*fly+.45*arc(2.09,2.61);
    const nearY=.155+.217*arc(.44,1.1)+.303*arc(2.06,2.72)+.031*seat;
    const farY=.155+.154*arc(0,.44)+.002*(plantFoot-fly)+.228*arc(2.1,2.55);
    const height=min(.891-.051*test-.063*tension+.209*arc(1.98,2.62),
      nearY+.05+sqrt(max(0,.705**2-fore**2)),
      farY+.05+sqrt(max(0,.705**2-trailing**2)));
    const hipY=lerp(height,.216,seat)+.038*bounce;
    mesh.position.z=z;
    pelvis.position.y=hipY;
    plant(near,fore,hipY-.05-nearY,nearPitch);
    plant(far,trailing,hipY-.05-farY,farPitch);

    // The shoulders torque against the guide before the buckle goes taut.
    // Keep the free arm up through the fall, then brace it against the floor.
    const lean=.087+.125*test+.037*tension-.493*snap+.188*brace-.294*seat+.338*check;
    const twist=.19*arc(0,.48)-.228*plantFoot-.086*tension+.098*snap+.144*brace-.55*check;
    coat.rotation.set(lean,twist,-.057*tension+.113*snap-.05*seat,'YXZ');
    pack.position.y=.38+.013*arc(.43,1.11)+.037*arc(2,2.39)-.017*bounce;
    const reach=.39-.834*first+1.507*plantFoot+.076*tension+.389*snap-.617*brace-.279*seat-.959*check;
    nearArm.rotation.set(reach-lean,0,-.076-.17*snap-.269*seat-.13*check);
    nearElbow.rotation.x=-.18+.928*plantFoot+.209*snap-.491*brace-.241*seat-.433*check;
    farArm.rotation.set(-.36+.811*first-1.054*plantFoot-1.15*snap+2.11*brace+.58*seat-1.12*check,
      0,.091+.39*snap+.044*seat-.18*check);
    farElbow.rotation.x=-.094-.283*plantFoot+.177*snap+.653*brace-.746*check;

    // A startled glance at the falling ram, then a long look at the rescuer.
    const gaze=step(1.27,1.82)-step(1.97,2.32);
    const tip=.197*(1-snap)+.192*plantFoot-.301*snap+.121*seat+.101*check+.142*nod+breath;
    neck.rotation.set(tip-lean,-.073-.592*gaze-.88*check,-.103*check+.126*bounce,'YXZ');
    // Gold buckle on the near cuff, in elbow-local coordinates.
    nearElbow.localToWorld(grip.set(-.085,-.127,.155));
    neck.localToWorld(head.set(0,.175,.043));
    return {grip,head};
  }

  return {pose,dispose() { disposeTree(mesh); }};
}
