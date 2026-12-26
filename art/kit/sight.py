"""Which faces can be seen from anywhere on or around the island, and how sharp each of them has to be."""

import math

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from kit.soup import merged, pieces
from land.layout import PLACES, ROAD_HALF, ROAD_LINE, height, placed

# A face is open when a ray from it goes this many metres without touching anything.
FREE = 1.5
# How many metres of room a ray stands for when the two sides of an open sheet are compared: at most ROOM if it hits
# something, SKY if it does not. The hollow inside of the island is wide too, so from there only sky counts.
ROOM, SKY = 10.0, 40.0
RAYS = 40
# How much texture a face deserves. A sign reaches SIGN_REACH metres from its middle, a building WALLS times its radius.
SHARP, USUAL, LEAST = 1.0, 0.6, 0.3
SIGN_REACH, WALLS = 1.3, 1.35
# What stands this near the edge of the road, in metres, and not higher above the ground than ROADSIDE_TOP is passed closely.
BESIDE_ROAD, ROADSIDE_TOP = 1.5, 3.5
# Below this the rock is only seen from far away.
DEEP_ROCK = -5.0


def _directions():
    """Even all round. Those that lead up and out come first: they mostly find the way free."""
    k = np.arange(RAYS) + 0.5
    z, a = 1 - 2 * k / RAYS, k * math.pi * (1 + math.sqrt(5))
    r = np.sqrt(1 - z * z)
    rows = np.stack([r * np.cos(a), r * np.sin(a), z], axis=1)
    return rows[np.argsort(-rows[:, 2] - 0.5 * r, kind="stable")]


_AIMS = _directions()
_AIM_VECTORS = [Vector(row) for row in _AIMS]
# Not quite straight up, so that it does not run along the edges of upright things.
_UP = Vector((0.031, 0.017, 1)).normalized()


def shells(soup):
    """Per triangle 1 or -1 if it belongs to a closed shape, by whether it faces out of it, and 0 on an open sheet."""
    label = pieces(soup)[soup.tris[:, 0]] if len(soup.tris) else np.zeros(0, int)
    edges = np.sort(soup.tris[:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2), axis=1)
    _, back, uses = np.unique(edges, axis=0, return_inverse=True, return_counts=True)
    loose = (uses[back.ravel()] % 2 == 1).reshape(-1, 3).any(axis=1)
    count = len(soup.verts)
    is_open = np.bincount(label[loose], minlength=count) > 0
    corners = soup.verts[soup.tris].astype(np.float64)
    # Around a point of the shape itself, or small shapes far from the origin drown in rounding.
    corners -= soup.verts[label][:, None]
    volume = np.einsum("ij,ij->i", corners[:, 0], np.cross(corners[:, 1], corners[:, 2]))
    side = np.sign(np.bincount(label, volume, minlength=count))
    return np.where(is_open[label], 0, side[label]).astype(int)


class Walls:
    """Everything that can hide a face. Plants have gaps, so they do not belong in it."""

    def __init__(self, solids, grounds=()):
        solid, ground = merged(solids), merged(list(grounds))
        # The island is hollow between its ground and its rock, so what lies below the ground is inside something too.
        self.sides = np.concatenate([shells(solid), np.ones(len(ground.tris), int)]).tolist()
        both = merged([solid, ground])
        self.tree = BVHTree.FromPolygons(both.verts.tolist(), both.tris.tolist())

    def hold(self, point):
        """Whether a point lies inside a closed shape or below the ground."""
        depth, at, last = 0, point, -1
        for _ in range(1000):
            spot, normal, index, _ = self.tree.ray_cast(at, _UP)
            if spot is None:
                return depth > 0
            # Rounding can leave the next start just below the face that was passed.
            if index != last:
                depth += self.sides[index] if normal.dot(_UP) > 0 else -self.sides[index]
            at, last = spot + _UP * 1e-3, index
        raise ValueError(f"No end above {tuple(point)}")

    def leave_free(self, start, aim):
        """Whether a ray gets away from here, and not only along the inside of something."""
        spot, _, _, far = self.tree.ray_cast(start, aim)
        return spot is None or (far >= FREE and not self.hold(start + aim * FREE))


