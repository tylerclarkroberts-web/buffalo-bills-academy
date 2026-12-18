import { BoxGeometry } from 'three';
import { finish, supplyCase, townGeometry } from '../client/src/mines/elhalo/townSurfaces.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { collide, MAP, pointInPoly, segHitsRect, terrain, TRUCK_PATH, wallDist } from '../server/elhalo/map.js';
import { eastBluffs, roadShoulders, sandstoneCut } from '../client/src/mines/elhalo/showcase.js';

function checkBatch(g, triangleBudget) {
  assert.ok(g.index.count > 0 && g.index.count <= triangleBudget * 3);
  for (const attribute of Object.values(g.attributes)) {
    assert.ok(attribute.array.every(Number.isFinite));
    assert.equal(attribute.count, g.attributes.position.count);
  }
  assert.ok(g.index.array.every(i => i < g.attributes.position.count));
}

test('showcase cliffs stay behind the collision boundary and leave only low scree inside', () => {
  const cliffs = eastBluffs();
  checkBatch(cliffs, 44000);
  const p = cliffs.attributes.position;
  let summit = 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
    if (pointInPoly(x, z)) assert.ok(y - terrain(x, z) < .6);
    summit = Math.max(summit, y);
  }
  assert.ok(summit > 30);
});

test('erosion only cuts back into the face and fades at both ends', () => {
  let deepest = 0;
  for (let x=-40;x<=40;x+=2) {
    for (let h=0;h<=16;h+=.25) {
      const d=sandstoneCut(x,27,h,16);
      assert.ok(d>=0 && d<2);
      if(h<.45 || h===16) assert.equal(d,0);
      deepest=Math.max(deepest,d);
    }
  }
  assert.ok(deepest>1);
});

test('grass and loose gravel leave both truck tracks unobstructed', () => {
  const [ax, az] = TRUCK_PATH[1], [bx, bz] = TRUCK_PATH[2];
  let marks = 0;
  const shoulders = roadShoulders((x, z, r) => {
    assert.ok(r > 0 && x < 0 && x > -32 && z > -76 && z < -44);
    marks++;
  });
  checkBatch(shoulders, 26000);
  assert.ok(marks > 0);
  const p = shoulders.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const distance = Math.abs((x-ax)*(bz-az) - (z-az)*(bx-ax)) / Math.hypot(bx-ax,bz-az);
    assert.ok(distance > 1.55);
    assert.ok(p.getY(i) - terrain(x, z) < .6);
  }
});


test('town surface tags stay aligned across merged pieces and skip lower tiers', () => {
  const bare = new BoxGeometry(), door = new BoxGeometry(1, 2, .08).translate(0, 7, 0);
  door.userData.finish = finish.boards;
  const parts = [bare, door, bare];
  const batch = townGeometry(parts, true);
  checkBatch(batch, 36);
  const { surface, position } = batch.attributes;
  const n = bare.attributes.position.count;
  for (let i = 0; i < position.count; i++) {
    if (i >= n && i < n*2) {
      assert.equal(surface.getX(i), finish.boards);
      assert.equal(surface.getY(i), position.getY(i)-6);
      assert.equal(surface.getZ(i), 8-position.getY(i));
    } else assert.equal(surface.getX(i), 0);
  }
  assert.equal(townGeometry(parts, false).attributes.surface, undefined);
  const crate = supplyCase(g => g, [1,1,1], true);
  checkBatch(crate, 300);
  assert.equal(crate.attributes.surface.getX(0), finish.enamel);
});

test('the broken wall stops players and shots but leaves a firing lane over the low end', () => {
  const shoot = (x,height) => wallDist({x,y:terrain(x,-19.5)+height,z:-17},{x:0,y:0,z:-1},5);
  assert.ok(shoot(14,1.55)<2.3);
  assert.ok(shoot(15.8,.7)<2.3);
  assert.equal(shoot(15.8,1.55),5);
  for (const x of [14,15.8]) {
    const player = {x,z:-19.1};
    collide(player,.38,terrain(x,player.z),1.8);
    assert.ok(player.z >= -18.87);
  }
});

test('Joshua tree trunks block at chest height and leave the truck route clear', () => {
  const trees = MAP.circles.filter(c => c.k === 'yucca');
  assert.ok(trees.length >= 3);
  for (const {x,z} of trees) {
    assert.ok(wallDist({x,y:terrain(x,z)+1.3,z:z-1},{x:0,y:0,z:1},2)<1);
    for (let i=1;i<TRUCK_PATH.length;i++) {
      const [ax,az] = TRUCK_PATH[i-1], [bx,bz] = TRUCK_PATH[i];
      assert.equal(segHitsRect({x:ax,z:az},{x:bx,z:bz},{x0:x,x1:x,z0:z,z1:z},2.3),false);
    }
  }
});
