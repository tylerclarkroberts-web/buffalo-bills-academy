"""Rebuild with Blender 4.5 --background --factory-startup --python scripts/valley-clock.py.
Metres, Y up. Clock parts face +Z. Each painted mesh rotates about its own origin.
"""
from math import sin, cos, pi, tau
from pathlib import Path
from random import Random
import bpy
from mathutils import Vector, Matrix

bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[1] / "client/src/valley/assets/clock.glb"
coal, ink, steel, edge = '172032', '29354a', '516175', '97aab5'
rust, red, leather, wood = '9f4526', 'bf3524', '623525', 'ab6c3f'
gold, brass, sun, ivory, glass = 'f3b441', 'a66323', 'ffe39a', 'e7d7b2', '3beadf'
verts, faces, colors = [], [], []
Z = Vector((0, 0, 1))
mat = bpy.data.materials.new('County enamel')
mat.use_backface_culling = False


def finish(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x, -z, y) for x, y, z in verts], [], faces)
    mesh.materials.append(mat)
    attr = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
    for datum, color in zip(attr.data, colors):
        datum.color_srgb = [v / 255 for v in bytes.fromhex(color)] + [1]
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    print(name, len(verts), 'vertices')
    verts.clear()
    colors.clear()
    faces.clear()


def solid(p, rings, color, rot=None):
    start = len(verts)
    n = len(rings[0])
    for i, row in enumerate(rings):
        for v in row:
            verts.append(Vector(p) + (rot @ Vector(v) if rot else Vector(v)))
            colors.append(color[i] if isinstance(color, list) else color)
        k = start + i*n
        if i:
            for j in range(n):
                l = (j+1) % n
                faces.append((k-n+j, k-n+l, k+l, k+j))
    faces.extend([tuple(reversed(range(start, start+n))), tuple(range(k, k+n))])


def box(x,y,z,w,h,d,c,a=0):
    solid((x,y,z), [[(u*w/2,v*h/2,t*d/2) for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]]
                    for t in [-1,1]], c, Matrix.Rotation(a, 3, 'Z'))


def rod(a,b,r,c,n=10,r2=None):
    vec = Vector(b)-Vector(a)
    solid(a, [[(rad*cos(tau*j/n),rad*sin(tau*j/n),z) for j in range(n)]
              for rad,z in [(r,0),(r if r2 is None else r2,vec.length)]], c,
          Z.rotation_difference(vec.normalized()).to_matrix())


def orb(x,y,z,w,h,d,c):
    solid((x,y,z), [[(w*cos(tau*j/12)*k,h*sin(tau*j/12)*k,d*t) for j in range(12)]
                    for t,k in [(-.94,.34),(-.6,.8),(0,1),(.6,.8),(.94,.34)]], c)


def radial(i,n,r,y,z,w,h,d,c):
    a = tau*i/n
    box(sin(a)*r,y+cos(a)*r,z,w,h,d,c,-a)


def ring(radius,y,z,w,d,c,n=80):
    for i in range(n):
        radial(i,n,radius,y,z,(radius+w*.5)*tau/n*1.002,w,d,c)


# Riveted double arch with a clear chord at track level.
for r,w,d,z,c in [(4.1,1.18,.85,0,ink),(4.64,.19,1,0,brass),(4.47,.13,.21,.47,gold),
                  (3.59,.18,.49,.35,brass),(3.51,.07,.21,.58,sun),(3.78,.19,.18,.44,steel)]:
    ring(r,2.36,z,w,d,c)
for i in range(52):
    radial(i,52,4.15,2.36,.46,.34 if i%4==0 else .074,.48 if i%4==0 else .26,.13,gold if i%4==0 else edge)
    radial(i,52,4.61,2.36,.5,.083,.084,.08,ivory)
for s in [-1,1]:
    x = 4.45*s
    box(x,2.26,0,1.2,4.55,1.9,coal)
    box(x,1.85,.95,.93,3.61,.23,rust)
    for j in range(5):
        box(x,.37+j*.24,1.1,.82,.12,.08,ink)
    for y in [.25,1.7,3.94]:
        box(x,y,0,1.39,.24,2.14,brass)
        box(x,y+.1,0,1.4,.075,2.16,gold)
    for dx in [-.37,.37]:
        for j in range(7):
            rod((x+dx,1.97+j*.26,1.08),(x+dx,1.97+j*.26,1.2),.064,edge,6)
    # Stacked porcelain bushings and copper leads
    for ix in range(2):
        cx=x-s*ix*.66
        top=6.07+ix*.75
        rod((cx,4,0),(cx,top,0),.15,brass)
        for i in range(8):
            y=top-1.56+i*.18
            rod((cx,y,0),(cx,y+.13,0),.31,ivory,12,.17)
        orb(cx,top,0,.27,.26,.27,gold)
        for j in range(12):
            def cable(k):
                t=k/12
                return (cx*(1-t)+s*1.32*t,top+(7.38-top)*t-1.26*sin(t*pi),-.3)
            rod(cable(j),cable(j+1),.055,brass,6)
    for i in range(4):
        x1=s*(2.9+i*.24)
        rod((x1,0,.79),(x1,1.18+i*.47,.79),.1,brass if i%2 else steel)
    box(s*2.68,1.05,.73,.48,2.1,.66,ink)
    for j in range(5):
        box(s*2.68,.3+j*.35,1.08,.46,.17,.06,gold,s*.32)
