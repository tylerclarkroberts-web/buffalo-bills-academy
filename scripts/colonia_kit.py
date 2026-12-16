"""Shared low-poly modelling kit for Colonia's original Blender assets.

Model scripts run headless in Blender 4.5 from the repository root, for example:
    blender --background --factory-startup --python-exit-code 1 --python scripts/colonia-bugs.py -- --preview .scratch/bugs.png

Authoring conventions
- Blender space: +Z up, the model's front faces -Y (it becomes +Z in glTF / three.js).
- Size is arbitrary: the bake normalizes every model so its largest extent is 1, its base sits at y = 0 and X/Z are centred.
- Colours are roles. Each Model declares an ordered {role: '#rrggbb'}; the bake keeps that order for the colour
  slices and the game recolours slices by role name (see client/src/colonia/meshes3d.js).
- Faces are counter-clockwise seen from outside. Primitives check themselves (Model.STRICT) so a winding slip
  fails the build instead of showing up as a hole in the game.
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

TAU = math.tau
ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "client" / "src" / "colonia" / "assets"


def hex_srgb(value):
    """'#rrggbb' -> (r, g, b) floats in sRGB, the space Blender's colour attributes are authored in."""
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) / 255 for i in (0, 2, 4))


def frame(z, phase=0.0):
    """Unit vectors x, y with x cross y == z; phase rotates the pair around z."""
    z = Vector(z).normalized()
    helper = Vector((1, 0, 0)) if abs(z.x) < 0.9 else Vector((0, 1, 0))
    x = (helper - z * helper.dot(z)).normalized()
    y = z.cross(x)
    if phase:
        c, s = math.cos(phase), math.sin(phase)
        x, y = x * c + y * s, y * c - x * s
    return x, y


def rot_matrix(rot):
    """(rx, ry, rz) degrees, applied X then Y then Z."""
    if not rot:
        return Matrix.Identity(4)
    rx, ry, rz = (math.radians(a) for a in rot)
    return Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(ry, 4, "Y") @ Matrix.Rotation(rx, 4, "X")


