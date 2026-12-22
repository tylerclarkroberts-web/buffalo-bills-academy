import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { parts } from './winter.js';
import { JOINT_LENGTH } from './winterRails.js';
import { FREIGHT_LOADS, CABOOSE_DECK, HALF_GAUGE, TRAIN_WIDTH_SCALE, TRAIN, TRAIN_CARS, trainRailAt, truckAt } from '../../../../server/elhalo/map.js';

const red=0xcf1533, cherry=0x921727, fir=0x086548, holly=0x05382f;
const coal=0x232437, brass=0xffb736, butter=0xffe598, snow=0xfffaf0, steel=0x99afc1;
const sides=[-1,1], radius=.425;
const stackZ=-2.12, stackTop=2.59;

const wheelOffsets=cars=>[-2.1,-1.2,-.3,.6,1.65,2.93,...cars.flatMap(({centre,axle})=>[centre-axle,centre+axle])];

// The logging engine shares the same rolling axles and brake timing.
const iron=0x1e2530, black=0x10141b, plate=0x333e4b, rim=0x596369, gold=0xc7984f;
const bulbs=[0xff3931,0xffce38,0x39fb91,0x42aaff,0xfff2bd,0xff7035,0x995bff];
function strand(body,lights,a,b,n) {
  if(lights.holiday===false) return;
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
  const makePair=i=>{
    const mesh=i===0?prototype:prototype.clone();
    if(i) root.add(mesh);
    mesh.scale.x=TRAIN_WIDTH_SCALE;
    mesh.name='Axle '+i;
    return mesh;
  };
  const pairs=wheelOffsets(TRAIN_CARS).map((_,i)=>makePair(i));
  const rods=motion.finish(root);
  rods.scale.x=TRAIN_WIDTH_SCALE;
  return (sample,angle,axles,cars)=>{
    for(let i=axles.length;i<pairs.length;i++) pairs[i].visible=false;
    // Each axle follows the rail under it as the cab and wagon take a bend.
    const wheels=axles.map((z,i)=>{
      const mesh=pairs[i]??=makePair(i);
      mesh.visible=i<6 || !cars[Math.floor((i-6)/2)].userData.wheelsets;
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
  body.box(deck?iron:holly,0,.688,centre,1.83,.175,end+len/2);
  body.box(deck?black:brass,0,.776,centre,1.85,.048,end+len/2);
  body.box(coal,0,.49,-len/2-.18,.26,.14,.76);
  for(const s of sides) {
    body.ball(deck?plate:brass,s*.91,.686,0,.053);
    for(const k of sides) body.box(steel,s*.61,.52,k*len/2,.27,.19,.093);
  }
}

function gunCar(body,lights) {
  // Open armory flatcar: raised brass display turntable, low side rails and ammo crates.
  body.box(iron,0,.85,0,1.62,.14,2.86);
  body.box(plate,0,1.02,0,1.12,.22,1.12);
  body.box(brass,0,1.15,0,1.18,.06,1.18);
  body.add(new T.CylinderGeometry(.56,.62,.14,16),iron,0,1.25,0);
  body.add(new T.CylinderGeometry(.5,.5,.05,16),gold,0,1.34,0);
  for(const z of [-1.06,1.06]) {
    body.box(fir,0,1.07,z,1.18,.34,.52);
    body.box(brass,0,1.25,z,1.22,.05,.55);
  }
  for(const s of sides) {
    for(const z of [-1.36,-.68,.68,1.36]) body.box(iron,s*.82,1.14,z,.07,.54,.07);
    body.box(brass,s*.82,1.41,0,.08,.06,2.8);
    body.box(red,s*.82,1.14,0,.05,.06,2.76);
    for(const z of [-1.36,1.36]) lights.ball(butter,s*.82,1.49,z,.06);
  }
  for(const z of [-1.36,1.36]) {
    body.box(brass,0,1.41,z,1.68,.06,.08);
    strand(body,lights,[-.8,1.38,z],[.8,1.38,z],8);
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

// Preserve the baked plank grain, weathering and marker lights. The body
// atlas also paints the wheels red, so separate those by local height.
function freightPaint(material) {
  material.roughness=1;
  material.onBeforeCompile=shader=>{
    const height='varying float carHeight;\n';
    shader.vertexShader=height+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      carHeight=position.y;
    `);
    shader.fragmentShader=height+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 base=diffuseColor.rgb;
      float paint=smoothstep(.055,.18,base.r-base.g);
      float trim=smoothstep(.24,.52,base.g);
      vec3 iron=base*vec3(.35,.45,.56);
      vec3 siding=base*vec3(.59,.61,.28);
      vec3 brass=base*vec3(.68,.39,.10);
      vec3 body=mix(mix(iron,siding,paint),brass,trim);
      vec3 wheel=vec3(.13,.16,.20)*dot(base,vec3(.4,.4,.2));
      diffuseColor.rgb=mix(wheel,body,smoothstep(.58,.72,carHeight));
    `);
  };
}

// The supplied model includes both wheel trucks. Match its track gauge
// below the frame and lengthen only the rear step and rails for boarding.
export async function loadCaboose(load=url=>new GLTFLoader().loadAsync(url)) {
  const {scene}=await load(new URL('./assets/caboose.glb',import.meta.url).href);
  const {top,front,back}=CABOOSE_DECK;
  const lengthScale=front/3.6, extension=back-4.37*lengthScale;
  scene.traverse(node=>{
    if(!node.isMesh) return;
    if(node.name==='caboose_body') freightPaint(node.material);
    if(node.name==='caboose_window_glass') {
      node.material.color.setHex(0x182b38);
      node.material.roughness=.48;
    }
    const g=node.geometry,p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
      // Move each wheel assembly out as a unit, clear of the end steps.
      const undercarriage=y<.84 && Math.abs(z)<3.8;
      const shift=undercarriage ? Math.max(-1,Math.min(1,x/.65))*(HALF_GAUGE-.75*.595) : 0;
      const step=Math.min(1,Math.max(0,(z-3.81)/.56));
      p.setXYZ(i,(x*.595+shift)/TRAIN_WIDTH_SCALE,y*top/1.33,z*lengthScale+extension*step);
    }
    p.needsUpdate=true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
  });
  return scene;
}

function holidayTrim(body,lights) {
  const {front,back}=CABOOSE_DECK;
  for(const s of sides){
    strand(body,lights,[s*1.1,2.39,-front],[s*1.1,2.39,front],24);
    strand(body,lights,[s*.94,1.65,front],[s*.94,1.65,back-.08],9);
  }
  body.add(new T.TorusGeometry(.29,.074,7,22),fir,0,1.62,front+.1);
  for(let i=0;i<12;i++) lights.ball(i%2?red:butter,.29*Math.sin(i*.524),1.62+.29*Math.cos(i*.524),front+.17,.044);
  for(const s of sides) body.ball(red,s*.12,1.92,front+.18,.13,.09,.07);
}

function caboose(body,lights) {
  const {front,back,top}=CABOOSE_DECK;
  const holiday=lights.holiday, oxide=0x952f27, seam=0x672521, glass=0x213c4c;
  const start=-2.89, mid=(start+front)/2, span=front-start;
  // Vertical boards, a black tar roof and a raised lookout over the centre.
  body.box(seam,0,1.59,mid,1.78,1.58,span);
  for(let i=0;i<44;i++){
    body.box([0xb33f32,0xb94535,0xad392e,0xb74033][i%4],0,1.58,start+(i+.5)*span/44,1.82,1.53,span/44-.005);
  }
  body.box(oxide,0,2.36,mid,1.91,.12,span+.16);
  body.box(black,0,2.46,mid,2,.11,span+.34);
  body.box(holiday?snow:plate,0,2.53,mid,1.91,.05,span+.28);
  body.box(oxide,0,2.83,mid,1.63,.58,1.29);
  body.box(black,0,3.15,mid,1.81,.095,1.45);
  body.box(holiday?snow:plate,0,3.21,mid,1.75,.04,1.41);
  // Keep the planks flush with the riding surface.
  const plank=(back-front)/10;
  body.box(iron,0,.56,(front+back)/2,1.76,.33,back-front);
  for(let i=0;i<10;i++) body.box(i%2?0x754732:0x865940,0,top-.04,front+(i+.5)*plank,1.86,.08,plank-.007);
  body.box(black,0,.52,back,1.91,.22,.09);
  for(const s of sides){
    const x=s*.93;
    for(const z of [start+.04,mid-.66,mid+.66,front-.04]){
      body.box(oxide,x,1.58,z,.044,1.54,.046);
      for(const y of [.91,2.27]) body.box(rim,x*1.03,y,z,.02,.028,.027);
    }
    for(const k of sides){
      const z=mid+k*1.13;
      body.box(seam,x,1.8,z,.07,.58,.52);
      body.box(oxide,x*1.04,1.8,z,.048,.53,.48);
      body.box(glass,x*1.07,1.81,z,.02,.41,.37);
      body.box(black,x*1.08,2.04,z,.085,.034,.51);
      body.box(glass,s*.823,2.85,mid+k*.35,.025,.36,.29);
      body.box(glass,k*.36,2.85,mid+s*.65,.53,.34,.026);
      const end=mid+k*(span/2-.22);
      body.rod(black,[x,2.56,end],[x,2.72,end],.025);
      body.rod(black,[x,2.72,end],[x,2.72,mid+k*.78],.025);
    }
    // Cream block numerals on both flanks, read from outside the car.
    for(const [i,row] of ['0100111','1100001','0100111','0100100','1110111'].entries()){
      for(let j=0;j<row.length;j++) if(row[j]==='1')
        body.box(0xedd7a1,x,1.34-i*.046,mid+s*(3-j)*.042,.025,.047,.043);
    }
    for(const z of [front+.08,back-.11]){
      body.rod(black,[x,.75,z],[x,1.62,z],.032);
      body.box(iron,x,.82,z,.12,.09,.13);
    }
    for(const y of [1.17,1.61]) body.rod(black,[x,y,front],[x,y,back-.1],.03);
    for(let i=0;i<3;i++) body.box(plate,x,.28+i*.17,back-.33,.28,.055,.44);
    body.box(black,x,1.7,back-.11,.16,.23,.17);
    lights.ball(0xff3218,x,1.7,back-.012,.062,.076,.04);
    body.box(oxide,0,1.57,mid+s*span/2,.79,1.53,.065);
    body.box(glass,0,1.89,mid+s*(span/2+.04),.54,.48,.026);
    body.box(rim,.29,1.46,mid+s*(span/2+.06),.11,.035,.04);
  }
}

// Grab3D Cozy Trains (CC0). The adapted meshes share a five-metre
// chassis. The two boxcar doors and rear half of the logging deck are open.
const cargoFiles={
  boxcar:new URL('./assets/rail-boxcar.glb',import.meta.url).href,
  timber:new URL('./assets/rail-flatcar.glb',import.meta.url).href,
  tank:new URL('./assets/rail-tank.glb',import.meta.url).href,
  hopper:new URL('./assets/rail-hopper.glb',import.meta.url).href,
  containers:new URL('./assets/rail-freight.glb',import.meta.url).href
};

export async function loadFreight(kind) {
  const {scene}=await new GLTFLoader().loadAsync(cargoFiles[kind]);
  scene.traverse(node=>{
    if(!node.isMesh) return;
    const m=node.material;
    m.color.setHex({boxcar:0xe6b08b,timber:0xe8c397,tank:0xb7b5aa,hopper:0xc99269,containers:0xb7a092}[kind]);
    m.roughness=1;
    // Match the caboose wheels and keep bright paint out of the shadows.
    m.onBeforeCompile=shader=>{
      const height='varying float cargoHeight;\n';
      shader.vertexShader=height+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ncargoHeight=position.y;');
      shader.fragmentShader=height+shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        vec3 steel=vec3(.12,.16,.22)*(.07+dot(diffuseColor.rgb,vec3(.4,.4,.2)));
        diffuseColor.rgb=mix(steel,diffuseColor.rgb,smoothstep(.54,.78,cargoHeight));
      `);
    };
  });
  return scene;
}

function fitCargo(group,model) {
  group.fallback.visible=false;
  const mesh=model.clone();
  mesh.scale.x=1/TRAIN_WIDTH_SCALE;
  if(group.userData.length<5){
    // Compress only the outer ends on the short Christmas cars so that
    // the two doorposts still match the server's full-width opening.
    const end=group.userData.length/2;
    mesh.traverse(node=>{
      if(!node.isMesh) return;
      node.geometry=node.geometry.clone();
      const p=node.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        const z=p.getZ(i);
        if(Math.abs(z)>.82) p.setZ(i,Math.sign(z)*(.82+(Math.abs(z)-.82)*(end-.82)/1.68));
      }
      node.geometry.computeBoundingSphere();
    });
  }
  group.add(mesh);
  group.userData.wheelsets=true;
}

// Paint over the same solids that stop bullets and carry riders. The open
// door on either side stays clear all the way down to the brass sill.
function freightBody(car,holiday) {
  const group=new T.Group(), body=parts(), lights=parts();
  group.name=car.kind;
  group.userData.length=car.length;
  chassis(body,car);
  const paint=holiday?cherry:0x93462d, edge=0x462d25;
  const end=car.length/2;
  for(let i=0;i<14;i++) body.box(i%2?0x975633:0xb37346,0,.8,(i-6.5)*car.length/14,1.84,.02,car.length/14-.009);
  for(const b of car.boxes){
    if(b.type==='deck') continue;
    const x=(b.x0+b.x1)/2/TRAIN_WIDTH_SCALE,z=(b.z0+b.z1)/2;
    const w=(b.x1-b.x0)/TRAIN_WIDTH_SCALE,h=b.y1-b.y0,d=b.z1-b.z0;
    if(b.type==='timber'){
      for(let i=0;i<5;i++){
        const y=.9+i*.2;
        body.box(i%2?0xc38b4d:0x9f6537,0,y,z,w,.188,d);
        for(const s of sides) body.box(0xe5bf82,s*w/2,y,z,.012,.16,d-.04);
      }
      for(const k of sides) body.box(iron,0,1.31,z+k*.28,w+.035,1.06,.06);
    } else if(b.type==='crates'){
      for(const s of sides){
        body.box(0x915021,s*w/4,1.46,z,w/2-.02,h,d);
        for(const k of sides){
          body.box(0xe0ac60,s*w/4,1.46+k*.59,z,w/2,.12,d+.05);
          body.box(0xca8c42,s*w/4+k*.36,1.46,z,.08,1.11,d+.04);
        }
        body.rod(0xd9a861,[s*w/2,.89,z-.43],[s*w/2,2.03,z+.43],.07);
      }
    } else {
      body.box(b.type==='roof'?(holiday?snow:rim):paint,x,b.y0+h/2,z,w,h,d);
      if(b.type==='siding'){
        for(let i=0;i<5;i++) body.box(edge,x,1.84,z+(i-2)*d/5,w+.04,h,.022);
        body.box(gold,x,1.12,z,w+.05,.085,d);
      }
    }
  }
  for(const s of sides){
    for(const z of [-end+.16,end-.16]) body.box(brass,s*.91,.645,z,.04,.14,.28);
    if(car.kind==='boxcar'){
      for(const k of sides) body.box(iron,s*.88,1.85,k*.86,.16,2.12,.095);
      body.box(iron,s*.95,2.83,0,.08,.15,car.length);
      if(holiday) strand(body,lights,[s,2.81,-end],[s,2.81,end],16);
    }
  }
  group.fallback=body.finish(group);
  // Finish the cut faces of the boxcar and the empty hopper. Leave
  // the aisle unobstructed all the way through both sliding doors.
  if(car.kind==='boxcar'||car.kind==='hopper'){
    const lining=parts();
    if(car.kind==='boxcar'){
      for(let i=0;i<22;i++) lining.box(i%2?0x825138:0x936246,0,.774,(i-10.5)*car.length/22,1.86,.052,car.length/22-.006);
      for(const side of sides) for(const k of sides){
        lining.box(iron,side*.89,1.85,k*.86,.22,2.1,.08);
        lining.box(0x713623,side*.82,1.85,k*(end+.82)/2,.055,2.1,end-.82);
      }
    } else {
      lining.box(iron,0,1.125,0,1.84,.03,4.78);
    }
    lining.finish(group);
  }
  group.scale.x=TRAIN_WIDTH_SCALE;
  if(car.kind==='boxcar'){
    lights.box(butter,0,2.866,0,.35,.04,.56);
    lights.finish(group,new T.MeshBasicMaterial({vertexColors:true}));
    if(!car.supplySlot) return group;
    const stash=parts();
    stash.box(fir,0,1.02,0,.75,.44,.56);
    stash.box(holly,0,1.237,0,.8,.09,.6);
    for(const s of sides){
      stash.box(brass,s*.22,1.05,0,.06,.47,.61);
      stash.box(butter,s*.38,1.04,0,.025,.09,.36);
      stash.box(butter,s*.38,1.04,0,.025,.28,.085);
    }
    group.stash=stash.finish(group);
    group.stash.name='Freight supplies';
  }
  return group;
}

// Orient a carriage along the chord between its axles, including the grade.
function align(group,a,b,centre) {
  group.rotation.set(Math.atan2(a.y-b.y,Math.hypot(b.z-a.z,b.x-a.x)),Math.atan2(b.x-a.x,b.z-a.z),0,'YXZ');
  group.position.lerpVectors(a,b,.5);
  group.translateZ(-centre);
}

// La Troca still owns the collision, shadow and spinning weapon.
export function holidayTrain(truck, holiday=true) {
  const root=new T.Group(), loco=new T.Group(), wagon=new T.Group();
  root.name=holiday?'Expreso Navideño':'El Carguero';
  root.add(loco,wagon);
  for(const group of [loco,wagon]) {
    const body=parts(), lights=parts();
    lights.holiday=holiday;
    if(group===loco) {
      engine(body,lights);
      cabin(body,lights);
    } else tender(body,lights);
    group.scale.x=TRAIN_WIDTH_SCALE;
    body.finish(group);
    lights.finish(group,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
  }
  let active=TRAIN_CARS, axles=wheelOffsets(active);
  let cars=TRAIN_CARS.map((car,i)=>{
    if(car.boxes){
      const freight=freightBody(car,holiday);
      root.add(freight);
      return freight;
    }
    const group=new T.Group(), body=parts(), lights=parts();
    lights.holiday=holiday;
    group.name=car.name;
    chassis(body,car);
    const paint=car.deck?caboose:[gunCar,pines,mailCoach][i];
    paint(body,lights);
    group.scale.x=TRAIN_WIDTH_SCALE;
    body.finish(group);
    lights.finish(group,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
    root.add(group);
    return group;
  });
  const tail=cars.at(-1), fallback=tail.children.slice();
  if(holiday){
    const trim=parts(), lights=parts();
    holidayTrim(trim,lights);
    trim.finish(tail);
    lights.finish(tail,new T.MeshBasicMaterial({vertexColors:true}));
  }
  const original=cars.slice(), variants=new Map(), art=new Map();
  const spin=drivers(root);
  truck.root.add(root);
  let lastTime, lastDistance, parked, lastCreak, departures=0;
  let stackAt, drainAt, drainUntil, whistleUntil;
  return {
    fitCaboose(model) {
      for(const mesh of fallback) mesh.visible=false;
      tail.userData.wheelsets=true;
      tail.add(model.clone());
    },
    fitFreight(kind,model) {
      art.set(kind,model);
      for(const group of [...original,...variants.values()]) if(group.name===kind) fitCargo(group,model);
    },
    load(layout,supply) {
      const manifest=FREIGHT_LOADS[layout] ?? TRAIN_CARS;
      if(manifest!==active){
        for(const group of cars) group.visible=false;
        active=manifest;
        axles=wheelOffsets(active);
        const counts={};
        cars=active.map((spec,i)=>{
          if(spec.deck) return tail;
          if(active===TRAIN_CARS) return original[i];
          // Only keep as many copies as can be visible together.
          const key=spec.kind+(counts[spec.kind]=(counts[spec.kind]||0)+1);
          if(!variants.has(key)){
            const group=freightBody(spec,holiday);
            if(art.has(spec.kind)) fitCargo(group,art.get(spec.kind));
            root.add(group);
            variants.set(key,group);
          }
          return variants.get(key);
        });
      }
      cars.forEach((group,i)=>{
        group.visible=true;
        if(group.stash) group.stash.visible=!!supply && active[i].supplySlot;
      });
    },
    setActive(active) {
      truck.root.children[0].visible=!active;
      root.visible=active;
      if(!active){
        truck.show.position.set(0,3.6,0.7);
        truck.show.userData.baseY=3.6;
      }
      lastTime=undefined;
    },
    tick(c,time,dt,calm,stopped,sound,steam) {
      const {distance,speed}=c.distance===undefined ? truckAt(time,true,c.plan) : c;
      const sin=Math.sin(c.yaw), cos=Math.cos(c.yaw);
      const sample=offset=>{
        const p=trainRailAt(distance-offset,c.plan), dx=p.x-c.x, dz=p.z-c.z;
        return {position:new T.Vector3(dx*cos-dz*sin,p.y-c.y,dx*sin+dz*cos),yaw:p.yaw-c.yaw};
      };
      const wheels=spin(sample,calm?0:-distance/radius,axles,cars);
      align(loco,wheels[0],wheels[3],-.75);
      align(wagon,wheels[4],wheels[5],2.29);
      cars.forEach((car,i)=>align(car,wheels[6+2*i],wheels[7+2*i],0));
      if(active===TRAIN_CARS && cars[0]){
        const baseY=cars[0].position.y+2.35;
        truck.show.position.set(cars[0].position.x,baseY,cars[0].position.z);
        truck.show.userData.baseY=baseY;
      }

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
        departures=0;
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
          sound('trainCreak',trainRailAt(distance-active.at(-1).centre,c.plan),Math.min(1,bend*1.7));
          lastCreak=distance;
        }
      }
      if(continuous && stopped!==parked) {
        if(stopped) sound('trainBrake',c);
        else if(departures===0) sound('trainWhistle',c);
        drainAt=time;
        drainUntil=time+(stopped?1.55:1.12);
        if(leaving) {
          sound('trainDrain',c);
          if(departures===0) whistleUntil=time+.87;
          departures++;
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
