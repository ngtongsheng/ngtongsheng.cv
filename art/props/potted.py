"""Flowers in pots and wooden planters, and the row of pots along the road by the shops."""

import math

from mathutils import Matrix, Vector

from kit.palette import DARK_WOOD, WOOD
from kit.shaping import TAU, copy_of, srgb, transform
from land import layout
from props import plants

# Green, pink and peach, as the old row had.
BLOOMS = ("trailing", "coral", "mustard", "white")


def blooms(collection, at, rng, kind=None, size=1.0, spread=0.09, count=4):
    """A clump of flowers. `at` is a matrix."""
    kinds = plants.flower_kinds()
    for k in range(count):
        a = k / count * TAU + rng.uniform(-0.3, 0.3)
        out = spread * (0.0 if k == 0 else 1.0)
        local = transform(
            (math.cos(a) * out, math.sin(a) * out, 0),
            (rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), rng.uniform(0, TAU)),
            size * rng.uniform(0.85, 1.1),
        )
        # The last of a clump is the green filler that hangs out of it.
        name = "trailing" if k == count - 1 > 0 else (kind or rng.choice(BLOOMS[1:]))
        copy_of(kinds[name], collection, at @ local)


def window_box(collection, frame, opening, front, rng):
    """Fills the box that `walls.window` hangs under `opening` on a wall at depth `front`."""
    left, right, low, _ = opening
    wide = right - left - 0.04
    count = round(wide / 0.085)
    for i in range(count):
        x = (left + right - wide) / 2 + wide * i / (count - 1) + rng.uniform(-0.03, 0.03)
        spot = frame @ Vector((x, front - 0.24 + rng.uniform(-0.07, 0.03), low - 0.12))
        blooms(collection, Matrix.Translation(spot), rng, kind="trailing" if i % 4 == 1 else None, size=0.75, spread=0.0, count=1)


def herb_box(collection, frame, opening, rng):
    """Mostly green, for the box under a kitchen window. Returns the plants. The wall is at y 0 of `frame`."""
    left, right, low, _ = opening
    kinds = plants.flower_kinds()
    out = []
    for i in range(9):
        spot = ((left + 0.06) + (right - left - 0.12) * i / 8, -0.24 + rng.uniform(-0.05, 0.03), low - 0.12)
        kind = "plum" if i % 4 == 2 else "white" if i % 4 == 0 else "trailing"
        out.append(copy_of(kinds[kind], collection, frame @ transform(spot, (rng.uniform(0, 0.25), 0, rng.uniform(0, TAU)), rng.uniform(0.75, 0.95))))
    return out


def planter(shape, collection, frame, at, width, rng):
    """A plank box full of flowers. The box is part of `shape`, which stands in `frame`."""
    x, y, z = at
    for k in range(2):
        shape.box((width, 0.3, 0.135), (x, y, z + 0.07 + k * 0.14), "wood", shape.vary(WOOD, 0.14), bevel=0.02, wobble=0.008)
    for side in (-1, 1):
        shape.box((0.07, 0.34, 0.34), (x + side * width / 2, y, z + 0.17), "wood", shape.vary(DARK_WOOD, 0.1), bevel=0.015)
    shape.box((width - 0.06, 0.24, 0.05), (x, y, z + 0.28), "satin", srgb(0x3B2A22), bevel=0.01)
    count = max(2, round(width / 0.2))
    for i in range(count):
        spot = frame @ Vector((x - width / 2 + width * (i + 0.5) / count, y + rng.uniform(-0.05, 0.05), z + 0.28))
        blooms(collection, Matrix.Translation(spot), rng, size=0.62, spread=0.07, count=3)


def road_pots(collection, rng, kept_free, count=14, start=-6.2, end=9.4):
    """Terracotta pots on the shops' side of the road, with a gap at each x in `kept_free`: doors, and feet."""
    pot = plants.pot()
    line = [p for p in layout.ROAD_LINE if start - 1 < p.x < end + 1 and -36 < p.y < -20]
    line.sort(key=lambda p: p.x)
    spots, step = [], 0.05
    for a, b in zip(line, line[1:]):
        along = (b - a).normalized()
        north = Vector((-along.y, along.x))
        for k in range(max(1, round((b - a).length / step))):
            spot = a.lerp(b, k * step / (b - a).length) + north * (layout.ROAD_HALF + 0.42)
            if start <= spot.x <= end and all(abs(spot.x - x) > 0.75 for x in kept_free):
                if all(math.dist(spot, lamp[:2]) > 0.55 for lamp in layout.LAMPS):
                    spots.append(spot)
    lengths = [0.0]
    for a, b in zip(spots, spots[1:]):
        gap = (b - a).length
        lengths.append(lengths[-1] + (gap if gap < 0.4 else 0.0))
    for i in range(count):
        goal = min(lengths[-1], max(0.0, lengths[-1] * (i + 0.5) / count + rng.uniform(-0.28, 0.28)))
        spot = next(s for s, far in zip(spots, lengths) if far >= goal)
        x, y = spot.x + rng.uniform(-0.05, 0.05), spot.y + rng.uniform(-0.16, 0.16)
        base = Matrix.Translation((x, y, layout.height(x, y) - 0.02))
        copy_of(pot, collection, base @ transform(turn=(0, 0, rng.uniform(0, TAU)), scale=rng.uniform(0.9, 1.22)))
        blooms(collection, base @ Matrix.Translation((0, 0, 0.3)), rng, kind=BLOOMS[1 + i % 3], size=0.8, spread=0.08)
