import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Matrix4, Vector3 } from 'three';
import { impactScars } from '../client/src/mines/elhalo/impactScars.js';
import { porchLights } from '../client/src/mines/elhalo/portales.js';
import { brushField } from '../client/src/mines/elhalo/ultraLandscape.js';
import { terrain, OPENINGS } from '../server/elhalo/map.js';

test('front lights flank the doorways and sit level on sloping ground', () => {
  assert.equal(porchLights.length,6);
  for (const [x,h,z] of porchLights) {
    const door=OPENINGS.find(o=>o.door && Math.abs(o.x+o.nx*.59-x)<.001);
    assert.ok(door && Math.abs(z-door.z)>door.w/2);
    assert.ok(Math.abs(h+terrain(x,z)-door.y0-1.86)<.001);
  }
});

test('brush reacts to feet and both axles, fades disturbances and resets', () => {
  const field=brushField();
  field.push(1,0,2,3);
  field.tick(.25,{x:2,y:0,z:3},{x:4,y:0,z:4,yaw:0});
  const [foot,a,b,wave]=field.points;
  assert.equal(foot.x,2);
  assert.ok(a.z>4 && b.z<4 && wave.w>0 && wave.w<3);
  field.tick(2,null,null);
  assert.ok(field.points.every(p=>p.w===0));
  field.push(1,0,2,3);
  field.clear();
  assert.ok(field.points.every(p=>p.w===0));
});

test('burns stop at the mission doorway and outlast a full ring of bullet chips', () => {
  const scene=new Scene(), scars=impactScars(scene,true);
  const [chips,burns]=scene.children;
  scars.blast(-9,1,-24,1);
  assert.equal(burns.count,0);
  scars.blast(-9,1,-22,1);
  assert.equal(burns.count,1);
  const m=new Matrix4();
  burns.getMatrixAt(0,m);
  assert.ok(Math.abs(new Vector3().setFromMatrixPosition(m).x+10)<.02);
  for(let i=0;i<=320;i++) scars.mark({x:i,y:0,z:0},{x:0,y:1,z:0},.1);
  chips.getMatrixAt(0,m);
  assert.equal(m.elements[12],320);
  assert.equal(chips.count,320);
  assert.equal(burns.count,1);
  scars.clear();
  assert.equal(chips.count+burns.count,0);
});
