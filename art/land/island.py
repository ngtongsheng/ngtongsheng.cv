"""The island around the cafe corner: ground of six areas, the rest of the road, trees, rocks, grass and flowers."""

import functools
import math

from mathutils import Matrix, Vector, noise

from kit.shaping import TAU, Shape, copy_of, mix, smoothstep, source, srgb, transform
from land import corner, layout
from land.layout import CENTRE, PLACES, POND, ROAD_HALF, ROAD_LINE, TERRACES, WATER, height, inland, sandiness
from props import plants, trees, undergrowth

SPOKES, RINGS = 360, 70

# (x, y, size, how wide for its height). Those beside the western road are slim, so that the scooter clears their boughs.
PINES = [
    (-12.8, -10.0, 0.65, 1), (-18.0, -8.6, 1.0, 0.7), (-18.05, -12.2, 1.25, 0.56), (-12.4, -12.6, 1.0, 1), (-7.0, -12.6, 0.95, 1),
    (-5.6, -13.4, 0.75, 1), (-12.6, -9.0, 0.6, 1), (-9.0, -22.4, 0.7, 1), (-17.4, -16.0, 0.7, 1), (29.8, -10.4, 0.6, 1),
    (30.2, -12.9, 0.95, 0.85), (18.6, 10.6, 0.8, 1),
]  # fmt: skip
# (x, y, size, colour, turn)
ROUND_TREES = [
    (9.6, -9.4, 1.1, "peach", 0.0), (18.4, -9.8, 0.8, "teal", 1.7), (22.8, -7.2, 0.9, "pink", 3.4), (31.0, -18.2, 0.7, "peach", 5.1),
    (-8.6, -30.6, 0.85, "teal", 0.6), (29.6, -21.4, 0.8, "pink", 2.2), (-4.4, -17.4, 0.75, "peach", 4.0),
]  # fmt: skip
SHRUBS = [
    (-11.6, -29.0, 0.9), (0.9, -33.9, 0.8), (18.9, -31.6, 1.0), (10.9, -23.6, 0.9), (17.8, -20.6, 0.8), (-5.4, -23.0, 0.9),
    (31.0, -23.6, 1.0), (19.6, -6.4, 0.9), (9.9, -5.4, 0.8), (22.4, -30.9, 0.8), (30.4, -8.6, 1.1), (3.6, -22.6, 0.8),
]  # fmt: skip
MUSHROOMS = [(-6.4, -10.4), (-13.0, -16.8), (-11.9, -10.9), (-4.6, -18.8), (-12.2, -15.2), (-10.7, -19.4), (-16.0, -17.6)]
# Loose groups of rock: (x, y, size of the biggest).
BOULDERS = [
    (-10.4, -30.6, 0.75), (9.3, -34.6, 0.7), (22.0, -32.6, 0.65), (30.6, -26.6, 0.8), (-15.4, -23.0, 0.8), (32.0, -16.0, 0.8),
    (28.9, -30.3, 0.55), (24.6, -31.6, 0.6), (10.9, -6.6, 0.5), (34.2, 3.4, 0.7), (33.9, 0.4, 0.55), (-17.3, -14.0, 0.6),
]  # fmt: skip
# (x, y, spread, main colour, how many)
DRIFTS = [
    (2.8, -13.2, 1.5, "white", 20), (4.0, -18.8, 1.4, "mustard", 18), (-1.8, -18.4, 1.3, "plum", 16), (8.8, -15.6, 1.2, "coral", 16),
    (-4.6, -31.6, 1.3, "coral", 16), (3.4, -33.4, 1.5, "white", 18), (12.6, -32.2, 1.4, "mustard", 16), (18.6, -32.0, 1.0, "plum", 11),
    (21.2, -30.0, 0.9, "white", 11), (29.6, -24.2, 1.0, "coral", 12), (11.2, -5.0, 1.3, "white", 14), (16.8, -7.4, 1.2, "plum", 12),
    (-9.6, -28.6, 1.0, "white", 10), (10.6, -26.0, 0.7, "coral", 9), (-5.6, -26.2, 0.8, "mustard", 9), (12.0, -9.4, 1.0, "mustard", 10),
]  # fmt: skip
GRASS = 3600
# Metres from one lily pad to the next one on top of it: as thick as a pad at its largest.
PAD_LAYER = 0.045
# Places that people walk through rather than build on: grass grows under them.
OPEN = {"hammock": 0.15, "laundry": 0.1, "picnic": 0.8, "pond": 1.0, "scarecrow": 0.3, "beehives": 0.7}


