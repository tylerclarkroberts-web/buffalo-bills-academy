import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { holdLongGun, releaseGrip, workWeapon } from '../client/src/mines/elhalo/grip.js';
import { poseHands,alignSleeve } from '../client/src/mines/elhalo/handling.js';
import { feelOf,reloadPose } from '../client/src/mines/elhalo/gunfeel.js';
import { animateBody } from '../client/src/mines/elhalo/motion.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MAP, rng } from '../server/elhalo/map.js';
import { sandstone, portal } from '../client/src/mines/elhalo/scenery.js';
import { Vector3 } from 'three';
import { ENEMY_TYPES, LOOK, MATCH } from '../server/elhalo/rules.js';
import { loadCast, disposeCast } from '../client/src/mines/elhalo/cast.js';
import {
  makeWeaponDisplay, makeEnemy, makeDog, makeJeep, makeTruck, fitTrim, makePlayerModel, poseWeapon, fitSunCrest, makeViewModels, makeEloteCart,
} from '../client/src/mines/elhalo/models.js';

const fixed = () => .35;

async function library() {
  return loadCast(async url => {
    const bytes = await readFile(new URL(url));
    assert.ok(bytes.length < 750_000, 'one small download for the entire canyon cast');
    const glb = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
    const { asset, buffers, images, textures } = glb.parser.json;
    assert.match(asset.generator, /Blender/);
    const { meshes, accessors } = glb.parser.json;
    for (const m of meshes) for (const p of m.primitives) {
      const attr = accessors[p.attributes.COLOR_0];
      assert.equal(attr.componentType, 5121, 'ship byte paint, including the joint and dye flags');
      assert.ok(attr.normalized);
    }
    assert.ok(buffers.length === 1 && !buffers[0].uri && !images && !textures, 'self-contained vertex paint');
    return glb;
  });
}

function meshes(root) {
  const list = [];
  root.traverseVisible(o => { if (o.isMesh) list.push(o); });
  return list;
}

test('the checked-in cast has valid rigid weights, normals, dyes and shared distance variants', async () => {
  const cast = await library();
  assert.deepEqual(Object.keys(cast).sort(), [...ENEMY_TYPES, 'wolf', 'dog', 'player', 'sol', 'elote', 'nopal', 'troca', 'toro'].sort());
  for (const [key, { near, far, joints }] of Object.entries(cast)) {
    const { position, color, normal, skinIndex, skinWeight, dye } = near.attributes;
    assert.equal(near.index, far.index);
    assert.equal(position, far.attributes.position);
    assert.ok(near.index.array.every(i => i < position.count), key);
    assert.ok(far.drawRange.count > 0 && far.drawRange.count <= near.index.count, key);
    assert.equal(far.drawRange.count % 3, 0);
    for (const attr of [position, normal, color]) {
      assert.equal(attr.count, position.count);
      assert.ok(attr.array.every(Number.isFinite), key);
    }
    if (['elote', 'sol', 'nopal', 'troca', 'toro'].includes(key)) continue;
    const jointsPerModel = { dog:7, chupacabra:7, wolf:7, gordo:7, luchador:10, volador:10, lechuza:5, llorona:5 };
    assert.equal(joints.length,jointsPerModel[key] || 9,key);
    assert.ok(joints.every(v => v.toArray().every(Number.isFinite)), key);
    assert.ok(skinIndex.array.every(v => v < joints.length), key);
    assert.ok(skinWeight.normalized && skinWeight.array.every((v, i) => v === (i % 4 ? 0 : 255)), key);
    assert.ok(dye.array.every(v => v <= 5 || v === 15), key);
  }
  disposeCast(cast);
});

