"""Which faces the browser's cameras can see, and how close they get to them."""

import math

import numpy as np
from mathutils import Vector

# The cafe corner: this far round from the front and up, in degrees, and this many metres away.
ARC, RISES, REACH = (-52, -26, 0, 26, 52), (4, 32), 15
SAME_SIDE = math.radians(5)
# The browser's camera leans this far to each side with the pointer (LEAN in src/scene/camera.ts, there from edge to edge).
LEAN_ROUND, LEAN_UP = math.radians(3), math.radians(1.5)
# Places on each glide from which the island is looked at, ends left out.
GLIDE_STOPS = 2
# Metres between two of them.
APART = 4.0
# What counts as in the picture, as tangents: wide windows and the lean see a little past the still's frame.
FRAME = (0.65, 0.4)
# In portrait: the shape of the widest upright window, and how far the lean sees past the frame.
UPRIGHT, PAST = 0.8, 0.05
# Faces this near, in metres, get the full share of texture; faces only seen from afar get the least.
NEAR, LEAST = 20.0, 0.2


def glide_stops(paths, views):
    """The places on the glides, given as in `layout.glide_paths(GLIDE_STOPS + 1)`, without those close to a view or to another
    stop: they show no face that is not seen from there."""
    resting = [Vector(camera["position"]) for view in views.values() for camera in (view, view["portrait"])]
    stops = []
    for place in (place for _, places, _ in paths for place in places[1:-1]):
        if all((place - other).length > APART for other in resting + stops):
            stops.append(place)
    return stops


class CornerCameras:
    """Any place on an arc in front of the cafe, then `afar`, the island's cameras. The first spot is the still camera."""

    def __init__(self, views, afar):
        self.main = views["still"]
        self.focus, self.fstop = (0.5, -1.2, 1.0), 2.0
        self.spots = [Vector(self.main[0])]
        for degrees in ARC:
            for rise in RISES:
                a, b = math.radians(degrees), math.radians(rise)
                out = Vector((math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b)))
                self.spots.append(Vector((0, 0, 1.2)) + out * REACH)
        self.spots += [Vector(place) for name, (place, _, _) in views.items() if name != "still"]
        self.near = len(self.spots)
        # From the cafe, most of the island's cameras stand in nearly the same direction and show the same faces.
        sides = []
        for spot in afar:
            side = (spot - Vector((0, 0, 1.2))).normalized()
            if all(side.angle(other) > SAME_SIDE for other in sides):
                sides.append(side)
                self.spots.append(spot)

    def order(self, centres):
        return None

    def shares(self, centres, seen):
        """How much texture each face deserves."""
        return np.where(seen == 0, 1.0, np.where(seen < self.near, 0.45, LEAST))


