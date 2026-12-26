"""The two waterfalls as one mesh: from the straight end of each channel over a rounded lip and down past the rock.

Every fall is three bowed sheets thrown at different speeds, so it has a thickness that also reads from the side. The middle
one starts exactly where the flat water stops. What a point carries for the browser's shader is listed at `falls()`.
"""

import math

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from kit.shaping import smoothstep
from land import cliffs, layout
from sky import water

G = 9.8
# Per fall: metres down to where the mesh ends, metres per second at which the three sheets leave the lip, the innermost
# first, and metres by which the middle of a sheet stands out from its edges. The highland's flows away to the side behind
# trees, so it is thrown in a wider arc that shows beside them and has a body seen from the side.
SHAPES = {"pond": (9.0, (1.0, 1.5, 2.1), 0.55), "highland": (12.0, (1.6, 2.9, 4.5), 0.9)}
ROWS = 30
# How much wider a fall is at its end than at its lip.
SPREAD = 0.7
# Metres between water and rock.
CLEAR = 0.15
# Share of the way down at which the mist gathers.
FOOT = 0.72
# The stored numbers are 0..1; these are the metres and the depth that 1 stands for.
DROP, DEEPEST = 16.0, 1.0


def _rock():
    """The rock under the island, to hold the water against."""
    home = bpy.data.collections.new("cliffs")
    bpy.context.scene.collection.children.link(home)
    cliffs.rock(home)
    bpy.context.view_layer.update()
    (body,) = home.objects
    return BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())


def _short(rock, point, way):
    """Metres the point has to move along `way` to stand clear of the rock at its height."""
    centre = Vector((*layout.CENTRE, point.z))
    out = (point - centre).normalized()
    hit = rock.ray_cast(point + out * 40, -out, 80)[0]
    if hit is None:
        return 0.0
    gap = (point - hit).dot(out)
    return max(0.0, CLEAR - gap) / max(0.3, way.dot(out))


def _fall(rock, name):
    """Points of the three sheets as [sheet][row][across], what each carries, and where it ends."""
    fall, (drop, speeds, bow) = layout.FALLS[name], SHAPES[name]
    lip, start = Vector(fall["lip"]), Vector(fall["start"])
    way = (lip - start).normalized().to_3d()
    side = Vector((-way.y, way.x, 0))
    half, level = fall["half"], fall["level"]
    # The same points across as the flat water has along its end (art/sky/water.py).
    steps = round(2 * half / water.FINE)
    across = [2 * k / steps - 1 for k in range(steps + 1)]
    depths = [water.depth(name, *(lip + side.xy * half * u)) for u in across]
    total = math.sqrt(2 * drop / G)
    sheets, carried, ways, pushed, foot = [], [], [], 0.0, None
    # The way the flat water flows at these points, so that both show the same ripples where they meet.
    flows = [tuple((way - side * half * u).normalized()) for u in across]
    for sheet, speed in enumerate(speeds):
        rows, push = [], 0.0
        for row in range(ROWS + 1):
            share = row / ROWS
            time = total * share
            fallen = G * time * time / 2
            gone = smoothstep(0.0, 0.35, time)
            wide = half * (1 + SPREAD * share)
            line = [
                lip.to_3d() + Vector((0, 0, level - fallen)) + way * (speed * time + bow * gone * (1 - u * u)) + side * wide * u
                for u in across
            ]
            if row:
                # Once pushed out a sheet stays out, so that it never bends back.
                push = max([push, *(_short(rock, point + way * push, way) for point in line)]) if push else max(
                    _short(rock, point, way) for point in line
                )
            line = [point + way * push for point in line]
            rows.append(line)
            carried += [((u + 1) / 2, fallen / DROP, sheet / 2, share, min(max(deep, 0), DEEPEST) / DEEPEST) for u, deep in zip(across, depths)]
            ways += flows
        pushed = max(pushed, push)
        sheets.append(rows)
        if sheet == 1:
            at = round(FOOT * ROWS)
            foot = sum(rows[at], Vector()) / len(rows[at])
    print(f"{name}: {drop:g} m down, pushed out {pushed:.2f} m to clear the rock")
    note = {"lip": (*lip, level), "foot": tuple(foot), "half": half}
    return sheets, carried, ways, note


def falls():
    """Points (x, y, z), triangles, per point (across 0..1, fallen / DROP), (sheet 0, 0.5 or 1, share of the way down,
    depth of the water at the lip / DEEPEST) and the way it flows; and per fall where it starts and ends."""
    rock = _rock()
    points, tris, carried, ways, notes = [], [], [], [], {}
    for name in SHAPES:
        sheets, data, flows, notes[name] = _fall(rock, name)
        for rows in sheets:
            first, count = len(points), len(rows[0])
            points += [tuple(point) for row in rows for point in row]
            for row in range(len(rows) - 1):
                for k in range(count - 1):
                    a = first + row * count + k
                    tris += [(a, a + count, a + count + 1), (a, a + count + 1, a + 1)]
        carried += data
        ways += flows
    carried = np.array(carried)
    return np.array(points), np.array(tris), carried[:, :2], carried[:, 2:], np.array(ways), notes
