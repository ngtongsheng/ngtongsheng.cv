"""The cafe corner of the island, as a still.

Usage: node art/run-blender.mjs art/scenes/cafe-corner.py --look dawn|day|dusk|night [--out file.png] [--samples 256]
       [--percent 100] [--device gpu|cpu] [--save] [--view still|<name in VIEWS>]
"""

import argparse
import math
import os
import sys

import bpy
from mathutils import Vector

ART = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ART)

from buildings import cafe
from characters import rider
from characters.cat import napping_cat
from characters.person import seated_villager
from kit import studio
from kit.palette import MUSTARD, TEAL
from kit.shaping import copy_of, group, srgb, transform
from land import corner, sky
from props import lamp, plants, storage, table
from props.lights import string_lights

CAFE_AT, CAFE_TURN = (-1.5, 2.1), -0.3
TREE = (-6.1, 3.9)
LAMP = (3.3, 0.15)
RIDER, RIDER_TURN, RIDER_SCALE = (4.35, -2.35), -0.42, 1.16
WARM = (1.0, 0.62, 0.3)

VIEWS = {
    "still": ((2.2, -18.2, 5.3), (0.15, 0.0, 1.88), 41.5),
    "cafe": ((0.5, -9, 3.2), (-1.4, 0, 2.2), 40),
    "roof": ((0.5, -9, 6.5), (-1.4, 0, 4.4), 50),
    "rider": ((3.6, -7.4, 2.0), (4.6, -1.8, 0.9), 50),
    "table": ((-2.4, -7.0, 1.9), (-3.4, -1.2, 0.8), 50),
    "yard": ((6.4, -5.2, 2.0), (1.6, 0.8, 0.9), 40),
    "tree": ((-4.5, -9, 3.0), (-6.4, 3, 2.4), 45),
}


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument("--look", choices=LOOKS, default="day")
    parser.add_argument("--out")
    parser.add_argument("--samples", type=int, default=256)
    parser.add_argument("--percent", type=int, default=100)
    parser.add_argument("--device", choices=("gpu", "cpu"), default="gpu")
    parser.add_argument("--save", action="store_true", help="also write the .blend next to the still")
    parser.add_argument("--view", choices=VIEWS, default="still")
    return parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])


