"""The whole island as a still: the finished cafe corner, and grey stand-ins of the right size for everything else.

Usage: node art/run-blender.mjs art/scenes/island.py --view wide|<name in layout.VIEWS> [--look day|night] [--out file.png]
       [--samples 64] [--percent 50] [--device gpu|cpu] [--save]
"""

import argparse
import importlib
import math
import os
import sys

import bpy
from mathutils import Vector, noise

ART = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ART)

from kit import studio
from kit.shaping import TAU, Shape, copy_of, group, mix, source, srgb, transform
from land import corner, layout
from props import lamp

cafe_corner = importlib.import_module("scenes.cafe-corner")

SPOKES, RINGS = 360, 70
# Greys with a hint of the colour to come: enough to judge which shape the eye finds first.
PLAIN, PALE, DARK = 0xB9B4B2, 0xD9D3CC, 0x6F6A74
PINK, GREEN, TEAL, SUN, RED, ROCK = 0xD3AEB6, 0x7E9880, 0x86A5A3, 0xCDB98E, 0xC08A80, 0x9A8C96


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument("--look", choices=("day", "night"), default="day")
    parser.add_argument("--view", choices=layout.VIEWS, default="wide")
    parser.add_argument("--out")
    parser.add_argument("--samples", type=int, default=64)
    parser.add_argument("--percent", type=int, default=100)
    parser.add_argument("--device", choices=("gpu", "cpu"), default="gpu")
    parser.add_argument("--save", action="store_true", help="also write the .blend next to the still")
    return parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])


def _in_corner(x, y, edge):
    """Whether the corner brings its own ground here. Its patch is cut off straight in the south."""
    return corner.own_patch(x, y) < edge and y > -9.7


def ground(collection):
    """Everything outside the corner's patch, spun around the island's centre so the outer ring is the edge."""
    shape = Shape("island-ground", seed=201)
    verts, faces = [], []
    for ring in range(1, RINGS + 1):
        for k in range(SPOKES):
            a = k / SPOKES * TAU
            r = layout.rim_radius(a) * (ring / RINGS) ** 0.8
            x, y = layout.CENTRE[0] + math.cos(a) * r, layout.CENTRE[1] + math.sin(a) * r
            verts.append((x, y, layout.height(x, y) - (0.06 if _in_corner(x, y, 1.08) else 0)))
    for ring in range(RINGS - 1):
        for k in range(SPOKES):
            n = (k + 1) % SPOKES
            loop = [ring * SPOKES + k, (ring + 1) * SPOKES + k, (ring + 1) * SPOKES + n, ring * SPOKES + n]
            if not all(_in_corner(*verts[i][:2], 1.0) for i in loop):
                faces.append(loop)
    faces.append(list(range(SPOKES)))
    lawn, dry, deep = srgb(0x6E9A3E), srgb(0x93A848), srgb(0x5A8A36)

    def turf(v):
        patch = noise.noise(Vector((v.x * 0.35, v.y * 0.35, 1.7)))
        return mix(mix(lawn, dry, max(0, patch) * 0.9), deep, max(0, -patch) * 0.9)

    shape.add(verts, faces, "ground", turf)
    body = shape.finish(collection, weighted=False, crease=math.pi)
    for name, value in (("road", layout.sandiness), ("track", _rut)):
        layer = body.data.attributes.new(name, "FLOAT", "POINT")
        layer.data.foreach_set("value", [value(v[0], v[1]) for v in verts])


def _rut(x, y):
    return max(0.0, 1 - abs(abs(layout.road_offset(x, y)) - 0.62) / 0.24)


