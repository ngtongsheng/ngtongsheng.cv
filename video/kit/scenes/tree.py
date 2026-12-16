"""Tree: a structure that holds parts inside parts, drawn left to right. The root sits on the
left and each part is wired to the one that holds it, so a folder tree reads as folders. Parts
land as the voice names them; a pulse runs down each wire as its part arrives. Each level is a
column; the parts of a level stack in the order they are named, centred on the frame."""

from .base import TILE, Point, Shot, say

X_LEFT, X_RIGHT = 250, 1640
Y = 520
PITCH = {1: 0, 2: 300, 3: 270}  # by parts in the level; three tagged parts fill the box


def depths(parents: list[int | None]) -> list[int]:
    out: list[int] = []
    for p in parents:
        out.append(0 if p is None else out[p] + 1)
    return out


def spots(parents: list[int | None]) -> list[Point]:
    """Centre of each part: columns by depth, parts of a level stacked in order and centred."""
    level = depths(parents)
    deepest = max(level)
    seen: dict[int, int] = {}
    out = []
    for d in level:
        k = seen.get(d, 0)
        seen[d] = k + 1
        n = level.count(d)
        out.append(Point(round(X_LEFT + (X_RIGHT - X_LEFT) * d / deepest), round(Y + (k - (n - 1) / 2) * PITCH[n])))
    return out


def _edge(centre: Point, toward: Point) -> Point:
    return centre.toward(toward, TILE["md"] / 2 + 14)


def build(s: Shot) -> str:
    parts = s.f["nodes"]
    parents = [p.get("parent") for p in parts]
    at_spot = spots(parents)
    times = s.anchors([say(p) for p in parts], gap=0.6)
    ids = []
    for i, (part, spot, at) in enumerate(zip(parts, at_spot, times, strict=True)):
        nid = s.node(f"n{i + 1}", part, spot, "md")
        if parents[i] is not None:
            a, b = _edge(at_spot[parents[i]], spot), _edge(spot, at_spot[parents[i]])
            s.cue("draw", f"#{s.line(f'w{i + 1}', a, b, 'wire wire-out')}", at - 0.5)
            s.pulse(f"p{i + 1}", a, b, at - 0.4, 0.5)
        if i == 0:
            s.show(nid)  # the root rides the seam in
        else:
            s.reveal(nid, at)
        s.cue("lit", f"#{nid}-tile", at + 0.5)
        ids.append(nid)
    s.tour(ids, times, scale=1.04, pull=0.3)
    return s.canvas()
