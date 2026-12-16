import test from 'node:test';
import assert from 'node:assert/strict';
import { makePyramidRoute, stairs, pressDoor, furnaceDoor } from '../client/src/mines/pyramidRoute.js';

// Walk using only the same frame inputs the touch stick and keyboard emit.
function walk(move, phase, x, z) {
  let p = move(phase);
  for (let i=0; i<180; i++) {
    const d = Math.hypot(x-p.x,z-p.z);
    if (d < .02) break;
    const dx = Math.atan2(x-p.x,p.z-z)-p.yaw;
    p = move(phase,{ forward:1, run:true, dx },Math.min(.1,d/5.6));
    if (!p.moving) break;
  }
  return p;
}

function face(move,phase,yaw) {
  return move(phase,{dx:yaw-move(phase).yaw});
}

test('the survey road climbs the stairs, blocks the clock and rejoins the press from either side', () => {
  for (const s of [-1,1]) {
    const move = makePyramidRoute();
    const go = (x,z) => walk(move,'explore',x*s,z);
    const start = move('explore');
    assert.equal(start.zone,'cavern');
    assert.equal(start.near,null);
    const bridge = go(6,21);
    assert.ok(Math.abs(bridge.x)<3,'bridge rails');
    go(0,20);
    const stair = go(0,3.5);
    assert.equal(stair.zone,'stairs');
    assert.ok(stair.y > start.y && stair.y < start.y + stairs.rise);
    assert.ok(Math.abs(go(8,3.5).x)<2.4,'cannot leave the staircase sideways');
    go(0,3.5);
    const clock = go(0,pressDoor);
    assert.equal(clock.zone,'inside');
    assert.equal(clock.y,start.y+stairs.rise);
    assert.ok(clock.z > -8.5 && clock.z < -8);
    assert.equal(clock.near,null);
    go(0,-6.97);
    go(3.43,-6.97);
    go(3.43,-15.4);
    go(0,-15.4);
    assert.equal(go(0,pressDoor+1.8).near,null, 'stop short and look around');
    const door = go(1.28,pressDoor);
    assert.ok(door.z > pressDoor);
    assert.equal(door.zone,'press');
    assert.equal(door.near,'press');
    assert.equal(face(move,'explore',Math.PI).near,'press','a pressure plate cannot depend on gaze');
  }
});

test('a second walk and opening the door are both required between the press and the furnace', () => {
  const move = makePyramidRoute();
  const hall=move('corridor');
  assert.equal(hall.zone,'corridor');
  const zones=new Set();
  let p=hall;
  for(let i=0; i<120; i++) {
    p=move('corridor',{forward:1,run:true},.1);
    zones.add(p.zone);
  }
  assert.deepEqual([...zones],['corridor','threshold']);
  assert.equal(p.near,'door');
  assert.ok(p.z>furnaceDoor);
  assert.equal(face(move,'corridor', Math.PI).near,null);
  face(move,'corridor',0);
  const door=move('chamber');
  assert.equal(p.z,door.z);
  assert.equal(door.gap,0);
  assert.equal(move('chamber',{forward:1},.1).z,door.z);
  for(let i=0; i<17; i++) p=move('chamber',{},.1);
  assert.equal(p.z,door.z);
  assert.equal(p.gap,1);
  assert.equal(walk(move,'chamber',0,9).zone,'chamber');
  assert.equal(walk(move,'chamber',0,22).zone,'corridor');
});

test('the player cannot cut across the furnace and can approach every speaker from the rim', () => {
  for (const s of [-1,1]) {
    const move = makePyramidRoute();
    const go = (x,z) => walk(move,'chamber',s*x,z);
    const look = yaw => face(move,'chamber',s*yaw).near;
    move('explore',{forward:1},.1);
    assert.equal(move('chamber').near,null);
    assert.ok(go(0,-2).z > 7.2);
    go(0,9.28);
    for (const [x,z] of [[2.85,8.1],[4.84,5.9],[5.17,3.05],[4.23,1.05],[2.74,.32]]) go(x,z);
    assert.equal(look(-.28),s>0?'heeshee':'osama');
    assert.equal(look(Math.PI),null);
    go(1.9,.09);
    const aisle = go(0,-1);
    assert.ok(Math.abs(aisle.x)<.02 && Math.abs(aisle.z+1)<.02, 'the centre aisle stays clear');
    assert.equal(look(0),'follower');
    assert.equal(face(move,'chamber',1.11).near,'jafar', 'Jafar is on the right of the staircase');
    assert.equal(face(move,'chamber',-1.14).near,'osama');
    assert.equal(move('explore').zone,'cavern');
  }
});

test('following the guide reaches an interaction at normal and low frame rates', () => {
  for (const dt of [1/60,.1]) {
    const move = makePyramidRoute();
    for (const phase of ['explore','corridor','chamber']) {
      let p = move(phase);
      for (let i=0; i<20/dt && !p.near; i++) {
        const turn = Math.max(-1,Math.min(1,p.bearing*4));
        p = move(phase,{forward:Number(Math.abs(p.bearing)<1.28),turn},dt);
      }
      assert.equal(p.near,phase==='explore'?'press':phase==='corridor'?'door':'heeshee');
    }
  }
});
