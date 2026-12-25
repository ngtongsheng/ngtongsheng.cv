"""Where everything on the island stands: the one place that holds numbers more than one model needs.

Usage: node art/run-blender.mjs art/land/layout.py     # checks the layout, then writes public/scene/land/layout.json

Frame of the cafe corner: 1 unit is 1 metre, x is east, y is north, z is up. `turn` is the spin around z in radians; at 0
a thing faces south, toward the cameras. layout.json holds the same in browser axes (x, up, minus y); `turn` is then the
spin around the up axis, with the same sign.
"""

import bisect
import functools
import itertools
import json
import math
import os
import sys

from mathutils import Matrix, Vector, noise

if __name__ == "__main__":
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from kit.shaping import curve_through, mix, smoothstep

OUT = os.path.join(os.path.dirname(__file__), "..", "..", "public", "scene", "land", "layout.json")

# --- Road -------------------------------------------------------------------------------------------------------------

ROAD_HALF = 1.55
# (x, y, level), once around. Without a level the road lies on the ground as it is: that stretch is the cafe corner's
# and does not move. The others press the ground around them to their level.
ROAD = [
    (-7, -5.2, None), (-14, -5.4, None), (-15, -14, 0.0), (-9, -26, 0.0), (4, -31, -0.05), (15.5, -29.5, 0.0),
    (21, -22, 0.1), (26.3, -15, 0.65), (27.2, -8.5, 1.15), (24.3, -1.5, 1.25), (19.6, 5.0, 0.95), (14.6, 9.0, 0.6),
    (10.4, 9.0, 0.3), (8.3, 4.6, None), (6.9, 0.6, None), (3.4, -2.5, None), (-1.6, -4.3, None),
]  # fmt: skip
_JOINT = (8.3, 4.6)
# The far leg used to come from here. The curve still leaves the joint as if it did, so the corner's stretch keeps its line.
_BEFORE_JOINT = Vector((6.6, 8.6, 0))
_STEPS = 10
# Sandy yard in front of the cafe: (x, y, radius).
YARD = [(-2.2, -1.5, 1.5), (-0.4, -2.0, 1.5), (0.6, -1.2, 1.2), (-3.8, -1.6, 1.1)]
# Trodden sand between the shops' doors and the road, the same way.
FORECOURTS = [
    (-1.5, -26.8, 1.2), (-1.1, -28.0, 1.3), (2.7, -27.4, 1.1), (4.9, -28.1, 1.3), (6.9, -28.2, 1.4), (8.5, -27.8, 1.2),
    (14.2, -26.2, 1.9), (14.4, -27.8, 1.7),
]  # fmt: skip


def _road():
    """The closed centre line as (point, firmness, level). Firmness 0 leaves the ground alone, 1 presses it flat."""
    count = len(ROAD)
    spots = [Vector((x, y, 0)) for x, y, _ in ROAD]
    joint = next(i for i, spot in enumerate(ROAD) if spot[:2] == _JOINT)
    line = []
    for i in range(count):
        four = [spots[(i + k) % count].copy() for k in (-1, 0, 1, 2)]
        if i == joint:
            four[0] = _BEFORE_JOINT
        if (i + 1) % count == joint:
            four[3] = four[1] + spots[(joint + 1) % count] - _BEFORE_JOINT
        # curve_through makes its own end points, so ask for three stretches and keep the middle one.
        stretch = curve_through(four, _STEPS)[_STEPS : 2 * _STEPS]
        levels = [ROAD[(i + k) % count][2] for k in (0, 1)]
        for k, point in enumerate(stretch):
            t = k / _STEPS
            firm = mix((levels[0] is not None,), (levels[1] is not None,), t)[0]
            level = (levels[0] or 0.0) + ((levels[1] or 0.0) - (levels[0] or 0.0)) * smoothstep(-0.15, 1.15, t)
            line.append((Vector((point.x, point.y)), firm, level))
    return line


_ROAD = _road()
_CENTRE = [point for point, _, _ in _ROAD]
ROAD_LINE = [*_CENTRE, _CENTRE[0]]


@functools.lru_cache(maxsize=200_000)
def _on_loop(x, y):
    """The same for the island's road, which nearly every question about a place on the ground needs."""
    return _on_line_of(x, y, ROAD_LINE)


def _on_road(x, y, line):
    """Signed distance from the line, the stretch it falls on, and how far along that stretch."""
    return _on_loop(x, y) if line is ROAD_LINE else _on_line_of(x, y, line)


def _on_line_of(x, y, line):
    here = Vector((x, y))
    best = (1e9, 1, 0, 0.0)
    for i, (a, b) in enumerate(zip(line, line[1:])):
        along = b - a
        t = min(1, max(0, (here - a).dot(along) / along.length_squared))
        gap = here - (a + along * t)
        best = min(best, (gap.length, 1 if along.cross(gap) > 0 else -1, i, t))
    return best[0] * best[1], best[2], best[3]


