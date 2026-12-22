import test from 'node:test';
import assert from 'node:assert/strict';
import { ElHalo } from '../server/elhalo/index.js';
import { Match } from '../server/elhalo/match.js';
import { RAILWAY, CAVE_FINS, canyonSpanX } from '../server/elhalo/map.js';
import { SOLIDS, MINE_CRATES, MINE_DOOR, HALF_GAUGE, RAIL_BRIDGES, groundAt, CAVE, TUNNELS, BUFADORA, creekX, terrain, waterAt, FLOOD, TRUCK, TRAIN, TRAIN_TAIL, TRAIN_STATIONS, TRAIN_CARS, trainRun, CABOOSE_DECK, cabooseLanding, inCanyon, stepBody, trainRailAt, truckAt, truckBody, truckTop, truckPush, truckCarry } from '../server/elhalo/map.js';
import { arrival } from '../server/elhalo/flood.js';
import { ENEMY_TYPES } from '../server/elhalo/rules.js';
import { dogsAt } from '../server/elhalo/critters.js';
import { santaNotice } from '../client/src/mines/elhalo/winterBunker.js';
import { dogFloor, iceAt, stepBoots, TRACK_LIMIT } from '../server/elhalo/winter.js';
import { motor, resetDrive } from '../client/src/mines/elhalo/drive.js';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadWinterCast, disposeCast } from '../client/src/mines/elhalo/cast.js';
import { Group, Raycaster, Vector3 } from 'three';
import { CART, railAt } from '../server/elhalo/minecart.js';
import { streetTrack } from '../client/src/mines/elhalo/railPaths.js';
import { layTracks, sidings } from '../client/src/mines/elhalo/winterRails.js';
import { holidayTrain } from '../client/src/mines/elhalo/winterTrain.js';
import { makeEnemy, makeTruck, makePlayerModel, outfitGeoms } from '../client/src/mines/elhalo/models.js';
import { holidayNames } from '../client/src/mines/elhalo/winterCast.js';

test('Santa hats replace only the headwear for the winter match without changing the saved look',()=>{
  const look=Object.freeze([1,2,3,0,1,0,0]);
  const bare=[1,3,0,0,1,0,0];
  for (const sculpted of [false,true]) {
    const shape=(outfit,winter)=>outfitGeoms(outfit,[1,0,0],true,sculpted,winter)
      .map(g=>[g.attributes.position.array,g.attributes.color.array]);
    const standard=shape(look,false);
    const santa=shape(look,true);
    assert.notDeepEqual(standard,santa);
    assert.deepEqual(santa,shape(bare,true));
    assert.deepEqual(standard,shape(look,false));
    assert.ok(santa.every(([v])=>v.every(Number.isFinite)));
  }
  const fallback=makePlayerModel(0,null,look,null,false,true);
  const geometry=fallback.body.children[0].geometry;
  geometry.computeBoundingBox();
  assert.ok(geometry.boundingBox.max.y>2.7 && geometry.boundingBox.max.y<2.9);
});

test('season locks at Denver midnight on lobby creation, including late joins and reconnects', () => {
  let now = Date.parse('2026-12-01T06:59:59Z');
  const { match } = new ElHalo({ now: () => now });
  match.join('one');
  now += 1000;
  match.join('two');
  assert.equal(match.snapshot().winter, false);
  match.reset(true);
  match.join('one');
  assert.equal(match.snapshot().winter, true);
  now = Date.parse('2027-01-01T07:00:00Z');
  match.join('two');
  assert.equal(match.snapshot({events:false}).winter, true);
  match.reset();
  assert.equal(match.snapshot().winter, false);
  assert.equal(match.snapshot().tracks, undefined);
});

test('ice is solid for boots and tires and stays below the avalanche', () => {
  const m = new Match({december:()=>true});
  const p=m.join('a').player;
  const z=0, x=creekX(z), y=waterAt(x,z);
  assert.equal(m.ground(x,z,1),y);
  assert.equal(m.jeepFloor(x,z,1),y);
  assert.ok(iceAt(x,z,y));
  assert.ok(!iceAt(x,z,y+2));
  Object.assign(p,{x,y,z,groundY:y});
  m.startFlood(p);
  m.t=arrival(x,z)+1;
  m.tickFlood();
  assert.ok(m.flood.hit.has('a'));
  assert.equal(m.personal('a').air,FLOOD.drownSecs);
  p.y+=10;
  m.tickFlood();
  assert.equal(m.personal('a').air,undefined);
  m.t=FLOOD.duration+1;
  m.tickFlood();
  assert.equal(m.ground(x,z,1),y);
  m.reset(true);
  assert.equal(m.ground(x,z,1),terrain(x,z));
});

