import * as THREE from 'three';
import { BLAST_DOORS } from '../../../../server/elhalo/map.js';
import { ARSENAL } from './armory.js';

// The whole leaf sinks into a floor pocket. One moving, double-faced mesh per
// entrance, with hardware baked under the same lights as the concrete surround.
export function buildBlastDoors(scene,map,{paint,interior,sign},reduceMotion) {
  const {concrete,steel,dark,olive,brass,cool,amber}=ARSENAL;
  const warning=[.74,.406,.05], white=[.64,.65,.53];
  const doors=BLAST_DOORS.map(d=>{
    const root=new THREE.Group(), w=d.hw, h=d.height;
    root.position.set(d.x,d.floor,d.z);
    if(!d.south) root.rotation.y=Math.PI/2;
    scene.add(root);
    const frame=[], leaf=[], notices=[];
    const box=(list,x,y,z,a,b,c,tint,angle=0)=>{
      const g=new THREE.BoxGeometry(a,b,c,Math.ceil(a*1.4),Math.ceil(b*1.4),1);
      list.push(paint(g.rotateZ(angle).translate(x,y,z),tint));
    };
    const disk=(x,y,z,r,len,tint)=>leaf.push(paint(new THREE.CylinderGeometry(r,r,len,16)
      .rotateX(Math.PI/2).translate(x,y,z),tint));
    const central=d.id==='central', paintColor=central?[.035,.201,.195]:olive;
    const mine=d.id==='mine';
    if(!central) {
      for(const side of [-1,1]) {
        box(frame,side*(w+.24),h/2,0,.48,h+.5,.72,concrete);
        box(frame,side*(w+.08),h/2,0,.2,h+.15,.86,steel);
      }
      if(mine) {
        // Return each jamb into the angled concrete cut. The valley
        // wall starts farther from the door than its opposite.
        for(const side of [-1,1]) {
          box(frame,side*2.48,h/2,0,1.96,h+.46,.34,steel);
          const reach=side>0 ? .42 : 1.35;
          box(frame,side*(w+.21),h/2,reach/2,.38,h+.48,reach,concrete);
        }
        box(frame,0,h+.16,0,w*2+.96,.33,.64,steel);
      } else box(frame,0,h+.34,0,w*2+1.14,.69,.87,steel);
      for(const side of [-1,1]) {
        const text=sign([d.label],mine?1.48:w*2+.45,mine?.31:.47,{bg:mine?'#8d2b15':'#19211a',fg:'#ede5bd',font:'bold 32px monospace'});
        text.position.set(0,mine?h-.63:h+.345,side*(mine?.242:.45));
        if(side<0) text.rotation.y=Math.PI;
        if(mine) notices.push(text); else root.add(text);
      }
    }
    if(d.south) {
      // Two narrow armoured observation windows, with a solid collider across the glass.
      const glass=new THREE.MeshBasicMaterial({color:0x7bced5,transparent:true,opacity:.24,depthWrite:false});
      for(const side of [-1,1]) {
        const x=3.32*side;
        box(frame,x,.44,0,3.66,1.74,.59,concrete);
        box(frame,x,3.08,0,3.66,2.38,.59,concrete);
        box(frame,4.83*side,1.6,0,.69,.64,.59,concrete);
        box(frame,2.1*side,1.6,0,.42,.64,.61,steel);
        for(const y of [1.31,1.89]) box(frame,x,y,0,2.48,.105,.83,dark);
        for(const u of [-1,0,1]) box(frame,x+u*1.1,1.6,0,.085,.52,.48,steel);
        const pane=new THREE.Mesh(new THREE.BoxGeometry(2.23,.52,.04),glass);
        pane.position.set(x,1.6,0);root.add(pane);
      }
    }
    // Recessed rails and a pair of pressure locks.
    // The mine doorway follows the grade of the ramp, so leave the sill flush.
    if(!mine) box(frame,0,-.1,0,2*w+.16,.21,.94,steel);
    box(leaf,0,h/2,0,w*2,h,.24,dark);
    for(const face of [-1,1]) {
      const panel=(x,y,z,a,b,c,tint,angle)=>box(leaf,x,y,face*z,a,b,c,tint,angle);
      panel(0,h/2,.134,w*2-.14,h-.14,.05,steel);
      for(const side of [-1,1]) {
        panel(side*w*.46,h/2,.171,w*.81,h-.81,.035,paintColor);
        panel(side*(w-.18),h/2,.197,.135,h-.51,.08,dark);
        for(let j=0;j<=6;j++) disk(side*(w-.18),.37+j*(h-.74)/6,face*.245,.039,.03,brass);
        for(const dy of [-.39,.39]) {
          panel(side*w*.55,h/2+dy,.204,w*.66,.13,.04,steel,side*dy);
          panel(side*(w-.13),h/2+dy,.24,.24,.17,.11,brass);
        }
      }
      for(const y of [.24,h-.24]) {
        panel(0,y,.185,2*w-.33,.23,.045,dark);
        for(let x=-w+.37;x<w-.26;x+=.256) panel(x,y,.212,.126,.23,.015,warning,-.48);
      }
      disk(0,h/2,face*.218,.373,.085,dark);
      disk(0,h/2,face*.271,.292,.064,steel);
      leaf.push(paint(new THREE.TorusGeometry(.303,.036,7,24).translate(0,h/2,face*.32),warning));
      for(let j=0;j<3;j++) panel(0,h/2,.323,.59,.039,.037,brass,j*Math.PI/3);
      disk(0,h/2,face*.348,.085,.06,white);
      for(const x of [-.26,0,.26]) panel(x,h-.55,.205,.135,.054,.03,[2.4,.15,.045]);
    }
    const lights=[-1,1].map(s=>({p:new THREE.Vector3(0,h*.65,s*2.4),r:8,k:3,tint:central?cool:amber}));
    const slab=interior(leaf,lights,map);
    root.add(interior(frame,lights,map),slab);
    if(mine) slab.add(...notices);
    return {slab,bit:d.bit,h,progress:null};
  });
  return (mask,dt)=>{
    for(const door of doors) {
      const target=mask & door.bit ? 1 : 0;
      if(door.progress===target) continue;
      const t=door.progress=reduceMotion || door.progress==null ? target :
        THREE.MathUtils.clamp(door.progress+(target?1:-1)*dt*2.6,0,1);
      door.slab.visible=t<1;
      door.slab.position.y=-(door.h+.06)*t*t*(3-2*t);
    }
  };
}
