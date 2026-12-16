"""Converge: several sources feed one place, and the work goes on from there. The joining node
rides the seam in and waits at the middle; the sources stack on the left and arrive as the voice
names them, each wired into it with a pulse; what happens next runs on to the right. An optional
`refuse` branch drops from the join in the second slot colour: the way the work is stopped."""

from .base import Point, Shot, say, tile_edge

SOURCE_X = 340
JOIN = Point(860, 520)
ONWARD_X = {1: (1360,), 2: (1260, 1620)}
REFUSE = Point(1100, 800)
SOURCE_PITCH = {2: 340, 3: 280, 4: 200}  # vertical, by sources: a tagged label needs 248 px under a md tile, 194 under a sm one


def source_size(n: int) -> str:
    return "sm" if n == 4 else "md"


def sources_at(n: int) -> list[Point]:
    return [Point(SOURCE_X, round(JOIN.y + (i - (n - 1) / 2) * SOURCE_PITCH[n])) for i in range(n)]


def build(s: Shot) -> str:
    sources, join = s.f["sources"], s.f["join"]
    onward, refuse = s.f.get("onward", []), s.f.get("refuse")
    spots = sources_at(len(sources))
    size = source_size(len(sources))
    named = [say(x) for x in sources] + [say(join)] + [say(o) for o in onward] + ([say(refuse)] if refuse else [])
    times = s.anchors(named, gap=0.6)
    ids, joins = [], []
    jid = s.node("join", join, JOIN, "lg")
    s.show(jid)
    for i, (src, spot, at) in enumerate(zip(sources, spots, times[: len(sources)], strict=True)):
        nid = s.node(f"a{i + 1}", src, spot, size)
        s.reveal(nid, at)
        a, b = tile_edge(spot, JOIN, size), tile_edge(JOIN, spot, "lg")
        s.cue("draw", f"#{s.line(f'w{i + 1}', a, b)}", at + 0.2)
        s.pulse(f"p{i + 1}", a, b, at + 0.5, 0.7)
        joins.append((a, b))
        ids.append(nid)
    s.cue("lit", f"#{jid}-tile", times[len(sources)])
    ids.append(jid)
    chain = [JOIN] + [Point(x, JOIN.y) for x in ONWARD_X[len(onward)]] if onward else []
    onward_times = times[len(sources) + 1 : len(sources) + 1 + len(onward)]
    for k, (part, t) in enumerate(zip(onward, onward_times, strict=True)):
        prev, here = chain[k], chain[k + 1]
        nid = s.node(f"o{k + 1}", part, here, "md")
        a, b = tile_edge(prev, here, "lg" if k == 0 else "md"), tile_edge(here, prev, "md")
        s.cue("draw", f"#{s.line(f'wo{k + 1}', a, b, 'wire wire-out')}", t - 0.4)
        s.pulse(f"po{k + 1}", a, b, t - 0.3, 0.6)
        s.reveal(nid, t)
        s.cue("lit", f"#{nid}-tile", t + 0.6)
        ids.append(nid)
    if refuse:
        t = times[-1]
        nid = s.node("refuse", refuse, REFUSE, "md", 2)
        a, b = tile_edge(JOIN, REFUSE, "lg"), tile_edge(REFUSE, JOIN, "md")
        s.cue("draw", f"#{s.line('wr', a, b, 'wire wire-alert')}", t - 0.4)
        s.pulse("pr", a, b, t - 0.3, 0.6, 2)
        s.reveal(nid, t)
        s.cue("lit", f"#{nid}-tile", t + 0.6, slot=2)
        ids.append(nid)
    # A second wave once everything is named: the sources keep feeding the join.
    wave = max(min(max(times) + 1.0, s.duration - 1.8), max(times) + 0.4)
    for i, (a, b) in enumerate(joins):
        s.pulse(f"q{i + 1}", a, b, wave + 0.15 * i, 0.7)
    s.tour(ids, times, scale=1.04, pull=0.3)
    return s.canvas()
