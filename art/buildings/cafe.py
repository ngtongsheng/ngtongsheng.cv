"""The cafe: plaster walls, tiled hip roof with the giant mug, chimney, awning, window boxes and the sign.

The front faces -Y. The company name is a separate object, because the browser writes its own text there.
"""

import math
import os

import bpy
from mathutils import Matrix, Vector, noise

from buildings import display
from kit.palette import (
    COFFEE,
    CORAL,
    CREAM,
    IRON,
    MUSTARD,
    STONE,
    TEAL,
    TERRACOTTA,
    TIMBER,
    WARM_LIGHT,
    WHITE,
    WOOD,
)
from kit.shaping import TAU, Shape, copy_of, mix, srgb, transform
from props import plants

WIDTH, DEPTH, WALL = 5.0, 3.6, 2.6
EAVE_X, EAVE_Y = WIDTH / 2 + 0.42, DEPTH / 2 + 0.42
RIDGE, RISE = 0.75, 1.95
DOOR = (-0.52, 0.52, 0.0, 2.0)
WINDOWS = [(-2.12, -0.88, 0.86, 1.96), (0.88, 2.12, 0.86, 1.96)]
SIDE_WINDOW = (-0.62, 0.62, 0.9, 1.9)
REVEAL = 0.2
CHROME_WARM = 0xE6D9C8


def _wall(shape, width, height, openings, colour, reveal=REVEAL):
    """A hand-trowelled wall in the X-Z plane facing -Y, with deep openings."""

    def cuts(low, high, marks):
        out = [low]
        for stop in [*sorted(m for m in set(marks) if low < m < high), high]:
            pieces = max(1, round((stop - out[-1]) / 0.2))
            start = out[-1]
            out += [start + (stop - start) * (k + 1) / pieces for k in range(pieces)]
        return out

    xs = cuts(-width / 2, width / 2, [x for o in openings for x in o[:2]])
    zs = cuts(0, height, [z for o in openings for z in o[2:]])

    def is_open(x, z):
        return any(a < x < b and c < z < d for a, b, c, d in openings)

    verts, faces, seen = [], [], {}

    def corner(i, k, deep=0.0):
        key = (i, k, deep)
        if key not in seen:
            seen[key] = len(verts)
            swell = noise.noise(Vector((xs[i] * 1.1, zs[k] * 1.1, width))) * 0.03
            verts.append((xs[i], deep if deep else -swell, zs[k]))
        return seen[key]

    for i in range(len(xs) - 1):
        for k in range(len(zs) - 1):
            x, z = (xs[i] + xs[i + 1]) / 2, (zs[k] + zs[k + 1]) / 2
            if not is_open(x, z):
                faces.append([corner(i, k), corner(i + 1, k), corner(i + 1, k + 1), corner(i, k + 1)])
                continue
            if not reveal:
                continue
            for di, dk, a, b in (
                (-1, 0, (0, 0), (0, 1)),
                (1, 0, (1, 1), (1, 0)),
                (0, -1, (1, 0), (0, 0)),
                (0, 1, (0, 1), (1, 1)),
            ):
                n, m = i + di, k + dk
                if 0 <= n < len(xs) - 1 and 0 <= m < len(zs) - 1:
                    if is_open((xs[n] + xs[n + 1]) / 2, (zs[m] + zs[m + 1]) / 2):
                        continue
                p, q = (i + a[0], k + a[1]), (i + b[0], k + b[1])
                faces.append([corner(*p), corner(*q), corner(*q, reveal), corner(*p, reveal)])

    base = srgb(colour)
    damp = srgb(0xC9A27C)

    def weathered(v):
        low = max(0.0, 1 - v.z / 0.9) * 0.55
        streak = max(0.0, noise.noise(Vector((v.x * 2.5, 0, v.z * 0.6)))) * 0.35
        return mix(base, damp, min(0.7, low + streak * 0.4))

    shape.add(verts, faces, "plaster", weathered)


