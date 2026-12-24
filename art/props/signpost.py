"""A wooden signpost."""

from kit.palette import DARK_WOOD, IRON
from kit.shaping import srgb


def signpost(shape, x, y, boards):
    """A post with two pointed boards, nailed up by hand. `boards` are their colours, the one to the right first."""
    shape.box((0.12, 0.12, 1.5), (x, y, 0.72), "wood", shape.vary(0x8A5E44), turn=(0, 0.03, 0.4), bevel=0.025)
    shape.box((0.17, 0.17, 0.07), (x + 0.02, y, 1.5), "wood", shape.vary(DARK_WOOD), turn=(0, 0.03, 0.4), bevel=0.02)
    for k, (colour, way, turn) in enumerate(zip(boards, (1, -1), (0.18, -0.22))):
        with shape.placed((x + 0.01, y - 0.09, 1.3 - k * 0.27), (0, shape.jitter(0.06), turn)):
            points = [(-0.12, -0.09), (0.46, -0.09), (0.62, 0.0), (0.46, 0.09), (-0.12, 0.09)]
            verts = [(way * u, d, v) for d in (-0.03, 0.03) for u, v in points]
            faces = [[0, 1, 2, 3, 4][::way], [5, 6, 7, 8, 9][::-way], *[[i, (i + 1) % 5, (i + 1) % 5 + 5, i + 5][::-way] for i in range(5)]]
            shape.add(verts, faces, "wood", shape.vary(colour, 0.05))
            shape.ball(0.018, (0, -0.038, 0), "metal", srgb(IRON), detail=6)
