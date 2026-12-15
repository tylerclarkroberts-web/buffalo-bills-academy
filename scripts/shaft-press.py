"""Rebuild: blender --background --factory-startup --python-exit-code 1 --python scripts/shaft-press.py
County Payroll, below the pyramid. Metres, +Y up, +Z toward the camera.
Door travels straight up. Press stands on its origin and can be detached.
"""
import bpy
from math import pi, tau, cos, sin
from mathutils import Vector, Matrix
from pathlib import Path
from random import Random
from re import finditer

bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[1] / 'client/src/mines/assets/press.glb'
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


def finish(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x, -z, y) for x, y, z in verts], [], polygons)
    mesh.materials.append(paint)
    attr = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
    for point, color in zip(attr.data, colors):
        point.color_srgb = [v / 255 for v in bytes.fromhex(color)] + [1]
    bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))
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


# Cut corners and stepped lips catch the light on the slab edges.
def plate(x,y,z,w,h,d,chamfer,color):
    def rim(a,b,c,dy):
        p = [(-a+c,-b),(a-c,-b),(a,-b+c),(a,b-c),
             (a-c,b),(-a+c,b),(-a,b-c),(-a,-b+c)]
        return [(px,dy,-pz) for px,pz in p]
    bevel = min(h*.23,chamfer*.36)
    solid((x,y,z),[rim(w/2-b,d/2-b,chamfer,v)
          for b,v in [(bevel,0),(0,bevel),(0,h-bevel),(bevel,h)]],color)


# Squared-off die lettering shared by the lintel and the travelling stamp.
glyph = {
    'C':['111','100','100','100','111'], 'O':['111','101','101','101','111'],
    'U':['101','101','101','101','111'], 'N':['10001','11001','10101','10011','10001'],
    'T':['111','010','010','010','010'], 'Y':['101','101','010','010','010'],
    'P':['111','101','111','100','100'], 'A':['111','101','111','101','101'],
    'R':['1110','1010','1110','1010','1001'], 'L':['100','100','100','100','111'],
    'V':['10001','10001','01010','01010','00100'], 'I':['111','010','010','010','111'],
    'D':['1110','1001','1001','1001','1110'], ' ':['0']*5,
    '1':['010','110','010','010','111'], '3':['111','001','111','001','111'],
}


def letters(text,x,y,z,w,h,color):
    dx = w/(sum(len(glyph[ch][0])+1 for ch in text)-1)
    x -= w/2
    for ch in text:
        for i,line in enumerate(glyph[ch]):
            for pixels in finditer('1+',line):
                mid = (pixels.start()+pixels.end())/2
                box(x+mid*dx,y+(.4-i*.2)*h,z,len(pixels[0])*dx,h*.2,.018,color)
        x += (len(line)+1)*dx


def chip(x,y,z,r,shade):
    # Numberless enamel seals set into the shaft sides.
    for c,s,d in [(bronze,1,0),(gold,.8,.025),(shade,.59,.055)]:
        box(x,y,z+d,r*s,r*s,.064,c,pi/4)


# The central pit is open. Only the two landings and the far corridor have
# floors. Leave the stone tops at exactly 0 for the miner's feet.
for near,far,sign in [(.91,5,1),(-4.50,-9.1,-1)]:
    length = abs(far-near)
    center = (near+far)/2
    box(0,-1.61,center,6.91,3.09,length,ink)
    for j in range(5):
        for i in range(-3,4):
            shade = rng.choice([flint,'4a4350','493b47','564754','41394d'])
            box(.91*i,-.113,near+sign*(j+.5)*length/5,.899,.226,length/5-.012,shade)
    for s in (-1,1):
        for x,width,c in [(2.61,.085,brass),(2.41,.31,iron),(2.21,.065,gold),(1.31,.059,bronze)]:
            box(s*x,.004,center,width,.012,length,c)
        for j in range(12):
            z = near+sign*(j+.5)*length/12
            box(2.415*s,.018,z,.169,.017,.169,jade if j%3 else gold,pi/4,'Y')
        for i in range(4):
            x = s*(i+.5)*.799
            box(x,-.422,near+.35*sign,.777,.693,.686,rng.choice([iron,coal,flint]))
            chip(x,-.413,near-sign*.036,.213,pine)
    for y,h,c in [(-.044,.089,gold),(-.131,.073,red),(-.76,.082,bronze)]:
        box(0,y,near+.031*sign,6.25,h,.061,c)
    # Raked edge mosaic and a pair of direction arrows.
    for i in range(-8,9):
        x = i*.324
        box(x,.008,near+sign*.154,.304,.017,.113,bronze)
        box(x,.019,near+sign*.154,.127,.008,.069,red if abs(i)%2 else sea)
    for s in (-1,1):
        for i in range(2):
            a = Vector((s*.45,.017,near+sign*(.81+.22*i)))
            b = Vector((0,.017,a.z-.275))
            c = Vector((0,.017,b.z+.157))
            d = Vector((a.x,.017,a.z+.096))
            verts.extend([a,b,c,d])
            colors.extend([brass,gold,gold,brass])
            polygons.append(tuple(range(len(verts)-4,len(verts)))[::s])