def cliffs(collection):
    """The underside: a steep band of rock, then a cone to a point."""
    shape = Shape("island-cliffs", seed=202)
    levels = [(1.0, 0), (1.0, -0.7), (0.97, -2.4), (0.93, -4.6), (0.82, -7), (0.62, -11), (0.36, -16), (0.1, -21)]
    verts, faces = [], []
    for step, (share, drop) in enumerate(levels):
        for k in range(SPOKES):
            a = k / SPOKES * TAU
            out = Vector((math.cos(a), math.sin(a)))
            edge = layout.rim_radius(a)
            rough = noise.noise(Vector((out.x * 5, out.y * 5, drop * 0.3))) * 1.3 if step > 1 else 0
            spot = Vector(layout.CENTRE) + out * (edge * share + rough)
            top = layout.height(*(Vector(layout.CENTRE) + out * edge))
            verts.append((spot.x, spot.y, top * max(0, 1 + drop / 7) + drop + rough * 0.4))
    for step in range(len(levels) - 1):
        for k in range(SPOKES):
            n = (k + 1) % SPOKES
            faces.append([(step + 1) * SPOKES + k, (step + 1) * SPOKES + n, step * SPOKES + n, step * SPOKES + k])
    shape.add(verts, faces, "stone", lambda v: mix(srgb(0xC2A78C), srgb(0x7A6590), min(1, max(0, -v.z / 11))))
    shape.finish(collection, weighted=False)


def _water(shape):
    x, y = layout.POND["at"]
    level = layout.WATER
    shape.lathe([(0, level), (layout.POND["radius"] + 0.2, level)], (x, y, 0), "gloss", 0x7FA6B8, detail=40)
    for fall in layout.FALLS.values():
        start, lip = Vector((*fall["start"], fall["level"])), Vector((*fall["lip"], fall["level"]))
        along = (lip - start).normalized()
        side = Vector((-along.y, along.x, 0)) * fall["half"]
        over = lip + along * 0.4
        foot = over + along * 0.5 - Vector((0, 0, 9))
        rows = [point + side * k for point in (start, lip, over, foot) for k in (-1, 1)]
        shape.add(rows, [[0, 1, 3, 2], [2, 3, 5, 4], [4, 5, 7, 6]], "gloss", 0xA9C6D2)


def _shingled(shape, width, depth, base, top, colour, over=0.35):
    """A hipped roof."""
    w, d = width / 2 + over, depth / 2 + over
    verts = [(-w, -d, base), (w, -d, base), (w, d, base), (-w, d, base), (-w * 0.2, 0, top), (w * 0.2, 0, top)]
    shape.add(verts, [[0, 1, 5, 4], [1, 2, 5], [2, 3, 4, 5], [3, 0, 4], [3, 2, 1, 0]], "satin", colour)


def _door(shape, x, y, width=1.0, tall=2.0):
    shape.box((width, 0.12, tall), (x, y, tall / 2), "satin", DARK)


def _window(shape, x, y, z, width, tall):
    shape.box((width + 0.2, 0.08, tall + 0.2), (x, y, z), "satin", PALE)
    shape.box((width, 0.12, tall), (x, y - 0.02, z), "glow-room", 0xFFC46B)


def _bookshop(shape):
    shape.box((3.3, 3.1, 4.4), (0, 0, 2.2), "satin", PLAIN)
    _shingled(shape, 3.3, 3.1, 4.4, 6.5, SUN)
    shape.box((0.6, 0.6, 2.2), (-0.9, 0.85, 5.8), "satin", PALE)
    _door(shape, 0.75, -1.58, 0.95)
    _window(shape, -0.65, -1.57, 1.5, 1.1, 1.1)
    _window(shape, 0, -1.57, 3.4, 2.1, 1.0)
    for i in range(7):
        shape.box(
            (1.7 - i * 0.07, 1.25, 0.32), (2.9, -0.7, 0.17 + i * 0.33), "satin", (RED, TEAL, PALE, SUN)[i % 4],
            turn=(0, 0, i * 0.22),
        )  # fmt: skip
    shape.box((1.9, 0.7, 0.15), (-2.9, -1.1, 0.68), "satin", ROCK)
    shape.tube([(-3.9, -0.9, 0), (-3.9, -0.9, 2.5)], 0.06, "satin", DARK)
    shape.lathe([(0.45, 2.4), (0, 2.9)], (-3.9, -0.9, 0), "satin", SUN)


