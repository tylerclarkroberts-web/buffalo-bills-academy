// Relief gate beside the upper call box. Everything follows the shared flood
// clock so the valve, the spray and the lethal front also agree on late joins.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FLOOD, MAP, RIDGE_FACE, STATION, MINE_ROOMS, segWorld, segFloor, terrain } from '../../../../server/elhalo/map.js';
import { RAIL_LENGTH, railAt, railDistance } from '../../../../server/elhalo/minecart.js';
import { floodHeight, tunnelArrival, tunnelDepth, tunnelFront } from '../../../../server/elhalo/flood.js';

const smooth = T.MathUtils.smoothstep;
const width = 13, speed = 5.7;
export function casting(parts, map, { outdoors = false } = {}) {
  const pieces = parts.map(([g,hex]) => {
    const color = new T.Color(hex), count = g.attributes.position.count;
    const tint = new T.BufferAttribute(new Float32Array(count*3),3);
    for (let i=0; i<count; i++) {
      const k = .76 + .23*g.attributes.normal.getY(i) + .16*g.attributes.normal.getZ(i);
      tint.setXYZ(i,color.r*k,color.g*k,color.b*k);
    }
    return g.setAttribute('color',tint);
  });
  // Outside, the steel needs the same lighting and haze as the dam face.
  const material = outdoors ? new T.MeshLambertMaterial({vertexColors:true,map})
    : new T.MeshBasicMaterial({vertexColors:true,map,fog:false});
  return new T.Mesh(mergeGeometries(pieces),material);
}

function reliefGate(parent,map) {
  // The rail now curves away from the wall. Mount the valve on the north
  // wall opposite the winch, clear of the stair and the call panel.
  const q=STATION, u=9.85, side=q.hw-.055;
  const port = new T.Group();
  port.position.set(q.ax+q.tx*u+q.tz*side,q.ay+u*(q.by-q.ay)/q.len+1.88,q.az+q.tz*u-q.tx*side);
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

// Continue the same mesh from the rails across the mesa. Each row gets
// the pulse that left the portal a little earlier. The drop is ballistic
// and runs below the dry bed so the rising flood cuts it off naturally.
function runoff({ax,az}) {
  const edge = RIDGE_FACE.x1, length = edge-ax;
  const cap = MAP.boxes.find(b=>b.k==='ridge_face' && az>=b.z0 && az<=b.z1).y1;
  const rows = [];
  for (let j=1;j<=32+20;j++) {
    const f=Math.min(1,j/32), fall=Math.max(0,j-32)*.05;
    const x=ax+length*f+3.6*fall, z=az+.24*Math.sin(f*4)-.34*fall;
    const dz=1+.26*Math.sin(f*Math.PI)+.17*f+.29*fall;
    const bed = Array.from({length:width},(_,i) => {
      const u = i/6-1, ground=terrain(x,z+dz*u*1.61);
      const lip = cap+.05+.04*Math.cos(9*u);
      const y = fall ? lip-4.905*fall*fall : T.MathUtils.lerp(ground,lip,smooth(f,.67,.84));
      return y - smooth(f,0,.16)*(.32+.065*Math.cos(12*u))*u**4;
    });
    rows.push({x,z,bed,dx:0,dz,d:0,scale:1-.28*f,delay:f*length/speed+fall,fall,ground:terrain(x,z)});
  }
  return rows.reverse();
}

// A grid fitted to the same mitres as the lining. Only draw the wet rows.
function channel(runs) {
  const rows = runoff(runs[0]);
  for (const s of runs) {
    const count = Math.ceil(s.len/.34);
    for (let j=0; j<=count; j++) {
      if (!j && s!==runs[0]) continue;
      const f=j/count, offset=s.start*(1-f)+s.end*f;
      const x=s.ax+f*s.len*s.tx, z=s.az+f*s.len*s.tz, y=s.ay+f*(s.by-s.ay);
      const d=railDistance({x,y,z}) ?? RAIL_LENGTH;
      const span=s.hw/1.58;
      rows.push({x,y,z,d,dx:span*(s.tz+s.tx*offset),dz:span*(-s.tx+s.tz*offset),scale:smooth(RAIL_LENGTH-d,0,.8)});
    }
  }
  return rows;
}

// Two scales of the reservoir ripple map break up the foam without
// drawing a separate transparent layer inside the passage.
export function currentMaterial(currents,time) {
  const material = new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false});
  material.userData.frozen={value:0};
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{currents:{value:currents},time,frozen:material.userData.frozen});
    shader.vertexShader = 'varying vec2 stream;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nstream=uv;');
    shader.fragmentShader = `
      varying vec2 stream;
      uniform float frozen;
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
      if(frozen>.5) {
        vec3 powder = vec3(.72,.84,.93) + .09*wake.g + .09*mist.b;
        diffuseColor.rgb = mix(diffuseColor.rgb,powder,smoothstep(.02,.45,froth*.38+mist.g+wake.g));
      }
    `);
  };
  return material;
}