# Dial with the thirteenth shift marked red
rod((0,7.12,-.25),(0,7.12,.74),1.46,coal,48)
rod((0,7.12,.73),(0,7.12,.81),1.31,ivory,48)
ring(1.37,7.12,.82,.14,.18,gold,48)
for i in range(52):
    radial(i,52,1.13,7.12,.84,.086 if i%4==0 else .027,.31 if i%4==0 else .1,.034,red if i==0 else ink)
rod((0,7.12,.83),(0,7.12,1.09),.17,brass,12)
finish('Housing')
box(0,.37,0,.09,1.38,.045,red)
box(-.29,.16,.034,.72,.144,.052,coal,-.48)
finish('Hands')
for i in range(24):
    radial(i,24,1,0,0,.144,.25,.33,gold)
    if i%4==0:
        radial(i,24,.5,0,0,.15,.86,.14,brass)
ring(.87,0,0,.2,.3,brass,36)
ring(.84,0,.16,.092,.056,gold,36)
rod((0,0,-.16),(0,0,.18),.26,ink)
rod((0,0,.17),(0,0,.26),.14,gold,6)
finish('Gear')
# The two mirrored tambours retract completely into the stone.
box(1.78,2.94,0,3.56,5.88,.16,ink)
for j in range(12):
    x=.17+j*.29
    box(x,2.94,.096,.232,5.79,.13,steel if j%2 else coal)
    box(x,2.94,.171,.046,5.79,.07,edge)
    for y in [.45,2.74,5.22]:
        rod((x,y,.17),(x,y,.24),.062,gold,6)
for y in [.18,2.43,5.56]:
    box(1.79,y,.22,3.56,.22,.21,rust)
    box(1.79,y+.092,.32,3.56,.052,.08,gold)
box(.086,2.89,.32,.14,5.81,.23,gold)
finish('Door')

# Passengers face down the rails (-Z). The box rocks independently of its axles.
iron, pit, oxide, bare = '463c39', '272833', 'a14928', '877766'
oak = ['89512f', 'ad7041', '804631', 'b17a49']
wear = Random(13)


def rivet(x,y,z,r):
    rod((x,y,z),(x,y,z-.013),r*1.36,wear.choice([oxide, leather, iron]),8)
    rod((x,y,z-.012),(x,y,z-.041),r,wear.choice([bare,'aea18b','77422a']),6,r*.79)


def chip(x,y,z,w,h,c):
    # Tapered marks on each sawn face. Leave the grain running along the plank.
    k = len(verts)
    verts.extend([Vector((x,y,z)), Vector((x+.31*w,y+h,z)), Vector((x+w,y+.37*h,z))])
    colors.extend([c]*3)
    faces.append((k,k+1,k+2))


