"""What villagers wear and carry. Hats sit on the head's own frame; the rest is held or worn on the body."""

import math

from mathutils import Vector, noise

from kit.palette import COFFEE, CORAL, MUSTARD, TEAL, TERRACOTTA, WHITE, WOOD
from kit.shaping import TAU, Shape, mix, smoothstep, srgb

STRAW = 0xEBC677


def _sheet(shape, rows, thickness, kind, colour):
    """A cloth or card from rows of points, with a back a little behind the front so it never looks like paper."""
    across = len(rows[0])
    verts = [point for row in rows for point in row]
    verts += [(x, y + thickness, z) for x, y, z in verts]
    back = len(verts) // 2
    faces = []
    for k in range(len(rows) - 1):
        for i in range(across - 1):
            q = [k * across + i, k * across + i + 1, (k + 1) * across + i + 1, (k + 1) * across + i]
            faces += [q, [back + j for j in reversed(q)]]
    last = (len(rows) - 1) * across
    edge = [*range(across), *((k + 1) * across - 1 for k in range(1, len(rows)))]
    edge += [*(last + i for i in range(across - 2, -1, -1)), *(k * across for k in range(len(rows) - 2, 0, -1))]
    for a, b in zip(edge, [*edge[1:], edge[0]]):
        faces.append([b, a, back + a, back + b])
    shape.add(verts, faces, kind, colour)


def apron(front):
    """Bib, pocket and a heart like the one on the cafe's roof. `front` finds points on the bare torso."""
    shape = Shape("apron", 211)
    teal, seam = srgb(TEAL), srgb(0x2F9C92)

    def at(u, z, out):
        wide = 0.1 if z > 0.72 else 0.1 + 0.085 * smoothstep(0.72, 0.62, z) if z > 0.62 else 0.185 + (0.62 - z) * 0.14
        # Below the hips the cloth hangs free instead of following the legs.
        held = max(z, 0.6)
        x = u * wide
        y = front(min(max(x, -0.172), 0.172), held).y - 0.012 - out - (0.6 - z) * 0.05 * (z < 0.6)
        return (x, y + 0.015 * math.sin(u * 7) * smoothstep(0.55, 0.32, z), z)

    heights = [0.3, 0.33, 0.42, 0.51, 0.59, 0.64, 0.68, 0.715, 0.78, 0.86, 0.895]
    rows = [[at(i / 4 - 1, z, 0) for i in range(9)] for z in heights]

    def cloth(v):
        return seam if v.z < 0.32 or v.z > 0.88 else teal

    _sheet(shape, rows, 0.012, "fabric", cloth)
    pocket = [[at(u, z, 0.012) for u in (-0.42, -0.21, 0, 0.21, 0.42)] for z in (0.44, 0.5, 0.555)]
    _sheet(shape, pocket, 0.01, "fabric", srgb(0x37AEA2))
    outline = [
        (0.036 * math.sin(a) ** 3, 0.0024 * (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a)))
        for a in [k / 16 * TAU for k in range(16)]
    ]
    centre = 0.79
    heart = [front(0, centre, 0.024), *(front(x, centre + z, 0.021) for x, z in outline)]
    shape.add(heart, [[0, 1 + (k + 1) % 16, 1 + k] for k in range(16)], "fabric", srgb(CORAL))
    for side in (-1, 1):
        strap = [(side * 0.09, front(side * 0.09, 0.88).y - 0.012, 0.885), (side * 0.105, -0.055, 0.985), (side * 0.07, 0.05, 1.01)]
        shape.tube(strap, 0.014, "fabric", seam, detail=5, steps=3, flat=0.6)
        belt = [(side * 0.172, front(side * 0.172, 0.65).y, 0.65), (side * 0.203, 0.03, 0.655), (side * 0.115, 0.165, 0.66), (0, 0.188, 0.66)]
        shape.tube(belt, 0.013, "fabric", seam, detail=5, steps=3)
    return shape


