"""Bakes the light of a scene, day and night, into arrays that art/export.py turns into web files.

Usage: node art/run-blender.mjs art/bake.py [--looks day,night] [--samples 256] [--size 4096] [--device gpu|cpu]

Everything that stands still gets its final colour (surface and light together) from Cycles. Movers get only their own
colour and creases; the browser lights them. Results go to art/out/cafe-corner/bake/.
"""

import argparse
import importlib
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ART = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ART)

from kit import studio
from kit.soup import flatten, merged, pieces, solid_object
from kit.unwrap import atlas, projected

corner = importlib.import_module("scenes.cafe-corner")

OUT = os.path.join(ART, "out", "cafe-corner", "bake")
LIGHTS = {"day": corner.light_day, "night": corner.light_night}
# The lamp or sun whose shadow a mover throws on the ground.
KEY = {"day": "sun", "night": "street-light"}
GLOWS = ("glow-lamp", "glow-string", "glow-room", "glow-headlight")
CLUMPS = ("grass-", "flowers-")
CROWNS = ("round-tree-crown", "bush-")
MOVER_SIZE = 1536
# The coral scooter throws some of the light back into its own shadow, which a bake without the movers misses.
OWN_BOUNCE = (1.15, 1.0, 0.88)
# The ground texture is laid out as seen from here.
GROUND_EYE = (1.0, -23.0, 15.0)
# Cameras the browser may use: this far round from the front, in degrees. What none of them sees is not exported.
ARC, RISES, REACH = (-52, -26, 0, 26, 52), (4, 32), 15


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument("--looks", default="day,night")
    parser.add_argument("--samples", type=int, default=256)
    parser.add_argument("--size", type=int, default=4096)
    parser.add_argument("--device", choices=("gpu", "cpu"), default="gpu")
    return parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])


def eyes():
    """The still camera first, then the rest of the allowed arc."""
    spots = [Vector(corner.VIEWS["still"][0])]
    for degrees in ARC:
        for rise in RISES:
            a, b = math.radians(degrees), math.radians(rise)
            out = Vector((math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b)))
            spots.append(Vector((0, 0, 1.2)) + out * REACH)
    return spots + [Vector(place) for name, (place, _, _) in corner.VIEWS.items() if name != "still"]


def first_view(points, facing, wall, spots=None):
    """Per row of sample points: the first eye with a free line of sight (-1 if none) and the side it looks at."""
    spots = spots or eyes()
    seen, side = np.full(len(points), -1), np.ones(len(points))

    def look(row, normal, front):
        for k, eye in enumerate(spots):
            for point in row:
                point = Vector(point)
                aim = (eye - point).normalized()
                if (normal.dot(aim) >= 0) != front:
                    continue
                start = point + (normal * 0.002 + aim * 0.004 if front else aim * 0.0008)
                if wall.ray_cast(start, aim)[0] is None:
                    return k
        return -1

    for i, (row, normal) in enumerate(zip(points, facing)):
        normal = Vector(normal)
        seen[i] = look(row, normal, True)
        if seen[i] < 0:
            # Only open sheets, such as the walls of the room, show their back. Samples near a corner could peep past
            # the edge of a closed shape, so they do not count here.
            seen[i] = look([row[0], *row[4:]], normal, False)
            side[i] = -1 if seen[i] >= 0 else 1
    return seen, side


def with_neighbours(soup, seen, side):
    """Also keeps triangles that share an edge with a seen one and face the same eye: thin ones are easily missed."""
    edges = np.sort(soup.tris[:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2), axis=1)
    owner = np.repeat(np.arange(len(soup.tris)), 3)
    order = np.lexsort(edges.T)
    same = (edges[order][1:] == edges[order][:-1]).all(axis=1)
    a, b = owner[order][:-1][same], owner[order][1:][same]
    a, b = np.concatenate([a, b]), np.concatenate([b, a])
    a, b = a[(seen[a] >= 0) & (seen[b] < 0)], b[(seen[a] >= 0) & (seen[b] < 0)]
    toward = ((np.array(eyes())[seen[a]] - soup.centres()[b]) * soup.facing()[b]).sum(axis=1) * side[a]
    a, b = a[toward > 0], b[toward > 0]
    seen, side = seen.copy(), side.copy()
    seen[b], side[b] = seen[a], side[a]
    return seen, side


