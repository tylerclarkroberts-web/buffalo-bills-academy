"""Rebuild: blender --background --factory-startup --python-exit-code 1 --python scripts/shaft-ritual.py
Metres in game coordinates (+Y up, +Z toward camera). Pivot positions are in
stage coordinates for scenery and figure coordinates for each miner.
"""
import bpy
from math import pi, tau, cos, sin
from mathutils import Vector, Matrix
from pathlib import Path
from random import Random

bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[1] / 'client/src/mines/assets/ritual.glb'
out.parent.mkdir(parents=True, exist_ok=True)
rng = Random(1994)
paint = bpy.data.materials.new('Pyrite and enamel')
paint.use_backface_culling = False
paint.diffuse_color = (1, 1, 1, 1)
paint.roughness = .78
ink, soot, coal, flint, stone, slate = '171327', '211e32', '2d293e', '3b374d', '50495c', '766775'
black, iron, bronze, brass, gold, sun = '100e1a', '47333b', '764126', 'b26c32', 'eba936', 'ffe29c'
bone, ivory, paper = 'd6af81', 'ffedc5', 'f6d69a'
wine, red, coral, hot = '652136', 'ae2927', 'e44729', 'ff9729'
jade, pine, sea, mint = '278f81', '154453', '36b8b1', '93f8df'
verts, polygons, colors = [], [], []
objects, pivots = {}, {}


def finish(name, pivot=(0, 0, 0), parent=None, at=None):
    def coord(v):
        x, y, z = v
        return x, -z, y
    pivot = Vector(pivot)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([coord(v-pivot) for v in verts], [], polygons)
    mesh.materials.append(paint)
    attr = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
    for point, color in zip(attr.data, colors):
        point.color_srgb = [v / 255 for v in bytes.fromhex(color)] + [1]
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if parent:
        obj.parent = objects[parent]
    obj.location = coord(Vector(at) if at else pivot-pivots.get(parent, Vector((0, 0, 0))))
    objects[name], pivots[name] = obj, pivot
    print(name, sum(len(p)-2 for p in polygons), 'triangles')
    verts.clear()
    colors.clear()
    polygons.clear()


def solid(center, rings, color, turn=None):
    # CCW sections, in order along the extrusion. Paint follows each ring.
    base = len(verts)
    n = len(rings[0])
    for i, row in enumerate(rings):
        start = len(verts)
        for v in row:
            verts.append(Vector(center) + (turn @ Vector(v) if turn else Vector(v)))
            colors.append(color[i] if isinstance(color, list) else color)
        if i:
            for j in range(n):
                k = (j+1) % n
                polygons.append((start-n+j, start-n+k, start+k, start+j))
    polygons.extend([tuple(reversed(range(base, base+n))), tuple(range(start, start+n))])


def slab(outline, z, depth, color):
    solid((0, 0, z), [[(x, y, v) for x, y in outline] for v in (-depth/2, depth/2)], color)


def box(x, y, z, w, h, d, color, angle=0, axis='Z'):
    solid((x,y,z), [[(a*w/2, b*h/2, q*d/2) for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]]
                    for q in (-1,1)], color, Matrix.Rotation(angle,3,axis))


def rod(a, b, r, color, n=8, r2=None):
    vec = Vector(b)-Vector(a)
    turn = Vector((0,0,1)).rotation_difference(vec.normalized()).to_matrix()
    solid(a, [[(k*cos(tau*i/n), k*sin(tau*i/n), z) for i in range(n)]
              for k,z in [(r,0), (r if r2 is None else r2,vec.length)]], color, turn)


def path(points, radius, color, n=6):
    for p,q in zip(points,points[1:]):
        rod(p,q,radius,color,n)


def column(x,y,z,r,h,color,n=8,top=None):
    rod((x,y,z),(x,y+h,z),r,color,n,top)


def oval(x, y, z, w, h, d, color, angle=0, n=9):
    solid((x,y,z), [[(w*k*cos(tau*i/n), h*t, -d*k*sin(tau*i/n)) for i in range(n)]
          for t,k in [(-.95,.31),(-.52,.85),(.15,1),(.72,.7),(.965,.26)]],
          color, Matrix.Rotation(angle,3,'Z'))


