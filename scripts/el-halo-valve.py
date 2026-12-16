"""blender -b -t 2 -P scripts/el-halo-valve.py
A cast-iron riser, flanges and enamel handwheel, facing +Z in game.
Export indexed millimetres so the static room batch can light it at build time.
"""
import bpy
import json
from math import pi, sin, cos
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
parts = {}


def add(paint):
    obj = bpy.context.object
    verts, indices = parts.setdefault(paint, ([], []))
    offset = len(verts) // 3
    for vertex in obj.data.vertices:
        x, y, z = obj.matrix_world @ vertex.co
        verts.extend(round(v * 1000) for v in (x, z, -y))
    for tri in obj.data.loop_triangles:
        indices.extend(offset + i for i in tri.vertices)


def cylinder(paint, radius, length, center, angle=0, sides=10):
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius, depth=length,
                                       location=center, rotation=(angle, 0, 0))
    add(paint)


cylinder('iron', .086, 2.8, (0, 0, 0))
for side in (-1, 1):
    for height in (.27, .34, 1.35):
        cylinder('rust', .145, .052, (0, 0, height * side))
    for i in range(6):
        a = i * pi / 3
        cylinder('brass', .018, .16, (.118*cos(a), .118*sin(a), side*.305), sides=6)
bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=.165)
add('iron')
cylinder('brass', .054, .25, (0, -.195, 0), pi/2)
for i in range(3):
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=.019, depth=.43,
                                       location=(0, -.28, 0), rotation=(0, i*pi/3, 0))
    add('red')
bpy.ops.mesh.primitive_torus_add(major_segments=18, minor_segments=6, major_radius=.22,
                                minor_radius=.027, location=(0, -.28, 0), rotation=(pi/2, 0, 0))
add('red')
target = Path(__file__).resolve().parents[1] / 'client/src/mines/elhalo/assets/valve.json'
target.write_text(json.dumps(parts, separators=(',', ':')) + '\n')
