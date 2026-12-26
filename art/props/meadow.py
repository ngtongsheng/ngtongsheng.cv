"""The meadow: a teal hammock between two pink trees, a checked picnic, a coral armchair under a lamp with its record,
and a cassette the size of a door.
"""

import math

from mathutils import Matrix, Vector

from kit.palette import BLOSSOM, CHROME, CORAL, CREAM, DARK_WOOD, IRON, MUSTARD, PLUM, TEAL, TIMBER, VINYL, WHITE, WOOD
from kit.shaping import TAU, Shape, mix, srgb, transform
from kit.turning import keep_turning
from kit.walls import lantern
from land import layout
from props import books, plants, records, trees

BARK, CUT = 0x6B4A36, 0xE2B47C
# Where a trunk of the hammock stands, to either side.
TRUNK = 2.45


def _disc(shape, radius, detail=14):
    """A record with far fewer faces than the shop's: a disc, one groove, the label and a mark that shows the turn."""
    thick = radius * 0.08
    shape.lathe([(radius, -thick / 2), (radius, thick / 2), (0, thick / 2)], (0, 0, 0), "satin", srgb(VINYL), detail=detail)
    for share, top, colour in ((0.74, 0.004, 0x5A5070), (0.66, 0.006, VINYL), (0.36, 0.012, CORAL)):
        shape.lathe([(radius * share, thick / 2 + top), (0, thick / 2 + top)], (0, 0, 0), "satin", srgb(colour), detail=detail)
    shape.box((radius * 0.22, radius * 0.08, 0.01), (0, radius * 0.19, thick / 2 + 0.02), "satin", srgb(CREAM), bevel=0.004)


def _mug(shape, at, colour):
    """Small and far enough to do without the cafe cup's detail."""
    with shape.placed(at):
        shape.lathe([(0, 0), (0.12, 0), (0.12, 0.012), (0, 0.012)], (0, 0, 0), "ceramic", srgb(colour), detail=8)
        shape.lathe([(0.05, 0.012), (0.07, 0.11), (0.058, 0.11), (0, 0.08)], (0, 0, 0), "ceramic", srgb(colour), detail=8)
        shape.ring(0.03, 0.01, (0.085, 0, 0.06), "ceramic", srgb(colour), turn=(math.pi / 2, 0, 0), detail=8, sides=3)


def _record(collection, name, matrix, radius):
    """A record that turns about its own face, as fast as the one on the record shop's roof."""
    shape = Shape(name, seed=481)
    _disc(shape, radius)
    body = shape.finish(collection)
    body.matrix_world = matrix
    keep_turning(body, "spin", axis=(0, 0, 1), speed=1.2, excited=3)


# --- Hammock ----------------------------------------------------------------------------------------------------------


def _trees(shape, collection, frame):
    for side, seed in ((-1, 483), (1, 484)):
        foot = layout.rise("hammock", side * TRUNK, 0)

        def barked(v, foot=foot):
            return mix(srgb(0x59392F), srgb(0x8A6048), min(1, max(0, (v.z - foot) / 1.6)))

        shape.tube(
            [(side * TRUNK, 0, foot - 0.2), (side * (TRUNK - 0.02), 0, foot + 0.3), (side * (TRUNK - 0.1), 0, 1.4), (side * TRUNK, 0.03, 2.3), (side * (TRUNK + 0.1), 0, 2.9)],
            [0.36, 0.21, 0.15, 0.13, 0.1], "wood", barked, detail=8, steps=2,
        )  # fmt: skip
        for tip in ((side * 1.85, -0.2, 2.95), (side * 3.15, 0.1, 3.0), (side * 2.45, 0.35, 3.55)):
            shape.tube([(side * TRUNK, 0, 1.95), ((side * TRUNK + tip[0]) / 2, tip[1] / 2, (1.95 + tip[2]) / 2 + 0.05), tip], [0.09, 0.07, 0.04], "wood", srgb(0x7A5644), detail=5, steps=2)
        for k in range(4):
            a = k / 4 * TAU + 0.5 + side
            shape.tube([(side * TRUNK + math.cos(a) * 0.1, math.sin(a) * 0.1, foot + 0.25), (side * TRUNK + math.cos(a) * 0.5, math.sin(a) * 0.5, foot - 0.08)], [0.12, 0.035], "wood", srgb(0x59392F), detail=7)
        crown = Shape(f"round-tree-crown-hammock-{'left' if side < 0 else 'right'}", seed=seed)
        lobes = [
            ((side * 2.5, 0.0, 3.32), 0.86), ((side * 1.85, -0.2, 3.02), 0.6), ((side * 3.15, 0.1, 3.05), 0.62),
            ((side * 2.4, 0.3, 3.95), 0.56), ((side * 2.2, -0.45, 3.6), 0.5),
        ]  # fmt: skip
        shades, core = trees.BLOOMS["pink"]
        plants.leafy_crown(crown, lobes, 430, 0.29, 0.85, shades, core, core_detail=6)
        crown.finish(collection, at=frame.translation, turn=frame.to_euler(), weighted=False)


