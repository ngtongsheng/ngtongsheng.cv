"""Flow: the steps sit on one track. A token carries the work from step to step, each step
lighting as the token reaches it on the word that names it. `me` sits under the track and
hands in the first token; a step's `touch` is where the work comes down to me. `loop`
draws the arc from the last step back to the first."""

from .base import TILE, Point, Shot, pill, say, tile_edge

ROW_Y = 400
X_FIRST, X_LAST = 300, 1620
ME = Point(960, 860)
ARC_TOP = 110
TOKEN = 30
UNDER_LABEL = 80  # label gap + one line of label
PILL_AT = 0.3  # touch labels sit near their step, where the wires are furthest apart


def build(s: Shot) -> str:
    steps = s.f["steps"]
    n = len(steps)
    spots = [Point(round(X_FIRST + (X_LAST - X_FIRST) * i / (n - 1)), ROW_Y) for i in range(n)]
    times = s.anchors([say(step) for step in steps], gap=1.0)
    ids = []
    for i, (step, spot, at) in enumerate(zip(steps, spots, times, strict=True)):
        nid = s.node(f"b{i + 1}", step, spot)
        s.reveal(nid, at)
        s.cue("lit", f"#{nid}-tile", at + 0.3)
        if i:
            wid = s.line(f"r{i}", tile_edge(spots[i - 1], spot, "md", 10), tile_edge(spot, spots[i - 1], "md", 10))
            s.cue("draw", f"#{wid}", at - 0.7)
        ids.append(nid)
    _token(s, spots, times)
    if "me" in s.f:
        _me(s, steps, spots, times)
    if "loop" in s.f:
        _loop(s, spots, s.anchors([say(s.f["loop"])], earliest=times[-1], gap=0.4)[0])
    s.tour(ids, times, scale=1.05, pull=0.35, dim=False)
    return s.canvas()


def _token(s: Shot, spots: list[Point], times: list[float]) -> None:
    """One token: it leaves each lit step and is absorbed by the next as that step lights."""
    tid = s.id("token")
    first = spots[0]
    s.add(f'<div id="{tid}" class="token" style="left:{first.x - TOKEN / 2:g}px;top:{first.y - TOKEN / 2:g}px"></div>')
    for i in range(1, len(spots)):
        arrive = times[i]
        leave = max(times[i - 1] + 0.45, arrive - 0.7)
        dx = spots[i].x - first.x
        prev = spots[i - 1].x - first.x
        s.move(f"#{tid}", leave, {"x": prev, "scale": 0.4, "opacity": 1}, {"x": dx, "scale": 1, "duration": arrive - leave, "ease": "power2.inOut"})
        s.move(f"#{tid}", arrive, {"scale": 1}, {"scale": 0, "duration": 0.2, "ease": "power2.in"})


def _me(s: Shot, steps: list[dict], spots: list[Point], times: list[float]) -> None:
    me = s.f["me"]
    # I am in the picture from its first frame: the work starts with me.
    s.show(s.node("me", me, ME, "md"))
    first = _under(spots[0])
    wid = s.line("hand", tile_edge(ME, first, "md"), first, "wire wire-touch")
    s.cue("draw", f"#{wid}", times[0] - 0.6)
    s.pulse("hand-p", tile_edge(ME, first, "md"), first, times[0] - 0.5, 0.6)
    touches = [(i, step["touch"]) for i, step in enumerate(steps) if "touch" in step]
    if not touches:
        return
    at_touch = s.anchors([say(t) for _, t in touches], earliest=times[-1] + 0.6, gap=0.6)
    for (i, touch), at in zip(touches, at_touch, strict=True):
        a = _under(spots[i])
        b = tile_edge(ME, a, "md")
        wid = s.line(f"t{i + 1}", a, b, "wire wire-touch")
        s.cue("draw", f"#{wid}", at)
        s.pulse(f"t{i + 1}-p", a, b, at + 0.3, 0.6)
        s.cue("lit", f"#{s.id('me')}-tile", at + 0.85)
        near = Point(a.x + (b.x - a.x) * PILL_AT, a.y + (b.y - a.y) * PILL_AT)
        pid = s.id(f"t{i + 1}-label")
        s.add(pill(pid, near, touch["label"]))
        s.cue("pop", f"#{pid}", at + 0.2)


def _under(step: Point) -> Point:
    """Where a wire to me leaves a step: under its label, so no wire crosses a word."""
    return Point(step.x, step.y + TILE["md"] / 2 + UNDER_LABEL)


def _loop(s: Shot, spots: list[Point], at: float) -> None:
    first, last = spots[0], spots[-1]
    top = ROW_Y - TILE["md"] / 2 - 16
    wid = s.wire("loop", f"M{last.x:g} {top:g} C{last.x:g} {ARC_TOP} {first.x:g} {ARC_TOP} {first.x:g} {top:g}", "wire wire-loop")
    s.cue("draw", f"#{wid}", at)
    pid = s.id("loop-label")
    apex = Point((first.x + last.x) / 2, 0.25 * top + 0.75 * ARC_TOP)
    s.add(pill(pid, apex, s.f["loop"]["label"]))
    s.cue("label", f"#{pid}", at + 0.4)

