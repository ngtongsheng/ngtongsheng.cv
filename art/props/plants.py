"""Tree, bushes, grass and flowers. Leaf cards take their normals from the crown behind them, so crowns shade softly."""

import functools
import math

from mathutils import Vector

from kit.palette import BLOSSOM, LEAF, MUSTARD, TERRACOTTA
from kit.shaping import TAU, Shape, mix, source, srgb


def _direction(rng):
    z = rng.uniform(-1, 1)
    a = rng.uniform(0, TAU)
    r = math.sqrt(1 - z * z)
    return Vector((math.cos(a) * r, math.sin(a) * r, z))


def leaf_card(size, wide, rng):
    """A cupped leaf with a round outline: four triangles, base at the origin, tip along +X."""
    droop = rng.uniform(0.0, 0.2) * size
    half = size * wide / 2
    verts = [
        (0, 0, 0), (size * 0.32, half * 0.92, size * 0.1), (size * 0.72, half * 0.8, size * 0.06),
        (size, 0, -droop), (size * 0.72, -half * 0.8, size * 0.06), (size * 0.32, -half * 0.92, size * 0.1),
    ]  # fmt: skip
    return [Vector(v) for v in verts], [[0, 5, 1], [1, 5, 4], [1, 4, 2], [2, 4, 3]]


def leafy_crown(shape, lobes, count, size, wide, shades, core, core_detail=12):
    """Leaves over a hidden hull of lobes [(centre, radius)]. `shades` run from the underside to the sunny top."""
    rng = shape.random
    centre = sum((Vector(c) * r for c, r in lobes), Vector()) / sum(r for _, r in lobes)
    low = min(c[2] - r for c, r in lobes)
    high = max(c[2] + r for c, r in lobes)
    shades = [srgb(s) for s in shades]

    def shade(point, normal):
        k = 0.55 * (point.z - low) / (high - low) + 0.45 * (normal.z * 0.5 + 0.5) + rng.uniform(-0.1, 0.1)
        k = min(0.999, max(0.0, k)) * (len(shades) - 1)
        i = int(k)
        return mix(shades[i], shades[i + 1], k - i)

    for c, r in lobes:
        shape.ball(r * 0.86, c, "leaf", srgb(core), detail=core_detail, wobble=0.05)
    weights = [r * r for _, r in lobes]
    made = 0
    while made < count:
        c, r = rng.choices(lobes, weights)[0]
        out = _direction(rng)
        depth = rng.choice([1.0, 1.0, 0.93, 1.06])
        point = Vector(c) + out * r * depth
        if any((point - Vector(o)).length < q * 0.93 for o, q in lobes if (o, q) != (c, r)):
            continue
        made += 1
        soft = (out * 0.75 + (point - centre).normalized() * 0.45).normalized()
        verts, faces = leaf_card(size * rng.uniform(0.7, 1.25), wide, rng)
        lean = (out + _direction(rng) * 0.6).normalized()
        along = lean.cross(_direction(rng)).normalized()
        along = (along + Vector((0, 0, -0.25)) + out * 0.2).normalized()
        side = lean.cross(along).normalized()
        lift = along.cross(side)
        placed = [point + along * (v.x - size * 0.5) + side * v.y + lift * v.z for v in verts]
        colour = shade(point, soft)
        if depth < 1:
            colour = mix(colour, srgb(core), 0.5)
        shape.add(placed, faces, "leaf", colour, hulls=[soft] * len(placed))