def _disc(shape, radius, at, turn=(0, 0, 0)):
    with shape.placed(at, turn):
        shape.lathe([(0, 0), (radius, 0), (radius, 0.12), (0, 0.12)], (0, 0, 0), "satin", DARK, detail=40)
        shape.lathe([(radius * 0.33, 0.12), (radius * 0.33, 0.16), (0, 0.16)], (0, 0, 0), "satin", RED)


def _record_shop(shape):
    shape.box((4.7, 3.4, 3.2), (0, 0, 1.6), "satin", TEAL)
    shape.box((5.2, 3.9, 0.42), (0, 0, 3.4), "satin", DARK)
    # Leans to the south on its stand, so it reads as the sign from the front as well as from above.
    _disc(shape, 1.65, (-0.4, -0.2, 4.4), (0.62, 0, 0))
    shape.box((0.9, 0.9, 0.9), (-0.4, 0.1, 3.95), "satin", PLAIN)
    shape.tube([(1.9, 0.6, 3.6), (1.9, 0.6, 4.5), (0.7, -0.5, 4.5)], 0.08, "satin", PALE)
    _door(shape, 1.65, -1.72)
    _window(shape, -0.5, -1.72, 1.75, 2.9, 1.4)
    shape.box((1.3, 1.2, 2.2), (-3.1, -0.9, 1.1), "satin", DARK)
    for z, r in ((0.65, 0.42), (1.6, 0.42)):
        shape.lathe([(r, 0), (0, 0.06)], (-3.1, -1.5, z), "satin", SUN, turn=(math.pi / 2, 0, 0))
    _disc(shape, 0.62, (2.85, -1.6, 0.6), (1.25, 0, 0.2))


def _workshop(shape):
    shape.box((5.6, 3.8, 3.0), (0, 0.1, 1.5), "satin", PALE)
    for k in range(3):
        x = -1.87 + k * 1.87
        verts = [
            (x - 0.95, -2.1, 3),
            (x + 0.95, -2.1, 3),
            (x + 0.95, -2.1, 4.5),
            (x - 0.95, 2.2, 3),
            (x + 0.95, 2.2, 3),
            (x + 0.95, 2.2, 4.5),
        ]
        shape.add(verts, [[0, 1, 2], [5, 4, 3], [0, 2, 5, 3], [1, 4, 5, 2], [0, 3, 4, 1]], "satin", TEAL)
    shape.box((3.0, 0.1, 2.4), (0, -1.82, 1.2), "glow-room", 0xFFC46B)
    for side in (-1, 1):
        shape.box((1.5, 0.12, 2.5), (side * 2.15, -2.15, 1.25), "satin", ROCK, turn=(0, 0, side * 0.45))
    with shape.placed((-1.2, -0.6, 5.0), (math.pi / 2, 0, 0)):
        shape.lathe([(0.35, -0.15), (1.0, -0.15), (1.0, 0.15), (0.35, 0.15), (0.35, -0.15)], (0, 0, 0), "satin", SUN)
        for k in range(10):
            a = k / 10 * TAU
            shape.box((0.36, 0.3, 0.28), (math.cos(a) * 1.12, math.sin(a) * 1.12, 0), "satin", SUN, turn=(0, 0, a))
    shape.box((1.6, 0.6, 0.8), (3.6, -1.6, 0.4), "satin", ROCK)


def _great_tree(shape):
    shape.lathe([(1.9, -0.3), (1.25, 0.6), (0.95, 2.2), (0.85, 5.2), (1.1, 6.2)], (0, 0, 0), "satin", ROCK, detail=18)
    shape.box((0.95, 0.2, 1.6), (0, -1.12, 0.95), "glow-room", 0xFFC46B, turn=(-0.16, 0, 0))
    lobes = [
        ((0, 0, 7.6), 2.7), ((-2.8, -0.6, 6.7), 2.0), ((2.9, 0.3, 6.6), 2.05), ((0.4, 2.2, 6.9), 2.0),
        ((0.6, -2.3, 6.5), 1.9), ((-1.4, 0.5, 8.6), 1.6), ((1.5, -0.4, 8.7), 1.5),
    ]  # fmt: skip
    for i, (at, r) in enumerate(lobes):
        shape.ball((r, r, r * 0.88), at, "satin", PINK if i % 3 else 0xE0C0B0, detail=26)
    for k in range(10):
        a = k / 10 * TAU
        at = Vector((math.cos(a) * 3.3, math.sin(a) * 3.3, 4.3))
        shape.tube([at, at + Vector((0, 0, 1.4))], 0.02, "satin", DARK)
        shape.ball(0.2, at, "glow-lamp", 0xFFC46B)
    for side in (-0.4, 0.4):
        shape.tube([(-2.8 + side, -1.2, 1.5), (-2.8 + side, -1.2, 5.6)], 0.03, "satin", DARK)
    shape.box((1.1, 0.4, 0.08), (-2.8, -1.2, 1.46), "satin", PALE)


