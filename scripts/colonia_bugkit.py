"""Shared parts for Colonia's original bug figurines (used by scripts/colonia-bugs-*.py).

A bug is a colonia_kit.Model that uses the five roles every bug shares:

    eye    the eyes (the game paints them near-black, or red for reapers)
    dark   legs, antennae, jaws, undersides (the species' darkest colour)
    mid    the shell: wing covers, abdomen, the main body colour
    light  head, shield, stripes, wing membranes (the species' lighter colour)
    pale   accent: spots, bands, lanterns, stingers (the species' accent colour)

The species palette is [outline, dark, shell, light, accent], so dark / mid / light / pale map to the last four.
Print the palettes of the kinds you model to see which role suits which part:
    node -e "import('./server/engine/creatures.js').then(m=>{for(const [id,s] of Object.entries(m.BY_ID))console.log(id,s.look.kind,JSON.stringify(s.look.pal))})"

Space: +Z up, the head faces -Y, the body runs along Y, feet stand on z = 0, x > 0 is one side (helpers mirror
the other). Sizes are relative: the bake scales every model so its largest extent is 1.

Budget: 220-320 triangles for a bug, 420 at most, and at most 256 distinct vertices (then the bake spends one
byte per index instead of two). export_glb prints both.

Example:
    b = Bug("bug_weevil")
    b.blob(-0.27, -0.05, 0.16, top=0.335, belly=0.12, role="dark")            # pronotum
    surf = b.blob(-0.08, 0.50, 0.23, top=0.38, belly=0.08, role="mid")        # wing covers; surf(x, y) is a point on them
    b.spot(surf(0.10, 0.15), 0.04)
    b.legs([(0.09, -0.22, 0.12), (0.12, -0.02, 0.11), (0.13, 0.20, 0.10)])
    b.m.anchor("head", (0, -0.30, 0.32))                                      # where a giant's hat sits
"""

from __future__ import annotations

import math

from colonia_kit import ASSETS, TAU, Model, Vector, export_glb, only_names, preview_path, render_sheet

ROLES = {"eye": "#101418", "dark": "#5b2a12", "mid": "#c2410c", "light": "#fb923c", "pale": "#fde68a"}


def section(y, w, top, belly, flat=0.55, n=8):
    """n points around a body cross-section at depth y, starting on the dorsal midline and running down the +X side.
    w: half-width; top / belly: heights of the back and the underside; flat: how full the lower half is (1 = ellipse,
    0.55 = a domed back over a flatter belly)."""
    hh = (top - belly) / (1 + flat)
    zc = belly + hh * flat
    pts = []
    for j in range(n):
        a = TAU * j / n
        c = math.cos(a)
        pts.append(Vector((w * math.sin(a), y, zc + hh * c * (1 if c > 0 else flat))))
    return pts


def coat(back="mid", flank=None, under="dark", n=8):
    """A role function for Bug.body / Bug.blob: back facets get `back`, the two side facets `flank` (default: back),
    the underside `under`. back and flank may be a list with one role per band to paint stripes across the back.
    With n = 8 the facets are 7,0 (back), 1,6 (flanks) and 2-5 (underside)."""
    def role(band, j):
        if j in (n - 1, 0):
            return back[band] if isinstance(back, (list, tuple)) else back
        if j in (n - 2, 1):
            f = back if flank is None else flank
            return f[band] if isinstance(f, (list, tuple)) else f
        return under
    return role


