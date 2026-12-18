import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP, OBSTACLES, TRUCK_PATH, segHitsRect, terrain, creekX, waterAt, wallDist, collide } from '../server/elhalo/map.js';
import { pricklyPear, saguaro, undergrowth, parkTree } from '../client/src/mines/elhalo/flora.js';

test('the two roadside cover groups leave the truck lane and overhead sightlines open', () => {
  const shoot = (x,z,h) => wallDist({x,y:terrain(x,z)+h,z:z-2},{x:0,y:0,z:1},4);
  for (const [x,z,tall] of [[-4.25,-44.5,false],[9,33,false],[11,33,true]]) {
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

test('the grove stays dry and the only masonry around the graves is on the perimeter',()=>{
  for (const tree of MAP.circles.filter(c=>c.k==='tree')) {
    for (const dx of [-1,0,1]) for (const dz of [-1,0,1]) {
      assert.equal(waterAt(tree.x+dx,tree.z+dz),null,'roots in the river at '+[tree.x,tree.z]);
    }
    assert.ok(Math.abs(tree.x-creekX(tree.z))>5,'leave a clear bank');
  }
  for(const b of MAP.boxes.filter(b=>b.k==='gardenWall')) {
    assert.ok(b.z1<-16 || b.z0>28 || b.x0>=23);
  }
  for(const b of MAP.boxes.filter(b=>b.k==='bench')) {
    const x=(b.x0+b.x1)/2, z=(b.z0+b.z1)/2;
    const across=h=>wallDist({x,y:b.y1+h,z:z-b.side*1.5},{x:0,y:0,z:b.side},3);
    assert.ok(across(.25)<2 && across(.9)===3,'a seated backrest leaves a standing sightline');
  }
});

test('tree roots meet the bank and both foliage tiers fit the batched geometry', () => {
  const trees=MAP.circles.filter(c=>c.k==='tree');
  for(const low of [false,true]) {
    let triangles=0;
    for(const [i,t] of trees.entries()) {
      const {wood,crown}=parkTree(t,i,low);
      wood.computeBoundingBox();
      crown.computeBoundingBox();
      assert.ok(wood.boundingBox.min.y<terrain(t.x,t.z));
      assert.ok(crown.boundingBox.max.y>t.y1 && crown.boundingBox.min.y<wood.boundingBox.max.y);
      assert.ok(!wood.attributes.uv && crown.attributes.uv.array.every(v=>v>=0 && v<=1));
      for(const g of [wood,crown]) {
        triangles+=g.attributes.position.count/3;
        for(const a of Object.values(g.attributes)) {
          assert.equal(a.count,g.attributes.position.count);
          assert.ok(a.array.every(Number.isFinite));
        }
      }
    }
    assert.ok(triangles<(low?17000:28000),String(triangles));
  }
});
