import * as T from 'three';
import { decorateBunker } from './winterBunker.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GATEHOUSE, MAP, terrain, rng, BUILDINGS, OPENINGS } from '../../../../server/elhalo/map.js';
import { TRACK_LIFE, TRACK_LIMIT } from '../../../../server/elhalo/winter.js';

const gold = 0xffcc42, red = 0xe6263c, pine = 0x086043, white = 0xf5faff;
const colors = [red, gold, 0x36ffaf, 0x59aeff, 0xff76ab];

// Combine small painted parts per joint, so ornaments don't each cost a draw.
export function parts() {
  const batch = [];
  function add(shape, color, x, y, z, tilt = 0) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.rotateZ(tilt).translate(x,y,z);
    g.deleteAttribute('uv');
    const a = new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
    const c = new T.Color(color);
    for (let i=0;i<a.count;i++) a.setXYZ(i,c.r,c.g,c.b);
    g.setAttribute('color',a);
    batch.push(g);
  }
  return {
    add,
    rod(color, from, to, width, tip=width) {
      const a=new T.Vector3(...from), b=new T.Vector3(...to);
      const shaft=new T.CylinderGeometry(tip,width,a.distanceTo(b),6);
      shaft.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),b.sub(a).normalize()));
      add(shaft,color,...a.lerp(new T.Vector3(...to),.5).toArray());
    },
    box: (c,x,y,z,w,h,d,r) => add(new T.BoxGeometry(w,h,d),c,x,y,z,r),
    ball: (c,x,y,z,r,h=r,d=r) => add(new T.SphereGeometry(1,9,6).scale(r,h,d),c,x,y,z),
    cone: (c,x,y,z,r,h,t) => add(new T.ConeGeometry(r,h,9),c,x,y,z,t),
    finish(parent, mat = new T.MeshLambertMaterial({vertexColors:true})) {
      const mesh = new T.Mesh(mergeGeometries(batch), mat);
      parent.add(mesh);
      return mesh;
    }
  };
}

