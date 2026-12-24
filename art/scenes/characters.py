"""Every character side by side in the cafe corner's light, next to the villager that is baked into the corner.

Usage: node art/run-blender.mjs art/scenes/characters.py --look day|night [--out file.png] [--samples 128]
       [--percent 100] [--device gpu|cpu] [--view <name in VIEWS>]

The views "cats", "sheep" and "animals" show the animals, next to the rider's cat from the corner.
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

from characters import cat, sheep, villagers
from characters.cat import napping_cat, sitting_cat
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
    "animals": ((0.0, -8.6, 3.1), (0.0, 0.25, 0.36), 62),
    "cats": ((-0.2, -4.6, 1.45), (-0.2, -0.3, 0.28), 58),
    "sheep": ((0.0, -4.9, 1.8), (0.0, 0.9, 0.42), 50),
}
ANIMALS = ("animals", "cats", "sheep")
ORANGE, CREAM, WHITE, GREY, DARK = 0xF0A04A, 0xF6D7B0, 0xFFF6EC, 0x8F8499, 0x4B4458
STRIPE = (0.58, 0.4, 0.38)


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


def painted(mesh, coat):
    """A cat's part in its coat, mixed as the browser does it (src/scene/characters/coat.ts)."""
    made = mesh.copy()
    cream = srgb(0xFFF0DA)
    names = [material.name for material in made.materials]
    fur_points = {i for face in made.polygons if names[face.material_index] == "fur" for i in face.vertices}
    tints = made.attributes["tint"].data
    for point in (tints[i] for i in sorted(fur_points)):
        stripe, open_, pale, _ = point.color
        fur = [c * (1 + (s - 1) * stripe * 0.6) for c, s in zip(coat, STRIPE)]
        point.color = (*((f + (c - f) * pale) * open_ for f, c in zip(fur, cream)), 1)
    return made


def add(collection, name, mesh, matrix):
    body = bpy.data.objects.new(name, mesh)
    body.matrix_world = matrix
    collection.objects.link(body)


def shared_cat(collection, meshes, pose, coat, matrix):
    """One of the island's cats, put together from the shared parts."""
    coat = srgb(coat)
    dark = sum(c * w for c, w in zip(coat, (0.21, 0.72, 0.07))) < 0.12

    def fur(name, frame):
        add(collection, name, painted(meshes[name], coat), matrix @ frame)

    fur(f"cat-{pose}", transform())
    head = cat.PLACES[f"{pose}-head"]
    fur("cat-head", head)
    fur("cat-tail", cat.PLACES[f"{pose}-tail"])
    if pose == "walk":
        for k in range(4):
            fur("cat-leg", cat.PLACES[f"walk-hip-{k}"])
    if pose == "nap":
        add(collection, "lids", coloured(meshes["cat-lids"], srgb(CREAM if dark else 0x33294A)), matrix @ head)
        return
    add(collection, "eyes", meshes["cat-eyes"], matrix @ head)
    if dark:
        add(collection, "iris", meshes["cat-iris"], matrix @ head)


def shared_sheep(collection, meshes, matrix, graze=0.0):
    """`graze` is 0 with the head up and 1 with the nose in the grass, as in src/scene/characters/sheep.ts."""
    neck = sheep.PLACES["sheep-neck"].translation.lerp(Vector((0, -0.34, 0.33)), graze)
    add(collection, "sheep-body", meshes["sheep-body"], matrix)
    add(collection, "sheep-head", meshes["sheep-head"], matrix @ transform(neck, (graze * 0.75, 0, 0)))
    for k in range(4):
        add(collection, "sheep-leg", meshes["sheep-leg"], matrix @ sheep.PLACES[f"sheep-hip-{k}"])


def animals(room, view):
    """Cats in front, sheep behind; the first cat is the one in the corner's sidecar."""
    meshes = {name: shape.mesh() for name, shape in (cat.parts() | sheep.parts()).items()}
    if view != "sheep":
        cats(room, meshes)
    if view != "cats":
        flock(room, meshes)
    counts = {name: sum(len(p.vertices) - 2 for p in mesh.polygons) for name, mesh in meshes.items()}
    print(f"Triangles in shared parts: {sum(counts.values())}", counts)


def cats(room, meshes):
    reference = sitting_cat("rider-cat", 126, 0xF6A24E, goggles=True).finish(room, weighted=False)
    reference.matrix_world = transform((-1.75, -0.35, 0), (0, 0, 0.2), 1.1)
    cafe = napping_cat("cafe-cat", 74, ORANGE).finish(room, weighted=False)
    cafe.matrix_world = transform((2.15, -0.35, 0), (0, 0, -0.3), 1.1)
    for x, y, turn, pose, coat in [
        (-1.05, -0.35, 0.15, "sit", ORANGE), (-0.45, -0.35, 0.0, "sit", CREAM), (0.15, -0.35, -0.15, "sit", WHITE),
        (0.75, -0.35, -0.2, "sit", GREY), (1.4, -0.35, -0.25, "sit", DARK),
        (-1.5, -1.25, 0.9, "walk", CREAM), (-0.75, -1.25, -0.9, "walk", GREY), (0.05, -1.25, 0.2, "walk", ORANGE),
        (0.8, -1.25, 0.4, "nap", DARK), (1.55, -1.25, -0.4, "nap", WHITE),
    ]:  # fmt: skip
        shared_cat(room, meshes, pose, coat, transform((x, y, 0), (0, 0, turn), 1.1))


def flock(room, meshes):
    """Three sizes with their heads up, and one grazing."""
    for x, y, turn, size, graze in [
        (-1.7, 1.2, 0.7, 0.9, 0), (-0.55, 1.3, 0.2, 1.0, 0), (0.7, 1.35, -0.3, 1.12, 0), (1.75, 0.75, -0.9, 1.0, 1),
    ]:  # fmt: skip
        shared_sheep(room, meshes, transform((x, y, 0), (0, 0, turn), size), graze)


def stool(collection, x, y):
    shape = Shape("log", seed=int(x * 10) + 400)
    tall = villagers.SEAT
    shape.lathe(
        [(0, 0), (0.2, 0), (0.21, 0.03), (0.195, tall - 0.03), (0.18, tall), (0, tall)],
        (0, 0, 0), "wood", srgb(0x8A5A3C), detail=18, wobble=0.02,
    )  # fmt: skip
    shape.finish(collection, at=(x, y, 0))


def model(view):
    room = group("line-up")
    floor = Shape("floor", seed=401)
    floor.add([(-30, -20, 0), (30, -20, 0), (30, 40, 0), (-30, 40, 0)], [[0, 1, 2, 3]], "plaster", 0xDDBB8C)
    floor.finish(room)
    if view in ANIMALS:
        animals(room, view)
        return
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
    model(options.view)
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
