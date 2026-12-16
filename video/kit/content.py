"""Load and validate a video's content JSON: {slug, title, scenes: [...]}."""

import json
import re
from dataclasses import dataclass
from pathlib import Path

from . import icons


class ContentError(ValueError):
    pass


@dataclass(frozen=True)
class Scene:
    id: str
    kind: str
    narration: str
    fields: dict


@dataclass(frozen=True)
class Video:
    slug: str
    title: str
    scenes: list[Scene]


LABEL_WORDS = 4  # on-screen text is a label on the picture, never a sentence


def _text(value: object) -> bool:
    return isinstance(value, str) and value.strip() != ""


def _label(value: object) -> bool:
    return _text(value) and len(value.split()) <= LABEL_WORDS


def _keys(value: object, required: set[str], optional: set[str]) -> bool:
    return isinstance(value, dict) and required <= value.keys() <= required | optional


def _list(value: object, low: int, high: int, check) -> bool:
    return isinstance(value, list) and low <= len(value) <= high and all(check(v) for v in value)


def _node(value: object, extra: frozenset[str] = frozenset()) -> bool:
    """A part of the picture: an icon with a short label, revealed when the voice says `say`
    (default: the label) and optionally a short `tag` under the label."""
    return (
        _keys(value, {"icon", "label"}, {"say", "tag"} | extra)
        and value["icon"] in icons.names()
        and _label(value["label"])
        and all(_text(value[k]) for k in ("say",) if k in value)
        and all(_label(value[k]) for k in ("tag",) if k in value)
    )


def _cue(value: object) -> bool:
    return _keys(value, {"label"}, {"say"}) and _label(value["label"]) and all(_text(value[k]) for k in ("say",) if k in value)


def _satellite(value: object) -> bool:
    return _node(value, frozenset({"out"})) and isinstance(value.get("out", False), bool)


def _step(value: object) -> bool:
    return _node(value, frozenset({"touch"})) and ("touch" not in value or _cue(value["touch"]))


def _layer(value: object) -> bool:
    return (
        _keys(value, {"label", "items"}, {"say", "slot", "feeds"})
        and _label(value["label"])
        and _list(value["items"], 1, 5, _node)
        and value.get("slot", 1) in (1, 2)
        and all(_text(value[k]) for k in ("say", "feeds") if k in value)
    )


def _branch(value: object) -> bool:
    return (
        _node(value, frozenset({"via", "alert"}))
        and all(_label(value[k]) for k in ("via",) if k in value)
        and isinstance(value.get("alert", False), bool)
    )


def _event(value: object) -> bool:
    return (
        _node(value, frozenset({"source", "to", "alert"}))
        and isinstance(value.get("source"), int)
        and value.get("to") in ("me", "ring")
        and isinstance(value.get("alert", False), bool)
    )


def _stat(value: object) -> bool:
    return (
        _keys(value, {"value", "label"}, {"icon", "say"})
        and isinstance(value["value"], int)
        and 0 <= value["value"] <= 999
        and _label(value["label"])
        and value.get("icon", "skill") in icons.names()
    )


def _group(value: object) -> bool:
    # The first stat is drawn as a field of dots, one per unit, so it stays countable.
    return (
        _keys(value, {"label", "stats"}, {"slot"})
        and _label(value["label"])
        and _list(value["stats"], 1, 3, _stat)
        and value["stats"][0]["value"] <= 200
        and value.get("slot", 1) in (1, 2)
    )


def _part(value: object) -> bool:
    """A graph part: a node in a column (0-3) that may depend on earlier parts."""
    return (
        _node(value, frozenset({"col", "after", "alert"}))
        and isinstance(value.get("col"), int)
        and not isinstance(value.get("col"), bool)
        and 0 <= value["col"] <= 3
        and isinstance(value.get("after", []), list)
        and all(isinstance(d, int) and not isinstance(d, bool) for d in value.get("after", []))
        and isinstance(value.get("alert", False), bool)
    )


def _int(value: object, low: int, high: int) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and low <= value <= high


def _field(value: object) -> bool:
    """A store drawn as a field of dots, one per unit (up to 100, so it stays countable)."""
    return (
        _keys(value, {"value", "label"}, {"say", "slot"})
        and _int(value["value"], 1, 100)
        and _label(value["label"])
        and value.get("slot", 1) in (1, 2)
        and all(_text(value[k]) for k in ("say",) if k in value)
    )


CELLS = ("yes", "some", "no", "blank")  # applies / applies partly / left out / the source says nothing


