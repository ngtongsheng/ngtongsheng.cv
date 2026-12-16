"""Fields: a few stores side by side, each a field of dots, one per unit, so their sizes
compare at a glance. The dots wait as faint ghosts from the first frame; each field fills and
its count runs up as the voice names it. An optional `reader` sits below, wired to every
field, and a pulse runs down into it as each field fills: what it reads before it starts."""

from html import escape

from .base import Point, Shot, say, tile_edge

PITCH_X = 330  # field to field; a 10-column field is 280 px wide
HEAD_Y = 170  # top of the label; the count sits under it
GRID_TOP = 340
PITCH, DOT = 28, 18
COLUMNS = ((16, 4), (40, 7), (100, 10))  # up to N dots -> this many columns
WIRE_TOP = 650  # under the tallest field (10 rows end at 620)
READER = Point(960, 850)
WIDTH = PITCH_X - 10


def centres(n: int) -> list[float]:
    return [960 + (i - (n - 1) / 2) * PITCH_X for i in range(n)]


def columns(value: int) -> int:
    return next(cols for limit, cols in COLUMNS if value <= limit)


def dot(value: int, i: int, cx: float) -> Point:
    cols = columns(value)
    left = cx - cols * PITCH / 2 + PITCH / 2
    return Point(left + (i % cols) * PITCH, GRID_TOP + (i // cols) * PITCH + PITCH / 2)


def build(s: Shot) -> str:
    fields, reader = s.f["fields"], s.f.get("reader")
    xs = centres(len(fields))
    times = s.anchors([say(f) for f in fields], gap=0.8)
    if reader:
        s.show(s.node("reader", reader, READER))
    ids = []
    for i, (field, cx, at) in enumerate(zip(fields, xs, times, strict=True)):
        fid = s.id(f"f{i + 1}")
        s.add(_field(fid, field, cx))
        s.cue("label", f"#{fid}-head", at - 0.1)
        s.cue("count", f"#{fid}-n", at)
        s.cue("dots", f"#{fid} .dot", at)
        if reader:
            a, b = Point(cx, WIRE_TOP), tile_edge(READER, Point(cx, WIRE_TOP), "md")
            s.cue("draw", f"#{s.line(f'w{i + 1}', a, b, 'wire wire-out')}", at + 0.6)
            s.pulse(f"p{i + 1}", a, b, at + 0.9, 0.7, field.get("slot", 1))
        ids.append(fid)
    if reader:
        s.cue("lit", f"#{s.id('reader')}-tile", times[0] + 1.6)
    s.tour(ids, times, scale=1.04, pull=0.3)
    return s.canvas()


def _field(fid: str, field: dict, cx: float) -> str:
    """One field in its own box (so the camera frames and dims it whole): label and count on
    top, then the dots."""
    value, slot = field["value"], field.get("slot", 1)
    ox = cx - WIDTH / 2
    head = (
        f'<div id="{fid}-head" class="field-head" style="width:{WIDTH}px">'
        f'<p class="field-label">{escape(field["label"])}</p><p id="{fid}-n" class="field-count num">{value}</p></div>'
    )
    dots = "".join(
        f'<span class="dot field-dot dot-{slot}" style="left:{p.x - DOT / 2 - ox:g}px;top:{p.y - DOT / 2 - HEAD_Y:g}px"></span>'
        for p in (dot(value, i, cx) for i in range(value))
    )
    height = GRID_TOP + -(-value // columns(value)) * PITCH - HEAD_Y
    return f'<div id="{fid}" class="group" style="left:{ox:g}px;top:{HEAD_Y}px;width:{WIDTH}px;height:{height:g}px">{head}{dots}</div>'
