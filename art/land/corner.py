"""Ground of the cafe corner: lawn, the sandy road, the forecourt and the rim of the floating island."""

import math

from mathutils import Matrix, Vector, noise

from kit.palette import STONE
from kit.shaping import TAU, Shape, copy_of, curve_through, mix, smoothstep, source, srgb, transform
from props import plants

ROAD = [(2.0, 11.5), (6.6, 8.6), (8.3, 4.6), (6.9, 0.6), (3.4, -2.5), (-1.6, -4.3), (-7, -5.2), (-14, -5.4)]
ROAD_HALF = 1.55
_CENTRE = [Vector((p.x, p.y)) for p in curve_through([(*p, 0) for p in ROAD], 10)]
# Sandy yard in front of the cafe: (x, y, radius).
YARD = [(-2.2, -1.5, 1.5), (-0.4, -2.0, 1.5), (0.6, -1.2, 1.2), (-3.8, -1.6, 1.1)]


def road_offset(x, y):
    """Signed distance from the road's centre line."""
    here = Vector((x, y))
    best = (1e9, 1)
    for a, b in zip(_CENTRE, _CENTRE[1:]):
        along = b - a
        t = min(1, max(0, (here - a).dot(along) / along.length_squared))
        gap = here - (a + along * t)
        best = min(best, (gap.length, 1 if along.cross(gap) > 0 else -1))
    return best[0] * best[1]


def sandiness(x, y):
    road = 1 - smoothstep(ROAD_HALF - 0.35, ROAD_HALF + 0.35, abs(road_offset(x, y)))
    yard = max(1 - smoothstep(r - 0.35, r + 0.35, math.hypot(x - cx, y - cy)) for cx, cy, r in YARD)
    return max(road, yard)


def rim(x, y):
    """1 on the island's edge, less inside."""
    a = math.atan2(y, x)
    wave = 1 + 0.05 * math.sin(a * 5 + 1) + 0.035 * math.sin(a * 9)
    return math.hypot((x - 0.8) / 13.5, (y + 1) / 11.8) / wave


def height(x, y):
    rolling = noise.noise(Vector((x * 0.16, y * 0.16, 3.1))) * 0.35 + noise.noise(Vector((x * 0.5, y * 0.5, 7))) * 0.08
    calm = min(1.0, math.hypot(x + 1.4, y - 1.0) / 9) ** 1.5
    knoll = 0.75 * math.exp(-(((x + 7.2) / 2.9) ** 2 + ((y - 4.2) / 2.9) ** 2))
    back = 0.55 * smoothstep(5.0, 9.5, y)
    sand = sandiness(x, y)
    ground = (rolling * calm + knoll + back) * (1 - 0.75 * sand) - 0.05 * sand
    edge = rim(x, y)
    if edge > 0.93 and y > -4:
        ground -= 5.5 * (edge - 0.93) ** 1.6 * 6
    return ground


def build(collection):
    step = 0.22
    xs = [-15 + i * step for i in range(int(30 / step) + 1)]
    ys = [-10 + i * step for i in range(int(21.4 / step) + 1)]
    shape = Shape("ground", seed=101)
    verts, faces, ids = [], [], {}
    for j, y in enumerate(ys):
        for i, x in enumerate(xs):
            if rim(x, y) < 1.12:
                ids[i, j] = len(verts)
                verts.append((x, y, height(x, y)))
    for j in range(len(ys) - 1):
        for i in range(len(xs) - 1):
            loop = [ids.get(k) for k in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]
            if None not in loop:
                faces.append(loop)
    # Darker than the blades on top of it, so the gaps between them read as depth.
    lawn, dry, deep = srgb(0x6E9A3E), srgb(0x93A848), srgb(0x5A8A36)

    def turf(v):
        patch = noise.noise(Vector((v.x * 0.35, v.y * 0.35, 1.7)))
        return mix(mix(lawn, dry, max(0, patch) * 0.9), deep, max(0, -patch) * 0.9)

    shape.add(verts, faces, "ground", turf)
    body = shape.finish(collection, weighted=False, crease=math.pi)
    road = body.data.attributes.new("road", "FLOAT", "POINT")
    road.data.foreach_set("value", [sandiness(v[0], v[1]) for v in verts])

    def rut(x, y):
        off = abs(road_offset(x, y))
        return max(0.0, 1 - abs(off - 0.62) / 0.24)

    track = body.data.attributes.new("track", "FLOAT", "POINT")
    track.data.foreach_set("value", [rut(v[0], v[1]) for v in verts])
    return body


def _pebbles():
    kinds = []
    for seed in range(4):
        stone = Shape(f"pebble-{seed}", seed=110 + seed)
        rng = stone.random
        size = (rng.uniform(0.2, 0.3), rng.uniform(0.15, 0.22), rng.uniform(0.11, 0.16))
        stone.box(
            size,
            (0, 0, size[2] * 0.25),
            "stone",
            stone.vary([STONE, 0xD8C7B4, 0xB9AEC2, 0xE2CFB8][seed], 0.05),
            bevel=0.05,
            wobble=0.035,
        )
        kinds.append(source(stone))
    return kinds


def _road_dash():
    """The road's worn centre line, laid as pale flat stones."""
    slab = Shape("road-dash", seed=115)
    slab.box((0.6, 0.13, 0.07), (0, 0, -0.018), "stone", srgb(0xF6E6C8), bevel=0.02, cuts=2, wobble=0.02)
    return source(slab)


