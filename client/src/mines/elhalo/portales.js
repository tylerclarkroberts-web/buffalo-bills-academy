import * as T from 'three';
import { finish } from './townSurfaces.js';
import { OPENINGS, terrain, OUTSIDE_STAIR, NORTH_BALCONY } from '../../../../server/elhalo/map.js';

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

// Recessed pine panels with cross braces, iron corners and a painted
// chevron on each exposed face. Each column is one solid in the map.
export function cargoStack(b,box,parts,paint) {
  const {x0,x1,z0,z1,count}=b, x=(x0+x1)/2, z=(z0+z1)/2;
  const wood=[.42,.176,.057], pine=[.71,.371,.13], iron=[.08,.077,.068];
  const color=b.b==='norte' ? [.018,.45,.49] : b.b==='sur' ? [.76,.054,.124] : [.05,.19,.42];
  const rise=(b.y1-b.y0-.2)/count;
  for(let i=0;i<count;i++){
    const top=b.y1-i*rise, bottom=top-rise, y=(top+bottom)/2;
    box(x0+.045,x1-.045,bottom-(i === count-1 ? .2 : 0),top-.03,z0+.045,z1-.045,wood,finish.boards);
    for(const h of [bottom,top-.126]) box(x0+.012,x1-.012,h,h+.123,z0+.012,z1-.012,pine,finish.beam);
    for(const a of [x0,x1-.137]) for(const c of [z0,z1-.137]){
      box(a,a+.137,bottom,top,c,c+.137,pine,finish.boards);
      for(const h of [bottom+.045,top-.228]) box(a-.014,a+.151,h,h+.18,c-.014,c+.151,iron,finish.enamel);
    }
    for(const s of [-1,1]) {
      const a=x+s*.61;
      box(a-.07,a+.07,top-.025,top+.006,z0,z1,color,finish.enamel);
    }
    for(let side=0;side<4;side++) {
      const turn=side*Math.PI/2, width=(side%2?z1-z0:x1-x0)-.28, depth=(side%2?x1-x0:z1-z0)/2;
      const beam=(u,v,d,w,h,t,angle,c)=>{
        const g=new T.BoxGeometry(w,h,t).rotateZ(angle).translate(u,v,depth+d);
        const piece=paint(g.rotateY(turn).translate(x,y,z),c);
        piece.userData.finish=finish.beam;
        parts.push(piece);
      };
      for(const s of [-1,1]) {
        beam(0,0,-.018,.122,Math.hypot(width,rise-.25),.07,s*Math.atan2(width,rise-.25),pine);
        beam(s*width*.45,0,-.012,.094,rise-.25,.085,0,iron);
      }
      beam(0,0,.025,.56,.39,.045,0,color);
      for(const s of [-1,1]) beam(s*.085,0,.051,.234,.063,.014,-s*.62,[1,.88,.56]);
    }
  }
}

export function sidePorch(y,F,box,cyl,parts,paint) {
  const N=NORTH_BALCONY, A=OUTSIDE_STAIR;
  const white=[1,.94,.85], teal=[.025,.31,.34], ochre=[.93,.49,.13];
  box(N.x0,N.x1,F-.18,F-.02,N.z0-.053,N.z0,teal);
  box(N.x0,N.x1,F-.074,F-.034,N.z0-.066,N.z0,ochre);
  for(const x of [-20.7,-17.25,-13.4,-8.7,-6.75]){
    const z=N.z0+.32;
    cyl(x,z,.186,.15,y-.27,F-.18,white);
    box(x-.267,x+.267,F-.42,F-.18,z-.267,z+.267,white);
    for(const h of [y+.1,F-.57]){
      cyl(x,z,.234,.234,h,h+.082,teal);
      cyl(x,z,.219,.219,h+.082,h+.14,ochre);
    }
  }
  const run=(A.z1-A.z0)/A.n, rise=(F-y)/A.n;
  for(let i=0;i<A.n;i++){
    const z=A.z0+i*run, h=y+i*rise;
    box(A.x0,A.x1,h+.03,h+rise-.09,z-.018,z,teal,finish.enamel);
    for(let j=-4;j<=4;j++) parts.push(paint(new T.BoxGeometry(.108,.108,.024)
      .rotateZ(Math.PI/4).translate((A.x0+A.x1)/2+j*.219,h+.15,z-.026),j%2 ? white : ochre));
  }
  for(const x of [A.x0+.06,A.x1-.06]) {
    const len=A.z1-A.z0;
    for(let i=0;i<A.n;i++){
      const h=y+(i+1)*rise;
      cyl(x,A.z0+(i+.5)*run,.062,.055,h,h+.79,white,8);
    }
    parts.push(paint(new T.BoxGeometry(.142,.131,Math.hypot(len,F-y))
      .rotateX(-Math.atan2(F-y,len)).translate(x,(y+F+rise)/2+.78,(A.z0+A.z1)/2),white));
    cyl(x,A.z0,.093,.093,y-.05,y+.99,teal);
    cyl(x,A.z0,.15,.12,y+.99,y+1.11,ochre);
  }
}
