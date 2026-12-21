import * as T from 'three';
import { parts } from './winter.js';
import { JOINT_LENGTH, layTracks } from './winterRails.js';
import { CABOOSE_DECK, HALF_GAUGE, TRAIN, TRAIN_CARS, trainRailAt, truckAt } from '../../../../server/elhalo/map.js';

const red=0xcf1533, cherry=0x921727, fir=0x086548, holly=0x05382f;
const coal=0x232437, brass=0xffb736, butter=0xffe598, snow=0xfffaf0, steel=0x99afc1;
const sides=[-1,1], radius=.425;
const stackZ=-1.31;

const axles=[-2.1,-1.2,-.3,.6,1.65,2.93,...TRAIN_CARS.flatMap(({centre,axle})=>[centre-axle,centre+axle])];

function drivers(root) {
  const wheel=parts(), motion=parts();
  // Both sides of an axle turn together. The crank pins all have the same throw.
  for(const side of sides) {
    const x=HALF_GAUGE*side;
    for(const [r,w,c] of [[radius,.17,coal],[.379,.19,brass],[.335,.198,cherry],[.282,.202,coal],[.106,.255,brass]]) {
      wheel.add(new T.CylinderGeometry(r,r,w,24).rotateZ(Math.PI/2),c,x,0,0);
    }
    for(let j=0;j<6;j++) wheel.add(new T.BoxGeometry(.055,.61,.05).rotateX(j*Math.PI/6),red,.958*side,0,0);
    wheel.ball(steel,.999*side,.177,0,.055,.069,.069);
    motion.box(steel,1.013*side,0,-.75,.052,.076,2.7);
    for(const z of [-2.1,-1.2,-.3,.6]) {
      motion.ball(brass,1.015*side,0,z,.055,.088,.088);
      motion.ball(coal,1.06*side,0,z,.02,.045,.045);
    }
  }
  const prototype=wheel.finish(root);
  const pairs=axles.map((z,i)=>{
    const mesh=i===0?prototype:prototype.clone();
    if(i) root.add(mesh);
    mesh.name='Axle '+i;
    return {mesh,z};
  });
  const rods=motion.finish(root);
  return (sample,angle)=>{
    // Each axle follows the rail under it as the cab and wagon take a bend.
    const wheels=pairs.map(({mesh,z})=>{
      const point=sample(z);
      mesh.position.copy(point.position);
      mesh.position.y+=radius;
      mesh.rotation.set(angle,point.yaw,0,'YXZ');
      return point.position;
    });
    const a=wheels[0], b=wheels[3];
    rods.position.lerpVectors(a,b,.5);
    rods.position.y+=radius+.177*Math.cos(angle);
    rods.rotation.set(Math.atan2(a.y-b.y,Math.hypot(b.z-a.z,b.x-a.x)),Math.atan2(b.x-a.x,b.z-a.z),0,'YXZ');
    rods.translateZ(.75+.177*Math.sin(angle));
    rods.scale.z=a.distanceTo(b)/2.7;
    return wheels;
  };
}

