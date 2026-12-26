"""The rider: cat-ear helmet, goggles and headphones, on a coral scooter with records, flowers and a cat in the sidecar.

The rig faces -Y, so the sidecar hangs on the rider's right at -X. Wheels, head, scarf and passenger are separate
objects under one empty, because they move on their own in the browser.
"""

import math

import bpy
from mathutils import Vector

from characters.cat import sitting_cat
from characters.person import head
from kit.palette import CHROME, CORAL, INK, LEATHER, MUSTARD, PLUM, TEAL, VINYL, WHITE, WOOD
from kit.shaping import TAU, Shape, copy_of, curve_through, mix, smoothstep, source, srgb, transform
from props import plants

SHELL = 0xEF6450
CREAM_SHELL = 0xFFF0D8
BOOTS = 0x4B3556
WHEEL = 0.25
WHEELS = {"front": (0, -0.74, WHEEL), "rear": (0, 0.56, WHEEL), "sidecar": (-1.0, 0.1, WHEEL)}
SIDECAR = -0.68


def _wheel():
    shape = Shape("rider-wheel", seed=121)
    across = (0, math.pi / 2, 0)
    shape.ring(WHEEL - 0.062, 0.062, (0, 0, 0), "satin", srgb(0x2B2636), turn=across, detail=36, sides=12)
    shape.lathe(
        [
            (0, -0.045),
            (0.06, -0.045),
            (0.12, -0.03),
            (0.145, -0.036),
            (0.15, 0),
            (0.145, 0.036),
            (0.12, 0.03),
            (0.06, 0.045),
            (0, 0.045),
        ],
        (0, 0, 0),
        "paint",
        srgb(CREAM_SHELL),
        turn=across,
        detail=28,
    )
    shape.lathe(
        [(0, -0.062), (0.03, -0.06), (0.045, -0.045), (0.045, 0.045), (0.03, 0.06), (0, 0.062)],
        (0, 0, 0),
        "metal",
        srgb(CHROME),
        turn=across,
        detail=16,
    )
    for k in range(5):
        a = k / 5 * TAU
        for side in (-1, 1):
            shape.ball(
                (0.006, 0.017, 0.017),
                (side * 0.036, math.cos(a) * 0.088, math.sin(a) * 0.088),
                "satin",
                srgb(INK),
                detail=8,
            )
    return shape


def _plate(shape, outline, thickness, bow, kind, colour, at=(0, 0, 0), turn=(0, 0, 0)):
    """A curved plate from rows of (half width, height), bent back at the sides."""
    across = 16
    verts, faces = [], []
    for depth in (0.0, thickness):
        for half, z in outline:
            for i in range(across + 1):
                u = 2 * i / across - 1
                verts.append((half * u, depth + bow * u * u, z))
    n, rows = across + 1, len(outline)
    back = n * rows
    for k in range(rows - 1):
        for i in range(across):
            q = [k * n + i, k * n + i + 1, (k + 1) * n + i + 1, (k + 1) * n + i]
            faces += [q, [back + j for j in reversed(q)]]
        for i, order in ((0, 1), (across, -1)):
            q = [k * n + i, (k + 1) * n + i, back + (k + 1) * n + i, back + k * n + i]
            faces.append(q[::order])
    for k, order in ((0, -1), (rows - 1, 1)):
        for i in range(across):
            faces.append([k * n + i, k * n + i + 1, back + k * n + i + 1, back + k * n + i][::order])
    shape.add(verts, faces, kind, colour, at=at, turn=turn)


def _rounded(outline):
    """The same outline with a smooth curve through its corners."""
    return [(p.x, p.y) for p in curve_through([(half, z, 0) for half, z in outline], 3)]


