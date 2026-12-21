import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3, Group } from 'three';
import { creekX, terrain, LEVER } from '../server/elhalo/map.js';
import { canyonLight, optics } from '../client/src/mines/elhalo/canyonLight.js';
import { stride, fallPose } from '../client/src/mines/elhalo/motion.js';
import { makeJeep } from '../client/src/mines/elhalo/models.js';
import { tyrePrints } from '../client/src/mines/elhalo/ride.js';
import { pottery } from '../client/src/mines/elhalo/weather.js';

test('sunlight gives way to blue fill under cover and recovers on the way out', () => {
  const room = canyonLight({shadows:'live', reduceMotion:false});
  const open = new Vector3(0,1.7,-42); // beyond the taller mission's afternoon shadow
  const cave = new Vector3(33,2,2);
  room.tick(0,0,open,1);
  const day = room.local.clone();
  room.tick(.01,0,cave,.01);
  assert.ok(room.local.w < day.w && room.local.w > .8);
  room.tick(1,0,cave,1);
  assert.ok(room.local.w < .01);
  assert.ok(room.local.z > room.local.x);
  assert.ok(room.local.y < day.y*.6);
  assert.ok(room.exposure > 1.2);
  room.tick(2,0,open,1);
  assert.ok(room.local.clone().sub(day).length() < .01);
  room.tick(3,1,new Vector3(100,200,-200),.05);
  assert.ok(room.local.toArray().every(Number.isFinite));
  room.dispose();
});

test('the closed rooms suppress sunlight beyond the probe grid and recover above the roof', () => {
  const room = canyonLight({ shadows:'live', reduceMotion:true });
  const eye = new Vector3();
  for (const p of [[70,-.4,57], [20,-4.9,90], [-12,3,78], [55,12,-74], [32,20,-73],
      [LEVER.x,LEVER.y+1,LEVER.z+.68], [2,5,51], [-16,2,-25], [0,1.8,-52]]) {
    room.tick(0,0,eye.set(...p),.016);
    assert.equal(room.indoors,true,'covered at '+p);
    assert.equal(room.local.w,0);
    assert.ok(room.local.y>0,'interior fill stays on');
  }
  for (const p of [[0,27.6,-85], [20,27,-85], [-16,8,-25], [0,1.7,-42]]) {
    room.tick(1,0,eye.set(...p),.016);
    assert.equal(room.indoors,false,'open at '+p);
  }
  assert.ok(room.local.w>.9);
  room.dispose();
});

test('no float target on phones or when the GPU lacks float colour attachments', () => {
  assert.equal(optics(null,false),null);
  assert.equal(optics({extensions:{has:()=>false}},true),null);
});

test('the planted foot adjusts to a raised step while its partner clears the floor', () => {
  const hip=.9, shin=.445;
  const drop = ({angle,knee}) => Math.cos(angle)*(hip-shin)+Math.cos(angle+knee)*shin;
  const planted=drop(stride(Math.PI,1,hip,0));
  const raised=drop(stride(Math.PI,1,hip,.08));
  assert.ok(Math.abs(planted-raised-.08)<.001);
  assert.ok(drop(stride(0,1,hip,0)) < planted-.18);
  for (let phase=0;phase<7;phase+=.1) {
    const pose = stride(phase,1,hip,-.1);
    assert.ok(Number.isFinite(pose.angle+pose.knee));
  }
});

test('a fall settles and expires, with no spin or travel for reduced motion', () => {
  for (const calm of [true,false]) {
    const root=new Group();
    const d={m:{root}, x:0,y:0,z:0, age:0,duration:.6,vx:.35,vz:.3,roll:.5,tilt:0,scale:1,sign:1};
    assert.equal(fallPose(d,.4,calm),false);
    assert.equal(root.position.x,calm?0:.35);
    assert.equal(root.rotation.x,calm?0:1.47);
    assert.equal(fallPose(d,.21,calm),true);
    assert.equal(root.scale.x,0);
  }
});

test('El Toro still splashes in the creek with reduced motion, but not when parked or teleported', () => {
  const jeep = makeJeep();
  let splashes = 0;
  const drive = (z, previous) => {
    const x = creekX(-30);
    jeep.ride({ x, y: terrain(x, z), z, yaw: 0 }, { x, z: previous }, .05, true,
      () => assert.fail('reduced motion should hide wheel prints'), () => splashes++);
  };
  drive(-30, 0);
  drive(-30, -30);
  assert.equal(splashes, 0);
  drive(-30.5, -30);
  assert.equal(splashes, 2, 'both rear tyres are in the creek');
  drive(-40, -30.5);
  assert.equal(splashes, 2);
});

test('El Toro leaves a pair of tracks per step, skipping teleports and reduced motion', () => {
  const jeep=makeJeep(), scene=new Scene(), tracks=tyrePrints(scene);
  const print=(p,yaw,wet)=>{ assert.equal(wet,false); tracks.add(p,yaw); };
  const step=(z,previous,calm=false)=>{
    const j={x:10,y:terrain(10,z),z,yaw:0};
    jeep.ride(j,{x:10,z:previous},.05,calm,print);
  };
  step(-30,0);
  step(-30.5,-30);
  step(-31,-30.5,true);
  step(-40,-31);
  tracks.tick(.1);
  assert.equal(scene.children[0].count,2);
  assert.ok(scene.children[0].instanceMatrix.array.every(Number.isFinite));
  tracks.tick(6);
  tracks.tick(.1);
  assert.equal(scene.children[0].visible,false);
});

test('the same roadside pot breaks once and only reappears at a distance', () => {
  let count=0;
  const pots=pottery(new Scene(),{apply(){},live:false},()=>count++);
  const p=new Vector3(8.22,terrain(8.22,.9)+.3,.9);
  pots.impact(p);
  pots.impact(p);
  pots.tick(40,null,p);
  pots.impact(p);
  assert.equal(count,1);
  pots.tick(1,null,new Vector3(-25,0,0));
  pots.tick(.1,p,p);
  assert.equal(count,2);
});