def _sling_point(u, v):
    """`u` runs along the hammock and `v` across it, both from -1 to 1."""
    wide = 0.58 - 0.2 * u**4
    return Vector((u * 1.72, v * wide, 1.17 + 0.66 * u * u + 0.2 * v * v * (1 - 0.4 * u * u)))


def _hammock(shape):
    teal = srgb(TEAL)

    def striped(v):
        share = abs(v.y) / max(0.2, 0.58 - 0.2 * (v.x / 1.72) ** 4)
        return srgb(CREAM) if 0.42 < share < 0.62 else srgb(0x2F8C86) if share > 0.85 else teal

    across = (-1, -0.86, -0.63, -0.52, -0.42, -0.2, 0, 0.2, 0.42, 0.52, 0.63, 0.86, 1)
    rows = [[_sling_point(-1 + 2 * i / 12, v) for i in range(13)] for v in across[::-1]]
    shape.sheet(rows, "fabric", striped, thick=0.022)
    for v in (-1, 1):
        shape.tube([_sling_point(-1 + 2 * i / 12, v) for i in range(13)], 0.028, "fabric", srgb(CREAM), detail=4)
    for i in range(1, 17):
        u = -0.92 + 1.84 * i / 17
        top = _sling_point(u, -1)
        shape.tube([top, top + Vector((shape.jitter(0.02), -0.03, -0.17))], [0.016, 0.009], "fabric", shape.vary(CREAM, 0.05), detail=3)
    for side in (-1, 1):
        knot = Vector((side * (TRUNK - 0.16), 0, 2.16))
        ends = [_sling_point(side, v) for v in (-1, -0.5, 0, 0.5, 1)]
        shape.tube([ends[0] + Vector((0, -0.09, 0)), ends[-1] + Vector((0, 0.09, 0))], 0.045, "wood", srgb(TIMBER), detail=8)
        for end in ends:
            shape.tube([end, knot], 0.012, "fabric", srgb(CREAM), detail=4)
        shape.ball(0.06, tuple(knot), "fabric", srgb(CREAM), detail=8)
        for k in range(2):
            shape.ring(0.16, 0.032, (side * (TRUNK - 0.04), 0, 2.08 + k * 0.09), "fabric", shape.vary(0xD9B77A, 0.08), detail=10, sides=4)
    # A cushion at the head and a corner of a blanket over the side.
    shape.box((0.42, 0.72, 0.2), (-1.16, 0.02, 1.5), "fabric", srgb(MUSTARD), turn=(0, 0.5, 0.06), bevel=0.09, rounds=2, cuts=1, wobble=0.025)
    shape.sheet([[(0.45 + 0.5 * i / 4 + 0.03 * j, -0.56 - 0.035 * j - 0.01 * (i % 2), _sling_point(0.4, -1).z + 0.06 - 0.16 * j) for i in range(5)] for j in range(4)], "fabric", srgb(CORAL))


