"""Along the road: the headphone arch over it, the street lamps, stepping stones to the doors, string lights on the near
side and a fence along the garden.
"""

import functools
import math
import random

from mathutils import Matrix, Vector

from kit.palette import CHROME, CORAL, CREAM, DARK_WOOD, INK, PLUM, STONE, TIMBER, WARM_LIGHT
from kit.shaping import TAU, Shape, copy_of, source, srgb, transform
from land import layout
from props import lamp, lights, plants, potted
from props.signpost import signpost

FLAG = 0xE2CFB8


# --- Headphone arch ---------------------------------------------------------------------------------------------------


def _cup(shape, side, span):
    """An ear cup: coral shell outward, a soft ring toward the road."""
    with shape.placed((side * span, 0, 3.42), (0, side * math.pi / 2, 0)):
        shape.lathe(
            [(0, -0.14), (0.8, -0.14), (0.92, -0.04), (0.95, 0.12), (0.9, 0.3), (0.72, 0.42), (0.5, 0.46), (0, 0.46)],
            (0, 0, 0), "paint", srgb(CORAL), detail=20,
        )  # fmt: skip
        shape.ring(0.66, 0.035, (0, 0, 0.45), "paint", srgb(CREAM), detail=20, sides=4)
        shape.lathe([(0.34, 0.45), (0.32, 0.53), (0, 0.55)], (0, 0, 0), "metal", srgb(CHROME), detail=14)
        shape.ring(0.64, 0.23, (0, 0, -0.25), "fabric", srgb(PLUM), detail=20, sides=6)
        shape.lathe([(0, -0.19), (0.46, -0.19)], (0, 0, 0), "fabric", srgb(INK), detail=12)


def _collar(shape, x, z, radius, tall, kind, colour):
    profile = [(radius * 0.75, z - tall / 2), (radius, z - tall / 4), (radius, z + tall / 4), (radius * 0.75, z + tall / 2)]
    shape.lathe(profile, (x, 0, 0), kind, colour, detail=8)


def _headphone_arch(collection):
    frame = layout.frame("headphone-arch")
    span = layout.PLACES["headphone-arch"]["span"]
    shape = Shape("headphone-arch", seed=501)
    ink, chrome = srgb(INK), srgb(CHROME)
    middle = 3.6

    def on_band(a, out=0.0):
        return (math.cos(a) * (span + out), 0, middle + math.sin(a) * (span + out))

    shape.tube([on_band(math.pi * i / 20) for i in range(21)], 0.25, "paint", ink, detail=8, flat=0.55)
    shape.tube([on_band(math.pi * (0.24 + 0.52 * i / 10), -0.2) for i in range(11)], [0.1] + [0.24] * 9 + [0.1], "fabric", srgb(PLUM), detail=8)
    for i in range(1, 6):
        a = math.pi * (0.24 + 0.52 * i / 6)
        shape.ring(0.245, 0.018, on_band(a, -0.2), "fabric", srgb(CREAM), turn=(0, math.pi / 2 - a, 0), detail=10, sides=3)
    for side in (-1, 1):
        ground = layout.rise("headphone-arch", side * span, 0)
        x = side * span
        # The slider with its steps, then the fork that holds the cup.
        shape.tube([(x, 0, middle + 0.62), (x, 0, middle - 0.05)], 0.11, "metal", chrome, detail=8)
        for k in range(3):
            _collar(shape, x, middle + 0.12 + k * 0.15, 0.13, 0.03, "metal", ink)
        shape.box((0.3, 0.3, 0.3), (x, 0, middle + 0.72), "paint", srgb(CORAL), bevel=0.08, rounds=2)
        shape.tube([(x, 0, ground), (x, 0, 2.6)], [0.15, 0.12], "paint", ink, detail=8)
        for z in (ground + 0.5, 2.4):
            _collar(shape, x, z, 0.19, 0.09, "paint", srgb(CORAL))
        shape.box((0.72, 0.9, 0.28), (x, 0, ground + 0.1), "stone", shape.vary(STONE, 0.08), bevel=0.1, rounds=2, wobble=0.02)
        shape.box((0.52, 0.66, 0.2), (x, 0, ground + 0.32), "stone", shape.vary(STONE, 0.1), bevel=0.07, rounds=2, wobble=0.015)
        _cup(shape, side, span)
    # The cable winds down one post and ends in its plug on the grass.
    ground = layout.rise("headphone-arch", span, 0)
    wind = [(span + 0.19 * math.cos(k * 0.9), 0.19 * math.sin(k * 0.9), 2.5 - k * 0.085) for k in range(24)]
    cable = [*wind, (span + 0.42, -0.4, ground + 0.12), (span + 0.72, -0.75, ground + 0.07), (span + 0.66, -1.15, ground + 0.07)]
    shape.tube(cable, 0.035, "satin", ink, detail=4)
    plug = Vector((span + 0.66, -1.15, ground + 0.08))
    for a, b, r, colour in ((0.0, 0.26, 0.085, CORAL), (0.26, 0.34, 0.05, CHROME), (0.34, 0.56, 0.032, CHROME)):
        shape.tube([plug + Vector((-a * 0.35, -a, 0)), plug + Vector((-b * 0.35, -b, 0))], r, "metal", srgb(colour), detail=7)
    shape.finish(collection, at=frame.translation, turn=frame.to_euler())


