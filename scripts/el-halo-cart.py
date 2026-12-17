"""blender -b -t 2 -P scripts/el-halo-cart.py
Open ore skip and a separate wheel for the moving mine railway.
Indexed millimetres, grouped by finish like el-halo-valve.py.
"""
import bpy
import json
from math import pi
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
parts = {}


def add(finish):
    obj = bpy.context.object
    vertices, indices = parts.setdefault(finish, ([], []))
    offset = len(vertices) // 3
    for vertex in obj.data.vertices:
        x, y, z = obj.matrix_world @ vertex.co
        vertices.extend(round(v * 1000) for v in (x, z, -y))
    for tri in obj.data.loop_triangles:
        indices.extend(offset + i for i in tri.vertices)


def plate(finish, xyz, size, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz, rotation=rotation)
    obj = bpy.context.object
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    rim = obj.modifiers.new('rolled edge', 'BEVEL')
    rim.width = .009
    bpy.ops.object.modifier_apply(modifier=rim.name)
    add(finish)


def pin(finish, xyz, radius, depth, n=8):
    bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=radius, depth=depth,
                                       location=xyz, rotation=(0, pi/2, 0))
    add(finish)


plate('iron', (0, 0, .39), (.81, 1.43, .1))
for side in (-1, 1):
    pin('iron', (0, side*.48, .251), .056, .96)
    plate('ochre', (side*.436, 0, .724), (.035, 1.42, .644), (0, side*.165, 0))
    plate('iron', (side*.492, 0, 1.036), (.064, 1.52, .057))
    plate('rust', (0, side*.718, .727), (.93, .042, .65))
    plate('iron', (0, side*.726, 1.036), (1.02, .074, .064))
    plate('brass', (0, side*.744, .83), (.87, .026, .072))
    for x in (-.386, .386):
        plate('strap', (x, side*.764, .719), (.064, .026, .608))
        for z in (.49, .717, .948):
            bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=.019, depth=.025,
                                               location=(x, side*.786, z), rotation=(pi/2, 0, 0))
            add('rivet')
    plate('iron', (0, side*.686, .465), (.83, .041, .09))
    plate('iron', (0, side*.76, .45), (.44, .14, .11))
    for y in (-.647, 0, .647):
        plate('rust', (side*.47, y, .72), (.05, .073, .656), (0, side*.165, 0))
        for h in (.48, .92):
            pin('brass', (side*(.50+(h-.72)*.165), y, h), .026, .025)
    plate('iron', (side*.32, 0, .315), (.075, 1.55, .086))

# The local +X side faces out. A red spoke makes the rolling motion visible.
pin('tread', (0, 0, 0), .147, .083, 14)
pin('tread', (-.05, 0, 0), .168, .022, 14)
pin('hub', (.054, 0, 0), .061, .062)
for i in range(3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(.046, 0, 0), rotation=(i*pi/3, 0, 0))
    bpy.context.object.scale = (.017, .239, .021)
    bpy.context.view_layer.update()
    add('hub')

target = Path(__file__).resolve().parents[1] / 'client/src/mines/elhalo/assets/cart.json'
target.write_text(json.dumps(parts, separators=(',', ':')) + '\n')