def _stool(shape):
    """A cut log to sit on, its top where the layout seats the friend."""
    _, x, y, top, *_ = layout.SEATS["hammock-friend"]
    foot = layout.rise("hammock", x, y) - 0.06
    shape.lathe([(0, foot), (0.31, foot), (0.27, foot + 0.12), (0.25, top - 0.02), (0.235, top), (0, top)], (x, y, 0), "wood", srgb(BARK), detail=14, wobble=0.008)
    for r, colour in ((0.205, CUT), (0.13, 0xC99A66), (0.075, CUT)):
        shape.lathe([(r, top + 0.004), (0, top + 0.004 + (0.2 - r) * 0.01)], (x, y, 0), "wood", srgb(colour), detail=16)


def _sandals(shape, x, y):
    ground = layout.rise("hammock", x, y)
    for k, turn in enumerate((0.3, -0.15)):
        with shape.placed((x + k * 0.27, y + k * 0.05, ground + 0.03), (0, 0, turn)):
            shape.box((0.16, 0.34, 0.05), (0, 0, 0), "wood", srgb(0xD9A86A), bevel=0.022, rounds=2)
            shape.tube([(-0.07, -0.02, 0.03), (0, -0.09, 0.1), (0.07, -0.02, 0.03)], 0.018, "fabric", srgb(CORAL), detail=6, steps=4)


def _hammock_place(collection):
    frame = layout.frame("hammock")
    shape = Shape("hammock", seed=482)
    _trees(shape, collection, frame)
    _hammock(shape)
    _stool(shape)
    _sandals(shape, -0.3, -0.85)
    # A lantern on the left trunk and a glass of lemonade on a stump.
    glass = Vector((-TRUNK + 0.36, -0.2, 1.62))
    shape.tube([(-TRUNK + 0.08, -0.02, 2.0), (-TRUNK + 0.36, -0.2, 2.03), (glass.x, glass.y, 1.88)], 0.018, "metal", srgb(IRON), detail=6, steps=4)
    lantern(shape, tuple(glass), 1.0)
    ground = layout.rise("hammock", 1.45, -0.9)
    shape.lathe([(0, ground - 0.05), (0.2, ground - 0.05), (0.17, ground + 0.34), (0, ground + 0.34)], (1.45, -0.9, 0), "wood", srgb(BARK), detail=12)
    shape.lathe([(0.15, ground + 0.343), (0, ground + 0.35)], (1.45, -0.9, 0), "wood", srgb(CUT), detail=12)
    shape.lathe([(0, 0), (0.06, 0), (0.078, 0.17), (0.066, 0.17), (0.056, 0.13), (0, 0.13)], (1.45, -0.9, ground + 0.35), "gloss", srgb(0xF7D75A), detail=14)
    shape.tube([(1.45, -0.9, ground + 0.4), (1.5, -0.94, ground + 0.66)], 0.011, "satin", srgb(CORAL), detail=5)
    shape.finish(collection, at=frame.translation, turn=frame.to_euler())
    return [(frame @ (glass + Vector((0.05, -0.2, 0))), 26, (1.0, 0.62, 0.3), 0)]


# --- Picnic -----------------------------------------------------------------------------------------------------------


def _ground(x, y, lift=0.0):
    return (x, y, layout.rise("picnic", x, y) + lift)