def open_faces(soup, walls):
    """Which triangles can be seen from somewhere, and the side they show: -1 for the one they do not face.

    A closed shape shows its outside, also when it was modelled inside out. An open sheet has one texture for both sides, so it
    gets the light of the side with more room in front."""
    seen, side = np.zeros(len(soup.tris), bool), np.ones(len(soup.tris))
    facing, shell = soup.facing(), shells(soup).tolist()
    slants = facing @ _AIMS.T

    def rays(row, normal, slant, way):
        aims = [_AIM_VECTORS[k] for k in np.flatnonzero(slant * way > 0.05)]
        for point in row:
            start = Vector(point) + normal * (0.002 * way)
            yield from ((start + aim * 0.004, aim) for aim in aims)

    def room(row, normal, slant, way):
        total = 0.0
        for point in row:
            most = 0 if walls.hold(Vector(point) + normal * (0.002 * way)) else ROOM
            for ray in rays([point], normal, slant, way):
                far = walls.tree.ray_cast(*ray)[3]
                total += SKY if far is None else min(far, most)
        return total

    for i, row in enumerate(samples_on(soup)):
        normal, ways = Vector(facing[i]), [shell[i]]
        if not shell[i]:
            ways = sorted((1, -1), key=lambda way: -room(row[:4], normal, slants[i], way))
        for way in ways:
            if any(walls.leave_free(*ray) for ray in rays(row, normal, slants[i], way)):
                seen[i], side[i] = True, way
                break
    return _with_neighbours(soup, facing, seen, side)


def _with_neighbours(soup, facing, seen, side):
    """Also keeps triangles that share an edge with an open one and lean the same way: thin ones are easily missed."""
    edges = np.sort(soup.tris[:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2), axis=1)
    owner = np.repeat(np.arange(len(soup.tris)), 3)
    order = np.lexsort(edges.T)
    same = (edges[order][1:] == edges[order][:-1]).all(axis=1)
    a, b = owner[order][:-1][same], owner[order][1:][same]
    a, b = np.concatenate([a, b]), np.concatenate([b, a])
    near = seen[a] & ~seen[b] & ((facing[a] * facing[b]).sum(axis=1) > 0.5)
    seen, side = seen.copy(), side.copy()
    seen[b[near]], side[b[near]] = True, side[a[near]]
    return seen, side


def open_points(points, walls):
    """Which of these points of plants can be seen from above or from the side."""
    aims = [aim for aim in _AIM_VECTORS if aim.z > 0]
    return np.array([any(walls.leave_free(Vector(point), aim) for aim in aims) for point in points], bool)


def _off_road(spots):
    """Metres to the road's centre line."""
    line = np.array(ROAD_LINE)
    starts, ways = line[:-1], np.diff(line, axis=0)
    nearest = np.full(len(spots), np.inf)
    for start, way in zip(starts, ways):
        t = np.clip((spots - start) @ way / (way @ way), 0, 1)
        nearest = np.minimum(nearest, np.linalg.norm(spots - start - t[:, None] * way, axis=1))
    return nearest


def shares(centres, facing):
    """How much texture each face deserves, by where it is: fronts, signs and what stands beside the road most, undersides,
    the backs of roofs and deep rock least."""
    if not len(centres):
        return np.zeros(0)
    flat = centres[:, :2]
    share = np.full(len(centres), USUAL)
    beside = _off_road(flat) < ROAD_HALF + BESIDE_ROAD
    ground = np.array([height(*spot) for spot in flat[beside].tolist()])
    share[np.flatnonzero(beside)[centres[beside, 2] < ground + ROADSIDE_TOP]] = SHARP
    for name, place in PLACES.items():
        # Flat things and the arch over the road have no front.
        if "radius" not in place or place["height"] < 2:
            continue
        ahead = np.array((math.sin(place["turn"]), -math.cos(place["turn"])))
        near = np.linalg.norm(flat - place["at"], axis=1) < WALLS * place["radius"]
        toward = facing[:, :2] @ ahead
        share[near & (toward > 0.5)] = SHARP
        high = centres[:, 2] > placed(name).z + 2
        share[near & high & (facing[:, 2] > 0.3) & (toward < -0.2)] = LEAST
        if "sign" in place:
            sign = np.linalg.norm(centres - np.array(placed(name, *place["sign"])), axis=1) < SIGN_REACH
            share[sign & (toward > 0)] = SHARP
    share[facing[:, 2] < -0.7] = LEAST
    share[centres[:, 2] < DEEP_ROCK] = LEAST
    return share


def samples_on(soup):
    """Points on each triangle: its middle, near its corners, and more on big ones, so a gap in front is not missed."""
    corners = soup.verts[soup.tris]
    area = np.linalg.norm(np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0]), axis=1) / 2
    k = np.arange(1, 600)
    u, v = np.sqrt(k * 0.7548776662 % 1), k * 0.5698402910 % 1
    spread = np.stack([1 - u, u * (1 - v), u * v], axis=1)
    spread = np.concatenate([[(1 / 3,) * 3, (0.9, 0.05, 0.05), (0.05, 0.9, 0.05), (0.05, 0.05, 0.9)], spread])
    counts = np.clip(4 + area * 400, 4, len(spread)).astype(int)
    return [spread[:count] @ triangle for count, triangle in zip(counts, corners)]