def road_offset(x, y, line=ROAD_LINE):
    """Signed distance from the road's centre line."""
    return _on_road(x, y, line)[0]


def _sand(x, y, offset):
    road = 1 - smoothstep(ROAD_HALF - 0.35, ROAD_HALF + 0.35, abs(offset))
    yard = max(1 - smoothstep(r - 0.35, r + 0.35, math.hypot(x - cx, y - cy)) for cx, cy, r in (*YARD, *FORECOURTS))
    return max(road, yard)


def sandiness(x, y, line=ROAD_LINE):
    return _sand(x, y, road_offset(x, y, line))


# --- Rim --------------------------------------------------------------------------------------------------------------

CENTRE = (8.0, -11.0)
# The edge, once around. From (-13.1, 1.4) to (4.5, 10.4) it is the cafe corner's old edge, so its horizon stays.
RIM = [
    (-16.8, -3.4), (-18.8, -11), (-17.4, -20), (-13, -28.2), (-6, -34), (3, -36.6), (12, -36), (20, -33.6),
    (26.6, -31.6), (31.4, -26.6), (33.2, -19.5), (34.6, -12), (35.6, -5), (35.4, 1.6), (32.4, 6.8), (28, 10.2),
    (22, 12.4), (15.5, 13), (9.5, 12), (4.5, 10.4), (0.2, 10.3), (-4.6, 9.6), (-8.4, 7.6), (-11.4, 4.6), (-13.1, 1.4),
]  # fmt: skip


def _rim_table():
    closed = [Vector((*p, 0)) for p in [RIM[-1], *RIM, *RIM[:2]]]
    edge = curve_through(closed, 12)[12:-12]
    return sorted((math.atan2(p.y - CENTRE[1], p.x - CENTRE[0]), math.dist(p.xy, CENTRE)) for p in edge)


_EDGE = _rim_table()


def rim_radius(angle):
    """How far the edge is from CENTRE in this direction."""
    angle = math.atan2(math.sin(angle), math.cos(angle))
    k = bisect.bisect(_EDGE, (angle, 0.0)) % len(_EDGE)
    (a, near), (b, far) = _EDGE[k - 1], _EDGE[k]
    return near + (far - near) * (((angle - a) % math.tau) / (((b - a) % math.tau) or 1))


def inland(x, y):
    """Metres to the edge along the line from CENTRE; negative beyond it."""
    dx, dy = x - CENTRE[0], y - CENTRE[1]
    return rim_radius(math.atan2(dy, dx)) - math.hypot(dx, dy)


# --- Ground -----------------------------------------------------------------------------------------------------------

HILL = {"at": (14.5, -3.5), "height": 2.8, "top": 1.6, "foot": 6.6}
# Steps of the highland: (x, y, radius, height).
TERRACES = [
    (26.0, 7.2, 3.6, 2.9), (28.4, 4.2, 2.4, 3.6), (30.6, 0.6, 2.8, 3.6), (33.4, 1.6, 2.4, 3.6), (31.2, -3.4, 2.9, 4.4),
]  # fmt: skip
WATER = -0.18
POND = {"at": (25.5, -26.5), "radius": 4.0, "depth": 0.8}
# Water runs from `start` to `lip` and falls there. `level` is its surface.
FALLS = {
    "pond": {"start": (25.5, -26.5), "lip": (27.0, -31.3), "half": 0.8, "level": WATER},
    "highland": {"start": (30.4, 0.9), "lip": (35.3, 2.0), "half": 0.55, "level": 3.5},
}


def _channel(x, y, start, lip):
    here, a, b = Vector((x, y)), Vector(start), Vector(lip)
    along = b - a
    t = max(0, (here - a).dot(along) / along.length_squared)
    return (here - (a + along * t)).length


def height(x, y):
    """Height of the ground. Water beds are cut in; the water itself lies at WATER and at the levels in FALLS."""
    ground, lip = before_rim(x, y), 0.84 - inland(x, y)
    if lip > 0:
        ground -= 33 * (lip / 12) ** 1.6
    return ground


