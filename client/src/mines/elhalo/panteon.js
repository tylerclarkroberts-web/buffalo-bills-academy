import * as T from 'three';
import { MAP, rng, terrain } from '../../../../server/elhalo/map.js';
import { parkTree, canopyMesh } from './flora.js';
import { finish } from './townSurfaces.js';

// Timber and stone join the town batch. Leaf sprays share one atlas.
// The trunks and the solid parts of the tombs stop gunfire.
export function landscape({parts,paint,box,cyl,lowEnd,treeParts=parts}) {
  const random=rng(1949), lime=[.98,.88,.67], stone=[.67,.43,.27], honey=[.98,.52,.08];
  const teal=[.024,.32,.31], iron=[.056,.074,.068], timber=[.46,.215,.086];
  const shade=(c,k)=>c.map(v=>v*k);
  function cluster(x,y,z,w,h,d,col) {
    const g=new T.IcosahedronGeometry(1,0).rotateY(random()*3).scale(w,h,d);
    parts.push(paint(g.translate(x,y,z),col));
  }
  function flowers(x,y,z,n) {
    for(let i=0;i<n;i++) {
      const px=x+random()*.6-.3,pz=z+random()*.4-.2;
      cluster(px,y+.12,pz,.17,.25,.16,[.1,.32,.06]);
      cluster(px,y+.33+random()*.09,pz,.116,.116,.116,i%3 ? honey : [.96,.085,.18]);
    }
  }
  const crowns=[];
  for (const t of MAP.circles) {
    if (t.k!=='tree') continue;
    const {x,z,y0}=t;
    const {wood,crown}=parkTree(t,crowns.length,lowEnd);
    treeParts.push(wood);
    crowns.push(crown);
    flowers(x,y0+.4,z+.55,lowEnd?2:5);
  }

  for(const b of MAP.boxes) {
    const {x0,x1,z0,z1,y0,y1,k}=b, x=(x0+x1)/2,z=(z0+z1)/2;
    if(k==='gardenWall'){
      box(x0,x1,y0,y1-.11,z0,z1,lime,finish.stucco);
      box(x0-.06,x1+.06,y1-.12,y1,z0-.05,z1+.05,stone,finish.tile);
      const turn=z1-z0>x1-x0;
      const posts=turn ? [[x,z<0?z1-.16:z0+.16]] : [[x0+.16,z],[x1-.23,z]];
      for(const [px,z] of posts) {
        // Keep end posts local to the corner, including the north-south returns.
        const dx=turn?.342:.288, dz=turn?.26:.39;
        box(px-dx,px+dx,y0,y1+.08,z-dz,z+dz,lime);
        box(px-dx-.05,px+dx+.05,y1+.08,y1+.16,z-dz-.05,z+dz+.05,stone);
        cyl(px,z,.18,.064,y1+.16,y1+.42,lime);
        flowers(px,terrain(px,z+.6),z+.6,lowEnd?2:6);
      }
    } else if(k==='bench'){
      // Cast iron arms, slatted seat and a low back on the same hit boxes.
      const back=z+b.side*.26;
      for(let j=0;j<4;j++) {
        const pz=z0+j*.14;
        box(x0,x1,y0,y1,pz,pz+.128,shade(timber,1+j*.075),finish.beam);
      }
      for(let j=0;j<3;j++) box(x0,x1,y1+.104+j*.15,y1+.219+j*.15,back-.04,back+.04,timber,finish.beam);
      for(const px of [x0+.17,x1-.17]) {
        for(const pz of [z-.21,z+.21]) box(px-.042,px+.042,terrain(px,pz)-.12,y1+.21,pz-.044,pz+.044,iron);
        box(px-.06,px+.06,y1+.2,y1+.25,z0-.02,z1+.02,iron);
        box(px-.034,px+.034,y1,y1+.53,back-.058,back+.058,iron);
        cyl(px,back,.049,.033,y1+.53,y1+.577,honey);
      }
    } else if(k==='tomb'){
      const col=random()<.5 ? teal : [.68,.217,.093];
      box(x0,x1,y0,y1-.2,z0,z1,lime,finish.stucco);
      box(x0-.04,x1+.04,y1-.26,y1-.17,z0-.04,z1+.04,col);
      box(x0+.07,x1-.07,y1-.17,y1,z0+.04,z1-.04,lime);
      box(x-.07,x+.07,y1,y1+.64,z-.07,z+.07,col);
      box(x-.246,x+.246,y1+.35,y1+.48,z-.07,z+.07,col);
      box(x-.24,x+.24,y1-.69,y1-.36,z1,z1+.026,iron);
      for(let j=0;j<3;j++) box(x-.14,x+.14,y1-.46-j*.065,y1-.44-j*.065,z1+.026,z1+.03,honey);
      flowers(x,terrain(x,z+.55),z+.55,lowEnd?3:8);
    } else if(k==='footbridge'){
      const n=Math.ceil((x1-x0)/.32);
      for(let i=0;i<n;i++) box(x0+(x1-x0)*i/n,x0+(x1-x0)*(i+1)/n-.009,y0,y1,z0,z1,
        shade(timber,1.11+.34*random()),finish.boards);
      for(const pz of [z0+.14,z1-.14]) {
        box(x0,x1,y0-.13,y0,pz-.11,pz+.11,timber,finish.beam);
        for(const px of [x0+.35,x1-.35]) {
          const foot=terrain(px,pz);
          if(foot<y0) box(px-.18,px+.18,foot-.18,y0,pz-.18,pz+.18,stone);
        }
      }
    } else if(k==='bridgeRail'){
      for(const h of [y0+.29,y1-.11]) box(x0,x1,h,h+.112,z0,z1,timber,finish.beam);
      const n=Math.ceil((x1-x0)/1.6);
      for(let i=0;i<=n;i++){
        const u=x0+.08+(x1-x0-.16)*i/n;
        box(u-.083,u+.083,y0-.21,y1+.08,z-.086,z+.086,teal);
        box(u-.093,u+.093,y1+.045,y1+.11,z-.097,z+.097,honey);
      }
    } else if(k==='stoneStep'){
      box(x0,x1,y0,y1-.08,z0,z1,stone);
      box(x0,x1+.028,y1-.08,y1,z0-.04,z1+.04,[.93,.685,.43],finish.tile);
    }
  }
  return canopyMesh(crowns);
}
