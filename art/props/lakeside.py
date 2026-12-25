"""The pond side: a plank dock with what lies on it, a coral rowing boat and the painter's easel.

The dock and the boat take their heights from the water, which is the origin of their frames.
"""

import functools
import math

from mathutils import Vector

from kit.palette import BLOSSOM, CORAL, CREAM, DARK_WOOD, IRON, MUSTARD, PLUM, TEAL, TIMBER, WHITE, WOOD
from kit.shaping import TAU, Shape, copy_of, source, srgb, transform
from kit.turning import keep_turning
from kit.walls import lantern
from land import layout
from props import storage

ROPE = 0xD9B77A
# The top of the planks, where the layout seats the fishing cat.
DECK = layout.SEATS["fishing-cat"][3]
SHORE, END, HALF = 1.45, -3.55, 0.66
POSTS = (1.15, -1.05, -3.3)


@functools.cache
def _rope_wraps():
    """Two turns of rope round a post."""
    made = Shape("rope-wraps", seed=452)
    for low in (-0.025, 0.033):
        made.lathe([(0.09, low), (0.126, low + 0.014), (0.126, low + 0.038), (0.09, low + 0.052)], (0, 0, 0), "fabric", made.vary(ROPE, 0.08), detail=8)
    return source(made)


def _planks(shape):
    count = 14
    step = (SHORE - END) / count
    for i in range(count):
        y = SHORE - (i + 0.5) * step
        shape.box(
            (HALF * 2 + shape.jitter(0.07), step - 0.045, 0.085),
            (shape.jitter(0.035), y, DECK - 0.043 + shape.jitter(0.006)),
            "wood", shape.vary(0xB98557, 0.16), turn=(0, 0, shape.jitter(0.035)), bevel=0.022, cuts=1, wobble=0.01,
        )
    for x in (-0.46, 0.46):
        shape.box((0.11, SHORE - END - 0.1, 0.13), (x, (SHORE + END) / 2, DECK - 0.15), "wood", shape.vary(DARK_WOOD, 0.08), bevel=0.025, cuts=3, wobble=0.012)


def _posts(shape, collection, frame):
    for x in (-HALF - 0.06, HALF + 0.06):
        tops = []
        for y in POSTS:
            top = DECK + 0.38
            shape.tube([(x + shape.jitter(0.02), y, -1.05), (x, y, top)], [0.11, 0.085], "wood", shape.vary(DARK_WOOD, 0.1), detail=8)
            shape.ball((0.095, 0.095, 0.05), (x, y, top), "wood", shape.vary(0xC89A6A, 0.08), detail=8)
            copy_of(_rope_wraps(), collection, frame @ transform((x, y, DECK + 0.14), (0, 0, y)))
            tops.append(Vector((x, y, DECK + 0.23)))
        # The rail hangs on the side away from the boat only, so the deck is seen.
        if x < 0:
            for a, b in zip(tops, tops[1:]):
                shape.tube([a, a.lerp(b, 0.5) - Vector((0, 0, 0.2)), b], 0.022, "fabric", srgb(ROPE), detail=4, steps=5)


def _rope_coil(shape, at):
    x, y, z = at
    for k in range(3):
        shape.ring(0.2 - k * 0.025, 0.036, (x + shape.jitter(0.012), y + shape.jitter(0.012), z + 0.032 + k * 0.045), "fabric", shape.vary(ROPE, 0.08), turn=(shape.jitter(0.07), shape.jitter(0.07), 0), detail=14, sides=5)
    shape.tube([(x + 0.14, y, z + 0.17), (x + 0.27, y - 0.14, z + 0.04), (x + 0.2, y - 0.34, z + 0.03)], 0.03, "fabric", srgb(ROPE), detail=6, steps=4)


