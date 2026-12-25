"""Draws the scene from nothing but the files in public/scene/, the way the browser does, to compare with the stills.

Usage: node art/run-blender.mjs art/check-export.py [--set corner] [--looks dawn,day,dusk,night] [--view still|<name in VIEWS>]
       [--eye x,y,z --target x,y,z] [--samples 64]
       node art/run-blender.mjs art/check-export.py --round 8 [--looks day] [--samples 16]

Another set than the corner is drawn together with it, through the views of the layout. `--eye` and `--target` look from
anywhere else. `--round` draws all sets together from that many sides, once from where the visitor's camera rests (far) and
once from 15 m above the grass (near), without rider and cats. It writes round-<look>-<far|near>-<degrees>.png to
art/out/island/; 0 is the south and it goes on counter-clockwise, seen from above. Writes export-<look>[-<view>].png to art/out/<set>/, for the corner to art/out/cafe-corner/. No lens blur,
lamp bloom, smoke or sign text: the first is not drawn in the browser, the others are drawn live.
"""

import argparse
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

ART = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ART)

from kit import sets, studio
from kit.encoding import decode, load_image
from kit.gltf import TURN, Reader
from land.layout import CENTRE, LENS

MOVERS = ("rider", "cafe-cat")
# Where `--round` looks from: (metres from the middle, height, height of what it looks at). The first is the resting camera of
# src/scene/orbit.ts, 110 m away and 30 degrees up.
ROUNDS = {"far": (95.3, 49.0, -6.0), "near": (50.0, 15.0, 0.0)}


def place(text):
    x, y, z = map(float, text.split(","))
    return x, y, z


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument("--set", default=sets.CORNER)
    parser.add_argument("--looks", default=",".join(sets.looks()))
    parser.add_argument("--view")
    parser.add_argument("--eye", type=place)
    parser.add_argument("--target", type=place)
    parser.add_argument("--round", type=int, default=0, metavar="SIDES")
    parser.add_argument("--samples", type=int, default=64)
    return parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])


def picture(name, pixels):
    height, width = pixels.shape[:2]
    image = bpy.data.images.new(name, width, height, float_buffer=True, is_data=True)
    full = np.ones((height, width, 4), np.float32)
    full[..., :3] = pixels
    image.pixels.foreach_set(full.ravel())
    return image


def surface(name, kind, image=None, layer=None, strength=1.0, **settings):
    """An emission or principled material fed by a picture or by the point colours."""
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    tree = made.node_tree
    tree.nodes.clear()
    shader = tree.nodes.new(kind)
    if image:
        source = tree.nodes.new("ShaderNodeTexImage")
        source.image = image
        colour = source.outputs["Color"]
    elif layer:
        source = tree.nodes.new("ShaderNodeAttribute")
        source.attribute_name = layer
        colour = source.outputs["Color"]
    if image or layer:
        tree.links.new(colour, shader.inputs[0])
    if "Strength" in shader.inputs:
        shader.inputs["Strength"].default_value = strength
    for field, value in settings.items():
        shader.inputs[field].default_value = value
    tree.links.new(shader.outputs[0], tree.nodes.new("ShaderNodeOutputMaterial").inputs[0])
    return made


