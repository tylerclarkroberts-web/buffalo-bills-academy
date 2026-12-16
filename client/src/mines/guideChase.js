import { DIRS, open, TILE, tileOf } from './stalker.js';
import { RUN_SPEED, WALK_SPEED } from './controls.js';

const { min, max, atan2, sin, cos, PI } = Math;

// Find a dash through the current dig with space to see the snatch and
// the catch. Keep some straight track after the last turn for the handoff.
function route(mine) {
  const { grid } = mine.maze;
  const [tx,tz] = tileOf(mine.pos.x,mine.pos.y);
  const queue = [{ x:tx, z:tz, steps:0, straight:0, turns:0 }];
  const seen = new Set([tz*grid.length+tx]);
  let best = null, score = -Infinity;
  for (const prev of queue) {
    if (prev.steps === 17) continue;
    for (const [dx,dz] of DIRS) {
      const x = prev.x+dx, z = prev.z+dz, key = z*grid.length+x;
      if (!open(grid,x,z) || seen.has(key)) continue;
      if (mine.blocked(x*TILE,z*TILE) || mine.blocked((x-dx*.5)*TILE,(z-dz*.5)*TILE)) continue;
      const yaw = atan2(-dx,-dz), steps = prev.steps+1;
      const straight = yaw === prev.yaw ? prev.straight+1 : 1;
      const turns = prev.turns + Number(prev.steps>0 && straight===1);
      const first = turns ? prev.first : straight;
      const start = prev.start ?? yaw;
      const point = { x,z,prev,steps,yaw,start,first,straight,turns };
      queue.push(point);
      seen.add(key);
      const rank = steps + 2*min(2,first) + 1.6*min(3,straight) + cos(start-mine.yaw) - .5*turns;
      if (rank > score) { score=rank; best=point; }
    }
  }
  return best;
}

export function pickChase(mine) {
  const end = route(mine);
  // In the two-tile training alcove, keep enough room for the pounce.
  if (!end || end.steps < 2) return null;
  const path = [];
  for (let p=end; p; p=p.prev) path[p.steps]=p;
  const length = (end.steps - min(2,end.straight,end.steps-1))*TILE;
  const firstFar = min(4.32,end.first*TILE+.72);
  const finalFar = min(4.32,end.straight*TILE+.72,end.steps*TILE-length+.72);
  const fromX = mine.pos.x, fromZ = mine.pos.y;
  function at(d) {
    const i = min(end.steps-1,max(0,Math.floor(d/TILE)));
    const a = path[i], b = path[i+1];
    return { x:a.x*TILE+(d-i*TILE)*(b.x-a.x), z:a.z*TILE+(d-i*TILE)*(b.z-a.z) };
  }
  function heading(d) {
    // Look a little around the corner. The feet stay on the tile centres.
    if (d>=length) return end.yaw;
    const a=at(d-min(.72,length-d)), b=at(d+1.42);
    return atan2(a.x-b.x,a.z-b.z);
  }

  let distance=0, pace=0;
  return {
    firstFar, finalFar, length, at,
    player: { ...at(0), yaw:end.start },
    advance(dt, sprint) {
      // Slow time on a short training spur. Even here the bug waits until
      // the miner has had a chance to try to close the gap.
      pace+=(Number(sprint)-pace)*min(1,dt*4);
      const speed = min(1,length/(RUN_SPEED*4.2))*(WALK_SPEED+pace*(RUN_SPEED-WALK_SPEED));
      distance=min(length,distance+speed*dt);
      const progress=distance/length;
      const player={...at(distance), yaw:heading(distance)};
      const range=min(3.58,firstFar)*(1-progress)+min(3.58,finalFar)*progress;
      const lead=range+min(length-distance,(3.31-.89*pace)*sin(progress*PI));
      const thief={...at(distance+lead), yaw:heading(distance+lead)};
      const align=max(0,1-distance/TILE);
      mine.pos.set(player.x+(fromX-path[0].x*TILE)*align,player.z+(fromZ-path[0].z*TILE)*align);
      mine.yaw=player.yaw;
      this.player=player;
      return { player, thief, progress, lead, distance };
    },
    rejoin() {
      if (!distance) return;
      const guide=mine.bugGuide;
      // Drop the old waypoint, retaining the player's original BUG order.
      guide.x=mine.pos.x; guide.z=mine.pos.y;
      guide.next=null; guide.repath=0;
      if (guide.state==='done' && mine.distanceToPool()>2.3) {
        guide.found=false;
        guide.order('acid');
      }
    },
  };
}