test('a dog and its supply drop both stand on the ice, including at the start of its route',()=>{
  const m=new Match({december:()=>true});
  const p=m.join('one').player;
  const crossing=dogsAt(0).slice(0,4).find(d=>waterAt(d.x,d.z)!=null);
  assert.ok(crossing);
  const {x,z}=crossing, ice=waterAt(x,z);
  assert.equal(dogFloor(false,x,z),terrain(x,z));
  assert.equal(dogFloor(true,x,z),ice);
  assert.ok(ice>terrain(x,z));
  Object.assign(p,{x,z,y:ice});
  p.P.health=1;
  m.dogGiftT=0;
  m.tickDogGifts(.1);
  const gift=m.pickups.find(k=>k.dog);
  assert.equal(gift.y,ice);
  assert.equal(dogFloor(true,0,10),terrain(0,10));
});

test('the Spanish duty board rolls over at Denver midnight without a negative countdown',()=>{
  const headline=iso=>santaNotice(Date.parse(iso))[0];
  assert.equal(headline('2026-12-24T06:59:59Z'),'FALTAN 2 DÍAS');
  assert.equal(headline('2026-12-24T07:00:00Z'),'FALTA 1 DÍA');
  assert.equal(headline('2026-12-25T07:00:00Z'),'¡HOY LLEGA SANTA!');
  assert.equal(headline('2026-12-26T07:00:00Z'),'SANTA YA PASÓ');
  assert.equal(headline('2027-01-01T07:00:00Z'),'SANTA YA PASÓ');
});

test('boots coast on release, brake against input and regain grip on shore', () => {
  for (const fps of [30, 60, 120]) {
    const slide = { x: 3.24, z: -4.32 };
    let distance = 0;
    for (let i = 0; i < 2 * fps; i++) {
      stepBoots(slide, 0, 0, 1 / fps, true);
      distance += Math.hypot(slide.x, slide.z) / fps;
      if (i === fps - 1) assert.ok(slide.x > 1 && slide.z < -1);
    }
    assert.ok(distance > 4.1 && distance < 4.4);
    assert.equal(Math.hypot(slide.x, slide.z), 0);
  }
  const slide = { x: 5.4, z: 0 };
  for (let i = 0; i < 15; i++) stepBoots(slide, -5.4, 0, 1 / 60, true);
  assert.ok(slide.x < 0);
  stepBoots(slide, 0, 0, 1 / 60, false);
  assert.equal(slide.x, 0);
});

test('braking and lateral grip both drop on ice without raising the speed cap',()=>{
  const simulate=ice=>{
    const v={yaw:0};
    resetDrive(v);
    v.spd=10; v.side=2;
    motor(v,.1,-1,0,false,ice);
    return v;
  };
  const a=simulate(true),b=simulate(false);
  assert.ok(a.side>b.side && a.spd>b.spd);
  for(let i=0;i<500;i++) motor(a,.05,1,.4,false,true);
  assert.ok(Math.hypot(a.spd,a.side)<=17.00001);
});

test('shared tracks survive camo and reconnect, stop indoors and on ice, and expire',()=>{
  const m=new Match({december:()=>true}), p=m.join('a').player;
  p.power={id:'invis'};
  function move(x,z,y=terrain(x,z)) {
    Object.assign(p,{x,y,z});
    return m.snapshot().tracks;
  }
  assert.deepEqual(move(0,10),[]);
  const prints=move(1,10);
  assert.equal(prints.length,1);
  assert.equal(prints[0][5],0);
  assert.deepEqual(m.snapshot().tracks,[]);
  assert.deepEqual(move(-13,2),[]);
  assert.deepEqual(move(creekX(0),0,waterAt(creekX(0),0)),[]);
  m.t=29;
  assert.deepEqual(m.snapshot({events:false}).tracks,prints);
  m.t=30;
  assert.deepEqual(m.snapshot({events:false}).tracks,[]);
  for(let i=0;i<TRACK_LIMIT+2;i++) move(i%2,10);
  assert.equal(m.snapshot({events:false}).tracks.length,TRACK_LIMIT);
});