def samples_on(soup):
    """Points on each triangle: its middle, near its corners, and more on big ones, so a gap in front is not missed."""
    corners = soup.verts[soup.tris]
    area = np.linalg.norm(np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0]), axis=1) / 2
    k = np.arange(1, 600)
    u, v = np.sqrt(k * 0.7548776662 % 1), k * 0.5698402910 % 1
    spread = np.stack([1 - u, u * (1 - v), u * v], axis=1)
    spread = np.concatenate([[(1 / 3,) * 3, (0.9, 0.05, 0.05), (0.05, 0.9, 0.05), (0.05, 0.05, 0.9)], spread])
    counts = np.clip(4 + area * 400, 4, len(spread)).astype(int)
    return [spread[:count] @ triangle for count, triangle in zip(counts, corners)]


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


def thin(item, ratio):
    fewer = item.modifiers.new("thin", "DECIMATE")
    fewer.ratio = ratio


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


def gather():
    """Sorts the scene into what gets a texture, what gets one colour per point or plant, and what moves."""
    found = {"solid": [], "leaves": [], "cores": [], "clumps": [], "clouds": [], "ground": []}
    items = [*bpy.data.collections["scenery"].all_objects, *bpy.data.collections["sky"].all_objects]
    for item in items:
        if item.name.startswith("cloud-"):
            thin(item, 0.45)
    bpy.context.view_layer.update()
    for item in items:
        name = item.data.name if item.type == "MESH" else ""
        if not name or name == "smoke":
            continue
        soup = flatten(item)
        if name.startswith(CLUMPS):
            found["clumps"].append((name, np.array(item.matrix_world), soup))
        elif name.startswith(CROWNS):
            cards, is_leaf = leaf_cards(soup)
            found["leaves"].append(soup.keep(is_leaf))
            found["cores"].append(soup.keep(~is_leaf))
        else:
            found[{"ground": "ground"}.get(name, "clouds" if name.startswith("cloud-") else "solid")].append(soup)
    for item in items:
        bpy.data.objects.remove(item)
    return found