test('the sun crest adds detail to the local view without an extra draw or changing the shared model', async () => {
  const cast = await library();
  const vm = makeViewModels(), body = vm.rifle.children[0], original = body.geometry;
  const gloves = Object.values(vm.parts).flatMap(p => [p.leftHand.children[0], p.rightHand.children[0]]);
  assert.equal(new Set(gloves.map(g => g.geometry)).size, 2);
  assert.equal(new Set(gloves).size, gloves.length, 'hands still move independently');
  const children = vm.rifle.children.length, shared = cast.sol.near.attributes.color;
  let released = false;
  original.addEventListener('dispose', () => { released = true; });
  fitSunCrest(vm, cast.sol);
  assert.ok(released);
  assert.equal(vm.rifle.children.length, children);
  assert.equal(body.geometry.attributes.position.count, original.attributes.position.count + cast.sol.near.index.count);
  assert.ok(cast.sol.near.index.count < 800 * 3);
  assert.equal(cast.sol.near.attributes.color, shared);
  for (const attr of Object.values(body.geometry.attributes)) {
    assert.equal(attr.count, body.geometry.attributes.position.count);
    assert.ok(attr.array.every(Number.isFinite));
  }
  disposeCast(cast);
});

test('every enemy keeps the animation controls and one visible body, including both Nahual forms', async () => {
  const cast = await library();
  for (const type of ENEMY_TYPES) {
    const original = makeEnemy(type, fixed);
    const model = makeEnemy(type, fixed, cast);
    assert.equal(model.kind, original.kind);
    assert.equal(!!model.eyes, !!original.eyes);
    assert.equal(!!model.barFg, !!original.barFg);
    assert.ok(model.arms.length === 2 && model.legs.length === 2);
    for (const limb of [...model.arms, ...model.legs]) limb.rotation.x = .73;
    model.root.position.set(11, 2, 8);
    model.root.updateMatrixWorld(true);
    for (const pose of type === 'nahual' ? [model.man, model.wolf] : [model]) {
      if (type === 'nahual') {
        model.man.root.visible = pose === model.man;
        model.wolf.root.visible = pose === model.wolf;
      }
      const bodies = meshes(model.root).filter(o => o.parent !== model.bar);
      assert.equal(bodies.length, 1, type);
      assert.equal(bodies[0], pose.mesh);
      assert.ok(pose.mesh.isSkinnedMesh);
      pose.mesh.skeleton.update();
      assert.ok(pose.mesh.skeleton.boneMatrices.every(Number.isFinite));
      model.lod(true);
      assert.equal(pose.mesh.geometry, cast[pose === model.wolf ? 'wolf' : type].far);
      model.lod(false);
    }
  }
  disposeCast(cast);
});

test('a full wave shares its buffers while colors, hit flashes and cape poses stay independent', async () => {
  const cast = await library();
  const wave = Array.from({ length: MATCH.maxAlive }, (_, i) => makeEnemy('luchador', () => i / MATCH.maxAlive, cast));
  const original = meshes(makeEnemy('luchador', fixed).root);
  const [a, b] = wave;
  assert.ok(original.length > 1);
  assert.equal(new Set(wave.map(m => m.mesh.geometry)).size, 1);
  assert.equal(new Set(wave.map(m => m.mesh.skeleton)).size, wave.length);
  assert.ok(a.mesh.geometry.index.count < original.reduce((n, o) => n + o.geometry.attributes.position.count, 0));
  const shader = () => ({ uniforms: {}, vertexShader: '', fragmentShader: '' });
  const first = shader(), second = shader();
  a.mats[0].onBeforeCompile(first);
  b.mats[0].onBeforeCompile(second);
  assert.notEqual(first.uniforms.pigments.value, second.uniforms.pigments.value);
  a.mats[0].emissive.setScalar(.7);
  assert.equal(b.mats[0].emissive.getHex(), 0);
  a.cape.rotation.x = -.5;
  assert.equal(b.cape.rotation.x, 0);
  a.root.updateMatrixWorld(true);
  const { skinIndex, position } = a.mesh.geometry.attributes;
  const i = skinIndex.array.findIndex(v => v === 5) / 4;
  assert.ok(i >= 0 && a.mesh.getVertexPosition(i, new Vector3()).distanceTo(new Vector3().fromBufferAttribute(position, i)) > .001);
  a.lod(true);
  assert.ok(a.mesh.geometry.drawRange.count < b.mesh.geometry.index.count);
  disposeCast(cast);
});

