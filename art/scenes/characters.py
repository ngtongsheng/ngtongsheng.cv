"""Every character side by side in the cafe corner's light, next to the villager that is baked into the corner.

Usage: node art/run-blender.mjs art/scenes/characters.py --look day|night [--out file.png] [--samples 128]
       [--percent 100] [--device gpu|cpu] [--view people|<name in VIEWS>]
"""

import argparse
import importlib
import json
import math
import os
import sys

import bpy
from mathutils import Vector

ART = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ART)

from characters import villagers
from characters.person import seated_villager
from kit import studio
from kit.shaping import Shape, group, srgb, transform

corner = importlib.import_module("scenes.cafe-corner")

CAST = os.path.join(ART, "..", "src", "scene", "characters", "cast.json")
VIEWS = {
    "people": ((0.0, -10.5, 2.3), (0.0, 0.0, 0.82), 51.5),
    "left": ((-1.7, -5.2, 1.7), (-1.75, 0.0, 0.85), 55),
    "right": ((1.7, -5.2, 1.7), (1.75, 0.0, 0.85), 55),
    "side": ((-7.5, -6.5, 2.2), (0.0, 0.0, 0.8), 60),
}


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument("--look", choices=("day", "night"), default="day")
    parser.add_argument("--out")
    parser.add_argument("--samples", type=int, default=128)
    parser.add_argument("--percent", type=int, default=100)
    parser.add_argument("--device", choices=("gpu", "cpu"), default="gpu")
    parser.add_argument("--view", choices=VIEWS, default="people")
    return parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])


def coloured(mesh, colour):
    """The part's mesh in a copy's own colour, as the browser multiplies it."""
    made = mesh.copy()
    layer = made.attributes["tint"].data
    for point in layer:
        point.color = (*(a * b for a, b in zip(point.color, colour)), 1)
    return made


def person(collection, meshes, member, matrix):
    """Puts one entry of cast.json together from the shared parts."""
    pose = member["pose"]

    def put(name, colour=None, place=None):
        mesh = coloured(meshes[name], srgb(int(colour[1:], 16))) if colour else meshes[name]
        body = bpy.data.objects.new(f"{member['name']}-{name}", mesh)
        body.matrix_world = matrix @ villagers.PLACES[place] if place else matrix
        collection.objects.link(body)

    put(f"{pose}-shirt", member["shirt"])
    put(f"{pose}-rest")
    put("head", place=f"{pose}-head")
    put(f"hair-{member['hair']['shape']}", member["hair"]["colour"], f"{pose}-head")
    for extra in member["extras"]:
        put(extra["part"], extra.get("colour"), extra.get("at") and f"{pose}-{extra['at']}")


def stool(collection, x, y):
    shape = Shape("log", seed=int(x * 10) + 400)
    tall = villagers.SEAT
    shape.lathe(
        [(0, 0), (0.2, 0), (0.21, 0.03), (0.195, tall - 0.03), (0.18, tall), (0, tall)],
        (0, 0, 0), "wood", srgb(0x8A5A3C), detail=18, wobble=0.02,
    )  # fmt: skip
    shape.finish(collection, at=(x, y, 0))


def model():
    room = group("line-up")
    floor = Shape("floor", seed=401)
    floor.add([(-30, -20, 0), (30, -20, 0), (30, 40, 0), (-30, 40, 0)], [[0, 1, 2, 3]], "plaster", 0xDDBB8C)
    floor.finish(room)
    meshes = {name: shape.mesh() for name, shape in villagers.parts().items()}
    with open(CAST, encoding="utf-8") as source:
        cast = json.load(source)["people"]
    known = seated_villager("corner-villager", 72, 0x7BC8E0, 0xC66A3D, villagers.SEAT + 0.02).finish(room, weighted=False)
    spots = [-3.0 + k * 1.0 for k in range(7)]
    known.matrix_world = transform((spots[0], 0, 0), (0, 0, 0.25))
    stool(room, spots[0], 0)
    for k, member in enumerate(cast):
        x = spots[k + 1]
        seated = member["pose"] == "seated"
        turn = (0.2, -0.15, 0.1, -0.2, 0.15, -0.25)[k % 6]
        person(room, meshes, member, transform((x, 0, villagers.SEAT if seated else 0), (0, 0, turn)))
        if seated:
            stool(room, x, 0)
    counts = {name: sum(len(p.vertices) - 2 for p in mesh.polygons) for name, mesh in meshes.items()}
    print(f"Triangles in shared parts: {sum(counts.values())}", counts)


def main():
    options = arguments()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.addons.get("cycles") or bpy.ops.preferences.addon_enable(module="cycles")
    model()
    # The corner's own lights, with its street lamp and a string of bulbs where the line-up needs them.
    points = {
        "placed": transform((-1.5, 3.4, 0)),
        "lamp": Vector((2.6, -1.4, 2.75)),
        "bulbs": [Vector((x * 0.9, 0.6, 2.5)) for x in range(-4, 5)],
        "sign": [],
    }
    settings = (corner.light_day if options.look == "day" else corner.light_night)(points)
    position, target, lens = VIEWS[options.view]
    studio.camera(position, target, lens, target, 11)
    out = options.out or os.path.join(ART, "out", "characters", f"{options.view}-{options.look}.png")
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    studio.render(out, options.samples, options.percent, options.device, **settings)
    print(f"Rendered {options.look} to {out}")


if __name__ == "__main__":
    main()
