"""The bookshop: a tall narrow plum house under mustard shingles, two lit windows full of books, seven giant books
beside it, and a reading bench under a lamp.

The front faces -Y.
"""

import math

from mathutils import Matrix, Vector

from kit.joinery import door
from kit.lit_window import lit_window
from kit.palette import CORAL, CREAM, DARK_WOOD, INK, MUSTARD, TEAL, TIMBER, WARM_LIGHT, WHITE
from kit.roofs import lay_shingle, shingle
from kit.shaping import Shape, copy_of, srgb, transform
from kit.walls import alcove, beam, chimney, plinth, wall, wall_lantern, window
from land import layout
from props import backyard, books, plants, potted, table

NAME = "bookshop"
WIDTH, DEPTH, WALL = 3.3, 3.1, 4.4
FRONT = -DEPTH / 2
EAVE_X, EAVE_Y = WIDTH / 2 + 0.36, DEPTH / 2 + 0.36
RIDGE, RISE = 0.45, 2.1
LOWER, UPPER = (-1.2, -0.1, 0.95, 2.05), (-1.05, 1.05, 2.9, 3.92)
DOOR_X = 0.75
# Each in the frame of its own wall.
READING_WINDOW = (-1.05, 1.05, 2.85, 3.95)
SIDE_UPPER, WEST_LOWER = (-0.5, 0.5, 2.85, 3.85), (-0.55, 0.45, 1.0, 1.95)
SIDES = {"back": ((0, DEPTH / 2, 0), (0, 0, math.pi)), "east": ((WIDTH / 2, 0, 0), (0, 0, math.pi / 2)), "west": ((-WIDTH / 2, 0, 0), (0, 0, -math.pi / 2))}
PLASTER, DAMP = 0x74539A, 0x4C366A
FRAME = 0x7A5236
SHINGLES = (MUSTARD, 0xE5A53C, 0xF7C45C, 0xDB9A37)


def _walls(shape):
    with shape.placed((0, FRONT, 0)):
        wall(shape, WIDTH, WALL, [LOWER, UPPER], PLASTER, damp=DAMP, cell=0.34)
    for side, length, openings in (("back", WIDTH, [READING_WINDOW]), ("west", DEPTH, [SIDE_UPPER, WEST_LOWER]), ("east", DEPTH, [SIDE_UPPER])):
        with shape.placed(*SIDES[side]):
            wall(shape, length, WALL, openings, PLASTER, damp=DAMP, cell=0.34)


def _timber(shape):
    for x in (-1, 1):
        for y in (-1, 1):
            beam(shape, (0.22, 0.22, WALL + 0.1), (x * WIDTH / 2, y * DEPTH / 2, WALL / 2 - 0.05), colour=FRAME)
    for z, tall in ((2.42, 0.15), (WALL - 0.12, 0.2)):
        beam(shape, (WIDTH + 0.12, 0.16, tall), (0, FRONT - 0.03, z), colour=FRAME)
        for side in (-1, 1):
            beam(shape, (0.16, DEPTH + 0.1, tall), (side * (WIDTH / 2 + 0.02), 0, z), colour=FRAME)
    for side in (-1, 1):
        beam(shape, (0.1, 0.12, 0.9), (side * 1.36, FRONT - 0.02, 3.85), turn=(0, -side * 0.62, 0), colour=FRAME)
    for i in range(8):
        x = -WIDTH / 2 + 0.12 + i * (WIDTH - 0.24) / 7
        beam(shape, (0.09, 0.42, 0.11), (x, FRONT - 0.13, WALL - 0.02), colour=TIMBER)


def _shingle(kind):
    return shingle(f"shingle-{kind}", 190 + kind, SHINGLES[kind])


def _roof_height(t):
    return RISE * t - 0.12 * math.sin(math.pi * t)


