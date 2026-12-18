"""El Halo Ultra detail library. Rebuild from the repository root with
blender --background --factory-startup --python-exit-code 1 --python scripts/el-halo-sculpt.py
All coordinates are in game space, +Y up, looking down -Z.
"""
from math import cos, sin, pi, tau, exp, copysign
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import noise, Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from elhalo_mesh import Model, tint, pack_colors

OUT = Path(__file__).resolve().parents[1] / 'client/src/mines/elhalo/assets/sierra.glb'
seal = (.012, .016, .023)
graphite = (.059, .071, .087)
titanium = (.285, .32, .348)
brass = (.83, .388, .053)
ceramic = (.88, .92, .95, 1)
team = (.91, .96, 1., 2)
jade = (.014, .68, .74)


def power(t, e):
    return copysign(abs(t)**e, t)


def shell(m, sections, color, x=0, e=.67):
    rings = []
    for y, w, front, rear in sections:
        ring = []
        for j in range(32):
            a = j*tau/32
            ring.append((x+w*power(sin(a), e), y, (front+rear-(rear-front)*power(cos(a), e))/2))
        rings.append(ring)
    m.loft(rings, color)


def helmet():
    m = Model('casco')
    # Floating crown, neck seal, ear bearings and an undercut respirator.
    shell(m, [(1.914,.125,-.099,.12),(1.986,.149,-.135,.156),
              (2.043,.184,-.192,.205),(2.17,.207,-.188,.213),
              (2.268,.172,-.135,.17),(2.308,.119,-.09,.121)], graphite)
    shell(m, [(2.147,.203,-.216,.21),(2.166,.221,-.247,.219),
              (2.201,.219,-.255,.211),(2.251,.203,-.208,.192),
              (2.303,.16,-.146,.142),(2.318,.11,-.113,.118)], ceramic)
    shell(m, [(1.941,.063,-.19,-.089),(1.957,.103,-.227,-.129),
              (1.993,.121,-.248,-.142),(2.027,.102,-.255,-.145),
              (2.06,.083,-.238,-.135)], ceramic)
    shell(m, [(1.964,.059,-.235,-.197),(1.983,.072,-.254,-.207),
              (2.014,.067,-.261,-.212),(2.026,.056,-.257,-.21)], seal)
    for i in range(-3,4):
        x = .016*i
        m.rod((x,1.976,-.253),(x,2.016,-.261),.004,.005,titanium)
    # Wrap a single amber shield around both temples. The lower edge cuts
    # up over the cheekbones, while the top follows a shallow central V.
    rows = [(0,seal),(.065,seal),(.09,(.37,.072,.006)),(.27,(.82,.246,.009)),
            (.53,(1,.525,.04)),(.67,(1,.827,.386)),(.701,(1,.95,.61)),
            (.73,(1,.69,.16)),(.91,(.66,.227,.018)),(.93,seal),(1,seal)]
    last = None
    for t, color in rows:
        points = []
        for i in range(41):
            u = (i-20)/20
            x = (.185+.016*t)*u
            bottom = 2.036+.053*abs(u)**1.75
            top = 2.184+.018*abs(u)-.029*u**6
            y = bottom+(top-bottom)*t
            z = -.255-.024*sin(t*pi)+.092*u*u+.027*u**6
            points.append((x,y,z))
        row = m.vertices(points, color, False)
        if last:
            for i in range(40):
                m.faces.append([last[i],row[i],row[i+1],last[i+1]])
        last = row
    for s in [-1,1]:
        for x,r,c,d in [(.166,.103,seal,.047),(.213,.085,ceramic,.019),
                        (.232,.064,graphite,.008),(.24,.05,titanium,.006),
                        (.246,.033,team,.007),(.253,.018,seal,.003)]:
            m.rod((s*x,2.09,.011),(s*(x+d),2.09,.011),r,r*.94,c,32)
        for i in range(8):
            a = tau*i/8
            y,z = 2.09+.07*sin(a), .011+.07*cos(a)
            m.rod((s*.229,y,z),(s*.236,y,z),.007,.005,brass)
        shell(m, [(1.973,.018,-.186,-.116),(2.005,.046,-.216,-.106),
                  (2.064,.059,-.224,-.074),(2.099,.052,-.203,-.063),
                  (2.131,.036,-.147,-.049)],ceramic,s*.147)
        for i in range(4):
            y = 2.023+i*.014
            m.rod((s*.128,y,-.219),(s*.171,y+.012,-.221),.004,.005,seal)
        m.rod((s*.038,2.19,-.255),(s*.156,2.205,-.226),.012,.008,team)
        m.rod((s*.182,2.186,-.195),(s*.198,2.154,-.141),.014,.013,brass)
        shell(m, [(2.032,.034,.159,.205),(2.068,.071,.145,.229),
                  (2.151,.066,.131,.224),(2.19,.046,.138,.211)],ceramic,s*.099)
        for i in range(4):
            y = 2.068+i*.019
            m.rod((s*.066,y,.229),(s*.135,y,.222),.005,.006,seal)
    m.finish()


