"""Original El Halo cast and street furniture. Blender 4.5, from the repo root:
blender --background --factory-startup --python-exit-code 1 --python scripts/el-halo-cast.py

Metres, Y up, faces -Z. Each object is one indexed mesh in bind space.
The alpha byte stores detail (bit 7), primary joint (4..6) and paint (0..3).
Paint 8..13 selects the lower limb from the object's hinge table and dye
0..5. Paint 15 marks eyes. On El Toro the low bits select wheel 1..4
(front left, front right, rear left, rear right) or the fixed chassis (0).
Keep these in sync with cast.js. RGB includes baked contact shading.
"""
from math import pi, tau, sin, cos, sqrt
from pathlib import Path

import json
import struct

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

OUT = Path(__file__).resolve().parents[1] / 'client/src/mines/elhalo/assets/canyon.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
paint = bpy.data.materials.new('Pintura')
ink = (.019, .009, .024)
jet = (.055, .026, .04)
gold = (1, .49, .038)
lemon = (1, .84, .25)
scarlet = (.84, .029, .046)
ivory = (.97, .89, .69)
white = (1, .99, .94)
silver = (.7, .78, .83)
leather = (.22, .073, .03)
aqua = (.016, .64, .58)
blue = (.048, .18, .44)
pink = (.99, .056, .25)
leaf = (.052, .29, .13)


def tint(col, scale):
    base = (1, 1, 1, col) if type(col) == int else col
    return tuple(x * scale for x in base[:3]) + base[3:]


class Model:
    def __init__(self, name):
        self.name = name
        self.points, self.faces, self.colors = [], [], []
        self.pivots, self.hinges = [], []
        self.wheel = 0
        self.joint(0, 0, 0)

    def joint(self, x, y, z):
        self.distal = False
        self.bone = len(self.pivots)
        self.pivots.append((x, y, z))
        assert self.bone < 8

    def hinge(self, x, y, z):
        # Keep primary joint IDs stable for animation and for cape/hand sockets.
        self.hinges.extend((self.bone, x, y, z))
        self.distal = True

    def vertices(self, points, col, fine):
        start = len(self.points)
        r, g, b, *dye = tint(col, 1)
        flags = (128 if fine else 0) + self.bone * 16 + (dye[0] if dye else 0)
        # Dye slots 8..13 encode the lower segment of a hinged limb.
        if self.distal:
            assert flags & 15 < 6
            flags |= 8
        if self.wheel:
            flags = self.wheel
        self.points.extend(points)
        self.colors.extend([(r, g, b, flags / 255)] * len(points))
        return list(range(start, len(self.points)))

    def loft(self, rings, col, fine=False, caps=True):
        last = None
        for ring in rings:
            row = self.vertices(ring, col, fine)
            if last:
                for j in range(len(row)):
                    self.faces.append([last[j-1], row[j-1], row[j], last[j]])
            elif caps:
                self.faces.append(row)
            last = row
        if caps:
            self.faces.append(row[::-1])

    def lathe(self, x, z, profile, col, n=10, fine=False, pleats=0):
        rings = []
        for y, w, d in profile:
            ring = []
            for i in range(n):
                a = i * tau / n
                k = 1 - pleats * (i % 2)
                ring.append((x + sin(a)*w*k, y, z - cos(a)*d*k))
            rings.append(ring)
        self.loft(rings, col, fine)

    def oval(self, x, y, z, w, h, d, col, n=7, fine=False):
        self.lathe(x, z, [(y+h*t, w*r, d*r) for t, r in
                          [(-.94, .35), (-.32, 1), (.38, .97), (.95, .34)]], col, n, fine)

    def rod(self, p, q, r, end, col, n=6, fine=False):
        axis = (Vector(q) - Vector(p)).normalized()
        u = axis.cross(Vector((0, 1, 0) if abs(axis.y) < .9 else (1, 0, 0))).normalized()
        v = u.cross(axis)
        basis = [u*cos(tau*i/n) + v*sin(tau*i/n) for i in range(n)]
        self.loft([[Vector(c) + t*max(.001, radius) for t in basis]
                   for c, radius in [(p, r), (q, end)]], col, fine)

    def panel(self, points, col, fine=False):
        # Decorative appliqué facing the camera. Allow mirrored patterns.
        row = self.vertices(points, col, fine)
        area = sum(points[i-1][0]*p[1] - points[i-1][1]*p[0] for i, p in enumerate(points))
        self.faces.append(row if area < 0 else row[::-1])

    def patch(self, z, xy, col, fine=False):
        self.panel([(x, y, z) for x, y in xy], col, fine)

    def star(self, x, y, z, r, col, n=5, fine=False):
        for i in range(n):
            a = tau*i/n
            pts = [(x + r*k*sin(a+t), y+r*k*cos(a+t)) for k, t in
                   [(.44, -pi/n), (1, 0), (.44, pi/n)]]
            self.patch(z, [(x, y), *pts], col, fine)

    def box(self, x, y, z, w, h, d, col, fine=False):
        self.loft([[(x+i*w/2, y+t*h/2, z+j*d/2) for i, j in
                    [(-1, -1), (1, -1), (1, 1), (-1, 1)]] for t in (-1, 1)], col, fine)

    def finish(self, flat=False):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([(x, -z, y) for x, y, z in self.points], [], self.faces, shade_flat=flat)
        assert not mesh.validate(), self.name
        mesh.update()
        tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], self.faces)
        rays = []
        for i in range(36):
            t = (i+.5)/18-1
            r = sqrt(1-t*t)
            rays.append(Vector((cos(2.4*i)*r, sin(2.4*i)*r, t)))
        attr = mesh.color_attributes.new('Pigment', 'FLOAT_COLOR', 'POINT')
        for v, (r, g, b, a) in zip(mesh.vertices, self.colors):
            occlusion = 0
            for ray in rays:
                k = v.normal.dot(ray)
                if k > .1:
                    dist = tree.ray_cast(v.co + .0015*v.normal, ray, .115)[3]
                    if dist is not None:
                        occlusion += k*(1-dist/.115)
            light = (.94+.06*v.normal.z) * (1-min(.47, occlusion*.083))
            attr.data[v.index].color = (light*r, light*g, light*b, a)
        obj = bpy.data.objects.new(self.name, mesh)
        obj['pivots'] = [float(k) for p in self.pivots for k in p]
        if self.hinges:
            obj['hinges'] = [float(k) for k in self.hinges]
        mesh.materials.append(paint)
        bpy.context.collection.objects.link(obj)
        mesh.calc_loop_triangles()
        print(self.name, len(mesh.loop_triangles), 'triangles')


