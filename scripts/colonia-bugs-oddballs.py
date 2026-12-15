"""Original bug figurines: Mesozoic oddities and the rest.

    blender --background --factory-startup --python-exit-code 1 --python scripts/colonia-bugs-oddballs.py -- --preview .scratch/oddballs/sheet.png

Writes client/src/colonia/assets/bugs-oddballs.glb. Every model is named bug_<kind> (kind with - replaced by _), and the
game picks it up by that name (client/src/colonia/units3d.js). See colonia_bugkit.py for the parts and conventions.
Kinds: tailed-spider, debris-larva, eyespots, clock-mantis, time-tick, horn-fly, triangle-head, tube-fly, jurassic-spider, springtail, pelican-spider, trapdoor-spider, walking-briar, flytrap-wasp, dracula-tick, sky-hook.
"""

import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from colonia_bugkit import Bug, coat, finish  # noqa: E402
from colonia_kit import Vector, only_names, reset_scene  # noqa: E402


def panel(b, pts, thick, role):
    """Mirrored slab pair whose front face points up regardless of the order the points were given in."""
    p = [Vector(q) for q in pts]
    normal = Vector((0, 0, 0))
    for i in range(len(p)):
        a, c = p[i], p[(i + 1) % len(p)]
        normal += Vector(((a.y - c.y) * (a.z + c.z), (a.z - c.z) * (a.x + c.x), (a.x - c.x) * (a.y + c.y)))
    if normal.z < 0:
        p = p[::-1]
    b.wings(p, role, thick)


def quad_pt(q, u, v):
    """Point on a wing patch (front-root, front-tip, back-tip, back-root), u along the span, v across the chord."""
    a, b, c, d = (Vector(p) for p in q)
    return a.lerp(b, u).lerp(d.lerp(c, u), v)


def tailed_spider():
    """Tailed spider: eight long legs, a pair of pedipalps, a striped abdomen and a whip tail."""
    b = Bug("bug_tailed_spider")
    b.blob(-0.36, -0.06, 0.15, 0.22, 0.08, "mid", peak=0.45, steps=2)                          # cephalothorax
    b.blob(-0.10, 0.34, 0.19, 0.28, 0.07, coat(back=["mid", "light", "mid", "light"]), peak=0.4)   # abdomen
    b.limb([(0, 0.32, 0.16), (0, 0.46, 0.19), (0, 0.58, 0.28)], [0.04, 0.03, 0.016], "pale", sides=4)   # tail
    b.eyes((0.05, -0.33, 0.19), 0.03)
    b.eyes((0.10, -0.29, 0.17), 0.022)
    b.pair(lambda: b.limb([(0.06, -0.35, 0.12), (0.11, -0.44, 0.15), (0.09, -0.50, 0.10)], [0.028, 0.03, 0.02], "dark"))   # pedipalps
    b.legs([(0.12, -0.28, 0.10), (0.14, -0.21, 0.10), (0.14, -0.14, 0.10), (0.12, -0.08, 0.10)],
           reach=0.27, lift=0.1, r=0.024, angles=(-60, -22, 18, 55))
    b.m.anchor("head", (0, -0.22, 0.22))
    return b.m


def debris_larva():
    """Debris larva: a fat grub in a travelling case of sticks and pebbles strapped to its back."""
    b = Bug("bug_debris_larva")
    b.chain(-0.24, 0.46, 4, 0.16, 0.30, 0.05, coat(back=["mid", "light", "mid", "light"], flank="mid", under="dark"),
            n=8, flat=0.5, taper=(0.85, 0.95), arch=0.05, steps=1)                                   # grub segments
    b.blob(-0.46, -0.20, 0.115, 0.17, 0.03, "light", peak=0.4, steps=1)                            # head
    b.eyes((0.075, -0.37, 0.115), 0.028)
    b.legs([(0.085, -0.15, 0.07), (0.09, 0.0, 0.07), (0.09, 0.15, 0.07)], reach=0.13, lift=0.035, r=0.024, angles=(-45, 5, 50))
    # the debris case: sticks, splinters and a couple of pebbles piled on its back
    b.spike((0.04, 0.02, 0.33), (0.15, 0.17, 0.60), 0.038, "pale")
    b.spike((-0.06, 0.18, 0.33), (-0.17, 0.38, 0.56), 0.034, "mid")
    b.spike((0.03, 0.30, 0.30), (0.09, 0.52, 0.46), 0.030, "dark")
    b.spike((-0.05, -0.06, 0.31), (-0.14, -0.20, 0.52), 0.030, "light")
    b.ball((0.065, 0.25, 0.35), (0.07, 0.08, 0.055), "pale", segs=5, rings=2)
    b.ball((-0.055, 0.07, 0.36), (0.06, 0.07, 0.05), "dark", segs=5, rings=2)
    b.m.anchor("head", (0, -0.30, 0.17))
    return b.m