def reset_scene():
    """Start from an empty scene so nothing from Blender's startup file ends up in an export or a preview."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def script_args():
    """Arguments after '--' on the Blender command line."""
    return sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def preview_path():
    """--preview <png> on the command line, or None."""
    args = script_args()
    return Path(args[args.index("--preview") + 1]).resolve() if "--preview" in args else None


def only_names():
    """--only a,b,c on the command line, or None."""
    args = script_args()
    return set(args[args.index("--only") + 1].split(",")) if "--only" in args else None


class Model:
    """A named mesh built from primitives, with one role (colour) per face."""

    STRICT = True

    def __init__(self, name, roles):
        self.name = name
        self.roles = dict(roles)  # insertion order is the baked slice order
        self.verts: list[Vector] = []
        self.faces: list[tuple] = []
        self.frole: list[str] = []
        self.marks: dict[str, object] = {}
        self.ground = True  # False for models that float or are carried: no ground plane in their occlusion bake
        self.obj = None

    # ------------------------------------------------------------ low level
    def v(self, p):
        self.verts.append(Vector(p))
        return len(self.verts) - 1

    def vs(self, pts):
        return [self.v(p) for p in pts]

    def f(self, idx, role):
        if role not in self.roles:
            raise KeyError(f"{self.name}: role {role!r} is not declared")
        self.faces.append(tuple(idx))
        self.frole.append(role)

    def _r(self, role, *args):
        if callable(role):
            return role(*args)
        if isinstance(role, (list, tuple)):  # one role per band
            return role[args[0]]
        return role

    def _closed(self, v0, f0):
        """A primitive added since (v0, f0) must enclose positive volume, i.e. face outwards."""
        if not self.STRICT:
            return
        vol = 0.0
        for idx in self.faces[f0:]:
            a = self.verts[idx[0]]
            for k in range(1, len(idx) - 1):
                vol += a.dot(self.verts[idx[k]].cross(self.verts[idx[k + 1]]))
        if vol <= 1e-12:
            raise ValueError(f"{self.name}: primitive at vertex {v0} is inside-out, open or degenerate")

    def mark(self):
        """(vertex count, face count) now; pass to mirror() to mirror everything added since."""
        return (len(self.verts), len(self.faces))

    def anchor(self, name, p):
        """Name a point on the model (Blender axes) that the game lines things up with, e.g. 'summit'."""
        self.marks[name] = tuple(float(c) for c in p)
        return self

    def extent(self, name, value):
        """Name a length on the model, e.g. the radius of its footprint."""
        self.marks[name] = float(value)
        return self

    # ------------------------------------------------------------ primitives
    def box(self, c, s, role, rot=None):
        """Box centred on c with full size s=(sx, sy, sz); rot=(rx, ry, rz) degrees about its centre."""
        v0, f0 = self.mark()
        hx, hy, hz = (d / 2 for d in s)
        m = Matrix.Translation(c) @ rot_matrix(rot)
        idx = self.vs([m @ Vector((sx * hx, sy * hy, sz * hz))
                       for sz in (-1, 1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        for quad in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            self.f([idx[i] for i in quad], role)
        self._closed(v0, f0)

    def cyl(self, p0, p1, r0, role, r1=None, sides=6, caps=(True, True), phase=0.0):
        """Frustum from p0 (radius r0) to p1 (radius r1, default r0)."""
        v0, f0 = self.mark()
        p0, p1 = Vector(p0), Vector(p1)
        axis = p1 - p0
        if axis.length < 1e-9:
            raise ValueError(f"{self.name}: cyl with zero length")
        x, y = frame(axis, phase)
        r1 = r0 if r1 is None else r1
        ring = lambda c, r: [c + (x * math.cos(TAU * j / sides) + y * math.sin(TAU * j / sides)) * r for j in range(sides)]
        a, b = self.vs(ring(p0, r0)), self.vs(ring(p1, r1))
        for j in range(sides):
            k = (j + 1) % sides
            self.f((a[j], a[k], b[k], b[j]), role)
        if caps[0]:
            self.f(a[::-1], role)
        if caps[1]:
            self.f(b, role)
        self._closed(v0, f0)

    def cone(self, p0, tip, r, role, sides=6, phase=0.0):
        """Cone with its base (radius r) at p0 and its point at tip."""
        v0, f0 = self.mark()
        p0, tip = Vector(p0), Vector(tip)
        x, y = frame(tip - p0, phase)
        a = self.vs([p0 + (x * math.cos(TAU * j / sides) + y * math.sin(TAU * j / sides)) * r for j in range(sides)])
        t = self.v(tip)
        for j in range(sides):
            k = (j + 1) % sides
            self.f((a[j], a[k], t), role)
        self.f(a[::-1], role)
        self._closed(v0, f0)

    def ball(self, c, r, role, segs=8, rings=4, rot=None):
        """Ellipsoid centred on c with radii r=(rx, ry, rz). role may be callable(p) with p the face centre
        on the unit sphere (x right, y back, z up), e.g. lambda p: 'shell' if p.z > -0.2 else 'belly'."""
        v0, f0 = self.mark()
        m = Matrix.Translation(c) @ rot_matrix(rot) @ Matrix.Diagonal((r[0], r[1], r[2], 1.0))
        unit = [Vector((0, 0, 1))]
        top = self.v(m @ unit[0])
        rows = []
        for i in range(1, rings):
            th = math.pi * i / rings
            row = []
            for j in range(segs):
                unit.append(Vector((math.sin(th) * math.cos(TAU * j / segs), math.sin(th) * math.sin(TAU * j / segs), math.cos(th))))
                row.append(self.v(m @ unit[-1]))
            rows.append(row)
        unit.append(Vector((0, 0, -1)))
        bottom = self.v(m @ unit[-1])

        def face(idx):
            p = Vector((0, 0, 0))
            for i in idx:
                p += unit[i - v0]
            self.f(idx, self._r(role, p / len(idx)))

        for j in range(segs):
            k = (j + 1) % segs
            face((top, rows[0][j], rows[0][k]))
            face((bottom, rows[-1][k], rows[-1][j]))
        for i in range(len(rows) - 1):
            a, b = rows[i], rows[i + 1]
            for j in range(segs):
                k = (j + 1) % segs
                face((a[j], b[j], b[k], a[k]))
        self._closed(v0, f0)

    def rock(self, c, r, role, rng, segs=6, rings=3, rough=0.18, rot=None, floor=None):
        """Lumpy boulder: an ellipsoid whose vertices are pushed in and out by up to rough of its size.
        floor (a z height) flattens whatever would dip below it, so a rock can sit on the ground."""
        v0, _ = self.mark()
        self.ball(c, r, role, segs=segs, rings=rings, rot=rot)
        centre = Vector(c)
        for i in range(v0, len(self.verts)):
            p = centre + (self.verts[i] - centre) * (1 + rng.uniform(-rough, rough))
            if floor is not None and p.z < floor:
                p.z = floor
            self.verts[i] = p

    def loft(self, rings, role, caps=(True, True)):
        """Skin consecutive rings of equal length, each counter-clockwise seen from the far end.
        role may be a name, a list per band, or callable(band, j)."""
        v0, f0 = self.mark()
        rows = [self.vs(ring) for ring in rings]
        n = len(rows[0])
        if any(len(row) != n for row in rows):
            raise ValueError(f"{self.name}: loft rings differ in length")
        for b in range(len(rows) - 1):
            a, c = rows[b], rows[b + 1]
            for j in range(n):
                k = (j + 1) % n
                self.f((a[j], a[k], c[k], c[j]), self._r(role, b, j))
        if caps[0]:
            self.f(rows[0][::-1], self._r(role, 0, 0))
        if caps[1]:
            self.f(rows[-1], self._r(role, len(rows) - 2, 0))
        self._closed(v0, f0)

    def tube(self, path, r, role, sides=5, caps=(True, True), phase=0.0):
        """Sweep a circle along a polyline. r is a radius or one radius per path point."""
        pts = [Vector(p) for p in path]
        n = len(pts)
        radii = list(r) if isinstance(r, (list, tuple)) else [r] * n
        if len(radii) != n:
            raise ValueError(f"{self.name}: tube needs one radius per point")
        tans = []
        for i in range(n):
            t = pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]
            tans.append(t.normalized() if t.length > 1e-9 else Vector((0, 0, 1)))
        x, y = frame(tans[0], phase)
        rings = []
        for i in range(n):
            if i:
                q = tans[i - 1].rotation_difference(tans[i])
                x, y = (q @ x).normalized(), (q @ y).normalized()
            rings.append([pts[i] + (x * math.cos(TAU * j / sides) + y * math.sin(TAU * j / sides)) * radii[i]
                          for j in range(sides)])
        self.loft(rings, role, caps)

    def poly(self, pts, role):
        """One flat face, counter-clockwise seen from its visible side."""
        self.f(self.vs(pts), role)

    def plate(self, pts, thick, role):
        """Thin two-sided slab: pts counter-clockwise seen from the front, thickened away from the viewer."""
        v0, f0 = self.mark()
        pts = [Vector(p) for p in pts]
        normal = Vector((0, 0, 0))
        for i in range(len(pts)):
            a, b = pts[i], pts[(i + 1) % len(pts)]
            normal += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
        normal.normalize()
        top = self.vs(pts)
        bottom = self.vs([p - normal * thick for p in pts])
        self.f(top, role)
        self.f(bottom[::-1], role)
        for j in range(len(pts)):
            k = (j + 1) % len(pts)
            self.f((top[j], bottom[j], bottom[k], top[k]), role)
        self._closed(v0, f0)

    def prism(self, outline, z0, z1, role, cap_role=None):
        """Vertical extrusion of a counter-clockwise XY outline from z0 up to z1."""
        v0, f0 = self.mark()
        a = self.vs([(x, y, z0) for x, y in outline])
        b = self.vs([(x, y, z1) for x, y in outline])
        n = len(outline)
        for j in range(n):
            k = (j + 1) % n
            self.f((a[j], a[k], b[k], b[j]), role)
        self.f(b, cap_role or role)
        self.f(a[::-1], role)
        self._closed(v0, f0)

    def gable(self, c, s, h, role, along="x"):
        """Gable roof: base rectangle s=(sx, sy) centred on c, ridge h above it, running along x or y."""
        v0, f0 = self.mark()
        hx, hy = s[0] / 2, s[1] / 2
        m = Matrix.Translation(c) @ (Matrix.Rotation(math.pi / 2, 4, "Z") if along == "y" else Matrix.Identity(4))
        b = self.vs([m @ Vector(p) for p in ((-hx, -hy, 0), (hx, -hy, 0), (hx, hy, 0), (-hx, hy, 0))])
        r = self.vs([m @ Vector(p) for p in ((-hx, 0, h), (hx, 0, h))])
        for face in ((b[0], b[1], r[1], r[0]), (b[2], b[3], r[0], r[1]), (b[1], b[2], r[1]), (b[3], b[0], r[0]), (b[0], b[3], b[2], b[1])):
            self.f(face, role)
        self._closed(v0, f0)

    def hip(self, c, s, h, role, ridge=0.6, along="x"):
        """Hipped roof: base rectangle s=(sx, sy) centred on c, ridge h above it; ridge is its length as a
        fraction of the long side."""
        v0, f0 = self.mark()
        hx, hy = s[0] / 2, s[1] / 2
        rx = hx * ridge
        m = Matrix.Translation(c) @ (Matrix.Rotation(math.pi / 2, 4, "Z") if along == "y" else Matrix.Identity(4))
        b = self.vs([m @ Vector(p) for p in ((-hx, -hy, 0), (hx, -hy, 0), (hx, hy, 0), (-hx, hy, 0))])
        r = self.vs([m @ Vector(p) for p in ((-rx, 0, h), (rx, 0, h))])
        for face in ((b[0], b[1], r[1], r[0]), (b[2], b[3], r[0], r[1]), (b[1], b[2], r[1]), (b[3], b[0], r[0]), (b[0], b[3], b[2], b[1])):
            self.f(face, role)
        self._closed(v0, f0)

    # ------------------------------------------------------------ editing
    def xf(self, m, mark=None):
        """Apply a 4x4 matrix to the vertices added since mark (default: all)."""
        start = 0 if mark is None else mark[0]
        for i in range(start, len(self.verts)):
            self.verts[i] = m @ self.verts[i]

    def move(self, d, mark=None):
        self.xf(Matrix.Translation(d), mark)

    def rotate(self, axis, deg, pivot=(0, 0, 0), mark=None):
        p = Vector(pivot)
        self.xf(Matrix.Translation(p) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-p), mark)

    def scale(self, s, pivot=(0, 0, 0), mark=None):
        s = (s, s, s) if isinstance(s, (int, float)) else s
        p = Vector(pivot)
        self.xf(Matrix.Translation(p) @ Matrix.Diagonal((s[0], s[1], s[2], 1.0)) @ Matrix.Translation(-p), mark)

    def mirror(self, mark=None):
        """Mirror everything added since mark across the YZ plane (x -> -x), keeping faces outward."""
        v0, f0 = (0, 0) if mark is None else mark
        remap = {}
        for i in range(v0, len(self.verts)):
            p = self.verts[i]
            remap[i] = self.v((-p.x, p.y, p.z))
        for fi in range(f0, len(self.faces)):
            idx = self.faces[fi]
            if any(i < v0 for i in idx):
                raise ValueError(f"{self.name}: mirrored faces must only use vertices added since the mark")
            self.f(tuple(remap[i] for i in reversed(idx)), self.frole[fi])

    def add(self, other, m=None):
        """Append another Model's geometry (optionally transformed by a 4x4 matrix)."""
        base = len(self.verts)
        for p in other.verts:
            self.verts.append((m @ p) if m is not None else p.copy())
        for idx, role in zip(other.faces, other.frole):
            if role not in self.roles:
                self.roles[role] = other.roles[role]
            self.f(tuple(i + base for i in idx), role)

    # ------------------------------------------------------------ output
    def tris(self):
        return sum(len(idx) - 2 for idx in self.faces)

    def baked_verts(self):
        """Distinct (position, role) pairs: how many vertices the bake stores for this model."""
        seen = set()
        for idx, role in zip(self.faces, self.frole):
            for i in idx:
                p = self.verts[i]
                seen.add((round(p.x, 4), round(p.y, 4), round(p.z, 4), role))
        return len(seen)

    def bounds(self):
        lo = Vector((min(v.x for v in self.verts), min(v.y for v in self.verts), min(v.z for v in self.verts)))
        hi = Vector((max(v.x for v in self.verts), max(v.y for v in self.verts), max(v.z for v in self.verts)))
        return lo, hi

    def build(self):
        """Create the Blender object (once)."""
        if self.obj is not None:
            return self.obj
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([tuple(v) for v in self.verts], [], self.faces)
        mesh.update()
        if mesh.validate():
            raise ValueError(f"{self.name}: mesh.validate() had to repair the geometry")
        mesh.materials.append(material())
        pigment = mesh.color_attributes.new("Pigment", "BYTE_COLOR", "CORNER")
        cache = {role: hex_srgb(hexv) for role, hexv in self.roles.items()}
        for poly, role in zip(mesh.polygons, self.frole):
            r, g, b = cache[role]
            for i in poly.loop_indices:
                pigment.data[i].color_srgb = (r, g, b, 1.0)
        self.obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(self.obj)
        return self.obj


