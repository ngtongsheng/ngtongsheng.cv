"""The garden: a glass greenhouse, vegetable beds, a scarecrow with a screen for a face, beehives and a laundry line."""

import functools
import math

from mathutils import Matrix, Vector

from kit.palette import BLOSSOM, CORAL, CREAM, DARK_WOOD, INK, MUSTARD, PLUM, STONE, TEAL, TERRACOTTA, TIMBER, WHITE, WOOD
from kit.shaping import TAU, Shape, copy_of, source, srgb, transform
from kit.turning import keep_turning
from land import layout
from props import plants

SOIL, STRAW, BRASS = 0x5A3B28, 0xE6C36A, 0xD9A441
SCREEN = 0x8FE8E0
# The greenhouse: radius and height of the dome, the top of its stone foot, and half the angle the door takes.
DOME, RISE, FOOT, DOORWAY = 2.62, 2.45, 0.42, 0.34
DOOR_TOP = 0.74
BLOCKS = 16
SOUTH = -math.pi / 2


# --- Greenhouse -------------------------------------------------------------------------------------------------------


def _on_dome(a, t, out=0.0):
    return Vector(((DOME + out) * math.cos(t) * math.cos(a), (DOME + out) * math.cos(t) * math.sin(a), FOOT + (RISE + out) * math.sin(t)))


def _in_doorway(a, t):
    return abs((a - SOUTH + math.pi) % TAU - math.pi) < DOORWAY and t < DOOR_TOP


@functools.cache
def _block():
    made = Shape("greenhouse-block", seed=402)
    made.box((0.2, TAU * DOME / BLOCKS - 0.03, FOOT - 0.02), (0, 0, FOOT / 2 - 0.02), "stone", srgb(0xD8B7A0), bevel=0.05, wobble=0.015)
    return source(made)


@functools.cache
def _rib(low):
    """One meridian of the dome from elevation `low` up, at azimuth 0."""
    made = Shape(f"greenhouse-rib-{int(low * 100)}", seed=403)
    made.tube([_on_dome(0, low + (1.5 - low) * i / 6, 0.012) for i in range(7)], 0.042, "satin", srgb(WHITE), detail=4)
    return source(made)


@functools.cache
def _pebble():
    """The small stones round the foot of a post."""
    made = Shape("foot-pebble", seed=404)
    made.box((0.2, 0.17, 0.13), (0, 0, 0), "stone", srgb(STONE), bevel=0.05, wobble=0.02)
    return source(made)


def _foot(shape, collection, frame):
    for k in range(BLOCKS):
        a = SOUTH + (k + 0.5) / BLOCKS * TAU
        if not _in_doorway(a, 0):
            copy_of(_block(), collection, frame @ transform((math.cos(a) * DOME, math.sin(a) * DOME, 0), (0, 0, a)))
    sill = [a for a in (SOUTH + DOORWAY + (TAU - 2 * DOORWAY) * k / 24 for k in range(25))]
    shape.tube([_on_dome(a, 0, 0.03) for a in sill], 0.075, "satin", srgb(WHITE), detail=5)


def _glass(shape):
    around, up = 24, (0.0, 0.22, 0.44, DOOR_TOP, 0.98, 1.2, 1.4, 1.53)
    for i in range(around):
        a0, a1 = (SOUTH + i / around * TAU for i in (i, i + 1))
        for t0, t1 in zip(up, up[1:]):
            if _in_doorway((a0 + a1) / 2, (t0 + t1) / 2):
                continue
            shape.add([_on_dome(a0, t0), _on_dome(a1, t0), _on_dome(a1, t1), _on_dome(a0, t1)], [[0, 1, 2, 3]], "glass", srgb(0xD6F5EE))


def _ribs(shape, collection, frame):
    white = srgb(WHITE)
    for k in range(12):
        a = SOUTH + (k + 0.5) / 12 * TAU
        copy_of(_rib(DOOR_TOP if _in_doorway(a, 0) else 0.0), collection, frame @ transform(turn=(0, 0, a)))
    for t in (0.44, 0.98):
        span = TAU if t > DOOR_TOP else TAU - 2 * DOORWAY
        start = SOUTH + (TAU - span) / 2
        shape.tube([_on_dome(start + span * i / 20, t, 0.012) for i in range(21)], 0.034, "satin", white, detail=4)
    # The cap, a brass knob and a little vane.
    top = FOOT + RISE
    shape.lathe([(0.34, -0.06), (0.3, 0.05), (0.14, 0.14), (0, 0.16)], (0, 0, top), "satin", white, detail=14)
    shape.tube([(0, 0, top + 0.1), (0, 0, top + 0.52)], 0.022, "satin", srgb(BRASS), detail=6)
    shape.ball(0.08, (0, 0, top + 0.24), "satin", srgb(BRASS), detail=10)
    shape.add([(0.02, 0, top + 0.4), (0.34, 0, top + 0.47), (0.02, 0, top + 0.54)], [[0, 1, 2], [2, 1, 0]], "satin", srgb(CORAL))


