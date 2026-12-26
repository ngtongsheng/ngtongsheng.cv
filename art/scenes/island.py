"""The whole island as a still: the finished cafe corner and the sets around it, with a stand-in for the water.

Usage: node art/run-blender.mjs art/scenes/island.py --view wide|<name in layout.VIEWS> [--look dawn|day|dusk|night] [--out file.png]
       [--samples 64] [--percent 50] [--device gpu|cpu] [--save]
"""

import argparse
import importlib
import os
import random
import sys

import bpy
from mathutils import Vector

ART = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ART)

from kit import studio
from kit.sets import set_group
from kit.shaping import Shape, group, transform
from buildings import bookshop, cabin, observatory, windmill, workshop
from land import cliffs, island, layout
from props import camp, garden, lakeside, lookout, meadow, potted, roadside, vending

cafe_corner = importlib.import_module("scenes.cafe-corner")
great_tree = importlib.import_module("land.great-tree")
record_shop = importlib.import_module("buildings.record-shop")



def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument("--look", choices=cafe_corner.LOOKS, default="day")
    parser.add_argument("--view", choices=layout.VIEWS, default="wide")
    parser.add_argument("--out")
    parser.add_argument("--samples", type=int, default=64)
    parser.add_argument("--percent", type=int, default=100)
    parser.add_argument("--device", choices=("gpu", "cpu"), default="gpu")
    parser.add_argument("--save", action="store_true", help="also write the .blend next to the still")
    return parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])


def _water(shape):
    x, y = layout.POND["at"]
    level = layout.WATER
    shape.lathe([(0, level), (layout.POND["radius"] + 0.2, level)], (x, y, 0), "gloss", 0x7FA6B8, detail=40)
    for fall in layout.FALLS.values():
        start, lip = Vector((*fall["start"], fall["level"])), Vector((*fall["lip"], fall["level"]))
        along = (lip - start).normalized()
        side = Vector((-along.y, along.x, 0)) * fall["half"]
        over = lip + along * 0.4
        foot = over + along * 0.5 - Vector((0, 0, 9))
        rows = [point + side * k for point in (start, lip, over, foot) for k in (-1, 1)]
        shape.add(rows, [[0, 1, 3, 2], [2, 3, 5, 4], [4, 5, 7, 6]], "gloss", 0xA9C6D2)


def land(own, under=None):
    """The finished land. Everything goes into `own`, except the ground below the corner."""
    island.ground(own, under)
    cliffs.rock(own)
    cliffs.hanging(own)
    island.road_stones(own)
    island.rocks(own)
    island.wood(own)
    island.undergrowth_on(own)
    island.water_plants(own)


def landmarks(collection):
    """The great tree and the three on the highland. Returns where their lamps shine."""
    return [*great_tree.build(collection), *windmill.build(collection), *observatory.build(collection)]


def shops(collection):
    """The record shop, the bookshop, the vending machine and the pots along the road. Returns their lamps."""
    lamps = [*record_shop.build(collection), *bookshop.build(collection)]
    at = layout.placed("vending-machine")
    frame = transform(at, (0, 0, layout.PLACES["vending-machine"]["turn"]))
    machine = Shape("vending-machine", seed=168)
    glow = vending.vending_machine(machine, collection, frame, x=-0.2)
    machine.finish(collection, at=at, turn=(0, 0, layout.PLACES["vending-machine"]["turn"]))
    kept_free = [layout.placed(name, *layout.PLACES[name]["door"]).x for name in ("bookshop", "record-shop")]
    kept_free.append(layout.placed(*layout.SEATS["bench-reader"][:4]).x)
    potted.road_pots(collection, random.Random(169), kept_free)
    return [*lamps, (glow, 6, (0.45, 0.95, 0.9), 0)]


def crafts(collection):
    """The workshop, the cabin and the camp. Returns their lamps."""
    return [*workshop.build(collection), *cabin.build(collection), *camp.build(collection)]


def yards(collection):
    """The garden, the pond side, the meadow, the lookout and the roadside. Returns where the street lamps shine and the other
    lamps."""
    lookout.build(collection)
    road, strings = roadside.build(collection)
    lamps = [*garden.build(collection), *lakeside.build(collection), *meadow.build(collection), *strings]
    return road, lamps


def around_corner():
    """The island for a scene that has the cafe corner already, so the corner is shaded by its neighbours."""
    around = group("land-around")
    land(around)
    landmarks(around)
    shops(around)
    crafts(around)
    return yards(around)[0]


def model():
    """Builds everything. Returns the points that carry light.

    What art/bake.py exports as the set <name> goes into the collection `set_group(name)` of art/kit/sets.py. All the
    rest still blocks and bounces light.
    """
    points = cafe_corner.model()
    # One piece of ground for the whole island: the corner's own would darken the edge it lies on.
    bpy.data.objects.remove(bpy.data.objects["ground"])
    land(set_group("land"), group("under-corner"))
    lamps = landmarks(set_group("landmarks"))
    shop_lamps = shops(set_group("shops"))
    craft_lamps = crafts(set_group("crafts"))
    road, yard_lamps = yards(set_group("yards"))
    return {**points, "road": road, "landmarks": lamps, "shops": shop_lamps, "crafts": craft_lamps, "yards": yard_lamps}


def light_road(glasses, share=1):
    rig = bpy.data.collections["light"]
    for glass in glasses:
        studio.lamp(rig, "road-light", glass - Vector((0, 0, 0.02)), cafe_corner.WARM, 420 * share, 0.07)


def light(points, look):
    """Lights the whole island for one of the corner's LOOKS. Returns how its light becomes screen colour."""
    settings, share = cafe_corner.light(points, look), cafe_corner.LOOKS[look]["lamps"]
    rig = bpy.data.collections["light"]
    for spot, at_night, colour, by_day in [*points["shops"], *points["crafts"], *points["yards"]]:
        # Rooms are lit by day too, and never less than that.
        if watts := max(at_night * share, by_day):
            studio.lamp(rig, "shop-light", spot, colour, watts, 0.08)
    if share:
        light_road(points["road"], share)
        for spot, watts, *colour in points["landmarks"]:
            studio.lamp(rig, "landmark-light", spot, colour[0] if colour else cafe_corner.WARM, watts * share, 0.08)
    return settings


def main():
    options = arguments()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.addons.get("cycles") or bpy.ops.preferences.addon_enable(module="cycles")
    points = model()
    # The browser draws the water (loop 20), and a bake must not lie under it, so only the stills have some.
    water = Shape("water", seed=203)
    _water(water)
    water.finish(group("stand-ins"))
    settings = light(points, options.look)
    cafe_corner.bloom(options.look)
    view = layout.VIEWS[options.view]
    ahead = (Vector(view["target"]) - Vector(view["position"])).normalized()
    focus = Vector(view["position"]) + ahead * view["focus"]
    studio.camera(view["position"], view["target"], view["lens"], focus, view["fstop"])
    out = options.out or os.path.join(ART, "out", "island", f"{options.view}-{options.look}.png")
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    if options.save:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out).replace(".png", ".blend"))
    studio.render(out, options.samples, options.percent, options.device, **settings)
    print(f"Rendered {options.view} by {options.look} to {out}")


if __name__ == "__main__":
    main()