def before_rim(x, y):
    """Height of the ground as if it did not bend down at the edge of the island."""
    offset, i, t = _on_road(x, y, ROAD_LINE)
    rolling = noise.noise(Vector((x * 0.16, y * 0.16, 3.1))) * 0.35 + noise.noise(Vector((x * 0.5, y * 0.5, 7))) * 0.08
    calm = min(1.0, math.hypot(x + 1.4, y - 1.0) / 9) ** 1.5
    knoll = 0.75 * math.exp(-(((x + 7.2) / 2.9) ** 2 + ((y - 4.2) / 2.9) ** 2))
    back = 0.55 * smoothstep(5.0, 9.5, y)
    sand = _sand(x, y, offset)
    ground = (rolling * calm + knoll + back) * (1 - 0.75 * sand) - 0.05 * sand

    ground += HILL["height"] * (1 - smoothstep(HILL["top"], HILL["foot"], math.dist((x, y), HILL["at"])))
    upland = 1.2 * (1 - smoothstep(6, 13, math.dist((x, y), (29, 1))))
    steps = [tall * (1 - smoothstep(r, r + 0.8, math.hypot(x - cx, y - cy))) for cx, cy, r, tall in TERRACES]
    ground += max(upland, *steps)

    (_, firm, level), (_, next_firm, next_level) = _ROAD[i], _ROAD[(i + 1) % len(_ROAD)]
    pressed = (firm + (next_firm - firm) * t) * (1 - smoothstep(ROAD_HALF + 0.2, ROAD_HALF + 2.4, abs(offset)))
    ground += (level + (next_level - level) * t - 0.05 * sand - ground) * pressed

    basin = 1 - smoothstep(POND["radius"] - 1.0, POND["radius"] + 0.3, math.dist((x, y), POND["at"]))
    ground += (WATER - POND["depth"] - ground) * basin
    for fall in FALLS.values():
        cut = 1 - smoothstep(fall["half"] - 0.2, fall["half"] + 0.5, _channel(x, y, fall["start"], fall["lip"]))
        ground += min(0.0, fall["level"] - 0.3 - ground) * cut
    return ground


# --- Places -----------------------------------------------------------------------------------------------------------


def _on_line(near):
    """The point of the road's centre closest to `near`, and the turn of something that looks along it, to the south."""
    offset, i, t = _on_road(*near, ROAD_LINE)
    a, b = ROAD_LINE[i], ROAD_LINE[i + 1]
    spot, along = a + (b - a) * t, (b - a).normalized()
    along = along if along.y < 0 else -along
    return (round(spot.x, 3), round(spot.y, 3)), math.atan2(along.x, -along.y)


_ARCH_AT, _ARCH_TURN = _on_line((-14.2, -17))

# `radius` is the footprint the road and the plants keep clear, `height` the top above the ground. `door` and `sign` are
# points in the place's own frame that a camera must see. `clear` is the half width that no street lamp may stand in
# front of, for a place whose things reach beyond its footprint.
PLACES = {
    "cafe": {"at": (-1.5, 2.1), "turn": -0.3, "radius": 3.2, "height": 6.4, "door": (0, -1.9, 1), "sign": (0, -2.3, 3.2)},
    "great-tree": {"at": HILL["at"], "turn": -0.22, "radius": 1.9, "height": 10.2, "crown": 4.9, "door": (0, -1.5, 1.0)},
    "windmill": {"at": (31.2, -3.4), "turn": -0.26, "radius": 1.7, "height": 8.4},
    "observatory": {"at": (26.0, 7.2), "turn": -0.17, "radius": 2.8, "height": 5.4, "door": (0, -2.6, 1)},
    "mast": {"at": (28.6, 4.3), "turn": -0.2, "radius": 0.9, "height": 6.6},
    "bookshop": {"at": (-2.4, -24.6), "turn": 0.18, "radius": 2.4, "clear": 4.6, "height": 6.8, "door": (0.75, -1.7, 1), "sign": (2.9, -0.9, 1.4)},
    "record-shop": {"at": (6.6, -25.6), "turn": -0.06, "radius": 2.9, "clear": 4.4, "height": 5.9, "door": (1.65, -1.8, 1), "sign": (-0.4, -0.6, 4.6)},
    "workshop": {"at": (14.2, -22.8), "turn": 0.08, "radius": 3.2, "clear": 4.4, "behind": 2.0, "height": 6.3, "door": (0, -2.1, 1.2), "sign": (-1.2, -0.6, 5.2)},
    "vending-machine": {"at": (2.6, -25.9), "turn": 0.0, "radius": 0.8, "height": 2.4},
    "cabin": {"at": (-9.4, -11.4), "turn": 0.25, "radius": 2.3, "height": 4.4},
    "tent": {"at": (-10.6, -15.0), "turn": 0.35, "radius": 1.9, "height": 2.4},
    "camp-fire": {"at": (-7.4, -15.6), "turn": 0.0, "radius": 0.8, "height": 1.0},
    "greenhouse": {"at": (21.4, -12.4), "turn": -0.2, "radius": 2.8, "height": 3.0},
    "vegetable-beds": {"at": (18.0, -16.8), "turn": -0.1, "radius": 2.2, "height": 0.4},
    "scarecrow": {"at": (17.4, -13.8), "turn": -0.05, "radius": 0.9, "height": 3.3},
    "beehives": {"at": (15.6, -13.0), "turn": 0.0, "radius": 1.2, "height": 1.5},
    "laundry": {"at": (11.6, -13.4), "turn": 0.1, "radius": 2.4, "height": 3.0},
    "pond": {"at": POND["at"], "turn": 0.0, "radius": POND["radius"], "height": 0.0},
    "dock": {"at": (23.2, -24.6), "turn": 0.75, "radius": 1.0, "height": 2.4},
    "boat": {"at": (27.4, -25.3), "turn": 0.7, "radius": 1.2, "height": 0.8},
    "easel": {"at": (21.1, -28.0), "turn": 0.45, "radius": 0.9, "height": 2.2},
    "hammock": {"at": (2.5, -18.5), "turn": 0.5, "radius": 3.2, "height": 4.2},
    "picnic": {"at": (1.9, -12.8), "turn": 0.3, "radius": 1.9, "height": 0.8},
    "reading-nook": {"at": (10.6, -18.8), "turn": -0.1, "radius": 2.0, "height": 3.1},
    "cassette": {"at": (7.3, -11.8), "turn": 0.0, "radius": 1.9, "height": 3.0},
    "headphone-arch": {"at": _ARCH_AT, "turn": _ARCH_TURN, "span": 2.95, "height": 6.6},
}  # fmt: skip