test('all eleven Christmas roles provide attack joints, hit flash materials and seasonal names',async ()=>{
  const cast = await loadWinterCast(async url => {
    const bytes = await readFile(new URL(url));
    const loader = new GLTFLoader();
    return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  });
  assert.equal(cast.player, undefined);
  assert.equal(ENEMY_TYPES.length,11);
  for(const type of ENEMY_TYPES) {
    const model=makeEnemy(type,()=>.5,cast);
    assert.ok(model.mesh.isSkinnedMesh);
    assert.equal(model.mesh.geometry,cast[type].near);
    model.lod(true);
    assert.equal(model.mesh.geometry,cast[type].far);
    assert.ok(cast[type].far.drawRange.count < cast[type].near.index.count);
    model.lod(false);
    assert.ok(holidayNames[type]);
    assert.equal(model.arms.length,2);
    assert.equal(model.legs.length,2);
    assert.ok(model.mats.every(m=>m.emissive));
    if(type==='gordo') assert.ok(model.barFg);
    if(type==='nahual') {
      assert.ok(model.wolf);
      assert.equal(holidayNames[type], 'THE GRINCH');
      const mesh = model.man.mesh;
      const skin = mesh.geometry.attributes.skinIndex;
      const joints = new Set(Array.from({length:skin.count}, (_,i)=>skin.getX(i)));
      for (let i=0; i<9; i++) assert.ok(joints.has(i), 'missing Grinch joint '+i);
    }
    model.root.traverse(o=>{
      if(o.geometry) {
        o.geometry.computeBoundingSphere();
        assert.ok(Number.isFinite(o.geometry.boundingSphere.radius));
      }
    });
  }
  disposeCast(cast);
});

test('every connected portal pair and direction serves every pair of distinct named stations',()=>{
  const runs=new Set();
  for(const code of RAILWAY.codes) {
    const plan=trainRun(code);
    const {entrance,exit,clockwise,calls,points}=plan;
    assert.ok(Number.isFinite(plan.secs));
    assert.equal(new Set(calls).size,2);
    runs.add([entrance,exit,clockwise,...calls.slice().sort()].join('/'));
    const halts=points.filter(p=>p.pause);
    assert.equal(halts.length,2);
    halts.forEach((p,i)=>{
      const station=TRAIN_STATIONS.find(s=>s.name===calls[i]);
      assert.ok(Math.hypot(p.x-station.x,p.z-station.z)<3.1);
    });
    for(const [point,id] of [[points[0],entrance],[trainRailAt(plan.length-TRAIN_TAIL,plan),exit]]) {
      const t=TUNNELS[id];
      assert.ok(Math.hypot(point.x-t.x-9.5*t.nx,point.z-t.z-9.5*t.nz)<.01);
    }
    for(let i=1;i<points.length;i++) {
      const a=points[i-1],b=points[i];
      assert.ok(b.d>0 && Math.cos(b.yaw-a.yaw)>.995,'continuous switch on run '+code);
    }
  }
  assert.equal(runs.size,144);
  const se=TUNNELS.findIndex(t=>t.id==='sureste');
  assert.equal(RAILWAY.access[se].length,1);
});

test('weapon trains always run the church and mansion route',()=>{
  const m=new Match({december:()=>true});
  m.join('driver');
  m.wave=1;
  const samples=20;
  for(let i=0;i<samples;i++){
    m.rnd=()=>(i+.5)/samples;
    m.startTruck();
    const plan=m.truck.plan;
    assert.equal(plan.code,138);
    assert.equal(TUNNELS[plan.entrance].id,'noroeste');
    assert.equal(TUNNELS[plan.exit].id,'suroeste');
    assert.deepEqual(plan.calls,['La Misión','La Mansión']);
    assert.ok(plan.secs>=40 && plan.secs<=50);
    assert.ok(plan.secs-plan.departures[1]<=20);
    assert.deepEqual(plan.legs.filter(l=>l.stop).map(l=>Math.round(l.t1-l.t0)),[7,7]);
  }
});