def mug():
    """Origin in the middle of its foot. Coloured per copy; the coffee stays dark."""
    shape = Shape("mug", 212)
    clay = (0.93, 0.93, 0.93)
    shape.lathe(
        [(0, 0), (0.044, 0), (0.053, 0.012), (0.055, 0.1), (0.051, 0.104), (0.046, 0.098), (0.046, 0.085)],
        (0, 0, 0),
        "ceramic",
        clay,
        detail=16,
    )
    shape.lathe([(0.046, 0.085), (0, 0.086)], (0, 0, 0), "gloss", srgb(COFFEE), detail=16)
    shape.ring(0.029, 0.0085, (-0.062, 0, 0.052), "ceramic", clay, turn=(math.pi / 2, 0, 0), detail=12, sides=6)
    return shape


def book():
    """Open toward the reader at +Y, its cover toward the viewer. Origin at the bottom of the spine."""
    shape = Shape("book", 213)
    cover, page = srgb(CORAL), srgb(0xFFF3DC)
    with shape.placed((0, 0, 0), (0.6, 0, 0)):
        for side in (-1, 1):
            with shape.placed((0, 0, 0), (0, 0, side * 0.3)):
                shape.box((0.15, 0.012, 0.215), (side * 0.077, 0, 0.107), "satin", cover, bevel=0.004)
                leaves = []
                for k in range(3):
                    z = 0.012 + k * 0.095
                    leaves.append(
                        [(side * x, 0.012 + 0.03 * math.sin(min(x / 0.14, 1) * math.pi) ** 0.7, z) for x in (0, 0.02, 0.05, 0.09, 0.12, 0.14)][:: -side]
                    )
                verts = [p for row in leaves for p in row]
                shape.add(
                    verts,
                    [[k * 6 + i, k * 6 + i + 1, (k + 1) * 6 + i + 1, (k + 1) * 6 + i] for k in range(2) for i in range(5)],
                    "satin",
                    page,
                )
                shape.box((0.138, 0.024, 0.19), (side * 0.071, 0.012, 0.107), "satin", srgb(0xEAD9BC), bevel=0.003)
        shape.box((0.024, 0.014, 0.215), (0, -0.003, 0.107), "satin", srgb(0xC9503E), bevel=0.004)
        with shape.placed((0, 0, 0), (0, 0, 0.3)):
            shape.box((0.085, 0.006, 0.045), (0.08, -0.007, 0.15), "satin", srgb(WHITE), bevel=0.002)
        with shape.placed((0, 0, 0), (0, 0, -0.3)):
            shape.ball((0.035, 0.006, 0.035), (-0.08, -0.007, 0.115), "satin", srgb(MUSTARD), detail=12)
    return shape


def paints(brush_hand, palette_hand):
    """A loaded brush in one hand and a palette on the other, in the body's frame."""
    shape = Shape("paints", 214)
    x, y, z = brush_hand
    tip = (x + 0.05, y - 0.11, z + 0.2)

    def along(t):
        return tuple(a + (b - a) * t for a, b in zip((x - 0.025, y + 0.055, z - 0.1), tip))

    shape.tube([along(0), along(0.45), along(0.75)], [0.007, 0.012, 0.009], "wood", srgb(0xD99A55), detail=7, steps=2)
    shape.tube([along(0.75), along(0.84)], [0.0105, 0.012], "metal", srgb(0xDCE3EC), detail=8)
    shape.tube([along(0.84), along(0.93), along(1.0)], [0.013, 0.017, 0.003], "satin", srgb(CORAL), detail=8, steps=2)
    x, y, z = palette_hand
    with shape.placed((x + 0.02, y - 0.045, z + 0.052), (0.42, 0.12, 0.15)):
        rim = []
        for k in range(20):
            a = k / 20 * TAU
            r = 1 - 0.3 * math.exp(-(((a - 4.4) / 0.35) ** 2))
            rim.append((math.cos(a) * 0.155 * r, math.sin(a) * 0.115 * r))
        verts = [(0, 0, h) for h in (0.007, -0.007)] + [(px, py, h) for h in (0.007, -0.007) for px, py in rim]
        faces = []
        for k in range(20):
            n = (k + 1) % 20
            faces += [[0, 2 + k, 2 + n], [1, 22 + n, 22 + k], [2 + k, 22 + k, 22 + n, 2 + n]]
        shape.add(verts, faces, "wood", srgb(0xD9A566))
        for k, dab in enumerate((CORAL, MUSTARD, TEAL, WHITE, 0x8C6BC0)):
            a = 0.35 + k * 0.62
            shape.ball(
                (0.026, 0.021, 0.012), (math.cos(a) * 0.105, math.sin(a) * 0.072, 0.009), "satin", srgb(dab), detail=8
            )
    return shape