def _blanket(shape):
    """Five by five checks that follow the ground."""
    size, cells = 0.52, 3
    step = size / cells
    for i in range(5):
        for j in range(5):
            colour = shape.vary((CREAM, CORAL)[(i + j) % 2], 0.04)
            verts, faces = [], []
            for b in range(cells + 1):
                for a in range(cells + 1):
                    x, y = -2.5 * size + i * size + a * step, -2.5 * size + j * size + b * step
                    crease = math.sin(x * 5.3) * math.sin(y * 4.1) * 0.018
                    verts.append(_ground(x, y, 0.1 + crease))
            for b in range(cells):
                for a in range(cells):
                    k = b * (cells + 1) + a
                    faces.append([k, k + 1, k + cells + 2, k + cells + 1])
            shape.add(verts, faces, "fabric", colour)
    # A fringe along two sides.
    for k in range(14):
        x = -1.3 + 0.2 * k
        for y, way in ((-1.3, -1), (1.3, 1)):
            shape.tube([_ground(x, y, 0.09), _ground(x + shape.jitter(0.02), y + way * 0.11, 0.035)], 0.012, "fabric", srgb(CREAM), detail=3)


def _basket(shape, x, y):
    wicker, dark = 0xC28E55, 0x8A5A34
    with shape.placed(_ground(x, y, 0.11), (0, 0, -0.25)):
        shape.box((0.78, 0.5, 0.36), (0, 0, 0.19), "wood", shape.vary(wicker, 0.08), bevel=0.11, rounds=2, wobble=0.01)
        for z in (0.09, 0.19, 0.29):
            shape.box((0.8, 0.52, 0.035), (0, 0, z), "wood", shape.vary(dark, 0.08), bevel=0.016)
        shape.ring(0.29, 0.03, (0, 0, 0.38), "wood", srgb(dark), detail=14, sides=4, scale=(1.3, 0.82, 1))
        shape.tube([(-0.36, 0, 0.36), (-0.22, 0, 0.66), (0.22, 0, 0.66), (0.36, 0, 0.36)], 0.028, "wood", srgb(dark), detail=7, steps=5)
        # A loaf, a bottle and a red cloth look out of it.
        shape.ball((0.3, 0.1, 0.09), (0.05, -0.06, 0.44), "satin", srgb(0xE0A050), turn=(0, -0.35, 0.15), detail=12, wobble=0.012)
        shape.lathe([(0, 0), (0.07, 0), (0.075, 0.26), (0.028, 0.36), (0.028, 0.44), (0, 0.44)], (-0.19, 0.09, 0.27), "gloss", srgb(0x4F8A5A), detail=12)
        shape.ball((0.17, 0.15, 0.07), (0.17, 0.08, 0.39), "fabric", srgb(CORAL), detail=10, wobble=0.04)


def _picnic_place(collection):
    frame = layout.frame("picnic")
    shape = Shape("picnic", seed=485)
    _blanket(shape)
    _basket(shape, 0.62, 0.4)
    # Plates with sandwiches and cake, two cups and a bowl of fruit.
    for x, y in ((-0.15, -0.55), (0.62, -0.35)):
        shape.lathe([(0, 0), (0.17, 0), (0.23, 0.035), (0.21, 0.04), (0.16, 0.018), (0, 0.018)], _ground(x, y, 0.115), "ceramic", srgb(WHITE), detail=12)
    for k in range(2):
        shape.add(
            [Vector(_ground(-0.15 + k * 0.08 - 0.04, -0.55, 0.14 + k * 0.05)) + Vector(p) for p in ((-0.11, -0.08, 0), (0.11, -0.08, 0), (0, 0.11, 0), (-0.11, -0.08, 0.045), (0.11, -0.08, 0.045), (0, 0.11, 0.045))],
            [[0, 2, 1], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]], "satin", srgb(0xF2D49A),
        )  # fmt: skip
    shape.lathe([(0, 0), (0.11, 0), (0.11, 0.09), (0, 0.09)], _ground(0.62, -0.35, 0.135), "satin", srgb(0xF7C9A0), detail=10)
    shape.lathe([(0.115, 0.075), (0.115, 0.1), (0, 0.105)], _ground(0.62, -0.35, 0.135), "satin", srgb(BLOSSOM), detail=10)
    shape.ball(0.032, _ground(0.62, -0.35, 0.265), "gloss", srgb(0xD8303C), detail=8)
    _mug(shape, _ground(0.2, -0.78, 0.115), CORAL)
    _mug(shape, _ground(-0.55, -0.2, 0.115), TEAL)
    shape.lathe([(0, 0), (0.1, 0), (0.2, 0.1), (0.17, 0.1), (0.1, 0.03), (0, 0.03)], _ground(-0.6, -0.75, 0.11), "ceramic", srgb(TEAL), detail=12)
    for k, colour in enumerate((0xE8503C, MUSTARD, 0x9CC957, 0xE8503C)):
        a = k * 1.7
        shape.ball(0.075, _ground(-0.6 + math.cos(a) * 0.08, -0.75 + math.sin(a) * 0.08, 0.2 + 0.045 * (k == 3)), "gloss", srgb(colour), detail=10)
    # A book left open and a candle lantern for the evening.
    books.book(shape, (0.46, 0.32, 0.09), PLUM, _ground(-0.62, 0.95, 0.105), 0.4)
    glass = Vector(_ground(-0.05, 0.8, 0.3))
    lantern(shape, tuple(glass), 1.0)
    shape.finish(collection, at=frame.translation, turn=frame.to_euler())
    return [(frame @ (glass + Vector((0, -0.2, 0.1))), 12, (1.0, 0.62, 0.3), 0)]