def gem(x,y,z,r,color,n=8):
    rod((x,y,z-.012),(x,y,z+.36*r),r,color,n,.67*r)


def spoke(i,n,r,y,z,w,h,d,c):
    a = tau*i/n
    box(sin(a)*r, y+cos(a)*r, z, w,h,d,c,-a)


def loop(x,y,z,r,thick,color,n=16,ratio=1,depth=False):
    # Faceted chain links and seals, swept in a vertical plane.
    start = len(verts)
    for j in range(n):
        for k in range(4):
            a = tau*j/n
            dr = r + cos(k*pi/2)*thick
            dx,dy,dz = dr*cos(a),dr*sin(a)*ratio,sin(k*pi/2)*thick
            verts.append(Vector((x+dz,y+dy,z-dx) if depth else (x+dx,y+dy,z+dz)))
            colors.append(color)
    for j in range(n):
        i,l = start+4*j,start+4*((j+1)%n)
        for k in range(4):
            m = (k+1)%4
            polygons.append((i+k,l+k,l+m,i+m))


def digits(number,x,y,z,h,c):
    strokes = [(0,.5,.59,.11),(.26,.25,.11,.5),(.26,-.25,.11,.5),(0,-.5,.59,.11),
               (-.26,-.25,.11,.5),(-.26,.25,.11,.5),(0,0,.59,.11)]
    for j,digit in enumerate(number):
        cx=x+(j-(len(number)-1)/2)*h*.8
        for i in {'1':'12','3':'01236','9':'012356','4':'1256'}[digit]:
            a,b,w,l = strokes[int(i)]
            box(cx+a*h,y+b*h,z,w*h,l*h,.012,c)


# Basalt masonry follows the furnace rim. Flatten the centre capstone so
# each of the visitor's claws can actually contact the same upper edge.
def wedge(i,n,inner,outer,low,high,c, gap=.004):
    def point(q, radius, height):
        a = tau*(i+q)/n
        z = 3.6-radius*cos(a)
        if radius == 3.6 and abs(sin(a)) < .17 and cos(a) > 0:
            z = 0
        return radius*sin(a),height,z
    solid((0,0,0), [[point(q,r,h) for q,r in [(gap,inner),(1-gap,inner),(1-gap,outer),(gap,outer)]]
                    for h in [low,high]], c)


for i in range(40):
    wedge(i,40,3.6,4.8,-.29,0,[iron,rng.choice([stone,flint,'62515a','544453'])])
    wedge(i,40,3.6,4.8,-.36,-.29,bronze)
    wedge(i,40,4.8,5,-.29,-.006,brass)
    wedge(i,40,5,8,-.31,-.02,[coal,rng.choice([flint,coal,stone])])
    wedge(i,40,8,16,-.33,-.032,[ink,rng.choice([flint,coal])])
    wedge(i,40,3.82,15.98,-.45,-.25,soot,0)
    for r in [3.78,4.63]:
        wedge(i,40,r,r+.044,0,.006,brass)
    a = tau*(i+.5)/40
    x,z = 4.21*sin(a), 3.6-4.21*cos(a)
    box(x,.004,z,.275,.009,.275,bronze,pi/4-a,'Y')
    box(x,.011,z,.17,.008,.17,gold if i%4==0 else brass,pi/4-a,'Y')
    for j in range(5):
        wedge(i+.5*(j%2),40,3.6+rng.random()*.12,4.2,-1.38-j,-.35-j,
              [rng.choice([red,bronze,iron]),rng.choice([coal,ink,iron])])
    wedge(i,40,3.97,4.5,-5.18,-.33,red,0)
    if i%4==0:
        for y in [-1.35,-3.35]:
            wedge(i,40,3.56,3.84,y,y+.15,brass)
column(0,-5.3,3.6,4.4,.28,red,40)