test('player outfit changes keep the mount, dogs retain moving parts and vehicle trim adds no draws', async () => {
  const cast = await library();
  for (let i = 0; i < LOOK.sombrero.length; i++) {
    const look = Object.values(LOOK).map(options => i % options.length);
    const hero = makePlayerModel(i, null, look, cast);
    assert.equal(hero.gunMount.parent, hero.elbows[1]);
    assert.equal(hero.mesh.geometry, cast.player.near);
    assert.ok(hero.body.children.some(o => o.isMesh && o.geometry.attributes.position.array.every(Number.isFinite)));
  }
  const dog = makeDog(2, cast);
  assert.equal(meshes(dog.root).length, 1);
  assert.equal(new Set([...dog.legs, dog.head, dog.tail]).size, 6);
  for (const [vehicle, detail] of [[makeJeep(), cast.toro], [makeTruck(), cast.troca], [makeEloteCart(), cast.elote]]) {
    const before = meshes(vehicle.root);
    const count = before[0].geometry.attributes.position.count;
    fitTrim(vehicle, detail);
    if (detail === cast.toro || detail === cast.troca) {
      const wheel = before[0].geometry.attributes.wheel;
      assert.deepEqual(new Set(wheel.array.slice(0,count)), new Set([0,1,2,3,4]));
      assert.deepEqual(new Set(wheel.array.slice(count)), new Set([0,1,2,3,4]));
      assert.ok(before[0].customDepthMaterial.isMeshDepthMaterial);
    }
    assert.equal(meshes(vehicle.root).length, before.length);
    assert.equal(before[0].geometry.attributes.position.count, count + detail.near.index.count);
  }
  disposeCast(cast);
});

test('knees and elbows follow their parent limbs, with independent feet when the waist turns', async () => {
  const cast = await library();
  for (const type of ['volador','gordo','nahual','padre','luchador','mariachi','granjero','cucuy']) {
    const actor = makeEnemy(type, fixed, cast), m = actor.man || actor;
    for (let i=0; i<2; i++) {
      assert.equal(m.elbows[i].parent,m.arms[i]);
      if (type==='gordo') continue;
      assert.equal(m.knees[i].parent,m.legs[i]);
      assert.equal(m.legs[i].parent,m.mesh);
    }
    const c = {x:0,y:0,z:-30,yaw:0};
    for (let frame=0;frame<24;frame++) {
      c.z-=.06;
      actor.root.position.set(c.x,c.y,c.z);
      animateBody(m,c,1/60,frame/60,'walk',false,true,false);
    }
    assert.ok(m.elbows[0].rotation.x<-.4,type);
    if (type!=='gordo') assert.notEqual(m.knees[0].rotation.x,m.knees[1].rotation.x);
    if (type==='nahual') assert.ok(Math.abs(m.root.position.y)<.2,'nested root does not drift');
    actor.root.updateMatrixWorld(true);
    assert.ok(m.mesh.skeleton.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)),type);
  }
  disposeCast(cast);
});

test('the bind pose keeps hands at rest, then reaches forward and spreads the cape clear of the arms', async () => {
  const cast = await library();
  const { mesh, arms, root } = makeEnemy('volador', fixed, cast);
  const { skinIndex, position } = mesh.geometry.attributes;
  const hand = new Vector3();
  let lowest = -1;
  for (let i = 0; i < position.count; i++) {
    if (skinIndex.getX(i) === cast.volador.children[3] && (lowest < 0 || position.getY(i) < position.getY(lowest))) lowest = i;
  }
  assert.ok(lowest >= 0);
  root.updateMatrixWorld(true);
  mesh.getVertexPosition(lowest, hand);
  assert.ok(hand.distanceTo(new Vector3().fromBufferAttribute(position, lowest)) < .001);
  arms[0].rotation.x = -Math.PI / 2;
  root.updateMatrixWorld(true);
  assert.ok(mesh.getVertexPosition(lowest, hand).z < -.5);
  arms[0].rotation.x = 0;
  arms[0].rotation.z = Math.PI / 2;
  root.updateMatrixWorld(true);
  assert.ok(mesh.getVertexPosition(lowest, hand).x < -.9);
  disposeCast(cast);
});