# --- Armchair ---------------------------------------------------------------------------------------------------------


def _armchair(shape):
    coral, side_colour = srgb(CORAL), srgb(0xC9523F)
    for x in (-0.62, 0.62):
        for y in (-0.45, 0.45):
            shape.tube([(x * 1.04, y * 1.06, 0), (x, y, 0.24)], [0.045, 0.075], "wood", srgb(DARK_WOOD), detail=8)
    shape.box((1.42, 1.18, 0.34), (0, 0, 0.42), "fabric", side_colour, bevel=0.12, rounds=2, cuts=1, wobble=0.012)
    shape.box((1.08, 1.02, 0.24), (0, -0.08, 0.71), "fabric", coral, bevel=0.11, rounds=2, cuts=1, wobble=0.016)
    shape.box((1.3, 0.36, 1.05), (0, 0.5, 1.05), "fabric", coral, turn=(-0.14, 0, 0), bevel=0.17, rounds=2, cuts=1, wobble=0.018)
    for x in (-0.3, 0, 0.3):
        for z in (1.12, 1.36):
            shape.ball(0.032, (x + (0.15 if z > 1.2 else 0), 0.31 + (z - 1.05) * 0.14, z), "satin", side_colour, detail=5)
    for side in (-1, 1):
        shape.box((0.3, 1.08, 0.46), (side * 0.7, -0.03, 0.74), "fabric", side_colour, bevel=0.12, rounds=2, cuts=1, wobble=0.014)
        shape.tube([(side * 0.7, -0.57, 0.96), (side * 0.7, 0.45, 0.96)], 0.17, "fabric", coral, detail=8)
    shape.box((0.46, 0.18, 0.4), (-0.3, 0.27, 1.0), "fabric", srgb(MUSTARD), turn=(-0.3, 0, 0.16), bevel=0.08, rounds=2, cuts=1, wobble=0.02)
    # A teal blanket thrown over one arm.
    rows = [[(0.55 + dx + 0.015 * j, -0.5 + 0.52 * j / 4, z) for j in range(5)] for dx, z in ((0.0, 1.0), (0.09, 1.145), (0.22, 1.14), (0.335, 1.0), (0.35, 0.66), (0.36, 0.45))]
    shape.sheet(rows, "fabric", srgb(TEAL), thick=0.018)


