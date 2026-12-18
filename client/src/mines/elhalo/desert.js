import * as T from 'three';
import { rng, terrain } from '../../../../server/elhalo/map.js';
import { finish } from './townSurfaces.js';

// Forked Joshua trees. Only the woody trunk is solid. Use the same town
// batch for the bark, dead leaf skirts and pointed fans of live leaves.
export function joshuaTree(tree,parts,paint,lowEnd,ultra=false) {
  const {x,z,y1} = tree, y = terrain(x,z), scale = (y1-y)/2;
  const random = rng(Math.round(9817*x+427*z));
  const up = new T.Vector3(0,1,0);
  const bark = [.248,.137,.067], sun = [.39,.228,.103];
  function limb(a,b,r,s,color) {
    const g = new T.CylinderGeometry(s,r,a.distanceTo(b),ultra ? 17 : lowEnd ? 5 : 8);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,b.clone().sub(a).normalize()));
    const part=paint(g.translate(...a.clone().lerp(b,.5).toArray()),color);
    if(ultra) part.userData.finish=finish.boards;
    parts.push(part);
  }
  const root = new T.Vector3(x,y-.25,z), fork = new T.Vector3(x,y1,z);
  limb(root,fork,.265,.18,bark);
  limb(root,root.clone().addScaledVector(up,.69),.39,.223,sun);
  const leaves = [], colors = [];
  function crown(center,size,seed) {
    const r = rng(seed), count = ultra ? 280 : lowEnd ? 32 : 74;
    for(let i=0;i<count;i++) {
      const t = i/count, a = i*2.4, dx = Math.cos(a), dz = Math.sin(a);
      const dry = t < .28;
      const height = dry ? -.83+r()*.27 : (t-.43)*1.7;
      const length = size*(.66+.42*r());
      const reach = Math.sqrt(1-height*height)*length*(dry ? .58 : 1);
      const w = size*(ultra ? .036 : lowEnd ? .145 : .09);
      const base = center.clone().addScaledVector(up,dry ? -.12 : 0);
      const tip = base.clone().add(new T.Vector3(dx*reach,height*length,dz*reach));
      if(ultra) {
        tip.y-=length*.14*(1-t);
        tip.x+=dz*length*.13*Math.sin(a*7);
      }
      const mid = base.clone().lerp(tip,.34);
      mid.y += length*.09;
      const side = new T.Vector3(-dz*w,0,dx*w);
      const l = mid.clone().sub(side), h = mid.clone().add(side);
      const tone = dry ? [.42,.25,.09] : [.14+.21*t,.214+.22*t,.062+.068*t];
      // Both faces catch light without making the entire town double sided.
      for(const v of [base,l,tip,base,tip,h,base,tip,l,base,h,tip]) {
        leaves.push(v.x,v.y,v.z);
        const k = v===tip ? 1.37 : v===base ? .27 : .74;
        colors.push(tone[0]*k,tone[1]*k,tone[2]*k);
      }
    }
  }
  const twist = random()*Math.PI*2;
  for(let i=0;i<5;i++) {
    const angle = twist+i*2.4+random()*.57, span = i===0 ? .23 : (.79+random()*.61)*scale;
    const start = fork.clone().addScaledVector(up,-i*.24*scale);
    const elbow = start.clone().add(new T.Vector3(Math.cos(angle)*span,.42*scale,Math.sin(angle)*span));
    const end = elbow.clone().addScaledVector(up,(i===0 ? 1.41 : .49+random()*.78)*scale);
    limb(start,elbow,.17,.135,bark);
    limb(elbow.clone().addScaledVector(up,-.1),end,.154,.103,sun);
    limb(end.clone().addScaledVector(up,-.36),end,.214,.14,bark);
    crown(end,(.75+random()*.24)*scale,random()*1e7);
  }
  const foliage = new T.BufferGeometry();
  foliage.setAttribute('position',new T.Float32BufferAttribute(leaves,3));
  foliage.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  foliage.computeVertexNormals();
  parts.push(foliage);
}

