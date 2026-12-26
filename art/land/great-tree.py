"""The great tree on its hill: ridged trunk on flared roots with a lit door, pink and peach crown, lanterns and a swing.

The front faces -Y. Heights are above the ground at the middle of the trunk; the place and its turn are in layout.py.
"""

import functools
import math

from mathutils import Matrix, Vector, noise

from kit.joinery import arch
from kit.palette import BLOSSOM, CORAL, CREAM, IRON, STONE, TEAL, TIMBER, WARM_LIGHT, WHITE
from kit.shaping import TAU, Shape, copy_of, mix, smoothstep, source, srgb, transform
from kit.walls import lantern
from land import layout
from props import plants, undergrowth
from props.trees import BLOOMS

NAME = "great-tree"
FRONT = math.radians(270)
# A root on each side of the door, none in front of it.
ROOTS = [FRONT - math.radians(40), FRONT + math.radians(40), math.radians(22), math.radians(96), math.radians(166)]
ROOT_REACH = [2.7, 2.85, 3.0, 2.6, 3.05]
# (height, radius) of the bare trunk.
PROFILE = [(-0.7, 1.7), (0.0, 1.55), (0.5, 1.25), (1.3, 1.02), (2.6, 0.86), (3.8, 0.82), (4.6, 0.92), (5.3, 0.74), (5.7, 0.4)]
DOOR_Y = -1.34
DOOR_WIDE, DOOR_HIGH = 1.04, 1.9
BARK, BARK_DARK, BARK_LIGHT, MOSS = 0x8A5A42, 0x54352C, 0xB07E5C, 0x6F8C40

# (centre, radius): pads of blossom with sky and branches between them.
PINK_LOBES = [
    ((0.1, 0.1, 8.75), 1.5), ((-2.75, -0.3, 7.25), 1.45), ((2.85, 0.0, 7.4), 1.5), ((-3.8, -0.5, 5.75), 0.95),
    ((0.3, 2.1, 7.0), 1.45), ((-1.7, 1.1, 8.7), 1.05), ((1.0, -1.7, 6.55), 0.85),
]  # fmt: skip
PEACH_LOBES = [((-1.35, -1.0, 8.05), 0.95), ((1.9, -0.5, 8.75), 1.05), ((3.85, -0.4, 5.75), 0.95)]
# Small clumps that break up the round outline of the pads and lean from one toward the next.
PINK_TUFTS = [
    ((-1.15, -0.2, 9.35), 0.55), ((1.0, 0.5, 9.75), 0.5), ((-4.0, -0.4, 7.15), 0.55), ((-2.55, -0.9, 8.45), 0.6),
    ((-1.45, -0.4, 6.75), 0.5), ((3.95, -0.2, 8.05), 0.55), ((1.65, -0.6, 7.6), 0.55), ((-4.45, -0.6, 5.4), 0.45),
    ((3.4, -0.2, 8.75), 0.45), ((0.45, -0.9, 7.95), 0.6),
]  # fmt: skip
PEACH_TUFTS = [((-0.55, -1.2, 9.05), 0.55), ((4.35, -0.5, 6.55), 0.5), ((2.9, -0.8, 9.25), 0.45), ((-3.0, -1.2, 6.55), 0.45)]
# Lighter than the small round trees: the pads hang in their own shade.
PEACH = ([0xD0704A, 0xEE925A, 0xFBB070, 0xFFC890, 0xFFDEB4], 0xD8825A)
# The middle of each lantern's globe.
LANTERNS = [
    (-4.25, -0.8, 4.15), (-3.5, 0.5, 4.75), (-1.85, -1.9, 4.85), (-0.95, -1.75, 3.85), (0.35, -2.05, 4.7),
    (1.45, -1.85, 3.9), (2.45, -1.35, 4.95), (3.55, -1.1, 4.1), (4.3, 0.2, 4.55), (2.0, 1.3, 3.95),
]  # fmt: skip
SWING = (-2.8, -1.2)
# Top of the seat, as in layout.SEATS["swing-cat"].
SEAT = 1.5


def _bend(z):
    """How far the trunk's middle strays at this height."""
    return Vector((0.14 * math.sin(z * 0.75), 0.06 * math.sin(z * 1.1), 0))


