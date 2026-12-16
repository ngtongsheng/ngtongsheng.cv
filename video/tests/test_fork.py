"""Fork layout: branches fan out without their tiles or condition pills colliding, and
everything stays inside the content box (120 / 96 px from the edges)."""

import pytest

from kit.content import Scene
from kit.scenes import build
from kit.scenes.base import TILE
from kit.scenes.fork import BRANCH, GATE, PILL_AT, spots

BOX = (120, 96, 1800, 984)
NODE = {"icon": "person", "label": "Me"}


@pytest.mark.parametrize("n", [2, 3, 4])
@pytest.mark.parametrize("gated", [True, False])
def test_branch_tiles_stay_apart_and_inside_the_box(n, gated):
    half = TILE["md"] / 2
    ys = [p.y for p in spots(n, gated)]
    assert all(b - a >= TILE["md"] + 60 for a, b in zip(ys, ys[1:]))
    assert ys[0] - half >= BOX[1] and ys[-1] + half <= BOX[3]


def test_condition_pills_sit_far_enough_apart_to_read():
    # Pills sit part way along the gate's wires; at 4 branches they are closest.
    ys = [p.y for p in spots(4, True)]
    gap = min(b - a for a, b in zip(ys, ys[1:])) * PILL_AT
    assert gap >= 56 + 40  # a pill is about 56 px tall
    assert BRANCH - GATE >= 500


def test_alert_branch_wears_the_second_slot():
    scene = Scene(
        "s2",
        "fork",
        "A call comes in. The guard denies it, or adds a reminder.",
        {"source": NODE, "gate": {"icon": "hook", "label": "Guard"}, "branches": [{**NODE, "label": "Denied", "alert": True, "via": "Provably wrong"}, {**NODE, "label": "Reminder"}]},
    )
    markup = build(scene, 8.0).markup
    assert 'id="s2-b1" class="node node-md node-right slot-2-node"' in markup
    assert 'class="wire wire-alert"' in markup
    assert ">Provably wrong</p>" in markup
