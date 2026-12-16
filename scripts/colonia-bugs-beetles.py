"""Original bug figurines: beetles and true bugs.

    blender --background --factory-startup --python-exit-code 1 --python scripts/bugs-beetles.py -- --preview .scratch/bugs-beetles.png

Writes client/src/colonia/assets/bugs-beetles.glb. Every model is named bug_<kind> (kind with - replaced by _), and the
game picks it up by that name (client/src/colonia/units3d.js). See colonia_bugkit.py for the parts and conventions.
Kinds: chafer, dung, longhorn, tiger, shield, weevil, darkling, ground, jewel, frogleg, pollen-beetle, amber-weevil, waterbug, assassin, hell-ant.
"""

import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from colonia_bugkit import Bug, coat, finish  # noqa: E402
from colonia_kit import only_names, reset_scene  # noqa: E402


def ring_roles(roles):
    """A body role function painting facet j with roles[j] along the whole length (lengthwise stripes)."""
    return lambda band, j: roles[j]


def weevil():
    """Snout beetle: a long down-curved rostrum with elbowed antennae, a round pronotum and domed wing covers."""
    b = Bug("bug_weevil")
    b.limb([(0, -0.32, 0.235), (0, -0.46, 0.225), (0, -0.58, 0.15)], [0.052, 0.04, 0.026], "dark", sides=4)   # rostrum
    b.ball((0, -0.30, 0.235), (0.10, 0.09, 0.085), "dark", segs=6, rings=3)                                    # head
    b.blob(-0.26, -0.04, 0.16, 0.335, 0.12, "dark", peak=0.45)                                                # pronotum
    surf = b.blob(-0.07, 0.50, 0.23, 0.385, 0.08, coat(back=["mid", "mid", "light", "mid"]), peak=0.4)         # wing covers
    b.on(surf, 0.10, 0.10, 0.04)
    b.on(surf, 0.11, 0.27, 0.04)
    b.eyes((0.078, -0.335, 0.265), 0.034)
    b.antennae((0.03, -0.46, 0.235), [(0.13, -0.50, 0.31), (0.21, -0.45, 0.38)], 0.016, club=0.034)
    b.legs([(0.09, -0.21, 0.12), (0.12, -0.01, 0.11), (0.13, 0.21, 0.10)], reach=0.2, lift=0.06, r=0.028)
    b.m.anchor("head", (0, -0.29, 0.32))
    return b.m


def trachelophorus():
    """Giraffe weevil: a very long neck holding a tiny head, red wing covers with a dark saddle."""
    b = Bug("bug_trachelophorus")
    b.limb([(0, -0.50, 0.28), (0, -0.58, 0.27), (0, -0.64, 0.235)], [0.032, 0.025, 0.018], "dark", sides=3)     # rostrum
    b.ball((0, -0.475, 0.50), (0.072, 0.065, 0.058), "dark", segs=6, rings=3)                                   # tiny head
    b.limb([(0, -0.10, 0.29), (0, -0.24, 0.43), (0, -0.42, 0.50)], [0.06, 0.046, 0.038], "dark", sides=4)       # long neck
    b.blob(-0.24, -0.04, 0.135, 0.365, 0.12, "dark", peak=0.45, n=8, steps=2)                                   # pronotum
    surf = b.blob(-0.07, 0.48, 0.24, 0.40, 0.08, coat(back=["light", "mid", "light", "light"]), peak=0.4)       # red wing covers
    b.on(surf, 0.11, 0.12, 0.042)
    b.on(surf, 0.12, 0.30, 0.042)
    b.eyes((0.055, -0.51, 0.525), 0.03)
    b.antennae((0.025, -0.58, 0.27), [(0.10, -0.62, 0.33), (0.17, -0.58, 0.39)], 0.014, club=0.03)
    b.legs([(0.10, -0.21, 0.12), (0.12, -0.01, 0.11), (0.13, 0.21, 0.10)], reach=0.22, lift=0.07, r=0.028)
    b.m.anchor("head", (0, -0.475, 0.55))
    return b.m


