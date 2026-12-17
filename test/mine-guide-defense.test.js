import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { MineScene, TILE, EYE } from '../client/src/mines/scene.js';
import { bondingGuide, GuideDefense } from '../client/src/mines/guideDefense.js';
import { planGuideMoment, markGuideMoment, strikes, interceptAt, ambushDuration, ambushFrame } from '../client/src/mines/guideTiming.js';
import { guideMoment } from '../client/src/mines/guideMoment.js';
import { BugGuide } from '../client/src/mines/bugGuide.js';
import { Stalker } from '../client/src/mines/stalker.js';
import { buildVisitor } from '../client/src/mines/visitorMesh.js';
import { TampererAmbush } from '../client/src/mines/tamperer.js';
import { HeesheeMazode } from '../client/src/mines/heeshee.js';
import { buildHeeshee } from '../client/src/mines/heesheeMesh.js';

const scout = { shaft:'7', bug:{ name:'Pip', species:'sagra', level:16 } };

test('an assigned guide can intervene at different points on the same daily route', () => {
  const shift = { ...scout, shiftId: 'route', bug: { ...scout.bug, id: 8 }, guideTripNumber: 1 };
  const mine = { maze: { start: { x: 1, y: 1 } }, pos: { x: TILE, y: TILE } };
  function start(roll) {
    const trigger = planGuideMoment(shift, 7, TILE, roll);
    return (x, busy = false) => {
      mine.pos.x = TILE + x;
      return trigger(mine, 10 * TILE - x, 10 - x / TILE, busy);
    };
  }
  const early = start(.05), late = start(.85);
  for (const visit of [early, late]) {
    assert.equal(visit(0), false);
    assert.equal(visit(0), false);
    assert.equal(visit(1), false);
  }
  assert.equal(early(6), true);
  assert.equal(late(6), false);
  assert.equal(late(19, true), false, 'do not interrupt another active encounter');
  assert.equal(late(19), false, 'waiting in place cannot start the scene');
  assert.equal(late(19.1), true);
});

test('a guide moment is only spent once Mines says it is on screen', () => {
  const saved = new Map();
  globalThis.localStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)) };
  try {
    const shift = { ...scout, shiftId: 'stamp', bug: { ...scout.bug, id: 8 }, guideTripNumber: 1 };
    const mine = { maze: { start: { x: 1, y: 1 } }, pos: { x: TILE, y: TILE } };
    const trigger = planGuideMoment(shift, 7, TILE, .05);
    const visit = (x, busy = false) => { mine.pos.x = TILE + x; return trigger(mine, 10 * TILE - x, 10 - x / TILE, busy); };
    visit(0); visit(0); visit(1);
    assert.equal(visit(6), true, 'due');
    assert.equal(saved.size, 0, 'deciding it is due does not spend it: a danger event may still cancel this frame');
    assert.notEqual(planGuideMoment(shift, 7, TILE, .05), null, 'still armed for the same shift');
    markGuideMoment(shift, 7);
    assert.equal(planGuideMoment(shift, 7, TILE, .05), null, 'spent once it has been on screen');
  } finally { delete globalThis.localStorage; }
});

test('the training alcove leaves room to move before the scene and mine afterwards', () => {
  const shift = { ...scout, shiftId: 'training', guideTripNumber: 2, training: 1 };
  const visit = planGuideMoment(shift, 7, TILE, .999);
  const mine = { maze: { start: { x: 0, y: 0 } }, pos: { x: 0, y: 0 } };
  assert.equal(visit(mine, 4.4, 2), false);
  mine.pos.x = 1.24;
  assert.equal(visit(mine, 3.16, 1.44), false);
  mine.pos.x = 2.26;
  assert.equal(visit(mine, 2.14, .97), true);
});

test('remaining shifts interrupt a real extraction early, midway and late, even at a single gusher', () => {
  const mine = { mining: true };
  for (const [guideTripNumber, before, after] of [[4, 9, 24], [3, 31, 50], [5, 69, 86]]) {
    for (const roll of [0, .999]) {
      const shift = { ...scout, guideTripNumber, shiftId: 'gusher', capacity: 100, extractionRate: 5 };
      const trigger = planGuideMoment(shift, 7, TILE, roll);
      const visit = (collected, busy = false) => trigger(mine, 1, 0, busy, { ...shift, collected });
      assert.equal(visit(0), false);
      assert.equal(visit(before), false);
      assert.equal(visit(after, true), false, 'allow an active battle to finish');
      assert.equal(visit(after), true);
    }
  }
});