# Chiselled dais, a processional staircase and the ladder of brass runners.
for j in range(9):
    w = 10.8-.96*j
    back,front = -9+j*.26,-2.7-j*.4
    y = j*.56
    # Recess the clock and its two votive lamps into the masonry.
    if j < 8:
        gap = 2.18 if j < 4 else 1.48
        spans = [(-w/2,-gap), (gap,w/2)]
    else:
        spans = [(-w/2,w/2)]
    for left,right in spans:
        span,x = right-left,(right+left)/2
        box(x,y+.265,(back+front)/2,span,.57,front-back,ink)
        count = max(1,round(span/.89))
        for k in range(count):
            tx = left+(k+.5)*span/count
            box(tx,y+.24,front,span/count-.024,.48,.16,[ink,rng.choice([flint,stone,coal])])
            if (j+k)%2:
                box(tx,y+.23,front+.082,.23,.23,.02,bronze,pi/4)
                box(tx,y+.23,front+.097,.14,.14,.02,brass,pi/4)
            for m in [-1,1]:
                box(tx+m*(span/count*.5-.064),y+.39,front+.086,.039,.043,.031,brass)
        box(x,y+.517,front,span+.08,.103,.23,bronze)
        box(x,y+.541,front+.113,span+.08,.033,.024,brass)
box(0,.671,-6.791,2.72,1.399,4.571,flint)
for i in range(11):
    y,z = .122*i,-2.54-.177*i
    box(0,y+.06,z,2.23,.143,.341,flint)
    box(0,y+.092,z+.17,2.25,.055,.046,brass)
    box(0,y+.137,z,.87,.025,.34,wine if i%2 else '822337')
    for s in [-1,1]:
        box(s*.44,y+.147,z,.043,.012,.34,brass)
for s in [-1,1]:
    for i in range(10):
        x,y,z = 1.101*s, .122*i,-2.54-.177*i
        box(x,y+.083,z,.144,.27,.202,bronze)
        box(x,y+.221,z,.158,.016,.218,gold)
    for j in range(2):
        x,z=s*(1.37+.43*j),-5.17
        column(x,0,z,.184,3.481-j*.57,brass)
        for y in [1.21,2.66,2.87]:
            column(x,y-j*.57,z,.22,.095,bronze)

# A shallow landing on either side of the aisle. The keeper remains
# here after he has worked the lock and come back down the steps.
for s in (-1,1):
    box(1.548*s,.162,-2.936,.882,.354,1.073,flint)
    box(1.548*s,.349,-2.936,.896,.048,1.111,brass)
    box(1.548*s,.378,-2.936,.875,.023,1.093,coal)

# The old clock holds a pair of elevator doors shut. Their tracks run
# behind the pillars. A real descending passage lies beyond the seal.
for s in (-1,1):
    box(1.52*s,2.86,-6.857,.661,3.19,2.537,ink)
    box(1.575*s,2.99,-5.14,.778,3.36,.437,soot)
    for x,w,c in [(1.221,.103,gold),(1.396,.21,pine),(1.596,.123,brass)]:
        box(x*s,2.91,-4.939,w,2.87,.249,c)
    for j in range(8):
        box(1.402*s,1.628+.348*j,-4.797,.136,.136,.035,gold if j%2 else jade,pi/4)
    for j in range(5):
        z = -5.847-.567*j
        box(1.113*s,2.82,z,.181,3.32,.24,brass)
        box(1.111*s,2.819,z,.224,2.912,.192,pine)
        box(0,4.22,z,2.276,.272,.267,bronze)
        box(0,1.373,z,2.23,.027,.113,gold)
box(0,4.432,-5.423,3.71,.514,.671,ink)
for y,w,h,c in [(4.227,3.729,.092,brass),(4.532,3.866,.104,jade),(4.632,3.987,.08,gold)]:
    box(0,y,-5.031,w,h,.17,c)
box(0,4.42,-4.912,1.699,.448,.185,brass)
box(0,4.42,-4.798,1.59,.381,.053,black)
digits('1994',-.032,4.416,-4.752,.253,sun)

# Brass runners extend up into the housing above the lintel.
for s in (-1,1):
    box(1.312*s,5.706,-4.969,.142,4.295,.256,bronze)
    box(1.312*s,5.706,-4.805,.059,4.295,.093,brass)
    for j in range(12):
        box(1.312*s,4.456+j*.306,-4.739,.095,.073,.077,gold)
box(0,6.535,-5.317,2.913,3.41,.322,ink)
box(0,7.98,-4.949,3.009,.214,.376,brass)

