"""Close: the pair the film was about, joined by a wire the work keeps running along, then a
row of what comes next, each part arriving as the voice names it."""

from .base import Point, Shot, say, tile_edge

PAIR = (Point(640, 400), Point(1280, 400))
NEXT_Y = 830
NEXT_LEFT, NEXT_RIGHT = 420, 1500
PULSES = 3


def build(s: Shot) -> str:
    first, second = s.f["pair"]
    upcoming = s.f.get("next", [])
    times = s.anchors([say(second)] + [say(n) for n in upcoming], gap=0.5)
    # The first of the pair (me) rides the seam in; the second answers it.
    s.show(s.node("a", first, PAIR[0], "lg"))
    nid = s.node("b", second, PAIR[1], "lg")
    at = times[0]
    s.reveal(nid, at)
    a, b = tile_edge(PAIR[0], PAIR[1], "lg"), tile_edge(PAIR[1], PAIR[0], "lg")
    wid = s.line("link", a, b)
    s.cue("draw", f"#{wid}", at + 0.2)
    for k in range(PULSES):
        s.pulse(f"p{k + 1}", a, b, at + 0.6 + 0.8 * k, 0.8)
    s.cue("lit", f"#{nid}-tile", at + 1.2)
    n = len(upcoming)
    for i, (part, t) in enumerate(zip(upcoming, times[1:], strict=True)):
        x = NEXT_LEFT + (NEXT_RIGHT - NEXT_LEFT) * (i / (n - 1) if n > 1 else 0.5)
        s.reveal(s.node(f"n{i + 1}", part, Point(x, NEXT_Y), "sm"), t)
    return s.canvas()