def chafer():
    """Flower chafer: stout oval scarab with a golden clypeal horn curving up off the front of the head."""
    b = Bug("bug_chafer")
    b.horn((0, -0.39, 0.25), (0, -0.50, 0.54), 0.05, "light", bend=(0, -0.10, 0.04), sides=4)                 # upward clypeal horn
    b.blob(-0.44, -0.24, 0.135, 0.29, 0.09, "dark", n=6, steps=1)                                              # head
    surf_p = b.blob(-0.30, -0.03, 0.25, 0.38, 0.10, "mid", peak=0.45, n=8, steps=2)                            # pronotum
    surf = b.blob(-0.07, 0.52, 0.29, 0.43, 0.08, coat(back=["light", "light", "mid"]), peak=0.42, n=8, steps=2)  # wing covers
    b.on(surf, 0.11, 0.14, 0.045, "pale")
    b.on(surf, 0.14, 0.32, 0.04, "pale")
    b.eyes((0.112, -0.36, 0.24), 0.036)
    b.antennae((0.11, -0.37, 0.21), [(0.22, -0.43, 0.25), (0.28, -0.35, 0.28)], 0.016, club=0.032, club_role="pale")
    b.legs([(0.14, -0.21, 0.13), (0.19, -0.02, 0.12), (0.19, 0.22, 0.11)], reach=0.24, lift=0.05, r=0.033, angles=(-45, 5, 45))
    b.m.anchor("head", (0, -0.35, 0.30))
    return b.m


def polyphylla():
    """Polyphylla chafer: hornless, stout oval scarab with marbled wing covers and big fan antennae."""
    b = Bug("bug_polyphylla")
    b.blob(-0.44, -0.24, 0.135, 0.29, 0.09, "dark", n=6, steps=1)                                              # head
    surf_p = b.blob(-0.30, -0.03, 0.25, 0.38, 0.10, "mid", peak=0.45, n=8, steps=2)                            # pronotum
    b.on(surf_p, 0.15, -0.19, 0.045, "pale")
    surf = b.blob(-0.07, 0.52, 0.29, 0.43, 0.08, coat(back=["light", "mid", "light", "mid"]), peak=0.42, n=8, steps=3)  # marbled wing covers
    b.on(surf, 0.11, 0.08, 0.042, "pale")
    b.on(surf, 0.13, 0.27, 0.042, "pale")
    b.eyes((0.112, -0.36, 0.24), 0.036)

    def antennae():
        b.m.tube([(0.10, -0.37, 0.22), (0.20, -0.46, 0.34)], [0.02, 0.017], "dark", sides=3)                  # fan stalk
        pivot = (0.21, -0.47, 0.35)
        for dx, dy, dz in ((0.16, -0.08, -0.05), (0.19, -0.04, 0.04), (0.16, 0.03, 0.12), (0.07, 0.07, 0.17)):
            b.m.cone((pivot[0] - dx * 0.15, pivot[1] - dy * 0.15, pivot[2] - dz * 0.15),
                     (pivot[0] + dx, pivot[1] + dy, pivot[2] + dz), 0.032, "pale", sides=3)                  # fan lamellae
    b.pair(antennae)
    b.legs([(0.14, -0.21, 0.13), (0.19, -0.02, 0.12), (0.19, 0.22, 0.11)], reach=0.24, lift=0.05, r=0.033, angles=(-45, 5, 45))
    b.m.anchor("head", (0, -0.35, 0.30))
    return b.m


