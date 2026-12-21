import test from 'node:test';
import assert from 'node:assert/strict';
import { DoubleSide, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { creekWaterY, creekX, fortRects, stepBody, terrain, waterAt, FLOOD, GATEHOUSE, LOOKOUT, RIDGE_FACE } from '../server/elhalo/map.js';
import { arrival, FALL_TIME, floodHeight, SPILLWAYS, SPILL_SECONDS, spillPoint, surfaceAt, surfaceHit, tunnelArrival } from '../server/elhalo/flood.js';
import { buildFlood } from '../client/src/mines/elhalo/flood.js';
import { buildPassage, secretParts } from '../client/src/mines/elhalo/secrets.js';
import { buildSpillways } from '../client/src/mines/elhalo/spillways.js';

test('each fort has two staggered entrances and two low drains that only pass water', () => {
  for (const fort of fortRects) {
    assert.equal(fort.doors.length,2);
    assert.ok(fort.doors[0].x*fort.doors[1].x<0);
    assert.equal(fort.grates.length,2);
    for (const side of ['n','s']) {
      const door = fort.doors.find(d=>d.side===side), grate = fort.grates.find(b=>b.side===side);
      const z = (grate.z0+grate.z1)/2, water = waterAt(0,z);
      assert.ok(water!==null && grate.y0<water && grate.y1>water && grate.y1-water<1);
      const delay = arrival(0,z+1)-arrival(0,z-1);
      assert.ok(delay>0 && delay<.35);
      assert.ok(floodHeight(0,z,arrival(0,z)+2)>grate.y1);
      for (const enemy of [false,true]) {
        const dz = door.in.z-door.out.z;
        const walk = x => stepBody({x,z:door.out.z},0,dz,.38,terrain(x,door.out.z),1.8,enemy);
        assert.ok((walk(0).z-z)*dz<0);
        assert.ok(Math.abs(walk(door.x).z-door.in.z)<.01);
      }
    }
  }
});

test('only the steel cap reaches the gatehouse sill', () => {
  const g = GATEHOUSE, sill = g.y+LOOKOUT.sill;
  let tops = 0;
  secretParts({cyl(){},arcBox(){},box(x0,x1,y0,y1,z0,z1) {
    const z = g.z1-g.wall;
    if (x0<(g.x0+g.x1)/2 && x1>(g.x0+g.x1)/2 && z0<z && z1>z && Math.abs(y1-sill)<.001) tops++;
  }});
  assert.equal(tops,1);
});

test('crest shutters lower before impact and leave a falling tail when they close', () => {
  const scene = new Group(), release = buildSpillways(scene,null,null,false,false);
  const gates = scene.getObjectsByProperty('name','Drop gate');
  const sheets = scene.children.filter(o=>o.isMesh);
  assert.equal(gates.length,4);
  assert.equal(sheets.length,5);
  assert.equal(SPILLWAYS.filter(g=>g.chute).length,1);
  for (const sign of [-1,1]) assert.equal(gates.filter(g=>sign*g.parent.position.x>0).length,2);
  scene.traverse(o=>{ if(o.isMesh) assert.ok(o.material.fog); });
  release.set(0);
  assert.ok(gates.every(o=>o.position.y===0) && sheets.every(o=>!o.visible));
  release.set(1.5);
  assert.ok(gates.every(o=>o.position.y<0));
  for (const sheet of sheets) {
    sheet.geometry.computeBoundingBox();
    assert.ok(sheet.visible && sheet.geometry.boundingBox.min.y>10);
  }
  for (const gate of SPILLWAYS) {
    const {x,z} = spillPoint(gate,0,FALL_TIME);
    assert.ok(Math.abs(arrival(x,z)-(gate.start+FALL_TIME))<.15);
  }
  release.set(5);
  assert.ok(gates.every(o=>o.position.y < -2.5));
  for (const sheet of sheets) {
    sheet.geometry.computeBoundingBox();
    assert.ok(sheet.geometry.boundingBox.min.y<5);
  }
  release.set(SPILL_SECONDS+1.65);
  assert.ok(gates.every(o=>o.position.y===0));
  for (const sheet of sheets) {
    sheet.geometry.computeBoundingBox();
    assert.ok(sheet.visible && sheet.geometry.boundingBox.max.y<24);
  }
  release.set(FLOOD.duration);
  assert.ok(sheets.every(o=>!o.visible));
});

test('the tunnel pulse crosses the shelf, plunges into the flood and drains away', () => {
  const tunnel = buildPassage(null), sluice = tunnel.userData.sluice;
  const river = tunnel.getObjectByName('Tunnel outflow');
  const mouth = tunnelArrival(0);
  function at(x,t) {
    sluice.set(t);
    const ray = new Raycaster(new Vector3(x,12,-4),new Vector3(0,-1,0));
    return ray.intersectObject(river)[0]?.point.y;
  }
  assert.equal(at(-31,mouth+.25),undefined);
  assert.ok(at(-31,mouth+1.3)>4);
  assert.equal(at(RIDGE_FACE.x1+.7,mouth+1.3),undefined);
  const t=mouth+3;
  assert.ok(at(RIDGE_FACE.x1+.7,t)>floodHeight(RIDGE_FACE.x1+.7,-4,t));
  const impacts = [];
  sluice.spray(t,()=>.5,(x,y,z)=>impacts.push({x,y,z}));
  assert.ok(impacts.some(({x,y,z})=>x>RIDGE_FACE.x1 && Math.abs(floodHeight(x,z,t)-y)<.2));
  sluice.set(FLOOD.duration);
  assert.equal(river.visible,false);
});

for (const lowEnd of [true,false]) test(`the creek rises as one surface and drains back into its channel (lowEnd=${lowEnd})`, () => {
  const river = buildFlood(lowEnd,true);
  const g = river.geometry, channel = g.drawRange.count;
  const mesh = new Mesh(g,new MeshBasicMaterial({side:DoubleSide}));
  // Cast in between vertex rows so a ray can't hit a shared edge twice.
  function checkSurface(z,expected) {
    const ray = new Raycaster(new Vector3(creekX(z)+.15,15,z),new Vector3(0,-1,0));
    const hits = ray.intersectObject(mesh);
    assert.equal(hits.length,1,'no second waterline');
    assert.ok(Math.abs(hits[0].point.y-expected)<.02);
  }
  const upstream = -30.17, downstream = 45.31;
  checkSurface(upstream,creekWaterY(upstream));
  river.set(11);
  assert.equal(g.drawRange.count,g.index.count);
  checkSurface(upstream,creekWaterY(upstream)+FLOOD.depth);
  checkSurface(downstream,creekWaterY(downstream));
  river.set(32);
  checkSurface(upstream,creekWaterY(upstream));
  checkSurface(downstream,floodHeight(creekX(downstream),downstream,32));
  river.set(FLOOD.duration);
  assert.equal(g.drawRange.count,channel);
  checkSurface(downstream,creekWaterY(downstream));
  river.set(18);
  river.set(-1);
  assert.equal(river.foot.value,0);
  checkSurface(upstream,creekWaterY(upstream));
  mesh.material.dispose();
  g.dispose();
});

test('splash heights follow the moving water over dry ground and over the creek', () => {
  const z = -32;
  for (const x of [creekX(z),6]) {
    const before = arrival(x,z)-.2, after = before+4;
    const dry = x===6 ? null : creekWaterY(z);
    const hit = t => surfaceHit({x,y:8,z},{x:0,y:-1,z:0},10,t);
    assert.equal(surfaceAt(x,z,before),dry);
    if (dry==null) assert.equal(hit(before),null);
    else assert.ok(Math.abs(hit(before).y-dry)<.02);
    assert.equal(surfaceAt(x,z,after),floodHeight(x,z,after));
    assert.ok(Math.abs(hit(after).y-surfaceAt(x,z,after))<.02);
    assert.equal(surfaceAt(x,z,FLOOD.duration),dry);
  }
});
