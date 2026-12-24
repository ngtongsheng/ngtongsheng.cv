"""Crates and barrels, one mesh each, reused as copies."""

import functools
import math

from kit.palette import IRON
from kit.shaping import TAU, Shape, source, srgb


@functools.cache
def crate():
    """A half-metre plank crate, open slats, corner posts and a brace on each side."""
    shape = Shape("crate", seed=91)
    tone, size = 0xB07A4C, 0.5
    shape.box((size * 0.88,) * 3, (0, 0, size / 2), "wood", srgb(0x4A3020), bevel=0.01)
    post = 0.065
    for x in (-1, 1):
        for y in (-1, 1):
            shape.box(
                (post, post, size),
                (x * (size - post) / 2, y * (size - post) / 2, size / 2),
                "wood",
                shape.vary(tone, 0.12),
                bevel=0.012,
            )
    for side in range(4):
        with shape.placed((0, 0, 0), (0, 0, side * math.pi / 2)):
            for k in range(3):
                shape.box(
                    (size - 0.05, 0.026, 0.125),
                    (0, -size / 2 + 0.022, 0.09 + k * 0.16),
                    "wood",
                    shape.vary(tone, 0.16),
                    turn=(0, shape.jitter(0.02), 0),
                    bevel=0.008,
                )
            shape.box(
                (size * 1.1, 0.024, 0.06),
                (0, -size / 2 + 0.002, size / 2),
                "wood",
                shape.vary(tone, 0.12),
                turn=(0, 0.68 if side % 2 else -0.68, 0),
                bevel=0.008,
            )
    for k in range(4):
        shape.box(
            (size - 0.02, 0.115, 0.03),
            (0, -0.18 + k * 0.12, size),
            "wood",
            shape.vary(tone, 0.14),
            turn=(0, 0, shape.jitter(0.02)),
            bevel=0.008,
        )
    return source(shape)


@functools.cache
def barrel():
    """A bellied barrel of separate staves with three iron hoops."""
    shape = Shape("barrel", seed=92)
    radius, height, staves = 0.28, 0.72, 14
    profile = [(0.8, 0.0), (0.93, 0.2), (1.0, 0.5), (0.93, 0.8), (0.8, 1.0)]
    for k in range(staves):
        a0, a1 = (k + 0.02) / staves * TAU, (k + 0.98) / staves * TAU
        verts, faces = [], []
        proud = shape.jitter(0.004)
        for r, z in profile:
            for a, inset in ((a0, 0.008), (a0 + 0.05, 0), (a1 - 0.05, 0), (a1, 0.008)):
                verts.append(
                    (math.cos(a) * (r * radius + proud - inset), math.sin(a) * (r * radius + proud - inset), z * height)
                )
        for i in range(len(profile) - 1):
            for j in range(3):
                faces.append([i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4])
        shape.add(verts, faces, "wood", shape.vary(0xA8703F, 0.16))
    for z in (0.02, 0.97):
        shape.lathe(
            [(0, z * height), (radius * 0.79, z * height)]
            if z > 0.5
            else [(radius * 0.79, z * height), (0, z * height)],
            (0, 0, 0),
            "wood",
            srgb(0x8A5A34),
            detail=staves,
        )
    for z, r in ((0.12, 0.895), (0.86, 0.905), (0.7, 0.975)):
        shape.lathe(
            [
                (r * radius + 0.004, z * height - 0.025),
                (r * radius + 0.012, z * height - 0.02),
                (r * radius + 0.012, z * height + 0.02),
                (r * radius + 0.004, z * height + 0.025),
            ],
            (0, 0, 0),
            "metal",
            srgb(IRON),
            detail=28,
        )
    # A dark lining, so no light from the far side shows through the gaps between the staves.
    shape.lathe(
        [(r * radius - 0.016, (0.05 + z * 0.88) * height) for r, z in profile],
        (0, 0, 0),
        "wood",
        srgb(0x2A1A12),
        detail=staves,
    )
    return source(shape)