def _porch(shape):
    """A white gabled doorway with its glass door standing open."""
    white = srgb(WHITE)
    front = -DOME - 0.12
    half = 0.66
    for side in (-1, 1):
        shape.box((0.12, 0.14, 2.0), (side * half, front, 1.0), "wood", shape.vary(WHITE, 0.03), bevel=0.025)
        # Side panes back to the dome.
        shape.add([(side * half, front, FOOT), (side * half, -2.0, FOOT), (side * half, -2.0, 1.95), (side * half, front, 1.95)], [[0, 1, 2, 3]] if side > 0 else [[3, 2, 1, 0]], "glass", srgb(0xD6F5EE))
        shape.box((0.08, abs(front + 2.0), 0.08), (side * half, (front - 2.0) / 2, FOOT), "wood", white, bevel=0.015)
        shape.box((0.84, 0.92, 0.07), (side * 0.38, front + 0.38, 2.17), "tile", shape.vary(TEAL, 0.06), turn=(0, side * 0.42, 0), bevel=0.025, cuts=2)
    shape.box((half * 2 + 0.16, 0.12, 0.12), (0, front, 2.0), "wood", white, bevel=0.025)
    shape.ball(0.075, (0, front - 0.08, 2.38), "satin", srgb(CORAL), detail=10)
    shape.box((1.3, 0.5, 0.09), (0, front - 0.16, 0.03), "stone", shape.vary(STONE), bevel=0.035, wobble=0.015)
    with shape.placed((-half + 0.06, front - 0.04, 0.06), (0, 0, -1.95)):
        for x in (0.05, 1.05):
            shape.box((0.1, 0.06, 1.84), (x, 0, 0.92), "wood", shape.vary(WHITE, 0.03), bevel=0.015)
        for z in (0.07, 0.72, 1.8):
            shape.box((1.0, 0.06, 0.11), (0.55, 0, z), "wood", shape.vary(WHITE, 0.03), bevel=0.015)
        shape.add([(0.1, 0, 0.1), (1.0, 0, 0.1), (1.0, 0, 1.76), (0.1, 0, 1.76)], [[0, 1, 2, 3], [3, 2, 1, 0]], "glass", srgb(0xD6F5EE))
        shape.ball(0.045, (0.92, -0.06, 0.95), "satin", srgb(BRASS), detail=8)


@functools.cache
def _bush(colour, seed):
    """A leafy clump of a few thick leaves, cheap enough to stand in rows."""
    made = Shape(f"greenhouse-bush-{seed}", seed=seed)
    rng = made.random
    for k in range(9):
        a, t = k * 2.4, 0.15 + 1.2 * (k / 9)
        out = Vector((math.cos(a) * math.cos(t), math.sin(a) * math.cos(t), math.sin(t)))
        made.ball((0.21, 0.125, 0.032), tuple(out * 0.2 + Vector((0, 0, 0.1))), "satin", made.vary(colour, 0.16), turn=(rng.uniform(-0.4, 0.4), -t * 0.8, a), detail=5)
    made.ball((0.17, 0.17, 0.16), (0, 0, 0.14), "satin", srgb(0x3F6B3A), detail=6)
    if colour == BLOSSOM:
        for k in range(6):
            a = k * 2.4
            made.ball(0.06, (math.cos(a) * 0.22, math.sin(a) * 0.22, 0.24 + 0.014 * k), "satin", made.vary(0xFFD3DC, 0.05), detail=5)
    return source(made)


