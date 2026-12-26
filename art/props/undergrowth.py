"""Small wild things that stand around in numbers: mushrooms, reeds, lily pads and hanging plants."""

import functools
import math

from mathutils import Vector

from kit.palette import BLOSSOM, CORAL, CREAM, WHITE
from kit.shaping import TAU, Shape, mix, source, srgb
from props.plants import leaf_card

PAD_RADIUS = 0.36


@functools.cache
def mushroom():
    made = Shape("mushroom", seed=80)
    made.lathe([(0.085, -0.03), (0.06, 0.1), (0.055, 0.24)], (0, 0, 0), "satin", srgb(0xFFF2DF), detail=9)
    made.lathe([(0.05, 0.21), (0.2, 0.2), (0.215, 0.24), (0.17, 0.33), (0.09, 0.385), (0, 0.4)], (0, 0, 0), "satin", srgb(0xE2574C), detail=14)
    for k in range(6):
        a, r = k * 1.9, 0.07 if k % 3 == 0 else 0.15
        made.ball((0.03, 0.03, 0.014), (math.cos(a) * r, math.sin(a) * r, 0.392 if r < 0.1 else 0.352), "satin", srgb(WHITE), detail=6)
    return source(made)


@functools.cache
def reeds():
    made = Shape("reeds", seed=81)
    rng = made.random
    for _ in range(13):
        a = rng.uniform(0, TAU)
        out = Vector((math.cos(a), math.sin(a), 0))
        foot, tall = out * rng.uniform(0.0, 0.2), rng.uniform(0.7, 1.25)
        side = Vector((-out.y, out.x, 0)) * rng.uniform(0.022, 0.034)
        bend = out * tall * rng.uniform(0.1, 0.3)
        rows = [foot - Vector((0, 0, 0.35)), foot + bend * 0.3 + Vector((0, 0, tall * 0.55)), foot + bend + Vector((0, 0, tall))]
        verts = [rows[0] - side, rows[0] + side, rows[1] - side, rows[1] + side, rows[2]]
        soft = (out * 0.5 + Vector((0, 0, 1))).normalized()
        made.add(
            verts, [[0, 1, 3, 2], [2, 3, 4]], "leaf", lambda v: mix(srgb(0x5C9450), srgb(0xB9D472), min(1, max(0, v.z))), hulls=[soft] * 5
        )
    for x, y, tall in ((0.06, -0.04, 1.35), (-0.1, 0.05, 1.15), (0.02, 0.12, 1.5)):
        made.tube([(x, y, -0.3), (x * 1.6, y * 1.6, tall)], 0.012, "leaf", srgb(0x7E9A50), detail=4)
        made.lathe([(0, 0), (0.042, 0.03), (0.042, 0.24), (0, 0.28)], (x * 1.55, y * 1.55, tall - 0.24), "satin", srgb(0x7A4A2E), detail=7)
    return source(made)


@functools.cache
def lily_pads():
    """A bare pad and one with a flower. They lie on the water: z 0 is its surface."""
    kinds = []
    for name in ("lily-pad", "lily-pad-flower"):
        pad = Shape(name, seed=82)
        ring = [0.35 + k / 11 * (TAU - 0.5) for k in range(12)]
        verts = [(0, 0, 0.02), *[(math.cos(a) * PAD_RADIUS, math.sin(a) * PAD_RADIUS, 0.035) for a in ring]]
        verts += [(math.cos(a) * 0.35, math.sin(a) * 0.35, 0.0) for a in ring]
        faces = [[0, k, k + 1] for k in range(1, 12)] + [[k + 12, k + 13, k + 1, k] for k in range(1, 12)]
        pad.add(verts, faces, "satin", lambda v: mix(srgb(0x4E9A58), srgb(0x8CCB72), min(1, Vector(v).length / PAD_RADIUS)))
        if name.endswith("flower"):
            for tier, (count, reach, rise) in enumerate(((8, 0.17, 0.07), (6, 0.12, 0.13))):
                for k in range(count):
                    a = k / count * TAU + tier * 0.4
                    out, side = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
                    tip = out * reach + Vector((0, 0, rise + 0.04))
                    middle = out * reach * 0.55 + Vector((0, 0, 0.05 + rise * 0.4))
                    pad.add([(0, 0, 0.04), middle - side * 0.045, tip, middle + side * 0.045], [[0, 1, 2, 3]], "satin", srgb([0xFFB7D5, 0xFFE3EE][tier]))
            pad.ball(0.035, (0, 0, 0.1), "satin", srgb(0xF7C04E), detail=6)
        kinds.append(source(pad))
    return kinds


@functools.cache
def vine_kinds():
    """Tresses that hang down from the origin on the side of +X."""
    kinds = {}
    greens = [0x3F7F46, 0x5FA548, 0x86BE58]
    for seed, (name, bloom) in enumerate((("green", greens), ("pink", [0xE57F9E, BLOSSOM, CORAL]), ("cream", [0xFFD9A0, CREAM, WHITE]))):
        vine = Shape(f"vine-{name}", seed=85 + seed)
        rng = vine.random
        for strand in range(4):
            across, long = (strand - 1.5) * 0.2, rng.uniform(0.7, 1.65)
            for k in range(int(long / 0.17)):
                down = k * 0.17
                # Out over the lip first, then straight down.
                spot = Vector((0.04 + 0.3 * min(1.0, down * 2.2) ** 0.7, across + rng.uniform(-0.09, 0.09), 0.1 - down))
                verts, faces = leaf_card(rng.uniform(0.2, 0.31) * (1 - 0.35 * down / long), 0.8, rng)
                swing = rng.uniform(-1.0, 1.0)
                along = Vector((rng.uniform(0.15, 0.6), swing * 0.7, -1)).normalized()
                # The upper side of each leaf faces out, or its light would be baked from behind.
                side = Vector((1, 0, 0.3)).cross(along).normalized()
                lift = along.cross(side)
                soft = Vector((1, swing * 0.3, 0.5)).normalized()
                flower = name != "green" and rng.random() < 0.45
                shade = vine.vary(rng.choice(bloom if flower else greens), 0.1)
                vine.add([spot + along * v.x + side * v.y + lift * v.z for v in verts], faces, "leaf", shade, hulls=[soft] * len(verts))
        kinds[name] = source(vine)
    return kinds
