"""The cafe: plaster walls, tiled hip roof with the giant mug, chimney, awning, window boxes and the sign.

The front faces -Y. The company name is a separate object, because the browser writes its own text there.
"""

import math
import os

import bpy
from mathutils import Matrix, Vector

from buildings import display
from kit.palette import (
    COFFEE,
    CORAL,
    CREAM,
    IRON,
    LEAF,
    MUSTARD,
    STONE,
    TEAL,
    TIMBER,
    WARM_LIGHT,
    WHITE,
)
from kit.joinery import door
from kit.shaping import TAU, Shape, copy_of, mix, smoothstep, srgb, transform
from kit.walls import REVEAL, beam, chimney, plinth, wall, wall_lantern, window
from props import backyard, plants, potted

WIDTH, DEPTH, WALL = 5.0, 3.6, 2.6
EAVE_X, EAVE_Y = WIDTH / 2 + 0.42, DEPTH / 2 + 0.42
RIDGE, RISE = 0.75, 1.95
DOOR = (-0.52, 0.52, 0.0, 2.0)
WINDOWS = [(-2.12, -0.88, 0.86, 1.96), (0.88, 2.12, 0.86, 1.96)]
SIDE_WINDOW = (-0.62, 0.62, 0.9, 1.9)
# Behind the house, in the frame of its back wall.
KITCHEN_DOOR, KITCHEN_WINDOW = -0.85, (0.55, 1.75, 0.95, 1.95)
KITCHEN_LANTERN = (-0.05, -0.03, 1.8)
CHROME_WARM = 0xE6D9C8


def _walls(shape, inset=0.0, reveal=REVEAL):
    wide, deep = WIDTH / 2 - inset, DEPTH / 2 - inset
    with shape.placed((0, -deep, 0)):
        wall(shape, wide * 2, WALL, [DOOR, *WINDOWS], CREAM, reveal)
    with shape.placed((0, deep, 0), (0, 0, math.pi)):
        wall(shape, wide * 2, WALL, [KITCHEN_WINDOW], CREAM, reveal)
    for side in (-1, 1):
        with shape.placed((side * wide, 0, 0), (0, 0, side * math.pi / 2)):
            wall(shape, deep * 2, WALL, [SIDE_WINDOW], CREAM, reveal)


def _timber(shape):
    for x in (-1, 1):
        for y in (-1, 1):
            beam(shape, (0.24, 0.24, WALL + 0.1), (x * WIDTH / 2, y * DEPTH / 2, WALL / 2))
    for y in (-1, 1):
        beam(shape, (WIDTH + 0.1, 0.18, 0.2), (0, y * (DEPTH / 2 + 0.02), WALL - 0.12))
    for x in (-1, 1):
        beam(shape, (0.18, DEPTH + 0.1, 0.2), (x * (WIDTH / 2 + 0.02), 0, WALL - 0.12))
        for y in (-1, 1):
            beam(shape, (0.1, 0.13, 0.95), (x * (WIDTH / 2 + 0.02), y * 1.32, 2.0), turn=(y * 0.75, 0, 0))
    # Rafter tails under the eaves.
    for i in range(11):
        x = -WIDTH / 2 + 0.1 + i * (WIDTH - 0.2) / 10
        beam(shape, (0.09, 0.62, 0.1), (x, -DEPTH / 2 - 0.16, WALL - 0.03))
    for i in range(8):
        y = -DEPTH / 2 + 0.12 + i * (DEPTH - 0.24) / 7
        beam(shape, (0.62, 0.09, 0.1), (WIDTH / 2 + 0.16, y, WALL - 0.03))