# Broken cavern silhouette behind the dressed inner walls.
for s in (-1,1):
    for i in range(14):
        z = -7.1+i*.887
        height = 6.2+rng.random()*3.2
        column(5.5*s,-3.1,z,1.2,height,[ink,flint],6,.58)
        column(5.5*s,height-3.1,z,.58,rng.uniform(.82,2.99),[coal,stone],6,.072)
    box(s*4.18,1.02,-1.55,1.14,8.63,12.3,coal)
    for j in range(9):
        for i in range(11):
            box(s*3.69,-2.58+j*.918,-6.54+i*1.08+(j%2)*.43,.376+rng.random()*.054,
                .887,1.048,rng.choice([soot,coal,flint,'373043']))
    # Stripes of red stone in the flume walls below the player's route.
    for y,c,h in [(-2.41,wine,.43),(-2.12,brass,.081),(-1.9,bronze,.107),(-.42,bronze,.18),
                  (.032,brass,.096),(1.2,pine,.26),(1.41,brass,.052),(3.49,red,.41),(3.78,gold,.062)]:
        box(3.47*s,y,-1.34,.21,h,11.25,c)
    for i in range(20):
        z = -6.41+.55*i
        box(3.346*s,3.47,z,.061,.209,.209,gold if i%4==0 else bronze,pi/4,'X')
    for i in range(8):
        z = -6.03+1.36*i
        box(3.26*s,-1.29,z,.24,.943,.27,bronze,pi/4,'X')
        box(3.26*s,-1.29,z,.24,.943,.27,bronze,-pi/4,'X')
    # Copper pipes and pressure collars run the length of the vault.
    for y,r in [(1.86,.11),(2.21,.171),(2.58,.067)]:
        rod((3.43*s,y,-6.48),(3.43*s,y,4.03),r,bronze)
        for z in [-5.05,-3.15,-.47,1.57,2.81]:
            rod((3.43*s,y,z),(3.43*s,y,z+.104),1.21*r,brass)
    box(2.86*s,2.82,-6.67,2.98,11,1.15,soot)
    for i in range(6):
        column(s*(2.68+.97*i),-2,-8.2,1.3,rng.uniform(7,10),[coal,stone],7,.45)

box(0,2.96,-10,12,13,1.03,ink)
box(0,6.82,-6.44,7.7,5.4,.86,soot)
finish('Vault')


