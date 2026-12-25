"""Vinyl records and their sleeves: the giant one on the record shop's roof, the small ones around the shop."""

import functools
import math

from kit.palette import CHROME, CORAL, CREAM, DARK_WOOD, MUSTARD, PLUM, TIMBER, VINYL, WHITE
from kit.shaping import Shape, source, srgb

GROOVE, GROOVE_FAINT = 0x5A5070, 0x3A3350
SLEEVE_COLOURS = (CORAL, MUSTARD, PLUM, WHITE)


def _groove(shape, radius, width, lift, colour, detail):
    shape.lathe(
        [(radius + width, lift + 0.005), (radius - width, lift + 0.005)],
        (0, 0, 0),
        "satin",
        srgb(colour),
        detail=detail,
    )


def _face(shape, radius, thick, detail, grooves):
    """What the upper side of a record shows: grooves, label and the two marks on it."""
    top = thick / 2
    for share, colour in grooves:
        _groove(shape, radius * share, radius * 0.008, top - 0.002, colour, detail)
    label = radius * 0.34
    shape.lathe([(0, 0), (label, 0), (label, 0.022), (label * 0.95, 0.03), (0, 0.03)], (0, 0, top), "satin", srgb(CORAL), detail=detail)
    face = top + 0.031
    shape.lathe([(label * 0.62, 0), (label * 0.62, 0.006), (label * 0.54, 0.006), (label * 0.54, 0)], (0, 0, face), "satin", srgb(CREAM), detail=detail)
    shape.box((radius * 0.15, radius * 0.07, 0.012), (0, label * 0.78, face), "satin", srgb(CREAM), bevel=0.006)
    shape.box((radius * 0.2, radius * 0.035, 0.012), (0, -label * 0.76, face), "satin", srgb(CREAM), bevel=0.005)
    shape.box((radius * 0.035, radius * 0.11, 0.012), (label * 0.76, 0, face), "satin", srgb(MUSTARD), bevel=0.005)
    shape.lathe([(radius * 0.035, 0), (radius * 0.035, 0.03), (radius * 0.018, 0.045), (0, 0.045)], (0, 0, face), "satin", srgb(CHROME), detail=16)