# --- Street lamps -----------------------------------------------------------------------------------------------------


@functools.cache
def _street_lamp():
    return source(lamp.street_lamp())


def street_lamps(collection):
    """All but the cafe corner's own. Returns where their glass is."""
    glasses = []
    for x, y, turn in layout.LAMPS[1:]:
        at = transform((x, y, layout.height(x, y)), (0, 0, turn))
        copy_of(_street_lamp(), collection, at)
        glasses.append(at @ Vector(lamp.GLASS))
    return glasses


# --- Stepping stones --------------------------------------------------------------------------------------------------


@functools.cache
def _flagstone(kind):
    made = Shape(f"flagstone-{kind}", seed=510 + kind)
    made.lathe([(0, -0.08), (0.27, -0.08), (0.265, 0.03), (0.22, 0.062), (0, 0.068)], (0, 0, 0), "stone", srgb((FLAG, 0xD6C0AE, 0xEAD9C4)[kind]), detail=9, wobble=0.045)
    return source(made)


def _paths():
    """Each path as points from the road to a step in front of a door, or to the meadow's places."""
    def beside(name, x, y):
        return layout.placed(name, x, y).xy.copy()

    doors = [
        beside(name, *layout.PLACES[name]["door"][:2]) for name in ("bookshop", "record-shop", "workshop", "great-tree")
    ]  # fmt: skip
    ways = [[min(layout.ROAD_LINE, key=lambda p: (p - door).length), door] for door in doors]
    # These go round what stands in the straight line.
    ways.append([Vector((-15.2, -13.9)), Vector((-11.8, -13.2)), beside("cabin", 0.45, -1.75)])
    ways.append([Vector((24.9, -17.6)), beside("greenhouse", 0.0, -3.0)])
    ways.append([Vector((10.3, -31.2)), Vector((10.2, -22.6)), Vector((8.8, -19.8)), Vector((6.3, -18.6))])
    ways.append([Vector((10.2, -22.6)), beside("reading-nook", 0.0, -1.5)])
    return ways


@functools.cache
def _footfalls():
    """Where a stone lies on every path: (point, direction of the path, climb over half a metre)."""
    rng = random.Random(511)
    found = []
    for way in _paths():
        carried = 0.3
        for start, end in zip(way, way[1:]):
            long, ahead = (end - start).length, (end - start).normalized()
            far = carried
            while far < long - 0.15:
                spot = start + ahead * far + Vector((-ahead.y, ahead.x)) * rng.uniform(-0.09, 0.09)
                climb = abs(layout.height(*(spot + ahead * 0.25)) - layout.height(*(spot - ahead * 0.25)))
                far += 0.33 if climb > 0.2 else 0.56
                if abs(layout.road_offset(*spot)) < layout.ROAD_HALF + 0.38:
                    continue
                if layout.in_cafe_picture(tuple(spot), 0.3, 0.1) or layout.sandiness(*spot) > 0.7:
                    continue
                found.append((spot, ahead, climb))
            carried = far - long
    return found