def _drift(x, y, scale, seed):
    return noise.noise(Vector((x * scale, y * scale, seed)))


def _blob(x, y, at, wide, deep, soft=0.45):
    """1 in the middle of an area, 0 outside, with a frayed edge."""
    far = math.hypot((x - at[0]) / wide, (y - at[1]) / deep) + 0.22 * _drift(x, y, 0.3, 40)
    return 1 - smoothstep(1 - soft, 1 + soft * 0.6, far)


def _near_corner(x, y):
    """1 where the corner's lawn ends, fading out over a few metres."""
    return 1 - smoothstep(1.0, 1.45, corner.seam(x, y))


def thickness(x, y):
    """How densely grass grows: thick where a camera looks at it from close by, thin elsewhere."""
    beside = _near_corner(x, y) * (1.0 if y < 1.5 else 0.5 if y < 4 else 0.22)
    front = smoothstep(-22.5, -25.5, y) * smoothstep(-13, -9, x) * (1 - smoothstep(21, 25, x))
    shore = 1 - smoothstep(6.5, 9.5, math.dist((x, y), POND["at"]))
    hill = 0.75 * (1 - smoothstep(5.5, 8.0, math.dist((x, y), layout.HILL["at"]))) * smoothstep(-1, -3.5, y)
    return max(beside, front, shore, hill, 0.07)


def _steep(x, y):
    step = 0.25
    return math.hypot(height(x + step, y) - height(x - step, y), height(x, y + step) - height(x, y - step)) / (2 * step)


def _soil(v):
    """The six areas in colour. At the corner's edge it is the corner's own turf."""
    x, y = v.x, v.y
    base = corner.turf(v)
    # Where few blades stand on it, the ground itself has to be as bright as a lawn.
    bare = 1 - 0.85 * min(1.0, thickness(x, y))
    colour = tuple(c * (1 + 0.3 * bare) for c in base)

    def lay(shade, share):
        nonlocal colour
        colour = mix(colour, srgb(shade), min(1.0, max(0.0, share)))

    lay(0x9CCB50, 0.8 * _blob(x, y, (4, -16), 9.5, 6))
    lay(0x2F6B47, 0.92 * _blob(x, y, (-11.5, -13.5), 9.5, 9))
    lay(0xBDA562, 0.8 * _blob(x, y, (6.5, -25.5), 13.5, 4.5))
    lay(0x97A24C, 0.7 * _blob(x, y, (19, -14.5), 6.5, 5.5))
    lay(0x7A5236, 0.9 * _blob(x, y, (18.0, -16.6), 3.4, 2.6, 0.25))
    lay(0x9CC957, 0.6 * _blob(x, y, layout.HILL["at"], 6.5, 6.5))
    highland = max(1 - smoothstep(r + 0.6, r + 2.4, math.dist((x, y), (cx, cy))) for cx, cy, r, _ in TERRACES)
    highland = max(highland, 0.75 * _blob(x, y, (30, 1), 7.5, 10))
    if highland > 0:
        lay(0xC6AE66 if _drift(x, y, 0.45, 8) > -0.1 else 0xB3A65C, 0.85 * highland)
        lay(0xB48A62 if _drift(x, y * 0.2 + height(x, y) * 3, 1.2, 6) > 0 else 0xA3754F, 0.95 * highland * smoothstep(0.7, 1.5, _steep(x, y)))
    pond = math.dist((x, y), POND["at"]) + 0.5 * _drift(x, y, 0.8, 3)
    lay(0xE2C795, 0.9 * (1 - smoothstep(4.2, 5.0, pond)))
    lay(0x6F8F74, 0.9 * (1 - smoothstep(3.0, 3.9, pond)))
    lay(0x3F6E6C, 0.8 * (1 - smoothstep(1.4, 3.0, pond)))
    seam = smoothstep(1.0, 1.22, corner.seam(x, y))
    return mix(base, colour, seam)


