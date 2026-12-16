"""Hub: the subject sits in the middle; what it knows connects in as each is named, a pulse
running in along the wire. A satellite marked `out` is what the subject does: its wire runs
outward and keeps pulsing."""

import math

from .base import LABEL_GAP, TILE, Point, Shot, say, tile_edge

CENTRE = Point(960, 500)
RADIUS = (620, 320)
START_ANGLE = -120  # degrees, 0 = right: the first satellite sits upper left, then clockwise
OUT_PULSES = 3
LABEL_CHAR = 21  # px per character of a 38 px node label, measured on renders
LABEL_LINE = 46


FULL = 6  # more satellites than this would put one straight under the subject's label


def _angle(i: int, n: int) -> float:
    if n <= FULL:
        return START_ANGLE + 360 * i / n
    # Spread over n + 1 slots and leave the one straight down (90 degrees) empty, so no wire
    # crosses the subject's label; the first satellite still sits upper left, then clockwise.
    pitch = 360 / (n + 1)
    first = (n + 1) // 4 + 1  # skip the slots between straight down and straight left
    return 90 + pitch * ((i + first - 1) % n + 1)


def _spot(i: int, n: int) -> Point:
    a = math.radians(_angle(i, n))
    return Point(round(CENTRE.x + RADIUS[0] * math.cos(a)), round(CENTRE.y + RADIUS[1] * math.sin(a)))


def _outer(spot: Point, sat: dict) -> Point:
    """Where a satellite's wire meets it: its tile edge, unless the wire would cut through the
    label under a satellite above the subject; then it meets the satellite under its label."""
    edge = tile_edge(spot, CENTRE, "md")
    if spot.y >= CENTRE.y:
        return edge
    top = spot.y + TILE["md"] / 2 + LABEL_GAP
    bottom = top + LABEL_LINE + (LABEL_LINE if "tag" in sat else 0)
    offset = (top - spot.y) * (CENTRE.x - spot.x) / (CENTRE.y - spot.y)
    if abs(offset) > len(sat["label"]) * LABEL_CHAR / 2 + 12:
        return edge
    return Point(spot.x, bottom + 12)


def build(s: Shot) -> str:
    sats = s.f["satellites"]
    # The subject rides the seam in: the frame after the seam already shows the picture's centre.
    s.show(s.node("centre", s.f["center"], CENTRE, "lg"))
    times = s.anchors([say(sat) for sat in sats], gap=0.4)
    last = max(times)
    for i, (sat, at) in enumerate(zip(sats, times, strict=True)):
        spot = _spot(i, len(sats))
        nid = s.node(f"n{i + 1}", sat, spot)
        s.reveal(nid, at)
        inner, outer = tile_edge(CENTRE, spot, "lg"), _outer(spot, sat)
        if sat.get("out"):
            wid = s.line(f"w{i + 1}", inner, outer, "wire wire-out")
            s.cue("draw", f"#{wid}", at + 0.1)
            for k in range(OUT_PULSES):
                s.pulse(f"p{i + 1}-{k}", inner, outer, at + 0.5 + 0.7 * k, 0.7)
            s.cue("lit", f"#{nid}-tile", at + 0.9)
        else:
            wid = s.line(f"w{i + 1}", outer, inner)
            s.cue("draw", f"#{wid}", at + 0.1)
            s.pulse(f"p{i + 1}", outer, inner, at + 0.5)
            # A second wave once everything is named: the subject keeps learning.
            s.pulse(f"q{i + 1}", outer, inner, last + 1.2 + 0.12 * i)
    s.cue("lit", f"#{s.id('centre')}-tile", times[0] + 1.2)
    s.dolly()
    return s.canvas()
