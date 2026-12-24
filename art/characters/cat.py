"""The island's cats. They face -Y and share one round build; the pose and coat change."""

import math

from kit.palette import INK
from kit.shaping import Shape, mix, smoothstep, srgb, transform

CREAM_FUR = srgb(0xFFF0DA)


def _coat(base, pale_spots):
    """Orange tabby: darker bars over the back, cream where `pale_spots` (centre, radius) say."""
    fur, dark = srgb(base), mix(srgb(base), srgb(0xA8501C), 0.75)

    def colour(v):
        bars = smoothstep(0.35, 0.75, math.sin(v.y * 34 + abs(v.x) * 9 + v.z * 7))
        out = mix(fur, dark, bars * 0.6)
        for centre, radius in pale_spots:
            out = mix(CREAM_FUR, out, smoothstep(radius * 0.75, radius, math.dist(v, centre)))
        return out

    return colour


def _face_marks(v):
    """Where the head has its forehead bars and its pale muzzle."""
    mask = 1 - smoothstep(0.075, 0.115, math.dist(v, (0, -0.15, -0.055)))
    bars = (
        smoothstep(0.3, 0.7, math.cos(v.x * 62))
        * smoothstep(0.06, 0.11, v.z)
        * (1 - smoothstep(0.0, 0.09, abs(v.x) - 0.03))
    )
    return bars, mask


def _face(base):
    def colour(v):
        bars, mask = _face_marks(v)
        return mix(mix(srgb(base), srgb(0xA8501C), bars * 0.6), CREAM_FUR, mask)

    return colour


def _head(shape, colour, asleep=False, triangles=4200, eyes=None, lids=None):
    """`eyes` and `lids` take the open and shut eyes as shapes of their own, for a cat that blinks."""
    front = shape.sculpt(
        [
            ("ball", (0, 0, 0), (0.17, 0.145, 0.14)),
            ("ball", (0.075, -0.05, -0.045), (0.09, 0.085, 0.075)),
            ("ball", (-0.075, -0.05, -0.045), (0.09, 0.085, 0.075)),
            ("ball", (0.026, -0.135, -0.048), (0.038, 0.034, 0.032)),
            ("ball", (-0.026, -0.135, -0.048), (0.038, 0.034, 0.032)),
            ("limb", (0.095, 0.005, 0.085), (0.13, 0.01, 0.205), 0.062, 0.012),
            ("limb", (-0.095, 0.005, 0.085), (-0.13, 0.01, 0.205), 0.062, 0.012),
        ],
        "fur", colour, voxel=0.01, smooth=4, triangles=triangles,
    )  # fmt: skip
    for side in (-1, 1):
        shape.ball(
            (0.028, 0.008, 0.048),
            (side * 0.113, -0.037, 0.128),
            "satin",
            srgb(0xF4A4B8),
            turn=(0.12, side * 0.28, side * 0.15),
            detail=10,
        )
        if asleep or lids:
            lid = [front(side * x, z, 0.002) for x, z in ((0.045, 0.012), (0.07, -0.002), (0.098, 0.012))]
            # Separate lids are white: they take a colour per copy, pale on a dark coat.
            (lids or shape).tube(lid, 0.0055, "satin", (1, 1, 1) if lids else srgb(INK), detail=5, steps=4)
        if not asleep:
            (eyes or shape).ball(
                (0.024, 0.011, 0.031),
                front(side * 0.068, 0.014, -0.003),
                "gloss",
                srgb(INK),
                turn=(0, 0, side * 0.4),
                detail=12,
            )
            (eyes or shape).ball(
                0.0075, front(side * 0.068 + 0.008, 0.027, 0.009), "gloss", (1, 1, 1), detail=6
            )
        for k in (-1, 0, 1):
            start = front(side * 0.045, -0.05 + k * 0.012, 0.0)
            shape.tube(
                [start, (side * 0.2, start.y - 0.01, -0.052 + k * 0.032)],
                [0.0018, 0.0008],
                "satin",
                CREAM_FUR,
                detail=3,
            )
    shape.ball((0.014, 0.01, 0.01), front(0, -0.026, 0.0), "satin", srgb(0xE8788A), detail=8)
    for side in (-1, 1):
        lip = [front(side * x, z, 0.001) for x, z in ((0.0, -0.05), (0.014, -0.066), (0.034, -0.06))]
        shape.tube(lip, 0.0032, "satin", srgb(0x7A3B34), detail=5, steps=3)
    return front


