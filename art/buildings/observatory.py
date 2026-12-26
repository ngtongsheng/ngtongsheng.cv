"""The highland's station: the observatory with its slow dome, and the signal mast with dish and beacon.

The fronts face -Y. Both are seen from far, so they have shape rather than fine surface.
"""

import math

from mathutils import Matrix, Vector

from kit.joinery import arched_panel, door, stone_foot, window
from kit.palette import CHROME, CORAL, CREAM, DARK_WOOD, INK, IRON, MUSTARD, STONE, TEAL, TIMBER, WHITE
from kit.shaping import TAU, Shape, copy_of, mix, smoothstep, srgb, transform
from kit.turning import keep_turning
from land import layout
from props import backyard, plants, potted, storage

NAME, MAST = "observatory", "mast"
WALL, DOME = 2.9, 2.28
MAST_TOP = 6.3
BEACON_RED = 0xFF4A55
# What the lamp itself is painted with: anything paler burns out to white by night.
BEACON_DEEP = 0x9C0A10


def _tower(shape):
    white, damp = srgb(WHITE), srgb(0xD6C3AE)

    def weathered(v):
        return mix(damp, white, smoothstep(0.3, 1.5, v.z))

    shape.lathe([(2.42, 0), (2.34, 0.6), (2.28, WALL - 0.14), (2.28, WALL), (0, WALL)], (0, 0, 0), "plaster", weathered, detail=32, wobble=0.012)
    shape.ring(2.32, 0.11, (0, 0, WALL - 0.08), "wood", srgb(CREAM), detail=32, sides=5)
    shape.ring(2.34, 0.06, (0, 0, WALL - 0.42), "wood", srgb(TEAL), detail=32, sides=4)
    door(shape, (0, -2.4, 0.1), 1.05, 1.95, CORAL, DARK_WOOD)
    for turn in (-0.72, 0.72):
        window(shape, (math.sin(turn) * 2.3, -math.cos(turn) * 2.3, 1.35), 0.56, 0.78, CREAM, turn)
    # A little coral hood over the door.
    for side in (-1, 1):
        shape.box((0.86, 0.6, 0.09), (side * 0.36, -2.58, 2.42 - 0.02), "tile", shape.vary(CORAL, 0.06), turn=(0.12, side * 0.42, 0), bevel=0.025)
        shape.tube([(side * 0.66, -2.28, 1.95), (side * 0.66, -2.62, 2.26)], 0.035, "wood", srgb(DARK_WOOD), detail=6)
    # Star charts rolled up in a crate, and a stool.
    with shape.placed((1.55, -2.3, 0)):
        shape.box((0.55, 0.45, 0.4), (0, 0, 0.2), "wood", shape.vary(TIMBER), bevel=0.03)
        for k, x in enumerate((-0.14, 0.02, 0.16)):
            shape.tube([(x, 0, 0.3), (x * 1.8, 0.03 * k, 0.86 + 0.07 * k)], 0.055, "satin", srgb([CREAM, 0xBFE3DF, CREAM][k]), detail=8)


def _back(shape):
    """A star chart of tiles on the wall behind, that lights up at night, and a window on each side of it."""
    with shape.placed((0, 2.36, 0.5), (0, 0, math.pi)):
        arched_panel(shape, 1.35, 1.85, "satin", srgb(INK), MUSTARD)
        backyard.star_chart(shape, 1.35, 1.85)
        shape.box((1.75, 0.2, 0.1), (0, -0.04, -0.07), "stone", shape.vary(STONE, 0.08), bevel=0.03, rounds=2, wobble=0.012)
    for turn in (-2.3, -1.55, 1.55, 2.3):
        window(shape, (math.sin(turn) * 2.3, -math.cos(turn) * 2.3, 1.35), 0.56, 0.78, CREAM, turn)


def _meridian(angle, up, radius):
    return Vector((math.cos(angle) * math.cos(up) * radius, math.sin(angle) * math.cos(up) * radius, math.sin(up) * radius))


