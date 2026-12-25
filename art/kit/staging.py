"""Sorts a scene into what the bake needs: one textured body, plants, repeated things, things that move, and the rest."""

from collections import Counter

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from kit.sight import first_view, samples_on, with_neighbours
from kit.soup import flatten, light_probe, merged, pieces, solid_object
from kit.turning import turning_objects

GLOWS = ("glow-lamp", "glow-string", "glow-room", "glow-headlight")
CLUMPS = ("grass-", "flowers-")
CROWNS = ("round-tree-crown", "bush-")


def thin(item, ratio):
    fewer = item.modifiers.new("thin", "DECIMATE")
    fewer.ratio = ratio


def lighter(soup, room):
    """Half the triangles in melted bodies and shells. Small parts such as whiskers and spokes stay whole."""
    label = pieces(soup)
    names, sizes = np.unique(label, return_counts=True)
    large = np.isin(label[soup.tris[:, 0]], names[sizes > 600])
    if not large.any():
        return soup
    body = solid_object("lighter", soup.keep(large), room)
    thin(body, 0.5)
    bpy.context.view_layer.update()
    fewer = flatten(body)
    bpy.data.objects.remove(body)
    return merged([fewer, soup.keep(~large)])


def leaf_cards(soup):
    """Splits a crown into its six-point leaves, as rows of vertex numbers, and a mask of the leaf triangles."""
    label = pieces(soup)
    names, counts = np.unique(label, return_counts=True)
    first = names[counts == 6]
    return first[:, None] + np.arange(6), np.isin(label[soup.tris[:, 0]], first)


def leaf_frames(soup, cards):
    """The matrix that lays the unit leaf (length 1, half width 0.46) on each card."""
    p = soup.verts[cards].astype(np.float64)
    near, far = (p[:, 1] + p[:, 5]) / 2 - p[:, 0], (p[:, 2] + p[:, 4]) / 2 - p[:, 0]
    det = 0.32 * 0.06 - 0.1 * 0.72
    along, lift = (near * 0.06 - far * 0.1) / det, (far * 0.32 - near * 0.72) / det
    across = (p[:, 1] - p[:, 5]) / 0.92
    frames = np.tile(np.eye(4), (len(p), 1, 1))
    frames[:, :3, 0], frames[:, :3, 1], frames[:, :3, 2], frames[:, :3, 3] = along, across, lift, p[:, 0]
    return frames


def packed(prefix, soup, **more):
    """A soup as named arrays for np.savez."""
    fields = {"verts": soup.verts, "tris": soup.tris, "normals": soup.normals, "kinds": soup.kinds.astype(str)}
    fields["tint"] = soup.points["tint"][:, :3]
    return {f"{prefix}.{name}": rows for name, rows in {**fields, **more}.items()}


def without_flat(soup):
    """A triangle without area has no direction to unwrap along, and one of them spoils the whole texture layout."""
    return soup.keep(np.linalg.norm(soup.facing(), axis=1) >= 0.5)


def _kind_of(item):
    name = item.data.name if item.type == "MESH" else ""
    if not name or name == "smoke":
        return None
    if name.startswith("cloud-"):
        return "clouds"
    if name.startswith(CLUMPS):
        return "clumps"
    if name.startswith(CROWNS):
        return "crowns"
    return "ground" if [made.name for made in item.data.materials] == ["ground"] else "solid"


def gather(items, melt):
    """Sorts the objects into what gets a texture and what gets one colour per point or copy.

    Solid things that share a mesh are repeats, unless `melt` asks for a texture on every copy. Returns the sorted soups
    and the mesh of each repeat in its own frame."""
    found = {"solid": [], "leaves": [], "cores": [], "clumps": [], "clouds": [], "ground": [], "repeats": []}
    bases = {}
    kinds = {item: _kind_of(item) for item in items}
    copies = Counter(item.data.name for item, kind in kinds.items() if kind == "solid")
    for item, kind in kinds.items():
        if kind == "clouds":
            thin(item, 0.45)
    bpy.context.view_layer.update()
    for item, kind in kinds.items():
        if kind is None:
            continue
        soup, name = flatten(item), item.data.name
        if kind == "clumps":
            found["clumps"].append((name, np.array(item.matrix_world), soup))
        elif kind == "crowns":
            cards, is_leaf = leaf_cards(soup)
            found["leaves"].append(soup.keep(is_leaf))
            found["cores"].append(soup.keep(~is_leaf))
        elif kind == "solid" and copies[name] > 1 and not melt:
            # Lamp glass and window panes are few and simple, so they stay with those of the other things.
            clear = np.isin(soup.kinds, (*GLOWS, "glass"))
            found["solid"].append(soup.keep(clear))
            found["repeats"].append((name, np.array(item.matrix_world), soup.keep(~clear)))
            if name not in bases:
                own = flatten(item, world=False)
                bases[name] = own.keep(~np.isin(own.kinds, (*GLOWS, "glass")))
        else:
            found[kind].append(soup)
    for item in items:
        bpy.data.objects.remove(item)
    return found, bases