def _scooter():
    shape = Shape("rider-scooter", seed=122)
    shell, cream, chrome = srgb(SHELL), srgb(CREAM_SHELL), srgb(CHROME)

    def two_tone(v):
        return cream if v.z < 0.285 else shell

    shape.sculpt(
        [
            ("ball", (0, 0.42, 0.5), (0.21, 0.42, 0.19)),
            ("ball", (0, 0.24, 0.55), (0.18, 0.2, 0.2)),
            ("ball", (0.15, 0.48, 0.42), (0.11, 0.29, 0.16)),
            ("ball", (-0.15, 0.48, 0.42), (0.11, 0.29, 0.16)),
            ("ball", (0, 0.76, 0.46), (0.13, 0.17, 0.12)),
        ],
        "paint", two_tone, voxel=0.018, smooth=8, triangles=4500,
    )  # fmt: skip
    # Step-through floor with rubber strips.
    shape.box((0.42, 0.56, 0.07), (0, -0.16, 0.29), "paint", shell, bevel=0.03, rounds=2)
    for k in range(5):
        shape.box((0.035, 0.46, 0.016), (-0.14 + k * 0.07, -0.15, 0.33), "satin", srgb(INK), bevel=0.006)
    # Leg shield: coral outside with a cream centre and rim.
    outline = _rounded([(0.2, 0.29), (0.27, 0.36), (0.31, 0.5), (0.31, 0.68), (0.27, 0.84), (0.19, 0.94), (0.11, 0.98)])
    _plate(shape, outline, 0.035, 0.11, "paint", shell, at=(0, -0.5, 0), turn=(-0.12, 0, 0))
    inner = _rounded([(0.05, 0.42), (0.085, 0.5), (0.1, 0.62), (0.095, 0.76), (0.06, 0.88)])
    _plate(shape, inner, 0.02, 0.012, "paint", cream, at=(0, -0.522, 0), turn=(-0.12, 0, 0))
    rim = [Vector((half, -0.5 + 0.11 + 0.12 * z, z)) for half, z in outline]
    shape.tube([*[Vector((-p.x, p.y, p.z)) for p in rim], *reversed(rim)], 0.017, "metal", chrome, detail=7)
    # Front fender, fork and column.
    shape.sculpt(
        [("ball", (0, -0.74, 0.36), (0.115, 0.29, 0.17)), ("limb", (0, -0.7, 0.45), (0, -0.52, 0.72), 0.075, 0.06)],
        "paint", shell, voxel=0.016, smooth=6, triangles=1800,
    )  # fmt: skip
    for side in (-1, 1):
        shape.tube([(side * 0.09, -0.74, WHEEL), (side * 0.085, -0.62, 0.5)], 0.02, "metal", chrome, detail=8)
    shape.tube([(0, -0.52, 0.7), (0, -0.4, 1.06)], [0.055, 0.045], "paint", shell, detail=14)
    # Handlebar, grips, headlight and mirrors.
    shape.sculpt(
        [
            ("ball", (0, -0.44, 1.07), (0.13, 0.11, 0.105)),
            ("limb", (-0.2, -0.4, 1.08), (0.2, -0.4, 1.08), 0.045, 0.045),
        ],
        "paint",
        shell,
        voxel=0.014,
        smooth=6,
        triangles=1500,
    )
    shape.lathe(
        [(0.112, 0), (0.118, 0.02), (0.112, 0.045), (0.098, 0.05), (0.095, 0.03)],
        (0, -0.51, 1.075),
        "metal",
        chrome,
        turn=(math.pi / 2, 0, 0),
        detail=28,
    )
    shape.lathe(
        [(0.098, 0.036), (0.07, 0.05), (0, 0.06)],
        (0, -0.51, 1.075),
        "glow-headlight",
        srgb(0xFFF0B4),
        turn=(math.pi / 2, 0, 0),
        detail=24,
    )
    for side in (-1, 1):
        shape.tube(
            [(side * 0.18, -0.4, 1.08), (side * 0.3, -0.36, 1.09), (side * 0.36, -0.31, 1.085)],
            0.018,
            "metal",
            chrome,
            detail=8,
            steps=3,
        )
        shape.tube(
            [(side * 0.33, -0.34, 1.088), (side * 0.43, -0.25, 1.075)],
            [0.029, 0.032],
            "satin",
            srgb(LEATHER),
            detail=12,
        )
        shape.tube(
            [(side * 0.26, -0.38, 1.09), (side * 0.32, -0.41, 1.25), (side * 0.35, -0.41, 1.3)],
            0.009,
            "metal",
            chrome,
            detail=6,
            steps=3,
        )
        shape.lathe(
            [(0, 0), (0.05, 0.003), (0.058, 0.014), (0.05, 0.028), (0, 0.034)],
            (side * 0.36, -0.395, 1.335),
            "metal",
            chrome,
            turn=(math.pi / 2, 0, side * 0.2),
            detail=20,
        )
    # Saddle with piping.
    shape.sculpt(
        [("ball", (0, 0.24, 0.735), (0.155, 0.2, 0.065)), ("ball", (0, 0.5, 0.745), (0.17, 0.22, 0.07))],
        "satin",
        srgb(LEATHER),
        voxel=0.014,
        smooth=5,
        triangles=1400,
    )
    # Flower crate over the front wheel, on two struts.
    with shape.placed((0, -0.82, 0.72), (0.06, 0, 0)):
        _open_crate(shape, 0.42, 0.28, 0.2)
        shape.tube([(0.12, 0.14, 0.1), (0.1, 0.26, 0.1)], 0.012, "metal", chrome, detail=6)
        shape.tube([(-0.12, 0.14, 0.1), (-0.1, 0.26, 0.1)], 0.012, "metal", chrome, detail=6)
        shape.box((0.38, 0.24, 0.1), (0, 0, 0.11), "satin", srgb(0x3B2A22), bevel=0.02)

        def crust(v):
            return mix(srgb(0xE8B870), srgb(0xB87838), smoothstep(-0.2, 0.9, math.sin(v.z * 60 + v.x * 30)))

        shape.tube(
            [(-0.13, 0.05, 0.1), (-0.17, 0.05, 0.27), (-0.23, 0.04, 0.45)],
            [0.035, 0.042, 0.022],
            "satin",
            crust,
            detail=10,
            steps=6,
        )
    # Record crate on the rear rack.
    with shape.placed((0, 0.86, 0.68)):
        _open_crate(shape, 0.44, 0.38, 0.24)
        for k, sleeve in enumerate((CORAL, TEAL, MUSTARD, WHITE, PLUM)):
            shape.box(
                (0.34, 0.014, 0.34),
                (shape.jitter(0.02), -0.13 + k * 0.062, 0.21),
                "satin",
                shape.vary(sleeve),
                turn=(0.1 + shape.jitter(0.06), 0, 0),
                bevel=0.004,
            )
        shape.tube([(0.1, -0.05, 0.0), (0.1, -0.2, -0.16)], 0.014, "metal", chrome, detail=6)
        shape.tube([(-0.1, -0.05, 0.0), (-0.1, -0.2, -0.16)], 0.014, "metal", chrome, detail=6)
    shape.ball((0.05, 0.02, 0.04), (0, 0.925, 0.5), "gloss", srgb(0xC83A32), detail=12)
    shape.tube(
        [(0.1, 0.3, 0.2), (0.16, 0.5, 0.17), (0.17, 0.82, 0.2)],
        [0.02, 0.035, 0.04],
        "metal",
        chrome,
        detail=10,
        steps=4,
    )
    _sidecar(shape)
    return shape