def _ridge(a, z):
    """-1 in a groove of the bark to 1 on a ridge. The ridges twist as they climb."""
    twisted = a + z * 0.2
    wander = noise.noise(Vector((math.cos(twisted) * 1.7, math.sin(twisted) * 1.7, z * 0.9)))
    return math.sin(twisted * 13 + wander * 4.5)


def _radius(a, z):
    for (low, near), (high, far) in zip(PROFILE, PROFILE[1:]):
        if z <= high:
            break
    r = near + (far - near) * min(1, max(0, (z - low) / (high - low)))
    flare = sum(max(0.0, math.cos(a - root)) ** 10 for root in ROOTS)
    r += 0.62 * flare * max(0.0, 1 - z / 1.7) ** 2
    lump = noise.noise(Vector((math.cos(a) * 2.2, math.sin(a) * 2.2, z * 0.8 + 11)))
    r *= 1 + 0.05 * _ridge(a, z) + 0.09 * lump
    # A hollow in the front, for the door.
    front = max(0.0, math.cos(a - FRONT)) ** 5
    return r - 0.34 * front * (1 - smoothstep(1.9, 2.5, z))


def _bark(v):
    off = v - _bend(v.z)
    a = math.atan2(off.y, off.x)
    ridge = _ridge(a, v.z)
    colour = mix(srgb(BARK), srgb(BARK_DARK), max(0.0, -ridge))
    colour = mix(colour, srgb(BARK_LIGHT), max(0.0, ridge) * 0.55)
    moss = smoothstep(0.15, 0.5, noise.noise(v * 1.6)) * (1 - smoothstep(0.5, 1.5, v.z))
    return mix(colour, srgb(MOSS), moss * 0.85)


def _trunk(shape, ground):
    around, up = 66, 34
    verts, faces = [], []
    for i in range(up + 1):
        z = -0.7 + (5.7 + 0.7) * i / up
        for k in range(around):
            a = k / around * TAU
            r = _radius(a, z)
            verts.append(_bend(z) + Vector((math.cos(a) * r, math.sin(a) * r, z)))
    for i in range(up):
        for k in range(around):
            n = (k + 1) % around
            faces.append([i * around + k, i * around + n, (i + 1) * around + n, (i + 1) * around + k])
    faces.append([up * around + k for k in range(around)])
    shape.add(verts, faces, "wood", _bark)

    for i, (a, reach) in enumerate(zip(ROOTS, ROOT_REACH)):
        out = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-out.y, out.x, 0))

        def at(far, lift, aside=0.0, out=out, side=side):
            spot = out * far + side * aside
            return Vector((spot.x, spot.y, ground(spot.x, spot.y) + lift))

        bent = 0.22 if i % 2 else -0.2
        shape.tube(
            [out * 0.45 + Vector((0, 0, 1.6)), out * 1.35 + Vector((0, 0, 0.6)), at(2.05, 0.17, bent), at(reach, -0.08, bent * 0.4)],
            [0.3, 0.39, 0.23, 0.06],
            "wood",
            _bark,
            detail=8,
            steps=4,
        )
        # A thinner root forks off.
        shape.tube([at(1.5, 0.22, bent * 0.5), at(1.85, 0.05, -bent * 1.6), at(2.15, -0.12, -bent * 2.4)], [0.13, 0.08, 0.02], "wood", _bark, detail=7, steps=3)
    # Knots.
    for a, z, size in ((FRONT + 0.75, 2.75, 0.2), (FRONT - 0.85, 1.6, 0.14), (FRONT - 0.5, 3.9, 0.12)):
        r = _radius(a, z)
        spot = _bend(z) + Vector((math.cos(a) * r, math.sin(a) * r, z))
        shape.ring(size, size * 0.3, spot, "wood", srgb(BARK), turn=(math.pi / 2, 0, a + math.pi / 2), detail=14, sides=6, scale=(1, 1.4, 1))
        shape.ball((size * 0.8, size * 0.8, size * 1.1), spot - Vector((math.cos(a), math.sin(a), 0)) * size * 0.5, "wood", srgb(0x2E1D18), detail=10)


def _limb(shape, points, radii, detail=8):
    shape.tube(points, radii, "wood", shape.vary(BARK, 0.06), detail=detail, steps=5)