def _roof(shape, collection, frame):
    planes = [
        # half width at the eave and ridge, distance to the centre at the eave and ridge, turn
        (EAVE_X, RIDGE, EAVE_Y, 0.0, 0.0),
        (EAVE_X, RIDGE, EAVE_Y, 0.0, math.pi),
        (EAVE_Y, 0.0, EAVE_X, RIDGE, math.pi / 2),
        (EAVE_Y, 0.0, EAVE_X, RIDGE, -math.pi / 2),
    ]
    rows, rng = 10, shape.random
    for low_half, high_half, far, near, turn in planes:

        def on_roof(u, t, far=far, near=near, low_half=low_half, high_half=high_half):
            return Vector((u * (low_half + (high_half - low_half) * t), -(far + (near - far) * t), _roof_height(t)))

        with shape.placed((0, 0, WALL + 0.02), (0, 0, turn)):
            under = [on_roof(u, k / 6) - Vector((0, 0, 0.03)) for k in range(7) for u in (-1, 1)]
            shape.add(under, [[2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2] for k in range(6)], "wood", 0x8A5A2A)
            shape.box((low_half * 2, 0.08, 0.15), (0, -far + 0.04, -0.05), "wood", shape.vary(FRAME), bevel=0.02, cuts=5, wobble=0.012)
        side = frame @ transform((0, 0, WALL + 0.02), (0, 0, turn))
        for row in range(rows):
            t = row / rows - 0.015
            half = low_half + (high_half - low_half) * t
            count = max(1, round(half * 2 / 0.262))
            offset = 0.5 if row % 2 else 0.0
            for i in range(count + 1):
                x = -half + (i + offset) * 2 * half / count
                if abs(x) > half - 0.07:
                    continue
                higher = min(1, t + 0.1)
                up = Vector((0, on_roof(0, higher).y - on_roof(0, t).y, _roof_height(higher) - _roof_height(t)))
                at = Vector((x, on_roof(0, t).y, _roof_height(t)))
                lay_shingle(lambda: _shingle(rng.randrange(4)), collection, side, at, up, rng)
    # Hip and ridge caps.
    top = WALL + 0.02
    for sx in (-1, 1):
        for sy in (-1, 1):
            for k in range(10):
                a, b = (
                    Vector((sx * (EAVE_X + (RIDGE - EAVE_X) * t), sy * EAVE_Y * (1 - t), top + _roof_height(t) + 0.07))
                    for t in (k / 10 - 0.01, min(1.0, (k + 1.25) / 10))
                )
                shape.tube([a, b], [0.11, 0.085], "tile", shape.vary(0xC9852C, 0.1), detail=10)
    shape.tube([(-RIDGE - 0.08, 0, top + RISE + 0.07), (RIDGE + 0.08, 0, top + RISE + 0.07)], 0.12, "tile", shape.vary(0xC9852C), detail=12)
    for side in (-1, 1):
        shape.lathe([(0.1, 0), (0.05, 0.14), (0.085, 0.2), (0, 0.3)], (side * RIDGE, 0, top + RISE + 0.14), "satin", srgb(TEAL), detail=14)


def _shelf(shape, collection, frame, left, right, y, z, rng):
    """A plank with books along it, a few leaning or lying, and gaps."""
    shape.box((right - left + 0.2, 0.26, 0.045), ((left + right) / 2, y, z - 0.025), "wood", srgb(0x7A4E34), bevel=0.01)
    x = left
    while x < right - 0.04:
        if rng.random() < 0.08:
            # A little stack lying flat.
            for k in range(rng.randint(2, 3)):
                flat = transform((x + 0.17, y, z + 0.038 + k * 0.076), (0, math.pi / 2, rng.uniform(-0.2, 0.2)))
                copy_of(books.shelf_book(rng.randrange(5)), collection, frame @ flat @ Matrix.Translation((0, 0, -0.15)))
            x += 0.36
            continue
        tall = rng.uniform(0.78, 1.12)
        lean = rng.uniform(0.12, 0.3) if rng.random() < 0.12 else 0.0
        width = rng.uniform(0.85, 1.2)
        copy_of(books.shelf_book(rng.randrange(5)), collection, frame @ transform((x + 0.04, y, z), (0, lean, 0), (width, 1.0, tall)))
        x += 0.08 * width + (0.07 if lean else 0.004)


