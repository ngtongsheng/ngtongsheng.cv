"""Texture layouts: one shared atlas for solid things, and a camera-like projection for the ground."""

import bmesh
import bpy
import numpy as np
from mathutils import Vector


def _edit(bodies):
    for item in bpy.context.view_layer.objects:
        item.select_set(item in bodies)
    bpy.context.view_layer.objects.active = bodies[0]
    bpy.ops.object.mode_set(mode="EDIT")
    for body in bodies:
        edit = bmesh.from_edit_mesh(body.data)
        for face in edit.faces:
            face.select = True
        bmesh.update_edit_mesh(body.data)


def _uv(mesh):
    out = np.empty(len(mesh.loops) * 2, np.float32)
    mesh.uv_layers.active.uv.foreach_get("vector", out)
    return out.reshape(-1, 2)


def _regions(normals, areas, tris):
    """Groups joined triangles that face roughly the same way, biggest first, so few seams are needed."""
    edges = {}
    for i, tri in enumerate(tris.tolist()):
        for k in range(3):
            edges.setdefault(tuple(sorted((tri[k], tri[(k + 1) % 3]))), []).append(i)
    beside = [[] for _ in tris]
    for shared in edges.values():
        for i in shared:
            beside[i] += [j for j in shared if j != i]
    region = np.full(len(tris), -1)
    axes, sizes = [], []
    for seed in np.argsort(-areas, kind="stable"):
        if region[seed] >= 0:
            continue
        axis, reach, count = normals[seed], [seed], 0
        region[seed] = len(axes)
        while reach:
            i = reach.pop()
            count += 1
            for j in beside[i]:
                if region[j] < 0 and normals[j] @ axis > 0.45:
                    region[j] = len(axes)
                    reach.append(j)
        axes.append(axis)
        sizes.append(count)
    # Slivers join a neighbour even when they lean away from it.
    for i in np.flatnonzero(np.array(sizes)[region] <= 2):
        near = [j for j in beside[i] if sizes[region[j]] > 2 and normals[i] @ axes[region[j]] > 0.2]
        if near:
            region[i] = region[max(near, key=lambda j: normals[i] @ axes[region[j]])]
    return region, np.array(axes)


def _unfold(uv, region, count):
    """Moves triangles that would land on top of others of their region into regions of their own. Returns the count."""
    texel = 0.004
    for number in range(count):
        rows = np.flatnonzero(region == number)
        if len(rows) < 3:
            continue
        spots = (uv[rows] - uv[rows].min(axis=(0, 1))) / texel
        width, height = np.ceil(spots.max(axis=(0, 1))).astype(int) + 1
        taken = np.zeros((height, width), bool)
        for row, (a, b, c) in zip(rows, spots):
            low, high = np.floor(np.minimum(np.minimum(a, b), c)).astype(int), np.ceil(np.maximum(np.maximum(a, b), c))
            x, y = np.meshgrid(np.arange(low[0], high[0]) + 0.5, np.arange(low[1], high[1]) + 0.5)
            inside = np.ones(x.shape, bool)
            for p, q in ((a, b), (b, c), (c, a)):
                inside &= (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]) > 1e-3
            window = taken[low[1] : low[1] + x.shape[0], low[0] : low[0] + x.shape[1]]
            if (window & inside).any():
                region[row] = count
                count += 1
            else:
                window |= inside
    return count


def atlas(bodies, weights, margin):
    """Unwraps the objects into one square. `weights` holds, per object, how much texture each triangle deserves."""
    shift = 0.0
    for body, weight in zip(bodies, weights):
        mesh = body.data
        spots = np.empty(len(mesh.vertices) * 3, np.float32)
        mesh.vertices.foreach_get("co", spots)
        tris = np.empty(len(mesh.loops), np.int32)
        mesh.loops.foreach_get("vertex_index", tris)
        tris = tris.reshape(-1, 3)
        corners = spots.reshape(-1, 3)[tris]
        normals = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
        areas = np.linalg.norm(normals, axis=1)
        normals /= np.maximum(areas, 1e-12)[:, None]
        region, axes = _regions(normals, areas, tris)
        side = np.cross(axes, np.where(np.abs(axes[:, 2:]) < 0.9, (0, 0, 1), (1, 0, 0)))
        side /= np.linalg.norm(side, axis=1, keepdims=True)
        up = np.cross(axes, side)
        uv = np.stack([(corners * side[region][:, None]).sum(-1), (corners * up[region][:, None]).sum(-1)], axis=-1)
        count = _unfold(uv, region, len(axes))
        for number in range(count):
            rows = np.flatnonzero(region == number)
            if not len(rows):
                continue
            island = uv[rows] * weight[rows].max()
            island += (shift - island[..., 0].min(), -island[..., 1].min())
            shift = island[..., 0].max() + 0.01
            uv[rows] = island
        mesh.uv_layers.new(name="atlas").uv.foreach_set("vector", uv.astype(np.float32).ravel())
    _edit(bodies)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=margin, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    return [_uv(body.data).reshape(-1, 3, 2) for body in bodies]


def projected(body, eye, target):
    """Lays the ground out as seen from a high camera, so near ground gets more texture than far ground.

    Returns the layout per triangle corner and a function that gives it for any other points on the ground."""
    mesh = body.data
    ahead = (Vector(target) - Vector(eye)).normalized()
    side = ahead.cross(Vector((0, 0, 1))).normalized()
    frame = np.array([side, side.cross(ahead), ahead])
    spots = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get("co", spots)

    def cast(points):
        seen = (points - np.array(eye)) @ frame.T
        return seen[..., :2] / seen[..., 2:]

    flat = cast(spots.reshape(-1, 3))
    low, high = flat.min(axis=0), flat.max(axis=0)

    def lay(points):
        return (0.002 + 0.996 * (cast(points) - low) / (high - low)).astype(np.float32)

    corners = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get("vertex_index", corners)
    mesh.uv_layers.new(name="atlas").uv.foreach_set("vector", lay(spots.reshape(-1, 3))[corners].ravel())
    return lay(spots.reshape(-1, 3))[corners].reshape(-1, 3, 2), lay