# Temple bents, numbered lift cages and their rusted suspension chains.
for s in [-1,1]:
    for i in range(3):
        x,z = (5.1+i*1.2)*s,-2.1+3.52*i
        for j in range(8):
            col = rng.choice([coal,flint,stone])
            column(x,j*.82,z,.61,.806,[ink,col],8,.58)
            column(x,j*.82+.66,z,.627,.108,bronze if j%2 else flint)
        for y in [0,5.82,6.12,6.55]:
            column(x,y,z,.85,.21,[bronze,brass],8,.75)
        for u in [-1,1]:
            rod((x+u*.29,.47,z+.55),(x+u*.29,6.06,z+.55),.047,brass,6)
        if i==0:
            for j in range(20):
                loop(x-s*.98,7.26-.232*j,z,.087,.026,brass if j%4==0 else iron,8,1.63,j%2)
            box(x-s*.98,2.44,z,.52,.62,.17,brass)
            box(x-s*.98,2.44,z+.083,.43,.54,.08,red)
            digits('13',x-s*1.02,2.44,z+.147,.28,paper)
    for j in range(3):
        x,z = s*(2.1+j*.34),-5.6
        column(x,1.8,z,.119,2.62-j*.47,bronze)
        for k in range(4):
            column(x,4.36-j*.47-k*.16,z,.17,.091,brass,10,.156)
    # Hanging fabric panels with double point hems.
    x=s*3.47
    rod((x-.67,5.11,-3.84),(x+.67,5.11,-3.84),.064,brass)
    slab([(x-.46,5.13),(x-.46,2.23),(x,1.75),(x+.46,2.23),(x+.46,5.13)],-3.8,.055,wine)
    for k in [-1,1]:
        box(x+.389*k,3.62,-3.76,.045,2.94,.022,brass)
        box(x+.19*k,1.98,-3.76,.047,.57,.022,gold,-k*.785)
        box(x+.14*k,3.52,-3.756,.168,.62,.038,brass,-k*.37)
    gem(x,3.88,-3.744,.116,gold)
    for y in [2.57,2.71,2.85]:
        box(x,y,-3.753,.54,.06,.035,brass)
    for z,y in [(-3.79,5.67),(-5.78,6.69)]:
        path([(s*(.54+.46*i),y+(.5 if z<-5 else .94)*((i-5)/5)**2,z) for i in range(12)],.027,iron)
box(0,6.75,-2.1,12,.36,.39,coal)
box(0,6.58,-2.1,12,.061,.42,brass)
finish('Temple')
# Gilded counterweights are on the door leaves themselves.
for side,s in [('Left',-1),('Right',1)]:
    box(.613*s,2.804,-5.389,1.226,2.866,.251,coal)
    box(.628*s,2.831,-5.252,1.143,2.669,.055,pine)
    for x in [.083,.264,.997,1.173]:
        box(x*s,2.844,-5.203,.063,2.779,.091,brass)
    for j in range(7):
        y = 1.566+.403*j
        box(.639*s,y,-5.199,.728,.369,.091,ink)
        for k in (-1,1):
            box((.648+.154*k)*s,y,-5.138,.398,.075,.036,gold,-k*s*.59)
        box(.146*s,y,-5.118,.123,.123,.073,coral,pi/4)
    finish('Gate'+side)

# The clock is a physical lock. Bolts retract from their sockets before the
# clock rises as a single assembly and the two doors can slide apart.
for side,s in [('Left',-1),('Right',1)]:
    for y in [2.58,3.42]:
        box(1.215*s,y,-4.684,.689,.118,.12,iron)
        box(1.215*s,y,-4.612,.689,.066,.024,gold)
        box(1.498*s,y,-4.674,.094,.153,.135,bronze)
    finish('Bolt'+side)

# Through the gate the rails lead down the old service tunnel. Only the
# cage lamps and the marks on the track catch light as far as the bend.
box(0,1.211,-16.67,2.61,.31,15.96,stone)
box(0,4.38,-15.42,2.66,.38,19.06,ink)
box(0,2.91,-24.46,2.81,3.29,.44,black)
for s in (-1,1):
    box(1.277*s,2.791,-16.25,.22,3.73,16.64,soot)
    box(.519*s,1.463,-14.51,.073,.163,19.46,iron)
    box(.519*s,1.562,-14.51,.102,.045,19.46,slate)
for j in range(37):
    box(0,1.436,-5.21-.52*j,1.465,.094,.196,bronze if j%2 else iron)
