"""The workshop: cream plaster in a timber frame under a deep teal saw-tooth roof, a brass cog for a sign that turns,
and barn doors standing open to a warm room with a bench, tools, a blueprint and a small robot half built.

The front faces -Y. No words anywhere: the things in it say what it is.
"""

import functools
import math

import bmesh
from mathutils import Vector

from kit.lit_window import lit_window
from kit.palette import CHROME, CORAL, CREAM, DARK_WOOD, INK, IRON, MUSTARD, TEAL, TIMBER, WARM_LIGHT, WHITE, WOOD
from kit.shaping import TAU, Shape, copy_of, source, srgb, transform
from kit.turning import keep_turning
from kit.walls import beam, plinth, wall, wall_lantern
from land import layout
from props import potted, storage

NAME = "workshop"
WIDTH, DEPTH, WALL = 5.6, 3.6, 3.0
FRONT = -DEPTH / 2
OPENING = (-1.5, 1.5, 0.0, 2.55)
BACK = 0.2
# The floor boards lie above the highest ground under the house.
FLOOR = 0.12
# The saw-tooth roof: three teeth side by side, each rising to the east, and the whole roof rising a little to the back.
TEETH, RISE, TILT = 3, 1.3, 1.0
ROOF_HALF, ROOF_FRONT, ROOF_BACK = WIDTH / 2 + 0.12, FRONT - 0.3, -FRONT + 0.2
PLASTER, DAMP = CREAM, 0xC9A27C
FRAME = 0x7A5236
ROOF, ROOF_RIB, FASCIA = 0x1F7A78, 0x2A928C, 0x155A5E
BARN, BRACE = 0xC85B48, 0xF6E2BC
BRASS, COPPER, STEEL = 0xE3A93C, 0xC9744A, 0xAEB6C6
BLUEPRINT, CHALK = 0x2C62AC, 0xE4F2FF
EYE = 0x6FF2E2
# Behind and beside the house, each in the frame of its own wall.
SIDES = {"back": ((0, DEPTH / 2, 0), (0, 0, math.pi)), "east": ((WIDTH / 2, 0, 0), (0, 0, math.pi / 2)), "west": ((-WIDTH / 2, 0, 0), (0, 0, -math.pi / 2))}
OPENINGS = {"back": (1.2, 2.3, 1.05, 2.1), "east": (-0.45, 0.8, 1.3, 2.35), "west": (-0.9, 0.35, 1.2, 2.25)}
LEAN_TO = (-1.7, 0.8)
# High enough for the teeth to pass over the ridge below them.
COG, COG_RADIUS, COG_TEETH = Vector((-1.15, -1.55, 5.93)), 1.1, 14
PINION_RADIUS, PINION_TEETH, PINION_ANGLE = 0.57, 7, math.radians(-24)