test('fast tools leave time to stop mining before an automatic cash-out', () => {
  const shift = { ...scout, guideTripNumber: 5, shiftId: 'fast', capacity: 100, extractionRate: 50, collected: 0 };
  const vacuum = planGuideMoment(shift, 7, TILE, .999);
  assert.equal(vacuum({ mining: true }, 1, 0, false, { ...shift, collected: 50 }), true);
  const chimera = planGuideMoment({ ...shift, extractionRate: 150 }, 7, TILE, .999);
  assert.equal(chimera({ mining: false, last: 1 }, 1, 0, false), false);
  assert.equal(chimera({ mining: true, last: 1000 }, 1, 0, false), false);
  assert.equal(chimera({ mining: true, last: 1320 }, 1, 0, false), true);
});

test('the three blows build to a warning before the rescue and fade before the bandage', () => {
  for (const still of [false, true]) {
    let red = 0;
    for (const hit of strikes) {
      const impact = ambushFrame(hit + .82, still);
      assert.ok(impact.red > red);
      red = impact.red;
    }
    assert.match(ambushFrame(interceptAt-2, still).caption, /make it/);
    assert.equal(ambushFrame(interceptAt, still).caption, '');
    assert.equal(ambushFrame(ambushDuration, still).red, 0);
  }
  assert.equal(ambushFrame(7, true).pose, ambushFrame(8, true).pose, 'hold each pose in reduced motion');
});

test('only the five numbered Shaft 7 shifts with a live scout get a defense', () => {
  for (const guideTripNumber of [1,2,3,4,5]) assert.equal(bondingGuide({ ...scout, guideTripNumber }), true);
  for (const override of [{}, {guideTripNumber:0}, {guideTripNumber:6}, {guideTripNumber:'2'}])
    assert.equal(bondingGuide({ ...scout,...override }), false);
  for (const override of [{shaft:'13'}, {bug:null}, {bugFainted:{}}, {bugStolen:{}}, {mazode:{}}])
    assert.equal(bondingGuide({ ...scout, guideTripNumber:1, ...override }), false);
});

// Drive the same frame methods as the mine without a graphics context.
function fixture() {
  const maze = { start:{ x:2, y:2 }, pool:{ x:3, y:3 }, grid:[
    [1,1,1,1,1], [1,0,0,0,1], [1,0,0,0,1], [1,0,0,0,1], [1,1,1,1,1],
  ] };
  const bugGuide = new BugGuide(maze,{ armed:true, bug:scout.bug });
  const group = new T.Group(), mesh = new T.Object3D();
  group.add(mesh); mesh.position.y = .55;
  const events = [];
  const scene = Object.assign(Object.create(MineScene.prototype), {
    maze, bugGuide, bugMesh:{ group,mesh }, yaw:0, pos:new T.Vector2(TILE*2,TILE*2),
    localStart:0, baseFov:72, camera:new T.PerspectiveCamera(72,1,.05,60),
    events, onEvent:(kind,id) => events.push([kind,id]),
    stalker:new Stalker(maze,{armed:true}), visitor:buildVisitor(), lastDread:0, fade:0,
    heeshee:new HeesheeMazode(maze,{armed:true,hasBug:true}), heesheeMesh:buildHeeshee(),
    tampererMesh:{ group:new T.Group(), setTurn() {} }, tamperLook:0, tamperRoll:0,
  });
  scene.camera.position.set(scene.pos.x,EYE,scene.pos.y);
  scene.defense = new GuideDefense(scene);
  return scene;
}

test('a pit by a pool does not replace the live deposit floor, even on an interrupted rescue', () => {
  const s = fixture();
  s.maze.size = s.maze.grid.length;
  s.scene = new T.Scene();
  s.lamp = new T.PointLight();
  s.floor = new T.Mesh(new T.ShapeGeometry());
  s.floor.rotation.x = -Math.PI / 2;
  const pool = new T.Group();
  s.deposits = new Map([['p0', { group: pool }]]);
  s.scene.add(s.floor, pool, s.bugMesh.group);
  const moment = guideMoment(s, false);
  moment.draw('collapse', 1.5);
  assert.ok(!s.floor.visible && !pool.visible);
  const opening = s.scene.children.find(node => node.isMesh && node.visible);
  assert.ok(opening.geometry.attributes.position.array.every(Number.isFinite));
  const next = new T.ShapeGeometry();
  s.floor.geometry = next; // a late mining pulse changes deposits
  moment.dispose();
  assert.equal(s.floor.geometry, next);
  assert.ok(s.floor.visible && pool.visible && !opening.parent);
});

