"""Layers as a camera dive (owner's pick on the sixth pilot): each layer is a floor that fills
the frame, its parts large on its line, and the camera travels down one floor at a time as
the voice reaches it. Then the floors close up and the camera pulls back to the whole stack;
on the feed, the bottom line brightens and motes rise from it through the stack. No boxes and
no arrows (owner, D108). Parts land on the words that name them (kit/anchors.py), never
before the camera nears their floor (kit/dive.py)."""

from html import escape

from .. import dive
from .base import Point, Shot

# A floor's picture is the band LABEL_TOP..LINE_Y, centred on the frame. FLOOR keeps the floors
# above and below just out of frame while one is framed, so a move between them stays short.
FLOOR = 800  # floor pitch while diving
STACKED = 510  # floor pitch once the floors close up for the pull-back
STACK_HEIGHT = 960  # the pulled-back stack fills the frame height inside the action-safe margin
LABEL_LEFT, LABEL_TOP = 140, 300
ITEMS_LEFT, ITEMS_WIDTH = 120, 1680
TILE_Y = 535  # tile centre, floor-local
LINE_Y = 770
LINE_LEFT, LINE_RIGHT = 140, 1780
MOVE_BLUR = 5  # px at the fastest frame of a floor-to-floor move
MOTES = 14
MOTE_RADIUS = 12  # canvas px: about 6 px on screen at the pull-back scale
MOTE_RISE = 1.8  # seconds from the feeding line to the working layer
MOTE_GAP = 0.13
MOTE_SHORT_OF_LINE = 40  # motes fade out this far below the working layer's line


def build(s: Shot) -> str:
    layers = s.f["layers"]
    # Floors below the top: their own word (if any) and their named parts, in voice order.
    wanted: list[str] = []
    for layer in layers[1:]:
        wanted += [layer["say"]] if "say" in layer else []
        wanted += [item["say"] for item in layer["items"] if "say" in item]
    times = iter(s.anchors(wanted, gap=0.35))
    named: list[list[float | None]] = [[None] * len(layers[0]["items"])]
    firsts = [0.2]  # the top floor rides the seam in
    for layer in layers[1:]:
        own = next(times) if "say" in layer else None
        parts = [next(times) if "say" in item else None for item in layer["items"]]
        named.append(parts)
        firsts.append(own if own is not None else min(t for t in parts if t is not None))
    feed_phrase = next(layer["feeds"] for layer in layers if "feeds" in layer)
    feed = s.anchors([feed_phrase], earliest=firsts[-1], last_share=1.0)[0]
    plan = dive.plan(firsts, feed, s.duration)

    departs = [0.0, *plan.departs]  # when the camera starts toward each floor
    floors = [_floor(s, b, layer, named[b], firsts[b], plan.arrives[b], departs[b]) for b, layer in enumerate(layers)]
    _camera(s, plan, len(layers))
    bottom = len(layers) - 1
    feed_at = max(feed, plan.pull + dive.PULL - 0.3)
    _feed(s, s.id(f"line{bottom + 1}"), bottom * STACKED + LINE_Y, STACKED + LINE_Y + MOTE_SHORT_OF_LINE, feed_at)
    motes = f'<svg class="wires" viewBox="0 0 1920 1080" aria-hidden="true">{"".join(s.wires)}</svg>'
    return f'<div class="canvas">{"".join(floors)}{motes}</div>'