def _floor_lamp(shape, x, y):
    """Its shade reaches over to the right."""
    ground = layout.rise("reading-nook", x, y)
    iron = srgb(0x33294A)
    with shape.placed((x, y, ground)):
        shape.lathe([(0, 0), (0.3, 0), (0.29, 0.05), (0.1, 0.1), (0.045, 0.16), (0, 0.16)], (0, 0, 0), "satin", iron, detail=10)
        shape.tube([(0, 0, 0.1), (0, 0, 2.25), (0.12, -0.08, 2.55), (0.36, -0.22, 2.56)], 0.035, "satin", iron, detail=8, steps=4)
        shape.lathe([(0.44, 0), (0.425, 0.03), (0.24, 0.4), (0.21, 0.44), (0, 0.44)], (0.36, -0.22, 2.1), "fabric", srgb(CREAM), detail=16)
        shape.ring(0.43, 0.025, (0.36, -0.22, 2.12), "fabric", srgb(CORAL), detail=18, sides=4)
        shape.ball(0.14, (0.36, -0.22, 2.11), "glow-lamp", srgb(0xFFC46B), detail=10)
        shape.tube([(0.36, -0.22, 2.02), (0.4, -0.24, 1.84)], 0.006, "metal", iron, detail=4)
    return Vector((x + 0.36, y - 0.22, ground + 1.9))


def _side_table(shape, collection, frame, x, y):
    """A round table with the turntable, a mug, sleeves against its foot and books under it. Its record turns."""
    ground = layout.rise("reading-nook", x, y)
    with shape.placed((x, y, ground)):
        shape.lathe([(0, 0), (0.34, 0), (0.32, 0.05), (0.09, 0.1), (0.07, 0.6), (0.12, 0.66), (0, 0.66)], (0, 0, 0), "wood", srgb(DARK_WOOD), detail=10)
        shape.lathe([(0, 0.66), (0.58, 0.66), (0.61, 0.69), (0.58, 0.72), (0, 0.72)], (0, 0, 0), "wood", shape.vary(WOOD, 0.08), detail=18)
        shape.box((0.78, 0.66, 0.15), (-0.04, 0.02, 0.8), "paint", srgb(PLUM), bevel=0.05, rounds=2)
        shape.lathe([(0, 0), (0.29, 0), (0.29, 0.025), (0, 0.025)], (-0.08, 0.02, 0.875), "metal", srgb(CHROME), detail=16)
        shape.tube([(0.27, 0.24, 0.875), (0.27, 0.24, 0.99), (0.24, 0.02, 0.98), (0.11, -0.11, 0.935)], 0.016, "metal", srgb(CHROME), detail=6, steps=3)
        shape.ball(0.04, (0.27, 0.24, 0.99), "metal", srgb(CHROME), detail=8)
        for k in (0, 1):
            shape.ball((0.032, 0.012, 0.032), (-0.3 + k * 0.12, -0.32, 0.8), "satin", srgb(CREAM), detail=8)
        _mug(shape, (0.33, -0.3, 0.72), MUSTARD)
        records.sleeve(shape, (-0.34, -0.4, 0.02), 0.52, 0, turn=(-0.25, 0, 0.15), peek=False)
        records.sleeve(shape, (0.22, -0.45, 0.02), 0.48, 2, turn=(-0.3, 0, -0.2), peek=False)
        for k, colour in enumerate((TEAL, CORAL)):
            books.book(shape, (0.46 - k * 0.04, 0.32, 0.11), colour, (0.55, 0.22, k * 0.11), turn=0.3 - k * 0.3)
    _record(collection, "nook-record", frame @ transform((x - 0.08, y + 0.02, ground + 0.915)), 0.3)


