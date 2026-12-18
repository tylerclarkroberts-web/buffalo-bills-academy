import * as T from 'three';
import { OPENINGS, terrain } from '../../../../server/elhalo/map.js';

// The six front sconces share their locations with the night lighting pass.
export const porchLights=OPENINGS.filter(o=>o.door && (
  (o.b==='michoacana' && o.side==='w') || o.side==='e'
)).flatMap(o=>[-1,1].map(side=>{
  const x=o.x+.59*o.nx,z=o.z+side*(o.w/2+(o.b==='michoacana' ? .26 : .49));
  return [x,o.y0+1.86-terrain(x,z),z];
}));

export function portales(parts,paint) {
  const dark=[.041,.028,.021], brass=[.59,.254,.046], ivory=[.82,.684,.465];
  for(const [i,[x,h,z]] of porchLights.entries()) {
    const y=h+terrain(x,z), normal=i===2 || i===3 ? -1 : 1;
    function add(g,u,v,w,color) {
      parts.push(paint(g.translate(x+normal*u,y+v,z+w),color));
    }
    add(new T.BoxGeometry(.074,.47,.146),-.33,.108,0,dark);
    add(new T.BoxGeometry(.44,.044,.052),-.16,.313,0,dark);
    add(new T.TorusGeometry(.116,.013,5,20),-.187,.19,0,brass);
    add(new T.CylinderGeometry(.036,.196,.136,8),0,.226,0,dark);
    add(new T.CylinderGeometry(.166,.161,.036,8),0,.151,0,brass);
    add(new T.CylinderGeometry(.16,.078,.085,8),0,-.186,0,dark);
    add(new T.SphereGeometry(.042,8,6),0,-.245,0,brass);
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4;
      add(new T.CylinderGeometry(.011,.01,.31,5),.122*Math.cos(a),0,.122*Math.sin(a),dark);
    }
  }
  // Turned scroll brackets between the mansion posts and balcony soffit.
  for(const [z,sign] of [[23,1],[25.6,-1],[25.6,1],[30.4,-1],[30.4,1],[33,-1]]) {
    const at=(u,v)=>new T.Vector3(-7.44,3.02-v,z+sign*u);
    const curve=new T.CatmullRomCurve3([at(.12,.93),at(.29,.48),at(.53,.245),at(.98,.12)]);
    parts.push(paint(new T.TubeGeometry(curve,18,.051,8),ivory));
    for(const [u,v,r] of [[.27,.235,.131],[.56,.109,.064],[.145,.528,.064]]){
      parts.push(paint(new T.TorusGeometry(r,.019,6,16).rotateY(Math.PI/2).translate(...at(u,v).toArray()),brass));
    }
  }
}
