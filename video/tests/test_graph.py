"""Graph layout and wiring: columns of at most 3 parts stay inside the content box with
their labels clear, and every dependency is drawn as a wire into the part that needs it."""

import pytest

from kit.content import ContentError, Scene, parse
from kit.scenes import build
from kit.scenes.base import LABEL_GAP, TILE
from kit.scenes.graph import spots

BOX = (120, 96, 1800, 984)
LABEL_AND_TAG = 46 * 2


def part(label, col, after=None, **extra):
    spec = {"icon": "plan", "label": label, "tag": "Status", "col": col, **extra}
    return {**spec, "after": after} if after is not None else spec


@pytest.mark.parametrize("rows", [1, 2, 3])
def test_a_full_column_fits_the_box_with_labels_clear_of_the_next_tile(rows):
    ys = [p.y for p in spots([0] * rows)]
    half = TILE["md"] / 2
    assert ys[0] - half >= BOX[1]
    assert ys[-1] + half + LABEL_GAP + LABEL_AND_TAG <= BOX[3]
    assert all(b - a >= TILE["md"] + LABEL_GAP + LABEL_AND_TAG for a, b in zip(ys, ys[1:]))


def test_columns_spread_left_to_right_inside_the_box():
    xs = [p.x for p in spots([0, 1, 2, 3])]
    assert xs == sorted(xs) and xs[0] - 180 >= BOX[0] and xs[-1] + 180 <= BOX[2]


def test_each_dependency_becomes_a_wire_and_an_alert_wears_the_second_slot():
    nodes = [part("Loop 1", 0), part("Loop 2", 0), part("Loop 3", 1, [0, 1], alert=True)]
    markup = build(Scene("s2", "graph", "Loop 1. Loop 2. Loop 3 needs both.", {"nodes": nodes}), 8.0).markup
    assert markup.count('class="wire wire-alert"') == 2
    assert 'id="s2-n3" class="node node-md node-below slot-2-node"' in markup


@pytest.mark.parametrize(
    "nodes",
    [
        [part("A", 0), part("B", 0, [1])],  # depends on itself
        [part("A", 1), part("B", 0, [0])],  # depends on a part to its right
        [part("A", 0), part("B", 0), part("C", 0), part("D", 0)],  # 4 in one column
    ],
)
def test_bad_graphs_are_rejected(nodes):
    raw = {"slug": "demo", "title": "Demo", "scenes": [{"id": "s1", "kind": "graph", "narration": "Hi.", "nodes": nodes}]}
    with pytest.raises(ContentError):
        parse(raw)