def _nook(collection):
    frame = layout.frame("reading-nook")
    shape = Shape("reading-nook", seed=486)
    # A rug with a border, flat on the grass.
    for r, lift, colour in ((1.0, 0.03, PLUM), (0.86, 0.037, CREAM), (0.76, 0.044, 0x8A6AAA)):
        verts = [
            (math.cos(a) * r * 1.75 * k - 0.2, math.sin(a) * r * 1.12 * k - 0.2, lift + layout.rise("reading-nook", math.cos(a) * r * 1.75 * k - 0.2, math.sin(a) * r * 1.12 * k - 0.2))
            for k in (1.0, 0.5) for a in (i / 28 * TAU for i in range(28))
        ]  # fmt: skip
        faces = [[i, (i + 1) % 28, 28 + (i + 1) % 28, 28 + i] for i in range(28)] + [list(range(28, 56))]
        shape.add(verts, faces, "fabric", srgb(colour))
    # The layout seats the cat on the cushion.
    with shape.placed((0, 0, 0.02)):
        _armchair(shape)
    glow = _floor_lamp(shape, -1.05, 0.85)
    _side_table(shape, collection, frame, -1.45, -0.05)
    shape.finish(collection, at=frame.translation, turn=frame.to_euler())
    return [(frame @ glow, 30, (1.0, 0.62, 0.3), 0)]


# --- Cassette ---------------------------------------------------------------------------------------------------------

WIDE, TALL, THICK, LEAN = 3.6, 2.3, 0.46, -0.28


def _reel(shape, x):
    """The hub behind a reel: a pale ring with its teeth."""
    shape.lathe([(0.47, 0), (0.46, 0.035), (0.4, 0.035), (0.39, 0)], (x, -THICK / 2 - 0.02, -0.12), "satin", srgb(CHROME), turn=(math.pi / 2, 0, 0), detail=18)


def _cassette_side(shape, label, stripes, title):
    """One of the two sides, facing -Y. `title` is written by hand: (x, length) of each word."""
    face = -THICK / 2
    shape.box((WIDE - 0.36, 0.04, TALL - 0.6), (0, face, 0.16), "satin", srgb(label), bevel=0.08, rounds=2)
    for z, tall, colour in stripes:
        shape.box((WIDE - 0.4, 0.02, tall), (0, face - 0.025, z), "satin", srgb(colour), bevel=0.006)
    for x, long in title:
        shape.tube([(x - long / 2 + long * i / 6, face - 0.028, 0.8 + 0.035 * math.sin(i * 2.3 + x)) for i in range(7)], 0.017, "satin", srgb(0x33294A), detail=5)
    shape.box((2.45, 0.05, 0.82), (0, face - 0.02, -0.12), "satin", srgb(0x5A4A70), bevel=0.3, rounds=2)
    for x in (-0.74, 0.74):
        _reel(shape, x)
    # The window between the reels with the tape in it.
    shape.box((0.46, 0.04, 0.42), (0, face - 0.045, -0.12), "gloss", srgb(VINYL), bevel=0.05, rounds=2)
    for k in range(5):
        shape.box((0.018, 0.012, 0.09 + 0.07 * (k % 2 == 0)), (-0.14 + 0.07 * k, face - 0.07, -0.22), "satin", srgb(CREAM), bevel=0.003)
    for x in (-WIDE / 2 + 0.17, WIDE / 2 - 0.17):
        for z in (-TALL / 2 + 0.17, TALL / 2 - 0.17):
            shape.ball((0.075, 0.04, 0.075), (x, face - 0.005, z), "metal", srgb(CHROME), detail=6)
            shape.box((0.085, 0.015, 0.018), (x, face - 0.045, z), "metal", srgb(IRON), turn=(0, 0.6 * x, 0), bevel=0.004)
    # The raised edge along the bottom, with its holes.
    lip = [(-1.2, -TALL / 2), (1.2, -TALL / 2), (0.98, -TALL / 2 + 0.42), (-0.98, -TALL / 2 + 0.42)]
    shape.add(
        [(x, y, z) for y in (face - 0.06, face + 0.02) for x, z in lip],
        [[0, 1, 2, 3], [3, 2, 6, 7], [1, 5, 6, 2], [0, 3, 7, 4]], "satin", srgb(0x4A3C68),
    )  # fmt: skip
    for x, r in ((-0.72, 0.075), (-0.4, 0.052), (0.0, 0.042), (0.4, 0.052), (0.72, 0.075)):
        shape.ball((r, 0.02, r), (x, face - 0.063, -TALL / 2 + 0.2), "satin", srgb(VINYL), detail=7)


