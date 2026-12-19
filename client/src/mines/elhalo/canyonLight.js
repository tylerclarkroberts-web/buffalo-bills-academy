// A metre-spaced light probe grid for the town, canyon and gallery. Bake
// once from the same solids as the match. No extra scene draws or downloads.
import * as T from 'three';
import { MAP, terrain, pointInPoly, creekX, VOIDS, MINE_ROOMS, segWorld, segFloor, inOrbitalShelter, fortAt, GATEHOUSE } from '../../../../server/elhalo/map.js';

// Cut only the inside of the lined bore out of intersecting terrain and
// dam concrete. The tunnel itself uses a separate baked material. Leave
// the breakable plug on the canyon face intact.
function boreCut(segments, includeRooms = false) {
  const f = value => value.toFixed(5);
  return `if (surface.x < -36.1 || (surface.z < -60. && surface.x < -21.8)) {
    vec2 offset;
    float along;
    ${segments.map(s => {
      const axis = `vec2(${f(s.tx)},${f(s.tz)})`;
      return `
        offset = surface.xz - vec2(${f(s.ax)},${f(s.az)});
        along = clamp(dot(offset,${axis}),0.,${f(s.len)});
        offset -= along * ${axis};
        if (dot(offset,offset) < ${f((s.hw+.1)**2)}
            && abs(surface.y - (${f(s.ay+s.ceil/2)} + along * ${f((s.by-s.ay)/s.len)})) < ${f(s.ceil/2+.15)}) discard;`;
    }).join('')}
    ${includeRooms ? MINE_ROOMS.map(rm => {
      const s = rm.s, axis = `vec2(${f(s.tx)},${f(s.tz)})`, side = `vec2(${f(s.tz)},${f(-s.tx)})`;
      return `
        offset = surface.xz - vec2(${f(s.ax)},${f(s.az)});
        along = dot(offset,${axis});
        if (along > ${f(rm.v0-.1)} && along < ${f(rm.v1+.1)}
            && dot(offset,${side}) > ${f(rm.u0-.1)} && dot(offset,${side}) < ${f(rm.u1+.1)}
            && abs(surface.y - (${f(s.ay+rm.ceil/2)} + along * ${f((s.by-s.ay)/s.len)})) < ${f(rm.ceil/2+.15)}) discard;`;
    }).join('') : ''}
  }`;
}
const runs = VOIDS[0].segs.filter(s => s.ceil);
const rockCut = boreCut(runs, true), concreteCut = boreCut(runs.slice(-1));

