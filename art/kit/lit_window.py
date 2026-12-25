"""A window with a small lit room of its own behind it, for the backs and sides of houses that are hollow inside."""

from mathutils import Vector

from kit.palette import IRON, TEAL, WARM_LIGHT
from kit.shaping import srgb
from kit.walls import REVEAL, alcove, window


def lit_window(shape, opening, depth=0.6, boxed=False, colour=0xD98F56, shade=TEAL):
    """Fills `opening` of a wall that faces -Y at y 0. The room behind it ends at `depth`. Returns where its lamp shines."""
    left, right, _, high = opening
    window(shape, opening, boxed=boxed)
    alcove(shape, opening, REVEAL, depth, colour)
    lamp = Vector(((left + right) / 2, (REVEAL + depth) / 2, high - 0.16))
    shape.tube([lamp + Vector((0, 0, 0.1)), lamp + Vector((0, 0, 0.3))], 0.01, "metal", srgb(IRON), detail=4)
    shape.lathe([(0.03, 0.12), (0.06, 0.1), (0.15, 0), (0.135, 0), (0.035, 0.09)], tuple(lamp), "satin", srgb(shade), detail=9)
    shape.ball(0.05, tuple(lamp + Vector((0, 0, 0.02))), "glow-room", srgb(WARM_LIGHT), detail=6)
    return lamp - Vector((0, 0, 0.1))