def placed(name, x=0.0, y=0.0, z=0.0):
    """A point of a place's own frame, on the island. The place stands on the ground, or on the water if it floats."""
    place = PLACES[name]
    ground = WATER if name in ("pond", "boat", "dock") else height(*place["at"])
    return Matrix.Translation((*place["at"], ground)) @ Matrix.Rotation(place["turn"], 4, "Z") @ Vector((x, y, z))


def frame(name):
    """The place's own frame on the island, for what is built around its origin."""
    return Matrix.Translation(placed(name)) @ Matrix.Rotation(PLACES[name]["turn"], 4, "Z")


def rise(name, x, y):
    """How far the ground at a point of the place's frame lies above the frame's origin."""
    spot = placed(name, x, y)
    return height(spot.x, spot.y) - placed(name).z


# Who sits where: (place, x, y, z in the place's frame, turn against the place, who, pose).
SEATS = {
    "cafe-guest": ("cafe", -3.55, -3.45, 0.47, 1.45, "person", "sit"),
    "cafe-table-cat": ("cafe", 2.08, -3.0, 0.78, 0.55, "cat", "nap"),
    "cafe-keeper": ("cafe", 0.9, -2.15, 0.1, 0.1, "person", "stand"),
    "cafe-roof-cat": ("cafe", -1.15, -1.1, 3.6, 0.6, "cat", "nap"),
    "speaker-cat": ("record-shop", -3.1, -0.9, 2.25, 0.2, "cat", "sit"),
    "book-stack-cat": ("bookshop", 2.9, -0.7, 2.35, -0.5, "cat", "nap"),
    "bench-reader": ("bookshop", -2.9, -1.3, 0.37, 0.0, "person", "sit"),
    "vending-cat": ("vending-machine", -0.55, -0.95, 0.04, -0.5, "cat", "sit"),
    "hammock-cat": ("hammock", 0.0, 0.0, 1.2, 1.57, "cat", "nap"),
    # On a stool: 0.46 above the ground it stands on, like the camper.
    "hammock-friend": ("hammock", -1.5, -1.7, 0.46, 0.9, "person", "sit"),
    "picnic-cat": ("picnic", -0.75, 0.45, 0.08, 1.0, "cat", "sit"),
    "nook-cat": ("reading-nook", 0.0, -0.12, 0.85, 0.0, "cat", "nap"),
    "camp-cat": ("camp-fire", 0.6, -1.25, 0.05, -1.1, "cat", "sit"),
    "camper": ("camp-fire", -1.1, -0.9, 0.55, 0.7, "person", "sit"),
    # On the lid of a barrel that stands where the ground falls away.
    "observatory-cat": ("observatory", -1.35, -2.61, 0.055, -0.3, "cat", "sit"),
    "fishing-cat": ("dock", 0.07, -3.2, 0.4, 0.0, "cat", "sit"),
    # Beside the canvas, looking at its painted side.
    "painter": ("easel", -1.05, -0.45, -0.06, 2.1, "person", "stand"),
    "scarecrow-cat": ("scarecrow", 1.1, -0.6, 0.0, -0.8, "cat", "sit"),
    "gardener": ("vegetable-beds", 2.7, 0.2, 0.0, -0.9, "person", "stand"),
    "swing-cat": ("great-tree", -2.8, -1.2, 1.5, 0.0, "cat", "sit"),
}  # fmt: skip
SHEEP = [(-5.9, -32.6), (27.9, -19.0), (14.4, -7.4), (-1.4, -9.8), (-6.4, -19.8), (29.9, -15.6)]

# Smoke leaves the chimneys here, in the place's frame.
SMOKE = {
    "cafe": ("cafe", 1.35, 0.35, 5.62),
    "bookshop": ("bookshop", -0.9, 0.85, 7.0),
    "cabin": ("cabin", -1.2, 1.1, 4.66),
    "camp-fire": ("camp-fire", 0, 0, 0.9),
}

