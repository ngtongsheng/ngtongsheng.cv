"""Cascade: one function checks a list of states in a fixed order, and the first that matches
wins. The states stack down a rail, each a gate in order; the rail and its gates are drawn from
the first frame, each gate an empty tile until it is named, so the scene never opens empty. Inputs on the left feed the top of
the rail; an `alert` input is one that is refused (its wire stops short). An optional `stop`
drops a token down the rail: it passes the gates that do not match, lands on its state, and the
states below it, never reached, dim."""

from .base import TILE, Point, Shot, pill, say

INPUT_X = 330
RAIL_X = 900
TILE_X = 1040  # centre of a state's tile; its label sits to the right
ROW_FIRST, ROW_PITCH = 270, 120
RAIL_TOP = 200
PILL_AT = Point(RAIL_X, 130)
STEP = 0.4  # seconds the token takes per gate
STUB = 120  # how far a refused input's wire gets


def rows_y(n: int) -> list[float]:
    return [ROW_FIRST + ROW_PITCH * i for i in range(n)]


def inputs_at(n: int) -> list[Point]:
    pitch = {0: 0, 1: 0, 2: 260, 3: 220}[n]
    return [Point(INPUT_X, round(520 + (i - (n - 1) / 2) * pitch)) for i in range(n)]


def build(s: Shot) -> str:
    states, inputs, stop = s.f["states"], s.f.get("inputs", []), s.f.get("stop")
    ys = rows_y(len(states))
    rail_end = ys[-1] + 60
    named = [say(i) for i in inputs] + [say(x) for x in states] + ([say(stop)] if stop else [])
    times = s.anchors(named, gap=0.6)
    in_times, state_times = times[: len(inputs)], times[len(inputs) : len(inputs) + len(states)]
    ids, tour_times = [], []
    top = Point(RAIL_X, RAIL_TOP)
    for i, (item, spot, at) in enumerate(zip(inputs, inputs_at(len(inputs)), in_times, strict=True)):
        alert = bool(item.get("alert"))
        nid = s.node(f"i{i + 1}", item, spot, "sm", 2 if alert else 1)
        s.reveal(nid, at)
        # A refused input's wire leaves level and stops short, clear of the labels of the inputs above it.
        a = Point(spot.x + TILE["sm"] / 2 + 14, spot.y) if alert else spot.toward(top, TILE["sm"] / 2 + 14)
        b = Point(a.x + STUB, a.y) if alert else top
        s.cue("draw", f"#{s.line(f'wi{i + 1}', a, b, 'wire wire-alert' if alert else 'wire wire-out')}", at + 0.2)
        s.pulse(f"pi{i + 1}", a, b, at + 0.4, 0.6, 2 if alert else 1)
        ids.append(nid)
        tour_times.append(at)
    s.cue("draw", f"#{s.line('rail', top, Point(RAIL_X, rail_end))}", 0.3)
    for k, (state, y, at) in enumerate(zip(states, ys, state_times, strict=True)):
        nid = s.node(f"g{k + 1}", state, Point(TILE_X, y), "sm", label_side="right")
        s.cue("draw", f"#{s.line(f'wg{k + 1}', Point(RAIL_X, y), Point(TILE_X - TILE['sm'] / 2 - 12, y))}", 0.5 + 0.1 * k)
        # The gate waits empty on the rail; its icon draws and its label shows as it is named.
        s.cue("draw", f"#{nid}-tile .ic > *", at + 0.15)
        s.cue("label", f"#{nid} .node-text", at + 0.35)
        ids.append(nid)
        tour_times.append(at)
    until = 0.0
    if stop:
        until = _drop(s, stop, ys, ids[len(inputs) :], times[-1])
    s.tour(ids, tour_times, scale=1.03, pull=0.2, dim=False, until=until)
    return s.canvas()


def _drop(s: Shot, stop: dict, ys: list[float], state_ids: list[str], at: float) -> float:
    """The token falls from the pill down the rail to its state; the states below it dim."""
    k = stop["index"]
    pid = s.id("stop-label")
    s.add(pill(pid, PILL_AT, stop["label"]))
    s.cue("pop", f"#{pid}", at - 0.1)
    token = s.id("token")
    s.add(f'<span id="{token}" class="token" style="left:{RAIL_X - 15}px;top:{RAIL_TOP - 15}px"></span>')
    run = ys[k] - RAIL_TOP
    fall = STEP * (k + 1)
    s.move(f"#{token}", at + 0.3, {"y": 0, "opacity": 1}, {"y": round(run), "duration": fall, "ease": "none"})
    landed = at + 0.3 + fall
    s.cue("lit", f"#{state_ids[k]}-tile", landed)
    below = state_ids[k + 1 :]
    if below:
        s.cue("dim", ", ".join(f"#{n}-tile, #{n} .node-text" for n in below), landed + 0.3)
    return landed + 0.8