def boots(m, cloth, boot, accent, width=.145, top=.9, studs=False):
    for s in (-1, 1):
        x = s*width
        m.joint(x, top, 0)
        m.lathe(x, 0, [(.41,.085,.088),(.57,.096,.104),(.78,.128,.123),
                       (top+.07,.125,.132)], cloth, 8)
        m.hinge(x,.445,0)
        m.lathe(x, -.01, [(.09,.103,.115),(.25,.09,.088),(.46,.114,.12),(.519,.068,.07)], boot, 8)
        m.lathe(x, 0, [(.41,.116,.126),(.47,.12,.13)], accent, 8)
        m.lathe(x, -.052, [(.012,.114,.18),(.074,.12,.19),(.15,.102,.166)], boot, 8)
        m.lathe(x, -.052, [(0,.114,.18),(.042,.12,.19)], jet, 8, True)
        m.patch(-.129, [(x-.065,.436),(x,.337),(x+.065,.436)], accent, True)
        m.distal=False
        if studs:
            for i in range(4):
                m.oval(x+s*.093,.53+i*.089,-.065,.022,.026,.025,silver,4,True)


def arms(m, sleeve, glove, band, width=.37, y=1.5, muscles=False):
    for s in (-1, 1):
        x = s*width
        m.joint(x, y, 0)
        m.lathe(x, 0, [(y-.363,.072,.076),(y-.33,.095,.098),(y-.25,.086,.087),
                       (y-.115,.117,.119),(y+.017,.12,.119),(y+.087,.062,.084)], sleeve, 8)
        if muscles:
            m.oval(x, y-.15,-.064,.103,.139,.081,sleeve,6,True)
            m.lathe(x, 0, [(y-.24,.102,.105),(y-.208,.106,.11)],band,8,True)
        m.hinge(x,y-.324,0)
        m.lathe(x,0,[(y-.51,.076,.076),(y-.33,.087,.089),(y-.288,.059,.058)],glove,6)
        m.lathe(x, 0, [(y-.47,.09,.09),(y-.37,.104,.106)], band, 8)
        m.lathe(x, 0, [(y-.422,.101,.102),(y-.401,.105,.107)], gold, 8, True)
        m.oval(x,y-.53,-.026,.097,.112,.108,glove,7)
        m.oval(x-s*.062,y-.505,-.097,.051,.064,.052,glove,5,True)


def wrestler(eagle=False):
    m = Model('volador' if eagle else 'luchador')
    skin, mask, trim, tights = 1, 2, 3, 4
    m.lathe(0, 0, [(.86,.228,.136),(1.12,.204,.146),(1.4,.33,.18),
                   (1.51,.348,.16),(1.59,.157,.135),(1.7,.128,.124)],skin,12)
    for s in (-1, 1):
        m.oval(.146*s,1.43,-.122,.16,.117,.091,skin,8)
        for y in [1.18,1.285]:
            m.oval(.078*s,y,-.142,.081,.071,.034,tint(skin,.92),6,True)
    m.lathe(0,0,[(.829,.241,.159),(.94,.26,.167),(1.025,.226,.171)],tights,10)
    m.lathe(0,0,[(.932,.267,.18),(1.08,.233,.172)],jet,12)
    m.lathe(0,0,[(.951,.268,.183),(1.057,.249,.187)],gold,12)
    for r, z, c in [(.127,-.185,lemon),(.1,-.197,jet)]:
        m.rod((0,1.01,z+.03),(0,1.01,z),r,r,c,8)
    m.star(0,1.01,-.199,.086,gold)
    for s in (-1,1):
        m.oval(.19*s,1.013,-.134,.025,.026,.027,lemon,5,True)
    # Swept mask, lightning around the eyes, a very serious underbite.
    m.lathe(0,0,[(1.6,.112,.138),(1.68,.179,.184),(1.83,.225,.218),
                  (1.95,.202,.194),(2.033,.108,.115),(2.04,.05,.064)],mask,12)
    m.patch(-.223,[(0,1.785),(-.054,1.916),(0,1.996),(.054,1.916)],gold)
    m.star(0,1.925,-.225,.037,lemon,4,True)
    for s in (-1,1):
        def cheek(pts, z, col):
            m.panel([(s*x,y,z+.37*x) for x,y in pts],col)
        cheek([(.006,1.84),(.18,1.97),(.161,1.88),(.231,1.913),
               (.155,1.8),(.096,1.715),(.025,1.771)],-.25,trim if not eagle else gold)
        cheek([(.024,1.817),(.169,1.89),(.136,1.784),(.053,1.782)],-.257,ink)
        cheek([(.042,1.814),(.145,1.86),(.118,1.805),(.064,1.798)],-.26,white)
        cheek([(.073,1.828),(.105,1.842),(.101,1.8),(.076,1.801)],-.263,ink)
        if eagle:
            for i in range(3):
                m.rod((s*.16,1.85+i*.037,.02),(s*(.38-.051*i),1.99+.089*i,.1),
                      .07,.005,white if i!=1 else gold,5)
        else:
            m.rod((s*.16,1.899,.02),(s*.317,2.034,.076),.072,.003,trim,6)
    if eagle:
        m.rod((0,1.8,-.194),(0,1.69,-.33),.078,.007,gold,6)
    else:
        m.patch(-.204,[(-.103,1.746),(.103,1.746),(.063,1.648),(-.063,1.648)],trim)
        m.patch(-.207,[(-.082,1.733),(.082,1.733),(.058,1.68),(-.058,1.68)],ink)
        m.patch(-.21,[(-.074,1.726),(.074,1.726),(.05,1.702),(-.051,1.702)],white)
        m.lathe(0,.05,[(1.94,.045,.157),(2.1,.024,.122),(2.136,.013,.058)],trim,6)
    boots(m,tights,gold if eagle else white,mask)
    arms(m,skin,mask,trim,.391,1.485,True)
    # Separate cape pivot, pleated cloth, a deep sawtooth hem on the flying one.
    m.joint(0,1.551,.144)
    for i in range(8):
        u = (i-4)*.25
        low = .69 + .12*u*u + (.12 if eagle else .025)*(i%2)
        def hem(t):
            return (t*(.45 if eagle else .375),low,.404+.055*cos(t*4*pi))
        x,y,z=hem(u)
        t=u+.25
        a,b,c=hem(t)
        col=scarlet if eagle else trim
        m.loft([[(x,y,z),(a,b,c),(a,b,c+.018),(x,y,z+.018)],
                    [(x,y+.05,z),(a,b+.05,c),(a,b+.05,c+.018),(x,y+.05,z+.018)]],gold)
        m.loft([[(x,y+.05,z),(a,b+.05,c),(a,b+.05,c+.018),(x,y+.05,z+.018)],
                    [(u*.31,1.56,.117),(t*.31,1.56,.117),(t*.31,1.56,.151),(u*.31,1.56,.151)]],
                   tint(col,.74 if i%2 else 1))
    m.finish()


