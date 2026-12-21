import test from 'node:test';
import assert from 'node:assert/strict';
import { ElHalo } from '../server/elhalo/index.js';
import { Match } from '../server/elhalo/match.js';
import { creekX, terrain, waterAt, FLOOD, TRUCK, TRAIN, TRAIN_TAIL, TRUCK_EXIT, CABOOSE_DECK, cabooseLanding, inCanyon, stepBody, trainRailAt, truckAt, truckBody, truckTop, truckPush, truckCarry } from '../server/elhalo/map.js';
import { arrival } from '../server/elhalo/flood.js';
import { ENEMY_TYPES } from '../server/elhalo/rules.js';
import { dogsAt } from '../server/elhalo/critters.js';
import { santaNotice } from '../client/src/mines/elhalo/winterBunker.js';
import { dogFloor, iceAt, TRACK_LIMIT } from '../server/elhalo/winter.js';
import { motor, resetDrive } from '../client/src/mines/elhalo/drive.js';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadWinterCast, disposeCast } from '../client/src/mines/elhalo/cast.js';
import { Group } from 'three';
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
    if(type==='nahual') assert.ok(model.wolf);
    model.root.traverse(o=>{
      if(o.geometry) {
        o.geometry.computeBoundingSphere();
        assert.ok(Number.isFinite(o.geometry.boundingSphere.radius));
      }
    });
  }
  disposeCast(cast);
});

test('steam deliveries take time to build speed, brake to both stops and clear the tunnel before the break',()=>{
  const m=new Match({december:()=>true});
  m.join('driver');
  m.wave=1;
  m.startTruck();
  assert.equal(m.phaseUntil-m.t,TRAIN.secs);
  assert.ok(TRAIN.secs>TRUCK.secs);
  for(const leg of TRAIN.legs) assert.ok(leg.accel<=2.13 && leg.accel>=-2.56 && leg.a.speed<=11);
  const stops=TRAIN.legs.filter(l=>l.stop);
  assert.equal(stops.length,2);
  for(const {t0,t1} of stops) {
    assert.ok(Math.abs(t1-t0-7)<1e-6);
    assert.equal(truckAt(t0,true).speed,0);
    assert.deepEqual(truckAt(t0,true),truckAt(t1-.01,true));
    assert.ok(truckAt(t0-1,true).speed<2);
    assert.ok(truckAt(t1+1,true).speed<1.5);
  }
  const tail=trainRailAt(TRAIN.length-TRAIN_TAIL);
  assert.ok((tail.x-TRUCK_EXIT.x)*TRUCK_EXIT.nx+(tail.z-TRUCK_EXIT.z)*TRUCK_EXIT.nz>9);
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
  m.truck.t=TRAIN.secs-.25;
  m.tick(.1);
  assert.equal(m.phase,'truck');
  m.tick(.1);
  m.tick(.1);
  assert.equal(m.phase,'break');
});

test('the caboose has a boardable back deck, carries a standing rider through both stops and leaves them inside the map',()=>{
  const m=new Match({december:()=>true});
  const p=m.join('rider').player;
  m.wave=1;
  m.startTruck();
  m.truck.t=12;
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
  for(;m.truck.t<TRAIN.secs;){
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
  assert.ok(rider.z>69 && m.truck,'released at the south portal before despawn');
});

test('all twelve axles stay on the rail profile from the northwest to the southwest tunnel',()=>{
  const scene=new Group(), truck=makeTruck(), original=truck.root.children[0];
  const train=holidayTrain(truck,scene), body=truck.root.children.at(-1), track=scene.children[0];
  train.setActive(true);
  assert.equal(original.visible,false);
  assert.ok(body.visible && track.visible && truck.show.visible);
  assert.equal(truck.show.parent,truck.root);
  const axles=body.children.filter(o=>o.name.startsWith('Axle '));
  assert.equal(axles.length,12);
  const sounds=[], offsets=[-2.1,-1.2,-.3,.6,1.65,2.93,4.23,6.27,7.69,9.85,11.27,13.59];
  let parkedAngle, puffs=0, frontClacks=0, rearClacks=0;
  for(let t=0;t<TRAIN.secs;t+=.05) {
    const c=truckBody(truckAt(t,true)), d=c.distance;
    truck.root.position.set(c.x,c.y,c.z);
    truck.root.rotation.y=c.yaw;
    const tip=train.tick(c,t,.05,false,c.stopped,(name,source,speed)=>{
      sounds.push(name);
      if (name==='trainChuff' || name==='trainClack') assert.ok(!c.stopped && speed>0);
      if (name==='trainClack') {
        if (Math.hypot(source.x-c.x,source.z-c.z)<3) frontClacks++;
        else {
          const tail=c.cars.at(-1);
          assert.ok(Math.hypot(source.x-tail.x,source.z-tail.z)<1.2);
          rearClacks++;
        }
      }
    });
    if(tip) {
      assert.ok(tip.y>c.y+1.6);
      puffs++;
    }
    if(c.stopped) {
      parkedAngle??=axles[0].rotation.x;
      assert.equal(axles[0].rotation.x,parkedAngle);
    } else parkedAngle=undefined;
    truck.root.updateMatrixWorld();
    axles.forEach((axle,i)=>{
      const p=trainRailAt(d-offsets[i]);
      const [x,y,z]=axle.matrixWorld.elements.slice(12,15);
      assert.ok(Math.hypot(x-p.x,y-.425-p.y,z-p.z)<1e-5);
    });
  }
  for(const cue of ['trainBell','trainBrake','trainWhistle']) assert.equal(sounds.filter(n=>n===cue).length,2,cue);
  assert.ok(puffs>30 && sounds.filter(n=>n==='trainChuff').length>puffs);
  assert.ok(frontClacks>25 && rearClacks>25);
  train.setActive(false);
  assert.ok(original.visible && truck.show.visible);
  assert.ok(!body.visible && !track.visible);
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