const W = 80, D = 160, H = 16, layer = W*D;
const index = (x,y,z) => x + W*z + layer*y;
const clamp = (v,max) => Math.max(0,Math.min(v,max));
export function bakeProbes() {
  // Solid cells store a palette index. Use the nearest surface hit to
  // colour the diffuse bounce. The western sun reaches across the rim.
  const stone = 1, adobe = 2, pink = 3, scrub = 4, river = 5;
  const paint = [null,[1,.47,.24],[1,.8,.54],[1,.17,.31],[.35,.76,.16],[.05,.72,.92]];
  const cells = new Uint8Array(layer*H);
  for (let z=0; z<D; z++) for (let x=0; x<W; x++) {
    const a=x-39.5, b=z-79.5, rim=!pointInPoly(a,b);
    const h = rim ? 14 : 4+terrain(a,b);
    const color = !rim && Math.abs(a-creekX(b))<2 ? river : stone;
    for (let y=0; y<h-.5 && y<H; y++) cells[index(x,y,z)]=color;
  }
  // Include thin lintels and floor slabs even when between sample centres.
  for (const b of MAP.boxes) {
    if (!b.solid) continue;
    const c = b.k?.startsWith('cave') || b.k === 'ridge_face' ? stone : b.b==='michoacana' ? pink : adobe;
    for (let z=clamp(Math.floor(b.z0+80),D); z<Math.min(D,b.z1+80); z++)
      for (let x=clamp(Math.floor(b.x0+40),W); x<Math.min(W,b.x1+40); x++)
        for (let y=clamp(Math.floor(b.y0+4),H); y<Math.min(H,b.y1+4); y++) cells[index(x,y,z)]=c;
  }
  for (const b of MAP.circles) {
    const r=Math.max(.6,b.r);
    for (let z=Math.max(0,Math.floor(b.z+80-r)); z<Math.min(D,b.z+80+r); z++)
      for (let x=Math.max(0,Math.floor(b.x+40-r)); x<Math.min(W,b.x+40+r); x++)
        if ((x-39.5-b.x)**2+(z-79.5-b.z)**2 <= r*r)
          for (let y=Math.max(0,Math.floor(b.y0+4)); y<Math.min(H,b.y1+4); y++) cells[index(x,y,z)]=b.k.includes('rock') ? stone : scrub;
  }

  const data=new Uint8Array(layer*H*4);
  const rays=Array.from({length:12},(_,i)=>{
    const a=i*2.4, dy=(i+.5)/6-1, r=Math.sqrt(1-dy*dy);
    return Array.from({length:6},(_,j)=>{
      const d=j+1;
      return [Math.round(d*r*Math.cos(a)),Math.round(d*dy),Math.round(d*r*Math.sin(a))];
    });
  });
  for (let y=0; y<H; y++) for (let z=0; z<D; z++) for (let x=0; x<W; x++) {
    const p=index(x,y,z), k=p*4;
    let sun=1;
    for (let h=1; y+h<H; h++) {
      const sx=x-Math.round(.89*h), sz=z+Math.round(.39*h);
      if (sx<0 || sz>=D) break;
      if (cells[index(sx,y+h,sz)]) { sun=0; break; }
    }
    let sky=0, near=0, red=0, green=0, blue=0;
    for (let i=0; i<rays.length; i++) {
      const ray=rays[i];
      for (let j=0; j<6; j++) {
        const d=ray[j], a=x+d[0], b=y+d[1], c=z+d[2];
        const hit=a<0||a>=W||c<0||c>=D||b<0||b>=H ? 0 : cells[index(a,b,c)];
        if (hit) {
          const weight=(6-j)/6, rgb=paint[hit];
          if (j<2) near+=weight;
          red+=rgb[0]*weight; green+=rgb[1]*weight; blue+=rgb[2]*weight;
          break;
        }
        if (j===5 && i>=6) sky+=1/6;
      }
    }
    const ao=1-.056*near;
    const bounce=(.016+.049*sun)*(.4+.6*sky);
    data[k]   =clamp(225*ao*(.15+.63*sky+red*bounce),255);
    data[k+1] =clamp(225*ao*(.19+.7*sky+green*bounce),255);
    data[k+2] =clamp(225*ao*(.32+.74*sky+blue*bounce),255);
    data[k+3] =255*sun;
  }
  return data;
}

export function sampleProbe(data,point,out) {
  const x=clamp(point.x+39.5,W-1.001), z=clamp(point.z+79.5,D-1.001), y=clamp(point.y+3.5,H-1.001);
  const a=x|0,b=y|0,c=z|0;
  out.set(0,0,0,0);
  for (let i=0; i<8; i++) {
    const u=i&1,v=(i>>1)&1,w=i>>2;
    const k=4*index(a+u,b+v,c+w);
    const weight=(1-Math.abs(x-a-u))*(1-Math.abs(y-b-v))*(1-Math.abs(z-c-w))/255;
    out.x+=weight*data[k]; out.y+=weight*data[k+1]; out.z+=weight*data[k+2]; out.w+=weight*data[k+3];
  }
  return out;
}

// Sample at the camera, so walking out onto a roof restores the sky even
// when the last stair is still below it. The high gatehouse, dam galleries
// and deep arsenal extend beyond the town's baked light grid.
function underRoof({x,y,z}) {
  const g=GATEHOUSE, fort=fortAt(x,z);
  return (fort && y<fort.y+fort.h) ||
    (x>g.x0 && x<g.x1 && z>g.z0 && z<g.z1 && y>=g.y && y<g.y+g.h) ||
    inOrbitalShelter(x,y,z);
}

