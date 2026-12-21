import * as T from 'three';
import { parts } from './winter.js';
import { JOINT_LENGTH } from './winterRails.js';
import { CABOOSE_DECK, HALF_GAUGE, TRAIN_WIDTH_SCALE, TRAIN, TRAIN_CARS, trainRailAt, truckAt } from '../../../../server/elhalo/map.js';

const red=0xcf1533, cherry=0x921727, fir=0x086548, holly=0x05382f;
const coal=0x232437, brass=0xffb736, butter=0xffe598, snow=0xfffaf0, steel=0x99afc1;
const sides=[-1,1], radius=.425;
const stackZ=-2.12, stackTop=2.59;

const axles=[-2.1,-1.2,-.3,.6,1.65,2.93,...TRAIN_CARS.flatMap(({centre,axle})=>[centre-axle,centre+axle])];

// The logging engine shares the same twelve rolling axles and brake timing.
const iron=0x1e2530, black=0x10141b, plate=0x333e4b, rim=0x596369, gold=0xc7984f;
const bulbs=[0xff3931,0xffce38,0x39fb91,0x42aaff,0xfff2bd,0xff7035,0x995bff];
function strand(body,lights,a,b,n) {
  body.rod(black,a,b,.017);
  for(let i=0;i<n;i++){
    const p=a.map((v,j)=>v+(b[j]-v)*(i+.5)/n);
    lights.ball(bulbs[i%bulbs.length],...p,.034,.041,.034);
  }
}