def _lantern_post(shape, x, y):
    """A post with a braced arm and a lantern hanging out over the water. Returns where the lantern is."""
    timber = shape.vary(0x7A5236, 0.06)
    shape.box((0.24, 0.24, 0.1), (x, y, DECK + 0.05), "stone", shape.vary(0xCFC3CF, 0.08), bevel=0.035)
    shape.box((0.13, 0.13, 1.95), (x, y, DECK + 0.98), "wood", timber, bevel=0.028, cuts=4, wobble=0.012)
    shape.box((0.19, 0.19, 0.07), (x, y, DECK + 1.98), "wood", srgb(DARK_WOOD), bevel=0.02)
    shape.box((0.72, 0.09, 0.09), (x + 0.3, y, DECK + 1.82), "wood", timber, bevel=0.02)
    shape.tube([(x + 0.05, y, DECK + 1.45), (x + 0.38, y, DECK + 1.8)], 0.035, "wood", timber, detail=7)
    glass = Vector((x + 0.58, y, DECK + 1.42))
    shape.tube([(glass.x, y, DECK + 1.8), (glass.x, y, DECK + 1.62)], 0.008, "metal", srgb(IRON), detail=4)
    lantern(shape, tuple(glass), 1.05)
    return glass


def _rod(shape):
    """The rod the cat fishes with, propped beside its seat, with a line into the pond and a float."""
    foot, mid, tip = Vector((0.42, -3.0, DECK + 0.02)), Vector((0.56, -3.75, DECK + 0.62)), Vector((0.72, -4.55, DECK + 0.98))
    shape.tube([foot, mid, tip], [0.03, 0.021, 0.008], "wood", srgb(DARK_WOOD), detail=5, steps=3)
    shape.ring(0.05, 0.02, tuple(foot.lerp(mid, 0.2)), "metal", srgb(MUSTARD), turn=(0, math.pi / 2, 0), detail=12, sides=5)
    # A forked stick that holds it.
    rest = foot.lerp(mid, 0.55)
    shape.tube([(rest.x, rest.y, DECK - 0.02), (rest.x, rest.y, rest.z - 0.03)], 0.022, "wood", srgb(TIMBER), detail=6)
    for side in (-1, 1):
        shape.tube([(rest.x, rest.y, rest.z - 0.05), (rest.x + side * 0.06, rest.y, rest.z + 0.04)], 0.016, "wood", srgb(TIMBER), detail=5)
    water = Vector((0.84, -4.9, 0.0))
    shape.tube([tip, tip.lerp(water, 0.5) + Vector((0, -0.08, -0.08)), water], 0.006, "satin", srgb(WHITE), detail=3, steps=3)
    shape.ball((0.075, 0.075, 0.06), tuple(water + Vector((0, 0, 0.02))), "paint", srgb(0xE8503C), detail=12)
    shape.ball((0.055, 0.055, 0.04), tuple(water + Vector((0, 0, 0.065))), "paint", srgb(WHITE), detail=10)


def _bucket(shape, x, y):
    with shape.placed((x, y, DECK)):
        shape.lathe([(0, 0), (0.13, 0), (0.17, 0.27), (0.185, 0.29), (0.15, 0.29), (0.145, 0.23), (0, 0.23)], (0, 0, 0), "metal", srgb(0xAEB8C6), detail=12)
        for z in (0.06, 0.21):
            shape.ring(0.14 + z * 0.13, 0.012, (0, 0, z), "metal", srgb(IRON), detail=12, sides=3)
        shape.tube([(-0.17, 0, 0.27), (-0.08, 0.05, 0.42), (0.1, 0.06, 0.41), (0.17, 0, 0.27)], 0.011, "metal", srgb(IRON), detail=5, steps=4)
        # A tail that sticks out of the water.
        shape.tube([(0.03, -0.02, 0.2), (0.06, -0.04, 0.34)], [0.05, 0.02], "satin", srgb(0xF29A5A), detail=8)
        for side in (-1, 1):
            shape.ball((0.02, 0.05, 0.085), (0.065 + side * 0.04, -0.045, 0.39), "satin", srgb(0xF29A5A), turn=(0, side * 0.6, 0.6), detail=8)


