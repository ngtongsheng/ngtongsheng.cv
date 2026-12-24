"""Heads, hair and the seated villager of the cafe corner, round and big-headed. People face -Y."""

import math

from kit.palette import INK, SKIN
from kit.shaping import Shape, mix, smoothstep, srgb

BLUSH = srgb(0xE88A78)


def head(shape, skin=SKIN, triangles=3000):
    """A face around the origin, about 0.54 tall. Returns the function that finds points on its front."""
    base = srgb(skin)

    def flush(v):
        near = min(math.dist(v, (side * 0.155, -0.21, -0.075)) for side in (-1, 1))
        nose = math.dist(v, (0, -0.3, -0.03))
        return mix(base, BLUSH, 0.62 * (1 - smoothstep(0.02, 0.085, near)) + 0.3 * (1 - smoothstep(0.02, 0.07, nose)))

    front = shape.sculpt(
        [
            ("ball", (0, 0, 0.02), (0.262, 0.25, 0.25)),
            ("ball", (0, -0.03, -0.085), (0.235, 0.21, 0.165)),
            ("ball", (0.262, 0.01, -0.02), (0.035, 0.05, 0.062)),
            ("ball", (-0.262, 0.01, -0.02), (0.035, 0.05, 0.062)),
            ("ball", (0, -0.262, -0.04), (0.034, 0.034, 0.03)),
        ],
        "skin", flush, voxel=0.013, smooth=5, triangles=triangles,
    )  # fmt: skip
    for side in (-1, 1):
        shape.ball(
            (0.03, 0.014, 0.043),
            front(side * 0.098, 0.012, -0.004),
            "gloss",
            srgb(INK),
            turn=(0, 0, side * 0.3),
            detail=14,
        )
        shape.ball(0.0095, front(side * 0.098 + 0.01, 0.03, 0.012), "gloss", (1, 1, 1), detail=8)
        brow = [front(side * x, z, 0.004) for x, z in ((0.062, 0.088), (0.1, 0.1), (0.14, 0.085))]
        shape.tube(brow, [0.007, 0.01, 0.006], "satin", srgb(0x6B3A2A), detail=6, steps=4)
    smile = [
        front(x, z, 0.001) for x, z in ((-0.05, -0.108), (-0.026, -0.127), (0, -0.133), (0.026, -0.127), (0.05, -0.108))
    ]
    shape.tube(smile, [0.004, 0.007, 0.008, 0.007, 0.004], "satin", srgb(0x8A3B36), detail=6, steps=4)
    return front


HAIR = {
    "bun": [
        ("ball", (0, 0.055, 0.075), (0.298, 0.275, 0.262)),
        ("ball", (0, 0.1, -0.06), (0.275, 0.2, 0.2)),
        ("limb", (0.02, -0.165, 0.235), (-0.17, -0.19, 0.125), 0.075, 0.045),
        ("limb", (0.05, -0.165, 0.235), (0.2, -0.15, 0.115), 0.075, 0.042),
        ("limb", (-0.255, -0.06, 0.1), (-0.262, -0.075, -0.1), 0.055, 0.03),
        ("limb", (0.255, -0.06, 0.1), (0.262, -0.075, -0.1), 0.055, 0.03),
        ("ball", (0.02, 0.16, 0.36), (0.125, 0.12, 0.115)),
    ],
    # Cropped at the neck, swept to one side with a tuft that never lies flat.
    "short": [
        ("ball", (0, 0.055, 0.085), (0.292, 0.268, 0.25)),
        ("ball", (0, 0.11, -0.02), (0.262, 0.18, 0.175)),
        ("limb", (0.13, -0.15, 0.25), (-0.06, -0.215, 0.185), 0.085, 0.06),
        ("limb", (0.02, -0.17, 0.25), (-0.19, -0.165, 0.15), 0.085, 0.045),
        ("limb", (0.15, -0.14, 0.24), (0.235, -0.13, 0.125), 0.075, 0.035),
        ("limb", (-0.255, -0.03, 0.08), (-0.262, -0.055, -0.03), 0.045, 0.026),
        ("limb", (0.255, -0.03, 0.08), (0.262, -0.055, -0.03), 0.045, 0.026),
        ("limb", (0.03, 0.02, 0.28), (-0.055, -0.03, 0.375), 0.08, 0.022),
        ("limb", (0.07, 0.07, 0.28), (0.07, 0.035, 0.362), 0.075, 0.022),
    ],
    # Down to the chin, with a straight fringe.
    "bob": [
        ("ball", (0, 0.055, 0.075), (0.3, 0.272, 0.26)),
        ("ball", (0, 0.1, -0.09), (0.295, 0.2, 0.18)),
        ("limb", (0.24, 0.01, 0.08), (0.272, -0.03, -0.17), 0.085, 0.062),
        ("limb", (-0.24, 0.01, 0.08), (-0.272, -0.03, -0.17), 0.085, 0.062),
        ("limb", (0.2, 0.1, -0.2), (-0.2, 0.1, -0.2), 0.09, 0.09),
        ("limb", (0.0, -0.15, 0.25), (0.0, -0.225, 0.16), 0.075, 0.05),
        ("limb", (0.08, -0.15, 0.24), (0.105, -0.205, 0.155), 0.075, 0.05),
        ("limb", (-0.08, -0.15, 0.24), (-0.105, -0.205, 0.155), 0.075, 0.05),
        ("limb", (0.15, -0.12, 0.22), (0.2, -0.155, 0.14), 0.075, 0.048),
        ("limb", (-0.15, -0.12, 0.22), (-0.2, -0.155, 0.14), 0.075, 0.048),
    ],
}