export function brokenAdobe(b,box,parts,paint) {
  const {x0,x1,y0,y1,z0,z1} = b;
  const random = rng(Math.round(x0*100)), clay = [.63,.257,.115];
  box(x0,x1,y0,y1-.19,z0,z1,[.87,.596,.34],finish.stucco);
  box(x0,x1,y1-.19,y1-.055,z0+.016,z1-.016,[.33,.145,.081]);
  const count = Math.ceil((x1-x0)/.48), width = (x1-x0)/count;
  for(let i=0;i<count;i++) {
    const x = x0+i*width;
    const cap = new T.BoxGeometry(width-.012,.19,z1-z0+.012);
    cap.rotateX(random()*.13-.065).rotateZ(random()*.29-.145);
    cap.translate(x+width/2,y1-.105,(z0+z1)/2);
    parts.push(paint(cap,[.52+random()*.17,.218+random()*.08,.117]));
    // Patches of the top courses show through where plaster has fallen off.
    const rows = Math.min(Math.floor((y1-y0-.96)/.18),Math.floor(random()*5));
    for(let j=0;j<rows;j++) {
      const h = y1-.19-j*.18;
      const split = x+width*(j%2 ? .72 : .27);
      for(const [l,r] of [[x,split],[split,x+width]]) {
        box(l+.008,r-.008,h-.163,h,z0-.014,z1+.014,
          [.43+.24*random(),.175+.065*random(),.084]);
      }
    }
  }
  for(const side of [-1,1]) {
    const z = side>0 ? z1 : z0;
    box(x0,x1,y0+.68,y0+.76,z-.012,z+.012,[.073,.237,.22]);
    for(let i=0;i<6;i++) {
      const x = x0+random()*(x1-x0), p = z+side*(.1+random()*.57);
      const chip = new T.DodecahedronGeometry(.07+.105*random());
      chip.scale(1,.52,.75).rotateY(random()*6).translate(x,terrain(x,p),p);
      parts.push(paint(chip,clay));
    }
  }
}

// Low pour at the north approach and stacked freight in the south. The
// shared map supplies the silhouettes, including the two different heights.
export function roadsideCover(b,box,parts,paint) {
  const {x0,x1,y0,y1,z0,z1} = b;
  const iron=[.085,.099,.118], black=[.029,.028,.022], yellow=[.97,.508,.047];
  function trim(g,c) {
    const part=paint(g,c);
    part.userData.finish=finish.enamel;
    parts.push(part);
  }
  if (b.k==='barricade') {
    const mid=(x0+x1)/2, z=(z0+z1)/2;
    const section = new T.Shape([[-.31,y0],[.31,y0],[.31,y1-.95],[.17,y1-.63],
      [.17,y1-.064],[.113,y1],[-.113,y1],[-.17,y1-.064],[-.17,y1-.63],[-.31,y1-.95]]
      .map(([w,h])=>new T.Vector2(w,h)));
    const pour = new T.ExtrudeGeometry(section,{depth:x1-x0,bevelEnabled:false});
    const concrete=paint(pour.rotateY(Math.PI/2).translate(x0,0,z),[.59,.552,.481]);
    concrete.userData.finish=finish.stucco;
    parts.push(concrete);
    for(const s of [-1,1]) {
      const face=z+s*.173;
      box(x0+.04,x1-.04,y1-.53,y1-.105,face-.006,face+.006,black,finish.enamel);
      for(let i=-4;i<=4;i++) {
        trim(new T.BoxGeometry(.177,.414,.011).rotateZ(-.54).translate(mid+i*.36,y1-.317,face+s*.009),yellow);
      }
      for(const x of [x0+.089,mid,x1-.089]) {
        trim(new T.CylinderGeometry(.029,.029,.024,8).rotateX(Math.PI/2).translate(x,y1-.155,face+s*.012),iron);
      }
      const x=mid+s*1.1;
      box(x-.15,x+.15,y1-1.175,y1-1.04,z0-.006,z1+.006,black);
      trim(new T.TorusGeometry(.069,.014,5,12,Math.PI).translate(x,y1,z),iron);
    }
    return;
  }

  const x=(x0+x1)/2;
  for(let tier=0;tier<b.count;tier++) {
    const top=y1-.99*tier, base=tier===b.count-1?y0:top-.99;
    const timber=tier===0 && b.count===2 ? [.107,.29,.276] : [.48,.243,.087];
    box(x0+.04,x1-.04,base,top-.054,z0+.042,z1-.042,timber,finish.boards);
    for(const h of [base,top-.107]) box(x0+.008,x1-.008,h,h+.103,z0,z1,iron,finish.enamel);
    for(const side of [-1,1]) {
      const strap=x+side*.47;
      box(strap-.051,strap+.051,base,top,z0-.012,z1+.012,iron,finish.enamel);
      for(const z of [z0,z1]) {
        box(strap-.043,strap+.043,top-.29,top-.21,z-.021,z+.021,yellow,finish.enamel);
        trim(new T.BoxGeometry(.089,1.05,.056).rotateZ(-side*.74)
          .translate(x,top-.49,z===z0?z+.018:z-.018),[.335,.168,.063]);
      }
      const end=x+side*.593;
      box(end-.013,end+.013,top-.41,top-.25,z0+.39,z1-.39,black);
      box(end-.023,end+.023,top-.29,top-.25,z0+.407,z1-.407,iron,finish.enamel);
    }
  }
}