def dress(collection, keep_clear, trodden=(), seed=2026):
    """Scatters stones, grass and flowers with a fixed seed.

    `keep_clear` and `trodden` hold (x, y, radius) circles. Only short grass grows in the trodden ones.
    """
    rng = Shape("scatter", seed).random
    pebbles, tufts, flowers = _pebbles(), plants.grass_kinds(), plants.flower_kinds()

    def outside(circles, x, y, margin=0.0):
        return all(math.hypot(x - cx, y - cy) > r + margin for cx, cy, r in circles)

    def is_clear(x, y, margin=0.0):
        return outside([*keep_clear, *trodden], x, y, margin)

    def put(kind, x, y, scale, lean=0.0, sink=0.0):
        spin = Matrix.Rotation(rng.uniform(0, TAU), 4, "Z")
        tilt = transform((x, y, height(x, y) - sink), (rng.uniform(-lean, lean), rng.uniform(-lean, lean), 0), scale)
        copy_of(kind, collection, tilt @ spin)

    # Kerb stones: loose runs with gaps, never a full border.
    for a, b in zip(_CENTRE, _CENTRE[1:]):
        along = (b - a).normalized()
        side = Vector((-along.y, along.x))
        for edge in (-1, 1):
            t = 0.0
            while t < (b - a).length:
                t += rng.uniform(0.24, 0.42)
                spot = a + along * t + side * edge * (ROAD_HALF + rng.uniform(-0.1, 0.14))
                run = noise.noise(Vector((spot.x * 0.45, spot.y * 0.45, 20 + edge)))
                if run < -0.08 or not is_clear(spot.x, spot.y, 0.1) or spot.y < -7.5 or rim(spot.x, spot.y) > 0.95:
                    continue
                if any(math.hypot(spot.x - cx, spot.y - cy) < r + 0.1 for cx, cy, r in YARD):
                    continue
                put(rng.choice(pebbles), spot.x, spot.y, rng.uniform(0.6, 1.15), 0.15, 0.02)
    for _ in range(70):
        x, y = rng.uniform(-9, 9), rng.uniform(-6.5, 6)
        if is_clear(x, y, 0.05) and 0.2 < sandiness(x, y) < 0.9:
            put(rng.choice(pebbles), x, y, rng.uniform(0.18, 0.42), 0.3, 0.0)

    # Lawn: thick where the camera looks, thin far away, always spilling a little over the sand's edge.
    placed = 0
    while placed < 2820:
        x, y = rng.uniform(-10.5, 10.5), rng.uniform(-7.4, 9.6)
        sand = sandiness(x, y)
        if sand > 0.5 or rim(x, y) > 0.99 or not outside(keep_clear, x, y):
            continue
        clumps = noise.noise(Vector((x * 0.9, y * 0.9, 5))) * 0.25 + 0.75
        if rng.random() > clumps * (1.0 if y < 1.5 else 0.5 if y < 4 else 0.22) + (0.4 if sand > 0.05 else 0):
            continue
        # The four greens drift over the lawn in wide patches instead of mixing evenly.
        patch = noise.noise(Vector((x * 0.32, y * 0.32, 9))) * 3.4 + 1.5 + rng.gauss(0, 0.7)
        height_here = 0.45 if not outside(trodden, x, y) else 0.85 + 0.45 * clumps * rng.random()
        put(tufts[min(3, max(0, round(patch)))], x, y, height_here, 0.12)
        placed += 1

    # Flowers grow in drifts of one main colour.
    drifts = [
        (-5.4, -0.4, 0.8, "coral", 15), (-6.6, -2.0, 0.9, "white", 14), (2.6, 0.5, 0.5, "plum", 9), (3.6, 1.9, 0.8, "white", 14),
        (4.4, 4.2, 1.0, "mustard", 12), (-4.6, 1.6, 0.5, "plum", 8), (6.9, -2.4, 0.9, "coral", 15), (5.4, -4.6, 1.0, "mustard", 14),
        (-6.0, -3.2, 0.5, "mustard", 7), (8.6, -0.6, 0.9, "white", 12),
    ]  # fmt: skip
    for cx, cy, spread, main, count in drifts:
        for _ in range(count):
            x, y = cx + rng.gauss(0, spread * 0.55), cy + rng.gauss(0, spread * 0.45)
            if sandiness(x, y) > 0.3 or not is_clear(x, y, 0.05):
                continue
            kind = main if rng.random() < 0.8 else rng.choice(["white", "coral", "mustard"])
            put(flowers[kind], x, y, rng.uniform(0.75, 1.25), 0.12)

    bushes = plants.bush_kinds()
    for x, y, scale in [
        (-4.95, 2.4, 1.0),
        (-9.4, 1.4, 1.35),
        (-9.9, 5.4, 1.5),
        (1.9, 5.6, 1.3),
        (4.6, 7.4, 1.5),
        (10.7, 3.0, 1.5),
        (3.1, 2.9, 0.8),
        (-3.0, 7.6, 1.5),
        (10.3, 6.0, 1.3),
    ]:
        put(rng.choice(bushes), x, y, scale, 0.05, 0.05)

    dash = _road_dash()
    since = 0.0
    for a, b in zip(_CENTRE, _CENTRE[1:]):
        since += (b - a).length
        if since < 1.3 or rim(a.x, a.y) > 0.95 or not is_clear(a.x, a.y, 0.35):
            continue
        since = 0.0
        turn = math.atan2(b.y - a.y, b.x - a.x)
        copy_of(dash, collection, transform((a.x, a.y, height(a.x, a.y)), (0, 0, turn)))
