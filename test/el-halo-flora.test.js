import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP, OBSTACLES, TRUCK_PATH, segHitsRect, terrain, wallDist, collide } from '../server/elhalo/map.js';
import { pricklyPear, saguaro, undergrowth } from '../client/src/mines/elhalo/flora.js';

test('the two roadside cover groups leave the truck lane and overhead sightlines open', () => {
  const shoot = (x,z,h) => wallDist({x,y:terrain(x,z)+h,z:z-2},{x:0,y:0,z:1},4);
  for (const [x,z,tall] of [[-7.7,-44.5,false],[9,33,false],[11,33,true]]) {
    assert.ok(shoot(x,z,.7)<2);
    assert.equal(shoot(x,z,1.55)<2,tall);
    assert.equal(shoot(x,z,2.2),4);
    const player={x,z:z-.64};
    collide(player,.4,terrain(x,z),1.8);
    assert.ok(player.z<z-.69);
    const obstacle=OBSTACLES.find(o=>x>o.x0 && x<o.x1 && z>o.z0 && z<o.z1);
    assert.ok(obstacle);
    for(let i=1;i<TRUCK_PATH.length;i++) {
      const [ax,az]=TRUCK_PATH[i-1], [bx,bz]=TRUCK_PATH[i];
      assert.equal(segHitsRect({x:ax,z:az},{x:bx,z:bz},obstacle,2.3),false);
    }
  }
});

test('both vegetation tiers fit the static and jeep-flattened batches', () => {
  for(const low of [false,true]) {
    const pads=pricklyPear(low);
    assert.ok(pads.index.count/3 <= (low?950:3000));
    let triangles=0;
    for(const p of MAP.plants) {
      const column=p.k==='saguaro';
      const g=column?saguaro(p,low):p.k==='nopal'?pads:undergrowth(p,.8,low);
      assert.equal(!!g.index,p.k!=='shrub');
      assert.equal(!!g.attributes.uv,p.k!=='shrub');
      for(const a of Object.values(g.attributes)) {
        assert.equal(a.count,g.attributes.position.count);
        assert.ok(a.array.every(Number.isFinite));
      }
      if(column) {
        triangles+=g.index.count/3;
        g.computeBoundingBox();
        assert.ok(g.boundingBox.min.y<=p.y && g.boundingBox.max.y>=p.y+p.h);
      }
    }
    assert.ok(triangles <= (low?9000:21000));
  }
});