def surrounding_walls(own):
    """What else on the island can hide the set from a camera. Plants have gaps and moving things move, so they do not count."""
    skipped = {*own, *turning_objects(), *bpy.data.collections["movers"].all_objects}
    soups = []
    for item in bpy.context.scene.objects:
        if item not in skipped and _kind_of(item) in ("solid", "ground"):
            soup = flatten(item)
            soups.append(soup.keep(~np.isin(soup.kinds, (*GLOWS, "glass"))))
    return soups


def stage(found, around, cameras, ground_eye):
    """Replaces the set's scenery by a few large objects. Returns those to bake, by name and only where there is something
    to bake, everything that is already final, and how much texture each face of the solid body deserves."""
    room, spots = bpy.data.collections["scenery"], cameras.spots
    eye = np.array(spots[0])
    solid = merged(found["solid"])
    glow, glass = solid.of_kind(*GLOWS), solid.of_kind("glass")
    solid = without_flat(solid.keep(~np.isin(solid.kinds, (*GLOWS, "glass"))))
    ground, cores, leaves = merged(found["ground"]), merged(found["cores"]), merged(found["leaves"])
    copies = merged([row[2] for row in found["repeats"]])
    walls = merged([solid, ground, cores, copies, *around])
    wall = BVHTree.FromPolygons(walls.verts.tolist(), walls.tris.tolist())

    seen, side = first_view(samples_on(solid), solid.facing(), wall, spots, cameras.order(solid.centres()))
    seen, side = with_neighbours(solid, seen, side, spots)
    solid = solid.turned(side < 0)
    kept = solid.keep(seen >= 0)
    share = cameras.shares(kept.centres(), seen[seen >= 0])
    print(f"Solid: {len(solid.tris)} triangles, {len(kept.tris)} can be seen")
    # The buildings around it may still change, so they hide no ground, no plants and no copies: that would leave holes, or
    # the dark footprint of a stone that is not there.
    own = merged([solid, ground, cores, copies])
    own_wall = BVHTree.FromPolygons(own.verts.tolist(), own.tris.tolist()) if around else wall
    seen_ground, _ = first_view(samples_on(ground), ground.facing(), own_wall, spots)
    # A gap in the crest of a hill would show the road behind it, so the neighbours of seen ground stay too.
    for _ in range(2):
        near_seen = np.zeros(len(ground.verts), bool)
        near_seen[ground.tris[seen_ground >= 0]] = True
        seen_ground = np.where(near_seen[ground.tris].any(axis=1), 0, -1)
    if len(ground.tris):
        # Ground that hides behind a crest from the layout's own camera would land on top of the crest in the texture. A
        # triangle that is only partly hidden has to stay, or the sky shows through beside the crest. It goes first: where two
        # triangles share pixels the later one is baked over the earlier, so the crest keeps its own light.
        land = BVHTree.FromPolygons(ground.verts.tolist(), ground.tris.tolist())
        middles, up = first_view(ground.centres()[:, None], ground.facing(), land, [Vector(ground_eye)])
        laid, side = first_view(samples_on(ground), ground.facing(), land, [Vector(ground_eye)])
        seen_ground[(laid < 0) | (side < 0)] = -1
        partly = (middles < 0) | (up < 0)
        first = np.argsort(~partly, kind="stable")
        ground, seen_ground = ground.keep(first), seen_ground[first]
    seen_cores, _ = first_view(samples_on(cores), cores.facing(), wall, spots)

    cards, _ = leaf_cards(leaves)
    toward = ((eye - leaves.centres()) * leaves.facing()).sum(axis=1)
    leaves = leaves.turned(toward < 0)
    seen_cards, _ = first_view(leaves.verts[cards].mean(axis=1)[:, None], np.zeros((len(cards), 3)), wall, spots)
    clouds = merged(found["clouds"])
    clouds = clouds.keep(((eye - clouds.centres()) * clouds.facing()).sum(axis=1) > -8)
    clumps = found["clumps"]
    tops = np.array([[m[:3, 3] + (0, 0, 0.12), m[:3, 3] + (0, 0, 0.25)] for _, m, _ in clumps]).reshape(-1, 2, 3)
    seen_clumps, _ = first_view(tops, np.zeros((len(tops), 3)), own_wall, spots)
    print(
        f"Leaves: {len(cards)}, {(seen_cards >= 0).sum()} can be seen. Clumps: {len(clumps)}, {(seen_clumps >= 0).sum()}"
    )
    seen_copies, _ = first_view(samples_on(copies), copies.facing(), own_wall, spots)

    bodies, shared = {}, {}

    def put(name, soup):
        """An object in the scene, unless there is nothing in it."""
        if len(soup.tris):
            bodies[name] = solid_object(name, soup, room)
        return len(soup.tris) > 0

    seen_part = {"cores": cores.keep(seen_cores >= 0), "clouds": clouds}
    put("solid", kept)
    put("ground", ground.keep(seen_ground >= 0))
    put("leaves", leaves)
    for name, soup in seen_part.items():
        put(name, soup)
    # Unseen faces still block and bounce light.
    put("unseen", solid.keep(seen < 0))
    put("unseen-land", merged([ground.keep(seen_ground < 0), cores.keep(seen_cores < 0)]))
    put("glow", glow)
    put("glass", glass)
    for name, soup in {"solid": kept, **seen_part, "glow": glow, "glass": glass}.items():
        if len(soup.tris):
            shared.update(packed(name, soup))
    if len(cards):
        shared |= {
            "leaves.frames": leaf_frames(leaves, cards),
            "leaves.seen": seen_cards >= 0,
            "leaves.cards": cards,
            "leaves.tris": leaves.tris,
        }
    ordered = {"grass": [], "flowers": []}
    for order, (name, matrix, soup) in enumerate(clumps):
        toward = ((eye - soup.centres()) * soup.facing()).sum(axis=1)
        ordered["grass" if name.startswith("grass") else "flowers"].append(
            (name, matrix, soup.turned(toward < 0), seen_clumps[order] >= 0, toward < 0)
        )
    for name, rows in ordered.items():
        if put(name, merged([row[2] for row in rows])):
            shared |= {
                f"{name}.kinds": np.array([row[0] for row in rows]),
                f"{name}.frames": np.array([row[1] for row in rows]),
                f"{name}.seen": np.array([row[3] for row in rows]),
                f"{name}.turned": np.concatenate([row[4] for row in rows]),
                f"{name}.sizes": np.array([len(row[2].tris) for row in rows]),
            }
    if "grass" in bodies:
        bodies["grass"].visible_shadow = False
    if put("repeats", copies):
        # Few points stand for a whole face here, so none of them may lie where two planks meet.
        bodies["repeats"] = light_probe("repeats-light", copies, room)
        shared |= {
            "repeats.kinds": np.array([row[0] for row in found["repeats"]]),
            "repeats.frames": np.array([row[1] for row in found["repeats"]]),
            "repeats.sizes": np.array([len(row[2].tris) for row in found["repeats"]]),
            "repeats.seen": seen_copies >= 0,
        }
        print(f"Repeats: {len(found['repeats'])} copies of {len(set(shared['repeats.kinds']))} things")
    for name in ("unseen", "unseen-land", "glow", "glass"):
        bodies.pop(name, None)
    bpy.context.view_layer.update()
    return bodies, shared, share


