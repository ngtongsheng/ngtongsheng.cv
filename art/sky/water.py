"""The surface of the pond, of its channel and of the highland's channel as one flat mesh, and a tiling picture of ripples.

Each point carries what the browser's water shader needs (src/scene/water/water-shader.ts): how deep the water is, which way
it flows, and how close a post or the boat stands.
"""

import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt, intersect_point_line

from kit.shaping import TAU, smoothstep
from land import layout
from props import lakeside

# Metres between points, near the shore and in the deep.
FINE, COARSE = 0.12, 0.24
SHALLOW = 0.4
# The surface goes on under the ground until the bed lies this far above it, so the shore is where the two meet.
UNDER = 0.07
# Metres past the pond's radius and a channel's half width in which the ground may still be too low to hold the water.
# The water thins out to nothing there instead of ending in a step.
BRIM = 0.4
MOUTH = 1.2
# The channels' flat bed lies only this far under the water. Where the bed is as low, the water is drawn as deep as the pond's,
# or the outlet would show as a pale strip with a step to the deep part.
BED = 0.3
# Share of the full speed in the still part of the pond.
DRIFT = 0.12
# Lines around posts and hull: metres from the wood, and how strong the bright line is there.
RINGS = ((0.0, 1.0), (0.03, 0.6), (0.075, 0.0))
# The hull's own water line lies in the middle of its planks, so the boat is dry inside also while it rolls.
PLANK = 0.035
# Loops shorter than this around are the fishing line.
THREAD = 0.2

SIDE = 256
WAVES = 90


def _reach(fall, x, y):
    """Metres from the point to the sides of this channel's water, positive inside, and metres left to its lip."""
    here, start, lip = Vector((x, y)), Vector(fall["start"]), Vector(fall["lip"])
    spot, share = intersect_point_line(here, start, lip)
    aside = (here - (spot if share > 0 else start)).length
    # Where the island bends down there are no banks any more: only the channel itself still carries water.
    bent = layout.before_rim(x, y) - layout.height(x, y)
    wide = fall["half"] + BRIM * (1 - smoothstep(0.0, 0.15, bent))
    return wide - aside, (lip - start).length * (1 - share)


def depth(name, x, y):
    """Metres of water as it is drawn, negative on dry ground."""
    fall = layout.FALLS[name]
    inside, _ = _reach(fall, x, y)
    if name == "pond":
        basin = layout.POND["radius"] + BRIM - math.dist((x, y), layout.POND["at"])
        # The channel opens out of the pond in a curve, without a corner.
        inside = max(inside, basin) + 0.25 * max(0.0, MOUTH - abs(inside - basin)) ** 2 / MOUTH
    bed = fall["level"] - layout.before_rim(x, y)
    # Over the low bed it deepens away from the banks, up to the pond's own depth.
    sunk = smoothstep(BED / 2, BED, bed) * layout.POND["depth"] * smoothstep(0.0, fall["half"], inside)
    return min(max(bed, sunk), inside)


def _flow(name, x, y):
    """Direction and share of the full speed."""
    fall = layout.FALLS[name]
    lip, start = Vector(fall["lip"]), Vector(fall["start"])
    way = lip - start
    ahead = lip + way.normalized() - Vector((x, y))
    speed = 1.0
    if name == "pond":
        gone = (Vector((x, y)) - start).dot(way) / way.length
        speed = DRIFT + (1 - DRIFT) * smoothstep(0.55, 1.0, gone / layout.POND["radius"])
    return ahead.normalized() * speed


def _grid(name):
    """Points over the water in even rows, closer together near the shore."""
    fall = layout.FALLS[name]
    spots = [Vector(fall["start"]), Vector(fall["lip"])]
    room = max(fall["half"], layout.POND["radius"] if name == "pond" else 0) + BRIM
    low = [min(s[k] for s in spots) - room for k in (0, 1)]
    high = [max(s[k] for s in spots) + room for k in (0, 1)]
    found = []
    for row in range(int((high[1] - low[1]) / FINE) + 1):
        for column in range(int((high[0] - low[0]) / FINE) + 1):
            x, y = low[0] + (column + 0.5 * (row % 2)) * FINE, low[1] + row * FINE
            deep = depth(name, x, y)
            odd = row % 2 or column % 2
            if deep > -UNDER and not (deep > SHALLOW and odd) and _reach(fall, x, y)[1] > FINE / 2:
                found.append(Vector((x, y)))
    # The lip is one straight edge, from which the fall goes on.
    lip = Vector(fall["lip"])
    along = (lip - Vector(fall["start"])).normalized()
    side = Vector((-along.y, along.x))
    steps = round(2 * fall["half"] / FINE)
    return found + [lip + side * fall["half"] * (2 * k / steps - 1) for k in range(steps + 1)]


def _loops(body):
    """The outlines of an object where the pond's surface cuts it."""
    made = bmesh.new()
    made.from_mesh(body.data)
    made.transform(body.matrix_world)
    cut = bmesh.ops.bisect_plane(
        made, geom=[*made.verts, *made.edges, *made.faces], plane_co=(0, 0, layout.WATER), plane_no=(0, 0, 1)
    )["geom_cut"]
    beside = {}
    for edge in (item for item in cut if isinstance(item, bmesh.types.BMEdge)):
        a, b = edge.verts
        beside.setdefault(a, []).append(b)
        beside.setdefault(b, []).append(a)
    loops = []
    while beside:
        spot = next(iter(beside))
        loop = []
        while spot is not None:
            loop.append(spot.co.xy.copy())
            spot = next((other for other in beside.pop(spot) if other in beside), None)
        loops.append(loop)
    made.free()
    return [loop for loop in loops if _around(loop) > THREAD]


