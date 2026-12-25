"""What stands and hangs behind the houses. Everything leans on a wall that faces -Y at y 0."""

import math

from mathutils import Vector

from kit.palette import CHROME, CORAL, DARK_WOOD, IRON, MUSTARD, TIMBER, WOOD
from kit.shaping import srgb


def ladder(shape, foot, top, width=0.5):
    foot, top, aside = Vector(foot), Vector(top), Vector((width / 2, 0, 0))
    for side in (-1, 1):
        shape.tube([foot + aside * side, top + aside * side * 0.84], 0.036, "wood", shape.vary(TIMBER, 0.08), detail=6)
    count = round((top - foot).length / 0.31)
    for k in range(1, count):
        t = k / count
        middle, reach = foot.lerp(top, t), aside * (1 - 0.16 * t)
        shape.tube([middle - reach, middle + reach], 0.024, "wood", shape.vary(WOOD, 0.1), detail=5)


def milk_churn(shape, at, size=1.0):
    with shape.placed(at, scale=size):
        profile = [(0, 0), (0.15, 0), (0.16, 0.04), (0.16, 0.36), (0.09, 0.48), (0.09, 0.54), (0.12, 0.56), (0.12, 0.6), (0, 0.62)]
        shape.lathe(profile, (0, 0, 0), "metal", srgb(CHROME), detail=11)
        shape.ring(0.163, 0.012, (0, 0, 0.32), "metal", srgb(IRON), detail=14, sides=4)
        for side in (-1, 1):
            shape.tube([(side * 0.09, 0, 0.5), (side * 0.19, 0, 0.47), (side * 0.155, 0, 0.36)], 0.012, "metal", srgb(IRON), detail=5, steps=2)


def produce_box(shape, at, colours, turn=0.0):
    """A low box of round fruit or vegetables."""
    with shape.placed(at, (0, 0, turn)):
        shape.box((0.56, 0.36, 0.1), (0, 0, 0.06), "wood", srgb(DARK_WOOD), bevel=0.01)
        for y in (-0.19, 0.19):
            for z in (0.06, 0.18):
                shape.box((0.62, 0.03, 0.1), (0, y, z), "wood", shape.vary(WOOD, 0.14), bevel=0.01)
        for x in (-0.3, 0.3):
            shape.box((0.03, 0.36, 0.22), (x, 0, 0.12), "wood", shape.vary(TIMBER, 0.12), bevel=0.01)
        for k in range(6):
            spot = (-0.18 + k % 3 * 0.18, -0.085 + k // 3 * 0.17, 0.18 + shape.jitter(0.02))
            shape.ball(0.095 + shape.jitter(0.008), spot, "satin", shape.vary(colours[k % len(colours)], 0.1), detail=8)


def chopping_block(shape, at):
    """A stump with an axe in it."""
    with shape.placed(at):
        shape.lathe([(0.25, -0.05), (0.22, 0.08), (0.21, 0.4)], (0, 0, 0), "wood", shape.vary(0x6B4636, 0.08), detail=11, wobble=0.02)
        shape.lathe([(0.21, 0.4), (0.13, 0.405), (0, 0.405)], (0, 0, 0), "wood", srgb(0xE2B47C), detail=11)
        shape.ring(0.12, 0.008, (0, 0, 0.406), "wood", srgb(0xB9854F), detail=11, sides=3)
        with shape.placed((0.03, -0.02, 0.43), (0, -0.6, 0.5)):
            shape.box((0.2, 0.045, 0.12), (0.02, 0, 0.02), "satin", srgb(0xAEB6C6), bevel=0.012)
            shape.tube([(0.07, 0, 0.0), (0.07, 0, 0.55)], [0.022, 0.028], "wood", srgb(CORAL), detail=6)


def star_chart(shape, width, height):
    """The Plough and a few stars around it, on a panel with a round head. Its foot is at the origin."""
    x, z = width / 2, height / 2
    plough = [(-0.72, 0.42), (-0.42, 0.5), (-0.16, 0.34), (0.1, 0.2), (0.16, -0.12), (0.6, -0.12), (0.62, 0.24)]
    points = [Vector((u * x, -0.05, z + v * z * 0.8)) for u, v in plough]
    for a, b in [*zip(points, points[1:]), (points[6], points[3])]:
        shape.tube([a, b], 0.009, "satin", srgb(0xBFE3DF), detail=4)
    single = [(-0.5, -0.5), (0.05, -0.75), (0.55, -0.6), (-0.15, 0.95), (0.42, 0.75), (-0.7, -0.05)]
    for k, spot in enumerate([*points, *(Vector((u * x, -0.05, z + v * z * 0.8)) for u, v in single)]):
        shape.lathe([(0.055 if k < 7 else 0.034, 0), (0, 0.022)], tuple(spot), "glow-room", srgb(MUSTARD), turn=(math.pi / 2, 0, 0), detail=5)
