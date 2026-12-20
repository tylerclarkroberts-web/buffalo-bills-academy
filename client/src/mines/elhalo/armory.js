import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LOCKER, STORES, BUNKER_CELLS, BUNKER_WALLS, BUNKER_HEADERS, KEY_HOOKS, bunkerFloor } from '../../../../server/elhalo/bunker.js';

// Linear vertex colours for the southern arsenal only. Muted olive paint,
// gunmetal edging and faded khaki identification bands under utility lamps.
export const ARSENAL = {
  concrete:[.198,.222,.196], deck:[.116,.133,.135], steel:[.069,.084,.087],
  dark:[.018,.024,.022], olive:[.081,.105,.042], brass:[.44,.335,.128],
  amber:[1,.74,.44], cool:[.7,.88,1],
  valve:{iron:[.11,.133,.087], brass:[.39,.29,.11], red:[.54,.052,.022], rust:[.18,.12,.071]},
};
const {concrete,deck,steel,dark,olive,brass,amber,cool}=ARSENAL;

// Permanent stores, field beds, signals and diesel backup. Everything fits
// against the walls so the marked lanes remain clear for a full squad.
function furnish({box,pipe,part,plate}) {
  const ivory=[.59,.59,.44], canvas=[.205,.225,.123], red=[.49,.056,.028];
  const screen=[.036,.36,.284], phosphor=[1.12,2.4,1.5];
  function crate(x,y,z) {
    box(x,y+.33,z,1.29,.66,.84,olive);
    box(x,y+.66,z,1.32,.095,.86,canvas);
    for(const dx of [-.44,.44]) {
      box(x+dx,y+.36,z,.066,.724,.89,steel);
      box(x+dx,y+.53,z,.11,.14,.92,brass);
    }
    for(const s of [-1,1]) {
      box(x,y+.4,z+s*.43,.41,.14,.038,dark);
      box(x,y+.39,z+s*.46,.31,.042,.04,steel);
      for(let i=-1;i<2;i++) box(x+i*.068,y+.183,z+s*.427,.042,.07,.02,ivory);
    }
  }
  function locker(x,z) {
    box(x,-.8,z,.76,2.4,.74,steel);
    box(x,-.79,z+.373,.709,2.3,.058,olive);
    for(let j=0;j<6;j++) box(x,.124-j*.059,z+.413,.43,.026,.027,dark);
    box(x-.234,-.78,z+.43,.048,.22,.08,brass);
    box(x,-.37,z+.413,.21,.087,.025,ivory);
  }
  function consoleAt(x,y,z) {
    box(x,y+.52,z,2.24,1.04,.91,steel);
    box(x,y+1.04,z,2.36,.1,1.02,dark);
    box(x,y+1.65,z-.18,2.16,1.13,.46,olive);
    box(x-.27,y+1.65,z+.054,1.38,.925,.07,dark);
    box(x-.27,y+1.65,z+.09,1.25,.8,.027,screen);
    for(let i=0;i<3;i++) part(new THREE.TorusGeometry(.111*(i+1),.008,4,24)
      .translate(x-.27,y+1.65,z+.112),phosphor);
    box(x-.176,y+1.76,z+.125,.012,.29,.015,ivory);
    for(let i=0;i<6;i++) {
      box(x+.724,y+1.29+i*.134,z+.074,.4,.103,.075,dark);
      for(const dx of [.62,.74,.86]) box(x+dx,y+1.29+i*.134,z+.123,.053,.04,.02,
        (i+dx*5)%3<1?phosphor:brass);
      box(x-.65+i*.24,y+1.123,z+.29,.14,.07,.14,i===0?red:canvas);
    }
    for(const dx of [-.56,.56]) {
      box(x+dx,y+.5,z+.46,1.01,.81,.06,olive);
      for(let i=0;i<6;i++) box(x+dx,y+.3+i*.076,z+.494,.68,.035,.023,dark);
    }
  }

  // Communications station with twin radar screens, battery bank and field cases.
  for(const [x,y,z] of STORES.consoles) consoleAt(x,y,z);
  plate('TRANSMISIONES   /   03',51.75,.94,-1.94,0,4.4,.6);
  for(const [x,z,n] of STORES.lockers) for(let j=0;j<n;j++) locker(x+j*.806,z);
  plate('SALIDA 03    ←    CUEVA',48.5,.26,8.91,Math.PI,3.5);
  for(const x of [51.32,54.68]) {
    pipe(x,2.46,16,.146,14,'z',olive);
    for(let j=10;j<=22;j+=2) pipe(x,2.46,j,.184,.14,'z',brass);
  }
  // Steel bunks with folded blankets, ready lockers and the medic's cabinet.
  for(const z of STORES.bunks) {
    for(const dx of [-.43,.43]) for(const dz of [-1.09,1.09])
      pipe(48.74+dx,-.82,z+dz,.044,2.36,'y',steel);
    for(const y of [-1.58,-.29]) {
      box(48.74,y,z,.99,.114,2.29,steel);
      box(48.74,y+.134,z,.9,.19,2.12,canvas);
      box(48.74,y+.28,z-.7,.72,.144,.48,ivory);
      box(48.74,y+.259,z+.65,.92,.089,.68,olive);
      box(48.74,y+.309,z+.42,.91,.016,.058,brass);
    }
  }
  plate('DORMITORIO   B',59.4,1.18,23.05,0,3.37);
  box(64.78,-.35,32.7,.4,1.05,.94,ivory);
  box(64.569,-.35,32.7,.036,.59,.172,red);
  box(64.567,-.35,32.7,.038,.17,.59,red);
  plate('BÓVEDA   →',64.95,.66,32.7,-Math.PI/2,2.4);

  // Fuel drums and strapped ammunition cases in the recessed supply bays.
  for(const [x,y,z,n] of STORES.crates) for(let j=0;j<n;j++) crate(x,y+.72*j,z);
  for(const [x,z] of STORES.drums) {
    pipe(x,-1.42,z,.417,1.16,'y',olive);
    for(const y of [-1.96,-1.74,-1.1,-.85]) pipe(x,y,z,.439,.046,'y',steel);
    pipe(x,-1.42,z,.422,.165,'y',brass);
    pipe(x+.18,-.81,z,.071,.07,'y',dark);
  }
  plate('DEPÓSITO   /   RESERVA  90 DÍAS',51.24,.64,88.9,Math.PI,5.2,.61);
  plate('←  SALIDA 01',43.05,2.46,84,Math.PI/2,2.7);

  // Sub-river gallery. Red mains, bypass valves, oil radiators and generators.
  for(const z of [86.34,93.66]) {
    pipe(9.5,-2.91,z,.212,26,'x',red);
    for(let x=-3;x<22;x+=2.3) pipe(x,-2.91,z,.263,.128,'x',steel);
  }
  for(const z of [89,91]) {
    const s=z===89?-1:1;
    for(let j=0;j<4;j++) {
      const x=6.5+j*2.67;
      box(x,-5.12,z+s*.13,2.44,2.72,.25,steel);
      box(x,-5.12,z+s*.28,2.12,2.39,.09,dark);
      for(let k=-5;k<=5;k++) box(x+k*.178,-5.22,z+s*.33,.073,1.83,.119,olive);
      box(x,-4.08,z+s*.34,1.69,.13,.108,brass);
      box(x+.77,-4.075,z+s*.401,.083,.07,.02,phosphor);
    }
  }
  plate('GRUPO ELECTRÓGENO   /   -2',20,-3.54,80.06,0,4.9,.56);
  plate('← 01   •   02  →',1,-4.48,86.05,0,3.3);
  for(const [x,y,z] of [[0,-6.5,93.87],[20,-6.5,93.87]]) {
    box(x,y+1.49,z,1.63,2.94,.19,steel);
    for(let j=-1;j<=1;j++) {
      pipe(x+j*.46,y+1.46,z-.19,.12,2.87,'y',j?olive:red);
      for(const h of [.38,2.6]) pipe(x+j*.46,y+h,z-.19,.158,.18,'y',brass);
    }
    part(new THREE.TorusGeometry(.349,.042,8,20).translate(x,y+1.52,z-.4),red);
    for(let i=0;i<3;i++) part(new THREE.BoxGeometry(.7,.052,.053).rotateZ(i*Math.PI/3).translate(x,y+1.52,z-.4),red);
  }
  plate('SALIDA  01   ↑',-12.87,-.27,91.94,Math.PI,2.55);
  box(-12.5,4.59,81,3.12,.82,.16,olive);
  plate('↓   ARSENAL   /   -2',-12.5,4.57,80.91,Math.PI,2.73,.48);
  plate('←     02     →',4.94,-4.48,90,-Math.PI/2,1.85);
  plate('↑   BÓVEDA',55.9,-.16,84,-Math.PI/2,3.09,.75);
}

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
    // A solid mounting plate clears the reinforcing ribs and covers their edges.
    const dx=Math.sin(yaw),dz=Math.cos(yaw);
    part(new THREE.BoxGeometry(w+.07,h+.07,.26).rotateY(yaw).translate(x-.02*dx,y,z-.02*dz),steel);
    const mesh=sign([text],w,h,{bg:'#1b2119',fg:'#e6dfbb',font:'bold 45px monospace',px:512});
    mesh.name=text;
    mesh.position.set(x+.12*dx,y,z+.12*dz);mesh.rotation.y=yaw;hall.add(mesh);
  }
  function lamp(x,z,y,tint) {
    const bulb=tint===cool?[1.85,2.6,3.7]:[3.1,1.9,.72];
    box(x,y-.07,z,1.26,.14,.42,steel);
    for(const dz of [-.09,.09]) box(x,y-.17,z,1.11,.075,.11,bulb);
    for(const dx of [-.49,0,.49]) box(x+dx,y-.2,z,.025,.028,.37,dark);
    lights.push({p:new THREE.Vector3(x,y-.54,z),r:7.7,k:2.85,tint});
  }
  // The collision uses a continuous slope through the centres of the treads.
  // End faces of the risers sit below the next tread, including on ascent.
  for(const cell of BUNKER_CELLS) {
    const {x0,x1,z0,z1,roof,axis,y,endY}=cell;
    if(x0===66.6) continue; // furnished vault
    const x=(x0+x1)/2,z=(z0+z1)/2,w=x1-x0,d=z1-z0;
    box(x,roof+.12,z,w,.24,d);
    if(!axis) {
      box(x,y-.12,z,w,.24,d,deck);
      continue;
    }
    const east=axis==='x', run=east?w:d, span=east?d:w;
    const steps=Math.ceil(Math.abs(y-endY)/.18), tread=run/steps;
    const rise=(endY-y)/steps;
    for(let j=0;j<steps;j++) {
      const at=(east?x0:z0)+(j+.5)*tread, top=y+rise*(j+.5);
      const lip=at-Math.sign(rise)*(tread/2-.013);
      const band=j%4===0?brass:steel;
      if(east) {
        box(at,top-.14,z,tread,.28,span,deck);
        box(lip,top-.024,z,.046,.06,span-.05,band);
      } else {
        box(x,top-.14,at,span,.28,tread,deck);
        box(x,top-.024,lip,span-.05,.06,.046,band);
      }
    }
    // Two continuous handrails and plugged steel stanchions.
    for(const s of [-1,1]) {
      const dx=east?0:s*(span/2-.14), dz=east?s*(span/2-.14):0;
      const rail=new THREE.CylinderGeometry(.046,.046,Math.hypot(run,endY-y),10,6);
      if(east) rail.rotateZ(-Math.atan2(run,endY-y)); else rail.rotateX(Math.atan2(run,endY-y));
      part(rail.translate(x+dx,(y+endY)/2+.96,z+dz),brass);
      for(let j=0;j<=4;j++) {
        const t=.03+.94*j/4;
        pipe(x+dx+(east?run:0)*(t-.5),y+t*(endY-y)+.4,z+dz+(east?0:run)*(t-.5),.04,1.12,'y',steel);
      }
    }
  }
  for(const {vertical:v,edge,side,lo,hi,roof,cell} of BUNKER_WALLS) {
    if(cell.x0===66.6) continue;
    // Stop at the inside corner of the vault liner. Its reveal owns the
    // last 30 cm on both jambs, so the two faces never occupy the same plane.
    const end=cell.x0===65 && cell.z0===56.2 ? hi-.3 : hi;
    const span=end-lo, mid=(lo+end)/2;
    const panel=(a,y,w,h,t,inset,c)=>{
      const e=edge+side*(t/2-inset);
      if(v) box(e,y,a,t,h,w,c); else box(a,y,e,w,h,t,c);
    };
    const floor=a=>bunkerFloor(v?edge:a,v?a:edge,cell);
    const low=Math.min(floor(lo),floor(end))-.24;
    panel(mid,(roof+low)/2,span,roof-low,.18,0,concrete);
    const runs=cell.axis?Math.ceil(span/.45):1;
    for(let j=0;j<runs;j++) {
      const w=span/runs,a=lo+w*(j+.5),y=floor(a);
      panel(a,y+.49,w,1.3,.032,.026,olive);
      panel(a,y+1.19,w,.1,.032,.028,brass);
      panel(a,y+.034,w,.32,.09,.065,steel);
    }
    for(let a=lo+.33;a<end-.2;a+=3.05) {
      const y=floor(a);
      panel(a,(roof+y)/2,.092,roof-y,.092,.089,steel);
    }
  }
  for(const {vertical,edge,lo,hi,y,roof} of BUNKER_HEADERS) {
    const mid=(lo+hi)/2;
    box(vertical?edge:mid,(roof+y)/2,vertical?mid:edge,vertical?.15:hi-lo,roof-y,vertical?hi-lo:.15);
  }

  for(const [x,z,roof,warm] of [
    [51,68,3.2],[57,68,3.2,1],[62,68,3.2],[62.5,63,3.2,1],[63,56.8,3.2,1],[62.5,52,3.2],
    [62,48.5,3.2,1],[57,48.5,3.2],[51,48,3.2],[51,54,3.2,1],[51,60,3.2],[51,64.5,3.2,1],
    [47,48.5,3.2,1],[39,2,3.9,1],[43,2,3.9],[48,2,3.2],[53,2,3.2,1],[53,7,3.2],
    [53,12,3.2,1],[53,17,3.2],[53,22,3.2,1],[52,27,3.2],[52,32,3.2,1],[57,29,3.2],
    [62,26,3.2,1],[63,32,3.2],[63,38,3.2,1],[63,44,3.2],
    [-15,78,5],[-10,78,5,1],[-12.5,83,5],[-12.5,90,1.15,1],
    [-2,90,-2.4],[3,90,-2.4,1],[8,87.5,-2.4],[13,87.5,-2.4,1],
    [8,92.5,-2.4,1],[13,92.5,-2.4],[20,91,-2.4],[20,86,-2.4,1],[20,82,-2.4],
    [26,84,-2.4],[31,84,-2.4,1],[41,84,1.9],[46,84,3.2,1],[51,86,3.2],[52,81,3.2,1],[51,75,3.2],
  ]) lamp(x,z,roof,warm?amber:cool);
  for(const [x,y,z] of [[-12.5,1,86.8],[-8,-2,90],[36,-2.7,84],[39,-1.3,84]]) {
    lights.push({p:new THREE.Vector3(x,y,z),r:5.6,k:2.1,tint:amber});
  }
  // Coolant mains trace the loop. Valves and the inspection window break
  // up the long faces of the central machinery enclosure.
  for(const x of [49.35,64.65]) {
    for(const [r,y,c] of [[.16,2.6,olive],[.094,2.18,brass]]) {
      pipe(x,y,58.5,r,24.8,'z',c);
      for(let z=47;z<71;z+=2) pipe(x,y,z,r+.04,.082,'z',steel);
    }
  }
  for(const z of [46.4,70.52]) {
    const start=49;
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
  plate('←  BÓVEDA   ·   SUR  →',53.86,1.48,52.85,-Math.PI/2,2.8);
  plate('←  SALIDA SUR',57,-.26,66.12,0);
  plate('CUEVA  →',56,-.26,50.88,Math.PI);
  plate('03    ↑    MANDO',61.14,-.14,41,Math.PI/2);
  plate('01    ↓    DEPÓSITO',49.1,-.22,73.4,Math.PI/2,2.8);
  // La Armería. The hooks share the server's pickup positions.
  const { slots, y, z } = LOCKER;
  const mid=(slots[0]+slots.at(-1))/2, width=slots.at(-1)-slots[0]+.72;
  box(mid,y+1.17,z-.31,width,2.16,.1,olive);
  for(const h of [.29,1.85]) box(mid,y+h,z-.21,width,.13,.12,steel);
  for(const x of slots) {
    box(x,y+1.06,z-.23,.045,1.54,.07,dark);
    box(x,y+1.72,z-.12,.095,.08,.28,brass);
    box(x,y+.34,z-.08,.32,.09,.34,steel);
  }
  for(const x of [68,72.4]) lamp(x,26,3.2,amber);
  lamp(mid,31,3.2,cool);
  plate('ARMERÍA',mid,y+2.7,z-.3,0,2.6,.54);
  plate('ARMERÍA',64.86,1.85,29,-Math.PI/2);
  furnish({box,pipe,part,plate});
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
