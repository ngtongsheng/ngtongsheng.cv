"""Built parts of a timber-framed house, shared by the cafe and the shops: walls with deep openings, beams, square
windows, stone foot, stone chimney and lanterns. All of them face -Y.
"""

import math

from mathutils import Vector, noise

from kit.palette import IRON, STONE, TERRACOTTA, TIMBER, WARM_LIGHT, WHITE, WOOD
from kit.shaping import TAU, mix, srgb

REVEAL = 0.2
# What the foot of a light wall weathers toward.
DAMP = 0xC9A27C


def wall(shape, width, height, openings, colour, reveal=REVEAL, damp=DAMP, cell=0.2):
    """A hand-trowelled wall in the X-Z plane facing -Y, with deep openings."""

    def cuts(low, high, marks):
        out = [low]
        for stop in [*sorted(m for m in set(marks) if low < m < high), high]:
            pieces = max(1, round((stop - out[-1]) / cell))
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
    dark = srgb(damp)

    def weathered(v):
        low = max(0.0, 1 - v.z / 0.9) * 0.55
        streak = max(0.0, noise.noise(Vector((v.x * 2.5, 0, v.z * 0.6)))) * 0.35
        return mix(base, dark, min(0.7, low + streak * 0.4))

    shape.add(verts, faces, "plaster", weathered)


def alcove(shape, opening, front, back, colour, margin=0.15):
    """The shallow room that shows through a window: `opening` is (left, right, low, high), `front` and `back` are depths."""
    left, right, low, high = opening
    left, right, low, high = left - margin, right + margin, low - margin, high + margin
    corners = [(x, y, z) for x in (left, right) for y in (front, back) for z in (low, high)]
    shape.add(corners, [[0, 4, 6, 2]], "wood", 0x9C6B45)
    shape.add(corners, [[1, 3, 7, 5], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]], "plaster", colour)


def beam(shape, size, at, turn=(0, 0, 0), colour=TIMBER):
    shape.box(size, at, "wood", shape.vary(colour, 0.1), turn=turn, bevel=0.025, rounds=1, cuts=3, wobble=0.022)


def plinth(shape, width, depth, door=None, rounds=2):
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
                rounds=rounds,
                wobble=0.018,
            )

    with shape.placed((0, -depth / 2, 0)):
        run(width, door)
    with shape.placed((0, depth / 2, 0), (0, 0, math.pi)):
        run(width)
    for side in (-1, 1):
        with shape.placed((side * width / 2, 0, 0), (0, 0, side * math.pi / 2)):
            run(depth)


def window(shape, opening, boxed=True, bars=True):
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
    if bars:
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


def chimney(shape, x, y, foot, top, rounds=2):
    z = foot
    row = 0
    while z < top:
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
                rounds=rounds,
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


def wall_lantern(shape, at):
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