def _door(shape):
    planks = 5
    left, right, _, high = DOOR
    wide = (right - left - 0.06) / planks
    for i in range(planks):
        shape.box(
            (wide - 0.008, 0.07, high),
            (left + 0.03 + wide * (i + 0.5), 0.09 + shape.jitter(0.006), high / 2 + 0.02),
            "wood",
            shape.vary(0x6B4A3A, 0.14),
            bevel=0.014,
        )
    for z in (0.5, 1.62):
        shape.box((0.62, 0.02, 0.055), (left + 0.36, 0.045, z), "metal", srgb(IRON), bevel=0.008)
    shape.ring(0.145, 0.026, (0, 0.045, 1.3), "wood", srgb(TIMBER), turn=(math.pi / 2, 0, 0), detail=24)
    shape.lathe(
        [(0, 0), (0.14, 0), (0.14, 0.012), (0, 0.012)],
        (0, 0.05, 1.3),
        "glow-room",
        srgb(WARM_LIGHT),
        turn=(math.pi / 2, 0, 0),
    )
    shape.ball(0.045, (right - 0.16, 0.02, 1.0), "metal", srgb(0xD9A441), detail=12)
    for side in (-1, 1):
        beam(shape, (0.15, 0.2, high + 0.1), (side * (right + 0.05), -0.03, high / 2 + 0.05))
    beam(shape, (right - left + 0.36, 0.22, 0.17), (0, -0.04, high + 0.07))
    shape.box(
        (1.5, 0.62, 0.15), (0.0, -0.36, 0.045), "stone", shape.vary(STONE), bevel=0.05, rounds=2, cuts=3, wobble=0.03
    )


def _room(shape):
    """What shows through the glass: warm walls, a shelf of cups and jars, a counter and a hanging lamp."""
    w, d, h = WIDTH / 2 - 0.12, DEPTH / 2 - 0.22, WALL - 0.02
    corners = [(x, y, z) for x in (-w, w) for y in (-d, d) for z in (0.06, h)]
    shape.add(corners, [[0, 4, 6, 2]], "wood", 0x9C6B45)
    shape.add(corners, [[1, 3, 7, 5], [2, 6, 7, 3]], "plaster", 0xD98F56)
    shape.box((3.6, 0.5, 0.95), (0.1, 0.55, 0.5), "wood", srgb(0x7A4E34), bevel=0.02)
    shape.box((3.8, 0.62, 0.08), (0.1, 0.52, 1.0), "wood", srgb(0xC89058), bevel=0.02)
    for z in (1.42, 1.85):
        shape.box((4.2, 0.28, 0.05), (0, d - 0.16, z), "wood", srgb(0x7A4E34), bevel=0.01)
        for i in range(15):
            x = -1.95 + i * 0.28 + shape.jitter(0.05)
            colour = shape.random.choice([CORAL, TEAL, WHITE, MUSTARD, WHITE])
            r, tall = shape.random.uniform(0.06, 0.085), shape.random.uniform(0.13, 0.27)
            shape.lathe(
                [(0, 0), (r * 0.8, 0), (r, tall * 0.4), (r * 0.75, tall), (0, tall)],
                (x, d - 0.18, z + 0.02),
                "ceramic",
                srgb(colour),
                detail=10,
            )
    for x in (-1.45, 1.45):
        shape.tube([(x, -0.35, h), (x, -0.35, 2.02)], 0.012, "metal", srgb(IRON), detail=5)
        shape.lathe(
            [(0.04, 0.2), (0.09, 0.17), (0.24, 0), (0.22, 0), (0.05, 0.16)],
            (x, -0.35, 1.84),
            "satin",
            srgb(CORAL),
            detail=16,
        )
        shape.ball(0.075, (x, -0.35, 1.86), "glow-room", srgb(WARM_LIGHT), detail=10)
    # An espresso machine and a cake stand on the counter.
    shape.box((0.62, 0.36, 0.4), (-1.3, 0.55, 1.24), "metal", srgb(CHROME_WARM), bevel=0.05, rounds=2)
    shape.lathe(
        [(0, 0), (0.1, 0), (0.025, 0.05), (0.025, 0.14), (0.2, 0.16), (0.2, 0.18), (0, 0.18)],
        (1.35, 0.5, 1.04),
        "ceramic",
        srgb(WHITE),
        detail=16,
    )
    shape.lathe([(0.14, 0), (0.15, 0.06), (0.1, 0.12), (0, 0.13)], (1.35, 0.5, 1.22), "satin", srgb(COFFEE), detail=14)


