// Relief gate beside the upper call box. Everything follows the shared flood
// clock so the valve, the spray and the lethal front also agree on late joins.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FLOOD, terrain } from '../../../../server/elhalo/map.js';
import { RAIL_LENGTH, railAt, railDistance } from '../../../../server/elhalo/minecart.js';
import { tunnelArrival, tunnelDepth, tunnelFront } from '../../../../server/elhalo/flood.js';

const smooth = T.MathUtils.smoothstep;
function casting(parts, map) {
  const pieces = parts.map(([g,hex]) => {
    const color = new T.Color(hex), count = g.attributes.position.count;
    const tint = new T.BufferAttribute(new Float32Array(count*3),3);
    for (let i=0; i<count; i++) {
      const k = .76 + .23*g.attributes.normal.getY(i) + .16*g.attributes.normal.getZ(i);
      tint.setXYZ(i,color.r*k,color.g*k,color.b*k);
    }
    return g.setAttribute('color',tint);
  });
  return new T.Mesh(mergeGeometries(pieces),new T.MeshBasicMaterial({vertexColors:true,map,fog:false}));
}

function reliefGate(parent,map) {
  const q = railAt(RAIL_LENGTH-.87);
  const port = new T.Group();
  port.position.set(q.x+q.tz*1.54,q.y+2.04,q.z-q.tx*1.54);
  port.rotation.y = Math.atan2(-q.tz,q.tx);
  parent.add(port);
  const box = (w,h,d,x,y,z) => new T.BoxGeometry(w,h,d).translate(x,y,z);
  const trim = 0xc48244, steel = 0x40504b, dark = 0x201d1c;
  const parts = [[box(1.12,1.4,.09,0,.15,0),steel],[box(.84,.76,.04,0,0,.058),dark]];
  for (const side of [-1,1]) {
    parts.push([box(.085,1.33,.13,side*.442,.185,.133),trim]);
    for (let i=0; i<5; i++) parts.push([new T.CylinderGeometry(.032,.032,.05,6)
      .rotateX(Math.PI/2).translate(.442*side,i*.29-.38,.205),0xbeb4a3]);
  }
  parts.push([box(.92,.08,.17,0,-.427,.129),steel]);
  const frame = casting(parts,map);
  const slide = casting([[box(.82,.79,.055,0,0,.11),0x487571],
    ...[-1,1].map(s=>[box(.76,.04,.05,0,s*.27,.153),trim])],map);
  const spokes = [];
  for (let i=0;i<3;i++) spokes.push([new T.BoxGeometry(.36,.033,.035).rotateZ(i*Math.PI/3),0xca4626]);
  const wheel = casting([[new T.TorusGeometry(.185,.029,7,24),0xff4c24],...spokes,
    [new T.CylinderGeometry(.054,.054,.175,6).rotateX(Math.PI/2).translate(0,0,-.039),trim]],map);
  wheel.position.z = .244;
  slide.add(wheel);
  const beacon = new T.Mesh(box(.3,.066,.052,0,.77,.09),new T.MeshBasicMaterial({fog:false}));
  port.add(frame,slide,beacon);
  return {port,slide,wheel,beacon};
}

// A grid fitted to the same mitres as the lining, with a short apron over
// the exposed rails. Draw just the wet part, including its steep leading face.
function channel(runs) {
  const rows = [];
  for (let j=10; j>0; j--) {
    const x = runs[0].ax+j*.28, z = runs[0].az;
    const apron = j/10;
    rows.push({x,z,y:0,dx:0,dz:1+apron*.47,d:0,scale:1-apron,apron});
  }
  for (const s of runs) {
    const count = Math.ceil(s.len/.34);
    for (let j=0; j<=count; j++) {
      if (!j && s!==runs[0]) continue;
      const f=j/count, offset=s.start*(1-f)+s.end*f;
      const x=s.ax+f*s.len*s.tx, z=s.az+f*s.len*s.tz, y=s.ay+f*(s.by-s.ay);
      const d=railDistance({x,y,z}) ?? RAIL_LENGTH;
      rows.push({x,y,z,d,dx:s.tz+s.tx*offset,dz:-s.tx+s.tz*offset,scale:smooth(RAIL_LENGTH-d,0,.8)});
    }
  }
  return rows;
}

// Two scales of the reservoir ripple map break up the foam without
// drawing a separate transparent layer inside the passage.
function currentMaterial(currents,time) {
  const material = new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false});
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{currents:{value:currents},time});
    shader.vertexShader = 'varying vec2 stream;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nstream=uv;');
    shader.fragmentShader = `
      varying vec2 stream;
      uniform sampler2D currents;
      uniform float time;
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 uvFlow = vec2(stream.x,stream.y+time*5.);
      vec3 wake = texture2D(currents,uvFlow*vec2(.64,.14)).rgb-.5;
      vec3 mist = texture2D(currents,uvFlow*vec2(1.1,.4)+.33*wake.xy-vec2(.04,.57)*time).rgb-.5;
      float froth = smoothstep(.08,.35,wake.g+mist.b+diffuseColor.r*.58);
      diffuseColor.rgb *= 1.+.86*wake.b+.6*mist.g;
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.69,.84,.88),froth*.83);
    `);
  };
  return material;
}

