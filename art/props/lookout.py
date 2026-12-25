"""The lookout behind the cafe: a bench that faces the clouds, a brass telescope, a rope along the edge and a kite on a string.

Everything stands in the shade of the cafe as its approved picture sees it, so none of it shows there.
"""

import math

from mathutils import Matrix, Vector

from kit.palette import CORAL, CREAM, DARK_WOOD, IRON, MUSTARD, STONE, TEAL, TIMBER, WHITE, WOOD
from kit.shaping import TAU, Shape, srgb
from kit.turning import keep_turning
from land import layout

ROPE, BRASS = 0xD9B77A, 0xD9A441
# The bench looks north, away from the island.
BENCH, BENCH_TURN = (-0.7, 8.0), math.pi + 0.08
TELESCOPE = (0.75, 8.75)
# Along the edge, a metre from it.
POSTS = [(-3.0, 8.85), (-1.7, 9.15), (-0.3, 9.25), (0.95, 9.35)]
POST = 0.72
KITE = (-3.9, 12.6, 4.3)


def _ground(x, y):
    return Vector((x, y, layout.height(x, y)))


def _bench(shape):
    with shape.placed(_ground(*BENCH), (0, 0, BENCH_TURN)):
        for k in range(3):
            shape.box((1.7, 0.14, 0.06), (0, -0.17 + k * 0.17, 0.46), "wood", shape.vary(TEAL, 0.08), bevel=0.02, cuts=2, wobble=0.01)
        for z in (0.68, 0.9):
            shape.box((1.7, 0.05, 0.15), (0, 0.29 + (z - 0.68) * 0.25, z), "wood", shape.vary(TEAL, 0.08), turn=(-0.2, 0, 0), bevel=0.02, cuts=2, wobble=0.01)
        for side in (-1, 1):
            x = side * 0.68
            for y, top in ((-0.2, 0.44), (0.28, 0.95)):
                shape.tube([(x, y, -0.12), (x, y + (0.08 if top > 0.5 else 0), top)], 0.045, "wood", srgb(DARK_WOOD), detail=6)
            shape.box((0.08, 0.5, 0.06), (x, 0.03, 0.4), "wood", srgb(DARK_WOOD), bevel=0.015)
        shape.box((0.4, 0.13, 0.32), (0.5, 0.17, 0.67), "fabric", srgb(CORAL), turn=(-0.25, 0.1, 0), bevel=0.055, rounds=2)
        # A flask and its cup.
        shape.lathe([(0, 0), (0.05, 0), (0.05, 0.2), (0.035, 0.24), (0.035, 0.29), (0, 0.29)], (-0.55, 0, 0.49), "satin", srgb(MUSTARD), detail=9)
        shape.lathe([(0, 0), (0.035, 0), (0.045, 0.07), (0.035, 0.07), (0, 0.03)], (-0.38, -0.05, 0.49), "ceramic", srgb(CREAM), detail=9)


def _telescope(shape):
    foot = _ground(*TELESCOPE)
    head = foot + Vector((0, 0, 1.12))
    for k in range(3):
        a = k / 3 * TAU + 0.5
        shape.tube([_ground(foot.x + math.cos(a) * 0.36, foot.y + math.sin(a) * 0.36) - Vector((0, 0, 0.05)), head], [0.032, 0.026], "wood", srgb(TIMBER), detail=6)
    shape.ball(0.07, tuple(head), "metal", srgb(IRON), detail=8)
    ahead = Vector((0.35, 1, 0.22)).normalized()
    middle = head + Vector((0, 0, 0.1))
    for a, b, r, kind, colour in ((-0.42, -0.2, 0.05, "metal", BRASS), (-0.22, 0.2, 0.072, "paint", TEAL), (0.18, 0.55, 0.095, "paint", TEAL), (0.52, 0.6, 0.108, "metal", BRASS)):
        shape.tube([middle + ahead * a, middle + ahead * b], r, kind, srgb(colour), detail=10)
    shape.tube([middle + ahead * 0.17, middle + ahead * 0.22], 0.1, "metal", srgb(BRASS), detail=10)