def _dock(collection):
    frame = layout.frame("dock")
    shape = Shape("dock", seed=451)
    _planks(shape)
    _posts(shape, collection, frame)
    _rope_coil(shape, (-0.3, -0.55, DECK))
    glass = _lantern_post(shape, HALF - 0.14, -1.35)
    _rod(shape)
    _bucket(shape, -0.36, -2.95)
    shape.finish(collection, at=frame.translation, turn=frame.to_euler())
    copy_of(storage.barrel(), collection, frame @ transform((0.28, 0.42, DECK), (0, 0, 0.9), 0.62))
    copy_of(storage.crate(), collection, frame @ transform((-0.3, 0.55, DECK), (0, 0, 0.35), 0.68))
    return [(frame @ (glass + Vector((0, -0.22, 0))), 30, (1.0, 0.62, 0.3), 0)]


def _half_width(y):
    """Of the hull, `y` metres from its middle; the bow is at -y."""
    if y < 0:
        return 0.64 * max(0.0, 1 - (-y / 1.3) ** 2.2) ** 0.75
    return 0.64 * max(0.0, 1 - (y / 1.55) ** 3) ** 0.7


def _hull(shape):
    stations, round_ = 11, 6

    def skin(inset, lift, stern=1.15):
        rows = []
        for i in range(stations + 1):
            y = -1.3 + (stern + 1.3) * i / stations
            wide = max(0.012, _half_width(y) - inset)
            rim = 0.34 + 0.16 * (y / 1.3) ** 2
            keel = -0.14 + lift + 0.2 * max(0.0, -y / 1.3) ** 3
            rows.append([
                (wide * math.sin(a), y, rim - (rim - keel) * math.cos(a) ** 0.8)
                for a in (math.pi / 2 * (2 * k / round_ - 1) for k in range(round_ + 1))
            ])  # fmt: skip
        return rows

    def quads(rows, colour, kind, out):
        wide = round_ + 1
        faces = []
        for i in range(stations):
            for k in range(round_):
                a = i * wide + k
                loop = [a, a + 1, a + wide + 1, a + wide]
                faces.append(loop if out else loop[::-1])
        shape.add([p for row in rows for p in row], faces, kind, colour)

    def paint(v):
        # A cream stripe under the rim.
        rim = 0.34 + 0.16 * (v.y / 1.3) ** 2
        return srgb(CREAM if 0.07 < rim - v.z < 0.16 else CORAL)

    outer, inner = skin(0.0, 0.0), skin(0.075, 0.09, 1.08)
    quads(outer, paint, "paint", False)
    quads(inner, srgb(0xC28E55), "wood", True)
    for side in (0, round_):
        shape.tube([row[side] for row in outer], 0.048, "wood", srgb(WHITE), detail=5)
    # The flat stern, as thick as the sides.
    shape.tube([outer[-1][0], outer[-1][-1]], 0.048, "wood", srgb(WHITE), detail=5)
    shape.add(outer[-1], [list(range(round_ + 1))[::-1]], "paint", srgb(CORAL))
    shape.add(inner[-1], [list(range(round_ + 1))], "wood", srgb(0xC28E55))