test('steam deliveries take time to build speed, brake to both stops and clear the tunnel before the break',()=>{
  const m=new Match({december:()=>true});
  m.join('driver');
  m.wave=1;
  m.startTruck();
  const plan=m.truck.plan;
  const snapshot=m.snapshot();
  assert.equal(snapshot.tk[6],plan.code);
  assert.deepEqual(trainRun(snapshot.tk[6]).calls,plan.calls);
  assert.equal(m.phaseUntil-m.t,plan.secs);
  assert.ok(plan.secs>TRUCK.secs);
  for(const leg of plan.legs) assert.ok(leg.accel<=2.13 && leg.accel>=-2.56 && leg.a.speed<=11);
  const stops=plan.legs.filter(l=>l.stop);
  assert.equal(stops.length,2);
  for(const {t0,t1} of stops) {
    assert.ok(Math.abs(t1-t0-7)<1e-6);
    assert.equal(truckAt(t0,true,plan).speed,0);
    assert.deepEqual(truckAt(t0,true,plan),truckAt(t1-.01,true,plan));
    assert.ok(truckAt(t0-1,true,plan).speed<2);
    assert.ok(truckAt(t1+1,true,plan).speed<1.5);
  }
  const tail=trainRailAt(plan.length-TRAIN_TAIL,plan), exit=TUNNELS[plan.exit];
  assert.ok((tail.x-exit.x)*exit.nx+(tail.z-exit.z)*exit.nz>9);
  m.truck.t=42;
  m.tick(.05);
  const b=m.truckBody, car=b.cars.at(-1);
  assert.ok(m.nearbyTruck(car.x,car.z).includes(b));
  const o={x:car.x,z:car.z};
  assert.ok(truckPush(b,o,.38,car.y,1.8));
  const rider={x:car.x,z:car.z,y:truckTop(b,car.x,car.z,car.y+3)};
  assert.ok(Number.isFinite(rider.y));
  m.tick(.1);
  truckCarry(b,m.truckBody,rider);
  const next=m.truckBody.cars.at(-1);
  assert.ok(Math.hypot(rider.x-next.x,rider.z-next.z)<.001);
  m.truck.t=plan.secs-.25;
  m.tick(.1);
  assert.equal(m.phase,'truck');
  m.tick(.1);
  m.tick(.1);
  assert.equal(m.phase,'break');
});

test('only the porch planks reach riding height on the caboose',()=>{
  const truck=makeTruck();
  holidayTrain(truck);
  const car=truck.root.getObjectByName(TRAIN_CARS.at(-1).name);
  car.updateWorldMatrix(true,true);
  const {front,back,top}=CABOOSE_DECK;
  // Probe off-centre to avoid the shared diagonal between each pair of triangles.
  const ray=new Raycaster(new Vector3(.13,top+.05,0),new Vector3(0,-1,0),0,.051);
  for(let i=0;i<10;i++) {
    ray.ray.origin.z=front+(back-front)*(i+.5)/10;
    const hits=ray.intersectObject(car);
    assert.equal(hits.length,1,`deck surface at plank ${i}`);
    assert.ok(Math.abs(hits[0].point.y-top)<1e-5);
  }
});

test('the caboose has a boardable back deck, carries a standing rider through both stops and leaves them inside the map',()=>{
  const m=new Match({december:()=>true});
  const p=m.join('rider').player;
  m.wave=1;
  m.startTruck();
  const plan=m.truck.plan;
  m.truck.t=plan.legs.find(l=>l.stop).t0-1;
  m.tick(.1);
  const b=m.truckBody, car=b.cars.at(-1);
  const rear=v=>({x:car.x+car.s*v,z:car.z+car.c*v,y:car.y});
  assert.ok(cabooseLanding(b,rear(4)));
  assert.equal(cabooseLanding(b,rear(6)),null);
  assert.equal(cabooseLanding(truckBody(truckAt(10)),rear(4)),null);
  const deck=car.y+CABOOSE_DECK.top;
  assert.ok(truckPush(b,rear(2.9),.38,car.y,1.8),'cannot walk through the deck');
  assert.ok(!truckPush(b,rear(2.9),.38,deck,1.8),'open boarding edge');
  assert.ok(truckPush(b,rear(1.2),.38,deck,1.8),'door stays solid');
  const rider={...cabooseLanding(b),y:deck,yaw:Math.atan2(car.s,car.c)};
  Object.assign(p,rider,{corr:null,groundY:deck});
  let stops=0;
  for(;m.truck.t<plan.secs;){
    const prev=m.truckBody;
    m.tick(.1);
    if (!m.truckBody) break;
    const now=m.truckBody, tail=now.cars.at(-1);
    if(now.stopped && !prev.stopped) stops++;
    const q=truckCarry(prev,now,{...rider});
    rider.y=q.y;
    stepBody(rider,q.x-rider.x,q.z-rider.z,.38,q.y,1.8);
    rider.yaw=q.yaw;
    assert.ok(inCanyon(rider.x,rider.z,0));
    const support=truckTop(now,rider.x,rider.z,rider.y);
    if(!Number.isFinite(support)) break;
    assert.ok(Math.abs(support-rider.y)<.001);
    assert.ok(Math.abs(Math.sin(rider.yaw)-tail.s)<.001);
    m.move(p,rider.x,rider.y,rider.z,.1);
    assert.equal(p.corr,null,'no drift or server correction at '+m.truck.t);
  }
  assert.equal(stops,2);
  const exit=TUNNELS[plan.exit];
  assert.ok(Math.hypot(rider.x-exit.x,rider.z-exit.z)<2 && m.truck,'released at the exit portal before despawn');
});