for j in range(9):
    z = -8.98 - 1.81*j
    for s in (-1,1):
        box(1.007*s,2.721,z,.177,2.81,.183,bronze)
        box(.864*s,3.76,z,.14,.888,.161,brass,-s*.731)
        box(1.008*s,1.612,z,.279,.415,.229,iron)
    box(0,4.029,z,2.182,.209,.19,flint)
    box(0,3.869,z,.681,.122,.342,iron)
    for s in (-1,1):
        # Uneven blasted stone behind the timber shoring.
        for row in range(4):
            r = .282+.127*sin(j*9+row*4+s*11)
            column(s*1.297,1.366+.754*row,z+.906,r,.81,[iron,flint if row%2 else ink],5,.337)
        path([(s*.876,3.49-.21*sin(k*pi/6),z+1.81*k/6) for k in range(7)],.024,black,5)
        for h in [1.956,3.304]:
            box(.976*s,h,z,.216,.106,.238,slate)
finish('Haulage')
for j in range(11):
    z = -6.4 - j*1.757
    if j%2 == 0:
        box(0,3.777,z,.47,.105,.199,'ffca73')
    for s in (-1,1):
        box(.519*s,1.583,z,.039,.017,1.449,'bf8662')
        box(.976*s,2.886,z,.059,.21,.103,'ef773d')
        box(.981*s,1.722,z,.066,.075,.137,'f7b960')
finish('LitTunnel')

# The entire lock is hauled up past the 1994 lintel, out of the way.
for r,z,c in [(1.215,-5.141,ink),(1.17,-5.099,brass),(1.099,-5.068,bronze),(1.068,-5,soot)]:
    rod((0,3,-5.23),(0,3,z),r,c,52)
for i in range(52):
    spoke(i,52,1.134,3,-5.04,.088,.138 if i%4 else .222,.127,brass if i%4 else gold)
    spoke(i,52,.894,3,-4.90,.032 if i%4 else .077,.105 if i%4 else .27,.067,iron if i%4 else ink)
loop(0,3,-4.92,1.045,.052,gold,52)
loop(0,3,-4.944,.676,.015,bronze,40)
gem(0,3,-4.69,.132,gold)
digits('1',-.19,3.43,-4.929,.29,red)
digits('3',.152,3.43,-4.929,.29,red)
finish('Dial',(0,3,-4.78))
box(0,3.28,-4.789,.065,1.32,.054,red,-.1)
box(-.24,3.063,-4.756,.78,.119,.052,ink,-.25)
finish('Hands',(0,3,-4.78),'Dial')
rod((0,3,-5.03),(0,3,-4.964),1.057,'ffcc73',52)
finish('LitDial',(0,3,-4.78),'Dial')

# Braziers align with the animated tongues of flame in ritualScene.js.
for s in [-1,1]:
    for x,y,z in [(s*3,1,-.7),(s*1.7,2,-4)]:
        column(x,-.09,z,.46,.42,coal,8,.31)
        column(x,.06,z,.436,.097,brass,8,.436)
        column(x,.23,z,.26,y-.49,[ink,flint],8,.207)
        for h,r in [(y-.51,.29),(y-.385,.26)]:
            column(x,h,z,r,.071,brass)
        column(x,y-.31,z,.145,.31,[bronze,brass],10,.43)
        column(x,y-.09,z,.427,.083,iron,10,.454)
        for i in range(10):
            a = tau*i/10
            rod((x+.407*sin(a),y-.14,z+.407*cos(a)),
                (x+.46*sin(a),y+.18,z+.46*cos(a)),.062,brass,5,.009)
finish('Braziers')
for s in [-1,1]:
    for x,y,z in [(s*3,1,-.7),(s*1.7,2,-4)]:
        column(x,y-.064,z,.39,.074,'ffb036',10)
        for j in range(14):
            a=tau*j/14
            gem(x+.32*sin(a),y+.03,z+.32*cos(a),.079,rng.choice([coral,hot,sun]),5)
for i in range(40):
    for j in range(3):
        a=tau*(i+.5)/40
        r=3.562
        x,z=r*sin(a),3.6-r*cos(a)
        h=-.73-j*1.6-rng.random()*.9
        rod((x,h,z),(x+sin(a+1.1)*.061,h-.074-rng.random()*.22,z-cos(a+1.1)*.061),.023,coral,4,.002)