def _row(value: object) -> bool:
    return _node(value, frozenset({"cells"})) and isinstance(value.get("cells"), list) and all(c in CELLS for c in value["cells"])


def _bar(value: object) -> bool:
    return (
        _keys(value, {"label", "value", "cap"}, {"say", "unit"})
        and _label(value["label"])
        and _int(value["cap"], 1, 99999)
        and _int(value["value"], 0, value["cap"])
        and all(_text(value[k]) for k in ("say",) if k in value)
        and all(_label(value[k]) for k in ("unit",) if k in value)
    )


def _trade(value: object) -> bool:
    return _keys(value, {"bar", "new", "fail", "out"}, set()) and _int(value["bar"], 0, 2) and all(_cue(value[k]) for k in ("new", "fail", "out"))


def _lane_step(value: object) -> bool:
    return _node(value, frozenset({"writes"})) and _list(value.get("writes"), 1, 4, lambda v: _int(v, 0, 3))


def _crash(value: object) -> bool:
    return _keys(value, {"after", "label"}, {"say"}) and _int(value["after"], 0, 5) and _cue({k: v for k, v in value.items() if k != "after"})


def _tree_part(value: object) -> bool:
    return _node(value, frozenset({"parent"})) and (value.get("parent") is None or _int(value["parent"], 0, 99))


def _input(value: object) -> bool:
    return _node(value, frozenset({"alert"})) and isinstance(value.get("alert", False), bool)


def _stop(value: object) -> bool:
    return _keys(value, {"index", "label"}, {"say"}) and _int(value["index"], 0, 5) and _cue({k: v for k, v in value.items() if k != "index"})


def _knob(value: object) -> bool:
    return _keys(value, {"label"}, {"tag", "say"}) and _label(value["label"]) and all(_label(value[k]) for k in ("tag",) if k in value) and all(_text(value[k]) for k in ("say",) if k in value)


def _press(value: object) -> bool:
    return _keys(value, {"key", "knob", "say"}, set()) and _int(value["key"], 0, 11) and _int(value["knob"], 0, 1) and _text(value["say"])


def _case(value: object) -> bool:
    """A dotgrid row: a label, a count of dots per column, and the slot colour of its dots."""
    return (
        _keys(value, {"label", "cells"}, {"say", "slot"})
        and _label(value["label"])
        and _list(value["cells"], 2, 5, lambda c: _int(c, 0, 3))
        and value.get("slot", 1) in (1, 2)
        and all(_text(value[k]) for k in ("say",) if k in value)
    )


def _span(value: object) -> bool:
    """A stretch of the 24-hour day: hours from-to, wrapping past midnight."""
    return _keys(value, {"label", "from", "to"}, {"say"}) and _cue({k: v for k, v in value.items() if k in ("label", "say")}) and _int(value["from"], 0, 23) and _int(value["to"], 0, 23) and value["from"] != value["to"]


def _nodes(low: int, high: int):
    return lambda v: _list(v, low, high, _node)