def eyespots():
    """Eyespots: a lacewing flyer with four spread wings, each carrying a big staring eyespot."""
    b = Bug("bug_eyespots")
    b.blob(-0.46, -0.26, 0.10, 0.17, 0.07, "light", n=6, peak=0.5, steps=1)                         # head
    b.blob(-0.28, 0.12, 0.11, 0.19, 0.06, "mid", n=6, peak=0.45, steps=1)                           # thorax
    b.blob(0.08, 0.44, 0.085, 0.17, 0.06, coat(back=["mid", "light", "mid"], flank="mid", under="dark", n=6),
           n=6, peak=0.4, steps=2)                                                                  # abdomen
    b.eyes((0.065, -0.37, 0.16), (0.045, 0.045, 0.04), segs=5, rings=2)
    b.antennae((0.035, -0.42, 0.20), [(0.10, -0.56, 0.34), (0.20, -0.68, 0.40)], r=0.018, role="dark")
    b.legs([(0.08, -0.20, 0.10), (0.09, -0.08, 0.10), (0.08, 0.04, 0.10)], reach=0.24, lift=0.07, r=0.02, angles=(-52, -4, 42))
    fore = [(0.06, -0.20, 0.18), (0.50, -0.34, 0.32), (0.62, -0.02, 0.34), (0.14, 0.08, 0.20)]
    hind = [(0.08, -0.02, 0.18), (0.46, -0.10, 0.28), (0.44, 0.22, 0.30), (0.10, 0.18, 0.20)]
    b.wings(fore, "light", thick=0.016)
    b.wings(hind, "light", thick=0.016)
    # big eyespots filling each wing: a pale ring, a dark iris and a pale glint
    for q, R, r2, r3 in ((fore, 0.125, 0.075, 0.030), (hind, 0.090, 0.052, 0.022)):
        p0 = quad_pt(q, 0.55, 0.5)
        a, c1, c2, d = (Vector(p) for p in q)
        n = (c1 - a).cross(d - a)
        n = (n if n.z > 0 else -n).normalized()
        for depth, r, role in ((-0.004, R, "pale"), (0.7 * R - 0.004, r2, "eye"), (0.7 * R + 0.7 * r2 - 0.004, r3, "pale")):
            b.pair(lambda depth=depth, r=r, role=role: b.spot(p0 + n * (depth + r * 0.25), r, role, normal=n))
    b.m.anchor("head", (0, -0.36, 0.17))
    return b.m