finish('LitCoal')
for i in range(52):
    a = tau*i/52
    r = rng.uniform(10.7,13.1)
    x,z = r*sin(a),2-r*cos(a)
    # Leave the camera side open for the long portrait dolly.
    if cos(a) < -.35:
        continue
    # Keep stray basalt out of the corridor behind the open seal.
    if abs(x) < 4 and z < 0:
        z -= 21.9
    column(x,-1,z,2.6,14,[rng.choice([flint,bronze,iron]),soot],6,2.11)
    column(x,11,z,1.7,-rng.uniform(3,8),[soot,coal],6,.11)
    column(x*.87,-1,z*.87,1.71,rng.uniform(1.1,4.88),[iron,stone],5,.25)
column(0,10,-7,10,1,ink,16)
finish('Cavern')

def robe(y, x, z, w, d, color, folds=12):
    def hem(width,depth,h):
        return [(x+width*sin(pi*i/folds)*(1 if i%2 else .93),h,
                 z+depth*cos(pi*i/folds)*(1 if i%2 else .93)) for i in range(2*folds)]
    solid((0,0,0),[hem(w[i],d[i],h) for i,h in enumerate(y)],color)


# The mine visitor still supplies his own head and hands. The mantle covers
# his coat and keeps the two sleeves free to conduct the curse independently.
night, velvet, hem, veil = '080b1b','201a34','574168','342945'
robe([.092,.184,.229,.97,1.396,1.747,1.853],0,0,
     [.538,.519,.511,.416,.388,.416,.182],[.46,.44,.44,.334,.284,.239,.151],
     [night,hem,velvet,night,velvet,veil,night])
for s in (-1,1):
    # High scalloped collar and embroidery.
    slab([(x*s,y) for x,y in [(0,1.533),(.382,1.773),(.463,2.167),(.083,1.922)]][::s],
         -.042,.226,[night,hem])
    path([(.115*s,1.872,.086),(.45*s,2.15,.086),(.353*s,1.786,.086)],.016,brass)
    path([(.277*s,1.765,.185),(.08*s,1.48,.288),(.096*s,.919,.342),(.168*s,.192,.439)],
         .019,brass)
    for j in range(3):
        box(.155*s,1.388-.121*j,.321,.017,.107,.019,hem,s*.546)
    oval(.306*s,1.718,0,.191,.149,.241,[velvet,hem,velvet,night,veil],-.174*s,8)
    for j in range(3):
        path([(s*.282,1.763-j*.038,.133),(s*.153,1.597-j*.038,.25),
              (0,1.518-j*.038,.301)],.008,brass,5)
for r,z,c in [(.141,.292,night),(.119,.323,brass),(.091,.356,pine)]:
    gem(0,1.51,z,r,c,4)
finish('Follower',at=(0,.54,-2.96))

for s,side in [(-1,'Left'),(1,'Right')]:
    a,b,c = (.267*s,1.737,0),(.528*s,1.397,.059),(.716*s,1.574,.336)
    rod(a,b,.162,[veil,night],8,.132)
    oval(*b,.149,.15,.15,velvet,n=7)
    rod(b,c,.129,[night,veil],8,.184)
    for t,r,col in [(.71,.175,hem),(.823,.181,brass),(.931,.188,gold)]:
        v = Vector(b).lerp(Vector(c),t)
        rod(v,v.lerp(Vector(c),.026/(1-t)),r,col,8)
    gem(.6*s,1.489,.374,.042,brass)
    finish('Sleeve'+side,a,'Follower')

