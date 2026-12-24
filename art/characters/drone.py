"""The delivery drone: a mustard pod with a cyan eye, four guarded rotors and a wooden parcel. It faces -Y.

The rotor is one part drawn four times at `PLACES`; "drone-light" is painted to glow by the browser.
"""

import math

from characters.blade import blade
from kit.palette import CORAL, CREAM, DARK_WOOD, INK, WHITE, WOOD
from kit.shaping import Shape, mix, smoothstep, srgb, transform

REACH_X, REACH_Y, HUB = 0.43, 0.35, 0.125
HUBS = [(sx * REACH_X, sy * REACH_Y, HUB) for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1))]
PLACES = {f"drone-rotor-{k}": transform(at) for k, at in enumerate(HUBS)} | {
    "drone-light": transform((0, -0.262, 0.012))
}
CYAN = srgb(0x7FE8FF)
# The palette's mustard turns to cream under a glaze in full sun.
DEEP_MUSTARD = 0xE59A14


def _paintwork(v):
    """A cream band round the middle of the mustard pod."""
    band = smoothstep(-0.052, -0.04, v.z) * (1 - smoothstep(-0.014, -0.002, v.z))
    return mix(srgb(DEEP_MUSTARD), srgb(CREAM), band)


def _shell():
    shape = Shape("drone-shell", 541)
    shape.sculpt(
        [
            ("ball", (0, 0.0, 0.0), (0.245, 0.262, 0.118)),
            ("ball", (0, -0.02, 0.055), (0.17, 0.185, 0.11)),
            ("ball", (0, 0.13, 0.0), (0.17, 0.15, 0.095)),
        ],
        "satin", _paintwork, voxel=0.013, smooth=5, triangles=1100,
    )  # fmt: skip
    return shape


def _frame():
    shape = Shape("drone-frame", 542)
    ink = srgb(INK)
    for x, y, z in HUBS:
        side, ahead = math.copysign(1, x), math.copysign(1, y)
        shape.tube([(side * 0.17, ahead * 0.14, 0.01), (x, y, z - 0.055)], [0.034, 0.026], "satin", ink, detail=7)
        shape.lathe([(0, 0), (0.04, 0.006), (0.046, 0.05), (0.03, 0.07), (0, 0.07)], (x, y, z - 0.085), "satin",
                    srgb(CREAM), detail=12)  # fmt: skip
        # A guard round each rotor, held by two spokes.
        shape.ring(0.215, 0.014, (x, y, z - 0.012), "satin", srgb(CORAL), detail=22, sides=5)
        for k in (0, math.pi):
            aim = math.atan2(y, x) + math.pi / 2 + k
            end = (x + math.cos(aim) * 0.215, y + math.sin(aim) * 0.215, z - 0.012)
            shape.tube([(x, y, z - 0.035), end], 0.008, "satin", ink, detail=4)
    # Skids.
    for side in (-1, 1):
        shape.tube([(side * 0.17, -0.19, -0.165), (side * 0.19, -0.1, -0.175), (side * 0.19, 0.12, -0.175),
                    (side * 0.17, 0.2, -0.16)], 0.016, "satin", ink, detail=6, steps=2)  # fmt: skip
        for y in (-0.09, 0.11):
            shape.tube([(side * 0.12, y * 0.8, -0.07), (side * 0.188, y, -0.172)], 0.012, "satin", ink, detail=5)
    # The eye's rim and an aerial with a coral bead.
    shape.ring(0.074, 0.017, (0, -0.25, 0.012), "satin", ink, turn=(math.pi / 2, 0, 0), detail=20, sides=6)
    shape.tube([(0, 0.06, 0.14), (0, 0.11, 0.25)], 0.007, "satin", ink, detail=5)
    shape.ball(0.024, (0, 0.112, 0.262), "gloss", srgb(CORAL), detail=10)
    return shape


def _light():
    shape = Shape("drone-light", 543)
    shape.ball((0.066, 0.032, 0.066), (0, -0.252, 0.012), "satin", CYAN, detail=16)
    shape.ball((0.03, 0.014, 0.022), (0, 0.262, 0.0), "satin", CYAN, detail=10)
    return shape


def _parcel():
    shape = Shape("drone-parcel", 544)
    top = -0.245
    middle = (0, 0.0, top - 0.11)
    shape.box((0.29, 0.27, 0.21), middle, "satin", srgb(WOOD), bevel=0.022, rounds=2)
    for z in (-0.085, 0.085):
        shape.box((0.3, 0.28, 0.026), (0, 0, middle[2] + z), "satin", srgb(DARK_WOOD), bevel=0.008)
    # Coral ribbon over the top, tied in a bow.
    shape.box((0.05, 0.285, 0.012), (0, 0, top + 0.002), "satin", srgb(CORAL), bevel=0.004)
    shape.box((0.305, 0.05, 0.012), (0, 0, top + 0.003), "satin", srgb(CORAL), bevel=0.004)
    for side in (-1, 1):
        shape.ring(0.03, 0.009, (side * 0.03, 0, top + 0.024), "satin", srgb(CORAL), turn=(math.pi / 2, side * 0.5, 0),
                   detail=12, sides=5)  # fmt: skip
    # A paper label, and the strings it hangs by.
    shape.box((0.12, 0.008, 0.075), (0.035, -0.137, middle[2] + 0.005), "satin", srgb(WHITE), bevel=0.003)
    for sx in (-1, 1):
        for sy in (-1, 1):
            shape.tube([(sx * 0.13, sy * 0.12, top), (sx * 0.075, sy * 0.09, -0.075)], 0.006, "satin", srgb(CREAM),
                       detail=4)  # fmt: skip
    return shape


def _rotor():
    shape = Shape("drone-rotor", 545)
    ink, cream = srgb(INK), srgb(CREAM)
    outline = [(0.012, -0.016), (0.09, -0.042), (0.165, -0.028), (0.19, 0.0), (0.165, 0.022), (0.08, 0.026),
               (0.012, 0.016)]  # fmt: skip
    for turn in (0, math.pi):
        blade(shape, outline, 0.006, "satin", lambda p, r: mix(ink, cream, smoothstep(0.13, 0.15, p.x)), steps=2,
              rings=(0.6,), turn=(0, 0, turn))  # fmt: skip
    shape.ball((0.026, 0.026, 0.022), (0, 0, 0.004), "gloss", ink, detail=10)
    return shape


def parts():
    return {
        "drone-shell": _shell(),
        "drone-frame": _frame(),
        "drone-light": _light(),
        "drone-parcel": _parcel(),
        "drone-rotor": _rotor(),
    }
