"""Fields layout: five full fields sit side by side inside the content box without touching,
and the reader below is wired to every field."""

import pytest

from kit.content import ContentError, Scene, parse
from kit.scenes import build
from kit.scenes.fields import DOT, READER, WIRE_TOP, centres, dot

BOX = (120, 96, 1800, 984)


def test_five_full_fields_fit_side_by_side():
    xs = centres(5)
    grids = [(dot(100, 0, x).x - DOT / 2, dot(100, 99, x).x + DOT / 2) for x in xs]
    assert grids[0][0] >= BOX[0] and grids[-1][1] <= BOX[2]
    assert all(b[0] - a[1] >= 40 for a, b in zip(grids, grids[1:]))
    assert dot(100, 99, xs[0]).y + DOT / 2 < WIRE_TOP < READER.y - 70


def test_one_dot_per_unit_and_a_wire_per_field_into_the_reader():
    fields = [{"value": 40, "label": "Core rules"}, {"value": 14, "label": "Domain files", "slot": 2}]
    scene = Scene("s1", "fields", "Forty core rules. Fourteen domain files.", {"fields": fields, "reader": {"icon": "agent", "label": "Friday"}})
    markup = build(scene, 8.0).markup
    assert markup.count("field-dot dot-1") == 40 and markup.count("field-dot dot-2") == 14
    assert markup.count('class="wire wire-out"') == 2


@pytest.mark.parametrize("value", [0, 101, True])
def test_a_field_holds_1_to_100_dots(value):
    raw = {"slug": "demo", "title": "Demo", "scenes": [{"id": "s1", "kind": "fields", "narration": "Hi.", "fields": [{"value": value, "label": "A"}, {"value": 3, "label": "B"}]}]}
    with pytest.raises(ContentError):
        parse(raw)
