"""Meter: how full each capped store is. Each bar's track is its cap and its fill the amount
used, drawn to scale and filling as the voice names it; the room left is the sliver at the end,
outlined in the second slot colour, with its count beside it. An optional `trade` then plays
on one bar: a new item arrives above the full bar, does not fit and bounces off; an old item
leaves the bar; the new one drops into its place. Items are drawn wider than to scale."""

from html import escape

from .base import Shot, say

X0, WIDTH = 200, 1300  # the track; the count sits to its right
BAR_H = 90
TOP, BOTTOM = 330, 800  # bar centres, first to last
LABEL_ABOVE = 92  # label baseline box sits this far above the bar's centre
ITEM = 120  # an item's width, not to scale
FILL = 1.2


def rows(n: int) -> list[float]:
    return [TOP + (BOTTOM - TOP) * i / (n - 1) for i in range(n)] if n > 1 else [(TOP + BOTTOM) / 2]


def used(bar: dict) -> float:
    return WIDTH * bar["value"] / bar["cap"]


def build(s: Shot) -> str:
    bars, trade = s.f["bars"], s.f.get("trade")
    ys = rows(len(bars))
    wanted = [say(b) for b in bars] + ([say(trade[k]) for k in ("new", "fail", "out")] if trade else [])
    times = s.anchors(wanted, gap=0.8)
    ids = []
    for i, (bar, y, at) in enumerate(zip(bars, ys, times[: len(bars)], strict=True)):
        bid = s.id(f"m{i + 1}")
        traded = trade is not None and trade["bar"] == i
        s.add(_bar(s, bid, bar, y, at, traded))
        ids.append(bid)
    until = 0.0
    if trade:
        until = _trade(s, ids[trade["bar"]], trade, ys[trade["bar"]], bars[trade["bar"]], times[len(bars) :])
    s.tour(ids, times[: len(bars)], scale=1.04, pull=0.3, until=until)
    return s.canvas()


def _bar(s: Shot, bid: str, bar: dict, y: float, at: float, traded: bool) -> str:
    """One bar in its own box: label and amount above, the track, the fill and the count."""
    top = y - LABEL_ABOVE - 10
    by = y - BAR_H / 2 - top
    fill = used(bar)
    unit = f' {bar["unit"]}' if "unit" in bar else ""
    amount = f'{bar["value"]:,} of {bar["cap"]:,}{unit}'
    left = bar["cap"] - bar["value"]
    inner = [
        f'<p id="{bid}-label" class="meter-label" style="left:{X0}px;top:0">{escape(bar["label"])}<span class="meter-amount">{escape(amount)}</span></p>',
        f'<span class="meter-track" style="left:{X0}px;top:{by:g}px;width:{WIDTH}px;height:{BAR_H}px"></span>',
    ]
    body = fill - ITEM if traded else fill
    inner.append(f'<span id="{bid}-fill" class="meter-fill" style="left:{X0}px;top:{by:g}px;width:{body:g}px;height:{BAR_H}px"></span>')
    if traded:
        inner.append(f'<span id="{bid}-old" class="meter-item" style="left:{X0 + body:g}px;top:{by:g}px;width:{ITEM}px;height:{BAR_H}px"></span>')
    inner.append(f'<span id="{bid}-room" class="meter-room" style="left:{X0 + fill:g}px;top:{by:g}px;width:{max(WIDTH - fill, 6):g}px;height:{BAR_H}px"></span>')
    inner.append(
        f'<p id="{bid}-left" class="meter-left" style="left:{X0 + WIDTH + 36}px;top:{by + BAR_H / 2 - 40:g}px">'
        f'<span id="{bid}-n" class="num">{left}</span> left</p>'
    )
    s.cue("label", f"#{bid}-label", at - 0.1)
    s.move(f"#{bid}-fill", at, {"scaleX": 0}, {"scaleX": 1, "duration": FILL * body / fill, "ease": "power2.out"}, immediate=True)
    if traded:
        s.move(f"#{bid}-old", at + FILL * body / fill - 0.1, {"opacity": 0}, {"opacity": 1, "duration": 0.25}, immediate=True)
    s.cue("label", f"#{bid}-room", at + FILL)
    s.cue("label", f"#{bid}-left", at + FILL)
    s.cue("count", f"#{bid}-n", at + FILL)
    height = by + BAR_H + 10
    return f'<div id="{bid}" class="group" style="left:0;top:{top:g}px;width:1920px;height:{height:g}px">{"".join(inner)}</div>'


def _trade(s: Shot, bid: str, trade: dict, y: float, bar: dict, times: list[float]) -> float:
    """The new item waits above the bar's end, bounces off, an old item drops out, and the new
    one lands in its place. Returns when the trade has landed."""
    arrive, fail, out = times
    x = X0 + used(bar) - ITEM
    lift = BAR_H + 70
    new = s.id("new")
    s.add(
        f'<div id="{new}" class="meter-new" style="left:{x:g}px;top:{y - BAR_H / 2 - lift:g}px;width:{ITEM}px;height:{BAR_H}px">'
        f'<p class="meter-tag">{escape(trade["new"]["label"])}</p></div>'
    )
    s.cue("from-right", f"#{new}", arrive)
    # It drops toward the full bar and is pushed back: lint fails.
    s.move(f"#{new}", fail, {"y": 0}, {"y": 46, "duration": 0.25, "ease": "power2.in"})
    s.move(f"#{new}", fail + 0.25, {"y": 46}, {"y": 0, "duration": 0.45, "ease": "back.out(3)"})
    s.cue("lit", f"#{new}", fail + 0.2, slot=2)
    fid = s.id("fail")
    s.add(f'<div class="pill-anchor" style="left:{x - 190:g}px;top:{y - BAR_H / 2 - lift + BAR_H / 2:g}px"><p id="{fid}" class="pill pill-alert">{escape(trade["fail"]["label"])}</p></div>')
    s.cue("pop", f"#{fid}", fail + 0.25)
    # An old item leaves the bar; the new one drops into the room it made.
    s.move(f"#{bid}-old", out, {"y": 0, "opacity": 1}, {"y": 150, "opacity": 0, "duration": 0.7, "ease": "power2.in"})
    s.move(f"#{fid}", out, {"opacity": 1}, {"opacity": 0, "duration": 0.3})
    oid = s.id("out")
    s.add(f'<div class="pill-anchor" style="left:{x + ITEM / 2:g}px;top:{y + BAR_H / 2 + 60:g}px"><p id="{oid}" class="pill">{escape(trade["out"]["label"])}</p></div>')
    s.cue("pop", f"#{oid}", out + 0.2)
    s.cue("unlit", f"#{new}", out + 0.3)
    s.move(f"#{new}", out + 0.6, {"y": 0}, {"y": lift, "duration": 0.6, "ease": "power3.inOut"})
    s.cue("focus", f"#{bid}", arrive - 0.15, cam=s.cam, scale=1.04, pull=0.3)
    return out + 1.2
