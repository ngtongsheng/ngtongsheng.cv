"""The villagers' shared parts: two bodies, one head, three hair shapes and what they carry. People face -Y.

Parts in `TINTED` are light grey here and take a colour per copy; the others carry their own colours. The seated body has
its origin on the seat, `SEAT` above the ground; the standing body between its feet. `PLACES` are the frames where
heads and things in hands go.
"""

import math

from characters import belongings
from characters.person import hair, head
from kit.palette import SKIN, WHITE
from kit.shaping import Shape, mix, srgb, transform

SEAT = 0.46
CLOTH = (0.94, 0.94, 0.94)
TINTED = {
    "seated-shirt": "cloth",
    "standing-shirt": "cloth",
    "hair-short": "cloth",
    "hair-bob": "cloth",
    "hair-bun": "cloth",
    "beret": "cloth",
    "mug": "glaze",
}
RIGHT, LEFT, LAP = (-0.165, -0.325, 0.87), (0.165, -0.315, 0.775), (0, -0.33, 0.73 - SEAT)
PLACES = {
    "seated-head": transform((0, -0.02, 1.0 - SEAT), (0.13, 0, 0)),
    "standing-head": transform((0, -0.02, 1.0), (0.04, 0, 0)),
    "seated-hands": transform(LAP),
    "standing-right-hand": transform((RIGHT[0] + 0.035, RIGHT[1] - 0.07, RIGHT[2] - 0.04), (0, 0, 0.5)),
}
# From the neck, where a head turns, to the middle of the face.
FACE = (0, -0.012, 0.215)

_TORSO = [("ball", (0, 0.02, 0.6), (0.2, 0.17, 0.16)), ("limb", (0, 0.02, 0.62), (0, -0.01, 0.92), 0.185, 0.115)]


def _knit(v):
    rib = 0.5 + 0.5 * math.sin(v.z * 120)
    return mix(CLOTH, (0.72,) * 3, rib * (v.z < 0.51))


def _shirt(name, seed, sleeves):
    shape = Shape(name, seed)
    lumps = [*_TORSO]
    for shoulder, elbow, wrist in sleeves:
        lumps += [("limb", shoulder, elbow, 0.07, 0.061), ("limb", elbow, wrist, 0.061, 0.049)]
    shape.sculpt(lumps, "fabric", _knit, voxel=0.013, smooth=6, triangles=1450)
    return shape


def _hand(shape, at, out, inward):
    """A mitten with a thumb. `out` points along the fingers, `inward` to the thumb's side."""
    x, y, z = at
    tip = tuple(a + b * 0.032 for a, b in zip(at, out))
    thumb = [tuple(a + b * k + c * m for a, b, c in zip(at, out, inward)) for k, m in ((-0.01, 0.022), (0.022, 0.052))]
    shape.sculpt(
        [("limb", (x, y, z), tip, 0.043, 0.036), ("limb", *thumb, 0.021, 0.017)],
        "skin", srgb(SKIN), voxel=0.009, smooth=4, triangles=150,
    )  # fmt: skip


def _collar(shape):
    shape.tube([(0, -0.01, 0.94), (0, -0.015, 1.045)], 0.073, "skin", srgb(SKIN), detail=10)
    shape.ring(0.094, 0.031, (0, -0.012, 0.977), "fabric", srgb(WHITE), detail=16, sides=6)


def _cuff(shape, elbow, wrist):
    past = [w + (w - e) * 0.1 for e, w in zip(elbow, wrist)]
    before = [w - (w - e) * 0.1 for e, w in zip(elbow, wrist)]
    shape.tube([before, wrist, past], [0.05, 0.057, 0.049], "fabric", srgb(WHITE), detail=10)


def _shoe(shape, x, y, turn):
    with shape.placed((x, y, 0), (0, 0, turn)):
        shape.sculpt(
            [
                ("ball", (0, -0.045, 0.058), (0.068, 0.118, 0.052)),
                ("ball", (0, 0.015, 0.095), (0.058, 0.062, 0.058)),
            ],
            "satin", srgb(0xD9604C), voxel=0.013, triangles=200,
        )  # fmt: skip
        rim = [(0.93, 0.0), (1, 0.01), (1, 0.024), (0.6, 0.034)]
        shape.lathe(rim, (0, -0.043, 0), "satin", srgb(0xFFF0DC), detail=14, scale=(0.071, 0.121, 1))