@functools.cache
def _step():
    """A slab a third of a metre deep and high, stretched to the climb it takes."""
    made = Shape("step-slab", seed=512)
    made.box((0.34, 0.78, 0.34), (0, 0, -0.17), "stone", srgb(FLAG), bevel=0.05, wobble=0.015)
    return source(made)


def stepping_stones(collection):
    """Flat stones from the road to each door. Where the ground climbs steeply they become steps."""
    rng = random.Random(513)
    for spot, ahead, climb in _footfalls():
        ground = layout.height(*spot)
        turn = math.atan2(ahead.y, ahead.x)
        if climb > 0.2:
            top = max(ground, layout.height(*(spot + ahead * 0.12))) + 0.06
            deep = climb + 0.16
            copy_of(_step(), collection, transform((*spot, top), (0, 0, turn), (1, 1, deep / 0.34)))
        else:
            copy_of(_flagstone(rng.randrange(3)), collection, transform((*spot, ground), (0, 0, rng.uniform(0, TAU)), rng.uniform(0.85, 1.12)))


STAIR_TOP, STAIR_FOOT = Vector((25.5, 4.55)), Vector((23.5, 3.05))


def _observatory_stairs(collection):
    """Solid stone steps up the side of the highland. They reach out over the road's verge, or they would be too steep."""
    top, foot = layout.height(*STAIR_TOP) + 0.03, layout.height(*STAIR_FOOT)
    count = round((top - foot) / 0.21)
    way = STAIR_TOP - STAIR_FOOT
    turn = math.atan2(way.y, way.x)
    for k in range(count):
        spot = STAIR_FOOT + way * ((k + 0.5) / count)
        high = foot + (top - foot) * (k + 1) / count
        deep = max(0.3, high - layout.height(*(spot - way.normalized() * 0.2)) + 0.15)
        copy_of(_step(), collection, transform((*spot, high), (0, 0, turn), (1, 1.15, deep / 0.34)))
    # The ground falls away under the doorstep, so a wider slab carries it.
    door = layout.placed("observatory", 0.0, -2.72)
    turn = layout.PLACES["observatory"]["turn"] + math.pi / 2
    copy_of(_step(), collection, transform(door - Vector((0, 0, 0.07)), (0, 0, turn), (1.9, 1.75, 2.2)))


# --- String lights ----------------------------------------------------------------------------------------------------


POLE = 1.55


@functools.cache
def _bulb():
    """The cafe's bulb with fewer faces: these hang far from every camera."""
    made = Shape("verge-bulb", seed=522)
    made.lathe([(0, 0), (0.024, 0), (0.022, -0.05)], (0, 0, 0), "satin", srgb(INK), detail=6)
    made.ball((0.05, 0.05, 0.058), (0, 0, -0.092), "glow-string", srgb(WARM_LIGHT), detail=6)
    return source(made)


@functools.cache
def _string_post():
    made = Shape("string-post", seed=521)
    made.box((0.26, 0.26, 0.14), (0, 0, 0.04), "stone", srgb(STONE), bevel=0.05)
    made.tube([(0, 0, 0), (0, 0, POLE)], [0.07, 0.05], "wood", srgb(DARK_WOOD), detail=7)
    made.ball(0.075, (0, 0, POLE + 0.04), "satin", srgb(CORAL), detail=7)
    return source(made)


def _verge(x):
    """The point on the near side of the road at `x`, just off its sand."""
    road = min((p for p in layout.ROAD_LINE if p.y < -20), key=lambda p: abs(p.x - x))
    return Vector((x, road.y - layout.ROAD_HALF - 0.55))


def string_posts(collection):
    """Short posts along the near verge, with bulbs sagging between them. Low, so no shop front hides behind them."""
    tops = []
    for x in (-4.6, -0.9, 2.8, 6.6, 10.4, 13.6):
        spot = _verge(x)
        ground = layout.height(*spot)
        copy_of(_string_post(), collection, transform((*spot, ground), (0, 0, x)))
        tops.append(Vector((*spot, ground + POLE - 0.04)))
    lights.string_lights(collection, [(a, b, 0.26) for a, b in zip(tops, tops[1:])], spacing=0.6, bulb=_bulb(), steps=9)
    return [((a + b) / 2 - Vector((0, 0, 0.4)), 14, (1.0, 0.62, 0.3), 0) for a, b in zip(tops, tops[1:])]