wrestler()
wrestler(True)



def face(m, skin, hair, h=1.8, scale=1, moustache=False, smile=False):
    m.oval(0,h,0,.207*scale,.227*scale,.196*scale,skin,10)
    for s in (-1,1):
        m.oval(s*.196*scale,h,0,.044*scale,.061*scale,.048*scale,skin,5,True)
        def line(pts, depth, col):
            m.panel([(s*x*scale,h+y*scale,(depth+x*.29)*scale) for x,y in pts],col)
        line([(.025,.056),(.136,.059),(.112,-.001),(.043,-.004)],-.222,white)
        line([(.053,.055),(.093,.057),(.092,.006),(.057,.003)],-.225,ink)
        line([(.019,.063),(.139,.107),(.149,.085),(.021,.041)],-.226,hair)
        if moustache:
            line([(0,-.054),(.062,-.047),(.126,-.072),(.165,-.039),
                  (.131,-.121),(.079,-.124),(0,-.089)],-.24,hair)
    m.oval(0,h-.012*scale,-.195*scale,.04*scale,.05*scale,.046*scale,tint(skin,.83),6)
    if smile:
        m.panel([(x*scale,h+y*scale,-.197*scale) for x,y in
                 [(-.08,-.062),(0,-.077),(.081,-.062),(.029,-.111),(-.035,-.11)]],scarlet)


def charro(m, farmer):
    r = .49 if farmer else .629
    straw = (.91,.573,.16)
    hat = straw if farmer else 2
    edging = leather if farmer else gold
    m.lathe(0,0,[(1.971,.178,.165),(2.012,r*.92,r*.92),(2.08,r,r),
                 (2.1,r*.99,r*.99),(2.036,r*.84,r*.84),(2.024,.2,.2)],hat,18)
    m.lathe(0,0,[(2.066,.991*r,.991*r),(2.09,r+.004,r+.004)],edging,18)
    m.lathe(0,0,[(2,.253,.237),(2.164,.195,.184),
                 (2.238 if farmer else 2.33,.147,.144)],hat,10)
    m.lathe(0,0,[(2.04,.248,.23),(2.101,.231,.213)],3,10)
    for i in range(16):
        a=i*tau/16
        m.rod((r*.89*sin(a),2.01,r*.89*cos(a)),(r*.953*sin(a+.043),2.04,r*.953*cos(a+.043)),
              .014,.012,ivory,4,True)


def townsman(name):
    m=Model(name)
    farmer=name=='granjero'
    priest=name=='padre'
    suit=2
    m.lathe(0,0,[(.853,.244,.15),(1.16,.212,.139),(1.466,.29,.177),
                 (1.548,.268,.153),(1.597,.129,.123),(1.7,.103,.104)],suit,10)
    face(m,1,jet,moustache=not priest)
    if not priest:
        charro(m,farmer)
    if farmer:
        for y in [1.22,1.34,1.46]:
            m.lathe(0,0,[(y,.296,.183),(y+.028,.296,.183)],tint(2,.45),10,True)
        m.lathe(0,0,[(.85,.254,.171),(1.153,.26,.174)],blue)
        m.patch(-.194,[(-.198,1.09),(.198,1.09),(.18,1.39),(-.18,1.39)],blue)
        m.patch(-.197,[(-.093,1.32),(.093,1.32),(.084,1.204),(0,1.175),(-.084,1.204)],tint(blue,1.45))
        for s in (-1,1):
            m.rod((s*.14,1.357,-.181),(s*.187,1.568,-.078),.042,.035,blue,5)
            m.oval(s*.144,1.366,-.2,.032,.033,.021,gold,5,True)
    elif priest:
        m.lathe(0,0,[(.23,.412,.31),(.36,.389,.305),(.94,.314,.227),(1.38,.263,.18)],2,16,False,.12)
        m.lathe(0,0,[(.275,.416,.32),(.334,.405,.317)],gold,16,False,.12)
        m.lathe(0,0,[(1.57,.162,.15),(1.66,.136,.121)],white,10)
        m.lathe(0,.017,[(1.912,.214,.21),(1.986,.193,.204),(2.012,.116,.148)],leather)
        for s in (-1,1):
            m.panel([(s*.06,1.58,-.179),(s*.169,1.57,-.166),
                     (s*.236,.46,-.277),(s*.126,.421,-.295)],gold)
            m.star(s*.163,.672,-.29,.056,scarlet,4)
        n=14
        for i in range(n):
            def halo(j):
                return (.227*sin(j*tau/n),2.17,.215*cos(j*tau/n))
            m.rod(halo(i),halo(i+1),.023,.023,lemon,4)
    else:
        m.lathe(0,0,[(1,.237,.17),(1.077,.236,.16)],3)
        m.patch(-.18,[(-.149,1.565),(0,1.217),(.149,1.565)],ivory)
        for s in (-1,1):
            m.patch(-.192,[(0,1.198),(s*.197,1.517),(s*.134,1.566)],gold)
            m.patch(-.21,[(0,1.527),(s*.144,1.594),(s*.118,1.464)],3)
            for i in range(4):
                y=1.135+.074*i
                m.star(s*(.075+.032*i),y,-.18,.032,silver,4,True)
        m.oval(0,1.533,-.219,.048,.047,.032,3,5)
    boots(m,blue if farmer else suit,leather if farmer else jet,leather if farmer else gold,studs=name=='mariachi')
    arms(m,suit,1,ivory if farmer else gold,.353)
    if priest:
        m.bone=3
        m.rod((-.349,.98,0),(-.349,.586,0),.012,.012,silver,4)
        m.lathe(-.349,0,[(.349,.04,.04),(.46,.136,.136),(.528,.124,.124),(.621,.026,.026)],gold,8)
        m.lathe(-.349,0,[(.459,.14,.14),(.512,.14,.14)],scarlet,8,True)
    elif farmer:
        m.rod((.353,.962,.35),(.353,.962,-1.15),.024,.024,leather,5)
        m.box(.353,.962,-1.15,.24,.035,.045,silver)
        for x in (.248,.353,.458):
            m.rod((x,.962,-1.15),(x,.962,-1.4),.019,.002,silver,4)
    else:
        m.rod((.353,.993,.198),(.353,.993,-.451),.029,.031,gold)
        m.rod((.353,.993,-.361),(.353,.993,-.585),.03,.142,gold,10)
        m.rod((.353,.993,-.584),(.353,.993,-.592),.112,.118,leather,10)
        m.rod((.353,.904,-.119),(.353,.904,-.38),.019,.019,gold)
        for z in (-.135,-.215,-.295):
            m.rod((.353,.89,z),(.353,1.075,z),.018,.016,lemon,5,True)
    m.finish()


