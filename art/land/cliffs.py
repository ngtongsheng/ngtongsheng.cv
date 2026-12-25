"""The rock under the island: ledges in layers, warm at the top and plum below, narrowing to a point, with hanging plants."""

import math

from mathutils import Matrix, Vector, noise

from kit.shaping import TAU, Shape, copy_of, mix, smoothstep, srgb, transform
from land.layout import CENTRE, FALLS, height, rim_radius
from props import undergrowth

DEEP = 23.0
# How far out the rock reaches, as a share of the rim, at each depth in metres.
_PROFILE = [
    (0.0, 1.0), (2.0, 0.99), (5.0, 0.93), (8.0, 0.81), (11.0, 0.67), (14.0, 0.51), (17.0, 0.36), (20.0, 0.2), (DEEP, 0.02),
]  # fmt: skip
_LAYER = 1.25
_BANDS = [0xD9A06C, 0xC98A60, 0xDDAE80, 0xB97A62, 0xA87078, 0x92688A, 0x7C5A8C, 0x6A4E88, 0x5A447C]


def _share(depth):
    for (a, wide), (b, narrow) in zip(_PROFILE, _PROFILE[1:]):
        if depth <= b:
            return wide + (narrow - wide) * (depth - a) / (b - a)
    return _PROFILE[-1][1]


def _layer(angle, depth):
    """Which layer of rock this is, counted from the top, and how far down in it."""
    wave = noise.noise(Vector((math.cos(angle) * 2.2, math.sin(angle) * 2.2, 4.0))) * 1.1
    at = max(0.0, depth + wave) / _LAYER
    return int(at), at - int(at)


def _closed(angle, sample):
    """What `sample` gives along the rim, with its two ends in the west faded into each other."""
    share = smoothstep(2.7, math.pi, abs(angle)) / 2
    if not share:
        return sample(angle)
    return sample(angle) * (1 - share) + sample(angle - math.copysign(TAU, angle)) * share


def rock_at(angle, depth):
    """A point of the rock face. Every layer juts out at its top and falls back to the next one."""
    out = Vector((math.cos(angle), math.sin(angle), 0))
    edge = rim_radius(angle) - 0.35
    number, down = _layer(angle, depth)
    # Some lobes hang lower than others, so the outline below is no plain cone.
    hang = 1 + 0.22 * noise.noise(out * 1.7 + Vector((0, 0, 9)))
    radius = edge * _share(depth)
    calm = smoothstep(0.0, 1.2, depth) * smoothstep(DEEP + 1, DEEP - 5, depth)
    jut = (0.55 - 0.95 * down) * (0.7 + 0.5 * _closed(angle, lambda a: noise.noise(Vector((number * 3.1, a * 2, 1)))))
    block = _closed(angle, lambda a: noise.noise(Vector((a * 9, number * 1.7, 2.0))))
    crack = max(0.0, 0.16 - abs(_closed(angle, lambda a: noise.noise(Vector((a * 7, number * 5.3, 6.0)))))) / 0.16
    # Ledges shrink with the rock, or they would tear the tip apart.
    calm *= min(1.0, radius / 9)
    radius += calm * (jut + block * 0.75 - crack * 0.6 + noise.noise(out * 4 + Vector((0, 0, depth * 0.35))) * 1.1)
    top = height(CENTRE[0] + out.x * (edge + 0.3), CENTRE[1] + out.y * (edge + 0.3)) - 0.12
    level = top * (1 - smoothstep(0, 7, depth)) - depth * (1 + (hang - 1) * smoothstep(2, 9, depth) * smoothstep(DEEP, 13, depth))
    return Vector((CENTRE[0] + out.x * max(0.1, radius), CENTRE[1] + out.y * max(0.1, radius), level))


# How many points go round the island, down to which depth. The top has the turf's own, so that no gap opens between them.
_ROUND = [(0.8, 360), (9.0, 240), (15.0, 150), (DEEP, 72)]