def _windmill(shape):
    shape.lathe([(1.6, 0), (1.5, 0.5), (0.95, 5.4)], (0, 0, 0), "satin", PALE, detail=12)
    shape.lathe([(1.35, 5.3), (0, 7.0)], (0, 0, 0), "satin", RED, detail=20)
    for k in range(4):
        with shape.placed((0, -1.35, 5.2), (0, k * TAU / 4 + 0.4, 0)):
            shape.box((0.75, 0.08, 2.6), (0.2, 0, 1.75), "satin", TEAL if k % 2 else PALE)
            shape.box((0.12, 0.12, 3.1), (0, 0, 1.55), "satin", ROCK)
    _door(shape, 0, -1.45, 0.7, 1.4)


def _observatory(shape):
    shape.lathe([(2.75, 0), (2.5, 2.8), (0, 2.8)], (0, 0, 0), "satin", PALE, detail=28)
    shape.lathe(
        [(2.55 * math.cos(a), 2.8 + 2.55 * math.sin(a)) for a in (0, 0.3, 0.6, 0.9, 1.2, 1.45)],
        (0, 0, 0),
        "satin",
        TEAL,
        detail=28,
    )
    shape.tube([(0, -0.6, 3.6), (0, -3.0, 5.9)], 0.3, "satin", PLAIN, detail=12)
    _door(shape, 0, -2.65, 1.0, 1.9)


def _mast(shape):
    for side in (-0.65, 0.65):
        shape.tube([(side, 0, 0), (0, 0, 6.4)], 0.07, "satin", DARK)
    for z in (1.8, 3.6, 5.1):
        shape.box((1.4 - z * 0.2, 0.07, 0.07), (0, 0, z), "satin", DARK)
    shape.lathe([(0, 0), (0.7, 0.15), (1.05, 0.5)], (0.1, -0.1, 4.6), "satin", PALE, turn=(1.1, 0, 0))
    shape.ball(0.22, (0, 0, 6.55), "satin", RED)


def _cabin(shape):
    shape.box((3.4, 2.8, 2.2), (0, 0, 1.1), "satin", ROCK)
    _shingled(shape, 3.4, 2.8, 2.2, 3.9, GREEN)
    shape.box((0.5, 0.5, 2.4), (-1.2, 1.1, 3.2), "satin", PALE)
    _door(shape, 0.8, -1.45, 0.85, 1.6)
    _window(shape, -0.8, -1.42, 1.25, 0.9, 0.8)


def _tent(shape):
    shape.add(
        [(-1.5, -1.4, 0), (1.5, -1.4, 0), (1.5, 1.4, 0), (-1.5, 1.4, 0), (0, -1.4, 2.4), (0, 1.4, 2.3)],
        [[0, 1, 4], [1, 2, 5, 4], [2, 3, 5], [3, 0, 4, 5]], "satin", SUN,
    )  # fmt: skip
    shape.add([(-0.45, -1.45, 0), (0.45, -1.45, 0), (0, -1.45, 1.6)], [[0, 1, 2]], "glow-room", 0xFFC46B)


def _camp_fire(shape):
    shape.lathe([(0.4, 0.1), (0.3, 0.5), (0, 1.0)], (0, 0, 0), "glow-lamp", 0xFF9A50, detail=7)
    for k in range(3):
        a = k * 1.05
        shape.tube(
            [(-math.cos(a) * 0.7, -math.sin(a) * 0.7, 0.1), (math.cos(a) * 0.7, math.sin(a) * 0.7, 0.15)],
            0.1,
            "satin",
            DARK,
        )
    shape.tube([(-1.8, -0.9, 0.25), (-0.5, -1.3, 0.25)], 0.22, "satin", ROCK)


