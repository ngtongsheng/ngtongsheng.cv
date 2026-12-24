"""The street lamp beside the road: iron post, curled arm and a hanging lantern."""

from buildings.cafe import lantern
from kit.palette import INK, STONE
from kit.shaping import Shape, srgb

HEIGHT = 3.35
GLASS = (-0.52, 0.0, 2.72)


def street_lamp():
    shape = Shape("street-lamp", seed=81)
    iron = srgb(INK)
    shape.box((0.5, 0.5, 0.16), (0, 0, 0.04), "stone", shape.vary(STONE), bevel=0.05, rounds=2, wobble=0.02)
    shape.lathe(
        [(0, 0.1), (0.16, 0.1), (0.17, 0.16), (0.11, 0.24), (0.085, 0.42), (0.1, 0.47), (0.06, 0.53), (0.048, 1.9), (0.07, 1.95), (0.045, 2.0), (0.036, HEIGHT - 0.1), (0.06, HEIGHT - 0.06), (0.05, HEIGHT), (0.012, HEIGHT + 0.12), (0, HEIGHT + 0.12)],
        (0, 0, 0), "satin", iron, detail=14,
    )  # fmt: skip
    shape.tube(
        [(0, 0, 2.72), (-0.16, 0, 3.02), (-0.4, 0, 3.17), (-0.6, 0, 3.1), (-0.56, 0, 2.99), (-0.5, 0, 3.03)],
        [0.026, 0.024, 0.022, 0.02, 0.016, 0.01],
        "satin",
        iron,
        detail=8,
        steps=6,
    )
    shape.tube([(-0.52, 0, 3.12), (-0.52, 0, 2.99)], 0.01, "satin", iron, detail=5)
    lantern(shape, GLASS, 1.15)
    return shape
