"""The island's sheep: a woolly cream lump on four short dark legs, with a dark face. They face -Y.

One body, one head and one leg serve all six; the browser gives them their sizes. The head's origin is where the neck
turns, the leg hangs from its hip.
"""

import math

from kit.palette import INK
from kit.shaping import Shape, mix, smoothstep, srgb, transform

WOOL, SHADED_WOOL = srgb(0xFFF4E3), srgb(0xF0DDC8)
FACE, HOOF = srgb(0x6E5468), srgb(0x33263A)
# Height of the hips, which is also the length of a leg.
HIP = 0.31
PLACES = {
    "sheep-neck": transform((0, -0.29, 0.54)),
    **{
        f"sheep-hip-{k}": transform((side * 0.115, y, HIP))
        for k, (side, y) in enumerate(((-1, -0.13), (1, -0.13), (-1, 0.19), (1, 0.19)))
    },
}
_MIDDLE, _RADII = (0, 0.03, 0.47), (0.235, 0.31, 0.205)


def _wool(v):
    return mix(SHADED_WOOL, WOOL, smoothstep(0.3, 0.55, v.z))


def _body():
    shape = Shape("sheep-body", 401)
    lumps = [("ball", _MIDDLE, _RADII)]
    # Puffs spread evenly over the lump, each a little different.
    count, turn = 30, math.pi * (3 - math.sqrt(5))
    for k in range(count):
        up = 1 - 2 * (k + 0.5) / count
        out = math.sqrt(1 - up * up)
        aim = (out * math.cos(k * turn), out * math.sin(k * turn), up)
        at = tuple(m + a * r * 0.9 for m, a, r in zip(_MIDDLE, aim, _RADII))
        lumps.append(("ball", at, (0.092 + shape.jitter(0.014),) * 3))
    lumps.append(("ball", (0, 0.37, 0.53), (0.078, 0.078, 0.078)))
    shape.sculpt(lumps, "fabric", _wool, voxel=0.015, smooth=2, triangles=2500)
    return shape


def _head():
    shape = Shape("sheep-head", 402)
    front = shape.sculpt(
        [
            ("ball", (0, -0.075, 0.075), (0.122, 0.112, 0.118)),
            ("limb", (0, -0.1, 0.055), (0, -0.175, -0.005), 0.1, 0.072),
            ("limb", (0.09, -0.04, 0.11), (0.215, -0.045, 0.065), 0.036, 0.028),
            ("limb", (-0.09, -0.04, 0.11), (-0.215, -0.045, 0.065), 0.036, 0.028),
        ],
        "fur", FACE, voxel=0.01, smooth=4, triangles=800,
    )  # fmt: skip
    # A woolly neck, which shows when the head is down in the grass.
    puffs = [(0, 0.11, -0.06, 0.11), (0.05, 0.075, 0.02, 0.07), (-0.055, 0.07, 0.015, 0.072), (0, 0.045, 0.035, 0.078),
             (0.052, 0.02, -0.02, 0.066), (-0.05, 0.015, -0.015, 0.068), (0, -0.015, 0.02, 0.074), (0, 0.045, -0.06, 0.08)]  # fmt: skip
    shape.sculpt(
        [("ball", (x, y, z), (r, r, r)) for x, y, z, r in puffs], "fabric", WOOL, voxel=0.013, smooth=1, triangles=460
    )
    tuft = [(0, -0.075, 0.2, 0.062), (0.062, -0.05, 0.178, 0.048), (-0.062, -0.05, 0.178, 0.048),
            (0.025, -0.125, 0.182, 0.042), (-0.03, -0.01, 0.182, 0.05)]  # fmt: skip
    shape.sculpt(
        [("ball", (x, y, z), (r, r, r)) for x, y, z, r in tuft], "fabric", WOOL, voxel=0.011, smooth=2, triangles=420
    )
    for side in (-1, 1):
        shape.ball((0.028, 0.012, 0.033), front(side * 0.05, 0.075, -0.001), "gloss", (0.93, 0.9, 0.86), detail=10)
        shape.ball((0.017, 0.009, 0.022), front(side * 0.047, 0.07, 0.009), "gloss", srgb(INK), detail=8)
        shape.ball(0.0055, front(side * 0.047 + 0.006, 0.079, 0.019), "gloss", (1, 1, 1), detail=6)
        shape.ball((0.018, 0.006, 0.01), front(side * 0.075, 0.018, 0.001), "satin", srgb(0xC4708A), detail=8)
    shape.ball((0.022, 0.012, 0.012), front(0, 0.004, 0.002), "satin", srgb(0xE7909E), detail=8)
    lip = [front(x, z, 0.002) for x, z in ((-0.024, -0.026), (0.0, -0.036), (0.024, -0.026))]
    shape.tube(lip, 0.0036, "satin", srgb(0x2A1C30), detail=4, steps=3)
    return shape


def _leg():
    shape = Shape("sheep-leg", 403)
    shape.tube([(0, 0, 0.08), (0, 0, -HIP + 0.05)], [0.052, 0.042], "fur", FACE, detail=10)
    shape.lathe(
        [(0, 0.066), (0.044, 0.062), (0.054, 0.022), (0.05, 0.0), (0, 0.0)], (0, -0.008, -HIP), "satin", HOOF, detail=9
    )
    return shape


def parts():
    return {"sheep-body": _body(), "sheep-head": _head(), "sheep-leg": _leg()}
