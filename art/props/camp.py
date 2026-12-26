"""The camp in the pines: a mustard tent with a lit opening, a fire on crossed logs inside a ring of stones, and log
seats around it.
"""

import functools
import math

from mathutils import Matrix, Vector

from kit.palette import CORAL, CREAM, IRON, MUSTARD, TEAL, TIMBER, WARM_LIGHT
from kit.shaping import TAU, Shape, copy_of, mix, source, srgb, transform
from kit.turning import keep_turning
from kit.walls import lantern
from land import layout

CANVAS, LINING, BARK, CUT = 0xEDB040, 0x8A5A2A, 0x5E4032, 0xE2B47C
# The tent: half its width, half its length, and the height of the ridge at the front.
HALF, LONG, TALL = 1.35, 1.3, 1.95
EMBER = (1.0, 0.46, 0.14)


def _cloth(shape, corners, colour, sag=0.06, cells=4, kind="fabric"):
    """A panel of canvas between four corners, hanging a little between them."""
    a, b, c, d = map(Vector, corners)
    normal = (b - a).cross(d - a).normalized()
    verts, faces = [], []
    for j in range(cells + 1):
        v = j / cells
        for i in range(cells + 1):
            u = i / cells
            droop = math.sin(math.pi * u) * math.sin(math.pi * v) * sag
            verts.append(a.lerp(b, u).lerp(d.lerp(c, u), v) - normal * droop)
    n = cells + 1
    for j in range(cells):
        for i in range(cells):
            faces.append([j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i])
    shape.add(verts, faces, kind, colour)


def _tent(shape):
    ridge_front, ridge_back = Vector((0, -LONG, TALL)), Vector((0, LONG, TALL - 0.12))
    for side in (-1, 1):
        foot_front, foot_back = Vector((side * HALF, -LONG, 0.04)), Vector((side * HALF, LONG, 0.04))
        _cloth(shape, (foot_front, foot_back, ridge_back, ridge_front) if side > 0 else (foot_back, foot_front, ridge_front, ridge_back), shape.vary(CANVAS, 0.03), sag=0.09)
        # A band of teal along the hem and a patch.
        shape.tube([foot_front + Vector((side * 0.01, 0, 0.02)), foot_back + Vector((side * 0.01, 0, 0.02))], 0.045, "fabric", srgb(TEAL), detail=6)
        # The front flap, drawn back and tied.
        tie = Vector((side * 0.86, -LONG - 0.16, 0.72))
        fold = [Vector((side * HALF, -LONG - 0.02, 0.04)), Vector((side * 0.92, -LONG - 0.1, 0.04)), tie, ridge_front + Vector((side * 0.02, -0.04, -0.02))]
        shape.add(fold, [[0, 1, 2], [0, 2, 3]] if side < 0 else [[2, 1, 0], [3, 2, 0]], "fabric", shape.vary(0xD99A32, 0.04))
        shape.tube([tie + Vector((-side * 0.1, -0.02, 0.02)), tie + Vector((side * 0.06, -0.02, -0.02))], 0.035, "fabric", srgb(CORAL), detail=8)
        # Guy ropes and pegs.
        for y, ridge in ((-LONG, ridge_front), (LONG, ridge_back)):
            peg = Vector((side * (HALF + 0.55), y + math.copysign(0.25, y), 0.06))
            shape.tube([ridge.lerp(Vector((side * HALF, y, 0.04)), 0.45), peg], 0.012, "fabric", srgb(CREAM), detail=4)
            shape.tube([peg + Vector((side * 0.05, 0, 0.1)), peg - Vector((side * 0.02, 0, 0.08))], 0.028, "wood", srgb(TIMBER), detail=6)
    # Poles and the ridge.
    for y, top in ((-LONG - 0.03, TALL), (LONG, TALL - 0.12)):
        shape.tube([(0, y, 0), (0, y, top + 0.16)], 0.038, "wood", srgb(TIMBER), detail=8)
        shape.ball(0.06, (0, y, top + 0.18), "satin", srgb(CORAL), detail=10)
    shape.tube([(0, -LONG - 0.06, TALL), (0, LONG + 0.02, TALL - 0.12)], 0.05, "fabric", srgb(CORAL), detail=8)
    # The back is laced up along the pole.
    back = LONG - 0.05
    for side in (-1, 1):
        wall = [Vector((side * HALF, back, 0.04)), Vector((0, back, 0.04)), Vector((0, back, TALL - 0.14))]
        shape.add(wall if side > 0 else [wall[1], wall[0], wall[2]], [[0, 1, 2]], "fabric", shape.vary(0xD99A32, 0.04))
    for k in range(5):
        z = 0.3 + k * 0.27
        for side in (-1, 1):
            shape.tube([(-0.1, back + 0.02, z - side * 0.07), (0, back + 0.1, z), (0.1, back + 0.02, z + side * 0.07)], 0.012, "fabric", srgb(CREAM), detail=4)
    shape.tube([(-HALF, back, 0.06), (HALF, back, 0.06)], 0.045, "fabric", srgb(TEAL), detail=6)
    shape.box((0.34, 0.02, 0.3), (0.52, back + 0.012, 0.46), "fabric", srgb(CORAL), turn=(0, 0.12, 0), bevel=0.008)
    # Inside: a glowing back wall, a floor cloth, a bedroll and a pillow. The canvas sags, so the wall stays clear of it.
    shape.add([(-HALF + 0.24, 0.25, 0.05), (HALF - 0.24, 0.25, 0.05), (0, 0.25, TALL - 0.38)], [[0, 1, 2]], "glow-room", srgb(0xD98A3A))
    shape.box((HALF * 1.8, 1.7, 0.05), (0, -0.45, 0.03), "fabric", srgb(LINING), bevel=0.02)
    shape.box((0.6, 1.2, 0.14), (-0.38, -0.55, 0.12), "fabric", srgb(TEAL), bevel=0.07, rounds=2, cuts=2, wobble=0.015)
    shape.box((0.46, 0.3, 0.14), (-0.38, -0.12, 0.24), "fabric", srgb(CREAM), bevel=0.07, rounds=2, cuts=2, wobble=0.02)
    shape.tube([(0.22, -0.55, 0.19), (0.72, -0.5, 0.19)], 0.16, "fabric", srgb(CORAL), detail=12)
    lantern(shape, (0, -LONG + 0.2, TALL - 0.55), 0.85)


