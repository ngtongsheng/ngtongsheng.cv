"""The record shop: teal plaster, plum timber, a flat dark roof with a giant record that spins, and a speaker outside.

The front faces -Y. The record leans south, so it reads as the shop's sign from the cameras.
"""

import math

from mathutils import Vector

from kit.joinery import door, round_window
from kit.palette import CHROME, CORAL, INK, IRON, MUSTARD, TEAL, TIMBER, WARM_LIGHT, WHITE
from kit.shaping import TAU, Shape, copy_of, srgb, transform
from kit.turning import keep_turning
from kit.walls import alcove, beam, plinth, wall, wall_lantern, window
from land import layout
from props import plants, potted, records, storage

NAME = "record-shop"
WIDTH, DEPTH, WALL = 4.7, 3.4, 3.2
FRONT = -DEPTH / 2
ROOF = WALL + 0.42
WINDOW = (-1.95, 0.95, 1.05, 2.45)
DOOR_X = 1.65
PLASTER, DAMP = 0x46B3A8, 0x2F8079
FRAME, ROOF_DARK = 0x6B4A6A, 0x3A3154
RECORD, TILT, RADIUS = Vector((-0.4, -0.2, 4.76)), 0.75, 1.62
SPEAKER = (-3.1, -0.9)
# Behind the shop, in the frame of its back wall.
STAGE_DOOR = 1.3


def _walls(shape):
    with shape.placed((0, FRONT, 0)):
        wall(shape, WIDTH, WALL, [WINDOW], PLASTER, damp=DAMP, cell=0.34)
    with shape.placed((0, -FRONT, 0), (0, 0, math.pi)):
        wall(shape, WIDTH, WALL, [], PLASTER, damp=DAMP, cell=0.34)
    for side in (-1, 1):
        with shape.placed((side * WIDTH / 2, 0, 0), (0, 0, side * math.pi / 2)):
            wall(shape, DEPTH, WALL, [], PLASTER, damp=DAMP, cell=0.34)


def _back(shape, collection, frame):
    """Behind the shop: a wall of posters over the crates that just came in, and the stage door."""
    beam(shape, (WIDTH + 0.14, 0.18, 0.2), (0, -0.03, WALL - 0.12), colour=FRAME)
    for side in (-1, 1):
        beam(shape, (0.11, 0.13, 0.75), (side * (WIDTH / 2 - 0.3), -0.02, WALL - 0.45), turn=(0, -side * 0.75, 0), colour=FRAME)
    door(shape, (STAGE_DOOR, 0, -0.06), 1.0, 2.0, MUSTARD, frame=FRAME, proud=0.12)
    wall_lantern(shape, (STAGE_DOOR - 0.85, -0.03, 1.95))
    for x, z, size, kind, turn in ((-1.72, 1.78, 0.74, 0, -0.03), (-0.84, 1.68, 0.66, 1, 0.04), (-0.08, 1.8, 0.6, 2, -0.02)):
        records.poster(shape, (x, -0.02, z), size, kind, turn)
    records.crate_of_records(shape, (-1.55, -0.5, -0.06), 0.1)
    copy_of(storage.crate(), collection, frame @ transform((-0.72, -0.44, -0.07), (0, 0, -0.15), 0.95))
    pot = frame @ transform((2.12, -0.42, -0.19), scale=1.25)
    copy_of(plants.pot(), collection, pot)
    potted.blooms(collection, pot @ transform((0, 0, 0.27)), shape.random, kind="white", spread=0.09)


def _timber(shape):
    for x in (-1, 1):
        for y in (-1, 1):
            beam(shape, (0.22, 0.22, WALL + 0.1), (x * WIDTH / 2, y * DEPTH / 2, WALL / 2 - 0.05), colour=FRAME)
    beam(shape, (WIDTH + 0.14, 0.18, 0.2), (0, FRONT - 0.03, WALL - 0.12), colour=FRAME)
    for side in (-1, 1):
        beam(shape, (0.18, DEPTH + 0.1, 0.2), (side * (WIDTH / 2 + 0.02), 0, WALL - 0.12), colour=FRAME)
        beam(shape, (0.11, 0.13, 0.75), (side * (WIDTH / 2 - 0.3), FRONT - 0.02, WALL - 0.45), turn=(0, -side * 0.75, 0), colour=FRAME)
    for i in range(10):
        x = -WIDTH / 2 + 0.15 + i * (WIDTH - 0.3) / 9
        beam(shape, (0.09, 0.4, 0.11), (x, FRONT - 0.13, WALL + 0.0), colour=TIMBER)