# --- Cameras ----------------------------------------------------------------------------------------------------------

LENS = 41.5
# A page as (wide, high, top of the chat): the usual window, and a phone held upright. Browsers show the portrait cameras on
# windows that are higher than wide.
PAGE, PORTRAIT_PAGE = (1920, 1080, 820), (400, 850, 610)
# How the usual cameras look on a phone: the browser cuts off the sides and holds this lens. In portrait a lens is for a
# picture 36 mm high.
PORTRAIT_LENS = 49.8


def _sharp(position, focus):
    return (Vector(focus) - Vector(position)).length


def _view(position, target, focus, fstop=2.0, subject=None, portrait=None):
    """`portrait` is (position, target, lens) for an upright phone, where the usual camera does not do."""
    at, aim, lens = portrait or (position, target, PORTRAIT_LENS)
    return {
        "position": position, "target": target, "lens": LENS, "focus": _sharp(position, focus), "fstop": fstop, "subject": subject,
        "portrait": {"position": at, "target": aim, "lens": lens, "focus": _sharp(at, focus), "fstop": fstop, "subject": subject},
    }  # fmt: skip


VIEWS = {
    # Steeper in portrait, so that the island fills more of the page.
    "wide": _view((8, -90, 36), (8, -11, -2.0), (4, -4, 2), 8, portrait=((8.4, -74.5, 60.5), (8.0, -24.0, 0.0), 25.6)),
    # The approved still of the cafe corner. It does not move. In portrait: from above the shops, with lamp, rider and tree.
    "cafe": _view((2.2, -18.2, 5.3), (0.15, 0.0, 1.88), (0.5, -1.2, 1.0), subject="cafe", portrait=((2.4, -26.5, 11.5), (0.4, 0.0, 2.0), 39.5)),
    "workshop": _view((16.6, -46.0, 5.8), (14.7, -22.8, 2.3), (14.3, -24.9, 1.5), subject="workshop"),
    "record-shop": _view((7.4, -47.0, 5.6), (6.2, -25.6, 2.0), (6.6, -27.5, 1.5), subject="record-shop"),
    "bookshop": _view((3.0, -49.6, 5.8), (-1.6, -24.6, 2.5), (-2.2, -26.4, 1.5), subject="bookshop"),
    "great-tree": _view((5.5, -39.0, 11.5), (12.2, -3.5, 7.2), (14.2, -5, 4.0), subject="great-tree", portrait=((5.5, -39.0, 11.5), (13.9, -3.5, 6.0), 52.0)),
    "pond": _view((22.4, -44.0, 7.6), (25.0, -26, 1.9), (24.6, -27, 0.5), subject="pond", portrait=((22.4, -44.0, 7.6), (24.75, -26.0, 1.5), 30.0)),
}  # fmt: skip


def camera_of(view, portrait=False):
    return VIEWS[view]["portrait"] if portrait else VIEWS[view]


def on_screen(view, point, portrait=False):
    """Where a point lands on a 1920x1080 page, or on a 400x850 one in portrait, and how far away it is."""
    camera, (wide, high, _) = camera_of(view, portrait), PORTRAIT_PAGE if portrait else PAGE
    eye = Vector(camera["position"])
    ahead = (Vector(camera["target"]) - eye).normalized()
    right = ahead.cross(Vector((0, 0, 1))).normalized()
    gap = Vector(point) - eye
    deep = gap.dot(ahead)
    scale = max(wide, high) / 2 / (18 / camera["lens"]) / deep
    return wide / 2 + gap.dot(right) * scale, high / 2 - gap.dot(right.cross(ahead)) * scale, deep


# --- Glides -----------------------------------------------------------------------------------------------------------

# How far a glide first follows the view's straight line up to the wide camera, as a share of that line. The cafe's camera
# stands behind the shops, so it has to be high above them before it turns away.
LEAVES = {"cafe": 0.42, "great-tree": 0.14}
LEAVES_LOW = 0.1


def _glide(start, end, portrait):
    """The camera's way between two views as the four points of a cubic Bezier curve."""
    a, b, wide = (Vector(camera_of(name, portrait)["position"]) for name in (start, end, "wide"))
    if start == "wide":
        return [a, a.lerp(b, 1 / 3), a.lerp(b, 2 / 3), b]
    return [a, a.lerp(wide, LEAVES.get(start, LEAVES_LOW)), b.lerp(wide, LEAVES.get(end, LEAVES_LOW)), b]


# Every pair of views once; the way back is the same curve. While the camera runs along it, what it looks at moves in a straight
# line from the target of the one view to that of the other, with the same share t. Two sets: usual windows and portrait.
GLIDES = {
    portrait: {pair: _glide(*pair, portrait) for pair in itertools.combinations(VIEWS, 2)} for portrait in (False, True)
}


