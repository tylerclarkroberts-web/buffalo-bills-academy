"""Rebuild: blender --background --factory-startup --python-exit-code 1 --python scripts/shaft-ritual.py
Metres in game coordinates (+Y up, +Z toward camera). Pivot positions are in
stage coordinates for scenery and figure coordinates for each official.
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
    if j < 6:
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
box(0,1.998,-6.1,4.39,4,1,soot)
box(0,.902,-5.152,2.39,1.821,1.296,flint)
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

# A buried punch clock with the thirteen-hour workday.
for r,z,c in [(1.35,-5.65,ink),(1.24,-5.35,brass),(1.18,-5.18,bronze),(1.1,-5,soot)]:
    rod((0,3,-6.85),(0,3,z),r,c,52)
for i in range(52):
    spoke(i,52,1.34,3,-5.51,.11,.25 if i%4 else .46,.25,brass if i%4 else gold)
    spoke(i,52,.894,3,-4.90,.032 if i%4 else .077,.105 if i%4 else .27,.067,iron if i%4 else ink)
loop(0,3,-4.92,1.045,.052,gold,52)
loop(0,3,-4.944,.676,.015,bronze,40)
gem(0,3,-4.69,.132,gold)
digits('1',-.19,3.43,-4.929,.29,red)
digits('3',.152,3.43,-4.929,.29,red)
box(0,1.54,-4.44,2.09,.567,.17,brass)
box(0,1.54,-4.337,1.99,.46,.053,soot)
digits('1994',-.034,1.54,-4.285,.31,gold)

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
box(0,3.28,-4.789,.065,1.32,.054,red,-.1)
box(-.24,3.063,-4.756,.78,.119,.052,ink,-.25)
finish('Hands',(0,3,-4.78))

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
rod((0,3,-5.03),(0,3,-4.964),1.057,'ffcc73',52)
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
    column(x,-1,z,2.6,14,[rng.choice([flint,bronze,iron]),soot],6,2.11)
    column(x,11,z,1.7,-rng.uniform(3,8),[soot,coal],6,.11)
    column(x*.87,-1,z*.87,1.71,rng.uniform(1.1,4.88),[iron,stone],5,.25)
column(0,10,-7,10,1,ink,16)
finish('Cavern')

# The Auditor: a green locust with folded hind legs, a chased brass gorget,
# grooved forewings, an overgrown lamp crown and a spring-loaded date stamp.
def robe(y, x, z, w, d, color, folds=12):
    def hem(width,depth,h):
        return [(x+width*sin(pi*i/folds)*(1 if i%2 else .93),h,
                 z+depth*cos(pi*i/folds)*(1 if i%2 else .93)) for i in range(2*folds)]
    solid((0,0,0),[hem(w[i],d[i],h) for i,h in enumerate(y)],color)


def arm(points,c):
    a,b,d = points
    rod(a,b,.123,[c,ink],8,.079)
    oval(*b,.094,.103,.097,bronze,n=7)
    rod(b,d,.086,[c,flint],7,.071)
    cuff = Vector(d).lerp(Vector(b),.26)
    rod(cuff,d,.112,[bronze,gold],8,.136)
    oval(*d,.094,.086,.097,pine,n=7)


for s in [-1,1]:
    oval(s*.247,.102,.106,.153,.114,.28,ink,.076*s)
    for j in range(3):
        rod((s*(.126+j*.103),.113,.257),(s*(.138+j*.117),.026,.451),
            .052,brass,6,.01)
    knee = (s*.56,1.127,-.176)
    rod((s*.18,.66,-.08),knee,.167,[pine,jade],7,.114)
    rod(knee,(s*.44,.206,-.219),.075,[jade,pine],7,.045)
    rod((s*.44,.206,-.219),(s*.36,.039,-.06),.059,bronze,6,.024)
    oval(*knee,.128,.129,.116,brass)
    for j in range(5):
        rod((s*(.45+j*.021),.351+j*.147,-.202),(s*(.58+j*.02),.259+j*.147,-.221),
            .037,brass,5,.004)
    oval(s*.282,1.048,-.254,.23,.871,.134,pine,-s*.24)
    for j in range(3):
        rod((s*(.33+.052*j),1.66,-.212),(s*(.116+.054*j),.31,-.142),.018,jade,5)
robe([.17,.226,.277,.817,1.126,1.481,1.697],0,0,
     [.45,.445,.436,.338,.29,.472,.237],[.346,.351,.356,.281,.26,.344,.236],
     [bronze,gold,wine,'972637','4b1632',red,wine])
slab([(-.12,1.23),(-.17,.306),(0,.19),(.17,.306),(.12,1.23)],.35,.034,pine)
for i in range(7):
    box(0,.336+i*.102,.374,.24 if not i%3 else .152,.033,.016,brass if i%2 else gold)
for s in [-1,1]:
    # Mantle with a row of gilded scutes at each shoulder.
    for j in range(3):
        oval(s*(.405+.059*j),1.568-j*.076,.007,.192,.139,.274,
             [gold,brass,bronze][j],-.37*s)
        gem(s*(.44+.052*j),1.579-j*.071,.251,.058,[sun,gold,brass][j])
    arm([(s*.32,1.218,0),(s*.466,.877,.176),(s*.184,.985,.389)],pine)
    for j in range(3):
        rod((s*.17,.95+j*.035,.413),(s*.061,.996+j*.035,.473),.028,jade,5,.009)
    for j in range(4):
        rod((s*.406,1.555-j*.079,.202),(0,1.397-j*.094,.385),.047,
            [gold,bronze,sea,brass][j],7)
gem(0,1.212,.451,.172,gold,4)
gem(0,1.212,.514,.111,red,4)
gem(-.015,1.245,.558,.026,sun,4)
arm([(-.417,1.517,0),(-.603,1.023,.207),(-.78,1.381,.394)],jade)
column(-.813,.024,.408,.047,2.116,brass)
for y in [.026,.197,1.199,1.245,1.481,2.06]:
    column(-.813,y,.408,.065,.073,gold)
for i in range(3):
    oval(-.783,1.322+.055*i,.424,.097,.039,.072,jade,n=6)
loop(-.813,2.273,.413,.176,.034,gold,13)
gem(-.813,2.273,.429,.085,coral,4)
rod((-.81,2.47,.414),(-.81,2.729,.413),.077,gold,5,.004)
finish('Auditor',at=(-2,-.029,-1.7))

arm([(.414,1.515,.012),(.613,1.226,.211),(.673,1.339,.562)],jade)
column(.679,1.193,.651,.061,.321,iron)
oval(.679,1.515,.651,.114,.095,.114,red)
box(.679,1.186,.651,.369,.129,.27,bronze)
box(.679,1.231,.651,.306,.075,.255,gold)
box(.679,1.114,.651,.363,.033,.267,red)
for j in range(3):
    rod((.626,1.306+j*.053,.61),(.751,1.306+j*.053,.672),.038,jade,6,.029)
    rod((.751,1.306+j*.053,.672),(.673,1.306+j*.053,.746),.032,sea,6,.009)
finish('Stamp',(.414,1.515,.012),'Auditor')

oval(0,1.993,.074,.362,.405,.312,jade,n=12)
oval(0,1.881,.233,.239,.269,.189,'31836d',n=9)
for s in [-1,1]:
    # Green compound eyes under a hard sloping brow.
    oval(s*.217,2.039,.293,.168,.223,.123,pine,-s*.352)
    oval(s*.224,2.042,.337,.142,.184,.11,'eaa123',-s*.352)
    oval(s*.213,2.023,.421,.047,.104,.037,black,-s*.202)
    oval(s*.226-.021,2.081,.452,.018,.028,.012,ivory,n=6)
    rod((s*.061,2.115,.417),(s*.39,2.271,.302),.042,brass,6,.081)
    rod((s*.078,2.139,.428),(s*.399,2.298,.322),.018,sun,5,.034)
    # Brass-gilt mandibles remain divided at the chin.
    rod((s*.174,1.875,.348),(s*.115,1.747,.449),.089,pine,7,.056)
    rod((s*.115,1.747,.449),(s*.028,1.716,.472),.056,brass,7,.008)
    rod((s*.228,1.85,.281),(s*.267,1.712,.352),.035,mint,5,.017)
    path([(s*.108,2.245,.136),(s*.323,2.545,.164),(s*.567,2.707,.177),
          (s*.681,2.679,.228)],.023,ink)
    oval(s*.681,2.679,.228,.036,.047,.038,gold)
    for j in range(3):
        box(s*(.341+j*.048),2.127-j*.159,.046,.113,.202,.164,bronze if j%2 else brass,s*.207)
        gem(s*(.341+j*.048),2.127-j*.159,.14,.047,gold)
column(0,2.194,.048,.364,.144,bronze,12,.417)
column(0,2.213,.048,.39,.038,gold,12,.403)
for j in range(13):
    a=tau*j/13
    x,z=.36*sin(a),.05+.36*cos(a)
    h=.435 if j==0 else .31 if j%3 else .19
    rod((x,2.292,z),(x*1.34,2.292+h,z*1.074),.093,[brass,sun],5,.014)
    gem(x,2.294,z+.03,.039,red if j%2 else sea,5)
gem(0,2.247,.424,.091,gold,4)
gem(0,2.247,.46,.062,sea,4)
finish('LocustHead',(0,1.735,.06),'Auditor')

# The Witness. Velvet hood, a bib of pale scales, moth antennae and a
# pin-feed scroll. The lower arms are folded inside the stole.
robe([.043,.106,.139,.239,.942,1.456,1.635],0,0,
     [.47,.471,.481,.453,.33,.43,.258],[.368,.373,.381,.346,.261,.332,.22],
     [ink,brass,sea,'203962',pine,'35294f',ink])
for s in [-1,1]:
    path([(s*.304,.138,.315),(s*.274,.542,.279),(s*.199,1.05,.22),
          (s*.37,1.469,.231)],.036,gold,5)
    for i in range(3):
        gem(s*.21,.237+.118*i,.321,.049,mint,4)
    for j in range(4):
        oval(s*(.064+.107*j),1.449+.047*j,.277-.036*j,.125,.177,.103,
             [bone,paper,bone,ivory][j],-s*.329,n=7)
gem(0,1.396,.369,.141,bronze)
gem(0,1.396,.409,.102,sea)
gem(0,1.423,.449,.032,ivory)
finish('Witness',at=(2,-.063,-1.7))

for s in [-1,1]:
    arm([(s*.363,1.435,.02),(s*.536,.986,.164),(s*.393,1.077,.43)],pine)
    for j in range(3):
        rod((s*.414,.989+j*.056,.454),(s*.296,.987+j*.056,.533),.031,
            bone if j%2 else paper,6,.014)
box(0,.946,.456,.63,.637,.026,paper)
for y in [.632,1.25]:
    rod((-.406,y,.452),(.406,y,.452),.046,brass)
    rod((-.331,y,.452),(.331,y,.452),.079,ivory,10)
for i in range(6):
    box(-.103,.762+.069*i,.476,.215+(i%3)*.063,.018,.008,bronze)
    box(.194,.762+.069*i,.476,.073,.018,.008,red)
gem(.147,.731,.484,.085,red,9)
gem(.147,.731,.511,.057,wine,8)
finish('Scroll',(0,1.395,.068),'Witness')

oval(0,1.952,-.036,.477,.489,.417,'372651',n=12)
oval(0,1.938,.173,.421,.437,.296,ink,n=12)
oval(0,1.932,.241,.337,.347,.298,'7d6d82',n=12)
loop(0,1.969,.316,.393,.037,brass,14,1.047)
loop(0,1.965,.34,.356,.023,sea,14,1.037)
for s in [-1,1]:
    oval(s*.159,1.966,.457,.128,.15,.091,black,s*.165)
    oval(s*.158,1.966,.498,.102,.127,.069,'13384b',s*.165)
    oval(s*.155,1.967,.537,.076,.101,.046,black,s*.165)
    oval(s*.154-.031,2.018,.588,.024,.031,.013,mint,n=7)
    oval(s*.154+.03,1.932,.584,.012,.015,.013,paper,n=6)
    # Pale feather combs reach high over the hood.
    path([(s*.174,2.248,.341),(s*.338,2.497,.292),(s*.548,2.663,.17)],.028,bone)
    for j in range(9):
        t=j/8
        pt=(s*(.214+.032*j),2.319+.041*j,.319-.017*j)
        rod(pt,(pt[0]+s*(.097+.095*sin(pi*t)),pt[1]-.053,pt[2]),.035,bone,5,.004)
        rod(pt,(pt[0]-s*.068,pt[1]+.144-.073*t,pt[2]),.032,paper,5,.003)
    for j in range(5):
        oval(s*(.084+.071*j),1.644+.026*j,.307,.071,.119,.113,bone if j%2 else paper,.4*s,n=6)
    gem(s*.357,1.776,.317,.049,gold)
    gem(s*.357,1.667,.319,.067,sea,4)
loop(0,1.775,.521,.061,.018,bone,9)
gem(0,2.346,.266,.11,gold,4)
gem(0,2.346,.321,.068,sea,4)
finish('MothHead',(0,1.62,.03),'Witness')

for s,name in [(-1,'WingL'),(1,'WingR')]:
    # Wings hinge just behind the shoulder. Two distinct eye spots per side.
    for top in [True,False]:
        if top:
            boundary=[(.16,1.452),(.534,1.209),(1.029,1.318),(1.234,1.644),
                      (1.293,2.008),(1.182,2.118),(.822,2.029),(.51,1.824)]
            cx,cy=.866,1.685
        else:
            boundary=[(.194,1.315),(.383,.91),(.683,.384),(.77,.634),
                      (.962,.725),(1.041,1.029),(.928,1.372),(.523,1.442)]
            cx,cy=.693,.969
        for j,(scale,c) in enumerate([(1,ink),(.926,bone),(.897,pine),(.694,'275070')]):
            points=[(s*(cx+(x-cx)*scale),cy+(y-cy)*scale) for x,y in boundary]
            slab(points[::s],-.23+j*.026,.039,c)
        for j,(x,y) in enumerate(boundary[2:-1]):
            path([(s*.212,1.422,-.121),(s*(.25+.4*x),1.214+.127*y,-.115),
                  (s*(.28*cx+.72*x),.28*cy+.72*y,-.118)],.015,jade,4)
            gem(s*(.182*cx+.818*x),.182*cy+.818*y,-.132,.034,paper,6)
        for j,(r,c) in enumerate([(.217,ink),(.175,brass),(.129,hot),(.101,soot),(.048,mint)]):
            gem(s*cx,cy,-.112+j*.027,r*(1 if top else .84),c,10)
    finish(name,(s*.166,1.39,-.212),'Witness')

bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,
                          export_vertex_color='ACTIVE',export_animations=False,export_texcoords=False)