test('the railway joins cleanly at each switch',()=>{
  const main=streetTrack();
  const [{points:loop},{points:north},{points:south},{points:spur},{points:se},{points:neCave}]=sidings();
  function joins(p,line) {
    const q=line.find(q=>Math.hypot(q.x-p.x,q.z-p.z)<.001);
    assert.ok(q,'missing join at '+[p.x,p.z]);
    assert.ok(Math.abs(p.y-q.y)<.001,'same rail height');
    assert.ok(Math.abs(Math.sin(p.yaw-q.yaw))<.001,'parallel ends');
  }
  for(const branch of [loop,north,south]) joins(branch[0],main);
  joins(loop.at(-1),main);
  for(const branch of [north,south]) joins(branch.at(-1),loop);
  for(const path of [spur,se,neCave]) joins(path[0],loop);
  joins(neCave.at(-1),spur);
  for(const [p,id] of [[main[0],'noroeste'],[main.at(-1),'suroeste'],[spur.at(-1),'noreste'],[se.at(-1),'sureste']]) {
    const t=TUNNELS.find(t=>t.id===id),dx=p.x-t.x,dz=p.z-t.z;
    const d=dx*t.nx+dz*t.nz;
    assert.ok(Math.abs(dx*t.nz-dz*t.nx)<.001 && d>4.3 && d<t.depth,'ends inside '+id);
  }
});

test('the rails of each turnout cross once at grade without doubling back',()=>{
  const main=streetTrack();
  const [{points:loop},{points:north},{points:south},{points:spur},{points:se},{points:neCave}]=sidings();
  // Intersect the actual offset rails. Matching centrelines at the tip
  // alone missed a second crossing in the cave and a step at the shop.
  function lane(path,side) {
    return path.map(p=>{
      const x=p.x+side*Math.cos(p.yaw),z=p.z-side*Math.sin(p.yaw);
      return {x,z,y:p.y};
    });
  }
  function crossings(a,b) {
    let count=0;
    for(let i=1;i<a.length;i++) {
      const p=a[i-1],q=a[i],x=q.x-p.x,z=q.z-p.z;
      for(let j=1;j<b.length;j++) {
        const u=b[j-1],v=b[j],dx=v.x-u.x,dz=v.z-u.z;
        if(Math.abs(u.x-p.x)>2 || Math.abs(u.z-p.z)>2) continue;
        const det=x*dz-z*dx;
        if(Math.abs(det)<1e-8) continue;
        const t=((u.x-p.x)*dz-(u.z-p.z)*dx)/det;
        const s=((u.x-p.x)*z-(u.z-p.z)*x)/det;
        if(t<=0 || t>1 || s<=0 || s>1) continue;
        // Ignore the coincident tips of the tapered blades.
        if(Math.min(i-1+t,a.length-i-t)<3) continue;
        const dy=p.y+t*(q.y-p.y)-u.y-s*(v.y-u.y);
        assert.ok(Math.abs(dy)<.025,'split level crossing at '+[p.x,p.z]);
        count++;
      }
    }
    return count;
  }
  for(const [a,b] of [[spur,loop],[se,loop],[neCave,loop],[neCave,spur],[loop,main],[north,main],[south,main],
    [north,loop],[south,loop]]) {
    assert.equal(crossings(a,b),0,'route crosses its own approach');
    const rails=[-HALF_GAUGE,HALF_GAUGE];
    // Opposite signed lateral offsets depend on the direction of each path.
    let frogs=0;
    for(const u of rails) for(const v of rails) frogs+=crossings(lane(a,u),lane(b,v));
    assert.equal(frogs,a===loop ? 2 : 1,'unexpected crossing count near '+[a[0].x,a[0].z]);
  }
});