def receiver(m, rows, color):
    # Chamfered cross sections walking from muzzle to butt.
    rings = []
    for z,w,b,t,c in rows:
        rings.append([(x,y,z) for x,y in [(-w+c,b),(-w,b+c),(-w,t-c),(-w+c,t),
                                          (w-c,t),(w,t-c),(w,b+c),(w-c,b)]])
    m.loft(rings,color)


def arms():
    m = Model('carabina')
    receiver(m,[(-.191,.048,.053,.079,.011),(-.16,.056,.041,.099,.012),
                (-.102,.059,.028,.112,.014),(-.068,.059,.028,.113,.014),
                (-.036,.056,.035,.104,.014),(.028,.054,.041,.106,.012),
                (.075,.051,.05,.127,.009),(.089,.049,.056,.129,.01)],graphite)
    receiver(m,[(-.136,.024,.091,.114,.006),(-.131,.032,.091,.118,.008),
                (-.087,.032,.091,.119,.008),(-.08,.029,.091,.115,.006)],titanium)
    for s in [-1,1]:
        for j in range(6):
            z = -.135+j*.012
            m.rod((s*.057,.078,z),(s*.058,.097,z+.009),.004,.004,seal)
        m.rod((s*.044,.123,.065),(s*.044,.135,.171),.008,.006,titanium,10)
        for z in [-.154,-.044,.042,.135]:
            x = .055 if z < 0 else .05
            m.rod((s*(x-.004),.079,z),(s*(x+.005),.079,z),.01,.009,seal,16)
            m.rod((s*(x+.005),.079,z),(s*(x+.007),.079,z),.006,.005,brass,6)
    # Raised spine broken up by three small brass identification bars.
    for i in range(3):
        z = -.124+i*.015
        m.rod((-.018,.119,z),(.018,.119,z+.006),.003,.003,brass)
    m.finish()
    m = Model('optica')
    # Bellows and inset objective. The center remains clear of the reticle.
    for z,r,c in [(.067,.041,graphite),(.074,.043,seal),(.079,.041,titanium),(.082,.038,graphite)]:
        m.rod((0,.196,z),(0,.196,z+.006),r,r-.001,c,40)
    m.rod((0,.196,.087),(0,.196,.089),.031,.03,(.031,.28,.32),40)
    for s in [-1,1]:
        for axis in [0,1]:
            def tick(d):
                return (s*d*axis,.196+s*d*(1-axis),.09)
            m.rod(tick(.013),tick(.028),.001,.0014,jade)
        m.rod((s*.023,.196,-.067),(s*.048,.196,-.067),.022,.022,seal,20)
        m.rod((s*.047,.196,-.067),(s*.052,.196,-.067),.02,.018,titanium,20)
        for i in range(12):
            a = tau*i/12
            y,z = .196+.022*sin(a),-.067+.022*cos(a)
            m.rod((s*.034,y,z),(s*.046,y,z),.002,.002,graphite)
    m.finish()
    m = Model('corredera')
    receiver(m,[(-.126,.034,-.012,.019,.006),(-.096,.04,-.014,.031,.007),
                (-.068,.04,-.014,.031,.007),(-.052,.036,-.014,.021,.005)],titanium)
    for s in [-1,1]:
        m.rod((s*.033,.019,-.048),(s*.033,.019,.059),.004,.004,graphite)
        m.rod((s*.031,.019,.124),(s*.031,.019,.161),.007,.006,graphite)
    for i in range(3):
        z = -.091+i*.012
        m.rod((-.022,.031,z),(.022,.031,z),.003,.003,seal)
    m.finish()