def _open_crate(shape, w, d, h):
    tone = 0xB98252
    for z in (0.045, 0.135, 0.215)[: 2 if h < 0.22 else 3]:
        for side in (-1, 1):
            shape.box((w, 0.02, 0.075), (0, side * d / 2, z), "wood", shape.vary(tone, 0.14), bevel=0.006)
            shape.box((0.02, d, 0.075), (side * w / 2, 0, z), "wood", shape.vary(tone, 0.14), bevel=0.006)
    for x in (-1, 1):
        for y in (-1, 1):
            shape.box(
                (0.035, 0.035, h + 0.02),
                (x * (w / 2 - 0.02), y * (d / 2 - 0.02), h / 2),
                "wood",
                shape.vary(WOOD, 0.1),
                bevel=0.006,
            )
    shape.box((w - 0.02, d - 0.02, 0.02), (0, 0, 0.012), "wood", srgb(tone), bevel=0.004)


def _sidecar(shape):
    shell, cream, chrome = srgb(SHELL), srgb(CREAM_SHELL), srgb(CHROME)
    x = SIDECAR

    def striped(v):
        return shell if 0.4 < v.z < 0.455 else cream

    shape.sculpt(
        [
            ("ball", (x, 0.08, 0.44), (0.27, 0.5, 0.21)),
            ("ball", (x, -0.3, 0.42), (0.19, 0.36, 0.16)),
            ("ball", (x, 0.3, 0.5), (0.24, 0.24, 0.2)),
        ],
        "paint", striped, voxel=0.018, smooth=8, triangles=4600,
    )  # fmt: skip
    # Padded cockpit rim around a dark well.
    shape.lathe([(1, 0), (0, 0.004)], (x, 0.12, 0.645), "satin", srgb(0x3A2A30), detail=28, scale=(0.21, 0.27, 1))
    shape.ring(1, 0.13, (x, 0.12, 0.645), "satin", srgb(CORAL), detail=36, sides=10, scale=(0.215, 0.275, 0.26))
    # Little windscreen.
    glass = [(0.17, 0.0), (0.17, 0.08), (0.13, 0.15), (0.06, 0.175)]
    _plate(shape, glass, 0.006, 0.09, "glass", cream, at=(x, -0.22, 0.63), turn=(-0.45, 0, 0))
    rim = [Vector((half, 0.09, z)) for half, z in glass]
    with shape.placed((x, -0.22, 0.63), (-0.45, 0, 0)):
        shape.tube([*[Vector((-p.x, p.y, p.z)) for p in rim], *reversed(rim)], 0.009, "metal", chrome, detail=6)
    for y in (-0.18, 0.22):
        shape.tube([(x + 0.2, y, 0.36), (-0.1, y, 0.33)], 0.022, "metal", chrome, detail=8)
    # Outer fender.
    shape.sculpt(
        [
            ("ball", (-1.0, 0.1, 0.36), (0.085, 0.27, 0.155)),
            ("limb", (-1.0, 0.1, 0.42), (-0.86, 0.1, 0.45), 0.06, 0.06),
        ],
        "paint",
        shell,
        voxel=0.015,
        smooth=5,
        triangles=1400,
    )
    shape.ball((0.035, 0.05, 0.035), (x, -0.655, 0.44), "gloss", srgb(0xFFE9B0), detail=12)


