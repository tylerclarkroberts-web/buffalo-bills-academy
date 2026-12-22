import { Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../server/elhalo/match.js';
import { FREIGHT_LOADS, FREIGHT_ROUTES, trainRun, trainCover, truckAt, truckBody, truckCarry,
  truckTop, truckPush, freightLanding, freightCeiling, inCanyon, rng } from '../server/elhalo/map.js';
import { makeTruck } from '../client/src/mines/elhalo/models.js';
import { holidayTrain } from '../client/src/mines/elhalo/winterTrain.js';

function match(mode='horda',winter=false) {
  const m=new Match({rnd:rng(14),december:()=>winter});
  m.join('a'); m.join('b');
  if(mode!=='horda') m.setMode('a',{mode});
  m.begin('a');
  m.t=m.phaseUntil;
  m.phases();
  return m;
}
function dispatch(m,code=138,layout=0,t=8) {
  m.pendingFreight={at:m.t-t,plan:trainRun(code,layout)};
  m.tickFreight();
  return m.truckBody;
}
const point=(b,u,y,v)=>({x:b.x+u*b.c+v*b.s,y:b.y+y,z:b.z-u*b.s+v*b.c});

test('all freight paths run non-stop and clear the exit in 20–35 seconds',()=>{
  for(const code of FREIGHT_ROUTES) for(const layout of [0,1,2,3]){
    const p=trainRun(code,layout);
    assert.equal(p.code,code);
    assert.deepEqual(p.stops,[]);
    assert.ok(p.secs>=20 && p.secs<=35);
    assert.ok(!inCanyon(p.points.at(-1).x,p.points.at(-1).z));
  }
});

for(const mode of ['horda','ffa','teams']) for(const winter of [false,true]){
  test(mode+' schedules freight without interrupting combat, winter='+winter,()=>{
    const m=match(mode,winter);
    const phase=m.phase;
    assert.equal(phase,mode==='horda'?'wave':'pvp');
    if(mode==='horda') m.wave=2;
    else m.t+=39;
    m.tickFreight();
    assert.ok(!m.pendingFreight);
    if(mode==='horda') {
      m.wave++;
      m.tickFreight();
      assert.ok(!m.pendingFreight, 'freight waits until mid-wave instead of firing at round start');
      assert.ok(m.freightAt-m.t>=10 && m.freightAt-m.t<=30);
      m.t=m.freightAt;
    } else m.t++;
    m.tickFreight();
    assert.ok(m.snapshot().ev.some(e=>e[0]==='freight'));
    m.t+=4.9; m.tickFreight();
    assert.equal(m.truck,null);
    m.t+=.11; m.tickFreight();
    const {tk}=m.snapshot();
    assert.equal(tk[3],-1);
    assert.equal(m.winter,winter);
    assert.deepEqual(trainRun(tk[6],tk[7]).points,m.truck.plan.points);
    assert.equal(m.phase,phase);
    if(mode==='horda') assert.ok([5,6].includes(m.freightWave));
    else assert.ok(m.freightAt-m.t>=69 && m.freightAt-m.t<=115);
    m.t+=m.truck.plan.secs;
    m.tickFreight();
    assert.equal(m.truck,null);
    assert.equal(m.truckBody,null);
    assert.equal(m.phase,phase);
  });
}

test('a rider entering between server samples can clear the moving doorway',()=>{
  const m=match();
  dispatch(m);
  for(let i=0;i<=30;i++){
    const c=truckBody(truckAt(8-i/100,true,m.truck.plan)).cars[0];
    const p=point(c,.7,.9,0);
    assert.ok(m.nearbyTruck(p.x,p.z).some(b=>!truckPush(b,{...p},.38,p.y,1.8)), 'door at lag '+i+' cs');
  }
});

test('the boxcar has two shootable doors, solid walls, a floor and room to ride',()=>{
  const m=match();
  const train=dispatch(m);
  const car=train.cars[0], across={x:car.c,y:0,z:-car.s};
  const door=point(car,-2,1.65,0), wall=point(car,-2,1.65,1.12);
  assert.ok(trainCover(train,door,across)>4);
  assert.ok(trainCover(train,wall,across)<2);
  assert.ok(m.castRay(null,wall,across,4).wall<2);
  assert.ok(m.segBlocked(wall,point(car,2,1.65,1.12)));
  const rider=point(car,0,.8,0);
  assert.equal(truckPush(train,rider,.38,rider.y,1.8),false);
  assert.equal(freightCeiling(train,rider),car.y+2.9);
  assert.equal(truckTop(train,rider.x,rider.z,rider.y),rider.y);
  assert.equal(freightLanding(train,point(car,1.5,0,0)).index,0);
  const next=truckBody(truckAt(8.1,true,m.truck.plan));
  truckCarry(train,next,rider);
  assert.ok(Math.hypot(rider.x-next.cars[0].x,rider.z-next.cars[0].z)<.01);
  const outside={x:0,z:0};
  assert.equal(truckPush(train,outside,1,.1,1.6),false);
  assert.deepEqual(outside,{x:0,z:0});
});

test('a supply box gives ammo and a grenade once, to one rider only',()=>{
  const m=match('ffa');
  const c=dispatch(m).cars[0];
  m.truck.supply=true;
  for(const p of m.alive()){Object.assign(p,point(c,0,.8,0));p.ammo=0;p.P.nades.frag=0;}
  m.tickFreight(); m.tickFreight();
  assert.equal(m.snapshot().tk[8],0);
  assert.deepEqual(m.alive().map(p=>[p.ammo,p.P.nades.frag]).sort(),[[0,0],[1,1]]);
});

test('the nose hits a player once, kills ground enemies and shoves an occupied jeep',()=>{
  const m=match();
  const b=dispatch(m);
  const [p,driver]=m.alive();
  const nose=point(b,0,0,-2.65);
  Object.assign(p,nose);
  const enemy=m.spawn('luchador');
  Object.assign(enemy,nose);
  const j=m.spawnJeep({...nose,yaw:b.yaw});
  j.driver=driver.id; driver.seat='d'; driver.jid=j.id;
  const hp=j.hp,shield=p.P.shield;
  m.tickFreight();
  assert.ok(enemy.dead);
  assert.ok(j.hp<hp && j.corr);
  assert.ok(p.P.shield<shield);
  const damage=p.dmg;
  m.tickFreight();
  assert.equal(p.dmg,damage);
  // A player pushed to the edge of the front bumper by truckPush still gets hit.
  const b2=dispatch(m,138,0,9);
  const pushed=point(b2,0,0,-2.65);
  truckPush(b2,pushed,.38,pushed.y,1.8);
  Object.assign(driver,{x:pushed.x,y:b2.y,z:pushed.z,seat:null,jid:null});
  const dShield=driver.P.shield;
  m.tickFreight();
  assert.ok(driver.P.shield<dShield,'player shoved by truckPush still takes train damage');
});

test('early wave clear preserves the rolling train and leaves a weapon on Main Street',()=>{
  const m=match();
  dispatch(m);
  const {plan,t}=m.truck;
  m.startTruck({skipExternal:true});
  assert.equal(m.truck.plan,plan);
  assert.equal(m.truck.t,t);
  assert.ok(m.pickups.some(k=>k.w===m.truck.weapon && k.x===-4));
  m.t=m.phaseUntil+.1;
  m.phases();
  assert.equal(m.phase,'break');
  assert.equal(m.truck,null);
});

test('both seasonal models swap every manifest without leaving ghost cars or loot',()=>{
  for(const winter of [true,false]){
    const truck=makeTruck(), model=holidayTrain(truck,winter);
    const root=truck.root.children.at(-1);
    model.setActive(true);
    for(const [layout,cars] of FREIGHT_LOADS.entries()){
      model.load(layout,true);
      const visible=root.children.filter(g=>g.visible && cars.some(c=>c.kind===g.name));
      assert.equal(visible.length,cars.length-1);
      assert.equal(visible.filter(g=>g.stash?.visible).length,1);
      const box=visible.find(g=>g.stash?.visible);
      assert.ok(box.stash.visible);
      model.load(layout,false);
      assert.equal(box.stash.visible,false);
    }
    model.load(null,false);
    assert.ok(root.getObjectByName('Correo').visible);
  }
});


test('every freight layout has one supply door and room to hide in the hopper',()=>{
  assert.deepEqual(new Set(FREIGHT_LOADS.map(c=>c.length-1)),new Set([5,6,7,8]));
  const orders=new Set();
  for(const [id,cars] of FREIGHT_LOADS.entries()){
    orders.add(cars.map(c=>c.kind).join());
    assert.equal(cars.filter(c=>c.supplySlot).length,1);
    assert.equal(cars.find(c=>c.supplySlot).kind,'boxcar');
    const plan=trainRun(138,id);
    const b=truckBody(truckAt(10,true,plan));
    const tail=b.cars.at(-1).car;
    assert.equal(plan.tail,tail.centre+tail.deck.back);
    const hopper=b.cars.find(c=>c.car.kind==='hopper');
    const p=point(hopper,0,1.14,0);
    assert.equal(truckTop(b,p.x,p.z,p.y),p.y);
    assert.equal(truckPush(b,p,.38,p.y,1.8),false);
    assert.ok(trainCover(b,point(hopper,0,2,0),{x:hopper.c,y:0,z:-hopper.s})<1);
    assert.equal(trainCover(b,point(hopper,0,1.25,0),{x:0,y:1,z:0}),Infinity);
  }
  assert.equal(orders.size,FREIGHT_LOADS.length);
});

test('Grab3D freight meshes are self-contained with open doors, log deck and hopper',async()=>{
  for(const name of ['boxcar','flatcar','hopper','tank','freight']){
    const data=readFileSync(new URL('../client/src/mines/elhalo/assets/rail-'+name+'.glb',import.meta.url));
    const end=20+data.readUInt32LE(12);
    const asset=JSON.parse(data.subarray(20,end));
    assert.equal(asset.nodes.at(-1).extras.license,'CC0-1.0');
    assert.ok(asset.images.every(i=>!i.uri && asset.bufferViews[i.bufferView]));
    assert.equal(asset.buffers.length,1);
    assert.equal(asset.buffers[0].uri,undefined);
    // Read the geometry without requiring a browser image decoder.
    asset.materials=[{doubleSided:true}];
    data.fill(32,20,end);
    data.write(JSON.stringify(asset),20);
    const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
    const ray=(x,y,z,dx,dy,dz)=>new Raycaster(new Vector3(x,y,z),new Vector3(dx,dy,dz)).intersectObject(scene);
    if(name==='boxcar'){
      for(const y of [1,1.8,2.6]) for(const z of [-.7,0,.7]) assert.equal(ray(-2,y,z,1,0,0).length,0);
      const truck=makeTruck(), train=holidayTrain(truck,false);
      train.load(0,false);
      train.fitFreight('boxcar',scene);
      const box=truck.root.children.at(-1).children.find(c=>c.visible && c.name==='boxcar');
      box.updateWorldMatrix(true,true);
      const across=z=>new Raycaster(new Vector3(-2,1.7,z),new Vector3(1,0,0)).intersectObject(box).filter(hit=>hit.object.visible);
      assert.ok(across(1.5).length);
      assert.equal(across(0).length,0);
    }
    if(name==='hopper') assert.ok(ray(0,4,0,0,-1,0)[0].point.y<1.2);
    if(name==='flatcar') assert.ok(ray(0,3,1,0,-1,0)[0].point.y<.83);
  }
});

test('the supplied caboose contains its own meshes and textures',()=>{
  const data=readFileSync(new URL('../client/src/mines/elhalo/assets/caboose.glb',import.meta.url));
  assert.equal(data.toString('ascii',0,4),'glTF');
  assert.equal(data.readUInt32LE(8),data.length);
  const gltf=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)));
  assert.ok(gltf.buffers.every(b=>!b.uri));
  assert.equal(gltf.images.length,3);
  assert.ok(gltf.images.every(i=>!i.uri && gltf.bufferViews[i.bufferView]));
  assert.deepEqual(gltf.nodes.filter(n=>n.mesh!=null).map(n=>n.name),['caboose_body','caboose_marker_lens','caboose_window_glass']);
});