def clock_mantis():
    """Clock mantis: a mantis with a round pronotum for a dial and its forelegs as yellow clock hands."""
    b = Bug("bug_clock_mantis")
    b.blob(-0.02, 0.46, 0.15, 0.26, 0.07, coat(back=["mid", "light", "mid", "light"], flank="mid", under="dark"),
           peak=0.35, steps=2)                                                                     # abdomen
    b.blob(-0.26, 0.06, 0.09, 0.22, 0.08, "dark", n=6, peak=0.5, steps=1)                           # thorax under the dial
    # dial-like pronotum: a tilted disc
    top_c = Vector((0, -0.24, 0.285))
    axis = Vector((0, -0.04, 0.085)).normalized()
    b.m.cyl(top_c - axis * 0.085, top_c, 0.25, "light", sides=10)
    n = Vector((0, -0.426, 0.905))
    dial = lambda x, y: Vector((x, y, 0.285 + 0.471 * (y + 0.24)))
    # hour ticks
    for x, y in ((0.19, -0.24), (-0.19, -0.24), (0, -0.43), (0, -0.05)):
        b.spot(dial(x, y) + n * 0.004, 0.03, "mid", normal=n, h=0.03)
    # clock hands (the raptorial forelegs), hinged at the centre of the dial
    hub = dial(0, -0.24) + n * 0.02
    b.limb([hub, dial(-0.07, -0.39) + n * 0.02, dial(-0.15, -0.56) + n * 0.02], [0.034, 0.026, 0.010], "pale", sides=4)
    b.limb([dial(-0.07, -0.41) + n * 0.02, dial(-0.02, -0.46) + n * 0.02], [0.024, 0.006], "pale", sides=3)  # minute-hand barb
    b.limb([hub, dial(0.10, -0.33) + n * 0.02, dial(0.23, -0.42) + n * 0.02], [0.038, 0.028, 0.014], "pale", sides=4)
    b.limb([dial(0.12, -0.35) + n * 0.02, dial(0.16, -0.29) + n * 0.02], [0.024, 0.006], "pale", sides=3)   # hour-hand barb
    b.ball(hub + n * 0.01, (0.045, 0.045, 0.03), "dark", segs=6, rings=2)
    # head and big eyes
    b.ball((0, -0.60, 0.17), (0.105, 0.095, 0.085), "mid", segs=6, rings=3)
    b.eyes((0.085, -0.64, 0.20), (0.055, 0.05, 0.058), segs=5, rings=2)
    b.antennae((0.04, -0.67, 0.20), [(0.10, -0.76, 0.32), (0.18, -0.80, 0.40)], r=0.018, role="dark")
    b.legs([(0.10, 0.04, 0.12), (0.12, 0.16, 0.12)], reach=0.32, lift=0.12, r=0.024, angles=(-25, 35))
    b.m.anchor("head", (0, -0.60, 0.26))
    return b.m


def time_tick():
    """Time tick: a round eight-legged tick wound up like a pocket watch, key and all."""
    b = Bug("bug_time_tick")
    b.ball((0, 0.10, 0.15), (0.27, 0.30, 0.145), "mid", segs=10, rings=3)                          # round body
    b.ball((0, 0.10, 0.22), (0.19, 0.22, 0.085), "light", segs=8, rings=2)                         # lighter scutum
    b.ball((0, -0.26, 0.11), (0.10, 0.085, 0.075), "dark", segs=6, rings=2)                        # head
    b.eyes((0.055, -0.32, 0.13), 0.026)
    b.jaws((0.035, -0.33, 0.08), (0.05, -0.40, 0.07), (0.03, -0.44, 0.05), 0.022, "dark")
    b.pair(lambda: b.limb([(0.06, -0.30, 0.09), (0.14, -0.36, 0.07), (0.18, -0.42, 0.03)], [0.024, 0.022, 0.014], "dark"))
    b.legs([(0.20, -0.12, 0.12), (0.24, -0.02, 0.12), (0.24, 0.14, 0.12), (0.20, 0.26, 0.12)],
           reach=0.20, lift=0.05, r=0.03, angles=(-55, -20, 20, 55))
    # wind-up key on its back
    b.m.cyl((0, 0.13, 0.27), (0, 0.13, 0.40), 0.032, "pale", sides=6)
    b.m.box((0, 0.13, 0.46), (0.20, 0.055, 0.10), "pale")
    b.ball((0.085, 0.13, 0.46), (0.062, 0.062, 0.062), "pale", segs=5, rings=2)
    b.ball((-0.085, 0.13, 0.46), (0.062, 0.062, 0.062), "pale", segs=5, rings=2)
    b.m.anchor("head", (0, -0.26, 0.19))
    return b.m