test('a resting guide deflects the Heeshee before a grab even against a wall', () => {
  const s = fixture();
  s.bugGuide.acidFound();
  assert.equal(s.bugGuide.state,'done');
  s.pos.y = TILE;
  s.camera.position.z = TILE;
  Object.assign(s.heeshee, { state:'lunging', x:s.pos.x, z:s.pos.y+.5, lungeT:.4 });
  s.updateHeeshee(1,.02);
  assert.equal(s.heeshee.present,false);
  assert.equal(s.heeshee.stolen,false);
  assert.equal(s.heeshee.carrying,false);
  for (let i=0; i<10; i++) s.defense.step(i*50,.05);
  assert.equal(s.heesheeMesh.group.visible,true);
  const enemy = s.heesheeMesh.group;
  assert.ok(enemy.scale.x < 1);
  assert.ok(enemy.position.y > 0, 'the corner fit still places the Heeshee above the floor');
  assert.ok(s.bugMesh.mesh.visible);
  for (let i=0; i<29; i++) s.defense.step(500+i*50,.05);
  assert.deepEqual(s.events,[['bug-defense','heeshee']]);
  assert.equal(s.bugGuide.state,'done');
  assert.equal(s.bugMesh.group.scale.x,1);
  assert.equal(enemy.visible,false);
});

test('both strangers flee before touching the miner or geiger, even on reduced motion', () => {
  for (const who of [1,2]) {
    const s = fixture();
    s.reduce = true;
    s.tamperer = new TampererAmbush(s.maze,{who,afterTiles:0,minMs:0});
    const start = s.pos.clone();
    for (let i=0; i<90; i++) {
      s.updateTamperer(i*50,.05,0);
      s.defense.step(i*50,.05);
      assert.equal(s.tamperer.holding,false);
      assert.equal(s.tamperer.tampered,false);
    }
    assert.deepEqual(s.events,[['bug-defense','tamperer']]);
    assert.ok(s.pos.equals(start));
    assert.equal(s.tamperer.state,'gone');
  }
});

test('the visitor cannot be repelled through rock and releases the passage when confronted', () => {
  const s = fixture();
  s.pos.y = 3*TILE;
  Object.assign(s.stalker,{state:'stalking',x:s.pos.x,z:TILE});
  s.maze.grid[2][2] = 1;
  s.updateVisitor(0,.01);
  assert.ok(s.stalker.present);
  s.stalker.z = s.pos.y-.48;
  s.updateVisitor(50,.05);
  assert.equal(s.stalker.blocks(s.pos.x,s.pos.y,.4),false);
  assert.deepEqual(s.events,[['vanish','guide']]);
  assert.equal(s.fade,0);
});

test('a sick, fainted, stolen or carried bug cannot intervene; player chases do not get interrupted', () => {
  const s = fixture();
  for (const state of ['fainted','stolen','dormant']) {
    s.bugGuide.state=state;
    assert.equal(s.defense.ready,false);
  }
  s.bugGuide.state='guiding';
  for (const [source,flag] of [[s,'bugCarried'], [s,'chasing'], [s.bugGuide,'down']]) {
    source[flag]=true;
    assert.equal(s.defense.ready,false);
    source[flag]=false;
  }
  s.bugGuide.down=true;
  Object.assign(s.heeshee, { state:'lunging', x:s.pos.x, z:s.pos.y-.7, lungeT:.4 });
  s.scene = new T.Scene();
  s.updateHeeshee(0,.02);
  assert.equal(s.heeshee.carrying,true);
  assert.ok(s.events.some(([kind])=>kind==='heeshee-steal'));
});

test('a Lifetime Partner only stops the specific thefts rolled for this shift', () => {
  const s = fixture();
  s.bugGuide.acidFound();
  for (const kind of ['heeshee','tamperer']) {
    const guards = { heeshee:kind === 'heeshee', tamperer:kind === 'tamperer' };
    for (const attempt of [1,2]) {
      const defense = new GuideDefense(s, guards);
      for (const foe of ['visitor','crew','heeshee','tamperer']) {
        assert.equal(defense.intercept(foe, null, {}), foe === kind, foe + ' attempt ' + attempt);
      }
      assert.equal(defense.queue.length, 1);
    }
  }
  s.chasing = true;
  assert.equal(new GuideDefense(s,{heeshee:true}).intercept('heeshee'), false);
});