def wall(angle, span, depth, side):
    start = len(verts)
    z = -depth
    for i in range(4):
        y = .76 + .222*i
        slope = wear.uniform(-.028,.028)
        nick = wear.uniform(-.59,.39)
        # Split out part of the lip. No two boards end at the same height.
        rings = []
        for x, dent in [(-span,0),(-.8,.012),(nick,0),(nick+.036,.064),
                        (nick+.15,.035),(nick+.23,0),(.84,.019),(span,0)]:
            bottom = y + x*slope
            top = bottom + (.222 if i<3 else .253) - dent
            rings.append([(x,bottom,z+.058),(x,bottom,z-.054),
                          (x,bottom+.016,z-.074),(x,top-.023,z-.074),
                          (x,top,z-.047),(x,top,z+.039),(x,top-.022,z+.064),
                          (x,bottom+.01,z+.064)])
        solid((0,0,0),rings,oak[i])
        for face in [z-.078,z+.068]:
            for _ in range(9):
                x = wear.uniform(-.98,.55)
                chip(x,y+.1+x*slope+wear.uniform(-.062,.051),face,
                     wear.uniform(.088,.47),wear.uniform(.009,.026),
                     wear.choice(['c8925b','512819','69402c','693827','983524']))
            # Splits running in from the nails.
            for s in (-1,1):
                chip(s*.93,y+.111,face,.39*-s,.024,pit)
                chip(s*.79,y+.128,face,.19*-s,.046,leather)
    for s in (-1,1):
        x = s*(span-.12)
        box(x,1.19,z-.089,.182,1.072,.066,iron,s*.033)
        box(x+.061,1.19,z-.124,.024,1.06,.012,oxide,s*.033)
        box(x,1.691,z,.196,.07,.261,iron)
        box(x,1.51,z+.072,.159,.419,.054,iron)
        for y in [.852,1.28,1.604]:
            rivet(x,y,z-.125,.042)
        rod((x,1.568,z+.092),(x,1.568,z+.124),.043,bare,6)
    if side:
        box(0,1.194,z-.108,1.996,.14,.06,leather,.35)
        box(.016,1.15,z-.14,1.948,.036,.009,oxide,.35)
        for x in [-.86,-.41,.68,.87]:
            rivet(x,1.194+.365*x,z-.142,.035)
    if angle == 0:
        # Lash the broken lip back to the plank below it.
        for i,x in enumerate([-.78,-.742,-.696,.627,.668]):
            a = .05*sin(i*4)
            top = 1.683 + x*slope
            path = [(x+a,1.387,z-.087),(x,top,z-.088),(x,top,z+.078),
                    (x+a,1.397,z+.076),(x+a,1.387,z-.087)]
            for p,q in zip(path,path[1:]):
                rod(p,q,.016,iron if i%2 else bare,6)
    turn = Matrix.Rotation(angle,3,'Y')
    for j in range(start,len(verts)):
        verts[j] = turn @ verts[j]


box(0,.656,0,2.11,.197,2.476,pit)
box(0,.803,0,2.02,.161,2.28,leather)
for s in (-1,1):
    box(s*.49,1.04,.35,.88,.28,.9,leather)
    box(s*.49,1.386,.86,.88,.77,.14,'5f3529',s*.04)
    box(s*.73,.538,0,.21,.19,2.684,iron)
    box(s*.73,.54,-1.365,.381,.226,.099,leather,s*.057)
    for k in (-1,1):
        rivet(s*.73+k*.123,.54,-1.417,.031)
for angle in [0,pi]:
    wall(angle,1.1,1.13,False)
    wall(angle+pi/2,1.17,1.04,True)

# A bent grab bar with scraps of tarred canvas around the grip.
for s in (-1,1):
    x = s*.424
    y = 1.606 + s*.017
    box(x,y,-1.052,.153,.127,.036,iron,s*.148)
    for u in (-1,1):
        rod((x+u*.054,y,-1.034),(x+u*.054,y,-1.016),.016,oxide,6)
    rod((x,y,-1.042),(x-.065*s,y+.096,-.911),.027,iron,8)
    rod((x-.065*s,y+.096,-.911),(0,1.669,-.897),.029,'504b46',8)
for i in range(9):
    x = -.216+i*.035
    y = 1.669 - .045*x
    rod((x,y,-.9),(x+.038,y-.002,-.9),.037+i%2*.002,
        ['ab8159','826145','856443','b79466'][i%4],8)

# No. 13 has lost one fixing. The front faces the camera from -Z.
start = len(verts)
box(0,0,0,.74,.48,.062,oxide)
box(0,0,-.035,.687,.431,.017,'36373a')
for x in (-.298,.298):
    for y in (-.171,.171):
        if x>0 and y<0:
            rod((x,y,-.042),(x,y,-.046),.022,coal,7)
        else:
            rivet(x,y,-.044,.018)
for y in (-.135,0,.135):
    box(-.116,y,-.05,.186,.056,.012,ivory)
box(-.18,0,-.05,.058,.269,.013,ivory)
box(.118,0,-.05,.062,.315,.013,ivory)
box(.172,.104,-.05,.11,.059,.012,ivory,-.521)
box(.117,-.135,-.05,.18,.056,.012,ivory)
for x,y in [(-.188,.103),(.096,-.037),(-.166,-.128),(.132,.086)]:
    chip(x,y,-.058,.037,.016,iron)
tilt = Matrix.Rotation(.119,3,'Z')
for i in range(start,len(verts)):
    verts[i] = tilt @ verts[i] + Vector((0,1.173,-1.255))

# One surviving carbide lamp in its cage and a slack length of rusty chain.
rod((.642,1.319,-1.19),(.642,1.319,-1.376),.213,pit,12,.239)
rod((.642,1.319,-1.37),(.642,1.319,-1.426),.229,oxide,12,.212)
rod((.642,1.319,-1.42),(.642,1.319,-1.437),.18,'e79639',12)
orb(.642,1.319,-1.431,.154,.154,.052,'ffdf93')
for x in (.559,.72):
    path = [(x,1.146,-1.417),(x-.013,1.216,-1.482),
            (x-.031,1.411,-1.494),(x-.044,1.494,-1.417)]
    for a,b in zip(path,path[1:]):
        rod(a,b,.014,pit,6)