def _inside(shape, collection, frame):
    """Planters in a half ring, a small lemon tree in the middle, a bench with pots and a lamp."""
    shape.lathe([(2.56, 0), (0, 0.02)], (0, 0, 0), "stone", srgb(0xC9A184), detail=32)
    for i in range(7):
        a = math.pi * (-0.12 + 1.24 * i / 6)
        at = Vector((math.cos(a) * 1.75, math.sin(a) * 1.75, 0))
        shape.box((0.42, 0.72, 0.46), tuple(at + Vector((0, 0, 0.23))), "wood", shape.vary(WOOD, 0.12), turn=(0, 0, a), bevel=0.03)
        shape.box((0.36, 0.64, 0.05), tuple(at + Vector((0, 0, 0.47))), "satin", srgb(SOIL), turn=(0, 0, a), bevel=0.012)
        colour = (0x62B56D, 0x7DD3BB, BLOSSOM)[i % 3]
        big = shape.random.uniform(1.25, 1.55)
        copy_of(_bush(colour, 400 + i % 3), collection, frame @ transform(tuple(at + Vector((0, 0, 0.47))), (0, 0, i * 1.9), big))
    shape.lathe([(0, 0), (0.26, 0), (0.35, 0.5), (0.39, 0.52), (0.39, 0.6), (0, 0.58)], (0, 0.55, 0), "satin", srgb(TERRACOTTA), detail=16)
    shape.tube([(0, 0.55, 0.55), (0.05, 0.55, 1.2), (-0.03, 0.55, 1.75)], [0.08, 0.06, 0.04], "wood", srgb(TIMBER), detail=8, steps=3)
    for x, y, z, big in ((0, 0.55, 1.82, 1.75), (-0.38, 0.47, 1.55, 1.15), (0.4, 0.6, 1.6, 1.15)):
        copy_of(_bush(0x62B56D, 400), collection, frame @ transform((x, y, z), (0, 0, x * 5), big))
    for k in range(9):
        a = k * 2.4
        shape.ball(0.08, (math.cos(a) * 0.5, 0.5 + math.sin(a) * 0.45, 1.75 + 0.28 * math.sin(k * 1.7)), "satin", srgb(MUSTARD), detail=6)
    kinds, pot = plants.flower_kinds(), plants.pot()
    for i, (x, y) in enumerate(((-1.3, -1.35), (-0.95, -1.7), (1.25, -1.4), (0.95, -1.75), (1.7, -0.95))):
        copy_of(pot, collection, frame @ transform((x, y, 0.02), (0, 0, i), 1.2))
        copy_of(kinds[("coral", "white", "plum", "mustard", "coral")[i]], collection, frame @ transform((x, y, 0.34), (0, 0, i * 2.0), 1.6))
    shape.tube([(0, 0, FOOT + RISE - 0.05), (0, 0, 2.38)], 0.012, "metal", srgb(INK), detail=5)
    shape.lathe([(0.3, 2.24), (0.22, 2.34), (0.06, 2.42), (0, 2.42)], (0, 0, 0), "satin", srgb(CORAL), detail=14)
    shape.ball((0.13, 0.13, 0.1), (0, 0, 2.23), "glow-room", srgb(0xFFD9A0), detail=10)


def _greenhouse(collection):
    frame = layout.frame("greenhouse")
    shape = Shape("greenhouse", seed=401)
    _foot(shape, collection, frame)
    _ribs(shape, collection, frame)
    _porch(shape)
    # A little above the lawn below it.
    lift = Vector((0, 0, 0.06))
    with shape.placed(lift):
        _inside(shape, collection, frame @ Matrix.Translation(lift))
    _glass(shape)
    shape.finish(collection, at=frame.translation, turn=frame.to_euler())
    return [(frame @ Vector((0, -0.4, 1.9)), 70, (1.0, 0.66, 0.36), 0)]


# --- Vegetable beds ---------------------------------------------------------------------------------------------------


@functools.cache
def _carrot():
    made = Shape("veg-carrot", seed=411)
    made.lathe([(0, -0.08), (0.05, -0.02), (0.085, 0.035), (0.055, 0.075), (0, 0.085)], (0, 0, 0), "satin", srgb(0xF2803A), detail=9)
    for k in range(7):
        a = k * 2.4
        lean = 0.08 + 0.05 * (k % 3)
        made.tube([(0, 0, 0.07), (math.cos(a) * lean * 0.5, math.sin(a) * lean * 0.5, 0.26), (math.cos(a) * lean * 1.7, math.sin(a) * lean * 1.7, 0.38)], [0.014, 0.034, 0.004], "satin", made.vary(0x7CC15F, 0.14), detail=4)
    return source(made)


@functools.cache
def _cabbage():
    made = Shape("veg-cabbage", seed=412)
    made.ball((0.14, 0.14, 0.13), (0, 0, 0.13), "satin", srgb(0xB7E08A), detail=10, wobble=0.02)
    for k in range(7):
        a = k / 7 * TAU
        made.ball((0.13, 0.15, 0.025), (math.cos(a) * 0.14, math.sin(a) * 0.14, 0.085), "satin", made.vary(0x6FAE58, 0.14), turn=(0, -0.75, a), detail=8, wobble=0.022)
    return source(made)


