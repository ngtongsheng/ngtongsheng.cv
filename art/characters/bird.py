"""The birds that circle the island: small round white ones with plum-grey wings, dark enough underneath to stand out
against the day sky. They face -Y.

One body and one wing serve all nine. The wing reaches along +X from its shoulder; the browser turns it half round for
the other side, which a flat wing that looks the same above and below allows.
"""

from characters.blade import blade
from kit.palette import INK, MUSTARD
from kit.shaping import Shape, mix, smoothstep, srgb, transform

WHITE, SHADED, WING, TIP = srgb(0xEFE7EE), srgb(0x8F81AC), srgb(0xA697C0), srgb(0x43355F)
PLACES = {"bird-shoulder": transform((0.055, -0.01, 0.022))}


def _body():
    shape = Shape("bird-body", 521)
    front = shape.sculpt(
        [
            ("ball", (0, 0.015, 0), (0.088, 0.15, 0.084)),
            ("ball", (0, -0.12, 0.052), (0.078, 0.076, 0.074)),
            ("limb", (0, 0.09, 0.0), (0, 0.19, 0.022), 0.052, 0.02),
        ],
        "satin", lambda v: mix(SHADED, WHITE, smoothstep(-0.02, 0.07, v.z)), voxel=0.009, smooth=4, triangles=750,
    )  # fmt: skip
    fan = [(-0.02, 0.15), (-0.085, 0.29), (-0.035, 0.27), (0.0, 0.305), (0.035, 0.27), (0.085, 0.29), (0.02, 0.15)]
    blade(shape, fan, 0.008, "satin", lambda p, r: mix(WING, TIP, smoothstep(0.2, 0.26, p.y)), steps=2,
          rings=(0.6,), at=(0, 0, 0.022))  # fmt: skip
    shape.lathe([(0.032, 0), (0.022, 0.035), (0, 0.068)], (0, -0.18, 0.042), "satin", srgb(MUSTARD), turn=(1.62, 0, 0),
                detail=10)  # fmt: skip
    for side in (-1, 1):
        shape.ball((0.014, 0.01, 0.018), front(side * 0.038, 0.07, -0.002), "gloss", srgb(INK), detail=10)
        shape.ball(0.0046, front(side * 0.038 + 0.005, 0.078, 0.008), "gloss", (1, 1, 1), detail=6)
    return shape


def _wing():
    shape = Shape("bird-wing", 522)
    outline = [(-0.01, -0.055), (0.16, -0.095), (0.33, -0.07), (0.47, 0.01), (0.385, 0.028), (0.37, 0.075),
               (0.27, 0.065), (0.215, 0.112), (0.12, 0.09), (0.0, 0.07)]  # fmt: skip
    blade(shape, outline, 0.014, "satin", lambda p, r: mix(WING, TIP, smoothstep(0.2, 0.34, p.x)), steps=2,
          rings=(0.55, 0.84))  # fmt: skip
    return shape


def parts():
    return {"bird-body": _body(), "bird-wing": _wing()}