def _roof_height(t):
    """Height above the eave at slope position t (0 eave, 1 ridge), with a slight sag."""
    return RISE * t - 0.13 * math.sin(math.pi * t)


def _roof(shape):
    planes = [
        # half width at the eave and ridge, distance to the centre at the eave and ridge, turn
        (EAVE_X, RIDGE, EAVE_Y, 0.0, 0.0),
        (EAVE_X, RIDGE, EAVE_Y, 0.0, math.pi),
        (EAVE_Y, 0.0, EAVE_X, RIDGE, math.pi / 2),
        (EAVE_Y, 0.0, EAVE_X, RIDGE, -math.pi / 2),
    ]
    rows = 11
    for low_half, high_half, far, near, turn in planes:
        slope = math.hypot(far - near, RISE)

        def on_roof(u, t, lift):
            """u in -1..1 across the plane, t up the slope, lift along the plane normal."""
            half = low_half + (high_half - low_half) * t
            out = far + (near - far) * t
            return Vector((u * half, -out - lift * RISE / slope, _roof_height(t) + lift * (far - near) / slope))

        with shape.placed((0, 0, WALL + 0.02), (0, 0, turn)):
            under = [on_roof(u, k / 6, -0.05) for k in range(7) for u in (-1, 1)]
            shape.add(under, [[2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2] for k in range(6)], "wood", 0x5A2C26)
            shape.box(
                (low_half * 2, 0.07, 0.17),
                (0, -far + 0.04, -0.03),
                "wood",
                shape.vary(TIMBER),
                bevel=0.018,
                cuts=5,
                wobble=0.012,
            )
            for row in range(rows):
                t0 = row / rows - 0.018
                t1 = min(1.0, (row + 1.45) / rows)
                half = low_half + (high_half - low_half) * (t0 + t1) / 2
                count = max(1, round(half * 2 / 0.27))
                offset = 0.5 if row % 2 else 0.0
                edges = [-1.0, *[-1 + 2 * (i + offset) / count for i in range(0 if offset else 1, count)], 1.0]
                for a, b in zip(edges, edges[1:]):
                    if (b - a) * half < 0.05:
                        continue
                    _tile(shape, on_roof, a, b, t0, t1)
    # Ridge and hip caps.
    top = WALL + 0.02
    ends = [Vector((x * EAVE_X, y * EAVE_Y, 0)) for x in (-1, 1) for y in (-1, 1)]
    for corner in ends:
        for k in range(10):
            t0, t1 = k / 10 - 0.01, (k + 1.25) / 10
            a, b = (
                Vector(
                    (
                        math.copysign(EAVE_X + (RIDGE - EAVE_X) * t, corner.x),
                        corner.y * (1 - t),
                        top + _roof_height(t) + 0.055,
                    )
                )
                for t in (t0, min(1.0, t1))
            )
            shape.tube([a, b], [0.125, 0.095], "tile", shape.vary(0xD9553F, 0.13), detail=10)
    for k in range(6):
        x = -RIDGE - 0.08 + k * (2 * RIDGE + 0.1) / 6
        shape.tube(
            [(x, 0, top + RISE + 0.05), (x + 0.34, 0, top + RISE + 0.035)],
            [0.135, 0.105],
            "tile",
            shape.vary(0xD9553F, 0.13),
            detail=10,
        )