# Two wrapped work suits from the old shift. The third tether is carried
# by the tunnel's existing Heeshee rig, which is attached at runtime.
def miner_arm(s,raised,coat,trim):
    a = (.302*s,1.404,0)
    b = (.437*s,1.111,-.027)
    c = (.412*s,1.051,.269) if raised else (.466*s,.832,.119)
    rod(a,b,.154,[coat,trim],8,.108)
    oval(*a,.156,.14,.172,[trim,coat,coat,coat,trim],n=7)
    oval(*b,.121,.123,.123,trim,n=7)
    rod(b,c,.109,[trim,coat],8,.131)
    for t,r,col in [(.488,.124,bronze),(.58,.126,gold),(.749,.135,iron)]:
        rod(Vector(b).lerp(Vector(c),t),Vector(b).lerp(Vector(c),t+.1),r,col)
    palm = Vector(c)+Vector((-.039*s,.008,.067) if raised else (.0,-.05,.025))
    oval(*palm,.093,.129,.107,[iron,bronze,brass,bronze,iron],n=7)
    for k in range(4):
        v = palm+Vector(((k-1.5)*.043,0,.067))
        u = v+Vector((-.03*s,.099 if raised else -.091,.033))
        rod(v,u,.026,bronze,5,.023)
        rod(u,u+Vector((-.009*s,.042 if raised else -.023,-.039)),.023,iron,5,.014)
    oval(*(palm+Vector((-.079*s,.025,.057))),.043,.072,.053,brass,n=6)


def work_suit(s,linen,coat,trim):
    # A pair of strapped scrap-leather sandals. His mate has to have his
    # pressure boots made to order, down to the five separate brass toe caps.
    for side in (-1,1):
        x = side*(.167 if linen else .238)
        if linen:
            box(x,.038,.034,.265,.061,.443,iron)
            oval(x,.112,.064,.125,.082,.216,[bronze,bronze,brass,bronze,iron],n=8)
            column(x,.106,.017,.098,.224,bronze)
            for y in [.205,.26]:
                column(x,y,.017,.106,.032,iron)
            for z in [.076,.158]:
                box(x,.155,z,.258,.064,.058,iron)
                gem(x,.166,z+.032,.028,brass)
            rod((x,.292,0),(x*.89,.863,0),.14,[trim,coat],8,.17)
            column(x,.312,0,.142,.052,coat)
        else:
            oval(x,.167,.054,.225,.159,.359,[ink,bronze,brass,bronze,ink],n=9)
            oval(x,.07,.135,.235,.07,.373,[black,iron,ink,iron,black],n=8)
            column(x,.16,0,.154,.36,[iron,black],8,.135)
            column(x,.31,0,.166,.085,brass)
            for toe in range(5):
                r = .059-.005*toe
                v = x+side*(toe*.087-.174)
                z = .407-.013*toe
                oval(v,.134,z,r,.081,.139,[iron,bronze,brass,gold,brass],n=6)
                gem(v,.152,z+.122,.019,iron,6)

    if linen:
        robe([.626,.663,.749,.946,1.205,1.432,1.543],0,0,
             [.368,.391,.383,.308,.358,.402,.187],[.303,.31,.293,.257,.268,.24,.169],
             [trim,coat,coat,trim,coat,coat,trim])
        for k in (-1,1):
            # Open collar, crossed lapels and a trailing shawl.
            slab([(x*k,y) for x,y in [(.022,1.338),(.27,1.506),(.126,1.559)]][::k],
                 .257,.04,[trim,ivory])
            box(k*.205,1.267,.244,.107,.423,.067,trim,-k*.17)
            path([(.114*k,1.478,.245),(.057*k,1.404,.292),(.089*k,1.241,.272)],.018,bronze)
        box(.232,1.145,.283,.114,.534,.049,coat,.069)
        for y in [.957,.91]:
            box(.241,y,.312,.114,.019,.012,pine,.069)
        oval(0,1.518,-.014,.356,.116,.257,[trim,coat,ivory,coat,trim],-.06,n=10)
    else:
        robe([.358,.412,.478,.891,1.085,1.406,1.561],0,0,
             [.43,.453,.416,.329,.317,.405,.158],[.318,.333,.319,.226,.235,.241,.165],
             [ink,black,ink,coal,black,ink,trim])
        for k in (-1,1):
            outline = [(.158,.41),(.425,.407),(.294,1.016),(.382,1.417),
                       (.21,1.516),(.047,1.158),(.127,.93)]
            slab([(x*k,y) for x,y in outline][::k],.127,.297,[wine,coat])
            path([(k*.408,.424,.285),(k*.166,.444,.318),(k*.128,.946,.299),
                  (k*.069,1.144,.296),(k*.277,1.5,.265)],.023,gold)
            for j in range(3):
                gem((.22+.022*j)*k,.719-.084*j,.286,.028,brass,4)
            # Boiler gauge epaulettes and a pair of coiled pressure lines.
            oval(k*.308,1.483,0,.152,.087,.204,[wine,red,coral,red,ink],n=7)
            path([(k*.221,1.516,.195),(k*.284,1.419,.255),
                  (k*.262,1.235,.296),(k*.186,1.157,.311)],.028,bronze)

    robe([.923,1.018],0,0,[.366,.351],[.328,.322],[black,iron],8)
    box(0,.976,.323,.183,.109,.048,brass)
    box(0,.974,.352,.114,.056,.023,ink)
    for k in range(2):
        x = -s*(.163+.107*k)
        box(x,.954,.271,.101,.198,.099,bronze,-.06+s*k*.16)
        box(x,.999,.325,.101,.068,.033,brass)
        gem(x,.99,.347,.021,iron)
    # Brass ward socket. Its centre is the thread attachment in ritualCast.
    for r,z,c in [(.135,.276,ink),(.114,.296,brass),(.091,.322,black)]:
        gem(0,1.353,z,r,c,4)


