"""Original terrain models for Colonia: faceted peaks, building mesas and boulders.

    blender --background --factory-startup --python-exit-code 1 --python scripts/colonia-terrain.py -- --preview .scratch/terrain.png

Writes client/src/colonia/assets/terrain.glb and terrain.json. The game recolours the roles rock / rock2 / snow
per climate and stretches every peak so its footprint radius and flat summit fit the tile
(addMountain in client/src/colonia/meshes3d.js).
"""

import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from colonia_kit import ASSETS, TAU, Model, export_glb, only_names, preview_path, render_sheet, reset_scene  # noqa: E402

ROLES = {"rock": "#8d99a8", "rock2": "#6f7c8e", "snow": "#f4f9ff"}


def ring(n, r, z, rng, jitter=0.0, phase=0.0):
    """n points around a circle of radius r at height z, pushed in and out by up to jitter."""
    out = []
    for j in range(n):
        a = TAU * j / n + phase
        rr = r * (1 + rng.uniform(-jitter, jitter))
        out.append((math.cos(a) * rr, math.sin(a) * rr, z))
    return out


def foot_rocks(m, rng, count, role="rock2"):
    """A few boulders hugging the base of a peak, kept inside its footprint."""
    for _ in range(count):
        a = rng.uniform(0, TAU)
        d = rng.uniform(0.62, 0.74)
        s = rng.uniform(0.11, 0.16)
        m.rock((math.cos(a) * d, math.sin(a) * d, s * 0.3), (s * 1.15, s, s * 0.8), role, rng, segs=5, rings=3, floor=0.0)


def peak(name, seed, summit=0.32, height=1.25, sides=9):
    """A snow-capped mountain built from jittered rings, flat on top so a unit can stand on it."""
    rng = random.Random(seed)
    m = Model(name, ROLES)
    profile = [(1.0, 0.0, 0.06), (0.80, 0.36, 0.10), (0.57, 0.74, 0.10), (0.41, 1.04, 0.08), (summit, height, 0.04)]
    rings = [ring(sides, r, z, rng, jit, phase=rng.uniform(0, 0.3)) for r, z, jit in profile]

    def role(band, j):
        if band >= 3:
            return "snow"
        if band == 2:
            return "snow" if j % 2 == 0 else "rock"  # a ragged snow line
        return "rock2" if band == 0 else "rock"

    m.loft(rings, role)
    foot_rocks(m, rng, 3)
    m.anchor("summit", (0, 0, height))
    m.extent("radius", 1.0)
    return m


def mesa(name, seed, sides=8):
    """A blunt, broad-shouldered crag whose wide flat top carries a rock building."""
    rng = random.Random(seed)
    m = Model(name, ROLES)
    profile = [(1.0, 0.0, 0.05), (0.90, 0.24, 0.06), (0.78, 0.56, 0.07), (0.71, 0.84, 0.05), (0.62, 0.95, 0.03)]
    rings = [ring(sides, r, z, rng, jit, phase=rng.uniform(0, 0.25)) for r, z, jit in profile]
    m.loft(rings, lambda band, j: "rock2" if band == 0 else "rock")
    foot_rocks(m, rng, 2)
    m.anchor("summit", (0, 0, 0.95))
    m.extent("radius", 1.0)
    return m


def boulder(name, seed, count=3):
    """A small heap of rocks for the corners of mountain tiles and the forest floor."""
    rng = random.Random(seed)
    m = Model(name, ROLES)
    for i in range(count):
        a = TAU * i / count + rng.uniform(-0.4, 0.4)
        d = 0.0 if i == 0 else rng.uniform(0.28, 0.38)
        s = 0.34 if i == 0 else rng.uniform(0.16, 0.24)
        m.rock((math.cos(a) * d, math.sin(a) * d, s * 0.45), (s, s * rng.uniform(0.8, 1.1), s * rng.uniform(0.6, 0.85)),
               "rock2" if i % 2 else "rock", rng, segs=6, rings=3, rough=0.22, floor=0.0)
    return m


def build():
    models = [
        peak("terrain_peak_a", 11),
        peak("terrain_peak_b", 23, summit=0.30, height=1.32, sides=8),
        peak("terrain_peak_c", 37, summit=0.34, height=1.18, sides=10),
        mesa("terrain_mesa", 5),
        boulder("terrain_boulder_a", 3),
        boulder("terrain_boulder_b", 8, count=2),
    ]
    keep = only_names()
    return [m for m in models if not keep or m.name in keep]


if __name__ == "__main__":
    reset_scene()
    models = build()
    export_glb(ASSETS / "terrain.glb", models)
    out = preview_path()
    if out:
        render_sheet(out, models, cols=3, cell=300)
