"""Pad: a small programmable keypad, keys in rows and two knobs beside them. The blank keys and knobs are
there from the first frame; a row of keys gets its labels as the voice names its first key (the
others follow 0.15 s apart) and a knob turns as its label lands.
An optional `press` lights one key and then a knob: the two presses that make an answer."""

from html import escape

from .base import Point, Shot, say

KEY = 172
KEY_GAP = 24
COLUMNS = 4
GRID_LEFT, GRID_TOP = 245, 255
KNOB_X = 1360
KNOB_Y = (390, 690)
KNOB = 190
STAGGER = 0.15


def key_at(i: int) -> Point:
    """Top-left of key i in canvas pixels."""
    return Point(GRID_LEFT + (i % COLUMNS) * (KEY + KEY_GAP), GRID_TOP + (i // COLUMNS) * (KEY + KEY_GAP))


def build(s: Shot) -> str:
    keys, knobs, press = s.f["keys"], s.f["knobs"], s.f.get("press")
    rows = len(keys) // COLUMNS
    firsts = [keys[r * COLUMNS] for r in range(rows)]
    named = [say(k) for k in firsts] + [say(k) for k in knobs] + ([press["say"]] if press else [])
    times = s.anchors(named, gap=0.7)
    row_times, knob_times = times[:rows], times[rows : rows + len(knobs)]
    ids = []
    for r, at in enumerate(row_times):
        rid = s.id(f"row{r + 1}")
        top = key_at(r * COLUMNS).y
        inner = []
        for c in range(COLUMNS):
            i = r * COLUMNS + c
            kid = s.id(f"k{i + 1}")
            inner.append(f'<div id="{kid}" class="pad-key" style="left:{key_at(i).x:g}px;top:0;width:{KEY}px;height:{KEY}px"><p class="pad-key-label">{escape(keys[i]["label"])}</p></div>')
            s.cue("label", f"#{kid} .pad-key-label", at + STAGGER * c)
        s.add(f'<div id="{rid}" class="group" style="left:0;top:{top:g}px;width:1920px;height:{KEY}px">{"".join(inner)}</div>')
        ids.append(rid)
    for j, (knob, y, at) in enumerate(zip(knobs, KNOB_Y, knob_times, strict=True)):
        kid = s.id(f"n{j + 1}")
        tag = f'<p class="tag">{escape(knob["tag"])}</p>' if "tag" in knob else ""
        s.add(
            f'<div id="{kid}" class="group" style="left:{KNOB_X - KNOB / 2:g}px;top:{y - KNOB / 2:g}px;width:{KNOB + 520}px;height:{KNOB}px">'
            f'<div id="{kid}-dial" class="pad-knob" style="width:{KNOB}px;height:{KNOB}px"><span class="pad-notch"></span></div>'
            f'<div class="pad-knob-text" style="left:{KNOB + 36}px"><p class="label">{escape(knob["label"])}</p>{tag}</div></div>'
        )
        s.cue("label", f"#{kid} .pad-knob-text", at + 0.3)
        s.move(f"#{kid}-dial", at + 0.1, {"rotation": 0}, {"rotation": 40, "duration": 1.0, "ease": "power2.out"})
        ids.append(kid)
    if press:
        at = times[-1]
        key, knob = press["key"], press["knob"]
        s.cue("lit", f"#{s.id(f'k{key + 1}')}", at)
        s.cue("lit", f"#{s.id(f'n{knob + 1}')}-dial", at + 0.8)
    s.tour(ids, row_times + knob_times, scale=1.03, pull=0.2, until=times[-1] + 1.0)
    return s.canvas()