function engine(body,lights) {
  const drum=(c,r,z,l,y=1.03)=>body.add(new T.CylinderGeometry(r,r,l,24).rotateX(Math.PI/2),c,0,y,z);
  body.box(coal,0,.48,-.72,1.58,.26,3.89);
  body.box(cherry,0,.66,-.72,1.89,.17,3.86);
  body.box(brass,0,.76,-.72,1.94,.05,3.88);
  drum(fir,.53,-1.41,2.14);
  for(const z of [-2.44,-2.2,-1.75,-1.04,-.54]) drum(brass,.553,z,.056);
  drum(coal,.537,-2.52,.135);
  drum(brass,.495,-2.598,.051);
  drum(0xf0c787,.447,-2.637,.042);
  // A wind-up toy face with rosy cheeks and a curved enamel smile.
  for(const s of sides) {
    body.ball(coal,s*.156,1.12,-2.67,.061,.091,.028);
    lights.ball(snow,s*.156-.015,1.153,-2.695,.018);
    body.ball(0xf17867,.285*s,.99,-2.67,.077,.041,.016);
  }
  body.add(new T.TorusGeometry(.143,.018,6,18,Math.PI*.75).rotateZ(Math.PI*1.125),cherry,0,1.026,-2.68);
  body.box(red,0,.47,-2.67,1.88,.23,.18);
  for(let j=-5;j<=5;j++) body.add(new T.BoxGeometry(.104,.35,.095).rotateX(.31),j%2?snow:red,j*.149,.27,-2.74);
  body.box(brass,0,.109,-2.794,1.83,.063,.085);
  for(const s of sides) {
    body.box(coal,s*.682,.817,-2.375,.314,.24,.25);
    lights.ball(0xffed9a,s*.682,.836,-2.52,.107,.107,.056);
    body.rod(brass,[.548*s,1.15,-2.4],[.548*s,1.15,-.35],.041);
    for(const z of [-2.22,-1.9,-.86,-.51]) body.ball(brass,.54*s,1.15,z,.064);
    body.box(cherry,.754*s,.921,-1.28,.157,.31,.84);
    for(let i=0;i<5;i++) body.box(brass,.84*s,.92,-1.57+i*.148,.023,.183,.056);
  }
  // Flared funnel, steam dome, and a polished brass bell.
  for(const [y,bottom,top,h,c] of [[1.57,.237,.172,.16,brass],[1.81,.166,.196,.37,coal],
    [2.056,.187,.304,.17,coal],[2.16,.314,.314,.057,brass],[2.195,.28,.28,.022,coal]]) {
    body.add(new T.CylinderGeometry(top,bottom,h,18),c,0,y,stackZ);
  }
  body.ball(brass,0,1.55,-.685,.215,.243,.215);
  body.add(new T.TorusGeometry(.147,.025,6,16,Math.PI),brass,0,1.66,-2.034);
  body.add(new T.CylinderGeometry(.063,.114,.13,12),brass,0,1.666,-2.034);
  body.ball(butter,0,1.582,-2.034,.042);
}

function cabin(body,lights) {
  body.box(fir,0,1.623,.399,1.79,1.716,1.54);
  body.box(red,0,1.151,.392,1.83,.685,1.59);
  for(const y of [.87,1.434,1.532,2.335]) body.box(brass,0,y,.394,1.863,.039,1.616);
  for(const s of sides) {
    for(const z of [-.276,1.07]) body.box(holly,.895*s,1.58,z,.096,1.573,.125);
    for(const z of [.075,.705]) {
      body.box(brass,.91*s,1.946,z,.08,.686,.563);
      lights.box(0xffce72,.957*s,1.946,z,.026,.594,.49);
      body.box(holly,.977*s,1.946,z,.026,.61,.035);
    }
    body.box(brass,.473*s,1.982,-.408,.716,.618,.062);
    lights.box(0xffdc8a,.473*s,1.982,-.451,.613,.528,.034);
    body.box(holly,.473*s,1.982,-.479,.042,.548,.034);
    // A little holly sprig on each side panel.
    for(const k of sides) body.add(new T.SphereGeometry(1,8,5).scale(.06,.093,.224).rotateX(k*.35),fir,.938*s,1.183,.39+k*.224);
    for(const k of [-1,0,1]) body.ball(butter,.99*s,k?1.102:1.21,.39+.096*k,.068);
  }
  body.box(cherry,0,2.459,.39,2.055,.19,1.873);
  body.box(brass,0,2.374,.39,2.07,.061,1.902);
  body.box(red,0,2.625,.39,1.898,.205,1.755);
  body.box(snow,0,2.782,.39,1.923,.134,1.789);
  for(let i=-5;i<=5;i++) {
    body.ball(snow,i*.179,2.747,-.483,.136,.066+.027*Math.cos(i*5),.092);
    lights.ball(i%2?0xff5e42:butter,i*.18,2.321,-.566,.047,.062,.047);
  }
}

