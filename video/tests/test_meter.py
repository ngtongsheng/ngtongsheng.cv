"""Meter: fills are drawn to scale against their cap, the room left is labelled with the exact
count, and a trade swaps an old item out for the new one in the same place."""

import re

import pytest

from kit.content import ContentError, Scene, parse
from kit.scenes import build
from kit.scenes.meter import WIDTH

BARS = [{"label": "Domain rules", "value": 7885, "cap": 8000, "unit": "words"}, {"label": "Core rules", "value": 1191, "cap": 1200, "unit": "words"}]
TRADE = {"bar": 1, "new": {"label": "New rule"}, "fail": {"label": "Lint fails"}, "out": {"label": "Merge or delete"}}


def _width(markup: str, element: str) -> float:
    return float(re.search(rf'id="{element}"[^>]*width:([0-9.]+)px', markup).group(1))


def test_fill_is_to_scale_and_the_room_left_is_counted():
    markup = build(Scene("s4", "meter", "Domain rules. Core rules.", {"bars": BARS}), 9.0).markup
    assert _width(markup, "s4-m1-fill") == pytest.approx(WIDTH * 7885 / 8000, abs=0.01)
    assert ">115</span> left" in markup and ">9</span> left" in markup
    assert "7,885 of 8,000 words" in markup


def test_a_trade_puts_the_new_item_where_the_old_one_was():
    markup = build(Scene("s4", "meter", "Domain rules. Core rules. A new rule. Lint fails. Merge or delete.", {"bars": BARS, "trade": TRADE}), 12.0).markup
    old = re.search(r'id="s4-m2-old"[^>]*left:([0-9.]+)px', markup).group(1)
    new = re.search(r'id="s4-new"[^>]*left:([0-9.]+)px', markup).group(1)
    assert old == new
    body = _width(markup, "s4-m2-fill") + _width(markup, "s4-m2-old")
    assert body == pytest.approx(WIDTH * 1191 / 1200, abs=0.01)


@pytest.mark.parametrize("bar", [{"label": "A", "value": 9, "cap": 8}, {"label": "A", "value": -1, "cap": 8}])
def test_a_bar_cannot_hold_more_than_its_cap(bar):
    raw = {"slug": "demo", "title": "Demo", "scenes": [{"id": "s1", "kind": "meter", "narration": "Hi.", "bars": [bar]}]}
    with pytest.raises(ContentError):
        parse(raw)
