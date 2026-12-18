import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { rng, terrain, creekX, creekWaterY, MAP } from '../../../../server/elhalo/map.js';
import { finish } from './townSurfaces.js';

// The meanders leave alternating pockets of gravel, sedges and reed heads.
// Pin each root to the terrain, keeping the ford and doorways open.
export function riverGardens(scene,time,brush) {
  const random=rng(41703);
  const positions=[],colors=[],wind=[];
  function vertex(p,tone,k,bend) {
    positions.push(...p);
    colors.push(tone[0]*k,tone[1]*k,tone[2]*k);
    wind.push(bend);
  }
  const pebble=new T.IcosahedronGeometry(1,0);
  const points=pebble.attributes.position;
  for(let side of [-1,1]) for(let z=-69;z<70;z+=1.4+random()*6) {
    if(Math.abs(Math.abs(z)-53)<7 || Math.abs(z)<4) continue;
    const radius=.54+random()*1.6;
    const green=random()>.24;
    const hue=random();
    const tone=[.16+hue*.26,.29+hue*.091,.047+hue*.04];
    for(let j=0;j<62;j++) {
      const along=z+(random()+random()-1)*radius*1.8;
      const x=creekX(along)+side*(2.2+random()*1.74);
      const ground=terrain(x,along), dy=ground-creekWaterY(along);
      if(dy<-.27 || dy>.74 || MAP.boxes.some(b=>x>b.x0-.12 && x<b.x1+.12 && along>b.z0-.12 && along<b.z1+.12)) continue;
      if(!green || j<18 || dy<-.08) {
        const r=.018+.135*random()**3;
        const stone=random()<.5 ? [.34,.21,.126] : [.51,.398,.31];
        const wet=dy<0 ? .46 : .92;
        const angle=random()*6.28, cs=Math.cos(angle), sn=Math.sin(angle);
        for(let i=0;i<points.count;i++){
          const a=points.getX(i)*r,b=points.getZ(i)*r*.72,h=points.getY(i);
          vertex([x+a*cs-b*sn,ground+h*r*.65,along+b*cs+a*sn],stone,wet*(.67+h*.43),0);
        }
        continue;
      }
      const size=(.17+random()*.37)*(1-.55*Math.abs(along-z)/(radius*1.8));
      for(let k=0;k<12;k++) {
        const a=random()*6.28, dx=Math.cos(a), dz=Math.sin(a);
        const reach=size*random()*.77, height=size*(.73+random()*.5)-reach*.55;
        const w=.007+random()*.014;
        const at=(u,s)=>[x+dx*reach*u*u-dz*w*s,ground-.066+height*u+reach*.23*Math.sin(3.14*u),along+dz*reach*u*u+dx*w*s];
        const l=at(0,-1),r=at(0,1),m=at(.56,-.68),n=at(.56,.68),tip=at(1,0);
        const leaf=random()<.13 ? [.59,.36,.082] : tone;
        for(const p of [l,r,m,m,r,n,m,n,tip]) {
          const high=p===tip, root=p===r||p===l;
          vertex(p,leaf,high?1.48:root ? .23:.88,root?0:high?height:height*.23);
        }
      }
    }
  }
  pebble.dispose();
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('bend',new T.Float32BufferAttribute(wind,1));
  g.computeVertexNormals();
  const m=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
  m.onBeforeCompile=s=>{
    brush?.apply(s,'bend');
    s.uniforms.gust=time;
    s.vertexShader='attribute float bend; uniform float gust;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.x+=bend*(.121*sin(gust*1.73+position.z*2.)+.05*sin(position.x*8.-gust*3.));
    `);
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight+=.13*diffuseColor.rgb;
      #include <opaque_fragment>`);
  };
  const plants=new T.Mesh(g,m);
  plants.receiveShadow=true;
  scene.add(plants);
}

// Round clay pantiles laid in courses, under the same sun as the stucco.
// A cutaway end, wood fascia and three corbels show the depth in profile.
export function lintel(o,parts,paint) {
  const yaw=Math.atan2(o.nx,o.nz), random=rng(Math.floor(o.x*763+o.z*151));
  const width=o.w+.56, count=Math.ceil(width/.18), pitch=width/count;
  const oak=[.176,.083,.043], iron=[.093,.097,.097];
  function piece(g,u,v,d,color,id){
    g.translate(u,v,d).rotateY(yaw).translate(o.x,o.y1,o.z);
    const mesh=paint(g,color);
    mesh.userData.finish=id;
    parts.push(mesh);
  }
  piece(new RoundedBoxGeometry(width,.094,.52,1,.014).rotateX(.19),0,.306,.481,oak,finish.beam);
  piece(new RoundedBoxGeometry(width+.038,.076,.056,1,.01),0,.266,.736,oak,finish.beam);
  for(let i=0;i<count;i++) {
    const clay=[.52+random()*.14,.132+random()*.06,.052+random()*.025];
    const x=(i+.5)*pitch-width*.5;
    const cap=new T.CylinderGeometry(pitch*.51,pitch*.445,.61,12,1,true,0,Math.PI);
    cap.rotateY(Math.PI/2).rotateX(Math.PI/2+.19);
    piece(cap,x,.374,.521,clay,finish.stucco);
    piece(new T.BoxGeometry(pitch,.019,.6).rotateX(.19),x,.366,.52,clay,finish.stucco);
  }
  for(const s of [-1,1]){
    const x=s*(o.w*.5+.068);
    piece(new RoundedBoxGeometry(.107,.68,.089,1,.008),x,-.053,.374,oak,finish.boards);
    piece(new RoundedBoxGeometry(.083,.081,.493,1,.008).rotateX(-.759),x,.046,.532,oak,finish.beam);
    for(const y of [-.315,.178]){
      piece(new T.BoxGeometry(.122,.066,.107),x,y,.376,iron,finish.enamel);
      piece(new T.CylinderGeometry(.019,.019,.023,6).rotateX(Math.PI/2),x,y,.435,[.41,.27,.13],finish.enamel);
    }
  }
}