def _around(loop):
    return sum((a - b).length for a, b in zip(loop, [*loop[1:], loop[0]]))


def _grown(loop, by):
    """The loop moved outward by this many metres."""
    middle = sum(loop, Vector((0, 0))) / len(loop)
    out = []
    for before, here, after in zip([loop[-1], *loop[:-1]], loop, [*loop[1:], loop[0]]):
        along = after - before
        away = Vector((along.y, -along.x)).normalized()
        out.append(here + away * (by if away.dot(here - middle) > 0 else -by))
    return out


def _gap(point, loop):
    """Metres from the point to the loop."""
    best = math.inf
    for a, b in zip(loop, [*loop[1:], loop[0]]):
        spot, share = intersect_point_line(point, a, b)
        best = min(best, (point - (a if share < 0 else b if share > 1 else spot)).length)
    return best


def _holds(loop, point):
    """Whether the point lies inside the loop."""
    inside = False
    for a, b in zip(loop, [*loop[1:], loop[0]]):
        if (a.y > point.y) != (b.y > point.y) and point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x:
            inside = not inside
    return inside


def _standing():
    """What stands in the pond: outlines of posts, float and hull at the surface, the hull's again, and the lantern."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    home = bpy.data.collections.new("pond-side")
    bpy.context.scene.collection.children.link(home)
    lamps = lakeside.build(home)
    bpy.context.view_layer.update()
    loops = {body.name: _loops(body) for body in home.objects if body.name in ("dock", "rowing-boat")}
    hull = max(loops["rowing-boat"], key=_around)
    return [*loops["dock"], hull], hull, lamps[0][0]


def _touch(point, loops):
    near = min((_gap(point, loop) for loop in loops), default=math.inf)
    for (a, strong), (b, weak) in zip(RINGS, RINGS[1:]):
        if near <= b:
            return strong + (weak - strong) * (near - a) / (b - a)
    return 0.0


def _surface(name, loops, hull):
    """Points (x, y, z), triangles, and per point (depth, flow across, flow up) and the line at the wood."""
    level = layout.FALLS[name]["level"]
    points = _grid(name)
    dry = _grown(hull, -PLANK) if hull else []
    if loops:
        last = RINGS[-1][0]
        points = [p for p in points if all(_gap(p, loop) > last and not _holds(loop, p) for loop in loops)]
        points += [p for loop in loops for by, _ in RINGS for p in _grown(loop, by)]
    first = len(points)
    points += dry
    edges = [(first + k, first + (k + 1) % len(dry)) for k in range(len(dry))]
    spots, _, faces, *_ = delaunay_2d_cdt(points, edges, [], 0, 1e-5)
    kept = []
    for face in faces:
        middle = sum((spots[k] for k in face), Vector((0, 0))) / 3
        if depth(name, *middle) > -UNDER and not (dry and _holds(dry, middle)):
            kept.append(face)
    used = sorted({k for face in kept for k in face})
    at = {k: i for i, k in enumerate(used)}
    spots = [spots[k] for k in used]
    carried = [(depth(name, *p), *_flow(name, *p)) for p in spots]
    touch = [_touch(p, loops) for p in spots]
    return (
        np.array([(p.x, p.y, level) for p in spots]),
        np.array([[at[k] for k in face] for face in kept]),
        np.array(carried),
        np.array(touch),
    )


def surface():
    """All water that lies flat, as one mesh, and where the dock's lantern hangs."""
    loops, hull, lantern = _standing()
    parts = [_surface("pond", loops, hull), _surface("highland", [], None)]
    shift = len(parts[0][0])
    points, tris, carried, touch = (list(rows) for rows in zip(*parts))
    return (
        np.concatenate(points),
        np.concatenate([tris[0], tris[1] + shift]),
        np.concatenate(carried),
        np.concatenate(touch),
        lantern,
    )


def ripples():
    """(SIDE, SIDE, 3) in 0..1: slope across, slope up and height of small waves. It repeats without a seam."""
    rng = np.random.default_rng(83)
    across, up = np.meshgrid(np.arange(SIDE) / SIDE, np.arange(SIDE) / SIDE)
    height, slopes = np.zeros((SIDE, SIDE)), np.zeros((2, SIDE, SIDE))
    for _ in range(WAVES):
        # Whole numbers of waves fit the tile.
        turn, many = rng.uniform(0, TAU), rng.uniform(2, 9)
        wave = np.round([many * math.cos(turn), many * math.sin(turn)])
        long = np.hypot(*wave)
        size, phase = rng.uniform(0.5, 1) / long**1.6, rng.uniform(0, TAU)
        angle = TAU * (wave[0] * across + wave[1] * up) + phase
        height += size * np.sin(angle)
        slopes += size * np.cos(angle) * wave[:, None, None]
    slopes /= 3 * slopes.std()
    height /= 3 * height.std()
    return np.clip(np.stack([*slopes, height], axis=-1) * 0.5 + 0.5, 0, 1)