def dona():
    m=Model('gordo')
    # Scalloped skirt and woven huipil, open pleats at the feet.
    for i,(y,w,c) in enumerate([(.097,1.102,4),(.433,.978,3),(.758,.854,2)]):
        m.lathe(0,0,[(y,w,.83*w),(y+.104,w*.99,.82*w),(y+.416,w-.192,.69*w)],c,24,False,.079)
        m.lathe(0,0,[(y,w+.007,.84*w),(y+.058,w+.007,.844*w)],ivory if i==0 else gold,24,False,.079)
        for j in range(12):
            a=tau*j/12
            m.rod((w*.99*sin(a),y+.107,w*.822*cos(a)),
                  ((w-.064)*sin(a),y+.232,w*.785*cos(a)),.042,.012,3 if i!=1 else gold,4,True)
    m.lathe(0,0,[(.971,.774,.601),(1.299,.697,.531),(1.587,.788,.551),
                 (1.763,.624,.426),(1.894,.276,.211)],2,16)
    m.lathe(0,0,[(1.703,.832,.48),(1.823,.712,.416),(1.894,.268,.234)],5,16)
    for s in (-1,1):
        for j in range(3):
            x=s*(.101+j*.199)
            y=1.442+.142*(j%2)
            z=-.566+.42*x*x
            m.star(x,y,z,.115,[scarlet,ivory,gold][j],7)
            m.oval(x,y,z-.009,.036,.036,.018,lemon,5,True)
            m.panel([(x,y-.043,z),(x+s*.079,y-.15,z),(x,y-.129,z)],leaf)
        for j in range(9):
            x=s*(.311+.025*(j%2)+j*.028)
            m.oval(x,2.182-j*.132,.17+j*.05,.101,.13,.098,jet,6)
        for sign in (-1,1):
            m.patch(.491,[(s*.533,1.127),(s*.535+sign*.142,1.204),(s*.54+sign*.109,1.041)],pink)
            m.rod((s*.54,1.126,.543),(s*.55+sign*.103,.89,.57),.039,.019,scarlet,4)
        m.rod((s*.261,1.926,.167),(s*.335,1.94,.134),.047,.051,gold,6,True)
    face(m,1,jet,2.064,1.32,smile=True)
    m.oval(0,2.216,.096,.323,.237,.299,jet,10)
    for s in (-1,1):
        m.rod((0,2.36,-.106),(s*.263,2.19,-.097),.092,.081,jet,7)
    for j in range(5):
        x=(j-2)*.105
        m.star(x,2.419-x*x*1.6,-.203,.093,[scarlet,gold,pink,gold,scarlet][j],6)
        m.oval(x,2.419-x*x*1.6,-.21,.036,.036,.02,lemon,5,True)
    for s in (-1,1):
        m.joint(s*.28,.244,0)
        m.oval(s*.28,.102,-.086,.142,.116,.242,jet)
        m.rod((s*.28,.106,0),(s*.28,.296,0),.103,.12,4)
    for s in (-1,1):
        x=s*.836
        m.joint(x,1.694,0)
        m.rod((x,1.576,0),(s*.879,1.31,-.026),.137,.126,1,8)
        m.oval(x,1.589,0,.22,.244,.25,2,8)
        m.lathe(x,0,[(1.38,.204,.211),(1.444,.20,.21)],5)
        m.hinge(s*.879,1.34,-.026)
        m.oval(s*.879,1.34,-.026,.134,.138,.136,1,4)
        m.rod((s*.879,1.34,-.026),(s*.929,1.03,-.056),.126,.11,1,8)
        m.oval(s*.929,.996,-.082,.142,.15,.134,1)
        m.oval(s*.843,1.044,-.156,.068,.078,.062,1,5,True)
    m.finish()


for character in ('mariachi','granjero','padre'):
    townsman(character)
dona()


def gleam(m, x, y, z, size, color):
    m.oval(x,y,z,size*1.5,size*1.24,size*.67,ink,6)
    m.oval(x,y,z-size*.55,size,size*.83,size*.46,(*color,15),6)