def miner(name,pos,linen,s):
    coat,trim = ('f3eace','bab7a7') if linen else ('c73437','621528')
    work_suit(s,linen,coat,trim)
    miner_arm(-s,False,coat,trim)
    finish(name,at=pos)
    miner_arm(s,True,coat,trim)
    finish(name+'Arm',(.303*s,1.404,0),name)

    # Hollow hoods, brass mine goggles and a wrapped cap over each lamp harness.
    oval(0,1.819,.022,.273,.299,.233,[coal,ink,black,soot,black],n=10)
    for k in (-1,1):
        box(k*.248,1.812,.039,.082,.255,.218,trim if linen else coal)
        gem(k*.247,1.814,.153,.058,brass)
        for z,r,c in [(.222,.123,iron),(.259,.107,gold),(.277,.092,black)]:
            gem(k*.116,1.862,z,r,c,10)
    if linen:
        # A soot-black beard clumped into blunt tufts beneath his goggles.
        for j in range(-3,4):
            oval(j*.052,1.658+.031*abs(j),.208-.008*abs(j),
                 .067,.159-.023*abs(j),.063,[ink,black,ink,black,coal],-.09*j,n=6)
        box(0,1.784,.277,.076,.046,.041,bronze)
        for k in (-1,1):
            box(k*.239,1.715,-.07,.126,.601,.176,coat,.11*k)
    else:
        # Square breathing grille, with an extra pair of screw-in dust filters.
        box(0,1.699,.23,.224,.139,.092,iron)
        for j in range(-2,3):
            box(.037*j,1.705,.282,.018,.094,.015,brass)
        for k in (-1,1):
            gem(k*.175,1.709,.211,.082,bronze)
            gem(k*.175,1.709,.253,.056,coal)
            gem(k*.175,1.709,.278,.027,brass,6)

    warp,weft = (coat,trim) if linen else ('282434','11131f')
    oval(0,2.031,-.003,.305,.174,.278,[weft,warp,weft,warp,weft],n=12)
    for i in range(3):
        oval(0,1.991+.072*i,.031,.348-i*.024,.102,.296-i*.018,
             [weft,warp,warp,weft,warp],(-1)**i*.115,12)
    # Asymmetrical clip and insulated lead on the hard hat.
    path([(.301*s,1.853,.04),(.313*s,1.977,.12),(.223*s,2.043,.284),(.071*s,2.043,.337)],.021,bronze)
    box(0,2.04,.32,.193,.202,.079,iron)
    for z,r,c in [(.339,.105,black),(.381,.092,brass),(.414,.077,ink)]:
        gem(0,2.042,z,r,c,10)
    finish(name+'Head',(0,1.553,.021),name)

    gem(0,2.042,.444,.065,sun,10)
    for k in (-1,1):
        box(k*.113,1.857,.323,.111,.039,.026,sea,-k*.13)
        box(k*.113,1.857,.337,.054,.066,.019,mint,-k*.13)
        box(k*.113,1.857,.349,.023,.049,.014,ivory)
    finish('Lit'+name,(0,1.553,.021),name+'Head')


miner('Osama',(-2.12,.026,-1.98),True,1)
miner('Jafar',(0,.027,-1.23),False,-1)

bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,
                          export_vertex_color='ACTIVE',export_animations=False,export_texcoords=False)