# Papyrus capitals, fluted columns and six oil cups. The inner edge stays
# outside the bridge. JS places the flames on the rims of the cups.
cups = (.9,-1.8,-4.5)
for s in (-1,1):
    x = 3.47*s
    for z in (*cups,3.6):
        plate(x,-2.94,z,1.04,3.22,.886,.108,[ink,iron,coal,flint])
        for y,h,w,c in [(-.28,.126,1.14,bronze),(-.14,.13,1.22,brass),(.02,.17,1.06,red),
                        (.18,.098,1.17,gold),(.27,.113,1.03,bronze),(3.5,.112,1.09,brass),
                        (3.63,.29,1.21,coal),(3.93,.14,1.29,gold)]:
            plate(x,y,z,w,h,w,.165,c)
        column(x,.36,z,.461,2.59,[pine,ink],12,.4)
        for i in range(7):
            a = -pi/2+pi*i/6
            rod((x-.427*s*cos(a),.415,z+.427*sin(a)),
                (x-.364*s*cos(a),2.948,z+.364*sin(a)),.054,jade if i%2 else brass,6)
        for y,c in [(.415,brass),(.51,gold),(1.18,brass),(1.29,bronze),(2.68,brass),(2.79,gold)]:
            column(x,y,z,.499-.019*y,.069,c,12)
        column(x,2.91,z,.392,.52,[pine,jade],12,.594)
        column(x,3.32,z,.59,.132,bronze,12)
        column(x,3.444,z,.63,.064,gold,12)
        for j in range(5):
            a = -pi/2+j*pi/4
            rod((x-.372*s*cos(a),2.97,z+.372*sin(a)),
                (x-.548*s*cos(a),3.324,z+.548*sin(a)),.02,brass,6,.092)
        if z in cups:
            x1 = 2.99*s
            rod((x,.314,z),(x1,.729,z),.133,bronze,8,.172)
            column(x1,.573,z,.113,.267,[bronze,brass],10,.347)
            for y,r,h,c in [(.594,.192,.063,gold),(.748,.303,.092,red),(.84,.353,.08,gold)]:
                column(x1,y,z,r,h,c,10)

    # The gate runs between paired brass guides. Keep the central opening
    # 2.75m wide and all of the door relief behind the lintel.
    x = 1.844*s
    box(x,1.81,-5.968,.919,3.63,.71,pine)
    for y,h,w,d,c in [(0,.244,1.059,.981,bronze),(.254,.155,1.038,.914,gold),
                      (.413,.171,.982,.825,red),(2.96,.092,.981,.91,gold),
                      (3.07,.215,1.12,.995,jade),(3.234,.169,1.193,1.17,brass)]:
        plate(x+(w-.918)*.5*s,y,-5.978,w,h,d,.091,c)
    for offset,r,c in [(-.348,.064,gold),(-.229,.045,bronze),(.314,.083,brass)]:
        column(x+offset*s,.462,-5.607,r,2.782,c)
    box(x,1.772,-5.581,.32,2.318,.096,black)
    for j in range(5):
        y = .876+j*.437
        if j==2:
            chip(x,y,-5.47,.289,sea)
        else:
            for sign in (-1,1):
                box(x+.06*sign,y,-5.51,.079,.183,.054,gold if j%2 else jade,.68*sign)
    for j in range(11):
        z = -8.7+j*.241
        box(1.309*s,1.88,z,.107,3.78,.135,brass if j%2 else bronze)
        box(1.237*s,1.88,z,.032,3.78,.051,gold)
    box(1.54*s,1.88,-7.68,.46,3.803,3.243,ink)

for y,h,w,z,d,c in [(3.407,.103,4.989,-5.717,.769,gold),(3.59,.274,4.83,-5.666,.566,bronze),
                      (3.821,.421,4.713,-5.633,.642,ink),(4.124,.153,4.91,-5.643,.682,jade),
                      (4.212,.078,5.03,-5.64,.764,gold),(4.375,.209,5.337,-5.621,.811,bronze),
                      (4.53,.105,5.399,-5.619,.824,brass)]:
    box(0,y,z,w,h,d,c)
box(0,3.769,-5.313,4.673,.61,.103,black)
for y in (3.469,4.066):
    box(0,y,-5.24,4.679,.045,.083,gold)
letters('COUNTY PAYROLL',0,3.766,-5.246,3.979,.387,sun)
for i in range(-12,13):
    box(.21*i,4.373,-5.208,.095,.147,.045,red if i%2 else jade)
for s in (-1,1):
    chip(2.166*s,3.76,-5.219,.19,coral)
    for i in range(5):
        x = (1.062+.31*i)*s
        h = 1.96-i*.328
        box(x,4.495+h/2,-5.797,.289,h,.409,pine if i%2 else soot)
        box(x,4.495+h/2,-5.57,.076,h,.057,brass)
        chip(x,h+4.566,-5.481,.142,sea)