function drivers(root) {
  const wheel=parts(), motion=parts();
  // Both sides of an axle turn together. The crank pins all have the same throw.
  for(const side of sides) {
    const x=HALF_GAUGE*side/TRAIN_WIDTH_SCALE;
    for(const [r,w,c] of [[radius,.17,black],[.379,.19,rim],[.335,.198,iron],[.282,.202,black],[.106,.255,rim]]) {
      wheel.add(new T.CylinderGeometry(r,r,w,24).rotateZ(Math.PI/2),c,x,0,0);
    }
    for(let j=0;j<6;j++) wheel.add(new T.BoxGeometry(.055,.61,.05).rotateX(j*Math.PI/6),plate,.958*side,0,0);
    wheel.ball(steel,.999*side,.177,0,.055,.069,.069);
    motion.box(steel,1.013*side,0,-.75,.052,.076,2.7);
    for(const z of [-2.1,-1.2,-.3,.6]) {
      motion.ball(rim,1.015*side,0,z,.055,.088,.088);
      motion.ball(black,1.06*side,0,z,.02,.045,.045);
    }
  }
  const prototype=wheel.finish(root);
  const pairs=axles.map((z,i)=>{
    const mesh=i===0?prototype:prototype.clone();
    if(i) root.add(mesh);
    mesh.scale.x=TRAIN_WIDTH_SCALE;
    mesh.name='Axle '+i;
    return {mesh,z};
  });
  const rods=motion.finish(root);
  rods.scale.x=TRAIN_WIDTH_SCALE;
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
  const drum=(c,r,z,l,y=1.27,x=0)=>body.add(new T.CylinderGeometry(r,r,l,28).rotateX(Math.PI/2),c,x,y,z);
  const upright=(c,r,y,z,h)=>body.add(new T.CylinderGeometry(r,r,h,20),c,0,y,z);
  body.box(black,0,.59,-.7,1.67,.32,3.86);
  drum(iron,.592,-1.44,2.27);
  for(const z of [-2.49,-2.19,-1.56,-.94,-.47]) drum(plate,.605,z,.042);
  // Riveted smokebox, brass latch and a hooded headlamp.
  drum(black,.592,-2.56,.146);
  drum(plate,.514,-2.646,.066);
  drum(black,.454,-2.687,.04);
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    body.ball(rim,.482*Math.cos(a),1.27+.482*Math.sin(a),-2.698,.028);
  }
  drum(cherry,.142,-2.728,.062);
  drum(gold,.067,-2.771,.038);
  body.box(black,0,1.89,-2.54,.53,.086,.42);
  drum(black,.165,-2.57,.345,2.076);
  drum(gold,.147,-2.75,.038,2.076);
  lights.ball(0xffe8a1,0,2.076,-2.78,.127,.127,.032);
  body.box(cherry,0,.554,-2.7,2.06,.4,.219);
  body.box(black,0,.32,-2.73,1.98,.084,.32);
  body.box(iron,0,.45,-2.861,.34,.18,.21);
  for(const s of sides) {
    body.box(plate,.79*s,.986,-1.48,.461,.106,2.28);
    body.box(gold,1.022*s,.99,-1.48,.015,.026,2.28);
    // Cylinder drain pipes turn outboard below the running boards.
    body.rod(brass,[.79*s,.77,-2.29],[.94*s,.68,-2.29],.037);
    body.rod(iron,[.94*s,.68,-2.29],[1.06*s,.68,-2.29],.05);
    for(const z of [-2.02,-1.05]) drum(black,.168,z,.89,.786,.733*s);
    for(const z of [-2.37,-1.66,-1.4,-.69]) drum(rim,.174,z,.032,.786,.733*s);
    body.rod(plate,[.59*s,1.47,-2.22],[.59*s,1.47,-.3],.079);
    body.rod(iron,[.59*s,1.47,-2.22],[.46*s,1.65,-2.38],.079);
    body.rod(rim,[.63*s,1.71,-2.3],[.63*s,1.71,-.34],.022);
    for(let j=0;j<4;j++){
      const z=-1.01+j*.188;
      body.rod(black,[.785*s,.91,z],[.785*s,1.53,z],.083);
      for(const h of [.96,1.42])body.rod(rim,[.785*s,h,z],[.785*s,h+.044,z],.096);
      body.rod(plate,[.81*s,.92,z],[.81*s,.57,z+.082],.034);
    }
    body.box(iron,.81*s,1.55,-.724,.33,.09,.833);
    strand(body,lights,[1.033*s,1.037,-2.59],[1.033*s,1.037,-1.15],10);
    strand(body,lights,[1.033*s,1.037,-1.15],[1.006*s,1.614,-1.09],5);
    strand(body,lights,[1.006*s,1.614,-1.09],[1.006*s,1.614,-.29],6);
    for(const x of [.43,.86])body.ball(rim,x*s,.55,-2.818,.045);
    lights.ball(0xff4422,.96*s,.69,-2.82,.046);
  }
  strand(body,lights,[-1,.78,-2.81],[1,.78,-2.81],16);
  upright(black,.166,2.175,stackZ,.77);
  upright(plate,.187,stackTop-.036,stackZ,.072);
  upright(black,.137,stackTop,stackZ,.01);
  for(const z of [-1.707,-.742]){
    upright(iron,.241,1.934,z,.34);
    upright(plate,.27,1.81,z,.11);
    body.ball(plate,0,2.09,z,.241,.172,.241);
  }
  body.add(new T.TorusGeometry(.148,.024,6,18,Math.PI),black,0,1.997,-1.23);
  body.add(new T.CylinderGeometry(.058,.126,.154,14),gold,0,2.01,-1.23);
  body.ball(brass,0,1.918,-1.23,.032);
  upright(brass,.046,2.32,-.742,.19);
  upright(gold,.074,2.414,-.742,.048);
}

function cabin(body,lights) {
  body.box(iron,0,1.164,.407,1.88,.868,1.51);
  body.box(black,0,1.992,.407,1.68,.829,1.44);
  for(const s of sides){
    body.box(plate,.93*s,1.57,.41,.082,.08,1.57);
    for(const z of [-.3,.63,1.105])body.box(plate,.922*s,2,z,.086,.86,.083);
    for(const z of [.16,.86]) {
      body.box(0x506778,.844*s,1.99,z,.019,.697,z<.5?.813:.39);
      lights.box(0xe5a761,.859*s,1.736,z,.014,.062,z<.5?.813:.39);
    }
    body.box(0x435763,.51*s,2,-.333,.553,.62,.055);
    body.box(plate,.932*s,2.358,.406,.308,.065,1.7);
    body.rod(rim,[1.014*s,.84,1.13],[1.014*s,2.3,1.13],.028);
    for(let j=0;j<3;j++)body.box(plate,.92*s,.33+j*.185,1.21,.24,.043,.327);
    strand(body,lights,[1.069*s,2.441,-.485],[1.069*s,2.441,1.29],14);
    strand(body,lights,[.969*s,.856,-.33],[.969*s,.856,1.151],11);
    strand(body,lights,[.969*s,.856,-.33],[1.006*s,1.614,-.29],5);
    for(const z of [-.46,1.28])strand(body,lights,[0,2.637,z],[1.067*s,2.449,z],8);
  }
  for(let i=-4;i<=4;i++) body.box(iron,.23*i,2.577-.009*i*i,.41,.256,.115,1.766,-.078*i);
}