class Bug:
    """One bug figurine. Use b.m (the kit Model) for anything these helpers do not cover."""

    def __init__(self, name, roles=None):
        self.m = Model(name, roles or ROLES)

    # ------------------------------------------------------------ bodies
    def body(self, stations, role="mid", n=8, flat=0.55, caps=(True, True)):
        """Skin a row of cross-sections from front (-Y) to back (+Y).
        stations: [(y, half_width, top, belly[, flat]), ...]
        role: a name, a list with one role per band, or callable(band, j) (see coat)."""
        rings = [section(s[0], s[1], s[2], s[3], s[4] if len(s) > 4 else flat, n) for s in stations]
        self.m.loft(rings, role, caps)

    def blob(self, y0, y1, w, top, belly, role="mid", n=8, flat=0.55, peak=0.5, p=2.0, steps=3):
        """A rounded segment from y0 (front) to y1 (back), like a head, a shield or an abdomen.
        peak: where along it (0 = front, 1 = back) it is widest; p: 2 = elliptical, higher = boxier;
        steps: 3 gives four bands (76 triangles at n = 8), 2 gives three (60), 1 gives two (44).
        Returns surf(x, y), a function giving the point on its upper surface at that x and y."""
        hh = (top - belly) / (1 + flat)
        zc = belly + hh * flat
        stations = []
        for k in range(steps + 2):
            t = 0.07 + 0.86 * k / (steps + 1)
            x = (peak - t) / peak if t < peak else (t - peak) / (1 - peak)
            s = max(0.3, (1 - abs(x) ** p) ** (1 / p))
            stations.append((y0 + (y1 - y0) * t, w * s, zc + hh * s, zc - hh * flat * s))

        def surf(x, y):
            for a, c in zip(stations, stations[1:]):
                if a[0] <= y <= c[0]:
                    f = (y - a[0]) / (c[0] - a[0])
                    ww = a[1] + (c[1] - a[1]) * f
                    h2 = (a[2] - a[3] + (c[2] - c[3] - a[2] + a[3]) * f) / (1 + flat)
                    z0 = a[3] + (c[3] - a[3]) * f + h2 * flat
                    x = max(-ww, min(ww, x))
                    return Vector((x, y, z0 + h2 * math.sqrt(max(0.0, 1 - (x / ww) ** 2))))
            raise ValueError(f"{self.m.name}: y={y} is outside the blob {y0}..{y1}")

        self.body(stations, role, n, flat)
        return surf

    def chain(self, y0, y1, count, w, top, belly, role="mid", n=6, flat=0.6, taper=(1.0, 1.0), arch=0.0, steps=1):
        """A row of `count` overlapping segments from y0 (front) to y1 (back) for millipedes, trilobites, sea
        scorpions and the like. taper = (front, back) scale of the row; arch lifts its middle; steps=1 makes each
        segment a plain ring pair (20 triangles at n = 6), steps=2 a slightly bulging one (32).
        Returns [(y_centre, half_width, top, belly), ...] so legs and spines can be hung on each segment."""
        hh = (top - belly) / (1 + flat)
        zc = belly + hh * flat
        step = (y1 - y0) / count
        out = []
        for i in range(count):
            t = (i + 0.5) / count
            s = taper[0] + (taper[1] - taper[0]) * t
            dz = arch * math.sin(math.pi * t)
            ya, yb = y0 + (i - 0.12) * step, y0 + (i + 1.12) * step
            ww, tt, bb = w * s, zc + hh * s + dz, zc - hh * flat * s + dz
            if steps == 1:
                self.body([(ya, ww * 0.92, zc + (tt - zc) * 0.92, zc - (zc - bb) * 0.92), (yb, ww, tt, bb)], role, n, flat)
            else:
                ym = (ya + yb) / 2
                self.body([(ya, ww * 0.86, zc + (tt - zc) * 0.86, zc - (zc - bb) * 0.86), (ym, ww, tt, bb),
                           (yb, ww * 0.86, zc + (tt - zc) * 0.86, zc - (zc - bb) * 0.86)], role, n, flat)
            out.append((y0 + (i + 0.5) * step, ww, tt, bb))
        return out

    def ball(self, c, r, role="mid", segs=6, rings=3, rot=None):
        """Ellipsoid with radii r = (rx, ry, rz): 24 triangles at the default size, 8 with segs=4, rings=2."""
        self.m.ball(c, r, role, segs=segs, rings=rings, rot=rot)

    # ------------------------------------------------------------ mirrored pairs
    def pair(self, build):
        """Build parts on the +X side with build(), then mirror them to the other side."""
        mk = self.m.mark()
        build()
        self.m.mirror(mk)

    def eyes(self, c, r, segs=4, rings=2):
        """Mirrored eyes at c on the +X side. The default is an 8-triangle bead; segs=6, rings=3 makes a 24-triangle
        compound eye."""
        r = r if isinstance(r, (tuple, list)) else (r, r, r)
        self.pair(lambda: self.m.ball(c, r, "eye", segs=segs, rings=rings))

    def antennae(self, base, path, r=0.016, role="dark", club=None, club_role=None, sides=3):
        """Mirrored antennae from base through the points of path (+X side), tapering to half their thickness.
        club: radius of a bead at the tip."""
        def build():
            pts = [base, *path]
            self.m.tube(pts, [r * (1 - 0.5 * i / (len(pts) - 1)) for i in range(len(pts))], role, sides=sides)
            if club:
                self.m.ball(path[-1], (club, club, club), club_role or role, segs=4, rings=2)
        self.pair(build)

    def jaws(self, base, mid, tip, r, role="dark", sides=3):
        """Mirrored pincers through three points on the +X side."""
        self.pair(lambda: self.m.tube([base, mid, tip], [r, r * 0.8, r * 0.3], role, sides=sides))

    def spikes(self, bases, tip, r, role="dark", sides=3):
        """Mirrored cones: bases on the +X side, each pointing along the same offset tip."""
        def build():
            for base in bases:
                base = Vector(base)
                self.m.cone(base, base + Vector(tip), r, role, sides=sides)
        self.pair(build)

    def wings(self, pts, role="light", thick=0.012):
        """A mirrored pair of thin slabs through pts on the +X side (counter-clockwise seen from above)."""
        self.pair(lambda: self.m.plate(pts, thick, role))

    # ------------------------------------------------------------ single parts
    def limb(self, path, r, role="dark", sides=3):
        """A tube through the points of path. r: one radius or one radius per point."""
        self.m.tube(path, r, role, sides=sides)

    def leg(self, root, knee, foot, r=0.03, role="dark", tip=0.5):
        """One jointed leg (14 triangles)."""
        self.m.tube([root, knee, foot], [r, r * 0.85, r * tip], role, sides=3)

    def legs(self, roots, reach=0.2, lift=0.05, r=0.03, role="dark", angles=(-50, 0, 50)):
        """Walking legs in mirrored pairs, one pair per root (x, y, z) on the +X side.
        angles: degrees from straight out, negative toward the head, saying where each foot lands;
        lift: how far the knee rises above its root."""
        if len(roots) != len(angles):
            raise ValueError(f"{self.m.name}: legs() needs one angle per root")

        def build():
            for (x, y, z), deg in zip(roots, angles):
                a = math.radians(deg)
                dx, dy = math.cos(a), math.sin(a)
                self.leg((x, y, z), (x + dx * reach * 0.5, y + dy * reach * 0.5, z + lift),
                         (x + dx * reach, y + dy * reach, r * 0.4), r, role)
        self.pair(build)

    def spike(self, base, tip, r, role="dark", sides=3):
        """A cone from base to tip (4 triangles)."""
        self.m.cone(base, tip, r, role, sides=sides)

    def horn(self, base, tip, r, role="dark", bend=None, sides=4, tip_scale=0.25):
        """A tapering horn from base to tip, optionally bowed by the offset bend at its middle."""
        base, tip = Vector(base), Vector(tip)
        mid = (base + tip) / 2 + (Vector(bend) if bend else Vector((0, 0, 0)))
        self.m.tube([base, mid, tip], [r, r * 0.75, r * tip_scale], role, sides=sides)

    def wing(self, pts, role="light", thick=0.012):
        """A thin slab through pts (counter-clockwise seen from its visible side)."""
        self.m.plate(pts, thick, role)

    def spot(self, c, r, role="pale", normal=(0, 0, 1), h=None):
        """A low four-sided stud on a surface: dots, eyespots, lanterns. normal is the surface direction."""
        c, normal = Vector(c), Vector(normal).normalized()
        self.m.cone(c - normal * r * 0.25, c + normal * (r * 0.45 if h is None else h), r, role, sides=4, phase=math.pi / 4)

    def on(self, surf, x, y, r, role="pale"):
        """A stud on a blob's upper surface at (x, y), tilted to follow the surface (see blob)."""
        e = 0.01
        n = (surf(x + e, y) - surf(x - e, y)).cross(surf(x, y + e) - surf(x, y - e))
        self.spot(surf(x, y), r, role, n if n.z > 1e-9 else Vector((0, 0, 1)))


def finish(models, filename, cols=4, cell=320):
    """Write the models to client/src/colonia/assets/<filename> and, with --preview <png>, a contact sheet."""
    path = export_glb(ASSETS / filename, models)
    out = preview_path()
    if out:
        keep = only_names()  # --only a,b,c narrows the preview, never the export
        render_sheet(out, [m for m in models if not keep or m.name in keep], cols=cols, cell=cell)
    return path
