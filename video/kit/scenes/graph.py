"""Graph: parts that depend on each other, laid out left to right by column. Each part lands
on the word that names it, and the wires from the parts it depends on draw in with a pulse
running along them. Once all are named, a second wave runs through every wire: the work
flows down the dependencies. `alert` draws a part in the second slot colour."""

from .base import TILE, Point, Shot, say

X_LEFT, X_RIGHT = 330, 1590
Y = 520
PITCH = {1: 0, 2: 300, 3: 270}  # by parts in the column (content.py caps it at 3); 3 tagged parts fill the box


def spots(cols: list[int]) -> list[Point]:
    """Centre of each part: columns spread across the frame, rows centred in their column."""
    last = max(cols)
    per = {c: cols.count(c) for c in set(cols)}
    seen: dict[int, int] = {}
    out = []
    for c in cols:
        row = seen.get(c, 0)
        seen[c] = row + 1
        x = X_LEFT + (X_RIGHT - X_LEFT) * (c / last if last else 0.5)
        out.append(Point(round(x), round(Y + (row - (per[c] - 1) / 2) * PITCH[per[c]])))
    return out


def _side(centre: Point, right: bool) -> Point:
    """Wires meet a tile at its side, level with its centre, so they stay above the labels."""
    half = TILE["md"] / 2 + 14
    return Point(centre.x + (half if right else -half), centre.y)


def build(s: Shot) -> str:
    parts = s.f["nodes"]
    at_spot = spots([p["col"] for p in parts])
    times = s.anchors([say(p) for p in parts], gap=0.6)
    ids, wires = [], []
    for i, (part, spot, at) in enumerate(zip(parts, at_spot, times, strict=True)):
        slot = 2 if part.get("alert") else 1
        nid = s.node(f"n{i + 1}", part, spot, "md", slot)
        for k, dep in enumerate(part.get("after", [])):
            a, b = _side(at_spot[dep], True), _side(spot, False)
            wid = s.line(f"w{i + 1}-{k + 1}", a, b, "wire wire-out" if slot == 1 else "wire wire-alert")
            s.cue("draw", f"#{wid}", at - 0.5)
            s.pulse(f"p{i + 1}-{k + 1}", a, b, at - 0.4, 0.5, slot)
            wires.append((a, b, slot))
        s.reveal(nid, at)
        s.cue("lit", f"#{nid}-tile", at + 0.5, slot=slot)
        ids.append(nid)
    # The wave finishes before the closing hold, however late the last part is named.
    wave = max(min(max(times) + 1.0, s.duration - 1.6 - 0.15 * len(wires)), max(times) + 0.4)
    for j, (a, b, slot) in enumerate(wires):
        s.pulse(f"q{j + 1}", a, b, wave + 0.15 * j, 0.7, slot)
    s.tour(ids, times, scale=1.04, pull=0.3)
    return s.canvas()
