import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Group, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makePyramidWalk } from '../client/src/mines/pyramidWalk.js';
import { corridorStart, furnaceDoor } from '../client/src/mines/pyramidRoute.js';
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
  assert.ok(draw(5.6).ram<.01, 'the press stays down when the shutter lifts');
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

test('looking back down the hall reveals the deployed press and the original pyramid door', async t => {
  const glb = await readFile(new URL('../client/src/mines/assets/press.glb', import.meta.url));
  const model = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.length), '');
  const press = model.scene.getObjectByName('Press');
  const room = new Scene(), camera = new PerspectiveCamera();
  // Only the painted TIME PRESS sign needs a canvas in this geometry check.
  const original = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect(){}, strokeRect(){}, fillText(){} }) }) };
  t.after(() => { if (original) globalThis.document = original; else delete globalThis.document; });
  const walk = makePyramidWalk(room,press);
  t.after(walk.dispose);

  for (const phase of ['corridor','chamber']) {
    walk.draw(camera,{phase,still:true});
    room.updateMatrixWorld();
    const z = phase==='corridor' ? corridorStart+.78 : furnaceDoor-.8;
    const eye = new Vector3(0,1.56,z);
    const visible = [];
    room.traverseVisible(node => { if (node.isMesh) visible.push(node); });
    function first(target) {
      return new Raycaster(eye,target.sub(eye).normalize()).intersectObjects(visible,false)[0]?.object;
    }
    assert.ok(press.position.y < .1);
    assert.ok(first(new Vector3(0,.9,press.position.z))===press, 'the die is down on the plate');
    for (const side of [-1,1]) {
      const hit = first(new Vector3(side*1.64,1.56,press.position.z+1.5));
      assert.equal(hit?.name,'TimePressShutter', 'see both sides of the entrance behind the press');
    }
  }
});
