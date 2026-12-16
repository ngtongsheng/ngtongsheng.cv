"""Pad: twelve keys in rows of four inside the box, two knobs clear of the keys, and a press that
lights the key then the knob."""

import pytest

from kit.content import ContentError, Scene, parse
from kit.scenes import build
from kit.scenes.pad import COLUMNS, GRID_LEFT, KEY, KNOB, KNOB_X, KNOB_Y, key_at

BOX = (120, 96, 1800, 984)
KEYS = [{"label": f"K{i}"} for i in range(12)]
KNOBS = [{"label": "Focus", "tag": "Press sends"}, {"label": "Scroll"}]


def test_keys_do_not_touch_and_the_grid_ends_before_the_knobs():
    ks = [key_at(i) for i in range(12)]
    assert len({(k.x, k.y) for k in ks}) == 12
    assert ks[1].x - ks[0].x > KEY and ks[4].y - ks[0].y > KEY
    assert ks[3].x + KEY < KNOB_X - KNOB / 2
    assert ks[-1].y + KEY <= BOX[3] and ks[0].x == GRID_LEFT and COLUMNS == 4


def test_knob_labels_stay_inside_the_box_and_the_knobs_do_not_touch():
    assert KNOB_Y[1] - KNOB_Y[0] > KNOB
    # "Press jumps top": a 15-character 32 px tag, 17 px a character, right of the knob.
    assert KNOB_X + KNOB / 2 + 36 + 15 * 17 <= BOX[2]
    assert KNOB_Y[0] - KNOB / 2 >= BOX[1] and KNOB_Y[1] + KNOB / 2 <= BOX[3]


def test_a_press_lights_the_key_then_the_knob():
    scene = Scene("s3", "pad", "Pick. Next. Find. Top. Bottom. Presses.", {"keys": KEYS, "knobs": KNOBS, "press": {"key": 1, "knob": 0, "say": "presses"}})
    built = build(scene, 14.0)
    lit = [c for c in built.cues if c.effect == "lit"]
    assert [c.target for c in lit] == ["#s3-k2", "#s3-n1-dial"] and lit[0].at < lit[1].at
    assert built.markup.count('class="pad-key"') == 12 and built.markup.count('class="pad-knob"') == 2


@pytest.mark.parametrize("fields", [{"keys": KEYS[:5], "knobs": KNOBS}, {"keys": KEYS, "knobs": KNOBS, "press": {"key": 12, "knob": 0, "say": "x"}}, {"keys": KEYS, "knobs": KNOBS, "press": {"key": 0, "knob": 2, "say": "x"}}])
def test_bad_pads_are_rejected(fields):
    raw = {"slug": "demo", "title": "Demo", "scenes": [{"id": "s1", "kind": "pad", "narration": "Hi.", **fields}]}
    with pytest.raises(ContentError):
        parse(raw)