def _branches(shape):
    """From the head of the trunk into every pad of blossom."""
    top = Vector((0.0, 0.0, 4.5))
    for i, (centre, _) in enumerate([*PINK_LOBES, *PEACH_LOBES]):
        end = Vector(centre)
        start = top + Vector((end.x * 0.08, end.y * 0.08, shape.jitter(0.35)))
        middle = start.lerp(end, 0.5) + Vector((shape.jitter(0.25), shape.jitter(0.2), 0.3 if i % 2 else -0.15))
        high = end.z > 8
        _limb(shape, [start, middle, end], [0.26 if high else 0.3, 0.15, 0.05])
        # Twigs that leave the pad's underside, so the crown is seen to hang on wood.
        for side in (-1, 1):
            tip = end + Vector((side * shape.random.uniform(0.45, 0.85), shape.jitter(0.5), shape.random.uniform(-0.75, -0.2)))
            _limb(shape, [middle.lerp(end, 0.35), tip], [0.07, 0.02], detail=6)
    # The stem carries on up through the middle.
    _limb(shape, [(0.05, 0, 4.9), (-0.25, 0.1, 6.4), (0.25, 0.1, 7.5), (0.1, 0.1, 8.6)], [0.55, 0.32, 0.2, 0.1])
    # The swing's bough.
    _limb(shape, [(-0.4, -0.2, 3.9), (-1.6, -0.85, 5.05), (-2.8, -1.18, 5.3), (-3.75, -1.3, 5.6)], [0.32, 0.2, 0.15, 0.06])


def _door(shape):
    """A round headed door that stands open on a lit room, between two roots."""
    outline = arch(DOOR_WIDE, DOOR_HIGH, 14)
    shape.add([(x, DOOR_Y, z + 0.08) for x, z in outline], [list(range(len(outline)))[::-1]], "glow-room", lambda v: mix(srgb(0x301404), srgb(0x64360A), smoothstep(0.1, 1.6, v.z)))
    # Shelves and a stair seen against the light.
    for z, wide in ((0.95, 0.34), (1.3, 0.34)):
        shape.box((wide, 0.05, 0.05), (0.22, DOOR_Y - 0.03, z), "wood", srgb(0x6A3F2A), bevel=0.01)
        for k in range(3):
            shape.lathe([(0, 0), (0.035, 0), (0.045, 0.08), (0.02, 0.12), (0, 0.12)], (0.11 + k * 0.11, DOOR_Y - 0.03, z + 0.025), "ceramic", srgb([TEAL, CORAL, CREAM][k]), detail=8)
    for k in range(3):
        shape.box((0.3, 0.06, 0.07), (0.3 - k * 0.09, DOOR_Y - 0.03, 0.18 + k * 0.14), "wood", srgb(0x7A4A30), bevel=0.012)
    # Frame: a thick arch of wood, deep enough to meet the bark, and keystones round it.
    for y, thick, colour in ((DOOR_Y - 0.06, 0.11, TIMBER), (DOOR_Y + 0.14, 0.17, BARK_DARK)):
        shape.tube([(x, y, z + 0.08) for x, z in arch(DOOR_WIDE + thick, DOOR_HIGH + thick / 2, 14)], thick, "wood", shape.vary(colour, 0.06), detail=9)
    for k in range(9):
        a = math.pi * k / 8
        r = DOOR_WIDE / 2 + 0.22
        shape.box(
            (0.2, 0.2, 0.15), (-math.cos(a) * r, DOOR_Y, DOOR_HIGH - DOOR_WIDE / 2 + 0.08 + math.sin(a) * r),
            "stone", shape.vary(STONE, 0.14), turn=(0, a - math.pi / 2, 0), bevel=0.045, rounds=2, wobble=0.012,
        )  # fmt: skip
    # The door itself, swung out from the left jamb.
    with shape.placed((-DOOR_WIDE / 2 + 0.02, DOOR_Y - 0.1, 0.08), (0, 0, -math.radians(68))):
        planks, wide = 5, 0.9 / 5
        for i in range(planks):
            tall = 1.38 + 0.42 * math.sin(math.pi * (i + 0.5) / planks / 2 + math.pi / 4)
            shape.box((wide - 0.012, 0.07, tall), (wide * (i + 0.5), 0, tall / 2), "wood", shape.vary(0x7A4A36, 0.12), bevel=0.014)
        for z in (0.35, 1.25):
            shape.box((0.66, 0.02, 0.06), (0.36, -0.045, z), "metal", srgb(IRON), bevel=0.008)
        shape.ball(0.045, (0.74, -0.07, 0.85), "metal", srgb(0xD9A441), detail=8)
    # Step stones down to the lawn, and a mat.
    for k, (x, y, z, wide) in enumerate(((0.0, -1.6, 0.02, 1.45), (0.12, -2.05, -0.12, 1.05))):
        shape.box((wide, 0.52, 0.18), (x, y, z), "stone", shape.vary(STONE, 0.1), turn=(0, 0, shape.jitter(0.08)), bevel=0.07, rounds=2, cuts=3, wobble=0.035)
    shape.box((0.72, 0.36, 0.03), (0, -1.62, 0.125), "fabric", srgb(CORAL), bevel=0.012)
    shape.box((0.56, 0.22, 0.02), (0, -1.62, 0.145), "fabric", srgb(CREAM), bevel=0.008)
    # A lantern on an iron arm beside the door.
    shape.tube([(0.68, -1.2, 1.95), (0.92, -1.45, 2.08), (1.0, -1.55, 1.95)], 0.022, "metal", srgb(IRON), detail=6, steps=4)
    lantern(shape, (1.0, -1.55, 1.7), 0.95)


