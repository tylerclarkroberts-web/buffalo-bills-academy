// Side profiles use [longitudinal position, height]. The front is -Z.
import * as T from 'three';

export function arsenalArms(painted, cyl, cone, detailed, display) {
  const ink = [.009,.012,.019], peacock = [.012,.19,.18], cream = [.88,.78,.53];
  const indigo = [.033,.024,.085], wine = [.23,.018,.034], ember = [.98,.16,.026];
  const bluing = [.043,.071,.114];
  const nickel = [.275,.354,.401];
  const actions = {};

  // Moving assemblies get a pivot. World copies keep their ammunition baked
  // into the receiver, independent of the local player's magazine.
  function mechanism(id, body, pieces, origin, pose) {
    if (display) body.push(...pieces);
    else actions[id] = { pieces, origin, pose };
  }

  // Preserve complete facets when hiding the spent end of a feed. Sections
  // can have different vertex counts (e.g. the last central crystal).
  function feed(id, body, sections) {
    const ends = [0];
    for (const pieces of sections) {
      const n = pieces.reduce((total,g)=>total+g.attributes.position.count,0);
      ends.push(ends.at(-1)+n);
    }
    const length = sections.length;
    if (display) body.push(...sections.flat());
    else actions[id] = {
      // Append after all the fixed trim so the counter costs no extra draw.
      pieces: sections.flat(),
      pose(mesh, fraction) {
        const fixed = mesh.geometry.attributes.position.count - ends.at(-1);
        const n = Math.ceil(fraction * length);
        mesh.geometry.setDrawRange(0, fixed+ends[n]);
      },
    };
  }

  // Loft cross sections [z, centre y, half width, half height, centre x].
  // Broad flats join chamfers instead of extruding a silhouette straight
  // through the gun. Darken the belly and catch light on the two shoulders.
  function shell(sections, color) {
    const profile = [[1,.46],[.82,.83],[.46,1],[-.46,1],[-.82,.83],[-1,.46],
      [-1,-.53],[-.69,-.94],[.69,-.94],[1,-.53]];
    const pos = [], colors = [];
    const rings = sections.map(([z,y,w,h,x=0]) => profile.map(([u,v]) => [x+w*u,y+h*v,z]));
    function triangle(a,b,c,k) {
      pos.push(...a,...b,...c);
      for (let i=0; i<3; i++) colors.push(color[0]*k,color[1]*k,color[2]*k);
    }
    for (let j=0; j<profile.length; j++) {
      const next = (j+1)%profile.length;
      const tint = [1.12,1.29,1,1.29,1.12,.93,.74,.58,.74,.93][j];
      for (let i=1; i<rings.length; i++) {
        const a = rings[i-1], b = rings[i];
        triangle(a[j],a[next],b[next],tint);
        triangle(b[next],b[j],a[j],tint);
      }
      if (j>0 && next) {
        const front = rings[0], back = rings.at(-1);
        triangle(front[0],front[next],front[j],.72);
        triangle(back[0],back[j],back[next],.82);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    return g;
  }

  const coal = [.024, .029, .036], rubber = [.012, .015, .018], iron = [.072, .084, .096];
  const alloy = [.145, .165, .182], steel = [.26, .29, .315], silver = [.44, .48, .52];
  const champagne = [.58, .56, .49], bronze = [.44, .24, .09];
  const brass = [.72, .34, .048], gold = [.92, .64, .14], copper = [.66, .28, .09];
  const jade = [.014, .30, .25], emerald = [.032, .29, .095], mint = [.016, .91, .97];
  const ruby = [.62, .045, .065];
  const plum = [.13, .032, .25], violet = [.26, .065, .56], rose = [.98, .09, .54];
  const cobalt = [.055, .14, .46], navy = [.032, .082, .28], sky = [.12, .28, .66];
  const plasma = [.02, .82, .98], acid = [.34, .92, .12], amber = [.96, .48, .06];
  const ivory = [.74, .69, .56], wood = [.28, .12, .045], olive = [.16, .21, .11], oliveDk = [.10, .13, .075];

  function hoop(radius, wire, rows, sides) {
    return new T.TorusGeometry(radius,wire,detailed ? rows : 4,detailed ? sides : Math.min(12,sides));
  }
  function plate(width, points, color, x = 0, bevel = .003) {
    const shape = new T.Shape(points.map(([z, y]) => new T.Vector2(z, y)));
    const g = new T.ExtrudeGeometry(shape, { depth: width, bevelEnabled: !!bevel, bevelSegments: 1, bevelSize: bevel, bevelThickness: bevel });
    return painted(g.rotateY(-Math.PI / 2).translate(x + width / 2, 0, 0), color);
  }
  const block = (w, h, d, x, y, z, c, angle = 0, ry = 0, rz = 0) => {
    const g = new T.BoxGeometry(w, h, d);
    if (angle) g.rotateX(angle);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    return painted(g.translate(x, y, z), c);
  };
  const tube = (x, y, a, b, r, c, seg = 16) => cyl(r, r, b - a, seg, x, y, (a + b) / 2, c);
  const segment = (p0, p1, r, c, seg = 10) => {
    const a = new T.Vector3(...p0), b = new T.Vector3(...p1);
    const dir = b.clone().sub(a), len = dir.length();
    const g = new T.CylinderGeometry(r, r, len, seg);
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    g.applyQuaternion(q);
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    return painted(g, c);
  };
  const rivet = (x, y, z, r = .0042, c = silver) => cyl(r, r, .004, 8, x, y, z, c, 'z');
  const bolt = (x, y, z, r = .0065) => [
    cyl(r * 1.15, r * 1.15, .0035, 10, x, y, z, coal, 'z'),
    cyl(r * .85, r * .85, .005, 6, x + (x > 0 ? .0015 : -.0015), y, z, silver, 'z'),
  ];
  // Broad steel flutes cut into a dark cylinder. Build the panels in a
  // radial frame, then rotate the whole assembly about its true axle.
  function rotor(id, parts, y, front, back, radius, n) {
    const dz=back-front, z=(front+back)/2, short=id==='chata';
    const pieces=[tube(0,y,front,back,radius*.94,coal,24)];
    for (const end of [front,back]) {
      pieces.push(tube(0,y,end-.009,end+.009,radius*1.04,short ? iron : steel,24),
        tube(0,y,end-.004,end+.004,radius*1.05,alloy,24));
    }
    for (let i=0;i<n;i++) {
      const a=i*Math.PI*2/n;
      const stripe=(w,h,d,r,depth,c)=>pieces.push(block(w,h,d,0,r,depth,c).rotateZ(a).translate(0,y,0));
      const w=radius*(short ? 1.03 : .85);
      stripe(w,.024,dz-.009,radius*.884,z,iron);
      stripe(w*.82,.011,dz-.026,radius-.001,z,alloy);
      stripe(w*.58,.012,dz-.037,radius+.001,z,coal);
      stripe(w*.42,.006,dz*.48,radius+.005,z-.006,short ? iron : bluing);
      stripe(w*.47,.006,.006,radius+.006,back-.026,i===0 ? amber : steel);
      const x=Math.sin(a)*radius*.65, cy=y+Math.cos(a)*radius*.65;
      pieces.push(tube(x,cy,front-.011,front-.007,radius*.27,ink,12),
        tube(x,cy,back+.007,back+.011,radius*.21,bronze,12));
      if(detailed) for (const side of [-1,1]) {
        pieces.push(cyl(.004,.004,.006,6,side*w*.37,radius+.005,front+.019,steel,'y')
          .rotateZ(a).translate(0,y,0));
      }
    }
    mechanism(id,parts,pieces,[0,y,z],(mesh,fraction,reload,kick)=>{
      mesh.rotation.z=2*Math.PI*(1-fraction-kick/n);
      mesh.position.x=-.13*reload.magOut;
      mesh.position.y=y-.07*reload.magOut;
    });
  }

  // Exposed drums: fluted lobes ride the axle, held between fixed cheeks.
  function drum(id,parts,n,z0,z1,r,metal,flute) {
    const y=.008, cylinder = [tube(0,y,z0,z1,r*.85,metal,24)];
    for (const z of [z0,z1]) {
      cylinder.push(tube(0,y,z-.005,z+.005,r,metal,24),
        tube(0,y,z-.002,z+.002,r*1.02,metal===brass ? gold : steel,24));
    }
    for (let i=0;i<n;i++) {
      const a=i*Math.PI*2/n;
      const x=Math.sin(a)*r*.68, cy=y+Math.cos(a)*r*.68;
      cylinder.push(tube(x,cy,z0+.004,z1-.004,r*.32,flute,12),
        tube(x,cy,z1-.022,z1-.009,r*.34,brass,12),
        tube(x,cy,z1+.005,z1+.007,r*.24,bronze,12));
      if (detailed) cylinder.push(tube(x,cy,z1+.007,z1+.008,r*.11,gold,10));
    }
    mechanism(id,parts,cylinder,[0,y,(z0+z1)/2],(mesh,fraction,reload,kick)=>{
      mesh.rotation.z = Math.PI*2*(1-fraction-kick/n);
      mesh.position.x = -.109*reload.magOut;
    });
  }

  // The bright cutting edge is wider than its core at the grind line.
  function grind(parts,x,w,outline,edge) {
    parts.push(plate(w,outline,wine,x,.0015),plate(w+.003,edge,nickel,x,.001));
    for (const s of [-1,1]) {
      const inset=outline.map(([z,y])=>[z*.92+outline[1][0]*.08,y*.68-.011]);
      parts.push(plate(.002,inset,ruby,x+s*(w*.5+.001),.0005));
    }
  }

  function cassette(parts, x, y, z, h, d, col = alloy, trim = coal) {
    const s = Math.sign(x) || 1;
    parts.push(
      block(.006, h, d, x, y, z, col),
      block(.005, h * .38, d * .74, x + s * .003, y, z, trim),
      block(.004, h * .14, d * .62, x + s * .005, y - h * .08, z, silver),
      ...bolt(x + s * .003, y, z - d * .4, .0055),
      ...bolt(x + s * .003, y, z + d * .4, .0055),
    );
  }
  // Recessed cabochons, edged in metal like the old canyon parade guns.
  const jewel = (x,y,z,w,h,d,c) => painted(new T.OctahedronGeometry(1).scale(w,h,d).translate(x,y,z),c);
  function badge(parts,x,y,z,r,stone,frame=brass) {
    const s = Math.sign(x);
    parts.push(cyl(r,r,.006,12,x,y,z,ink,'z'),
      cyl(r*.88,r*.88,.007,12,x+s*.002,y,z,frame,'z'),
      cyl(r*.69,r*.69,.007,12,x+s*.004,y,z,coal,'z'),
      jewel(x+s*.008,y,z,.005,r*.64,r*.43,stone));
    if (detailed) for (let i=0;i<8;i++) {
      const a=i*Math.PI/4;
      parts.push(block(.003,.005,.002,x+s*.006,y+r*.79*Math.cos(a),z+r*.79*Math.sin(a),cream,a));
    }
  }

  // Rear glass, layered so a lens still reads when the sun is behind it.
  function lens(parts,x,y,z,r,glass) {
    parts.push(tube(x,y,z-.003,z+.002,r,ink),
      tube(x,y,z+.002,z+.003,r*.83,glass,20),
      tube(x,y,z+.003,z+.004,r*.63,peacock),
      tube(x-r*.34,y+r*.34,z+.004,z+.005,r*.17,[.4,.84,.94],10),
      tube(x,y,z+.004,z+.005,r*.058,mint,8));
    if (detailed) for (let i=0;i<4;i++) {
      const a=i*Math.PI/2;
      parts.push(block(.001,r*.28,.001,x+Math.sin(a)*r*.46,y+Math.cos(a)*r*.46,z+.00435,cream,0,0,-a));
    }
  }

  // Radial enamel dial. Rotate its separate needle about the spindle.
  function dial(id,parts,x,y,z,r) {
    parts.push(tube(x,y,z-.024,z,r*1.18,coal,20),
      tube(x,y,z-.013,z+.003,r*1.11,brass,20),
      tube(x,y,z+.003,z+.004,r,ivory,24),
      tube(x,y,z+.004,z+.01,r*.115,ink,10));
    for (let i=0;i<=12;i++) {
      const a=(i-6)*.34;
      parts.push(block(.002,i%3 ? .004 : .008,.001,x+r*.74*Math.sin(a),y+r*.74*Math.cos(a),z+.00435,i<3 ? ruby : coal,0,0,-a));
    }
    mechanism(id,parts,[block(.0035,r*.86,.002,x,y+r*.25,z+.007,ruby)],[x,y,z],
      (mesh,fraction) => { mesh.rotation.z = 2.04-fraction*4.08; });
  }

  function optic(parts, x, y, z0, z1, r, bodyCol, lensCol, hasMount = true, trimCol = brass) {
    const zm = (z0 + z1) / 2, len = z1 - z0;
    if (hasMount) {
      for (const tz of [z0 + len * .28, z0 + len * .72]) {
        parts.push(block(r * 1.65, r * 1.6, .022, x, y - r * 1.33, tz, coal));
        parts.push(painted(hoop(r * 1.08, .0045, 5, 16).translate(x, y, tz), iron));
      }
    }
    parts.push(
      tube(x, y, z0 + .012, z1 - .01, r, bodyCol, 20),
      tube(x, y, z0, z0 + .028, r * 1.16, iron, 20),
      painted(hoop(r * 1.16, .0048, 6, 20).translate(x, y, z0 + .004), trimCol),
      tube(x, y, z0 - .003, z0 + .002, r * .94, lensCol, 16),
      tube(x, y, z1 - .014, z1 + .008, r * 1.14, rubber, 20),
      painted(hoop(r * 1.08, .004, 5, 20).translate(x, y, z1 - .022), steel),
      cyl(r * .56, r * .56, .018, 12, x, y + r * 1.12, zm, coal, 'y'),
      cyl(r * .44, r * .44, .024, 12, x, y + r * 1.2, zm, trimCol, 'y'),
      cyl(r * .48, r * .48, .018, 12, x + r * 1.1, y, zm, coal, 'z'),
      cyl(r * .36, r * .36, .022, 10, x + r * 1.16, y, zm, trimCol, 'z'),
    );
    lens(parts,x,y,z1+.008,r*.99,jade);
    if (detailed) for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      parts.push(block(.004, .004, .016, x + Math.sin(a) * r * 1.17, y + Math.cos(a) * r * 1.17, z0 + .018, steel, 0, 0, -a));
    }
  }
  function alienOptic(parts, x, y, z0, z1, h, w, shellCol, lensCol, trimCol = silver) {
    const r = h*.5, zm = (z0+z1)/2;
    parts.push(
      shell([[z0,y,w*.49,r*.93],[z0+.024,y,w*.65,r*1.22],[z1-.025,y,w*.57,r*1.08],[z1,y,w*.62,r*1.14]],shellCol),
      tube(x,y,z0-.003,z0+.01,r,coal),tube(x,y,z0-.004,z0,r*.76,lensCol),
      tube(x,y,z1-.018,z1+.009,r*1.16,ink,20),tube(x,y,z1-.013,z1-.009,r*1.2,trimCol),
      tube(x,y,z1+.004,z1+.01,r*1.12,alloy,20),
      block(w*.94,.012,(z1-z0)*.7,x,y-r,zm,trimCol));
    lens(parts,x,y,z1+.01,r, lensCol===acid ? emerald : violet);
    for (const s of [-1,1]) {
      strake(parts,s*w*.57,y,zm,h*.67,(z1-z0)*.85,indigo);
      jewelTrim(parts,s*w*.69,y,zm,lensCol);
    }
  }
  function jewelTrim(parts,x,y,z,c) {
    parts.push(jewel(x,y,z,.004,.006,.031,c));
    if (detailed) for (const k of [-1,1]) parts.push(jewel(x,y,z+.035*k,.004,.004,.006,gold));
  }
  function vents(parts, x, y, z0, count, step, h = .02, col = rubber, tilt = -.35) {
    for (let i = 0; i < count; i++) {
      parts.push(block(.007, h, .008, x, y, z0 + i * step, col, tilt));
    }
  }
  function gripRibs(parts, x, y0, z0, count, dy, dz, w, col = coal, angle = -.28) {
    for (let i = 0; i < count; i++) {
      parts.push(block(w, .006, .012, x, y0 + i * dy, z0 + i * dz, col, angle));
    }
  }
  function barrel(parts, x, y, tip, end, r, rim = steel) {
    const bore = new T.CylinderGeometry(r*.71,r*.71,r*.64,16,1,true);
    // Face the open tube inward. A dark recessed cap sits behind the crown.
    const index = bore.index.array;
    for (let i=0;i<index.length;i+=3) [index[i],index[i+1]]=[index[i+1],index[i]];
    bore.computeVertexNormals();
    parts.push(
      tube(x,y,tip+r*.74,end,r,iron,20),
      tube(x,y,tip+r*.51,tip+r*.94,r*1.09,alloy,20),
      tube(x,y,tip+r*.48,tip+r*.55,r*.97,ink,16),
      painted(new T.RingGeometry(r*.71,r*1.06,20).rotateY(Math.PI).translate(x,y,tip+.002),rim),
      painted(bore.rotateX(Math.PI/2).translate(x,y,tip+.002+r*.32),ink),
      painted(hoop(r*.93,r*.14,5,20).translate(x,y,tip+r*.14),rim));
  }
  function strake(parts, x, y, z, h, len, col, bevel = .0015) {
    parts.push(plate(.012, [[z - len * .5, y - h * .18], [z - len * .28, y + h * .5], [z + len * .34, y + h * .44], [z + len * .5, y - h * .1], [z + len * .26, y - h * .5], [z - len * .3, y - h * .42]], col, x, bevel));
  }

  // 1. REVÓLVER — turquoise inlay, brass cylinder and a split spur.
  const revolver = [
    plate(.058, [[-.102,.065],[.1,.065],[.12,.042],[.05,.038],[-.069,.038],[-.069,-.03],[-.10,-.03]],iron),
    plate(.062, [[.054,.06],[.102,.06],[.124,-.044],[.054,-.046]],iron),
    plate(.072, [[.062, .064], [.126, .042], [.126, -.026], [.062, -.032]], alloy),
    // Squared heavy top barrel shroud with chamfered spine
    plate(.062, [[-.416, .072], [-.082, .072], [-.082, .008], [-.408, .008]], alloy),
    plate(.048, [[-.412, .086], [-.09, .086], [-.09, .066], [-.412, .066]], coal),
    // Armored grip (rubberized frame + walnut inset panels + brass pommel)
    plate(.05, [[.086, -.034], [.136, -.03], [.196, -.168], [.124, -.188], [.08, -.088]], rubber),
    plate(.054, [[.098, -.048], [.13, -.046], [.18, -.156], [.126, -.17]], wood, 0, .0015),
    plate(.054, [[.124, -.03], [.14, -.03], [.20, -.168], [.184, -.172]], steel),
    plate(.056, [[.118, -.176], [.196, -.162], [.202, -.186], [.124, -.20]], brass),
    // Closed trigger guard & steel trigger
    plate(.018, [[-.048, -.036], [-.02, -.088], [.082, -.088], [.088, -.036], [.074, -.036], [.07, -.076], [-.012, -.076], [-.034, -.036]], brass, 0, .001),
    plate(.014, [[.032, -.034], [.046, -.034], [.032, -.072], [.016, -.072]], silver, 0, .001),
    // Checkered spurred hammer
    plate(.018, [[.088, .048], [.118, .092], [.148, .086], [.136, .068], [.114, .068], [.106, .034]], silver, 0, .0015),
    block(.022, .008, .022, 0, .088, .136, rubber, .35),
    // Deeper twin-hooked crimson front blade dropping cleanly below the muzzle
    plate(.044, [[-.396, .012], [-.088, .012], [-.088, -.02], [-.388, -.02]], coal),
    // Rear notch sight + dovetailed front fiber sight
    block(.042, .018, .028, 0, .078, .078, coal),
    block(.012, .012, .006, -.014, .084, .092, mint), block(.012, .012, .006, .014, .084, .092, mint),
    block(.030, .008, .036, 0, .086, -.394, brass),
    block(.014, .02, .026, 0, .096, -.394, iron),
    block(.009, .01, .02, 0, .105, -.39, mint),
    // Lower beefy fluted 6-chamber brass drum + swing-out crane hinge
    tube(0, .008, -.074, .056, .015, iron, 12),
    block(.022, .016, .062, -.028, -.028, -.092, iron),
    rivet(-.04, -.028, -.088, .005, silver),
    block(.01, .018, .034, -.042, .024, .074, brass),
  ];
  barrel(revolver, 0, .038, -.428, -.36, .025, brass);
  drum('revolver',revolver,6,-.062,.047,.053,brass,bronze);
  grind(revolver,0,.018,[[-.418,-.018],[-.24,-.018],[-.266,-.073],[-.345,-.091],[-.425,-.112]],
    [[-.426,-.112],[-.346,-.094],[-.264,-.075],[-.257,-.059],[-.345,-.076],[-.417,-.094]]);
  grind(revolver,0,.016,[[-.224,-.018],[-.112,-.018],[-.14,-.055],[-.242,-.081]],
    [[-.241,-.081],[-.139,-.056],[-.13,-.045],[-.229,-.064]]);
  revolver.push(shell([[-.409,.073,.027,.011],[-.367,.079,.032,.014],[-.136,.079,.032,.014],[-.08,.074,.024,.01]],peacock),
    block(.012,.003,.272,0,.093,-.246,brass),
    tube(0,.016,.123,.134,.026,bronze),
    tube(0,.016,.134,.136,.021,ink), jewel(0,.016,.138,.012,.018,.004,mint));
  for (let i=0;i<7;i++) {
    revolver.push(jewel(0,.095,-.36+i*.038,.012,.003,.014,i%2 ? jade : cream));
    if (detailed) revolver.push(block(.021,.002,.002,0,.093-i*.00085,.127+i*.0025,steel,.34));
  }
  gripRibs(revolver, 0, -.062, .122, 5, -.022, .009, .054, coal, -.34);
  for (const s of [-1, 1]) {
    strake(revolver,s*.034,.041,-.245,.044,.312,peacock);
    for (let i=0;i<6;i++) revolver.push(jewel(s*.043,.043,-.345+i*.039,.004,.009,.014,i%2 ? gold : cream));
    badge(revolver,s*.04,.011,.094,.022,mint);
    for (let i=0;i<5;i++) revolver.push(block(.004,.016,.006,s*.034,.06,-.187+.016*i,gold,-.43));
    revolver.push(
      block(.004, .005, .20, s * .04, .054, -.245, gold),
      block(.004, .003, .18, s * .04, .029, -.245, brass),
      cyl(.016, .016, .006, 12, s * .029, -.104, .134, brass, 'z'),
      cyl(.01, .01, .008, 10, s * .031, -.104, .134, jade, 'z'),
      // Armored angled cheek bar protecting the lower cylinder face
      block(.012, .022, .12, s * .046, -.034, -.01, steel),
    );
    vents(revolver, s * .034, .018, -.355, 4, .048, .012, rubber, 0);
    if (detailed) for (const z of [-.37, -.29, -.18]) revolver.push(...bolt(s * .012, -.044, z, .005));
    if (detailed) revolver.push(...bolt(s * .037, .024, .09, .005));
    if (detailed) revolver.push(rivet(s * .029, -.062, .122, .0045, brass), rivet(s * .029, -.154, .148, .0045, brass));
  }

  // 2. LAS CUATES — mirror-image side feeds and matching lacquered jackets.
  const cuates = [];
  for (const sx of [-.142, .142]) {
    const outSide = sx > 0 ? 1 : -1;
    cuates.push(
      // Compact squared receiver with sloped nose cap
      plate(.058, [[-.288, .054], [.088, .054], [.112, .03], [.112, -.028], [.038, -.036], [-.276, -.034]], iron, sx),
      plate(.064, [[-.284, .052], [.074, .052], [.074, .064], [-.284, .064]], coal, sx),
      plate(.056, [[.086, .042], [.118, .03], [.118, -.024], [.086, -.03]], alloy, sx),
      // Main pistol grip + teal baseplate
      plate(.044, [[.024, -.03], [.078, -.03], [.112, -.164], [.056, -.178]], rubber, sx),
      plate(.048, [[.054, -.17], [.114, -.158], [.118, -.176], [.058, -.188]], jade, sx),
      // Trigger guard & trigger
      plate(.015, [[-.036, -.03], [-.022, -.074], [.042, -.074], [.046, -.03], [.034, -.03], [.03, -.064], [-.014, -.064], [-.024, -.03]], alloy, sx, .001),
      plate(.011, [[.006, -.03], [.016, -.03], [.008, -.06], [-.004, -.06]], silver, sx, .001),
      // integrated vertical folding foregrip right under the ribbed nose shroud
      plate(.034, [[-.246, -.032], [-.196, -.032], [-.17, -.152], [-.22, -.144]], rubber, sx),
      block(.038, .016, .056, sx, -.152, -.198, iron),
      // Horizontal magazine lies along the outside cheek.
      block(.04,.044,.194,sx+outSide*.036,.004,-.094,ink),
      shell([[-.201,.003,.012,.017,sx+outSide*.058],[-.178,.003,.018,.028,sx+outSide*.058],
        [-.018,.003,.018,.028,sx+outSide*.058],[.017,.003,.014,.021,sx+outSide*.058]],alloy),
      block(.04,.055,.014,sx+outSide*.058,.003,.007,steel),
      block(.006,.03,.17,sx+outSide*.075,.003,-.093,iron),
      block(.008,.01,.148,sx+outSide*.076,.002,-.092,coal),
      block(.009,.006,.051,sx+outSide*.076,.002,-.14,bronze),
      ...bolt(sx+outSide*.08,.004,-.025,.005),
      ...bolt(sx+outSide*.08,.004,-.168,.005),
      // Boxy top reflex sight rail frame + glowing cyan ammo bar + flat stubby muzzle
      plate(.036, [[.038, .058], [.082, .058], [.082, .08], [.054, .08]], alloy, sx, .0015),
      shell([[-.105,.063,.021,.012,sx],[-.029,.074,.032,.021,sx],[.082,.074,.032,.022,sx],[.105,.06,.029,.02,sx]],bluing),
      block(.052,.028,.012,sx,.065,.105,ink),
      block(.016,.005,.105,sx,.095,.029,coal),
      ...[-1,1].map(s=>block(.005,.005,.107,sx+s*.012,.094,.029,steel)),
      ...[0,1,2].map(i=>block(.04,.007,.011,sx,.082,-.12-i*.025,i===0 ? brass : steel)),
      tube(sx,.008,.114,.123,.022,alloy),
      tube(sx,.008,.123,.125,.015,ink),jewel(sx,.008,.126,.011,.014,.003,gold),
      block(.042, .022, .09, sx, .068, -.14, coal),
      block(.014, .028, .018, sx, .072, -.272, iron),
      block(.008, .012, .01, sx, .084, -.272, mint),
      // Ribbed barrel jacket.
      block(.064, .064, .112, sx, .012, -.306, coal),
      block(.05, .05, .018, sx, .012, -.364, alloy),
      tube(sx, .012, -.376, -.352, .016, rubber, 14),
      painted(hoop(.02, .0045, 5, 16).translate(sx, .012, -.372), steel),
      // Telescopic shoulder pads and slotted guide rails.
      shell([[.083,.007,.025,.027,sx],[.113,.009,.028,.024,sx],[.212,.009,.025,.024,sx],[.246,.006,.031,.022,sx]],iron),
      block(.059,.018,.113,sx,.009,.167,coal),
      plate(.053,[[.173,.027],[.238,.036],[.257,-.073],[.167,-.107],[.165,-.079],[.214,-.045],[.204,.004],[.173,.008]],alloy,sx),
      plate(.066,[[.232,.036],[.246,.034],[.265,-.072],[.248,-.078]],rubber,sx),
      block(.062,.024,.065,sx,-.076,.201,coal,.35),
      ...[-1,1].map(s=>block(.005,.007,.067,sx+s*.029,.008,.155,steel)),
      ...bolt(sx+outSide*.03,.006,.221),
      ...[-1,1].flatMap(s=>[
        plate(.006,[[.036,-.049],[.074,-.047],[.103,-.149],[.067,-.155]],iron,sx+s*.023,.001),
        block(.009,.036,.024,sx+s*.024,-.116,.08,coal,-.24)]),
      // Side ejection port + charging handle + selector pip
      block(.007, .02, .052, sx - outSide * .031, .028, -.088, brass),
      block(.022, .01, .012, sx - outSide * .042, .038, -.148, silver),
      rivet(sx + outSide * .031, -.012, .055, .005, rose),
    );
    gripRibs(cuates, sx, -.064, .068, 5, -.02, .006, .048, coal, -.28);
    gripRibs(cuates, sx, -.06, -.213, 4, -.02, .005, .041, iron, -.22);
    for (let i = 0; i < 6; i++) {
      cuates.push(block(.07, .008, .009, sx, .044, -.26 - i * .017, rubber));
      cuates.push(block(.008, .044, .009, sx + outSide * .034, .012, -.26 - i * .017, rubber));
      cuates.push(block(.008, .044, .009, sx - outSide * .034, .012, -.26 - i * .017, rubber));
    }
    for (const s of [-1, 1]) {
      badge(cuates,sx+s*.032,.011,.038,.017,mint,steel);
      cuates.push(
        block(.005, .007, .14, sx + s * .031, .006, -.16, alloy),
        ...bolt(sx + s * .03, .03, .06, .0045),
      );
    }
  }
  feed('cuates',cuates,Array.from({length:5},(_,i)=>[-.142,.142].map(x=>
    block(.0055,.014,.003,x+.008*(i-2),.065,.112,i ? mint : gold))));

  // 3. LA CHATA — a wraparound knuckle bow and a single backswept talon.
  const chata=[
    shell([[-.345,.043,.051,.029],[-.321,.046,.069,.041],[-.119,.044,.071,.044],
      [-.043,.043,.068,.043],[.031,.034,.053,.027],[.154,.026,.039,.026]] ,iron),
    plate(.085,[[-.33,.01],[-.27,.021],[-.255,-.055],[-.333,-.041]],coal),
    plate(.091,[[-.135,.01],[-.021,.027],[.016,.006],[-.012,-.048],
      [.013,-.119],[-.133,-.114]],coal),
    plate(.05,[[.015,.006],[.064,.011],[.142,-.102],[.109,-.132],[.086,-.069]],rubber),
    plate(.058,[[.049,-.051],[.093,-.019],[.116,-.055],[.083,-.084]],iron),
    plate(.042,[[-.072,-.091],[.032,-.124],[.087,-.121],[.136,-.084],[.176,-.088],[.149,-.123],
      [.098,-.148],[.056,-.152],[-.077,-.122]],iron),
    plate(.066,[[.132,.061],[.157,.069],[.201,-.043],[.19,-.048],[.14,.006]],iron),
    plate(.015,[[-.134,-.096],[-.032,-.107],[.009,-.133],[.045,-.174],[.067,-.253],
      [.026,-.199],[-.037,-.16],[-.133,-.14]],alloy,0,.003),
    plate(.02,[[-.131,-.123],[-.026,-.146],[.033,-.192],[.066,-.252],[.023,-.201],
      [-.042,-.163],[-.131,-.142]],nickel,0,.001),
    tube(0,.042,.062,.158,.024,coal),
    block(.08,.015,.048,0,.091,-.119,coal),
    block(.058,.015,.038,0,.091,-.29,coal),
    block(.013,.019,.012,0,.101,-.29,amber),
    ...Array.from({length:6},(_,i)=>block(.041,.009,.007,0,.056,.055+i*.013,i>3 ? amber : iron))
  ];
  barrel(chata,0,.04,-.354,-.29,.032,steel);
  rotor('chata',chata,-.07,-.24,-.151,.091,5);
  for (const s of [-1,1]) {
    chata.push(
      plate(.009,[[-.344,.071],[-.305,.089],[-.069,.089],[.026,.043],[.015,.026],[-.119,.023],[-.146,.062],[-.318,.056]],alloy,s*.068),
      plate(.008,[[-.134,-.016],[-.064,-.005],[-.033,-.022],[-.018,-.091],[-.133,-.095]],alloy,s*.048),
      plate(.005,[[-.128,-.042],[-.061,-.033],[-.049,-.049],[-.128,-.068]],iron,s*.055),
      block(.012,.007,.027,s*.053,-.021,-.053,amber,.11),
      block(.007,.02,.111,s*.045,.032,.087,ink),
      ...bolt(s*.054,-.079,-.061,.009),...bolt(s*.07,.056,-.146),
      block(.014,.018,.028,s*.025,.077,-.003,iron),
      block(.007,.01,.004,s*.025,.079,.012,amber));
    for (let i=0;i<2;i++) chata.push(
      block(.008,.024,.011,s*.075,.062,-.1+i*.019,coal,-.62),
      block(.009,.009,.008,s*.077,.053,-.093+i*.019,amber,-.62),
      block(.007,.015,.006,s*.049,.033,.109+i*.011,amber));
    vents(chata,s*.047,.032,.049,5,.011,.014,steel,0);
  }

  // 4. CLAVADORA — riveted furnace doors and twin hooked jaws.
  const clavadora = [
    // Forward grip under the feed.
    plate(.092, [[-.288, .062], [.084, .062], [.126, .024], [.126, -.034], [.038, -.048], [-.276, -.044], [-.288, -.01]], iron),
    plate(.102, [[-.268, .058], [.068, .058], [.054, .082], [-.254, .082]], coal),
    plate(.062, [[.106, .044], [.152, .028], [.152, -.028], [.106, -.036]], alloy),
    // Chunky angled pistol grip + dark steel pommel + trigger guard
    plate(.052, [[.046, -.042], [.108, -.038], [.148, -.168], [.08, -.182]], rubber),
    plate(.058, [[.076, -.172], [.15, -.16], [.156, -.178], [.082, -.19]], bronze),
    plate(.02, [[-.036, -.042], [-.016, -.086], [.062, -.086], [.068, -.042], [.054, -.042], [.05, -.074], [-.008, -.074], [-.024, -.042]], iron, 0, .001),
    // Forward chunky angled handguard/feed collar
    plate(.052, [[-.224, -.038], [-.148, -.038], [-.176, -.168], [-.242, -.156]], iron),
    block(.058, .016, .072, 0, -.166, -.21, bronze),
    // Recessed spike tray.
    block(.056, .024, .22, 0, .086, -.09, coal),
    block(.05,.007,.209,0,.101,-.091,wine),
    shell([[-.41,.02,.033,.033],[-.39,.02,.046,.046],[-.321,.02,.049,.05],[-.27,.017,.046,.05]],alloy),
    ...[-.389,-.312].map(z=>tube(0,.02,z,z+.018,.052,coal,12)),
    tube(0,.02,-.364,-.355,.048,brass,12),
    shell([[.065,.016,.053,.047],[.108,.014,.063,.054],[.157,.012,.044,.039]],bronze),
    tube(0,.012,.153,.164,.034,ink,12),tube(0,.012,.163,.17,.026,steel,12),
    tube(0,.012,.169,.171,.022,wine,12),jewel(0,.012,.173,.016,.019,.005,amber),
    // Grounded rear sight bridge + ears & front amber sight blade seated solidly on receiver
    block(.078, .014, .034, 0, .062, .084, coal),
    ...[-1, 1].map((s) => block(.014, .034, .028, s * .032, .082, .084, alloy)),
    block(.038, .028, .028, 0, .072, -.236, iron),
    block(.022, .022, .018, 0, .09, -.236, amber),
    // Chunky front blade clamp yoke
    block(.146, .044, .112, 0, -.026, -.236, coal),
  ];
  barrel(clavadora, 0, .02, -.452, -.26, .027, bronze);
  gripRibs(clavadora, 0, -.07, .092, 5, -.02, .006, .056, coal, -.26);
  feed('clavadora',clavadora,Array.from({length:9},(_,i)=>{
    const z=-.18+i*.022;
    clavadora.push(block(.062,.013,.006,0,.101,z-.01,iron));
    return [cyl(.007,.007,.049,8,0,.105,z,amber,'z'),block(.022,.006,.009,0,.111,z,silver)];
  }));
  for (const s of [-1, 1]) {
    grind(clavadora,s*.068,.016,[[-.492,-.022],[-.204,-.022],[-.231,-.092],[-.365,-.113],[-.427,-.147],[-.479,-.19],[-.522,-.069]],
      [[-.521,-.071],[-.479,-.19],[-.425,-.15],[-.364,-.116],[-.23,-.094],[-.222,-.076],[-.374,-.093],[-.441,-.127],[-.471,-.151],[-.51,-.056]]);
    clavadora.push(plate(.009,[[-.263,.045],[-.224,.067],[.047,.067],[.071,.019],[.008,-.01],[-.23,-.013]],wine,s*.05),
      block(.006,.035,.21,s*.056,.021,-.106,ember),...bolt(s*.057,.042,.027),
      block(.01,.021,.158,s*.08,-.06,-.338,ink,.12));
    for (let i=0;i<4;i++) clavadora.push(jewel(s*.087,-.068+i*.005,-.395+i*.036,.004,.008,.013,amber));
    badge(clavadora,s*.064,.008,.093,.032,amber,bronze);
    vents(clavadora, s * .06, .02, -.194, 8, .025, .04, coal, -.32);
    clavadora.push(
      block(.012, .016, .18, s * .057, .056, -.12, bronze),
      block(.014, .012, .054, s * .048, -.026, -.15, amber),
    );
    if (detailed) for (const z of [-.24, -.35, -.44]) clavadora.push(...bolt(s * .076, -.044, z, .0055));
    if (detailed) for (const z of [-.22, -.16, -.10, -.04, .04, .09]) clavadora.push(rivet(s * .048, -.024, z, .0048, bronze));
  }
  clavadora.push(painted(hoop(.016, .004, 5, 14).translate(0, -.018, -.278), bronze));

  // 5. RIFLE DE PLASMA — two deep blue jaws connected only at the grip.
  const plasmaRifle = [
    shell([[-.347,.067,.021,.018],[-.335,.075,.047,.032],[-.298,.092,.062,.046],
      [-.243,.103,.068,.049],[-.162,.114,.063,.048],[-.039,.12,.057,.043],
      [.046,.127,.051,.034],[.066,.121,.045,.021]],navy),
    shell([[-.348,-.061,.021,.014],[-.328,-.076,.049,.034],[-.274,-.092,.06,.046],
      [-.19,-.094,.062,.052],[-.068,-.103,.054,.042],[.012,-.101,.049,.039],[.086,-.09,.037,.015]],cobalt),
    plate(.078,[[-.27,.056],[-.151,.116],[.055,.14],[.151,.139],[.201,.113],
      [.166,.099],[-.052,.07],[-.093,.042],[-.24,.038]],alloy,0,.006),
    plate(.059,[[-.238,-.071],[-.179,-.03],[-.084,-.054],[.033,-.066],
      [.119,-.083],[.089,-.104],[-.194,-.111]],iron,0,.005),
    // The palm recess follows the inside of the two lobes.
    plate(.05,[[-.144,.053],[-.059,.061],[-.069,.023],[-.055,.014],[-.017,.009],
      [-.015,-.012],[-.058,-.023],[-.04,-.071],[-.135,-.06],[-.109,-.032],[-.109,.019]],rubber,0,.006),
    shell([[-.348,.061,.037,.012],[-.32,.071,.059,.036],[-.288,.082,.071,.037],
      [-.26,.089,.072,.029],[-.24,.1,.063,.021]],cobalt),
    shell([[-.347,-.057,.032,.014],[-.325,-.074,.056,.026],[-.291,-.076,.068,.033],
      [-.254,-.065,.068,.023],[-.236,-.056,.052,.011]],sky),
    block(.041,.017,.159,0,.161,-.116,indigo),
    shell([[.034,.129,.015,.009],[.101,.13,.034,.011],[.16,.125,.035,.013],[.19,.114,.023,.01]],navy),
    jewel(0,.139,.117,.013,.006,.041,mint),
    ...[-1,1].map(s=>block(.008,.012,.11,s*.037,.126,.113,coal,.17)),
    jewel(0,.008,-.309,.009,.037,.009,mint),
    ...[-1,1].flatMap(s=>[
      cyl(.019,.014,.026,10,0,.008+s*.043,-.309,iron,'y'),
      cyl(.012,.013,.011,10,0,.008+s*.03,-.309,plasma,'y')])
  ];
  for(const s of [-1,1]) {
    plasmaRifle.push(
      plate(.012,[[-.26,.057],[-.247,.096],[-.158,.107],[-.141,.091],[-.15,.04],[-.24,.04]],coal,s*.063),
      plate(.008,[[-.141,.086],[-.105,.119],[.04,.125],[.074,.103],[-.118,.075]],nickel,s*.055),
      plate(.006,[[-.131,.088],[-.101,.114],[.033,.119],[.047,.106],[-.113,.084]],navy,s*.062),
      plate(.01,[[.05,.105],[.094,.132],[.182,.174],[.198,.166],[.128,.112]],bluing,s*.035),
      plate(.005,[[.088,.12],[.177,.161],[.147,.136]],cobalt,s*.041),
      plate(.01,[[-.234,-.063],[-.203,-.074],[-.037,-.084],[-.042,-.113],[-.207,-.107]],nickel,s*.057),
      plate(.006,[[-.228,-.071],[-.198,-.08],[-.043,-.09],[-.052,-.106],[-.206,-.099]],sky,s*.065),
      jewel(s*.068,-.104,-.16,.006,.006,.023,mint),
      plate(.01,[[.002,-.096],[.083,-.09],[.126,-.13],[.045,-.12]],bluing,s*.034),
      jewel(s*.051,.12,.099,.007,.005,.04,plasma));
    for(let i=0;i<6;i++){
      const z=-.244+i*.016;
      plasmaRifle.push(block(.014,.051,.013,s*.071,.07,z,steel,-.17),
        jewel(s*.079,.071,z,.003,.015,.008,ink),
        jewel(s*.081,.071,z,.003,.009,.005,mint),
        block(.006,.058,.004,s*.029,-.001,-.105+i*.009,iron,.5));
    }
    for(let i=0;i<3;i++) plasmaRifle.push(block(.012,.027,.013,s*.061,-.071,-.204+i*.042,iron,-.23));
  }
  feed('plasma',plasmaRifle,Array.from({length:7},(_,i)=>[
    block(.025,.006,.014,0,.171,-.178+i*.021,i ? mint : rose)
  ]));

  // PISTOLA DE CHISPAS — articulated emitter tips, an exposed power
  // cell and amber conduits curving under the forward knuckle bow.
  const enamelBlue=[.036,.145,.29];
  const chispas=[
    shell([[-.234,.068,.04,.019],[-.194,.074,.055,.033],[-.126,.081,.052,.032],
      [-.022,.083,.054,.029],[.039,.083,.05,.023],[.092,.072,.041,.02],[.133,.048,.034,.016]],
      enamelBlue),
    plate(.08,[[-.174,.073],[.082,.091],[.131,.042],[.106,.02],[.047,.031],
      [.004,.015],[-.154,.036]],coal,0,.005),
    plate(.059,[[.064,.055],[.13,.044],[.154,.009],[.152,-.047],[.125,-.098],
      [.102,-.119],[.064,-.082],[.093,-.045],[.096,-.004]],iron,0,.007),
    plate(.065,[[-.092,.044],[.002,.028],[-.018,-.04],[-.06,-.124],[-.164,-.073],
      [-.115,-.032]],coal,0,.005),
    shell([[-.237,-.058,.04,.023],[-.199,-.072,.052,.035],[-.157,-.103,.05,.043],
      [-.103,-.123,.052,.04],[-.057,-.141,.053,.04],[.013,-.161,.051,.046],[.036,-.177,.039,.03]],enamelBlue),
    plate(.061,[[-.2,-.098],[-.102,-.122],[-.03,-.148],[.009,-.202],[-.042,-.196],
      [-.08,-.173],[-.129,-.166],[-.177,-.143]],iron,0,.005),
    plate(.04,[[-.174,.103],[-.059,.119],[-.019,.131],[.024,.107],[-.122,.098]],iron),
    block(.02,.007,.082,0,.124,-.064,ink,-.058),
    ...[0,1,2].map(i=>block(.013,.006,.014,0,.127+i*.001,-.089+i*.025,amber,-.058)),
    tube(0,.046,.106,.137,.022,coal),tube(0,.046,.137,.14,.016,steel),
    jewel(0,.046,.141,.012,.013,.006,acid)
  ];
  const upper=[shell([[-.302,.03,.022,.013],[-.292,.047,.041,.026],[-.272,.064,.049,.029],
    [-.245,.074,.055,.034],[-.204,.075,.048,.029]],enamelBlue),
    cyl(.014,.019,.021,10,0,.03,-.283,iron,'y'),cyl(.011,.011,.01,10,0,.02,-.283,acid,'y')];
  const lower=[shell([[-.303,-.02,.027,.014],[-.283,-.035,.042,.02],[-.244,-.05,.053,.032],
    [-.189,-.072,.05,.042]],navy),
    cyl(.019,.014,.021,10,0,-.021,-.283,iron,'y'),cyl(.011,.011,.01,10,0,-.01,-.283,acid,'y')];
  for (const s of [-1,1]) {
    chispas.push(
      plate(.009,[[-.155,.043],[-.082,.041],[-.052,.071],[.007,.07],[.018,.084],
        [-.173,.089]],enamelBlue,s*.048),
      plate(.009,[[.046,.092],[.108,.076],[.134,.041],[.083,.044],[.054,.061]],indigo,s*.042),
      jewel(s*.048,.066,.085,.005,.006,.025,peacock),
      ...bolt(s*.042,.045,.018,.011),...bolt(s*.036,-.033,.127,.01),
      ...bolt(s*.036,-.079,.112,.008),
      block(.009,.02,.05,s*.033,-.032,.123,rubber),
      jewel(s*.049,-.135,-.054,.006,.007,.021,amber));
    for (let i=0;i<3;i++){
      const z=-.086+i*.02;
      chispas.push(plate(.006,[[z,.026],[z+.009,.026],[z-.006,-.031],[z-.031,-.086],
        [z-.046,-.083],[z-.016,-.026]],amber,s*.039,.001));
    }
    for (let i=0;i<2;i++) {
      chispas.push(block(.007,.015,.006,s*.054,.078,-.083+i*.011,rubber,.5));
      lower.push(block(.011,.01,.025,s*.051,-.048-i*.014,-.23+i*.009,ink,.51));
    }
  }

  // 6. CARABINA — the two windows in the stock are cut right through.
  // Profiles are in the side drawing's coordinates, with the bore at y=158.
  const carabina = [];
  const scale = .0008;
  const Z = u => (u-758)*scale, Y = v => .02+(158-v)*scale;
  const iris = [.146,.061,.248], lilac = [.245,.116,.396], aubergine = [.077,.03,.143];
  function panel(color,w,outline,bevel=3,x=0) {
    carabina.push(plate(w*scale,outline.map(([u,v])=>[Z(u),Y(v)]),color,x*scale,scale*bevel));
  }
  // Variable thickness along the soft underside and across the upper comb.
  function carapace(color,sections) {
    carabina.push(shell(sections.map(([u,top,bottom,w]) =>
      [Z(u),Y((top+bottom)/2),w*scale,(bottom-top)*scale/2]),color));
  }

  // Blackened alloy chassis. The strut between the two openings curls
  // around the trigger. The rear damper joins the two halves of the loop.
  panel(bluing,64,[[464,135],[543,110],[743,96],[791,127],[791,150],[744,178],
    [730,200],[684,197],[611,176],[482,174]],4);
  panel(bluing,62,[[784,128],[1051,118],[1099,168],[1078,180],[1049,155],[982,154],
    [890,185],[878,195],[876,212],[888,225],[982,256],[1040,256],[1079,214],
    [1096,224],[1048,279],[924,297],[819,326],[793,305],[804,269],[822,280],
    [841,278],[853,261],[852,205],[844,193],[857,178],[853,163],[841,155],
    [824,155],[812,168],[791,152]],4);
  panel(ink,70,[[1051,177],[1094,170],[1110,184],[1155,184],[1155,204],[1112,204],[1094,217],[1051,214]],3);
  for (let i=0;i<4;i++) carabina.push(block(.064,.022,.005,0,Y(194),Z(1118+i*10),i%2 ? iron : nickel));
  panel(nickel,68,[[1029,255],[1068,216],[1083,217],[1041,261]],2);
  panel(iron,46,[[817,149],[832,147],[823,168],[815,175],[821,159]],1);

  // Interlocking upper plates on a dark gasket with a high, swept optic.
  carapace(indigo,[[560,98,116,23],[739,71,113,42],[814,65,136,45],[983,77,126,46],
    [1092,85,127,40],[1144,148,179,32],[1154,173,180,21]]);
  panel(iris,90,[[570,101],[751,76],[772,86],[800,94],[783,75],[809,63],[941,74],
    [912,92],[831,94],[812,104],[784,129],[759,111],[661,107],[619,119]],3);
  panel(iris,91,[[798,133],[820,107],[837,100],[917,101],[971,115],[965,124],
    [865,121],[843,115],[831,122],[823,137]],3);
  panel(lilac,86,[[923,93],[950,75],[1042,78],[1044,90],[980,107]],3);
  carapace(iris,[[978,113,124,42],[1049,95,125,47],[1053,75,126,46],[1094,78,148,44],
    [1126,116,177,42],[1149,149,180,31],[1157,175,180,20]]);
  carapace(iris,[[557,94,99,23],[579,72,97,36],[600,57,94,40],[719,29,75,38],
    [748,21,72,39],[764,31,67,35],[772,56,65,27]]);
  panel(nickel,77,[[569,95],[680,80],[698,71],[741,66],[748,70],[701,76],[680,85]],1);
  const scopeY=Y(35);
  carabina.push(tube(0,scopeY,Z(735),Z(795),.021,bluing,20),
    tube(0,scopeY,Z(768),Z(774),.0235,ink,20),
    tube(0,scopeY,Z(785),Z(793),.022,nickel,20));
  lens(carabina,0,scopeY,Z(795),.021,peacock);

  // The lower fairing sweeps into a knuckle bow below the exposed trigger.
  carapace(iris,[[290,181,187,16],[316,182,214,36],[358,183,227,42],[483,188,241,47],
    [555,193,257,52],[607,193,278,56],[647,196,308,56],[686,211,336,51],
    [714,273,354,46],[757,310,375,40],[773,366,382,27]]);
  panel(aubergine,77,[[757,319],[815,306],[924,321],[949,380],[941,391],[845,391],
    [787,383],[774,374],[782,350]],4);
  panel(iris,82,[[787,348],[804,324],[918,354],[944,379],[937,389],[829,387],[785,379]],3);
  panel(iris,88,[[899,276],[974,276],[958,311],[968,328],[944,359],[864,339]],4);
  panel(aubergine,83,[[980,293],[1034,306],[1043,315],[970,334],[963,315]],3);
  carapace(iris,[[974,271,281,39],[1038,266,310,45],[1088,218,304,44],
    [1114,209,284,41],[1144,209,248,31],[1156,210,215,18]]);
  panel(bluing,86,[[641,191],[710,196],[723,225],[746,248],[776,264],[808,271],
    [806,317],[771,310],[725,284],[697,248],[676,206],[640,200]],3);
  panel(nickel,76,[[801,275],[813,267],[826,289],[841,295],[857,290],[878,263],
    [887,266],[854,335],[823,329],[811,311]],2);

  // A fluted barrel with an exposed silver shuttle in the side of the action.
  carapace(bluing,[[22,145,170,24],[79,132,177,23],[344,128,178,25],
    [378,116,184,31],[503,111,190,34],[599,108,193,39],[629,125,188,38]]);
  barrel(carabina,0,.02,Z(17),Z(86),.013,nickel);
  panel(steel,62,[[23,146],[82,134],[478,134],[462,143],[58,149]],1);
  panel(ink,62,[[23,154],[463,147],[477,154],[461,161],[26,162]],1);
  panel(nickel,62,[[24,164],[466,163],[493,176],[74,175]],1);
  panel(bluing,76,[[356,127],[384,116],[548,110],[581,118],[543,137],[519,136],[502,126]],2);
  panel(ink,84,[[476,154],[526,132],[605,131],[630,142],[632,171],[611,180],[516,178]],3);
  panel(nickel,87,[[488,154],[530,139],[597,139],[610,150],[606,163],[594,168],[517,166]],2);
  panel(bluing,94,[[640,138],[658,127],[696,134],[706,155],[693,176],[652,175],[636,164]],3);
  for (const s of [-1,1]) {
    carabina.push(block(.004,.006,.082,s*.013,Y(60),Z(892),nickel,-.065));
    const at = (col,x,poly,b=1) => panel(col,4,poly,b,x*s);
    at(iron,46,[[547,143],[591,143],[601,151],[593,162],[545,161]]);
    at(cream,49,[[557,148],[590,148],[593,152],[552,153]]);
    at(mint,50,[[645,153],[690,153],[685,158],[645,158]]);
    at(nickel,37,[[854,132],[1048,130],[1084,166],[1074,164],[1041,139],[976,138],[881,173],[854,173],[844,154],[822,150]]);
    at(bluing,40,[[854,136],[975,135],[886,166],[867,166]]);
    at(steel,37,[[865,191],[869,264],[849,287],[826,286],[811,276],[835,280],[859,266],[858,205]]);
    // Two nested luminous traces wrap round the front of the hand opening.
    for (let i=0;i<2;i++) {
      const d=i*18;
      at(i ? peacock : ink,47,[[679+d,207],[699+d,207],[708+d,231],[731+d,258-d/2],
        [759+d,279-d],[803,289-d],[801,309-d],[759+d,297-d],[714+d,269-d/2],[694+d,242]],2);
      at(mint,50,[[685+d,209],[692+d,209],[702+d,233],[724+d,261-d/2],[757+d,284-d],
        [798,293-d],[799,301-d],[757+d,292-d],[719+d,265-d/2],[696+d,240]],1);
    }
    for (let i=0;i<4;i++) {
      const u=487+i*22;
      at(indigo,48+i*1.2,[[u,239+i*5],[u+15,213],[u+20,211],[u+6,240+i*5]]);
      at(ink,48,[[812+i*14,77],[822+i*14,65],[829+i*14,66],[819+i*14,78]]);
    }
    badge(carabina,s*.038,Y(153),Z(723),.013,mint,nickel);
    if (detailed) for (const u of [991,1008,1025]) carabina.push(rivet(s*.032,Y(137),Z(u),.0035,nickel));
  }
  // Dorsal charge windows read from behind the sight.
  carabina.push(block(.029,.013,.092,0,Y(64),Z(892),indigo,-.065));
  feed('carabina',carabina,Array.from({length:6},(_,i)=>[
    block(.018,.006,.009,0,Y(55-i*1.1),Z(941-i*19),i ? mint : gold,-.065)
  ]));

  // 7. RIFLE AGUJÓN — a crown of faceted crystals above a scalloped shell.
  const aguijon = [
    // Organic curving alien marksman carapace
    plate(.064, [[-.46, .038], [-.32, .062], [-.14, .078], [.08, .068], [.165, .038], [.285, .02], [.30, -.088], [.242, -.096], [.21, -.036], [.126, -.034], [-.18, -.032], [-.45, 0]], plum, 0, .004),
    plate(.074, [[-.30, .044], [-.10, .062], [.088, .05], [.088, -.014], [-.06, -.022], [-.28, -.012]], violet, 0, .0025),
    plate(.048, [[.064, -.028], [.122, -.028], [.168, -.156], [.104, -.168]], [.18, .06, .28], 0, .002),
    plate(.042, [[.144, -.144], [.286, -.074], [.28, -.096], [.15, -.168]], violet, 0, .002),
    plate(.05, [[.278, .02], [.304, .018], [.314, -.096], [.282, -.098]], rose),
    plate(.018, [[-.02, -.032], [.002, -.076], [.082, -.076], [.088, -.032], [.074, -.032], [.07, -.065], [.01, -.065], [-.006, -.032]], silver, 0, .001),
    // Widened curved crown hood cradling twin outward-splayed crystal banks
    block(.092, .018, .31, 0, .066, -.12, coal),
    block(.068, .006, .285, 0, .074, -.12, iron),
    ...[-1, 1].map((s) => plate(.014, [[-.28, .072], [-.16, .092], [.02, .086], [.04, .064], [-.27, .058]], silver, s * .042, .0015)),
    // Elevated hollow bridge arch lifting faceted alien optic cleanly above crystal V-channel
    plate(.034, [[.004, .066], [.032, .128], [.166, .128], [.19, .042], [.166, .042], [.148, .112], [.048, .112], [.026, .066]], plum, 0, .002),
    block(.044, .008, .138, 0, .13, .10, silver),
    // Fluted long barrel + split magenta emitter
    tube(0, .02, -.565, -.28, .022, violet, 18),
    ...[-.35, -.42, -.49].map((z) => painted(hoop(.025, .0045, 5, 16).translate(0, .02, z), silver)),
  ];
  // Sleek faceted alien optic hood (replaces tubular brass sniper scope), center y=0.156
  alienOptic(aguijon, 0, .156, .03, .172, .042, .044, violet, mint, silver);
  barrel(aguijon, 0, .02, -.602, -.55, .018, rose);
  gripRibs(aguijon, 0, -.062, .118, 4, -.022, .009, .052, coal, -.26);
  const shards = [];
  // One small centre shard and seven offset pairs for a 15-round magazine.
  for(let i=0;i<15;i++) {
    const s=i===0 ? 0 : i%2 ? -1 : 1, j=Math.ceil(i/2);
    const z=i ? .004-(j-1)*.043 : -.253;
    const h=i ? .092+.041*Math.sin(j*.43) : .043;
    const x=.041*s, y=i ? .083 : .076;
    const seat=(geo)=>geo.rotateZ(-s*.65).rotateX(.45).translate(x,y,z);
    aguijon.push(painted(seat(new T.CylinderGeometry(.018,.014,.021,7)),bronze),
      painted(seat(new T.CylinderGeometry(.015,.017,.009,7).translate(0,.012,0)),gold));
    const gem = new T.CylinderGeometry(.010,.014,h*.62,5).translate(0,h*.31,0);
    const tip = new T.ConeGeometry(.010,h*.38,5).translate(0,h*.81,0);
    shards.push([painted(seat(gem),rose),painted(seat(tip),[1,.49,.85])]);
  }
  feed('aguijon',aguijon,shards);
  aguijon.push(shell([[.085,.025,.038,.029],[.161,.016,.048,.035],[.248,.006,.042,.031],[.293,-.01,.025,.029]],violet));
  for(const s of [-1,1]) {
    badge(aguijon,s*.048,.012,.164,.026,rose);
    for(let i=0;i<6;i++) {
      const z=-.286+i*.058;
      aguijon.push(shell([[z,.043,.004,.01,s*.038],[z+.036,.029,.016,.037,s*.04],
        [z+.06,.021,.018,.032,s*.041],[z+.091,.007,.009,.009,s*.039]],i%2 ? violet : iris),
        jewel(s*.057,.025,z+.051,.005,.009,.021,i%2 ? rose : gold));
    }
    aguijon.push(
      plate(.01,[[.031,.11],[.164,.11],[.155,.118],[.04,.118]],bronze,s*.016,.001),
      jewel(s*.024,.114,.098,.004,.006,.048,rose),
      plate(.01, [[-.575, .034], [-.458, .03], [-.458, -.004], [-.558, 0]], rose, s * .026, .001),
    );
    vents(aguijon, s * .036, .02, -.38, 4, .024, .016, rose, -.25);
    if (detailed) for (const z of [-.24, .04, .18]) aguijon.push(...bolt(s * .036, .012, z, .005));
  }

  // 8. TRABUCO — six-round launcher with a folding leaf sight.
  const trabuco=[
    shell([[-.423,.028,.037,.042],[-.378,.028,.053,.059],[-.269,.028,.059,.061],
      [-.23,.028,.066,.061],[-.213,.028,.064,.047]],iron),
    plate(.081,[[-.257,.049],[-.244,.089],[.101,.089],[.147,.064],[.144,-.04],
      [.036,-.041],[.025,.045]],coal),
    shell([[.019,.011,.044,.059],[.043,.018,.057,.072],[.118,.018,.055,.071],[.169,.007,.039,.044]],iron),
    block(.116,.026,.134,0,.004,.094,alloy),
    plate(.052,[[.052,-.034],[.114,-.035],[.168,-.177],[.101,-.194]],rubber),
    plate(.06,[[.098,-.184],[.168,-.168],[.173,-.184],[.104,-.202]],steel),
    plate(.017,[[.018,-.03],[.028,-.101],[.086,-.098],[.089,-.091],[.036,-.094],[.027,-.036]],nickel,0,.001),
    block(.01,.038,.012,0,-.058,.057,alloy,.31),
    tube(0,.009,.141,.402,.018,alloy),
    tube(0,.009,.144,.218,.024,coal),
    plate(.026,[[.18,-.005],[.226,-.019],[.365,-.07],[.391,-.01],[.394,-.104],[.209,-.032]],iron),
    plate(.057,[[.382,.025],[.407,.035],[.428,-.121],[.405,-.122]],coal),
    tube(0,.077,-.194,.014,.021,steel),
    ...[-.196,-.018].map(z=>tube(0,.077,z,z+.021,.026,iron)),
    block(.056,.012,.166,0,.093,-.073,coal),
    block(.012,.043,.015,0,.094,-.39,steel),
    block(.008,.009,.01,0,.116,-.388,amber),
    block(.068,.016,.025,0,.091,.024,coal),
    ...[.104,.125,.146].map(y=>block(.042,.005,.005,0,y,.022,steel)),
    block(.027,.014,.244,0,-.171,-.103,iron),
    block(.027,.18,.023,0,-.086,-.239,iron),
    block(.027,.104,.021,0,-.126,.032,alloy)
  ];
  barrel(trabuco,0,.028,-.481,-.399,.041,iron);
  rotor('trabuco',trabuco,-.058,-.214,.008,.102,6);
  for (const s of [-1,1]) {
    trabuco.push(
      plate(.009,[[-.403,.033],[-.384,.052],[-.246,.05],[-.245,.004],[-.39,.009]],alloy,s*.054),
      block(.008,.061,.007,s*.02,.121,.022,iron),
      block(.006,.007,.004,s*.02,.146,.026,mint),
      block(.006,.012,.082,s*.056,.033,.081,coal),
      block(.006,.009,.076,s*.055,.017,.08,bronze),
      ...bolt(s*.056,-.014,.105),...bolt(s*.059,.031,-.264),
      block(.009,.014,.141,s*.023,.094,-.082,alloy));
    vents(trabuco,s*.061,.029,-.378,6,.018,.031,ink,-.31);
    for(let i=0;i<6;i++) trabuco.push(block(.006,.012,.024,s*.027,-.079-i*.017,.092+i*.006,iron,-.32));
  }
  for(let i=0;i<8;i++) trabuco.push(block(.081,.014,.008,0,.087,.037+i*.011,i===1 ? bronze : alloy));

  // 9. LANZALLAMAS — paired fuel bottles, enameled manometer and striped guard.
  const lanzallamas = [
    // Heavy squared military olive-drab receiver & wrap-around upper carry/roll frame
    plate(.096, [[-.09, .072], [.14, .072], [.176, .036], [.176, -.048], [.05, -.056], [-.09, -.046]], olive, 0, .003),
    plate(.072, [[.168, .052], [.242, .038], [.254, -.086], [.168, -.062]], coal),
    block(.08, .128, .026, 0, -.026, .254, rubber),
    plate(.044, [[-.28, .064], [-.236, .126], [.06, .126], [.092, .064], [.062, .064], [.042, .102], [-.216, .102], [-.246, .064]], alloy, 0, .002),
    block(.052,.016,.254,0,.126,-.088,amber),
    ...Array.from({length:8},(_,i)=>block(.053,.018,.015,0,.126,-.199+i*.032,coal,-.46)),
    shell([[.05,.015,.052,.041],[.089,.008,.062,.061],[.165,.012,.061,.052],[.207,.008,.044,.042]],oliveDk),
    block(.112,.038,.034,-.015,.052,.125,iron),
    block(.068,.04,.036,-.046,.078,.125,coal),
    ...[-.023,.013,.049].map(z=>block(.068,.012,.015,0,.076,z,steel)),
    cyl(.029,.029,.022,12,.032,.078,.114,bronze,'y'),
    cyl(.032,.032,.013,12,.032,.093,.114,ruby,'y'),
    cyl(.012,.012,.012,8,.032,.1,.114,steel,'y'),
    plate(.052, [[.072, -.042], [.132, -.04], [.174, -.168], [.104, -.184]], rubber),
    plate(.058, [[.10, -.172], [.176, -.16], [.182, -.18], [.106, -.192]], bronze),
    plate(.02, [[-.012, -.044], [.01, -.09], [.088, -.09], [.094, -.044], [.08, -.044], [.076, -.078], [.018, -.078], [.002, -.044]], alloy, 0, .001),
    // Scorched cowling and tubular cradle.
    shell([[-.551,.032,.071,.065],[-.515,.031,.087,.079],[-.255,.028,.085,.082],[-.221,.025,.068,.064]],oliveDk),
    tube(0,.008,.156,.256,.056,iron,16),
    // Wide rectangular perforated steel barrel shroud jacket + inner barrel + hazard collars
    tube(0, .022, -.54, -.06, .036, coal, 20),
    block(.096, .092, .38, 0, .022, -.30, oliveDk),
    ...[-.15, -.29, -.43].map((z) => block(.104, .10, .018, 0, .022, z, amber)),
    // Flared heat hood and igniter cage.
    plate(.098, [[-.648, .072], [-.50, .068], [-.50, .048], [-.648, .054]], iron, 0, .002),
    tube(0, .022, -.582, -.50, .042, iron, 20),
    tube(0, .022, -.592, -.568, .036, rubber, 18),
    painted(hoop(.044, .0085, 6, 20).translate(0, .022, -.582), brass),
    tube(0,.022,-.593,-.592,.021,ember,16),
    painted(hoop(.052, .0075, 6, 20).translate(0, .022, -.646), iron),
    painted(hoop(.048, .0045, 5, 20).translate(0, .022, -.616), brass),
    ...[0, 1, 2, 3].map((i) => {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      return segment(
        [Math.cos(a) * .045, .022 + Math.sin(a) * .045, -.54],
        [Math.cos(a) * .052, .022 + Math.sin(a) * .052, -.646],
        .006, steel, 8,
      );
    }),
    // Underslung braided copper pilot fuel line clamped tight under the olive jacket -> brass pilot nozzle
    block(.022, .022, .02, 0, -.024, -.43, iron),
    segment([0, -.038, -.34], [0, -.028, -.43], .0065, copper, 8),
    segment([0, -.028, -.43], [0, -.028, -.54], .0065, copper, 8),
    segment([0, -.028, -.54], [0, -.032, -.628], .006, copper, 8),
    cyl(.01, .012, .022, 8, 0, -.032, -.634, brass, 'x'),
    segment([0, -.032, -.638], [0, -.018, -.646], .0055, steel, 8),
    painted(new T.SphereGeometry(1, 10, 8).scale(.0075, .010, .010).translate(0, -.012, -.646), mint),
    // Protective rear gauge block + dial pressure gauge
    block(.072, .072, .092, 0, -.024, .042, iron),
    cyl(.024, .024, .02, 14, .054, .024, .008, brass, 'z'),
    cyl(.018, .018, .024, 14, .057, .024, .008, ivory, 'z'),
    block(.004, .018, .004, .069, .028, .008, ruby, .5),
    // Cross-braces uniting twin fuel tanks
    block(.22, .02, .022, 0, -.092, -.335, iron),
    block(.22, .02, .022, 0, -.092, .032, iron),
  ];
  // Two domed tanks and their pressure lines.
  for (const s of [-1, 1]) {
    const tx = s * .068;
    const side = s*.088;
    lanzallamas.push(
      plate(.009,[[-.541,.085],[-.276,.094],[-.242,.042],[-.267,-.031],[-.498,-.032]],olive,side),
      plate(.004,[[-.518,.039],[-.463,.057],[-.391,.043],[-.289,.015],[-.405,-.014],[-.495,-.009]],ink,s*.095,.001),
      plate(.003,[[-.506,.028],[-.464,.038],[-.301,.014],[-.42,-.007],[-.482,.001]],ruby,s*.099,.001),
      cyl(.013,.013,.006,12,s*.097,.072,-.465,cream,'z'),
      cyl(.007,.007,.007,10,s*.1,.071,-.471,ink,'z'),
      block(.006,.02,.018,s*.096,.083,-.455,iron,.44),
      ...bolt(s*.095,.059,-.313,.008),...bolt(s*.094,-.013,-.296,.006),
      segment([s*.095,0,-.268],[s*.148,-.167,-.218],.012,steel),
      segment([s*.148,-.167,-.218],[s*.141,-.169,.007],.012,steel),
      segment([s*.141,-.169,.007],[s*.058,-.012,.11],.012,steel));
    // Individual ivory teeth, alternating the two rows on the painted mouth.
    for (let i=0;i<8;i++) {
      const z=-.49+i*.023, h=.025-i*.0024;
      for(const row of [-1,1]) {
        const p=z+(row>0 ? 0 : .009), y=.017+row*h;
        lanzallamas.push(plate(.002,[[p,y],[p+.016,y],[p+.009,y-row*h*.86]],cream,s*.102,0));
      }
    }
    lanzallamas.push(
      tube(tx, -.092, -.325, .025, .056, wine, 20),
      painted(new T.SphereGeometry(1, detailed ? 16 : 10, detailed ? 10 : 6).scale(.055, .055, .028).translate(tx, -.092, -.325), wine),
      painted(new T.SphereGeometry(1, detailed ? 16 : 10, detailed ? 10 : 6).scale(.055, .055, .026).translate(tx, -.092, .025), wine),
      ...[-.26, -.15, -.04].map((z) => painted(hoop(.059, .0075, 4, 20).translate(tx, -.092, z), alloy)),
      cyl(.018, .022, .02, 6, tx, -.092, -.352, brass, 'x'),
      block(.016, .064, .028, s * .11, -.046, -.26, coal),
      // Routed copper pressure hose from each canister -> rear olive manifold
      segment([tx, -.038, -.035], [s * .078, -.01, .02], .0085, copper, 8),
      segment([s * .078, -.01, .02], [s * .05, .012, .06], .0085, copper, 8),
      painted(hoop(.012, .0035, 5, 10).translate(tx, -.032, -.026), brass),
    );
    lanzallamas.push(
      block(.009,.046,.136,s*.123,-.092,-.144,cream),
      ...[-.183,-.144,-.105].map(z=>block(.012,.048,.019,s*.124,-.092,z,wine,-.4)),
      plate(.009,[[-.644,.058],[-.581,.071],[-.524,.058],[-.532,.036],[-.601,.026]],bronze,s*.047),
      block(.021,.059,.021,s*.084,-.033,-.15,iron));
    if (s===1) for(let i=0;i<8;i++) lanzallamas.push(block(.079,.006,.017,0,.112,-.492+i*.032,ink));
    if (detailed) cassette(lanzallamas, s * .05, .018, .086, .044, .11, alloy, coal);
    vents(lanzallamas, s * .051, .022, -.214, 4, .031, .036, rubber, 0);
  }
  gripRibs(lanzallamas, 0, -.068, .122, 4, -.022, .007, .056, coal, -.26);
  dial('lanzallamas',lanzallamas,-.046,.082,.16,.034);

  // 10. HAZ DE LUZ — porcelain sunburst split by a prism channel.
  const haz = [
    // Tapered sleek angular main chassis + rear swept stabilizer fins
    plate(.068, [[-.12, .056], [.08, .064], [.22, .042], [.28, .078], [.24, .014], [.21, -.026], [.08, -.04], [-.12, -.03]], champagne, 0, .003),
    plate(.048, [[-.10, .048], [.08, .054], [.18, .032], [.18, -.016], [-.10, -.02]], coal, 0, .002),
    // Sloped handhold.
    plate(.046, [[.01, -.03], [.118, -.032], [.192, -.126], [.15, -.148], [.062, -.092], [-.02, -.072]], iron, 0, .0025),
    plate(.05, [[.144, -.138], [.194, -.12], [.198, -.136], [.148, -.154]], silver),
    // Recessed glowing dorsal capacitor slit & swept rear stabilizer edge
    shell([[-.149,.015,.057,.031],[-.097,.016,.064,.049],[.052,.02,.052,.051],[.162,.024,.039,.031]],indigo),
    shell([[-.153,.047,.017,.004],[-.043,.068,.034,.014],[.105,.066,.034,.013],[.214,.047,.013,.006]],brass),
    block(.039,.013,.184,0,.079,.021,ink),
    jewel(0,.056,.187,.024,.014,.07,plasma),
    tube(0,.016,-.208,-.134,.011,bronze),
    ...[-.169,-.189].map(z=>tube(0,.016,z,z+.007,.023,silver)),

    block(.056, .026, .016, 0, .022, .225, mint),
    // Dark recessed emitter cone + suspended glowing prism + anchored focusing rings
    cone(.036, .095, 10, 0, .016, -.125, coal, 'x', -1),
    painted(new T.OctahedronGeometry(1).scale(.028, .028, .076).translate(0, .016, -.24), mint),
    painted(hoop(.056, .0065, 6, 22).translate(0, .016, -.22), silver),
    painted(hoop(.048, .0058, 6, 22).translate(0, .016, -.32), jade),
    painted(hoop(.038, .0058, 6, 22).translate(0, .016, -.41), silver),
  ];
  for (const s of [-1, 1]) {
    haz.push(
      // Sleek tapered hollow-frame open prongs forming Sentinel Beam's triangular snout
      plate(.018, [[-.485, .024], [-.41, .048], [-.08, .052], [-.08, .03], [-.39, .026], [-.482, .014]], champagne, s * .058, .002),
      plate(.018, [[-.485, .008], [-.39, -.004], [-.08, -.004], [-.08, -.026], [-.41, -.022], [-.482, -.002]], champagne, s * .058, .002),
      shell([[-.325,.013,.004,.008,s*.057],[-.225,.017,.012,.036,s*.061],
        [-.153,.019,.016,.047,s*.06],[-.044,.014,.012,.031,s*.058]],indigo),
      jewel(s*.074,.017,-.189,.007,.018,.111,mint),
      shell([[-.152,.032,.007,.013,s*.061],[-.097,.019,.024,.059,s*.06],
        [.033,.021,.026,.056,s*.047],[.122,.023,.011,.021,s*.046]],ivory),
      plate(.013,[[.007,.061],[.104,.078],[.273,.089],[.154,.038],[.04,.011]],champagne,s*.046),
      jewel(s*.054,.061,.126,.006,.008,.086,brass),
      // Crisp glowing cyan emitter rail strip between prongs + swept rear wing fin
      block(.009, .016, .35, s * .048, .014, -.265, mint),
      block(.012, .01, .016, s * .058, .014, -.472, mint),
      plate(.01, [[.12, .042], [.29, .092], [.25, .028], [.12, .012]], silver, s * .042, .0015),
      // Support struts solidly anchoring all 3 rings to outer forks
      segment([s * .052, .016, -.22], [s * .058, .016, -.22], .0055, iron, 8),
      segment([s * .045, .016, -.32], [s * .058, .016, -.32], .0055, iron, 8),
      segment([s * .036, .016, -.41], [s * .058, .016, -.41], .0055, iron, 8),
    );
    badge(haz,s*.082,.02,-.069,.039,mint);
    for (let i=0;i<5;i++) {
      const z=-.026+i*.022;
      haz.push(block(.008,.046-.005*i,.01,s*(.071-i*.004),.023,z,bronze,-.49),
        jewel(s*(.074-i*.004),.027,z,.005,.012,.004,ink));
    }
  }
  feed('haz',haz,Array.from({length:8},(_,i)=>[
    jewel(0,.086,-.054+i*.021,.017,.006,.013,i ? mint : gold)
  ]));

  // 11. CAÑÓN DE ÁCIDO — a gilded shell over an open blackened frame.
  const acido=[];
  const ochre=[.49,.266,.062], honey=[.64,.387,.099], patina=[.15,.091,.039];
  const capsule=[.079,.62,.045], phosphor=[.39,1,.19];
  // The muzzle and shoulder fairing taper in plan as well as in profile.
  acido.push(
    shell([[-.53,.083,.046,.017],[-.502,.076,.074,.037],[-.441,.069,.085,.045],
      [-.316,.079,.095,.054],[-.205,.106,.098,.061],[-.109,.14,.093,.065],
      [-.043,.168,.08,.06],[-.015,.15,.062,.029]],ochre),
    shell([[-.536,-.025,.034,.004],[-.476,-.006,.06,.018],[-.365,-.012,.073,.026],
      [-.293,-.019,.076,.037],[-.193,-.041,.083,.068],[-.151,-.036,.084,.053]],ochre),
    shell([[-.243,-.021,.06,.031],[-.152,.034,.09,.056],[-.021,.095,.098,.058],
      [.083,.107,.097,.057],[.162,.136,.09,.059],[.275,.145,.09,.046],
      [.363,.12,.092,.047],[.439,.078,.083,.062],[.533,.055,.049,.044],[.572,.024,.024,.008]],ochre),
    shell([[.102,.121,.086,.038],[.175,.14,.099,.055],[.242,.148,.106,.059],
      [.302,.145,.109,.056],[.338,.136,.101,.042]],honey),
    shell([[-.175,.023,.056,.021],[.093,.054,.084,.049],[.227,.064,.087,.051],
      [.318,.068,.094,.037],[.398,.042,.084,.036],[.553,.008,.049,.021]],coal),
    tube(0,.028,-.511,-.135,.023,iron),
    tube(0,.028,-.518,-.465,.029,steel),
    tube(0,.028,-.522,-.516,.024,acid),
    ...[-1,1].map(s=>plate(.046,[[-.554,.027+s*.018],[-.513,.028+s*.01],
      [-.484,.028+s*.03],[-.548,.028+s*.024]],nickel,0,.001)),
    plate(.08,[[-.218,-.009],[-.062,.027],[.059,.017],[.091,-.026],[-.196,-.045]],patina),
    // An open guard joined by a silver stirrup, and a round thumb hole.
    plate(.05,[[-.015,.006],[.009,.004],[.013,-.069],[.038,-.099],[-.007,-.15],
      [-.035,-.136],[-.011,-.103],[-.029,-.076]],steel),
    plate(.036,[[-.172,-.052],[-.143,-.05],[-.116,-.113],[-.035,-.157],[.021,-.176],
      [.076,-.215],[.047,-.228],[-.068,-.207],[-.142,-.174],[-.209,-.111]],coal,0,.006),
    plate(.051,[[.037,-.098],[.108,-.098],[.104,-.158],[.082,-.184],[.021,-.128]],iron),
    plate(.026,[[-.047,-.036],[-.021,-.036],[-.04,-.084],[-.089,-.105],[-.062,-.08]],coal),
    painted(hoop(.052,.013,7,24).rotateY(Math.PI/2).translate(0,-.068,.061),iron),
    block(.042,.043,.055,0,-.041,.143,coal),
    plate(.053,[[.088,-.049],[.121,-.002],[.363,.019],[.32,-.019],[.182,-.05],
      [.104,-.103]],coal),
    shell([[.327,.161,.069,.033],[.394,.137,.075,.043],[.513,.102,.067,.038],[.522,.095,.059,.032]],patina)
  );
  for (const s of [-1,1]) {
    acido.push(
      // Rolled lip and bright ferrules along the top jaw.
      plate(.009,[[-.489,.044],[-.302,.046],[-.071,.138],[-.039,.169],[-.131,.117],
        [-.3,.063],[-.441,.062]],patina,s*.083,.002),
      plate(.008,[[-.306,.129],[-.21,.16],[-.048,.228],[-.045,.219],[-.197,.155],[-.296,.122]],nickel,s*.084,.001),
      plate(.011,[[-.177,-.004],[-.021,.105],[.136,.13],[.071,.07],[-.016,.017]],ochre,s*.084,.003),
      plate(.008,[[.018,.021],[.143,.12],[.197,.124],[.116,.071],[.072,.025]],honey,s*.093,.002),
      plate(.008,[[.106,.004],[.183,.081],[.303,.08],[.37,.026],[.288,-.003]],iron,s*.091),
      plate(.005,[[.162,.015],[.218,.051],[.301,.056],[.326,.029],[.275,.011]],ink,s*.098,.001),
      jewel(s*.104,.023,.308,.009,.012,.063,phosphor),
      plate(.009,[[-.178,-.081],[-.133,-.141],[-.056,-.181],[.029,-.201],
        [.05,-.218],[-.053,-.198],[-.132,-.167]],patina,s*.023),
      ...bolt(s*.031,-.106,-.169,.012),
      ...bolt(s*.046,-.005,-.042,.008));
    for (let i=0;i<5;i++) {
      const z=-.283+i*.051;
      acido.push(block(.014,.038,.011,s*(.092+.004*Math.sin(i)),.111+i*.02,z,steel,-.19));
    }
    for (let i=0;i<4;i++) acido.push(block(.012,.031,.013,s*.095,.084,.197+i*.02,bronze,.61));
    for (let i=0;i<3;i++) acido.push(block(.012,.064,.014,s*.069,.127,.405+i*.031,coal,.44));
    badge(acido,s*.098,.023,.136,.031,phosphor,nickel);
  }

  // Three bottles sit in front of the raised pair in the player's view.
  // A common yoke stays on the shoulder after the last shot.
  const sockets=[[-.063,.197],[.063,.197],[0,.205],[-.032,.249],[.032,.249]];
  acido.push(block(.188,.026,.03,0,.187,.354,iron), block(.166,.06,.029,0,.225,.355,alloy));
  feed('acido',acido,sockets.map(([x,y])=>[
    tube(x,y,.211,.368,.029,capsule,16),
    tube(x,y,.202,.223,.031,steel,12),
    tube(x,y,.198,.205,.021,coal,12),
    tube(x,y,.291,.306,.032,alloy,12),
    tube(x,y,.306,.31,.032,silver,12),
    tube(x,y,.364,.378,.032,iron,12),
    tube(x,y,.377,.381,.024,steel,12),
    tube(x,y,.381,.384,.018,phosphor,12),
    jewel(x,y,.385,.01,.012,.004,cream)
  ]));

  // 12. ARPÓN — a hand-cranked harpoon with a pressure gauge.
  const arpon = [
    // Massive oversized tubular dark-iron pneumatic breech + collar bands
    tube(0, .034, -.46, .16, .062, iron, 20),
    plate(.102, [[-.44, .068], [.14, .068], [.176, .032], [.176, -.036], [.05, -.048], [-.42, -.044], [-.44, -.008]], alloy, 0, .003),
    ...[-.40, -.24, -.08, .08].map((z) => painted(hoop(.068, .009, 6, 20).translate(0, .034, z), coal)),
    // Heavy ribbed steel box shoulder stock + rubber recoil pad
    plate(.064, [[.154, .048], [.368, .036], [.382, -.098], [.332, -.104], [.288, -.054], [.154, -.028]], iron, 0, .003),
    block(.074, .136, .026, 0, -.032, .382, rubber),
    // Rubberized tactical grip + brass pommel + trigger guard & trigger
    plate(.052, [[.078, -.038], [.136, -.038], [.178, -.168], [.112, -.184]], rubber),
    plate(.058, [[.108, -.172], [.18, -.16], [.186, -.18], [.114, -.192]], bronze),
    plate(.02, [[-.016, -.038], [.006, -.084], [.092, -.084], [.098, -.038], [.084, -.038], [.08, -.072], [.016, -.072], [0, -.038]], bronze, 0, .001),
    plate(.013, [[.046, -.038], [.058, -.038], [.044, -.07], [.032, -.07]], silver, 0, .001),
    // Heavy front collar & pneumatic dump valve + side pressure gauge & feed line
    block(.146, .062, .068, 0, .032, -.442, coal),
    cyl(.022, .022, .022, 12, .068, .032, -.02, brass, 'z'),
    cyl(.016, .016, .026, 12, .071, .032, -.02, ivory, 'z'),
    block(.004, .016, .004, .085, .035, -.02, ruby, .45),
    segment([.068, .012, -.036], [.068, .004, -.24], .008, copper, 8),
    segment([.068, .004, -.24], [.052, .018, -.32], .008, copper, 8),
    // Compact side crank winch loader
    cyl(.032, .032, .038, 14, -.068, .028, -.02, bronze, 'z'),
    block(.012, .048, .012, -.091, .05, -.02, silver),
    cyl(.009, .009, .033, 8, -.109, .072, -.02, rubber, 'z'),
    shell([[.117,.016,.054,.045],[.17,.015,.064,.058],[.218,.011,.052,.046],[.351,.012,.04,.034]],wood),
    tube(0,.034,.119,.166,.063,bronze),tube(0,.034,.161,.174,.055,iron),
    block(.106,.051,.032,-.022,.076,.091,coal),
  ];
  const spear=[
    tube(0, .028, -.88, -.08, .021, silver, 14),
    ...[-.52, -.58, -.64, -.70].map((z) => painted(hoop(.024, .0038, 5, 14).translate(0, .028, z), iron)),
    tube(0, .028, -.50, -.42, .032, brass, 14),
    cone(.056, .22, 8, 0, .028, -.85, silver, 'x', -1),
  ];
  optic(arpon, 0, .139, -.186, -.004, .024, steel, mint, true, silver);
  gripRibs(arpon, 0, -.064, .135, 4, -.022, .008, .054, coal, -.26);
  for (const s of [-1, 1]) {
    cassette(arpon, s * .055, -.004, -.16, .03, .22, alloy, coal);
    arpon.push(
      plate(.009,[[-.531,.069],[-.44,.08],[-.424,.043],[-.451,-.05],[-.519,-.029]],bronze,s*.091),
      ...[-.512,-.489,-.466].map(z=>block(.007,.062,.013,s*.098,.02,z,ink,-.38)),
      ...[-.36,-.19,-.11].map(z=>tube(s*.078,.038,z,z+.032,.024,copper)),
      block(.051,.05,.026,s*.067,.035,-.102,coal),
      block(.006,.018,.134,s*.048,.027,.267,bronze),
      ...bolt(s*.054,.026,.216,.01));
    spear.push(
      // Swept barbed harpoon spear wings
      plate(.015, [[-.83, .042], [-.66, .016], [-.68, .05], [-.83, .042]], silver, s * .03, .001),
      block(.068, .015, .14, s * .036, .028, -.755, silver, 0, s * .56),
    );
    arpon.push(
      plate(.022, [[-.565, .078], [-.44, .106], [-.405, .062], [-.405, -.028], [-.455, -.072], [-.558, -.044]], iron, s * .078, .002),
      plate(.012, [[-.572, .074], [-.54, .084], [-.536, -.046], [-.564, -.042]], silver, s * .082, .001),
      // Twin heavy hydraulic side recoil pistons tucked cleanly along breech
      tube(s * .078, .038, -.415, -.14, .016, steel, 12),
      tube(s * .078, .038, -.14, -.06, .010, silver, 10),
    );
    if (detailed) for (const z of [-.40, -.24, -.08]) arpon.push(...bolt(s * .058, .038, z, .005));
    if (detailed) arpon.push(rivet(s * .036, -.02, .265, .005, bronze), rivet(s * .036, -.02, .34, .005, bronze));
  }

  dial('arpon',arpon,-.061,.103,.116,.028);
  if (display) arpon.push(...spear);

  // CAÑÓN LÁSER — a ceramic shield over the resonator. The exposed
  // rails connect the shoulder pack and the projecting muzzle.
  const sage=[.202,.221,.149], stencil=[.84,.67,.086];
  const laser=[
    shell([[-.605,.102,.056,.024],[-.564,.11,.081,.042],[-.369,.147,.089,.081],
      [-.216,.146,.086,.082],[-.191,.141,.076,.079]],olive),
    shell([[-.599,-.03,.067,.027],[-.557,-.031,.078,.038],[-.26,-.035,.078,.033],
      [-.188,-.013,.081,.056],[.229,-.005,.071,.046],[.323,.013,.06,.034]],oliveDk),
    shell([[.122,.037,.071,.06],[.153,.033,.088,.098],[.316,.031,.093,.097],
      [.358,.023,.08,.082],[.37,.017,.062,.05]],olive),
    plate(.113,[[-.207,.053],[-.179,.15],[-.134,.141],[-.128,.016]],iron),
    block(.116,.034,.318,0,.085,-.014,alloy),
    block(.081,.017,.296,0,.107,-.01,steel),
    block(.034,.004,.254,0,.116,-.012,coal),
    tube(0,.042,-.179,.162,.024,coal),
    tube(0,.02,-.585,-.19,.045,iron,24),
    ...[-.574,-.543,-.421,-.289,-.252].map(z=>tube(0,.02,z,z+.02,.056,steel,20)),
    tube(0,.02,-.599,-.568,.057,coal,20),
    tube(0,.02,-.6,-.598,.042,ruby,20),
    ...[-1,1].map(s=>block(.022,.045,.212,s*.041,-.019,-.044,iron)),
    plate(.063,[[-.058,-.051],[.016,-.042],[.08,-.187],[.004,-.214]],rubber),
    plate(.052,[[-.396,-.049],[-.339,-.05],[-.296,-.199],[-.349,-.216]],coal),
    plate(.023,[[-.177,-.043],[-.156,-.101],[-.035,-.104],[-.025,-.091],[-.146,-.089],[-.156,-.041]],iron),
    block(.017,.046,.016,0,-.072,-.074,steel,.23),
    plate(.072,[[.031,-.044],[.141,-.039],[.14,-.178],[.066,-.186],[.038,-.129]],alloy),
    tube(0,.133,-.192,-.161,.043,coal),
    tube(0,.133,-.161,-.153,.037,nickel),
    tube(0,.133,-.152,-.15,.031,rubber),
    jewel(0,.133,-.15,.018,.019,.005,ember),
    block(.076,.024,.13,0,.128,.216,coal),
    block(.059,.025,.089,0,.143,.232,alloy),
    block(.047,.018,.004,0,.145,.278,ink),
  ];
  for (const s of [-1,1]) {
    laser.push(
      plate(.007,[[-.58,.128],[-.371,.211],[-.207,.211],[-.207,.127],[-.266,.098],[-.436,.098],[-.477,.115]],sage,s*.084,.002),
      plate(.006,[[-.4,.196],[-.369,.208],[-.342,.208],[-.342,.081],[-.395,.083]],oliveDk,s*.09,.001),
      block(.014,.114,.042,s*.056,.025,-.283,iron,-.13),
      block(.008,.058,.011,s*.065,.024,-.288,coal,-.13),
      block(.008,.006,.144,s*.091,.188,-.29,ink),
      ...[0,1,2].map(i=>block(.012,.019,.005,s*.085,.135,-.547+i*.012,iron,-.36)),
      block(.008,.008,.074,s*.088,.143,-.27,stencil),
      cyl(.064,.064,.019,20,s*.086,.033,.221,steel,'z'),
      cyl(.05,.05,.021,18,s*.095,.033,.221,coal,'z'),
      block(.015,.011,.085,s*.106,.033,.221,alloy,.62),
      block(.008,.01,.187,s*.078,-.027,-.472,iron),
      ...bolt(s*.081,.002,-.191,.009));
    for (const z of [-.505,-.315,-.239]) {
      laser.push(plate(.003,[[z-.012,.101],[z,.121],[z+.012,.101]],stencil,s*.09,0));
    }
    if (detailed) for (let i=0;i<7;i++) laser.push(block(.006,.04,.009,s*.087,.08,.157+i*.02,coal,-.4));
  }
  feed('laser',laser,Array.from({length:5},(_,i)=>[
    block(.006,.012,.003,(i-2)*.008,.145,.281,i ? mint : ember)
  ]));

  // FRANCOTIRADOR — long free barrel, folded bipod, tall range optic.
  const francotirador=[
    tube(0,.01,-.78,-.22,.018,iron,20),
    ...[-.873,-.821,-.767].map(z=>tube(0,.01,z,z+.025,.041,coal,10)),
    ...[-1,1].map(s=>block(.05,.013,.113,0,.01+s*.031,-.81,iron)),
    tube(0,.01,-.866,-.741,.016,ink),
    tube(0,.01,-.88,-.862,.028,alloy),tube(0,.01,-.881,-.88,.016,ink),
    tube(0,.01,-.507,-.466,.041,steel,10),
    block(.043,.069,.029,0,-.032,-.485,alloy),
    shell([[-.326,.01,.032,.029],[-.305,.01,.053,.052],[-.109,.012,.054,.055],
      [-.061,.016,.045,.045]],iron),
    tube(0,.01,-.303,-.29,.056,bronze,12),
    plate(.079,[[-.21,.025],[.172,.041],[.179,-.039],[.062,-.076],[-.103,-.089],[-.137,-.061],[-.22,-.05]],coal),
    plate(.076,[[-.083,.056],[.158,.055],[.16,-.004],[-.086,-.005]],steel),
    plate(.058,[[.139,-.018],[.213,-.013],[.271,-.15],[.195,-.17]],rubber),
    plate(.017,[[.076,-.057],[.077,-.103],[.184,-.105],[.184,-.091],[.092,-.089],[.09,-.052]],iron),
    block(.012,.035,.013,0,-.061,.132,alloy,-.36),
    plate(.07,[[.152,.051],[.448,.04],[.451,-.139],[.398,-.142],[.329,-.048],[.21,-.046],[.16,-.024]],iron),
    plate(.039,[[.22,-.149],[.317,-.031],[.351,-.028],[.278,-.153]],alloy),
    block(.081,.184,.027,0,-.052,.45,rubber),
    shell([[.185,.049,.035,.017],[.245,.058,.053,.028],[.41,.054,.049,.029],[.445,.05,.042,.021]],coal),
    block(.074,.018,.266,0,.062,.034,bluing),
    block(.067,.054,.094,0,.087,.093,iron),
    tube(0,.142,-.138,.198,.035,coal),
    tube(0,.142,-.145,-.061,.05,iron,24),
    tube(0,.142,-.146,-.144,.039,jade),
    tube(-.011,.155,-.147,-.146,.009,cream),
    shell([[-.027,.142,.036,.032],[.014,.142,.052,.044],[.203,.142,.052,.044],
      [.238,.142,.039,.037]],bluing),
    ...[-.135,-.069,.193,.231,.247].map(z=>tube(0,.142,z,z+.012,.052,z===.231 ? bronze : iron,24)),
    tube(0,.142,.219,.263,.047,coal),
    cyl(.023,.023,.026,16,0,.194,.088,iron,'y'),
    cyl(.027,.027,.012,20,0,.208,.088,coal,'y'),
    block(.012,.005,.024,0,.213,.098,steel)
  ];
  lens(francotirador,0,.142,.263,.044,jade);
  for (const s of [-1,1]) {
    francotirador.push(
      cyl(.032,.032,.029,12,s*.053,-.053,-.241,steel,'z'),
      cyl(.021,.021,.034,12,s*.058,-.053,-.241,iron,'z'),
      segment([s*.06,-.053,-.241],[s*.06,-.105,-.596],.014,alloy),
      block(.021,.034,.266,s*.06,-.076,-.42,steel,-.15),
      block(.006,.016,.228,s*.073,-.076,-.42,iron,-.15),
      block(.047,.052,.03,s*.06,-.104,-.593,coal,-.15),
      segment([s*.056,-.05,-.25],[s*.043,.035,-.347],.005,iron),
      block(.009,.016,.192,s*.052,.023,-.19,coal),
      block(.006,.018,.116,s*.053,.146,.094,iron),
      block(.008,.006,.062,s*.054,.146,.096,jade),
      plate(.009,[[.233,.036],[.407,.031],[.407,-.082],[.365,-.047],[.332,-.025],[.278,-.027]],bluing,s*.038,.002),
      block(.005,.013,.092,s*.044,.008,.303,ink),
      block(.006,.006,.055,s*.046,.008,.303,alloy),
      block(.009,.021,.132,s*.042,-.035,-.024,iron),
      block(.005,.007,.116,s*.048,-.035,-.024,ink),
      ...bolt(s*.046,-.012,.358,.014),
      ...bolt(s*.053,.144,.173));
    vents(francotirador,s*.054,.022,-.271,6,.029,.009,ink,0);
    if (detailed) for(let i=0;i<8;i++) francotirador.push(rivet(s*.076,-.092+i*.004,-.514+i*.029,.004,ink));
  }
  for (let i=0;i<10;i++) francotirador.push(block(.061,.012,.01,0,.069,-.27+i*.018,alloy));
  for (let i=0;i<24;i++) {
    const a=i*Math.PI/12;
    francotirador.push(block(.004,.004,.022,.052*Math.sin(a),.142+.052*Math.cos(a),.248,i===1 ? cream : alloy,0,0,-a));
  }

  return { spear, actions, upper, lower, bodies: {
    laser, francotirador, chispas,
    revolver, cuates, chata, clavadora, plasma: plasmaRifle, carabina,
    aguijon, trabuco, lanzallamas, haz, acido, arpon,
  } };
}
