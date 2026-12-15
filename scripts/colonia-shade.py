"""Per-vertex ambient occlusion for Colonia's baked meshes.

Run by scripts/colonia-models.mjs, not by hand:

    blender --background --factory-startup --python-exit-code 1 --python scripts/colonia-shade.py -- <job.bin> <out.bin>

The job file is little-endian: a uint32 header length, a JSON header, then a payload of float32 vertex
positions and uint32 triangle indices. The header lists every model as
{"name": str, "verts": [byteOffset, count], "tris": [byteOffset, count], "ground": float | null}.
Positions use glTF axes (Y up); ground is the height of a floor that also occludes, or null.

The output file has the same shape, and its payload is one uint8 per vertex in input order
(0 = open sky, 255 = fully enclosed).
"""

from __future__ import annotations

import json
import struct
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from colonia_kit import bake_occlusion  # noqa: E402


def read_file(path):
    data = Path(path).read_bytes()
    size = struct.unpack_from("<I", data, 0)[0]
    return json.loads(data[4:4 + size]), data[4 + size:]


def write_file(path, header, payload):
    head = json.dumps(header).encode("utf8")
    Path(path).write_bytes(struct.pack("<I", len(head)) + head + payload)


def main():
    args = sys.argv[sys.argv.index("--") + 1:]
    if len(args) != 2:
        raise SystemExit("usage: colonia-shade.py -- <job.bin> <out.bin>")
    header, body = read_file(args[0])
    models, chunks, offset = [], [], 0
    for model in header["models"]:
        v_off, v_count = model["verts"]
        t_off, t_count = model["tris"]
        verts = np.frombuffer(body, dtype="<f4", count=v_count * 3, offset=v_off).reshape(-1, 3)
        tris = np.frombuffer(body, dtype="<u4", count=t_count * 3, offset=t_off).reshape(-1, 3)
        # glTF (x, y, z) -> Blender (x, -z, y): a rotation, so the winding stays outward
        verts = np.stack([verts[:, 0], -verts[:, 2], verts[:, 1]], axis=1)
        occ = bake_occlusion(verts.tolist(), tris.tolist(), ground=model.get("ground"), rays=64, distance=0.5)
        chunk = np.clip(np.round(np.asarray(occ) * 255), 0, 255).astype(np.uint8).tobytes()
        models.append({"name": model["name"], "ao": [offset, v_count]})
        chunks.append(chunk)
        offset += len(chunk)
        print(f"shaded {model['name']}: {v_count} verts, {t_count} tris, mean occlusion {float(np.mean(occ)):.3f}")
    write_file(args[1], {"models": models}, b"".join(chunks))


if __name__ == "__main__":
    main()
