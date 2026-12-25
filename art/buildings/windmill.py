"""The windmill on the highland: cream tower on a stone foot, tiled cone roof and lattice sails that turn.

The front faces -Y. It is seen from far, so it has shape rather than fine surface.
"""

import math

from mathutils import Matrix, Vector

from kit.joinery import door, stone_foot, window
from kit.palette import CORAL, CREAM, DARK_WOOD, IRON, MUSTARD, TEAL, TIMBER, WHITE
from kit.shaping import TAU, Shape, copy_of, mix, smoothstep, srgb, transform
from kit.turning import keep_turning
from land import layout
from props import storage

NAME = "windmill"
# (height, radius) of the tower.
TOWER = [(0.0, 1.45), (0.55, 1.34), (2.6, 1.14), (5.55, 0.94)]
EAVE, APEX = 5.5, 7.75
HUB = (0.0, -1.55, 5.15)
SAIL = 2.85


def _radius(z):
    for (low, near), (high, far) in zip(TOWER, TOWER[1:]):
        if z <= high:
            break
    return near + (far - near) * min(1, max(0, (z - low) / (high - low)))


def _tower(shape):
    cream, damp = srgb(CREAM), srgb(0xD2AC84)

    def weathered(v):
        return mix(damp, cream, smoothstep(0.2, 1.8, v.z))

    steps = 14
    profile = [(_radius(z), z) for z in (TOWER[-1][0] * k / steps for k in range(steps + 1))]
    shape.lathe(profile, (0, 0, 0), "plaster", weathered, detail=20, wobble=0.012)
    for z in (2.55, 4.15):
        shape.ring(_radius(z) + 0.02, 0.07, (0, 0, z), "wood", shape.vary(TIMBER), detail=20, sides=4)


def _roof(shape):
    """Rows of round lipped tiles round a cone."""
    foot, rise = 1.42, APEX - EAVE
    shape.lathe([(_radius(EAVE) - 0.05, EAVE - 0.06), (foot - 0.06, EAVE), (0, APEX - 0.06)], (0, 0, 0), "wood", srgb(0x7A3830), detail=24)
    rows = 8
    for row in range(rows):
        t0, t1 = row / rows - 0.02, min(1.0, (row + 1.4) / rows)
        low, high = foot * (1 - t0) + 0.02, foot * (1 - t1) + 0.02
        count = max(6, round(TAU * low / 0.36))
        for k in range(count):
            a0 = (k + 0.5 * (row % 2) + 0.04) / count * TAU
            a1 = (k + 0.5 * (row % 2) + 0.96) / count * TAU
            middle = (a0 + a1) / 2
            lift = shape.random.uniform(0.0, 0.015)

            def at(a, r, t, out):
                return Vector((math.cos(a) * (r + out), math.sin(a) * (r + out), EAVE + rise * t))

            verts = [
                at(a0, low, t0, 0.07 + lift), at(middle, low, t0 - 0.025, 0.1 + lift), at(a1, low, t0, 0.07 + lift),
                at(a0, high, t1, 0.02), at(middle, high, t1, 0.04), at(a1, high, t1, 0.02),
            ]  # fmt: skip
            shade = shape.vary(shape.random.choice([CORAL, CORAL, 0xE05A46, 0xF27E62]), 0.1)
            shape.add(verts, [[0, 1, 4, 3], [1, 2, 5, 4]], "tile", shade)
    shape.lathe([(0.16, APEX - 0.14), (0.05, APEX + 0.1), (0, APEX + 0.1)], (0, 0, 0), "satin", srgb(MUSTARD), detail=12)
    shape.ball(0.1, (0, 0, APEX + 0.18), "satin", srgb(MUSTARD), detail=10)


def _front_of(z):
    return -_radius(z)


def _details(shape):
    door(shape, (0, _front_of(0.3) - 0.04, 0.1), 0.82, 1.6, 0x8A5A3C, DARK_WOOD)
    window(shape, (0, _front_of(2.9) - 0.01, 2.9), 0.56, 0.78, WHITE)
    for turn, z in ((-0.78, 1.75), (0.8, 3.45)):
        r = _radius(z) + 0.0
        window(shape, (math.sin(turn) * r, -math.cos(turn) * r, z), 0.42, 0.56, WHITE, turn)
    # The axle's bearing in the front of the cap.
    shape.box((0.5, 0.4, 0.5), (0, -_radius(HUB[2]) + 0.02, HUB[2]), "wood", srgb(DARK_WOOD), bevel=0.06)
    # Flour sacks by the door.
    for x, y, size, lean in ((-0.95, -1.5, 1.0, 0.1), (-1.32, -1.28, 0.85, -0.16), (-1.08, -1.72, 0.7, 0.4)):
        _sack(shape, (x, y, 0), size, lean)


def _sack(shape, at, size, lean):
    with shape.placed(at, (0, lean, 0), size):
        tan = shape.vary(0xD9B57E, 0.05)
        shape.lathe([(0, 0), (0.22, 0.01), (0.26, 0.16), (0.23, 0.46), (0.07, 0.62), (0.12, 0.74), (0, 0.72)], (0, 0, 0), "fabric", tan, detail=10, wobble=0.035)
        shape.ring(0.085, 0.024, (0, 0, 0.62), "fabric", srgb(TEAL), detail=10, sides=5)
        shape.box((0.2, 0.03, 0.14), (0, -0.25, 0.28), "fabric", srgb(CORAL), bevel=0.01)