def model():
    """Builds everything. Returns the points that carry light."""
    scenery, movers = group("scenery"), group("movers")
    land = group("land", scenery)
    house = group("house", scenery)
    props = group("props", scenery)
    planting = group("planting", scenery)

    corner.build(land)

    # The cafe is modelled at the origin, then moved as one.
    placed = transform((*CAFE_AT, 0.0), (0, 0, CAFE_TURN))
    built = cafe.build(house, movers)
    for item in built["objects"]:
        item.matrix_world = placed @ item.matrix_world

    def by_cafe(x, y, turn=0.0, scale=1.0, z=None):
        spot = placed @ Vector((x, y, 0))
        ground = corner.height(spot.x, spot.y) if z is None else z
        return transform((spot.x, spot.y, ground), (0, 0, turn + CAFE_TURN), scale)

    dining = table.table_set("table-mustard", 71, MUSTARD, stools=(math.pi, 0.25), cups=((-0.17, -0.1),)).finish(props)
    dining.matrix_world = by_cafe(-2.75, -3.45, 0.35)
    villager = seated_villager("villager", 72, 0x7BC8E0, 0xC66A3D, table.SEAT + 0.02).finish(props, weighted=False)
    villager.matrix_world = dining.matrix_world @ transform((-0.8, 0.0, 0), (0, 0, math.pi / 2 - 0.12))
    sunny = table.table_set("table-teal", 73, TEAL, stools=(3.3, -0.5), cups=((0.24, 0.2),)).finish(props)
    sunny.matrix_world = by_cafe(2.2, -2.95, 0.2)
    cat = napping_cat("cafe-cat", 74, 0xF0A04A).finish(movers, weighted=False)
    cat.matrix_world = sunny.matrix_world @ transform((-0.12, -0.05, table.TOP), (0, 0, 0.35), 1.1)

    box, keg = storage.crate(), storage.barrel()
    for x, y, turn, scale, z in [
        (3.3, -0.95, 0.2, 1.25, None),
        (3.28, -0.93, -0.25, 0.95, 0.63),
        (3.95, -0.45, 0.6, 1.0, None),
    ]:
        copy_of(box, props, by_cafe(x, y, turn, scale, z))
    for x, y, turn, scale in [(3.36, 0.3, 0.3, 1.1), (3.22, -1.74, 1.1, 0.85), (-3.05, -1.35, 0.5, 1.05)]:
        copy_of(keg, props, by_cafe(x, y, turn, scale))

    pot, blooms = plants.pot(), plants.flower_kinds()
    for i, (x, y, scale, kind) in enumerate(
        [
            (-0.95, -2.28, 1.15, "coral"),
            (0.98, -2.3, 1.0, "white"),
            (1.32, -2.42, 0.8, "mustard"),
            (-1.3, -2.4, 0.8, "plum"),
            (2.85, -2.2, 1.2, "coral"),
        ]
    ):
        spot = by_cafe(x, y, i * 1.3, scale)
        copy_of(pot, planting, spot)
        for k in range(6):
            a = k * 1.05
            r = 0.0 if k == 5 else 0.1
            lean = transform(
                (math.cos(a) * r, math.sin(a) * r, 0.27), (-math.sin(a) * r * 3, math.cos(a) * r * 3, a), 0.95
            )
            copy_of(blooms["trailing" if k % 3 == 1 else kind], planting, spot @ lean)

    post = lamp.street_lamp().finish(props)
    post.matrix_world = transform((*LAMP, corner.height(*LAMP)), (0, 0, 0.5))
    lamp_glass = post.matrix_world @ Vector(lamp.GLASS)

    eave = [placed @ Vector((x, -2.3, 2.56)) for x in (-2.95, 2.95)]
    tree_top = Vector((TREE[0] + 0.7, TREE[1] - 1.5, 3.3))
    far_post = Vector((-6.1, -1.9, 0))
    far_post.z = corner.height(far_post.x, far_post.y)
    pole = table.Shape("string-pole", seed=75)
    pole.tube(
        [(0, 0, -0.1), (0.02, 0, 1.4), (0, 0, 2.9)], [0.06, 0.05, 0.042], "wood", srgb(0x7A5236), detail=9, steps=3
    )
    pole.ball(0.06, (0, 0, 2.93), "wood", srgb(0x7A5236), detail=10)
    pole.finish(props, at=far_post)
    bulbs = string_lights(
        props,
        [
            (tree_top, far_post + Vector((0, 0, 2.85)), 0.3),
            (far_post + Vector((0, 0, 2.85)), eave[0], 0.3),
            (eave[1], post.matrix_world @ Vector((0, 0, lamp.HEIGHT)), 0.32),
        ],
    )

    plants.round_tree(planting, (*TREE, corner.height(*TREE)))
    rider.build(movers, (*RIDER, corner.height(*RIDER)), RIDER_TURN, RIDER_SCALE)

    clear = [(*(placed @ Vector((x, y, 0))).to_2d(), r) for x, y, r in [
        (-0.4, -2.2, 0.5), (0.4, -2.2, 0.5), (-1.4, 0, 2.05), (0, 0, 2.05), (1.4, 0, 2.05), (3.4, -0.7, 0.8), (3.36, 0.3, 0.35), (3.22, -1.74, 0.3), (-3.05, -1.35, 0.32),
        (2.2, -2.95, 1.0), (-0.95, -2.28, 0.25), (1.1, -2.3, 0.35), (2.75, -2.2, 0.28),
    ]]  # fmt: skip
    clear += [(*TREE, 0.4), (*LAMP, 0.32), (far_post.x, far_post.y, 0.1), (*RIDER, 1.3)]
    seats = placed @ Vector((-2.75, -3.45, 0))
    step = placed @ Vector((0.85, 2.2, 0))
    corner.dress(planting, clear, trodden=[(seats.x, seats.y, 1.05)], bare=[(step.x, step.y, 0.8)])
    heavens = group("sky")
    sky.clouds(heavens)
    sky.smoke(heavens, placed @ built["smoke"])
    return {
        "placed": placed,
        "lamp": lamp_glass,
        "bulbs": bulbs,
        "sign": [placed @ spot for spot in built["sign_bulbs"]],
        "kitchen": placed @ built["back_lantern"],
    }


