"""Bakes the light of one set of the island, day and night, into arrays that art/export.py turns into web files.

Usage: node art/run-blender.mjs art/bake.py [--set corner] [--looks day,night] [--samples 256] [--size 4096]
       [--device gpu|cpu] [--melt]

Everything that stands still gets its final colour (surface and light together) from Cycles. Movers get only their own
colour and creases; the browser lights them. The rest of the scene stands around the set and shades it. Results go to
art/out/<set>/bake/, those of the corner to art/out/cafe-corner/bake/.
"""

import argparse
import importlib
import json
import math
import os
import sys
import time
from contextlib import contextmanager

import bpy
import numpy as np
from mathutils import Vector

ART = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ART)

from kit import sets, studio
from kit.shaping import smoothstep
from kit.soup import flatten
from kit.staging import (
    GLOWS,
    gather,
    packed,
    stage,
    stage_bases,
    stage_movers,
    stage_turning,
    surrounding_walls,
    thin,
)
from kit.turning import turning_objects
from kit.unwrap import atlas, projected
from land.corner import seam

# The lamp or sun whose shadow a mover throws on the ground.
KEY = {"day": "sun", "night": "street-light"}
MOVER_SIZE = 1536
# The coral scooter throws some of the light back into its own shadow, which a bake without the movers misses.
OWN_BOUNCE = (1.15, 1.0, 0.88)
# Ground under a building is black, which would show wherever the building ends up a little smaller. It gets at least this
# share of the light it has without the building.
DEEPEST_SHADE = 0.25
# Smaller than the gap between two pieces of the texture layout.
TURNING_MARGIN = 3


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument("--set", default=sets.CORNER)
    parser.add_argument("--looks", default="day,night")
    parser.add_argument("--samples", type=int, default=256)
    parser.add_argument("--size", type=int, help="texture size, if not the set's own")
    parser.add_argument("--device", choices=("gpu", "cpu"), default="gpu")
    parser.add_argument("--melt", action="store_true", help="give every copy its own texture, to compare")
    return parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])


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


