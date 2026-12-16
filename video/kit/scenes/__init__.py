"""One builder per scene kind. A builder draws the scene's picture (the inside of the
camera) and its cues; compose.py adds the shot wrapper, the seam moves and the file."""

from collections.abc import Callable

from ..content import Scene
from . import cascade, close, converge, dial, dotgrid, fields, flow, fork, graph, hub, lanes, layers, loop, matrix, meter, pad, tally, title, tree
from .base import Built, Shot

BUILDERS: dict[str, Callable[[Shot], str]] = {
    "title": title.build,
    "hub": hub.build,
    "layers": layers.build,
    "flow": flow.build,
    "fork": fork.build,
    "graph": graph.build,
    "loop": loop.build,
    "tally": tally.build,
    "fields": fields.build,
    "matrix": matrix.build,
    "meter": meter.build,
    "lanes": lanes.build,
    "converge": converge.build,
    "tree": tree.build,
    "cascade": cascade.build,
    "pad": pad.build,
    "dial": dial.build,
    "dotgrid": dotgrid.build,
    "close": close.build,
}


def build(scene: Scene, vo: float) -> Built:
    s = Shot(scene, vo)
    markup = BUILDERS[scene.kind](s)
    return Built(markup, s.cues)