def _greenhouse(shape):
    dome = [(2.75 * math.cos(a), 0.2 + 2.75 * math.sin(a)) for a in (0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5)]
    shape.lathe([(2.8, 0), (2.8, 0.25)], (0, 0, 0), "satin", PALE, detail=24)
    shape.lathe(dome, (0, 0, 0), "gloss", 0xB7D0CB, detail=24)
    for k in range(6):
        a = k / 6 * TAU
        shape.tube([(math.cos(a) * r * 1.01, math.sin(a) * r * 1.01, z * 1.01) for r, z in dome], 0.05, "satin", PALE)


def _vegetable_beds(shape):
    for row in range(4):
        shape.box((3.6, 0.6, 0.2), (0, -1.5 + row, 0.08), "satin", ROCK)
        for i in range(8):
            shape.ball(0.22, (-1.55 + i * 0.44, -1.5 + row, 0.25), "satin", GREEN if row % 2 else SUN, detail=8)


def _scarecrow(shape):
    shape.tube([(0, 0, 0), (0, 0, 2.3)], 0.09, "satin", ROCK)
    shape.tube([(-1.0, 0, 1.65), (1.0, 0, 1.65)], 0.07, "satin", ROCK)
    shape.box((1.05, 0.8, 0.9), (0, 0, 2.75), "satin", PALE)
    shape.box((0.75, 0.08, 0.6), (0, -0.42, 2.75), "glow-room", 0xA8E6E0)


def _beehives(shape):
    for x, y in ((-0.7, 0), (0.7, -0.1), (0.05, 0.75)):
        shape.lathe([(0.52, 0), (0.55, 0.4), (0.45, 0.9), (0.25, 1.3), (0, 1.42)], (x, y, 0), "satin", SUN, detail=14)


def _laundry(shape):
    for side in (-2.3, 2.3):
        shape.tube([(side, 0, 0), (side, 0, 2.9)], 0.07, "satin", ROCK)
    shape.tube([(-2.3, 0, 2.8), (0, 0, 2.65), (2.3, 0, 2.8)], 0.02, "satin", DARK)
    for i, colour in enumerate((RED, PALE, TEAL, SUN, PINK)):
        shape.box((0.68, 0.03, 1.0), (-1.7 + i * 0.85, 0, 2.18), "satin", colour)


def _dock(shape):
    for i in range(9):
        shape.box((1.3, 0.36, 0.1), (0, 0.4 - i * 0.42, 0.36), "satin", ROCK)
    for x, y in ((-0.6, 0.3), (0.6, 0.3), (-0.6, -3.0), (0.6, -3.0)):
        shape.tube([(x, y, -1), (x, y, 0.75)], 0.09, "satin", DARK)
    shape.tube([(0.95, -0.4, 0), (0.95, -0.4, 2.3), (0.5, -0.4, 2.3)], 0.06, "satin", DARK)
    shape.ball(0.16, (0.5, -0.4, 2.05), "glow-lamp", 0xFFC46B)
    shape.ball((0.3, 0.35, 0.42), (0.15, -3.0, 0.8), "satin", SUN)


def _boat(shape):
    shape.ball((0.6, 1.25, 0.42), (0, 0, 0.15), "satin", RED)
    shape.box((1.0, 0.3, 0.08), (0, 0, 0.55), "satin", PALE)


def _easel(shape):
    for x, y in ((-0.6, 0), (0.6, 0), (0, 0.75)):
        shape.tube([(x, y, 0), (0, 0.05, 2.2)], 0.05, "satin", ROCK)
    shape.box((1.4, 0.07, 1.05), (0, -0.1, 1.5), "satin", PALE, turn=(-0.12, 0, 0))


