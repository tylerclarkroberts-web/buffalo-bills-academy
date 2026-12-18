// Side profiles use [longitudinal position, height]. The front is -Z.
// All fixed parts bake into the same receiver draw in every view.
import * as T from 'three';

export function canyonArms(painted, cyl, detailed) {
  const coal = [.024,.029,.036], rubber = [.012,.015,.018], iron = [.075,.087,.10];
  const alloy = [.145,.165,.18], steel = [.25,.28,.3], brass = [.72,.34,.048], jade = [.014,.29,.25];
  function plate(width, points, color, x=0, bevel=.003) {
    const shape = new T.Shape(points.map(([z,y]) => new T.Vector2(z,y)));
    const g = new T.ExtrudeGeometry(shape, { depth:width, bevelEnabled:!!bevel, bevelSegments:1, bevelSize:bevel, bevelThickness:bevel });
    return painted(g.rotateY(-Math.PI/2).translate(x+width/2,0,0),color);
  }
  const block = (w,h,d,x,y,z,c,angle=0) => painted(new T.BoxGeometry(w,h,d).rotateX(angle).translate(x,y,z),c);
  const tube = (x,y,a,b,r,c) => cyl(r,r,b-a,16,x,y,(a+b)/2,c);
  function barrel(parts,x,y,tip,end,r) {
    parts.push(tube(x,y,tip+.018,end,r,iron),
      painted(new T.TorusGeometry(r*.96,r*.18,5,16).translate(x,y,tip+r*.18),steel),
      tube(x,y,tip+.009,tip+.022,r*.92,rubber),
      tube(x,y,tip+.014,tip+.033,r*1.07,alloy));
  }
  function rifle(burst) {
    const tip = burst ? -.5 : -.52, back = burst ? .53 : .377;
    const parts = [
      plate(.096,[[-.356,.044],[-.33,.068],[back-.035,.068],[back,.044],[back,-.083],[.219,-.083],[.171,-.036],[-.3430,-.036]],iron),
      plate(.105,[[back-.029,.058],[back,.049],[back+.009,-.094],[back-.028,-.094]],rubber),
      plate(.083,[[.195,-.035],[.237,-.113],[back-.04,-.113],[back-.018,-.034]],coal),
      plate(.074,[[-.34,-.029],[-.31,-.083],[-.125,-.081],[-.06,-.032]],coal),
      plate(.055,[[.038,-.026],[.112,-.025],[.165,-.178],[.107,-.195]],rubber),
      plate(.023,[[-.072,-.032],[-.042,-.084],[.072,-.084],[.072,-.073],[-.034,-.073],[-.058,-.032]],iron,0,.001),
      block(.013,.037,.012,0,-.05,.017,steel,.35),
      tube(0,.01,tip+.036,-.336,.021,coal),
      tube(0,.01,-.386,-.344,.029,alloy),
      tube(0,.01,-.37,-.362,.03,brass),
    ];
    barrel(parts,0,.01,tip,tip+.067,.026);
    for (const s of [-1,1]) {
      parts.push(plate(.008,[[-.34,.038],[.156,.038],[.2,.014],[back-.052,.014],[back-.052,-.014],[.19,-.014],[.153,.008],[-.34,.008]],alloy,s*.052,.001),
        block(.004,.009,.29,s*.057,.023,-.14,rubber),
        block(.005,.007,.12,s*.053,-.014,-.247,jade),
        block(.005,.022,.014,s*.053,.05,-.29,brass),
        block(.006,.019,.125,s*.054,.043,back-.118,coal));
      for (let i=0;i<7;i++) parts.push(block(.006,.029,.009,s*.041,-.057,-.285+i*.021,alloy,-.25));
      if (detailed) for (const z of [-.321,-.106,.12,back-.058]) {
        parts.push(cyl(.007,.007,.005,8,s*.053,-.019,z,steel,'z'),block(.002,.002,.009,s*.056,-.019,z,rubber,.6));
      }
    }
    if (burst) {
      // The opening under the bridge stays clear, including on small pickups.
      parts.push(plate(.046,[[-.333,.067],[-.293,.134],[-.265,.146],[.04,.146],[.087,.067],[.012,.067],[-.01,.124],[-.26,.124],[-.295,.067]],alloy),
        block(.059,.012,.174,0,.153,-.061,coal),
        tube(0,.196,-.188,.032,.028,coal),
        tube(0,.196,-.195,-.131,.041,iron),
        tube(0,.196,-.19,-.181,.042,brass),
        tube(0,.196,.008,.064,.039,iron),
        tube(0,.196,.054,.066,.041,rubber),
        tube(0,.196,.066,.068,.032,jade),
        tube(-.008,.207,.068,.069,.009,[.32,.82,.79]),
        tube(0,.196,.042,.046,.04,brass),
        ...[-1,1].map(s=>block(.014,.003,.059,s*.031,.069,.156,coal)),
        cyl(.018,.018,.029,12,0,.226,-.061,alloy,'y'));
      for (const z of [-.113,-.018]) parts.push(block(.047,.035,.027,0,.17,z,iron),tube(0,.196,z-.012,z+.012,.033,steel));
      for (let i=0;i<8;i++) parts.push(block(.052,.009,.011,0,.071,-.238+i*.027,coal));
    } else {
      parts.push(plate(.112,[[-.37,-.043],[-.365,.063],[-.319,.111],[-.17,.111],[-.128,.068],[-.314,.059],[-.314,-.055]],alloy),
        block(.12,.048,.024,0,.09,-.24,brass),
        tube(0,-.057,-.365,-.304,.027,coal),tube(0,-.057,-.367,-.364,.019,jade),
        plate(.078,[[.196,.065],[.218,.074],[.29,.074],[.321,.065]],coal),
        block(.086,.046,.028,0,.111,.168,coal),
        block(.065,.028,.005,0,.111,.184,rubber),
        ...[-1,0,1].map(i=>block(.011,.009,.003,i*.017,.111,.188,[.014,.87,.77])));
    }
    return parts;
  }
  const launcher = [
    plate(.245,[[-.2,-.043],[-.174,.09],[-.13,.136],[.071,.136],[.123,.08],[.123,-.063],[.065,-.111],[-.145,-.111]],iron,.03),
    block(.152,.048,.6,.03,-.077,.012,coal),
    block(.076,.16,.085,.03,-.158,.065,rubber,-.12),
    block(.063,.125,.062,-.05,-.138,-.28,iron,.22),
    block(.173,.071,.174,.03,-.097,.24,rubber),
    tube(-.109,.148,-.226,-.04,.033,coal),tube(-.109,.148,-.04,-.033,.026,jade),
    tube(-.109,.148,-.063,-.055,.034,brass),
    ...[-1,1].map(s=>block(.017,.005,.206,.03+s*.064,.141,-.029,coal)),
    block(.068,.048,.094,-.087,.118,-.125,alloy),
  ];
  for (const s of [-1,1]) {
    const x=.03+s*.098;
    barrel(launcher,x,.03,-.616,.346,.075);
    for (const z of [-.469,-.306,-.171,.096,.277,.31,.3430]) {
      launcher.push(tube(x,.03,z-.014,z+.014,.085,coal),tube(x,.03,z-.013,z-.008,.086,steel));
    }
    launcher.push(tube(x,.03,-.228,-.194,.077,brass),tube(x,.03,.145,.158,.078,brass),
      tube(x,.03,-.155,.075,.092,alloy),
      block(.008,.033,.161,x+s*.09,.031,-.04,coal),
      block(.009,.009,.069,x+s*.094,.031,-.077,brass),
      tube(x,.03,.35,.371,.077,iron),tube(x,.03,.37,.372,.063,rubber));
    for(let i=0;i<3;i++) launcher.push(block(.008,.029,.014,x+s*.075,.03,-.38+i*.023,steel,-.4));
  }
  const pistol = [
    plate(.075,[[-.19,.026],[.205,.026],[.185,-.033],[.12,-.05],[-.162,-.043],[-.19,-.02]],iron),
    plate(.083,[[-.19,.02],[-.168,.065],[-.062,.065],[-.026,.031],[-.04,.014]],coal),
    plate(.06,[[.071,-.035],[.182,-.027],[.207,-.151],[.144,-.179]],rubber),
    plate(.013,[[-.071,-.056],[-.055,-.056],[-.014,-.164],[.153,-.17],[.151,-.18],[-.022,-.175]],steel,0,.001),
    plate(.018,[[.041,-.04],[.057,-.04],[.043,-.09],[.023,-.096]],coal),
    tube(0,-.048,-.174,-.054,.029,coal),tube(0,-.048,-.181,-.17,.022,steel),
    tube(0,-.048,-.183,-.18,.018,jade)
  ];
  barrel(pistol,0,.02,-.24,-.16,.026);
  for(const s of [-1,1]) {
    pistol.push(block(.006,.012,.194,s*.038,-.008,-.056,alloy),
      block(.006,.017,.019,s*.044,.041,-.08,brass));
    for(let i=0;i<3;i++) pistol.push(block(.004,.004,.055,s*.044,.025+i*.009,-.135,iron));
  }

  const escopeta = [
    plate(.09,[[-.226,.046],[.267,.046],[.271,-.034],[.161,-.061],[-.215,-.061]],alloy),
    plate(.087,[[.169,-.054],[.236,-.045],[.285,-.181],[.221,-.19]],coal),
    plate(.097,[[.204,.052],[.482,.052],[.49,-.121],[.434,-.121],[.399,-.079],[.263,-.048]],coal),
    block(.104,.18,.021,0,-.034,.49,rubber),
    plate(.017,[[.021,-.056],[.045,-.104],[.185,-.104],[.19,-.094],[.056,-.094],[.037,-.056]],iron),
    block(.014,.037,.012,0,-.073,.132,steel,.31),
    tube(0,-.044,-.62,-.155,.025,iron),tube(0,-.044,-.638,-.612,.027,coal),
    tube(0,.02,-.601,-.18,.039,alloy),
    block(.049,.014,.412,0,.057,-.394,coal),
    block(.023,.035,.026,0,.074,-.581,iron),block(.012,.011,.009,0,.088,-.567,jade),
  ];
  barrel(escopeta,0,.02,-.72,-.175,.029);
  for(const s of [-1,1]) {
    escopeta.push(block(.017,.036,.034,s*.024,.065,.064,coal),
      block(.009,.008,.005,s*.024,.075,.082,brass),
      block(.005,.041,.125,s*.048,-.005,-.012,coal),
      block(.006,.027,.098,s*.049,-.008,-.009,steel));
    for(let i=0;i<15;i++) escopeta.push(block(.017,.026,.01,s*.03,.042,-.55+i*.023,rubber,-.18));
  }
  return { pistol, escopeta, rifle:rifle(false), rafaga:rifle(true), cohetes:launcher };
}