# Thirteen hours on the county clock. The long hand is an ink-red needle.
cy = 5.225
for z,r,c in [(-5.842,1.237,ink),(-5.748,1.176,bronze),(-5.632,1.103,gold),
              (-5.52,1.052,jade),(-5.419,.993,black),(-5.327,.966,brass),
              (-5.229,.888,paper),(-5.17,.568,bronze),(-5.133,.533,ivory)]:
    rod((0,cy,z-.163),(0,cy,z),r,c,26)
for i in range(13):
    spoke(i,13,1.127,cy,-5.568,.109,.135,.091,sun)
    if i:
        spoke(i,13,.718,cy,-5.205,.073,.211,.046,ink)
    spoke(i+.5,13,.834,cy,-5.196,.034,.073,.054,bronze)
letters('13',0,cy+.701,-5.18,.349,.235,red)
spoke(0,13,.264,cy,-5.083,.079,.812,.077,red)
spoke(9,13,.259,cy,-5.044,.111,.709,.063,black)
gem(0,cy,-4.999,.164,brass)
gem(0,cy,-4.938,.104,red)
finish('Temple')


# Rising slab. A golden diving beetle holds the red sun between its forelegs.
# Overlapping bands of lacquered flight feathers fan out on either side.
box(0,1.724,-6.087,2.765,3.448,.222,bronze)
box(0,1.707,-5.969,2.678,3.361,.098,black)
box(0,1.82,-5.903,2.469,2.722,.093,pine)
box(0,1.828,-5.835,2.314,2.579,.072,ink)
for y,h,w,c in [(.053,.102,2.762,gold),(.218,.144,2.683,jade),(.377,.093,2.731,brass),
                 (.524,.063,2.552,gold),(3.124,.062,2.541,gold),(3.269,.131,2.722,brass)]:
    box(0,y,-5.827,w,h,.131,c)
for i in range(-6,7):
    box(.189*i,.215,-5.729,.099,.099,.074,gold,pi/4)
for s in (-1,1):
    def mirror(points,z,d,c):
        slab([(s*x,y) for x,y in points][::s],z,d,c)

    box(1.298*s,1.754,-5.827,.066,2.76,.172,gold)
    box(1.186*s,1.828,-5.796,.037,2.579,.082,brass)
    for j in range(8):
        gem(1.29*s,.59+.339*j,-5.713,.046,sun,6)
    # Outer border of wing, five narrow filigree feathers and broad flight.
    mirror([(.143,1.519),(.448,1.36),(1.128,2.105),(1.128,2.705),
           (.581,2.356),(.178,2.251)],-5.747,.089,brass)
    for j in range(5):
        x = .406+j*.145
        y = 1.415+j*.16
        mirror([(.161+j*.045,1.762+j*.036),(x,y),(x+.139,y+.152),
                (.237+j*.046,1.879+j*.04)],-5.681+j*.004,.061,[jade,sea,pine,jade,sea][j])
    mirror([(.156,2.073),(.596,2.071),(1.086,2.371),(1.109,2.631),
           (.601,2.302),(.156,2.249)],-5.629,.048,gold)
    mirror([(.201,2.141),(.617,2.15),(1.072,2.431),(1.072,2.527),
            (.59,2.232),(.201,2.2)],-5.578,.047,red)
    # Hind legs and mandibles.
    path([(s*.164,1.587,-5.674),(.387*s,1.188,-5.674),
          (.569*s,1.046,-5.674),(.507*s,.895,-5.674)],.053,brass)
    path([(.106*s,2.232,-5.661),(.358*s,2.516,-5.661),
          (.279*s,2.835,-5.661)],.057,gold)
    chip(.841*s,1.049,-5.661,.2,sea)
gem(0,2.742,-5.727,.31,gold,16)
gem(0,2.742,-5.609,.251,red,16)
oval(0,1.71,-5.657,.358,.619,.139,[bronze,brass,gold,sun,gold])
for s in (-1,1):
    oval(.123*s,1.676,-5.553,.143,.434,.071,[pine,jade,sea,jade,pine],-.143*s)
oval(0,2.197,-5.59,.276,.211,.103,[bronze,gold,sun,brass,gold])
for s in (-1,1):
    gem(.13*s,2.217,-5.491,.055,ink)
box(0,1.67,-5.484,.039,.675,.035,gold)
for j in range(3):
    box(0,.717+.126*j,-5.702,.685-.164*j,.052,.093,gold)