def _walls(shape, inset=0.0, reveal=REVEAL):
    wide, deep = WIDTH / 2 - inset, DEPTH / 2 - inset
    with shape.placed((0, -deep, 0)):
        _wall(shape, wide * 2, WALL, [DOOR, *WINDOWS], CREAM, reveal)
    with shape.placed((0, deep, 0), (0, 0, math.pi)):
        _wall(shape, wide * 2, WALL, [], CREAM, reveal)
    for side in (-1, 1):
        with shape.placed((side * wide, 0, 0), (0, 0, side * math.pi / 2)):
            _wall(shape, deep * 2, WALL, [SIDE_WINDOW], CREAM, reveal)


def _plinth(shape):
    """Field stones along the foot of the walls, uneven in width and height, open at the door."""

    def run(length, gap=None):
        x = -length / 2 - 0.05
        while x < length / 2 - 0.1:
            wide = shape.random.uniform(0.26, 0.5)
            middle = x + wide / 2
            x += wide
            if gap and gap[0] - 0.12 < middle < gap[1] + 0.12:
                continue
            tall = shape.random.uniform(0.24, 0.42)
            shape.box(
                (wide - 0.015, 0.2, tall),
                (middle, -0.03 + shape.jitter(0.015), tall / 2 - 0.04),
                "stone",
                shape.vary(STONE, 0.14),
                turn=(shape.jitter(0.05), shape.jitter(0.03), shape.jitter(0.05)),
                bevel=0.05,
                rounds=2,
                wobble=0.018,
            )

    with shape.placed((0, -DEPTH / 2, 0)):
        run(WIDTH, DOOR[:2])
    with shape.placed((0, DEPTH / 2, 0), (0, 0, math.pi)):
        run(WIDTH)
    for side in (-1, 1):
        with shape.placed((side * WIDTH / 2, 0, 0), (0, 0, side * math.pi / 2)):
            run(DEPTH)


def _beam(shape, size, at, turn=(0, 0, 0), colour=TIMBER):
    shape.box(size, at, "wood", shape.vary(colour, 0.1), turn=turn, bevel=0.025, rounds=1, cuts=3, wobble=0.022)


def _timber(shape):
    for x in (-1, 1):
        for y in (-1, 1):
            _beam(shape, (0.24, 0.24, WALL + 0.1), (x * WIDTH / 2, y * DEPTH / 2, WALL / 2))
    for y in (-1, 1):
        _beam(shape, (WIDTH + 0.1, 0.18, 0.2), (0, y * (DEPTH / 2 + 0.02), WALL - 0.12))
    for x in (-1, 1):
        _beam(shape, (0.18, DEPTH + 0.1, 0.2), (x * (WIDTH / 2 + 0.02), 0, WALL - 0.12))
        for y in (-1, 1):
            _beam(shape, (0.1, 0.13, 0.95), (x * (WIDTH / 2 + 0.02), y * 1.32, 2.0), turn=(y * 0.75, 0, 0))
    # Rafter tails under the eaves.
    for i in range(11):
        x = -WIDTH / 2 + 0.1 + i * (WIDTH - 0.2) / 10
        _beam(shape, (0.09, 0.62, 0.1), (x, -DEPTH / 2 - 0.16, WALL - 0.03))
    for i in range(8):
        y = -DEPTH / 2 + 0.12 + i * (DEPTH - 0.24) / 7
        _beam(shape, (0.62, 0.09, 0.1), (WIDTH / 2 + 0.16, y, WALL - 0.03))