def stage(found):
    """Replaces the scenery by a few large objects. Returns the objects to bake and everything that is already final."""
    room = bpy.data.collections["scenery"]
    solid = merged(found["solid"])
    glow, glass = solid.of_kind(*GLOWS), solid.of_kind("glass")
    # A triangle without area has no direction to unwrap along, and one of them spoils the whole texture layout.
    empty = np.linalg.norm(solid.facing(), axis=1) < 0.5
    print(f"Dropped {empty.sum()} triangles without area")
    solid = solid.keep(~np.isin(solid.kinds, (*GLOWS, "glass")) & ~empty)
    ground, cores = merged(found["ground"]), merged(found["cores"])
    leaves = merged(found["leaves"])
    walls = merged([solid, ground, cores])
    wall = BVHTree.FromPolygons(walls.verts.tolist(), walls.tris.tolist())

    seen, side = first_view(samples_on(solid), solid.facing(), wall)
    seen, side = with_neighbours(solid, seen, side)
    solid = solid.turned(side < 0)
    kept, near = solid.keep(seen >= 0), seen[seen >= 0]
    print(f"Solid: {len(solid.tris)} triangles, {len(kept.tris)} can be seen")
    seen_ground, _ = first_view(samples_on(ground), ground.facing(), wall)
    # A gap in the crest of a hill would show the road behind it, so the neighbours of seen ground stay too.
    for _ in range(2):
        near_seen = np.zeros(len(ground.verts), bool)
        near_seen[ground.tris[seen_ground >= 0]] = True
        seen_ground = np.where(near_seen[ground.tris].any(axis=1), 0, -1)
    # Ground that hides behind a crest from the layout's own camera would land on top of the crest in the texture.
    land = BVHTree.FromPolygons(ground.verts.tolist(), ground.tris.tolist())
    laid, up = first_view(ground.centres()[:, None], ground.facing(), land, [Vector(GROUND_EYE)])
    seen_ground[(laid < 0) | (up < 0)] = -1
    seen_cores, _ = first_view(samples_on(cores), cores.facing(), wall)

    cards, _ = leaf_cards(leaves)
    eye = np.array(eyes()[0])
    toward = ((eye - leaves.centres()) * leaves.facing()).sum(axis=1)
    leaves = leaves.turned(toward < 0)
    seen_cards, _ = first_view(leaves.verts[cards].mean(axis=1)[:, None], np.zeros((len(cards), 3)), wall)
    clouds = merged(found["clouds"])
    clouds = clouds.keep(((eye - clouds.centres()) * clouds.facing()).sum(axis=1) > -8)
    clumps = found["clumps"]
    tops = np.array([[m[:3, 3] + (0, 0, 0.12), m[:3, 3] + (0, 0, 0.25)] for _, m, _ in clumps])
    seen_clumps, _ = first_view(tops, np.zeros((len(tops), 3)), wall)
    print(
        f"Leaves: {len(cards)}, {(seen_cards >= 0).sum()} can be seen. Clumps: {len(clumps)}, {(seen_clumps >= 0).sum()}"
    )

    bodies = {
        "solid": solid_object("solid", kept, room),
        "ground": solid_object("ground", ground.keep(seen_ground >= 0), room),
        "leaves": solid_object("leaves", leaves, room),
        "cores": solid_object("cores", cores.keep(seen_cores >= 0), room),
        "clouds": solid_object("clouds", clouds, room),
    }
    # Unseen faces still block and bounce light.
    solid_object("unseen", solid.keep(seen < 0), room)
    solid_object("unseen-land", merged([ground.keep(seen_ground < 0), cores.keep(seen_cores < 0)]), room)
    solid_object("glow", glow, room)
    solid_object("glass", glass, room)
    ordered = {"grass": [], "flowers": []}
    for order, (name, matrix, soup) in enumerate(clumps):
        toward = ((eye - soup.centres()) * soup.facing()).sum(axis=1)
        ordered["grass" if name.startswith("grass") else "flowers"].append(
            (name, matrix, soup.turned(toward < 0), seen_clumps[order] >= 0, toward < 0)
        )
    for name, rows in ordered.items():
        bodies[name] = solid_object(name, merged([row[2] for row in rows]), room)
    bodies["grass"].visible_shadow = False

    shared = {
        **packed("solid", kept),
        **packed("cores", cores.keep(seen_cores >= 0)),
        **packed("clouds", clouds),
        **packed("glow", glow),
        **packed("glass", glass),
        "leaves.frames": leaf_frames(leaves, cards),
        "leaves.seen": seen_cards >= 0,
        "leaves.cards": cards,
        "leaves.tris": leaves.tris,
    }
    for name, rows in ordered.items():
        shared[f"{name}.kinds"] = np.array([row[0] for row in rows])
        shared[f"{name}.frames"] = np.array([row[1] for row in rows])
        shared[f"{name}.seen"] = np.array([row[3] for row in rows])
        shared[f"{name}.turned"] = np.concatenate([row[4] for row in rows])
        shared[f"{name}.sizes"] = np.array([len(row[2].tris) for row in rows])
    bpy.context.view_layer.update()
    return bodies, shared, np.where(near == 0, 1.0, 0.45)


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


def aim_image(image):
    for made in bpy.data.materials:
        if made.node_tree:
            node = made.node_tree.nodes.get("bake-target") or made.node_tree.nodes.new("ShaderNodeTexImage")
            node.name, node.image = "bake-target", image
            made.node_tree.nodes.active = node


def bake(bodies, kind="COMBINED", **options):
    for item in bpy.context.view_layer.objects:
        item.select_set(item in bodies)
    bpy.context.view_layer.objects.active = bodies[0]
    started = time.time()
    bpy.ops.object.bake(type=kind, **options)
    print(f"Baked {bodies[0].name} {kind} in {time.time() - started:.0f} s", flush=True)