function sheet(parent,width,length,material) {
  const geo = new T.PlaneGeometry(1,1,width-1,length-1);
  const p = geo.attributes.position;
  const color = new T.BufferAttribute(new Float32Array(p.count*3),3);
  geo.setAttribute('color',color);
  const mesh = new T.Mesh(geo,material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  parent.add(mesh);
  return {mesh,p,color,uv:geo.attributes.uv};
}

export function buildSluice(parent,runs,map,currents,reduced) {
  const {port,slide,wheel,beacon} = reliefGate(parent,map);
  const rows = channel(runs);
  const time = {value:0}, material = currentMaterial(currents,time);
  const width = 13, river = sheet(parent,width,rows.length,material), jet = sheet(port,width,17,material);
  // Spread over the terrain at the mouth. Tuck the irregular edge into
  // the ground so there's no hovering rectangular lip on the hillside.
  for (const row of rows) {
    if (!row.apron) continue;
    row.bed = Array.from({length:width},(_,i) => {
      const u = i/6-1;
      return terrain(row.x,row.z+row.dz*u*1.61) - row.apron*(.06+.14*Math.cos(9*u)+.68*u**4);
    });
  }
  for (const sheet of [jet,river]) for (let k=0; k<sheet.p.count; k++) {
    const row = Math.floor(k/width);
    sheet.uv.setXY(k,(k%width)/width*(sheet===jet ? 1 : 3),sheet===jet ? -row*.17 : row*.34);
  }
  const duration = tunnelArrival(0)+12;
  let last;
  function spray(since,random,emit) {
    if (since <= FLOOD.delay || since >= duration) return;
    const d = Math.max(0,tunnelFront(since));
    const q = railAt(d), u = (random()-.5)*2.6;
    const h = tunnelDepth(d,since);
    if (d>0 || (h>.1 && random()<.34)) emit(q.x+u*q.tz,q.y+.08+h,q.z-u*q.tx);
    if (since < FLOOD.delay+9 && random()<.6) emit(port.position.x-1.37,port.position.y-1.1,port.position.z+1.4);
  }
  function set(since) {
    if (since < 0 || since >= duration) since = -1;
    if (last === since) return;
    last = since;
    const t = since-FLOOD.delay;
    const open = smooth(t,-.42,.12)*(1-smooth(t,6,10));
    slide.position.y = open*.76;
    wheel.rotation.z = reduced ? 0 : -open*Math.PI*3.5;
    beacon.material.color.setHex(since<0 ? 0x59251a : !reduced && since<3 && Math.sin(since*8)<0 ? 0xab3416 : 0xff8630);
    jet.mesh.visible = t>0 && open>0;
    river.mesh.visible = t>0;
    if (t<=0) return;

    // Curl the jet down and across the tracks, spreading into the bore.
    const clock = reduced ? 0 : t;
    time.value = clock;
    if (jet.mesh.visible) {
      for (let j=0; j<=16; j++) for (let i=0;i<width;i++) {
        const u=i/6-1, v=j/16*smooth(t,0,.28), k=j*width+i;
        const ripple = Math.sin(v*35-clock*19+u*9)*Math.cos(u*11+clock*6);
        jet.p.setXYZ(k,u*(.37+v*.53)-1.68*v, -.38+open*(.54+.065*ripple)-2.24*v*v, .16+v*(1.46+.28*u));
        const f = .45+.3*ripple+.24*v;
        jet.color.setXYZ(k,.37*f,.52*f+.12,.61*f+.2);
      }
      jet.p.needsUpdate = jet.color.needsUpdate = true;
    }

    let first=rows.length, end=0;
    for (let j=0;j<rows.length;j++) {
      rows[j].depth = tunnelDepth(rows[j].d,since)*rows[j].scale;
      if (rows[j].depth>0) { first=Math.min(first,j); end=j; }
    }
    const start=Math.max(0,first-1), stop=Math.min(rows.length-1,end+1);
    for (let j=start;j<=stop;j++) {
      const {x,y,z,d,dx,dz,bed,depth}=rows[j];
      const front = 1-smooth(since-tunnelArrival(d),.18,.58);
      for (let i=0; i<width; i++) {
        const k=j*width+i, u=i/6-1, across=u*1.61;
        const chop=Math.sin(2.7*d+clock*13+5*u)*Math.cos(1.4*d+clock*7-7*u);
        const crest=Math.sin(d*1.3+clock*9+2*chop+7*u);
        const h=depth*(1+.065*chop+.045*crest+.065*u**4);
        river.p.setXYZ(k,x+across*dx,(bed ? bed[i] : y)+h-.045,z+across*dz);
        const foam=Math.min(1,front*(.58+.38*chop)+smooth(crest+.55*chop+.6*u**4,.88,1.62));
        const shine=.045*(1+crest);
        river.color.setXYZ(k,.018+shine+.48*foam,.102+shine+.57*foam,.14+shine+.56*foam);
      }
    }
    river.mesh.geometry.setDrawRange(start*(width-1)*6,Math.max(0,stop-start)*(width-1)*6);
    river.p.needsUpdate = river.color.needsUpdate = true;
  }
  return {set,spray};
}