def seedling(hand):
    """A clay pot with a young plant, standing on the palm."""
    shape = Shape("seedling", 215)
    x, y, z = hand
    clay = srgb(TERRACOTTA)
    with shape.placed((x, y - 0.02, z + 0.035)):
        shape.lathe(
            [(0, 0), (0.042, 0), (0.058, 0.075), (0.067, 0.077), (0.069, 0.1), (0.058, 0.102), (0.055, 0.088)],
            (0, 0, 0),
            "plaster",
            clay,
            detail=14,
        )
        shape.lathe([(0.056, 0.088), (0, 0.094)], (0, 0, 0), "satin", srgb(0x4A3226), detail=14)
        shape.tube([(0, 0, 0.09), (0.004, 0, 0.15), (0, 0, 0.215)], 0.006, "satin", srgb(0x5C9440), detail=5, steps=2)
        for k, (lift, long) in enumerate(((0.14, 0.085), (0.155, 0.085), (0.19, 0.075), (0.2, 0.07), (0.215, 0.055))):
            a = 0.4 + k * 2.5
            with shape.placed((0, 0, lift), (0, -0.55 - 0.08 * k, a)):
                shape.ball((long * 0.55, 0.026, 0.008), (long * 0.6, 0, 0), "satin", shape.vary(0x7DBB4C, 0.12), detail=8)
    return shape


def beret():
    """Coloured per copy. Slouches over one ear."""
    shape = Shape("beret", 216)

    def felt(v):
        rim = smoothstep(0.03, 0.0, abs(v.z - 0.185 - v.x * 0.2))
        return (0.95 - 0.18 * rim,) * 3

    with shape.placed((0, 0, 0), (-0.05, 0.0, 0)):
        shape.sculpt(
            [
                ("ball", (-0.045, 0.045, 0.275), (0.325, 0.31, 0.105), (0, -0.2, 0)),
                ("ball", (0, 0.05, 0.215), (0.305, 0.283, 0.07), (0, -0.1, 0)),
            ],
            "fabric", felt, voxel=0.016, smooth=5, triangles=620,
        )  # fmt: skip
        shape.tube([(-0.05, 0.04, 0.37), (-0.055, 0.035, 0.425)], [0.016, 0.011], "fabric", (0.85,) * 3, detail=6)
    return shape


def _batter(shape, first, amount):
    """The kit's `wobble` differs from run to run (mathutils.noise.noise_vector does), so the export would too."""
    offsets = [Vector(o) for o in ((3, 0, 0), (0, 7, 0), (0, 0, 11))]
    for i in range(first, len(shape.verts)):
        spot = shape.verts[i]
        shape.verts[i] = spot + Vector([noise.noise(spot * 6 + o) for o in offsets]) * amount


def straw_hat():
    """Wide and a little battered, with a coral ribbon."""
    shape = Shape("straw-hat", 217)
    pale, deep = srgb(STRAW), srgb(0xC4934A)

    def plait(v):
        r = math.hypot(v.x, v.y)
        ring = 0.5 + 0.5 * math.sin((r * 150) if v.z < 0.03 else v.z * 150)
        return mix(pale, deep, 0.4 * ring + 0.25 * smoothstep(0.42, 0.47, r))

    with shape.placed((0.01, 0.03, 0.18), (-0.15, 0.04, 0), (1.09, 1.09, 1.0)):
        first = len(shape.verts)
        shape.lathe(
            [(0.295, -0.006), (0.36, -0.022), (0.42, -0.03), (0.475, -0.022), (0.478, -0.01), (0.42, -0.016),
             (0.36, -0.006), (0.312, 0.012), (0.307, 0.08), (0.3, 0.15), (0.272, 0.21), (0.2, 0.24), (0, 0.245)],
            (0, 0, 0), "satin", plait, detail=28,
        )  # fmt: skip
        _batter(shape, first, 0.02)
        shape.lathe(
            [(0.318, 0.01), (0.33, 0.018), (0.327, 0.068), (0.31, 0.076)],
            (0, 0, 0),
            "fabric",
            srgb(CORAL),
            detail=28,
        )
    return shape