def _windows(shape, collection, frame):
    rng = shape.random
    with shape.placed((0, FRONT, 0)):
        window(shape, LOWER)
        window(shape, UPPER)
    for opening in (LOWER, UPPER):
        potted.window_box(collection, frame, opening, FRONT, rng)
    for opening in (LOWER, UPPER):
        alcove(shape, opening, FRONT + 0.2, FRONT + 0.85, 0xD98F56)
    for z in (0.97, 1.52):
        _shelf(shape, collection, frame, LOWER[0] + 0.03, LOWER[1] - 0.03, FRONT + 0.36, z, rng)
    _shelf(shape, collection, frame, UPPER[0] + 0.03, -0.12, FRONT + 0.36, 2.93, rng)
    _shelf(shape, collection, frame, -0.95, 0.95, FRONT + 0.68, 3.47, rng)
    # A globe and a stack of books with a cup on the upper sill.
    shape.lathe([(0, 0), (0.12, 0), (0.03, 0.05), (0.02, 0.12), (0, 0.12)], (0.28, FRONT + 0.36, 2.93), "satin", srgb(DARK_WOOD), detail=14)
    shape.ball(0.17, (0.28, FRONT + 0.36, 3.19), "satin", srgb(TEAL), detail=18)
    shape.ring(0.185, 0.01, (0.28, FRONT + 0.36, 3.19), "metal", srgb(0xD9A441), turn=(math.pi / 2, 0.4, 0), detail=24, sides=6)
    for k, colour in enumerate((CORAL, CREAM, MUSTARD)):
        books.book(shape, (0.36, 0.26, 0.085), colour, (0.76, FRONT + 0.36, 2.93 + k * 0.087), (k - 1) * 0.15)
    table.cup(shape, (0.76, FRONT + 0.34, 3.19), CORAL)


def _bench(shape):
    x, y = -2.9, -1.2
    for k in range(3):
        shape.box((1.9, 0.21, 0.07), (x, y - 0.23 + k * 0.23, 0.715), "wood", shape.vary(0xA8744C, 0.12), bevel=0.022, cuts=3, wobble=0.012)
    for k in range(2):
        shape.box((1.86, 0.065, 0.17), (x, y + 0.36 + k * 0.035, 0.98 + k * 0.25), "wood", shape.vary(0xA8744C, 0.12), turn=(-0.14, 0, 0), bevel=0.022, cuts=3, wobble=0.012)
    for side in (-1, 1):
        sx = x + side * 0.84
        beam(shape, (0.11, 0.11, 0.9), (sx, y - 0.27, 0.26), colour=DARK_WOOD)
        beam(shape, (0.11, 0.11, 1.6), (sx, y + 0.34, 0.6), turn=(-0.08, 0, 0), colour=DARK_WOOD)
        beam(shape, (0.11, 0.56, 0.09), (sx, y + 0.02, 0.63), colour=DARK_WOOD)
        beam(shape, (0.13, 0.66, 0.08), (sx, y + 0.0, 0.97), colour=DARK_WOOD)
        beam(shape, (0.08, 0.08, 0.32), (sx, y - 0.27, 0.83), colour=DARK_WOOD)
    shape.box((0.62, 0.5, 0.07), (x - 0.02, y - 0.04, 0.775), "fabric", srgb(TEAL), bevel=0.03, rounds=2, cuts=3, wobble=0.015)
    books.open_book(shape, (x + 0.6, y - 0.08, 0.75), 0.25)
    books.book(shape, (0.42, 0.3, 0.1), MUSTARD, (x - 0.66, y - 0.06, 0.75), 0.2)
    table.cup(shape, (x - 0.66, y - 0.08, 0.85), WHITE)
    shape.box((0.46, 0.14, 0.34), (x - 0.5, y + 0.22, 0.95), "fabric", srgb(CORAL), turn=(-0.25, 0.12, 0), bevel=0.06, rounds=3, cuts=3, wobble=0.02)


