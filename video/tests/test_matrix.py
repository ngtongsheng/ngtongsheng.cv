"""Matrix layout and marks: column heads clear of each other, rows inside the box, and one
mark per cell the source speaks about (blank cells draw nothing)."""

import pytest

from kit.content import ContentError, Scene, parse
from kit.scenes import build
from kit.scenes.matrix import COL_LEFT, COL_RIGHT, HEADER_X, ROW_BOTTOM, ROW_TOP, columns, rows

BOX = (120, 96, 1800, 984)
LABEL_CHAR = 17  # px per character of a 32 px small-node label


def test_five_column_heads_have_room_for_a_13_character_label():
    xs = columns(5)
    assert min(b - a for a, b in zip(xs, xs[1:])) >= 13 * LABEL_CHAR + 20
    assert xs[-1] + 13 * LABEL_CHAR / 2 <= BOX[2]


@pytest.mark.parametrize("n", [2, 3, 4])
def test_rows_stay_inside_the_box_and_clear_of_the_heads(n):
    ys = rows(n)
    assert ys[0] == ROW_TOP and ys[-1] == ROW_BOTTOM and ys[-1] + 50 <= BOX[3]
    assert all(b - a >= 140 for a, b in zip(ys, ys[1:]))
    # An 18-character row label ends before the first column's marks.
    assert HEADER_X + 50 + 18 + 18 * LABEL_CHAR < COL_LEFT - 24
    assert COL_RIGHT <= BOX[2]


def test_each_spoken_cell_gets_its_mark_and_blank_cells_none():
    cols = [{"icon": "review", "label": "Reads"}, {"icon": "plan", "label": "Picks"}, {"icon": "question", "label": "Stops"}]
    cases = [{"icon": "calendar", "label": "Booking", "cells": ["yes", "some", "no"]}, {"icon": "team", "label": "Thread", "cells": ["yes", "blank", "yes"]}]
    markup = build(Scene("s2", "matrix", "Reads, picks, stops. Booking. Thread.", {"columns": cols, "rows": cases}), 9.0).markup
    assert markup.count("mark mark-yes") == 3 and markup.count("mark mark-some") == 1 and markup.count("mark mark-no") == 1
    assert 'id="s2-r2-m2"' not in markup


def test_a_row_needs_one_cell_per_column():
    cols = [{"icon": "review", "label": "A"}, {"icon": "plan", "label": "B"}]
    raw = {"slug": "demo", "title": "Demo", "scenes": [{"id": "s1", "kind": "matrix", "narration": "Hi.", "columns": cols, "rows": [{"icon": "team", "label": "R", "cells": ["yes"]}, {"icon": "team", "label": "S", "cells": ["yes", "no"]}]}]}
    with pytest.raises(ContentError):
        parse(raw)
