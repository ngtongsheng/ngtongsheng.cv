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

from kit.soup import flatten
from kit.staging import CLUMPS
from kit.turning import turning_objects

OUT = os.path.join(ART, "..", "public", "scene", "land", "clearance.json")
CELL, STEP, BASE = 1, 0.25, 35
# Metres that say nothing, so that rounding does not move a point to the next cell or step. Bevelled stones and boards differ by
# up to a few centimetres from run to run, so about one cell in a hundred still changes by a step. The camera's room covers that.
SLACK = 1e-3
# Grass and flowers are lower than the margin the camera keeps, clouds and smoke drift and are no walls.
LEFT_OUT = (*CLUMPS, "cloud-", "smoke")
# Places along a turn or a swing at which a moving thing is measured.
PLACES_ON_THE_WAY = 48


def sweep(item, verts):
    """The points of a turning thing at every place it gets to, around its own origin."""
    note = json.loads(item["motion"])
    if note["motion"] == "blink":
        return [verts]
    reach = math.pi if note["motion"] == "spin" else note["reach"]
    x, up, south = note["axis"]
    origin = item.matrix_world.translation
    axis = item.matrix_world.to_quaternion() @ Vector((x, -south, up))
    turns = (np.array(Matrix.Rotation(angle, 3, axis)) for angle in np.linspace(-reach, reach, PLACES_ON_THE_WAY))
    return [(verts - origin) @ turn.T + origin for turn in turns]


def island_model():
    """The island as it is baked, in an empty file."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    importlib.import_module("scenes.island").model()
    bpy.context.view_layer.update()


def standing(skipped=()):
    """Corners of the triangles, (n, 3, 3), of everything that stays where it is, moving scenery at all places it sweeps.
    Objects named in `skipped` are left out."""
    movers = set(bpy.data.collections["movers"].all_objects)
    turning = set(turning_objects())
    for item in bpy.context.scene.objects:
        if item.type != "MESH" or item in movers or item.name in skipped or item.data.name.startswith(LEFT_OUT):
            continue
        soup = flatten(item)
        if len(soup.tris):
            for verts in sweep(item, soup.verts) if item in turning else [soup.verts]:
                yield np.asarray(verts, np.float64)[soup.tris]


def on_borders(corners):
    """Where the edges of triangles pass from one cell to the next."""
    starts, ends = corners.reshape(-1, 3), np.roll(corners, -1, axis=1).reshape(-1, 3)
    for axis in (0, 1):
        low, high = np.minimum(starts, ends)[:, axis], np.maximum(starts, ends)[:, axis]
        line = np.floor(low / CELL) + 1
        while (crossed := line * CELL < high).any():
            starts, ends, high, line = starts[crossed], ends[crossed], high[crossed], line[crossed]
            share = (line * CELL - starts[:, axis]) / (ends - starts)[:, axis]
            yield starts + (ends - starts) * share[:, None]
            line = line + 1


def over_crossings(corners):
    """Where triangles lie over a point in which four cells meet."""
    a, u, v = corners[:, 0], corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0]
    area = u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]
    low = np.floor(corners[:, :, :2].min(axis=1) / CELL).astype(int) + 1
    count = np.floor(corners[:, :, :2].max(axis=1) / CELL).astype(int) - low + 1
    # Upright triangles have their highest points on their edges.
    inside = (count > 0).all(axis=1) & (np.abs(area) > 1e-9)
    a, u, v, area, low, count = (rows[inside] for rows in (a, u, v, area, low, count))
    for east in range(count[:, 0].max(initial=0)):
        for north in range(count[:, 1].max(initial=0)):
            there = (count > (east, north)).all(axis=1)
            spots = (low[there] + (east, north)) * CELL
            way, p, q = spots - a[there, :2], u[there], v[there]
            s = (way[:, 0] * q[:, 1] - way[:, 1] * q[:, 0]) / area[there]
            t = (p[:, 0] * way[:, 1] - p[:, 1] * way[:, 0]) / area[there]
            hit = (s >= 0) & (t >= 0) & (s + t <= 1)
            yield (a[there] + p * s[:, None] + q * t[:, None])[hit]


def highest():
    """Steps per cell. Within a cell a triangle is highest at a corner of its own, on the border or where borders cross."""
    cells = {}
    for corners in standing():
        points = np.concatenate([corners.reshape(-1, 3), *on_borders(corners), *over_crossings(corners)])
        steps = np.ceil((points[:, 2] - SLACK) / STEP).astype(int)
        points, steps = points[steps > 0], steps[steps > 0]
        # Browser axes: x east, then south. What lies on a border belongs to both sides.
        for east in (-SLACK, SLACK):
            for south in (-SLACK, SLACK):
                columns = np.floor((points[:, 0] + east) / CELL).astype(int)
                rows = np.floor((south - points[:, 1]) / CELL).astype(int)
                places, back = np.unique(np.stack([columns, rows]), axis=1, return_inverse=True)
                tops = np.zeros(places.shape[1], int)
                np.maximum.at(tops, back.ravel(), steps)
                for column, row, high in zip(*places.tolist(), tops.tolist()):
                    cells[column, row] = max(high, cells.get((column, row), 0))
    return cells


def main():
    island_model()
    cells = highest()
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