@functools.cache
def _stone():
    made = Shape("fire-stone", seed=330)
    made.box((0.27, 0.22, 0.18), (0, 0, 0), "stone", srgb(0xB8AAB8), bevel=0.07, rounds=2, wobble=0.035)
    return source(made)


def _log(shape, start, end, radius, bark=BARK):
    """A round log with pale cut ends."""
    a, b = Vector(start), Vector(end)
    along = (b - a).normalized()
    shape.tube([a, a.lerp(b, 0.5), b], [radius, radius * 0.96, radius * 0.9], "wood", shape.vary(bark, 0.1), detail=8)
    for at, way in ((a, -1), (b, 1)):
        shape.tube([at - along * way * 0.005, at + along * way * 0.012], radius * 0.74, "wood", shape.vary(CUT, 0.06), detail=8)


def _fire(shape):
    for k in range(3):
        a = k * TAU / 3 + 0.4
        out = Vector((math.cos(a), math.sin(a), 0))
        _log(shape, out * 0.55 + Vector((0, 0, 0.09)), -out * 0.36 + Vector((0, 0, 0.2 + k * 0.055)), 0.085)
    for k in range(9):
        at = (shape.jitter(0.22), shape.jitter(0.22), 0.05)
        shape.ball(0.04 + shape.jitter(0.012), at, "glow-lamp", srgb(0xFF6A2C), detail=6)
    shape.lathe([(0.56, 0.045), (0, 0.055)], (0, 0, 0), "stone", srgb(0x5E4A42), detail=18)
    # A kettle hung from three sticks.
    top = Vector((0, 0, 1.45))
    for k in range(3):
        a = k * TAU / 3 + 1.5
        shape.tube([(math.cos(a) * 0.68, math.sin(a) * 0.68, 0), top + Vector((-math.cos(a) * 0.08, -math.sin(a) * 0.08, 0.12))], 0.026, "wood", srgb(TIMBER), detail=6)
    shape.tube([top, (0, 0, 1.08)], 0.01, "metal", srgb(IRON), detail=4)
    shape.lathe([(0, 0), (0.13, 0.01), (0.18, 0.09), (0.16, 0.2), (0.09, 0.24), (0.04, 0.27), (0, 0.27)], (0, 0, 0.82), "satin", srgb(TEAL), detail=14)
    shape.ring(0.13, 0.012, (0, 0, 1.03), "metal", srgb(IRON), turn=(math.pi / 2, 0, 0), detail=16, sides=5)
    shape.tube([(0.14, 0, 0.92), (0.27, 0, 1.02)], [0.035, 0.018], "satin", srgb(TEAL), detail=8)


