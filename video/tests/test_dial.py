"""Dial: the 24-hour ring and its pills stay inside the box, the arcs split the day at the quiet
hours, and the conditions wire into the result."""

import pytest

from kit.content import ContentError, Scene, parse
from kit.scenes import build
from kit.scenes.dial import CENTRE, CONDITION_PITCH, PILL_OUT, RADIUS, arc, conditions_at, hour_point

BOX = (120, 96, 1800, 984)


def node(label, **more):
    return {"icon": "check", "label": label, **more}


def test_noon_is_at_the_top_and_midnight_at_the_bottom():
    top, bottom, right = hour_point(12), hour_point(0), hour_point(18)
    assert (round(top.x), round(top.y)) == (CENTRE.x, CENTRE.y - RADIUS)
    assert (round(bottom.x), round(bottom.y)) == (CENTRE.x, CENTRE.y + RADIUS)
    assert round(right.x) == CENTRE.x + RADIUS


def test_the_ring_and_its_pills_stay_inside_the_box():
    assert CENTRE.y - RADIUS - PILL_OUT - 30 >= BOX[1] and CENTRE.y + RADIUS + PILL_OUT + 30 <= BOX[3]
    assert CENTRE.x + RADIUS <= BOX[2] and CENTRE.x - RADIUS - 190 > conditions_at(2)[0].x + 180


@pytest.mark.parametrize("n", [2, 3, 4])
def test_conditions_clear_each_other_and_the_box(n):
    ys = [p.y for p in conditions_at(n)]
    assert min(b - a for a, b in zip(ys, ys[1:])) >= (50 + 18 + 35 + 6 + 35 if n == 4 else 140)
    assert ys[0] >= BOX[1] + 70 and ys[-1] + 120 <= BOX[3]
    assert CONDITION_PITCH[n]


def test_an_arc_past_half_the_day_takes_the_long_way_round():
    assert " 0 1 1 " in arc(20, 12) and " 0 0 1 " in arc(20, 4)  # 16 h long arc; 8 h short arc, both clockwise
    assert arc(20, 8).endswith(f"{hour_point(8).x:.1f} {hour_point(8).y:.1f}")


def test_the_scene_draws_both_arcs_and_one_wire_per_condition():
    fields = {"conditions": [node("No watch"), node("No question"), node("MRs finished")], "result": node("Closes itself"), "quiet": {"label": "20:00 to 08:00", "from": 20, "to": 8}, "open": {"label": "Closes here"}}
    markup = build(Scene("s4", "dial", "Closes. No watch. No question. MRs finished. Quiet. Closes here.", fields), 14.0).markup
    assert 'id="s4-quiet" class="wire wire-alert dial-arc"' in markup and 'id="s4-open" class="wire wire-out dial-arc"' in markup
    assert all(f'id="s4-w{i}" class="wire"' in markup for i in (1, 2, 3))


def test_a_quiet_span_needs_two_different_hours():
    scene = {"id": "s1", "kind": "dial", "narration": "Hi.", "conditions": [node("A"), node("B")], "result": node("C"), "open": {"label": "Open"}}
    for span in ({"label": "Night", "from": 8, "to": 8}, {"label": "Night", "from": 8, "to": 24}):
        with pytest.raises(ContentError):
            parse({"slug": "demo", "title": "Demo", "scenes": [{**scene, "quiet": span}]})
