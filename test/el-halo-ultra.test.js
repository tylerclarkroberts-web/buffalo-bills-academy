import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { WebGLCoordinateSystem, Group, ShaderLib, Scene, PerspectiveCamera, Mesh, MeshBasicMaterial } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { physicalKit, reflections } from '../client/src/mines/elhalo/ultra.js';
import { loadCast, disposeCast } from '../client/src/mines/elhalo/cast.js';
import { makeJeep, makeTruck, makeViewModels } from '../client/src/mines/elhalo/models.js';
import { vehicleFinish } from '../client/src/mines/elhalo/combatArt.js';

test('Ultra keeps the original muzzle anchors and updates the physical magazine display', () => {
  const vm=makeViewModels({ultra:true,detailed:true});
  const high=makeViewModels({detailed:true});
  assert.deepEqual(vm.muzzle,high.muzzle);
  const guns=new Group();
  guns.add(...Object.values(vm.guns));
  physicalKit(guns,{uniforms:{}},'gear');
  const metal=vm.rifle.children[0].material;
  assert.ok(metal.isMeshStandardMaterial);
  assert.equal(metal,vm.parts.pistol.slide.material);
  const s={...ShaderLib.standard, uniforms:{}};
  metal.onBeforeCompile(s);
  assert.equal(s.uniforms.shieldPulse,vm.shield);
  assert.match(s.fragmentShader,/texture2D\(uSteel/);
  const bars=vm.rifle.children.filter(m=>m.material?.isMeshBasicMaterial);
  assert.equal(bars.length,14);
  vm.rounds(88);
  assert.ok(bars.every(b=>b.visible));
  vm.rounds(1);
  assert.equal(bars.filter(b=>b.visible).length,8);
  assert.ok(bars[0].material.color.r>bars[0].material.color.b);
});

test('Ultra hub bolts animate with their axles and still take combat damage', () => {
  for(const build of [makeTruck,makeJeep]){
    const {root}=build(true,true);
    const scorch=vehicleFinish(root);
    physicalKit(root,{uniforms:{}},'vehicle');
    const body=root.children[0], shader={...ShaderLib.standard, uniforms:{}};
    assert.deepEqual(new Set(body.geometry.attributes.wheel.array),new Set([0,1,2,3,4]));
    body.material.onBeforeCompile(shader);
    assert.ok(shader.uniforms.steer);
    assert.ok(shader.uniforms.dent);
    scorch.clear();
  }
});

test('extra suit plates keep the exported skeleton, pigments and distant silhouette', async () => {
  const read=async url=>{
    const bytes=await readFile(new URL(url));
    return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  };
  const a=await loadCast(read), b=await loadCast(read,true);
  assert.deepEqual(b.player.joints,a.player.joints);
  assert.equal(b.player.far.drawRange.count,a.player.far.drawRange.count);
  assert.ok(b.player.near.index.count>a.player.near.index.count);
  const {position,dye,skinIndex}=b.player.near.attributes;
  assert.equal(position.count,dye.count);
  assert.equal(position.count,skinIndex.count);
  disposeCast(a);
  disposeCast(b);
});

test('river mirror restores visibility, shadow updates and target on an interrupted draw', () => {
  const water=new Mesh(undefined,new MeshBasicMaterial());
  const renderer={coordinateSystem:WebGLCoordinateSystem,shadowMap:{autoUpdate:true},autoClear:false,getRenderTarget:()=>null,
    setRenderTarget(t){this.target=t;},getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    xr:{enabled:false},render(){throw Error('interrupted');}};
  const mirror=reflections(renderer,new Scene(),water,new Scene(),new Scene());
  assert.throws(()=>mirror.update(new PerspectiveCamera(),0,false),/interrupted/);
  assert.equal(water.visible,true);
  assert.equal(renderer.shadowMap.autoUpdate,true);
  assert.equal(renderer.autoClear,false);
  assert.equal(renderer.target,null);
  mirror.dispose();
});