def _tile(shape, on_roof, a, b, t0, t1):
    """One curved clay tile with a round lower lip. It lies on the one below and is never quite straight."""
    colour = shape.vary(shape.random.choice([CORAL, CORAL, 0xE05A46, 0xF27E62, 0xCF4C3C]), 0.12)
    slip, lift = shape.jitter(0.006), shape.random.uniform(0.0, 0.014)
    verts, faces = [], []
    across, along = 5, 3
    for thick in (0.0, 0.032):
        for k in range(along + 1):
            v = k / along
            for i in range(across + 1):
                u = i / across
                bow = 1 - (2 * u - 1) ** 2
                t = t0 + (t1 - t0) * v + slip - (0.022 * bow if k == 0 else 0)
                gap = 0.01 * (1 - 2 * u)
                height = 0.012 + lift + 0.035 * (1 - v) + 0.03 * bow + thick
                verts.append(on_roof(a + (b - a) * u + gap * 0.4, t, height))
    n = across + 1
    top = n * (along + 1)
    for k in range(along):
        for i in range(across):
            q = [k * n + i, k * n + i + 1, (k + 1) * n + i + 1, (k + 1) * n + i]
            faces.append([top + j for j in q])
    for i in range(across):
        faces.append([i, i + 1, top + i + 1, top + i])
    for k in range(along):
        faces.append([(k + 1) * n, k * n, top + k * n, top + (k + 1) * n])
        r = across
        faces.append([k * n + r, (k + 1) * n + r, top + (k + 1) * n + r, top + k * n + r])
    shape.add(verts, faces, "tile", colour)


def _mug(shape):
    """The giant coffee mug, riding a little cradle on the ridge."""
    base = WALL + RISE + 0.22
    for x in (-0.42, 0.42):
        beam(shape, (0.12, 0.95, 0.13), (x, 0, base - 0.06))
    for y in (-0.36, 0.36):
        for x in (-0.42, 0.42):
            beam(shape, (0.1, 0.1, 0.5), (x, y, base - 0.28))
    with shape.placed((0, 0, base), (0.03, 0.05, 0.0)):
        body = [
            (0, 0.02), (0.46, 0.02), (0.5, 0.0), (0.56, 0.04), (0.62, 0.16), (0.655, 0.42), (0.665, 0.78), (0.67, 1.0),
            (0.665, 1.06), (0.64, 1.085), (0.61, 1.07), (0.6, 1.0), (0.59, 0.8),
        ]  # fmt: skip
        white, clay = srgb(WHITE), srgb(0xC99468)
        coral = srgb(CORAL)

        def glaze(v):
            if v.z < 0.05:
                return clay
            return coral if 1.03 < v.z else white

        shape.lathe(body, (0, 0, 0), "ceramic", glaze, detail=48)
        shape.lathe([(0.6, 0.93), (0.44, 0.935), (0.2, 0.94), (0, 0.94)], (0, 0, 0), "gloss", srgb(COFFEE), detail=40)
        shape.tube(
            [(0.6, 0, 0.88), (0.86, 0, 0.9), (1.05, 0, 0.7), (1.03, 0, 0.42), (0.85, 0, 0.25), (0.6, 0, 0.24)],
            [0.1, 0.092, 0.088, 0.088, 0.092, 0.1],
            "ceramic",
            white,
            detail=14,
            steps=5,
        )
        # A coral heart on the front of the mug.
        heart = []
        for k in range(28):
            a = k / 28 * TAU
            hx = 16 * math.sin(a) ** 3 / 17
            hz = (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a)) / 17
            heart.append((hx * 0.21, hz * 0.21))
        rim = [Vector((px, -math.sqrt(0.672**2 - px**2), 0.53 + pz)) for px, pz in heart]
        shape.add(
            [Vector((0, -0.682, 0.53)), *rim], [[0, k + 1, (k + 1) % 28 + 1] for k in range(28)], "ceramic", coral
        )


