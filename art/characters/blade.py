"""Flat shapes with a drawn outline: wings, fins and tails. One builder, so they all taper the same way."""

from mathutils import Vector

from kit.shaping import curve_through


def blade(shape, outline, thick, kind, colour, steps=3, rings=(0.55, 0.82), across=2, at=(0, 0, 0), turn=(0, 0, 0), pattern=None):
    """A smooth closed `outline` of (x, y) points, filled ring by ring from its middle.

    `thick` is the half thickness in the middle; 0 makes a single sheet. `across` names the axis the thickness runs along:
    2 lays the blade flat, 0 stands it upright, so that the outline's points are (y, z). `colour` gets the point in the
    outline's plane and the ring, 0 in the middle and 1 on the edge; `pattern` also gets the number of the edge point.
    """
    line = curve_through([(x, y, 0) for x, y in (*outline, outline[0])], steps)[:-1]
    middle = sum(line, Vector()) / len(line)
    count = len(line)
    fills = (*rings, 1.0)

    def stand(x, y, z):
        return (z, x, y) if across == 0 else (x, y, z)

    for side in (1, -1) if thick else (1,):
        verts, shades, faces = [], [], []

        def put(point, ring, k):
            z = side * thick * (1 - ring**2)
            verts.append(stand(point.x, point.y, z))
            shades.append(pattern(point, ring, k) if pattern else colour(point, ring))

        put(middle, 0.0, -1)
        for ring in fills:
            for k, edge in enumerate(line):
                put(middle.lerp(edge, ring), ring, k)
        for k in range(count):
            n = (k + 1) % count
            faces.append([0, 1 + k, 1 + n])
            for r in range(len(fills) - 1):
                low, high = 1 + r * count, 1 + (r + 1) * count
                faces.append([low + k, high + k, high + n, low + n])
        # The outline may run either way round: what counts is that each side faces outward.
        turned = sum(a.x * b.y - b.x * a.y for a, b in zip(line, line[1:] + line[:1])) < 0
        if turned != (side < 0):
            faces = [face[::-1] for face in faces]
        # Blender keeps points in single precision, so the colours are looked up by the same.
        looked = {tuple(Vector(v)): shade for v, shade in zip(verts, shades)}
        shape.add(verts, faces, kind, lambda v, looked=looked: looked[tuple(v)], at=at, turn=turn)