test('both eastern tunnel approaches have continuous grades and meet the main line',()=>{
  const [outer,north,south,...branches]=sidings();
  assert.equal(branches.length,3);
  for(const {points} of branches) assert.ok(points.every(p=>p.y-terrain(p.x,p.z)<.55));
  for(const {points} of [outer,north,south]) {
    const p=points[0];
    assert.ok(TRAIN.points.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<.001));
  }
  for(const {points} of [outer,north,south,...branches]) {
    assert.ok(points.every(p=>Math.hypot(p.x-BUFADORA.x,p.z-BUFADORA.z)>BUFADORA.pool+3),
      'all rails stay clear of the hot spring and its banks');
    for(let i=1;i<points.length;i++) {
      const a=points[i-1],b=points[i];
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z,a.y-b.y)<.55);
    }
  }
});

test('all approaches meet at rail height and stay clear across both rails',()=>{
  const [loop,north,south]=sidings();
  for(const [branch,b] of [[north,RAIL_BRIDGES[0]],[south,RAIL_BRIDGES[1]]]) {
    const end=branch.points.at(-1);
    assert.ok(Math.hypot(end.x-b.x0,end.z-b.z)<.001);
    assert.ok(Math.abs(Math.cos(end.yaw))<.04,'turnout joins the span tangentially');
    assert.ok(loop.points.some(p=>Math.hypot(p.x-end.x,p.z-end.z,p.y-end.y)<.001));
  }
  for(const points of [...sidings().map(s=>s.points),streetTrack()]) {
    for(const side of [-HALF_GAUGE,0,HALF_GAUGE]) {
      let prev=null;
      for(const p of points) {
        const x=p.x+side*Math.cos(p.yaw), z=p.z-side*Math.sin(p.yaw);
        if(!inCanyon(x,z,1)) continue;
        const y=groundAt(x,z,prev?.y ?? p.y);
        assert.ok(Math.abs(p.y-y)<.31,'grounded rail at '+[x,z]);
        if(prev) {
          const body={x:prev.x,z:prev.z};
          stepBody(body,x-prev.x,z-prev.z,.38,prev.y,1.8);
          assert.ok(Math.hypot(x-body.x,z-body.z)<.01,'clear rail at '+[x,z]);
        }
        prev={x,y,z};
      }
    }
  }
});

test('both river crossings carry a player from bank to bank on either rail in either season',()=>{
  for(const winter of [false,true]) {
    const m=new Match({december:()=>winter}),p=m.join('a').player;
    for(const b of RAIL_BRIDGES) for(const offset of [-.94,0,.94]) for(const dir of [-1,1]) {
      const start=dir===1 ? b.x0-1 : b.x1+1;
      const z=b.z+offset, y=m.ground(start,z,4);
      Object.assign(p,{x:start,y,z,groundY:y,corr:null});
      for(let i=1;i<=(b.x1-b.x0+2)*4;i++) {
        const x=start+dir*i/4, next=m.ground(x,z,p.y);
        assert.ok(Math.abs(next-p.y)<.18,'continuous approach at '+[x,z]);
        assert.ok(next>(waterAt(x,z) ?? -Infinity)+.45,'above the river');
        m.move(p,x,next,z,.05);
        assert.equal(p.corr,null,'server accepted step at '+[x,z]);
        assert.ok(Math.abs(p.x-x)<.01 && Math.abs(p.y-next)<.01);
      }
    }
  }
});

test('rendered rails stop inside the mine and leave the dam and east cave wall clear',()=>{
  const mesh=layTracks(), pos=mesh.geometry.attributes.position;
  const snow=mesh.geometry.attributes.snowCap;
  let snowyBed=false, snowyTies=false;
  const stop=railAt(CART.bottom);
  let lower=false, upper=false;
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    if(y>6) {
      assert.ok(x<MINE_DOOR.x && z<0,'high rails only inside the west mine');
      if(x>MINE_DOOR.x-1) upper=true;
    }
    if(z>-8 && z<-2 && x< -9) {
      assert.ok(x<MINE_CRATES.x0,'no rails, ballast or buffers outside the mine');
      assert.equal(snow.getX(i),0,'the lower platform is sheltered');
      if(x>stop.x+CART.halfLength) lower=true;
    }
    if(x>37) assert.ok(Math.abs(z+5.45)>2,'no turnout at the sealed wall');
    const cover=snow.getX(i);
    if(y>6) assert.equal(cover,0,'dry inside the mine');
    if(x>30 && Math.abs(z)<4) {
      if(cover===1) snowyBed=true;
      if(cover>.6 && cover<.7) snowyTies=true;
    }
  }
  assert.ok(snowyBed && snowyTies,'both ballast and sleepers catch snow in the cave');
  assert.ok(lower,'mine rails extend past the parked cart');
  assert.ok(upper,'mine rails still reach the winch');
});