def _body():
    shape = Shape("rider-body", seed=123)
    jacket, trousers = srgb(0x47BFAE), srgb(BOOTS)

    def zipped(v):
        front = v.y < 0.2 and abs(v.x) < 0.012 and v.z > 0.86
        cuff = math.hypot(abs(v.x) - 0.36, v.y + 0.26) < 0.06
        return mix(jacket, srgb(WHITE), 0.85) if front or cuff else jacket

    arms = []
    for side in (-1, 1):
        arms += [
            ("limb", (side * 0.14, 0.24, 1.19), (side * 0.33, 0.04, 1.02), 0.082, 0.074),
            ("limb", (side * 0.33, 0.04, 1.02), (side * 0.375, -0.27, 1.105), 0.074, 0.058),
        ]
    shape.sculpt(
        [("ball", (0, 0.32, 0.88), (0.22, 0.19, 0.16)), ("limb", (0, 0.32, 0.9), (0, 0.24, 1.2), 0.205, 0.13), *arms],
        "fabric", zipped, voxel=0.015, smooth=6, triangles=4600,
    )  # fmt: skip
    legs = []
    for side in (-1, 1):
        legs += [
            ("limb", (side * 0.1, 0.24, 0.82), (side * 0.2, -0.13, 0.78), 0.105, 0.085),
            ("limb", (side * 0.2, -0.13, 0.78), (side * 0.15, -0.14, 0.44), 0.085, 0.066),
        ]
    shape.sculpt(
        [("ball", (0, 0.3, 0.83), (0.2, 0.18, 0.1)), *legs], "fabric", trousers, voxel=0.016, smooth=6, triangles=3200
    )
    for side in (-1, 1):
        shape.sculpt(
            [
                ("ball", (side * 0.15, -0.2, 0.385), (0.066, 0.12, 0.05)),
                ("ball", (side * 0.15, -0.14, 0.43), (0.066, 0.068, 0.06)),
            ],
            "satin",
            srgb(SHELL),
            voxel=0.013,
            triangles=700,
        )
        shape.box((0.12, 0.23, 0.022), (side * 0.15, -0.2, 0.348), "satin", srgb(WHITE), bevel=0.009)
        shape.sculpt(
            [
                ("ball", (side * 0.382, -0.29, 1.09), (0.055, 0.052, 0.05)),
                ("limb", (side * 0.35, -0.32, 1.1), (side * 0.41, -0.29, 1.09), 0.034, 0.034),
            ],
            "satin",
            srgb(LEATHER),
            voxel=0.012,
            triangles=700,
        )
    # Mustard backpack with a record riding on it.
    shape.box(
        (0.4, 0.22, 0.46),
        (0, 0.55, 1.08),
        "fabric",
        srgb(MUSTARD),
        bevel=0.09,
        rounds=3,
        turn=(-0.1, 0, 0),
        wobble=0.012,
    )
    shape.box((0.3, 0.08, 0.2), (0, 0.67, 1.0), "fabric", shape.vary(MUSTARD), bevel=0.035, rounds=2, turn=(-0.1, 0, 0))
    for side in (-1, 1):
        shape.tube(
            [
                (side * 0.13, 0.46, 1.27),
                (side * 0.15, 0.24, 1.31),
                (side * 0.15, 0.09, 1.15),
                (side * 0.17, 0.13, 0.95),
                (side * 0.18, 0.4, 0.9),
            ],
            0.021,
            "fabric",
            srgb(0xC98F30),
            detail=7,
            steps=5,
        )
    with shape.placed((0, 0.6, 1.36), (math.pi / 2 - 0.12, 0, 0)):
        shape.lathe(
            [(0, -0.008), (0.2, -0.008), (0.203, 0), (0.2, 0.008), (0, 0.008)],
            (0, 0, 0),
            "gloss",
            srgb(VINYL),
            detail=40,
        )
        for r in (0.1, 0.13, 0.16):
            shape.ring(r, 0.0022, (0, 0, 0.008), "satin", srgb(0x5A5070), detail=36, sides=4)
        shape.lathe([(0, -0.01), (0.066, -0.01), (0.066, 0.01), (0, 0.01)], (0, 0, 0), "satin", srgb(CORAL), detail=24)
    return shape


