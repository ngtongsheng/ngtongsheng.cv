from pathlib import Path

import pytest

from kit.content import ContentError, load, parse

CONTENT = Path(__file__).resolve().parent.parent / "content"


def video(*scenes):
    return {"slug": "demo", "title": "Demo", "scenes": list(scenes)}


TITLE = {"id": "s1", "kind": "title", "narration": "Hi.", "heading": "Hello"}
ME = {"icon": "person", "label": "Me"}


def test_valid_content_parses():
    v = parse(video(TITLE, {"id": "s2", "kind": "close", "narration": "Bye.", "pair": [ME, {"icon": "agent", "label": "Friday"}]}))
    assert [s.kind for s in v.scenes] == ["title", "close"]
    assert v.scenes[0].fields == {"heading": "Hello"}


@pytest.mark.parametrize("path", sorted(CONTENT.glob("*.json")), ids=lambda p: p.stem)
def test_shipped_content_parses(path):
    assert load(path).scenes


@pytest.mark.parametrize(
    ("scene", "message"),
    [
        ({"id": "s2", "kind": "bullets", "narration": "x", "heading": "H", "items": ["a", "b", "c"]}, "scene s2: unknown kind"),
        ({"id": "s2", "kind": "title", "narration": "x", "heading": "Five words is a sentence"}, "scene s2: 'heading'"),
        ({"id": "s2", "kind": "hub", "narration": "x", "center": ME, "satellites": [ME, ME]}, "scene s2: 'satellites'"),
        ({"id": "s2", "kind": "hub", "narration": "x", "center": {"icon": "unicorn", "label": "Me"}, "satellites": [ME] * 3}, "scene s2: 'center'"),
        ({"id": "s2", "kind": "flow", "narration": "x", "steps": [ME, {**ME, "touch": {"label": "Yes"}}]}, "needs 'me'"),
        (
            {"id": "s2", "kind": "loop", "narration": "x", "label": "Alone", "ring": [ME, ME], "me": ME, "events": [{**ME, "source": 2, "to": "me"}]},
            "source must index",
        ),
        ({"id": "s2", "kind": "tally", "narration": "x", "left": {"label": "A", "stats": [{"value": 201, "label": "dots"}]}, "right": {"label": "B", "stats": [{"value": 1, "label": "dot"}]}}, "scene s2: 'left'"),
        ({"id": "s2", "kind": "fork", "narration": "x", "source": ME, "branches": [ME]}, "scene s2: 'branches'"),
        ({"id": "s2", "kind": "fork", "narration": "x", "source": ME, "branches": [ME, {**ME, "via": "a whole sentence of words"}]}, "scene s2: 'branches'"),
        ({"id": "s2", "kind": "close", "narration": " ", "pair": [ME, ME]}, "scene s2: narration"),
        ({"id": "s2", "kind": "close", "narration": "x", "pair": [ME, ME], "colour": "red"}, "scene s2: unknown field"),
        ({"id": "s1", "kind": "close", "narration": "x", "pair": [ME, ME]}, "scene s1: duplicate id"),
    ],
)
def test_bad_scene_fails_with_its_id(scene, message):
    with pytest.raises(ContentError, match=message):
        parse(video(TITLE, scene))


def test_labels_longer_than_four_words_are_rejected():
    sentence = {"icon": "person", "label": "Knows me, my team and my work"}
    with pytest.raises(ContentError, match="'satellites'"):
        parse(video(TITLE, {"id": "s2", "kind": "hub", "narration": "x", "center": ME, "satellites": [ME, ME, sentence]}))