def _roof(shape):
    wide, deep = WIDTH + 0.5, DEPTH + 0.5
    shape.box((wide, deep, 0.36), (0, 0, WALL + 0.23), "satin", srgb(ROOF_DARK), bevel=0.09, rounds=3, cuts=4, wobble=0.012)
    for y in (-1, 1):
        shape.box((wide + 0.06, 0.12, 0.13), (0, y * deep / 2, ROOF - 0.01), "wood", shape.vary(FRAME, 0.05), bevel=0.04, rounds=2, cuts=5, wobble=0.01)
    for x in (-1, 1):
        shape.box((0.12, deep + 0.06, 0.13), (x * wide / 2, 0, ROOF - 0.01), "wood", shape.vary(FRAME, 0.05), bevel=0.04, rounds=2, cuts=4, wobble=0.01)
    for i in range(6):
        x = -2.15 + i * 0.86
        shape.box((0.82, deep - 0.25, 0.03), (x, 0, ROOF + 0.018 + shape.jitter(0.003)), "fabric", shape.vary(0x494066, 0.1), bevel=0.01)
    # A vent pipe at the back.
    shape.lathe([(0.13, 0), (0.13, 0.42), (0.2, 0.44), (0.2, 0.5), (0.02, 0.6), (0, 0.6)], (-2.0, 1.1, ROOF - 0.05), "satin", srgb(0x8C86A0), detail=14)


def _record_stand(shape):
    """The post the record rides on, and the white tone arm that reaches onto it."""
    up = Vector((0, math.cos(TILT), math.sin(TILT)))
    face = Vector((0, -math.sin(TILT), math.cos(TILT)))
    hub = RECORD - face * 0.12
    foot = Vector((RECORD.x, 0.35, ROOF - 0.05))
    shape.tube([foot, hub - face * 0.12], 0.14, "wood", srgb(TIMBER), detail=10)
    shape.tube([hub - face * 0.16, hub], 0.28, "satin", srgb(IRON), detail=16)
    for side in (-1, 1):
        shape.tube([(RECORD.x + side * 0.9, 0.55, ROOF - 0.05), hub - face * 0.12 - up * 0.1], 0.07, "wood", srgb(TIMBER), detail=8)
    shape.box((1.1, 0.8, 0.12), (RECORD.x, 0.35, ROOF + 0.02), "wood", shape.vary(FRAME), bevel=0.04, cuts=2)

    def on_record(u, v, lift):
        return RECORD + Vector((u, 0, 0)) + up * v + face * lift

    post = Vector((RECORD.x + 2.2, 0.15, ROOF - 0.05))
    pivot = post + Vector((0, 0, 1.2))
    white = srgb(WHITE)
    shape.lathe([(0, 0), (0.26, 0), (0.26, 0.1), (0.19, 0.16), (0.15, 0.2), (0.14, 1.05), (0.18, 1.08), (0.18, 1.2), (0, 1.22)], tuple(post), "satin", white, detail=18)
    head = on_record(1.02, -0.3, 0.2)
    shape.tube([pivot + Vector((0.3, 0.12, 0.02)), pivot, pivot + Vector((-0.45, -0.25, 0.02)), head + Vector((0.28, 0.06, 0.06)), head], 0.055, "satin", white, detail=10, steps=4)
    shape.ball((0.17, 0.14, 0.14), tuple(pivot + Vector((0.34, 0.14, 0.02))), "satin", srgb(CHROME), detail=14)
    with shape.placed(tuple(head), (TILT, 0, -0.55)):
        shape.box((0.2, 0.34, 0.11), (0, 0, 0), "satin", white, bevel=0.035, rounds=2)
        shape.box((0.14, 0.06, 0.012), (0, -0.09, 0.062), "satin", srgb(CORAL), bevel=0.004)
        shape.tube([(0, -0.13, -0.05), (0, -0.14, -0.13)], [0.022, 0.006], "satin", srgb(IRON), detail=6)


def _roof_lamps(shape):
    """Two goosenecks at the front corners, so the record reads at night."""
    bulbs = []
    for side in (-1, 1):
        x = RECORD.x + side * 2.25
        foot = Vector((x, -1.82, ROOF - 0.03))
        tip = Vector((RECORD.x + side * 1.78, -1.55, ROOF + 0.72))
        shape.tube([foot, foot + Vector((0, -0.12, 0.55)), foot + Vector((-side * 0.12, -0.05, 0.9)), tip + Vector((0, 0, 0.12))], 0.022, "metal", srgb(IRON), detail=7, steps=4)
        with shape.placed(tuple(tip), (-0.5, side * 0.6, 0)):
            shape.lathe([(0.03, 0.15), (0.05, 0.12), (0.15, 0), (0.135, 0), (0.04, 0.11)], (0, 0, 0), "satin", srgb(MUSTARD), detail=16)
            shape.ball(0.05, (0, 0, 0.03), "glow-lamp", srgb(WARM_LIGHT), detail=10)
        bulbs.append(tip)
    return bulbs


