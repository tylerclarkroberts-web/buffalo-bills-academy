// La Bufadora. Static mineral ledges, a churning pool, and one erupting
// sheet of water. All moving parts use the match clock, including late joins.
import * as T from 'three';
import { BUFADORA, creekWaterY, rng } from '../../../../server/elhalo/map.js';
import { BUFADORA_RULES as BF } from '../../../../server/elhalo/rules.js';

const TAU = Math.PI * 2;
const { sin, cos } = Math;

function rim(random,map,lowEnd) {
  const positions = [], colors = [], uvs = [];
  const rock = new T.Color();
  // A broken shelf of water-worn sandstone. Rounded rims catch the sun,
  // iron bands follow the strata and dark mineral deposits line the vent.
  function face(a,b,c) {
    positions.push(...a,...b,...c);
    const normal = new T.Triangle(...[a,b,c].map(v=>new T.Vector3(...v))).getNormal(new T.Vector3());
    for (const [x,h,z] of [a,b,c]) {
      const vein=sin(36*h+.9*sin(5*x+z)+.8*sin(6*z-x));
      const grain=(.97+.07*vein-.13*(vein<-.86))*(.72+.28*T.MathUtils.smoothstep(h,0,.23));
      colors.push(rock.r*grain,rock.g*grain,rock.b*grain);
      uvs.push((Math.abs(normal.x)>.78?z:x)*.53,(Math.abs(normal.y)>.58?z:h)*.53);
    }
  }
  const n=23, cuts=lowEnd?5:10;
  const layers=[[1,-.38,0x234345],[1.09,.43,0x46534a],[1.21,.68,0x8a8770],
    [1.38,.92,0xbba47d],[1.68,1,0xc9956d],[2.04,.8,0xb17856],[2.13,.46,0x855238],
    [2.34,.41,0xb67850],[2.66,-.49,0x764534]];
  for(let i=0;i<n;i++) {
    const height=.235+random()*.32, tint=.79+random()*.34, width=.95+random()*.1;
    const point=(j,t)=>{
      const [r,h]=layers[j], seam=Math.pow(Math.abs(2*t-1),4);
      const a=(i+t+.105*sin(i+j*.7)+.08*sin(i*4+t*3))*TAU/n;
      const d=r*width*(1+.036*sin(i*6+j+t*3))+.07*(1-seam)*Math.sign(r-1.69);
      return [d*cos(a),h<0?h:h*height*(1-.34*seam+.065*sin(11*a+j)+.047*sin(t*8+i)),d*sin(a)];
    };
    for(let j=1;j<layers.length;j++){
      rock.setHex(layers[j][2]).multiplyScalar(tint);
      for(let k=0;k<cuts;k++){
        const a=point(j-1,k/cuts), b=point(j-1,(k+1)/cuts), c=point(j,(k+1)/cuts), d=point(j,k/cuts);
        face(a,b,c); face(a,c,d);
      }
      rock.multiplyScalar(.55);
      for(const t of [0,1]){
        const p=point(j-1,t), q=point(j,t), foot=[p[0],-.6,p[2]], end=[q[0],-.6,q[2]];
        face(p,q,end); face(p,end,foot);
      }
    }
  }
  // Chips shed from the rim collect in the shallows.
  for (let i=0; i<38; i++) {
    const angle = random()*TAU, d = 2.05 + random()*.82, size = .07+random()*.23;
    const cx = cos(angle)*d, cz = sin(angle)*d;
    const peak = [cx+.05,size*.7,cz];
    const corner = a => [cx+size*cos(a),-.03,cz+size*sin(a)];
    rock.setHex(i%4 ? 0x905641 : 0xd3a573).multiplyScalar(.7+random()*.5);
    for (let k=0;k<5;k++) face(peak,corner((k+1)*TAU/5),corner(k*TAU/5));
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  g.computeVertexNormals();
  return new T.Mesh(g, new T.MeshStandardMaterial({map,bumpMap:lowEnd?null:map,bumpScale:.038,
    roughness:.72,vertexColors:true,side:T.DoubleSide}));
}

// Folded reed blades, velvet cattails, notched pads and star-shaped
// flowers. Keep the vent and the approach from the river clear.
function wetland(random,lowEnd) {
  const xyz=[], colors=[], color=new T.Color();
  function tri(a,b,c,tone) {
    xyz.push(...a,...b,...c);
    color.setHex(tone);
    for(let i=0;i<3;i++) colors.push(color.r,color.g,color.b);
  }
  function stalk(x,z,y,top,r,tone) {
    for(let i=0;i<5;i++){
      const point=(k,h)=>[x+r*cos(k*TAU/5),h,z+r*sin(k*TAU/5)];
      const a=point(i,y), b=point(i+1,y), c=point(i+1,top), d=point(i,top);
      tri(a,b,c,tone); tri(a,c,d,tone);
      tri(d,c,[x,top+.025,z],tone);
    }
  }
  for(const angle of [-2.23,-1.94,-1.14,-.95,-.48,.2,.38,.61,1.34,2.15]) {
    const d=3.57+random()*.35;
    for(let j=0;j<(lowEnd?11:22);j++) {
      const x=d*cos(angle)+random()*.52-.26,z=d*sin(angle)+random()*.52-.26;
      const a=random()*TAU,h=.42+random()*.86,w=.045+random()*.05;
      const base=[x,-.43,z], tip=[x+.42*cos(a),h,z+.42*sin(a)];
      const mid=k=>[x+.14*cos(a)+k*w*sin(a),h*.53-.06*Math.abs(k),z+.14*sin(a)-k*w*cos(a)];
      for(const k of [-1,1]) {
        tri(base,mid(0),mid(k),k<0?0x286741:0x479335);
        tri(mid(k),mid(0),tip,k<0?0x60ae38:0xa5cc50);
      }
      if(j<2) {
        stalk(x,z,-.38,h+.3,.017,0x84993d);
        stalk(x,z,h+.08,h+.36,.053,0x99482a);
      }
    }
  }
  for(const a of [-2.6,-1.56,-.16,.87,1.78]) {
    for(let j=0;j<5;j++){
      const u=a+(j-2)*.107,d=3.08+random()*.51;
      const x=d*cos(u),z=d*sin(u),y=.075-.014*z+j*.007;
      const pad=t=>[x+.22*cos(t),y,z+.19*sin(t)];
      for(let i=1;i<12;i++)tri([x,y-.018,z],pad(i*TAU/12),pad((i+1)*TAU/12),j%2?0x65a647:0x358454);
      if(j!==2)continue;
      for(let i=0;i<10;i++){
        const t=i*TAU/10;
        tri([x,y,z],[x+.16*cos(t),y+.13,z+.16*sin(t)],[x+.09*cos(t+.84),y+.09,z+.09*sin(t+.84)],i%2?0xffbedd:0xfff7ef);
      }
      stalk(x,z,y,y+.11,.05,0xffb639);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
}

function pool() {
  const material = new T.ShaderMaterial({
    uniforms: { time: {value:0}, pressure: {value:0} },
    vertexShader: `
      varying vec2 p;
      void main(){
        p = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float time, pressure;
      void main(){
        float r = length(p);
        float a = atan(p.y,p.x) + time * (1.1 + pressure);
        float swirl = r + .045*sin(5.*a+9.*r) + .032*cos(8.*a-5.*r);
        float curl = sin(23.*swirl+time*3.);
        float foam = smoothstep(.65,1.,curl) * smoothstep(.45,1.,swirl+pressure*.4);
        vec3 water = mix(vec3(.003,.018,.04),vec3(.02,.4,.44),smoothstep(.2,1.3,swirl));
        water += pressure * vec3(.04,.36,.43) * (.7+.3*curl);
        gl_FragColor = vec4(mix(water, vec3(.79,1.,.97),foam),1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(new T.CircleGeometry(1.5, 36), material);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

export function buildBufadora(scene, {lowEnd = false, reduceMotion = false, rock = null} = {}) {
  const {x,z,r} = BUFADORA, y = creekWaterY(z);
  const random = rng(0xB0FA);
  const group = new T.Group(), rocks = rim(random,rock,lowEnd), basin = pool();
  group.position.set(x,y,z);
  group.add(rocks, basin, wetland(rng(0xCA77),lowEnd));
  scene.add(group);

  // A tapered, fluting column opens into a falling crown. Flow lines and
  // whitecaps travel up the surface rather than stretching with its height.
  const rows = lowEnd ? 15 : 30, sides = lowEnd ? 12 : 24;
  const geometry = new T.PlaneGeometry(1,1,sides,rows);
  const pos = geometry.attributes.position;
  const color = new T.BufferAttribute(new Float32Array(pos.count*4),4);
  geometry.setAttribute('color',color);
  for (const a of [pos,color]) a.setUsage(T.DynamicDrawUsage);
  const jet = new T.Mesh(geometry,new T.MeshBasicMaterial({
    vertexColors:true, transparent:true, depthWrite:false, side:T.DoubleSide,
  }));
  jet.frustumCulled = false;
  jet.visible = false;
  const count = reduceMotion ? 0 : lowEnd ? 44 : 112;
  const spray = new T.InstancedMesh(new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({color:0xc9faff}), count);
  spray.frustumCulled = false;
  spray.instanceMatrix.setUsage(T.DynamicDrawUsage);
  spray.visible = false;
  group.add(jet,spray);
  const stamp = new T.Object3D();
  const drops = Array.from({length:count}, () => ({
    a:random()*TAU, delay:random(), speed:7+random()*BF.launchVy, drift:.65+random()*2.1, size:.025+random()*.085,
  }));

  function column(age, pressure) {
    const clock = reduceMotion ? 0 : age;
    // Fresh water replaces the leading arc until pressure drops.
    const rise = Math.min(age, BF.launchVy / 15.2);
    const height = Math.min(rise * (BF.launchVy - 7.6 * rise), .91 * BF.launchVy**2 / (2*15.2) * pressure**1.35);
    jet.material.opacity = .74 * Math.min(1,pressure*3,age*9);
    for (let j=0; j<=rows; j++) {
      const u = j/rows, crown = u**10;
      const h = height * (u - .19*crown);
      const wave = h*1.6 - clock*19;
      for (let i=0; i<=sides; i++) {
        const a = TAU*i/sides, k = j*(sides+1)+i;
        const ridge = sin(a*5+wave*.24) + .5*cos(a*9-wave*.42);
        const radius = (1.09 - .52*sin(u*2.5) + .13*ridge + .08*sin(wave+a*3)
          + crown*(1.75+.52*ridge)) * Math.min(1,age*4,pressure*2);
        pos.setXYZ(k, radius*cos(a)+u*.19*sin(wave*.3),
          h*(1+.06*ridge*u*u), radius*sin(a)+u*.16*cos(wave*.32));
        const foam = Math.min(1, .16+.72*u**5+.47*Math.max(0,ridge)+.16*cos(wave+3*a));
        const alpha = Math.min(1, (1-u)*(6+2*ridge));
        color.setXYZW(k, .05+.86*foam, .54+.45*foam, .8+.2*foam, alpha);
      }
    }
    pos.needsUpdate = color.needsUpdate = true;
  }

  function tick(phase, remain, time = 0, surface = y) {
    const active = phase === 'blow', warning = phase === 'warn';
    const age = active ? Math.max(0,BF.blast-remain) : 0;
    const pressure = active ? Math.max(0,Math.min(1,remain/BF.fade))
      : warning ? Math.min(1,1-remain/BF.warn) : 0;
    basin.material.uniforms.time.value = reduceMotion ? 0 : time;
    basin.material.uniforms.pressure.value = pressure;
    const base = Math.max(0,surface-y);
    basin.position.y = base+.045+pressure*.12;
    jet.position.y = base;
    jet.visible = active && pressure>0 && age>0;
    if (jet.visible) column(age,pressure);

    // Ballistic spray. Use time since emission, independent of frame rate.
    let n = 0;
    if (active || warning) for (const drop of drops) {
      const speed = active ? drop.speed : 1.3+pressure*3;
      const life = 2*speed/24;
      const t = active ? (age-drop.delay*.7)%life : (time+drop.delay)%life;
      if ((active && age<drop.delay*.7) || t<0 || t>=life || pressure<=0) continue;
      const d = active ? .45+drop.drift*t : .6+drop.delay*.55;
      const size = drop.size * Math.min(1,pressure*3) * (active ? 1 : .62);
      stamp.position.set(d*cos(drop.a),base+.14+t*(speed-12*t),d*sin(drop.a));
      stamp.scale.set(size,size*(1+Math.abs(speed-24*t)*.12),size);
      stamp.updateMatrix();
      spray.setMatrixAt(n++,stamp.matrix);
    }
    spray.count = n;
    spray.visible = n>0;
    if (n) spray.instanceMatrix.needsUpdate = true;
  }
  tick('idle',0);
  return {group,rocks,x,y,z,r,jet,basin,spray,tick};
}
