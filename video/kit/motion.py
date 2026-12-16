"""The motion grammar of assets/look.md as GSAP calls. A scene builder emits Cues; this
module turns each into one line of the scene's timeline script. Camera moves that need
the laid-out geometry call the helpers in assets/motion.js (window.kit)."""

import json
from dataclasses import dataclass, field

LINE = "#2a2e3a"  # --line
SLOT = {1: "#4a8fd6", 2: "#d9773a"}  # --slot-1, --slot-2

# Seam timings in seconds: (exit length, entrance length). Values from look.md.
EXIT = {"push": 0.45, "whip": 0.32, "dip": 0.1}
FINAL_FADE = 0.6

# Element entrances: from-vars, to-vars. Durations and eases by role (look.md "Type motion").
ENTRANCES = {
    "words": ({"opacity": 0, "filter": "blur(8px)"}, {"opacity": 1, "filter": "blur(0px)", "duration": 0.32, "ease": "power2.out", "stagger": 0.067}),
    "pop": ({"opacity": 0, "scale": 0.6, "filter": "blur(8px)"}, {"opacity": 1, "scale": 1, "filter": "blur(0px)", "duration": 0.6, "ease": "expo.out"}),
    "drop": ({"opacity": 0, "y": -70, "filter": "blur(8px)"}, {"opacity": 1, "y": 0, "filter": "blur(0px)", "duration": 0.7, "ease": "expo.out"}),
    "draw": ({"strokeDashoffset": 1}, {"strokeDashoffset": 0, "duration": 0.7, "ease": "power2.inOut", "stagger": 0.08}),
    "label": ({"opacity": 0, "filter": "blur(6px)"}, {"opacity": 1, "filter": "blur(0px)", "duration": 0.4, "ease": "power2.out"}),
    # Dot fields wait as faint ghosts from the first frame, so a tally never opens on labels alone.
    "dots": ({"opacity": 0.14, "scale": 0.6}, {"opacity": 1, "scale": 1, "duration": 0.3, "ease": "back.out(2)", "stagger": {"amount": 0.9}}),
    "from-left": ({"opacity": 0, "x": -70, "filter": "blur(10px)"}, {"opacity": 1, "x": 0, "filter": "blur(0px)", "duration": 0.7, "ease": "expo.out"}),
    "from-right": ({"opacity": 0, "x": 70, "filter": "blur(10px)"}, {"opacity": 1, "x": 0, "filter": "blur(0px)", "duration": 0.7, "ease": "expo.out"}),
}

# The shot wrapper's seam moves: (from-vars, to-vars) for entrances, to-vars for exits.
SHOT_IN = {
    "push": ({"scale": 0.86, "opacity": 0, "filter": "blur(12px)"}, {"scale": 1, "opacity": 1, "filter": "blur(0px)", "duration": 0.75, "ease": "expo.out"}),
    "whip": ({"x": 280, "opacity": 0, "filter": "blur(16px)"}, {"x": 0, "opacity": 1, "filter": "blur(0px)", "duration": 0.6, "ease": "expo.out"}),
    "dip": ({"opacity": 0, "filter": "blur(10px)"}, {"opacity": 1, "filter": "blur(0px)", "duration": 0.5, "ease": "expo.out"}),
}
SHOT_OUT = {
    "push": {"scale": 1.32, "opacity": 0, "filter": "blur(14px)", "duration": EXIT["push"], "ease": "power3.in"},
    "whip": {"x": -280, "opacity": 0, "filter": "blur(16px)", "duration": EXIT["whip"], "ease": "power3.in"},
    # A dip is the stage's 3-frame darkening (blocks/lens.html) and a hard cut; the shot holds.
    "end": {"opacity": 0, "duration": FINAL_FADE, "ease": "power2.in"},
}


@dataclass(frozen=True)
class Cue:
    """One timeline event. `target` is a CSS selector; `opts` feed the effect."""

    effect: str
    target: str
    at: float
    opts: dict = field(default_factory=dict)


def seam_kinds(scene_count: int) -> list[str]:
    """Kinds of the seams between scenes: push and whip alternate; the seam into the
    closing scene is a dip, so the ending reads as a change of register."""
    seams = ["push" if i % 2 == 0 else "whip" for i in range(scene_count - 1)]
    if len(seams) >= 2:
        seams[-1] = "dip"
    return seams


def _js(value: object) -> str:
    return json.dumps(value)


def _line(cue: Cue) -> str:
    sel, at, o = _js(cue.target), f"{cue.at:g}", cue.opts
    if cue.effect in ENTRANCES:
        start, end = ENTRANCES[cue.effect]
        return f"tl.fromTo({sel}, {_js(start)}, {_js(end)}, {at});"
    if cue.effect == "shot-in":
        start, end = SHOT_IN[o["kind"]]
        return f"tl.fromTo({sel}, {_js(start)}, {_js(end)}, {at});"
    if cue.effect == "shot-out":
        return f"tl.to({sel}, {_js(SHOT_OUT[o['kind']])}, {at});"
    if cue.effect == "move":
        # A one-off move with its own vars: tokens, pulses, travelling nodes, the slow dolly.
        return f"tl.fromTo({sel}, {_js(o['start'])}, {_js(o['end'])}, {at});"
    if cue.effect == "lit":
        color = SLOT[o.get("slot", 1)]
        return f'tl.to({sel}, {{"borderColor": "{color}", "duration": 0.3, "ease": "power2.out"}}, {at});'
    if cue.effect == "unlit":
        return f'tl.to({sel}, {{"borderColor": "{LINE}", "duration": 0.5, "ease": "power2.inOut"}}, {at});'
    if cue.effect == "dim":
        return f'tl.to({sel}, {{"opacity": 0.38, "duration": 0.45, "ease": "power2.inOut"}}, {at});'
    if cue.effect == "focus":
        return f"kit.frame(tl, {_js(o['cam'])}, {sel}, {at}, {o['scale']}, {o['pull']});"
    if cue.effect == "unify":
        return f"kit.unify(tl, {_js(o['cam'])}, {sel}, {at});"
    if cue.effect == "count":
        return f"kit.count(tl, {sel}, {at});"
    if cue.effect == "build":
        return f"kit.centerBuild(tl, {sel}, {at});"
    raise ValueError(f"unknown effect {cue.effect!r}")


def timeline_lines(cues: list[Cue]) -> list[str]:
    return [_line(c) for c in sorted(cues, key=lambda c: c.at)]