def _window_display(shape, collection, frame):
    """Four sleeves on a ledge, shelves of records behind them and a lamp above."""
    with shape.placed((0, FRONT, 0)):
        window(shape, WINDOW, bars=False)
    potted.window_box(collection, frame, WINDOW, FRONT, shape.random)
    alcove(shape, WINDOW, FRONT + 0.2, FRONT + 1.0, 0xC9785A)
    middle = (WINDOW[0] + WINDOW[1]) / 2
    shape.box((3.05, 0.34, 0.06), (middle, FRONT + 0.37, 1.09), "wood", shape.vary(TIMBER), bevel=0.015)
    for i in range(4):
        records.sleeve(shape, (-1.62 + i * 0.7, FRONT + 0.36, 1.12), 0.6, i, turn=(-0.1, shape.jitter(0.05), shape.jitter(0.08)))
    for z in (1.84, 2.22):
        shape.box((3.1, 0.3, 0.045), (middle, FRONT + 0.84, z - 0.025), "wood", srgb(0x7A4E34), bevel=0.01)
        x = WINDOW[0] + 0.02
        while x < WINDOW[1] - 0.05:
            if shape.random.random() < 0.1:
                x += 0.2
                continue
            lean = shape.jitter(0.14) if shape.random.random() < 0.25 else shape.jitter(0.02)
            spine = records.spine(shape.random.randrange(4))
            copy_of(spine, collection, frame @ transform((x, FRONT + 0.84, z), (0, lean, 0), (1.0, 1.0, shape.random.uniform(0.9, 1.0))))
            x += 0.064
    for x in (-1.25, 0.25):
        shape.tube([(x, FRONT + 0.4, 2.62), (x, FRONT + 0.4, 2.42)], 0.01, "metal", srgb(IRON), detail=5)
        shape.lathe([(0.03, 0.12), (0.06, 0.1), (0.15, 0), (0.135, 0), (0.035, 0.09)], (x, FRONT + 0.4, 2.3), "satin", srgb(MUSTARD), detail=16)
        shape.ball(0.05, (x, FRONT + 0.4, 2.32), "glow-room", srgb(WARM_LIGHT), detail=10)


def _speaker(shape):
    x, y = SPEAKER
    with shape.placed((x, y, 0)):
        for sx in (-1, 1):
            for sy in (-1, 1):
                shape.lathe([(0, -0.2), (0.07, -0.2), (0.09, 0.16), (0, 0.16)], (sx * 0.42, sy * 0.36, 0), "wood", srgb(TIMBER), detail=10)
        shape.box((1.12, 0.96, 2.12), (0, 0, 1.19), "satin", srgb(INK), bevel=0.11, rounds=3, cuts=3, wobble=0.008)
        shape.box((0.94, 0.05, 1.88), (0, -0.475, 1.17), "fabric", srgb(0x4A3F66), bevel=0.02)
        for z in (0.69, 1.6):
            with shape.placed((0, -0.5, z), (math.pi / 2, 0, 0)):
                shape.ring(0.405, 0.035, (0, 0, 0.012), "satin", srgb(0x1E1A2C), detail=24, sides=6)
                shape.lathe([(0.39, 0.02), (0.32, 0.055), (0.15, 0.012), (0.12, 0.012)], (0, 0, 0), "satin", srgb(MUSTARD), detail=24)
                shape.lathe([(0.13, 0.012), (0.1, 0.06), (0.05, 0.085), (0, 0.09)], (0, 0, 0), "satin", srgb(0xD8952F), detail=16)
                for k in range(4):
                    a = (k + 0.5) / 4 * TAU
                    shape.ball(0.024, (math.cos(a) * 0.46, math.sin(a) * 0.46, 0.012), "metal", srgb(CHROME), detail=8)
        shape.box((0.22, 0.02, 0.06), (0, -0.51, 2.1), "satin", srgb(CORAL), bevel=0.008)
        # Behind: a panel with the bass port, the plate with its two terminals and a handle.
        shape.box((0.94, 0.04, 1.88), (0, 0.475, 1.17), "satin", srgb(0x4A3F66), bevel=0.03)
        with shape.placed((0, 0.495, 1.5), (-math.pi / 2, 0, 0)):
            shape.ring(0.2, 0.035, (0, 0, 0), "satin", srgb(MUSTARD), detail=18, sides=5)
            shape.lathe([(0.19, 0.004), (0, 0.004)], (0, 0, 0), "satin", srgb(0x1E1A2C), detail=18)
        shape.box((0.42, 0.03, 0.26), (0, 0.5, 0.66), "satin", srgb(INK), bevel=0.02)
        for sx, colour in ((-0.1, CORAL), (0.1, TEAL)):
            shape.lathe([(0.045, 0), (0.04, 0.06), (0, 0.06)], (sx, 0.51, 0.66), "satin", srgb(colour), turn=(-math.pi / 2, 0, 0), detail=8)
        shape.tube([(-0.2, 0.49, 1.95), (-0.17, 0.56, 1.95), (0.17, 0.56, 1.95), (0.2, 0.49, 1.95)], 0.025, "metal", srgb(CHROME), detail=6)
    shape.tube([(x + 0.3, y + 0.45, 0.5), (x + 0.6, y + 0.6, 0.06), (-WIDTH / 2 - 0.15, y + 0.7, 0.05), (-WIDTH / 2, y + 0.75, 0.4)], 0.028, "satin", srgb(INK), detail=6, steps=5)