def horn_fly():
    """Horn fly: a bluebottle with a long yellow unicorn horn curving off its head."""
    b = Bug("bug_horn_fly")
    b.blob(0.02, 0.46, 0.17, 0.30, 0.10, coat(back=["mid", "mid", "light", "mid"], flank="mid", under="dark"),
           peak=0.35, steps=2)                                                                     # abdomen
    b.blob(-0.24, 0.08, 0.15, 0.31, 0.10, "mid", peak=0.5, steps=2)                                 # thorax
    b.ball((0, -0.34, 0.24), (0.13, 0.11, 0.12), "light", segs=6, rings=3)                         # head
    b.eyes((0.10, -0.37, 0.27), (0.055, 0.06, 0.07), segs=6, rings=2)                              # big compound eyes
    b.horn((0, -0.36, 0.34), (0, -0.80, 0.54), 0.055, "pale", bend=(0, -0.04, 0.11), sides=4, tip_scale=0.12)
    b.wings([(0.10, -0.10, 0.32), (0.42, -0.06, 0.36), (0.40, 0.40, 0.34), (0.10, 0.32, 0.32)], "light", thick=0.018)
    b.legs([(0.12, -0.16, 0.14), (0.14, -0.04, 0.14), (0.12, 0.08, 0.14)], reach=0.22, lift=0.08, r=0.026, angles=(-45, 0, 45))
    b.m.anchor("head", (0, -0.36, 0.36))
    return b.m


def triangle_head():
    """Triangle head: a tiny insect whose large flat triangular head is all eyes and antennae."""
    b = Bug("bug_triangle_head")
    b.m.prism([(-0.26, 0.05), (0.0, -0.36), (0.26, 0.05)], 0.20, 0.27, "light")                    # triangular head plate
    b.eyes((0.21, 0.0, 0.30), (0.06, 0.055, 0.055), segs=6, rings=2)                                # eyes on the wide corners
    b.antennae((0.055, -0.12, 0.27), [(0.20, -0.34, 0.42), (0.44, -0.44, 0.48)], r=0.022, role="dark", club=0.05, club_role="pale")
    b.blob(-0.08, 0.22, 0.085, 0.20, 0.06, "mid", n=6, peak=0.5, steps=1)                           # thorax
    b.blob(0.18, 0.52, 0.115, 0.24, 0.05, coat(back=["mid", "light", "mid"], flank="mid", under="dark", n=6),
           n=6, peak=0.4, steps=2)                                                                  # abdomen
    b.legs([(0.07, -0.06, 0.10), (0.08, 0.02, 0.10), (0.08, 0.10, 0.10)], reach=0.26, lift=0.10, r=0.02, angles=(-55, -10, 40))
    b.m.anchor("head", (0, -0.10, 0.27))
    return b.m


def tube_fly():
    """Tube fly: a scorpionfly with a long yellow tube proboscis and a scorpion's tail cocked behind it."""
    b = Bug("bug_tube_fly")
    b.blob(-0.24, 0.10, 0.13, 0.26, 0.08, "mid", n=6, peak=0.5, steps=1)                            # thorax
    b.chain(-0.02, 0.44, 3, 0.115, 0.24, 0.07, coat(back=["mid", "light", "mid"], flank="mid", under="dark", n=6),
            n=6, taper=(1.0, 0.8), steps=1)                                                          # abdomen
    # scorpion tail curling up and over the back
    b.limb([(0, 0.42, 0.15), (0, 0.58, 0.20), (0, 0.62, 0.36), (0, 0.52, 0.46)], [0.055, 0.048, 0.038, 0.026], "mid", sides=4)
    b.spike((0, 0.52, 0.46), (0, 0.36, 0.42), 0.03, "pale")
    # four wings held high
    b.wings([(0.07, -0.18, 0.22), (0.56, -0.32, 0.42), (0.66, -0.06, 0.42), (0.09, 0.0, 0.24)], "light", thick=0.016)
    b.wings([(0.07, 0.0, 0.22), (0.44, -0.02, 0.36), (0.52, 0.22, 0.38), (0.09, 0.20, 0.24)], "light", thick=0.016)
    b.ball((0, -0.30, 0.17), (0.095, 0.08, 0.075), "light", segs=6, rings=2)                        # head
    b.eyes((0.07, -0.335, 0.20), (0.04, 0.036, 0.04), segs=5, rings=2)
    b.antennae((0.04, -0.34, 0.23), [(0.10, -0.48, 0.30), (0.16, -0.58, 0.30)], r=0.016, role="dark")
    # long tube proboscis drooping forward
    b.limb([(0, -0.35, 0.13), (0, -0.50, 0.11), (0, -0.64, 0.07), (0, -0.72, 0.042)], [0.048, 0.040, 0.032, 0.026], "pale", sides=5)
    b.legs([(0.09, -0.14, 0.10), (0.10, -0.04, 0.10), (0.09, 0.06, 0.10)], reach=0.24, lift=0.08, r=0.022, angles=(-50, -5, 40))
    b.m.anchor("head", (0, -0.30, 0.25))
    return b.m


