"""Texture layouts: one shared atlas for solid things, and the ground as seen from straight above."""

import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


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


# Ground that leans more than this, as the height of its normal, gets a place of its own: from above it has too few pixels.
STEEP = 0.55
SECTORS = 24
# Pixels around each piece of the ground's layout. The fine mesh that is baked reaches this far past the browser's, or less.
GROUND_MARGIN, EDGE = 20, 4
# Triangles with these corners lie outside the picture and get no pixels.
NOWHERE = -2.0


def _shelves(sizes, wide, gap):
    """Places boxes in rows below each other. Returns the low corner of each and how high all rows are together."""
    places, x, y, row = np.zeros_like(sizes), 0.0, 0.0, 0.0
    for k in np.argsort(-sizes[:, 1], kind="stable"):
        across, high = sizes[k]
        if across > wide:
            raise ValueError(f"A steep piece of ground is {across:.1f} m long, the picture only {wide:.1f} m")
        if x + across > wide:
            x, y, row = 0.0, y + row + gap, 0.0
        places[k] = x, y
        x, row = x + across + gap, max(row, high)
    return places, y + row


def ground_layout(body, lawn, width):
    """Lays the ground out from straight above, and its steep parts from the side in a strip beyond that.

    `body` is the fine mesh the light is baked on, `lawn` the thinner one the browser gets. The fine one gets two layouts to
    bake one after the other, "above" and "steep". Returns where the corners of the lawn and those of the fine mesh from above
    lie, and the height of the picture."""
    mesh = body.data
    spots = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get("co", spots)
    spots = spots.reshape(-1, 3)
    tris = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get("vertex_index", tris)
    fine, coarse = spots[tris.reshape(-1, 3)], lawn.verts[lawn.tris]
    low = np.minimum(spots.min(axis=0), lawn.verts.min(axis=0))[:2]
    wide, high = np.maximum(spots.max(axis=0), lawn.verts.max(axis=0))[:2] - low
    scale = (width - 2 * EDGE) / wide
    gap = (2 * GROUND_MARGIN + 4) / scale

    normals = np.cross(coarse[:, 1] - coarse[:, 0], coarse[:, 2] - coarse[:, 0])
    areas = np.linalg.norm(normals, axis=1)
    normals /= np.maximum(areas, 1e-12)[:, None]
    steep = np.flatnonzero(normals[:, 2] < STEEP)
    laid = coarse[..., :2] - low
    upward = np.cross(fine[:, 1] - fine[:, 0], fine[:, 2] - fine[:, 0])[:, 2] > 0
    above = np.where(upward[:, None, None], fine[..., :2] - low, np.nan)
    beside = np.full_like(above, np.nan)
    if len(steep):
        region, _ = _regions(normals[steep], areas[steep], lawn.tris[steep])
        # The rim goes all round, so it is cut into sectors that are nearly straight.
        outward = coarse[steep].mean(axis=1) - np.array([*(low + (wide / 2, high / 2)), 0])
        sector = np.floor(np.arctan2(outward[:, 1], outward[:, 0]) / math.tau * SECTORS)
        _, region = np.unique(np.stack([region, sector], axis=1), axis=0, return_inverse=True)
        region = region.ravel()
        axes, away = np.zeros((region.max() + 1, 3)), np.zeros((region.max() + 1, 3))
        np.add.at(axes, region, normals[steep] * areas[steep][:, None])
        np.add.at(away, region, outward * (1, 1, 0))
        axes /= np.maximum(np.linalg.norm(axes, axis=1, keepdims=True), 1e-12)
        side = np.cross(axes, np.where(np.abs(axes[:, 2:]) < 0.9, (0, 0, 1), away))
        side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-12)
        up = np.cross(side, axes)
        axis_of = region.copy()

        def from_side(corners, axis):
            return np.stack([(corners * side[axis][:, None]).sum(-1), (corners * up[axis][:, None]).sum(-1)], axis=-1)

        uv = from_side(coarse[steep], axis_of)
        count = _unfold(uv, region, len(axes))
        lows, highs = np.full((count, 2), np.inf), np.full((count, 2), -np.inf)
        np.minimum.at(lows, region, uv.min(axis=1))
        np.maximum.at(highs, region, uv.max(axis=1))
        places, strip = _shelves(np.where(np.isfinite(lows), highs - lows, 0), wide, gap)
        shift = places - lows + (0, high + gap)
        laid[steep] = uv + shift[region][:, None]
        # Each fine triangle belongs to the piece of the browser's triangle next to it.
        row_of = np.full(len(coarse), -1)
        row_of[steep] = np.arange(len(steep))
        tree = BVHTree.FromPolygons(lawn.verts.tolist(), lawn.tris.tolist())
        near = row_of[[tree.find_nearest(Vector(at))[2] for at in fine.mean(axis=1).tolist()]]
        own = near >= 0
        beside[own] = from_side(fine[own], axis_of[near[own]]) + shift[region[near[own]]][:, None]
        high += gap + strip
        print(f"Ground: {len(coarse)} triangles, {len(steep)} of them steep, in {len(np.unique(region))} pieces")
    height = math.ceil((2 * EDGE + scale * high) / 8) * 8

    def stored(metres):
        return np.nan_to_num((EDGE + metres * scale) / (width, height), nan=NOWHERE).astype(np.float32)

    for name, rows in (("above", above), ("steep", beside)):
        mesh.uv_layers.new(name=name).uv.foreach_set("vector", stored(rows).ravel())
    return stored(laid), stored(above), height
