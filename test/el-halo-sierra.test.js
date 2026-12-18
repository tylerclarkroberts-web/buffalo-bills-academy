import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createHash} from 'node:crypto';
import {LOOK,LOOK_KEYS,DEFAULT_LOOK} from '../server/elhalo/rules.js';
import {Mesh, Vector3} from 'three';
import {MAP} from '../server/elhalo/map.js';
import {loadCast, disposeCast} from '../client/src/mines/elhalo/cast.js';
import {outfitGeoms, LOOK_SWATCH, makePlayerModel, makeThirdPersonGun, makeViewModels} from '../client/src/mines/elhalo/models.js';
import {loadSierra, fitArms, fitScenery, coverStone} from '../client/src/mines/elhalo/sierra.js';

async function read(url) {
  const bytes=await readFile(new URL(url));
  const glb=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  assert.match(glb.parser.json.asset.generator,/Blender/);
  return glb;
}

const library=await loadSierra(read);

test('Sierra pieces use baked color and the existing player palette',()=>{
  assert.equal(Object.keys(library).length,11);
  for(const g of Object.values(library)){
    const {normal,position,color,dye}=g.attributes;
    assert.equal(normal.count,position.count);
    assert.equal(color.count,position.count);
    assert.equal(color.itemSize,3);
    assert.ok(position.array.every(Number.isFinite));
    assert.ok(normal.array.every(Number.isFinite));
    if(dye) assert.ok(dye.array.every(i=>i<=3));
  }
});

test('the replacement skin keeps the distant pose and knee hinges',async()=>{
  const original=await loadCast(read,true);
  const cast=await loadCast(read,true,library);
  const {near,far,children}=cast.player;
  assert.deepEqual(cast.player.joints,original.player.joints);
  assert.deepEqual(far.drawRange,original.player.far.drawRange);
  assert.deepEqual(far.index.array,original.player.far.index.array);
  const hero=makePlayerModel(0,null,undefined,cast,true);
  const ids=near.attributes.skinIndex;
  for(const id of [1,2]){
    const knee=children[id];
    const v=near.index.array.find(i=>ids.getX(i)===knee && near.attributes.position.getY(i)<.04);
    assert.ok(v!==undefined);
    hero.root.updateMatrixWorld(true);
    const vertex=()=>hero.mesh.applyBoneTransform(v,new Vector3().fromBufferAttribute(near.attributes.position,v));
    const before=vertex();
    hero.knees[id-1].rotation.x=.71;
    hero.root.updateMatrixWorld(true);
    assert.ok(before.distanceTo(vertex())>.1);
  }
  hero.lod(true);
  assert.equal(hero.mesh.geometry,far);
  disposeCast(original);
  disposeCast(cast);
});

test('world and hand guns share the new housings while recoil and counters stay local',()=>{
  const vm=makeViewModels({detailed:true,ultra:true});
  const muzzle=vm.muzzle.rifle.clone();
  const slide=vm.parts.pistol.slide, count=slide.geometry.attributes.position.count;
  fitArms(vm,library);
  assert.deepEqual(vm.muzzle.rifle,muzzle);
  assert.equal(count+library.corredera.index.count,slide.geometry.attributes.position.count);
  for(const name of ['rifle','rafaga','pistol']){
    const copy=makeThirdPersonGun(name,vm).children[0];
    assert.equal(copy.children[0].geometry,vm.guns[name].children[0].geometry);
    assert.ok(!copy.children.some(c=>c.material?.isMeshBasicMaterial));
    if(name==='pistol') assert.ok(copy.children.some(c=>c!==slide && c.geometry===slide.geometry));
  }
});

test('all boulders fit their server cylinders and keep the standable summit',()=>{
  const stones=MAP.circles.filter(c=>c.k==='rock');
  for(const [i,c] of stones.entries()){
    const g=coverStone(library['piedra'+i%3],c,i*2.4);
    const p=g.attributes.position;
    let top=-Infinity;
    for(let k=0;k<p.count;k++){
      assert.ok(Math.hypot(p.getX(k)-c.x,p.getZ(k)-c.z)<=c.r+.00001);
      top=Math.max(top,p.getY(k));
    }
    assert.ok(Math.abs(top-c.y1)<.00001);
    assert.equal(g.attributes.uv.count,p.count);
  }
  const world={coverMesh:new Mesh(),gardenMesh:new Mesh(),patch:[[11,11.5]]};
  fitScenery(world,library);
  assert.ok(world.coverMesh.geometry.index.count>0);
  assert.ok(world.gardenMesh.geometry.index.count>0);
});

test('wardrobe choices produce distinct shapes or dyes on both player tiers', async () => {
  for (const sculpted of [false,true]) {
    const cast=await loadCast(read,true,sculpted ? library : undefined);
    for (const shape of [cast.player.near,cast.player.far]) {
      assert.ok(shape.attributes.dye.array.includes(3),'boots have a dye channel');
    }
    disposeCast(cast);
    function signature(look) {
      const hash=createHash('sha256');
      for (const part of outfitGeoms(look,[1,0,0],true,sculpted)) {
        for (const attr of ['position','color','normal']) {
          const values=part.attributes[attr].array;
          assert.ok(values.every(Number.isFinite));
          hash.update(values);
        }
        part.dispose();
      }
      return hash.digest('hex');
    }
    for (const [i,key] of LOOK_KEYS.entries()) {
      const variants=key==='hatColor' ? LOOK.sombrero : key==='cuelloColor' ? LOOK.cuello : [null];
      for (const j of variants.keys()) {
        const marks=LOOK[key].map((_,v)=>{
          if (key==='botas') return LOOK_SWATCH.botas[v].join(',');
          const look=DEFAULT_LOOK.slice();
          if (key==='hatColor') look[1]=j;
          if (key==='cuelloColor') look[4]=j;
          look[i]=v;
          return signature(look);
        });
        assert.equal(new Set(marks).size,marks.length,key+' variant '+j);
      }
    }
  }
});