def _window(shape, opening, boxed=True):
    left, right, low, high = opening
    x, z, w, h = (left + right) / 2, (low + high) / 2, right - left, high - low
    for side in (-1, 1):
        shape.box(
            (0.1, 0.12, h + 0.2),
            (x + side * (w / 2 + 0.02), -0.02, z),
            "wood",
            shape.vary(WHITE, 0.05),
            bevel=0.018,
            wobble=0.006,
        )
    shape.box(
        (w + 0.26, 0.14, 0.12), (x, -0.03, high + 0.05), "wood", shape.vary(WHITE, 0.05), bevel=0.02, wobble=0.006
    )
    shape.box(
        (w + 0.34, 0.26, 0.08), (x, -0.08, low - 0.03), "wood", shape.vary(WHITE, 0.05), bevel=0.022, wobble=0.006
    )
    shape.box((0.055, 0.06, h), (x, 0.08, z), "wood", srgb(WHITE), bevel=0.012)
    shape.box((w, 0.05, 0.05), (x, 0.08, z + h * 0.17), "wood", srgb(WHITE), bevel=0.012)
    shape.add(
        [(left, 0.1, low), (right, 0.1, low), (right, 0.1, high), (left, 0.1, high)], [[0, 1, 2, 3]], "glass", WHITE
    )
    if not boxed:
        return
    box = low - 0.24
    shape.box(
        (w + 0.12, 0.27, 0.24), (x, -0.24, box), "wood", shape.vary(WOOD, 0.08), bevel=0.022, cuts=2, wobble=0.012
    )
    for k in (-1, 1):
        shape.box((0.07, 0.24, 0.07), (x + k * w * 0.36, -0.2, box - 0.15), "wood", shape.vary(TIMBER), bevel=0.015)
    shape.box((w + 0.02, 0.18, 0.04), (x, -0.24, box + 0.12), "satin", srgb(0x3B2A22), bevel=0.01)


def _door(shape):
    planks = 5
    left, right, _, high = DOOR
    wide = (right - left - 0.06) / planks
    for i in range(planks):
        shape.box(
            (wide - 0.008, 0.07, high),
            (left + 0.03 + wide * (i + 0.5), 0.09 + shape.jitter(0.006), high / 2 + 0.02),
            "wood",
            shape.vary(0x6B4A3A, 0.14),
            bevel=0.014,
        )
    for z in (0.5, 1.62):
        shape.box((0.62, 0.02, 0.055), (left + 0.36, 0.045, z), "metal", srgb(IRON), bevel=0.008)
    shape.ring(0.145, 0.026, (0, 0.045, 1.3), "wood", srgb(TIMBER), turn=(math.pi / 2, 0, 0), detail=24)
    shape.lathe(
        [(0, 0), (0.14, 0), (0.14, 0.012), (0, 0.012)],
        (0, 0.05, 1.3),
        "glow-room",
        srgb(WARM_LIGHT),
        turn=(math.pi / 2, 0, 0),
    )
    shape.ball(0.045, (right - 0.16, 0.02, 1.0), "metal", srgb(0xD9A441), detail=12)
    for side in (-1, 1):
        _beam(shape, (0.15, 0.2, high + 0.1), (side * (right + 0.05), -0.03, high / 2 + 0.05))
    _beam(shape, (right - left + 0.36, 0.22, 0.17), (0, -0.04, high + 0.07))
    shape.box(
        (1.5, 0.62, 0.15), (0.0, -0.36, 0.045), "stone", shape.vary(STONE), bevel=0.05, rounds=2, cuts=3, wobble=0.03
    )