def _railing(shape):
    tops = []
    for k, (x, y) in enumerate(POSTS):
        foot = _ground(x, y)
        shape.tube([foot - Vector((0, 0, 0.2)), foot + Vector((0, 0, POST))], [0.07, 0.058], "wood", shape.vary(WOOD, 0.12), detail=7)
        shape.ball((0.07, 0.07, 0.045), tuple(foot + Vector((0, 0, POST))), "satin", srgb((CORAL, CREAM)[k % 2]), detail=7)
        shape.ring(0.068, 0.018, tuple(foot + Vector((0, 0, POST - 0.12))), "fabric", srgb(ROPE), detail=9, sides=3)
        for i in range(3):
            a = i * 2.2 + k
            shape.box((0.16, 0.13, 0.1), tuple(foot + Vector((math.cos(a) * 0.14, math.sin(a) * 0.14, 0.02))), "stone", shape.vary(STONE, 0.1), turn=(0, 0, a), bevel=0.04)
        tops.append(foot + Vector((0, 0, POST - 0.12)))
    for a, b in zip(tops, tops[1:]):
        rope = [a.lerp(b, i / 6) - Vector((0, 0, 0.2 * math.sin(math.pi * i / 6))) for i in range(7)]
        shape.tube(rope, 0.022, "fabric", srgb(ROPE), detail=4)
    return tops


def _kite(collection, anchor):
    """The kite with its string and tail. It swings around the post it is tied to."""
    shape = Shape("lookout-kite", seed=552)
    at = Vector(KITE) - anchor
    # It leans on the wind that blows out from the island, and shows its face to the bench.
    lean = Matrix.Rotation(-0.35, 4, "X") @ Matrix.Rotation(0.3, 4, "Y")
    top, left, right, low = (at + lean @ Vector(spot) for spot in ((0, 0, 0.62), (-0.52, 0, 0.12), (0.52, 0, 0.12), (0, 0, -0.8)))
    middle, out = at + lean @ Vector((0, 0, 0.12)), lean @ Vector((0, 0.012, 0))
    for a, b, colour in ((top, left, CORAL), (right, top, MUSTARD), (low, right, CORAL), (left, low, MUSTARD)):
        shape.add([middle, a, b], [[0, 1, 2]], "fabric", srgb(colour))
        shape.add([middle + out, a + out, b + out], [[2, 1, 0]], "fabric", srgb(colour))
    for a, b in ((top, low), (left, right)):
        shape.tube([a + out * 2, b + out * 2], 0.014, "wood", srgb(TIMBER), detail=4)
    tail = [low + Vector((0.13 * math.sin(k * 1.3), 0.05 * k, -0.24 * k)) for k in range(7)]
    shape.tube(tail, 0.01, "fabric", srgb(CREAM), detail=3)
    for k, spot in enumerate(tail[1:]):
        for side in (-1, 1):
            shape.box((0.13, 0.02, 0.09), tuple(spot + Vector((side * 0.06, 0, 0))), "fabric", srgb((TEAL, CORAL, WHITE)[k % 3]), turn=(0, side * 0.35, 0), bevel=0.006)
    shape.tube([(0, 0, 0), tuple(middle * 0.5 - Vector((0, 0, 0.25))), tuple(middle)], 0.008, "fabric", srgb(WHITE), detail=3, steps=5)
    body = shape.finish(collection, at=anchor)
    keep_turning(body, "sway", axis=(0, 0, 1), speed=0.7, excited=1.5, reach=0.09)


def build(collection):
    shape = Shape("lookout", seed=551)
    _bench(shape)
    _telescope(shape)
    tops = _railing(shape)
    shape.finish(collection)
    _kite(collection, tops[0])