def along_glide(curve, t):
    """The camera's place at share t of a glide."""
    a, b, c, d = curve
    return a * (1 - t) ** 3 + b * (3 * t * (1 - t) ** 2) + c * (3 * t * t * (1 - t)) + d * t**3


def glide_paths(steps=200):
    """Every glide as (name, camera places, what the camera looks at)."""
    paths = []
    for portrait, glides in GLIDES.items():
        for (start, end), curve in glides.items():
            looks = [Vector(camera_of(name, portrait)["target"]) for name in (start, end)]
            shares = [k / steps for k in range(steps + 1)]
            name = f"{start} to {end}{' in portrait' if portrait else ''}"
            paths.append((name, [along_glide(curve, t) for t in shares], [looks[0].lerp(looks[1], t) for t in shares]))
    return paths


# The day sun of the scene goes this way, so a thing shades the ground this far per metre of its height.
_SHADE = (0.82 / 0.6, 0.5 / 0.6)


def in_cafe_picture(at, radius, tall):
    """Whether an upright thing on the ground, or its shadow by day, shows in the approved picture of the cafe."""
    eye, ground = Vector(VIEWS["cafe"]["position"]), height(*at)
    aside = Vector((at[1] - eye.y, eye.x - at[0], 0)).normalized() * radius
    points = []
    for z in (0, 0.25, 0.5, 0.75, 1):
        points += [Vector((*at, ground + tall * z)) + aside * share for share in (-1, -0.5, 0, 0.5, 1)]
        points.append(Vector((at[0] + _SHADE[0] * tall * z, at[1] + _SHADE[1] * tall * z, 0)))
    spots = [on_screen("cafe", point) for point in points]
    return any(deep > 0.1 and 0 < x < 1920 and 0 < y < 1080 for x, y, deep in spots)


# --- Lamps ------------------------------------------------------------------------------------------------------------

LAMP_AWAY = ROAD_HALF + 0.55
# Nearer than this a street lamp burns out the door it stands in front of.
DOOR_AWAY = 5.0
CORNER_LAMP = (3.3, 0.15, 0.5)


def _room_for_lamp(post):
    """Clear of every footprint, off the cafe picture, and not in front of what a camera looks at."""
    if any(math.dist(post, p["at"]) < p.get("radius", p.get("span", 0)) + 0.35 for p in PLACES.values()):
        return False
    if in_cafe_picture(post, 0.6, 3.5):
        return False
    if any(math.dist(post, placed(name, *p["door"]).xy) < DOOR_AWAY for name, p in PLACES.items() if "door" in p):
        return False
    for name, view in VIEWS.items():
        if view["subject"] in (None, "cafe"):
            continue
        place = PLACES[view["subject"]]
        middle, _, far = on_screen(name, (*place["at"], 0))
        across, _, near = on_screen(name, (*post, 0))
        scale = 960 / (18 / view["lens"]) / far
        # A place with things beside it also keeps lamps from just behind its front, where they would cover those.
        if 0 < near < far + place.get("behind", 0) and abs(across - middle) < place.get("clear", place["radius"]) * scale + 40:
            return False
    return True


def _lamps():
    """Street lamps as (x, y, turn): the cafe corner's own, then 17 along the rest of the loop.

    They alternate sides and keep even gaps, unless something is in the way: then the nearest free spot is taken.
    """
    joint = next(i for i, p in enumerate(_CENTRE) if math.dist(p, _JOINT) < 1e-4)
    line = _CENTRE[: joint + 1]
    lengths = [0.0]
    for a, b in zip(line, line[1:]):
        lengths.append(lengths[-1] + (b - a).length)

    def candidates(goal, side):
        for shift in (0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4, 3.0, -3.0, 3.6, -3.6, 4.2, -4.2, 4.8, -4.8, 5.4, -5.4, 6.0, -6.0):
            i = min(max(1, bisect.bisect(lengths, goal + shift)), len(line) - 1)
            along = (line[i] - line[i - 1]).normalized()
            for away in (Vector((-along.y, along.x)) * side, Vector((along.y, -along.x)) * side):
                yield line[i - 1] + along * (goal + shift - lengths[i - 1]) + away * LAMP_AWAY, away

    lamps = [CORNER_LAMP]
    for k in range(17):
        spots = candidates(lengths[-1] * (k + 0.35) / 17.7, 1 if k % 2 else -1)
        post, away = next(
            (post, away)
            for post, away in spots
            if _room_for_lamp(post) and all(math.dist(post, other[:2]) > 4.5 for other in lamps)
        )
        # The arm reaches along the lamp's own -x.
        lamps.append((post.x, post.y, math.atan2(away.y, away.x)))
    return lamps


LAMPS = _lamps()

# --- Checks and export ------------------------------------------------------------------------------------------------

