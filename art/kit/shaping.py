"""Turns simple parts into one mesh per asset, with the attributes the shared materials read.

Attributes: "tint" (colour), "grain" (part-local coordinates, X along the longest side), "wear" (1 on bevelled edges)
and, for plants, "hull" (soft normal borrowed from the crown behind the leaf).
"""

import math
import random
from contextlib import contextmanager

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

from kit.materials import material

TAU = math.tau


def srgb(colour):
    """0xRRGGBB to linear RGB."""
    channels = [((colour >> shift) & 255) / 255 for shift in (16, 8, 0)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels)


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def smoothstep(low, high, value):
    t = min(1.0, max(0.0, (value - low) / (high - low)))
    return t * t * (3 - 2 * t)


def transform(at=(0, 0, 0), turn=(0, 0, 0), scale=1.0):
    size = (scale,) * 3 if isinstance(scale, (int, float)) else scale
    return Matrix.LocRotScale(Vector(at), Euler(turn), Vector(size))


def curve_through(points, steps=6):
    """Catmull-Rom samples through the points."""
    points = [Vector(p) for p in points]
    padded = [2 * points[0] - points[1], *points, 2 * points[-1] - points[-2]]
    out = []
    for i in range(1, len(padded) - 2):
        p0, p1, p2, p3 = padded[i - 1 : i + 3]
        for k in range(steps):
            t = k / steps
            out.append(
                0.5
                * (
                    2 * p1
                    + (p2 - p0) * t
                    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                    + (3 * p1 - p0 - 3 * p2 + p3) * t**3
                )
            )
    out.append(points[-1])
    return out


