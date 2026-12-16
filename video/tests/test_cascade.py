"""Cascade: gates stacked inside the box in order, the token landing on its own gate, the states
below it dimmed, and a refused input whose wire stops short."""

import pytest

from kit.content import ContentError, Scene, parse
from kit.scenes import build
from kit.scenes.cascade import PILL_AT, RAIL_TOP, ROW_FIRST, ROW_PITCH, rows_y

BOX = (120, 96, 1800, 984)


def node(label, **more):
    return {"icon": "check", "label": label, **more}


STATES = [node(n) for n in ("Need", "Work", "Done", "Task", "Wait", "Idle")]


def test_six_gates_fit_below_the_pill_and_inside_the_box():
    ys = rows_y(6)
    assert ys[0] == ROW_FIRST and ys[-1] + 50 <= BOX[3] and ys[0] - 50 > RAIL_TOP
    assert PILL_AT.y - 30 >= BOX[1]
    assert ROW_PITCH >= 100 + 14  # tiles do not touch


def test_the_token_lands_on_its_state_and_only_the_states_below_it_dim():
    fields = {"states": STATES, "stop": {"index": 3, "label": "Waiting on me", "say": "reason"}}
    built = build(Scene("s2", "cascade", "Need. Work. Done. Task. Wait. Idle. Reason.", fields), 14.0)
    lit = [c for c in built.cues if c.effect == "lit"]
    dims = [c for c in built.cues if c.effect == "dim"]
    assert [c.target for c in lit if "-g4-" in c.target] == ["#s2-g4-tile"]
    assert len(dims) == 1 and "s2-g5-tile" in dims[0].target and "s2-g6-tile" in dims[0].target and "g4" not in dims[0].target


def test_a_refused_input_stops_halfway_and_a_fed_one_reaches_the_rail():
    fields = {"states": STATES, "inputs": [node("Facts"), node("Prose", alert=True)]}
    markup = build(Scene("s2", "cascade", "Facts. Prose. Need. Work. Done. Task. Wait. Idle.", fields), 14.0).markup
    full = markup.split('id="s2-wi1"')[1].split('d="')[1].split('"')[0]
    cut = markup.split('id="s2-wi2" class="wire wire-alert"')[1].split('d="')[1].split('"')[0]
    start, end = (lambda d: [float(v) for v in d.split("L")[0][1:].split()]), (lambda d: [float(v) for v in d.split("L")[1].split()])
    assert end(full) == [900, 200] and end(cut)[0] < 900
    assert end(cut)[1] == start(cut)[1]  # level: it never crosses the label of an input above


def test_a_stop_must_name_a_state():
    raw = {"slug": "demo", "title": "Demo", "scenes": [{"id": "s1", "kind": "cascade", "narration": "Hi.", "states": STATES[:3], "stop": {"index": 3, "label": "X"}}]}
    with pytest.raises(ContentError):
        parse(raw)
