"""Drives the rider once around the road and lists everything it touches.

Usage: node art/run-blender.mjs art/check-ride.py

The rider is as wide and high as its real mesh, in cells of 5 cm, with its upper body also at full lean. The island is all
that stands on it, trees and ground included. Grass and flowers bend, and the characters are not in the models.
"""

import importlib
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

ART = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ART)

from kit.sight import samples_on
from kit.soup import flatten
from kit.staging import CLUMPS
from land import layout

# As in src/scene/characters/ride.ts: metres left of the road's centre, radians the upper body leans at most and about what
# (in the rider's own frame, before its scale), and metres ahead and behind that give the direction.
LANE = 0.38
MOST_LEAN, HIPS = 0.12, Vector((0, 0.3, 0.85))
TORSO = ("rider-body", "rider-head", "rider-scarf")
REACH = 0.75
STEP, CELL = 0.1, 0.05
# Whatever is closer than this counts as touched. What lies lower than the floor the tyres roll over.
ROOM, FLOOR = 0.05, 0.08
# Metres from the rider's middle that its ends stay within.
LONGEST = 2.0


def lane():
    """The rider's frames along the road, a step apart: matrices whose x points left, y back and z up."""
    centre = np.array([(*p, layout.height(*p)) for p in layout.ROAD_LINE])
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(centre[:, :2], axis=0), axis=1))])
    length = along[-1]

    def at(distance):
        return Vector([np.interp(distance % length, along, centre[:, k]) for k in range(3)])

    frames = []
    for distance in np.arange(0, length, STEP):
        ahead = (at(distance + REACH) - at(distance - REACH)).normalized()
        left = Vector((-ahead.y, ahead.x, 0)).normalized()
        frame = Matrix((left, -ahead, left.cross(-ahead))).transposed().to_4x4()
        frame.translation = at(distance) + left * LANE
        frames.append(frame)
    return np.array(frames)


class Outline:
    """How far the rider reaches to its left and right, for each cell along it and up."""

    def __init__(self, rig):
        points = []
        size = rig.matrix_world.to_scale().x
        for part in rig.children:
            if part.type != "MESH":
                continue
            own = np.concatenate(samples_on(flatten(part)))
            for lean in (-MOST_LEAN, 0, MOST_LEAN) if part.name.startswith(TORSO) else (0,):
                turn = Matrix.Translation(HIPS) @ Matrix.Rotation(lean, 4, "Y") @ Matrix.Translation(-HIPS)
                points.append(moved(own, Matrix.Scale(size, 4) @ turn @ rig.matrix_world.inverted()))
        points = np.concatenate(points)
        self.corner = points[:, 1:].min(axis=0) - 2 * CELL
        shape = tuple(np.ceil((points[:, 1:].max(axis=0) + 3 * CELL - self.corner) / CELL).astype(int))
        self.right, self.left = np.full(shape, np.inf), np.full(shape, -np.inf)
        cells = self._cells(points)
        for y in (-1, 0, 1):
            for z in (-1, 0, 1):
                np.minimum.at(self.right, (cells[0] + y, cells[1] + z), points[:, 0] - ROOM)
                np.maximum.at(self.left, (cells[0] + y, cells[1] + z), points[:, 0] + ROOM)
        low, high = points.min(axis=0), points.max(axis=0)
        print(f"Rider: {-low[0]:.2f} m to its right, {high[0]:.2f} m to its left, {high[2]:.2f} m high, {high[1] - low[1]:.2f} m long")

    def _cells(self, points):
        return tuple(np.floor((points[:, 1:] - self.corner) / CELL).astype(int).T)

    def depth(self, points):
        """How deep points in the rider's frame lie inside it; negative outside."""
        y, z = self._cells(points)
        within = (y >= 0) & (z >= 0) & (y < self.left.shape[0]) & (z < self.left.shape[1]) & (points[:, 2] > FLOOR)
        out = np.full(len(points), -np.inf)
        x = points[within, 0]
        out[within] = np.minimum(self.left[y[within], z[within]] - x, x - self.right[y[within], z[within]])
        return out


def moved(points, matrix):
    matrix = np.array(matrix)
    return points @ matrix[:3, :3].T + matrix[:3, 3]


def beside(frames):
    """Points on everything near the lane, the frame each is closest to, and the object each belongs to."""
    movers = set(bpy.data.collections["movers"].all_objects)
    places, highest = frames[::5, :3, 3], 4.0
    points, owners, names = [], [], []
    for item in bpy.context.scene.objects:
        if item.type != "MESH" or item in movers or item.data.name.startswith((*CLUMPS, "cloud-", "smoke")):
            continue
        soup = flatten(item)
        if not len(soup.tris):
            continue
        corners = soup.verts[soup.tris]
        middle = corners.mean(axis=1)
        size = np.linalg.norm(corners - middle[:, None], axis=2).max(axis=1)
        close = np.zeros(len(middle), bool)
        for start in range(0, len(middle), 20000):
            rows = slice(start, start + 20000)
            gap = middle[rows, None] - places[None]
            flat = np.linalg.norm(gap[..., :2], axis=2) - size[rows, None]
            close[rows] = ((flat < LONGEST) & (gap[..., 2] - size[rows, None] < highest)).any(axis=1)
        if not close.any():
            continue
        found = np.concatenate(samples_on(soup.keep(close)))
        points.append(found)
        owners.append(np.full(len(found), len(names)))
        names.append(item.name)
    points, owners = np.concatenate(points), np.concatenate(owners)
    nearest = np.empty(len(points), int)
    for start in range(0, len(points), 20000):
        rows = slice(start, start + 20000)
        nearest[rows] = 5 * np.linalg.norm(points[rows, None, :2] - places[None, :, :2], axis=2).argmin(axis=1)
    order = np.argsort(nearest)
    return points[order], nearest[order], owners[order], names


def contacts():
    """Per touched object: how deep, and at which step of the lane."""
    frames, outline = lane(), Outline(bpy.data.objects["rider"])
    points, nearest, owners, names = beside(frames)
    print(f"Lane: {len(frames) * STEP:.0f} m, {len(points)} points on {len(names)} things beside it")
    window, worst = round(LONGEST / STEP) + 5, {}
    for step, frame in enumerate(frames):
        rows = np.concatenate(
            [
                np.arange(*np.searchsorted(nearest, (step + turn - window, step + turn + window + 1)))
                for turn in (-len(frames), 0, len(frames))
            ]
        )
        # The transpose of a turn undoes it.
        depth = outline.depth((points[rows] - frame[:3, 3]) @ frame[:3, :3])
        for k in np.flatnonzero(depth > 0):
            name = names[owners[rows[k]]]
            if depth[k] > worst.get(name, (0,))[0]:
                worst[name] = (depth[k], step, points[rows[k]])
    return worst


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    importlib.import_module("scenes.island").model()
    bpy.context.view_layer.update()
    worst = contacts()
    for name, (depth, step, place) in sorted(worst.items(), key=lambda row: -row[1][0]):
        x, y, z = place
        print(f"Contact: {name}, {depth * 100:.0f} cm deep, {step * STEP:.0f} m along at {x:.1f}, {y:.1f}, {z:.1f}")
    if worst:
        sys.exit(1)
    print("No contact")


if __name__ == "__main__":
    main()
