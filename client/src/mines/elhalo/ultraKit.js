import * as T from 'three';

// Components use the weapon's local frame, muzzle toward -Z.
const parkerized=[.065,.074,.086], gap=[.009,.012,.017], machined=[.26,.284,.31];
const brass=[.71,.324,.062], led=[.01,.77,.85];

export function receivers(G,{B,cyl,ring}) {
  for(const s of [-1,1]) {
    for(const parts of [G.rifle,G.rafaga]){
      // Recessed cassette and captive bolts.
      parts.push(B(.006,.033,.237,s*.054,.048,.013,parkerized),
        B(.005,.011,.155,s*.058,.049,-.004,gap),
        B(.004,.003,.121,s*.061,.046,-.018,machined));
      for(const z of [-.09,.114]){
        parts.push(cyl(.009,.009,.004,12,s*.058,.048,z,gap,'z'),
          cyl(.006,.006,.005,6,s*.061,.048,z,machined,'z'));
      }
    }
    G.rifle.push(B(.014,.05,.093,s*.039,.108,.131,parkerized,.14),
      B(.008,.015,.066,s*.046,.11,.139,gap),
      B(.006,.006,.034,s*.05,.11,.148,brass));
    for(let i=0;i<6;i++) G.rifle.push(B(.007,.023,.009,s*.057,.084,-.309+.012*i,gap,-.39));
    G.escopeta.push(B(.011,.006,.247,s*.031,.05,-.074,parkerized));
    for(let i=0;i<8;i++) G.escopeta.push(B(.008,.018,.007,s*.049,.026,.07+.013*i,gap,-.35));
    for(let i=0;i<3;i++) G.cohetes.push(B(.018,.005,.086,s*.041+.03,.143,-.126+i*.096,parkerized));
  }
  G.rifle.push(B(.066,.047,.134,0,.096,.108,parkerized,-.19),
    B(.086,.011,.103,0,.131,.134,machined,-.047),
    B(.074,.037,.008,0,.111,.19,gap));
  G.rafaga.push(ring(.033,.006,0,.196,.071,parkerized),
    ring(.03,.0015,0,.196,.074,machined),
    cyl(.024,.024,.009,28,0,.244,-.061,gap,'y'),
    cyl(.021,.021,.005,28,0,.25,-.061,machined,'y'));
  for(let i=0;i<28;i++){
    const a=i*Math.PI/14;
    G.rafaga.push(B(.0045,.004,.024,.04*Math.sin(a),.196+.04*Math.cos(a),.034,parkerized,0,0,-a));
  }
  for(let i=0;i<9;i++) G.escopeta.push(B(.048,.007,.009,0,.065,-.391+.021*i,machined));
}

export function slideTrim(B,cyl){
  const trim=[B(.048,.005,.129,0,.022,-.003,gap),
    B(.033,.004,.113,0,.024,.001,parkerized),
    B(.056,.032,.005,0,-.001,.17,gap),
    cyl(.011,.011,.009,16,0,0,.174,parkerized),
    cyl(.006,.006,.009,8,0,0,.176,machined)];
  for(const s of [-1,1]){
    trim.push(B(.004,.004,.197,s*.027,.022,-.006,machined),
      B(.005,.021,.104,s*.036,-.002,-.027,gap),
      B(.003,.011,.088,s*.039,-.001,-.03,parkerized),
      B(.003,.009,.026,s*.041,-.001,-.049,brass),
      B(.006,.005,.003,s*.02,.029,.153,led));
    for(let i=0;i<6;i++) trim.push(B(.007,.03,.006,s*.036,0,.068+i*.015,gap,-.29));
  }
  for(let i=0;i<6;i++) trim.push(B(.027,.003,.005,0,.026,-.042+i*.016,machined));
  return trim;
}

// A physical seven-segment readout. Update only when the magazine changes.
export function roundCounter(gun) {
  const geo=new T.PlaneGeometry(.011,.0024);
  const m=new T.MeshBasicMaterial({color:new T.Color(.05,2.3,2.6)});
  const segments=[];
  for(const offset of [-.011,.011]){
    for(const [x,y] of [[0,2],[1,1],[1,-1],[0,-2],[-1,-1],[-1,1],[0,0]]){
      const bar=new T.Mesh(geo,m);
      bar.position.set(offset+x*.0064,.111+y*.0065,.1945);
      if(x) bar.rotation.z=Math.PI/2;
      gun.add(bar);
      segments.push(bar);
    }
  }
  const masks=[63,6,91,79,102,109,125,7,127,111];
  let last=-1;
  return count=>{
    if(count===last) return;
    last=count;
    m.color.setRGB(...(count<=5 ? [3,.15,.012]:[.05,2.3,2.6]));
    segments.forEach((bar,i)=>{
      const digit=(i<7?Math.floor(count/10):count)%10;
      bar.visible=!!(masks[digit] & (1<<(i%7)));
    });
  };
}

export function wheelKit(parts,paint,x,z,r,width) {
  const sign=Math.sign(x), edge=x+sign*width*.5;
  function add(g,color,spin=true) {
    const piece=paint(g,color);
    if(spin) piece.userData.wheel=1+Number(x>0)+2*Number(z>0);
    parts.push(piece);
  }
  const axle=(radius,d,offset,y,zz,color,n=24)=>add(
    new T.CylinderGeometry(radius,radius,d,n).rotateZ(Math.PI/2)
      .translate(edge+offset*sign,y,zz),color);
  axle(r*.64,.06,.009,r,z,gap);
  axle(r*.49,.068,.014,r,z,machined);
  axle(r*.39,.064,.024,r,z,parkerized);
  axle(r*.21,.09,.031,r,z,machined,8);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    axle(.022,.019,.059,r+r*.307*Math.cos(a),z+r*.307*Math.sin(a),brass,6);
  }
  // Fixed rolled mudguard above the rotating hub.
  add(new T.CylinderGeometry(r+.09,r+.09,width+.056,28,1,true,.291,2.56)
    .rotateZ(Math.PI/2).translate(x,r,z),parkerized,false);
  add(new T.TorusGeometry(r+.09,.026,8,32,2.56).rotateZ(.291).rotateY(Math.PI/2)
    .translate(edge+sign*.028,r,z),machined,false);
}