class IslandCameras:
    """The seven views of the layout with their lean, for usual windows and in portrait, and stops on the glides between them."""

    def __init__(self, views, stops, main):
        view = views[main]
        ahead = (Vector(view["target"]) - Vector(view["position"])).normalized()
        self.main = (view["position"], view["target"], view["lens"])
        self.focus, self.fstop = Vector(view["position"]) + ahead * view["focus"], view["fstop"]
        self.spots, self.frames = [Vector(view["position"])], [(self._axes(view), FRAME)]
        for view in views.values():
            for camera, frame in ((view, FRAME), (view["portrait"], self._upright(view["portrait"]))):
                for spot in self._leaning(camera):
                    self.spots.append(spot)
                    self.frames.append((self._axes(camera), frame))
        self.spots += stops
        self.frames += [None] * len(stops)

    @staticmethod
    def _upright(camera):
        tall = 18 / camera["lens"]
        return tall * UPRIGHT + PAST, tall + PAST

    @staticmethod
    def _leaning(view):
        target = Vector(view["target"])
        gap = Vector(view["position"]) - target
        far, turn, rise = gap.length, math.atan2(gap.y, gap.x), math.asin(gap.z / gap.length)
        for a, b in ((0, 0), (-1, -1), (-1, 1), (1, -1), (1, 1)):
            t, r = turn + a * LEAN_ROUND, rise + b * LEAN_UP
            yield target + Vector((math.cos(t) * math.cos(r), math.sin(t) * math.cos(r), math.sin(r))) * far

    @staticmethod
    def _axes(view):
        ahead = (Vector(view["target"]) - Vector(view["position"])).normalized()
        right = ahead.cross(Vector((0, 0, 1))).normalized()
        return np.array([right, right.cross(ahead), ahead])

    def _distances(self, centres):
        """Per face and spot: metres to the face, and whether a resting camera has it in its picture."""
        gaps = centres[:, None] - np.array(self.spots)[None]
        shown = np.zeros(gaps.shape[:2], bool)
        for k, frame in enumerate(self.frames):
            if frame is not None:
                axes, (wide, tall) = frame
                across, up, deep = np.moveaxis(gaps[:, k] @ axes.T, -1, 0)
                shown[:, k] = (deep > 0.5) & (abs(across) < wide * deep) & (abs(up) < tall * deep)
        return np.linalg.norm(gaps, axis=2), shown

    def order(self, centres):
        """The nearest camera that rests with the face in its picture comes first, stops on a glide last."""
        far, shown = self._distances(centres)
        return np.argsort(np.where(shown, far, far + 1e4), axis=1).tolist()

    def shares(self, centres, seen):
        far, shown = self._distances(centres)
        rows = np.arange(len(centres))
        return np.where(shown[rows, seen], np.clip(NEAR / far[rows, seen], LEAST, 1.0), LEAST)


def first_view(points, facing, wall, spots, order=None):
    """Per row of sample points: the first eye with a free line of sight (-1 if none) and the side it looks at.

    `order` holds, per row, the eyes in the order to try them."""
    seen, side = np.full(len(points), -1), np.ones(len(points))

    def look(row, normal, front, turns):
        for k in turns:
            eye = spots[k]
            for point in row:
                point = Vector(point)
                aim = (eye - point).normalized()
                if (normal.dot(aim) >= 0) != front:
                    continue
                start = point + (normal * 0.002 + aim * 0.004 if front else aim * 0.0008)
                if wall.ray_cast(start, aim)[0] is None:
                    return k
        return -1

    for i, (row, normal) in enumerate(zip(points, facing)):
        normal = Vector(normal)
        turns = range(len(spots)) if order is None else order[i]
        seen[i] = look(row, normal, True, turns)
        if seen[i] < 0:
            # Only open sheets, such as the walls of the room, show their back. Samples near a corner could peep past
            # the edge of a closed shape, so they do not count here.
            seen[i] = look([row[0], *row[4:]], normal, False, turns)
            side[i] = -1 if seen[i] >= 0 else 1
    return seen, side


def with_neighbours(soup, seen, side, spots):
    """Also keeps triangles that share an edge with a seen one and face the same eye: thin ones are easily missed."""
    edges = np.sort(soup.tris[:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2), axis=1)
    owner = np.repeat(np.arange(len(soup.tris)), 3)
    order = np.lexsort(edges.T)
    same = (edges[order][1:] == edges[order][:-1]).all(axis=1)
    a, b = owner[order][:-1][same], owner[order][1:][same]
    a, b = np.concatenate([a, b]), np.concatenate([b, a])
    a, b = a[(seen[a] >= 0) & (seen[b] < 0)], b[(seen[a] >= 0) & (seen[b] < 0)]
    toward = ((np.array(spots)[seen[a]] - soup.centres()[b]) * soup.facing()[b]).sum(axis=1) * side[a]
    a, b = a[toward > 0], b[toward > 0]
    seen, side = seen.copy(), side.copy()
    seen[b], side[b] = seen[a], side[a]
    return seen, side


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