function tender(body,lights) {
  body.box(coal,0,.481,1.35,.36,.18,.664);
  body.box(holly,0,.745,2.407,1.77,.59,2.07);
  for(let i=0;i<4;i++) body.box(i%2?red:cherry,0,.9+i*.16,2.403,1.839,.154,2.093);
  for(const y of [.832,1.47]) body.box(brass,0,y,2.405,1.886,.068,2.134);
  for(const s of sides) {
    for(const z of [1.47,2.34,3.337]) body.box(fir,.929*s,1.144,z,.071,.612,.112);
    lights.ball(red,s*.747,1.2,3.47,.071);
  }
  const gifts=[
    [-.49,1.887,.78,.875,fir],[.37,1.87,.853,.718,red],
    [-.424,2.654,.738,.532,0x24649c],[.426,2.701,.652,.474,fir],
    [0,3.212,.39,.213,0xc82449]
  ];
  for(const [x,z,w,h,c] of gifts) {
    const y=1.492+h/2;
    body.box(c,x,y,z,w,h,w*.9);
    body.box(c,x,y+h*.429,z,w+.035,h*.148,w*.9+.037);
    body.box(brass,x,y,z,w+.044,h+.014,w*.157);
    body.box(brass,x,y,z,w*.157,h+.015,w*.9+.044);
    for(const side of sides) {
      const loop=new T.TorusGeometry(w*.136,w*.031,6,12).scale(1,.57,1).rotateZ(.46*side);
      body.add(loop,butter,x+side*w*.118,1.49+h+w*.094,z);
    }
  }
  body.add(new T.TorusGeometry(.273,.061,7,19),fir,0,1.164,3.471);
  for(let i=0;i<9;i++) lights.ball(i%2?red:butter,.276*Math.sin(i*.698),1.164+.276*Math.cos(i*.698),3.531,.036);
}

// Each car is centred between its own axle pair. A drawbar reaches from
// the front buffer to the previous car, with clearance for the curves.
function chassis(body,len) {
  body.box(coal,0,.509,0,1.61,.224,len);
  body.box(holly,0,.688,0,1.83,.175,len);
  body.box(brass,0,.776,0,1.85,.048,len);
  body.box(coal,0,.49,-len/2-.18,.26,.14,.76);
  for(const s of sides) {
    body.ball(brass,s*.91,.686,0,.053);
    for(const k of sides) body.box(steel,s*.61,.52,k*len/2,.27,.19,.093);
  }
}

function pines(body,lights) {
  // Tied-down nursery trees with rings of coloured lights and snowy tips.
  for(const z of [-.96,0,.96]) {
    body.box(0x94572f,0,1.015,z,.76,.435,.748);
    for(const y of [.882,1.173]) body.box(0xe2ad60,0,y,z,.806,.07,.79);
    const h=z?1.06:1.55;
    body.box(0x56311b,0,1.21,z,.165,.4,.165);
    for(let j=0;j<3;j++) {
      const r=.584-.108*j, y=1.237+h*j*.232;
      body.cone(j===1?fir:holly,0,y+h*.245,z,r,h*.49);
      body.cone(snow,0,y+h*.344,z,r*.669,h*.329);
      for(let i=0;i<8;i++) {
        const a=i*Math.PI/4+j*.5;
        lights.ball([0xff4333,butter,0x55dfff][(i+j)%3],Math.cos(a)*r*.837,y+h*.06,z+Math.sin(a)*r*.837,.047);
      }
    }
    body.ball(brass,0,1.25+h*.966,z,.094);
  }
  for(const s of sides) {
    for(const z of [-1.37,-.49,.49,1.37]) body.box(0x7f3927,s*.824,1.019,z,.107,.51,.109);
    for(const y of [.91,1.123]) body.box(red,s*.833,y,0,.102,.121,2.84);
    body.box(snow,s*.833,1.21,0,.112,.054,2.85);
  }
}

function mailCoach(body,lights) {
  const blue=0x124579, navy=0x102e54;
  body.box(blue,0,1.581,0,1.761,1.61,3.03);
  for(const y of [.905,2.245,2.367]) body.box(brass,0,y,0,1.814,.045,3.05);
  body.box(navy,0,2.456,0,1.965,.146,3.23);
  body.box(snow,0,2.579,0,1.96,.131,3.201);
  for(const s of sides) {
    const x=s*.907;
    for(const k of sides) {
      body.box(navy,x,1.586,k*1.412,.085,1.339,.082);
      body.box(brass,x,1.88,k*1.039,.073,.461,.465);
      lights.box(butter,x*1.054,1.88,k*1.039,.031,.378,.385);
      body.box(navy,x*1.082,1.88,k*1.039,.03,.39,.04);
      for(let i=0;i<3;i++) body.box(brass,x,1.475-i*.101,k*(.79-i*.042),.055,.058,.47-i*.084);
    }
    // Sealed letter and candy-stripe edging on the sliding door.
    body.box(navy,x,1.589,0,.065,1.257,1.283);
    body.box(snow,x*1.047,1.61,0,.032,.648,1.033);
    for(const k of sides) body.rod(red,[s*.98,1.898,k*.48],[s*.98,1.565,0],.027);
    body.ball(cherry,s*.994,1.56,0,.034,.109,.109);
    body.ball(brass,s*1.025,1.56,0,.02,.059,.059);
    for(let i=-4;i<=4;i++) body.box(i%2?red:snow,x,1.04,.125*i,.084,.09,.123);
  }
}