_MATERIAL = None


def material():
    global _MATERIAL
    if _MATERIAL is None:
        _MATERIAL = bpy.data.materials.new("ColoniaPigment")
        _MATERIAL.diffuse_color = (1, 1, 1, 1)
        _MATERIAL.roughness = 0.8
    return _MATERIAL


def export_glb(path, models):
    """Write the models as named nodes in one .glb plus a .json legend of their role order."""
    path = Path(path).resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    for model in models:
        model.build()
    legend = {}
    for m in models:
        # marks go to the game in glTF axes (x, z, -y), like the exported vertices
        marks = {k: ([v[0], v[2], -v[1]] if isinstance(v, tuple) else v) for k, v in m.marks.items()}
        legend[m.name] = {"roles": list(m.roles), "hex": list(m.roles.values()), "marks": marks}
        if not m.ground:
            legend[m.name]["ground"] = False
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_vertex_color="ACTIVE",
                              export_yup=True, export_animations=False, export_texcoords=False)
    path.with_suffix(".json").write_text(json.dumps(legend, indent=1) + "\n")
    total = sum(m.tris() for m in models)
    print(f"{path.name}: {len(models)} models, {total} triangles, {path.stat().st_size} bytes")
    for m in models:
        lo, hi = m.bounds()
        print(f"  {m.name:<24} {m.tris():>5} tris {m.baked_verts():>4} verts  roles={','.join(m.roles)}  size=({hi.x - lo.x:.2f}, {hi.y - lo.y:.2f}, {hi.z - lo.z:.2f})")
    return path