test('the cave S blocks diagonal sightlines while through trains keep moving',()=>{
  // Even the easternmost ray past the first and last right-hand walls
  // must hit the intervening left-hand rock.
  const right = CAVE_FINS.find(b=>b.z0<=9 && b.z1>=9 && b.x1>=canyonSpanX(9)[1]);
  const left = CAVE_FINS.find(b=>b.z0<=25 && b.z1>=25 && b.x0<=CAVE.pillar.x1);
  const exit = CAVE_FINS.find(b=>b.z0<=53 && b.z1>=53 && b.x1>=canyonSpanX(53)[1]);
  assert.ok(right && left && exit);
  assert.ok(right.x0+(exit.x0-right.x0)*(25-9)/(53-9)<left.x1);
  for(const code of [0,6]){
    const cave=trainRun(code).points.filter(p=>p.x>30 && Math.abs(p.z)<50);
    assert.ok(cave.length>400 && cave.every(p=>p.speed>6.5));
  }
});

test('standing riders clear both cave mouths on the engine and every car in either direction',()=>{
  for(const code of [0,6]){
    const plan=trainRun(code);
    const seen=new Set();
    for(let t=0;t<plan.secs;t+=.025){
      const body=truckBody(truckAt(t,true,plan));
      for(const car of [body,...body.cars]){
        if(car.x<31 || Math.abs(car.z)>55) continue;
        const feet=truckTop(car,car.x,car.z,Infinity);
        const rider={x:car.x,z:car.z};
        stepBody(rider,0,0,.38,feet,1.8);
        assert.ok(Number.isFinite(feet) && Math.hypot(rider.x-car.x,rider.z-car.z)<.001);
        if(Math.abs(car.z)>54) seen.add([car.car?.name || 'engine',Math.sign(car.z)].join('/'));
      }
    }
    assert.equal(seen.size,10);
  }
});

test('the outer loop follows the cave floor through both portals with clearance for the train',()=>{
  const [outer]=sidings();
  const cave=outer.points.filter(p=>p.x>30 && p.z>=CAVE.roof.z0 && p.z<=CAVE.roof.z1);
  assert.ok(cave[0].z<-53.6 && cave.at(-1).z>53.6);
  for(const p of cave) {
    assert.ok(Math.abs(p.y-terrain(p.x,p.z)-.106)<.05);
    for(const b of SOLIDS) {
      if(b.y0>p.y+3.1 || b.y1<p.y) continue;
      const d=b.r ? Math.hypot(p.x-b.x,p.z-b.z)-b.r :
        Math.hypot(Math.max(0,b.x0-p.x,p.x-b.x1),Math.max(0,b.z0-p.z,p.z-b.z1));
      assert.ok(d>1.1, `${b.k} at ${p.x}, ${p.z}`);
    }
  }
});