CHAT = (600, PAGE[2], 1320, 1010)
# What the portrait picture of the cafe has to hold besides the cafe, from art/scenes/cafe-corner.py: (x, y, radius, low,
# high). Of the tree it is the half on the cafe's side, from the middle of its trunk.
BY_CAFE = {"lamp": (*CORNER_LAMP[:2], 0.3, 0, 3.5), "rider": (4.35, -2.35, 1.35, 0, 2.4), "tree": (-6.1, 3.9, 0, 0.5, 6.2)}
# A glide may not look closer, nor steeper down, than this: the camera would swing round.
CLOSEST_LOOK, STEEPEST_LOOK = 12.0, 60.0


def _grades():
    spots = [(p, height(p.x, p.y)) for p in ROAD_LINE]
    return [abs(hb - ha) / (b - a).length for (a, ha), (b, hb) in zip(spots, spots[1:])]


def _drums():
    """Everything that stands up as (name, place, radius, top), a little wider and taller than it is."""
    drums = [(n, p["at"], max(p.get("radius", 0), p.get("crown", 0), p.get("span", 0)), p["height"]) for n, p in PLACES.items()]
    drums += [(f"lamp {i}", spot[:2], 0.6, 3.5) for i, spot in enumerate(LAMPS)]
    return [(name, at, radius + 0.3, height(*at) + tall + 0.3) for name, at, radius, tall in drums]


def _hits(path, drums):
    """Everything the camera runs into on its way."""
    found = set()
    for point in path:
        found |= {n for n, at, radius, top in drums if point.z < top and math.dist(point.xy, at) < radius}
        if inland(point.x, point.y) > 0 and point.z < height(point.x, point.y) + 0.3:
            found.add("ground")
    return found


def _check_glides(found):
    drums, paths = _drums(), glide_paths()
    for name, path, looks in paths:
        if hits := _hits(path, drums):
            found.append(f"the glide {name} passes through {', '.join(sorted(hits))}")
        gazes = [look - eye for eye, look in zip(path, looks)]
        closest = min(gaze.length for gaze in gazes)
        steepest = max(math.degrees(math.asin(-gaze.z / gaze.length)) for gaze in gazes)
        if closest < CLOSEST_LOOK or steepest > STEEPEST_LOOK:
            found.append(f"the glide {name} looks {closest:.1f} m far and {steepest:.0f} degrees down")
    print(f"Glides: {len(paths)} checked against {len(drums)} things and the ground")


def problems():
    """What breaks the rules of the layout, in words."""
    found = []
    steepest = max(_grades())
    print(f"Road: {sum((b - a).length for a, b in zip(ROAD_LINE, ROAD_LINE[1:])):.1f} m, steepest {steepest:.1%}")
    if steepest > 0.12:
        found.append(f"the road climbs {steepest:.1%}")
    for name, place in PLACES.items():
        if "radius" not in place:
            continue
        free = abs(road_offset(*place["at"])) - ROAD_HALF - place["radius"]
        if free < 0.5:
            found.append(f"{name} is {free:.2f} from the road")
        if name != "pond" and inland(*place["at"]) < place["radius"]:
            found.append(f"{name} hangs over the edge")
    for i, (x, y, _) in enumerate(LAMPS):
        if inland(x, y) < 0.8:
            found.append(f"lamp {i} hangs over the edge")
        for name, place in PLACES.items():
            if math.dist((x, y), place["at"]) < place.get("radius", 0) + 0.3:
                found.append(f"lamp {i} stands in {name}")
    things = [(n, p["at"], p.get("crown", p.get("radius", 3.5)), p["height"]) for n, p in PLACES.items() if n != "cafe"]
    things += [(f"lamp {i}", spot[:2], 0.6, 3.5) for i, spot in enumerate(LAMPS) if i > 0]
    found += [f"{name} shows in the cafe picture" for name, *thing in things if in_cafe_picture(*thing)]
    _check_glides(found)
    for name, view in VIEWS.items():
        _check_view(name, view, found)
        _check_portrait(name, view["subject"], found)
    return found


def _check_portrait(name, subject, found):
    """The subject is whole, on the page and above the chat."""
    if not subject:
        drums = [(*point, 0, 0, 0) for point in RIM]
    else:
        place = PLACES[subject]
        x, y, ground = placed(subject)
        crown = place.get("crown")
        drums = [(x, y, place["radius"], ground, ground + (0.5 * place["height"] if crown else place["height"]))]
        drums += [(x, y, crown, ground + 0.5 * place["height"], ground + place["height"])] if crown else []
        drums += BY_CAFE.values() if subject == "cafe" else []
    spots = [
        on_screen(name, (x + radius * math.cos(k * math.pi / 4), y + radius * math.sin(k * math.pi / 4), z), portrait=True)
        for x, y, radius, low, high in drums for z in (low, high) for k in range(8)
    ]  # fmt: skip
    (left, right), (top, bottom) = ((min(rows), max(rows)) for rows in list(zip(*spots))[:2])
    wide, _, chat = PORTRAIT_PAGE
    print(f"{name} in portrait: x {left:.0f} to {right:.0f}, y {top:.0f} to {bottom:.0f}")
    if left < 0 or right > wide or top < 0 or bottom > chat:
        found.append(f"{name} does not fit on an upright phone")


