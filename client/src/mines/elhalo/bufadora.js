// La Bufadora. Static mineral ledges, a churning pool, and one erupting
// sheet of water. All moving parts use the match clock, including late joins.
import * as T from 'three';
import { BUFADORA, creekWaterY, rng } from '../../../../server/elhalo/map.js';
import { BUFADORA_RULES as BF } from '../../../../server/elhalo/rules.js';

const TAU = Math.PI * 2;
const { sin, cos } = Math;

function rim(random) {
  const positions = [], colors = [];
  // Split the lip into worn, stepped slabs. The inner wall stays dark and wet.
  const rock = new T.Color();
  const layers = [
    [1.06, -.35, 0x113442], [1.19, .38, 0x23505b], [1.34, .71, 0x507473],
    [1.44, .8, 0xe0c99b], [1.73, 1, 0xb97d57], [2.08, .81, 0x995e45],
    [2.16, .47, 0x633f38], [2.44, .44, 0xad7656], [2.76, -.58, 0x684338],
  ];
  function face(a,b,c) {
    positions.push(...a,...b,...c);
    for (let i=0; i<3; i++) colors.push(rock.r,rock.g,rock.b);
  }
  const n = 19;
  for (let i = 0; i < n; i++) {
    const height = .18 + random() * .42, width = .91 + random() * .18;
    const tint = .75 + random() * .45;
    const point = (j, side) => {
      const [r, h] = layers[j], a = (i + side + .12 * sin(j + i) + .04 * sin(j*3 + i*7 + side)) * TAU / n;
      const d = r * width * (1 + .04 * sin(i + j + side));
      return [d * cos(a), h < 0 ? h : h * height * (1 - .2 * side + .12*sin(i*4+j+side)), d * sin(a)];
    };
    for (let j = 1; j < layers.length; j++) {
      rock.setHex(layers[j][2]).multiplyScalar(tint);
      const a = point(j-1, 0), b = point(j-1, 1), c = point(j, 1), d = point(j, 0);
      face(a,b,c);
      face(a,c,d);
      // Exposed fracture faces continue down below the creek bed.
      rock.multiplyScalar(.53);
      for (const [p,q] of [[a,d],[c,b]]) {
        const foot = [p[0],-.6,p[2]], end = [q[0],-.6,q[2]];
        face(p,q,end);
        face(p,end,foot);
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
  g.computeVertexNormals();
  return new T.Mesh(g, new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide}));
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

export function buildBufadora(scene, {lowEnd = false, reduceMotion = false} = {}) {
  const {x,z,r} = BUFADORA, y = creekWaterY(z);
  const random = rng(0xB0FA);
  const group = new T.Group(), rocks = rim(random), basin = pool();
  group.position.set(x,y,z);
  group.add(rocks, basin);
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
    a:random()*TAU, delay:random(), speed:7+random()*24, drift:.65+random()*2.1, size:.025+random()*.085,
  }));

  function column(age, pressure) {
    const clock = reduceMotion ? 0 : age;
    // Fresh water replaces the leading arc until pressure drops.
    const rise = Math.min(age, BF.launchVy / 15.2);
    const height = Math.min(rise * (BF.launchVy - 7.6 * rise), 22 * pressure);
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