def jurassic_spider():
    """Jurassic spider: a big, heavy-bodied spider with thick legs and a great round abdomen."""
    b = Bug("bug_jurassic_spider")
    b.blob(-0.38, -0.02, 0.20, 0.24, 0.06, "light", peak=0.45, steps=1)                            # cephalothorax
    surf = b.blob(0.0, 0.56, 0.29, 0.42, 0.06, coat(back=["mid", "light", "mid", "light"], flank="mid", under="dark"),
                  peak=0.42, steps=3)                                                             # abdomen
    b.pair(lambda: b.on(surf, 0.11, 0.20, 0.065))                                                  # accent spots
    b.pair(lambda: b.on(surf, 0.08, 0.38, 0.045))
    b.eyes((0.07, -0.33, 0.19), 0.035)
    b.eyes((0.13, -0.27, 0.18), 0.025)
    b.jaws((0.04, -0.38, 0.09), (0.05, -0.45, 0.09), (0.04, -0.49, 0.05), 0.028, "dark")
    b.pair(lambda: b.limb([(0.08, -0.36, 0.12), (0.14, -0.46, 0.14), (0.11, -0.53, 0.06)], [0.032, 0.034, 0.02], "dark"))
    b.legs([(0.16, -0.30, 0.12), (0.19, -0.22, 0.12), (0.19, -0.14, 0.12), (0.17, -0.06, 0.12)],
           reach=0.30, lift=0.12, r=0.036, angles=(-55, -18, 18, 55))
    b.m.anchor("head", (0, -0.22, 0.24))
    return b.m


def springtail():
    """Springtail: a plump little hopper with a pink forked springing tail tucked under its back end."""
    b = Bug("bug_springtail")
    b.chain(-0.26, 0.30, 4, 0.15, 0.31, 0.05, coat(back=["light", "mid", "light", "mid"], flank="mid", under="dark"),
            n=6, taper=(0.85, 0.9), arch=0.07, steps=1)                                           # banded segments
    b.ball((0, -0.34, 0.15), (0.115, 0.10, 0.095), "light", segs=6, rings=2)                       # head
    b.eyes((0.06, -0.41, 0.17), 0.028)
    b.antennae((0.05, -0.39, 0.22), [(0.10, -0.50, 0.34), (0.16, -0.58, 0.42)], r=0.022, role="dark", club=0.03, club_role="dark")
    b.legs([(0.10, -0.14, 0.09), (0.12, -0.04, 0.09), (0.11, 0.06, 0.09)], reach=0.15, lift=0.04, r=0.024, angles=(-45, 5, 50))
    # forked furcula: two pink prongs springing out behind
    b.pair(lambda: b.limb([(0.035, 0.24, 0.10), (0.14, 0.42, 0.15), (0.25, 0.60, 0.23)], [0.05, 0.038, 0.022], "pale", sides=4))
    b.m.anchor("head", (0, -0.36, 0.24))
    return b.m