def _outside(shape, collection, frame):
    """The leaning record, planters, a box of records and a mat."""
    with shape.placed((2.88, -1.62, 0.6), (1.25, 0, 0.16)):
        records.record(shape, 0.6, detail=32)
    crate = storage.crate()
    for z, turn in ((-0.02, 0.12), (0.48, -0.2)):
        copy_of(crate, collection, frame @ transform((3.3, -1.08, z), (0, 0, turn)))
    records.crate_of_records(shape, (-0.75, -2.12, -0.06), 0.08)
    potted.planter(shape, collection, frame, (-1.92, -2.0, -0.1), 0.8, shape.random)
    potted.planter(shape, collection, frame, (0.55, -1.98, -0.09), 0.62, shape.random)
    for k in range(4):
        shape.box((1.0, 0.11, 0.03), (DOOR_X, -2.14 - k * 0.11, -0.025), "fabric", shape.vary(MUSTARD if k % 2 else CORAL, 0.06), bevel=0.008)


def build(collection):
    """Adds the shop at its place. Returns its lamps as (point, watts at night, colour, watts by day)."""
    turn = layout.PLACES[NAME]["turn"]
    base = layout.placed(NAME)
    frame = transform(base, (0, 0, turn))
    shape = Shape(NAME, seed=160)
    _walls(shape)
    plinth(shape, WIDTH, DEPTH, (DOOR_X - 0.55, DOOR_X + 0.55), rounds=1)
    _timber(shape)
    _roof(shape)
    _record_stand(shape)
    _roof_lamps(shape)
    _window_display(shape, collection, frame)
    door(shape, (DOOR_X, FRONT, 0.02), 1.0, 2.0, 0x8A5A3C, frame=FRAME)
    wall_lantern(shape, (DOOR_X, FRONT - 0.03, 2.66))
    _speaker(shape)
    _outside(shape, collection, frame)
    shape.finish(collection, at=base, turn=(0, 0, turn))

    back, behind = Shape("record-shop-back", seed=162), ((0, -FRONT, 0), (0, 0, math.pi))
    with back.placed(*behind):
        _back(back, collection, frame @ transform(*behind))
    round_window(back, (WIDTH / 2 + 0.02, 0.1, 1.85), 0.5, WHITE, math.pi / 2)
    round_window(back, (-WIDTH / 2 - 0.02, 0.6, 1.85), 0.5, WHITE, -math.pi / 2)
    back.finish(collection, at=base, turn=(0, 0, turn))

    disc = Shape("shop-record", seed=161)
    records.record(disc, RADIUS, detail=48, both=True)
    body = disc.finish(collection, at=layout.placed(NAME, *RECORD), turn=(TILT, 0, turn))
    keep_turning(body, "spin", axis=(0, 0, 1), speed=1.2, excited=3)

    warm = (1.0, 0.62, 0.3)
    face = Vector((0, -math.sin(TILT), math.cos(TILT)))
    return [
        (frame @ Vector((-1.25, FRONT + 0.34, 2.45)), 7, warm, 7),
        (frame @ Vector((0.25, FRONT + 0.34, 2.45)), 7, warm, 7),
        (frame @ Vector((DOOR_X, FRONT - 0.6, 2.4)), 14, warm, 0),
        (frame @ transform(*behind) @ Vector((STAGE_DOOR - 0.85, -0.45, 1.75)), 12, warm, 0),
        (frame @ (RECORD + face * 2.0), 46, (1.0, 0.82, 0.64), 0),
    ]
