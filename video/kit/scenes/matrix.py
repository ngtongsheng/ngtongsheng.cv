"""Matrix: the same steps run for several cases. The steps head the columns as the voice names
them; each case is a row whose token runs along the steps, a mark landing in each cell as it
passes: a disc where the step applies, a ring where it applies only partly, a dash where the
case leaves it out, nothing where the source says nothing. The tracks are drawn from the
first frame, so the grid is there before it fills."""

from .base import Point, Shot, say

HEAD_Y = 200
ROW_TOP, ROW_BOTTOM = 430, 880
COL_LEFT, COL_RIGHT = 690, 1670
HEADER_X = 200  # centre of a row's tile; its label sits to the right
TRACK_START = 610
ROW_HALF = 75  # a row's box reaches this far above and below its line
TRAVEL = 1.4  # the token's run along a row
TOKEN = 30
MARK = {"yes": 48, "some": 48, "no": 40}


def columns(n: int) -> list[float]:
    return [COL_LEFT + (COL_RIGHT - COL_LEFT) * j / (n - 1) for j in range(n)]


def rows(n: int) -> list[float]:
    return [ROW_TOP + (ROW_BOTTOM - ROW_TOP) * i / (n - 1) for i in range(n)]


def build(s: Shot) -> str:
    cols, cases = s.f["columns"], s.f["rows"]
    xs, ys = columns(len(cols)), rows(len(cases))
    times = s.anchors([say(c) for c in cols] + [say(r) for r in cases], gap=0.6)
    col_times, row_times = times[: len(cols)], times[len(cols) :]
    for j, (col, x, at) in enumerate(zip(cols, xs, col_times, strict=True)):
        s.reveal(s.node(f"c{j + 1}", col, Point(x, HEAD_Y), "sm"), at)
    ids = []
    for i, (case, y, at) in enumerate(zip(cases, ys, row_times, strict=True)):
        rid = s.id(f"r{i + 1}")
        s.add(_row(s, rid, i, case, xs, y, at))
        ids.append(rid)
    s.tour(ids, row_times, scale=1.04, pull=0.3)
    return s.canvas()


def _row(s: Shot, rid: str, i: int, case: dict, xs: list[float], y: float, at: float) -> str:
    """One case in its own box: its tile, the track, the token and the marks, all relative to
    the box, so the camera frames and dims the row whole."""
    top = y - ROW_HALF
    inner = [s.node_markup(f"r{i + 1}-h", case, Point(HEADER_X, ROW_HALF), "sm", label_side="right")]
    s.reveal(f"{rid}-h", at)
    track = s.id(f"r{i + 1}-track")
    inner.append(f'<span id="{track}" class="matrix-track" style="left:{TRACK_START}px;top:{ROW_HALF - 2}px;width:{xs[-1] - TRACK_START:g}px"></span>')
    s.move(f"#{track}", 0.2, {"scaleX": 0}, {"scaleX": 1, "duration": 0.7, "ease": "power2.inOut"}, immediate=True)
    token = s.id(f"r{i + 1}-token")
    inner.append(f'<span id="{token}" class="token" style="left:{TRACK_START - TOKEN / 2}px;top:{ROW_HALF - TOKEN / 2}px"></span>')
    run = xs[-1] - TRACK_START
    s.move(f"#{token}", at + 0.3, {"x": 0, "opacity": 1}, {"x": round(run), "duration": TRAVEL, "ease": "none"})
    s.move(f"#{token}", at + 0.3 + TRAVEL, {"opacity": 1}, {"opacity": 0, "duration": 0.2})
    for j, (cell, x) in enumerate(zip(case["cells"], xs, strict=True)):
        if cell == "blank":
            continue
        cid = s.id(f"r{i + 1}-m{j + 1}")
        size = MARK[cell]
        height = size if cell != "no" else 8
        inner.append(f'<span id="{cid}" class="mark mark-{cell}" style="left:{x - size / 2:g}px;top:{ROW_HALF - height / 2:g}px"></span>')
        s.cue("pop", f"#{cid}", at + 0.3 + TRAVEL * (x - TRACK_START) / run - 0.1)
    return f'<div id="{rid}" class="group" style="left:0;top:{top:g}px;width:1920px;height:{2 * ROW_HALF}px">{"".join(inner)}</div>'