def _room(shape):
    """What shows through the glass: warm walls, a shelf of cups and jars, a counter and a hanging lamp."""
    w, d, h = WIDTH / 2 - 0.12, DEPTH / 2 - 0.22, WALL - 0.02
    corners = [(x, y, z) for x in (-w, w) for y in (-d, d) for z in (0.06, h)]
    shape.add(corners, [[0, 4, 6, 2]], "wood", 0x9C6B45)
    shape.add(corners, [[1, 3, 7, 5], [2, 6, 7, 3]], "plaster", 0xD98F56)
    shape.box((3.6, 0.5, 0.95), (0.1, 0.55, 0.5), "wood", srgb(0x7A4E34), bevel=0.02)
    shape.box((3.8, 0.62, 0.08), (0.1, 0.52, 1.0), "wood", srgb(0xC89058), bevel=0.02)
    for z in (1.42, 1.85):
        shape.box((4.2, 0.28, 0.05), (0, d - 0.16, z), "wood", srgb(0x7A4E34), bevel=0.01)
        for i in range(15):
            x = -1.95 + i * 0.28 + shape.jitter(0.05)
            colour = shape.random.choice([CORAL, TEAL, WHITE, MUSTARD, WHITE])
            r, tall = shape.random.uniform(0.06, 0.085), shape.random.uniform(0.13, 0.27)
            shape.lathe(
                [(0, 0), (r * 0.8, 0), (r, tall * 0.4), (r * 0.75, tall), (0, tall)],
                (x, d - 0.18, z + 0.02),
                "ceramic",
                srgb(colour),
                detail=10,
            )
    for x in (-1.45, 1.45):
        shape.tube([(x, -0.35, h), (x, -0.35, 2.02)], 0.012, "metal", srgb(IRON), detail=5)
        shape.lathe(
            [(0.04, 0.2), (0.09, 0.17), (0.24, 0), (0.22, 0), (0.05, 0.16)],
            (x, -0.35, 1.84),
            "satin",
            srgb(CORAL),
            detail=16,
        )
        shape.ball(0.075, (x, -0.35, 1.86), "glow-room", srgb(WARM_LIGHT), detail=10)
    # An espresso machine and a cake stand on the counter.
    shape.box((0.62, 0.36, 0.4), (-1.3, 0.55, 1.24), "metal", srgb(CHROME_WARM), bevel=0.05, rounds=2)
    shape.lathe(
        [(0, 0), (0.1, 0), (0.025, 0.05), (0.025, 0.14), (0.2, 0.16), (0.2, 0.18), (0, 0.18)],
        (1.35, 0.5, 1.04),
        "ceramic",
        srgb(WHITE),
        detail=16,
    )
    shape.lathe([(0.14, 0), (0.15, 0.06), (0.1, 0.12), (0, 0.13)], (1.35, 0.5, 1.22), "satin", srgb(COFFEE), detail=14)


def _roof_height(t):
    """Height above the eave at slope position t (0 eave, 1 ridge), with a slight sag."""
    return RISE * t - 0.13 * math.sin(math.pi * t)


def _roof(shape):
    planes = [
        # half width at the eave and ridge, distance to the centre at the eave and ridge, turn
        (EAVE_X, RIDGE, EAVE_Y, 0.0, 0.0),
        (EAVE_X, RIDGE, EAVE_Y, 0.0, math.pi),
        (EAVE_Y, 0.0, EAVE_X, RIDGE, math.pi / 2),
        (EAVE_Y, 0.0, EAVE_X, RIDGE, -math.pi / 2),
    ]
    rows = 11
    for low_half, high_half, far, near, turn in planes:
        slope = math.hypot(far - near, RISE)

        def on_roof(u, t, lift):
            """u in -1..1 across the plane, t up the slope, lift along the plane normal."""
            half = low_half + (high_half - low_half) * t
            out = far + (near - far) * t
            return Vector((u * half, -out - lift * RISE / slope, _roof_height(t) + lift * (far - near) / slope))

        with shape.placed((0, 0, WALL + 0.02), (0, 0, turn)):
            under = [on_roof(u, k / 6, -0.05) for k in range(7) for u in (-1, 1)]
            shape.add(under, [[2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2] for k in range(6)], "wood", 0x5A2C26)
            shape.box(
                (low_half * 2, 0.07, 0.17),
                (0, -far + 0.04, -0.03),
                "wood",
                shape.vary(TIMBER),
                bevel=0.018,
                cuts=5,
                wobble=0.012,
            )
            for row in range(rows):
                t0 = row / rows - 0.018
                t1 = min(1.0, (row + 1.45) / rows)
                half = low_half + (high_half - low_half) * (t0 + t1) / 2
                count = max(1, round(half * 2 / 0.27))
                offset = 0.5 if row % 2 else 0.0
                edges = [-1.0, *[-1 + 2 * (i + offset) / count for i in range(0 if offset else 1, count)], 1.0]
                for a, b in zip(edges, edges[1:]):
                    if (b - a) * half < 0.05:
                        continue
                    _tile(shape, on_roof, a, b, t0, t1)
    # Ridge and hip caps.
    top = WALL + 0.02
    ends = [Vector((x * EAVE_X, y * EAVE_Y, 0)) for x in (-1, 1) for y in (-1, 1)]
    for corner in ends:
        for k in range(10):
            t0, t1 = k / 10 - 0.01, (k + 1.25) / 10
            a, b = (
                Vector(
                    (
                        math.copysign(EAVE_X + (RIDGE - EAVE_X) * t, corner.x),
                        corner.y * (1 - t),
                        top + _roof_height(t) + 0.055,
                    )
                )
                for t in (t0, min(1.0, t1))
            )
            shape.tube([a, b], [0.125, 0.095], "tile", shape.vary(0xD9553F, 0.13), detail=10)
    for k in range(6):
        x = -RIDGE - 0.08 + k * (2 * RIDGE + 0.1) / 6
        shape.tube(
            [(x, 0, top + RISE + 0.05), (x + 0.34, 0, top + RISE + 0.035)],
            [0.135, 0.105],
            "tile",
            shape.vary(0xD9553F, 0.13),
            detail=10,
        )


