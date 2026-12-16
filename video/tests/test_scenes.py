"""Every cue must hit something: a selector that matches nothing leaves its element in its
start state with no error from lint or check (see the video skill's traps)."""

import re
from pathlib import Path

import pytest

from kit import content, scenes

CONTENT = Path(__file__).resolve().parent.parent / "content"
ID = re.compile(r"#([A-Za-z0-9_-]+)")


@pytest.mark.parametrize("path", sorted(CONTENT.glob("*.json")), ids=lambda p: p.stem)
def test_every_cue_targets_an_element_in_its_scene(path):
    for scene in content.load(path).scenes:
        built = scenes.build(scene, vo=12.0)
        ids = set(re.findall(r'id="([^"]+)"', built.markup)) | {f"{scene.id}-cam"}
        for cue in built.cues:
            for target in ID.findall(cue.target):
                assert target in ids, f"{path.stem} {scene.id}: {cue.effect} targets missing #{target}"


@pytest.mark.parametrize("path", sorted(CONTENT.glob("*.json")), ids=lambda p: p.stem)
def test_cues_stay_inside_the_scene(path):
    for scene in content.load(path).scenes:
        # A voice no faster than 3 words a second: a fixed 12 s would squeeze a long narration
        # into a time the TTS never produces and push its late cues past the end.
        vo = max(12.0, len(scene.narration.split()) / 3.0)
        built = scenes.build(scene, vo=vo)
        end = vo + 0.6
        assert all(0 <= cue.at < end for cue in built.cues), scene.id


@pytest.mark.parametrize("n", [7, 8])
def test_a_crowded_hub_leaves_the_slot_under_its_label_empty(n):
    from kit.scenes.hub import _angle

    angles = [_angle(i, n) % 360 for i in range(n)]
    assert all(abs(a - 90) >= 360 / (n + 1) - 1e-9 for a in angles)
    assert len({round(a, 6) for a in angles}) == n
    assert 180 < angles[0] < 270  # upper left first, as with fewer satellites


def test_a_hub_wire_never_cuts_through_a_label_above_the_subject():
    from kit.scenes.hub import CENTRE, _outer, _spot

    long = {"icon": "rules", "label": "Domain rules"}
    spot = _spot(1, 8)  # upper left, steep wire
    end = _outer(spot, long)
    assert end.x == spot.x and end.y > spot.y + 70  # meets it under its label
    short = {"icon": "person", "label": "Me"}
    pilot = _spot(0, 6)
    assert _outer(pilot, short).y < pilot.y + 70  # a short label leaves the tile edge clear
    below = _spot(4, 6)
    assert below.y > CENTRE.y and _outer(below, long).y < below.y