def _angles(depth):
    count = next(count for low, count in _ROUND if depth <= low)
    return [-math.pi + k / count * TAU for k in range(count)]


def _band(upper, lower):
    """Faces between two rings of points, given by their numbers, that may differ in how many they have."""
    n, m, i, j, faces = len(upper), len(lower), 0, 0, []
    if n == m:
        return [[lower[k], lower[(k + 1) % n], upper[(k + 1) % n], upper[k]] for k in range(n)]
    while i < n or j < m:
        if j == m or (i < n and (i + 1) * m <= (j + 1) * n):
            faces.append([lower[j % m], upper[(i + 1) % n], upper[i]])
            i += 1
        else:
            faces.append([lower[j], lower[(j + 1) % m], upper[i % n]])
            j += 1
    return faces


def rock(collection):
    shape = Shape("island-rock", seed=202)
    depths = [0, 0.35, 0.8]
    while depths[-1] < DEEP:
        depths.append(min(DEEP, depths[-1] + 0.42 + depths[-1] * 0.03))
    verts, shades, rings = [], [], []
    for depth in depths:
        angles = _angles(depth)
        rings.append(range(len(verts), len(verts) + len(angles)))
        for angle in angles:
            verts.append(rock_at(angle, depth))
            number, down = _layer(angle, depth)
            at = min(len(_BANDS) - 1.001, depth / DEEP * 1.35 * (len(_BANDS) - 1))
            base = mix(srgb(_BANDS[int(at)]), srgb(_BANDS[int(at) + 1]), at - int(at))
            tone = 1 + 0.22 * _closed(angle, lambda a: noise.noise(Vector((number * 7.7, a * 1.5, 3)))) - 0.3 * smoothstep(0.55, 1.0, down)
            shades.append(tuple(c * tone for c in base))
    faces = [face for upper, lower in zip(rings, rings[1:]) for face in _band(upper, lower)]
    colours = iter(shades)
    shape.add(verts, faces, "stone", lambda _: next(colours))
    shape.finish(collection, weighted=False, crease=0.9)


def _by_a_fall(spot):
    return any(math.dist(spot.xy, fall["lip"]) < fall["half"] + 1.0 for fall in FALLS.values())


def hanging(collection):
    """Plants that spill over the rim, with some pink and cream, and a few on the ledges below."""
    rng = Shape("hanging", seed=206).random
    kinds = undergrowth.vine_kinds()

    def hang(angle, spot, scale):
        if _by_a_fall(spot):
            return
        # They grow in drifts of one colour.
        drift = noise.noise(Vector((math.cos(angle) * 5, math.sin(angle) * 5, 12)))
        colour = "pink" if drift > 0.24 else "cream" if drift < -0.3 else "green"
        if rng.random() < 0.3:
            colour = "green"
        spin = Matrix.Rotation(angle + rng.uniform(-0.35, 0.35), 4, "Z")
        copy_of(kinds[colour], collection, transform(spot, scale=scale) @ spin)

    a = -math.pi
    while a < math.pi:
        a += rng.uniform(0.016, 0.042)
        thick = noise.noise(Vector((math.cos(a) * 3, math.sin(a) * 3, 30)))
        if thick < -0.04 and rng.random() > 0.35:
            continue
        radius = rim_radius(a) - rng.uniform(0.28, 0.4)
        spot = Vector((CENTRE[0] + math.cos(a) * radius, CENTRE[1] + math.sin(a) * radius, 0))
        spot.z = height(spot.x, spot.y) - 0.06
        hang(a, spot, rng.uniform(0.75, 1.2) * (1 + max(0, thick) * 1.3))
    for _ in range(70):
        a, depth = rng.uniform(-math.pi, math.pi), rng.choice([1, 2, 3, 4, 5]) * _LAYER + rng.uniform(-0.2, 0.2)
        hang(a, rock_at(a, depth) + Vector((math.cos(a), math.sin(a), 0)) * 0.05, rng.uniform(0.5, 0.95))
