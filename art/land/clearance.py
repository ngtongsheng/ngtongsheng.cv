"""The highest point of everything that stands still, per square metre: what keeps the browser's camera outside of things.

Usage: node art/run-blender.mjs art/land/clearance.py     # writes public/scene/land/clearance.json; no bake, no GPU

Rows run from north to south and hold one character per cell from west to east, in the browser's axes. A character's code
minus `base` is the height in steps of `step` metres; heights below zero and empty cells are zero.
"""

import importlib
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

ART = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ART)

from kit.sight import samples_on
from kit.soup import flatten
from kit.staging import CLUMPS
from kit.turning import turning_objects

OUT = os.path.join(ART, "..", "public", "scene", "land", "clearance.json")
CELL, STEP, BASE = 1, 0.25, 35
# Grass and flowers are lower than the margin the camera keeps, clouds and smoke drift and are no walls.
LEFT_OUT = (*CLUMPS, "cloud-", "smoke")
# Places along a turn or a swing at which a moving thing is measured.
PLACES_ON_THE_WAY = 48


def sweep(item, points):
    """Everywhere the points of a turning thing get to, around its own origin."""
    note = json.loads(item["motion"])
    if note["motion"] == "blink":
        return points
    reach = math.pi if note["motion"] == "spin" else note["reach"]
    x, up, south = note["axis"]
    origin = item.matrix_world.translation
    axis = item.matrix_world.to_quaternion() @ Vector((x, -south, up))
    turned = []
    for angle in np.linspace(-reach, reach, PLACES_ON_THE_WAY):
        turn = np.array(Matrix.Rotation(angle, 3, axis))
        turned.append((points - origin) @ turn.T + origin)
    return np.concatenate(turned)


def standing():
    """Points on every surface that stays where it is, moving scenery with all it sweeps."""
    movers = set(bpy.data.collections["movers"].all_objects)
    turning = set(turning_objects())
    for item in bpy.context.scene.objects:
        if item.type != "MESH" or item in movers or item.data.name.startswith(LEFT_OUT):
            continue
        soup = flatten(item)
        if not len(soup.tris):
            continue
        points = np.concatenate(samples_on(soup))
        yield sweep(item, points) if item in turning else points


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    importlib.import_module("scenes.island").model()
    bpy.context.view_layer.update()
    # Browser axes: x east, then south.
    cells = {}
    for points in standing():
        columns = np.floor(points[:, 0] / CELL).astype(int)
        rows = np.floor(-points[:, 1] / CELL).astype(int)
        steps = np.ceil(np.maximum(points[:, 2], 0) / STEP).astype(int)
        for column, row, high in zip(columns.tolist(), rows.tolist(), steps.tolist()):
            if high > cells.get((column, row), 0):
                cells[column, row] = high
    west, east = min(c for c, _ in cells), max(c for c, _ in cells)
    north, south = min(r for _, r in cells), max(r for _, r in cells)
    out = {
        "x": west * CELL,
        "z": north * CELL,
        "cell": CELL,
        "step": STEP,
        "base": BASE,
        "rows": [
            "".join(chr(BASE + cells.get((column, row), 0)) for column in range(west, east + 1))
            for row in range(north, south + 1)
        ],
    }
    with open(OUT, "w", encoding="utf-8", newline="\n") as file:
        json.dump(out, file, indent=2)
        file.write("\n")
    print(f"Highest {max(cells.values()) * STEP:.2f} m; wrote {os.path.normpath(OUT)}, {os.path.getsize(OUT)} bytes")


if __name__ == "__main__":
    main()