def pelican_spider():
    """Pelican spider: a small spider on a long neck with huge red jaws hanging like a pelican's bill."""
    b = Bug("bug_pelican_spider")
    b.blob(0.06, 0.46, 0.16, 0.26, 0.08, coat(back=["mid", "light", "mid"], flank="mid", under="dark"),
           peak=0.4, steps=2)                                                                     # abdomen
    b.blob(-0.08, 0.14, 0.13, 0.24, 0.08, "dark", n=6, peak=0.5, steps=1)                          # thorax
    b.limb([(0, 0.02, 0.19), (0, -0.28, 0.36), (0, -0.46, 0.44)], [0.085, 0.06, 0.055], "light", sides=5)   # long neck
    b.ball((0, -0.52, 0.46), (0.075, 0.085, 0.07), "light", segs=6, rings=2)                        # small head
    b.eyes((0.06, -0.55, 0.50), 0.032)
    b.jaws((0.055, -0.52, 0.42), (0.13, -0.62, 0.27), (0.045, -0.66, 0.07), 0.055, "pale", sides=4) # huge pelican jaws
    b.pair(lambda: b.limb([(0.06, -0.48, 0.42), (0.12, -0.54, 0.38), (0.13, -0.58, 0.32)], [0.024, 0.02, 0.012], "dark"))
    b.legs([(0.10, 0.0, 0.12), (0.12, 0.08, 0.12), (0.13, 0.16, 0.12), (0.13, 0.24, 0.12)],
           reach=0.36, lift=0.12, r=0.025, angles=(-55, -15, 20, 55))
    b.m.anchor("head", (0, -0.52, 0.54))
    return b.m


def trapdoor_spider():
    """Trapdoor spider: stout, bristly and suspicious, with the round lid of its burrow propped open behind it."""
    b = Bug("bug_trapdoor_spider")
    b.blob(-0.38, 0.02, 0.20, 0.24, 0.07, "light", n=6, peak=0.45, steps=1)                        # cephalothorax
    b.blob(0.02, 0.50, 0.27, 0.36, 0.07, coat(back=["mid", "light", "mid"], flank="mid", under="dark", n=6),
           n=6, peak=0.42, steps=2)                                                               # fat abdomen
    b.eyes((0.07, -0.33, 0.20), 0.038, segs=5, rings=2)
    b.jaws((0.05, -0.38, 0.12), (0.07, -0.44, 0.08), (0.05, -0.46, 0.015), 0.04, "dark")
    b.legs([(0.16, -0.28, 0.12), (0.19, -0.20, 0.12), (0.19, -0.12, 0.12), (0.17, -0.04, 0.12)],
           reach=0.24, lift=0.10, r=0.036, angles=(-55, -18, 18, 55))
    # bristles on the abdomen
    b.spikes([(0.21, 0.16, 0.30), (0.16, 0.36, 0.27)], (0.06, 0.03, 0.09), 0.02, "dark")
    # the round burrow door, hinged at the ground and propped open behind it
    n = Vector((0, -0.574, 0.819))
    e2 = Vector((0, 0.819, 0.574))
    c = Vector((0, 0.50, 0.035)) + e2 * 0.17
    b.m.cyl(c - n * 0.018, c + n * 0.018, 0.17, "mid", sides=8)
    b.spot(c + n * 0.018, 0.075, "pale", normal=n, h=0.02)
    b.m.box((0, 0.50, 0.06), (0.18, 0.07, 0.05), "dark", rot=(40, 0, 0))                           # hinge
    b.m.anchor("head", (0, -0.22, 0.24))
    return b.m