def _hammock(shape):
    for side in (-2.4, 2.4):
        shape.tube([(side, 0, 0), (side, 0, 2.6)], 0.14, "satin", ROCK)
        shape.ball((1.15, 1.1, 1.0), (side, 0, 3.2), "satin", PINK, detail=18)
    shape.tube(
        [(-2.4, 0, 1.9), (-1.2, 0, 1.15), (0, 0, 0.95), (1.2, 0, 1.15), (2.4, 0, 1.9)],
        [0.06, 0.4, 0.5, 0.4, 0.06],
        "satin",
        TEAL,
        steps=4,
        flat=0.4,
    )


def _picnic(shape):
    for i in range(5):
        for j in range(5):
            shape.box((0.62, 0.62, 0.04), ((i - 2) * 0.62, (j - 2) * 0.62, 0.06), "satin", PALE if (i + j) % 2 else RED)
    shape.box((0.95, 0.65, 0.55), (0.6, 0.3, 0.35), "satin", ROCK)


def _reading_nook(shape):
    shape.box((1.7, 1.4, 0.7), (0, 0, 0.45), "satin", RED)
    shape.box((1.7, 0.4, 1.4), (0, 0.6, 1.0), "satin", RED)
    shape.tube([(1.5, 0.4, 0), (1.5, 0.4, 2.7)], 0.05, "satin", DARK)
    shape.lathe([(0.5, 2.5), (0.2, 3.05), (0, 3.05)], (1.5, 0.4, 0), "satin", PALE)
    shape.lathe([(0.6, 0), (0.7, 0.55), (0, 0.55)], (-1.6, -0.2, 0), "satin", ROCK)


def _cassette(shape):
    with shape.placed((0, 0, 1.55), (-0.3, 0, 0)):
        shape.box((3.6, 0.45, 2.3), (0, 0, 0), "satin", DARK, bevel=0.12)
        shape.box((3.0, 0.06, 0.7), (0, -0.24, 0.6), "satin", PALE)
        for side in (-0.85, 0.85):
            shape.lathe(
                [(0.38, 0), (0.38, 0.08), (0, 0.08)], (side, -0.22, -0.3), "satin", PLAIN, turn=(math.pi / 2, 0, 0)
            )


def _headphone_arch(shape):
    span = layout.PLACES["headphone-arch"]["span"]
    arc = [(math.cos(a) * span, 0, 3.6 + math.sin(a) * span) for a in [k / 16 * math.pi for k in range(17)]]
    shape.tube(arc, 0.26, "satin", DARK, detail=12)
    for side in (-1, 1):
        shape.tube([(side * span, 0, 0), (side * span, 0, 3.6)], 0.13, "satin", DARK)
        shape.lathe(
            [(0, -0.3), (0.95, -0.3), (0.95, 0.3), (0, 0.3)],
            (side * span, 0, 3.5),
            "satin",
            RED,
            turn=(0, math.pi / 2, 0),
        )


def _vending_machine(shape):
    shape.box((1.35, 1.0, 2.4), (0, 0, 1.2), "satin", RED, bevel=0.1)
    shape.box((1.0, 0.08, 1.2), (0, -0.5, 1.55), "glow-room", 0xA8E6E0)


STAND_INS = {
    "great-tree": _great_tree, "windmill": _windmill, "observatory": _observatory, "mast": _mast, "bookshop": _bookshop,
    "record-shop": _record_shop, "workshop": _workshop, "vending-machine": _vending_machine, "cabin": _cabin, "tent": _tent,
    "camp-fire": _camp_fire, "greenhouse": _greenhouse, "vegetable-beds": _vegetable_beds, "scarecrow": _scarecrow,
    "beehives": _beehives, "laundry": _laundry, "dock": _dock, "boat": _boat, "easel": _easel, "hammock": _hammock,
    "picnic": _picnic, "reading-nook": _reading_nook, "cassette": _cassette, "headphone-arch": _headphone_arch,
}  # fmt: skip
PINES = [
    (-12.8, -10.0, 0.65), (-17.4, -7.4, 1.0), (-17.6, -11.2, 1.25), (-12.4, -12.6, 1.05), (-7.0, -12.6, 0.95),
    (-5.6, -13.4, 0.75), (-12.6, -9.0, 0.6), (33.0, -9.6, 0.8), (32.0, -13.0, 1.0),
    (18.6, 10.6, 0.8),
]  # fmt: skip
ROUND_TREES = [
    (9.6, -9.4, 1.1), (18.4, -9.8, 0.8), (22.8, -7.2, 0.9), (31.0, -18.2, 1.0), (-8.6, -30.6, 0.85), (29.6, -21.4, 0.8),
    (-4.4, -17.4, 0.75),
]  # fmt: skip


