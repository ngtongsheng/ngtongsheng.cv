"""String lights: a sagging cable with round bulbs. Bulbs are copies of one mesh."""

import functools

from mathutils import Vector

from kit.palette import INK, WARM_LIGHT
from kit.shaping import Shape, copy_of, source, srgb, transform


@functools.cache
def _bulb():
    shape = Shape("string-bulb", seed=85)
    shape.lathe([(0, 0), (0.02, 0), (0.024, -0.045), (0.02, -0.05)], (0, 0, 0), "satin", srgb(INK), detail=8)
    shape.ball((0.046, 0.046, 0.054), (0, 0, -0.092), "glow-string", srgb(WARM_LIGHT), detail=10)
    return source(shape)


def string_lights(collection, spans, spacing=0.42, bulb=None, steps=18):
    """`spans` are (from, to, sag). Returns the bulb positions. Far strings pass a simpler `bulb` and fewer cable `steps`."""
    cable = Shape("string-cable", seed=86)
    spots = []
    for start, end, sag in spans:
        start, end = Vector(start), Vector(end)

        def hang(t, a=start, b=end, drop=sag):
            return a.lerp(b, t) - Vector((0, 0, 4 * drop * t * (1 - t)))

        cable.tube([hang(k / steps) for k in range(steps + 1)], 0.009, "satin", srgb(INK), detail=4)
        count = max(2, round((end - start).length / spacing))
        for i in range(count):
            spot = hang((i + 0.5) / count)
            tilt = (cable.jitter(0.25), cable.jitter(0.25), 0)
            copy_of(bulb or _bulb(), collection, transform(spot, tilt))
            spots.append(spot - Vector((0, 0, 0.09)))
    cable.finish(collection, weighted=False)
    return spots
