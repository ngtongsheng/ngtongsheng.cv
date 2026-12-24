"""Writes the characters that are lit live to public/scene/characters/: one packed model per group and characters.json.

Usage: node art/run-blender.mjs art/characters/export-characters.py [--share people=200]

Needs no bake and no GPU. Exits 1 when a group passes its share or all groups together pass the limit.
"""

import argparse
import gzip
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ART = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ART)

from characters import villagers
from export import Shelf, joined
from kit.gltf import Writer, y_up, y_up_matrix
from kit.soup import flatten, merged, moved

OUT = os.path.join(ART, "..", "public", "scene", "characters")
# In kB, compressed.
SHARES = {"people": 200, "animals": 170, "air-and-water": 130}
LIMIT = 600
# Surfaces by name: (roughness, clear coat). "cloth" and "glaze" take a colour per copy.
FINISHES = {"cloth": (0.85, 0), "glaze": (0.35, 0.6), "plain": (0.8, 0), "gloss": (0.12, 1)}
RAYS, REACH, DEPTH = 64, 0.45, 0.72


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument("--share", action="append", default=[], metavar="GROUP=KB", help="overrides a share")
    return parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])


def tree(soup):
    return BVHTree.FromPolygons(soup.verts.tolist(), soup.tris.tolist())


def buried(soup, cover, depth=0.012):
    """Triangles that lie well inside a closed shape."""
    walls, out = tree(cover), np.zeros(len(soup.tris), bool)
    for k, corners in enumerate(soup.verts[soup.tris]):
        out[k] = True
        for corner in (*corners, corners.mean(axis=0)):
            point = Vector(corner)
            spot, normal, _, gap = walls.find_nearest(point)
            if gap < depth or (point - spot).dot(normal) > 0:
                out[k] = False
                break
    return out


def creases(soup, around):
    """How open each vertex is, 1 in the open and less in folds and under chins."""
    walls = tree(merged([soup, *around]))
    normals = np.zeros((len(soup.verts), 3))
    np.add.at(normals, soup.tris.ravel(), soup.normals.reshape(-1, 3))
    turn = math.pi * (3 - math.sqrt(5))
    fan = []
    for k in range(RAYS):
        out = math.sqrt((k + 0.5) / RAYS)
        fan.append((out * math.cos(k * turn), out * math.sin(k * turn), math.sqrt(1 - out * out)))
    fan = np.array(fan)
    dark = np.zeros(len(soup.verts))
    for k, (vert, normal) in enumerate(zip(soup.verts, normals)):
        normal = normal / max(np.linalg.norm(normal), 1e-9)
        side = np.cross(normal, (1, 0, 0) if abs(normal[0]) < 0.8 else (0, 1, 0))
        side /= np.linalg.norm(side)
        aims = fan @ np.stack([side, np.cross(normal, side), normal])
        start = Vector(vert + normal * 0.004)
        for aim in aims:
            gap = walls.ray_cast(start, Vector(aim), REACH)[3]
            if gap is not None:
                dark[k] += (1 - gap / REACH) ** 1.5 / RAYS
    # One round of smoothing hides the count of the rays.
    total, count = dark * 2, np.full(len(dark), 2.0)
    for a, b in ((0, 1), (1, 2), (2, 0)):
        for p, q in ((a, b), (b, a)):
            np.add.at(total, soup.tris[:, p], dark[soup.tris[:, q]])
            np.add.at(count, soup.tris[:, p], 1)
    return 1 - DEPTH * np.clip(total / count, 0, 1)


