"""Books: the stack of seven giants beside the bookshop, the small ones on its shelves and an open one."""

import functools
import math

from kit.palette import CORAL, CREAM, DARK_WOOD, MUSTARD, PLUM, TEAL, WHITE
from kit.shaping import Shape, source, srgb

PAGES, PAGE_LINE, GILT = 0xFFF1D6, 0xD9BD92, 0xD9A441
STACK = (CORAL, TEAL, CREAM, MUSTARD, WHITE, CORAL, TEAL)
SHELF = (CORAL, TEAL, CREAM, MUSTARD, 0x8A6AAA)
# Seven of them end where the layout seats the cat.
THICK = 0.364


def _line(shape, start, end):
    """A thin dark line between two pages: two triangles on the page block."""
    x0, y0, z = start
    x1, y1, _ = end
    shape.add([(x0, y0, z - 0.005), (x1, y1, z - 0.005), (x1, y1, z + 0.005), (x0, y0, z + 0.005)], [[0, 1, 2, 3]], "plaster", srgb(PAGE_LINE))


def book(shape, size, colour, at, turn=0.0, giant=False, label=True):
    """A closed book lying flat. Its spine faces -Y at turn 0; `at` is the middle of its foot."""
    wide, deep, tall = size
    board = tall * 0.14
    cover = shape.vary(colour, 0.05)
    with shape.placed(at, (0, 0, turn)):
        for z in (board / 2, tall - board / 2):
            shape.box((wide, deep, board), (0, 0, z), "satin", cover, bevel=board * 0.4, cuts=1 if giant else 0, wobble=0.006)
        shape.box((wide - 0.1, deep - 0.13, tall - board * 1.7), (0, 0.01, tall / 2), "plaster", srgb(PAGES), bevel=0.012)
        spine = -deep / 2 + 0.07
        shape.tube([(-wide / 2 + 0.005, spine, tall / 2), (wide / 2 - 0.005, spine, tall / 2)], (tall - 0.004) / 2, "satin", cover, detail=14 if giant else 8)
        if not giant:
            return
        side_x, back = wide / 2 - 0.049, deep / 2 - 0.054
        for share in (0.34, 0.5, 0.66):
            z = tall * share
            _line(shape, (side_x, back, z), (-side_x, back, z))
            _line(shape, (-side_x, back, z), (-side_x, spine + tall / 2, z))
            _line(shape, (side_x, spine + tall / 2, z), (side_x, back, z))
        # Raised gilt bands round the spine and a paper label.
        for x in (-0.34, -0.26, 0.26, 0.34):
            shape.tube([(x * wide - 0.012, spine, tall / 2), (x * wide + 0.012, spine, tall / 2)], tall / 2 + 0.009, "satin", srgb(GILT), detail=14)
        if label:
            front = spine - tall / 2
            shape.box((wide * 0.34, 0.02, tall * 0.5), (0, front, tall / 2), "satin", srgb(CREAM if colour not in (CREAM, WHITE) else PLUM), bevel=0.008)
            shape.box((wide * 0.24, 0.008, tall * 0.07), (0, front - 0.012, tall * 0.57), "satin", srgb(DARK_WOOD), bevel=0.003)
            shape.box((wide * 0.16, 0.008, tall * 0.05), (0, front - 0.012, tall * 0.43), "satin", srgb(DARK_WOOD), bevel=0.003)


def giant_stack(shape, at):
    """Seven books, each a little smaller and turned further than the one below. Returns the height of the top."""
    x, y, z = at
    for i, colour in enumerate(STACK):
        wide, deep = 1.74 - i * 0.065, 1.26 - i * 0.03
        turn = (i - 3) * 0.14 + shape.jitter(0.05)
        # One book shows its pages instead, so the stack does not look like drawers.
        if i == 2:
            turn += math.pi
        book(shape, (wide, deep, THICK - 0.006), colour, (x + shape.jitter(0.06), y + shape.jitter(0.04), z + i * THICK), turn, giant=True, label=i != 2)
    top = z + len(STACK) * THICK
    # A ribbon that hangs out of the top book.
    shape.tube([(x + 0.35, y - 0.3, top - 0.19), (x + 0.4, y - 0.66, top - 0.2), (x + 0.43, y - 0.7, top - 0.42), (x + 0.4, y - 0.7, top - 0.68)], 0.035, "fabric", srgb(MUSTARD), detail=8, steps=4, flat=0.3)
    return top


@functools.cache
def shelf_book(kind):
    """One small book standing on its foot, spine to -Y. Repeated on the shelves."""
    shape = Shape(f"shelf-book-{kind}", seed=170 + kind)
    shape.box((0.075, 0.2, 0.3), (0, 0, 0.15), "satin", srgb(SHELF[kind]), bevel=0.012)
    for z in (0.07, 0.23):
        shape.box((0.078, 0.012, 0.025), (0, -0.096, z), "satin", srgb(GILT if kind != 3 else DARK_WOOD), bevel=0.003)
    shape.box((0.05, 0.19, 0.012), (0, 0.008, 0.3), "satin", srgb(PAGES), bevel=0.003)
    return source(shape)


def open_book(shape, at, turn=0.0):
    """A book lying open, face up, in a coral cover."""
    with shape.placed(at, (0, 0, turn)):
        shape.box((0.56, 0.38, 0.022), (0, 0, 0.011), "satin", srgb(CORAL), bevel=0.008)
        for side in (-1, 1):
            shape.box((0.26, 0.34, 0.04), (side * 0.131, 0, 0.038), "plaster", srgb(PAGES), turn=(0, side * 0.12, 0), bevel=0.012)
            for k in range(5):
                shape.box((0.18, 0.012, 0.005), (side * 0.13, 0.11 - k * 0.055, 0.061), "plaster", srgb(PAGE_LINE), turn=(0, side * 0.12, 0), bevel=0.001)