def walking_briar():
    """Walking briar: a spiny spider that is mostly thorns, each knee sprouting its own orange prickle."""
    b = Bug("bug_walking_briar")
    b.blob(-0.34, 0.02, 0.17, 0.22, 0.08, "light", peak=0.45, steps=1)                             # cephalothorax
    b.blob(0.02, 0.42, 0.21, 0.32, 0.08, coat(back=["mid", "light", "mid"], flank="mid", under="dark"),
           peak=0.45, steps=2)                                                                    # abdomen
    b.eyes((0.06, -0.30, 0.19), 0.03)
    b.eyes((0.11, -0.25, 0.18), 0.022)
    b.jaws((0.04, -0.34, 0.12), (0.06, -0.40, 0.09), (0.04, -0.43, 0.05), 0.03, "dark")
    # thorn crown on the back
    b.spike((0, 0.09, 0.31), (0, 0.15, 0.58), 0.036, "pale")
    b.spike((0, 0.26, 0.29), (0, 0.36, 0.52), 0.032, "pale")
    b.spikes([(0.11, 0.08, 0.27), (0.13, 0.22, 0.26)], (0.11, 0.03, 0.17), 0.028, "pale")
    # thorny legs
    for root, knee, foot, thorn in (
        ((0.13, -0.26, 0.11), (0.30, -0.42, 0.26), (0.40, -0.52, 0.01), (0.07, -0.05, 0.13)),
        ((0.15, -0.18, 0.11), (0.38, -0.22, 0.26), (0.50, -0.26, 0.01), (0.06, -0.02, 0.14)),
        ((0.15, -0.10, 0.11), (0.38, -0.04, 0.26), (0.50, 0.04, 0.01), (0.06, 0.02, 0.14)),
        ((0.13, -0.02, 0.11), (0.30, 0.14, 0.25), (0.42, 0.30, 0.01), (0.07, 0.06, 0.12)),
    ):
        b.pair(lambda r=root, k=knee, f=foot, th=thorn: (b.leg(r, k, f, r=0.026, tip=0.45),
                                                        b.spike(k, Vector(k) + Vector(th), 0.022, "pale")))
    b.m.anchor("head", (0, -0.20, 0.22))
    return b.m


def flytrap_wasp():
    """Flytrap wasp: a banded wasp whose head is two toothed clam-shell lobes with a red lure inside."""
    b = Bug("bug_flytrap_wasp")
    b.blob(-0.26, 0.06, 0.14, 0.26, 0.10, "dark", peak=0.5, steps=1)                               # thorax
    b.m.cyl((0, 0.04, 0.16), (0, 0.18, 0.17), 0.045, "dark", sides=5)                              # waist
    b.blob(0.14, 0.58, 0.17, 0.30, 0.10, coat(back=["light", "mid", "light"], flank="light", under="dark"),
           peak=0.3, steps=2)                                                                     # banded abdomen
    b.spike((0, 0.56, 0.18), (0, 0.76, 0.12), 0.05, "pale")                                        # stinger
    b.wings([(0.10, -0.10, 0.28), (0.50, -0.10, 0.42), (0.54, 0.26, 0.42), (0.12, 0.14, 0.30)], "light", thick=0.016)
    b.legs([(0.10, -0.18, 0.12), (0.12, -0.08, 0.12), (0.11, 0.02, 0.12)], reach=0.26, lift=0.08, r=0.024, angles=(-50, 0, 45))
    b.m.cyl((0, -0.25, 0.21), (0, -0.38, 0.29), 0.055, "dark", sides=5)                            # head stalk
    b.eyes((0.055, -0.375, 0.29), 0.032)                                                           # eyes at the base of the trap

    def lobe(cy, cz, tilt, teeth_dir, lure):
        mk = b.m.mark()
        b.m.ball((0, 0, 0), (0.20, 0.23, 0.045), "light", segs=6, rings=2)
        for tx, ty in ((0, -0.23), (0.11, -0.20), (-0.11, -0.20), (0.18, -0.11), (-0.18, -0.11)):
            b.m.cone((tx, ty, teeth_dir * 0.01), (tx, ty - 0.015, teeth_dir * 0.16), 0.032, "light", sides=3)
        if lure:
            b.m.ball((0, -0.03, 0.028), (0.125, 0.155, 0.045), "pale", segs=6, rings=2)
        b.m.rotate("X", tilt, pivot=(0, 0, 0), mark=mk)
        b.m.move((0, cy, cz), mark=mk)

    lobe(-0.58, 0.40, -34, -1, False)                                                              # upper lobe, lifted
    lobe(-0.58, 0.24, 8, 1, True)                                                                  # lower lobe with red lure
    b.m.anchor("head", (0, -0.58, 0.46))
    return b.m