def _head():
    """Origin at the neck, so turning it looks natural."""
    shape = Shape("rider-head", seed=124)
    helmet, pink, teal = srgb(0xFFF3DF), srgb(0xF4A4B8), srgb(TEAL)
    shape.tube([(0, 0.02, -0.05), (0, 0, 0.1)], 0.08, "skin", srgb(0xF6CDA9), detail=12)
    with shape.placed((0, -0.03, 0.29)):
        with shape.placed((0, -0.035, -0.015)):
            head(shape, 0xF6CDA9)
        shape.sculpt(
            [
                ("ball", (0, 0.05, 0.085), (0.325, 0.31, 0.295)),
                ("ball", (0, 0.1, -0.02), (0.31, 0.24, 0.23)),
                ("limb", (0.19, 0.03, 0.28), (0.275, 0.02, 0.5), 0.115, 0.018),
                ("limb", (-0.19, 0.03, 0.28), (-0.275, 0.02, 0.5), 0.115, 0.018),
            ],
            "paint", helmet, voxel=0.015, smooth=5, triangles=3800,
        )  # fmt: skip
        for side in (-1, 1):
            shape.ball(
                (0.05, 0.014, 0.085),
                (side * 0.236, -0.052, 0.385),
                "satin",
                pink,
                turn=(0.16, side * 0.35, side * 0.1),
                detail=14,
            )
        # Goggles pushed up on the helmet.
        band = [(math.cos(a) * 0.324, 0.05 + math.sin(a) * 0.31, 0.155) for a in [k / 36 * TAU for k in range(37)]]
        shape.tube(band, 0.02, "fabric", srgb(BOOTS), detail=6, flat=0.6)
        for side in (-1, 1):
            at, aim = (side * 0.105, -0.245, 0.17), (math.pi / 2 - 0.3, 0, side * 0.3)
            shape.ring(0.082, 0.02, at, "satin", srgb(BOOTS), turn=aim, detail=28, sides=10)
            shape.lathe([(0.076, 0), (0.05, 0.018), (0, 0.025)], at, "gloss", srgb(0x8FE3EE), turn=aim, detail=22)
        shape.tube([(-0.035, -0.268, 0.175), (0.035, -0.268, 0.175)], 0.014, "satin", srgb(BOOTS), detail=8)
        # Headphones over the helmet.
        arch = [(math.cos(a) * 0.352, 0.07, 0.03 + math.sin(a) * 0.372) for a in [k / 20 * math.pi for k in range(21)]]
        shape.tube(arch, 0.028, "satin", teal, detail=10, flat=0.6)
        for side in (-1, 1):
            aim = (0, side * math.pi / 2, 0)
            shape.lathe(
                [(0, 0), (0.1, 0), (0.115, 0.018), (0.112, 0.038), (0.09, 0.045)],
                (side * 0.292, 0.05, -0.02),
                "fabric",
                srgb(BOOTS),
                turn=aim,
                detail=24,
            )
            shape.lathe(
                [(0.098, 0.03), (0.11, 0.05), (0.1, 0.085), (0.07, 0.098), (0.066, 0.09), (0, 0.092)],
                (side * 0.292, 0.05, -0.02),
                "satin",
                teal,
                turn=aim,
                detail=24,
            )
    return shape