def _round_window(shape, a, z, size):
    r = _radius(a, z) + 0.03
    spot = _bend(z) + Vector((math.cos(a) * r, math.sin(a) * r, z))
    with shape.placed(spot, (0, 0, a - FRONT)):
        shape.lathe([(0, 0), (size, 0), (size, 0.08), (0, 0.08)], (0, 0.02, 0), "glow-room", srgb(WARM_LIGHT), turn=(math.pi / 2, 0, 0), detail=18)
        shape.ring(size + 0.04, 0.07, (0, -0.07, 0), "wood", srgb(TIMBER), turn=(math.pi / 2, 0, 0), detail=16, sides=6)
        shape.box((size * 2, 0.04, 0.045), (0, -0.09, 0), "wood", srgb(TIMBER), bevel=0.012)
        shape.box((0.045, 0.04, size * 2), (0, -0.09, 0), "wood", srgb(TIMBER), bevel=0.012)
        # A little shingled hood over it.
        for k in range(5):
            t = math.pi * (0.18 + 0.16 * k)
            shape.box(
                (0.2, 0.22, 0.05), (-math.cos(t) * (size + 0.14), -0.08, math.sin(t) * (size + 0.14)),
                "tile", shape.vary(CORAL, 0.1), turn=(0.25, t - math.pi / 2, 0), bevel=0.018,
            )  # fmt: skip


def _letter_box(shape, ground):
    x, y = 1.55, -1.85
    foot = ground(x, y)
    shape.tube([(x, y, foot - 0.1), (x + 0.02, y, foot + 0.75)], 0.045, "wood", srgb(TIMBER), detail=8)
    shape.box((0.36, 0.26, 0.24), (x, y, foot + 0.87), "satin", srgb(CORAL), turn=(0, 0, 0.2), bevel=0.08, rounds=3)
    shape.box((0.2, 0.01, 0.03), (x + 0.02, y - 0.135, foot + 0.9), "satin", srgb(0x3B2A22), turn=(0, 0, 0.2), bevel=0.003)
    shape.box((0.03, 0.02, 0.22), (x + 0.2, y + 0.03, foot + 1.0), "satin", srgb(CREAM), turn=(0, 0, 0.2), bevel=0.006)