def ground(outside, under=None):
    """The ground around the corner's patch goes into `outside`. It reaches a little under the corner's own ground.

    `under` is where the ground below the corner goes, for scenes that leave the corner's own away. Without it there is a
    gap beneath the corner's edge, so nothing darkens that."""
    verts, faces = [], []
    for ring in range(1, RINGS + 1):
        for k in range(SPOKES):
            a = k / SPOKES * TAU
            r = layout.rim_radius(a) * (ring / RINGS) ** 0.8
            x, y = CENTRE[0] + math.cos(a) * r, CENTRE[1] + math.sin(a) * r
            verts.append((x, y, height(x, y)))
    # The turf curls under at the rim.
    for back, low in ((0.1, 0.3), (0.5, 0.42)):
        for k in range(SPOKES):
            x, y, z = verts[(RINGS - 1) * SPOKES + k]
            a = k / SPOKES * TAU
            verts.append((x - math.cos(a) * back, y - math.sin(a) * back, z - low - 0.12 * _drift(x, y, 1.6, 5)))
    for ring in range(RINGS + 1):
        for k in range(SPOKES):
            n = (k + 1) % SPOKES
            faces.append([ring * SPOKES + k, (ring + 1) * SPOKES + k, (ring + 1) * SPOKES + n, ring * SPOKES + n])
    faces.append(list(range(SPOKES)))
    seams = [corner.seam(x, y) for x, y, _ in verts]
    sunk = [0.15 * (1 - smoothstep(0.955, 1.0, s)) * smoothstep(0.88, 0.93, s) for s in seams]
    edge = 0.93 if under else 1.05
    own, below = [], []
    for loop in faces:
        (own if max(seams[i] for i in loop) > edge else below).append(loop)
    colour = _soil
    corner.ground_body("island-ground", 201, outside, *_only(verts, own, sunk), colour)
    if under:
        corner.ground_body("under-corner", 201, under, *_only(verts, below, sunk), colour)


def _only(verts, faces, sunk):
    """The faces with just the points they use."""
    used = sorted({i for loop in faces for i in loop})
    place = {old: new for new, old in enumerate(used)}
    return [verts[i] for i in used], [[place[i] for i in loop] for loop in faces], [sunk[i] for i in used]


def _free(x, y, margin=0.0):
    """Off every footprint."""
    for name, place in PLACES.items():
        if "radius" in place and math.dist((x, y), place["at"]) < place["radius"] * OPEN.get(name, 0.92) + margin:
            return False
    if any(math.dist((x, y), lamp[:2]) < 0.32 + margin for lamp in layout.LAMPS):
        return False
    return all(layout._channel(x, y, f["start"], f["lip"]) > f["half"] + 0.3 + margin for f in layout.FALLS.values())


def _stand(kind, collection, x, y, scale, turn=0.0, lean=(0.0, 0.0), sink=0.0):
    spin = Matrix.Rotation(turn, 4, "Z")
    return copy_of(kind, collection, transform((x, y, height(x, y) - sink), (*lean, 0), scale) @ spin)


def road_stones(collection):
    """Loose kerb stones and the worn centre line, all around except where the corner has its own."""
    rng = Shape("road-stones", seed=207).random
    pebbles = corner.pebble_kinds()
    # Flatter than the corner's: copies have few steps of light, and buried sides would darken them.
    dash = Shape("road-line", seed=211)
    dash.box((0.6, 0.13, 0.03), (0, 0, 0.012), "stone", srgb(0xF6E6C8), bevel=0.012, cuts=2, wobble=0.015)
    dash = source(dash)
    for a, b in zip(ROAD_LINE, ROAD_LINE[1:]):
        along = (b - a).normalized()
        side = Vector((-along.y, along.x))
        for edge in (-1, 1):
            t = 0.0
            while t < (b - a).length:
                t += rng.uniform(0.26, 0.5)
                spot = a + along * t + side * edge * (ROAD_HALF + rng.uniform(-0.1, 0.14))
                run = noise.noise(Vector((spot.x * 0.45, spot.y * 0.45, 20 + edge)))
                if run < -0.04 or corner.dressed_here(*spot) or not _free(*spot, 0.1):
                    continue
                if any(math.dist(spot, (cx, cy)) < r + 0.1 for cx, cy, r in layout.FORECOURTS):
                    continue
                size = rng.uniform(0.6, 1.2)
                _stand(rng.choice(pebbles), collection, *spot, size, rng.uniform(0, TAU), (rng.uniform(-0.15, 0.15),) * 2, 0.02)
    since = 0.0
    for a, b in zip(ROAD_LINE, ROAD_LINE[1:]):
        since += (b - a).length
        if since < 1.3 or corner.dashed_here(*a):
            continue
        since = 0.0
        slope = math.atan2(height(*a) - height(*b), (b - a).length)
        turn = math.atan2(b.y - a.y, b.x - a.x)
        copy_of(dash, collection, transform((*a, height(*a) + 0.008), (0, slope, turn)))