def dung():
    """Phanaeus dung beetle: round compact dome, a tall horn sweeping up and back, broad shovel forelegs."""
    b = Bug("bug_dung")
    b.horn((0, -0.42, 0.20), (0, -0.14, 0.64), 0.052, "light", bend=(0, -0.17, 0.05), sides=4)                 # tall horn
    b.blob(-0.46, -0.26, 0.13, 0.22, 0.08, "dark", n=6, steps=1)                                               # head
    b.blob(-0.28, -0.03, 0.25, 0.40, 0.08, "mid", peak=0.5, n=8, steps=2)                                      # pronotum
    surf = b.blob(-0.06, 0.44, 0.28, 0.43, 0.06, coat(back=["mid", "light", "mid"]), peak=0.42, n=8, steps=2)
    b.on(surf, 0.10, 0.16, 0.045, "pale")
    b.on(surf, 0.11, 0.31, 0.04, "pale")
    b.eyes((0.11, -0.37, 0.20), 0.032)
    b.antennae((0.09, -0.40, 0.17), [(0.18, -0.44, 0.19), (0.22, -0.39, 0.21)], 0.014, club=0.03, club_role="pale")

    def fore():
        b.leg((0.15, -0.24, 0.12), (0.31, -0.37, 0.15), (0.41, -0.49, 0.055), r=0.045, tip=0.7)
        b.wing([(0.31, -0.50, 0.075), (0.38, -0.75, 0.075), (0.66, -0.57, 0.075), (0.41, -0.42, 0.075)], "dark", 0.06)  # shovel fan
    b.pair(fore)
    b.legs([(0.18, -0.01, 0.11), (0.18, 0.20, 0.10)], reach=0.24, lift=0.07, r=0.033, angles=(10, 50))
    b.m.anchor("head", (0, -0.36, 0.26))
    return b.m


def longhorn():
    """Macrodontia longhorn: long body, very long antennae swept back, enormous toothed mandibles."""
    b = Bug("bug_longhorn")
    b.blob(-0.47, -0.28, 0.13, 0.28, 0.08, "dark", n=6, steps=1)                                               # head
    b.blob(-0.32, -0.06, 0.21, 0.34, 0.08, "light", peak=0.5, n=6, steps=2)                                    # pronotum
    b.blob(-0.09, 0.60, 0.21, 0.36, 0.08, coat(back="mid", flank="light", under="dark"), peak=0.35, n=8, steps=3)  # wing covers

    def jaws():
        b.m.tube([(0.09, -0.44, 0.16), (0.24, -0.58, 0.16), (0.11, -0.73, 0.14)], [0.055, 0.05, 0.025], "pale", sides=4)
        b.m.cone((0.205, -0.545, 0.17), (0.07, -0.58, 0.17), 0.03, "pale", sides=3)                             # tooth
        b.m.cone((0.185, -0.65, 0.15), (0.06, -0.655, 0.15), 0.026, "pale", sides=3)                            # tooth
    b.pair(jaws)
    b.eyes((0.112, -0.40, 0.225), 0.036)
    b.antennae((0.10, -0.38, 0.24), [(0.30, -0.46, 0.36), (0.46, -0.12, 0.42), (0.45, 0.30, 0.38), (0.35, 0.68, 0.28)], 0.032)
    b.legs([(0.11, -0.24, 0.12), (0.15, -0.04, 0.11), (0.15, 0.24, 0.10)], reach=0.28, lift=0.08, r=0.03, angles=(-50, 0, 50))
    b.m.anchor("head", (0, -0.38, 0.30))
    return b.m


def tiger():
    """Manticora tiger beetle: big head with huge white sickle jaws, bulging eyes, long running legs."""
    b = Bug("bug_tiger")
    b.ball((0, -0.37, 0.25), (0.185, 0.14, 0.125), "mid", segs=6, rings=3)                                      # big head
    b.jaws((0.11, -0.46, 0.235), (0.29, -0.62, 0.235), (0.05, -0.78, 0.18), 0.06, "pale")
    b.blob(-0.25, -0.03, 0.19, 0.33, 0.10, "light", peak=0.5, n=8, steps=2)                                    # pronotum
    surf = b.blob(0.0, 0.48, 0.22, 0.36, 0.08, coat(back="mid", flank="light", under="dark"), peak=0.42, n=8, steps=2)  # wing covers
    b.on(surf, 0.10, 0.26, 0.055, "pale")
    b.eyes((0.145, -0.40, 0.29), 0.06, segs=6, rings=3)
    b.antennae((0.08, -0.46, 0.25), [(0.20, -0.56, 0.35), (0.29, -0.48, 0.43)], 0.018)
    b.legs([(0.11, -0.18, 0.12), (0.14, 0.02, 0.11), (0.14, 0.24, 0.10)], reach=0.36, lift=0.11, r=0.031, angles=(-55, -5, 45))
    b.m.anchor("head", (0, -0.36, 0.36))
    return b.m