@functools.cache
def _pumpkin():
    made = Shape("veg-pumpkin", seed=413)
    ribs, rows = 24, (0.02, 0.3, 0.7, 1.15, 1.6, 2.1, 2.6, 2.95)
    verts, faces = [], []
    for t in rows:
        for k in range(ribs):
            a = k / ribs * TAU
            r = math.sin(t) * 0.21 * (1 + 0.11 * abs(math.cos(a * 4)))
            verts.append((math.cos(a) * r, math.sin(a) * r, 0.15 - math.cos(t) * 0.14))
    for j in range(len(rows) - 1):
        for k in range(ribs):
            n = (k + 1) % ribs
            faces.append([j * ribs + k, j * ribs + n, (j + 1) * ribs + n, (j + 1) * ribs + k])
    made.add(verts, faces, "satin", srgb(0xF29A3C))
    made.tube([(0, 0, 0.27), (0.02, 0, 0.34), (0.07, 0.01, 0.37)], [0.035, 0.025, 0.018], "wood", srgb(0x6B7A35), detail=6)
    made.ball((0.14, 0.1, 0.015), (0.2, 0.08, 0.04), "satin", srgb(0x5FA548), turn=(0, -0.2, 0.5), detail=8)
    return source(made)


@functools.cache
def _tomato():
    made = Shape("veg-tomato", seed=414)
    made.tube([(0.05, 0.04, 0), (0.05, 0.04, 0.72)], 0.018, "wood", srgb(TIMBER), detail=5)
    for k in range(8):
        a, z = k * 2.4, 0.12 + k * 0.07
        made.ball((0.135, 0.085, 0.024), (math.cos(a) * 0.09, math.sin(a) * 0.09, z), "satin", made.vary(0x4E8F45, 0.15), turn=(0, -0.3, a), detail=4)
    for k in range(5):
        a = k * 2.1 + 0.4
        made.ball(0.055, (math.cos(a) * 0.13, math.sin(a) * 0.13, 0.2 + k * 0.09), "satin", srgb(0xE8503C), detail=8)
    return source(made)


def _watering_can(shape, at, turn):
    teal = srgb(TEAL)
    with shape.placed(at, (0, 0, turn)):
        shape.lathe([(0, 0), (0.19, 0), (0.2, 0.02), (0.175, 0.34), (0.185, 0.36), (0.15, 0.36), (0.14, 0.3), (0, 0.3)], (0, 0, 0), "paint", teal, detail=12)
        shape.tube([(0.16, 0, 0.09), (0.34, 0, 0.22), (0.47, 0, 0.36)], [0.045, 0.03, 0.022], "paint", teal, detail=8)
        shape.lathe([(0.022, 0), (0.075, 0.075), (0.06, 0.085), (0, 0.085)], (0.47, 0, 0.36), "metal", srgb(0xC9CFD8), turn=(0, 0.75, 0), detail=12)
        shape.tube([(-0.16, 0, 0.3), (-0.31, 0, 0.27), (-0.3, 0, 0.13), (-0.17, 0, 0.07)], 0.022, "paint", teal, detail=7, steps=4)
        shape.tube([(-0.12, 0, 0.35), (-0.04, 0, 0.5), (0.1, 0, 0.36)], 0.022, "paint", teal, detail=7, steps=5)