# What each look sets apart. `lamps` is what everything that burns outdoors gives, as a share of its light at night; `room` is
# in watts and `key` names the light that throws the movers' shadow. `counter` is a weak, very wide light from the other side of
# a low sun, so that the walls that face away from it do not sink to black. The sky has two gradients, see studio.sky; what the
# camera sees of it has to match src/scene/sky/sky-looks.ts.
LOOKS = {
    "dawn": {
        "key": "sun",
        "sun": ((-0.87, 0.5, -0.325), (1.0, 0.7, 0.36), 6.5, math.radians(4.0)),
        "counter": ((0.8, -0.45, -0.4), (0.66, 0.78, 1.0), 1.1, math.radians(70.0)),
        "sky": (
            [(-1, (0.36, 0.32, 0.4)), (0.0, (0.86, 0.78, 0.88)), (0.25, (0.5, 0.66, 1.0)), (1, (0.28, 0.46, 0.95))],
            [
                (-0.64, (0.17, 0.33, 0.74)),
                (-0.48, (0.36, 0.46, 0.8)),
                (-0.34, (0.84, 0.56, 0.58)),
                (-0.22, (1.05, 0.64, 0.28)),
                (-0.1, (1, 0.64, 0.36)),
                (-0.02, (0.8, 0.62, 0.62)),
                (0.08, (0.36, 0.54, 0.88)),
            ],
            0.72,
        ),
        "glows": {"lamp": 0.6, "string": 0.7, "room": 3.5, "headlight": 1.6},
        "room": 90,
        "lamps": 0,
        "film": {"exposure": 0.25, "look": "AgX - High Contrast"},
    },
    "day": {
        "key": "sun",
        "sun": ((0.82, 0.5, -0.6), (1.0, 0.8, 0.56), 6.0, math.radians(3.0)),
        "sky": (
            [(-1, (0.5, 0.4, 0.3)), (0.0, (0.95, 0.85, 0.75)), (0.25, (0.6, 0.78, 1.0)), (1, (0.25, 0.48, 0.95))],
            [
                (-0.35, (0.95, 0.9, 0.84)),
                (-0.15, (0.8, 0.9, 0.96)),
                (-0.03, (0.26, 0.62, 0.98)),
                (0.3, (0.06, 0.34, 0.9)),
            ],
            0.95,
        ),
        "glows": {"lamp": 2.0, "string": 2.2, "room": 1.3, "headlight": 1.2},
        "room": 70,
        "lamps": 0,
        "film": {"exposure": 0.15, "look": "AgX - High Contrast"},
    },
    "dusk": {
        "key": "sun",
        "sun": ((0.88, 0.47, -0.287), (1.0, 0.46, 0.2), 5.5, math.radians(3.0)),
        "counter": ((-0.75, -0.5, -0.4), (0.74, 0.66, 1.0), 1.0, math.radians(70.0)),
        "sky": (
            [(-1, (0.26, 0.14, 0.2)), (0.0, (0.8, 0.46, 0.5)), (0.25, (0.42, 0.36, 0.74)), (1, (0.2, 0.2, 0.56))],
            [
                (-0.64, (0.1, 0.07, 0.28)),
                (-0.5, (0.24, 0.11, 0.38)),
                (-0.34, (0.75, 0.25, 0.32)),
                (-0.22, (1.2, 0.5, 0.2)),
                (-0.12, (1, 0.36, 0.26)),
                (-0.03, (0.5, 0.22, 0.42)),
                (0.08, (0.2, 0.14, 0.42)),
            ],
            0.7,
        ),
        "glows": {"lamp": 7.0, "string": 8.0, "room": 4.0, "headlight": 1.8},
        "room": 60,
        "lamps": 0.35,
        "bloom": (0.2, 2.0),
        "film": {"exposure": 0.35, "look": "AgX - High Contrast"},
    },
    "night": {
        "key": "street-light",
        "sun": ((0.5, 0.75, -0.8), (0.5, 0.66, 1.0), 0.24, math.radians(2.5)),
        "sky": (
            [(-1, (0.02, 0.02, 0.05)), (0.0, (0.07, 0.08, 0.2)), (1, (0.03, 0.05, 0.17))],
            [
                (-0.35, (0.05, 0.035, 0.11)),
                (-0.14, (0.03, 0.03, 0.105)),
                (0.05, (0.009, 0.014, 0.062)),
                (0.4, (0.004, 0.006, 0.03)),
            ],
            0.72,
            True,
        ),
        "glows": {"lamp": 14.0, "string": 16.0, "room": 6.0, "headlight": 2.0},
        "room": 48,
        "lamps": 1,
        "bloom": (0.35, 2.0),
        "film": {"exposure": 0.9},
    },
}


