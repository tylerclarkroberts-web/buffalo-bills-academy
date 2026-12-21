import * as T from 'three';
import { HALF_GAUGE, trainRailAt, STATION, mineRailFloor, RAIL_DECK_HALF, SLEEPER_DROP, railBridge, TUNNELS } from '../../../../server/elhalo/map.js';
import { frost } from './winter.js';
import { sidings, streetTrack } from './railPaths.js';
import { CART, RAIL_LENGTH, railAt } from '../../../../server/elhalo/minecart.js';

export { sidings };
const tiePitch=.68;
export const JOINT_LENGTH=tiePitch*8;

// Collect the sleepers before cutting them to length. Where two lines
// diverge, project the branch seats onto a single through-line timber.
function sleeperLayout() {
  const ties=[],cells=new Map();
  const key=(x,z)=>x*256+z;
  function add(tie,i,points) {
    const cx=Math.floor(tie.x/2),cz=Math.floor(tie.z/2);
    let nearest=null,offset=0,best=.43;
    for(let u=cx-1;u<=cx+1;u++) for(let v=cz-1;v<=cz+1;v++) {
      const nearby=cells.get(key(u,v));
      if(!nearby) continue;
      for(const t of nearby) {
        if(t.points===points || Math.abs(t.tie.y-tie.y)>.2) continue;
        const dx=tie.x-t.tie.x,dz=tie.z-t.tie.z;
        const across=dx*t.cos-dz*t.sin, along=Math.abs(dx*t.sin+dz*t.cos);
        if(Math.abs(across)<1.91 && along<best) {
          nearest=t;
          best=along;
          offset=across;
        }
      }
    }
    if(nearest) {
      nearest.left=Math.min(nearest.left,offset);
      nearest.right=Math.max(nearest.right,offset);
      return;
    }
    const item={tie,i,points,left:0,right:0,sin:Math.sin(tie.yaw),cos:Math.cos(tie.yaw)};
    ties.push(item);
    const k=key(cx,cz);
    if(!cells.has(k)) cells.set(k,[]);
    cells.get(k).push(item);
  }
  return {ties,add};
}