def beast(name):
    m=Model(name)
    dog=name=='dog'
    chupa=name=='chupacabra'
    hide, patch=(1,2) if dog else (((.18,.295,.207),(.36,.43,.23)) if chupa else ((.29,.245,.218),(.746,.655,.473)))
    h=.49 if dog else .779
    w=.115 if dog else .185
    m.rod((0,h,.26),(0,h,-.254),w*.9,w*1.19,hide,9)
    m.oval(0,h+.015,0,w,.81*w,.317,hide)
    m.oval(0,h+.078,-.266,w*1.07,w*1.403,w*1.298,patch,8)
    m.oval(0,h,.238,w*1.042,w*1.12,w,hide)
    if chupa:
        for j in range(9):
            z=-.47+.121*j
            y=.94-.11*j/9
            m.rod((0,y,z),(0,y+.51-j*.028,z+.169),.085-j*.005,.002,scarlet if j%2 else (.281,.01,.03),5)
        for s in (-1,1):
            for i in range(4):
                z=-.216+.115*i
                m.rod((s*.18,.72,z),(s*.173,.89,z+.084),.029,.024,patch,4,True)
    for s,t in [(-1,-1),(1,1),(1,-1),(-1,1)]:
        x=s*w*.785
        z=t*(.226 if dog else .317)
        m.joint(x,h-.034,z)
        k=.031 if dog else .055
        m.rod((x,h,z),(x,h*.514,z+t*.073),k*2.22,k,hide,6)
        m.rod((x,h*.563,z+t*.073),(x,k,z-.01),k,k*.83,hide,5)
        m.oval(x,k*1.02,z-.024,k*1.47,k,k*2,patch,5)
        if chupa:
            for off in (-.029,.029):
                m.rod((x+off,.055,z-.064),(x+off,.004,z-.159),.025,.001,ivory,4,True)
    m.joint(0,h+.133,-.346)
    x=.085 if dog else .135
    y=h+(.198 if dog else .234)
    z=-.437 if dog else -.512
    m.rod((0,h,-.24),(0,y,z),x*1.192,x*1.109,hide,7)
    m.oval(0,y,z,x*1.34,x*1.28,x*1.32,hide,8)
    for s in (-1,1):
        m.rod((s*x*.677,y+.044,z),(s*x*1.43,y+2.29*x,z+.042),x*.726,.005,hide,5)
        m.panel([(s*x*.47,y+x*.78,z-x*.52),(s*x*1.25,y+x*1.94,z+.012),
                 (s*x*1.108,y+x*.623,z-.047)],(.55,.15,.14),True)
        if dog:
            m.oval(s*.047,y+.023,z-.099,.017,.022,.014,ink,5)
        else:
            gleam(m,s*.082,y+.028,z-.137,.032,scarlet if chupa else gold)
            m.rod((s*.057,y+.057,z-.162),(s*.16,y+.114,z-.071),.028,.008,hide,4)
        if not dog and not chupa:
            m.rod((s*.109,y-.033,z),(s*.25,y-.171,z+.028),.095,.004,patch,5)
    snout=z-(.164 if dog else .364)
    m.rod((0,y-.026,z-.041),(0,y-.041,snout),x*.891,x*.576,patch,7)
    m.oval(0,y-.018,snout,x*.54,x*.372,x*.373,ink,6)
    if dog:
        m.oval(0,y-.094,snout+.033,.025,.045,.018,pink,5,True)
        m.lathe(0,-.35,[(h+.1,.118,.119),(h+.14,.108,.114)],scarlet,8)
    else:
        m.rod((0,y-.093,z-.077),(0,y-.155,snout+.035),.076,.048,jet,6)
        for i in range(5):
            for s in (-1,1):
                m.rod((s*.065,y-.066,snout+i*.053),(s*.056,y-.164+i*.012,snout+i*.053),.021,.001,ivory,4,True)
    m.joint(0,h+.04,.293)
    m.rod((0,h,.24),(0,h+.124,.522),w*.483,w*.35,hide)
    m.rod((0,h+.121,.501),(0,h+(.34 if dog else .106),.62 if dog else .967),
          w*.34 if dog else w*.55,.011,scarlet if chupa else patch,6)
    m.finish()


def apparition():
    m=Model('llorona')
    shroud=(.66,.792,.875)
    m.lathe(0,0,[(.083,.614,.469),(.272,.488,.366),(1.149,.166,.139),
                 (1.55,.263,.178),(1.757,.219,.155)],shroud,20,False,.193)
    m.oval(0,1.865,0,.189,.248,.168,ivory)
    m.oval(0,1.968,.066,.241,.213,.249,ink)
    m.lathe(0,.164,[(.934,.33,.141),(1.8,.251,.141),(2.081,.188,.149)],ink,12)
    for s in (-1,1):
        for i in range(5):
            x=s*(.063+i*.032)
            m.rod((x,2.067,-.117),(x*1.57,1.129+.297*(i%3),-.213),.065,.002,jet if i%2 else ink,5)
            m.rod((s*.35,.533,.069*i),(s*.625,-.016+.045*(i%3),.072*i),.088,.003,shroud,5)
        gleam(m,s*.061,1.89,-.191,.025,(.37,.83,1))
    # Empty leg pivots let her keep the same walk / wail interface.
    m.joint(-.1,.733,0)
    m.joint(.1,.733,0)
    for s in (-1,1):
        x=s*.236
        m.joint(x,1.667,0)
        m.rod((x,1.7,0),(s*.32,1.088,0),.074,.172,shroud,8)
        m.rod((s*.32,1.151,0),(s*.32,.977,0),.064,.041,ivory)
        for i in range(4):
            t=s*(.288+i*.022)
            m.rod((t,1.021,0),(t,.861+.015*i,-.035),.011,.003,ivory,4,True)
    m.finish()


def owl():
    m=Model('lechuza')
    feather=(.274,.098,.055)
    m.oval(0,.546,0,.354,.499,.335,feather,9)
    m.oval(0,.505,-.151,.29,.392,.238,ivory,8)
    m.oval(0,.884,-.104,.369,.316,.289,jet,9)
    for s in (-1,1):
        m.oval(s*.122,.879,-.291,.164,.209,.135,ivory,8)
        gleam(m,s*.116,.906,-.411,.047,gold)
        m.rod((s*.043,.964,-.425),(s*.351,1.214,-.199),.031,.009,leather)
        m.rod((s*.154,.224,0),(s*.152,.013,-.092),.046,.024,gold)
        for j in range(3):
            m.patch(-.387+j*.017,[(s*.068,.577-j*.084),(s*.17,.607-j*.084),(s*.105,.522-j*.084)],feather,True)
    m.rod((0,.835,-.391),(0,.709,-.511),.069,.008,gold)
    m.joint(-.15,.244,0)
    m.joint(.15,.244,0)
    for s in (-1,1):
        m.joint(s*.302,.713,0)
        m.rod((s*.177,.69,-.087),(s*1.01,.809,-.109),.16,.111,feather,6)
        for j in range(8):
            m.rod((s*(.324+j*.089),.731,-.091),(s*(.418+j*.152),.653+.031*j,.619-.072*j),
                  .107,.022,ivory if j%3==1 else (jet if j%2 else feather),5)
    m.finish()