SITTING = [
    ("ball", (0, 0.06, 0.17), (0.155, 0.17, 0.17)),
    ("ball", (0, -0.02, 0.29), (0.115, 0.11, 0.15)),
    ("ball", (0.115, 0.03, 0.1), (0.075, 0.13, 0.1)),
    ("ball", (-0.115, 0.03, 0.1), (0.075, 0.13, 0.1)),
    ("limb", (0.055, -0.09, 0.26), (0.055, -0.13, 0.03), 0.045, 0.04),
    ("limb", (-0.055, -0.09, 0.26), (-0.055, -0.13, 0.03), 0.045, 0.04),
    ("ball", (0.055, -0.155, 0.027), (0.043, 0.055, 0.03)),
    ("ball", (-0.055, -0.155, 0.027), (0.043, 0.055, 0.03)),
]
SITTING_TAIL = [
    ("limb", (0, 0.2, 0.06), (0.17, 0.2, 0.045), 0.05, 0.045),
    ("limb", (0.17, 0.2, 0.045), (0.23, 0.03, 0.04), 0.045, 0.04),
    ("limb", (0.23, 0.03, 0.04), (0.17, -0.11, 0.04), 0.04, 0.032),
]
SITTING_PALE = [((0, -0.14, 0.28), 0.1), ((0.055, -0.16, 0.0), 0.085), ((-0.055, -0.16, 0.0), 0.085)]
# Curled into a loaf with the chin on its paws.
NAPPING = [
    ("ball", (0, 0.06, 0.12), (0.165, 0.25, 0.125)),
    ("ball", (0, -0.1, 0.13), (0.13, 0.13, 0.115)),
    ("ball", (0.08, 0.17, 0.08), (0.12, 0.13, 0.085)),
    ("ball", (-0.08, 0.17, 0.08), (0.12, 0.13, 0.085)),
    ("ball", (0.06, -0.24, 0.032), (0.045, 0.075, 0.033)),
    ("ball", (-0.05, -0.25, 0.032), (0.045, 0.075, 0.033)),
]
NAPPING_TAIL = [
    ("limb", (0.05, 0.3, 0.05), (0.2, 0.2, 0.045), 0.05, 0.045),
    ("limb", (0.2, 0.2, 0.045), (0.22, -0.02, 0.04), 0.045, 0.04),
    ("limb", (0.22, -0.02, 0.04), (0.14, -0.17, 0.036), 0.04, 0.03),
]
NAPPING_PALE = [((0, -0.22, 0.1), 0.08), ((0.06, -0.3, 0.02), 0.07), ((-0.05, -0.31, 0.02), 0.07)]


def sitting_cat(name, seed, base, goggles=False):
    shape = Shape(name, seed)
    shape.sculpt(
        SITTING + SITTING_TAIL, "fur", _coat(base, SITTING_PALE), voxel=0.013, smooth=5, triangles=5000
    )
    with shape.placed((0, -0.055, 0.49), (0.05, 0, 0)):
        _head(shape, _face(base))
        if goggles:
            _goggles(shape)
    return shape


def _goggles(shape):
    """Rider's goggles, pushed up on the forehead."""
    for side in (-1, 1):
        at = (side * 0.06, -0.128, 0.092)
        aim = (math.pi / 2 - 0.5, 0, side * 0.3)
        shape.ring(0.045, 0.012, at, "satin", srgb(INK), turn=aim, detail=20, sides=8)
        shape.lathe([(0.042, 0), (0.03, 0.012), (0, 0.017)], at, "gloss", srgb(0x7FD8E8), turn=aim, detail=16)
    band = [
        (math.cos(a) * 0.168, math.sin(a) * 0.146, 0.078 - 0.02 * math.sin(a))
        for a in [k / 24 * math.tau for k in range(25)]
    ]
    shape.tube(band, 0.011, "fabric", srgb(INK), detail=6)


def napping_cat(name, seed, base):
    """Curled into a loaf with the tail wrapped round and the chin on its paws."""
    shape = Shape(name, seed)
    shape.sculpt(
        NAPPING + NAPPING_TAIL, "fur", _coat(base, NAPPING_PALE), voxel=0.012, smooth=5, triangles=5000
    )
    with shape.placed((0, -0.2, 0.235), (0.12, 0.1, -0.1)):
        _head(shape, _face(base), asleep=True)
    return shape


