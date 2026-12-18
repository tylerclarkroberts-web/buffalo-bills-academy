import {BufferGeometry, Float32BufferAttribute, Vector3} from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const lining=[.024,.019,.018], leather=[.108,.064,.041], seam=[.26,.152,.075];
const shell=[.118,.145,.158], bevel=[.36,.402,.395], rubber=[.039,.033,.034];

// Closed, released and trigger poses have identical topology. Sweep a
// flattened section perpendicular to each digit and pinch at the joints.
function digit(points,side,thumb) {
  const path=points.map(([x,y,z])=>new Vector3(side*x,y,z).multiplyScalar(.001));
  const xyz=[], colors=[], faces=[], count=12;
  const across=new Vector3(), up=new Vector3(), tangent=new Vector3();
  for(let j=0;j<path.length;j++){
    const center=path[j], radius=points[j][3]*.001;
    tangent.subVectors(path[Math.min(path.length-1,j+1)],path[Math.max(0,j-1)]).normalize();
    if(j===0) across.set(1,0,0);
    up.crossVectors(tangent,across).normalize();
    across.crossVectors(up,tangent).normalize();
    for(let i=0;i<count;i++) {
      const a=2*Math.PI*i/count;
      const v=center.clone().addScaledVector(across,radius*Math.cos(a))
        .addScaledVector(up,radius*Math.sin(a)*(thumb ? 1 : 1.13));
      xyz.push(v.x,v.y,v.z);
      const edge=i===0 || i===6;
      const pad=j===2 || j===3 || j===6;
      colors.push(...(edge ? seam : points[j][4] ? lining : i>6 && pad ? shell : leather));
      if(j===0) continue;
      const n=j*count+i, next=j*count+(i+1)%count;
      faces.push(n-count,next-count,n,n,next-count,next);
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return geo.toNonIndexed();
}

function fingers(side,open,press){
  const pieces=[];
  for(let i=0;i<4;i++){
    const x=(i-1.5)*20, length=[1,1.07,.99,.83][i];
    const spread=open*(i-1.5)*5, pull=i===0 ? 9*press : 0;
    const row=(y,z,r,u,fold=false)=>[x+u*spread,y,-40+z*length+pull*u,r*(i===3?.89:1),fold];
    pieces.push(digit([
      row(3,12,8,0),row(5,2,10,0),row(4,-8,10.5,.1),
      row(1+open*5,-18,10,.25),row(-2+open*8,-22,8.4,.32,true),
      row(-6+open*12,-26,9.6,.4),row(-15+open*18,-30-open*5,9.5,.55),
      row(-23+open*24,-29-open*14,8,.65,true),
      row(-29+open*28,-26-open*23,9,.76),
      row(-34+open*31,-18-open*36,8.4,.91),
      row(-34+open*30,-13-open*45,6,1),
      row(-34+open*29,-10-open*50,0,1),
    ],side,false));
  }
  pieces.push(digit([
    [-19,0,26,13],[-31,0,9,17],[-41,-5,-3,15],
    [-47-open*5,-13,-13,13],[-48-open*10,-21,-19,10,1],
    [-44-open*18,-29,-27,12],[-34-open*30,-35,-31,11],
    [-27-open*38,-36,-31,8],[-23-open*43,-36,-31,0],
  ],side,true));
  return pieces;
}

export function fieldGlove(side,box,orb){
  const base=[
    orb(.043,.026,.061,0,-.002,.002,rubber),
    box(.076,.042,.071,0,0,-.013,lining),
    box(.074,.018,.066,0,.021,.003,shell,-.045),
    box(.056,.005,.034,0,.03,.014,rubber),
    box(.036,.004,.004,0,.033,.014,[.84,.44,.087]),
    box(.06,.045,.036,0,0,.053,rubber),
  ];
  for(let i=0;i<4;i++){
    const x=side*(i-1.5)*.019;
    base.push(box(.018,.016,.032,x,.023,-.033,rubber,.14),
      box(.015,.009,.026,x,.03,-.033,shell,.14),
      box(.012,.004,.005,x,.035,-.039,bevel,.14));
  }
  const build=(open,press)=>mergeGeometries([...base,...fingers(side,open,press)]);
  const glove=build(0,0);
  glove.morphTargetsRelative=true;
  for(const target of [build(1,0),build(0,1)]) {
    for(const key of ['position','normal']){
      const delta=target.attributes[key], rest=glove.attributes[key].array;
      for(let i=0;i<rest.length;i++) delta.array[i]-=rest[i];
      (glove.morphAttributes[key] ||= []).push(delta);
    }
  }
  return glove;
}