def _boat(collection):
    frame = layout.frame("boat")
    shape = Shape("rowing-boat", seed=461)
    _hull(shape)
    for y in (-0.35, 0.45):
        shape.box((_half_width(y) * 2 - 0.12, 0.24, 0.06), (0, y, 0.22), "wood", shape.vary(CREAM, 0.05), bevel=0.02)
    for side in (-1, 1):
        lock = Vector((side * 0.6, 0.05, 0.42))
        shape.tube([(side * 0.12, -0.6, 0.3), tuple(lock), (side * 1.05, 0.55, 0.2)], 0.028, "wood", srgb(0xD9A86A), detail=4)
        shape.box((0.13, 0.36, 0.035), (side * 1.12, 0.66, 0.16), "wood", shape.vary(TEAL, 0.05), turn=(0.12, 0, -side * 0.55), bevel=0.015)
        shape.ring(0.055, 0.018, tuple(lock), "metal", srgb(IRON), detail=8, sides=3)
    # A cushion, a folded blanket and a rope from the bow.
    shape.box((0.42, 0.22, 0.09), (0, 0.45, 0.3), "fabric", srgb(TEAL), turn=(0, 0, 0.12), bevel=0.04, rounds=2)
    shape.box((0.3, 0.3, 0.1), (0.05, 0.86, 0.14), "fabric", srgb(MUSTARD), turn=(0, 0, -0.3), bevel=0.04, rounds=2)
    for k in range(3):
        shape.ring(0.13 - k * 0.02, 0.022, (0, -0.8, 0.08 + k * 0.035), "fabric", shape.vary(ROPE, 0.08), detail=10, sides=3)
    body = shape.finish(collection, at=frame.translation, turn=frame.to_euler())
    keep_turning(body, "sway", axis=(0, 1, 0), speed=1.1, excited=1.5, reach=0.05)


def _blob(shape, x, z, wide, tall, colour, depth):
    """A flat oval of paint."""
    points = [(x + math.cos(k / 10 * TAU) * wide, -depth, z + math.sin(k / 10 * TAU) * tall) for k in range(10)]
    shape.add(points, [list(range(10))], "satin", srgb(colour))


def _painting(shape):
    """The view from the easel: sky, hills, the pond and a blossom tree, with three fresh dabs."""
    shape.box((1.12, 0.012, 0.82), (0, -0.031, 0), "satin", srgb(0xBFE3F5), bevel=0.004)
    for points, colour, depth in (
        (((-0.56, -0.41), (0.56, -0.41), (0.56, -0.02), (0.3, 0.1), (0.05, -0.03), (-0.2, 0.13), (-0.56, -0.04)), 0x8CC25C, 0.039),
        (((-0.56, -0.41), (0.56, -0.41), (0.56, -0.16), (0.14, -0.1), (-0.3, -0.2), (-0.56, -0.15)), 0x5FA548, 0.041),
        (((-0.34, -0.41), (0.4, -0.41), (0.3, -0.29), (0.02, -0.24), (-0.24, -0.3)), TEAL, 0.043),
    ):
        shape.add([(x, -depth, z) for x, z in points], [list(range(len(points)))], "satin", srgb(colour))
    shape.add([(-0.33, -0.045, -0.16), (-0.29, -0.045, -0.16), (-0.3, -0.045, 0.06), (-0.33, -0.045, 0.06)], [[0, 1, 2, 3]], "satin", srgb(DARK_WOOD))
    for x, z, size in ((-0.33, 0.13, 0.13), (-0.42, 0.08, 0.09), (-0.22, 0.09, 0.09), (-0.3, 0.22, 0.09)):
        _blob(shape, x, z, size, size * 0.85, BLOSSOM, 0.047)
    for i, colour in enumerate((CORAL, TEAL, MUSTARD)):
        _blob(shape, 0.0 + i * 0.17, -0.03 - i * 0.03, 0.075, 0.055, colour, 0.052)
    _blob(shape, 0.34, 0.25, 0.085, 0.085, 0xFFD260, 0.047)
    _blob(shape, -0.02, 0.27, 0.15, 0.045, WHITE, 0.048)
    _blob(shape, 0.1, 0.3, 0.09, 0.045, WHITE, 0.05)


