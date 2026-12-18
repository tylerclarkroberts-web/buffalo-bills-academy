// La Misión. Everything here joins the town mesh, including the patterned
// domes. The stairs, roof opening, belfry piers and clock are map solids.
import * as T from 'three';
import { TOWER, CLOCK, OPENINGS, START_BELL, TOWER_STAIR } from '../../../../server/elhalo/map.js';
import { finish } from './townSurfaces.js';

const cantera=[.61,.215,.103], shadow=[.275,.068,.027], cream=[1,.84,.544];
const white=[1,.956,.81], ochre=[.96,.45,.045], gold=[1,.69,.13], iron=[.066,.039,.029];
const cobalt=[.022,.083,.26], aqua=[.013,.396,.428], walnut=[.218,.079,.031];
const half=Math.PI/2;

export function mission(b,y,box,cyl,parts,paint,surfaces) {
  const mid=(b.z0+b.z1)/2, front=b.x1, roof=START_BELL.deck;
  const piece=(g,c)=>parts.push(paint(g,c));
  // Local ornament coordinates are across the facade, up, and outwards.
  const face=(x,h,z,angle=half)=>(g,d,c)=>piece(g.rotateY(angle)
    .translate(x+d*Math.sin(angle),h,z+d*Math.cos(angle)),c);
  const relief=(points,depth)=>new T.ExtrudeGeometry(
    new T.Shape(points.map(([u,v])=>new T.Vector2(u,v))),{depth,bevelEnabled:false});
  function cross(x,h,z,size,c) {
    const r=size*.059;
    box(x-r,x+r,h,h+size,z-r,z+r,c);
    box(x-r*1.07,x+r*1.07,h+size*.61,h+size*.73,z-size*.32,z+size*.32,c);
    for(const [v,u] of [[1,0],[.67,.32],[.67,-.32]]) cyl(x,z+size*u,r*1.33,r*1.33,h+size*v-r,h+size*v+r,gold,8);
  }
  function column(x,z,h,H,r) {
    cyl(x,z,r,r*.87,h,H,cream,12);
    for(const [v,w,t,c] of [[h,1.34,.29,cantera],[h+.29,1.21,.11,white],[h+.4,1.08,.09,ochre],
      [H-.4,1.04,.09,cantera],[H-.31,1.25,.15,white],[H-.16,1.42,.16,cantera]])
      cyl(x,z,r*w,r*w,v,v+t,c,12);
  }
  function rosette(x,h,z,r) {
    const draw=face(x,h,z);
    draw(new T.CylinderGeometry(r*1.23,r*1.23,.17,32).rotateX(half),.058,cantera);
    draw(new T.CircleGeometry(r,32),.15,cobalt);
    draw(new T.TorusGeometry(r,.08*r,6,36),.167,cream);
    for(let i=0;i<12;i++) {
      const a=i*Math.PI/6;
      draw(new T.CircleGeometry(1,10).scale(.33*r,.109*r,1).translate(.55*r,0,0).rotateZ(a),.16,i%2?gold:aqua);
      draw(new T.RingGeometry(r*1.09,r*1.195,3,1,a+.025,Math.PI/6-.05),.157,white);
    }
    draw(new T.CircleGeometry(.224*r,12),.171,gold);
    draw(new T.CircleGeometry(.117*r,12),.177,white);
  }

  // Swept shoulders, a raised curved coping and two scrolls either side
  // of the rose. The main cross is visible above the skyline from the creek.
  const shoulder=[[0,3.25],[.65,3.19],[1.21,3.01],[1.7,2.7],[2.11,2.19],[2.52,1.85],
    [3,1.72],[3.58,1.74],[4.03,1.58],[4.46,1.16],[4.92,.86],[5.28,.77],[6,.77]];
  const curve=[...shoulder.slice(1).reverse().map(([u,v])=>[-u,v]),...shoulder];
  const top=face(front,roof,mid);
  // The tiles end at deck height and the tower piers start at ±6 m.
  // Meet those edges exactly so the gable never redraws their front faces.
  top(relief([[-6,0],...curve,[6,0]],.5),-.5,white);
  // A single projecting stone course conceals the exposed tile ends.
  box(front-.04,front+.075,roof-.148,roof+.013,mid-6,mid+6,cantera);
  for(const [v,t,d,c] of [[-.25,.19,.09,cantera],[-.06,.13,.2,cream],[.07,.095,.24,shadow]]) {
    const strip=[...curve.map(([u,h])=>[u,h+v]),...curve.slice().reverse().map(([u,h])=>[u,h+v+t])];
    top(relief(strip,.5+2*d),-.5-d,c);
  }
  cross(front-.21,roof+3.32,mid,1.67,iron);
  rosette(front,roof+.49,mid,1.28);
  for(const s of [-1,1]) {
    const z=mid+s*3.42;
    const scroll=face(front,roof+1.038,z);
    scroll(new T.TorusGeometry(.424,.103,6,18),.08,cantera);
    scroll(new T.CircleGeometry(.255,16),.109,ochre);
    for(const u of [2.64,5.72]) {
      const a=mid+s*u;
      column(front+.12,a,y,roof+.14,.29);
      box(front-.32,front+.5,roof+.14,roof+.43,a-.39,a+.39,cream);
      cyl(front+.09,a,.236,.168,roof+.43,roof+.81,cantera);
      piece(new T.SphereGeometry(.222,10,6).translate(front+.09,roof+.89,a),gold);
    }
    for(const u of [6.27,10.03]) column(front+.069,mid+s*u,y,roof,.23);
    for(const u of [2.65,6.28]) box(front,front+.47,y+4.78,y+4.93,mid+s*u-.07,mid+s*u+.07,iron);
    // Blind arched niches beside the portal.
    const niche=face(front,y+3.06,mid+s*4.12);
    niche(new T.CircleGeometry(.729,18,0,Math.PI),.033,shadow);
    niche(new T.PlaneGeometry(1.46,1.56).translate(0,-.78,0),.034,shadow);
    niche(new T.RingGeometry(.73,.916,18,1,0,Math.PI),.051,cantera);
    for(const sign of [-1,1]) niche(new T.BoxGeometry(.18,1.56,.14).translate(sign*.822,-.78,0),.04,cantera);
    niche(new T.BoxGeometry(2,.15,.36).translate(0,-1.56,0),.13,cream);
    cross(front+.118,y+1.72,mid+s*4.12,1.57,gold);
  }
  // Framed doorways and clear windows. The fanlights start above the
  // actual lintels, so no part of the arch obstructs an open shot.
  for(const o of OPENINGS.filter(o=>o.b==='mision')) {
    const r=o.w/2, h=o.y1, x=o.x+o.nx*b.wall/2, z=o.z+o.nz*b.wall/2;
    const draw=face(x,h,z,Math.atan2(o.nx,o.nz)), main=o.door && o.side==='e';
    draw(new T.CircleGeometry(r,24,0,Math.PI),.035,cobalt);
    for(let i=0;i<13;i++){
      const a=i*Math.PI/13;
      draw(new T.RingGeometry(r,r+(i===6 ? .39 : .26),3,1,a,.238),.129,i%2?cream:cantera);
      draw(new T.RingGeometry(.12,r,2,1,a,.032),.061,gold);
    }
    draw(new T.CircleGeometry(.18,12,0,Math.PI),.082,gold);
    const height=h-o.y0;
    for(const s of [-1,1]){
      draw(new T.BoxGeometry(.24,height-.015,.18).translate(s*(r+.105),-height/2-.002,0),.083,cantera);
      draw(new T.BoxGeometry(.37,.14,.31).translate(s*(r+.12),-.07,0),.107,cream);
    }
    if(!o.door) draw(new T.BoxGeometry(o.w+.69,.16,.34).translate(0,-height-.06,0),.116,cream);
    if(main) draw(new T.BoxGeometry(3.6,.18,.34),.14,cantera);
  }

  // Stepped buttresses frame the side portal and break up the long walls.
  for (const x of [b.x0+.36,-18.25,-13.92,front-.34]) {
    for (const side of [-1,1]) {
      const z=side<0?b.z0:b.z1;
      for (const [lo,hi,w,d,c] of [[0,1,.42,.51,cantera],[1,1.15,.45,.53,cream],[1.15,5.27,.302,.36,cream],[5.27,5.55,.39,.44,cantera]])
        box(x-w,x+w,y+lo,y+hi,z-d,z+d,c,finish.stucco);
    }
  }
  for (const z of [-34.91,-30.05,-23.65,-14.96]) {
    box(b.x0-.29,b.x0+.02,y,roof-.7,z-.27,z+.27,cream);
    for (const v of [.17,4.86,5.22]) box(b.x0-.36,b.x0,y+v,y+v+.164,z-.331,z+.331,cantera);
  }
  // Projecting courses tie both towers to the nave. Keep the west roof lip
  // shallow enough to clear on a jump off the last packing case.
  for(const [h,d,t,c] of [[roof-.73,.104,.17,cantera],[roof-.56,.19,.24,cream],[roof-.32,.28,.1,shadow]]) {
    for(const z of [b.z0,b.z1]) box(b.x0-d,front+d,h,h+t,z-d,z+d,c);
    box(b.x0-d,b.x0,h,h+t,b.z0,b.z1,c);
    for(const s of [-1,1]) box(front,front+d,h,h+t,mid+s*6.38-3.78,mid+s*6.38+3.78,c);
  }
  for(const t of [TOWER,CLOCK]){
    const x=(t.x0+t.x1)/2, z=(t.z0+t.z1)/2;
    const cap=roof+4.6;
    for(const [h,d,c] of [[roof+4.02,.135,cantera],[cap-.26,.31,cream],[cap-.08,.375,shadow]]){
      box(t.x0-d,t.x1+d,h,h+.14,t.z0-d,t.z1+d,c);
    }
    for(const a of [t.x0+.28,t.x1-.28]) for(const u of [t.z0+.28,t.z1-.28]){
      for(const h of [roof+.04,roof+2.3,roof+3.83])
        box(a-.36,a+.36,h,h+.192,u-.36,u+.36,cantera);
      cyl(a,u,.203,.103,cap,cap+.59,cream,8);
      piece(new T.SphereGeometry(.139,8,5).translate(a,cap+.62,u),gold);
    }
    for(let i=0;i<4;i++){
      const a=i*half, arch=face(x,roof+2.45,z,a);
      if(t===TOWER) {
        // The space between the masonry arch and the flat canopy.
        const rim=Array.from({length:25},(_,j)=>[1.65*Math.cos(j*Math.PI/24),1.65*Math.sin(j*Math.PI/24)]);
        arch(relief([...rim,[-1.65,1.77],[1.65,1.77]],.54),1.65,white);
        arch(new T.RingGeometry(1.64,1.84,24,1,0,Math.PI),2.209,cantera);
      } else {
        const clock=face(x,roof+2.15,z,a);
        clock(new T.CircleGeometry(1.54,32),2.217,cantera);
        clock(new T.CircleGeometry(1.33,32),2.235,cream);
        clock(new T.TorusGeometry(1.26,.054,6,32),2.256,cobalt);
        for(let j=0;j<12;j++) clock(new T.BoxGeometry(.075,j%3 ? .148 : .287,.045)
          .translate(0,1.046,0).rotateZ(j*Math.PI/6),2.266,iron);
        for(const [angle,len] of [[.96,.63],[-1.03,.87]]) clock(new T.BoxGeometry(.093,len,.07)
          .translate(0,len/2,0).rotateZ(angle),2.31,iron);
        clock(new T.CircleGeometry(.105,12),2.36,ochre);
      }
    }
    // Glazed blue and turquoise gores, raised gold ribs and a lantern.
    cyl(x,z,2.057,2.057,cap,cap+.35,cobalt,24);
    cyl(x,z,2.12,2.12,cap+.35,cap+.49,gold,24);
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8;
      piece(new T.SphereGeometry(1,4,9,a,Math.PI/8,0,half).scale(2.01,2.28,2.01).translate(x,cap+.49,z),i%2?aqua:cobalt);
      piece(new T.SphereGeometry(1,3,9,a,.036,0,half).scale(2.036,2.31,2.036).translate(x,cap+.49,z),gold);
    }
    cyl(x,z,.522,.522,cap+2.65,cap+2.82,ochre);
    cyl(x,z,.365,.301,cap+2.82,cap+3.23,cream);
    cyl(x,z,.431,.092,cap+3.23,cap+3.55,cobalt);
    cross(x,cap+3.51,z,1.23,iron);
  }
  const {x:bx,y:by,z:bz}=START_BELL;
  box(bx-.153,bx+.153,by+.62,by+.91,TOWER.z0+.21,TOWER.z1-.21,walnut,finish.beam);
  for(const [lo,hi,r,R,c] of [[-.85,-.62,.094,.118,iron],[-.62,-.49,.827,.83,gold],[-.49,-.31,.81,.62,ochre],
    [-.31,.31,.62,.457,ochre],[.16,.234,.541,.51,gold],[.31,.48,.457,.26,gold],[.48,.66,.128,.128,iron]])
    cyl(bx,bz,r,R,by+lo,by+hi,c,18);

  // Transverse arches spring from corbels above the sightlines. The
  // aisle and painted retablo lead to the ammunition tabernacle.
  for(const x of [-20.3,-17.45,-14.65,-11.75]) {
    // On the stair side terminate against the masonry of the second
    // flight. Only the easternmost rib spans the full width of the nave.
    const north = x < TOWER.x0 ? TOWER_STAIR.bend : b.z0+b.wall;
    const south = b.z1-b.wall, center=(south+north)/2, r=(south-north)/2-.06;
    const arch=Array.from({length:33},(_,i)=>{
      const a=i*Math.PI/32;
      return [r*Math.cos(a),2.84*Math.sin(a)];
    });
    const rib=face(x,y+3.05,center);
    rib(relief([...arch,[-r,3.045],[r,3.045]],.23),-.115,cream);
    for(const s of [-1,1]) {
      const z=center+s*r;
      const edge=new T.RingGeometry(1,1.044,32,1,0,Math.PI).scale(r,2.84,1);
      face(x,y+3.05,center,s*half)(edge,.12,cantera);
      box(x-.20,x+.20,y+3.02,y+6.09,z-.08,z+.08,cantera);
      box(x-.32,x+.32,y+2.92,y+3.1,z-.252,z+.252,cream);
      cyl(x,z,.094,.267,y+2.72,y+2.92,ochre);
    }
  }
  for(const s of [-1,1]){
    const z=mid+s*3.06;
    box(b.x0+.45,b.x0+.52,y+.89,y+3.59,z-.82,z+.82,cantera);
    box(b.x0+.52,b.x0+.55,y+1.07,y+3.43,z-.66,z+.66,cobalt);
    rosette(b.x0+.55,y+2.33,z,.48);
  }
  box(b.x0+1.7,front-.46,y+.031,y+.044,mid-1.35,mid+1.35,[.391,.019,.038]);
  for(const s of [-1,1]){
    const z=mid+s*1.21;
    box(b.x0+1.7,front-.46,y+.044,y+.05,z-.052,z+.052,ochre);
    for(const x of [-19.65,-18,-14.12,-12.47]){
      const u=mid+s*3.24;
      box(x-.22,x+.22,y+.36,y+.45,u-1.26,u+1.26,walnut,finish.beam);
      for(const end of [u-1.18,u+1.18]) box(x-.21,x+.21,y,y+.52,end-.083,end+.083,cantera);
    }
  }
  const ax=b.buy.x, az=b.buy.z;
  box(ax-.33,ax-.23,y+.08,y+4.64,az-1.71,az+1.71,walnut,finish.boards);
  for(const s of [-1,1]) column(ax-.14,az+s*1.52,y,y+4.65,.181);
  for(const h of [.12,4.4,4.71]) box(ax-.34,ax+.08,y+h,y+h+.117,az-1.85,az+1.85,gold);
  cross(ax-.07,y+2.06,az,2.07,gold);
  box(ax-.13,ax+1,y+.04,y+1,az-1.39,az+1.39,walnut,finish.boards);
  box(ax-.15,ax+1.03,y+1,y+1.05,az-1.45,az+1.45,[.75,.057,.047],finish.enamel);
  for(const s of [-1,1]){
    for(const v of [.18,.82]) box(ax+1,ax+1.04,y+v,y+v+.049,az+s*.7-.56,az+s*.7+.56,gold);
    for(const dz of [-.215,.215]){
      const z=az+s*1.005+dz;
      cyl(ax+.4,z,.105,.069,y+1.05,y+1.11,gold);
      cyl(ax+.4,z,.052,.05,y+1.11,y+1.34,white);
      if(!surfaces) cyl(ax+.4,z,.033,.002,y+1.34,y+1.44,[4,1.73,.15],7);
    }
  }
}
