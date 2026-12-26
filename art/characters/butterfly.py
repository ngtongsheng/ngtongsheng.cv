"""The butterflies: two drawn wings and a dark little body. They face -Y.

The wing is a single sheet that reaches along +X from the body; the browser turns it half round for the other side. Its
colour is a pattern, as a cat's coat is: (edge, open, pale), mixed with each copy's colour in src/scene/characters/coat.ts.
"""

from characters.blade import blade
from kit.palette import INK
from kit.shaping import Shape, srgb, transform

PLACES = {"butterfly-root": transform((0.012, 0.0, 0.012))}
# Rings of the fill, out to the edge: the dark border lies outside the last one.
RINGS = (0.4, 0.66, 0.76, 0.86)


def _pattern(spots):
    """Dark border with cream dots in it, and a shaded root."""

    def colour(point, ring, k):
        edge = 1.0 if ring >= RINGS[-1] else 0.55 if ring == 0 else 0.0
        pale = 1.0 if ring == RINGS[-1] and k % spots == 1 else 0.0
        return (edge, 1.0, pale)

    return colour


def _wing():
    shape = Shape("butterfly-wing", 531)
    fore = [(0.0, -0.012), (0.045, -0.082), (0.13, -0.135), (0.175, -0.115), (0.165, -0.045), (0.1, -0.005)]
    hind = [(0.0, 0.0), (0.075, -0.004), (0.13, 0.038), (0.11, 0.1), (0.055, 0.112), (0.015, 0.06)]
    blade(shape, fore, 0.0, "fur", None, steps=3, rings=RINGS, pattern=_pattern(3))
    # A hair lower, so the two sheets do not fight where they meet.
    blade(shape, hind, 0.0, "fur", None, steps=3, rings=RINGS, pattern=_pattern(4), at=(0, 0, -0.002))
    return shape


def _body():
    shape = Shape("butterfly-body", 532)
    ink = srgb(INK)
    shape.tube([(0, -0.035, 0.008), (0, 0.02, 0.008), (0, 0.085, 0.0)], [0.014, 0.016, 0.006], "satin", ink, detail=7)
    shape.ball(0.019, (0, -0.052, 0.012), "satin", ink, detail=9)
    for side in (-1, 1):
        tip = (side * 0.04, -0.12, 0.06)
        shape.tube([(side * 0.008, -0.068, 0.028), tip], 0.0028, "satin", ink, detail=3)
        shape.ball(0.0075, tip, "satin", ink, detail=6)
    return shape


def parts():
    return {"butterfly-wing": _wing(), "butterfly-body": _body()}
