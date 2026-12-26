"""The red vending machine with a lit front full of bottles and cans. It faces -Y."""

import functools

from mathutils import Vector

from kit.palette import CHROME, CREAM, INK, IRON, WHITE
from kit.shaping import Shape, copy_of, source, srgb, transform

RED, RED_DARK, CYAN = 0xE64F6A, 0xB83A55, 0x3F9A96
WIDTH, DEPTH, HEIGHT = 1.14, 0.84, 2.34
FRONT = -DEPTH / 2
DRINKS = (0xF0B64A, 0xEE6A55, 0xFFF5E6, 0x3FBFB2)


@functools.cache
def drink(kind):
    """A bottle or a can, repeated on the shelves."""
    shape = Shape(f"drink-{kind}", seed=180 + kind)
    colour, band = srgb(DRINKS[kind]), srgb((CREAM, WHITE, 0x6A4A8A, CREAM)[kind])
    if kind % 2:
        shape.lathe([(0, 0), (0.052, 0), (0.055, 0.02), (0.055, 0.13), (0.026, 0.18), (0.022, 0.23), (0, 0.23)], (0, 0, 0), "satin", colour, detail=12)
        shape.lathe([(0.028, 0.225), (0.028, 0.255), (0, 0.255)], (0, 0, 0), "satin", band, detail=10)
    else:
        shape.lathe([(0, 0), (0.05, 0), (0.06, 0.015), (0.06, 0.155), (0.048, 0.17), (0, 0.17)], (0, 0, 0), "satin", colour, detail=12)
    shape.lathe([(0.0615, 0.05), (0.0615, 0.11)], (0, 0, 0), "satin", band, detail=12)
    return source(shape)


def _back(shape):
    """What the machine hides from customers: a grille for the cooler, a plate with its number and the cable."""
    back = DEPTH / 2
    shape.box((0.84, 0.03, 0.72), (0, back, 0.62), "satin", srgb(INK), bevel=0.03, rounds=2)
    for k in range(6):
        shape.box((0.74, 0.03, 0.045), (0, back + 0.02, 0.36 + k * 0.105), "metal", srgb(CHROME), turn=(0.5, 0, 0), bevel=0.008)
    shape.box((0.84, 0.03, 0.62), (0, back, 1.48), "satin", srgb(RED_DARK), bevel=0.05, rounds=2)
    shape.box((0.42, 0.02, 0.2), (-0.12, back + 0.018, 1.58), "satin", srgb(CREAM), bevel=0.01)
    for z in (1.61, 1.55):
        shape.box((0.3, 0.012, 0.022), (-0.12, back + 0.03, z), "satin", srgb(CYAN), bevel=0.003)
    for x in (-0.36, 0.36):
        for z in (1.24, 1.72):
            shape.ball((0.025, 0.014, 0.025), (x, back + 0.017, z), "metal", srgb(CHROME), detail=6)
    shape.tube([(0.44, back - 0.02, 0.3), (0.46, back + 0.1, 0.2), (0.3, back + 0.2, 0.03), (-0.2, back + 0.16, 0.03), (-0.5, back + 0.26, 0.02)], 0.022, "satin", srgb(INK), detail=5, steps=3)


def vending_machine(shape, collection, frame, x=0.0):
    """Adds the machine to `shape`, which stands in `frame`, with its drinks as copies. Returns where its front glows."""
    with shape.placed((x, 0, 0)):
        for sx in (-1, 1):
            for sy in (-1, 1):
                shape.box((0.14, 0.14, 0.2), (sx * 0.45, sy * 0.3, -0.01), "metal", srgb(IRON), bevel=0.02)
        shape.box((WIDTH, DEPTH, HEIGHT - 0.1), (0, 0, HEIGHT / 2 + 0.05), "paint", srgb(RED), bevel=0.13, rounds=3, cuts=2)
        shape.box((WIDTH + 0.04, DEPTH + 0.04, 0.09), (0, 0, HEIGHT - 0.3), "satin", srgb(CREAM), bevel=0.035, rounds=2)
        _back(shape)
        # The lit name board on top.
        shape.box((0.8, 0.04, 0.17), (0, FRONT - 0.004, HEIGHT - 0.14), "glow-room", srgb(0xA08456), bevel=0.012)
        for k, colour in enumerate((CYAN, RED_DARK, CYAN, RED_DARK, CYAN)):
            shape.ball((0.035, 0.015, 0.035), (-0.26 + k * 0.13, FRONT - 0.03, HEIGHT - 0.14), "satin", srgb(colour), detail=10)
        # The window: a lit back, three shelves and a frame proud of them.
        left, right, low, high = -0.45, 0.2, 0.78, 1.9
        middle, wide = (left + right) / 2, right - left
        shape.box((wide, 0.02, high - low), (middle, FRONT - 0.002, (low + high) / 2), "glow-room", srgb(CYAN), bevel=0.004)
        for k in range(3):
            z = low + 0.02 + k * 0.37
            shape.box((wide, 0.17, 0.025), (middle, FRONT - 0.08, z), "metal", srgb(CHROME), bevel=0.006)
            for i in range(4):
                kind = (k + i) % 4
                at = (x + left + 0.09 + i * 0.156, FRONT - 0.085, z + 0.012)
                copy_of(drink(kind), collection, frame @ transform(at, (0, 0, shape.jitter(0.4))))
        for side_x in (left - 0.035, right + 0.035):
            shape.box((0.075, 0.2, high - low + 0.14), (side_x, FRONT - 0.075, (low + high) / 2), "satin", srgb(CREAM), bevel=0.028, rounds=2)
        for z in (low - 0.035, high + 0.035):
            shape.box((wide + 0.14, 0.2, 0.075), (middle, FRONT - 0.075, z), "satin", srgb(CREAM), bevel=0.028, rounds=2)
        # Coin slot, buttons, the flap where the drink drops and a little step under it.
        for k in range(4):
            shape.box((0.13, 0.04, 0.085), (0.39, FRONT - 0.01, 1.74 - k * 0.15), "satin", srgb(DRINKS[k]), bevel=0.018)
        shape.box((0.17, 0.035, 0.24), (0.39, FRONT - 0.006, 0.99), "metal", srgb(CHROME), bevel=0.02)
        shape.box((0.022, 0.02, 0.1), (0.39, FRONT - 0.03, 1.02), "satin", srgb(INK), bevel=0.004)
        shape.box((0.72, 0.05, 0.27), (-0.12, FRONT - 0.008, 0.46), "satin", srgb(RED_DARK), bevel=0.03, rounds=2)
        shape.box((0.6, 0.03, 0.17), (-0.12, FRONT - 0.035, 0.46), "satin", srgb(INK), bevel=0.02)
        shape.box((0.62, 0.02, 0.05), (-0.12, FRONT - 0.052, 0.55), "metal", srgb(CHROME), bevel=0.008)
    return frame @ Vector((x - 0.12, FRONT - 0.42, 1.35))
