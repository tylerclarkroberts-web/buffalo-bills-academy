import test from 'node:test';
import assert from 'node:assert/strict';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { creekWaterY, creekX, FLOOD } from '../server/elhalo/map.js';
import { arrival, floodHeight, surfaceAt, surfaceHit } from '../server/elhalo/flood.js';
import { buildFlood } from '../client/src/mines/elhalo/flood.js';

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
