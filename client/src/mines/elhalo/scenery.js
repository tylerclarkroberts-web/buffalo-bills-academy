// Warm broken sandstone and the cut-stone portals built into it. The town
// and rocks each keep their existing batch and shadow pass.
import * as THREE from 'three';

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
  const n = lowEnd ? 52 : 88;
  for (let i=0;i<=n;i++) {
    const z = face.z0 + (face.z1-face.z0)*i/n;
    const cap = boxes.find(b => z <= b.z1).y1;
    const foot = terrain(face.x1+.3,z);
    const dip = .11*Math.sin(z*.63)+.055*Math.sin(z*2.7);
    const recess = .25*Math.sin(z*.83)+.14*Math.cos(z*2.6);
    const end = 1-THREE.MathUtils.smoothstep(Math.min(z-face.z0,face.z1-z),0,2.5);
    beds.forEach(([t,dx,k],j) => {
      const grit = noise(z*.76+35,j*.38);
      const h = t + Math.sin(Math.PI*t)*(dip + (grit-.5)*.075);
      const x = face.x1+dx+recess*.65+(grit-.5)*.39 - end*.38;
      const y = foot + h*(cap-foot) + .13*(grit-.5);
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
      const radial = toe + (68-toe)*(1+u)/2 - inset*.66*u;
      const y = h + crown*(2.5*noise(u*2+side,v*1.8)+.65*u-1.15-.07*outward+side*.42);
      pos.push(dam.cx+side*(radial*sin+outward*cos),y,dam.cz-radial*cos+outward*sin);
      const k = (.72+.37*grit)*(j===7 ? .74 : j>=10 ? 1.11 : 1);
      rgb.push(.74*k,.431*k,.25*k);
      uv.push((radial+.6*outward)*.19,(y+.2*grit)*.17);
      const b = j*n+i, c = j*n+(i+1)%n;
      if (j) faces.push(b-n,b,c-n,c-n,b,c);
      if (j===beds.length-1 && i>0 && i<n-1) faces.push(j*n,c,b);
    }
  }
  if (side<0) faces.reverse();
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