def planting(collection):
    pine = Shape("pine", seed=204)
    pine.tube([(0, 0, -0.2), (0, 0, 1.2)], 0.2, "satin", ROCK)
    for k in range(4):
        pine.lathe([(1.7 - k * 0.36, 0.8 + k * 1.15), (0, 3.0 + k * 1.1)], (0, 0, 0), "satin", GREEN, detail=14)
    tree = Shape("small-round-tree", seed=205)
    tree.tube([(0, 0, -0.2), (0, 0, 2.0)], 0.2, "satin", ROCK)
    for at, r in (((0, 0, 3.0), 1.3), ((-0.9, -0.2, 2.6), 0.85), ((0.9, 0.1, 2.7), 0.9)):
        tree.ball(r, at, "satin", SUN, detail=18)
    for kind, spots, tall in ((source(pine), PINES, 6.3), (source(tree), ROUND_TREES, 4.3)):
        for i, (x, y, size) in enumerate(spots):
            if layout.in_cafe_picture((x, y), 1.75 * size, tall * size):
                raise ValueError(f"{kind.name} {i} shows in the cafe picture")
            copy_of(kind, collection, transform((x, y, layout.height(x, y)), (0, 0, i * 1.7), size))


def stand_ins():
    """Returns where the street lamps shine."""
    scenery = group("stand-ins")
    ground(scenery)
    cliffs(scenery)
    water = Shape("water", seed=203)
    _water(water)
    water.finish(scenery)
    for i, (name, build) in enumerate(STAND_INS.items()):
        shape = Shape(name, seed=210 + i)
        build(shape)
        shape.finish(scenery, at=layout.placed(name), turn=(0, 0, layout.PLACES[name]["turn"]))
    planting(scenery)
    post = source(lamp.street_lamp())
    glasses = []
    # The first lamp is the cafe corner's own.
    for x, y, turn in layout.LAMPS[1:]:
        at = transform((x, y, layout.height(x, y)), (0, 0, turn))
        copy_of(post, scenery, at)
        glasses.append(at @ Vector(lamp.GLASS))
    return glasses


def model():
    """Builds everything. Returns the points that carry light.

    What art/bake.py exports as the set <name> goes into the collection `set_group(name)` of art/kit/sets.py. All the
    rest still blocks and bounces light.
    """
    return {**cafe_corner.model(), "road": stand_ins()}


def light_day(points):
    return cafe_corner.light_day(points)


def light_night(points):
    settings = cafe_corner.light_night(points)
    rig = bpy.data.collections["light"]
    for glass in points["road"]:
        studio.lamp(rig, "street-light", glass - Vector((0, 0, 0.02)), cafe_corner.WARM, 420, 0.07)
    return settings


def main():
    options = arguments()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.addons.get("cycles") or bpy.ops.preferences.addon_enable(module="cycles")
    points = model()
    settings = light_day(points) if options.look == "day" else light_night(points)
    if options.look == "night":
        studio.bloom(0.35, 2.0)
    view = layout.VIEWS[options.view]
    ahead = (Vector(view["target"]) - Vector(view["position"])).normalized()
    focus = Vector(view["position"]) + ahead * view["focus"]
    studio.camera(view["position"], view["target"], view["lens"], focus, view["fstop"])
    out = options.out or os.path.join(ART, "out", "island", f"{options.view}-{options.look}.png")
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    if options.save:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out).replace(".png", ".blend"))
    studio.render(out, options.samples, options.percent, options.device, **settings)
    print(f"Rendered {options.view} by {options.look} to {out}")


if __name__ == "__main__":
    main()
