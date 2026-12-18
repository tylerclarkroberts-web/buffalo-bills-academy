"""Shared Blender mesh builder, contact bake and byte-packed vertex colors."""
from math import pi, tau, sin, cos, sqrt
import json
import struct

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

paint = bpy.data.materials.new('Pintura')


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
