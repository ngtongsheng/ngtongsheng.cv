"""Converge: sources stacked clear of each other, one wire per source into the join, the
refusal drawn in the second slot colour."""

import pytest

from kit.content import ContentError, Scene, parse
from kit.scenes import build
from kit.scenes.converge import JOIN, ONWARD_X, REFUSE, SOURCE_X, source_size, sources_at

BOX = (120, 96, 1800, 984)


def node(label, **more):
    return {"icon": "person", "label": label, **more}


@pytest.mark.parametrize("n", [2, 3, 4])
def test_sources_stay_inside_the_box_with_room_for_a_tagged_label(n):
    ys = [p.y for p in sources_at(n)]
    half, text = (50, 18 + 35 + 6 + 35) if source_size(n) == "sm" else (70, 18 + 46 + 44)  # tile half; gap, label, tag
    assert ys[0] - half >= BOX[1] and ys[-1] + half + text <= BOX[3]
    assert min(b - a for a, b in zip(ys, ys[1:])) >= half * 2 + text
    # A 17-character label (38 px, 21 px a character) stays inside the left edge.
    assert SOURCE_X - 17 * 21 / 2 >= BOX[0]


def test_what_follows_the_join_clears_it_and_the_refusal_sits_under_the_chain():
    assert JOIN.x + 95 + 70 < ONWARD_X[2][0]
    assert ONWARD_X[2][1] + 14 * 21 / 2 <= BOX[2]  # "Private origin"
    assert REFUSE.y + 70 + 18 + 46 + 38 <= BOX[3] and REFUSE.y > JOIN.y + 190


def test_each_source_draws_one_wire_into_the_join_and_a_refusal_is_orange():
    fields = {
        "sources": [node("Session 1"), node("Session 2"), node("Session 3")],
        "join": node("Scan"),
        "onward": [node("Commit"), node("Private origin")],
        "refuse": node("Refused"),
    }
    markup = build(Scene("s2", "converge", "Session. Session. Session. Scan. Commit. Private origin. Refused.", fields), 12.0).markup
    assert all(f'id="s2-w{i}" class="wire"' in markup for i in (1, 2, 3))
    assert 'id="s2-wr" class="wire wire-alert"' in markup
    assert 'id="s2-wo2" class="wire wire-out"' in markup


def test_a_join_needs_two_sources():
    raw = {"slug": "demo", "title": "Demo", "scenes": [{"id": "s1", "kind": "converge", "narration": "Hi.", "sources": [node("A")], "join": node("B")}]}
    with pytest.raises(ContentError):
        parse(raw)