def _bird_house(shape):
    x, y, z = 2.0, -0.75, 5.0
    shape.tube([(x, y, z + 0.3), (x - 0.05, y + 0.2, z + 1.2)], 0.016, "wood", srgb(0x8A6A4A), detail=5)
    shape.box((0.44, 0.36, 0.42), (x, y, z), "wood", srgb(TEAL), bevel=0.03)
    for side in (-1, 1):
        shape.box((0.36, 0.46, 0.06), (x + side * 0.13, y, z + 0.3), "wood", shape.vary(CORAL, 0.06), turn=(0, side * 0.7, 0), bevel=0.02)
    shape.lathe([(0, 0), (0.08, 0), (0.08, 0.02), (0, 0.02)], (x, y - 0.18, z + 0.02), "satin", srgb(0x2E1D18), turn=(math.pi / 2, 0, 0), detail=12)
    shape.tube([(x, y - 0.18, z - 0.1), (x, y - 0.3, z - 0.1)], 0.018, "wood", srgb(TIMBER), detail=6)


def _swing(shape):
    x, y = SWING
    rope = srgb(0xD9B57A)
    for side in (-0.4, 0.4):
        shape.tube([(x + side, y, 5.34), (x + side, y, SEAT - 0.02)], 0.028, "fabric", rope, detail=7)
        for z in (5.3, SEAT + 0.06):
            shape.ring(0.05, 0.024, (x + side, y, z), "fabric", rope, detail=10, sides=6)
    shape.box((1.06, 0.4, 0.09), (x, y, SEAT - 0.045), "wood", shape.vary(TIMBER, 0.08), bevel=0.025, cuts=3, wobble=0.01)
    shape.box((0.62, 0.34, 0.03), (x - 0.05, y, SEAT + 0.012), "fabric", srgb(TEAL), bevel=0.012)


@functools.cache
def _paper_lantern():
    """A ribbed paper globe with a cap and a tassel. The middle of the globe is its origin."""
    made = Shape("paper-lantern", seed=131)
    # The dimmer room glow: at the strength of a lamp the paper would burn out to white by night.
    made.ball((0.23, 0.23, 0.26), (0, 0, 0), "glow-room", srgb(0xD9781F), detail=10)
    for k in range(3):
        made.ring(0.232, 0.008, (0, 0, 0), "satin", srgb(0xC4553C), turn=(math.pi / 2, 0, k * math.pi / 3), detail=14, sides=3, scale=(1, 1.13, 1))
    for z, r in ((0.27, 0.11), (-0.27, 0.09)):
        made.lathe([(0, -0.035), (r, -0.035), (r * 0.9, 0.035), (0, 0.035)], (0, 0, z), "satin", srgb(CORAL), detail=10)
    made.tube([(0, 0, -0.3), (0, 0, -0.4)], 0.014, "satin", srgb(0xF0B64A), detail=5)
    made.lathe([(0, 0), (0.045, -0.02), (0.02, -0.14), (0, -0.15)], (0, 0, -0.39), "fabric", srgb(CORAL), detail=8)
    return source(made)


@functools.cache
def _petals():
    """A handful of fallen blossom."""
    made = Shape("fallen-petals", seed=132)
    rng = made.random
    for _ in range(11):
        a, r = rng.uniform(0, TAU), rng.uniform(0.02, 0.34)
        at = (math.cos(a) * r, math.sin(a) * r, rng.uniform(0.035, 0.09))
        made.ball((0.075, 0.055, 0.012), at, "satin", made.vary(rng.choice([BLOSSOM, 0xFBC3CC, 0xFFD8A4]), 0.05), turn=(rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3), rng.uniform(0, TAU)), detail=6)
    return source(made)


def _sprigs(shape, lobes, shades):
    """Loose leaves that stick out past each pad, so its edge is ragged against the sky and no pad reads as a ball."""
    rng = shape.random
    for centre, radius in lobes:
        for _ in range(round(9 * radius)):
            out = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1) - 0.25)).normalized()
            point = Vector(centre) + out * radius * rng.uniform(1.04, 1.16)
            for _ in range(3):
                along = (out + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1.2, 0.6)))).normalized()
                side = along.cross(out).normalized()
                lift = side.cross(along)
                verts, faces = plants.leaf_card(rng.uniform(0.2, 0.3), 0.86, rng)
                spot = point + Vector((rng.uniform(-0.09, 0.09), rng.uniform(-0.09, 0.09), rng.uniform(-0.09, 0.09)))
                placed = [spot + along * v.x + side * v.y + lift * v.z for v in verts]
                shape.add(placed, faces, "leaf", shape.vary(rng.choice(shades[1:4]), 0.08), hulls=[out] * len(placed))


