"""Lanes: a run of steps across the top and the places they write to as lanes below. The lanes
are there from the first frame. As the voice names a step, it appears and a pulse drops from it
down through the lanes, leaving a row mark on each lane it writes. An optional `crash` cuts
the run between two steps: a line in the second slot colour, and the steps after it dim, while
every mark before it stays: enough to resume."""

from .base import Point, Shot, pill, say

HEAD_Y = 190
LANE_TOP, LANE_BOTTOM = 430, 850
LANE_X = 190  # centre of a lane's tile; its label sits to the right
LINE_START, LINE_END = 560, 1790
STEP_LEFT, STEP_RIGHT = 680, 1700
DROP_FROM = 300  # under a step's label
MARK_W, MARK_H = 46, 30
DROP = 0.35  # seconds per lane the pulse takes to fall


def steps_x(n: int) -> list[float]:
    return [STEP_LEFT + (STEP_RIGHT - STEP_LEFT) * j / (n - 1) for j in range(n)]


def lanes_y(n: int) -> list[float]:
    return [LANE_TOP + (LANE_BOTTOM - LANE_TOP) * i / (n - 1) for i in range(n)]


def build(s: Shot) -> str:
    lanes, steps, crash = s.f["lanes"], s.f["steps"], s.f.get("crash")
    xs, ys = steps_x(len(steps)), lanes_y(len(lanes))
    for i, (lane, y) in enumerate(zip(lanes, ys, strict=True)):
        s.show(s.node(f"l{i + 1}", lane, Point(LANE_X, y), "sm", label_side="right"))
        s.cue("draw", f"#{s.line(f'l{i + 1}-line', Point(LINE_START, y), Point(LINE_END, y))}", 0.3 + 0.1 * i)
    wanted = [say(st) for st in steps] + ([say(crash)] if crash else [])
    times = s.anchors(wanted, gap=0.6)
    ids = []
    for j, (step, x, at) in enumerate(zip(steps, xs, times[: len(steps)], strict=True)):
        nid = s.node(f"s{j + 1}", step, Point(x, HEAD_Y), "sm")
        s.reveal(nid, at)
        deepest = ys[max(step["writes"])]
        wid = s.line(f"d{j + 1}", Point(x, DROP_FROM), Point(x, deepest), "wire wire-out")
        fall = DROP * (max(step["writes"]) + 1)
        s.cue("draw", f"#{wid}", at + 0.3)
        s.pulse(f"p{j + 1}", Point(x, DROP_FROM), Point(x, deepest), at + 0.4, fall)
        for w in step["writes"]:
            mid = s.id(f"s{j + 1}-m{w + 1}")
            s.add(f'<span id="{mid}" class="lane-mark" style="left:{x - MARK_W / 2:g}px;top:{ys[w] - MARK_H / 2:g}px"></span>')
            s.cue("pop", f"#{mid}", at + 0.4 + fall * (ys[w] - DROP_FROM) / (deepest - DROP_FROM) - 0.05)
        ids.append(nid)
    until = 0.0
    if crash:
        until = _crash(s, crash, xs, ys, times[-1], len(steps))
    s.tour(ids, times[: len(steps)], scale=1.03, pull=0.2, dim=False, until=until)
    return s.canvas()


def _crash(s: Shot, crash: dict, xs: list[float], ys: list[float], at: float, n: int) -> float:
    k = crash["after"]
    x = (xs[k] + xs[k + 1]) / 2
    wid = s.line("crash", Point(x, HEAD_Y - 60), Point(x, ys[-1] + 40), "wire wire-alert")
    s.cue("draw", f"#{wid}", at)
    pid = s.id("crash-label")
    s.add(pill(pid, Point(x, ys[-1] + 95), crash["label"]))
    s.cue("pop", f"#{pid}", at + 0.3)
    # Dim the tiles and labels, not the step nodes: the pull-back brings those to full strength.
    later = [f"#{s.id(f's{j + 1}')}-tile, #{s.id(f's{j + 1}')} .node-text, #{s.id(f'd{j + 1}')}" for j in range(k + 1, n)]
    later += [f"[id^='{s.id(f's{j + 1}-m')}']" for j in range(k + 1, n)]
    s.cue("dim", ", ".join(later), at + 0.5)
    return at + 1.0
