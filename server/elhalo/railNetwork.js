// Shared survey. Rendering, the locomotive and the last axle must all
// take exactly the same switches, even across the two river bridges.
const pt=(x,z)=>({x,z});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const nearest=(points,x,z)=>points.reduce((a,b)=>dist(a,{x,z})<dist(b,{x,z})?a:b);
const smooth=t=>t*t*(3-2*t);
function line(a,b) {
  const n=Math.ceil(dist(a,b)/.22);
  return Array.from({length:n+1},(_,i)=>pt(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n));
}
function cubic(a,b,c,d) {
  const n=Math.ceil((dist(a,b)+dist(b,c)+dist(c,d))/.22);
  return Array.from({length:n+1},(_,i)=>{
    const t=i/n,u=1-t;
    const at=k=>u**3*a[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t**3*d[k];
    return pt(at('x'),at('z'));
  });
}
// Centripetal Catmull-Rom tangents keep the cave curves inside their alcoves.
function spline(nodes) {
  const path=nodes.map(([x,z])=>pt(x,z)), points=[path[0]];
  function handle(a,b,c,back) {
    if(!a || !c) {
      const p=a||c;
      return pt(b.x+(p.x-b.x)/3,b.z+(p.z-b.z)/3);
    }
    const l=Math.sqrt(dist(a,b)),r=Math.sqrt(dist(b,c));
    const at=k=>b[k]+(back?-l:r)/3*((b[k]-a[k])/l+(c[k]-b[k])/r-(c[k]-a[k])/(l+r));
    return pt(at('x'),at('z'));
  }
  for(let i=1;i<path.length;i++) {
    const a=path[i-1],b=path[i];
    points.push(...cubic(a,handle(path[i-2],a,b,false),handle(a,b,path[i+1],true),b).slice(1));
  }
  return points;
}

export function surveyRailway(main,bridges,tunnels,terrain,railBridge,gauge) {
  const join=z=>main.find(p=>p.z>=z);
  const tangent=(p,d)=>pt(p.x+d*Math.sin(p.yaw),p.z+d*Math.cos(p.yaw));
  function bend(a,b,lead,reach) {
    return cubic(a,tangent(a,lead),tangent(b,-reach),b);
  }
  function grade(points) {
    return points.map(({x,z},i)=>{
      const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
      const yaw=Math.atan2(b.x-a.x,b.z-a.z);
      const bed=u=>terrain(x+u*Math.cos(yaw),z-u*Math.sin(yaw));
      const y=railBridge(x,z) ?? Math.max(bed(-gauge),bed(0),bed(gauge))+.106;
      return {x,z,y,yaw};
    });
  }
  // Match the running faces, including heading, at both ends. Blend only the
  // height correction along the approach so a switch never ends in a step.
  function seat(points,at,reverse=false,end=false) {
    const first=end ? points.at(-1) : points[0],dy=at.y-first.y;
    const yaw=at.yaw+(reverse ? Math.PI : 0);
    for(let i=0;i<points.length;i++) {
      const p=end ? points.at(-1-i) : points[i];
      const d=Math.hypot(p.x-at.x,p.z-at.z);
      if(d>=1.6) break;
      p.y+=dy*(1-smooth(d/1.6));
    }
    Object.assign(first,{x:at.x,y:at.y,z:at.z,yaw});
  }
  function turnout(a,b,lead,reach) {
    const path=grade(bend(a,b,lead,reach));
    seat(path,a,lead<0);
    seat(path,b,reach<0,true);
    return path;
  }

  // On sloping ground the two centre lines can sit at different heights
  // where the *inner rails* intersect. Lift the lower bed into the frog,
  // feathering the correction over the sleepers on either side.
  function levelFrog(branch,stock) {
    const rail=(p,u)=>pt(p.x+u*Math.cos(p.yaw),p.z-u*Math.sin(p.yaw));
    for(let i=1;i<branch.length;i++) {
      const a=branch[i-1],b=branch[i];
      if(dist(a,branch[0])<1 || dist(a,branch.at(-1))<1) continue;
      for(let j=1;j<stock.length;j++) {
        const c=stock[j-1],d=stock[j];
        if(Math.abs(a.x-c.x)>2 || Math.abs(a.z-c.z)>2) continue;
        const side=Math.sign((c.x-a.x)*Math.cos(a.yaw)-(c.z-a.z)*Math.sin(a.yaw));
        const other=Math.sign((a.x-c.x)*Math.cos(c.yaw)-(a.z-c.z)*Math.sin(c.yaw));
        const p=rail(a,side*gauge),q=rail(b,side*gauge),r=rail(c,other*gauge),s=rail(d,other*gauge);
        const dx=q.x-p.x,dz=q.z-p.z,ex=s.x-r.x,ez=s.z-r.z,det=dx*ez-dz*ex;
        if(Math.abs(det)<1e-8) continue;
        const t=((r.x-p.x)*ez-(r.z-p.z)*ex)/det,u=((r.x-p.x)*dz-(r.z-p.z)*dx)/det;
        if(t<0 || t>1 || u<0 || u>1) continue;
        const dy=a.y+(b.y-a.y)*t-c.y-(d.y-c.y)*u;
        const centre=dy>0 ? c : a;
        for(const v of dy>0 ? stock : branch) {
          const distance=dist(centre,v);
          if(distance<1.8) v.y+=Math.abs(dy)*(1-smooth(distance/1.8));
        }
        return;
      }
    }
  }

  const [north,south]=bridges;
  const bank=b=>({x:b.x0,z:b.z,y:railBridge(b.x0,b.z),yaw:Math.PI/2});
  const span=b=>line(pt(b.x0,b.z),pt(b.x1,b.z));
  const a=join(-68), b=join(55.5);
  const loop=grade([
    ...bend(a,bank(north),-5.4,6.5).slice(0,-1),...span(north).slice(0,-1),
    ...spline([
      [north.x1,north.z],[11,north.z],[17,-62.45],[25,-61.7],[31,-59.5],[34,-54],[35,-45],[35,-30],
      [35,-15],[34.8,-6],[33.5,6],
      [34,11],[38,24],[38.4,29],[37.5,37],[34,54],
      [31,59.2],[26,63.35],[20,65.55],[14,south.z],[south.x1,south.z],
    ]),...span(south).reverse().slice(1),...bend(b,bank(south),-5.2,4.4).reverse().slice(1),
  ]);
  seat(loop,a,true);
  seat(loop,b,true,true);
  const onLoop=(x,z)=>nearest(loop,x,z);
  const n=onLoop(north.x0,north.z),s=onLoop(south.x0,south.z);
  n.yaw=Math.PI/2;
  s.yaw=-Math.PI/2;
  const northJoin=join(-51.5), southJoin=join(69.5);
  const nw=turnout(northJoin,n,5.6,4.6),sw=turnout(southJoin,s,4.2,-5.6);
  // Only the northeast portal also connects to the cave.
  function portal(id,bank,sign) {
    const t=tunnels.find(t=>t.id===id);
    const throat={x:t.x,z:t.z,y:terrain(t.x,t.z)+.106,yaw:Math.atan2(t.nx,t.nz)};
    const west=onLoop(11,bank.z);
    const bridge=turnout(west,throat,-sign*5.4,4.6);
    const throatEnd=bridge.length;
    for(let i=1;i<=24;i++) bridge.push({...throat,x:t.x+t.nx*5*i/24,z:t.z+t.nz*5*i/24});
    const fromBridge=bridge.slice().reverse();
    if(sign>0) return {bridge,entries:[fromBridge]};
    const cave=turnout(onLoop(32,-58),throat,-6,6);
    levelFrog(cave,loop);
    levelFrog(cave,bridge);
    const fromCave=bridge.slice(throatEnd).reverse().concat(cave.slice().reverse());
    return {bridge,cave,entries:[fromCave,fromBridge]};
  }
  const ne=portal('noreste',north,-1),se=portal('sureste',south,1);
  // Clockwise from the north bridge. Each entry ends on a vertex of
  // this ring. Reversing an entry of the other handedness gives an exit.
  const ring=[
    ...loop.slice(loop.indexOf(n),-1),
    ...main.slice(main.indexOf(northJoin),main.indexOf(b)+1).reverse(),
    ...nw.slice(1,-1),
  ];
  const southwest=tunnels.find(t=>t.id==='suroeste');
  // Omit the tail-clearance extension of the original one-way train.
  const street=main.slice(0,main.findLastIndex(p=>dist(p,southwest)<=9.51)+1);
  const entries={
    noreste:ne.entries, sureste:se.entries,
    noroeste:[main.slice(0,main.indexOf(a)).concat(loop.slice(0,loop.indexOf(n)+1)),main.slice(0,main.indexOf(northJoin)+1)],
    suroeste:[street.slice(main.indexOf(b)).reverse(),street.slice(main.indexOf(southJoin)+1).reverse().concat(sw)],
  };
  // The spurs share coordinates with the ring but own their own rail headings.
  const access=tunnels.map(t=>entries[t.id].map(points=>{
    const p=points.at(-1);
    return {points,index:ring.indexOf(nearest(ring,p.x,p.z))};
  }));
  // Preserve wire codes while omitting trips that need a missing approach.
  const codes=new Set();
  for(let code=0;code<access.length**2*2*stopPairs.length;code++) {
    const {entrance,exit,direction}=decode(code);
    if(access[entrance][direction] && access[exit][1-direction]) codes.add(code);
  }
  return {codes,branches:[loop,nw,sw,ne.bridge,se.bridge,ne.cave].map(points=>({points})),access,ring};
}

const stopPairs=[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]];
function decode(code) {
  const selection=Math.floor(code/stopPairs.length),doors=Math.floor(selection/2);
  return {entrance:doors%4,exit:Math.floor(doors/4),direction:selection%2};
}
export function itinerary(network,tunnels,stations,code,tail,express=false) {
  const {access,ring}=network;
  // Only this integer crosses the wire. The server and late joiners
  // reconstruct the same path, pauses and car positions from it.
  const {entrance,exit,direction}=decode(code);
  const start=access[entrance][direction],end=access[exit][1-direction];
  const stops=express ? [] : stopPairs[code%stopPairs.length].map(i=>stations[i]);
  const pending=new Map(stops.map(s=>[nearest(ring,s.x,s.z),s]));
  const points=[],calls=[];
  function add(p,station) {
    const prev=points.at(-1),d=prev ? dist(p,prev) : 0;
    if(prev && d<1e-6) return;
    points.push({x:p.x,z:p.z,y:p.y,d,distance:(prev?.distance||0)+d,
      speed:station?0:11,pause:station?7:0});
    if(station) calls.push(station.name);
  }
  const bore=(t,d,y)=>({x:t.x+t.nx*d,z:t.z+t.nz*d,y});
  if(dist(start.points[0],tunnels[entrance])<9) add(bore(tunnels[entrance],9.5,start.points[0].y));
  for(const p of start.points.slice(0,-1)) add(p);
  for(let i=start.index;;i=(i+(direction?-1:1)+ring.length)%ring.length) {
    const p=ring[i];
    add(p,pending.get(p));
    pending.delete(p);
    if(!pending.size && i===end.index) break;
  }
  for(let i=end.points.length-2;i>=0;i--) add(end.points[i]);
  const portal=tunnels[exit];
  const height=points.at(-1).y;
  for(let d=dist(points.at(-1),portal)+1;d<tail+9.5;d++) add(bore(portal,d,height));
  add(bore(portal,tail+9.5,height));
  points[0].speed=5;
  return {points,calls,entrance,exit,clockwise:!direction,code};
}
