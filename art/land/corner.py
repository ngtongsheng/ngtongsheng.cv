"""Ground of the cafe corner: lawn, the sandy road, the forecourt and the rim of the floating island."""

import functools
import math

import bpy
from mathutils import Matrix, Vector, noise

from kit.palette import STONE
from kit.shaping import TAU, Shape, copy_of, curve_through, mix, smoothstep, source, srgb, transform
from land.layout import CENTRE, ROAD_HALF, YARD, height, inland, road_offset, sandiness
from props import plants

# The road as it lay when the still was approved. Stones, grass and flowers are still drawn along it, so every one keeps
# its place; those the island's own road and edge left no room for are dropped.
_DRESSED_ROAD = [(2.0, 11.5), (6.6, 8.6), (8.3, 4.6), (6.9, 0.6), (3.4, -2.5), (-1.6, -4.3), (-7, -5.2), (-14, -5.4)]
_CENTRE = [Vector((p.x, p.y)) for p in curve_through([(*p, 0) for p in _DRESSED_ROAD], 10)]


def own_patch(x, y):
    """1 on the edge of the corner's own patch of the island, less inside."""
    a = math.atan2(y, x)
    wave = 1 + 0.05 * math.sin(a * 5 + 1) + 0.035 * math.sin(a * 9)
    return math.hypot((x - 0.8) / 13.5, (y + 1) / 11.8) / wave


def seam(x, y):
    """1 on the line where the corner's ground hands over to the island's, less inside. Straight across in the south."""
    return max(own_patch(x, y), 1 + (-9.0 + 0.3 * math.sin(x * 1.3) - y) / 12)


def _dressed_sand(x, y):
    return sandiness(x, y, _CENTRE)


def turf(v):
    """Colour of the lawn's soil. Darker than the blades on top of it, so the gaps between them read as depth."""
    lawn, dry, deep = srgb(0x6E9A3E), srgb(0x93A848), srgb(0x5A8A36)
    patch = noise.noise(Vector((v.x * 0.35, v.y * 0.35, 1.7)))
    return mix(mix(lawn, dry, max(0, patch) * 0.9), deep, max(0, -patch) * 0.9)


def rut(x, y):
    """1 in the middle of a wheel track of the road, 0 beside it."""
    return max(0.0, 1 - abs(abs(road_offset(x, y)) - 0.62) / 0.24)


def ground_body(name, seed, collection, verts, faces, sunk, colour=turf):
    """A piece of the island's ground. `sunk` says how far each point lies below the true ground, where two pieces
    overlap; the light still falls on it as if it were not, so the overlap does not show."""
    truth = bpy.data.meshes.new("true-ground")
    truth.from_pydata(verts, [], faces)
    normals = [tuple(n.vector) for n in truth.vertex_normals]
    bpy.data.meshes.remove(truth)
    shape = Shape(name, seed=seed)
    shape.add([(x, y, z - low) for (x, y, z), low in zip(verts, sunk)], faces, "ground", colour)
    body = shape.finish(collection, weighted=False, crease=math.pi)
    for field, value in (("road", sandiness), ("track", rut)):
        layer = body.data.attributes.new(field, "FLOAT", "POINT")
        layer.data.foreach_set("value", [value(v[0], v[1]) for v in verts])
    body.data.normals_split_custom_set_from_vertices(normals)
    return body


def dressed_here(x, y):
    """Whether `dress` puts the road's stones here; the island does it everywhere else."""
    return own_patch(x, y) <= 0.95 and y >= -7.5 and _still_fits(x, y)


def dashed_here(x, y):
    """Whether a dash of the road's centre line that `dress` lays covers this stretch."""
    return own_patch(x, y) <= 0.95 and inland(x, y) > 0.1 and abs(road_offset(x, y, _CENTRE)) < 0.12


def _still_fits(x, y):
    return inland(x, y) > 0.1 and abs(sandiness(x, y) - _dressed_sand(x, y)) < 0.1


def under_rim(x, y, z):
    """Where the turf goes from a point on the rim: it curls under in two steps."""
    out = Vector((x - CENTRE[0], y - CENTRE[1])).normalized()
    uneven = 0.12 * noise.noise(Vector((x * 1.6, y * 1.6, 5)))
    return [(x - out.x * back, y - out.y * back, z - low - uneven) for back, low in ((0.1, 0.3), (0.5, 0.42))]


def _to_rim(x, y):
    """The point itself, or the one on the rim if it lies beyond."""
    beyond = min(0.0, inland(x, y))
    out = Vector((x - CENTRE[0], y - CENTRE[1]))
    spot = Vector(CENTRE) + out * (1 + beyond / out.length)
    return spot.x, spot.y


def _rim_edges(faces, on_rim):
    """Edges along the rim, in the direction of the one face each belongs to."""
    edges = {(a, b) for loop in faces for a, b in zip(loop, loop[1:] + loop[:1])}
    return [(a, b) for a, b in edges if (b, a) not in edges and a in on_rim and b in on_rim]


def build(collection):
    step = 0.22
    xs = [-15 + i * step for i in range(int(30 / step) + 1)]
    ys = [-10 + i * step for i in range(int(21.4 / step) + 1)]
    verts, faces, ids, on_rim = [], [], {}, set()
    for j, y in enumerate(ys):
        for i, x in enumerate(xs):
            if seam(x, y) < 1.07 and inland(x, y) > -0.5:
                ids[i, j] = len(verts)
                if inland(x, y) <= 0:
                    on_rim.add(len(verts))
                spot = _to_rim(x, y)
                verts.append((*spot, height(*spot)))
    for j in range(len(ys) - 1):
        for i in range(len(xs) - 1):
            loop = [ids.get(k) for k in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]
            if None not in loop and not on_rim.issuperset(loop):
                faces.append(loop)
    below = {}
    for a, b in sorted(_rim_edges(faces, on_rim)):
        for k in (a, b):
            if k not in below:
                below[k] = [k, len(verts), len(verts) + 1]
                verts += under_rim(*verts[k])
        faces += [[below[b][row], below[a][row], below[a][row + 1], below[b][row + 1]] for row in range(2)]
    used = {k: new for new, k in enumerate(sorted({k for loop in faces for k in loop}))}
    verts, faces = [verts[k] for k in used], [[used[k] for k in loop] for loop in faces]
    # The edge dips under the island's ground.
    sunk = [0.15 * smoothstep(1.0, 1.045, seam(x, y)) for x, y, _ in verts]
    return ground_body("ground", 101, collection, verts, faces, sunk)