def _hoist(shape):
    """Behind the mill: a loft hatch, and a beam over it that lifts the sacks."""
    with shape.placed(turn=(0, 0, math.pi)):
        low, wide, tall = 2.85, 0.78, 0.95
        face = _front_of(low) - 0.02
        for k in range(4):
            shape.box((wide / 4 - 0.012, 0.07, tall), ((k - 1.5) * wide / 4, face, low + tall / 2), "wood", shape.vary(0x8A5A3C, 0.12), bevel=0.012)
        for z in (low + 0.2, low + tall - 0.2):
            shape.box((wide - 0.06, 0.03, 0.08), (0, face - 0.045, z), "wood", shape.vary(DARK_WOOD, 0.06), bevel=0.01)
        for side in (-1, 1):
            shape.box((0.1, 0.2, tall + 0.16), (side * (wide / 2 + 0.03), face + 0.02, low + tall / 2), "wood", shape.vary(DARK_WOOD, 0.08), bevel=0.02)
        for z in (low - 0.05, low + tall + 0.05):
            shape.box((wide + 0.28, 0.22, 0.1), (0, face + 0.02, z), "wood", shape.vary(DARK_WOOD, 0.08), bevel=0.02)
        reach, height = -1.72, 4.42
        shape.box((0.14, 1.0, 0.15), (0, reach + 0.42, height), "wood", shape.vary(TIMBER, 0.06), bevel=0.025)
        shape.tube([(0, _front_of(4.0) + 0.02, 3.98), (0, reach + 0.35, height - 0.06)], 0.045, "wood", shape.vary(TIMBER, 0.06), detail=6)
        shape.ring(0.1, 0.028, (0, reach + 0.08, height - 0.17), "satin", srgb(IRON), turn=(0, math.pi / 2, 0), detail=12, sides=5)
        shape.tube([(0, reach, height - 0.17), (0, reach, 2.2)], 0.018, "fabric", srgb(0xD9B57A), detail=5)
        _sack(shape, (0, reach, 1.58), 0.9, 0.05)
        _sack(shape, (0.55, -1.62, -0.05), 0.95, -0.12)
    for turn, z in ((1.6, 1.55), (2.35, 3.05), (-1.75, 3.05), (-2.2, 1.45)):
        r = _radius(z)
        window(shape, (math.sin(turn) * r, -math.cos(turn) * r, z), 0.42, 0.56, WHITE, turn)


def _sails(shape):
    """Four lattice sails round the hub at the origin, in the X-Z plane, facing -Y."""
    round_front = (math.pi / 2, 0, 0)
    shape.lathe([(0, 0), (0.24, 0), (0.22, 0.2), (0.1, 0.3), (0, 0.32)], (0, 0.05, 0), "satin", srgb(DARK_WOOD), turn=round_front, detail=14)
    shape.tube([(0, 0, 0), (0, 0.55, 0)], 0.09, "satin", srgb(DARK_WOOD), detail=8)
    shape.ball(0.09, (0, -0.27, 0), "satin", srgb(MUSTARD), detail=10)
    for k in range(4):
        with shape.placed((0, 0, 0), (0, k * TAU / 4 + 0.42, 0)):
            shape.box((0.12, 0.1, SAIL - 0.05), (0, -0.03, SAIL / 2), "wood", shape.vary(TIMBER, 0.06), bevel=0.02)
            shape.box((0.065, 0.06, 2.15), (0.66, -0.02, 1.72), "wood", shape.vary(TIMBER, 0.06), bevel=0.015)
            for i in range(7):
                shape.box((0.68, 0.045, 0.05), (0.34, -0.04, 0.72 + i * 0.333), "wood", shape.vary(TIMBER, 0.06), bevel=0.01)
            shape.box((0.6, 0.02, 2.05), (0.35, 0.015, 1.72), "plaster", srgb(TEAL if k % 2 else WHITE), bevel=0.006)


def build(collection):
    """Adds the windmill at its place. Returns the lamps it lights at night, as (point, watts)."""
    turn = layout.PLACES[NAME]["turn"]
    base = layout.placed(NAME)
    shape = Shape(NAME, seed=140)
    _tower(shape)
    _roof(shape)
    _details(shape)
    _hoist(shape)
    shape.finish(collection, at=base, turn=(0, 0, turn))

    sails = Shape("windmill-sails", seed=141)
    _sails(sails)
    body = sails.finish(collection, at=layout.placed(NAME, *HUB), turn=(0, 0, turn))
    keep_turning(body, "spin", axis=(0, -1, 0), speed=0.7, excited=3)

    stone_foot(collection, base, turn, 1.44, 2, shape.random, gap=1.25)
    barrel = storage.barrel()
    copy_of(barrel, collection, Matrix.Translation(layout.placed(NAME, 1.2, -1.35, 0)) @ transform(scale=1.1))
    return [
        (layout.placed(NAME, 0, _front_of(3.2) - 0.45, 3.25), 24),
        (layout.placed(NAME, 0.4, -2.0, 1.7), 18),
    ]
