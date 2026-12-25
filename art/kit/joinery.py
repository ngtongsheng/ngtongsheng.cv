"""Small built parts that more than one building has: arched doors and windows, and the stones round a tower's foot.

All of them face -Y, like the buildings.
"""

import functools
import math

from mathutils import Matrix

from kit.palette import DARK_WOOD, IRON, STONE, TIMBER, WARM_LIGHT, WHITE
from kit.shaping import TAU, Shape, copy_of, source, srgb, transform


def arch(width, height, steps=8):
    """(x, z) round an opening with straight sides and a half round head, from the left foot to the right one."""
    radius = width / 2
    spring = height - radius
    head = [(-math.cos(math.pi * k / steps) * radius, spring + math.sin(math.pi * k / steps) * radius) for k in range(steps + 1)]
    return [(-radius, 0), *head, (radius, 0)]


def _panel(shape, width, height, y, kind, colour):
    outline = arch(width, height)
    shape.add([(x, y, z) for x, z in outline], [list(range(len(outline)))[::-1]], kind, colour)


def _frame(shape, width, height, thick, colour):
    shape.tube([(x, 0, z) for x, z in arch(width + thick, height + thick / 2)], thick / 2, "wood", colour, detail=7)


def window(shape, at, width, height, frame=WHITE, turn=0.0):
    """A lit arched window with a cross and a sill. `at` is the middle of its foot, on the wall."""
    with shape.placed(at, (0, 0, turn)):
        _panel(shape, width, height, -0.02, "glow-room", srgb(WARM_LIGHT))
        with shape.placed((0, -0.04, 0)):
            _frame(shape, width, height, 0.1, shape.vary(frame, 0.04))
        shape.box((0.035, 0.035, height - 0.02), (0, -0.045, height / 2), "wood", srgb(frame), bevel=0.01)
        shape.box((width, 0.035, 0.035), (0, -0.045, height * 0.45), "wood", srgb(frame), bevel=0.01)
        shape.box((width + 0.22, 0.2, 0.08), (0, -0.07, -0.04), "stone", shape.vary(STONE, 0.08), bevel=0.025)


def round_window(shape, at, radius, frame=WHITE, turn=0.0):
    """A lit round window with a cross. `at` is its middle, on the wall."""
    face = (math.pi / 2, 0, 0)
    with shape.placed(at, (0, 0, turn)):
        shape.lathe([(radius, 0.02), (0, 0.02)], (0, 0, 0), "glow-room", srgb(0xB8702A), turn=face, detail=20)
        shape.ring(radius + 0.04, 0.075, (0, -0.03, 0), "wood", shape.vary(frame, 0.04), turn=face, detail=20, sides=6)
        shape.box((radius * 2, 0.035, 0.04), (0, -0.045, 0), "wood", srgb(frame), bevel=0.01)
        shape.box((0.04, 0.035, radius * 2), (0, -0.045, 0), "wood", srgb(frame), bevel=0.01)


def arched_panel(shape, width, height, kind, colour, frame):
    """A flat panel with a round head in a thin frame. Its foot is at the origin."""
    _panel(shape, width, height, -0.03, kind, colour)
    with shape.placed((0, -0.04, 0)):
        _frame(shape, width, height, 0.1, shape.vary(frame, 0.04))


def door(shape, at, width, height, colour, frame=TIMBER, turn=0.0, proud=0.0):
    """A shut plank door in an arched frame, with iron straps, a lit peep hole and a step. `at` is its foot. It can stand
    `proud` of the wall, where the stones of the plinth run on behind it."""
    with shape.placed(at, (0, 0, turn)), shape.placed((0, -proud, 0)):
        if proud:
            _panel(shape, width, height, 0.05, "wood", srgb(DARK_WOOD))
            with shape.placed((0, proud - 0.04, 0)):
                _frame(shape, width, height, 0.15, shape.vary(frame, 0.06))
        planks = 5
        wide = width / planks
        radius = width / 2
        for i in range(planks):
            x = -radius + wide * (i + 0.5)
            reach = max(abs(x - wide / 2), abs(x + wide / 2))
            top = height - radius + math.sqrt(max(0.0, radius**2 - min(reach, radius * 0.92) ** 2))
            shape.box((wide - 0.012, 0.09, top), (x, -0.02 + shape.jitter(0.006), top / 2), "wood", shape.vary(colour, 0.1), bevel=0.014)
        for z in (height * 0.22, height * 0.66):
            shape.box((width * 0.7, 0.025, 0.06), (-width * 0.12, -0.075, z), "metal", srgb(IRON), bevel=0.008)
        shape.ball(0.045, (width * 0.3, -0.1, height * 0.45), "metal", srgb(0xD9A441), detail=8)
        shape.lathe([(0, 0), (width * 0.13, 0), (width * 0.13, 0.015), (0, 0.015)], (0, -0.065, height * 0.66 + 0.2), "glow-room", srgb(WARM_LIGHT), turn=(math.pi / 2, 0, 0), detail=14)
        shape.ring(width * 0.14, 0.022, (0, -0.075, height * 0.66 + 0.2), "wood", srgb(frame), turn=(math.pi / 2, 0, 0), detail=18, sides=6)
        with shape.placed((0, -0.06, 0)):
            _frame(shape, width, height, 0.15, shape.vary(frame, 0.06))
        shape.box((width + 0.42, 0.46, 0.14), (0, -0.28, 0.0), "stone", shape.vary(STONE, 0.08), bevel=0.045, rounds=2, wobble=0.02)


@functools.cache
def _foot_stones():
    """Three tones of one squared field stone, for the foot of a tower."""
    made = []
    for seed, tone in enumerate((STONE, 0xB9ADC0, 0xD9CBC2)):
        stone = Shape(f"foot-stone-{seed}", seed=120 + seed)
        stone.box((0.5, 0.3, 0.3), (0, 0, 0), "stone", srgb(tone), bevel=0.07, rounds=2, wobble=0.03)
        made.append(source(stone))
    return made


def stone_foot(collection, centre, turn, radius, courses, rng, gap=0.0, below=0):
    """Courses of stones round a tower that stands at `centre`. `gap` is how wide the front stays open for the door, and
    `below` how many courses reach down where the ground falls away."""
    stones = _foot_stones()
    ground = Matrix.Translation(centre) @ Matrix.Rotation(turn, 4, "Z")
    for course in range(-below, courses):
        count = max(6, round(TAU * radius / 0.52))
        for k in range(count):
            a = (k + 0.5 * course) / count * TAU
            x, y = math.cos(a) * radius, math.sin(a) * radius
            if y < 0 and abs(x) < gap / 2:
                continue
            size = (rng.uniform(0.92, 1.08), rng.uniform(0.9, 1.1), rng.uniform(0.85, 1.1))
            place = transform((x, y, 0.1 + course * 0.27), (0, 0, a + math.pi / 2 + rng.uniform(-0.05, 0.05)), size)
            copy_of(rng.choice(stones), collection, ground @ place)