def monsters():
    for name in ('cucuy','nahual'):
        m=Model(name)
        big=name=='cucuy'
        coat=(.081,.036,.067) if big else (.16,.061,.044)
        y=2.366 if big else 1.83
        z=-.235 if big else -.065
        if big:
            m.lathe(0,0,[(.864,.326,.26),(1.635,.561,.356),(2.033,.674,.458),(2.372,.318,.28)],coat,12)
            m.oval(0,y,z,.39,.342,.331,jet,10)
            for i in range(9):
                x=(i-4)*.057
                m.patch(-.583+x*x,[(x-.03,y-.055+x*x),(x+.03,y-.055+x*x),(x,y-.188+x*x)],ivory)
            for s in (-1,1):
                gleam(m,s*.139,y+.056,-.538,.056,gold)
                m.rod((s*.071,y+.109,-.564),(s*.371,y+.218,-.281),.058,.071,coat)
                for j in range(6):
                    m.rod((s*(.513-j*.044),2.17-j*.17,-.119),(s*(.728-j*.049),1.831-j*.182,-.212),
                          .162,.005,jet if j%2 else coat,5)
            boots(m,coat,jet,coat,.186,1.018)
            for s in (-1,1):
                m.joint(s*.598,2.002,0)
                m.rod((s*.553,2.092,0),(s*.64,1.49,0),.201,.161,coat,8)
                m.hinge(s*.64,1.53,0)
                m.oval(s*.64,1.53,0,.17,.175,.166,coat,4)
                m.rod((s*.64,1.53,0),(s*.731,.987,-.015),.161,.143,coat,8)
                m.oval(s*.737,.916,-.04,.171,.211,.167,jet)
                for i in range(4):
                    x=s*(.631+i*.062)
                    m.rod((x,.823,-.084),(x,.618,-.192),.039,.004,ivory,5,True)
        else:
            m.lathe(0,0,[(.338,.421,.284),(1.32,.343,.224),(1.623,.337,.227),(1.808,.172,.154)],coat,14,False,.118)
            m.oval(0,y,z,.238,.245,.211,ivory,8)
            m.rod((0,y,-.131),(0,y-.123,-.469),.122,.066,ivory,7)
            m.oval(0,y-.126,-.477,.054,.04,.049,ink,5)
            for s in (-1,1):
                m.rod((s*.124,1.992,0),(s*.235,2.292,.092),.089,.002,ivory)
                gleam(m,s*.104,y+.039,-.248,.044,(1,.27,.012))
                m.rod((s*.04,1.597,-.255),(s*.239,1.01,-.203),.027,.012,gold,5,True)
            boots(m,coat,jet,leather)
            arms(m,coat,ink,leather)
        m.finish()


for creature in ('dog','chupacabra','wolf'):
    beast(creature)
apparition()
owl()
monsters()


def player():
    m=Model('player')
    # Keep hat / moustache clearances, and leave room for the draped poncho.
    m.lathe(0,0,[(.906,.298,.153),(1.084,.248,.166),(1.523,.339,.205),
                 (1.784,.353,.194),(1.924,.168,.16)],jet,10)
    m.lathe(0,0,[(1.05,.287,.189),(1.153,.29,.194)],1)
    m.box(0,1.105,-.19,.159,.126,.06,gold)
    m.star(0,1.105,-.224,.057,ink)
    m.lathe(0,0,[(1.896,.129,.174),(1.996,.208,.222),(2.161,.237,.224),
                  (2.24,.219,.211),(2.308,.143,.174)],1,12)
    m.patch(-.224,[(-.218,2.191),(.218,2.191),(.161,2.003),(-.161,2.003)],ink)
    m.patch(-.229,[(-.19,2.16),(.19,2.16),(.136,2.046),(0,2.07),(-.136,2.046)],gold)
    m.patch(-.231,[(-.166,2.146),(.154,2.146),(.081,2.112),(-.132,2.096)],lemon)
    for s in (-1,1):
        m.rod((s*.19,2.069,0),(s*.241,2.069,0),.105,.091,jet,8)
        m.rod((s*.232,2.069,0),(s*.25,2.069,0),.074,.068,2,8)
        m.box(s*.204,1.124,-.153,.122,.199,.112,leather)
    boots(m,jet,3,2,.159,.98)
    for index, x in enumerate((-.159,.159)):
        m.bone=index+1
        m.distal=True
        for y in (.196, .286, .376):
            m.lathe(x,-.01,[(y,.116,.126),(y+.036,.116,.126)],4,8,True)
    arms(m,jet,1,2,.48,1.86)
    for i,s in enumerate((-1,1)):
        m.bone=i+3
        m.distal=False
        m.lathe(s*.48,0,[(1.658,.156,.174),(1.84,.178,.215),(1.943,.085,.122)],1,8)
        m.lathe(s*.48,0,[(1.686,.162,.189),(1.726,.167,.197)],gold,8)
        m.distal=True
        m.oval(s*.48,1.418,0,.117,.154,.132,1,7)
        m.box(s*.48,1.432,-.134,.118,.059,.038,2)
        m.oval(s*.48,1.241,-.034,.111,.109,.118,jet,6)
    m.finish()