class Shape:
    """Collects parts, then becomes one object."""

    def __init__(self, name, seed=1):
        self.name = name
        self.random = random.Random(seed)
        self.frame = Matrix()
        self.verts, self.faces, self.slots = [], [], []
        self.tints, self.grains, self.wears, self.hulls = [], [], [], []
        self.materials = []

    @contextmanager
    def placed(self, at=(0, 0, 0), turn=(0, 0, 0), scale=1.0):
        before = self.frame
        self.frame = before @ transform(at, turn, scale)
        yield
        self.frame = before

    def jitter(self, amount):
        return self.random.uniform(-amount, amount)

    def vary(self, colour, amount=0.08):
        """A hand-mixed version of the colour: lighter or darker, a little warmer or cooler."""
        base = srgb(colour) if isinstance(colour, int) else colour
        gain = 1 + self.jitter(amount)
        warmth = self.jitter(amount * 0.35)
        return (base[0] * gain * (1 + warmth), base[1] * gain, base[2] * gain * (1 - warmth))

    def add(self, verts, faces, kind, colour, at=(0, 0, 0), turn=(0, 0, 0), scale=1.0, worn=(), hulls=None, wobble=0.0):
        """Adds raw geometry. `colour` is 0xRRGGBB, a linear tuple, or a function of the local position."""
        verts = [Vector(v) for v in verts]
        matrix = self.frame @ transform(at, turn, scale)
        spin = matrix.to_3x3().inverted_safe().transposed()
        spans = [max(v[i] for v in verts) - min(v[i] for v in verts) for i in range(3)]
        axes = sorted(range(3), key=lambda i: -spans[i])
        drift = Vector([self.random.uniform(0, 40) for _ in range(3)])
        flat = None if callable(colour) else (srgb(colour) if isinstance(colour, int) else colour)
        if kind not in self.materials:
            self.materials.append(kind)
        slot = self.materials.index(kind)
        first = len(self.verts)
        for i, v in enumerate(verts):
            self.grains.append(Vector([v[a] for a in axes]) + drift)
            self.tints.append(flat if flat is not None else colour(v))
            if hulls is not None:
                self.hulls.append((spin @ Vector(hulls[i])).normalized())
            else:
                self.hulls.append(Vector((0, 0, 1)))
            if wobble:
                v = v + noise.noise_vector(v * 2.3 + drift) * wobble
            self.verts.append(matrix @ v)
        worn = set(worn)
        flip = matrix.determinant() < 0
        for i, face in enumerate(faces):
            loop = [first + k for k in face]
            self.faces.append(loop[::-1] if flip else loop)
            self.slots.append(slot)
            self.wears.append(1.0 if i in worn else 0.0)

    def _take(self, bm, kind, colour, worn=(), **where):
        bm.verts.index_update()
        bm.faces.index_update()
        edges = [f.index for f in worn if f.is_valid]
        self.add(
            [v.co.copy() for v in bm.verts],
            [[v.index for v in f.verts] for f in bm.faces],
            kind,
            colour,
            worn=edges,
            **where,
        )
        bm.free()

    def box(self, size, at, kind, colour, turn=(0, 0, 0), bevel=0.02, rounds=1, cuts=0, wobble=0.0):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = Vector([v.co[i] * size[i] for i in range(3)])
        if cuts:
            longest = max(range(3), key=lambda i: size[i])
            along = [e for e in bm.edges if abs(e.verts[0].co[longest] - e.verts[1].co[longest]) > size[longest] / 2]
            bmesh.ops.subdivide_edges(bm, edges=along, cuts=cuts, use_grid_fill=True)
        rims = [e for e in bm.edges if e.calc_face_angle(0) > 0.5]
        offset = min(bevel, min(size) * 0.45)
        worn = bmesh.ops.bevel(bm, geom=rims, offset=offset, segments=rounds, profile=0.5, affect="EDGES")["faces"]
        self._take(bm, kind, colour, worn, at=at, turn=turn, wobble=wobble)

    def ball(self, radii, at, kind, colour, turn=(0, 0, 0), detail=14, wobble=0.0):
        size = (radii,) * 3 if isinstance(radii, (int, float)) else radii
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=detail, v_segments=max(5, detail * 2 // 3), radius=1)
        for v in bm.verts:
            v.co = Vector([v.co[i] * size[i] for i in range(3)])
        around = [v.co.normalized() for v in bm.verts]
        self._take(bm, kind, colour, at=at, turn=turn, wobble=wobble, hulls=around)

    def lathe(self, profile, at, kind, colour, turn=(0, 0, 0), detail=24, wobble=0.0, scale=1.0):
        """Spins (radius, height) points around Z. A radius of 0 closes the end."""
        verts, faces, rings = [], [], []
        for radius, height in profile:
            if radius == 0:
                rings.append([len(verts)])
                verts.append((0, 0, height))
                continue
            rings.append(list(range(len(verts), len(verts) + detail)))
            for k in range(detail):
                a = k / detail * TAU
                verts.append((math.cos(a) * radius, math.sin(a) * radius, height))
        for low, high in zip(rings, rings[1:]):
            for k in range(detail):
                n = (k + 1) % detail
                loop = [low[k % len(low)], low[n % len(low)], high[n % len(high)], high[k % len(high)]]
                faces.append(list(dict.fromkeys(loop)))
        self.add(verts, faces, kind, colour, at=at, turn=turn, wobble=wobble, scale=scale)

    def sheet(self, rows, kind, colour, thick=0.012):
        """A cloth seen from both sides: a grid of points, row by row, with a second face `thick` behind the first."""
        grid = [[Vector(p) for p in row] for row in rows]
        high, wide = len(grid), len(grid[0])
        normals = []
        for j in range(high):
            for i in range(wide):
                across = grid[j][min(i + 1, wide - 1)] - grid[j][max(i - 1, 0)]
                down = grid[min(j + 1, high - 1)][i] - grid[max(j - 1, 0)][i]
                normals.append(down.cross(across).normalized())
        front = [p for row in grid for p in row]
        back = [p - n * thick for p, n in zip(front, normals)]
        count = len(front)
        faces = []
        for j in range(high - 1):
            for i in range(wide - 1):
                a = j * wide + i
                loop = [a, a + wide, a + wide + 1, a + 1]
                faces.append(loop)
                faces.append([count + k for k in loop[::-1]])
        self.add(front + back, faces, kind, colour)

    def tube(self, points, radius, kind, colour, detail=8, steps=0, flat=1.0, at=(0, 0, 0), turn=(0, 0, 0)):
        """A round bar along the points. `radius` is one number or one per input point; `steps` smooths the path."""
        path = [Vector(p) for p in points]
        radii = [radius] * len(path) if isinstance(radius, (int, float)) else list(radius)
        if steps:
            last = len(path) - 1
            path = curve_through(path, steps)
            smooth = []
            for i in range(len(path)):
                t = i / steps
                k = min(int(t), last - 1)
                smooth.append(radii[k] + (radii[k + 1] - radii[k]) * (t - k))
            radii = smooth
        verts, faces = [], []
        side = None
        for i, point in enumerate(path):
            ahead = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            if side is None:
                side = ahead.cross(Vector((0, 0, 1)) if abs(ahead.z) < 0.9 else Vector((1, 0, 0))).normalized()
            side = (side - ahead * side.dot(ahead)).normalized()
            up = ahead.cross(side)
            for k in range(detail):
                a = k / detail * TAU
                verts.append(point + side * math.cos(a) * radii[i] + up * math.sin(a) * radii[i] * flat)
        for i in range(len(path) - 1):
            for k in range(detail):
                n = (k + 1) % detail
                faces.append([i * detail + k, i * detail + n, (i + 1) * detail + n, (i + 1) * detail + k])
        end = (len(path) - 1) * detail
        faces.append(list(range(detail))[::-1])
        faces.append([end + k for k in range(detail)])
        self.add(verts, faces, kind, colour, at=at, turn=turn)

    def ring(self, radius, thickness, at, kind, colour, turn=(0, 0, 0), detail=28, sides=8, scale=1.0):
        verts, faces = [], []
        for i in range(detail):
            a = i / detail * TAU
            for k in range(sides):
                c = k / sides * TAU
                r = radius + math.cos(c) * thickness
                verts.append((math.cos(a) * r, math.sin(a) * r, math.sin(c) * thickness))
                n, m = (i + 1) % detail, (k + 1) % sides
                faces.append([i * sides + k, n * sides + k, n * sides + m, i * sides + m])
        self.add(verts, faces, kind, colour, at=at, turn=turn, scale=scale)

    def sculpt(self, lumps, kind, colour, voxel=0.02, smooth=8, triangles=4000, at=(0, 0, 0), turn=(0, 0, 0)):
        """Melts overlapping lumps into one soft skin. Returns a function that finds points on its front.

        Lumps: ("ball", centre, radii[, turn]) or ("limb", from, to, radius_from, radius_to).
        """
        bm = bmesh.new()
        for lump in lumps:
            if lump[0] == "ball":
                spin = lump[3] if len(lump) > 3 else (0, 0, 0)
                bmesh.ops.create_uvsphere(
                    bm, u_segments=28, v_segments=18, radius=1, matrix=transform(lump[1], spin, lump[2])
                )
                continue
            start, end, r0, r1 = Vector(lump[1]), Vector(lump[2]), lump[3], lump[4]
            axis = end - start
            aim = axis.to_track_quat("Z", "Y").to_matrix().to_4x4()
            middle = Matrix.Translation((start + end) / 2) @ aim
            bmesh.ops.create_cone(
                bm, cap_ends=True, segments=24, radius1=r0, radius2=r1, depth=axis.length, matrix=middle
            )
            for point, radius in ((start, r0), (end, r1)):
                bmesh.ops.create_uvsphere(
                    bm, u_segments=24, v_segments=14, radius=radius, matrix=Matrix.Translation(point)
                )
        mesh = bpy.data.meshes.new("sculpt")
        bm.to_mesh(mesh)
        bm.free()
        body = bpy.data.objects.new("sculpt", mesh)
        bpy.context.scene.collection.objects.link(body)
        remesh = body.modifiers.new("melt", "REMESH")
        remesh.mode = "VOXEL"
        remesh.voxel_size = voxel
        soften = body.modifiers.new("soften", "SMOOTH")
        soften.iterations = smooth
        soften.factor = 0.5
        counted = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
        total = sum(len(p.vertices) - 2 for p in counted.data.polygons)
        thin = body.modifiers.new("thin", "DECIMATE")
        thin.ratio = min(1.0, triangles / max(1, total))
        bpy.context.view_layer.update()
        done = body.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        verts = [v.co.copy() for v in done.vertices]
        faces = [list(p.vertices) for p in done.polygons]
        bpy.data.objects.remove(body)
        bpy.data.meshes.remove(mesh)
        self.add(verts, faces, kind, colour, at=at, turn=turn)
        skin = BVHTree.FromPolygons(verts, faces)

        def front(x, z, out=0.0):
            """The point on the skin seen from the front (-Y) at x, z, lifted by `out`."""
            hit = skin.ray_cast(Vector((x, -5, z)), Vector((0, 1, 0)))[0]
            return Vector((x, (hit.y if hit else 0.0) - out, z))

        return front

    def mesh(self, crease=0.7):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts, [], self.faces)
        for kind in self.materials:
            mesh.materials.append(material(kind))
        mesh.polygons.foreach_set("material_index", self.slots)
        mesh.polygons.foreach_set("use_smooth", [True] * len(self.faces))
        tint = mesh.attributes.new("tint", "FLOAT_COLOR", "POINT")
        tint.data.foreach_set("color", [c for t in self.tints for c in (*t[:3], 1.0)])
        for name, rows in (("grain", self.grains), ("hull", self.hulls)):
            layer = mesh.attributes.new(name, "FLOAT_VECTOR", "POINT")
            layer.data.foreach_set("vector", [c for row in rows for c in row])
        mesh.attributes.new("wear", "FLOAT", "FACE").data.foreach_set("value", self.wears)
        mesh.set_sharp_from_angle(angle=crease)
        mesh.validate()
        return mesh

    def finish(self, collection, at=(0, 0, 0), turn=(0, 0, 0), scale=1.0, crease=0.7, weighted=True):
        body = bpy.data.objects.new(self.name, self.mesh(crease))
        body.matrix_world = transform(at, turn, scale)
        collection.objects.link(body)
        if weighted:
            even = body.modifiers.new("even-normals", "WEIGHTED_NORMAL")
            even.keep_sharp = True
        return body


def source(shape, crease=0.7):
    """An object that is never linked itself: only its copies appear."""
    return bpy.data.objects.new(shape.name, shape.mesh(crease))


def copy_of(source, collection, matrix):
    """Another object on the same mesh, so repeats cost no memory."""
    twin = bpy.data.objects.new(source.name, source.data)
    twin.visible_shadow = source.visible_shadow
    twin.matrix_world = matrix
    collection.objects.link(twin)
    return twin


def group(name, parent=None):
    made = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(made)
    return made