# kind -> {field: (required, check, what the check expects)}
NODE = "{icon, label (<= 4 words), say?, tag?}"
KINDS: dict[str, dict[str, tuple[bool, object, str]]] = {
    "title": {"heading": (True, _label, "<= 4 words"), "stack": (False, _nodes(1, 3), f"1-3 {NODE}")},
    "hub": {"center": (True, _node, NODE), "satellites": (True, lambda v: _list(v, 3, 8, _satellite), f"3-8 {NODE} with out?")},
    "layers": {"layers": (True, lambda v: _list(v, 2, 4, _layer), f"2-4 {{label, items: 1-5 {NODE}, say?, slot?: 1|2, feeds?: say text}}")},
    "flow": {
        "steps": (True, lambda v: _list(v, 2, 6, _step), f"2-6 {NODE} with touch?: {{label, say?}}"),
        "me": (False, _node, NODE),
        "loop": (False, _cue, "{label, say?}"),
    },
    "fork": {
        "source": (True, _node, NODE),
        "gate": (False, _node, NODE),
        "branches": (True, lambda v: _list(v, 2, 4, _branch), f"2-4 {NODE} with via?: <= 4 words, alert?"),
    },
    "loop": {
        "ring": (True, _nodes(2, 4), f"2-4 {NODE}"),
        "label": (True, _label, "<= 4 words"),
        "me": (True, _node, NODE),
        "events": (True, lambda v: _list(v, 1, 4, _event), f"1-4 {NODE} with source: ring index, to: me|ring, alert?"),
    },
    "tally": {
        "left": (True, _group, "{label, stats: 1-3 {value, label, icon?, say?}, slot?}"),
        "right": (True, _group, "{label, stats: 1-3 {value, label, icon?, say?}, slot?}"),
        "caller": (False, _node, NODE),
    },
    "graph": {"nodes": (True, lambda v: _list(v, 2, 8, _part), f"2-8 {NODE} with col: 0-3, after?: [earlier indices], alert?")},
    "fields": {
        "fields": (True, lambda v: _list(v, 2, 5, _field), "2-5 {value: 1-100, label, say?, slot?: 1|2}"),
        "reader": (False, _node, NODE),
    },
    "matrix": {
        "columns": (True, _nodes(2, 5), f"2-5 {NODE}"),
        "rows": (True, lambda v: _list(v, 2, 4, _row), f"2-4 {NODE} with cells: one of {'|'.join(CELLS)} per column"),
    },
    "meter": {
        "bars": (True, lambda v: _list(v, 1, 3, _bar), "1-3 {label, value, cap (value <= cap), say?, unit?}"),
        "trade": (False, _trade, "{bar: index, new, fail, out: {label, say?}}"),
    },
    "lanes": {
        "lanes": (True, _nodes(2, 4), f"2-4 {NODE}"),
        "steps": (True, lambda v: _list(v, 2, 7, _lane_step), f"2-7 {NODE} with writes: [lane indices]"),
        "crash": (False, _crash, "{after: step index, label, say?}"),
    },
    "converge": {
        "sources": (True, _nodes(2, 4), f"2-4 {NODE}"),
        "join": (True, _node, NODE),
        "onward": (False, _nodes(1, 2), f"1-2 {NODE}"),
        "refuse": (False, _node, NODE),
    },
    "tree": {"nodes": (True, lambda v: _list(v, 3, 9, _tree_part), f"3-9 {NODE} with parent: earlier node index (none for the first)")},
    "cascade": {
        "states": (True, _nodes(3, 6), f"3-6 {NODE}"),
        "inputs": (False, lambda v: _list(v, 1, 3, _input), f"1-3 {NODE} with alert?"),
        "stop": (False, _stop, "{index: state, label, say?}"),
    },
    "pad": {
        "keys": (True, lambda v: _list(v, 4, 12, _cue) and len(v) % 4 == 0, "4, 8 or 12 {label, say?}, four to a row"),
        "knobs": (True, lambda v: _list(v, 1, 2, _knob), "1-2 {label, tag?, say?}"),
        "press": (False, _press, "{key: index, knob: index, say}"),
    },
    "dotgrid": {
        "total": (True, _label, "<= 4 words"),
        "columns": (True, _nodes(2, 5), f"2-5 {NODE}"),
        "rows": (True, lambda v: _list(v, 2, 9, _case), "2-9 {label, cells: 0-3 dots per column, say?, slot?: 1|2}"),
    },
    "dial": {
        "conditions": (True, _nodes(2, 4), f"2-4 {NODE}"),
        "result": (True, _node, NODE),
        "quiet": (True, _span, "{label, from: hour 0-23, to: hour 0-23, say?}"),
        "open": (True, _cue, "{label, say?}"),
    },
    "close": {"pair": (True, _nodes(2, 2), f"2 {NODE}"), "next": (False, _nodes(1, 5), f"1-5 {NODE}")},
}


def _cross_check(sid: str, kind: str, fields: dict) -> None:
    if kind == "flow" and any("touch" in s for s in fields["steps"]) and "me" not in fields:
        raise ContentError(f"scene {sid}: a flow with touch points needs 'me'")
    if kind == "loop" and any(e["source"] >= len(fields["ring"]) for e in fields["events"]):
        raise ContentError(f"scene {sid}: an event's source must index into 'ring'")
    if kind == "matrix" and any(len(r["cells"]) != len(fields["columns"]) for r in fields["rows"]):
        raise ContentError(f"scene {sid}: each row needs one cell per column")
    if kind == "meter" and "trade" in fields and fields["trade"]["bar"] >= len(fields["bars"]):
        raise ContentError(f"scene {sid}: the trade's bar must index into 'bars'")
    if kind == "lanes":
        if any(w >= len(fields["lanes"]) for step in fields["steps"] for w in step["writes"]):
            raise ContentError(f"scene {sid}: a step writes only to a lane in 'lanes'")
        if "crash" in fields and fields["crash"]["after"] >= len(fields["steps"]) - 1:
            raise ContentError(f"scene {sid}: a crash falls between two steps")
    if kind == "graph":
        parts = fields["nodes"]
        for i, part in enumerate(parts):
            if any(not 0 <= d < i or parts[d]["col"] >= part["col"] for d in part.get("after", [])):
                raise ContentError(f"scene {sid}: node {i + 1} may only depend on earlier nodes in a column to its left")
        cols = [p["col"] for p in parts]
        if any(cols.count(c) > 3 for c in set(cols)):
            raise ContentError(f"scene {sid}: a graph column holds at most 3 nodes")