def cog(shape, at, radius, teeth, thick, colour, spokes=0, turn=(math.pi / 2, 0, 0), kind="satin", phase=0.0, detail=1, worn_edges=True, plain=False):
    """A toothed wheel round `at`. It lies in the X-Y plane until turned; the default stands it facing -Y.

    `radius` is the pitch circle, half way up the teeth. With spokes the middle is open, without them it is a disc.
    """
    deep = min(radius * 0.2, 2.2 * radius / teeth)
    root, tip = radius - deep / 2, radius + deep / 2
    step = TAU / teeth
    outline = []
    for k in range(teeth):
        for share, r in ((-0.34, root), (-0.19, tip), (0.19, tip), (0.34, root)):
            a = phase + (k + share) * step
            outline.append((math.cos(a) * r, math.sin(a) * r))
        if detail > 1:
            a = phase + (k + 0.5) * step
            outline.append((math.cos(a) * root, math.sin(a) * root))
    inner = radius * 0.7 if spokes else radius * 0.22
    bm = bmesh.new()
    count = len(outline)
    rings = []
    for z in (-thick / 2, thick / 2):
        outer = [bm.verts.new((x, y, z)) for x, y in outline]
        inside = [bm.verts.new((x * inner / math.hypot(x, y), y * inner / math.hypot(x, y), z)) for x, y in outline]
        rings.append((outer, inside))
    (low, low_in), (high, high_in) = rings
    for k in range(count):
        n = (k + 1) % count
        bm.faces.new((high[k], high[n], high_in[n], high_in[k]))
        bm.faces.new((low[n], low[k], low_in[k], low_in[n]))
        bm.faces.new((low[k], low[n], high[n], high[k]))
        bm.faces.new((low_in[n], low_in[k], high_in[k], high_in[n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    worn = []
    if worn_edges:
        rims = [e for e in bm.edges if e.calc_face_angle(0) > 0.5]
        worn = bmesh.ops.bevel(bm, geom=rims, offset=min(0.028, deep * 0.2), segments=1, profile=0.5, affect="EDGES")["faces"]
    with shape.placed(at, turn):
        shape._take(bm, kind, shape.vary(colour, 0.03), worn)
        if spokes:
            for k in range(spokes):
                a = phase + k / spokes * TAU
                mid = (radius * 0.45)
                shape.box((radius * 0.62, radius * 0.17, thick * 0.6), (math.cos(a) * mid, math.sin(a) * mid, 0), kind, shape.vary(colour, 0.05), turn=(0, 0, a), bevel=0.02)
            if not plain:
                shape.ring(inner, radius * 0.035, (0, 0, thick / 2), kind, srgb(MUSTARD), detail=teeth * 2, sides=4)
        boss = radius * (0.27 if spokes else 0.3)
        round_sides = 8 if plain else 12
        shape.lathe([(0, -thick * 0.8), (boss, -thick * 0.8), (boss, thick * 0.6), (boss * 0.72, thick * 0.9), (0, thick * 0.9)], (0, 0, 0), kind, srgb(colour), detail=round_sides)
        shape.lathe([(boss * 0.36, thick * 0.9), (boss * 0.3, thick * 1.15), (0, thick * 1.2)], (0, 0, 0), kind, srgb(IRON), detail=6 if plain else 10)


@functools.cache
def _spare(colour, spokes):
    """A loose wheel. The heap in the cart and the odd ones on the bench are copies of these."""
    made = Shape(f"spare-cog-{colour:x}-{spokes}", seed=206)
    cog(made, (0, 0, 0), 0.2, 11 if spokes else 8, 0.07, colour, spokes=spokes, turn=(0, 0, 0), worn_edges=False, plain=True)
    return source(made)


def _copy_cog(collection, frame, at, radius, colour, turn, spokes=0):
    """A spare wheel of this size at `at`, in `frame`."""
    copy_of(_spare(colour, spokes), collection, frame @ transform(at, turn, radius / 0.2))


def _lift(y):
    """How far the roof has risen toward the back at depth `y`."""
    return TILT * (y - ROOF_FRONT) / (ROOF_BACK - ROOF_FRONT)


def _tooth(i):
    wide = 2 * ROOF_HALF / TEETH
    return -ROOF_HALF + i * wide, -ROOF_HALF + (i + 1) * wide


def roof_height(x, y):
    wide = 2 * ROOF_HALF / TEETH
    i = min(TEETH - 1, max(0, int((x + ROOF_HALF) / wide)))
    return WALL + RISE * (x - _tooth(i)[0]) / wide + _lift(y)


def _walls(shape):
    with shape.placed((0, FRONT, 0)):
        wall(shape, WIDTH, WALL, [OPENING], PLASTER, damp=DAMP, cell=0.45)
    for side, opening in OPENINGS.items():
        with shape.placed(*SIDES[side]):
            wall(shape, WIDTH if side == "back" else DEPTH, WALL, [opening], PLASTER, damp=DAMP, cell=0.5 if side == "back" else 0.45)
    # The front gables under the teeth, and the wedges of wall the rising roof leaves open at the sides and back.
    for i in range(TEETH):
        x0, x1 = _tooth(i)
        x0, x1 = max(x0, -WIDTH / 2), min(x1, WIDTH / 2)
        for y in (FRONT, -FRONT):
            face = [(x0, y, WALL), (x1, y, WALL), (x1, y, roof_height(x1 - 1e-4, y)), (x0, y, roof_height(x0 + 1e-4, y))]
            shape.add(face, [[0, 1, 2, 3] if y < 0 else [3, 2, 1, 0]], "plaster", shape.vary(PLASTER, 0.03))
    for x in (-WIDTH / 2, WIDTH / 2):
        face = [(x, FRONT, WALL), (x, -FRONT, WALL), (x, -FRONT, roof_height(x, -FRONT)), (x, FRONT, roof_height(x, FRONT))]
        shape.add(face, [[0, 1, 2, 3] if x > 0 else [3, 2, 1, 0]], "plaster", shape.vary(PLASTER, 0.03))


def _timber(shape):
    for x in (-1, 1):
        for y in (-1, 1):
            beam(shape, (0.24, 0.24, WALL + 0.1), (x * WIDTH / 2, y * DEPTH / 2, WALL / 2 - 0.05), colour=FRAME)
    beam(shape, (WIDTH + 0.16, 0.18, 0.22), (0, FRONT - 0.03, WALL - 0.08), colour=FRAME)
    for side in (-1, 1):
        beam(shape, (0.18, DEPTH + 0.1, 0.22), (side * (WIDTH / 2 + 0.02), 0, WALL - 0.08), colour=FRAME)
        x = side * (OPENING[1] + 0.09)
        beam(shape, (0.2, 0.3, OPENING[3] + 0.1), (x, FRONT + 0.04, OPENING[3] / 2), colour=FRAME)
        beam(shape, (0.12, 0.14, 0.62), (side * (WIDTH / 2 - 0.3), FRONT - 0.02, 2.66), turn=(0, -side * 0.85, 0), colour=FRAME)
    beam(shape, (OPENING[1] * 2 + 0.5, 0.34, 0.24), (0, FRONT + 0.02, OPENING[3] + 0.1), colour=TIMBER)
    # Pegs in the lintel.
    for x in (-1.5, -0.5, 0.5, 1.5):
        shape.ball(0.035, (x, FRONT - 0.16, OPENING[3] + 0.1), "metal", srgb(IRON), detail=8)


def _gables(shape, way):
    """A lit three-cornered window in each gable, and boards along the edge of each tooth. `way` is -1 at the front, 1 behind."""
    wall_y = -way * FRONT
    foot = WALL + 0.17 + (_lift(wall_y) if way > 0 else 0)
    for i in range(TEETH):
        x0, x1 = _tooth(i)
        wide = x1 - x0
        a = Vector((x0 + wide * 0.34, wall_y + way * 0.025, foot))
        b = Vector((x1 - 0.19, a.y, foot))
        c = Vector((x1 - 0.19, a.y, foot + (b.x - a.x) * RISE / wide))
        shape.add([a, b, c], [[0, 1, 2][::-way]], "glow-room", srgb(0xDC9A48))
        out = Vector((0, way * 0.04, 0))
        for p, q in ((a, b), (b, c), (c, a)):
            shape.tube([p + out, q + out], 0.055, "wood", srgb(FASCIA), detail=8)
        for share in (0.38, 0.68):
            x = a.x + (b.x - a.x) * share
            top = a.z + (c.z - a.z) * share
            shape.box((0.045, 0.045, top - a.z), (x, wall_y + way * 0.06, (a.z + top) / 2), "wood", srgb(FASCIA), bevel=0.01)


def _roof(shape):
    for i in range(TEETH):
        x0, x1 = _tooth(i)
        wide = x1 - x0
        low, high = WALL + 0.04, WALL + RISE + 0.04
        front = (Vector((x0, ROOF_FRONT, low)), Vector((x1, ROOF_FRONT, high)))
        back = (Vector((x0, ROOF_BACK, low + TILT)), Vector((x1, ROOF_BACK, high + TILT)))
        thick = Vector((0, 0, 0.09))
        corners = [front[0], front[1], back[1], back[0]]
        shape.add([*corners, *[p + thick for p in corners]], [[4, 5, 6, 7], [3, 2, 1, 0], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], "satin", srgb(ROOF))
        # Standing seams run up each slope.
        for k in range(7):
            y = ROOF_FRONT + 0.12 + k * (ROOF_BACK - ROOF_FRONT - 0.2) / 6.4
            z = _lift(y) + 0.105
            shape.tube([(x0 + 0.03, y, low + z), (x1 - 0.02, y, high + z)], 0.038, "satin", shape.vary(ROOF_RIB, 0.07), detail=4)
        # The upright face of the tooth, glazed: the skylight. Painted dark, or by dusk and night it burns out to white.
        face = [(x1 - 0.01, ROOF_FRONT + 0.12, high - RISE + 0.2 + _lift(ROOF_FRONT)), (x1 - 0.01, ROOF_BACK - 0.12, high - RISE + 0.2 + TILT),
                (x1 - 0.01, ROOF_BACK - 0.12, high - 0.08 + TILT), (x1 - 0.01, ROOF_FRONT + 0.12, high - 0.08)]
        shape.add(face, [[0, 1, 2, 3]], "glow-room", srgb(0xC08C48))
        for k in range(5):
            y = ROOF_FRONT + 0.14 + k * (ROOF_BACK - ROOF_FRONT - 0.28) / 4
            shape.box((0.07, 0.06, RISE - 0.2), (x1 + 0.01, y, WALL + RISE / 2 + 0.08 + _lift(y)), "wood", srgb(FASCIA), bevel=0.012)
        # A rooflight let into the slope, which the opening view looks down on.
        up = Vector((wide, 0, RISE)).normalized()
        lift = Vector((-RISE, 0, wide)).normalized() * 0.15
        corners = [Vector((x0 + wide * s, y, low + RISE * s + _lift(y))) + lift for s, y in ((0.24, -0.45), (0.76, -0.45), (0.76, 1.15), (0.24, 1.15))]
        shape.add(corners, [[0, 1, 2, 3]], "glow-room", srgb(0xD8953F))
        for p, q in zip(corners, corners[1:] + corners[:1]):
            shape.tube([p, q], 0.06, "satin", srgb(CREAM), detail=6)
        for share in (0.33, 0.67):
            shape.tube([corners[0].lerp(corners[1], share), corners[3].lerp(corners[2], share)], 0.028, "satin", srgb(FASCIA), detail=6)
        shape.tube([corners[1].lerp(corners[2], 0.5), corners[0].lerp(corners[3], 0.5)], 0.028, "satin", srgb(FASCIA), detail=6)
        # Boards along the front edge and the ridge.
        for y in (ROOF_FRONT, ROOF_BACK):
            z = _lift(y) + 0.03
            shape.tube([(x0 - 0.02, y, low + z), (x1 + 0.03, y, high + z)], 0.085, "wood", shape.vary(FASCIA, 0.05), detail=8)
            shape.tube([(x1, y, high + z), (x1, y, low + z)], 0.06, "wood", shape.vary(FASCIA, 0.05), detail=8)
        shape.tube([(x1, ROOF_FRONT, high + 0.06), (x1, ROOF_BACK, high + 0.06 + TILT)], 0.09, "satin", srgb(FASCIA), detail=8)
        for x, z in ((x1, high),):
            shape.ball(0.1, (x, ROOF_FRONT - 0.01, z + 0.04), "satin", srgb(BRASS), detail=8)
    shape.box((2 * ROOF_HALF + 0.1, 0.14, 0.14), (0, ROOF_FRONT + 0.02, WALL + 0.01), "wood", shape.vary(FASCIA), bevel=0.03, cuts=5, wobble=0.01)
    # A stove pipe behind the rooflight.
    shape.lathe([(0.14, 0), (0.14, 1.0), (0.24, 1.04), (0.24, 1.1), (0.03, 1.24), (0, 1.24)], (2.1, 1.6, roof_height(2.1, 1.6) - 0.1), "satin", srgb(0x8C86A0), detail=14)


def _pinion_at():
    reach = COG_RADIUS + PINION_RADIUS
    return COG + Vector((math.cos(PINION_ANGLE) * reach, 0, math.sin(PINION_ANGLE) * reach))


def _cog_stand(shape):
    """The timber frame that holds the two wheels, and the lamp that lights them at night. Returns the bulb."""
    # Each has two legs astride with a tie between them, and a strut that runs back to the strip between rooflight and ridge.
    for hub, astride, strut_x in ((COG, 0.8, -1.22), (_pinion_at(), 0.42, 0.7)):
        back = hub + Vector((0, 0.34, 0))
        shape.tube([hub + Vector((0, 0.05, 0)), back], 0.09, "satin", srgb(IRON), detail=12)
        top = back + Vector((0, 0.08, 0))
        tie = []
        for side in (-1, 1):
            x = back.x + side * astride
            foot = Vector((x, back.y + 0.12, roof_height(x, back.y + 0.12)))
            shape.tube([foot, top], 0.08, "wood", shape.vary(TIMBER, 0.06), detail=8)
            tie.append(foot.lerp(top, 0.6))
        shape.tube(tie, 0.055, "wood", srgb(TIMBER), detail=8)
        shape.tube([(strut_x, -0.1, roof_height(strut_x, -0.1)), top - Vector((0, 0, 0.25))], 0.065, "wood", srgb(TIMBER), detail=8)
        shape.box((0.26, 0.14, 0.26), tuple(back + Vector((0, 0.05, 0))), "wood", shape.vary(DARK_WOOD), bevel=0.04)
    foot = Vector((-2.55, ROOF_FRONT, roof_height(-2.55, ROOF_FRONT)))
    tip = COG + Vector((-1.0, -0.75, -0.55))
    shape.tube([foot, foot + Vector((-0.18, -0.2, 0.42)), tip + Vector((-0.2, -0.04, 0.2)), tip + Vector((0, 0, 0.14))], 0.028, "metal", srgb(IRON), detail=7, steps=4)
    with shape.placed(tuple(tip), (-0.55, -0.7, 0), 1.2):
        shape.lathe([(0.03, 0.15), (0.05, 0.12), (0.15, 0), (0.135, 0), (0.04, 0.11)], (0, 0, 0), "satin", srgb(TEAL), detail=16)
        shape.ball(0.05, (0, 0, 0.03), "glow-lamp", srgb(WARM_LIGHT), detail=10)
    return tip


def _board(shape, x, y, wide, tall, colour):
    """An upright board of a door: its face, two rounded edges and its end. The back is against the wall."""
    across = ((-wide / 2, y + 0.04), (-wide / 2 + 0.018, y - 0.042), (wide / 2 - 0.018, y - 0.042), (wide / 2, y + 0.04))
    verts = [(x + u, v, z) for z in (0.0, tall) for u, v in across]
    shape.add(verts, [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [4, 5, 6, 7]], "wood", colour, worn=(0, 2))


def _barn_door(shape, side):
    """One leaf, hung at the edge of the opening and swung out almost against the wall. Its braced inside shows."""
    wide, tall = 1.4, OPENING[3] - 0.08
    hinge = Vector((side * (OPENING[1] + 0.16), FRONT - 0.17, 0.04))
    with shape.placed(tuple(hinge), (0, 0, -side * 0.42)):
        planks = 5
        for k in range(planks):
            x = side * wide * (k + 0.5) / planks
            _board(shape, x, shape.jitter(0.005), wide / planks - 0.014, tall, shape.vary(BARN, 0.08))
        middle = side * wide / 2
        for z in (0.16, tall / 2 + 0.06, tall - 0.14):
            shape.box((wide - 0.06, 0.05, 0.13), (middle, -0.06, z), "wood", shape.vary(BRACE, 0.04), bevel=0.016)
        for z0, z1, way in ((0.22, tall / 2, 1), (tall / 2 + 0.12, tall - 0.2, -1)):
            run, rise = wide - 0.2, z1 - z0
            shape.box((math.hypot(run, rise), 0.04, 0.1), (middle, -0.055, (z0 + z1) / 2), "wood", shape.vary(BRACE, 0.04), turn=(0, -side * way * math.atan2(rise, run), 0), bevel=0.014)
        for x in (side * 0.06, side * (wide - 0.06)):
            shape.box((0.11, 0.05, tall - 0.04), (x, -0.062, tall / 2), "wood", shape.vary(BRACE, 0.04), bevel=0.016)
        for z in (0.5, tall - 0.45):
            shape.box((0.62, 0.02, 0.07), (side * 0.3, -0.095, z), "metal", srgb(IRON), bevel=0.008)
            for k in range(2):
                shape.ball(0.024, (side * (0.14 + k * 0.36), -0.11, z), "metal", srgb(CHROME), detail=5)
        shape.ring(0.085, 0.018, (side * (wide - 0.22), -0.1, 1.12), "metal", srgb(BRASS), turn=(math.pi / 2, 0, 0), detail=14, sides=6)


def _room(shape):
    """Plank floor, warm walls and a ceiling with joists."""
    left, right, front, back, top = -2.2, 2.2, FRONT + 0.2, BACK, 2.85
    corners = [(x, y, z) for x in (left, right) for y in (front, back) for z in (0.02, top)]
    shape.add(corners, [[1, 3, 7, 5], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]], "plaster", 0xC98A58)
    boards = 9
    for k in range(boards):
        x = left + (right - left) * (k + 0.5) / boards
        shape.box(((right - left) / boards - 0.012, back - FRONT, 0.05), (x, (back + FRONT) / 2, FLOOR - 0.04), "wood", shape.vary(0xA87448, 0.14), bevel=0.01)
    for x in (-1.0, 0.45, 1.75):
        shape.box((0.14, back - front, 0.14), (x, (back + front) / 2, 2.68), "wood", shape.vary(TIMBER, 0.08), bevel=0.02)


def _blueprint(shape):
    """A blue sheet pinned to the back wall: a wheel and a robot drawn in white lines."""
    x, z, y = -0.62, 1.74, BACK - 0.04
    with shape.placed((x, y, z), (0, 0.035, 0)):
        shape.box((1.36, 0.02, 0.94), (0, 0, 0), "satin", srgb(BLUEPRINT), bevel=0.006)

        def line(points, width=0.013):
            shape.tube([(u, -0.022, v) for u, v in points], width, "satin", srgb(CHALK), detail=4)

        def frame(u, v, w, h):
            line([(u - w, v - h), (u + w, v - h), (u + w, v + h), (u - w, v + h), (u - w, v - h)])

        frame(0, 0, 0.62, 0.41)
        # The wheel on the left.
        for r, sides in ((0.19, 20), (0.07, 12)):
            line([(-0.33 + math.cos(k / sides * TAU) * r, 0.03 + math.sin(k / sides * TAU) * r) for k in range(sides + 1)])
        for k in range(10):
            a = k / 10 * TAU
            line([(-0.33 + math.cos(a) * 0.19, 0.03 + math.sin(a) * 0.19), (-0.33 + math.cos(a) * 0.255, 0.03 + math.sin(a) * 0.255)], 0.022)
        # The robot on the right.
        frame(0.26, 0.17, 0.12, 0.09)
        frame(0.26, -0.11, 0.15, 0.14)
        for u in (0.21, 0.31):
            line([(u - 0.015, 0.18), (u + 0.015, 0.18)], 0.02)
        line([(0.26, 0.26), (0.26, 0.33)])
        for side in (-1, 1):
            line([(0.26 + side * 0.15, -0.03), (0.26 + side * 0.25, -0.12), (0.26 + side * 0.25, -0.2)])
        line([(-0.55, -0.31), (-0.1, -0.31)])
        line([(0.06, -0.31), (0.5, -0.31)])
        for u, v in ((-0.63, 0.42), (0.63, 0.42), (-0.63, -0.42), (0.63, -0.42)):
            shape.ball(0.04, (u * 0.96, -0.04, v * 0.96), "gloss", srgb(CORAL), detail=10)


def _pegboard(shape):
    """A board of tools at the back on the right: each a shape that reads on its own."""
    y = BACK - 0.05
    x0, x1, z0, z1 = 0.3, 1.66, 1.12, 2.3
    shape.box((x1 - x0, 0.05, z1 - z0), ((x0 + x1) / 2, y, (z0 + z1) / 2), "satin", srgb(0xF1D9A6), bevel=0.012)
    for x in (x0, x1):
        shape.box((0.07, 0.09, z1 - z0 + 0.1), (x, y - 0.01, (z0 + z1) / 2), "wood", srgb(TIMBER), bevel=0.015)
    for z in (z0, z1):
        shape.box((x1 - x0 + 0.08, 0.09, 0.07), ((x0 + x1) / 2, y - 0.012, z), "wood", srgb(TIMBER), bevel=0.015)
    front = y - 0.06
    # Saw: a long blade with teeth and a coral grip.
    with shape.placed((0.6, front, 2.04), (0, 0.16, 0)):
        blade = [(-0.13, 0, 0.08), (0.46, 0, 0.0), (0.46, 0, -0.07), (-0.13, 0, -0.13)]
        shape.add(blade, [[0, 3, 2, 1]], "satin", srgb(STEEL))
        for k in range(10):
            u = -0.11 + k * 0.057
            low = -0.13 + (u + 0.13) * 0.102
            shape.add([(u, 0, low), (u + 0.057, 0, low + 0.006), (u + 0.02, 0, low - 0.045)], [[0, 2, 1]], "satin", srgb(STEEL))
        shape.ring(0.085, 0.035, (-0.19, -0.01, -0.02), "satin", srgb(CORAL), turn=(math.pi / 2, 0, 0), detail=14, sides=6)
    # Hammer.
    with shape.placed((1.38, front, 1.93), (0, -0.1, 0)):
        shape.tube([(0, 0, -0.34), (0, 0, 0.16)], [0.035, 0.028], "wood", srgb(0xB07A4C), detail=8)
        shape.box((0.28, 0.09, 0.11), (0, 0, 0.19), "satin", srgb(IRON), bevel=0.025)
    # Open-end wrenches in three sizes.
    for k, size in enumerate((1.0, 0.82, 0.66)):
        with shape.placed((0.46 + k * 0.19, front, 1.52), (0, 0.04, 0), size):
            shape.box((0.055, 0.035, 0.4), (0, 0, -0.02), "satin", srgb(CHROME), bevel=0.012)
            for z, way in ((0.22, 1), (-0.25, -1)):
                shape.tube([(-0.045, 0, z + way * 0.065), (-0.065, 0, z), (0, 0, z - way * 0.035), (0.065, 0, z), (0.045, 0, z + way * 0.065)], 0.027, "satin", srgb(CHROME), detail=6)
    # Screwdrivers in a rail.
    shape.box((0.5, 0.07, 0.07), (1.24, front, 1.53), "wood", srgb(TIMBER), bevel=0.012)
    for k, colour in enumerate((CORAL, TEAL, MUSTARD, CORAL)):
        x = 1.06 + k * 0.12
        shape.tube([(x, front - 0.03, 1.55), (x, front - 0.03, 1.69)], [0.036, 0.042], "satin", srgb(colour), detail=8)
        shape.tube([(x, front - 0.03, 1.55), (x, front - 0.03, 1.29 + k % 2 * 0.05)], 0.012, "satin", srgb(CHROME), detail=5)
    # A coil of cable.
    for k in range(2):
        shape.ring(0.13 - k * 0.014, 0.02, (0.98 + k * 0.01, front + 0.01 - k * 0.012, 2.04), "satin", srgb(INK), turn=(math.pi / 2, 0, 0), detail=14, sides=4)


def _shelves(shape, collection, frame):
    """A rack of boxes, spools and jars on the left, and a small one of parts on the right."""
    rng = shape.random
    for x0, x1, levels in ((-1.95, -1.08, (0.5, 1.05, 1.6, 2.12)), (1.62, 2.1, (0.55, 1.15, 1.75))):
        y = -0.3
        for x in (x0, x1):
            shape.box((0.07, 0.42, levels[-1] + 0.3), (x, y, (levels[-1] + 0.3) / 2), "wood", shape.vary(DARK_WOOD, 0.08), bevel=0.012)
        for n, z in enumerate(levels):
            shape.box((x1 - x0, 0.44, 0.055), ((x0 + x1) / 2, y, z), "wood", shape.vary(WOOD, 0.1), bevel=0.012)
            x = x0 + 0.12
            while x < x1 - 0.14:
                colour = rng.choice((CORAL, TEAL, MUSTARD, CREAM, 0x8E6BB0))
                pick = (n + int(x * 17)) % 3
                if pick == 0:
                    shape.box((0.25, 0.3, 0.2), (x + 0.05, y - 0.03, z + 0.13), "satin", shape.vary(colour, 0.05), turn=(0, 0, shape.jitter(0.1)), bevel=0.02)
                    shape.box((0.12, 0.02, 0.05), (x + 0.05, y - 0.19, z + 0.14), "satin", srgb(WHITE), bevel=0.006)
                    x += 0.29
                elif pick == 1:
                    shape.lathe([(0, 0), (0.09, 0), (0.09, 0.19), (0.065, 0.23), (0, 0.23)], (x, y - 0.08, z + 0.03), "ceramic", srgb(colour), detail=8)
                    shape.lathe([(0.068, 0.23), (0.068, 0.27), (0, 0.27)], (x, y - 0.08, z + 0.03), "satin", srgb(IRON), detail=8)
                    x += 0.21
                else:
                    for lift in (0.04, 0.2):
                        shape.lathe([(0.1, lift), (0.1, lift + 0.025), (0, lift + 0.025)], (x, y - 0.08, z), "wood", srgb(0xC89058), detail=8)
                    shape.lathe([(0.072, 0.065), (0.072, 0.2)], (x, y - 0.08, z), "fabric", srgb(colour), detail=8)
                    x += 0.23


def _vise(shape, collection, frame, x, y, z):
    iron, shine = srgb(0x3F6E86), srgb(CHROME)
    shape.box((0.2, 0.3, 0.09), (x, y + 0.1, z + 0.045), "satin", iron, bevel=0.025)
    for dy, tall in ((-0.06, 0.2), (0.14, 0.2)):
        shape.box((0.25, 0.08, tall), (x, y + dy, z + 0.17), "satin", iron, bevel=0.025)
        shape.box((0.25, 0.025, 0.05), (x, y + dy + (0.045 if dy < 0 else -0.045), z + 0.26), "satin", shine, bevel=0.006)
    shape.tube([(x, y - 0.1, z + 0.14), (x, y - 0.24, z + 0.14)], 0.035, "satin", shine, detail=10)
    shape.tube([(x - 0.15, y - 0.23, z + 0.2), (x + 0.15, y - 0.23, z + 0.08)], 0.017, "satin", shine, detail=6)
    for end in (-1, 1):
        shape.ball(0.032, (x + end * 0.15, y - 0.23, z + 0.14 - end * 0.06), "satin", srgb(CORAL), detail=8)
    # A wheel blank held in the jaws.
    _copy_cog(collection, frame, (x, y + 0.04, z + 0.33), 0.11, BRASS, (math.pi / 2, 0, 0))


def _bench(shape, collection, frame):
    """Returns the height of its top."""
    x, y, top = -0.12, -1.15, 0.9
    for k in range(4):
        shape.box((2.45, 0.17, 0.1), (x, y - 0.255 + k * 0.17, top - 0.05), "wood", shape.vary(0xC08A55, 0.1), bevel=0.018, cuts=4, wobble=0.008)
    for sx in (-1, 1):
        for sy in (-1, 1):
            shape.box((0.12, 0.12, top - 0.1), (x + sx * 1.1, y + sy * 0.24, (top - 0.1) / 2), "wood", shape.vary(DARK_WOOD, 0.08), bevel=0.02)
        shape.box((0.08, 0.5, 0.08), (x + sx * 1.1, y, 0.22), "wood", shape.vary(DARK_WOOD, 0.08), bevel=0.015)
    shape.box((2.25, 0.56, 0.05), (x, y, 0.3), "wood", shape.vary(WOOD, 0.1), bevel=0.012)
    shape.box((2.2, 0.05, 0.13), (x, y - 0.27, top - 0.17), "wood", shape.vary(TIMBER, 0.06), bevel=0.012)
    # On the shelf below: a toolbox and two crates of parts.
    shape.box((0.6, 0.34, 0.24), (x - 0.62, y - 0.04, 0.45), "satin", srgb(CORAL), bevel=0.035, rounds=2)
    shape.tube([(x - 0.8, y - 0.04, 0.57), (x - 0.76, y - 0.04, 0.65), (x - 0.48, y - 0.04, 0.65), (x - 0.44, y - 0.04, 0.57)], 0.022, "satin", srgb(CHROME), detail=8)
    for k, colour in enumerate((TEAL, MUSTARD)):
        shape.box((0.4, 0.38, 0.2), (x + 0.18 + k * 0.5, y - 0.02, 0.43), "satin", srgb(colour), bevel=0.03)
        _copy_cog(collection, frame, (x + 0.12 + k * 0.5, y - 0.02, 0.56), 0.11, (STEEL, COPPER)[k], (0.5, 0.3, 0))
    return top


def _robot(shape, x, y, z):
    """A small friendly robot, sitting on a block while it is built: one arm on, one still on the bench."""
    white, joint, coral = srgb(0xFFF3E0), srgb(STEEL), srgb(CORAL)
    with shape.placed((x, y, z), (0, 0, 0.08), 1.14):
        shape.box((0.4, 0.34, 0.08), (0, 0.02, 0.04), "wood", shape.vary(TIMBER), bevel=0.015)
        shape.box((0.46, 0.34, 0.44), (0, 0, 0.32), "paint", white, bevel=0.11, rounds=3)
        shape.box((0.48, 0.36, 0.07), (0, 0, 0.14), "paint", coral, bevel=0.03, rounds=2)
        # The chest is still open: wheels and wires, and the hatch hanging beside them.
        shape.box((0.27, 0.03, 0.24), (0.02, -0.165, 0.34), "satin", srgb(INK), bevel=0.012)
        cog(shape, (-0.035, -0.19, 0.37), 0.07, 9, 0.022, BRASS, worn_edges=False, plain=True)
        cog(shape, (0.075, -0.19, 0.295), 0.042, 7, 0.022, COPPER, worn_edges=False, plain=True)
        for points, colour in (([(0.06, -0.18, 0.43), (0.13, -0.24, 0.36), (0.17, -0.22, 0.24), (0.13, -0.18, 0.25)], CORAL), ([(-0.08, -0.18, 0.26), (-0.1, -0.23, 0.18), (0.02, -0.24, 0.18), (0.05, -0.18, 0.24)], TEAL)):
            shape.tube(points, 0.012, "satin", srgb(colour), detail=5, steps=4)
        shape.box((0.03, 0.26, 0.25), (-0.16, -0.29, 0.33), "paint", white, turn=(0, 0, -0.35), bevel=0.012)
        shape.tube([(0, 0, 0.52), (0, 0, 0.6)], 0.075, "satin", joint, detail=12)
        with shape.placed((0, -0.01, 0.78), (0, 0.11, 0)):
            shape.box((0.52, 0.4, 0.38), (0, 0, 0), "paint", white, bevel=0.14, rounds=4)
            shape.box((0.39, 0.05, 0.23), (0, -0.19, 0.0), "satin", srgb(INK), bevel=0.07, rounds=3)
            for side in (-1, 1):
                shape.ball((0.052, 0.022, 0.062), (side * 0.085, -0.222, 0.022), "glow-room", srgb(EYE), detail=10)
                shape.lathe([(0, 0), (0.08, 0), (0.08, 0.05), (0.04, 0.08), (0, 0.08)], (side * 0.26, 0, 0), "satin", srgb(MUSTARD), turn=(0, side * math.pi / 2, 0), detail=14)
            shape.tube([(-0.055, -0.222, -0.06), (0, -0.225, -0.083), (0.055, -0.222, -0.06)], 0.011, "glow-room", srgb(EYE), detail=5, steps=4)
            shape.tube([(0.04, 0, 0.19), (0.06, 0, 0.27), (0.11, 0, 0.33)], 0.012, "satin", joint, detail=6, steps=3)
            shape.ball(0.045, (0.12, 0, 0.345), "glow-room", srgb(0xFF7A66), detail=10)
        # The arm that is on holds a little spanner up.
        shape.ball(0.075, (0.26, 0, 0.43), "satin", joint, detail=8)
        shape.tube([(0.27, 0, 0.43), (0.38, -0.06, 0.34), (0.41, -0.16, 0.47)], 0.045, "paint", white, detail=8, steps=3)
        shape.ball(0.065, (0.41, -0.165, 0.49), "paint", coral, detail=8)
        shape.tube([(0.41, -0.17, 0.5), (0.45, -0.19, 0.68)], 0.018, "satin", srgb(CHROME), detail=6)
        shape.ring(0.038, 0.015, (0.455, -0.195, 0.71), "satin", srgb(CHROME), turn=(math.pi / 2, 0, 0), detail=10, sides=5)
        # The empty socket, its wires hanging out.
        shape.ring(0.06, 0.02, (-0.235, 0, 0.43), "satin", joint, turn=(0, math.pi / 2, 0), detail=14, sides=6)
        for dz, colour in ((0.02, CORAL), (-0.02, MUSTARD)):
            shape.tube([(-0.23, 0, 0.43 + dz), (-0.33, -0.05, 0.41 + dz), (-0.36, -0.08, 0.31 + dz)], 0.009, "satin", srgb(colour), detail=5, steps=3)
    # The other arm, on the bench with a screwdriver beside it.
    shape.tube([(x - 0.92, y - 0.12, z + 0.06), (x - 0.72, y - 0.2, z + 0.06), (x - 0.54, y - 0.12, z + 0.06)], 0.05, "paint", white, detail=8, steps=3)
    shape.ball(0.07, (x - 0.52, y - 0.11, z + 0.07), "paint", coral, detail=8)
    shape.ball(0.065, (x - 0.94, y - 0.11, z + 0.07), "satin", joint, detail=8)
    shape.tube([(x - 0.78, y - 0.3, z + 0.03), (x - 0.62, y - 0.32, z + 0.03)], 0.028, "satin", srgb(TEAL), detail=8)
    shape.tube([(x - 0.62, y - 0.32, z + 0.03), (x - 0.45, y - 0.34, z + 0.03)], 0.01, "satin", srgb(CHROME), detail=5)


def _bench_things(shape, collection, frame, top):
    x, y = 0.6, -1.2
    for dx, dy, r, colour in ((-0.02, -0.14, 0.085, STEEL), (0.13, -0.1, 0.06, BRASS), (0.06, 0.06, 0.07, COPPER)):
        _copy_cog(collection, frame, (x + dx, y + dy, top + 0.025), r, colour, (0, 0, shape.jitter(1)))
    # A mug of coffee and a small anglepoise.
    shape.lathe([(0, 0), (0.065, 0), (0.07, 0.15), (0.058, 0.15), (0.055, 0.12), (0, 0.12)], (-1.18, y + 0.14, top), "ceramic", srgb(TEAL), detail=14)
    foot = Vector((0.56, -0.96, top))
    shape.lathe([(0, 0), (0.11, 0), (0.09, 0.035), (0, 0.035)], tuple(foot), "satin", srgb(MUSTARD), detail=14)
    head = foot + Vector((-0.2, -0.14, 0.5))
    shape.tube([foot, foot + Vector((0.08, 0.02, 0.34)), head + Vector((0.04, 0.02, 0.07))], 0.018, "satin", srgb(MUSTARD), detail=8)
    with shape.placed(tuple(head), (-0.35, -0.55, 0)):
        shape.lathe([(0.025, 0.11), (0.05, 0.09), (0.11, 0), (0.098, 0), (0.03, 0.08)], (0, 0, 0), "satin", srgb(MUSTARD), detail=16)
        shape.ball(0.038, (0, 0, 0.025), "glow-room", srgb(WARM_LIGHT), detail=8)
    return head


def _hanging_lamps(shape):
    spots = [Vector((-1.25, -0.75, 2.18)), Vector((0.26, -0.75, 2.24))]
    for at in spots:
        shape.tube([(at.x, at.y, 2.66), (at.x, at.y, at.z + 0.14)], 0.01, "metal", srgb(IRON), detail=5)
        shape.lathe([(0.03, 0.16), (0.08, 0.13), (0.2, 0), (0.185, 0), (0.045, 0.12)], tuple(at), "satin", srgb(TEAL), detail=16)
        shape.ball(0.065, (at.x, at.y, at.z + 0.015), "glow-room", srgb(WARM_LIGHT), detail=10)
    return spots


def _sawhorse(shape, x, y):
    """Two trestles with planks across, a hand saw and shavings."""
    with shape.placed((x, y, 0), (0, 0, -0.12)):
        for dx in (-0.55, 0.55):
            shape.box((0.14, 0.6, 0.1), (dx, 0, 0.66), "wood", shape.vary(TIMBER, 0.06), bevel=0.02)
            for side in (-1, 1):
                for lean in (-1, 1):
                    shape.tube([(dx + lean * 0.02, side * 0.2, 0.66), (dx + lean * 0.16, side * 0.34, -0.04)], 0.04, "wood", shape.vary(TIMBER, 0.08), detail=6)
        for k, (dy, z, long) in enumerate(((-0.17, 0.75, 1.75), (0.06, 0.75, 1.9), (-0.06, 0.82, 1.6))):
            shape.box((long, 0.21, 0.065), (shape.jitter(0.08), dy, z), "wood", shape.vary(0xD9A86C, 0.09), turn=(0, 0, shape.jitter(0.05)), bevel=0.014)
            shape.box((0.015, 0.19, 0.055), (long / 2 + 0.002, dy, z), "satin", srgb(0xF2CF9A), bevel=0.004)
        with shape.placed((0.5, -0.33, 0.62), (0, -0.55, 0)):
            shape.add([(-0.3, 0, 0.05), (0.2, 0, 0.09), (0.2, 0, -0.07), (-0.3, 0, -0.02)], [[0, 3, 2, 1]], "satin", srgb(STEEL))
            shape.ring(0.075, 0.032, (0.27, 0, 0.01), "satin", srgb(TEAL), turn=(math.pi / 2, 0, 0), detail=12, sides=6)
        for k in range(8):
            at = (shape.jitter(0.75), -0.1 + shape.jitter(0.42), 0.035)
            shape.ring(0.055 + shape.jitter(0.015), 0.015, at, "wood", srgb(0xF0C98C), turn=(shape.jitter(1.2), shape.jitter(1.2), 0), detail=6, sides=3)


def _lean_to(shape, collection, frame):
    """A tin roof on two posts behind the house, over a rack of planks and pipes, a barrel and two old wheels."""
    left, right = LEAN_TO
    deep, high, low = 0.92, 2.55, 2.12
    middle, wide = (left + right) / 2, right - left
    slope = math.atan2(high - low, deep)
    beam(shape, (wide + 0.1, 0.1, 0.14), (middle, -0.04, high - 0.1), colour=FRAME)
    for x in (left + 0.06, right - 0.06):
        shape.box((0.13, 0.13, low + 0.15), (x, -deep + 0.08, low / 2 - 0.1), "wood", shape.vary(FRAME, 0.08), bevel=0.025)
        shape.box((0.08, deep, 0.1), (x, -deep / 2, (high + low) / 2 - 0.11), "wood", shape.vary(FRAME, 0.08), turn=(slope, 0, 0), bevel=0.015)
        shape.box((0.07, 0.07, 0.5), (x + (0.17 if x < middle else -0.17), -deep + 0.08, low - 0.25), "wood", shape.vary(FRAME, 0.08), turn=(0, 0.75 if x < middle else -0.75, 0), bevel=0.012)
    shape.box((wide, 0.1, 0.13), (middle, -deep + 0.08, low - 0.02), "wood", shape.vary(FRAME, 0.08), bevel=0.02)
    with shape.placed((middle, -deep / 2 - 0.03, (high + low) / 2 + 0.02), (slope, 0, 0)):
        reach = math.hypot(deep, high - low) + 0.16
        shape.box((wide + 0.26, reach, 0.05), (0, 0, 0), "satin", srgb(ROOF), bevel=0.012)
        for k in range(8):
            x = -wide / 2 - 0.05 + k * (wide + 0.1) / 7
            shape.tube([(x, -reach / 2 + 0.01, 0.03), (x, reach / 2 - 0.01, 0.03)], 0.03, "satin", shape.vary(ROOF_RIB, 0.07), detail=4)
    # The rack: brackets on the wall with planks, pipes and rods across them.
    for x in (left + 0.4, right - 0.75):
        shape.box((0.08, 0.06, 1.35), (x, -0.05, 1.15), "wood", shape.vary(DARK_WOOD, 0.08), bevel=0.012)
        for z in (0.75, 1.2, 1.65):
            shape.box((0.07, 0.36, 0.07), (x, -0.22, z), "wood", shape.vary(DARK_WOOD, 0.08), bevel=0.012)
    start, end = left + 0.22, right - 0.5
    for z, count in ((0.82, 3), (1.27, 2)):
        for k in range(count):
            for row in range(2):
                long = end - start - shape.random.uniform(0, 0.35)
                shape.box((long, 0.1, 0.055), (start + long / 2, -0.12 - k * 0.112, z + row * 0.06), "wood", shape.vary(0xD9A86C, 0.12), bevel=0.01)
    for k, (colour, radius) in enumerate(((COPPER, 0.045), (STEEL, 0.035), (COPPER, 0.035), (STEEL, 0.045))):
        y = -0.12 - k * 0.09
        shape.tube([(start - 0.05 + k * 0.04, y, 1.685 + radius), (end + 0.05 - k * 0.07, y, 1.685 + radius)], radius, "satin", srgb(colour), detail=8)
    copy_of(storage.barrel(), collection, frame @ transform((right - 0.42, -0.42, -0.09), (0, 0, 0.9), 1.05))
    _copy_cog(collection, frame, (left + 0.55, -0.2, 0.27), 0.33, STEEL, (math.pi / 2 - 0.2, 0, 0.1), 4)
    _copy_cog(collection, frame, (left + 1.0, -0.3, 0.14), 0.2, BRASS, (math.pi / 2 - 0.35, 0, -0.1))


def _back(shape, collection, frame):
    """Everything behind the house and the windows at its sides. Returns where the lamps of the windows shine."""
    lamps = []
    for side, opening in OPENINGS.items():
        with shape.placed(*SIDES[side]):
            lamps.append(frame @ transform(*SIDES[side]) @ lit_window(shape, opening, 0.52))
    behind = frame @ transform(*SIDES["back"])
    with shape.placed(*SIDES["back"]):
        beam(shape, (WIDTH + 0.16, 0.18, 0.22), (0, -0.03, WALL - 0.08), colour=FRAME)
        _lean_to(shape, collection, behind)
        potted.planter(shape, collection, behind, (1.75, -0.36, -0.09), 0.9, shape.random)
    return lamps


def _cart(shape, collection, frame, x, y):
    """A hand cart heaped with wheels of every size."""
    with shape.placed((x, y, 0), (0, 0, 0.22)):
        shape.box((1.0, 0.74, 0.08), (0, 0, 0.42), "wood", shape.vary(WOOD, 0.08), bevel=0.02)
        for side in (-1, 1):
            shape.box((1.04, 0.07, 0.22), (0, side * 0.37, 0.55), "wood", shape.vary(0xA8703F, 0.1), bevel=0.018)
            shape.box((0.07, 0.74, 0.22), (side * 0.5, 0, 0.55), "wood", shape.vary(0xA8703F, 0.1), bevel=0.018)
            # A spoked wheel.
            with shape.placed((0.12, side * 0.45, 0.3), (math.pi / 2, 0, 0)):
                shape.ring(0.27, 0.04, (0, 0, 0), "wood", srgb(DARK_WOOD), detail=18, sides=5)
                for k in range(4):
                    shape.box((0.52, 0.045, 0.04), (0, 0, 0), "wood", srgb(TIMBER), turn=(0, 0, k * math.pi / 4), bevel=0.01)
                shape.ball((0.07, 0.07, 0.06), (0, 0, 0), "metal", srgb(IRON), detail=10)
            shape.tube([(-0.5, side * 0.3, 0.46), (-0.86, side * 0.3, 0.68), (-0.98, side * 0.3, 0.7)], 0.035, "wood", srgb(TIMBER), detail=8)
        shape.tube([(-0.95, -0.34, 0.7), (-0.95, 0.34, 0.7)], 0.038, "wood", srgb(TIMBER), detail=8)
        shape.tube([(-0.42, 0.25, 0.4), (-0.46, 0.25, 0.0)], 0.045, "wood", srgb(DARK_WOOD), detail=8)
        shape.tube([(-0.42, -0.25, 0.4), (-0.46, -0.25, 0.0)], 0.045, "wood", srgb(DARK_WOOD), detail=8)
    cart = frame @ transform((x, y, 0), (0, 0, 0.22))
    heap = (
        (-0.26, 0.02, 0.7, 0.24, BRASS, (1.25, 0.2, 0), 4), (0.2, 0.1, 0.72, 0.28, STEEL, (1.4, -0.25, 0), 4),
        (0.05, -0.2, 0.62, 0.18, COPPER, (0.55, 0.3, 0.4), 0), (0.36, -0.14, 0.66, 0.15, BRASS, (0.9, 0.55, 0), 0),
        (-0.36, -0.2, 0.62, 0.14, STEEL, (0.3, -0.4, 0), 0), (-0.02, 0.2, 0.86, 0.17, COPPER, (1.15, 0.5, 0.2), 0),
        (-0.14, -0.08, 0.66, 0.16, STEEL, (0.2, 0.15, 0), 0), (0.26, 0.24, 0.62, 0.2, BRASS, (0.45, -0.2, 0), 4),
    )  # fmt: skip
    for cx, cy, cz, r, colour, turn, spokes in heap:
        _copy_cog(collection, cart, (cx, cy, cz), r, colour, turn, spokes)
    # One has rolled off.
    _copy_cog(collection, frame, (x - 0.35, y - 0.62, 0.05), 0.17, BRASS, (0.1, 0.05, 0.4))


def _outside(shape, collection, frame):
    _sawhorse(shape, -3.2, -2.7)
    _cart(shape, collection, frame, 3.65, -0.85)
    crate = storage.crate()
    for at, turn, size in (((3.35, 0.3, -0.02), 0.2, 1.35), ((3.37, 0.32, 0.66), -0.15, 1.1), ((-3.4, -0.1, -0.02), -0.3, 1.1)):
        copy_of(crate, collection, frame @ transform(at, (0, 0, turn), size))
    barrel = storage.barrel()
    copy_of(barrel, collection, frame @ transform((-3.2, -0.9, -0.02), (0, 0, 0.4), 1.15))
    # Offcuts stacked against the wall.
    for k in range(4):
        shape.tube([(-3.14 + k * 0.035, -1.3 - k * 0.09, 0.0), (-2.93 + k * 0.035, -1.1 - k * 0.06, 1.55 - k * 0.14)], 0.05, "wood", shape.vary(0xD9A86C, 0.1), detail=6)
    for x, wide in ((-2.22, 0.62), (2.22, 0.56)):
        potted.planter(shape, collection, frame, (x, FRONT - 0.62, -0.08), wide, shape.random)
    # Boards laid as a ramp up to the doors.
    for k in range(3):
        shape.box((2.8, 0.18, 0.08), (0, FRONT - 0.06 - k * 0.18, FLOOR - 0.05 - k * 0.035), "wood", shape.vary(0xA87448, 0.14), bevel=0.012)


def build(collection):
    """Adds the workshop at its place. Returns its lamps as (point, watts at night, colour, watts by day)."""
    turn = layout.PLACES[NAME]["turn"]
    base = layout.placed(NAME)
    frame = transform(base, (0, 0, turn))
    shape = Shape(NAME, seed=200)
    _walls(shape)
    plinth(shape, WIDTH, DEPTH, (OPENING[0] - 0.1, OPENING[1] + 0.1), rounds=1)
    _timber(shape)
    _gables(shape, -1)
    _roof(shape)
    bulb = _cog_stand(shape)
    for side in (-1, 1):
        _barn_door(shape, side)
        wall_lantern(shape, (side * 2.55, FRONT - 0.03, 2.8))
    shape.finish(collection, at=base, turn=(0, 0, turn))

    back = Shape("workshop-back", seed=204)
    _gables(back, 1)
    windows = _back(back, collection, frame)
    back.finish(collection, at=base, turn=(0, 0, turn))

    inside = Shape("workshop-room", seed=201)
    _room(inside)
    _blueprint(inside)
    _pegboard(inside)
    _shelves(inside, collection, frame)
    top = _bench(inside, collection, frame)
    _robot(inside, -0.42, -1.12, top)
    _vise(inside, collection, frame, 0.85, -1.34, top)
    desk = _bench_things(inside, collection, frame, top)
    hung = _hanging_lamps(inside)
    inside.finish(collection, at=base, turn=(0, 0, turn))

    yard = Shape("workshop-yard", seed=202)
    _outside(yard, collection, frame)
    yard.finish(collection, at=base, turn=(0, 0, turn))

    step = TAU / PINION_TEETH
    wheels = (
        ("workshop-cog", COG, COG_RADIUS, COG_TEETH, 0.22, 6, PINION_ANGLE, 0.3),
        # Half a tooth out of step, so the two mesh. It goes the other way, as much faster as it has fewer teeth.
        ("workshop-pinion", _pinion_at(), PINION_RADIUS, PINION_TEETH, 0.18, 4, PINION_ANGLE + math.pi + step / 2, -0.6),
    )
    for name, hub, radius, teeth, thick, spokes, phase, speed in wheels:
        wheel = Shape(name, seed=203)
        # Standing up turns the wheel's own Y into Z, so an angle measured from +X stays what it was.
        cog(wheel, (0, 0, 0), radius, teeth, thick, BRASS, spokes=spokes, phase=phase)
        body = wheel.finish(collection, at=layout.placed(NAME, *hub), turn=(0, 0, turn))
        keep_turning(body, "spin", axis=(0, -1, 0), speed=speed, excited=3)

    warm = (1.0, 0.62, 0.3)
    lantern_spots = [(frame @ Vector((side * 2.55, FRONT - 0.45, 2.6)), 7, warm, 0) for side in (-1, 1)]
    return [
        *[(frame @ (at - Vector((0, 0, 0.1))), 22, warm, 20) for at in hung],
        (frame @ (desk + Vector((-0.03, -0.02, -0.1))), 5, warm, 4),
        (frame @ Vector((1.2, -0.9, 1.95)), 10, warm, 9),
        (frame @ (bulb + Vector((0.2, 0.0, -0.1))), 34, (1.0, 0.82, 0.62), 0),
        *lantern_spots,
        *((spot, 7, warm, 6) for spot in windows),
    ]