def _floor(s: Shot, b: int, layer: dict, named: list[float | None], first: float, arrive: float, depart: float) -> str:
    """One layer drawn full frame in floor-local pixels; returns its markup."""
    slot = layer.get("slot", 1)
    fid = s.id(f"floor{b + 1}")
    lid = s.id(f"line{b + 1}")
    top = b == 0
    size = "xl" if top else "lg"
    line = (
        f'<svg class="wires" viewBox="0 0 1920 1080" aria-hidden="true">'
        f'<path id="{lid}" class="stratum stratum-{slot}" d="M{LINE_LEFT} {LINE_Y} L{LINE_RIGHT} {LINE_Y}" pathLength="1"/></svg>'
    )
    label = (
        f'<p id="{fid}-label" class="band-label floor-label" style="left:{LABEL_LEFT}px;top:{LABEL_TOP}px">'
        f'<span class="swatch slot-{slot}"></span>{escape(layer["label"])}</p>'
    )
    # node() appends to the scene's parts; this floor's nodes move with the floor, so take them back.
    mark = len(s.parts)
    count = len(layer["items"])
    for i, (item, at) in enumerate(zip(layer["items"], named, strict=True)):
        spot = Point(ITEMS_LEFT + ITEMS_WIDTH * (i + 0.5) / count, TILE_Y)
        nid = s.node(f"b{b + 1}n{i + 1}", item, spot, size, slot)
        if top:
            s.show(nid)
        else:
            s.reveal(nid, dive.land(at if at is not None else first + 0.3 + 0.15 * i, arrive))
    nodes = "".join(s.parts[mark:])
    del s.parts[mark:]
    # The next floor's line and name draw on while the camera travels to it, so the move has a goal.
    s.cue("draw", f"#{lid}", 0.2 if top else depart + 0.3)
    if not top:
        s.cue("label", f"#{fid}-label", depart + 0.2)
    return f'<div id="{fid}" class="floor" style="top:{b * FLOOR}px" data-layout-allow-overflow>{line}{label}{nodes}</div>'


def _camera(s: Shot, plan: dive.Dive, count: int) -> None:
    """Down one floor per move, then the floors close up while the camera pulls back."""
    for k, depart in enumerate(plan.departs):
        s.move(s.cam, depart, {"y": -k * FLOOR}, {"y": -(k + 1) * FLOOR, "duration": dive.MOVE, "ease": "power2.inOut"})
        blur = {"filter": f"blur({MOVE_BLUR}px)", "duration": dive.MOVE / 2, "ease": "power2.in", "yoyo": True, "repeat": 1}
        s.move(s.cam, depart, {"filter": "blur(0px)"}, blur)
    extent = LINE_Y + (count - 1) * STACKED - LABEL_TOP
    scale = round(STACK_HEIGHT / extent, 3)
    stack_mid = (LABEL_TOP + LINE_Y + (count - 1) * STACKED) / 2
    pulled = {"scale": scale, "y": round(-scale * (stack_mid - 540), 1), "duration": dive.PULL, "ease": "power2.inOut"}
    s.move(s.cam, plan.pull, {"scale": 1, "y": -(count - 1) * FLOOR}, pulled)
    for b in range(1, count):
        floor = f"#{s.id(f'floor{b + 1}')}"
        s.move(floor, plan.pull, {"y": 0}, {"y": -b * (FLOOR - STACKED), "duration": dive.PULL, "ease": "power2.inOut"})
    # Part names were read on their own floors; at stack size they would fall under the type floor.
    names = ", ".join(f"#{s.id(f'floor{b + 1}')} .node-text" for b in range(count))
    s.move(names, plan.pull, {"opacity": 1}, {"opacity": 0, "duration": 0.4, "ease": "power2.in"})


def _feed(s: Shot, line: str, start_y: float, end_y: float, at: float) -> None:
    """The feeding line brightens, then motes rise from it through the layers above, each
    fading in and out on its way, at least once and again while the scene lasts."""
    s.move(f"#{line}", at, {"opacity": 0.6, "strokeWidth": 6}, {"opacity": 1, "strokeWidth": 10, "duration": 0.6, "ease": "power2.out"})
    rise = round(end_y - start_y, 1)
    # A short scene packs the motes closer, so the last one still has a second on screen.
    gap = max(0.0, min(MOTE_GAP, (s.duration - 1.0 - at) / MOTES))
    for i in range(MOTES):
        begin = at + i * gap
        laps = max(1, int((s.duration - begin) // MOTE_RISE))
        x = ITEMS_LEFT + 60 + (i * 0.618 % 1) * (ITEMS_WIDTH - 120)
        mid = s.id(f"mote{i + 1}")
        s.wires.append(f'<circle id="{mid}" class="mote" cx="{x:.0f}" cy="{start_y:g}" r="{MOTE_RADIUS}"/>')
        s.move(f"#{mid}", begin, {"y": 0}, {"y": rise, "duration": MOTE_RISE, "ease": "none", "repeat": laps - 1})
        s.move(f"#{mid}", begin, {"opacity": 0}, {"opacity": 0.85, "duration": MOTE_RISE / 2, "ease": "sine.inOut", "yoyo": True, "repeat": 2 * laps - 1})
