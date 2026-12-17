import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DAM, damPoint } from '../../../../server/elhalo/map.js';

// Local to the lake so every float follows the falling waterline. Keep the
// warning line anchored, with loose, waterlogged wood drifting behind it.
function floats(lake,lowEnd) {
  const color = (g,hex) => {
    const c=new THREE.Color(hex);
    const a=new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
    for (let i=0;i<a.count;i++) a.setXYZ(i,c.r,c.g,c.b);
    return g.setAttribute('color',a);
  };
  const cone = (r1,r2,h,y,hex) => color(new THREE.CylinderGeometry(r1,r2,h,12).translate(0,y,0),hex);
  const buoy = mergeGeometries([
    cone(.38,.27,.32,.04,0x9d3616), cone(.39,.39,.06,.2,0x4d3a30),
    cone(.22,.33,.22,.34,0xe4621c), cone(.14,.17,.23,.53,0xf6e9c6),
    cone(.14,.14,.18,.73,0xea5716), cone(.14,.14,.19,.91,0xf5e6c8),
    cone(.16,.16,.056,1.03,0x583c28), cone(.086,.095,.155,1.13,0xffc238),
    color(new THREE.TorusGeometry(.115,.019,5,10).translate(0,1.24,0),0x42362e),
    color(new THREE.TorusGeometry(.45,.019,4,20).rotateX(Math.PI/2).translate(0,.014,0),0x97b9aa),
  ]);
  const log = mergeGeometries([
    color(new THREE.CylinderGeometry(.092,.135,1.74,7).rotateZ(1.52),0x654732),
    color(new THREE.CylinderGeometry(.093,.093,.022,7).rotateZ(1.52).translate(-.874,.044,0),0xc79764),
    color(new THREE.CylinderGeometry(.029,.061,.57,6).rotateZ(.94).translate(-.39,.18,0),0x785236),
    color(new THREE.CylinderGeometry(.02,.05,.45,6).rotateX(.75).translate(.38,.11,.12),0x59412e),
  ]);
  const mat = new THREE.MeshLambertMaterial({vertexColors:true});
  const group = [];
  function add(g,a,offset,scale) {
    const r = DAM.rf+DAM.road+offset;
    const x = r*Math.sin(a), z = -r*Math.cos(a);
    const m = new THREE.Mesh(g,mat);
    m.scale.setScalar(scale);
    lake.add(m);
    group.push({m,x,z,phase:group.length*2.39,loose:g===log});
  }
  for (let i=-3;i<=3;i++) add(buoy,i*.109,7.4+.36*Math.sin(i*3.7),1.18);
  for (let i=0;i<(lowEnd?5:10);i++) add(log,.32*Math.sin(i*4.73+.53),2.7+(i*7.73)%18,.53+(i*.38)%1);
  return t => {
    for (const {m,x,z,phase,loose} of group) {
      const wave = Math.sin(t*1.38+phase), drift = loose ? .84 : .042;
      m.position.set(x+drift*Math.sin(t*.2+phase),.04*wave,z+drift*Math.cos(t*.26+phase));
      m.rotation.set(.058*wave,phase+drift*Math.sin(t*.135+phase),.068*Math.cos(t*1.14+phase));
    }
  };
}