def shield():
    """Shield bug: broad flat shield body, small head, and a big triangular scutellum on the back."""
    b = Bug("bug_shield")
    b.blob(-0.38, -0.36, 0.075, 0.185, 0.075, "dark", n=6, steps=1)                                            # small head
    surf_p = b.blob(-0.34, -0.04, 0.36, 0.30, 0.08, coat(back="mid", flank="light", under="dark"), peak=0.5, p=2.6, n=8, steps=2, flat=0.45)  # pronotum shoulders
    surf = b.blob(-0.06, 0.52, 0.31, 0.27, 0.06, coat(back="mid", flank="light", under="dark"), peak=0.25, p=2.0, n=8, steps=2, flat=0.45)  # wing covers
    b.wing([(0, -0.20, 0.325), (0.20, 0.03, 0.275), (0, 0.38, 0.215)], "light", 0.07)                           # triangular scutellum
    b.on(surf, 0.17, 0.12, 0.05, "pale")
    b.on(surf, 0.17, 0.30, 0.05, "pale")
    b.on(surf_p, 0.21, -0.17, 0.05, "pale")
    b.eyes((0.075, -0.40, 0.19), 0.03)
    b.antennae((0.05, -0.42, 0.17), [(0.12, -0.50, 0.20), (0.20, -0.56, 0.20), (0.26, -0.62, 0.16)], 0.014)
    b.legs([(0.22, -0.18, 0.10), (0.26, 0.02, 0.09), (0.24, 0.20, 0.08)], reach=0.22, lift=0.06, r=0.03, angles=(-55, 0, 50))
    b.m.anchor("head", (0, -0.39, 0.20))
    return b.m


def darkling():
    """Darkling beetle: smooth oval body, pale rim along the flanks and grooves down the wing covers."""
    b = Bug("bug_darkling")
    b.ball((0, -0.35, 0.20), (0.11, 0.09, 0.08), "dark", segs=6, rings=3)                                       # head
    b.jaws((0.06, -0.40, 0.17), (0.12, -0.50, 0.16), (0.03, -0.56, 0.15), 0.028, "pale")
    b.blob(-0.30, -0.04, 0.20, 0.32, 0.10, coat(back="mid", flank="pale", under="dark"), peak=0.5, n=8, steps=2)  # pronotum
    groove = ring_roles(["mid", "light", "mid", "pale", "dark", "dark", "pale", "mid", "light", "mid"])
    b.blob(-0.07, 0.50, 0.25, 0.36, 0.08, groove, peak=0.4, n=10, steps=2, flat=0.5)                            # grooved wing covers
    b.eyes((0.105, -0.37, 0.235), 0.036)
    b.antennae((0.07, -0.36, 0.23), [(0.17, -0.44, 0.28), (0.25, -0.40, 0.31)], 0.016)
    b.legs([(0.11, -0.20, 0.12), (0.14, 0.0, 0.11), (0.14, 0.22, 0.10)], reach=0.30, lift=0.09, r=0.03, angles=(-50, 0, 45))
    b.m.anchor("head", (0, -0.35, 0.30))
    return b.m


