import * as T from 'three';
import { PLANT, PLANT_ROOMS, MACHINES } from '../../../../server/elhalo/map.js';

// La Central. Build the lining and stair treads around the same segments
// the server walks. Lamps bake into the concrete, including on phones.
export function buildPlant(map, {paint,along,interior,sign,riser}) {
  const group=new T.Group(), parts=[], lights=[], drops=[];
  group.name='La Central';
  const concrete=[.65,.62,.57], dark=[.096,.117,.132], enamel=[.054,.37,.34];
  const steel=[.365,.411,.425], ochre=[.98,.54,.043], red=[.83,.15,.048];
  const cool=[.59,.88,1], amber=[1,.62,.265];
  function box(x0,x1,y0,y1,z0,z1,c) {
    const seg=n=>Math.max(1,Math.ceil(n));
    const g=new T.BoxGeometry(x1-x0,y1-y0,z1-z0,seg(x1-x0),seg(y1-y0),seg(z1-z0));
    parts.push(paint(g.translate((x0+x1)/2,(y0+y1)/2,(z0+z1)/2),c));
  }
  function tube(x,y,z,r,h,color,axis='y'){
    const g=new T.CylinderGeometry(r,r,h,r>.25?16:8,Math.ceil(h));
    if(axis==='z') g.rotateX(Math.PI/2);
    if(axis==='x') g.rotateZ(Math.PI/2);
    parts.push(paint(g.translate(x,y,z),color));
  }
  function light(x,y,z,warm=false,power=3.8,r=8) {
    lights.push({p:new T.Vector3(x,y-.29,z),r,k:power*.36,tint:warm?amber:cool});
    box(x-.77,x+.77,y,y+.09,z-.2,z+.2,dark);
    box(x-.7,x+.7,y-.065,y,z-.14,z+.14,warm?[3.1,1.71,.48]:[1.75,2.65,3]);
  }
  function board(text,x,y,z,angle,w=2.8) {
    const b=sign([text],w,.52,{bg:'#103635',fg:'#ffebba',font:'bold 33px monospace',px:512});
    const dx=Math.sin(angle),dz=Math.cos(angle);
    parts.push(paint(new T.BoxGeometry(w+.09,.6,.167).rotateY(angle)
      .translate(x-.032*dx,y,z-.032*dz),steel));
    b.name=text;
    b.position.set(x+dx*.064,y,z+dz*.064);
    b.rotation.y=angle;
    group.add(b);
  }
  function drip(x,y,z,h) {
    const puddle=new T.Mesh(new T.CircleGeometry(1,18),new T.MeshBasicMaterial({
      color:0x478089,transparent:true,opacity:.48,depthWrite:false}));
    puddle.rotation.x=-Math.PI/2;
    puddle.scale.set(.79,.49,1);
    puddle.position.set(x,y+.012,z);
    const ring=new T.Mesh(new T.RingGeometry(.86,1,20),new T.MeshBasicMaterial({
      color:0x9bcbd2,transparent:true,depthWrite:false}));
    ring.rotation.x=-Math.PI/2;
    ring.position.set(x,y+.021,z);
    const drop=new T.Mesh(new T.SphereGeometry(.029,6,5),new T.MeshBasicMaterial({color:0x9aeafb}));
    drop.scale.y=1.9;
    group.add(puddle,ring,drop);
    drop.visible=ring.visible=false;
    drops.push({x,y,z,h,drop,ring,t:.29+drops.length*.35});
  }
  // The yellow jambs and lightbox stand proud of the natural opening.
  const door=PLANT.segs[0], f=door.ay, mouth=door.az;
  for (const side of [-1,1]) {
    const z=mouth+side*1.95;
    box(44.54,45.28,f-.28,f+4.36,z-.3,z+.3,concrete);
    box(44.46,44.56,f,f+3.73,z-.17,z+.17,ochre);
    for(let j=0;j<7;j++)box(44.455,44.47,f+.17+j*.54,f+.37+j*.54,z-.17,z+.17,dark);
  }
  box(44.48,45.32,f+3.68,f+4.45,mouth-2.35,mouth+2.35,concrete);
  board('CENTRAL   •   PRESA  ↑',44.445,f+4.02,mouth,-Math.PI/2,4.19);
  light(44.9,f+3.57,mouth,true,5);
  // Every sloping bay carries a pair of pipes, handrails and spaced work lamps.
  for(const s of PLANT.segs) {
    if(s.room) continue;
    const rise=s.by-s.ay, L=Math.hypot(s.len,rise), r=s.hw;
    const start=s===door?1.46:0;
    function section(u0,u1,v0,v1,a,b,c,flat=false){
      parts.push(along(s,u0,u1,v0,v1,a,b,c,Math.ceil((v1-v0)*1.5),flat));
    }
    if(!rise) section(-r,r,start,L,-.24,0,concrete);
    else {
      const n=Math.ceil(rise/.195);
      for(let i=0;i<n;i++){
        const a=s.len*i/n,b=s.len*(i+1)/n,h=rise*(i+.5)/n;
        section(-r,r,a,b,h-.36,h,steel,true);
        section(-r,r,a-.016,a+.05,h-.048,h+.008,i%5===0 ? ochre : dark,true);
        for(const u of [-r+.18,r-.18])section(u-.035,u+.035,a+.055,b-.005,h-.011,h+.009,ochre,true);
      }
    }
    if(s.ceil) section(-r-.22,r+.22,start,L,s.ceil,s.ceil+.21,concrete);
    for(const side of [-1,1]){
      const u=side*r;
      const wallTop=s.ceil || 26.04-s.ay;
      if(s.ceil) section(u-.14,u+.14,start,L,-.32,wallTop,concrete);
      else section(u-.09,u+.09,0,s.len,-.3,wallTop,concrete,true);
      // Stop at the jamb. The old nested end caps shared a plane with
      // the concrete at the last bend and flickered on approach.
      const from=start+(s.ceil ? .26 : .55), to=L-(s.ceil ? .26 : 1.28);
      const inner=u-side*(s.ceil ? .14 : .09);
      for(const [a,b,depth,color] of [[.02,.78,.023,enamel],[.79,.86,.035,ochre],[.95,1.01,.1,steel]]){
        const edge=inner-side*depth;
        section(Math.min(u,edge),Math.max(u,edge),from,to,a,b,color);
      }
      if(!s.ceil) continue;
      for(const j of [0,1]){
        const off=u-side*.34, h=s.ceil-.42-j*.37, radius=j?.088:.153;
        const tubeSection=(a,b,rad,c)=>{
          const g=new T.CylinderGeometry(rad,rad,b-a,10,Math.ceil(b-a))
            .rotateX(Math.PI/2-Math.atan2(rise,s.len))
            .translate(off,h+rise*(a+b)/(2*L),s.len*(a+b)/(2*L))
            .rotateY(Math.atan2(s.tx,s.tz)).translate(s.ax,s.ay,s.az);
          parts.push(paint(g,c));
        };
        tubeSection(start,L,radius,j?red:enamel);
        for(let v=start+.22;v<L-.08;v+=2.3)tubeSection(v,v+.075,radius+.038,steel);
      }
    }
    if(s.ceil) for(let v=start+1.4;v<L;v+=4.5) {
      const t=v/L;
      light(s.ax+s.tx*s.len*t,s.ay+rise*t+s.ceil-.16,s.az+s.tz*s.len*t,v>6,3.4,6.6);
    }
  }
  for(const [i,room] of PLANT_ROOMS.entries()){
    const {x0,x1,z0,z1,y,height}=room,top=y+height,x=(x0+x1)/2,z=(z0+z1)/2;
    const enter=PLANT.segs[room.start-1], exit=PLANT.segs[room.end];
    box(x0,x1,y-.25,y,z0,z1,[.415,.429,.404]);
    box(x0-.2,x1+.2,top,top+.22,z0-.2,z1+.2,concrete);
    // Each room cuts its two doors from its own incoming and outgoing flights.
    for(const [alongX,p] of [[true,z0],[true,z1],[false,x0],[false,x1]]) {
      const a=alongX?x0:z0, b=alongX?x1:z1;
      function panel(l,r,lo,hi,c,w=.12) {
        if(r<=l || hi<=lo)return;
        if(alongX) box(l,r,lo,hi,p-w,p+w,c);
        else box(p-w,p+w,lo,hi,l,r,c);
      }
      const door=[enter,exit].find(s => alongX
        ? s.tz!==0 && (p===s.az || p===s.bz)
        : s.tx!==0 && (p===s.ax || p===s.bx));
      // Only solid spans can take a conduit or a valve. Keep the opening
      // and the wall returns clear all the way down to the lowest tread.
      const spans=[[a,b]];
      if(door){
        const mid=alongX?door.ax:door.az;
        const half=door.hw-.105;
        spans.splice(0,2,[a,mid-half],[mid+half,b]);
        panel(mid-half,mid+half,y+door.ceil+.075,top,concrete);
        panel(mid-half-.025,mid+half+.025,y+door.ceil-.02,y+door.ceil+.11,ochre,.16);
        for(const side of [-1,1]) {
          const jamb=mid+side*(half+.025);
          panel(jamb-.08,jamb+.08,y-.18,y+door.ceil+.12,steel,.24);
        }
        if(door===exit) {
          board(i===0?'↑  TURBINAS':'↑  PRESA',alongX?mid:p+.17,y+door.ceil+.48,alongX?p+.17:mid,alongX?0:Math.PI/2);
        }
      }
      for(const [l,r] of spans){
        panel(l,r,y-.19,top,concrete);
        panel(l,r,y,y+1.23,enamel,.126);
        panel(l,r,y+1.23,y+1.33,ochre,.13);
        for(let u=l+.29;u<r-.21;u+=2.4) panel(u-.08,u+.08,y,top,steel,.215);
        if(!alongX && p===x1 && r-l>1.3) {
          for(const h of [y+.32,y+.58,top-1.36]) tube(x1-.31,h,(l+r)/2,.105,r-l-.44,steel,'z');
          for(const u of [l+.79,r-.79]) {
            if(r-l<3 && u>l+.8) continue;
            riser(parts,x1-.28,y+1.42,u,-Math.PI/2);
            tube(x1-.38,y+height/2,u,.158,height,enamel);
          }
        }
      }
    }
    for(const dx of [-1,1]) {
      const a=x+dx*(x1-x0)*.32;
      for(const off of [-2,2]) light(a,top-.29,z+off,dx===1,4.4,10);
      tube(a,top-.52,z,.23,z1-z0,dx===1?red:enamel,'z');
      for(let u=z0+.37;u<z1;u+=1.56)tube(a,top-.52,u,.29,.114,steel,'z');
      box(a-.24,a+.24,y,y+.009,z0,z1,dark);
      for(let p=z0;p<z1;p+=.15)box(a-.22,a+.22,y+.008,y+.02,p,p+.045,steel);
    }
    drip(x+(x1-x0)*.32,y,z+.4,height-.74);
    const number=['01   BOMBAS','02   TURBINAS','03   SALIDA'][i];
    const labelZ=i===2 ? z0+4.7 : z;
    board(number,x1-.23,y+2.66,labelZ,-Math.PI/2,3.52);
    light(x1-.92,y+3.31,labelZ,true,3,5);
    // Motor housings and bolted flanges sit on real solid bases.
    for(const m of MACHINES.filter(m=>m.room===i)){
      const {x:cx,z:cz}=m;
      box(cx-1,cx+1,y,y+.33,cz-1,cz+1,steel);
      for(const [h,r,H,c] of [[.39,.94,.16,dark],[.98,.84,1.1,enamel],[1.55,.94,.13,ochre],[1.71,.74,.21,steel],
        [1.88,.55,.18,dark],[2.02,.46,.12,red]]) tube(cx,y+h,cz,r,H,c);
      for(let j=0;j<12;j++){
        const a=j*Math.PI/6;
        tube(cx+.86*Math.sin(a),y+1.62,cz+.86*Math.cos(a),.045,.084,steel);
        tube(cx+.84*Math.sin(a),y+1,cz+.84*Math.cos(a),.038,.78,steel);
      }
    }
  }
  // Close the reveal where the inclined stair turns under the crest.
  const hatch=PLANT.segs.at(-1);
  // A level half-landing fills both triangles where the straight flight
  // meets the angled hatch. It sits under the two steel nosings.
  box(hatch.ax-.65,hatch.ax+.33,hatch.ay-.52,hatch.ay-.12,hatch.az-1.62,hatch.az+1.62,steel);
  for(const z of [hatch.az-1.65,hatch.az+1.41]) {
    box(hatch.ax-1.05,hatch.ax+.18,21.6,25.35,z-.03,z+.26,concrete);
  }
  group.add(interior(parts,lights,map));
  group.userData.tick=(dt,reduced,hit)=>{
    for(const d of drops) {
      d.t+=dt;
      const fall=Math.sqrt(2*d.h/9.81);
      if(d.t>fall+1.38)d.t=0;
      d.drop.visible=!reduced && d.t<fall;
      d.drop.position.set(d.x,d.y+d.h-4.905*d.t*d.t,d.z);
      if(d.t>=fall && d.t-dt<fall)hit(d.x,d.z);
      const t=(d.t-fall)/.64;
      d.ring.visible=!reduced && t>0 && t<1;
      d.ring.scale.setScalar(.02+.45*t);
      d.ring.material.opacity=.7*(1-t);
    }
  };
  return group;
}