def outcrop(seed):
    # Carve through tilted strata, with one major split and several
    # mineral seams. Keep the collision cylinder's footprint and summit.
    m = Model('piedra'+str(seed))
    rng = Random(seed+17)
    strata = [(rng.uniform(.11,.88),rng.uniform(.018,.061),rng.uniform(.025,.097))
              for _ in range(6)]
    def ridge(x,y,z):
        return noise.noise(Vector((x+seed*9,y,z)),noise_basis='PERLIN_NEW')
    n = 64
    rings = []
    for j in range(44):
        t = j/43
        h = -.46+1.46*(1-(1-t)**1.61)
        ring = []
        for i in range(n):
            a = i*tau/n
            x,z = sin(a),-cos(a)
            bedding = h+.062*sin(3*a+seed)+.086*x+.047*ridge(x*2,h*2,z*2)
            erosion = sum(depth*exp(-((bedding-level)/width)**2)*(.66+.33*sin(a*2+level*7))
                          for level,width,depth in strata)
            crack = max(0,cos(a-seed*2.1+.08*h))**240
            spur = .043*cos(5*a+seed+h)+.029*ridge(x*7,h*4,z*7)
            r = .965+spur-.049*abs(sin(a*3+seed))-.13*crack-erosion
            r *= 1-.29*max(h,0)**3-.21*t**12
            r = min(r,.999)
            y = h - max(h,0)**3*(.134+.081*x+.05*ridge(x*9,h*6,z*9))
            k = (.88+.13*ridge(x*4,h*7,z*4)-1.8*erosion-.26*crack+.19*h)
            ring += m.vertices([(x*r,y,z*r)],tint((.79,.408,.224),k),False)
        rings.append(ring)
    for step in range(1,8):
        ring = []
        for index in rings[43]:
            x,y,z = m.points[index]
            f = step/8
            top = y+(1-y)*f+.022*sin(pi*f)*ridge(x*3,seed,z*3)
            ring += m.vertices([(x*(1-f),min(1,top),z*(1-f))],(.78,.438,.261),False)
        rings.append(ring)
    for lower,upper in zip(rings,rings[1:]):
        for i in range(n):
            m.faces.append([lower[i-1],upper[i-1],upper[i],lower[i]])
    center, = m.vertices([(0,1,0)],(.82,.46,.27),False)
    for i in range(n):
        m.faces.append([rings[-1][i-1],center,rings[-1][i]])
    m.finish()


def agave():
    m = Model('maguey')
    rng = Random(43)
    for i in range(35):
        a = i*2.39996
        blade = i/35
        reach = (.17+.54*blade)*rng.uniform(.74,1.15)
        height = (.91-.72*blade)*rng.uniform(.84,1.12)
        base = (.084,.32,.298) if i < 27 else (.27,.29,.108)
        last = None
        for j in range(12):
            t = j/11
            r = reach*(.12+.88*t**1.33)
            y = -.065+height*t+blade*sin(t*pi)*.214
            w = (.052+.043*blade)*(.08+.92*sin(pi*(.16+.84*t))**.77)
            row = []
            # Raised lip, shallow central trough and a pale wax bloom.
            for u,lift,light in [(-1,.29,1.7),(-.87,.16,1),(-.26,-.02,.86),
                                 (0,0,1.22),(.26,-.02,.86),(.87,.16,1),(1,.29,1.7),(0,-.13,.63)]:
                offset = w*u+.051*t*t*sin(i)
                radius = r-w*lift*(1-blade)
                p = (radius*cos(a)-offset*sin(a),y+lift*w*blade,radius*sin(a)+offset*cos(a))
                col = tint(base,(.29+.94*t**.64)*light) if j<11 else (.264,.109,.028)
                row += m.vertices([p],col,False)
            if last:
                for k in range(8):
                    m.faces.append([last[k],row[k],row[k-1],last[k-1]])
            last = row
    m.finish()


def jar():
    m = Model('barro')
    # Wheel-thrown storage jar, returning inside the rim to a dark well.
    clay = (.63,.179,.074)
    profile = [(0,.153),(.043,.173),(.12,.205),(.26,.252),(.355,.254),
               (.412,.24),(.469,.192),(.498,.144),(.536,.128),(.56,.131),
               (.574,.15),(.596,.148),(.6,.129),(.584,.113),(.505,.114),(.423,.156)]
    m.lathe(0,0,[(y,r,r) for y,r in profile],clay,40)
    for h,r,col in [(.286,.256,seal),(.304,.257,(.99,.68,.31)),(.336,.257,(.055,.37,.315)),
                     (.368,.254,(.94,.64,.28)),(.388,.251,seal)]:
        m.lathe(0,0,[(h-.008,r,r),(h+.008,r,r)],col,40)
    for s in [-1,1]:
        for i in range(14):
            def point(j):
                a = j*pi/14
                return (s*(.135+.10*sin(a)+.09*j/14),.465+.087*cos(a),0)
            m.rod(point(i),point(i+1),.024,.024,tint(clay,.76),10)
    m.finish()