test('close-up finishes stay in their parent draws with a bounded visible pose per model', async () => {
  const cast = await library(), vm = makeViewModels();
  fitSunCrest(vm, cast.sol);
  for (const [id, group] of Object.entries(vm.guns)) {
    group.visible = true;
    const visible = meshes(group);
    let triangles = 0;
    for (const { geometry } of visible) {
      const { position, color } = geometry.attributes;
      if (color) assert.equal(color.count, position.count, id);
      triangles += (geometry.index || position).count / 3;
      assert.ok(position.array.every(Number.isFinite), id);
    }
    assert.ok(visible.length <= (id === 'agujas' ? 11 : 7), id);
    assert.ok(triangles < 7000, id + ' resting pose: ' + triangles);
  }
  disposeCast(cast);
});

test('the hammer end plates follow the downward arc and the glow stays in the head', () => {
  const { head, core } = makeViewModels().parts.martillo;
  // The two end plates lie on the sculpt's local X axis. The handle runs along -Z.
  const axis = new Vector3(1, 0, 0).applyQuaternion(head.quaternion);
  assert.ok(Math.abs(axis.y) > .999);
  assert.equal(core.parent, head);
  assert.equal(core.position.length(), 0);
});

test('sandstone follows the same cover radius and top at both levels of detail', () => {
  const random = rng(1987);
  const rocks = MAP.circles.filter(c => c.k === 'rock');
  assert.ok(rocks.length > 0);
  for (const c of rocks) for (const detailed of [true, false]) {
    const y = c.y0 + .5;
    const g = sandstone(c.x, y, c.z, c.r, c.y1-y, [1,1,1], random, detailed);
    const { position, color, uv, normal } = g.attributes;
    assert.ok(!g.index && position.count/3 <= (detailed ? 180 : 80));
    for (const attr of [color, uv, normal]) assert.equal(attr.count, position.count);
    let top = -Infinity, radius = 0;
    for (let i = 0; i < position.count; i++) {
      top = Math.max(top, position.getY(i));
      radius = Math.max(radius, Math.hypot(position.getX(i)-c.x, position.getZ(i)-c.z));
    }
    assert.ok(Math.abs(top-c.y1)<.0001);
    assert.ok(radius > c.r*.87 && radius <= c.r+.0001);
    g.dispose();
  }
});

test('the tunnel stonework leaves the central road clear in either direction', () => {
  for (const yaw of [0, Math.PI]) {
    portal(g => {
      g.computeBoundingBox();
      const { min, max } = g.boundingBox;
      assert.ok(min.y > 3.1 || min.x > 1.5 || max.x < -1.5);
      g.dispose();
    }, 0, 0, 0, yaw, 2.2, 4.6, 9);
  }
});

test('player armour shares a skin, shoulders lift independently and the gun follows aim', async () => {
  const cast = await library();
  try {
    const a = makePlayerModel(0,null,undefined,cast,true);
    const b = makePlayerModel(1,null,[5,1,2,1,1,1,1],cast,false);
    assert.equal(a.mesh.geometry,cast.player.near);
    assert.equal(b.mesh.geometry,cast.player.far);
    assert.ok(cast.player.far.drawRange.count < cast.player.near.index.count);
    assert.ok(cast.player.near.index.count < 18000);
    const cloth = a.body.children.find(o=>o.morphTargetInfluences);
    const offsets = cloth.geometry.morphAttributes.position;
    assert.equal(offsets.length,2);
    for (const [i,side] of offsets.entries()) {
      assert.equal(side.count,cloth.geometry.attributes.position.count);
      assert.ok(side.array.every(Number.isFinite));
      assert.ok(side.array.some(n=>n>.1));
      for(let j=0;j<side.count;j++) if(side.getY(j)) {
        assert.equal(cloth.geometry.attributes.position.getX(j)>0,i===1);
      }
    }
    a.arms[1].rotation.x=-1.5;
    a.elbows[1].rotation.x=-.25;
    cloth.onBeforeRender();
    assert.deepEqual(cloth.morphTargetInfluences,[0,1]);
    for(const pitch of [-.55,0,.38]) {
      poseWeapon(a,pitch);
      a.root.updateMatrixWorld(true);
      const forward=new Vector3(0,0,-1).transformDirection(a.gunMount.matrixWorld);
      assert.ok(forward.distanceTo(new Vector3(0,Math.sin(pitch),-Math.cos(pitch)))<1e-5);
    }
  } finally { disposeCast(cast); }
});