// Practical fixtures over the counters. The point sources illuminate the
// actual surfaces and characters walking up to them, including at night.
export function stationLights(scene,stations) {
  const bronze=new T.MeshStandardMaterial({color:0x594534,metalness:.64,roughness:.37});
  const diffuser=new T.MeshBasicMaterial({color:new T.Color(3.7,2.62,1.35)});
  const fire=new T.MeshBasicMaterial({color:new T.Color(6,2.27,.29)});
  const flames=[];
  for(const {b,x,y,z} of stations) {
    if (b==='mision') {
      for(const side of [-1,1]){
        const light=new T.PointLight(0xff9d42,1,3.4,1.7);
        light.position.set(x+.46,y+1.56,z+side);
        scene.add(light);
        for(const offset of [-.215,.215]){
          const flame=new T.Mesh(new T.SphereGeometry(.041,12,9),fire);
          flame.position.set(x+.4,y+1.4,z+side*1.005+offset);
          scene.add(flame);
          flames.push({light,flame});
        }
      }
      continue;
    }
    const toward=b==='mansion'||b==='sur' ? -1 : 1;
    const cool=b==='norte'||b==='sur';
    const fixture=new T.Group();
    fixture.position.set(x,y,z);
    fixture.rotation.y=cool ? Math.PI/2 : 0;
    scene.add(fixture);
    const light=new T.PointLight(cool ? 0x98daff : 0xffd493,cool ? 4.5 : 6.2,5,1.65);
    light.position.set(0,2.01,toward*.59);
    fixture.add(light);
    const hood=new T.Mesh(new RoundedBoxGeometry(1.28,.125,.29,2,.033),bronze);
    hood.position.set(0,2.19,toward*.45);
    fixture.add(hood);
    for(const s of [-1,1]){
      const bracket=new T.Mesh(new T.BoxGeometry(.071,.066,1.15),bronze);
      bracket.position.set(s*.45,2.22,-toward*.154);
      fixture.add(bracket);
    }
    const strip=new T.Mesh(new RoundedBoxGeometry(1.14,.052,.174,2,.019),diffuser);
    strip.position.copy(hood.position);
    strip.position.y-=.065;
    fixture.add(strip);
  }
  return t=>{
    for(let i=0;i<flames.length;i++){
      const {light,flame}=flames[i];
      const flicker=.16*Math.sin(t*7+i)+.08*Math.cos(t*17+i*2.4);
      light.intensity=1.38+flicker;
      flame.scale.set(.7,1.81+flicker,.7);
      flame.rotation.z=flicker;
    }
  };
}

// One set of wake uniforms for roadside grass and creek reeds. The first
// three points stay under the player and axles. The rest decay in place.
export function brushField(){
  const points=Array.from({length:9},()=>new T.Vector4(0,0,0,0));
  let cursor=3;
  function push(x,y,z,radius){
    points[cursor].set(x,y,z,radius);
    cursor=cursor===points.length-1 ? 3 : cursor+1;
  }
  function tick(dt,player,jeep) {
    if(player) points[0].set(player.x,player.y,player.z,.76);
    else points[0].w=0;
    for(let i=1;i<=2;i++){
      if (!jeep) { points[i].w=0; continue; }
      const d=i===1 ? 1.13 : -1.13;
      points[i].set(jeep.x+d*Math.sin(jeep.yaw),jeep.y,jeep.z+d*Math.cos(jeep.yaw),1.52);
    }
    for(let i=3;i<points.length;i++) points[i].w=Math.max(0,points[i].w-dt*2.3);
  }
  function apply(shader,weight){
    shader.uniforms.brushPoints={value:points};
    shader.vertexShader='uniform vec4 brushPoints[9];\n'+shader.vertexShader.replace('#include <project_vertex>',`
      if (${weight}>0.) {
        vec2 pushDir=vec2(0.);
        float pressure=0.;
        for(int j=0;j<9;j++){
          vec3 offset=position-brushPoints[j].xyz;
          float r=brushPoints[j].w;
          float falloff=max(0.,1.-dot(offset.xz,offset.xz)/max(.001,r*r));
          float strength=falloff*smoothstep(0.,.4,r)*(1.-smoothstep(.75,1.65,abs(offset.y)));
          pushDir+=strength*offset.xz*inversesqrt(.009+dot(offset.xz,offset.xz));
          pressure=max(pressure,strength);
        }
        transformed.xz+=${weight}*.68*pushDir/max(1.,length(pushDir));
        transformed.y-=${weight}*.71*pressure;
      }
      #include <project_vertex>`);
  }
  return {points,push,tick,apply,clear(){for(const point of points) point.w=0;}};
}