def _reading_lamp(shape):
    """Returns where its bulb hangs. Its shade stays left of the camper by the fire, seen from the road in front of the shop."""
    x, y = -4.3, -0.4
    iron = srgb(INK)
    shape.lathe([(0, -0.2), (0.24, -0.2), (0.22, -0.1), (0.09, -0.04), (0.07, 0.06), (0, 0.06)], (x, y, 0), "satin", iron, detail=16)
    shape.tube([(x, y, 0), (x, y, 1.95), (x + 0.06, y - 0.02, 2.3), (x + 0.28, y - 0.08, 2.44), (x + 0.5, y - 0.14, 2.32), (x + 0.52, y - 0.15, 2.14)], 0.042, "satin", iron, detail=9, steps=5)
    shape.ring(0.09, 0.018, (x + 0.13, y - 0.04, 2.14), "satin", iron, turn=(math.pi / 2, 0, -0.2), detail=14, sides=6)
    bulb = Vector((x + 0.52, y - 0.15, 1.74))
    shape.lathe([(0.35, -0.03), (0.37, 0.02), (0.23, 0.27), (0.09, 0.34), (0.06, 0.39), (0, 0.39)], (bulb.x, bulb.y, bulb.z + 0.01), "satin", srgb(MUSTARD), detail=24)
    shape.lathe([(0.35, -0.03), (0.21, 0.23), (0, 0.29)], (bulb.x, bulb.y, bulb.z + 0.012), "satin", srgb(CREAM), detail=24)
    shape.ball(0.11, tuple(bulb - Vector((0, 0, 0.01))), "glow-lamp", srgb(WARM_LIGHT), detail=12)
    return bulb


def _outside(shape, collection, frame):
    """The giant books, a few small ones by them and pots by the door."""
    books.giant_stack(shape, (2.9, -0.7, -0.2))
    for k, colour in enumerate((TEAL, CORAL, CREAM)):
        books.book(shape, (0.46 - k * 0.04, 0.34, 0.1), colour, (1.82 + shape.jitter(0.03), -1.66, -0.16 + k * 0.102), 0.3 - k * 0.25)
    potted.planter(shape, collection, frame, (-0.65, -1.95, -0.14), 1.0, shape.random)


def _book_shelf(shape, collection, frame, x):
    """Books to borrow, out in the garden under a little roof."""
    wide, deep = 1.15, 0.32
    y = -0.08 - deep / 2
    shape.box((wide, 0.04, 1.4), (x, -0.07, 0.68), "wood", shape.vary(DARK_WOOD, 0.08), bevel=0.01)
    for side in (-1, 1):
        shape.box((0.06, deep, 1.6), (x + side * wide / 2, y, 0.6), "wood", shape.vary(TIMBER, 0.08), bevel=0.012)
    for z in (0.2, 0.62, 1.04):
        _shelf(shape, collection, frame, x - wide / 2 + 0.07, x + wide / 2 - 0.09, y, z, shape.random)
    shape.box((wide + 0.3, deep + 0.26, 0.06), (x, y - 0.03, 1.46), "tile", shape.vary(MUSTARD, 0.05), turn=(0.2, 0, 0), bevel=0.02)


