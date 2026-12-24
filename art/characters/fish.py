"""The fish that leaps out of the pond: chubby, orange and pleased with itself. It faces -Y; the origin is its middle."""

from characters.blade import blade
from kit.palette import INK
from kit.shaping import Shape, mix, smoothstep, srgb

ORANGE, DEEP, BELLY = srgb(0xF08A3C), srgb(0xD8602C), srgb(0xFFE9C8)


def _scales(v):
    back = mix(ORANGE, DEEP, smoothstep(0.035, 0.11, v.z))
    return mix(BELLY, back, smoothstep(-0.07, -0.02, v.z + 0.12 * v.y))


def _fin(p, ring):
    return mix(DEEP, srgb(0xF6B45A), smoothstep(0.55, 1.0, ring))


def _fish():
    shape = Shape("fish", 511)
    front = shape.sculpt(
        [
            ("ball", (0, -0.03, 0), (0.095, 0.165, 0.118)),
            ("limb", (0, 0.04, 0), (0, 0.2, 0.004), 0.082, 0.028),
        ],
        "gloss", _scales, voxel=0.01, smooth=5, triangles=950,
    )  # fmt: skip
    # Forked tail, a crest on the back and two little side fins.
    tail = [(0.17, 0.0), (0.24, 0.055), (0.335, 0.11), (0.315, 0.03), (0.285, 0.0), (0.315, -0.03), (0.335, -0.105),
            (0.24, -0.052)]  # fmt: skip
    blade(shape, tail, 0.012, "gloss", _fin, across=0)
    crest = [(-0.085, 0.092), (-0.03, 0.172), (0.055, 0.185), (0.105, 0.13), (0.1, 0.07), (0.0, 0.098)]
    blade(shape, crest, 0.008, "gloss", _fin, across=0)
    for side in (-1, 1):
        blade(
            shape, [(0.0, -0.01), (0.045, -0.026), (0.092, 0.008), (0.078, 0.048), (0.03, 0.028)], 0.006, "gloss", _fin,
            steps=2, at=(side * 0.082, -0.03, -0.045), turn=(0, side * 0.5, 0 if side > 0 else 3.14159),
        )  # fmt: skip
        shape.ball((0.014, 0.036, 0.038), (side * 0.074, -0.112, 0.03), "gloss", (0.93, 0.9, 0.86), turn=(0, 0, side * -0.45), detail=12)
        shape.ball((0.01, 0.022, 0.024), (side * 0.085, -0.12, 0.031), "gloss", srgb(INK), turn=(0, 0, side * -0.45), detail=10)
        shape.ball(0.0062, (side * 0.094, -0.128, 0.042), "gloss", (1, 1, 1), detail=6)
        shape.ball((0.008, 0.022, 0.012), (side * 0.077, -0.14, -0.018), "satin", srgb(0xE8647A), turn=(0, 0, side * -0.5), detail=8)
    shape.ring(0.022, 0.009, front(0, -0.014, -0.002), "satin", srgb(0xE8647A), turn=(1.5708, 0, 0), detail=12, sides=6)
    return shape


def parts():
    return {"fish": _fish()}