def _bodies():
    trousers = srgb(0x4B4468)
    seated = [
        ((side * 0.13, -0.01, 0.92), (side * 0.25, -0.1, 0.75), (side * 0.105, -0.3, 0.735)) for side in (-1, 1)
    ]
    standing = [
        ((-0.13, -0.01, 0.92), (-0.262, -0.075, 0.755), (-0.182, -0.275, 0.845)),
        ((0.13, -0.01, 0.92), (0.255, -0.07, 0.75), (0.178, -0.268, 0.765)),
    ]
    out = {}
    out["seated-shirt"] = _shirt("seated-shirt", 201, seated)
    shape = out["seated-rest"] = Shape("seated-rest", 202)
    _collar(shape)
    for side, (_, elbow, wrist) in zip((-1, 1), seated):
        _cuff(shape, elbow, wrist)
        _hand(shape, (side * 0.062, -0.335, 0.735), (-side * 0.5, -0.7, 0.2), (-side * 0.55, -0.1, 0.8))
    shape.sculpt(
        [
            ("ball", (0, 0.03, 0.53), (0.19, 0.17, 0.09)),
            ("limb", (0.09, 0.0, 0.54), (0.12, -0.34, 0.53), 0.09, 0.075),
            ("limb", (-0.09, 0.0, 0.54), (-0.12, -0.34, 0.53), 0.09, 0.075),
            ("limb", (0.12, -0.34, 0.53), (0.12, -0.31, 0.12), 0.075, 0.06),
            ("limb", (-0.12, -0.34, 0.53), (-0.13, -0.39, 0.12), 0.075, 0.06),
        ],
        "fabric", trousers, voxel=0.015, smooth=6, triangles=950,
    )  # fmt: skip
    _shoe(shape, 0.12, -0.325, 0.1)
    _shoe(shape, -0.13, -0.405, -0.16)
    for part in out.values():
        part.verts = [v - transform((0, 0, SEAT)).to_translation() for v in part.verts]

    out["standing-shirt"] = _shirt("standing-shirt", 203, standing)
    shape = out["standing-rest"] = Shape("standing-rest", 204)
    _collar(shape)
    for _, elbow, wrist in standing:
        _cuff(shape, elbow, wrist)
    # The right hand grips upright things, the left lies open under flat ones.
    _hand(shape, RIGHT, (0.12, -0.75, 0.3), (0.75, -0.3, 0.45))
    _hand(shape, LEFT, (-0.1, -1, 0.05), (0.85, 0.0, 0.45))
    shape.sculpt(
        [
            ("ball", (0, 0.025, 0.53), (0.188, 0.162, 0.11)),
            ("limb", (0.088, 0.02, 0.5), (0.1, -0.005, 0.3), 0.098, 0.08),
            ("limb", (-0.088, 0.02, 0.5), (-0.1, 0.0, 0.3), 0.098, 0.08),
            ("limb", (0.1, -0.005, 0.3), (0.104, 0.02, 0.105), 0.08, 0.07),
            ("limb", (-0.1, 0.0, 0.3), (-0.108, 0.015, 0.105), 0.08, 0.07),
        ],
        "fabric", trousers, voxel=0.015, smooth=6, triangles=900,
    )  # fmt: skip
    _shoe(shape, 0.108, 0.0, 0.2)
    _shoe(shape, -0.112, -0.012, -0.28)
    return out


def parts():
    """Every part by name, as unfinished shapes in their own frames."""
    out = _bodies()
    for style in ("short", "bob", "bun"):
        out[f"hair-{style}"] = shape = Shape(f"hair-{style}", 206)
        with shape.placed(FACE):
            hair(shape, style, (0.78,) * 3, (1.0,) * 3, 1100)
    out["head"] = shape = Shape("head", 205)
    with shape.placed(FACE):
        head(shape, triangles=1800)
    bare = Shape("torso", 0).sculpt(_TORSO, "fabric", CLOTH, voxel=0.013, smooth=6, triangles=1700)
    out["apron"] = belongings.apron(bare)
    out["mug"] = belongings.mug()
    out["book"] = belongings.book()
    out["paints"] = belongings.paints(RIGHT, LEFT)
    out["seedling"] = belongings.seedling(LEFT)
    for name, make in (("beret", belongings.beret), ("straw-hat", belongings.straw_hat)):
        made = make()
        made.verts = [v + transform(FACE).to_translation() for v in made.verts]
        out[name] = made
    return out
