"""Tally: two groups compared by count. Each group's first stat is a field of dots, one per
unit, so the sizes compare at a glance; the rest are icon counters. The `caller` sits
between the groups and wires out to a few of the right group's dots, which light up."""

from html import escape

from ..icons import icon
from .base import Point, Shot, say, tile_edge

CENTRES = (520, 1360)
LABEL_Y, BIG_Y, FIELD_Y, SMALL_Y = 120, 210, 350, 870
PITCH, DOT = 40, 24
COLUMNS = ((40, 7), (100, 10), (200, 16))  # up to N dots -> this many columns
SMALL_WIDTH = 340
GROUP_WIDTH = 760
CALLER = Point(850, 580)
PICKS = 6


def _columns(value: int) -> int:
    return next(cols for limit, cols in COLUMNS if value <= limit)


def _dot(value: int, i: int, cx: float) -> Point:
    cols = _columns(value)
    left = cx - cols * PITCH / 2 + PITCH / 2
    return Point(left + (i % cols) * PITCH, FIELD_Y + (i // cols) * PITCH + PITCH / 2)


def build(s: Shot) -> str:
    groups = [s.f["left"], s.f["right"]]
    wanted = [say(st) for g in groups for st in g["stats"]]
    caller = s.f.get("caller")
    times = iter(s.anchors(wanted + ([say(caller)] if caller else []), gap=0.45))
    group_ids, group_times = [], []
    for side, (group, cx) in enumerate(zip(groups, CENTRES, strict=True)):
        gid = s.id(f"g{side + 1}")
        first = next(times)
        rest = [next(times) for _ in group["stats"][1:]]
        s.add(_group(s, gid, side, group, cx, first, rest))
        group_ids.append(gid)
        group_times.append(first)
    if caller:
        _call(s, caller, next(times))
    s.tour(group_ids, group_times, scale=1.03, pull=0.2)
    return s.canvas()


def _group(s: Shot, gid: str, side: int, group: dict, cx: float, first: float, rest: list[float]) -> str:
    """One group in its own box, so the camera can frame and dim it whole. Its frame and label
    ride the seam in: the comparison is set up before it fills."""
    slot, stats = group.get("slot", 1), group["stats"]
    ox, oy = cx - GROUP_WIDTH / 2, LABEL_Y - 30
    inner = [f'<p class="band-label group-label"><span class="swatch slot-{slot}"></span>{escape(group["label"])}</p>']
    big = f"{gid}-big"
    inner.append(
        f'<p id="{big}" class="stat-big" style="left:{GROUP_WIDTH / 2 - 300:g}px;top:{BIG_Y - oy}px">'
        f'<span id="{big}-n" class="num">{stats[0]["value"]}</span> {escape(stats[0]["label"])}</p>'
    )
    s.cue("from-left" if side == 0 else "from-right", f"#{big}", first - 0.1)
    s.cue("count", f"#{big}-n", first)
    dots = (_dot(stats[0]["value"], i, cx) for i in range(stats[0]["value"]))
    inner += [f'<span class="dot dot-{slot}" style="left:{p.x - DOT / 2 - ox:g}px;top:{p.y - DOT / 2 - oy:g}px"></span>' for p in dots]
    s.cue("dots", f"#{gid} .dot", first)
    for k, (stat, at) in enumerate(zip(stats[1:], rest, strict=True)):
        x = cx + (k - (len(stats) - 2) / 2) * SMALL_WIDTH
        sid = f"{gid}-s{k + 1}"
        inner.append(
            f'<div id="{sid}" class="stat-small slot-{slot}-node" style="left:{x - SMALL_WIDTH / 2 + 10 - ox:g}px;top:{SMALL_Y - 50 - oy}px">'
            f'<span id="{sid}-tile" class="tile">{icon(stat.get("icon", "skill"))}</span>'
            f'<span class="stat-text"><span id="{sid}-n" class="num">{stat["value"]}</span>{escape(stat["label"])}</span></div>'
        )
        s.cue("pop", f"#{sid}-tile", at)
        s.cue("draw", f"#{sid}-tile .ic > *", at + 0.15)
        s.cue("label", f"#{sid} .stat-text", at + 0.1)
        s.cue("count", f"#{sid}-n", at + 0.1)
    return f'<div id="{gid}" class="group" style="left:{ox:g}px;top:{oy}px;width:{GROUP_WIDTH}px;height:{SMALL_Y + 80 - oy}px">{"".join(inner)}</div>'


def _call(s: Shot, caller: dict, at: float) -> None:
    nid = s.node("caller", caller, CALLER)
    s.reveal(nid, at)
    value = s.f["right"]["stats"][0]["value"]
    picks = [round((k + 0.5) * value / PICKS + (k % 3) * 5) % value for k in range(PICKS)]
    start = tile_edge(CALLER, Point(CENTRES[1], CALLER.y), "md", 4)
    for k, i in enumerate(picks):
        dot = _dot(value, i, CENTRES[1])
        wid = s.line(f"call{k + 1}", start, dot, "wire wire-call")
        s.cue("draw", f"#{wid}", at + 0.4 + 0.1 * k)
        s.add(f'<span id="{s.id(f"pick{k + 1}")}" class="dot dot-pick" style="left:{dot.x - DOT / 2:g}px;top:{dot.y - DOT / 2:g}px"></span>')
        s.cue("pop", f"#{s.id(f'pick{k + 1}')}", at + 0.9 + 0.1 * k)