finish('Door')

# Light-bearing inlays remain stationary while the slab rises.
for s in (-1,1):
    for z in cups:
        column(2.99*s,.896,z,.326,.056,[coral,sun],10,.224)
    for j in range(8):
        box(3.125*s,-1.29,-6.03+1.36*j,.085,.109,.109,hot,pi/4,'X')
    gem(1.844*s,1.75,-5.357,.084,mint,4)
    for i in range(5):
        gem((1.062+.31*i)*s,6.526-i*.328,-5.354,.063,mint,4)
finish('LitLamps')

# Impossible daylight in the payroll office.
for j,c in enumerate((coral,hot,gold,sun,ivory)):
    box(0,1.906,-8.95+j*.081,2.913-.365*j,4.597-.276*j,.081,c)
for s in (-1,1):
    for j in range(6):
        box(s*1.187,1.858,-8.417+.342*j,.038,3.711,.071,sun)
finish('LitBeyond')


# The county's sole remaining rubber stamp. The sole fits inside one tile,
# the plaque is legible head-on and a scarlet X reads from overhead too.
box(0,.039,0,1.44,.078,1.46,black)
for y,h,w,d,c in [
        (.074,.108,1.421,1.438,[red,coral,red,wine]),
        (.176,.154,1.44,1.46,[bronze,gold,sun,brass]),
        (.326,.863,1.28,1.222,[iron,ink,soot,black]),
        (1.163,.059,1.36,1.36,wine),
        (1.222,.172,1.432,1.441,[bronze,brass,gold,sun]),
        (1.381,.049,1.277,1.257,black)]:
    plate(0,y,0,w,h,d,.087,c)
for s in (-1,1):
    for side in (-1,1):
        x,z = .587*s,.523*side
        column(x,.321,z,.099,.88,[brass,gold])
        for y in (.349,1.052):
            column(x,y,z,.122,.105,bronze)
        column(.543*s,1.39,.53*side,.071,.065,gold,6)
    for j in range(4):
        box(s*.653,.75,(j-1.5)*.19,.056,.668,.075,brass)
    box(0,1.44,0,1.43,.021,.172,coral,s*pi/4,'Y')
    box(0,.74,.611*s,1.079,.826,.066,brass)
    box(0,.74,.648*s,1.02,.777,.043,black)
    box(0,.873,.681,.978,.125,.02,coral,s*.503)
    # Dark enamel in the two eye sockets.
    rod((s*.113,.861,.706),(s*.113,.861,.73),.075,black,8,.062)
# Ivory skull, nose and teeth.
slab([(-.11,.716),(.11,.716),(.214,.836),(.214,.981),
      (.129,1.055),(-.129,1.055),(-.214,.981),(-.214,.836)],.705,.029,ivory)
slab([(-.04,.77),(.04,.77),(0,.836)],.723,.011,black)
for i in range(-1,2):
    box(i*.087,.694,.713,.067,.092,.019,ivory)
letters('VOID',0,.487,.694,.811,.202,coral)

# Telescoping collars, black-enamel grip and a mushroom-shaped red cap.
for y,r,h,top,c in [
        (1.454,.53,.116,.481,[bronze,gold]),
        (1.57,.454,.163,.306,[brass,sun]),
        (1.733,.346,.079,.346,ink),
        (1.812,.352,.113,.326,[gold,brass]),
        (1.925,.31,.168,.177,[bronze,brass]),
        (2.093,.172,.589,.161,[gold,sun]),
        (2.682,.21,.168,.336,[bronze,gold]),
        (2.85,.39,.095,.414,brass),
        (2.945,.415,.171,.444,[wine,coral]),
        (3.116,.458,.183,.371,[red,coral]),
        (3.299,.375,.049,.336,gold),
        (3.348,.316,.019,.306,ink)]:
    column(0,y,0,r,h,c,12,top)
for j in range(4):
    column(0,2.177+.132*j,0,.182,.053,ink,12)
for s in (-1,1):
    box(0,3.377,0,.496,.021,.103,coral,s*pi/4,'Y')
finish('Press')

bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,
                          export_vertex_color='ACTIVE',export_animations=False,export_texcoords=False)