def ground():
    """Bombardier beetle: orange head and narrow pronotum, dark wing covers with pale blots, and a pointed spray tip."""
    b = Bug("bug_ground")
    b.ball((0, -0.34, 0.21), (0.10, 0.09, 0.08), "dark", segs=6, rings=3)                                       # head
    b.blob(-0.28, -0.10, 0.14, 0.33, 0.11, "mid", peak=0.45, n=6, steps=2)                                      # pronotum
    surf = b.blob(-0.11, 0.40, 0.20, 0.35, 0.08, "light", peak=0.4, n=8, steps=2)                               # wing covers
    b.on(surf, 0.09, 0.05, 0.048, "pale")
    b.on(surf, 0.10, 0.21, 0.048, "pale")
    b.limb([(0, 0.38, 0.14), (0, 0.52, 0.15)], [0.075, 0.055], "mid", sides=4)                                  # abdomen vent
    b.spike((0, 0.50, 0.15), (0, 0.66, 0.23), 0.038, "pale", sides=4)                                           # pointed spray tip
    b.eyes((0.085, -0.37, 0.24), 0.03)
    b.antennae((0.06, -0.38, 0.24), [(0.16, -0.46, 0.30), (0.23, -0.42, 0.36)], 0.015)
    b.legs([(0.08, -0.20, 0.13), (0.11, 0.0, 0.12), (0.11, 0.20, 0.11)], reach=0.28, lift=0.08, r=0.028, angles=(-50, 0, 45))
    b.m.anchor("head", (0, -0.34, 0.30))
    return b.m


def photuris():
    """Firefly: a broad pale-tan shield pronotum over a small head, soft dark wing covers and a glowing lantern tail."""
    b = Bug("bug_photuris")
    b.ball((0, -0.39, 0.16), (0.075, 0.07, 0.055), "dark", segs=4, rings=2)                                     # small head
    surf_p = b.blob(-0.44, -0.12, 0.21, 0.30, 0.10, "light", peak=0.5, p=2.4, n=8, steps=2, flat=0.5)           # shield pronotum
    b.on(surf_p, 0.0, -0.28, 0.055, "mid")
    b.blob(-0.12, 0.38, 0.20, 0.30, 0.08, coat(back=["mid", "mid", "mid"], flank="light", under="dark"), peak=0.4, n=8, steps=2, flat=0.45)  # wing covers
    b.ball((0, 0.44, 0.16), (0.165, 0.15, 0.105), "pale", segs=6, rings=3)                                      # lantern tail
    b.eyes((0.068, -0.40, 0.19), 0.028)
    b.antennae((0.05, -0.40, 0.19), [(0.14, -0.50, 0.24), (0.22, -0.56, 0.28), (0.28, -0.60, 0.25)], 0.014)
    b.legs([(0.15, -0.20, 0.11), (0.17, 0.0, 0.10), (0.17, 0.20, 0.09)], reach=0.24, lift=0.07, r=0.028, angles=(-50, 0, 45))
    b.m.anchor("head", (0, -0.40, 0.24))
    return b.m


def jewel():
    """Jewel beetle: sleek elongated body, bright flank stripes down the wing covers and a sheen band at the shoulders."""
    b = Bug("bug_jewel")
    b.ball((0, -0.36, 0.19), (0.10, 0.095, 0.075), "dark", segs=6, rings=3)                                     # head
    surf_p = b.blob(-0.33, -0.06, 0.165, 0.30, 0.09, coat(back="mid", flank="pale", under="dark"), peak=0.5, n=8, steps=2)  # pronotum
    b.on(surf_p, 0.09, -0.19, 0.04, "light")
    b.blob(-0.09, 0.57, 0.20, 0.32, 0.08, coat(back=["light", "mid", "mid"], flank="pale", under="dark"), peak=0.35, n=8, steps=2)  # striped wing covers
    b.eyes((0.085, -0.39, 0.22), 0.032)
    b.antennae((0.07, -0.34, 0.23), [(0.15, -0.42, 0.27), (0.21, -0.46, 0.26)], 0.015)
    b.legs([(0.10, -0.20, 0.11), (0.13, 0.0, 0.10), (0.13, 0.22, 0.09)], reach=0.26, lift=0.07, r=0.028, angles=(-50, 0, 50))
    b.m.anchor("head", (0, -0.35, 0.28))
    return b.m