test('all twenty axles stay on the rail profile from the northwest to the southwest tunnel',()=>{
  const scene=new Group(), truck=makeTruck(), original=truck.root.children[0];
  const track=layTracks();
  scene.add(track);
  const train=holidayTrain(truck), body=truck.root.children.at(-1);
  train.setActive(true);
  assert.equal(original.visible,false);
  assert.ok(body.visible && track.visible && truck.show.visible);
  assert.equal(truck.show.parent,truck.root);
  const axles=body.children.filter(o=>o.name.startsWith('Axle '));
  assert.equal(axles.length,20);
  const gunCarObj=body.getObjectByName('Armería');
  assert.ok(gunCarObj);
  const sounds=[], offsets=[-2.1,-1.2,-.3,.6,1.65,2.93,...TRAIN_CARS.flatMap(c=>[c.centre-c.axle,c.centre+c.axle])];
  let parkedAngle, puffs=0, frontClacks=0, rearClacks=0, lastCreak=-Infinity;
  const vents=new Set(), joints=new Set();
  const plan=trainRun(95); // counterclockwise through the cave to the south bridge
  for(let t=0;t<plan.secs;t+=.05) {
    const c=truckBody(truckAt(t,true,plan)), d=c.distance;
    truck.root.position.set(c.x,c.y,c.z);
    truck.root.rotation.y=c.yaw;
    train.tick(c,t,.05,false,c.stopped,(name,source,speed,variant)=>{
      sounds.push(name);
      if (name==='trainChuff' || name==='trainClack') assert.ok(!c.stopped && speed>0);
      if (name==='trainJoint') {
        assert.ok(!c.stopped && speed>0);
        joints.add(variant);
      }
      if (name==='trainCreak') {
        assert.ok(!c.stopped && d-lastCreak>=17);
        assert.ok(Math.hypot(source.x-c.cars.at(-1).x,source.z-c.cars.at(-1).z)<.5);
        lastCreak=d;
      }
      if (name==='trainClack') {
        if (Math.hypot(source.x-c.x,source.z-c.z)<3) frontClacks++;
        else {
          const tail=c.cars.at(-1);
          assert.ok(Math.hypot(source.x-tail.x,source.z-tail.z)<tail.car.axle+.08);
          rearClacks++;
        }
      }
    },(x,y,z,count,opts)=>{
      assert.ok(Number.isFinite(x+y+z+opts.vx+opts.vy+opts.vz));
      if(y>c.y+1.6) {
        if(count===6) puffs++;
        if(c.stopped) vents.add('idle');
        if(opts.vy>3) vents.add('whistle');
      } else if(c.stopped) {
        const side=(x-c.x)*c.c-(z-c.z)*c.s;
        assert.ok(side*(opts.vx*c.c-opts.vz*c.s)>0,'steam moves out from the cylinder');
        vents.add(side>0?'right':'left');
      }
    });
    if(c.stopped) {
      parkedAngle??=axles[0].rotation.x;
      assert.equal(axles[0].rotation.x,parkedAngle);
    } else parkedAngle=undefined;
    truck.root.updateMatrixWorld();
    axles.forEach((axle,i)=>{
      const p=trainRailAt(d-offsets[i],plan);
      const [x,y,z]=axle.matrixWorld.elements.slice(12,15);
      assert.ok(Math.hypot(x-p.x,y-.425-p.y,z-p.z)<1e-5);
    });
  }
  assert.ok(Math.hypot(truck.show.position.x-gunCarObj.position.x,truck.show.position.z-gunCarObj.position.z)<1e-5);
  assert.deepEqual(vents,new Set(['idle','whistle','left','right']));
  assert.deepEqual(joints,new Set([false,true]));
  assert.ok(lastCreak>0);
  for(const cue of ['trainBell','trainBrake','trainDrain']) assert.equal(sounds.filter(n=>n===cue).length,2,cue);
  assert.equal(sounds.filter(n=>n==='trainWhistle').length,1,'trainWhistle');
  assert.ok(puffs>30);
  assert.equal(sounds.filter(n=>n==='trainChuff').length,puffs);
  assert.ok(frontClacks>25 && rearClacks>25);
  const late=truckBody(truckAt(5,true,plan));
  const unexpected=()=>assert.fail('no replay on a time jump, no steam with reduced motion');
  train.tick(late,5,.05,true,false,unexpected,unexpected);
  train.tick(late,5.5,.05,true,false,unexpected,unexpected);
  train.setActive(false);
  assert.ok(original.visible && truck.show.visible);
  assert.ok(!body.visible && track.visible, "the railway stays in place off season");
});

for (const mode of ['horda','ffa','teams']) for (const winter of [true,false]) {
  test(`${mode} shares ${winter?'winter':'classic'} state and tracks between two clients`,()=>{
    const server=new ElHalo({now:()=>Date.parse(winter?'2026-12-18':'2027-01-18')});
    const m=server.match, received=[];
    for(const pid of ['a','b']) {
      m.join(pid);
      server.streams.set(pid,{pid,res:{write(data){received.push(JSON.parse(data.slice(6)));}}});
    }
    assert.ok(m.setMode('a',{mode}).ok);
    assert.ok(m.begin('a').ok);
    for(let i=0;i<70;i++) m.tick(.1);
    assert.equal(m.phase,mode==='horda'?'wave':'pvp');
    const p=m.players.get('a');
    Object.assign(p,{x:0,z:10,y:terrain(0,10),power:{id:'invis',until:m.t+5}});
    server.broadcast();
    p.z=9; p.y=terrain(0,9);
    server.broadcast();
    const [a,b]=received.slice(-2);
    assert.equal(a.s.winter,winter);
    assert.deepEqual(a.s.tracks,b.s.tracks);
    assert.notEqual(a.me.id,b.me.id);
    if(winter) {
      assert.ok(a.s.tracks.some(r=>r[3]===900 && r[5]===0));
      const reconnect=m.snapshot({events:false});
      assert.equal(reconnect.trackReset,true);
      assert.deepEqual(reconnect.tracks,a.s.tracks);
    } else assert.equal(a.s.tracks,undefined);
    m.reset(true);
  });
}
