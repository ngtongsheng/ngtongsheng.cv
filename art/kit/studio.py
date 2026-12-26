"""Camera, light and render settings shared by every scene still."""

import os

import bpy
from mathutils import Vector

from kit.materials import set_glow


def _use_device(scene, device):
    if device == "cpu":
        scene.cycles.device = "CPU"
        return
    preferences = bpy.context.preferences.addons["cycles"].preferences
    preferences.compute_device_type = "OPTIX"
    preferences.refresh_devices()
    for found in preferences.devices:
        found.use = found.type == "OPTIX"
    scene.cycles.device = "GPU"


def camera(position, target, lens, focus, fstop):
    lensed = bpy.data.cameras.new("still")
    lensed.lens = lens
    lensed.dof.use_dof = True
    lensed.dof.focus_distance = (Vector(focus) - Vector(position)).length
    lensed.dof.aperture_fstop = fstop
    lensed.clip_end = 500
    body = bpy.data.objects.new("still", lensed)
    body.location = position
    body.rotation_euler = (Vector(target) - Vector(position)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(body)
    bpy.context.scene.camera = body
    return body


def sun(collection, aim, colour, strength, softness, name="sun"):
    light = bpy.data.lights.new(name, "SUN")
    light.color, light.energy, light.angle = colour, strength, softness
    body = bpy.data.objects.new(name, light)
    body.rotation_euler = Vector(aim).to_track_quat("-Z", "Y").to_euler()
    collection.objects.link(body)


def lamp(collection, name, at, colour, watts, radius):
    light = bpy.data.lights.new(name, "POINT")
    light.color, light.energy, light.shadow_soft_size = colour, watts, radius
    body = bpy.data.objects.new(name, light)
    body.location = at
    collection.objects.link(body)


def sky(light_stops, seen_stops, strength, stars=False):
    """Two gradients by elevation, as (sine of elevation, linear colour): one lights the scene, the camera sees the other."""
    world = bpy.data.worlds.new("sky")
    bpy.context.scene.world = world
    world.use_nodes = True
    tree = world.node_tree
    tree.nodes.clear()
    direction = tree.nodes.new("ShaderNodeTexCoord")
    split = tree.nodes.new("ShaderNodeSeparateXYZ")
    tree.links.new(direction.outputs["Generated"], split.inputs[0])

    def gradient(stops):
        ramp = tree.nodes.new("ShaderNodeValToRGB")
        while len(ramp.color_ramp.elements) < len(stops):
            ramp.color_ramp.elements.new(0.5)
        for element, (height, colour) in zip(ramp.color_ramp.elements, stops):
            element.position = height * 0.5 + 0.5
            element.color = (*colour, 1)
        lift = tree.nodes.new("ShaderNodeMath")
        lift.operation = "MULTIPLY_ADD"
        lift.inputs[1].default_value = lift.inputs[2].default_value = 0.5
        tree.links.new(split.outputs["Z"], lift.inputs[0])
        tree.links.new(lift.outputs[0], ramp.inputs[0])
        return ramp.outputs[0]

    lit = tree.nodes.new("ShaderNodeBackground")
    lit.inputs["Strength"].default_value = strength
    tree.links.new(gradient(light_stops), lit.inputs["Color"])
    seen = tree.nodes.new("ShaderNodeBackground")
    colour = gradient(seen_stops)
    if stars:
        cells = tree.nodes.new("ShaderNodeTexVoronoi")
        cells.inputs["Scale"].default_value = 130
        tree.links.new(direction.outputs["Generated"], cells.inputs["Vector"])
        dot = tree.nodes.new("ShaderNodeMapRange")
        dot.inputs["From Min"].default_value, dot.inputs["From Max"].default_value = 0.05, 0.0
        dot.inputs["To Max"].default_value = 0.9
        tree.links.new(cells.outputs["Distance"], dot.inputs["Value"])
        add = tree.nodes.new("ShaderNodeMix")
        add.data_type, add.blend_type = "RGBA", "ADD"
        add.inputs[0].default_value = 1
        tree.links.new(colour, add.inputs[6])
        tree.links.new(dot.outputs[0], add.inputs[7])
        colour = add.outputs[2]
    tree.links.new(colour, seen.inputs["Color"])
    path = tree.nodes.new("ShaderNodeLightPath")
    choose = tree.nodes.new("ShaderNodeMixShader")
    tree.links.new(path.outputs["Is Camera Ray"], choose.inputs[0])
    tree.links.new(lit.outputs[0], choose.inputs[1])
    tree.links.new(seen.outputs[0], choose.inputs[2])
    out = tree.nodes.new("ShaderNodeOutputWorld")
    tree.links.new(choose.outputs[0], out.inputs["Surface"])


def glows(**strengths):
    for kind, strength in strengths.items():
        set_glow(f"glow-{kind}", strength)


def bloom(strength, threshold):
    """A little lens glow around lamps, in the still only."""
    scene = bpy.context.scene
    tree = bpy.data.node_groups.new("still-bloom", "CompositorNodeTree")
    tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    layers = tree.nodes.new("CompositorNodeRLayers")
    glare = tree.nodes.new("CompositorNodeGlare")
    glare.inputs["Type"].default_value = "Bloom"
    glare.inputs["Threshold"].default_value = threshold
    glare.inputs["Strength"].default_value = strength
    glare.inputs["Size"].default_value = 0.45
    out = tree.nodes.new("NodeGroupOutput")
    tree.links.new(layers.outputs["Image"], glare.inputs["Image"])
    tree.links.new(glare.outputs["Image"], out.inputs[0])
    scene.compositing_node_group = tree


def triangles():
    """Triangles the renderer sees (copies counted each time) and stored once."""
    graph = bpy.context.evaluated_depsgraph_get()
    seen, stored, counted, shares = 0, 0, {}, {}
    for item in bpy.context.scene.objects:
        if item.type != "MESH":
            continue
        key = item.data.name
        if key not in counted:
            mesh = item.evaluated_get(graph).data
            counted[key] = sum(len(p.vertices) - 2 for p in mesh.polygons)
            stored += counted[key]
        seen += counted[key]
        shares[key] = shares.get(key, 0) + counted[key]
    heavy = sorted(shares.items(), key=lambda share: -share[1])[:14]
    print("Heaviest:", ", ".join(f"{name} {count}" for name, count in heavy))
    return seen, stored


def quality(samples, device="gpu"):
    """The light settings stills and bakes share, so both see the same light."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    _use_device(scene, device)
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.sample_clamp_indirect = 6
    scene.cycles.max_bounces = 8
    scene.cycles.transparent_max_bounces = 12


def film(exposure=0.0, look="AgX - Medium High Contrast"):
    """How linear light becomes screen colour."""
    settings = bpy.context.scene.view_settings
    settings.view_transform = "AgX"
    settings.look = look
    settings.exposure = exposure


def render(out, samples, percent=100, device="gpu", exposure=0.0, look="AgX - Medium High Contrast"):
    scene = bpy.context.scene
    quality(samples, device)
    film(exposure, look)
    scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
    scene.render.resolution_percentage = percent
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = os.path.abspath(out)
    bpy.ops.render.render(write_still=True)
    if not os.path.isfile(scene.render.filepath):
        raise RuntimeError(f"No image at {scene.render.filepath}")