function caboose(body,lights) {
  const {front,back,top,half}=CABOOSE_DECK;
  const post=back-.13;
  const middle=(front+back)/2;
  // An open, brass-edged boarding platform with inset timber treads.
  body.box(coal,0,.528,middle,1.57,.212,back-front);
  body.box(holly,0,.672,middle,half*2,.128,back-front);
  const plank=(back-front)/10;
  for(let i=0;i<10;i++) {
    const z=front+plank*(i+.5);
    body.box(i===9?brass:i%2?0xa6582a:0xbe7137,0,top-.034,z,half*2,.068,plank-.009);
    for(const s of sides) body.ball(brass,s*.731,top,z,.023,.009,.023);
  }
  body.box(cherry,0,.524,back,1.814,.311,.07);
  for(let i=-6;i<=6;i++) body.box(i%2?snow:red,i*.133,.534,back+.036,.132,.178,.026,.26);
  // Red plank siding, a raised glazed cupola and a rear brakeman's porch.
  body.box(cherry,0,1.557,-.274,1.78,1.57,2.571);
  for(let i=0;i<9;i++) body.box(red,0,.894+.166*i,-.274,1.813,.155,2.59);
  body.box(holly,0,2.351,-.27,1.944,.182,2.806);
  body.box(brass,0,2.26,-.27,1.96,.057,2.821);
  body.box(snow,0,2.486,-.27,1.955,.123,2.795);
  body.box(cherry,0,2.766,-.177,1.47,.552,.962);
  body.box(holly,0,3.058,-.177,1.667,.12,1.164);
  body.box(snow,0,3.164,-.177,1.661,.111,1.161);
  for(const s of sides) {
    for(const z of [-1.484,.94]) body.box(brass,s*.896,1.509,z,.072,1.445,.071);
    for(const z of [-1.05,.5]) {
      body.box(holly,s*.915,1.757,z,.075,.646,.606);
      lights.box(0xffbd55,s*.963,1.757,z,.031,.527,.496);
      body.box(brass,s*.986,1.757,z,.032,.544,.046);
    }
    for(const k of sides) {
      lights.box(butter,.75*s,2.775,-.177+.203*k,.034,.331,.318);
      lights.box(butter,k*.327,2.775,-.177+.493*s,.533,.331,.03);
    }
    const x=s*(half-.058);
    for(const z of [front+.084,middle,post]) {
      body.rod(brass,[x,top,z],[x,1.625,z],.04);
      body.box(holly,x,.851,z,.146,.107,.149);
    }
    for(const y of [1.12,1.59]) body.rod(brass,[x,y,post],[x,y,front],.04);
    body.box(coal,x,1.78,post,.24,.314,.214);
    lights.ball(0xff260a,x,1.78,post+.132,.106,.118,.068);
    body.box(brass,x,1.948,post,.252,.044,.234);
    for(let i=0;i<6;i++) lights.ball(i%2?butter:red,x,1.545,front+.232+i*.307,.045);
  }
  // The wreath hangs on the door, clear of the boarding edge.
  body.box(holly,0,1.51,1.055,.821,1.464,.096);
  lights.box(butter,0,1.843,1.112,.544,.511,.021);
  body.add(new T.TorusGeometry(.308,.084,7,22),fir,0,1.492,1.19);
  for(let i=0;i<12;i++) lights.ball(i%2?red:butter,.303*Math.sin(i*.524),1.492+.303*Math.cos(i*.524),1.263,.044);
  for(const s of sides) body.ball(red,s*.129,1.806,1.268,.147,.102,.079);
  body.ball(brass,0,1.806,1.351,.077);
}