class Scene:
    """Builds Blender objects from the GLB and one look's manifest of a set."""

    def __init__(self, folder, look, glows=None):
        self.folder = folder
        with open(os.path.join(folder, f"{look}.json"), encoding="utf-8") as source:
            self.look = json.load(source)
        self.look["files"] |= self.look["sharp"]
        with open(self.path("model"), "rb") as source:
            self.gltf = Reader(source.read())
        self.reach = self.look["encoding"]["range"]
        self.glows = glows or self.look["glows"]
        self.tints, self.steps = {}, {}
        blob = b""
        if "tints" in self.look["files"]:
            with open(self.path("tints"), "rb") as source:
                blob = source.read()
        blob = np.frombuffer(blob, np.uint8)
        for entry in self.look["tints"]:
            rows = blob[entry["offset"] : entry["offset"] + entry["count"] * 3].reshape(-1, 3)
            self.tints[entry["node"]] = decode(rows / 255.0, self.reach)
            if "slots" in entry:
                steps = blob[entry["slotOffset"] : entry["slotOffset"] + entry["count"] * entry["slots"]]
                self.steps[entry["node"]] = steps.reshape(entry["count"], -1) / 255.0 * entry["slotTop"]
        self.still, self.moving = [], []
        if "movers" in self.look["files"]:
            plain = load_image(self.path("movers"))
            plain = np.where(plain <= 0.04045, plain / 12.92, ((plain + 0.055) / 1.055) ** 2.4)
            self.mover_picture = picture("movers", plain)
        self.pictures = {role: self.light_picture(role) for role in ("solid", "ground") if role in self.look["files"]}
        for index in self.gltf.doc["scenes"][0]["nodes"]:
            self.add(index, np.eye(4), False)

    def path(self, role):
        return os.path.join(self.folder, self.look["files"][role]["file"])

    def light_picture(self, role):
        return picture(role, decode(load_image(self.path(role)), self.reach))

    def add(self, index, above, moving):
        node = self.gltf.doc["nodes"][index]
        moving = moving or node["name"] in MOVERS
        matrix = above @ self.gltf.matrix(node)
        for child in node.get("children", []):
            self.add(child, matrix, moving)
        if "mesh" not in node:
            return
        for part in self.gltf.doc["meshes"][node["mesh"]]["primitives"]:
            self.draw(node, part, matrix, moving)

    def draw(self, node, part, matrix, moving):
        name, fields = node["name"], part["attributes"]
        verts = self.gltf.rows(fields["POSITION"])
        tris = self.gltf.rows(part["indices"]).reshape(-1, 3).astype(int)
        colour = self.gltf.rows(fields["COLOR_0"])[:, :3] if "COLOR_0" in fields else np.ones((len(verts), 3))
        if "EXT_mesh_gpu_instancing" in node.get("extensions", {}):
            frames = self.gltf.frames(node["extensions"]["EXT_mesh_gpu_instancing"])
            count = len(verts)
            verts = np.concatenate([verts @ f[:3, :3].T + f[:3, 3] for f in frames])
            tris = np.concatenate([tris + k * count for k in range(len(frames))])
            gain = np.ones((len(frames), count, 1))
            if "_SLOT" in fields:
                gain = self.steps[name][:, self.gltf.rows(fields["_SLOT"])[:, 0].astype(int), None]
            colour = np.concatenate([colour * tint * step for tint, step in zip(self.tints[name], gain)])
        elif name in self.tints:
            colour = self.tints[name]
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(verts.tolist(), [], tris.tolist())
        shown = np.ones((len(verts), 4), np.float32)
        shown[:, :3] = colour
        mesh.attributes.new("shown", "FLOAT_COLOR", "POINT").data.foreach_set("color", shown.ravel())
        if "TEXCOORD_0" in fields:
            uv = self.gltf.rows(fields["TEXCOORD_0"])[tris.ravel()]
            uv = np.stack([uv[:, 0], 1 - uv[:, 1]], axis=1).astype(np.float32)
            mesh.uv_layers.new().uv.foreach_set("vector", uv.ravel())
        if "NORMAL" in fields:
            mesh.polygons.foreach_set("use_smooth", np.ones(len(tris), bool))
            normals = self.gltf.rows(fields["NORMAL"])
            mesh.normals_split_custom_set_from_vertices(normals.tolist())
        mesh.materials.append(
            self.paint(name, self.gltf.doc["materials"][part["material"]], moving, "TEXCOORD_0" in fields)
        )
        body = bpy.data.objects.new(name, mesh)
        body.matrix_world = Matrix(TURN.T @ matrix)
        bpy.context.scene.collection.objects.link(body)
        (self.moving if moving else self.still).append(body)

    def paint(self, name, made, moving, textured):
        if made["name"] == "glass":
            return surface("glass", "ShaderNodeBsdfTransparent")
        if made["name"] == "glow-headlight":
            glow = self.glows["glow-headlight"]
            return surface(
                name, "ShaderNodeEmission", strength=glow, Color=made["pbrMetallicRoughness"]["baseColorFactor"]
            )
        if moving:
            pbr = made["pbrMetallicRoughness"]
            coat = made.get("extensions", {}).get("KHR_materials_clearcoat", {})
            return surface(
                name,
                "ShaderNodeBsdfPrincipled",
                None if name == "rider-flowers" else self.mover_picture,
                "shown",
                Roughness=pbr["roughnessFactor"],
                Metallic=pbr["metallicFactor"],
                **{
                    "Coat Weight": coat.get("clearcoatFactor", 0),
                    "Coat Roughness": coat.get("clearcoatRoughnessFactor", 0),
                },
            )
        if textured:
            return surface(name, "ShaderNodeEmission", self.pictures["ground" if name == "ground" else "solid"])
        # Lamps are named after their kind; those on moving scenery have it as their material.
        glow = next((self.glows[kind] for kind in (name, made["name"]) if kind in self.glows), 1.0)
        return surface(name, "ShaderNodeEmission", None, "shown", glow)

    def lamps(self, only=None):
        for row in self.look["lights"]:
            if only and row["name"] != only:
                continue
            light = bpy.data.lights.new(row["name"], "SUN" if row["type"] == "directional" else "POINT")
            light.color = row["color"]
            body = bpy.data.objects.new("lamp", light)
            if row["type"] == "directional":
                x, y, z = row["direction"]
                light.energy, light.angle = row["intensity"], 0.05
                body.rotation_euler = Vector((x, -z, y)).to_track_quat("-Z", "Y").to_euler()
            else:
                x, y, z = row["position"]
                light.energy, light.shadow_soft_size = row["intensity"] * 4 * math.pi, row["radius"]
                body.location = (x, -z, y)
            bpy.context.scene.collection.objects.link(body)

    def tone(self, light):
        """The tone strip, read the way the shader reads it."""
        size, low, high = (self.look["tone"][key] for key in ("size", "log2Min", "log2Max"))
        strip = load_image(self.path("tone"))[::-1]
        cube = strip.reshape(size, size, size, 3).transpose(1, 0, 2, 3)
        at = np.clip((np.log2(np.maximum(light, 1e-9)) - low) / (high - low), 0, 1) * (size - 1)
        base = np.minimum(at.astype(int), size - 2)
        rest = at - base
        out = np.zeros_like(light)
        for corner in range(8):
            step = np.array([corner & 1, corner >> 1 & 1, corner >> 2 & 1])
            share = np.where(step, rest, 1 - rest).prod(axis=-1, keepdims=True)
            red, green, blue = np.moveaxis(base + step, -1, 0)
            out += share * cube[blue, green, red]
        return out


