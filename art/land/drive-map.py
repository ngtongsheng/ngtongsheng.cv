"""Where the scooter and the camera of play may go: the height of the drawn ground and what stands on it.

Usage: node art/run-blender.mjs art/land/drive-map.py     # writes public/scene/land/drive-map.json; no bake, no GPU

In the browser's axes (x east, z south), rows from north to south, one character per place from west to east:
- ground: every second `cell` from the north-west corner, the height in steps of `step` metres, each as how far it is off
  what its west, north and north-west neighbours suggest (`MIDDLE` is not off at all),
- taken: per cell, one bit for each layer between two of `layers`, metres above the ground,
- closed: per cell, 1 where the scooter may not be,
- shade: per look and every second cell, how much of the sun (at night the moon) reaches the rider there, 0 to `sun`.
src/scene/play/drive-map.ts reads it. A picture to look at goes to art/out/drive-map.png.
"""

import gzip
import json
import math
import os
import struct
import sys
import zlib

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ART = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ART)

from kit.shaping import group
from kit.soup import flatten
from land import corner, layout
from land.clearance import island_model, standing

OUT = os.path.join(ART, "..", "public", "scene", "land", "drive-map.json")
PICTURE = os.path.join(ART, "out", "drive-map.png")
CELL, STEP = 0.25, 0.02
# Codes of the characters: a ground step that is not off, and no layer taken.
MIDDLE, NONE = 160, 48
# Metres above the ground where the layers begin; the rider's height goes between the fourth and the fifth.
LOWER, UPPER = (0.2, 0.5, 0.85, 1.5), (2.8, 3.2, 3.7, 4.2)
# What the scooter rides on, as drawn: the island's ground and the cafe corner's own piece. `under-corner` is never drawn.
GROUND, NOT_DRAWN = ("island-ground", "ground"), ("under-corner",)
STEEPEST = math.tan(math.radians(27))
RIM_ROOM = 0.7
# Metres between the points that are tried on every triangle.
SPACING = 0.06
LOOKS = ("dawn", "day", "dusk", "night")
# Metres above the ground at which a ray looks for the sun, and the steps its share is told in.
SUN_HEIGHTS = (0.4, 0.7, 1.0, 1.3)
SUN_STEPS = 3
# How many cells a share is carried into places where the rider cannot be, for the blend at their edge.
SUN_SPREAD = 2


def rider_size():
    """How high the rider reaches above the ground, and half of how wide he is."""
    rider = bpy.data.objects["rider"]
    points = np.concatenate([flatten(part).verts for part in rider.children if part.type == "MESH"])
    points = (points - np.array(rider.matrix_world.translation)) @ np.array(rider.matrix_world.to_quaternion().to_matrix())
    return float(points[:, 2].max()), float(np.ptp(points[:, 0])) / 2


class Grid:
    """The cells over the island. Arrays over it are (rows, columns)."""

    def __init__(self):
        edge = np.array(layout.RIM)
        self.x = math.floor(edge[:, 0].min()) - 2
        self.z = math.floor(-edge[:, 1].max()) - 2
        self.columns = 2 * math.ceil((edge[:, 0].max() + 2 - self.x) / CELL / 2)
        self.rows = 2 * math.ceil((-edge[:, 1].min() + 2 - self.z) / CELL / 2)

    def centres(self):
        """x and z of every cell's middle."""
        return np.meshgrid(self.x + (np.arange(self.columns) + 0.5) * CELL, self.z + (np.arange(self.rows) + 0.5) * CELL)


def drawn_ground():
    """A function for the height of the drawn ground at a place of the browser's axes, NaN off it."""
    corner.build(group("drive-ground"))
    verts, tris = [], []
    for name in GROUND:
        soup = flatten(bpy.data.objects[name])
        tris += (soup.tris + len(verts)).tolist()
        verts += soup.verts.tolist()
    tree = BVHTree.FromPolygons(verts, tris)
    down = Vector((0, 0, -1))

    def at(x, z):
        hit = tree.ray_cast(Vector((x, -z, 60)), down)[0]
        return hit.z if hit else math.nan

    return lambda x, z: np.fromiter(map(at, x.flat, z.flat), float, x.size).reshape(x.shape)