function tender(body,lights) {
  body.box(black,0,.52,1.36,.43,.24,.718);
  body.box(iron,0,1.184,2.413,1.852,1.02,2.047);
  for(const h of [.712,1.685])body.box(plate,0,h,2.413,1.96,.077,2.1);
  for(let i=0;i<46;i++){
    const z=1.58+1.67*((i*.618)%1), x=.674*Math.sin(i*7.235);
    body.ball(i%3?black:plate,x,1.71+.152*Math.cos(x*2.3),z,.191,.128,.18);
  }
  for(const s of sides) {
    for(const h of [.767,1.733]){
      strand(body,lights,[.99*s,h,1.406],[.99*s,h,3.46],16);
      for(let i=0;i<12;i++)body.ball(rim,.933*s,h+(h>1?-.136:.068),1.5+i*.164,.02);
    }
    for(const z of [1.452,3.38])body.box(plate,.941*s,1.18,z,.065,1,.085);
    lights.ball(red,.798*s,1.322,3.452,.054);
  }
  strand(body,lights,[-.98,1.73,3.465],[.98,1.73,3.465],14);
}

function chassis(body,{length:len,deck}) {
  body.box(coal,0,.509,0,1.61,.224,len);
  // The porch has its own floor. Stop the sill at the threshold so the
  // brass trim and wooden boards never share the same top face.
  const end=deck?.front ?? len/2, centre=(end-len/2)/2;
  body.box(holly,0,.688,centre,1.83,.175,end+len/2);
  body.box(brass,0,.776,centre,1.85,.048,end+len/2);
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
  const {front,back,top}=CABOOSE_DECK;
  const half=CABOOSE_DECK.half/TRAIN_WIDTH_SCALE;
  const post=back-.13;
  const middle=(front+back)/2;
  // An open, brass-edged boarding platform with inset timber treads.
  body.box(coal,0,.528,middle,1.57,.212,back-front);
  const plank=(back-front)/10, thickness=.068;
  body.box(holly,0,top-thickness-.064,middle,half*2,.128,back-front);
  for(let i=0;i<10;i++) {
    const z=front+plank*(i+.5);
    body.box(i===9?brass:i%2?0xa6582a:0xbe7137,0,top-thickness/2,z,half*2,thickness,plank-.009);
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
export function holidayTrain(truck) {
  const root=new T.Group(), loco=new T.Group(), wagon=new T.Group();
  root.name='Expreso Navideño';
  root.add(loco,wagon);
  for(const group of [loco,wagon]) {
    const body=parts(), lights=parts();
    if(group===loco) {
      engine(body,lights);
      cabin(body,lights);
    } else tender(body,lights);
    group.scale.x=TRAIN_WIDTH_SCALE;
    body.finish(group);
    lights.finish(group,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
  }
  const cars=TRAIN_CARS.map((car,i)=>{
    const group=new T.Group(), body=parts(), lights=parts();
    group.name=car.name;
    chassis(body,car);
    const paint=[pines,mailCoach,caboose][i];
    paint(body,lights);
    group.scale.x=TRAIN_WIDTH_SCALE;
    body.finish(group);
    lights.finish(group,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
    root.add(group);
    return group;
  });
  const spin=drivers(root);
  truck.root.add(root);
  let lastTime, lastDistance, parked, lastCreak;
  let stackAt, drainAt, drainUntil, whistleUntil;
  return {
    setActive(active) {
      truck.root.children[0].visible=!active;
      root.visible=active;
      lastTime=undefined;
    },
    tick(c,time,dt,calm,stopped,sound,steam) {
      const {distance,speed}=c.distance===undefined ? truckAt(time,true,c.plan) : c;
      const sin=Math.sin(c.yaw), cos=Math.cos(c.yaw);
      const sample=offset=>{
        const p=trainRailAt(distance-offset,c.plan), dx=p.x-c.x, dz=p.z-c.z;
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
      const stroke=Math.PI*radius;
      const leaving=continuous && parked && !stopped;
      const beat=!stopped && (crossed(stroke) || leaving);
      const alternate=Math.floor(distance/stroke)%2===1;
      if (!continuous) {
        lastCreak=distance;
        stackAt=drainAt=time;
        drainUntil=whistleUntil=0;
      }
      if (beat) sound('trainChuff',c,speed,alternate);
      if (continuous && !stopped) {
        for (const offset of [axles[0],axles.at(-1)]) {
          const at=distance-offset;
          if (at>=0 && crossed(JOINT_LENGTH,offset)) sound('trainClack',trainRailAt(at,c.plan),speed);
        }
        // The freight bogie runs between the two louder end beats.
        const offset=axles[7], at=distance-offset;
        if (at>=0 && crossed(JOINT_LENGTH,offset)) {
          sound('trainJoint',trainRailAt(at,c.plan),speed,Math.floor(at/JOINT_LENGTH)%3===1);
        }
        // The caboose frame flexes when the coupler swings into a bend.
        const bend=Math.abs(Math.sin(cars.at(-1).rotation.y-cars.at(-2).rotation.y));
        if (bend>.19 && distance-lastCreak>17) {
          sound('trainCreak',trainRailAt(distance-TRAIN_CARS.at(-1).centre,c.plan),Math.min(1,bend*1.7));
          lastCreak=distance;
        }
      }
      if(continuous && stopped!==parked) {
        sound(stopped?'trainBrake':'trainWhistle',c);
        drainAt=time;
        drainUntil=time+(stopped?1.55:1.12);
        if(leaving) {
          sound('trainDrain',c);
          whistleUntil=time+.87;
        }
      }
      if(continuous && (c.plan||TRAIN).stops.some(s=>lastDistance<s-10 && distance>=s-10)) sound('trainBell',c);
      lastDistance=distance;
      lastTime=time;
      parked=stopped;
      if(calm || !steam) return;

      // Use the locomotive's actual axle chord on grades and curves. Steam
      // starts with a little of the engine's motion and rises as it slows.
      const heading=c.yaw+loco.rotation.y;
      const sx=Math.sin(heading), cz=Math.cos(heading);
      function vent(x,y,z,count,forward,side,options) {
        const p=new T.Vector3(x*TRAIN_WIDTH_SCALE,y,z).applyQuaternion(loco.quaternion).add(loco.position);
        steam(c.x+p.x*cos+p.z*sin,c.y+p.y,c.z-p.x*sin+p.z*cos,count,
          {...options,look:'steam',vx:side*cz-forward*sx,vz:-side*sx-forward*cz});
      }
      // Full exhaust pulses on the stroke, with lighter wisps in between.
      if (beat || time>=stackAt) {
        stackAt=time+(stopped ? .24 : .077);
        vent(0,stackTop,stackZ,beat?6:stopped?2:3,speed*.28,0,{
          speed:beat?1.05:.59,up:1.05,vy:beat?2.58:1.43,life:beat?1.91:1.32,
          g:-.55,drag:.83,size:beat?1.88:1.19
        });
        if (time<whistleUntil) vent(0,2.44,-.742,3,speed*.3,0,
          {speed:.56,up:.85,vy:3.8,life:.77,g:-.48,drag:1.47,size:.95});
      }
      const releasing=time<drainUntil;
      if ((releasing && time>=drainAt) || (!releasing && beat)) {
        drainAt=time+.085;
        for(const side of sides) {
          if(!releasing && side!==(alternate?1:-1)) continue;
          const push=releasing ? 2.6+1.6*(drainUntil-time) : 2.15;
          vent(side*1.06,.68,-2.29,3,speed*.4,side*push,
            {speed:1.16,up:.56,vy:.11,life:releasing?1.1:.74,g:-1.75,drag:2.08,size:releasing?1.14:.95});
        }
      }
    }
  };
}