def _tile(shape, on_roof, a, b, t0, t1):
    """One curved clay tile with a round lower lip. It lies on the one below and is never quite straight."""
    colour = shape.vary(shape.random.choice([CORAL, CORAL, 0xE05A46, 0xF27E62, 0xCF4C3C]), 0.12)
    slip, lift = shape.jitter(0.006), shape.random.uniform(0.0, 0.014)
    verts, faces = [], []
    across, along = 5, 3
    for thick in (0.0, 0.032):
        for k in range(along + 1):
            v = k / along
            for i in range(across + 1):
                u = i / across
                bow = 1 - (2 * u - 1) ** 2
                t = t0 + (t1 - t0) * v + slip - (0.022 * bow if k == 0 else 0)
                gap = 0.01 * (1 - 2 * u)
                height = 0.012 + lift + 0.035 * (1 - v) + 0.03 * bow + thick
                verts.append(on_roof(a + (b - a) * u + gap * 0.4, t, height))
    n = across + 1
    top = n * (along + 1)
    for k in range(along):
        for i in range(across):
            q = [k * n + i, k * n + i + 1, (k + 1) * n + i + 1, (k + 1) * n + i]
            faces.append([top + j for j in q])
    for i in range(across):
        faces.append([i, i + 1, top + i + 1, top + i])
    for k in range(along):
        faces.append([(k + 1) * n, k * n, top + k * n, top + (k + 1) * n])
        r = across
        faces.append([k * n + r, (k + 1) * n + r, top + (k + 1) * n + r, top + k * n + r])
    shape.add(verts, faces, "tile", colour)


def _chimney(shape, x, y):
    z = WALL + 0.5
    row = 0
    while z < 5.1:
        tall = shape.random.uniform(0.17, 0.25)
        spin = (row % 2) * math.pi / 2
        for k in (-1, 1):
            shape.box(
                (0.62, 0.3, tall - 0.012),
                (
                    x + (k * 0.155 if spin else 0) + shape.jitter(0.012),
                    y + (0 if spin else k * 0.155) + shape.jitter(0.012),
                    z + tall / 2,
                ),
                "stone",
                shape.vary(STONE, 0.16),
                turn=(0, 0, spin + shape.jitter(0.05)),
                bevel=0.045,
                rounds=2,
                wobble=0.02,
            )
        z += tall
        row += 1
    shape.box(
        (0.84, 0.84, 0.13),
        (x, y, z + 0.06),
        "stone",
        shape.vary(STONE, 0.08),
        turn=(0.02, -0.03, 0.05),
        bevel=0.05,
        rounds=2,
        wobble=0.025,
    )
    shape.lathe(
        [(0.2, 0), (0.17, 0.3), (0.2, 0.33), (0.2, 0.39), (0.14, 0.39), (0.13, 0.05)],
        (x, y, z + 0.11),
        "satin",
        srgb(TERRACOTTA),
        detail=16,
    )
    return Vector((x, y, z + 0.5))


