"""The pond's ducks: round white toys with mustard bills. They face -Y; the origin is at the water line."""

from characters.blade import blade
from kit.palette import INK, MUSTARD
from kit.shaping import Shape, mix, smoothstep, srgb

WHITE, SHADED = srgb(0xFFF6EC), srgb(0xEFE0CC)


def _down(v):
    return mix(SHADED, WHITE, smoothstep(0.0, 0.14, v.z))


def _duck():
    shape = Shape("duck", 501)
    front = shape.sculpt(
        [
            ("ball", (0, 0.035, 0.068), (0.148, 0.2, 0.11)),
            ("ball", (0, -0.055, 0.085), (0.125, 0.125, 0.108)),
            ("limb", (0, 0.15, 0.1), (0, 0.262, 0.205), 0.07, 0.012),
            ("limb", (0, -0.092, 0.13), (0, -0.118, 0.255), 0.07, 0.062),
            ("ball", (0, -0.13, 0.305), (0.108, 0.103, 0.099)),
        ],
        "satin", _down, voxel=0.011, smooth=5, triangles=1500,
    )  # fmt: skip
    # Folded wings, their tips lifted a little off the back.
    for side in (-1, 1):
        blade(
            shape,
            [(-0.095, 0.02), (-0.06, -0.045), (0.02, -0.055), (0.09, -0.025), (0.15, 0.04), (0.05, 0.05), (-0.05, 0.06)],
            0.022, "satin", lambda p, r: mix(WHITE, SHADED, smoothstep(0.55, 1.0, r)), across=0, steps=3,
            at=(side * 0.142, 0.055, 0.1), turn=(0, side * -0.28, 0),
        )  # fmt: skip
    # The bill is flat and wide, with a darker lower half.
    shape.ball((0.05, 0.058, 0.02), (0, -0.238, 0.29), "satin", srgb(MUSTARD), turn=(0.12, 0, 0), detail=16)
    shape.ball((0.036, 0.042, 0.013), (0, -0.224, 0.27), "satin", srgb(0xE08A3A), turn=(0.06, 0, 0), detail=12)
    for side in (-1, 1):
        shape.ball((0.019, 0.011, 0.025), front(side * 0.053, 0.334, -0.002), "gloss", srgb(INK), detail=12)
        shape.ball(0.0062, front(side * 0.053 + 0.006, 0.345, 0.01), "gloss", (1, 1, 1), detail=6)
        shape.ball((0.02, 0.006, 0.011), front(side * 0.074, 0.3, 0.0), "satin", srgb(0xF4A4B8), detail=10)
    # One curl on the crown.
    shape.tube(
        [(0, -0.12, 0.395), (0, -0.112, 0.428), (0, -0.088, 0.436)], [0.014, 0.009, 0.003], "satin", WHITE,
        detail=6, steps=3,
    )  # fmt: skip
    return shape


def parts():
    return {"duck": _duck()}
