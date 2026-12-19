// Ground routes to the underground entrances and around cover in El Pasadizo.
// Use the same rectangles as collision, in world space or the mine's local
// (across, uphill) coordinates. Only the first visible waypoint is steered to.
import { MAP, OBSTACLES, OPENINGS, RIDGE_RAMP, inCanyon, segHitsRect, segLocal, segWorld, mineRoomAt, MINE_PROPS } from './map.js';

const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);

function cornerPaths(walls, radius, {inside=()=>true, limit=Infinity, pad=radius+.08}={}) {
  const clear = (a,b,r) => !walls.some(w => segHitsRect(a,b,w,r));
  const corners = walls.flatMap(w => [w.x0-pad,w.x1+pad].flatMap(x =>
    [w.z0-pad,w.z1+pad].map(z => ({x:Math.min(x,limit),z}))))
    .filter(p => inside(p) && clear(p,p,radius));
  const links = corners.map(() => []);
  for (let i=0; i<corners.length; i++) for (let j=0; j<i; j++) {
    if (!clear(corners[i],corners[j],radius)) continue;
    const length = distance(corners[i],corners[j]);
    links[i].push({index:j,length});
    links[j].push({index:i,length});
  }
  // Shortest distances back from a destination. Reuse these across the
  // whole wave for fixed entrances, even when a different door opens.
  return goal => {
    // A heavy can't squeeze into every player-sized gap. It can still
    // round the last corner and approach within striking distance.
    const reachable = clear(goal,goal,radius);
    const approach = (p,r) => clear(p,goal,r) ||
      (!reachable && distance(p,goal)<2.2 && clear(p,goal,0));
    const nodes = corners.map((p,i) => ({p,i,cost:approach(p,radius) ? distance(p,goal) : Infinity}));
    const left = nodes.slice();
    const routes = [];
    while (left.length) {
      const n = left.sort((a,b) => b.cost-a.cost).pop();
      if (!Number.isFinite(n.cost)) break;
      routes.push(n);
      for (const {index,length} of links[n.i]) {
        const other = nodes[index];
        other.cost = Math.min(other.cost,n.cost+length);
      }
    }
    return (e,r,near=.06) => {
      if (approach(e,r)) return goal;
      // Bodies slide around rounded corners. At contact their centre can
      // already be inside a padded rectangle. Allow a step back out of it.
      const blocked = !clear(e,e,r);
      let best, cost = Infinity;
      for (const n of routes) {
        if (n.cost >= cost) break;
        const d = distance(e,n.p);
        if (d > near && d+n.cost < cost && (clear(e,n.p,r) ||
            (blocked && d<2*r && clear(e,n.p,0)))) {
          best = n.p;
          cost = d+n.cost;
        }
      }
      return best;
    };
  };
}

// The west-bank door routes keep their wider turn around the rear cargo.
const westWalls = OBSTACLES.filter(b => ['mision','mision_crates','mansion','michoacana','paso_alto'].includes(b.id));
const westPaths = cornerPaths(westWalls,.81,{pad:1.15});
const doorPaths = new Map(OPENINGS.filter(o=>o.door).map(({out})=>[out,westPaths(out)]));
export function westApproach(e,door) {
  if (e.x > -4 || Math.abs(e.z) > 42) return null;
  const next = doorPaths.get(door)?.(e,e.st.radius-.015,.4);
  return next && {x:next.x,z:next.z,via:true};
}

// Split the ridge at the walkable ramp. A greedy choice of one obstacle
// corner at a time can oscillate between the alternating cave walls.
const walls = OBSTACLES.flatMap(w => w.id==='paso_alto'
  ? [{...w,z1:RIDGE_RAMP.z-1.5},{...w,z0:RIDGE_RAMP.z+1.5}] : [w]);
for (const c of MAP.circles) if (c.k!=='cave_rock')
  walls.push({x0:c.x-c.r,x1:c.x+c.r,z0:c.z-c.r,z1:c.z+c.r});
walls.push(...MAP.boxes.filter(b => b.k==='bench' || (b.k==='bridgeRail' && b.x0>0)));
const canyonPaths = cornerPaths(walls,.81,{inside:p => inCanyon(p.x,p.z,.81)});
const approaches = new Map(), pursuits = new WeakMap();
export function canyonGoal(e,goal,entering) {
  const cache = entering ? approaches : pursuits;
  const key = entering ? goal.x+','+goal.z : goal;
  let path = cache.get(key);
  if (!path || distance(path.end,goal)>1) {
    const end = {x:goal.x,z:goal.z};
    path = {end,step:canyonPaths(end)};
    cache.set(key,path);
  }
  const next = path.step(e,e.st.radius-.015);
  if (!entering && next===path.end) return null;
  return next && {x:next.x,z:next.z,direct:false};
}

const roomPaths = new Map();
export function mineRoomGoal(e,target,from,to) {
  const here = mineRoomAt(e.x,e.z,e.y), there = mineRoomAt(target.x,target.z,target.y);
  const room = (here || there)?.room;
  if (!room || from < room.seg || from > room.seg+1) return null;
  const {s,u0,u1,v0,v1,pillar} = room;
  const radius = e.st.radius;
  const key = room.id+':'+radius;
  if (!roomPaths.has(key)) {
    const props = MINE_PROPS.filter(p => p.room===room.id);
    if (pillar) props.push(pillar);
    const walls = props.map(p => ({x0:p.u0,x1:p.u1,z0:p.v0,z1:p.v1}));
    walls.push({x0:u0,x1:u1,z0:-s.len,z1:v0},{x0:u0,x1:u1,z0:v1,z1:s.len*2});
    roomPaths.set(key,cornerPaths(walls,radius,{inside:p => p.z>v0 && p.z<v1,limit:u1-radius}));
  }
  const local = p => {
    const {u,v} = segLocal(s,p.x,p.z);
    return {x:u,z:v};
  };
  // Return to the rail before changing segments or entering another bay.
  const within = there ? there.room===room : to>=room.seg && to<=room.seg+1;
  const dest = within ? local(target) : {x:0,z:to>from ? v1 : v0};
  const next = roomPaths.get(key)(dest)(local(e),radius-.015);
  return next && {...segWorld(s,next.x,next.z),direct:within && next===dest};
}