// One static mesh. Use separate index ranges for grain along the timber
// and weathering across the steel, ballast and tunnel masonry.
export function layTracks(tex={},christmas) {
  const xyz=[],colors=[],uv=[],snow=[],steel=[],wood=[],stone=[],color=new T.Color();
  let shade=1,material=steel,exposed=false;
  function quad(a,b,c,d,paint,glow,brightness=1,grain=null,powder=0) {
    const i=xyz.length/3;
    (grain ? wood : material).push(i,i+1,i+2,i,i+2,i+3);
    xyz.push(...a,...b,...c,...d);
    // Cover only the track bed, timber tops and bridge planks. Steel,
    // the cable tunnel and the dark ends of the portals stay clear.
    const depth=exposed ? shade*(grain ? .62 : material===stone ? 1 : powder) : 0;
    snow.push(depth,depth,depth,depth);
    if(grain) uv.push(...grain);
    else for(const [x,y,z] of [a,b,c,d]) uv.push(x*.72+y*.23,z*.72+y*.59);
    color.setHex(paint).multiplyScalar(shade*brightness);
    if(glow) {
      for(const v of glow) colors.push(color.r*(.76+1.54*v),color.g*(.8+1.02*v),color.b*(.87+.42*v));
    } else for(let j=0;j<4;j++) colors.push(color.r,color.g,color.b);
  }
  function vertex(p,u,h,v=0) {
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    const x=p.x+u*c+v*s;
    const y=p.station ? mineRailFloor(x,p.z-u*s+v*c)+.106 : p.y+v*(p.grade || 0);
    return [x,y+h,p.z-u*s+v*c];
  }
  function block(p,x,y,w,h,d,top,side,brightness=1,v=0,grain=null,powder=0) {
    const corners=[[-1,-1],[-1,1],[1,1],[1,-1]];
    const row=dy=>corners.map(([u,k])=>vertex(p,x+u*w/2,dy,v+k*d/2));
    const a=row(y), b=row(y-h);
    quad(...a,top,null,brightness,grain,powder);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(a[i],b[i],b[j],a[j],side,null,brightness);
    }
  }
  const layout=sleeperLayout();
  function sleeper({tie,i,left,right}) {
    shade=tie.shade;
    exposed=tie.exposed;
    const width=2*HALF_GAUGE+.53+right-left;
    const u=i*.387%1,v=(i%4)*.25+.008,end=u+width*.34;
    block(tie,(left+right)/2,-SLEEPER_DROP,width,.29,.218,
      [0x986d53,0x875c45,0xa87c59,0x795646,0x936a54][i%5],0x493027,1,0,
      [u,v,u,v+.226,end,v+.226,end,v]);
    const seats=[-HALF_GAUGE,HALF_GAUGE];
    for(const offset of [left,right]) for(const x of [-HALF_GAUGE,HALF_GAUGE]) {
      if(seats.every(a=>Math.abs(a-x-offset)>.29)) seats.push(x+offset);
    }
    for(const x of seats) {
      block(tie,x,-.057,.31,.023,.17,0x68605a,0x322b26);
      for(const k of [-1,1]) block(tie,x+k*.116,-.031,.052,.027,.055,0xc59b68,0x6e4935);
      if(i>0 && i%8===0) {
        // Expansion gap and splice bars align with the axle clacks.
        block(tie,x,.003,.089,.012,.016,0x352c28,0x352c28);
        for(const k of [-1,1]) block(tie,x+k*.051,-.023,.024,.033,.38,0x817166,0x654536);
      }
    }
  }
  function switchGear(at,side) {
    // Low-profile throw box and connecting rod outside the wheel flange.
    const x=side*1.23;
    block(at,side*.14,-.027,2.22,.06,.075,0x827366,0x302929);
    block(at,x,.079,.41,.32,.63,0x534642,0x302d2d);
    block(at,x,.108,.36,.035,.53,0xb77528,0x714022);
    for(const z of [-.21,.21]) for(const dx of [-.13,.13])
      block(at,x+dx,.132,.032,.024,.035,0xe2bf80,0x513929,1,z);
    for(const z of [-.08,0,.08]) block(at,x,.116,.21,.012,.035,0x352d29,0x352d29,1,z);
  }
  // The check rail sits opposite the frog, just inside the running
  // rail. Follow the curve of each route and flare the ends away from
  // the wheel. Locate the frog where the tracks diverge by one gauge.
  function guard(line,at,other) {
    const p=line[at],dx=p.x-other.x,dz=p.z-other.z;
    const side=Math.sign(dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw));
    const distance=q=>Math.hypot(q.x-p.x,q.z-p.z);
    const edge=(q,w,h)=>vertex(q,side*(HALF_GAUGE-.14-.12*T.MathUtils.smoothstep(distance(q),.56,1.08)+w),h);
    while(at>0 && distance(line[at-1])<1.27) at--;
    block(p,side*(HALF_GAUGE-.14),-.061,.18,.036,.25,0x756356,0x3d2f29);
    for(let i=at+1;i<line.length && distance(line[i])<1.27;i++) {
      const a=line[i-1],b=line[i];
      quad(edge(a,-.026,-.011),edge(b,-.026,-.011),edge(b,.026,-.011),edge(a,.026,-.011),0xb09474);
      for(const w of [-.026,.026]) quad(edge(a,w,-.011),edge(b,w,-.011),edge(b,w,-.078),edge(a,w,-.078),0x5d4333);
    }
  }
  function crossing(branch,stock,atEnd=false) {
    for(let k=1;k<branch.length;k++) {
      const i=atEnd ? branch.length-1-k : k,p=branch[i];
      let j=0,d=Infinity;
      for(let n=0;n<stock.length;n++) {
        const q=stock[n],r=(q.x-p.x)**2+(q.z-p.z)**2;
        if(r<d) {j=n; d=r;}
      }
      if(d<(2*HALF_GAUGE)**2) continue;
      guard(branch,i,stock[j]);
      guard(stock,j,p);
      break;
    }
  }
  // Both safety rails taper inward at the abutments. Plank the gaps
  // between ties out to the full width of the walkable river deck.
  function bridge(a,b,band) {
    band(-RAIL_DECK_HALF,-.096,RAIL_DECK_HALF,-.096,0x805840);
    band(-RAIL_DECK_HALF,-.387,RAIL_DECK_HALF,-.387,0x312e30);
    for(const k of [-1,1]) {
      const edge=k*RAIL_DECK_HALF;
      band(edge,-.096,edge,-.387,0x493d37);
      band(edge,-.071,edge-k*.17,-.071,0x947967);
      band(edge,-.071,edge,-.155,0x584a46);
      band(edge-k*.17,-.071,edge-k*.17,-.139,0x453a39);
      band(k*.84,-.38,k*.84,-.72,0x342c2b);
      band(k*.76,-.72,k*.94,-.72,0x6d5042);
      const inset=p=>k*(.49-.21*T.MathUtils.smoothstep(Math.abs(p.x),5.3,7));
      const lip=(p,w,h)=>vertex(p,inset(p)+k*w,h);
      quad(lip(a,-.032,-.01),lip(a,.032,-.01),lip(b,.032,-.01),lip(b,-.032,-.01),0xaa8771);
      for(const w of [-.032,.032]) quad(lip(a,w,-.01),lip(a,w,-.081),lip(b,w,-.081),lip(b,w,-.01),0x664635);
    }
  }
  function trackBed(a,b) {
    // Vary the edges of the gravel, sloping down into the surface so
    // only a thin shoulder shows on level ground.
    material=stone;
    const edge=(p,k)=>k*(.948+.04*Math.sin(4.8*p.x+5.1*p.z+k));
    const top=(p,k)=>vertex(p,edge(p,k),-.097);
    quad(top(a,-1),top(a,1),top(b,1),top(b,-1),0xd2d1cf);
    for(const k of [-1,1]) {
      const foot=p=>vertex(p,edge(p,k)+k*.4,-.265);
      quad(top(a,k),foot(a),foot(b),top(b,k),0xbbb4ad);
      quad(foot(a),vertex(a,k*1.55,-.72),vertex(b,k*1.55,-.72),foot(b),0x88786c);
    }
    material=steel;
  }
  function deckTie(tie,i) {
    for(const k of [-1,1]) {
      block(tie,k*1.01,-.078,.161,.06,.665,0x986950,0x3f3029,1,0,null,.6);
      block(tie,k*1.17,-.051,.047,.03,.054,0xc09d72,0x40312d);
      if(i%4===0) block(tie,k*1.17,-.064,.16,.016,.24,0xe09b30,0xa66021);
    }
    for(const x of [-.278,0,.278])
      block(tie,x,-.083,.265,.046,.448,0x95684b,0x493129,1,.34,null,.6);
  }
  const dark=t=>p=>{
    const d=(p.x-t.x)*t.nx+(p.z-t.z)*t.nz;
    return 1-.995*T.MathUtils.smoothstep(d,0,4.3);
  };
  const portal=id=>dark(TUNNELS.find(t=>t.id===id));
  const ne=portal('noreste'),se=portal('sureste'),sw=portal('suroeste'),nw=portal('noroeste');
  function track(points,{street=false,branch=false,light=()=>1,bladeStart=false,bladeEnd=false}={}) {
    exposed=street || branch;
    let last=points[0],distance=street ? last.distance : 0,nextTie=Math.ceil(distance/tiePitch);
    const blade=p=>{
      let d=Infinity;
      if(bladeStart) d=Math.hypot(p.x-points[0].x,p.z-points[0].z);
      if(bladeEnd) d=Math.min(d,Math.hypot(p.x-points.at(-1).x,p.z-points.at(-1).z));
      return .14+.86*T.MathUtils.smoothstep(d,0,1.85);
    };
    for(const p of points.slice(1)) {
      shade=light(p);
      const band=(a,b,c,d,tint)=>quad(vertex(last,a,b),vertex(last,c,d),vertex(p,c,d),vertex(p,a,b),tint);
      const onBridge=branch && railBridge((last.x+p.x)/2,(last.z+p.z)/2)!==null;
      if(onBridge) bridge(last,p,band);
      else if(street || branch) trackBed(last,p);
      // Worn steel crown, burnished shoulders and an oxidised web.
      const wa=blade(last),wb=blade(p);
      for(const u of [-HALF_GAUGE,HALF_GAUGE]) {
        const strip=(a,b,c,d,tint)=>quad(vertex(last,u+a*wa,b),vertex(last,u+c*wa,d),
          vertex(p,u+c*wb,d),vertex(p,u+a*wb,b),tint);
        strip(-.031,0,.031,0,0xd5dadb);
        for(const k of [-1,1]) {
          strip(k*.031,0,k*.043,-.007,k>0 ? 0x9a978c : 0xe6ddd2);
          strip(k*.043,-.007,k*.043,-.048,0x60493c);
          strip(k*.043,-.048,k*.078,-.062,0x94705a);
          strip(k*.078,-.062,k*.078,-.09,0x382f2d);
        }
      }
      const run=Math.hypot(p.x-last.x,p.z-last.z);
      const stop=street ? p.distance : distance+Math.hypot(run,p.y-last.y);
      while(nextTie*tiePitch<stop) {
        const i=nextTie++,u=(i*tiePitch-distance)/(stop-distance);
        const tie=street ? trainRailAt(i*tiePitch) : {
          x:last.x+(p.x-last.x)*u,y:last.y+(p.y-last.y)*u,z:last.z+(p.z-last.z)*u,
          yaw:Math.atan2(p.x-last.x,p.z-last.z),
        };
        tie.station=p.station;
        tie.exposed=exposed;
        tie.grade=(street ? -1 : 1)*(p.y-last.y)/run;
        tie.shade=light(tie);
        layout.add(tie,i,points);
        if(onBridge) deckTie(tie,i);
      }
      distance=stop;
      last=p;
    }
    shade=1;
  }

  const [loop,north,south,neBridge,seBridge,neCave,seCave]=sidings().map(s=>s.points);
  const main=streetTrack();
  track(main,{street:true,light:p=>Math.min(nw(p),sw(p))});
  for(const path of [loop,north,south]) {
    track(path,{branch:true,bladeStart:true,bladeEnd:true});
    switchGear(path[0],1);
    switchGear(path.at(-1),-1);
    crossing(path,main);
    crossing(path,path===loop ? main : loop,true);
  }
  for(const [bridge,cave,light] of [[neBridge,neCave,ne],[seBridge,seCave,se]]) {
    track(bridge,{branch:true,bladeStart:true,light});
    track(cave,{branch:true,bladeStart:true,bladeEnd:true,light});
    for(const path of [bridge,cave]) {
      switchGear(path[0],1);
      crossing(path,loop);
    }
    crossing(cave,bridge,true);
  }

  // The same stops face inward at both terminals. Leave the middle
  // open so the cable can pass between them to the winding drum.
  function buffers(stop,dir) {
    for(const x of [-HALF_GAUGE,HALF_GAUGE]) {
      block(stop,x,.23,.17,.36,.24,0x594439,0x382d28,1,dir*.11);
      block(stop,x,.36,.41,.22,.16,0xb53c23,0x8b281b,1,dir*.19);
      for(const k of [-1,1]) {
        block(stop,x+k*.14,.365,.06,.23,.17,0xffb737,0xeb9c22,1,dir*.19);
        block(stop,x+k*.14,.275,.032,.032,.024,0x827366,0x534642,1,dir*.28);
      }
      block(stop,x,.32,.16,.14,.085,0x493937,0x271f1d,1,dir*.31);
    }
  }
  // The only track underground follows the cable to the winding drum.
  const start=CART.bottom-1.19, end=RAIL_LENGTH-1.1, count=Math.ceil((end-start)/.21);
  const mine=Array.from({length:count+1},(_,i)=>{
    const p=railAt(start+i*(end-start)/count,.05);
    const station=p.x>STATION.ax+1.6 && p.z<STATION.az+3;
    return {...p,station,y:(station ? mineRailFloor(p.x,p.z) : p.y)+.106,yaw:Math.atan2(p.tx,p.tz)};
  });
  track(mine);
  buffers(mine[0],1);
  buffers(mine.at(-1),-1);
  for(const item of layout.ties) sleeper(item);
  shade=1;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('snowCap',new T.Float32BufferAttribute(snow,1));
  geo.setIndex(steel.concat(wood,stone));
  geo.addGroup(0,steel.length,0);
  geo.addGroup(steel.length,wood.length,1);
  geo.addGroup(steel.length+wood.length,stone.length,2);
  geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,[tex.concrete,tex.wood,tex.ballast].map(map=>
    new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map:map || null})));
  mesh.name='Vías del pueblo y la mina';
  if(christmas) for(const m of mesh.material) frost(m,christmas,'track');
  mesh.receiveShadow=true;
  return mesh;
}
