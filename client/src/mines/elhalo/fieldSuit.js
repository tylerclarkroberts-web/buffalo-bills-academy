// Rigid armour panels in the Blender player's bind coordinates. Build one
// shared suit per cast. A shorter draw range drops fine fittings at distance.
import * as T from 'three';

export function fieldSuit(base,ultra=false,art=null) {
  const positions=[], colors=[], joints=[], dyes=[], main=[], trim=[];
  const shell=[.95,.98,.98,1], rim=[.52,.57,.57,1], seal=[.019,.023,.031], rubber=[.045,.051,.058];
  const steel=[.19,.207,.217], brass=[.68,.31,.048], team=[.66,.71,.72,2], strap=[.51,.45,.39,3];
  let bone=0;
  function tri(a,b,c,col,detail) {
    const n=joints.length;
    for(const p of [a,b,c]) {
      positions.push(...p);
      colors.push(col[0],col[1],col[2]);
      joints.push(bone);
      dyes.push(col[3] || 0);
    }
    (detail ? trim : main).push(n,n+1,n+2);
  }
  function quad(a,b,c,d,col,detail) {
    tri(a,b,c,col,detail);
    tri(a,c,d,col,detail);
  }
  // Cross sections run from the sole upwards. Rows can shift forward,
  // pinch in around a joint or change colour at an exposed bevel.
  function plate(x,rows,col,detail=false) {
    let prev;
    for (const [y,w,front,back,paint] of rows) {
      const cut=Math.min(w*.4,(back-front)*.26);
      const loop=[[x-w+cut,y,front],[x+w-cut,y,front],[x+w,y,front+cut],[x+w,y,back-cut],
        [x+w-cut,y,back],[x-w+cut,y,back],[x-w,y,back-cut],[x-w,y,front+cut]];
      if (prev) for(let i=0;i<8;i++) quad(prev[i],loop[i],loop[(i+1)%8],prev[(i+1)%8],paint||col,detail);
      else for(let i=1;i<7;i++) tri(loop[0],loop[i],loop[i+1],col,detail);
      prev=loop;
    }
    for(let i=1;i<7;i++) tri(prev[0],prev[i+1],prev[i],col,detail);
  }
  const pad=(x,y,z,w,h,d,c,detail=true)=>plate(x,[
    [y-h/2,w/2,z-d/2,z+d/2],[y+h/2,w/2,z-d/2,z+d/2],
  ],c,detail);
  function disc(x,y,z,r,depth,c,detail=true) {
    const g=new T.CylinderGeometry(r,r,depth,12).rotateZ(Math.PI/2).translate(x,y,z);
    const p=g.attributes.position;
    const at=i=>new T.Vector3().fromBufferAttribute(p,g.index.getX(i)).toArray();
    for(let i=0;i<g.index.count;i+=3) tri(at(i),at(i+1),at(i+2),c,detail);
  }
  plate(0,[[.905,.238,-.132,.14],[1.067,.287,-.17,.162],[1.29,.248,-.139,.144],
    [1.715,.338,-.196,.194],[1.857,.312,-.169,.158],[1.95,.143,-.112,.11]],rubber);
  plate(0,[[1.007,.306,-.191,.188],[1.084,.303,-.19,.188]],seal);
  pad(0,1.04,-.192,.161,.077,.041,steel);
  pad(0,1.04,-.215,.105,.045,.012,brass);

  const startHead = joints.length;
  // Two-piece helmet with a continuous curved face shield and a recessed
  // black gasket. The gold gradient is visible in the unlit lobby too.
  plate(0,[[1.947,.124,-.168,.117],[2.015,.176,-.207,.177],[2.147,.204,-.19,.214],
    [2.246,.196,-.167,.175],[2.305,.147,-.127,.129],[2.32,.083,-.07,.084]],rim);
  plate(0,[[2.177,.205,-.218,.203],[2.213,.217,-.24,.204],[2.274,.192,-.175,.171],
    [2.319,.129,-.126,.112]],shell);
  plate(0,[[1.953,.075,-.199,-.139],[1.989,.126,-.235,-.142],[2.047,.153,-.216,-.133]],shell);
  for(let i=-2;i<=2;i++) pad(i*.025,1.994,-.235,.012,.029,.009,seal);
  function visor(y,w,depth,u) {
    return [u*w,y+.014*u*u,-depth+.082*u*u];
  }
  const bands=[
    [2.008,.117,.241],[2.043,.126,.254,seal],[2.061,.145,.263,[.48,.136,.014]],
    [2.109,.178,.269,[.95,.423,.033]],[2.142,.185,.263,[1,.731,.219]],
    [2.15,.185,.262,[1,.88,.54]],[2.176,.185,.254,[.71,.292,.024]],[2.198,.2,.247,seal],
  ];
  for(let j=1;j<bands.length;j++) for(let i=-8;i<8;i++) {
    const edge=(k,n)=>visor(bands[k][0],bands[k][1],bands[k][2],n/8);
    quad(edge(j-1,i),edge(j,i),edge(j,i+1),edge(j-1,i+1),bands[j][3]);
  }
  for (const s of [-1,1]) {
    if (ultra) {
      disc(s*.252,2.092,.003,.022,.009,seal);
      for(let j=0;j<8;j++){
        const a=j*Math.PI*.25;
        disc(s*.235,2.092+.06*Math.sin(a),.003+.06*Math.cos(a),.006,.009,brass);
      }
      // Ceramic mandibles with a stack of recessed intake slats.
      plate(s*.139,[[1.997,.019,-.217,-.156],[2.032,.043,-.228,-.181],
        [2.089,.037,-.207,-.176],[2.103,.025,-.186,-.155]],rim,true);
      for(let j=0;j<4;j++) pad(s*.139,2.026+j*.014,-.229+.0046*j,.044,.006,.014,seal);
      pad(s*.086,2.201,-.237,.053,.009,.014,brass);
    }
    disc(s*.19,2.092,.003,.095,.056,seal,false);
    disc(s*.222,2.092,.003,.073,.021,shell,false);
    disc(s*.236,2.092,.003,.049,.012,steel);
    disc(s*.245,2.092,.003,.027,.01,team);
    plate(s*.151,[[1.986,.023,-.189,-.091],[2.024,.041,-.209,-.064],
      [2.093,.046,-.17,-.048],[2.143,.029,-.141,-.074]],shell);
    pad(s*.161,2.11,-.168,.058,.141,.037,seal,false);
    pad(s*.164,2.035,-.204,.047,.015,.013,seal);
    pad(s*.147,2.195,-.218,.068,.019,.023,team);
    pad(s*.105,2.118,.205,.116,.081,.027,seal);
    for(let i=0;i<3;i++) pad(s*.105,2.095+i*.024,.219,.105,.009,.011,steel);

  }
  pad(0,2.224,-.226,.13,.026,.034,steel);
  for (const x of [-.041,0,.041]) pad(x,2.224,-.246,.022,.009,.01,brass);
  pad(0,2.14,.218,.062,.026,.009,team);

  const endHead = joints.length;
  for (const s of [-1,1]) {
    pad(s*.263,1.055,.006,.108,.132,.255,strap);
    pad(s*.263,1.079,-.13,.087,.028,.019,brass);
  }
  const startLegs=joints.length;
  const legBones=new Set([1,2,base.children[1],base.children[2]]);
  for(let i=0;i<2;i++) {
    const s=i?1:-1, x=base.joints[i+1].x, a=base.joints[i+3].x;
    bone=i+1;
    plate(x,[[.42,.086,-.098,.098],[.573,.101,-.111,.114],[.904,.131,-.125,.117],[1.023,.106,-.11,.106]],seal);
    plate(x,[[.56,.094,-.132,.099],[.604,.121,-.158,.124],[.82,.139,-.142,.128],[.903,.105,-.121,.106]],shell);
    pad(x,.624,-.155,.127,.016,.02,steel);
    pad(x,.652,-.154,.128,.01,.019,rim);
    pad(x+s*.128,.739,.003,.037,.173,.135,rim);
    pad(x+s*.149,.772,.003,.011,.074,.085,team);
    plate(x,[[.832,.144,-.149,.14],[.878,.145,-.148,.138]],strap);
    for(let k=0;k<3;k++) pad(x,.492+k*.022,-.098,.122,.012,.028,rubber);

    if(ultra) {
      pad(x,.71,-.151,.15,.118,.039,rim);
      for(let j=0;j<4;j++) pad(x,.675+j*.023,-.173,.121,.013,.012,seal);
    }
    bone=base.children[i+1];
    if(ultra) {
      plate(x,[[.356,.046,-.171,-.137],[.401,.077,-.196,-.171],[.463,.071,-.186,-.151],
        [.49,.057,-.157,-.126]],rim,true);
      pad(x,.437,-.194,.09,.018,.017,team);
      for(let j=0;j<5;j++) pad(x,.159+j*.027,-.15-.004*j,.047,.009,.019,steel);
    }
    plate(x,[[.075,.087,-.097,.098],[.3,.098,-.112,.114],[.453,.104,-.097,.101]],seal);
    disc(x,.445,.003,.078,.239,steel,false);
    disc(x+s*.121,.445,.003,.051,.015,seal);
    disc(x+s*.131,.445,.003,.022,.012,brass);
    plate(x,[[.349,.071,-.16,-.056],[.406,.108,-.182,-.052],[.477,.114,-.166,-.067],[.515,.078,-.132,-.061]],shell);
    pad(x,.432,-.177,.103,.02,.019,steel);
    plate(x,[[.115,.082,-.119,.085],[.169,.098,-.14,.106],[.306,.118,-.156,.131],[.378,.101,-.13,.107]],rim);
    plate(x,[[.132,.055,-.13,-.089],[.191,.074,-.159,-.098],[.32,.088,-.174,-.099],[.363,.074,-.149,-.083]],shell);
    pad(x,.3,-.175,.094,.012,.009,steel);
    pad(x,.28,-.173,.094,.01,.009,team);
    plate(x,[[.002,.118,-.233,.117],[.036,.128,-.248,.123],[.061,.124,-.241,.124]],seal);
    plate(x,[[.06,.122,-.236,.112],[.113,.114,-.218,.106],[.165,.088,-.106,.088]],strap);
    plate(x,[[.057,.116,-.25,-.119],[.102,.116,-.241,-.12],[.131,.083,-.195,-.116]],shell);
    for(let k=0;k<4;k++) pad(x,.026,-.172+k*.077,.264,.032,.044,rubber);
    pad(x,.094,.105,.132,.046,.033,steel);
    pad(x,.147,-.105,.17,.022,.068,seal);

    bone=i+3;
    plate(a,[[1.5,.072,-.081,.075],[1.7,.083,-.078,.077],[1.857,.082,-.079,.078],[1.91,.06,-.062,.058]],rubber);
    plate(a,[[1.703,.086,-.086,.084],[1.76,.09,-.088,.085],[1.84,.082,-.078,.078],[1.905,.067,-.069,.065]],rubber);
    plate(a,[[1.621,.09,-.091,.09],[1.654,.093,-.094,.092]],team);
    bone=base.children[i+3];
    if(ultra) {
      for(let j=0;j<3;j++) pad(a,1.374+j*.041,-.11,.116,.033,.019,rim);
      pad(a,1.417,-.121,.052,.012,.01,team);
    }
    disc(a,1.538,0,.073,.179,seal,false);
    disc(a+s*.092,1.538,0,.045,.016,steel);
    plate(a,[[1.278,.063,-.085,.043],[1.494,.087,-.093,.092],[1.54,.068,-.07,.07]],seal);
    plate(a,[[1.32,.072,-.103,.051],[1.393,.096,-.103,.081],[1.485,.099,-.112,.092],[1.505,.066,-.084,.077]],shell);
    pad(a+s*.093,1.415,-.01,.024,.102,.119,steel);
    pad(a+s*.107,1.442,-.01,.009,.021,.073,team);
    plate(a,[[1.285,.078,-.118,.046],[1.33,.079,-.112,.056]],strap);
    pad(a,1.234,-.088,.136,.154,.168,seal,false);
    pad(a+s*.055,1.221,-.092,.045,.109,.144,rim);
    for(let k=0;k<4;k++) {
      pad(a,1.177+k*.034,-.171,.113,.03,.063,rubber);
      pad(a+s*.054,1.177+k*.034,-.155,.031,.026,.046,steel);
    }
    pad(a-s*.057,1.259,-.122,.062,.062,.128,rubber);
  }

  const endLegs=joints.length;
  const indices=main.concat(trim);
  const importedNormals=[];
  let nearIndices=indices;
  if(art) {
    // Preserve the procedural suit for distance draws. The replacement
    // parts use the existing bind space and the same dye IDs.
    nearIndices=indices.filter(i=>!(i>=startHead && i<endHead) &&
      !(i>=startLegs && i<endLegs && legBones.has(joints[i])));
    function attach(g,id,x){
      const offset=joints.length;
      const {position,color,dye,normal}=g.attributes;
      for(let i=0;i<position.count;i++){
        positions.push(position.getX(i)+x,position.getY(i),position.getZ(i));
        colors.push(color.getX(i),color.getY(i),color.getZ(i));
        dyes.push(dye.getX(i));
        joints.push(id);
      }
      for(const i of g.index.array) nearIndices.push(i+offset);
      importedNormals.push([normal.array,offset*3]);
    }
    attach(art.casco,0,0);
    for(const id of [1,2]) {
      attach(art.muslo,id,base.joints[id].x);
      attach(art.greba,base.children[id],base.joints[id].x);
    }
  }
  const near=new T.BufferGeometry(), far=new T.BufferGeometry();
  const boneIds=new Uint8Array(joints.length*4), weights=new Uint8Array(joints.length*4);
  joints.forEach((id,i)=>{ boneIds[i*4]=id; weights[i*4]=255; });
  near.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  near.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  near.setAttribute('skinIndex',new T.BufferAttribute(boneIds,4));
  near.setAttribute('skinWeight',new T.BufferAttribute(weights,4,true));
  near.setAttribute('dye',new T.Uint8BufferAttribute(dyes,1));
  near.setIndex(indices);
  near.computeVertexNormals();
  near.computeBoundingSphere();
  for(const [name,attr] of Object.entries(near.attributes)) far.setAttribute(name,attr);
  far.setIndex(near.index);
  if(art) {
    near.setIndex(nearIndices);
    for(const [normals,offset] of importedNormals) near.attributes.normal.array.set(normals,offset);
  }
  far.setDrawRange(0,main.length);
  far.boundingSphere=near.boundingSphere;
  const suit={...base,near,far,sculpted:!!art};
  return suit;
}
