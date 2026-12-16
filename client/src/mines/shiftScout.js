// Shaft 7 keeps the Barn sprite and its equipment even in close-up. The face
// turns toward the camera while the line, wrist and carried pick stay in world space.
import * as T from 'three';
import { BY_ID } from '../../../server/engine/creatures.js';
import { bugTexture, spriteGrid, spriteCanvas, SPRITE, TEXTURE_FINE } from '../barn/sprite.js';
import { beatOf } from '../barn/botchedArt.js';
import { disposeTree } from '../valley/facets.js';

const { min, max, sin, cos, abs, round, PI } = Math;
const { clamp } = T.MathUtils;
const V = T.Vector3;
const half = SPRITE / 2;

function pixels(w, h) {
  const canvas = Object.assign(document.createElement('canvas'), {width:w, height:h});
  const map = new T.CanvasTexture(canvas);
  map.magFilter = map.minFilter = T.NearestFilter;
  map.generateMipmaps = false;
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function art(map, w=1, h=1, slices=1) {
  return new T.Mesh(new T.PlaneGeometry(w,h,slices,slices),
    new T.MeshBasicMaterial({map, alphaTest:.42, toneMapped:false, side:T.DoubleSide}));
}

// The Barn's pupil colour is shared by all species. Retain the original
// positions, including the single organic eye on a mechanical evolution.
function survey(species, style, level) {
  const grid = spriteGrid(species,level,1,style.evo,style.botched,style.variety,0,style.shiny);
  const eyes = [];
  for (let y=0; y<34; y++) for (let x=0; x<SPRITE; x++) {
    if (grid[y][x] !== '#141414') continue;
    const found = eyes.find(p => abs(p.x-x)<4 && abs(p.y-y)<4);
    if (found) {
      found.n++;
      found.x += (x-found.x)/found.n;
      found.y += (y-found.y)/found.n;
    } else eyes.push({x,y,n:1});
  }
  const sockets = eyes.filter(p => p.n>=3).sort((a,b)=>b.n-a.n).slice(0,2);
  const row = sockets.length ? sockets.reduce((s,p)=>s+p.y,0)/sockets.length+.5 : 18;
  const bottom = grid.findLastIndex(line=>line.some(Boolean))+1;
  return { row, sockets, bottom };
}

function expression(sockets, style) {
  const map = pixels(128,128);
  const g = map.image.getContext('2d');
  const accessory = style.bugacc?.shape;
  let previous;
  function dot(x,y,color,w=1,h=w) {
    g.fillStyle=color;
    g.fillRect(x,y,w,h);
  }
  // Crisp step highlights, dark rim, and a slash of reflected lamp light.
  return {map, update(t,{yaw,gazeUp,flinch,tap=0,reduced,plead}) {
    const frame = reduced ? 0 : Math.floor(t*16);
    const shut = tap>.5 || flinch>.1 || (!reduced && (t+.74)%3.7 < .124);
    const pose=frame*4+Number(shut)*2+Number(!!tap);
    if (previous===pose) return;
    previous=pose;
    g.clearRect(0,0,128,128);
    for (const p of sockets) {
      if (accessory==='shades' || (p.x>=32 && ['monocle','dapper'].includes(accessory))) continue;
      const x=round(2*p.x+1), y=round(2*p.y+1);
      const r=clamp(round(3.28+Math.sqrt(p.n)*.81+plead*2.7),5,9);
      for (let j=-r; j<=r; j++) {
        const a=round(Math.sqrt(r*r-j*j));
        dot(x-a,y+j,'#171628',2*a+1,1);
        if (a>1 && abs(j)<r) dot(x-a+1,y+j,shut ? '#20303b' : j<r*.53 ? '#263454' : '#78cabd',2*a-1,1);
      }
      if (shut) {
        for (let i=1-r;i<r;i++) {
          dot(x+i,y-2+round(i*i*.16),'#a3e7dc',1,2);
        }
        continue;
      }
      const dx=round(clamp(yaw*1.56+sin(t*1.4)*.72,-2,2)), dy=-round(gazeUp*3);
      const size=r-2;
      for (let j=-size;j<=size;j++) {
        const a=round(Math.sqrt(size*size-j*j));
        dot(x+dx-a,y+dy+j,'#090d1c',2*a+1,1);
      }
      dot(x+dx-3,y+dy-3,'#faffff',3);
      dot(x+dx+1,y+dy-1,'#aceefb',2);
      dot(x+dx-1,y+dy+2,'#60b1b9',2,1);
    }
    if (style.shiny || tap) for (const side of [-1,1]) {
      const x=64+side*46, y=41+side*12+round(4*cos(t*3));
      const glow=round(2+2*sin(t*6+side));
      dot(x-glow,y,'#ffe060',2*glow+1,1);
      dot(x,y-glow,'#fffaba',1,2*glow+1);
      dot(x,y,'white',2);
    }
    map.needsUpdate=true;
  }};
}

function limb(group, pal) {
  const [ink,dusk,main,light] = pal;
  function piece(rows) {
    const map = pixels(rows[0].length,rows.length);
    const ctx = map.image.getContext('2d');
    rows.forEach((row,y)=>[...row].forEach((c,x)=>{
      const tint={k:ink,d:dusk,m:main,l:light,w:'#ffffdb'}[c];
      if (tint) {ctx.fillStyle=tint;ctx.fillRect(x,y,1,1);}
    }));
    const mesh=art(map);
    group.add(mesh);
    return mesh;
  }
  const upper=piece(['.kkkkkkkkkkk.','klllllllllllk','kmmmmmmmmmmmk','kdddddddddddk','.kkkkkkkkkkk.']);
  const lower=upper.clone();
  group.add(lower);
  const claw=piece([
    '...kkkkkk...','..kllllllk..','.klwwwlmmlk.','klmmmmmmmdlk',
    'kmmmlmmmlmdk','kdmmkmmmkmdk','kdmdkmdmkddk','kwmdkwmdkwdk',
    '.kwk.kwk.kk.','..k...k.....',
  ]);
  const a=new V(), b=new V(), elbow=new V(), along=new V(), up=new V(), normal=new V();
  const basis=new T.Matrix4(), perpendicular=new V();
  function link(part,p,q,width) {
    part.position.lerpVectors(p,q,.5);
    along.subVectors(q,p);
    part.scale.set(along.length()+.052,width,1);
    along.normalize();
    up.crossVectors(normal,along).normalize();
    basis.makeBasis(along,up,perpendicular.crossVectors(along,up));
    part.quaternion.setFromRotationMatrix(basis);
  }
  return (camera,head,{reach,anchor,tap=0})=>{
    const grab=anchor && reach>.01;
    upper.visible=lower.visible=claw.visible=!!grab || tap>.01;
    if (!claw.visible) return;
    normal.set(0,0,1).applyQuaternion(camera.quaternion);
    a.set(head.x+.109,head.y-.136,head.z+.039);
    if (grab) b.set(anchor.x,anchor.y,anchor.z+.072);
    else b.set(head.x+.119,head.y-.194-.064*tap,head.z+.326);
    b.lerp(a,1-(grab ? reach : tap));
    elbow.lerpVectors(a,b,.5);
    elbow.x+=.076;
    elbow.y+=.082;
    link(upper,a,elbow,.088);
    link(lower,elbow,b,.073);
    claw.position.copy(b).addScaledVector(normal,.037);
    claw.quaternion.copy(camera.quaternion);
    claw.rotateZ(grab ? -.13 : .41*tap);
    claw.scale.set(.198,.164,1).multiplyScalar(grab ? reach : tap);
  };
}

export function shiftScout(scene,bug) {
  const species = BY_ID[bug.species];
  const style = {...bug.style};
  for (const key of ['evo','shiny','botched','variety']) if (bug[key] != null) style[key]=bug[key];
  const {row,sockets,bottom} = survey(species,style,bug.level);
  const map=bugTexture(T,species,style,bug.level);
  const face=expression(sockets,style);
  const unit=clamp(.65/max(bottom-row,1),.013,.019);
  const size=unit*SPRITE;
  const standing=clamp((bottom-row)*unit,.37,.69);
  const group=new T.Group(), pivot=new T.Group(), foil=new T.Group();
  const body=art(map,size,size,20), eyes=art(face.map,size,size);
  body.position.y=eyes.position.y=(row-half)*unit;
  eyes.position.z=.006;
  foil.add(body,eyes);
  pivot.add(foil);
  group.add(pivot);
  scene.add(group);

  const glow = new T.PointLight(0xb6ff7a,1.6,3.2);
  const shadow = new T.Mesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,color:0x0b0815,opacity:.57,
  }));
  shadow.rotation.x=-PI/2;
  group.add(glow,shadow);
  const grip=limb(group,style.bugskin?.pal || species.look?.pal || ['#151929','#55392c','#b38057','#efca8a']);
  const eyePoint = pivot.position;
  const positions=body.geometry.attributes.position, uv=body.geometry.attributes.uv;
  positions.setUsage(T.DynamicDrawUsage);
  let pose, previousFrame=0, stride=0;
  return {
    group, standing, eyePoint, upright:true,
    pose(t,dt,p) {
      pose=p;
      const {x,y,z,yaw,pitch,roll,scramble,reduced,tap=0}=p;
      // Let the last footfall finish before the shell settles. Keep its
      // outline stable at the same tiny drawing-buffer size as the tunnels.
      stride=reduced ? 0 : T.MathUtils.damp(stride,clamp(scramble,0,1),13,dt);
      const step=stride, swing=sin(t*15), breath=sin(t*3.1);
      const rise=.03*step*swing*swing;
      eyePoint.set(x,y+rise+.032*tap,z);
      foil.rotation.z=roll+(.047*swing+clamp(yaw*.054,-.12,.06))*step-.057*tap;
      foil.scale.set(1-.017*breath+.045*tap,1+.019*breath-.057*tap-pitch*.11-.038*step*max(swing,0)**2,1);
      // Keep the shell and layered gear intact. Only the outlying feet scuttle.
      for (let i=0;i<positions.count;i++) {
        const dx=uv.getX(i)-.5, dy=uv.getY(i)-.5;
        const foot=clamp((abs(dx)-.142)*7,0,1)*clamp(1-dy*7,0,1);
        const beat=sin(t*15+dy*23+Math.sign(dx)*PI/2);
        positions.setY(i,dy*size + foot*beat*step*.032);
      }
      positions.needsUpdate=true;
      const rotor=!reduced && style.variety?.base==='rotor' ? Math.floor(t/.09)%2 : 0;
      const frame=rotor | (reduced || !style.evo ? 0 : beatOf(style.botched,t*1000)<<1);
      if (frame!==previousFrame) {
        previousFrame=frame;
        map.mipmaps=[TEXTURE_FINE,2,1].map(n=>spriteCanvas(species,style,bug.level,n,frame));
        map.image=map.mipmaps[0];
        map.needsUpdate=true;
      }
      face.update(t,p);
      glow.position.set(x,y+.09,z+.16);
      glow.intensity=1.43+(reduced ? 0 : .17*sin(t*3.57))+.24*tap;
      shadow.position.set(x,.009,z>.26 ? z : min(z,-.081));
      shadow.scale.set(.33-rise,.124,1);
      shadow.material.opacity=clamp(.51-(y-standing)*1.15,.09,.55);
    },
    faceCamera(camera) {
      pivot.quaternion.copy(camera.quaternion);
      grip(camera,eyePoint,pose);
    },
    dispose() { disposeTree(group); }
  };
}