def round_tree(collection, at):
    """The round blossom tree: leaning trunk, forked limbs and one big soft crown made of lobes."""
    trunk = Shape("round-tree-trunk", seed=31)
    bark = 0x7A5644

    def barked(v):
        return mix(srgb(0x59392F), srgb(bark), min(1, max(0, v.z / 1.2)))

    trunk.tube(
        [(0, 0, -0.15), (0.02, 0, 0.25), (0.1, 0, 1.0), (0.02, 0.05, 1.8), (0.1, 0, 2.5)],
        [0.36, 0.25, 0.19, 0.17, 0.14],
        "wood",
        barked,
        detail=14,
        steps=5,
    )
    for tip, start in (
        ((-1.0, -0.2, 2.9), 1.45),
        ((1.05, -0.3, 2.95), 1.6),
        ((0.2, 0.9, 3.0), 1.7),
        ((-0.2, -0.75, 3.2), 1.9),
    ):
        middle = ((tip[0]) * 0.5, tip[1] * 0.5, (start + tip[2]) / 2 - 0.1)
        trunk.tube([(0.05, 0.02, start), middle, tip], [0.12, 0.09, 0.05], "wood", bark, detail=9, steps=4)
    for k in range(5):
        a = k / 5 * TAU + 0.4
        reach = trunk.random.uniform(0.42, 0.62)
        trunk.tube(
            [
                (math.cos(a) * 0.12, math.sin(a) * 0.12, 0.3),
                (math.cos(a) * 0.3, math.sin(a) * 0.3, 0.06),
                (math.cos(a) * reach, math.sin(a) * reach, -0.08),
            ],
            [0.12, 0.09, 0.03],
            "wood",
            0x59392F,
            detail=8,
            steps=3,
        )
    trunk.finish(collection, at=at)

    crown = Shape("round-tree-crown", seed=32)
    lobes = [
        ((0.0, 0.0, 3.75), 1.3), ((-1.15, -0.25, 3.25), 0.95), ((1.2, -0.2, 3.35), 0.98), ((0.15, 0.95, 3.5), 1.0),
        ((-0.35, -0.95, 3.3), 0.85), ((0.6, -0.75, 4.25), 0.8), ((-0.7, 0.2, 4.45), 0.85), ((0.75, -0.9, 3.05), 0.62),
    ]  # fmt: skip
    leafy_crown(crown, lobes, 11000, 0.165, 0.85, [0xB9547C, 0xE0789A, BLOSSOM, 0xFBC3CC, 0xFFE0DC], 0xA84A70)
    crown.finish(collection, at=at, weighted=False)


@functools.cache
def bush_kinds():
    kinds = []
    for seed, lobes in enumerate(
        [
            [((0, 0, 0.32), 0.5), ((0.42, -0.08, 0.24), 0.36), ((-0.4, 0.05, 0.26), 0.38), ((0.08, -0.25, 0.5), 0.3)],
            [((0, 0, 0.42), 0.46), ((-0.3, -0.1, 0.24), 0.36), ((0.33, 0.02, 0.22), 0.32)],
        ]
    ):
        bush = Shape(f"bush-{seed}", seed=40 + seed)
        leafy_crown(bush, lobes, 950, 0.13, 0.7, [0x2F5F36, 0x4A8A42, LEAF, 0x8CC25C, 0xB5D96E], 0x2B5232)
        kinds.append(source(bush))
    return kinds


@functools.cache
def grass_kinds():
    kinds = []
    for seed in range(4):
        tuft = Shape(f"grass-{seed}", seed=50 + seed)
        rng = tuft.random
        root, tip = srgb(0x5F9440), srgb([0x8DBB52, 0xA2CC5E, 0xB4D468, 0xC9D873][seed])
        # A few tall blades in the middle of a wide spread of short ones: neighbours grow into each other, so the
        # lawn reads as one sward and not as separate tufts.
        for k in range(17):
            short = k >= 5
            a = rng.uniform(0, TAU)
            out = Vector((math.cos(a), math.sin(a), 0))
            base = out * (rng.uniform(0.06, 0.27) if short else rng.uniform(0.0, 0.14))
            tall, lean = rng.uniform(0.05, 0.1) if short else rng.uniform(0.09, 0.15), rng.uniform(0.02, 0.1)
            half = rng.uniform(0.011, 0.017)
            side = out.cross(Vector((0, 0, 1))).normalized()
            side = (side + out * rng.uniform(-0.6, 0.6)).normalized() * half
            middle = base + out * lean * 0.35 + Vector((0, 0, tall * 0.58))
            top = base + out * lean + Vector((0, 0, tall))
            verts = [
                base - side - Vector((0, 0, 0.03)),
                base + side - Vector((0, 0, 0.03)),
                middle - side * 0.8,
                middle + side * 0.8,
                top,
            ]
            faces = [[0, 1, 3, 2], [2, 3, 4]]
            if short:
                verts, faces = [verts[0], verts[1], top], [[0, 1, 2]]
            soft = (Vector((0, 0, 1)) + out * 0.25).normalized()
            tuft.add(
                verts,
                faces,
                "leaf",
                lambda v: mix(root, tip, min(1, max(0, v.z / 0.17))),
                hulls=[soft] * len(verts),
            )
        blades = source(tuft)
        # Blades that shade each other turn a lawn black; the sky still darkens their roots.
        blades.visible_shadow = False
        kinds.append(blades)
    return kinds