def _awning(shape):
    stripes, half = 11, 2.42
    top, front = Vector((0, -DEPTH / 2 - 0.06, 2.44)), Vector((0, -DEPTH / 2 - 1.28, 2.0))
    across, along = 4, 7
    for i in range(stripes):
        left = -half + 2 * half * i / stripes
        wide = 2 * half / stripes
        verts, faces = [], []
        for k in range(along + 3):
            for j in range(across + 1):
                u = j / across
                x = left + wide * u
                belly = 0.02 * math.sin(math.pi * u)
                if k <= along:
                    t = k / along
                    p = top.lerp(front, t)
                    sag = 0.1 * math.sin(math.pi * t) + 0.03 * math.sin(math.pi * t) * math.cos(x * 5.2)
                    verts.append((x, p.y, p.z - sag + belly * t))
                else:
                    drop = (k - along) / 2
                    scallop = 0.1 * math.sin(math.pi * u) if k == along + 2 else 0.0
                    flutter = 0.03 * math.sin(x * 7) * drop
                    verts.append((x, front.y - 0.025 * drop - flutter - belly, front.z - 0.17 * drop - scallop))
        n = across + 1
        for k in range(along + 2):
            for j in range(across):
                faces.append([k * n + j, (k + 1) * n + j, (k + 1) * n + j + 1, k * n + j + 1])
        shape.add(verts, faces, "fabric", shape.vary(WHITE if i % 2 else TEAL, 0.04))
    shape.tube(
        [(-half + 0.02, front.y + 0.05, front.z - 0.035), (half - 0.02, front.y + 0.05, front.z - 0.035)],
        0.026,
        "wood",
        srgb(TIMBER),
        detail=8,
    )
    shape.tube([(-half, top.y, top.z), (half, top.y, top.z)], 0.035, "wood", srgb(TIMBER), detail=8)
    for side in (-1, 1):
        x = side * (half - 0.06)
        shape.tube(
            [(x, -DEPTH / 2, 1.62), (x, -DEPTH / 2 - 0.62, 1.72), (x, front.y + 0.03, front.z - 0.03)],
            0.02,
            "metal",
            srgb(IRON),
            detail=6,
            steps=4,
        )


def _sign_board(shape):
    with shape.placed((0, -EAVE_Y - 0.12, 2.98), (-0.06, 0, 0.0)):
        shape.box(
            (3.1, 0.09, 0.66), (0, 0, 0), "wood", shape.vary(0x6B4634, 0.04), bevel=0.05, rounds=2, cuts=5, wobble=0.012
        )
        shape.box((2.92, 0.04, 0.5), (0, -0.04, 0), "wood", srgb(0xFFF4E2), bevel=0.02, rounds=2)
        for x in (-1.2, 1.2):
            shape.tube(
                [(x, 0.05, -0.28), (x, 0.16, -0.38), (x, 0.5, -0.36)], 0.022, "metal", srgb(IRON), detail=6, steps=3
            )
            shape.tube([(x, 0.05, 0.24), (x, 0.55, 0.12)], 0.018, "metal", srgb(IRON), detail=6)


def _sign_lamps(shape):
    """Two gooseneck lamps leaning over the sign, so the name reads at night. Returns the bulb positions."""
    bulbs = []
    for x in (-0.85, 0.85):
        shape.tube(
            [(x, -1.72, 3.0), (x, -1.95, 3.5), (x, -2.35, 3.74), (x, -2.68, 3.68), (x, -2.74, 3.6)],
            0.018,
            "metal",
            srgb(IRON),
            detail=7,
            steps=3,
        )
        with shape.placed((x, -2.75, 3.47), (-0.35, 0, 0)):
            shape.lathe(
                [(0.03, 0.15), (0.05, 0.12), (0.14, 0), (0.125, 0), (0.04, 0.11)],
                (0, 0, 0),
                "satin",
                srgb(TEAL),
                detail=16,
            )
            shape.ball(0.05, (0, 0, 0.02), "glow-lamp", srgb(WARM_LIGHT), detail=10)
        bulbs.append(Vector((x, -2.75, 3.44)))
    return bulbs