def light(points, look):
    """Lights the corner for one of LOOKS. Returns how its light becomes screen colour, for studio.film."""
    chosen, rig, placed = LOOKS[look], group("light"), points["placed"]
    studio.sun(rig, *chosen["sun"])
    if counter := chosen.get("counter"):
        studio.sun(rig, *counter, name="counter")
    studio.sky(*chosen["sky"])
    studio.glows(**chosen["glows"])
    for x in (-1.45, 1.45):
        studio.lamp(rig, "room-light", placed @ Vector((x, -0.35, 1.7)), WARM, chosen["room"], 0.1)
    if share := chosen["lamps"]:
        studio.lamp(rig, "street-light", points["lamp"] - Vector((0, 0, 0.02)), WARM, 420 * share, 0.07)
        studio.lamp(rig, "door-light", placed @ Vector((0.71, -2.06, 1.55)), WARM, 45 * share, 0.05)
        studio.lamp(rig, "kitchen-light", points["kitchen"], WARM, 40 * share, 0.05)
        for spot in points["sign"]:
            studio.lamp(rig, "sign-light", spot, WARM, 9 * share, 0.05)
        for spot in points["bulbs"]:
            studio.lamp(rig, "bulb-light", spot - Vector((0, 0, 0.06)), WARM, 5.0 * share, 0.05)
    return chosen["film"]


def bloom(look):
    """The lens glow around the lamps of a still, in the looks that have them lit."""
    if glow := LOOKS[look].get("bloom"):
        studio.bloom(*glow)


def main():
    options = arguments()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.addons.get("cycles") or bpy.ops.preferences.addon_enable(module="cycles")
    points = model()
    settings = light(points, options.look)
    position, target, lens = VIEWS[options.view]
    focus = target if options.view != "still" else (0.5, -1.2, 1.0)
    studio.camera(position, target, lens, focus, 2.0 if options.view == "still" else 8)
    bloom(options.look)
    seen, stored = studio.triangles()
    print(f"Triangles: {seen} in the scene, {stored} stored once")
    out = options.out or os.path.join(ART, "out", "cafe-corner", f"{options.look}.png")
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    if options.save:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out).replace(".png", ".blend"))
    studio.render(out, options.samples, options.percent, options.device, **settings)
    print(f"Rendered {options.look} to {out}")


if __name__ == "__main__":
    main()
