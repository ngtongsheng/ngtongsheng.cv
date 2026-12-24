"""The cabin in the pines: dark plank walls under a green shingle roof, a lit window, a door, a chimney, a lantern,
a signpost and a barrel.

The front faces -Y.
"""

import math

from mathutils import Vector

from kit.joinery import door
from kit.palette import DARK_WOOD, IRON, TEAL, WARM_LIGHT
from kit.roofs import lay_shingle, shingle
from kit.shaping import Shape, copy_of, srgb, transform
from kit.walls import chimney, plinth, wall_lantern, window
from land import layout
from props import potted, storage

NAME = "cabin"
WIDTH, DEPTH, WALL = 3.2, 2.6, 2.1
FRONT = -DEPTH / 2
EAVE_X, EAVE_Y, RISE = WIDTH / 2 + 0.34, DEPTH / 2 + 0.36, 1.45
PLANK, FRAME = 0x6B4636, 0x8A5E44
GREENS = (0x3C7A64, 0x357058, 0x488A70)
PANE = (-1.25, -0.25, 0.75, 1.6)
DOOR_X = 0.68


def _board(shape, x, y, wide, low, high):
    """The face of an upright board and its two rounded edges. The cabin is only seen from far, so it has no back."""
    across = ((-wide / 2, y - 0.02), (-wide / 2 + 0.022, y - 0.045), (wide / 2 - 0.022, y - 0.045), (wide / 2, y - 0.02))
    verts = [(x + u, v, z) for z in (low, high) for u, v in across]
    shape.add(verts, [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6]], "wood", shape.vary(PLANK, 0.16), worn=(0, 2))


def _planks(shape, length, gable=0.0, holes=()):
    """Upright boards in the X-Z plane facing -Y. `gable` is how much higher the middle stands."""
    count = max(1, round(length / 0.24))
    wide = length / count
    for k in range(count):
        x = -length / 2 + wide * (k + 0.5)
        top = WALL + gable * (1 - abs(x) / (length / 2))
        spans = [(0.0, top)]
        for left, right, low, high in holes:
            if left - wide / 2 < x < right + wide / 2:
                spans = [(0.0, low), (high, top)]
        for low, high in spans:
            if high - low < 0.05:
                continue
            _board(shape, x, 0.02 + shape.jitter(0.012), wide - 0.016, low, high)


def _walls(shape):
    with shape.placed((0, FRONT, 0)):
        _planks(shape, WIDTH, holes=[PANE])
        window(shape, PANE, boxed=False)
    with shape.placed((0, -FRONT, 0), (0, 0, math.pi)):
        _planks(shape, WIDTH)
    for side in (-1, 1):
        with shape.placed((side * WIDTH / 2, 0, 0), (0, 0, side * math.pi / 2)):
            _planks(shape, DEPTH, gable=RISE * DEPTH / 2 / EAVE_Y)
    for x in (-1, 1):
        for y in (-1, 1):
            shape.box((0.2, 0.2, WALL + 0.08), (x * WIDTH / 2, y * DEPTH / 2, WALL / 2 - 0.04), "wood", shape.vary(FRAME, 0.08), bevel=0.035, cuts=3, wobble=0.016)
    for y in (-1, 1):
        shape.box((WIDTH + 0.14, 0.16, 0.16), (0, y * (DEPTH / 2 + 0.02), WALL - 0.08), "wood", shape.vary(FRAME, 0.08), bevel=0.03, cuts=4, wobble=0.014)
    # What shows behind the glass.
    left, right, low, high = PANE
    corners = [(x, y, z) for x in (left - 0.1, right + 0.1) for y in (FRONT + 0.12, FRONT + 0.5) for z in (low - 0.1, high + 0.1)]
    shape.add(corners, [[1, 3, 7, 5], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6], [0, 4, 6, 2]], "plaster", 0xD98F56)
    shape.lathe([(0.02, 0.18), (0.06, 0.15), (0.14, 0), (0.12, 0), (0.03, 0.13)], (-0.75, FRONT + 0.3, 1.34), "satin", srgb(TEAL), detail=12)
    shape.ball(0.075, (-0.75, FRONT + 0.3, 1.33), "glow-room", srgb(WARM_LIGHT), detail=10)