export function canyonLight({shadows,reduceMotion,lamps}) {
  const data=bakeProbes();
  const texture=new T.Data3DTexture(data,W,D,H);
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  const probe=new T.Vector4(), local=new T.Vector4(1,1,1,1);
  const hour={value:0}, seconds={value:0}, roofed={value:false};
  const live=shadows==='live', baked=shadows==='baked';
  const sconces=(lamps || []).slice(0,6).map(([x,h,z])=>new T.Vector3(x,h+terrain(x,z),z));
  const coated=new WeakSet();
  function apply(m,style='town') {
    if (coated.has(m)) return;
    coated.add(m);
    const prior=m.onBeforeCompile, program=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>program+'-probes-'+style+shadows;
    m.onBeforeCompile=(s,r)=>{
      prior.call(m,s,r);
      Object.assign(s.uniforms,{probeMap:{value:texture},moonK:hour,breeze:seconds,roofed});
      const actor=style==='actor', rock=style==='rock';
      const lit=sconces.length===6 && ['ground','town','actor'].includes(style);
      if (lit) s.uniforms.sconces={value:sconces};
      if (live && !reduceMotion && rock) {
        // Shimmer stays on the distant cliffs, away from hands and moving actors.
        s.vertexShader='uniform float breeze, moonK;\n'+s.vertexShader.replace('#include <project_vertex>',`
          #include <project_vertex>
          float heat=smoothstep(24.,58.,-mvPosition.z)*(1.-moonK);
          gl_Position.x+=.001*heat*gl_Position.w*sin(position.y*4.+breeze*2.+position.x*.31);
        `);
      }
      s.fragmentShader=`
        uniform highp sampler3D probeMap;
        uniform float moonK, breeze;
        uniform bool roofed;
        ${lit ? 'uniform vec3 sconces[6];' : ''}
        vec4 indirectAt(vec3 p) {
          return texture(probeMap, (p.xzy + vec3(40.,80.,4.)) / vec3(80.,160.,16.));
        }
      `+s.fragmentShader.replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        vec3 surface = cameraPosition - (vec4(vViewPosition,0.) * viewMatrix).xyz;
        ${rock ? rockCut : style==='town' ? concreteCut : ''}
        vec3 nWorld = inverseTransformDirection(normal,viewMatrix);
        vec4 room = indirectAt(surface+nWorld*${actor?'.12':'.64'});
        float day = 1.-moonK;
        float cloud = smoothstep(.22,.84,.6*sin(surface.x*.165+surface.z*.08+breeze*.17)
                                      +.43*cos(surface.z*.22-breeze*.12));
        float openSky = smoothstep(.20,.86,room.g);
        reflectedLight.indirectDiffuse *= room.rgb*1.13;
        ${live ? `
          // Open sky cools upward faces. Warm sand reflects into the
          // shadowed sides of walls, overhangs and the player's armor.
          float skyFacing = smoothstep(-.55,.82,nWorld.y);
          vec3 fill = mix(vec3(1.26,.98,.83),vec3(.91,.99,1.15),skyFacing);
          reflectedLight.indirectDiffuse *= mix(vec3(1.),fill,day*openSky);
          reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(.082,.036,.014)*
            (1.-skyFacing)*day*openSky*(1.-smoothstep(1.,9.,surface.y));
        ` : ''}
        reflectedLight.directDiffuse *= (1.-cloud*.29*day) * mix(.45,1.,openSky);
        ${baked && style!=='ground' ? 'reflectedLight.directDiffuse *= mix(1.,.39+.61*room.a,day);' : ''}
        ${lit ? `
          // Directional amber spill on the stucco, paving and passing armor.
          if (moonK>.01 && abs(surface.z)<37.) {
            float pool=0.;
            for(int i=0;i<6;i++){
              vec3 toBulb=sconces[i]-surface;
              float r2=dot(toBulb,toBulb);
              float front=smoothstep(-.69,-.36,(i==2 || i==3 ? 1. : -1.)*toBulb.x);
              float cone=smoothstep(-.8,.45,toBulb.y);
              float wrap=max(0.,dot(nWorld,toBulb)*inversesqrt(.12+r2));
              pool+=front*(.38+.62*cone)*(.29+.71*wrap)*max(0.,1.-r2/14.)/(.54+r2);
            }
            reflectedLight.indirectDiffuse+=moonK*pool*diffuseColor.rgb*vec3(3.8,1.28,.27);
          }` : ''}
        // Shallow pools of cyan around the quartz clusters inside the gallery.
        float cave = smoothstep(27.,32.,surface.x)*(1.-smoothstep(49.,54.,abs(surface.z)));
        // A shadow-map bias leaves a sunlit thread along the wall/floor
        // contact. The solid cave roof blocks direct sun over the inner lane.
        float cover = smoothstep(29.,32.,surface.x)*(1.-smoothstep(48.,54.,abs(surface.z)))
                      *(1.-smoothstep(3.6,5.1,surface.y));
        reflectedLight.directDiffuse *= 1.-cover;
        // The normal-map highlight has its own light contribution. Keep
        // outdoor highlights visible through a window.
        reflectedLight.directSpecular *= (1.-cover)*(roofed ? openSky*room.a : 1.);
        vec2 q = surface.xz-vec2(31.,-13.2);
        vec2 toLeft=vec2(q.x,mod(q.y+3.6,7.2)-3.6);
        vec2 toRight=vec2(q.x-5.6,mod(q.y,7.2)-3.6);
        float ridge = 1.-smoothstep(.2,5.,min(length(toLeft),length(toRight)));
        float glow = cave*(.08+.83*ridge)*(.18+.82*smoothstep(.3,4.9,surface.y));
        totalEmissiveRadiance += glow * diffuseColor.rgb * vec3(.04,.65,1.45);
        ${style==='town' ? `
          float quartz=step(.37,vColor.g)*step(.39,vColor.b)*step(vColor.r,.46);
          totalEmissiveRadiance += cave * quartz * vec3(.025,.58,.9)*(.73+.43*abs(nWorld.y));
        ` : ''}
        ${rock ? `
          float wet = (1.-smoothstep(1.5,4.6,abs(surface.x)))*(1.-smoothstep(.3,2.25,surface.y+surface.z*.013));
          reflectedLight.directDiffuse *= 1.-wet*.4;
          totalEmissiveRadiance += wet*vec3(.05,.22,.34)*pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),2.);
        ` : ''}
        ${actor ? `
          float gold=step(.49,vColor.r)*step(.28,vColor.g)*step(vColor.b,.23);
          float metal=gold+step(.18,vColor.b)*step(vColor.r,.1);
          vec3 eye=normalize(vViewPosition);
          float sheen=pow(max(0.,reflect(-eye,normal).y),8.);
          totalEmissiveRadiance += metal*(.05+.22*sheen)*mix(vec3(.49,.77,1.),vec3(1.,.72,.28),gold)*room.rgb;
        ` : ''}
        ${live && !actor ? `
          // Sample the baked sun visibility along the eye ray. Shafts fade
          // beyond the covered area instead of whitening distant silhouettes.
          vec3 eyeLine = surface-cameraPosition;
          float path = roofed ? 0. : min(length(eyeLine),18.);
          vec3 stepRay = normalize(eyeLine)*path/7.;
          float shafts = 0.;
          for(int i=0;i<7;i++) {
            vec4 light = indirectAt(cameraPosition+stepRay*(float(i)+.5));
            shafts += light.w*light.g;
          }
          float front = max(0.,dot(normalize(eyeLine),vec3(-.64,.72,.28)));
          totalEmissiveRadiance += vec3(1.,.65,.29)*day*shafts*path*(.00026+.0018*pow(front,5.));
        ` : ''}
      `);
    };
  }
  return {
    apply, local, live, exposure:1,
    get indoors() { return roofed.value; },
    tick(t,night,pos,dt) {
      seconds.value=reduceMotion ? 0 : t;
      hour.value=night;
      roofed.value=underRoof(pos);
      // Clamping a room outside the grid to its last cell borrows the sky
      // from the rim. Give these lamp-lit spaces a neutral interior fill.
      if (roofed.value && (Math.abs(pos.x)>=W/2 || Math.abs(pos.z)>=D/2 || pos.y < -4 || pos.y>=H-4))
        probe.set(.54,.59,.64,0);
      else sampleProbe(data,pos,probe);
      if (roofed.value) probe.w=0;
      local.lerp(probe,reduceMotion?1:1-Math.exp(-dt*9));
      const covered=1-clamp(local.y,1);
      this.exposure+=(1+covered*.42+.34*night-this.exposure)*(reduceMotion?1:1-Math.exp(-dt*3.2));
    },
    dispose(){texture.dispose();}
  };
}

// Keep the HUD in its own DOM layer. Only larger desktop GPUs carry
// the HDR colour buffer and the quarter-resolution highlight pass.
export function optics(renderer,live,ultra=false) {
  if (!live || !renderer.extensions.has('EXT_color_buffer_float')) return null;
  const full = new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:4});
  const bright = new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  const camera = new T.OrthographicCamera(-1,1,1,-1,0,1), screen = new T.Scene();
  const uniforms = {
    image:{value:full.texture}, light:{value:bright.texture}, px:{value:new T.Vector2()},
    ev:{value:1}, immersed:{value:-1},
  };
  const pass = fragmentShader => new T.ShaderMaterial({
    depthTest:false,depthWrite:false,uniforms,
    vertexShader:'varying vec2 st; void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D image, light;
      uniform vec2 px;
      uniform float ev, immersed;
    `+fragmentShader,
  });
  // Render contacts before hands and HUD clear the world's depth buffer.
  const world=ultra ? new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,samples:4,depthTexture:new T.DepthTexture(1,1),
  }) : null;
  uniforms.worldRGB={value:world?.texture};
  uniforms.worldDepth={value:world?.depthTexture};
  uniforms.frustum={value:new T.Vector3()};
  uniforms.toSun={value:null};
  uniforms.sunDepth={value:null};
  uniforms.unproject={value:null};
  uniforms.eyeFrame={value:null};
  uniforms.sunward={value:new T.Vector3()};
  uniforms.night={value:0};
  uniforms.roofed={value:false};
  const contact=pass(`
    uniform sampler2D worldRGB;
    uniform highp sampler2D worldDepth;
    uniform vec3 frustum, sunward;
    uniform highp sampler2DShadow sunDepth;
    uniform mat4 unproject, eyeFrame, toSun;
    uniform float night;
    uniform bool roofed;
    float distanceAt(vec2 uv){
      float z=texture2D(worldDepth,uv).r;
      return frustum.x*frustum.y/mix(frustum.y,frustum.x,z);
    }
    void main(){
      vec3 rgb=texture2D(worldRGB,st).rgb;
      float z=distanceAt(st), occ=0.;
      if(z<90.){
        float radius=clamp(.52*frustum.z/z,3.,72.);
        float angle=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*3.14159;
        for(int i=0;i<16;i++){
          float r=(float(i)+.65)/16.;
          vec2 offset=vec2(cos(angle),sin(angle))*radius*px*r;
          angle+=2.4;
          // Symmetric horizon pairs cancel even on steep planar surfaces.
          vec2 dz=z-vec2(distanceAt(st+offset),distanceAt(st-offset));
          vec2 horizon=dz*inversesqrt(dz*dz+vec2(.27*r*r));
          occ+=max(0.,horizon.x+horizon.y-.055)*(1.-smoothstep(.36,1.6,max(abs(dz.x),abs(dz.y))));
        }
        rgb*=exp(-vec3(.079,.089,.096)*occ*(1.-smoothstep(40.,90.,z)));
      }
      // Underground shells use baked lamp colours and do not cast into
      // the outdoor shadow atlas. Keep contact shading, skip solar haze.
      if(roofed){gl_FragColor=vec4(rgb,1.);return;}
      // March the actual light frustum. Integrate dust only in direct sun
      // between the eye and the first opaque surface. The density falls
      // away above the road, leaving the upper sky clean.
      vec4 cameraRay=unproject*vec4(st*2.-1.,1.,1.);
      vec3 ray=(eyeFrame*vec4(normalize(cameraRay.xyz),0.)).xyz;
      float reach=min(72.,z/max(.1,-normalize(cameraRay.xyz).z));
      float jitter=fract(dot(mod(floor(gl_FragCoord.xy),4.),vec2(.25,.5625)));
      float shaft=0.;
      vec3 eye=eyeFrame[3].xyz;
      vec3 shadowStart=(toSun*vec4(eye,1.)).xyz;
      vec3 shadowStep=(toSun*vec4(ray*reach,0.)).xyz;
      for(int i=0;i<40;i++){
        float f=(float(i)+jitter)/40.;
        f*=f;
        vec3 uvz=shadowStart+shadowStep*f;
        float y=eye.y+ray.y*reach*f;
        float dust=exp(-.205*max(0.,y))*(1.-smoothstep(45.,72.,reach*f));
        if(all(greaterThan(uvz,vec3(0.))) && all(lessThan(uvz,vec3(1.)))){
          shaft+=texture(sunDepth,uvz)*dust*sqrt(f);
        }
      }
      float glare=pow(max(0.,dot(ray,sunward)),6.);
      float volume=shaft*reach/20.*(.00265+.016*glare);
      rgb+=volume*mix(vec3(1.,.69,.41),vec3(.13,.21,.39),night);
      gl_FragColor=vec4(rgb,1.);
    }
  `);
  const extract=pass(`
    void main(){
      vec3 sum=vec3(0.);
      for(int i=0;i<4;i++){
        vec2 corner=vec2(i%2,i/2)*2.-1.;
        vec3 rgb=texture2D(image,st+px*corner).rgb;
        sum+=rgb*smoothstep(.82,2.,max(max(rgb.r,rgb.g),rgb.b));
      }
      gl_FragColor=vec4(min(sum*.25,vec3(4.)),1.);
    }
  `);
  const grade=pass(`
    void main(){
      vec2 uv = st;
      if (immersed >= 0.) {
        uv += .0026*sin(st.yx*vec2(37.,28.)+immersed*vec2(2.,-1.7));
      }
      vec3 rgb=texture2D(image,uv).rgb;
      if (immersed >= 0.) rgb *= vec3(.59,.92,1.08);
      vec3 bloom=vec3(0.);
      for(int i=0;i<8;i++){
        float a=float(i)*2.4;
        bloom+=texture2D(light,st+px*vec2(cos(a),sin(a))*(3.+float(i)*2.55)).rgb;
      }
      rgb=(rgb+.033*bloom)*ev;
      ${ultra ? `
        float luminance=dot(rgb,vec3(.2126,.7152,.0722));
        rgb=mix(vec3(luminance),rgb,1.075);
        rgb=max(vec3(0.),rgb-.004)*1.064;
        rgb*=mix(vec3(.91,.98,1.065),vec3(1.04,1.015,.98),smoothstep(.03,.57,luminance));
      ` : ''}
      // Soft shoulder retains colour in the sky and painted shop fronts.
      rgb*=.94+.06*smoothstep(.01,.11,max(rgb.r,max(rgb.g,rgb.b)));
      vec3 peak=max(rgb-.56,0.);
      rgb=min(rgb,.56)+.46*peak/(peak+.46);
      rgb*=1.04-.26*dot(st-.5,st-.5);
      gl_FragColor=vec4(rgb,1.);
      #include <colorspace_fragment>
    }
  `);
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),extract);
  quad.frustumCulled=false;
  screen.add(quad);
  let active=false;
  return {
    start(){
      const {width:w,height:h}=renderer.domElement;
      active=(ultra || w*h<=2600000) && w>0 && h>0;
      if (!active) return;
      full.setSize(w,h);
      bright.setSize(Math.ceil(w/4),Math.ceil(h/4));
      uniforms.px.value.set(1/w,1/h);
      world?.setSize(w,h);
      renderer.setRenderTarget(world || full);
    },
    composite(view,sun,night,indoors){
      if (!active || !world) return;
      uniforms.night.value=night;
      uniforms.roofed.value=indoors;
      uniforms.eyeFrame.value=view.matrixWorld;
      uniforms.unproject.value=view.projectionMatrixInverse;
      uniforms.sunward.value.copy(sun.position).normalize();
      uniforms.toSun.value=sun.shadow.matrix;
      uniforms.sunDepth.value=sun.shadow.map.depthTexture;
      uniforms.frustum.value.set(view.near,view.far,.5*world.height*view.projectionMatrix.elements[5]);
      quad.material=contact;
      renderer.setRenderTarget(full);
      renderer.clear();
      renderer.render(screen,camera);
    },
    finish(lighting, timeUnderwater = -1){
      if (!active) return;
      uniforms.ev.value=lighting.exposure;
      uniforms.immersed.value=timeUnderwater;
      quad.material=extract;
      renderer.setRenderTarget(bright);
      renderer.render(screen,camera);
      quad.material=grade;
      renderer.setRenderTarget(null);
      renderer.render(screen,camera);
    },
    dispose(){world?.dispose(); contact.dispose(); full.dispose(); bright.dispose(); quad.geometry.dispose(); extract.dispose(); grade.dispose();}
  };
}
