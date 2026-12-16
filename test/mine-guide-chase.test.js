import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { trainingMaze } from '../server/engine/training-shaft.js';
import { makeMaze } from '../server/engine/maze.js';
import { pickChase } from '../client/src/mines/guideChase.js';
import { MineScene } from '../client/src/mines/scene.js';
import { guideMoment } from '../client/src/mines/guideMoment.js';
import { BugGuide } from '../client/src/mines/bugGuide.js';
import { TILE } from '../client/src/mines/stalker.js';

function fixture(maze) {
  const group = new T.Group(), mesh = new T.Object3D(), scene = new T.Scene();
  group.add(mesh);
  scene.add(group);
  const grip = new T.Group(), pickaxe = new T.Group();
  grip.add(pickaxe);
  const mine = Object.assign(Object.create(MineScene.prototype), {
    maze, scene, lamp:new T.PointLight(), camera:new T.PerspectiveCamera(),
    bugMesh:{group,mesh}, hands:{pickaxe,steel:{emissive:new T.Color(.12,.08,.02)}}, npcs:new Map(),
    bugGuide:new BugGuide(maze,{armed:true,bug:{species:'sagra'}}),
    yaw:-Math.PI/2, pos:new T.Vector2(maze.start.x*TILE,maze.start.y*TILE),
  });
  return mine;
}

test('the pick thief leads the miner on open tiles, pulling away before the catch', () => {
  for (let seed=1; seed<=20; seed++) {
    const mine=fixture(makeMaze(seed));
    const route=pickChase(mine);
    const first=route.advance(0,false);
    let halfway, frame, seconds=0;
    do {
      frame=route.advance(.05,true);
      seconds+=.05;
      if (frame.progress >= .5 && !halfway) halfway=frame;
      assert.ok(!mine.blocked(mine.pos.x,mine.pos.y));
      assert.ok(!mine.blocked(frame.thief.x,frame.thief.z));
      assert.ok(seconds < 12);
    } while (frame.progress < 1);
    assert.ok(halfway.lead > first.lead+1.5);
    assert.ok(seconds >= 5);
    assert.ok(frame.distance > 25);
  }
});

test('sprinting closes the gap and releasing still reaches the handoff on a short training dig', () => {
  const mine=fixture(trainingMaze(2));
  mine.pos.x+=1.67;
  const route=pickChase(mine);
  const runner=fixture(trainingMaze(2));
  runner.pos.copy(mine.pos);
  const sprint=pickChase(runner);
  for (let i=0;i<25;i++) {
    const fast=sprint.advance(.1,true), jog=route.advance(.1,false);
    assert.ok(fast.progress>jog.progress);
    assert.ok(jog.progress < 1);
  }
  for(let i=0;i<43;i++) route.advance(.1,false);
  assert.equal(mine.pos.x,mine.maze.pool.x*TILE);
});

test('an interrupted chase and a full catch return the same pick and guide where the miner stopped', () => {
  for (const skip of [false,true]) {
    const mine=fixture(trainingMaze(8));
    mine.pos.x+=2.2;
    const {pickaxe}=mine.hands, grip=pickaxe.parent;
    const original=mine.hands.steel.emissive.clone();
    const route=pickChase(mine);
    const moment=guideMoment(mine,skip,route);
    moment.draw('snatch',2.2);
    moment.draw('thief',1);
    assert.notEqual(pickaxe.parent,grip);
    let trail;
    do {
      trail=route.advance(.07,true);
      moment.draw('run',0,0,trail);
      assert.ok(pickaxe.position.toArray().every(Number.isFinite));
    } while(trail.progress < (skip ? .54 : 1));
    if (!skip) {
      for (const t of [.1,1.84,2.8,3.2]) moment.draw('pursuit',t);
      moment.draw('fetch',2.2);
    }
    moment.dispose();
    assert.equal(pickaxe.parent,grip);
    assert.ok(mine.hands.steel.emissive.equals(original));
    assert.equal(mine.bugMesh.group.parent,mine.scene);
    assert.equal(mine.bugGuide.x,mine.pos.x);
    assert.equal(mine.bugGuide.z,mine.pos.y);
    assert.equal(mine.bugGuide.next,null);
    assert.ok(!mine.blocked(mine.pos.x,mine.pos.y));
  }
});
