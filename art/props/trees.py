"""Trees of the wider island, seen from 20 metres and more: round ones in three colours, pines and shrubs."""

import functools
import math

from mathutils import Vector

from kit.palette import BLOSSOM, LEAF
from kit.shaping import TAU, Shape, mix, source, srgb
from props.plants import leaf_card, leafy_crown

# Leaves from the shaded underside to the sunny top, then what shows between them.
BLOOMS = {
    "pink": ([0xB9547C, 0xE0789A, BLOSSOM, 0xFBC3CC, 0xFFE0DC], 0xDB7F9C),
    "peach": ([0xC0623C, 0xE48C54, 0xFFBE80, 0xFFD8A4, 0xFFEDCB], 0xE8A06A),
    "teal": ([0x2C7C78, 0x46A095, 0x74CDB6, 0xA4E2CD, 0xD2F4E6], 0x459C92),
}
_LOBES = [
    ((0.0, 0.0, 3.0), 1.2), ((-0.95, -0.25, 2.55), 0.85), ((0.98, -0.1, 2.65), 0.88), ((0.1, 0.75, 2.8), 0.85),
    ((0.15, -0.75, 2.55), 0.75), ((0.3, -0.2, 3.75), 0.72),
]  # fmt: skip


@functools.cache
def trunk():
    made = Shape("small-trunk", seed=90)
    bark = 0x7A5644

    def barked(v):
        return mix(srgb(0x59392F), srgb(bark), min(1, max(0, v.z / 1.2)))

    made.tube([(0, 0, -0.2), (0.02, 0, 0.2), (0.08, 0, 1.0), (0, 0, 2.2)], [0.34, 0.22, 0.16, 0.13], "wood", barked, detail=9, steps=3)
    for x, y in ((-0.7, -0.15), (0.72, -0.1), (0.1, 0.6)):
        made.tube([(0.04, 0, 1.25), (x * 0.5, y * 0.5, 1.7), (x, y, 2.3)], [0.1, 0.07, 0.04], "wood", bark, detail=6, steps=2)
    return source(made)


def crown(colour, seed, leaves):
    """Its name makes the exporter keep the light of every single leaf, so there are few and large ones."""
    made = Shape(f"round-tree-crown-{colour}-{seed}", seed=seed)
    shades, core = BLOOMS[colour]
    leafy_crown(made, _LOBES, leaves, 0.33, 0.85, shades, core, core_detail=8)
    return source(made)


@functools.cache
def pine():
    """Tiers of drooping boughs around a dark core."""
    made = Shape("pine", seed=91)
    rng = made.random
    made.tube([(0, 0, -0.25), (0, 0, 1.4)], [0.24, 0.17], "wood", srgb(0x5E4438), detail=8)
    deep, tiers = srgb(0x1E4F48), 8
    for tier in range(tiers):
        low, reach = 0.85 + tier * 0.64, 1.72 * (1 - tier / (tiers + 0.35))
        made.lathe([(reach * 0.66, low + 0.02), (0, low + 1.05)], (0, 0, 0), "leaf", deep, detail=9)
        tip = mix(srgb(0x3C8F6C), srgb(0x86C47C), tier / (tiers - 1))
        for ring, (count, out_at, lift) in enumerate(((15, 0.45, 0.16), (11, 0.22, 0.46))):
            count = max(5, round(count * (0.45 + 0.55 * reach / 1.72)))
            for k in range(count):
                a = (k + 0.5 * ring + 0.37 * tier) / count * TAU + rng.uniform(-0.12, 0.12)
                out, side = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
                size = reach * (0.6 if ring == 0 else 0.58) * rng.uniform(0.88, 1.12)
                verts, faces = leaf_card(size, 0.72 if tier < 6 else 0.6, rng)
                along = (out + Vector((0, 0, -0.42 - 0.2 * ring))).normalized()
                up = side.cross(along) * -1
                foot = out * reach * out_at + Vector((0, 0, low + lift * (0.6 + reach * 0.4)))
                soft = (out * 0.75 + Vector((0, 0, 0.55))).normalized()
                bright = made.vary(tip, 0.1)
                made.add(
                    [foot + along * v.x + side * v.y + up * v.z for v in verts],
                    faces,
                    "leaf",
                    lambda v, foot=foot, size=size, bright=bright: mix(deep, bright, 0.3 + 0.7 * min(1, (v - foot).length / size)),
                    hulls=[soft] * len(verts),
                )
    return source(made)


@functools.cache
def shrub_kinds():
    """Low round bushes for the far lawns, with fewer leaves than the corner's. All copies of one share its leaves."""
    kinds = []
    for seed, lobes in enumerate(
        [
            [((0, 0, 0.36), 0.52), ((0.46, -0.08, 0.26), 0.38), ((-0.42, 0.05, 0.28), 0.4)],
            [((0, 0, 0.44), 0.5), ((-0.34, -0.1, 0.26), 0.38)],
        ]
    ):
        made = Shape(f"shrub-{seed}", seed=95 + seed)
        leafy_crown(made, lobes, 190, 0.25, 0.75, [0x2F5F36, 0x4A8A42, LEAF, 0x8CC25C, 0xB5D96E], 0x2B5232, core_detail=8)
        kinds.append(source(made))
    return kinds
