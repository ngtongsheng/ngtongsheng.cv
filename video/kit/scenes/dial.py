"""Dial: a rule that depends on the time of day. A 24-hour ring with noon at the top: the hours
the rule allows are drawn in the first slot colour, the quiet hours in the second. On the left,
the conditions arrive as the voice names them, each wired into the result at the middle of the
ring; then the quiet arc draws on with its pill, and last the open hours."""

import math

from .base import Point, Shot, pill, say, tile_edge

CENTRE = Point(1330, 540)
RADIUS = 300
CONDITION_X = 340
CONDITION_PITCH = {2: 340, 3: 270, 4: 215}
PILL_OUT = 78  # from the ring to the pill's centre


def hour_point(hour: float, radius: float = RADIUS) -> Point:
    """Hours run clockwise from noon at the top."""
    turn = math.radians((hour - 12) * 15)
    return Point(CENTRE.x + radius * math.sin(turn), CENTRE.y - radius * math.cos(turn))


def arc(start: int, end: int, radius: float = RADIUS) -> str:
    span = (end - start) % 24 or 24
    a, b = hour_point(start, radius), hour_point(end, radius)
    return f"M{a.x:.1f} {a.y:.1f} A{radius} {radius} 0 {int(span > 12)} 1 {b.x:.1f} {b.y:.1f}"


def conditions_at(n: int) -> list[Point]:
    return [Point(CONDITION_X, round(CENTRE.y + (i - (n - 1) / 2) * CONDITION_PITCH[n])) for i in range(n)]


def build(s: Shot) -> str:
    conditions, result, quiet, open_ = s.f["conditions"], s.f["result"], s.f["quiet"], s.f["open"]
    times = s.anchors([say(result)] + [say(c) for c in conditions] + [say(quiet), say(open_)], gap=0.6)
    rid = s.node("result", result, CENTRE, "lg")
    s.reveal(rid, times[0])
    ids = [rid]
    size = "sm" if len(conditions) == 4 else "md"
    for i, (cond, spot, at) in enumerate(zip(conditions, conditions_at(len(conditions)), times[1:], strict=False)):
        nid = s.node(f"c{i + 1}", cond, spot, size)
        a, b = tile_edge(spot, CENTRE, size), tile_edge(CENTRE, spot, "lg")
        s.cue("draw", f"#{s.line(f'w{i + 1}', a, b)}", at + 0.2)
        s.pulse(f"p{i + 1}", a, b, at + 0.5, 0.7)
        s.reveal(nid, at)
        ids.append(nid)
    t_quiet, t_open = times[-2], times[-1]
    qid, oid = s.id("quiet"), s.id("open")
    s.cue("draw", f"#{s.wire('quiet', arc(quiet['from'], quiet['to']), 'wire wire-alert dial-arc')}", t_quiet - 0.3)
    s.cue("draw", f"#{s.wire('open', arc(quiet['to'], quiet['from']), 'wire wire-out dial-arc')}", t_open - 0.3)
    for pid, label, hours, at in ((qid + "-pill", quiet["label"], (quiet["from"], (quiet["to"] - quiet["from"]) % 24), t_quiet), (oid + "-pill", open_["label"], (quiet["to"], (quiet["from"] - quiet["to"]) % 24), t_open)):
        mid = hour_point(hours[0] + hours[1] / 2, RADIUS + PILL_OUT)
        s.add(pill(pid, mid, label))
        s.cue("pop", f"#{pid}", at)
    s.cue("lit", f"#{rid}-tile", t_open + 0.4)
    s.tour(ids, [times[0]] + times[1 : 1 + len(conditions)], scale=1.03, pull=0.3, until=t_open)
    return s.canvas()