for x in (-.91,-.414):
    rod((x,1.46,-1.195),(x,1.46,-1.349),.037,iron,7,.052)
for i in range(11):
    u = i/10
    center = Vector((-.91+.496*u,1.461-1.84*u*(1-u),-1.307))
    tangent = Vector((.496,1.84*(2*u-1),0)).normalized()
    width = Vector((-tangent.y,tangent.x,(-1)**i)).normalized()
    path = [center+.093*cos(j*pi/4)*tangent+.052*sin(j*pi/4)*width for j in range(9)]
    for a,b in zip(path,path[1:]):
        rod(a,b,.019,iron if i%2 else '76402b',5)
finish('Tram')

rod((-1.27,0,0),(1.27,0,0),.094,pit)
for s in (-1,1):
    # Keep the running surface true. The cast spokes and hubs have gone to rust.
    for x,r,c in [(1.027,.391,pit),(1.135,.366,'655958'),(1.204,.326,iron),
                  (1.216,.281,pit),(1.256,.12,oxide),(1.287,.078,bare)]:
        rod(((x-.058)*s,0,0),((x+.035)*s,0,0),r,c,18 if r>.12 else 8)
    for j in range(7):
        a=tau*j/7
        rod((1.256*s,.085*cos(a),.085*sin(a)),(1.256*s,.292*cos(a),.292*sin(a)),
            .037,wear.choice([leather,oxide,'8a5b3e']),6,.026)
finish('Wheelset')

# The surveyor has slumped against a snapped, leaning survey stake.
bone='d9c395'
box(-.14,.72,-.28,.31,1.65,.21,wood,.24)
box(-.2,1.33,-.22,1.22,.28,.12,rust,.23)
for i in range(3):
    box(-.58+i*.13,1.24+i*.03,-.15,.06,.24,.025,ivory,-.28)
box(.14,.37,-.13,.55,.71,.22,leather,-.16)
rod((.12,.21,0),(-.05,.99,0),.063,bone)
for i in range(6):
    y=.47+i*.068
    for s in [-1,1]:
        end=(.07+s*(.19+i*.011),y-.06,.08)
        rod((.06,y,.02),end,.034,bone,7)
        rod(end,(.06+.046*s,y-.085,.19),.027,bone,7)
orb(0,1.064,.065,.222,.242,.212,ivory)
box(.02,.908,.134,.262,.138,.192,bone,-.13)
for s in [-1,1]:
    orb(.012+s*.097,1.053-.018*s,.236,.071,.082,.039,coal)
    orb(.08+.124*s,.321,.024,.151,.111,.147,bone)
    k=(.11+s*.295,.137,.55)
    foot=(.27+s*.38,.085,1.03 if s>0 else 1.19)
    rod((.1+s*.115,.316,.04),k,.058,bone)
    orb(*k,.076,.072,.072,ivory)
    rod(k,foot,.046,ivory)
    rod((k[0]+.047,k[1],k[2]),foot,.022,bone)
    orb(*foot,.116,.103,.21,leather)
    elbow=(.05+s*.36,.27,.142)
    palm=(.18+s*.52,.075,.49)
    rod((.06+s*.245,.785,0),elbow,.063,bone)
    rod(elbow,palm,.039,bone)
    for j in range(4):
        x=palm[0]+j*.036
        rod((x,.08,.49),(x+.05,.062,.632),.018,ivory,6)
orb(.01,.967,.253,.028,.033,.016,coal)
for j in range(6):
    box(-.085+.04*j,.907,.242,.031,.065,.039,ivory)
orb(-.035,1.224,.044,.29,.176,.27,gold)
orb(-.006,1.187,.093,.31,.035,.367,brass)
rod((-.046,1.258,.257),(-.046,1.258,.375),.093,ink)
rod((-.046,1.258,.37),(-.046,1.258,.401),.065,sun)
rod((.258,.69,.174),(.258,.69,.226),.096,gold,7)
box(.77,.049,.71,.47,.064,.61,leather)
box(.77,.086,.71,.421,.028,.55,ivory)
for j in range(6):
    box(.77,.104,.58+j*.05,.27+(j%3)*.041,.009,.014,ink)
box(.615,.112,.695,.032,.007,.62,red)
finish('Inspector')
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", export_yup=True,
                          export_vertex_color="ACTIVE", export_animations=False, export_texcoords=False)
