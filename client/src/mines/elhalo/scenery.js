import { BUNKER_CELLS } from '../../../../server/elhalo/bunker.js';
// Warm broken sandstone and the cut-stone portals built into it. The town
// and rocks each keep their existing batch and shadow pass.
import * as THREE from 'three';
import { eastBankTop, PLANT, PLANT_ROOMS, GATEHOUSE, VOIDS, MINE_ROOMS, segWorld, segFloor } from '../../../../server/elhalo/map.js';

// Continuous sandstone beds over the separate collision boxes. Recesses
// under the harder layers catch shade, with scree collecting at their feet.
export function ridgeStone(face, boxes, terrain, noise, lowEnd) {
  const pos = [], rgb = [], uv = [], idx = [];
  const beds = [
    [-.4,-2,.45],[-.28,-.16,.58],[.14,.14,.78],[.29,.02,.96],
    [.36,-.19,.59],[.4,.04,1.09],[.68,-.02,.99],[.71,-.17,.71],
    [.77,.03,1.03],[.94,-.06,1.09],[1,-.33,1.24],[1,-1.38,1.09],[.8,-1.95,.82],
    [.18,-2.18,.61],
  ];
  const n = lowEnd ? 118 : 220;
  for (let i=0;i<=n;i++) {
    const z = face.z0 + (face.z1-face.z0)*i/n;
    const cap = boxes.find(b => z <= b.z1).y1;
    // Tuck the narrow seam under the earth where the trail crests.
    const foot = Math.min(cap-.42,terrain(face.x1+.3,z));
    const dip = .11*Math.sin(z*.63)+.055*Math.sin(z*2.7);
    const recess = .25*Math.sin(z*.83)+.14*Math.cos(z*2.6);
    const end = 1-THREE.MathUtils.smoothstep(Math.min(z-face.z0,face.z1-z),0,2.5);
    beds.forEach(([t,dx,k],j) => {
      const grit = noise(z*.76+35,j*.38);
      const h = t + Math.sin(Math.PI*t)*(dip + (grit-.5)*.075);
      const x = face.x1+dx+recess*.65+(grit-.5)*.39 - end*.38;
      const bank = THREE.MathUtils.smoothstep(terrain(face.x1+.3,z)-cap,-.75,-.14);
      const y = foot + h*(cap-foot) + .13*(grit-.5)-bank*.18;
      const q = pos.length/3;
      pos.push(x,y,z);
      uv.push(z/4.7,(y-.4*dip-dx*.22)/4);
      const shade = k*(.75+.44*grit);
      rgb.push(.8*shade,(.4+.09*grit)*shade,.235*shade);
      if (i<n) {
        const b = q+beds.length, next = i*beds.length+(j+1)%beds.length;
        idx.push(q,next,b, b,next,next+beds.length);
      }
    });
  }
  // The ledges make these outlines concave. A triangle fan cuts across
  // the notches, and the two outward ends must wind in opposite directions.
  for (const start of [0,n*beds.length]) {
    const rim = beds.map((_,j)=>new THREE.Vector2().fromArray(pos,(start+j)*3));
    for (const [a,b,c] of THREE.ShapeUtils.triangulateShape(rim,[])) {
      if (start) idx.push(start+a,start+b,start+c);
      else idx.push(start+a,start+c,start+b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const stone = g.toNonIndexed();
  // Project the two end cuts in their own plane to avoid stretched streaks.
  const p = stone.attributes.position;
  for (let i=n*beds.length*6;i<p.count;i++) stone.attributes.uv.setX(i,p.getX(i)/4.7);
  return stone;
}


// Use the actual cover radius and crown height. Each column follows a fault
// through successive sediment beds, with a shadow line under the ledge.
export function sandstone(x, y, z, radius, height, col, random, detailed) {
  const n = detailed ? 11 : 7, phase = random() * 6.28;
  const seam = .35 + random() * .19;
  // Height, radius, shade. Keep the underside buried in sloped ground.
  const beds = detailed
    ? [[-.48,.8,.41], [.05,1,.62], [seam-.075,.97,.93], [seam,.89,.57],
      [seam+.042,1,1.15], [.74,.91,.99], [.92,.74,1.08], [1,.52,1.26]]
    : [[-.46,.72,.4], [.06,1,.72], [seam,.96,.91], [.8,.85,1.06], [1,.48,1.2]];
  const pos = [], rgb = [], uv = [], faces = [];
  for (let i = 0; i < n; i++) {
    const a = phase + (i + random()*.33) * Math.PI*2/n;
    const size = radius * (.88 + .12*random()), fault = random()*.14-.07;
    const lean = .14*Math.cos(a+phase) + fault;
    const chip = random()*.22;
    for (const [h, width, light] of beds) {
      const r = size * width * (1 - chip*Math.max(0,h));
      const px = x + r*Math.cos(a), pz = z + r*Math.sin(a);
      const py = y + height * (h + lean * (1 - Math.abs(2*h-1)) + Math.min(0,fault) * h - chip*.34*h*h);
      pos.push(px, py, pz);
      rgb.push(col[0]*light, col[1]*light, col[2]*light);
      uv.push((px+pz*.6)/3.5, py/3.5);
    }
  }
  const rows = beds.length;
  for (let i = 0; i < n; i++) {
    const a = i*rows, b = ((i+1)%n)*rows;
    for (let j = 0; j < rows-1; j++) {
      faces.push(a+j,a+j+1,b+j, b+j,a+j+1,b+j+1);
    }
    faces.push(n*rows, b+rows-1, a+rows-1);
    faces.push(n*rows+1,a,b);
  }
  pos.push(x,y+height,z);
  rgb.push(...col.map(v=>v*1.19));
  uv.push((x+z*.6)/3.5,(y+height)/3.5);
  pos.push(x,y-height*.5,z);
  rgb.push(...col.map(v=>v*.4));
  uv.push((x+z*.6)/3.5,(y-height*.5)/3.5);
  const rock = new THREE.BufferGeometry();
  rock.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  rock.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  rock.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  rock.setIndex(faces);
  const facets = rock.toNonIndexed();
  facets.computeVertexNormals();
  return facets;
}

// Faults continue vertically between beds. Undercuts, worn caps and
// scalloped edges stay close to the cover volumes used by shots and feet.
export function sandstoneShelf(b,noise,lowEnd) {
  const x=(b.x0+b.x1)/2, z=(b.z0+b.z1)/2;
  const rx=(b.x1-b.x0)/2, rz=(b.z1-b.z0)/2, high=b.y1-b.y0;
  const roof=b.k==='overhang' || b.k==='cave_brow';
  const buried=b.k==='cave_fin' || b.k==='cave_rock';
  const phase=x*.56+z*.87, n=lowEnd ? 20 : Math.max(rx,rz)>6 ? 64 : 36;
  const rgb=[],pos=[],uv=[],faces=[];
  const exponent=b.k==='cave_rock' ? .54 : roof ? .62 : .49;
  const edge=t=>Math.sign(t)*Math.abs(t)**exponent;
  const beds=roof ? [[0,.32,.52],[.09,.17,.58],[.25,.04,.8],[.41,0,1],[.46,.16,.57],
    [.52,.09,.86],[.64,0,1.15],[.8,.065,1],[.94,.2,1.07],[1,.47,1.17]]
    : [[0,.1,.48],[.19,0,.68],[.29,.03,.88],[.32,.12,.57],[.35,-.025,1.04],
      [.47,0,1],[.6,.04,.86],[.62,.16,.64],[.665,.03,1.01],[.78,-.01,1.08],
      [.82,.12,.72],[.86,.05,1.07],[.95,.14,1.04],[1,.32,1.18]];
  const samples=[],pitch=2.7+.7*Math.sin(phase);
  let length=0;
  for(let j=0;j<=n;j++){
    const a=2*Math.PI*(j%n)/n;
    const u=edge(Math.cos(a)),v=edge(Math.sin(a));
    const px=x+rx*u,pz=z+rz*v;
    if(j) length+=Math.hypot(px-samples[j-1].px,pz-samples[j-1].pz);
    const fault=.19*Math.sin(a*5+phase)+.52*(noise(px*.78,pz*.78)-.5);
    samples.push({px,pz,u,v,fault,length});
  }
  const count=beds.length;
  for(const [i,s] of samples.entries()){
    const {px,pz,u,v,fault}=s;
    for(const [j,[h,setback,tone]] of beds.entries()){
      const grit=noise(px*.96+h*1.7,pz*.96+phase+h*.78)-.48;
      const top=h>.95 && !buried;
      const scarp=roof ? 1.62 : buried ? 1.38 : 1;
      const lip=(setback+fault*.72+grit*.28)*Math.min(scarp,rx,rz);
      const dx=u*(rx-lip),dz=v*(rz-lip);
      const slope=(.17*Math.sin(phase+.78*dx+.42*dz)+.32*grit+.2*fault)*scarp;
      // Shoulders flare where a shelf is bedded into the parent cliff.
      const root=b.k==='overhang' ? Math.max(0,-u) : 0;
      const y=b.y0+h*high+slope*(top ? .64 : 1)+(h-.47)*root*1.65;
      pos.push(x+dx-root*.48,y,z+dz);
      const c=tone*(.95+grit*.32+.065*Math.sin(phase+h*9));
      rgb.push(.74*c,(.372+grit*.06)*c,.205*c);
      uv.push(s.length/length*Math.round(length/pitch),y/pitch);
      const q=i*count+j;
      if(i<n && j<count-1)faces.push(q,q+1,q+count,q+count,q+1,q+count+1);
    }
  }
  // Separate projection for the caps keeps veins on the exposed
  // underside from converging into a star at the centre.
  for(const top of [false,true]){
    const centre=pos.length/3, k=top?1.19:.57;
    pos.push(x,top?b.y1:b.y0,z);rgb.push(.73*k,.41*k,.251*k);uv.push(x/pitch,z/pitch);
    for(let i=0;i<n;i++){
      const q=i*count+(top?count-1:0), r=centre+1+i, t=centre+1+(i+1)%n;
      pos.push(pos[q*3],pos[q*3+1],pos[q*3+2]);
      rgb.push(rgb[3*q],rgb[3*q+1],rgb[3*q+2]);
      uv.push(pos[q*3]/pitch,pos[q*3+2]/pitch);
      if(top)faces.push(centre,t,r);else faces.push(centre,r,t);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

// Remove buried facets, never flatten a stack of beds onto one plane.
// Include the full room up to the soffit, well above the walking camera.
const volume=(x0,y0,z0,x1,y1,z1)=>new THREE.Box3(
  new THREE.Vector3(x0,y0,z0),new THREE.Vector3(x1,y1,z1));
function bore(s){
  const dx=s.hw*Math.abs(s.tz)+.08, dz=s.hw*Math.abs(s.tx)+.08;
  return volume(Math.min(s.ax,s.bx)-dx,Math.min(s.ay,s.by)-.08,Math.min(s.az,s.bz)-dz,
    Math.max(s.ax,s.bx)+dx,Math.max(s.ay,s.by)+s.ceil+.08,Math.max(s.az,s.bz)+dz);
}
const works=[
  volume(GATEHOUSE.x0,GATEHOUSE.y-.2,GATEHOUSE.z0-1.22,GATEHOUSE.x1,GATEHOUSE.y+GATEHOUSE.h,GATEHOUSE.z1),

  ...PLANT_ROOMS.map(b=>volume(b.x0-.05,b.y-.05,b.z0-.05,b.x1+.05,b.y+b.height+.05,b.z1+.05)),
  ...PLANT.segs.filter(s=>!s.room).map(bore),
  ...BUNKER_CELLS.map(b=>volume(b.x0+.04,Math.min(b.y,b.endY)-.1,b.z0+.04,b.x1-.04,b.roof-.04,b.z1-.04)),
];
function roomCut(rm) {
  const cs = [[rm.u0, rm.v0], [rm.u1, rm.v0], [rm.u0, rm.v1], [rm.u1, rm.v1]].map(([u, v]) => segWorld(rm.s, u, v));
  return volume(
    Math.min(...cs.map(c => c.x)) - .08, segFloor(rm.s, rm.v0) - .08, Math.min(...cs.map(c => c.z)) - .08,
    Math.max(...cs.map(c => c.x)) + .08, segFloor(rm.s, rm.v1) + rm.ceil + .08, Math.max(...cs.map(c => c.z)) + .08,
  );
}
const mines=[...VOIDS[0].segs.map(bore),...MINE_ROOMS.map(roomCut)];
export function carveEastWorks(pos,faces,includeWest=false) {
  // Slope the rock away from the window before cutting the pump rooms.
  for(let i=0;i<pos.length;i+=3) {
    const x=pos[i],z=pos[i+2];
    if(x>=18 && x<38 && z<-62 && z>-83) {
      const cap=Math.min(GATEHOUSE.y-.25,Math.max(19,eastBankTop(x),GATEHOUSE.y-.25-.78*(z-GATEHOUSE.z1)));
      const blend=THREE.MathUtils.smoothstep(34-x,0,6)*THREE.MathUtils.smoothstep(-62-z,0,4)
        *THREE.MathUtils.smoothstep(z,-83,-82);
      pos[i+1]-=Math.max(0,pos[i+1]-cap)*blend;
    }
  }
  const tri=new THREE.Triangle();
  let n=0;
  for(let i=0;i<faces.length;i+=3) {
    tri.a.fromArray(pos,faces[i]*3);
    tri.b.fromArray(pos,faces[i+1]*3);
    tri.c.fromArray(pos,faces[i+2]*3);
    const west=tri.a.x<0 && tri.a.z<0;
    if((!west || includeWest) && (west?mines:works).some(b=>b.intersectsTriangle(tri))) continue;
    for(let k=0;k<3;k++) faces[n++]=faces[i+k];
  }
  faces.length=n;
}

// A buttress keyed into each end of the curved road. Each bed wraps all
// the way around the headland, overlapping the edge of the concrete just
// beyond the playable arc. The rock continues below the lowest lake level.
export function abutment(dam,side,noise,lowEnd) {
  const n = lowEnd ? 24 : 44, sin = Math.sin(dam.th), cos = Math.cos(dam.th);
  const pos = [], rgb = [], uv = [], faces = [];
  const beds = [[-3,0],[9,0],[14,.08],[20,.12],[24,.12],[25.8,.08],[27,.16],[27.4,.5],
    [27.8,.32],[28.7,.68],[29.5,1.4],[30.1,2.9],[30.3,6],[29.9,9]];
  for (let j=0;j<beds.length;j++) {
    const [h,inset] = beds[j];
    for (let i=0;i<n;i++) {
      const a = i/n*2*Math.PI;
      const u = Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.48;
      const v = Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.27;
      const grit = noise(u*5+side*7,v*5+h*.33);
      const outward = 10.55+(11-inset)*v + .28*(grit-.55);
      // Leave the full length of both truck bores clear below the lintels.
      // Above them, follow the batter of the dam and taper into the skyline.
      const batter = THREE.MathUtils.smoothstep(h,11,27);
      const crown = THREE.MathUtils.smoothstep(h,27.6,30.3);
      const toe = 58 - 11.5*THREE.MathUtils.smoothstep(h,9,14)
        + 1.6*batter + THREE.MathUtils.smoothstep(h,27.8,30)*(1.7+2.8*grit);
      // Bring the east face forward around La Central's upper landing so
      // carving the room leaves a continuous bed of rock on the canyon side.
      const lip = side > 0 ? 5 * THREE.MathUtils.smoothstep(outward,2,8)
        * THREE.MathUtils.smoothstep(h,14,20) * (1-THREE.MathUtils.smoothstep(h,27,30)) : 0;
      const radial = toe - lip * (1-u)/2 + (68-toe)*(1+u)/2 - inset*.66*u;
      const y = h + crown*(2.5*noise(u*2+side,v*1.8)+.65*u-1.15-.07*outward+side*.42);
      // The gatehouse sits flush with the top of the eastern shoulder.
      const x=dam.cx+side*(radial*sin+outward*cos), z=dam.cz-radial*cos+outward*sin;
      const cut=side>0 ? THREE.MathUtils.smoothstep(62-radial,0,4) : 0;
      const bench=25.82-.45*Math.max(0,z+70);
      pos.push(x,y-cut*Math.max(0,y-bench),z);
      const k = (.72+.37*grit)*(j===7 ? .74 : j>=10 ? 1.11 : 1);
      rgb.push(.74*k,.431*k,.25*k);
      uv.push((radial+.6*outward)*.19,(y+.2*grit)*.17);
      const b = j*n+i, c = j*n+(i+1)%n;
      if (j) faces.push(b-n,b,c-n,c-n,b,c);
      if (j===beds.length-1 && i>0 && i<n-1) faces.push(j*n,c,b);
    }
  }
  if(side<0) faces.reverse();
  carveEastWorks(pos,faces,side<0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

// Face each entrance in local +Z. The recessed ribs stay inside the liner,
// while the arch and its keystone sit proud of the original masonry.
export function portal(put, x, y, z, yaw, half, height, depth = 0) {
  const brick = [.51,.201,.105], stone = [.81,.48,.25], wood = [.226,.091,.057];
  const iron = [.073,.077,.108], brass = [1,.6,.142], chalk = [.98,.768,.459];
  const add = (g, color) => put(g.rotateY(yaw).translate(x, y, z), color);
  const box = (u, h, d, w, tall, thick, color) =>
    add(new THREE.BoxGeometry(w, tall, thick).translate(u,h,d), color);
  const big = half>2, width = big ? .68 : .49;
  const n = big ? 15 : 9;
  // Wedge-shaped voussoirs. Two depths pick up the sunlight on the joints.
  const rise = big ? 1.27 : .82;
  for (let i = 0; i < n; i++) {
    const key = i === (n-1)/2;
    // Each segment is a closed block with radial sides.
    const a = (i+.5)*Math.PI/n, step = Math.PI/n*.48;
    const depth = key ? .51 : .35;
    const block = new THREE.BoxGeometry(1,1,depth), p = block.attributes.position;
    for (let j=0; j<p.count; j++) {
      const angle = a - Math.sign(p.getX(j))*step;
      const extra = p.getY(j)>0 ? width*(key ? 1.27 : 1) : 0;
      p.setXY(j, (half+extra)*Math.cos(angle), (rise+extra)*Math.sin(angle));
    }
    block.computeVertexNormals();
    add(block.translate(0,height-rise,depth/2-.09), key ? chalk : i%2 ? stone : brick);
  }
  for (const side of [-1,1]) {
    const u = side*(half+width/2), h = height-rise;
    for (let i = 0; i < 5; i++) box(u, h*(i+.5)/5, .046, width, h/5-.026, .28, i%2 ? brick : stone);
    for (const v of [.22,h]) box(u,v,.12,width+.16,.25,.4,chalk);
    if (!big) continue;
    box(u,h*.68,.2,.36,.78,.24,iron);
    for (const dh of [-.19,0,.19]) box(u,h*.68+dh,.336,.228,.096,.043,brass);
    // Oak frames recede into the truck tunnels and drainage gallery.
    for (let d = 1.6; d < depth; d += 2.3) {
      box(side*(half-.08),height*.5,-d,.18,height,.25,wood);
      box(side*(half-.18),height-.91,-d,.071,.38,.24,brass);
      if (side === 1) box(0,height-.06,-d,half*2,.16,.27,wood);
    }
  }
  if (big) {
    box(0,height+.22,.442,.35,.35,.068,iron);
    add(new THREE.BoxGeometry(.19,.19,.046).rotateZ(Math.PI/4).translate(0,height+.22,.49),brass);
  }
}