def _sign_text(collection, text):
    """Placeholder words. Task 05 replaces this object with live text."""
    curve = bpy.data.curves.new("cafe-sign-text", "FONT")
    curve.body = text
    curve.font = bpy.data.fonts.load(
        os.path.join(os.path.dirname(__file__), "../../video/assets/fonts/bricolage-grotesque-latin.woff2")
    )
    curve.align_x, curve.align_y = "CENTER", "CENTER"
    curve.size, curve.extrude = 0.36, 0.004
    curve.offset = 0.004
    words = bpy.data.objects.new("cafe-sign-text", curve)
    paint = bpy.data.materials.new("sign-ink")
    paint.use_nodes = True
    shader = paint.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*srgb(0x4B3158), 1)
    shader.inputs["Roughness"].default_value = 0.6
    curve.materials.append(paint)
    words.matrix_world = (
        Matrix.Translation((0, -EAVE_Y - 0.12, 2.98))
        @ transform(turn=(-0.06, 0, 0))
        @ transform((0, -0.068, 0), (math.pi / 2, 0, 0))
    )
    collection.objects.link(words)
    return words


def _kitchen(shape, collection, frame):
    """The back: a kitchen door with its lantern, a lit window over a box of herbs, a milk churn and the morning's vegetables.
    Returns the herbs."""
    door(shape, (KITCHEN_DOOR, 0, 0.02), 0.95, 1.95, 0x3E9088, proud=0.12)
    wall_lantern(shape, KITCHEN_LANTERN)
    window(shape, KITCHEN_WINDOW)
    left, right, low, high = KITCHEN_WINDOW
    # The lining stands close behind, so the lit kitchen is a picture: a shelf with jars between two curtains.
    pane = [(left, 0.15, low), (right, 0.15, low), (right, 0.15, high), (left, 0.15, high)]
    shape.add(pane, [[0, 1, 2, 3]], "glow-room", lambda v: mix(srgb(0x4A1E08), srgb(0x9A5418), smoothstep(low, high, v.z)))
    shape.box((right - left - 0.44, 0.02, 0.035), ((left + right) / 2, 0.135, low + 0.52), "wood", srgb(0x6B3F28), bevel=0.004)
    for k, (colour, tall) in enumerate(((TEAL, 0.17), (WHITE, 0.12), (MUSTARD, 0.2), (CORAL, 0.13), (WHITE, 0.18))):
        shape.box((0.1, 0.02, tall), (left + 0.36 + k * 0.135, 0.13, low + 0.54 + tall / 2), "ceramic", srgb(colour), bevel=0.009)
    for side in (-1, 1):
        edge = left if side < 0 else right
        rows = [[(edge - side * 0.27 * k / 6 * (0.7 + 0.3 * z), 0.122 + 0.008 * (-1) ** k, low + (high - low) * z) for k in range(7)][::side] for z in (1, 0.5, 0)]
        shape.sheet(rows, "fabric", shape.vary(WHITE, 0.03), thick=0.004)
    for side in (-1, 1):
        beam(shape, (0.13, 0.1, 0.95), (side * 2.12, -0.02, 2.0), turn=(0, -side * 0.75, 0))
    backyard.milk_churn(shape, (-1.88, -0.38, 0.02), 1.1)
    backyard.produce_box(shape, (0.72, -0.42, 0.0), (CORAL, 0xE05A46), 0.08)
    backyard.produce_box(shape, (1.5, -0.46, 0.0), (0x86A85A, LEAF), -0.12)
    return potted.herb_box(collection, frame, KITCHEN_WINDOW, shape.random)


