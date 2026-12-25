"""The cabin in the pines: dark plank walls under a green shingle roof, a lit window, a door, a chimney, a lantern,
a signpost and a barrel.

The front faces -Y.
"""

import math

from mathutils import Vector

from kit.joinery import door
from kit.joinery import window as small_window
from kit.lit_window import lit_window
from kit.palette import STONE, TEAL, WARM_LIGHT, WHITE
from kit.roofs import lay_shingle, shingle
from kit.shaping import Shape, copy_of, srgb, transform
from kit.walls import chimney, plinth, wall_lantern, window
from land import layout
from props import backyard, plants, potted, storage
from props.signpost import signpost

NAME = "cabin"
WIDTH, DEPTH, WALL = 3.2, 2.6, 2.1
FRONT = -DEPTH / 2
EAVE_X, EAVE_Y, RISE = WIDTH / 2 + 0.34, DEPTH / 2 + 0.36, 1.45
PLANK, FRAME = 0x7E5642, 0x96684C
GREENS = (0x5AA287, 0x50957A, 0x68B395)
PANE = (-1.25, -0.25, 0.75, 1.6)
DOOR_X = 0.68
# Behind the cabin, in the frame of its back wall.
BACK_PANE, CHIMNEY = (-0.95, -0.1, 0.95, 1.7), (-1.2, 1.1)
BEHIND = ((0, DEPTH / 2, 0), (0, 0, math.pi))


def _board(shape, x, y, wide, low, high):
    """The face of an upright board and its two rounded edges. Nobody gets to see its back."""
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


def _lining(shape, length, gable=0.0, hole=None):
    """Dark sheets close behind the boards, or the gaps between them show the sky on the other side."""
    side, y, dark = length / 2, 0.06, srgb(0x2A1A12)
    left, right, low, high = hole or (0.0, 0.0, 0.0, 0.0)
    sheets = [[(-side, 0), (left, 0), (left, WALL), (-side, WALL)], [(right, 0), (side, 0), (side, WALL), (right, WALL)]]
    if hole:
        sheets += [[(left, 0), (right, 0), (right, low), (left, low)], [(left, high), (right, high), (right, WALL), (left, WALL)]]
    if gable:
        sheets.append([(-side, WALL), (side, WALL), (0, WALL + gable)])
    for sheet in sheets:
        shape.add([(x, y, z) for x, z in sheet], [list(range(len(sheet)))], "wood", dark)


def _walls(shape):
    with shape.placed((0, FRONT, 0)):
        _planks(shape, WIDTH, holes=[PANE])
        _lining(shape, WIDTH, hole=PANE)
        window(shape, PANE, boxed=False)
    with shape.placed(*BEHIND):
        _planks(shape, WIDTH, holes=[BACK_PANE])
        _lining(shape, WIDTH, hole=BACK_PANE)
    for side in (-1, 1):
        with shape.placed((side * WIDTH / 2, 0, 0), (0, 0, side * math.pi / 2)):
            _planks(shape, DEPTH, gable=RISE * DEPTH / 2 / EAVE_Y)
            _lining(shape, DEPTH, gable=RISE * DEPTH / 2 / EAVE_Y - 0.04)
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


def _firewood(shape, x, y):
    """Split logs stacked against the wall, their ends to the front."""
    for row, count in enumerate((4, 3, 2)):
        for k in range(count):
            at = (x + (k + row * 0.5) * 0.2 + shape.jitter(0.012), y, 0.09 + row * 0.165)
            shape.tube([(at[0], at[1] - 0.28, at[2]), (at[0], at[1] + 0.2, at[2])], 0.092, "wood", shape.vary(0x7A5236, 0.15), detail=8)
            shape.lathe([(0, 0), (0.07, 0), (0.07, 0.012), (0, 0.012)], (at[0], at[1] - 0.285, at[2]), "wood", shape.vary(0xE2B47C, 0.08), turn=(math.pi / 2, 0, 0), detail=8)


def _back(shape, collection, frame):
    """The foot of the chimney, a window with shutters over the firewood, and the block to split it on. Returns the window's lamp."""
    with shape.placed(*BEHIND):
        lamp = lit_window(shape, BACK_PANE, 0.55)
        left, right, low, high = BACK_PANE
        for side, edge in ((-1, left), (1, right)):
            for k in range(2):
                shape.box((0.15, 0.04, high - low + 0.06), (edge + side * (0.17 + k * 0.16), -0.055, (low + high) / 2), "wood", shape.vary(TEAL, 0.08), bevel=0.012)
            shape.box((0.3, 0.025, 0.07), (edge + side * 0.25, -0.085, (low + high) / 2), "wood", shape.vary(0x2F8079, 0.05), bevel=0.008)
        _firewood(shape, -1.02, -0.36)
        backyard.chopping_block(shape, (0.42, -0.62, 0.0))
        # The chimney's lower half shows outside the wall.
        x, z, row = -CHIMNEY[0], -0.12, 0
        while z < WALL - 0.3:
            tall = shape.random.uniform(0.17, 0.25)
            parts = ((-0.17, 0.36), (0.19, 0.32)) if row % 2 else ((-0.2, 0.3), (0.16, 0.4))
            for shift, wide in parts:
                shape.box((wide, 0.3, tall - 0.012), (x + shift, -0.03 + shape.jitter(0.015), z + tall / 2), "stone", shape.vary(STONE, 0.16), turn=(0, 0, shape.jitter(0.04)), bevel=0.045, wobble=0.02)
            z, row = z + tall, row + 1
        behind = frame @ transform(*BEHIND)
        for k, (u, y, kind) in enumerate(((0.72, -0.34, "white"), (0.86, -0.5, "mustard"), (0.6, -0.24, "white"))):
            copy_of(plants.flower_kinds()[kind], collection, behind @ transform((u, y, 0.0), (0, 0, k * 1.9), 1.2))
    for side in (-1, 1):
        small_window(shape, (side * (WIDTH / 2 + 0.035), 0.05, 1.0), 0.6, 0.82, WHITE, side * math.pi / 2)
    return behind @ lamp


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
    chimney(shape, *CHIMNEY, WALL - 0.3, 4.0, rounds=1)
    potted.window_box(collection, frame, PANE, FRONT, shape.random)
    shape.box((1.12, 0.26, 0.22), (-0.75, FRONT - 0.2, 0.52), "wood", shape.vary(FRAME), bevel=0.025, cuts=2)
    signpost(shape, 1.95, -1.9, (0xE9C08A, 0x4E9A80))
    _firewood(shape, -1.45, FRONT - 0.4)
    shape.finish(collection, at=base, turn=(0, 0, turn))
    back = Shape("cabin-back", seed=301)
    window_lamp = _back(back, collection, frame)
    back.finish(collection, at=base, turn=(0, 0, turn))
    copy_of(storage.barrel(), collection, frame @ transform((-1.95, -0.6, -0.02), (0, 0, 0.7), 0.95))

    warm = (1.0, 0.62, 0.3)
    return [
        (frame @ Vector((-0.75, FRONT + 0.25, 1.45)), 6, warm, 5),
        (frame @ Vector((-0.75, FRONT - 0.5, 1.3)), 8, warm, 0),
        (frame @ Vector((1.38, FRONT - 0.42, 1.45)), 12, warm, 0),
        (window_lamp, 6, warm, 5),
    ]