def bake_image(bodies, width, height, kind="COMBINED", **options):
    image = bpy.data.images.new("bake", width, height, float_buffer=True, is_data=True)
    aim_image(image)
    bake(bodies, kind, margin=max(4, width // 256), margin_type="EXTEND", **options)
    pixels = np.empty(width * height * 4, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    return np.maximum(pixels.reshape(height, width, 4)[..., :3], 0).astype(np.float16)


def bake_points(body):
    """Light per triangle corner. The denoiser would mix unrelated corners, so it stays off."""
    mesh, scene = body.data, bpy.context.scene
    layer = mesh.color_attributes.get("light") or mesh.color_attributes.new("light", "FLOAT_COLOR", "CORNER")
    mesh.color_attributes.active_color = layer
    scene.cycles.use_denoising = False
    bake([body], target="VERTEX_COLORS")
    scene.cycles.use_denoising = True
    out = np.empty(len(mesh.loops) * 4, np.float32)
    mesh.color_attributes["light"].data.foreach_get("color", out)
    return out.reshape(-1, 3, 4)[..., :3]


def surroundings(samples):
    """What the movers reflect: a round view from the rider's place, laid out as three.js reads it."""
    scene = bpy.context.scene
    lens = bpy.data.cameras.new("round")
    lens.type, lens.panorama_type = "PANO", "EQUIRECTANGULAR"
    eye = bpy.data.objects.new("round", lens)
    x, y = corner.RIDER
    eye.location, eye.rotation_euler = (x, y, 1.0), (math.pi / 2, 0, -math.pi / 2)
    scene.collection.objects.link(eye)
    before, scene.camera = scene.camera, eye
    # The sky that lights the scene, not the one painted for the camera.
    world = scene.world.node_tree
    mix = next(n for n in world.nodes if n.type == "MIX_SHADER")
    world.links.remove(mix.inputs[0].links[0])
    mix.inputs[0].default_value = 0
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = 512, 256, 100
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.filepath = os.path.join(OUT, "round.exr")
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(scene.render.filepath)
    pixels = np.empty(512 * 256 * 4, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    bpy.data.objects.remove(eye)
    scene.camera = before
    os.remove(scene.render.filepath)
    return pixels.reshape(256, 512, 4)[..., :3]


def shadow_tint(ground, uv, spots, look):
    """How much light is left, per channel, where a mover blocks the key light near the rider."""
    size = 256
    lit = bake_image([ground], size, size).astype(np.float32)
    keys = [o for o in bpy.data.objects if o.name.startswith(KEY[look]) and o.type == "LIGHT"]
    for key in keys:
        key.hide_render = True
    dim = bake_image([ground], size, size).astype(np.float32)
    for key in keys:
        key.hide_render = False
    close = np.linalg.norm(spots[:, :2] - np.array(corner.RIDER), axis=1) < 1.6
    at = (uv.mean(axis=1)[close] * size).astype(int)
    left = dim[at[:, 1], at[:, 0]].sum(axis=0) / lit[at[:, 1], at[:, 0]].sum(axis=0)
    return left * OWN_BOUNCE


def lamps():
    rows = []
    for item in bpy.data.objects:
        if item.type == "LIGHT":
            light = item.data
            aim = item.matrix_world.to_quaternion() @ Vector((0, 0, -1))
            size = light.angle if light.type == "SUN" else light.shadow_soft_size
            rows.append((light.name.split(".")[0], light.type, *item.location, *aim, *light.color, light.energy, size))
    return np.array(rows, dtype=object).astype(str)


def sky_stops():
    """The painted gradient as rows of (sine of elevation, red, green, blue)."""
    ramps = [n for n in bpy.context.scene.world.node_tree.nodes if n.type == "VALTORGB"]
    return np.array([(e.position * 2 - 1, *e.color[:3]) for e in ramps[1].color_ramp.elements])


def main():
    options = arguments()
    started = time.time()
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.addons.get("cycles") or bpy.ops.preferences.addon_enable(module="cycles")
    points = corner.model()
    bpy.context.view_layer.update()
    mover_bodies, parts, bouquet, mover_room, rig = stage_movers()
    bodies, shared, weight = stage(gather())
    print(f"Modelled and sorted in {time.time() - started:.0f} s", flush=True)

    position, target, lens = corner.VIEWS["still"]
    studio.camera(position, target, lens, (0.5, -1.2, 1.0), 2.0)
    studio.quality(options.samples, options.device)
    settings = bpy.context.scene.render.bake
    settings.view_from = "ACTIVE_CAMERA"

    solid_uv = atlas([bodies["solid"]], [weight], 6 / options.size)[0]
    ground_uv, lay = projected(bodies["ground"], GROUND_EYE, (0.5, 0.0, 0.0))
    mover_uv = atlas(mover_bodies, [np.ones(len(b.data.polygons)) for b in mover_bodies], 6 / MOVER_SIZE)
    print(f"Unwrapped at {time.time() - started:.0f} s", flush=True)

    # Movers: their own colour and creases, with no scenery around them.
    scenery = [bpy.data.collections[name] for name in ("scenery", "sky")]
    for group in scenery:
        group.hide_render = True
    metal = next(n for n in bpy.data.materials["metal"].node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    metal.inputs["Metallic"].default_value = 0
    bpy.context.scene.world = bpy.data.worlds.new("plain")
    bpy.context.scene.world.light_settings.distance = 0.5
    shared["movers.colour"] = bake_image(mover_bodies, MOVER_SIZE, MOVER_SIZE, "DIFFUSE", pass_filter={"COLOR"})
    shared["movers.creases"] = bake_image(mover_bodies, MOVER_SIZE, MOVER_SIZE, "AO")[..., :1]
    metal.inputs["Metallic"].default_value = 1
    mover_room.hide_render = True
    for group in scenery:
        group.hide_render = False

    for k, (body, uv) in enumerate(zip(mover_bodies, mover_uv)):
        shared.update(packed(f"mover{k}", flatten(body, world=False), uv=uv))
    shared.update(packed("bouquet", bouquet))
    shared["parts.name"] = np.array([p["name"] for p in parts])
    shared["parts.mesh"] = np.array([p["mesh"] for p in parts])
    shared["parts.frame"] = np.array([p["frame"] for p in parts])
    shared["parts.rider"] = np.array([p["rider"] for p in parts])
    shared["rider.frame"] = rig
    words = bpy.data.objects["cafe-sign-text"]
    shared["sign.frame"] = np.array(words.matrix_world)
    shared["solid.uv"] = solid_uv
    # The bake needs the fine mesh for its road mask; the browser does not.
    thin(bodies["ground"], 0.6)
    bpy.context.view_layer.update()
    lawn = flatten(bodies["ground"])
    bodies["ground"].modifiers.clear()
    shared.update(packed("ground", lawn, uv=lay(lawn.verts)[lawn.tris]))
    np.savez(os.path.join(OUT, "shared.npz"), **shared)

    ground_spots = bodies["ground"].data
    spots = np.empty(len(ground_spots.polygons) * 3, np.float32)
    ground_spots.polygons.foreach_get("center", spots)
    scene = bpy.context.scene
    for look in options.looks.split(","):
        rig_group = bpy.data.collections.get("light")
        if rig_group:
            for item in list(rig_group.objects):
                bpy.data.objects.remove(item)
            bpy.data.collections.remove(rig_group)
        film = LIGHTS[look](points)
        studio.quality(options.samples, options.device)
        baked = {
            "solid": bake_image([bodies["solid"]], options.size, options.size),
            "ground": bake_image([bodies["ground"]], options.size, options.size // 2),
            "shadow": shadow_tint(bodies["ground"], ground_uv, spots.reshape(-1, 3), look),
        }
        scene.cycles.samples = options.samples * 4
        for name in ("leaves", "cores", "clouds", "grass", "flowers"):
            baked[name] = bake_points(bodies[name])
        scene.cycles.samples = options.samples
        baked["lamps"], baked["sky"] = lamps(), sky_stops()
        baked["glow"] = np.array(
            [bpy.data.materials[k].node_tree.nodes["glow"].inputs["Strength"].default_value for k in GLOWS]
        )
        baked["surroundings"] = surroundings(options.samples)
        baked["film"] = np.array([film.get("exposure", 0.0), film.get("look", "AgX - Medium High Contrast")], dtype=str)
        np.savez(os.path.join(OUT, f"{look}.npz"), **baked)
        print(f"{look} done at {time.time() - started:.0f} s", flush=True)
    print(f"Bake finished in {time.time() - started:.0f} s")


if __name__ == "__main__":
    main()