def _scarf():
    shape = Shape("rider-scarf", seed=125)
    red, pale = srgb(CORAL), srgb(0xFFD9C0)

    def knit(v):
        return mix(red, pale, 0.8 if math.sin(v.length * 48) > 0.86 else 0.0)

    shape.sculpt(
        [
            (
                "limb",
                (math.cos(a) * 0.12, math.sin(a) * 0.115, 0.02 * math.sin(a * 2)),
                (math.cos(a + 0.6) * 0.12, math.sin(a + 0.6) * 0.115, 0.02 * math.sin(a * 2 + 1.2)),
                0.062,
                0.062,
            )
            for a in [k / 11 * TAU for k in range(11)]
        ],
        "fabric",
        red,
        voxel=0.015,
        smooth=4,
        triangles=1800,
    )
    # One end hangs in front, the other over the shoulder.
    for path, turn in (
        ([(0.07, -0.13, 0.0), (0.09, -0.185, -0.08), (0.1, -0.2, -0.2), (0.115, -0.19, -0.32)], 0.0),
        ([(0.1, 0.1, 0.02), (0.22, 0.16, 0.0), (0.27, 0.28, -0.1), (0.3, 0.32, -0.28), (0.33, 0.36, -0.42)], 0.0),
    ):
        shape.tube(path, [0.045] * len(path), "fabric", knit, detail=10, steps=6, flat=0.32, turn=(0, 0, turn))
    return shape


def build(collection, at, turn, scale=1.0):
    """Places the parked rig. Returns the empty that carries every part."""
    rig = bpy.data.objects.new("rider", None)
    collection.objects.link(rig)
    parts = [_scooter().finish(collection), _body().finish(collection, weighted=False)]
    face = _head().finish(collection, weighted=False)
    # Looking over at the visitor.
    face.matrix_world = transform((0, 0.215, 1.27), (0.05, 0.05, -0.12))
    scarf = _scarf().finish(collection, weighted=False)
    scarf.matrix_world = transform((0, 0.2, 1.3))
    passenger = sitting_cat("rider-cat", 126, 0xF6A24E, goggles=True).finish(collection, weighted=False)
    passenger.matrix_world = transform((SIDECAR, 0.16, 0.6), (0, 0, 0.1), 1.08)
    parts += [face, scarf, passenger]
    wheel = source(_wheel())
    for name, spot in WHEELS.items():
        turned = copy_of(wheel, collection, transform(spot, (0.3 if name == "front" else 0, 0, 0)))
        turned.name = f"rider-wheel-{name}"
        parts.append(turned)
    flowers = plants.flower_kinds()
    rng = Shape("bouquet", 127).random
    for i in range(12):
        kind = flowers[("coral", "white", "mustard", "plum")[i % 4]]
        spot = (-0.09 + (i % 5) * 0.06, -0.9 + (i // 5) * 0.065, 0.85)
        parts.append(
            copy_of(
                kind,
                collection,
                transform(spot, (rng.uniform(-0.25, 0.3), rng.uniform(-0.3, 0.3), rng.uniform(0, TAU)), 0.72),
            )
        )
    for part in parts:
        part.parent = rig
    rig.matrix_world = transform(at, (0, 0, turn), scale)
    return rig