def frogleg():
    """Frog-legged leaf beetle: small elongated body, long clubbed antennae and huge swollen golden hind femora."""
    b = Bug("bug_frogleg")
    b.ball((0, -0.36, 0.20), (0.085, 0.11, 0.075), "dark", segs=6, rings=3)                                     # head
    b.blob(-0.31, -0.06, 0.14, 0.30, 0.10, "mid", peak=0.5, n=6, steps=2)                                      # pronotum
    surf = b.blob(-0.08, 0.40, 0.165, 0.33, 0.08, coat(back=["mid", "light", "mid"], flank="mid"), peak=0.4, n=8, steps=2)  # wing covers
    b.on(surf, 0.07, 0.20, 0.045, "pale")
    b.eyes((0.078, -0.38, 0.24), 0.045)
    b.antennae((0.05, -0.42, 0.22), [(0.14, -0.52, 0.29), (0.22, -0.60, 0.31), (0.28, -0.66, 0.26)], 0.016, club=0.03)

    def legs():
        b.leg((0.10, -0.22, 0.12), (0.20, -0.32, 0.16), (0.28, -0.42, 0.012), r=0.028)
        b.leg((0.12, -0.02, 0.11), (0.24, -0.02, 0.14), (0.33, -0.02, 0.012), r=0.026)
        b.ball((0.25, 0.19, 0.17), (0.12, 0.16, 0.13), "light", segs=6, rings=3, rot=(0, 0, -18))              # swollen hind femur
        b.leg((0.31, 0.31, 0.10), (0.35, 0.39, 0.065), (0.39, 0.47, 0.012), r=0.03)
    b.pair(legs)
    b.m.anchor("head", (0, -0.36, 0.30))
    return b.m


def pollen_beetle():
    """Pollen beetle: a small rounded orange beetle with big pale clubbed antennae."""
    b = Bug("bug_pollen_beetle")
    b.ball((0, -0.36, 0.19), (0.10, 0.08, 0.07), "dark", segs=6, rings=3)                                       # head
    b.blob(-0.30, -0.06, 0.22, 0.34, 0.10, "light", peak=0.45, n=8, steps=2)                                    # pronotum
    surf = b.blob(-0.06, 0.40, 0.28, 0.40, 0.08, "mid", peak=0.45, n=8, steps=2)                                # wing covers
    b.on(surf, 0.13, 0.11, 0.05, "pale")
    b.on(surf, 0.14, 0.25, 0.05, "pale")
    b.eyes((0.085, -0.385, 0.22), 0.03)
    b.antennae((0.08, -0.38, 0.21), [(0.16, -0.46, 0.28), (0.22, -0.48, 0.36)], 0.016, club=0.052, club_role="pale")
    b.legs([(0.14, -0.20, 0.12), (0.18, 0.0, 0.11), (0.18, 0.20, 0.10)], reach=0.24, lift=0.06, r=0.03, angles=(-50, 0, 45))
    b.m.anchor("head", (0, -0.36, 0.28))
    return b.m


def amber_weevil():
    """Amber weevil: a stout snout beetle with a short broad rostrum, elbowed clubbed antennae and pale studs."""
    b = Bug("bug_amber_weevil")
    b.limb([(0, -0.33, 0.20), (0, -0.51, 0.155)], [0.08, 0.055], "dark", sides=4)                               # short broad rostrum
    b.ball((0, -0.30, 0.235), (0.11, 0.10, 0.085), "dark", segs=6, rings=3)                                     # head
    b.blob(-0.26, -0.04, 0.19, 0.36, 0.10, "mid", peak=0.45, n=8, steps=2)                                      # pronotum
    surf = b.blob(-0.07, 0.45, 0.26, 0.40, 0.07, coat(back=["light", "mid", "mid"], flank="mid"), peak=0.42, n=8, steps=2)  # wing covers
    b.on(surf, 0.11, 0.15, 0.048, "pale")
    b.on(surf, 0.12, 0.29, 0.045, "pale")
    b.eyes((0.09, -0.32, 0.265), 0.032)
    b.antennae((0.04, -0.48, 0.18), [(0.15, -0.54, 0.27), (0.23, -0.46, 0.34)], 0.016, club=0.038, club_role="pale")
    b.legs([(0.11, -0.20, 0.12), (0.15, -0.02, 0.11), (0.16, 0.20, 0.10)], reach=0.24, lift=0.06, r=0.032, angles=(-45, 0, 45))
    b.m.anchor("head", (0, -0.30, 0.32))
    return b.m