def _back(shape, collection, frame):
    """Behind the shop: a wide reading window with a cushioned seat, the ladder up to it, and a shelf of books to borrow."""
    for z, tall in ((2.42, 0.15), (WALL - 0.12, 0.2)):
        beam(shape, (WIDTH + 0.12, 0.16, tall), (0, -0.03, z), colour=FRAME)
    rooms = [("back", READING_WINDOW, 0.75), ("east", SIDE_UPPER, 0.6), ("west", SIDE_UPPER, 0.6), ("west", WEST_LOWER, 0.6)]
    lamps = []
    for side, opening, depth in rooms:
        with shape.placed(*SIDES[side]):
            lamps.append(frame @ transform(*SIDES[side]) @ lit_window(shape, opening, depth))
    at = frame @ transform(*SIDES["back"])
    with shape.placed(*SIDES["back"]):
        shape.box((1.9, 0.36, 0.12), (0, 0.42, 2.9), "fabric", shape.vary(CORAL, 0.05), bevel=0.05, rounds=2, cuts=3, wobble=0.012)
        shape.box((0.4, 0.14, 0.32), (0.72, 0.5, 3.12), "fabric", srgb(TEAL), turn=(-0.2, 0.1, 0), bevel=0.06, rounds=2)
        books.open_book(shape, (0.1, 0.4, 2.97), 0.2)
        _shelf(shape, collection, at, -0.98, -0.42, 0.52, 3.0, shape.random)
        backyard.ladder(shape, (0.72, -0.72, -0.16), (0.72, -0.12, 2.86), 0.52)
        _book_shelf(shape, collection, at, -0.68)
        for k, colour in enumerate((MUSTARD, TEAL)):
            books.book(shape, (0.42, 0.32, 0.1), colour, (0.2, -0.4, -0.14 + k * 0.102), 0.4 - k * 0.3)
    pot = at @ transform((1.4, -0.45, -0.15), scale=1.2)
    copy_of(plants.pot(), collection, pot)
    potted.blooms(collection, pot @ transform((0, 0, 0.27)), shape.random, kind="mustard", spread=0.09)
    with shape.placed(*SIDES["east"]):
        shape.box((0.16, 0.12, 2.5), (0.1, -0.02, 1.1), "wood", shape.vary(FRAME), bevel=0.02)
    return lamps


def build(collection):
    """Adds the shop at its place. Returns its lamps as (point, watts at night, colour, watts by day)."""
    turn = layout.PLACES[NAME]["turn"]
    base = layout.placed(NAME)
    frame = transform(base, (0, 0, turn))
    shape = Shape(NAME, seed=165)
    _walls(shape)
    plinth(shape, WIDTH, DEPTH, (DOOR_X - 0.55, DOOR_X + 0.55), rounds=1)
    _timber(shape)
    _roof(shape, collection, frame)
    chimney(shape, -0.9, 0.85, 4.9, 6.45, rounds=1)
    _windows(shape, collection, frame)
    door(shape, (DOOR_X, FRONT, 0.02), 0.95, 2.0, 0x3E9088, frame=FRAME)
    wall_lantern(shape, (1.45, FRONT - 0.04, 1.95))
    # Low enough that the reader's feet reach the ground.
    with shape.placed((0, 0, layout.SEATS["bench-reader"][3] - 0.75)):
        _bench(shape)
    bulb = _reading_lamp(shape)
    _outside(shape, collection, frame)
    shape.finish(collection, at=base, turn=(0, 0, turn))

    back = Shape("bookshop-back", seed=166)
    rooms = _back(back, collection, frame)
    back.finish(collection, at=base, turn=(0, 0, turn))

    warm = (1.0, 0.62, 0.3)
    return [
        (frame @ Vector(((LOWER[0] + LOWER[1]) / 2, FRONT + 0.3, LOWER[3] + 0.04)), 7, warm, 7),
        (frame @ Vector((-0.5, FRONT + 0.3, UPPER[3] + 0.04)), 6, warm, 5),
        (frame @ Vector((0.5, FRONT + 0.3, UPPER[3] + 0.04)), 6, warm, 5),
        (frame @ (bulb - Vector((0, 0, 0.14))), 34, warm, 0),
        (frame @ Vector((2.0, FRONT - 0.55, 2.2)), 15, warm, 0),
        *((spot, 6, warm, 5) for spot in rooms),
    ]