test('both gauntlets follow the rifle through recoil and let go for a throw', async () => {
  const cast = await library();
  try {
    const hero = makePlayerModel(0,null,undefined,cast);
    const rest = hero.arms.map(arm=>arm.position.clone());
    const palm = new Vector3(0,-.302,.137);
    const sockets = [new Vector3(-.041,-.073,-.316),new Vector3(0,-.085,-.055)];
    for (const pitch of [-1.35,-.27,0,.34,1.35]) for(const aim of [0,.6,1]) {
      assert.ok(holdLongGun(hero,'rifle',pitch,aim,.73));
      hero.root.updateMatrixWorld(true);
      for(const [i,elbow] of hero.elbows.entries()) {
        const hand = elbow.localToWorld(palm.clone());
        const grip = hero.gunMount.localToWorld(sockets[i].clone());
        assert.ok(hand.distanceTo(grip)<1e-5);
      }
      if (aim===1) {
        const forward = new Vector3(0,0,-1).transformDirection(hero.gunMount.matrixWorld);
        assert.ok(forward.distanceTo(new Vector3(0,Math.sin(pitch),-Math.cos(pitch)))<1e-5);
      }
    }
    for (const id of ['rafaga','cohetes','laser','escopeta','francotirador']) {
      assert.ok(holdLongGun(hero,id,.12));
      hero.root.updateMatrixWorld(true);
      assert.ok(hero.gunMount.matrixWorld.elements.every(Number.isFinite));
    }
    releaseGrip(hero);
    assert.equal(holdLongGun(hero,'pistol',0),false);
    for(const [i,arm] of hero.arms.entries()) {
      assert.deepEqual(arm.position,rest[i]);
      assert.equal(arm.userData.lift,undefined);
    }
  } finally { disposeCast(cast); }
});

test('strafe, crouch and recovery keep both knees and the sight line on the player rig',async()=>{
  const cast=await library();
  try {
    const hero=makePlayerModel(0,null,undefined,cast);
    const c={x:0,z:0,y:1,yaw:0};
    const lateral=[];
    for(let frame=0;frame<100;frame++) {
      if(frame<40) c.x+=.05;
      animateBody(hero,c,1/60,frame/60,'player',true,false,false,frame<55);
      if(frame<40) lateral.push(hero.legs[0].rotation.z-hero.legs[1].rotation.z);
      if(frame===40) {
        assert.ok(Math.max(...lateral)-Math.min(...lateral)>.45);
        assert.ok(lateral.some(angle=>angle<0) && lateral.some(angle=>angle>0));
      }
      if(frame===45) {
        assert.ok(hero.root.position.y<.6);
        assert.ok(hero.knees.every(k=>k.rotation.x>1));
        holdLongGun(hero,'rifle',0,1);
        hero.root.updateMatrixWorld(true);
        const forward=new Vector3(0,0,-1).transformDirection(hero.gunMount.matrixWorld);
        assert.ok(forward.distanceTo(new Vector3(0,0,-1))<1e-5);
        releaseGrip(hero);
      }
    }
    assert.ok(hero.root.position.y>.94);
    assert.ok(hero.knees.every(k=>k.rotation.x<.8));
  } finally {disposeCast(cast);}
});

test('first person hands track the moving parts and sleeves share the equipped dyes',()=>{
  const vm=makeViewModels({detailed:true,ultra:true});
  const cuff=vm.parts.rifle.leftHand.children[0].children[0].geometry;
  const original=cuff.attributes.color.array.slice();
  vm.wearPoncho(1);
  assert.ok(original.some((v,i)=>v!==cuff.attributes.color.array[i]));
  assert.equal(vm.parts.pistol.leftHand.children[0].children[0].geometry,cuff);
  for(const [id,parts] of Object.entries(vm.parts)) {
    const {mag,cell,leftHand,rightHand}=parts;
    const item=mag||cell;
    for(const p of [0,.08,.2,.37,.55,.83,1,0]) {
      const pose=reloadPose(feelOf(id).reload,p,id);
      poseHands(parts,id,pose,.5,0,false);
      alignSleeve(leftHand,-1);
      alignSleeve(rightHand,1);
      assert.equal(rightHand.children[0].morphTargetInfluences[1],.5);
      if(item && p===.37) {
        assert.ok(leftHand.visible,id);
        assert.ok(leftHand.position.distanceTo(item.position)<(id==='cohetes' ? .23 : .08),id);
      }
      if(item && p===0) {
        const {x,y,z}=item.userData.home;
        assert.deepEqual(item.position.toArray(),[x,y,z]);
      }
      vm.guns[id].updateMatrixWorld(true);
      vm.guns[id].traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),id));
    }
  }
});