def rocks(collection):
    """Boulders in groups, and ledges at the feet of the highland's steps. Each keeps its own texture."""
    shape = Shape("boulders", seed=208)
    rng = shape.random
    tones = [0xB3A7C2, 0xA69CB8, 0xC2B8CC, 0xC9B7A8]

    def rock(x, y, size, tone):
        if not _free(x, y, size * 0.6) or sandiness(x, y) > 0.15 or inland(x, y) < size + 0.3:
            return
        wide, tall = rng.uniform(0.85, 1.2), rng.uniform(0.6, 0.85)
        # On a slope it sinks in until its lower side touches the ground, but it never drowns in a steep one.
        level = height(x, y)
        lowest = min(height(x + math.cos(k) * size * 0.8, y + math.sin(k) * size * 0.8) for k in range(6))
        level = max(lowest, level - size * tall * 0.8)
        with shape.placed((x, y, level + size * tall * 0.3), (rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), rng.uniform(0, TAU))):
            shape.ball((size * wide, size * 0.85, size * tall), (0, 0, 0), "stone", shape.vary(tone, 0.08), detail=12, wobble=size * 0.42)

    for x, y, size in BOULDERS:
        rock(x, y, size, rng.choice(tones))
        for _ in range(3):
            a, r = rng.uniform(0, TAU), size * rng.uniform(1.2, 2.0)
            rock(x + math.cos(a) * r, y + math.sin(a) * r, size * rng.uniform(0.3, 0.55), rng.choice(tones))
    for cx, cy, r, _ in TERRACES:
        for k in range(26):
            a = -math.pi + (k + rng.uniform(-0.3, 0.3)) / 26 * (math.pi + 0.4)
            reach = r + rng.uniform(0.55, 0.85)
            x, y = cx + math.cos(a) * reach, cy + math.sin(a) * reach
            if inland(x, y) > 0.7 and _steep(x, y) > 0.6 and rng.random() < 0.6:
                rock(x, y, rng.uniform(0.25, 0.55), rng.choice([0xC9A27A, 0xB98E6C, 0xBBA79C]))
    shape.finish(collection)


def _blocks_a_glide(x, y, radius, tall, paths):
    """Whether something upright stands in the way of a camera on one of the glides."""
    top = height(x, y) + tall + 0.3
    return any(point.z < top and math.dist(point.xy, (x, y)) < radius + 0.3 for _, path, _ in paths for point in path)


def wood(collection):
    """Pines, round trees and shrubs."""
    trunk, pine, shrubs = trees.trunk(), trees.pine(), trees.shrub_kinds()
    paths = layout.glide_paths()

    def check(name, x, y, radius, tall):
        if layout.in_cafe_picture((x, y), radius, tall):
            raise ValueError(f"{name} at {x}, {y} shows in the cafe picture")
        if _blocks_a_glide(x, y, radius, tall, paths):
            raise ValueError(f"{name} at {x}, {y} stands in the way of a camera")
        if not _free(x, y, 0.3) or abs(layout.road_offset(x, y)) < ROAD_HALF + 0.4 or inland(x, y) < 0.4:
            raise ValueError(f"{name} at {x}, {y} stands on something")

    for i, (x, y, size, wide) in enumerate(PINES):
        check("pine", x, y, 1.75 * size * wide, 6.4 * size)
        _stand(pine, collection, x, y, (size * wide, size * wide, size), i * 1.7)
    for i, (x, y, size, colour, turn) in enumerate(ROUND_TREES):
        check("round tree", x, y, 1.85 * size, 4.5 * size)
        _stand(trunk, collection, x, y, size, turn)
        _stand(trees.crown(colour, 300 + i, round(1250 * size)), collection, x, y, size, turn)
    for i, (x, y, size) in enumerate(SHRUBS):
        check("shrub", x, y, 0.8 * size, 0.9 * size)
        _stand(shrubs[i % 2], collection, x, y, size, i * 2.1, sink=0.05)


def _in_corner_lawn(x, y):
    """Where the corner scatters grass and flowers of its own."""
    return abs(x) < 10.5 and -7.4 < y < 9.6 and corner.own_patch(x, y) < 0.99


