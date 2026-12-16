"""Title: the heading builds word by word, then the picture of the subtitle stacks up under
it, one slab per part as the voice names it, the last (the foundation) widest."""

from html import escape

from ..icons import icon
from .base import Shot, say, words

SHORT_TITLE_WORDS = 4
SLAB_WIDTH = 560
SLAB_STEP = 260


def build(s: Shot) -> str:
    heading = s.f["heading"]
    tid = s.id("title")
    count = len(heading.split())
    if count <= SHORT_TITLE_WORDS:
        title = f'<div id="{tid}" class="kcb">{words(heading, "kcb-word")}</div>'
        s.cue("build", f"#{tid}", 0.0)
        landed = 0.33 + 0.43 * (count - 1)
    else:
        title = f'<h1 id="{tid}" class="display">{words(heading)}</h1>'
        s.cue("words", f"#{tid} .w", 0.0)
        landed = 0.067 * count + 0.32
    stack = s.f.get("stack", [])
    slabs = []
    times = s.anchors([say(part) for part in stack], earliest=landed + 0.3, gap=0.5)
    for i, (part, at) in enumerate(zip(stack, times, strict=True)):
        bid = s.id(f"slab{i + 1}")
        width = SLAB_WIDTH + SLAB_STEP * i
        s.cue("drop", f"#{bid}", at)
        s.cue("draw", f"#{bid} .ic > *", at + 0.2)
        slabs.append(
            f'<div id="{bid}" class="slab" style="width:{width}px"><span class="tile tile-slab">{icon(part["icon"])}</span>'
            f'<span class="label">{escape(part["label"])}</span></div>'
        )
    picture = f'<div class="slabs">{"".join(slabs)}</div>' if slabs else ""
    return f'<div class="stack title-stack">{title}{picture}</div>'