def _mug(shape):
    """The giant coffee mug, riding a little cradle on the ridge."""
    base = WALL + RISE + 0.22
    for x in (-0.42, 0.42):
        _beam(shape, (0.12, 0.95, 0.13), (x, 0, base - 0.06))
    for y in (-0.36, 0.36):
        for x in (-0.42, 0.42):
            _beam(shape, (0.1, 0.1, 0.5), (x, y, base - 0.28))
    with shape.placed((0, 0, base), (0.03, 0.05, 0.0)):
        body = [
            (0, 0.02), (0.46, 0.02), (0.5, 0.0), (0.56, 0.04), (0.62, 0.16), (0.655, 0.42), (0.665, 0.78), (0.67, 1.0),
            (0.665, 1.06), (0.64, 1.085), (0.61, 1.07), (0.6, 1.0), (0.59, 0.8),
        ]  # fmt: skip
        white, clay = srgb(WHITE), srgb(0xC99468)
        coral = srgb(CORAL)

        def glaze(v):
            if v.z < 0.05:
                return clay
            return coral if 1.03 < v.z else white

        shape.lathe(body, (0, 0, 0), "ceramic", glaze, detail=48)
        shape.lathe([(0.6, 0.93), (0.44, 0.935), (0.2, 0.94), (0, 0.94)], (0, 0, 0), "gloss", srgb(COFFEE), detail=40)
        shape.tube(
            [(0.6, 0, 0.88), (0.86, 0, 0.9), (1.05, 0, 0.7), (1.03, 0, 0.42), (0.85, 0, 0.25), (0.6, 0, 0.24)],
            [0.1, 0.092, 0.088, 0.088, 0.092, 0.1],
            "ceramic",
            white,
            detail=14,
            steps=5,
        )
        # A coral heart on the front of the mug.
        heart = []
        for k in range(28):
            a = k / 28 * TAU
            hx = 16 * math.sin(a) ** 3 / 17
            hz = (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a)) / 17
            heart.append((hx * 0.21, hz * 0.21))
        rim = [Vector((px, -math.sqrt(0.672**2 - px**2), 0.53 + pz)) for px, pz in heart]
        shape.add(
            [Vector((0, -0.682, 0.53)), *rim], [[0, k + 1, (k + 1) % 28 + 1] for k in range(28)], "ceramic", coral
        )


def _awning(shape):
    stripes, half = 11, 2.42
    top, front = Vector((0, -DEPTH / 2 - 0.06, 2.44)), Vector((0, -DEPTH / 2 - 1.28, 2.0))
    across, along = 4, 7
    for i in range(stripes):
        left = -half + 2 * half * i / stripes
        wide = 2 * half / stripes
        verts, faces = [], []
        for k in range(along + 3):
            for j in range(across + 1):
                u = j / across
                x = left + wide * u
                belly = 0.02 * math.sin(math.pi * u)
                if k <= along:
                    t = k / along
                    p = top.lerp(front, t)
                    sag = 0.1 * math.sin(math.pi * t) + 0.03 * math.sin(math.pi * t) * math.cos(x * 5.2)
                    verts.append((x, p.y, p.z - sag + belly * t))
                else:
                    drop = (k - along) / 2
                    scallop = 0.1 * math.sin(math.pi * u) if k == along + 2 else 0.0
                    flutter = 0.03 * math.sin(x * 7) * drop
                    verts.append((x, front.y - 0.025 * drop - flutter - belly, front.z - 0.17 * drop - scallop))
        n = across + 1
        for k in range(along + 2):
            for j in range(across):
                faces.append([k * n + j, (k + 1) * n + j, (k + 1) * n + j + 1, k * n + j + 1])
        shape.add(verts, faces, "fabric", shape.vary(WHITE if i % 2 else TEAL, 0.04))
    shape.tube(
        [(-half + 0.02, front.y + 0.05, front.z - 0.035), (half - 0.02, front.y + 0.05, front.z - 0.035)],
        0.026,
        "wood",
        srgb(TIMBER),
        detail=8,
    )
    shape.tube([(-half, top.y, top.z), (half, top.y, top.z)], 0.035, "wood", srgb(TIMBER), detail=8)
    for side in (-1, 1):
        x = side * (half - 0.06)
        shape.tube(
            [(x, -DEPTH / 2, 1.62), (x, -DEPTH / 2 - 0.62, 1.72), (x, front.y + 0.03, front.z - 0.03)],
            0.02,
            "metal",
            srgb(IRON),
            detail=6,
            steps=4,
        )