def _cross_check_picture(sid: str, kind: str, fields: dict) -> None:
    if kind == "tree":
        parts = fields["nodes"]
        if parts[0].get("parent") is not None:
            raise ContentError(f"scene {sid}: the first tree node is the root and has no parent")
        for i, part in enumerate(parts[1:], 1):
            if not isinstance(part.get("parent"), int) or part["parent"] >= i:
                raise ContentError(f"scene {sid}: tree node {i + 1} needs a parent among the nodes before it")
        depth: list[int] = []
        for part in parts:
            depth.append(0 if part.get("parent") is None else depth[part["parent"]] + 1)
        if max(depth) > 3:
            raise ContentError(f"scene {sid}: a tree is at most 4 levels deep")
        if any(depth.count(d) > 3 for d in set(depth)):
            raise ContentError(f"scene {sid}: a tree level holds at most 3 parts")
    if kind == "cascade" and "stop" in fields and fields["stop"]["index"] >= len(fields["states"]):
        raise ContentError(f"scene {sid}: the stop must index into 'states'")
    if kind == "pad" and "press" in fields and (fields["press"]["key"] >= len(fields["keys"]) or fields["press"]["knob"] >= len(fields["knobs"])):
        raise ContentError(f"scene {sid}: the press must index into 'keys' and 'knobs'")
    if kind == "dotgrid" and any(len(r["cells"]) != len(fields["columns"]) for r in fields["rows"]):
        raise ContentError(f"scene {sid}: each row needs one count per column")


SCENE_ID = re.compile(r"^s[0-9]+$")
SLUG = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")


def _scene(raw: object, index: int, seen: set[str]) -> Scene:
    if not isinstance(raw, dict):
        raise ContentError(f"scene #{index + 1}: must be an object")
    sid = raw.get("id")
    if not isinstance(sid, str) or not SCENE_ID.match(sid):
        raise ContentError(f"scene #{index + 1}: id must look like s1, s2, ...")
    if sid in seen:
        raise ContentError(f"scene {sid}: duplicate id")
    kind = raw.get("kind")
    if kind not in KINDS:
        raise ContentError(f"scene {sid}: unknown kind {kind!r}; expected one of {sorted(KINDS)}")
    if not _text(raw.get("narration")):
        raise ContentError(f"scene {sid}: narration is required")
    spec = KINDS[kind]
    fields = {k: v for k, v in raw.items() if k not in ("id", "kind", "narration")}
    for name in fields:
        if name not in spec:
            raise ContentError(f"scene {sid}: unknown field {name!r} for kind {kind}")
    for name, (required, check, expects) in spec.items():
        if name not in fields:
            if required:
                raise ContentError(f"scene {sid}: {kind} needs {name!r} ({expects})")
        elif not check(fields[name]):
            raise ContentError(f"scene {sid}: {name!r} must be {expects}")
    _cross_check(sid, kind, fields)
    _cross_check_picture(sid, kind, fields)
    return Scene(sid, kind, raw["narration"].strip(), fields)


def parse(raw: object) -> Video:
    if not isinstance(raw, dict):
        raise ContentError("content must be an object")
    slug, title, scenes = raw.get("slug"), raw.get("title"), raw.get("scenes")
    if not isinstance(slug, str) or not SLUG.match(slug):
        raise ContentError("slug must be kebab-case")
    if not _text(title):
        raise ContentError("title is required")
    if not isinstance(scenes, list) or not scenes:
        raise ContentError("scenes must be a non-empty list")
    seen: set[str] = set()
    parsed = []
    for i, s in enumerate(scenes):
        scene = _scene(s, i, seen)
        seen.add(scene.id)
        parsed.append(scene)
    return Video(slug, title, parsed)


def load(path: Path) -> Video:
    return parse(json.loads(path.read_text(encoding="utf-8")))