export function sheet(parent,width,length,material) {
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
  const river = sheet(parent,width,rows.length,material), jet = sheet(port,width,17,material);
  river.mesh.name = 'Tunnel outflow';
  // Flood sheets for the widened side bays and 2-door flank rooms (clipped past the rail edge & pillar).
  const roomSheets = MINE_ROOMS.flatMap(rm => {
    const subs = rm.pillar
      ? [
        { ua: rm.u0 - .05, ub: rm.pillar.u1 + .02, va: rm.v0, vb: rm.pillar.v0 },
        { ua: rm.u0 - .05, ub: rm.pillar.u1 + .02, va: rm.pillar.v1, vb: rm.v1 },
        { ua: rm.pillar.u1, ub: rm.u1, va: rm.v0, vb: rm.v1 },
      ]
      : [{ ua: rm.u0 - .05, ub: rm.u1, va: rm.v0, vb: rm.v1 }];
    return subs.map(({ ua, ub, va, vb }) => {
      const rw = 6, rl = Math.max(4, Math.ceil((vb - va) / .8));
      const sh = sheet(parent, rw, rl, material);
      const pts = [];
      for (let j = 0; j < rl; j++) {
        const v = va + (vb - va) * j / (rl - 1), y = segFloor(rm.s, v);
        const mid = segWorld(rm.s, 0, v), d = railDistance({ x: mid.x, y, z: mid.z }) ?? 0;
        for (let i = 0; i < rw; i++) {
          const u = ua + (ub - ua) * i / (rw - 1), w = segWorld(rm.s, u, v);
          sh.uv.setXY(j * rw + i, u * .65, v * .34);
          pts.push({ x: w.x, y, z: w.z, d, u });
        }
      }
      return { sh, pts };
    });
  });
  for (const sheet of [jet,river]) for (let k=0; k<sheet.p.count; k++) {
    const row = Math.floor(k/width);
    sheet.uv.setXY(k,(k%width)/width*(sheet===jet ? 1 : 3),sheet===jet ? -row*.17 : row*.34);
  }
  const duration = tunnelArrival(0)+12+rows[0].delay;
  let last, impact;
  function spray(since,random,emit) {
    if (since <= FLOOD.delay || since >= duration) return;
    const d = Math.max(0,tunnelFront(since));
    const q = railAt(d), u = (random()-.5)*2.6;
    const h = tunnelDepth(d,since);
    if (d>0 || (h>.1 && random()<.34)) emit(q.x+u*q.tz,q.y+.08+h,q.z-u*q.tx);
    if (impact) emit(impact.x,impact.pool+.1,impact.z+u*impact.dz,true);
    if (since < FLOOD.delay+9 && random()<.6) {
      const hit=port.localToWorld(new T.Vector3(-1.37,-1.1,1.4));
      emit(hit.x,hit.y,hit.z);
    }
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
    if (t<=0) {
      for (const { sh } of roomSheets) sh.mesh.visible = false;
      return;
    }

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
    impact = null;
    // Walk downstream, stopping just inside the moving surface. Keep
    // the splash at that intersection, even as the valley empties.
    for (let j=rows.length-1;j>=0;j--) {
      const row = rows[j];
      row.depth = tunnelDepth(row.d,since-(row.delay || 0))*row.scale;
      if (row.depth<=0) continue;
      first=j;
      end=Math.max(end,j);
      if (row.fall) {
        row.pool = Math.max(row.ground,floodHeight(row.x,row.z,since));
        if (row.bed[6]+row.depth<=row.pool) {
          if (row.depth>.025) impact=row;
          break;
        }
      }
    }
    const start = Math.max(0,first-(rows[first]?.fall ? 0 : 1));
    const stop = Math.min(rows.length-1,end+1);
    river.mesh.visible = first<=end;
    for (let j=start;j<=stop;j++) {
      const {x,y,z,dx,dz,bed,depth,delay=0,fall=0}=rows[j];
      const front = 1-smooth(since-delay-tunnelArrival(rows[j].d),.18,.58);
      const d = rows[j].d-delay*speed;
      const span = 1-.87*smooth(delay,0,.5)*(1-smooth(depth,.01,.16));
      for (let i=0; i<width; i++) {
        const k=j*width+i, u=i/6-1, across=u*1.61*span;
        const chop=Math.sin(2.7*d+clock*13+5*u)*Math.cos(1.4*d+clock*7-7*u);
        const crest=Math.sin(d*1.3+clock*9+2*chop+7*u);
        const edge = smooth(delay,0,.3)*u**6;
        // Small eddies spread around the rough shoulders of the shelf.
        const shore = smooth(delay,0,.35)*u**3*(.15*Math.sin(d*3.6+3*u)+.09*chop+.07*crest);
        const h=depth*(1+.095*chop+.055*crest+.065*u**4-.94*edge);
        const level=(bed ? bed[i] : y)+h-.045;
        river.p.setXYZ(k,x+across*dx+fall*.18*chop,fall && depth ? Math.max(rows[j].pool-.16,level) : level,z+across*dz+span*shore);
        const foam=Math.min(1,front*(.58+.38*chop)+smooth(crest+.55*chop+.6*u**4,.88,1.62)
          +smooth(fall,0,.48)*(.76+.3*chop)+Math.abs(shore)*1.65);
        const shine=.045*(1+crest);
        river.color.setXYZ(k,.018+shine+.48*foam,.102+shine+.57*foam,.14+shine+.56*foam);
      }
    }
    river.mesh.geometry.setDrawRange(start*(width-1)*6,Math.max(0,stop-start)*(width-1)*6);
    river.p.needsUpdate = river.color.needsUpdate = true;
    for (const { sh, pts } of roomSheets) {
      let wet = false;
      for (let k = 0; k < pts.length; k++) {
        const q = pts[k], depth = tunnelDepth(q.d, since);
        if (depth > 0.02) wet = true;
        const chop = Math.sin(2.3 * q.d + clock * 11 + 3 * q.u) * Math.cos(1.7 * q.u + clock * 6);
        const h = depth > 0 ? depth * (1 + .075 * chop) - .045 : -.12;
        sh.p.setXYZ(k, q.x, q.y + h, q.z);
        const front = 1 - smooth(since - tunnelArrival(q.d), .18, .65);
        const foam = Math.min(1, front * .7 + smooth(chop, .35, .95) * .65);
        const shine = .04 * (1 + chop);
        sh.color.setXYZ(k, .018 + shine + .48 * foam, .102 + shine + .57 * foam, .14 + shine + .56 * foam);
      }
      sh.mesh.visible = wet;
      if (wet) sh.p.needsUpdate = sh.color.needsUpdate = true;
    }
  }
  return {set,spray,frozen:material.userData.frozen};
}
