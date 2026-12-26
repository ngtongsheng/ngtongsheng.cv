"""Scenery that moves in the browser: it is exported as separate nodes, and src/scene/turning-parts.ts plays it."""

import json

import bpy

KINDS = ("spin", "sway", "blink")
COLLECTION = "turning"


def keep_turning(item, motion, axis=(0, 0, 1), speed=1.0, excited=1.0, reach=0.0):
    """Marks an object that is already in its set's collection. It moves around its own origin.

    `axis` is in the object's own frame. `speed` is in radians per second; `excited` multiplies it while an answer streams.
    `reach` is how far a sway goes to each side, in radians. A blink dims the glowing parts and nothing else.
    """
    if motion not in KINDS:
        raise ValueError(f"No motion {motion}")
    if (motion == "sway") != (reach > 0):
        raise ValueError(f"{item.name}: a sway needs a reach, and only a sway has one")
    room = bpy.data.collections.get(COLLECTION)
    if not room:
        room = bpy.data.collections.new(COLLECTION)
        bpy.context.scene.collection.children.link(room)
    room.objects.link(item)
    x, y, z = axis
    note = {"motion": motion, "axis": [x, z, -y], "speed": speed, "excited": excited}
    if reach:
        note["reach"] = reach
    item["motion"] = json.dumps(note)
    return item


def turning_objects():
    room = bpy.data.collections.get(COLLECTION)
    return list(room.all_objects) if room else []