def _check_view(name, view, found):
    subject = view["subject"]
    if subject:
        place, at = PLACES[subject], placed(subject)
        if subject == "pond":
            south, north = Vector((0, -place["radius"], 0)), Vector((0, place["radius"], 0))
            tall = on_screen(name, at + south)[1] - on_screen(name, at + north)[1]
        else:
            tall = on_screen(name, at)[1] - on_screen(name, at + Vector((0, 0, place["height"])))[1]
            to_eye = Vector(view["position"]).xy - at.xy
            faces = Vector((math.sin(place["turn"]), -math.cos(place["turn"])))
            print(f"{name}: seen {math.degrees(faces.angle(to_eye)):.0f} degrees off its front")
        print(f"{name}: subject {tall / 1080:.0%} of the height")
        # The cafe's picture is approved as it is.
        if name != "cafe" and not 0.3 <= tall / 1080 <= 0.6:
            found.append(f"{subject} fills {tall / 1080:.0%} of its view")
    points = {f"{n} {part}": placed(n, *p[part]) for n, p in PLACES.items() for part in ("door", "sign") if part in p}
    points |= {n: placed(s[0], *s[1:4]) + Vector((0, 0, 1.0 if s[5] == "person" else 0.4)) for n, s in SEATS.items()}
    for label, point in points.items():
        if (Vector(point) - Vector(view["position"])).dot(Vector(view["target"]) - Vector(view["position"])) <= 0:
            continue
        x, y, _ = on_screen(name, point)
        if CHAT[0] < x < CHAT[2] and CHAT[1] < y < CHAT[3]:
            found.append(f"{name}: the chat covers {label} at {x:.0f}, {y:.0f}")


def for_browser():
    """The layout in browser axes, rounded to a centimetre, turns to a hundredth."""

    def spot(x, y, z):
        return [round(x, 2), round(z, 2), round(-y, 2)]

    def grounded(x, y):
        return spot(x, y, height(x, y))

    def camera(view):
        return {
            "position": spot(*view["position"]),
            "target": spot(*view["target"]),
            "lens": view["lens"],
            "focus": round(view["focus"], 2),
            "fstop": view["fstop"],
        }

    seats = {
        name: {"at": spot(*placed(*seat[:4])), "turn": round(PLACES[seat[0]]["turn"] + seat[4], 2), "who": seat[5], "pose": seat[6]}
        for name, seat in SEATS.items()
    }  # fmt: skip
    seats |= {
        f"sheep-{i + 1}": {"at": grounded(*at), "turn": round(i * 2.1 % math.tau, 2), "who": "sheep", "pose": "stand"}
        for i, at in enumerate(SHEEP)
    }
    return {
        "road": {"half": ROAD_HALF, "line": [grounded(*point) for point in _CENTRE]},
        "rim": [grounded(*point) for point in RIM],
        "water": {
            "level": WATER,
            "pond": {"at": spot(*POND["at"], WATER), "radius": POND["radius"]},
            "falls": {
                name: {"start": spot(*fall["start"], fall["level"]), "lip": spot(*fall["lip"], fall["level"]), "half": fall["half"]}
                for name, fall in FALLS.items()
            },
        },
        "places": {
            name: {
                "at": spot(*placed(name)),
                "turn": round(place["turn"], 3),
                "radius": place.get("radius", place.get("span")),
                "height": place["height"],
            }
            for name, place in PLACES.items()
        },
        "seats": seats,
        "lamps": [{"at": grounded(x, y), "turn": round(turn, 2)} for x, y, turn in LAMPS],
        "smoke": {name: spot(*placed(*mouth)) for name, mouth in SMOKE.items()},
        "views": {name: {**camera(view), "portrait": camera(view["portrait"])} for name, view in VIEWS.items()},
        # The four points of each camera curve, in the order from, to.
        "glides": {
            "portrait" if portrait else "landscape": [
                {"from": start, "to": end, "eye": [spot(*point) for point in curve]} for (start, end), curve in glides.items()
            ]
            for portrait, glides in GLIDES.items()
        },
    }  # fmt: skip


def main():
    found = problems()
    for problem in found:
        print(f"Problem: {problem}")
    if found:
        sys.exit(1)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="\n") as file:
        json.dump(for_browser(), file, separators=(",", ":"))
    print(f"Wrote {os.path.normpath(OUT)}, {os.path.getsize(OUT)} bytes")


if __name__ == "__main__":
    main()