def _earth(shape, at, turn):
    """Trodden earth round the fire, lying on the ground, so the camp stands out of the grass."""
    spin = Matrix.Rotation(turn, 4, "Z")
    rings, count = 4, 28
    verts = [(0, 0, 0.035)]
    for k in range(1, rings + 1):
        for i in range(count):
            a = i / count * TAU
            reach = 1.85 * k / rings * (1 + (0.16 * math.sin(a * 3 + 1) + 0.08 * math.sin(a * 7)) * (k == rings))
            spot = at + spin @ Vector((math.cos(a) * reach, math.sin(a) * reach, 0))
            verts.append((math.cos(a) * reach, math.sin(a) * reach, layout.height(spot.x, spot.y) - at.z + (0.035 if k < rings else 0.005)))
    faces = [[0, 1 + i, 1 + (i + 1) % count] for i in range(count)]
    for k in range(rings - 1):
        low, high = 1 + k * count, 1 + (k + 1) * count
        faces += [[low + i, high + i, high + (i + 1) % count, low + (i + 1) % count] for i in range(count)]
    shape.add(verts, faces, "stone", srgb(0xC49A6C))


def _flames(shape):
    """Tongues of flame, hottest and palest in the middle."""
    tongues = [(0.0, 0.0, 0.17, 0.72, 0xFF7A22), (0.14, 0.05, 0.1, 0.46, 0xF4521E), (-0.13, 0.08, 0.1, 0.5, 0xFF6A20),
               (-0.03, -0.13, 0.11, 0.42, 0xFFA030), (0.01, -0.04, 0.085, 0.46, 0xFFD260)]  # fmt: skip
    for x, y, r, tall, colour in tongues:
        lean = shape.jitter(0.06)
        shape.tube([(x, y, 0.08), (x + lean, y, 0.08 + tall * 0.3), (x - lean * 0.6, y, 0.08 + tall * 0.68), (x + lean * 0.8, y, 0.08 + tall)], [r * 0.6, r, r * 0.5, 0.005], "glow-lamp", srgb(colour), detail=6, steps=2)


def _seats(shape):
    """Logs to sit on, round the fire. The first is the camper's: the layout seats them on top of it."""
    top = layout.SEATS["camper"][3]
    for (x, y), high, turn, long in (((-1.1, -0.9), top, 0.7, 1.15), ((0.25, 1.32), 0.45, 1.62, 1.25)):
        # A sitter faces `turn`; the log lies across.
        along = Vector((math.cos(turn), math.sin(turn), 0)) * long / 2
        middle = Vector((x, y, high - 0.22))
        _log(shape, middle - along, middle + along, 0.22, 0x6B4A36)
        for k in (-0.6, 0.6):
            shape.ball(0.05, tuple(middle + along * k + Vector((0, 0, 0.21))), "wood", srgb(BARK), detail=8)
    # A stump with a mug on it, and a blanket over the camper's log.
    shape.lathe([(0, 0), (0.2, 0), (0.17, 0.32), (0, 0.32)], (-0.25, -1.55, 0), "wood", srgb(BARK), detail=12)
    shape.lathe([(0.15, 0.322), (0, 0.33)], (-0.25, -1.55, 0), "wood", srgb(CUT), detail=12)
    shape.lathe([(0, 0), (0.06, 0), (0.065, 0.13), (0.052, 0.13), (0, 0.11)], (-0.25, -1.55, 0.33), "ceramic", srgb(CORAL), detail=12)


def build(collection):
    """Adds the tent and the fire at their places. Returns their lamps as (point, watts at night, colour, watts by day)."""
    at, turn = layout.placed("tent"), layout.PLACES["tent"]["turn"]
    tent = Shape("tent", seed=331)
    _tent(tent)
    tent.finish(collection, at=at, turn=(0, 0, turn))
    tent_frame = transform(at, (0, 0, turn))

    hearth = layout.placed("camp-fire")
    spin = layout.PLACES["camp-fire"]["turn"]
    frame = transform(hearth, (0, 0, spin))
    fire = Shape("camp-fire", seed=332)
    _fire(fire)
    _seats(fire)
    _earth(fire, hearth, spin)
    fire.finish(collection, at=hearth, turn=(0, 0, spin))
    stone = _stone()
    for k in range(10):
        a = k / 10 * TAU
        place = transform((math.cos(a) * 0.62, math.sin(a) * 0.62, 0.06), (fire.random.uniform(-0.1, 0.1), 0, a + math.pi / 2), fire.random.uniform(0.85, 1.15))
        copy_of(stone, collection, frame @ place)
    flames = Shape("camp-flames", seed=333)
    _flames(flames)
    body = flames.finish(collection, at=hearth, turn=(0, 0, spin), scale=1.3)
    keep_turning(body, "sway", axis=(0, 0, 1), speed=4.0, excited=1.5, reach=0.55)

    warm = (1.0, 0.62, 0.3)
    return [
        (frame @ Vector((0, 0, 0.75)), 110, EMBER, 4),
        (tent_frame @ Vector((0, -LONG + 0.45, 1.1)), 12, warm, 3),
        (tent_frame @ Vector((0, -LONG - 0.35, 1.3)), 6, warm, 0),
    ]