def waterbug():
    """Giant water bug: flat oval body, short breathing tube at the tail, hooked forelegs and oar-shaped hind legs."""
    b = Bug("bug_waterbug")
    b.ball((0, -0.36, 0.14), (0.13, 0.10, 0.065), "dark", segs=6, rings=3)                                      # head
    b.blob(-0.28, 0.40, 0.34, 0.22, 0.06, coat(back="mid", flank="light", under="dark"), peak=0.45, n=8, steps=3, flat=0.5)  # flat oval body
    b.limb([(0, -0.44, 0.125), (0, -0.55, 0.09)], [0.035, 0.018], "dark", sides=3)                              # beak
    b.limb([(0, 0.28, 0.20), (0, 0.52, 0.38)], [0.06, 0.036], "dark", sides=4)                                   # breathing snorkel
    b.eyes((0.105, -0.38, 0.175), 0.05, segs=6, rings=3)
    b.antennae((0.06, -0.42, 0.11), [(0.14, -0.50, 0.10), (0.20, -0.54, 0.07)], 0.012)

    def legs():
        b.leg((0.13, -0.26, 0.11), (0.29, -0.33, 0.16), (0.21, -0.45, 0.045), r=0.042)                          # hooked raptorial foreleg
        b.leg((0.22, -0.06, 0.10), (0.37, -0.08, 0.12), (0.47, -0.15, 0.014), r=0.028)                          # middle leg
        b.leg((0.20, 0.16, 0.10), (0.34, 0.27, 0.11), (0.52, 0.43, 0.035), r=0.032)                             # hind leg
        b.ball((0.60, 0.50, 0.032), (0.17, 0.08, 0.028), "light", segs=6, rings=3, rot=(0, 0, -40))            # oar blade
    b.pair(legs)
    b.m.anchor("head", (0, -0.36, 0.22))
    return b.m


def assassin():
    """Assassin bug: long narrow head, raptorial forelegs and flat pale wings with accent spots."""
    b = Bug("bug_assassin")
    b.blob(-0.52, -0.27, 0.085, 0.27, 0.13, "dark", n=6, steps=1, peak=0.5)                                    # long narrow head
    b.blob(-0.31, -0.06, 0.155, 0.31, 0.11, "mid", peak=0.45, n=6, steps=2)                                     # pronotum
    surf = b.blob(-0.09, 0.50, 0.20, 0.31, 0.09, coat(back="light", flank="light", under="dark"), peak=0.4, n=8, steps=3, flat=0.4)  # flat folded wings
    b.on(surf, 0.10, 0.08, 0.045, "pale")
    b.on(surf, 0.11, 0.24, 0.05, "pale")
    b.on(surf, 0.10, 0.39, 0.04, "pale")
    b.eyes((0.072, -0.45, 0.215), 0.034)
    b.antennae((0.04, -0.48, 0.20), [(0.10, -0.58, 0.25), (0.16, -0.66, 0.25), (0.20, -0.72, 0.20)], 0.013)

    def legs():
        b.leg((0.13, -0.26, 0.14), (0.31, -0.39, 0.28), (0.20, -0.53, 0.11), r=0.052)                           # raptorial foreleg
    b.pair(legs)
    b.legs([(0.13, -0.02, 0.12), (0.14, 0.24, 0.11)], reach=0.32, lift=0.09, r=0.027, angles=(5, 50))
    b.m.anchor("head", (0, -0.45, 0.28))
    return b.m