def _dome(shape):
    """Its foot is at the origin; the slit faces -Y."""
    profile = [(DOME * math.cos(a), DOME * math.sin(a)) for a in (i / 12 * math.radians(84) for i in range(13))]
    shape.lathe([*profile, (0, DOME)], (0, 0, 0), "plaster", srgb(TEAL), detail=32)
    shape.ring(DOME + 0.01, 0.1, (0, 0, 0.05), "satin", srgb(CREAM), detail=32, sides=5)
    for degrees in (-28, 32, 90, 148, 208):
        a = math.radians(degrees)
        shape.tube([_meridian(a, math.radians(k * 14.7), DOME + 0.015) for k in range(7)], 0.055, "satin", srgb(CREAM), detail=5)
    shape.ball((0.24, 0.24, 0.16), (0, 0, DOME), "satin", srgb(CREAM), detail=12)
    # The slit: a dark strip from the front over the top, between two rails.
    half, steps = 0.42, 16
    verts, faces = [], []
    for k in range(steps + 1):
        e = math.radians(3 + k / steps * 105)
        for x in (-half, -half / 2, 0, half / 2, half):
            r = math.sqrt((DOME + 0.045) ** 2 - x * x)
            verts.append((x, -math.cos(e) * r, math.sin(e) * r))
    faces = [[5 * k + i, 5 * k + i + 1, 5 * k + i + 6, 5 * k + i + 5] for k in range(steps) for i in range(4)]
    shape.add(verts, faces, "satin", INK)
    for x in (-half - 0.04, half + 0.04):
        r = math.sqrt((DOME + 0.05) ** 2 - x * x)
        shape.tube([(x, -math.cos(e) * r, math.sin(e) * r) for e in (math.radians(2 + k * 9) for k in range(13))], 0.07, "satin", srgb(CREAM), detail=7)
    # The telescope looks out of the slit.
    aim = Vector((0, -math.cos(math.radians(46)), math.sin(math.radians(46))))
    foot = Vector((0, 0, 0.45))

    def along(far):
        return foot + aim * far

    shape.tube([along(0.8), along(2.45)], 0.27, "satin", srgb(CREAM), detail=16)
    shape.tube([along(2.4), along(3.35)], 0.34, "satin", srgb(CREAM), detail=16)
    for far, r in ((2.42, 0.37), (3.3, 0.38), (1.9, 0.3)):
        shape.tube([along(far), along(far + 0.13)], r, "satin", srgb(MUSTARD), detail=16)
    shape.tube([along(3.42), along(3.45)], 0.28, "satin", srgb(0x1F3440), detail=16)
    shape.tube([along(1.6) + Vector((0.33, 0, 0.1)), along(2.9) + Vector((0.4, 0, 0.12))], 0.07, "satin", srgb(MUSTARD), detail=8)


