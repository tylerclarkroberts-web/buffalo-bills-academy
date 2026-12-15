"""Build the close LOD skins for Shaft 13. From the repository root run
blender --background --factory-startup --python-exit-code 1 --python scripts/valley-dinosaur-bodies.py

Work in the game's +Y up, +Z forward bind pose in metres. One part per limb
pivot. The torso has a continuous skin and carries its fractional vertebra
index / 20 in COLOR_0.a, including the plates attached to it.
"""
import json
from math import atan2, cos, exp, sin, sqrt, tau
from pathlib import Path
import re

import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

VALLEY = Path(__file__).resolve().parents[1] / "client/src/valley"
OUT = VALLEY / "assets/dinosaur-bodies.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
MAT = bpy.data.materials.new("Hide")
MAT.diffuse_color = (1, 1, 1, 1)
MAT.roughness = .76
MAT.use_backface_culling = True
X = V((1, 0, 0))


def measurements():
    # Keep the bind pose and palette in one place. The rig definition is
    # a plain object literal with hex colours, unquoted keys and trailing commas.
    code = (VALLEY / "dinosaurModels.js").read_text(encoding="utf8")
    literal = code.split("const forms = ", 1)[1].split(";", 1)[0]
    literal = re.sub(r"0x[\da-fA-F]+", lambda m: str(int(m[0], 16)), literal)
    literal = re.sub(r"(\w+):", r'"\1":', literal)
    return json.loads(re.sub(r",\s*([\]}])", r"\1", literal))


def pigment(hex_code):
    return V([((c / 255 + .055) / 1.055)**2.4 for c in hex_code.to_bytes(3, "big")])


def smooth(low, high, x):
    t = max(0, min(1, (x - low)/(high - low)))
    return t*t*(3 - 2*t)


def bump(x):
    return exp(-x*x)


def spline(rows, t):
    i = int(t)
    a, b, c, d = [rows[max(0, min(len(rows)-1, i+j))] for j in (-1, 0, 1, 2)]
    f = t - i
    return [b + .5*f*(c-a + f*(2*a-5*b+4*c-d + f*(3*(b-c)+d-a)))
            for a, b, c, d in zip(a, b, c, d)]


class Part:
    def __init__(self, name):
        self.mesh = bpy.data.meshes.new(name)
        self.mesh.materials.append(MAT)
        bpy.context.collection.objects.link(bpy.data.objects.new(name, self.mesh))
        self.verts, self.faces, self.dyes = [], [], []

    def cap(self, row):
        centre = len(self.verts)
        for values in (self.verts, self.dyes):
            values.append(tuple(sum(axis)/len(row) for axis in zip(*(values[i] for i in row))))
        for j in range(len(row)):
            self.faces.append([centre, row[j-1], row[j]])

    def loft(self, rings):
        previous = None
        for ring in rings:
            row = []
            for (x, y, z), colour, weight in ring:
                row.append(len(self.verts))
                self.verts.append((x, -z, y))
                self.dyes.append((*colour, weight))
            if previous is None:
                self.cap(row)
            else:
                for j in range(len(row)):
                    self.faces.append([previous[j-1], row[j-1], row[j], previous[j]])
            previous = row
        self.cap(row[::-1])

    def pipe(self, path, sides, lateral=X):
        """Tapered sections for tendons, claws and raised plates."""
        rings = []
        for i, (centre, radius, depth, dye, weight) in enumerate(path):
            axis = path[min(len(path)-1, i+1)][0] - path[max(0, i-1)][0]
            up = axis.cross(lateral).normalized()
            across = up.cross(axis).normalized()
            rings.append([(centre + across*(radius*sin(a)) + up*(depth*cos(a)),
                           dye*(.94 + .06*cos(a)), weight)
                          for a in (tau*j/sides for j in range(sides))])
        self.loft(rings)


