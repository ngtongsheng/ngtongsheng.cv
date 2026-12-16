"""Fork: one thing comes in and goes one of a few ways. The source sits on the left (it rides
the seam in); an optional gate decides; each branch fans out to the right as the voice names
it, a pulse running out along its wire. A branch's `via` is the condition, a pill on its wire;
`alert` draws the branch in the second slot colour (a deny, a failure)."""

from .base import Point, Shot, pill, say, tile_edge

Y = 520
SOURCE, GATE, BRANCH = 260, 700, 1240
SOURCE_ALONE, BRANCH_ALONE = 420, 1120  # no gate: the source decides
STEP = {2: 340, 3: 290, 4: 215}  # vertical pitch of the branches; 4 fit only with labels beside
PILL_AT = 0.62  # nearer the branch, where its wire is furthest from its neighbours


def spots(n: int, gated: bool) -> list[Point]:
    x = BRANCH if gated else BRANCH_ALONE
    return [Point(x, round(Y + (i - (n - 1) / 2) * STEP[n])) for i in range(n)]


def build(s: Shot) -> str:
    gate, branches = s.f.get("gate"), s.f["branches"]
    source = Point(SOURCE if gate else SOURCE_ALONE, Y)
    s.show(s.node("source", s.f["source"], source, "lg"))
    times = s.anchors(([say(gate)] if gate else []) + [say(b) for b in branches], gap=0.6)
    hub, hub_size = source, "lg"
    tour = []
    if gate:
        at = times.pop(0)
        hub, hub_size = Point(GATE, Y), "md"
        gid = s.node("gate", gate, hub)
        s.reveal(gid, at)
        a, b = tile_edge(source, hub, "lg"), tile_edge(hub, source, "md")
        s.cue("draw", f"#{s.line('in', a, b)}", at - 0.5)
        s.pulse("in-p", a, b, at - 0.2, 0.6)
        s.cue("lit", f"#{gid}-tile", at + 0.6)
        tour.append((gid, at))
    for i, (branch, spot, at) in enumerate(zip(branches, spots(len(branches), gate is not None), times, strict=True)):
        slot = 2 if branch.get("alert") else 1
        nid = s.node(f"b{i + 1}", branch, spot, "md", slot, label_side="right")
        a, b = tile_edge(hub, spot, hub_size), tile_edge(spot, hub, "md")
        s.cue("draw", f"#{s.line(f'w{i + 1}', a, b, 'wire wire-out' if slot == 1 else 'wire wire-alert')}", at - 0.4)
        s.pulse(f"p{i + 1}", a, b, at - 0.3, 0.6, slot)
        s.reveal(nid, at)
        s.cue("lit", f"#{nid}-tile", at + 0.6, slot=slot)
        if "via" in branch:
            pid = s.id(f"via{i + 1}")
            s.add(pill(pid, Point(a.x + (b.x - a.x) * PILL_AT, a.y + (b.y - a.y) * PILL_AT), branch["via"]))
            s.cue("pop", f"#{pid}", at + 0.1)
        tour.append((nid, at))
    s.tour([p for p, _ in tour], [t for _, t in tour], scale=1.04, pull=0.3)
    return s.canvas()