def render_sheet(path, models, cols=6, cell=200, yaw=45.0, pitch=33.0, labels=True):
    """Render a labelled contact sheet of normalized models with the game's camera angle (Workbench)."""
    path = Path(path).resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    pitch_r, yaw_r = math.radians(pitch), math.radians(yaw)
    # The game's camera sits in front of (-Y) and to the right (+X) of a model, looking down at `pitch`.
    cam_dir = Vector((math.cos(yaw_r) * math.cos(pitch_r), -math.sin(yaw_r) * math.cos(pitch_r), math.sin(pitch_r)))
    right = Vector((0, 0, 1)).cross(cam_dir).normalized()  # the camera's screen-right
    up = cam_dir.cross(right).normalized()
    fwd = Vector((up.x, up.y, 0)).normalized()  # along the ground, away from the camera
    sx, sy = 1.7, 1.9 / math.sin(pitch_r)
    rows = max(1, math.ceil(len(models) / cols))
    cols = min(cols, len(models))
    label_mat = bpy.data.materials.new("PreviewLabel")
    label_mat.diffuse_color = (1, 1, 1, 1)
    extras = []
    for i, model in enumerate(models):
        obj = model.build()
        lo, hi = model.bounds()
        size = max(hi - lo)
        obj.scale = (1 / size,) * 3
        pos = right * ((i % cols) * sx) + fwd * ((rows - 1 - i // cols) * sy)
        obj.location = pos + Vector((0, 0, -lo.z / size)) - Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, 0)) / size
        if labels:
            curve = bpy.data.curves.new(model.name + "-label", "FONT")
            curve.body = model.name
            curve.size = 0.125
            curve.align_x = "CENTER"
            curve.materials.append(label_mat)
            text = bpy.data.objects.new(model.name + "-label", curve)
            # Standing on the floor in front of the model, `drop` below its base on screen.
            drop, lift = 0.48, 0.075
            text.location = pos - fwd * ((drop + lift * math.cos(pitch_r)) / math.sin(pitch_r)) + Vector((0, 0, lift))
            text.rotation_euler = cam_dir.to_track_quat("Z", "Y").to_euler()
            bpy.context.collection.objects.link(text)
            extras.append(text)
    centre = right * ((cols - 1) * sx / 2) + fwd * ((rows - 1) * sy / 2) + up * 0.28
    floor_mesh = bpy.data.meshes.new("PreviewFloor")
    half = max(cols * sx, rows * sy) * 1.5
    floor_mesh.from_pydata([(-half, -half, 0), (half, -half, 0), (half, half, 0), (-half, half, 0)], [], [(0, 1, 2, 3)])
    floor_mesh.materials.append(material())
    tint = floor_mesh.color_attributes.new("Pigment", "BYTE_COLOR", "CORNER")
    for i in range(4):
        tint.data[i].color_srgb = (0.30, 0.35, 0.43, 1.0)
    floor = bpy.data.objects.new("PreviewFloor", floor_mesh)
    floor.location = Vector((centre.x, centre.y, -0.002))
    bpy.context.collection.objects.link(floor)
    cam = bpy.data.cameras.new("PreviewCam")
    cam.type = "ORTHO"
    px = cell / sx
    scene.render.resolution_x = round(cols * sx * px)
    scene.render.resolution_y = round(rows * (sy * math.sin(pitch_r)) * px)
    cam.ortho_scale = max(scene.render.resolution_x, scene.render.resolution_y) / px * 1.02
    cam.clip_end = 400
    cam_obj = bpy.data.objects.new("PreviewCam", cam)
    cam_obj.location = centre + cam_dir * 60
    cam_obj.rotation_euler = (-cam_dir).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    world = bpy.data.worlds.new("PreviewWorld")
    world.color = (0.055, 0.085, 0.15)
    scene.world = world
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = 1.4  # Workbench's studio light is dim next to the game's sun
    scene.render.film_transparent = False
    shading = scene.display.shading
    shading.light = "STUDIO"
    shading.color_type = "VERTEX"
    shading.show_shadows = True
    shading.shadow_intensity = 0.32
    shading.show_cavity = True
    shading.cavity_type = "BOTH"
    shading.cavity_ridge_factor = 0.6
    shading.cavity_valley_factor = 0.9
    shading.curvature_ridge_factor = 0.5
    shading.curvature_valley_factor = 0.9
    scene.display.light_direction = Vector((0.10, 0.79, 0.61)).normalized()  # the game's sun, in view space
    scene.display.render_aa = "8"
    scene.render.filepath = str(path)
    # Models that were built but are not on this sheet (export_glb builds them all) stay out of the picture
    shown = {m.obj for m in models if m.obj is not None}
    hidden = [o for o in bpy.data.objects if o.type == "MESH" and o not in shown and not o.hide_render]
    for obj in hidden:
        obj.hide_render = True
    bpy.ops.render.render(write_still=True)
    for obj in hidden:
        obj.hide_render = False
    for obj in extras:
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.objects.remove(floor, do_unlink=True)
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    print("preview", path, f"({len(models)} models)")
    return path


