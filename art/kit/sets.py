"""The parts the island is baked and exported in. art/budget.json names them and holds their limits.

A scene script puts the objects of a set into the collection `set-<name>`. The cafe corner is a scene of its own, and all
of it is the set `corner`.
"""

import importlib
import json
import os
from dataclasses import dataclass

import bpy

from kit.shaping import group
from kit.sight import GLIDE_STOPS, CornerCameras, IslandCameras, glide_stops
from land import layout

ART = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORNER = "corner"
# Texture size where the default of 2048 would put a set over its share.
SIZES = {"yards": 1408}
# The view whose highlights are baked. Every other set uses the wide one.
MAIN_VIEWS = {"landmarks": "great-tree", "shops": "record-shop", "crafts": "workshop", "yards": "pond"}


# These have a share too, but are lit live and have scripts of their own.
UNBAKED = ("characters", "sky")


def budget():
    with open(os.path.join(ART, "budget.json"), encoding="utf-8") as source:
        return json.load(source)["sets"]


def baked():
    """The names of all sets that get baked light."""
    return [name for name in budget() if name not in UNBAKED]


def looks():
    """The rig of every look by its name: LOOKS in art/scenes/cafe-corner.py, the one list of them."""
    return importlib.import_module("scenes.cafe-corner").LOOKS


@dataclass(frozen=True)
class IslandSet:
    name: str
    limit: int
    """Bytes per look."""
    work: str
    """Renders of this set; the bake goes in a folder inside."""
    size: int
    """Texture size when none is asked for."""
    ground_size: int
    """Width of the ground's own texture, which is half as high."""
    ground_eye: tuple
    ground_target: tuple
    """The ground texture is laid out as seen from here."""
    ground_detail: float
    """The share of the ground's triangles that the browser gets."""

    @property
    def bake(self):
        return os.path.join(self.work, "bake")

    @property
    def files(self):
        return os.path.join(ART, "..", "public", "scene", self.name)

    def scene(self):
        """The script that models everything around and in this set."""
        return importlib.import_module("scenes.cafe-corner" if self.name == CORNER else "scenes.island")

    def cameras(self):
        stops = glide_stops(layout.glide_paths(GLIDE_STOPS + 1), layout.VIEWS)
        island = IslandCameras(layout.VIEWS, stops, MAIN_VIEWS.get(self.name, "wide"))
        return CornerCameras(self.scene().VIEWS, island.spots) if self.name == CORNER else island

    def objects(self):
        """What is exported of the scene that stands now."""
        if self.name == CORNER:
            return [item for room in ("scenery", "sky") for item in bpy.data.collections[room].all_objects]
        room = bpy.data.collections.get(f"set-{self.name}")
        if not room or not room.all_objects:
            raise SystemExit(f"The scene has nothing in set-{self.name}")
        return list(room.all_objects)


def named(name):
    limits = budget()
    if name not in limits:
        raise SystemExit(f"art/budget.json has no set {name}. It has {', '.join(limits)}")
    whole = name == CORNER
    return IslandSet(
        name=name,
        limit=limits[name] * 1000,
        work=os.path.join(ART, "out", "cafe-corner" if whole else name),
        size=4096 if whole else SIZES.get(name, 2048),
        ground_size=4096 if whole else 3072,
        ground_eye=(1.0, -23.0, 15.0) if whole else (8.0, -58.0, 40.0),
        ground_target=(0.5, 0.0, 0.0) if whole else (8.0, -11.0, 0.0),
        ground_detail=0.6 if whole else 0.2,
    )


def set_group(name):
    """The collection a scene script fills with the objects of a set."""
    return bpy.data.collections.get(f"set-{name}") or group(f"set-{name}")
