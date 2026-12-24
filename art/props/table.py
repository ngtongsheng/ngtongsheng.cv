"""Outdoor table with two stools and the cup on it."""

import math

from kit.palette import COFFEE, CORAL, DARK_WOOD, TIMBER, WHITE
from kit.shaping import TAU, Shape, srgb

TOP = 0.74
SEAT = 0.46


def cup(shape, at, colour=WHITE):
    with shape.placed(at):
        shape.lathe(
            [(0, 0), (0.1, 0.0), (0.125, 0.018), (0.12, 0.022), (0.05, 0.012), (0, 0.012)],
            (0, 0, 0),
            "ceramic",
            srgb(colour),
            detail=20,
        )
        shape.lathe(
            [(0, 0.012), (0.04, 0.014), (0.062, 0.05), (0.07, 0.1), (0.064, 0.1), (0.056, 0.06)],
            (0, 0, 0),
            "ceramic",
            srgb(colour),
            detail=20,
        )
        shape.lathe([(0.062, 0.085), (0, 0.086)], (0, 0, 0), "gloss", srgb(COFFEE), detail=16)
        shape.ring(
            0.03, 0.009, (0.085, 0, 0.055), "ceramic", srgb(colour), turn=(math.pi / 2, 0, 0), detail=12, sides=6
        )


def _stool(shape, at, turn):
    with shape.placed(at, (0, 0, turn)):
        for k in range(4):
            a = (k + 0.5) / 4 * TAU
            shape.tube(
                [(math.cos(a) * 0.19, math.sin(a) * 0.19, 0), (math.cos(a) * 0.12, math.sin(a) * 0.12, SEAT - 0.06)],
                [0.02, 0.026],
                "wood",
                shape.vary(DARK_WOOD),
                detail=7,
            )
        shape.ring(0.165, 0.012, (0, 0, 0.17), "wood", srgb(TIMBER), detail=16, sides=6)
        shape.lathe(
            [(0, SEAT - 0.08), (0.19, SEAT - 0.08), (0.205, SEAT - 0.06), (0.205, SEAT - 0.04), (0, SEAT - 0.04)],
            (0, 0, 0),
            "wood",
            shape.vary(TIMBER),
            detail=20,
        )
        shape.lathe(
            [(0.19, SEAT - 0.04), (0.215, SEAT - 0.02), (0.21, SEAT + 0.01), (0.15, SEAT + 0.028), (0, SEAT + 0.022)],
            (0, 0, 0),
            "fabric",
            shape.vary(CORAL, 0.05),
            detail=22,
            wobble=0.008,
        )


def table_set(name, seed, colour, stools, cups):
    """`stools` are angles around the table; `cups` are (x, y) spots on the top."""
    shape = Shape(name, seed)
    shape.lathe(
        [
            (0, 0),
            (0.27, 0),
            (0.28, 0.03),
            (0.12, 0.07),
            (0.055, 0.13),
            (0.05, 0.3),
            (0.075, 0.38),
            (0.045, 0.46),
            (0.05, 0.62),
            (0.14, TOP - 0.05),
            (0, TOP - 0.05),
        ],
        (0, 0, 0),
        "wood",
        srgb(DARK_WOOD),
        detail=18,
    )
    shape.lathe(
        [(0, TOP - 0.05), (0.49, TOP - 0.05), (0.52, TOP - 0.035), (0.52, TOP - 0.012), (0.5, TOP), (0, TOP)],
        (0, 0, 0),
        "satin",
        srgb(colour),
        detail=40,
    )
    for angle in stools:
        _stool(shape, (math.cos(angle) * 0.82, math.sin(angle) * 0.82, 0), angle)
    for x, y in cups:
        cup(shape, (x, y, TOP))
    return shape