def _bloom(shape, at, petal, eye, size, petals=6):
    rng = shape.random
    lean = Vector((rng.uniform(-0.3, 0.3), rng.uniform(-0.5, 0.1), 1)).normalized()
    aim = lean.to_track_quat("Z", "Y").to_euler()
    with shape.placed(at, tuple(aim)):
        up = Vector((0, 0, 1))
        for k in range(petals):
            a = k / petals * TAU + rng.uniform(-0.1, 0.1)
            out = Vector((math.cos(a), math.sin(a), 0))
            side = Vector((-out.y, out.x, 0))
            verts = [
                out * size * 0.12, out * size * 0.6 + side * size * 0.33 + up * size * 0.16,
                out * size * 1.02 + up * size * 0.2, out * size * 0.6 - side * size * 0.33 + up * size * 0.16,
            ]  # fmt: skip
            inner, outer = shape.vary(mix(srgb(petal), srgb(0xB23A48), 0.25), 0.06), shape.vary(petal, 0.08)
            soft = (up + out * 0.35).normalized()
            shape.add(
                verts, [[0, 1, 2, 3]], "leaf", lambda v: mix(inner, outer, min(1, v.length / size)), hulls=[soft] * 4
            )
        shape.lathe([(size * 0.24, size * 0.04), (0, size * 0.26)], (0, 0, 0), "satin", srgb(eye), detail=6)


@functools.cache
def flower_kinds():
    """Small clumps, reused everywhere: three colours of bloom and a trailing green filler."""
    kinds = {}
    for seed, (name, petal, eye) in enumerate(
        [
            ("coral", 0xF27A62, 0xFFD27A),
            ("white", 0xFFF3E2, MUSTARD),
            ("mustard", 0xF7C04E, 0x9A5A2A),
            ("plum", 0x9A78C8, 0xFFE39A),
        ]
    ):
        clump = Shape(f"flowers-{name}", seed=60 + seed)
        rng = clump.random
        for k in range(3):
            a = k / 3 * TAU + rng.uniform(-0.4, 0.4)
            top = Vector((math.cos(a) * 0.075, math.sin(a) * 0.075, rng.uniform(0.2, 0.31)))
            clump.tube([(0, 0, -0.03), top * 0.55, top], 0.006, "leaf", srgb(0x4F8A3E), detail=3)
            _bloom(clump, top, petal, eye, rng.uniform(0.07, 0.092))
        _foliage(clump, 9, 0.12)
        kinds[name] = source(clump)
    trail = Shape("flowers-trailing", seed=66)
    _foliage(trail, 22, 0.14)
    kinds["trailing"] = source(trail)
    return kinds


def _foliage(shape, count, size):
    rng = shape.random
    for _ in range(count):
        a = rng.uniform(0, TAU)
        out = Vector((math.cos(a), math.sin(a), 0))
        verts, faces = leaf_card(size * rng.uniform(0.7, 1.1), 0.42, rng)
        rise = rng.uniform(0.3, 1.1)
        along = (out + Vector((0, 0, rise))).normalized()
        side = Vector((-out.y, out.x, 0))
        lift = along.cross(side)
        low = Vector((0, 0, rng.uniform(0.0, 0.05))) + out * 0.02
        soft = (Vector((0, 0, 1)) + out * 0.6).normalized()
        shape.add(
            [low + along * v.x + side * v.y + lift * v.z for v in verts],
            faces,
            "leaf",
            shape.vary(rng.choice([LEAF, 0x4A8A42, 0x7DB54F]), 0.12),
            hulls=[soft] * len(verts),
        )


@functools.cache
def pot():
    made = Shape("flower-pot", seed=70)
    made.lathe(
        [
            (0, 0),
            (0.12, 0),
            (0.13, 0.02),
            (0.17, 0.24),
            (0.195, 0.245),
            (0.2, 0.31),
            (0.175, 0.315),
            (0.165, 0.27),
            (0, 0.27),
        ],
        (0, 0, 0),
        "satin",
        srgb(TERRACOTTA),
        detail=18,
        wobble=0.006,
    )
    made.lathe([(0.166, 0.275), (0, 0.285)], (0, 0, 0), "satin", srgb(0x3B2A22), detail=12)
    return source(made)