# --- The other cats of the island ---------------------------------------------------------------------------------
# Lit live and drawn as copies: three bodies, one head with open and shut eyes, one tail and one leg serve them all.
# Their fur is one grey pattern that the browser colours per cat. The vertex colour is (stripe, open, pale): how much
# of a darker stripe, how much light reaches the spot (the export fills it in) and how much of the cream patches.

# Height of a walking cat's hips, which is also the length of its legs.
HIP = 0.17
TAIL = [(0, 0, 0), (0.16, 0.0, -0.008), (0.232, -0.13, -0.013), (0.18, -0.29, -0.018)]
PLACES = {
    "sit-head": transform((0, -0.055, 0.49), (0.05, 0, 0)),
    "nap-head": transform((0, -0.2, 0.235), (0.12, 0.1, -0.1)),
    "walk-head": transform((0, -0.175, 0.385)),
    "sit-tail": transform((0, 0.2, 0.062)),
    "nap-tail": transform((0, 0.285, 0.055)),
    # The same tail stood on end, its tip curled forward over the back.
    "walk-tail": transform((0, 0.19, 0.24), (-0.3, 0, 0)) @ transform(turn=(0, -math.pi / 2, 0), scale=(1, 0.6, 1)),
    **{
        f"walk-hip-{k}": transform((side * 0.068, y, HIP))
        for k, (side, y) in enumerate(((-1, -0.095), (1, -0.095), (-1, 0.11), (1, 0.11)))
    },
}
_WALKING = [
    ("ball", (0, 0.07, 0.2), (0.122, 0.155, 0.112)),
    ("ball", (0, -0.075, 0.212), (0.11, 0.115, 0.115)),
    ("limb", (0, -0.085, 0.22), (0, -0.155, 0.33), 0.088, 0.078),
]


def _marks(pale):
    """The grey pattern of a body: the rider's cat's stripes, and pale patches given as (centre, radius)."""

    def colour(v):
        bars = smoothstep(0.35, 0.75, math.sin(v.y * 34 + abs(v.x) * 9 + v.z * 7))
        dark = 1.0
        for centre, radius in pale:
            dark *= smoothstep(radius * 0.75, radius, math.dist(v, centre))
        return (bars, 1.0, 1 - dark)

    return colour


def _face_coat(v):
    bars, mask = _face_marks(v)
    return (bars, 1.0, mask)


def _bodies():
    out = {}
    for name, seed, lumps, pale, triangles in (
        ("cat-sit", 301, SITTING, SITTING_PALE, 2000),
        ("cat-nap", 302, NAPPING, NAPPING_PALE, 1900),
        ("cat-walk", 303, _WALKING, [((0, -0.2, 0.2), 0.1)], 1500),
    ):
        out[name] = Shape(name, seed)
        out[name].sculpt(lumps, "fur", _marks(pale), voxel=0.013, smooth=5, triangles=triangles)
    return out


def parts():
    """The shared parts by name. Head, eyes and lids are in the head's frame, a leg hangs from its hip."""
    out = _bodies()
    head, eyes, lids = (Shape(name, 304) for name in ("cat-head", "cat-eyes", "cat-lids"))
    front = _head(head, _face_coat, triangles=2300, eyes=eyes, lids=lids)
    out.update({"cat-head": head, "cat-eyes": eyes, "cat-lids": lids})
    # A gold ring behind the eyes, which a dark cat needs to have eyes at all.
    iris = out["cat-iris"] = Shape("cat-iris", 305)
    for side in (-1, 1):
        iris.ball(
            (0.033, 0.009, 0.041),
            front(side * 0.068, 0.014, -0.005),
            "gloss",
            srgb(0xF2C24E),
            turn=(0, 0, side * 0.4),
            detail=10,
        )
    tail = out["cat-tail"] = Shape("cat-tail", 306)
    tail.tube(TAIL, [0.052, 0.046, 0.042, 0.033], "fur", _marks([]), detail=10, steps=5)
    for end, radius in ((TAIL[0], 0.052), (TAIL[-1], 0.033)):
        tail.ball(radius, end, "fur", _marks([]), detail=10)
    leg = out["cat-leg"] = Shape("cat-leg", 307)
    leg.sculpt(
        [
            ("limb", (0, 0.004, -0.01), (0, -0.004, -HIP + 0.03), 0.045, 0.036),
            ("ball", (0, -0.016, -HIP + 0.028), (0.041, 0.052, 0.028)),
        ],
        "fur", _marks([((0, -0.02, -HIP), 0.058)]), voxel=0.008, smooth=3, triangles=220,
    )  # fmt: skip
    return out