# --- Fence and pots ---------------------------------------------------------------------------------------------------


@functools.cache
def _fence_post():
    made = Shape("fence-post", seed=531)
    made.box((0.13, 0.13, 0.8), (0, 0, 0.32), "wood", srgb(0x9A6A4A), bevel=0.025)
    made.lathe([(0.1, 0.72), (0.055, 0.8), (0, 0.84)], (0, 0, 0), "wood", srgb(TIMBER), detail=8)
    return source(made)


@functools.cache
def _fence_rail():
    """One metre long, stretched to the gap it spans."""
    made = Shape("fence-rail", seed=532)
    made.box((1.0, 0.05, 0.1), (0, 0, 0), "wood", srgb(0xC08C62), bevel=0.016, cuts=2, wobble=0.012)
    return source(made)


def garden_fence(collection):
    """Posts and two rails between the garden and the road."""
    inside = []
    for a, b in zip(layout.ROAD_LINE, layout.ROAD_LINE[1:]):
        if not (a.x > 19 and -21.5 < a.y < -7.5):
            continue
        along = (b - a).normalized()
        side = Vector((-along.y, along.x))
        if side.dot(Vector(layout.CENTRE) - a) < 0:
            side = -side
        inside.append(a + side * (layout.ROAD_HALF + 0.36))
    inside.sort(key=lambda p: p.y)
    posts, gone = [inside[0]], 0.0
    for a, b in zip(inside, inside[1:]):
        gone += (b - a).length
        if gone >= 1.15:
            posts.append(b)
            gone = 0.0
    rng = random.Random(533)
    # Lamps stand in the line of the fence, and a gap is left where a path comes through.
    clear = [
        p for p in posts
        if all(math.dist(p, spot[:2]) > 0.45 for spot in layout.LAMPS) and all((p - stone).length > 0.75 for stone, _, _ in _footfalls())
    ]  # fmt: skip
    for spot in clear:
        copy_of(_fence_post(), collection, transform((*spot, layout.height(*spot) - 0.04), (0, 0, rng.uniform(-0.2, 0.2))))
    for a, b in zip(posts, posts[1:]):
        if a not in clear or b not in clear:
            continue
        start, end = Vector((*a, layout.height(*a))), Vector((*b, layout.height(*b)))
        gap = end - start
        turn = gap.to_track_quat("X", "Z").to_euler()
        for z in (0.3, 0.58):
            copy_of(_fence_rail(), collection, transform(tuple((start + end) / 2 + Vector((0, 0, z))), tuple(turn), (gap.length, 1, 1)))


def door_pots(collection):
    """Pots beside the greenhouse door and by the armchair."""
    rng = random.Random(541)
    pot = plants.pot()
    spots = [("greenhouse", -1.05, -3.0), ("greenhouse", 1.05, -2.95), ("greenhouse", 1.45, -2.65), ("reading-nook", 1.55, -0.3)]
    for name, x, y in spots:
        at = layout.placed(name, x, y)
        base = Matrix.Translation((at.x, at.y, layout.height(at.x, at.y) - 0.02))
        copy_of(pot, collection, base @ transform(turn=(0, 0, rng.uniform(0, TAU)), scale=1.15))
        potted.blooms(collection, base @ Matrix.Translation((0, 0, 0.34)), rng, size=0.85)


def _signpost(collection):
    """On the outer side of the road between the garden and the pond."""
    x, y = 27.3, -17.8
    shape = Shape("road-signpost", seed=542)
    signpost(shape, 0, 0, (CREAM, CORAL))
    shape.finish(collection, at=(x, y, layout.height(x, y)), turn=(0, 0, 0.15))


def build(collection):
    """Adds everything along the road. Returns where the street lamps shine and the other lamps as (point, watts at night,
    colour, watts by day)."""
    _headphone_arch(collection)
    stepping_stones(collection)
    _observatory_stairs(collection)
    garden_fence(collection)
    door_pots(collection)
    _signpost(collection)
    return street_lamps(collection), string_posts(collection)