test('the knee tuck survives the apex and compression follows contact only',async()=>{
  const cast=await library();
  try {
    const hero=makePlayerModel(0,null,undefined,cast);
    let frame=0;
    const pose=height=>animateBody(hero,{x:0,z:0,y:height,yaw:0},1/60,frame++/60,
      'player',true,false,false,false,height);
    pose(0);
    for(let i=1;i<=16;i++) pose(i*.08);
    for(let i=0;i<10;i++) pose(1.28);
    assert.ok(hero.motion.air>.95);
    assert.equal(hero.motion.dip,0);
    for(let i=15;i>0;i--) pose(i*.08);
    assert.ok(hero.motion.extend>.9);
    assert.equal(hero.motion.dip,0);
    for(let i=0;i<5;i++) pose(0);
    assert.ok(hero.motion.dip>.5);
    for(let i=0;i<48;i++) pose(0);
    assert.ok(hero.motion.dip<.01);
  } finally {disposeCast(cast);}
});

test('compact reloads keep wrists low and both glove shapes have valid normals',()=>{
  const vm=makeViewModels({detailed:true,ultra:true});
  for(const hand of [vm.parts.rifle.leftHand,vm.parts.rifle.rightHand]){
    const geo=hand.children[0].geometry;
    for(const key of ['position','normal']){
      assert.equal(geo.morphAttributes[key].length,2);
      for(const delta of geo.morphAttributes[key]){
        assert.equal(delta.count,geo.attributes.position.count);
        assert.ok(delta.array.every(Number.isFinite));
        assert.ok(delta.array.some(v=>Math.abs(v)>.001));
      }
    }
  }
  for(const id of ['rifle','rafaga','pistol','francotirador']) {
    const gun=vm.guns[id],parts=vm.parts[id];
    for(let i=1;i<100;i++) {
      const pose=reloadPose('mag',i/100,id);
      gun.position.copy(vm.home[id]).add(new Vector3(pose.side,pose.lift,pose.back));
      gun.rotation.set(pose.pitch,.06+pose.yaw,pose.roll);
      poseHands(parts,id,pose,0,0,false);
      for(const hand of [parts.leftHand,parts.rightHand]){
        alignSleeve(hand,hand===parts.leftHand ? -1 : 1);
        const wrist=hand.children[0].children[0].getWorldPosition(new Vector3());
        // Vertical screen coordinate with the standard 55-degree view camera.
        const y=.5+.5*wrist.y/(wrist.z*Math.tan(55*Math.PI/360));
        assert.ok(y>.63,id+' wrist reached '+y+' at '+i+'%');
      }
    }
  }
});

test('reloading a rifle keeps the off hand on its magazine and the pickup intact',async()=>{
  const cast=await library();
  try {
    const hero=makePlayerModel(0,null,undefined,cast);
    const pickup=makeWeaponDisplay('rifle').getObjectByName('mag');
    const mag=hero.gunMount.getObjectByName('mag');
    const home=mag.position.clone();
    assert.equal(mag.geometry,pickup.geometry);
    for(const t of [.22,.39,.56]){
      const work=workWeapon(hero,'rifle',t);
      assert.ok(holdLongGun(hero,'rifle',.1,.58,0,work));
      hero.root.updateMatrixWorld(true);
      const palm=hero.elbows[0].localToWorld(new Vector3(0,-.302,.137));
      assert.ok(palm.distanceTo(mag.getWorldPosition(new Vector3()))<.06);
      assert.ok(mag.position.y<home.y);
      assert.deepEqual(pickup.position,home);
      releaseGrip(hero);
    }
    assert.equal(workWeapon(hero,'rifle',0),null);
    assert.deepEqual(mag.position,home);
  } finally {disposeCast(cast);}
});
