"""What every scene builder draws with: a 1920 x 1080 canvas of icon nodes joined by wires.
Coordinates are canvas pixels, so wires and moves line up with the nodes they join.
Every element a cue targets gets an id prefixed with the scene id: the scene root carries
data-composition-id, not an HTML id, so `#sN .x` selectors would match nothing.
Timing follows assets/look.md: a part reveals on the narration word that names it."""

import math
from dataclasses import dataclass
from html import escape

from ..anchors import LAST_SHARE, MIN_GAP, anchor_times
from ..content import Scene
from ..icons import icon
from ..motion import Cue
from ..timeline import scene_duration

FIRST_PART = 1.0
UNIFY_AFTER_LAST = 1.4
UNIFY_BEFORE_END = 2.1
NODE_WIDTH = 360
TILE = {"xl": 240, "lg": 190, "md": 140, "sm": 100}
LABEL_GAP = 18


@dataclass(frozen=True)
class Built:
    markup: str
    cues: list[Cue]


@dataclass(frozen=True)
class Point:
    x: float
    y: float

    def toward(self, other: "Point", distance: float) -> "Point":
        dx, dy = other.x - self.x, other.y - self.y
        length = math.hypot(dx, dy) or 1.0
        return Point(self.x + dx * distance / length, self.y + dy * distance / length)


def say(spec: dict) -> str:
    return spec.get("say", spec["label"])


def words(text: str, cls: str = "w") -> str:
    return " ".join(f'<span class="{cls}">{escape(w)}</span>' for w in text.split())


class Shot:
    def __init__(self, scene: Scene, vo: float):
        self.sid = scene.id
        self.f = scene.fields
        self.narration = scene.narration
        self.vo = vo
        self.duration = scene_duration(vo)
        self.cam = f"#{self.sid}-cam"
        self.cues: list[Cue] = []
        self.wires: list[str] = []
        self.parts: list[str] = []

    def id(self, name: str) -> str:
        return f"{self.sid}-{name}"

    def cue(self, effect: str, target: str, at: float, **opts: object) -> None:
        self.cues.append(Cue(effect, target, round(max(at, 0.0), 3), opts))

    def move(self, target: str, at: float, start: dict, end: dict, immediate: bool = False) -> None:
        """A fromTo with its own vars. Not rendered before `at` unless `immediate`: a pulse or a
        token must keep its CSS state (hidden) until its move starts."""
        self.cue("move", target, at, start=start, end={**end, "immediateRender": immediate})

    def anchors(self, parts: list[str], earliest: float = FIRST_PART, gap: float = MIN_GAP, last_share: float = LAST_SHARE) -> list[float]:
        return anchor_times(self.narration, self.vo, parts, earliest, gap, last_share)

    def node(self, key: str, spec: dict, at: Point, size: str = "md", slot: int = 1, label_side: str = "below") -> str:
        """An icon tile centred on `at` with its label below (or beside it). Returns the node id."""
        self.parts.append(self.node_markup(key, spec, at, size, slot, label_side))
        return self.id(key)

    def node_markup(self, key: str, spec: dict, at: Point, size: str = "md", slot: int = 1, label_side: str = "below") -> str:
        """The node's markup alone, for a node placed inside a group that moves or dims as one;
        `at` is then relative to the group."""
        nid = self.id(key)
        tile = TILE[size]
        tag = f'<p class="tag">{escape(spec["tag"])}</p>' if "tag" in spec else ""
        text = f'<div class="node-text"><p class="label">{escape(spec["label"])}</p>{tag}</div>'
        left = at.x - (tile / 2 if label_side == "right" else NODE_WIDTH / 2)
        return (
            f'<div id="{nid}" class="node node-{size} node-{label_side} slot-{slot}-node" style="left:{left:g}px;top:{at.y - tile / 2:g}px">'
            f'<div id="{nid}-tile" class="tile">{icon(spec["icon"])}</div>{text}</div>'
        )

    def show(self, nid: str, at: float = 0.2) -> None:
        """A node that rides the seam in: only its icon draws on, as the shot lands."""
        self.cue("draw", f"#{nid}-tile .ic > *", at)

    def reveal(self, nid: str, at: float, entrance: str = "pop") -> None:
        self.cue(entrance, f"#{nid}-tile", at)
        self.cue("draw", f"#{nid}-tile .ic > *", at + 0.15)
        self.cue("label", f"#{nid} .node-text", at + 0.35)

    def wire(self, key: str, path: str, cls: str = "wire") -> str:
        wid = self.id(key)
        self.wires.append(f'<path id="{wid}" class="{cls}" d="{path}" pathLength="1"/>')
        return wid

    def line(self, key: str, a: Point, b: Point, cls: str = "wire") -> str:
        return self.wire(key, f"M{a.x:g} {a.y:g} L{b.x:g} {b.y:g}", cls)

    def pulse(self, key: str, a: Point, b: Point, at: float, dur: float = 0.8, slot: int = 1) -> None:
        """A dot that runs from a to b along a straight wire and is gone on arrival."""
        pid = self.id(key)
        self.wires.append(f'<circle id="{pid}" class="pulse pulse-{slot}" cx="{a.x:g}" cy="{a.y:g}" r="9"/>')
        self.move(f"#{pid}", at, {"x": 0, "y": 0, "opacity": 1}, {"x": round(b.x - a.x, 1), "y": round(b.y - a.y, 1), "duration": dur, "ease": "power1.inOut"})
        self.move(f"#{pid}", at + dur, {"opacity": 1}, {"opacity": 0, "duration": 0.15})

    def add(self, markup: str) -> None:
        self.parts.append(markup)

    def tour(self, parts: list[str], times: list[float], scale: float, pull: float, dim: bool = True, until: float = 0.0) -> None:
        """Reframe onto each part as it is named, dimming the ones before it, then pull back.
        `until` holds the pull-back for a beat that comes after the last part is named."""
        for i, (part, at) in enumerate(zip(parts, times, strict=True)):
            self.cue("focus", f"#{part}", at - 0.15, cam=self.cam, scale=scale, pull=pull)
            if dim and i:
                self.cue("dim", ", ".join(f"#{p}" for p in parts[:i]), at)
        last = max(times + [until])
        unify = max(min(last + UNIFY_AFTER_LAST, self.duration - UNIFY_BEFORE_END), last + 0.8)
        self.cue("unify", ", ".join(f"#{p}" for p in parts), unify, cam=self.cam)

    def dolly(self, scale: float = 1.04) -> None:
        """A slow push through the whole scene, for pictures that hold many small moves."""
        self.move(self.cam, 0.0, {"scale": 1}, {"scale": scale, "duration": self.duration, "ease": "none"})

    def canvas(self) -> str:
        svg = f'<svg class="wires" viewBox="0 0 1920 1080" aria-hidden="true">{"".join(self.wires)}</svg>'
        return f'<div class="canvas">{svg}{"".join(self.parts)}</div>'


def tile_edge(centre: Point, toward: Point, size: str, margin: float = 16) -> Point:
    """Where a wire from `centre` toward `toward` leaves a tile of `size`."""
    return centre.toward(toward, TILE[size] / 2 + margin)


def pill(pid: str, at: Point, text: str) -> str:
    """A short label on a wire. The anchor centres it with a static transform; the pill itself is what animates."""
    return f'<div class="pill-anchor" style="left:{at.x:g}px;top:{at.y:g}px"><p id="{pid}" class="pill">{escape(text)}</p></div>'