def stage_movers():
    """One object per moving part, in its own space, plus the bouquet that rides along."""
    group = bpy.data.collections["movers"]
    room = bpy.data.collections.new("mover-parts")
    bpy.context.scene.collection.children.link(room)
    bodies, parts, bouquet, wheel = [], [], [], None
    rig = bpy.data.objects["rider"]
    for item in list(group.objects):
        if item.type != "MESH":
            continue
        inside = rig.matrix_world.inverted() @ item.matrix_world if item.parent else item.matrix_world
        if item.data.name.startswith("flowers-"):
            bouquet.append(flatten(item))
            continue
        part = {"name": item.name, "frame": np.array(inside), "rider": item.parent is rig}
        if item.name.startswith("rider-wheel"):
            if wheel is not None:
                parts.append({**part, "mesh": wheel})
                continue
            wheel = len(bodies)
        body = solid_object(f"part-{item.name}", lighter(flatten(item, world=False), room), room)
        body.matrix_world = item.matrix_world
        parts.append({**part, "mesh": len(bodies)})
        bodies.append(body)
    solid_object("bouquet", merged(bouquet), room)
    for item in group.objects:
        item.hide_render = True
    bpy.context.view_layer.update()
    return bodies, parts, merged(bouquet), room, np.array(rig.matrix_world)


def stage_turning(items):
    """One object per moving piece of scenery, in its own frame. All others on the island are taken out of the picture:
    what moves leaves no baked shadow."""
    room = bpy.data.collections.new("turning-parts")
    bpy.context.scene.collection.children.link(room)
    bodies, parts = [], []
    for item in items:
        soup = flatten(item, world=False)
        if "glass" in soup.kinds:
            raise ValueError(f"{item.name}: glass cannot turn, its reflections are not baked")
        lit = np.isin(soup.kinds, GLOWS)
        body = None
        if not lit.all():
            body = solid_object(f"turning-{item.name}", without_flat(soup.keep(~lit)), room)
            body.matrix_world = item.matrix_world
            bodies.append(body)
        parts.append(
            {
                "name": item.name,
                "frame": np.array(item.matrix_world),
                "motion": item["motion"],
                "body": body,
                "glow": soup.keep(lit),
            }
        )
    for item in turning_objects():
        item.hide_render = True
    for item in items:
        bpy.data.objects.remove(item)
    bpy.context.view_layer.update()
    return bodies, parts, room


def stage_bases(bases):
    """One object per repeated thing, apart from each other, for its own colour and creases."""
    room = bpy.data.collections.new("bases")
    bpy.context.scene.collection.children.link(room)
    bodies = []
    for k, (name, soup) in enumerate(bases.items()):
        probe = light_probe(f"base-light-{name}", soup, room)
        for body in (solid_object(f"base-{name}", soup, room), probe):
            body.location = (k * 40, 0, 0)
        bodies.append(probe)
    bpy.context.view_layer.update()
    return bodies, room
