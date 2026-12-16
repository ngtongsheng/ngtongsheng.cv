"""Inline the hand-drawn line icons in assets/icons/. Each shape gets pathLength="1" so a
single stroke-dashoffset tween (1 -> 0) draws it on, whatever its real length."""

import re
from functools import cache
from pathlib import Path

ICONS = Path(__file__).resolve().parent.parent / "assets" / "icons"
_SHAPE = re.compile(r"<(path|circle|rect|line|polyline|ellipse)\b")
_SVG = re.compile(r'<svg xmlns="http://www.w3.org/2000/svg" ')


@cache
def names() -> frozenset[str]:
    return frozenset(p.stem for p in ICONS.glob("*.svg"))


@cache
def icon(name: str) -> str:
    svg = (ICONS / f"{name}.svg").read_text().strip()
    svg = _SVG.sub('<svg class="ic" ', svg, count=1)
    return _SHAPE.sub(r'<\1 pathLength="1"', svg)