class Group:
    """One file: named parts whose material names say how the browser paints them, and named empty places."""

    def __init__(self):
        self.gltf, self.triangles = Writer(), 0
        self.gltf.doc["extensionsUsed"] = ["KHR_mesh_quantization", "KHR_materials_clearcoat"]
        self.paints = {}
        for name, (rough, coat) in FINISHES.items():
            more = {}
            if coat:
                shine = {"clearcoatFactor": coat, "clearcoatRoughnessFactor": 0.06}
                more["extensions"] = {"KHR_materials_clearcoat": shine}
            self.paints[name] = self.gltf.material(
                name, pbrMetallicRoughness={"metallicFactor": 0, "roughnessFactor": rough}, **more
            )

    def part(self, name, soup, finish=None, around=()):
        """`finish` paints the whole part; without it shiny pieces get "gloss" and the rest "plain"."""
        spots, normals = y_up(soup.verts)[soup.tris], y_up(soup.normals)
        shade = creases(soup, around)[:, None]
        # Whole 8-bit steps: finer ones cannot be seen here and would not compress.
        colour = np.round(np.clip(soup.points["tint"][:, :3] * shade, 0, 1) * 255)[soup.tris] / 255
        pick, tris = joined([spots, normals, colour], soup.tris)
        names = np.where(soup.kinds == "gloss", "gloss", "plain") if finish is None else np.full(len(tris), finish)
        mesh, unpack = self.gltf.mesh(
            spots.reshape(-1, 3)[pick],
            [(tris[names == kind], self.paints[str(kind)]) for kind in np.unique(names)],
            normals=normals.reshape(-1, 3)[pick],
            colours=colour.reshape(-1, 3)[pick],
        )
        self.gltf.node(name, matrix=unpack, mesh=mesh)
        self.triangles += len(tris)

    def place(self, name, matrix):
        self.gltf.node(name, matrix=y_up_matrix(np.array(matrix)))


def soups(shapes):
    out = {}
    for name, shape in shapes.items():
        body = shape.finish(bpy.context.scene.collection, weighted=False)
        bpy.context.view_layer.update()
        out[name] = flatten(body, world=False)
        bpy.data.objects.remove(body)
    return out


def people():
    made, group = soups(villagers.parts()), Group()
    styles = [name for name in made if name.startswith("hair-")]
    head = made["head"]
    solid = head.of_kind("skin")
    # Skin that every hairstyle covers, and hair inside the head, is never seen.
    covered = np.all([buried(head, made[style]) for style in styles], axis=0)
    for style in styles:
        made[style] = made[style].keep(~buried(made[style], solid))
    around = {}
    for pose in ("seated", "standing"):
        shirt, rest = made[f"{pose}-shirt"], made[f"{pose}-rest"]
        made[f"{pose}-rest"] = rest.keep(~buried(rest, shirt))
        neck = np.array(villagers.PLACES[f"{pose}-head"])
        around[f"{pose}-shirt"] = around[f"{pose}-rest"] = [shirt, rest, moved(solid, neck)]
        if pose == "standing":
            body = moved(merged([shirt, rest]), np.linalg.inv(neck))
            for extra in ("apron", "paints", "seedling"):
                around[extra] = [shirt, rest]
    # Every head shares one mesh, so it gets the folds all hairstyles have in common: those of the short one.
    around["head"] = [made["hair-short"], body]
    made["head"] = head.keep(~covered)
    for name in (*styles, "beret", "straw-hat"):
        around[name] = [solid, body]
    for name, soup in made.items():
        group.part(name, soup, villagers.TINTED.get(name), around.get(name, ()))
    for name, matrix in villagers.PLACES.items():
        group.place(name, matrix)
    return group


GROUPS = {"people": people}


def main():
    shares = SHARES | {name: float(size) for name, size in (row.split("=") for row in arguments().share)}
    bpy.ops.wm.read_factory_settings(use_empty=True)
    shelf, files, over = Shelf(OUT), {}, []
    for name, build in GROUPS.items():
        group = build()
        files[name] = shelf.put(name, "glb.gz", gzip.compress(group.gltf.bytes(), 9, mtime=0))
        size = files[name]["bytes"] / 1000
        print(f"{name}: {size:.1f} kB of {shares[name]:g} kB, {group.triangles} triangles")
        if size > shares[name]:
            over.append(name)
    total = sum(entry["bytes"] for entry in files.values())
    with open(os.path.join(OUT, "characters.json"), "w", encoding="utf-8", newline="\n") as out:
        json.dump({"bytes": total, "files": files}, out, indent=2)
        out.write("\n")
    print(f"characters: {total / 1000:.1f} kB of {LIMIT} kB")
    if total > LIMIT * 1000:
        over.append("all groups together")
    if over:
        sys.exit(f"Over the limit: {', '.join(over)}")


if __name__ == "__main__":
    main()