@functools.cache
def pebble_kinds():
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


@functools.cache
def road_dash():
    """The road's worn centre line, laid as pale flat stones."""
    slab = Shape("road-dash", seed=115)
    slab.box((0.6, 0.13, 0.07), (0, 0, -0.018), "stone", srgb(0xF6E6C8), bevel=0.02, cuts=2, wobble=0.02)
    return source(slab)


def dress(collection, keep_clear, trodden=(), bare=(), seed=2026):
    """Scatters stones, grass and flowers with a fixed seed.

    `keep_clear` and `trodden` hold (x, y, radius) circles. Only short grass grows in the trodden ones.
    Nothing stands in the `bare` ones either, and they leave all the rest where it was.
    """
    rng = Shape("scatter", seed).random
    pebbles, tufts, flowers = pebble_kinds(), plants.grass_kinds(), plants.flower_kinds()

    def outside(circles, x, y, margin=0.0):
        return all(math.hypot(x - cx, y - cy) > r + margin for cx, cy, r in circles)

    def is_clear(x, y, margin=0.0):
        return outside([*keep_clear, *trodden], x, y, margin)

    def put(kind, x, y, scale, lean=0.0, sink=0.0, by=rng):
        spin = Matrix.Rotation(by.uniform(0, TAU), 4, "Z")
        tilt = transform((x, y, height(x, y) - sink), (by.uniform(-lean, lean), by.uniform(-lean, lean), 0), scale)
        if _still_fits(x, y) and outside(bare, x, y):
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
                if run < -0.08 or not is_clear(spot.x, spot.y, 0.1) or spot.y < -7.5 or own_patch(spot.x, spot.y) > 0.95:
                    continue
                if any(math.hypot(spot.x - cx, spot.y - cy) < r + 0.1 for cx, cy, r in YARD):
                    continue
                put(rng.choice(pebbles), spot.x, spot.y, rng.uniform(0.6, 1.15), 0.15, 0.02)
    for _ in range(70):
        x, y = rng.uniform(-9, 9), rng.uniform(-6.5, 6)
        if is_clear(x, y, 0.05) and 0.2 < _dressed_sand(x, y) < 0.9:
            put(rng.choice(pebbles), x, y, rng.uniform(0.18, 0.42), 0.3, 0.0)

    # Lawn: thick in front of the cafe, thinner behind it, always spilling a little over the sand's edge.
    placed = 0
    while placed < 2820:
        x, y = rng.uniform(-10.5, 10.5), rng.uniform(-7.4, 9.6)
        sand = _dressed_sand(x, y)
        if sand > 0.5 or own_patch(x, y) > 0.99 or not outside(keep_clear, x, y):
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
            if _dressed_sand(x, y) > 0.3 or not is_clear(x, y, 0.05):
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

    dash = road_dash()
    since = 0.0
    for a, b in zip(_CENTRE, _CENTRE[1:]):
        since += (b - a).length
        if since < 1.3 or own_patch(a.x, a.y) > 0.95 or not is_clear(a.x, a.y, 0.35):
            continue
        since = 0.0
        if not _still_fits(a.x, a.y) or abs(road_offset(a.x, a.y)) > 0.12:
            continue
        turn = math.atan2(b.y - a.y, b.x - a.x)
        copy_of(dash, collection, transform((a.x, a.y, height(a.x, a.y)), (0, 0, turn)))

    _behind(put, tufts, flowers, is_clear)


def _behind(put, tufts, flowers, is_clear):
    """More grass and some flowers at the back of the cafe, with a seed of their own, so that all the rest keeps its place."""
    rng = Shape("scatter-behind", 2027).random
    placed = 0
    while placed < 330:
        x, y = rng.uniform(-10.5, 10.5), rng.uniform(1.5, 9.8)
        if _dressed_sand(x, y) > 0.3 or own_patch(x, y) > 0.99 or inland(x, y) < 0.3 or not is_clear(x, y):
            continue
        if rng.random() > smoothstep(1.5, 4.5, y) * (0.75 + 0.6 * noise.noise(Vector((x * 0.9, y * 0.9, 5)))):
            continue
        patch = noise.noise(Vector((x * 0.32, y * 0.32, 9))) * 3.4 + 1.5 + rng.gauss(0, 0.7)
        put(tufts[min(3, max(0, round(patch)))], x, y, rng.uniform(0.95, 1.35), 0.12, by=rng)
        placed += 1
    for cx, cy, main, count in ((-5.6, 7.3, "white", 11), (0.4, 7.5, "plum", 12), (6.6, 8.6, "coral", 11), (-8.6, 3.6, "mustard", 10)):
        for _ in range(count):
            x, y = cx + rng.gauss(0, 0.55), cy + rng.gauss(0, 0.4)
            if inland(x, y) > 0.3 and _dressed_sand(x, y) < 0.3 and is_clear(x, y, 0.05):
                put(flowers[main if rng.random() < 0.8 else "white"], x, y, rng.uniform(0.85, 1.3), 0.12, by=rng)