def _easel(collection):
    frame = layout.frame("easel")
    shape = Shape("easel", seed=471)
    timber = shape.vary(0xB98557, 0.08)
    for x, y in ((-0.56, -0.12), (0.56, -0.12), (0.0, 0.72)):
        shape.tube([(x, y, layout.rise("easel", x, y) - 0.04), (x * 0.08, 0.1, 2.14)], [0.045, 0.036], "wood", timber, detail=8)
    shape.ball(0.065, (0, 0.1, 2.16), "wood", srgb(DARK_WOOD), detail=10)
    shape.box((1.34, 0.17, 0.07), (0, -0.14, 0.93), "wood", shape.vary(TIMBER), bevel=0.02)
    with shape.placed((0, -0.11, 1.43), (-0.1, 0, 0)):
        shape.box((1.24, 0.05, 0.94), (0, 0, 0), "fabric", srgb(WHITE), bevel=0.014)
        _painting(shape)
        shape.box((0.16, 0.09, 0.09), (0, 0, 0.49), "wood", srgb(DARK_WOOD), bevel=0.02)
        # The frame the canvas is stretched on.
        for z in (-0.42, 0, 0.42):
            shape.box((1.18, 0.03, 0.08), (0, 0.035, z), "wood", shape.vary(0xD9A86A, 0.06), bevel=0.008)
        for x in (-0.55, 0.55):
            shape.box((0.08, 0.034, 0.9), (x, 0.036, 0), "wood", shape.vary(0xD9A86A, 0.06), bevel=0.008)
    # The paints on a stool: a palette, a jar of brushes and tubes.
    ground = layout.rise("easel", -0.3, -0.95)
    with shape.placed((-0.3, -0.95, ground)):
        for k in range(3):
            a = k / 3 * TAU + 0.3
            shape.tube([(math.cos(a) * 0.2, math.sin(a) * 0.2, -0.03), (math.cos(a) * 0.12, math.sin(a) * 0.12, 0.45)], 0.028, "wood", srgb(TIMBER), detail=7)
        shape.lathe([(0, 0.45), (0.24, 0.45), (0.26, 0.48), (0.24, 0.52), (0, 0.52)], (0, 0, 0), "wood", shape.vary(WOOD), detail=20)
        shape.lathe([(0, 0), (0.16, 0), (0.17, 0.015), (0.15, 0.03), (0, 0.03)], (-0.04, -0.06, 0.52), "wood", srgb(0xE9C08A), detail=20, scale=(1.3, 1.0, 1.0))
        for k, colour in enumerate((CORAL, TEAL, MUSTARD, PLUM, WHITE)):
            a = -2.6 + k * 0.62
            shape.ball((0.036, 0.036, 0.018), (-0.04 + math.cos(a) * 0.14, -0.06 + math.sin(a) * 0.11, 0.555), "gloss", srgb(colour), detail=8)
        shape.lathe([(0, 0), (0.07, 0), (0.078, 0.15), (0.06, 0.16), (0, 0.13)], (0.1, 0.11, 0.52), "ceramic", srgb(TEAL), detail=14)
        for k, colour in enumerate((CORAL, MUSTARD, PLUM)):
            tip = Vector((0.1 + (k - 1) * 0.09, 0.11 + 0.03 * k, 0.9 + 0.02 * k))
            shape.tube([(0.1, 0.11, 0.6), tuple(tip)], 0.012, "wood", srgb(0xD9A86A), detail=5)
            shape.ball((0.026, 0.026, 0.05), tuple(tip), "satin", srgb(colour), detail=8)
    for k, colour in enumerate((CORAL, TEAL, MUSTARD)):
        x, y = -0.05 + k * 0.17, -1.3 - (k % 2) * 0.1
        shape.tube([(x, y, layout.rise("easel", x, y) + 0.09), (x + 0.16, y - 0.06, layout.rise("easel", x, y) + 0.09)], [0.035, 0.025], "satin", srgb(colour), detail=8)
    shape.finish(collection, at=frame.translation, turn=frame.to_euler())


def build(collection):
    """Adds the pond side at its places. Returns its lamps as (point, watts at night, colour, watts by day)."""
    lamps = _dock(collection)
    _boat(collection)
    _easel(collection)
    return lamps