def _vegetable_beds(collection):
    frame = layout.frame("vegetable-beds")
    shape = Shape("vegetable-beds", seed=415)
    kinds = (_carrot(), _cabbage(), _pumpkin(), _tomato())
    for row, kind in enumerate(kinds):
        y = -1.5 + row
        ground = layout.rise("vegetable-beds", 0, y)
        for side in (-1, 1):
            shape.box((3.7, 0.08, 0.24), (0, y + side * 0.36, ground + 0.07), "wood", shape.vary(WOOD, 0.14), bevel=0.02, cuts=1, wobble=0.012)
            shape.box((0.09, 0.76, 0.28), (side * 1.85, y, ground + 0.09), "wood", shape.vary(DARK_WOOD, 0.1), bevel=0.02)
        shape.box((3.62, 0.66, 0.2), (0, y, ground + 0.05), "satin", srgb(SOIL), bevel=0.04, cuts=2, wobble=0.03)
        count = 6 if row == 2 else 8
        for i in range(count):
            x = -1.58 + 3.16 * i / (count - 1) + shape.jitter(0.05)
            size = shape.random.uniform(0.95, 1.25) * (1.15 if row == 2 else 1.0)
            copy_of(kind, collection, frame @ transform((x, y + shape.jitter(0.06), ground + 0.13), (0, 0, shape.random.uniform(0, TAU)), size))
        # A label on a stick at the end of the row.
        shape.box((0.04, 0.03, 0.42), (2.08, y, ground + 0.2), "wood", shape.vary(TIMBER), turn=(0, 0.06, 0), bevel=0.008)
        shape.box((0.26, 0.035, 0.17), (2.09, y - 0.02, ground + 0.44), "wood", srgb(CREAM), turn=(0, shape.jitter(0.09), 0), bevel=0.01)
        shape.ball((0.05, 0.012, 0.05), (2.09, y - 0.04, ground + 0.44), "satin", srgb((0xEF8F5A, 0x6FAE58, 0xF29A3C, 0xE8503C)[row]), detail=5)
    # Beside the gardener: the watering can, a basket of what was picked and a fork left standing.
    ground = layout.rise("vegetable-beds", 2.8, -0.8)
    _watering_can(shape, (2.8, -0.8, ground), 2.6)
    x, y = 2.6, 1.0
    basket = layout.rise("vegetable-beds", x, y)
    shape.lathe([(0, 0), (0.24, 0), (0.31, 0.22), (0.33, 0.24), (0.29, 0.25), (0.26, 0.17), (0, 0.16)], (x, y, basket), "wood", srgb(0xC28E55), detail=10)
    shape.ring(0.3, 0.025, (x, y, basket + 0.12), "wood", srgb(0x8A5A34), detail=12, sides=4)
    for k, kind in enumerate((_carrot(), _tomato(), _cabbage())):
        a = k * 2.1
        copy_of(kind, collection, frame @ transform((x + math.cos(a) * 0.1, y + math.sin(a) * 0.1, basket + 0.19), (1.2 if k == 0 else 0, 0, a), 0.75 if k != 1 else 0.5))
    shape.tube([(x - 0.2, y + 0.6, basket - 0.05), (x - 0.1, y + 0.65, basket + 0.75)], 0.025, "wood", srgb(TIMBER), detail=6)
    shape.box((0.2, 0.05, 0.05), (x - 0.097, y + 0.652, basket + 0.77), "wood", srgb(CORAL), bevel=0.015)
    shape.finish(collection, at=frame.translation, turn=frame.to_euler())


# --- Scarecrow --------------------------------------------------------------------------------------------------------