def hair(shape, style, dark, light, triangles):
    """Hair for the head at the same origin, streaked between two linear colours."""

    def strands(v):
        a = math.atan2(v.x, -v.y + 0.02)
        return mix(dark, light, 0.35 * (0.5 + 0.5 * math.sin(a * 16 + v.z * 9)) * smoothstep(-0.2, 0.25, v.z))

    shape.sculpt(HAIR[style], "fur", strands, voxel=0.016, smooth=5, triangles=triangles)


def seated_villager(name, seed, shirt, hair_colour, seat):
    """Sits on a stool of height `seat` at the origin, both hands around a cup in front."""
    shape = Shape(name, seed)
    with shape.placed((0, 0, seat - 0.46)):
        cloth, trousers = srgb(shirt), srgb(0x4B4468)

        def knit(v):
            band = 0.5 + 0.5 * math.sin(v.z * 95)
            return mix(cloth, srgb(0xFFF5E6), 0.75 if abs(v.y + 0.0) < 9 and band > 0.72 and 0.55 < v.z < 0.93 else 0.0)

        shape.sculpt(
            [
                ("ball", (0, 0.02, 0.6), (0.2, 0.17, 0.16)),
                ("limb", (0, 0.02, 0.62), (0, -0.01, 0.92), 0.185, 0.115),
                ("limb", (0.13, -0.01, 0.92), (0.26, -0.12, 0.74), 0.068, 0.062),
                ("limb", (-0.13, -0.01, 0.92), (-0.26, -0.12, 0.74), 0.068, 0.062),
                ("limb", (0.26, -0.12, 0.74), (0.095, -0.36, 0.8), 0.062, 0.05),
                ("limb", (-0.26, -0.12, 0.74), (-0.095, -0.36, 0.8), 0.062, 0.05),
            ],
            "fabric", knit, voxel=0.014, smooth=6, triangles=4800,
        )  # fmt: skip
        shape.sculpt(
            [
                ("ball", (0, 0.03, 0.53), (0.19, 0.17, 0.09)),
                ("limb", (0.09, 0.0, 0.54), (0.12, -0.34, 0.53), 0.09, 0.075),
                ("limb", (-0.09, 0.0, 0.54), (-0.12, -0.34, 0.53), 0.09, 0.075),
                ("limb", (0.12, -0.34, 0.53), (0.12, -0.3, 0.12), 0.075, 0.06),
                ("limb", (-0.12, -0.34, 0.53), (-0.12, -0.38, 0.12), 0.075, 0.06),
            ],
            "fabric", trousers, voxel=0.016, smooth=6, triangles=2000,
        )  # fmt: skip
        for x, y in ((0.12, -0.34), (-0.12, -0.42)):
            shape.sculpt(
                [("ball", (x, y, 0.055), (0.066, 0.115, 0.055)), ("ball", (x, y + 0.05, 0.09), (0.056, 0.06, 0.055))],
                "satin",
                srgb(0xD9604C),
                voxel=0.014,
                triangles=500,
            )
        for side in (-1, 1):
            shape.ball((0.045, 0.05, 0.05), (side * 0.072, -0.39, 0.815), "skin", srgb(SKIN), detail=14)
        shape.tube([(0, -0.01, 0.94), (0, -0.015, 1.04)], 0.075, "skin", srgb(SKIN), detail=12)
        shape.ring(0.095, 0.032, (0, -0.012, 0.975), "fabric", srgb(0xFFF5E6), detail=20, sides=8)
        with shape.placed((0, -0.03, 1.22), (0.1, 0.05, 0.12)):
            head(shape)
            hair(shape, "bun", srgb(hair_colour), srgb(0xE08A50), 2600)
    return shape
