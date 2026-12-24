"""Wooden shingles with a round lower lip, for the roofs that are laid from copies."""

import functools
import math

from mathutils import Matrix, Vector

from kit.shaping import Shape, copy_of, source, srgb, transform


@functools.cache
def shingle(name, seed, colour):
    """One shingle: foot at the origin, up the slope along +Y, out along +Z."""
    shape = Shape(name, seed=seed)
    half, long = 0.125, 0.36
    lip = [(-math.cos(math.pi * k / 6) * half, half * 0.8 - math.sin(math.pi * k / 6) * half * 0.8) for k in range(7)]
    outline = [*lip, (half, long), (-half, long)]
    n = len(outline)
    verts = [(x, y, z) for z in (0.0, 0.04) for x, y in outline]
    faces = [[n + k for k in range(n)], *[[k, (k + 1) % n, (k + 1) % n + n, k + n] for k in range(n)]]
    shape.add(verts, faces, "tile", srgb(colour))
    return source(shape)


def lay_shingle(pick, collection, frame, at, up, rng):
    """A copy of the shingle that `pick()` returns, with its foot at `at` on a slope whose direction up, in `frame`, is `up`. The slope runs along X."""
    along = up.normalized()
    out = Vector((1, 0, 0)).cross(along)
    # The lower lip stands off the row below.
    tilted = (along - out * 0.13).normalized()
    normal = Vector((1, 0, 0)).cross(tilted)
    foot = at + Vector((rng.uniform(-0.008, 0.008), 0, 0)) + out * (0.05 + rng.uniform(0, 0.012))
    columns = Matrix((Vector((1, 0, 0)), tilted, normal)).transposed().to_4x4()
    size = (rng.uniform(0.94, 1.0), rng.uniform(0.92, 1.08), 1.0)
    piece = pick()
    spin = transform(turn=(0, 0, rng.uniform(-0.03, 0.03)), scale=size)
    copy_of(piece, collection, frame @ Matrix.Translation(foot) @ columns @ spin)