def _straw(shape, at, way, count=9, long=0.24):
    for _ in range(max(3, count // 2)):
        tip = Vector(at) + (Vector(way) + Vector((shape.jitter(0.5), shape.jitter(0.5), shape.jitter(0.5)))).normalized() * long
        shape.tube([at, tip], [0.034, 0.005], "fabric", shape.vary(STRAW, 0.14), detail=3)


def _scarecrow(collection):
    frame = layout.frame("scarecrow")
    shape = Shape("scarecrow", seed=421)
    shape.tube([(0, 0.05, -0.15), (0.02, 0.05, 1.2), (0, 0.04, 2.3)], [0.095, 0.085, 0.07], "wood", shape.vary(WOOD, 0.08), detail=9)
    for k in range(6):
        a = k / 6 * TAU
        copy_of(_pebble(), collection, frame @ transform((math.cos(a) * 0.2, math.sin(a) * 0.2, 0.05), (0, 0, a)))
    shape.tube([(-1.08, 0.02, 1.68), (1.08, 0.02, 1.72)], 0.055, "wood", shape.vary(TIMBER), detail=8)
    shirt = srgb(CORAL)
    shape.box((0.56, 0.38, 0.66), (0, 0, 1.4), "fabric", shirt, bevel=0.12, rounds=2, cuts=1, wobble=0.025)
    shape.box((0.82, 0.37, 0.3), (0, 0, 1.69), "fabric", shirt, bevel=0.14, rounds=2, cuts=1, wobble=0.015)
    for x in (-0.16, 0.05, 0.2):
        shape.box((0.04, 0.014, 0.56), (x, -0.196, 1.44), "fabric", srgb(CREAM), bevel=0.005)
    for z in (1.3, 1.55):
        shape.box((0.5, 0.014, 0.035), (0, -0.2, z), "fabric", srgb(CREAM), bevel=0.005)
    for side in (-1, 1):
        shape.box((0.2, 0.02, 0.08), (side * 0.08, -0.19, 1.77), "fabric", srgb(CREAM), turn=(0, side * 0.55, 0), bevel=0.008)
    for side in (-1, 1):
        shape.tube([(side * 0.3, 0, 1.7), (side * 0.6, -0.01, 1.66), (side * 0.9, 0, 1.68)], [0.17, 0.13, 0.11], "fabric", shirt, detail=10, steps=2)
        _straw(shape, (side * 0.9, 0, 1.68), (side, -0.1, -0.35), 11, 0.3)
    shape.box((0.575, 0.395, 0.07), (0, 0, 1.19), "fabric", srgb(0x8A5A34), bevel=0.015)
    for x in (-0.2, 0, 0.2):
        _straw(shape, (x, 0, 1.08), (0, -0.1, -1), 6, 0.28)
    shape.box((0.2, 0.02, 0.2), (0.12, -0.205, 1.36), "fabric", srgb(MUSTARD), turn=(0, 0.2, 0), bevel=0.008)
    # The head: a screen in a cream case, with a face on it, two feelers and a straw hat tipped back.
    with shape.placed((0, 0, 2.36), (0, 0.07, 0)):
        shape.box((0.95, 0.66, 0.72), (0, 0, 0), "paint", srgb(CREAM), bevel=0.16, rounds=2)
        shape.box((0.76, 0.06, 0.54), (0, -0.32, 0), "satin", srgb(INK), bevel=0.05, rounds=2)
        shape.box((0.66, 0.02, 0.45), (0, -0.355, 0), "glow-room", srgb(SCREEN), bevel=0.02)
        for x in (-0.16, 0.16):
            shape.box((0.09, 0.012, 0.13), (x, -0.372, 0.06), "satin", srgb(INK), bevel=0.04, rounds=2)
        shape.tube([(-0.14, -0.372, -0.09), (0, -0.372, -0.15), (0.14, -0.372, -0.09)], 0.02, "satin", srgb(INK), detail=6, steps=4)
        for x in (-0.25, 0.25):
            shape.ball((0.05, 0.008, 0.03), (x, -0.37, -0.07), "satin", srgb(CORAL), detail=6)
        shape.ball(0.05, (0.36, -0.34, -0.3), "satin", srgb(CORAL), detail=8)
        for side in (-1, 1):
            shape.tube([(side * 0.18, 0, 0.34), (side * 0.3, 0, 0.62), (side * 0.46, -0.02, 0.8)], 0.02, "metal", srgb(INK), detail=6, steps=3)
            shape.ball(0.065, (side * 0.46, -0.02, 0.8), "satin", srgb(CORAL), detail=7)
        with shape.placed((0, 0.08, 0.38), (-0.16, 0, 0)):
            shape.lathe([(0.52, -0.01), (0.54, 0.02), (0.29, 0.06), (0.25, 0.25), (0.12, 0.3), (0, 0.3)], (0, 0, 0), "fabric", srgb(STRAW), detail=16, wobble=0.012)
            shape.ring(0.272, 0.028, (0, 0, 0.1), "fabric", srgb(CORAL), detail=12, sides=4)
        # The back of the screen: slots for air, a socket with its cable and a label.
        for k in range(4):
            shape.box((0.44, 0.03, 0.035), (-0.08, 0.325, 0.17 - k * 0.075), "satin", srgb(INK), bevel=0.01)
        shape.box((0.2, 0.03, 0.13), (-0.2, 0.325, -0.2), "satin", srgb(TEAL), bevel=0.012)
        shape.lathe([(0.06, 0), (0.05, 0.05), (0, 0.05)], (0.24, 0.32, -0.18), "satin", srgb(CORAL), turn=(-math.pi / 2, 0, 0), detail=8)
        shape.tube([(0.24, 0.36, -0.18), (0.25, 0.46, -0.32), (0.14, 0.36, -0.52), (0.05, 0.24, -0.62)], 0.018, "satin", srgb(INK), detail=5, steps=3)
    # Behind: crossed braces, and a patch sewn on.
    for side in (-1, 1):
        shape.box((0.07, 0.016, 0.72), (side * 0.03, 0.195, 1.5), "fabric", srgb(0x8A5A34), turn=(0, side * 0.42, 0), bevel=0.005)
    shape.box((0.2, 0.018, 0.17), (-0.16, 0.197, 1.31), "fabric", srgb(TEAL), turn=(0, 0.15, 0), bevel=0.006)
    shape.finish(collection, at=frame.translation, turn=frame.to_euler())
    return [(frame @ Vector((0, -0.8, 2.36)), 7, (0.45, 0.95, 0.9), 0)]


# --- Beehives ---------------------------------------------------------------------------------------------------------


@functools.cache
def _skep():
    """A straw hive of five coils on a little bench."""
    shape = Shape("skep", seed=431)
    for x in (-0.36, 0.36):
        for y in (-0.3, 0.3):
            shape.box((0.08, 0.08, 0.34), (x, y, 0.13), "wood", shape.vary(DARK_WOOD), bevel=0.018)
    shape.box((0.94, 0.8, 0.09), (0, 0, 0.33), "wood", shape.vary(WOOD, 0.12), bevel=0.025, cuts=2, wobble=0.012)
    z = 0.37
    for r in (0.43, 0.425, 0.385, 0.31, 0.2):
        shape.lathe([(r * 0.86, z), (r * 0.98, z + 0.035), (r, z + 0.1), (r * 0.94, z + 0.16), (r * 0.8, z + 0.185)], (0, 0, 0), "fabric", shape.vary(MUSTARD, 0.08), detail=10)
        z += 0.17
    shape.lathe([(0.17, z), (0.09, z + 0.08), (0, z + 0.09)], (0, 0, 0), "fabric", srgb(0xD9962F), detail=14)
    shape.ball(0.055, (0, 0, z + 0.1), "wood", srgb(TIMBER), detail=8)
    shape.ball((0.11, 0.035, 0.085), (0, -0.425, 0.44), "satin", srgb(0x2A1A12), detail=10)
    shape.box((0.3, 0.14, 0.035), (0, -0.46, 0.38), "wood", shape.vary(TIMBER), bevel=0.01)
    return source(shape)


def _beehives(collection):
    frame = layout.frame("beehives")
    for x, y, size in ((-0.66, -0.05, 1.0), (0.66, -0.2, 0.92), (0.05, 0.72, 1.08)):
        copy_of(_skep(), collection, frame @ transform((x, y, layout.rise("beehives", x, y)), scale=size))


# --- Laundry ----------------------------------------------------------------------------------------------------------


def _panel(shape, top, bottom, high, low, colour, columns=4, lines=4, ripple=0.022):
    """A piece of cloth from the edge `top` (left, right) at height `high` down to `bottom` at `low`. Its folds go by
    the height, so that pieces one below another meet."""
    rows = []
    for j in range(lines + 1):
        t = j / lines
        left, right = top[0] + (bottom[0] - top[0]) * t, top[1] + (bottom[1] - top[1]) * t
        z = high + (low - high) * t
        rows.append([
            (left + (right - left) * i / columns, math.sin(i / columns * math.pi * 3 + 1) * ripple * (0.3 + min(1.0, abs(z))), z)
            for i in range(columns + 1)
        ])  # fmt: skip
    shape.sheet(rows, "fabric", colour)


def _garment(shape, kind):
    """Hangs below the origin, which lies on the line."""
    if kind == 0:  # a coral shirt
        colour = srgb(CORAL)
        _panel(shape, (-0.27, 0.27), (-0.3, 0.3), -0.04, -0.78, colour)
        for side in (-1, 1):
            _panel(shape, sorted((side * 0.24, side * 0.4)), sorted((side * 0.3, side * 0.5)), -0.04, -0.32, colour, columns=2, lines=3)
        shape.tube([(-0.09, 0.02, -0.04), (0, 0.02, -0.13), (0.09, 0.02, -0.04)], 0.018, "fabric", srgb(CREAM), detail=5, steps=3)
    elif kind == 1:  # a white towel with two coral stripes
        edges = (0.02, -0.64, -0.71, -0.77, -0.84, -0.92)
        for k, (high, low) in enumerate(zip(edges, edges[1:])):
            _panel(shape, (-0.32, 0.32), (-0.32, 0.32), high, low, srgb(CORAL if k % 2 else WHITE), lines=4 if k == 0 else 1)
    elif kind == 2:  # teal trousers
        colour = srgb(TEAL)
        _panel(shape, (-0.26, 0.26), (-0.28, 0.28), -0.02, -0.34, colour, lines=2)
        _panel(shape, (-0.28, -0.01), (-0.34, -0.11), -0.34, -0.94, colour, columns=3)
        _panel(shape, (0.01, 0.28), (0.11, 0.34), -0.34, -0.94, colour, columns=3)
        shape.box((0.54, 0.05, 0.06), (0, 0, -0.045), "fabric", srgb(0x2F8C86), bevel=0.02)
    elif kind == 3:  # a mustard dress
        colour = srgb(MUSTARD)
        _panel(shape, (-0.18, 0.18), (-0.15, 0.15), -0.04, -0.34, colour, lines=3)
        _panel(shape, (-0.15, 0.15), (-0.36, 0.36), -0.34, -0.92, colour, columns=6, ripple=0.045)
        for side in (-1, 1):
            shape.ball((0.09, 0.03, 0.07), (side * 0.2, 0, -0.1), "fabric", colour, detail=8)
        shape.tube([(-0.16, -0.035, -0.35), (0.16, -0.035, -0.35)], 0.022, "fabric", srgb(CORAL), detail=6)
    else:  # a plum blanket with cream checks
        _panel(shape, (-0.31, 0.31), (-0.31, 0.31), 0.02, -0.72, srgb(PLUM))
        for x in (-0.14, 0.14):
            shape.box((0.05, 0.08, 0.68), (x, 0, -0.36), "fabric", srgb(CREAM), bevel=0.004, cuts=1)
        for z in (-0.25, -0.52):
            shape.box((0.6, 0.085, 0.045), (0, 0, z), "fabric", srgb(CREAM), bevel=0.004, cuts=1)
    for x in (-0.19, 0.19):
        shape.box((0.045, 0.09, 0.13), (x * (0.7 if kind == 3 else 1), 0, -0.015), "wood", shape.vary(0xD9A86A), bevel=0.012)


def _line_height(x):
    return 2.68 + 0.14 * (x / 2.3) ** 2


def _laundry(collection):
    frame = layout.frame("laundry")
    shape = Shape("laundry-line", seed=441)
    for side in (-1, 1):
        x = side * 2.3
        ground = layout.rise("laundry", x, 0)
        shape.tube([(x, 0, ground - 0.15), (x + side * 0.03, 0, 1.5), (x, 0, 2.92)], [0.1, 0.085, 0.07], "wood", shape.vary(WOOD, 0.1), detail=9)
        shape.box((0.1, 0.6, 0.09), (x, 0, 2.84), "wood", shape.vary(TIMBER, 0.1), bevel=0.025)
        shape.ball(0.085, (x, 0, 2.95), "satin", srgb(CORAL), detail=10)
        for k in range(4):
            a = k / 4 * TAU + 0.6
            copy_of(_pebble(), collection, frame @ transform((x + math.cos(a) * 0.17, math.sin(a) * 0.17, ground + 0.04), (0, 0, a)))
    shape.tube([(x, 0, _line_height(x)) for x in (-2.3 + 4.6 * i / 14 for i in range(15))], 0.014, "fabric", srgb(CREAM), detail=4)
    # The basket the washing came out of.
    ground = layout.rise("laundry", -1.45, -0.55)
    shape.lathe([(0, 0), (0.28, 0), (0.37, 0.34), (0.39, 0.37), (0.34, 0.39), (0.3, 0.3), (0, 0.28)], (-1.45, -0.55, ground), "wood", srgb(0xC28E55), detail=10)
    for z in (0.12, 0.25):
        shape.ring(0.31 + z * 0.2, 0.022, (-1.45, -0.55, ground + z), "wood", srgb(0x8A5A34), detail=10, sides=3)
    for k, colour in enumerate((WHITE, CORAL, TEAL)):
        shape.ball((0.24, 0.17, 0.08), (-1.45 + (k - 1) * 0.08, -0.55 + (k % 2) * 0.07, ground + 0.33 + k * 0.045), "fabric", srgb(colour), turn=(0, 0, k), detail=7, wobble=0.04)
    shape.finish(collection, at=frame.translation, turn=frame.to_euler())
    for i in range(5):
        x = -1.72 + i * 0.86
        cloth = Shape(f"laundry-cloth-{i}", seed=442 + i)
        _garment(cloth, i)
        body = cloth.finish(collection, at=frame @ Vector((x, 0, _line_height(x))), turn=frame.to_euler())
        # Each at its own pace, or the five would swing as one.
        keep_turning(body, "sway", axis=(1, 0, 0), speed=1.55 + (i * 2 % 5) * 0.13, excited=1.5, reach=0.2)


def build(collection):
    """Adds the garden at its places. Returns its lamps as (point, watts at night, colour, watts by day)."""
    lamps = _greenhouse(collection)
    _vegetable_beds(collection)
    lamps += _scarecrow(collection)
    _beehives(collection)
    _laundry(collection)
    return lamps