// One surface behind the crest. Reflect the intake towers analytically so a
// phone can show their broken silhouettes without rendering a second scene.
export function reservoir(scene, tex, lowEnd, reduced) {
  const inner = DAM.rf + DAM.road - .3;
  const g = new THREE.RingGeometry(inner, 168, lowEnd ? 56 : 96, 12, Math.PI/2-1.15, 2.3).rotateX(-Math.PI/2);
  const p = g.attributes.position;
  for (let i=0;i<p.count;i++) {
    // Keep the water behind the rock that carries the mine under the west bank.
    if (Math.abs(p.getX(i)) > 25) p.setZ(i,Math.min(p.getZ(i),-53.5));
  }
  const clock = {value:0}, night = {value:0};
  const mat = new THREE.MeshBasicMaterial();
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{
      chopMap:{value:tex.currents}, windTime:clock, dusk:night,
      intakes:{value:[-.22,.22].map(a=>new THREE.Vector2(...damPoint(a,DAM.crest,-16)))},
    });
    shader.vertexShader = 'varying vec3 lakePos;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
        lakePos = (modelMatrix * vec4(position,1.)).xyz;`);
    shader.fragmentShader = `
      varying vec3 lakePos;
      uniform sampler2D chopMap;
      uniform vec2 intakes[2];
      uniform float windTime,dusk;
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      vec2 q = lakePos.xz;
      vec3 view = normalize(cameraPosition-lakePos);
      float t = windTime;
      vec3 swell = texture2D(chopMap,q*.048+vec2(.017,-.008)*t).rgb-.5;
      vec3 chop = texture2D(chopMap,q*vec2(.12,.29)+swell.xy*.16-vec2(.031,.017)*t).rgb-.5;
      vec2 slope = swell.xy*.32 + chop.xy*.54;
      vec3 n = normalize(vec3(slope.x,1.,slope.y));
      vec3 ray = reflect(-view,n);
      float edge = 1.-clamp(dot(n,view),0.,1.);
      float horizon = 1.-smoothstep(.0,.48,abs(ray.y));
      vec3 sky = mix(vec3(.08,.24,.46), vec3(.94,.43,.29), horizon);
      sky = mix(sky,vec3(.032,.068,.15),dusk);
      float contact = 0.;
      for(int i=0;i<2;i++){
        vec2 d = intakes[i]-q;
        float along = dot(d,ray.xz)/max(.001,dot(ray.xz,ray.xz));
        float height = along*ray.y+lakePos.y;
        float width = length(d-along*ray.xz);
        float tower = (1.-smoothstep(1.74,2.18,width))*step(0.,along)*(1.-smoothstep(31.,32.6,height));
        sky = mix(sky,vec3(.29,.25,.21)*(.65+.35*width)*(1.-.84*dusk),tower);
        contact = max(contact,1.-smoothstep(1.96,2.77,length(d)));
      }
      vec3 deep = mix(vec3(.015,.17,.19),vec3(.003,.027,.05),dusk);
      vec3 col = mix(deep*(.94+swell.b*.51),sky,.12+.78*pow(edge,3.));
      float glint = pow(max(0.,dot(ray,normalize(vec3(-.58,.28,-.76)))),115.);
      col += vec3(1.,.74,.47)*glint*(.6+chop.b)*(1.-dusk);
      float lace = smoothstep(.03,.22,chop.b+swell.g);
      col = mix(col,vec3(.59,.72,.69)*(1.-.76*dusk),contact*lace*.7);
      diffuseColor.rgb = col;
    `);
  };
  const lake = new THREE.Mesh(g,mat);
  lake.position.set(DAM.cx,DAM.crest-1,DAM.cz);
  const drift = floats(lake,lowEnd);
  scene.add(lake);

  // A low, broken far shore keeps a sense of scale across the open water.
  const shore = new THREE.PlaneGeometry(1,1,96,3);
  const v = shore.attributes.position, uv = shore.attributes.uv;
  for (let i=0;i<v.count;i++) {
    const a = v.getX(i)*2.4, j = Math.floor(i/97);
    const r = 137 - 27*Math.abs(a) + 6*Math.sin(a*16) + j*3;
    const h = 1.7*Math.sin(12*a) + .7*Math.sin(37*a) + .55*Math.cos(91*a);
    const y = [18,24+h*.36,27+h,23+h][j];
    v.setXYZ(i,DAM.cx+115*a,y,DAM.cz-r);
    uv.setXY(i,16*a,y*.18);
  }
  shore.computeVertexNormals();
  scene.add(new THREE.Mesh(shore,new THREE.MeshLambertMaterial({map:tex.rock,color:0x97735e,side:THREE.DoubleSide})));
  function tickLake(t,k) {
    clock.value = reduced ? 0 : t;
    drift(clock.value);
    night.value = k;
  }
  return {lake,tickLake};
}
