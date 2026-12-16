"""Dotgrid: one dot per unit, rows and columns inside the box, labels clear of the dots."""

import pytest

from kit.content import ContentError, Scene, parse
from kit.scenes import build
from kit.scenes.dotgrid import COL_LEFT, COL_RIGHT, COUNT_X, DOT, DOT_PITCH, HEAD_Y, RULE_LEFT, ROW_FIRST, ROW_HALF, columns, dots_at, rows

BOX = (120, 96, 1800, 984)
COLS = [{"icon": "agent", "label": n} for n in ("Friday", "Plan, execute", "Work folder", "Dashboard", "All parts")]


def test_nine_rows_clear_each_other_and_the_column_heads():
    ys = rows(9)
    assert ys[-1] + ROW_HALF <= BOX[3] and ys[0] - ROW_HALF > HEAD_Y + 50 + 18 + 46
    assert min(b - a for a, b in zip(ys, ys[1:])) >= 2 * ROW_HALF + 4 and ROW_FIRST == ys[0]


def test_five_columns_have_room_for_a_13_character_head_and_the_labels_end_before_the_rules():
    xs = columns(5)
    assert min(b - a for a, b in zip(xs, xs[1:])) >= 13 * 17 + 20
    assert xs[-1] + 13 * 17 / 2 <= BOX[2] and COL_LEFT == xs[0] and COL_RIGHT == xs[-1]
    assert COUNT_X < RULE_LEFT < COL_LEFT - 2 * DOT_PITCH


def test_three_dots_in_a_cell_stay_clear_of_each_other_and_of_the_neighbour_cell():
    xs = dots_at(3, 1000)
    assert xs[1] == 1000 and min(b - a for a, b in zip(xs, xs[1:])) >= DOT + 4
    assert xs[-1] + DOT / 2 < 1000 + (COL_RIGHT - COL_LEFT) / 4 / 2


def test_one_dot_per_unit_and_the_total_is_their_sum():
    rows_ = [{"label": "Fails closed", "cells": [1, 2, 0, 0, 0]}, {"label": "Held", "cells": [0, 0, 0, 0, 1], "slot": 2}]
    markup = build(Scene("s1", "dotgrid", "Friday. Plan. Folder. Dashboard. Parts. Fails. Held.", {"total": "Failures", "columns": COLS, "rows": rows_}), 14.0).markup
    assert markup.count('class="dot dg-dot dot-1"') == 3 and markup.count('class="dot dg-dot dot-2"') == 1
    assert 'class="field-count num">4<' in markup


def test_a_row_needs_one_count_per_column():
    raw = {"slug": "demo", "title": "Demo", "scenes": [{"id": "s1", "kind": "dotgrid", "narration": "Hi.", "total": "Things", "columns": COLS, "rows": [{"label": "A", "cells": [1, 1]}, {"label": "B", "cells": [1, 1, 1, 1, 1]}]}]}
    with pytest.raises(ContentError):
        parse(raw)
