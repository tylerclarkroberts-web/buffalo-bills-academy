import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BUNKER_CELLS, BUNKER_WALLS, KEY_HOOKS, POWER_GUNS, bunkerFloor } from '../../../../server/elhalo/bunker.js';

// Linear vertex colours for the southern arsenal only. Muted olive paint,
// gunmetal edging and faded khaki identification bands under utility lamps.
export const ARSENAL = {
  concrete:[.198,.222,.196], deck:[.116,.133,.135], steel:[.069,.084,.087],
  dark:[.018,.024,.022], olive:[.081,.105,.042], brass:[.44,.335,.128],
  amber:[1,.74,.44], cool:[.7,.88,1],
  valve:{iron:[.11,.133,.087], brass:[.39,.29,.11], red:[.54,.052,.022], rust:[.18,.12,.071]},
};
const {concrete,deck,steel,dark,olive,brass,amber,cool}=ARSENAL;

// A single batch with baked work lights. The floor plan and the wall runs
// are shared with movement and hit tests, including the corners of the pump.
export function buildArmory(map,{paint,interior,sign,riser}) {
  const hall=new THREE.Group(), pieces=[], lights=[];
  const part=(g,c)=>pieces.push(paint(g,c));
  function box(x,y,z,w,h,d,c=concrete) {
    const n=a=>Math.max(1,Math.ceil(a*1.45));
    part(new THREE.BoxGeometry(w,h,d,n(w),n(h),n(d)).translate(x,y,z),c);
  }
  function pipe(x,y,z,r,len,axis,color) {
    const g=new THREE.CylinderGeometry(r,r,len,12,Math.ceil(len/1.2));
    if(axis==='x') g.rotateZ(Math.PI/2);
    if(axis==='z') g.rotateX(Math.PI/2);
    part(g.translate(x,y,z),color);
  }
  function plate(text,x,y,z,yaw,w=2.4,h=.45) {
    const mesh=sign([text],w,h,{bg:'#1b2119',fg:'#e6dfbb',font:'bold 32px monospace'});
    mesh.position.set(x,y,z);mesh.rotation.y=yaw;hall.add(mesh);
  }
  function lamp(x,z,y,tint) {
    const bulb=tint===cool?[1.85,2.6,3.7]:[3.1,1.9,.72];
    box(x,y-.07,z,1.26,.14,.42,steel);
    for(const dz of [-.09,.09]) box(x,y-.17,z,1.11,.075,.11,bulb);
    for(const dx of [-.49,0,.49]) box(x+dx,y-.2,z,.025,.028,.37,dark);
    lights.push({p:new THREE.Vector3(x,y-.54,z),r:7.7,k:2.85,tint});
  }
  for(const {x0,x1,z0,z1,roof} of BUNKER_CELLS) {
    if(x0>=66.6) continue; // The furnished vault has its own walls and leaks.
    const x=(x0+x1)/2,z=(z0+z1)/2,w=x1-x0,d=z1-z0;
    box(x,roof+.12,z,w,.24,d);
    if(z0===61) {
      box(x,.67,62,w,.26,2,deck);
      for(let j=0;j<16;j++) {
        const y=.8-(j+1)*2.8/16, zz=63+j*5/16;
        box(x,y-.13,zz+5/32,w,.26,5/16,deck);
        box(x,y-.032,zz+.295,w-.04,.067,.046,j%4===0?brass:steel);
      }
    } else if(z0===33) {
      box(47.1,0,z,4.2,.24,d,deck);
      box(57.75,-2.12,z,14.5,.24,d,deck);
      // Inclined ship's ladder. Walk along the rungs in either direction.
      const pitch=Math.atan2(2.12,1.3);
      part(new THREE.BoxGeometry(2.49,.12,3).rotateZ(-pitch).translate(49.76,-1.02,z),dark);
      for(const dz of [-1.32,-.53,.53,1.32])
        part(new THREE.BoxGeometry(2.55,.12,.1).rotateZ(-pitch).translate(49.86,-.91,z+dz),brass);
      for(let i=0;i<=9;i++) pipe(49.2+i*1.3/9,.12-2.12*i/9,z,.055,2.85,'z',steel);
    } else if(x0===45) {
      box(45.225,-.19,z,.45,.24,d,deck);
      const pitch=Math.atan2(1.93,3.55);
      part(new THREE.BoxGeometry(4.04,.18,d,10,1,4).rotateZ(-pitch).translate(47.18,-1.115,z),deck);
    } else box(x,-2.12,z,w,.24,d,deck);
  }
  // Concrete curb, olive enamel, khaki trim and recessed vertical ribs.
  for(const {vertical:v,edge,side,lo,hi,roof} of BUNKER_WALLS) {
    if(edge>=66.6 && v || !v && lo>=66.6) continue;
    const span=hi-lo, mid=(lo+hi)/2;
    const panel=(a,y,w,h,t,inset,c)=>{
      const e=edge+side*(t/2-inset);
      if(v) box(e,y,a,t,h,w,c); else box(a,y,e,w,h,t,c);
    };
    panel(mid,(roof-2.4)/2,span,roof+2.4,.18,0,concrete);
    const y=bunkerFloor(v?edge:mid,v?mid:edge);
    panel(mid,y+.57,span,1.14,.032,.026,olive);
    panel(mid,y+1.19,span,.1,.032,.028,brass);
    panel(mid,y+.1,span,.2,.09,.065,steel);
    for(let a=lo+.33;a<hi-.2;a+=3.05) panel(a,(roof+y)/2,.092,roof-y,.092,.089,steel);
  }
  // Seal the steps in the ceiling between bays.
  box(34,3.6,68,3,.8,.15);
  box(65,2,57,.18,2.4,1.6);
  for(const [x,z,roof,warm] of [
    [34,63,4,1],[34,68.9,3.2],[40,69,3.2,1],[46,69,3.2,1],[51,68,3.2],
    [57,68,3.2,1],[62,68,3.2],[62.5,63,3.2,1],[63,56.8,3.2,1],[62.5,52,3.2],
    [62,48.5,3.2,1],[57,48.5,3.2],[51,48,3.2],[51,54,3.2,1],[51,60,3.2],[51,64.5,3.2,1],
    [47,48.5,3.2,1],[47,34.5,3.2,1],[51,34.5,3.2],[57,34.5,3.2,1],
    [63,34.5,3.2],[63,40,3.2,1],[63,45,3.2],
  ]) lamp(x,z,roof,warm?amber:cool);

  // Coolant mains trace the loop. Valves and the inspection window break
  // up the long faces of the central machinery enclosure.
  for(const x of [49.35,64.65]) {
    for(const [r,y,c] of [[.16,2.6,olive],[.094,2.18,brass]]) {
      pipe(x,y,58.5,r,24.8,'z',c);
      for(let z=47;z<71;z+=2) pipe(x,y,z,r+.04,.082,'z',steel);
    }
  }
  for(const z of [46.4,70.52,33.36]) {
    const start=z===70.52?32.6:z===33.36?45:49;
    pipe((start+65)/2,2.61,z,.135,65-start,'x',olive);
    for(let x=start+.4;x<65;x+=2) pipe(x,2.61,z,.185,.11,'x',steel);
  }
  for(const z of [53,64]) riser(pieces,53.82,-.6,z,-Math.PI/2,ARSENAL.valve);
  for(const x of [53.85,60.15]) {
    const signX=x<57?-1:1;
    box(x,.4,58, .12,3.7,6.4,steel);
    box(x+signX*.07,.4,58,.06,3.46,6.16,dark);
    for(const z of [56.55,59.45]) {
      const center=x+signX*.12;
      part(new THREE.TorusGeometry(1.23,.09,8,32).rotateY(Math.PI/2).translate(center,.37,z),brass);
      for(let j=0;j<10;j++) {
        const a=j*Math.PI/5;
        part(new THREE.BoxGeometry(.075,.98,.33).rotateX(a+.42)
          .translate(center,.37+.68*Math.cos(a),z+.68*Math.sin(a)),olive);
      }
      pipe(center,.37,z,.29,.21,'x',steel);
      pipe(center+signX*.12,.37,z,.14,.05,'x',brass);
      for(let j=-4;j<=4;j++) box(center+signX*.13,.37+j*.24,z,.026,.027,2.55,steel);
    }
  }
  // Rolled steel vault door parked alongside the passage. The brass wheel
  // and yellow jambs make the key room readable from the opposite gallery.
  box(64.84,-.55,55.12,.22,2.9,1.88,steel);
  box(64.70,-.55,55.12,.08,2.52,1.56,olive);
  // Recessed lock pins and diagonal warnings on the parked blast door.
  for(const z of [54.5,55.74]) for(let i=0;i<6;i++) {
    pipe(64.646,-1.62+i*.43,z,.047,.053,'x',steel);
  }
  for(const y of [-1.51,.41]) {
    box(64.64,y,55.12,.045,.17,1.06,dark);
    for(let i=-2;i<=2;i++) part(new THREE.BoxGeometry(.02,.176,.084)
      .rotateX(.5).translate(64.61,y,55.12+i*.2),brass);
  }
  part(new THREE.TorusGeometry(.48,.044,8,24).rotateY(Math.PI/2).translate(64.56,-.55,55.12),brass);
  for(let j=0;j<3;j++) part(new THREE.BoxGeometry(.05,.88,.05).rotateX(j*Math.PI/3).translate(64.56,-.55,55.12),brass);
  for(const z of [56.15,57.85]) box(64.91,-.55,z,.19,2.9,.1,brass);
  plate('BÓVEDA   /   LLAVES',64.86,1.24,57,-Math.PI/2,2.74,.5);
  plate('←  BÓVEDA   ·   SUR  →',53.86,.4,52.85,-Math.PI/2,2.8);
  plate('←  SALIDA SUR',57,-.26,66.12,0);
  plate('CUEVA  →',56,-.26,50.88,Math.PI);
  plate('ESCALA  ↑',61.14,-.14,41,Math.PI/2);
  plate('ARSENAL   03',34,3.45,60.91,Math.PI,2.55);
  for(const [z,label] of [[34.5,'03   ESCALA'],[48.5,'02   ARSENAL']]) {
    for(const side of [-1,1]) {
      const width=z===34.5?1.5:1.3;
      box(45.12,1.32,z+side*(width+.29),.5,4.06,.58,concrete);
      box(44.85,1.4,z+side*(width+.085),.24,3.72,.19,steel);
    }
    box(44.87,3.49,z,.4,.64,3.58,steel);
    plate(label,44.65,3.48,z,-Math.PI/2);
  }
  for(const x of [32.43,35.57]) box(x,2.17,61.09,.23,3.63,.32,steel);
  box(34,3.68,61.07,3.34,.63,.27,steel);
  box(34,.37,61.23,3.01,.58,.44,deck);
  // Raised weapon cradles. Inactive pads are visible while their guns refill.
  for(const {x,y,z} of POWER_GUNS) {
    pipe(x,y+.054,z,.75,.108,'y',steel);
    pipe(x,y+.112,z,.64,.026,'y',dark);
    for(let j=0;j<8;j++) {
      const a=j*Math.PI/4;
      part(new THREE.BoxGeometry(.22,.022,.063).rotateY(a).translate(x+.59*Math.sin(a),y+.136,z+.59*Math.cos(a)),[2.4,1.27,.25]);
    }
  }
  hall.add(interior(pieces,lights,map,({x,y,z})=>y<0?.58+.42*THREE.MathUtils.smoothstep(y-bunkerFloor(x,z),0,.45):1));
  return hall;
}