def _crown(shape):
    for lobes, (shades, core) in (([*PINK_LOBES, *PINK_TUFTS], BLOOMS["pink"]), ([*PEACH_LOBES, *PEACH_TUFTS], PEACH)):
        plants.leafy_crown(shape, lobes, round(505 * sum(r * r for _, r in lobes)), 0.3, 0.86, shades, core, core_detail=10)
        _sprigs(shape, lobes, shades)


def build(collection):
    """Adds the tree at its place. Returns the lamps it lights at night, as (point, watts)."""
    place = layout.PLACES[NAME]
    turn = place["turn"]
    base = layout.placed(NAME)
    frame = Matrix.Translation(base) @ Matrix.Rotation(turn, 4, "Z")

    def ground(x, y):
        spot = frame @ Vector((x, y, 0))
        return layout.height(spot.x, spot.y) - base.z

    wood = Shape("great-trunk", seed=130)
    _trunk(wood, ground)
    _branches(wood)
    wood.finish(collection, at=base, turn=(0, 0, turn), crease=1.1)

    things = Shape("great-tree-things", seed=133)
    _door(things)
    _round_window(things, FRONT + math.radians(34), 2.95, 0.24)
    _round_window(things, FRONT - math.radians(30), 3.55, 0.19)
    _round_window(things, FRONT + math.radians(168), 2.45, 0.25)
    _round_window(things, FRONT - math.radians(118), 3.3, 0.19)
    _letter_box(things, ground)
    _bird_house(things)
    _swing(things)
    # The lanterns' strings, each on a twig of its own.
    lobes = [Vector(c) for c, _ in (*PINK_LOBES, *PEACH_LOBES)]
    for x, y, z in LANTERNS:
        hook = Vector((x, y, z + 1.05))
        near = min(lobes, key=lambda c: (c - hook).length)
        things.tube([(x, y, z + 0.28), hook], 0.014, "satin", srgb(0x4A3040), detail=5)
        things.tube([hook, hook.lerp(near, 0.5) + Vector((0, 0, 0.12)), near], [0.035, 0.05, 0.07], "wood", srgb(BARK), detail=6, steps=3)
    things.finish(collection, at=base, turn=(0, 0, turn))

    crown = Shape("round-tree-crown-great", seed=134)
    _crown(crown)
    crown.finish(collection, at=base, turn=(0, 0, turn), weighted=False)

    lamps = []
    globe = _paper_lantern()
    for i, spot in enumerate(LANTERNS):
        copy_of(globe, collection, frame @ transform(spot, (0, 0, i * 1.3)))
        lamps.append((frame @ Vector(spot), 17))

    rng = Shape("great-tree-scatter", seed=135).random
    mushroom, petals, flowers = undergrowth.mushroom(), _petals(), plants.flower_kinds()

    def stand(kind, x, y, size, lift=0.0):
        copy_of(kind, collection, frame @ transform((x, y, ground(x, y) + lift), (0, 0, rng.uniform(0, TAU)), size))

    for x, y, size in ((-1.5, -2.35, 1.2), (-1.85, -2.2, 0.75), (-1.3, -2.65, 0.6), (2.5, -0.7, 1.2), (2.75, -0.5, 0.8), (-2.7, 0.6, 1.1)):
        stand(mushroom, x, y, size)
    for x, y, colour in ((-0.9, -2.15, "white"), (-1.15, -2.4, "coral"), (0.95, -2.3, "mustard"), (1.9, -1.55, "white"), (-2.15, -1.05, "plum"), (-2.0, -1.4, "white"), (2.5, -1.5, "coral"), (0.8, -2.75, "plum")):
        stand(flowers[colour], x, y, rng.uniform(1.0, 1.35))
    for k in range(34):
        a, r = rng.uniform(0, TAU), rng.uniform(2.0, 4.4)
        x, y = math.cos(a) * r, math.sin(a) * r * 0.8 - 0.4
        stand(petals, x, y, rng.uniform(0.8, 1.25), 0.03)

    lamps += [
        (frame @ Vector((0, DOOR_Y - 0.35, 1.25)), 5),
        (frame @ Vector((1.0, -1.55, 1.7)), 14),
    ]
    return lamps