export function frost(material, active, surface = 'town') {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  const rim = surface==='rim', capped=rim || surface==='track';
  // Loose sandstone and the canyon walls share this material. Only the rim has crest data.
  if (rim) material.defaultAttributeValues={snowCap:[-10]};
  material.customProgramCacheKey = () => key + '-frost-' + surface;
  material.onBeforeCompile = function(shader, renderer) {
    before.call(this,shader,renderer);
    shader.uniforms.uChristmas = active;
    shader.uniforms.uSnowDay = active.day;
    const varyings = 'varying vec3 vSnowPos; varying float vSnowSlope, vCap;\n';
    shader.vertexShader = (capped?'attribute float snowCap;\n':'') + varyings + shader.vertexShader.replace('void main() {',`void main() {
      vSnowPos = position; vSnowSlope = normal.y; vCap = ${capped?'snowCap':'-10.'};`);
    shader.fragmentShader = 'uniform float uChristmas, uSnowDay; ' + varyings +
      // Sediment replaces Three's normal-map chunk and the road paints over it.
      // Apply snow once both have finished but before lighting is evaluated.
      shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        if (uChristmas > .5 && vSnowPos.y > -2.4) {
          vec2 grain = floor(vSnowPos.xz*74.);
          float n = fract(sin(dot(grain,vec2(12.9898,78.233)))*43758.5453);
          float cover = smoothstep(.49,.91,vSnowSlope+.075*(n-.5));
          vec3 snow = vec3(.74,.86,1.)*(.95+.06*n);
          ${surface==='town' ? `
            if (vSnowPos.x > ${GATEHOUSE.x0} && vSnowPos.x < ${GATEHOUSE.x1} &&
                vSnowPos.z > ${GATEHOUSE.z0.toFixed(2)} && vSnowPos.z < ${GATEHOUSE.z1} &&
                vSnowPos.y > ${(GATEHOUSE.y-1).toFixed(2)} && vSnowPos.y < ${GATEHOUSE.y+GATEHOUSE.h}) cover=0.;
          ` : ''}
          ${surface==='track' ? `
            // Drifts catch the gravel shoulders and break up over worn ties.
            vec2 p=vSnowPos.xz;
            float drift=.13*sin(dot(p,vec2(2.7,.93)))+.11*sin(dot(p,vec2(-4.1,5.7)))+.2*(n-.5);
            cover=smoothstep(.27,.94,vCap+drift)*smoothstep(.35,.88,abs(vSnowSlope));
            snow*=.89+.1*drift;
          ` : ''}
          ${rim || surface==='hills' ? `
            vec2 q=vSnowPos.xz;
            float drift=.52*sin(dot(q,vec2(1.06,.72)))+.27*cos(dot(q,vec2(-1.8,2.51)))
                       +.15*sin(q.x*6.+q.y*3.71)+.11*n;
            float depth=${rim?'max(vCap,(vSnowPos.y-26.)*.55)':'(vSnowPos.y-8.)*.37'} + drift + .74*vSnowSlope;
            cover=max(cover,smoothstep(-.18,.32,depth));
            snow*=.91+.06*drift+.085*max(0.,vSnowSlope);` : '' }
          ${surface==='tiles' ? `
            // Powder follows the ridges of the old clay tiles. Leave the fascia exposed.
            float tile = dot(diffuseColor.rgb,vec3(.6,.3,.1));
            snow *= .83+.32*tile+.035*sin(vSnowPos.x*1.6+vSnowPos.z*.52);` : '' }
          ${surface==='ground' ? `
            // Keep the canyon's gravel, paired wheel ruts and packed shoulders under the powder.
            vec2 drift = gu * mat2(.04,-.08,.09,.27);
            float ridge = texture2D(tSand, drift + cd.r*.05).g;
            snow *= .79 + .21*ridge + .15*cs.r + .10*cd.g;
            snow *= mix(vec3(1.),vec3(.77,.84,.91)*rut,onRoad);
            ${shader.uniforms.contactMap?'snow *= 1. - texture2D(contactMap, gu/160.+.5).r;':''}
            snow += .32 * step(.988,n) * uSnowDay;
            cover = 1.;` : '' }
          diffuseColor.rgb = mix(diffuseColor.rgb,snow,cover);
        }`);
  };
}

// Folded fans of needles and smaller, broken shelves of snow share a single mesh.
function firGeometry(group) {
  const xyz=[], paint=[];
  const color=new T.Color();
  function face(a,b,c,tone) {
    xyz.push(...a,...b,...c);
    color.setHex(tone);
    for(let i=0;i<3;i++) paint.push(color.r,color.g,color.b);
  }
  function finish() {
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(paint,3));
    geo.computeVertexNormals();
    const firs=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
    group.add(firs);
  }
  return {face,finish};
}

function trees(group, spans, day) {
  const wood=parts(), lights=parts(), random=rng(1225), {face,finish}=firGeometry(group);
  const bulbs=[], tints=[], glow=new T.Color();
  function bulb(color,x,y,z,r) {
    lights.ball(color,x,y,z,r,r*1.3,r);
    bulbs.push(x,y,z);
    glow.setHex(color);
    tints.push(glow.r,glow.g,glow.b);
  }
  function tree(x,y,z,h) {
    wood.rod(0x593224,[x,y-.12,z],[x,y+h*.94,z],h*.047,h*.012);
    const polar=(angle,r,level)=>[x+h*r*Math.sin(angle),y+h*level,z+h*r*Math.cos(angle)];
    for(let i=0;i<7;i++) {
      const r=.248-.031*i, level=.17+i*.109, n=16-i, da=2*Math.PI/n;
      const hub=[x,y+h*(level+.21-i*.012),z];
      const shade=[0x075036,0x154539,0x0d634d,0x135843];
      for(let j=0;j<n;j++) {
        const a=j*da+i*1.42, reach=r*(.87+.21*random()), tip=level+.04*random();
        const left=polar(a-da*.75,r*.74,tip+.01), right=polar(a+da*.75,r*.74,tip+.01);
        const end=polar(a,reach,tip-.032), fold=polar(a,reach*.74,tip+.055);
        face(hub,left,fold,shade[(j+i)%4]);
        face(hub,fold,right,shade[(j+1)%4]);
        face(fold,left,end,0x0b4934);
        face(fold,end,right,0x126549);
        face(left,right,end,0x052e2b);
        // Sprays break up the outline and cast a darker fringe beneath the snow.
        for(let k=-4;k<=4;k++) {
          const b=a+k*da*.113, f=Math.abs(k)*.059, d=reach*(1-f);
          const length=d*(1+random()*.126);
          const base=polar(b,d*.76,tip+.021);
          const tipY=tip-.022-random()*.041;
          const twig=polar(b,length,tipY);
          face(base,polar(b-da*.12,d*.86,tip+.003),twig,shade[(k+4)%4]);
          face(base,twig,polar(b+da*.12,d*.87,tip-.012),k%2?0x207253:0x1e543f);
        }
        const peak=[x,hub[1]+h*.014,z];
        const l=polar(a-da*.68,r*.64,tip+.041), u=polar(a+da*.68,r*.64,tip+.041);
        const ridge=polar(a,reach*.69,tip+.082);
        const lip=polar(a,reach*(.79+.11*random()),tip+.023);
        face(peak,l,ridge,0xc3d9eb);
        face(peak,ridge,u,white);
        face(ridge,l,lip,0xeaf6ff);
        face(ridge,lip,u,0xdceffa);
        face(l,fold,lip,0x90b6d3);
        face(lip,fold,u,0xabc9df);
        if(i%2===0 || j%2===0) {
          const [bx,by,bz]=polar(a,reach*1.055,tip-.045);
          const size=Math.min(.085,h*.012);
          wood.rod(0x725228,end,[bx,by-size,bz],size*.24);
          if(i%2===0) bulb(colors[(i+j)%5],bx,by-size*1.45,bz,size);
          else {
            wood.ball(j%4?red:gold,bx,by-size*2,bz,size*1.65);
            wood.ball(white,bx+size*.65,by-size*1.35,bz+size*1.3,size*.31);
          }
        }
      }
    }
    // Hammered gold star with a raised centre, visible on both sides of the street.
    const top=y+h*1.015;
    const point=j=>{
      const r=h*(j%2?.029:.071), a=j*Math.PI/5;
      return [x+r*Math.sin(a),top+r*Math.cos(a),z];
    };
    for(let j=0;j<10;j++) for(const side of [-1,1]) {
      face([x,top,z+side*h*.024],point(j),point(j+1),j%2?0xffac25:0xffec85);
    }
    for(const side of [-1,1]) bulb(gold,x,top,z+side*h*.024,h*.009);
  }
  for(const t of MAP.circles) if(t.k==='yucca'||t.k==='tree') {
    tree(t.x,terrain(t.x,t.z),t.z,t.k==='tree'?t.y1-t.y0+.35:4.7);
  }
  for(const b of BUILDINGS) {
    const top=(OPENINGS.find(o=>o.b===b.id)?.y||0)+b.h;
    for(let z=b.z0;z<b.z1;z+=.42) {
      wood.box(pine,b.x1+.12,top-.044,z,.068,.13,.068);
      bulb(colors[Math.floor((z+80)*2)%5],b.x1+.12,top-.16,z,.078);
      wood.cone(white,b.x1+.08,top-.17,z+.17,.059,.36+.18*Math.cos(z*9),Math.PI);
    }
  }
  spans=[...spans,{a:[-10,4.8,6],end:[4,5.7,9]},{a:[-10,4,-1],end:[4,5.1,-4]}];
  // Warm window edges leave the opening clear for shooting and climbing.
  for(const o of OPENINGS) if(!o.door && o.open) {
    const alongX=o.nz!==0;
    const x=o.x+o.nx*.255, z=o.z+o.nz*.255;
    lights.box(0xffba50,x,o.y1-.035,z,alongX?o.w:.05,.056,alongX?.05:o.w);
    for(const side of [-1,1]) {
      const dx=alongX?side*o.w*.5:0,dz=alongX?0:side*o.w*.5;
      lights.box(0xffba50,x+dx,(o.y0+o.y1)/2,z+dz,.035,o.y1-o.y0,.035);
    }
  }
  tree(66.35,-2,24.85,1.45);
  for(const {a,end} of spans) {
    const start=new T.Vector3(...a), finish=new T.Vector3(...end);
    const count=Math.ceil(start.distanceTo(finish)*3);
    for(let i=0;i<=count;i++) {
      const f=i/count,p=start.clone().lerp(finish,f);
      p.y-=.12+.38*Math.sin(Math.PI*f);
      if(i<count) {
        const q=start.clone().lerp(finish,(i+1)/count);
        q.y-=.12+.38*Math.sin(Math.PI*(i+1)/count);
        wood.rod(0x243a31,p.toArray(),q.toArray(),.011);
      }
      wood.box(pine,p.x,p.y-.024,p.z,.059,.074,.059);
      bulb(colors[i%5],p.x,p.y-.129,p.z,.065);
      if(i%3===0) wood.cone(white,p.x,p.y-.2,p.z,.045,.29,Math.PI);
    }
  }
  finish();
  wood.finish(group);
  // One additive pass for all bulbs. No point lights or shadow maps per strand.
  const halos=new T.BufferGeometry();
  halos.setAttribute('position',new T.Float32BufferAttribute(bulbs,3));
  halos.setAttribute('color',new T.Float32BufferAttribute(tints,3));
  group.add(new T.Points(halos,new T.ShaderMaterial({
    uniforms:{day}, vertexColors:true, transparent:true, blending:T.AdditiveBlending, depthWrite:false,
    vertexShader:`varying vec3 tint;
      void main() {
        tint=color;
        vec4 p=modelViewMatrix*vec4(position,1.);
        p.z+=.09;
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(470./max(1.,-p.z),2.,84.);
      }`,
    fragmentShader:`varying vec3 tint; uniform float day;
      void main() {
        float d=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(tint,(.68-.55*day)*pow(max(0.,1.-d),2.5));
      }`
  })));
  lights.finish(group,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));

}

function trail(group, low) {
  // Keep the whole history available when a player turns back. Only upload nearby marks.
  const budget=low?750:2000;
  // Two rounded impressions per step (toe and heel, split hoof, or left and right tires).
  const sole=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const kinds=new T.InstancedBufferAttribute(new Uint8Array(budget*2),1);
  sole.setAttribute('kind',kinds);
  const marks=new T.InstancedMesh(sole,new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,
    vertexShader:`attribute float kind;
      varying vec2 stamp; varying vec3 tint; varying float type;
      void main() {
        stamp=uv*2.-1.;
        tint=instanceColor;
        type=kind;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 stamp; varying vec3 tint; varying float type;
      void main() {
        vec2 p=abs(stamp);
        bool tire=type>2.5;
        float edge=tire?p.x:length(max(p-vec2(.31,.33),0.))/.66;
        float groove=fract(stamp.y*(tire?5.:2.)+.42*p.x);
        float tread=smoothstep(.16,.32,groove)*(1.-smoothstep(.68,.84,groove));
        if(type>1.5 && !tire) tread=0.;
        float rim=smoothstep(.73,.92,edge);
        float shadow=.47+.26*tread+.2*rim;
        gl_FragColor=vec4(mix(tint,vec3(.81,.93,1.),rim*.64*(.5+.5*stamp.y)),
                          shadow*(1.-smoothstep(.88,1.,edge)));
        #include <colorspace_fragment>
      }`
  }),budget*2);
  // Compile the same shader even in an empty lobby, before the first stamp.
  marks.instanceColor=new T.InstancedBufferAttribute(new Float32Array(budget*2*3),3);
  marks.frustumCulled=false; marks.count=0; group.add(marks);
  const o=new T.Object3D(), tint=new T.Color();
  let rows=[], last=-1;
  const ground=new WeakMap();
  const sin=Math.sin, cos=Math.cos;
  return (s,full,eye) => {
    if(full || s.t<last) rows=[];
    last=s.t;
    rows.push(...(s.tracks || []));
    rows=rows.slice(-TRACK_LIMIT).filter(r=>s.t-r[0]/10<TRACK_LIFE);
    let i=0;
    for(let r=rows.length-1;r>=0 && i<budget*2;r--) {
      const row=rows[r];
      const [time,x,,z,a,k,side]=row;
      if ((eye.x-x/100)**2+(eye.z-z/100)**2 > (low?24:42)**2) continue;
      const fade=Math.min(1,Math.max(0,(TRACK_LIFE-s.t+time/10)/7));
      const yaw=a/100;
      let heights=ground.get(row);
      if(!heights) { heights=[]; ground.set(row,heights); }
      const stamp=(offset,w,l,forward=0)=>{
        const px=x/100+cos(yaw)*offset+sin(yaw)*forward;
        const pz=z/100-sin(yaw)*offset+cos(yaw)*forward;
        const [py,pitch,roll]=heights[i%2]??=[
          terrain(px,pz),
          Math.atan((terrain(px,pz-.1)-terrain(px,pz+.1))*5),
          Math.atan((terrain(px+.1,pz)-terrain(px-.1,pz))*5)
        ];
        o.position.set(px,py+.024,pz);
        o.rotation.set(pitch,yaw,roll,'XZY');
        o.scale.set(w*fade,1,l*fade); o.updateMatrix();
        marks.setMatrixAt(i,o.matrix);
        kinds.setX(i,k);
        marks.setColorAt(i++,tint.setHex([0x304c72,0x693f59,0x47374e,0x324655][k]));
      };
      if(k===3) { stamp(-.86,.26,1); stamp(.86,.26,1); }
      else if(k===2) { stamp(side*.15,.063,.16); stamp(side*.23,.063,.16); }
      else {
        stamp(side*.14,k===1?.24:.16,.2,.075);
        stamp(side*.14,k===1?.18:.13,.11,-.105);
      }
    }
    marks.count=i;
    for(const attr of [marks.instanceMatrix,marks.instanceColor,kinds]) if(attr && i) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,i*attr.itemSize);
      attr.needsUpdate=true;
    }
  };
}

// East face of La Michoacana, across the roofline from Main Street.
function spiderStore(group) {
  const shop = BUILDINGS.find(b => b.id === 'michoacana');
  const sign = new T.Group();
  const x = shop.x1 - .6, z = (shop.z0 + shop.z1) / 2;
  sign.position.set(x, terrain(x,z) + shop.h, z);
  sign.rotation.y = Math.PI / 2;
  group.add(sign);
  const frame = parts();
  for (const side of [-1,1]) frame.box(pine, side*2.7, .56, 0, .19, 1.5, .19);
  frame.box(pine, 0, 2.25, 0, 8.2, 3.2, .18);
  frame.finish(sign);

  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 384;
  const c = canvas.getContext('2d'), cream = '#fff1c3', ink = '#29192b';
  c.fillStyle = cream; c.fillRect(0,0,1024,384);
  c.strokeStyle = '#b51f36'; c.lineWidth = 9; c.strokeRect(12,12,1000,360);
  c.textAlign = 'center';
  c.save();
  function oval(x,y,w,h,color) {
    c.fillStyle = color; c.beginPath(); c.ellipse(x,y,w,h,0,0,Math.PI*2); c.fill();
  }
  c.translate(205,216);
  c.lineCap = c.lineJoin = 'round';
  for (const s of [-1,1]) {
    for (const [x,y,foot,end] of [[100,-99,150,-66],[139,-43,166,3],[131,26,151,84],[91,69,96,119]]) {
      c.beginPath(); c.moveTo(0,0); c.lineTo(s*x,y); c.lineTo(s*foot,end);
      c.lineWidth = 21; c.strokeStyle = ink; c.stroke();
      oval(s*x,y,14,14,'#ce612a');
    }
  }
  oval(0,-23,88,81,'#60322a');
  for (let i=0; i<80; i++) {
    const a = i*Math.PI/40, x = Math.cos(a), y = Math.sin(a);
    c.strokeStyle = ink; c.lineWidth = 4;
    c.beginPath(); c.moveTo(74*x,20+59*y);
    c.lineTo((81+i%5)*x,20+(66+i%7)*y); c.stroke();
  }
  oval(0,20,78,63,ink);
  for (const s of [-1,1]) {
    oval(s*25,10,17,21,cream); oval(s*22,12,10,14,ink);
    oval(s*50,22,6,6,cream); oval(s*13,66,7,17,cream);
  }
  c.fillStyle = '#cf1938'; c.beginPath(); c.moveTo(-69,-52);
  c.quadraticCurveTo(0,-233,104,-122); c.lineTo(51,-127); c.lineTo(70,-51); c.fill();
  c.shadowColor = '#722635'; c.shadowBlur = 6;
  oval(104,-122,22,22,'white');
  for (let i=-4;i<=4;i++) oval(i*17,-52+i*i*.45,17,17,'white');
  c.restore();
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const face = new T.Mesh(new T.PlaneGeometry(8,3), new T.MeshBasicMaterial({map}));
  face.position.set(0,2.25,.1);
  sign.add(face);
  return english => {
    c.fillStyle = cream; c.fillRect(384,24,616,336);
    c.fillStyle = '#b51f36'; c.font = 'italic 900 119px Georgia';
    c.fillText(english ? 'Sydney’s' : 'de Sydney', 691, english ? 137 : 233, 564);
    c.fillStyle = '#114935'; c.font = english ? '900 82px Arial' : '900 64px Arial';
    c.fillText(english ? 'TARANTULA STORE' : 'TIENDA DE TARÁNTULAS', 691, english ? 236 : 108, 570);
    c.fillStyle = ink; c.font = 'bold 36px monospace';
    c.fillText(english ? 'WE COUNT THE LEGS TWICE' : 'CONTAMOS LAS PATAS DOS VECES', 682, 319, 595);
    map.needsUpdate = true;
  };
}

export function winterScene(scene, world, spans, low, calm, english = false) {
  const group=new T.Group(), random=rng(2512);
  scene.add(group); trees(group,spans,world.christmas.day);
  const setEnglish = spiderStore(group);
  setEnglish(english);
  const updateBoard=decorateBunker(group,parts);
  let minute=-1;
  const updateTracks=trail(group,low);
  const dayCount=low?350:1400, nightCount=dayCount*4;
  const flakes=new T.BufferGeometry(), points=new Float32Array(nightCount*3);
  for(let i=0;i<points.length;i++) points[i]=(random()-.5)*32;
  flakes.setAttribute('position',new T.BufferAttribute(points,3));
  const snow=new T.Points(flakes,new T.ShaderMaterial({
    uniforms:{time:{value:0},day:world.christmas.day}, transparent:true, depthWrite:false,
    vertexShader:`uniform float time,day; varying float alpha;
      void main(){
        float seed=fract(position.x*32.7);
        vec3 drift=vec3(time*.38+.55*sin(time+position.y),-time*(.83+seed*.73),.36*cos(time*.63+position.z));
        vec3 offset=mod(position+drift-cameraPosition+16.,32.)-16.;
        vec4 p=viewMatrix*vec4(cameraPosition+offset,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp((12.+seed*24.)*(1.32-.32*day)/max(1.,-p.z),1.,11.);
        alpha=smoothstep(.35,1.8,-p.z)*(1.-smoothstep(10.,16.,length(offset)));
      }`,
    fragmentShader:`varying float alpha;
      void main(){
        float falloff=1.-smoothstep(.16,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(.88,.96,1.,.83*alpha*falloff);
      }`
  }));
  snow.frustumCulled=false;
  group.add(snow);
  const sky=new T.Mesh(new T.CylinderGeometry(80,80,38,64,1,true),new T.ShaderMaterial({
    uniforms:{time:{value:0},night:{value:0}},side:T.BackSide,transparent:true,depthWrite:false,
    vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v; uniform float time,night;
      void main(){float a=v.x*6.283185;float h=v.y-.44-.18*sin(5.*a+time)-.07*sin(16.*a);
      gl_FragColor=vec4(mix(vec3(.04,.95,.52),vec3(.52,.25,1.),v.y),smoothstep(0.,.13,min(v.y,1.-v.y))*night*.44*exp(-abs(h)*7.)*(.8+.2*sin(a*121.+time)));}`
  }));
  group.add(sky);
  const sleigh=new T.Group(), sled=parts();
  sled.box(red,0,0,0,2,.8,.98);
  for(const side of [-1,1]) {
    sled.box(gold,0,-.57,side*.47,2.6,.1,.1);
    sled.box(gold,.86,-.37,side*.47,.1,.6,.09);
  }
  sled.box(gold,0,.34,0,2.08,.1,1.06);
  sled.box(0x6b1d21,-.93,.57,0,.16,.72,.99,.19);
  for(const side of [-1,1]) {
    sled.add(new T.TorusGeometry(.23,.053,5,14,Math.PI*1.5).rotateZ(-Math.PI/2),gold,1.3,-.34,side*.47);
    sled.rod(gold,[-.85,-.57,side*.47],[-.69,-.23,side*.47],.049);
    sled.rod(0x5b3027,[.28,.85,side*.3],[7.4,.49,side*.31],.022);
    sled.ball(0x086637,-.62,.73,side*.27,.38,.49,.26);
    sled.box(gold,-.62,.73,side*.27,.08,1,.51);
  }
  sled.ball(red,.22,.68,0,.46);
  sled.ball(white,.23,1.18,0,.27);
  sled.ball(0xe49c72,.4,1.24,0,.19);
  sled.ball(white,.51,1.11,0,.145,.21,.21);
  sled.cone(red,.14,1.56,0,.3,.49,.47);
  sled.ball(white,.02,1.8,0,.094);

  for(let i=0;i<3;i++) {
    const x=2.8+i*2.1;
    sled.ball(0x703726,x,.17,0,.64,.36,.32);
    sled.ball(0x703726,x+.56,.62,0,.3);
    sled.rod(0x773622,[x+.33,.15,0],[x+.53,.65,0],.237,.19);
    sled.ball(red,x+.83,.6,0,.12);
    sled.ball(gold,x+.36,.33,0,.26,.077,.28);
    sled.ball(white,x-.57,.33,0,.15);
    for(const side of [-1,1]) {
      const horn=[x+.34,1.24,side*.28];
      sled.rod(0x9e612e,[x+.57,.78,side*.1],horn,.064,.022);
      sled.rod(0x9e612e,[x+.49,.93,side*.16],[x+.67,1.18,side*.19],.045,.016);
      sled.ball(0x231911,x+.71,.69,side*.23,.042);
      for(const front of [-1,1]) {
        const knee=[x+front*.42,-.1,side*.16];
        const foot=[x+front*.65+side*.1,-.41,side*.16];
        sled.rod(0x703726,[x+front*.32,.17,side*.16],knee,.112,.08);
        sled.rod(0x703726,knee,foot,.086,.054);
        sled.ball(0x281b19,...foot,.084);
      }
    }
  }
  sled.finish(sleigh,new T.MeshBasicMaterial({vertexColors:true}));
  group.add(sleigh);
  const lake=world.secrets.lake, original=lake.material;
  const ice=new T.MeshLambertMaterial({color:0x99d9f9,side:T.DoubleSide});
  return {
    setEnglish,
    get active() { return group.visible; },
    sync(s,full,eye) {
      group.visible=!!s.winter; world.trunks.visible=world.canopy.visible=!group.visible; world.christmas.value=Number(group.visible);
      lake.material=group.visible?ice:original;
      for(const flow of [world.secrets.spillways,world.secrets.sluice]) flow.frozen.value=world.christmas.value;
      updateTracks(s,full,eye);
    },
    tick(camera,t,night) {
      const now=Date.now();
      if(Math.floor(now/60000)!==minute) {
        minute=Math.floor(now/60000);
        updateBoard(now);
      }
      const pass=t%89;
      sleigh.visible=!calm && pass<20 && night>.5;
      sleigh.position.set(camera.position.x+pass*6-60,27,camera.position.z-55);
      world.christmas.day.value=1-night;
      sky.position.copy(camera.position); sky.position.y+=34;
      sky.material.uniforms.night.value=night; sky.material.uniforms.time.value=calm?0:t*.07;
      const p=camera.position;
      // Extend the same seeded field as dusk falls. Existing flakes keep their paths.
      flakes.setDrawRange(0,Math.round(dayCount+(nightCount-dayCount)*night));
      snow.visible=p.y>-1.8 && !world.lighting.indoors;
      snow.material.uniforms.time.value=calm?0:t;
    }
  };
}
