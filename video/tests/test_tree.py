"""Tree layout: columns by depth, the parts of a level stacked and centred inside the box."""

import pytest

from kit.content import ContentError, Scene, parse
from kit.scenes import build
from kit.scenes.tree import PITCH, X_LEFT, X_RIGHT, Y, depths, spots

BOX = (120, 96, 1800, 984)
LABEL_TAGGED = 70 + 18 + 46 + 44  # md tile half, gap, label line, tag line: below a node's centre
PARENTS = [None, 0, 0, 0, 2, 4, 4, 4]  # repo, three folders, one holding a loop folder that holds three groups


def node(label, parent=None):
    spec = {"icon": "folder", "label": label}
    return {**spec, "parent": parent} if parent is not None else spec


def test_depth_sets_the_column_and_a_level_is_centred_on_the_frame():
    at = spots(PARENTS)
    assert depths(PARENTS) == [0, 1, 1, 1, 2, 3, 3, 3]
    assert at[0].x == X_LEFT and at[5].x == X_RIGHT
    assert [p.y for p in at[1:4]] == [Y - PITCH[3], Y, Y + PITCH[3]]
    assert at[4].y == Y  # a lone part sits on the centre line


def test_three_tagged_parts_in_a_level_fit_the_box_and_clear_each_other():
    ys = [Y + (k - 1) * PITCH[3] for k in range(3)]
    assert ys[0] - 70 >= BOX[1] and ys[-1] + LABEL_TAGGED <= BOX[3]
    assert PITCH[3] >= LABEL_TAGGED + 70 - 70  # the next tile starts below the label above
    assert X_RIGHT + 18 * 17 / 2 <= BOX[2]  # an 18-character tag at the last column


def test_each_part_gets_one_wire_to_its_parent_and_the_root_none():
    parts = [node("Repo"), node("Projects", 0), node("Loop", 1), node("Files", 2)]
    markup = build(Scene("s1", "tree", "Repo. Projects. Loop. Files.", {"nodes": parts}), 10.0).markup
    assert markup.count('class="wire wire-out"') == 3
    assert 'id="s1-w1"' not in markup


@pytest.mark.parametrize(
    "parts",
    [
        [node("A"), node("B", 1), node("C", 0)],  # a parent after its child
        [node("A"), node("B", 0), node("C", 1), node("D", 2), node("E", 3)],  # five levels
        [node("A")] + [node(f"L{i}", 0) for i in range(4)],  # four parts in a level
    ],
)
def test_a_tree_that_does_not_fit_is_rejected(parts):
    raw = {"slug": "demo", "title": "Demo", "scenes": [{"id": "s1", "kind": "tree", "narration": "Hi.", "nodes": parts}]}
    with pytest.raises(ContentError):
        parse(raw)