def _far_eaves(shape):
    """Rafter tails under the back and the west eaves."""
    for i in range(11):
        x = -WIDTH / 2 + 0.1 + i * (WIDTH - 0.2) / 10
        with shape.placed((x, DEPTH / 2, WALL - 0.03), (0, math.pi / 4, 0)):
            shape.tube([(0, -0.1, 0), (0, 0.47, 0)], 0.066, "wood", shape.vary(TIMBER, 0.1), detail=4)
    for i in range(8):
        y = -DEPTH / 2 + 0.12 + i * (DEPTH - 0.24) / 7
        with shape.placed((-WIDTH / 2, y, WALL - 0.03), (math.pi / 4, 0, 0)):
            shape.tube([(0.1, 0, 0), (-0.47, 0, 0)], 0.066, "wood", shape.vary(TIMBER, 0.1), detail=4)


def build(collection, movers, sign="The Corner Cafe"):
    """Adds the cafe at the origin. Returns its objects and the points other pieces attach to."""
    structure = Shape("cafe", seed=11)
    _walls(structure)
    plinth(structure, WIDTH, DEPTH, DOOR[:2])
    _timber(structure)
    front = structure.placed((0, -DEPTH / 2, 0))
    with front:
        for opening in WINDOWS:
            window(structure, opening)
        _door(structure)
        wall_lantern(structure, (0.71, -0.03, 1.72))
    for side in (-1, 1):
        with structure.placed((side * WIDTH / 2, 0, 0), (0, 0, side * math.pi / 2)):
            window(structure, SIDE_WINDOW, boxed=side > 0)
    _room(structure)
    _sign_board(structure)
    sign_bulbs = _sign_lamps(structure)
    _mug(structure)
    smoke = chimney(structure, 1.35, 0.35, WALL + 0.5, 5.1)
    body = structure.finish(collection)

    roof = Shape("cafe-roof", seed=12)
    _roof(roof)
    roof_body = roof.finish(collection)

    awning = Shape("cafe-awning", seed=13)
    _awning(awning)
    awning_body = awning.finish(collection, weighted=False)

    # An inner skin, so the lamps in the room do not light the stones and sills that sit in the wall. It meets the
    # reveals of the outer wall and has none of its own: two faces in one plane bake as black patches.
    lining = Shape("cafe-lining", seed=14)
    _walls(lining, 0.16, reveal=0.0)
    lining_body = lining.finish(collection)

    # Shapes of their own, so that nothing at the front changes when the back does.
    behind = transform((0, DEPTH / 2, 0), (0, 0, math.pi))
    back = Shape("cafe-back", seed=15)
    _far_eaves(back)
    with back.placed((0, DEPTH / 2, 0), (0, 0, math.pi)):
        herbs = _kitchen(back, collection, behind)
    back_body = back.finish(collection)

    display_body = display.build(WINDOWS, -DEPTH / 2 + 0.17).finish(collection)

    text = _sign_text(movers, sign)

    boxes = []
    kinds = plants.flower_kinds()
    rng = structure.random
    spots = [((o[0] + o[1]) / 2, -DEPTH / 2 - 0.24, 0.0, o[2] - 0.11) for o in WINDOWS]
    spots.append((WIDTH / 2 + 0.24, 0.0, math.pi / 2, SIDE_WINDOW[2] - 0.11))
    for x, y, turn, z in spots:
        frame = transform((x, y, z), (0, 0, turn))
        for i in range(17):
            along = -0.58 + i * 1.16 / 16 + rng.uniform(-0.03, 0.03)
            kind = kinds["trailing"] if i % 4 == 1 else kinds[rng.choice(["coral", "white", "mustard", "coral"])]
            local = transform(
                (along, rng.uniform(-0.09, 0.03), 0),
                (rng.uniform(0.0, 0.35), rng.uniform(-0.25, 0.25), rng.uniform(0, TAU)),
                rng.uniform(0.6, 0.85),
            )
            boxes.append(copy_of(kind, collection, frame @ local))
    return {
        "objects": [body, roof_body, awning_body, lining_body, display_body, back_body, text, *boxes, *herbs],
        "smoke": smoke,
        "sign_bulbs": sign_bulbs,
        "back_lantern": behind @ (Vector(KITCHEN_LANTERN) + Vector((0, -0.4, -0.17))),
    }