def armor():
    # Two separate rigid pieces so the shin follows the existing knee joint.
    m = Model('muslo')
    shell(m,[(.421,.085,-.092,.081),(.548,.105,-.12,.112),
             (.82,.131,-.13,.121),(1.02,.109,-.114,.11)],seal)
    for j in range(5):
        y = .473+j*.021
        shell(m,[(y,.097,-.11,.097),(y+.012,.109,-.122,.108),
                 (y+.018,.096,-.111,.095)],graphite)
    shell(m,[(.56,.084,-.116,.089),(.604,.122,-.159,.127),
             (.72,.134,-.154,.14),(.837,.128,-.14,.134),
             (.88,.115,-.126,.111)],ceramic)
    shell(m,[(.637,.066,-.154,-.118),(.664,.086,-.166,-.123),
             (.776,.083,-.164,-.12),(.793,.052,-.153,-.123)],graphite)
    for j in range(5):
        y = .668+.022*j
        m.rod((-.059,y,-.166),(.059,y,-.166),.006,.006,titanium,8)
    shell(m,[(.816,.137,-.15,.139),(.842,.142,-.151,.14),(.858,.133,-.146,.13)],(.64,.6,.54,3))
    for s in (-1,1):
        shell(m,[(.623,.014,-.073,.084),(.678,.024,-.095,.104),
                 (.797,.024,-.076,.095),(.821,.014,-.054,.068)],graphite,s*.122)
        shell(m,[(.667,.013,-.059,.036),(.69,.019,-.075,.058),
                 (.781,.017,-.073,.056),(.798,.011,-.045,.032)],team,s*.141)
        m.rod((s*.142,.835,-.012),(s*.156,.835,-.012),.018,.017,brass,10)
    m.finish()

    m = Model('greba')
    shell(m,[(.051,.096,-.123,.109),(.15,.081,-.104,.088),
             (.319,.099,-.104,.119),(.46,.086,-.087,.093)],seal)
    m.rod((-.122,.447,0),(.122,.447,0),.078,.078,graphite,24)
    for s in [-1,1]:
        for x,r,col in [(.121,.058,titanium),(.132,.041,seal),(.142,.022,brass)]:
            m.rod((x*s,.447,0),((x+.012)*s,.447,0),r,r*.89,col,16)
        m.rod((s*.093,.159,.042),(s*.111,.345,.073),.017,.02,titanium,12)
        m.rod((s*.111,.338,.072),(s*.111,.402,.048),.012,.012,brass,10)
    shell(m,[(.123,.077,-.113,.082),(.181,.093,-.144,.103),
             (.317,.11,-.156,.131),(.378,.101,-.118,.103)],titanium)
    shell(m,[(.132,.056,-.133,-.081),(.182,.072,-.166,-.095),
             (.32,.096,-.182,-.094),(.36,.076,-.148,-.087)],ceramic)
    shell(m,[(.342,.05,-.153,-.051),(.399,.108,-.185,-.068),
             (.47,.111,-.167,-.06),(.508,.073,-.126,-.054)],ceramic)
    shell(m,[(.369,.053,-.176,-.147),(.405,.088,-.198,-.16),
             (.454,.08,-.186,-.148),(.478,.054,-.166,-.127)],graphite)
    m.rod((-.051,.423,-.195),(.051,.423,-.195),.009,.009,team,8)
    for i in range(5):
        z = -.164-i*.004
        w = .026+i*.004
        y = .192+i*.026
        m.rod((-w,y,z),(w,y,z),.006,.006,team if i == 4 else graphite,8)
    shell(m,[(.004,.119,-.246,.12),(.03,.128,-.257,.131),
             (.065,.12,-.238,.114)],seal,e=.43)
    shell(m,[(.052,.12,-.24,.113),(.094,.122,-.227,.109),
             (.132,.095,-.163,.103),(.174,.084,-.099,.093)],(.85,.78,.71,3),e=.5)
    shell(m,[(.05,.112,-.254,-.123),(.09,.121,-.247,-.131),
             (.117,.102,-.207,-.128),(.132,.079,-.169,-.131)],ceramic,e=.54)
    for i in range(6):
        z = -.201+i*.056
        m.box(0,.026,z,.259,.036,.031,graphite)
    m.finish()

helmet()
armor()
arms()
agave()
jar()
for variant in range(3):
    outcrop(variant)

bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_vertex_color='ACTIVE',
                          export_yup=True, export_animations=False, export_texcoords=False)
pack_colors(OUT)
print(OUT.name, OUT.stat().st_size, 'bytes')
