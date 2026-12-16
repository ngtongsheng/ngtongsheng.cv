"""Dotgrid: every unit as one dot, placed by what it belongs to (columns) and how it turned out
(rows). The columns head the grid and are named first; each row then lands as the voice names
it, its dots filling in their columns and its count running up beside the label. The total
counts up in the corner. A row in the second slot colour is the kind that needs attention."""

from html import escape

from .base import Point, Shot, say

HEAD_Y = 190
ROW_FIRST, ROW_LAST = 400, 940
LABEL_X = 140
COUNT_X = 520  # right edge of a row's count
COL_LEFT, COL_RIGHT = 715, 1685
RULE_LEFT = 600
DOT = 30
DOT_PITCH = 40
ROW_HALF = 30  # a row's box reaches this far above and below its line
TOTAL_AT = Point(120, 140)


def columns(n: int) -> list[float]:
    return [COL_LEFT + (COL_RIGHT - COL_LEFT) * j / (n - 1) for j in range(n)]


def rows(n: int) -> list[float]:
    return [ROW_FIRST + (ROW_LAST - ROW_FIRST) * i / (n - 1) for i in range(n)]


def dots_at(count: int, x: float) -> list[float]:
    return [x + (k - (count - 1) / 2) * DOT_PITCH for k in range(count)]


def build(s: Shot) -> str:
    cols, cases = s.f["columns"], s.f["rows"]
    xs, ys = columns(len(cols)), rows(len(cases))
    total = sum(sum(c["cells"]) for c in cases)
    times = s.anchors([say(c) for c in cols] + [say(r) for r in cases], gap=0.6)
    col_times, row_times = times[: len(cols)], times[len(cols) :]
    s.add(
        f'<div id="{s.id("total")}" class="dg-total" style="left:{TOTAL_AT.x}px;top:{TOTAL_AT.y}px">'
        f'<p id="{s.id("total-n")}" class="field-count num">{total}</p><p class="field-label">{escape(s.f["total"])}</p></div>'
    )
    s.cue("count", f"#{s.id('total-n')}", 0.6)
    s.cue("label", f"#{s.id('total')}", 0.5)
    for j, (col, x, at) in enumerate(zip(cols, xs, col_times, strict=True)):
        s.reveal(s.node(f"c{j + 1}", col, Point(x, HEAD_Y), "sm"), at)
    ids = []
    for i, (case, y, at) in enumerate(zip(cases, ys, row_times, strict=True)):
        rid = s.id(f"r{i + 1}")
        s.add(_row(s, rid, case, xs, y))
        s.cue("label", f"#{rid}-head", at)
        s.cue("count", f"#{rid}-n", at + 0.1)
        s.cue("dots", f"#{rid} .dg-dot", at + 0.1)
        ids.append(rid)
    s.tour(ids, row_times, scale=1.03, pull=0.2)
    return s.canvas()


def _row(s: Shot, rid: str, case: dict, xs: list[float], y: float) -> str:
    """One row in its own box (so the camera frames and dims it whole): rule, label, count and
    dots; positions relative to the box."""
    top = y - ROW_HALF
    slot = case.get("slot", 1)
    count = sum(case["cells"])
    inner = [
        f'<span class="dg-rule" style="left:{RULE_LEFT}px;top:{ROW_HALF}px;width:{xs[-1] + 80 - RULE_LEFT:g}px"></span>',
        f'<div id="{rid}-head" class="dg-head" style="left:{LABEL_X}px;top:0;width:{COUNT_X - LABEL_X}px;height:{2 * ROW_HALF}px">'
        f'<p class="dg-label">{escape(case["label"])}</p><p id="{rid}-n" class="dg-count num">{count}</p></div>',
    ]
    for x, n in zip(xs, case["cells"], strict=True):
        for cx in dots_at(n, x):
            inner.append(f'<span class="dot dg-dot dot-{slot}" style="left:{cx - DOT / 2:g}px;top:{ROW_HALF - DOT / 2}px"></span>')
    return f'<div id="{rid}" class="group" style="left:0;top:{top:g}px;width:1920px;height:{2 * ROW_HALF}px">{"".join(inner)}</div>'