def bake_occlusion(verts, tris, ground=None, rays=48, distance=0.55, bias=0.004):
    """Per-vertex ambient occlusion in [0, 1] (0 = open sky, 1 = fully enclosed) for an indexed triangle mesh.
    Rays are cosine-weighted around each vertex normal and stop at distance; ground is the z of a floor plane
    that also occludes (None for models that do not stand on the ground)."""
    verts = [Vector(v) for v in verts]
    bvh = BVHTree.FromPolygons(verts, tris, all_triangles=True)
    normals = [Vector((0, 0, 0)) for _ in verts]
    for a, b, c in tris:
        n = (verts[b] - verts[a]).cross(verts[c] - verts[a])
        normals[a] += n
        normals[b] += n
        normals[c] += n
    local = []
    for k in range(rays):
        u = (k + 0.5) / rays
        phi = TAU * ((k * 0.61803398875) % 1.0)
        r = math.sqrt(u)
        local.append((r * math.cos(phi), r * math.sin(phi), math.sqrt(1 - u)))
    out = []
    for i, p in enumerate(verts):
        n = normals[i]
        if n.length < 1e-12:
            out.append(0.0)
            continue
        n.normalize()
        x, y = frame(n, (i * 0.7548776662) % 1.0 * TAU)
        o = p + n * bias
        occ = 0.0
        for lx, ly, lz in local:
            d = x * lx + y * ly + n * lz
            hit = bvh.ray_cast(o, d, distance)
            t = hit[3] if hit[0] is not None else None
            if ground is not None and d.z < -1e-6:
                tg = (ground - o.z) / d.z
                if tg > 0 and (t is None or tg < t):
                    t = tg
            if t is not None:
                occ += 1.0 - t / distance
        out.append(min(1.0, occ / rays))
    return out