def bake_image(bodies, width, height, kind="COMBINED", margin=None, under=None, **options):
    """Red, green, blue and alpha, which is 1 everywhere. `under` is an earlier result to bake on top of: it stays wherever
    these bodies have no pixels."""
    image = bpy.data.images.new("bake", width, height, float_buffer=True, is_data=True)
    if under is not None:
        full = np.ones((height, width, 4), np.float32)
        full[..., :3] = under
        image.pixels.foreach_set(full.ravel())
        options["use_clear"] = False
    aim_image(image)
    bake(bodies, kind, margin=margin or max(4, width // 256), margin_type="EXTEND", **options)
    pixels = np.empty(width * height * 4, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    return np.maximum(pixels.reshape(height, width, 4), 0).astype(np.float16)


def bake_points(bodies, kind="COMBINED", **options):
    """Light per triangle corner of each object. The denoiser would mix unrelated corners, so it stays off."""
    scene = bpy.context.scene
    for mesh in (body.data for body in bodies):
        layer = mesh.color_attributes.get("light") or mesh.color_attributes.new("light", "FLOAT_COLOR", "CORNER")
        mesh.color_attributes.active_color = layer
    scene.cycles.use_denoising = False
    bake(bodies, kind, target="VERTEX_COLORS", **options)
    scene.cycles.use_denoising = True
    rows = []
    for mesh in (body.data for body in bodies):
        out = np.empty(len(mesh.loops) * 4, np.float32)
        mesh.color_attributes["light"].data.foreach_get("color", out)
        rows.append(out.reshape(-1, 3, 4)[..., :3])
    return rows


def surroundings(samples, place, folder):
    """What the movers reflect: a round view from the rider's place, laid out as three.js reads it."""
    scene = bpy.context.scene
    lens = bpy.data.cameras.new("round")
    lens.type, lens.panorama_type = "PANO", "EQUIRECTANGULAR"
    eye = bpy.data.objects.new("round", lens)
    eye.location, eye.rotation_euler = (*place, 1.0), (math.pi / 2, 0, -math.pi / 2)
    scene.collection.objects.link(eye)
    before, scene.camera = scene.camera, eye
    # The sky that lights the scene, not the one painted for the camera.
    world = scene.world.node_tree
    mix = next(n for n in world.nodes if n.type == "MIX_SHADER")
    world.links.remove(mix.inputs[0].links[0])
    mix.inputs[0].default_value = 0
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = 512, 256, 100
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.filepath = os.path.join(folder, "round.exr")
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(scene.render.filepath)
    pixels = np.empty(512 * 256 * 4, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    bpy.data.objects.remove(eye)
    scene.camera = before
    os.remove(scene.render.filepath)
    return pixels.reshape(256, 512, 4)[..., :3]


def shadow_tint(ground, uv, spots, look, place):
    """How much light is left, per channel, where a mover blocks the key light near the rider."""
    size = 256
    lit = bake_image([ground], size, size)[..., :3].astype(np.float32)
    keys = [o for o in bpy.data.objects if o.name.startswith(KEY[look]) and o.type == "LIGHT"]
    for key in keys:
        key.hide_render = True
    dim = bake_image([ground], size, size)[..., :3].astype(np.float32)
    for key in keys:
        key.hide_render = False
    close = np.linalg.norm(spots[:, :2] - np.array(place), axis=1) < 1.6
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


@contextmanager
def no_still_shade(room):
    """What spins would carry a still shadow round with it, so nothing in `room`, the still parts of the set, casts one."""
    items = list(room.objects)
    for item in items:
        item.visible_shadow, item.visible_diffuse = False, False
    yield
    for item in items:
        item.visible_shadow, item.visible_diffuse = True, True


def turning_light(parts, size, under):
    """The set's picture with the moving pieces painted into it: those that spin without the shade of the still ones."""
    spun = [p["body"] for p in parts if p["body"] and json.loads(p["motion"])["motion"] == "spin"]
    held = [p["body"] for p in parts if p["body"] and p["body"] not in spun]
    if held:
        under = bake_image(held, size, size, margin=TURNING_MARGIN, under=under)[..., :3]
    if spun:
        with no_still_shade(bpy.data.collections["scenery"]):
            under = bake_image(spun, size, size, margin=TURNING_MARGIN, under=under)[..., :3]
    return under


@contextmanager
def plain_surroundings(room):
    """Only the objects of one collection, with no metal and even light, to bake what they are made of."""
    shown = [other for other in bpy.context.scene.collection.children if other != room and not other.hide_render]
    metal = bpy.data.materials.get("metal")
    metal = metal and next(n for n in metal.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Metallic"]
    for other in shown:
        other.hide_render = True
    if metal:
        metal.default_value = 0
    bpy.context.scene.world = bpy.data.worlds.new("plain")
    bpy.context.scene.world.light_settings.distance = 0.5
    yield
    if metal:
        metal.default_value = 1
    room.hide_render = True
    for other in shown:
        other.hide_render = False


@contextmanager
def without_neighbours(*more):
    """The set without the buildings of the other sets, and without the collections named in `more`."""
    around = [
        room
        for room in bpy.context.scene.collection.children
        if room.name.startswith(("set-", "stand-ins", *more)) and not room.hide_render
    ]
    for room in around:
        room.hide_render = True
    yield
    for room in around:
        room.hide_render = False


def with_least_light(make):
    """What `make` bakes, but nowhere darker than a share of what it is without neighbours."""
    full = make()
    with without_neighbours():
        bare = make()
    return np.maximum(full, bare * DEEPEST_SHADE)


def ground_light(body, wide):
    return bake_image([body], wide, wide // 2)[..., :3]


def near_seam(points):
    """1 where the corner's ground ends, 0 a few metres inside. The lamps along the road light only this strip of it: the
    picture of the cafe by night was approved without them."""
    return np.array([smoothstep(0.75, 1.0, seam(x, y)) for x, y, _ in points.tolist()], np.float32)


def seam_picture(body, wide):
    """`near_seam` for every pixel of the ground's texture."""
    mesh = body.data
    spots = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get("co", spots)
    mesh.attributes.new("near-seam", "FLOAT", "POINT").data.foreach_set("value", near_seam(spots.reshape(-1, 3)))
    plain = bpy.data.materials.new("near-seam")
    plain.use_nodes = True
    tree = plain.node_tree
    tree.nodes.clear()
    share = tree.nodes.new("ShaderNodeAttribute")
    share.attribute_name = "near-seam"
    shine = tree.nodes.new("ShaderNodeEmission")
    tree.links.new(share.outputs["Fac"], shine.inputs["Color"])
    tree.links.new(shine.outputs[0], tree.nodes.new("ShaderNodeOutputMaterial").inputs[0])
    own, mesh.materials[0] = mesh.materials[0], plain
    picture = bake_image([body], wide, wide // 2, "EMIT")[..., :1]
    mesh.materials[0] = own
    return picture


def movers_of_corner(shared):
    """The rider and the cats: their own colour and creases, with no scenery around them."""
    bodies, parts, bouquet, room, rig = stage_movers()
    uvs = atlas(bodies, [np.ones(len(body.data.polygons)) for body in bodies], 6 / MOVER_SIZE)
    with plain_surroundings(room):
        colour = bake_image(bodies, MOVER_SIZE, MOVER_SIZE, "DIFFUSE", pass_filter={"COLOR"})
        creases = bake_image(bodies, MOVER_SIZE, MOVER_SIZE, "AO")
    shared["movers.colour"], shared["movers.creases"] = colour[..., :3], creases[..., :1]
    for k, (body, uv) in enumerate(zip(bodies, uvs)):
        shared.update(packed(f"mover{k}", flatten(body, world=False), uv=uv))
    shared.update(packed("bouquet", bouquet))
    for field in ("name", "mesh", "frame", "rider"):
        shared[f"parts.{field}"] = np.array([part[field] for part in parts])
    shared["rider.frame"] = rig
    shared["sign.frame"] = np.array(bpy.data.objects["cafe-sign-text"].matrix_world)


def own_colours(bases, shared):
    """What each repeated thing is made of, per triangle corner, with its creases darkened."""
    bodies, room = stage_bases(bases)
    with plain_surroundings(room):
        colours = bake_points(bodies, "DIFFUSE", pass_filter={"COLOR"})
        creases = bake_points(bodies, "AO")
    shared["bases.name"] = np.array(list(bases))
    for k, (soup, colour, crease) in enumerate(zip(bases.values(), colours, creases)):
        shared.update(packed(f"base{k}", soup, own=colour * (1 - 0.5 * (1 - crease))))


def clear_lights():
    """The lamps of the look before this one."""
    for item in [item for item in bpy.data.objects if item.type == "LIGHT"]:
        bpy.data.objects.remove(item)
    rig = bpy.data.collections.get("light")
    if rig:
        bpy.data.collections.remove(rig)


def main():
    options = arguments()
    started = time.time()
    part = sets.named(options.set)
    is_corner = part.name == sets.CORNER
    size, ground_size = options.size or part.size, options.size or part.ground_size
    os.makedirs(part.bake, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.addons.get("cycles") or bpy.ops.preferences.addon_enable(module="cycles")
    model, cameras = part.scene(), part.cameras()
    points = model.model()
    # The neighbours shade the corner and are lit with it, or the light would jump where its ground ends.
    island = importlib.import_module("scenes.island") if is_corner else None
    road = island.around_corner() if is_corner else None
    bpy.context.view_layer.update()
    studio.camera(*cameras.main, cameras.focus, cameras.fstop)
    studio.quality(options.samples, options.device)
    settings = bpy.context.scene.render.bake
    settings.view_from = "ACTIVE_CAMERA"

    own = part.objects()
    # What moves is lit live or leaves no shadow, so nothing of it is in the picture that the rest is baked in.
    turning = [item for item in own if item in set(turning_objects())]
    still = [item for item in own if item not in set(turning)]
    around = [] if is_corner else surrounding_walls(own)
    turning_bodies, turning_parts, turning_room = stage_turning(turning)
    for item in bpy.data.collections["movers"].all_objects:
        item.hide_render = True
    shared = {}
    if is_corner:
        movers_of_corner(shared)
    # The corner is one still picture, where every copy may keep its own texture.
    found, bases = gather(still, melt=is_corner or options.melt)
    bodies, still_shared, share = stage(found, around, cameras, part.ground_eye)
    shared |= still_shared
    print(f"Modelled and sorted in {time.time() - started:.0f} s", flush=True)

    textured = [bodies[name] for name in ("solid",) if name in bodies] + turning_bodies
    if textured:
        shares = [share] if "solid" in bodies else []
        for body in turning_bodies:
            centres = flatten(body).centres()
            nearest = np.array(cameras.order(centres) or np.zeros((len(centres), 1), int))[:, 0]
            shares.append(cameras.shares(centres, nearest))
        uvs = atlas(textured, shares, 6 / size)
        if "solid" in bodies:
            shared["solid.uv"] = uvs.pop(0)
        uvs = dict(zip([body.name for body in turning_bodies], uvs))
    for k, piece in enumerate(turning_parts):
        shared |= {f"turning{k}.{field}": np.array(piece[field]) for field in ("name", "frame", "motion")}
        if piece["body"]:
            shared.update(packed(f"turning{k}.body", flatten(piece["body"], world=False), uv=uvs[piece["body"].name]))
        if len(piece["glow"].tris):
            shared.update(packed(f"turning{k}.glow", piece["glow"]))
    if "ground" in bodies:
        ground_uv, lay = projected(bodies["ground"], part.ground_eye, part.ground_target)
        ground_spots = flatten(bodies["ground"]).centres()
        # The bake needs the fine mesh for its road mask; the browser does not.
        thin(bodies["ground"], part.ground_detail)
        bpy.context.view_layer.update()
        lawn = flatten(bodies["ground"])
        bodies["ground"].modifiers.clear()
        shared.update(packed("ground", lawn, uv=lay(lawn.verts)[lawn.tris]))
    if bases:
        own_colours(bases, shared)
    print(f"Unwrapped at {time.time() - started:.0f} s", flush=True)
    np.savez(os.path.join(part.bake, "shared.npz"), **shared)

    scene = bpy.context.scene
    for look in options.looks.split(","):
        clear_lights()
        film = (model.light_day if look == "day" else model.light_night)(points)
        studio.quality(options.samples, options.device)
        baked = {}
        turning_room.hide_render = True
        if "solid" in bodies:
            baked["solid"] = bake_image([bodies["solid"]], size, size)[..., :3]
        if "ground" in bodies:
            baked["ground"] = with_least_light(lambda: ground_light(bodies["ground"], ground_size))
        if is_corner:
            baked["shadow"] = shadow_tint(bodies["ground"], ground_uv, ground_spots, look, model.RIDER)
        scene.cycles.samples = options.samples * 4
        for name in ("leaves", "cores", "clouds"):
            if name in bodies:
                (baked[name],) = bake_points([bodies[name]])
        for name in ("grass", "flowers", "repeats"):
            if name in bodies:
                baked[name] = with_least_light(lambda name=name: bake_points([bodies[name]])[0])
        if is_corner and look == "night":
            island.light_road(road)
            for name in ("grass", "flowers"):
                near = near_seam(flatten(bodies[name]).centres())[:, None, None]
                baked[name] += (bake_points([bodies[name]])[0] - baked[name]) * near
            scene.cycles.samples = options.samples
            near = seam_picture(bodies["ground"], ground_size)
            baked["ground"] += (ground_light(bodies["ground"], ground_size) - baked["ground"]) * near
            for item in [item for item in bpy.data.objects if item.name.startswith("road-light")]:
                bpy.data.objects.remove(item)
        scene.cycles.samples = options.samples
        if turning_bodies:
            turning_room.hide_render = False
            baked["solid"] = turning_light(turning_parts, size, baked.get("solid"))
        if is_corner:
            baked["lamps"], baked["sky"] = lamps(), sky_stops()
            with without_neighbours("land-around"):
                baked["surroundings"] = surroundings(options.samples, model.RIDER, part.bake)
            baked["film"] = np.array(
                [film.get("exposure", 0.0), film.get("look", "AgX - Medium High Contrast")], dtype=str
            )
        baked["glow"] = np.array(
            [bpy.data.materials[k].node_tree.nodes["glow"].inputs["Strength"].default_value for k in GLOWS]
        )
        np.savez(os.path.join(part.bake, f"{look}.npz"), **baked)
        print(f"{look} done at {time.time() - started:.0f} s", flush=True)
    print(f"Bake finished in {time.time() - started:.0f} s")


if __name__ == "__main__":
    main()