def _mast(shape):
    iron = srgb(IRON)
    for side in (-1, 1):
        shape.box((0.42, 0.42, 0.3), (side * 0.68, 0, 0.08), "stone", shape.vary(STONE), bevel=0.06, rounds=2)
        shape.tube([(side * 0.68, 0, 0.1), (side * 0.1, 0, MAST_TOP)], [0.075, 0.055], "satin", iron, detail=8)

    def leg(z, side):
        return Vector((side * (0.68 - 0.58 * (z - 0.1) / (MAST_TOP - 0.1)), 0, z))

    heights = [0.55, 1.75, 2.95, 4.1, 5.15, MAST_TOP - 0.1]
    for k, (low, high) in enumerate(zip(heights, heights[1:])):
        shape.tube([leg(high, -1), leg(high, 1)], 0.038, "satin", iron, detail=6)
        shape.tube([leg(low, -1 if k % 2 else 1), leg(high, 1 if k % 2 else -1)], 0.025, "satin", iron, detail=5)
    shape.box((0.42, 0.34, 0.08), (0, 0, MAST_TOP), "satin", iron, bevel=0.02)
    # The dish, tipped up toward the front.
    tip = (0.8, 0, -0.85)
    with shape.placed((-0.25, -0.3, 4.3), tip):
        shape.lathe(
            [(0, -0.05), (0.42, -0.02), (0.82, 0.11), (1.05, 0.28), (1.07, 0.33), (1.0, 0.32), (0.78, 0.18), (0.4, 0.06), (0, 0.03)],
            (0, 0, 0), "satin", srgb(WHITE), detail=24,
        )  # fmt: skip
        shape.ring(1.04, 0.035, (0, 0, 0.32), "satin", srgb(CORAL), detail=28, sides=4)
        for a in (0.5, 2.6, 4.7):
            shape.tube([(math.cos(a) * 0.8, math.sin(a) * 0.8, 0.2), (0, 0, 0.82)], 0.02, "satin", iron, detail=5)
        shape.lathe([(0, 0), (0.11, 0.02), (0.11, 0.16), (0, 0.18)], (0, 0, 0.78), "satin", srgb(CORAL), detail=12)
    shape.tube([(0, 0, 4.3), (-0.3, -0.27, 4.3)], 0.08, "satin", iron, detail=8)
    # A cable down to a tool box.
    shape.tube([(0.1, 0.05, 4.0), (0.45, 0.2, 2.0), (0.9, 0.1, 0.35)], 0.022, "satin", srgb(INK), detail=5, steps=5)
    shape.box((0.5, 0.36, 0.34), (0.98, 0.06, 0.2), "satin", srgb(MUSTARD), bevel=0.06, rounds=2)


def _beacon(shape):
    shape.lathe([(0, 0), (0.15, 0), (0.15, 0.07), (0, 0.07)], (0, 0, 0), "glow-lamp", srgb(BEACON_RED), detail=12)
    shape.ball((0.18, 0.18, 0.22), (0, 0, 0.2), "glow-room", srgb(BEACON_DEEP), detail=14)


def build(collection):
    """Adds both at their places. Returns the lamps they light at night, as (point, watts) and a colour if not warm."""
    turn = layout.PLACES[NAME]["turn"]
    base = layout.placed(NAME)
    tower = Shape(NAME, seed=150)
    _tower(tower)
    _back(tower)
    tower.finish(collection, at=base, turn=(0, 0, turn))
    stone_foot(collection, base, turn, 2.48, 2, tower.random, gap=1.55, below=3)

    dome = Shape("observatory-dome", seed=151)
    _dome(dome)
    body = dome.finish(collection, at=layout.placed(NAME, 0, 0, WALL), turn=(0, 0, turn))
    keep_turning(body, "sway", axis=(0, 0, 1), speed=0.12, excited=3, reach=0.7)

    barrel = storage.barrel()
    x, y, *_ = layout.SEATS["observatory-cat"][1:]
    copy_of(barrel, collection, Matrix.Translation(layout.placed(NAME, x, y, layout.rise(NAME, x, y))))

    rng = tower.random
    for x, y in ((-1.0, 2.62), (1.02, 2.6)):
        pot = Matrix.Translation(layout.placed(NAME, x, y, layout.rise(NAME, x, y) - 0.02)) @ transform(scale=1.15)
        copy_of(plants.pot(), collection, pot)
        potted.blooms(collection, pot @ transform((0, 0, 0.27)), rng, kind="coral", spread=0.09)

    mast_turn = layout.PLACES[MAST]["turn"]
    mast = Shape("signal-mast", seed=152)
    _mast(mast)
    mast.finish(collection, at=layout.placed(MAST), turn=(0, 0, mast_turn))
    beacon = Shape("mast-beacon", seed=153)
    _beacon(beacon)
    top = layout.placed(MAST, 0, 0, MAST_TOP + 0.04)
    lit = beacon.finish(collection, at=top, turn=(0, 0, mast_turn), weighted=False)
    keep_turning(lit, "blink", speed=3.0, excited=2)
    return [
        (layout.placed(NAME, 0, -3.5, 2.7), 7),
        (top + Vector((0, 0, 0.2)), 8, srgb(BEACON_RED)),
    ]