def clear_lamps():
    for item in [o for o in bpy.data.objects if o.type == "LIGHT"]:
        bpy.data.objects.remove(item)


def shoot(path, transparent=False):
    scene = bpy.context.scene
    scene.render.film_transparent = transparent
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(path)
    width, height = image.size
    pixels = np.empty(width * height * 4, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    os.remove(path)
    return pixels.reshape(height, width, 4)


def camera_of(options, whole):
    """Where to look from, and the ending of the file name."""
    if options.eye and options.target:
        return (options.eye, options.target, 41.5), "-close"
    if whole:
        view = options.view or "still"
        return sets.named(sets.CORNER).scene().VIEWS[view], "" if view == "still" else f"-{view}"
    name = options.view or "wide"
    view = sets.named(options.set).scene().layout.VIEWS[name]
    return (view["position"], view["target"], view["lens"]), f"-{name}"


def load(look, names, samples):
    """An empty scene with these sets in it. The corner is always there: the others rely on it for tone and lamps."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.addons.get("cycles") or bpy.ops.preferences.addon_enable(module="cycles")
    made = Scene(sets.named(sets.CORNER).files, look)
    for name in names:
        if name != sets.CORNER:
            made.still += Scene(sets.named(name).files, look, made.glows).still
    scene = bpy.context.scene
    studio.quality(samples)
    scene.cycles.use_denoising = False
    scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
    # The browser paints its own sky (src/scene/sky/sky-looks.ts), and the rig has the same one.
    _, seen_sky, _, *stars = sets.looks()[look]["sky"]
    studio.sky(seen_sky, seen_sky, 1.0, *stars)
    for item in made.moving:
        item.hide_render = True
    return made


def look_from(aim):
    lens = studio.camera(*aim, (0, 0, 0), 8)
    lens.data.dof.use_dof = False


def save(path, colours):
    shown = bpy.data.images.new("shown", 1920, 1080, is_data=True)
    full = np.ones((1080, 1920, 4), np.float32)
    full[..., :3] = colours
    shown.pixels.foreach_set(full.ravel())
    shown.file_format = "PNG"
    shown.save(filepath=path)
    bpy.data.images.remove(shown)


def draw_round(look, options):
    made = load(look, sets.baked(), options.samples)
    folder = os.path.join(ART, "out", "island")
    os.makedirs(folder, exist_ok=True)
    for name, (away, high, target) in ROUNDS.items():
        for k in range(options.round):
            a = k / options.round * math.tau
            eye = (CENTRE[0] + math.sin(a) * away, CENTRE[1] - math.cos(a) * away, high)
            look_from((eye, (*CENTRE, target), LENS))
            image = shoot(os.path.join(folder, "pass.exr"))[..., :3]
            save(os.path.join(folder, f"round-{look}-{name}-{math.degrees(a):03.0f}.png"), made.tone(image))
    print(f"Drew {look} from {options.round} sides: {folder}")


def draw(look, options):
    part, whole = sets.named(options.set), options.set == sets.CORNER
    aim, ending = camera_of(options, whole)
    made = load(look, [part.name], options.samples)
    look_from(aim)
    scene = bpy.context.scene
    os.makedirs(part.work, exist_ok=True)
    draft = os.path.join(part.work, "pass.exr")
    image = shoot(draft)[..., :3]

    # Where the movers block the key light. The lamp hangs inside its glass, so the glass casts nothing.
    for item in made.still:
        if item.name.startswith("glow-"):
            item.visible_shadow = False
    white = surface("white", "ShaderNodeBsdfDiffuse")
    layer = scene.view_layers[0]
    layer.material_override = white
    scene.world = bpy.data.worlds.new("dark")
    scene.world.color = (0, 0, 0)
    scene.cycles.max_bounces = 0
    made.lamps(only=made.look["shadow"]["light"])
    scene.cycles.use_denoising = True
    free = shoot(draft)[..., :3].mean(axis=2)
    for item in made.moving:
        item.hide_render, item.visible_camera = False, False
    blocked = shoot(draft)[..., :3].mean(axis=2)
    open_share = np.where(free > 1e-4, np.clip(blocked / np.maximum(free, 1e-4), 0, 1), 1)[..., None]
    layer.material_override = None
    image = image * (np.array(made.look["shadow"]["tint"]) * (1 - open_share) + open_share)

    # The movers themselves, lit live.
    scene.cycles.max_bounces = 4
    clear_lamps()
    made.lamps()
    scene.world.use_nodes = True
    tree = scene.world.node_tree
    tree.nodes.clear()
    around = tree.nodes.new("ShaderNodeTexEnvironment")
    around.image = made.light_picture("surroundings")
    back = tree.nodes.new("ShaderNodeBackground")
    tree.links.new(around.outputs[0], back.inputs[0])
    tree.links.new(back.outputs[0], tree.nodes.new("ShaderNodeOutputWorld").inputs[0])
    for item in made.moving:
        item.visible_camera = True
    for item in made.still:
        item.is_holdout = True
        item.visible_shadow = item.visible_diffuse = item.visible_glossy = item.visible_transmission = False
        if item.name.startswith("glass"):
            item.hide_render = True
    front = shoot(draft, transparent=True)
    image = image * (1 - front[..., 3:]) + front[..., :3]

    out = os.path.join(part.work, f"export-{look}{ending}.png")
    save(out, made.tone(image))
    print(f"Drew {look} from the exported files: {out}")


def main():
    options = arguments()
    for look in options.looks.split(","):
        (draw_round if options.round else draw)(look, options)


if __name__ == "__main__":
    main()
