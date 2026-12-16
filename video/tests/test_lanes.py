"""Lanes: a row mark wherever a step writes, steps spread inside the box, and a crash that
falls between two steps."""

import pytest

from kit.content import ContentError, Scene, parse
from kit.scenes import build
from kit.scenes.lanes import LANE_BOTTOM, STEP_LEFT, STEP_RIGHT, steps_x

BOX = (120, 96, 1800, 984)
LANES = [{"icon": "graph", "label": "graph.json"}, {"icon": "journal", "label": "Journal"}, {"icon": "git", "label": "Git"}]


def step(label, writes):
    return {"icon": "plan", "label": label, "writes": writes}


def test_seven_steps_leave_room_for_a_seven_character_label():
    xs = steps_x(7)
    assert xs[0] == STEP_LEFT and xs[-1] == STEP_RIGHT <= BOX[2] - 60
    assert min(b - a for a, b in zip(xs, xs[1:])) >= 7 * 19 + 30
    assert LANE_BOTTOM + 95 + 30 <= BOX[3]


def test_each_write_leaves_one_mark_and_a_crash_draws_its_line():
    steps = [step("Doing", [0, 1]), step("Commit", [1, 2]), step("Done", [0, 1])]
    scene = Scene("s2", "lanes", "Doing. Commit. Done. Crash here.", {"lanes": LANES, "steps": steps, "crash": {"after": 1, "label": "Crash here"}})
    markup = build(scene, 10.0).markup
    assert markup.count('class="lane-mark"') == 6
    assert 'id="s2-s2-m3"' in markup and 'id="s2-s1-m3"' not in markup
    assert 'id="s2-crash" class="wire wire-alert"' in markup


@pytest.mark.parametrize(
    "fields",
    [
        {"steps": [step("A", [3]), step("B", [0])]},  # no fourth lane
        {"steps": [step("A", [0]), step("B", [0])], "crash": {"after": 1, "label": "Crash"}},  # after the last step
    ],
)
def test_bad_lanes_are_rejected(fields):
    raw = {"slug": "demo", "title": "Demo", "scenes": [{"id": "s1", "kind": "lanes", "narration": "Hi.", "lanes": LANES, **fields}]}
    with pytest.raises(ContentError):
        parse(raw)
