import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAP, terrain } from '../../../../server/elhalo/map.js';

// Keep the detailed mesh library independent of the gameplay rig and the
// initial render. A failed request leaves the complete procedural kit in place.
export async function loadSierra(load=url=>new GLTFLoader().loadAsync(url)) {
  const {scene}=await load(new URL('./assets/sierra.glb',import.meta.url).href);
  const library={};
  for(const node of scene.children) {
    const g=node.geometry, paint=g.attributes.color;
    const colors=new Float32Array(paint.count*3);
    const dyes=new Uint8Array(paint.count);
    for(let i=0;i<paint.count;i++){
      colors.set([paint.getX(i),paint.getY(i),paint.getZ(i)],3*i);
      dyes[i]=Math.round(paint.getW(i)*255);
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    if(['casco','muslo','greba'].includes(node.name)) g.setAttribute('dye',new T.BufferAttribute(dyes,1));
    library[node.name]=g;
    node.material.dispose();
  }
  for (const key of ['casco','muslo','greba','carabina','optica','corredera','maguey','barro','piedra0','piedra1','piedra2']) {
    if (!library[key]?.index) throw new Error('Missing Sierra mesh '+key);
  }
  return library;
}

export function fitArms(vm,art) {
  for(const [node,part] of [[vm.rifle.children[0],art.carabina],
    [vm.guns.rafaga.children[0],art.optica],[vm.parts.pistol.slide,art.corredera]]){
    const original=node.geometry, trim=part.toNonIndexed();
    node.geometry=mergeGeometries([original,trim]);
    original.dispose();
    trim.dispose();
  }
}

// Each sculpt uses a unit footprint, summit at 1 and buried foot. Rotate
// before placement and regenerate world-space UVs for the sediment shader.
export function coverStone(source,c,angle) {
  const g=source.clone(), y=c.y0+.5;
  g.rotateY(angle).scale(c.r,c.y1-y,c.r).translate(c.x,y,c.z);
  const p=g.attributes.position, uv=new Float32Array(2*p.count);
  for(let i=0;i<p.count;i++){
    uv[i*2]=(p.getX(i)+p.getZ(i)*.6)/3.5;
    uv[i*2+1]=p.getY(i)/3.5;
  }
  g.setAttribute('uv',new T.BufferAttribute(uv,2));
  return g;
}

export function fitScenery(world,art) {
  const rocks=MAP.circles.filter(c=>c.k==='rock').map((c,i)=>
    coverStone(art['piedra'+i%3],c,i*2.4));
  const garden=[];
  function place(source,x,z,scale,angle){
    const g=source.clone().rotateY(angle).scale(scale,scale,scale).translate(x,terrain(x,z)-.021,z);
    garden.push(g);
  }
  for(const [i,[x,z]] of world.patch.entries()){
    place(art.maguey,x,z,.84+.19*Math.sin(i*5),i*2.4);
  }
  for(const [i,p] of MAP.plants.filter(p=>p.k==='shrub').entries()){
    place(art.maguey,p.x,p.z,.45+.13*Math.cos(i),i*2.4);
  }
  // Nest the jars against adobe walls away from the doors.
  for(const [x,z] of [[-9.48,-19.15],[8.53,6.69],[-7.54,24.17]]){
    place(art.barro,x,z,1.19,.41);
    place(art.barro,x+.16,z+.52,.79,-.65);
  }
  for(const [mesh,parts] of [[world.coverMesh,rocks],[world.gardenMesh,garden]]){
    const batch=mergeGeometries(parts);
    mesh.geometry.dispose();
    mesh.geometry=batch;
    parts.forEach(g=>g.dispose());
  }
}