def dracula_tick():
    """Dracula tick: a round, hunched tick in a high collar with two long yellow fangs."""
    b = Bug("bug_dracula_tick")
    b.ball((0, 0.10, 0.16), (0.28, 0.31, 0.16), lambda p: "light" if p.z < -0.1 else "mid", segs=10, rings=3)  # fat round body, pale belly
    b.ball((0, 0.13, 0.25), (0.22, 0.25, 0.10), "dark", segs=8, rings=2)                           # dark cape over the back
    b.ball((0, -0.28, 0.12), (0.10, 0.09, 0.085), "dark", segs=6, rings=2)                         # head
    b.eyes((0.06, -0.34, 0.15), 0.026)
    # high collar
    b.wings([(0.05, -0.20, 0.16), (0.26, -0.12, 0.20), (0.22, -0.04, 0.44), (0.06, -0.10, 0.40)], "dark", thick=0.03)
    # long fangs
    b.jaws((0.05, -0.35, 0.11), (0.075, -0.42, 0.07), (0.04, -0.45, 0.005), 0.036, "pale", sides=4)
    b.pair(lambda: b.limb([(0.07, -0.33, 0.08), (0.13, -0.38, 0.07), (0.14, -0.42, 0.04)], [0.022, 0.02, 0.012], "dark"))
    b.legs([(0.20, -0.12, 0.12), (0.25, -0.02, 0.12), (0.25, 0.12, 0.12), (0.20, 0.24, 0.12)],
           reach=0.22, lift=0.06, r=0.032, angles=(-55, -20, 20, 55))
    b.m.anchor("head", (0, -0.28, 0.20))
    return b.m


def sky_hook():
    """Sky hook: a giant griffinfly with four long aqua wings whose tips end in orange hooks."""
    b = Bug("bug_sky_hook")
    b.chain(-0.02, 0.62, 5, 0.075, 0.22, 0.10, coat(back=["mid", "light", "mid", "light", "mid"], flank="mid", under="dark", n=6),
            n=6, taper=(1.15, 0.7), steps=1)                                                        # long abdomen
    b.blob(-0.34, 0.04, 0.135, 0.28, 0.10, "mid", n=6, peak=0.5, steps=2)                          # thorax
    b.ball((0, -0.38, 0.23), (0.11, 0.085, 0.10), "dark", segs=6, rings=2)                          # head
    b.eyes((0.095, -0.40, 0.26), (0.075, 0.065, 0.075), segs=6, rings=2)                           # huge eyes
    # forewings and hindwings: long sickles swept forward at the tip
    b.wings([(0.07, -0.22, 0.28), (0.43, -0.34, 0.33), (0.76, -0.46, 0.37), (0.80, -0.30, 0.36), (0.43, -0.17, 0.32), (0.07, -0.06, 0.28)],
            "light", thick=0.016)
    b.wings([(0.07, -0.02, 0.26), (0.42, -0.12, 0.30), (0.72, -0.04, 0.34), (0.74, 0.10, 0.34), (0.40, 0.20, 0.30), (0.07, 0.24, 0.26)],
            "light", thick=0.016)
    b.pair(lambda: b.spike((0.71, -0.42, 0.365), (0.69, -0.62, 0.41), 0.046, "pale"))              # orange wing-tip hooks
    b.pair(lambda: b.spike((0.70, 0.0, 0.34), (0.69, -0.19, 0.385), 0.04, "pale"))
    b.legs([(0.09, -0.26, 0.12), (0.11, -0.18, 0.12), (0.11, -0.10, 0.12)], reach=0.20, lift=0.05, r=0.022, angles=(-65, -40, -15))
    b.m.anchor("head", (0, -0.36, 0.32))
    return b.m


def build():
    models = [
        tailed_spider(),
        debris_larva(),
        eyespots(),
        clock_mantis(),
        time_tick(),
        horn_fly(),
        triangle_head(),
        tube_fly(),
        jurassic_spider(),
        springtail(),
        pelican_spider(),
        trapdoor_spider(),
        walking_briar(),
        flytrap_wasp(),
        dracula_tick(),
        sky_hook(),
    ]
    return models


if __name__ == "__main__":
    reset_scene()
    finish(build(), "bugs-oddballs.glb")
