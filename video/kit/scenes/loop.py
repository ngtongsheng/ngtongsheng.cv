"""Loop: work that runs on its own as a ring a token keeps circling, and me beside it.
Each event starts at its ring step: one marked `to: ring` stays by the ring (handled
alone); one marked `to: me` travels across into my inbox and pulses into me. `alert`
flashes the step it starts from in the second slot colour (a failure)."""

import math
from html import escape

from .base import Point, Shot, say, tile_edge

RING = Point(600, 520)
R = 270
ME = Point(1620, 520)
INBOX_X = 1250
INBOX_STEP = 230
ORBIT_SECONDS = 4.0  # one lap
AWAY = 200  # how far a ring event sits outside its step
DOT = 26


def _on_ring(i: int, n: int) -> Point:
    a = math.radians(-90 + 360 * i / n)
    return Point(round(RING.x + R * math.cos(a)), round(RING.y + R * math.sin(a)))


def build(s: Shot) -> str:
    ring, events = s.f["ring"], s.f["events"]
    _orbit(s)
    spots = [_on_ring(i, len(ring)) for i in range(len(ring))]
    times = iter(s.anchors([say(p) for p in ring] + [say(e) for e in events], earliest=0.6, gap=0.5))
    ring_ids = []
    for i, (part, spot) in enumerate(zip(ring, spots, strict=True)):
        nid = s.node(f"r{i + 1}", part, spot)
        s.reveal(nid, next(times))
        ring_ids.append(nid)
    s.show(s.node("me", s.f["me"], ME, "lg"))
    inbox = [e for e in events if e["to"] == "me"]
    event_times = [next(times) for _ in events]
    for k, (event, at) in enumerate(zip(events, event_times, strict=True)):
        source = spots[event["source"]]
        src_tile = f"#{ring_ids[event['source']]}-tile"
        # The step flashes as its event leaves, and settles before its next event flashes it.
        later = [t for e, t in zip(events[k + 1 :], event_times[k + 1 :], strict=True) if e["source"] == event["source"]]
        settle = min([at + 1.0] + [t - 0.8 for t in later[:1]])
        s.cue("lit", src_tile, at - 0.2, slot=2 if event.get("alert") else 1)
        s.cue("unlit", src_tile, settle)
        if event["to"] == "ring":
            spot = source.toward(Point(2 * source.x - RING.x, 2 * source.y - RING.y), AWAY)
            nid = s.node(f"e{k + 1}", event, spot, "sm", 2 if event.get("alert") else 1)
            s.reveal(nid, at)
            s.move(f"#{nid}-tile .ic", at + 0.3, {"rotation": 0}, {"rotation": -360, "duration": 1.0, "ease": "power2.inOut"})
            continue
        j = inbox.index(event)
        slot = Point(INBOX_X, ME.y + (j - (len(inbox) - 1) / 2) * INBOX_STEP)
        nid = s.node(f"e{k + 1}", event, slot, "sm", 2 if event.get("alert") else 1)
        # Travel from the ring step into the inbox; the node is hidden until it sets off.
        s.move(
            f"#{nid}",
            at,
            {"x": round(source.x - slot.x), "y": round(source.y - slot.y), "scale": 0.4, "opacity": 0},
            {"x": 0, "y": 0, "scale": 1, "opacity": 1, "duration": 1.0, "ease": "power3.inOut"},
            immediate=True,
        )
        s.cue("draw", f"#{nid}-tile .ic > *", at + 0.5)
        s.cue("label", f"#{nid} .node-text", at + 0.8)
        a, b = tile_edge(slot, ME, "sm"), tile_edge(ME, slot, "lg")
        wid = s.line(f"w{k + 1}", a, b)
        s.cue("draw", f"#{wid}", at + 0.9)
        s.pulse(f"p{k + 1}", a, b, at + 1.1, 0.6)
        s.cue("lit", f"#{s.id('me')}-tile", at + 1.6)
    return s.canvas()


def _orbit(s: Shot) -> None:
    """The ring, its label and a token circling it: all present from the first frame."""
    s.wires.append(f'<circle class="ring" cx="{RING.x:g}" cy="{RING.y:g}" r="{R}"/>')
    oid = s.id("orbit")
    s.add(
        f'<div id="{oid}" class="orbit" style="left:{RING.x - R:g}px;top:{RING.y - R:g}px;width:{2 * R}px;height:{2 * R}px">'
        f'<span class="orbit-dot" style="left:{R - DOT / 2:g}px;top:{-DOT / 2:g}px"></span></div>'
    )
    s.add(f'<p class="ring-label" style="left:{RING.x - 200:g}px;top:{RING.y - 30:g}px">{escape(s.f["label"])}</p>')
    laps = s.duration / ORBIT_SECONDS
    s.move(f"#{oid}", 0.0, {"rotation": 0}, {"rotation": round(360 * laps, 1), "duration": s.duration, "ease": "none"}, immediate=True)