def record(shape, radius, detail=64, both=False):
    """A record lying flat round the origin, its face up. The label carries two marks, so a turn can be seen. With `both` it has
    a label and a few grooves below too."""
    thick = radius * 0.07
    top = thick / 2
    shape.lathe(
        [(0, -top), (radius * 0.975, -top), (radius, -top * 0.45), (radius, top * 0.45), (radius * 0.975, top), (0, top)],
        (0, 0, 0),
        "satin",
        srgb(VINYL),
        detail=detail,
    )
    _face(shape, radius, thick, detail, ((0.43, GROOVE_FAINT), (0.5, GROOVE), (0.59, GROOVE_FAINT), (0.68, GROOVE), (0.77, GROOVE_FAINT), (0.86, GROOVE), (0.94, GROOVE_FAINT)))
    if both:
        with shape.placed(turn=(math.pi, 0, 0)):
            _face(shape, radius, thick, detail // 2, ((0.55, GROOVE), (0.8, GROOVE)))


def _art(shape, size, kind):
    """A simple picture on a sleeve that faces -Y: a sun, stripes, a ring or a hill."""
    front = -0.024
    if kind == 0:
        shape.lathe([(0, 0), (size * 0.24, 0), (size * 0.24, 0.008), (0, 0.008)], (0, front + 0.004, size * 0.06), "satin", srgb(CREAM), turn=(math.pi / 2, 0, 0), detail=24)
        for k in range(3):
            shape.box((size * 0.62, 0.008, size * 0.035), (0, front, -size * (0.2 + k * 0.085)), "satin", srgb(CREAM), bevel=0.003)
    elif kind == 1:
        for k, colour in enumerate((CORAL, PLUM, CORAL)):
            shape.box((size * 0.78, 0.008, size * 0.09), (0, front, size * (0.2 - k * 0.2)), "satin", srgb(colour), turn=(0, -0.45, 0), bevel=0.003)
    elif kind == 2:
        shape.ring(size * 0.22, size * 0.045, (0, front, 0), "satin", srgb(MUSTARD), turn=(math.pi / 2, 0, 0), detail=24, sides=6)
        shape.ball((size * 0.08, 0.012, size * 0.08), (0, front, 0), "satin", srgb(CREAM), detail=12)
    else:
        shape.add(
            [(-size * 0.4, front, -size * 0.34), (size * 0.4, front, -size * 0.34), (size * 0.08, front, size * 0.14)],
            [[0, 1, 2]], "satin", srgb(0x3FBFB2),
        )  # fmt: skip
        shape.add(
            [(-size * 0.4, front - 0.003, -size * 0.34), (size * 0.05, front - 0.003, -size * 0.34), (-size * 0.2, front - 0.003, size * 0.02)],
            [[0, 1, 2]], "satin", srgb(0x2F8C86),
        )  # fmt: skip
        shape.ball((size * 0.11, 0.01, size * 0.11), (-size * 0.22, front, size * 0.22), "satin", srgb(CORAL), detail=12)


def sleeve(shape, at, size, kind, turn=(0, 0, 0), peek=True):
    """A record sleeve that faces -Y, standing on `at`, with its record looking out of the right side."""
    with shape.placed(at, turn):
        with shape.placed((0, 0, size / 2)):
            if peek:
                with shape.placed((size * 0.22, 0.012, 0), (math.pi / 2, 0, 0)):
                    shape.lathe([(0, -0.006), (size * 0.44, -0.006), (size * 0.44, 0.006), (0, 0.006)], (0, 0, 0), "satin", srgb(VINYL), detail=28)
                    shape.ring(size * 0.3, 0.004, (0, 0, 0.006), "satin", srgb(GROOVE), detail=28, sides=4)
            shape.box((size, 0.04, size), (0, 0, 0), "satin", srgb(SLEEVE_COLOURS[kind]), bevel=0.012)
            _art(shape, size, kind)


def poster(shape, at, size, kind, turn=0.0):
    """A sleeve's picture as a poster on a wall that faces -Y. `at` is its middle."""
    with shape.placed(at, (0, turn, 0)):
        shape.box((size, 0.02, size * 1.26), (0, -0.012, 0), "satin", srgb(SLEEVE_COLOURS[kind]), bevel=0.006)
        with shape.placed((0, 0, size * 0.1)):
            _art(shape, size, kind)
        for k in range(2):
            shape.box((size * (0.6 - k * 0.2), 0.008, size * 0.045), (0, -0.024, -size * (0.45 + k * 0.09)), "satin", srgb(PLUM if kind != 2 else CREAM), bevel=0.003)


def crate_of_records(shape, at, turn=0.0):
    """A low wooden box with sleeves leaning in it, for the pavement."""
    with shape.placed(at, (0, 0, turn)):
        for y in (-0.24, 0.24):
            for z in (0.09, 0.24):
                shape.box((0.78, 0.035, 0.11), (0, y, z), "wood", shape.vary(TIMBER, 0.14), bevel=0.012)
        for x in (-0.39, 0.39):
            shape.box((0.05, 0.52, 0.32), (x, 0, 0.17), "wood", shape.vary(DARK_WOOD, 0.1), bevel=0.012)
        shape.box((0.76, 0.48, 0.03), (0, 0, 0.04), "wood", srgb(DARK_WOOD), bevel=0.006)
        for i in range(8):
            y = 0.19 - i * 0.055
            lean = -0.2 + shape.jitter(0.06)
            shape.box(
                (0.62, 0.022, 0.46),
                (shape.jitter(0.025), y, 0.29 + shape.jitter(0.015)),
                "satin",
                shape.vary(SLEEVE_COLOURS[(i + 1) % 4], 0.08),
                turn=(lean, 0, 0),
                bevel=0.006,
            )
        shape.lathe([(0, 0), (0.1, 0), (0.1, 0.006), (0, 0.006)], (0.0, -0.215, 0.36), "satin", srgb(CREAM), turn=(math.pi / 2 - 0.2, 0, 0), detail=16)


@functools.cache
def spine(kind):
    """The back of one record on a shelf. Seen only through the window, so it is a repeat."""
    shape = Shape(f"record-spine-{kind}", seed=160 + kind)
    shape.box((0.045, 0.24, 0.3), (0, 0, 0.15), "satin", srgb((CORAL, MUSTARD, PLUM, CREAM)[kind]), bevel=0.01)
    shape.box((0.048, 0.012, 0.05), (0, -0.118, 0.22), "satin", srgb((CREAM, PLUM, CREAM, CORAL)[kind]), bevel=0.004)
    return source(shape)