def toro_panels(m):
    # The course marshal's least favourite cart. Leave the top open between
    # the bars for the chase view and the passenger's line of sight.
    rubber, turquoise = (.025,.026,.041), (.015,.31,.35)
    for s in (-1,1):
        # Three folded panels over each wheel, and raised, broken tyre treads.
        for z in (-1.25,1.25):
            m.wheel = 1 + int(s>0) + 2*int(z>0)
            for i in range(12):
                a = i*tau/12
                p = [(s*x,.5+r*cos(a+t),z+r*sin(a+t))
                     for x,t,r in [(.847,-.12,.494),(1.148,-.21,.494),
                                   (1.148,.084,.494),(.847,.174,.494)]]
                q = [(x,.5+(y-.5)*1.083,z+(zz-z)*1.083) for x,y,zz in p]
                m.loft([p[::s],q[::s]], rubber)
            m.wheel = 0
            m.box(s*1.026,1.088,z,.364,.12,.84,turquoise)
            for end in (-1,1):
                m.rod((s*1.027,1.087,z+end*.39),(s*1.027,.803,z+end*.668),.165,.125,turquoise,6)
            m.box(s*1.212,1.096,z,.022,.039,.76,lemon)
        m.box(s*.956,.842,0,.043,.431,1.07,turquoise)
        m.box(s*.979,.74,0,.022,.043,1.05,gold)
        m.rod((s*1.003,.574,-.565),(s*1.003,.574,.565),.069,.069,silver,8)
        for i in range(-2,3):
            m.rod((s*.975,.916,i*.185),(s*.994,.916,i*.185),.08,.071,ivory if i%2 else gold,4)
        # Wing mirrors, roll bar wraps, striped seats and rear lamps.
        m.rod((s*.876,1.51,-.502),(s*1.089,1.602,-.482),.039,.039,rubber)
        m.box(s*1.115,1.674,-.47,.218,.236,.079,turquoise)
        m.box(s*1.115,1.674,-.42,.183,.184,.024,silver)
        for z in (-.5,.5):
            m.rod((s*.9,1.18,z),(s*.9,1.44,z),.068,.068,gold)
            m.rod((s*.9,1.98,z),(s*.9,2.206,z),.07,.07,turquoise)
        for i,col in enumerate((aqua,lemon,scarlet,ivory)):
            m.box(s*.42,1.321+i*.052,.222,.469,.05,.12,col)
        m.box(s*.642,.913,1.931,.412,.233,.06,rubber)
        m.box(s*.642,.96,1.971,.294,.036,.031,gold)
        m.box(s*.553,1.463,-1.19,.18,.035,1.066,ivory)
        m.box(s*.553,1.486,-1.19,.086,.018,1.046,gold)
        # Headlamp brows and wrapped roots for the ivory horns.
        m.box(s*.688,1.186,-1.98,.42,.062,.17,turquoise)
        m.rod((s*.168,1.142,-2.005),(s*.311,1.198,-2.005),.105,.087,gold,8)
    m.box(0,.56,-2.022,1.844,.129,.202,rubber)
    m.box(0,.602,1.963,1.84,.139,.163,rubber)
    m.box(0,.901,1.934,.717,.285,.063,turquoise)
    m.box(0,.9,1.973,.529,.167,.024,ivory)
    m.rod((0,.9,1.98),(0,.9,1.996),.067,.059,scarlet,4)
    # Little bull mask over the grille.
    m.rod((0,1.217,-1.921),(0,1.217,-2.105),.201,.17,turquoise,8)
    for s in (-1,1):
        m.patch(-2.112,[(s*.013,1.225),(s*.128,1.29),(s*.095,1.222),(s*.022,1.191)],lemon)
    m.box(0,1.13,-2.118,.158,.077,.062,jet)
    for s in (-1,1):
        m.rod((s*.045,1.134,-2.14),(s*.045,1.134,-2.159),.018,.017,gold,6)

def trim(jeep):
    m=Model('toro' if jeep else 'troca')
    # Fitted to the existing bodies. Leave seat positions and cargo intact.
    front=-1.975 if jeep else -2.77
    for s in (-1,1):
        for z in ([-1.25,1.25] if jeep else [-1.85,1.6]):
            x=s*(1.196 if jeep else 1.064)
            h=.5 if jeep else .42
            if jeep:
                m.wheel = 1 + int(s>0) + 2*int(z>0)
            m.rod((x-.025*s,h,z),(x+.015*s,h,z),.284,.26,jet,12)
            m.rod((x,h,z),(x+.036*s,h,z),.213,.201,silver,10)
            m.rod((x,h,z),(x+.064*s,h,z),.114,.103,scarlet,8)
            for i in range(6):
                y=h+.153*sin(i*pi/3)
                zz=z+.153*cos(i*pi/3)
                m.rod((x+.034*s,y,zz),(x+.049*s,y,zz),.023,.019,jet,5)
            m.wheel = 0
            m.rod((0,.411,z),(s*.904,h,z),.091,.094,jet,7)
        m.rod((s*.69,1.015,front+.085),(s*.69,1.015,front-.021),.152,.147,jet,10)
        m.rod((s*.69,1.015,front),(s*.69,1.015,front-.047),.12,.098,ivory,9)
        m.box(s*.806,.764,front-.007,.139,.077,.053,gold)
        m.box(s*.923,.556,.15,.234,.076,1.18 if jeep else 1.948,jet)
        if jeep:
            m.box(s*.42,1.388,.222,.514,.55,.114,leather)
            m.box(s*.42,1.65,.241,.377,.16,.135,jet)
            m.box(s*.431,1.108,-.012,.502,.131,.408,leather)
            m.rod((s*.89,1.197,1.512),(s*.89,2.203,.49),.055,.055,jet)
            m.box(s*.64,.889,1.937,.282,.133,.079,scarlet)
        else:
            m.box(s*.972,1.242,-.42,.049,.068,.252,silver)
            m.rod((s*.912,1.391,-1.162),(s*1.111,1.642,-1.198),.032,.033,jet)
            m.box(s*1.12,1.664,-1.198,.203,.233,.075,jet)
            m.box(s*1.12,1.657,-1.15,.159,.177,.022,silver)
            m.box(s*.962,1.542,-1.183,.048,.955,.082,scarlet)
    if jeep:
        toro_panels(m)
    m.box(0,.985,front,.979,.283,.048,ink)
    for i in range(-4,5):
        m.box(i*.109,.985,front-.037,.037,.24,.03,silver)
    m.box(0,.701,front-.064,.451,.136,.047,ivory)
    m.star(0,.701,front-.091,.057,scarlet)
    m.finish()


def elote():
    m = Model('elote')
    for s in (-1,1):
        m.box(s*.595,.971,-.384,.069,.32,.049,aqua)
        m.box(s*.61,.334,-.283,.069,.554,.068,jet)
        m.rod((s*.62,.22,.32),(s*.659,.22,.32),.175,.168,silver,10)
        m.rod((s*.65,.22,.32),(s*.683,.22,.32),.077,.065,scarlet,8)
        for i in range(3):
            x=s*(.267+i*.124)
            m.patch(-.389,[(x-.05,.603),(x,.689),(x+.05,.603),(x,.517)],lemon if i%2 else ivory)
    m.box(0,.45,-.367,1.28,.045,.045,aqua)
    m.box(0,.754,-.367,1.28,.047,.045,gold)
    m.rod((0,.681,-.36),(0,.681,-.405),.247,.226,ivory,16)
    m.rod((0,.681,-.403),(0,.681,-.419),.197,.196,aqua,16)
    m.oval(0,.698,-.444,.082,.152,.05,lemon,8)
    for s in (-1,1):
        m.patch(-.501,[(0,.534),(s*.123,.631),(s*.158,.751),(s*.043,.647)],leaf)
    m.lathe(-.3,0,[(1.431,.265,.265),(1.488,.288,.288)],jet,12)
    for x,c in [(.25,scarlet),(.42,ivory)]:
        m.rod((x,1.3,-.12),(x,1.432,-.12),.055,.012,c)
    m.finish()


