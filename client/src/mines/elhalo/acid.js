import * as T from 'three';
import { groundAt, rng, wallDist } from '../../../../server/elhalo/map.js';

// Paint one irregular pool with satellite drops. The mesh follows the floor
// underneath it, clipping away water, ledges and the far side of walls.
export function makeAcidPool(id, x, y, z, radius, waterAt) {
  const random = rng(id);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.translate(128,128);
  const drop = (dx,dz,r) => {
    ctx.beginPath();
    ctx.arc(dx,dz,r,0,2*Math.PI);
    ctx.fill();
  };
  const gradient = ctx.createRadialGradient(0,0,5,0,0,106);
  gradient.addColorStop(0,'#b5ff15');
  gradient.addColorStop(.58,'#56cf09');
  gradient.addColorStop(1,'#268105');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  for (let i=0; i<128; i++) {
    const a = i*Math.PI/64;
    const r = 81+10*Math.sin(a*7)+7*Math.sin(a*13)+random()**5*25;
    ctx.lineTo(r*Math.cos(a),r*Math.sin(a));
  }
  ctx.closePath();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#cbff38';
  ctx.stroke();
  ctx.fill();
  for (let i=0; i<96; i++) {
    const a = random()*Math.PI*2, d = random()*120;
    const dx = Math.cos(a)*d, dz = Math.sin(a)*d, r = 1+random()**2*7;
    ctx.fillStyle = d>80 ? '#8cff08' : '#349600';
    drop(dx,dz,r);
    ctx.fillStyle = '#e0ff64';
    drop(dx-r*.28,dz-r*.35,r*.34);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const span = radius*2.5;
  const geometry = new T.PlaneGeometry(span,span,20,20).rotateX(-Math.PI/2);
  const v = geometry.attributes.position, visible = [];
  for (let i=0; i<v.count; i++) {
    const dx = v.getX(i), dz = v.getZ(i), dist = Math.hypot(dx,dz);
    const h = groundAt(x+dx,z+dz,y);
    visible.push(Math.abs(h-y)<.68 && h>(waterAt(x+dx,z+dz) ?? -Infinity) &&
      (!dist || wallDist({x,y:y+.28,z},{x:dx/dist,y:0,z:dz/dist},dist,true)>=dist));
    v.setY(i,h-y+.052);
  }
  const indices = geometry.index.array, kept = [];
  for (let i=0; i<indices.length; i+=3) {
    const a=indices[i], b=indices[i+1], c=indices[i+2];
    if (visible[a] && visible[b] && visible[c]) kept.push(a,b,c);
  }
  geometry.setIndex(kept);
  const mesh = new T.Mesh(geometry,new T.MeshBasicMaterial({
    map:texture, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2,
  }));
  mesh.position.set(x,y,z);
  mesh.renderOrder = 2;
  return mesh;
}