def _wall_lantern(shape, at):
    with shape.placed(at):
        shape.box((0.1, 0.03, 0.22), (0, -0.01, 0), "metal", srgb(IRON), bevel=0.01)
        shape.tube([(0, 0, 0.04), (0, -0.12, 0.14), (0, -0.2, 0.07)], 0.014, "metal", srgb(IRON), detail=6, steps=4)
        lantern(shape, (0, -0.2, -0.17), 0.75)


def lantern(shape, at, scale=1.0):
    """A small iron lantern with glowing glass. `at` is the middle of the glass."""
    with shape.placed(at, scale=scale):
        shape.lathe(
            [(0, 0.24), (0.03, 0.22), (0.05, 0.19), (0.15, 0.12), (0.155, 0.1), (0, 0.1)],
            (0, 0, 0),
            "metal",
            srgb(IRON),
            detail=8,
        )
        shape.lathe(
            [(0, -0.17), (0.1, -0.16), (0.12, -0.13), (0.12, -0.11), (0, -0.11)],
            (0, 0, 0),
            "metal",
            srgb(IRON),
            detail=8,
        )
        shape.lathe([(0.085, -0.11), (0.105, 0.1)], (0, 0, 0), "glow-lamp", srgb(WARM_LIGHT), detail=8)
        for k in range(4):
            a = (k + 0.5) / 4 * TAU
            shape.tube(
                [(math.cos(a) * 0.1, math.sin(a) * 0.1, -0.12), (math.cos(a) * 0.12, math.sin(a) * 0.12, 0.11)],
                0.01,
                "metal",
                srgb(IRON),
                detail=5,
            )


def _sign_board(shape):
    with shape.placed((0, -EAVE_Y - 0.12, 2.98), (-0.06, 0, 0.0)):
        shape.box(
            (3.1, 0.09, 0.66), (0, 0, 0), "wood", shape.vary(0x6B4634, 0.04), bevel=0.05, rounds=2, cuts=5, wobble=0.012
        )
        shape.box((2.92, 0.04, 0.5), (0, -0.04, 0), "wood", srgb(0xFFF4E2), bevel=0.02, rounds=2)
        for x in (-1.2, 1.2):
            shape.tube(
                [(x, 0.05, -0.28), (x, 0.16, -0.38), (x, 0.5, -0.36)], 0.022, "metal", srgb(IRON), detail=6, steps=3
            )
            shape.tube([(x, 0.05, 0.24), (x, 0.55, 0.12)], 0.018, "metal", srgb(IRON), detail=6)


def _sign_lamps(shape):
    """Two gooseneck lamps leaning over the sign, so the name reads at night. Returns the bulb positions."""
    bulbs = []
    for x in (-0.85, 0.85):
        shape.tube(
            [(x, -1.72, 3.0), (x, -1.95, 3.5), (x, -2.35, 3.74), (x, -2.68, 3.68), (x, -2.74, 3.6)],
            0.018,
            "metal",
            srgb(IRON),
            detail=7,
            steps=3,
        )
        with shape.placed((x, -2.75, 3.47), (-0.35, 0, 0)):
            shape.lathe(
                [(0.03, 0.15), (0.05, 0.12), (0.14, 0), (0.125, 0), (0.04, 0.11)],
                (0, 0, 0),
                "satin",
                srgb(TEAL),
                detail=16,
            )
            shape.ball(0.05, (0, 0, 0.02), "glow-lamp", srgb(WARM_LIGHT), detail=10)
        bulbs.append(Vector((x, -2.75, 3.44)))
    return bulbs