def spread(values):
    """Fills NaN from the neighbours, so that the blend at the rim has something to go to."""
    while np.isnan(values).any():
        around = np.stack([np.roll(values, shift, axis) for axis in (0, 1) for shift in (1, -1)])
        known = (~np.isnan(around)).sum(axis=0)
        mean = np.where(known, np.nansum(around, axis=0) / np.maximum(known, 1), np.nan)
        values = np.where(np.isnan(values), mean, values)
    return values


def ground_steps(grid, ground):
    x = grid.x + np.arange(grid.columns // 2 + 1) * CELL * 2
    z = grid.z + np.arange(grid.rows // 2 + 1) * CELL * 2
    return np.round(spread(ground(*np.meshgrid(x, z))) / STEP).astype(int)


def blended(grid, steps, x, z):
    """The ground as the browser reads it: blended between the four nodes around a place."""
    u = np.clip((x - grid.x) / (CELL * 2), 0, steps.shape[1] - 1.000001)
    v = np.clip((z - grid.z) / (CELL * 2), 0, steps.shape[0] - 1.000001)
    i, j = u.astype(int), v.astype(int)
    right, south = u - i, v - j
    north = steps[j, i] * (1 - right) + steps[j, i + 1] * right
    low = steps[j + 1, i] * (1 - right) + steps[j + 1, i + 1] * right
    return (north * (1 - south) + low * south) * STEP


def samples(corners):
    """Points all over the triangles, no further apart than SPACING."""
    sides = np.linalg.norm(corners - np.roll(corners, 1, axis=1), axis=2)
    parts = np.maximum(1, np.ceil(sides.max(axis=1) / SPACING).astype(int))
    for n in np.unique(parts):
        u, v = np.meshgrid(np.arange(n + 1), np.arange(n + 1))
        inside = u + v <= n
        u, v = u[inside] / n, v[inside] / n
        weights = np.stack([1 - u - v, u, v], axis=1)
        chosen = corners[parts == n]
        for start in range(0, len(chosen), max(1, 2_000_000 // len(weights))):
            yield (weights @ chosen[start : start + max(1, 2_000_000 // len(weights))]).reshape(-1, 3)


def layers_taken(grid, steps, edges):
    """One bit per layer in which something is over a cell."""
    taken = np.zeros((grid.rows, grid.columns), np.uint8)
    for corners in standing(skipped=(*GROUND, *NOT_DRAWN)):
        for points in samples(corners):
            x, z = points[:, 0], -points[:, 1]
            layer = np.searchsorted(edges, points[:, 2] - blended(grid, steps, x, z), side="right") - 1
            column, row = np.floor((x - grid.x) / CELL).astype(int), np.floor((z - grid.z) / CELL).astype(int)
            there = (layer >= 0) & (layer < len(edges) - 1) & (column >= 0) & (row >= 0) & (column < grid.columns) & (row < grid.rows)
            np.bitwise_or.at(taken, (row[there], column[there]), (1 << layer[there]).astype(np.uint8))
    return taken


def rim_distance(x, z):
    """Metres to the rim, negative beyond it."""
    angles = np.linspace(-math.pi, math.pi, 1441)
    radius = np.array([layout.rim_radius(a) for a in angles])
    dx, dy = x - layout.CENTRE[0], -z - layout.CENTRE[1]
    edge = np.stack([np.cos(angles) * radius, np.sin(angles) * radius], axis=1)
    nearest = np.full(x.shape, np.inf)
    for ex, ey in edge:
        nearest = np.minimum(nearest, np.hypot(dx - ex, dy - ey))
    return np.where(np.hypot(dx, dy) < np.interp(np.arctan2(dy, dx), angles, radius), nearest, -nearest)


def water(x, z, height):
    """Where the ground lies under the pond or one of the streams."""
    pond = layout.POND
    wet = (np.hypot(x - pond["at"][0], -z - pond["at"][1]) < pond["radius"] + 0.5) & (height < layout.WATER)
    for fall in layout.FALLS.values():
        start, along = np.array(fall["start"]), np.subtract(fall["lip"], fall["start"])
        t = np.maximum(0, ((x - start[0]) * along[0] + (-z - start[1]) * along[1]) / (along @ along))
        aside = np.hypot(x - start[0] - along[0] * t, -z - start[1] - along[1] * t)
        wet |= (aside < fall["half"] + 0.3) & (height < fall["level"])
    return wet


def grown(cells, radius):
    """The cells and all within `radius` metres of them."""
    reach = int(radius / CELL)
    out = cells.copy()
    for down in range(-reach, reach + 1):
        for east in range(-reach, reach + 1):
            if math.hypot(down, east) * CELL <= radius:
                out |= np.roll(cells, (down, east), (0, 1))
    return out


def reached(free, seeds):
    """The free cells that lead to a seed, side by side."""
    found = free & seeds
    while True:
        more = found.copy()
        for axis in (0, 1):
            for shift in (1, -1):
                more |= np.roll(found, shift, axis)
        more &= free
        if (more == found).all():
            return found
        found = more


def closed_cells(grid, ground, taken, half_width):
    """Where the scooter may not be. What the rider's narrowest circle cannot roll to from the road is closed too."""
    x, z = grid.centres()
    height = spread(ground(x, z))
    across = ground(x + CELL, z) - ground(x - CELL, z)
    down = ground(x, z + CELL) - ground(x, z - CELL)
    steep = np.nan_to_num(np.hypot(across, down) / (2 * CELL)) > STEEPEST
    low = (1 << len(LOWER)) - 1
    free = ((taken & low) == 0) & ~water(x, z, height) & ~steep & (rim_distance(x, z) >= RIM_ROOM)
    # The circle's middle keeps its radius from the middles of closed cells, less their half.
    fits = ~grown(~free, half_width + CELL / 2)
    road = np.zeros_like(free)
    for a, b in zip(layout.ROAD_LINE, layout.ROAD_LINE[1:]):
        for t in np.linspace(0, 1, 20):
            spot = a.lerp(b, t)
            road[int((-spot.y - grid.z) / CELL), int((spot.x - grid.x) / CELL)] = True
    return ~(free & grown(reached(fits, road), half_width + CELL / 2))


def sun_ways():
    """For each look the direction toward its sun, as the corner's manifest has it (browser axes, the way the light goes)."""
    ways = {}
    for look in LOOKS:
        with open(os.path.join(ART, "..", "public", "scene", "corner", f"{look}.json"), encoding="utf-8") as file:
            x, y, z = next(light["direction"] for light in json.load(file)["lights"] if light["name"] == "sun")
        ways[look] = Vector((-x, z, -y)).normalized()
    return ways


def standing_tree():
    """Everything that stands, the ground included, for rays."""
    corners = np.concatenate(list(standing(skipped=NOT_DRAWN)))
    return BVHTree.FromPolygons(corners.reshape(-1, 3).tolist(), np.arange(len(corners) * 3).reshape(-1, 3).tolist())


def sun_shares(grid, ground, closed):
    """Per look, the share of sun over every second cell, in steps of 1 / SUN_STEPS. Only the open cells are asked."""
    x, z = grid.centres()
    height = spread(ground(x, z))
    tree = standing_tree()
    shares = {}
    for look, way in sun_ways().items():
        lit, asked = (np.zeros((grid.rows // 2, grid.columns // 2)) for _ in range(2))
        for row, column in zip(*np.nonzero(~closed)):
            spot = (float(x[row, column]), float(-z[row, column]))
            for above in SUN_HEIGHTS:
                hit = tree.ray_cast(Vector((*spot, float(height[row, column]) + above)), way)[0]
                lit[row // 2, column // 2] += hit is None
                asked[row // 2, column // 2] += 1
        share = np.where(asked > 0, lit / np.maximum(asked, 1), np.nan)
        for _ in range(SUN_SPREAD):
            around = np.stack([np.roll(share, shift, axis) for axis in (0, 1) for shift in (1, -1)])
            known = (~np.isnan(around)).sum(axis=0)
            mean = np.where(known, np.nansum(around, axis=0) / np.maximum(known, 1), np.nan)
            share = np.where(np.isnan(share), mean, share)
        shares[look] = np.round(np.nan_to_num(share, nan=1) * SUN_STEPS).astype(int)
    return shares


def residuals(steps):
    """How far each height is off what its neighbours to the west and north suggest."""
    padded = np.pad(steps, ((1, 0), (1, 0)))
    return steps - padded[1:, :-1] - padded[:-1, 1:] + padded[:-1, :-1]


def lines(codes):
    return ["".join(map(chr, row)) for row in codes.tolist()]


def write_map(grid, steps, edges, taken, closed, shares):
    head = {"x": grid.x, "z": grid.z, "cell": CELL, "step": STEP, "middle": MIDDLE, "none": NONE, "sun": SUN_STEPS, "layers": edges}
    grids = {"ground": lines(residuals(steps) + MIDDLE), "taken": lines(taken.astype(int) + NONE), "closed": lines(closed.astype(int) + NONE)}

    def plain(value):
        return json.dumps(value, ensure_ascii=False)

    entries = [f'  "{name}": {plain(value)}' for name, value in head.items() if name != "layers"]
    entries.append(f'  "layers": [{", ".join(map(str, edges))}]')
    for name, rows in grids.items():
        entries.append(f'  "{name}": [\n' + ",\n".join(f"    {plain(row)}" for row in rows) + "\n  ]")
    looks = []
    for look, share in shares.items():
        looks.append(f'    "{look}": [\n' + ",\n".join(f"      {plain(row)}" for row in lines(share + NONE)) + "\n    ]")
    entries.append('  "shade": {\n' + ",\n".join(looks) + "\n  }")
    with open(OUT, "w", encoding="utf-8", newline="\n") as file:
        file.write("{\n" + ",\n".join(entries) + "\n}\n")


def write_picture(grid, ground, taken, closed):
    """North up, 4 pixels a cell: the ground lighter where higher, closed cells red, what only the camera meets blue, the road
    white."""
    x, z = grid.centres()
    height = ground(x, z)
    shade = np.nan_to_num(np.clip((height + 0.5) / 5, 0, 1))[..., None]
    pixels = np.array([90, 140, 60]) + shade * np.array([150, 100, 150])
    pixels[closed] = (pixels[closed] + np.array([200, 40, 40]) * 2) / 3
    pixels[taken > 0] *= 0.6
    pixels[(taken > 0) & ~closed] = (70, 90, 220)
    for a, b in zip(layout.ROAD_LINE, layout.ROAD_LINE[1:]):
        for t in np.linspace(0, 1, 20):
            spot = a.lerp(b, t)
            pixels[int((-spot.y - grid.z) / CELL), int((spot.x - grid.x) / CELL)] = (255, 255, 255)
    pixels[np.isnan(height)] = (30, 30, 40)
    pixels = np.clip(pixels, 0, 255).astype(np.uint8).repeat(4, axis=0).repeat(4, axis=1)

    def chunk(kind, body):
        return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))

    header = struct.pack(">IIBBBBB", pixels.shape[1], pixels.shape[0], 8, 2, 0, 0, 0)
    body = zlib.compress(b"".join(b"\0" + row.tobytes() for row in pixels))
    os.makedirs(os.path.dirname(PICTURE), exist_ok=True)
    with open(PICTURE, "wb") as file:
        file.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", body) + chunk(b"IEND", b""))


def main():
    island_model()
    grid = Grid()
    tall, half_width = rider_size()
    edges = [*LOWER, round(math.ceil(tall / 0.05 - 0.1) * 0.05, 2), *UPPER]
    ground = drawn_ground()
    steps = ground_steps(grid, ground)
    taken = layers_taken(grid, steps, edges)
    closed = closed_cells(grid, ground, taken, half_width)
    write_map(grid, steps, edges, taken, closed, sun_shares(grid, ground, closed))
    write_picture(grid, ground, taken, closed)
    with open(OUT, "rb") as file:
        packed = len(gzip.compress(file.read(), 9))
    print(f"Rider {tall:.2f} m high, {half_width * 2:.2f} m wide; {np.count_nonzero(~closed) * CELL * CELL:.0f} m2 open")
    print(f"Wrote {os.path.normpath(OUT)}, {os.path.getsize(OUT)} bytes, {packed} with gzip")


if __name__ == "__main__":
    main()