def _roof(shape, collection, frame):
    rng = shape.random
    pieces = [shingle(f"cabin-shingle-{kind}", 310 + kind, colour) for kind, colour in enumerate(GREENS)]
    slope = math.hypot(EAVE_Y, RISE)
    rows = round(slope / 0.22)
    for turn in (0.0, math.pi):
        with shape.placed((0, 0, WALL), (0, 0, turn)):
            sheet = [(x, -EAVE_Y * (1 - t), RISE * t - 0.035) for t in (0, 1) for x in (-EAVE_X, EAVE_X)]
            shape.add(sheet, [[0, 1, 3, 2]], "wood", 0x3A2A20)
            for x in (-EAVE_X, EAVE_X):
                shape.tube([(x, -EAVE_Y, 0.0), (x, 0, RISE)], 0.07, "wood", srgb(FRAME), detail=6)
            shape.box((EAVE_X * 2, 0.08, 0.12), (0, -EAVE_Y + 0.02, -0.06), "wood", shape.vary(FRAME), bevel=0.02, cuts=4, wobble=0.012)
        side = frame @ transform((0, 0, WALL), (0, 0, turn))
        for row in range(rows):
            t = row / rows
            count = round(EAVE_X * 2 / 0.262)
            for i in range(count):
                x = -EAVE_X + (i + 0.5 + (0.25 if row % 2 else -0.25)) * 2 * EAVE_X / count
                at = Vector((x, -EAVE_Y * (1 - t), RISE * t))
                lay_shingle(lambda: pieces[rng.randrange(3)], collection, side, at, Vector((0, EAVE_Y, RISE)), rng)
    for k in range(9):
        x = -EAVE_X + k * 2 * EAVE_X / 9
        shape.tube([(x, 0, WALL + RISE + 0.07), (x + 0.43, 0, WALL + RISE + 0.055)], [0.11, 0.085], "tile", shape.vary(0x2E5F4E, 0.1), detail=8)


def _signpost(shape, x, y):
    """A post with two pointed boards, nailed up by hand."""
    shape.box((0.12, 0.12, 1.5), (x, y, 0.72), "wood", shape.vary(FRAME), turn=(0, 0.03, 0.4), bevel=0.025)
    shape.box((0.17, 0.17, 0.07), (x + 0.02, y, 1.5), "wood", shape.vary(DARK_WOOD), turn=(0, 0.03, 0.4), bevel=0.02)
    for k, (colour, way, turn) in enumerate(((0xE9C08A, 1, 0.18), (0x4E9A80, -1, -0.22))):
        with shape.placed((x + 0.01, y - 0.09, 1.3 - k * 0.27), (0, shape.jitter(0.06), turn)):
            points = [(-0.12, -0.09), (0.46, -0.09), (0.62, 0.0), (0.46, 0.09), (-0.12, 0.09)]
            verts = [(way * u, d, v) for d in (-0.03, 0.03) for u, v in points]
            faces = [[0, 1, 2, 3, 4][::way], [5, 6, 7, 8, 9][::-way], *[[i, (i + 1) % 5, (i + 1) % 5 + 5, i + 5][::-way] for i in range(5)]]
            shape.add(verts, faces, "wood", shape.vary(colour, 0.05))
            shape.ball(0.018, (0, -0.038, 0), "metal", srgb(IRON), detail=6)


def _firewood(shape, x, y):
    """Split logs stacked against the wall, their ends to the front."""
    for row, count in enumerate((4, 3, 2)):
        for k in range(count):
            at = (x + (k + row * 0.5) * 0.2 + shape.jitter(0.012), y, 0.09 + row * 0.165)
            shape.tube([(at[0], at[1] - 0.28, at[2]), (at[0], at[1] + 0.2, at[2])], 0.092, "wood", shape.vary(0x7A5236, 0.15), detail=8)
            shape.lathe([(0, 0), (0.07, 0), (0.07, 0.012), (0, 0.012)], (at[0], at[1] - 0.285, at[2]), "wood", shape.vary(0xE2B47C, 0.08), turn=(math.pi / 2, 0, 0), detail=8)


def build(collection):
    """Adds the cabin at its place. Returns its lamps as (point, watts at night, colour, watts by day)."""
    turn = layout.PLACES[NAME]["turn"]
    base = layout.placed(NAME)
    frame = transform(base, (0, 0, turn))
    shape = Shape(NAME, seed=300)
    _walls(shape)
    plinth(shape, WIDTH, DEPTH, (DOOR_X - 0.45, DOOR_X + 0.45), rounds=1)
    _roof(shape, collection, frame)
    door(shape, (DOOR_X, FRONT - 0.04, 0.02), 0.82, 1.7, 0x4F3428, frame=FRAME)
    wall_lantern(shape, (1.38, FRONT - 0.04, 1.6))
    chimney(shape, -1.2, 1.1, WALL - 0.3, 4.0, rounds=1)
    potted.window_box(collection, frame, PANE, FRONT, shape.random)
    shape.box((1.12, 0.26, 0.22), (-0.75, FRONT - 0.2, 0.52), "wood", shape.vary(FRAME), bevel=0.025, cuts=2)
    _signpost(shape, 1.95, -1.9)
    _firewood(shape, -1.45, FRONT - 0.4)
    shape.finish(collection, at=base, turn=(0, 0, turn))
    copy_of(storage.barrel(), collection, frame @ transform((-1.95, -0.6, -0.02), (0, 0, 0.7), 0.95))

    warm = (1.0, 0.62, 0.3)
    return [
        (frame @ Vector((-0.75, FRONT + 0.25, 1.45)), 6, warm, 5),
        (frame @ Vector((-0.75, FRONT - 0.5, 1.3)), 8, warm, 0),
        (frame @ Vector((1.38, FRONT - 0.42, 1.45)), 12, warm, 0),
    ]