// The same three meshes move between the board and the ground. Their glow
// is depth tested so it never gives away a key through a wall.
export function buildKeys(scene,reduceMotion) {
  const shape=mergeGeometries([
    new THREE.TorusGeometry(.147,.037,10,24).translate(0,.2,0),
    new THREE.CylinderGeometry(.038,.038,.425,10).translate(0,-.148,0),
    new THREE.CylinderGeometry(.076,.076,.061,12).translate(0,-.023,0),
    ...[-.212,-.32].map(y=>new THREE.BoxGeometry(.125,.056,.067).translate(.083,y,0)),
  ]);
  const gold=new THREE.MeshStandardMaterial({color:0xffce45,metalness:.63,roughness:.22,emissive:0xff9900,emissiveIntensity:.46});
  const cv=document.createElement('canvas'); cv.width=cv.height=128;
  const ctx=cv.getContext('2d'), glow=ctx.createRadialGradient(64,64,0,64,64,64);
  glow.addColorStop(0,'#fffad4'); glow.addColorStop(.21,'#ffcd55a0'); glow.addColorStop(1,'#ff930000');
  ctx.fillStyle=glow;ctx.fillRect(0,0,128,128);
  const mat=new THREE.SpriteMaterial({map:new THREE.CanvasTexture(cv),opacity:.57,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false});
  const items=KEY_HOOKS.map(()=>{
    const m=new THREE.Mesh(shape,gold), halo=new THREE.Sprite(mat);
    m.add(halo); scene.add(m); m.visible=false;
    return {m,halo};
  });
  return (locations,t)=>{
    items.forEach(({m,halo},i)=>{
      const k=locations?.[i];
      m.visible=!!k;
      if(!k) return;
      const [x,y,z,dropped]=k;
      const phase=reduceMotion?0:t*2.4+i;
      m.position.set(x,y+(dropped?.77+.075*Math.sin(phase):1.355),z);
      m.rotation.set(0,dropped?phase+.4:-Math.PI/2,dropped?-.42:0);
      m.scale.setScalar(dropped?1.05:.63);
      halo.scale.setScalar(dropped?1.24+.1*Math.cos(phase):.69);
    });
  };
}
