"""uv run --python 3.11 --no-project --with bpy==4.5.3 --with "numpy<2" python scripts/mine-support.py"""
import json
from pathlib import Path

import bpy
import bmesh

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bm = bmesh.new()
# Paint is multiplied by the shaft's timber colour at runtime.
palette = ['e1bb8c', 'fff2cf', 'b69977', '9299a1', 'e3d4aa']


def timber(outline, depth, paint):
    """Extrude a front elevation in millimetres. The viewer can approach either side."""
    a, b = [[bm.verts.new((x/1000, z/1000, h/1000)) for x, h in outline] for z in [-depth, depth]]
    for row in (a, b):
        bm.faces.new(row).material_index = paint
    for i in range(len(a)):
        bm.faces.new([a[i-1], a[i], b[i], b[i-1]]).material_index = 2 if paint < 3 else paint


for side in [-1, 1]:
    def part(points, depth, paint):
        timber([(side*x, y) for x, y in points], depth, paint)

    part([(918, 0), (1080, 0), (1096, 2410), (910, 2410)], 80, 0)
    part([(405, 2410), (596, 2410), (923, 2083), (923, 1892)], 68, 1)
    for y in [145, 1980]:
        part([(902, y), (1098, y), (1098, y+112), (902, y+112)], 94, 3)
        # Flush diamond rivets, with no hidden box faces.
        for z in [-.095, .095]:
            face = bm.faces.new([bm.verts.new((side*x/1000, z, (y+h)/1000))
                                 for x, h in [(967,56), (1000,23), (1033,56), (1000,89)]])
            face.material_index = 4
            face.normal_update()
            if face.normal.y * z < 0:
                face.normal_flip()
timber([(-1100, 2400), (1100, 2400), (1100, 2590), (-1100, 2590)], 100, 0)
bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces if f.material_index != 4])
mesh = bpy.data.meshes.new('Shaft support')
bm.to_mesh(mesh)
bm.free()
obj = bpy.data.objects.new(mesh.name, mesh)
bpy.context.collection.objects.link(obj)
for color in palette:
    mat = bpy.data.materials.new(color)
    mat.diffuse_color = [*((c/255)**2.2 for c in bytes.fromhex(color)), 1]
    mesh.materials.append(mat)

# Export flat triangles directly so the mine can build synchronously without a model loader.
positions, paint = [], []
for triangle in mesh.loop_triangles:
    for index in triangle.vertices:
        v = mesh.vertices[index].co
        positions.extend(round(c*1000) for c in (v.x, v.z, -v.y))
    paint.append(triangle.material_index)
out = root / 'client/src/mines/shaftSupport.js'
with out.open('w') as file:
    file.write('// Blender bake from scripts/mine-support.py. Millimetres, one paint slot per triangle.\n')
    for key, data in [('palette', palette), ('positions', positions), ('paint', paint)]:
        file.write(f'export const {key} = {json.dumps(data, separators=(",", ":"))};\n')
(root / '.scratch').mkdir(exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(root / '.scratch/shaft-support.blend'))