def prickly_pear():
    m=Model('nopal')
    for x,y,z,w,h,c in [(0,.401,0,.305,.591,leaf),(-.288,.978,.058,.277,.48,(.116,.462,.191)),
                         (.292,.856,-.024,.298,.407,(.16,.515,.244)),(-.141,1.466,.041,.256,.411,leaf)]:
        m.lathe(x,z,[(y-h,.11,.06),(y-h*.33,w,.129),(y+h*.45,w,.124),(y+h,.124,.047)],c,6)
        for s in (-1,1):
            m.rod((x+s*w*.493,y+.705*h,z),(x+s*w*.594,y+h+.048,z),.058,.08,pink,4)
            m.rod((x+s*w*.594,y+h+.037,z),(x+s*w*.583,y+h+.09,z),.061,.04,gold,4)
            for i in (-1,0,1):
                u,v=x+.063*i,y+i*.133
                m.panel([(u-.027,v,z+s*.09),(u+.027,v,z+s*.09),(u,v+.064,z+s*.169)],ivory)
    m.finish()


def sun_crest():
    """El Sol. A stepped enamel sun mask worn on the first-person model."""
    m = Model('sol')
    shell, edge = (.052, .096, .126), (.146, .27, .328)
    obsidian, brass = (.012, .018, .032), (.92, .448, .073)
    jade, neon = (.016, .32, .33), (.01, .94, .98)

    # Chamfered cross sections. The small fins and brows catch the sky as the player turns.
    def plate(sections, col):
        rings = []
        for z, w, lo, hi, bevel in sections:
            rings.append([(x, y, z) for x, y in [
                (-w, lo), (-w, hi-bevel), (-w+bevel, hi),
                (w-bevel, hi), (w, hi-bevel), (w, lo)]])
        m.loft(rings, col)

    plate([(-.321,.05,.012,.07,.019), (-.275,.064,.003,.088,.023),
           (.169,.066,.003,.077,.022), (.21,.056,.012,.054,.016)], shell)
    for i in range(3):
        z = -.293 + i*.087
        plate([(z,.063,.027,.084,.022), (z+.014,.067,.026,.094,.024),
               (z+.076,.067,.024,.094,.024)], edge if i == 0 else jade)
        m.box(0,.094,z+.046,.062,.003,.037,obsidian)
        m.box(0,.096,z+.046,.044,.002,.008,neon)
    plate([(-.026,.067,.012,.093,.02), (.014,.072,.004,.135,.032),
           (.158,.074,.002,.161,.028), (.179,.067,.007,.155,.022)], shell)
    plate([(.071,.074,.019,.15,.029), (.084,.076,.019,.153,.03),
           (.095,.076,.019,.155,.03)], brass)
    for s in (-1, 1):
        m.box(s*.069,.053,.071,.012,.052,.18,obsidian)
        m.box(s*.076,.043,.071,.004,.006,.161,brass)
        for i in range(6):
            z = .006+i*.025
            m.rod((s*.078,.052,z), (s*.078,.069,z+.008), .005,.005,neon,4)
        m.rod((s*.047,.111,.015), (s*.052,.124,.163), .008,.01,edge,5)
        m.box(s*.055,.074,.184,.009,.043,.014,brass)

    # Sunburst and luminous eyes on the face looking back at the player.
    for r,z,c in [(.052,.18,brass), (.045,.184,obsidian), (.032,.187,jade)]:
        m.rod((0,.101,z-.006), (0,.101,z), r,r,c,12)
    # The viewer sees this relief from +Z, opposite the cast's ordinary front.
    start = len(m.faces)
    for i in range(12):
        a = i*tau/12
        m.patch(.185, [(r*sin(a+t), .101+r*cos(a+t)) for r,t in
                       [(.034,-.163),(.043,0),(.034,.163)]], lemon if i%3 == 0 else brass)
    for s in (-1,1):
        m.patch(.189, [(s*.004,.102),(s*.027,.115),(s*.022,.101),(s*.008,.096)], neon)
    m.patch(.189, [(0,.098),(.006,.087),(0,.079),(-.006,.087)], gold)
    for face in m.faces[start:]:
        face.reverse()
    m.finish(flat=True)


def pack_colors(path):
    """Blender writes 16-bit colors. The game reads byte paint and flags.
    Convert before shipping, keeping the standard GLB layout and alignment."""
    data = path.read_bytes()
    size, = struct.unpack_from('<I', data, 12)
    doc = json.loads(data[20:20+size])
    binary = memoryview(data)[28+size:]
    colors = {p['attributes']['COLOR_0'] for m in doc['meshes'] for p in m['primitives']}
    views = set()
    for i in colors:
        a = doc['accessors'][i]
        assert a['type'] == 'VEC4' and a['normalized'] and a['componentType'] == 5123
        assert not a.get('byteOffset') and 'sparse' not in a
        views.add(a['bufferView'])
        a['componentType'] = 5121

    packed = bytearray()
    for i, view in enumerate(doc['bufferViews']):
        start = view.get('byteOffset', 0)
        chunk = binary[start:start+view['byteLength']]
        if i in views:
            assert not view.get('byteStride')
            chunk = bytes((v+128)//257 for v, in struct.iter_unpack('<H', chunk))
        view.update(byteOffset=len(packed), byteLength=len(chunk))
        packed.extend(chunk)
        packed.extend(bytes(-len(packed) % 4))
    doc['buffers'][0]['byteLength'] = len(packed)
    meta = json.dumps(doc, separators=(',', ':')).encode()
    meta += b' ' * (-len(meta) % 4)
    path.write_bytes(struct.pack('<4sIII4s', b'glTF', 2, 28+len(meta)+len(packed), len(meta), b'JSON')
                     + meta + struct.pack('<I4s', len(packed), b'BIN\0') + packed)


player()
sun_crest()
trim(True)
trim(False)
prickly_pear()
elote()

OUT.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_vertex_color='ACTIVE',
                          export_extras=True, export_yup=True, export_animations=False, export_texcoords=False)
pack_colors(OUT)
print(OUT.name, OUT.stat().st_size, 'bytes')