class Animal:
    def __init__(self, name, form):
        self.name = name
        self.parts = []
        self.rex = name == "tyrannosaurus"
        self.bronto = name == "brontosaurus"
        self.raptor = name == "velociraptor"
        self.spino = name == "spinosaurus"
        self.biped = len(form["legs"]) == 1
        self.arm_path = form.get("arm")
        self.ridge = form.get("sail")
        self.giant = name == "brachiosaurus" or self.bronto
        self.duck = name == "parasaurolophus"
        self.horns = name == "triceratops"
        self.back, self.flank, self.cream, self.stripe = map(pigment, form["color"])
        self.horn = pigment(0x372530 if self.rex else 0x423434)
        self.edge = pigment(0xb79167 if self.rex else 0xb8a17a)
        self.brass = pigment(0xde802e if self.horns or self.arm_path else 0xd5a04c)
        self.body = form["body"]
        self.end = len(self.body) - 1
        self.angles = []
        for i in range(self.end+1):
            a, b = self.body[max(0, i-1)], self.body[min(i+1, self.end)]
            self.angles.append([atan2(b[1]-a[1], b[0]-a[0])])
        self.torso()
        for side in (-1, 1):
            prefix = "Left" if side > 0 else "Right"
            for fore, leg in enumerate(form["legs"]):
                self.leg(prefix + ("Fore" if fore else "Hind"), side, leg, fore)
            if self.arm_path:
                self.forelimb(prefix + "Arm", side)
            elif self.rex:
                self.arm(prefix + "Arm", side)
        shade(self.parts, form["legs"][0][-1] * .65)

    def part(self, label):
        part = Part(self.name + "_" + label)
        self.parts.append(part)
        return part

    def hide(self, t, a):
        z, y, width, depth = spline(self.body, t)
        pitch, = spline(self.angles, t)
        h, s = cos(a), sin(a)
        # Rounded rib cage, paired dorsal muscles, narrow vertebral ridge and
        # fine transverse creases around the throat and abdominal wall.
        groove = bump((abs(s)-.27)/.145) * max(0, h)
        keel = bump(s/.13) * max(0, h)
        ripple = sin(t*21.1 + h*2.7 + sin(a*5.3)) * smooth(.2, -.7, h)
        grain = cos(75.34*t + 11*sin(13*a) + 7*cos(19*a))
        relief = 1 + .033*groove + (.09 if self.duck else .044)*keel + .012*ripple + .006*grain
        width *= relief * (1 + .064*bump((h+.32)/.32))
        depth *= relief
        up = V((0, cos(pitch), -sin(pitch)))
        point = V((width*s, y, z)) + up*(depth*h)
        normal = (up*(width*h) + X*(depth*s)).normalized()
        # Countershading and a different broken camouflage pattern per animal.
        wave = .056*sin(4*t+1.8*a) + .027*grain
        v = h + wave
        dye = self.flank.lerp(self.back, smooth(.03, .94, v))
        dye = dye.lerp(self.cream, .80*smooth(-.22, -.93, v))
        phase = t*tau + .57*sin(t*2.1) + .19*grain
        if self.bronto:
            # A pale tide line and blue-grey scallops along the long neck.
            crest = .17 + .21*cos(phase*.62) + .08*sin(phase*1.81)
            dye = dye.lerp(self.stripe, .68*smooth(crest-.02, crest+.19, v))
            dye = dye.lerp(self.cream, .59*bump((v-crest+.06)/.111))
            fleck = cos(phase*1.85+5*v) + cos(15*v + 1.6*sin(phase))
            dye = dye.lerp(self.flank, .67*smooth(1.16, 1.82, fleck)*smooth(.06, .53, v))
        elif self.raptor:
            # Broken barring gives way to an orange throat.
            bar = cos(phase*1.34 - h*3)
            dye = dye.lerp(self.stripe, smooth(-.07, .69, bar)*smooth(-.36, .56, v)*.82)
            dye = dye.lerp(self.cream, .36*bump((v-.02-.11*cos(phase))/.089))
            dye = dye.lerp(self.brass, smooth(7, 10, t)*smooth(-.24, -.97, v)*.79)
        elif self.spino:
            # Reed-green disruptive stripes and a line of rust rosettes.
            bar = sin(phase*1.13 + 2.7*h + .38*cos(8*h))
            dye = dye.lerp(self.stripe, smooth(-.02, .78, bar)*smooth(-.59, .19, v)*.82)
            dye = dye.lerp(self.brass, .84*bump((v-.32-.16*sin(phase))/.144)*smooth(.28, .84, -bar))
        elif self.giant:
            # Giraffe-like amber islands on the flanks and neck.
            spot = cos(phase + 2.2*h) + cos(10*h + .7*sin(phase))
            dye = dye.lerp(self.brass, smooth(.46, 1.36, spot)*smooth(-.6, -.05, v)*.85)
            dye = dye.lerp(self.cream, .46*smooth(1.30, 1.94, spot)*smooth(-.35, .3, v))
        elif self.horns:
            bar = cos(phase - 2*h + .5*sin(7*h))
            dye = dye.lerp(self.stripe, smooth(-.27, .53, bar)*smooth(-.36, .5, v))
            dye = dye.lerp(self.brass, .77*bump((v-.47-.26*cos(phase))/.082))
        elif self.duck:
            bar = cos(phase*.81 + 2.1*h)
            dye = dye.lerp(self.stripe, smooth(-.41, .37, bar)*smooth(-.22, .51, v))
            dye = dye.lerp(self.cream, .68*bump((v+.05-.09*sin(t*3.2))/.089))
        else:
            bar = cos(phase*.86 + 3*h + .49*sin(h*8))
            dye = dye.lerp(self.stripe, smooth(-.08, .48, bar)*smooth(-.37, .46, v)*.9)
            dye = dye.lerp(self.brass, .31*bump((bar+.38)/.24)*smooth(-.26, .48, v))
        dye *= 1 + .1*grain + .09*ripple + .14*groove + .08*sin(11*a + phase)
        return point, normal, dye

    def torso(self):
        part = self.part("Body")
        rings = []
        density, sides = (6,32) if self.raptor else (8,44) if self.spino or self.bronto else (8,56)
        steps = self.end*density
        for i in range(steps+1):
            row = []
            t = i/density
            for j in range(sides):
                p, _, dye = self.hide(t, tau*j/sides)
                row.append((p, dye, t/20))
            rings.append(row)
        # Round the tail tip and continue the hide into the skull socket.
        for i, offset, scale in [(0, -.042, .26), (-1, .16, .69)]:
            z, y, *_ = self.body[i]
            centre = V((0, y, z))
            ring = [(centre + (p-centre)*scale + V((0, 0, offset)), c, w)
                    for p, c, w in rings[i]]
            if i:
                rings.append(ring)
            else:
                rings.insert(0, ring)
        part.loft(rings)

        if self.raptor:
            self.feathers(part)
            return
        if self.spino:
            self.sail(part)

        # Embedded keratin scutes. Each follows the same vertebra as its base.
        for i in range(4, steps-5, 2):
            t = i/density
            width = spline(self.body, t)[2]
            p, n, dye = self.hide(t, 0)
            size = min(width*.23, (self.hide(t+.25, 0)[0]-p).length*.65)
            height = size*(1.47 if self.giant else .86 if self.duck else .57)*(.96+.14*sin(i*1.9))
            if self.spino and 3 <= t <= 11:
                continue
            point = n*height
            tint = dye.lerp(self.brass, .38 if self.duck or self.giant else .16)
            part.pipe([(p - n*size*.43, .58*size, .88*size, dye*.66, t/20),
                       (p, .71*size, size, dye, t/20),
                       (p + point*.64, .31*size, .68*size, tint, t/20),
                       (p + point, .084*size, .18*size, tint*1.24, t/20)], 8)
            if width < .26 or (self.bronto and i%4):
                continue
            for side in (-1, 1):
                # Two staggered rows of pebble scales below the spine.
                for row in range(2):
                    u = t + .13*row
                    a = side*(.56 + .44*row + .08*sin(i*.7 + row))
                    p, n, dye = self.hide(u, a)
                    r = min(size*.84, width*.082)*(.83 + .22*sin(i*1.3+row))
                    if self.horns:
                        r *= 1.35
                    tint = dye.lerp(self.cream, .44 if (i//2+row)%3 == 0 else .097)
                    part.pipe([(p - n*r*.55, .84*r, 1.32*r, dye*.68, u/20),
                               (p + n*r*.068, .78*r, 1.14*r, tint, u/20),
                               (p + n*r*.35, .39*r, .64*r, tint*1.1, u/20)], 6)

    def sail(self, part):
        # Soft tissue stretched over the spines. The leading edge slopes
        # down the neck and the trailing edge flexes with the tail.
        ochre, rust, scarlet = map(pigment, (0xffb54c, 0x973829, 0xe26529))
        rings = []
        for i in range(81):
            t, top = spline(self.ridge, i/10)
            p, _, base = self.hide(t, 0)
            # Keep the sail's base buried inside the dorsal muscles.
            y = p.y-.18
            top = max(top, y+.21)
            rib = cos(i*tau/4)
            row = []
            for j in range(32):
                a = tau*j/32
                u = .5+.5*cos(a)
                h = y + u*(top-y-.047*(1-rib))
                z = p.z - .14*u*(top-y)
                x = sin(a)*(.056+.046*(1-u)+.019*rib)
                r = sin(2.1*t + 4.1*u + sin(1.6*t))
                dye = base.lerp(rust, smooth(.06,.38,u))
                dye = dye.lerp(scarlet, smooth(.19,.54,u)*.87)
                dye = dye.lerp(ochre, .86*smooth(.24,.98,r)*smooth(.07,.37,u))
                dye = dye.lerp(self.stripe, smooth(.87,.96,u))
                dye = dye.lerp(ochre, .84*bump((u-.81+.04*r)/.043))
                row.append(((x,h,z), dye*(.89 + .13*rib + .08*sin(i*.8)), t/20))
            rings.append(row)
        part.loft(rings)

    def plume(self, part, a, b, span, lateral, weight=1, amber=False):
        # Overlapping vanes narrow to a barb with a warm band before the tip.
        bronze = self.brass if amber else self.cream
        rows = [(.0,.28,self.back), (.42,.99,self.flank), (.68,.87,self.back),
                (.76,.79,bronze), (.85,.62,self.stripe), (1,.05,self.back)]
        axis = (b-a).normalized()
        curve = axis.cross(lateral).normalized()
        part.pipe([(a.lerp(b,t)+curve*(span*.82*sin(t*3.14)), span*w, span*w*.21, colour, weight)
                   for t,w,colour in rows], 6, lateral)

    def feathers(self, part):
        for side in (-1,1):
            # Tail fan and overlapping secondary coverts.
            for j in range(8):
                t = .17 + j*.29
                z, y, width, depth = spline(self.body, t)
                a = V((side*width*.53, y+.04*depth, z))
                b = a + V((side*(.04+.016*j), -.036, -.302+.012*j))
                self.plume(part, a, b, .062, X, t/20, j%3 == 0)
            for j in range(14):
                t = 5.2 + j*.38
                p, n, _ = self.hide(t, .64*side)
                vane = .065 + .025*cos(t*3.2)
                tip = p + n*vane + V((.02*side,.045*sin(t*3.8),-.19))
                self.plume(part, p-.045*n, tip, .057, V((.71*side,-.69,0)), t/20, j%5 == 0)

    def leg(self, name, side, leg, fore):
        width, hy, hz, ky, kz, ay, az, r = leg
        x = side*width

        def segment(bone, profile):
            rings = []
            thigh = bone == "Hip"
            for j in range((len(profile)-1)*2+1):
                t = j/2
                y, z, w, d = spline(profile, t)
                row = []
                for k in range(24):
                    a = tau*k/24
                    lateral, front = sin(a), cos(a)
                    outer = side*lateral
                    fleck = sin(17.31*j + sin(11*a)*24.2)
                    if thigh:
                        # Deltoid/quadriceps contours and the hollow behind the patella.
                        muscle = bump((front-.34+.18*sin(t))/.24) * max(0, outer)
                        radius = 1 + .11*muscle + .04*cos(a*4+t*.58)
                        bar = cos(3.6*t + 3*front + .5*fleck)
                        dye = self.flank.lerp(self.back, .76*smooth(5.7, .8, t))
                        dye = dye.lerp(self.stripe, .53*smooth(.01, .64, bar)*smooth(6, 2, t))
                    else:
                        tendon = bump((front-.69)/.21)
                        radius = 1 + .07*tendon + .032*cos(a*5+t*.19)
                        dye = self.flank.lerp(self.back, smooth(.6, 8.4, t))
                        dye *= (.97 + .10*cos(t*5 + .46*front)) * (1+.22*tendon)
                    radius += .012*fleck
                    dye = dye.lerp(self.cream, .14*smooth(-.1, -.96, outer))
                    dye *= .92 + .10*fleck + .09*outer
                    row.append(((x + lateral*r*w*radius, y, z + front*r*d*radius), dye, 1))
                rings.append(row)
            part = self.part(name+bone)
            part.loft(rings)

            def scale(i, j, size, stretch, warmth):
                # Orient raised scales to the local skin, with their roots
                # buried just below it so joints can rotate without showing gaps.
                j = (side*j) % 24
                p, tint, _ = rings[i][j]
                p = V(p)
                across = V(rings[i][(j+1)%24][0]) - V(rings[i][j-1][0])
                down = V(rings[i+1][j][0]) - V(rings[i-1][j][0])
                n = down.cross(across).normalized()
                size *= r
                gloss = tint.lerp(self.cream, warmth)
                part.pipe([(p - n*size*.48, .91*size, stretch*size, tint*.57, 1),
                           (p + n*size*.028, size, stretch*size, gloss*.91, 1),
                           (p + n*size*.206, .58*size, .61*stretch*size, gloss, 1)],
                          7, across)

            if thigh:
                for i, j in [(4, 6), (5, 4), (5, 8), (6, 6), (7, 5), (7, 7),
                             (8, 4), (8, 6), (9, 5), (10, 4), (11, 5)]:
                    scale(i, j, .103+.026*sin(i+2*j), .87, .055+.072*cos(i-j)**2)
            else:
                for i in range(8, 15):
                    scale(i, 0, .19+.03*sin(i), .52, .041+.019*cos(i))
                for i in [9, 11, 12, 14]:
                    scale(i, 4, .095, .85, .064)

        # Horizontal cross-sections retain volume at the swinging joints. Give
        # the predator and duckbill a heavier thigh and a pronounced backward hock.
        bulk = 1.24 if self.biped or (self.duck and not fore) else 1.07
        segment("Hip", [
            (hy+.76*r, hz, .14, .19),
            (hy+.58*r, hz, .61, .77),
            (hy+.21*r, hz, .90, 1.06*bulk),
            (hy*.75+ky*.25, hz*.86+kz*.14, 1.02, 1.20*bulk),
            (hy*.49+ky*.51, hz*.62+kz*.38, .98, 1.13*bulk),
            (hy*.22+ky*.78, hz*.31+kz*.69, .76, .94),
            (ky, kz, .63, .72),
            (ky-.32*r, kz, .54, .57),
            (ky-.55*r, kz, .18, .21),
        ])
        hock = kz*.44 + az*.56 - r*(.89 if self.biped else .18 if fore else .48)
        segment("Knee", [
            (ky+.48*r, kz, .19, .23),
            (ky+.25*r, kz, .53, .56),
            (ky, kz, .61, .68),
            (ky*.8+ay*.2, kz*.69+hock*.31, .65, .79),
            (ky*.61+ay*.39, kz*.29+hock*.71, .59, .67),
            (ky*.44+ay*.56, hock, .49, .57),
            (ky*.31+ay*.69, hock*.84+az*.16, .42, .48),
            (ky*.12+ay*.88, hock*.34+az*.66, .417, .42),
            (ay, az, .48, .49),
            (ay*.48, az, .31, .35),
        ])
        foot = self.part(name+"Foot")
        pad = []
        for h, w, d, z in [(1.67,.17,.24,0), (1.36,.50,.57,.01), (.93,.62,.70,.08),
                            (.43,.71,.78,.12), (.12,.69,.75,.12), (0,.55,.63,.12)]:
            pad.append([((x+r*w*sin(a), ay*h, az+r*(z+d*cos(a))),
                         self.back.lerp(self.horn, smooth(.89, 0, h)*.74)*(.91+.09*cos(8*a)), 1)
                        for a in (tau*j/24 for j in range(24))])
        foot.loft(pad)

        # Spread the three weight-bearing toes. Long knuckles and downward
        # curving talons on the predator, short broad nails on the grazers.
        for digit in (-1, 0, 1):
            if self.raptor and digit == -side:
                # Raised inside toe with a separate curved sickle profile.
                foot.pipe([(V((x-side*dx, y, az+z)), w, w*1.2, dye, 1)
                           for dx,y,z,w,dye in [(.05,.08,.03,.054,self.back),
                              (.098,.094,.139,.061,self.flank), (.128,.203,.17,.046,self.flank),
                              (.134,.244,.222,.036,self.horn), (.141,.239,.284,.028,self.horn),
                              (.15,.21,.341,.019,self.horn), (.16,.13,.382,.003,self.edge)]], 9)
                continue
            length = r*((1.59 if self.biped else 1.09) - .16*abs(digit))
            spread = digit*r*(.72 if self.biped else .59)
            toe = []
            for t, y, w, d in [(.07,.65,.22,.51), (.3,.65,.29,.67), (.47,.56,.255,.57),
                               (.53,.55,.23,.51), (.63,.58,.255,.59), (.74,.54,.22,.48),
                               (.79,.55,.18,.42)]:
                tint = self.back.lerp(self.flank, .29+.21*cos(28*t))
                toe.append([((x + spread*(.27+t) + w*r*sin(a), max(0, (y+d*cos(a))*ay),
                              az+t*length), tint*(.79+.21*cos(a)), 1)
                            for a in (tau*j/12 for j in range(12))])
            foot.loft(toe)
            nail = []
            for t, y, w, d, shine in [(.70,.51,.19,.39,.05), (.8,.57,.21,.47,.28),
                                      (.91,.43,.16,.39,.47), (1,.16,.02,.091,.74)]:
                if not self.biped:
                    w, y, d = max(w, .138), max(.36, y), max(.29, d)
                nail.append([((x + spread*(.27+t) + w*r*sin(a), (y+d*cos(a))*ay, az+t*length),
                              self.horn.lerp(self.edge, shine*(.58+.31*cos(a)+.08*sin(5*a))), 1)
                             for a in (tau*j/12 for j in range(12))])
            foot.loft(nail)
        if self.rex:
            foot.pipe([(V((x-side*dx, y, az+dz)), w, w, colour, 1)
                       for dx, y, dz, w, colour in [(.17,.58,-.21,.11,self.back),
                                                   (.26,.47,-.32,.075,self.horn),
                                                   (.31,.33,-.36,.01,self.edge)]], 10)

    def forelimb(self, name, side):
        arm = self.part(name)
        shoulder, elbow, wrist = [V((x*side,y,z)) for x,y,z,w in self.arm_path]
        a, b, c = [p[3] for p in self.arm_path]
        arm.pipe([(p, w, 1.12*w, dye, 1)
                  for p,w,dye in [
                    (shoulder.lerp(elbow,-.11),a*.37,self.back), (shoulder,a,self.flank),
                    (shoulder.lerp(elbow,.28),a*1.1,self.flank),
                    (shoulder.lerp(elbow,.58),b*.92,self.flank),
                    (elbow,b*.86,self.back), (elbow.lerp(wrist,.43),b*.94,self.flank),
                    (elbow.lerp(wrist,.77),c*.74,self.flank),
                    (wrist,c,self.back), (wrist+V((0,-.32*c,c)),c*.7,self.back)]], 12)
        for digit in (-1,0,1):
            reach = c*(1.12 if self.raptor else 1.32)*(1-.18*abs(digit))
            arm.pipe([(wrist+V((side*digit*dx*c,-dy*reach,dz*reach)),w*c,w*1.11*c,tint,1)
                      for dx,dy,dz,w,tint in [(.3,.06,.34,.32,self.back), (.6,.4,.97,.39,self.flank),
                                           (.8,.76,1.37,.31,self.back), (.91,.9,1.75,.31,self.horn),
                                           (.98,1.27,2.06,.23,self.horn), (1,1.79,2.17,.17,self.horn),
                                           (1.04,2.37,2.01,.034,self.edge)]], 8)
        if self.spino:
            # A paired row of pale elbow scutes breaks up the broad forearm.
            for j in range(6):
                t = .27+.1*j
                p = shoulder.lerp(elbow,t)
                width = (1-t)*a + t*b
                u = .087-.006*j
                p.x += (.97-.19*t)*side*width
                p.z += (-1)**j*.066
                arm.pipe([(p-X*side*u, u, u*1.27, self.back, 1),
                          (p, u, u*1.23, self.flank, 1),
                          (p+X*side*.066, .34*u, .4*u, self.cream, 1)], 7, V((0,1,0)))
        if self.raptor:
            for j in range(11):
                root = elbow.lerp(wrist,.21 + .068*j)
                tip = root+V((side*(.29+.06*sin(j*.6)), -.19-.015*j, -.53+.031*j))
                self.plume(arm, root, tip, .061, V((-.1,-1,.63)), 1, j%3 == 0)
            for j in range(6):
                root = shoulder.lerp(elbow,.32+.12*j)
                tip = root+V((side*.22,-.07,-.36))
                self.plume(arm, root, tip, .067, V((.47*side,-1,0)), 1, True)

    def arm(self, name, side):
        arm = self.part(name)
        arm.pipe([(V((x*side, y, z)), w, w*1.12, self.flank.lerp(self.back, tone), 1)
                  for x, y, z, w, tone in [(.45,3.08,1.66,.09,.7), (.53,2.94,1.65,.235,.41),
                                           (.67,2.67,1.52,.192,.14), (.76,2.505,1.465,.139,.25),
                                           (.805,2.365,1.505,.125,.49), (.82,2.31,1.655,.12,.41),
                                           (.8,2.32,1.79,.085,.32), (.79,2.31,1.90,.107,.44),
                                           (.775,2.29,1.96,.081,.61)]], 16)
        for i in (-1, 1):
            arm.pipe([(V((side*(.775+i*dx), y, z)), w, w, tint, 1)
                      for dx, y, z, w, tint in [(.047,2.31,1.91,.059,self.back),
                                                (.075,2.28,2,.057,self.flank),
                                                (.093,2.25,2.038,.054,self.horn),
                                                (.111,2.19,2.099,.038,self.horn.lerp(self.edge,.29)),
                                                (.117,2.09,2.13,.005,self.edge)]], 10)


def shade(parts, reach):
    # Bake only local occlusion. Wide cast shadows belong to the moving rig.
    verts, faces = [], []
    for part in parts:
        mesh = part.mesh
        mesh.from_pydata(part.verts, [], part.faces)
        mesh.update()
        mesh.shade_smooth()
        offset = len(verts)
        verts.extend(part.verts)
        faces.extend([[index+offset for index in face] for face in part.faces])
    tree = BVHTree.FromPolygons(verts, faces)
    rays = []
    for i in range(32):
        z = (i+.5)/16 - 1
        r = sqrt(1-z*z)
        rays.append(V((r*cos(i*2.4), r*sin(i*2.4), z)))
    for part in parts:
        mesh = part.mesh
        paint = mesh.color_attributes.new("Skin", "FLOAT_COLOR", "POINT")
        for v, (r, g, b, w) in zip(mesh.vertices, part.dyes):
            n = v.normal
            start = v.co + n*.002
            shade = 0
            for ray in rays:
                incidence = ray.dot(n)
                if incidence > .1:
                    d = tree.ray_cast(start, ray, reach)[3]
                    if d is not None:
                        shade += incidence*(1-d/reach)
            gain = (1-min(.59, .094*shade))*(.94 + .06*n.z)
            paint.data[v.index].color = (r*gain, g*gain, b*gain, w)


for species, form in measurements().items():
    animal = Animal(species, form)
    print(species, sum(len(p.verts) for p in animal.parts), "vertices")

bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_vertex_color="ACTIVE",
                          export_yup=True, export_animations=False, export_texcoords=False)
print(OUT.name, OUT.stat().st_size, "bytes")