def acanthaspis():
    """Cloaked assassin bug: the same narrow hunter carrying a lumpy pack of dust and debris on its back."""
    rng = random.Random(11)
    b = Bug("bug_acanthaspis")
    b.blob(-0.52, -0.27, 0.085, 0.27, 0.13, "dark", n=6, steps=1, peak=0.5)                                    # long narrow head
    b.blob(-0.31, -0.06, 0.16, 0.31, 0.11, "mid", peak=0.45, n=6, steps=2)                                      # pronotum
    b.blob(-0.09, 0.48, 0.21, 0.30, 0.09, coat(back=["mid", "light", "mid"], flank="mid", under="dark"), peak=0.4, n=8, steps=2, flat=0.4)  # flat folded wings
    b.m.rock((0.0, 0.14, 0.42), (0.21, 0.32, 0.13), "light", rng, segs=6, rings=3, rough=0.22)                 # debris cloak
    b.m.rock((0.09, 0.26, 0.40), (0.12, 0.13, 0.09), "dark", rng, segs=4, rings=2, rough=0.2)
    b.m.rock((-0.07, 0.02, 0.40), (0.09, 0.10, 0.075), "mid", rng, segs=4, rings=2, rough=0.2)
    b.eyes((0.072, -0.45, 0.215), 0.034)
    b.antennae((0.04, -0.48, 0.20), [(0.10, -0.58, 0.25), (0.16, -0.66, 0.25), (0.20, -0.72, 0.20)], 0.013)

    def legs():
        b.leg((0.13, -0.26, 0.14), (0.31, -0.39, 0.28), (0.20, -0.53, 0.11), r=0.052)                           # raptorial foreleg
    b.pair(legs)
    b.legs([(0.13, -0.02, 0.12), (0.14, 0.24, 0.11)], reach=0.32, lift=0.09, r=0.027, angles=(5, 50))
    b.m.anchor("head", (0, -0.45, 0.28))
    return b.m


def hell_ant():
    """Hell ant: a tall horn over its head and long scythe jaws that swing up, on a wasp-waisted red body."""
    b = Bug("bug_hell_ant")
    b.horn((0, -0.36, 0.32), (0, -0.48, 0.68), 0.052, "pale", bend=(0, -0.06, 0.04), sides=4)                 # tall head horn
    b.ball((0, -0.34, 0.24), (0.155, 0.135, 0.115), "mid", segs=6, rings=3)                                     # head
    b.jaws((0.08, -0.44, 0.20), (0.20, -0.70, 0.23), (0.07, -0.66, 0.56), 0.046, "light")                       # upward scythe jaws
    b.blob(-0.26, -0.08, 0.11, 0.33, 0.14, "mid", peak=0.5, n=6, steps=2)                                       # thorax
    b.ball((0, 0.0, 0.175), (0.055, 0.05, 0.055), "light", segs=4, rings=2)                                     # waist node
    b.blob(0.06, 0.54, 0.20, 0.40, 0.07, coat(back=["mid", "light", "mid", "light"], flank="mid"), peak=0.4, n=8, steps=3)  # banded gaster
    b.eyes((0.125, -0.40, 0.27), 0.04)
    b.antennae((0.08, -0.42, 0.30), [(0.20, -0.50, 0.38), (0.30, -0.44, 0.40), (0.36, -0.36, 0.36)], 0.014)
    b.legs([(0.09, -0.20, 0.14), (0.11, -0.08, 0.13), (0.11, 0.06, 0.13)], reach=0.34, lift=0.10, r=0.026, angles=(-55, -5, 45))
    b.m.anchor("head", (0, -0.36, 0.35))
    return b.m


def build():
    models = [
        chafer(), polyphylla(), dung(), longhorn(), tiger(), shield(),
        weevil(), trachelophorus(), darkling(), ground(), photuris(),
        jewel(), frogleg(), pollen_beetle(), amber_weevil(), waterbug(),
        assassin(), acanthaspis(), hell_ant(),
    ]
    return models


if __name__ == "__main__":
    reset_scene()
    finish(build(), "bugs-beetles.glb", cols=5, cell=420)