def _cassette_body(shape):
    shape.box((WIDE, THICK, TALL), (0, 0, 0), "satin", srgb(0x3A2E55), bevel=0.13, rounds=2)
    _cassette_side(shape, CREAM, ((0.62, 0.17, CORAL), (0.45, 0.08, MUSTARD), (-0.55, 0.1, TEAL)), ((-0.95, 0.52), (-0.32, 0.4), (0.3, 0.55), (0.98, 0.34)))
    with shape.placed(turn=(0, 0, math.pi)):
        _cassette_side(shape, 0xF2C46A, ((0.6, 0.2, TEAL), (-0.55, 0.1, CORAL)), ((-0.8, 0.7), (0.15, 0.45)))
        # The reels only turn on the front.
        for x in (-0.74, 0.74):
            with shape.placed((x, -THICK / 2 - 0.05, -0.12), (math.pi / 2, 0, 0)):
                _disc(shape, 0.37)


def _pencil(shape):
    """The pencil that winds a tape, as big as the tape."""
    foot, tip = Vector((2.62, -0.55, 0.06)), Vector((1.72, -0.15, 2.3))
    along = (tip - foot).normalized()
    shape.tube([foot + along * 0.2, tip - along * 0.35], 0.12, "paint", srgb(MUSTARD), detail=6)
    shape.tube([foot + along * 0.1, foot + along * 0.23], 0.128, "metal", srgb(CHROME), detail=10)
    shape.tube([foot, foot + along * 0.1], 0.118, "satin", srgb(BLOSSOM), detail=10)
    shape.tube([tip - along * 0.35, tip - along * 0.08], [0.12, 0.035], "wood", srgb(0xE9C08A), detail=6)
    shape.tube([tip - along * 0.08, tip], [0.035, 0.006], "satin", srgb(VINYL), detail=6)


def _cassette(collection):
    frame = layout.frame("cassette")
    shape = Shape("cassette", seed=487)
    lift = TALL / 2 * math.cos(LEAN) - 0.03
    stand = transform((0, 0, lift), (LEAN, 0, 0))
    with shape.placed((0, 0, lift), (LEAN, 0, 0)):
        _cassette_body(shape)
    _pencil(shape)
    # Stones that keep it upright, and a loose loop of tape on the grass.
    for x in (-1.25, 0.1, 1.2):
        shape.box((0.56, 0.42, 0.36), (x, 0.68, 0.14), "stone", shape.vary(0xCFC3CF, 0.12), turn=(0, 0, x), bevel=0.14, rounds=2, wobble=0.04)
    tape = [(0.1, -0.42, 0.12), (-0.5, -0.8, 0.1), (-1.15, -0.72, 0.11), (-1.2, -1.05, 0.1), (-0.65, -1.2, 0.11), (-0.3, -0.95, 0.12), (-0.85, -0.9, 0.1), (-1.6, -1.15, 0.09)]
    shape.tube(tape, 0.055, "satin", srgb(0x6B4A36), detail=6, steps=4, flat=0.2)
    shape.finish(collection, at=frame.translation, turn=frame.to_euler())
    for name, x in (("cassette-reel-left", -0.74), ("cassette-reel-right", 0.74)):
        place = stand @ Matrix.Translation((x, -THICK / 2 - 0.075, -0.12)) @ Matrix.Rotation(math.pi / 2, 4, "X")
        _record(collection, name, frame @ place, 0.37)


def build(collection):
    """Adds the meadow's places. Returns their lamps as (point, watts at night, colour, watts by day)."""
    lamps = _hammock_place(collection)
    lamps += _picnic_place(collection)
    lamps += _nook(collection)
    _cassette(collection)
    return lamps