// Orient a carriage along the chord between its axles, including the grade.
function align(group,a,b,centre) {
  group.rotation.set(Math.atan2(a.y-b.y,Math.hypot(b.z-a.z,b.x-a.x)),Math.atan2(b.x-a.x,b.z-a.z),0,'YXZ');
  group.position.lerpVectors(a,b,.5);
  group.translateZ(-centre);
}

// La Troca still owns the collision, shadow and spinning weapon.
export function holidayTrain(truck,scene) {
  const tracks=layTracks();
  scene.add(tracks);
  const root=new T.Group(), loco=new T.Group(), wagon=new T.Group();
  root.name='Expreso Navideño';
  root.add(loco,wagon);
  for(const group of [loco,wagon]) {
    const body=parts(), lights=parts();
    if(group===loco) {
      engine(body,lights);
      cabin(body,lights);
    } else tender(body,lights);
    body.finish(group);
    lights.finish(group,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
  }
  const cars=TRAIN_CARS.map((car,i)=>{
    const group=new T.Group(), body=parts(), lights=parts();
    group.name=car.name;
    chassis(body,car.length);
    const paint=[pines,mailCoach,caboose][i];
    paint(body,lights);
    body.finish(group);
    lights.finish(group,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
    root.add(group);
    return group;
  });
  const spin=drivers(root);
  truck.root.add(root);
  let lastTime, lastDistance, parked, idleIn=0;
  return {
    setActive(active) {
      truck.root.children[0].visible=!active;
      root.visible=tracks.visible=active;
      lastTime=undefined;
    },
    tick(c,time,dt,calm,stopped,sound) {
      const {distance,speed}=c.distance===undefined ? truckAt(time,true) : c;
      const sin=Math.sin(c.yaw), cos=Math.cos(c.yaw);
      const sample=offset=>{
        const p=trainRailAt(distance-offset), dx=p.x-c.x, dz=p.z-c.z;
        return {position:new T.Vector3(dx*cos-dz*sin,p.y-c.y,dx*sin+dz*cos),yaw:p.yaw-c.yaw};
      };
      const wheels=spin(sample,calm?0:-distance/radius);
      align(loco,wheels[0],wheels[3],-.75);
      align(wagon,wheels[4],wheels[5],2.29);
      cars.forEach((car,i)=>align(car,wheels[6+2*i],wheels[7+2*i],0));

      // Distance drives wheel beats and steam. Never replay missed sounds
      // on joining, after a tab was hidden, or when the next delivery begins.
      const continuous=time>=lastTime && time-lastTime<.35;
      const crossed=(interval,offset=0)=>continuous && Math.floor((distance-offset)/interval)>Math.floor((lastDistance-offset)/interval);
      // Two exhaust beats per wheel turn, but just one visible plume.
      const stroke=Math.PI*radius;
      const leaving=continuous && parked && !stopped;
      const puff=!stopped && (crossed(2*stroke) || leaving);
      if (!stopped && (crossed(stroke) || leaving)) sound('trainChuff',c,speed,Math.floor(distance/stroke)%2===1);
      // The front and rear axles reach each joint at different times.
      if (continuous && !stopped) {
        for (const offset of [axles[0],axles.at(-1)]) {
          const at=distance-offset;
          if (at>=0 && crossed(JOINT_LENGTH,offset)) sound('trainClack',trainRailAt(at),speed);
        }
      }
      if(continuous && stopped!==parked) sound(stopped?'trainBrake':'trainWhistle',c);
      if(continuous && TRAIN.stops.some(s=>lastDistance<s-10 && distance>=s-10)) sound('trainBell',c);
      lastDistance=distance;
      lastTime=time;
      parked=stopped;
      idleIn-=dt;
      if(calm || !(puff || (stopped && idleIn<=0))) return;
      idleIn=.86;
      const tip=new T.Vector3(0,2.21,stackZ).applyQuaternion(loco.quaternion).add(loco.position);
      return {x:c.x+tip.x*cos+tip.z*sin,y:c.y+tip.y,z:c.z-tip.x*sin+tip.z*cos};
    }
  };
}
