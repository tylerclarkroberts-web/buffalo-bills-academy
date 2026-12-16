import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3 } from 'three';
import { makePressScene } from '../client/src/mines/pressScene.js';
import { trapDuration, trapFrame } from '../client/src/mines/timePress.js';

for (const still of [false,true]) {
  test('a single walk-in plays the complete rescue without input' + (still ? ' (reduced motion)' : ''), () => {
    const beats = new Map();
    for (let t=0; t<trapDuration(still); t+=.12) {
      const { beat, pose } = trapFrame(t,still);
      if (!beats.has(beat)) beats.set(beat,{start:t,pose});
      assert.equal(pose,still ? beats.get(beat).pose : t);
    }
    assert.deepEqual([...beats.keys()],['step','catch','pull','impact','safe']);
    assert.ok(beats.get('impact').pose >= 2.6);
    assert.ok(trapDuration(still) - beats.get('safe').start > .8);
  });
}

// Use the actual miner rig, camera and press animation without a GPU.
// Capture what the guide receives from the moving wrist on each frame.
function passage(t) {
  const Press = new Group(), Door = new Group();
  const root = new Group();
  root.add(Press,Door);
  const hall = makePressScene({root,joints:{Press,Door}},null);
  t.after(() => hall.dispose());
  let bug;
  const hero = {
    group:new Group(), height:.35,
    pose(time,dt,pose) { bug = {...pose, anchor:pose.anchor.clone()}; },
  };
  return (at,aspect=16/9,still=false) => {
    hall.draw(aspect,hero,at,1/60,still);
    const guide = new Vector3(bug.x,bug.y,bug.z);
    return { guide, grip:bug.anchor, reach:bug.reach, knock:bug.knock,
      camera:hall.camera, ram:Press.position.y, door:Door.position.y };
  };
}

test('the guide leaps, catches the cuff and pulls first, then both clear the descending press', t => {
  const draw = passage(t);
  const step = draw(1.1), leap = draw(1.38), caught = draw(1.65), brace = draw(1.94);
  assert.equal(step.reach,0);
  assert.ok(step.guide.distanceTo(step.grip)>1);
  assert.ok(leap.guide.y > step.guide.y + .4);
  assert.equal(caught.reach,1);
  assert.ok(caught.guide.distanceTo(caught.grip)<.4);
  assert.ok(brace.guide.z-caught.guide.z > .25);
  assert.ok(brace.grip.distanceTo(caught.grip)<.12);
  const yank = draw(2.35), clear = draw(2.5), slam = draw(2.6);
  assert.ok(yank.grip.z > brace.grip.z+1);
  assert.ok(brace.ram > yank.ram && yank.ram > clear.ram && clear.ram > .4);
  assert.ok(clear.grip.z>2.4 && clear.guide.z>clear.grip.z);
  assert.ok(slam.ram < .01);
  assert.equal(slam.door,0);
  assert.ok(draw(4.7).door>4);
  assert.equal(draw(4.51).knock,1);
  assert.equal(draw(4.82).knock,1);
});

test('the guide and cuff stay connected and visible across the pull, fall and recovery', t => {
  const draw = passage(t);
  for (const aspect of [390/844,16/9,844/390]) {
    for (let i=165; i<=560; i+=5) {
      const { guide, grip, reach, camera } = draw(i/100,aspect);
      assert.equal(reach,1);
      assert.ok(guide.distanceTo(grip)<.8);
      for (const point of [guide,grip]) {
        point.project(camera);
        assert.ok(Math.abs(point.x)<.88 && Math.abs(point.y)<.9 && Math.abs(point.z)<1,
          'out of frame at ' + i/100 + 's on aspect ' + aspect);
      }
    }
  }
  for (const t of [2.83,1.84,2.32,4.78]) {
    const { guide, grip, reach } = draw(t,.5,true);
    assert.equal(reach,1);
    assert.ok(guide.z > grip.z);
  }
});