def _sign_text(collection, text):
    """Placeholder words. Task 05 replaces this object with live text."""
    curve = bpy.data.curves.new("cafe-sign-text", "FONT")
    curve.body = text
    curve.font = bpy.data.fonts.load(
        os.path.join(os.path.dirname(__file__), "../../public/blog/fonts/bricolage-grotesque-latin.woff2")
    )
    curve.align_x, curve.align_y = "CENTER", "CENTER"
    curve.size, curve.extrude = 0.36, 0.004
    curve.offset = 0.004
    words = bpy.data.objects.new("cafe-sign-text", curve)
    paint = bpy.data.materials.new("sign-ink")
    paint.use_nodes = True
    shader = paint.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*srgb(0x4B3158), 1)
    shader.inputs["Roughness"].default_value = 0.6
    curve.materials.append(paint)
    words.matrix_world = (
        Matrix.Translation((0, -EAVE_Y - 0.12, 2.98))
        @ transform(turn=(-0.06, 0, 0))
        @ transform((0, -0.068, 0), (math.pi / 2, 0, 0))
    )
    collection.objects.link(words)
    return words


def build(collection, movers, sign="The Corner Cafe"):
    """Adds the cafe at the origin. Returns its objects and the points other pieces attach to."""
    structure = Shape("cafe", seed=11)
    _walls(structure)
    _plinth(structure)
    _timber(structure)
    front = structure.placed((0, -DEPTH / 2, 0))
    with front:
        for opening in WINDOWS:
            _window(structure, opening)
        _door(structure)
        _wall_lantern(structure, (0.71, -0.03, 1.72))
    for side in (-1, 1):
        with structure.placed((side * WIDTH / 2, 0, 0), (0, 0, side * math.pi / 2)):
            _window(structure, SIDE_WINDOW, boxed=side > 0)
    _room(structure)
    _sign_board(structure)
    sign_bulbs = _sign_lamps(structure)
    _mug(structure)
    smoke = _chimney(structure, 1.35, 0.35)
    body = structure.finish(collection)

    roof = Shape("cafe-roof", seed=12)
    _roof(roof)
    roof_body = roof.finish(collection)

    awning = Shape("cafe-awning", seed=13)
    _awning(awning)
    awning_body = awning.finish(collection, weighted=False)

    # An inner skin, so the lamps in the room do not light the stones and sills that sit in the wall. It meets the
    # reveals of the outer wall and has none of its own: two faces in one plane bake as black patches.
    lining = Shape("cafe-lining", seed=14)
    _walls(lining, 0.16, reveal=0.0)
    lining_body = lining.finish(collection)

    display_body = display.build(WINDOWS, -DEPTH / 2 + 0.17).finish(collection)

    text = _sign_text(movers, sign)

    boxes = []
    kinds = plants.flower_kinds()
    rng = structure.random
    spots = [((o[0] + o[1]) / 2, -DEPTH / 2 - 0.24, 0.0, o[2] - 0.11) for o in WINDOWS]
    spots.append((WIDTH / 2 + 0.24, 0.0, math.pi / 2, SIDE_WINDOW[2] - 0.11))
    for x, y, turn, z in spots:
        frame = transform((x, y, z), (0, 0, turn))
        for i in range(17):
            along = -0.58 + i * 1.16 / 16 + rng.uniform(-0.03, 0.03)
            kind = kinds["trailing"] if i % 4 == 1 else kinds[rng.choice(["coral", "white", "mustard", "coral"])]
            local = transform(
                (along, rng.uniform(-0.09, 0.03), 0),
                (rng.uniform(0.0, 0.35), rng.uniform(-0.25, 0.25), rng.uniform(0, TAU)),
                rng.uniform(0.6, 0.85),
            )
            boxes.append(copy_of(kind, collection, frame @ local))
    return {
        "objects": [body, roof_body, awning_body, lining_body, display_body, text, *boxes],
        "smoke": smoke,
        "sign_bulbs": sign_bulbs,
    }