def undergrowth_on(collection):
    """Grass, flowers and mushrooms."""
    rng = Shape("island-scatter", seed=209).random
    tufts, flowers, cap = plants.grass_kinds(), plants.flower_kinds(), undergrowth.mushroom()

    def tilt(amount=0.12):
        return rng.uniform(-amount, amount), rng.uniform(-amount, amount)

    placed = 0
    while placed < GRASS:
        x, y = rng.uniform(-19, 36), rng.uniform(-37, 13)
        if inland(x, y) < 0.3 or _in_corner_lawn(x, y):
            continue
        sand = sandiness(x, y)
        clumps = _drift(x, y, 0.9, 5) * 0.25 + 0.75
        if rng.random() > clumps * thickness(x, y) or sand > 0.5 or not _free(x, y):
            continue
        shore = math.dist((x, y), POND["at"])
        if shore < 4.5 or math.dist((x, y), PLACES["vegetable-beds"]["at"]) < 2.9:
            continue
        forest = _blob(x, y, (-11.5, -13.5), 9.5, 9)
        patch = _drift(x, y, 0.32, 9) * 3.4 + 1.5 + rng.gauss(0, 0.7) - 1.5 * forest
        size = (0.95 + 0.5 * clumps * rng.random()) * (1.0 if _near_corner(x, y) > 0.6 else 1.2)
        _stand(tufts[min(3, max(0, round(patch)))], collection, x, y, size, rng.uniform(0, TAU), tilt())
        placed += 1

    for cx, cy, spread, main, count in DRIFTS:
        for _ in range(count):
            x, y = cx + rng.gauss(0, spread * 0.55), cy + rng.gauss(0, spread * 0.45)
            if inland(x, y) < 0.3 or sandiness(x, y) > 0.3 or not _free(x, y, 0.1) or _in_corner_lawn(x, y):
                continue
            kind = main if rng.random() < 0.8 else rng.choice(["white", "coral", "mustard"])
            _stand(flowers[kind], collection, x, y, rng.uniform(1.0, 1.6), rng.uniform(0, TAU), tilt())
    for cx, cy in MUSHROOMS:
        for k in range(3):
            x, y = cx + rng.uniform(-0.6, 0.6), cy + rng.uniform(-0.5, 0.5)
            if _free(x, y, 0.1) and sandiness(x, y) < 0.1:
                _stand(cap, collection, x, y, (1.7, 1.15, 0.8)[k] * rng.uniform(0.85, 1.15), rng.uniform(0, TAU), tilt())


def water_plants(collection):
    """Reeds on the shore and lily pads at the level the water will have."""
    rng = Shape("water-plants", seed=210).random
    reeds, (pad, flowering) = undergrowth.reeds(), undergrowth.lily_pads()
    x0, y0 = POND["at"]
    # They leave the south open, where the camera looks in and the water runs out, and the dock's side.
    for a in (-2.75, -2.62, -0.62, -0.45, -0.3, 0.55, 0.72, 0.85, 1.0, 1.75, 1.9, 2.05, 2.75, 2.95):
        r = POND["radius"] + rng.uniform(-0.55, 0.05)
        x, y = x0 + math.cos(a) * r, y0 + math.sin(a) * r
        if math.dist((x, y), PLACES["dock"]["at"]) > 1.5:
            size = rng.uniform(0.75, 1.15)
            ground_here = max(height(x, y), WATER - 0.35)
            copy_of(reeds, collection, transform((x, y, ground_here), (0, 0, rng.uniform(0, TAU)), size))
    laid = []
    for k, (x, y) in enumerate(
        [(-2.6, -1.1), (-2.1, -1.6), (-1.5, -1.2), (-2.9, -0.4), (-1.9, -0.6), (2.5, -1.2), (2.9, -0.6), (2.2, -0.5), (0.4, 2.7), (1.0, 2.9),
         (-0.3, 2.9), (1.5, 2.4), (2.9, 0.1), (-1.0, -2.2)]
    ):  # fmt: skip
        size = rng.uniform(0.8, 1.35)
        # Overlapping pads lie on each other: each takes the lowest layer that no pad under it has.
        taken = {layer for at, wide, layer in laid if math.dist(at, (x, y)) < undergrowth.PAD_RADIUS * (wide + size)}
        layer = next(i for i in range(len(laid) + 1) if i not in taken)
        laid.append(((x, y), size, layer))
        spot = (x0 + x, y0 + y, WATER + 0.01 + layer * PAD_LAYER)
        copy_of(flowering if k % 3 == 0 else pad, collection, transform(spot, (0, 0, k * 2.4), size))
