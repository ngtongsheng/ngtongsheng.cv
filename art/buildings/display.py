"""What stands on the sill inside each front window: cakes and bread on the left, coffee things on the right."""

import math

from kit.palette import COFFEE, CORAL, MUSTARD, TEAL, WHITE, WOOD
from kit.shaping import TAU, Shape, srgb

SHELF_TOP = 0.9
CRUST, GLAZE = 0xD9924A, 0xF4A4B8


def _stand(shape, x, y, height, radius):
    """A white cake stand. Returns the height of its plate."""
    shape.lathe(
        [(0, 0), (0.07, 0), (0.02, 0.03), (0.02, height - 0.02), (radius, height), (radius, height + 0.015), (0, height + 0.015)],
        (x, y, SHELF_TOP),
        "ceramic",
        srgb(WHITE),
        detail=20,
    )  # fmt: skip
    return SHELF_TOP + height + 0.015


def _cake(shape, x, y):
    top = _stand(shape, x, y, 0.13, 0.19)
    for low, tall, radius, colour in ((0, 0.075, 0.14, COFFEE), (0.075, 0.03, 0.143, 0xFFF0D8), (0.105, 0.06, 0.14, GLAZE)):
        shape.lathe(
            [(0, 0), (radius, 0), (radius, tall * 0.8), (radius - 0.015, tall), (0, tall)],
            (x, y, top + low),
            "satin",
            srgb(colour),
            detail=20,
        )
    for k in range(7):
        a = k / 7 * TAU
        shape.ball(0.022, (x + math.cos(a) * 0.1, y + math.sin(a) * 0.1, top + 0.178), "gloss", srgb(0xC8323A), detail=8)


def _buns(shape, x, y):
    top = _stand(shape, x, y, 0.05, 0.2)
    for dx, dy, dz in ((-0.09, -0.06, 0), (0.09, -0.06, 0), (0, 0.08, 0), (0, -0.01, 0.075)):
        shape.ball(
            (0.085, 0.07, 0.055), (x + dx, y + dy, top + 0.04 + dz), "satin", shape.vary(CRUST, 0.12), detail=12, wobble=0.01
        )


def _jar(shape, x, y, tall, filling, lid):
    shape.lathe(
        [(0, 0), (0.075, 0), (0.085, 0.02), (0.085, tall - 0.03), (0.07, tall), (0, tall)],
        (x, y, SHELF_TOP),
        "gloss",
        srgb(filling),
        detail=16,
    )
    shape.lathe(
        [(0.08, 0), (0.08, 0.035), (0.02, 0.045), (0.02, 0.07), (0, 0.075)],
        (x, y, SHELF_TOP + tall),
        "satin",
        srgb(lid),
        detail=16,
    )


def _cups(shape, x, y, colours):
    for k, colour in enumerate(colours):
        shape.lathe(
            [(0, 0), (0.05, 0), (0.08, 0.075), (0.072, 0.075), (0.045, 0.012)],
            (x + shape.jitter(0.006), y, SHELF_TOP + k * 0.052),
            "ceramic",
            srgb(colour),
            detail=16,
        )


def build(windows, depth):
    """`windows` holds the openings of the front wall, `depth` is where the wall ends inside."""
    shape = Shape("cafe-window-display", seed=15)
    for left, right, _, _ in windows:
        shape.box(
            (right - left + 0.1, 0.42, 0.05),
            ((left + right) / 2, depth + 0.24, SHELF_TOP - 0.025),
            "wood",
            shape.vary(WOOD, 0.05),
            bevel=0.012,
        )
    y = depth + 0.2
    (left, *_), (right, *_) = windows
    _cake(shape, left + 0.32, y)
    _buns(shape, left + 0.74, y)
    _jar(shape, left + 1.07, y + 0.04, 0.24, MUSTARD, WOOD)
    _jar(shape, right + 0.18, y + 0.04, 0.27, COFFEE, TEAL)
    _cups(shape, right + 0.4, y, (WHITE, CORAL, WHITE, TEAL))
    _buns(shape, right + 0.72, y)
    _cups(shape, right + 1.05, y + 0.02, (TEAL, WHITE, MUSTARD))
    return shape
